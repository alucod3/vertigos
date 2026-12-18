import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { isDesktop } from '../lib/api.ts'
import { useStore } from '../state/store.tsx'
import { useEditing } from '../state/layoutEdit.ts'

// WhatsApp and Telegram must keep running (messages, notifications, unread count) while their widget is in another
// workspace, collapsed or off screen. So their <webview> lives here, once, outside the workspaces, and is laid over
// the widget's empty slot whenever that slot is on screen. A webview that leaves the DOM would reload and lose that.

export type Service = 'whatsapp' | 'telegram'
export const SERVICES: Record<Service, { name: string; url: string }> = {
  whatsapp: { name: 'WhatsApp', url: 'https://web.whatsapp.com/' },
  telegram: { name: 'Telegram', url: 'https://web.telegram.org/a/' },
}

const slots = new Map<Service, HTMLElement>()
const unread = new Map<Service, number>()
const views = new Map<Service, HTMLElement & { reload(): void }>()
const subs = new Set<() => void>()
let version = 0
const notify = () => { version++; subs.forEach((f) => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

/** The widget's empty box the conversation is drawn over. */
export function useMessengerSlot(service: Service, ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current!
    slots.set(service, el)
    notify()
    return () => { if (slots.get(service) === el) { slots.delete(service); notify() } }
  }, [service, ref])
}

export function useUnread() {
  useSyncExternalStore(subscribe, () => version)
  return unread
}

export const reloadMessenger = (s: Service) => views.get(s)?.reload()

/** "(3) WhatsApp", "Telegram (3)" → 3. */
export const unreadFromTitle = (title: string) => Number(title.match(/\((\d+)\)/)?.[1] ?? 0)

export function MessengerHost() {
  const { state } = useStore()
  const active = (Object.keys(SERVICES) as Service[]).filter((s) => !state.prefs.removed.includes(s) && state.workspaces.some((ws) => ws.widgets.some((w) => w.type === s && !w.hidden)))
  if (!isDesktop) return null
  return <>{active.map((s) => <View key={s} service={s} />)}</>
}

function View({ service }: { service: Service }) {
  const box = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLElement & { reload(): void }>(null)
  const [, setTick] = useState(0)
  const editing = useEditing()
  useEffect(() => subscribe(() => setTick((n) => n + 1)), [])

  // Follow the slot on resize and scroll (plus a light check while it is on screen, for moves that resize nothing).
  // Not every frame: that kept a CPU core busy for nothing.
  const slot = slots.get(service)
  useEffect(() => {
    const el = box.current!
    let last = ''
    const follow = () => {
      const r = slot?.isConnected ? slot.getBoundingClientRect() : undefined
      const key = r && r.width > 0 && r.height > 0 ? `${r.left},${r.top},${r.width},${r.height}` : 'hidden'
      if (key === last) return
      last = key
      if (key === 'hidden') Object.assign(el.style, { visibility: 'hidden', pointerEvents: 'none' })
      else Object.assign(el.style, { visibility: 'visible', pointerEvents: 'auto', left: `${r!.left}px`, top: `${r!.top}px`, width: `${r!.width}px`, height: `${r!.height}px` })
    }
    follow()
    if (!slot) return
    const ro = new ResizeObserver(follow)
    ro.observe(slot)
    ro.observe(document.documentElement)
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    const id = setInterval(() => { if (!document.hidden) follow() }, 400)
    return () => { ro.disconnect(); window.removeEventListener('scroll', follow, true); window.removeEventListener('resize', follow); clearInterval(id) }
  }, [service, slot])

  useEffect(() => {
    const v = view.current!
    views.set(service, v)
    const onTitle = (e: Event) => {
      const n = unreadFromTitle((e as unknown as { title: string }).title)
      if (unread.get(service) !== n) { unread.set(service, n); notify() }
    }
    v.addEventListener('page-title-updated', onTitle)
    return () => { v.removeEventListener('page-title-updated', onTitle); views.delete(service); unread.delete(service); notify() }
  }, [service])

  return (
    <div ref={box} data-messenger={service} className={`fixed z-10 overflow-hidden rounded-b-xl ${editing ? 'pointer-events-none! opacity-40' : ''}`} style={{ visibility: 'hidden', left: 0, top: 0, width: 1, height: 1 }}>
      <webview ref={view} src={SERVICES[service].url} partition={`persist:${service}`} className="flex h-full w-full" />
    </div>
  )
}
