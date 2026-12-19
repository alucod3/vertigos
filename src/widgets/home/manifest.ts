import { lazy } from 'react'
import { House } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'home', name: 'Casa inteligente', icon: House,
  description: 'Luzes, tomadas, ventiladores, persianas, cenas e scripts do seu Home Assistant: ligar, desligar e ativar sem sair da tela.',
  weight: 'Leve: confere o estado a cada 15 s com o widget na tela.',
  category: 'Automação', size: 'lg', span: 1, multiple: false,
  capabilities: ['home'],
  Component: lazy(() => import('./Widget.tsx')),
})
