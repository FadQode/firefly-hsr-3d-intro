// SAM's skeleton and poses.
//   node tools/rig-sam.mjs <in.glb> <out.glb> [preview.png]
// Joint positions suit this one model.
import * as THREE from 'three'
import { reach, rig, ss } from './rigger.mjs'

const J = {
  Hips: [null, 0, 1.02, 0.1], Spine: ['Hips', 0, 1.1, 0.09], Chest: ['Spine', 0, 1.23, 0.09], Neck: ['Chest', 0, 1.45, 0.08], Head: ['Neck', 0, 1.52, 0.09],
  TailRibbon1: ['Head', 0, 1.64, 0.02], TailRibbon2: ['TailRibbon1', 0, 1.56, -0.14], TailRibbon3: ['TailRibbon2', 0, 1.28, -0.1], TailRibbon4: ['TailRibbon3', 0, 0.98, -0.1], TailRibbon5: ['TailRibbon4', 0, 0.74, -0.18],
}
for (const [S, k] of [['Left', 1], ['Right', -1]]) Object.assign(J, {
  [`${S}Pauldron`]: ['Chest', 0.16 * k, 1.39, 0.09],
  [`${S}UpperArm`]: ['Chest', 0.175 * k, 1.36, 0.09], [`${S}ForeArm`]: [`${S}UpperArm`, 0.3 * k, 1.165, 0.09], [`${S}Hand`]: [`${S}ForeArm`, 0.4 * k, 0.985, 0.1],
  [`${S}UpperLeg`]: ['Hips', 0.1 * k, 0.97, 0.1], [`${S}LowerLeg`]: [`${S}UpperLeg`, 0.108 * k, 0.625, 0.1], [`${S}Foot`]: [`${S}LowerLeg`, 0.122 * k, 0.16, 0.075],
  [`${S}Tasset`]: ['Hips', 0.13 * k, 1.05, 0.1],
})
const at = (n) => new THREE.Vector3(...J[n].slice(1))
const side = (v) => (v.x > 0 ? 'Left' : 'Right')

function body(v) {
  const w = {}, S = side(v), ax = Math.abs(v.x)
  // Arms sit clear of the body, but the gap moves outwards on the way down past the hip plates.
  const gate = 0.155 + 0.13 * ss(v.y, 1.17, 1.04)
  const on = v.y > 0.76 && v.y < 1.39 ? ss(ax - gate, -0.012, 0.012) : 0
  const wing = ax > 0.155 ? ss(v.y, 1.36, 1.395) : 0
  if (wing) w[`${S}Pauldron`] = wing
  if (on) {
    const e = at(`${S}ForeArm`), h = at(`${S}Hand`), up = e.clone().sub(at(`${S}UpperArm`)).normalize(), fore = h.clone().sub(e).normalize()
    const f = ss(v.clone().sub(e).dot(up.add(fore).normalize()), -0.022, 0.022), hand = ss(v.clone().sub(h).dot(fore), -0.014, 0.014), k = on * (1 - wing)
    w[`${S}UpperArm`] = k * (1 - f); w[`${S}ForeArm`] = k * f * (1 - hand); w[`${S}Hand`] = k * f * hand
  }
  const rest = 1 - Math.max(on, wing)
  if (rest <= 0) return w
  const spine = ss(v.y, 1.06, 1.12), chest = ss(v.y, 1.17, 1.25), neck = ax < 0.09 ? ss(v.y, 1.435, 1.47) * ss(Math.hypot(v.x, v.z - 0.09), 0.095, 0.075) : 0
  const head = ss(v.y, 1.5, 1.53) * Number(ax < 0.17)
  const l = ss(v.x, -0.008, 0.008), thigh = ss(v.y, 1.0, 0.93) * Math.max(ss(ax, 0.02, 0.05), ss(v.y, 0.93, 0.8)), low = ss(v.y, 0.655, 0.6), foot = ss(v.y, 0.185, 0.13)
  const trunk = rest * (1 - head)
  w.Head = rest * head
  w.Neck = trunk * neck
  w.Chest = trunk * (1 - neck) * chest
  w.Spine = trunk * (1 - neck) * (1 - chest) * spine
  const base = trunk * (1 - neck) * (1 - chest) * (1 - spine)
  w.Hips = base * (1 - thigh)
  for (const [X, s] of [['Left', l], ['Right', 1 - l]]) { const q = base * thigh * s; w[`${X}UpperLeg`] = q * (1 - low); w[`${X}LowerLeg`] = q * low * (1 - foot); w[`${X}Foot`] = q * low * foot }
  return w
}
function ribbon(v) {
  const s = (a, b) => ss(v.y, a, b), back = ss(v.z, 0.02, -0.12)
  const cuts = [back, back * s(1.5, 1.34), s(1.08, 0.92), s(0.82, 0.68)], w = {}
  let left = 1
  cuts.forEach((c, i) => { w[`TailRibbon${i + 1}`] = left * (1 - c); left *= c })
  w.TailRibbon5 = left
  return w
}
function weigh(v, kind) {
  if (kind === 'ribbon') return ribbon(v)
  if (kind === 'head') return { Head: 1 }
  const S = side(v)
  if (kind === 'knee') return { [`${S}LowerLeg`]: 0.62, [`${S}UpperLeg`]: 0.38 }
  if (kind === 'tasset') return { [`${S}Tasset`]: 1 }
  if (kind === 'hips') return { Hips: 1 }
  return body(v)
}
function classify(p, g, size, mid) {
  if (/Eff/.test(p.material)) return { kind: 'ribbon', solid: false }
  const { min, max } = g.box, ax = Math.abs(mid.x)
  if (g.v.length > 5000) return { kind: 'body', solid: false }
  if (min.y > 1.47 && ax < 0.13 && size.x < 0.3) return { kind: 'head', solid: true }
  if (min.z > 0.12 && min.y > 0.4 && max.y < 0.8) return { kind: 'knee', solid: true }
  if (min.y > 0.78 && max.y < 1.13 && ax > 0.05 && ax < 0.24) return { kind: 'tasset', solid: true }
  if (min.y > 0.78 && max.y < 1.13 && ax < 0.05) return { kind: 'hips', solid: true }
  return { kind: 'body', solid: size.length() < 0.42 }
}

// Angles in degrees [x, y, z]; -x swings a hanging limb forward, +z opens the left side outwards.
const tail = (x, z) => ({ TailRibbon1: [x * 0.3, 0, z * 0.3], TailRibbon2: [x * 0.6, 0, z * 0.6], TailRibbon3: [x, 0, z], TailRibbon4: [x * 0.9, 0, z], TailRibbon5: [x * 0.7, 0, z] })
const breathe = { Chest: [1, 0.8, 0.4, 0.3], LeftUpperArm: [1.2, 0, 1, 1], RightUpperArm: [1.2, 0, -1, 1], LeftPauldron: [0, 0, 1.6, 0.6], RightPauldron: [0, 0, -1.6, 0.6] }
const POSES = {
  'Idle Guard': {
    base: {
      Hips: [3, -16, 2], Spine: [2, 6, -1], Chest: [3, 12, -2], Neck: [0, 2, 0], Head: [2, 5, 1],
      LeftUpperArm: [14, 0, 7], LeftForeArm: [-34, -12, -6], LeftHand: [-8, 0, -6], RightUpperArm: [2, 0, -10], RightForeArm: [-40, 16, 8], RightHand: [-8, 0, 6],
      LeftPauldron: [0, 0, 5], RightPauldron: [0, 0, -5],
      LeftUpperLeg: [-16, 12, 11], LeftLowerLeg: [20, 0, -3], LeftFoot: [-7, 0, -8], RightUpperLeg: [9, -14, -13], RightLowerLeg: [8, 0, 3], RightFoot: [-20, 0, 9],
      LeftTasset: [-7, 0, 7], RightTasset: [3, 0, -8], ...tail(7, 6),
    },
    sway: breathe,
  },
  'Idle Combat Stance': {
    base: {
      Hips: [10, -38, 0], Spine: [5, 8, 0], Chest: [7, 14, 0], Neck: [-5, 8, 0], Head: [-12, 9, 2],
      LeftUpperArm: [-46, 0, 8], LeftForeArm: [-62, -26, -14], LeftHand: [-6, 0, -10], RightUpperArm: [42, 0, -20], RightForeArm: [-82, 18, 8], RightHand: [-10, 0, 8],
      LeftPauldron: [-14, 0, 8], RightPauldron: [14, 0, -10],
      LeftUpperLeg: [-68, 14, 9], LeftLowerLeg: [66, 0, -4], LeftFoot: [-10, 4, -4], RightUpperLeg: [16, -12, -13], RightLowerLeg: [8, 0, 3], RightFoot: [-20, 0, 8],
      LeftTasset: [-32, 0, 9], RightTasset: [10, 0, -10], ...tail(18, 10),
    },
    sway: { ...breathe, Hips: [1, 0, 0, 0.2], Head: [-1, 1, 0, 0.5] },
  },
  'Idle Strike': {
    base: {
      Hips: [12, 28, 0], Spine: [5, 12, 2], Chest: [6, 20, 3], Neck: [-6, -22, 0], Head: [-12, -30, 0],
      RightUpperArm: [-92, -18, 34], RightForeArm: [-8, 0, 4], RightHand: [-4, 0, 0], LeftUpperArm: [46, 0, -8], LeftForeArm: [-96, -10, 0], LeftHand: [-8, 0, 0],
      RightPauldron: [-30, 0, -8], LeftPauldron: [18, 0, 10],
      RightUpperLeg: [-72, -10, -8], RightLowerLeg: [67, 0, 4], RightFoot: [-12, 0, 4], LeftUpperLeg: [18, 16, 14], LeftLowerLeg: [6, 0, -3], LeftFoot: [-20, 0, -8],
      RightTasset: [-30, 0, -9], LeftTasset: [12, 0, 11], ...tail(26, -8),
    },
    sway: { ...breathe, RightUpperArm: [0.8, 0.8, 0, 0], RightForeArm: [0.8, 0, 0, 0.6] },
  },
  'Idle Launch': {
    hover: 0.2, bob: 0.022,
    base: {
      Hips: [16, -20, 5], Spine: [-2, 4, 0], Chest: [-8, 8, -3], Neck: [-5, 4, 0], Head: [-16, 6, 2],
      LeftUpperArm: [44, 6, 22], LeftForeArm: [-16, 0, 8], LeftHand: [10, 0, 10], RightUpperArm: [52, -6, -28], RightForeArm: [-14, 0, -8], RightHand: [10, 0, -10],
      LeftPauldron: [12, 0, 16], RightPauldron: [14, 0, -18],
      LeftUpperLeg: [-58, 6, 6], LeftLowerLeg: [82, 0, 0], LeftFoot: [28, 0, 0], RightUpperLeg: [4, -5, -6], RightLowerLeg: [20, 0, 0], RightFoot: [38, 0, 0],
      LeftTasset: [-26, 0, 11], RightTasset: [12, 0, -11], ...tail(22, 6),
    },
    sway: { ...breathe, LeftLowerLeg: [3, 0, 0, 0.8], RightLowerLeg: [3, 0, 0, 1.8] },
  },
  'Idle Proud': {
    base: {
      Hips: [-4, -10, 0], Spine: [-3, 3, 0], Chest: [-9, 5, 0], Neck: [-2, 1, 0], Head: [-6, 2, -3],
      ...reach(J, 'Left', [0.235, 1.1, 0.14], [1, 0, -0.45]), ...reach(J, 'Right', [-0.235, 1.1, 0.14], [-1, 0, -0.45]), LeftHand: [-10, 0, -24], RightHand: [-10, 0, 24],
      LeftPauldron: [-6, 0, 15], RightPauldron: [-6, 0, -15],
      LeftUpperLeg: [-2, 16, 15], LeftLowerLeg: [8, 0, -2], LeftFoot: [-2, 0, -13], RightUpperLeg: [4, -16, -15], RightLowerLeg: [6, 0, 2], RightFoot: [-6, 0, 13],
      LeftTasset: [-3, 0, 11], RightTasset: [3, 0, -11], ...tail(20, 12),
    },
    sway: { ...breathe, Chest: [1.8, 0.8, 0.4, 0.3], LeftPauldron: [0, 0, 3, 0.6], RightPauldron: [0, 0, -3, 0.6] },
  },
  'Idle Vow': {
    base: {
      Hips: [4, 14, 0], Spine: [3, -4, 0], Chest: [6, -6, 1], Neck: [6, -2, 0], Head: [12, -4, 2],
      ...reach(J, 'Right', [-0.04, 1.27, 0.29], [-1, -0.7, 0.1]), RightHand: [0, 0, 6], LeftUpperArm: [10, 0, -6], LeftForeArm: [-22, -8, -4], LeftHand: [-6, 0, -4],
      LeftPauldron: [0, 0, 3], RightPauldron: [-8, 0, -4],
      LeftUpperLeg: [-10, 8, 6], LeftLowerLeg: [10, 0, -2], LeftFoot: [-4, 0, -4], RightUpperLeg: [4, -10, -8], RightLowerLeg: [7, 0, 2], RightFoot: [-15, 0, 6],
      LeftTasset: [-6, 0, 5], RightTasset: [2, 0, -6], ...tail(8, 6),
    },
    sway: { ...breathe, Head: [1.4, 0.6, 0, 0.5] },
  },
  'Idle Kneel': {
    base: {
      Hips: [0, -18, 0], Spine: [8, 4, 0], Chest: [12, 6, 0], Neck: [4, 4, 0], Head: [4, 6, 2],
      ...reach(J, 'Left', [0.19, 1.1, 0.36], [1, 0.1, -0.2], [-0.2, -0.5, 0.8]), RightUpperArm: [8, 0, -8], RightForeArm: [-26, 8, 6], RightHand: [-6, 0, 4],
      LeftPauldron: [-10, 0, 8], RightPauldron: [2, 0, -5],
      LeftUpperLeg: [-117, 8, 5], LeftLowerLeg: [89, 0, -3], LeftFoot: [27, 0, -2], RightUpperLeg: [8, -8, -8], RightLowerLeg: [84, 0, 2], RightFoot: [24, 0, 4],
      LeftTasset: [-46, 0, 10], RightTasset: [6, 0, -9], ...tail(14, 8),
    },
    sway: breathe,
  },
}

const [src, dst, preview] = process.argv.slice(2)
rig({ src, dst, preview, J, weigh, classify, POSES, views: [0.15, -0.8, 2.6], only: process.env.ONLY && new RegExp(process.env.ONLY) })
