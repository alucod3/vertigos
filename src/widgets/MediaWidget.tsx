import { Clock, ExternalLink, FolderOpen, Maximize2, Minimize2, PictureInPicture2, Play, Plus, Search, Star, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, Modal, TextInput } from '../components/ui.tsx'
import { api, mediaSrc } from '../lib/api.ts'
import { patch, remove, restore, save, useRecords } from '../lib/data.ts'
import { useOpenRequest } from '../lib/open.ts'
import { useStore } from '../state/store.tsx'
import { fold, playerUrl, type Media } from '../lib/entities.ts'
import type { WidgetProps } from './registry.ts'
import { DataGate, errMsg } from './common.tsx'

type Tab = 'all' | 'later' | 'fav' | 'history'
const TABS: [Tab, string][] = [['all', 'Todos'], ['later', 'Assistir depois'], ['fav', 'Favoritos'], ['history', 'Histórico']]
const isDesktop = api.platform !== 'browser'
const FIT = 'aspect-video w-[min(100cqw,calc(100cqh*16/9))]'
const AUDIO = /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i

export function source(m: Pick<Media, 'url' | 'path'>) {
  if (m.path) return 'Arquivo'
  const host = (() => { try { return new URL(m.url!).hostname.replace(/^www\./, '') } catch { return '' } })()
  if (/youtube\.com|youtu\.be/.test(host)) return 'YouTube'
  if (/twitch\.tv/.test(host)) return 'Twitch'
  if (/spotify\.com|podcasts\.apple\.com|anchor\.fm/.test(host)) return 'Podcast'
  return host
}

/**
 * Everything plays inside the widget: local files in a native player, links in the service's own player
 * (YouTube, Twitch, Spotify embeds, or the page itself), so its login, DRM rules and controls are the real ones.
 */
export default function MediaWidget({ w }: WidgetProps) {
  const { items, error, retry } = useRecords('media')
  const { toast } = useStore()
  const autoplay = w.settings.noAutoplay !== true
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [playing, setPlaying] = useState<Media>()
  const [big, setBig] = useState(false)

  useOpenRequest('media', (id) => { const m = items?.find((x) => x.id === id); if (m) play(m) })

  const all = items ?? []
  const cats = [...new Set(all.map((m) => m.category).filter(Boolean) as string[])].sort()
  const words = fold(q).split(/\s+/).filter(Boolean)
  const list = all
    .filter((m) => (tab !== 'later' || m.later) && (tab !== 'fav' || m.favorite) && (tab !== 'history' || m.playedAt) && (!cat || m.category === cat))
    .filter((m) => words.every((x) => fold(`${m.title} ${m.category ?? ''} ${m.url ?? m.path}`).includes(x)))
    .sort((a, b) => tab === 'history' ? (b.playedAt ?? 0) - (a.playedAt ?? 0) : Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt - a.createdAt)

  // Local files pick up where they were paused; finishing (last 5 s) starts over next time.
  const resume = (m: Media) => ({
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => { if (m.position) e.currentTarget.currentTime = m.position },
    onPause: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget
      const position = el.duration - el.currentTime < 5 ? 0 : Math.floor(el.currentTime)
      if (position !== (m.position ?? 0)) patch('media', m, { position }).catch(() => {})
    },
  })
  const seen = (m: Media) => patch('media', m, { playedAt: Date.now(), later: false }).catch(() => {})

  async function play(m: Media) {
    try {
      if (m.path) {
        const problem = await api.media.check(m.id)
        if (problem) return toast(problem)
      }
      setPlaying(m) // only one player; replacing it stops the previous one
      seen(m)
    } catch (e) { toast(errMsg(e)) }
  }

  const popOut = async (m: Media) => {
    try { setPlaying(undefined); await api.media.openWindow(m.id, true, true); seen(m) } catch (e) { toast(errMsg(e)) }
  }

  const del = async (m: Media) => {
    try {
      if (playing?.id === m.id) setPlaying(undefined)
      await remove('media', m.id)
      toast(`Removido: ${m.title}`, () => restore('media', m.id))
    } catch (e) { toast(errMsg(e)) }
  }

  return (
    <div className="flex h-full flex-col">
      {playing && (
        // Compact: a 16:9 box exactly as wide as the widget. Expanded: the largest 16:9 box the whole widget fits.
        // Vertical videos are shown inside the same box (letterboxed by the player).
        <div className="flex min-h-0 shrink-0 flex-col border-b border-line bg-black" style={big && !AUDIO.test(playing.path ?? '') ? { flex: '1 1 0' } : undefined}>
          <div className="flex items-center gap-1 px-2 py-1 text-xs">
            <span className="flex-1 truncate text-muted">{playing.title}</span>
            <IconButton size="sm" label={big ? 'Modo compacto' : 'Modo expandido'} onClick={() => setBig(!big)}>{big ? <Minimize2 size={13} /> : <Maximize2 size={13} />}</IconButton>
            {isDesktop && <IconButton size="sm" label="Abrir em janela independente (fica por cima)" onClick={() => popOut(playing)}><PictureInPicture2 size={13} /></IconButton>}
            <IconButton size="sm" label="Fechar player" onClick={() => setPlaying(undefined)}><X size={13} /></IconButton>
          </div>
          {AUDIO.test(playing.path ?? '')
            ? <audio key={playing.id} src={mediaSrc(playing.id)} controls autoPlay={autoplay} className="w-full" {...resume(playing)} />
            : (
              // Largest 16:9 box that fits the space left, in either direction.
              <div className={big ? 'flex min-h-0 flex-1 items-center justify-center [container-type:size]' : ''}>
                {playing.url
                  ? <WebPlayer key={playing.id} src={playerUrl(playing.url, autoplay)} className={big ? FIT : 'aspect-video w-full'} />
                  : <video key={playing.id} src={mediaSrc(playing.id)} controls autoPlay={autoplay} className={`object-contain ${big ? FIT : 'aspect-video w-full'}`} {...resume(playing)} />}
              </div>
            )}
        </div>
      )}

      <div className={`min-h-0 flex-1 flex-col ${playing && big ? 'hidden' : 'flex'}`}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <Search size={14} className="shrink-0 text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar mídia…" aria-label="Buscar no Media Center"
          className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-faint focus:outline-none" />
        <Button className="h-7 shrink-0 px-2 text-xs" onClick={() => setAdding(true)}><Plus size={13} /> Adicionar</Button>
      </div>
      <div role="tablist" className="flex gap-1 overflow-x-auto px-2 py-1.5">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`shrink-0 rounded-md px-2 py-0.5 text-xs ${tab === id ? 'bg-s2 text-fg' : 'text-muted hover:text-fg'}`}>{label}</button>
        ))}
        {cats.length > 0 && <span className="mx-1 w-px bg-line" />}
        {cats.map((c) => (
          <button key={c} aria-pressed={cat === c} onClick={() => setCat(cat === c ? undefined : c)}
            className={`shrink-0 rounded-full border px-2 text-xs ${cat === c ? 'border-accent text-fg' : 'border-line text-muted'}`}>{c}</button>
        ))}
      </div>

      <DataGate items={items} error={error} retry={retry}>
        {list.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-start gap-2 p-4 pt-10 text-center text-sm text-faint">
            <p>{all.length ? 'Nada aqui.' : 'Guarde vídeos do YouTube, lives da Twitch, podcasts e arquivos do computador.'}</p>
            {!all.length && <Button onClick={() => setAdding(true)}><Plus size={14} /> Adicionar mídia</Button>}
          </div>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Mídias">
            {list.map((m) => (
              <li key={m.id} className="group flex items-center gap-1 border-b border-line px-2 py-1.5 last:border-0">
                <IconButton size="sm" label={`Reproduzir ${m.title}`} onClick={() => play(m)}><Play size={14} /></IconButton>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{m.title}</p>
                  <p className="truncate text-[0.72rem] text-faint">
                    {source(m)}{m.category && ` · ${m.category}`}{tab === 'history' && m.playedAt && ` · ${new Date(m.playedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`}
                  </p>
                </div>
                <IconButton size="sm" label={m.later ? 'Tirar de assistir depois' : 'Assistir depois'} onClick={() => patch('media', m, { later: !m.later }).catch((e) => toast(errMsg(e)))}>
                  <Clock size={13} className={m.later ? 'text-accent' : ''} />
                </IconButton>
                <IconButton size="sm" label={m.favorite ? 'Tirar dos favoritos' : 'Favoritar'} onClick={() => patch('media', m, { favorite: !m.favorite }).catch((e) => toast(errMsg(e)))}>
                  <Star size={13} className={m.favorite ? 'fill-accent text-accent' : ''} />
                </IconButton>
                {m.url && <IconButton size="sm" label="Abrir no navegador" onClick={() => api.openExternal(m.url!)}><ExternalLink size={13} /></IconButton>}
                <IconButton size="sm" label={`Remover ${m.title}`} onClick={() => del(m)} className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"><Trash2 size={13} /></IconButton>
              </li>
            ))}
          </ul>
        )}
      </DataGate>
      </div>
      <AddMedia open={adding} cats={cats} onClose={() => setAdding(false)} />
    </div>
  )
}

/** The service's own embedded player, sandboxed: no access to the app, no pop-ups, links open in a new tab (the browser). */
export function WebPlayer({ src, className }: { src: string; className: string }) {
  return <iframe src={src} title="Player" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen className={`block ${className}`} />
}

function AddMedia({ open, cats, onClose }: { open: boolean; cats: string[]; onClose: () => void }) {
  const { toast } = useStore()
  const [f, setF] = useState({ title: '', link: '', path: '', category: '', later: false })
  const close = () => { setF({ title: '', link: '', path: '', category: '', later: false }); onClose() }

  const submit = async () => {
    let url = f.link.trim()
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`
    const name = f.title.trim() || (f.path ? f.path.split(/[\\/]/).pop()! : url.replace(/^https?:\/\/(www\.)?/, ''))
    try {
      await save('media', { title: name, url: f.path ? undefined : url || undefined, path: f.path || undefined, category: f.category.trim() || undefined, later: f.later })
      close()
    } catch (e) { toast(errMsg(e)) }
  }

  const pick = async () => {
    try { const p = await api.media.pickFile(); if (p) setF({ ...f, path: p, link: '' }) } catch (e) { toast(errMsg(e)) }
  }

  return (
    <Modal open={open} onClose={close} label="Adicionar mídia" className="mx-auto mt-[10vh] w-[min(28rem,calc(100vw-2rem))]">
      <form className="flex flex-col gap-3 p-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <h2 className="font-semibold">Adicionar mídia</h2>
        <TextInput data-autofocus value={f.link} onChange={(e) => setF({ ...f, link: e.target.value, path: '' })} placeholder="Link do YouTube, Twitch, podcast…" aria-label="Link" />
        {isDesktop && (
          <div className="flex items-center gap-2 text-xs text-muted">
            ou <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={pick}><FolderOpen size={13} /> Arquivo do computador</Button>
            <span className="truncate">{f.path}</span>
          </div>
        )}
        <TextInput value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Título (opcional)" aria-label="Título" />
        <TextInput value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Categoria (ex.: Estudo, Lives, Podcasts)" aria-label="Categoria" list="media-cats" />
        <datalist id="media-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.later} onChange={(e) => setF({ ...f, later: e.target.checked })} /> Assistir depois</label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={!f.link.trim() && !f.path}>Adicionar</Button>
        </div>
      </form>
    </Modal>
  )
}
