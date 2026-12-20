import { Cpu, Radio, Video, Package, Briefcase, Check, CheckSquare, Eye, FileText, Home, Inbox, LayoutGrid, Layers, Palette, Pencil, Play, Plus, Search, Sparkles, Trash2, type LucideIcon } from 'lucide-react'
import { save, today } from '../lib/data.ts'
import { activeWorkspace, TEMPLATES, widget, type AppState } from '../state/model.ts'
import type { useStore } from '../state/store.tsx'
import { installed, WIDGETS } from '../widgets/index.ts'
import { errMsg } from '../widgets/sdk.ts'
import { revealWidget } from './AddWidgetDialog.tsx'
import { setStoreOpen } from './ModuleStore.tsx'
import type { Command, Page } from './CommandPalette.tsx'

export const WS_ICONS: Record<string, LucideIcon> = { home: Home, briefcase: Briefcase, sparkles: Sparkles, search: Search, play: Play, video: Video, radio: Radio, cpu: Cpu, layout: LayoutGrid }
const ICON_NAMES: Record<string, string> = { home: 'Casa', briefcase: 'Trabalho', sparkles: 'Criação', search: 'Pesquisa', play: 'Mídia', video: 'Gravação', radio: 'Live', cpu: 'Sistema', layout: 'Grade' }

type Store = ReturnType<typeof useStore>
/** Pages read the state through get(), so a page that stays open (adding several widgets) always shows the latest. */
type Ctx = { get: () => AppState; dispatch: Store['dispatch']; undoable: Store['undoable']; toast: Store['toast'] }

const quote = (t: string) => `“${t.length > 40 ? t.slice(0, 40) + '…' : t}”`

/** wsName: right after creating a workspace the state has not caught up yet, so the caller names it. */
export function widgetsPage({ get, dispatch }: Ctx, wsName = activeWorkspace(get()).name): Page {
  return {
    title: `Widgets em ${wsName}`,
    commands: () => {
      const ws = activeWorkspace(get())
      const removed = get().prefs.removed
      const fromStore = WIDGETS.filter((d) => removed.includes(d.id)).map((d): Command => ({
        id: `w-${d.id}`, group: 'Na loja (não instalados)', keywords: `${d.description} ${d.id} instalar`, icon: <d.icon size={15} />, keepOpen: true,
        label: `Instalar e adicionar ${d.name}`, hint: d.weight?.split(':')[0] ?? 'da loja',
        run: () => { dispatch({ type: 'prefs/set', patch: { removed: get().prefs.removed.filter((t) => t !== d.id) } }); const w = widget(d.id, { size: d.size, span: d.span }); dispatch({ type: 'widget/add', widget: w }); revealWidget(w.id) },
      }))
      return [...installed(removed).map((d): Command => {
        const mine = ws.widgets.filter((w) => w.type === d.id)
        const hidden = mine.find((w) => w.hidden)
        const shown = mine.find((w) => !w.hidden)
        const base = { id: `w-${d.id}`, group: d.category, keywords: `${d.description} ${d.id}`, icon: <d.icon size={15} /> }
        if (hidden && !shown) return { ...base, label: `Mostrar ${d.name}`, hint: 'oculto', keepOpen: true, run: () => dispatch({ type: 'widget/update', id: hidden.id, patch: { hidden: false } }) }
        if (shown && !d.multiple) return { ...base, label: d.name, hint: '✓ já está aqui · Enter mostra', run: () => revealWidget(shown.id) }
        return {
          ...base, label: d.name, hint: shown ? '✓ adicionado · Enter adiciona outro' : d.description.split(/[.:]/)[0].slice(0, 38), keepOpen: true,
          run: () => { const w = widget(d.id, { size: d.size, span: d.span }); dispatch({ type: 'widget/add', widget: w }); revealWidget(w.id) },
        }
      }), ...fromStore]
    },
  }
}

export function newWorkspacePage(ctx: Ctx): Page {
  return {
    title: 'Nova aba',
    commands: () => [
      { id: 'ws-blank', group: 'Nova aba', label: 'Aba vazia…', keywords: 'vazia nome blank', icon: <LayoutGrid size={15} />, page: () => blankWorkspacePage(ctx) },
      ...TEMPLATES.map((t) => {
        const Icon = WS_ICONS[t.icon] ?? LayoutGrid
        return { id: `ws-t-${t.id}`, group: 'Modelos', label: t.name, hint: t.description.split(/[.:]/)[0].slice(0, 48), keywords: `modelo template ${t.keywords}`, icon: <Icon size={15} />,
          run: () => { ctx.dispatch({ type: 'workspace/create', name: '', template: t.id }) } }
      }),
    ],
  }
}

function blankWorkspacePage(ctx: Ctx): Page {
  return {
    title: 'Aba vazia',
    prompt: {
      placeholder: 'Nome da aba (ex.: Estudos, Cliente X)',
      action: (t) => `Criar a aba ${quote(t)} e escolher widgets`,
      submit: (t) => { ctx.dispatch({ type: 'workspace/create', name: t }); return widgetsPage(ctx, t) },
    },
  }
}

function workspacePage(ctx: Ctx): Page {
  const { get, dispatch, undoable } = ctx
  return {
    title: activeWorkspace(get()).name,
    commands: () => {
      const s = get()
      const ws = activeWorkspace(s)
      const g = 'Este workspace'
      return [
        { id: 'ws-add', group: g, label: 'Adicionar widgets…', icon: <Plus size={15} />, page: () => widgetsPage(ctx) },
        {
          id: 'ws-rename', group: g, label: 'Renomear…', icon: <Pencil size={15} />, page: (): Page => ({
            title: 'Renomear', prompt: { placeholder: 'Novo nome', initial: ws.name, action: (t) => `Renomear para ${quote(t)}`, submit: (t) => { dispatch({ type: 'workspace/rename', id: ws.id, name: t }) } },
          }),
        },
        {
          id: 'ws-icon', group: g, label: 'Trocar ícone…', icon: <Palette size={15} />, page: (): Page => ({
            title: 'Ícone',
            commands: () => Object.entries(WS_ICONS).map(([k, I]) => ({
              id: `icon-${k}`, group: 'Ícone', label: ICON_NAMES[k], icon: <I size={15} />, hint: activeWorkspace(get()).icon === k ? '✓ atual' : undefined,
              run: () => dispatch({ type: 'workspace/icon', id: ws.id, icon: k }),
            })),
          }),
        },
        ...(ws.widgets.some((w) => w.hidden) ? [{
          id: 'ws-hidden', group: g, label: `Mostrar widgets ocultos (${ws.widgets.filter((w) => w.hidden).length})`, icon: <Eye size={15} />,
          run: () => ws.widgets.filter((w) => w.hidden).forEach((w) => dispatch({ type: 'widget/update', id: w.id, patch: { hidden: false } })),
        }] : []),
        {
          id: 'ws-save-layout', group: 'Layouts', label: 'Salvar como layout…', icon: <Layers size={15} />, page: (): Page => ({
            title: 'Salvar layout', prompt: { placeholder: 'Nome do layout', initial: ws.name, action: (t) => `Salvar layout ${quote(t)}`, submit: (t) => { dispatch({ type: 'layout/save', name: t }) } },
          }),
        },
        ...s.layouts.map((l) => ({
          id: `ws-lay-${l.id}`, group: 'Layouts', label: `Aplicar "${l.name}"`, icon: <Layers size={15} />, hint: `${l.widgets.length} widgets`,
          run: () => undoable({ type: 'layout/apply', id: l.id }, `"${l.name}" aplicado em ${ws.name}.`),
        })),
        // Undo is offered right away, so no extra confirmation step.
        ...(s.workspaces.length < 2 ? [] : [{
          id: 'ws-delete', group: 'Aba', label: `Remover a aba "${ws.name}"`, hint: 'dá para desfazer; tarefas e notas continuam salvas', icon: <Trash2 size={15} className="text-danger" />,
          run: () => undoable({ type: 'workspace/delete', id: ws.id }, `Aba "${ws.name}" removida.`),
        }]),
      ]
    },
  }
}

async function make(ctx: Ctx, what: 'tasks' | 'notes' | 'inbox', text: string) {
  try {
    if (what === 'tasks') await save('tasks', { title: text, due: today() })
    else if (what === 'notes') await save('notes', { title: text })
    else await save('inbox', { text })
    ctx.toast(what === 'tasks' ? `Tarefa para hoje: ${text}` : what === 'notes' ? `Nota criada: ${text}` : 'Na Caixa de entrada')
  } catch (e) { ctx.toast(`Não salvou: ${errMsg(e)}`) }
}

const promptMake = (ctx: Ctx, what: 'tasks' | 'notes' | 'inbox', title: string, placeholder: string, verb: string): Page => ({
  title, prompt: { placeholder, action: (t) => `${verb} ${quote(t)}`, submit: (t) => { make(ctx, what, t) } },
})

/** Shown first in the palette: the everyday ways to create and arrange things. */
export function quickCommands(ctx: Ctx): Command[] {
  const g = 'Ações rápidas'
  return [
    { id: 'q-widget', group: g, label: 'Adicionar widget…', keywords: 'add novo widget bento modulo', icon: <Plus size={15} />, hint: 'Ctrl+Shift+A', page: () => widgetsPage(ctx) },
    { id: 'q-mod', group: g, label: 'Loja de módulos', keywords: 'modulo plugin extensao instalar remover desinstalar loja store leve memoria', icon: <Package size={15} />, run: () => setStoreOpen(true) },
    { id: 'q-ws', group: g, label: 'Nova aba…', keywords: 'new create criar aba tab workspace modelo template', icon: <LayoutGrid size={15} />, page: () => newWorkspacePage(ctx) },
    { id: 'q-this', group: g, label: `Organizar ${activeWorkspace(ctx.get()).name}…`, keywords: 'workspace renomear rename icone layout excluir delete ocultos', icon: <Pencil size={15} />, page: () => workspacePage(ctx) },
    { id: 'q-task', group: g, label: 'Nova tarefa…', keywords: 'task todo criar', icon: <CheckSquare size={15} />, page: () => promptMake(ctx, 'tasks', 'Nova tarefa', 'O que precisa ser feito? (vai para hoje)', 'Criar tarefa para hoje:') },
    { id: 'q-note', group: g, label: 'Nova nota…', keywords: 'note criar', icon: <FileText size={15} />, page: () => promptMake(ctx, 'notes', 'Nova nota', 'Título da nota', 'Criar nota:') },
  ]
}

/** What can be made from the text typed in the search box. */
export function createFrom(ctx: Ctx, text: string): Command[] {
  const g = `Criar com ${quote(text)}`
  return [
    { id: 'c-inbox', group: g, label: 'Enviar para a Caixa de entrada', icon: <Inbox size={15} />, run: () => { make(ctx, 'inbox', text) } },
    { id: 'c-task', group: g, label: 'Criar tarefa para hoje', icon: <CheckSquare size={15} />, run: () => { make(ctx, 'tasks', text) } },
    { id: 'c-note', group: g, label: 'Criar nota', icon: <FileText size={15} />, run: () => { make(ctx, 'notes', text) } },
    { id: 'c-ws', group: g, label: 'Criar aba com esse nome', icon: <LayoutGrid size={15} />, page: () => { ctx.dispatch({ type: 'workspace/create', name: text }); return widgetsPage(ctx, text) } },
  ]
}

