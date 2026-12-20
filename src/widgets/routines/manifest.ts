import { lazy } from 'react'
import { Workflow } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'routines', name: 'Automações', icon: Workflow,
  description: 'Rotinas que abrem programas, pastas, arquivos, sites e scripts autorizados de uma vez, com atalho global opcional.',
  category: 'Automação', size: 'lg', span: 2, multiple: false,
  collections: ['routines'], capabilities: ['routines', 'shortcuts'], opens: 'routines',
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
