import fs from 'node:fs'
import path from 'node:path'

// shortcut: Phase 1 keeps app state in one JSON file; Phase 2 moves it to SQLite with versioned migrations.
export const MAX_STATE_BYTES = 5 * 1024 * 1024

export type LoadResult = {
  state: unknown
  source: 'main' | 'backup' | 'fresh'
  /** Set when the main file existed but could not be read. */
  problem?: string
}

/** Writes via temp file + fsync + rename, so a crash mid-write never leaves a half-written file. */
export function writeAtomic(file: string, data: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  const fd = fs.openSync(tmp, 'w')
  try {
    fs.writeSync(fd, data)
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  fs.renameSync(tmp, file)
}

export function createStore(dir: string, name = 'state') {
  const file = path.join(dir, `${name}.json`)
  const backup = path.join(dir, `${name}.backup.json`)

  function readJson(p: string): unknown {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  }

  function load(): LoadResult {
    if (!fs.existsSync(file)) {
      return fs.existsSync(backup) ? tryBackup('O arquivo principal não existe.') : { state: null, source: 'fresh' }
    }
    try {
      return { state: readJson(file), source: 'main' }
    } catch (e) {
      // Keep the broken file for diagnosis instead of overwriting it on the next save.
      try { fs.copyFileSync(file, path.join(dir, `${name}.corrupt-${Date.now()}.json`)) } catch {}
      return tryBackup(`Arquivo principal ilegível: ${(e as Error).message}`)
    }
  }

  function tryBackup(problem: string): LoadResult {
    try {
      return { state: readJson(backup), source: 'backup', problem }
    } catch {
      return { state: null, source: 'fresh', problem }
    }
  }

  function save(state: unknown): { ok: true; savedAt: number } {
    validate(state)
    const data = JSON.stringify(state)
    if (Buffer.byteLength(data) > MAX_STATE_BYTES) throw new Error('Estado maior que o limite de 5 MB.')
    // The last good file becomes the backup before it is replaced.
    if (fs.existsSync(file)) {
      try { readJson(file); fs.copyFileSync(file, backup) } catch {}
    }
    writeAtomic(file, data)
    return { ok: true, savedAt: Date.now() }
  }

  return { load, save, file, backup }
}

/** Trust boundary: the renderer must send a plain versioned object. */
export function validate(state: unknown): asserts state is { version: number } {
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Estado inválido: esperado um objeto.')
  if (typeof (state as { version?: unknown }).version !== 'number') throw new Error('Estado inválido: sem versão.')
}
