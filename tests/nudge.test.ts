import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nudgeLayout } from '../src/components/nudge.ts'

const L = () => [
  { i: 'clock', x: 0, y: 0, w: 2, h: 4 },
  { i: 'tasks', x: 2, y: 0, w: 2, h: 8 },
  { i: 'capture', x: 0, y: 8, w: 4, h: 3 },
  { i: 'quick', x: 2, y: 11, w: 2, h: 8 },
]
const at = (l: { i: string; x: number; y: number; w: number; h: number }[], id: string) => { const c = l.find((x) => x.i === id)!; return [c.x, c.y, c.w, c.h] }

test('keyboard moves: down and up swap with the neighbour; sideways and sizes stay on the grid', () => {
  const down = nudgeLayout(L(), 'capture', 'down', 4)
  assert.deepEqual(at(down, 'quick'), [2, 8, 2, 8])
  assert.deepEqual(at(down, 'capture'), [0, 16, 4, 3])
  const up = nudgeLayout(down, 'capture', 'up', 4)
  assert.ok(at(up, 'capture')[1] < at(up, 'quick')[1], 'capture back above quick')
  assert.deepEqual(at(nudgeLayout(L(), 'clock', 'right', 4), 'clock').slice(0, 1), [1])
  assert.deepEqual(at(nudgeLayout(L(), 'clock', 'wider', 4), 'clock'), [0, 0, 3, 4])
  assert.deepEqual(at(nudgeLayout(L(), 'tasks', 'wider', 4), 'tasks'), [2, 0, 2, 8]) // already at the edge
  assert.deepEqual(at(nudgeLayout(L(), 'clock', 'shorter', 4), 'clock'), [0, 0, 2, 3])
  assert.deepEqual(at(nudgeLayout(L(), 'tasks', { width: 4 }, 4), 'tasks')[2], 4)
  // Never overlapping afterwards.
  for (const l of [down, up]) for (const a of l) for (const b of l) if (a !== b) assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${a.i} overlaps ${b.i}`)
})
