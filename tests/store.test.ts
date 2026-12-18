import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createStore } from '../electron/store.ts'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vertigos-'))

test('fresh dir loads as fresh; save then load round-trips', () => {
  const s = createStore(tmp())
  assert.equal(s.load().source, 'fresh')
  s.save({ version: 1, a: 1 })
  assert.deepEqual(s.load(), { state: { version: 1, a: 1 }, source: 'main' })
})

test('a corrupt main file falls back to the last good backup and is kept for diagnosis', () => {
  const dir = tmp()
  const s = createStore(dir)
  s.save({ version: 1, n: 1 })
  s.save({ version: 1, n: 2 }) // n:1 becomes the backup
  fs.writeFileSync(s.file, '{"version":1,"n":') // simulated crash mid-write by some other tool
  const r = s.load()
  assert.equal(r.source, 'backup')
  assert.deepEqual(r.state, { version: 1, n: 1 })
  assert.ok(r.problem)
  assert.ok(fs.readdirSync(dir).some((f) => f.includes('corrupt')))
})

test('saving over a corrupt main file does not replace the good backup with garbage', () => {
  const s = createStore(tmp())
  s.save({ version: 1, n: 1 })
  s.save({ version: 1, n: 2 })
  fs.writeFileSync(s.file, 'garbage')
  s.save({ version: 1, n: 3 })
  assert.deepEqual(JSON.parse(fs.readFileSync(s.backup, 'utf8')), { version: 1, n: 1 })
})

test('invalid payloads are rejected and nothing is written', () => {
  const s = createStore(tmp())
  for (const bad of [null, [], 'x', 42, { noVersion: true }]) assert.throws(() => s.save(bad))
  assert.throws(() => s.save({ version: 1, big: 'x'.repeat(6 * 1024 * 1024) }), /limite/)
  assert.equal(fs.existsSync(s.file), false)
})

test('no temp file is left behind after a save', () => {
  const dir = tmp()
  createStore(dir).save({ version: 1 })
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), [])
})
