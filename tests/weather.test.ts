import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rainSoon } from '../src/widgets/weather/logic.ts'
import type { Weather } from '../src/lib/api.ts'

const w = (probs: number[]) => ({ hourly: { time: probs.map((_, i) => `2026-12-18T${String(10 + i).padStart(2, '0')}:00`), temperature_2m: [], weather_code: [], precipitation_probability: probs } }) as unknown as Weather

test('names the first rainy hour, ignores past hours and light chances', () => {
  const at1030 = new Date('2026-12-18T10:30').getTime()
  assert.equal(rainSoon(w([10, 30, 70, 90]), at1030), 'Chuva provável às 12h (70%)')
  assert.equal(rainSoon(w([80, 10]), at1030), 'Chuva provável agora (80%)')
  assert.equal(rainSoon(w([80, 10]), new Date('2026-12-18T11:30').getTime()), null)
  assert.equal(rainSoon({} as Weather), null)
})
