// Playback cost test on the built app: plays a video in each scenario and fails past the limits below.
// node scripts/perf.mjs <exe> [url]. Runs a test copy with its own data beside any installed VertigOS.
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Limits per scenario (30 s of playback). Dropped frames are counted by the video itself.
const LIMIT = { droppedPct: 1, cpuPctMachine: 6, memMB: 1100, heavyMemMB: 1500 }
const PORT = 9363
const [exe, url = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'] = process.argv.slice(2)
if (!exe) { console.error('uso: node scripts/perf.mjs <vertigos.exe> [url]'); process.exit(2) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const json = (p) => fetch(`http://127.0.0.1:${PORT}${p}`).then((r) => r.json())

async function connect(t) {
  const ws = new WebSocket(t.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0; const pend = new Map()
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pend.get(d.id)?.(d); pend.delete(d.id) }
  const send = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value
  return { ev, close: () => ws.close() }
}
// CPU seconds and memory of the app's process tree (the app, its WebView2 and helpers).
function tree(root) {
  const all = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,KernelModeTime,UserModeTime,WorkingSetSize | ConvertTo-Json -Compress'], { encoding: 'utf8', maxBuffer: 64 << 20 }))
  const mine = new Set([root]); let grew = true
  while (grew) { grew = false; for (const p of all) if (!mine.has(p.ProcessId) && mine.has(p.ParentProcessId)) { mine.add(p.ProcessId); grew = true } }
  const ps = all.filter((p) => mine.has(p.ProcessId))
  return { cpu: ps.reduce((s, p) => s + (+p.KernelModeTime + +p.UserModeTime) / 1e7, 0), mem: ps.reduce((s, p) => s + +p.WorkingSetSize, 0) / 2 ** 20, names: ps.map((p) => p.Name) }
}

async function scenario(name, setup) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vertigos-perf-'))
  const proc = spawn(exe, [], { env: { ...process.env, VERTIGOS_USER_DATA: dataDir, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: 'ignore' })
  try {
    let t
    for (let i = 0; i < 80 && !t; i++) { await sleep(250); try { t = (await json('/json')).find((p) => p.type === 'page' && /^https?:\/\/tauri\.localhost\/(index\.html)?$/.test(p.url)) } catch {} }
    if (!t) throw new Error('a janela não abriu')
    const app = await connect(t)
    await sleep(2000)
    await app.ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Pular')?.click()`)
    await sleep(1000)
    if (setup.state) {
      await app.ev(`(async () => { const I = window.__TAURI_INTERNALS__.invoke; const st = (await I('store_load')).state; (${setup.state})(st); await I('store_save', { state: st }); location.reload() })()`).catch(() => {})
      await sleep(10000)
    }
    await app.ev(`window.__TAURI_INTERNALS__.invoke('db_upsert', { entity: 'media', rec: { title: 'perf', url: ${JSON.stringify(url)} } })`)
    await app.ev(`[...document.querySelectorAll('[role=tab]')].find(b => b.textContent.includes('Mídia')).click()`)
    await sleep(1500)
    await app.ev(`document.querySelector('[aria-label="Reproduzir perf"]').click()`)
    await sleep(1000)
    if (setup.after) await app.ev(setup.after)
    await sleep(8000)
    const frame = (await json('/json')).find((p) => p.type === 'iframe' && /youtube|twitch|kick/.test(p.url))
    if (!frame) throw new Error('o player não abriu')
    const pl = await connect(frame)
    const q = `(() => { const v = document.querySelector('video'); if (!v) return null; if (v.paused) { v.muted = true; v.play() } const p = v.getVideoPlaybackQuality(); return { w: v.videoWidth, h: v.videoHeight, total: p.totalVideoFrames, dropped: p.droppedVideoFrames } })()`
    await pl.ev(q); await sleep(3000)
    const a = await pl.ev(q), c0 = tree(proc.pid), t0 = Date.now()
    await sleep(30000)
    const b = await pl.ev(q), c1 = tree(proc.pid), secs = (Date.now() - t0) / 1000
    pl.close()
    const frames = b.total - a.total, dropped = b.dropped - a.dropped
    const r = { name, res: `${b.w}x${b.h}`, frames, droppedPct: +(dropped / Math.max(1, frames) * 100).toFixed(2), cpuPctMachine: +((c1.cpu - c0.cpu) / secs / os.cpus().length * 100).toFixed(1), memMB: Math.round(c1.mem) }
    const memLimit = setup.heavy ? LIMIT.heavyMemMB : LIMIT.memMB
    r.fail = [frames < 100 && 'o vídeo não andou', r.droppedPct > LIMIT.droppedPct && 'quadros perdidos', r.cpuPctMachine > LIMIT.cpuPctMachine && 'CPU', r.memMB > memLimit && 'memória'].filter(Boolean)
    const exited = new Promise((res) => proc.once('exit', res)); const k = setTimeout(() => proc.kill(), 8000)
    app.ev(`window.__TAURI_INTERNALS__.invoke('win_close')`).catch(() => {}); await exited; clearTimeout(k); app.close()
    return r
  } catch (e) {
    proc.kill()
    return { name, fail: [String(e.message ?? e)] }
  }
}

const mk = `(type, x, y, w, h) => ({ id: type + 'p', type, x, y, w, h, collapsed: false, hidden: false, settings: {} })`
const results = [
  await scenario('widget', {}),
  await scenario('foco', { after: `document.querySelector('[aria-label="Focar neste widget"]').click()` }),
  await scenario('ajustes', { after: `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'L', code: 'KeyL', ctrlKey: true, shiftKey: true, bubbles: true }))` }),
  await scenario('janela', { after: `document.querySelector('[aria-label="Abrir em janela independente (fica por cima)"]').click()` }),
  await scenario('pesado', { heavy: true, state: `(st) => { const mk = ${mk}; st.prefs.removed = []; st.workspaces.find(w => w.id === 'media').widgets = [mk('media', 0, 0, 4, 12), mk('music', 0, 12, 2, 4), mk('system', 2, 12, 2, 4), mk('clock', 0, 16, 2, 3), mk('timer', 2, 16, 2, 3)]; st.workspaces.push({ id: 'msg', name: 'Msg', icon: 'layout', builtin: false, widgets: [mk('whatsapp', 0, 0, 2, 12), mk('telegram', 2, 0, 2, 12)] }); st.activeWorkspaceId = 'msg' }` }),
]
for (const r of results) console.log(`${r.fail.length ? 'FAIL' : 'PASS'} ${r.name}`, JSON.stringify({ ...r, name: undefined, fail: r.fail.length ? r.fail : undefined }))
process.exit(results.some((r) => r.fail.length) ? 1 : 0)
