export type Chat = { platform: 'twitch' | 'kick'; channel: string }

/** "twitch.tv/gaules", "kick.com/xqc", or just a channel name with the platform chosen → the chat to embed. */
export function parseChat(raw: string, fallback: Chat['platform']): Chat | null {
  const s = raw.trim().replace(/^@/, '')
  const m = /^(?:https?:\/\/)?(?:www\.)?(twitch\.tv|kick\.com)\/(?:popout\/)?([\w-]{2,40})(?:[/?#].*)?$/i.exec(s)
  if (m) return { platform: m[1].toLowerCase() === 'kick.com' ? 'kick' : 'twitch', channel: m[2].toLowerCase() }
  return /^[\w-]{2,40}$/.test(s) ? { platform: fallback, channel: s.toLowerCase() } : null
}

/** Twitch's chat embed only loads inside the page it names as parent: ours. */
export function chatUrl(c: Chat, parent: string) {
  return c.platform === 'twitch'
    ? `https://www.twitch.tv/embed/${c.channel}/chat?parent=${parent}&darkpopout`
    : `https://kick.com/popout/${c.channel}/chat`
}
