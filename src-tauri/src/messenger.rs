// WhatsApp e Telegram: os apps web oficiais, cada um num WebView2 próprio (perfil separado, o QR fica salvo),
// desenhado por cima do espaço vazio do widget. Só aquele site carrega ali; links vão para o navegador.
// Microfone, câmera e notificações: o WebView2 pergunta com a caixa de permissão do próprio Edge.
// Nenhum comando do app é acessível desses sites (não estão nas capacidades nem passam pelo filtro de IPC).
use crate::Ctx;
use serde::Deserialize;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, WebviewBuilder, WebviewUrl};
use tauri_plugin_opener::OpenerExt;

type R<T> = Result<T, String>;

fn service(name: &str) -> R<(&'static str, &'static str, &'static str)> {
    match name {
        "whatsapp" => Ok(("WhatsApp", "https://web.whatsapp.com/", "web.whatsapp.com")),
        "telegram" => Ok(("Telegram", "https://web.telegram.org/a/", "web.telegram.org")),
        _ => Err("Serviço desconhecido.".into()),
    }
}
fn label(name: &str) -> String {
    format!("msg-{name}")
}

#[derive(Deserialize)]
pub struct Rect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// "(3) WhatsApp", "Telegram (3)" → 3.
pub fn unread_from_title(t: &str) -> u32 {
    t.find('(').and_then(|i| t[i + 1..].split(')').next()).and_then(|n| n.parse().ok()).unwrap_or(0)
}

/// Põe o mensageiro sobre o espaço do widget (rect) ou o esconde (None). Cria na primeira vez.
#[tauri::command(async)]
pub fn messenger_place(app: AppHandle, ctx: State<Ctx>, service: String, rect: Option<Rect>, pause: Option<bool>) -> R<()> {
    let (_, url, host) = self::service(&service)?;
    let lbl = label(&service);
    let wv = match app.get_webview(&lbl) {
        Some(w) => w,
        None => {
            let Some(r) = &rect else { return Ok(()) }; // escondido e ainda não criado: nada a fazer
            let window = app.get_window("main").ok_or("Janela não encontrada.")?;
            let open = app.clone();
            let open2 = app.clone();
            let svc = service.clone();
            let emit = app.clone();
            let b = WebviewBuilder::new(&lbl, WebviewUrl::External(url.parse().unwrap()))
                .data_directory(ctx.dir.join("messengers").join(&service))
                .on_navigation(move |u| {
                    if u.host_str() == Some(host) || u.scheme() == "about" || u.scheme() == "blob" {
                        return true;
                    }
                    if matches!(u.scheme(), "http" | "https") {
                        let _ = open.opener().open_url(u.as_str(), None::<&str>);
                    }
                    false
                })
                .on_new_window(move |u, _| {
                    if matches!(u.scheme(), "http" | "https") {
                        let _ = open2.opener().open_url(u.as_str(), None::<&str>);
                    }
                    tauri::webview::NewWindowResponse::Deny
                })
                .on_document_title_changed(move |_, title| {
                    let _ = emit.emit("messenger:unread", serde_json::json!({ "service": svc, "count": unread_from_title(&title) }));
                });
            window.add_child(b, LogicalPosition::new(r.x, r.y), LogicalSize::new(r.w.max(1.0), r.h.max(1.0))).map_err(|e| e.to_string())?
        }
    };
    match rect {
        Some(r) if r.w > 0.0 && r.h > 0.0 => {
            let _ = wv.set_position(LogicalPosition::new(r.x, r.y));
            let _ = wv.set_size(LogicalSize::new(r.w, r.h));
            next_turn(&service);
            let _ = wv.show();
            rest(&wv, Rest::Awake);
        }
        _ => {
            let _ = wv.hide();
            // Hidden it keeps running (messages, unread count) on less memory; paused only if the user chose it.
            rest(&wv, Rest::Light);
            let turn = next_turn(&service);
            if pause == Some(true) {
                std::thread::spawn(move || {
                    std::thread::sleep(PAUSE_AFTER);
                    if current_turn(&service) == turn {
                        rest(&wv, Rest::Paused);
                    }
                });
            }
        }
    }
    Ok(())
}

/// How long a messenger stays hidden before it is paused (when the user turned pausing on).
const PAUSE_AFTER: std::time::Duration = std::time::Duration::from_secs(120);
static TURNS: std::sync::Mutex<Vec<(String, u64)>> = std::sync::Mutex::new(Vec::new());
/// Each show/hide starts a new turn, so a pending pause from an older hide does nothing.
fn next_turn(service: &str) -> u64 {
    let mut t = TURNS.lock().unwrap();
    match t.iter_mut().find(|(s, _)| s == service) {
        Some((_, n)) => {
            *n += 1;
            *n
        }
        None => {
            t.push((service.into(), 1));
            1
        }
    }
}
fn current_turn(service: &str) -> u64 {
    TURNS.lock().unwrap().iter().find(|(s, _)| s == service).map_or(0, |(_, n)| *n)
}

#[derive(Clone, Copy)]
enum Rest {
    Awake,
    Light,
    Paused,
}

/// WebView2 memory level, and suspend/resume (suspend only works while hidden; showing resumes it).
#[cfg(windows)]
fn rest(wv: &tauri::Webview, how: Rest) {
    let _ = wv.with_webview(move |p| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use windows_core::Interface;
        let Ok(core) = p.controller().CoreWebView2() else { return };
        if let Ok(c) = core.cast::<ICoreWebView2_19>() {
            let level = if matches!(how, Rest::Awake) { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW };
            let _ = c.SetMemoryUsageTargetLevel(level);
        }
        if let Ok(c) = core.cast::<ICoreWebView2_3>() {
            match how {
                Rest::Awake => {
                    let _ = c.Resume();
                }
                Rest::Paused => {
                    let _ = c.TrySuspend(&webview2_com::TrySuspendCompletedHandler::create(Box::new(|_, _| Ok(()))));
                }
                Rest::Light => {}
            }
        }
    });
}
#[cfg(not(windows))]
fn rest(_: &tauri::Webview, _: Rest) {}

/// Durante a gravação: silencia (ou devolve) o som do WhatsApp e do Telegram, para nenhum aviso entrar no áudio.
#[tauri::command]
pub fn messenger_quiet(app: AppHandle, on: bool) {
    for s in ["whatsapp", "telegram"] {
        if let Some(wv) = app.get_webview(&label(s)) {
            mute(&wv, on);
        }
    }
}
#[cfg(windows)]
fn mute(wv: &tauri::Webview, on: bool) {
    let _ = wv.with_webview(move |p| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use windows_core::Interface;
        if let Ok(c) = p.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_8>()) {
            let _ = c.SetIsMuted(on);
        }
    });
}
#[cfg(not(windows))]
fn mute(_: &tauri::Webview, _: bool) {}

#[tauri::command]
pub fn messenger_reload(app: AppHandle, service: String) -> R<()> {
    if let Some(w) = app.get_webview(&label(&service)) {
        w.reload().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Sair da conta neste computador: confirma, fecha o mensageiro e apaga só o perfil dele.
#[tauri::command(async)]
pub fn messenger_logout(app: AppHandle, ctx: State<Ctx>, service: String) -> R<bool> {
    let (name, _, _) = self::service(&service)?;
    let msg = format!("Sair do {name} neste computador?\n\nApaga a sessão salva aqui. Para entrar de novo, leia o QR code com o celular. Suas conversas continuam no celular.");
    if !crate::cmd::confirm(&app, &format!("Sair do {name}"), &msg, &format!("Sair do {name}"), "Cancelar") {
        return Ok(false);
    }
    if let Some(w) = app.get_webview(&label(&service)) {
        let _ = w.close();
    }
    let dir = ctx.dir.join("messengers").join(&service);
    // O WebView2 solta os arquivos alguns instantes depois de fechar.
    for _ in 0..20 {
        if !dir.exists() || std::fs::remove_dir_all(&dir).is_ok() {
            return Ok(true);
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
    }
    Err("Não foi possível apagar a sessão agora. Feche o VertigOS e tente de novo.".into())
}

/// Chamadas do WhatsApp existem só no app dele para Windows: abre o app, ou a página oficial de download.
#[tauri::command]
pub fn messenger_open_whatsapp_app(app: AppHandle) -> R<&'static str> {
    if app.opener().open_url("whatsapp://", None::<&str>).is_ok() {
        return Ok("app");
    }
    app.opener().open_url("https://www.whatsapp.com/download", None::<&str>).map_err(|e| e.to_string())?;
    Ok("download")
}

#[cfg(test)]
mod tests {
    #[test]
    fn unread() {
        assert_eq!(super::unread_from_title("(3) WhatsApp"), 3);
        assert_eq!(super::unread_from_title("Telegram (12)"), 12);
        assert_eq!(super::unread_from_title("WhatsApp"), 0);
    }
}
