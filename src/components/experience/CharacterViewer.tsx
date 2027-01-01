import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { CHARACTERS, clipFor, type Slot } from '../../config/characters'
import { device } from '../../hooks/useDeviceCapabilities'
import { live, useStore } from '../../hooks/useCharacterState'
import { dualWeight } from '../../lib/director'
import { OUT, U } from '../../lib/glsl'
import { glow, pat, touch } from '../../lib/reactions'
import { InteractiveHotspots } from './InteractiveHotspots'
import { movePin } from './Pins'

/** Marks a slot with no model yet: a shaft of light where the character will stand. */
function EmptySlot({ slot }: { slot: Slot }) {
  const mesh = useRef<THREE.Mesh>(null!)
  const at = useMemo(() => new THREE.Vector3(), [])
  const h = CHARACTERS[slot].height
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { ...U, uO: { value: 0 }, uC: { value: slot === 'sam' ? new THREE.Color(2, 0.6, 0.12) : new THREE.Color(1.1, 1.15, 0.7) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uTime,uO; uniform vec3 uC; varying vec2 vUv;
    void main(){ float s = .5+.5*sin(vUv.x*50.+sin(uTime*.4+vUv.x*12.)*3.); float a = pow(clamp(1.-vUv.y,0.,1.),2.6)*(.03+.14*s*s) + smoothstep(.01,.0,vUv.y)*1.1;
      gl_FragColor = vec4(uC*a*uO, 1.); ${OUT} }`,
  }), [slot])
  useFrame(({ camera, size }) => {
    const o = live.present[slot]
    mat.uniforms.uO.value = o
    movePin(`slot-${slot}`, mesh.current.getWorldPosition(at), camera, size, THREE.MathUtils.smoothstep(o, 0.55, 1))
  })
  return (
    <mesh ref={mesh} material={mat} position-y={h / 2}><cylinderGeometry args={[0.6, 0.42, h, 64, 1, true]} /></mesh>
  )
}

function Character({ slot }: { slot: Slot }) {
  const group = useRef<THREE.Group>(null!)
  const model = useStore((s) => s.models[slot].model)
  const clip = useStore((s) => s.models[slot].clip)
  const { gl, camera, scene } = useThree()

  const section = useStore((s) => s.section)
  const answer = useStore((s) => s.react[slot]?.clip)
  const pose = model ? answer ?? clipFor(slot, clip, model.clips, model.animator.idle, section) : null
  useEffect(() => { model?.animator.play(pose, answer ? 0.45 : 0.9) }, [model, pose, answer])
  const spot = useMemo(() => new THREE.Vector3(), [])
  // Build shaders ahead of time so the first reveal does not stutter.
  useEffect(() => { if (model) void gl.compileAsync(model.root, camera, scene) }, [model, gl, camera, scene])

  useFrame((state, raw) => {
    const dt = Math.min(raw, 0.05)
    const present = live.present[slot]
    const g = group.current
    const dual = dualWeight()
    const side = slot === 'sam' ? 1 : -1
    const active = useStore.getState().dual === slot
    const narrow = state.size.width / state.size.height < 0.85
    const goalX = side * (narrow ? 0.55 : active ? 0.85 : 1.25) * dual
    const goalZ = (active ? 0.45 : -0.9) * dual
    g.position.x = THREE.MathUtils.damp(g.position.x, goalX, 3.5, dt)
    g.position.z = THREE.MathUtils.damp(g.position.z, goalZ, 3.5, dt)
    // In the shared scene they stand turned slightly towards each other.
    g.rotation.y = live.yaw * (dual > 0.5 && !active ? 0 : 1) - side * 0.22 * dual
    g.visible = present > 0.015
    if (!model || present < 0.6) {
      touch[slot].on = false
      if (slot === 'firefly') touch.head.on = false
    }
    if (!model) return
    model.dissolve.uReveal.value = present
    if (!g.visible) return
    const calm = device.reducedMotion
    model.animator.update(dt, live.dragging ? { x: 0, y: 0 } : live.pointer, 1 + live.mix * 0.6 + live.pulse * 3, calm, slot === 'firefly' ? pat : undefined)
    model.trackHead()
    const { models, react } = useStore.getState()
    model.face.update(dt, slot === 'firefly' && pat.active ? 'content' : react[slot]?.mood ?? models[slot].mood ?? CHARACTERS[slot].faces[pose ?? ''] ?? 'calm', calm)
    if (slot === 'sam') model.dissolve.uGlow.value = glow.sam
    if (present >= 0.6) {
      // Where the visitor can touch, measured on screen.
      const { width, height } = state.size
      const cam = state.camera as THREE.PerspectiveCamera
      const px = (d: number) => (d * height) / (2 * Math.tan((cam.fov * THREE.MathUtils.DEG2RAD) / 2))
      const head = model.dissolve.uHeadPos.value
      const dist = cam.position.distanceTo(head)
      spot.copy(head).addScaledVector(model.dissolve.uHeadUp.value, slot === 'firefly' ? 0.045 : 0).project(cam)
      const b = touch[slot]
      b.on = true
      b.x = ((spot.x + 1) * width) / 2
      b.top = ((1 - spot.y) * height) / 2 - px(0.2 / dist)
      b.r = px((slot === 'sam' ? 0.42 : 0.2) / dist)
      if (slot === 'firefly') Object.assign(touch.head, { on: true, x: b.x, y: ((1 - spot.y) * height) / 2, r: px(0.145 / dist) })
      b.bottom = ((1 - spot.set(g.position.x, 0, g.position.z).project(cam).y) * height) / 2
    }
    // Rigs without a skeleton still breathe.
    if (!model.animator.bones.length && !calm) g.position.y = Math.sin(state.clock.elapsedTime * 1.2) * 0.012
  }, -1)

  return (
    <group ref={group}>
      {model ? <primitive object={model.root} /> : <EmptySlot slot={slot} />}
      {slot === 'sam' && <InteractiveHotspots slot={slot} />}
    </group>
  )
}

export const FireflyModel = () => <Character slot="firefly" />
export const SAMModel = () => <Character slot="sam" />
