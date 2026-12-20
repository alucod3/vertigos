import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.ts'
import type { OwnItem } from '../lib/entities.ts'
import { asScript, type Script } from '../widgets/shared/recording.ts'
import { Prompter } from '../widgets/teleprompter/Prompter.tsx'

const ENTITY = 'w.teleprompter'

/** The teleprompter in its own window (#prompter=<id>), for another monitor next to the lens. */
export function PrompterWindow() {
  const id = new URLSearchParams(location.hash.slice(1)).get('prompter') ?? ''
  const [rec, setRec] = useState<OwnItem | null | undefined>()
  const latest = useRef<OwnItem | null>(null)
  const read = async () => ((await api.db.list(ENTITY)) as OwnItem[]).find((x) => x.id === id) ?? null
  useEffect(() => {
    const load = () => read().then((r) => { latest.current = r; setRec(r) }, () => setRec((x) => x ?? null))
    load()
    // Text corrected in the main window shows up here too.
    return api.db.onChanged((e) => { if (e === ENTITY) load() })
  }, [id])
  if (rec === undefined) return <div className="h-full bg-black" />
  if (!rec) return <p className="p-4 text-sm text-faint">Roteiro não encontrado.</p>
  // Merge into the latest stored copy, so prefs and takes never overwrite each other.
  const merge = async (p: Partial<Script>) => {
    const cur = (await read()) ?? latest.current!
    const saved = (await api.db.upsert(ENTITY, { id: cur.id, title: cur.title, data: { ...asScript(cur.data), ...p } })) as OwnItem
    latest.current = saved
  }
  return (
    <Prompter
      title={rec.title ?? 'Roteiro'}
      script={asScript(rec.data)}
      obs={api.obs}
      fullscreen
      onPrefs={(prefs) => { merge({ prefs }).catch(() => {}) }}
      onTake={async (t) => { const cur = (await read()) ?? latest.current!; await merge({ takes: [t, ...(asScript(cur.data).takes ?? [])].slice(0, 50) }) }}
      onClose={() => api.window.close()}
    />
  )
}
