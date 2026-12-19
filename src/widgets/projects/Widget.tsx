import { ArrowLeft, ExternalLink, FolderKanban, Lightbulb, Plus, Trash2, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Button, IconButton, TextInput } from '../../components/ui.tsx'
import { PROJECT_STATUSES, type Project, type ProjectStatus } from '../../lib/entities.ts'
import { DataGate, errMsg, uid, type Collection, type WidgetContext, type WidgetProps } from '../sdk.ts'
import { TaskList } from '../shared/TaskList.tsx'

const STATUS: Record<ProjectStatus, string> = { active: 'Ativo', paused: 'Pausado', done: 'Concluído' }

export default function ProjectsWidget({ ctx }: WidgetProps) {
  const projects = ctx.useCollection('projects')
  const { items, error, retry } = projects
  const { items: tasks } = ctx.useCollection('tasks')
  const { toast } = ctx
  const [openId, setOpenId] = useState<string>()
  const [status, setStatus] = useState<ProjectStatus>('active')
  const [name, setName] = useState('')

  ctx.useOpenRequest(useCallback((id: string) => setOpenId(id), []))

  const project = items?.find((p) => p.id === openId)
  if (project) return <ProjectView ctx={ctx} projects={projects} p={project} onBack={() => setOpenId(undefined)} />

  const create = async () => {
    if (!name.trim()) return
    try {
      const p = await projects.save({ name: name.trim(), status: 'active' })
      setName('')
      setOpenId(p.id)
    } catch (e) { toast(`Projeto não salvo: ${errMsg(e)}`) }
  }

  const list = (items ?? []).filter((p) => (p.status ?? 'active') === status).sort((a, b) => b.updatedAt - a.updatedAt)
  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label="Status dos projetos" className="flex gap-1 border-b border-line px-2 py-1.5">
        {PROJECT_STATUSES.map((s) => (
          <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
            className={`rounded-md px-2 py-1 text-xs ${status === s ? 'bg-s3 text-fg' : 'text-muted hover:text-fg'}`}>{STATUS[s]}</button>
        ))}
      </div>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <Plus size={14} className="shrink-0 text-faint" />
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') create() }}
          placeholder="Novo projeto… Enter cria" aria-label="Nome do novo projeto"
          className="min-w-0 flex-1 bg-transparent text-[0.93rem] placeholder:text-faint focus:outline-none" />
      </div>
      <DataGate items={items} error={error} retry={retry}>
        {list.length === 0 ? (
          <p className="p-4 text-center text-sm text-faint">Nenhum projeto {STATUS[status].toLowerCase()}.</p>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto py-1">
            {list.map((p) => {
              const mine = (tasks ?? []).filter((t) => t.projectId === p.id)
              const done = mine.filter((t) => t.done).length
              return (
                <li key={p.id}>
                  <button onClick={() => setOpenId(p.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-s2">
                    <FolderKanban size={15} className="shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.93rem]">{p.name}</span>
                      {p.description && <span className="block truncate text-xs text-faint">{p.description}</span>}
                    </span>
                    {mine.length > 0 && (
                      <span className="flex shrink-0 items-center gap-2 text-xs text-faint" title={`${done} de ${mine.length} tarefas concluídas`}>
                        <span className="h-1 w-12 overflow-hidden rounded-full bg-s3"><span className="block h-full bg-accent" style={{ width: `${(done / mine.length) * 100}%` }} /></span>
                        {done}/{mine.length}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </DataGate>
    </div>
  )
}

function ProjectView({ ctx, projects, p, onBack }: { ctx: WidgetContext<never>; projects: Collection<Project>; p: Project; onBack: () => void }) {
  const { toast } = ctx
  const [link, setLink] = useState({ label: '', url: '' })
  const links = p.links ?? []
  const update = (changes: Partial<Project>) => projects.patch(p, changes).catch((e) => toast(`Alteração não salva: ${errMsg(e)}`))

  const addLink = () => {
    const url = link.url.trim()
    if (!/^https?:\/\/\S+$/i.test(url)) { toast('O link precisa começar com http:// ou https://'); return }
    update({ links: [...links, { id: uid(), label: link.label.trim() || url.replace(/^https?:\/\//, ''), url }] })
    setLink({ label: '', url: '' })
  }

  const del = async () => {
    try {
      await projects.remove(p.id)
      onBack()
      toast(`Projeto excluído: ${p.name}. As tarefas continuam na lista.`, () => { projects.restore(p.id) })
    } catch (e) { toast(`Não foi possível excluir: ${errMsg(e)}`) }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-2 py-1.5">
        <IconButton size="sm" label="Voltar para projetos" onClick={onBack}><ArrowLeft size={15} /></IconButton>
        <input key={`n-${p.updatedAt}`} defaultValue={p.name} aria-label="Nome do projeto"
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) update({ name: v }) }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className="min-w-0 flex-1 bg-transparent font-medium focus:outline-none" />
        <select value={p.status ?? 'active'} onChange={(e) => update({ status: e.target.value as ProjectStatus })} aria-label="Status do projeto"
          className="h-7 rounded-md border border-line bg-s1 px-1.5 text-xs focus:border-accent focus:outline-none">
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
        </select>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <textarea key={`d-${p.updatedAt}`} defaultValue={p.description ?? ''} placeholder="Descrição, objetivo, briefing…" aria-label="Descrição do projeto" rows={2}
          onBlur={(e) => { if (e.target.value !== (p.description ?? '')) update({ description: e.target.value || undefined }) }}
          className="w-full resize-y border-b border-line bg-transparent px-3 py-2 text-sm placeholder:text-faint focus:outline-none" />
        <div className="border-b border-line px-3 py-2">
          <p className="mb-1 text-xs font-medium text-muted">Links</p>
          {links.map((l) => (
            <div key={l.id} className="group flex items-center gap-1 text-sm">
              <button onClick={() => ctx.openUrl(l.url).catch((e) => toast(errMsg(e)))} className="flex min-w-0 flex-1 items-center gap-1.5 truncate py-0.5 text-left text-accent hover:underline" title={l.url}>
                <ExternalLink size={12} className="shrink-0" />{l.label}
              </button>
              <IconButton size="sm" label={`Remover link ${l.label}`} onClick={() => update({ links: links.filter((x) => x.id !== l.id) })}
                className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"><X size={12} /></IconButton>
            </div>
          ))}
          <div className="mt-1 flex gap-1">
            <TextInput value={link.label} onChange={(e) => setLink({ ...link, label: e.target.value })} placeholder="Nome" aria-label="Nome do link" className="h-7 w-24! shrink-0 text-xs" />
            <TextInput value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') addLink() }}
              placeholder="https://…" aria-label="Endereço do link" className="h-7 min-w-0 flex-1 text-xs" />
            <Button className="h-7 px-2 text-xs" onClick={addLink} disabled={!link.url.trim()}>Adicionar</Button>
          </div>
        </div>
        <ProjectSwipes ctx={ctx} projectId={p.id} />
        <p className="px-3 pt-2 text-xs font-medium text-muted">Tarefas</p>
        <TaskList ctx={ctx} filter="all" projectId={p.id} />
        <TaskList ctx={ctx} filter="done" projectId={p.id} hideEmpty />
        <div className="flex justify-end p-2">
          <Button variant="ghost" className="h-7 px-2 text-xs text-danger" onClick={del}><Trash2 size={13} /> Excluir projeto</Button>
        </div>
      </div>
    </div>
  )
}

/** Creative Hub items linked to this project (set in the item's "Projeto" field). */
function ProjectSwipes({ ctx, projectId }: { ctx: WidgetContext<never>; projectId: string }) {
  const { items } = ctx.useCollection('swipes')
  const mine = (items ?? []).filter((s) => s.projectId === projectId)
  if (!mine.length) return null
  return (
    <div className="border-b border-line px-3 py-2">
      <p className="mb-1 text-xs font-medium text-muted">Referências criativas</p>
      {mine.map((s) => (
        <button key={s.id} onClick={() => ctx.openRecord('swipes', s.id)}
          className="flex w-full items-center gap-1.5 truncate py-0.5 text-left text-sm hover:text-accent">
          <Lightbulb size={12} className="shrink-0 text-faint" />
          <span className="truncate">{s.title?.trim() || s.content?.split('\n')[0] || 'Sem título'}</span>
        </button>
      ))}
    </div>
  )
}
