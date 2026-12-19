import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeWorkspace, cloneWidget, defaultState, normalizeState, reduce, takeScratchpads, widget, type Action, type AppState } from '../src/state/model.ts'

const run = (s: AppState, ...actions: Action[]) => actions.reduce(reduce, s)
// What store.tsx `undoable` does: remember before/after of one action, undo later.
const act = (s: AppState, a: Action) => ({ before: s, after: reduce(s, a) })

test('undo brings back a removed widget and keeps a later change to another widget', () => {
  const s0 = defaultState()
  const [clock, capture] = activeWorkspace(s0).widgets
  const { before, after } = act(s0, { type: 'widget/remove', id: clock.id })
  const later = run(after, { type: 'widget/settings', id: capture.id, patch: { x: 1 } }, { type: 'workspace/activate', id: 'work' })
  const s = reduce(later, { type: 'undo', before, after })
  const home = s.workspaces.find((w) => w.id === 'home')!
  assert.equal(home.widgets[0].id, clock.id) // back in its old position
  assert.equal(home.widgets.find((w) => w.id === capture.id)!.settings.x, 1) // later change kept
  assert.equal(s.activeWorkspaceId, 'work') // later workspace switch kept
})

test('undo of a deleted workspace puts it back at the same position', () => {
  const s0 = run(defaultState(), { type: 'workspace/create', name: 'A', id: 'a' }, { type: 'workspace/create', name: 'B', id: 'b' }, { type: 'workspace/activate', id: 'a' })
  const pos = s0.workspaces.findIndex((w) => w.id === 'a')
  const { before, after } = act(s0, { type: 'workspace/delete', id: 'a' })
  const later = run(after, { type: 'workspace/rename', id: 'b', name: 'B2' })
  const s = reduce(later, { type: 'undo', before, after })
  assert.equal(s.workspaces.findIndex((w) => w.id === 'a'), pos)
  assert.equal(s.workspaces.find((w) => w.id === 'b')!.name, 'B2')
  assert.equal(s.activeWorkspaceId, 'a')
})

test('takeScratchpads returns every scratchpad text, once per text', () => {
  let s = defaultState()
  const pad = widget('scratchpad', { title: 'Ideias', settings: { text: 'olá' } })
  const empty = widget('scratchpad')
  s = { ...s, workspaces: s.workspaces.map((w) => (w.id === 'home' ? { ...w, widgets: [...w.widgets, pad, empty] } : w)) }
  s = run(s, { type: 'layout/save', name: 'L' }) // layout keeps a copy of the same text
  const { texts } = takeScratchpads(s)
  assert.equal(texts.length, 4) // every widget listed so all can be removed
  assert.deepEqual(texts.filter((t) => t.text.trim()).map((t) => [t.widgetId, t.title, t.text]), [[pad.id, 'Ideias', 'olá']])
  assert.deepEqual(takeScratchpads(defaultState()).texts, [])
})

test('cloneWidget drops every "_" key and keeps the rest', () => {
  const w = widget('anything', { settings: { a: 1, _run: 2, _endAt: 3 } })
  const c = cloneWidget(w)
  assert.notEqual(c.id, w.id)
  assert.deepEqual(c.settings, { a: 1 })
  assert.equal(w.settings._run, 2) // original untouched
})

test('normalizeState renames old timer keys once, only for timers', () => {
  const raw = { ...defaultState(), workspaces: [{ id: 'x', name: 'X', widgets: [
    { id: 't', type: 'timer', settings: { duration: 60, endAt: 5, left: 4, swStart: 3, swAcc: 2, done: true } },
    { id: 'o', type: 'other', settings: { endAt: 5, yt: 'x' } },
    { id: 'm', type: 'music', settings: { yt: 'https://youtu.be/a', playlists: [] } },
  ] }] }
  const s = normalizeState(raw)
  assert.deepEqual(s.workspaces[0].widgets[2].settings, { _yt: 'https://youtu.be/a', playlists: [] }) // music keeps what was playing
  assert.deepEqual(s.workspaces[0].widgets[0].settings, { duration: 60, _endAt: 5, _left: 4, _swStart: 3, _swAcc: 2, _done: true })
  assert.deepEqual(s.workspaces[0].widgets[1].settings, { endAt: 5, yt: 'x' })
  assert.deepEqual(normalizeState(s).workspaces[0].widgets[0].settings, s.workspaces[0].widgets[0].settings) // idempotent
})

test('prefs.removed follows the manifest id rule', () => {
  const s = normalizeState({ ...defaultState(), prefs: { ...defaultState().prefs, removed: ['abc2', 'A', '../x', 'a', 'music'] } })
  assert.deepEqual(s.prefs.removed, ['abc2', 'music'])
})
