import { lazy } from 'react'
import { Play } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'media', name: 'Media Center', icon: Play,
  description: 'YouTube, Twitch, Kick, podcasts, lives e arquivos locais, com assistir depois, favoritos, histórico e player em janela independente.',
  weight: 'Médio: o player usa memória enquanto toca.',
  category: 'Mídia', size: 'fill', span: 2, multiple: false,
  toggles: [{ key: 'noAutoplay', label: 'Não iniciar sozinho ao abrir' }],
  collections: ['media'], capabilities: ['media'], opens: 'media',
  Component: lazy(() => import('./Widget.tsx')),
})
