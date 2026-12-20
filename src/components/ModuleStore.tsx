import { ArrowLeft, Check, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { fold, type Entity } from '../lib/entities.ts'
import { activeWorkspace, ROWS } from '../state/model.ts'
import { useStore } from '../state/store.tsx'
import { CATEGORIES, FEATURES, WIDGETS } from '../widgets/index.ts'
import type { Capability, WidgetManifest } from '../widgets/sdk.ts'
import { addWidgetOfType, useShowWidget } from './AddWidgetDialog.tsx'
import { Button, IconButton, Modal, TextInput } from './ui.tsx'

// The module store: every widget type is a module you install or remove. Removed modules are not loaded and start
// nothing; their widgets and data are kept and come back on reinstall. Opened from the top bar or Ctrl+K.
let open = false
const subs = new Set<() => void>()
export const setStoreOpen = (v: boolean) => { open = v; subs.forEach((f) => f()) }
const useOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => open)

// Plain words for what a module reaches. Typed by key: a new capability or collection fails tsc until it has a sentence.
const CAPS: Record<Capability, string> = {
  info: 'Busca clima e câmbio na internet e lê o uso de CPU, memória, discos e rede deste PC.',
  calendar: 'Lê os eventos das agendas que você conectou por link (Google, Outlook, iCloud).',
  shortcuts: 'Abre sites, pastas, arquivos e programas do Acesso rápido e permite escolher arquivos no seu PC.',
  media: 'Toca vídeos e lives no player próprio, abre arquivos de mídia do PC e pode pausar o que estiver tocando.',
  music: 'Vê e controla o que toca no Windows (Spotify, navegador) e abre o Spotify.',
  messenger: 'Abre o site oficial do serviço numa janela integrada, com login e notificações. Essa janela não acessa o VertigOS.',
  routines: 'Abre programas, pastas, sites e scripts que você autorizou, e registra atalhos globais.',
  capture: 'Mostra a janela de Captura rápida e lê o atalho dela.',
  noteHistory: 'Lê as versões anteriores das suas notas.',
  feeds: 'Baixa os feeds (RSS/Atom) dos endereços que você adicionar.',
  sites: 'Acessa os sites que você adicionar para ver se estão no ar e o tempo de resposta.',
  home: 'Conecta ao seu Home Assistant com um token guardado só no app; liga, desliga e ativa cenas.',
  obs: 'Conecta ao OBS deste PC (ou da rede) pelo servidor WebSocket dele: troca cena, grava, transmite, mostra a cena e o nível dos microfones; silencia os mensageiros durante a gravação.',
  prompter: 'Abre o teleprompter numa janela própria do app, que pode ir para outro monitor.',
  vault: 'Lê as notas .md da pasta do cofre que você escolher (só leitura) e as abre no Obsidian.',
  sensors: 'Lê o uso da CPU e da GPU e as temperaturas que o Windows e o driver da placa informam.',
}
const COLLECTIONS: Record<Entity, string> = {
  inbox: 'Caixa de entrada', notes: 'Notas', tasks: 'Tarefas', projects: 'Projetos', shortcuts: 'Atalhos do Acesso rápido',
  swipes: 'Swipe file', routines: 'Rotinas', media: 'Biblioteca de mídia',
}
const HEIGHT = { sm: 'Baixo', md: 'Médio', lg: 'Alto', xl: 'Muito alto', fill: 'Tela cheia' } as const
const SYSTEM = 'Funções do sistema'

type Mod = { id: string; name: string; description: string; icon: WidgetManifest['icon']; category: string; weight?: string; feature?: true; m?: WidgetManifest }
const MODS: Mod[] = [
  ...WIDGETS.map((m) => ({ id: m.id, name: m.name, description: m.description, icon: m.icon, category: m.category as string, weight: m.weight, m: m as WidgetManifest })),
  ...FEATURES.map((f) => ({ ...f, category: SYSTEM, feature: true as const })),
]
type Tab = 'discover' | 'categories' | 'installed'
const TABS: [Tab, string][] = [['discover', 'Descobrir'], ['categories', 'Categorias'], ['installed', 'Instalados']]
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function ModuleStore() {
  const isOpen = useOpen()
  const { state, dispatch, undoable } = useStore()
  const showWidget = useShowWidget()
  const [tab, setTab] = useState<Tab>('discover')
  const [cat, setCat] = useState<string>()
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<string>()
  const panel = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const scroll = useRef(0)
  const removed = state.prefs.removed
  const ws = activeWorkspace(state)
  const isOff = (id: string) => removed.includes(id)
  const uses = (id: string) => {
    const where = state.workspaces.filter((w) => w.widgets.some((x) => x.type === id))
    return { n: where.reduce((n, w) => n + w.widgets.filter((x) => x.type === id).length, 0), spaces: where.length }
  }
  const here = (d: Mod) => !!d.feature || ws.widgets.some((w) => w.type === d.id && !w.hidden)
  const close = () => { setStoreOpen(false); setDetail(undefined); setQ(''); setTab('discover'); setCat(undefined) }

  const install = (id: string, add: boolean) => {
    dispatch({ type: 'prefs/set', patch: { removed: removed.filter((t) => t !== id) } })
    if (add) { addWidgetOfType(dispatch, id); close() }
  }
  const uninstall = (d: Mod) => {
    const n = uses(d.id).n
    undoable({ type: 'prefs/set', patch: { removed: [...removed, d.id] } }, n ? `${d.name} removido; ${plural(n, 'widget guardado', 'widgets guardados')} até reinstalar.` : `${d.name} removido.`)
  }
  const add = (d: Mod) => {
    // One-per-workspace modules that already exist elsewhere are shown there instead of copied.
    if (d.m && !d.m.multiple && uses(d.id).n) showWidget(d.id)
    else addWidgetOfType(dispatch, d.id)
    close()
  }

  const openDetail = (id: string) => { scroll.current = panel.current?.scrollTop ?? 0; setDetail(id) }
  const back = () => {
    const id = detail
    setDetail(undefined)
    requestAnimationFrame(() => {
      if (panel.current) panel.current.scrollTop = scroll.current
      document.querySelector<HTMLElement>(`[data-mod="${id}"]`)?.focus()
    })
  }
  const goTab = (t: Tab) => { setTab(t); setDetail(undefined); setQ(''); requestAnimationFrame(() => document.getElementById(`store-tab-${t}`)?.focus()) }
  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.findIndex(([t]) => t === tab)
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key]
    if (n === undefined) return
    e.preventDefault()
    goTab(TABS[(n + TABS.length) % TABS.length][0])
  }
  // Esc steps back (detail, then search) before it closes the store.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && (detail || q)) {
      e.preventDefault(); e.stopPropagation()
      if (detail) back()
      else { setQ(''); search.current?.focus() }
    } else if (e.altKey && e.key === 'ArrowLeft' && detail) { e.preventDefault(); back() }
  }
  useEffect(() => { if (detail) document.getElementById('store-detail-title')?.focus() }, [detail])

  const words = fold(q).split(/\s+/).filter(Boolean)
  const matches = (d: Mod) => words.every((w) => fold(`${d.name} ${d.description} ${d.category} ${(d.m?.collections ?? []).map((c) => COLLECTIONS[c]).join(' ')}`).includes(w))
  const installedCount = MODS.filter((d) => !isOff(d.id)).length

  const card = (d: Mod) => {
    const off = isOff(d.id)
    const kept = off ? uses(d.id).n : 0
    const u = uses(d.id)
    return (
      <li key={d.id} className="relative flex items-center gap-3 rounded-xl border border-line bg-s2 p-3 transition-colors hover:border-line-strong">
        <div className={`grid size-10 shrink-0 place-items-center rounded-lg ${off ? 'bg-s3 text-muted' : 'bg-accent/15 text-accent'}`}><d.icon size={19} /></div>
        <div className="min-w-0 flex-1">
          <button data-mod={d.id} onClick={() => openDetail(d.id)} className="text-left font-medium after:absolute after:inset-0 after:rounded-xl">{d.name}</button>
          <p className="text-xs">
            {d.feature ? <span className="text-muted">Função</span> : off ? (kept ? <span className="text-warn">{plural(kept, 'guardado', 'guardados')}</span> : <span className="text-faint">Disponível</span>) : <span className="inline-flex items-center gap-0.5 text-ok"><Check size={11} /> instalado</span>}
            {tab === 'installed' && !off && !d.feature && !q && <span className="text-faint"> · {u.n ? `${plural(u.n, 'widget', 'widgets')} em ${plural(u.spaces, 'workspace', 'workspaces')}` : 'sem widget na tela'}</span>}
          </p>
          <p className="line-clamp-2 text-sm text-muted">{d.description}</p>
        </div>
        <div className="relative z-10 shrink-0">
          {off ? <Button onClick={() => install(d.id, false)}><Plus size={14} /> {kept ? 'Reinstalar' : 'Instalar'}</Button> : !here(d) && <Button onClick={() => add(d)}><Plus size={14} /> Adicionar</Button>}
        </div>
      </li>
    )
  }
  const section = (title: string, note: string, list: Mod[]) => list.length > 0 && (
    <section key={title} className="mb-6 last:mb-0" aria-label={title}>
      <h3 className="text-xs font-medium uppercase tracking-wide text-faint">{title}</h3>
      <p className="mb-2 text-sm text-muted">{note}</p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-2">{list.map(card)}</ul>
    </section>
  )

  let body: ReactNode
  const d = MODS.find((x) => x.id === detail)
  if (d) body = <Detail d={d} off={isOff(d.id)} u={uses(d.id)} wsName={ws.name} here={here(d)} onBack={back} onInstall={(a) => install(d.id, a)} onAdd={() => add(d)} onRemove={() => uninstall(d)} />
  else if (words.length) {
    const list = MODS.filter(matches)
    body = list.length ? section('Resultados', plural(list.length, 'módulo encontrado', 'módulos encontrados'), list) : (
      <div className="py-10 text-center">
        <p className="text-sm text-muted">Nada encontrado para "{q}".</p>
        <Button className="mt-3" onClick={() => { setQ(''); search.current?.focus() }}>Limpar busca</Button>
      </div>
    )
  } else if (tab === 'discover') {
    body = <>
      {section('Comece por aqui', 'Os módulos essenciais do dia a dia.', MODS.filter((x) => x.category === 'Essenciais'))}
      {section('Disponíveis para instalar', 'Módulos que não estão instalados. Removido, um módulo não carrega nem roda nada.', MODS.filter((x) => isOff(x.id) && !x.feature))}
      {section('Funções do computador', 'Recursos que funcionam fora dos widgets.', MODS.filter((x) => x.feature))}
    </>
  } else if (tab === 'categories') {
    const cats = [...CATEGORIES, SYSTEM].filter((c) => MODS.some((x) => x.category === c))
    body = <>
      <div role="group" aria-label="Categoria" className="mb-4 flex flex-wrap gap-1.5 text-sm">
        {[undefined, ...cats].map((c) => (
          <button key={c ?? 'all'} aria-pressed={cat === c} onClick={() => setCat(c)} className={`rounded-full border px-3 py-1 ${cat === c ? 'border-accent/50 bg-accent/15 text-fg' : 'border-line text-muted hover:text-fg'}`}>
            {c ?? 'Todas'} {c && <span className="text-faint">{MODS.filter((x) => x.category === c).length}</span>}
          </button>
        ))}
      </div>
      {cats.filter((c) => !cat || c === cat).map((c) => section(c, plural(MODS.filter((x) => x.category === c).length, 'módulo', 'módulos'), MODS.filter((x) => x.category === c)))}
    </>
  } else {
    const kept = MODS.filter((x) => isOff(x.id) && uses(x.id).n > 0)
    body = installedCount === 0 && !kept.length ? (
      <div className="py-10 text-center">
        <p className="text-sm text-muted">Nenhum módulo instalado.</p>
        <Button className="mt-3" onClick={() => goTab('discover')}>Ver em Descobrir</Button>
      </div>
    ) : <>
      {section('Instalados', plural(installedCount, 'módulo instalado', 'módulos instalados'), MODS.filter((x) => !isOff(x.id)))}
      {section('Removidos com widgets guardados', 'Os widgets voltam ao reinstalar.', kept)}
    </>
  }

  return (
    <Modal open={isOpen} onClose={close} label="Loja de módulos" className="mx-auto my-[3vh] h-[94vh] w-[min(60rem,calc(100vw-1rem))]">
      <div onKeyDown={onKey} className="anim-in flex h-full flex-col rounded-xl border border-line-strong bg-s1 shadow-2xl shadow-black/50">
        <div className="space-y-2 px-4 pt-3 pb-2">
          <div className="flex items-center gap-3">
            <h2 className="min-w-0 flex-1 font-semibold">Loja de módulos</h2>
            <IconButton label="Fechar (Esc)" onClick={close}><X size={16} /></IconButton>
          </div>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <TextInput
              ref={search} data-autofocus value={q} placeholder="Buscar módulos" aria-label="Buscar módulos" className="w-full pl-8"
              onChange={(e) => { setQ(e.target.value); setDetail(undefined) }}
              onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); panel.current?.querySelector<HTMLElement>('[data-mod]')?.focus() } }}
            />
          </div>
        </div>
        <div role="tablist" aria-label="Seções da loja" onKeyDown={onTabKey} className="flex gap-1 border-b border-line px-3">
          {TABS.map(([t, label]) => (
            <button
              key={t} id={`store-tab-${t}`} role="tab" aria-selected={tab === t} aria-controls="store-panel" tabIndex={tab === t ? 0 : -1} onClick={() => goTab(t)}
              className={`-mb-px border-b-2 px-2.5 py-2 text-sm ${tab === t ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
            >
              {label}{t === 'installed' && <span className="text-faint"> {installedCount}</span>}
            </button>
          ))}
        </div>
        <div ref={panel} id="store-panel" role="tabpanel" aria-labelledby={`store-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto p-4">{body}</div>
      </div>
    </Modal>
  )
}

function Detail({ d, off, u, wsName, here, onBack, onInstall, onAdd, onRemove }: {
  d: Mod; off: boolean; u: { n: number; spaces: number }; wsName: string; here: boolean
  onBack: () => void; onInstall: (add: boolean) => void; onAdd: () => void; onRemove: () => void
}) {
  const m = d.m
  const caps = m?.capabilities ?? []
  const cols = m?.collections ?? []
  const kept = off ? u.n : 0
  const row = (k: string, v: ReactNode) => <div className="grid grid-cols-[8rem_1fr] gap-3 py-1.5 text-sm"><dt className="text-faint">{k}</dt><dd>{v}</dd></div>
  const block = (title: string, children: ReactNode) => <section><h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-faint">{title}</h4>{children}</section>
  return (
    <div>
      <Button variant="ghost" onClick={onBack}><ArrowLeft size={15} /> Voltar</Button>
      <div className="mt-3 flex items-start gap-4">
        <div className={`grid size-16 shrink-0 place-items-center rounded-2xl ${off ? 'bg-s3 text-muted' : 'bg-accent/15 text-accent'}`}><d.icon size={30} /></div>
        <div className="min-w-0">
          <h3 id="store-detail-title" tabIndex={-1} className="text-xl font-semibold">{d.name}</h3>
          <p className="text-sm text-muted">{d.category} · {off ? 'Não instalado' : 'Instalado'}</p>
        </div>
      </div>
      {kept > 0 && <p className="mt-4 rounded-lg bg-warn-bg p-3 text-sm text-warn">Removido. {plural(kept, 'widget deste módulo está guardado e volta', 'widgets deste módulo estão guardados e voltam')} quando você reinstalar.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {off ? (
          d.feature ? <Button variant="primary" onClick={() => onInstall(false)}><Plus size={14} /> Instalar</Button>
            : kept ? <Button variant="primary" onClick={() => onInstall(false)}><Plus size={14} /> Reinstalar</Button>
              : <><Button variant="primary" onClick={() => onInstall(true)}><Plus size={14} /> Instalar e adicionar</Button><Button onClick={() => onInstall(false)}>Só instalar</Button></>
        ) : <>
          {!here && (m && !m.multiple && u.n ? <Button variant="primary" onClick={onAdd}>Ir para o widget</Button> : <Button variant="primary" onClick={onAdd}><Plus size={14} /> Adicionar em {wsName}</Button>)}
          {here && m?.multiple && <Button onClick={onAdd}><Plus size={14} /> Adicionar outro em {wsName}</Button>}
          <Button variant="ghost" className="ml-auto" aria-label={`Remover o módulo ${d.name}`} onClick={onRemove}>Remover</Button>
        </>}
      </div>
      <div className="mt-6 max-w-[40rem] space-y-6">
        {block('Sobre', <p className="text-sm">{d.description}</p>)}
        {m && block('O que acessa', caps.length || cols.length ? (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {caps.map((c) => <li key={c}>{CAPS[c]}</li>)}
            {cols.length > 0 && <li>Dados que lê e pode alterar: {cols.map((c) => COLLECTIONS[c]).join(', ')}.</li>}
          </ul>
        ) : <p className="text-sm text-muted">Não usa recursos do computador nem dados de outros módulos.</p>)}
        {m && block('Na tela', <dl>
          {row('Tamanho inicial', `${m.span === 2 ? 'Largura inteira' : 'Meia largura'} · ${HEIGHT[m.size]} (${ROWS[m.size]} linhas da grade)`)}
          {row('Cópias', m.multiple ? 'Pode ter vários, cada um com suas configurações.' : 'Um por vez.')}
          {m.toggles?.length ? row('Opções', m.toggles.map((t) => t.label).join(' · ')) : null}
          {m.opens && row('Busca', 'Resultados dele na busca (Ctrl+K) abrem este módulo.')}
        </dl>)}
        {block('Custo', <p className="text-sm">{d.weight ?? <span className="text-muted">Não informado.</span>}</p>)}
        {!d.feature && block('Uso', <p className="text-sm">{u.n ? `${plural(u.n, 'widget', 'widgets')} em ${plural(u.spaces, 'workspace', 'workspaces')}` : 'Nenhum widget na tela.'}</p>)}
      </div>
    </div>
  )
}
