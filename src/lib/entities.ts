// Types and validation used by the screen and the browser preview. The desktop app validates again in Rust
// (src-tauri/src/entities.rs). No DOM imports here.

type FieldType = 'text' | 'int' | 'bool' | 'json'

export const ENTITIES = {
  inbox: { fields: { text: 'text' }, required: ['text'], search: ['text'] },
  notes: { fields: { title: 'text', body: 'text', tags: 'json', pinned: 'bool', projectId: 'text' }, required: [], search: ['title', 'body', 'tags'] },
  tasks: {
    fields: { title: 'text', notes: 'text', priority: 'int', due: 'text', done: 'bool', doneAt: 'int', projectId: 'text', checklist: 'json', repeat: 'text', spentMin: 'int' },
    required: ['title'], search: ['title', 'notes'],
  },
  projects: { fields: { name: 'text', description: 'text', status: 'text', links: 'json' }, required: ['name'], search: ['name', 'description'] },
  shortcuts: { fields: { name: 'text', kind: 'text', target: 'text', group: 'text', favorite: 'bool', sort: 'int', uses: 'int', usedAt: 'int' }, required: ['name', 'target'], search: ['name', 'target', 'group'] },
  swipes: {
    fields: { title: 'text', content: 'text', category: 'text', tags: 'json', links: 'json', favorite: 'bool', projectId: 'text' },
    required: ['category'], search: ['title', 'content', 'tags', 'category'],
  },
  routines: { fields: { name: 'text', workspaceId: 'text', hotkey: 'text', actions: 'json' }, required: ['name'], search: ['name'] },
  media: {
    fields: { title: 'text', url: 'text', path: 'text', category: 'text', favorite: 'bool', later: 'bool', playedAt: 'int', position: 'int' },
    required: ['title'], search: ['title', 'url', 'path', 'category'],
  },
} as const satisfies Record<string, { fields: Record<string, FieldType>; required: readonly string[]; search: readonly string[] }>

export type Entity = keyof typeof ENTITIES
export const ENTITY_NAMES = Object.keys(ENTITIES) as Entity[]
export const isEntity = (v: unknown): v is Entity => typeof v === 'string' && v in ENTITIES

/** A widget's private collection, `w.<widget id>` (same rule as the manifest id; checked again in Rust). */
export type OwnEntity = `w.${string}`
export type AnyEntity = Entity | OwnEntity
export const isOwnEntity = (v: unknown): v is OwnEntity => typeof v === 'string' && /^w\.[a-z][a-z0-9]{1,29}$/.test(v)

export type Base = { id: string; createdAt: number; updatedAt: number }
/** Record of a widget's own collection: an optional title (the only searchable field) and free-form JSON data. */
export type OwnItem = Base & { title?: string; data: unknown }
export type InboxItem = Base & { text: string }
export type Note = Base & { title?: string; body?: string; tags?: string[]; pinned?: boolean; projectId?: string }
export type ChecklistItem = { id: string; text: string; done: boolean }
export type Task = Base & {
  title: string; notes?: string; priority?: number; due?: string; done?: boolean; doneAt?: number; projectId?: string; checklist?: ChecklistItem[]
  /** Completing a repeating task creates the next one. */
  repeat?: Repeat
  /** Minutes of finished focus sessions spent on it. */
  spentMin?: number
}
export const REPEATS = ['daily', 'weekdays', 'weekly', 'monthly'] as const
export type Repeat = (typeof REPEATS)[number]
export type ProjectStatus = 'active' | 'paused' | 'done'
export type ProjectLink = { id: string; label: string; url: string }
export type Project = Base & { name: string; description?: string; status?: ProjectStatus; links?: ProjectLink[] }
export type ShortcutKind = 'url' | 'folder' | 'file' | 'app'
export type Shortcut = Base & { name: string; kind: ShortcutKind; target: string; group?: string; favorite?: boolean; sort?: number; uses?: number; usedAt?: number }
/** One step of a routine. "script" (.bat/.cmd) runs only after the user authorizes that exact file in a system dialog. */
export type RoutineAction = { id: string; kind: ShortcutKind | 'script'; target: string; label?: string }
export type Routine = Base & { name: string; workspaceId?: string; hotkey?: string; actions?: RoutineAction[] }
export const ACTION_KINDS = ['app', 'folder', 'file', 'url', 'script'] as const
export const SCRIPT_EXT = /\.(bat|cmd)$/i

/** A web link (YouTube, Twitch, Kick, podcast, live) or a local audio/video file. */
export type Media = Base & { title: string; url?: string; path?: string; category?: string; favorite?: boolean; later?: boolean; playedAt?: number
  /** Seconds where a local file was paused, to pick up from there. */
  position?: number }
/** Local media file, served by id only (never by path). */
export const mediaSrc = (id: string) => `${typeof location === 'undefined' || location.protocol !== 'https:' ? 'http' : 'https'}://vmedia.localhost/${encodeURIComponent(id)}`
export const MEDIA_EXT = /\.(mp4|webm|mkv|mov|m4v|ogv|mp3|m4a|aac|wav|ogg|opus|flac)$/i
/**
 * Link → URL of the service's own player, so it plays inside the app with the service's real controls.
 * Anything not recognised plays as the page itself.
 */
export function playerUrl(raw: string, autoplay: boolean, startSec = 0, parent = typeof location === 'undefined' ? 'tauri.localhost' : location.hostname): string {
  let u: URL
  try { u = new URL(raw) } catch { return raw }
  const host = u.hostname.replace(/^(www\.|m\.)/, '')
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com') {
    const id = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1]
    const list = u.searchParams.get('list')
    // enablejsapi: focus sessions pause it by postMessage; start: resume where it stopped.
    const q = `autoplay=${autoplay ? 1 : 0}&rel=0&enablejsapi=1${startSec > 5 ? `&start=${Math.floor(startSec)}` : ''}`
    if (id && /^[\w-]{6,}$/.test(id)) return `https://www.youtube.com/embed/${id}?${q}`
    if (list && /^[\w-]+$/.test(list)) return `https://www.youtube.com/embed/videoseries?list=${list}&${q}`
  }
  if (host === 'twitch.tv') {
    const [a, b] = u.pathname.split('/').filter(Boolean)
    // Twitch's embed only plays inside the page it names as parent: ours.
    const base = `https://player.twitch.tv/?parent=${parent}&autoplay=${autoplay}`
    if (a === 'videos' && /^\d+$/.test(b ?? '')) return `${base}&video=v${b}`
    if (a && !b && /^\w+$/.test(a)) return `${base}&channel=${a}`
  }
  if (host === 'kick.com') {
    const KICK_PAGES = ['browse', 'categories', 'category', 'following', 'search', 'settings', 'dashboard', 'subscriptions', 'video', 'clips', 'privacy-policy', 'terms-of-service', 'community-guidelines', 'dmca-policy']
    const [a, b, c] = u.pathname.split('/').filter(Boolean)
    const q = `autoplay=${autoplay}&muted=false`
    if (a && b === 'videos' && /^[\w-]+$/.test(c ?? '')) return `https://player.kick.com/video/${c}?${q}`
    if (a && b === 'clips' && /^[\w-]+$/.test(a) && /^[\w-]+$/.test(c ?? '')) return `https://player.kick.com/${a}?clip=${c}&${q}`
    // Site pages that are not channels open as a page, not as an empty player.
    if (a && !b && /^[\w-]+$/.test(a) && !KICK_PAGES.includes(a.toLowerCase())) {
      const clip = u.searchParams.get('clip')
      return clip && /^[\w-]+$/.test(clip) ? `https://player.kick.com/${a}?clip=${clip}&${q}` : `https://player.kick.com/${a}?${q}`
    }
  }
  if (host === 'open.spotify.com' && /^\/(episode|show|track|album|playlist)\/\w+/.test(u.pathname)) return `https://open.spotify.com/embed${u.pathname}`
  return raw
}

export type SwipeCategory = 'hooks' | 'headlines' | 'angles' | 'creatives' | 'vsls' | 'copy' | 'story' | 'references' | 'ideas'
export type Swipe = Base & { title?: string; content?: string; category: SwipeCategory; tags?: string[]; links?: ProjectLink[]; favorite?: boolean; projectId?: string }

/** Creative Hub categories, in the order the PRD lists them. */
export const SWIPE_CATEGORIES: { id: SwipeCategory; label: string }[] = [
  { id: 'hooks', label: 'Hooks' },
  { id: 'headlines', label: 'Headlines' },
  { id: 'angles', label: 'Ângulos' },
  { id: 'creatives', label: 'Criativos' },
  { id: 'vsls', label: 'VSLs' },
  { id: 'copy', label: 'Copywriting' },
  { id: 'story', label: 'Storytelling' },
  { id: 'references', label: 'Referências' },
  { id: 'ideas', label: 'Ideias' },
]

export type RecordOf<E extends AnyEntity> = E extends Entity ? {
  inbox: InboxItem; notes: Note; tasks: Task; projects: Project; shortcuts: Shortcut; swipes: Swipe; media: Media; routines: Routine
}[E] : OwnItem

export type SearchHit = { entity: AnyEntity; id: string; title: string; snippet: string }
export type NoteVersion = { id: number; title: string; body: string; savedAt: number }

export const SHORTCUT_KINDS: ShortcutKind[] = ['url', 'folder', 'file', 'app']
export const PROJECT_STATUSES: ProjectStatus[] = ['active', 'paused', 'done']
const MAX_TEXT = 1_000_000
const MAX_JSON = 256_000

/** Lowercase, no accents: "Ação" and "acao" match each other in search. */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Trust boundary: keeps only declared fields with the right types; throws on anything required that is missing or bad. */
export function sanitize(entity: AnyEntity, raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Registro inválido.')
  if (!isEntity(entity)) return sanitizeOwn(entity, raw as Record<string, unknown>)
  const spec = ENTITIES[entity]
  const src = raw as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [key, type] of Object.entries(spec.fields) as [string, FieldType][]) {
    const v = src[key]
    if (v === undefined || v === null) continue
    if (type === 'text') {
      if (typeof v !== 'string') throw new Error(`Campo "${key}" deve ser texto.`)
      if (v.length > MAX_TEXT) throw new Error(`Campo "${key}" grande demais.`)
      out[key] = v
    } else if (type === 'int') {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Campo "${key}" deve ser número.`)
      out[key] = Math.round(v)
    } else if (type === 'bool') {
      out[key] = v === true
    } else {
      if (JSON.stringify(v).length > MAX_JSON) throw new Error(`Campo "${key}" grande demais.`)
      out[key] = structuredClone(v)
    }
  }
  for (const key of spec.required) {
    if (typeof out[key] !== 'string' || !(out[key] as string).trim()) throw new Error(`Campo obrigatório: "${key}".`)
  }
  if (entity === 'shortcuts' && !SHORTCUT_KINDS.includes(out.kind as ShortcutKind)) throw new Error('Tipo de atalho inválido.')
  if (entity === 'swipes' && !SWIPE_CATEGORIES.some((c) => c.id === out.category)) throw new Error('Categoria inválida.')
  if (out.links !== undefined && !(Array.isArray(out.links) && out.links.every((l) => l && typeof l.url === 'string' && /^https?:\/\//i.test(l.url)))) throw new Error('Links precisam começar com http:// ou https://.')
  if (entity === 'routines') {
    const a = out.actions
    if (a !== undefined && !(Array.isArray(a) && a.length <= 30 && a.every((x) => x && typeof x.id === 'string' && ACTION_KINDS.includes(x.kind) && typeof x.target === 'string' && x.target.length <= 2000 && (x.label === undefined || typeof x.label === 'string'))))
      throw new Error('Ações inválidas.')
    if (out.hotkey !== undefined && !/^[\w+]{1,60}$/.test(out.hotkey as string)) throw new Error('Atalho inválido.')
  }
  if (entity === 'media') {
    if (!out.url === !out.path) throw new Error('Informe um link ou um arquivo.')
    if (out.url !== undefined && !/^https?:\/\//i.test(out.url as string)) throw new Error('O link precisa começar com http:// ou https://.')
    if (out.path !== undefined && !MEDIA_EXT.test(out.path as string)) throw new Error('Formato de mídia não suportado.')
  }
  if (entity === 'tasks' && out.repeat !== undefined && !REPEATS.includes(out.repeat as Repeat)) throw new Error('Repetição inválida.')
  if (entity === 'projects' && out.status !== undefined && !PROJECT_STATUSES.includes(out.status as ProjectStatus)) throw new Error('Status de projeto inválido.')
  if (out.tags !== undefined && !(Array.isArray(out.tags) && out.tags.every((t) => typeof t === 'string'))) throw new Error('Tags inválidas.')
  return out
}

/** Own collections keep `title` (text) and `data` (any JSON, required); every other field is dropped. */
function sanitizeOwn(entity: string, src: Record<string, unknown>): Record<string, unknown> {
  if (!isOwnEntity(entity)) throw new Error(`Coleção inválida: "${entity}".`)
  const out: Record<string, unknown> = {}
  if (src.title !== undefined && src.title !== null) {
    if (typeof src.title !== 'string') throw new Error('Campo "title" deve ser texto.')
    if (src.title.length > MAX_TEXT) throw new Error('Campo "title" grande demais.')
    out.title = src.title
  }
  const json = src.data === undefined ? undefined : JSON.stringify(src.data)
  if (json === undefined) throw new Error('Campo obrigatório: "data".')
  if (json.length > MAX_JSON) throw new Error('Campo "data" grande demais.')
  out.data = JSON.parse(json)
  return out
}

export function searchText(entity: AnyEntity, data: Record<string, unknown>) {
  if (!isEntity(entity)) return fold(typeof data.title === 'string' ? data.title : '')
  return fold(ENTITIES[entity].search.map((k) => {
    const v = data[k]
    return Array.isArray(v) ? v.join(' ') : typeof v === 'string' ? v : ''
  }).join(" \n ") + (entity === "swipes" ? ` ${SWIPE_CATEGORIES.find((c) => c.id === data.category)?.label ?? ""}` : ""))
}

/** Title and snippet shown in search results. */
export function describe(entity: AnyEntity, d: Record<string, unknown>): { title: string; snippet: string } {
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  if (!isEntity(entity)) return { title: s(d.title) || 'Sem título', snippet: '' }
  const firstLine = (t: string) => t.split('\n').find((l) => l.trim())?.trim() ?? ''
  switch (entity) {
    case 'inbox': return { title: firstLine(s(d.text)), snippet: '' }
    case 'notes': return { title: s(d.title) || firstLine(s(d.body)) || 'Nota sem título', snippet: s(d.body).slice(0, 140) }
    case 'tasks': return { title: s(d.title), snippet: s(d.notes).slice(0, 140) }
    case 'projects': return { title: s(d.name), snippet: s(d.description).slice(0, 140) }
    case 'shortcuts': return { title: s(d.name), snippet: s(d.target) }
    case 'routines': return { title: s(d.name), snippet: `${Array.isArray(d.actions) ? d.actions.length : 0} ações` }
    case 'media': return { title: s(d.title), snippet: s(d.category) || s(d.url) || s(d.path) }
    case 'swipes': {
      const label = SWIPE_CATEGORIES.find((c) => c.id === d.category)?.label ?? ''
      return { title: s(d.title) || firstLine(s(d.content)) || 'Sem título', snippet: `${label} · ${s(d.content).replace(/\s+/g, ' ').slice(0, 120)}` }
    }
  }
}
