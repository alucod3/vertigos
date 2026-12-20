import { lazy } from 'react'
import { ScrollText } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'teleprompter', name: 'Teleprompter e roteiros', icon: ScrollText,
  description: 'Escreva ou importe roteiros com tempo estimado e leia no teleprompter: rolagem no seu ritmo, letra grande, espelho, marcações e gravação junto com o OBS.',
  category: 'Criação', size: 'lg', span: 2, multiple: false,
  collections: ['notes', 'swipes'],
  capabilities: ['obs', 'prompter'],
  opens: 'own',
  Component: lazy(() => import('./Widget.tsx')),
})
