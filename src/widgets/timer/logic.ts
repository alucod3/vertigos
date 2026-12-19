// Timer state lives in widget settings as wall-clock timestamps, so it survives
// workspace switches, restarts and crashes without anything ticking in the background. Keys starting with "_" are
// the run itself: duplicates and saved layouts get the setup (mode, duration, task), never the run.

export type TimerMode = 'timer' | 'pomodoro' | 'stopwatch'
export type TimerSettings = {
  mode?: TimerMode
  duration?: number // seconds, timer mode
  phase?: 'work' | 'break'
  _endAt?: number | null
  _left?: number | null // seconds remaining while paused
  _swStart?: number | null
  _swAcc?: number // ms accumulated by the stopwatch
  _done?: boolean
}

export const POMODORO = { work: 25 * 60, break: 5 * 60 }

export const total = (s: TimerSettings) =>
  s.mode === 'pomodoro' ? POMODORO[s.phase ?? 'work'] : s.duration ?? 25 * 60

export const remaining = (s: TimerSettings, now: number) =>
  s._endAt ? Math.max(0, Math.ceil((s._endAt - now) / 1000)) : s._left ?? total(s)

export const running = (s: TimerSettings) => (s.mode === 'stopwatch' ? !!s._swStart : !!s._endAt)

export const elapsedMs = (s: TimerSettings, now: number) => (s._swAcc ?? 0) + (s._swStart ? now - s._swStart : 0)

export function start(s: TimerSettings, now: number): TimerSettings {
  if (s.mode === 'stopwatch') return { _swStart: now }
  return { _endAt: now + remaining(s, now) * 1000, _left: null, _done: false }
}

export function pause(s: TimerSettings, now: number): TimerSettings {
  if (s.mode === 'stopwatch') return { _swStart: null, _swAcc: elapsedMs(s, now) }
  return { _endAt: null, _left: remaining(s, now) }
}

export const reset = (): TimerSettings => ({ _endAt: null, _left: null, _done: false, _swStart: null, _swAcc: 0 })

/** Called when a countdown reaches zero. Pomodoro flips to the next phase, ready but not started. */
export function complete(s: TimerSettings): TimerSettings {
  const next: TimerSettings = { _endAt: null, _left: null, _done: true }
  if (s.mode === 'pomodoro') next.phase = s.phase === 'break' ? 'work' : 'break'
  return next
}

export function format(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const sec = totalSeconds % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
