import { ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { isDesktop } from '../lib/api.ts'
import { arrange, defaultState, widget, type AppState } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { SHORTCUTS } from './shortcuts.ts'
import { AccentPicker, DisplayPicker } from './SystemDrawer.tsx'
import { Button, Kbd } from './ui.tsx'

type Preset = 'keep' | 'default' | 'minimal' | 'empty'
const PRESETS: { id: Preset; name: string; description: string }[] = [
  { id: 'keep', name: 'Manter meus widgets', description: 'Não muda nada nos workspaces.' },
  { id: 'default', name: 'Recomendado', description: 'Início com captura, tarefas de hoje e atalhos; Trabalho com tarefas, projetos e timer; Creative Hub em Criação e notas em Pesquisa.' },
  { id: 'minimal', name: 'Mínimo', description: 'Só relógio e captura rápida no Início. Os outros workspaces começam vazios.' },
  { id: 'empty', name: 'Do zero', description: 'Todos os workspaces vazios. Você monta tudo.' },
]

/** Builds the workspaces for a preset, keeping prefs and anything the user already saved. */
export function applyPreset(s: AppState, preset: Exclude<Preset, 'keep'>): AppState {
  const base = defaultState().workspaces
  const workspaces =
    preset === 'default' ? base
    : preset === 'minimal' ? base.map((w) => ({ ...w, widgets: w.id === 'home' ? arrange([widget('clock', { size: 'sm', span: 2 }), widget('capture', { size: 'sm', span: 2 })]) : [] }))
    : base.map((w) => ({ ...w, widgets: [] }))
  const custom = s.workspaces.filter((w) => !w.builtin)
  return { ...s, workspaces: [...workspaces, ...custom], activeWorkspaceId: 'home', onboarded: true }
}

export function Onboarding() {
  const { state, dispatch, loadInfo } = useStore()
  // Re-running setup over saved data: never replace widgets unless asked.
  const returning = !!loadInfo && loadInfo.source !== 'fresh'
  const steps = [...(isDesktop ? ['monitor'] : []), 'theme', 'layout', 'shortcuts'] as const
  const [i, setI] = useState(0)
  const [preset, setPreset] = useState<Preset>(returning ? 'keep' : 'default')
  const step = steps[i]
  const last = i === steps.length - 1

  const finish = (skip = false) => {
    if (skip || preset === 'keep') dispatch({ type: 'onboarding/done' })
    else dispatch({ type: 'state/replace', state: applyPreset(state, preset) })
  }

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto p-6">
      <div className="anim-in w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <span className="text-sm font-semibold tracking-tight">VertigOS</span>
          <div className="flex gap-1" aria-label={`Passo ${i + 1} de ${steps.length}`}>
            {steps.map((s, k) => <span key={s} className={`h-1 w-6 rounded-full ${k <= i ? 'bg-accent' : 'bg-s3'}`} />)}
          </div>
        </div>

        {step === 'monitor' && (
          <>
            <h1 className="text-xl font-semibold">Em qual monitor o VertigOS fica?</h1>
            <p className="mb-4 mt-1 text-sm text-muted">Escolha o monitor vertical (ou qualquer outro). Dá para mudar depois em Sistema.</p>
            <DisplayPicker />
          </>
        )}
        {step === 'theme' && (
          <>
            <h1 className="text-xl font-semibold">Escolha a cor de destaque</h1>
            <p className="mb-4 mt-1 text-sm text-muted">Usada em foco, seleção e botões principais.</p>
            <AccentPicker />
          </>
        )}
        {step === 'layout' && (
          <>
            <h1 className="text-xl font-semibold">Como quer começar?</h1>
            <p className="mb-4 mt-1 text-sm text-muted">Nenhum conteúdo de exemplo é criado: os blocos começam vazios.</p>
            <div role="radiogroup" className="flex flex-col gap-1.5">
              {PRESETS.filter((p) => returning || p.id !== 'keep').map((p) => (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={preset === p.id}
                  onClick={() => setPreset(p.id)}
                  className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${preset === p.id ? 'border-accent bg-accent/5' : 'border-line hover:border-line-strong'}`}
                >
                  <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border ${preset === p.id ? 'border-accent bg-accent text-on-accent' : 'border-line-strong'}`}>
                    {preset === p.id && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span>
                    <span className="block text-[0.93rem] font-medium">{p.name}</span>
                    <span className="block text-xs text-muted">{p.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        {step === 'shortcuts' && (
          <>
            <h1 className="text-xl font-semibold">Atalhos principais</h1>
            <p className="mb-4 mt-1 text-sm text-muted">Tudo também está na paleta de comandos.</p>
            <div className="flex flex-col gap-1.5">
              {SHORTCUTS.slice(0, 6).map(([k, d]) => (
                <div key={k} className="flex items-center justify-between text-sm"><span className="text-muted">{d}</span><Kbd>{k}</Kbd></div>
              ))}
            </div>
          </>
        )}

        <div className="mt-8 flex items-center justify-between">
          <Button variant="ghost" onClick={() => (i === 0 ? finish(true) : setI(i - 1))}>{i === 0 ? 'Pular' : 'Voltar'}</Button>
          <Button variant="primary" autoFocus onClick={() => (last ? finish() : setI(i + 1))}>
            {last ? 'Concluir' : 'Continuar'} {!last && <ArrowRight size={15} />}
          </Button>
        </div>
      </div>
    </div>
  )
}
