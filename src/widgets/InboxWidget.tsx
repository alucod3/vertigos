import { CheckSquare, Copy, FileText, Lightbulb, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { IconButton } from '../components/ui.tsx'
import { remove, restore, save, today, useRecords } from '../lib/data.ts'
import { useOpenRequest } from '../lib/open.ts'
import { useStore } from '../state/store.tsx'
import type { InboxItem } from '../../electron/entities.ts'
import { ago, copyToClipboard, DataGate, errMsg } from './common.tsx'

/** Everything captured lands here; each item becomes a task, a note, or goes away. */
export default function InboxWidget() {
  const { items, error, retry } = useRecords('inbox')
  const { toast } = useStore()
  const [flash, setFlash] = useState<string>()

  useOpenRequest('inbox', useCallback((id: string) => {
    setFlash(id)
    setTimeout(() => document.getElementById(`inbox-${id}`)?.scrollIntoView({ block: 'nearest' }), 50)
    setTimeout(() => setFlash(undefined), 1600)
  }, []))

  const act = async (item: InboxItem, kind: 'task' | 'note' | 'swipe' | 'delete') => {
    try {
      if (kind === 'delete') {
        await remove('inbox', item.id)
        toast('Item excluído', () => restore('inbox', item.id))
        return
      }
      const [first, ...rest] = item.text.split('\n')
      const created = kind === 'swipe'
        ? await save('swipes', { category: 'ideas', content: item.text })
        : kind === 'task'
        ? await save('tasks', { title: first.trim() || item.text.trim(), notes: rest.join('\n').trim() || undefined, due: today() })
        : await save('notes', { body: item.text })
      await remove('inbox', item.id)
      const entity = kind === 'task' ? 'tasks' : kind === 'swipe' ? 'swipes' : 'notes'
      toast(kind === 'task' ? 'Virou tarefa para hoje' : kind === 'swipe' ? 'Foi para o Creative Hub em Ideias' : 'Virou nota (veja em Notas ou Ctrl+K)', async () => {
        await remove(entity, created.id)
        await restore('inbox', item.id)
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
                <IconButton size="sm" label="Copiar texto" onClick={() => copyToClipboard(item.text).then(() => toast('Copiado'))}><Copy size={14} /></IconButton>
                <IconButton size="sm" label="Excluir item" onClick={() => act(item, 'delete')}><Trash2 size={14} /></IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DataGate>
  )
}
