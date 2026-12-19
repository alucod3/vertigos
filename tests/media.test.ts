import { test } from 'node:test'
import assert from 'node:assert/strict'
import { playerUrl } from '../src/lib/entities.ts'

test('links become the service player; unknown links stay as they are', () => {
  assert.equal(playerUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', true), 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&enablejsapi=1')
  assert.equal(playerUrl('https://youtu.be/dQw4w9WgXcQ', false), 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=0&rel=0&enablejsapi=1')
  assert.equal(playerUrl('https://www.youtube.com/live/abcdefghijk', true), 'https://www.youtube.com/embed/abcdefghijk?autoplay=1&rel=0&enablejsapi=1')
  assert.match(playerUrl('https://www.twitch.tv/gaules', true), /player\.twitch\.tv\/.*channel=gaules/)
  assert.match(playerUrl('https://www.twitch.tv/videos/123456', true), /video=v123456/)
  assert.equal(playerUrl('https://open.spotify.com/episode/x1', true), 'https://open.spotify.com/embed/episode/x1')
  assert.equal(playerUrl('https://example.com/live', true), 'https://example.com/live')
  assert.match(playerUrl('https://youtu.be/dQw4w9WgXcQ', true, 125), /&start=125$/)
  assert.match(playerUrl('https://www.twitch.tv/gaules', true, 0, 'tauri.localhost'), /parent=tauri\.localhost/)
  assert.equal(playerUrl('https://kick.com/gaules', true), 'https://player.kick.com/gaules?autoplay=true&muted=false')
  assert.equal(playerUrl('https://kick.com/gaules/videos/1a2b-3c', false), 'https://player.kick.com/video/1a2b-3c?autoplay=false&muted=false')
  assert.equal(playerUrl('https://kick.com/gaules?clip=clip_01ABC', true), 'https://player.kick.com/gaules?clip=clip_01ABC&autoplay=true&muted=false')
})

import { runSummary } from '../src/widgets/routines/logic.ts'
import { sanitize } from '../src/lib/entities.ts'
test('routines: summary names what failed; bad actions are refused', () => {
  assert.equal(runSummary({ id: 'r', name: 'Edição', results: [{ id: '1', label: 'Premiere', ok: true }, { id: '2', label: 'roteiro.docx', ok: false, error: 'Não encontrado.' }] }),
    'Edição: 1 de 2 abertos. Falhou: roteiro.docx (Não encontrado.)')
  assert.throws(() => sanitize('routines', { name: 'x', actions: [{ id: '1', kind: 'shell', target: 'rm' }] }), /Ações/)
  assert.throws(() => sanitize('routines', { name: 'x', hotkey: 'Control+A; calc' }), /Atalho/)
  assert.doesNotThrow(() => sanitize('routines', { name: 'x', hotkey: 'Control+Alt+E', actions: [{ id: '1', kind: 'script', target: 'C:\\a.bat' }] }))
})

test('kick: clips path plays; site pages are not channels', async () => {
  const { playerUrl } = await import('../src/lib/entities.ts')
  assert.match(playerUrl('https://kick.com/xqc/clips/clip_01ABC', true) ?? '', /^https:\/\/player\.kick\.com\/xqc\?clip=clip_01ABC&/)
  for (const p of ['categories', 'browse', 'following']) assert.ok(!(playerUrl(`https://kick.com/${p}`, true) ?? '').includes('player.kick.com'), p)
})
