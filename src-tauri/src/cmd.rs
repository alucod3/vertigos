// Comandos gerais: estado, banco, atalhos, rotinas, monitores, backups e diagnóstico.
// Todo alvo (arquivo, programa, link) vem do banco pelo id, nunca da tela.
use crate::entities::{HTTP, SCRIPT_EXT};
use crate::{db, monitor_id, save_window_state, Ctx};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::Path;
use std::sync::LazyLock;
use tauri::{AppHandle, Emitter, EventTarget, Manager, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

type R<T> = Result<T, String>;
const MAX_STATE_BYTES: usize = 5 * 1024 * 1024;
// Abrir isto executaria código. Scripts .bat/.cmd só como "Script autorizado" numa rotina.
static BLOCKED_EXT: LazyLock<regex::Regex> =
    LazyLock::new(|| regex::Regex::new(r"(?i)\.(bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msp|scr|reg|hta|cpl|com|pif)$").unwrap());

/// Pergunta numa caixa do Windows. Nunca na thread principal (os comandos que usam são async).
pub fn confirm(app: &AppHandle, title: &str, msg: &str, ok: &str, cancel: &str) -> bool {
    app.dialog()
        .message(msg)
        .title(title)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(ok.into(), cancel.into()))
        .blocking_show()
}

/// Avisa as outras janelas que uma coleção mudou, para recarregarem.
fn changed(app: &AppHandle, from: &str, entity: &str) {
    let from = from.to_string();
    let _ = app.emit_filter("db:changed", entity, |t| matches!(t, EventTarget::WebviewWindow { label } if *label != from));
    if entity == "routines" {
        crate::register_routine_keys(app);
    }
}

// ---- Estado da interface
#[tauri::command]
pub fn store_load(ctx: State<Ctx>) -> Value {
    let db = ctx.db.lock().unwrap();
    let state = db.kv_get("app_state");
    let source = db.recovered.clone().unwrap_or_else(|| if state.is_null() { "fresh" } else { "main" }.into());
    json!({ "state": state, "source": source, "problem": db.problem, "path": db.file, "migratedFrom": ctx.migrated_from })
}

#[tauri::command]
pub fn store_save(ctx: State<Ctx>, state: Value) -> R<Value> {
    if !state.is_object() {
        return Err("Estado inválido: esperado um objeto.".into());
    }
    if !state.get("version").is_some_and(Value::is_number) {
        return Err("Estado inválido: sem versão.".into());
    }
    if state.to_string().len() > MAX_STATE_BYTES {
        return Err("Estado maior que o limite de 5 MB.".into());
    }
    ctx.db.lock().unwrap().kv_set("app_state", &state)?;
    Ok(json!({ "ok": true, "savedAt": db::now() }))
}

// ---- Banco
#[tauri::command]
pub fn db_list(ctx: State<Ctx>, entity: String) -> R<Vec<Value>> {
    ctx.db.lock().unwrap().list(&entity)
}
#[tauri::command]
pub fn db_upsert(app: AppHandle, webview: tauri::Webview, ctx: State<Ctx>, entity: String, rec: Value) -> R<Value> {
    let saved = ctx.db.lock().unwrap().upsert(&entity, &rec)?;
    changed(&app, webview.label(), &entity);
    Ok(saved)
}
#[tauri::command]
pub fn db_remove(app: AppHandle, webview: tauri::Webview, ctx: State<Ctx>, entity: String, id: String) -> R<bool> {
    ctx.db.lock().unwrap().remove(&entity, &id)?;
    changed(&app, webview.label(), &entity);
    Ok(true)
}
#[tauri::command]
pub fn db_restore(app: AppHandle, webview: tauri::Webview, ctx: State<Ctx>, entity: String, id: String) -> R<Option<Value>> {
    let r = ctx.db.lock().unwrap().restore(&entity, &id)?;
    changed(&app, webview.label(), &entity);
    Ok(r)
}
#[tauri::command]
pub fn db_search(ctx: State<Ctx>, q: String) -> R<Vec<Value>> {
    ctx.db.lock().unwrap().search(&q)
}
#[tauri::command]
pub fn db_history(ctx: State<Ctx>, id: String) -> R<Vec<Value>> {
    ctx.db.lock().unwrap().history(&id)
}

// ---- Atalhos (Acesso rápido)
pub fn record_of(ctx: &Ctx, id: &str, entity: &str, missing: &str) -> R<Value> {
    match ctx.db.lock().unwrap().get(id) {
        Some((e, r)) if e == entity => Ok(r),
        _ => Err(missing.into()),
    }
}

fn path_problem(kind: &str, target: &str, scripts_ok: bool) -> Option<String> {
    if kind == "url" {
        return (!HTTP.is_match(target)).then(|| "O link precisa começar com http:// ou https://.".into());
    }
    let p = Path::new(target);
    if !p.is_absolute() {
        return Some("O caminho precisa ser completo (ex.: C:\\Pasta\\Arquivo).".into());
    }
    if !p.exists() {
        return Some("Não encontrado. O arquivo ou pasta foi movido, renomeado ou excluído.".into());
    }
    if kind == "script" {
        return (!SCRIPT_EXT.is_match(target)).then(|| "Só scripts .bat ou .cmd podem ser executados.".into());
    }
    if BLOCKED_EXT.is_match(target) {
        return Some(if scripts_ok {
            "Scripts e instaladores não abrem como arquivo. Para um .bat/.cmd, use o tipo \"Script autorizado\".".into()
        } else {
            "Scripts e instaladores não são abertos por segurança. Use uma rotina com \"Script autorizado\".".into()
        });
    }
    None
}

fn open_target(app: &AppHandle, kind: &str, target: &str) -> R<()> {
    if kind == "url" {
        app.opener().open_url(target, None::<&str>).map_err(|e| e.to_string())
    } else {
        app.opener().open_path(target, None::<&str>).map_err(|e| format!("O Windows não conseguiu abrir: {e}"))
    }
}

#[tauri::command]
pub fn shortcut_open(app: AppHandle, ctx: State<Ctx>, id: String) -> R<Value> {
    let s = record_of(&ctx, &id, "shortcuts", "Atalho não encontrado.")?;
    let (kind, target) = (s["kind"].as_str().unwrap_or(""), s["target"].as_str().unwrap_or(""));
    if let Some(p) = path_problem(kind, target, false) {
        return Ok(json!({ "ok": false, "error": p }));
    }
    if let Err(e) = open_target(&app, kind, target) {
        return Ok(json!({ "ok": false, "error": e }));
    }
    // Contagem de uso: o Acesso rápido ordena pelos mais usados.
    let mut rec = s.clone();
    rec["uses"] = json!(s["uses"].as_i64().unwrap_or(0) + 1);
    rec["usedAt"] = json!(db::now());
    let _ = ctx.db.lock().unwrap().upsert("shortcuts", &rec);
    let _ = app.emit("db:changed", "shortcuts");
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn shortcut_check(ctx: State<Ctx>) -> R<Value> {
    let list = ctx.db.lock().unwrap().list("shortcuts")?;
    Ok(Value::Object(list.iter().map(|s| (s["id"].as_str().unwrap_or("").to_string(), json!(path_problem(s["kind"].as_str().unwrap_or(""), s["target"].as_str().unwrap_or(""), false)))).collect()))
}

/// Ícone do arquivo/programa (PNG em data URL), pela API do Windows via PowerShell; guardado em memória.
#[tauri::command(async)]
pub fn shortcut_icon(ctx: State<Ctx>, id: String) -> R<Option<String>> {
    let s = record_of(&ctx, &id, "shortcuts", "Atalho não encontrado.")?;
    let target = s["target"].as_str().unwrap_or("").to_string();
    if s["kind"] == "url" || !Path::new(&target).exists() {
        return Ok(None);
    }
    if let Some(hit) = ctx.icons.lock().unwrap().get(&target) {
        return Ok(hit.clone());
    }
    let ps = "Add-Type -AssemblyName System.Drawing; $p=$env:VT_ICON_PATH; if (Test-Path -LiteralPath $p -PathType Container) { exit }; $i=[System.Drawing.Icon]::ExtractAssociatedIcon($p); $m=New-Object IO.MemoryStream; $i.ToBitmap().Save($m,[System.Drawing.Imaging.ImageFormat]::Png); [Convert]::ToBase64String($m.ToArray())";
    let out = hidden("powershell.exe").args(["-NoProfile", "-NonInteractive", "-Command", ps]).env("VT_ICON_PATH", &target).output().map_err(|e| e.to_string())?;
    let b64 = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let icon = (!b64.is_empty() && out.status.success()).then(|| format!("data:image/png;base64,{b64}"));
    ctx.icons.lock().unwrap().insert(target, icon.clone());
    Ok(icon)
}

/// Processo sem janela de console piscando.
pub fn hidden(exe: &str) -> std::process::Command {
    let mut c = std::process::Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    c
}

#[tauri::command(async)]
pub fn dialog_pick(app: AppHandle, kind: String) -> Option<String> {
    let d = app.dialog().file();
    let p = match kind.as_str() {
        "folder" => d.blocking_pick_folder(),
        "app" => d.add_filter("Aplicativos", &["exe", "lnk", "url"]).blocking_pick_file(),
        _ => d.blocking_pick_file(),
    };
    p.map(|p| p.to_string())
}

// ---- Captura
#[tauri::command]
pub fn capture_get_shortcut(ctx: State<Ctx>) -> Value {
    json!(ctx.keys.lock().unwrap().capture)
}
#[tauri::command]
pub fn capture_set_shortcut(app: AppHandle, ctx: State<Ctx>, accel: String) -> R<Value> {
    let accel = accel.trim().to_string();
    if accel.is_empty() || accel.len() > 60 {
        return Err("Atalho inválido.".into());
    }
    let prev = ctx.keys.lock().unwrap().capture.as_ref().map(|k| k.accelerator.clone()).unwrap_or_else(|| crate::DEFAULT_CAPTURE_KEY.into());
    let r = crate::register_capture(&app, &accel);
    if r.registered {
        save_window_state(&ctx, json!({ "captureShortcut": r.accelerator }));
        return Ok(json!(r));
    }
    let mut back = crate::register_capture(&app, &prev); // o antigo continua funcionando
    back.error = r.error;
    Ok(json!(back))
}
#[tauri::command]
pub fn capture_hide(app: AppHandle) -> bool {
    app.get_webview_window("capture").is_some_and(|w| w.hide().is_ok())
}
#[tauri::command(async)]
pub fn capture_show(app: AppHandle) -> bool {
    crate::show_capture(&app);
    true
}

// ---- Monitores
fn displays(app: &AppHandle) -> Vec<Value> {
    let primary = app.primary_monitor().ok().flatten().and_then(|m| m.name().cloned());
    let current = app.get_webview_window("main").and_then(|w| w.current_monitor().ok().flatten()).and_then(|m| m.name().cloned());
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let name = m.name().cloned().unwrap_or_default();
            let s = m.size();
            json!({
                "id": monitor_id(&name), "label": format!("Monitor {}", i + 1), "width": s.width, "height": s.height,
                "scale": m.scale_factor(), "portrait": s.height > s.width, "primary": Some(&name) == primary.as_ref(), "current": Some(&name) == current.as_ref(),
            })
        })
        .collect()
}
#[tauri::command]
pub fn display_list(app: AppHandle) -> Vec<Value> {
    displays(&app)
}
#[tauri::command]
pub fn display_use(app: AppHandle, ctx: State<Ctx>, id: u32) -> R<Vec<Value>> {
    let m = app.available_monitors().unwrap_or_default().into_iter().find(|m| monitor_id(m.name().map_or("", |s| s)) == id).ok_or("Monitor não encontrado.")?;
    let w = app.get_webview_window("main").ok_or("Janela não encontrada.")?;
    let a = m.work_area();
    let _ = w.unmaximize();
    let _ = w.set_position(a.position);
    let _ = w.set_size(a.size);
    save_window_state(&ctx, json!({ "preferredDisplayId": id, "maximized": false, "bounds": { "x": a.position.x, "y": a.position.y, "width": a.size.width, "height": a.size.height } }));
    Ok(displays(&app))
}

#[tauri::command]
pub fn open_external(app: AppHandle, url: String) -> R<()> {
    if !HTTP.is_match(&url) {
        return Err("Somente links http(s) são permitidos.".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

/// Copiar por aqui funciona mesmo com a janela sem foco (a API web recusa).
#[tauri::command]
pub fn clipboard_write(app: AppHandle, text: String) -> R<()> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    if text.len() > 1_000_000 {
        return Err("Texto inválido para copiar.".into());
    }
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

// ---- Backups
fn backup_list_of(ctx: &Ctx) -> Vec<Value> {
    let db = ctx.db.lock().unwrap();
    db::list_backups(&db.backups_dir)
        .into_iter()
        .filter_map(|name| {
            let m = std::fs::metadata(db.backups_dir.join(&name)).ok()?;
            let at = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as i64;
            Some(json!({ "name": name, "size": m.len(), "at": at }))
        })
        .collect()
}
#[tauri::command]
pub fn backup_list(ctx: State<Ctx>) -> Vec<Value> {
    backup_list_of(&ctx)
}
#[tauri::command]
pub fn backup_now(ctx: State<Ctx>) -> R<String> {
    let label = chrono::Local::now().format("%Y-%m-%d-manual-%H%M%S").to_string();
    let p = ctx.db.lock().unwrap().backup(&label)?;
    Ok(p.file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default())
}
#[tauri::command(async)]
pub fn backup_restore(app: AppHandle, ctx: State<Ctx>, name: String) -> R<bool> {
    let (file, dir) = {
        let db = ctx.db.lock().unwrap();
        if !db::list_backups(&db.backups_dir).contains(&name) {
            return Err("Backup não encontrado.".into());
        }
        (db.file.clone(), db.backups_dir.clone())
    };
    let msg = format!("Voltar seus dados para o backup {name}?\n\nTudo o que foi feito depois desse backup deixa de aparecer. Os dados de agora não são apagados: ficam guardados ao lado do banco, como \"vertigos.db.before-restore-…\". O VertigOS reinicia em seguida.");
    if !confirm(&app, "Restaurar backup", &msg, "Restaurar e reiniciar", "Cancelar") {
        return Ok(false);
    }
    let mut db = ctx.db.lock().unwrap();
    let safety = format!("{}.before-restore-{}", file.display(), db::now());
    db.backup_to(Path::new(&safety))?;
    ctx.log(&format!("restaurando {name} (cópia de segurança: {safety})"));
    // Fecha o arquivo antes de trocar (o Windows não deixa sobrescrever aberto).
    db.conn = rusqlite::Connection::open_in_memory().map_err(|e| e.to_string())?;
    for ext in ["-wal", "-shm"] {
        let _ = std::fs::remove_file(format!("{}{ext}", file.display()));
    }
    std::fs::copy(dir.join(&name), &file).map_err(|e| e.to_string())?;
    drop(db);
    app.restart();
}

// ---- Diagnóstico: versões, saúde do banco e memória; nunca conteúdo.
#[tauri::command(async)]
pub fn diag_info(app: AppHandle, ctx: State<Ctx>) -> R<Value> {
    use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
    let mut sys = System::new();
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_memory());
    // Este processo e todos os descendentes (os processos do WebView2 são filhos dele).
    let mut ours = vec![Pid::from_u32(std::process::id())];
    let mut grew = true;
    while grew {
        grew = false;
        for (pid, p) in sys.processes() {
            if !ours.contains(pid) && p.parent().is_some_and(|pp| ours.contains(&pp)) {
                ours.push(*pid);
                grew = true;
            }
        }
    }
    let mem: u64 = ours.iter().filter_map(|p| sys.process(*p)).map(|p| p.memory()).sum();
    let tail: Vec<String> = std::fs::read_to_string(&ctx.log_file).unwrap_or_default().lines().rev().take(20).map(str::to_string).collect::<Vec<_>>().into_iter().rev().collect();
    let backups = backup_list_of(&ctx);
    let stats = ctx.db.lock().unwrap().stats()?;
    Ok(json!({
        "app": app.package_info().version.to_string(), "tauri": tauri::VERSION, "webview": tauri::webview_version().unwrap_or_default(),
        "sqlite": rusqlite::version(), "os": System::long_os_version().unwrap_or_default(), "packaged": !cfg!(debug_assertions),
        "uptimeMin": START.elapsed().as_secs() / 60, "memoryMB": mem / 1024 / 1024, "processes": ours.len(),
        "db": stats, "backups": backups.len(), "lastBackup": backups.first().map(|b| b["name"].clone()),
        "dataDir": ctx.dir, "log": tail,
    }))
}
pub static START: LazyLock<std::time::Instant> = LazyLock::new(std::time::Instant::now);

#[tauri::command]
pub fn diag_open_folder(app: AppHandle, ctx: State<Ctx>) -> R<String> {
    app.opener().open_path(ctx.dir.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(String::new())
}
#[tauri::command]
pub fn log_renderer(ctx: State<Ctx>, msg: String) {
    ctx.log(&format!("tela: {msg}"));
}

// ---- Rotinas: só o que o usuário salvou, cada passo validado de novo na hora.
/// Pergunta uma vez por arquivo de script; um arquivo alterado precisa de nova autorização.
fn script_authorized(app: &AppHandle, ctx: &Ctx, file: &str) -> R<bool> {
    let hash = format!("{:x}", Sha256::digest(std::fs::read(file).map_err(|e| e.to_string())?));
    let mut ok = ctx.db.lock().unwrap().kv_get("authorized_scripts");
    if ok.get(file).and_then(Value::as_str) == Some(hash.as_str()) {
        return Ok(true);
    }
    let first = if ok.get(file).is_some() { "Este script mudou desde a última autorização." } else { "Executar este script?" };
    let msg = format!("{first}\n\n{file}\n\nEle roda com as mesmas permissões que você no Windows. Só autorize se você mesmo criou ou confia nele. Se o arquivo for alterado, o VertigOS pergunta de novo.");
    if !confirm(app, "Autorizar script", &msg, "Autorizar e executar", "Cancelar") {
        return Ok(false);
    }
    if !ok.is_object() {
        ok = json!({});
    }
    ok[file] = json!(hash);
    ctx.db.lock().unwrap().kv_set("authorized_scripts", &ok)?;
    Ok(true)
}

pub fn run_routine(app: &AppHandle, id: &str) -> R<Value> {
    let ctx = app.state::<Ctx>();
    let r = record_of(&ctx, id, "routines", "Rotina não encontrada.")?;
    let mut results = vec![];
    for a in r["actions"].as_array().cloned().unwrap_or_default() {
        let (kind, target) = (a["kind"].as_str().unwrap_or(""), a["target"].as_str().unwrap_or(""));
        let label = a["label"].as_str().filter(|l| !l.is_empty()).map(str::to_string).unwrap_or_else(|| Path::new(target).file_name().map_or(target.to_string(), |f| f.to_string_lossy().to_string()));
        let step = |ok: bool, error: Option<String>| json!({ "id": a["id"], "label": label, "ok": ok, "error": error });
        if let Some(p) = path_problem(kind, target, true) {
            results.push(step(false, Some(p)));
            continue;
        }
        if kind == "script" && !script_authorized(app, &ctx, target)? {
            results.push(step(false, Some("Não autorizado.".into())));
            continue;
        }
        results.push(match open_target(app, kind, target) {
            Ok(()) => step(true, None),
            Err(e) => step(false, Some(e)),
        });
    }
    Ok(json!({ "id": r["id"], "name": r["name"], "workspaceId": r["workspaceId"], "results": results }))
}

#[tauri::command(async)]
pub fn routine_run(app: AppHandle, id: String) -> R<Value> {
    run_routine(&app, &id)
}
#[tauri::command]
pub fn routine_keys(ctx: State<Ctx>) -> Value {
    json!(ctx.keys.lock().unwrap().routines)
}

// ---- Iniciar com o Windows
#[tauri::command]
pub fn system_get_login(app: AppHandle) -> bool {
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch().is_enabled().unwrap_or(false)
}
#[tauri::command]
pub fn system_set_login(app: AppHandle, on: bool) -> bool {
    use tauri_plugin_autostart::ManagerExt;
    let l = app.autolaunch();
    let _ = if on { l.enable() } else { l.disable() };
    l.is_enabled().unwrap_or(false)
}
