import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { shell, type IpcMain, type IpcMainInvokeEvent } from 'electron'
import { MEDIA_SESSION_PS } from './media-session-script.ts'
import { spotifyUri } from './integrations.ts'

// "Música": what any player on Windows is playing (Spotify app, a browser, VertigOS itself) through the system media
// controls, plus opening Spotify links in the Spotify app. One PowerShell process, started on first use and closed
// after a minute without requests, so an idle widget costs nothing.

let ps: ChildProcessWithoutNullStreams | null = null
let buffer = ''
const waiting: ((line: string) => void)[] = []
let chain = Promise.resolve<unknown>(null)
let idle: NodeJS.Timeout | undefined

function start() {
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(MEDIA_SESSION_PS, 'utf16le').toString('base64')], { windowsHide: true })
  p.stdout.setEncoding('utf8')
  p.stdout.on('data', (d: string) => {
    buffer += d
    let i
    while ((i = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); if (line) waiting.shift()?.(line) }
  })
  p.on('exit', () => { if (ps === p) ps = null; buffer = ''; waiting.splice(0).forEach((f) => f('{"error":"A ponte de mídia fechou."}')) })
  p.on('error', () => {})
  return p
}

/** One command at a time; each gets one JSON line back. */
function ask(cmd: string, app = ''): Promise<Record<string, unknown>> {
  const run = () => new Promise<Record<string, unknown>>((resolve) => {
    clearTimeout(idle)
    ps ??= start()
    const timer = setTimeout(() => { waiting.splice(waiting.indexOf(done), 1); ps?.kill(); resolve({ error: 'O Windows demorou para responder.' }) }, 8000) // killed so later lines can't answer the wrong request
    const done = (line: string) => { clearTimeout(timer); try { resolve(JSON.parse(line)) } catch { resolve({ error: 'Resposta inválida.' }) } }
    waiting.push(done)
    ps.stdin.write(`${cmd} ${app}\n`)
    idle = setTimeout(() => { ps?.kill(); ps = null }, 60_000)
  })
  const next = chain.then(run, run)
  chain = next
  return next
}

const COMMANDS = new Set(['state', 'resend', 'toggle', 'next', 'prev', 'pause'])

export function pauseOtherPlayers() {
  if (process.platform === 'win32') return ask('pause').catch(() => null)
}

export function registerMusic(ipcMain: IpcMain, trusted: (e: IpcMainInvokeEvent) => void) {
  ipcMain.handle('music:send', (e, cmd: unknown, app: unknown) => {
    trusted(e)
    if (process.platform !== 'win32') throw new Error('O controle de música funciona no Windows.')
    if (typeof cmd !== 'string' || !COMMANDS.has(cmd)) throw new Error('Comando inválido.')
    const id = typeof app === 'string' && app.length <= 200 && !/[\r\n]/.test(app) ? app : ''
    return ask(cmd, id)
  })
  // Spotify plays in its own app (its web player needs DRM that Electron doesn't ship). Without the app: its website.
  ipcMain.handle('music:openSpotify', async (e, raw: unknown) => {
    trusted(e)
    const uri = typeof raw === 'string' ? spotifyUri(raw) : null
    if (!uri) throw new Error('Cole um link do Spotify (playlist, álbum, música, artista ou podcast).')
    try { await shell.openExternal(uri); return 'app' } catch {
      const [, type, id] = uri.split(':')
      await shell.openExternal(`https://open.spotify.com/${type}/${id}`)
      return 'web'
    }
  })
}
