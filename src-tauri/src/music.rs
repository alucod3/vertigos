// "Música": o que qualquer player do Windows está tocando (app do Spotify, navegador, o próprio VertigOS) pelos
// controles de mídia do sistema, e links do Spotify abertos no app dele. Um processo PowerShell, aberto no primeiro
// uso e fechado depois de um minuto parado: widget ocioso não custa nada.
use crate::cmd::hidden;
use base64::Engine;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Stdio};
use std::sync::mpsc::{channel, Receiver};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const SCRIPT: &str = include_str!("media-session.ps1");
const COMMANDS: &[&str] = &["state", "resend", "toggle", "next", "prev", "pause"];

struct Bridge {
    child: Child,
    stdin: ChildStdin,
    lines: Receiver<String>,
}
static BRIDGE: LazyLock<Mutex<(Option<Bridge>, Instant)>> = LazyLock::new(|| {
    // Fecha a ponte depois de 60 s sem pedidos.
    std::thread::spawn(|| loop {
        std::thread::sleep(Duration::from_secs(15));
        let mut b = BRIDGE.lock().unwrap();
        if b.0.is_some() && b.1.elapsed() > Duration::from_secs(60) {
            if let Some(mut x) = b.0.take() {
                let _ = x.child.kill();
            }
        }
    });
    Mutex::new((None, Instant::now()))
});

fn start() -> Result<Bridge, String> {
    let utf16: Vec<u8> = SCRIPT.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let enc = base64::engine::general_purpose::STANDARD.encode(utf16);
    let mut child = hidden("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", &enc])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Não foi possível abrir a ponte de mídia: {e}"))?;
    let stdin = child.stdin.take().unwrap();
    let out = child.stdout.take().unwrap();
    let (tx, lines) = channel();
    std::thread::spawn(move || {
        for line in BufReader::new(out).lines().map_while(Result::ok) {
            if !line.trim().is_empty() && tx.send(line).is_err() {
                break;
            }
        }
    });
    Ok(Bridge { child, stdin, lines })
}

/// Um comando por vez; cada um recebe uma linha JSON de volta.
pub fn ask(cmd: &str, app_id: &str) -> Value {
    let mut b = BRIDGE.lock().unwrap();
    b.1 = Instant::now();
    if b.0.is_none() {
        match start() {
            Ok(x) => b.0 = Some(x),
            Err(e) => return json!({ "error": e }),
        }
    }
    let br = b.0.as_mut().unwrap();
    while br.lines.try_recv().is_ok() {} // sobra de um pedido que estourou o tempo
    if writeln!(br.stdin, "{cmd} {app_id}").and_then(|_| br.stdin.flush()).is_err() {
        b.0 = None;
        return json!({ "error": "A ponte de mídia fechou." });
    }
    match br.lines.recv_timeout(Duration::from_secs(8)) {
        Ok(line) => serde_json::from_str(&line).unwrap_or_else(|_| json!({ "error": "Resposta inválida." })),
        Err(_) => {
            if let Some(mut x) = b.0.take() {
                let _ = x.child.kill(); // para respostas atrasadas não responderem o pedido errado
            }
            json!({ "error": "O Windows demorou para responder." })
        }
    }
}

#[tauri::command(async)]
pub fn music_send(cmd: String, app: Option<String>) -> Result<Value, String> {
    if !COMMANDS.contains(&cmd.as_str()) {
        return Err("Comando inválido.".into());
    }
    let id = app.filter(|a| a.len() <= 200 && !a.contains(['\r', '\n'])).unwrap_or_default();
    Ok(ask(&cmd, &id))
}

/// open.spotify.com/{tipo}/{id} ou spotify:{tipo}:{id} → spotify:{tipo}:{id}.
pub fn spotify_uri(raw: &str) -> Option<String> {
    static RE: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(r"^(?:https://open\.spotify\.com/(?:intl-[a-z-]+/)?|spotify:)(playlist|album|track|artist|show|episode)[/:]([A-Za-z0-9]{10,40})(?:[?#].*)?$").unwrap()
    });
    let c = RE.captures(raw.trim())?;
    Some(format!("spotify:{}:{}", &c[1], &c[2]))
}

/// O Spotify toca no app dele (o player web precisa de DRM). Sem o app: o site.
#[tauri::command]
pub fn music_open_spotify(app: AppHandle, url: String) -> Result<&'static str, String> {
    let uri = spotify_uri(&url).ok_or("Cole um link do Spotify (playlist, álbum, música, artista ou podcast).")?;
    if app.opener().open_url(&uri, None::<&str>).is_ok() {
        return Ok("app");
    }
    let parts: Vec<&str> = uri.split(':').collect();
    app.opener().open_url(format!("https://open.spotify.com/{}/{}", parts[1], parts[2]), None::<&str>).map_err(|e| e.to_string())?;
    Ok("web")
}

#[cfg(test)]
mod tests {
    #[test]
    fn spotify_links() {
        assert_eq!(super::spotify_uri("https://open.spotify.com/intl-pt/playlist/37i9dQZF1DXcBWIGoYBM5M?si=x").as_deref(), Some("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M"));
        assert_eq!(super::spotify_uri("spotify:album:1A2GTWGtFfWp7KSQTwWOyo").as_deref(), Some("spotify:album:1A2GTWGtFfWp7KSQTwWOyo"));
        assert!(super::spotify_uri("https://evil.com/playlist/37i9dQZF1DXcBWIGoYBM5M").is_none());
        assert!(super::spotify_uri("spotify:playlist:abc\" & calc").is_none());
    }
}
