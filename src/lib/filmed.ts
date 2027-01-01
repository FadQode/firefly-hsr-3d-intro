import * as THREE from 'three'
import film from '../config/film.json'
import { CHARACTERS, type Slot } from '../config/characters'
import { live, useStore } from '../hooks/useCharacterState'
import { createDissolve, type DissolveUniforms } from './dissolve'
import { OUT } from './glsl'
import type { LoadedModel } from './modelLoader'
import { stage } from './stage'

/*
 * The characters as the public site shows them: loops and turnarounds filmed by tools/film.mjs,
 * standing in the same 3D world. They answer to the same controls as a loaded model.
 */
type V3 = [number, number, number]
interface Shot {
  file: string
  az: number
  tilt: number
  ty: number
  mix: number
  /** Left, right, bottom and top of the picture, in metres round the look-at point. */
  box: number[]
  size: number[]
  head: number[]
  up: number[]
  bones?: Record<string, number[]>
  n?: number
  cols?: number
}
const LOOPS = film.loops as Record<string, Shot>
const TURNS = film.turns as Record<string, Shot>
const base = `${import.meta.env.BASE_URL}film/`
const Y = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2
const wrap = (a: number) => a - TAU * Math.round(a / TAU)

const VERT = `varying vec2 vUv; varying vec3 vP;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const FRAG = `uniform sampler2D uMap; uniform vec4 uCell; uniform vec3 uTint, uEdge; uniform float uLoop, uOn, uReveal, uDir, uHeight, uGlow;
varying vec2 vUv; varying vec3 vP;
float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  // The same burning line as on a loaded model, so the change between them still reads as one body.
  float cut = 1.;
  if (uReveal < .999) {
    float y = clamp(vP.y / uHeight, 0., 1.), n = (ns(vP * 9.) - .5) * .22 + (ns(vP * 34.) - .5) * .06;
    cut = uDir > 0. ? mix(-.2, 1.2, uReveal) - y + n : y - mix(1.2, -.2, uReveal) + n;
    if (cut < 0.) discard;
  }
  vec2 p = clamp(vUv, .002, .998);
  vec3 c; float a;
  if (uLoop > .5) { // Colour on the left, mask on the right
    c = texture2D(uMap, vec2(p.x * .5, p.y)).rgb;
    a = texture2D(uMap, vec2(p.x * .5 + .5, p.y)).g;
  } else { vec4 t = texture2D(uMap, uCell.xy + p * uCell.zw); c = t.rgb; a = t.a; }
  float cover = smoothstep(.06, .94, a) * uOn;
  if (cover < .01) discard;
  c = clamp(c / max(a, .06), 0., 1.);
  // Undo the picture's own grading, because the scene grades everything again.
  vec3 y = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)) * 1.25;
  vec3 qa = 2.8 - 2.1 * y, qb = .4 - .5 * y;
  vec3 x = (sqrt(qb * qb + 6. * qa * y) - qb) / (2. * qa) / 1.35;
  float lamp = smoothstep(.15, .5, min(x.g, x.b) - x.r);
  x = x * uTint * (1. + lamp * uGlow * 1.5);
  x += uEdge * (1. - smoothstep(0., .07, cut)) * 3.5 * step(uReveal, .995);
  gl_FragColor = vec4(x, cover);
  ${OUT}
}`

/** One loop or turnaround on a flat card. Fetched the first time it is wanted. */
class Card {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  readonly shot: Shot
  ready = false
  failed = false
  on = 0
  private video?: HTMLVideoElement
  private started = false
  private cell = -1

  constructor(shot: Shot, u: DissolveUniforms) {
    this.shot = shot
    const [l, r, b, t] = shot.box
    const g = new THREE.PlaneGeometry(r - l, t - b).translate((l + r) / 2, (b + t) / 2, 0)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...u, uMap: { value: null }, uCell: { value: new THREE.Vector4(0, 0, 1, 1) }, uTint: { value: new THREE.Color(1, 1, 1) }, uLoop: { value: Number(!shot.n) }, uOn: { value: 0 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide,
    }))
    this.mesh.position.y = shot.ty
    this.mesh.rotation.x = -shot.tilt
    this.mesh.visible = false
  }

  load() {
    if (this.started) return
    this.started = true
    const show = (t: THREE.Texture) => {
      t.colorSpace = THREE.NoColorSpace
      t.generateMipmaps = true
      t.minFilter = THREE.LinearMipmapLinearFilter
      this.mesh.material.uniforms.uMap.value = t
      this.ready = true
    }
    if (this.shot.n) {
      const img = new Image()
      img.onload = () => { const t = new THREE.Texture(img); t.premultiplyAlpha = true; t.needsUpdate = true; show(t) }
      img.onerror = () => { this.failed = true }
      img.src = base + this.shot.file
      return
    }
    const v = (this.video = document.createElement('video'))
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' })
    v.addEventListener('loadeddata', () => show(new THREE.VideoTexture(v)), { once: true })
    v.addEventListener('error', () => { this.failed = true }, { once: true })
    v.src = base + this.shot.file
    v.load()
  }

  /** Browsers can refuse to play, for example in low power mode. The first frame still stands there. */
  play(on: boolean) {
    const v = this.video
    if (!v || on === !v.paused) return
    if (on) v.play().catch(() => {})
    else v.pause()
  }

  /** Turnarounds only: shows the picture nearest to this side of her. */
  side(az: number, loose: boolean) {
    const { n = 1, cols = 1, az: from } = this.shot
    const at = (from - az) / (TAU / n)
    const off = this.cell < 0 ? 99 : Math.abs(wrap(((at - this.cell) * TAU) / n)) / (TAU / n)
    // Hold still while only the camera drifts.
    if (off < (loose ? 0.55 : 1.7)) return
    this.cell = ((Math.round(at) % n) + n) % n
    const rows = Math.ceil(n / cols)
    ;(this.mesh.material.uniforms.uCell.value as THREE.Vector4).set((this.cell % cols) / cols, 1 - (Math.floor(this.cell / cols) + 1) / rows, 1 / cols, 1 / rows)
  }

  /** The direction, round the character, that this picture was taken from. */
  get from() { return this.shot.n ? this.shot.az - (Math.max(0, this.cell) / this.shot.n) * TAU : this.shot.az }

  dispose() {
    this.video?.pause()
    this.video?.removeAttribute('src')
    ;(this.mesh.material.uniforms.uMap.value as THREE.Texture | null)?.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

const DIM = new THREE.Color(0.78, 0.55, 0.45)
const LIFT = new THREE.Color(1.1, 1.45, 1.6)
const ONE = new THREE.Color(1, 1, 1)

export function loadFilmed(slot: Slot, onProgress: (p: number) => void): Promise<LoadedModel> {
  const cfg = CHARACTERS[slot]
  const sam = slot === 'sam'
  const dissolve = createDissolve(cfg.height, sam ? 1 : -1, sam ? '#ff6a1f' : '#8dffc4')
  const root = new THREE.Group()
  const cards = new Map<string, Card>()
  const card = (key: string, from: Record<string, Shot>) => {
    if (!from[key]) return undefined
    const id = (from === TURNS ? 't' : 'l') + key
    let c = cards.get(id)
    if (!c) { cards.set(id, (c = new Card(from[key], dissolve))); root.add(c.mesh) }
    return c
  }
  const clips = Object.keys(TURNS).filter((k) => k.startsWith(`${slot}|`)).map((k) => k.split('|')[1])
  const idle = clips[0]
  const first = card(`${slot}|${idle}|${sam ? 'any' : '0:0'}`, LOOPS)!

  // Something has to throw the shadow on the grass.
  const shade = new THREE.Mesh(new THREE.CapsuleGeometry(sam ? 0.36 : 0.19, cfg.height * 0.62, 4, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
  shade.position.y = cfg.height * 0.5
  shade.castShadow = true
  root.add(shade)

  const frame = new THREE.Group()
  root.add(frame)
  const bones = [...new Set(Object.values(LOOPS).flatMap((s) => (s.file.startsWith(slot) ? Object.keys(s.bones ?? {}) : [])))].map((name) => {
    const b = new THREE.Bone()
    b.name = name
    frame.add(b)
    return b
  })

  let pose: string = idle
  let cur: Card | null = null
  let old: Card | null = null
  let lean = 0
  let near = ''
  const head = new THREE.Vector3()

  /** Loads what this section and the next one will need. */
  const prepare = (section: number) => {
    if (near === `${section}${pose}`) return
    near = `${section}${pose}`
    for (const key of Object.keys(LOOPS)) {
      const at = Number(key.split('|')[2][0])
      if (key.startsWith(`${slot}|`) && (at === section || at === section + 1)) card(key, LOOPS)!.load()
    }
    if (section === 1 || section === 2 || section === 5) card(`${slot}|${pose}`, TURNS)?.load()
  }

  const pick = (): Card | undefined => {
    const { section, beat, angle } = useStore.getState()
    const scene = angle === 'portrait' ? '1:1' : angle === 'full' ? '1:0' : `${section}:${beat}`
    const loop = card(`${slot}|${pose}|${scene}`, LOOPS) ?? card(`${slot}|${pose}|any`, LOOPS)
    const turn = card(`${slot}|${pose}`, TURNS)
    const turned = Math.abs(wrap(live.yaw)) > 0.14 || angle === 'profile' || angle === 'back'
    const want = turned || loop?.failed ? turn : loop
    want?.load()
    return want?.ready ? want : undefined
  }

  const update: LoadedModel['animator']['update'] = (dt, _pointer, _wind, calm, pat = { amount: 0, side: 0 }) => {
    const { camera } = stage
    prepare(useStore.getState().section)
    const want = pick()
    if (want && want !== cur) {
      if (old && old !== want) { old.on = 0; old.mesh.visible = false; old.play(false) }
      old = cur
      cur = want
      cur.on = old ? cur.on : 1
    }
    if (!cur || !camera) return
    // The new picture covers the old one before the old one goes, so the grass never shows through her.
    cur.on = Math.min(1, cur.on + dt / 0.28)
    if (old && cur.on >= 1) {
      old.on = Math.max(0, old.on - dt / 0.16)
      if (!old.on) { old.mesh.visible = false; old.play(false); old = null }
    }
    const g = root.parent!
    const az = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z)
    lean = THREE.MathUtils.damp(lean, calm ? 0 : pat.side * pat.amount * 0.035, 6, dt)
    for (const c of [old, cur]) {
      if (!c) continue
      if (c.shot.n) c.side(az - g.rotation.y, live.dragging || live.homing || Math.abs(live.yawVel) > 0.05)
      c.play(!calm)
      c.mesh.visible = true
      c.mesh.renderOrder = c === cur ? 2 : 1
      c.mesh.material.depthWrite = !old && c.on >= 1
      c.mesh.material.uniforms.uOn.value = THREE.MathUtils.smoothstep(c.on, 0, 1)
      // Filmed in one world's light and shown in another.
      const d = live.mix - c.shot.mix
      ;(c.mesh.material.uniforms.uTint.value as THREE.Color).lerpColors(ONE, d > 0 ? DIM : LIFT, Math.min(1, Math.abs(d)))
    }
    root.rotation.set(0, az - g.rotation.y, lean)
    // Points on the body, turned the way the picture was taken.
    frame.rotation.y = -cur.from
    for (const b of bones) { const p = cur.shot.bones?.[b.name]; if (p) b.position.set(...(p as V3)) }
    dissolve.uHeadPos.value.copy(head.set(...(cur.shot.head as V3))).applyAxisAngle(Y, az - cur.from).add(g.position)
    dissolve.uHeadUp.value.copy(head.set(...(cur.shot.up as V3))).applyAxisAngle(Y, az - cur.from)
  }

  const model: LoadedModel = {
    root, clips, dissolve, filmed: true, triangles: Infinity,
    animator: {
      idle, bones, update,
      play: (name) => { pose = name && clips.includes(name) ? name : idle },
      findBone: (re) => bones.find((b) => re.test(b.name)),
      dispose: () => {},
    },
    face: { ready: false, update: () => {} },
    trackHead: () => {},
    rest: () => { cur?.play(false); old?.play(false) },
    dispose: () => { cards.forEach((c) => c.dispose()); shade.geometry.dispose(); shade.material.dispose() },
  }

  first.load()
  return new Promise((done, fail) => {
    let p = 0.1
    const t = setInterval(() => {
      onProgress((p += (0.9 - p) * 0.08))
      if (first.failed) { clearInterval(t); fail(new Error(`${cfg.name} could not be loaded.`)) }
      if (first.ready) { clearInterval(t); done(model) }
    }, 50)
  })
}

/** Add ?film to the local address to see what visitors see. */
export const filmed = !import.meta.env.DEV || new URLSearchParams(location.search).has('film')
