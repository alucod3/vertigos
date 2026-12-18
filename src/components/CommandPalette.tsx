import { ChevronRight, CornerDownLeft, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Kbd, Modal } from './ui.tsx'

/** A page of its own inside the palette: a list to pick from, or a question answered in the search box. */
export type Page =
  | { title: string; commands: () => Command[] }
  | { title: string; prompt: { placeholder: string; initial?: string; action: (text: string) => string; submit: (text: string) => Page | void } }

export type Command = {
  id: string
  group: string
  label: string
  keywords?: string
  icon?: ReactNode
  hint?: string
  /** Runs and closes the palette. */
  run?: () => void
  /** Opens a page instead (Backspace on an empty box or Esc comes back). */
  page?: () => Page
  /** Runs and stays open, for picking several (e.g. widgets); the list redraws. */
  keepOpen?: boolean
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Every word typed must appear somewhere in the group, label or keywords. */
export function filterCommands(commands: Command[], q: string) {
  const words = norm(q).split(/\s+/).filter(Boolean)
  return commands.filter((c) => {
    const hay = norm(`${c.group} ${c.label} ${c.keywords ?? ""}`)
    return words.every((w) => hay.includes(w))
  })
}

type Props = {
  open: boolean
  onClose: () => void
  commands: Command[]
  search?: (q: string) => Promise<Command[]>
  /** Things to make from what was typed ("Nova tarefa: …"), offered after the matches. */
  create?: (q: string) => Command[]
}

export function CommandPalette({ open, onClose, ...rest }: Props) {
  return (
    <Modal open={open} onClose={onClose} label="Paleta de comandos" className="mx-auto mt-[10vh] w-[min(36rem,calc(100vw-2rem))]">
      <PaletteBody onClose={onClose} {...rest} />
    </Modal>
  )
}

// Lives inside the dialog, so its pages, query and selection reset every time the palette closes.
function PaletteBody({ onClose, commands, search, create }: Omit<Props, 'open'>) {
  const [stack, setStack] = useState<{ page: Page; q: string }[]>([])
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [tick, redraw] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<{ q: string; items: Command[]; error?: string }>({ q: "", items: [] })
  const page = stack.at(-1)?.page
  const asking = page && 'prompt' in page ? page.prompt : undefined
  const pageCommands = page && 'commands' in page ? page.commands : undefined

  const results = useMemo(() => {
    if (asking) return []
    if (pageCommands) return filterCommands(pageCommands(), q)
    const matched = filterCommands(commands, q)
    // Your data first when the query matches it: that is what you are usually looking for.
    const data = found.q === q.trim() ? found.items : []
    return [...data, ...matched, ...(q.trim() && create ? create(q.trim()) : [])]
  }, [asking, pageCommands, commands, q, found, create, tick])

  useEffect(() => {
    const query = q.trim()
    if (page || !search || query.length < 2) { setFound({ q: query, items: [] }); return }
    let live = true
    const t = setTimeout(() => {
      search(query).then((items) => { if (live) setFound({ q: query, items }) }, (e) => { if (live) setFound({ q: query, items: [], error: String(e?.message ?? e) }) })
    }, 120)
    return () => { live = false; clearTimeout(t) }
  }, [q, search, page])

  useEffect(() => setSel(0), [q, stack.length])
  useEffect(() => {
    list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const push = (p: Page) => {
    setStack((s) => [...s, { page: p, q }])
    setQ('prompt' in p ? p.prompt.initial ?? '' : '')
    setTimeout(() => input.current?.select(), 0)
  }
  const back = () => {
    const top = stack.at(-1)
    setStack((s) => s.slice(0, -1))
    setQ(top?.q ?? '')
  }

  const run = (c?: Command) => {
    if (!c) return
    if (c.page) return push(c.page())
    if (c.keepOpen) { c.run?.(); redraw((n) => n + 1); return }
    onClose()
    c.run?.()
  }
  const submit = () => {
    const text = q.trim()
    if (!asking || !text) return
    const next = asking.submit(text)
    if (next) { setStack((s) => [...s.slice(0, -1), { page: next, q: '' }]); setQ('') } else onClose()
  }

  let lastGroup = ''
  return (
    <div className="anim-in overflow-hidden rounded-xl border border-line-strong bg-s1 shadow-2xl shadow-black/50">
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Search size={16} className="shrink-0 text-faint" />
        {stack.map((s, i) => (
          <span key={i} className="flex shrink-0 items-center gap-1 rounded-md bg-s3 px-1.5 py-0.5 text-xs text-muted">{s.page.title}</span>
        ))}
        <input
          ref={input}
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
            if (e.key === 'Enter') { e.preventDefault(); if (asking) submit(); else run(results[sel]) }
            // Inside a page, Esc and Backspace on an empty box step back instead of closing.
            if ((e.key === 'Escape' || (e.key === 'Backspace' && !q)) && stack.length) { e.preventDefault(); e.stopPropagation(); back() }
          }}
          placeholder={asking ? asking.placeholder : page ? `Filtrar ${page.title.toLowerCase()}…` : 'Buscar ou criar: tarefas, notas, widgets, workspaces, contas…'}
          role="combobox"
          aria-expanded
          aria-controls="cmd-list"
          aria-activedescendant={results[sel] ? `cmd-${results[sel].id}` : undefined}
          className="h-12 min-w-0 flex-1 bg-transparent text-[1rem] placeholder:text-faint focus:outline-none"
        />
      </div>
      <div ref={list} id="cmd-list" role="listbox" className="max-h-[min(60vh,28rem)] overflow-y-auto p-1.5">
        {asking ? (
          <div
            role="option" aria-selected id="cmd-prompt"
            onClick={submit}
            className={`flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[0.93rem] ${q.trim() ? 'cursor-pointer bg-s3 text-fg' : 'text-faint'}`}
          >
            <CornerDownLeft size={15} />
            <span className="flex-1 truncate">{q.trim() ? asking.action(q.trim()) : 'Digite e tecle Enter'}</span>
          </div>
        ) : (
          <>
            {found.error && <p className="px-3 py-2 text-sm text-danger">Busca nos seus dados falhou: {found.error}</p>}
            {results.length === 0 && <p className="px-3 py-6 text-center text-sm text-faint">Nada encontrado.</p>}
            {results.map((c, i) => {
              const head = c.group !== lastGroup ? (lastGroup = c.group) : null
              return (
                <div key={c.id}>
                  {head && <div className="px-2.5 pb-1 pt-2 text-[0.8125rem] font-medium uppercase tracking-wide text-faint">{head}</div>}
                  <div
                    id={`cmd-${c.id}`}
                    data-i={i}
                    role="option"
                    aria-selected={i === sel}
                    onMouseMove={() => setSel(i)}
                    onClick={() => run(c)}
                    className={`flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[0.93rem] ${i === sel ? 'bg-s3 text-fg' : 'text-muted'}`}
                  >
                    <span className="flex size-4 items-center justify-center">{c.icon}</span>
                    <span className="flex-1 truncate">{c.label}</span>
                    {c.hint && <span className="shrink-0 text-xs text-faint">{c.hint}</span>}
                    {c.page && <ChevronRight size={14} className="shrink-0 text-faint" />}
                  </div>
                </div>
              )
            })}
          </>
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-3 py-1.5 text-[0.72rem] text-faint">
        <span className="flex items-center gap-1"><Kbd>↑↓</Kbd> navegar</span>
        <span className="flex items-center gap-1"><Kbd>Enter</Kbd> {asking ? 'confirmar' : 'abrir'}</span>
        {stack.length > 0 && <span className="flex items-center gap-1"><Kbd>Esc</Kbd> voltar</span>}
        {stack.length === 0 && <span className="ml-auto flex items-center gap-1"><Kbd>Esc</Kbd> fechar</span>}
      </div>
    </div>
  )
}
