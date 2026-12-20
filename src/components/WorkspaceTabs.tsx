import { ArrowLeft, ArrowRight, Copy, LayoutGrid, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useEditing } from '../state/layoutEdit.ts'
import { useStore } from '../state/store.tsx'
import { WS_ICONS } from './palette-pages.tsx'
import { HoldButton, IconButton } from './ui.tsx'

type Drag = { id: string; startX: number; moved: boolean; to: number }

/**
 * Workspace tabs. Click opens; drag sideways reorders; Alt+Shift+←/→ moves the focused tab;
 * double click renames; right click opens a menu. In adjust mode each tab shows a hold-to-remove button.
 */
export function WorkspaceTabs({ onNew }: { onNew: () => void }) {
  const { state, dispatch, undoable } = useStore()
  const editing = useEditing()
  const list = state.workspaces
  const activeId = state.activeWorkspaceId
  const [drag, setDrag] = useState<Drag>()
  const [renaming, setRenaming] = useState<string>()
  const [menu, setMenu] = useState<{ id: string; x: number; y: number }>()
  const nav = useRef<HTMLElement>(null)
  const dragged = useRef(false)
  const canRemove = list.length > 1

  const focusTab = (id: string) => requestAnimationFrame(() => nav.current?.querySelector<HTMLElement>(`[data-ws="${id}"]`)?.focus())
  const move = (id: string, to: number) => { dispatch({ type: 'workspace/move', id, to }); focusTab(id) }
  const remove = (id: string) => {
    const w = list.find((x) => x.id === id)
    if (w && canRemove) undoable({ type: 'workspace/delete', id }, `Aba "${w.name}" removida. Tarefas, notas e outros dados continuam salvos.`)
  }

  // Index the dragged tab would land on: the tab under the pointer.
  const targetAt = (x: number) => {
    const tabs = [...(nav.current?.querySelectorAll<HTMLElement>('[data-ws]') ?? [])]
    const i = tabs.findIndex((t) => { const r = t.getBoundingClientRect(); return x < r.left + r.width / 2 })
    return i < 0 ? tabs.length - 1 : i
  }

  return (
    <nav
      ref={nav}
      role="tablist"
      aria-label="Abas (arraste para reordenar)"
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        e.preventDefault()
        const i = list.findIndex((w) => w.id === activeId)
        const step = e.key === 'ArrowRight' ? 1 : -1
        if (e.altKey && e.shiftKey) return move(activeId, i + step)
        const next = list[(i + step + list.length) % list.length]
        dispatch({ type: 'workspace/activate', id: next.id })
        focusTab(next.id)
      }}
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-3 pb-2"
    >
      {list.map((w, i) => {
        const I = WS_ICONS[w.icon] ?? LayoutGrid
        const active = w.id === activeId
        const dragging = drag?.moved && drag.id === w.id
        const dropBefore = drag?.moved && drag.id !== w.id && drag.to === i && list.findIndex((x) => x.id === drag.id) > i
        const dropAfter = drag?.moved && drag.id !== w.id && drag.to === i && list.findIndex((x) => x.id === drag.id) < i
        if (renaming === w.id) {
          return (
            <input
              key={w.id}
              autoFocus
              defaultValue={w.name}
              aria-label="Nome da aba"
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => { dispatch({ type: 'workspace/rename', id: w.id, name: e.target.value }); setRenaming(undefined); focusTab(w.id) }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setRenaming(undefined); focusTab(w.id) }
              }}
              className="h-8 w-40 shrink-0 rounded-lg border border-accent bg-s1 px-2 text-[0.93rem] focus:outline-none"
            />
          )
        }
        return (
          <div key={w.id} className={`relative flex shrink-0 items-center ${dropBefore ? 'before:absolute before:-left-1 before:inset-y-1 before:w-0.5 before:rounded before:bg-accent' : ''} ${dropAfter ? 'after:absolute after:-right-1 after:inset-y-1 after:w-0.5 after:rounded after:bg-accent' : ''}`}>
            <button
              data-ws={w.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              title={`${w.name}${i < 9 ? ` (Ctrl+${i + 1})` : ''} · arraste para mover, duplo clique renomeia`}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                setDrag({ id: w.id, startX: e.clientX, moved: false, to: i })
              }}
              onPointerMove={(e) => {
                if (!drag || drag.id !== w.id) return
                const moved = drag.moved || Math.abs(e.clientX - drag.startX) > 6
                if (moved) setDrag({ ...drag, moved, to: targetAt(e.clientX) })
              }}
              onPointerUp={() => {
                // A drag ends here; a plain press activates in onClick (also what screen readers send).
                if (drag?.id === w.id && drag.moved) { move(w.id, drag.to); dragged.current = true }
                setDrag(undefined)
              }}
              onClick={() => { if (dragged.current) dragged.current = false; else dispatch({ type: 'workspace/activate', id: w.id }) }}
              onPointerCancel={() => setDrag(undefined)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dispatch({ type: 'workspace/activate', id: w.id }) } if (e.key === 'F2') setRenaming(w.id) }}
              onDoubleClick={() => setRenaming(w.id)}
              onContextMenu={(e) => { e.preventDefault(); setMenu({ id: w.id, x: e.clientX, y: e.clientY }) }}
              className={`flex h-8 touch-none select-none items-center gap-1.5 rounded-lg px-3 text-[0.93rem] transition-colors ${dragging ? 'cursor-grabbing opacity-60' : ''} ${active ? 'bg-s3 font-medium text-fg shadow-[inset_0_0_0_1px] shadow-line-strong' : 'text-muted hover:bg-s2 hover:text-fg'} ${editing && canRemove ? 'pr-1' : ''}`}
            >
              <I size={15} className={active ? 'text-accent' : ''} /> {w.name}
            </button>
            {editing && canRemove && (
              <HoldButton label={`Remover a aba ${w.name}`} onConfirm={() => remove(w.id)} className="ml-0.5 size-7 px-0">
                <X size={13} />
              </HoldButton>
            )}
          </div>
        )
      })}
      <IconButton size="sm" label="Nova aba" onClick={onNew} className="ml-1"><Plus size={14} /></IconButton>
      {menu && (
        <TabMenu
          x={menu.x} y={menu.y}
          onClose={() => setMenu(undefined)}
          items={[
            { label: 'Renomear', hint: 'F2', icon: <Pencil size={14} />, run: () => setRenaming(menu.id) },
            { label: 'Duplicar', icon: <Copy size={14} />, run: () => dispatch({ type: 'workspace/duplicate', id: menu.id }) },
            { label: 'Mover para a esquerda', hint: 'Alt+Shift+←', icon: <ArrowLeft size={14} />, disabled: list[0].id === menu.id, run: () => move(menu.id, list.findIndex((w) => w.id === menu.id) - 1) },
            { label: 'Mover para a direita', hint: 'Alt+Shift+→', icon: <ArrowRight size={14} />, disabled: list.at(-1)!.id === menu.id, run: () => move(menu.id, list.findIndex((w) => w.id === menu.id) + 1) },
            { label: 'Remover aba', icon: <Trash2 size={14} />, danger: true, disabled: !canRemove, run: () => remove(menu.id) },
          ]}
        />
      )}
    </nav>
  )
}

type Item = { label: string; hint?: string; icon: React.ReactNode; danger?: boolean; disabled?: boolean; run: () => void }

/** Right-click menu at the pointer; arrows move, Esc or a click outside closes. */
function TabMenu({ x, y, items, onClose }: { x: number; y: number; items: Item[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus()
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('mousedown', down)
    return () => document.removeEventListener('mousedown', down)
  }, [onClose])
  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label="Opções da aba"
      style={{ left: Math.min(x, innerWidth - 260), top: y + 4 }}
      onKeyDown={(e) => {
        const els = [...(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])]
        const i = els.indexOf(document.activeElement as HTMLElement)
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
        if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus() }
        if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus() }
      }}
      className="anim-in fixed z-40 min-w-60 rounded-xl border border-line-strong bg-s2/95 p-1 shadow-2xl shadow-black/50 backdrop-blur"
    >
      {items.map((it) => (
        <button
          key={it.label}
          role="menuitem"
          disabled={it.disabled}
          onClick={() => { onClose(); it.run() }}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[0.93rem] outline-none hover:bg-s3 focus:bg-s3 disabled:opacity-40 ${it.danger ? 'text-danger' : 'text-fg'}`}
        >
          <span className="flex size-4 items-center justify-center text-muted">{it.icon}</span>
          <span className="flex-1">{it.label}</span>
          {it.hint && <span className="text-xs text-faint">{it.hint}</span>}
        </button>
      ))}
    </div>,
    document.body,
  )
}
