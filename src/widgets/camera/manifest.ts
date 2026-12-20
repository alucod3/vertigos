import { lazy } from 'react'
import { Camera } from 'lucide-react'
import { defineWidget, type Choice } from '../sdk.ts'

export const GUIDE: Choice = {
  key: 'guide', label: 'Guia na imagem', default: 'thirds',
  options: [{ value: 'thirds', label: 'Terços' }, { value: 'safe', label: 'Área segura' }, { value: 'none', label: 'Nenhum' }],
}

export default defineWidget({
  id: 'camera', name: 'Câmera (enquadramento)', icon: Camera,
  description: 'Mostra a imagem do OBS para conferir o enquadramento antes de gravar, com guia de terços ou área segura. Some sozinha ao começar a gravação, para o olhar ficar na lente.',
  weight: 'Médio enquanto mostra a imagem (câmera virtual do OBS a 30 quadros/s ou fotos da cena a 4/s); nada durante a gravação.',
  category: 'Criação', size: 'md', span: 1, multiple: false,
  capabilities: ['obs'],
  choices: [GUIDE],
  Component: lazy(() => import('./Widget.tsx')),
})
