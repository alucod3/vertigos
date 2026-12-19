// "Música": o que qualquer player do Windows está tocando (app do Spotify, navegador, o próprio VertigOS) pelos
// controles de mídia do sistema (SMTC), e links do Spotify abertos no app dele. Lido direto da API do Windows numa
// thread própria, aberta no primeiro uso e encerrada depois de um minuto parada: widget ocioso não custa nada.
use serde_json::{json, Value};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const COMMANDS: &[&str] = &["state", "resend", "toggle", "next", "prev", "pause"];

type Job = (String, String, Sender<Value>);
static WORKER: LazyLock<Mutex<(Option<Sender<Job>>, Instant)>> = LazyLock::new(|| {
    // Encerra a thread depois de 60 s sem pedidos (fechar o canal termina o laço dela).
    std::thread::spawn(|| loop {
        std::thread::sleep(Duration::from_secs(15));
        let mut w = WORKER.lock().unwrap();
        if w.0.is_some() && w.1.elapsed() > Duration::from_secs(60) {
            w.0 = None;
        }
    });
    Mutex::new((None, Instant::now()))
});

/// Um comando por vez; cada um recebe um JSON de volta.
pub fn ask(cmd: &str, app_id: &str) -> Value {
    let mut w = WORKER.lock().unwrap();
    w.1 = Instant::now();
    if w.0.is_none() {
        let (tx, rx) = channel::<Job>();
        std::thread::spawn(move || smtc::serve(rx));
        w.0 = Some(tx);
    }
    let (reply, answer) = channel();
    if w.0.as_ref().unwrap().send((cmd.into(), app_id.into(), reply)).is_err() {
        w.0 = None;
        return json!({ "error": "A leitura de mídia fechou." });
    }
    match answer.recv_timeout(Duration::from_secs(8)) {
        Ok(v) => v,
        Err(_) => {
            w.0 = None; // a thread presa fica para trás; o próximo pedido abre outra
            json!({ "error": "O Windows demorou para responder." })
        }
    }
}

#[cfg(windows)]
mod smtc {
    use super::{json, Receiver, Value};
    use base64::Engine;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Storage::Streams::DataReader;

    pub fn serve(rx: Receiver<super::Job>) {
        unsafe {
            let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED);
        }
        let mgr = Manager::RequestAsync().and_then(|op| op.join());
        let mut last = (String::new(), Value::Null); // capa enviada só quando a faixa muda
        for (cmd, app, reply) in rx {
            let out = match &mgr {
                Err(e) => json!({ "error": format!("Controles de mídia indisponíveis: {}", e.message()) }),
                Ok(m) => run(m, &cmd, &app, &mut last).unwrap_or_else(|e| json!({ "error": e.message().to_string() })),
            };
            let _ = reply.send(out);
        }
    }

    fn status(s: Status) -> &'static str {
        match s {
            Status::Playing => "Playing",
            Status::Paused => "Paused",
            Status::Stopped => "Stopped",
            Status::Changing => "Changing",
            Status::Opened => "Opened",
            _ => "Closed",
        }
    }
    fn playing(s: &Session) -> bool {
        s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).map_or(false, |p| p == Status::Playing)
    }

    /// O app pedido; senão o que estiver tocando (Spotify primeiro); senão o que o Windows chama de atual.
    fn session(m: &Manager, app: &str) -> windows::core::Result<Option<Session>> {
        let all: Vec<Session> = m.GetSessions()?.into_iter().collect();
        let id = |s: &Session| s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default();
        if let Some(s) = all.iter().find(|s| !app.is_empty() && id(s) == app) {
            return Ok(Some(s.clone()));
        }
        let mut on: Vec<&Session> = all.iter().filter(|s| playing(s)).collect();
        on.sort_by_key(|s| !id(s).contains("Spotify"));
        if let Some(s) = on.first() {
            return Ok(Some((*s).clone()));
        }
        Ok(m.GetCurrentSession().ok())
    }

    fn art(p: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties) -> windows::core::Result<Value> {
        let stream = p.Thumbnail()?.OpenReadAsync()?.join()?;
        let size = stream.Size()?;
        if size == 0 || size >= 1 << 20 {
            return Ok(Value::Null);
        }
        let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
        reader.LoadAsync(size as u32)?.join()?;
        let mut bytes = vec![0u8; size as usize];
        reader.ReadBytes(&mut bytes)?;
        Ok(json!(format!("data:{};base64,{}", stream.ContentType()?, base64::engine::general_purpose::STANDARD.encode(bytes))))
    }

    fn run(m: &Manager, cmd: &str, app: &str, last: &mut (String, Value)) -> windows::core::Result<Value> {
        if cmd != "state" && cmd != "resend" {
            let Some(s) = session(m, app)? else { return Ok(json!({ "running": false })) };
            let op = match cmd {
                "toggle" => s.TryTogglePlayPauseAsync()?,
                "next" => s.TrySkipNextAsync()?,
                "prev" => s.TrySkipPreviousAsync()?,
                _ => s.TryPauseAsync()?,
            };
            return Ok(json!({ "ok": op.join()? }));
        }
        if cmd == "resend" {
            last.0.clear();
        }
        let sources: Vec<Value> = m
            .GetSessions()?
            .into_iter()
            .map(|s| json!({ "app": s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default(), "status": s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).map_or("Closed", status) }))
            .collect();
        let Some(s) = session(m, app)? else { return Ok(json!({ "running": false, "sources": sources })) };
        let p = s.TryGetMediaPropertiesAsync()?.join()?;
        let (title, artist, album) = (p.Title()?.to_string(), p.Artist()?.to_string(), p.AlbumTitle()?.to_string());
        let key = format!("{title}|{artist}|{album}");
        let mut art_out = None;
        if key != last.0 {
            last.0 = key.clone();
            last.1 = art(&p).unwrap_or(Value::Null);
            art_out = Some(last.1.clone());
        }
        let info = s.GetPlaybackInfo()?;
        let c = info.Controls()?;
        let tl = s.GetTimelineProperties()?;
        let secs = |d: windows::Foundation::TimeSpan| d.Duration as f64 / 1e7;
        let mut out = json!({
            "running": true, "app": s.SourceAppUserModelId()?.to_string(), "sources": sources, "key": key,
            "title": title, "artist": artist, "album": album,
            "status": status(info.PlaybackStatus()?),
            "canNext": c.IsNextEnabled()?, "canPrev": c.IsPreviousEnabled()?, "canToggle": c.IsPlayPauseToggleEnabled()?,
            "position": secs(tl.Position()?), "duration": secs(tl.EndTime()?),
            // DateTime: 100 ns desde 1601 → ms desde 1970.
            "at": (tl.LastUpdatedTime()?.UniversalTime - 116_444_736_000_000_000) / 10_000,
        });
        if let Some(a) = art_out {
            out["art"] = a;
        }
        Ok(out)
    }
}
#[cfg(not(windows))]
mod smtc {
    pub fn serve(rx: super::Receiver<super::Job>) {
        for (_, _, reply) in rx {
            let _ = reply.send(super::json!({ "error": "Só no Windows." }));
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
