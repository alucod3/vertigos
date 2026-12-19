---
status: ACTIVE
complexity: 2          # 1 | 2 | 3
versioning: semver     # milestone | semver
repository: C:/Users/DOOM/Documents/LAB/vertigos
remote: https://github.com/alucod3/vertigos (público, MIT)
owner: alucod3
created: 2026-12-19
tags: [projeto/vertigos]
---
# VERTIGOS — Contexto

> Documento lido em toda sessão. Mantenha curto (≤ 1 página). Detalhes ficam nos outros documentos.

## O que é
Ambiente de trabalho pessoal para Windows, feito para monitor vertical: widgets organizados em workspaces (tarefas, notas, agenda, mídia, mensageiros, timer…), com motor aberto para outras pessoas criarem widgets.

## Problema e objetivo
Reunir numa tela vertical o que o dono usa o dia inteiro, sem trocar de janela, com visual escuro e premium. Projeto open source desde a 0.5.0.

## Classificação
- **Nível:** 2 — SQLite local (1), dados pessoais e sessões de mensageiros (1), várias integrações: agenda iCal, clima, câmbio, YouTube/Twitch/Kick/Spotify, WhatsApp/Telegram (2), distribuído por instalador no GitHub (1), front + back Rust (1), falha = perda de dados do usuário (1). Soma 7. Adotado no framework na 0.6.0 (projeto já existente).
- **Agentes ativos:** Orchestrator, Software Architect, Backend Engineer (Rust), Frontend Engineer, QA Engineer. Security Engineer por gatilho (IPC, webviews de terceiros, caminhos locais).
- **Skills relevantes:** fw-frontend-development, fw-testing, fw-code-review, fw-security-audit (por gatilho), fw-documentation.
- **Workflows em uso:** Feature, Bug, Release.

## Stack e arquitetura (resumo)
Tauri 2 (Rust) + React 19 / TypeScript / Vite / Tailwind 4 no WebView2. SQLite (rusqlite) em `%APPDATA%\vertigos`. Grade de widgets: react-grid-layout (ACCEPTED na 0.6.0, [[ADR-001-grade-react-grid-layout]]). Ver [[ARCHITECTURE]] e `docs/WIDGETS.md` (contrato de widgets).

## Regras de negócio essenciais
- Nenhuma operação é dada como concluída antes de a persistência confirmar.
- Nada de dados falsos, botões decorativos ou funções que parecem prontas sem estar.
- Mídia e mensageiros usam o player/página do próprio serviço (login, DRM e controles reais).
- Comandos nativos só para as janelas do app (main/capture/player); webviews de terceiros sem IPC.

## Restrições e decisões que não mudam sem ADR
- Rust/Tauri como backend (0.4.0, troca do Electron).
- Contrato de widgets: uma pasta por widget com `manifest.ts` + `Widget.tsx` (0.5.0).
- Máquina do dono sem Visual Studio: build com llvm-mingw (ver README > Desenvolver).

## Como rodar
```
npm install
npm run dev                      # app em modo desenvolvimento
npm test                         # testes da interface (node:test) + cargo test
npx tauri build --debug --no-bundle; node scripts/smoke.mjs <exe>   # teste completo no app real
```

## Documentos
[[CURRENT-STATUS]] · [[ROADMAP]] · [[CHANGELOG]] · [[REQUIREMENTS]] · [[ARCHITECTURE]] · [[PROJECT-BRIEF]] · `WIDGETS.md`
