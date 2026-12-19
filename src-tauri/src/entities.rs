// Fronteira de confiança: tudo o que a tela manda para o banco passa por aqui (mesmas regras de src/lib/entities.ts).
use regex::Regex;
use serde_json::{Map, Value};
use std::sync::LazyLock;
use unicode_normalization::UnicodeNormalization;

#[derive(Clone, Copy, PartialEq)]
enum F {
    Text,
    Int,
    Bool,
    Json,
}

struct Spec {
    name: &'static str,
    fields: &'static [(&'static str, F)],
    required: &'static [&'static str],
    search: &'static [&'static str],
}

use F::*;
static ENTITIES: &[Spec] = &[
    Spec { name: "inbox", fields: &[("text", Text)], required: &["text"], search: &["text"] },
    Spec {
        name: "notes",
        fields: &[("title", Text), ("body", Text), ("tags", Json), ("pinned", Bool), ("projectId", Text)],
        required: &[],
        search: &["title", "body", "tags"],
    },
    Spec {
        name: "tasks",
        fields: &[
            ("title", Text), ("notes", Text), ("priority", Int), ("due", Text), ("done", Bool), ("doneAt", Int),
            ("projectId", Text), ("checklist", Json), ("repeat", Text), ("spentMin", Int),
        ],
        required: &["title"],
        search: &["title", "notes"],
    },
    Spec {
        name: "projects",
        fields: &[("name", Text), ("description", Text), ("status", Text), ("links", Json)],
        required: &["name"],
        search: &["name", "description"],
    },
    Spec {
        name: "shortcuts",
        fields: &[("name", Text), ("kind", Text), ("target", Text), ("group", Text), ("favorite", Bool), ("sort", Int), ("uses", Int), ("usedAt", Int)],
        required: &["name", "target"],
        search: &["name", "target", "group"],
    },
    Spec {
        name: "swipes",
        fields: &[("title", Text), ("content", Text), ("category", Text), ("tags", Json), ("links", Json), ("favorite", Bool), ("projectId", Text)],
        required: &["category"],
        search: &["title", "content", "tags", "category"],
    },
    Spec {
        name: "routines",
        fields: &[("name", Text), ("workspaceId", Text), ("hotkey", Text), ("actions", Json)],
        required: &["name"],
        search: &["name"],
    },
    Spec {
        name: "media",
        fields: &[("title", Text), ("url", Text), ("path", Text), ("category", Text), ("favorite", Bool), ("later", Bool), ("playedAt", Int), ("position", Int)],
        required: &["title"],
        search: &["title", "url", "path", "category"],
    },
];

pub const SWIPE_CATEGORIES: &[(&str, &str)] = &[
    ("hooks", "Hooks"), ("headlines", "Headlines"), ("angles", "Ângulos"), ("creatives", "Criativos"), ("vsls", "VSLs"),
    ("copy", "Copywriting"), ("story", "Storytelling"), ("references", "Referências"), ("ideas", "Ideias"),
];
const SHORTCUT_KINDS: &[&str] = &["url", "folder", "file", "app"];
const ACTION_KINDS: &[&str] = &["app", "folder", "file", "url", "script"];
const REPEATS: &[&str] = &["daily", "weekdays", "weekly", "monthly"];
const PROJECT_STATUSES: &[&str] = &["active", "paused", "done"];
const MAX_TEXT: usize = 1_000_000;
const MAX_JSON: usize = 256_000;

pub static MEDIA_EXT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)\.(mp4|webm|mkv|mov|m4v|ogv|mp3|m4a|aac|wav|ogg|opus|flac)$").unwrap());
pub static SCRIPT_EXT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)\.(bat|cmd)$").unwrap());
pub static HTTP: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)^https?://").unwrap());
static HOTKEY: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[\w+]{1,60}$").unwrap());

/// Coleção própria de um widget: "w.<id do manifesto>", só título + JSON livre (contrato em docs/WIDGETS.md).
static OWN: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^w\.[a-z][a-z0-9]{1,29}$").unwrap());
static OWN_SPEC: Spec = Spec { name: "w.*", fields: &[("title", Text), ("data", Json)], required: &[], search: &["title"] };

/// Ordem das entidades da lista branca (também a ordem dos resultados da busca; coleções de widget vêm depois).
pub fn names() -> Vec<&'static str> {
    ENTITIES.iter().map(|s| s.name).collect()
}
pub fn is_own(entity: &str) -> bool {
    OWN.is_match(entity)
}
fn spec(entity: &str) -> Option<&'static Spec> {
    ENTITIES.iter().find(|s| s.name == entity).or_else(|| is_own(entity).then_some(&OWN_SPEC))
}
pub fn is_entity(entity: &str) -> bool {
    spec(entity).is_some()
}
/// Erro legível para um nome de coleção recusado.
pub fn unknown(entity: &str) -> String {
    if entity.starts_with("w.") {
        let name: String = entity.chars().take(40).collect();
        format!("Coleção de widget inválida: \"{name}\". Use w.<id>, com letras minúsculas e dígitos (2 a 30, começando por letra).")
    } else {
        "Tipo de registro desconhecido.".into()
    }
}

/// Minúsculas e sem acentos: "Ação" e "acao" se encontram na busca.
pub fn fold(s: &str) -> String {
    s.nfd().filter(|c| !('\u{300}'..='\u{36f}').contains(c)).collect::<String>().to_lowercase()
}

fn err(msg: impl Into<String>) -> String {
    msg.into()
}

/// Guarda só os campos declarados, com o tipo certo; recusa obrigatórios ausentes ou inválidos.
pub fn sanitize(entity: &str, raw: &Value) -> Result<Map<String, Value>, String> {
    let spec = spec(entity).ok_or_else(|| unknown(entity))?;
    let src = raw.as_object().ok_or_else(|| err("Registro inválido."))?;
    let mut out = Map::new();
    for (key, ty) in spec.fields {
        let Some(v) = src.get(*key) else { continue };
        if v.is_null() {
            continue;
        }
        let val = match ty {
            Text => {
                let s = v.as_str().ok_or_else(|| format!("Campo \"{key}\" deve ser texto."))?;
                if s.chars().count() > MAX_TEXT {
                    return Err(format!("Campo \"{key}\" grande demais."));
                }
                Value::String(s.to_string())
            }
            Int => {
                let n = v.as_f64().filter(|n| n.is_finite()).ok_or_else(|| format!("Campo \"{key}\" deve ser número."))?;
                Value::from(n.round() as i64)
            }
            Bool => Value::Bool(v.as_bool() == Some(true)),
            Json => {
                if v.to_string().len() > MAX_JSON {
                    return Err(format!("Campo \"{key}\" grande demais."));
                }
                v.clone()
            }
        };
        out.insert(key.to_string(), val);
    }
    let s = |k: &str| out.get(k).and_then(Value::as_str).map(str::to_string);
    for key in spec.required {
        if s(key).map_or(true, |v| v.trim().is_empty()) {
            return Err(format!("Campo obrigatório: \"{key}\"."));
        }
    }
    if is_own(entity) && !out.contains_key("data") {
        return Err(err("Campo obrigatório: \"data\"."));
    }
    let one_of = |k: &str, list: &[&str]| s(k).is_some_and(|v| list.contains(&v.as_str()));
    if entity == "shortcuts" && !one_of("kind", SHORTCUT_KINDS) {
        return Err(err("Tipo de atalho inválido."));
    }
    if entity == "swipes" && !SWIPE_CATEGORIES.iter().any(|(id, _)| Some(*id) == s("category").as_deref()) {
        return Err(err("Categoria inválida."));
    }
    if let Some(links) = out.get("links") {
        let ok = links.as_array().is_some_and(|a| a.iter().all(|l| l.get("url").and_then(Value::as_str).is_some_and(|u| HTTP.is_match(u))));
        if !ok {
            return Err(err("Links precisam começar com http:// ou https://."));
        }
    }
    if entity == "routines" {
        if let Some(a) = out.get("actions") {
            let ok = a.as_array().is_some_and(|a| {
                a.len() <= 30
                    && a.iter().all(|x| {
                        x.get("id").is_some_and(Value::is_string)
                            && x.get("kind").and_then(Value::as_str).is_some_and(|k| ACTION_KINDS.contains(&k))
                            && x.get("target").and_then(Value::as_str).is_some_and(|t| t.chars().count() <= 2000)
                            && x.get("label").map_or(true, Value::is_string)
                    })
            });
            if !ok {
                return Err(err("Ações inválidas."));
            }
        }
        if s("hotkey").is_some_and(|h| !HOTKEY.is_match(&h)) {
            return Err(err("Atalho inválido."));
        }
    }
    if entity == "media" {
        if s("url").is_none() == s("path").is_none() {
            return Err(err("Informe um link ou um arquivo."));
        }
        if s("url").is_some_and(|u| !HTTP.is_match(&u)) {
            return Err(err("O link precisa começar com http:// ou https://."));
        }
        if s("path").is_some_and(|p| !MEDIA_EXT.is_match(&p)) {
            return Err(err("Formato de mídia não suportado."));
        }
    }
    if entity == "tasks" && out.contains_key("repeat") && !one_of("repeat", REPEATS) {
        return Err(err("Repetição inválida."));
    }
    if entity == "projects" && out.contains_key("status") && !one_of("status", PROJECT_STATUSES) {
        return Err(err("Status de projeto inválido."));
    }
    if let Some(t) = out.get("tags") {
        if !t.as_array().is_some_and(|a| a.iter().all(Value::is_string)) {
            return Err(err("Tags inválidas."));
        }
    }
    Ok(out)
}

fn swipe_label(cat: Option<&str>) -> &'static str {
    SWIPE_CATEGORIES.iter().find(|(id, _)| Some(*id) == cat).map_or("", |(_, l)| l)
}

pub fn search_text(entity: &str, d: &Map<String, Value>) -> String {
    let Some(spec) = spec(entity) else { return String::new() };
    let mut parts: Vec<String> = spec
        .search
        .iter()
        .map(|k| match d.get(*k) {
            Some(Value::Array(a)) => a.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" "),
            Some(Value::String(s)) => s.clone(),
            _ => String::new(),
        })
        .collect();
    if entity == "swipes" {
        parts.push(swipe_label(d.get("category").and_then(Value::as_str)).to_string());
    }
    fold(&parts.join(" \n "))
}

fn cut(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

/// Título e trecho mostrados na busca.
pub fn describe(entity: &str, d: &Map<String, Value>) -> (String, String) {
    let s = |k: &str| d.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let first = |t: &str| t.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("").to_string();
    let or = |a: String, b: String| if a.is_empty() { b } else { a };
    match entity {
        "inbox" => (first(&s("text")), String::new()),
        "notes" => (or(or(s("title"), first(&s("body"))), "Nota sem título".into()), cut(&s("body"), 140)),
        "tasks" => (s("title"), cut(&s("notes"), 140)),
        "projects" => (s("name"), cut(&s("description"), 140)),
        "shortcuts" => (s("name"), s("target")),
        "routines" => (s("name"), format!("{} ações", d.get("actions").and_then(Value::as_array).map_or(0, Vec::len))),
        "media" => (s("title"), or(or(s("category"), s("url")), s("path"))),
        "swipes" => {
            let label = swipe_label(d.get("category").and_then(Value::as_str));
            let body = s("content").split_whitespace().collect::<Vec<_>>().join(" ");
            (or(or(s("title"), first(&s("content"))), "Sem título".into()), format!("{label} · {}", cut(&body, 120)))
        }
        _ if is_own(entity) => (s("title"), String::new()),
        _ => (String::new(), String::new()),
    }
}

/// Link → player do próprio serviço (mesma regra de playerUrl no front), para a janela independente.
pub fn player_url(raw: &str, autoplay: bool) -> String {
    let Ok(u) = url::Url::parse(raw) else { return raw.to_string() };
    let host = u.host_str().unwrap_or("").trim_start_matches("www.").trim_start_matches("m.").to_string();
    let q = format!("autoplay={}&rel=0", autoplay as u8);
    let qp = |k: &str| u.query_pairs().find(|(a, _)| a == k).map(|(_, v)| v.to_string());
    let id_ok = |s: &str| s.len() >= 6 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    if host == "youtu.be" || host == "youtube.com" || host == "music.youtube.com" {
        let path: Vec<&str> = u.path().split('/').filter(|s| !s.is_empty()).collect();
        let id = if host == "youtu.be" {
            path.first().map(|s| s.to_string())
        } else {
            qp("v").or_else(|| match path.as_slice() {
                [k, id, ..] if ["shorts", "live", "embed"].contains(k) => Some(id.to_string()),
                _ => None,
            })
        };
        if let Some(id) = id.filter(|i| id_ok(i)) {
            return format!("https://www.youtube.com/embed/{id}?{q}");
        }
        if let Some(list) = qp("list").filter(|l| !l.is_empty() && l.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')) {
            return format!("https://www.youtube.com/embed/videoseries?list={list}&{q}");
        }
    }
    raw.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn sanitize_keeps_declared_fields_and_checks_rules() {
        let t = sanitize("tasks", &json!({"title": "A", "priority": 2.6, "evil": 1, "done": "yes"})).unwrap();
        assert_eq!(t.get("priority"), Some(&json!(3)));
        assert_eq!(t.get("done"), Some(&json!(false)));
        assert!(!t.contains_key("evil"));
        assert!(sanitize("tasks", &json!({"title": "  "})).is_err());
        assert!(sanitize("shortcuts", &json!({"name": "x", "target": "y", "kind": "exe"})).is_err());
        assert!(sanitize("media", &json!({"title": "x", "url": "javascript:alert(1)"})).is_err());
        assert!(sanitize("media", &json!({"title": "x", "path": "C:\\a.exe"})).is_err());
        assert!(sanitize("projects", &json!({"name": "x", "links": [{"url": "file:///c"}]})).is_err());
        assert!(sanitize("routines", &json!({"name": "x", "hotkey": "Ctrl+Shift+1"})).is_ok());
        assert!(sanitize("nope", &json!({})).is_err());
    }

    #[test]
    fn fold_and_search() {
        assert_eq!(fold("Ação Ü"), "acao u");
        let d = sanitize("swipes", &json!({"category": "angles", "content": "Olá"})).unwrap();
        assert!(search_text("swipes", &d).contains("angulos"));
        assert_eq!(describe("notes", &sanitize("notes", &json!({"body": "\n linha um\nb"})).unwrap()).0, "linha um");
    }

    #[test]
    fn own_collections() {
        assert!(is_entity("w.habits") && is_entity("w.a2"));
        for bad in ["w.Habits", "w.", "w.a", "x.habits", "w.habits/../x", "w.2abc", "w.habits\n", &format!("w.{}", "a".repeat(31))] {
            assert!(!is_entity(bad), "{bad:?}");
            assert!(sanitize(bad, &json!({"data": 1})).is_err(), "{bad:?}");
        }
        assert!(unknown("w.Habits").contains("w.<id>"));
        let d = sanitize("w.habits", &json!({"title": "Beber água", "data": {"n": [1, 2]}, "evil": 1})).unwrap();
        assert!(!d.contains_key("evil"));
        assert_eq!(d.get("data"), Some(&json!({"n": [1, 2]})));
        assert!(sanitize("w.habits", &json!({"data": "só dado"})).is_ok(), "título é opcional");
        assert!(sanitize("w.habits", &json!({"title": "x"})).is_err(), "data ausente");
        assert!(sanitize("w.habits", &json!({"title": "x", "data": null})).is_err(), "data nulo");
        assert!(sanitize("w.habits", &json!({"data": "x".repeat(MAX_JSON)})).is_err(), "data > 256 KB");
        assert!(sanitize("w.habits", &json!({"title": 5, "data": 1})).is_err());
        assert_eq!(search_text("w.habits", &d), "beber agua");
        assert_eq!(describe("w.habits", &d), ("Beber água".to_string(), String::new()));
    }

    #[test]
    fn player_urls() {
        assert_eq!(player_url("https://youtu.be/dQw4w9WgXcQ", true), "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0");
        assert_eq!(player_url("https://www.youtube.com/playlist?list=PL123", false), "https://www.youtube.com/embed/videoseries?list=PL123&autoplay=0&rel=0");
        assert_eq!(player_url("https://example.com/x", true), "https://example.com/x");
    }
}
