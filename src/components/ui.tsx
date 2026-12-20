import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'subtle' | 'danger' }

export function Button({ variant = 'subtle', className = '', ...p }: BtnProps) {
  const look = {
    primary: 'bg-accent text-on-accent shadow-[0_6px_16px_-8px] shadow-accent/70 hover:brightness-110 active:brightness-95',
    subtle: 'bg-s3 text-fg hover:bg-line-strong',
    ghost: 'text-muted hover:bg-s3 hover:text-fg',
    danger: 'bg-danger/15 text-danger hover:bg-danger/25',
  }[variant]
  return (
    <button
      {...p}
      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.93rem] font-medium transition-[background-color,color,filter] disabled:pointer-events-none disabled:opacity-40 ${look} ${className}`}
    />
  )
}

/** Icon-only button: the label is both the accessible name and the tooltip. */
export function IconButton({ label, size = 'md', className = '', children, ...p }: BtnProps & { label: string; size?: 'sm' | 'md' }) {
  return (
    <button
      {...p}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-s3 hover:text-fg disabled:pointer-events-none disabled:opacity-40 ${size === 'sm' ? 'size-7' : 'size-8'} ${className}`}
    >
      {children}
    </button>
  )
}

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded border border-line-strong bg-s2 px-1.5 py-px font-sans text-[0.8125rem] text-muted">{children}</kbd>
)

export type MenuItem =
  | { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean; checked?: boolean; hint?: string; disabled?: boolean }
  | 'separator'
  | { heading: string }

/** Dropdown menu: arrow keys move, Enter selects, Esc or outside click closes and returns focus. */
export function Menu({ trigger, items, label }: { trigger: ReactNode; items: MenuItem[]; label: string }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<React.CSSProperties>({})
  const root = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const toggle = () => {
    if (!open) {
      // Fixed position so the menu escapes the widget's overflow clipping; opens upward when there is more room above.
      const r = btn.current!.getBoundingClientRect()
      const below = window.innerHeight - r.bottom
      const right = window.innerWidth - r.right
      setPos(below >= r.top || below > 320
        ? { top: r.bottom + 4, right, maxHeight: below - 12 }
        : { bottom: window.innerHeight - r.top + 4, right, maxHeight: r.top - 12 })
    }
    setOpen((o) => !o)
  }

  useEffect(() => {
    if (!open) return
    const first = menu.current?.querySelector<HTMLElement>('[role^=menuitem]:not([disabled])')
    first?.focus()
    const inside = (n: EventTarget | null) => root.current?.contains(n as Node) || menu.current?.contains(n as Node)
    const onDown = (e: MouseEvent) => { if (!inside(e.target)) setOpen(false) }
    const onScroll = (e: Event) => { if (!inside(e.target)) setOpen(false) }
    const onResize = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    btn.current?.focus()
  }

  const onKey = (e: React.KeyboardEvent) => {
    const els = [...(menu.current?.querySelectorAll<HTMLElement>('[role^=menuitem]:not([disabled])') ?? [])]
    const i = els.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus() }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={root} className="relative" onKeyDown={open ? onKey : undefined}>
      <button
        ref={btn}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-s3 hover:text-fg"
      >
        {trigger}
      </button>
      {/* In a portal: a widget on the grid is positioned with a CSS transform, which would make
          position:fixed relative to the widget instead of the window (menu drawn far below the button). */}
      {open && createPortal(
        <div ref={menu} role="menu" aria-label={label} style={pos} className="anim-in fixed z-40 min-w-56 overflow-y-auto whitespace-nowrap rounded-xl border border-line-strong bg-s2/95 p-1 shadow-2xl shadow-black/50 backdrop-blur">
          {items.map((it, i) =>
            it === 'separator' ? (
              <div key={i} className="my-1 h-px bg-line" />
            ) : 'heading' in it ? (
              <div key={i} className="px-2 pb-1 pt-2 text-[0.75rem] font-semibold uppercase tracking-wider text-faint">{it.heading}</div>
            ) : (
              <button
                key={i}
                role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={it.checked}
                disabled={it.disabled}
                onClick={() => { close(); it.onSelect() }}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[0.93rem] outline-none hover:bg-s3 focus:bg-s3 disabled:opacity-40 ${it.danger ? 'text-danger' : 'text-fg'}`}
              >
                <span className="flex size-4 items-center justify-center text-muted">{it.checked ? '✓' : it.icon}</span>
                <span className="flex-1">{it.label}</span>
                {it.hint && <span className="text-xs text-faint">{it.hint}</span>}
              </button>
            ),
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}

/**
 * Press and hold to confirm (about 0.8 s): a bar fills inside the button; letting go early cancels.
 * Keyboard: hold Enter or Space. For actions with no easy way back (removing a tab, a saved layout).
 */
export function HoldButton({ onConfirm, label, children, ms = 800, className = '' }: { onConfirm: () => void; label: string; children: ReactNode; ms?: number; className?: string }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const start = () => {
    if (timer.current) return
    setHolding(true)
    timer.current = setTimeout(() => { timer.current = undefined; setHolding(false); onConfirm() }, ms)
  }
  const stop = () => { clearTimeout(timer.current); timer.current = undefined; setHolding(false) }
  const pressed = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      aria-label={`${label} (segure para confirmar)`}
      title={`Segure para ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
      onPointerDown={(e) => { pressed.current = true; if (e.button === 0) start() }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { pressed.current = true; if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start() } }}
      onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stop() } }}
      onClick={() => { if (!pressed.current) onConfirm(); pressed.current = false }}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative inline-flex h-7 select-none items-center justify-center gap-1.5 overflow-hidden rounded-md px-2 text-xs text-danger transition-colors hover:bg-danger/15 ${className}`}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 bg-danger/30" style={{ width: holding ? '100%' : '0%', transition: holding ? `width ${ms}ms linear` : 'width 150ms ease-out' }} />
      <span className="relative inline-flex items-center gap-1.5">{children}</span>
    </button>
  )
}

/**
 * Loading placeholder in the shape of the content: a list of rows (default), a big figure, or widget cards.
 * After 10 s it says it is slow and, when given onRetry, offers to try again.
 */
export function Skeleton({ shape = 'list', rows = 4, onRetry, className = '' }: { shape?: 'list' | 'figure' | 'grid'; rows?: number; onRetry?: () => void; className?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 10_000); return () => clearTimeout(t) }, [])
  return (
    <div role="status" aria-label="Carregando" className={`flex flex-col gap-2.5 p-3 ${className}`}>
      {shape === 'figure' && (<><div className="skel h-12 w-2/5" /><div className="skel h-3 w-3/5" /></>)}
      {shape === 'list' && Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-2.5">
          <div className="skel size-4 shrink-0 rounded" />
          <div className="skel h-3" style={{ width: `${85 - ((i * 23) % 40)}%` }} />
        </div>
      ))}
      {shape === 'grid' && (
        <div className="grid flex-1 grid-cols-2 gap-3">
          {Array.from({ length: rows }, (_, i) => <div key={i} className={`skel rounded-2xl ${i === 0 ? 'col-span-2 h-40' : 'h-64'}`} />)}
        </div>
      )}
      {slow && (
        <p className="flex items-center gap-2 pt-1 text-xs text-faint">
          Está demorando mais que o normal.
          {onRetry && <button type="button" onClick={onRetry} className="text-accent underline-offset-2 hover:underline">Tentar de novo</button>}
        </p>
      )}
    </div>
  )
}

/** Modal built on <dialog>: focus trap, Esc and inert background come from the browser. */
export function Modal({ open, onClose, children, className = '', label }: { open: boolean; onClose: () => void; children: ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      // showModal focuses the first control; React autoFocus runs before it, so honour data-autofocus here.
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
      className={`m-0 max-h-none max-w-none bg-transparent p-0 text-fg backdrop:bg-black/50 ${className}`}
    >
      {open && children}
    </dialog>
  )
}

export function TextInput(p: React.ComponentProps<'input'>) {
  return (
    <input
      {...p}
      className={`h-9 w-full rounded-lg border border-line bg-s1 px-3 text-[0.93rem] placeholder:text-faint transition-shadow focus:border-accent focus:shadow-[0_0_0_3px] focus:shadow-accent/20 focus:outline-none ${p.className ?? ''}`}
    />
  )
}
