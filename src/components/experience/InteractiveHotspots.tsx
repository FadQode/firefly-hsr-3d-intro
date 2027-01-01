import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { CHARACTERS, type Slot } from '../../config/characters'
import { live, useStore } from '../../hooks/useCharacterState'
import { movePin } from './Pins'

/** Dense meshes skip the raycast, which is slow on skinned geometry. */
const RAYCAST_LIMIT = 40000

/** Points pinned to bones where the rig has them, and to proportions of the body where it does not. */
export function InteractiveHotspots({ slot }: { slot: Slot }) {
  const { hotspots, height } = CHARACTERS[slot]
  const model = useStore((s) => s.models[slot].model)
  const group = useRef<THREE.Group>(null!)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const seen = useRef<number[]>(hotspots.map(() => 1))
  const fade = useRef<number[]>(hotspots.map(() => 0))
  const tick = useRef(0)
  const [p, dir, bonePos] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], [])
  const bones = useMemo(() => hotspots.map((h) => h.bone && model?.animator.findBone(h.bone)), [hotspots, model])

  useFrame(({ camera, size }, dt) => {
    if (!model) return
    const near = THREE.MathUtils.smoothstep(1 - Math.abs(live.scene - 2), 0.55, 0.95) * live.present[slot]
    const g = group.current
    const test = ++tick.current % 6 === 0 ? (tick.current / 6) % hotspots.length : -1
    hotspots.forEach((h, i) => {
      p.set(h.at[0] * height, h.at[1] * height, h.at[2] * height)
      const bone = bones[i]
      if (bone) {
        g.worldToLocal(bone.getWorldPosition(bonePos))
        p.set(bonePos.x, bonePos.y, bonePos.z + h.at[2] * height)
      }
      const lx = p.x
      const lz = p.z
      g.localToWorld(p)
      if (i === test && near > 0.5) {
        dir.copy(p).sub(camera.position)
        const dist = dir.length()
        if (model.triangles < RAYCAST_LIMIT) {
          ray.set(camera.position, dir.normalize())
          ray.far = dist - 0.2
          seen.current[i] = ray.intersectObject(model.root, true).length ? 0.2 : 1
        } else {
          const cam = Math.atan2(camera.position.x, camera.position.z) - g.parent!.rotation.y
          seen.current[i] = lx * Math.sin(cam) + lz * Math.cos(cam) < -0.08 ? 0.2 : 1
        }
      }
      fade.current[i] = THREE.MathUtils.damp(fade.current[i], near * seen.current[i], 6, dt)
      movePin(`spot-${h.id}`, p, camera, size, fade.current[i])
    })
  })
  return <group ref={group} />
}
