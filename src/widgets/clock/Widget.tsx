import { useNow } from '../../lib/useNow.ts'
import { choice, type WidgetProps } from '../sdk.ts'
import { ALIGN, STYLE } from './manifest.ts'

const time = (d: Date, seconds: boolean) =>
  d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined })

/**
 * Sizes follow the widget's own space (cqw/cqh of the frame's size container), so the clock fills a tall
 * widget and turns into one line in a short one (see .clock in index.css).
 */
export default function ClockWidget({ ctx }: WidgetProps) {
  const seconds = ctx.settings.seconds === true
  const style = choice(STYLE, ctx.settings)
  const center = choice(ALIGN, ctx.settings) === 'center'
  const d = new Date(useNow(seconds || style === 'analog' ? 1000 : 60000))
  const date = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  if (style === 'analog') return <Analog d={d} seconds={seconds} center={center} date={date} />

  if (style === 'date') {
    return (
      <div className={`clock flex h-full flex-col justify-center gap-1 px-5 ${center ? 'items-center text-center' : ''}`}>
        <div className="clock-small text-muted first-letter:uppercase">{d.toLocaleDateString('pt-BR', { weekday: 'long' })}</div>
        <div className="clock-big font-semibold tabular-nums tracking-tight leading-none">{d.getDate()}</div>
        <div className="clock-small text-muted">
          {d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })} · <span className="tabular-nums text-fg">{time(d, seconds)}</span>
        </div>
      </div>
    )
  }

  return (
    <div className={`clock flex h-full flex-col justify-center px-5 ${center ? 'items-center text-center' : ''}`}>
      <div className="clock-big font-semibold tabular-nums tracking-tight leading-none">{time(d, seconds)}</div>
      <div className="clock-small mt-2 text-muted first-letter:uppercase">{date}</div>
    </div>
  )
}

function Analog({ d, seconds, center, date }: { d: Date; seconds: boolean; center: boolean; date: string }) {
  const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60
  const hand = (deg: number, len: number, width: number, cls: string) => (
    <line x1="50" y1="50" x2={50 + len * Math.sin((deg * Math.PI) / 180)} y2={50 - len * Math.cos((deg * Math.PI) / 180)} strokeWidth={width} strokeLinecap="round" className={cls} />
  )
  return (
    <div className={`clock clock-analog flex h-full items-center gap-4 p-3 ${center ? 'justify-center' : 'px-5'}`}>
      <svg viewBox="0 0 100 100" className="clock-face aspect-square shrink-0" role="img" aria-label={time(d, seconds)}>
        <circle cx="50" cy="50" r="48" className="fill-s1 stroke-line" strokeWidth="1.5" />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i * 30 * Math.PI) / 180, r1 = i % 3 === 0 ? 38 : 41
          return <line key={i} x1={50 + r1 * Math.sin(a)} y1={50 - r1 * Math.cos(a)} x2={50 + 44 * Math.sin(a)} y2={50 - 44 * Math.cos(a)} strokeWidth={i % 3 === 0 ? 2.5 : 1.2} strokeLinecap="round" className="stroke-faint" />
        })}
        {hand(h * 30, 24, 3.5, 'stroke-fg')}
        {hand(m * 6, 34, 2.5, 'stroke-fg')}
        {seconds && hand(s * 6, 38, 1, 'stroke-accent')}
        <circle cx="50" cy="50" r="2.5" className="fill-accent" />
      </svg>
      <div className="clock-side min-w-0">
        <div className="text-xl font-semibold tabular-nums">{time(d, seconds)}</div>
        <div className="text-sm text-muted first-letter:uppercase">{date}</div>
      </div>
    </div>
  )
}
