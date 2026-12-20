// Builds the `ctx` a widget receives (src/widgets/sdk.ts). This is the only bridge between a widget and the app.
import { useCallback, useMemo } from 'react'
import { api, isDesktop } from '../lib/api.ts'
import { patch, remove, restore, save, useRecords } from '../lib/data.ts'
import type { AnyEntity, OwnEntity, RecordOf } from '../lib/entities.ts'
import { requestOpen, useOpenRequest } from '../lib/open.ts'
import type { WidgetInstance } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { widgetFor } from '../widgets/index.ts'
import type { Capability, Collection, NativeApi, WidgetContext, WidgetManifest } from '../widgets/sdk.ts'
import { useShowWidget } from './AddWidgetDialog.tsx'

const NATIVE: NativeApi = {
  info: api.info,
  calendar: api.calendar,
  shortcuts: api.shortcuts,
  media: api.media,
  music: api.music,
  messenger: api.messenger,
  routines: api.routines,
  capture: { getShortcut: api.capture.getShortcut, show: api.capture.show },
  noteHistory: api.db.history,
  feeds: api.feeds, sites: api.sites, home: api.home, obs: api.obs, prompter: api.prompter, vault: api.vault, sensors: api.sensors,
}

// One native object per widget type, so effects that depend on ctx.native don't rerun on every app change.
const nativeCache = new WeakMap<object, NativeApi>()
const nativeFor = (def: WidgetManifest<Capability>) => {
  if (!nativeCache.has(def)) nativeCache.set(def, Object.fromEntries((def.capabilities ?? []).map((c) => [c, NATIVE[c]])) as NativeApi)
  return nativeCache.get(def)!
}

function useCollectionOf<E extends AnyEntity>(entity: E): Collection<RecordOf<E>> {
  const live = useRecords(entity)
  const ops = useMemo(() => ({
    save: (rec: unknown) => save(entity, rec as RecordOf<E>),
    patch: (current: RecordOf<E>, changes: Partial<RecordOf<E>>) => patch(entity, current, changes),
    remove: async (id: string) => { await remove(entity, id) },
    restore: (id: string) => restore(entity, id),
  }), [entity])
  return { ...live, ...ops } as Collection<RecordOf<E>>
}

/** Shows the widget that opens this collection and hands it the record (global search, links between widgets). */
export function useOpenRecord() {
  const show = useShowWidget()
  return useCallback((entity: AnyEntity, id: string) => {
    const def = widgetFor(entity)
    if (def) show(def.id)
    requestOpen(entity, id)
  }, [show])
}

export function useWidgetContext(def: WidgetManifest<Capability>, w: WidgetInstance): WidgetContext {
  const { state, dispatch, toast } = useStore()
  const showWidget = useShowWidget()
  const openRecord = useOpenRecord()
  const setSettings = useCallback((p: Record<string, unknown>) => dispatch({ type: 'widget/settings', id: w.id, patch: p }), [dispatch, w.id])
  const goToWorkspace = useCallback((id: string) => dispatch({ type: 'workspace/activate', id }), [dispatch])
  const workspaces = useMemo(() => state.workspaces.map(({ id, name }) => ({ id, name })), [state.workspaces])

  return useMemo((): WidgetContext => {
    const declared = new Set<string>(def.collections ?? [])
    const own = `w.${def.id}` as OwnEntity
    const opens: AnyEntity | undefined = def.opens === 'own' ? own : def.opens
    return {
      instance: { id: w.id, title: w.title, w: w.w, h: w.h },
      settings: w.settings,
      setSettings,
      useCollection: (entity) => {
        if (!declared.has(entity)) throw new Error(`O widget "${def.id}" usa a coleção "${entity}" sem declará-la em collections no manifest.ts.`)
        return useCollectionOf(entity)
      },
      useOwnCollection: () => useCollectionOf(own),
      useOpenRequest: (handler) => {
        if (!opens) throw new Error(`O widget "${def.id}" recebe pedidos de abrir registros sem declarar "opens" no manifest.ts.`)
        useOpenRequest(opens, handler)
      },
      openRecord,
      toast,
      openUrl: api.openExternal,
      copyText: api.copyText,
      showWidget,
      goToWorkspace,
      workspaces,
      isDesktop,
      native: nativeFor(def),
    }
  }, [def, w.id, w.title, w.w, w.h, w.settings, setSettings, openRecord, toast, showWidget, goToWorkspace, workspaces])
}
