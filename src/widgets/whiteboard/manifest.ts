import { lazy } from 'react'
import { PenTool } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'whiteboard', name: 'Quadro branco', icon: PenTool,
  description: 'Quadro para rascunhos, roteiros e diagramas à mão livre (Excalidraw). Cada quadro é salvo neste PC; pode ter vários.',
  weight: 'Médio: o editor (cerca de 2 MB) só carrega quando um quadro está na tela.',
  category: 'Criação', size: 'xl', span: 2, multiple: true,
  Component: lazy(() => import('./Widget.tsx')),
})
