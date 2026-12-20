import { ArrowLeft, Clapperboard, Copy, Download, FileText, Play, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, HoldButton, IconButton, Modal } from '../../components/ui.tsx'
import type { Note, Swipe } from '../../lib/entities.ts'
import { errMsg, type WidgetItem, type WidgetProps } from '../sdk.ts'
import { ago, DataGate, SaveBadge, useAutosave } from '../shared/kit.tsx'
import { asScript, blocks, cutList, readTime, words, type PrompterPrefs, type Script, type Take } from '../shared/recording.ts'
import { Prompter } from './Prompter.tsx'

type Ctx = WidgetProps<'obs' | 'prompter'>['ctx']

/** Scripts (this widget's own collection) → editor with a time estimate → the teleprompter. */
export default function TeleprompterWidget({ ctx }: WidgetProps<'obs' | 'prompter'>) {
  const scripts = ctx.useOwnCollection()
  const [open, setOpen] = useState<string>()
  const [reading, setReading] = useState(false)
  const rec = scripts.items?.find((s) => s.id === open)
  ctx.useOpenRequest((id) => { setReading(false); setOpen(id) })

  const create = async (title: string, body = '') => {
    try {
      const s = await scripts.save({ title, data: { body } satisfies Script })
      setOpen(s.id)
    } catch (e) { ctx.toast(`Roteiro não criado: ${errMsg(e)}`) }
  }

  if (rec && reading) {
    const script = asScript(rec.data)
    // Always merge into the stored record, so prefs and takes never overwrite each other or the text.
    const merge = (p: Partial<Script>) => {
      const cur = scripts.items?.find((s) => s.id === rec.id) ?? rec
      return scripts.patch(cur, { data: { ...asScript(cur.data), ...p } })
    }
    return (
      <Prompter
        title={rec.title ?? 'Roteiro'}
        script={script}
        obs={ctx.isDesktop ? ctx.native.obs : undefined}
        fullscreen
        onPopOut={ctx.isDesktop ? () => { setReading(false); ctx.native.prompter.open(rec.id).catch((e) => ctx.toast(`Janela não abriu: ${errMsg(e)}`)) } : undefined}
        onPrefs={(prefs: PrompterPrefs) => { merge({ prefs }).catch(() => {}) }}
        onTake={async (t: Take) => { await merge({ takes: [t, ...(asScript((scripts.items?.find((s) => s.id === rec.id) ?? rec).data).takes ?? [])].slice(0, 50) }) }}
        onClose={() => setReading(false)}
      />
    )
  }
  if (rec) return <Editor key={rec.id} ctx={ctx} rec={rec} scripts={scripts} onBack={() => setOpen(undefined)} onRead={() => setReading(true)} />

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line/70 px-3 py-2">
        <span className="flex-1 text-xs text-faint">{scripts.items ? `${scripts.items.length} roteiro${scripts.items.length === 1 ? '' : 's'}` : ''}</span>
        <ImportButton ctx={ctx} onPick={(title, body) => create(title, body)} />
        <Button variant="primary" className="h-7 px-2 text-xs" onClick={() => create('Novo roteiro')}><Plus size={13} /> Novo</Button>
      </div>
      <DataGate items={scripts.items} error={scripts.error} retry={scripts.retry}>
        {scripts.items?.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
            <Clapperboard size={22} className="text-faint" />
            <p>Escreva ou importe o roteiro do vídeo. O teleprompter rola o texto no seu ritmo e pode iniciar a gravação no OBS junto.</p>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {[...(scripts.items ?? [])].sort((a, b) => b.updatedAt - a.updatedAt).map((s) => {
              const sc = asScript(s.data)
              return (
                <li key={s.id} className="group flex items-center gap-1 rounded-lg hover:bg-s3">
                  <button className="min-w-0 flex-1 px-2.5 py-2 text-left" onClick={() => setOpen(s.id)}>
                    <span className="block truncate text-[0.93rem]">{s.title || 'Sem título'}</span>
                    <span className="block truncate text-xs text-faint">{readTime(sc.body)} · {words(sc.body)} palavras · {ago(s.updatedAt)}{sc.takes?.length ? ` · ${sc.takes.length} gravação${sc.takes.length > 1 ? 'ões' : ''}` : ''}</span>
                  </button>
                  <IconButton size="sm" label={`Ler "${s.title}" no teleprompter`} className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => { setOpen(s.id); setReading(true) }}><Play size={14} /></IconButton>
                </li>
              )
            })}
          </ul>
        )}
      </DataGate>
    </div>
  )
}

function Editor({ ctx, rec, scripts, onBack, onRead }: { ctx: Ctx; rec: WidgetItem; scripts: ReturnType<Ctx['useOwnCollection']>; onBack: () => void; onRead: () => void }) {
  const script = asScript(rec.data)
  // Saves only the title and the text, merged into the stored record, so takes and prefs written meanwhile (the
  // teleprompter, its own window) are never overwritten by this draft.
  const textOnly = { ...scripts, patch: (r: WidgetItem, d: Partial<WidgetItem>) => {
    const cur = scripts.items?.find((s) => s.id === r.id) ?? r
    return scripts.patch(cur, { title: d.title, data: { ...asScript(cur.data), body: asScript(d.data).body } })
  } }
  const { draft, edit, state, flush, discard } = useAutosave(textOnly, rec, { title: rec.title ?? '', data: script as unknown })
  const body = asScript(draft.data).body
  const setBody = (b: string) => edit({ data: { ...asScript(draft.data), body: b } })
  const del = async () => {
    try {
      discard()
      await scripts.remove(rec.id)
      onBack()
      ctx.toast(`Roteiro excluído: ${draft.title || 'Sem título'}`, () => { scripts.restore(rec.id) })
    } catch (e) { ctx.toast(`Não foi possível excluir: ${errMsg(e)}`) }
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line/70 px-1.5 py-1.5">
        <IconButton size="sm" label="Voltar aos roteiros" onClick={() => { flush(); onBack() }}><ArrowLeft size={15} /></IconButton>
        <input value={draft.title} onChange={(e) => edit({ title: e.target.value })} aria-label="Título do roteiro" placeholder="Título" className="min-w-0 flex-1 bg-transparent px-1 text-[0.93rem] font-medium focus:outline-none" />
        <HoldButton label="Excluir roteiro" onConfirm={del} className="size-7 px-0"><Trash2 size={14} /></HoldButton>
        <Button variant="primary" className="h-7 px-2 text-xs" disabled={!body.trim()} onClick={async () => { await flush(); onRead() }}><Play size={13} /> Ler</Button>
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-label="Texto do roteiro"
        placeholder={'Escreva o que vai falar.\n\nDeixe uma linha em branco entre os blocos: no teleprompter, ← e → pulam de bloco.'}
        className="min-h-0 flex-1 resize-none bg-transparent p-3 text-[1rem] leading-relaxed focus:outline-none"
      />
      <div className="flex items-center gap-2 border-t border-line/70 px-3 py-1.5 text-xs text-faint">
        <SaveBadge state={state} />
        <span className="tabular-nums">{words(body)} palavras · {blocks(body).length} blocos · cerca de {readTime(body)}</span>
      </div>
      {!!script.takes?.length && <Takes ctx={ctx} title={draft.title} takes={script.takes} />}
    </div>
  )
}

/** Recordings of this script, newest first, each with its cut list to copy. */
function Takes({ ctx, title, takes }: { ctx: Ctx; title: string; takes: Take[] }) {
  return (
    <details className="wf-if-tall border-t border-line/70 px-3 py-1.5 text-xs">
      <summary className="cursor-pointer text-muted">Gravações e marcações ({takes.length})</summary>
      <ul className="mt-1 flex max-h-40 flex-col gap-1 overflow-y-auto">
        {takes.map((t) => (
          <li key={t.at} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate">
              {new Date(t.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {t.marks.length} marca{t.marks.length === 1 ? '' : 's'}
              {t.file && <span className="text-faint"> · {t.file.split(/[\\/]/).pop()}</span>}
            </span>
            <IconButton size="sm" label="Copiar lista de cortes" onClick={() => ctx.copyText(cutList(t, title)).then(() => ctx.toast('Lista de cortes copiada.'))}><Copy size={12} /></IconButton>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** Brings a note or a Creative Hub item in as a new script. */
function ImportButton({ ctx, onPick }: { ctx: Ctx; onPick: (title: string, body: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => setOpen(true)}><Download size={13} /> Importar</Button>
      {open && <ImportDialog ctx={ctx} onClose={() => setOpen(false)} onPick={(t, b) => { setOpen(false); onPick(t, b) }} />}
    </>
  )
}

function ImportDialog({ ctx, onClose, onPick }: { ctx: Ctx; onClose: () => void; onPick: (title: string, body: string) => void }) {
  const notes = ctx.useCollection('notes')
  const swipes = ctx.useCollection('swipes')
  const [q, setQ] = useState('')
  const match = (s?: string) => !q || (s ?? '').toLowerCase().includes(q.toLowerCase())
  const rows = [
    ...(notes.items ?? []).map((n: Note) => ({ id: n.id, from: 'Nota', title: n.title || 'Sem título', body: n.body ?? '' })),
    ...(swipes.items ?? []).map((s: Swipe) => ({ id: s.id, from: 'Creative Hub', title: s.title || 'Sem título', body: s.content ?? '' })),
  ].filter((r) => r.body.trim() && (match(r.title) || match(r.body)))
  return (
    <Modal open label="Importar roteiro" onClose={onClose}>
      <h2 className="mb-2 font-semibold">Importar roteiro</h2>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar em Notas e no Creative Hub" aria-label="Buscar" className="mb-2 h-8 w-full rounded-md border border-line bg-s1 px-2 text-sm focus:border-accent focus:outline-none" />
      <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
        {!notes.items || !swipes.items ? <li className="p-2 text-sm text-faint">Carregando…</li> : rows.length === 0 ? <li className="p-2 text-sm text-faint">Nada com texto encontrado.</li> : rows.slice(0, 100).map((r) => (
          <li key={r.id}>
            <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-s3" onClick={() => onPick(r.title, r.body)}>
              <FileText size={14} className="shrink-0 text-faint" />
              <span className="min-w-0 flex-1 truncate text-sm">{r.title}</span>
              <span className="text-xs text-faint">{r.from} · {readTime(r.body)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
