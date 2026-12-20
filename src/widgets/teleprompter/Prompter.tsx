import { Circle, ExternalLink, FlipHorizontal2, Maximize, Minus, Pause, Play, Plus, Square, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { NativeApi } from '../sdk.ts'
import { blocks, clampPrefs, clock, MARK_LABEL, readTime, SIZES, WIDTHS, type Mark, type MarkKind, type PrompterPrefs, type Script, type Take } from '../shared/recording.ts'

type Props = {
  title: string
  script: Script
  onPrefs: (p: PrompterPrefs) => void
  /** Saves a take (marks and, when recorded with OBS, the file). Rejects if it was not saved. */
  onTake: (t: Take) => Promise<void>
  onClose: () => void
  obs?: NativeApi['obs']
  onPopOut?: () => void
  fullscreen?: boolean
}

/** Where the eyes rest, as a fraction of the height (near the top, close to the lens). */
const LINE = 0.3

/**
 * The reading view. Space starts (after 3-2-1) and pauses; ↑/↓ speed; ←/→ previous/next block; +/− letter size;
 * M and X mark the recording (good / retake); Esc stops. With "Gravar junto", starting starts the OBS recording,
 * pausing pauses it and stopping stops it.
 */
export function Prompter({ title, script, onPrefs, onTake, onClose, obs, onPopOut, fullscreen }: Props) {
  const [prefs, setPrefsState] = useState(() => clampPrefs(script.prefs))
  const setPrefs = (p: Partial<PrompterPrefs>) => { const next = clampPrefs({ ...prefs, ...p }); setPrefsState(next); onPrefs(next) }
  const [playing, setPlaying] = useState(false)
  const [count, setCount] = useState<number>()
  const [started, setStarted] = useState(false)
  const [recording, setRecording] = useState(false)
  const [marks, setMarks] = useState<Mark[]>([])
  const [flash, setFlash] = useState<string>()
  const [error, setError] = useState<string>()
  const [elapsed, setElapsed] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const pos = useRef(0)
  // Local clock of recorded time (pauses excluded), for marks without OBS and for the badge.
  const timer = useRef({ base: 0, since: 0 })
  const now = () => timer.current.base + (timer.current.since ? performance.now() - timer.current.since : 0)
  const at = useRef(0)
  const cancelled = useRef(false)

  const fontRem = SIZES[prefs.size]
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 14

  useEffect(() => { root.current?.focus() }, [])

  // Leaving mid-take (another tab, the widget removed): finish it like Esc, so the marks are kept and OBS does not
  // keep recording with nobody reading.
  const live = useRef({ started, recording, marks, onTake, obs })
  live.current = { started, recording, marks, onTake, obs }
  useEffect(() => () => {
    cancelled.current = true
    const { started: s, recording: r, marks: m, onTake: save, obs: o } = live.current
    if (!s) return
    const keep = (file?: string) => { if (m.length || file) save({ at: at.current, marks: m, file }).catch(() => {}) }
    if (r && o) o.act('StopRecord').then((res) => keep(typeof res?.outputPath === 'string' ? res.outputPath : undefined), () => keep())
    else keep()
  }, [])

  // Smooth scroll while playing: speed 1–10 → about 0.15 × letter size per step, in px/s.
  useEffect(() => {
    if (!playing) return
    const el = scroller.current!
    pos.current = el.scrollTop
    let last = performance.now(), raf = 0
    const step = (t: number) => {
      pos.current += ((t - last) / 1000) * prefs.speed * fontRem * rem * 0.15
      last = t
      el.scrollTop = pos.current
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) setPlaying(false)
      else raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing, prefs.speed, fontRem, rem])

  // Badge clock.
  useEffect(() => {
    if (!started) return
    const t = setInterval(() => setElapsed(now()), 500)
    return () => clearInterval(t)
  }, [started])

  const say = (text: string) => { setFlash(text); setTimeout(() => setFlash((f) => (f === text ? undefined : f)), 1200) }

  const begin = useCallback(async () => {
    setError(undefined)
    cancelled.current = false
    for (const n of [3, 2, 1]) {
      setCount(n)
      await new Promise((r) => setTimeout(r, 1000))
      if (cancelled.current) return
    }
    setCount(undefined)
    if (prefs.record && obs) {
      try { await obs.act('StartRecord'); setRecording(true) } catch (e) { setError(`OBS não começou a gravar: ${e instanceof Error ? e.message : e}`); return }
    }
    at.current = Date.now()
    timer.current = { base: 0, since: performance.now() }
    setStarted(true)
    setPlaying(true)
  }, [prefs.record, obs])

  const toggle = async () => {
    if (count !== undefined) return
    if (!started) return void begin()
    if (playing) {
      setPlaying(false)
      timer.current = { base: now(), since: 0 }
      if (recording) await obs!.act('PauseRecord').catch((e) => setError(`OBS não pausou: ${e?.message ?? e}`))
    } else {
      if (recording) await obs!.act('ResumeRecord').catch((e) => setError(`OBS não retomou: ${e?.message ?? e}`))
      timer.current = { base: timer.current.base, since: performance.now() }
      setPlaying(true)
    }
  }

  const mark = async (kind: MarkKind) => {
    if (!started) return
    let ms = Math.round(now())
    if (recording) ms = await obs!.status().then((s) => s.recordMs, () => ms)
    setMarks((m) => [...m, { ms, kind }])
    say(`${MARK_LABEL[kind]} · ${clock(ms)}`)
  }

  const stop = async () => {
    cancelled.current = true
    setPlaying(false)
    setCount(undefined)
    let file: string | undefined
    if (recording) {
      const r = await obs!.act('StopRecord').catch((e) => { setError(`OBS não parou: ${e?.message ?? e}`); return null })
      if (!r) return
      file = typeof r.outputPath === 'string' ? r.outputPath : undefined
      setRecording(false)
    }
    if (started && (marks.length || file)) {
      try { await onTake({ at: at.current, marks, file }) } catch (e) { setError(`Marcações não salvas: ${e instanceof Error ? e.message : e}`); return }
    }
    setStarted(false)
    live.current.started = false
    onClose()
  }

  const jump = (dir: 1 | -1) => {
    const el = scroller.current!
    const line = el.scrollTop + el.clientHeight * LINE
    const tops = [...el.querySelectorAll<HTMLElement>('[data-block]')].map((b) => b.offsetTop)
    const target = dir > 0 ? tops.find((t) => t > line + 4) : [...tops].reverse().find((t) => t < line - 4)
    if (target !== undefined) { el.scrollTo({ top: target - el.clientHeight * LINE, behavior: 'smooth' }); pos.current = target - el.clientHeight * LINE }
  }

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key
    if (k === ' ') void toggle()
    else if (k === 'ArrowUp') setPrefs({ speed: prefs.speed + 1 })
    else if (k === 'ArrowDown') setPrefs({ speed: prefs.speed - 1 })
    else if (k === 'ArrowRight') jump(1)
    else if (k === 'ArrowLeft') jump(-1)
    else if (k === '+' || k === '=') setPrefs({ size: prefs.size + 1 })
    else if (k === '-') setPrefs({ size: prefs.size - 1 })
    else if (k === 'm' || k === 'M') void mark('good')
    else if (k === 'x' || k === 'X') void mark('retake')
    else if (k === 'Escape') void stop()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const paras = blocks(script.body)
  const bar = 'flex items-center gap-1 rounded-lg bg-black/60 px-1.5 py-1 backdrop-blur'
  const btn = 'grid size-8 place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40'

  return (
    <div ref={root} tabIndex={0} onKeyDown={onKey} aria-label={`Teleprompter: ${title}`} className="group/p relative h-full w-full overflow-hidden bg-black text-white outline-none [container-type:size]">
      <div ref={scroller} onWheel={() => { if (playing) void toggle() }} className="h-full overflow-y-auto [scrollbar-width:none]">
        <div
          className="mx-auto px-6 font-semibold leading-[1.35]"
          style={{ fontSize: `${fontRem}rem`, maxWidth: `${WIDTHS[prefs.width]}ch`, paddingTop: `${LINE * 100}cqh`, paddingBottom: '75cqh', transform: prefs.mirror ? 'scaleX(-1)' : undefined }}
        >
          {paras.length === 0 ? <p className="text-white/40">Roteiro vazio.</p> : paras.map((p, i) => <p key={i} data-block className="mb-[0.9em] whitespace-pre-wrap">{p}</p>)}
        </div>
      </div>

      {/* Reading line */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0" style={{ top: `${LINE * 100}%` }}>
        <div className="flex items-center gap-2"><span className="border-y-8 border-l-[12px] border-y-transparent border-l-accent" /><span className="h-px flex-1 bg-accent/25" /></div>
      </div>

      {count !== undefined && <div className="absolute inset-0 grid place-items-center bg-black/60 text-[8rem] font-bold tabular-nums" aria-live="assertive">{count}</div>}
      {flash && <div className="anim-in absolute left-1/2 top-16 -translate-x-1/2 rounded-full bg-white/15 px-4 py-1.5 text-sm" role="status">{flash}</div>}

      {/* Toolbar: dims while reading, comes back on hover or focus. */}
      <div className={`absolute inset-x-2 top-2 flex flex-wrap items-center gap-2 transition-opacity ${playing ? 'opacity-0 group-hover/p:opacity-100 group-focus-within/p:opacity-100' : ''}`}>
        <div className={bar}>
          <button className={btn} onClick={() => void toggle()} aria-label={playing ? 'Pausar (Espaço)' : started ? 'Continuar (Espaço)' : 'Começar (Espaço)'}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
          <button className={btn} onClick={() => void stop()} aria-label="Parar e sair (Esc)"><Square size={14} /></button>
        </div>
        <div className={bar} role="group" aria-label="Velocidade">
          <button className={btn} onClick={() => setPrefs({ speed: prefs.speed - 1 })} aria-label="Mais devagar (↓)"><Minus size={14} /></button>
          <span className="w-16 text-center text-xs tabular-nums text-white/80">velocidade {prefs.speed}</span>
          <button className={btn} onClick={() => setPrefs({ speed: prefs.speed + 1 })} aria-label="Mais rápido (↑)"><Plus size={14} /></button>
        </div>
        <div className={bar} role="group" aria-label="Tamanho da letra">
          <button className={btn} onClick={() => setPrefs({ size: prefs.size - 1 })} disabled={prefs.size === 0} aria-label="Letra menor (−)"><span className="text-xs">A−</span></button>
          <button className={btn} onClick={() => setPrefs({ size: prefs.size + 1 })} disabled={prefs.size === SIZES.length - 1} aria-label="Letra maior (+)"><span className="text-base">A+</span></button>
          <button className={btn} onClick={() => setPrefs({ width: (prefs.width + 1) % WIDTHS.length })} aria-label="Largura da coluna"><span className="text-[0.7rem]">{['estreita', 'média', 'larga', 'toda'][prefs.width]}</span></button>
          <button className={`${btn} ${prefs.mirror ? 'bg-white/15 text-white' : ''}`} aria-pressed={prefs.mirror} onClick={() => setPrefs({ mirror: !prefs.mirror })} aria-label="Espelhar (para vidro de teleprompter)"><FlipHorizontal2 size={15} /></button>
        </div>
        {obs && (
          <label className={`${bar} cursor-pointer gap-2 pr-2.5 text-xs text-white/85 ${started ? 'opacity-60' : ''}`}>
            <input type="checkbox" checked={prefs.record} disabled={started} onChange={(e) => setPrefs({ record: e.target.checked })} className="accent-[var(--color-danger)]" />
            Gravar junto no OBS
          </label>
        )}
        <div className="ml-auto flex items-center gap-2">
          {started && (
            <span className={`${bar} gap-1.5 px-2.5 text-xs tabular-nums`}>
              {recording && <Circle size={9} className="fill-danger text-danger" />} {clock(elapsed)} {marks.length > 0 && <span className="text-white/60">· {marks.length} marca{marks.length > 1 ? 's' : ''}</span>}
            </span>
          )}
          <span className="hidden text-xs text-white/50 sm:inline">{readTime(script.body)}</span>
          <div className={bar}>
            {onPopOut && <button className={btn} onClick={onPopOut} aria-label="Abrir em janela própria (outro monitor)"><ExternalLink size={15} /></button>}
            {fullscreen && <button className={btn} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())} aria-label="Tela cheia"><Maximize size={15} /></button>}
            <button className={btn} onClick={() => void stop()} aria-label="Fechar"><X size={16} /></button>
          </div>
        </div>
      </div>

      {error && <p role="alert" className="absolute inset-x-4 bottom-12 rounded-lg bg-danger/90 px-3 py-2 text-sm">{error}</p>}
      {!started && count === undefined && (
        <p className="absolute inset-x-0 bottom-3 text-center text-xs text-white/50">
          Espaço começa e pausa · ↑↓ velocidade · ←→ bloco · + − letra · M boa · X refazer · Esc para
        </p>
      )}
    </div>
  )
}
