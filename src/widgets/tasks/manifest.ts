import { lazy } from 'react'
import { CheckSquare } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'tasks', name: 'Tarefas', icon: CheckSquare,
  description: 'Hoje, próximas e concluídas, com prazo, prioridade, checklist e projeto.',
  category: 'Produtividade', size: 'lg', span: 1, multiple: true,
  collections: ['tasks', 'projects'], opens: 'tasks',
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
