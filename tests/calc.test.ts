import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, parse } from '../src/lib/calc.ts'

test('math: precedence, power, percent, pt-BR decimals, functions', () => {
  assert.equal(evaluate('2+3*4'), 14)
  assert.equal(evaluate('(2+3)*4'), 20)
  assert.equal(evaluate('2^3^2'), 512)
  assert.equal(evaluate('-3 + 5'), 2)
  assert.equal(evaluate('1.234,5 * 2'), 2469)
  assert.equal(evaluate('10 x 3 ÷ 2'), 15)
  assert.equal(evaluate('sqrt(16) + 50%'), 4.5)
  assert.throws(() => evaluate('alert(1)'))
  assert.throws(() => evaluate('2+'))
})

test('palette: only real calculations, units, currency', () => {
  assert.equal(parse('25'), null)
  assert.equal(parse('reunião 3'), null)
  assert.deepEqual(parse('15% de 200'), { kind: 'number', value: 30 })
  assert.deepEqual(parse('10 km em milhas')?.unit, 'milhas')
  assert.ok(Math.abs((parse('10 km em milhas') as { value: number }).value - 6.2137) < 1e-3)
  assert.deepEqual(parse('100 °F em c')?.kind, 'number')
  assert.ok(Math.abs((parse('100 f em c') as { value: number }).value - 37.778) < 1e-3)
  assert.equal((parse('2 gb em mb') as { value: number }).value, 2048)
  assert.deepEqual(parse('100 usd em brl'), { kind: 'currency', amount: 100, from: 'USD', to: 'BRL' })
  assert.deepEqual(parse('50 dólares em reais'), { kind: 'currency', amount: 50, from: 'USD', to: 'BRL' })
  assert.equal(parse('10 km em kg'), null)
})
