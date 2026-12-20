import { lazy } from 'react'
import { CalendarDays } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'agenda', name: 'Agenda', icon: CalendarDays,
  description: 'Seus compromissos do Google Agenda (ou Outlook/iCloud) dos próximos dias. Somente leitura.',
  category: 'Produtividade', size: 'lg', span: 1, multiple: true,
  capabilities: ['calendar'],
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
