import { Palette, Store, Lock, LockOpen, Briefcase, Command as CmdIcon, Home, LayoutGrid, Layers, Play, Plus, Search, Settings, Sparkles, Timer as TimerIcon, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createFrom, quickCommands, WS_ICONS } from './components/palette-pages.tsx'
import { toggleEditing, setEditing, useEditing } from './state/layoutEdit.ts'
import { ModuleStore, setStoreOpen } from './components/ModuleStore.tsx'
import { MusicHost } from './components/MusicHost.tsx'
import { MessengerHost, SERVICES, useUnread, type Service } from './components/MessengerHost.tsx'
import { AddWidgetDialog, addWidgetOfType, revealWidget } from './components/AddWidgetDialog.tsx'
import { CommandPalette, type Command } from './components/CommandPalette.tsx'
import { Onboarding } from './components/Onboarding.tsx'
import { SystemDrawer, type SystemTab } from './components/SystemDrawer.tsx'
import { Button, IconButton, Kbd } from './components/ui.tsx'
import { WorkspaceView } from './components/WorkspaceView.tsx'
import { activeWorkspace, NEWS_LEVEL, widget, THEMES } from './state/model.ts'
import { useStore } from './state/store.tsx'
import { installed } from './widgets/registry.ts'
import * as T from './widgets/timer-logic.ts'
import { useNow } from './lib/useNow.ts'
import { api, isDesktop } from './lib/api.ts'
import { requestOpen } from './lib/open.ts'
import { errMsg, useShowWidget } from './widgets/common.tsx'
import { applyRun } from './widgets/routine-logic.ts'
import { useRecords } from './lib/data.ts'
import type { Entity } from './lib/entities.ts'
import { formatNumber, parse } from './lib/calc.ts'
import { Calculator, Minus, Square } from 'lucide-react'
import { CheckSquare, FileText, FolderKanban, Inbox, Lightbulb, Rocket, Workflow, Zap } from 'lucide-react'

const ICONS: Record<string, LucideIcon> = WS_ICONS

export default function App() {
  const { state, dispatch, undoable, status, loadInfo, toasts, dismiss, toast } = useStore()
  const show = useShowWidget()
  const [palette, setPalette] = useState(false)
  const [adding, setAdding] = useState(false)
  const [system, setSystem] = useState<SystemTab | null>(null)
  const [banner, setBanner] = useState(true)
  const ws = activeWorkspace(state)
  const { accent, scale, reduceMotion, theme } = state.prefs

  useEffect(() => {
    const r = document.documentElement
    r.dataset.theme = theme
    r.style.setProperty('--accent', accent)
    r.style.setProperty('--ui-scale', String(scale))
    r.classList.toggle('reduce-motion', reduceMotion)
  }, [accent, scale, reduceMotion, theme])

  // Switching workspace unmounts the old panel; if focus was there, hand it to the active tab instead of <body>.
  useEffect(() => {
    if (document.activeElement === document.body) document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus()
  }, [ws.id])

  // Função Ditado: while installed, keep Handy running (hidden) so its shortcut works in any program.
  const dictation = !state.prefs.removed.includes('dictation')
  useEffect(() => { if (dictation && isDesktop) api.dictation.ensure().catch(() => {}) }, [dictation])

  // App-level shortcuts. Ctrl+K works everywhere, even while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement
      const editing = t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'
      if (e.key.toLowerCase() === 'z' && !e.shiftKey && !editing) {
        const last = toasts.findLast((x) => x.undo)
        if (last) { e.preventDefault(); last.undo!(); dismiss(last.id) }
        return
      }
      const k = e.key.toLowerCase()
      const i = state.workspaces.findIndex((w) => w.id === state.activeWorkspaceId)
      const go = (n: number) => dispatch({ type: 'workspace/activate', id: state.workspaces[(n + state.workspaces.length) % state.workspaces.length].id })
      if (k === 'k') { e.preventDefault(); setPalette((p) => !p) }
      else if (k === ',') { e.preventDefault(); setSystem('general') }
      else if (k === 'a' && e.shiftKey) { e.preventDefault(); setAdding(true) }
      else if (k === 'l' && e.shiftKey) { e.preventDefault(); toggleEditing() }
      else if (k === 'tab') { e.preventDefault(); go(i + (e.shiftKey ? -1 : 1)) }
      else if (/^[1-9]$/.test(k) && !e.shiftKey) {
        const target = state.workspaces[Number(k) - 1]
        if (target) { e.preventDefault(); dispatch({ type: 'workspace/activate', id: target.id }) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.workspaces, state.activeWorkspaceId, dispatch, toasts, dismiss])

  const { items: routines } = useRecords('routines')
  // A routine started by its global hotkey: switch workspace and say what opened.
  useEffect(() => api.routines.onRan((r) => applyRun(r, dispatch, toast, state.workspaces.map((w) => w.id))), [dispatch, toast, state.workspaces])

  // Palette pages read the latest state through this, so a page left open sees each change.
  const stateRef = useRef(state)
  stateRef.current = state
  const ctx = useMemo(() => ({ get: () => stateRef.current, dispatch, undoable, toast }), [dispatch, undoable, toast])
  const create = useCallback((q: string) => createFrom(ctx, q), [ctx])

  const commands = useMemo<Command[]>(() => [
    ...quickCommands(ctx),
    { id: 'layout-edit', group: 'Ações rápidas', label: 'Ajustar layout (mover e redimensionar)', keywords: 'editar mover arrastar redimensionar tamanho desbloquear organizar', icon: <LockOpen size={15} />, hint: 'Ctrl+Shift+L', run: () => setEditing(true) },
    ...THEMES.map((t) => ({ id: `theme-${t.id}`, group: 'Aparência', label: `Tema: ${t.label}`, keywords: `tema theme aparencia cores ${({ dark: 'escuro dark', oled: 'oled preto black amoled', light: 'claro light branco dia' })[t.id]}`, icon: <Palette size={15} />, hint: state.prefs.theme === t.id ? 'atual' : undefined, run: () => dispatch({ type: 'prefs/set', patch: { theme: t.id } }) })),
    { id: 'layout-lock', group: 'Ações rápidas', label: 'Bloquear layout', keywords: 'travar concluir fixar', icon: <Lock size={15} />, run: () => setEditing(false) },
    ...(isDesktop ? (routines ?? []).map((r) => ({
      id: `run-${r.id}`, group: 'Automações', label: `Executar rotina: ${r.name}`, keywords: 'run executar automação rotina abrir', icon: <Workflow size={15} />,
      run: () => { api.routines.run(r.id).then((res) => applyRun(res, dispatch, toast, state.workspaces.map((w) => w.id)), (e) => toast(errMsg(e))) },
    })) : []),
    ...state.workspaces.map((w, i) => {
      const I = ICONS[w.icon] ?? LayoutGrid
      return { id: `ws-${w.id}`, group: 'Workspaces', label: `Ir para ${w.name}`, keywords: 'go switch abrir trocar workspace', icon: <I size={15} />, hint: i < 9 ? `Ctrl+${i + 1}` : undefined, run: () => dispatch({ type: 'workspace/activate', id: w.id }) }
    }),
    ...installed(state.prefs.removed).map((d) => ({ id: `add-${d.type}`, group: 'Widgets', label: `Adicionar ${d.name} em ${ws.name}`, keywords: `add new novo widget ${d.type}`, icon: <d.icon size={15} />, run: () => addWidgetOfType(dispatch, d.type) })),
    ...state.layouts.map((l) => ({ id: `lay-${l.id}`, group: 'Layouts', label: `Aplicar layout "${l.name}" em ${ws.name}`, keywords: 'apply load carregar usar', icon: <Layers size={15} />, run: () => undoable({ type: 'layout/apply', id: l.id }, `"${l.name}" aplicado em ${ws.name}.`) })),
    { id: 'lay-save', group: 'Layouts', label: `Salvar ${ws.name} como layout…`, keywords: 'save snapshot guardar', icon: <Layers size={15} />, run: () => setSystem('layouts') },
    { id: 'sys', group: 'Sistema', label: 'Preferências', keywords: 'settings preferences config configurações tema theme cor accent escala scale zoom', icon: <Settings size={15} />, hint: 'Ctrl+,', run: () => setSystem('general') },
    { id: 'monitor', group: 'Sistema', label: 'Escolher monitor', keywords: 'display screen tela monitor vertical', icon: <Settings size={15} />, run: () => setSystem('general') },
    { id: 'data', group: 'Sistema', label: 'Dados e atalhos de teclado', keywords: 'shortcuts keyboard data storage backup', icon: <Settings size={15} />, run: () => setSystem('data') },
    ...(isDesktop ? [{ id: 'capture', group: 'Captura', label: 'Abrir caixa de captura rápida', keywords: 'capture quick inbox anotar ideia', icon: <Zap size={15} />, run: () => { api.capture.show() } }] : []),
    { id: 'inbox', group: 'Captura', label: 'Ver Caixa de entrada', keywords: 'inbox capturas', icon: <Inbox size={15} />, run: () => show('inbox') },
  ], [state.workspaces, state.layouts, ws.name, dispatch, undoable, show, routines, toast, ctx])

  // New widgets go to their own workspace for users whose layout predates them.
  const openNew = (type: 'creativehub' | 'media' | 'routines' | 'review' | 'agenda', wsId: string) => {
    dispatch({ type: 'news/seen' })
    const has = state.workspaces.some((x) => x.widgets.some((w) => w.type === type && !w.hidden))
    const home = state.workspaces.find((x) => x.id === wsId)
    if (has || !home) return show(type)
    const w = widget(type, { size: ['routines', 'review', 'agenda'].includes(type) ? 'lg' : 'fill', span: type === 'agenda' ? 1 : 2 })
    dispatch({ type: 'widget/add', widget: w, workspaceId: home.id })
    dispatch({ type: 'workspace/activate', id: home.id })
    revealWidget(w.id)
  }

  const search = useCallback(async (q: string): Promise<Command[]> => {
    const calc = await calculate(q)
    const hits = await api.db.search(q)
    return [...calc, ...hits.map((h) => {
      const { group, Icon, widget } = FOUND[h.entity]
      const run = h.entity === 'shortcuts'
        ? () => { api.shortcuts.open(h.id).then((r) => { if (!r.ok) toast(`Não abriu: ${r.error}`) }) }
        : () => { show(widget); requestOpen(h.entity, h.id) }
      return { id: `found-${h.id}`, group, label: h.title || '(sem texto)', hint: h.snippet.slice(0, 32), icon: <Icon size={15} />, run }
    })]
  }, [show, toast])

  if (status === 'loading') return <div className="h-full" />
  if (!state.onboarded) return <Shell><Onboarding /></Shell>

  const layout = state.layouts.find((l) => l.id === ws.layoutId)
  const visibleCount = ws.widgets.filter((w) => !w.hidden).length

  return (
    <Shell>
      <header data-tauri-drag-region className={`flex h-10 shrink-0 items-center gap-1 pl-3 ${isDesktop ? 'pr-[8.25rem]' : 'pr-2'}`}>
        <span className="mr-2 text-[0.93rem] font-semibold tracking-tight">Vertig<span className="text-accent">OS</span></span>
        <button
          onClick={() => setPalette(true)}
          className="no-drag flex h-7 min-w-0 max-w-64 flex-1 items-center gap-2 rounded-md border border-line bg-s1 px-2 text-sm text-faint transition-colors hover:border-line-strong hover:text-muted"
        >
          <CmdIcon size={13} /> <span className="flex-1 truncate text-left">Comandos</span> <Kbd>Ctrl K</Kbd>
        </button>
        <div data-tauri-drag-region className="flex-1 self-stretch" />
        <div className="no-drag flex items-center gap-0.5">
          <IconButton label="Adicionar widget (Ctrl+Shift+A)" onClick={() => setAdding(true)}><Plus size={17} /></IconButton>
          <LayoutLock />
          <IconButton label="Loja de módulos" onClick={() => setStoreOpen(true)}><Store size={16} /></IconButton>
          <IconButton label="Layouts" onClick={() => setSystem('layouts')}><Layers size={16} /></IconButton>
          <IconButton label="Sistema (Ctrl+,)" onClick={() => setSystem('general')}><Settings size={16} /></IconButton>
        </div>
      </header>

      <nav
        role="tablist"
        aria-label="Workspaces"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          const i = state.workspaces.findIndex((w) => w.id === ws.id) + (e.key === 'ArrowRight' ? 1 : -1)
          const n = state.workspaces.length
          dispatch({ type: 'workspace/activate', id: state.workspaces[(i + n) % n].id })
          requestAnimationFrame(() => document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus())
        }}
        className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line px-2">
        {state.workspaces.map((w, i) => {
          const I = ICONS[w.icon] ?? LayoutGrid
          const active = w.id === ws.id
          return (
            <button
              key={w.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              title={i < 9 ? `${w.name} (Ctrl+${i + 1})` : w.name}
              onClick={() => dispatch({ type: 'workspace/activate', id: w.id })}
              className={`-mb-px flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-[0.93rem] transition-colors ${active ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
            >
              <I size={15} /> {w.name}
            </button>
          )
        })}
        <IconButton size="sm" label="Novo workspace" onClick={() => setSystem('workspaces')} className="ml-1"><Plus size={14} /></IconButton>
      </nav>

      {loadInfo?.problem && banner && (
        <div role="alert" className="flex items-start gap-3 border-b border-line bg-warn-bg px-4 py-2 text-sm">
          <div className="flex-1">
            <p className="font-medium text-warn">{loadInfo.source === 'backup' ? 'Recuperamos seus dados do backup.' : 'Não foi possível ler os dados salvos.'}</p>
            <p className="text-muted">
              {loadInfo.source === 'backup'
                ? 'O banco de dados estava danificado. Seus dados voltaram ao backup diário mais recente; o que foi alterado depois dele pode ter se perdido. O arquivo danificado foi guardado para diagnóstico.'
                : 'O VertigOS começou com a configuração padrão. O arquivo danificado foi guardado na pasta de dados.'}
            </p>
          </div>
          <IconButton size="sm" label="Dispensar aviso" onClick={() => setBanner(false)}><X size={14} /></IconButton>
        </div>
      )}

      {state.newsSeen < NEWS_LEVEL && (
        <div role="status" className="flex items-center gap-3 border-b border-line bg-s1 px-4 py-2 text-sm">
          <p className="flex-1 text-muted">
            <span className="font-medium text-fg">Novidades:</span> Loja de módulos (instale ou remova widgets e funções); modo ajustes para arrastar e redimensionar (Ctrl+Shift+L); temas Escuro, OLED e Claro; Música (Spotify e playlists do YouTube tocando enquanto você trabalha); Ditado com o Handy no computador inteiro
            {state.newsSeen < 6 && "; WhatsApp e Telegram dentro do app; Ctrl+K cria widgets, workspaces, tarefas e notas direto do que você digita; Revisão do dia; Agenda com o Google Agenda; Clima; Monitor do sistema; tarefas que se repetem; Pomodoro ligado à tarefa (pausa a mídia e soma o tempo); calculadora e conversor no Ctrl+K"}
            {state.newsSeen < 5 && "; Automações com atalho global e iniciar com o Windows"}
            {state.newsSeen < 4 && "; Media Center: YouTube, Twitch, podcasts, lives e arquivos locais"}
            {state.newsSeen < 3 && "; Creative Hub, seu swipe file"}
            {state.newsSeen < 2 && "; Captura rápida (Ctrl+Shift+Espaço), Caixa de entrada, Tarefas, Projetos, Notas e Acesso rápido"}.
            {" "}Seu layout foi mantido; adicione o que quiser.
          </p>
          <Button variant="primary" className="h-7 shrink-0 px-2 text-xs" onClick={() => openNew('review', 'home')}>Abrir Revisão do dia</Button>
          <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => openNew('agenda', 'home')}>Agenda</Button>
          {state.newsSeen < 5 && <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => openNew('routines', 'work')}>Automações</Button>}
          {state.newsSeen < 4 && <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => openNew('media', 'media')}>Media Center</Button>}
          {state.newsSeen < 3 && <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => openNew('creativehub', 'creative')}>Creative Hub</Button>}
          <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => { dispatch({ type: "news/seen" }); setAdding(true) }}>Outros widgets</Button>
          <IconButton size="sm" label="Dispensar aviso" onClick={() => dispatch({ type: "news/seen" })}><X size={14} /></IconButton>
        </div>
      )}

      <WorkspaceView key={ws.id} ws={ws} onAddWidget={() => setAdding(true)} />
      <MessengerHost />
      <MusicHost />

      <footer className="flex h-7 shrink-0 items-center gap-3 border-t border-line px-3 text-xs text-faint">
        <SaveIndicator />
        <UnreadChips onOpen={(s) => show(s)} />
        <BackgroundTimers />
        <span className="truncate">{ws.name}{layout ? ` · ${layout.name}` : ''} · {visibleCount} {visibleCount === 1 ? 'widget' : 'widgets'}</span>
      </footer>

      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} search={search} create={create} />
      <AddWidgetDialog open={adding} onClose={() => setAdding(false)} />
      <ModuleStore />
      <SystemDrawer tab={system} onTab={setSystem} onClose={() => setSystem(null)} />
    </Shell>
  )
}

/** Timers running (or just finished) in other workspaces: a quiet status-bar chip instead of a notification. Click to jump there. */
function BackgroundTimers() {
  const { state, dispatch } = useStore()
  const timers = state.workspaces
    .filter((ws) => ws.id !== state.activeWorkspaceId)
    .flatMap((ws) => ws.widgets.filter((w) => w.type === 'timer' && !w.hidden).map((w) => ({ ws, w, s: w.settings as T.TimerSettings })))
    .filter(({ s }) => T.running(s) || s.done)
  const now = useNow(timers.some(({ s }) => T.running(s)) ? 1000 : 0)
  return timers.map(({ ws, w, s }) => {
    const done = s.done || (s.mode !== 'stopwatch' && T.remaining(s, now) === 0)
    const text = s.mode === 'stopwatch' ? T.format(Math.floor(T.elapsedMs(s, now) / 1000)) : done ? 'Concluído' : T.format(T.remaining(s, now))
    return (
      <button
        key={w.id}
        onClick={() => dispatch({ type: 'workspace/activate', id: ws.id })}
        title={`${w.title ?? 'Timer'} em ${ws.name}. Clique para abrir.`}
        className={`flex shrink-0 items-center gap-1 rounded px-1 tabular-nums hover:bg-s3 ${done ? 'text-accent' : 'text-muted'}`}
      >
        <TimerIcon size={12} /> {text} · {ws.name}
      </button>
    )
  })
}

function SaveIndicator() {
  const { status, saveError } = useStore()
  const look = {
    loading: ['bg-faint', 'Carregando'],
    saving: ['bg-warn', 'Salvando…'],
    saved: ['bg-ok', 'Salvo'],
    error: ['bg-danger', 'Não salvo: tentando de novo'],
  }[status]
  return (
    <span role="status" title={saveError} className={`flex items-center gap-1.5 ${status === 'error' ? 'text-danger' : ''}`}>
      <span className={`size-1.5 rounded-full ${look[0]}`} /> {look[1]}
    </span>
  )
}

/** Minimize, maximize and close: the window has no Windows frame. */
function WindowControls() {
  const btn = 'flex h-10 w-11 items-center justify-center text-muted transition-colors hover:bg-s2 hover:text-fg focus-visible:outline-none focus-visible:bg-s2'
  return (
    <div className="fixed right-0 top-0 z-40 flex">
      <button aria-label="Minimizar" title="Minimizar" className={btn} onClick={() => api.window.minimize()}><Minus size={15} /></button>
      <button aria-label="Maximizar ou restaurar" title="Maximizar" className={btn} onClick={() => api.window.toggleMaximize()}><Square size={12} /></button>
      <button aria-label="Fechar" title="Fechar" className={`${btn} hover:bg-danger! hover:text-white!`} onClick={() => api.window.close()}><X size={16} /></button>
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  const { state, toasts, dismiss } = useStore()
  return (
    <div className="flex h-full flex-col">
      {isDesktop && !state.onboarded && <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-10" />}
      {isDesktop && <WindowControls />}
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-10 right-3 z-50 flex max-w-sm flex-col items-end gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="anim-in pointer-events-auto flex max-w-full items-center gap-3 rounded-lg border border-line-strong bg-s3 py-2 pl-3 pr-2 text-sm shadow-xl shadow-black/40">
            <span className="min-w-0">{t.message}</span>
            {t.undo && (
              <button onClick={() => { t.undo!(); dismiss(t.id) }} className="shrink-0 rounded-md px-2 py-0.5 font-medium text-accent hover:bg-s2">
                Desfazer
              </button>
            )}
            <IconButton size="sm" label="Fechar" onClick={() => dismiss(t.id)}><X size={13} /></IconButton>
          </div>
        ))}
      </div>
    </div>
  )
}

const FOUND: Record<Entity, { group: string; Icon: LucideIcon; widget: 'inbox' | 'notes' | 'tasks' | 'projects' | 'quickaccess' | 'creativehub' | 'media' | 'routines' }> = {
  tasks: { group: 'Tarefas', Icon: CheckSquare, widget: 'tasks' },
  notes: { group: 'Notas', Icon: FileText, widget: 'notes' },
  projects: { group: 'Projetos', Icon: FolderKanban, widget: 'projects' },
  inbox: { group: 'Caixa de entrada', Icon: Inbox, widget: 'inbox' },
  shortcuts: { group: 'Acesso rápido', Icon: Rocket, widget: 'quickaccess' },
  swipes: { group: 'Creative Hub', Icon: Lightbulb, widget: 'creativehub' },
  media: { group: 'Media Center', Icon: Play, widget: 'media' },
  routines: { group: 'Automações', Icon: Workflow, widget: 'routines' },
}

/** The palette's calculator: math, units and currency. Enter copies the result. */
async function calculate(q: string): Promise<Command[]> {
  const c = parse(q)
  if (!c) return []
  const icon = <Calculator size={15} />
  const copy = (text: string) => () => { api.copyText(text).catch(() => {}) }
  if (c.kind === 'number') {
    const text = formatNumber(c.value) + (c.unit ? ` ${c.unit}` : '')
    return [{ id: 'calc', group: 'Calculadora', label: `= ${text}`, hint: 'Enter copia', icon, run: copy(text) }]
  }
  try {
    const { rate, date } = await api.info.rate(c.from, c.to)
    const text = `${(c.amount * rate).toLocaleString('pt-BR', { style: 'currency', currency: c.to })}`
    return [{ id: 'calc', group: 'Câmbio', label: `= ${text}`, hint: date ? `cotação de ${date.split('-').reverse().join('/')}` : '', icon, run: copy(text) }]
  } catch (e) {
    return [{ id: 'calc', group: 'Câmbio', label: `Sem cotação: ${errMsg(e)}`, icon, run: () => {} }]
  }
}

/** Unread WhatsApp/Telegram messages, visible from any workspace. Click to go there. */
function UnreadChips({ onOpen }: { onOpen: (s: Service) => void }) {
  const unread = useUnread()
  return <>{[...unread].filter(([, n]) => n > 0).map(([s, n]) => (
    <button key={s} onClick={() => onOpen(s)} className="rounded bg-accent/15 px-1.5 text-accent hover:bg-accent/25">{SERVICES[s].name} {n}</button>
  ))}</>
}

/** Locked by default; open to drag and resize widgets. */
function LayoutLock() {
  const editing = useEditing()
  return (
    <IconButton label={editing ? 'Concluir ajustes e bloquear o layout (Ctrl+Shift+L)' : 'Ajustar layout: mover e redimensionar (Ctrl+Shift+L)'} aria-pressed={editing} onClick={toggleEditing}>
      {editing ? <LockOpen size={16} className="text-accent" /> : <Lock size={16} />}
    </IconButton>
  )
}
