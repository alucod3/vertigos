import { LayoutGrid, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Workspace } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { WidgetFrame } from './WidgetFrame.tsx'
import { Button } from './ui.tsx'

const COL_MIN = 22 // rem; below two of these side by side, the grid is a single column
const scrollPos = new Map<string, number>() // per-workspace scroll, kept for the session

export function WorkspaceView({ ws, onAddWidget }: { ws: Workspace; onAddWidget: () => void }) {
  const { dispatch } = useStore()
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

  const visible = ws.widgets.map((w, i) => ({ w, i })).filter((x) => !x.w.hidden)

  return (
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
      ) : (
        <div
          className={cols === 1 ? 'flex min-h-full flex-col gap-3 p-3' : 'grid items-start gap-3 p-3'}
          style={cols === 1 ? undefined : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {visible.map(({ w, i }, k) => (
            <WidgetFrame
              key={w.id}
              w={w}
              cols={cols}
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
          ))}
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
  )
}
