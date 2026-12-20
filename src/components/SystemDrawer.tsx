import { Check, GripVertical, Monitor, Pencil, Plus, RefreshCw, Save, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { api, isDesktop, type CaptureShortcut, type Diagnostics, type DisplayInfo } from '../lib/api.ts'
import { ACCENTS, activeWorkspace, TEMPLATES, THEMES } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { SHORTCUTS } from './shortcuts.ts'
import { WS_ICONS } from './palette-pages.tsx'
import { save } from '../lib/data.ts'
import { accelerator, prettyKey } from '../lib/keys.ts'
import { Button, HoldButton, IconButton, Kbd, Modal, TextInput } from './ui.tsx'

export type SystemTab = 'general' | 'workspaces' | 'layouts' | 'data'
const TABS: { id: SystemTab; label: string }[] = [
  { id: 'general', label: 'Geral' },
  { id: 'workspaces', label: 'Workspaces' },
  { id: 'layouts', label: 'Layouts' },
  { id: 'data', label: 'Dados e atalhos' },
]

export function SystemDrawer({ tab, onTab, onClose }: { tab: SystemTab | null; onTab: (t: SystemTab) => void; onClose: () => void }) {
  return (
    <Modal open={!!tab} onClose={onClose} label="Sistema" className="ml-auto mt-[env(titlebar-area-height,0px)] h-[calc(100%-env(titlebar-area-height,0px))] w-[min(30rem,100vw)]">
      <div className="anim-in flex h-full flex-col border-l border-line-strong bg-s1">
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h2 className="font-semibold">Sistema</h2>
          <IconButton label="Fechar (Esc)" onClick={onClose}><X size={16} /></IconButton>
        </div>
        <div role="tablist" aria-label="Seções do sistema" className="flex gap-1 border-b border-line px-3">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => onTab(t.id)}
              className={`-mb-px border-b-2 px-2.5 py-2 text-[0.93rem] transition-colors ${tab === t.id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === 'general' && <General />}
          {tab === 'workspaces' && <Workspaces />}
          {tab === 'layouts' && <Layouts />}
          {tab === 'data' && <Data />}
        </div>
      </div>
    </Modal>
  )
}

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="mb-6">
    <h3 className="text-[0.93rem] font-medium">{title}</h3>
    {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    <div className="mt-2.5">{children}</div>
  </section>
)

/** Destructive action needs a second click within 4 s. */
export function DisplayPicker({ onPicked }: { onPicked?: () => void }) {
  const [displays, setDisplays] = useState<DisplayInfo[]>()
  const [error, setError] = useState<string>()
  const refresh = () => api.listDisplays().then(setDisplays, (e) => setError(String(e)))
  useEffect(() => { refresh() }, [])

  if (!isDesktop) return <p className="text-sm text-muted">Disponível no app desktop.</p>
  if (error) return <p className="text-sm text-danger">Não foi possível listar os monitores: {error}</p>
  if (!displays) return <p className="text-sm text-faint">Detectando monitores…</p>
  return (
    <div className="flex flex-col gap-1.5">
      {displays.map((d) => (
        <div key={d.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${d.current ? 'border-accent/60 bg-accent/5' : 'border-line'}`}>
          <div className="flex size-9 items-center justify-center">
            <div className={`rounded-[3px] border-2 ${d.current ? 'border-accent' : 'border-muted'}`} style={d.portrait ? { width: 14, height: 24 } : { width: 24, height: 14 }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[0.93rem] font-medium">{d.label}{d.primary && <span className="ml-1.5 text-xs font-normal text-faint">principal</span>}</div>
            <div className="text-xs text-muted">{d.width} × {d.height} · {d.portrait ? 'vertical' : 'horizontal'} · escala {Math.round(d.scale * 100)}%</div>
          </div>
          {d.current ? (
            <span className="flex items-center gap-1 text-xs text-accent"><Check size={14} /> Em uso</span>
          ) : (
            <Button onClick={() => api.useDisplay(d.id).then((l) => { setDisplays(l); onPicked?.() }, (e) => setError(String(e)))}>
              <Monitor size={14} /> Usar este
            </Button>
          )}
        </div>
      ))}
      <button onClick={refresh} className="mt-1 flex items-center gap-1 self-start text-xs text-muted hover:text-fg"><RefreshCw size={12} /> Detectar novamente</button>
    </div>
  )
}

export function AccentPicker() {
  const { state, dispatch } = useStore()
  return (
    <div role="radiogroup" aria-label="Cor de destaque" className="flex gap-2">
      {ACCENTS.map((c) => (
        <button
          key={c}
          role="radio"
          aria-checked={state.prefs.accent === c}
          aria-label={`Cor ${c}`}
          title={c}
          onClick={() => dispatch({ type: 'prefs/set', patch: { accent: c } })}
          className={`size-8 rounded-full border-2 transition-transform hover:scale-110 ${state.prefs.accent === c ? 'border-fg' : 'border-transparent'}`}
          style={{ background: c }}
        />
      ))}
    </div>
  )
}

function General() {
  const { state, dispatch } = useStore()
  const { scale, reduceMotion, fit } = state.prefs
  return (
    <>
      <Section title="Monitor preferencial" hint="O VertigOS ocupa a área útil do monitor escolhido e volta para ele ao abrir.">
        <DisplayPicker />
      </Section>
      {isDesktop && (
        <Section title="Atalho da captura rápida" hint="Abre a caixa de captura de qualquer programa, no monitor onde está o mouse.">
          <CaptureKey />
        </Section>
      )}
      {isDesktop && (
        <Section title="Iniciar com o Windows" hint="Abre o VertigOS quando você entra no Windows, com o ambiente como você deixou.">
          <StartAtLogin />
        </Section>
      )}
      {!state.prefs.removed.includes('dictation') && <Section title="Ditado (Handy)" hint="Função do computador inteiro. Instale ou remova na Loja de módulos."><Dictation /></Section>}
      <Section title="Tema"><ThemePicker /></Section>
      <Section title="Cor de destaque"><AccentPicker /></Section>
      <Section title="Escala da interface" hint="Aumente em monitores 1440p ou com DPI alto.">
        <div className="flex items-center gap-3">
          <input
            type="range" min={0.8} max={1.5} step={0.05} value={scale}
            aria-label="Escala da interface"
            onChange={(e) => dispatch({ type: 'prefs/set', patch: { scale: Number(e.target.value) } })}
            className="flex-1 accent-[var(--color-accent)]"
          />
          <span className="w-12 text-right text-sm tabular-nums text-muted">{Math.round(scale * 100)}%</span>
          <Button variant="ghost" className="h-7 px-2 text-xs" disabled={scale === 1} onClick={() => dispatch({ type: 'prefs/set', patch: { scale: 1 } })}>Padrão</Button>
        </div>
      </Section>
      <Section title="Disposição dos widgets" hint="Encaixado: os widgets dividem a altura da tela, sem rolar; os pequenos mantêm o tamanho e os outros crescem conforme a altura escolhida. Livre: cada widget tem altura fixa e a página rola.">
        <label className="flex cursor-pointer items-center gap-2 text-[0.93rem]">
          <input type="checkbox" checked={fit} onChange={(e) => dispatch({ type: 'prefs/set', patch: { fit: e.target.checked } })} className="size-4 accent-[var(--color-accent)]" />
          Encaixar na tela (sem rolagem)
        </label>
      </Section>
      <Section title="Movimento">
        <label className="flex cursor-pointer items-center gap-2 text-[0.93rem]">
          <input type="checkbox" checked={reduceMotion} onChange={(e) => dispatch({ type: 'prefs/set', patch: { reduceMotion: e.target.checked } })} className="size-4 accent-[var(--color-accent)]" />
          Reduzir animações
        </label>
      </Section>
    </>
  )
}

function InlineName({ value, onSave, label }: { value: string; onSave: (v: string) => void; label: string }) {
  const [editing, setEditing] = useState(false)
  if (!editing) return (
    <span className="flex min-w-0 flex-1 items-center gap-1">
      <span className="truncate">{value}</span>
      <IconButton size="sm" label={`Renomear ${value}`} onClick={() => setEditing(true)} className="opacity-60 hover:opacity-100"><Pencil size={13} /></IconButton>
    </span>
  )
  return (
    <TextInput
      autoFocus
      defaultValue={value}
      aria-label={label}
      className="h-7 flex-1"
      onBlur={(e) => { onSave(e.target.value); setEditing(false) }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setEditing(false) }
      }}
    />
  )
}

function Workspaces() {
  const { state, dispatch, undoable } = useStore()
  const [name, setName] = useState('')
  const [dragId, setDragId] = useState<string>()
  return (
    <>
      <Section title="Suas abas" hint="Arraste para mudar a ordem. Segure a lixeira para remover uma aba: tarefas, notas e outros dados continuam salvos, e dá para desfazer.">
        <div className="flex flex-col gap-1">
          {state.workspaces.map((w, i) => (
            <div
              key={w.id}
              draggable
              onDragStart={(e) => { setDragId(w.id); e.dataTransfer.effectAllowed = 'move' }}
              onDragOver={(e) => { if (dragId) e.preventDefault() }}
              onDrop={(e) => { e.preventDefault(); if (dragId) dispatch({ type: 'workspace/move', id: dragId, to: i }); setDragId(undefined) }}
              onDragEnd={() => setDragId(undefined)}
              className={`flex h-10 cursor-grab items-center gap-2 rounded-lg border px-2 text-[0.93rem] ${dragId === w.id ? 'border-accent opacity-60' : 'border-line'}`}
            >
              <GripVertical size={14} className="shrink-0 text-faint" aria-hidden />
              <span className="w-5 text-xs tabular-nums text-faint">{i < 9 ? i + 1 : ''}</span>
              <InlineName value={w.name} label="Nome do workspace" onSave={(v) => dispatch({ type: 'workspace/rename', id: w.id, name: v })} />
              <span className="text-xs text-faint">{w.widgets.filter((x) => !x.hidden).length} widgets</span>
              {state.workspaces.length > 1 && (
                <HoldButton label={`Remover a aba ${w.name}`} onConfirm={() => undoable({ type: 'workspace/delete', id: w.id }, `Aba "${w.name}" removida.`)}>
                  <Trash2 size={14} />
                </HoldButton>
              )}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Nova aba">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); dispatch({ type: 'workspace/create', name }); setName('') }}>
          <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Edição de vídeo" aria-label="Nome do novo workspace" />
          <Button type="submit" variant="primary"><Plus size={14} /> Criar</Button>
        </form>
        <p className="mb-2 mt-4 text-xs text-faint">Ou comece por um modelo pronto:</p>
        <div className="grid grid-cols-2 gap-2">
          {TEMPLATES.map((t) => {
            const Icon = WS_ICONS[t.icon] ?? WS_ICONS.layout
            return (
              <button key={t.id} type="button" title={t.description}
                className="flex items-start gap-2 rounded-lg border border-line bg-s2 p-2 text-left hover:border-accent/50 hover:bg-s3 focus-visible:outline-2 focus-visible:outline-accent"
                onClick={() => { dispatch({ type: 'workspace/create', name: name.trim() ? name : '', template: t.id }); setName('') }}>
                <Icon size={15} className="mt-0.5 shrink-0 text-muted" />
                <span className="min-w-0"><span className="block text-sm font-medium">{t.name}</span><span className="line-clamp-2 text-xs text-faint">{t.description}</span></span>
              </button>
            )
          })}
        </div>
      </Section>
    </>
  )
}

function Layouts() {
  const { state, dispatch, undoable, toast } = useStore()
  const ws = activeWorkspace(state)
  const [name, setName] = useState('')
  const fmt = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  return (
    <>
      <Section title={`Salvar ${ws.name} como layout`} hint="Um layout é uma cópia da composição de widgets (com seus conteúdos). Mudanças depois não alteram o layout salvo.">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); dispatch({ type: 'layout/save', name: name || `${ws.name} · ${fmt(Date.now())}` }); setName(''); toast('Layout salvo.') }}>
          <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={`${ws.name} · ${fmt(Date.now())}`} aria-label="Nome do layout" />
          <Button type="submit" variant="primary"><Save size={14} /> Salvar</Button>
        </form>
      </Section>
      <Section title="Layouts salvos" hint={`Aplicar substitui os widgets de ${ws.name}. Dá para desfazer por alguns segundos.`}>
        {state.layouts.length === 0 ? (
          <p className="text-sm text-faint">Nenhum layout salvo ainda.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {state.layouts.map((l) => (
              <div key={l.id} className={`flex flex-col gap-1 rounded-lg border px-3 py-2 ${ws.layoutId === l.id ? 'border-accent/50' : 'border-line'}`}>
                <div className="flex items-center gap-1 text-[0.93rem]">
                  <InlineName value={l.name} label="Nome do layout" onSave={(v) => dispatch({ type: 'layout/rename', id: l.id, name: v })} />
                  <HoldButton label={`Substituir "${l.name}" pela composição atual de ${ws.name}`} onConfirm={() => { dispatch({ type: 'layout/overwrite', id: l.id }); toast(`"${l.name}" atualizado.`) }}>
                    <Upload size={14} />
                  </HoldButton>
                  <HoldButton label={`Excluir "${l.name}"`} onConfirm={() => undoable({ type: 'layout/delete', id: l.id }, `Layout "${l.name}" excluído.`)}>
                    <Trash2 size={14} />
                  </HoldButton>
                  <Button className="ml-1 h-7 px-2.5 text-xs" onClick={() => undoable({ type: 'layout/apply', id: l.id }, `"${l.name}" aplicado em ${ws.name}.`)}>Aplicar</Button>
                </div>
                <div className="text-xs text-faint">{l.widgets.length} widgets · atualizado {fmt(l.updatedAt)}{ws.layoutId === l.id ? ' · em uso aqui' : ''}</div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  )
}

function Data() {
  const { state, status, saveError, loadInfo, dispatch } = useStore()
  const label = { loading: 'Carregando…', saving: 'Salvando…', saved: 'Tudo salvo', error: 'Falha ao salvar' }[status]
  return (
    <>
      <Section title="Armazenamento">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted">Estado</dt>
          <dd className={status === 'error' ? 'text-danger' : ''}>{label}{saveError ? ` · ${saveError}` : ''}</dd>
          <dt className="text-muted">Origem</dt>
          <dd>{loadInfo?.source === 'backup' ? 'Recuperado do backup' : loadInfo?.source === 'fresh' ? 'Novo' : 'Arquivo principal'}</dd>
          {loadInfo?.path && (<><dt className="text-muted">Arquivo</dt><dd className="break-all font-mono text-xs text-muted select-text">{loadInfo.path}</dd></>)}
        </dl>
        <p className="mt-2 text-xs text-faint">Tudo é gravado no banco SQLite antes de aparecer como salvo. Um backup completo é feito por dia (os 7 últimos ficam guardados).</p>
      </Section>
      {isDesktop && <Backups />}
      {isDesktop && <Diagnostics />}
      <Section title="Atalhos de teclado" hint="Válidos com o VertigOS em foco. Atalhos globais: captura rápida (Geral) e rotinas (widget Automações).">
        <div className="flex flex-col gap-1">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between text-sm"><span className="text-muted">{d}</span><Kbd>{k}</Kbd></div>
          ))}
        </div>
      </Section>
      <Section title="Configuração inicial">
        <Button onClick={() => dispatch({ type: 'state/replace', state: { ...state, onboarded: false } })}>Refazer configuração inicial</Button>
      </Section>
    </>
  )
}


const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`

function Backups() {
  const { toast } = useStore()
  const [list, setList] = useState<{ name: string; size: number; at: number }[]>()
  const load = () => api.backups.list().then(setList, (e) => toast(String(e?.message ?? e)))
  useEffect(() => { load() }, [])
  return (
    <Section title="Backups" hint="Restaurar volta todos os dados para aquele momento. Os dados atuais ficam guardados numa cópia ao lado do banco.">
      <div className="flex flex-col gap-1">
        {list?.length === 0 && <p className="text-sm text-faint">Nenhum backup ainda.</p>}
        {list?.map((b) => (
          <div key={b.name} className="flex items-center gap-2 text-sm">
            <span className="flex-1 truncate">{new Date(b.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}<span className="text-faint"> · {mb(b.size)}{b.name.includes('manual') ? ' · manual' : b.name.includes('pre-') ? ' · antes de atualização' : ''}</span></span>
            <Button className="h-7 px-2 text-xs" onClick={() => api.backups.restore(b.name).catch((e) => toast(String(e?.message ?? e)))}>Restaurar…</Button>
          </div>
        ))}
        <Button className="mt-1 h-7 self-start px-2 text-xs" onClick={() => api.backups.now().then(() => { toast('Backup feito.'); load() }, (e) => toast(`Backup falhou: ${e?.message ?? e}`))}>
          <Save size={13} /> Fazer backup agora
        </Button>
      </div>
    </Section>
  )
}

function Diagnostics() {
  const { toast } = useStore()
  const [d, setD] = useState<Diagnostics>()
  const load = () => api.diag.info().then(setD, (e) => toast(String(e?.message ?? e)))
  useEffect(() => { load() }, [])
  if (!d) return null
  const healthy = d.db.integrity === 'ok'
  return (
    <Section title="Diagnóstico" hint="Para entender um problema. Não inclui o conteúdo das suas notas, tarefas ou mídias.">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Banco</dt><dd className={healthy ? '' : 'text-danger'}>{healthy ? 'Íntegro' : `Problema: ${d.db.integrity}`} · {mb(d.db.sizeBytes)} · esquema v{d.db.schema}</dd>
        <dt className="text-muted">Registros</dt><dd>{Object.entries(d.db.counts).map(([k, n]) => `${k} ${n}`).join(' · ') || 'nenhum'}{d.db.trash ? ` · lixeira ${d.db.trash}` : ''}</dd>
        <dt className="text-muted">Backups</dt><dd>{d.backups}{d.lastBackup && ` · último: ${d.lastBackup.replace(/^vertigos-|\.db$/g, '')}`}</dd>
        <dt className="text-muted">Memória</dt><dd>{d.memoryMB} MB em {d.processes} processos · aberto há {d.uptimeMin} min</dd>
        <dt className="text-muted">Versões</dt><dd className="text-xs">VertigOS {d.app} · Tauri {d.tauri} · WebView2 {d.webview} · SQLite {d.sqlite} · {d.os}</dd>
        <dt className="text-muted">Erros recentes</dt><dd className="text-xs">{d.log.length ? `${d.log.length} no log` : 'nenhum'}</dd>
      </dl>
      {d.log.length > 0 && <pre className="mt-2 max-h-32 overflow-auto rounded-md bg-s1 p-2 text-[0.7rem] text-muted select-text">{d.log.join('\n')}</pre>}
      <div className="mt-2 flex gap-2">
        <Button className="h-7 px-2 text-xs" onClick={load}><RefreshCw size={13} /> Atualizar</Button>
        <Button className="h-7 px-2 text-xs" onClick={() => api.copyText(JSON.stringify(d, null, 2)).then(() => toast('Diagnóstico copiado.'))}>Copiar diagnóstico</Button>
        <Button className="h-7 px-2 text-xs" onClick={() => api.diag.openFolder()}>Abrir pasta de dados</Button>
      </div>
    </Section>
  )
}

function StartAtLogin() {
  const [on, setOn] = useState<boolean>()
  const [err, setErr] = useState('')
  useEffect(() => { api.system.getLogin().then(setOn) }, [])
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!on} disabled={on === undefined}
          onChange={(e) => api.system.setLogin(e.target.checked).then((v) => { setOn(v); setErr(v === e.target.checked ? '' : 'O Windows não aceitou a mudança.') }, (x) => setErr(String(x?.message ?? x)))} />
        Abrir ao entrar no Windows
      </label>
      {err && <p className="text-xs text-danger" role="status">{err}</p>}
    </div>
  )
}

/** Press the new combination; it only replaces the old one if Windows lets us register it. */
function CaptureKey() {
  const [cur, setCur] = useState<CaptureShortcut>()
  const [recording, setRecording] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { api.capture.getShortcut().then(setCur) }, [])

  const onKey = async (e: React.KeyboardEvent) => {
    e.preventDefault()
    if (e.key === 'Escape') { setRecording(false); return }
    const accel = accelerator(e)
    if (accel === null) return
    if (!accel) { setMsg('Use Ctrl ou Alt junto com outra tecla.'); return }
    setRecording(false)
    const r = await api.capture.setShortcut(accel).catch((err) => ({ accelerator: cur?.accelerator ?? '', registered: false, error: String(err?.message ?? err) }))
    setCur(r)
    setMsg(r.registered && r.accelerator === accel ? 'Atalho salvo.' : `${prettyKey(accel)} não pôde ser usado: ${r.error}`)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        {recording ? (
          <button autoFocus onKeyDown={onKey} onBlur={() => setRecording(false)} className="h-8 rounded-lg border border-accent bg-s1 px-3 text-sm text-muted">
            Pressione a combinação… (Esc cancela)
          </button>
        ) : (
          <>
            {cur && <Kbd>{prettyKey(cur.accelerator)}</Kbd>}
            <Button className="h-7 px-2 text-xs" onClick={() => { setMsg(''); setRecording(true) }}>Alterar</Button>
          </>
        )}
      </div>
      {cur && !cur.registered && !msg && <p className="text-xs text-danger">Inativo: {cur.error}</p>}
      {msg && <p className="text-xs text-muted" role="status">{msg}</p>}
    </div>
  )
}

function ThemePicker() {
  const { state, dispatch } = useStore()
  return (
    <div role="group" aria-label="Tema" className="flex rounded-lg border border-line p-0.5 text-sm">
      {THEMES.map((t) => (
        <button key={t.id} aria-pressed={state.prefs.theme === t.id} onClick={() => dispatch({ type: 'prefs/set', patch: { theme: t.id } })}
          className={`flex-1 rounded-md px-2.5 py-1.5 ${state.prefs.theme === t.id ? 'bg-s3 text-fg' : 'text-muted hover:text-fg'}`}>{t.label}</button>
      ))}
    </div>
  )
}

/** State of the Ditado function, Handy's own shortcuts, and the latest dictations (to send to the inbox). */
function Dictation() {
  const { toast } = useStore()
  const [st, setSt] = useState<Awaited<ReturnType<typeof api.dictation.status>>>()
  const [items, setItems] = useState<{ id: number; at: number; text: string }[]>([])
  useEffect(() => {
    let alive = true
    const load = () => Promise.all([api.dictation.status(), api.dictation.history(5)]).then(([s, h]) => { if (alive) { setSt(s); setItems(h) } }, () => {})
    load()
    const id = setInterval(load, 3000)
    return () => { alive = false; clearInterval(id) }
  }, [])
  if (!st) return <p className="text-sm text-faint">Verificando o Handy…</p>
  if (!st.installed) {
    return (
      <div className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted">O Handy não está instalado. Ele é gratuito, de código aberto e transcreve no seu computador.</p>
        <Button variant="primary" onClick={() => api.dictation.install()}>Baixar o Handy</Button>
        <p className="text-xs text-faint">Ou no terminal: <code className="rounded bg-s3 px-1">winget install cjpais.Handy</code></p>
      </div>
    )
  }
  const b = st.bindings
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="flex items-center gap-2">
        <span className={`size-2 rounded-full ${st.running ? 'bg-ok' : 'bg-warn'}`} />
        {st.running ? 'Ativo no computador inteiro' : 'O Handy não está aberto'}
        {!st.running && <Button className="ml-auto" onClick={() => api.dictation.ensure().then(() => toast('Abrindo o Handy…'))}>Abrir agora</Button>}
      </p>
      <p className="text-muted">
        Em qualquer programa: <Kbd>{b?.transcribe ?? 'Ctrl+Espaço'}</Kbd> começa, fale, aperte de novo e o texto aparece onde está o cursor.
        {b?.cancel && <> <Kbd>{b.cancel}</Kbd> cancela.</>}
      </p>
      {b?.postProcess && b.postProcess === 'Ctrl+Shift+Espaço' && <p className="text-xs text-warn">O Handy usa Ctrl+Shift+Espaço, o mesmo atalho padrão da Captura rápida. Troque um dos dois (a captura, aqui em cima; o Handy, nas configurações dele).</p>}
      <div className="flex gap-2"><Button onClick={() => api.dictation.openHandy()}>Configurações do Handy (modelo, idioma, atalhos)</Button></div>
      {items.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-faint">Últimos ditados</p>
          <ul className="flex flex-col gap-1">
            {items.map((it) => (
              <li key={it.id} className="flex items-start gap-2 rounded-md border border-line p-2">
                <p className="min-w-0 flex-1 text-sm">{it.text}<span className="block text-xs text-faint">{new Date(it.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span></p>
                <Button className="shrink-0" onClick={() => save('inbox', { text: it.text }).then(() => toast('Na Caixa de entrada.'), (e) => toast(String(e)))}>Caixa de entrada</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
