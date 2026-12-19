import { ArrowDown, ArrowLeft, ArrowUp, Check, Play, Plus, Trash2, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, IconButton, Kbd, TextInput } from '../../components/ui.tsx'
import type { Routine, RoutineAction } from '../../lib/entities.ts'
import { accelerator, prettyKey } from '../../lib/keys.ts'
import { DataGate, errMsg, SaveBadge, uid, useAutosave, type Collection, type RoutineRun, type WidgetContext, type WidgetProps } from '../sdk.ts'
import { applyRun } from './logic.ts'

const KINDS: [RoutineAction['kind'], string][] = [['app', 'Programa'], ['folder', 'Pasta'], ['file', 'Arquivo'], ['url', 'Site'], ['script', 'Script autorizado (.bat/.cmd)']]

type Ctx = WidgetContext<'routines' | 'shortcuts'>

export default function RoutinesWidget({ ctx }: WidgetProps<'routines' | 'shortcuts'>) {
  const routines = ctx.useCollection('routines')
  const { items, error, retry } = routines
  const { workspaces, goToWorkspace, toast, isDesktop, native: { routines: api } } = ctx
  const [openId, setOpenId] = useState<string>()
  const [last, setLast] = useState<Record<string, RoutineRun>>({})
  const [keys, setKeys] = useState<Awaited<ReturnType<typeof api.keys>>>({})
  useEffect(() => { api.keys().then(setKeys, () => {}) }, [items, api])
  ctx.useOpenRequest(useCallback((id: string) => setOpenId(id), []))

  const rec = items?.find((r) => r.id === openId)
  if (rec) return <RoutineEditor key={rec.id} ctx={ctx} routines={routines} r={rec} onBack={() => setOpenId(undefined)} />

  const run = async (r: Routine) => {
    try {
      const res = await api.run(r.id)
      setLast((l) => ({ ...l, [r.id]: res }))
      applyRun(res, goToWorkspace, toast, workspaces.map((w) => w.id))
    } catch (e) { toast(errMsg(e)) }
  }

  const create = async () => {
    try { setOpenId((await routines.save({ name: 'Nova rotina', actions: [] })).id) } catch (e) { toast(errMsg(e)) }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <p className="flex-1 text-xs text-muted">Abra programas, pastas, arquivos e sites de uma vez.</p>
        <Button className="h-7 shrink-0 px-2 text-xs" onClick={create}><Plus size={13} /> Nova rotina</Button>
      </div>
      <DataGate items={items} error={error} retry={retry}>
        {!items?.length ? (
          <div className="flex flex-1 flex-col items-center justify-start gap-2 p-4 pt-10 text-center text-sm text-faint">
            <p>Crie uma rotina como "Edição de vídeo": abre o editor, a pasta do projeto, o roteiro e as referências.</p>
            <Button onClick={create}><Plus size={14} /> Nova rotina</Button>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Rotinas">
            {items.map((r) => {
              const ws = workspaces.find((w) => w.id === r.workspaceId)
              const k = keys[r.id]
              return (
                <li key={r.id} className="border-b border-line px-2 py-1.5 last:border-0">
                  <div className="flex items-center gap-1">
                    <IconButton size="sm" label={`Executar ${r.name}`} onClick={() => run(r)} disabled={!isDesktop}><Play size={14} /></IconButton>
                    <button onClick={() => setOpenId(r.id)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-sm">{r.name}</p>
                      <p className="truncate text-[0.72rem] text-faint">
                        {r.actions?.length ?? 0} ações{ws && ` · abre ${ws.name}`}{r.hotkey && ` · ${prettyKey(r.hotkey)}`}
                        {k?.error && <span className="text-danger"> · atalho inativo: {k.error}</span>}
                      </p>
                    </button>
                  </div>
                  {last[r.id] && (
                    <ul className="ml-8 mt-1 flex flex-col gap-0.5 text-xs" aria-label={`Resultado de ${r.name}`}>
                      {last[r.id].results.map((x) => (
                        <li key={x.id} className={`flex gap-1 ${x.ok ? 'text-muted' : 'text-danger'}`}>
                          {x.ok ? <Check size={12} className="mt-0.5 shrink-0" /> : <X size={12} className="mt-0.5 shrink-0" />}
                          <span className="truncate">{x.label}{x.error && `: ${x.error}`}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </DataGate>
    </div>
  )
}

function RoutineEditor({ ctx, routines, r, onBack }: { ctx: Ctx; routines: Collection<Routine>; r: Routine; onBack: () => void }) {
  const { workspaces, goToWorkspace, toast, isDesktop, native: { routines: api, shortcuts } } = ctx
  const { draft, edit, state: saveState, flush, discard } = useAutosave(routines, r, {
    name: r.name, workspaceId: r.workspaceId, hotkey: r.hotkey, actions: r.actions ?? [],
  })
  const [recording, setRecording] = useState(false)
  const [keyErr, setKeyErr] = useState<string>()
  // The main process re-registers hotkeys after each save; show whether this one took.
  useEffect(() => {
    if (!draft.hotkey) { setKeyErr(undefined); return }
    const t = setTimeout(() => api.keys().then((k) => setKeyErr(k[r.id]?.error), () => {}), 1200)
    return () => clearTimeout(t)
  }, [draft.hotkey, r.id, api])

  const setActions = (actions: RoutineAction[]) => edit({ actions })
  const upd = (i: number, p: Partial<RoutineAction>) => setActions(draft.actions.map((a, j) => (j === i ? { ...a, ...p } : a)))
  const move = (i: number, d: number) => {
    const a = [...draft.actions]
    ;[a[i], a[i + d]] = [a[i + d], a[i]]
    setActions(a)
  }
  const pick = async (i: number) => {
    const kind = draft.actions[i].kind
    try {
      const p = await shortcuts.pick(kind === 'script' || kind === 'url' ? 'file' : kind)
      if (p) upd(i, { target: p })
    } catch (e) { toast(errMsg(e)) }
  }

  const runNow = async () => {
    await flush()
    try { applyRun(await api.run(r.id), goToWorkspace, toast, workspaces.map((w) => w.id)) } catch (e) { toast(errMsg(e)) }
  }

  const del = async () => {
    try {
      discard()
      await routines.remove(r.id)
      onBack()
      toast(`Rotina excluída: ${draft.name}`, () => { routines.restore(r.id) })
    } catch (e) { toast(errMsg(e)) }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1">
        <IconButton size="sm" label="Voltar para as rotinas" onClick={async () => { await flush(); onBack() }}><ArrowLeft size={15} /></IconButton>
        <SaveBadge state={saveState} />
        {isDesktop && <Button className="h-7 px-2 text-xs" onClick={runNow}><Play size={13} /> Executar agora</Button>}
        <IconButton size="sm" label="Excluir rotina" onClick={del}><Trash2 size={14} /></IconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <input value={draft.name} onChange={(e) => edit({ name: e.target.value })} aria-label="Nome da rotina" placeholder="Nome (ex.: Edição de vídeo)"
          autoFocus={r.name === 'Nova rotina'} className="bg-transparent text-lg font-medium placeholder:text-faint focus:outline-none" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
          <label className="flex items-center gap-1.5">Ao executar, ir para
            <select value={draft.workspaceId ?? ''} onChange={(e) => edit({ workspaceId: e.target.value || undefined })} className="h-8 rounded-md border border-line bg-s1 px-2 text-sm">
              <option value="">(ficar onde estou)</option>
              {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-1.5">Atalho global
            {recording ? (
              <button autoFocus onBlur={() => setRecording(false)} className="h-8 rounded-lg border border-accent bg-s1 px-3 text-sm"
                onKeyDown={(e) => {
                  e.preventDefault()
                  if (e.key === 'Escape') return setRecording(false)
                  const a = accelerator(e)
                  if (a === null) return
                  if (!a) return toast('Use Ctrl ou Alt junto com outra tecla.')
                  setRecording(false)
                  edit({ hotkey: a })
                }}>Pressione a combinação… (Esc cancela)</button>
            ) : (
              <>
                {draft.hotkey && <Kbd>{prettyKey(draft.hotkey)}</Kbd>}
                <Button className="h-7 px-2 text-xs" onClick={() => setRecording(true)}>{draft.hotkey ? 'Alterar' : 'Definir'}</Button>
                {draft.hotkey && <IconButton size="sm" label="Remover atalho" onClick={() => edit({ hotkey: undefined })}><X size={12} /></IconButton>}
              </>
            )}
          </div>
        </div>
        {keyErr && <p className="text-xs text-danger" role="status">Atalho inativo: {keyErr}</p>}

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted">Ações, na ordem em que abrem</p>
          {draft.actions.map((a, i) => (
            <div key={a.id} className="flex items-center gap-1">
              <select value={a.kind} aria-label="Tipo" onChange={(e) => upd(i, { kind: e.target.value as RoutineAction['kind'] })} className="h-8 w-32 shrink-0 rounded-md border border-line bg-s1 px-1 text-xs">
                {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <TextInput value={a.target} onChange={(e) => upd(i, { target: e.target.value })} aria-label="Destino" className="h-8 min-w-0 flex-1 text-xs"
                placeholder={a.kind === 'url' ? 'https://…' : 'C:\\caminho\\completo'} />
              {a.kind !== 'url' && isDesktop && <Button className="h-8 shrink-0 px-2 text-xs" onClick={() => pick(i)}>Escolher…</Button>}
              <IconButton size="sm" label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={12} /></IconButton>
              <IconButton size="sm" label="Descer" disabled={i === draft.actions.length - 1} onClick={() => move(i, 1)}><ArrowDown size={12} /></IconButton>
              <IconButton size="sm" label="Remover ação" onClick={() => setActions(draft.actions.filter((_, j) => j !== i))}><X size={12} /></IconButton>
            </div>
          ))}
          <Button variant="ghost" className="self-start text-xs" onClick={() => setActions([...draft.actions, { id: uid(), kind: 'app', target: '' }])}>
            <Plus size={13} /> Adicionar ação
          </Button>
          <p className="text-[0.7rem] text-faint">
            <Zap size={10} className="-mt-0.5 inline" /> Cada caminho é conferido na hora de executar. Scripts .bat/.cmd pedem sua autorização na primeira vez e de novo se o arquivo mudar; instaladores nunca são executados.
          </p>
        </div>
      </div>
    </div>
  )
}
