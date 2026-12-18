import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { Mic, Music, MessageCircle, Send, CalendarDays, CloudSun, ClipboardCheck, Cpu, CheckSquare, Clock, FileText, FolderKanban, Inbox, Lightbulb, NotebookPen, Play, Rocket, Workflow, Timer, Zap, type LucideIcon } from 'lucide-react'
import type { WidgetInstance, WidgetSize, WidgetType } from '../state/model.ts'

export type WidgetProps = {
  w: WidgetInstance
  set: (patch: Record<string, unknown>) => void
}

export type WidgetDef = {
  type: WidgetType
  name: string
  description: string
  icon: LucideIcon
  category: 'Essenciais' | 'Produtividade' | 'Comunicação' | 'Criação' | 'Mídia' | 'Automação' | 'Toolbox'
  duplicable: boolean
  size: WidgetSize
  span: 1 | 2
  /** Simple on/off options shown in the widget menu. */
  toggles?: { key: string; label: string }[]
  /** Shown in the module list: what keeping this module costs while one of its widgets is open. */
  weight?: string
  Component: LazyExoticComponent<ComponentType<WidgetProps>>
}

// Each widget is its own chunk, loaded only when first shown.
/** Modules that are not widgets: functions for the whole computer. Installed and removed in the same store. */
export type FeatureDef = { type: string; name: string; description: string; icon: WidgetDef['icon']; weight?: string }
export const FEATURES: FeatureDef[] = [
  {
    type: 'dictation', name: 'Ditado (Handy)', icon: Mic,
    description: 'Ditado no computador inteiro: aperte o atalho do Handy (Ctrl+Espaço) em qualquer programa, fale, aperte de novo e o texto aparece onde está o cursor. Transcreve no seu PC, sem internet.',
    weight: 'Leve para o VertigOS: o Handy roda à parte. Precisa do Handy instalado.',
  },
]

/** The modules the user keeps installed. */
export const installed = (removed: string[]) => (removed.length ? WIDGETS.filter((d) => !removed.includes(d.type)) : WIDGETS)

export const WIDGETS: WidgetDef[] = [
  {
    type: 'capture', name: 'Captura rápida', description: 'Anote qualquer coisa em um segundo. Enter vai para a Caixa de entrada, Ctrl+Enter vira tarefa.', icon: Zap,
    category: 'Essenciais', duplicable: false, size: 'sm', span: 2,
    Component: lazy(() => import('./CaptureWidget.tsx')),
  },
  {
    type: 'inbox', name: 'Caixa de entrada', description: 'O que você capturou, para transformar em tarefa, nota ou descartar.', icon: Inbox,
    category: 'Essenciais', duplicable: false, size: 'md', span: 1,
    Component: lazy(() => import('./InboxWidget.tsx')),
  },
  {
    type: 'quickaccess', name: 'Acesso rápido', description: 'Sites, pastas, arquivos e programas a um clique, com aviso de atalho quebrado.', icon: Rocket,
    category: 'Essenciais', duplicable: false, size: 'lg', span: 1,
    Component: lazy(() => import('./QuickAccessWidget.tsx')),
  },
  {
    type: 'tasks', name: 'Tarefas', description: 'Hoje, próximas e concluídas, com prazo, prioridade, checklist e projeto.', icon: CheckSquare,
    category: 'Produtividade', duplicable: true, size: 'lg', span: 1,
    Component: lazy(() => import('./TasksWidget.tsx')),
  },
  {
    type: 'review', name: 'Revisão do dia', description: 'Agenda de hoje, caixa de entrada para triar, tarefas atrasadas para remarcar e o que vence hoje e amanhã.', icon: ClipboardCheck,
    category: 'Produtividade', duplicable: false, size: 'lg', span: 2,
    Component: lazy(() => import('./ReviewWidget.tsx')),
  },
  {
    type: 'agenda', name: 'Agenda', description: 'Seus compromissos do Google Agenda (ou Outlook/iCloud) dos próximos dias. Somente leitura.', icon: CalendarDays,
    category: 'Produtividade', duplicable: true, size: 'lg', span: 1,
    Component: lazy(() => import('./AgendaWidget.tsx')),
  },
  {
    type: 'projects', name: 'Projetos', description: 'Projetos com status, links e suas tarefas.', icon: FolderKanban,
    category: 'Produtividade', duplicable: false, size: 'lg', span: 1,
    Component: lazy(() => import('./ProjectsWidget.tsx')),
  },
  {
    type: 'notes', name: 'Notas', description: 'Notas salvas automaticamente, com fixar, filtro e versões anteriores.', icon: FileText,
    category: 'Produtividade', duplicable: false, size: 'fill', span: 1,
    Component: lazy(() => import('./NotesWidget.tsx')),
  },
  {
    type: 'music', weight: "Leve; a playlist do YouTube usa memória enquanto toca.", name: 'Música', description: 'Controle o que toca no Spotify, no navegador ou aqui; playlists do YouTube tocam dentro do VertigOS enquanto você trabalha.', icon: Music,
    category: 'Mídia', duplicable: false, size: 'md', span: 1,
    Component: lazy(() => import('./MusicWidget.tsx')),
  },
  {
    type: 'whatsapp', weight: "Pesado: cerca de 250 MB de memória enquanto existe um widget dele.", name: 'WhatsApp', description: 'O WhatsApp Web oficial dentro do VertigOS, com notificações e contador de não lidas mesmo em outro workspace.', icon: MessageCircle,
    category: 'Comunicação', duplicable: false, size: 'xl', span: 2,
    Component: lazy(() => import('./MessengerWidget.tsx')),
  },
  {
    type: 'telegram', weight: "Pesado: cerca de 250 MB de memória enquanto existe um widget dele.", name: 'Telegram', description: 'O Telegram Web oficial dentro do VertigOS, com notificações e contador de não lidas mesmo em outro workspace.', icon: Send,
    category: 'Comunicação', duplicable: false, size: 'xl', span: 2,
    Component: lazy(() => import('./MessengerWidget.tsx')),
  },
  {
    type: 'creativehub', name: 'Creative Hub', description: 'Swipe file pessoal: hooks, headlines, ângulos, VSLs, copy e referências, com busca, tags e cópia rápida. Pode ter um por categoria.', icon: Lightbulb,
    category: 'Criação', duplicable: true, size: 'fill', span: 2,
    Component: lazy(() => import('./CreativeHubWidget.tsx')),
  },
  {
    type: 'media', weight: "Médio: o player usa memória enquanto toca.", name: 'Media Center', description: 'YouTube, Twitch, podcasts, lives e arquivos locais, com assistir depois, favoritos, histórico e player em janela independente.', icon: Play,
    category: 'Mídia', duplicable: false, size: 'fill', span: 2, toggles: [{ key: 'noAutoplay', label: 'Não iniciar sozinho ao abrir' }],
    Component: lazy(() => import('./MediaWidget.tsx')),
  },
  {
    type: 'routines', name: 'Automações', description: 'Rotinas que abrem programas, pastas, arquivos, sites e scripts autorizados de uma vez, com atalho global opcional.', icon: Workflow,
    category: 'Automação', duplicable: false, size: 'lg', span: 2,
    Component: lazy(() => import('./RoutinesWidget.tsx')),
  },
  {
    type: 'clock', name: 'Relógio', description: 'Hora e data atuais.', icon: Clock, category: 'Essenciais',
    duplicable: true, size: 'sm', span: 2, toggles: [{ key: 'seconds', label: 'Mostrar segundos' }],
    Component: lazy(() => import('./ClockWidget.tsx')),
  },
  {
    type: 'weather', name: 'Clima', description: 'Temperatura agora e previsão de 4 dias da sua cidade (Open-Meteo).', icon: CloudSun,
    category: 'Essenciais', duplicable: true, size: 'md', span: 1,
    Component: lazy(() => import('./WeatherWidget.tsx')),
  },
  {
    type: 'system', name: 'Monitor do sistema', description: 'CPU, memória, discos e rede deste computador, atualizados a cada 2 segundos.', icon: Cpu,
    category: 'Toolbox', duplicable: false, size: 'md', span: 1,
    Component: lazy(() => import('./SystemWidget.tsx')),
  },
  {
    type: 'scratchpad', name: 'Bloco temporário', description: 'Texto livre salvo automaticamente, com contador de palavras.', icon: NotebookPen,
    category: 'Toolbox', duplicable: true, size: 'lg', span: 1, toggles: [{ key: 'mono', label: 'Fonte monoespaçada' }],
    Component: lazy(() => import('./ScratchpadWidget.tsx')),
  },
  {
    type: 'timer', name: 'Timer', description: 'Timer, Pomodoro e cronômetro. No Pomodoro, escolha a tarefa: o foco pausa a mídia e soma o tempo nela.', icon: Timer,
    category: 'Toolbox', duplicable: true, size: 'md', span: 1, toggles: [{ key: 'keepMedia', label: 'Não pausar a mídia ao focar' }],
    Component: lazy(() => import('./TimerWidget.tsx')),
  },
]

export const widgetDef = (type: string) => WIDGETS.find((d) => d.type === type)
