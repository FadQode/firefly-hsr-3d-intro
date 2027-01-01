// Firefly's skeleton and poses.
//   node tools/rig.mjs <in.glb> <out.glb> [preview.png]
// Joint positions suit this one model.
import * as THREE from 'three'
import { faceControls } from './face.mjs'
import { reach, rig, ss } from './rigger.mjs'

// name: [parent, x, y, z]. Every bone rests with no rotation, so poses read as plain world angles.
const J = {
  Hips: [null, 0, 0.93, 0.1], Spine: ['Hips', 0, 1.02, 0.11], Chest: ['Spine', 0, 1.15, 0.1], Neck: ['Chest', 0, 1.41, 0.1], Head: ['Neck', 0, 1.475, 0.115],
  HairC1: ['Head', 0, 1.46, 0.02], HairC2: ['HairC1', 0, 1.32, -0.03],
}
for (const [S, k] of [['Left', 1], ['Right', -1]]) Object.assign(J, {
  [`${S}UpperArm`]: ['Chest', 0.135 * k, 1.35, 0.1], [`${S}ForeArm`]: [`${S}UpperArm`, 0.275 * k, 1.2, 0.1], [`${S}Hand`]: [`${S}ForeArm`, 0.412 * k, 1.055, 0.105],
  [`${S}UpperLeg`]: ['Hips', 0.072 * k, 0.88, 0.1], [`${S}LowerLeg`]: [`${S}UpperLeg`, 0.076 * k, 0.54, 0.122], [`${S}Foot`]: [`${S}LowerLeg`, 0.076 * k, 0.12, 0.085],
  [`Hair${S}1`]: ['Head', 0.09 * k, 1.44, 0.05], [`Hair${S}2`]: [`Hair${S}1`, 0.13 * k, 1.3, 0.01],
  [`Cape${S}1`]: ['Chest', 0.1 * k, 1.27, 0.02], [`Cape${S}2`]: [`Cape${S}1`, 0.24 * k, 1.03, -0.1],
  [`Skirt${S}`]: ['Hips', 0.1 * k, 0.99, 0.1],
})
J.SkirtFront = ['Hips', 0, 0.99, 0.18]
J.SkirtBack = ['Hips', 0, 0.99, 0.02]
const at = (n) => new THREE.Vector3(...J[n].slice(1))

function torso(v, w, k) {
  const spine = ss(v.y, 0.96, 1.06), chest = ss(v.y, 1.08, 1.2), neck = ss(v.y, 1.4, 1.44), head = ss(v.y, 1.455, 1.5)
  w.Hips = (w.Hips ?? 0) + k * (1 - spine); w.Spine = k * spine * (1 - chest); w.Chest = (w.Chest ?? 0) + k * chest * (1 - neck); w.Neck = k * neck * (1 - head); w.Head = k * head
}
function arm(v, w) {
  const S = v.x > 0 ? 'Left' : 'Right', e = at(`${S}ForeArm`), h = at(`${S}Hand`)
  const upper = e.clone().sub(at(`${S}UpperArm`)).normalize(), fore = h.clone().sub(e).normalize()
  const on = ss(Math.abs(v.x), 0.115, 0.195)
  const f = ss(v.clone().sub(e).dot(upper.add(fore).normalize()), -0.045, 0.045), hand = ss(v.clone().sub(h).dot(fore), -0.022, 0.03)
  w[`${S}UpperArm`] = on * (1 - f); w[`${S}ForeArm`] = on * f * (1 - hand); w[`${S}Hand`] = on * f * hand
  return on
}
function leg(v, w, k) {
  const l = ss(v.x, -0.018, 0.018), thigh = ss(v.y, 0.94, 0.84), low = ss(v.y, 0.6, 0.48), foot = ss(v.y, 0.165, 0.1)
  w.Hips = (w.Hips ?? 0) + k * (1 - thigh)
  for (const [S, s] of [['Left', l], ['Right', 1 - l]]) { const q = k * thigh * s; w[`${S}UpperLeg`] = q * (1 - low); w[`${S}LowerLeg`] = q * low * (1 - foot); w[`${S}Foot`] = q * low * foot }
}
function skirt(v, w, k) {
  const drop = ss(v.y, 1.0, 0.83), dx = v.x, dz = v.z - 0.1, r = dx * dx + dz * dz || 1
  const q = k * drop
  w[dx > 0 ? 'SkirtLeft' : 'SkirtRight'] = q * (dx * dx) / r
  w[dz > 0 ? 'SkirtFront' : 'SkirtBack'] = q * (dz * dz) / r
  torso(v, w, k * (1 - drop))
}

const axisDist = (v) => { const S = v.x > 0 ? 'Left' : 'Right'; return new THREE.Line3(at(`${S}UpperArm`), new THREE.Vector3(0.52 * Math.sign(v.x), 0.91, 0.11)).closestPointToPoint(v, true, new THREE.Vector3()).distanceTo(v) }
function weigh(v, kind) {
  const w = {}
  if (kind === 'head') w.Head = 1
  else if (kind === 'hair') {
    const loose = ss(v.y, 1.52, 1.4) * ss(v.z, 0.17, 0.09), tip = ss(v.y, 1.38, 1.24), side = ss(Math.abs(v.x), 0.03, 0.12), S = v.x > 0 ? 'Left' : 'Right'
    w.Head = 1 - loose
    w.HairC1 = loose * (1 - side) * (1 - tip); w.HairC2 = loose * (1 - side) * tip
    w[`Hair${S}1`] = loose * side * (1 - tip); w[`Hair${S}2`] = loose * side * tip
  } else if (kind === 'cape') {
    const S = v.x > 0 ? 'Left' : 'Right', a = ss(v.y, 1.32, 1.18), b = ss(v.y, 1.12, 0.94)
    w.Chest = 1 - a; w[`Cape${S}1`] = a * (1 - b); w[`Cape${S}2`] = a * b
  } else if (kind === 'leg') leg(v, w, 1)
  else if (v.y > 0.88 && axisDist(v) < 0.14 && Math.abs(v.x) > 0.115 && v.y < 1.45) torso(v, w, 1 - arm(v, w))
  else skirt(v, w, 1)
  return w
}

function classify(p, g, size, mid) {
  const kind = /Face|Eye/.test(p.material) ? 'head' : /Hair/.test(p.material) ? 'hair' : g.box.min.y > 1.49 ? 'head'
    : g.box.min.z < -0.15 ? 'cape' : g.box.max.y < 0.8 || (g.box.min.y < 0.3 && g.box.max.y < 1.12) ? 'leg' : 'body'
  const solid = kind === 'body' && size.length() < 0.13 && g.v.length < 420
  return { kind, solid }
}

/** Both arms at once: wrists at (x, y, z), mirrored, with the elbows sent towards the pole. */
const both = (x, y, z, [px, py, pz], f) => ({ ...reach(J, 'Left', [x, y, z], [px, py, pz], f), ...reach(J, 'Right', [-x, y, z], [-px, py, pz], f && [-f[0], f[1], f[2]]) })
const float = { HairC1: [8, 0, 0], HairC2: [10, 0, 0], HairLeft1: [8, 0, 10], HairLeft2: [8, 0, 14], HairRight1: [8, 0, -10], HairRight2: [8, 0, -14] }

// Angles in degrees [x, y, z]; +x tips forward, +y turns to her left, +z rolls towards her right.
const POSES = {
  'Idle Reaching': {
    base: {
      Hips: [5, -20, 6], Spine: [-4, 6, -5], Chest: [-10, 10, -8], Neck: [-3, -2, 3], Head: [-7, 2, 9],
      RightUpperArm: [-4, 30, -66], RightForeArm: [-6, 14, -13], RightHand: [16, 8, -12],
      LeftUpperArm: [30, 4, 5], LeftForeArm: [-10, -10, 12], LeftHand: [-4, 0, 30],
      LeftUpperLeg: [-7, 12, -7], LeftLowerLeg: [5, 0, 0], LeftFoot: [-3, 8, 1],
      RightUpperLeg: [9, 2, -6], RightLowerLeg: [50, 0, 0], RightFoot: [30, 0, 0],
      SkirtFront: [-3, 0, 5], SkirtRight: [10, 0, -5], SkirtLeft: [6, 0, 12], SkirtBack: [20, 0, 7],
      HairC1: [12, 0, 9], HairC2: [14, 0, 12], HairLeft1: [11, 0, 12], HairLeft2: [14, 0, 17], HairRight1: [11, 0, 5], HairRight2: [13, 0, 10],
      CapeLeft1: [12, 0, 12], CapeLeft2: [16, 0, 18], CapeRight1: [14, 0, 6], CapeRight2: [18, 0, 11],
    },
    sway: { RightUpperArm: [1.5, 2, 2.6, 0], RightForeArm: [1.5, 2, 3, 0.7], RightHand: [4, 0, 6, 1.3], LeftUpperArm: [2, 0, 2, 2], LeftHand: [0, 0, 5, 2.6], Chest: [1, 1.8, 1, 0.4], Head: [1.6, 2, 1.6, 0.2], RightUpperLeg: [1.2, 0, 0, 0.2], RightLowerLeg: [4, 0, 0, 0.5] },
  },
  'Idle At Ease': {
    base: {
      Hips: [1, 10, -4], Spine: [-1, -4, 3], Chest: [-3, -8, 4], Neck: [2, -2, -2], Head: [5, -4, -7],
      RightUpperArm: [-24, 20, 20], RightForeArm: [-62, 72, 26], RightHand: [-8, 10, 10],
      LeftUpperArm: [10, 0, -19], LeftForeArm: [-20, -12, -5], LeftHand: [0, 0, 8],
      RightUpperLeg: [-1, -5, 3], RightLowerLeg: [2, 0, 0], RightFoot: [-2, -4, 0],
      LeftUpperLeg: [-10, 9, 5], LeftLowerLeg: [15, 0, 0], LeftFoot: [-3, 8, 0],
      SkirtFront: [-3, 0, 0], SkirtBack: [5, 0, 0], SkirtLeft: [0, 0, 3], SkirtRight: [0, 0, -3],
      HairC1: [2, 0, 2], HairC2: [3, 0, 3], HairLeft2: [2, 0, 4], HairRight2: [2, 0, 2], CapeLeft2: [4, 0, 5], CapeRight2: [4, 0, -1],
    },
    sway: { RightForeArm: [1.5, 1, 1, 0.4], LeftUpperArm: [1.5, 0, 1.4, 1.5], LeftForeArm: [2, 0, 1, 2], Chest: [1, 1, 0.8, 0.3], Head: [1.6, 2, 1.4, 0], LeftHand: [0, 0, 3, 2.4] },
  },
  'Idle Wave': {
    base: {
      Hips: [0, 8, 5], Spine: [-1, -3, -4], Chest: [-3, -5, -5], Neck: [1, 0, 3], Head: [3, 0, 8],
      ...reach(J, 'Right', [-0.235, 1.43, 0.23], [-0.6, -1, -0.1], [-0.12, 1, 0.1]),
      LeftUpperArm: [12, 0, -17], LeftForeArm: [-18, -10, -6], LeftHand: [0, 0, 22],
      LeftUpperLeg: [-1, 4, -4], LeftLowerLeg: [2, 0, 0], LeftFoot: [-2, 2, -1], RightUpperLeg: [-4, -8, -6], RightLowerLeg: [26, 0, 0], RightFoot: [14, 0, 0],
      SkirtLeft: [0, 0, 5], SkirtRight: [0, 0, -4], SkirtBack: [6, 0, 0], HairC2: [2, 0, 3], HairLeft2: [2, 0, 6], HairRight2: [2, 0, 1], CapeLeft2: [5, 0, 5], CapeRight2: [5, 0, -2],
    },
    sway: { RightForeArm: [0, 0, 5, 0, 3], RightHand: [0, 0, 9, 0.6, 3], Chest: [1, 1, 1.4, 0.3], Head: [1.4, 1.6, 2, 0], LeftHand: [0, 0, 4, 2.4] },
  },
  'Idle Shy': {
    base: {
      Hips: [2, 14, -2], Spine: [2, -4, 1], Chest: [5, -6, 2], Neck: [5, -4, -1], Head: [9, -8, -9],
      ...both(0.05, 1.2, 0.25, [0.9, -1, -0.2], [-0.32, 1, 0.12]),
      LeftUpperLeg: [-6, -9, -4], LeftLowerLeg: [13, 0, 0], LeftFoot: [-4, -6, 3], RightUpperLeg: [-1, 9, 4], RightLowerLeg: [6, 0, 0], RightFoot: [-4, 6, -3],
      SkirtFront: [-3, 0, 0], SkirtBack: [4, 0, 0], HairC2: [-2, 0, -2], HairLeft2: [-3, 0, 1], HairRight2: [-3, 0, -4],
    },
    sway: { Hips: [0, 2.5, 0, 0], Chest: [1, 1.4, 0.8, 0.3], Head: [1.6, 2.4, 1.6, 0.6], LeftForeArm: [1.2, 0, 0.8, 0.9], RightForeArm: [1.2, 0, -0.8, 0.9] },
  },
  'Idle Heartfelt': {
    base: {
      Hips: [0, -12, 4], Spine: [-1, 4, -3], Chest: [-2, 6, -3], Neck: [3, -2, 2], Head: [5, -3, 8],
      ...reach(J, 'Right', [-0.015, 1.225, 0.235], [-1, -0.9, -0.1], [0.75, 0.65, 0.05]),
      LeftUpperArm: [8, 0, -24], LeftForeArm: [-14, -10, -8], LeftHand: [0, 0, 14],
      LeftUpperLeg: [-1, 6, -3], LeftLowerLeg: [2, 0, 0], LeftFoot: [-1, 2, -1], RightUpperLeg: [-5, -2, 2], RightLowerLeg: [22, 0, 0], RightFoot: [6, 0, 0],
      SkirtBack: [4, 0, 0], SkirtFront: [-2, 0, 0], HairC2: [2, 0, 3], HairLeft2: [3, 0, 6], HairRight2: [2, 0, 1], CapeLeft2: [5, 0, 5], CapeRight2: [5, 0, -2],
    },
    sway: { Hips: [0, 1.4, 0.6, 0], Chest: [1.4, 1, 0.8, 0.3], Head: [1.6, 1.8, 1.6, 0.4], RightForeArm: [0.8, 0, 0.6, 0.5], LeftUpperArm: [1.4, 0, 1.2, 1.5] },
  },
  'Idle Stargazing': {
    base: {
      Hips: [-2, -24, -3], Spine: [-4, 5, 2], Chest: [-9, 8, 3], Neck: [-9, 3, 0], Head: [-17, 6, -5],
      ...both(0.05, 1.05, -0.05, [0.8, -0.1, -1]), LeftHand: [10, 0, -30], RightHand: [10, 0, 30],
      LeftUpperLeg: [2, 6, 3], LeftLowerLeg: [2, 0, 0], LeftFoot: [-2, 2, 0], RightUpperLeg: [6, -2, 8], RightLowerLeg: [24, 0, 0], RightFoot: [28, 0, 0],
      SkirtBack: [8, 0, 0], SkirtFront: [-4, 0, 0], SkirtLeft: [0, 0, 4], HairC1: [6, 0, 2], HairC2: [9, 0, 4], HairLeft2: [6, 0, 7], HairRight2: [6, 0, 3], CapeLeft1: [9, 0, 8], CapeLeft2: [12, 0, 10], CapeRight1: [9, 0, -8], CapeRight2: [12, 0, -10],
    },
    sway: { Hips: [0.8, 1.6, 0.8, 0], Chest: [1.4, 1, 0.8, 0.4], Head: [2, 3, 1.4, 0.2], RightFoot: [5, 0, 0, 0.7] },
  },
  'Idle Twirl': {
    spin: true, hover: 0.012, bob: 0.01, beat: 2,
    base: {
      Hips: [2, 0, 4], Spine: [-3, 0, -3], Chest: [-7, 6, -4], Neck: [-2, 2, -1], Head: [-5, 5, 9],
      ...reach(J, 'Left', [0.5, 1.42, 0.13], [0.2, -1, -0.2]), ...reach(J, 'Right', [-0.48, 1.25, 0.16], [-0.2, -1, -0.2]), LeftHand: [0, 0, 26], RightHand: [0, 0, -30],
      LeftUpperLeg: [-2, 4, -3], LeftLowerLeg: [4, 0, 0], LeftFoot: [36, 0, 0], RightUpperLeg: [14, -6, -7], RightLowerLeg: [58, 0, 0], RightFoot: [36, 0, 0],
      SkirtLeft: [0, 0, 24], SkirtRight: [0, 0, -24], SkirtFront: [-15, 0, 0], SkirtBack: [20, 0, 0], ...float, CapeLeft1: [12, 0, 18], CapeLeft2: [16, 0, 22], CapeRight1: [12, 0, -18], CapeRight2: [16, 0, -22],
    },
    sway: { LeftUpperArm: [2, 0, 5, 0], RightUpperArm: [2, 0, 5, 0], Head: [2, 0, 2, 0.4], RightLowerLeg: [5, 0, 0, 0.5, 2] },
  },
}
const [src, dst, preview] = process.argv.slice(2)
rig({ src, dst, preview, J, weigh, classify, POSES, morphs: faceControls, only: process.env.ONLY && new RegExp(process.env.ONLY) })
