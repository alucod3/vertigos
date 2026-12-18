// Timer state lives in widget settings as wall-clock timestamps, so it survives
// workspace switches, restarts and crashes without anything ticking in the background.

export type TimerMode = 'timer' | 'pomodoro' | 'stopwatch'
export type TimerSettings = {
  mode?: TimerMode
  duration?: number // seconds, timer mode
  phase?: 'work' | 'break'
  endAt?: number | null
  left?: number | null // seconds remaining while paused
  swStart?: number | null
  swAcc?: number // ms accumulated by the stopwatch
  done?: boolean
}

export const POMODORO = { work: 25 * 60, break: 5 * 60 }

export const total = (s: TimerSettings) =>
  s.mode === 'pomodoro' ? POMODORO[s.phase ?? 'work'] : s.duration ?? 25 * 60

export const remaining = (s: TimerSettings, now: number) =>
  s.endAt ? Math.max(0, Math.ceil((s.endAt - now) / 1000)) : s.left ?? total(s)

export const running = (s: TimerSettings) => (s.mode === 'stopwatch' ? !!s.swStart : !!s.endAt)

export const elapsedMs = (s: TimerSettings, now: number) => (s.swAcc ?? 0) + (s.swStart ? now - s.swStart : 0)

export function start(s: TimerSettings, now: number): TimerSettings {
  if (s.mode === 'stopwatch') return { swStart: now }
  return { endAt: now + remaining(s, now) * 1000, left: null, done: false }
}

export function pause(s: TimerSettings, now: number): TimerSettings {
  if (s.mode === 'stopwatch') return { swStart: null, swAcc: elapsedMs(s, now) }
  return { endAt: null, left: remaining(s, now) }
}

export const reset = (): TimerSettings => ({ endAt: null, left: null, done: false, swStart: null, swAcc: 0 })

/** Called when a countdown reaches zero. Pomodoro flips to the next phase, ready but not started. */
export function complete(s: TimerSettings): TimerSettings {
  const next: TimerSettings = { endAt: null, left: null, done: true }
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
