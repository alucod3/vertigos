import { ArrowLeft, ExternalLink, FolderOpen, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { ago, errMsg, type VaultNote, type WidgetProps } from '../sdk.ts'

/** Read-only view of an Obsidian vault (the folder the user picked); edits happen in Obsidian. */
export default function ObsidianWidget({ ctx }: WidgetProps<'vault'>) {
  const api = ctx.native.vault
  const [vault, setVault] = useState<{ path: string; name: string } | null>()
  const [notes, setNotes] = useState<VaultNote[]>()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<VaultNote[]>()
  const [open, setOpen] = useState<{ note: VaultNote; text?: string; error?: string }>()
  const [error, setError] = useState('')
  const load = () => api.list().then((n) => { setNotes(n); setError('') }, (e) => setError(errMsg(e)))
  useEffect(() => { if (ctx.isDesktop) api.info().then((v) => { setVault(v); if (v) load() }) }, [api, ctx.isDesktop]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!q.trim()) return setHits(undefined)
    let live = true // a slow search finishing after the text changed must not show its results
    const t = setTimeout(() => api.search(q).then((h) => { if (live) { setHits(h); setError('') } }, (e) => live && setError(errMsg(e))), 250)
    return () => { live = false; clearTimeout(t) }
  }, [q, api])
  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">O cofre funciona no app desktop.</p>
  if (vault === undefined) return null
  const pick = () => api.pick().then((v) => { if (v) { setVault(v); setNotes(undefined); load() } }, (e) => setError(errMsg(e)))
  if (!vault) return (
    <div className="flex h-full flex-col items-start gap-2 p-4 text-sm">
      <p className="text-muted">Escolha a pasta do seu cofre do Obsidian. O VertigOS só lê as notas; para editar, elas abrem no Obsidian.</p>
      <Button variant="primary" onClick={pick}><FolderOpen size={14} /> Escolher pasta</Button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
  const openNote = (note: VaultNote) => { setOpen({ note }); api.read(note.rel).then((text) => setOpen({ note, text }), (e) => setOpen({ note, error: errMsg(e) })) }
  const inObsidian = (rel: string) => api.open(rel).catch((e) => ctx.toast(errMsg(e)))
  if (open) return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex items-center gap-1 px-2 pt-1">
        <IconButton size="sm" label="Voltar" onClick={() => setOpen(undefined)}><ArrowLeft size={14} /></IconButton>
        <h3 className="min-w-0 flex-1 truncate font-medium">{open.note.name}</h3>
        <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => inObsidian(open.note.rel)}><ExternalLink size={12} /> Abrir no Obsidian</Button>
      </div>
      {open.error && <p className="p-3 text-danger">{open.error}</p>}
      {open.text === undefined && !open.error && <p className="p-3 text-faint">Abrindo…</p>}
      {open.text !== undefined && <Markdownish text={open.text} />}
    </div>
  )
  const list = hits ?? notes
  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex items-center gap-2 px-3 pt-1">
        <div className="relative min-w-0 flex-1">
          <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-faint" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar em ${vault.name}`} aria-label="Buscar notas" className="h-8 w-full pl-7" />
        </div>
        <IconButton size="sm" label={`Trocar pasta (${vault.path})`} onClick={pick}><FolderOpen size={13} /></IconButton>
      </div>
      {error && <p className="px-3 pt-2 text-xs text-danger">{error}</p>}
      {!list && !error && <p className="p-4 text-faint">Lendo o cofre…</p>}
      {list?.length === 0 && <p className="p-4 text-faint">{hits ? 'Nada encontrado.' : 'Nenhuma nota .md nessa pasta.'}</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {list?.slice(0, 200).map((n) => (
          <li key={n.rel}>
            <button onClick={() => openNote(n)} className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-s2">
              <span className="block truncate">{n.name}</span>
              <span className="block truncate text-xs text-faint">{n.snippet ?? `${n.folder ? `${n.folder} · ` : ''}${ago(n.mtime)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {list && list.length > 200 && <p className="px-4 pb-2 text-xs text-faint">Mostrando 200 de {list.length} notas. Busque para achar as outras.</p>}
    </div>
  )
}

/** Plain reading view: frontmatter hidden, headings bigger, everything else as written (no HTML is rendered). */
function Markdownish({ text }: { text: string }) {
  const body = text.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '')
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2 leading-relaxed">
      {body.split('\n').map((line, i) => {
        const h = /^(#{1,6})\s+(.*)$/.exec(line)
        if (h) return <p key={i} className={`mt-3 font-semibold ${h[1].length === 1 ? 'text-lg' : h[1].length === 2 ? 'text-base' : ''}`}>{h[2]}</p>
        return <p key={i} className="min-h-[1em] whitespace-pre-wrap break-words text-muted">{line}</p>
      })}
    </div>
  )
}
