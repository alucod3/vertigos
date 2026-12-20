import { lazy } from 'react'
import { Clapperboard } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'obs', name: 'Controle do OBS', icon: Clapperboard,
  description: 'Grave (com pausa), marque os takes, veja o nível dos microfones, troque de cena e vá ao vivo pelo OBS. Confere microfone e espaço antes de gravar e silencia os mensageiros durante a gravação.',
  weight: 'Leve: consulta o OBS a cada 1 s com o widget na tela; o medidor lê o OBS enquanto aparece.',
  category: 'Criação', size: 'md', span: 1, multiple: false,
  capabilities: ['obs'],
  toggles: [{ key: 'hideMeter', label: 'Esconder o medidor de áudio' }],
  Component: lazy(() => import('./Widget.tsx')),
})
