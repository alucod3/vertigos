import { lazy } from 'react'
import { Gem } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'obsidian', name: 'Cofre do Obsidian', icon: Gem,
  description: 'Busque, leia e abra as notas do seu cofre do Obsidian: notas recentes, busca no nome e no texto, leitura sem sair da tela.',
  weight: 'Leve: lê a pasta só quando você abre ou busca.',
  category: 'Produtividade', size: 'lg', span: 1, multiple: false,
  capabilities: ['vault'],
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
