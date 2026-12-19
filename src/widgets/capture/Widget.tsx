import { Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CaptureBox } from '../../components/CaptureBox.tsx'
import { Button, Kbd } from '../../components/ui.tsx'
import { prettyKey } from '../../lib/keys.ts'
import type { CaptureShortcut, WidgetProps } from '../sdk.ts'

export default function CaptureWidget({ ctx }: WidgetProps<'capture'>) {
  const { items } = ctx.useCollection('inbox')
  const [key, setKey] = useState<CaptureShortcut>()
  const { isDesktop, native } = ctx
  useEffect(() => { if (isDesktop) native.capture.getShortcut().then(setKey, () => {}) }, [isDesktop, native])

  return (
    <div className="flex h-full flex-col gap-1 px-3 pt-3">
      <CaptureBox />
      <div className="mt-auto flex items-center justify-between gap-2 pb-2 text-xs text-faint">
        <span className="truncate">
          {key?.registered && <>De qualquer programa: <Kbd>{prettyKey(key.accelerator)}</Kbd></>}
          {key && !key.registered && <span className="text-warn">Atalho global em uso por outro programa. Troque em Sistema › Geral.</span>}
        </span>
        <Button variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => ctx.showWidget('inbox')}>
          <Inbox size={13} /> Caixa de entrada{items?.length ? ` (${items.length})` : ''}
        </Button>
      </div>
    </div>
  )
}
