import { lazy } from 'react'
import { Cpu } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'system', name: 'Monitor do sistema', icon: Cpu,
  description: 'CPU, memória, discos e rede deste computador, atualizados a cada 2 segundos.',
  category: 'Ferramentas', size: 'md', span: 1, multiple: false,
  capabilities: ['info'],
  Component: lazy(() => import('./Widget.tsx')),
})
