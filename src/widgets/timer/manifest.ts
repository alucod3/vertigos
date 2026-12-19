import { lazy } from 'react'
import { Timer } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'timer', name: 'Timer', icon: Timer,
  description: 'Timer, Pomodoro e cronômetro. No Pomodoro, escolha a tarefa: o foco pausa a mídia e soma o tempo nela.',
  category: 'Ferramentas', size: 'md', span: 1, multiple: true,
  toggles: [{ key: 'keepMedia', label: 'Não pausar a mídia ao focar' }],
  collections: ['tasks'], capabilities: ['media'],
  Component: lazy(() => import('./Widget.tsx')),
})
