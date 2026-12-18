# VertigOS: arquitetura

## Stack

Rust · Tauri 2 (WebView2) · React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · lucide-react (ícones).
Rust: rusqlite (SQLite embutido), reqwest (rustls), sysinfo, chrono-tz + rrule (agenda), plugins oficiais do Tauri (atalho global, diálogo, abrir, área de transferência, iniciar com o Windows, instância única).

## Estrutura de pastas

```
src-tauri/src/
  lib.rs         janelas (principal, captura, player), monitores, atalhos globais, log, protocolo vmedia, filtro de origem do IPC
  cmd.rs         comandos: estado, banco, atalhos, captura, backup, diagnóstico, rotinas, sistema
  db.rs          SQLite: migrações, backup diário, integridade e recuperação, CRUD com lixeira, busca, histórico de notas
  entities.rs    lista branca de tipos e campos, validação (espelha src/lib/entities.ts)
  ical.rs        leitor iCal próprio com fusos e recorrência
  info.rs        clima, câmbio, agenda, monitor do sistema
  media.rs       arquivos locais (vmedia://, com Range), player destacado, pausar tudo
  messenger.rs   WhatsApp/Telegram em WebView2 próprio sobre o espaço do widget
  music.rs, dictation.rs, media-session.ps1   controle de mídia do Windows e Handy
src/
  state/model.ts   modelo puro (tipos, reducer, normalização). Sem React, sem I/O: testável em Node
  state/store.tsx  provider React: carrega, salva com debounce, espera a gravação ao fechar, undo e toasts
  lib/api.ts       acesso à ponte; lib/tauri-bridge.ts liga cada método a um comando Rust; fallback localStorage só no navegador
  lib/data.ts      cache por tipo de registro + gravação confirmada; lib/open.ts abre um item vindo da busca
  components/      shell (barra, abas, painéis, paleta, onboarding, moldura de widget, UI base, PlayerWindow)
  widgets/         registro + um arquivo por widget (carregado sob demanda via React.lazy)
tests/             node:test (lógica da interface); testes do banco, iCal e validação ficam no Rust (cargo test)
scripts/smoke.mjs  teste ponta a ponta do app desktop real via DevTools Protocol do WebView2
```

## Rust/Tauri (0.4)

- Mesmo banco e mesma pasta (`%APPDATA%\vertigos`): quem atualiza da 0.3 mantém tudo. O estado da janela foi para o kv do banco.
- Janela sem moldura do Windows: barra própria arrastável com minimizar, maximizar e fechar. Fechar espera a última gravação.
- Mídia: players do YouTube/Twitch/Spotify em iframe isolado (sandbox) na página; arquivos locais servidos por `vmedia.localhost` com Range. Arquivos locais retomam de onde foram pausados.
- Mensageiros: cada serviço num WebView2 nativo com perfil próprio, posto sobre o espaço do widget e escondido quando há diálogo aberto ou modo ajustes. Microfone e câmera usam o pedido de permissão do próprio WebView2.
- Widgets: Acesso Rápido ordena pelo uso dentro de cada grupo; Clima avisa a primeira hora com chuva provável (≥ 50%) nas próximas 12 h.

## Decisões

| Decisão | Por quê |
|---|---|
| Estado inteiro num reducer puro (`model.ts`) | Toda mudança é uma ação nomeada; undo vira "restaurar o estado anterior"; testes não precisam de React. |
| Layout salvo = cópia profunda com ids novos e sem estado de execução | Editar o workspace nunca altera um layout salvo; aplicar um layout não duplica um timer em andamento. |
| Workspaces desmontam ao trocar; estado vem do store | Nada roda escondido (economia de CPU); o conteúdo não se perde porque vive no store, não no componente. Scroll guardado por workspace. |
| Timer guarda timestamps, não contagem | Continua certo após troca de workspace, fechamento ou crash, sem nenhum intervalo em segundo plano. |
| Widgets em chunks separados | Só carrega o código do que aparece na tela. |
| Barra de título própria com `titleBarOverlay` | Controles nativos do Windows mantidos; a área deles é reservada via `env(titlebar-area-*)`. |
| `<dialog>` nativo para painéis | Focus trap, Esc e fundo inerte de graça, com acessibilidade correta. |

## Persistência (Fase 1)

- `userData/state.json`: estado do app. `userData/window.json`: posição/monitor da janela (do processo principal).
- Gravação: arquivo temporário → `fsync` → `rename`. Um crash no meio nunca deixa um arquivo pela metade.
- Antes de cada gravação, a versão anterior válida vira `state.backup.json`.
- Na leitura, arquivo ilegível → cópia `state.corrupt-<data>.json` guardada → carrega o backup → aviso na tela.
- O indicador "Salvo" só aparece depois da confirmação do processo principal. Falha → "Não salvo: tentando de novo" (nova tentativa a cada 3 s).
- Ao fechar a janela no meio do debounce, um `saveSync` garante a última edição.
- Na Fase 2 o estado do app foi para o SQLite (abaixo). `state.json` virou `state.migrated.json` na primeira abertura e não é mais lido; `window.json` continua em JSON.

## Persistência (Fase 2): SQLite

- `node:sqlite` embutido no Electron 45 (SQLite 3.54, FTS5 disponível): **sem módulo nativo, sem rebuild**. Arquivo `userData/vertigos.db`, WAL + `synchronous=FULL`.
- Uma tabela `records` (id, tipo, JSON, texto de busca normalizado, datas, `deleted_at`) para caixa de entrada, notas, tarefas, projetos e atalhos; `note_history`; `kv` para o estado de layout. Tipos e campos ficam numa lista branca (`electron/entities.ts`), usada tanto para validar no processo principal quanto para tipar o renderer.
- Migrações versionadas por `PRAGMA user_version`, cada uma numa transação. Antes de migrar um banco existente: backup. Banco de versão mais nova: o app recusa abrir e mostra o erro, sem tocar no arquivo.
- Exclusão é sempre lixeira (30 dias): todo "Excluir" tem Desfazer.
- Integridade: `quick_check` ao abrir; se falhar, o arquivo vai para `vertigos.db.corrupt-<data>` e o backup diário mais recente entra no lugar (aviso na tela).
- Backup diário consistente (`VACUUM INTO`) em `userData/backups`, guardando 7 dias.
- Histórico de notas: a versão anterior é guardada no máximo a cada 5 min de edição, até 50 por nota.
- Busca: todas as palavras, sem acento e sem diferenciar maiúsculas (coluna normalizada + `LIKE` com escape). FTS5 não foi usado de propósito: com poucos milhares de registros o `LIKE` responde em milissegundos; trocar se a base passar de ~50 mil registros.
- No renderer, uma cache por tipo (`src/lib/data.ts`) compartilhada pelos widgets; a tela só muda depois que o banco confirma. Edições seguidas no mesmo registro se somam (`patch`), sem sobrescrever com dados antigos. A janela de captura avisa a principal por `db:changed`.

## Creative Hub (Fase 3)

- Novo tipo `swipes` na mesma tabela `records` (sem migração): título, conteúdo, categoria (Hooks, Headlines, Ângulos, Criativos, VSLs, Copywriting, Storytelling, Referências, Ideias), tags, links, favorito, projeto, datas de criação e atualização. O processo principal recusa categoria desconhecida e links que não sejam http(s).
- O nome da categoria entra no texto de busca: "ângulos inimigo" acha um item de Ângulos. Filtro local no widget (`swipe-logic.ts`), busca global pelo Ctrl+K.
- O widget pode ser duplicado; cada cópia lembra sua categoria (ex.: um "Hooks" e um "Headlines" lado a lado).
- Editor com salvamento automático compartilhado com Notas (`useAutosave` em `widgets/common.tsx`).
- Copiar passa pelo processo principal (`clipboard:write`, só texto, máx. 1 MB), porque a API web do navegador recusa quando a janela não está em foco.
- Aviso de novidades guardado no estado (`newsSeen`/`NEWS_LEVEL`): aparece uma vez para quem já usava o app e some ao abrir ou dispensar.

## Media Center (Fase 4)

- Tipo `media` (título, link **ou** arquivo, categoria, favorito, assistir depois, última reprodução).
- Links tocam no widget num `<webview>` com o player do próprio serviço (`playerUrl`: YouTube embed, player da Twitch, embed do Spotify; o resto, a página). O processo principal força em todo webview: sem preload, sem Node, sandbox, sessão `persist:media`, só http(s). Pop-ups vão para o navegador.
- Arquivos locais tocam por `vmedia://item/<id>`: o caminho vem do banco, nunca da página; extensão de áudio/vídeo e existência conferidas.
- Um player por vez; fechar ou trocar de workspace libera. Oclusão de janela do Windows e throttling desligados para a reprodução não pausar quando o app está atrás de outra janela.

## Automações (Fase 5)

- Tipo `routines`: nome, workspace, atalho global, ações (programa, pasta, arquivo, site, script). Executadas só no processo principal, cada passo validado na hora (absoluto, existe, http(s)); resultado por passo.
- Scripts: só `.bat`/`.cmd`, com autorização por arquivo numa janela do sistema; guardada com o SHA-256 do conteúdo, então um arquivo alterado pede de novo. Instaladores nunca.
- Atalhos globais registrados a cada mudança nas rotinas; conflito (com outro programa ou com a captura) aparece como inativo.
- Iniciar com o Windows por `setLoginItemSettings`.

## Estabilidade (Fase 6)

- Backup manual e restauração (confirmação no sistema; cópia de segurança `vertigos.db.before-restore-*` antes; reinicia o app).
- Log de erros (`logs/vertigos.log`, 1 MB com rotação): exceções do processo principal, da tela e processos encerrados. Tela que trava é recarregada.
- Diagnóstico em Preferências → Dados: integridade do banco, contagens, backups, memória, versões e últimos erros, sem conteúdo dos registros.
- Instalador NSIS via electron-builder (`npm run dist`), sem assinatura de código.

## Dia a dia (0.2)

- `electron/info.ts`: tudo o que vem de fora passa pelo processo principal (a tela não tem rede pela CSP). Hosts fixos: Open-Meteo (clima), Frankfurter/BCE (câmbio, cache de 1 h). Monitor: CPU por diferença entre leituras de `os.cpus()`, discos por `statfs`, rede por `netstat -e`; lido só com o widget na tela.
- Agenda: links iCal (https/webcal) guardados no kv do banco; a tela recebe só eventos e nome mascarado, nunca o link. `electron/ical.ts` usa ical.js para recorrência, exceções e fusos.
- Tarefas: campos `repeat` e `spentMin`. Concluir uma recorrente cria a próxima (desfazer remove). Bloco de foco concluído soma 25 min na tarefa, inclusive se terminou com o app fechado.
- Calculadora da paleta: parser próprio (`src/lib/calc.ts`), sem eval.

## Mensageiros (0.2)

- WhatsApp Web e Telegram Web em `<webview>` com partições próprias (`persist:whatsapp`, `persist:telegram`): só o host oficial carrega e navega; links vão para o navegador. Permissões: notificações, áudio (mensagens de voz), cópia. User agent de Chrome (o WhatsApp recusa o do Electron).
- `MessengerHost` mantém o webview fora dos workspaces e o posiciona sobre o espaço do widget a cada quadro; fora da tela fica invisível mas rodando (notificações e não lidas pelo título da página).
- Sair da conta: confirmação do sistema e limpeza só daquela sessão.

## Módulos, layout e temas (0.3)

- `prefs.removed` lista os módulos desinstalados; `installed()` (registry) filtra o que aparece em widgets, Ctrl+K e hosts. Instalações novas começam sem WhatsApp, Telegram, Música e Ditado. As funções que não são widgets ficam em `FEATURES`.
- Modo ajustes (`state/layoutEdit.ts`): fora dele não há arraste nem alça; o redimensionamento escolhe o tamanho mais próximo (`nearestSize`) e a largura (meia ou inteira).
- Temas: os componentes só usam tokens (`--color-*`); `[data-theme]` no `<html>` troca os valores. Todo texto passa de 4,5:1 em todas as superfícies.
- Mensageiros: o webview segue o espaço do widget por eventos (ResizeObserver, scroll, resize) em vez de a cada quadro; CPU com mensageiros visíveis caiu de ~7% para ~3,7% de um núcleo.

## Música e Ditado (0.3)

- Música: um único processo PowerShell (WinRT `GlobalSystemMediaTransportControlsSessionManager`) aberto sob demanda e fechado após 60 s sem uso; só comandos de uma lista fixa. YouTube toca num webview fora da tela (`MusicHost`); Spotify não roda no Electron sem Widevine, então abre no app via `spotify:`.
- Ditado: o Handy (MIT) é um programa à parte; o VertigOS só o encontra nos caminhos de instalação, o inicia com `--start-hidden`, lê os atalhos de `settings_store.json` e o histórico de `history.db` (somente leitura). Nada é escrito nos arquivos dele.

## Segurança

A tela não tem Node; só chama comandos Rust registrados. Todo comando passa por um filtro que aceita apenas as janelas do app (main, capture, player) servidas de `tauri.localhost`; os WebView2 dos mensageiros não têm IPC. Cada comando valida o payload (objeto versionado, máx. 5 MB; links só http/https). CSP no `tauri.conf.json`: só scripts do app, rede só para o IPC, iframes só https. Navegação para fora do app bloqueada; pop-ups vão para o navegador; instância única.

Quick Access (Fase 2): o renderer só envia o **id** do atalho; o destino é lido do banco no processo principal. Links só http(s); caminhos precisam ser absolutos e existir; scripts e instaladores (`.bat`, `.cmd`, `.ps1`, `.vbs`, `.js`, `.msi`, `.reg`…) são recusados até a fase de automação. Arquivos abrem com o plugin de abrir do Tauri (o Windows decide o programa), nunca com um shell.

## Riscos técnicos e como estão tratados

| Risco | Situação |
|---|---|
| SQLite nativo (`better-sqlite3`) exige rebuild para a versão do Electron e toolchain C++ no Windows | Resolvido na Fase 2 com `node:sqlite` embutido. Risco restante: a API é marcada como "release candidate" no Node 24; está isolada em `electron/db.ts`. |
| Embeds de YouTube/Twitch com restrições (DRM, X-Frame-Options, autenticação) | Fase 4. Usar `<webview>`/`WebContentsView` isolado e abertura externa como fallback; nunca simular controles. |
| Monitor vertical desconectado ou trocado de lugar | Tratado: posição salva só é usada se ainda estiver visível; senão monitor preferido → monitor vertical → principal. Evento `display-removed` reposiciona. |
| DPI diferente por monitor | Electron trata coordenadas em DIP; escala de interface configurável (80–150%). |
| Atalhos globais conflitando com outros apps | Captura (Ctrl+Shift+Espaço) já trata: se o registro falhar, o widget e as Preferências mostram o motivo, e trocar o atalho só vale se o novo registrar (o antigo continua funcionando). |
| Execução de apps/scripts (automação) | Fase 5. Só caminhos validados no processo principal, lista explícita, nunca a partir de conteúdo externo. |
| Arquivo de estado crescendo (notas longas) | Notas e tarefas vão para o SQLite (1 MB por campo); só o layout fica no `kv` (limite de 5 MB). |
| Backup diário perde o que mudou no dia se o banco corromper | WAL + `synchronous=FULL` tornam corrupção rara; o aviso de recuperação diz isso com clareza. Backup mais frequente pode vir na fase de diagnóstico. |

## Como rodar

Veja "Desenvolver" no README (toolchain llvm-mingw, `npm run dev`, `npm test`, `npm run dist`, `scripts/smoke.mjs`).
