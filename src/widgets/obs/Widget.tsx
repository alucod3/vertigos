import { Circle, Radio, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { errMsg, type WidgetProps } from '../sdk.ts'
import { usePoll } from '../shared/usePoll.ts'

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** obs-websocket 5 through Rust, polled every 2 s while visible. Going live needs a second click. */
export default function ObsWidget({ ctx }: WidgetProps<'obs'>) {
  const api = ctx.native.obs
  const [setup, setSetup] = useState(false)
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const { data, error, reload } = usePoll(api.status, 2000, ctx.isDesktop && !setup)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed])
  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">O controle do OBS funciona no app desktop.</p>
  if (setup || (error && !data)) return <Setup api={api} error={setup ? undefined : error} onDone={() => { setSetup(false); reload() }} onCancel={data ? () => setSetup(false) : undefined} />
  if (!data) return <p className="p-4 text-sm text-faint">Conectando ao OBS…</p>
  const act = (action: 'SetCurrentProgramScene' | 'ToggleRecord' | 'ToggleStream', scene?: string) => {
    setBusy(true)
    api.act(action, scene).then(reload, (e) => ctx.toast(`OBS: ${errMsg(e)}`)).finally(() => setBusy(false))
  }
  const live = () => {
    if (data.streaming || armed) { setArmed(false); act('ToggleStream') } else setArmed(true)
  }
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm">
      <div className="flex gap-2">
        <Button onClick={() => act('ToggleRecord')} disabled={busy} aria-pressed={data.recording} className={`flex-1 ${data.recording ? 'bg-danger/20 text-danger' : ''}`}>
          <Circle size={12} className={data.recording ? 'fill-current' : ''} /> {data.recording ? `Parar · ${clock(data.recordMs)}` : 'Gravar'}
        </Button>
        <Button onClick={live} disabled={busy} aria-pressed={data.streaming} className={`flex-1 ${data.streaming ? 'bg-danger/20 text-danger' : armed ? 'bg-warn/20 text-warn' : ''}`}>
          <Radio size={13} /> {data.streaming ? `Encerrar live · ${clock(data.streamMs)}` : armed ? 'Clique de novo para ir ao vivo' : 'Iniciar live'}
        </Button>
        <IconButton label="Conexão com o OBS" onClick={() => setSetup(true)}><Settings2 size={14} /></IconButton>
      </div>
      {error && <p className="text-xs text-warn">{error}</p>}
      <div role="group" aria-label="Cenas" className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-1.5">
        {data.scenes.map((s) => (
          <button key={s} aria-pressed={s === data.scene} disabled={busy} onClick={() => s !== data.scene && act('SetCurrentProgramScene', s)}
            className={`truncate rounded-lg border px-2 py-2 text-left ${s === data.scene ? 'border-danger/60 bg-danger/10 text-fg' : 'border-line bg-s2 text-muted hover:text-fg'}`}>
            {s}
          </button>
        ))}
      </div>
    </div>
  )
}

function Setup({ api, error, onDone, onCancel }: { api: WidgetProps<'obs'>['ctx']['native']['obs']; error?: string; onDone: () => void; onCancel?: () => void }) {
  const [host, setHost] = useState('127.0.0.1')
  const [port, setPort] = useState('4455')
  const [pw, setPw] = useState('')
  const [hasPw, setHasPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { api.config().then((c) => { setHost(c.host); setPort(String(c.port)); setHasPw(c.hasPassword) }) }, [api])
  return (
    <form className="flex h-full flex-col gap-2 overflow-y-auto p-4 text-sm" onSubmit={(e) => {
      e.preventDefault(); setBusy(true); setErr('')
      const n = Number(port)
      if (!(n >= 1 && n <= 65535)) { setBusy(false); return setErr('Porta entre 1 e 65535 (o padrão do OBS é 4455).') }
      api.setConfig(host, n, pw || (hasPw ? undefined : '')).then(onDone, (x) => setErr(errMsg(x))).finally(() => setBusy(false))
    }}>
      {error && <p className="text-xs text-danger">{error}</p>}
      <p className="text-muted">No OBS: Ferramentas &gt; Configurações do servidor WebSocket &gt; Ativar. A senha aparece em "Mostrar informações de conexão".</p>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1 text-xs text-faint">Endereço<TextInput value={host} onChange={(e) => setHost(e.target.value)} className="mt-1 w-full" /></label>
        <label className="w-24 text-xs text-faint">Porta<TextInput value={port} inputMode="numeric" onChange={(e) => setPort(e.target.value.replace(/\D/g, '').slice(0, 5))} className="mt-1 w-full" /></label>
      </div>
      <label className="text-xs text-faint">Senha<TextInput type="password" value={pw} placeholder={hasPw ? 'guardada (deixe vazio para manter)' : 'sem senha'} onChange={(e) => setPw(e.target.value)} autoComplete="off" className="mt-1 w-full" /></label>
      {err && <p className="text-xs text-danger">{err}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={busy || !host || !port}>{busy ? 'Testando…' : 'Conectar'}</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>}
        {hasPw && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setBusy(true); setErr(''); api.setConfig(host, Number(port), '').then(onDone, (x) => setErr(`Senha não removida: ${errMsg(x)}`)).finally(() => setBusy(false)) }}>Conectar sem senha</Button>}
      </div>
    </form>
  )
}
