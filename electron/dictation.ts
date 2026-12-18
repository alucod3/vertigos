import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { shell, type IpcMain, type IpcMainInvokeEvent } from 'electron'
import { findHandy, handyBindings, handyDataDir } from './integrations.ts'

// Função "Ditado": voice to text in any program, through Handy (github.com/cjpais/Handy, MIT), installed by the user.
// Handy owns the global shortcut (Ctrl+Espaço by default), records, transcribes on this computer and pastes where the
// cursor is. VertigOS starts it hidden, shows its state and shortcuts, and reads its history. Handy's files are
// only ever read, never written.

export const HANDY_RELEASES = 'https://github.com/cjpais/Handy/releases/latest'

const isRunning = () => new Promise<boolean>((resolve) => {
  execFile('tasklist', ['/FI', 'IMAGENAME eq handy.exe', '/NH', '/FO', 'CSV'], { windowsHide: true }, (err, out) => resolve(!err && /"handy\.exe"/i.test(out)))
})

function launch(args: string[]) {
  const exe = findHandy()
  if (!exe) throw new Error('O Handy não está instalado.')
  const p = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true })
  p.on('error', () => {})
  p.unref()
}

export function registerDictation(ipcMain: IpcMain, trusted: (e: IpcMainInvokeEvent) => void) {
  ipcMain.handle('dictation:status', async (e) => {
    trusted(e)
    if (process.platform !== 'win32' || !findHandy()) return { installed: false, running: false, bindings: null }
    const dir = handyDataDir()
    let bindings = null
    try { bindings = dir ? handyBindings(fs.readFileSync(path.join(dir, 'settings_store.json'), 'utf8')) : null } catch {}
    return { installed: true, running: await isRunning(), bindings }
  })
  // With the function installed, VertigOS keeps Handy running, hidden (its tray icon stays, so it can always be closed).
  ipcMain.handle('dictation:ensure', async (e) => {
    trusted(e)
    if (process.platform !== 'win32' || !findHandy() || (await isRunning())) return false
    launch(['--start-hidden'])
    return true
  })
  // Handy's own window: models, language, shortcuts (a second launch brings the running one forward).
  ipcMain.handle('dictation:openHandy', (e) => { trusted(e); launch([]); return true })
  ipcMain.handle('dictation:history', (e, limit: unknown) => {
    trusted(e)
    const dir = handyDataDir()
    const file = dir && path.join(dir, 'history.db')
    if (!file || !fs.existsSync(file)) return []
    const n = Math.max(1, Math.min(50, Number(limit) || 10))
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      return db.prepare('SELECT id, timestamp, transcription_text AS text, post_processed_text AS post FROM transcription_history ORDER BY id DESC LIMIT ?').all(n)
        .map((r) => ({ id: Number(r.id), at: Number(r.timestamp) * (Number(r.timestamp) < 1e12 ? 1000 : 1), text: String(r.post || r.text || '') }))
    } catch { return [] } finally { db.close() }
  })
  ipcMain.handle('dictation:install', async (e) => { trusted(e); await shell.openExternal(HANDY_RELEASES) })
}
