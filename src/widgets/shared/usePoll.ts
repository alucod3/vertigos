import { useCallback, useEffect, useRef, useState } from 'react'
import { errMsg } from './kit.tsx'

/** Runs `load` now and every `ms`, skipping while the window is hidden; `ms` 0 loads once. Keeps the last good value on error. */
export function usePoll<T>(load: () => Promise<T>, ms: number, enabled = true, key: unknown = null) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const fn = useRef(load)
  fn.current = load
  const run = useCallback(() => {
    setBusy(true)
    return fn.current().then((d) => { setData(d); setError(undefined) }, (e) => setError(errMsg(e))).finally(() => setBusy(false))
  }, [])
  useEffect(() => {
    if (!enabled) return
    run()
    if (!ms) return
    const t = setInterval(() => { if (!document.hidden) run() }, ms)
    return () => clearInterval(t)
  }, [enabled, ms, run, key])
  return { data, error, busy, reload: run, setData }
}
