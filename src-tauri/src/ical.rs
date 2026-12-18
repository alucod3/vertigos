// Links iCal (o "endereço secreto" do Google Agenda, Outlook, Apple): eventos de um intervalo, com repetições
// (RRULE/EXDATE/RDATE) e ocorrências movidas ou canceladas (RECURRENCE-ID).
use chrono::{DateTime, Duration, Local, NaiveDate, NaiveDateTime, TimeZone, Utc};
use rrule::RRuleSet;
use serde::Serialize;
use std::collections::{HashMap, HashSet};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CalEvent {
    pub id: String,
    pub calendar: String,
    pub title: String,
    pub start: i64,
    pub end: i64,
    pub all_day: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
}

/// O Google dá "webcal://" ou "https://…/basic.ics"; o que não for https é recusado.
pub fn calendar_url(raw: &str) -> Result<String, String> {
    if raw.len() > 2000 {
        return Err("Link inválido.".into());
    }
    let t = raw.trim();
    let t = if t.to_lowercase().starts_with("webcal://") { format!("https://{}", &t[9..]) } else { t.to_string() };
    let u = url::Url::parse(&t).map_err(|_| "Link inválido.".to_string())?;
    if u.scheme() != "https" {
        return Err("O link precisa começar com https:// ou webcal://.".into());
    }
    Ok(u.to_string())
}

struct Prop {
    params: HashMap<String, String>,
    value: String,
}

#[derive(Default)]
struct VEvent {
    props: HashMap<String, Vec<Prop>>,
}
impl VEvent {
    fn get(&self, k: &str) -> Option<&Prop> {
        self.props.get(k).and_then(|v| v.first())
    }
    fn text(&self, k: &str) -> Option<String> {
        self.get(k).map(|p| unescape(&p.value)).filter(|s| !s.is_empty())
    }
}

fn unescape(s: &str) -> String {
    s.replace("\\n", "\n").replace("\\N", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")
}

fn parse_line(line: &str) -> Option<(String, Prop)> {
    // O valor começa no primeiro ':' fora de aspas.
    let mut quoted = false;
    let idx = line.char_indices().find(|(_, c)| {
        if *c == '"' {
            quoted = !quoted;
        }
        *c == ':' && !quoted
    })?.0;
    let (head, value) = (&line[..idx], &line[idx + 1..]);
    let mut parts = head.split(';');
    let name = parts.next()?.to_uppercase();
    let params = parts.filter_map(|p| p.split_once('=')).map(|(k, v)| (k.to_uppercase(), v.trim_matches('"').to_string())).collect();
    Some((name, Prop { params, value: value.to_string() }))
}

/// Nomes de fuso do Windows (Outlook) que mais aparecem por aqui; os IANA (Google, Apple) já funcionam direto.
fn tz_name(name: &str) -> Option<chrono_tz::Tz> {
    let iana = match name {
        "E. South America Standard Time" => "America/Sao_Paulo",
        "SA Eastern Standard Time" => "America/Fortaleza",
        "Central Brazilian Standard Time" => "America/Cuiaba",
        "SA Western Standard Time" => "America/Manaus",
        "Tocantins Standard Time" => "America/Araguaina",
        "Bahia Standard Time" => "America/Bahia",
        "UTC" | "Coordinated Universal Time" => "UTC",
        "GMT Standard Time" => "Europe/London",
        "W. Europe Standard Time" => "Europe/Berlin",
        "Romance Standard Time" => "Europe/Paris",
        "Eastern Standard Time" => "America/New_York",
        "Central Standard Time" => "America/Chicago",
        "Mountain Standard Time" => "America/Denver",
        "Pacific Standard Time" => "America/Los_Angeles",
        other => other,
    };
    iana.parse().ok()
}

/// Um DTSTART/DTEND/EXDATE como instante, e se é dia inteiro.
fn to_instant(p: &Prop, value: &str) -> Option<(DateTime<Utc>, bool)> {
    let v = value.trim();
    if v.len() == 8 || p.params.get("VALUE").is_some_and(|x| x == "DATE") {
        let d = NaiveDate::parse_from_str(&v[..8], "%Y%m%d").ok()?;
        let local = Local.from_local_datetime(&d.and_hms_opt(0, 0, 0)?).earliest()?;
        return Some((local.with_timezone(&Utc), true));
    }
    if let Some(z) = v.strip_suffix('Z') {
        return Some((Utc.from_utc_datetime(&NaiveDateTime::parse_from_str(z, "%Y%m%dT%H%M%S").ok()?), false));
    }
    let naive = NaiveDateTime::parse_from_str(v, "%Y%m%dT%H%M%S").ok()?;
    // shortcut: fuso desconhecido vira o fuso deste computador; trocar por um mapa completo do Windows se aparecer erro real.
    let dt = match p.params.get("TZID").and_then(|n| tz_name(n)) {
        Some(tz) => tz.from_local_datetime(&naive).earliest()?.with_timezone(&Utc),
        None => Local.from_local_datetime(&naive).earliest()?.with_timezone(&Utc),
    };
    Some((dt, false))
}

/// DTSTART no formato que a crate rrule entende (TZID IANA quando houver, senão UTC).
fn rrule_dtstart(p: &Prop, start: DateTime<Utc>, all_day: bool) -> String {
    if !all_day {
        if let Some(tz) = p.params.get("TZID").and_then(|n| tz_name(n)) {
            return format!("DTSTART;TZID={}:{}", tz.name(), start.with_timezone(&tz).format("%Y%m%dT%H%M%S"));
        }
    }
    format!("DTSTART:{}", start.format("%Y%m%dT%H%M%SZ"))
}

fn duration_of(ev: &VEvent, start: DateTime<Utc>, all_day: bool) -> Duration {
    if let Some((end, _)) = ev.get("DTEND").and_then(|p| to_instant(p, &p.value)) {
        return end - start;
    }
    if let Some(d) = ev.get("DURATION").and_then(|p| iso_duration(&p.value)) {
        return d;
    }
    if all_day { Duration::days(1) } else { Duration::zero() }
}

/// "P1D", "PT1H30M", "-PT15M"…
fn iso_duration(s: &str) -> Option<Duration> {
    let (neg, s) = s.strip_prefix('-').map_or((false, s.trim_start_matches('+')), |r| (true, r));
    let s = s.strip_prefix('P')?;
    let (mut total, mut num) = (0i64, String::new());
    for c in s.chars() {
        match c {
            '0'..='9' => num.push(c),
            'T' => {}
            u => {
                let n: i64 = num.parse().ok()?;
                num.clear();
                total += n * match u {
                    'W' => 604_800,
                    'D' => 86_400,
                    'H' => 3_600,
                    'M' => 60,
                    'S' => 1,
                    _ => return None,
                };
            }
        }
    }
    Some(Duration::seconds(if neg { -total } else { total }))
}

/// Toda ocorrência que cruza [from, to).
pub fn expand_ics(ics: &str, from: DateTime<Utc>, to: DateTime<Utc>, calendar: &str) -> Result<(Vec<CalEvent>, Option<String>), String> {
    if !ics.contains("BEGIN:VCALENDAR") {
        return Err("Esse link não é de um calendário iCal.".into());
    }
    // Linhas dobradas (CRLF + espaço) voltam a ser uma.
    let unfolded = ics.replace("\r\n", "\n").replace("\n ", "").replace("\n\t", "");
    let (mut events, mut name, mut cur, mut depth) = (Vec::<VEvent>::new(), None, None::<VEvent>, 0);
    for line in unfolded.lines() {
        let Some((k, p)) = parse_line(line) else { continue };
        match (k.as_str(), p.value.to_uppercase().as_str()) {
            ("BEGIN", "VEVENT") => cur = Some(VEvent::default()),
            ("END", "VEVENT") => events.extend(cur.take()),
            ("BEGIN", _) if cur.is_some() => depth += 1, // VALARM dentro do evento
            ("END", _) if cur.is_some() && depth > 0 => depth -= 1,
            ("X-WR-CALNAME", _) if cur.is_none() => name = Some(unescape(&p.value)),
            _ => {
                if let (Some(ev), 0) = (cur.as_mut(), depth) {
                    ev.props.entry(k).or_default().push(p);
                }
            }
        }
    }

    let mut out = Vec::new();
    let push = |out: &mut Vec<CalEvent>, ev: &VEvent, start: DateTime<Utc>, dur: Duration, all_day: bool| {
        let end = start + dur;
        if ev.text("STATUS").is_some_and(|s| s.eq_ignore_ascii_case("CANCELLED")) || end <= from || start >= to {
            return;
        }
        let uid = ev.text("UID").unwrap_or_default();
        out.push(CalEvent {
            id: format!("{uid}@{}", start.timestamp_millis()),
            calendar: calendar.to_string(),
            title: ev.text("SUMMARY").unwrap_or_else(|| "(sem título)".into()),
            start: start.timestamp_millis(),
            end: end.timestamp_millis(),
            all_day,
            location: ev.text("LOCATION"),
        });
    };

    // Ocorrências substituídas: a mestra pula aquele horário; a exceção entra como evento próprio.
    let mut moved: HashMap<String, HashSet<i64>> = HashMap::new();
    for ev in &events {
        if let Some(r) = ev.get("RECURRENCE-ID").and_then(|p| to_instant(p, &p.value)) {
            moved.entry(ev.text("UID").unwrap_or_default()).or_default().insert(r.0.timestamp_millis());
        }
    }

    for ev in &events {
        let Some(sp) = ev.get("DTSTART") else { continue };
        let Some((start, all_day)) = to_instant(sp, &sp.value) else { continue };
        let dur = duration_of(ev, start, all_day);
        let rules = ev.props.get("RRULE");
        if ev.get("RECURRENCE-ID").is_some() || rules.is_none() {
            push(&mut out, ev, start, dur, all_day);
            continue;
        }
        let mut spec = vec![rrule_dtstart(sp, start, all_day)];
        for r in rules.into_iter().flatten() {
            // UNTIL só com data: vira o fim do dia em UTC, como a crate exige.
            let fixed: Vec<String> = r.value.split(';').map(|kv| match kv.split_once('=') {
                Some(("UNTIL", v)) if v.len() == 8 => format!("UNTIL={v}T235959Z"),
                Some(("UNTIL", v)) if !v.ends_with('Z') => format!("UNTIL={v}Z"),
                _ => kv.to_string(),
            }).collect();
            spec.push(format!("RRULE:{}", fixed.join(";")));
        }
        let skip: HashSet<i64> = ev
            .props
            .get("EXDATE")
            .into_iter()
            .flatten()
            .flat_map(|p| p.value.split(',').filter_map(|v| to_instant(p, v)).map(|x| x.0.timestamp_millis()).collect::<Vec<_>>())
            .chain(moved.get(&ev.text("UID").unwrap_or_default()).into_iter().flatten().copied())
            .collect();
        let extra: Vec<DateTime<Utc>> = ev.props.get("RDATE").into_iter().flatten().flat_map(|p| p.value.split(',').filter_map(|v| to_instant(p, v)).map(|x| x.0).collect::<Vec<_>>()).collect();
        let set: RRuleSet = match spec.join("\n").parse() {
            Ok(s) => s,
            Err(_) => {
                push(&mut out, ev, start, dur, all_day); // regra que a crate não entende: ao menos a primeira ocorrência
                continue;
            }
        };
        let after = (from - dur - Duration::seconds(1)).with_timezone(&rrule::Tz::UTC);
        let before = to.with_timezone(&rrule::Tz::UTC);
        let dates = set.after(after).before(before).all(20_000).dates;
        for d in dates.into_iter().map(|d| d.with_timezone(&Utc)).chain(extra) {
            if !skip.contains(&d.timestamp_millis()) {
                push(&mut out, ev, d, dur, all_day);
            }
        }
    }
    out.sort_by_key(|e| e.start);
    Ok((out, name))
}

#[cfg(test)]
mod tests {
    use super::*;

    const ICS: &str = "BEGIN:VCALENDAR\r\nX-WR-CALNAME:Trabalho\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Daily\r\nDTSTART;TZID=America/Sao_Paulo:20261201T090000\r\nDTEND;TZID=America/Sao_Paulo:20261201T093000\r\nRRULE:FREQ=DAILY;COUNT=10\r\nEXDATE;TZID=America/Sao_Paulo:20261203T090000\r\nBEGIN:VALARM\r\nTRIGGER:-PT10M\r\nEND:VALARM\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:a\r\nRECURRENCE-ID;TZID=America/Sao_Paulo:20261204T090000\r\nSUMMARY:Daily movida\r\nDTSTART;TZID=America/Sao_Paulo:20261204T150000\r\nDTEND;TZID=America/Sao_Paulo:20261204T153000\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b\r\nSUMMARY:Feriado\\, folga\r\nDTSTART;VALUE=DATE:20261202\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:c\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED\r\nDTSTART:20261202T120000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";

    #[test]
    fn expands_recurring_exceptions_and_all_day() {
        let from = Utc.with_ymd_and_hms(2026, 12, 1, 0, 0, 0).unwrap();
        let to = Utc.with_ymd_and_hms(2026, 12, 6, 0, 0, 0).unwrap();
        let (ev, name) = expand_ics(ICS, from, to, "T").unwrap();
        assert_eq!(name.as_deref(), Some("Trabalho"));
        let titles: Vec<&str> = ev.iter().map(|e| e.title.as_str()).collect();
        // 1,2,(3 excluído),(4 movido),5 → 3 diárias + movida + feriado; cancelado fora
        assert_eq!(titles.iter().filter(|t| **t == "Daily").count(), 3, "{titles:?}");
        assert!(titles.contains(&"Daily movida"));
        assert!(titles.contains(&"Feriado, folga"));
        assert!(!titles.contains(&"Cancelado"));
        let first = ev.iter().find(|e| e.title == "Daily").unwrap();
        assert_eq!(first.start, Utc.with_ymd_and_hms(2026, 12, 1, 12, 0, 0).unwrap().timestamp_millis());
        assert_eq!(first.end - first.start, 30 * 60_000);
        assert!(ev.iter().find(|e| e.title.starts_with("Feriado")).unwrap().all_day);
    }

    #[test]
    fn url_rules() {
        assert_eq!(calendar_url("webcal://x.com/a.ics").unwrap(), "https://x.com/a.ics");
        assert!(calendar_url("http://x.com/a.ics").is_err());
        assert!(calendar_url("file:///c").is_err());
        assert_eq!(iso_duration("PT1H30M"), Some(Duration::minutes(90)));
    }
}
