import * as THREE from 'three'

const IDLE = /idle|stand|breath|wait|pose|rest/i
const SWAY = /hair|skirt|ribbon|cloth|cape|scarf|bow|tail|dress|sleeve|bangs/i

interface Driven { bone: THREE.Bone; pure: THREE.Quaternion; phase: number; depth: number }

/**
 * Plays whatever clips a model ships with, then layers life on top: breathing, a glance
 * towards the cursor, and wind through hair and cloth bones. A rig with no clips still moves.
 */
export class CharacterAnimator {
  readonly mixer: THREE.AnimationMixer
  readonly idle: string | null
  readonly bones: THREE.Bone[] = []
  private actions = new Map<string, THREE.AnimationAction>()
  private current: THREE.AnimationAction | null = null
  private head?: Driven
  private spine?: Driven
  private sway: Driven[] = []
  private look = new THREE.Vector2()
  private t = Math.random() * 10
  private lean = 0
  private e = new THREE.Euler()
  private q = new THREE.Quaternion()
  private p = new THREE.Quaternion()

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root)
    clips.forEach((c, i) => {
      if (!c.name) c.name = `Clip ${i + 1}`
      this.actions.set(c.name, this.mixer.clipAction(c))
    })
    root.traverse((o) => { if ((o as THREE.Bone).isBone) this.bones.push(o as THREE.Bone) })

    this.idle = clips.find((c) => IDLE.test(c.name))?.name ?? clips[0]?.name ?? null
    if (!clips.length) this.relaxArms(root)

    const drive = (bone?: THREE.Bone, depth = 0): Driven | undefined =>
      bone && { bone, pure: bone.quaternion.clone(), phase: Math.random() * 6, depth }
    this.head = drive(this.bones.find((b) => /(^|[_ .:])head$/i.test(b.name)) ?? this.bones.find((b) => /head/i.test(b.name) && !SWAY.test(b.name)))
    this.spine = drive(this.bones.find((b) => /chest|spine_?0?[12]$/i.test(b.name)) ?? this.bones.find((b) => /spine/i.test(b.name)))
    this.sway = this.bones.filter((b) => SWAY.test(b.name)).slice(0, 90).map((b) => {
      let depth = 0
      for (let p = b.parent; p && SWAY.test(p.name); p = p.parent) depth++
      return drive(b, depth)!
    })
    if (this.idle) this.play(this.idle, 0)
  }

  play(name: string | null, fade = 0.45) {
    const next = name ? this.actions.get(name) ?? null : null
    if (next === this.current) return
    this.current?.fadeOut(fade)
    next?.reset().setEffectiveWeight(1).fadeIn(fade).play()
    this.current = next
  }

  findBone(re: RegExp) {
    return this.bones.find((b) => re.test(b.name))
  }

  /** `pat` is a hand on the head: how firmly, and from which side. */
  update(dt: number, pointer: { x: number; y: number }, wind: number, calm: boolean, pat = { amount: 0, side: 0 }) {
    // Put back the clip's own pose before mixing, or the layered motion would accumulate.
    const driven = [this.head, this.spine, ...this.sway]
    for (const d of driven) d?.bone.quaternion.copy(d.pure)
    this.mixer.update(dt)
    for (const d of driven) d?.pure.copy(d.bone.quaternion)
    if (calm) return

    this.t += dt
    const free = 1 - pat.amount * 0.8
    this.look.x = THREE.MathUtils.damp(this.look.x, pointer.x * 0.38 * free, 3, dt)
    this.look.y = THREE.MathUtils.damp(this.look.y, -pointer.y * 0.18 * free, 3, dt)
    // She leans into the hand and nods gently under it.
    this.lean = THREE.MathUtils.damp(this.lean, -pat.side * pat.amount * 0.2, 6, dt)
    const bow = pat.amount * (0.12 + Math.sin(this.t * 3.6) * 0.018)
    if (this.spine) this.rotateWorld(this.spine.bone, Math.sin(this.t * 1.5) * 0.014, this.look.x * 0.22, this.lean * 0.25)
    if (this.head) this.rotateWorld(this.head.bone, this.look.y + bow + Math.sin(this.t * 1.5 - 0.6) * 0.012, this.look.x, this.lean + Math.sin(this.t * 0.45) * 0.025)
    for (const s of this.sway) {
      const a = wind * (0.012 + s.depth * 0.012)
      this.e.set(Math.sin(this.t * 1.7 + s.phase * 0.4 - s.depth * 0.5) * a, 0, Math.sin(this.t * 1.25 - s.depth * 0.6) * a)
      s.bone.quaternion.multiply(this.q.setFromEuler(this.e))
    }
  }

  /** Bone axes differ between rigs, so rotate in the space of the model rather than the bone. */
  private rotateWorld(bone: THREE.Object3D, x: number, y: number, z: number) {
    this.p.identity()
    const root = this.mixer.getRoot() as THREE.Object3D
    for (let o = bone.parent; o && o !== root; o = o.parent) this.p.premultiply(o.quaternion)
    this.q.setFromEuler(this.e.set(x, y, z))
    const inv = this.p.clone().invert()
    bone.quaternion.premultiply(inv.multiply(this.q).multiply(this.p))
  }

  /** Rigs without clips are usually exported in a T-pose. Lower the arms so it reads as standing. */
  private relaxArms(root: THREE.Object3D) {
    root.updateMatrixWorld(true)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    for (const arm of this.bones.filter((x) => /upper_?arm|(left|right|[lr]_)arm$/i.test(x.name) && !/twist|roll/i.test(x.name))) {
      const child = arm.children.find((c) => /fore|lower|elbow/i.test(c.name)) ?? arm.children.find((c) => (c as THREE.Bone).isBone)
      if (!child) continue
      const dir = child.getWorldPosition(b).sub(arm.getWorldPosition(a)).normalize()
      if (Math.abs(dir.y) > 0.75) continue
      const goal = new THREE.Vector3(Math.sign(dir.x) * 0.28, -0.96, 0.04).normalize()
      const turn = new THREE.Quaternion().setFromUnitVectors(dir, goal)
      const parent = arm.parent!.getWorldQuaternion(new THREE.Quaternion())
      arm.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
      arm.updateMatrixWorld(true)
    }
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot())
  }
}
