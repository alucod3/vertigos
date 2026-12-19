import { useCallback, useState } from 'react'
import type { WidgetProps } from '../sdk.ts'
import { TaskList } from '../shared/TaskList.tsx'
import { FILTERS, type TaskFilter } from '../shared/task-logic.ts'

export default function TasksWidget({ ctx }: WidgetProps) {
  const filter = (FILTERS.some((f) => f.id === ctx.settings.filter) ? ctx.settings.filter : 'today') as TaskFilter
  const { items } = ctx.useCollection('tasks')
  const [reveal, setReveal] = useState<{ id: string }>()
  const { setSettings } = ctx
  ctx.useOpenRequest(useCallback((id: string) => {
    const t = items?.find((x) => x.id === id)
    if (t) setSettings({ filter: t.done ? 'done' : 'all' })
    setReveal({ id })
  }, [items, setSettings]))

  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label="Filtro de tarefas" className="flex gap-1 border-b border-line px-2 py-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setSettings({ filter: f.id })}
            className={`rounded-md px-2 py-1 text-xs ${filter === f.id ? 'bg-s3 text-fg' : 'text-muted hover:text-fg'}`}
          >{f.label}</button>
        ))}
      </div>
      <TaskList ctx={ctx} filter={filter} reveal={reveal} />
    </div>
  )
}
