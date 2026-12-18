import type { Repeat, Task } from '../../electron/entities.ts'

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

export const REPEAT_LABEL: Record<Repeat, string> = { daily: 'Todo dia', weekdays: 'Dias úteis', weekly: 'Toda semana', monthly: 'Todo mês' }

const iso = (d: Date) => d.toISOString().slice(0, 10)
const utc = (day: string) => new Date(day + 'T00:00:00Z')

/**
 * The next due date after today. Counted from the task's own date, so a monthly task on the 31st stays on the last
 * day of short months without drifting, and an overdue daily task comes back tomorrow, not in the past.
 */
export function nextDue(from: string, repeat: Repeat, today: string): string {
  const start = utc(from)
  for (let n = 1; ; n++) {
    let d: Date
    if (repeat === 'monthly') {
      d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, 1))
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
      d.setUTCDate(Math.min(start.getUTCDate(), last))
    } else {
      d = new Date(start.getTime() + n * (repeat === 'weekly' ? 7 : 1) * 86400000)
      if (repeat === 'weekdays' && (d.getUTCDay() === 0 || d.getUTCDay() === 6)) continue
    }
    if (iso(d) > today) return iso(d)
  }
}

/** The copy that replaces a finished repeating task: same task, fresh checklist, next date. */
export const nextOccurrence = (t: Task, today: string) => ({
  title: t.title, notes: t.notes, priority: t.priority, projectId: t.projectId, repeat: t.repeat,
  checklist: t.checklist?.map((c) => ({ ...c, done: false })),
  due: nextDue(t.due ?? today, t.repeat!, today),
})

export const spentLabel = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}min` : ''}` : `${min} min`)
