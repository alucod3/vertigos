import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bento, sectionSize } from '../src/components/bento.ts'

const W = (id: string, size: 'sm' | 'md' | 'lg' | 'xl' | 'fill', span: 1 | 2 = 1, collapsed = false) => ({ id, size, span, collapsed })

test('two columns: bands split sections; half-width widgets go to the lighter column in order', () => {
  const s = bento([W('clock', 'sm', 2), W('tasks', 'fill'), W('a', 'md'), W('b', 'md'), W('media', 'lg', 2), W('c', 'md')], 2)
  assert.deepEqual(s.map((x) => x.kind), ['band', 'cols', 'band', 'cols'])
  const cols = (s[1] as { columns: { id: string }[][] }).columns.map((c) => c.map((w) => w.id))
  assert.deepEqual(cols, [['tasks'], ['a', 'b']])
})

test('one column keeps everything in order', () => {
  const s = bento([W('a', 'md', 2), W('b', 'sm')], 1)
  assert.equal(s.length, 1)
})

test('small and collapsed widgets keep their height; others grow', () => {
  assert.equal(sectionSize({ kind: 'band', item: W('clock', 'sm', 2) }).grow, 0)
  assert.equal(sectionSize({ kind: 'band', item: W('x', 'lg', 2, true) }).grow, 0)
  const s = sectionSize({ kind: 'cols', columns: [[W('a', 'sm'), W('b', 'md')], [W('c', 'lg')]] })
  assert.equal(s.grow, 27)
  assert.equal(s.min, 10 + 9 + 0.75)
})
