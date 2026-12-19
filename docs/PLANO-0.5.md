# VertigOS 0.5: plano (engenharia)

Base: branch `rust-tauri`, commit `1c7ddf8` (0.4.0). Só análise e plano; nada implementado aqui.

## Conceito em 5 linhas

1. Um "desktop pessoal" para Windows pensado para monitor vertical: uma janela escura com workspaces (abas) cheios de widgets em grade bento, sem rolagem.
2. O motor (shell) cuida de workspaces, layout, temas, paleta Ctrl+K, busca global, captura global, loja de módulos, backup e diagnóstico.
3. Os widgets são módulos: tarefas, notas, caixa de entrada, projetos, acesso rápido, mídia, rotinas, agenda, clima etc.
4. Tudo que toca o sistema (SQLite, arquivos, rede, atalhos, outros programas) mora no Rust, atrás de comandos validados; a tela não tem rede nem Node.
5. A 0.5 transforma o motor em plataforma aberta: um contrato de widget estável, widgets entram por PR no repositório (nada de código remoto em tempo de execução).

## Achados

| # | Item | Problema | Decisão | Dono |
|---|---|---|---|---|
| 1 | Registro de widgets (`widgets/registry.ts`, `WidgetType` em `model.ts`, `FOUND` e `openNew` em `App.tsx`, `RUNTIME_KEYS` em `model.ts`) | Um widget novo exige editar 4–5 arquivos do núcleo; listas de tipos duplicadas e acopladas (o modelo conhece campos do Timer) | Reestruturar: contrato único (`WidgetManifest`), uma pasta por widget, registro automático | front |
| 2 | Widgets importam `lib/api`, `lib/data`, `state/store` direto | Não há fronteira: qualquer widget chama qualquer comando Rust; impossível revisar o que um widget de terceiro toca | Reestruturar: widget recebe `ctx` (settings, coleções declaradas, coleção própria, toast, abrir link, capacidades declaradas); imports proibidos checados em teste | front |
| 3 | Armazenamento de terceiros | Só existem as 8 coleções da lista branca; um widget novo que precise de registros teria de mudar o Rust | Aprimorar: coleção genérica por widget, `w.<id>` (título + JSON), sem comando novo | back + front |
| 4 | Bloco temporário (`scratchpad`) | Duplica Notas; o texto vive no estado de layout (cada tecla regrava o estado inteiro e re-renderiza o app; salvar/aplicar layout copia o texto) | Remover, convertendo o texto existente em nota antes de tirar o widget | front |
| 5 | `MusicHost` (player do YouTube escondido fora da tela) | Segundo player de YouTube além do Media Center; roda escondido (contradiz "nada roda escondido"); acoplado ao `App.tsx` | Remover. Música fica com controles do Windows + links do Spotify; link do YouTube salvo vira item do Media Center ao clicar | front |
| 6 | Aviso de novidades (`newsSeen`, `NEWS_LEVEL`, `openNew`, banner com 6 níveis históricos) | Lixo de migração das fases 1–3; para quem instala o projeto aberto não significa nada | Remover (o campo antigo no estado é ignorado pelo `normalizeState`) | front |
| 7 | Desfazer (`undoable` em `store.tsx`) | Restaura o estado inteiro de antes: qualquer mudança feita nos 8 s seguintes (outro widget, timer iniciado, troca de workspace) é perdida | Reestruturar: desfazer restaura só o que a ação mudou e que não foi mexido depois (merge por referência) | front |
| 8 | Migrações da era Electron (`state.json`, `window.json`, `migratedFrom`) | Código morto: o único usuário já passou da 0.3; o projeto aberto começa na 0.5 | Remover | back + front |
| 9 | `.cargo/config.toml` e `rust-toolchain.toml` forçam `x86_64-pc-windows-gnullvm` + llvm-mingw | Quem clona com Visual Studio Build Tools (o caso comum) não compila | Aprimorar: alvo padrão do Rust; llvm-mingw vira opção documentada | back (+ README pelo front) |
| 10 | Filtro de IPC (`trusted()` em `lib.rs`) | Aceita qualquer `localhost` também na versão de release | Aprimorar: `localhost` só em build de debug | back |
| 11 | `prefs.removed` aceita só `/^[a-z]{2,20}$/` | Ids de widget com dígito ou mais longos seriam descartados ao carregar | Aprimorar: mesma regra do id do manifesto | front |
| 12 | `saveSync` do desktop devolve `{ ok: true }` sem esperar | Diz que salvou antes de salvar (regra do PRD) | Aprimorar: retorno `void`; o fechamento já espera o `api.save` | front |
| 13 | `docs/ARCHITECTURE.md` | Metade descreve Electron (`node:sqlite`, `<webview>`, preload, `electron/*.ts`) | Reescrever curto, só o que existe | engenheiro |
| 14 | `docs/USABILITY-AUDIT.md` | Auditoria da fase 1 do app Electron | Remover | engenheiro |
| 15 | Comentários/termos antigos (`preload`, `Electron accelerator`, `'electron'` no nome da fonte de música, JSDoc solto acima de `dictation` em `api.ts`, `dist-electron/` no `.gitignore`, nomes em inglês "Home/Work" no onboarding) | Confunde quem chega | Limpar | front / back / engenheiro (cada um nos seus arquivos) |
| 16 | Spotify no Media Center (`playerUrl` gera embed do Spotify) | Não verificado se toca no WebView2 (o próprio `music.rs` diz que o player web precisa de DRM) | QA verifica; se não tocar, front remove o caso Spotify do `playerUrl` (Spotify fica só no widget Música, que abre o app) | QA → front |
| 17 | Validação duplicada TS (`lib/entities.ts`) e Rust (`entities.rs`) | Duas cópias das regras | Manter (o TS só serve à prévia no navegador e aos testes); QA cobre a regra nova nos dois | — |
| 18 | Ditado, Mensageiros, Rotinas, Captura, Backup, Agenda, Clima, Monitor, Creative Hub, Revisão, Relógio | Funcionam e têm razão de existir | Manter; só migrar para o contrato | front |
| 19 | Licença | Dependências MIT/Apache/ISC/domínio público; Handy é programa externo (MIT) e não é distribuído | MIT, sem impedimento | front (LICENSE) |

Fora do escopo (não propor): recursos novos, carregamento de widgets remotos, mudar o esquema do banco.

## Contrato de widget

### Princípios

- Widget = pasta `src/widgets/<id>/` com `manifest.ts` (exporta `default`) e o componente. Entra por PR; é compilado junto. Nada é baixado ou executado em tempo de execução.
- O widget só fala com o app pelo `ctx` que recebe. Ele declara no manifesto quais coleções compartilhadas e quais capacidades nativas usa; o `ctx` só entrega o que foi declarado.
- Honestidade: isso não é sandbox (tudo roda no mesmo JS). A segurança real continua no Rust (cada comando valida) e na revisão do PR; o manifesto existe para a revisão ver em uma tela o que o widget toca, e um teste barra imports proibidos.

### Tipos (arquivo novo `src/widgets/sdk.ts`)

```ts
import type { ComponentType, LazyExoticComponent } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Bridge } from '../lib/api.ts'
import type { Base, Entity, RecordOf } from '../lib/entities.ts'
import type { WidgetSize } from '../state/model.ts'

/** /^[a-z][a-z0-9]{1,29}$/. Gravado no estado salvo: nunca muda depois de publicado. Igual ao nome da pasta. */
export type WidgetId = string

export type WidgetCategory = 'Essenciais' | 'Produtividade' | 'Comunicação' | 'Criação' | 'Mídia' | 'Automação' | 'Ferramentas'

/** Fatias da ponte nativa que um widget pode pedir. Capacidade nova = mudança revisada no Rust e aqui. */
export type NativeApi = {
  info: Bridge['info']                  // clima, câmbio, carga do sistema
  calendar: Bridge['calendar']
  shortcuts: Bridge['shortcuts']        // abrir/verificar atalhos por id, escolher arquivo
  media: Bridge['media']
  music: Bridge['music']
  messenger: Bridge['messenger']
  routines: Bridge['routines']
  capture: Pick<Bridge['capture'], 'getShortcut' | 'show'>
  noteHistory: Bridge['db']['history']
}
export type Capability = keyof NativeApi

/** Registro da coleção própria do widget (`w.<id>` no banco). */
export type WidgetItem = Base & { title?: string; data: unknown }

/** Coleção viva: a tela só muda depois que o banco confirma. */
export type Collection<R extends Base> = {
  items: R[] | undefined                 // undefined = primeira carga em andamento
  error?: string
  retry(): void
  save(rec: Omit<R, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<R>   // rejeita se não gravou
  patch(current: R, changes: Partial<R>): Promise<R>
  remove(id: string): Promise<void>      // lixeira (30 dias)
  restore(id: string): Promise<void>
}

export type WidgetContext<C extends Capability = Capability> = {
  /** Instância na tela (id único por instância; o widget pode ter várias se `multiple`). */
  instance: { id: string; title?: string; size: WidgetSize; span: 1 | 2 }
  /** Configuração desta instância. Só configuração: conteúdo vai para coleções. */
  settings: Record<string, unknown>
  /** Chaves começando com "_" são estado de execução: não vão para cópias nem layouts salvos. */
  setSettings(patch: Record<string, unknown>): void
  /** Coleção compartilhada; só as listadas em `manifest.collections` (outra lança erro). */
  useCollection<E extends Entity>(entity: E): Collection<RecordOf<E>>
  /** Coleção privada deste tipo de widget. */
  useOwnCollection(): Collection<WidgetItem>
  /** Pedidos "abrir o registro X" vindos da busca global (para `manifest.opens`). */
  useOpenRequest(handler: (id: string) => void): void
  toast(message: string, undo?: () => void): void
  /** Só http(s); validado no Rust (`open_external`). */
  openUrl(url: string): Promise<void>
  copyText(text: string): Promise<void>
  /** Mostra um widget de outro tipo (aqui, no workspace que o tem, ou adiciona). */
  showWidget(id: WidgetId): void
  goToWorkspace(id: string): void
  workspaces: { id: string; name: string }[]
  isDesktop: boolean
  /** Só as capacidades declaradas em `manifest.capabilities`. */
  native: Pick<NativeApi, C>
}

export type WidgetProps<C extends Capability = Capability> = { ctx: WidgetContext<C> }

export type WidgetManifest<C extends Capability = never> = {
  id: WidgetId
  name: string
  description: string
  icon: LucideIcon
  category: WidgetCategory
  /** Tamanho ao adicionar. */
  size: WidgetSize
  span: 1 | 2
  /** Pode existir mais de uma instância. */
  multiple: boolean
  /** Liga/desliga simples no menu do widget (gravados em settings). */
  toggles?: { key: string; label: string }[]
  /** Coleções compartilhadas que lê ou grava. */
  collections?: Entity[]
  /** Capacidades nativas que usa. */
  capabilities?: C[]
  /** Resultados da busca global desta coleção abrem este widget. */
  opens?: Entity | 'own'
  /** Custo mostrado na loja (memória, processos). */
  weight?: string
  Component: LazyExoticComponent<ComponentType<WidgetProps<C>>>
}

export const defineWidget = <C extends Capability = never>(m: WidgetManifest<C>) => m
```

`sdk.ts` também reexporta os utilitários que hoje estão em `widgets/common.tsx` (`DataGate`, `SaveBadge`, `ago`, `dueLabel`, `errMsg`) e `useAutosave(collection, rec, initial)` passando a receber a `Collection` em vez da entidade. `common.tsx` é apagado.

### Registro (`src/widgets/index.ts`, substitui `registry.ts`)

```ts
const found = import.meta.glob<{ default: WidgetManifest<Capability> }>('./*/manifest.ts', { eager: true })
export const WIDGETS: WidgetManifest<Capability>[]   // validados e em ordem: categoria, depois nome
export const widgetDef: (id: string) => WidgetManifest<Capability> | undefined
export const installed: (removed: string[]) => WidgetManifest<Capability>[]
export { FEATURES } // Ditado continua como função do sistema, fora dos widgets
```

Validação ao carregar: id casa a regex, id igual ao nome da pasta, id único, `size`/`span` válidos. Manifesto inválido: em dev lança erro; em produção é ignorado e vai para o log (`api.diag.log`).

### Regras de import (checadas por teste)

Arquivos em `src/widgets/**` (exceto `sdk.ts` e `index.ts`) não podem importar: `lib/api`, `lib/tauri-bridge`, `lib/data`, `lib/open`, `state/store`, `@tauri-apps/*`. Podem importar `react`, `lucide-react`, `../sdk.ts`, componentes de `src/components/` (kit de UI, `CaptureBox`, `MessengerHost`), `lib/entities.ts`, `lib/useNow.ts`, `../shared/*` e arquivos da própria pasta.

### Banco: coleção própria (contrato entre front e back)

- Nome da coleção: `w.<id>` (ex.: `w.habits`), regex Rust `^w\.[a-z][a-z0-9]{1,29}$`.
- Usa os comandos que já existem, sem comando novo: `db_list { entity }`, `db_upsert { entity, rec }`, `db_remove { entity, id }`, `db_restore { entity, id }`, `db_search { q }`, evento `db:changed` com o nome da coleção.
- Campos aceitos: `title` (texto, ≤ 1 MB, opcional) e `data` (JSON, ≤ 256 KB serializado, obrigatório, qualquer forma). Outros campos são descartados.
- Busca: só `title`. Resultado de `db_search`: `{ entity: "w.<id>", id, title, snippet: "" }`.
- Id novo: prefixo `wd_`.
- Diagnóstico (`diag_info.db.counts`) conta essas coleções pelo nome.

### Migração dos widgets atuais

1. Criar `sdk.ts` e `index.ts`; `WidgetFrame` monta o `ctx` (a partir de `useStore`, `lib/data`, `lib/open`, `api`) e renderiza `<def.Component ctx={ctx} />`.
2. Mover cada widget para `src/widgets/<id>/` (`manifest.ts` + `Widget.tsx` + lógica pura `logic.ts` quando houver). Código usado por mais de um widget (`task-logic.ts`, `TaskList`, `updateTask`) vai para `src/widgets/shared/tasks.ts(x)`. WhatsApp e Telegram: duas pastas, um componente em `src/widgets/shared/Messenger.tsx`. `lib/weather.ts` vai para `src/widgets/weather/logic.ts`. `accelerator`/`prettyKey` saem de `SystemDrawer.tsx` para `src/lib/keys.ts`.
3. Troca mecânica dentro de cada widget: `w.settings` → `ctx.settings`; `set` → `ctx.setSettings`; `useRecords(e)` + `save/patch/remove(e, …)` → `ctx.useCollection(e)`; `api.x` → `ctx.native.x`; `useStore().toast` → `ctx.toast`; `useOpenRequest(e, fn)` → `ctx.useOpenRequest(fn)`; `useShowWidget()` → `ctx.showWidget`; `api.openExternal` → `ctx.openUrl`.
4. Timer: chaves de execução renomeadas para `_endAt`, `_left`, `_swStart`, `_swAcc`, `_done`. `normalizeWidget` renomeia as antigas uma vez (só para `type === 'timer'`). `RUNTIME_KEYS` some; `cloneWidget` apaga toda chave que começa com `_`. `BackgroundTimers` no `App.tsx` lê as chaves novas.
5. `App.tsx`: `FOUND` vira consulta `WIDGETS.find((d) => d.opens === hit.entity)`; hits `w.<id>` abrem o widget `<id>`. Ícone e grupo vêm do manifesto.
6. Manifestos previstos (coleções / capacidades / opens):

| id | collections | capabilities | opens |
|---|---|---|---|
| capture | inbox | capture | — |
| inbox | inbox, tasks, notes, swipes | — | inbox |
| quickaccess | shortcuts | shortcuts | shortcuts |
| tasks | tasks, projects | — | tasks |
| review | tasks, inbox | calendar | — |
| agenda | — | calendar | — |
| projects | projects, tasks, swipes | — | projects |
| notes | notes | noteHistory | notes |
| music | media | music | — |
| whatsapp, telegram | — | messenger | — |
| creativehub | swipes, projects | — | swipes |
| media | media | media | media |
| routines | routines | routines, shortcuts | routines |
| clock | — | — | — |
| weather | — | info | — |
| system | — | info | — |
| timer | tasks | media | — |

## Tarefas por dono

### Back-end (só `src-tauri/`)

- B1 Coleção `w.<id>` conforme o contrato acima. Arquivos: `src-tauri/src/entities.rs` (`is_entity`, `sanitize`, `search_text`, `describe`, `names`/contagens), `src-tauri/src/db.rs` (`new_id` → `wd_` para `w.`). Testes Rust: aceita `w.habits`; recusa `w.Habits`, `w.`, `w.a`, `x.habits`, `w.habits/../x`; descarta campo extra; recusa `data` ausente ou > 256 KB; busca acha pelo título; remove/restaura.
- B2 Remover a importação de `state.json` e `window.json`, o campo `migrated_from` do `Ctx` e `migratedFrom` da resposta de `store_load`. Arquivos: `lib.rs`, `cmd.rs`.
- B3 `trusted()`: host `localhost` só com `cfg!(debug_assertions)`; em release só `tauri.localhost`/esquema `tauri`. Arquivo: `lib.rs`.
- B4 Apagar `src-tauri/rust-toolchain.toml` e as linhas `[build] target` / `[target.x86_64-pc-windows-gnullvm]` / `[env]` de `src-tauri/.cargo/config.toml` (apagar o arquivo se ficar vazio). O build passa a sair em `src-tauri/target/debug/` e `src-tauri/target/release/`.
- B5 Versão `0.5.0` e `license = "MIT"` em `Cargo.toml`; versão em `tauri.conf.json`.
- B6 Comentários que citam Electron/player do YouTube interno (`db.rs`, `lib.rs`, `music.rs` linha 1–3). Sem mudança de comportamento.

### Front-end (só `src/`, `docs/WIDGETS.md`, `README.md`, `LICENSE`, `CONTRIBUTING.md`)

- F1 Contrato: criar `src/widgets/sdk.ts`, `src/widgets/index.ts`, `src/widgets/shared/`, `src/lib/keys.ts`; apagar `src/widgets/registry.ts` e `src/widgets/common.tsx`; mover todos os widgets para pastas (ver "Migração"); ajustar `components/WidgetFrame.tsx`, `AddWidgetDialog.tsx`, `ModuleStore.tsx`, `palette-pages.tsx`, `SystemDrawer.tsx`, `MessengerHost.tsx`, `App.tsx`.
- F2 `state/model.ts`: `WidgetType` vira `string` (sem união); remover `RUNTIME_KEYS` (regra `_`), renomear chaves do timer em `normalizeWidget`; regex de `prefs.removed` = `^[a-z][a-z0-9]{1,29}$`.
- F3 Desfazer: nova ação pura `{ type: 'undo'; before: AppState; after: AppState }` em `model.ts`. Para cada workspace (por id), `layouts` e `prefs`: se o valor atual é a mesma referência que em `after`, volta para o de `before`; workspace apagado pela ação volta na posição antiga; `activeWorkspaceId` volta só se ainda for o de `after`. `store.tsx`: `undoable` guarda `before` e `after` e despacha essa ação.
- F4 Remover o Bloco temporário: função pura `takeScratchpads(state): { texts: { widgetId: string; title?: string; text: string }[] }` em `model.ts`; no carregamento (`store.tsx`), cada texto não vazio vira nota (`save('notes', { title: título ou 'Bloco temporário', body: texto })`) e só depois da gravação confirmada o widget é removido (`widget/remove`). Falha: widget fica, aviso em toast, tenta no próximo início. Apagar `ScratchpadWidget.tsx`.
- F5 CANCELADO pelo orquestrador: o dono pediu explicitamente que playlists do YouTube/Spotify toquem enquanto ele trabalha. `MusicHost` fica; só migrar o widget Música para o contrato (o player continua tocando o que o usuário escolheu, sempre com controle visível no widget).
- F6 Remover aviso de novidades: `newsSeen`, `NEWS_LEVEL`, ação `news/seen`, `openNew` e o banner em `App.tsx`; `onboarding/done` só marca `onboarded`.
- F7 Coleções `w.<id>` no front: `lib/entities.ts` (tipo `OwnEntity = \`w.${string}\``, `sanitize`/`describe`/`searchText` genéricos para elas), `lib/data.ts` aceitar `Entity | OwnEntity`, `lib/api.ts` (prévia no navegador).
- F8 `api.ts`: `saveSync` retorna `void`; remover `migratedFrom`; corrigir JSDoc solto; comentários "preload/Electron" em `api.ts`, `tauri-bridge.ts`, `SystemDrawer.tsx`; tirar `'electron'` de `sourceName`; nomes PT no texto do onboarding.
- F9 Se o QA confirmar que o embed do Spotify não toca no Media Center: remover o caso Spotify de `playerUrl` e "Spotify" do texto do Media Center.
- F10 Docs: `docs/WIDGETS.md` (o que é o contrato, passo a passo com exemplo mínimo de um widget com coleção própria, tabela de capacidades, regras de import, checklist do PR, "por que não há widgets remotos"); `README.md` (lista de widgets sem Bloco temporário, Música sem player interno, seção Desenvolver com toolchain padrão e llvm-mingw opcional, link para WIDGETS.md, CONTRIBUTING e licença); `LICENSE` (MIT, titular "Os autores do VertigOS"); `CONTRIBUTING.md` curto (como rodar, `npm test`, um PR por widget, nada de dados falsos ou botões sem função, mensagens em pt-BR).

### Engenheiro (arquivos de raiz e docs gerais)

- E1 Reescrever `docs/ARCHITECTURE.md` (≤ 80 linhas, só Tauri; incluir contrato e coleção `w.<id>`).
- E2 Apagar `docs/USABILITY-AUDIT.md`.
- E3 `.gitignore`: tirar `dist-electron/`. `package.json`: versão `0.5.0`, `"license": "MIT"`.
- E4 Revisar os PRs de B e F contra este plano antes do QA.

### QA (só `tests/` e `scripts/`)

- Q1 Ajustar testes quebrados: imports de `widgets/*-logic.ts` → novas pastas; `NEWS_LEVEL` sai de `swipes.test.ts`; chaves do timer com `_`.
- Q2 Novos testes (node:test): `undo` (remover widget, mudar outro widget, desfazer: o removido volta e a outra mudança fica; apagar workspace e desfazer volta na mesma posição); `takeScratchpads`; `cloneWidget` não copia chaves `_`; normalização renomeia chaves antigas do timer; `prefs.removed` aceita `abc2` e recusa `A`, `../x`.
- Q3 Teste do contrato: lista `src/widgets/*/manifest.ts` com `fs`, importa cada um e verifica id = pasta, regex, unicidade, `size`/`span` válidos, `opens` ∈ coleções; e varre `src/widgets/**` procurando imports proibidos.
- Q4 `scripts/smoke.mjs`: remover o cenário M (migração do `state.json`); caminho padrão do exe → `src-tauri/target/debug/vertigos.exe`; novo cenário: `invoke('db_upsert', { entity: 'w.smoke', rec: { title: 't', data: { a: 1 } } })` grava (conferir no SQLite), `w.Smoke` é recusado, `db_search('t')` devolve `entity: 'w.smoke'`; Bloco temporário com texto no estado salvo vira nota no próximo início e o widget some.
- Q5 Verificar à mão se o embed do Spotify toca no Media Center e avisar o front (F9).

## Critérios de aceite (QA)

1. `npm test` passa (node:test + `cargo test`) e `npm run build` passa sem erro de tipo.
2. O app compila com o toolchain padrão do Rust (sem llvm-mingw) e `scripts/smoke.mjs` passa.
3. Nenhum arquivo em `src/widgets/**` (fora `sdk.ts`/`index.ts`) importa `lib/api`, `lib/tauri-bridge`, `lib/data`, `lib/open`, `state/store` ou `@tauri-apps/*`.
4. Adicionar um widget = criar uma pasta com `manifest.ts` e componente; nenhum outro arquivo editado. Provado seguindo o exemplo de `docs/WIDGETS.md` numa cópia de trabalho (não comitar).
5. Coleção `w.<id>`: grava, lista, busca, vai para a lixeira e volta; nome fora da regex é recusado pelo Rust com erro legível.
6. Pedir uma coleção não declarada no manifesto lança erro; `ctx.native` só tem as capacidades declaradas.
7. Desfazer não apaga mudanças feitas depois da ação desfeita.
8. Texto de um Bloco temporário existente aparece como nota após atualizar; nenhum texto é perdido se a gravação falhar.
9. A música escolhida no widget Música continua tocando ao trocar de workspace, e o widget sempre mostra o que toca com pausar/parar que funcionam.
10. Não há mais banner de novidades nem código de `newsSeen`/`NEWS_LEVEL`/`state.json`/`window.json`/`migratedFrom` (busca no repositório vazia).
11. Em build de release, uma página em `http://localhost` não consegue chamar comandos.
12. `LICENSE` (MIT), `CONTRIBUTING.md` e `docs/WIDGETS.md` existem; `README.md` e `docs/ARCHITECTURE.md` não citam Electron nem o Bloco temporário; `docs/USABILITY-AUDIT.md` não existe.
13. Versão 0.5.0 em `package.json`, `Cargo.toml` e `tauri.conf.json`.


## Decisões do orquestrador

- F5 cancelado (ver acima). Titular da licença: "Os autores do VertigOS". O build com llvm-mingw continua possível por variáveis de ambiente (documentar no README).
