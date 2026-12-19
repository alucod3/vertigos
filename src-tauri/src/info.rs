// Informação de fora que a tela não busca sozinha (a CSP dela não tem rede): calendários, clima, câmbio e a carga
// deste computador. Cada pedido vai a um endereço fixo, menos os links de calendário que o usuário colou, que ficam
// aqui: a tela só vê eventos e um nome mascarado.
use crate::ical::{calendar_url, expand_ics};
use crate::{db, Ctx};
use chrono::{Duration, Local, TimeZone, Utc};
use serde_json::{json, Value};
use std::time::Instant;
use tauri::State;

type R<T> = Result<T, String>;

async fn fetch_text(ctx: &Ctx, url: &str, max: usize) -> R<String> {
    let res = ctx.http.get(url).send().await.map_err(|e| if e.is_timeout() { "O servidor demorou para responder.".into() } else { format!("Sem conexão: {e}") })?;
    let status = res.status();
    if !status.is_success() {
        return Err(if status.as_u16() == 404 { "Link não encontrado (404). Ele foi redefinido?".into() } else { format!("O servidor respondeu {}.", status.as_u16()) });
    }
    let text = res.text().await.map_err(|e| e.to_string())?;
    if text.len() > max {
        return Err("Resposta grande demais.".into());
    }
    Ok(text)
}
async fn fetch_json(ctx: &Ctx, url: &str) -> R<Value> {
    serde_json::from_str(&fetch_text(ctx, url, 2_000_000).await?).map_err(|_| "Resposta inválida do servidor.".into())
}

// ---- Calendários (links iCal)
fn calendars(ctx: &Ctx) -> Vec<Value> {
    ctx.db.lock().unwrap().kv_get("calendars").as_array().cloned().unwrap_or_default()
}
fn masked(c: &Value) -> Value {
    let host = url::Url::parse(c["url"].as_str().unwrap_or("")).ok().and_then(|u| u.host_str().map(str::to_string)).unwrap_or_default();
    json!({ "id": c["id"], "label": c["label"], "host": host })
}

async fn ics(ctx: &Ctx, url: &str, fresh: bool) -> R<String> {
    if !fresh {
        if let Some((at, text)) = ctx.ics.lock().unwrap().get(url) {
            if at.elapsed().as_secs() < 600 {
                return Ok(text.clone());
            }
        }
    }
    let text = fetch_text(ctx, url, 5_000_000).await?;
    if !text.contains("BEGIN:VCALENDAR") {
        return Err("Esse link não é de um calendário iCal.".into());
    }
    ctx.ics.lock().unwrap().insert(url.to_string(), (Instant::now(), text.clone()));
    Ok(text)
}

#[tauri::command]
pub fn calendar_list(ctx: State<'_, Ctx>) -> Vec<Value> {
    calendars(&ctx).iter().map(masked).collect()
}

#[tauri::command]
pub async fn calendar_add(ctx: State<'_, Ctx>, url: String) -> R<Value> {
    let url = calendar_url(&url)?;
    let list = calendars(&ctx);
    if list.iter().any(|c| c["url"] == url) {
        return Err("Esse calendário já está conectado.".into());
    }
    if list.len() >= 10 {
        return Err("No máximo 10 calendários.".into());
    }
    let text = ics(&ctx, &url, true).await?;
    let (_, name) = expand_ics(&text, Utc::now(), Utc::now(), "")?;
    let host = url::Url::parse(&url).ok().and_then(|u| u.host_str().map(str::to_string)).unwrap_or_default();
    let entry = json!({ "id": format!("{:x}", db::now()), "url": url, "label": name.unwrap_or(host) });
    let mut all = calendars(&ctx);
    all.push(entry.clone());
    ctx.db.lock().unwrap().kv_set("calendars", &json!(all))?;
    Ok(masked(&entry))
}

#[tauri::command]
pub fn calendar_remove(ctx: State<'_, Ctx>, id: String) -> R<()> {
    let left: Vec<Value> = calendars(&ctx).into_iter().filter(|c| c["id"] != id).collect();
    ctx.db.lock().unwrap().kv_set("calendars", &json!(left))
}

#[tauri::command]
pub async fn calendar_events(ctx: State<'_, Ctx>, days: f64, fresh: Option<bool>) -> R<Value> {
    let n = days.clamp(1.0, 31.0) as i64;
    let midnight = Local::now().date_naive().and_hms_opt(0, 0, 0).unwrap();
    let from = Local.from_local_datetime(&midnight).earliest().unwrap().with_timezone(&Utc);
    let to = from + Duration::days(n);
    let (mut events, mut errors) = (vec![], vec![]);
    for c in calendars(&ctx) {
        let label = c["label"].as_str().unwrap_or("").to_string();
        match async { expand_ics(&ics(&ctx, c["url"].as_str().unwrap_or(""), fresh == Some(true)).await?, from, to, &label) }.await {
            Ok((ev, _)) => events.extend(ev),
            Err(e) => errors.push(json!({ "label": label, "error": e })),
        }
    }
    events.sort_by_key(|e| e.start);
    Ok(json!({ "events": events, "errors": errors }))
}

// ---- Clima (Open-Meteo, sem chave)
#[tauri::command]
pub async fn weather_search(ctx: State<'_, Ctx>, name: String) -> R<Vec<Value>> {
    let name = name.trim();
    if name.is_empty() || name.len() > 100 {
        return Err("Digite uma cidade.".into());
    }
    let mut u = url::Url::parse("https://geocoding-api.open-meteo.com/v1/search?count=5&language=pt").unwrap();
    u.query_pairs_mut().append_pair("name", name);
    let r = fetch_json(&ctx, u.as_str()).await?;
    Ok(r["results"].as_array().cloned().unwrap_or_default().iter().map(|p| {
        let region: Vec<&str> = [p["admin1"].as_str(), p["country"].as_str()].into_iter().flatten().collect();
        json!({ "name": p["name"], "region": region.join(", "), "lat": p["latitude"], "lon": p["longitude"] })
    }).collect())
}

#[tauri::command]
pub async fn weather_get(ctx: State<'_, Ctx>, lat: f64, lon: f64) -> R<Value> {
    if !(lat.abs() <= 90.0 && lon.abs() <= 180.0) {
        return Err("Local inválido.".into());
    }
    fetch_json(&ctx, &format!(
        "https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&timezone=auto&forecast_days=4\
         &current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day\
         &daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max\
         &hourly=temperature_2m,precipitation_probability,weather_code&forecast_hours=12"
    )).await
}

// ---- Câmbio (Frankfurter / BCE), uma consulta por moeda por hora
#[tauri::command]
pub async fn info_rate(ctx: State<'_, Ctx>, from: String, to: String) -> R<Value> {
    let ok = |s: &str| s.len() == 3 && s.chars().all(|c| c.is_ascii_uppercase());
    if !ok(&from) || !ok(&to) {
        return Err("Moeda inválida.".into());
    }
    if from == to {
        return Ok(json!({ "rate": 1, "date": "" }));
    }
    let cached = ctx.rates.lock().unwrap().get(&from).filter(|(at, _)| at.elapsed().as_secs() < 3600).map(|(_, v)| v.clone());
    let hit = match cached {
        Some(v) => v,
        None => {
            let r = fetch_json(&ctx, &format!("https://api.frankfurter.dev/v1/latest?base={from}")).await?;
            ctx.rates.lock().unwrap().insert(from.clone(), (Instant::now(), r.clone()));
            r
        }
    };
    let rate = hit["rates"][&to].as_f64().ok_or(format!("Sem cotação de {from} para {to}."))?;
    Ok(json!({ "rate": rate, "date": hit["date"] }))
}

// ---- Carga deste computador: CPU e rede pela diferença entre duas leituras.
pub struct Sys {
    pub(crate) sys: sysinfo::System,
    nets: sysinfo::Networks,
    last: Option<Instant>,
}
impl Default for Sys {
    fn default() -> Self {
        Sys { sys: sysinfo::System::new(), nets: sysinfo::Networks::new_with_refreshed_list(), last: None }
    }
}

#[tauri::command(async)]
pub fn system_stats(ctx: State<'_, Ctx>) -> Value {
    let mut s = ctx.sys.lock().unwrap();
    s.sys.refresh_cpu_usage();
    s.sys.refresh_memory();
    s.nets.refresh(true);
    let elapsed = s.last.map(|l| l.elapsed().as_secs_f64());
    s.last = Some(Instant::now());
    let net = elapsed.filter(|e| *e > 0.2).map(|e| {
        let (rx, tx) = s.nets.iter().fold((0u64, 0u64), |(r, t), (_, n)| (r + n.received(), t + n.transmitted()));
        json!({ "rx": rx as f64 / e, "tx": tx as f64 / e })
    });
    let disks: Vec<Value> = sysinfo::Disks::new_with_refreshed_list()
        .iter()
        .filter(|d| d.total_space() > 0)
        .map(|d| json!({ "mount": d.mount_point().to_string_lossy(), "total": d.total_space(), "free": d.available_space() }))
        .collect();
    json!({
        "cpu": s.sys.global_cpu_usage().round(), "cores": s.sys.cpus().len(),
        "memTotal": s.sys.total_memory(), "memFree": s.sys.available_memory(),
        "disks": disks, "net": net, "uptime": sysinfo::System::uptime(),
    })
}
