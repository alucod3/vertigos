import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, ENTITY_NAMES, fold, isEntity, sanitize, searchText, type Entity, type NoteVersion, type SearchHit } from './entities.ts'

// Versioned migrations: index + 1 is the schema version (PRAGMA user_version). Never edit a shipped entry; append.
export const MIGRATIONS = [
  `CREATE TABLE records (
     id TEXT PRIMARY KEY,
     entity TEXT NOT NULL,
     data TEXT NOT NULL,
     search TEXT NOT NULL DEFAULT '',
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER
   );
   CREATE INDEX records_entity ON records(entity, deleted_at);
   CREATE TABLE note_history (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     note_id TEXT NOT NULL,
     title TEXT NOT NULL,
     body TEXT NOT NULL,
     saved_at INTEGER NOT NULL
   );
   CREATE INDEX note_history_note ON note_history(note_id, saved_at);
   CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);`,
]

const HISTORY_EVERY_MS = 5 * 60 * 1000 // a note version is kept at most every 5 min while editing
const HISTORY_KEEP = 50
const TRASH_DAYS = 30
const BACKUPS_KEEP = 7

export type OpenResult = { recovered?: 'backup' | 'fresh'; problem?: string }
type Row = { id: string; entity: string; data: string; created_at: number; updated_at: number }

const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
const toRecord = (r: Row) => ({ ...JSON.parse(r.data), id: r.id, createdAt: r.created_at, updatedAt: r.updated_at })
const today = () => new Date().toISOString().slice(0, 10)

export function openDb(file: string, backupsDir = path.join(path.dirname(file), 'backups')) {
  const opened: OpenResult = {}
  let db!: DatabaseSync

  function connect() {
    const d = new DatabaseSync(file)
    try {
      d.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;')
    } catch (e) {
      d.close() // otherwise Windows keeps the file locked and it cannot be set aside
      throw e
    }
    return d
  }

  // Integrity: a damaged file is set aside and the newest backup takes its place.
  try {
    db = connect()
    const ok = (db.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check

    if (ok !== 'ok') throw new Error(ok)
  } catch (e) {
    try { db?.close() } catch {}
    opened.problem = `Banco de dados danificado: ${(e as Error).message}`
    const stamp = Date.now()
    for (const ext of ['', '-wal', '-shm']) if (fs.existsSync(file + ext)) fs.renameSync(file + ext, `${file}.corrupt-${stamp}${ext}`)
    const latest = listBackups()[0]
    if (latest) fs.copyFileSync(path.join(backupsDir, latest), file)
    opened.recovered = latest ? 'backup' : 'fresh'
    db = connect()
  }

  function listBackups() {
    if (!fs.existsSync(backupsDir)) return []
    return fs.readdirSync(backupsDir).filter((f) => /^vertigos-.*\.db$/.test(f)).sort().reverse()
  }

  /** One consistent snapshot per day (VACUUM INTO), keeping the last 7. */
  function backup(label = today()) {
    fs.mkdirSync(backupsDir, { recursive: true })
    const target = path.join(backupsDir, `vertigos-${label}.db`)
    if (fs.existsSync(target)) return target
    db.prepare('VACUUM INTO ?').run(target)
    for (const old of listBackups().slice(BACKUPS_KEEP)) fs.rmSync(path.join(backupsDir, old), { force: true })
    return target
  }

  function migrate() {
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
    if (version > MIGRATIONS.length) throw new Error(`Banco criado por uma versão mais nova do VertigOS (v${version}).`)
    if (version > 0 && version < MIGRATIONS.length) backup(`${today()}-pre-v${MIGRATIONS.length}`)
    for (let v = version; v < MIGRATIONS.length; v++) {
      db.exec('BEGIN')
      try {
        db.exec(MIGRATIONS[v])
        db.exec(`PRAGMA user_version = ${v + 1}`)
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    }
  }

  migrate()
  db.prepare('DELETE FROM records WHERE deleted_at IS NOT NULL AND deleted_at < ?').run(Date.now() - TRASH_DAYS * 86400_000)

  function check(entity: unknown): asserts entity is Entity {
    if (!isEntity(entity)) throw new Error('Tipo de registro desconhecido.')
  }

  function getRow(id: string) {
    return db.prepare('SELECT id, entity, data, created_at, updated_at FROM records WHERE id = ?').get(id) as Row | undefined
  }

  const api = {
    opened,
    backup,
    listBackups,
    /** Consistent copy to any path (used before a restore). */
    backupTo(target: string) { db.prepare('VACUUM INTO ?').run(target) },

    list(entity: unknown) {
      check(entity)
      const rows = db.prepare('SELECT id, entity, data, created_at, updated_at FROM records WHERE entity = ? AND deleted_at IS NULL ORDER BY created_at').all(entity) as Row[]
      return rows.map(toRecord)
    },

    /** Insert or update. Returns the stored record only after the write committed. */
    upsert(entity: unknown, raw: unknown) {
      check(entity)
      const id = typeof (raw as { id?: unknown })?.id === 'string' ? (raw as { id: string }).id : newId(entity.slice(0, 2))
      if (id.length > 100) throw new Error('Id inválido.')
      const data = sanitize(entity, raw)
      const now = Date.now()
      const existing = getRow(id)
      if (existing && existing.entity !== entity) throw new Error('Id pertence a outro tipo de registro.')
      db.exec('BEGIN')
      try {
        if (existing) {
          if (entity === 'notes') keepHistory(id, JSON.parse(existing.data), data, existing.updated_at, now)
          db.prepare('UPDATE records SET data = ?, search = ?, updated_at = ?, deleted_at = NULL WHERE id = ?').run(JSON.stringify(data), searchText(entity, data), now, id)
        } else {
          db.prepare('INSERT INTO records (id, entity, data, search, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, entity, JSON.stringify(data), searchText(entity, data), now, now)
        }
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
      return toRecord(getRow(id)!)
    },

    /** Soft delete: kept in the trash for 30 days, so undo is always possible. */
    remove(entity: unknown, id: unknown) {
      check(entity)
      if (typeof id !== 'string') throw new Error('Id inválido.')
      db.prepare('UPDATE records SET deleted_at = ? WHERE id = ? AND entity = ?').run(Date.now(), id, entity)
      return true
    },

    restore(entity: unknown, id: unknown) {
      check(entity)
      if (typeof id !== 'string') throw new Error('Id inválido.')
      db.prepare('UPDATE records SET deleted_at = NULL WHERE id = ? AND entity = ?').run(id, entity)
      const row = getRow(id)
      return row ? toRecord(row) : null
    },

    get(id: string) {
      const row = getRow(id)
      return row ? { entity: row.entity as Entity, record: toRecord(row) } : null
    },

    /** Every word must appear (accent- and case-insensitive). Up to 6 hits per type, newest first. */
    search(q: unknown): SearchHit[] {
      if (typeof q !== 'string') return []
      const words = fold(q).split(/\s+/).filter(Boolean).slice(0, 8)
      if (!words.length) return []
      const where = words.map(() => "search LIKE ? ESCAPE '\\'").join(' AND ')
      const params = words.map((w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
      const rows = db.prepare(`SELECT id, entity, data, created_at, updated_at FROM records WHERE deleted_at IS NULL AND ${where} ORDER BY updated_at DESC LIMIT 200`).all(...params) as Row[]
      const per = new Map<string, number>()
      const hits: SearchHit[] = []
      for (const r of rows) {
        const n = per.get(r.entity) ?? 0
        if (n >= 6 || !isEntity(r.entity)) continue
        per.set(r.entity, n + 1)
        hits.push({ entity: r.entity, id: r.id, ...describe(r.entity, JSON.parse(r.data)) })
      }
      return hits.sort((a, b) => ENTITY_NAMES.indexOf(a.entity) - ENTITY_NAMES.indexOf(b.entity))
    },

    history(noteId: unknown): NoteVersion[] {
      if (typeof noteId !== 'string') return []
      return (db.prepare('SELECT id, title, body, saved_at AS savedAt FROM note_history WHERE note_id = ? ORDER BY saved_at DESC').all(noteId) as NoteVersion[])
    },

    kvGet(key: string): unknown {
      const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined
      return row ? JSON.parse(row.value) : null
    },

    kvSet(key: string, value: unknown) {
      db.prepare('INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
        .run(key, JSON.stringify(value), Date.now())
    },

    /** For the diagnostics panel: no record content, only counts and health. */
    stats() {
      const counts = Object.fromEntries((db.prepare('SELECT entity, count(*) n FROM records WHERE deleted_at IS NULL GROUP BY entity').all() as { entity: string; n: number }[]).map((x) => [x.entity, x.n]))
      const trash = (db.prepare('SELECT count(*) n FROM records WHERE deleted_at IS NOT NULL').get() as { n: number }).n
      const integrity = (db.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check
      const schema = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
      return { counts, trash, integrity, schema, sizeBytes: fs.statSync(file).size }
    },

    close() { db.close() },
  }

  /** Saves the previous version of a note when enough time has passed since the last saved version. */
  function keepHistory(noteId: string, prev: Record<string, unknown>, next: Record<string, unknown>, prevUpdatedAt: number, now: number) {
    const prevBody = String(prev.body ?? '')
    const prevTitle = String(prev.title ?? '')
    if (prevBody === String(next.body ?? '') && prevTitle === String(next.title ?? '')) return
    if (!prevBody.trim() && !prevTitle.trim()) return
    const last = db.prepare('SELECT saved_at FROM note_history WHERE note_id = ? ORDER BY saved_at DESC LIMIT 1').get(noteId) as { saved_at: number } | undefined
    if (last && now - last.saved_at < HISTORY_EVERY_MS && now - prevUpdatedAt < HISTORY_EVERY_MS) return
    db.prepare('INSERT INTO note_history (note_id, title, body, saved_at) VALUES (?, ?, ?, ?)').run(noteId, prevTitle, prevBody, prevUpdatedAt)
    db.prepare('DELETE FROM note_history WHERE note_id = ? AND id NOT IN (SELECT id FROM note_history WHERE note_id = ? ORDER BY saved_at DESC LIMIT ?)').run(noteId, noteId, HISTORY_KEEP)
  }

  return api
}

export type Db = ReturnType<typeof openDb>
