// Pure state model: no React, no I/O. Everything the UI changes goes through `reduce`.

export const STATE_VERSION = 1

/** Size hint in a widget manifest; on screen a widget has a cell on the grid (see `gridSize`). */
export type WidgetSize = 'sm' | 'md' | 'lg' | 'xl' | 'fill'
/** A widget manifest id (src/widgets/<id>/manifest.ts). Unknown types are kept, never silently deleted. */
export type WidgetType = string

export type WidgetInstance = {
  id: string
  type: WidgetType
  title?: string
  /** Cell on the grid (COLS columns): top-left corner and size, in columns and rows. */
  x: number
  y: number
  w: number
  h: number
  collapsed: boolean
  hidden: boolean
  settings: Record<string, unknown>
}

export type Workspace = {
  id: string
  name: string
  icon: string
  builtin: boolean
  widgets: WidgetInstance[]
  /** Saved layout last applied here, for display only. */
  layoutId?: string
}

export type Layout = {
  id: string
  name: string
  widgets: WidgetInstance[]
  createdAt: number
  updatedAt: number
}

export type Theme = 'dark' | 'oled' | 'light'
export const THEMES: { id: Theme; label: string }[] = [{ id: 'dark', label: 'Escuro' }, { id: 'oled', label: 'OLED (preto puro)' }, { id: 'light', label: 'Claro' }]

export type Prefs = {
  accent: string
  scale: number
  reduceMotion: boolean
  /** The grid's rows stretch to fill the screen height instead of growing the page (no scrolling). */
  fit: boolean
  theme: Theme
  /** Modules (widget types) the user removed: not loaded, not offered, their widgets kept hidden until reinstalled. */
  removed: string[]
}

export type AppState = {
  version: number
  onboarded: boolean
  activeWorkspaceId: string
  workspaces: Workspace[]
  layouts: Layout[]
  prefs: Prefs
}

export const ACCENTS = ['#7c8cff', '#4fb4ff', '#3ecf8e', '#f5a524', '#f2545b', '#c084fc']

let counter = 0
export const uid = (p = 'w') => `${p}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Grid columns: a widget is a quarter, half, three quarters or the full width. */
export const COLS = 4
/** Rows a manifest size hint stands for. */
export const ROWS: Record<WidgetSize, number> = { sm: 3, md: 5, lg: 8, xl: 12, fill: 16 }
export const gridSize = (size: WidgetSize = 'md', span: 1 | 2 = 1) => ({ w: span === 2 ? COLS : COLS / 2, h: ROWS[size] })

export type Cell = { x: number; y: number; w: number; h: number }
const hits = (a: Cell, b: Cell) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** First free cell for a w×h widget, top to bottom and left to right, the way phones place a new widget. */
export function freeSpot(others: Cell[], w: number, h: number): { x: number; y: number } {
  for (let y = 0; ; y++) for (let x = 0; x <= COLS - w; x++) if (!others.some((o) => hits({ x, y, w, h }, o))) return { x, y }
}
/** Places widgets in list order, each in the first free cell (presets and saves from before 0.6). */
export function arrange(list: WidgetInstance[]): WidgetInstance[] {
  const out: WidgetInstance[] = []
  for (const w of list) out.push({ ...w, ...freeSpot(out.filter((o) => !o.hidden), w.w, w.h) })
  return out
}

/** A new widget; `widget/add` puts it in the first free cell. */
export function widget(type: WidgetType, over: Partial<WidgetInstance> & { size?: WidgetSize; span?: 1 | 2 } = {}): WidgetInstance {
  const { size, span, ...rest } = over
  return { id: uid(), type, x: 0, y: 0, ...gridSize(size, span), collapsed: false, hidden: false, settings: {}, ...rest }
}

const builtin = (id: string, name: string, icon: string, widgets: WidgetInstance[]): Workspace =>
  ({ id, name, icon, builtin: true, widgets: arrange(widgets) })

/** Ready-made tabs: each one useful on its own (P-04). Widgets are fresh copies every time. */
export type TabTemplate = { id: string; name: string; icon: string; description: string; keywords: string; widgets: () => WidgetInstance[] }
export const TEMPLATES: TabTemplate[] = [
  { id: 'home', name: 'Início', icon: 'home', description: 'O dia de relance: revisão, captura, tarefas de hoje, agenda e clima.', keywords: 'inicio home dia hoje painel geral',
    widgets: () => [widget('review', { size: 'md', span: 2 }), widget('capture', { size: 'sm', span: 2 }), widget('tasks', { size: 'lg', span: 1, title: 'Hoje', settings: { filter: 'today' } }), widget('agenda', { size: 'lg', span: 1 }), widget('weather', { size: 'md', span: 1 })] },
  { id: 'work', name: 'Trabalho', icon: 'briefcase', description: 'Tarefas, projetos, foco, agenda e notas.', keywords: 'trabalho work tarefas projetos escritorio foco',
    widgets: () => [widget('tasks', { size: 'fill', span: 1 }), widget('projects', { size: 'lg', span: 1 }), widget('timer', { size: 'md', span: 1 }), widget('agenda', { size: 'md', span: 1 }), widget('notes', { size: 'lg', span: 1 })] },
  { id: 'creative', name: 'Criação', icon: 'sparkles', description: 'Captura de ideias, Creative Hub, quadro branco e feeds de referência.', keywords: 'criacao criativo ideias design conteudo',
    widgets: () => [widget('capture', { size: 'sm', span: 2 }), widget('creativehub', { size: 'xl', span: 2 }), widget('whiteboard', { size: 'xl', span: 2 }), widget('feeds', { size: 'lg', span: 1 })] },
  { id: 'recording', name: 'Gravação', icon: 'video', description: 'Teleprompter, Controle do OBS com medidor e marcações, câmera para enquadrar e timer.', keywords: 'gravacao gravar video youtube obs roteiro teleprompter',
    widgets: () => [widget('teleprompter', { size: 'xl', span: 2 }), widget('obs', { size: 'lg', span: 1 }), widget('camera', { size: 'lg', span: 1 }), widget('timer', { size: 'md', span: 1 })] },
  { id: 'live', name: 'Live', icon: 'radio', description: 'Câmera, chat da live, Controle do OBS e monitor de sites.', keywords: 'live stream transmissao twitch kick ao vivo',
    widgets: () => [widget('camera', { size: 'lg', span: 1 }), widget('livechat', { size: 'xl', span: 1 }), widget('obs', { size: 'lg', span: 1 }), widget('sites', { size: 'md', span: 1 })] },
  { id: 'research', name: 'Pesquisa', icon: 'search', description: 'Feeds, cofre do Obsidian, notas e atalhos.', keywords: 'pesquisa estudo leitura research referencias',
    widgets: () => [widget('feeds', { size: 'lg', span: 1 }), widget('obsidian', { size: 'lg', span: 1 }), widget('notes', { size: 'fill', span: 1 }), widget('quickaccess', { size: 'md', span: 1 })] },
  { id: 'media', name: 'Mídia', icon: 'play', description: 'Media Center e música.', keywords: 'midia media musica video filmes',
    widgets: () => [widget('media', { size: 'fill', span: 2 }), widget('music', { size: 'md', span: 2 })] },
  { id: 'house', name: 'Casa e sistema', icon: 'cpu', description: 'Casa inteligente, temperatura e uso, sistema e monitor de sites.', keywords: 'casa sistema pc hardware home assistant servidores',
    widgets: () => [widget('home', { size: 'lg', span: 1 }), widget('sensors', { size: 'md', span: 1 }), widget('system', { size: 'md', span: 1 }), widget('sites', { size: 'md', span: 1 })] },
]
export const template = (id: string) => TEMPLATES.find((t) => t.id === id)
/** The template a tab's name suggests ("Gravação de vídeos" → Gravação), accents and case ignored. */
export function templateFor(name: string): TabTemplate | undefined {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const words = n.split(/[^a-z0-9]+/).filter((w) => w.length > 2)
  return TEMPLATES.find((t) => words.some((w) => t.keywords.split(' ').some((k) => k.startsWith(w) || w.startsWith(k))))
}
const fromTemplate = (id: string): Workspace => { const t = template(id)!; return builtin(t.id, t.name, t.icon, t.widgets()) }

export function defaultState(): AppState {
  return {
    version: STATE_VERSION,
    onboarded: false,
    activeWorkspaceId: 'home',
    // New installs (0.8.0+). Existing users keep their tabs.
    workspaces: ['home', 'work', 'creative', 'recording', 'media'].map(fromTemplate),
    layouts: [],
    prefs: { accent: ACCENTS[0], scale: 1, reduceMotion: false, fit: true, theme: 'dark', removed: ['whatsapp', 'telegram', 'dictation'] },
  }
}

const SIZES: WidgetSize[] = ['sm', 'md', 'lg', 'xl', 'fill']
/** Same rule as a widget manifest id. */
export const WIDGET_ID = /^[a-z][a-z0-9]{1,29}$/
// Run state from before 0.5, renamed once to the "_" convention (runtime keys never travel with copies).
const OLD_RUN_KEYS: Record<string, string[]> = { timer: ['endAt', 'left', 'swStart', 'swAcc', 'done'], music: ['yt'] }
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d)
const int = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined)

/** A widget, and whether its saved cell was usable (saves before 0.6 had a size and a width instead). */
function normalizeWidget(raw: unknown): { w: WidgetInstance; placed: boolean } | null {
  if (!obj(raw) || typeof raw.type !== 'string') return null
  const settings = obj(raw.settings) ? { ...raw.settings } : {}
  for (const k of OLD_RUN_KEYS[raw.type] ?? []) {
    if (k in settings) { if (!(`_${k}` in settings)) settings[`_${k}`] = settings[k]; delete settings[k] }
  }
  const w = int(raw.w, 1, COLS)
  const h = int(raw.h, 1, 60)
  const x = w === undefined ? undefined : int(raw.x, 0, COLS - w)
  const y = int(raw.y, 0, 10_000)
  const placed = w !== undefined && h !== undefined && x !== undefined && y !== undefined
  const old = gridSize(SIZES.includes(raw.size as WidgetSize) ? (raw.size as WidgetSize) : 'md', raw.span === 2 ? 2 : 1)
  return {
    placed,
    w: {
      id: str(raw.id, uid()),
      type: raw.type,
      title: typeof raw.title === 'string' && raw.title ? raw.title : undefined,
      ...(placed ? { x, y, w, h } : { x: 0, y: 0, ...old }),
      collapsed: raw.collapsed === true,
      hidden: raw.hidden === true,
      settings,
    },
  }
}

function widgets(v: unknown): WidgetInstance[] {
  const list = Array.isArray(v) ? v.map(normalizeWidget).filter((x) => !!x) : []
  // A save from before 0.6 (nothing on the grid) is laid out in its saved order; otherwise only the
  // widgets with a broken cell move, to the first free spot around the others.
  if (!list.some((x) => x.placed)) return arrange(list.map((x) => x.w))
  const taken = list.filter((x) => x.placed && !x.w.hidden).map((x) => x.w)
  return list.map((x) => {
    if (x.placed) return x.w
    const w = { ...x.w, ...freeSpot(taken, x.w.w, x.w.h) }
    if (!w.hidden) taken.push(w)
    return w
  })
}

/** Turns whatever was on disk into a valid state, keeping every recoverable piece. */
export function normalizeState(raw: unknown): AppState {
  const d = defaultState()
  if (!obj(raw)) return d
  const ws = Array.isArray(raw.workspaces)
    ? raw.workspaces.filter(obj).map((w): Workspace => ({
        id: str(w.id, uid('ws')),
        name: str(w.name, 'Workspace'),
        icon: str(w.icon, 'layout'),
        builtin: w.builtin === true,
        widgets: widgets(w.widgets),
        layoutId: typeof w.layoutId === 'string' ? w.layoutId : undefined,
      }))
    : []
  const workspaces = ws.length ? ws : d.workspaces
  const p = obj(raw.prefs) ? raw.prefs : {}
  const scale = typeof p.scale === 'number' ? Math.min(1.5, Math.max(0.8, p.scale)) : 1
  return {
    version: STATE_VERSION,
    onboarded: raw.onboarded === true,
    activeWorkspaceId: workspaces.some((w) => w.id === raw.activeWorkspaceId) ? (raw.activeWorkspaceId as string) : workspaces[0].id,
    workspaces,
    layouts: Array.isArray(raw.layouts)
      ? raw.layouts.filter(obj).map((l) => ({
          id: str(l.id, uid('lay')),
          name: str(l.name, 'Layout'),
          widgets: widgets(l.widgets),
          createdAt: typeof l.createdAt === 'number' ? l.createdAt : Date.now(),
          updatedAt: typeof l.updatedAt === 'number' ? l.updatedAt : Date.now(),
        }))
      : [],
    prefs: {
      accent: typeof p.accent === 'string' && /^#[0-9a-f]{6}$/i.test(p.accent) ? p.accent : d.prefs.accent,
      scale,
      reduceMotion: p.reduceMotion === true,
      fit: p.fit !== false,
      theme: p.theme === 'oled' || p.theme === 'light' ? p.theme : 'dark',
      // Older saves have no list: keep everything they had installed.
      removed: Array.isArray(p.removed) ? [...new Set(p.removed.filter((t): t is string => typeof t === 'string' && WIDGET_ID.test(t)))] : [],
    },
  }
}

/**
 * Deep copy with a fresh id and no runtime state (settings keys starting with "_", like a running timer),
 * so copies never share widgets or keep counting twice.
 */
/** A template brings its widgets back from the removed list (they would stay hidden otherwise). */
const withInstalled = (s: AppState, widgets: WidgetInstance[]): AppState =>
  ({ ...s, prefs: { ...s.prefs, removed: s.prefs.removed.filter((r) => !widgets.some((w) => w.type === r)) } })

export function cloneWidget(w: WidgetInstance): WidgetInstance {
  const copy = { ...structuredClone(w), id: uid() }
  for (const k of Object.keys(copy.settings)) if (k.startsWith('_')) delete copy.settings[k]
  return copy
}
const cloneWidgets = (list: WidgetInstance[]) => list.map(cloneWidget)

export type Action =
  | { type: 'workspace/activate'; id: string }
  | { type: 'workspace/create'; name: string; id?: string; template?: string }
  /** Fills a tab with a template's widgets (replacing what it has). */
  | { type: 'workspace/template'; id: string; template: string }
  | { type: 'workspace/rename'; id: string; name: string }
  | { type: 'workspace/icon'; id: string; icon: string }
  | { type: 'workspace/delete'; id: string }
  | { type: 'workspace/move'; id: string; to: number }
  | { type: 'workspace/duplicate'; id: string; newId?: string }
  | { type: 'widget/add'; widget: WidgetInstance; workspaceId?: string }
  | { type: 'widget/update'; id: string; patch: Partial<Omit<WidgetInstance, 'id' | 'settings'>> }
  | { type: 'widget/settings'; id: string; patch: Record<string, unknown> }
  | { type: 'widget/remove'; id: string }
  | { type: 'widget/duplicate'; id: string }
  /** Cells the grid ended with after a drag, resize or keyboard move (the widgets it shows). */
  | { type: 'widget/layout'; items: (Cell & { id: string })[] }
  | { type: 'layout/save'; name: string; id?: string }
  | { type: 'layout/overwrite'; id: string }
  | { type: 'layout/rename'; id: string; name: string }
  | { type: 'layout/delete'; id: string }
  | { type: 'layout/apply'; id: string }
  | { type: 'prefs/set'; patch: Partial<Prefs> }
  | { type: 'onboarding/done' }
  | { type: 'state/replace'; state: AppState }
  /** Takes back what one action changed (`before` → `after`), keeping every change made since. */
  | { type: 'undo'; before: AppState; after: AppState }

export const activeWorkspace = (s: AppState) => s.workspaces.find((w) => w.id === s.activeWorkspaceId) ?? s.workspaces[0]

function mapActive(s: AppState, fn: (ws: Workspace) => Workspace, id = s.activeWorkspaceId): AppState {
  return { ...s, workspaces: s.workspaces.map((w) => (w.id === id ? fn(w) : w)) }
}

/** Finds the workspace holding a widget, wherever it is. */
function mapWidgetOwner(s: AppState, widgetId: string, fn: (list: WidgetInstance[]) => WidgetInstance[]): AppState {
  return { ...s, workspaces: s.workspaces.map((w) => (w.widgets.some((x) => x.id === widgetId) ? { ...w, widgets: fn(w.widgets) } : w)) }
}

/** Undo for one workspace: whatever still is exactly what the action left goes back; anything touched since stays. */
function undoWorkspace(cur: Workspace, before: Workspace, after: Workspace): Workspace {
  if (cur === after) return before
  const aw = new Map(after.widgets.map((w) => [w.id, w]))
  const bw = new Map(before.widgets.map((w) => [w.id, w]))
  const widgets = cur.widgets.flatMap((w) => (aw.get(w.id) !== w ? [w] : bw.has(w.id) ? [bw.get(w.id)!] : []))
  // Widgets the action removed come back where they were.
  before.widgets.forEach((w, i) => { if (!aw.has(w.id) && !widgets.some((x) => x.id === w.id)) widgets.splice(Math.min(i, widgets.length), 0, w) })
  const field = <K extends 'name' | 'icon' | 'layoutId'>(k: K) => (cur[k] === after[k] ? before[k] : cur[k])
  return { ...cur, name: field('name'), icon: field('icon'), layoutId: field('layoutId'), widgets }
}

function undo(s: AppState, before: AppState, after: AppState): AppState {
  const aws = new Map(after.workspaces.map((w) => [w.id, w]))
  const bws = new Map(before.workspaces.map((w) => [w.id, w]))
  const workspaces = s.workspaces.flatMap((w) => {
    const a = aws.get(w.id)
    const b = bws.get(w.id)
    if (!a) return [w] // created after the action
    if (!b) return w === a ? [] : [w] // created by the action: gone unless used since
    return [undoWorkspace(w, b, a)]
  })
  // Workspaces the action deleted come back in their old position.
  before.workspaces.forEach((w, i) => { if (!aws.has(w.id) && !workspaces.some((x) => x.id === w.id)) workspaces.splice(Math.min(i, workspaces.length), 0, w) })
  const prefs = { ...s.prefs }
  for (const k of Object.keys(prefs) as (keyof Prefs)[]) if (s.prefs[k] === after.prefs[k]) (prefs as Record<string, unknown>)[k] = before.prefs[k]
  const active = s.activeWorkspaceId === after.activeWorkspaceId ? before.activeWorkspaceId : s.activeWorkspaceId
  return {
    ...s,
    workspaces,
    layouts: s.layouts === after.layouts ? before.layouts : s.layouts,
    prefs,
    activeWorkspaceId: workspaces.some((w) => w.id === active) ? active : workspaces[0].id,
  }
}

/** Text of every "Bloco temporário" (removed in 0.5), in workspaces and saved layouts, to turn into notes before the widget goes. */
export function takeScratchpads(s: AppState): { texts: { widgetId: string; title?: string; text: string }[] } {
  const all = [...s.workspaces.flatMap((w) => w.widgets), ...s.layouts.flatMap((l) => l.widgets)].filter((w) => w.type === 'scratchpad')
  const seen = new Set<string>()
  return {
    texts: all.map((w) => {
      const text = typeof w.settings.text === 'string' ? w.settings.text : ''
      // A layout keeps a copy of the text: the same text twice becomes one note.
      const dup = !!text.trim() && seen.has(text)
      seen.add(text)
      return { widgetId: w.id, title: w.title, text: dup ? '' : text }
    }),
  }
}

const shown = (list: WidgetInstance[]) => list.filter((o) => !o.hidden)

export function reduce(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'workspace/activate':
      return s.workspaces.some((w) => w.id === a.id) ? { ...s, activeWorkspaceId: a.id } : s
    case 'workspace/create': {
      const id = a.id ?? uid('ws')
      const t = a.template ? template(a.template) : undefined
      const name = a.name.trim() || t?.name || 'Nova aba'
      const widgets = t ? arrange(t.widgets()) : []
      return withInstalled({ ...s, activeWorkspaceId: id, workspaces: [...s.workspaces, { id, name, icon: t?.icon ?? 'layout', builtin: false, widgets }] }, widgets)
    }
    case 'workspace/template': {
      const t = template(a.template)
      if (!t || !s.workspaces.some((w) => w.id === a.id)) return s
      const ws = s.workspaces.find((w) => w.id === a.id)!
      const fresh = t.widgets()
      const widgets = arrange([...fresh, ...ws.widgets.map((w) => ({ ...w, y: 10_000 + w.y }))])
      return withInstalled({ ...s, workspaces: s.workspaces.map((w) => (w.id === a.id ? { ...w, widgets, layoutId: undefined, icon: w.icon === 'layout' ? t.icon : w.icon } : w)) }, fresh)
    }
    case 'workspace/rename':
      return a.name.trim() ? { ...s, workspaces: s.workspaces.map((w) => (w.id === a.id ? { ...w, name: a.name.trim() } : w)) } : s
    case 'workspace/icon':
      return { ...s, workspaces: s.workspaces.map((w) => (w.id === a.id ? { ...w, icon: a.icon } : w)) }
    case 'workspace/delete': {
      const target = s.workspaces.find((w) => w.id === a.id)
      if (!target || s.workspaces.length === 1) return s // any tab can go, but one always stays
      const workspaces = s.workspaces.filter((w) => w.id !== a.id)
      return { ...s, workspaces, activeWorkspaceId: s.activeWorkspaceId === a.id ? workspaces[0].id : s.activeWorkspaceId }
    }
    case 'workspace/move': {
      const from = s.workspaces.findIndex((w) => w.id === a.id)
      if (from < 0) return s
      const to = Math.max(0, Math.min(s.workspaces.length - 1, a.to))
      if (to === from) return s
      const workspaces = [...s.workspaces]
      workspaces.splice(to, 0, ...workspaces.splice(from, 1))
      return { ...s, workspaces }
    }
    case 'workspace/duplicate': {
      const i = s.workspaces.findIndex((w) => w.id === a.id)
      if (i < 0) return s
      const src = s.workspaces[i]
      const id = a.newId ?? uid('ws')
      const copy = { ...src, id, name: `${src.name} (cópia)`, builtin: false, layoutId: undefined, widgets: cloneWidgets(src.widgets) }
      return { ...s, activeWorkspaceId: id, workspaces: [...s.workspaces.slice(0, i + 1), copy, ...s.workspaces.slice(i + 1)] }
    }
    case 'widget/add':
      return mapActive(s, (w) => ({ ...w, widgets: [...w.widgets, { ...a.widget, ...freeSpot(shown(w.widgets), a.widget.w, a.widget.h) }] }), a.workspaceId)
    case 'widget/update':
      return mapWidgetOwner(s, a.id, (list) => list.map((w) => {
        if (w.id !== a.id) return w
        // Shown again: back in a free cell, not on top of what took its place meanwhile.
        const back = a.patch.hidden === false && w.hidden ? freeSpot(shown(list), w.w, w.h) : {}
        return { ...w, ...a.patch, ...back }
      }))
    case 'widget/settings':
      return mapWidgetOwner(s, a.id, (list) => list.map((w) => (w.id === a.id ? { ...w, settings: { ...w.settings, ...a.patch } } : w)))
    case 'widget/remove': {
      // Ids are unique: the widget is in one workspace or one saved layout.
      const layouts = s.layouts.some((l) => l.widgets.some((w) => w.id === a.id)) ? s.layouts.map((l) => (l.widgets.some((w) => w.id === a.id) ? { ...l, widgets: l.widgets.filter((w) => w.id !== a.id) } : l)) : s.layouts
      return { ...mapWidgetOwner(s, a.id, (list) => list.filter((w) => w.id !== a.id)), layouts }
    }
    case 'widget/duplicate':
      return mapWidgetOwner(s, a.id, (list) => {
        const i = list.findIndex((w) => w.id === a.id)
        const copy = { ...cloneWidget(list[i]), hidden: false }
        Object.assign(copy, freeSpot(shown(list), copy.w, copy.h))
        return [...list.slice(0, i + 1), copy, ...list.slice(i + 1)]
      })
    case 'widget/layout': {
      const cells = new Map(a.items.map((c) => [c.id, c]))
      // A collapsed widget shows one row; its own height is kept for when it opens again.
      const next = (w: WidgetInstance) => {
        const c = cells.get(w.id)
        return c ? { x: c.x, y: c.y, w: c.w, h: w.collapsed ? w.h : c.h } : null
      }
      const changed = (w: WidgetInstance) => { const c = next(w); return !!c && (c.x !== w.x || c.y !== w.y || c.w !== w.w || c.h !== w.h) }
      return {
        ...s,
        workspaces: s.workspaces.map((ws) => (ws.widgets.some(changed) ? { ...ws, widgets: ws.widgets.map((w) => (changed(w) ? { ...w, ...next(w) } : w)) } : ws)),
      }
    }
    case 'layout/save': {
      const now = Date.now()
      const ws = activeWorkspace(s)
      const layout: Layout = { id: a.id ?? uid('lay'), name: a.name.trim() || ws.name, widgets: cloneWidgets(ws.widgets), createdAt: now, updatedAt: now }
      return mapActive({ ...s, layouts: [...s.layouts, layout] }, (w) => ({ ...w, layoutId: layout.id }))
    }
    case 'layout/overwrite': {
      const ws = activeWorkspace(s)
      return { ...s, layouts: s.layouts.map((l) => (l.id === a.id ? { ...l, widgets: cloneWidgets(ws.widgets), updatedAt: Date.now() } : l)) }
    }
    case 'layout/rename':
      return a.name.trim() ? { ...s, layouts: s.layouts.map((l) => (l.id === a.id ? { ...l, name: a.name.trim() } : l)) } : s
    case 'layout/delete':
      return { ...s, layouts: s.layouts.filter((l) => l.id !== a.id), workspaces: s.workspaces.map((w) => (w.layoutId === a.id ? { ...w, layoutId: undefined } : w)) }
    case 'layout/apply': {
      const layout = s.layouts.find((l) => l.id === a.id)
      // Applying copies the layout in; later edits to the workspace never touch the saved layout.
      return layout ? mapActive(s, (w) => ({ ...w, widgets: cloneWidgets(layout.widgets), layoutId: layout.id })) : s
    }
    case 'prefs/set':
      return { ...s, prefs: { ...s.prefs, ...a.patch } }
    case 'onboarding/done':
      return { ...s, onboarded: true }
    case 'state/replace':
      return a.state
    case 'undo':
      return undo(s, a.before, a.after)
  }
}
