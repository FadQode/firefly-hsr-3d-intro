import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { Shot } from '../../config/shots'
import { device } from '../../hooks/useDeviceCapabilities'
import { live, useStore } from '../../hooks/useCharacterState'
import { canZoom, direct, shotOf, span } from '../../lib/director'

const KEYS: (keyof Shot)[] = ['az', 'dist', 'y', 'ty', 'fov', 'sx', 'sy']

/** Blends the shots of the two nearest sections, then adds drift, parallax and the visitor's own zoom. */
export function CameraController() {
  const now = useRef<Shot | null>(null)
  const par = useRef({ x: 0, y: 0 })
  const target = useRef(new THREE.Vector3())

  useFrame((state, raw) => {
    const dt = Math.min(raw, 0.05)
    direct(dt)
    const cam = state.camera as THREE.PerspectiveCamera
    const { width, height } = state.size
    const portrait = width / height < 0.85
    const { a, b, t } = span()
    const A = shotOf(a)
    const B = shotOf(b)
    const goal = {} as Shot
    for (const k of KEYS) goal[k] = THREE.MathUtils.lerp(A[k], B[k], t)
    if (portrait) {
      goal.dist *= Math.min(1.75, 0.95 / (width / height) + 0.15) * (goal.dist < 2 ? 0.85 : 1)
      goal.sx = 0
      goal.sy = useStore.getState().explore ? 0 : -0.13
    } else if (useStore.getState().explore) goal.sx = 0

    const n = (now.current ??= { ...goal })
    for (const k of KEYS) n[k] = THREE.MathUtils.damp(n[k], goal[k], 3.2, dt)

    const calm = device.reducedMotion
    const time = state.clock.elapsedTime
    const p = par.current
    p.x = THREE.MathUtils.damp(p.x, calm ? 0 : live.pointer.x, 2.5, dt)
    p.y = THREE.MathUtils.damp(p.y, calm ? 0 : live.pointer.y, 2.5, dt)
    const drift = calm ? 0 : Math.sin(time * 0.16) * 0.16
    const az = n.az + drift + p.x * 0.09
    const zoom = canZoom() ? live.zoom : 1
    const dist = n.dist * zoom * (1 - live.pulse * 0.07)
    const up = n.y + p.y * 0.12 + live.pitch * dist * 0.6 + (calm ? 0 : Math.sin(time * 0.23) * 0.03)
    // Closer in, look at the face instead of the waist.
    const look = zoom < 1 ? THREE.MathUtils.lerp(n.ty, Math.max(n.ty, 1.42), (1 - zoom) * 1.3) : n.ty

    cam.position.set(Math.sin(az) * dist, Math.max(0.16, up), Math.cos(az) * dist)
    if (live.pulse > 0.02 && !calm) cam.position.x += Math.sin(time * 47) * 0.008 * live.pulse
    cam.lookAt(target.current.set(0, look, 0))
    cam.fov = n.fov
    cam.setViewOffset(width, height, -n.sx * width, -n.sy * height, width, height)
  }, -2)
  return null
}
