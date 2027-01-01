import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Environment as EnvMap, Lightformer } from '@react-three/drei'
import { device } from '../../hooks/useDeviceCapabilities'
import { live } from '../../hooks/useCharacterState'

const C = (a: string, b: string) => [new THREE.Color(a), new THREE.Color(b)] as const
const KEY = C('#fff0d6', '#ff8a4a')
// Kept warm in the meadow: green fill light makes skin look ill.
const SKY = C('#fff4ec', '#22403a')
const EARTH = C('#f0d3c4', '#5a1d08')
const RIM = C('#ffd3dc', '#35ffa6')
const lerp = THREE.MathUtils.lerp

/** Each light has a meadow value and a forge value. The world mix picks the point between. */
export function LightingRig() {
  const key = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const rim = useRef<THREE.SpotLight>(null!)
  const under = useRef<THREE.PointLight>(null!)
  useFrame(({ scene, clock }) => {
    const m = live.mix
    key.current.color.lerpColors(KEY[0], KEY[1], m)
    key.current.intensity = lerp(1.9, 1.6, m)
    hemi.current.color.lerpColors(SKY[0], SKY[1], m)
    hemi.current.groundColor.lerpColors(EARTH[0], EARTH[1], m)
    hemi.current.intensity = lerp(1.25, 0.8, m)
    rim.current.color.lerpColors(RIM[0], RIM[1], m)
    rim.current.intensity = lerp(22, 120, m) + live.pulse * 80
    const t = clock.elapsedTime
    under.current.intensity = m * (9 + Math.sin(t * 7) * 1.2 + Math.sin(t * 17.3) * 0.9)
    scene.environmentIntensity = lerp(0.16, 0.6, m)
  })
  return (
    <>
      <directionalLight ref={key} position={[2.4, 4.2, 3.4]} castShadow={device.shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-2.4, 2.4, 3, -1.2, 0.5, 12]} />
      </directionalLight>
      <hemisphereLight ref={hemi} />
      <spotLight ref={rim} position={[-2.6, 3.6, -3.4]} angle={0.7} penumbra={0.8} />
      <pointLight ref={under} position={[0.9, 0.35, 1.3]} color="#ff6a1c" distance={7} />
      <EnvMap resolution={128} frames={1}>
        <color attach="background" args={['#20302c']} />
        <Lightformer intensity={2.2} position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[8, 4, 1]} color="#f4fff8" />
        <Lightformer intensity={1.6} position={[-5, 1.5, -1]} rotation-y={Math.PI / 2} scale={[5, 1.2, 1]} color="#9dffd2" />
        <Lightformer intensity={1.6} position={[5, 1, 0]} rotation-y={-Math.PI / 2} scale={[5, 0.8, 1]} color="#ffc49a" />
        <Lightformer intensity={0.9} position={[0, 0.8, 6]} scale={[7, 0.5, 1]} color="#ffffff" />
      </EnvMap>
    </>
  )
}
