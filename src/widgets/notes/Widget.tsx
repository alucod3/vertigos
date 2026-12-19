import { ArrowLeft, History, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, IconButton, Modal } from '../../components/ui.tsx'
import { fold, type Note, type NoteVersion } from '../../lib/entities.ts'
import { ago, DataGate, errMsg, SaveBadge, useAutosave, type Collection, type NativeApi, type WidgetContext, type WidgetProps } from '../sdk.ts'

const titleOf = (n: Pick<Note, 'title' | 'body'>) => n.title?.trim() || n.body?.split('\n').find((l) => l.trim())?.trim() || 'Nota sem título'

export default function NotesWidget({ ctx }: WidgetProps<'noteHistory'>) {
  const notes = ctx.useCollection('notes')
  const { items, error, retry } = notes
  const { toast } = ctx
  const [openId, setOpenId] = useState<string>()
  const [q, setQ] = useState('')

  ctx.useOpenRequest(useCallback((id: string) => setOpenId(id), []))

  const note = items?.find((n) => n.id === openId)
  if (note) return <NoteEditor key={note.id} ctx={ctx} notes={notes} note={note} onBack={() => setOpenId(undefined)} />

  const create = async () => {
    try { setOpenId((await notes.save({ title: '', body: '' })).id) } catch (e) { toast(`Nota não criada: ${errMsg(e)}`) }
  }

  const words = fold(q).split(/\s+/).filter(Boolean)
  const list = (items ?? [])
    .filter((n) => words.every((w) => fold(`${n.title ?? ''} ${n.body ?? ''}`).includes(w)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <Search size={14} className="shrink-0 text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar notas" aria-label="Filtrar notas"
          className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-faint focus:outline-none" />
        <Button className="h-7 px-2 text-xs" onClick={create}><Plus size={13} /> Nova</Button>
      </div>
      <DataGate items={items} error={error} retry={retry}>
        {list.length === 0 ? (
          <p className="p-4 text-center text-sm text-faint">{q ? 'Nenhuma nota encontrada.' : 'Nenhuma nota ainda. Crie uma ou transforme um item da Caixa de entrada.'}</p>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto py-1">
            {list.map((n) => (
              <li key={n.id}>
                <button onClick={() => setOpenId(n.id)} className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-s2">
                  {n.pinned && <Pin size={12} className="mt-1 shrink-0 text-accent" aria-label="Fixada" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.93rem]">{titleOf(n)}</span>
                    <span className="block truncate text-xs text-faint">{ago(n.updatedAt)} · {(n.body ?? '').replace(/\s+/g, ' ').slice(0, 90)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DataGate>
    </div>
  )
}

/** Edits locally and saves 600 ms after typing stops; leaving the note flushes what is pending. */
function NoteEditor({ ctx, notes, note, onBack }: { ctx: WidgetContext<'noteHistory'>; notes: Collection<Note>; note: Note; onBack: () => void }) {
  const { toast, isDesktop } = ctx
  const { draft, edit, state, flush, discard } = useAutosave(notes, note, { title: note.title ?? "", body: note.body ?? "" })
  const [history, setHistory] = useState(false)

  const back = async () => {
    await flush()
    // An untouched new note is not worth keeping.
    if (!draft.title.trim() && !draft.body.trim()) await notes.remove(note.id).catch(() => {})
    onBack()
  }

  const del = async () => {
    try {
      discard()
      await notes.remove(note.id)
      onBack()
      toast(`Nota excluída: ${titleOf(draft)}`, () => { notes.restore(note.id) })
    } catch (e) { toast(`Não foi possível excluir: ${errMsg(e)}`) }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1">
        <IconButton size="sm" label="Voltar para a lista de notas" onClick={back}><ArrowLeft size={15} /></IconButton>
        <SaveBadge state={state} />
        <IconButton size="sm" label={note.pinned ? 'Desafixar nota' : 'Fixar nota no topo'} onClick={() => notes.patch(note, { pinned: !note.pinned }).catch((e) => toast(errMsg(e)))}>
          {note.pinned ? <PinOff size={14} /> : <Pin size={14} />}
        </IconButton>
        {isDesktop && <IconButton size="sm" label="Versões anteriores" onClick={async () => { await flush(); setHistory(true) }}><History size={14} /></IconButton>}
        <IconButton size="sm" label="Excluir nota" onClick={del}><Trash2 size={14} /></IconButton>
      </div>
      <input value={draft.title} onChange={(e) => edit({ title: e.target.value })} placeholder="Título" aria-label="Título da nota"
        autoFocus={!note.title && !note.body}
        className="bg-transparent px-4 pt-3 text-lg font-medium placeholder:text-faint focus:outline-none" />
      <textarea value={draft.body} onChange={(e) => edit({ body: e.target.value })} placeholder="Escreva…" aria-label="Texto da nota" spellCheck
        className="min-h-0 flex-1 resize-none bg-transparent px-4 py-2 leading-relaxed placeholder:text-faint focus:outline-none" />
      <HistoryDialog history={ctx.native.noteHistory} open={history} noteId={note.id} onClose={() => setHistory(false)}
        onRestore={(v) => { edit({ title: v.title, body: v.body }); setHistory(false); toast('Versão restaurada. A versão anterior continua no histórico.') }} />
    </div>
  )
}

function HistoryDialog({ history, open, noteId, onClose, onRestore }: { history: NativeApi['noteHistory']; open: boolean; noteId: string; onClose: () => void; onRestore: (v: NoteVersion) => void }) {
  const [versions, setVersions] = useState<NoteVersion[]>()
  const [sel, setSel] = useState<NoteVersion>()
  useEffect(() => {
    if (!open) return
    setVersions(undefined); setSel(undefined)
    history(noteId).then(setVersions, () => setVersions([]))
  }, [history, open, noteId])
  return (
    <Modal open={open} onClose={onClose} label="Versões anteriores da nota" className="mx-auto mt-[8vh] w-[min(36rem,calc(100vw-2rem))]">
      <div className="anim-in flex max-h-[70vh] flex-col rounded-xl border border-line-strong bg-s1 shadow-2xl shadow-black/50">
        <p className="border-b border-line px-4 py-3 font-medium">Versões anteriores</p>
        {!versions ? <p className="p-4 text-sm text-faint">Carregando…</p> : versions.length === 0 ? (
          <p className="p-4 text-sm text-faint">Ainda não há versões anteriores. Uma versão é guardada a cada 5 minutos de edição.</p>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-[11rem_1fr]">
            <ul className="overflow-y-auto border-r border-line py-1">
              {versions.map((v) => (
                <li key={v.id}>
                  <button onClick={() => setSel(v)} className={`w-full px-3 py-1.5 text-left text-sm ${sel?.id === v.id ? 'bg-s3' : 'hover:bg-s2'}`}>
                    {new Date(v.savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex min-h-0 flex-col">
              <pre className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap p-3 font-sans text-sm text-muted">{sel ? `${sel.title ? `${sel.title}\n\n` : ''}${sel.body}` : 'Escolha uma versão para ver.'}</pre>
              {sel && <div className="flex justify-end border-t border-line p-2"><Button onClick={() => onRestore(sel)}>Restaurar esta versão</Button></div>}
            </div>
          </div>
        )}
        <div className="flex justify-end border-t border-line p-2"><Button variant="ghost" onClick={onClose}>Fechar</Button></div>
      </div>
    </Modal>
  )
}
