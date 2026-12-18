import { Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Kbd, Modal } from './ui.tsx'

export type Command = { id: string; group: string; label: string; keywords?: string; icon?: ReactNode; hint?: string; run: () => void }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Every word typed must appear somewhere in the group, label or keywords. */
export function filterCommands(commands: Command[], q: string) {
  const words = norm(q).split(/\s+/).filter(Boolean)
  return commands.filter((c) => {
    const hay = norm(`${c.group} ${c.label} ${c.keywords ?? ""}`)
    return words.every((w) => hay.includes(w))
  })
}

export function CommandPalette({ open, onClose, commands, search }: { open: boolean; onClose: () => void; commands: Command[]; search?: (q: string) => Promise<Command[]> }) {
  return (
    <Modal open={open} onClose={onClose} label="Paleta de comandos" className="mx-auto mt-[10vh] w-[min(34rem,calc(100vw-2rem))]">
      <PaletteBody onClose={onClose} commands={commands} search={search} />
    </Modal>
  )
}

// Lives inside the dialog, so its query and selection reset every time the palette closes.
function PaletteBody({ onClose, commands, search }: { onClose: () => void; commands: Command[]; search?: (q: string) => Promise<Command[]> }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const [found, setFound] = useState<{ q: string; items: Command[]; error?: string }>({ q: "", items: [] })
  const matched = useMemo(() => filterCommands(commands, q), [commands, q])
  // Your data first when the query matches it: that is what you are usually looking for.
  const results = useMemo(() => (found.q === q.trim() ? [...found.items, ...matched] : matched), [found, matched, q])

  useEffect(() => {
    const query = q.trim()
    if (!search || query.length < 2) { setFound({ q: query, items: [] }); return }
    let live = true
    const t = setTimeout(() => {
      search(query).then((items) => { if (live) setFound({ q: query, items }) }, (e) => { if (live) setFound({ q: query, items: [], error: String(e?.message ?? e) }) })
    }, 120)
    return () => { live = false; clearTimeout(t) }
  }, [q, search])

  useEffect(() => setSel(0), [q])
  useEffect(() => {
    list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const run = (c?: Command) => {
    if (!c) return
    onClose()
    c.run()
  }

  let lastGroup = ''
  return (
      <div className="anim-in overflow-hidden rounded-xl border border-line-strong bg-s1 shadow-2xl shadow-black/50">
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={16} className="text-faint" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
              if (e.key === 'Enter') { e.preventDefault(); run(results[sel]) }
            }}
            placeholder="Buscar tarefas, notas, projetos, atalhos ou comandos…"
            role="combobox"
            aria-expanded
            aria-controls="cmd-list"
            aria-activedescendant={results[sel] ? `cmd-${results[sel].id}` : undefined}
            className="h-12 flex-1 bg-transparent text-[1rem] placeholder:text-faint focus:outline-none"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={list} id="cmd-list" role="listbox" className="max-h-[min(60vh,28rem)] overflow-y-auto p-1.5">
          {found.error && <p className="px-3 py-2 text-sm text-danger">Busca nos seus dados falhou: {found.error}</p>}
          {results.length === 0 && <p className="px-3 py-6 text-center text-sm text-faint">Nada encontrado.</p>}
          {results.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null
            return (
              <div key={c.id}>
                {head && <div className="px-2.5 pb-1 pt-2 text-[0.75rem] font-medium uppercase tracking-wide text-faint">{head}</div>}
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
                  {c.hint && <span className="text-xs text-faint">{c.hint}</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
  )
}
