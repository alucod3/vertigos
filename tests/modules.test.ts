import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nearestSize } from '../src/state/layoutEdit.ts'
import { defaultState, normalizeState } from '../src/state/model.ts'

test('resizing snaps to the nearest size', () => {
  assert.equal(nearestSize(9), 'sm')
  assert.equal(nearestSize(20), 'md')
  assert.equal(nearestSize(30), 'lg')
  assert.equal(nearestSize(45), 'xl')
  assert.equal(nearestSize(80), 'fill')
})

test('modules and themes: new installs start lean, older saves keep everything, bad values are dropped', () => {
  assert.deepEqual(defaultState().prefs.removed, ['whatsapp', 'telegram', 'music', 'dictation'])
  const old = normalizeState({ ...defaultState(), prefs: { accent: '#7c8cff', scale: 1, reduceMotion: false, fit: true } })
  assert.deepEqual(old.prefs.removed, [])
  assert.equal(old.prefs.theme, 'dark')
  const bad = normalizeState({ ...defaultState(), prefs: { ...defaultState().prefs, theme: 'neon', removed: ['music', 'music', 7, '../x'] } })
  assert.equal(bad.prefs.theme, 'dark')
  assert.deepEqual(bad.prefs.removed, ['music'])
})
