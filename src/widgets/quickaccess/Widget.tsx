import { AlertTriangle, AppWindow, File, Folder, Globe, MoreHorizontal, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, Menu, Modal, TextInput } from '../../components/ui.tsx'
import { SHORTCUT_KINDS, type Shortcut, type ShortcutKind } from '../../lib/entities.ts'
import { DataGate, errMsg, type Collection, type WidgetContext, type WidgetProps } from '../sdk.ts'

const KIND: Record<ShortcutKind, { label: string; Icon: typeof Globe }> = {
  url: { label: 'Site', Icon: Globe },
  folder: { label: 'Pasta', Icon: Folder },
  file: { label: 'Arquivo', Icon: File },
  app: { label: 'Programa', Icon: AppWindow },
}

export default function QuickAccessWidget({ ctx }: WidgetProps<'shortcuts'>) {
  const shortcuts = ctx.useCollection('shortcuts')
  const { items, error, retry } = shortcuts
  const { toast, isDesktop, native: { shortcuts: api } } = ctx
  const [editing, setEditing] = useState<Shortcut | 'new'>()
  const [broken, setBroken] = useState<Record<string, string | null>>({})
  const [icons, setIcons] = useState<Record<string, string | null>>({})

  // Re-check targets whenever the list changes and when the window regains focus (files move while we are not looking).
  useEffect(() => {
    if (!isDesktop || !items) return
    const check = () => api.check().then(setBroken).catch(() => {})
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [items, isDesktop, api])

  useEffect(() => {
    if (!isDesktop) return
    for (const s of items ?? []) {
      if (s.kind !== 'url' && !(s.id in icons)) api.icon(s.id).then((i) => setIcons((m) => ({ ...m, [s.id]: i })), () => {})
    }
  }, [items, icons, isDesktop, api])

  const open = useCallback(async (s: Shortcut) => {
    const r = await api.open(s.id).catch((e) => ({ ok: false, error: errMsg(e) }))
    if (!r.ok) toast(`Não abriu "${s.name}": ${r.error}`)
  }, [toast, api])

  ctx.useOpenRequest(useCallback((id: string) => {
    const s = items?.find((x) => x.id === id)
    if (s) open(s)
  }, [items, open]))

  const del = async (s: Shortcut) => {
    try {
      await shortcuts.remove(s.id)
      toast(`Atalho removido: ${s.name}`, () => { shortcuts.restore(s.id) })
    } catch (e) { toast(errMsg(e)) }
  }

  const sorted = [...(items ?? [])].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || (a.group ?? '').localeCompare(b.group ?? '') || (b.uses ?? 0) - (a.uses ?? 0) || a.name.localeCompare(b.name))
  const groups = [...new Set(sorted.map((s) => (s.favorite ? '★ Favoritos' : s.group?.trim() || 'Geral')))]

  return (
    <div className="flex h-full flex-col">
      <DataGate items={items} error={error} retry={retry}>
        {sorted.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-start gap-2 p-4 pt-10 text-center text-sm text-faint">
            <p>Seus sites, pastas, arquivos e programas a um clique.</p>
            <Button onClick={() => setEditing('new')}><Plus size={14} /> Adicionar atalho</Button>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {groups.map((g) => (
              <section key={g} className="mb-2">
                <p className="px-1 pb-1 text-[0.7rem] font-medium uppercase tracking-wide text-faint">{g}</p>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1">
                  {sorted.filter((s) => (s.favorite ? '★ Favoritos' : s.group?.trim() || 'Geral') === g).map((s) => {
                    const problem = broken[s.id]
                    const { Icon } = KIND[s.kind]
                    return (
                      <li key={s.id} className="group relative flex items-center rounded-md hover:bg-s2">
                        <button onClick={() => (problem ? setEditing(s) : open(s))} title={problem ?? s.target}
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm">
                          {icons[s.id] ? <img src={icons[s.id]!} alt="" className="size-4 shrink-0" /> : <Icon size={15} className="shrink-0 text-muted" />}
                          <span className={`truncate ${problem ? 'text-faint line-through' : ''}`}>{s.name}</span>
                          {problem && <AlertTriangle size={13} className="shrink-0 text-danger" aria-label={`Atalho quebrado: ${problem}`} />}
                        </button>
                        <span className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                          <Menu label={`Opções de ${s.name}`} trigger={<MoreHorizontal size={14} />} items={[
                            { label: 'Abrir', onSelect: () => open(s) },
                            { label: s.favorite ? 'Tirar dos favoritos' : 'Favoritar', onSelect: () => shortcuts.patch(s, { favorite: !s.favorite }).catch((e) => toast(errMsg(e))) },
                            { label: problem ? 'Corrigir…' : 'Editar…', onSelect: () => setEditing(s) },
                            { label: 'Copiar caminho', onSelect: () => ctx.copyText(s.target).then(() => toast('Copiado'), () => toast('Não foi possível copiar.')) },
                            'separator',
                            { label: 'Remover', danger: true, onSelect: () => del(s) },
                          ]} />
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </DataGate>
      {sorted.length > 0 && (
        <div className="border-t border-line px-2 py-1">
          <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditing('new')}><Plus size={13} /> Adicionar atalho</Button>
        </div>
      )}
      <ShortcutDialog ctx={ctx} shortcuts={shortcuts} value={editing} problem={editing && editing !== 'new' ? broken[editing.id] ?? null : null} groups={[...new Set((items ?? []).map((s) => s.group).filter(Boolean) as string[])]}
        onClose={() => setEditing(undefined)} />
    </div>
  )
}

function ShortcutDialog({ ctx, shortcuts, value, problem, groups, onClose }: { ctx: WidgetContext<'shortcuts'>; shortcuts: Collection<Shortcut>; value: Shortcut | 'new' | undefined; problem: string | null; groups: string[]; onClose: () => void }) {
  const { toast, isDesktop } = ctx
  const blank = { name: '', kind: 'url' as ShortcutKind, target: '', group: '' }
  const [f, setF] = useState(blank)
  const [err, setErr] = useState('')

  useEffect(() => {
    setErr('')
    setF(value && value !== 'new' ? { name: value.name, kind: value.kind, target: value.target, group: value.group ?? '' } : blank)
  }, [value])

  const pick = async () => {
    const p = await ctx.native.shortcuts.pick(f.kind === 'url' ? 'file' : f.kind)
    if (p) setF((x) => ({ ...x, target: p, name: x.name || p.split(/[\\/]/).filter(Boolean).pop()!.replace(/\.(exe|lnk|url)$/i, '') }))
  }

  const submit = async () => {
    let target = f.target.trim().replace(/^"(.*)"$/, '$1')
    if (f.kind === 'url' && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(target)) target = `https://${target}`
    if (f.kind === 'url' && !/^https?:\/\/\S+$/i.test(target)) return setErr('O endereço precisa começar com http:// ou https://.')
    if (f.kind !== 'url' && !/^([a-zA-Z]:[\\/]|\\\\)/.test(target)) return setErr('Use o caminho completo (ex.: C:\\Projetos\\Cliente) ou o botão Procurar.')
    const name = f.name.trim() || target.replace(/^https?:\/\//, '').split(/[\\/]/).filter(Boolean).pop() || target
    try {
      const rec = { name, kind: f.kind, target, group: f.group.trim() || undefined }
      if (value && value !== 'new') await shortcuts.patch(value, rec)
      else await shortcuts.save(rec)
      onClose()
    } catch (e) { toast(`Atalho não salvo: ${errMsg(e)}`) }
  }

  return (
    <Modal open={!!value} onClose={onClose} label={value === 'new' ? 'Novo atalho' : 'Editar atalho'} className="mx-auto mt-[8vh] w-[min(30rem,calc(100vw-2rem))]">
      <form className="anim-in flex flex-col gap-3 rounded-xl border border-line-strong bg-s1 p-4 shadow-2xl shadow-black/50" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <p className="font-medium">{value === 'new' ? 'Novo atalho' : 'Editar atalho'}</p>
        {problem && <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">{problem}</p>}
        <div role="radiogroup" aria-label="Tipo" className="flex gap-1">
          {SHORTCUT_KINDS.map((k) => {
            const { label, Icon } = KIND[k]
            return (
              <button type="button" key={k} role="radio" aria-checked={f.kind === k} onClick={() => setF({ ...f, kind: k })}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-sm ${f.kind === k ? 'border-accent bg-accent/10' : 'border-line hover:bg-s2'}`}>
                <Icon size={14} /> {label}
              </button>
            )
          })}
        </div>
        <label className="flex flex-col gap-1 text-xs text-muted">{f.kind === 'url' ? 'Endereço' : 'Caminho'}
          <span className="flex gap-1">
            <TextInput data-autofocus value={f.target} onChange={(e) => { setErr(''); setF({ ...f, target: e.target.value }) }}
              placeholder={f.kind === 'url' ? 'https://…' : 'C:\\…'} className="min-w-0 flex-1" />
            {f.kind !== 'url' && isDesktop && <Button type="button" onClick={pick}>Procurar…</Button>}
          </span>
        </label>
        {f.kind !== 'url' && !isDesktop && <p className="text-xs text-faint">Abrir pastas, arquivos e programas só funciona no app desktop.</p>}
        <label className="flex flex-col gap-1 text-xs text-muted">Nome
          <TextInput value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Automático se vazio" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Grupo (opcional)
          <TextInput value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} list="qa-groups" placeholder="Ex.: Clientes, Ferramentas" />
          <datalist id="qa-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </label>
        {err && <p className="text-sm text-danger" role="alert">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={!f.target.trim()}>Salvar</Button>
        </div>
      </form>
    </Modal>
  )
}

