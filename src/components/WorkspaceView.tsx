import { Check, LayoutGrid, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import GridLayout, { useContainerWidth, type EventCallback, type Layout, type LayoutItem } from 'react-grid-layout'
import { verticalCompactor } from 'react-grid-layout/core'
import 'react-grid-layout/css/styles.css'
import { setEditing, useEditing } from '../state/layoutEdit.ts'
import { COLS, TEMPLATES, templateFor, widget, type Workspace } from '../state/model.ts'
import { widgetDef } from '../widgets/index.ts'
import { useStore } from '../state/store.tsx'
import { nudgeLayout, type Nudge } from './nudge.ts'
import { WidgetFrame } from './WidgetFrame.tsx'
import { Button } from './ui.tsx'

/** rem. A row is as tall as a widget header, so a collapsed widget is exactly one row. */
const ROW_REM = 2.75
const GAP_REM = 0.75
/** Below this width the grid becomes one column, in reading order (and can't be rearranged). */
const NARROW_REM = 30
const scrollPos = new Map<string, number>() // per-workspace scroll, kept for the session

export function WorkspaceView({ ws, onAddWidget }: { ws: Workspace; onAddWidget: () => void }) {
  const { state, dispatch } = useStore()
  const fit = state.prefs.fit
  const editing = useEditing()
  const [focusId, setFocusId] = useState<string>()
  // Esc leaves focus mode, then adjusting (unless a menu or dialog already used the key).
  useEffect(() => {
    if (!focusId && !editing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      if (focusId) setFocusId(undefined)
      else setEditing(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focusId, editing])

  const scroller = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  const { width, containerRef, mounted } = useContainerWidth()
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setHeight(e.contentRect.height))
    ro.observe(scroller.current!)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = scroller.current!
    el.scrollTop = scrollPos.get(ws.id) ?? 0
    return () => { scrollPos.set(ws.id, el.scrollTop) }
  }, [ws.id])

  useLayoutEffect(() => { if (focusId) scroller.current!.scrollTop = 0 }, [focusId])

  // Live size while a widget is being resized, for its badge.
  const [live, setLive] = useState<{ id: string; w: number; h: number }>()

  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 14
  const gap = GAP_REM * rem
  const narrow = width < NARROW_REM * rem
  const cols = narrow ? 1 : COLS
  const removed = state.prefs.removed
  const visible = ws.widgets.filter((w) => !w.hidden && !removed.includes(w.type))
  const focused = visible.find((w) => w.id === focusId)
  const canArrange = editing && !narrow

  const item = (w: Workspace['widgets'][number]): LayoutItem => ({
    i: w.id, x: w.x, y: w.y, w: w.w, h: w.collapsed ? 1 : w.h, minW: 1, minH: 2, isResizable: !w.collapsed,
  })
  let layout: Layout = visible.map(item)
  if (narrow) {
    // Reading order (rows, then columns), stacked.
    let y = 0
    layout = [...layout].sort((a, b) => a.y - b.y || a.x - b.x).map((l) => { const out = { ...l, x: 0, w: 1, y }; y += l.h; return out })
  }
  const rows = Math.max(1, ...verticalCompactor.compact(layout, cols).map((l) => l.y + l.h))
  // Fit: rows stretch so the grid fills the screen; never below a header's height (the page scrolls instead).
  const rowHeight = Math.max(ROW_REM * rem, fit && height ? (height - gap * (rows + 1)) / rows : 0)

  const save: EventCallback = (next) => dispatch({ type: 'widget/layout', items: next.map((l) => ({ id: l.i, x: l.x, y: l.y, w: l.w, h: l.h })) })

  const nudge = (id: string, n: Nudge) => save(nudgeLayout(layout, id, n, cols), null, null, null, new Event('keydown'), null)

  const frame = (w: Workspace['widgets'][number], solo = false) => (
    <WidgetFrame
      w={w}
      cols={cols}
      solo={solo}
      canArrange={canArrange}
      liveSize={live?.id === w.id ? live : undefined}
      focused={focusId === w.id}
      onToggleFocus={() => setFocusId(focusId === w.id ? undefined : w.id)}
      onNudge={(n) => nudge(w.id, n)}
    />
  )

  return (
    <>
      {editing && (
        <div role="status" className="flex shrink-0 items-center gap-3 border-b border-accent/30 bg-accent/10 px-4 py-2 text-sm">
          <span className="min-w-0 flex-1 text-muted">
            <span className="font-medium text-fg">Modo ajustes.</span>{' '}
            {narrow
              ? 'A janela está estreita demais para reorganizar: alargue-a para arrastar e redimensionar.'
              : 'Arraste um widget para mudar de lugar; puxe as bordas ou o canto para mudar o tamanho. Teclado: Alt+setas move, Alt+Shift+setas redimensiona.'}
          </span>
          <Button variant="primary" onClick={() => setEditing(false)}><Check size={15} /> Concluir <span className="text-xs opacity-70">Esc</span></Button>
        </div>
      )}
      <div ref={scroller} className={`min-h-0 flex-1 ${focused ? 'overflow-hidden' : 'overflow-y-auto'}`} role="tabpanel" aria-label={ws.name}>
        {/* The grid's box is always mounted: its width is measured once, on mount. Mounting it only after the
            first widget left it at the 1280 px default, wider than the window, until the tab was reopened (BUG-005).
            Focus mode enlarges one widget in place (CSS), so nothing remounts: a playing video keeps playing. */}
          <div
            ref={containerRef}
            className={visible.length === 0 ? 'h-full' : focused ? 'wf-solo' : canArrange ? 'wf-arranging select-none' : undefined}
            style={focused ? ({ '--solo-h': `${height - 2 * gap}px`, '--solo-gap': `${gap}px` } as React.CSSProperties) : undefined}
          >
            {visible.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="grid size-14 place-items-center rounded-2xl border border-line bg-s2 text-faint"><LayoutGrid size={26} /></div>
                <div>
                  <p className="font-medium">{ws.name} está vazia</p>
                  <p className="mt-1 text-sm text-muted">Comece por um modelo, por um widget sugerido ou monte do seu jeito.</p>
                </div>
                <EmptySuggestions ws={ws} onAddWidget={onAddWidget} />
              </div>
            ) : mounted && (
              <GridLayout
                width={width}
                layout={layout}
                gridConfig={{ cols, rowHeight, margin: [gap, gap], containerPadding: [gap, gap] }}
                dragConfig={{ enabled: canArrange, handle: '.wf-handle', cancel: 'button, input, a, [role=menu]', threshold: 4, enableUserSelectHack: false }}
                resizeConfig={{
                  enabled: canArrange,
                  handles: ['s', 'e', 'w', 'se', 'sw'],
                  enableUserSelectHack: false,
                  handleComponent: (axis, ref) => <span ref={ref as React.Ref<HTMLSpanElement>} className={`wf-resize wf-resize-${axis}`} aria-hidden />,
                }}
                onDragStop={save}
                onResize={(_l, _o, n) => n && setLive({ id: n.i, w: n.w, h: n.h })}
                onResizeStop={(l, ...rest) => { setLive(undefined); save(l, ...rest) }}
              >
                {visible.map((w) => <div key={w.id} className={!focused ? undefined : w.id === focused.id ? 'wf-solo-item' : 'wf-solo-hidden'}>{frame(w, w.id === focused?.id)}</div>)}
              </GridLayout>
            )}
            {!fit && !focused && visible.length > 0 && (
              <div className="px-3 pb-3">
                <button
                  onClick={onAddWidget}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-faint transition-colors hover:border-accent/50 hover:bg-accent/5 hover:text-fg"
                >
                  <Plus size={15} /> Adicionar widget
                </button>
              </div>
            )}
          </div>
      </div>
    </>
  )
}

/** An empty tab: the template its name suggests (else Início), and three of that template's widgets one click away. */
function EmptySuggestions({ ws, onAddWidget }: { ws: Workspace; onAddWidget: () => void }) {
  const { state, dispatch, undoable } = useStore()
  const t = templateFor(ws.name) ?? TEMPLATES[0]
  const picks = t.widgets().map((w) => widgetDef(w.type)).filter((d) => !!d).slice(0, 3)
  return (
    <div className="flex w-full max-w-sm flex-col gap-2">
      <Button variant="primary" onClick={() => undoable({ type: 'workspace/template', id: ws.id, template: t.id }, `Modelo ${t.name} aplicado em "${ws.name}".`)} title={t.description}>
        Usar o modelo {t.name}
      </Button>
      <div className="flex flex-wrap justify-center gap-2" aria-label="Widgets sugeridos">
        {picks.map((d) => (
          <Button key={d.id} variant="ghost" className="h-8 text-xs" onClick={() => {
            if (state.prefs.removed.includes(d.id)) dispatch({ type: 'prefs/set', patch: { removed: state.prefs.removed.filter((r) => r !== d.id) } })
            dispatch({ type: 'widget/add', widget: widget(d.id, { size: d.size, span: d.span }) })
          }}>
            <d.icon size={14} /> {d.name}
          </Button>
        ))}
      </div>
      <Button variant="ghost" onClick={onAddWidget}><Plus size={16} /> Escolher outro widget</Button>
    </div>
  )
}
