import { useEffect, useSyncExternalStore } from 'react'
import type { AnyEntity, RecordOf } from './entities.ts'
import { api } from './api.ts'

// One cache per collection, shared by every widget showing it. Writes update the cache only
// after the database confirms them, so what is on screen is what is on disk.

type State = { items?: unknown[]; error?: string; loading?: Promise<void> }
const store = new Map<AnyEntity, State>()
const listeners = new Map<AnyEntity, Set<() => void>>()

const NONE: State = {}
const get = (e: AnyEntity) => store.get(e) ?? NONE // stable reference for useSyncExternalStore
function set(e: AnyEntity, s: State) {
  store.set(e, s)
  listeners.get(e)?.forEach((l) => l())
}

export function reload(entity: AnyEntity) {
  const loading = api.db.list(entity)
    .then((items) => set(entity, { items }))
    .catch((err) => set(entity, { ...get(entity), loading: undefined, error: String(err?.message ?? err) }))
  store.set(entity, { ...get(entity), loading })
  return loading
}

// Another window (the capture box) wrote something: refresh that collection here.
api.db.onChanged((entity) => { if (store.has(entity)) reload(entity) })

const EMPTY: never[] = []

/** Live list of a collection. `items` is undefined while the first load is in flight. */
export function useRecords<E extends AnyEntity>(entity: E) {
  const s = useSyncExternalStore(
    (cb) => {
      if (!listeners.has(entity)) listeners.set(entity, new Set())
      listeners.get(entity)!.add(cb)
      return () => { listeners.get(entity)!.delete(cb) }
    },
    () => get(entity),
  )
  useEffect(() => {
    if (!s.items && !s.loading && !s.error) reload(entity)
  }, [entity, s.items, s.loading, s.error])
  return { items: (s.items ?? (s.error ? EMPTY : undefined)) as RecordOf<E>[] | undefined, error: s.error, retry: () => reload(entity) }
}

type Draft<E extends AnyEntity> = Omit<RecordOf<E>, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }

/** Saves and resolves with the stored record. Throws (with a readable message) if it was not saved. */
export async function save<E extends AnyEntity>(entity: E, rec: Draft<E> | RecordOf<E>): Promise<RecordOf<E>> {
  const { createdAt: _c, updatedAt: _u, ...data } = rec as RecordOf<E>
  const saved = (await api.db.upsert(entity, data)) as RecordOf<E>
  const items = (get(entity).items ?? []) as RecordOf<E>[]
  const exists = items.some((r) => r.id === saved.id)
  set(entity, { items: exists ? items.map((r) => (r.id === saved.id ? saved : r)) : [...items, saved] })
  return saved
}

export async function remove(entity: AnyEntity, id: string) {
  await api.db.remove(entity, id)
  set(entity, { items: (get(entity).items ?? []).filter((r) => (r as { id: string }).id !== id) })
}

export async function restore(entity: AnyEntity, id: string) {
  await api.db.restore(entity, id)
  await reload(entity)
}

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

// Edits made while an earlier save of the same record is still in flight build on that pending version,
// so a quick sequence of changes (notes, then priority) never overwrites one with stale data.
const pending = new Map<string, Record<string, unknown>>()

export async function patch<E extends AnyEntity>(entity: E, current: RecordOf<E>, changes: Partial<RecordOf<E>>): Promise<RecordOf<E>> {
  const rec = { ...(pending.get(current.id) ?? current), ...changes } as RecordOf<E>
  pending.set(current.id, rec)
  try {
    return await save(entity, rec)
  } finally {
    if (pending.get(current.id) === rec) pending.delete(current.id)
  }
}
