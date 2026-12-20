// Shared by the recording widgets (OBS control, teleprompter, camera). No DOM.

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export type MarkKind = 'good' | 'retake'
export const MARK_LABEL: Record<MarkKind, string> = { good: 'Boa', retake: 'Refazer' }
/** A mark at a point of the recording (ms of recorded time, pauses excluded, as OBS counts it). */
export type Mark = { ms: number; kind: MarkKind }
/** One recording: when it started, its marks and, when OBS told us, the file. */
export type Take = { at: number; marks: Mark[]; file?: string }

/** Plain-text cut list, for the editor: one line per mark, ready to paste. */
export function cutList(take: Take, title?: string): string {
  const head = [title, new Date(take.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), take.file].filter(Boolean).join(' · ')
  return [head, ...take.marks.map((m) => `${clock(m.ms)}  ${MARK_LABEL[m.kind]}`)].join('\n')
}

// ---- Teleprompter scripts

/** Spoken words per minute used for the time estimate (an average reading pace). */
export const WPM = 150
export const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
/** "2 min 30 s" for the script read at `wpm`. */
export function readTime(text: string, wpm = WPM): string {
  const s = Math.round((words(text) / wpm) * 60)
  if (s < 60) return `${s} s`
  return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`
}
/** Blocks are paragraphs separated by a blank line. */
export const blocks = (text: string) => text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)

/** How the script is shown, kept with the script so the widget and the window agree. */
export type PrompterPrefs = { speed: number; size: number; mirror: boolean; record: boolean; width: number }
export const DEFAULT_PREFS: PrompterPrefs = { speed: 4, size: 3, mirror: false, record: false, width: 2 }
export const SIZES = [1.6, 2.1, 2.7, 3.4, 4.3, 5.4] // rem
/** Column width, in characters (the last one is the whole width). */
export const WIDTHS = [32, 44, 60, 200]
export const clampPrefs = (p: Partial<PrompterPrefs> | undefined): PrompterPrefs => {
  const v = { ...DEFAULT_PREFS, ...(p ?? {}) }
  return {
    speed: Math.min(10, Math.max(1, Math.round(v.speed))),
    size: Math.min(SIZES.length - 1, Math.max(0, Math.round(v.size))),
    mirror: v.mirror === true, record: v.record === true,
    width: Math.min(WIDTHS.length - 1, Math.max(0, Math.round(v.width))),
  }
}
export type Script = { body: string; prefs?: Partial<PrompterPrefs>; takes?: Take[] }
export const asScript = (data: unknown): Script => {
  const d = (data ?? {}) as Record<string, unknown>
  return { body: typeof d.body === 'string' ? d.body : '', prefs: d.prefs as Partial<PrompterPrefs>, takes: Array.isArray(d.takes) ? (d.takes as Take[]) : [] }
}

// ---- Before recording

export type CheckProblem = { text: string }
const GB = 1024 ** 3
/** What should stop a recording from starting without a second thought. */
export function problems(c: { free: number | null; mics: { name: string; muted: boolean }[] }): CheckProblem[] {
  const out: CheckProblem[] = []
  if (c.mics.length === 0) out.push({ text: 'Nenhum microfone no OBS: a gravação vai sair sem a sua voz.' })
  for (const m of c.mics) if (m.muted) out.push({ text: `"${m.name}" está mudo no OBS.` })
  if (c.free !== null && c.free < 5 * GB) out.push({ text: `Pouco espaço na pasta de gravação: ${(c.free / GB).toFixed(1)} GB livres.` })
  return out
}

/** Audio warnings from one meter reading; `silentFor` is how long (ms) the level has been below the floor. */
export function audioWarning(m: { muted: boolean; db: number }, silentFor: number, recording: boolean): string | undefined {
  if (m.muted) return 'Mudo no OBS'
  if (m.db > -1) return 'Estourando: abaixe o ganho'
  if (recording && silentFor >= 5000) return 'Sem som há mais de 5 s'
  return undefined
}
export const SILENCE_DB = -60
