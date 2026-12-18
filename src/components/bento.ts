import type { WidgetInstance, WidgetSize } from '../state/model.ts'

/**
 * Fit-to-screen bento. Full-width widgets are horizontal bands; the half-width ones between two bands go to the
 * lighter column (reading order kept inside each column). Small and collapsed widgets keep their height; the rest
 * share what is left in proportion to their size.
 */
export type Section<W> = { kind: 'band'; item: W } | { kind: 'cols'; columns: W[][] }

/** rem. Fixed: header + content of a small widget, or the header alone when collapsed. */
const FIXED: Partial<Record<WidgetSize, number>> = { sm: 10 }
export const HEADER_REM = 2.5
export const WEIGHT: Record<WidgetSize, number> = { sm: 10, md: 17, lg: 26, xl: 38, fill: 60 }
/** Below this a flexible widget is unusable; the page scrolls instead of squeezing it further. */
export const MIN_REM = 9

export const fixedRem = (w: Pick<WidgetInstance, 'size' | 'collapsed'>) => (w.collapsed ? HEADER_REM : FIXED[w.size])
export const weight = (w: Pick<WidgetInstance, 'size' | 'collapsed'>) => (w.collapsed ? HEADER_REM : WEIGHT[w.size])
export const minRem = (w: Pick<WidgetInstance, 'size' | 'collapsed'>) => fixedRem(w) ?? MIN_REM

export function bento<W extends Pick<WidgetInstance, 'size' | 'collapsed' | 'span'>>(items: W[], cols: number): Section<W>[] {
  if (cols === 1) return items.length ? [{ kind: 'cols', columns: [items] }] : []
  const out: Section<W>[] = []
  let columns: W[][] | null = null
  for (const w of items) {
    if (w.span >= cols) { columns = null; out.push({ kind: 'band', item: w }); continue }
    if (!columns) { columns = Array.from({ length: cols }, () => []); out.push({ kind: 'cols', columns }) }
    const load = columns.map((c) => c.reduce((n, x) => n + weight(x), 0))
    columns[load.indexOf(Math.min(...load))].push(w)
  }
  return out
}

/** How much of the height a section asks for, and the least it can live with (rem). */
export function sectionSize<W extends Pick<WidgetInstance, 'size' | 'collapsed'>>(s: Section<W>) {
  const cols = s.kind === 'band' ? [[s.item]] : s.columns
  const fixedOnly = cols.every((c) => c.every((w) => fixedRem(w) !== undefined))
  return {
    grow: fixedOnly ? 0 : Math.max(...cols.map((c) => c.reduce((n, w) => n + weight(w), 0))),
    min: Math.max(...cols.map((c) => c.reduce((n, w) => n + minRem(w), 0) + (c.length - 1) * 0.75)),
  }
}
