import { Check, ChevronDown, ChevronRight, ListChecks, Plus, Repeat as RepeatIcon, Timer, Trash2, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Button, IconButton, TextInput } from '../components/ui.tsx'
import { patch, remove, restore, save, today, uid, useRecords } from '../lib/data.ts'
import { useOpenRequest } from '../lib/open.ts'
import { useStore } from '../state/store.tsx'
import { REPEATS, type Repeat, type Task } from '../../electron/entities.ts'
import type { WidgetProps } from './registry.ts'
import { DataGate, dueLabel, errMsg } from './common.tsx'
import { FILTERS, nextOccurrence, PRIORITIES, REPEAT_LABEL, spentLabel, toggled, visible, type TaskFilter } from './task-logic.ts'

/** Saves a change; finishing a repeating task also creates the next one (undo removes it). Shared with the daily review. */
export async function updateTask(t: Task, changes: Partial<Task>, toast: (msg: string, undo?: () => void) => void) {
  try {
    await patch('tasks', t, changes)
    if (changes.done && t.repeat && !t.done) {
      const next = await save('tasks', nextOccurrence(t, today()))
      toast(`Próxima "${t.title}": ${dueLabel(next.due!, today())}`, () => { remove('tasks', next.id) })
    }
  } catch (e) { toast(`Alteração não salva: ${errMsg(e)}`) }
}

const PRIO_COLOR = ['', 'text-muted', 'text-amber-400', 'text-danger']
const field = 'h-8 rounded-md border border-line bg-s1 px-2 text-sm focus:border-accent focus:outline-none'

export default function TasksWidget({ w, set }: WidgetProps) {
  const filter = (FILTERS.some((f) => f.id === w.settings.filter) ? w.settings.filter : 'today') as TaskFilter
  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label="Filtro de tarefas" className="flex gap-1 border-b border-line px-2 py-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => set({ filter: f.id })}
            className={`rounded-md px-2 py-1 text-xs ${filter === f.id ? 'bg-s3 text-fg' : 'text-muted hover:text-fg'}`}
          >{f.label}</button>
        ))}
      </div>
      <TaskList filter={filter} onReveal={(f) => set({ filter: f })} />
    </div>
  )
}

/** Task list with quick add; also used inside a project. */
export function TaskList({ filter, projectId, onReveal, hideEmpty }: { filter: TaskFilter; projectId?: string; onReveal?: (f: TaskFilter) => void; hideEmpty?: boolean }) {
  const { items, error, retry } = useRecords('tasks')
  const { toast } = useStore()
  const [open, setOpen] = useState<string>()
  const [draft, setDraft] = useState('')
  const now = today()
  const list = visible(items ?? [], filter, now, projectId)

  useOpenRequest('tasks', useCallback((id: string) => {
    const t = (items ?? []).find((x) => x.id === id)
    if (t && onReveal) onReveal(t.done ? 'done' : 'all')
    setOpen(id)
    setTimeout(() => document.getElementById(`task-${id}`)?.scrollIntoView({ block: 'nearest' }), 80)
  }, [items, onReveal]))

  const add = async () => {
    const title = draft.trim()
    if (!title) return
    try {
      // A task added under "Hoje" is due today, under "Próximas" tomorrow, so it shows up where it was typed.
      const due = filter === 'today' ? now : filter === 'upcoming' ? new Date(Date.parse(now) + 86400000).toISOString().slice(0, 10) : undefined
      await save('tasks', { title, due, projectId })
      setDraft('')
    } catch (e) { toast(`Tarefa não salva: ${errMsg(e)}`) }
  }

  const update = (t: Task, changes: Partial<Task>) => updateTask(t, changes, toast)

  const del = async (t: Task) => {
    try {
      await remove('tasks', t.id)
      toast(`Tarefa excluída: ${t.title}`, () => restore('tasks', t.id))
    } catch (e) { toast(`Não foi possível excluir: ${errMsg(e)}`) }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {filter !== 'done' && (
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <Plus size={14} className="shrink-0 text-faint" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') add() }}
            placeholder="Nova tarefa… Enter adiciona"
            aria-label="Nova tarefa"
            className="min-w-0 flex-1 bg-transparent text-[0.93rem] placeholder:text-faint focus:outline-none"
          />
        </div>
      )}
      <DataGate items={items} error={error} retry={retry}>
        {list.length === 0 ? (hideEmpty ? null : (
          <p className="p-4 text-center text-sm text-faint">
            {filter === 'today' ? 'Nada para hoje.' : filter === 'done' ? 'Nenhuma tarefa concluída.' : 'Nenhuma tarefa aqui.'}
          </p>)
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto py-1">
            {list.map((t) => (
              <TaskRow key={t.id} t={t} now={now} open={open === t.id} onOpen={() => setOpen(open === t.id ? undefined : t.id)} onChange={(c) => update(t, c)} onDelete={() => del(t)} />
            ))}
          </ul>
        )}
      </DataGate>
    </div>
  )
}

function TaskRow({ t, now, open, onOpen, onChange, onDelete }: { t: Task; now: string; open: boolean; onOpen: () => void; onChange: (c: Partial<Task>) => void; onDelete: () => void }) {
  const checklist = t.checklist ?? []
  const doneItems = checklist.filter((c) => c.done).length
  const overdue = !t.done && !!t.due && t.due < now
  return (
    <li id={`task-${t.id}`} className={`border-b border-line last:border-0 ${open ? 'bg-s2/60' : ''}`}>
      <div className="flex items-center gap-2 px-3 py-1.5">
        <button
          role="checkbox"
          aria-checked={!!t.done}
          aria-label={`Concluir ${t.title}`}
          onClick={() => onChange(toggled(t))}
          className={`grid size-[1.1rem] shrink-0 place-items-center rounded-full border ${t.done ? 'border-accent bg-accent text-on-accent' : 'border-line-strong hover:border-accent'}`}
        >{t.done && <Check size={11} strokeWidth={3} />}</button>
        <button onClick={onOpen} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left">
          <span className={`min-w-0 flex-1 truncate text-[0.93rem] ${t.done ? 'text-faint line-through' : ''}`}>{t.title}</span>
          {!!t.priority && <span className={`text-xs ${PRIO_COLOR[t.priority]}`} title={`Prioridade ${PRIORITIES[t.priority]}`}>{'!'.repeat(t.priority)}</span>}
          {t.repeat && <RepeatIcon size={12} className="shrink-0 text-faint" aria-label={REPEAT_LABEL[t.repeat]} />}
          {checklist.length > 0 && <span className="flex items-center gap-0.5 text-xs text-faint"><ListChecks size={12} />{doneItems}/{checklist.length}</span>}
          {t.due && !t.done && <span className={`text-xs ${overdue ? 'text-danger' : t.due === now ? 'text-accent' : 'text-faint'}`}>{dueLabel(t.due, now)}</span>}
          {open ? <ChevronDown size={14} className="text-faint" /> : <ChevronRight size={14} className="text-faint" />}
        </button>
      </div>
      {open && <TaskEditor t={t} onChange={onChange} onDelete={onDelete} />}
    </li>
  )
}

function TaskEditor({ t, onChange, onDelete }: { t: Task; onChange: (c: Partial<Task>) => void; onDelete: () => void }) {
  const { items: projects } = useRecords('projects')
  const [item, setItem] = useState('')
  const checklist = t.checklist ?? []
  const setList = (c: typeof checklist) => onChange({ checklist: c })
  return (
    <div className="flex flex-col gap-2 px-3 pb-3 pl-9">
      <TextInput
        key={`title-${t.updatedAt}`}
        defaultValue={t.title}
        aria-label="Título da tarefa"
        onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.title) onChange({ title: v }) }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      />
      <textarea
        defaultValue={t.notes ?? ''}
        aria-label="Notas da tarefa"
        placeholder="Notas"
        rows={2}
        onBlur={(e) => { if (e.target.value !== (t.notes ?? '')) onChange({ notes: e.target.value || undefined }) }}
        className="resize-y rounded-md border border-line bg-s1 px-2 py-1.5 text-sm placeholder:text-faint focus:border-accent focus:outline-none"
      />
      <div className="flex flex-wrap gap-2">
        <label className="flex items-center gap-1 text-xs text-muted">Prazo
          <input type="date" value={t.due ?? ''} onChange={(e) => onChange({ due: e.target.value || undefined })} className={`${field} [color-scheme:dark]`} />
        </label>
        <label className="flex items-center gap-1 text-xs text-muted">Prioridade
          <select value={t.priority ?? 0} onChange={(e) => onChange({ priority: Number(e.target.value) })} className={field}>
            {PRIORITIES.map((p, i) => <option key={p} value={i}>{p}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs text-muted">Repetir
          <select value={t.repeat ?? ''} onChange={(e) => onChange({ repeat: (e.target.value || undefined) as Repeat | undefined, ...(e.target.value && !t.due ? { due: today() } : {}) })} className={field}>
            <option value="">Não repete</option>
            {REPEATS.map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs text-muted">Projeto
          <select value={t.projectId ?? ''} onChange={(e) => onChange({ projectId: e.target.value || undefined })} className={`${field} max-w-40`}>
            <option value="">Nenhum</option>
            {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-col gap-1">
        {checklist.map((c) => (
          <div key={c.id} className="group flex items-center gap-2 text-sm">
            <input
              type="checkbox" checked={c.done} aria-label={c.text}
              onChange={() => setList(checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))}
              className="size-3.5 accent-[var(--color-accent)]"
            />
            <span className={`flex-1 ${c.done ? 'text-faint line-through' : ''}`}>{c.text}</span>
            <IconButton size="sm" label={`Remover ${c.text}`} onClick={() => setList(checklist.filter((x) => x.id !== c.id))} className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"><X size={12} /></IconButton>
          </div>
        ))}
        <input
          value={item}
          onChange={(e) => setItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && item.trim()) { setList([...checklist, { id: uid(), text: item.trim(), done: false }]); setItem('') }
          }}
          placeholder="+ Item do checklist (Enter)"
          aria-label="Novo item do checklist"
          className="bg-transparent text-sm placeholder:text-faint focus:outline-none"
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-xs text-faint">{!!t.spentMin && <><Timer size={12} /> {spentLabel(t.spentMin)} de foco</>}</span>
        <Button variant="ghost" className="h-7 px-2 text-xs text-danger" onClick={onDelete}><Trash2 size={13} /> Excluir tarefa</Button>
      </div>
    </div>
  )
}
