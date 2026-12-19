import { CalendarDays, MapPin, RefreshCw, Settings2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { useNow } from '../../lib/useNow.ts'
import { errMsg, type CalEvent, type CalendarInfo, type NativeApi } from '../sdk.ts'

type Calendar = NativeApi['calendar']

type Loaded = { events: CalEvent[]; errors: { label: string; error: string }[] }

// One shared copy, so the Agenda widget and the daily review don't each download the calendars.
let shared: { days: number; at: number; data: Loaded } | null = null
// Whoever changes or refreshes the calendars tells the others, who then reread from the shared copy (never re-announcing).
const listeners = new Set<() => void>()

export function useCalendar(api: Calendar, days: number) {
  const [cals, setCals] = useState<CalendarInfo[]>()
  const [data, setData] = useState<Loaded | undefined>(shared && shared.days >= days ? shared.data : undefined)
  const [error, setError] = useState<string>()
  const self = useRef<() => void>(undefined)
  const load = useCallback(async (fresh = false) => {
    const announce = () => { if (fresh) listeners.forEach((f) => f !== self.current && f()) }
    try {
      const list = await api.list()
      setCals(list)
      if (!list.length) { shared = null; setData({ events: [], errors: [] }); announce(); return }
      if (!fresh && shared && shared.days >= days && Date.now() - shared.at < 5 * 60_000) { setData(shared.data); return }
      const d = await api.events(Math.max(days, shared?.days ?? 0), fresh)
      shared = { days: Math.max(days, shared?.days ?? 0), at: Date.now(), data: d }
      setData(d); setError(undefined)
      announce()
    } catch (e) { setError(errMsg(e)) }
  }, [api, days])
  useEffect(() => {
    load()
    const t = setInterval(() => load(true), 15 * 60_000)
    const onShared = () => { load() }
    self.current = onShared
    listeners.add(onShared)
    return () => { clearInterval(t); listeners.delete(onShared) }
  }, [load])
  return { cals, data, error, load }
}

const dayKey = (ts: number) => new Date(ts).toDateString()
const time = (ts: number) => new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
function dayTitle(ts: number) {
  const d = new Date(ts), t = new Date()
  const diff = Math.round((new Date(d.toDateString()).getTime() - new Date(t.toDateString()).getTime()) / 86400000)
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Amanhã'
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })
}

/** Upcoming events grouped by day. Used by the Agenda widget and the daily review. */
export function AgendaList({ calendar, isDesktop, days, compact }: { calendar: Calendar; isDesktop: boolean; days: number; compact?: boolean }) {
  const { cals, data, error } = useCalendar(calendar, days)
  const now = useNow(60_000)
  if (!isDesktop) return <p className="px-3 pb-2 text-sm text-faint">A agenda funciona no app desktop.</p>
  if (error) return <p className="px-3 pb-2 text-sm text-danger">Agenda: {error}</p>
  if (!cals || !data) return <p className="px-3 pb-2 text-sm text-faint">Carregando agenda…</p>
  if (!cals.length) return <p className="px-3 pb-2 text-sm text-faint">Conecte o Google Agenda no widget Agenda para ver seus compromissos aqui.</p>
  const end = new Date(); end.setHours(0, 0, 0, 0)
  const limit = end.getTime() + days * 86400000
  const events = data.events.filter((e) => e.end > now && e.start < limit)
  const groups = new Map<string, CalEvent[]>()
  for (const e of events) {
    const k = dayKey(Math.max(e.start, now))
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  return (
    <div className={compact ? 'pb-1' : ''}>
      {data.errors.map((x) => <p key={x.label} className="px-3 py-1 text-xs text-danger">{x.label}: {x.error}</p>)}
      {events.length === 0 && <p className="px-3 pb-2 text-sm text-faint">{days === 1 ? 'Nada mais na agenda hoje.' : 'Nenhum compromisso nos próximos dias.'}</p>}
      {[...groups.entries()].map(([k, list]) => (
        <div key={k}>
          {!compact && <h3 className="px-3 pb-1 pt-2.5 text-xs font-medium uppercase tracking-wide text-faint first-letter:uppercase">{dayTitle(list[0].start < now ? now : list[0].start)}</h3>}
          {list.map((e) => {
            const live = e.start <= now && e.end > now && !e.allDay
            return (
              <div key={e.id} className={`flex gap-3 px-3 py-1.5 ${live ? 'bg-accent/10' : ''}`}>
                <span className={`w-12 shrink-0 text-xs tabular-nums leading-5 ${live ? 'text-accent' : 'text-muted'}`}>{e.allDay ? 'Dia todo' : live ? 'Agora' : time(e.start)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.93rem] leading-5">{e.title}</p>
                  <p className="truncate text-xs text-faint">
                    {!e.allDay && `${time(e.start)}–${time(e.end)}`}{cals.length > 1 && ` · ${e.calendar}`}
                    {e.location && <><MapPin size={10} className="ml-1 inline" /> {e.location}</>}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
