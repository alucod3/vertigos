// "Controle do OBS": cenas, gravação e live pelo obs-websocket v5 (vem no OBS 28+: Ferramentas > Configurações do
// servidor WebSocket). Cada pedido abre uma conexão curta; endereço e senha ficam no banco local, só o Rust os usa.
use crate::Ctx;
use base64::Engine;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;
use tauri::State;
use tungstenite::{Message, WebSocket};

type R<T> = Result<T, String>;
type Ws = WebSocket<TcpStream>;

/// Pedidos que o widget pode fazer (os de leitura e os três botões).
const ALLOWED: &[&str] = &["GetSceneList", "GetRecordStatus", "GetStreamStatus", "SetCurrentProgramScene", "ToggleRecord", "ToggleStream"];

fn config(ctx: &Ctx) -> (String, u16, String) {
    let v = ctx.db.lock().unwrap().kv_get("obs");
    (v["host"].as_str().unwrap_or("127.0.0.1").to_string(), v["port"].as_u64().unwrap_or(4455) as u16, v["password"].as_str().unwrap_or("").to_string())
}

pub fn auth(password: &str, salt: &str, challenge: &str) -> String {
    let b64 = |b: &[u8]| base64::engine::general_purpose::STANDARD.encode(b);
    let secret = b64(&Sha256::digest(format!("{password}{salt}")));
    b64(&Sha256::digest(format!("{secret}{challenge}")))
}

fn read(ws: &mut Ws) -> R<Value> {
    loop {
        match ws.read().map_err(|e| format!("OBS fechou a conexão: {e}"))? {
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

fn connect(host: &str, port: u16, password: &str) -> R<Ws> {
    if !host.chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c)) || host.is_empty() || host.len() > 253 {
        return Err("Endereço do OBS inválido.".into());
    }
    let addr = (host, port).to_socket_addrs().map_err(|_| "Endereço do OBS não encontrado.")?.next().ok_or("Endereço do OBS não encontrado.")?;
    let tcp = TcpStream::connect_timeout(&addr, Duration::from_secs(2)).map_err(|_| "OBS fechado ou servidor WebSocket desligado (Ferramentas > Configurações do servidor WebSocket).")?;
    tcp.set_read_timeout(Some(Duration::from_secs(4))).ok();
    let (mut ws, _) = tungstenite::client(format!("ws://{host}:{port}"), tcp).map_err(|e| format!("Não conectou ao OBS: {e}"))?;
    let hello = read(&mut ws)?;
    let mut identify = json!({ "op": 1, "d": { "rpcVersion": 1, "eventSubscriptions": 0 } });
    if let Some(a) = hello["d"]["authentication"].as_object() {
        if password.is_empty() {
            return Err("O OBS pede senha: informe nas configurações do widget.".into());
        }
        identify["d"]["authentication"] = json!(auth(password, a["salt"].as_str().unwrap_or(""), a["challenge"].as_str().unwrap_or("")));
    }
    ws.send(Message::text(identify.to_string())).map_err(|e| e.to_string())?;
    let id = read(&mut ws)?;
    if id["op"] != 2 {
        return Err("O OBS não aceitou a conexão.".into());
    }
    Ok(ws)
}

fn request(ws: &mut Ws, kind: &str, data: Value) -> R<Value> {
    ws.send(Message::text(json!({ "op": 6, "d": { "requestType": kind, "requestId": kind, "requestData": data } }).to_string())).map_err(|e| e.to_string())?;
    loop {
        let v = read(ws)?;
        if v["op"] == 7 && v["d"]["requestId"] == kind {
            let st = &v["d"]["requestStatus"];
            if st["result"] != true {
                return Err(st["comment"].as_str().map_or_else(|| format!("O OBS recusou ({}).", st["code"]), str::to_string));
            }
            return Ok(v["d"]["responseData"].clone());
        }
    }
}

/// Cenas, cena atual, gravação e live.
#[tauri::command(async)]
pub fn obs_status(ctx: State<'_, Ctx>) -> R<Value> {
    let (h, p, pw) = config(&ctx);
    let mut ws = connect(&h, p, &pw)?;
    let scenes = request(&mut ws, "GetSceneList", json!({}))?;
    let rec = request(&mut ws, "GetRecordStatus", json!({}))?;
    let stream = request(&mut ws, "GetStreamStatus", json!({}))?;
    let _ = ws.close(None);
    // O OBS lista as cenas de baixo para cima.
    let names: Vec<Value> = scenes["scenes"].as_array().into_iter().flatten().rev().map(|s| s["sceneName"].clone()).collect();
    Ok(json!({
        "scene": scenes["currentProgramSceneName"], "scenes": names,
        "recording": rec["outputActive"], "recordMs": rec["outputDuration"],
        "streaming": stream["outputActive"], "streamMs": stream["outputDuration"],
    }))
}

#[tauri::command(async)]
pub fn obs_do(ctx: State<'_, Ctx>, action: String, scene: Option<String>) -> R<()> {
    if !ALLOWED.contains(&action.as_str()) || action.starts_with("Get") {
        return Err("Ação inválida.".into());
    }
    let data = match (action.as_str(), scene) {
        ("SetCurrentProgramScene", Some(s)) if s.len() <= 200 => json!({ "sceneName": s }),
        ("SetCurrentProgramScene", _) => return Err("Escolha uma cena.".into()),
        _ => json!({}),
    };
    let (h, p, pw) = config(&ctx);
    let mut ws = connect(&h, p, &pw)?;
    request(&mut ws, &action, data)?;
    let _ = ws.close(None);
    Ok(())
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
    let mut ws = connect(&host, port, &pw)?;
    let _ = ws.close(None);
    ctx.db.lock().unwrap().kv_set("obs", &json!({ "host": host, "port": port, "password": pw }))
}

#[cfg(test)]
mod tests {
    #[test]
    fn auth_matches_protocol_example() {
        // base64(sha256(base64(sha256(senha + salt)) + challenge)), conferido com o crypto do Node.
        assert_eq!(super::auth("supersecretpassword", "lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=", "+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY="), "1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=");
    }
}
