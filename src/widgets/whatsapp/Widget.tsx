import type { WidgetProps } from '../sdk.ts'
import { Messenger } from '../shared/Messenger.tsx'

export default function WhatsAppWidget({ ctx }: WidgetProps<'messenger'>) {
  return <Messenger ctx={ctx} service="whatsapp" />
}
