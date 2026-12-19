import { lazy } from 'react'
import { Clock } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'clock', name: 'Relógio', description: 'Hora e data atuais.', icon: Clock,
  category: 'Essenciais', size: 'sm', span: 2, multiple: true,
  toggles: [{ key: 'seconds', label: 'Mostrar segundos' }],
  Component: lazy(() => import('./Widget.tsx')),
})
