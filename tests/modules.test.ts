import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState, freeSpot, normalizeState, reduce, widget } from '../src/state/model.ts'

test('grid: saves from before 0.6 are laid out in order; new widgets take the first free cell', () => {
  const s = normalizeState({ workspaces: [{ id: 'a', name: 'A', widgets: [
    { id: 'c', type: 'clock', size: 'sm', span: 2 }, { id: 't', type: 'tasks', size: 'lg', span: 1 }, { id: 'q', type: 'quickaccess', size: 'md', span: 1 },
  ] }] })
  const cell = (id: string) => { const w = s.workspaces[0].widgets.find((x) => x.id === id)!; return [w.x, w.y, w.w, w.h] }
  assert.deepEqual(cell('c'), [0, 0, 4, 3])
  assert.deepEqual(cell('t'), [0, 3, 2, 8])
  assert.deepEqual(cell('q'), [2, 3, 2, 5])
  // Cells already saved are kept as they are.
  assert.deepEqual(normalizeState(s).workspaces[0].widgets.map((w) => [w.x, w.y]), [[0, 0], [0, 3], [2, 3]])
  // The gap under the 5-row widget is the first free 2-column cell.
  assert.deepEqual(freeSpot(s.workspaces[0].widgets, 2, 2), { x: 2, y: 8 })
  const added = reduce({ ...s, activeWorkspaceId: 'a' }, { type: 'widget/add', widget: widget('timer', { size: 'md' }) })
  const t = added.workspaces[0].widgets.at(-1)!
  assert.deepEqual([t.x, t.y, t.w, t.h], [2, 8, 2, 5])
  // A drag writes back the cells; a collapsed widget keeps its own height.
  const c = reduce(reduce(s, { type: 'widget/update', id: 't', patch: { collapsed: true } }), { type: 'widget/layout', items: [{ id: 't', x: 2, y: 0, w: 2, h: 1 }] })
  assert.deepEqual(cell.call(null, 't'), [0, 3, 2, 8])
  const moved = c.workspaces[0].widgets.find((x) => x.id === 't')!
  assert.deepEqual([moved.x, moved.y, moved.w, moved.h], [2, 0, 2, 8])
})

test('modules and themes: new installs start lean, older saves keep everything, bad values are dropped', () => {
  assert.deepEqual(defaultState().prefs.removed, ['whatsapp', 'telegram', 'dictation'])
  // nothing a new install shows starts hidden
  for (const w of defaultState().workspaces.flatMap((x) => x.widgets)) assert.ok(!defaultState().prefs.removed.includes(w.type), w.type)
  const old = normalizeState({ ...defaultState(), prefs: { accent: '#7c8cff', scale: 1, reduceMotion: false, fit: true } })
  assert.deepEqual(old.prefs.removed, [])
  assert.equal(old.prefs.theme, 'dark')
  const bad = normalizeState({ ...defaultState(), prefs: { ...defaultState().prefs, theme: 'neon', removed: ['music', 'music', 7, '../x'] } })
  assert.equal(bad.prefs.theme, 'dark')
  assert.deepEqual(bad.prefs.removed, ['music'])
})

test('one broken cell moves only that widget; the rest of the layout stays', async () => {
  const { normalizeState } = await import('../src/state/model.ts')
  const s = normalizeState({ workspaces: [{ id: 'm', name: 'M', widgets: [
    { id: 'p', type: 'clock', x: 2, y: 20, w: 2, h: 3 },
    { id: 'q', type: 'tasks', x: 0, y: 0, w: 2, h: 5 },
    { id: 'r', type: 'notes', x: 1.5, y: 0, w: 2, h: 3 },
  ] }] })
  const c = Object.fromEntries(s.workspaces.find((w) => w.id === 'm')!.widgets.map((w) => [w.id, [w.x, w.y]]))
  assert.deepEqual(c.p, [2, 20])
  assert.deepEqual(c.q, [0, 0])
  assert.deepEqual(c.r, [2, 0])
})
