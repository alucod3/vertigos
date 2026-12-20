import { lazy } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'review', name: 'Revisão do dia', icon: ClipboardCheck,
  description: 'Agenda de hoje, caixa de entrada para triar, tarefas atrasadas para remarcar e o que vence hoje e amanhã.',
  category: 'Produtividade', size: 'lg', span: 2, multiple: false,
  // The inbox step files items as tasks, notes or Creative Hub entries.
  collections: ['tasks', 'inbox', 'notes', 'swipes'], capabilities: ['calendar'],
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
