import { ArrowDown, ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { errMsg, type SystemStats, type WidgetProps } from '../sdk.ts'

export const bytes = (n: number) => {
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++ }
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 })} ${u[i]}`
}

/** CPU, memory, disks and network, read every 2 s only while the widget is on screen and the window is visible. */
export default function SystemWidget({ ctx }: WidgetProps<'info'>) {
  const { isDesktop, native: { info: api } } = ctx
  const [s, setS] = useState<SystemStats>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    if (!isDesktop) return
    let live = true
    const tick = () => { if (!document.hidden) api.stats().then((d) => live && (setS(d), setError(undefined)), (e) => live && setError(errMsg(e))) }
    tick()
    const t = setInterval(tick, 2000)
    return () => { live = false; clearInterval(t) }
  }, [isDesktop, api])
  if (!isDesktop) return <p className="p-4 text-sm text-faint">O monitor funciona no app desktop.</p>
  if (error) return <p className="p-4 text-sm text-danger">{error}</p>
  if (!s) return <p className="p-4 text-sm text-faint">Lendo…</p>
  const memUsed = s.memTotal - s.memFree
  const up = `${Math.floor(s.uptime / 86400) ? `${Math.floor(s.uptime / 86400)}d ` : ''}${Math.floor((s.uptime % 86400) / 3600)}h ${Math.floor((s.uptime % 3600) / 60)}min`
  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto px-4 py-3 text-sm">
      <Bar label="CPU" value={s.cpu / 100} text={`${s.cpu}% · ${s.cores} núcleos`} />
      <Bar label="Memória" value={memUsed / s.memTotal} text={`${bytes(memUsed)} de ${bytes(s.memTotal)}`} />
      {s.disks.map((d) => <Bar key={d.mount} label={`Disco ${d.mount.replace('\\', '')}`} value={(d.total - d.free) / d.total} text={`${bytes(d.free)} livres de ${bytes(d.total)}`} />)}
      <div className="flex items-center gap-4 text-muted">
        <span className="w-16 shrink-0 text-xs">Rede</span>
        {s.net
          ? <><span className="flex items-center gap-1 tabular-nums"><ArrowDown size={12} className="text-accent" />{bytes(s.net.rx)}/s</span><span className="flex items-center gap-1 tabular-nums"><ArrowUp size={12} />{bytes(s.net.tx)}/s</span></>
          : <span className="text-xs text-faint">medindo…</span>}
      </div>
      <p className="mt-auto text-xs text-faint">Ligado há {up}</p>
    </div>
  )
}

function Bar({ label, value, text }: { label: string; value: number; text: string }) {
  const pct = Math.min(100, Math.max(0, value * 100))
  return (
    <div className="flex items-center gap-3" role="meter" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <span className="w-16 shrink-0 text-xs text-muted">{label}</span>
      <div className="min-w-0 flex-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-s3">
          <div className={`h-full transition-[width] duration-500 ${pct > 90 ? 'bg-danger' : pct > 75 ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-0.5 text-xs tabular-nums text-faint">{text}</p>
      </div>
    </div>
  )
}
