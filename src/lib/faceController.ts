import * as THREE from 'three'
import { EXPRESSIONS, type Face, type Mood } from '../config/expressions'

type Control = keyof Face
const CONTROLS: Control[] = ['blinkLeft', 'blinkRight', 'joyLeft', 'joyRight', 'wide', 'browUp', 'browTilt', 'smile', 'open', 'round']

/** Eases the face from one expression to the next, and blinks on its own. */
export class FaceController {
  private meshes: THREE.Mesh[] = []
  private now = Object.fromEntries(CONTROLS.map((c) => [c, 0])) as Record<Control, number>
  private wait = 2
  private lid = 1
  private blush = 0
  private uBlush: { value: number }

  constructor(root: THREE.Object3D, uBlush: { value: number }) {
    this.uBlush = uBlush
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.morphTargetDictionary && 'blinkLeft' in m.morphTargetDictionary) this.meshes.push(m)
    })
  }

  /** False when the loaded file has no face controls. */
  get ready() { return this.meshes.length > 0 }

  update(dt: number, mood: Mood, calm: boolean) {
    if (!this.ready) return
    const goal: { face: Face; blush?: number } = EXPRESSIONS[mood]
    for (const c of CONTROLS) this.now[c] = THREE.MathUtils.damp(this.now[c], goal.face[c] ?? 0, /blink|joy/.test(c) ? 15 : 10, dt)
    this.uBlush.value = this.blush = THREE.MathUtils.damp(this.blush, goal.blush ?? 0, 3, dt)

    // A blink runs from 0 to 1: shut in the first third, open again over the rest.
    this.wait -= dt
    if (this.wait <= 0 && !calm) {
      this.lid = 0
      this.wait = Math.random() < 0.16 ? 0.28 : 2 + Math.random() * 3.6
    }
    this.lid = Math.min(1, this.lid + dt / 0.21)
    const shut = this.lid < 0.34 ? this.lid / 0.34 : 1 - THREE.MathUtils.smoothstep(this.lid, 0.42, 1)

    for (const m of this.meshes) {
      const at = m.morphTargetDictionary!
      const w = m.morphTargetInfluences!
      for (const c of CONTROLS) {
        if (at[c] === undefined) continue
        const joy = c === 'blinkLeft' ? this.now.joyLeft : c === 'blinkRight' ? this.now.joyRight : null
        // Two ways of closing the same lid must not add up.
        w[at[c]] = joy === null ? this.now[c] : Math.max(this.now[c], shut) * (1 - joy)
      }
      if (at.wide !== undefined) w[at.wide] *= 1 - shut
    }
  }
}
