import { Fan, Lightbulb, LogOut, Play, Pin, PinOff, Power, Search, Sparkles, Blinds, ToggleLeft, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { errMsg, type HomeEntity, type WidgetProps } from '../sdk.ts'
import { usePoll } from '../shared/usePoll.ts'

const ICONS: Record<string, LucideIcon> = { light: Lightbulb, switch: Power, fan: Fan, cover: Blinds, input_boolean: ToggleLeft, scene: Sparkles, script: Play }
const ON = new Set(['on', 'open', 'opening'])

/** Home Assistant through Rust (the token never comes back to the screen). Pinned devices first. */
export default function HomeWidget({ ctx }: WidgetProps<'home'>) {
  const api = ctx.native.home
  const [cfg, setCfg] = useState<{ url: string | null; connected: boolean }>()
  useEffect(() => { if (ctx.isDesktop) api.config().then(setCfg) }, [api, ctx.isDesktop])
  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">A casa inteligente funciona no app desktop.</p>
  if (!cfg) return null
  if (!cfg.connected) return <Connect onDone={setCfg} connect={api.connect} />
  return <Devices ctx={ctx} url={cfg.url!} onLogout={() => api.disconnect().then(() => setCfg({ url: null, connected: false }))} />
}

function Devices({ ctx, url, onLogout }: { ctx: WidgetProps<'home'>['ctx']; url: string; onLogout: () => void }) {
  const api = ctx.native.home
  const { data, error, setData } = usePoll(api.states, 15_000)
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<Set<string>>(new Set())
  const pinned = (ctx.settings.pinned as string[] | undefined) ?? []
  const act = (e: HomeEntity, action: 'toggle' | 'activate') => {
    setPending((p) => new Set(p).add(e.id))
    api.call(e.id, action)
      .then(() => api.states().then(setData))
      .catch((err) => ctx.toast(`${e.name}: ${errMsg(err)}`))
      .finally(() => setPending((p) => { const n = new Set(p); n.delete(e.id); return n }))
  }
  const pin = (id: string) => ctx.setSettings({ pinned: pinned.includes(id) ? pinned.filter((p) => p !== id) : [...pinned, id] })
  if (error && !data) return <div className="p-4 text-sm"><p className="text-danger">{error}</p><Button className="mt-2" variant="ghost" onClick={onLogout}><LogOut size={14} /> Desconectar</Button></div>
  if (!data) return <p className="p-4 text-sm text-faint">Carregando dispositivos…</p>
  const f = q.trim().toLowerCase()
  const list = data.filter((e) => !f || e.name.toLowerCase().includes(f) || e.id.includes(f))
    .sort((a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)))
  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex items-center gap-2 px-3 pt-1">
        <div className="relative min-w-0 flex-1">
          <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-faint" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar dispositivo" aria-label="Buscar dispositivo" className="h-8 w-full pl-7" />
        </div>
        <IconButton size="sm" label={`Desconectar de ${url}`} onClick={onLogout}><LogOut size={13} /></IconButton>
      </div>
      {error && <p className="px-3 pt-1 text-xs text-warn">Última atualização falhou: {error}</p>}
      {list.length === 0 && <p className="p-4 text-faint">{data.length ? 'Nada encontrado.' : 'Nenhuma luz, tomada, cena ou script no Home Assistant.'}</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {list.map((e) => {
          const Icon = ICONS[e.domain] ?? Power
          const action = e.domain === 'scene' || e.domain === 'script' ? 'activate' : 'toggle'
          const on = ON.has(e.state)
          return (
            <li key={e.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-s2">
              <button
                onClick={() => act(e, action)} disabled={pending.has(e.id) || e.state === 'unavailable'}
                aria-pressed={action === 'toggle' ? on : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${on ? 'bg-accent/20 text-accent' : 'bg-s3 text-muted'}`}><Icon size={16} /></span>
                <span className="min-w-0">
                  <span className="block truncate">{e.name}</span>
                  <span className="block text-xs text-faint">{action === 'activate' ? 'Ativar' : e.state === 'unavailable' ? 'Indisponível' : on ? 'Ligado' : 'Desligado'}</span>
                </span>
              </button>
              <IconButton size="sm" label={pinned.includes(e.id) ? `Desafixar ${e.name}` : `Fixar ${e.name} no topo`} className={pinned.includes(e.id) ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'} onClick={() => pin(e.id)}>
                {pinned.includes(e.id) ? <PinOff size={13} /> : <Pin size={13} />}
              </IconButton>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Connect({ connect, onDone }: { connect: (url: string, token: string) => Promise<{ url: string; connected: boolean }>; onDone: (c: { url: string; connected: boolean }) => void }) {
  const [url, setUrl] = useState('http://homeassistant.local:8123')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <form className="flex h-full flex-col gap-2 overflow-y-auto p-4 text-sm" onSubmit={(e) => { e.preventDefault(); setBusy(true); setErr(''); connect(url, token).then(onDone, (x) => setErr(errMsg(x))).finally(() => setBusy(false)) }}>
      <p className="text-muted">Conecte ao seu Home Assistant. No Home Assistant: seu perfil &gt; Segurança &gt; Tokens de acesso de longa duração &gt; Criar token.</p>
      <label className="text-xs text-faint" htmlFor="ha-url">Endereço</label>
      <TextInput id="ha-url" value={url} onChange={(e) => setUrl(e.target.value)} />
      <label className="text-xs text-faint" htmlFor="ha-token">Token</label>
      <TextInput id="ha-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
      <p className="text-xs text-faint">O token fica guardado só neste PC, no app; a tela não o recebe de volta.</p>
      {err && <p className="text-xs text-danger">{err}</p>}
      <Button type="submit" variant="primary" className="self-start" disabled={busy || !token.trim()}>{busy ? 'Conectando…' : 'Conectar'}</Button>
    </form>
  )
}
