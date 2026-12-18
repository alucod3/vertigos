import { Check, LayoutGrid, Plus } from 'lucide-react'
import { setEditing, useEditing } from '../state/layoutEdit.ts'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { bento, fixedRem, MIN_REM, sectionSize, weight } from './bento.ts'
import type { Workspace } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { WidgetFrame } from './WidgetFrame.tsx'
import { Button } from './ui.tsx'

const COL_MIN = 22 // rem; below two of these side by side, the grid is a single column
const scrollPos = new Map<string, number>() // per-workspace scroll, kept for the session

export function WorkspaceView({ ws, onAddWidget }: { ws: Workspace; onAddWidget: () => void }) {
  const { state, dispatch } = useStore()
  const fit = state.prefs.fit
  const [focusId, setFocusId] = useState<string>()
  // Esc leaves focus mode (unless a menu or dialog already used the key).
  useEffect(() => {
    if (!focusId) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) setFocusId(undefined) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focusId])
  const editing = useEditing()
  // Esc also finishes adjusting.
  useEffect(() => {
    if (!editing) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) setEditing(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing])
  const scroller = useRef<HTMLDivElement>(null)
  const [cols, setCols] = useState(1)
  const [dragId, setDragId] = useState<string>()
  const [overId, setOverId] = useState<string>()

  useEffect(() => {
    const el = scroller.current!
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const ro = new ResizeObserver(([e]) => setCols(e.contentRect.width >= COL_MIN * 2 * rem ? 2 : 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    const el = scroller.current!
    el.scrollTop = scrollPos.get(ws.id) ?? 0
    return () => { scrollPos.set(ws.id, el.scrollTop) }
  }, [ws.id])

  const removed = state.prefs.removed
  const visible = ws.widgets.map((w, i) => ({ w, i })).filter((x) => !x.w.hidden && !removed.includes(x.w.type))
  const focused = visible.find((x) => x.w.id === focusId)

  const frame = (k: number, fitStyle?: CSSProperties) => {
    const { w, i } = visible[k]
    return (
      <WidgetFrame
        key={w.id}
        w={w}
        cols={cols}
        fitStyle={fitStyle}
        focused={focusId === w.id}
        onToggleFocus={() => setFocusId(focusId === w.id ? undefined : w.id)}
        upTo={k > 0 ? visible[k - 1].i : null}
        downTo={k < visible.length - 1 ? visible[k + 1].i : null}
        dragOver={!!dragId && overId === w.id && dragId !== w.id}
        onDragStart={() => setDragId(w.id)}
        onDragOver={() => setOverId(w.id)}
        onDrop={() => {
          if (dragId && dragId !== w.id) dispatch({ type: 'widget/move', id: dragId, to: i })
          setDragId(undefined)
          setOverId(undefined)
        }}
        onDragEnd={() => { setDragId(undefined); setOverId(undefined) }}
      />
    )
  }
  type Item = { k: number; size: (typeof visible)[number]['w']['size']; collapsed: boolean; span: 1 | 2 }
  const itemStyle = (x: Item): CSSProperties => {
    const fixed = fixedRem(x)
    return fixed !== undefined ? { flex: 'none', height: `${fixed}rem` } : { flex: `${weight(x)} 1 0`, minHeight: `${MIN_REM}rem` }
  }
  const fitted = () => {
    if (focused) return frame(visible.indexOf(focused), { flex: '1 1 0', minHeight: 0 })
    const items: Item[] = visible.map((x, k) => ({ k, size: x.w.size, collapsed: x.w.collapsed, span: x.w.span }))
    return bento(items, cols).map((sec, n) => {
      const { grow, min } = sectionSize(sec)
      const st: CSSProperties = grow ? { flex: `${grow} 1 0`, minHeight: `${min}rem` } : { flex: 'none', height: `${min}rem` }
      return sec.kind === 'band'
        ? <div key={n} className="flex min-h-0" style={st}>{frame(sec.item.k, { flex: '1 1 0', minWidth: 0 })}</div>
        : (
          <div key={n} className="flex min-h-0 gap-3" style={st}>
            {sec.columns.map((c, j) => (
              <div key={j} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">{c.map((x) => frame(x.k, itemStyle(x)))}</div>
            ))}
          </div>
        )
    })
  }

  return (
    <>
    {editing && (
      <div role="status" className="flex shrink-0 items-center gap-3 border-b border-accent/40 bg-accent/10 px-3 py-1.5 text-sm">
        <span className="min-w-0 flex-1 text-muted"><span className="font-medium text-fg">Modo ajustes.</span> Arraste pelo título para mudar de lugar; puxe o canto ◢ para mudar o tamanho.</span>
        <Button variant="primary" onClick={() => setEditing(false)}><Check size={15} /> Concluir <span className="text-xs opacity-70">Esc</span></Button>
      </div>
    )}
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" role="tabpanel" aria-label={ws.name}>
      {visible.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
          <LayoutGrid size={28} className="text-faint" />
          <div>
            <p className="font-medium">{ws.name} está vazio</p>
            <p className="mt-1 text-sm text-muted">Adicione widgets ou aplique um layout salvo.</p>
          </div>
          <Button variant="primary" onClick={onAddWidget}><Plus size={16} /> Adicionar widget</Button>
        </div>
      ) : fit ? (
        <div className="flex h-full flex-col gap-3 p-3">{fitted()}</div>
      ) : (
        <div
          className={cols === 1 ? 'flex min-h-full flex-col gap-3 p-3' : 'grid items-start gap-3 p-3'}
          style={cols === 1 ? undefined : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {visible.map((_, k) => frame(k))}
          <button
            onClick={onAddWidget}
            className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-faint transition-colors hover:border-line-strong hover:text-muted"
            style={{ gridColumn: `span ${cols}` }}
          >
            <Plus size={15} /> Adicionar widget
          </button>
        </div>
      )}
    </div>
    </>
  )
}
