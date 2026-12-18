// Calculator and converter for the command palette. A small parser: no eval (the CSP forbids it, and it would run code).

export type Calc =
  | { kind: 'number'; value: number; unit?: string }
  | { kind: 'currency'; amount: number; from: string; to: string }

/** "1.234,56" (pt-BR) and "1234.56" both work: with a comma, the comma is the decimal point. */
function num(raw: string) {
  const s = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw
  const n = Number(s)
  if (!Number.isFinite(n)) throw new Error('número inválido')
  return n
}

export function evaluate(src: string): number {
  const tokens = src.toLowerCase().replace(/\s+/g, '').match(/\d[\d.,]*|sqrt|raiz|pi|[-+*/x×÷^%()]/g) ?? []
  if (tokens.join('') !== src.toLowerCase().replace(/\s+/g, '')) throw new Error('caractere inválido')
  let i = 0
  const peek = () => tokens[i]
  const eat = (t?: string) => { if (t && tokens[i] !== t) throw new Error(`esperado ${t}`); return tokens[i++] }
  const expr = (): number => {
    let v = term()
    while (peek() === '+' || peek() === '-') v = eat() === '+' ? v + term() : v - term()
    return v
  }
  const term = (): number => {
    let v = power()
    while (peek() && '*/x×÷'.includes(peek()) && peek().length === 1) {
      const op = eat()
      const r = power()
      v = op === '/' || op === '÷' ? v / r : v * r
    }
    return v
  }
  const power = (): number => {
    const b = unary()
    return peek() === '^' ? (eat(), b ** power()) : b
  }
  const unary = (): number => {
    if (peek() === '-') { eat(); return -unary() }
    if (peek() === '+') { eat(); return unary() }
    let v = primary()
    while (peek() === '%') { eat(); v /= 100 }
    return v
  }
  const primary = (): number => {
    const t = eat()
    if (t === undefined) throw new Error('incompleto')
    if (t === '(') { const v = expr(); eat(')'); return v }
    if (t === 'pi') return Math.PI
    if (t === 'sqrt' || t === 'raiz') { eat('('); const v = expr(); eat(')'); return Math.sqrt(v) }
    if (/^\d/.test(t)) return num(t)
    throw new Error(`inesperado ${t}`)
  }
  const v = expr()
  if (i !== tokens.length) throw new Error('sobrou texto')
  return v
}

type Dim = 'len' | 'mass' | 'data' | 'time' | 'area' | 'vol' | 'speed' | 'temp'
const UNITS: Record<string, [Dim, number, string]> = {}
const def = (dim: Dim, factor: number, label: string, ...names: string[]) => names.forEach((n) => (UNITS[n] = [dim, factor, label]))
def('len', 0.001, 'mm', 'mm', 'milimetro', 'milimetros'); def('len', 0.01, 'cm', 'cm', 'centimetro', 'centimetros'); def('len', 1, 'm', 'm', 'metro', 'metros')
def('len', 1000, 'km', 'km', 'quilometro', 'quilometros'); def('len', 0.0254, 'pol', 'in', 'pol', 'polegada', 'polegadas'); def('len', 0.3048, 'pés', 'ft', 'pe', 'pes')
def('len', 0.9144, 'jardas', 'yd', 'jarda', 'jardas'); def('len', 1609.344, 'milhas', 'mi', 'milha', 'milhas')
def('mass', 0.001, 'g', 'g', 'grama', 'gramas'); def('mass', 1, 'kg', 'kg', 'quilo', 'quilos'); def('mass', 1000, 't', 't', 'tonelada', 'toneladas')
def('mass', 0.45359237, 'lb', 'lb', 'lbs', 'libra-peso'); def('mass', 0.028349523, 'oz', 'oz', 'onca', 'oncas')
def('data', 1, 'B', 'b', 'byte', 'bytes'); def('data', 1024, 'KB', 'kb'); def('data', 1024 ** 2, 'MB', 'mb'); def('data', 1024 ** 3, 'GB', 'gb'); def('data', 1024 ** 4, 'TB', 'tb')
def('time', 1, 's', 's', 'seg', 'segundo', 'segundos'); def('time', 60, 'min', 'min', 'minuto', 'minutos'); def('time', 3600, 'h', 'h', 'hora', 'horas')
def('time', 86400, 'dias', 'd', 'dia', 'dias'); def('time', 604800, 'semanas', 'semana', 'semanas')
def('area', 1, 'm²', 'm2', 'm²'); def('area', 1e6, 'km²', 'km2', 'km²'); def('area', 10000, 'ha', 'ha', 'hectare', 'hectares')
def('vol', 1, 'L', 'l', 'litro', 'litros'); def('vol', 0.001, 'ml', 'ml'); def('vol', 3.785411784, 'gal', 'gal', 'galao', 'galoes')
def('speed', 1, 'km/h', 'km/h', 'kmh'); def('speed', 3.6, 'm/s', 'm/s'); def('speed', 1.609344, 'mph', 'mph')
def('temp', 0, '°C', 'c', '°c', 'celsius'); def('temp', 0, '°F', 'f', '°f', 'fahrenheit'); def('temp', 0, 'K', 'k', 'kelvin')

const toC = (v: number, u: string) => (u === '°F' ? ((v - 32) * 5) / 9 : u === 'K' ? v - 273.15 : v)
const fromC = (v: number, u: string) => (u === '°F' ? (v * 9) / 5 + 32 : u === 'K' ? v + 273.15 : v)

const CURRENCY: Record<string, string> = { real: 'BRL', reais: 'BRL', dolar: 'USD', dolares: 'USD', euro: 'EUR', euros: 'EUR', libra: 'GBP', libras: 'GBP', iene: 'JPY', ienes: 'JPY', peso: 'ARS', pesos: 'ARS' }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Something the palette can show for this query, or null when it isn't a calculation. */
export function parse(q: string): Calc | null {
  const s = plain(q.trim())
  const conv = s.match(/^(-?[\d.,]+)\s*([a-z°²/0-9-]+)\s+(?:em|para|in|to|=|->)\s+([a-z°²/0-9-]+)$/)
  if (conv) {
    const amount = num(conv[1])
    const a = UNITS[conv[2]], b = UNITS[conv[3]]
    if (a && b && a[0] === b[0]) {
      const value = a[0] === 'temp' ? fromC(toC(amount, a[2]), b[2]) : (amount * a[1]) / b[1]
      return { kind: 'number', value, unit: b[2] }
    }
    const from = CURRENCY[conv[2]] ?? conv[2].toUpperCase(), to = CURRENCY[conv[3]] ?? conv[3].toUpperCase()
    if (/^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to) && !a && !b) return { kind: 'currency', amount, from, to }
    return null
  }
  const pct = s.match(/^([\d.,]+)\s*%\s*(?:de|of)\s+([\d.,]+)$/)
  if (pct) return { kind: 'number', value: (num(pct[1]) * num(pct[2])) / 100 }
  // Only real expressions: at least one operator or function, so a bare number or a word never shows up here.
  if (!/\d/.test(s) || !/[-+*/x×÷^%(]|sqrt|raiz/.test(s.replace(/^-/, ''))) return null
  try {
    const value = evaluate(s)
    return Number.isFinite(value) ? { kind: 'number', value } : null
  } catch { return null }
}

export const formatNumber = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(v) < 1 ? 8 : 4 })
