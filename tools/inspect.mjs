// Prints the loose pieces of a model and draws front, side and back views.
import { loadParts, readGlb, render, sheet, textures } from './glb.mjs'

const [file, out] = process.argv.slice(2)
const glb = readGlb(file)
const { parts, scale } = loadParts(glb)
console.log('scale', scale)
for (const p of parts) {
  // Weld by position, then group connected triangles.
  const ids = new Map(), n = p.pos.length / 3, weld = new Int32Array(n)
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(p.pos[i * 3 + a] * 5e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); weld[i] = ids.get(k) }
  const up = Array.from({ length: ids.size }, (_, i) => i)
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let f = 0; f < p.index.length; f += 3) { const a = find(weld[p.index[f]]); up[find(weld[p.index[f + 1]])] = a; up[find(weld[p.index[f + 2]])] = a }
  const groups = new Map()
  for (let i = 0; i < n; i++) { const r = find(weld[i]); let g = groups.get(r); if (!g) groups.set(r, g = { n: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }); g.n++; for (let a = 0; a < 3; a++) { g.lo[a] = Math.min(g.lo[a], p.pos[i * 3 + a]); g.hi[a] = Math.max(g.hi[a], p.pos[i * 3 + a]) } }
  console.log(`\n${p.name} / ${p.material}: ${n} verts, ${groups.size} pieces`)
  ;[...groups.values()].sort((a, b) => b.n - a.n).slice(0, 26).forEach((g) => console.log('  ', String(g.n).padStart(5), 'x', g.lo[0].toFixed(2), g.hi[0].toFixed(2), ' y', g.lo[1].toFixed(2), g.hi[1].toFixed(2), ' z', g.lo[2].toFixed(2), g.hi[2].toFixed(2)))
}
const tex = textures(glb)
sheet(out, [
  render({ parts, tex }),
  render({ parts, tex, yaw: -Math.PI / 2, x0: -0.5, x1: 0.5 }),
  render({ parts, tex, yaw: Math.PI }),
])
