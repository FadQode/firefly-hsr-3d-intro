import * as THREE from 'three'
import type { Slot } from '../config/characters'
import { ANGLES, SHOTS, type Shot } from '../config/shots'
import { GIRL, STORY, type Beat } from '../config/story'
import { live, useStore } from '../hooks/useCharacterState'
import { ensureModel } from './assetRegistry'
import { U } from './glsl'
import { tickReactions } from './reactions'

export const SECTIONS = ['home', 'firefly', 'sam', 'duality', 'story', 'gallery', 'closing'] as const
const [HOME, GIRLS, SAM, DUAL, STORYS, GALLERY] = [0, 1, 2, 3, 4, 5]

const beatIndex = (beats: Beat[], p: number) => Math.min(beats.length - 1, Math.floor(p * beats.length))
export const beatFor = (section: number): Beat | null =>
  section === GIRLS ? GIRL[beatIndex(GIRL, live.local[GIRLS])] : section === STORYS ? STORY[beatIndex(STORY, live.local[STORYS])] : null

function worldOf(i: number): number {
  const s = useStore.getState()
  if (i === SAM) return 1
  if (i === DUAL) return s.dual === 'sam' ? 1 : 0
  if (i === GALLERY) return s.galleryWorld === 'auto' ? Number(s.gallery === 'sam') : Number(s.galleryWorld === 'forge')
  return beatFor(i)?.world ?? 0
}

function presence(i: number, slot: Slot): number {
  if (i === DUAL) return 1
  const who = i === SAM ? 'sam' : i === GALLERY ? useStore.getState().gallery : beatFor(i)?.slot ?? 'firefly'
  return Number(who === slot)
}

export function shotOf(i: number): Shot {
  const s = useStore.getState()
  let shot = { ...SHOTS[i], ...beatFor(i)?.shot }
  if (i === GIRLS && s.angle) shot = { ...shot, ...ANGLES.find((a) => a.id === s.angle)!.shot }
  if (i === GALLERY && s.gallery === 'sam') shot = { ...shot, dist: 7, ty: 1.3 }
  return shot
}

/** Which two sections we sit between, and how far along. */
export function span() {
  const a = Math.min(SHOTS.length - 1, Math.floor(live.scene))
  const b = Math.min(SHOTS.length - 1, a + 1)
  return { a, b, t: THREE.MathUtils.smootherstep(live.scene - a, 0, 1) }
}

export const dualWeight = () => THREE.MathUtils.smoothstep(1 - Math.abs(live.scene - DUAL), 0.15, 0.9)
export const canZoom = () => [GIRLS, SAM, DUAL, GALLERY].includes(Math.round(live.scene))

let world = ''
export function direct(dt: number) {
  live.frames++
  const { a, b, t } = span()
  const s = useStore.getState()
  const target = THREE.MathUtils.lerp(worldOf(a), worldOf(b), t)
  live.mix = THREE.MathUtils.damp(live.mix, target, 2.6, dt)
  if (Math.abs(live.mix - target) < 0.002) live.mix = target
  for (const slot of ['firefly', 'sam'] as Slot[]) {
    const p = THREE.MathUtils.lerp(presence(a, slot), presence(b, slot), t)
    live.present[slot] = THREE.MathUtils.damp(live.present[slot], p, 3.4, dt)
    if (Math.abs(live.present[slot] - p) < 0.002) live.present[slot] = p
  }
  live.pulse = THREE.MathUtils.damp(live.pulse, 0, 2.2, dt)
  tickReactions(dt)

  if (live.dragging) live.homing = false
  else {
    if (live.homing) {
      live.yaw = THREE.MathUtils.damp(live.yaw, 0, 5, dt)
      if (Math.abs(live.yaw) < 0.005) { live.yaw = 0; live.homing = false }
    }
    live.yaw += live.yawVel * dt
    live.yawVel = THREE.MathUtils.damp(live.yawVel, 0, 3, dt)
    // Outside the viewer sections she always turns back to face the visitor.
    if (!canZoom()) {
      live.yaw = THREE.MathUtils.damp(live.yaw, Math.round(live.yaw / (Math.PI * 2)) * Math.PI * 2, 2, dt)
      live.pitch = THREE.MathUtils.damp(live.pitch, 0, 2, dt)
      live.zoom = THREE.MathUtils.damp(live.zoom, 1, 2, dt)
    }
  }

  U.uTime.value += dt
  U.uMix.value = live.mix
  U.uPulse.value = live.pulse

  const section = Math.round(live.scene)
  const beat = section === GIRLS ? beatIndex(GIRL, live.local[GIRLS]) : section === STORYS ? beatIndex(STORY, live.local[STORYS]) : 0
  if (section !== s.section || beat !== s.beat) {
    s.set({ section, beat, ...(section !== s.section ? { hotspot: null, angle: null } : { angle: section === GIRLS ? null : s.angle }) })
  }
  if (live.scene > HOME + 0.35) void ensureModel('sam')

  const w = live.mix > 0.45 ? 'forge' : 'meadow'
  if (w !== world) document.documentElement.dataset.world = world = w
  document.documentElement.style.setProperty('--mix', live.mix.toFixed(3))
}
