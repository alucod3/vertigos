import { lazy } from 'react'
import { Inbox } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'inbox', name: 'Caixa de entrada', icon: Inbox,
  description: 'O que você capturou, para transformar em tarefa, nota ou descartar.',
  category: 'Essenciais', size: 'md', span: 1, multiple: false,
  collections: ['inbox', 'tasks', 'notes', 'swipes'], opens: 'inbox',
  Component: lazy(() => import('./Widget.tsx')),
})
