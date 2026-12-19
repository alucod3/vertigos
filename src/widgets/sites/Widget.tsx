import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import type { SiteCheck, WidgetProps } from '../sdk.ts'

const EVERY = 5 * 60_000
type Site = { url: string; name: string }
type Log = Record<string, { at: number; r: SiteCheck }[]>

/** Each site checked in Rust every 5 min while the app runs; the last 12 results stay in memory (not saved). */
export default function SitesWidget({ ctx }: WidgetProps<'sites'>) {
  const sites = (ctx.settings.sites as Site[] | undefined) ?? []
  const [log, setLog] = useState<Log>({})
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(sites.length === 0)
  const last = useRef<Record<string, boolean>>({})
  const check = async (list = sites) => {
    setBusy(true)
    const results = await Promise.all(list.map((s) => ctx.native.sites.check(s.url).catch((e) => ({ ok: false, status: null, ms: 0, error: String(e?.message ?? e) }))))
    setBusy(false)
    setLog((l) => {
      const next = { ...l }
      list.forEach((s, i) => { next[s.url] = [...(l[s.url] ?? []), { at: Date.now(), r: results[i] }].slice(-12) })
      return next
    })
    list.forEach((s, i) => {
      const was = last.current[s.url]
      if (was !== undefined && was !== results[i].ok) ctx.toast(results[i].ok ? `${s.name} voltou ao ar.` : `${s.name} está fora do ar.`)
      last.current[s.url] = results[i].ok
    })
  }
  const key = sites.map((s) => s.url).join('|')
  useEffect(() => {
    if (!ctx.isDesktop || !sites.length) return
    check()
    const t = setInterval(() => check(), EVERY)
    return () => clearInterval(t)
  }, [key, ctx.isDesktop]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">O monitor funciona no app desktop.</p>
  const down = sites.filter((s) => log[s.url]?.at(-1)?.r.ok === false).length
  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex items-center gap-1 px-3 pt-1 text-xs text-faint">
        <span className="min-w-0 flex-1">{sites.length ? (down ? <span className="text-danger">{down} fora do ar</span> : 'Tudo no ar') : 'Nenhum site'}</span>
        <IconButton size="sm" label="Conferir agora" disabled={busy || !sites.length} onClick={() => check()}><RefreshCw size={13} className={busy ? 'animate-spin' : ''} /></IconButton>
        <IconButton size="sm" label="Adicionar site" onClick={() => setAdding(true)}><Plus size={13} /></IconButton>
      </div>
      {adding && <AddSite onAdd={(s) => { if (!sites.some((x) => x.url === s.url)) { ctx.setSettings({ sites: [...sites, s] }) } setAdding(false) }} onCancel={sites.length ? () => setAdding(false) : undefined} />}
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {sites.map((s) => {
          const h = log[s.url] ?? []
          const cur = h.at(-1)?.r
          return (
            <li key={s.url} className="group flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-s2">
              <span role="img" className={`size-2 shrink-0 rounded-full ${!cur ? 'bg-faint' : cur.ok ? 'bg-ok' : 'bg-danger'}`} aria-label={!cur ? 'conferindo' : cur.ok ? 'no ar' : 'fora do ar'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{s.name}</span>
                <span className={`block truncate text-xs ${cur && !cur.ok ? 'text-danger' : 'text-faint'}`}>
                  {!cur ? 'conferindo…' : cur.ok ? `${cur.ms} ms · ${cur.status}` : cur.error ?? `respondeu ${cur.status}`}
                </span>
              </span>
              <span className="flex h-4 items-end gap-px" aria-hidden title="Últimas checagens">
                {h.map((x, i) => <span key={i} className={`w-1 rounded-sm ${x.r.ok ? 'bg-ok/70' : 'bg-danger'}`} style={{ height: x.r.ok ? `${Math.max(25, Math.min(100, x.r.ms / 20))}%` : '100%' }} />)}
              </span>
              <IconButton size="sm" label={`Remover ${s.name}`} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => ctx.setSettings({ sites: sites.filter((x) => x.url !== s.url) })}><Trash2 size={13} /></IconButton>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AddSite({ onAdd, onCancel }: { onAdd: (s: Site) => void; onCancel?: () => void }) {
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  const submit = () => {
    try {
      const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`)
      if (!u.hostname.includes('.') && u.hostname !== 'localhost') throw new Error()
      onAdd({ url: u.toString(), name: u.hostname.replace(/^www\./, '') })
    } catch { setErr('Endereço inválido. Ex.: meusite.com ou http://192.168.0.10:8080') }
  }
  return (
    <form className="flex flex-wrap gap-2 px-3 py-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <TextInput autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="meusite.com" aria-label="Endereço do site" className="min-w-0 flex-1" />
      <Button type="submit" variant="primary">Adicionar</Button>
      {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>}
      {err && <p className="w-full text-xs text-danger">{err}</p>}
    </form>
  )
}
