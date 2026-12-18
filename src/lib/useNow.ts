import { useEffect, useState } from 'react'

/** Current time, re-rendering on the given boundary (aligned, so a minute clock flips exactly on the minute). Pass 0 to stop ticking. */
export function useNow(everyMs: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!everyMs) return
    let t: number
    const tick = () => {
      setNow(Date.now())
      t = window.setTimeout(tick, everyMs - (Date.now() % everyMs) + 5)
    }
    t = window.setTimeout(tick, everyMs - (Date.now() % everyMs) + 5)
    return () => clearTimeout(t)
  }, [everyMs])
  return everyMs ? now : Date.now()
}
