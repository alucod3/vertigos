import type { WidgetProps } from '../sdk.ts'
import { usePoll } from '../shared/usePoll.ts'
import { bytes } from '../system/Widget.tsx'

const heat = (t: number) => (t >= 85 ? 'text-danger' : t >= 70 ? 'text-warn' : 'text-fg')

/** CPU and GPU load and temperatures, read every 2 s while the window is visible. Nothing estimated: missing values say so. */
export default function SensorsWidget({ ctx }: WidgetProps<'sensors'>) {
  const { data: s, error } = usePoll(ctx.native.sensors.read, 2000, ctx.isDesktop)
  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">Os sensores funcionam no app desktop.</p>
  if (error && !s) return <p className="p-4 text-sm text-danger">{error}</p>
  if (!s) return <p className="p-4 text-sm text-faint">Lendo…</p>
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto px-4 py-3 text-sm">
      <section aria-label="CPU">
        <div className="flex items-baseline justify-between">
          <h3 className="text-xs font-medium uppercase tracking-wide text-faint">CPU</h3>
          <span className="tabular-nums">{s.cpu === null ? '—' : `${Math.round(s.cpu)}%`}</span>
        </div>
        <div className="wf-if-roomy mt-1.5 flex h-8 items-end gap-px" aria-hidden>
          {s.cores.map((c, i) => <div key={i} className="flex-1 rounded-sm bg-accent/70" style={{ height: `${Math.max(4, c)}%` }} title={`Núcleo ${i + 1}: ${Math.round(c)}%`} />)}
        </div>
        <p className="wf-if-roomy mt-1.5 text-xs text-muted">
          Temperatura do sensor da placa: {s.cpuTemp === null
            ? <span className="text-faint">o Windows não informa neste PC (a da CPU precisaria de driver)</span>
            : <span className={`tabular-nums ${heat(s.cpuTemp)}`}>{s.cpuTemp.toFixed(0)} °C <span className="text-faint">(zona térmica ACPI; pode não ser a CPU)</span></span>}
        </p>
      </section>
      {s.gpus.length === 0 && <p className="text-xs text-faint">Nenhuma GPU informou dados.</p>}
      {s.gpus.map((g, i) => (
        <section key={i} aria-label={g.name}>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="truncate text-xs font-medium uppercase tracking-wide text-faint" title={g.name}>{g.name}</h3>
            {g.temp !== null && <span className={`shrink-0 tabular-nums ${heat(g.temp)}`}>{g.temp.toFixed(0)} °C</span>}
          </div>
          <Meter label="Uso" value={g.usage} text={g.usage === null ? '—' : `${Math.round(g.usage)}%`} />
          {g.memTotal !== null && g.memUsed !== null && <Meter label="Memória" value={(g.memUsed / g.memTotal) * 100} text={`${bytes(g.memUsed)} de ${bytes(g.memTotal)}`} />}
        </section>
      ))}
      {error && <p className="mt-auto text-xs text-warn">Última leitura falhou: {error}</p>}
    </div>
  )
}

function Meter({ label, value, text }: { label: string; value: number | null; text: string }) {
  const pct = Math.min(100, Math.max(0, value ?? 0))
  return (
    <div className="mt-1.5 flex items-center gap-3" role="meter" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <span className="w-14 shrink-0 text-xs text-muted">{label}</span>
      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-s3"><div className={`h-full transition-[width] duration-500 ${pct > 90 ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${pct}%` }} /></div>
      <span className="w-24 shrink-0 text-right text-xs tabular-nums text-faint">{text}</span>
    </div>
  )
}
