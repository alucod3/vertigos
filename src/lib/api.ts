import { tauriBridge } from './tauri-bridge.ts'
import { describe, ENTITY_NAMES, fold, isEntity, sanitize, searchText, type AnyEntity, type NoteVersion, type SearchHit } from './entities.ts'

export type DisplayInfo = {
  id: number
  label: string
  width: number
  height: number
  scale: number
  portrait: boolean
  primary: boolean
  current: boolean
}

export type LoadResult = { state: unknown; source: 'main' | 'backup' | 'fresh'; problem?: string; path?: string }
export type Diagnostics = {
  app: string; tauri: string; webview: string; sqlite: string; os: string; packaged: boolean
  uptimeMin: number; memoryMB: number; processes: number
  db: { counts: Record<string, number>; trash: number; integrity: string; schema: number; sizeBytes: number }
  backups: number; lastBackup: string | null; dataDir: string; log: string[]
}
export type CalendarInfo = { id: string; label: string; host: string }
export type CalEvent = { id: string; calendar: string; title: string; start: number; end: number; allDay: boolean; location?: string }
export type Weather = {
  current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; weather_code: number; wind_speed_10m: number; is_day: number }
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[] }
  hourly?: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; weather_code: number[] }
}
export type SystemStats = {
  cpu: number; cores: number; memTotal: number; memFree: number; uptime: number
  disks: { mount: string; total: number; free: number }[]
  net: { rx: number; tx: number } | null
}
export type RoutineRun = { id: string; name: string; workspaceId?: string; results: { id: string; label: string; ok: boolean; error?: string }[] }
export type CaptureShortcut = { accelerator: string; registered: boolean; error: string }
type Rec = Record<string, unknown> & { id: string; createdAt: number; updatedAt: number }

export type FeedData = { title: string; items: { title: string; link: string; date: number | null; image: string }[] }
export type SiteCheck = { ok: boolean; status: number | null; ms: number; error?: string }
export type HomeEntity = { id: string; domain: string; state: string; name: string }
export type ObsStatus = { scene: string; scenes: string[]; recording: boolean; recordPaused: boolean; recordMs: number; streaming: boolean; streamMs: number; virtualCam: boolean }
export type ObsAction = 'SetCurrentProgramScene' | 'ToggleRecord' | 'ToggleStream' | 'StartRecord' | 'StopRecord' | 'PauseRecord' | 'ResumeRecord' | 'StartVirtualCam' | 'StopVirtualCam'
/** Before recording: scene on air, recording folder and its free space, microphones in OBS. */
export type ObsCheck = { scene: string; dir: string; free: number | null; mics: { name: string; muted: boolean }[] }
export type ObsLevels = { mics: { name: string; muted: boolean; db: number }[] }
export type VaultNote = { rel: string; name: string; folder: string; mtime: number; snippet?: string }
export type Sensors = {
  cpu: number | null; cores: number[]; cpuTemp: number | null; zones: { name: string; temp: number }[]
  gpus: { name: string; usage: number | null; temp: number | null; memUsed: number | null; memTotal: number | null }[]
}
export type UpdateInfo = { version: string; notes: string | null }

export type Bridge = {
  load(): Promise<LoadResult>
  save(state: unknown): Promise<{ ok: true; savedAt: number }>
  /** Best effort while the page unloads; returns before the write ends. The desktop window waits for `save` instead. */
  saveSync(state: unknown): void
  db: {
    list(entity: AnyEntity): Promise<Rec[]>
    upsert(entity: AnyEntity, rec: unknown): Promise<Rec>
    remove(entity: AnyEntity, id: string): Promise<boolean>
    restore(entity: AnyEntity, id: string): Promise<Rec | null>
    search(q: string): Promise<SearchHit[]>
    history(noteId: string): Promise<NoteVersion[]>
    onChanged(fn: (entity: AnyEntity) => void): () => void
  }
  shortcuts: {
    open(id: string): Promise<{ ok: boolean; error?: string }>
    check(): Promise<Record<string, string | null>>
    icon(id: string): Promise<string | null>
    pick(kind: 'file' | 'folder' | 'app'): Promise<string | null>
  }
  capture: {
    getShortcut(): Promise<CaptureShortcut>
    setShortcut(accel: string): Promise<CaptureShortcut>
    hide(): Promise<boolean>
    show(): Promise<boolean>
    onShown(fn: () => void): () => void
  }
  listDisplays(): Promise<DisplayInfo[]>
  useDisplay(id: number): Promise<DisplayInfo[]>
  openExternal(url: string): Promise<void>
  copyText(text: string): Promise<void>
  backups: {
    list(): Promise<{ name: string; size: number; at: number }[]>
    now(): Promise<string>
    /** Asks for confirmation in a system dialog, then restarts the app. False when cancelled. */
    restore(name: string): Promise<boolean>
  }
  diag: { info(): Promise<Diagnostics>; openFolder(): Promise<string>; log(msg: string): Promise<void> }
  routines: {
    run(id: string): Promise<RoutineRun>
    /** Global hotkey status per routine id (error when it could not be registered). */
    keys(): Promise<Record<string, { accelerator: string; error?: string }>>
    /** A routine ran from its global hotkey. */
    onRan(cb: (r: RoutineRun) => void): () => void
  }
  system: { getLogin(): Promise<boolean>; setLogin(on: boolean): Promise<boolean> }
  media: {
    /** Problem with a local file (missing, moved), or null. */
    check(id: string): Promise<string | null>
    openWindow(id: string, onTop: boolean, autoplay: boolean): Promise<void>
    pickFile(): Promise<string | null>
    /** Pauses every player in the media session; resolves to how many there were. */
    pauseAll(): Promise<number>
  }
  calendar: {
    list(): Promise<CalendarInfo[]>
    /** Validates the link by downloading it once; the link itself never comes back to the page. */
    add(url: string): Promise<CalendarInfo>
    remove(id: string): Promise<void>
    events(days: number, fresh?: boolean): Promise<{ events: CalEvent[]; errors: { label: string; error: string }[] }>
  }
  info: {
    weatherSearch(name: string): Promise<{ name: string; region: string; lat: number; lon: number }[]>
    weather(lat: number, lon: number): Promise<Weather>
    rate(from: string, to: string): Promise<{ rate: number; date: string }>
    stats(): Promise<SystemStats>
  }
  /** Voice to text through the user's own Handy app (offline). */
  dictation: {
    /** bindings: Handy's own shortcuts ("Ctrl+Espaço"…), read from its settings. */
    status(): Promise<{ installed: boolean; running: boolean; bindings: { transcribe?: string; cancel?: string; postProcess?: string } | null }>
    /** Starts Handy hidden, without tray icon, when it isn't running. True when it was started. */
    ensure(): Promise<boolean>
    /** Opens Handy's own window (models, language, shortcuts). */
    openHandy(): Promise<boolean>
    /** Latest transcriptions from Handy's history (read only). */
    history(limit?: number): Promise<{ id: number; at: number; text: string }[]>
    /** Opens Handy's official download page. */
    install(): Promise<void>
  }
  /** Windows media controls: what any player is playing, and its buttons. */
  music: {
    send(cmd: 'state' | 'resend' | 'toggle' | 'next' | 'prev' | 'pause', app?: string): Promise<MusicState>
    /** Opens a Spotify link in the Spotify app ('app'), or on its website when the app isn't installed ('web'). */
    openSpotify(url: string): Promise<'app' | 'web'>
  }
  messenger: {
    /** Asks in a system dialog, then clears that service's saved session. False when cancelled. */
    logout(service: 'whatsapp' | 'telegram'): Promise<boolean>
    /** Lays the service's own webview over the widget's empty box (CSS pixels), or hides it (null). */
    place(service: 'whatsapp' | 'telegram', rect: { x: number; y: number; w: number; h: number } | null, pause?: boolean): Promise<void>
    reload(service: 'whatsapp' | 'telegram'): Promise<void>
    /** Unread count from the page title. */
    onUnread(fn: (u: { service: 'whatsapp' | 'telegram'; count: number }) => void): () => void
    /** WhatsApp's calls live only in its Windows app: opens it, or its official download page when missing. */
    openWhatsAppApp(): Promise<'app' | 'download'>
  }
  /** Title-bar buttons (the window has no Windows frame). */
  window: { minimize(): Promise<void>; toggleMaximize(): Promise<void>; close(): Promise<void> }
  /** RSS/Atom feeds, read in Rust. */
  feeds: { fetch(url: string): Promise<FeedData> }
  /** Is a site up, and how fast (http(s) only). */
  sites: { check(url: string): Promise<SiteCheck> }
  /** Home Assistant: the token stays in Rust; the screen never receives it. */
  home: {
    config(): Promise<{ url: string | null; connected: boolean }>
    connect(url: string, token: string): Promise<{ url: string; connected: boolean }>
    disconnect(): Promise<void>
    states(): Promise<HomeEntity[]>
    call(entity: string, action: 'toggle' | 'on' | 'off' | 'activate'): Promise<void>
  }
  /** OBS through obs-websocket 5; address and password stay in Rust. */
  obs: {
    status(): Promise<ObsStatus>
    /** StopRecord answers { outputPath }. */
    act(action: ObsAction, scene?: string): Promise<Record<string, unknown> | null>
    /** Still of the scene on air (JPEG data URL). */
    preview(width?: number): Promise<string>
    check(): Promise<ObsCheck>
    /** Recent peak of each OBS microphone (dB, 0 = max); reading keeps the meter running for 3 s. */
    levels(): Promise<ObsLevels>
    /** Mutes WhatsApp and Telegram while recording. */
    quiet(on: boolean): Promise<void>
    config(): Promise<{ host: string; port: number; hasPassword: boolean }>
    /** password undefined keeps the saved one; '' clears it. Tests the connection before saving. */
    setConfig(host: string, port: number, password?: string): Promise<void>
  }
  /** Teleprompter in its own window (another monitor, near the lens). */
  prompter: { open(id: string): Promise<void> }
  /** Obsidian vault: read-only, never outside the chosen folder. */
  vault: {
    info(): Promise<{ path: string; name: string } | null>
    pick(): Promise<{ path: string; name: string } | null>
    list(): Promise<VaultNote[]>
    search(q: string): Promise<VaultNote[]>
    read(rel: string): Promise<string>
    open(rel: string): Promise<void>
  }
  /** CPU/GPU usage and temperatures, no kernel driver. */
  sensors: { read(): Promise<Sensors> }
  /** A new version already downloaded (signature checked in Rust); now() restarts into it. */
  update: { ready(): Promise<UpdateInfo | null>; now(): Promise<void>; onReady(fn: (u: UpdateInfo) => void): () => void }
  platform: string
}


const KEY = 'vertigos.state'
const DB_KEY = 'vertigos.db'

// shortcut: plain-browser fallback (localStorage) so the UI can be previewed with `vite` alone; the desktop app always uses SQLite through the Rust commands (tauri-bridge.ts).
type Row = Rec & { _entity: AnyEntity; _deleted?: number }
const rows = (): Row[] => JSON.parse(localStorage.getItem(DB_KEY) ?? '[]')
const setRows = (r: Row[]) => localStorage.setItem(DB_KEY, JSON.stringify(r))
const clean = ({ _entity, _deleted, ...r }: Row): Rec => r

const DESKTOP = 'Funciona no app desktop.'
const browserBridge: Bridge = {
  async load() {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { state: null, source: 'fresh' }
    try { return { state: JSON.parse(raw), source: 'main' } } catch (e) { return { state: null, source: 'fresh', problem: String(e) } }
  },
  async save(state) {
    localStorage.setItem(KEY, JSON.stringify(state))
    return { ok: true, savedAt: Date.now() }
  },
  saveSync(state) { localStorage.setItem(KEY, JSON.stringify(state)) },
  db: {
    async list(entity) { return rows().filter((r) => r._entity === entity && !r._deleted).map(clean) },
    async upsert(entity, raw) {
      const data = sanitize(entity, raw)
      const all = rows()
      const id = (raw as { id?: string }).id ?? `${isEntity(entity) ? entity.slice(0, 2) : 'wd'}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
      const prev = all.find((r) => r.id === id)
      const now = Date.now()
      const row: Row = { ...data, id, createdAt: prev?.createdAt ?? now, updatedAt: now, _entity: entity }
      setRows(prev ? all.map((r) => (r.id === id ? row : r)) : [...all, row])
      return clean(row)
    },
    async remove(entity, id) { setRows(rows().map((r) => (r.id === id && r._entity === entity ? { ...r, _deleted: Date.now() } : r))); return true },
    async restore(entity, id) {
      setRows(rows().map((r) => (r.id === id && r._entity === entity ? { ...r, _deleted: undefined } : r)))
      const r = rows().find((x) => x.id === id)
      return r ? clean(r) : null
    },
    async search(q) {
      const words = fold(q).split(/\s+/).filter(Boolean)
      if (!words.length) return []
      return rows()
        .filter((r) => !r._deleted && words.every((w) => searchText(r._entity, r).includes(w)))
        .sort((a, b) => rank(a._entity) - rank(b._entity))
        .map((r) => ({ entity: r._entity, id: r.id, ...describe(r._entity, r) }))
    },
    async history() { return [] },
    onChanged() { return () => {} },
  },
  shortcuts: {
    async open(id) {
      const s = rows().find((r) => r.id === id)
      if (s?.kind === 'url') { window.open(String(s.target), '_blank', 'noopener'); return { ok: true } }
      return { ok: false, error: 'Abrir arquivos e pastas só funciona no app desktop.' }
    },
    async check() { return {} },
    async icon() { return null },
    async pick() { return null },
  },
  capture: {
    async getShortcut() { return { accelerator: 'Control+Shift+Space', registered: false, error: 'Disponível no app desktop.' } },
    async setShortcut(a) { return { accelerator: a, registered: false, error: 'Disponível no app desktop.' } },
    async hide() { return true },
    async show() { return true },
    onShown() { return () => {} },
  },
  async listDisplays() { return [] },
  async useDisplay() { return [] },
  async openExternal(url) { window.open(url, '_blank', 'noopener') },
  async copyText(text) { await copyInPage(text) },
  backups: {
    async list() { return [] },
    async now() { throw new Error('Backups só no app desktop.') },
    async restore() { throw new Error('Backups só no app desktop.') },
  },
  diag: {
    async info() { throw new Error('Diagnóstico só no app desktop.') },
    async openFolder() { return '' },
    async log(msg) { console.error(msg) },
  },
  // Browser preview: nothing on this computer can be opened.
  routines: {
    async run() { throw new Error('Rotinas só rodam no app desktop.') },
    async keys() { return {} },
    onRan() { return () => {} },
  },
  system: {
    async getLogin() { return false },
    async setLogin() { throw new Error('Só no app desktop.') },
  },
  // Browser preview: no local files; links open in a tab.
  dictation: { async status() { return { installed: false, running: false, bindings: null } }, async ensure() { return false }, async openHandy() { return false }, async history() { return [] }, async install() {} },
  music: { async send() { return { error: 'O controle de música funciona no app desktop.' } }, async openSpotify() { return 'web' as const } },
  messenger: { async logout() { return false }, async openWhatsAppApp() { return 'download' as const }, async place() {}, async reload() {}, onUnread() { return () => {} } },
  window: { async minimize() {}, async toggleMaximize() {}, async close() {} },
  update: { async ready() { return null }, async now() {}, onReady: () => () => {} },
  feeds: { async fetch() { throw new Error(DESKTOP) } },
  sites: { async check() { throw new Error(DESKTOP) } },
  home: { async config() { return { url: null, connected: false } }, async connect() { throw new Error(DESKTOP) }, async disconnect() {}, async states() { return [] }, async call() { throw new Error(DESKTOP) } },
  prompter: { async open() { throw new Error(DESKTOP) } },
  obs: { async status() { throw new Error(DESKTOP) }, async act() { throw new Error(DESKTOP) }, async preview() { throw new Error(DESKTOP) }, async check() { throw new Error(DESKTOP) }, async levels() { throw new Error(DESKTOP) }, async quiet() {}, async config() { return { host: '127.0.0.1', port: 4455, hasPassword: false } }, async setConfig() { throw new Error(DESKTOP) } },
  vault: { async info() { return null }, async pick() { throw new Error(DESKTOP) }, async list() { return [] }, async search() { return [] }, async read() { throw new Error(DESKTOP) }, async open() { throw new Error(DESKTOP) } },
  sensors: { async read() { throw new Error(DESKTOP) } },
  calendar: {
    async list() { return [] },
    async add() { throw new Error('Disponível no app desktop.') },
    async remove() {},
    async events() { return { events: [], errors: [] } },
  },
  info: {
    async weatherSearch() { throw new Error('Disponível no app desktop.') },
    async weather() { throw new Error('Disponível no app desktop.') },
    async rate() { throw new Error('Disponível no app desktop.') },
    async stats() { throw new Error('Disponível no app desktop.') },
  },
  media: {
    async check() { return null },
    async pauseAll() { return 0 },
    async openWindow(id) {
      const m = rows().find((r) => r.id === id) as { url?: string } | undefined
      if (!m?.url) throw new Error('Arquivos locais só tocam no app desktop.')
      window.open(m.url, '_blank', 'noopener')
    },
    async pickFile() { throw new Error('Escolher arquivos só funciona no app desktop.') },
  },
  platform: 'browser',
}

// Built-in collections first, in their declared order; widgets' own collections after.
const rank = (e: AnyEntity) => (isEntity(e) ? ENTITY_NAMES.indexOf(e) : ENTITY_NAMES.length)

export const isDesktop = '__TAURI_INTERNALS__' in window
export const api: Bridge = isDesktop ? tauriBridge : browserBridge

/** Browser preview copy: async API, or a hidden textarea when the page is not focused. */
async function copyInPage(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text })
    ta.style.cssText = 'position:fixed;opacity:0'
    const back = document.activeElement as HTMLElement | null
    document.body.append(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    back?.focus()
    if (!ok) throw new Error('clipboard')
  }
}

export type MusicState = {
  error?: string
  ok?: boolean
  running?: boolean
  /** Windows app id of the player shown, and every player Windows knows about. */
  app?: string
  sources?: { app: string; status: string }[]
  key?: string
  title?: string
  artist?: string
  album?: string
  /** Album art as a data: URL, sent only when the track changes (null otherwise). */
  art?: string | null
  status?: 'Playing' | 'Paused' | 'Stopped' | 'Closed' | 'Opened' | 'Changing'
  canNext?: boolean
  canPrev?: boolean
  canToggle?: boolean
  position?: number
  duration?: number
  /** When position was measured (ms since epoch). */
  at?: number
}
