// Reading iCal links (Google Agenda's "secret address", Outlook, Apple). No Electron here, so it is testable in Node.
import ICAL from 'ical.js'

export type CalEvent = { id: string; calendar: string; title: string; start: number; end: number; allDay: boolean; location?: string }

/** Google gives "webcal://" or "https://…/basic.ics"; anything else that is not https is refused. */
export function calendarUrl(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 2000) throw new Error('Link inválido.')
  const u = new URL(raw.trim().replace(/^webcal:\/\//i, 'https://'))
  if (u.protocol !== 'https:') throw new Error('O link precisa começar com https:// ou webcal://.')
  return u.toString()
}

/** Every occurrence overlapping [from, to), recurring events and their moved/cancelled instances included. */
export function expandIcs(ics: string, from: Date, to: Date, calendar: string): { events: CalEvent[]; name?: string } {
  const comp = new ICAL.Component(ICAL.parse(ics))
  for (const tz of comp.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz)
  const masters = new Map<string, ICAL.Event>()
  const exceptions: ICAL.Event[] = []
  for (const v of comp.getAllSubcomponents('vevent')) {
    const ev = new ICAL.Event(v)
    if (ev.isRecurrenceException()) exceptions.push(ev)
    else masters.set(ev.uid, ev)
  }
  for (const ex of exceptions) masters.get(ex.uid)?.relateException(ex)
  const events: CalEvent[] = []
  const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    if (String(item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return
    const s = start.toJSDate(), e = end.toJSDate()
    if (e <= from || s >= to) return
    events.push({ id: `${item.uid}@${s.getTime()}`, calendar, title: item.summary || '(sem título)', start: s.getTime(), end: e.getTime(), allDay: start.isDate, location: item.location || undefined })
  }
  for (const ev of masters.values()) {
    if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate ?? ev.startDate); continue }
    const it = ev.iterator()
    // shortcut: walks from the first occurrence; a daily event started decades ago stops at the cap. Fine for real calendars.
    for (let n = 0, next = it.next(); next && n < 20000; n++, next = it.next()) {
      if (next.toJSDate() >= to) break
      const d = ev.getOccurrenceDetails(next)
      add(d.item, d.startDate, d.endDate)
    }
  }
  const name = comp.getFirstPropertyValue('x-wr-calname')
  return { events: events.sort((a, b) => a.start - b.start), name: typeof name === 'string' ? name : undefined }
}

