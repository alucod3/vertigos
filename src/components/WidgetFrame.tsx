import { ArrowDown, ArrowUp, ChevronDown, Copy, EyeOff, GripVertical, Maximize, Minimize, MoreHorizontal, Pencil, Puzzle, Trash2 } from 'lucide-react'
import { Suspense, useCallback, useState, type CSSProperties } from 'react'
import type { WidgetInstance, WidgetSize } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { widgetDef } from '../widgets/registry.ts'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { IconButton, Menu, type MenuItem } from './ui.tsx'

export const HEIGHTS: Record<WidgetSize, string> = { sm: '10rem', md: '17rem', lg: '26rem', xl: '38rem', fill: '38rem' }
const SIZE_LABEL: Record<WidgetSize, string> = { sm: 'Pequeno (fixo)', md: 'Médio', lg: 'Grande', xl: 'Extra grande', fill: 'Máximo' }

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

  const items: MenuItem[] = [
    ...(onToggleFocus ? [{ label: focused ? 'Sair do foco' : 'Focar (só este widget)', icon: focused ? <Minimize size={14} /> : <Maximize size={14} />, hint: focused ? 'Esc' : undefined, onSelect: onToggleFocus }] : []),
    { label: 'Renomear', icon: <Pencil size={14} />, onSelect: () => setRenaming(true) },
    ...(def?.duplicable ? [{ label: 'Duplicar', icon: <Copy size={14} />, onSelect: () => dispatch({ type: 'widget/duplicate', id: w.id }) }] : []),
    { label: 'Mover para cima', icon: <ArrowUp size={14} />, hint: 'Alt+↑', disabled: upTo === null, onSelect: () => move(upTo!) },
    { label: 'Mover para baixo', icon: <ArrowDown size={14} />, hint: 'Alt+↓', disabled: downTo === null, onSelect: () => move(downTo!) },
    { heading: fitStyle ? 'Espaço na tela' : 'Altura' },
    ...(Object.keys(HEIGHTS) as WidgetSize[]).map((s) => ({ label: SIZE_LABEL[s], checked: w.size === s, onSelect: () => update({ size: s, collapsed: false }) })),
    ...(cols > 1 ? [{ heading: 'Largura' }, { label: 'Uma coluna', checked: w.span === 1, onSelect: () => update({ span: 1 }) }, { label: 'Largura total', checked: w.span === 2, onSelect: () => update({ span: 2 }) }] : []),
    ...(def?.toggles?.length ? [{ heading: 'Opções' }, ...def.toggles.map((t) => ({ label: t.label, checked: w.settings[t.key] === true, onSelect: () => set({ [t.key]: w.settings[t.key] !== true }) }))] : []),
    'separator',
    { label: 'Ocultar', icon: <EyeOff size={14} />, onSelect: () => undoable({ type: 'widget/update', id: w.id, patch: { hidden: true } }, `"${title}" ocultado. Restaure em Adicionar widget.`) },
    { label: 'Remover', icon: <Trash2 size={14} />, danger: true, onSelect: () => undoable({ type: 'widget/remove', id: w.id }, `"${title}" removido.`) },
  ]

  const grow = w.size === 'fill' && !w.collapsed && cols === 1
  // A full-width "fill" widget in the grid takes the screen height (minus the app bars), like it does in one column.
  const fullScreen = w.size === 'fill' && !w.collapsed && cols > 1 && Math.min(w.span, cols) === cols
  const Icon = def?.icon ?? Puzzle
  const Body = def?.Component

  return (
    <section
      id={`w-${w.id}`}
      tabIndex={-1}
      aria-label={title}
      onKeyDown={(e) => {
        if (!e.altKey) return
        const to = e.key === 'ArrowUp' ? upTo : e.key === 'ArrowDown' ? downTo : null
        if (to === null) return
        e.preventDefault()
        move(to)
        // Keep focus on the moved widget after React reorders the DOM.
        const el = e.target as HTMLElement
        requestAnimationFrame(() => el.focus())
      }}
      onDragOver={(e) => { e.preventDefault(); onDragOver() }}
      onDrop={(e) => { e.preventDefault(); onDrop() }}
      style={fitStyle ?? {
        gridColumn: `span ${Math.min(w.span, cols)}`,
        // In one column, "fill" takes the height left over; in two columns it falls back to the tallest preset.
        height: w.collapsed || grow ? undefined : fullScreen ? 'max(38rem, calc(100dvh - 8rem))' : HEIGHTS[w.size],
        minHeight: grow ? HEIGHTS.md : undefined,
        flexGrow: grow ? 1 : undefined,
      }}
      className={`group/w flex min-w-0 shrink-0 flex-col overflow-hidden rounded-xl border bg-s2 transition-colors ${dragOver ? 'border-accent' : 'border-line hover:border-line-strong'}`}
    >
      <header className="flex h-10 shrink-0 items-center gap-1 border-b border-line pl-1 pr-1.5">
        <span
          draggable
          onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart() }}
          onDragEnd={onDragEnd}
          title="Arraste para reorganizar (ou Alt+↑/↓)"
          className="flex size-7 cursor-grab items-center justify-center text-faint opacity-0 transition-opacity group-hover/w:opacity-100 active:cursor-grabbing"
        >
          <GripVertical size={14} />
        </span>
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
        {onToggleFocus && (
          <IconButton size="sm" label={focused ? 'Sair do foco (Esc)' : 'Focar neste widget'} aria-pressed={!!focused} onClick={onToggleFocus}>
            {focused ? <Minimize size={14} /> : <Maximize size={14} />}
          </IconButton>
        )}
        {!focused && <IconButton
          size="sm"
          label={w.collapsed ? 'Expandir' : 'Recolher'}
          aria-expanded={!w.collapsed}
          onClick={() => update({ collapsed: !w.collapsed })}
        >
          <ChevronDown size={15} className={`transition-transform ${w.collapsed ? '-rotate-90' : ''}`} />
        </IconButton>}
        <Menu label={`Opções de ${title}`} trigger={<MoreHorizontal size={15} />} items={items} />
      </header>
      {!w.collapsed && (
        <div className="grid min-h-0 flex-1">
          {Body ? (
            <ErrorBoundary module={title}>
              <Suspense fallback={<div className="p-4 text-sm text-faint">Carregando…</div>}>
                <Body w={w} set={set} />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <div className="p-4 text-sm text-muted">
              Este widget ("{w.type}") não existe nesta versão do VertigOS. Os dados dele foram mantidos; você pode removê-lo pelo menu.
            </div>
          )}
        </div>
      )}
    </section>
  )
}
