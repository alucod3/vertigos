// VertigOS em Rust (Tauri 2). A interface continua em React; tudo que toca o sistema (banco, arquivos, atalhos
// globais, rede, outros programas) mora aqui, atrás de comandos validados.
pub mod cmd;
pub mod db;
pub mod dictation;
pub mod entities;
pub mod ical;
pub mod info;
pub mod media;
pub mod messenger;
pub mod music;
pub mod update;
pub mod web;
pub mod home;
pub mod obs;
pub mod vault;
pub mod sensors;
pub mod secrets;

use db::Db;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

pub const DEFAULT_CAPTURE_KEY: &str = "Control+Shift+Space";
/// Janelas do próprio app: as únicas que chamam comandos (os sites dos mensageiros, nunca).
pub const APP_WINDOWS: &[&str] = &["main", "capture", "player", "prompter"];

#[derive(Clone, serde::Serialize)]
pub struct KeyStatus {
    pub accelerator: String,
    pub registered: bool,
    pub error: String,
}

pub enum Action {
    Capture,
    Routine(String),
}

#[derive(Default)]
pub struct Keys {
    pub capture: Option<KeyStatus>,
    pub routines: HashMap<String, Value>,
    pub actions: HashMap<u32, Action>,
}

pub struct Ctx {
    pub db: Mutex<Db>,
    pub dir: PathBuf,
    pub log_file: PathBuf,
    pub keys: Mutex<Keys>,
    pub ics: Mutex<HashMap<String, (Instant, String)>>,
    pub rates: Mutex<HashMap<String, (Instant, Value)>>,
    pub sys: Mutex<info::Sys>,
    pub icons: Mutex<HashMap<String, Option<String>>>,
    pub http: reqwest::Client,
}

impl Ctx {
    pub fn log(&self, msg: &str) {
        log_to(&self.log_file, msg)
    }
}

pub fn log_to(file: &PathBuf, msg: &str) {
    if std::fs::metadata(file).is_ok_and(|m| m.len() > 1_000_000) {
        let _ = std::fs::rename(file, file.with_extension("log.old"));
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(file) {
        let msg: String = msg.chars().take(4000).collect();
        let _ = writeln!(f, "{} {msg}", chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ"));
    }
}

/// Pasta de dados: %APPDATA%\vertigos (VERTIGOS_USER_DATA troca, para testes).
fn data_dir(app: &AppHandle) -> PathBuf {
    if let Ok(d) = std::env::var("VERTIGOS_USER_DATA") {
        return PathBuf::from(d);
    }
    app.path().data_dir().map(|d| d.join("vertigos")).unwrap_or_else(|_| PathBuf::from("vertigos-data"))
}

// ---- Janela principal: volta onde estava; senão no monitor vertical; nunca rouba o foco ao abrir.
fn window_state(ctx: &Ctx) -> Value {
    let v = ctx.db.lock().unwrap().kv_get("window_state");
    if v.is_object() { v } else { json!({}) }
}
pub fn save_window_state(ctx: &Ctx, patch: Value) {
    let mut s = window_state(ctx);
    if let (Some(o), Some(p)) = (s.as_object_mut(), patch.as_object()) {
        for (k, v) in p {
            o.insert(k.clone(), v.clone());
        }
    }
    let _ = ctx.db.lock().unwrap().kv_set("window_state", &s);
}

pub fn monitor_id(name: &str) -> u32 {
    name.bytes().fold(2166136261u32, |h, b| (h ^ b as u32).wrapping_mul(16777619))
}

fn initial_bounds(app: &AppHandle, ws: &Value) -> Option<(PhysicalPosition<i32>, PhysicalSize<u32>)> {
    let mons = app.available_monitors().ok()?;
    let area = |m: &tauri::Monitor| {
        let a = m.work_area();
        (a.position, a.size)
    };
    let saved = ws.get("bounds").and_then(|b| Some((b["x"].as_i64()? as i32, b["y"].as_i64()? as i32, b["width"].as_u64()? as u32, b["height"].as_u64()? as u32)));
    if let Some((x, y, w, h)) = saved {
        let visible = mons.iter().any(|m| {
            let (p, s) = area(m);
            x < p.x + s.width as i32 - 50 && x + w as i32 > p.x + 50 && y >= p.y - 10 && y < p.y + s.height as i32 - 50
        });
        if visible {
            return Some((PhysicalPosition::new(x, y), PhysicalSize::new(w, h)));
        }
    }
    let pref = ws.get("preferredDisplayId").and_then(Value::as_u64);
    if let Some(m) = mons.iter().find(|m| Some(monitor_id(m.name().map_or("", |s| s)) as u64) == pref).or_else(|| mons.iter().find(|m| m.size().height > m.size().width)) {
        return Some(area(m));
    }
    let m = app.primary_monitor().ok()??;
    let (p, s) = area(&m);
    let sc = m.scale_factor();
    let (w, h) = (((720.0 * sc) as u32).min(s.width), ((1200.0 * sc) as u32).min(s.height));
    Some((PhysicalPosition::new(p.x + (s.width - w) as i32, p.y), PhysicalSize::new(w, h)))
}

fn create_main(app: &AppHandle) -> tauri::Result<()> {
    let ctx = app.state::<Ctx>();
    let ws = window_state(&ctx);
    let w = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        // https://tauri.localhost: embeds like Twitch only play inside a secure page.
        .use_https_scheme(true)
        .title("VertigOS")
        .min_inner_size(360.0, 480.0)
        .decorations(false)
        .visible(false)
        .focused(false)
        .background_color(tauri::window::Color(12, 12, 14, 255))
        .on_page_load(|w, p| {
            if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) {
                let _ = w.show();
            }
        })
        .build()?;
    if let Some((pos, size)) = initial_bounds(app, &ws) {
        let _ = w.set_position(pos);
        let _ = w.set_size(size);
    }
    if ws.get("maximized") == Some(&json!(true)) {
        let _ = w.maximize();
    }
    let handle = app.clone();
    let last = Mutex::new(Instant::now());
    w.on_window_event(move |e| {
        // A janela de captura escondida não pode manter o app vivo.
        if let WindowEvent::Destroyed = e {
            return handle.exit(0);
        }
        let Some(w) = handle.get_webview_window("main") else { return };
        let ctx = handle.state::<Ctx>();
        match e {
            WindowEvent::Moved(_) | WindowEvent::Resized(_) | WindowEvent::CloseRequested { .. } => {
                let close = matches!(e, WindowEvent::CloseRequested { .. });
                let mut l = last.lock().unwrap();
                if !close && l.elapsed().as_millis() < 800 {
                    return;
                }
                *l = Instant::now();
                let max = w.is_maximized().unwrap_or(false);
                let mut patch = json!({ "maximized": max });
                if !max && !w.is_minimized().unwrap_or(false) {
                    if let (Ok(p), Ok(s)) = (w.outer_position(), w.outer_size()) {
                        patch["bounds"] = json!({ "x": p.x, "y": p.y, "width": s.width, "height": s.height });
                    }
                }
                save_window_state(&ctx, patch);
            }
            _ => {}
        }
    });
    Ok(())
}

// ---- Teleprompter em janela própria: pode ir para outro monitor, perto da lente. Abre o roteiro pelo id.
// async: no Windows, criar janela num comando síncrono trava a thread principal.
#[tauri::command(async)]
fn prompter_open(app: AppHandle, id: String) -> Result<(), String> {
    if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Roteiro inválido.".into());
    }
    if let Some(w) = app.get_webview_window("prompter") {
        let _ = w.close();
    }
    let w = WebviewWindowBuilder::new(&app, "prompter", WebviewUrl::App(format!("index.html#prompter={id}").into()))
        .use_https_scheme(true)
        .title("Teleprompter")
        .inner_size(900.0, 600.0)
        .min_inner_size(320.0, 240.0)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .build()
        .map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    Ok(())
}

// ---- Captura rápida: caixinha sempre por cima, no monitor do mouse. Digita, Enter, some.
pub fn show_capture(app: &AppHandle) {
    let w = match app.get_webview_window("capture") {
        Some(w) => w,
        None => {
            let Ok(w) = WebviewWindowBuilder::new(app, "capture", WebviewUrl::App("index.html#capture".into()))
                .use_https_scheme(true)
                .title("Captura rápida")
                .inner_size(560.0, 168.0)
                .decorations(false)
                .resizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .visible(false)
                .background_color(tauri::window::Color(20, 20, 23, 255))
                .build()
            else {
                return;
            };
            let h = app.clone();
            w.on_window_event(move |e| {
                if let WindowEvent::Focused(false) = e {
                    if let Some(w) = h.get_webview_window("capture") {
                        let _ = w.hide();
                    }
                }
            });
            w
        }
    };
    if let Ok(c) = app.cursor_position() {
        if let Ok(Some(m)) = app.monitor_from_point(c.x, c.y) {
            let a = m.work_area();
            let s = w.outer_size().unwrap_or(PhysicalSize::new(560, 168));
            let _ = w.set_position(PhysicalPosition::new(a.position.x + (a.size.width as i32 - s.width as i32) / 2, a.position.y + (a.size.height as f64 * 0.28) as i32));
        }
    }
    let _ = w.show();
    let _ = w.set_focus();
    let _ = w.emit_to("capture", "capture:shown", ());
}

// ---- Atalhos globais: captura + um por rotina. Quem já está em uso por outro programa volta como erro legível.
pub fn register_capture(app: &AppHandle, accel: &str) -> KeyStatus {
    let gs = app.global_shortcut();
    let ctx = app.state::<Ctx>();
    let mut keys = ctx.keys.lock().unwrap();
    if let Some(old) = keys.capture.as_ref().filter(|k| k.registered) {
        if let Ok(sc) = old.accelerator.parse::<Shortcut>() {
            let _ = gs.unregister(sc);
            keys.actions.remove(&sc.id());
        }
    }
    let status = match accel.parse::<Shortcut>() {
        Err(e) => KeyStatus { accelerator: accel.into(), registered: false, error: format!("Atalho inválido: {e}") },
        Ok(sc) => match gs.register(sc) {
            Ok(()) => {
                keys.actions.insert(sc.id(), Action::Capture);
                KeyStatus { accelerator: accel.into(), registered: true, error: String::new() }
            }
            Err(_) => KeyStatus { accelerator: accel.into(), registered: false, error: "Este atalho já está em uso por outro programa.".into() },
        },
    };
    keys.capture = Some(status.clone());
    status
}

pub fn register_routine_keys(app: &AppHandle) {
    let gs = app.global_shortcut();
    let ctx = app.state::<Ctx>();
    let routines = ctx.db.lock().unwrap().list("routines").unwrap_or_default();
    let mut keys = ctx.keys.lock().unwrap();
    let ids: Vec<u32> = keys.actions.iter().filter(|(_, a)| matches!(a, Action::Routine(_))).map(|(k, _)| *k).collect();
    for r in keys.routines.values() {
        if r.get("error").is_none() {
            if let Some(sc) = r["accelerator"].as_str().and_then(|a| a.parse::<Shortcut>().ok()) {
                let _ = gs.unregister(sc);
            }
        }
    }
    for id in ids {
        keys.actions.remove(&id);
    }
    keys.routines.clear();
    for r in routines {
        let (Some(id), Some(hk)) = (r["id"].as_str(), r["hotkey"].as_str()) else { continue };
        let error = match hk.parse::<Shortcut>() {
            Err(e) => Some(format!("Atalho inválido: {e}")),
            Ok(sc) if keys.actions.contains_key(&sc.id()) => Some("Já usado por outro atalho do VertigOS.".into()),
            Ok(sc) => match gs.register(sc) {
                Ok(()) => {
                    keys.actions.insert(sc.id(), Action::Routine(id.into()));
                    None
                }
                Err(_) => Some("Este atalho já está em uso por outro programa.".into()),
            },
        };
        let mut v = json!({ "accelerator": hk });
        if let Some(e) = error {
            v["error"] = json!(e);
        }
        keys.routines.insert(id.into(), v);
    }
}

fn on_shortcut(app: &AppHandle, sc: &Shortcut) {
    let ctx = app.state::<Ctx>();
    let action = match ctx.keys.lock().unwrap().actions.get(&sc.id()) {
        Some(Action::Capture) => None,
        Some(Action::Routine(id)) => Some(id.clone()),
        None => return,
    };
    match action {
        None => show_capture(app),
        Some(id) => {
            let app = app.clone();
            std::thread::spawn(move || {
                if let Ok(r) = cmd::run_routine(&app, &id) {
                    let _ = app.emit("routine:ran", r);
                }
            });
        }
    }
}

/// Só páginas do próprio app (nas janelas do app) chamam comandos.
fn trusted(w: &tauri::Webview) -> bool {
    APP_WINDOWS.contains(&w.label()) && w.url().is_ok_and(|u| trusted_url(&u, cfg!(debug_assertions)))
}
/// `localhost` é o servidor do Vite: só vale em build de debug; em release, só as páginas embutidas.
fn trusted_url(u: &url::Url, debug: bool) -> bool {
    u.scheme() == "tauri" || (u.host_str() == Some("tauri.localhost") && matches!(u.scheme(), "http" | "https")) || (debug && u.host_str() == Some("localhost"))
}

#[cfg(test)]
mod tests {
    use super::trusted_url;

    #[test]
    fn localhost_only_in_debug() {
        let u = |s: &str| url::Url::parse(s).unwrap();
        assert!(trusted_url(&u("http://tauri.localhost/index.html"), false));
        assert!(trusted_url(&u("https://tauri.localhost/index.html"), false));
        assert!(trusted_url(&u("tauri://localhost/index.html"), false));
        assert!(!trusted_url(&u("http://localhost:5199/"), false));
        assert!(trusted_url(&u("http://localhost:5199/"), true));
        assert!(!trusted_url(&u("https://evil.example/"), true));
    }
}

pub fn run() {
    let handler: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> = Box::new(tauri::generate_handler![
        cmd::store_load, cmd::store_save,
        cmd::db_list, cmd::db_upsert, cmd::db_remove, cmd::db_restore, cmd::db_search, cmd::db_history,
        cmd::shortcut_open, cmd::shortcut_check, cmd::shortcut_icon, cmd::dialog_pick,
        cmd::capture_get_shortcut, cmd::capture_set_shortcut, cmd::capture_hide, cmd::capture_show,
        cmd::display_list, cmd::display_use, cmd::open_external, cmd::clipboard_write,
        cmd::backup_list, cmd::backup_now, cmd::backup_restore,
        cmd::diag_info, cmd::diag_open_folder, cmd::log_renderer,
        cmd::routine_run, cmd::routine_keys, cmd::system_get_login, cmd::system_set_login,
        media::media_check, media::media_window, media::media_pick_file, media::media_pause_all,
        info::calendar_list, info::calendar_add, info::calendar_remove, info::calendar_events,
        info::weather_search, info::weather_get, info::info_rate, info::system_stats,
        dictation::dictation_status, dictation::dictation_ensure, dictation::dictation_open_handy, dictation::dictation_history, dictation::dictation_install,
        music::music_send, music::music_open_spotify,
        messenger::messenger_place, messenger::messenger_reload, messenger::messenger_logout, messenger::messenger_open_whatsapp_app,
        update::update_ready, update::update_now,
        web::feed_fetch, web::site_check,
        home::home_config, home::home_connect, home::home_disconnect, home::home_states, home::home_call,
        obs::obs_status, obs::obs_do, obs::obs_config, obs::obs_set_config, obs::obs_preview, obs::obs_check, obs::obs_levels,
        messenger::messenger_quiet, prompter_open,
        vault::vault_info, vault::vault_pick, vault::vault_list, vault::vault_search, vault::vault_read, vault::vault_open,
        sensors::sensors_read,
        win_minimize, win_toggle_maximize, win_close,
    ]);
    let mut builder = tauri::Builder::default();
    // A test copy with its own data folder runs beside the user's app instead of handing off to it.
    if let Some(d) = std::env::var_os("VERTIGOS_USER_DATA") {
        // Its own WebView2 profile too, so it never shares the browser of the installed app.
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", PathBuf::from(d).join("webview2"));
    } else {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }));
    }
    builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app, sc, ev| {
            if ev.state() == ShortcutState::Pressed {
                on_shortcut(app, sc)
            }
        }).build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .register_asynchronous_uri_scheme_protocol("vmedia", media::serve)
        .invoke_handler(move |invoke| {
            if !trusted(invoke.message.webview_ref()) {
                invoke.resolver.reject("IPC recusado: origem não confiável.");
                return true;
            }
            handler(invoke)
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let dir = data_dir(&handle);
            std::fs::create_dir_all(dir.join("logs"))?;
            let log_file = dir.join("logs").join("vertigos.log");
            let lf = log_file.clone();
            let prev = std::panic::take_hook();
            std::panic::set_hook(Box::new(move |p| {
                log_to(&lf, &format!("pânico: {p}"));
                prev(p)
            }));
            let db = match Db::open(dir.join("vertigos.db")) {
                Ok(db) => db,
                Err(e) => {
                    // Nunca começar do zero por cima de um banco ilegível: os dados ficam intactos no disco.
                    use tauri_plugin_dialog::DialogExt;
                    handle.dialog().message(format!("{e}\n\nNada foi apagado. Arquivo: {}", dir.join("vertigos.db").display())).title("VertigOS não pôde abrir seus dados").blocking_show();
                    std::process::exit(1);
                }
            };
            if let Some(p) = &db.problem {
                log_to(&log_file, &format!("banco: {p} → {}", db.recovered.as_deref().unwrap_or("")));
            }
            secrets::migrate(&db);
            if let Err(e) = db.backup(&db::today()) {
                log_to(&log_file, &format!("backup diário falhou: {e}"));
            }
            app.manage(Ctx {
                db: Mutex::new(db),
                dir,
                log_file,
                keys: Mutex::new(Keys::default()),
                ics: Mutex::new(HashMap::new()),
                rates: Mutex::new(HashMap::new()),
                sys: Mutex::new(info::Sys::default()),
                icons: Mutex::new(HashMap::new()),
                http: reqwest::Client::builder().user_agent("VertigOS").timeout(std::time::Duration::from_secs(15)).build()?,
            });
            let ctx = handle.state::<Ctx>();
            let accel = window_state(&ctx).get("captureShortcut").and_then(Value::as_str).unwrap_or(DEFAULT_CAPTURE_KEY).to_string();
            register_capture(&handle, &accel);
            register_routine_keys(&handle);
            create_main(&handle)?;
            update::start(&handle);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o VertigOS")
        .run(|app, e| {
            if let tauri::RunEvent::Exit = e {
                update::on_exit(app);
            }
        });
}

// Botões da barra de título (a janela não tem moldura do Windows).
#[tauri::command]
fn win_minimize(window: tauri::Window) {
    let _ = window.minimize();
}
#[tauri::command]
fn win_toggle_maximize(window: tauri::Window) {
    let _ = if window.is_maximized().unwrap_or(false) { window.unmaximize() } else { window.maximize() };
}
#[tauri::command]
fn win_close(window: tauri::Window) {
    let _ = window.close();
}
