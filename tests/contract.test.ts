// Widget contract (docs/WIDGETS.md): every manifest is valid, and widgets only reach the app through ctx.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { register } from 'node:module'
import { pathToFileURL } from 'node:url'
import { ENTITIES } from '../src/lib/entities.ts'
import { WIDGET_ID } from '../src/state/model.ts'

// sdk.ts re-exports JSX helpers node can't load; a manifest only needs defineWidget from it.
const stub = `data:text/javascript,${encodeURIComponent("export const defineWidget = (m) => m; export const FONT_SCALE = { key: 'fontScale', label: 'Tamanho da letra', default: 'm', options: ['s','m','l','xl'].map((value) => ({ value, label: value })) }")}`
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, next) {
  return /(^|\\/)sdk\\.ts$/.test(s) ? { url: ${JSON.stringify(stub)}, shortCircuit: true } : next(s, c) }`)}`)

const ROOT = join(import.meta.dirname, '..', 'src', 'widgets')
const SIZES = ['sm', 'md', 'lg', 'xl', 'fill']
const folders = readdirSync(ROOT).filter((f) => existsSync(join(ROOT, f, 'manifest.ts')))

test('every manifest: id = folder, id rule, unique, valid size/span, opens is declared', async () => {
  assert.ok(folders.length >= 15, `only ${folders.length} manifests found`)
  const seen = new Set<string>()
  for (const f of folders) {
    const m = (await import(pathToFileURL(join(ROOT, f, 'manifest.ts')).href)).default
    assert.ok(m && typeof m === 'object', `${f}: no default export`)
    assert.match(m.id, WIDGET_ID, `${f}: bad id`)
    assert.equal(m.id, f, `${f}: id differs from folder`)
    assert.ok(!seen.has(m.id), `${f}: duplicate id`)
    seen.add(m.id)
    assert.ok(SIZES.includes(m.size), `${f}: bad size`)
    assert.ok(m.span === 1 || m.span === 2, `${f}: bad span`)
    assert.equal(typeof m.name, 'string')
    assert.equal(typeof m.Component, 'object', `${f}: Component must be lazy()`)
    for (const c of m.collections ?? []) assert.ok(c in ENTITIES, `${f}: unknown collection ${c}`)
    for (const c of m.choices ?? []) assert.ok(c.options.some((o: { value: string }) => o.value === c.default), `${f}: choice ${c.key} default not in options`)
    for (const c of m.choices ?? []) assert.ok(c.options.some((o: { value: string }) => o.value === c.default), `${f}: choice ${c.key} default not in options`)
    if (m.opens && m.opens !== 'own') assert.ok(m.collections?.includes(m.opens), `${f}: opens "${m.opens}" not in collections`)
  }
})

const FORBIDDEN = [/lib\/api(\.ts)?$/, /lib\/tauri-bridge(\.ts)?$/, /lib\/data(\.ts)?$/, /lib\/open(\.ts)?$/, /state\/store(\.tsx?)?$/, /^@tauri-apps\//]
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))

test('no widget file imports app internals (only sdk.ts and index.ts may)', () => {
  const bad: string[] = []
  for (const file of walk(ROOT).filter((p) => /\.tsx?$/.test(p))) {
    const rel = file.slice(ROOT.length + 1).replaceAll('\\', '/')
    if (rel === 'sdk.ts' || rel === 'index.ts') continue
    const src = readFileSync(file, 'utf8')
    for (const [, spec] of src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      if (FORBIDDEN.some((r) => r.test(spec))) bad.push(`${rel}: ${spec}`)
    }
  }
  assert.deepEqual(bad, [])
})
