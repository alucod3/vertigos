import { CheckSquare, Copy, FileText, Lightbulb, Trash2 } from 'lucide-react'
import { IconButton } from '../../components/ui.tsx'
import type { InboxItem } from '../../lib/entities.ts'
import { ago, DataGate, errMsg, today, type WidgetContext } from '../sdk.ts'

/**
 * Everything captured lands here; each item becomes a task, a note, a Creative Hub idea, or goes away.
 * Used by the Inbox widget and the daily review; needs inbox, tasks, notes and swipes in the manifest.
 */
export function InboxList({ ctx, flash }: { ctx: WidgetContext<never>; flash?: string }) {
  const inbox = ctx.useCollection('inbox')
  const tasks = ctx.useCollection('tasks')
  const notes = ctx.useCollection('notes')
  const swipes = ctx.useCollection('swipes')
  const { items, error, retry } = inbox
  const { toast } = ctx

  const act = async (item: InboxItem, kind: 'task' | 'note' | 'swipe' | 'delete') => {
    try {
      if (kind === 'delete') {
        await inbox.remove(item.id)
        toast('Item excluído', () => { inbox.restore(item.id) })
        return
      }
      const [first, ...rest] = item.text.split('\n')
      const target = kind === 'swipe' ? swipes : kind === 'task' ? tasks : notes
      const created = kind === 'swipe'
        ? await swipes.save({ category: 'ideas', content: item.text })
        : kind === 'task'
        ? await tasks.save({ title: first.trim() || item.text.trim(), notes: rest.join('\n').trim() || undefined, due: today() })
        : await notes.save({ body: item.text })
      await inbox.remove(item.id)
      toast(kind === 'task' ? 'Virou tarefa para hoje' : kind === 'swipe' ? 'Foi para o Creative Hub em Ideias' : 'Virou nota (veja em Notas ou Ctrl+K)', async () => {
        await target.remove(created.id)
        await inbox.restore(item.id)
      })
    } catch (e) {
      toast(`Não foi possível: ${errMsg(e)}`)
    }
  }

  const sorted = [...(items ?? [])].sort((a, b) => b.createdAt - a.createdAt)
  return (
    <DataGate items={items} error={error} retry={retry}>
      {sorted.length === 0 ? (
        <div className="grid h-full place-items-center p-4 text-center text-sm text-faint">
          <p>Caixa de entrada vazia.<br />O que você capturar aparece aqui para organizar depois.</p>
        </div>
      ) : (
        <ul className="h-full overflow-y-auto py-1" aria-label="Itens da caixa de entrada">
          {sorted.map((item) => (
            <li
              key={item.id}
              id={`inbox-${item.id}`}
              className={`group flex items-start gap-2 border-b border-line px-3 py-2 last:border-0 ${flash === item.id ? 'bg-accent/15' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-[0.93rem] leading-snug">{item.text}</p>
                <p className="mt-0.5 text-xs text-faint">{ago(item.createdAt)}</p>
              </div>
              <div className="flex shrink-0 gap-0.5 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
                <IconButton size="sm" label="Transformar em tarefa" onClick={() => act(item, 'task')}><CheckSquare size={14} /></IconButton>
                <IconButton size="sm" label="Transformar em nota" onClick={() => act(item, 'note')}><FileText size={14} /></IconButton>
                <IconButton size="sm" label="Guardar no Creative Hub" onClick={() => act(item, 'swipe')}><Lightbulb size={14} /></IconButton>
                <IconButton size="sm" label="Copiar texto" onClick={() => ctx.copyText(item.text).then(() => toast('Copiado'), () => toast('Não foi possível copiar.'))}><Copy size={14} /></IconButton>
                <IconButton size="sm" label="Excluir item" onClick={() => act(item, 'delete')}><Trash2 size={14} /></IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DataGate>
  )
}
