import { lazy } from 'react'
import { CloudSun } from 'lucide-react'
import { defineWidget, type Choice } from '../sdk.ts'

export const UNIT: Choice = { key: 'unit', label: 'Unidade', default: 'c', options: [{ value: 'c', label: 'Celsius (°C)' }, { value: 'f', label: 'Fahrenheit (°F)' }] }

export default defineWidget({
  id: 'weather', name: 'Clima', icon: CloudSun,
  description: 'Temperatura agora e previsão de 4 dias da sua cidade (Open-Meteo).',
  category: 'Essenciais', size: 'md', span: 1, multiple: true,
  capabilities: ['info'],
  choices: [UNIT],
  Component: lazy(() => import('./Widget.tsx')),
})
