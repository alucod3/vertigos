// End-to-end check of the built desktop app (Rust/Tauri): launches it against a temp data folder, drives the
// WebView2 page over the DevTools protocol, and checks isolation, scratchpad conversion, own collections,
// persistence, capture and recovery.
// Run after `npx tauri build --debug --no-bundle`:  node scripts/smoke.mjs [exe] [screenshot-dir]
// (llvm-mingw builds land in src-tauri/target/x86_64-pc-windows-gnullvm/debug/vertigos.exe: pass that path.)
import { execSync, spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const PORT = 9333
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vertigos-smoke-'))
const dbFile = path.join(dataDir, 'vertigos.db')
const exe = process.argv[2] ?? 'src-tauri/target/debug/vertigos.exe'
const shotDir = process.argv[3]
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
    const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), sleep(15000).then(() => { throw new Error(`no answer: ${expression.slice(0, 80)}`) })])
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
  const proc = spawn(exe, [], { env: { ...process.env, VERTIGOS_USER_DATA: dataDir, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: 'ignore' })
  let target
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250)
    try { target = (await pages()).find((t) => /^https?:\/\/tauri\.localhost/.test(t.url) && !t.url.includes('#')) } catch {}
  }
  assert.ok(target, 'window never appeared')
  const page = await connect(target)
  // Closes like the user does (title-bar button), so the close path saves too; killed only if it hangs.
  page.quit = async () => {
    const exited = new Promise((r) => proc.once('exit', r))
    const t = setTimeout(() => proc.kill(), 8000)
    page.evaluate(`window.__TAURI_INTERNALS__.invoke('win_close')`).catch(() => {}) // never answers: the page is gone
    await exited; clearTimeout(t); page.close(); await sleep(1500)
  }
  return page
}

// The page's bridge calls these Rust commands; errors arrive as strings.
const V = (cmd, args = {}) => `window.__TAURI_INTERNALS__.invoke('${cmd}', ${JSON.stringify(args)})`
const Err = (call, ok = 'ok') => `${call}.then(() => '${ok}', e => String(e))`

const results = []
const check = async (name, fn) => {
  try { await fn(); results.push(`PASS ${name}`) } catch (e) { results.push(`FAIL ${name}: ${e.message}`); process.exitCode = 1 }
  console.log(results.at(-1))
}

/** Writes the saved layout state directly, as if an older version had left it. */
function writeState(state) {
  const db = new DatabaseSync(dbFile)
  try { db.prepare(`INSERT INTO kv (key, value, updated_at) VALUES ('app_state', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(state), Date.now()) } finally { db.close() }
}
const savedState = () => JSON.parse(query(`SELECT value FROM kv WHERE key = 'app_state'`)[0].value)
const PAD_TEXT = 'ideia: hook de 3 segundos'

// K: a 0.4 user with a "Bloco temporário" updates. Its text must become a note, and only then the widget goes.
let app = await launch() // first start creates the database
await app.quit()
writeState({
  version: 1, onboarded: true, activeWorkspaceId: 'home', layouts: [],
  prefs: { accent: '#7c8cff', scale: 1, reduceMotion: false, fit: true, theme: 'dark', removed: [] },
  workspaces: ['home', 'work', 'creative', 'research', 'media'].map((id) => ({
    id, name: id, icon: 'home', builtin: true,
    widgets: id === 'home' ? [{ id: 'pad1', type: 'scratchpad', title: 'Ideias', size: 'fill', span: 2, collapsed: false, hidden: false, settings: { text: PAD_TEXT } }] : [],
  })),
})
app = await launch()
await check('K1 scratchpad text becomes a note on the next start and the widget is removed', async () => {
  await app.waitFor(`document.body.innerText.includes('agora é uma nota')`)
  const notes = query(`SELECT data FROM records WHERE entity = 'notes' AND deleted_at IS NULL`).map((r) => JSON.parse(r.data))
  assert.deepEqual(notes.map((n) => [n.title, n.body]), [['Ideias', PAD_TEXT]])
  await sleep(1000) // the state save is debounced
  assert.ok(!JSON.stringify(savedState()).includes('scratchpad'), 'scratchpad still in the saved state')
})
await check('W1 own collection w.<id>: saves, lists, searches, trash and back; bad names refused', async () => {
  const rec = await app.evaluate(V('db_upsert', { entity: 'w.smoke', rec: { title: 't', data: { a: 1 }, extra: 'x' } }))
  assert.match(rec.id, /^wd_/)
  const [row] = query(`SELECT data FROM records WHERE entity = 'w.smoke' AND id = ?`, rec.id)
  assert.deepEqual(JSON.parse(row.data).data, { a: 1 })
  assert.equal(JSON.parse(row.data).extra, undefined, 'extra field kept')
  assert.equal((await app.evaluate(V('db_list', { entity: 'w.smoke' }))).length, 1)
  const hits = await app.evaluate(V('db_search', { q: 't' }))
  assert.ok(hits.some((h) => h.entity === 'w.smoke' && h.id === rec.id), JSON.stringify(hits))
  await app.evaluate(V('db_remove', { entity: 'w.smoke', id: rec.id }))
  assert.equal((await app.evaluate(V('db_list', { entity: 'w.smoke' }))).length, 0)
  await app.evaluate(V('db_restore', { entity: 'w.smoke', id: rec.id }))
  assert.equal((await app.evaluate(V('db_list', { entity: 'w.smoke' }))).length, 1)
  for (const entity of ['w.Smoke', 'w.', 'w.a', 'x.smoke', 'w.smoke/../x']) {
    const err = await app.evaluate(Err(V('db_upsert', { entity, rec: { title: 't', data: {} } })))
    assert.notEqual(err, 'ok', `${entity} accepted`)
    assert.match(err, /[a-zà-ú]{4,}/i, `${entity}: unreadable error ${err}`)
  }
  assert.notEqual(await app.evaluate(Err(V('db_upsert', { entity: 'w.smoke', rec: { title: 'sem data' } }))), 'ok', 'missing data accepted')
  await app.evaluate(V('db_remove', { entity: 'w.smoke', id: rec.id }))
})
await check('A2 renderer is isolated (no Node, only the bridge)', async () => {
  assert.equal(await app.evaluate(`typeof require + '|' + typeof process`), 'undefined|undefined')
  assert.equal(await app.evaluate(`typeof window.__TAURI_INTERNALS__.invoke`), 'function')
})
await check('A3 CSP blocks inline code and outside connections', async () => {
  // DevTools may eval; a script the page itself injects may not run.
  assert.equal(await app.evaluate(`new Promise((r) => { window.__csp = 'blocked'; const s = document.createElement('script'); s.textContent = 'window.__csp = "ran"'; document.head.append(s); setTimeout(() => r(window.__csp), 300) })`), 'blocked')
  assert.equal(await app.evaluate(`fetch('https://example.com').then(() => 'fetched', () => 'blocked')`), 'blocked')
})
await check('A5 IPC rejects invalid state and unknown record types', async () => {
  assert.match(await app.evaluate(Err(V('store_save', { state: [1] }))), /inválido/)
  assert.match(await app.evaluate(Err(V('db_upsert', { entity: 'users', rec: { name: 'x' } }))), /desconhecido/)
  assert.match(await app.evaluate(Err(V('db_upsert', { entity: 'tasks', rec: { title: 'x', priority: 'DROP' } }))), /número/)
})
await check('A6 IPC rejects non-http links', async () => assert.match(await app.evaluate(Err(V('open_external', { url: 'file:///C:/Windows/System32/calc.exe' }))), /http/))

// D: Quick Access never runs scripts and reports broken targets. Nothing is actually opened on screen.
const script = path.join(dataDir, 'evil.bat')
fs.writeFileSync(script, 'echo hi')
await check('D1 scripts are refused, missing paths are reported, valid folders pass the check', async () => {
  const ids = await app.evaluate(`Promise.all([
    ${V('db_upsert', { entity: 'shortcuts', rec: { name: 'script', kind: 'file', target: script } })},
    ${V('db_upsert', { entity: 'shortcuts', rec: { name: 'sumiu', kind: 'folder', target: 'C:\\nao\\existe\\mais' } })},
    ${V('db_upsert', { entity: 'shortcuts', rec: { name: 'dados', kind: 'folder', target: dataDir } })},
  ]).then(r => r.map(x => x.id))`)
  assert.match((await app.evaluate(V('shortcut_open', { id: ids[0] }))).error, /Scripts/)
  assert.match((await app.evaluate(V('shortcut_open', { id: ids[1] }))).error, /Não encontrado/)
  const report = await app.evaluate(V('shortcut_check'))
  assert.equal(report[ids[2]], null)
  assert.match(report[ids[1]], /Não encontrado/)
  // A shortcut id is the only thing the page can pass: a path is not accepted as an id.
  assert.match(await app.evaluate(Err(V('shortcut_open', { id: script }), 'opened')), /não encontrado/i)
  for (const id of ids) await app.evaluate(V('db_remove', { entity: 'shortcuts', id }))
})

// B: capture from the widget, then from the global capture window; the main window sees it without reload.
await check('B1 capture widget saves to the inbox in the database', async () => {
  // Add the capture widget through the same command the palette uses.
  await app.evaluate(`document.querySelector('button[aria-label^="Adicionar widget"]').click()`)
  await app.waitFor(`[...document.querySelectorAll('dialog button')].some(b => b.textContent.trim() === 'Adicionar')`)
  await app.evaluate(`[...document.querySelectorAll('dialog button')].find(b => b.textContent.trim() === 'Adicionar' && b.parentElement.textContent.includes('Captura rápida')).click()`)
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
  let key = await app.evaluate(V('capture_get_shortcut'))
  // Another program (e.g. an installed VertigOS left open) can hold the default key: switching keys must still work.
  if (!key.registered) key = await app.evaluate(V('capture_set_shortcut', { accel: 'Ctrl+Alt+Shift+F8' }))
  assert.equal(key.registered, true, `global shortcut not registered: ${key.error}`)
  await app.evaluate(V('capture_show'))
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
  const hits = await app.evaluate(V('db_search', { q: 'ninguem ve' }))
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
  const hits = await app.evaluate(V('db_search', { q: 'checkout headlines' }))
  assert.equal(hits[0]?.entity, 'swipes')
})
await app.shot('5-creative-hub.png')

// S: stability. Diagnostics report a healthy database; a manual backup is listed.
await check('S1 diagnostics: database intact, records counted, no content exposed', async () => {
  const d = await app.evaluate(V('diag_info'))
  assert.equal(d.db.integrity, 'ok')
  assert.ok(d.db.counts.inbox >= 2)
  assert.ok(!JSON.stringify(d).includes('ninguém vê'), 'diagnostics leaked record text')
})
await check('S2 manual backup is created and listed', async () => {
  const name = await app.evaluate(V('backup_now'))
  assert.match(name, /manual/)
  assert.ok((await app.evaluate(V('backup_list'))).some((b) => b.name === name))
  assert.match(await app.evaluate(Err(V('backup_restore', { name: '../../etc.db' }))), /não encontrado/)
})
// R: routines. Nothing that would open a window on the user's screen: only refusals, workspace switch and hotkeys.
await check('R1 routine reports each failed step and switches workspace', async () => {
  const bat = path.join(dataDir, 'tool.bat'); fs.writeFileSync(bat, 'echo hi')
  const r = await app.evaluate(V('db_upsert', { entity: 'routines', rec: { name: 'Edição', workspaceId: 'work', actions: [
    { id: 'a', kind: 'folder', target: path.join(dataDir, 'nao-existe') },
    { id: 'b', kind: 'file', target: bat },
    { id: 'c', kind: 'app', target: 'relativo.exe' },
  ] } }))
  const res = await app.evaluate(V('routine_run', { id: r.id }))
  assert.deepEqual(res.results.map((x) => x.ok), [false, false, false])
  assert.match(res.results[0].error, /Não encontrado/)
  assert.match(res.results[1].error, /Script autorizado/)
  assert.match(res.results[2].error, /completo/)
  assert.equal(res.workspaceId, 'work')
})
// M: widget menus. Grid items are moved with CSS transforms; a menu drawn inside one landed far from its button (BUG-004).
await check('M1 every widget menu opens next to its button, inside the window', async () => {
  const n = await app.evaluate(`document.querySelectorAll('button[aria-label^="Opções de"]').length`)
  assert.ok(n >= 2, `only ${n} widgets on screen`)
  for (let k = 0; k < n; k++) {
    const r = await app.evaluate(`(async () => {
      const b = document.querySelectorAll('button[aria-label^="Opções de"]')[${k}]
      b.scrollIntoView({ block: 'center' }); b.click(); await new Promise((r) => setTimeout(r, 200))
      const m = document.querySelector('[role=menu]'), br = b.getBoundingClientRect(), mr = m?.getBoundingClientRect()
      document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); await new Promise((r) => setTimeout(r, 100))
      return mr ? { label: b.getAttribute('aria-label'), gap: Math.round(Math.min(Math.abs(mr.top - br.bottom), Math.abs(br.top - mr.bottom))), inside: mr.top >= 0 && mr.bottom <= innerHeight } : null
    })()`)
    assert.ok(r && r.gap <= 8 && r.inside, JSON.stringify(r))
  }
})
await check('R2 routine hotkeys register; one clashing with the capture key is reported', async () => {
  const ok = await app.evaluate(V('db_upsert', { entity: 'routines', rec: { name: 'Atalho', hotkey: 'Control+Alt+Shift+F9' } }))
  const cap = (await app.evaluate(V('capture_get_shortcut'))).accelerator
  const bad = await app.evaluate(V('db_upsert', { entity: 'routines', rec: { name: 'Choque', hotkey: cap } }))
  const keys = await app.evaluate(V('routine_keys'))
  assert.equal(keys[ok.id]?.error, undefined)
  assert.match(keys[bad.id]?.error ?? '', /Já usado/)
})
await app.shot('2-home.png')
await app.quit()

// E: close and reopen: everything is still there.
app = await launch()
await check('E1 reopen restores layout and records; the scratchpad note is not made twice', async () => {
  await app.waitFor(`document.body.innerText.includes('Caixa de entrada (2)')`)
  assert.equal(query(`SELECT count(*) n FROM records WHERE entity = 'swipes' AND deleted_at IS NULL`)[0].n, 1)
  assert.equal(query(`SELECT count(*) n FROM records WHERE entity = 'notes' AND deleted_at IS NULL`)[0].n, 1)
})
await check('E2 window bounds were saved on close', async () => assert.ok(JSON.parse(query(`SELECT value FROM kv WHERE key = 'window_state'`)[0].value).bounds))
await app.quit()

// F: the database file is destroyed; the app comes back from the daily backup and says so.
for (const ext of ['', '-wal', '-shm']) fs.rmSync(dbFile + ext, { force: true })
fs.writeFileSync(dbFile, Buffer.alloc(8192, 7))
app = await launch()
await check('F1 damaged database recovers from the backup and tells the user', async () => {
  await app.waitFor(`document.body.innerText.includes('Recuperamos seus dados do backup')`)
  // The newest backup (S2, manual) wins over today's daily one: inbox, swipe and the converted note are all back.
  await app.waitFor(`document.body.innerText.includes('Caixa de entrada (2)')`)
  assert.match(query(`SELECT data FROM records WHERE entity = 'notes' AND deleted_at IS NULL`)[0]?.data ?? '', /hook de 3 segundos/)
  assert.equal(query(`SELECT count(*) n FROM records WHERE entity = 'swipes' AND deleted_at IS NULL`)[0].n, 1)
  assert.ok(fs.readdirSync(dataDir).some((f) => f.includes('corrupt')))
})
await app.shot('3-recovered.png')
await app.quit()

console.log(`${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`)
fs.rmSync(dataDir, { recursive: true, force: true })
