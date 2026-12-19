import { Plus, RefreshCw, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { ago, type FeedData, type WidgetProps } from '../sdk.ts'
import { usePoll } from '../shared/usePoll.ts'
import { feedUrl, isYouTubeHandle } from './logic.ts'

type Loaded = { url: string; data?: FeedData; error?: string }

/** Several feeds merged, newest first. Feeds are fetched in Rust; links open in the browser. */
export default function FeedsWidget({ ctx }: WidgetProps<'feeds'>) {
  const feeds = (ctx.settings.feeds as string[] | undefined) ?? []
  const [editing, setEditing] = useState(feeds.length === 0)
  const { data, busy, reload } = usePoll<Loaded[]>(
    () => Promise.all(feeds.map((url) => ctx.native.feeds.fetch(url).then((data) => ({ url, data }), (e) => ({ url, error: String(e?.message ?? e) })))),
    30 * 60_000, ctx.isDesktop && feeds.length > 0, feeds.join('|'),
  )
  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">Os feeds funcionam no app desktop.</p>
  if (editing) return <FeedEditor feeds={feeds} loaded={data} onChange={(f) => ctx.setSettings({ feeds: f })} onDone={feeds.length ? () => setEditing(false) : undefined} />
  const items = (data ?? []).flatMap((f) => (f.data?.items ?? []).map((it) => ({ ...it, source: f.data!.title || new URL(f.url).hostname })))
    .sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, 80)
  const failed = (data ?? []).filter((f) => f.error)
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-3 pt-1 text-xs text-faint">
        <span className="min-w-0 flex-1 truncate">{feeds.length} {feeds.length === 1 ? 'feed' : 'feeds'}{failed.length ? ` · ${failed.length} com erro` : ''}</span>
        <IconButton size="sm" label="Atualizar" onClick={() => reload()} disabled={busy}><RefreshCw size={13} className={busy ? 'animate-spin' : ''} /></IconButton>
        <IconButton size="sm" label="Gerenciar feeds" onClick={() => setEditing(true)}><Settings2 size={13} /></IconButton>
      </div>
      {!data && <p className="p-4 text-sm text-faint">Carregando…</p>}
      {data && items.length === 0 && <p className="p-4 text-sm text-faint">{failed.length ? `Nenhum feed respondeu: ${failed[0].error}` : 'Nada novo nesses feeds.'}</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {items.map((it, i) => (
          <li key={`${it.link}-${i}`}>
            <button onClick={() => it.link && ctx.openUrl(it.link)} className="flex w-full gap-3 rounded-lg px-2 py-2 text-left hover:bg-s2">
              {it.image && /^https:\/\/i\.ytimg\.com\//.test(it.image) && <img src={it.image} alt="" className="h-12 w-20 shrink-0 rounded object-cover" loading="lazy" />}
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm">{it.title}</span>
                <span className="block truncate text-xs text-faint">{it.source}{it.date ? ` · ${ago(it.date)}` : ''}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FeedEditor({ feeds, loaded, onChange, onDone }: { feeds: string[]; loaded?: Loaded[]; onChange: (f: string[]) => void; onDone?: () => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const add = () => {
    if (isYouTubeHandle(text)) return setErr('Links com @ do YouTube não têm feed. Abra o canal, clique em "Compartilhar canal > Copiar ID do canal" e cole youtube.com/channel/UC…')
    const url = feedUrl(text)
    if (!url) return setErr('Cole o endereço de um feed, canal do YouTube (/channel/UC…), subreddit, repositório do GitHub ou "hn".')
    if (feeds.includes(url)) return setErr('Esse feed já está na lista.')
    if (feeds.length >= 30) return setErr('No máximo 30 feeds por widget.')
    onChange([...feeds, url]); setText(''); setErr('')
  }
  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto p-3 text-sm">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="Feed, canal, subreddit, repositório ou hn" aria-label="Novo feed" className="min-w-0 flex-1" />
        <Button type="submit" variant="primary"><Plus size={14} /> Adicionar</Button>
      </form>
      {err && <p className="text-xs text-danger">{err}</p>}
      <ul className="space-y-1">
        {feeds.map((f) => {
          const l = loaded?.find((x) => x.url === f)
          return (
            <li key={f} className="flex items-center gap-2 rounded-lg bg-s2 px-2 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{l?.data?.title || f}</span>
                <span className={`block truncate text-xs ${l?.error ? 'text-danger' : 'text-faint'}`}>{l?.error ?? f}</span>
              </span>
              <IconButton size="sm" label={`Remover ${l?.data?.title || f}`} onClick={() => onChange(feeds.filter((x) => x !== f))}><Trash2 size={13} /></IconButton>
            </li>
          )
        })}
      </ul>
      {onDone && <Button className="self-start" onClick={onDone}>Pronto</Button>}
    </div>
  )
}
