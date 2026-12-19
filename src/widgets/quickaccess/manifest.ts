import { lazy } from 'react'
import { Rocket } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'quickaccess', name: 'Acesso rápido', icon: Rocket,
  description: 'Sites, pastas, arquivos e programas a um clique, com aviso de atalho quebrado.',
  category: 'Essenciais', size: 'lg', span: 1, multiple: false,
  collections: ['shortcuts'], capabilities: ['shortcuts'], opens: 'shortcuts',
  Component: lazy(() => import('./Widget.tsx')),
})
