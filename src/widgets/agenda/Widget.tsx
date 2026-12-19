import { CalendarDays, RefreshCw, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { errMsg, type CalendarInfo, type WidgetContext, type WidgetProps } from '../sdk.ts'
import { AgendaList, useCalendar } from '../shared/agenda.tsx'

export default function AgendaWidget({ ctx }: WidgetProps<'calendar'>) {
  const days = Number(ctx.settings.days) || 7
  const { cals, load } = useCalendar(ctx.native.calendar, days)
  const [setup, setSetup] = useState(false)
  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">A agenda funciona no app desktop.</p>
  const showSetup = setup || cals?.length === 0
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
        <select value={days} onChange={(e) => ctx.setSettings({ days: Number(e.target.value) })} aria-label="Quantos dias mostrar" className="h-7 rounded-md border border-line bg-s1 px-1.5 text-xs focus:border-accent focus:outline-none">
          {[1, 3, 7, 14].map((d) => <option key={d} value={d}>{d === 1 ? 'Só hoje' : `${d} dias`}</option>)}
        </select>
        <span className="flex-1" />
        <IconButton size="sm" label="Atualizar agora" onClick={() => load(true)}><RefreshCw size={13} /></IconButton>
        <IconButton size="sm" label="Calendários conectados" aria-pressed={showSetup} onClick={() => setSetup(!setup)}><Settings2 size={13} /></IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {showSetup ? <Setup ctx={ctx} cals={cals ?? []} onChange={() => { load(true) }} /> : <AgendaList calendar={ctx.native.calendar} isDesktop={ctx.isDesktop} days={days} />}
      </div>
    </div>
  )
}

function Setup({ ctx, cals, onChange }: { ctx: WidgetContext<'calendar'>; cals: CalendarInfo[]; onChange: () => void }) {
  const { toast, native: { calendar } } = ctx
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    setBusy(true)
    try {
      const c = await calendar.add(url)
      setUrl('')
      toast(`Calendário conectado: ${c.label}`)
      onChange()
    } catch (e) { toast(`Não conectou: ${errMsg(e)}`) } finally { setBusy(false) }
  }
  return (
    <div className="flex flex-col gap-3 p-3 text-sm">
      <div className="flex items-start gap-2 text-muted">
        <CalendarDays size={16} className="mt-0.5 shrink-0 text-faint" />
        <ol className="list-decimal space-y-0.5 pl-4 text-[0.85rem]">
          <li>Abra o Google Agenda no navegador → ⚙ Configurações.</li>
          <li>À esquerda, clique no seu calendário → <b>Integrar agenda</b>.</li>
          <li>Copie o <b>Endereço secreto no formato iCal</b> e cole abaixo.</li>
        </ol>
      </div>
      <p className="text-xs text-faint">Somente leitura: o VertigOS mostra seus compromissos, não cria nem altera eventos. O link é guardado só neste computador e nunca é exibido de novo. Também funciona com links iCal do Outlook e do iCloud.</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (url.trim()) add() }}>
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label="Endereço secreto iCal" className="min-w-0 flex-1" />
        <Button variant="primary" type="submit" disabled={busy || !url.trim()}>{busy ? 'Conectando…' : 'Conectar'}</Button>
      </form>
      {cals.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-faint">Conectados</p>
          {cals.map((c) => (
            <div key={c.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{c.label} <span className="text-xs text-faint">· {c.host}</span></span>
              <IconButton size="sm" label={`Desconectar ${c.label}`} onClick={() => calendar.remove(c.id).then(() => { toast(`Desconectado: ${c.label}`); onChange() }, (e) => toast(errMsg(e)))}><Trash2 size={13} /></IconButton>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
