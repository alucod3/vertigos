// "Casa inteligente": luzes, tomadas, ventiladores, persianas, cenas e scripts do Home Assistant, pela API REST dele.
// O endereço fica no banco local e o token no Cofre de Credenciais do Windows; só o Rust os usa: a tela nunca recebe o token.
use crate::Ctx;
use serde_json::{json, Value};
use tauri::State;

type R<T> = Result<T, String>;

/// Domínios que o widget mostra e pode acionar.
const DOMAINS: &[&str] = &["light", "switch", "fan", "cover", "input_boolean", "scene", "script"];

fn config(ctx: &Ctx) -> Option<(String, String)> {
    let v = ctx.db.lock().unwrap().kv_get("home");
    Some((v["url"].as_str()?.to_string(), crate::secrets::get("home")?))
}

fn base_url(raw: &str) -> R<String> {
    let u = url::Url::parse(raw.trim()).map_err(|_| "Endereço inválido. Ex.: http://homeassistant.local:8123")?;
    if !matches!(u.scheme(), "http" | "https") || u.host_str().is_none() {
        return Err("Use o endereço http(s) do Home Assistant.".into());
    }
    Ok(u.origin().ascii_serialization())
}

async fn api(ctx: &Ctx, base: &str, token: &str, method: reqwest::Method, path: &str, body: Option<Value>) -> R<Value> {
    let mut req = ctx.http.request(method, format!("{base}{path}")).bearer_auth(token);
    if let Some(b) = body {
        req = req.header("Content-Type", "application/json").body(b.to_string());
    }
    let res = req.send().await.map_err(|e| if e.is_timeout() { "O Home Assistant demorou para responder.".into() } else { format!("Sem conexão com o Home Assistant: {e}") })?;
    match res.status().as_u16() {
        401 | 403 => Err("Token recusado pelo Home Assistant. Gere outro no seu perfil.".into()),
        s if s >= 400 => Err(format!("O Home Assistant respondeu {s}.")),
        _ => serde_json::from_str(&res.text().await.map_err(|e| e.to_string())?).map_err(|_| "Resposta inválida do Home Assistant.".into()),
    }
}

#[tauri::command]
pub fn home_config(ctx: State<'_, Ctx>) -> Value {
    match config(&ctx) {
        Some((url, _)) => json!({ "url": url, "connected": true }),
        None => json!({ "url": null, "connected": false }),
    }
}

/// Confere o token com o próprio Home Assistant antes de guardar.
#[tauri::command]
pub async fn home_connect(ctx: State<'_, Ctx>, url: String, token: String) -> R<Value> {
    let base = base_url(&url)?;
    let token = token.trim().to_string();
    if token.is_empty() || token.len() > 1000 || token.contains(char::is_whitespace) {
        return Err("Cole o token de acesso de longa duração.".into());
    }
    api(&ctx, &base, &token, reqwest::Method::GET, "/api/", None).await?;
    crate::secrets::set("home", &token)?;
    ctx.db.lock().unwrap().kv_set("home", &json!({ "url": base }))?;
    Ok(json!({ "url": base, "connected": true }))
}

#[tauri::command]
pub fn home_disconnect(ctx: State<'_, Ctx>) -> R<()> {
    crate::secrets::set("home", "")?;
    ctx.db.lock().unwrap().kv_set("home", &Value::Null)
}

pub fn pick_states(all: &Value) -> Vec<Value> {
    let mut out: Vec<Value> = all
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|s| {
            let id = s["entity_id"].as_str()?;
            let domain = id.split('.').next()?;
            DOMAINS.contains(&domain).then(|| {
                json!({
                    "id": id, "domain": domain, "state": s["state"],
                    "name": s["attributes"]["friendly_name"].as_str().unwrap_or(id),
                })
            })
        })
        .collect();
    out.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    out
}

#[tauri::command]
pub async fn home_states(ctx: State<'_, Ctx>) -> R<Vec<Value>> {
    let (base, token) = config(&ctx).ok_or("Home Assistant não conectado.")?;
    Ok(pick_states(&api(&ctx, &base, &token, reqwest::Method::GET, "/api/states", None).await?))
}

/// Liga, desliga ou alterna; cenas e scripts são ativados.
pub fn service_for(entity: &str, action: &str) -> R<(String, &'static str)> {
    let ok_id = regex::Regex::new(r"^[a-z_]+\.[a-z0-9_]+$").unwrap();
    let domain = entity.split('.').next().unwrap_or("");
    if !ok_id.is_match(entity) || !DOMAINS.contains(&domain) {
        return Err("Dispositivo inválido.".into());
    }
    let service = match (domain, action) {
        ("scene" | "script", "activate") => "turn_on",
        ("scene" | "script", _) => return Err("Cenas e scripts só são ativados.".into()),
        (_, "toggle") => "toggle",
        (_, "on") => "turn_on",
        (_, "off") => "turn_off",
        _ => return Err("Ação inválida.".into()),
    };
    Ok((domain.to_string(), service))
}

#[tauri::command]
pub async fn home_call(ctx: State<'_, Ctx>, entity: String, action: String) -> R<()> {
    let (domain, service) = service_for(&entity, &action)?;
    let (base, token) = config(&ctx).ok_or("Home Assistant não conectado.")?;
    api(&ctx, &base, &token, reqwest::Method::POST, &format!("/api/services/{domain}/{service}"), Some(json!({ "entity_id": entity }))).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn filters_and_validates() {
        let all = json!([{ "entity_id": "light.sala", "state": "on", "attributes": { "friendly_name": "Sala" } }, { "entity_id": "sensor.temp", "state": "21" }, { "entity_id": "scene.noite", "state": "x", "attributes": {} }]);
        let v = pick_states(&all);
        assert_eq!(v.len(), 2);
        assert_eq!(v[0]["name"], "Sala");
        assert_eq!(service_for("light.sala", "toggle").unwrap(), ("light".into(), "toggle"));
        assert_eq!(service_for("scene.noite", "activate").unwrap().1, "turn_on");
        assert!(service_for("lock.porta", "off").is_err());
        assert!(service_for("light.sala/../x", "on").is_err());
        assert!(service_for("scene.noite", "off").is_err());
        assert_eq!(base_url("http://homeassistant.local:8123/lovelace/0").unwrap(), "http://homeassistant.local:8123");
    }
}
