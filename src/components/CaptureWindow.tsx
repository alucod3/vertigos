import { useEffect, useState } from 'react'
import { api } from '../lib/api.ts'
import { CaptureBox } from './CaptureBox.tsx'

/** The floating box opened by the global shortcut. Esc or clicking elsewhere closes it. */
export function CaptureWindow() {
  const [session, setSession] = useState(0)

  // Each time it is shown, start clean with the cursor in the box.
  useEffect(() => api.capture.onShown(() => setSession((s) => s + 1)), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') api.capture.hide() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="drag flex h-full flex-col gap-2 border border-line-strong bg-s1 p-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="font-semibold text-fg">Vertig<span className="text-accent">OS</span> · Captura rápida</span>
        <span>Esc fecha</span>
      </div>
      <div className="no-drag">
        <CaptureBox key={session} autoFocus compact onSaved={() => setTimeout(() => api.capture.hide(), 450)} />
      </div>
    </div>
  )
}
