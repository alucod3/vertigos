import { ArrowDown, ArrowUp, ChevronDown, Copy, EyeOff, GripVertical, LockOpen, Maximize, Minimize, MoreHorizontal, Pencil, Puzzle, Trash2 } from 'lucide-react'
import { Suspense, useCallback, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { HEADER_REM, weight } from './bento.ts'
import { nearestSize, setEditing, SIZES, useEditing } from '../state/layoutEdit.ts'
import type { WidgetInstance, WidgetSize } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { widgetDef } from '../widgets/index.ts'
import type { Capability, WidgetManifest } from '../widgets/sdk.ts'
import { useWidgetContext } from './widget-context.ts'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { IconButton, Menu, type MenuItem } from './ui.tsx'

export const HEIGHTS: Record<WidgetSize, string> = { sm: '10rem', md: '17rem', lg: '26rem', xl: '38rem', fill: '38rem' }
export const SIZE_LABEL: Record<WidgetSize, string> = { sm: 'Pequeno (fixo)', md: 'Médio', lg: 'Grande', xl: 'Extra grande', fill: 'Máximo' }

type Props = {
  w: WidgetInstance
  /** Positions in the full widget list (hidden ones included) to move to, or null at an edge. */
  upTo: number | null
  downTo: number | null
  cols: number
  dragOver: boolean
  onDragStart: () => void
  onDragOver: () => void
  onDrop: () => void
  onDragEnd: () => void
  /** Fit-to-screen mode: the parent decides height and growth. */
  fitStyle?: CSSProperties
  focused?: boolean
  onToggleFocus?: () => void
}

export function WidgetFrame({ w, upTo, downTo, cols, dragOver, onDragStart, onDragOver, onDrop, onDragEnd, fitStyle, focused, onToggleFocus }: Props) {
  const { dispatch, undoable } = useStore()
  const def = widgetDef(w.type)
  const [renaming, setRenaming] = useState(false)
  const title = w.title ?? def?.name ?? 'Widget'
  const set = useCallback((patch: Record<string, unknown>) => dispatch({ type: 'widget/settings', id: w.id, patch }), [dispatch, w.id])
  const update = (patch: Partial<WidgetInstance>) => dispatch({ type: 'widget/update', id: w.id, patch })
  const move = (to: number) => dispatch({ type: 'widget/move', id: w.id, to })
  const editing = useEditing()
  const box = useRef<HTMLElement>(null)
  const drag = useRef<{ x: number; y: number; r: DOMRect; unit: number; col: number; gap: number }>(undefined)
  const [ghost, setGhost] = useState<{ left: number; top: number; width: number; height: number; size: WidgetSize; span: 1 | 2 }>()
  const spanLabel = (span: number) => (cols > 1 ? (span === 2 ? ' · largura total' : ' · uma coluna') : '')

  // Resize by dragging the corner: height snaps to the nearest size, width to one column or full width.
  const resizeStart = (e: PointerEvent<HTMLElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const r = box.current!.getBoundingClientRect()
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const gap = 0.75 * rem
    // In fit mode the height is a share of the screen: measure in "weight" units; otherwise in rem.
    const unit = fitStyle && !w.collapsed ? r.height / weight(w) : rem
    drag.current = { x: e.clientX, y: e.clientY, r, unit, gap, col: w.span === 2 && cols > 1 ? (r.width - gap) / 2 : r.width }
  }
  const resizeMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    const height = Math.max(HEADER_REM * d.unit, d.r.height + e.clientY - d.y)
    const width = Math.max(d.col * 0.5, d.r.width + e.clientX - d.x)
    const span = cols > 1 ? (width > d.col * 1.5 ? 2 : 1) : w.span
    setGhost({ left: d.r.left, top: d.r.top, width, height, size: nearestSize(height / d.unit), span })
  }
  const resizeEnd = () => {
    if (ghost && (ghost.size !== w.size || ghost.span !== w.span || w.collapsed)) update({ size: ghost.size, span: ghost.span, collapsed: false })
    drag.current = undefined
    setGhost(undefined)
  }
  const resizeKey = (e: React.KeyboardEvent) => {
    const i = SIZES.indexOf(w.size)
    const patch = e.key === 'ArrowDown' ? { size: SIZES[Math.min(SIZES.length - 1, i + 1)] } : e.key === 'ArrowUp' ? { size: SIZES[Math.max(0, i - 1)] }
      : e.key === 'ArrowRight' && cols > 1 ? { span: 2 as const } : e.key === 'ArrowLeft' && cols > 1 ? { span: 1 as const } : null
    if (!patch) return
    e.preventDefault()
    update({ ...patch, collapsed: false })
  }

  const items: MenuItem[] = [
    ...(onToggleFocus ? [{ label: focused ? 'Sair do foco' : 'Focar (só este widget)', icon: focused ? <Minimize size={14} /> : <Maximize size={14} />, hint: focused ? 'Esc' : undefined, onSelect: onToggleFocus }] : []),
    { label: 'Renomear', icon: <Pencil size={14} />, onSelect: () => setRenaming(true) },
    ...(def?.multiple ? [{ label: 'Duplicar', icon: <Copy size={14} />, onSelect: () => dispatch({ type: 'widget/duplicate', id: w.id }) }] : []),
    ...(editing ? [
      { label: 'Mover para cima', icon: <ArrowUp size={14} />, hint: 'Alt+↑', disabled: upTo === null, onSelect: () => move(upTo!) },
      { label: 'Mover para baixo', icon: <ArrowDown size={14} />, hint: 'Alt+↓', disabled: downTo === null, onSelect: () => move(downTo!) },
      { heading: fitStyle ? 'Espaço na tela' : 'Altura' } as MenuItem,
      ...SIZES.map((s) => ({ label: SIZE_LABEL[s], checked: w.size === s, onSelect: () => update({ size: s, collapsed: false }) })),
      ...(cols > 1 ? [{ heading: 'Largura' }, { label: 'Uma coluna', checked: w.span === 1, onSelect: () => update({ span: 1 }) }, { label: 'Largura total', checked: w.span === 2, onSelect: () => update({ span: 2 }) }] as MenuItem[] : []),
    ] : [{ label: 'Ajustar layout (mover e redimensionar)', icon: <LockOpen size={14} />, hint: 'Ctrl+Shift+L', onSelect: () => setEditing(true) }]),
    ...(def?.toggles?.length ? [{ heading: 'Opções' }, ...def.toggles.map((t) => ({ label: t.label, checked: w.settings[t.key] === true, onSelect: () => set({ [t.key]: w.settings[t.key] !== true }) }))] : []),
    'separator',
    { label: 'Ocultar', icon: <EyeOff size={14} />, onSelect: () => undoable({ type: 'widget/update', id: w.id, patch: { hidden: true } }, `"${title}" ocultado. Restaure em Adicionar widget.`) },
    { label: 'Remover', icon: <Trash2 size={14} />, danger: true, onSelect: () => undoable({ type: 'widget/remove', id: w.id }, `"${title}" removido.`) },
  ]

  const grow = w.size === 'fill' && !w.collapsed && cols === 1
  // A full-width "fill" widget in the grid takes the screen height (minus the app bars), like it does in one column.
  const fullScreen = w.size === 'fill' && !w.collapsed && cols > 1 && Math.min(w.span, cols) === cols
  const Icon = def?.icon ?? Puzzle

  return (
    <section
      id={`w-${w.id}`}
      tabIndex={-1}
      aria-label={title}
      ref={box}
      onKeyDown={(e) => {
        if (!e.altKey || !editing) return
        const to = e.key === 'ArrowUp' ? upTo : e.key === 'ArrowDown' ? downTo : null
        if (to === null) return
        e.preventDefault()
        move(to)
        // Keep focus on the moved widget after React reorders the DOM.
        const el = e.target as HTMLElement
        requestAnimationFrame(() => el.focus())
      }}
      onDragOver={editing ? (e) => { e.preventDefault(); onDragOver() } : undefined}
      onDrop={editing ? (e) => { e.preventDefault(); onDrop() } : undefined}
      style={fitStyle ?? {
        gridColumn: `span ${Math.min(w.span, cols)}`,
        // In one column, "fill" takes the height left over; in two columns it falls back to the tallest preset.
        height: w.collapsed || grow ? undefined : fullScreen ? 'max(38rem, calc(100dvh - 8rem))' : HEIGHTS[w.size],
        minHeight: grow ? HEIGHTS.md : undefined,
        flexGrow: grow ? 1 : undefined,
      }}
      className={`group/w relative flex min-w-0 shrink-0 flex-col overflow-hidden rounded-xl border bg-s2 transition-colors ${dragOver ? 'border-accent ring-2 ring-accent/40' : editing ? 'border-dashed border-line-strong' : 'border-line hover:border-line-strong'}`}
    >
      <header
        draggable={editing && !renaming}
        onDragStart={editing ? (e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart() } : undefined}
        onDragEnd={editing ? onDragEnd : undefined}
        title={editing ? 'Arraste para mudar de lugar (ou Alt+↑/↓)' : undefined}
        className={`flex h-10 shrink-0 items-center gap-1 border-b border-line pr-1.5 ${editing ? 'cursor-grab pl-1 active:cursor-grabbing' : 'pl-2.5'}`}
      >
        {editing && <GripVertical size={14} aria-hidden className="mx-1.5 shrink-0 text-accent" />}
        <Icon size={15} className="shrink-0 text-muted" />
        {renaming ? (
          <input
            autoFocus
            defaultValue={title}
            aria-label="Nome do widget"
            onBlur={(e) => { update({ title: e.target.value.trim() || undefined }); setRenaming(false) }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setRenaming(false)
            }}
            className="ml-1 h-7 min-w-0 flex-1 rounded-md border border-accent bg-s1 px-2 text-[0.93rem] focus:outline-none"
          />
        ) : (
          <h2 className="ml-1 min-w-0 flex-1 truncate text-[0.93rem] font-medium" onDoubleClick={() => setRenaming(true)}>{title}</h2>
        )}
        {editing && <span className="shrink-0 rounded-md bg-s1 px-1.5 text-[0.8125rem] tabular-nums text-muted">{SIZE_LABEL[w.size]}{cols > 1 ? (w.span === 2 ? ' · inteira' : ' · ½') : ''}</span>}
        {onToggleFocus && !editing && (
          <IconButton size="sm" className="opacity-0 transition-opacity group-hover/w:opacity-100 group-focus-within/w:opacity-100" label={focused ? 'Sair do foco (Esc)' : 'Focar neste widget'} aria-pressed={!!focused} onClick={onToggleFocus}>
            {focused ? <Minimize size={14} /> : <Maximize size={14} />}
          </IconButton>
        )}
        {!focused && !editing && <IconButton
          size="sm"
          className={w.collapsed ? '' : 'opacity-0 transition-opacity group-hover/w:opacity-100 group-focus-within/w:opacity-100'}
          label={w.collapsed ? 'Expandir' : 'Recolher'}
          aria-expanded={!w.collapsed}
          onClick={() => update({ collapsed: !w.collapsed })}
        >
          <ChevronDown size={15} className={`transition-transform ${w.collapsed ? '-rotate-90' : ''}`} />
        </IconButton>}
        <Menu label={`Opções de ${title}`} trigger={<MoreHorizontal size={15} />} items={items} />
      </header>
      {!w.collapsed && (
        <div className="relative grid min-h-0 flex-1">
          {/* While adjusting, the content is not usable: drags and the corner handle must reach the frame. */}
          {editing && <div aria-hidden className="absolute inset-0 z-[1] bg-bg/50" />}
          {def ? (
            <ErrorBoundary module={title}>
              <Suspense fallback={<div className="p-4 text-sm text-faint">Carregando…</div>}>
                <WidgetBody def={def} w={w} />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <div className="p-4 text-sm text-muted">
              Este widget ("{w.type}") não existe nesta versão do VertigOS. Os dados dele foram mantidos; você pode removê-lo pelo menu.
            </div>
          )}
        </div>
      )}
      {editing && (
        <button
          type="button"
          aria-label={`Redimensionar ${title}: ${SIZE_LABEL[w.size]}${spanLabel(w.span)}. Setas ↑↓ mudam a altura${cols > 1 ? ', ←→ a largura' : ''}.`}
          title="Puxe para redimensionar (ou use as setas)"
          onPointerDown={resizeStart}
          onPointerMove={resizeMove}
          onPointerUp={resizeEnd}
          onPointerCancel={resizeEnd}
          onKeyDown={resizeKey}
          className="absolute bottom-0 right-0 z-20 flex size-6 cursor-nwse-resize touch-none items-end justify-end rounded-tl-md p-1 text-accent hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M9 1 1 9M9 5 5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
      )}
      {ghost && (
        <div aria-hidden className="pointer-events-none fixed z-30 rounded-xl border-2 border-dashed border-accent bg-accent/10" style={{ left: ghost.left, top: ghost.top, width: ghost.width, height: ghost.height }}>
          <span className="absolute right-2 top-2 rounded-md bg-accent px-2 py-0.5 text-[0.8125rem] font-semibold text-on-accent tabular-nums shadow-lg">{SIZE_LABEL[ghost.size]}{spanLabel(ghost.span)}</span>
        </div>
      )}
    </section>
  )
}

/** The widget itself, given only its `ctx` (see src/widgets/sdk.ts). */
function WidgetBody({ def, w }: { def: WidgetManifest<Capability>; w: WidgetInstance }) {
  const ctx = useWidgetContext(def, w)
  return <def.Component ctx={ctx} />
}
