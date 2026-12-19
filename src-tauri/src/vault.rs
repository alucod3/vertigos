// "Cofre do Obsidian": lista, busca e lê as notas .md de uma pasta que o usuário escolheu, e abre a nota no Obsidian.
// Só leitura, e nunca fora dessa pasta (todo caminho é conferido depois de resolvido).
use crate::Ctx;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

type R<T> = Result<T, String>;
const MAX_NOTES: usize = 5000;

fn root(ctx: &Ctx) -> R<PathBuf> {
    let p = ctx.db.lock().unwrap().kv_get("vault");
    let p = PathBuf::from(p.as_str().ok_or("Escolha a pasta do cofre.")?);
    p.is_dir().then_some(p).ok_or_else(|| "A pasta do cofre não existe mais. Escolha de novo.".into())
}

fn info(p: &Path) -> Value {
    json!({ "path": p.to_string_lossy(), "name": p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default() })
}

/// Arquivo .md dentro do cofre (sem ".." nem atalhos para fora dele).
pub fn inside(root: &Path, rel: &str) -> R<PathBuf> {
    let bad = || "Nota fora do cofre.".to_string();
    if rel.contains("..") || rel.split(['/', '\\']).any(|c| c.starts_with('.')) || Path::new(rel).is_absolute() || !rel.to_lowercase().ends_with(".md") {
        return Err(bad());
    }
    let p = root.join(rel).canonicalize().map_err(|_| "Nota não encontrada.")?;
    p.starts_with(root.canonicalize().map_err(|_| bad())?).then_some(p).ok_or_else(bad)
}

fn notes(root: &Path) -> Vec<(String, PathBuf, u64)> {
    let mut out = Vec::new();
    for e in walkdir::WalkDir::new(root).max_depth(12).into_iter().filter_entry(|e| e.depth() == 0 || !e.file_name().to_string_lossy().starts_with('.')).flatten() {
        if e.file_type().is_file() && e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("md")) {
            let rel = e.path().strip_prefix(root).unwrap_or(e.path()).to_string_lossy().replace('\\', "/");
            let mtime = e.metadata().ok().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64);
            out.push((rel, e.path().to_path_buf(), mtime));
            if out.len() >= MAX_NOTES {
                break;
            }
        }
    }
    out.sort_by(|a, b| b.2.cmp(&a.2));
    out
}

fn entry(rel: &str, mtime: u64) -> Value {
    let name = rel.rsplit('/').next().unwrap_or(rel).trim_end_matches(".md");
    let folder = rel.rsplit_once('/').map_or("", |(f, _)| f);
    json!({ "rel": rel, "name": name, "folder": folder, "mtime": mtime })
}

#[tauri::command]
pub fn vault_info(ctx: State<'_, Ctx>) -> Value {
    root(&ctx).map(|p| info(&p)).unwrap_or(Value::Null)
}

// async: a blocking dialog on the main thread would freeze every other command.
#[tauri::command(async)]
pub fn vault_pick(app: AppHandle, ctx: State<'_, Ctx>) -> R<Value> {
    let Some(p) = app.dialog().file().set_title("Pasta do cofre do Obsidian").blocking_pick_folder() else { return Ok(Value::Null) };
    let p = p.into_path().map_err(|e| e.to_string())?;
    ctx.db.lock().unwrap().kv_set("vault", &json!(p.to_string_lossy()))?;
    Ok(info(&p))
}

/// As notas mais recentes primeiro.
#[tauri::command(async)]
pub fn vault_list(ctx: State<'_, Ctx>) -> R<Vec<Value>> {
    Ok(notes(&root(&ctx)?).iter().map(|(r, _, m)| entry(r, *m)).collect())
}

/// Nome primeiro, depois o texto; até 50 resultados, com um trecho em volta do termo.
#[tauri::command(async)]
pub fn vault_search(ctx: State<'_, Ctx>, q: String) -> R<Vec<Value>> {
    let q = q.trim().to_lowercase();
    if q.is_empty() || q.len() > 200 {
        return Ok(vec![]);
    }
    let all = notes(&root(&ctx)?);
    let mut out: Vec<Value> = all.iter().filter(|(r, _, _)| r.to_lowercase().contains(&q)).take(50).map(|(r, _, m)| entry(r, *m)).collect();
    for (r, p, m) in &all {
        if out.len() >= 50 {
            break;
        }
        if r.to_lowercase().contains(&q) {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(p) else { continue };
        let low = text.to_lowercase();
        if let Some(i) = low.find(&q) {
            let start = low[..i].char_indices().rev().nth(40).map_or(0, |(j, _)| j);
            let snippet: String = text.get(start..).unwrap_or("").chars().take(120).collect();
            let mut e = entry(r, *m);
            e["snippet"] = json!(snippet.replace('\n', " "));
            out.push(e);
        }
    }
    Ok(out)
}

#[tauri::command(async)]
pub fn vault_read(ctx: State<'_, Ctx>, rel: String) -> R<String> {
    let p = inside(&root(&ctx)?, &rel)?;
    if std::fs::metadata(&p).map_err(|e| e.to_string())?.len() > 2_000_000 {
        return Err("Nota grande demais para mostrar aqui. Abra no Obsidian.".into());
    }
    std::fs::read_to_string(&p).map_err(|_| "Não foi possível ler a nota.".into())
}

#[tauri::command]
pub fn vault_open(app: AppHandle, ctx: State<'_, Ctx>, rel: String) -> R<()> {
    let r = root(&ctx)?;
    inside(&r, &rel)?;
    let name = r.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let mut u = url::Url::parse("obsidian://open").unwrap();
    u.query_pairs_mut().append_pair("vault", &name).append_pair("file", rel.trim_end_matches(".md"));
    app.opener().open_url(u.as_str(), None::<&str>).map_err(|_| "Não abriu o Obsidian. Ele está instalado?".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stays_inside_the_vault() {
        let dir = std::env::temp_dir().join(format!("vt-vault-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("Pasta")).unwrap();
        std::fs::create_dir_all(dir.join(".obsidian")).unwrap();
        std::fs::write(dir.join("Pasta").join("Ideia.md"), "texto").unwrap();
        std::fs::write(dir.join(".obsidian").join("x.md"), "oculto").unwrap();
        assert!(inside(&dir, "Pasta/Ideia.md").is_ok());
        assert!(inside(&dir, "../fora.md").is_err());
        assert!(inside(&dir, "C:/Windows/win.ini").is_err());
        assert!(inside(&dir, ".obsidian/app.md").is_err());
        assert!(inside(&dir, "Pasta/Ideia.txt").is_err());
        let n = notes(&dir);
        assert_eq!(n.len(), 1);
        assert_eq!(entry(&n[0].0, 0)["name"], "Ideia");
        std::fs::remove_dir_all(&dir).ok();
    }
}
