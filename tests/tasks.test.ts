import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matches, toggled, visible } from '../src/widgets/shared/task-logic.ts'
import { fold, sanitize } from '../src/lib/entities.ts'
import type { Task } from '../src/lib/entities.ts'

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

import { nextDue, nextOccurrence } from '../src/widgets/shared/task-logic.ts'

test('repeating tasks: next date is after today and never drifts', () => {
  assert.equal(nextDue('2026-12-18', 'daily', '2026-12-18'), '2026-12-19')
  assert.equal(nextDue('2026-12-10', 'daily', '2026-12-18'), '2026-12-19', 'overdue comes back tomorrow')
  assert.equal(nextDue('2026-12-18', 'weekdays', '2026-12-18'), '2026-12-21', 'Friday → Monday')
  assert.equal(nextDue('2026-12-18', 'weekly', '2026-12-18'), '2026-12-25')
  assert.equal(nextDue('2026-01-31', 'monthly', '2026-01-31'), '2026-02-28')
  assert.equal(nextDue('2026-01-31', 'monthly', '2026-02-28'), '2026-03-31')
})

test('next occurrence keeps the task and resets the checklist', () => {
  const n = nextOccurrence({ id: 'a', createdAt: 0, updatedAt: 0, title: 'Relatório', repeat: 'weekly', due: '2026-12-18', done: true, checklist: [{ id: 'c', text: 'x', done: true }] }, '2026-12-18')
  assert.deepEqual([n.title, n.due, n.repeat, n.checklist?.[0].done, 'done' in n], ['Relatório', '2026-12-25', 'weekly', false, false])
})
