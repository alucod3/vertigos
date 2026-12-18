import { ArrowLeft, Copy, ExternalLink, Plus, Search, Star, Trash2, X } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { Button, IconButton, TextInput } from '../components/ui.tsx'
import { api } from '../lib/api.ts'
import { patch, remove, restore, save, uid, useRecords } from '../lib/data.ts'
import { useOpenRequest } from '../lib/open.ts'
import { useStore } from '../state/store.tsx'
import { SWIPE_CATEGORIES, type Swipe, type SwipeCategory } from '../../electron/entities.ts'
import type { WidgetProps } from './registry.ts'
import { copyToClipboard, DataGate, errMsg, SaveBadge, useAutosave } from './common.tsx'
import { copyText, filterSwipes, parseTags, topTags } from './swipe-logic.ts'

const catLabel = (c: string) => SWIPE_CATEGORIES.find((x) => x.id === c)?.label ?? c
const chip = (on: boolean) => `shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-accent bg-accent/15 text-fg' : 'border-line text-muted hover:text-fg'}`

/** Personal swipe file. The category picked here is remembered per widget, so one widget can be "Hooks" and another "Headlines". */
export default function CreativeHubWidget({ w, set }: WidgetProps) {
  const { items, error, retry } = useRecords('swipes')
  const { toast } = useStore()
  const category = SWIPE_CATEGORIES.some((c) => c.id === w.settings.category) ? (w.settings.category as SwipeCategory) : undefined
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string>()
  const [fav, setFav] = useState(false)
  const [openId, setOpenId] = useState<string>()
  const search = useRef<HTMLInputElement>(null)

  useOpenRequest('swipes', useCallback((id: string) => setOpenId(id), []))

  const rec = items?.find((s) => s.id === openId)
  if (rec) return <SwipeEditor key={rec.id} s={rec} onBack={() => setOpenId(undefined)} />

  const all = items ?? []
  const inCategory = all.filter((s) => !category || s.category === category)
  const list = filterSwipes(all, { q, category, tag, favorites: fav })
  const tags = topTags(inCategory)
  const filtered = !!(q || tag || fav)

  const create = async () => {
    try {
      // Text typed in the search box with nothing found becomes the new entry's title.
      const s = await save('swipes', { category: category ?? 'ideas', title: list.length === 0 ? q.trim() : '' })
      setQ('')
      setOpenId(s.id)
    } catch (e) { toast(`Não foi possível criar: ${errMsg(e)}`) }
  }

  const copy = (s: Swipe) => copyToClipboard(copyText(s)).then(
    () => toast(`Copiado: ${(s.title || copyText(s)).slice(0, 40)}`),
    () => toast('Não foi possível copiar.'),
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <Search size={14} className="shrink-0 text-faint" />
        <input
          ref={search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { if (list[0]) setOpenId(list[0].id); else if (q.trim()) create() }
            if (e.key === 'Escape' && q) { e.stopPropagation(); setQ('') }
          }}
          placeholder={`Buscar em ${category ? catLabel(category) : "todo o swipe file"}… Enter abre ou cria`}
          aria-label="Buscar no Creative Hub"
          className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-faint focus:outline-none"
        />
        <Button className="h-7 shrink-0 px-2 text-xs" onClick={create}><Plus size={13} /> Novo</Button>
      </div>

      <div role="group" aria-label="Categorias" className="flex gap-1 overflow-x-auto border-b border-line px-2 py-1.5">
        <button className={chip(!category)} aria-pressed={!category} onClick={() => { set({ category: undefined }); setTag(undefined) }}>Todos {all.length > 0 && <span className="text-faint">{all.length}</span>}</button>
        {SWIPE_CATEGORIES.map((c) => {
          const n = all.filter((s) => s.category === c.id).length
          return (
            <button key={c.id} className={chip(category === c.id)} aria-pressed={category === c.id} onClick={() => { set({ category: c.id }); setTag(undefined) }}>
              {c.label} {n > 0 && <span className="text-faint">{n}</span>}
            </button>
          )
        })}
      </div>

      {(tags.length > 0 || fav || tag) && (
        <div role="group" aria-label="Filtros" className="flex gap-1 overflow-x-auto px-2 py-1.5">
          <button className={chip(fav)} aria-pressed={fav} onClick={() => setFav(!fav)}><Star size={11} className="-mt-0.5 inline" /> Favoritos</button>
          {tags.map((t) => <button key={t} className={chip(tag === t)} aria-pressed={tag === t} onClick={() => setTag(tag === t ? undefined : t)}>#{t}</button>)}
          {tag && !tags.includes(tag) && <button className={chip(true)} aria-pressed onClick={() => setTag(undefined)}>#{tag}</button>}
        </div>
      )}

      <DataGate items={items} error={error} retry={retry}>
        {list.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-start gap-2 p-4 pt-10 text-center text-sm text-faint">
            {inCategory.length === 0 && !q ? (
              <p>{category ? `Nenhum item em ${catLabel(category)} ainda.` : 'Seu swipe file está vazio.'}<br />Guarde hooks, headlines, ângulos e referências que funcionam.</p>
            ) : <p>Nada encontrado.</p>}
            <div className="flex gap-2">
              {filtered && <Button variant="ghost" onClick={() => { setQ(''); setTag(undefined); setFav(false) }}>Limpar filtros</Button>}
              <Button onClick={create}><Plus size={14} /> {q.trim() ? `Criar "${q.trim().slice(0, 24)}"` : 'Novo item'}</Button>
            </div>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Itens do swipe file">
            {list.map((s) => (
              <li key={s.id} className="group border-b border-line last:border-0">
                <div className="flex items-start">
                  <button onClick={() => setOpenId(s.id)} className="min-w-0 flex-1 px-3 pt-2 text-left hover:bg-s2/50">
                    <span className="flex items-center gap-1.5">
                      {s.favorite && <Star size={12} className="shrink-0 fill-accent text-accent" aria-label="Favorito" />}
                      <span className="truncate text-[0.93rem] font-medium">{s.title?.trim() || s.content?.split('\n')[0] || 'Sem título'}</span>
                      {!category && <span className="shrink-0 text-xs text-faint">· {catLabel(s.category)}</span>}
                    </span>
                    {s.content && s.title?.trim() && <span className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-xs text-muted">{s.content}</span>}
                  </button>
                  <IconButton size="sm" label={`Copiar ${s.title || 'conteúdo'}`} onClick={() => copy(s)} className="mr-2 mt-1.5 opacity-60 group-focus-within:opacity-100 group-hover:opacity-100"><Copy size={14} /></IconButton>
                </div>
                <div className="flex flex-wrap gap-1.5 px-3 pb-2 pt-1">
                  {(s.tags ?? []).map((t) => <button key={t} onClick={() => setTag(t)} className="text-[0.72rem] text-accent hover:underline">#{t}</button>)}
                  {(s.links?.length ?? 0) > 0 && <span className="flex items-center gap-0.5 text-[0.72rem] text-faint"><ExternalLink size={10} />{s.links!.length}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </DataGate>
    </div>
  )
}

const field = 'h-8 rounded-md border border-line bg-s1 px-2 text-sm focus:border-accent focus:outline-none'

function SwipeEditor({ s, onBack }: { s: Swipe; onBack: () => void }) {
  const { toast } = useStore()
  const { items: projects } = useRecords('projects')
  const { draft, edit, state, flush, discard } = useAutosave('swipes', s, {
    title: s.title ?? '', content: s.content ?? '', category: s.category, tags: s.tags ?? [], links: s.links ?? [], projectId: s.projectId,
  })
  const [tagText, setTagText] = useState((s.tags ?? []).join(', '))
  const [link, setLink] = useState({ label: '', url: '' })

  const back = async () => {
    await flush()
    if (!draft.title.trim() && !draft.content.trim()) await remove('swipes', s.id).catch(() => {})
    onBack()
  }

  const del = async () => {
    try {
      discard()
      await remove('swipes', s.id)
      onBack()
      toast(`Excluído: ${draft.title || 'item'}`, () => restore('swipes', s.id))
    } catch (e) { toast(`Não foi possível excluir: ${errMsg(e)}`) }
  }

  const addLink = () => {
    let url = link.url.trim()
    if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(url)) url = `https://${url}`
    if (!/^https?:\/\/\S+$/i.test(url)) { toast('O link precisa começar com http:// ou https://'); return }
    edit({ links: [...draft.links, { id: uid(), label: link.label.trim() || url.replace(/^https?:\/\//, ''), url }] })
    setLink({ label: '', url: '' })
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1">
        <IconButton size="sm" label="Voltar para o swipe file" onClick={back}><ArrowLeft size={15} /></IconButton>
        <SaveBadge state={state} />
        <IconButton size="sm" label={s.favorite ? 'Tirar dos favoritos' : 'Favoritar'} onClick={() => patch('swipes', s, { favorite: !s.favorite }).catch((e) => toast(errMsg(e)))}>
          <Star size={14} className={s.favorite ? 'fill-accent text-accent' : ''} />
        </IconButton>
        <IconButton size="sm" label="Copiar conteúdo" onClick={() => copyToClipboard(copyText(draft)).then(() => toast('Copiado'), () => toast('Não foi possível copiar.'))}><Copy size={14} /></IconButton>
        <IconButton size="sm" label="Excluir item" onClick={del}><Trash2 size={14} /></IconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <input value={draft.title} onChange={(e) => edit({ title: e.target.value })} placeholder="Título (ex.: Hook da dor escondida)" aria-label="Título"
          autoFocus={!s.title && !s.content}
          className="bg-transparent px-4 pt-3 text-lg font-medium placeholder:text-faint focus:outline-none" />
        <div className="flex flex-wrap gap-2 px-4 pt-2">
          <label className="flex items-center gap-1 text-xs text-muted">Categoria
            <select value={draft.category} onChange={(e) => edit({ category: e.target.value as SwipeCategory })} className={field}>
              {SWIPE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs text-muted">Projeto
            <select value={draft.projectId ?? ''} onChange={(e) => edit({ projectId: e.target.value || undefined })} className={`${field} max-w-44`}>
              <option value="">Nenhum</option>
              {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <textarea autoFocus={!!s.title && !s.content} value={draft.content} onChange={(e) => edit({ content: e.target.value })} placeholder="Cole ou escreva o hook, headline, roteiro, copy…" aria-label="Conteúdo" spellCheck
          className="min-h-40 flex-1 resize-none bg-transparent px-4 py-3 leading-relaxed placeholder:text-faint focus:outline-none" />
        <div className="flex flex-col gap-2 border-t border-line px-4 py-3">
          <label className="flex flex-col gap-1 text-xs text-muted">Tags (separadas por vírgula)
            <TextInput value={tagText} onChange={(e) => { setTagText(e.target.value); edit({ tags: parseTags(e.target.value) }) }} placeholder="dor, curiosidade, prova social" />
          </label>
          <div className="flex flex-col gap-1">
            <p className="text-xs text-muted">Links e referências</p>
            {draft.links.map((l) => (
              <div key={l.id} className="group flex items-center gap-1 text-sm">
                <button onClick={() => api.openExternal(l.url)} className="flex min-w-0 flex-1 items-center gap-1.5 truncate py-0.5 text-left text-accent hover:underline" title={l.url}>
                  <ExternalLink size={12} className="shrink-0" />{l.label}
                </button>
                <IconButton size="sm" label={`Remover link ${l.label}`} onClick={() => edit({ links: draft.links.filter((x) => x.id !== l.id) })}
                  className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"><X size={12} /></IconButton>
              </div>
            ))}
            <div className="flex gap-1">
              <TextInput value={link.label} onChange={(e) => setLink({ ...link, label: e.target.value })} placeholder="Nome" aria-label="Nome do link" className="h-7 w-24! shrink-0 text-xs" />
              <TextInput value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') addLink() }}
                placeholder="https://… (anúncio, vídeo, página)" aria-label="Endereço do link" className="h-7 min-w-0 flex-1 text-xs" />
              <Button className="h-7 px-2 text-xs" onClick={addLink} disabled={!link.url.trim()}>Adicionar</Button>
            </div>
          </div>
          <p className="text-[0.7rem] text-faint">Criado em {new Date(s.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · atualizado {new Date(s.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
        </div>
      </div>
    </div>
  )
}
