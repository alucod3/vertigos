// Pure state model: no React, no I/O. Everything the UI changes goes through `reduce`.

export const STATE_VERSION = 1

export type WidgetSize = 'sm' | 'md' | 'lg' | 'xl' | 'fill'
export type WidgetType = 'clock' | 'scratchpad' | 'timer' | 'capture' | 'inbox' | 'tasks' | 'projects' | 'notes' | 'quickaccess' | 'creativehub' | 'media' | 'routines' | 'review' | 'agenda' | 'weather' | 'system' | 'whatsapp' | 'telegram' | 'music'

export type WidgetInstance = {
  id: string
  type: WidgetType | string // unknown types are kept, never silently deleted
  title?: string
  size: WidgetSize
  span: 1 | 2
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
  /** Widgets share the screen height instead of growing the page (no scrolling). */
  fit: boolean
  theme: Theme
  /** Modules (widget types) the user removed: not loaded, not offered, their widgets kept hidden until reinstalled. */
  removed: string[]
}

export type AppState = {
  version: number
  onboarded: boolean
  /** Highest feature release the user was told about (see NEWS_LEVEL). */
  newsSeen: number
  activeWorkspaceId: string
  workspaces: Workspace[]
  layouts: Layout[]
  prefs: Prefs
}

/** Bump when a release adds widgets that existing layouts would not show. */
export const NEWS_LEVEL = 7

export const ACCENTS = ['#7c8cff', '#4fb4ff', '#3ecf8e', '#f5a524', '#f2545b', '#c084fc']

let counter = 0
export const uid = (p = 'w') => `${p}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

export function widget(type: WidgetType, over: Partial<WidgetInstance> = {}): WidgetInstance {
  return { id: uid(), type, size: 'md', span: 1, collapsed: false, hidden: false, settings: {}, ...over }
}

const builtin = (id: string, name: string, icon: string, widgets: WidgetInstance[]): Workspace =>
  ({ id, name, icon, builtin: true, widgets })

export function defaultState(): AppState {
  return {
    version: STATE_VERSION,
    onboarded: false,
    newsSeen: NEWS_LEVEL,
    activeWorkspaceId: 'home',
    workspaces: [
      builtin('home', 'Início', 'home', [
        widget('clock', { size: 'sm', span: 2 }),
        widget('capture', { size: 'sm', span: 2 }),
        widget('tasks', { size: 'lg', span: 1, title: 'Hoje', settings: { filter: 'today' } }),
        widget('quickaccess', { size: 'lg', span: 1 }),
      ]),
      builtin('work', 'Trabalho', 'briefcase', [
        widget('tasks', { size: 'fill', span: 1 }),
        widget('projects', { size: 'lg', span: 1 }),
        widget('timer', { size: 'md', span: 1 }),
      ]),
      builtin('creative', 'Criação', 'sparkles', [widget('capture', { size: 'sm', span: 2 }), widget('creativehub', { size: 'fill', span: 2 })]),
      builtin('research', 'Pesquisa', 'search', [widget('quickaccess', { size: 'md', span: 2 }), widget('notes', { size: 'fill', span: 2 })]),
      builtin('media', 'Mídia', 'play', [widget('media', { size: 'fill', span: 2 })]),
    ],
    layouts: [],
    prefs: { accent: ACCENTS[0], scale: 1, reduceMotion: false, fit: true, theme: 'dark', removed: ['whatsapp', 'telegram', 'music', 'dictation'] },
  }
}

const SIZES: WidgetSize[] = ['sm', 'md', 'lg', 'xl', 'fill']
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d)

function normalizeWidget(raw: unknown): WidgetInstance | null {
  if (!obj(raw) || typeof raw.type !== 'string') return null
  return {
    id: str(raw.id, uid()),
    type: raw.type,
    title: typeof raw.title === 'string' && raw.title ? raw.title : undefined,
    size: SIZES.includes(raw.size as WidgetSize) ? (raw.size as WidgetSize) : 'md',
    span: raw.span === 2 ? 2 : 1,
    collapsed: raw.collapsed === true,
    hidden: raw.hidden === true,
    settings: obj(raw.settings) ? raw.settings : {},
  }
}

const widgets = (v: unknown) => (Array.isArray(v) ? v.map(normalizeWidget).filter((w): w is WidgetInstance => !!w) : [])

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
    // Missing in data from before the notice existed: those users have news to see.
    newsSeen: typeof raw.newsSeen === 'number' ? raw.newsSeen : 0,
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
      removed: Array.isArray(p.removed) ? [...new Set(p.removed.filter((t): t is string => typeof t === 'string' && /^[a-z]{2,20}$/.test(t)))] : [],
    },
  }
}

// Live state (a running timer) belongs to one widget instance; copies get the setup, not the run.
const RUNTIME_KEYS = ['endAt', 'left', 'swStart', 'swAcc', 'done']

/** Deep copy with a fresh id and no runtime state, so copies never share widgets or keep counting twice. */
function cloneWidget(w: WidgetInstance): WidgetInstance {
  const copy = { ...structuredClone(w), id: uid() }
  for (const k of RUNTIME_KEYS) delete copy.settings[k]
  return copy
}
const cloneWidgets = (list: WidgetInstance[]) => list.map(cloneWidget)

export type Action =
  | { type: 'workspace/activate'; id: string }
  | { type: 'workspace/create'; name: string; id?: string }
  | { type: 'workspace/rename'; id: string; name: string }
  | { type: 'workspace/icon'; id: string; icon: string }
  | { type: 'workspace/delete'; id: string }
  | { type: 'widget/add'; widget: WidgetInstance; workspaceId?: string }
  | { type: 'widget/update'; id: string; patch: Partial<Omit<WidgetInstance, 'id' | 'settings'>> }
  | { type: 'widget/settings'; id: string; patch: Record<string, unknown> }
  | { type: 'widget/remove'; id: string }
  | { type: 'widget/duplicate'; id: string }
  | { type: 'widget/move'; id: string; to: number }
  | { type: 'layout/save'; name: string; id?: string }
  | { type: 'layout/overwrite'; id: string }
  | { type: 'layout/rename'; id: string; name: string }
  | { type: 'layout/delete'; id: string }
  | { type: 'layout/apply'; id: string }
  | { type: 'prefs/set'; patch: Partial<Prefs> }
  | { type: 'onboarding/done' }
  | { type: 'news/seen' }
  | { type: 'state/replace'; state: AppState }

export const activeWorkspace = (s: AppState) => s.workspaces.find((w) => w.id === s.activeWorkspaceId) ?? s.workspaces[0]

function mapActive(s: AppState, fn: (ws: Workspace) => Workspace, id = s.activeWorkspaceId): AppState {
  return { ...s, workspaces: s.workspaces.map((w) => (w.id === id ? fn(w) : w)) }
}

/** Finds the workspace holding a widget, wherever it is. */
function mapWidgetOwner(s: AppState, widgetId: string, fn: (list: WidgetInstance[]) => WidgetInstance[]): AppState {
  return { ...s, workspaces: s.workspaces.map((w) => (w.widgets.some((x) => x.id === widgetId) ? { ...w, widgets: fn(w.widgets) } : w)) }
}

export function reduce(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'workspace/activate':
      return s.workspaces.some((w) => w.id === a.id) ? { ...s, activeWorkspaceId: a.id } : s
    case 'workspace/create': {
      const id = a.id ?? uid('ws')
      const name = a.name.trim() || 'Novo workspace'
      return { ...s, activeWorkspaceId: id, workspaces: [...s.workspaces, { id, name, icon: 'layout', builtin: false, widgets: [] }] }
    }
    case 'workspace/rename':
      return a.name.trim() ? { ...s, workspaces: s.workspaces.map((w) => (w.id === a.id ? { ...w, name: a.name.trim() } : w)) } : s
    case 'workspace/icon':
      return { ...s, workspaces: s.workspaces.map((w) => (w.id === a.id ? { ...w, icon: a.icon } : w)) }
    case 'workspace/delete': {
      const target = s.workspaces.find((w) => w.id === a.id)
      if (!target || target.builtin) return s // built-in workspaces cannot be deleted
      const workspaces = s.workspaces.filter((w) => w.id !== a.id)
      return { ...s, workspaces, activeWorkspaceId: s.activeWorkspaceId === a.id ? workspaces[0].id : s.activeWorkspaceId }
    }
    case 'widget/add':
      return mapActive(s, (w) => ({ ...w, widgets: [...w.widgets, a.widget] }), a.workspaceId)
    case 'widget/update':
      return mapWidgetOwner(s, a.id, (list) => list.map((w) => (w.id === a.id ? { ...w, ...a.patch } : w)))
    case 'widget/settings':
      return mapWidgetOwner(s, a.id, (list) => list.map((w) => (w.id === a.id ? { ...w, settings: { ...w.settings, ...a.patch } } : w)))
    case 'widget/remove':
      return mapWidgetOwner(s, a.id, (list) => list.filter((w) => w.id !== a.id))
    case 'widget/duplicate':
      return mapWidgetOwner(s, a.id, (list) => {
        const i = list.findIndex((w) => w.id === a.id)
        const copy = { ...cloneWidget(list[i]), hidden: false }
        return [...list.slice(0, i + 1), copy, ...list.slice(i + 1)]
      })
    case 'widget/move':
      return mapWidgetOwner(s, a.id, (list) => {
        const from = list.findIndex((w) => w.id === a.id)
        const to = Math.max(0, Math.min(list.length - 1, a.to))
        if (from === to) return list
        const next = [...list]
        const [item] = next.splice(from, 1)
        next.splice(to, 0, item)
        return next
      })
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
      return { ...s, onboarded: true, newsSeen: NEWS_LEVEL }
    case 'news/seen':
      return { ...s, newsSeen: NEWS_LEVEL }
    case 'state/replace':
      return a.state
  }
}
