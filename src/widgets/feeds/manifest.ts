import { lazy } from 'react'
import { Rss } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'feeds', name: 'Feeds', icon: Rss,
  description: 'Novidades de blogs (RSS/Atom), canais do YouTube, subreddits, lançamentos do GitHub e Hacker News numa lista só, mais recentes primeiro.',
  weight: 'Leve: baixa os feeds ao abrir e a cada 30 minutos.',
  category: 'Ferramentas', size: 'lg', span: 1, multiple: true,
  capabilities: ['feeds'],
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
