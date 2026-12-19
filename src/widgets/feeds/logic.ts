/** What the user pasted → the feed address: YouTube channel, subreddit, GitHub releases, Hacker News, or a feed URL as is. */
export function feedUrl(raw: string): string | null {
  const s = raw.trim()
  if (/^(hn|hacker ?news)$/i.test(s)) return 'https://hnrss.org/frontpage'
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null
  const host = u.hostname.replace(/^www\.|^old\./, '')
  const parts = u.pathname.split('/').filter(Boolean)
  if (host === 'youtube.com' && parts[0] === 'channel' && /^UC[\w-]{22}$/.test(parts[1] ?? '')) return `https://www.youtube.com/feeds/videos.xml?channel_id=${parts[1]}`
  if (host === 'youtube.com' && parts[0] === 'playlist' && u.searchParams.get('list')) return `https://www.youtube.com/feeds/videos.xml?playlist_id=${u.searchParams.get('list')}`
  if (host === 'reddit.com' && parts[0] === 'r' && parts[1] && parts.length <= 3 && !u.pathname.endsWith('.rss')) return `https://www.reddit.com/r/${parts[1]}/${parts[2] ? `${parts[2]}/` : ''}.rss`
  if (host === 'github.com' && parts.length === 2) return `https://github.com/${parts[0]}/${parts[1]}/releases.atom`
  return u.toString()
}

/** YouTube @handles have no feed address of their own: ask for the /channel/UC… link instead. */
export const isYouTubeHandle = (raw: string) => /youtube\.com\/@/i.test(raw)
