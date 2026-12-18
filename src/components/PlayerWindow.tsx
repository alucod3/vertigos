import { useEffect, useState } from 'react'
import { api, mediaSrc } from '../lib/api.ts'
import { playerUrl, type Media } from '../lib/entities.ts'
import { WebPlayer } from '../widgets/MediaWidget.tsx'

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i

/** The pop-out player window (#player=<id>): the same player as the widget, filling the window. */
export function PlayerWindow() {
  const q = new URLSearchParams(location.hash.slice(1))
  const id = q.get('player') ?? ''
  const autoplay = q.get('autoplay') === '1'
  const [m, setM] = useState<Media | null | undefined>()
  useEffect(() => { api.db.list('media').then((all) => setM((all as Media[]).find((x) => x.id === id) ?? null), () => setM(null)) }, [id])
  if (m === undefined) return <div className="h-full bg-black" />
  if (!m) return <p className="p-4 text-sm text-faint">Mídia não encontrada.</p>
  if (m.url) return <WebPlayer src={playerUrl(m.url, autoplay)} className="h-full w-full bg-black" />
  return AUDIO.test(m.path ?? '')
    ? <div className="flex h-full items-center bg-black p-4"><audio src={mediaSrc(m.id)} controls autoPlay={autoplay} className="w-full" /></div>
    : <video src={mediaSrc(m.id)} controls autoPlay={autoplay} className="h-full w-full bg-black object-contain" />
}
