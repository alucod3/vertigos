import { lazy } from 'react'
import { MessagesSquare } from 'lucide-react'
import { defineWidget, FONT_SCALE } from '../sdk.ts'

export default defineWidget({
  id: 'livechat', name: 'Chat da live', icon: MessagesSquare,
  description: 'O chat de um canal da Twitch ou da Kick num widget próprio: posicione ao lado do Media Center, em outro workspace ou onde quiser. Login e envio de mensagens pelo próprio site.',
  weight: 'Médio: o chat é a página do serviço e usa memória enquanto aberto.',
  category: 'Mídia', size: 'xl', span: 1, multiple: true,
  choices: [FONT_SCALE],
  Component: lazy(() => import('./Widget.tsx')),
})
