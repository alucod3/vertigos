import { lazy } from 'react'
import { Thermometer } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'sensors', name: 'Temperatura e uso', icon: Thermometer,
  description: 'Uso da CPU por núcleo, uso, memória e temperatura da GPU, e a temperatura que o Windows informar. Sem driver nem administrador.',
  weight: 'Leve: lê a cada 2 s só com o widget na tela; em placa NVIDIA abre o nvidia-smi a cada leitura.',
  category: 'Ferramentas', size: 'md', span: 1, multiple: false,
  capabilities: ['sensors'],
  Component: lazy(() => import('./Widget.tsx')),
})
