import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS, openDb } from '../electron/db.ts'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vertigos-db-'))

test('upsert, list, soft delete and restore', () => {
  const db = openDb(path.join(tmp(), 'v.db'))
  const t = db.upsert('tasks', { title: 'Editar VSL', priority: 2 })
  assert.equal(t.title, 'Editar VSL')
  assert.ok(t.id && t.createdAt)
  db.upsert('tasks', { ...t, done: true })
  assert.equal(db.list('tasks')[0].done, true)
  db.remove('tasks', t.id)
  assert.equal(db.list('tasks').length, 0)
  db.restore('tasks', t.id)
  assert.equal(db.list('tasks').length, 1)
  db.close()
})

test('validation rejects bad input and drops unknown fields', () => {
  const db = openDb(path.join(tmp(), 'v.db'))
  assert.throws(() => db.upsert('tasks', { title: '  ' }), /obrigatório/)
  assert.throws(() => db.upsert('tasks', { title: 'x', priority: 'high' }), /número/)
  assert.throws(() => db.upsert('nope', { title: 'x' }), /desconhecido/)
  assert.throws(() => db.upsert('shortcuts', { name: 'x', target: 'calc', kind: 'script' }), /inválido/)
  const n = db.upsert('notes', { body: 'oi', evil: 'DROP TABLE records' })
  assert.equal('evil' in n, false)
  db.close()
})

test('an id cannot be reused across record types', () => {
  const db = openDb(path.join(tmp(), 'v.db'))
  const n = db.upsert('notes', { body: 'x' })
  assert.throws(() => db.upsert('tasks', { id: n.id, title: 'y' }), /outro tipo/)
  db.close()
})

test('search ignores accents and case, needs every word, escapes wildcards', () => {
  const db = openDb(path.join(tmp(), 'v.db'))
  db.upsert('notes', { title: 'Ângulos de venda', body: 'Promessa de AÇÃO rápida' })
  db.upsert('tasks', { title: 'Revisar acao do anúncio' })
  db.upsert('inbox', { text: '100% de conversão' })
  assert.deepEqual(db.search('acao').map((h) => h.entity).sort(), ['notes', 'tasks'])
  assert.equal(db.search('angulos promessa').length, 1)
  assert.equal(db.search('angulos inexistente').length, 0)
  assert.equal(db.search('100%').length, 1)
  assert.equal(db.search('_').length, 0) // wildcards are literal
  db.close()
})

test('note history keeps the previous version and can be read back', () => {
  const db = openDb(path.join(tmp(), 'v.db'))
  const n = db.upsert('notes', { title: 'Hook', body: 'v1' })
  db.upsert('notes', { ...n, body: 'v2' })
  const h = db.history(n.id)
  assert.equal(h.length, 1)
  assert.equal(h[0].body, 'v1')
  db.upsert('notes', { ...n, body: 'v3' }) // within 5 minutes: no new version
  assert.equal(db.history(n.id).length, 1)
  db.close()
})

test('migrations are versioned and reopening is idempotent', () => {
  const file = path.join(tmp(), 'v.db')
  openDb(file).close()
  const db = openDb(file)
  const raw = new DatabaseSync(file)
  assert.equal((raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, MIGRATIONS.length)
  raw.close()
  db.close()
})

test('a database from a newer app version is refused, not overwritten', () => {
  const file = path.join(tmp(), 'v.db')
  openDb(file).close()
  const raw = new DatabaseSync(file)
  raw.exec(`PRAGMA user_version = ${MIGRATIONS.length + 5}`)
  raw.close()
  assert.throws(() => openDb(file), /mais nova/)
})

test('daily backup is a readable copy; a corrupt database is replaced by it', () => {
  const dir = tmp()
  const file = path.join(dir, 'v.db')
  let db = openDb(file)
  db.upsert('notes', { body: 'importante' })
  db.backup()
  db.close()
  fs.writeFileSync(file, Buffer.alloc(8192, 7)) // garbage over the main file
  for (const ext of ['-wal', '-shm']) fs.rmSync(file + ext, { force: true })
  db = openDb(file)
  assert.equal(db.opened.recovered, 'backup')
  assert.equal(db.list('notes')[0].body, 'importante')
  assert.ok(fs.readdirSync(dir).some((f) => f.includes('corrupt')))
  db.close()
})

test('kv round trip', () => {
  const db = openDb(path.join(tmp(), 'v.db'))
  assert.equal(db.kvGet('app_state'), null)
  db.kvSet('app_state', { version: 1 })
  assert.deepEqual(db.kvGet('app_state'), { version: 1 })
  db.close()
})
