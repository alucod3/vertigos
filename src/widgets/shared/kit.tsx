import { Check, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../components/ui.tsx'
import type { Base } from '../../lib/entities.ts'
import type { Collection } from '../sdk.ts'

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
export function useAutosave<R extends Base, D extends Partial<R>>(collection: Collection<R>, rec: R, initial: D) {
  const [draft, setDraft] = useState(initial)
  const [state, setState] = useState<SaveState>('saved')
  const dirty = useRef(false)
  const latest = useRef({ draft, rec, collection })
  latest.current = { draft, rec, collection }

  const flush = useCallback(async () => {
    if (!dirty.current) return
    dirty.current = false
    setState('saving')
    try {
      const { collection: c, rec: r, draft: d } = latest.current
      await c.patch(r, d)
      if (!dirty.current) setState('saved')
    } catch (e) {
      dirty.current = true
      setState({ error: errMsg(e) })
    }
  }, [])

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
