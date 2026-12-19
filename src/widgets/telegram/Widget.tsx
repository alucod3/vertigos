import type { WidgetProps } from '../sdk.ts'
import { Messenger } from '../shared/Messenger.tsx'

export default function TelegramWidget({ ctx }: WidgetProps<'messenger'>) {
  return <Messenger ctx={ctx} service="telegram" />
}
