// End-to-end check of the built desktop app: launches Electron against a temp data folder,
// drives it over the DevTools protocol, and checks isolation, migration, persistence, capture and recovery.
// Run after `npm run build`:  node scripts/smoke.mjs [screenshot-dir]
import { execSync, spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import electron from 'electron'

const PORT = 9333
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vertigos-smoke-'))
const dbFile = path.join(dataDir, 'vertigos.db')
const shotDir = process.argv[2]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Reads the app's database from outside, the way a user's backup tool would. */
function query(sql, ...args) {
  const db = new DatabaseSync(dbFile, { readOnly: true })
  try { return db.prepare(sql).all(...args) } finally { db.close() }
}

async function connect(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0
  const pending = new Map()
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id) }
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed')
    return r.result.result.value
  }
  const waitFor = async (expr) => { for (let i = 0; i < 40; i++) { if (await evaluate(expr).catch(() => false)) return; await sleep(250) } throw new Error(`timeout: ${expr}`) }
  const shot = async (name) => {
    if (!shotDir) return
    const r = await send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(path.join(shotDir, name), Buffer.from(r.result.data, 'base64'))
  }
  // Types like a user would: sets the value through React's setter and fires input.
  const type = (selector, text) => evaluate(`(() => { const t = document.querySelector(${JSON.stringify(selector)}); t.focus(); const proto = t.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  const key = (selector, k, extra = '') => evaluate(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, bubbles: true ${extra} }))`)
  return { evaluate, waitFor, shot, type, key, close: () => ws.close() }
}

const pages = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter((t) => t.type === 'page')

async function launch() {
  const proc = spawn(electron, ['.', `--remote-debugging-port=${PORT}`], { env: { ...process.env, VERTIGOS_USER_DATA: dataDir }, stdio: 'ignore' })
  let target
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250)
    try { target = (await pages()).find((t) => !t.url.includes('#capture')) } catch {}
  }
  assert.ok(target, 'window never appeared')
  const page = await connect(target)
  page.quit = async () => { page.close(); proc.kill(); await new Promise((r) => proc.once('exit', r)); await sleep(400) }
  return page
}

const results = []
const check = async (name, fn) => {
  try { await fn(); results.push(`PASS ${name}`) } catch (e) { results.push(`FAIL ${name}: ${e.message}`); process.exitCode = 1 }
}

// M: a Phase 1 user updates. Their state.json must come across untouched and they must not see onboarding again.
const phase1 = {
  version: 1, onboarded: true, activeWorkspaceId: 'home', layouts: [],
  prefs: { accent: '#7c8cff', scale: 1, reduceMotion: false },
  workspaces: ['home', 'work', 'creative', 'research', 'media'].map((id) => ({
    id, name: id, icon: 'home', builtin: true,
    widgets: id === 'home' ? [{ id: 'pad1', type: 'scratchpad', size: 'fill', span: 2, collapsed: false, hidden: false, settings: { text: 'ideia: hook de 3 segundos' } }] : [],
  })),
}
fs.writeFileSync(path.join(dataDir, 'state.json'), JSON.stringify(phase1))

let app = await launch()
await check('M1 Phase 1 data is imported into SQLite; onboarding is skipped', async () => {
  await app.waitFor(`document.querySelector('textarea')?.value === 'ideia: hook de 3 segundos'`)
  assert.ok(fs.existsSync(path.join(dataDir, 'state.migrated.json')), 'old file kept as a safety copy')
  assert.ok(!fs.existsSync(path.join(dataDir, 'state.json')))
  assert.match(query(`SELECT value FROM kv WHERE key = 'app_state'`)[0].value, /hook de 3 segundos/)
})
await check('M2 a daily backup exists and already holds the imported state', async () => {
  const [backup] = fs.readdirSync(path.join(dataDir, 'backups'))
  const b = new DatabaseSync(path.join(dataDir, 'backups', backup), { readOnly: true })
  assert.match(b.prepare(`SELECT value FROM kv WHERE key = 'app_state'`).get().value, /hook de 3 segundos/)
  b.close()
})
await check('A2 renderer is isolated (no Node, only the bridge)', async () => {
  assert.equal(await app.evaluate(`typeof require + '|' + typeof process`), 'undefined|undefined')
  assert.equal(await app.evaluate(`Object.keys(window.vertigos).sort().join()`), 'backups,calendar,capture,copyText,db,diag,dictation,info,listDisplays,load,media,messenger,music,openExternal,platform,routines,save,saveSync,shortcuts,system,useDisplay')
})
await check('A3 CSP is set in the built page', async () => assert.match(await app.evaluate(`document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? ''`), /script-src 'self'/))
await check('A5 IPC rejects invalid state and unknown record types', async () => {
  assert.match(await app.evaluate(`window.vertigos.save([1]).then(() => 'saved', e => e.message)`), /inválido/)
  assert.match(await app.evaluate(`window.vertigos.db.upsert('users', { name: 'x' }).then(() => 'saved', e => e.message)`), /desconhecido/)
  assert.match(await app.evaluate(`window.vertigos.db.upsert('tasks', { title: 'x', priority: 'DROP' }).then(() => 'saved', e => e.message)`), /número/)
})
await check('A6 IPC rejects non-http links', async () => assert.match(await app.evaluate(`window.vertigos.openExternal('file:///C:/Windows/System32/calc.exe').then(() => 'opened', e => e.message)`), /http/))

// D: Quick Access never runs scripts and reports broken targets. Nothing is actually opened on screen.
const script = path.join(dataDir, 'evil.bat')
fs.writeFileSync(script, 'echo hi')
await check('D1 scripts are refused, missing paths are reported, valid folders pass the check', async () => {
  const ids = await app.evaluate(`Promise.all([
    window.vertigos.db.upsert('shortcuts', { name: 'script', kind: 'file', target: ${JSON.stringify(script)} }),
    window.vertigos.db.upsert('shortcuts', { name: 'sumiu', kind: 'folder', target: 'C:\\\\nao\\\\existe\\\\mais' }),
    window.vertigos.db.upsert('shortcuts', { name: 'dados', kind: 'folder', target: ${JSON.stringify(dataDir)} }),
  ]).then(r => r.map(x => x.id))`)
  assert.match((await app.evaluate(`window.vertigos.shortcuts.open('${ids[0]}')`)).error, /Scripts/)
  assert.match((await app.evaluate(`window.vertigos.shortcuts.open('${ids[1]}')`)).error, /Não encontrado/)
  const report = await app.evaluate(`window.vertigos.shortcuts.check()`)
  assert.equal(report[ids[2]], null)
  assert.match(report[ids[1]], /Não encontrado/)
  // A shortcut id is the only thing the page can pass: a path is not accepted as an id.
  assert.match(await app.evaluate(`window.vertigos.shortcuts.open(${JSON.stringify(script)}).then(r => r.error ?? 'opened', e => e.message)`), /não encontrado/i)
  for (const id of ids) await app.evaluate(`window.vertigos.db.remove('shortcuts', '${id}')`)
})

// B: capture from the widget, then from the global capture window; the main window sees it without reload.
await check('B1 capture widget saves to the inbox in the database', async () => {
  // Add the capture widget through the same command the palette uses.
  await app.waitFor(`document.body.innerText.includes('Novidades:')`)
  await app.evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Outros widgets').click()`)
  await app.waitFor(`[...document.querySelectorAll('dialog button')].some(b => b.textContent.includes('Adicionar'))`)
  // Captura rápida is the first widget listed.
  await app.evaluate(`[...document.querySelectorAll('dialog button')].find(b => b.textContent.trim() === 'Adicionar').click()`)
  await app.waitFor(`!!document.querySelector('textarea[aria-label="Captura rápida"]')`)
  await app.type('textarea[aria-label="Captura rápida"]', 'Hook: o erro que ninguém vê')
  await app.key('textarea[aria-label="Captura rápida"]', 'Enter')
  await app.waitFor(`document.body.innerText.includes('Salvo na Caixa de entrada')`)
  assert.equal(query(`SELECT count(*) n FROM records WHERE entity = 'inbox' AND deleted_at IS NULL`)[0].n, 1)
})
await check('B2 Ctrl+Enter creates a task due today', async () => {
  await app.type('textarea[aria-label="Captura rápida"]', 'Editar VSL')
  await app.key('textarea[aria-label="Captura rápida"]', 'Enter', ', ctrlKey: true')
  await app.waitFor(`document.body.innerText.includes('Tarefa criada para hoje')`)
  const [row] = query(`SELECT data FROM records WHERE entity = 'tasks'`)
  const d = new Date()
  assert.equal(JSON.parse(row.data).due, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
})
await check('B3 global capture window saves and the main window updates live', async () => {
  let key = await app.evaluate(`window.vertigos.capture.getShortcut()`)
  // Another program (e.g. an installed VertigOS left open) can hold the default key: switching keys must still work.
  if (!key.registered) key = await app.evaluate(`window.vertigos.capture.setShortcut('Ctrl+Alt+Shift+F8')`)
  assert.equal(key.registered, true, `global shortcut not registered: ${key.error}`)
  await app.evaluate(`window.vertigos.capture.show()`)
  let target
  for (let i = 0; i < 40 && !target; i++) { await sleep(250); target = (await pages()).find((t) => t.url.includes('#capture')) }
  assert.ok(target, 'capture window did not open')
  const cap = await connect(target)
  await cap.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Captura rápida'`)
  await cap.type('textarea[aria-label="Captura rápida"]', 'Link do concorrente para analisar')
  await cap.key('textarea[aria-label="Captura rápida"]', 'Enter')
  await cap.waitFor(`document.body.innerText.includes('Salvo na Caixa de entrada')`)
  await cap.shot('4-capture-window.png')
  cap.close()
  await app.waitFor(`document.body.innerText.includes('Caixa de entrada (2)')`)
})
await check('B4 global search finds captured text without accents', async () => {
  const hits = await app.evaluate(`window.vertigos.db.search('ninguem ve')`)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].entity, 'inbox')
})

// C: Creative Hub. Added from the dialog, an entry created from its search box, copied, then found by global search.
await check('C1 Creative Hub saves a swipe with category and tags to the database', async () => {
  await app.evaluate(`document.querySelector('button[aria-label^="Adicionar widget"]').click()`)
  await app.waitFor(`[...document.querySelectorAll('dialog button')].some(b => b.textContent.trim() === 'Adicionar')`)
  // The row's Adicionar button sits next to the widget name.
  await app.evaluate(`[...document.querySelectorAll('dialog button')].find(b => b.textContent.trim() === 'Adicionar' && b.parentElement.textContent.includes('Creative Hub')).click()`)
  await app.waitFor(`!!document.querySelector('input[aria-label="Buscar no Creative Hub"]')`)
  await app.evaluate(`[...document.querySelectorAll('button[aria-pressed]')].find(b => b.textContent.startsWith('Headlines')).click()`)
  await app.type('input[aria-label="Buscar no Creative Hub"]', 'Pare de perder vendas no checkout')
  await app.key('input[aria-label="Buscar no Creative Hub"]', 'Enter')
  await app.waitFor(`document.querySelector('input[aria-label="Título"]')?.value === 'Pare de perder vendas no checkout'`)
  await app.type('textarea[aria-label="Conteúdo"]', 'Headline para página de vendas')
  await app.type('input[placeholder="dor, curiosidade, prova social"]', 'Checkout, #Dor')
  await sleep(1200)
  const [row] = query(`SELECT data FROM records WHERE entity = 'swipes' AND deleted_at IS NULL`)
  const d = JSON.parse(row.data)
  assert.equal(d.category, 'headlines')
  assert.equal(d.content, 'Headline para página de vendas')
  assert.deepEqual(d.tags, ['checkout', 'dor'])
})
await check('C2 copy confirms; global search finds the swipe by category name', async () => {
  await app.evaluate(`document.querySelector('button[aria-label="Copiar conteúdo"]').click()`)
  await app.waitFor(`/Copiado|Não foi possível copiar/.test(document.body.innerText)`)
  assert.match(await app.evaluate(`document.body.innerText.match(/Copiado|Não foi possível copiar/)?.[0]`), /Copiado/)
  assert.equal(execSync('powershell -NoProfile -Command "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard"', { encoding: 'utf8' }).trim(), 'Headline para página de vendas')
  const hits = await app.evaluate(`window.vertigos.db.search('checkout headlines')`)
  assert.equal(hits[0]?.entity, 'swipes')
})
await app.shot('5-creative-hub.png')

// S: stability. Diagnostics report a healthy database; a manual backup is listed.
await check('S1 diagnostics: database intact, records counted, no content exposed', async () => {
  const d = await app.evaluate(`window.vertigos.diag.info()`)
  assert.equal(d.db.integrity, 'ok')
  assert.ok(d.db.counts.inbox >= 2)
  assert.ok(!JSON.stringify(d).includes('ninguém vê'), 'diagnostics leaked record text')
})
await check('S2 manual backup is created and listed', async () => {
  const name = await app.evaluate(`window.vertigos.backups.now()`)
  assert.match(name, /manual/)
  assert.ok((await app.evaluate(`window.vertigos.backups.list()`)).some((b) => b.name === name))
  assert.match(await app.evaluate(`window.vertigos.backups.restore('../../etc.db').then(() => 'ok', e => e.message)`), /não encontrado/)
})
// R: routines. Nothing that would open a window on the user's screen: only refusals, workspace switch and hotkeys.
await check('R1 routine reports each failed step and switches workspace', async () => {
  const bat = path.join(dataDir, 'tool.bat'); fs.writeFileSync(bat, 'echo hi')
  const r = await app.evaluate(`window.vertigos.db.upsert('routines', { name: 'Edição', workspaceId: 'work', actions: [
    { id: 'a', kind: 'folder', target: ${JSON.stringify(path.join(dataDir, 'nao-existe'))} },
    { id: 'b', kind: 'file', target: ${JSON.stringify(bat)} },
    { id: 'c', kind: 'app', target: 'relativo.exe' },
  ] })`)
  const res = await app.evaluate(`window.vertigos.routines.run('${r.id}')`)
  assert.deepEqual(res.results.map((x) => x.ok), [false, false, false])
  assert.match(res.results[0].error, /Não encontrado/)
  assert.match(res.results[1].error, /Script autorizado/)
  assert.match(res.results[2].error, /completo/)
  assert.equal(res.workspaceId, 'work')
})
await check('R2 routine hotkeys register; one clashing with the capture key is reported', async () => {
  const ok = await app.evaluate(`window.vertigos.db.upsert('routines', { name: 'Atalho', hotkey: 'Control+Alt+Shift+F9' })`)
  const cap = (await app.evaluate(`window.vertigos.capture.getShortcut()`)).accelerator
  const bad = await app.evaluate(`window.vertigos.db.upsert('routines', { name: 'Choque', hotkey: '${cap}' })`)
  const keys = await app.evaluate(`window.vertigos.routines.keys()`)
  assert.equal(keys[ok.id]?.error, undefined)
  assert.match(keys[bad.id]?.error ?? '', /Já usado/)
})
await app.shot('2-home.png')
await app.quit()

// E: close and reopen: everything is still there.
app = await launch()
await check('E1 reopen restores layout, text and records', async () => {
  await app.waitFor(`document.querySelector('textarea')?.value === 'ideia: hook de 3 segundos'`)
  await app.waitFor(`document.body.innerText.includes('Caixa de entrada (2)')`)
  assert.equal(query(`SELECT count(*) n FROM records WHERE entity = 'swipes' AND deleted_at IS NULL`)[0].n, 1)
})
await check('E2 window bounds were saved on close', async () => assert.ok(JSON.parse(fs.readFileSync(path.join(dataDir, 'window.json'), 'utf8')).bounds))
await app.quit()

// F: the database file is destroyed; the app comes back from the daily backup and says so.
for (const ext of ['', '-wal', '-shm']) fs.rmSync(dbFile + ext, { force: true })
fs.writeFileSync(dbFile, Buffer.alloc(8192, 7))
app = await launch()
await check('F1 damaged database recovers from the backup and tells the user', async () => {
  await app.waitFor(`document.body.innerText.includes('Recuperamos seus dados do backup')`)
  await app.waitFor(`document.querySelector('textarea')?.value === 'ideia: hook de 3 segundos'`)
  assert.ok(fs.readdirSync(dataDir).some((f) => f.includes('corrupt')))
})
await app.shot('3-recovered.png')
await app.quit()

console.log(results.join('\n'))
fs.rmSync(dataDir, { recursive: true, force: true })
