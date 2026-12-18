import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNow } from '../lib/useNow.ts'
import { Button, IconButton } from '../components/ui.tsx'
import * as T from './timer-logic.ts'
import type { WidgetProps } from './registry.ts'

const MODES: { id: T.TimerMode; label: string }[] = [
  { id: 'timer', label: 'Timer' },
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'stopwatch', label: 'Cronômetro' },
]
const PRESETS = [5, 10, 15, 25, 45, 60]

export default function TimerWidget({ w, set }: WidgetProps) {
  const s = w.settings as T.TimerSettings
  const mode = s.mode ?? 'timer'
  const isRunning = T.running(s)
  const now = useNow(isRunning ? (mode === 'stopwatch' ? 100 : 1000) : 0)
  const [custom, setCustom] = useState('')

  const left = T.remaining(s, now)
  useEffect(() => {
    if (mode !== 'stopwatch' && s.endAt && left === 0) set(T.complete(s))
  }, [left, mode, s, set])

  const display = mode === 'stopwatch' ? stopwatch(T.elapsedMs(s, now)) : T.format(left)
  const progress = mode === 'stopwatch' ? 0 : 1 - left / T.total(s)
  const toggle = () => set(isRunning ? T.pause(s, Date.now()) : T.start(s, Date.now()))

  const status =
    s.done && !isRunning
      ? mode === 'pomodoro' ? (s.phase === 'break' ? 'Foco concluído. Hora da pausa.' : 'Pausa concluída. Pronto para focar.') : 'Tempo esgotado.'
      : mode === 'pomodoro' ? (s.phase === 'break' ? 'Pausa · 5 min' : 'Foco · 25 min') : ''

  return (
    <div
      className="flex h-full flex-col gap-3 px-4 py-3"
      onKeyDown={(e) => {
        if (e.key === ' ' && e.target === e.currentTarget) { e.preventDefault(); toggle() }
      }}
    >
      <div role="radiogroup" aria-label="Modo" className="flex gap-1 rounded-lg bg-s1 p-0.5">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={mode === m.id}
            disabled={isRunning}
            onClick={() => set({ ...T.reset(), mode: m.id, phase: 'work' })}
            className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${mode === m.id ? 'bg-s3 text-fg' : 'text-muted hover:text-fg'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center">
        <div
          aria-live="polite"
          className={`font-semibold tabular-nums tracking-tight text-[2.8rem] leading-none ${s.done && !isRunning ? 'text-accent' : ''}`}
        >
          {display}
        </div>
        <div className="mt-2 h-4 text-xs text-muted">{status}</div>
        {mode !== 'stopwatch' && (
          <div className="mt-3 h-1 w-full max-w-60 overflow-hidden rounded-full bg-s3">
            <div className="h-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
      </div>

      {mode === 'timer' && !isRunning && (
        <div className="flex flex-wrap items-center gap-1">
          {PRESETS.map((m) => (
            <button
              key={m}
              onClick={() => set({ ...T.reset(), duration: m * 60 })}
              className={`rounded-md border px-2 py-0.5 text-xs tabular-nums ${(s.duration ?? 25 * 60) === m * 60 && s.left == null ? 'border-accent text-fg' : 'border-line text-muted hover:text-fg'}`}
            >
              {m}m
            </button>
          ))}
          <form
            className="ml-auto"
            onSubmit={(e) => {
              e.preventDefault()
              const m = Number(custom.replace(',', '.'))
              if (m > 0 && m <= 24 * 60) { set({ ...T.reset(), duration: Math.round(m * 60) }); setCustom('') }
            }}
          >
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              inputMode="decimal"
              placeholder="min"
              aria-label="Minutos personalizados (Enter para aplicar)"
              className="w-14 rounded-md border border-line bg-s1 px-2 py-0.5 text-xs focus:border-accent focus:outline-none"
            />
          </form>
        </div>
      )}

      <div className="flex items-center justify-center gap-2">
        <IconButton label="Zerar" onClick={() => set(T.reset())}>
          <RotateCcw size={16} />
        </IconButton>
        <Button variant="primary" onClick={toggle} className="min-w-28">
          {isRunning ? <Pause size={16} /> : <Play size={16} />}
          {isRunning ? 'Pausar' : left < T.total(s) || (mode === 'stopwatch' && (s.swAcc ?? 0) > 0) ? 'Continuar' : 'Iniciar'}
        </Button>
      </div>
    </div>
  )
}

function stopwatch(ms: number) {
  return `${T.format(Math.floor(ms / 1000))}.${Math.floor((ms % 1000) / 100)}`
}
