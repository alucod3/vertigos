import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { findHandy, spotifyUri } from '../electron/integrations.ts'
import { nearestSize } from '../src/state/layoutEdit.ts'
import { defaultState, normalizeState } from '../src/state/model.ts'

test('Spotify links become app URIs; anything else is refused', () => {
  assert.equal(spotifyUri('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'), 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')
  assert.equal(spotifyUri('https://open.spotify.com/intl-pt/album/4aawyAB9vmqN3uQ7FjRGTy'), 'spotify:album:4aawyAB9vmqN3uQ7FjRGTy')
  assert.equal(spotifyUri('spotify:track:11dFghVXANMlKmJXsNCbNl'), 'spotify:track:11dFghVXANMlKmJXsNCbNl')
  assert.equal(spotifyUri('https://evil.example/playlist/37i9dQZF1DXcBWIGoYBM5M'), null)
  assert.equal(spotifyUri('spotify:playlist:abc" & calc'), null)
})

test('Handy is found where its installer puts it, per-user first', () => {
  const env = { LOCALAPPDATA: 'C:\\U\\AppData\\Local', ProgramFiles: 'C:\\Program Files' }
  const at = (...ok: string[]) => (p: string) => ok.includes(p)
  const local = path.join(env.LOCALAPPDATA, 'Handy', 'handy.exe'), global = path.join(env.ProgramFiles, 'Handy', 'handy.exe')
  assert.equal(findHandy(env, at(local, global)), local)
  assert.equal(findHandy(env, at(global)), global)
  assert.equal(findHandy(env, at()), null)
})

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

test("Handy's shortcuts are read from its settings and shown in Portuguese", async () => {
  const { handyBindings } = await import('../electron/integrations.ts')
  const json = JSON.stringify({ settings: { bindings: { transcribe: { current_binding: 'ctrl+space' }, cancel: { current_binding: 'escape' }, transcribe_with_post_process: { current_binding: 'ctrl+shift+space' } } } })
  assert.deepEqual(handyBindings(json), { transcribe: 'Ctrl+Espaço', cancel: 'Esc', postProcess: 'Ctrl+Shift+Espaço' })
  assert.equal(handyBindings('not json'), null)
  assert.equal(handyBindings('{}'), null)
})
