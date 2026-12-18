import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matches, toggled, visible } from '../src/widgets/task-logic.ts'
import { fold, sanitize } from '../electron/entities.ts'
import type { Task } from '../electron/entities.ts'

const T = (p: Partial<Task>): Task => ({ id: Math.random().toString(36), createdAt: 1, updatedAt: 1, title: 't', ...p })
const today = '2026-12-18'

test('"Hoje" shows overdue and due today, and keeps what was finished today', () => {
  assert.equal(matches(T({ due: '2026-12-17' }), 'today', today), true)
  assert.equal(matches(T({ due: today }), 'today', today), true)
  assert.equal(matches(T({ due: '2026-12-19' }), 'today', today), false)
  assert.equal(matches(T({}), 'today', today), false)
  assert.equal(matches(T({ done: true, doneAt: Date.parse('2026-12-18T15:00') }), 'today', today), true)
  assert.equal(matches(T({ done: true, doneAt: Date.parse('2026-12-10T15:00') }), 'today', today), false)
})

test('open tasks sort by due date, then priority; done go last', () => {
  const list = visible([
    T({ title: 'sem prazo' }),
    T({ title: 'done', done: true, doneAt: 5 }),
    T({ title: 'amanhã', due: '2026-12-19' }),
    T({ title: 'atrasada', due: '2026-12-01' }),
    T({ title: 'hoje alta', due: today, priority: 3 }),
    T({ title: 'hoje baixa', due: today, priority: 1 }),
  ], 'all', today)
  assert.deepEqual(list.map((t) => t.title), ['atrasada', 'hoje alta', 'hoje baixa', 'amanhã', 'sem prazo'])
})

test('toggling sets and clears the completion time', () => {
  const done = toggled(T({}))
  assert.equal(done.done, true)
  assert.ok(done.doneAt)
  const undone = toggled(T({ done: true, doneAt: 9 }))
  assert.deepEqual(undone, { done: false, doneAt: undefined })
})

test('accent-insensitive folding and shortcut kinds are enforced', () => {
  assert.equal(fold('Ação Rápida'), 'acao rapida')
  assert.throws(() => sanitize('shortcuts', { name: 'x', target: 'y', kind: 'exe' }))
  assert.deepEqual(sanitize('shortcuts', { name: 'x', target: 'https://a.com', kind: 'url', extra: 1 }), { name: 'x', target: 'https://a.com', kind: 'url' })
})
