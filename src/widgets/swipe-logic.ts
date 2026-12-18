import { fold, SWIPE_CATEGORIES, type Swipe, type SwipeCategory } from '../../electron/entities.ts'

export type SwipeFilter = { q: string; category?: SwipeCategory; tag?: string; favorites?: boolean }

const label = (c: string) => SWIPE_CATEGORIES.find((x) => x.id === c)?.label ?? ''

/** Every word must appear (accent-insensitive) in title, content, tags or category; favourites first, then newest. */
export function filterSwipes(items: Swipe[], f: SwipeFilter) {
  const words = fold(f.q).split(/\s+/).filter(Boolean)
  return items
    .filter((s) =>
      (!f.category || s.category === f.category) &&
      (!f.favorites || s.favorite) &&
      (!f.tag || (s.tags ?? []).includes(f.tag)) &&
      (!words.length || words.every((w) => fold(`${s.title ?? ''} ${s.content ?? ''} ${(s.tags ?? []).join(' ')} ${label(s.category)}`).includes(w))))
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.updatedAt - a.updatedAt)
}

/** "#Gancho, dor  ,dor" → ["gancho", "dor"]: lowercase, no #, no blanks, no repeats. */
export function parseTags(input: string): string[] {
  return [...new Set(input.split(/[,\n]/).map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))]
}

/** Tags used in these items, most used first: the quick filter row. */
export function topTags(items: Swipe[], n = 12) {
  const count = new Map<string, number>()
  for (const s of items) for (const t of s.tags ?? []) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([t]) => t)
}

/** What "Copiar" puts on the clipboard: the content, or the title when there is no content. */
export const copyText = (s: Pick<Swipe, 'title' | 'content'>) => (s.content?.trim() ? s.content : s.title ?? '')
