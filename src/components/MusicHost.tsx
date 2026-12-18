import { isDesktop } from '../lib/api.ts'
import { useStore } from '../state/store.tsx'
import { WebPlayer } from '../widgets/MediaWidget.tsx'
import { playerUrl } from '../lib/entities.ts'

/** The YouTube playlist a "Música" widget started, as a URL, or undefined. */
export const playingYouTube = (settings: Record<string, unknown>) => (typeof settings.yt === 'string' ? settings.yt : undefined)

/**
 * Plays the YouTube playlist chosen in a "Música" widget out of sight, outside the workspaces, so the music goes on
 * while you switch workspace. Its buttons go through the Windows media controls like any other player.
 */
export function MusicHost() {
  const { state } = useStore()
  const url = state.prefs.removed.includes('music') ? undefined : state.workspaces.flatMap((ws) => ws.widgets).filter((w) => w.type === 'music').map((w) => playingYouTube(w.settings)).find(Boolean)
  if (!isDesktop || !url) return null
  return (
    <div aria-hidden className="pointer-events-none fixed -left-[10000px] top-0 h-[270px] w-[480px]">
      <WebPlayer key={url} src={playerUrl(url, true)} className="h-full w-full" />
    </div>
  )
}
