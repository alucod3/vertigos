import { Excalidraw } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { errMsg, type WidgetItem, type WidgetProps } from '../sdk.ts'

// Fonts are served by the app (public/excalidraw/fonts), never from a CDN.
;(window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = '/excalidraw/'

type Scene = { elements: readonly unknown[]; appState: { viewBackgroundColor?: string }; files: Record<string, unknown> }

/** One board per instance, saved in this widget's own collection 1.5 s after the last change. */
export default function WhiteboardWidget({ ctx }: WidgetProps) {
  const boards = ctx.useOwnCollection()
  const boardId = ctx.settings.boardId as string | undefined
  const board = boards.items?.find((b) => b.id === boardId)
  if (!boards.items) return <p className="p-4 text-sm text-faint">{boards.error ?? 'Abrindo o quadro…'}</p>
  if (boardId && !board) return <p className="p-4 text-sm text-danger">Este quadro foi apagado. Restaure-o na lixeira (Ctrl+K &gt; Lixeira) ou remova o widget.</p>
  return <Board ctx={ctx} board={board} save={boards.save} patch={boards.patch} />
}

function Board({ ctx, board, save, patch }: { ctx: WidgetProps['ctx']; board?: WidgetItem; save: ReturnType<WidgetProps['ctx']['useOwnCollection']>['save']; patch: ReturnType<WidgetProps['ctx']['useOwnCollection']>['patch'] }) {
  const initial = useMemo(() => {
    const d = board?.data as Scene | undefined
    // Stored as Excalidraw wrote it; it validates its own scene data on load.
    return d ? ({ elements: d.elements, appState: { viewBackgroundColor: d.appState?.viewBackgroundColor }, files: d.files } as ExcalidrawInitialDataState) : undefined
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const current = useRef(board)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<Scene>(undefined)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const lastJson = useRef(JSON.stringify(initial?.elements ?? []))
  const flush = () => {
    clearTimeout(timer.current)
    const data = pending.current
    if (!data) return
    pending.current = undefined
    setStatus('saving')
    // One save at a time: a second save before the first returns would create a duplicate board.
    queue.current = queue.current.then(() => (current.current
      ? patch(current.current, { data })
      : save({ title: `Quadro ${new Date().toLocaleDateString('pt-BR')}`, data }).then((r) => { ctx.setSettings({ boardId: r.id }); return r }))
      .then((r) => { current.current = r; setStatus('saved') }, (e) => { setStatus('error'); ctx.toast(`Quadro não salvo: ${errMsg(e)}`) }))
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  // Leaving the workspace, removing the widget or closing the app saves the last strokes instead of dropping them.
  useEffect(() => {
    const onLeave = () => flushRef.current()
    window.addEventListener('beforeunload', onLeave)
    return () => { window.removeEventListener('beforeunload', onLeave); flushRef.current() }
  }, [])
  const onChange = (elements: readonly unknown[], appState: { viewBackgroundColor?: string }, files: Record<string, unknown>) => {
    const json = JSON.stringify(elements)
    if (json === lastJson.current) return // selection, zoom and scroll are not changes
    lastJson.current = json
    pending.current = { elements, appState: { viewBackgroundColor: appState.viewBackgroundColor }, files }
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 1500)
  }
  return (
    <div className="relative h-full" onKeyDown={(e) => e.stopPropagation()}>
      <Excalidraw
        theme="dark" langCode="pt-BR" initialData={initial}
        onChange={(el, st, files) => onChange(el, st, files as Record<string, unknown>)}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: { saveFileToDisk: true } } }}
      />
      <span role="status" className={`pointer-events-none absolute bottom-2 right-3 text-xs ${status === 'error' ? 'text-danger' : 'text-faint'}`}>
        {status === 'saving' ? 'Salvando…' : status === 'error' ? 'Não salvo' : board || current.current ? 'Salvo' : ''}
      </span>
    </div>
  )
}
