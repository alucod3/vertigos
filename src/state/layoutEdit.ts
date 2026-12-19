import { useSyncExternalStore } from 'react'

// "Modo ajustes": drag and resize widgets. Off (locked) by default and after every restart, so the layout can't be
// changed by accident.
let editing = false
const subs = new Set<() => void>()
export const setEditing = (on: boolean) => { if (on !== editing) { editing = on; subs.forEach((f) => f()) } }
export const toggleEditing = () => setEditing(!editing)
export const useEditing = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => editing)
