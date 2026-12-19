import { lazy } from 'react'
import { Activity } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'sites', name: 'Monitor de sites', icon: Activity,
  description: 'Mostra se seus sites e serviços estão no ar e o tempo de resposta, conferindo a cada 5 minutos, e avisa quando um cai ou volta.',
  weight: 'Leve: uma requisição por site a cada 5 minutos.',
  category: 'Ferramentas', size: 'md', span: 1, multiple: false,
  capabilities: ['sites'],
  Component: lazy(() => import('./Widget.tsx')),
})
