import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { api, isDesktop, type LoadResult } from '../lib/api.ts'
import { defaultState, normalizeState, reduce, type Action, type AppState } from './model.ts'

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'error'
export type Toast = { id: number; message: string; undo?: () => void }

type Ctx = {
  state: AppState
  dispatch: (a: Action) => void
  /** Runs an action and offers a 8 s undo that restores the state from just before it. */
  undoable: (a: Action, message: string) => void
  toast: (message: string, undo?: () => void) => void
  toasts: Toast[]
  dismiss: (id: number) => void
  status: SaveStatus
  saveError?: string
  loadInfo?: LoadResult
}

const StoreCtx = createContext<Ctx | null>(null)

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error('useStore outside StoreProvider')
  return c
}

const SAVE_DELAY = 300

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, undefined, defaultState)
  const [status, setStatus] = useState<SaveStatus>('loading')
  const [saveError, setSaveError] = useState<string>()
  const [loadInfo, setLoadInfo] = useState<LoadResult>()
  const [toasts, setToasts] = useState<Toast[]>([])
  const stateRef = useRef(state)
  const dirty = useRef(false)
  const loaded = useRef(false)
  stateRef.current = state

  useEffect(() => {
    api.load()
      .then((r) => {
        setLoadInfo(r)
        if (r.state) dispatch({ type: 'state/replace', state: normalizeState(r.state) })
      })
      .catch((e) => setLoadInfo({ state: null, source: 'fresh', problem: String(e) }))
      .finally(() => {
        loaded.current = true
        setStatus('saved')
      })
  }, [])

  // Debounced save after every change; status only reads "saved" once the main process confirms the write.
  useEffect(() => {
    if (!loaded.current) return
    dirty.current = true
    setStatus('saving')
    let retry: number | undefined
    const save = () =>
      api.save(stateRef.current)
        .then(() => {
          dirty.current = false
          setSaveError(undefined)
          setStatus('saved')
        })
        .catch((e) => {
          setSaveError(String(e?.message ?? e))
          setStatus('error')
          retry = window.setTimeout(save, 3000)
        })
    const t = window.setTimeout(save, SAVE_DELAY)
    return () => {
      clearTimeout(t)
      clearTimeout(retry)
    }
  }, [state])

  // Closing the window inside the debounce window must not lose the last edit.
  useEffect(() => {
    const flush = () => {
      if (dirty.current) api.saveSync(stateRef.current)
    }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    // Desktop: the window waits for the save to be on disk before it closes.
    let unlisten: (() => void) | undefined
    if (isDesktop) {
      import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().onCloseRequested(async () => {
        if (dirty.current) await api.save(stateRef.current).catch(() => {})
      })).then((u) => { unlisten = u })
    }
    return () => {
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      unlisten?.()
    }
  }, [])

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    setToasts((list) => [...list.slice(-2), { ...t, id }])
    window.setTimeout(() => dismiss(id), t.undo ? 8000 : 3000)
  }, [dismiss])

  const undoable = useCallback((a: Action, message: string) => {
    const before = stateRef.current
    dispatch(a)
    push({ message, undo: () => dispatch({ type: 'state/replace', state: before }) })
  }, [push])

  const toast = useCallback((message: string, undo?: () => void) => push({ message, undo }), [push])

  return (
    <StoreCtx.Provider value={{ state, dispatch, undoable, toast, toasts, dismiss, status, saveError, loadInfo }}>
      {children}
    </StoreCtx.Provider>
  )
}
