import { lazy } from 'react'
import { CloudSun } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'weather', name: 'Clima', icon: CloudSun,
  description: 'Temperatura agora e previsão de 4 dias da sua cidade (Open-Meteo).',
  category: 'Essenciais', size: 'md', span: 1, multiple: true,
  capabilities: ['info'],
  Component: lazy(() => import('./Widget.tsx')),
})
