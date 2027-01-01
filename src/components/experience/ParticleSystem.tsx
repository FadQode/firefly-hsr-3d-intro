import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { device } from '../../hooks/useDeviceCapabilities'
import { live } from '../../hooks/useCharacterState'
import { dualWeight } from '../../lib/director'
import { OUT, U, WORLD } from '../../lib/glsl'

/** One set of points for both worlds: the fireflies themselves become the embers. */
function Motes() {
  const dpr = useThree((s) => s.viewport.dpr)
  const points = useMemo(() => {
    const n = device.particles
    const g = new THREE.BufferGeometry()
    const seed = new Float32Array(n * 4).map(() => Math.random())
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aS', new THREE.BufferAttribute(seed, 4))
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uScale: { value: 1 } },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${WORLD}
      attribute vec4 aS; uniform float uScale; varying vec3 vC; varying float vA, vHot;
      void main(){
        float t = uTime*(.25+aS.w*.4);
        vec3 a = vec3((aS.x-.5)*15., .12+aS.y*aS.y*4.2, (aS.z-.5)*13.);
        a += vec3(sin(t+aS.z*30.)*.7, sin(t*1.7+aS.x*40.)*.28, cos(t*.8+aS.y*30.)*.7);
        float y = fract(aS.y + uTime*(.05+aS.w*.09));
        float tw = aS.x*6.283 + y*2.2; float rad = .5+aS.z*7.5;
        vec3 b = vec3(cos(tw)*rad, y*6., sin(tw)*rad); b.x += sin(uTime+aS.w*20.)*.3*y;
        float w = burnt(a.xz);
        vec3 p = mix(a,b,w); p += normalize(p+vec3(0.,.4,0.))*uPulse*1.6;
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
        float dust = step(.6,aS.w);
        float blink = pow(.5+.5*sin(uTime*(.8+aS.x*1.6)+aS.z*50.), 2.);
        float fire = smoothstep(0.,.08,y)*(1.-smoothstep(.45,1.,y));
        float size = mix(mix(.11+.07*aS.x,.02,dust), .016+.05*aS.x*aS.x, w);
        gl_PointSize = min(size*uScale/-mv.z, 90.);
        vec3 fly = mix(vec3(1.7,1.35,.35), vec3(.7,1.6,.75), step(.5,aS.z));
        vec3 emb = aS.z > .82 ? vec3(.25,2.2,1.1) : vec3(3.2,.85,.12);
        vC = mix(mix(fly, vec3(1.), dust), emb, w);
        vA = mix(mix(.15+.85*blink,.45,dust), fire, w) * smoothstep(.2,1.,-mv.z);
        vHot = w;
      }`,
      fragmentShader: `varying vec3 vC; varying float vA, vHot;
      void main(){
        float r = length(gl_PointCoord-.5)*2.; if (r > 1.) discard;
        float core = smoothstep(.22,.0,r), halo = pow(max(1.-r,0.),2.6);
        float a = (core + halo*.5)*vA;
        gl_FragColor = vec4(vC*a, a*mix(.55,.0,vHot));
        ${OUT}
      }`,
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.renderOrder = 5
    return p
  }, [])
  useFrame(({ size, camera }) => {
    const f = (camera as THREE.PerspectiveCamera).fov * THREE.MathUtils.DEG2RAD
    ;(points.material as THREE.ShaderMaterial).uniforms.uScale.value = (size.height * dpr) / (2 * Math.tan(f / 2))
  })
  return <primitive object={points} />
}

/** Plasma that coils round the armor while it is present. */
function PlasmaTrails() {
  const ref = useRef<THREE.Group>(null!)
  const { mats, geos } = useMemo(() => {
    const geos = [0, 1, 2].map((k) => {
      const pts = Array.from({ length: 50 }, (_, i) => {
        const t = i / 49
        const a = k * 2.1 + t * (5.5 + k)
        const r = 1.15 + Math.sin(t * 7 + k) * 0.22 - t * 0.25
        return new THREE.Vector3(Math.cos(a) * r, 0.1 + t * (2.1 + k * 0.35), Math.sin(a) * r)
      })
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.011, 5)
    })
    const mats = geos.map((_, k) => new THREE.ShaderMaterial({
      uniforms: { ...U, uO: { value: 0 }, uC: { value: k === 1 ? new THREE.Color(3, 0.75, 0.1) : new THREE.Color(0.15, 2.4, 1.2) }, uK: { value: k } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime,uO,uK; uniform vec3 uC; varying vec2 vUv;
      void main(){ float f = fract(vUv.x*1.4 - uTime*(.28+uK*.07) + uK*.3); float a = pow(f,5.)*smoothstep(1.,.96,f)*smoothstep(0.,.08,vUv.x)*smoothstep(1.,.85,vUv.x);
        gl_FragColor = vec4(uC*a*uO, 1.); ${OUT} }`,
    }))
    return { mats, geos }
  }, [])
  useFrame(() => {
    const o = live.present.sam * live.mix * (1 - dualWeight())
    ref.current.visible = o > 0.02
    for (const m of mats) m.uniforms.uO.value = o
  })
  return <group ref={ref}>{geos.map((g, i) => <mesh key={i} geometry={g} material={mats[i]} />)}</group>
}

/** The seam between them in the duality scene. */
function EnergySeam() {
  const mesh = useMemo(() => new THREE.Mesh(new THREE.PlaneGeometry(1.6, 7), new THREE.ShaderMaterial({
    uniforms: { ...U, uO: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `${WORLD} uniform float uO; varying vec2 vUv;
    void main(){
      float x = (vUv.x-.5)*1.6, y = vUv.y*7.;
      float l = 0.;
      for (int i=0;i<3;i++){ float k = float(i); float o = (noise(vec2(y*(1.1+k*.7) - uTime*(1.1+k*.5), k*9.+uTime*.3))-.5)*(.28+k*.16);
        l += .0055/(abs(x+o)+.004); }
      vec3 c = mix(vec3(.35,1.5,.95), vec3(2.2,.65,.12), smoothstep(-.12,.12,x + (uMix-.5)*.3));
      float fade = smoothstep(0.,.05,vUv.y)*smoothstep(1.,.45,vUv.y)*smoothstep(.8,.2,abs(x));
      gl_FragColor = vec4(c*l*fade*uO*(1.+uPulse*2.), 1.); ${OUT}
    }`,
  })), [])
  useFrame(({ camera }) => {
    const o = dualWeight()
    mesh.visible = o > 0.01
    mesh.material.uniforms.uO.value = o * 0.8
    mesh.rotation.y = Math.atan2(camera.position.x, camera.position.z)
  })
  return <primitive object={mesh} position={[0, 3.4, -0.35]} />
}

export function ParticleSystem() {
  return (<><Motes /><PlasmaTrails /><EnergySeam /></>)
}
