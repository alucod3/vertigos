import type { Task } from '../../electron/entities.ts'

export type TaskFilter = 'today' | 'upcoming' | 'all' | 'done'
export const FILTERS: { id: TaskFilter; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'upcoming', label: 'Próximas' },
  { id: 'all', label: 'Abertas' },
  { id: 'done', label: 'Concluídas' },
]
export const PRIORITIES = ['Sem prioridade', 'Baixa', 'Média', 'Alta']

const dayOf = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Today = open and due today or overdue, plus what was finished today (so checking one off doesn't make it vanish). */
export function matches(t: Task, f: TaskFilter, today: string) {
  if (f === 'done') return !!t.done
  if (f === 'today') return t.done ? !!t.doneAt && dayOf(t.doneAt) === today : !!t.due && t.due <= today
  if (t.done) return false
  if (f === 'upcoming') return !!t.due && t.due > today
  return true
}

/** Open before done; overdue/earliest due first; then higher priority; then oldest. Done: most recent first. */
export function compare(a: Task, b: Task) {
  if (!!a.done !== !!b.done) return a.done ? 1 : -1
  if (a.done && b.done) return (b.doneAt ?? 0) - (a.doneAt ?? 0)
  if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : a.due < b.due ? -1 : 1
  if ((a.priority ?? 0) !== (b.priority ?? 0)) return (b.priority ?? 0) - (a.priority ?? 0)
  return a.createdAt - b.createdAt
}

export const visible = (tasks: Task[], f: TaskFilter, today: string, projectId?: string) =>
  tasks.filter((t) => matches(t, f, today) && (!projectId || t.projectId === projectId)).sort(compare)

export const toggled = (t: Task): Partial<Task> => (t.done ? { done: false, doneAt: undefined } : { done: true, doneAt: Date.now() })
