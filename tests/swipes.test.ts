import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { copyText, filterSwipes, parseTags, topTags } from '../src/widgets/swipe-logic.ts'
import { openDb } from '../electron/db.ts'
import type { Swipe } from '../electron/entities.ts'
import { defaultState, normalizeState, NEWS_LEVEL, reduce } from '../src/state/model.ts'

let n = 0
const S = (p: Partial<Swipe>): Swipe => ({ id: `s${n++}`, createdAt: n, updatedAt: n, category: 'hooks', ...p })

test('filter: category, tag, favourites and accent-free words combine; favourites first', () => {
  const items = [
    S({ title: 'Ninguém te conta isso', category: 'hooks', tags: ['curiosidade'] }),
    S({ title: 'Headline de dor', category: 'headlines', tags: ['dor'] }),
    S({ title: 'Ângulo do inimigo comum', category: 'angles', favorite: true }),
    S({ content: 'você está perdendo dinheiro', category: 'hooks', tags: ['dor'], favorite: true }),
  ]
  assert.equal(filterSwipes(items, { q: 'ninguem' }).length, 1)
  assert.equal(filterSwipes(items, { q: 'angulos' })[0].title, 'Ângulo do inimigo comum') // category label is searchable
  assert.deepEqual(filterSwipes(items, { q: '', category: 'hooks' }).map((s) => s.favorite ?? false), [true, false])
  assert.equal(filterSwipes(items, { q: '', tag: 'dor', category: 'hooks' }).length, 1)
  assert.equal(filterSwipes(items, { q: '', favorites: true }).length, 2)
})

test('tags are normalised and ranked by use', () => {
  assert.deepEqual(parseTags('#Dor, curiosidade ,, dor\nProva'), ['dor', 'curiosidade', 'prova'])
  assert.deepEqual(topTags([S({ tags: ['a', 'b'] }), S({ tags: ['b'] })]), ['b', 'a'])
})

test('copy uses the content, or the title when there is no content', () => {
  assert.equal(copyText({ title: 'T', content: 'C' }), 'C')
  assert.equal(copyText({ title: 'T', content: '  ' }), 'T')
})

test('database: swipes need a known category and http(s) links; category label is searchable', () => {
  const db = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vertigos-sw-')), 'v.db'))
  assert.throws(() => db.upsert('swipes', { title: 'x' }), /obrigatório/)
  assert.throws(() => db.upsert('swipes', { category: 'memes' }), /Categoria/)
  assert.throws(() => db.upsert('swipes', { category: 'hooks', links: [{ id: '1', label: 'x', url: 'javascript:alert(1)' }] }), /http/)
  db.upsert('swipes', { category: 'angles', title: 'Inimigo comum', tags: ['dor'] })
  assert.equal(db.search('angulos inimigo').length, 1)
  assert.equal(db.search('dor')[0].entity, 'swipes')
  db.close()
})

test('news notice: shown to existing users, not to new ones, gone once seen', () => {
  assert.equal(defaultState().newsSeen, NEWS_LEVEL)
  const old = normalizeState({ ...defaultState(), newsSeen: undefined, onboarded: true })
  assert.equal(old.newsSeen, 0)
  assert.equal(reduce(old, { type: 'news/seen' }).newsSeen, NEWS_LEVEL)
  assert.equal(reduce({ ...old, onboarded: false }, { type: 'onboarding/done' }).newsSeen, NEWS_LEVEL)
})
