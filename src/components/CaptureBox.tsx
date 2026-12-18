import { Check, CornerDownLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { save, today } from '../lib/data.ts'
import { Kbd } from './ui.tsx'

/**
 * Save first, organize later: Enter puts the text in the Inbox with no questions asked.
 * Ctrl+Enter files it straight away as a task. Shift+Enter adds a line.
 */
export function CaptureBox({ onSaved, autoFocus, compact }: { onSaved?: () => void; autoFocus?: boolean; compact?: boolean }) {
  const [text, setText] = useState('')
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'saved'; what: string } | { kind: 'error'; msg: string }>({ kind: 'idle' })
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (state.kind !== 'saved') return
    const t = setTimeout(() => setState({ kind: 'idle' }), 1800)
    return () => clearTimeout(t)
  }, [state])

  // Grow with the text, up to a few lines.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])

  const submit = async (asTask: boolean) => {
    const value = text.trim()
    if (!value) return
    try {
      if (asTask) await save('tasks', { title: value.split('\n')[0], notes: value.split('\n').slice(1).join('\n') || undefined, due: today() })
      else await save('inbox', { text: value })
      setText('')
      setState({ kind: 'saved', what: asTask ? 'Tarefa criada para hoje' : 'Salvo na Caixa de entrada' })
      onSaved?.()
    } catch (e) {
      // Text stays in the box: nothing is lost if the write failed.
      setState({ kind: 'error', msg: `Não foi salvo: ${(e as Error).message}` })
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2 rounded-lg border border-line bg-s1 px-3 py-2 focus-within:border-accent">
        <textarea
          ref={ref}
          rows={1}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(e.ctrlKey || e.metaKey) }
          }}
          placeholder="Ideia, hook, link, tarefa… Enter salva."
          aria-label="Captura rápida"
          className={`min-w-0 flex-1 resize-none bg-transparent leading-relaxed placeholder:text-faint focus:outline-none ${compact ? 'text-[1.05rem]' : ''}`}
        />
        <CornerDownLeft size={15} className="mt-1 shrink-0 text-faint" />
      </div>
      <div className="flex h-5 items-center gap-2 px-1 text-xs" aria-live="polite">
        {state.kind === 'saved' && <span className="flex items-center gap-1 text-ok"><Check size={13} /> {state.what}</span>}
        {state.kind === 'error' && <span className="text-danger">{state.msg}</span>}
        {state.kind === 'idle' && (
          <span className="flex items-center gap-1.5 text-faint">
            <Kbd>Enter</Kbd> Caixa de entrada <Kbd>Ctrl+Enter</Kbd> tarefa <Kbd>Shift+Enter</Kbd> nova linha
          </span>
        )}
      </div>
    </div>
  )
}
