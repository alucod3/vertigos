import { lazy } from 'react'
import { Lightbulb } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'creativehub', name: 'Creative Hub', icon: Lightbulb,
  description: 'Swipe file pessoal: hooks, headlines, ângulos, VSLs, copy e referências, com busca, tags e cópia rápida. Pode ter um por categoria.',
  category: 'Criação', size: 'fill', span: 2, multiple: true,
  collections: ['swipes', 'projects'], opens: 'swipes',
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
