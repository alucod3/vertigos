import { useEffect } from 'react'
import type { Entity } from '../../electron/entities.ts'

// "Open this item" requests (from search or the inbox) handed to whichever widget shows that kind of item.
type Req = { entity: Entity; id: string }
let pending: Req | null = null
const listeners = new Set<() => void>()

export function requestOpen(entity: Entity, id: string) {
  pending = { entity, id }
  listeners.forEach((l) => l())
}

/** Calls `handler` once for each open request of this entity; the first widget to take it consumes it. */
export function useOpenRequest(entity: Entity, handler: (id: string) => void) {
  useEffect(() => {
    const check = () => {
      if (pending?.entity !== entity) return
      const { id } = pending
      pending = null
      handler(id)
    }
    listeners.add(check)
    // A widget mounted because of the request picks it up on its first render.
    const t = setTimeout(check, 0)
    return () => { listeners.delete(check); clearTimeout(t) }
  }, [entity, handler])
}
