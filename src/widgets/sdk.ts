// The widget contract (see docs/WIDGETS.md). A widget is a folder src/widgets/<id>/ with `manifest.ts` and its
// component; it talks to the app only through the `ctx` it receives. This is not a sandbox (everything runs in the
// same page): the real safety is in Rust, where every command validates its input, and in PR review, where the
// manifest shows in one screen what a widget touches.
import type { ComponentType, LazyExoticComponent } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Bridge } from '../lib/api.ts'
import type { AnyEntity, Base, Entity, OwnItem, RecordOf } from '../lib/entities.ts'
import type { WidgetSize } from '../state/model.ts'

/** /^[a-z][a-z0-9]{1,29}$/. Stored in the saved state: never changes once published. Same as the folder name. */
export type WidgetId = string

export type WidgetCategory = 'Essenciais' | 'Produtividade' | 'Comunicação' | 'Criação' | 'Mídia' | 'Automação' | 'Ferramentas'

/** Slices of the native bridge a widget can ask for. A new capability is a reviewed change in Rust and here. */
export type NativeApi = {
  /** Weather, exchange rates, system load. */
  info: Bridge['info']
  calendar: Bridge['calendar']
  /** Open/check Quick Access shortcuts by id, pick a file or folder. */
  shortcuts: Bridge['shortcuts']
  media: Bridge['media']
  music: Bridge['music']
  messenger: Bridge['messenger']
  routines: Bridge['routines']
  capture: Pick<Bridge['capture'], 'getShortcut' | 'show'>
  noteHistory: Bridge['db']['history']
  feeds: Bridge['feeds']
  sites: Bridge['sites']
  home: Bridge['home']
  obs: Bridge['obs']
  prompter: Bridge['prompter']
  vault: Bridge['vault']
  sensors: Bridge['sensors']
}
export type Capability = keyof NativeApi

/** Record of the widget's own collection (`w.<id>` in the database). */
export type WidgetItem = OwnItem

/** Live collection: the screen changes only after the database confirms. */
export type Collection<R extends Base> = {
  /** undefined while the first load is in flight. */
  items: R[] | undefined
  error?: string
  retry(): void
  /** Resolves with the stored record; rejects (readable message) if it was not saved. */
  save(rec: Omit<R, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<R>
  patch(current: R, changes: Partial<R>): Promise<R>
  /** Moves to the trash (kept 30 days). */
  remove(id: string): Promise<void>
  restore(id: string): Promise<void>
}

export type WidgetContext<C extends Capability = Capability> = {
  /** This instance on screen (unique id per instance; several exist when the manifest says `multiple`). */
  instance: { id: string; title?: string; /** Columns (of 4) and rows it takes on the grid. */ w: number; h: number }
  /** Settings of this instance. Settings only: content goes to collections. */
  settings: Record<string, unknown>
  /** Keys starting with "_" are run state: not copied to duplicates or saved layouts. */
  setSettings(patch: Record<string, unknown>): void
  /** Shared collection; only those listed in `manifest.collections` (any other throws). */
  useCollection<E extends Entity>(entity: E): Collection<RecordOf<E>>
  /** This widget type's private collection. */
  useOwnCollection(): Collection<WidgetItem>
  /** "Open record X" requests from the global search, for the collection in `manifest.opens`. */
  useOpenRequest(handler: (id: string) => void): void
  /** Shows the widget that opens this collection (here, in the workspace that has it, or added) and opens the record. */
  openRecord(entity: AnyEntity, id: string): void
  toast(message: string, undo?: () => void): void
  /** http(s) only; validated in Rust (`open_external`). */
  openUrl(url: string): Promise<void>
  copyText(text: string): Promise<void>
  /** Shows a widget of another type (here, in the workspace that has it, or added here). */
  showWidget(id: WidgetId): void
  goToWorkspace(id: string): void
  workspaces: { id: string; name: string }[]
  isDesktop: boolean
  /** Only the capabilities declared in `manifest.capabilities`. */
  native: Pick<NativeApi, C>
}

export type WidgetProps<C extends Capability = never> = { ctx: WidgetContext<C> }

export type WidgetManifest<C extends Capability = never> = {
  id: WidgetId
  name: string
  description: string
  icon: LucideIcon
  category: WidgetCategory
  /** Size when added: height hint (rows) and one column of two or the full width. */
  size: WidgetSize
  span: 1 | 2
  /** More than one instance may exist. */
  multiple: boolean
  /** Simple on/off options in the widget menu (stored in settings). */
  toggles?: { key: string; label: string }[]
  /** A few-valued choice in the widget menu, stored in settings[key] (ADR-002). Keep to about 3 per widget. */
  choices?: Choice[]
  /** Shared collections it reads or writes. */
  collections?: Entity[]
  /** Native capabilities it uses. */
  capabilities?: C[]
  /** Global search results of this collection open this widget. */
  opens?: Entity | 'own'
  /** Cost shown in the module store (memory, processes). */
  weight?: string
  Component: LazyExoticComponent<ComponentType<WidgetProps<C>>>
}

export type Choice = { key: string; label: string; options: { value: string; label: string }[]; default: string }

/** Reading size for text widgets; the frame applies it (settings.fontScale). */
export const FONT_SCALE: Choice = {
  key: 'fontScale', label: 'Tamanho da letra', default: 'm',
  options: [{ value: 's', label: 'Pequena' }, { value: 'm', label: 'Média' }, { value: 'l', label: 'Grande' }, { value: 'xl', label: 'Muito grande' }],
}
export const FONT_ZOOM: Record<string, number> = { s: 0.9, m: 1, l: 1.2, xl: 1.45 }

/** The value of a choice, falling back to its default when unset or no longer valid. */
export const choice = (c: Choice, settings: Record<string, unknown>) => {
  const v = settings[c.key]
  return typeof v === 'string' && c.options.some((o) => o.value === v) ? v : c.default
}

export const defineWidget = <C extends Capability = never>(m: WidgetManifest<C>) => m

export { DataGate, SaveBadge, useAutosave, ago, dueLabel, errMsg, type SaveState } from './shared/kit.tsx'
export { today, uid } from '../lib/data.ts'
export type { CalEvent, CalendarInfo, CaptureShortcut, FeedData, HomeEntity, MusicState, ObsCheck, ObsLevels, ObsStatus, RoutineRun, Sensors, SiteCheck, SystemStats, VaultNote, Weather } from '../lib/api.ts'
