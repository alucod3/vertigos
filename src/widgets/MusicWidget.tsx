import { Music, Pause, Play, Plus, SkipBack, SkipForward, Square, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { IconButton, TextInput } from '../components/ui.tsx'
import { playingYouTube } from '../components/MusicHost.tsx'
import { api, isDesktop, type MusicState } from '../lib/api.ts'
import { useStore } from '../state/store.tsx'
import type { WidgetProps } from './registry.ts'
import { errMsg } from './common.tsx'

type Saved = { label: string; url: string }
const isYouTube = (u: string) => /^https:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//.test(u)
const isSpotify = (u: string) => /^(https:\/\/open\.spotify\.com\/|spotify:)/.test(u)

/** "Spotify.exe", "Chrome", "app.vertigos.desktop"… → a name people know. */
export function sourceName(app = '') {
  const a = app.toLowerCase()
  if (a.includes('spotify')) return 'Spotify'
  if (a.includes('vertigos') || a.includes('electron')) return 'VertigOS'
  if (a.includes('chrome')) return 'Chrome'
  if (a.includes('msedge')) return 'Edge'
  if (a.includes('firefox')) return 'Firefox'
  if (a.includes('zunemusic') || a.includes('media')) return 'Media Player'
  return app.split(/[\\!.]/).filter(Boolean).at(-2) ?? app
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Music while you work: controls for whatever plays on Windows, plus saved YouTube and Spotify playlists. */
export default function MusicWidget({ w, set }: WidgetProps) {
  const { toast } = useStore()
  const saved = (Array.isArray(w.settings.playlists) ? w.settings.playlists : []) as Saved[]
  const yt = playingYouTube(w.settings)
  const app = typeof w.settings.source === 'string' ? w.settings.source : ''
  const [now, setNow] = useState<MusicState>()
  const art = useRef<string | null>(null)
  const trackKey = useRef<string>(undefined)
  const [link, setLink] = useState('')
  const [label, setLabel] = useState('')
  const [, tick] = useState(0)

  // Ask Windows every 2 s while this widget is on screen and the app is visible; nothing when hidden.
  useEffect(() => {
    if (!isDesktop) return
    let alive = true
    let first = true
    const poll = () => {
      if (document.hidden) return
      api.music.send(first ? 'resend' : 'state', app).then((s) => {
        if (!alive) return
        first = false
        // The bridge sends the art once, when the track changes (null if there is none).
        if (s.key !== trackKey.current) { trackKey.current = s.key; art.current = s.art ?? null }
        setNow(s)
      }, () => {})
    }
    poll()
    const id = setInterval(poll, 2000)
    const clockId = setInterval(() => { if (!document.hidden) tick((n) => n + 1) }, 1000)
    return () => { alive = false; clearInterval(id); clearInterval(clockId) }
  }, [app])

  const send = (cmd: 'toggle' | 'next' | 'prev') => {
    if (cmd === 'toggle' && now) setNow({ ...now, status: now.status === 'Playing' ? 'Paused' : 'Playing' }) // the next poll confirms
    api.music.send(cmd, now?.app ?? app).then((r) => { if (r.error) toast(r.error) }, (e) => toast(errMsg(e)))
  }

  const play = (p: Saved) => {
    if (isYouTube(p.url)) { set({ yt: p.url }); toast(`Tocando "${p.label}" no VertigOS.`) }
    else api.music.openSpotify(p.url).then((r) => toast(r === 'app' ? `"${p.label}" aberta no Spotify.` : 'Spotify não está instalado: abri no navegador.'), (e) => toast(errMsg(e)))
  }
  const add = () => {
    const url = link.trim()
    if (!isYouTube(url) && !isSpotify(url)) { toast('Cole um link do YouTube ou do Spotify.'); return }
    set({ playlists: [...saved, { url, label: label.trim() || (isYouTube(url) ? 'YouTube' : 'Spotify') }] })
    setLink(''); setLabel('')
  }

  if (!isDesktop) return <p className="p-4 text-sm text-faint">A música funciona no app desktop.</p>
  const playing = now?.status === 'Playing'
  const pos = now?.duration ? Math.min(now.duration, (now.position ?? 0) + (playing && now.at ? (Date.now() - now.at) / 1000 : 0)) : 0
  const sources = (now?.sources ?? []).filter((s, i, all) => all.findIndex((x) => x.app === s.app) === i)

  return (
    <div className="@container flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-3">
      <div className="flex min-h-0 items-center gap-3">
        {art.current
          ? <img src={art.current} alt="" className="aspect-square h-16 shrink-0 rounded object-cover ring-1 ring-inset ring-white/10 @[22rem]:h-24" />
          : <div className="grid aspect-square h-16 shrink-0 place-items-center rounded bg-s3 text-faint @[22rem]:h-24"><Music size={22} /></div>}
        <div className="min-w-0 flex-1" aria-live="polite" aria-atomic>
          {now?.running ? (
            <>
              <p className="truncate text-[0.93rem] font-semibold">{now.title || 'Sem título'}</p>
              <p className="truncate text-sm text-muted">{now.artist}</p>
              <p className="truncate text-xs text-faint">{sourceName(now.app)}{now.status !== 'Playing' ? ' · pausado' : ''}</p>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">{now?.error ?? 'Nada tocando'}</p>
              <p className="text-xs text-faint">Toque uma playlist abaixo, ou dê play no Spotify ou no navegador.</p>
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton label="Anterior" disabled={!now?.canPrev} onClick={() => send('prev')}><SkipBack size={16} className="fill-current" /></IconButton>
          <button
            aria-label={playing ? 'Pausar' : 'Tocar'}
            disabled={!now?.canToggle}
            onClick={() => send('toggle')}
            className="grid size-10 place-items-center rounded-full bg-fg text-bg transition-transform hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
          >{playing ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}</button>
          <IconButton label="Próxima" disabled={!now?.canNext} onClick={() => send('next')}><SkipForward size={16} className="fill-current" /></IconButton>
        </div>
      </div>

      {now?.running && !!now.duration && (
        <div className="flex items-center gap-2 text-xs tabular-nums text-faint">
          <span className="w-9 text-right">{clock(pos)}</span>
          <div role="progressbar" aria-label="Progresso da música" aria-valuemin={0} aria-valuemax={Math.round(now.duration)} aria-valuenow={Math.round(pos)} className="relative h-1 flex-1 overflow-hidden rounded-full bg-s3">
            <div className="absolute inset-0 origin-left rounded-full bg-fg" style={{ transform: `scaleX(${pos / now.duration})` }} />
          </div>
          <span className="w-9">{clock(now.duration)}</span>
        </div>
      )}

      {sources.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 text-xs" role="group" aria-label="Controlar qual player">
          {sources.map((s) => (
            <button key={s.app} aria-pressed={s.app === now?.app} onClick={() => set({ source: s.app })}
              className={`rounded-full px-2 py-0.5 ${s.app === now?.app ? 'bg-accent/20 text-accent' : 'bg-s3 text-muted hover:text-fg'}`}
            >{sourceName(s.app)}{s.status === 'Playing' ? ' ♪' : ''}</button>
          ))}
        </div>
      )}

      {yt && (
        <div className="flex items-center gap-2 rounded-lg bg-s1 px-2 py-1.5 text-sm">
          <span className="min-w-0 flex-1 truncate text-muted">Tocando no VertigOS: {saved.find((p) => p.url === yt)?.label ?? 'YouTube'}</span>
          <IconButton size="sm" label="Parar a playlist do YouTube" onClick={() => set({ yt: undefined })}><Square size={13} className="fill-current" /></IconButton>
        </div>
      )}

      <ul className="flex flex-col gap-0.5" aria-label="Playlists salvas">
        {saved.map((p, i) => (
          <li key={p.url + i} className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-s3">
            <span className={`rounded px-1 text-[0.7rem] font-semibold ${isYouTube(p.url) ? 'bg-[#ff0033]/15 text-[#ff5c7a]' : 'bg-[#1ed760]/15 text-[#1ed760]'}`}>{isYouTube(p.url) ? 'YT' : 'SP'}</span>
            <button onClick={() => play(p)} className="min-w-0 flex-1 truncate text-left text-sm" title={isYouTube(p.url) ? 'Toca aqui no VertigOS' : 'Abre no app do Spotify'}>{p.label}</button>
            <IconButton size="sm" label={`Tocar ${p.label}`} onClick={() => play(p)}><Play size={13} /></IconButton>
            <IconButton size="sm" label={`Remover ${p.label}`} onClick={() => set({ playlists: saved.filter((_, j) => j !== i), ...(p.url === yt ? { yt: undefined } : {}) })}><Trash2 size={13} /></IconButton>
          </li>
        ))}
      </ul>
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); add() }}>
        <TextInput value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link de playlist do YouTube ou Spotify" aria-label="Link da playlist" className="min-w-0 flex-[2]" />
        <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nome" aria-label="Nome da playlist" className="min-w-0 flex-1" />
        <IconButton label="Salvar playlist" type="submit"><Plus size={16} /></IconButton>
      </form>
      <p className="text-xs text-faint">YouTube toca aqui dentro, mesmo trocando de workspace. Spotify abre no app do Spotify (o player dele não roda dentro de outros apps).</p>
    </div>
  )
}
