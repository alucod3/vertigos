import { lazy } from 'react'
import { FolderKanban } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'projects', name: 'Projetos', icon: FolderKanban,
  description: 'Projetos com status, links e suas tarefas.',
  category: 'Produtividade', size: 'lg', span: 1, multiple: false,
  collections: ['projects', 'tasks', 'swipes'], opens: 'projects',
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
