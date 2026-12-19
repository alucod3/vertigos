import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { api, isDesktop, type LoadResult } from '../lib/api.ts'
import { save } from '../lib/data.ts'
import { defaultState, normalizeState, reduce, takeScratchpads, type Action, type AppState } from './model.ts'

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'error'
export type Toast = { id: number; message: string; undo?: () => void }

type Ctx = {
  state: AppState
  dispatch: (a: Action) => void
  /** Runs an action and offers an 8 s undo that takes back only what it changed (later changes stay). */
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
// Once per app start, even if React runs the load twice (StrictMode in development).
let scratchpadsChecked = false

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, undefined, defaultState)
  const [status, setStatus] = useState<SaveStatus>('loading')
  const [saveError, setSaveError] = useState<string>()
  const [loadInfo, setLoadInfo] = useState<LoadResult>()
  const [toasts, setToasts] = useState<Toast[]>([])
  const stateRef = useRef(state)
  const dirty = useRef(false)
  const loaded = useRef(false)
  const pendingUndo = useRef<{ before: AppState; message: string }>(undefined)
  stateRef.current = state

  useEffect(() => {
    api.load()
      .then((r) => {
        setLoadInfo(r)
        if (!r.state) return
        const s = normalizeState(r.state)
        dispatch({ type: 'state/replace', state: s })
        convertScratchpads(s)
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
    if (reduce(stateRef.current, a) === stateRef.current) return // nothing changed: nothing to undo
    pendingUndo.current = { before: stateRef.current, message }
    dispatch(a)
  }, [])
  // The state rendered right after the action is its "after": undo compares against it by reference.
  useLayoutEffect(() => {
    const p = pendingUndo.current
    if (!p || p.before === state) return
    pendingUndo.current = undefined
    const after = state
    push({ message: p.message, undo: () => dispatch({ type: 'undo', before: p.before, after }) })
  }, [state, push])

  const toast = useCallback((message: string, undo?: () => void) => push({ message, undo }), [push])

  // The "Bloco temporário" widget was removed in 0.5: its text becomes a note, and the widget goes only after the note is on disk.
  function convertScratchpads(s: AppState) {
    if (scratchpadsChecked) return
    scratchpadsChecked = true
    for (const { widgetId, title, text } of takeScratchpads(s).texts) {
      const saved = text.trim() ? save('notes', { title: title ?? 'Bloco temporário', body: text }) : Promise.resolve()
      saved.then(
        () => {
          dispatch({ type: 'widget/remove', id: widgetId })
          if (text.trim()) push({ message: `O Bloco temporário "${title ?? 'Bloco temporário'}" agora é uma nota (veja em Notas ou Ctrl+K).` })
        },
        (e) => push({ message: `O texto do Bloco temporário não virou nota (${e?.message ?? e}). Ele continua guardado; tento de novo no próximo início.` }),
      )
    }
  }

  return (
    <StoreCtx.Provider value={{ state, dispatch, undoable, toast, toasts, dismiss, status, saveError, loadInfo }}>
      {children}
    </StoreCtx.Provider>
  )
}
