// Firefly's face controls, as vertex offsets. Positions are in site units (1.7 tall) and suit this one model.
//   node tools/face.mjs <in.glb> <preview.png>   draws every expression, without writing a model
import { pathToFileURL } from 'node:url'
import * as THREE from 'three'
import { loadParts, readGlb, render, sheet, textures } from './glb.mjs'
import { ss } from './rigger.mjs'

export const CONTROLS = ['blinkLeft', 'blinkRight', 'joyLeft', 'joyRight', 'wide', 'browUp', 'browTilt', 'smile', 'open', 'round']

// Eyelid edges from the inner corner outwards: [x, y, z]. TOP is the upper rim of the lashes.
const UPPER = [[0.0227, 1.539, 0.1933], [0.0231, 1.5439, 0.1944], [0.0246, 1.5447, 0.1939], [0.0278, 1.5463, 0.1932], [0.0312, 1.5478, 0.1925], [0.0357, 1.5487, 0.1918], [0.0399, 1.5487, 0.1909], [0.0436, 1.5482, 0.1896], [0.0473, 1.547, 0.188], [0.05, 1.5456, 0.1866], [0.0524, 1.544, 0.185], [0.0549, 1.5422, 0.1833], [0.0567, 1.5407, 0.1819], [0.0582, 1.5393, 0.1805]]
const LOWER = [[0.0227, 1.539, 0.1933], [0.023, 1.5363, 0.1929], [0.024, 1.5331, 0.1924], [0.0255, 1.5302, 0.1918], [0.0279, 1.5266, 0.1909], [0.031, 1.5258, 0.19], [0.0357, 1.5253, 0.1883], [0.0397, 1.5251, 0.1869], [0.0441, 1.5253, 0.1848], [0.0499, 1.5258, 0.1815], [0.0516, 1.527, 0.1807], [0.0534, 1.5288, 0.18], [0.0553, 1.5319, 0.1799], [0.0565, 1.5342, 0.1798], [0.0574, 1.5367, 0.1799], [0.0582, 1.5393, 0.1805]]
const TOP = [[0.02, 1.5469], [0.0259, 1.5504], [0.0304, 1.5528], [0.0353, 1.5544], [0.0403, 1.5545], [0.0449, 1.5535], [0.0492, 1.5518], [0.0525, 1.55], [0.0553, 1.5484], [0.0578, 1.5467], [0.0601, 1.545], [0.0631, 1.5425], [0.067, 1.5396]]
const along = (line, x, k) => {
  if (x <= line[0][0]) return line[0][k]
  for (let i = 1; i < line.length; i++) if (x <= line[i][0]) { const [a, b] = [line[i - 1], line[i]]; return a[k] + ((b[k] - a[k]) * (x - a[0])) / (b[0] - a[0]) }
  return line.at(-1)[k]
}
const IN = 0.0227, OUT = 0.0582, MID = (IN + OUT) / 2
const arc = (x) => ((x - MID) / (OUT - MID)) ** 2
/** Where the lids meet: a soft bowl for a blink, an arch for a laugh. */
const MEET = { blink: (x) => 1.5262 + 0.0085 * arc(x), joy: (x) => 1.5425 - (x < MID ? 0.0085 : 0.0125) * arc(x) }

function lids(x, y, lash, how) {
  const ax = Math.abs(x), c = Math.min(OUT, Math.max(IN, ax)), reach = lash ? 1 : Math.exp(-(((ax - c) / 0.007) ** 2))
  const [ux, uz, lx, lz, top, meet] = [along(UPPER, c, 1), along(UPPER, c, 2), along(LOWER, c, 1), along(LOWER, c, 2), along(TOP, ax, 1), MEET[how](c)]
  const front = lz + (uz - lz) * Math.min(1, Math.max(0, (meet - lx) / Math.max(ux - lx, 1e-4))) + 0.0012 * (1 - arc(c))
  if (y > (ux + lx) / 2) {
    const g = reach * (1 - ss(y, top, 1.568)), thin = (Math.min(y, top) - ux) * -0.42
    return [0, g * (meet - ux + (y > ux ? thin : 0)), g * (front + 0.0012 - uz)]
  }
  const h = reach * ss(y, 1.504, lx - 0.002)
  return [0, h * (meet - lx), h * (front - lz)]
}

const LIP = 0.0139
function mouth(name, x, y, z, part) {
  const ax = Math.abs(x), s = Math.sign(x), skin = part === 'upper' || part === 'lower'
  const near = ss(z, 0.15, 0.185)
  if (name === 'open') {
    const p = Math.max(0, 1 - (x / 0.0144) ** 2) ** 0.75, D = 0.0115
    if (part === 'tongue') return [0, -D * 0.72, 0.001]
    if (part === 'teethDown') return [0, -D * 1.2, -0.002]
    if (part === 'teethUp') return [0, 0.0006, 0]
    if (!skin) return [0, 0, 0]
    if (part === 'upper') return [0, 0.0016 * p * near * (1 - ss(y, 1.487, 1.5)), 0]
    const t = ss(y, 1.4835, 1.462)
    return [0, -D * near * (p * (1 - t) + 0.34 * Math.exp(-((x / 0.034) ** 2)) * t), 0]
  }
  const dy = (y - 1.4852) / 0.01
  if (name === 'round') {
    const k = 0.42 * near * Math.exp(-dy * dy * 0.45) * (1 - ss(ax, LIP, 0.034))
    return [-x * k, 0, 0.0012 * k]
  }
  // Smile: the corners travel outwards and up, and the cheeks follow a little.
  const out = Math.max(0, ax - LIP), k = near * (ax < LIP ? (ax / LIP) ** 2 : Math.exp(-((out / 0.009) ** 2))) * Math.exp(-dy * dy * (y > 1.4852 ? 0.35 : 0.8))
  return [s * 0.0032 * k, 0.0042 * k - 0.0006 * near * Math.exp(-dy * dy) * (1 - Math.min(1, ax / LIP)), -0.0016 * k]
}

/** Sorts the face into lids, brows, teeth and so on, then returns one set of offsets per control. */
export function faceControls(p, pieces) {
  const shadow = /EyeShadow/.test(p.material)
  if (!shadow && !/Mat_Face$/.test(p.material)) return null
  const n = p.pos.length / 3, role = new Array(n).fill('still'), P = (i) => p.pos.subarray(i * 3, i * 3 + 3)
  for (const g of pieces) {
    const { min, max } = g.box
    const is = shadow ? 'shadow' : g.v.length > 1500 ? 'main' : min.y > 1.56 ? 'brow' : max.y < 1.49 && max.z < 0.194 ? 'tongue' : max.y < 1.4865 ? 'teethDown' : max.y < 1.4925 ? 'teethUp' : min.y > 1.546 ? 'lash' : 'still'
    for (const i of g.v) role[i] = is
  }
  if (!shadow) splitLips(p, role)
  const out = Object.fromEntries(CONTROLS.map((c) => [c, new Float32Array(n * 3)]))
  for (let i = 0; i < n; i++) {
    const [x, y, z] = P(i), r = role[i], u = p.uv[i * 2], v = p.uv[i * 2 + 1], ax = Math.abs(x)
    const add = (c, d) => { for (let a = 0; a < 3; a++) out[c][i * 3 + a] += d[a] }
    if (r === 'still') continue
    const Side = x > 0 ? 'Left' : 'Right'
    if (r === 'shadow') {
      // The soft shade under the lashes folds away behind the closing lid.
      const c = Math.min(OUT, Math.max(IN, ax))
      for (const [how, name] of [['blink', 'blink'], ['joy', 'joy']]) add(name + Side, [0, MEET[how](c) + 0.0015 - y, -0.004])
      add('wide', [0, 0.0028, 0])
      continue
    }
    if (r === 'brow') {
      const t = (ax - 0.02) / 0.046
      add('browUp', [0, 0.0055, 0.0004])
      add('browTilt', [-Math.sign(x) * 0.0015 * (1 - t), -0.0068 * (1 - t) + 0.0022 * t, 0.0006])
      continue
    }
    const white = u < 0.12 && v > 0.5 && v < 0.73, lash = r === 'lash' || (u > 0.53 && v > 0.66)
    const face = r === 'upper' || r === 'lower' || r === 'lash'
    if (face && !white && z > 0.165 && y > 1.503 && y < 1.569 && ax > 0.008) {
      const eyeLash = lash && y > 1.52
      add('blink' + Side, lids(x, y, eyeLash, 'blink'))
      add('joy' + Side, lids(x, y, eyeLash, 'joy'))
      const c = Math.min(OUT, Math.max(IN, ax)), up = along(UPPER, c, 1), low = along(LOWER, c, 1), k = 1 - arc(c) * 0.8
      add('wide', y > (up + low) / 2 ? [0, 0.003 * k * (1 - ss(y, along(TOP, ax, 1), 1.568)) * (eyeLash ? 1 : Math.exp(-(((ax - c) / 0.007) ** 2))), 0] : [0, -0.001 * k * ss(y, 1.51, low), 0])
    }
    if (y < 1.503 && z > 0.14 && ax < 0.045) for (const c of ['smile', 'open', 'round']) add(c, mouth(c, x, y, z, r))
  }
  return out
}

/** The lips touch, so height alone cannot tell them apart. Walk the surface from above and from below instead. */
function splitLips(p, role) {
  const n = p.pos.length / 3, ids = new Map(), weld = new Int32Array(n), rep = []
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(p.pos[i * 3 + a] * 5e4)).join(); if (!ids.has(k)) { ids.set(k, ids.size); rep.push(i) } weld[i] = ids.get(k) }
  const next = rep.map(() => new Map()), at = (w) => new THREE.Vector3().fromArray(p.pos, rep[w] * 3)
  for (let f = 0; f < p.index.length; f += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const i = weld[p.index[f + a]], j = weld[p.index[f + b]]; if (i !== j) { const d = at(i).distanceTo(at(j)); next[i].set(j, d); next[j].set(i, d) } }
  const walk = (start) => {
    const d = new Float64Array(rep.length).fill(1e9), queue = []
    rep.forEach((i, w) => { if (role[i] === 'main' && start(...p.pos.subarray(i * 3, i * 3 + 3))) { d[w] = 0; queue.push(w) } })
    while (queue.length) { let b = 0; for (let q = 1; q < queue.length; q++) if (d[queue[q]] < d[queue[b]]) b = q; const w = queue.splice(b, 1)[0]; for (const [o, len] of next[w]) if (d[w] + len < d[o] - 1e-9) { d[o] = d[w] + len; queue.push(o) } }
    return d
  }
  const above = walk((x, y, z) => Math.abs(x) < 0.016 && y > 1.4875 && y < 1.5 && z > 0.1965), below = walk((x, y, z) => Math.abs(x) < 0.016 && y < 1.482 && y > 1.47 && z > 0.1965)
  for (let i = 0; i < n; i++) if (role[i] === 'main') role[i] = above[weld[i]] < below[weld[i]] ? 'upper' : 'lower'
}

export const connected = (p) => {
  const ids = new Map(), n = p.pos.length / 3, weld = new Int32Array(n)
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(p.pos[i * 3 + a] * 5e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); weld[i] = ids.get(k) }
  const up = Array.from({ length: ids.size }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let f = 0; f < p.index.length; f += 3) { const a = find(weld[p.index[f]]); up[find(weld[p.index[f + 1]])] = a; up[find(weld[p.index[f + 2]])] = a }
  const out = new Map()
  for (let i = 0; i < n; i++) { const r = find(weld[i]); if (!out.has(r)) out.set(r, { v: [], box: new THREE.Box3() }); const g = out.get(r); g.v.push(i); g.box.expandByPoint(new THREE.Vector3().fromArray(p.pos, i * 3)) }
  return [...out.values()]
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { EXPRESSIONS } = await import('../src/config/expressions.ts')
  const glb = readGlb(process.argv[2]), { parts } = loadParts(glb), tex = textures(glb)
  const face = parts.filter((p) => /Mat_Face$|EyeShadow/.test(p.material)).map((p) => ({ p, c: faceControls(p, connected(p)) }))
  const list = [['blink', { blinkLeft: 1, blinkRight: 1 }], ['half blink', { blinkLeft: 0.5, blinkRight: 0.5 }], ...Object.entries(EXPRESSIONS).map(([k, e]) => [k, e.face])]
  const rows = []
  for (const yaw of [0, 0.55]) rows.push(list.map(([, w]) => render({
    parts: face.map(({ p, c }) => { const pos = p.pos.slice(); for (const [k, x] of Object.entries(w)) for (let i = 0; i < pos.length; i++) pos[i] += c[k][i] * x; return { ...p, pos } }).filter((p) => !/Shadow/.test(p.material)),
    tex, yaw, x0: yaw ? -0.2 : -0.075, x1: yaw ? -0.05 : 0.075, y0: 1.45, y1: 1.59, ppu: 2600, grid: false,
  })))
  console.log(list.map((l) => l[0]).join(' | '))
  rows.forEach((r, i) => { const half = Math.ceil(r.length / 2); sheet(process.argv[3].replace('.png', `-${i}a.png`), r.slice(0, half)); sheet(process.argv[3].replace('.png', `-${i}b.png`), r.slice(half)) })
}
