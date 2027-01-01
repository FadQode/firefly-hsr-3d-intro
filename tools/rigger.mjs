// Turns a static GLB into a skinned one with looping poses. The input file is only read.
import { writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { loadParts, readGlb, render, sheet, textures } from './glb.mjs'

/** Smoothstep that also works when the range runs downwards, which three.js does not support. */
export const ss = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/**
 * Bends an arm so the wrist lands on a point. Point and pole (where the elbow goes) are given as if the
 * chest had not turned, so the hand stays with the body. Fingers, if given, is the way the hand points.
 * Returns angles for the pose table.
 */
export function reach(J, S, to, pole, fingers) {
  const at = (n) => new THREE.Vector3(...J[n].slice(1)), a = at(`${S}UpperArm`), e = at(`${S}ForeArm`), h = at(`${S}Hand`)
  const L1 = e.distanceTo(a), L2 = h.distanceTo(e), dir = new THREE.Vector3(...to).sub(a), d = Math.min(dir.length(), (L1 + L2) * 0.995)
  dir.normalize()
  const side = new THREE.Vector3(...pole); side.addScaledVector(dir, -side.dot(dir)).normalize()
  const c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), up = dir.clone().multiplyScalar(c).addScaledVector(side, Math.sqrt(Math.max(0, 1 - c * c)))
  const elbow = a.clone().addScaledVector(up, L1), fore = a.clone().addScaledVector(dir, d).sub(elbow).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(e.clone().sub(a).normalize(), up)
  const rest = h.clone().sub(e).normalize()
  const r = new THREE.Quaternion().setFromUnitVectors(rest, fore.applyQuaternion(q.clone().invert()))
  const deg = (k) => { const t = new THREE.Euler().setFromQuaternion(k); return [t.x, t.y, t.z].map((x) => (x * 180) / Math.PI) }
  return { [`${S}UpperArm`]: deg(q), [`${S}ForeArm`]: deg(r), ...(fingers && { [`${S}Hand`]: deg(new THREE.Quaternion().setFromUnitVectors(rest, new THREE.Vector3(...fingers).normalize().applyQuaternion(q.clone().multiply(r).invert()))) }) }
}

/**
 * J:        bones as name: [parent, x, y, z], in site units (1.7 tall, feet on zero)
 * weigh:    (point, kind) => { bone: weight }
 * classify: (part, piece, size, middle) => { kind, solid }. Solid pieces move without bending.
 * morphs:   (part, pieces) => { control: offsets in site units }, or null for parts without any
 *
 * A pose may set hover, bob, spin (one full turn per loop) and beat (how many times it bobs per loop).
 * sway is [x, y, z, phase, times per loop].
 */
export function rig({ src, dst, preview, J, weigh, classify, POSES, morphs = () => null, only, views = [0.2, -0.75, Math.PI + 0.3] }) {
  const glb = readGlb(src)
  const { parts, scale, centre, floor, mats } = loadParts(glb)
  const names = []
  const add = (n) => { if (names.includes(n)) return; if (J[n][0]) add(J[n][0]); names.push(n) }
  Object.keys(J).forEach(add)
  const id = Object.fromEntries(names.map((n, i) => [n, i]))
  const at = (n) => new THREE.Vector3(...J[n].slice(1))

  /** Connected pieces, so a brooch or bow moves as one solid thing. */
  function pieces(p) {
    const ids = new Map(), n = p.pos.length / 3, weld = new Int32Array(n)
    for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(p.pos[i * 3 + a] * 5e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); weld[i] = ids.get(k) }
    const up = Array.from({ length: ids.size }, (_, i) => i)
    const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
    for (let f = 0; f < p.index.length; f += 3) { const a = find(weld[p.index[f]]); up[find(weld[p.index[f + 1]])] = a; up[find(weld[p.index[f + 2]])] = a }
    const out = new Map()
    for (let i = 0; i < n; i++) { const r = find(weld[i]); if (!out.has(r)) out.set(r, { v: [], box: new THREE.Box3() }); const g = out.get(r); g.v.push(i); g.box.expandByPoint(new THREE.Vector3().fromArray(p.pos, i * 3)) }
    return [...out.values()]
  }

  for (const p of parts) {
    const n = p.pos.length / 3
    p.joints = new Uint8Array(n * 4); p.weights = new Float32Array(n * 4)
    const put = (i, w) => {
      const top = Object.entries(w).filter((e) => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0)
      top.forEach(([b, x], k) => { p.joints[i * 4 + k] = id[b]; p.weights[i * 4 + k] = x / sum })
    }
    const all = pieces(p)
    p.morphs = morphs(p, all)
    for (const g of all) {
      const size = g.box.getSize(new THREE.Vector3()), mid = g.box.getCenter(new THREE.Vector3())
      const { kind, solid } = classify(p, g, size, mid)
      const shared = solid && weigh(mid, kind)
      const v = new THREE.Vector3()
      for (const i of g.v) put(i, shared || weigh(v.fromArray(p.pos, i * 3), kind))
    }
  }

  const SECONDS = 5
  const rad = Math.PI / 180
  const quat = (pose, n, t) => {
    const b = pose.base[n] ?? [0, 0, 0], s = pose.sway[n] ?? (/Hair|Cape|Skirt|Tail/.test(n) ? [1.6, 0, 1.8, n.length + (/2/.test(n) ? -0.9 : 0)] : [0, 0, 0, 0])
    const k = Math.sin((t / SECONDS) * Math.PI * 2 * (s[4] ?? 1) - s[3])
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...[0, 1, 2].map((a) => (b[a] + s[a] * k) * rad)))
    return pose.spin && n === 'Hips' ? q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (t / SECONDS) * Math.PI * 2)) : q
  }
  /** Skins the mesh at time t the same way the GPU will. */
  function posed(pose, t, lift = 0) {
    const W = []
    names.forEach((n, i) => {
      const p = J[n][0], local = at(n).sub(p ? at(p) : new THREE.Vector3())
      if (!p) local.y += lift
      const m = new THREE.Matrix4().compose(local, quat(pose, n, t), new THREE.Vector3(1, 1, 1))
      W[i] = p ? W[id[p]].clone().multiply(m) : m
    })
    const S = W.map((m, i) => m.clone().multiply(new THREE.Matrix4().makeTranslation(at(names[i]).negate())))
    let low = 9
    const out = parts.map((p) => {
      const pos = new Float32Array(p.pos.length), v = new THREE.Vector3(), a = new THREE.Vector3(), r = new THREE.Vector3()
      for (let i = 0; i < pos.length / 3; i++) {
        v.fromArray(p.pos, i * 3); r.set(0, 0, 0)
        for (let k = 0; k < 4; k++) { const w = p.weights[i * 4 + k]; if (w) r.addScaledVector(a.copy(v).applyMatrix4(S[p.joints[i * 4 + k]]), w) }
        r.toArray(pos, i * 3); low = Math.min(low, r.y)
      }
      return { ...p, pos }
    })
    return { parts: out, low }
  }
  /** Longest growth of any edge, as a check for tearing. */
  function stretch(now) {
    const bad = []
    now.forEach((p, k) => { for (let f = 0; f < p.index.length; f += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const i = p.index[f + a] * 3, j = p.index[f + b] * 3, d = (q) => Math.hypot(q[i] - q[j], q[i + 1] - q[j + 1], q[i + 2] - q[j + 2])
      const g = d(p.pos) - d(parts[k].pos); if (g > 0.03) bad.push([g, parts[k].pos[i], parts[k].pos[i + 1], parts[k].pos[i + 2]])
    } })
    bad.sort((a, b) => b[0] - a[0])
    return `${bad.length} edges grew over 3 cm; worst ${bad.slice(0, 4).map((b) => b.map((x) => x.toFixed(2)).join(' ')).join(' | ')}`
  }

  const images = []
  const tex = preview && textures(glb)
  for (const [name, pose] of Object.entries(POSES)) {
    pose.lift = (pose.hover ?? 0) - posed(pose, 0).low
    const now = posed(pose, 0, pose.lift).parts
    console.log(name, 'lift', pose.lift.toFixed(3), stretch(now))
    if (preview && (!only || only.test(name))) for (const yaw of views) images.push(render({ parts: now, tex, yaw, x0: -0.75, x1: 0.75, y1: 2.05, ppu: 330 }))
  }
  if (preview) sheet(preview, images)

  // ---- Write the GLB: original data first, new buffers appended after it.
  const json = structuredClone(glb.json)
  const chunks = [Buffer.from(glb.bin)]
  let size = glb.bin.length
  const push = (arr, type, componentType, extra = {}) => {
    if (size % 4) { const pad = 4 - (size % 4); chunks.push(Buffer.alloc(pad)); size += pad }
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), k = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type]
    json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length })
    chunks.push(b); size += b.length
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType, count: arr.length / k, type, ...extra })
    return json.accessors.length - 1
  }
  const toFile = (v) => new THREE.Vector3(v.x / scale + centre.x, v.y / scale + floor, v.z / scale + centre.z)
  const firstJoint = json.nodes.length
  names.forEach((n) => {
    const p = J[n][0], t = toFile(at(n)); if (p) t.sub(toFile(at(p)))
    json.nodes.push({ name: n, translation: t.toArray() })
  })
  names.forEach((n, i) => { const kids = names.flatMap((c, k) => (J[c][0] === n ? [firstJoint + k] : [])); if (kids.length) json.nodes[firstJoint + i].children = kids })
  json.scenes[json.scene || 0].nodes.push(firstJoint)
  json.skins = []
  for (const ni of new Set(parts.map((p) => p.node))) {
    const ibm = new Float32Array(names.length * 16)
    names.forEach((n, i) => new THREE.Matrix4().makeTranslation(toFile(at(n)).negate()).multiply(mats[ni]).toArray(ibm, i * 16))
    json.nodes[ni].skin = json.skins.push({ joints: names.map((_, i) => firstJoint + i), skeleton: firstJoint, inverseBindMatrices: push(ibm, 'MAT4', 5126) }) - 1
  }
  for (const p of parts) Object.assign(json.meshes[p.mesh].primitives[p.prim].attributes, { JOINTS_0: push(p.joints, 'VEC4', 5121), WEIGHTS_0: push(p.weights, 'VEC4', 5126) })
  // Face controls, moved back into the space of the file.
  for (const p of parts) {
    if (!p.morphs) continue
    const back = new THREE.Matrix3().setFromMatrix4(mats[p.node].clone().invert()), v = new THREE.Vector3()
    json.meshes[p.mesh].primitives[p.prim].targets = Object.values(p.morphs).map((d) => {
      const out = new Float32Array(d.length), box = new THREE.Box3()
      for (let i = 0; i < d.length; i += 3) { v.fromArray(d, i).divideScalar(scale).applyMatrix3(back).toArray(out, i); box.expandByPoint(v.fromArray(out, i)) }
      return { POSITION: push(out, 'VEC3', 5126, { min: box.min.toArray(), max: box.max.toArray() }) }
    })
    json.meshes[p.mesh].extras = { ...json.meshes[p.mesh].extras, targetNames: Object.keys(p.morphs) }
  }
  const clocks = new Map()
  const clock = (keys) => {
    if (!clocks.has(keys)) { const times = Float32Array.from({ length: keys }, (_, i) => (i / (keys - 1)) * SECONDS); clocks.set(keys, { times, acc: push(times, 'SCALAR', 5126, { min: [0], max: [SECONDS] }) }) }
    return clocks.get(keys)
  }
  json.animations = Object.entries(POSES).map(([name, pose]) => {
    // Quick movements need more keys to stay round.
    const { times, acc: timeAcc } = clock(Math.max(1, pose.spin ? 3 : 0, pose.beat ?? 0, ...Object.values(pose.sway).map((s) => s[4] ?? 1)) * 10 + 1)
    const samplers = [], channels = []
    const track = (node, path, data, type) => { samplers.push({ input: timeAcc, output: push(data, type, 5126), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path } }) }
    names.forEach((n, i) => track(firstJoint + i, 'rotation', Float32Array.from([...times].flatMap((t) => quat(pose, n, t).toArray())), 'VEC4'))
    const h = at('Hips'); h.y += pose.lift
    track(firstJoint, 'translation', Float32Array.from([...times].flatMap((t) => toFile(h.clone().setY(h.y + (pose.bob ?? 0) * Math.sin((t / SECONDS) * Math.PI * 2 * (pose.beat ?? 1)))).toArray())), 'VEC3')
    return { name, samplers, channels }
  })
  if (size % 4) { const pad = 4 - (size % 4); chunks.push(Buffer.alloc(pad)); size += pad }
  json.buffers[0].byteLength = size
  let text = Buffer.from(JSON.stringify(json)); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 32)])
  const head = Buffer.alloc(20); head.write('glTF', 0, 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + size, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16, 'latin1')
  const mid = Buffer.alloc(8); mid.writeUInt32LE(size); mid.write('BIN\0', 4, 'latin1')
  writeFileSync(dst, Buffer.concat([head, text, mid, ...chunks]))
  console.log('bones', names.length, 'wrote', dst)
}
