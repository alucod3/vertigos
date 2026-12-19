---
id: BUG-003
status: FIXED
severity: alta
origin: QA_IDENTIFIED
version_found: 0.6.0
related: PLANNER-0.7.0 P-01
tags: [projeto/vertigos]
---
# BUG-003: Twitch não toca dentro do app

## Ambiente
Windows 11, app 0.6.0 (release), dados em pasta temporária. Medido em 2026-12-19.

## Passos para reproduzir
1. Adicionar `https://www.twitch.tv/gaules` no Media Center.
2. Reproduzir.

## Esperado
A live toca no player embutido.

## Observado
O player mostra a tela de bloqueio da Twitch (ícone de proibido).

## Causa raiz
A Twitch só aceita ser embutida em páginas seguras; o app servia a tela em `http://tauri.localhost`.

## Correção
`use_https_scheme(true)` nas janelas main, capture e player (`lib.rs`, `media.rs`); CSP e `mediaSrc` aceitam `https`; `trusted_url` aceita `https://tauri.localhost`.

## Teste de regressão
`node scripts/perf.mjs <exe> https://www.twitch.tv/<canal>`: live em 1080p, 0 quadros perdidos (2026-12-19). `cargo test` cobre `trusted_url` com https.
