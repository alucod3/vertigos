import { AlertTriangle, Circle, Copy, Flag, Mic, MicOff, Pause, Play, Radio, RotateCcw, Settings2, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import type { ObsCheck, ObsLevels } from '../sdk.ts'
import { errMsg, type WidgetProps } from '../sdk.ts'
import { audioWarning, clock, cutList, MARK_LABEL, problems, SILENCE_DB, type MarkKind, type Take } from '../shared/recording.ts'
import { usePoll } from '../shared/usePoll.ts'

type Api = WidgetProps<'obs'>['ctx']['native']['obs']

/**
 * obs-websocket 5 through Rust, polled every second while visible. Recording starts after a quick checklist
 * (mic muted, no mic, little disk); while recording, M and X mark the take and the messengers are muted.
 * Going live needs a second click.
 */
export default function ObsWidget({ ctx }: WidgetProps<'obs'>) {
  const api = ctx.native.obs
  const takes = ctx.useOwnCollection()
  const [setup, setSetup] = useState(false)
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [check, setCheck] = useState<ObsCheck>()
  const { data, error, reload } = usePoll(api.status, 1000, ctx.isDesktop && !setup)
  const recording = !!data?.recording
  const showMeter = ctx.settings.hideMeter !== true

  // The take being recorded: created on the first mark, so recordings without marks leave nothing behind.
  const take = useRef<{ id?: string; t: Take } | null>(null)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed])

  // Do not disturb while recording: the messengers' sounds stay out of the audio.
  const was = useRef(false)
  useEffect(() => {
    if (!data || recording === was.current) return
    was.current = recording
    api.quiet(recording).catch(() => {})
    if (!recording) take.current = null
  }, [data, recording, api])
  useEffect(() => () => { if (was.current) api.quiet(false).catch(() => {}) }, [api])

  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">O controle do OBS funciona no app desktop.</p>
  if (setup || (error && !data)) return <Setup api={api} error={setup ? undefined : error} onDone={() => { setSetup(false); reload() }} onCancel={data ? () => setSetup(false) : undefined} />
  if (!data) return <p className="p-4 text-sm text-faint">Conectando ao OBS…</p>

  const run = async <T,>(f: () => Promise<T>) => {
    setBusy(true)
    try { return await f() } catch (e) { ctx.toast(`OBS: ${errMsg(e)}`) } finally { setBusy(false); reload() }
  }
  const start = (skipCheck = false) => run(async () => {
    if (!skipCheck) {
      const c = await api.check()
      if (problems(c).length) { setCheck(c); return }
    }
    setCheck(undefined)
    await api.act('StartRecord')
    take.current = { t: { at: Date.now(), marks: [] } }
  })
  const stop = () => run(async () => {
    const r = await api.act('StopRecord')
    const file = typeof r?.outputPath === 'string' ? r.outputPath : undefined
    const cur = take.current
    if (cur?.id && file) await takes.save({ id: cur.id, title: titleOf(cur.t), data: { ...cur.t, file } })
    take.current = null
  })
  const mark = async (kind: MarkKind) => {
    if (!recording) return
    const ms = data.recordMs
    const cur = take.current ?? { t: { at: Date.now() - ms, marks: [] } }
    cur.t = { ...cur.t, marks: [...cur.t.marks, { ms, kind }] }
    take.current = cur
    try {
      const saved = await takes.save({ id: cur.id, title: titleOf(cur.t), data: cur.t })
      cur.id = saved.id
      ctx.toast(`${MARK_LABEL[kind]} · ${clock(ms)}`)
    } catch (e) { ctx.toast(`Marcação não salva: ${errMsg(e)}`) }
  }
  const live = () => {
    if (data.streaming || armed) { setArmed(false); run(() => api.act('ToggleStream')) } else setArmed(true)
  }

  return (
    <div
      className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm"
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('input, textarea') || e.altKey || e.ctrlKey) return
        if (e.key === 'm' || e.key === 'M') { e.preventDefault(); mark('good') }
        if (e.key === 'x' || e.key === 'X') { e.preventDefault(); mark('retake') }
      }}
    >
      <div className="flex flex-wrap gap-2">
        {recording ? (
          <>
            <Button onClick={stop} disabled={busy} className="flex-1 bg-danger/20 text-danger"><Square size={11} className="fill-current" /> Parar · {clock(data.recordMs)}</Button>
            <IconButton label={data.recordPaused ? 'Continuar gravação' : 'Pausar gravação'} disabled={busy} onClick={() => run(() => api.act(data.recordPaused ? 'ResumeRecord' : 'PauseRecord'))}>
              {data.recordPaused ? <Play size={14} /> : <Pause size={14} />}
            </IconButton>
          </>
        ) : (
          <Button onClick={() => start()} disabled={busy} className="flex-1"><Circle size={12} /> Gravar</Button>
        )}
        <Button onClick={live} disabled={busy} aria-pressed={data.streaming} className={`flex-1 ${data.streaming ? 'bg-danger/20 text-danger' : armed ? 'bg-warn/20 text-warn' : ''}`}>
          <Radio size={13} /> {data.streaming ? `Encerrar live · ${clock(data.streamMs)}` : armed ? 'Clique de novo para ir ao vivo' : 'Iniciar live'}
        </Button>
        <IconButton label="Conexão com o OBS" onClick={() => setSetup(true)}><Settings2 size={14} /></IconButton>
      </div>

      {check && (
        <div role="alert" className="rounded-lg border border-warn/40 bg-warn/10 p-2.5 text-xs">
          <p className="mb-1 flex items-center gap-1.5 font-medium text-warn"><AlertTriangle size={13} /> Antes de gravar</p>
          <ul className="mb-2 list-disc pl-5 text-muted">{problems(check).map((p) => <li key={p.text}>{p.text}</li>)}</ul>
          <p className="mb-2 text-faint">Cena: {check.scene}{check.dir && ` · pasta: ${check.dir}`}</p>
          <div className="flex gap-2">
            <Button className="h-7 px-2 text-xs" onClick={() => start(true)}>Gravar mesmo assim</Button>
            <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => start()}><RotateCcw size={12} /> Conferir de novo</Button>
            <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => setCheck(undefined)}>Cancelar</Button>
          </div>
        </div>
      )}

      {recording && (
        <div className="flex items-center gap-2">
          <Button className="h-8 flex-1 text-xs" onClick={() => mark('good')}><Flag size={12} /> Boa <kbd className="text-faint">M</kbd></Button>
          <Button className="h-8 flex-1 text-xs" onClick={() => mark('retake')}><RotateCcw size={12} /> Refazer <kbd className="text-faint">X</kbd></Button>
        </div>
      )}
      {recording && <p className="-mt-1.5 text-xs text-faint">Mensageiros silenciados durante a gravação.</p>}

      {showMeter && <Meter api={api} recording={recording} />}
      {error && <p className="text-xs text-warn">{error}</p>}

      <div role="group" aria-label="Cenas" className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-1.5">
        {data.scenes.map((s) => (
          <button key={s} aria-pressed={s === data.scene} disabled={busy} onClick={() => s !== data.scene && run(() => api.act('SetCurrentProgramScene', s))}
            className={`truncate rounded-lg border px-2 py-2 text-left ${s === data.scene ? 'border-danger/60 bg-danger/10 text-fg' : 'border-line bg-s2 text-muted hover:text-fg'}`}>
            {s}
          </button>
        ))}
      </div>

      {!!takes.items?.length && (
        <details className="wf-if-tall mt-auto text-xs">
          <summary className="cursor-pointer text-muted">Marcações das gravações ({takes.items.length})</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {[...takes.items].sort((a, b) => b.createdAt - a.createdAt).slice(0, 20).map((it) => {
              const t = it.data as Take
              return (
                <li key={it.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{it.title} · {t.marks?.length ?? 0} marcas{t.file && <span className="text-faint"> · {t.file.split(/[\\/]/).pop()}</span>}</span>
                  <IconButton size="sm" label="Copiar lista de cortes" onClick={() => ctx.copyText(cutList(t)).then(() => ctx.toast('Lista de cortes copiada.'))}><Copy size={12} /></IconButton>
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </div>
  )
}

const titleOf = (t: Take) => `Gravação de ${new Date(t.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`

/** Peak level of each OBS microphone (read every 150 ms) with clipping, mute and silence warnings. */
function Meter({ api, recording }: { api: Api; recording: boolean }) {
  const [lv, setLv] = useState<ObsLevels>()
  const [err, setErr] = useState<string>()
  const quietSince = useRef<Record<string, number>>({})
  const since = useRef(Date.now())
  useEffect(() => {
    let live = true
    const tick = () => { if (!document.hidden) api.levels().then((l) => { if (live) { setLv(l); setErr(undefined) } }, (e) => live && setErr(errMsg(e))) }
    tick()
    const t = setInterval(tick, 150)
    return () => { live = false; clearInterval(t) }
  }, [api])
  if (err) return <p className="text-xs text-faint">Medidor de áudio: {err}</p>
  if (!lv) return null
  // The meter's own connection takes a moment to list the inputs: no false alarm meanwhile.
  if (lv.mics.length === 0) return Date.now() - since.current < 2500 ? null : <p className="flex items-center gap-1.5 text-xs text-warn"><MicOff size={12} /> Nenhum microfone no OBS.</p>
  const now = Date.now()
  return (
    <div className="flex flex-col gap-1.5" aria-label="Microfones">
      {lv.mics.map((m) => {
        if (m.db > SILENCE_DB) delete quietSince.current[m.name]
        else quietSince.current[m.name] ??= now
        const warn = audioWarning(m, now - (quietSince.current[m.name] ?? now), recording)
        // -60 dB … 0 dB → 0 … 100 %
        const pct = Math.max(0, Math.min(100, ((m.db + 60) / 60) * 100))
        return (
          <div key={m.name} className="flex items-center gap-2 text-xs" role="meter" aria-label={m.name} aria-valuenow={Math.round(m.db)} aria-valuemin={-60} aria-valuemax={0}>
            {m.muted ? <MicOff size={12} className="shrink-0 text-danger" /> : <Mic size={12} className="shrink-0 text-muted" />}
            <span className="w-24 shrink-0 truncate text-muted" title={m.name}>{m.name}</span>
            <div className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-s3">
              <div className={`h-full transition-[width] duration-100 ${m.db > -1 ? 'bg-danger' : m.db > -9 ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${m.muted ? 0 : pct}%` }} />
            </div>
            <span className={`w-36 shrink-0 truncate text-right ${warn ? 'text-danger' : 'tabular-nums text-faint'}`}>{warn ?? (m.db <= -100 ? 'sem sinal' : `${Math.round(m.db)} dB`)}</span>
          </div>
        )
      })}
    </div>
  )
}

function Setup({ api, error, onDone, onCancel }: { api: Api; error?: string; onDone: () => void; onCancel?: () => void }) {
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
      <p className="text-muted">No OBS: Ferramentas &gt; Configurações do servidor WebSocket &gt; Ativar. A senha aparece em "Mostrar informações de conexão" e fica guardada no Cofre de Credenciais do Windows.</p>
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
