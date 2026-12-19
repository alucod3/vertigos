# VertigOS: arquitetura

## Stack

Rust · Tauri 2 (WebView2) · React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · lucide-react.
Rust: rusqlite (SQLite embutido), reqwest (rustls), sysinfo, chrono-tz + rrule, plugins oficiais do Tauri (atalho global, diálogo, abrir, área de transferência, iniciar com o Windows, instância única).

## Pastas

```
src-tauri/src/
  lib.rs         janelas (principal, captura, player), monitores, atalhos globais, log, protocolo vmedia, filtro de origem do IPC
  cmd.rs         comandos: estado, banco, atalhos, captura, backup, diagnóstico, rotinas, sistema
  db.rs          SQLite: migrações, backup diário, integridade e recuperação, CRUD com lixeira, busca, histórico de notas
  entities.rs    lista branca de tipos e campos + coleções próprias de widget (w.<id>); espelha src/lib/entities.ts
  ical.rs        leitor iCal com fusos e recorrência
  info.rs        clima, câmbio, agenda, monitor do sistema
  media.rs       arquivos locais (vmedia, com Range), player destacado, pausar tudo
  messenger.rs   WhatsApp/Telegram em WebView2 próprio sobre o espaço do widget
  music.rs, dictation.rs, media-session.ps1   controle de mídia do Windows e Handy
src/
  state/model.ts   modelo puro (tipos, reducer, normalização, desfazer). Sem React, sem I/O: testável em Node
  state/store.tsx  provider: carrega, salva com debounce, espera a gravação ao fechar, desfazer e toasts
  lib/             ponte (api.ts → tauri-bridge.ts), cache de registros (data.ts), validação espelhada (entities.ts)
  components/      shell: barra, abas, painéis, paleta Ctrl+K, loja de módulos, moldura de widget
  widgets/         sdk.ts (contrato), index.ts (registro automático), shared/, uma pasta por widget
tests/             node:test (lógica da interface e contrato); banco, iCal e validação são testados no Rust
scripts/smoke.mjs  teste ponta a ponta do app real pelo DevTools Protocol do WebView2
```

## Contrato de widget

Detalhes e exemplo em [WIDGETS.md](WIDGETS.md).

- Um widget é a pasta `src/widgets/<id>/` com `manifest.ts` (id, nome, ícone, categoria, tamanho, coleções, capacidades nativas) e o componente. O registro (`widgets/index.ts`) encontra as pastas no build e recusa manifestos inválidos.
- O widget recebe um `ctx`: suas configurações, as coleções declaradas, uma coleção própria (`w.<id>`), toast, abrir link, copiar, abrir registro e só as capacidades nativas declaradas. Um teste barra imports diretos da ponte, do banco e do estado global.
- Coleção própria: registros `{ title, data }` (JSON até 256 KB) na mesma tabela `records`, validados no Rust (`^w\.[a-z][a-z0-9]{1,29}$`), com busca pelo título, lixeira e restauração.
- Não é sandbox: todos os widgets rodam na mesma página. A segurança vem da validação no Rust e da revisão dos PRs. Widgets entram só pelo repositório; nada é carregado de fora em tempo de execução.

## Dados

- Pasta `%APPDATA%\vertigos` (ou `VERTIGOS_USER_DATA`): `vertigos.db` (WAL, `synchronous=FULL`), `backups/` (diário, 7 cópias, mais manuais), `logs/`, perfis dos mensageiros.
- Tabelas: `records` (tipo, JSON, texto de busca sem acentos, datas, `deleted_at`), `note_history`, `kv` (layout, estado da janela, agendas, scripts autorizados).
- Banco corrompido: o arquivo é separado e o último backup restaurado; a tela avisa.
- Nenhuma operação é dada como concluída antes da confirmação do banco; fechar a janela espera a última gravação.

## Segurança

- A tela não tem Node nem rede (CSP: scripts só do app, conexões só para o IPC, iframes só https).
- Todo comando passa por um filtro que aceita só as janelas do app (main, capture, player) servidas de `tauri.localhost`; `localhost` só no build de desenvolvimento. Os WebView2 dos mensageiros não têm IPC.
- Cada comando valida o payload. Atalhos e rotinas: a tela envia só o id; o destino vem do banco. Caminhos precisam ser absolutos e existir; scripts (`.bat`, `.cmd`, `.ps1`…) só rodam depois de autorização por arquivo (hash) em diálogo do sistema.
- Links externos só http(s); pop-ups vão para o navegador; instância única.

## Mídia e mensageiros

- YouTube, Twitch e Spotify tocam no player oficial de cada serviço, em iframe isolado (sandbox). Arquivos locais saem por `vmedia.localhost` com Range e retomam de onde pararam.
- Música: o player do YouTube escolhido no widget Música continua tocando ao trocar de workspace, sempre com controle visível no widget. O controle de mídia do Windows usa um único processo PowerShell, aberto sob demanda e fechado após 60 s sem uso.
- WhatsApp/Telegram: WebView2 nativo por serviço, com perfil próprio, posto sobre o espaço do widget e escondido com diálogos abertos ou no modo ajustes; não lidas pelo título da página.
- Ditado: o Handy é um programa à parte; o VertigOS só o inicia e lê seus atalhos e histórico (somente leitura).
