import { Check, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '../lib/api.ts'
import { patch } from '../lib/data.ts'
import type { Entity, RecordOf } from '../../electron/entities.ts'
import { addWidgetOfType, revealWidget } from '../components/AddWidgetDialog.tsx'
import { Button } from '../components/ui.tsx'
import { activeWorkspace, type WidgetType } from '../state/model.ts'
import { useStore } from '../state/store.tsx'

/** Loading / failed-to-load states shared by every data widget. */
export function DataGate({ items, error, retry, children }: { items: unknown[] | undefined; error?: string; retry: () => void; children: ReactNode }) {
  if (error && !items?.length) return (
    <div className="flex flex-col items-start gap-2 p-4 text-sm">
      <p className="text-danger">Não foi possível carregar: {error}</p>
      <Button onClick={retry}>Tentar de novo</Button>
    </div>
  )
  if (!items) return <div className="flex items-center gap-2 p-4 text-sm text-faint"><Loader2 size={14} className="animate-spin" /> Carregando…</div>
  return <>{children}</>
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

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
export function ago(ts: number) {
  const s = (ts - Date.now()) / 1000
  if (Math.abs(s) < 60) return 'agora'
  if (Math.abs(s) < 3600) return rtf.format(Math.round(s / 60), 'minute')
  if (Math.abs(s) < 86400) return rtf.format(Math.round(s / 3600), 'hour')
  return rtf.format(Math.round(s / 86400), 'day')
}

/** "2026-12-18" → "hoje", "amanhã", "ontem" or "18 dez". */
export function dueLabel(due: string, today: string) {
  const d = (Date.parse(due) - Date.parse(today)) / 86400000
  if (d === 0) return 'hoje'
  if (d === 1) return 'amanhã'
  if (d === -1) return 'ontem'
  return new Date(`${due}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
}

export type SaveState = 'saved' | 'saving' | { error: string }

/**
 * Local draft of a record that saves 600 ms after the last edit and on leave (unmount, window close).
 * A failed save stays pending and is retried on the next edit or on leave.
 */
export function useAutosave<E extends Entity, D extends Partial<RecordOf<E>>>(entity: E, rec: RecordOf<E>, initial: D) {
  const [draft, setDraft] = useState(initial)
  const [state, setState] = useState<SaveState>('saved')
  const dirty = useRef(false)
  const latest = useRef({ draft, rec })
  latest.current = { draft, rec }

  const flush = useCallback(async () => {
    if (!dirty.current) return
    dirty.current = false
    setState('saving')
    try {
      await patch(entity, latest.current.rec, latest.current.draft)
      if (!dirty.current) setState('saved')
    } catch (e) {
      dirty.current = true
      setState({ error: errMsg(e) })
    }
  }, [entity])

  useEffect(() => {
    if (!dirty.current) return
    const t = setTimeout(flush, 600)
    return () => clearTimeout(t)
  }, [draft, flush])

  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [flush])

  const edit = useCallback((p: Partial<D>) => { dirty.current = true; setDraft((d) => ({ ...d, ...p })) }, [])
  /** Drop pending changes (the record is being deleted). */
  const discard = useCallback(() => { dirty.current = false }, [])
  return { draft, edit, state, flush, discard }
}

export function SaveBadge({ state }: { state: SaveState }) {
  return (
    <span className="flex-1 truncate px-1 text-xs" aria-live="polite">
      {state === 'saved' && <span className="flex items-center gap-1 text-faint"><Check size={12} /> Salvo</span>}
      {state === 'saving' && <span className="flex items-center gap-1 text-faint"><Loader2 size={12} className="animate-spin" /> Salvando…</span>}
      {typeof state === 'object' && <span className="text-danger">Não salvo: {state.error}</span>}
    </span>
  )
}

/** Copies through the desktop app (works without window focus), or the page clipboard in the browser preview. */
export const copyToClipboard = (text: string) => api.copyText(text)
