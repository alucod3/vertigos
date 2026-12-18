// Função "Ditado": voz para texto em qualquer programa, pelo Handy (github.com/cjpais/Handy, MIT), instalado pelo
// usuário. O Handy cuida do atalho global (Ctrl+Espaço), grava, transcreve neste computador e cola onde está o cursor.
// O VertigOS o mantém aberto (escondido), mostra o estado e os atalhos e lê o histórico. Só lê os arquivos do Handy.
use crate::cmd::hidden;
use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

pub const HANDY_RELEASES: &str = "https://github.com/cjpais/Handy/releases/latest";

/// Onde o instalador do Handy o coloca (por usuário primeiro, depois para todos).
pub fn find_handy(env: impl Fn(&str) -> Option<String>, exists: impl Fn(&PathBuf) -> bool) -> Option<PathBuf> {
    let dirs = [env("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Handy")), env("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Programs").join("Handy")), env("ProgramFiles").map(|d| PathBuf::from(d).join("Handy"))];
    dirs.into_iter().flatten().map(|d| d.join("handy.exe")).find(|p| exists(p))
}
fn handy() -> Option<PathBuf> {
    find_handy(|k| std::env::var(k).ok(), |p| p.exists())
}
fn data_dir() -> Option<PathBuf> {
    std::env::var("APPDATA").ok().map(|d| PathBuf::from(d).join("com.pais.handy"))
}

/// "ctrl+shift+space" → "Ctrl+Shift+Espaço".
pub fn pretty_key(k: &str) -> String {
    k.split('+')
        .map(|p| match p.to_lowercase().as_str() {
            "ctrl" => "Ctrl".into(),
            "shift" => "Shift".into(),
            "alt" => "Alt".into(),
            "space" => "Espaço".into(),
            "escape" => "Esc".into(),
            "super" | "meta" => "Win".into(),
            _ => {
                let mut c = p.chars();
                c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
            }
        })
        .collect::<Vec<String>>()
        .join("+")
}

/// Atalhos do próprio Handy, lidos das configurações dele.
pub fn handy_bindings(text: &str) -> Value {
    let Ok(s) = serde_json::from_str::<Value>(text) else { return Value::Null };
    let b = s.get("settings").unwrap_or(&s).get("bindings");
    let Some(b) = b.filter(|b| b.is_object()) else { return Value::Null };
    let get = |id: &str| b[id]["current_binding"].as_str().map(pretty_key);
    json!({ "transcribe": get("transcribe"), "cancel": get("cancel"), "postProcess": get("transcribe_with_post_process") })
}

fn running() -> bool {
    hidden("tasklist").args(["/FI", "IMAGENAME eq handy.exe", "/NH", "/FO", "CSV"]).output().is_ok_and(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("\"handy.exe\""))
}

fn launch(args: &[&str]) -> Result<(), String> {
    let exe = handy().ok_or("O Handy não está instalado.")?;
    hidden(&exe.to_string_lossy()).args(args).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn dictation_status() -> Value {
    if handy().is_none() {
        return json!({ "installed": false, "running": false, "bindings": null });
    }
    let bindings = data_dir().and_then(|d| std::fs::read_to_string(d.join("settings_store.json")).ok()).map_or(Value::Null, |t| handy_bindings(&t));
    json!({ "installed": true, "running": running(), "bindings": bindings })
}

/// Com a função instalada, o Handy fica rodando escondido (o ícone dele na bandeja fica, para poder fechá-lo).
#[tauri::command(async)]
pub fn dictation_ensure() -> Result<bool, String> {
    if handy().is_none() || running() {
        return Ok(false);
    }
    launch(&["--start-hidden"])?;
    Ok(true)
}

/// A janela do próprio Handy (modelos, idioma, atalhos).
#[tauri::command(async)]
pub fn dictation_open_handy() -> Result<bool, String> {
    launch(&[])?;
    Ok(true)
}

#[tauri::command(async)]
pub fn dictation_history(limit: Option<f64>) -> Vec<Value> {
    let Some(file) = data_dir().map(|d| d.join("history.db")).filter(|f| f.exists()) else { return vec![] };
    let n = limit.unwrap_or(10.0).clamp(1.0, 50.0) as i64;
    let Ok(db) = rusqlite::Connection::open_with_flags(&file, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY) else { return vec![] };
    let Ok(mut st) = db.prepare("SELECT id, timestamp, transcription_text, post_processed_text FROM transcription_history ORDER BY id DESC LIMIT ?") else { return vec![] };
    st.query_map([n], |r| {
        let ts: i64 = r.get(1)?;
        let text: Option<String> = r.get(2)?;
        let post: Option<String> = r.get(3)?;
        Ok(json!({ "id": r.get::<_, i64>(0)?, "at": if ts < 1_000_000_000_000 { ts * 1000 } else { ts }, "text": post.filter(|p| !p.is_empty()).or(text).unwrap_or_default() }))
    })
    .map(|it| it.filter_map(Result::ok).collect())
    .unwrap_or_default()
}

#[tauri::command]
pub fn dictation_install(app: AppHandle) -> Result<(), String> {
    app.opener().open_url(HANDY_RELEASES, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn finds_handy_and_reads_bindings() {
        let p = find_handy(|k| (k == "LOCALAPPDATA").then(|| "C:\\U\\L".to_string()), |p| p.ends_with("Programs\\Handy\\handy.exe"));
        assert!(p.unwrap().ends_with("Programs\\Handy\\handy.exe"));
        let b = handy_bindings(r#"{"settings":{"bindings":{"transcribe":{"current_binding":"ctrl+space"},"cancel":{"current_binding":"escape"}}}}"#);
        assert_eq!(b["transcribe"], "Ctrl+Espaço");
        assert_eq!(b["cancel"], "Esc");
        assert!(handy_bindings("not json").is_null());
    }
}
