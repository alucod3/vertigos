import { useSyncExternalStore } from 'react'
import { WEIGHT } from '../components/bento.ts'
import type { WidgetSize } from './model.ts'

// "Modo ajustes": drag and resize widgets. Off (locked) by default and after every restart, so the layout can't be
// changed by accident.
let editing = false
const subs = new Set<() => void>()
export const setEditing = (on: boolean) => { if (on !== editing) { editing = on; subs.forEach((f) => f()) } }
export const toggleEditing = () => setEditing(!editing)
export const useEditing = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => editing)

export const SIZES = Object.keys(WEIGHT) as WidgetSize[]

/** The preset closest to a height measured in the layout's own units (rem in scroll mode, weight in fit mode). */
export function nearestSize(units: number, sizes: WidgetSize[] = SIZES): WidgetSize {
  return sizes.reduce((best, s) => (Math.abs(WEIGHT[s] - units) < Math.abs(WEIGHT[best] - units) ? s : best))
}
