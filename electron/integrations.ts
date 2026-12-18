import fs from 'node:fs'
import path from 'node:path'

// Pure helpers for the Música and Ditado modules (no Electron), so they can be tested on their own.

/** open.spotify.com/{playlist|album|track|artist|show|episode}/{id} or spotify:{type}:{id} → spotify:{type}:{id}. */
export function spotifyUri(raw: string): string | null {
  const m = raw.trim().match(/^(?:https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(playlist|album|track|artist|show|episode)[/:]([A-Za-z0-9]{10,40})(?:[?#].*)?$/)
  return m ? `spotify:${m[1]}:${m[2]}` : null
}

/** Where Handy's installer puts it (per-user first, then for all users). */
export function findHandy(env = process.env, exists = fs.existsSync): string | null {
  const dirs = [env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Handy'), env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'Handy'), env.ProgramFiles && path.join(env.ProgramFiles, 'Handy')]
  for (const d of dirs) if (d && exists(path.join(d, 'handy.exe'))) return path.join(d, 'handy.exe')
  return null
}

/** Handy's data folder (settings_store.json, history.db). */
export const handyDataDir = (env = process.env) => (env.APPDATA ? path.join(env.APPDATA, 'com.pais.handy') : null)

/** "ctrl+shift+space" → "Ctrl+Shift+Espaço". */
export const prettyKey = (k: string) => k.split('+').map((p) => ({ ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', space: 'Espaço', escape: 'Esc', super: 'Win', meta: 'Win' })[p.toLowerCase()] ?? (p.length === 1 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1))).join('+')

/** Handy's own shortcuts, read from its settings (null when it has none or the format is not the expected one). */
export function handyBindings(json: string): { transcribe?: string; cancel?: string; postProcess?: string } | null {
  try {
    const s = JSON.parse(json)
    const b = (s.settings ?? s).bindings as Record<string, { current_binding?: unknown }> | undefined
    if (!b || typeof b !== 'object') return null
    const get = (id: string) => (typeof b[id]?.current_binding === 'string' ? prettyKey(b[id].current_binding as string) : undefined)
    return { transcribe: get('transcribe'), cancel: get('cancel'), postProcess: get('transcribe_with_post_process') }
  } catch { return null }
}
