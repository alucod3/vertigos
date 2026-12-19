import { Eye, Plus, Store, X } from 'lucide-react'
import { useCallback } from 'react'
import { setStoreOpen } from './ModuleStore.tsx'
import { widget, activeWorkspace, type WidgetType } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { installed, widgetDef } from '../widgets/index.ts'
import { Button, IconButton, Modal } from './ui.tsx'

export const revealWidget = (id: string) =>
  setTimeout(() => {
    const el = document.getElementById(`w-${id}`)
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    el?.focus({ preventScroll: true })
  }, 60)

export function addWidgetOfType(dispatch: ReturnType<typeof useStore>['dispatch'], type: WidgetType) {
  const def = widgetDef(type)
  const w = widget(type, { size: def?.size ?? 'md', span: def?.span ?? 1 })
  dispatch({ type: 'widget/add', widget: w })
  revealWidget(w.id)
}

/** Brings a widget of this type into view: here, else in the workspace that has one, else adds it here. */
export function useShowWidget() {
  const { state, dispatch } = useStore()
  return useCallback((type: WidgetType) => {
    const here = activeWorkspace(state).widgets.find((w) => w.type === type)
    if (here) {
      if (here.hidden || here.collapsed) dispatch({ type: 'widget/update', id: here.id, patch: { hidden: false, collapsed: false } })
      revealWidget(here.id)
      return
    }
    const ws = state.workspaces.find((x) => x.widgets.some((w) => w.type === type && !w.hidden))
    const there = ws?.widgets.find((w) => w.type === type && !w.hidden)
    if (ws && there) {
      dispatch({ type: 'workspace/activate', id: ws.id })
      if (there.collapsed) dispatch({ type: 'widget/update', id: there.id, patch: { collapsed: false } })
      revealWidget(there.id)
      return
    }
    addWidgetOfType(dispatch, type)
  }, [state, dispatch])
}

export function AddWidgetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const ws = activeWorkspace(state)
  const hidden = ws.widgets.filter((w) => w.hidden)
  const modules = installed(state.prefs.removed)
  const categories = [...new Set(modules.map((d) => d.category))]

  return (
    <Modal open={open} onClose={onClose} label="Adicionar widget" className="mx-auto mt-[8vh] w-[min(32rem,calc(100vw-2rem))]">
      <div className="anim-in rounded-xl border border-line-strong bg-s1 shadow-2xl shadow-black/50">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-semibold">Adicionar widget a {ws.name}</h2>
          <IconButton label="Fechar" onClick={onClose}><X size={16} /></IconButton>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-2">
          {hidden.length > 0 && (
            <Group title="Ocultos neste workspace">
              {hidden.map((w) => {
                const def = widgetDef(w.type)
                return (
                  <Row key={w.id} icon={def?.icon} name={w.title ?? def?.name ?? w.type} description="Oculto. Restaure para mostrar de novo, no primeiro espaço livre.">
                    <Button onClick={() => { dispatch({ type: 'widget/update', id: w.id, patch: { hidden: false } }); revealWidget(w.id); onClose() }}>
                      <Eye size={14} /> Restaurar
                    </Button>
                  </Row>
                )
              })}
            </Group>
          )}
          {categories.map((c) => (
            <Group key={c} title={c}>
              {modules.filter((d) => d.category === c).map((d) => (
                <Row key={d.id} icon={d.icon} name={d.name} description={d.description}>
                  <Button onClick={() => { addWidgetOfType(dispatch, d.id); onClose() }}>
                    <Plus size={14} /> Adicionar
                  </Button>
                </Row>
              ))}
            </Group>
          ))}
          <button onClick={() => { onClose(); setStoreOpen(true) }} className="mx-3 mb-2 mt-1 flex w-[calc(100%-1.5rem)] items-center gap-2 rounded-lg border border-dashed border-line px-3 py-2 text-left text-sm text-muted hover:border-line-strong hover:text-fg">
            <Store size={15} /> Mais módulos na loja{state.prefs.removed.length ? ` (${state.prefs.removed.length} disponíveis)` : ''}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-1">
      <h3 className="px-3 pb-1 pt-2 text-[0.8125rem] font-medium uppercase tracking-wide text-faint">{title}</h3>
      {children}
    </div>
  )
}

function Row({ icon: Icon, name, description, children }: { icon?: React.ComponentType<{ size?: number; className?: string }>; name: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-s2">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-s2">
        {Icon && <Icon size={17} className="text-muted" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[0.93rem] font-medium">{name}</div>
        <div className="text-xs text-muted">{description}</div>
      </div>
      {children}
    </div>
  )
}
