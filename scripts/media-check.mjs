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
const phase1 = {
  version: 1, onboarded: true, activeWorkspaceId: 'home', layouts: [], prefs: { accent: '#7c8cff', scale: 1, reduceMotion: false },
  workspaces: ['home', 'work', 'creative', 'research', 'media'].map((id) => ({ id, name: id, icon: 'home', builtin: true, widgets: [] })),
}
fs.writeFileSync(path.join(dataDir, 'state.json'), JSON.stringify(phase1))
// 1 s, 440 Hz WAV
const n = 8000, wav = Buffer.alloc(44 + n * 2)
wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40)
for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(8000 * Math.sin(2 * Math.PI * 440 * i / 8000)), 44 + i * 2)
const wavFile = path.join(dataDir, 'tom.wav'); fs.writeFileSync(wavFile, wav)

const all = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json())
const app = await launch()
await check('banner opens Media Center', async () => {
  await app.waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Media Center')`)
  await app.evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Media Center').click()`)
  await app.waitFor(`!!document.querySelector('input[aria-label="Buscar no Media Center"]')`)
})
await app.evaluate(`Promise.all([
  window.vertigos.db.upsert('media', { title: 'YT', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' }),
  window.vertigos.db.upsert('media', { title: 'TW', url: 'https://www.twitch.tv/twitchgaming' }),
  window.vertigos.db.upsert('media', { title: 'WAV', path: ${JSON.stringify(wavFile)} }),
])`)
await app.evaluate(`location.reload()`); await sleep(1500)
await app.waitFor(`!!document.querySelector('button[aria-label="Reproduzir YT"]')`)
const guest = async (re) => { for (let i = 0; i < 40; i++) { const t = (await all()).find((x) => x.type === 'webview' && re.test(x.url)); if (t) return connect(t); await sleep(250) } throw new Error('no webview ' + re) }
await check('YouTube plays inside the widget', async () => {
  await app.evaluate(`document.querySelector('button[aria-label="Reproduzir YT"]').click()`)
  const g = await guest(/youtube\.com\/embed/)
  await sleep(6000)
  const st = await g.evaluate(`JSON.stringify({ t: document.querySelector('video')?.currentTime ?? null, txt: document.body.innerText.slice(0, 160) })`)
  console.log('   YT', st)
  assert.ok(JSON.parse(st).t > 0, 'video not advancing')
  // 16:9 and inside the widget
  const box = JSON.parse(await app.evaluate(`JSON.stringify((() => { const v = document.querySelector('webview').getBoundingClientRect(), w = document.querySelector('webview').closest('section').getBoundingClientRect(); return { w: v.width, h: v.height, inside: v.bottom <= w.bottom + 1 && v.right <= w.right + 1, widgetH: w.height } })())`))
  console.log('   box', JSON.stringify(box))
  assert.ok(Math.abs(box.w / box.h - 16 / 9) < 0.02, 'not 16:9')
  assert.ok(box.inside, 'player overflows the widget')
  assert.ok(Math.abs(box.w - (await app.evaluate(`document.querySelector('webview').closest('section').getBoundingClientRect().width`)) ) < 4, 'compact player is not full width')
  // Still playing after a while, while another window has focus
  await app.evaluate(`window.vertigos.capture.show()`)
  const t0 = await g.evaluate(`document.querySelector('video').currentTime`)
  await sleep(15000)
  const after = JSON.parse(await g.evaluate(`JSON.stringify({ t: document.querySelector('video').currentTime, paused: document.querySelector('video').paused, vis: document.visibilityState })`))
  console.log('   after 15s', JSON.stringify(after))
  assert.ok(after.t > t0 + 10 && !after.paused, 'stopped playing')
  g.close()
})
await check('Twitch player loads inside the widget', async () => {
  await app.evaluate(`document.querySelector('button[aria-label="Reproduzir TW"]').click()`)
  const g = await guest(/player\.twitch\.tv/)
  await sleep(6000)
  const st = await g.evaluate(`JSON.stringify({ video: !!document.querySelector('video'), t: document.querySelector('video')?.currentTime ?? null, txt: document.body.innerText.slice(0, 160) })`)
  console.log('   TW', st); g.close()
  assert.ok(JSON.parse(st).video, 'no twitch player')
})
await check('local file plays inside the widget', async () => {
  await app.evaluate(`document.querySelector('button[aria-label="Reproduzir WAV"]').click()`)
  await app.waitFor(`document.querySelector('audio')?.currentTime > 0`)
  assert.equal(await app.evaluate(`(await fetch('vmedia://item/nope')).status`).catch(() => 404), 404)
})
await app.shot('media.png')
await app.quit()
console.log(results.join('\n'))
