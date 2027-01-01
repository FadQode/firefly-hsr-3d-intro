// Small helpers for reading a GLB and drawing it to a PNG without a GPU.
import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
import * as THREE from 'three'

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const TYPE = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }

export function readGlb(path) {
  const b = readFileSync(path)
  const n = b.readUInt32LE(12)
  const json = JSON.parse(b.subarray(20, 20 + n).toString())
  const bin = b.subarray(20 + n + 8, 20 + n + 8 + b.readUInt32LE(20 + n))
  return { json, bin }
}

export function accessor({ json, bin }, i) {
  const a = json.accessors[i]
  const v = json.bufferViews[a.bufferView]
  const T = TYPE[a.componentType]
  const k = SIZE[a.type]
  const out = new T(a.count * k)
  const step = v.byteStride || k * T.BYTES_PER_ELEMENT
  const start = (v.byteOffset || 0) + (a.byteOffset || 0)
  for (let e = 0; e < a.count; e++) {
    const at = start + e * step
    out.set(new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + k * T.BYTES_PER_ELEMENT)), e * k)
  }
  return out
}

export function nodeMatrices(json) {
  const out = json.nodes.map(() => new THREE.Matrix4())
  const local = (n) => n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(
    new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])))
  const walk = (i, m) => { out[i] = m.clone().multiply(local(json.nodes[i])); (json.nodes[i].children || []).forEach((c) => walk(c, out[i])) }
  json.scenes[json.scene || 0].nodes.forEach((i) => walk(i, new THREE.Matrix4()))
  return out
}

/** 8-bit PNG decoder, enough for textures embedded by Blender. */
export function decodePng(buf) {
  let at = 8, w, h, type, depth
  const idat = []
  while (at < buf.length) {
    const len = buf.readUInt32BE(at), name = buf.toString('latin1', at + 4, at + 8), d = buf.subarray(at + 8, at + 8 + len)
    if (name === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9] }
    if (name === 'IDAT') idat.push(d)
    at += 12 + len
  }
  if (depth !== 8 || ![2, 6].includes(type)) throw new Error(`png depth ${depth} type ${type}`)
  const c = type === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h * c), row = w * c
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)]
    for (let x = 0; x < row; x++) {
      const a = x >= c ? px[y * row + x - c] : 0, b = y ? px[(y - 1) * row + x] : 0, q = x >= c && y ? px[(y - 1) * row + x - c] : 0
      let p = 0
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1
      else if (f === 4) { const e = a + b - q, i = Math.abs(e - a), j = Math.abs(e - b), k = Math.abs(e - q); p = i <= j && i <= k ? a : j <= k ? b : q }
      px[y * row + x] = raw[y * (row + 1) + 1 + x] + p
    }
  }
  return { w, h, c, px }
}

const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }
export function writePng(path, w, h, rgb) {
  const raw = Buffer.alloc(h * (w * 3 + 1))
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1)
  const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o }
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}

/** Everything drawable, in the units and position the site uses: 1.7 tall, feet on zero. */
export function loadParts(glb, height = 1.7) {
  const mats = nodeMatrices(glb.json)
  const parts = []
  glb.json.nodes.forEach((n, ni) => {
    if (n.mesh === undefined) return
    glb.json.meshes[n.mesh].primitives.forEach((p, pi) => {
      const pos = Float32Array.from(accessor(glb, p.attributes.POSITION))
      const v = new THREE.Vector3()
      for (let i = 0; i < pos.length; i += 3) v.fromArray(pos, i).applyMatrix4(mats[ni]).toArray(pos, i)
      parts.push({ node: ni, mesh: n.mesh, prim: pi, name: n.name, material: glb.json.materials?.[p.material]?.name ?? '', matIndex: p.material, pos, uv: accessor(glb, p.attributes.TEXCOORD_0), index: accessor(glb, p.indices) })
    })
  })
  const box = new THREE.Box3()
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) box.expandByPoint(new THREE.Vector3().fromArray(p.pos, i))
  const s = height / (box.max.y - box.min.y), c = box.getCenter(new THREE.Vector3())
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) { p.pos[i] = (p.pos[i] - c.x) * s; p.pos[i + 1] = (p.pos[i + 1] - box.min.y) * s; p.pos[i + 2] = (p.pos[i + 2] - c.z) * s }
  return { parts, scale: s, centre: c, floor: box.min.y, mats }
}

export function textures(glb) {
  const cache = new Map()
  return (mi) => {
    const m = glb.json.materials?.[mi]
    const t = m?.emissiveTexture ?? m?.pbrMetallicRoughness?.baseColorTexture
    if (!t) return null
    const img = glb.json.textures[t.index].source
    if (!cache.has(img)) { const v = glb.json.bufferViews[glb.json.images[img].bufferView]; cache.set(img, decodePng(glb.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))) }
    return cache.get(img)
  }
}

/** Orthographic render. yaw 0 is the front. Grid lines every 0.1, brighter every 0.5. */
export function render({ parts, tex, yaw = 0, x0 = -0.75, x1 = 0.75, y0 = -0.03, y1 = 1.75, ppu = 520, grid = true, marks = [] }) {
  const w = Math.round((x1 - x0) * ppu), h = Math.round((y1 - y0) * ppu)
  const rgb = new Uint8Array(w * h * 3).fill(70), z = new Float32Array(w * h).fill(-1e9)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const proj = (x, y, zz) => [(x * c - zz * s - x0) * ppu, (y1 - y) * ppu, x * s + zz * c]
  if (grid) for (let i = -20; i <= 20; i++) {
    const v = i % 5 ? 88 : 130, gx = Math.round((i / 10 - x0) * ppu), gy = Math.round((y1 - i / 10) * ppu)
    if (gx >= 0 && gx < w) for (let y = 0; y < h; y++) rgb.fill(v, (y * w + gx) * 3, (y * w + gx) * 3 + 3)
    if (gy >= 0 && gy < h) for (let x = 0; x < w; x++) rgb.fill(v, (gy * w + x) * 3, (gy * w + x) * 3 + 3)
  }
  for (const p of parts) {
    const t = tex(p.matIndex)
    if (!t) continue
    for (let f = 0; f < p.index.length; f += 3) {
      const [a, b, d] = [p.index[f], p.index[f + 1], p.index[f + 2]]
      const A = proj(p.pos[a * 3], p.pos[a * 3 + 1], p.pos[a * 3 + 2]), B = proj(p.pos[b * 3], p.pos[b * 3 + 1], p.pos[b * 3 + 2]), D = proj(p.pos[d * 3], p.pos[d * 3 + 1], p.pos[d * 3 + 2])
      const area = (B[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (B[1] - A[1])
      if (!area) continue
      const lx = Math.max(0, Math.floor(Math.min(A[0], B[0], D[0]))), hx = Math.min(w - 1, Math.ceil(Math.max(A[0], B[0], D[0])))
      const ly = Math.max(0, Math.floor(Math.min(A[1], B[1], D[1]))), hy = Math.min(h - 1, Math.ceil(Math.max(A[1], B[1], D[1])))
      const nz = new THREE.Vector3(B[0] - A[0], B[1] - A[1], (B[2] - A[2]) * ppu).cross(new THREE.Vector3(D[0] - A[0], D[1] - A[1], (D[2] - A[2]) * ppu)).normalize()
      const shade = 0.62 + 0.38 * Math.abs(nz.z)
      for (let y = ly; y <= hy; y++) for (let x = lx; x <= hx; x++) {
        const u = ((B[0] - x) * (D[1] - y) - (D[0] - x) * (B[1] - y)) / area, v = ((D[0] - x) * (A[1] - y) - (A[0] - x) * (D[1] - y)) / area, q = 1 - u - v
        if (u < 0 || v < 0 || q < 0) continue
        const dz = u * A[2] + v * B[2] + q * D[2], k = y * w + x
        if (dz <= z[k]) continue
        z[k] = dz
        const tu = u * p.uv[a * 2] + v * p.uv[b * 2] + q * p.uv[d * 2], tv = u * p.uv[a * 2 + 1] + v * p.uv[b * 2 + 1] + q * p.uv[d * 2 + 1]
        const tx = Math.min(t.w - 1, Math.floor((tu - Math.floor(tu)) * t.w)), ty = Math.min(t.h - 1, Math.floor((tv - Math.floor(tv)) * t.h)), o = (ty * t.w + tx) * t.c
        rgb[k * 3] = t.px[o] * shade; rgb[k * 3 + 1] = t.px[o + 1] * shade; rgb[k * 3 + 2] = t.px[o + 2] * shade
      }
    }
  }
  for (const m of marks) {
    const [mx, my] = proj(...m)
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const px = Math.round(mx + x), py = Math.round(my + y)
      if (px >= 0 && px < w && py >= 0 && py < h) rgb.set(Math.max(Math.abs(x), Math.abs(y)) > 2 ? [0, 0, 0] : [255, 40, 40], (py * w + px) * 3)
    }
  }
  return { w, h, rgb }
}

/** Places images side by side. */
export function sheet(path, imgs) {
  const w = imgs.reduce((a, i) => a + i.w, 0), h = Math.max(...imgs.map((i) => i.h)), out = new Uint8Array(w * h * 3)
  let x = 0
  for (const i of imgs) { for (let y = 0; y < i.h; y++) out.set(i.rgb.subarray(y * i.w * 3, (y + 1) * i.w * 3), (y * w + x) * 3); x += i.w }
  writePng(path, w, h, out)
}
