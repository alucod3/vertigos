import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calendarUrl, expandIcs } from '../electron/ical.ts'

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
X-WR-CALNAME:Trabalho
BEGIN:VTIMEZONE
TZID:America/Sao_Paulo
BEGIN:STANDARD
DTSTART:19700101T000000
TZOFFSETFROM:-0300
TZOFFSETTO:-0300
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:daily-1
DTSTART;TZID=America/Sao_Paulo:20261214T090000
DTEND;TZID=America/Sao_Paulo:20261214T091500
RRULE:FREQ=DAILY;COUNT=10
SUMMARY:Daily
END:VEVENT
BEGIN:VEVENT
UID:daily-1
RECURRENCE-ID;TZID=America/Sao_Paulo:20261218T090000
DTSTART;TZID=America/Sao_Paulo:20261218T110000
DTEND;TZID=America/Sao_Paulo:20261218T111500
SUMMARY:Daily (remarcada)
END:VEVENT
BEGIN:VEVENT
UID:dentist
DTSTART;VALUE=DATE:20261219
DTEND;VALUE=DATE:20261220
SUMMARY:Feriado
END:VEVENT
BEGIN:VEVENT
UID:gone
DTSTART:20261218T150000Z
DTEND:20261218T160000Z
STATUS:CANCELLED
SUMMARY:Cancelada
END:VEVENT
END:VCALENDAR`

test('expands recurring events, moved instances, all-day and skips cancelled', () => {
  const from = new Date('2026-12-18T03:00:00Z'), to = new Date('2026-12-20T03:00:00Z') // 18 and 19 Dec in São Paulo
  const { events, name } = expandIcs(ICS, from, to, 'Trabalho')
  assert.equal(name, 'Trabalho')
  assert.deepEqual(events.map((e) => [e.title, new Date(e.start).toISOString(), e.allDay]), [
    ['Daily (remarcada)', '2026-12-18T14:00:00.000Z', false],
    ['Feriado', new Date(2026, 11, 19).toISOString(), true],
    ['Daily', '2026-12-19T12:00:00.000Z', false],
  ])
})

test('calendar links: webcal becomes https; nothing else but https', () => {
  assert.equal(calendarUrl('webcal://calendar.google.com/calendar/ical/x/basic.ics'), 'https://calendar.google.com/calendar/ical/x/basic.ics')
  assert.throws(() => calendarUrl('file:///C:/x.ics'))
  assert.throws(() => calendarUrl('http://example.com/a.ics'))
})
