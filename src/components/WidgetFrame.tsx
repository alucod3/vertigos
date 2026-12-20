import { ArrowDown, ArrowUp, ChevronDown, Copy, EyeOff, LockOpen, Maximize, Minimize, MoreHorizontal, Move, Pencil, Puzzle, Trash2 } from 'lucide-react'
import { Suspense, useCallback, useState } from 'react'
import { setEditing, useEditing } from '../state/layoutEdit.ts'
import type { WidgetInstance } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { widgetDef } from '../widgets/index.ts'
import { choice, FONT_SCALE, FONT_ZOOM, type Capability, type WidgetManifest } from '../widgets/sdk.ts'
import { useWidgetContext } from './widget-context.ts'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { IconButton, Menu, Skeleton, type MenuItem } from './ui.tsx'

import type { Nudge } from './nudge.ts'
const WIDTH_LABEL: Record<number, string> = { 1: '¼ da largura', 2: 'Metade', 3: '¾ da largura', 4: 'Largura inteira' }
const sizeLabel = (w: number, h: number) => `${WIDTH_LABEL[w] ?? `${w} col.`} · ${h} ${h === 1 ? 'linha' : 'linhas'}`
const KEYS: Record<string, Nudge> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const SHIFT_KEYS: Record<string, Nudge> = { ArrowUp: 'shorter', ArrowDown: 'taller', ArrowLeft: 'narrower', ArrowRight: 'wider' }

type Props = {
  w: WidgetInstance
  cols: number
  /** Shown alone (focus mode): fills the screen, no grid. */
  solo?: boolean
  /** Adjust mode on a grid wide enough to rearrange. */
  canArrange: boolean
  /** Size while the user drags a resize handle. */
  liveSize?: { w: number; h: number }
  focused?: boolean
  onToggleFocus?: () => void
  onNudge: (n: Nudge) => void
}

export function WidgetFrame({ w, cols, solo, canArrange, liveSize, focused, onToggleFocus, onNudge }: Props) {
  const { dispatch, undoable } = useStore()
  const def = widgetDef(w.type)
  const [renaming, setRenaming] = useState(false)
  const title = w.title ?? def?.name ?? 'Widget'
  const set = useCallback((patch: Record<string, unknown>) => dispatch({ type: 'widget/settings', id: w.id, patch }), [dispatch, w.id])
  const update = (patch: Partial<WidgetInstance>) => dispatch({ type: 'widget/update', id: w.id, patch })
  const editing = useEditing()
  const arranging = canArrange && !solo

  const items: MenuItem[] = [
    ...(onToggleFocus ? [{ label: focused ? 'Sair do foco' : 'Focar (só este widget)', icon: focused ? <Minimize size={14} /> : <Maximize size={14} />, hint: focused ? 'Esc' : undefined, onSelect: onToggleFocus }] : []),
    { label: 'Renomear', icon: <Pencil size={14} />, onSelect: () => setRenaming(true) },
    ...(def?.multiple ? [{ label: 'Duplicar', icon: <Copy size={14} />, onSelect: () => dispatch({ type: 'widget/duplicate', id: w.id }) }] : []),
    ...(arranging ? [
      { label: 'Mover para cima', icon: <ArrowUp size={14} />, hint: 'Alt+↑', onSelect: () => onNudge('up') },
      { label: 'Mover para baixo', icon: <ArrowDown size={14} />, hint: 'Alt+↓', onSelect: () => onNudge('down') },
      { heading: 'Largura' } as MenuItem,
      ...[1, 2, 3, 4].filter((n) => n <= cols).map((n) => ({ label: WIDTH_LABEL[n], checked: w.w === n, onSelect: () => onNudge({ width: n }) })),
    ] : editing ? [] : [{ label: 'Ajustar layout (mover e redimensionar)', icon: <LockOpen size={14} />, hint: 'Ctrl+Shift+L', onSelect: () => setEditing(true) }]),
    ...(def?.choices ?? []).flatMap((c): MenuItem[] => [{ heading: c.label }, ...c.options.map((o) => ({ label: o.label, checked: choice(c, w.settings) === o.value, onSelect: () => set({ [c.key]: o.value }) }))]),
    ...(def?.toggles?.length ? [{ heading: 'Opções' }, ...def.toggles.map((t) => ({ label: t.label, checked: w.settings[t.key] === true, onSelect: () => set({ [t.key]: w.settings[t.key] !== true }) }))] : []),
    'separator',
    { label: 'Ocultar', icon: <EyeOff size={14} />, onSelect: () => undoable({ type: 'widget/update', id: w.id, patch: { hidden: true } }, `"${title}" ocultado. Restaure em Adicionar widget.`) },
    { label: 'Remover', icon: <Trash2 size={14} />, danger: true, onSelect: () => undoable({ type: 'widget/remove', id: w.id }, `"${title}" removido.`) },
  ]

  const scale = def?.choices?.find((c) => c.key === FONT_SCALE.key)
  const zoom = scale ? FONT_ZOOM[choice(scale, w.settings)] : 1
  const Icon = def?.icon ?? Puzzle
  const shown = liveSize ?? { w: w.w, h: w.h }

  return (
    <section
      id={`w-${w.id}`}
      tabIndex={-1}
      aria-label={title}
      onKeyDown={(e) => {
        if (!e.altKey || !arranging || e.target !== e.currentTarget && (e.target as HTMLElement).closest('input, textarea, [contenteditable]')) return
        const n = (e.shiftKey ? SHIFT_KEYS : KEYS)[e.key]
        if (!n) return
        e.preventDefault()
        onNudge(n)
      }}
      className={`wf group/w relative flex ${w.collapsed && !solo ? '' : 'h-full'} min-w-0 flex-col overflow-hidden rounded-2xl border bg-s2 shadow-[0_1px_0_0_rgb(255_255_255/0.03)_inset,0_8px_24px_-12px_rgb(0_0_0/0.5)] transition-[border-color,box-shadow] ${solo ? 'flex-1' : ''} ${arranging ? 'border-accent/45 ring-1 ring-accent/15' : 'border-line hover:border-line-strong'}`}
    >
      <header
        className={`flex h-10 shrink-0 items-center gap-1.5 border-b border-line/70 pr-1.5 pl-3 ${arranging ? 'wf-handle cursor-grab active:cursor-grabbing' : ''}`}
        title={arranging ? 'Arraste para mudar de lugar' : undefined}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-accent/12 text-accent"><Icon size={14} /></span>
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
            className="h-7 min-w-0 flex-1 rounded-md border border-accent bg-s1 px-2 text-[0.93rem] focus:outline-none"
          />
        ) : (
          <h2 className="min-w-0 flex-1 truncate text-[0.93rem] font-semibold tracking-tight" onDoubleClick={() => setRenaming(true)}>{title}</h2>
        )}
        {arranging && <span className="shrink-0 rounded-md bg-accent/15 px-1.5 py-0.5 text-[0.75rem] font-medium tabular-nums text-fg">{sizeLabel(shown.w, shown.h)}</span>}
        {onToggleFocus && !editing && (
          <IconButton size="sm" className="opacity-0 transition-opacity group-hover/w:opacity-100 group-focus-within/w:opacity-100" label={focused ? 'Sair do foco (Esc)' : 'Focar neste widget'} aria-pressed={!!focused} onClick={onToggleFocus}>
            {focused ? <Minimize size={14} /> : <Maximize size={14} />}
          </IconButton>
        )}
        {!solo && !editing && <IconButton
          size="sm"
          className={w.collapsed ? '' : 'opacity-0 transition-opacity group-hover/w:opacity-100 group-focus-within/w:opacity-100'}
          label={w.collapsed ? 'Expandir' : 'Recolher'}
          aria-expanded={!w.collapsed}
          onClick={() => update({ collapsed: !w.collapsed })}
        >
          <ChevronDown size={15} className={`transition-transform ${w.collapsed ? '-rotate-90' : ''}`} />
        </IconButton>}
        {editing && !solo && (
          <IconButton size="sm" data-edit-remove label={`Remover ${title}`} className="text-danger hover:bg-danger/15 hover:text-danger" onClick={() => undoable({ type: 'widget/remove', id: w.id }, `"${title}" removido.`)}>
            <Trash2 size={14} />
          </IconButton>
        )}
        <Menu label={`Opções de ${title}`} trigger={<MoreHorizontal size={15} />} items={items} />
      </header>
      {!w.collapsed && (
        // wf-body is a size container: widgets pick a compact, normal or wide form from their own space (@container queries, cqw/cqh).
        <div className="wf-body relative grid min-h-0 flex-1" style={zoom !== 1 ? { zoom } : undefined}>
          {/* While adjusting, the content is not usable: the whole widget is a handle to drag. */}
          {arranging && (
            <div className="wf-handle absolute inset-0 z-[1] grid cursor-grab place-items-center bg-bg/55 backdrop-blur-[1px] active:cursor-grabbing">
              <span className="flex items-center gap-2 rounded-full border border-line bg-s1/90 px-3 py-1.5 text-xs text-muted shadow-lg"><Move size={13} /> Arraste para mover</span>
            </div>
          )}
          {def ? (
            <ErrorBoundary module={title}>
              <Suspense fallback={<Skeleton rows={Math.min(6, Math.max(1, w.h - 2))} />}>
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
    </section>
  )
}

/** The widget itself, given only its `ctx` (see src/widgets/sdk.ts). */
function WidgetBody({ def, w }: { def: WidgetManifest<Capability>; w: WidgetInstance }) {
  const ctx = useWidgetContext(def, w)
  return <def.Component ctx={ctx} />
}
