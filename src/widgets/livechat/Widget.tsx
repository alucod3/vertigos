import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import type { WidgetProps } from '../sdk.ts'
import { chatUrl, parseChat, type Chat } from './logic.ts'

/** The service's own chat page, so login, emotes and moderation are the real ones. Each instance has its channel. */
export default function LiveChatWidget({ ctx }: WidgetProps) {
  const chat = ctx.settings.chat as Chat | undefined
  const [editing, setEditing] = useState(!chat)
  if (editing || !chat) return <Pick initial={chat} onPick={(c) => { ctx.setSettings({ chat: c }); setEditing(false) }} onCancel={chat ? () => setEditing(false) : undefined} />
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 py-1 text-xs text-faint">
        <span className="min-w-0 flex-1 truncate">{chat.channel} · {chat.platform === 'twitch' ? 'Twitch' : 'Kick'}</span>
        <IconButton size="sm" label="Trocar canal" onClick={() => setEditing(true)}><Pencil size={12} /></IconButton>
      </div>
      <iframe
        key={`${chat.platform}/${chat.channel}`}
        src={chatUrl(chat, location.hostname)}
        title={`Chat de ${chat.channel} (${chat.platform === 'twitch' ? 'Twitch' : 'Kick'})`}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-storage-access-by-user-activation"
        className="block min-h-0 w-full flex-1 border-0 bg-s1"
      />
    </div>
  )
}

function Pick({ initial, onPick, onCancel }: { initial?: Chat; onPick: (c: Chat) => void; onCancel?: () => void }) {
  const [platform, setPlatform] = useState<Chat['platform']>(initial?.platform ?? 'twitch')
  const [text, setText] = useState(initial?.channel ?? '')
  const [err, setErr] = useState('')
  return (
    <form className="flex h-full flex-col gap-2 p-4 text-sm" onSubmit={(e) => { e.preventDefault(); const c = parseChat(text, platform); c ? onPick(c) : setErr('Cole o link do canal ou digite o nome dele.') }}>
      <div role="group" aria-label="Plataforma" className="flex gap-1.5">
        {(['twitch', 'kick'] as const).map((p) => (
          <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)} className={`rounded-full border px-3 py-1 ${platform === p ? 'border-accent/50 bg-accent/15 text-fg' : 'border-line text-muted hover:text-fg'}`}>{p === 'twitch' ? 'Twitch' : 'Kick'}</button>
        ))}
      </div>
      <TextInput autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Canal ou link (twitch.tv/… ou kick.com/…)" aria-label="Canal" />
      {err && <p className="text-xs text-danger">{err}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary">Abrir chat</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>}
      </div>
    </form>
  )
}
