// Mídia local servida só por id (http://vmedia.localhost/<id>): a página nunca diz um caminho.
// Com suporte a Range, para o vídeo poder avançar e voltar.
use crate::cmd::record_of;
use crate::entities::MEDIA_EXT;
use crate::Ctx;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use tauri::http::{Request, Response};
use tauri::{AppHandle, Manager, State, UriSchemeContext, UriSchemeResponder, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

type R<T> = Result<T, String>;
const CHUNK: u64 = 4 * 1024 * 1024;

fn local_problem(m: &serde_json::Value) -> Option<String> {
    let p = m["path"].as_str().unwrap_or("");
    if p.is_empty() || !Path::new(p).is_absolute() || !MEDIA_EXT.is_match(p) {
        return Some("Arquivo de mídia inválido.".into());
    }
    (!Path::new(p).exists()).then(|| "Arquivo não encontrado. Foi movido, renomeado ou excluído.".into())
}

fn mime(p: &str) -> &'static str {
    match p.rsplit('.').next().unwrap_or("").to_lowercase().as_str() {
        "mp4" | "m4v" => "video/mp4",
        "webm" => "video/webm",
        "mkv" => "video/x-matroska",
        "mov" => "video/quicktime",
        "ogv" => "video/ogg",
        "mp3" => "audio/mpeg",
        "m4a" | "aac" => "audio/mp4",
        "wav" => "audio/wav",
        "ogg" | "opus" => "audio/ogg",
        "flac" => "audio/flac",
        _ => "application/octet-stream",
    }
}

fn respond(app: &AppHandle, req: &Request<Vec<u8>>) -> Result<Response<Vec<u8>>, u16> {
    let id = req.uri().path().trim_start_matches('/');
    let ctx = app.state::<Ctx>();
    let m = record_of(&ctx, id, "media", "").map_err(|_| 404u16)?;
    if local_problem(&m).is_some() {
        return Err(404);
    }
    let path = m["path"].as_str().unwrap();
    let mut f = std::fs::File::open(path).map_err(|_| 404u16)?;
    let len = f.metadata().map_err(|_| 500u16)?.len();
    let range = req.headers().get("range").and_then(|v| v.to_str().ok()).and_then(|r| r.strip_prefix("bytes=")).and_then(|r| r.split_once('-'));
    let (start, end, partial) = match range {
        Some((a, b)) => {
            let start: u64 = a.parse().unwrap_or(0);
            let end = b.parse::<u64>().unwrap_or(len.saturating_sub(1)).min(start + CHUNK - 1).min(len.saturating_sub(1));
            if start >= len {
                return Err(416);
            }
            (start, end, true)
        }
        None => (0, len.saturating_sub(1).min(CHUNK - 1), len > CHUNK),
    };
    let mut buf = vec![0; (end - start + 1) as usize];
    f.seek(SeekFrom::Start(start)).map_err(|_| 500u16)?;
    f.read_exact(&mut buf).map_err(|_| 500u16)?;
    let mut b = Response::builder().header("Content-Type", mime(path)).header("Accept-Ranges", "bytes").header("Content-Length", buf.len());
    if partial {
        b = b.status(206).header("Content-Range", format!("bytes {start}-{end}/{len}"));
    }
    b.body(buf).map_err(|_| 500)
}

pub fn serve(ctx: UriSchemeContext<'_, tauri::Wry>, req: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = ctx.app_handle().clone();
    std::thread::spawn(move || {
        let res = respond(&app, &req).unwrap_or_else(|code| Response::builder().status(code).body(vec![]).unwrap());
        responder.respond(res);
    });
}

#[tauri::command]
pub fn media_check(ctx: State<Ctx>, id: String) -> R<Option<String>> {
    let m = record_of(&ctx, &id, "media", "Mídia não encontrada.")?;
    Ok(if m["path"].is_string() { local_problem(&m) } else { None })
}

/// Uma janela de player, reaproveitada: nunca duas coisas tocando por engano. Ela mostra a página do próprio app
/// (#player=<id>), que embute o player como o widget faz.
#[tauri::command(async)]
pub fn media_window(app: AppHandle, ctx: State<Ctx>, id: String, on_top: bool, autoplay: bool) -> R<()> {
    let m = record_of(&ctx, &id, "media", "Mídia não encontrada.")?;
    if m["path"].is_string() {
        if let Some(p) = local_problem(&m) {
            return Err(p);
        }
    }
    let hash = format!("index.html#player={id}&autoplay={}", autoplay as u8);
    let title = m["title"].as_str().unwrap_or("Player");
    if let Some(w) = app.get_webview_window("player") {
        let _ = w.close();
    }
    let w = WebviewWindowBuilder::new(&app, "player", WebviewUrl::App(hash.into()))
        .use_https_scheme(true)
        .title(title)
        .inner_size(640.0, 400.0)
        .min_inner_size(280.0, 160.0)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .always_on_top(on_top)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    Ok(())
}

#[tauri::command(async)]
pub fn media_pick_file(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .add_filter("Áudio e vídeo", &["mp4", "webm", "mkv", "mov", "m4v", "ogv", "mp3", "m4a", "aac", "wav", "ogg", "opus", "flac"])
        .blocking_pick_file()
        .map(|p| p.to_string())
}

/// Sessão de foco: pausa o que toca nas janelas do app (vídeo local e players do YouTube) e nos outros players do
/// Windows (Spotify, navegador). Código fixo, sem entrada.
#[tauri::command(async)]
pub fn media_pause_all(app: AppHandle) -> usize {
    const JS: &str = r#"document.querySelectorAll('video,audio').forEach(m=>m.pause());document.querySelectorAll('iframe').forEach(f=>{try{f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":[]}','*')}catch{}})"#;
    let windows: Vec<_> = app.webview_windows().into_values().filter(|w| w.label() != "capture").collect();
    for w in &windows {
        let _ = w.eval(JS);
    }
    let _ = crate::music::ask("pause", "");
    windows.len()
}
