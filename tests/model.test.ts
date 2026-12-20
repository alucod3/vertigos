import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeWorkspace, defaultState, normalizeState, reduce, templateFor, widget, type AppState } from '../src/state/model.ts'

const run = (s: AppState, ...actions: Parameters<typeof reduce>[1][]) => actions.reduce(reduce, s)

test('layouts are independent copies: editing the workspace never changes a saved layout', () => {
  let s = run(defaultState(), { type: 'layout/save', name: 'A', id: 'L1' })
  const pad = activeWorkspace(s).widgets.find((w) => w.type === 'capture')!
  s = run(s, { type: 'widget/settings', id: pad.id, patch: { text: 'changed' } }, { type: 'widget/remove', id: activeWorkspace(s).widgets[0].id })
  const layout = s.layouts[0]
  assert.equal(layout.widgets.length, 5)
  assert.equal(layout.widgets.some((w) => w.settings.text === 'changed'), false)
  // and ids never collide between layout and workspace
  const wsIds = new Set(activeWorkspace(s).widgets.map((w) => w.id))
  assert.ok(layout.widgets.every((w) => !wsIds.has(w.id)))
})

test('applying a layout copies it in, and later edits leave the layout intact', () => {
  let s = run(defaultState(), { type: 'layout/save', name: 'Home', id: 'L1' }, { type: 'workspace/activate', id: 'media' }, { type: 'layout/apply', id: 'L1' })
  assert.equal(activeWorkspace(s).widgets.length, 5)
  assert.equal(activeWorkspace(s).layoutId, 'L1')
  s = run(s, { type: 'widget/remove', id: activeWorkspace(s).widgets[0].id })
  assert.equal(s.layouts[0].widgets.length, 5)
})

test('any tab can be deleted, built-in too, but the last one stays; active falls back', () => {
  let s = run(defaultState(), { type: 'workspace/delete', id: 'home' })
  assert.equal(s.workspaces.length, 4)
  assert.equal(s.activeWorkspaceId, 'work')
  s = run(s, { type: 'workspace/create', name: 'Video', id: 'v' }, { type: 'workspace/delete', id: 'v' })
  assert.equal(s.workspaces.length, 4)
  for (const w of [...s.workspaces]) s = run(s, { type: 'workspace/delete', id: w.id })
  assert.equal(s.workspaces.length, 1)
})

test('tabs move to a new position and duplicate as independent copies', () => {
  let s = run(defaultState(), { type: 'workspace/move', id: 'media', to: 0 })
  assert.deepEqual(s.workspaces.map((w) => w.id), ['media', 'home', 'work', 'creative', 'recording'])
  s = run(s, { type: 'workspace/move', id: 'media', to: 99 })
  assert.equal(s.workspaces.at(-1)!.id, 'media')
  s = run(s, { type: 'workspace/duplicate', id: 'home', newId: 'h2' })
  const [a, b] = [s.workspaces.find((w) => w.id === 'home')!, s.workspaces.find((w) => w.id === 'h2')!]
  assert.equal(s.workspaces.findIndex((w) => w.id === 'h2'), 1)
  assert.equal(b.widgets.length, a.widgets.length)
  assert.ok(b.widgets.every((w) => !a.widgets.some((x) => x.id === w.id)))
  assert.equal(s.activeWorkspaceId, 'h2')
})

test('templates: new installs get a Gravação tab; creating from a template fills and installs it', () => {
  const s0 = defaultState()
  assert.deepEqual(s0.workspaces.map((w) => w.name), ['Início', 'Trabalho', 'Criação', 'Gravação', 'Mídia'])
  assert.deepEqual(s0.workspaces.find((w) => w.id === 'recording')!.widgets.map((w) => w.type), ['teleprompter', 'obs', 'camera', 'timer'])
  let s = run({ ...s0, prefs: { ...s0.prefs, removed: ['music', 'livechat'] } }, { type: 'workspace/create', name: '', id: 'l', template: 'live' })
  const live = s.workspaces.find((w) => w.id === 'l')!
  assert.equal(live.name, 'Live')
  assert.equal(live.icon, 'radio')
  assert.ok(live.widgets.some((w) => w.type === 'livechat'))
  assert.deepEqual(s.prefs.removed, ['music'])
  // widgets never overlap
  const cells = new Set<string>()
  for (const w of live.widgets) for (let x = w.x; x < w.x + w.w; x++) for (let y = w.y; y < w.y + w.h; y++) { assert.ok(!cells.has(`${x},${y}`)); cells.add(`${x},${y}`) }
  s = run(s, { type: 'workspace/create', name: 'Vazia', id: 'v' }, { type: 'workspace/template', id: 'v', template: 'research' })
  assert.deepEqual(s.workspaces.find((w) => w.id === 'v')!.widgets.map((w) => w.type), ['feeds', 'obsidian', 'notes', 'quickaccess'])
  assert.equal(s.workspaces.find((w) => w.id === 'v')!.name, 'Vazia')
})

test('a template keeps the widgets a tab already had, hidden ones included', () => {
  const hidden = { ...widget('notes'), hidden: true }
  let s = defaultState()
  s = { ...s, workspaces: s.workspaces.map((w) => (w.id === 'media' ? { ...w, widgets: [hidden] } : w)) }
  s = run(s, { type: 'workspace/template', id: 'media', template: 'house' })
  const ws = s.workspaces.find((w) => w.id === 'media')!
  assert.ok(ws.widgets.some((w) => w.id === hidden.id && w.hidden))
  assert.equal(ws.widgets.length, 5)
})

test('a tab name suggests its template, accents and case ignored', () => {
  assert.equal(templateFor('Gravação de vídeos')?.id, 'recording')
  assert.equal(templateFor('LIVE na twitch')?.id, 'live')
  assert.equal(templateFor('Estudos')?.id, 'research')
  assert.equal(templateFor('Xyz'), undefined)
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
