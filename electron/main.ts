import { app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, net, protocol, screen, session, shell, webContents, type IpcMainEvent, type IpcMainInvokeEvent, type Rectangle } from 'electron'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openDb, type Db } from './db.ts'
import { registerInfo } from './info.ts'
import { pauseOtherPlayers, registerMusic } from './music.ts'
import { registerDictation } from './dictation.ts'
import { createStore, MAX_STATE_BYTES, validate } from './store.ts'
import { MEDIA_EXT, playerUrl, SCRIPT_EXT, type Media, type Routine, type RoutineAction, type Shortcut } from './entities.ts'

// Local media is served by id only: vmedia://item/<id>. The page never names a path.
protocol.registerSchemesAsPrivileged([{ scheme: 'vmedia', privileges: { stream: true, supportFetchAPI: true } }])

const here = path.dirname(fileURLToPath(import.meta.url))
const devUrl = process.env.VITE_DEV_SERVER_URL
const indexFile = path.join(here, '../dist/index.html')
const DEFAULT_CAPTURE_KEY = 'Control+Shift+Space'
// Opening these would run code; "authorized scripts" come with the automation phase.
const BLOCKED_EXT = /\.(bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msp|scr|reg|hta|cpl|com|pif)$/i

// Lets tests run against a throwaway data folder instead of the user's real one.
if (process.env.VERTIGOS_USER_DATA) app.setPath('userData', process.env.VERTIGOS_USER_DATA)
if (!app.requestSingleInstanceLock()) app.quit()

let win: BrowserWindow | null = null
let captureWin: BrowserWindow | null = null
let db: Db
let winStore: ReturnType<typeof createStore>
let captureKey = { accelerator: DEFAULT_CAPTURE_KEY, registered: false, error: '' }

type WindowState = { version: 1; bounds?: Rectangle; maximized?: boolean; preferredDisplayId?: number; captureShortcut?: string }

function readWindowState(): WindowState {
  const s = winStore.load().state as WindowState | null
  return s && s.version === 1 ? s : { version: 1 }
}

function isVisible(b: Rectangle) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    b.x < a.x + a.width - 50 && b.x + b.width > a.x + 50 && b.y >= a.y - 10 && b.y < a.y + a.height - 50)
}

/** Saved bounds if still on screen; else the preferred display; else any portrait display; else a tall window on the primary one. */
function initialBounds(ws: WindowState): Rectangle {
  const displays = screen.getAllDisplays()
  const preferred = displays.find((d) => d.id === ws.preferredDisplayId)
  if (ws.bounds && isVisible(ws.bounds)) return ws.bounds
  if (preferred) return preferred.workArea
  const portrait = displays.find((d) => d.size.height > d.size.width)
  if (portrait) return portrait.workArea
  const a = screen.getPrimaryDisplay().workArea
  const height = Math.min(a.height, 1200)
  const width = Math.min(a.width, 720)
  return { x: a.x + a.width - width, y: a.y, width, height }
}

const webPreferences = { preload: path.join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true, backgroundThrottling: false }

// Playback must not stop when another window covers VertigOS or focus is on another monitor: Windows occlusion
// marks the page hidden and Chromium then throttles/pauses media.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

// WhatsApp and Telegram: their official web apps, each in its own persistent session (the QR login stays), and
// nothing but that site may load or navigate there. Links go to the browser.
const MESSENGERS: Record<string, RegExp> = {
  'persist:whatsapp': /^https:\/\/web\.whatsapp\.com\//,
  'persist:telegram': /^https:\/\/web\.telegram\.org\//,
}
const messengerRule = (c: Electron.WebContents) => Object.entries(MESSENGERS).find(([p]) => session.fromPartition(p) === c.session)?.[1]

// The media player inside the widget is a <webview>. Whatever the page asks for, it gets no preload, no Node,
// its own session (site logins stay apart from the app) and only http(s) or local media.
app.on('web-contents-created', (_, contents) => {
  contents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload
    Object.assign(prefs, { nodeIntegration: false, contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false })
    const ok = params.partition === 'persist:media' ? /^(https|vmedia):/i.test(params.src) : MESSENGERS[params.partition]?.test(params.src)
    if (!ok) e.preventDefault()
  })
  // A crashed page is reloaded instead of leaving a blank window; data is already on disk.
  contents.on('render-process-gone', (_, d) => {
    log(`página ${contents.getType()} encerrou: ${d.reason} (${d.exitCode})`)
    if (d.reason !== 'clean-exit' && contents.getType() === 'window' && !contents.isDestroyed()) setTimeout(() => contents.reload(), 500)
  })
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (e, u) => {
      const rule = messengerRule(contents)
      if (rule ? rule.test(u) : /^(https?|vmedia):/i.test(u)) return
      e.preventDefault()
      if (rule && /^https?:\/\//i.test(u)) shell.openExternal(u)
    })
  }
})

function lockDown(w: BrowserWindow) {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e, url) => {
    if (!isAppUrl(url)) e.preventDefault()
  })
}

function load(w: BrowserWindow, hash = '') {
  if (devUrl) w.loadURL(devUrl + hash)
  else w.loadFile(indexFile, { hash: hash.replace('#', '') })
}

function createWindow() {
  const ws = readWindowState()
  win = new BrowserWindow({
    ...initialBounds(ws),
    minWidth: 360,
    minHeight: 480,
    show: false,
    backgroundColor: '#0e0e10',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0e0e10', symbolColor: '#a1a1aa', height: 40 },
    webPreferences,
  })
  if (ws.maximized) win.maximize()
  // Never steal focus from the main monitor at startup.
  win.once('ready-to-show', () => win?.showInactive())
  lockDown(win)

  let t: NodeJS.Timeout | undefined
  const persistBounds = () => {
    clearTimeout(t)
    t = setTimeout(saveWindowState, 400)
  }
  win.on('move', persistBounds)
  win.on('resize', persistBounds)
  win.on('close', saveWindowState)
  // The hidden capture window would otherwise keep the app alive.
  win.on('closed', () => app.quit())
  load(win)
}

function saveWindowState() {
  if (!win || win.isDestroyed()) return
  const prev = readWindowState()
  const maximized = win.isMaximized()
  winStore.save({ ...prev, maximized, bounds: maximized ? prev.bounds : win.getNormalBounds() })
}

/** Small always-on-top box on the monitor under the mouse: type, Enter, gone. */
function showCapture() {
  if (!captureWin || captureWin.isDestroyed()) {
    captureWin = new BrowserWindow({
      width: 560, height: 168, show: false, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true,
      backgroundColor: '#141417', webPreferences,
    })
    lockDown(captureWin)
    captureWin.on('blur', () => captureWin?.hide())
    load(captureWin, '#capture')
  }
  const { workArea: a } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const [w, h] = captureWin.getSize()
  captureWin.setPosition(Math.round(a.x + (a.width - w) / 2), Math.round(a.y + a.height * 0.28))
  const reveal = () => { captureWin!.show(); captureWin!.focus(); captureWin!.webContents.send('capture:shown') }
  if (captureWin.webContents.isLoading()) captureWin.once('ready-to-show', reveal)
  else reveal()
}

function registerCapture(accelerator: string) {
  if (captureKey.registered) globalShortcut.unregister(captureKey.accelerator)
  let ok = false
  let error = ''
  try {
    ok = globalShortcut.register(accelerator, showCapture)
    if (!ok) error = 'Este atalho já está em uso por outro programa.'
  } catch (e) {
    error = `Atalho inválido: ${(e as Error).message}`
  }
  captureKey = { accelerator, registered: ok, error }
  return captureKey
}

function isAppUrl(url: string) {
  return devUrl ? url.startsWith(devUrl) : url.startsWith('file://')
}

/** Only our own pages may call IPC. */
function trusted(e: IpcMainInvokeEvent | IpcMainEvent) {
  const url = e.senderFrame?.url ?? ''
  if (!isAppUrl(url)) throw new Error(`IPC recusado de ${url}`)
}

/** Tells the other windows a collection changed, so they reload it. */
// ---- Phase 6: a small error log the user can read and send. Never record contents, only errors.
let logFile = ''
function log(msg: string) {
  if (!logFile) return
  try {
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 1_000_000) fs.renameSync(logFile, logFile + '.old')
    fs.appendFileSync(logFile, `${new Date().toISOString()} ${msg.slice(0, 4000)}\n`)
  } catch {}
}
process.on('uncaughtException', (e) => log(`main: ${e.stack ?? e}`))
process.on('unhandledRejection', (e) => log(`main (promise): ${(e as Error)?.stack ?? e}`))
app.on('child-process-gone', (_, d) => log(`processo ${d.type} encerrou: ${d.reason} (${d.exitCode})`))

function changed(e: IpcMainInvokeEvent, entity: unknown) {
  for (const w of BrowserWindow.getAllWindows()) if (w.webContents !== e.sender) w.webContents.send('db:changed', entity)
  if (entity === 'routines') registerRoutineKeys()
}

// ---- Routines (Phase 5): only what the user saved in a routine is opened, every step validated again at run time.
type StepResult = { id: string; label: string; ok: boolean; error?: string }

function actionProblem(a: RoutineAction): string | null {
  if (a.kind === 'url') return /^https?:\/\//i.test(a.target) ? null : 'O link precisa começar com http:// ou https://.'
  if (!path.isAbsolute(a.target)) return 'O caminho precisa ser completo (ex.: C:\\Pasta\\Arquivo).'
  if (!fs.existsSync(a.target)) return 'Não encontrado. Foi movido, renomeado ou excluído.'
  if (a.kind === 'script') return SCRIPT_EXT.test(a.target) ? null : 'Só scripts .bat ou .cmd podem ser executados.'
  if (BLOCKED_EXT.test(a.target)) return 'Scripts e instaladores não abrem como arquivo. Para um .bat/.cmd, use o tipo "Script autorizado".'
  return null
}

/** Asks once per script file; a changed file must be authorized again. */
async function scriptAuthorized(file: string): Promise<boolean> {
  const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  const ok = (db.kvGet('authorized_scripts') ?? {}) as Record<string, string>
  if (ok[file] === hash) return true
  const parent = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('#capture'))
  const opts = {
    type: 'warning' as const, buttons: ['Autorizar e executar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
    title: 'Autorizar script', message: ok[file] ? 'Este script mudou desde a última autorização.' : 'Executar este script?',
    detail: `${file}\n\nEle roda com as mesmas permissões que você no Windows. Só autorize se você mesmo criou ou confia nele. Se o arquivo for alterado, o VertigOS pergunta de novo.`,
  }
  const { response } = parent ? await dialog.showMessageBox(parent, opts) : await dialog.showMessageBox(opts)
  if (response !== 0) return false
  db.kvSet('authorized_scripts', { ...ok, [file]: hash })
  return true
}

async function runRoutine(id: unknown) {
  const hit = typeof id === 'string' ? db.get(id) : null
  if (!hit || hit.entity !== 'routines') throw new Error('Rotina não encontrada.')
  const r = hit.record as Routine
  const results: StepResult[] = []
  for (const a of r.actions ?? []) {
    const label = a.label || path.basename(a.target) || a.target
    try {
      const problem = actionProblem(a)
      if (problem) { results.push({ id: a.id, label, ok: false, error: problem }); continue }
      if (a.kind === 'script' && !(await scriptAuthorized(a.target))) { results.push({ id: a.id, label, ok: false, error: 'Não autorizado.' }); continue }
      if (a.kind === 'url') await shell.openExternal(a.target)
      else {
        const err = await shell.openPath(a.target)
        if (err) { results.push({ id: a.id, label, ok: false, error: `O Windows não conseguiu abrir: ${err}` }); continue }
      }
      results.push({ id: a.id, label, ok: true })
    } catch (e) { results.push({ id: a.id, label, ok: false, error: (e as Error).message }) }
  }
  return { id: r.id, name: r.name, workspaceId: r.workspaceId, results }
}

let routineKeys: Record<string, { accelerator: string; error?: string }> = {}
function registerRoutineKeys() {
  for (const k of Object.values(routineKeys)) if (!k.error) globalShortcut.unregister(k.accelerator)
  routineKeys = {}
  for (const r of db.list('routines') as Routine[]) {
    if (!r.hotkey) continue
    let error: string | undefined
    try {
      if (r.hotkey === captureKey.accelerator || globalShortcut.isRegistered(r.hotkey)) error = 'Já usado por outro atalho do VertigOS.'
      else if (!globalShortcut.register(r.hotkey, () => runRoutine(r.id).then(
        (res) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('routine:ran', res) }, () => {})))
        error = 'Este atalho já está em uso por outro programa.'
    } catch (e) { error = `Atalho inválido: ${(e as Error).message}` }
    routineKeys[r.id] = { accelerator: r.hotkey, error }
  }
}

function listDisplays() {
  const primary = screen.getPrimaryDisplay().id
  const current = win ? screen.getDisplayMatching(win.getBounds()).id : primary
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: d.label || `Monitor ${i + 1}`,
    width: d.size.width,
    height: d.size.height,
    scale: d.scaleFactor,
    portrait: d.size.height > d.size.width,
    primary: d.id === primary,
    current: d.id === current,
  }))
}

/** Shortcuts are opened by id: the target always comes from the database, never from the page. */
function shortcutById(id: unknown): Shortcut {
  const hit = typeof id === 'string' ? db.get(id) : null
  if (!hit || hit.entity !== 'shortcuts') throw new Error('Atalho não encontrado.')
  return hit.record as Shortcut
}

function pathProblem(s: Shortcut): string | null {
  if (s.kind === 'url') return /^https?:\/\//i.test(s.target) ? null : 'O link precisa começar com http:// ou https://.'
  if (!path.isAbsolute(s.target)) return 'O caminho precisa ser completo (ex.: C:\\Pasta\\Arquivo).'
  if (!fs.existsSync(s.target)) return 'Não encontrado. O arquivo ou pasta foi movido, renomeado ou excluído.'
  if (BLOCKED_EXT.test(s.target)) return 'Scripts e instaladores não são abertos por segurança (chega na fase de automação, com autorização explícita).'
  return null
}

function mediaById(id: unknown): Media {
  const hit = typeof id === 'string' ? db.get(id) : null
  if (!hit || hit.entity !== 'media') throw new Error('Mídia não encontrada.')
  return hit.record as Media
}

function localMediaProblem(m: Media): string | null {
  if (!m.path || !path.isAbsolute(m.path) || !MEDIA_EXT.test(m.path)) return 'Arquivo de mídia inválido.'
  return fs.existsSync(m.path) ? null : 'Arquivo não encontrado. Foi movido, renomeado ou excluído.'
}

/** One player window, reused: never two things playing by accident. Closing it frees everything. */
let player: BrowserWindow | null = null
function openPlayer(m: Media, opts: { onTop: boolean; autoplay: boolean }) {
  const url = m.url ? playerUrl(m.url, true) : `vmedia://item/${m.id}`
  if (!player || player.isDestroyed()) {
    player = new BrowserWindow({
      width: 640, height: 400, minWidth: 280, minHeight: 160, backgroundColor: '#000', autoHideMenuBar: true,
      // Its own session: site logins stay apart from the app; no preload, no Node.
      webPreferences: { partition: 'persist:media', sandbox: true, backgroundThrottling: false, contextIsolation: true, nodeIntegration: false,
        autoplayPolicy: opts.autoplay ? 'no-user-gesture-required' : 'document-user-activation-required' },
    })
    player.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
    // Sites may move between their own pages; anything that is not http(s) or our media is refused.
    player.webContents.on('will-navigate', (e, u) => { if (!/^(https?|vmedia):/i.test(u)) e.preventDefault() })
    player.on('closed', () => { player = null })
  }
  player.setAlwaysOnTop(opts.onTop)
  player.setTitle(m.title)
  player.loadURL(url)
  player.show()
}

const saveAppState = (state: unknown) => {
  validate(state)
  if (Buffer.byteLength(JSON.stringify(state)) > MAX_STATE_BYTES) throw new Error('Estado maior que o limite de 5 MB.')
  db.kvSet('app_state', state)
  return { ok: true as const, savedAt: Date.now() }
}

// Toasts on Windows (messenger notifications) need the same id as the installer's shortcut.
if (process.platform === 'win32') app.setAppUserModelId('app.vertigos.desktop')

type MediaKind = 'audio' | 'video'
type MediaGrants = Record<string, Partial<Record<MediaKind, boolean>>>
const grants = () => (db.kvGet('messenger_media') ?? {}) as MediaGrants
const KIND_NAME: Record<MediaKind, string> = { audio: 'o microfone', video: 'a câmera' }

/** Microphone/camera for a messenger: asked once in a system dialog, then remembered (until signing out there). */
async function mediaPermission(service: string, kinds: MediaKind[]) {
  const saved = grants()[service] ?? {}
  if (kinds.some((k) => saved[k] === false)) return false
  const missing = kinds.filter((k) => saved[k] !== true)
  if (!missing.length) return true
  const name = service === 'whatsapp' ? 'WhatsApp' : 'Telegram'
  const what = missing.map((k) => KIND_NAME[k]).join(' e ')
  const { response } = await dialog.showMessageBox(win!, {
    type: 'question', buttons: ['Permitir', 'Agora não', 'Bloquear sempre'], defaultId: 0, cancelId: 1, noLink: true,
    message: `Permitir que o ${name} use ${what}?`,
    detail: 'Só o site oficial dele, dentro do widget. Você pode desfazer saindo da conta no widget.',
  })
  if (response === 1) return false
  const all = grants()
  all[service] = { ...all[service], ...Object.fromEntries(missing.map((k) => [k, response === 0])) }
  db.kvSet('messenger_media', all)
  return response === 0
}

/** WhatsApp Web refuses browsers it doesn't know: present the Chrome that Electron really is. Notifications, copying, and microphone/camera once the user allows them; nothing else. */
function setupMessengers() {
  const ua = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`
  for (const partition of Object.keys(MESSENGERS)) {
    const ses = session.fromPartition(partition)
    ses.setUserAgent(ua)
    const service = partition.slice('persist:'.length)
    ses.setPermissionRequestHandler((_, permission, cb, details) => {
      if (permission === 'notifications' || permission === 'clipboard-sanitized-write' || permission === 'fullscreen') return cb(true)
      const kinds = ((details as { mediaTypes?: string[] }).mediaTypes ?? []).filter((t): t is MediaKind => t === 'audio' || t === 'video')
      if (permission !== 'media' || !kinds.length) return cb(false)
      mediaPermission(service, kinds).then(cb, () => cb(false))
    })
    // Sites check before asking: a "no" here would stop them from ever asking. Only an explicit "Bloquear sempre" says no.
    ses.setPermissionCheckHandler((_, permission, __, details) => {
      if (permission === 'notifications' || permission === 'clipboard-sanitized-write') return true
      if (permission !== 'media') return false
      const kind = (details as { mediaType?: string }).mediaType
      return kind === 'audio' || kind === 'video' ? grants()[service]?.[kind] !== false : false
    })
  }
}

app.whenReady().then(() => {
  setupMessengers()
  const dir = app.getPath('userData')
  fs.mkdirSync(path.join(dir, 'logs'), { recursive: true })
  logFile = path.join(dir, 'logs', 'vertigos.log')
  const dbFile = path.join(dir, 'vertigos.db')
  winStore = createStore(dir, 'window')
  try {
    db = openDb(dbFile)
    if (db.opened.problem) log(`banco: ${db.opened.problem} → ${db.opened.recovered}`)
  } catch (e) {
    // Never start over an unreadable database: the user's data stays untouched on disk.
    dialog.showErrorBox('VertigOS não pôde abrir seus dados', `${(e as Error).message}\n\nNada foi apagado. Arquivo: ${path.join(dir, 'vertigos.db')}`)
    app.quit()
    return
  }

  // Phase 1 kept the app state in state.json: import it once, keep the file renamed as a safety copy.
  const legacy = createStore(dir, 'state')
  let migratedFrom: string | undefined
  if (db.kvGet('app_state') === null && fs.existsSync(legacy.file)) {
    const old = legacy.load()
    if (old.state) {
      db.kvSet('app_state', old.state)
      fs.renameSync(legacy.file, path.join(dir, 'state.migrated.json'))
      migratedFrom = 'state.json'
    }
  }

  // After the import, so the first backup of the day already holds it.
  try { db.backup() } catch (e) { console.error("Backup diário falhou:", e) }

  ipcMain.handle('store:load', (e) => {
    trusted(e)
    const state = db.kvGet('app_state')
    const { recovered, problem } = db.opened
    return { state, source: recovered ?? (state ? 'main' : 'fresh'), problem, path: path.join(dir, 'vertigos.db'), migratedFrom }
  })
  ipcMain.handle('store:save', (e, state: unknown) => {
    trusted(e)
    return saveAppState(state)
  })
  // Used on page unload, when an async reply could be lost.
  ipcMain.on('store:saveSync', (e, state: unknown) => {
    try {
      trusted(e)
      e.returnValue = saveAppState(state)
    } catch (err) {
      e.returnValue = { ok: false, error: (err as Error).message }
    }
  })

  ipcMain.handle('db:list', (e, entity: unknown) => { trusted(e); return db.list(entity) })
  ipcMain.handle('db:upsert', (e, entity: unknown, rec: unknown) => {
    trusted(e)
    const saved = db.upsert(entity, rec)
    changed(e, entity)
    return saved
  })
  ipcMain.handle('db:remove', (e, entity: unknown, id: unknown) => { trusted(e); db.remove(entity, id); changed(e, entity); return true })
  ipcMain.handle('db:restore', (e, entity: unknown, id: unknown) => { trusted(e); const r = db.restore(entity, id); changed(e, entity); return r })
  ipcMain.handle('db:search', (e, q: unknown) => { trusted(e); return db.search(q) })
  ipcMain.handle('db:history', (e, noteId: unknown) => { trusted(e); return db.history(noteId) })

  ipcMain.handle('shortcut:open', async (e, id: unknown) => {
    trusted(e)
    const s = shortcutById(id)
    const problem = pathProblem(s)
    if (problem) return { ok: false, error: problem }
    if (s.kind === 'url') { await shell.openExternal(s.target); return { ok: true } }
    const err = await shell.openPath(s.target)
    return err ? { ok: false, error: `O Windows não conseguiu abrir: ${err}` } : { ok: true }
  })
  ipcMain.handle('shortcut:check', (e) => {
    trusted(e)
    return Object.fromEntries((db.list('shortcuts') as Shortcut[]).map((s) => [s.id, pathProblem(s)]))
  })
  ipcMain.handle('shortcut:icon', async (e, id: unknown) => {
    trusted(e)
    const s = shortcutById(id)
    if (s.kind === 'url' || !fs.existsSync(s.target)) return null
    try { return (await app.getFileIcon(s.target, { size: 'normal' })).toDataURL() } catch { return null }
  })
  const serveMedia = (req: Request) => {
    const id = new URL(req.url).pathname.replace(/^\//, '')
    try {
      const m = mediaById(id)
      if (localMediaProblem(m)) return new Response('', { status: 404 })
      return net.fetch(pathToFileURL(m.path!).toString(), { headers: req.headers })
    } catch { return new Response('', { status: 404 }) }
  }
  protocol.handle('vmedia', serveMedia)
  const mediaSession = session.fromPartition('persist:media')
  mediaSession.protocol.handle('vmedia', serveMedia)
  // YouTube refuses embeds that do not say who embeds them (error 153); a top-level embed sends no referrer by itself.
  mediaSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/embed/*'] }, (d, cb) => {
    if (!d.requestHeaders.Referer) d.requestHeaders.Referer = 'https://vertigos.app/'
    cb({ requestHeaders: d.requestHeaders })
  })
  // ---- Backups, restore and diagnostics
  const backupsDir = path.join(dir, 'backups')
  const backupList = () => db.listBackups().map((name) => {
    const st = fs.statSync(path.join(backupsDir, name))
    return { name, size: st.size, at: st.mtimeMs }
  })
  ipcMain.handle('backup:list', (e) => { trusted(e); return backupList() })
  ipcMain.handle('backup:now', (e) => {
    trusted(e)
    const t = new Date()
    return path.basename(db.backup(`${t.toISOString().slice(0, 10)}-manual-${String(t.getHours()).padStart(2, '0')}${String(t.getMinutes()).padStart(2, '0')}${String(t.getSeconds()).padStart(2, '0')}`))
  })
  ipcMain.handle('backup:restore', async (e, name: unknown) => {
    trusted(e)
    if (typeof name !== 'string' || !db.listBackups().includes(name)) throw new Error('Backup não encontrado.')
    const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const opts = {
      type: 'warning' as const, buttons: ['Restaurar e reiniciar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
      title: 'Restaurar backup', message: `Voltar seus dados para o backup ${name}?`,
      detail: 'Tudo o que foi feito depois desse backup deixa de aparecer. Os dados de agora não são apagados: ficam guardados ao lado do banco, como "vertigos.db.before-restore-…". O VertigOS reinicia em seguida.',
    }
    const { response } = parent ? await dialog.showMessageBox(parent, opts) : await dialog.showMessageBox(opts)
    if (response !== 0) return false
    const safety = `${dbFile}.before-restore-${Date.now()}`
    db.backupTo(safety)
    log(`restaurando ${name} (cópia de segurança: ${path.basename(safety)})`)
    db.close()
    for (const ext of ['-wal', '-shm']) fs.rmSync(dbFile + ext, { force: true })
    fs.copyFileSync(path.join(backupsDir, name), dbFile)
    app.relaunch()
    app.exit(0)
    return true
  })
  ipcMain.handle('log:renderer', (e, msg: unknown) => { trusted(e); if (typeof msg === 'string') log(`tela: ${msg}`) })
  ipcMain.handle('diag:info', async (e) => {
    trusted(e)
    const metrics = app.getAppMetrics()
    const tail = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim().split('\n').slice(-20) : []
    return {
      app: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
      sqlite: process.versions.sqlite, os: `${process.platform} ${process.getSystemVersion()}`, packaged: app.isPackaged,
      uptimeMin: Math.round(process.uptime() / 60),
      memoryMB: Math.round(metrics.reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024),
      processes: metrics.length,
      db: db.stats(), backups: backupList().length, lastBackup: backupList()[0]?.name ?? null,
      dataDir: dir, log: tail,
    }
  })
  ipcMain.handle('diag:openFolder', (e) => { trusted(e); return shell.openPath(dir) })
  ipcMain.handle('routine:run', (e, id: unknown) => { trusted(e); return runRoutine(id) })
  ipcMain.handle('routine:keys', (e) => { trusted(e); return routineKeys })
  // Start with Windows. In development the login item has to pass the app folder to electron.exe.
  const login = () => ({ path: process.execPath, args: app.isPackaged ? [] : [app.getAppPath()] })
  ipcMain.handle('system:getLogin', (e) => { trusted(e); return app.getLoginItemSettings(login()).openAtLogin })
  ipcMain.handle('system:setLogin', (e, on: unknown) => {
    trusted(e)
    app.setLoginItemSettings({ ...login(), openAtLogin: on === true })
    return app.getLoginItemSettings(login()).openAtLogin
  })
  ipcMain.handle('media:check', (e, id: unknown) => {
    trusted(e)
    const m = mediaById(id)
    return m.path ? localMediaProblem(m) : null
  })
  // Focus sessions: pause whatever plays in the media session (widget players and the pop-out window). Fixed code, no input.
  registerInfo(ipcMain, trusted, db)
  registerMusic(ipcMain, trusted)
  registerDictation(ipcMain, trusted)
  // Calls: WhatsApp Web has none (WhatsApp offers them only in its Windows app). Open that app, or its download page.
  ipcMain.handle('messenger:openWhatsAppApp', async (e) => {
    trusted(e)
    if (app.getApplicationNameForProtocol('whatsapp://')) { await shell.openExternal('whatsapp://'); return 'app' }
    await shell.openExternal('https://www.whatsapp.com/download')
    return 'download'
  })
  // Signing out of WhatsApp/Telegram on this computer: wipes that session only, after a system confirmation.
  ipcMain.handle('messenger:logout', async (e, service: unknown) => {
    trusted(e)
    const partition = `persist:${service}`
    if (!MESSENGERS[partition]) throw new Error('Serviço desconhecido.')
    const name = service === 'whatsapp' ? 'WhatsApp' : 'Telegram'
    const parent = BrowserWindow.fromWebContents(e.sender)!
    const { response } = await dialog.showMessageBox(parent, {
      type: 'warning', buttons: [`Sair do ${name}`, 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
      message: `Sair do ${name} neste computador?`, detail: 'Apaga a sessão salva aqui. Para entrar de novo, leia o QR code com o celular. Suas conversas continuam no celular.',
    })
    if (response !== 0) return false
    await session.fromPartition(partition).clearStorageData()
    const all = grants(); delete all[service as string]; db.kvSet('messenger_media', all)
    return true
  })
  ipcMain.handle('media:pauseAll', async (e) => {
    trusted(e)
    const players = webContents.getAllWebContents().filter((wc) => !wc.isDestroyed() && wc.session === mediaSession)
    await Promise.all(players.map((wc) => wc.executeJavaScript(`document.querySelectorAll('video,audio').forEach((m) => m.pause())`).catch(() => {})))
    await pauseOtherPlayers() // the Spotify app or a browser playing music
    return players.length
  })
  ipcMain.handle('media:window', (e, id: unknown, onTop: unknown, autoplay: unknown) => {
    trusted(e)
    const m = mediaById(id)
    const problem = m.path ? localMediaProblem(m) : null
    if (problem) throw new Error(problem)
    openPlayer(m, { onTop: onTop === true, autoplay: autoplay === true })
  })
  ipcMain.handle('media:pickFile', async (e) => {
    trusted(e)
    const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const opts = { properties: ['openFile' as const], filters: [{ name: 'Áudio e vídeo', extensions: ['mp4', 'webm', 'mkv', 'mov', 'm4v', 'ogv', 'mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'] }] }
    const r = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('dialog:pick', async (e, kind: unknown) => {
    trusted(e)
    const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const opts = kind === 'folder'
      ? { properties: ['openDirectory' as const] }
      : kind === 'app'
        ? { properties: ['openFile' as const], filters: [{ name: 'Aplicativos', extensions: ['exe', 'lnk', 'url'] }] }
        : { properties: ['openFile' as const] }
    const r = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? null : r.filePaths[0] ?? null
  })

  ipcMain.handle('capture:getShortcut', (e) => { trusted(e); return captureKey })
  ipcMain.handle('capture:setShortcut', (e, accel: unknown) => {
    trusted(e)
    if (typeof accel !== 'string' || !accel.trim() || accel.length > 60) throw new Error('Atalho inválido.')
    const prev = captureKey.accelerator
    const r = registerCapture(accel.trim())
    if (r.registered) winStore.save({ ...readWindowState(), captureShortcut: r.accelerator })
    if (!r.registered) return { ...registerCapture(prev), error: r.error } // keep the old one working
    return r
  })
  ipcMain.handle('capture:hide', (e) => { trusted(e); captureWin?.hide(); return true })
  ipcMain.handle('capture:show', (e) => { trusted(e); showCapture(); return true })

  ipcMain.handle('display:list', (e) => {
    trusted(e)
    return listDisplays()
  })
  ipcMain.handle('display:use', (e, id: unknown) => {
    trusted(e)
    const d = screen.getAllDisplays().find((x) => x.id === id)
    if (!d || !win) throw new Error('Monitor não encontrado.')
    winStore.save({ ...readWindowState(), preferredDisplayId: d.id, bounds: d.workArea, maximized: false })
    if (win.isMaximized()) win.unmaximize()
    win.setBounds(d.workArea)
    return listDisplays()
  })
  ipcMain.handle('shell:openExternal', (e, url: unknown) => {
    trusted(e)
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) throw new Error('Somente links http(s) são permitidos.')
    return shell.openExternal(url)
  })
  // Copy runs here so it works even when the window is not focused (the web clipboard API refuses then).
  ipcMain.handle('clipboard:write', (e, text: unknown) => {
    trusted(e)
    if (typeof text !== 'string' || text.length > 1_000_000) throw new Error('Texto inválido para copiar.')
    clipboard.writeText(text)
  })

  screen.on('display-removed', () => {
    if (win && !isVisible(win.getBounds())) win.setBounds(initialBounds({ version: 1 }))
  })

  registerCapture(readWindowState().captureShortcut ?? DEFAULT_CAPTURE_KEY)
  registerRoutineKeys()
  createWindow()
})

app.on('second-instance', () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
})
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  db?.close()
})
