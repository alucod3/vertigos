import { useNow } from '../../lib/useNow.ts'
import type { WidgetProps } from '../sdk.ts'

const time = (d: Date, seconds: boolean) =>
  d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined })

export default function ClockWidget({ ctx }: WidgetProps) {
  const seconds = ctx.settings.seconds === true
  const d = new Date(useNow(seconds ? 1000 : 60000))
  const date = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="flex h-full flex-col justify-center px-5">
      <div className="font-semibold tabular-nums tracking-tight text-[3.4rem] leading-none">{time(d, seconds)}</div>
      <div className="mt-2 text-muted first-letter:uppercase">{date}</div>
    </div>
  )
}
