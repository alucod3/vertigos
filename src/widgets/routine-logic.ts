import type { RoutineRun } from '../lib/api.ts'
import type { Action } from '../state/model.ts'

export function runSummary(r: RoutineRun) {
  const bad = r.results.filter((x) => !x.ok)
  if (!r.results.length) return `${r.name}: rotina sem ações.`
  return bad.length
    ? `${r.name}: ${r.results.length - bad.length} de ${r.results.length} abertos. Falhou: ${bad.map((b) => `${b.label} (${b.error})`).join('; ')}`
    : `${r.name}: ${r.results.length} ${r.results.length === 1 ? 'item aberto' : 'itens abertos'}.`
}

/** Switches to the routine's workspace (if it still exists) and reports what opened and what failed. */
export function applyRun(r: RoutineRun, dispatch: (a: Action) => void, toast: (m: string) => void, workspaceIds: string[]) {
  if (r.workspaceId && workspaceIds.includes(r.workspaceId)) dispatch({ type: 'workspace/activate', id: r.workspaceId })
  toast(runSummary(r))
}
