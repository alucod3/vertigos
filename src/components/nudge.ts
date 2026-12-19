import type { Layout, LayoutItem } from 'react-grid-layout'
import { moveElement, verticalCompactor } from 'react-grid-layout/core'

export type Nudge = 'up' | 'down' | 'left' | 'right' | 'wider' | 'narrower' | 'taller' | 'shorter' | { width: number }

/**
 * Keyboard and menu moves, through the grid's own rules so they push and settle exactly like a drag.
 * Up/down jump over the nearest widget in the way, which takes the freed place.
 */
export function nudgeLayout(layout: Layout, id: string, n: Nudge, cols: number): Layout {
  const all = verticalCompactor.compact(layout.map((l) => ({ ...l })), cols) as LayoutItem[]
  const me = all.find((l) => l.i === id)
  if (!me) return all
  if (typeof n === 'object') { me.w = Math.min(cols, n.width); me.x = Math.min(me.x, cols - me.w) }
  else if (n === 'wider' || n === 'narrower') me.w = Math.max(1, Math.min(cols - me.x, me.w + (n === 'wider' ? 1 : -1)))
  else if (n === 'taller' || n === 'shorter') { if (me.isResizable !== false) me.h = Math.max(2, me.h + (n === 'taller' ? 1 : -1)) }
  else if (n === 'left' || n === 'right') return verticalCompactor.compact(moveElement(all, me, n === 'left' ? Math.max(0, me.x - 1) : Math.min(cols - me.w, me.x + 1), me.y, true, false, 'vertical', cols), cols)
  else {
    const over = (l: LayoutItem) => l.i !== id && l.x < me.x + me.w && me.x < l.x + l.w
    if (n === 'up') {
      const above = all.filter((l) => over(l) && l.y < me.y).sort((a, b) => b.y - a.y)[0]
      if (above) return verticalCompactor.compact(moveElement(all, me, me.x, above.y, true, false, 'vertical', cols), cols)
    } else {
      // Going down: sit right under the widget below; compaction then lifts that one into the freed place.
      const below = all.filter((l) => over(l) && l.y > me.y).sort((a, b) => a.y - b.y)[0]
      if (below) me.y = below.y + below.h
    }
  }
  return verticalCompactor.compact(all, cols)
}
