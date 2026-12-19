import { lazy } from 'react'
import { Zap } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'capture', name: 'Captura rápida', icon: Zap,
  description: 'Anote qualquer coisa em um segundo. Enter vai para a Caixa de entrada, Ctrl+Enter vira tarefa.',
  category: 'Essenciais', size: 'sm', span: 2, multiple: false,
  collections: ['inbox'], capabilities: ['capture'],
  Component: lazy(() => import('./Widget.tsx')),
})
