import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asScript, audioWarning, blocks, clampPrefs, clock, cutList, problems, readTime, words } from '../src/widgets/shared/recording.ts'

test('script time: words at 150 per minute, punctuation is not a word', () => {
  assert.equal(words('Olá, mundo — tudo bem? 2026'), 5)
  assert.equal(readTime(Array(150).fill('palavra').join(' ')), '1 min')
  assert.equal(readTime(Array(225).fill('palavra').join(' ')), '1 min 30 s')
  assert.equal(readTime('um dois'), '1 s')
  assert.equal(readTime(Array(300).fill('a').join(' '), 100), '3 min')
})

test('blocks are paragraphs split by blank lines', () => {
  assert.deepEqual(blocks('A\nainda A\n\n\nB\n  \nC'), ['A\nainda A', 'B', 'C'])
  assert.deepEqual(blocks('   '), [])
})

test('cut list has one line per mark with the recorded time', () => {
  const t = { at: Date.UTC(2026, 11, 19, 15, 0), marks: [{ ms: 83_400, kind: 'good' as const }, { ms: 3_725_000, kind: 'retake' as const }], file: 'C:/v/a.mkv' }
  const lines = cutList(t, 'Vídeo 1').split('\n')
  assert.match(lines[0], /^Vídeo 1 · .* · C:\/v\/a\.mkv$/)
  assert.equal(lines[1], '0:01:23  Boa')
  assert.equal(lines[2], '1:02:05  Refazer')
  assert.equal(clock(-5), '0:00:00')
})

test('checklist flags no mic, a muted mic and little disk space', () => {
  assert.deepEqual(problems({ free: 100 * 1024 ** 3, mics: [{ name: 'Mic', muted: false }] }), [])
  const p = problems({ free: 2 * 1024 ** 3, mics: [{ name: 'Mic', muted: true }] }).map((x) => x.text)
  assert.equal(p.length, 2)
  assert.match(p[0], /"Mic" está mudo/)
  assert.match(p[1], /2\.0 GB/)
  assert.match(problems({ free: null, mics: [] })[0].text, /Nenhum microfone/)
})

test('audio warnings: muted, clipping, and silence only while recording', () => {
  assert.equal(audioWarning({ muted: true, db: -20 }, 0, false), 'Mudo no OBS')
  assert.match(audioWarning({ muted: false, db: -0.5 }, 0, false)!, /Estourando/)
  assert.equal(audioWarning({ muted: false, db: -80 }, 6000, false), undefined)
  assert.match(audioWarning({ muted: false, db: -80 }, 6000, true)!, /Sem som/)
  assert.equal(audioWarning({ muted: false, db: -18 }, 0, true), undefined)
})

test('prompter prefs are clamped and scripts read safely from stored data', () => {
  assert.deepEqual(clampPrefs({ speed: 99, size: -3, mirror: 'yes' as unknown as boolean }), { speed: 10, size: 0, mirror: false, record: false, width: 2 })
  assert.deepEqual(asScript(null), { body: '', prefs: undefined, takes: [] })
  assert.equal(asScript({ body: 'x', takes: 'bad' }).takes!.length, 0)
})
