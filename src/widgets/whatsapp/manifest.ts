import { lazy } from 'react'
import { MessageCircle } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'whatsapp', name: 'WhatsApp', icon: MessageCircle,
  description: 'O WhatsApp Web oficial dentro do VertigOS, com notificações e contador de não lidas mesmo em outro workspace.',
  weight: 'Pesado: cerca de 250 MB de memória na tela. Escondido, usa menos e quase nada de CPU; pausado, menos ainda.',
  category: 'Comunicação', size: 'xl', span: 2, multiple: false,
  capabilities: ['messenger'],
  toggles: [{ key: 'pauseHidden', label: 'Pausar quando escondido (economiza memória; sem mensagens novas enquanto pausado)' }],
  Component: lazy(() => import('./Widget.tsx')),
})
