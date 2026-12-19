import { lazy } from 'react'
import { Music } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'music', name: 'Música', icon: Music,
  description: 'Controle o que toca no Spotify, no navegador ou aqui; playlists do YouTube tocam dentro do VertigOS enquanto você trabalha.',
  weight: 'Leve; a playlist do YouTube usa memória enquanto toca.',
  category: 'Mídia', size: 'md', span: 1, multiple: false,
  capabilities: ['music'],
  Component: lazy(() => import('./Widget.tsx')),
})
