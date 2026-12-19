import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../src/widgets/timer/logic.ts'

test('countdown uses wall-clock time, so it keeps counting while the app is closed', () => {
  const s = { mode: 'timer' as const, duration: 600, ...T.start({ mode: 'timer', duration: 600 }, 0) }
  assert.equal(T.remaining(s, 0), 600)
  assert.equal(T.remaining(s, 125_000), 475) // "app closed" for ~2 min
  assert.equal(T.remaining(s, 10_000_000), 0)
})

test('pause keeps the remaining time; resume continues from it', () => {
  let s: T.TimerSettings = { mode: 'timer', duration: 60 }
  s = { ...s, ...T.start(s, 0) }
  s = { ...s, ...T.pause(s, 20_000) }
  assert.equal(T.remaining(s, 999_999), 40)
  s = { ...s, ...T.start(s, 100_000) }
  assert.equal(T.remaining(s, 110_000), 30)
})

test('pomodoro flips phase on completion and is ready, not running', () => {
  const s: T.TimerSettings = { mode: 'pomodoro', phase: 'work' }
  const next = { ...s, ...T.complete(s) }
  assert.equal(next.phase, 'break')
  assert.equal(T.running(next), false)
  assert.equal(T.remaining(next, 0), 5 * 60)
})

test('stopwatch accumulates across pauses', () => {
  let s: T.TimerSettings = { mode: 'stopwatch' }
  s = { ...s, ...T.start(s, 1000) }
  s = { ...s, ...T.pause(s, 3500) }
  s = { ...s, ...T.start(s, 10_000) }
  assert.equal(T.elapsedMs(s, 11_000), 3500)
})

test('format', () => {
  assert.equal(T.format(65), '01:05')
  assert.equal(T.format(3725), '1:02:05')
})
