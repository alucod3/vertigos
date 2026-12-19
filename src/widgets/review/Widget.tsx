import { Check, CheckCircle2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '../../components/ui.tsx'
import type { Task } from '../../lib/entities.ts'
import { DataGate, dueLabel, today, type WidgetProps } from '../sdk.ts'
import { AgendaList } from '../shared/agenda.tsx'
import { InboxList } from '../shared/InboxList.tsx'
import { compare, toggled } from '../shared/task-logic.ts'
import { updateTask } from '../shared/TaskList.tsx'

const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)

/** One pass over the day: today's events, the inbox to triage, overdue tasks to reschedule, what is due today and tomorrow. */
export default function ReviewWidget({ ctx }: WidgetProps<'calendar'>) {
  const tasks = ctx.useCollection('tasks')
  const { items, error, retry } = tasks
  const { items: inbox } = ctx.useCollection('inbox')
  const { toast } = ctx
  const now = today()
  const tomorrow = addDays(now, 1)
  const open = (items ?? []).filter((t) => !t.done).sort(compare)
  const overdue = open.filter((t) => t.due && t.due < now)
  const dueToday = open.filter((t) => t.due === now)
  const dueTomorrow = open.filter((t) => t.due === tomorrow)
  const reviewed = ctx.settings.reviewedOn === now
  const up = (t: Task, c: Partial<Task>) => updateTask(tasks, t, c, toast)
  const dateLabel = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <p className="flex-1 text-sm first-letter:uppercase text-muted">{dateLabel}</p>
        {reviewed
          ? <span className="flex items-center gap-1 text-xs text-accent"><CheckCircle2 size={14} /> Revisado hoje</span>
          : <Button className="h-7 px-2 text-xs" onClick={() => ctx.setSettings({ reviewedOn: now })}><Check size={13} /> Concluir revisão</Button>}
      </div>
      <DataGate items={items} error={error} retry={retry}>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Step title="Agenda de hoje">
            <AgendaList calendar={ctx.native.calendar} isDesktop={ctx.isDesktop} days={1} compact />
          </Step>
          <Step title="Caixa de entrada" count={inbox?.length} empty="Vazia. Nada para triar.">
            <div className="max-h-72 overflow-y-auto"><InboxList ctx={ctx} /></div>
          </Step>
          <Step title="Atrasadas" count={overdue.length} danger empty="Nenhuma tarefa atrasada.">
            {overdue.map((t) => (
              <Row key={t.id} t={t} meta={dueLabel(t.due!, now)}>
                <Button variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => up(t, { due: now })}>Hoje</Button>
                <Button variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => up(t, { due: tomorrow })}>Amanhã</Button>
                <Button variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => up(t, toggled(t))}>Concluir</Button>
              </Row>
            ))}
          </Step>
          <Step title="Hoje" count={dueToday.length} empty="Nada com prazo para hoje.">
            {dueToday.map((t) => (
              <Row key={t.id} t={t}>
                <Button variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => up(t, { due: tomorrow })}>Amanhã</Button>
                <Button variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => up(t, toggled(t))}>Concluir</Button>
              </Row>
            ))}
          </Step>
          <Step title="Amanhã" count={dueTomorrow.length} empty="Nada para amanhã ainda.">
            {dueTomorrow.map((t) => (
              <Row key={t.id} t={t}>
                <Button variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => up(t, { due: now })}>Hoje</Button>
              </Row>
            ))}
          </Step>
        </div>
      </DataGate>
    </div>
  )
}

function Step({ title, count, danger, empty, children }: { title: string; count?: number; danger?: boolean; empty?: string; children: ReactNode }) {
  return (
    <section className="border-b border-line last:border-0">
      <h3 className="flex items-center gap-2 px-3 pb-1 pt-2.5 text-xs font-medium uppercase tracking-wide text-faint">
        {title}
        {count !== undefined && <span className={`rounded px-1.5 normal-case ${count && danger ? 'bg-danger/15 text-danger' : 'bg-s3 text-muted'}`}>{count}</span>}
      </h3>
      {count === 0 && empty ? <p className="px-3 pb-2.5 text-sm text-faint">{empty}</p> : <div className="pb-1.5">{children}</div>}
    </section>
  )
}

function Row({ t, meta, children }: { t: Task; meta?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1">
      <span className="min-w-0 flex-1 truncate text-[0.93rem]">{t.title}</span>
      {meta && <span className="text-xs text-danger">{meta}</span>}
      <div className="flex shrink-0 gap-0.5">{children}</div>
    </div>
  )
}
