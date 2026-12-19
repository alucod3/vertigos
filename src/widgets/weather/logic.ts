import type { Weather } from '../sdk.ts'

/** First hour in the next 12 with a 50%+ chance of rain, so the umbrella decision is one glance. */
export function rainSoon(data: Weather, now = Date.now()): string | null {
  const h = data.hourly
  if (!h) return null
  const i = h.time.findIndex((t, k) => new Date(t).getTime() + 3600e3 > now && (h.precipitation_probability[k] ?? 0) >= 50)
  if (i < 0) return null
  const at = new Date(h.time[i])
  return at.getTime() <= now ? `Chuva provável agora (${h.precipitation_probability[i]}%)` : `Chuva provável às ${at.getHours()}h (${h.precipitation_probability[i]}%)`
}

