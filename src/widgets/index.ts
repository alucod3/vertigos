// Widget registry: every src/widgets/<id>/manifest.ts is picked up at build time. Adding a widget touches no other file.
import { Mic } from 'lucide-react'
import { api } from '../lib/api.ts'
import { isEntity, type AnyEntity } from '../lib/entities.ts'
import { WIDGET_ID, type WidgetSize } from '../state/model.ts'
import type { Capability, WidgetManifest } from './sdk.ts'

const found = import.meta.glob<{ default: WidgetManifest<Capability> }>('./*/manifest.ts', { eager: true })
const SIZES: WidgetSize[] = ['sm', 'md', 'lg', 'xl', 'fill']
export const CATEGORIES = ['Essenciais', 'Produtividade', 'Comunicação', 'Criação', 'Mídia', 'Automação', 'Ferramentas']

/** Why a manifest can't be loaded, or null when it is fine. */
export function manifestProblem(folder: string, m: WidgetManifest<Capability> | undefined, seen: Set<string>): string | null {
  if (!m || typeof m !== 'object') return 'manifest.ts não exporta um manifesto (export default defineWidget(...))'
  if (!WIDGET_ID.test(m.id ?? '')) return `id "${m.id}" inválido (use /^[a-z][a-z0-9]{1,29}$/)`
  if (m.id !== folder) return `id "${m.id}" diferente do nome da pasta "${folder}"`
  if (seen.has(m.id)) return `id "${m.id}" repetido`
  if (!SIZES.includes(m.size) || (m.span !== 1 && m.span !== 2)) return 'size/span inválidos'
  if (!CATEGORIES.includes(m.category)) return `categoria "${m.category}" inválida`
  if (m.collections?.some((c) => !isEntity(c))) return 'coleção desconhecida em collections'
  if (m.opens && m.opens !== 'own' && !m.collections?.includes(m.opens)) return '"opens" precisa estar em collections (ou ser "own")'
  return null
}

function load() {
  const seen = new Set<string>()
  const list: WidgetManifest<Capability>[] = []
  for (const [path, mod] of Object.entries(found)) {
    const folder = path.split('/')[1]
    const problem = manifestProblem(folder, mod.default, seen)
    if (problem) {
      const msg = `Widget "${folder}" ignorado: ${problem}.`
      if (import.meta.env.DEV) throw new Error(msg)
      api.diag.log(msg).catch(() => {})
      continue
    }
    seen.add(mod.default.id)
    list.push(mod.default)
  }
  return list.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name, 'pt-BR'))
}

/** Every widget built into this version, in store order: category, then name. */
export const WIDGETS = load()

export const widgetDef = (id: string) => WIDGETS.find((d) => d.id === id)

/** The modules the user keeps installed. */
export const installed = (removed: string[]) => (removed.length ? WIDGETS.filter((d) => !removed.includes(d.id)) : WIDGETS)

/** The widget whose search results these are: `opens` a shared collection, or "own" for `w.<id>`. */
export const widgetFor = (entity: AnyEntity) => WIDGETS.find((d) => (d.opens === 'own' ? `w.${d.id}` === entity : d.opens === entity))

/** Modules that are not widgets: functions for the whole computer. Installed and removed in the same store. */
export type FeatureDef = { id: string; name: string; description: string; icon: WidgetManifest['icon']; weight?: string }
export const FEATURES: FeatureDef[] = [
  {
    id: 'dictation', name: 'Ditado (Handy)', icon: Mic,
    description: 'Ditado no computador inteiro: aperte o atalho do Handy (Ctrl+Espaço) em qualquer programa, fale, aperte de novo e o texto aparece onde está o cursor. Transcreve no seu PC, sem internet.',
    weight: 'Leve para o VertigOS: o Handy roda à parte. Precisa do Handy instalado.',
  },
]
