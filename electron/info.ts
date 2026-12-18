// Outside information the renderer may not fetch itself (its CSP allows no network): calendars, weather,
// exchange rates and this computer's load. Every request goes to a fixed host, except the calendar links the
// user pasted, which stay in the main process: the renderer only ever sees events and a masked name.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import { net, type IpcMain, type IpcMainInvokeEvent } from 'electron'
import { calendarUrl, expandIcs } from './ical.ts'

type Kv = { kvGet(key: string): unknown; kvSet(key: string, value: unknown): void }
export type CalendarEntry = { id: string; url: string; label: string }

async function fetchText(url: string, max = 5_000_000, timeoutMs = 15000) {
  const res = await net.fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'VertigOS' } })
  if (!res.ok) throw new Error(res.status === 404 ? 'Link não encontrado (404). Ele foi redefinido?' : `O servidor respondeu ${res.status}.`)
  const text = await res.text()
  if (text.length > max) throw new Error('Resposta grande demais.')
  return text
}
const json = async (url: string) => JSON.parse(await fetchText(url, 2_000_000)) as Record<string, unknown>

// ---- This computer's load. CPU from the difference between two readings; network from Windows' own counters.
let lastCpu = os.cpus().map((c) => c.times)
let lastNet: { at: number; rx: number; tx: number } | null = null
function cpuPercent() {
  const now = os.cpus().map((c) => c.times)
  let idle = 0, total = 0
  now.forEach((t, i) => {
    const p = lastCpu[i] ?? t
    const sum = (x: typeof t) => x.user + x.nice + x.sys + x.irq + x.idle
    idle += t.idle - p.idle
    total += sum(t) - sum(p)
  })
  lastCpu = now
  return total > 0 ? Math.round((1 - idle / total) * 100) : 0
}
function netRate(): Promise<{ rx: number; tx: number } | null> {
  if (process.platform !== 'win32') return Promise.resolve(null)
  return new Promise((resolve) => {
    execFile('netstat', ['-e'], { timeout: 3000, windowsHide: true }, (err, out) => {
      const m = !err && out.match(/^\s*Bytes\s+(\d+)\s+(\d+)/m)
      if (!m) return resolve(null)
      const cur = { at: Date.now(), rx: Number(m[1]), tx: Number(m[2]) }
      const prev = lastNet
      lastNet = cur
      if (!prev || cur.at === prev.at) return resolve(null)
      const s = (cur.at - prev.at) / 1000
      resolve({ rx: Math.max(0, (cur.rx - prev.rx) / s), tx: Math.max(0, (cur.tx - prev.tx) / s) })
    })
  })
}
async function disks() {
  const letters = process.platform === 'win32' ? 'CDEFGH'.split('').map((l) => `${l}:\\`) : ['/']
  const out = await Promise.all(letters.map((mount) => Promise.race([
    fs.promises.statfs(mount).then((s) => ({ mount, total: s.blocks * s.bsize, free: s.bavail * s.bsize })),
    new Promise<null>((r) => setTimeout(() => r(null), 1500)),
  ]).catch(() => null)))
  return out.filter((d): d is { mount: string; total: number; free: number } => !!d && d.total > 0)
}

export function registerInfo(ipcMain: IpcMain, trusted: (e: IpcMainInvokeEvent) => void, db: Kv) {
  const calendars = () => (db.kvGet('calendars') ?? []) as CalendarEntry[]
  const masked = (c: CalendarEntry) => ({ id: c.id, label: c.label, host: new URL(c.url).host })
  const cache = new Map<string, { at: number; ics: string }>()
  const ics = async (url: string, fresh = false) => {
    const hit = cache.get(url)
    if (!fresh && hit && Date.now() - hit.at < 10 * 60_000) return hit.ics
    const text = await fetchText(url)
    if (!/BEGIN:VCALENDAR/.test(text)) throw new Error('Esse link não é de um calendário iCal.')
    cache.set(url, { at: Date.now(), ics: text })
    return text
  }

  ipcMain.handle('calendar:list', (e) => { trusted(e); return calendars().map(masked) })
  ipcMain.handle('calendar:add', async (e, raw: unknown) => {
    trusted(e)
    const url = calendarUrl(raw)
    if (calendars().some((c) => c.url === url)) throw new Error('Esse calendário já está conectado.')
    if (calendars().length >= 10) throw new Error('No máximo 10 calendários.')
    const { name } = expandIcs(await ics(url, true), new Date(), new Date(), '')
    const entry = { id: Date.now().toString(36), url, label: name || new URL(url).host }
    db.kvSet('calendars', [...calendars(), entry])
    return masked(entry)
  })
  ipcMain.handle('calendar:remove', (e, id: unknown) => {
    trusted(e)
    db.kvSet('calendars', calendars().filter((c) => c.id !== id))
  })
  ipcMain.handle('calendar:events', async (e, days: unknown, fresh: unknown) => {
    trusted(e)
    const n = Math.min(31, Math.max(1, Number(days) || 1))
    const from = new Date(); from.setHours(0, 0, 0, 0)
    const to = new Date(from.getTime() + n * 86400000)
    const errors: { label: string; error: string }[] = []
    const lists = await Promise.all(calendars().map(async (c) => {
      try { return expandIcs(await ics(c.url, fresh === true), from, to, c.label).events } catch (err) { errors.push({ label: c.label, error: (err as Error).message }); return [] }
    }))
    return { events: lists.flat().sort((a, b) => a.start - b.start), errors }
  })

  ipcMain.handle('weather:search', async (e, name: unknown) => {
    trusted(e)
    if (typeof name !== 'string' || !name.trim() || name.length > 100) throw new Error('Digite uma cidade.')
    const r = await json(`https://geocoding-api.open-meteo.com/v1/search?count=5&language=pt&name=${encodeURIComponent(name.trim())}`)
    return ((r.results ?? []) as Record<string, unknown>[]).map((p) => ({ name: String(p.name), region: [p.admin1, p.country].filter(Boolean).join(', '), lat: Number(p.latitude), lon: Number(p.longitude) }))
  })
  ipcMain.handle('weather:get', async (e, lat: unknown, lon: unknown) => {
    trusted(e)
    const la = Number(lat), lo = Number(lon)
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) throw new Error('Local inválido.')
    return json(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&timezone=auto&forecast_days=4`
      + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max')
  })

  const rates = new Map<string, { at: number; rates: Record<string, number>; date: string }>()
  ipcMain.handle('info:rate', async (e, from: unknown, to: unknown) => {
    trusted(e)
    if (typeof from !== 'string' || typeof to !== 'string' || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new Error('Moeda inválida.')
    if (from === to) return { rate: 1, date: '' }
    let hit = rates.get(from)
    if (!hit || Date.now() - hit.at > 3600_000) {
      const r = await json(`https://api.frankfurter.dev/v1/latest?base=${from}`)
      hit = { at: Date.now(), rates: r.rates as Record<string, number>, date: String(r.date) }
      rates.set(from, hit)
    }
    const rate = hit.rates[to]
    if (!rate) throw new Error(`Sem cotação de ${from} para ${to}.`)
    return { rate, date: hit.date }
  })

  ipcMain.handle('system:stats', async (e) => {
    trusted(e)
    const [net, disk] = await Promise.all([netRate(), disks()])
    return { cpu: cpuPercent(), cores: os.cpus().length, memTotal: os.totalmem(), memFree: os.freemem(), disks: disk, net, uptime: os.uptime() }
  })
}
