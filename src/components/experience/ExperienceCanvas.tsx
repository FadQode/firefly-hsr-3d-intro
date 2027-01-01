import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, ChromaticAberration, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { BlendFunction, type ChromaticAberrationEffect } from 'postprocessing'
import { device } from '../../hooks/useDeviceCapabilities'
import { live, useStore, zoomBy } from '../../hooks/useCharacterState'
import { ensureModel } from '../../lib/assetRegistry'
import { canZoom } from '../../lib/director'
import { onBody, onHead, pat, poke, salute, stroke } from '../../lib/reactions'
import { stage } from '../../lib/stage'
import { CameraController } from './CameraController'
import { CharacterPass, StarRailTone } from './CharacterPass'
import { FireflyModel, SAMModel } from './CharacterViewer'
import { Environment } from './Environment'
import { LightingRig } from './LightingRig'
import { ParticleSystem } from './ParticleSystem'
import { Pins } from './Pins'
import { Sparks } from './Sparks'

function Effects() {
  const ca = useRef<ChromaticAberrationEffect>(null)
  const tone = useMemo(() => new StarRailTone(), [])
  useFrame(() => {
    // Only during the switch, where it reads as heat rather than a lens fault.
    const k = live.pulse * 0.0035
    ca.current?.offset.set(k, k * 0.4)
  })
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.25} radius={0.72} />
      <ChromaticAberration ref={ca} offset={new THREE.Vector2(0, 0)} radialModulation={false} modulationOffset={0} />
      <primitive object={tone} dispose={null} />
      <Vignette offset={0.32} darkness={0.36} />
      <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.09} />
    </EffectComposer>
  )
}

export function ExperienceCanvas() {
  const wrap = useRef<HTMLDivElement>(null!)
  const [dpr, setDpr] = useState(Math.min(devicePixelRatio, device.maxDpr))
  const [fx, setFx] = useState(!device.low)
  const [paused, setPaused] = useState(false)
  const explore = useStore((s) => s.explore)

  useEffect(() => {
    const vis = () => setPaused(document.hidden)
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])

  // Rub her head to pat her, tap SAM to salute. Drag anywhere else to turn, pinch or wheel to zoom. A plain wheel always scrolls the page unless in fullscreen view.
  useEffect(() => {
    const el = wrap.current
    const touches = new Map<number, { x: number; y: number }>()
    let gap = 0
    // A press that starts on her head pats instead of turning. A mouse can also just rub back and forth.
    let hand = -1
    let tap: { id: number; x: number; y: number; t: number } | null = null
    const rub = { x: 0, way: 0, turns: 0, t: 0 }
    const rubbing = (e: PointerEvent) => {
      const t = performance.now()
      if (t - rub.t > 1100) Object.assign(rub, { x: e.clientX, way: 0, turns: 0, t })
      const d = e.clientX - rub.x
      if (Math.abs(d) > 7) {
        if (rub.way && Math.sign(d) !== rub.way) rub.turns++
        Object.assign(rub, { x: e.clientX, way: Math.sign(d), t })
      }
      return rub.turns >= 2
    }
    const move = (e: PointerEvent) => {
      if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null
      if (hand === e.pointerId) stroke(e.clientX)
      else if (!touches.size && e.pointerType === 'mouse') {
        const over = e.target instanceof HTMLCanvasElement
        const head = over && onHead(e.clientX, e.clientY)
        if (head ? pat.active || rubbing(e) : (rub.turns = 0, false)) stroke(e.clientX)
        if (head || (over && onBody('sam', e.clientX, e.clientY))) el.dataset.touch = 'true'
        else delete el.dataset.touch
      }
      live.pointer.x = (e.clientX / innerWidth) * 2 - 1
      live.pointer.y = -((e.clientY / innerHeight) * 2 - 1)
      const prev = touches.get(e.pointerId)
      if (!prev) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) {
        const [p, q] = [...touches.values()]
        const d = Math.hypot(p.x - q.x, p.y - q.y)
        if (gap) zoomBy(gap / d)
        gap = d
        return
      }
      const dx = (e.clientX - prev.x) * 0.0075
      live.yaw += dx
      live.yawVel = THREE.MathUtils.clamp(dx * 45, -5, 5)
      if (e.pointerType === 'mouse' || useStore.getState().explore) {
        live.pitch = THREE.MathUtils.clamp(live.pitch + (e.clientY - prev.y) * 0.002, -0.25, 0.75)
      }
    }
    const down = (e: PointerEvent) => {
      if (e.button || !(e.target instanceof HTMLCanvasElement)) return
      if (!touches.size && hand < 0 && onHead(e.clientX, e.clientY)) {
        hand = e.pointerId
        stroke(e.clientX)
        return
      }
      tap = touches.size ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }
      if (!canZoom()) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      gap = 0
      live.dragging = true
      live.yawVel = 0
      el.dataset.drag = 'true'
    }
    const up = (e: PointerEvent) => {
      if (hand === e.pointerId) hand = -1
      if (tap?.id === e.pointerId) {
        if (e.type === 'pointerup' && performance.now() - tap.t < 450) {
          if (onBody('sam', tap.x, tap.y)) salute()
          else if (onBody('firefly', tap.x, tap.y)) poke()
        }
        tap = null
      }
      touches.delete(e.pointerId)
      gap = 0
      if (!touches.size) { live.dragging = false; delete el.dataset.drag }
    }
    const wheel = (e: WheelEvent) => {
      if (!useStore.getState().explore && !(e.ctrlKey && canZoom())) return
      e.preventDefault()
      zoomBy(Math.exp(e.deltaY * 0.0012))
    }
    el.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [])

  return (
    <div ref={wrap} className="stage" style={{ touchAction: explore ? 'none' : 'pan-y' }}>
      <Canvas
        shadows={device.shadows ? 'soft' : false}
        dpr={dpr}
        frameloop={paused ? 'never' : 'always'}
        camera={{ position: [1, 1, 4.6], fov: 32, near: 0.1, far: 120 }}
        gl={{ antialias: !fx, powerPreference: 'high-performance', stencil: false }}
        onCreated={({ gl, camera }) => { gl.toneMapping = THREE.NeutralToneMapping; Object.assign(stage, { gl, camera }); void ensureModel('firefly') }}
      >
        <PerformanceMonitor
          bounds={() => [42, 58]}
          flipflops={4}
          onDecline={() => { if (dpr > 0.8) setDpr((d) => Math.max(0.75, d - 0.25)); else setFx(false) }}
          onIncline={() => setDpr((d) => Math.min(Math.min(devicePixelRatio, device.maxDpr), d + 0.25))}
          onFallback={() => setDpr(0.85)}
        />
        <CameraController />
        <LightingRig />
        <Environment />
        <FireflyModel />
        <SAMModel />
        <ParticleSystem />
        <Sparks />
        {!device.low && <CharacterPass />}
        {fx && <Effects />}
      </Canvas>
      <Pins />
    </div>
  )
}
