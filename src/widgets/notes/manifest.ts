import { lazy } from 'react'
import { FileText } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'notes', name: 'Notas', icon: FileText,
  description: 'Notas salvas automaticamente, com fixar, filtro e versões anteriores.',
  category: 'Produtividade', size: 'fill', span: 1, multiple: false,
  collections: ['notes'], capabilities: ['noteHistory'], opens: 'notes',
  Component: lazy(() => import('./Widget.tsx')),
})
