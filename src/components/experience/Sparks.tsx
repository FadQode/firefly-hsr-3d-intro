import { useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { device } from '../../hooks/useDeviceCapabilities'
import { useStore } from '../../hooks/useCharacterState'
import { OUT, U } from '../../lib/glsl'
import { sparks } from '../../lib/reactions'

const N = 96

/** Small lights that rise when the visitor pats her or salutes SAM. Hers are fireflies. */
export function Sparks() {
  const dpr = useThree((s) => s.viewport.dpr)
  const points = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    // Birth time, random, kind (0 hers, 1 SAM's), random.
    g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(N * 4).fill(-99), 4))
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uScale: { value: 1 } },
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aB; uniform float uTime,uScale; varying float vA,vKind; varying vec3 vC;
      void main(){
        float t = (uTime-aB.x)/(1.1+aB.y*.9);
        vKind = aB.z;
        vec3 p = position;
        p.y += t*(.2+aB.y*.16)*(1.+vKind*1.6);
        p.x += sin(t*5.+aB.w*40.)*.03*(1.+vKind) + (aB.w-.5)*t*.2*(1.+vKind*3.);
        p.z += (aB.y-.5)*t*.2*(1.+vKind*3.);
        vA = t<0.||t>1. ? 0. : smoothstep(0.,.12,t)*(1.-smoothstep(.55,1.,t));
        vC = vKind>.5 ? mix(vec3(3.,.8,.12),vec3(.3,2.2,1.2),step(.72,aB.w)) : mix(vec3(1.7,1.4,.45), vec3(.75,1.6,.8), step(.6,aB.w));
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = vA>0. ? projectionMatrix*mv : vec4(2.,2.,2.,1.);
        gl_PointSize = min((.034+.016*vKind)*(.7+.6*aB.y)*uScale/-mv.z, 64.);
      }`,
      fragmentShader: `varying float vA,vKind; varying vec3 vC;
      void main(){
        vec2 q = (gl_PointCoord-.5)*2.; float r = length(q), a = smoothstep(.34,.0,r) + pow(max(1.-r,0.),2.6)*.6;
        a *= vA; if (a<.01) discard;
        gl_FragColor = vec4(vC*a, a*mix(.7,.1,vKind)); ${OUT}
      }`,
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.renderOrder = 6
    return p
  }, [])
  const next = useMemo(() => ({ i: 0 }), [])

  useFrame(({ size, camera }) => {
    const f = (camera as THREE.PerspectiveCamera).fov * THREE.MathUtils.DEG2RAD
    ;(points.material as THREE.ShaderMaterial).uniforms.uScale.value = (size.height * dpr) / (2 * Math.tan(f / 2))
    if (!sparks.length) return
    const pos = points.geometry.attributes.position as THREE.BufferAttribute
    const born = points.geometry.attributes.aB as THREE.BufferAttribute
    for (const s of sparks.splice(0)) {
      const model = useStore.getState().models[s.slot].model
      if (!model || device.reducedMotion) continue
      const head = model.dissolve.uHeadPos.value
      const sam = s.slot === 'sam'
      for (let k = 0; k < s.n; k++) {
        const i = next.i++ % N
        const a = Math.random() * Math.PI * 2
        const r = sam ? 0.25 + Math.random() * 0.45 : 0.1 + Math.random() * 0.09
        pos.setXYZ(i, head.x + Math.cos(a) * r, head.y + (sam ? -1.5 * Math.random() : 0.03 + Math.random() * 0.12), head.z + Math.sin(a) * r)
        born.setXYZW(i, U.uTime.value + Math.random() * 0.15, Math.random(), Number(sam), Math.random())
      }
    }
    pos.needsUpdate = born.needsUpdate = true
  })
  return <primitive object={points} />
}
