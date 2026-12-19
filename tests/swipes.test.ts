import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyText, filterSwipes, parseTags, topTags } from '../src/widgets/creativehub/logic.ts'
import type { Swipe } from '../src/lib/entities.ts'
import { defaultState, reduce } from '../src/state/model.ts'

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

