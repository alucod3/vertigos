import { lazy } from 'react'
import { Clock } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export const STYLE = {
  key: 'style', label: 'Estilo', default: 'digital',
  options: [{ value: 'digital', label: 'Digital' }, { value: 'analog', label: 'Analógico' }, { value: 'date', label: 'Data em destaque' }],
}
export const ALIGN = {
  key: 'align', label: 'Alinhamento', default: 'left',
  options: [{ value: 'left', label: 'À esquerda' }, { value: 'center', label: 'Centralizado' }],
}

export default defineWidget({
  id: 'clock', name: 'Relógio', description: 'Hora e data atuais: digital, analógico ou com a data em destaque.', icon: Clock,
  category: 'Essenciais', size: 'sm', span: 2, multiple: true,
  choices: [STYLE, ALIGN],
  toggles: [{ key: 'seconds', label: 'Mostrar segundos' }],
  Component: lazy(() => import('./Widget.tsx')),
})
