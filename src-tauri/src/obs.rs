// "Controle do OBS" e a seção de gravação: cenas, gravação (com pausa), live, câmera virtual, prévia da cena,
// checklist e medidor de áudio, pelo obs-websocket v5 (OBS 28+: Ferramentas > Configurações do servidor WebSocket).
// Uma conexão fica aberta e é reaberta se cair; o medidor usa uma segunda, só enquanto alguém o lê.
// Endereço e senha só o Rust usa (a senha fica no Cofre de Credenciais do Windows, ver secrets.rs).
use crate::Ctx;
use base64::Engine;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::State;
use tungstenite::{Message, WebSocket};

type R<T> = Result<T, String>;
type Ws = WebSocket<TcpStream>;

/// Ações que a interface pode pedir (sem dados além do nome da cena).
const ACTIONS: &[&str] = &[
    "SetCurrentProgramScene", "ToggleRecord", "ToggleStream", "StartRecord", "StopRecord", "PauseRecord", "ResumeRecord", "StartVirtualCam", "StopVirtualCam",
];
/// Erros de transporte (a conexão caiu): só esses fazem reconectar.
const LOST: &str = "OBS fechou a conexão";

static CONN: Mutex<Option<(String, Ws)>> = Mutex::new(None);
static NEXT_ID: AtomicU64 = AtomicU64::new(1);

pub fn config(ctx: &Ctx) -> (String, u16, String) {
    let v = ctx.db.lock().unwrap().kv_get("obs");
    let pw = crate::secrets::get("obs").unwrap_or_default();
    (v["host"].as_str().unwrap_or("127.0.0.1").to_string(), v["port"].as_u64().unwrap_or(4455) as u16, pw)
}

pub fn auth(password: &str, salt: &str, challenge: &str) -> String {
    let b64 = |b: &[u8]| base64::engine::general_purpose::STANDARD.encode(b);
    let secret = b64(&Sha256::digest(format!("{password}{salt}")));
    b64(&Sha256::digest(format!("{secret}{challenge}")))
}

fn read(ws: &mut Ws) -> R<Value> {
    loop {
        match ws.read().map_err(|e| format!("{LOST}: {e}"))? {
            Message::Text(t) => return serde_json::from_str(t.as_str()).map_err(|_| "Resposta inválida do OBS.".into()),
            Message::Close(f) => {
                return Err(match f.map(|f| u16::from(f.code)) {
                    Some(4009) => "Senha do OBS incorreta.".into(),
                    _ => "O OBS recusou a conexão.".into(),
                })
            }
            _ => {}
        }
    }
}

/// `events`: bits de eventSubscriptions do obs-websocket (0 = nenhum evento).
fn connect(host: &str, port: u16, password: &str, events: u32) -> R<Ws> {
    if !host.chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c)) || host.is_empty() || host.len() > 253 {
        return Err("Endereço do OBS inválido.".into());
    }
    let addr = (host, port).to_socket_addrs().map_err(|_| "Endereço do OBS não encontrado.")?.next().ok_or("Endereço do OBS não encontrado.")?;
    let tcp = TcpStream::connect_timeout(&addr, Duration::from_secs(2)).map_err(|_| "OBS fechado ou servidor WebSocket desligado (Ferramentas > Configurações do servidor WebSocket).")?;
    tcp.set_read_timeout(Some(Duration::from_secs(4))).ok();
    let (mut ws, _) = tungstenite::client(format!("ws://{host}:{port}"), tcp).map_err(|e| format!("Não conectou ao OBS: {e}"))?;
    let hello = read(&mut ws)?;
    let mut identify = json!({ "op": 1, "d": { "rpcVersion": 1, "eventSubscriptions": events } });
    if let Some(a) = hello["d"]["authentication"].as_object() {
        if password.is_empty() {
            return Err("O OBS pede senha: informe nas configurações do widget.".into());
        }
        identify["d"]["authentication"] = json!(auth(password, a["salt"].as_str().unwrap_or(""), a["challenge"].as_str().unwrap_or("")));
    }
    ws.send(Message::text(identify.to_string())).map_err(|e| format!("{LOST}: {e}"))?;
    let id = read(&mut ws)?;
    if id["op"] != 2 {
        return Err("O OBS não aceitou a conexão.".into());
    }
    Ok(ws)
}

/// Um pedido; eventos que cheguem no meio vão para `on_event`.
fn request_with(ws: &mut Ws, kind: &str, data: Value, on_event: &mut dyn FnMut(&Value)) -> R<Value> {
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed).to_string();
    ws.send(Message::text(json!({ "op": 6, "d": { "requestType": kind, "requestId": id, "requestData": data } }).to_string())).map_err(|e| format!("{LOST}: {e}"))?;
    loop {
        let v = read(ws)?;
        if v["op"] == 5 {
            on_event(&v["d"]);
        } else if v["op"] == 7 && v["d"]["requestId"] == id.as_str() {
            let st = &v["d"]["requestStatus"];
            if st["result"] != true {
                return Err(st["comment"].as_str().map_or_else(|| format!("O OBS recusou ({}).", st["code"]), str::to_string));
            }
            return Ok(v["d"]["responseData"].clone());
        }
    }
}
fn request(ws: &mut Ws, kind: &str, data: Value) -> R<Value> {
    request_with(ws, kind, data, &mut |_| {})
}

/// Roda `f` na conexão aberta (abre se preciso). Se a conexão tinha caído, reabre e tenta de novo uma vez, mas
/// só quando `retry` (leituras): uma ação repetida às cegas poderia, por exemplo, alternar a gravação duas vezes.
fn with_obs<T>(ctx: &Ctx, retry: bool, f: impl Fn(&mut Ws) -> R<T>) -> R<T> {
    let (h, p, pw) = config(ctx);
    let key = base64::engine::general_purpose::STANDARD.encode(Sha256::digest(format!("{h}\n{p}\n{pw}")));
    let mut g = CONN.lock().unwrap_or_else(|e| e.into_inner());
    for attempt in 0..2 {
        if g.as_ref().map_or(true, |(k, _)| *k != key) {
            *g = Some((key.clone(), connect(&h, p, &pw, 0)?));
        }
        let ws = &mut g.as_mut().unwrap().1;
        match f(ws) {
            Err(e) if e.starts_with(LOST) => {
                *g = None;
                if !(retry && attempt == 0) {
                    return Err(e);
                }
            }
            other => return other,
        }
    }
    Err(format!("{LOST}."))
}

fn drop_conn() {
    *CONN.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

/// Cenas, cena atual, gravação (com pausa), live e câmera virtual.
#[tauri::command(async)]
pub fn obs_status(ctx: State<'_, Ctx>) -> R<Value> {
    with_obs(&ctx, true, |ws| {
        let scenes = request(ws, "GetSceneList", json!({}))?;
        let rec = request(ws, "GetRecordStatus", json!({}))?;
        let stream = request(ws, "GetStreamStatus", json!({}))?;
        let cam = request(ws, "GetVirtualCamStatus", json!({})).unwrap_or(Value::Null);
        // O OBS lista as cenas de baixo para cima.
        let names: Vec<Value> = scenes["scenes"].as_array().into_iter().flatten().rev().map(|s| s["sceneName"].clone()).collect();
        Ok(json!({
            "scene": scenes["currentProgramSceneName"], "scenes": names,
            "recording": rec["outputActive"], "recordPaused": rec["outputPaused"] == true, "recordMs": rec["outputDuration"],
            "streaming": stream["outputActive"], "streamMs": stream["outputDuration"],
            "virtualCam": cam["outputActive"] == true,
        }))
    })
}

/// Executa uma ação. Devolve o que o OBS respondeu (StopRecord traz o caminho do arquivo gravado).
#[tauri::command(async)]
pub fn obs_do(ctx: State<'_, Ctx>, action: String, scene: Option<String>) -> R<Value> {
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Ação inválida.".into());
    }
    let data = match (action.as_str(), scene) {
        ("SetCurrentProgramScene", Some(s)) if s.len() <= 200 => json!({ "sceneName": s }),
        ("SetCurrentProgramScene", _) => return Err("Escolha uma cena.".into()),
        _ => json!({}),
    };
    with_obs(&ctx, false, |ws| request(ws, &action, data.clone()))
}

/// Foto da cena que está no ar (JPEG em data URL), para conferir o enquadramento.
#[tauri::command(async)]
pub fn obs_preview(ctx: State<'_, Ctx>, width: Option<u32>) -> R<String> {
    let width = width.unwrap_or(640).clamp(160, 1280);
    with_obs(&ctx, true, |ws| {
        let scene = request(ws, "GetCurrentProgramScene", json!({}))?;
        let name = scene["sceneName"].as_str().or(scene["currentProgramSceneName"].as_str()).unwrap_or("").to_string();
        let shot = request(ws, "GetSourceScreenshot", json!({ "sourceName": name, "imageFormat": "jpg", "imageWidth": width, "imageCompressionQuality": 70 }))?;
        let img = shot["imageData"].as_str().unwrap_or("");
        // Só imagem: a interface põe isso num <img>.
        if !img.starts_with("data:image/") {
            return Err("O OBS não devolveu imagem.".into());
        }
        Ok(img.to_string())
    })
}

fn is_mic(kind: &str) -> bool {
    kind.contains("input_capture") // wasapi_input_capture, coreaudio_input_capture, pulse_input_capture
}

/// Antes de gravar: cena, pasta de gravação, espaço livre no disco dela e microfones (mudos ou não).
#[tauri::command(async)]
pub fn obs_check(ctx: State<'_, Ctx>) -> R<Value> {
    let (scene, dir, mics) = with_obs(&ctx, true, |ws| {
        let scene = request(ws, "GetCurrentProgramScene", json!({}))?;
        let dir = request(ws, "GetRecordDirectory", json!({}))?["recordDirectory"].as_str().unwrap_or("").to_string();
        let inputs = request(ws, "GetInputList", json!({}))?;
        let mut mics = vec![];
        for i in inputs["inputs"].as_array().into_iter().flatten().filter(|i| is_mic(i["inputKind"].as_str().unwrap_or(""))) {
            let name = i["inputName"].as_str().unwrap_or("").to_string();
            let muted = request(ws, "GetInputMute", json!({ "inputName": name }))?["inputMuted"] == true;
            mics.push(json!({ "name": name, "muted": muted }));
        }
        Ok((scene["sceneName"].as_str().or(scene["currentProgramSceneName"].as_str()).unwrap_or("").to_string(), dir, mics))
    })?;
    Ok(json!({ "scene": scene, "dir": dir, "free": free_space(&dir), "mics": mics }))
}

/// Espaço livre do disco que contém `dir` (o ponto de montagem mais longo que é prefixo dele).
fn free_space(dir: &str) -> Option<u64> {
    let dir = dir.replace('/', "\\").to_lowercase();
    sysinfo::Disks::new_with_refreshed_list()
        .iter()
        .filter(|d| dir.starts_with(&d.mount_point().to_string_lossy().to_lowercase()))
        .max_by_key(|d| d.mount_point().as_os_str().len())
        .map(|d| d.available_space())
}

// ---- Medidor de áudio: uma conexão própria inscrita em InputVolumeMeters (a cada 50 ms) e mudanças de mudo.
// Uma linha de execução lê sem parar enquanto houver leitor; fecha 3 s depois da última leitura.

struct Meter {
    started: bool,
    last_read: Option<Instant>,
    error: Option<String>,
    /// nome → (é microfone, mudo, pico em dB)
    inputs: Vec<(String, bool, bool, f64)>,
}
static METER: Mutex<Meter> = Mutex::new(Meter { started: false, last_read: None, error: None, inputs: vec![] });

fn db(mul: f64) -> f64 {
    if mul <= 0.0 { -100.0 } else { (20.0 * mul.log10()).max(-100.0) }
}

fn run_meter(h: String, p: u16, pw: String) {
    const INPUTS: u32 = 1 << 3;
    const VOLUME_METERS: u32 = 1 << 16;
    let result = (|| -> R<()> {
        let mut ws = connect(&h, p, &pw, INPUTS | VOLUME_METERS)?;
        let list = request(&mut ws, "GetInputList", json!({}))?;
        let mut inputs = vec![];
        for i in list["inputs"].as_array().into_iter().flatten() {
            let name = i["inputName"].as_str().unwrap_or("").to_string();
            let mic = is_mic(i["inputKind"].as_str().unwrap_or(""));
            let muted = mic && request(&mut ws, "GetInputMute", json!({ "inputName": name })).map(|v| v["inputMuted"] == true).unwrap_or(false);
            inputs.push((name, mic, muted, -100.0));
        }
        METER.lock().unwrap().inputs = inputs;
        loop {
            if METER.lock().unwrap().last_read.map_or(true, |t| t.elapsed() > Duration::from_secs(3)) {
                let _ = ws.close(None);
                return Ok(());
            }
            let v = read(&mut ws)?;
            if v["op"] != 5 {
                continue;
            }
            let d = &v["d"];
            let mut m = METER.lock().unwrap();
            match d["eventType"].as_str() {
                Some("InputVolumeMeters") => {
                    for i in d["eventData"]["inputs"].as_array().into_iter().flatten() {
                        let name = i["inputName"].as_str().unwrap_or("");
                        // inputLevelsMul: por canal, [magnitude, pico, pico de entrada]; usa o maior pico.
                        let peak = i["inputLevelsMul"].as_array().into_iter().flatten().filter_map(|c| c[1].as_f64()).fold(0.0, f64::max);
                        if let Some(e) = m.inputs.iter_mut().find(|e| e.0 == name) {
                            e.3 = db(peak);
                        }
                    }
                }
                Some("InputMuteStateChanged") => {
                    let name = d["eventData"]["inputName"].as_str().unwrap_or("");
                    if let Some(e) = m.inputs.iter_mut().find(|e| e.0 == name) {
                        e.2 = d["eventData"]["inputMuted"] == true;
                    }
                }
                _ => {}
            }
        }
    })();
    let mut m = METER.lock().unwrap();
    m.started = false;
    m.error = result.err();
}

/// Pico recente de cada microfone do OBS, em dB (0 = máximo), e se está mudo no OBS.
#[tauri::command]
pub fn obs_levels(ctx: State<'_, Ctx>) -> R<Value> {
    let mut m = METER.lock().unwrap();
    m.last_read = Some(Instant::now());
    if !m.started {
        if let Some(e) = m.error.take() {
            return Err(e);
        }
        m.started = true;
        m.inputs.clear();
        let (h, p, pw) = config(&ctx);
        std::thread::spawn(move || run_meter(h, p, pw));
    }
    let mics: Vec<Value> = m.inputs.iter().filter(|i| i.1).map(|i| json!({ "name": i.0, "muted": i.2, "db": (i.3 * 10.0).round() / 10.0 })).collect();
    Ok(json!({ "mics": mics }))
}

#[tauri::command]
pub fn obs_config(ctx: State<'_, Ctx>) -> Value {
    let (host, port, pw) = config(&ctx);
    json!({ "host": host, "port": port, "hasPassword": !pw.is_empty() })
}

/// Guarda e testa. Senha None mantém a atual; "" apaga.
#[tauri::command(async)]
pub fn obs_set_config(ctx: State<'_, Ctx>, host: String, port: u16, password: Option<String>) -> R<()> {
    let host = host.trim().to_string();
    let pw = password.unwrap_or_else(|| config(&ctx).2);
    if pw.len() > 200 {
        return Err("Senha longa demais.".into());
    }
    let mut ws = connect(&host, port, &pw, 0)?;
    let _ = ws.close(None);
    crate::secrets::set("obs", &pw)?;
    ctx.db.lock().unwrap().kv_set("obs", &json!({ "host": host, "port": port }))?;
    drop_conn();
    Ok(())
}

#[cfg(test)]
mod tests {
    #[test]
    fn auth_matches_protocol_example() {
        // base64(sha256(base64(sha256(senha + salt)) + challenge)), conferido com o crypto do Node.
        assert_eq!(super::auth("supersecretpassword", "lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=", "+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY="), "1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=");
    }

    #[test]
    fn decibels() {
        assert_eq!(super::db(1.0), 0.0);
        assert!((super::db(0.5) + 6.02).abs() < 0.01);
        assert_eq!(super::db(0.0), -100.0);
    }

    #[test]
    fn mics_are_input_captures() {
        assert!(super::is_mic("wasapi_input_capture"));
        assert!(!super::is_mic("wasapi_output_capture"));
        assert!(!super::is_mic("dshow_input"));
    }
}
