// SQLite: um registro por linha (JSON validado), lixeira de 30 dias, histórico de notas, backups diários.
use crate::entities::{describe, fold, is_entity, is_own, names, sanitize, search_text, unknown};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

const MIGRATIONS: &[&str] = &[r"CREATE TABLE records (
     id TEXT PRIMARY KEY,
     entity TEXT NOT NULL,
     data TEXT NOT NULL,
     search TEXT NOT NULL DEFAULT '',
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER
   );
   CREATE INDEX records_entity ON records(entity, deleted_at);
   CREATE TABLE note_history (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     note_id TEXT NOT NULL,
     title TEXT NOT NULL,
     body TEXT NOT NULL,
     saved_at INTEGER NOT NULL
   );
   CREATE INDEX note_history_note ON note_history(note_id, saved_at);
   CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);"];

const HISTORY_EVERY_MS: i64 = 5 * 60 * 1000;
const HISTORY_KEEP: i64 = 50;
const TRASH_DAYS: i64 = 30;
const BACKUPS_KEEP: usize = 7;

pub fn now() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}
pub fn today() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

pub struct Db {
    pub conn: Connection,
    pub file: PathBuf,
    pub backups_dir: PathBuf,
    /// "backup" ou "fresh" quando o arquivo estava danificado e foi trocado.
    pub recovered: Option<String>,
    pub problem: Option<String>,
}

type R<T> = Result<T, String>;
fn e(x: impl std::fmt::Display) -> String {
    x.to_string()
}

fn connect(file: &Path) -> R<Connection> {
    let c = Connection::open(file).map_err(e)?;
    c.execute_batch("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;").map_err(e)?;
    Ok(c)
}

fn quick_check(c: &Connection) -> R<String> {
    c.query_row("PRAGMA quick_check", [], |r| r.get(0)).map_err(e)
}

/// Mais novo primeiro, pela data de modificação: por nome, o diário "AAAA-MM-DD.db" passaria à frente do manual
/// "AAAA-MM-DD-manual-HHMMSS.db" do mesmo dia. Desempate pelo nome sem ".db" (o manual, mais longo, vem antes).
/// A mesma ordem serve à recuperação, à limpeza dos antigos e à lista da tela.
pub fn list_backups(dir: &Path) -> Vec<String> {
    let mut v: Vec<(std::time::SystemTime, String)> = fs::read_dir(dir)
        .map(|it| {
            it.filter_map(|f| {
                let f = f.ok()?;
                let name = f.file_name().into_string().ok().filter(|n| n.starts_with("vertigos-") && n.ends_with(".db"))?;
                Some((f.metadata().ok()?.modified().ok()?, name))
            })
            .collect()
        })
        .unwrap_or_default();
    v.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| b.1.trim_end_matches(".db").cmp(a.1.trim_end_matches(".db"))));
    v.into_iter().map(|(_, n)| n).collect()
}

fn new_id(entity: &str) -> String {
    let r = radix36(rand::random::<u32>() as u64);
    let prefix = if is_own(entity) { "wd" } else { &entity[..2] };
    format!("{prefix}_{}{}", radix36(now() as u64), &r[..r.len().min(6)])
}
fn radix36(mut n: u64) -> String {
    const D: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let mut s = Vec::new();
    loop {
        s.push(D[(n % 36) as usize]);
        n /= 36;
        if n == 0 {
            break;
        }
    }
    s.reverse();
    String::from_utf8(s).unwrap()
}

fn to_record(id: String, data: String, created: i64, updated: i64) -> Value {
    let mut m: Map<String, Value> = serde_json::from_str(&data).unwrap_or_default();
    m.insert("id".into(), json!(id));
    m.insert("createdAt".into(), json!(created));
    m.insert("updatedAt".into(), json!(updated));
    Value::Object(m)
}

impl Db {
    pub fn open(file: PathBuf) -> R<Db> {
        let backups_dir = file.parent().unwrap().join("backups");
        let (mut recovered, mut problem) = (None, None);
        let conn = match connect(&file).and_then(|c| match quick_check(&c)? {
            ok if ok == "ok" => Ok(c),
            bad => Err(bad),
        }) {
            Ok(c) => c,
            Err(why) => {
                // Arquivo danificado: fica de lado e o backup mais novo assume.
                problem = Some(format!("Banco de dados danificado: {why}"));
                let stamp = now();
                for ext in ["", "-wal", "-shm"] {
                    let p = PathBuf::from(format!("{}{ext}", file.display()));
                    if p.exists() {
                        fs::rename(&p, format!("{}.corrupt-{stamp}{ext}", file.display())).map_err(e)?;
                    }
                }
                let latest = list_backups(&backups_dir).into_iter().next();
                if let Some(b) = &latest {
                    fs::copy(backups_dir.join(b), &file).map_err(e)?;
                }
                recovered = Some(if latest.is_some() { "backup" } else { "fresh" }.to_string());
                connect(&file)?
            }
        };
        let db = Db { conn, file, backups_dir, recovered, problem };
        db.migrate()?;
        db.conn.execute("DELETE FROM records WHERE deleted_at IS NOT NULL AND deleted_at < ?", [now() - TRASH_DAYS * 86_400_000]).map_err(e)?;
        Ok(db)
    }

    fn migrate(&self) -> R<()> {
        let version: usize = self.conn.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).map_err(e)? as usize;
        if version > MIGRATIONS.len() {
            return Err(format!("Banco criado por uma versão mais nova do VertigOS (v{version})."));
        }
        if version > 0 && version < MIGRATIONS.len() {
            self.backup(&format!("{}-pre-v{}", today(), MIGRATIONS.len()))?;
        }
        for (v, sql) in MIGRATIONS.iter().enumerate().skip(version) {
            self.conn.execute_batch(&format!("BEGIN; {sql}; PRAGMA user_version = {}; COMMIT;", v + 1)).map_err(|x| {
                let _ = self.conn.execute_batch("ROLLBACK");
                e(x)
            })?;
        }
        Ok(())
    }

    /// Uma cópia consistente por dia (VACUUM INTO), guardando as 7 últimas.
    pub fn backup(&self, label: &str) -> R<PathBuf> {
        fs::create_dir_all(&self.backups_dir).map_err(e)?;
        let target = self.backups_dir.join(format!("vertigos-{label}.db"));
        if target.exists() {
            return Ok(target);
        }
        self.backup_to(&target)?;
        for old in list_backups(&self.backups_dir).into_iter().skip(BACKUPS_KEEP) {
            let _ = fs::remove_file(self.backups_dir.join(old));
        }
        Ok(target)
    }

    pub fn backup_to(&self, target: &Path) -> R<()> {
        self.conn.execute("VACUUM INTO ?", [target.to_string_lossy()]).map(|_| ()).map_err(e)
    }

    fn check(entity: &str) -> R<()> {
        if is_entity(entity) { Ok(()) } else { Err(unknown(entity)) }
    }

    fn row(&self, id: &str) -> Option<(String, String, String, i64, i64)> {
        self.conn
            .query_row("SELECT id, entity, data, created_at, updated_at FROM records WHERE id = ?", [id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
            })
            .optional()
            .ok()
            .flatten()
    }

    pub fn list(&self, entity: &str) -> R<Vec<Value>> {
        Self::check(entity)?;
        let mut st = self.conn.prepare_cached("SELECT id, data, created_at, updated_at FROM records WHERE entity = ? AND deleted_at IS NULL ORDER BY created_at").map_err(e)?;
        let rows = st.query_map([entity], |r| Ok(to_record(r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))).map_err(e)?;
        rows.collect::<Result<_, _>>().map_err(e)
    }

    /// Insere ou atualiza. Devolve o registro só depois do commit.
    pub fn upsert(&mut self, entity: &str, raw: &Value) -> R<Value> {
        Self::check(entity)?;
        let id = raw.get("id").and_then(Value::as_str).map(str::to_string).unwrap_or_else(|| new_id(entity));
        if id.len() > 100 || id.is_empty() {
            return Err("Id inválido.".into());
        }
        let data = sanitize(entity, raw)?;
        let t = now();
        let existing = self.row(&id);
        if existing.as_ref().is_some_and(|x| x.1 != entity) {
            return Err("Id pertence a outro tipo de registro.".into());
        }
        let text = Value::Object(data.clone()).to_string();
        let search = search_text(entity, &data);
        let tx = self.conn.transaction().map_err(e)?;
        match &existing {
            Some((_, _, prev, _, prev_updated)) => {
                if entity == "notes" {
                    keep_history(&tx, &id, prev, &data, *prev_updated, t)?;
                }
                tx.execute("UPDATE records SET data = ?, search = ?, updated_at = ?, deleted_at = NULL WHERE id = ?", params![text, search, t, id]).map_err(e)?;
            }
            None => {
                tx.execute("INSERT INTO records (id, entity, data, search, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", params![id, entity, text, search, t, t]).map_err(e)?;
            }
        }
        tx.commit().map_err(e)?;
        let (id, _, data, c, u) = self.row(&id).ok_or("Registro sumiu após salvar.")?;
        Ok(to_record(id, data, c, u))
    }

    /// Exclusão branda: fica 30 dias na lixeira, então desfazer sempre funciona.
    pub fn remove(&self, entity: &str, id: &str) -> R<bool> {
        Self::check(entity)?;
        self.conn.execute("UPDATE records SET deleted_at = ? WHERE id = ? AND entity = ?", params![now(), id, entity]).map_err(e)?;
        Ok(true)
    }

    pub fn restore(&self, entity: &str, id: &str) -> R<Option<Value>> {
        Self::check(entity)?;
        self.conn.execute("UPDATE records SET deleted_at = NULL WHERE id = ? AND entity = ?", params![id, entity]).map_err(e)?;
        Ok(self.row(id).map(|(id, _, d, c, u)| to_record(id, d, c, u)))
    }

    /// (entidade, registro) de um id: alvos de atalhos, rotinas e mídia vêm sempre daqui, nunca da tela.
    pub fn get(&self, id: &str) -> Option<(String, Value)> {
        self.row(id).map(|(id, ent, d, c, u)| (ent, to_record(id, d, c, u)))
    }

    /// Todas as palavras precisam aparecer (sem acento e sem caixa). Até 6 por tipo, mais novos primeiro.
    pub fn search(&self, q: &str) -> R<Vec<Value>> {
        let words: Vec<String> = fold(q).split_whitespace().take(8).map(str::to_string).collect();
        if words.is_empty() {
            return Ok(vec![]);
        }
        let cond = vec!["search LIKE ? ESCAPE '\\'"; words.len()].join(" AND ");
        let params: Vec<String> = words.iter().map(|w| format!("%{}%", w.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"))).collect();
        let mut st = self.conn.prepare(&format!("SELECT id, entity, data FROM records WHERE deleted_at IS NULL AND {cond} ORDER BY updated_at DESC LIMIT 200")).map_err(e)?;
        let rows: Vec<(String, String, String)> =
            st.query_map(rusqlite::params_from_iter(params.iter()), |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(e)?.filter_map(Result::ok).collect();
        let order = names();
        let mut per = std::collections::HashMap::<String, usize>::new();
        let mut hits: Vec<(usize, Value)> = vec![];
        for (id, ent, data) in rows {
            let n = per.entry(ent.clone()).or_default();
            let Some(pos) = order.iter().position(|x| *x == ent).or_else(|| is_own(&ent).then_some(order.len())) else { continue };
            if *n >= 6 {
                continue;
            }
            *n += 1;
            let d: Map<String, Value> = serde_json::from_str(&data).unwrap_or_default();
            let (title, snippet) = describe(&ent, &d);
            hits.push((pos, json!({ "entity": ent, "id": id, "title": title, "snippet": snippet })));
        }
        hits.sort_by_key(|h| h.0);
        Ok(hits.into_iter().map(|h| h.1).collect())
    }

    pub fn history(&self, note_id: &str) -> R<Vec<Value>> {
        let mut st = self.conn.prepare("SELECT id, title, body, saved_at FROM note_history WHERE note_id = ? ORDER BY saved_at DESC").map_err(e)?;
        let rows = st
            .query_map([note_id], |r| Ok(json!({ "id": r.get::<_, i64>(0)?, "title": r.get::<_, String>(1)?, "body": r.get::<_, String>(2)?, "savedAt": r.get::<_, i64>(3)? })))
            .map_err(e)?;
        rows.collect::<Result<_, _>>().map_err(e)
    }

    pub fn kv_get(&self, key: &str) -> Value {
        self.conn
            .query_row("SELECT value FROM kv WHERE key = ?", [key], |r| r.get::<_, String>(0))
            .optional()
            .ok()
            .flatten()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or(Value::Null)
    }

    pub fn kv_set(&self, key: &str, value: &Value) -> R<()> {
        self.conn
            .execute(
                "INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                params![key, value.to_string(), now()],
            )
            .map(|_| ())
            .map_err(e)
    }

    /// Para o diagnóstico: só contagens e saúde, nunca conteúdo.
    pub fn stats(&self) -> R<Value> {
        let mut st = self.conn.prepare("SELECT entity, count(*) FROM records WHERE deleted_at IS NULL GROUP BY entity").map_err(e)?;
        let counts: Map<String, Value> = st.query_map([], |r| Ok((r.get::<_, String>(0)?, json!(r.get::<_, i64>(1)?)))).map_err(e)?.filter_map(Result::ok).collect();
        let trash: i64 = self.conn.query_row("SELECT count(*) FROM records WHERE deleted_at IS NOT NULL", [], |r| r.get(0)).map_err(e)?;
        let schema: i64 = self.conn.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(e)?;
        let size = fs::metadata(&self.file).map_or(0, |m| m.len());
        Ok(json!({ "counts": counts, "trash": trash, "integrity": quick_check(&self.conn)?, "schema": schema, "sizeBytes": size }))
    }
}

/// Guarda a versão anterior de uma nota quando passou tempo suficiente desde a última guardada.
fn keep_history(tx: &rusqlite::Transaction, note_id: &str, prev: &str, next: &Map<String, Value>, prev_updated: i64, t: i64) -> R<()> {
    let prev: Map<String, Value> = serde_json::from_str(prev).unwrap_or_default();
    let s = |m: &Map<String, Value>, k: &str| m.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let (pb, pt) = (s(&prev, "body"), s(&prev, "title"));
    if pb == s(next, "body") && pt == s(next, "title") {
        return Ok(());
    }
    if pb.trim().is_empty() && pt.trim().is_empty() {
        return Ok(());
    }
    let last: Option<i64> = tx.query_row("SELECT saved_at FROM note_history WHERE note_id = ? ORDER BY saved_at DESC LIMIT 1", [note_id], |r| r.get(0)).optional().map_err(e)?;
    if last.is_some_and(|l| t - l < HISTORY_EVERY_MS) && t - prev_updated < HISTORY_EVERY_MS {
        return Ok(());
    }
    tx.execute("INSERT INTO note_history (note_id, title, body, saved_at) VALUES (?, ?, ?, ?)", params![note_id, pt, pb, prev_updated]).map_err(e)?;
    tx.execute(
        "DELETE FROM note_history WHERE note_id = ? AND id NOT IN (SELECT id FROM note_history WHERE note_id = ? ORDER BY saved_at DESC LIMIT ?)",
        params![note_id, note_id, HISTORY_KEEP],
    )
    .map_err(e)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp() -> PathBuf {
        let d = std::env::temp_dir().join(format!("vertigos-test-{}-{}", std::process::id(), rand::random::<u32>()));
        fs::create_dir_all(&d).unwrap();
        d.join("vertigos.db")
    }

    #[test]
    fn crud_trash_search_and_history() {
        let mut db = Db::open(temp()).unwrap();
        let t = db.upsert("tasks", &json!({"title": "Revisar Ação"})).unwrap();
        let id = t["id"].as_str().unwrap().to_string();
        assert_eq!(db.list("tasks").unwrap().len(), 1);
        assert_eq!(db.search("acao").unwrap()[0]["id"], json!(id));
        assert!(db.upsert("notes", &json!({"id": id, "title": "x"})).is_err(), "id de outro tipo");
        db.remove("tasks", &id).unwrap();
        assert!(db.list("tasks").unwrap().is_empty());
        assert!(db.restore("tasks", &id).unwrap().is_some());
        let n = db.upsert("notes", &json!({"title": "v1", "body": "a"})).unwrap();
        db.upsert("notes", &json!({"id": n["id"], "title": "v2", "body": "b"})).unwrap();
        assert_eq!(db.history(n["id"].as_str().unwrap()).unwrap().len(), 1);
        db.kv_set("k", &json!({"a": 1})).unwrap();
        assert_eq!(db.kv_get("k")["a"], json!(1));
        assert!(db.search("%").unwrap().is_empty());
    }

    #[test]
    fn own_collection_crud_search_and_counts() {
        let mut db = Db::open(temp()).unwrap();
        let r = db.upsert("w.habits", &json!({"title": "Beber Água", "data": {"meta": 8}, "extra": true})).unwrap();
        let id = r["id"].as_str().unwrap().to_string();
        assert!(id.starts_with("wd_"));
        assert_eq!(r["data"], json!({"meta": 8}));
        assert!(r.get("extra").is_none());
        db.upsert("tasks", &json!({"title": "agua da tarefa"})).unwrap();
        let hits = db.search("agua").unwrap();
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[1], json!({"entity": "w.habits", "id": id, "title": "Beber Água", "snippet": ""}), "coleções de widget depois das da lista branca");
        assert!(db.upsert("w.Habits", &json!({"data": 1})).unwrap_err().contains("w.<id>"));
        assert!(db.list("w.habits/../x").is_err());
        assert!(db.upsert("w.other", &json!({"id": id, "data": 1})).is_err(), "id de outra coleção");
        assert_eq!(db.list("w.habits").unwrap().len(), 1);
        assert_eq!(db.stats().unwrap()["counts"]["w.habits"], json!(1));
        db.remove("w.habits", &id).unwrap();
        assert!(db.list("w.habits").unwrap().is_empty());
        assert!(db.restore("w.habits", &id).unwrap().is_some());
        assert_eq!(db.list("w.habits").unwrap().len(), 1);
    }

    fn fake_backup(dir: &Path, name: &str, age_s: u64) {
        let p = dir.join(name);
        fs::write(&p, b"x").unwrap();
        let t = std::time::SystemTime::now() - std::time::Duration::from_secs(age_s);
        fs::File::options().write(true).open(&p).unwrap().set_modified(t).unwrap();
    }

    #[test]
    fn backups_newest_by_mtime_and_pruning_keeps_newest() {
        let dir = temp().parent().unwrap().join("backups");
        fs::create_dir_all(&dir).unwrap();
        // Diário tirado na abertura, manual do mesmo dia feito depois: o manual é o mais novo.
        fake_backup(&dir, "vertigos-2026-12-18.db", 600);
        fake_backup(&dir, "vertigos-2026-12-18-manual-101500.db", 60);
        assert_eq!(list_backups(&dir)[0], "vertigos-2026-12-18-manual-101500.db");
        // Mesma data de modificação: o manual continua na frente.
        let t = fs::metadata(dir.join("vertigos-2026-12-18-manual-101500.db")).unwrap().modified().unwrap();
        fs::File::options().write(true).open(dir.join("vertigos-2026-12-18.db")).unwrap().set_modified(t).unwrap();
        assert_eq!(list_backups(&dir)[0], "vertigos-2026-12-18-manual-101500.db");
        fs::write(dir.join("outro.db"), b"x").unwrap();
        assert_eq!(list_backups(&dir).len(), 2, "só arquivos vertigos-*.db");

        // Limpeza: guarda os 7 mais novos e apaga só os mais antigos.
        for f in list_backups(&dir) {
            fs::remove_file(dir.join(f)).unwrap();
        }
        for i in 0..8u64 {
            fake_backup(&dir, &format!("vertigos-2026-01-0{}.db", i + 1), 10_000 - i * 100); // 01 é o mais antigo
        }
        let db = Db::open(dir.parent().unwrap().join("vertigos.db")).unwrap();
        db.backup("2026-12-18").unwrap();
        let left = list_backups(&dir);
        assert_eq!(left.len(), BACKUPS_KEEP);
        assert_eq!(left[0], "vertigos-2026-12-18.db");
        assert!(!left.contains(&"vertigos-2026-01-01.db".to_string()) && !left.contains(&"vertigos-2026-01-02.db".to_string()));
        assert!(left.contains(&"vertigos-2026-01-03.db".to_string()));
    }

    #[test]
    fn damaged_file_restores_newest_backup() {
        let file = temp();
        {
            let mut db = Db::open(file.clone()).unwrap();
            db.upsert("inbox", &json!({"text": "diário"})).unwrap();
            db.backup("2026-12-18").unwrap();
            db.upsert("inbox", &json!({"text": "depois"})).unwrap();
            db.backup("2026-12-18-manual-101500").unwrap();
            let daily = db.backups_dir.join("vertigos-2026-12-18.db");
            let old = std::time::SystemTime::now() - std::time::Duration::from_secs(600);
            fs::File::options().write(true).open(daily).unwrap().set_modified(old).unwrap();
        }
        for ext in ["-wal", "-shm"] {
            let _ = fs::remove_file(format!("{}{ext}", file.display()));
        }
        fs::write(&file, b"isto nao e um banco sqlite, e lixo suficiente para falhar").unwrap();
        let db = Db::open(file).unwrap();
        assert_eq!(db.recovered.as_deref(), Some("backup"));
        assert_eq!(db.list("inbox").unwrap().len(), 2, "restaurou o manual, mais novo");
    }

    #[test]
    fn backups_and_damaged_file_recovery() {
        let file = temp();
        {
            let mut db = Db::open(file.clone()).unwrap();
            db.upsert("inbox", &json!({"text": "guardado"})).unwrap();
            db.backup("2026-01-01").unwrap();
            assert_eq!(list_backups(&db.backups_dir).len(), 1);
        }
        for ext in ["-wal", "-shm"] {
            let _ = fs::remove_file(format!("{}{ext}", file.display()));
        }
        fs::write(&file, b"isto nao e um banco sqlite, e lixo suficiente para falhar").unwrap();
        let db = Db::open(file).unwrap();
        assert_eq!(db.recovered.as_deref(), Some("backup"));
        assert_eq!(db.list("inbox").unwrap().len(), 1);
    }
}
