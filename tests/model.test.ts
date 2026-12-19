import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeWorkspace, defaultState, normalizeState, reduce, widget, type AppState } from '../src/state/model.ts'

const run = (s: AppState, ...actions: Parameters<typeof reduce>[1][]) => actions.reduce(reduce, s)

test('layouts are independent copies: editing the workspace never changes a saved layout', () => {
  let s = run(defaultState(), { type: 'layout/save', name: 'A', id: 'L1' })
  const pad = activeWorkspace(s).widgets.find((w) => w.type === 'capture')!
  s = run(s, { type: 'widget/settings', id: pad.id, patch: { text: 'changed' } }, { type: 'widget/remove', id: activeWorkspace(s).widgets[0].id })
  const layout = s.layouts[0]
  assert.equal(layout.widgets.length, 4)
  assert.equal(layout.widgets.some((w) => w.settings.text === 'changed'), false)
  // and ids never collide between layout and workspace
  const wsIds = new Set(activeWorkspace(s).widgets.map((w) => w.id))
  assert.ok(layout.widgets.every((w) => !wsIds.has(w.id)))
})

test('applying a layout copies it in, and later edits leave the layout intact', () => {
  let s = run(defaultState(), { type: 'layout/save', name: 'Home', id: 'L1' }, { type: 'workspace/activate', id: 'media' }, { type: 'layout/apply', id: 'L1' })
  assert.equal(activeWorkspace(s).widgets.length, 4)
  assert.equal(activeWorkspace(s).layoutId, 'L1')
  s = run(s, { type: 'widget/remove', id: activeWorkspace(s).widgets[0].id })
  assert.equal(s.layouts[0].widgets.length, 4)
})

test('built-in workspaces cannot be deleted; custom ones can, and active falls back', () => {
  let s = run(defaultState(), { type: 'workspace/delete', id: 'home' })
  assert.equal(s.workspaces.length, 5)
  s = run(s, { type: 'workspace/create', name: 'Video', id: 'v' })
  assert.equal(s.activeWorkspaceId, 'v')
  s = run(s, { type: 'workspace/delete', id: 'v' })
  assert.equal(s.workspaces.length, 5)
  assert.equal(s.activeWorkspaceId, 'home')
})

test('move, duplicate and hide act on the right widget', () => {
  const a = widget('clock'), b = widget('timer', { x: 2 }), c = widget('scratchpad', { y: 5 })
  let s = defaultState()
  s = { ...s, workspaces: s.workspaces.map((w) => (w.id === 'home' ? { ...w, widgets: [a, b, c] } : w)) }
  s = run(s, { type: 'widget/layout', items: [{ id: c.id, x: 2, y: 0, w: 2, h: 5 }, { id: b.id, x: 2, y: 5, w: 2, h: 5 }] })
  assert.deepEqual(activeWorkspace(s).widgets.map((w) => [w.x, w.y]), [[0, 0], [2, 5], [2, 0]])
  s = run(s, { type: 'widget/duplicate', id: a.id })
  const ws = activeWorkspace(s).widgets
  assert.equal(ws.length, 4)
  assert.equal(ws[1].type, 'clock')
  assert.notEqual(ws[1].id, a.id)
  assert.deepEqual([ws[1].x, ws[1].y], [0, 5]) // first free cell
  s = run(s, { type: 'widget/update', id: b.id, patch: { hidden: true } })
  assert.equal(activeWorkspace(s).widgets.find((w) => w.id === b.id)!.hidden, true)
})

test('widget edits reach the workspace that owns the widget, even when another is active', () => {
  let s = defaultState()
  const workPad = s.workspaces.find((w) => w.id === 'work')!.widgets[1]
  s = run(s, { type: 'widget/settings', id: workPad.id, patch: { text: 'x' } })
  assert.equal(s.workspaces.find((w) => w.id === 'work')!.widgets[1].settings.text, 'x')
})

test('normalizeState recovers what it can from damaged data and keeps unknown widget types', () => {
  assert.deepEqual(normalizeState(null).workspaces.map((w) => w.id), defaultState().workspaces.map((w) => w.id))
  const s = normalizeState({
    activeWorkspaceId: 'gone',
    workspaces: [{ id: 'x', name: 'X', widgets: [{ type: 'future-widget', size: 'huge', settings: { a: 1 } }, 'junk', { noType: true }] }],
    prefs: { accent: 'red', scale: 9 },
  })
  assert.equal(s.activeWorkspaceId, 'x')
  assert.equal(s.workspaces[0].widgets.length, 1)
  assert.equal(s.workspaces[0].widgets[0].type, 'future-widget')
  assert.deepEqual([s.workspaces[0].widgets[0].w, s.workspaces[0].widgets[0].h], [2, 5])
  assert.deepEqual(s.workspaces[0].widgets[0].settings, { a: 1 })
  assert.equal(s.prefs.scale, 1.5)
  assert.equal(s.prefs.accent, defaultState().prefs.accent)
})

test('state survives a JSON round trip unchanged', () => {
  const s = run(defaultState(), { type: 'layout/save', name: 'A' }, { type: 'onboarding/done' })
  const json = (v: unknown) => JSON.parse(JSON.stringify(v))
  assert.deepEqual(json(normalizeState(json(s))), json(s))
})

test('copies (layouts, duplicates) keep the setup but not a running timer', () => {
  let s = defaultState()
  const timer = s.workspaces.find((w) => w.id === 'work')!.widgets[0]
  s = run(s, { type: 'widget/settings', id: timer.id, patch: { duration: 600, _endAt: 123, _done: false } }, { type: 'workspace/activate', id: 'work' })
  s = run(s, { type: 'layout/save', name: 'L', id: 'L' }, { type: 'widget/duplicate', id: timer.id })
  assert.deepEqual(s.layouts[0].widgets[0].settings, { duration: 600 })
  assert.deepEqual(activeWorkspace(s).widgets[1].settings, { duration: 600 })
  assert.equal(activeWorkspace(s).widgets[0].settings._endAt, 123) // the original keeps running
})
