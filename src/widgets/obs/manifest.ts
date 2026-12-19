import { lazy } from 'react'
import { Clapperboard } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'obs', name: 'Controle do OBS', icon: Clapperboard,
  description: 'Troque de cena, inicie e pare a gravação e a live do OBS e veja há quanto tempo estão rodando, sem sair da tela.',
  weight: 'Leve: consulta o OBS a cada 2 s com o widget na tela.',
  category: 'Criação', size: 'md', span: 1, multiple: false,
  capabilities: ['obs'],
  Component: lazy(() => import('./Widget.tsx')),
})
