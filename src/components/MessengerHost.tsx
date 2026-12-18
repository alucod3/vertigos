import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import { api, isDesktop } from '../lib/api.ts'
import { useStore } from '../state/store.tsx'
import { useEditing } from '../state/layoutEdit.ts'

// WhatsApp and Telegram must keep running (messages, notifications, unread count) while their widget is in another
// workspace, collapsed or off screen. Each is a native WebView2 of its own (Rust: messenger.rs), created once and laid
// over the widget's empty slot whenever that slot is on screen, hidden otherwise. A native view sits above the page,
// so it also hides while a dialog is open or the layout is being adjusted.

export type Service = 'whatsapp' | 'telegram'
export const SERVICES: Record<Service, { name: string; url: string }> = {
  whatsapp: { name: 'WhatsApp', url: 'https://web.whatsapp.com/' },
  telegram: { name: 'Telegram', url: 'https://web.telegram.org/a/' },
}

const slots = new Map<Service, HTMLElement>()
const unread = new Map<Service, number>()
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

export const reloadMessenger = (s: Service) => { api.messenger.reload(s).catch(() => {}) }

export function MessengerHost() {
  const { state } = useStore()
  const active = (Object.keys(SERVICES) as Service[]).filter((s) => !state.prefs.removed.includes(s) && state.workspaces.some((ws) => ws.widgets.some((w) => w.type === s && !w.hidden)))
  useEffect(() => api.messenger.onUnread(({ service, count }) => { if (unread.get(service) !== count) { unread.set(service, count); notify() } }), [])
  if (!isDesktop) return null
  return <>{(Object.keys(SERVICES) as Service[]).map((s) => <View key={s} service={s} active={active.includes(s)} />)}</>
}

function View({ service, active }: { service: Service; active: boolean }) {
  const [, setTick] = useState(0)
  const editing = useEditing()
  useEffect(() => subscribe(() => setTick((n) => n + 1)), [])
  const slot = active ? slots.get(service) : undefined

  // Follow the slot on resize and scroll (plus a light check while it is on screen, for moves that resize nothing).
  useEffect(() => {
    let last = ''
    const follow = () => {
      const r = slot?.isConnected ? slot.getBoundingClientRect() : undefined
      const covered = editing || !!document.querySelector('dialog[open]')
      const key = r && r.width > 0 && r.height > 0 && !covered && !document.hidden ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : 'hidden'
      if (key === last) return
      last = key
      api.messenger.place(service, key === 'hidden' ? null : { x: r!.left, y: r!.top, w: r!.width, h: r!.height }).catch(() => {})
    }
    follow()
    const ro = new ResizeObserver(follow)
    if (slot) ro.observe(slot)
    ro.observe(document.documentElement)
    const mo = new MutationObserver(follow)
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'], childList: true })
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    const id = setInterval(follow, 400)
    return () => { ro.disconnect(); mo.disconnect(); window.removeEventListener('scroll', follow, true); window.removeEventListener('resize', follow); clearInterval(id); api.messenger.place(service, null).catch(() => {}) }
  }, [service, slot, editing])

  return null
}
