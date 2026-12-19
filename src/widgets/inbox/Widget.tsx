import { useCallback, useState } from 'react'
import type { WidgetProps } from '../sdk.ts'
import { InboxList } from '../shared/InboxList.tsx'

export default function InboxWidget({ ctx }: WidgetProps) {
  const [flash, setFlash] = useState<string>()
  ctx.useOpenRequest(useCallback((id: string) => {
    setFlash(id)
    setTimeout(() => document.getElementById(`inbox-${id}`)?.scrollIntoView({ block: 'nearest' }), 50)
    setTimeout(() => setFlash(undefined), 1600)
  }, []))
  return <InboxList ctx={ctx} flash={flash} />
}
