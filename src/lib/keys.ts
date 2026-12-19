import type { KeyboardEvent } from 'react'

const KEY_NAMES: Record<string, string> = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Return' }
export const prettyKey = (a: string) => a.replace('Control', 'Ctrl').split('+').join(' + ')

/** Key event → global shortcut accelerator ("Control+Shift+Space"); null while only modifiers are down, '' when Ctrl/Alt is missing. */
export function accelerator(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null
  if (!e.ctrlKey && !e.altKey) return ''
  const key = KEY_NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key)
  return [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+')
}
