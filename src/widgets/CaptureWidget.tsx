import { Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CaptureBox } from '../components/CaptureBox.tsx'
import { Button, Kbd } from '../components/ui.tsx'
import { api, isDesktop, type CaptureShortcut } from '../lib/api.ts'
import { useRecords } from '../lib/data.ts'
import { useShowWidget } from './common.tsx'

const pretty = (a: string) => a.replace('Control', 'Ctrl').replace('CommandOrControl', 'Ctrl')

export default function CaptureWidget() {
  const { items } = useRecords('inbox')
  const show = useShowWidget()
  const [key, setKey] = useState<CaptureShortcut>()
  useEffect(() => { if (isDesktop) api.capture.getShortcut().then(setKey) }, [])

  return (
    <div className="flex h-full flex-col gap-1 px-3 pt-3">
      <CaptureBox />
      <div className="mt-auto flex items-center justify-between gap-2 pb-2 text-xs text-faint">
        <span className="truncate">
          {key?.registered && <>De qualquer programa: <Kbd>{pretty(key.accelerator)}</Kbd></>}
          {key && !key.registered && <span className="text-warn">Atalho global em uso por outro programa. Troque em Sistema › Geral.</span>}
        </span>
        <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => show('inbox')}>
          <Inbox size={13} /> Caixa de entrada{items?.length ? ` (${items.length})` : ''}
        </Button>
      </div>
    </div>
  )
}
