// "Feeds" (RSS/Atom: blogs, YouTube, Reddit, lançamentos do GitHub, Hacker News) e "Monitor de sites" (no ar ou
// fora, e em quanto tempo). Só leitura de endereços http(s) que o próprio usuário digitou.
use crate::Ctx;
use quick_xml::events::{BytesStart, Event};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use tauri::State;

type R<T> = Result<T, String>;

fn web_url(raw: &str) -> R<url::Url> {
    let u = url::Url::parse(raw.trim()).map_err(|_| "Endereço inválido.")?;
    if !matches!(u.scheme(), "http" | "https") || u.host_str().is_none() || raw.len() > 2000 {
        return Err("Use um endereço http(s).".into());
    }
    Ok(u)
}

#[derive(Default)]
struct Item {
    title: String,
    link: String,
    date: String,
    image: String,
}

fn attr(e: &BytesStart, k: &[u8]) -> Option<String> {
    e.attributes().flatten().find(|a| a.key.local_name().as_ref() == k).and_then(|a| a.unescape_value().ok()).map(|v| v.to_string())
}

/// RSS 2.0, RDF e Atom: título do feed e até 60 entradas (título, link, data, miniatura do YouTube quando houver).
pub fn parse_feed(xml: &str) -> R<Value> {
    let bad = || "Esse endereço não é um feed RSS/Atom.".to_string();
    let mut r = quick_xml::Reader::from_str(xml);
    r.config_mut().trim_text(false);
    let (mut feed_title, mut items, mut cur, mut path) = (String::new(), Vec::<Item>::new(), None::<Item>, Vec::<String>::new());
    let mut is_feed = false;
    let mut buf = String::new(); // texto do elemento atual, juntando pedaços, entidades e CDATA
    loop {
        match r.read_event().map_err(|_| bad())? {
            ev @ (Event::Start(_) | Event::Empty(_)) => {
                let empty = matches!(ev, Event::Empty(_));
                let (Event::Start(e) | Event::Empty(e)) = ev else { unreachable!() };
                let name = String::from_utf8_lossy(e.local_name().as_ref()).to_string();
                is_feed |= matches!(name.as_str(), "rss" | "feed" | "RDF");
                if matches!(name.as_str(), "item" | "entry") {
                    cur = Some(Item::default());
                }
                if let Some(it) = cur.as_mut() {
                    // Atom: <link rel="alternate" href="..."/>; YouTube: <media:thumbnail url="..."/>
                    if name == "link" && it.link.is_empty() && attr(&e, b"rel").is_none_or(|r| r == "alternate") {
                        it.link = attr(&e, b"href").unwrap_or_default();
                    }
                    if name == "thumbnail" && it.image.is_empty() {
                        it.image = attr(&e, b"url").unwrap_or_default();
                    }
                }
                if !empty {
                    path.push(name);
                    buf.clear();
                }
            }
            Event::End(_) => {
                if !buf.trim().is_empty() {
                    take_text(&mut cur, &mut feed_title, path.last(), buf.trim().to_string());
                }
                buf.clear();
                if path.pop().is_some_and(|n| n == "item" || n == "entry") {
                    items.extend(cur.take());
                    if items.len() >= 60 {
                        break;
                    }
                }
            }
            Event::Text(t) => {
                let text = t.decode().map(|c| c.to_string()).unwrap_or_default();
                buf.push_str(&quick_xml::escape::unescape(&text).map(|c| c.to_string()).unwrap_or(text));
            }
            Event::CData(t) => buf.push_str(&String::from_utf8_lossy(&t.into_inner())),
            Event::GeneralRef(g) => {
                let name = g.decode().map(|c| c.to_string()).unwrap_or_default();
                match g.resolve_char_ref() {
                    Ok(Some(c)) => buf.push(c),
                    _ => buf.push_str(quick_xml::escape::resolve_predefined_entity(&name).unwrap_or("")),
                }
            }
            Event::Eof => break,
            _ => {}
        }
    }
    if !is_feed {
        return Err(bad());
    }
    let ms = |d: &str| chrono::DateTime::parse_from_rfc2822(d).or_else(|_| chrono::DateTime::parse_from_rfc3339(d)).map(|d| d.timestamp_millis()).ok();
    let items: Vec<Value> = items.into_iter().filter(|i| !i.title.is_empty()).map(|i| json!({ "title": i.title, "link": i.link, "date": ms(&i.date), "image": i.image })).collect();
    Ok(json!({ "title": feed_title, "items": items }))
}

fn take_text(cur: &mut Option<Item>, feed_title: &mut String, tag: Option<&String>, text: String) {
    let tag = tag.map(String::as_str).unwrap_or("");
    match cur.as_mut() {
        Some(it) => match tag {
            "title" if it.title.is_empty() => it.title = text,
            "link" if it.link.is_empty() => it.link = text,
            "pubDate" | "published" | "updated" | "date" if it.date.is_empty() => it.date = text,
            _ => {}
        },
        None if tag == "title" && feed_title.is_empty() => *feed_title = text,
        None => {}
    }
}

#[tauri::command]
pub async fn feed_fetch(ctx: State<'_, Ctx>, url: String) -> R<Value> {
    let u = web_url(&url)?;
    let res = ctx.http.get(u).timeout(Duration::from_secs(15)).send().await.map_err(|e| if e.is_timeout() { "O site demorou para responder.".into() } else { format!("Sem conexão: {e}") })?;
    if !res.status().is_success() {
        return Err(format!("O site respondeu {}.", res.status().as_u16()));
    }
    if res.content_length().is_some_and(|n| n > 5_000_000) {
        return Err("Feed grande demais.".into());
    }
    let text = res.text().await.map_err(|e| e.to_string())?;
    if text.len() > 5_000_000 {
        return Err("Feed grande demais.".into());
    }
    parse_feed(&text)
}

/// No ar = resposta com código abaixo de 400 em até 10 s.
#[tauri::command]
pub async fn site_check(ctx: State<'_, Ctx>, url: String) -> R<Value> {
    let u = web_url(&url)?;
    let start = Instant::now();
    let res = ctx.http.get(u).timeout(Duration::from_secs(10)).send().await;
    let ms = start.elapsed().as_millis() as u64;
    Ok(match res {
        Ok(r) => json!({ "ok": r.status().as_u16() < 400, "status": r.status().as_u16(), "ms": ms }),
        Err(e) => json!({ "ok": false, "status": null, "ms": ms, "error": if e.is_timeout() { "Não respondeu em 10 s".to_string() } else if e.is_connect() { "Sem conexão com o site".to_string() } else { e.to_string() } }),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_rss_and_atom() {
        let rss = r#"<?xml version="1.0"?><rss><channel><title>Blog &amp; Cia</title><item><title><![CDATA[Post <1>]]></title><link>https://a.com/1</link><pubDate>Sat, 19 Dec 2026 10:00:00 +0000</pubDate></item></channel></rss>"#;
        let v = parse_feed(rss).unwrap();
        assert_eq!(v["title"], "Blog & Cia");
        assert_eq!(v["items"][0]["title"], "Post <1>");
        assert_eq!(v["items"][0]["link"], "https://a.com/1");
        assert!(v["items"][0]["date"].is_i64());
        let atom = r#"<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><title>Canal</title><entry><title>Vídeo</title><link rel="alternate" href="https://youtube.com/watch?v=x"/><published>2026-12-19T10:00:00+00:00</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/x/hq.jpg"/></media:group></entry></feed>"#;
        let v = parse_feed(atom).unwrap();
        assert_eq!(v["title"], "Canal");
        assert_eq!(v["items"][0]["link"], "https://youtube.com/watch?v=x");
        assert_eq!(v["items"][0]["image"], "https://i.ytimg.com/vi/x/hq.jpg");
        assert!(parse_feed("<html><body>oi</body></html>").is_err());
        assert!(web_url("file:///c:/x").is_err());
    }
}
