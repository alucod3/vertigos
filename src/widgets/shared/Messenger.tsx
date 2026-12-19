import { LogOut, Phone, RotateCw } from 'lucide-react'
import { useRef } from 'react'
import { IconButton } from '../../components/ui.tsx'
import { reloadMessenger, SERVICES, useMessengerSlot, useUnread, type Service } from '../../components/MessengerHost.tsx'
import { errMsg, type WidgetContext } from '../sdk.ts'

/** WhatsApp or Telegram: the official web app, drawn over this box by MessengerHost so it keeps running elsewhere. */
export function Messenger({ ctx, service }: { ctx: WidgetContext<'messenger'>; service: Service }) {
  const slot = useRef<HTMLDivElement>(null)
  useMessengerSlot(service, slot)
  const unread = useUnread().get(service) ?? 0
  const { toast, isDesktop, native: { messenger: api } } = ctx
  const { name } = SERVICES[service]
  if (!isDesktop) return <p className="p-4 text-sm text-faint">O {name} funciona no app desktop.</p>
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1 text-xs text-muted">
        <span className="flex-1">{unread ? <span className="rounded bg-accent px-1.5 py-0.5 font-medium text-on-accent">{unread} não lidas</span> : 'Entre lendo o QR code com o celular na primeira vez.'}</span>
        {service === 'whatsapp' && (
          <button
            onClick={() => api.openWhatsAppApp().then((r) => { if (r === 'download') toast('O WhatsApp só faz chamadas no app dele para Windows. Abri a página oficial para instalar.') }, (e) => toast(errMsg(e)))}
            title="O WhatsApp Web não faz chamadas; elas funcionam no app oficial do WhatsApp para Windows."
            className="flex h-6 items-center gap-1 rounded-md px-1.5 hover:bg-s3 hover:text-fg"
          ><Phone size={12} /> Chamadas</button>
        )}
        <IconButton size="sm" label={`Recarregar ${name}`} onClick={() => reloadMessenger(service)}><RotateCw size={13} /></IconButton>
        <IconButton size="sm" label={`Sair do ${name} neste computador`} onClick={() => api.logout(service).then((done) => { if (done) { toast(`Saiu do ${name}.`); reloadMessenger(service) } }, (e) => toast(errMsg(e)))}><LogOut size={13} /></IconButton>
      </div>
      <div ref={slot} className="min-h-0 flex-1 bg-s1" />
    </div>
  )
}
