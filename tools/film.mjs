// Films both characters for the public site, from the 3D models of the local one.
//   bun run dev, then: node tools/film.mjs [filter]     e.g. node tools/film.mjs firefly/Wave
// Needs Edge or Chrome. Set BROWSER to its path if it is not found.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'film')
const LIST = join(ROOT, 'src', 'config', 'film.json')
const only = process.argv[2] ?? ''

// az, dist, y and ty repeat the shots in src/config/shots.ts and story.ts. ppm is pixels per metre.
const V = (slot, pose, scene, az, dist, y, ty, mix, ppm) => ({ slot, pose: `Idle ${pose}`, scene, az, dist, y, ty, mix, ppm })
const FIREFLY = ['Reaching', 'At Ease', 'Wave', 'Shy', 'Heartfelt', 'Stargazing', 'Twirl']
const SAM = ['Guard', 'Combat Stance', 'Strike', 'Launch', 'Proud', 'Vow', 'Kneel']
const any = [
  ...FIREFLY.map((p) => V('firefly', p, 'any', 0.15, 5.4, 1.1, 1.08, 0, 460)),
  ...SAM.map((p) => V('sam', p, 'any', 0.15, 7, 1.1, 1.3, 1, 340)),
]
const loops = [
  V('firefly', 'Reaching', '0:0', 0.22, 4.5, 1, 0.98, 0, 500),
  V('firefly', 'At Ease', '1:0', -0.35, 3.5, 1.15, 0.95, 0, 600),
  V('firefly', 'At Ease', '1:1', 0.3, 1.75, 1.5, 1.42, 0, 820),
  V('firefly', 'At Ease', '1:2', -0.95, 2.7, 1, 1.1, 0.12, 720),
  V('firefly', 'Reaching', '3:0', -0.2, 6.6, 1, 1.12, 0, 400),
  V('firefly', 'Stargazing', '4:1', -0.5, 3.4, 1.9, 0.95, 0.85, 600),
  V('firefly', 'Stargazing', '4:4', 0.45, 2.3, 1.45, 1.3, 0.2, 780),
  V('firefly', 'Stargazing', '4:5', -0.2, 5.4, 0.8, 1.15, 0, 440),
  V('firefly', 'At Ease', '6:0', -0.25, 6.4, 0.55, 1.35, 0, 400),
  V('sam', 'Combat Stance', '2:0', -0.32, 6.5, 0.5, 1.08, 1, 400),
  V('sam', 'Guard', '3:0', 0.2, 6.6, 1, 1.12, 0, 400),
  V('sam', 'Launch', '4:0', 0.6, 7.4, 0.4, 1.7, 1, 340),
  V('sam', 'Launch', '4:2', 0.2, 3.1, 1.7, 1.9, 1, 560),
  V('sam', 'Launch', '4:3', -0.8, 5.2, 1, 1.3, 0.55, 420),
  ...any,
]
const jobs = [...loops.map((v) => ['loop', v]), ...any.map((v) => ['turn', { ...v, scene: 'turn' }])]
const idOf = (v) => `${v.slot}/${v.pose.slice(5)}/${v.scene}`
const fileOf = (kind, v) => `${idOf(v).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${kind === 'loop' ? 'mp4' : 'webp'}`

const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium', '/usr/bin/google-chrome-stable'].find((p) => p && existsSync(p))
if (!exe) throw new Error('No browser found. Set BROWSER to the path of Edge or Chrome.')
const profile = mkdtempSync(join(tmpdir(), 'film-'))
const port = 9400 + Math.floor(Math.random() * 400)
const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1000,800', '--no-first-run', '--enable-gpu', 'about:blank'], { stdio: 'ignore' })
const nap = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  let page
  for (let i = 0; i < 60 && !page; i++) { await nap(250); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null) }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let n = 0
  const wait = new Map()
  ws.onmessage = (m) => { const d = JSON.parse(m.data); wait.get(d.id)?.(d); wait.delete(d.id) }
  const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })) })
  const js = async (code) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true })
    const bad = r.error ?? r.result.exceptionDetails
    if (bad) throw new Error(bad.exception?.description ?? bad.message ?? bad.text)
    return r.result.result.value
  }
  await send('Page.enable')
  await send('Page.navigate', { url: process.env.SITE ?? 'http://localhost:5188/' })
  await nap(3000)
  await js(`const nap=ms=>new Promise(r=>setTimeout(r,ms)); const u=n=>performance.getEntriesByType('resource').map(e=>e.name).find(x=>x.includes(n));
    const {useStore}=await import(u('useCharacterState.ts')); const {ensureModel}=await import(u('assetRegistry.ts')); void ensureModel('sam');
    for(let i=0;i<120;i++){ const m=useStore.getState().models; if(m.firefly.status==='ready'&&m.sam.status==='ready') break; await nap(250) }
    await nap(2500); window.film=await import('/tools/film-page.js')`)
  mkdirSync(OUT, { recursive: true })
  const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : { loops: {}, turns: {} }
  for (const [kind, v] of jobs) {
    if (!idOf(v).includes(only)) continue
    const t = Date.now()
    const { data, entry } = await js(`return film.${kind}(${JSON.stringify(v)})`)
    const file = fileOf(kind, v)
    const bytes = Buffer.from(data, 'base64')
    writeFileSync(join(OUT, file), bytes)
    const key = `${v.slot}|${v.pose}${kind === 'loop' ? `|${v.scene}` : ''}`
    list[`${kind}s`][key] = { file, ...entry }
    writeFileSync(LIST, JSON.stringify(list).replace(/("[a-z]+\|)/g, '\n$1') + '\n')
    console.log(`${file}  ${entry.size.join('x')}  ${(bytes.length / 1e6).toFixed(2)} MB  ${((Date.now() - t) / 1000).toFixed(1)}s`)
  }
  await send('Browser.close')
} finally {
  proc.kill()
  await nap(500)
  try { rmSync(profile, { recursive: true, force: true }) } catch { /* The browser can hold on to it for a moment. */ }
}
