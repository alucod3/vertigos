import { Check, Plus, Search, X } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { fold } from '../../electron/entities.ts'
import { activeWorkspace } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { FEATURES, WIDGETS } from '../widgets/registry.ts'
import { addWidgetOfType } from './AddWidgetDialog.tsx'
import { Button, IconButton, Modal, TextInput } from './ui.tsx'

// The module store: every widget type is a module you install or remove. Removed modules are not loaded and start
// nothing; their widgets and data are kept and come back on reinstall. Opened from the top bar or Ctrl+K.
let open = false
const subs = new Set<() => void>()
export const setStoreOpen = (v: boolean) => { open = v; subs.forEach((f) => f()) }
const useOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => open)

type Filter = 'all' | 'installed' | 'available'

export function ModuleStore() {
  const isOpen = useOpen()
  const { state, dispatch, undoable } = useStore()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const removed = state.prefs.removed
  const ws = activeWorkspace(state)
  const count = (type: string) => state.workspaces.reduce((n, w) => n + w.widgets.filter((x) => x.type === type).length, 0)
  const words = fold(q).split(/\s+/).filter(Boolean)
  const all = [...WIDGETS, ...FEATURES.map((f) => ({ ...f, category: 'Funções do sistema', feature: true }))]
  const list = all.filter((d) => (filter === 'all' || (filter === 'installed') === !removed.includes(d.type)) && words.every((w) => fold(`${d.name} ${d.description} ${d.category}`).includes(w)))
  const categories = [...new Set(list.map((d) => d.category))]
  const install = (type: string, add: boolean) => {
    dispatch({ type: 'prefs/set', patch: { removed: removed.filter((t) => t !== type) } })
    if (add) { addWidgetOfType(dispatch, type as never); setStoreOpen(false) }
  }
  const uninstall = (type: string, name: string) => {
    const n = count(type)
    undoable({ type: 'prefs/set', patch: { removed: [...removed, type] } }, n ? `${name} removido; ${n} widget(s) guardado(s) até reinstalar.` : `${name} removido.`)
  }

  return (
    <Modal open={isOpen} onClose={() => setStoreOpen(false)} label="Loja de módulos" className="mx-auto mt-[6vh] w-[min(46rem,calc(100vw-2rem))]">
      <div className="anim-in flex max-h-[86vh] flex-col rounded-xl border border-line-strong bg-s1 shadow-2xl shadow-black/50">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">Loja de módulos</h2>
            <p className="text-sm text-muted">Instale só o que usa. Removido, um módulo não carrega nem roda nada; os dados dele ficam guardados.</p>
          </div>
          <IconButton label="Fechar (Esc)" onClick={() => setStoreOpen(false)}><X size={16} /></IconButton>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
          <div className="relative min-w-48 flex-1">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <TextInput autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar módulos" aria-label="Buscar módulos" className="w-full pl-8" />
          </div>
          <div role="group" aria-label="Mostrar" className="flex rounded-lg border border-line p-0.5 text-sm">
            {([['all', 'Todos'], ['installed', 'Instalados'], ['available', 'Disponíveis']] as const).map(([id, label]) => (
              <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)} className={`rounded-md px-2.5 py-1 ${filter === id ? 'bg-s3 text-fg' : 'text-muted hover:text-fg'}`}>
                {label} <span className="text-faint">{all.filter((d) => id === 'all' || (id === 'installed') === !removed.includes(d.type)).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {!list.length && <p className="py-8 text-center text-sm text-muted">Nenhum módulo encontrado.</p>}
          {categories.map((c) => (
            <section key={c} className="mb-5 last:mb-0" aria-label={c}>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">{c}</h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-2">
                {list.filter((d) => d.category === c).map((d) => {
                  const off = removed.includes(d.type)
                  const feature = 'feature' in d
                  const here = feature || ws.widgets.some((w) => w.type === d.type && !w.hidden)
                  return (
                    <li key={d.type} className="flex flex-col gap-2 rounded-xl border border-line bg-s2 p-3">
                      <div className="flex items-start gap-3">
                        <div className={`grid size-10 shrink-0 place-items-center rounded-lg ${off ? 'bg-s3 text-muted' : 'bg-accent/15 text-accent'}`}><d.icon size={19} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 font-medium">{d.name}{feature && <span className="rounded bg-s3 px-1.5 text-xs font-normal text-muted">Função</span>}{!off && <span className="flex items-center gap-0.5 text-xs font-normal text-ok"><Check size={12} /> instalado</span>}</p>
                          <p className="text-sm text-muted">{d.description}</p>
                        </div>
                      </div>
                      {d.weight && <p className="text-xs text-faint">{d.weight}</p>}
                      <div className="mt-auto flex gap-1.5">
                        {off ? (
                          <>
                            {feature
                              ? <Button variant="primary" onClick={() => install(d.type, false)}><Plus size={14} /> Instalar</Button>
                              : <>
                                <Button variant="primary" onClick={() => install(d.type, true)}><Plus size={14} /> Instalar e adicionar</Button>
                                <Button onClick={() => install(d.type, false)}>Só instalar</Button>
                              </>}
                          </>
                        ) : (
                          <>
                            {!here && <Button onClick={() => { addWidgetOfType(dispatch, d.type); setStoreOpen(false) }}><Plus size={14} /> Adicionar em {ws.name}</Button>}
                            <Button variant="ghost" className="ml-auto" aria-label={`Remover o módulo ${d.name}`} onClick={() => uninstall(d.type, d.name)}>Remover</Button>
                          </>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Modal>
  )
}
