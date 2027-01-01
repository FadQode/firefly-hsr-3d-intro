import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { device } from '../../hooks/useDeviceCapabilities'
import { live } from '../../hooks/useCharacterState'
import { OUT, U, WORLD } from '../../lib/glsl'

const rand = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x) }

function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `${WORLD}
    varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir); float y = d.y;
      float s = max(dot(d, normalize(vec3(-.5,.26,-.82))), 0.);
      vec3 col = vec3(0.);
      if (uMix < .999) {
        vec3 A = mix(vec3(.74,.47,.27), vec3(.13,.42,.35), smoothstep(0.,.24,y));
        A = mix(A, vec3(.012,.11,.18), smoothstep(.12,.65,y));
        A += vec3(.9,.34,.2) * pow(s, 6.) * .28;
        float c = smoothstep(.50,.80, fbm(d.xz/(abs(y)+.16)*1.1 + uTime*.007));
        A = mix(A, vec3(.86,.50,.40), c * .42 * smoothstep(.02,.22,y));
        A += vec3(1.,.86,.62) * (pow(s,60.)*.22 + pow(s,2600.)*3.);
        float far = .035 + .085*noise(d.xz*3.1+4.) + .015*noise(d.xz*11.);
        float near = .012 + .05*noise(d.xz*4.7+9.) + .01*noise(d.xz*19.);
        A = mix(A, vec3(.13,.34,.31), smoothstep(.003,-.003,y-far));
        A = mix(A, vec3(.06,.22,.17), smoothstep(.003,-.003,y-near));
        A = mix(A, fogColor(), smoothstep(.045,-.01,y)*.85);
        col = A;
      }
      if (uMix > .001) {
        vec3 B = mix(vec3(.20,.05,.016), vec3(.004,.009,.009), smoothstep(-.02,.4,y));
        float smoke = fbm(d.xz/(abs(y)+.22)*1.1 + vec2(uTime*.025, -uTime*.01));
        B += vec3(.34,.085,.018) * smoothstep(.42,.85,smoke) * (1.-smoothstep(0.,.55,y));
        B += vec3(.0,.10,.055) * smoothstep(.55,.9, fbm(d.xz*3.+uTime*.03)) * smoothstep(.1,.6,y);
        float a = atan(d.x, d.z);
        float t1 = .015 + .17*pow(hash(vec2(floor(a*26.),3.)),4.);
        float t2 = .01 + .11*pow(hash(vec2(floor(a*41.),7.)),3.);
        B = mix(B, vec3(.05,.016,.008), smoothstep(.002,-.002,y-t1));
        B = mix(B, vec3(.014,.007,.005), smoothstep(.002,-.002,y-t2));
        B += vec3(1.,.28,.05) * exp(-abs(y+.005)*38.) * (.22+.08*sin(uTime*1.3));
        float m = smoothstep(0.,1., uMix*1.5 - .25 - y*.35);
        col = mix(col, B, m);
      }
      col += vec3(1.,.5,.2) * uPulse * .12;
      gl_FragColor = vec4(col, 1.);
      ${OUT}
    }`,
  }), [])
  return <mesh material={mat} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[70, 32, 24]} /></mesh>
}

function Ground() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vP; varying float vD; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `${WORLD}
    varying vec3 vP; varying float vD;
    vec2 vor(vec2 p){ vec2 n = floor(p), f = fract(p); float a = 8., b = 8.;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g = vec2(i,j); vec2 r = g + vec2(hash(n+g), hash(n+g+31.7)) - f; float d = dot(r,r);
        if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(vec2(a,b)); }
    void main(){
      vec2 p = vP.xz; float w = burnt(p), r = length(p);
      vec3 col = mix(vec3(.016,.062,.042), vec3(.06,.155,.085), fbm(p*1.4));
      if (w > .001) {
        vec2 v = vor(p*.8 + (noise(p*3.)-.5)*.35);
        float crack = 1.-smoothstep(.0,.07, v.y-v.x);
        float heat = fbm(p*.7 - uTime*.12);
        vec3 rock = vec3(.016,.014,.014) * (.5+fbm(p*6.));
        vec3 seam = mix(vec3(2.6,.55,.07), vec3(.12,1.5,.75), smoothstep(.55,.72,noise(p*.32+5.)));
        vec3 f = rock + seam * crack * smoothstep(.3,.75,heat) * (.35+1.1*exp(-r*.14));
        f += vec3(.3,.07,.012) * exp(-r*.55) * .5;
        col = mix(col, f, w);
      }
      col += vec3(5.,1.3,.18) * burnEdge(p);
      float ring = exp(-abs(r - (1.-uPulse)*9.)*2.2) * uPulse;
      col += mix(vec3(.5,1.2,.8), vec3(1.6,.6,.15), uMix) * ring;
      gl_FragColor = vec4(addFog(col, vD), 1.);
      ${OUT}
    }`,
  }), [])
  const geo = useMemo(() => new THREE.CircleGeometry(46, 48).rotateX(-Math.PI / 2), [])
  return (
    <>
      <mesh geometry={geo} material={mat} />
      {device.shadows && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.012} receiveShadow>
          <planeGeometry args={[9, 9]} />
          <shadowMaterial opacity={0.42} color="#04120e" />
        </mesh>
      )}
    </>
  )
}

function Grass() {
  const mesh = useMemo(() => {
    const blade = new THREE.PlaneGeometry(1, 1, 1, 3).translate(0, 0.5, 0)
    const g = new THREE.InstancedBufferGeometry()
    g.index = blade.index
    g.setAttribute('position', blade.attributes.position)
    g.setAttribute('uv', blade.attributes.uv)
    const n = device.grass
    const pos = new Float32Array(n * 2)
    const rnd = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const r = 0.12 + 20 * Math.pow(rand(i + 1), 0.95) * Math.sqrt(rand(i + 7.3))
      const a = rand(i + 3.1) * Math.PI * 2
      pos.set([Math.cos(a) * r, Math.sin(a) * r], i * 2)
      rnd.set([rand(i + 11.7), rand(i + 23.9), rand(i + 41.3)], i * 3)
    }
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 2))
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 3))
    const m = new THREE.ShaderMaterial({
      uniforms: U, side: THREE.DoubleSide,
      vertexShader: `${WORLD}
      attribute vec2 aPos; attribute vec3 aRnd; varying float vY,vW,vE,vD,vR,vG;
      void main(){
        vY = uv.y; vR = aRnd.y; vW = burnt(aPos); vE = burnEdge(aPos);
        float far = length(aPos);
        float h = mix(.12,.40,aRnd.x*aRnd.x) * mix(.3,1.,smoothstep(.3,2.2,far)) * (1.-vW*.82);
        float wide = mix(.014,.03,aRnd.z) * (1.+far*.09);
        float a = aRnd.y*6.283; vec2 dir = vec2(cos(a), sin(a));
        float gust = noise(aPos*.32 - vec2(uTime*.7, uTime*.25)); vG = gust;
        vec3 p = vec3(position.x*wide*(1.-uv.y*.9), uv.y*h, 0.);
        p.xz = dir*p.x;
        vec2 lean = vec2(.8,.3)*(gust-.25)*.75 + dir.yx*(aRnd.z-.5)*.7 + (far > .01 ? aPos/far : vec2(0.))*uPulse*1.1;
        p.xz += lean*uv.y*uv.y*h; p.xz += aPos;
        vec4 mv = modelViewMatrix*vec4(p,1.); vD = -mv.z; gl_Position = projectionMatrix*mv;
      }`,
      fragmentShader: `${WORLD}
      varying float vY,vW,vE,vD,vR,vG;
      void main(){
        vec3 tip = mix(vec3(.24,.50,.27), vec3(.62,.72,.42), vR*vR);
        vec3 col = mix(vec3(.018,.075,.05), tip, vY*vY*.85+.08) * (.75+vG*.6);
        float glow = step(.72,vR) * smoothstep(.55,1.,vY) * (.5+.5*sin(uTime*3.+vR*90.));
        col = mix(col, vec3(.012,.009,.008) + vec3(1.8,.4,.05)*glow, vW);
        col += vec3(7.,1.9,.25)*vE*(.3+vY);
        gl_FragColor = vec4(addFog(col, vD), 1.);
        ${OUT}
      }`,
    })
    const out = new THREE.Mesh(g, m)
    out.frustumCulled = false
    return out
  }, [])
  return <primitive object={mesh} />
}

function Flowers() {
  const mesh = useMemo(() => {
    const quad = new THREE.PlaneGeometry(2, 2)
    const g = new THREE.InstancedBufferGeometry()
    g.index = quad.index
    g.setAttribute('position', quad.attributes.position)
    const n = device.flowers
    const d = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const r = 0.7 + 11 * Math.sqrt(rand(i * 3.7 + 2)) * rand(i + 5.5) ** 0.6
      const a = rand(i + 9.2) * Math.PI * 2
      d.set([Math.cos(a) * r, Math.sin(a) * r, rand(i + 71), rand(i + 97)], i * 4)
    }
    g.setAttribute('aD', new THREE.InstancedBufferAttribute(d, 4))
    const m = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `${WORLD}
      attribute vec4 aD; varying vec2 vP; varying float vR, vD, vE;
      void main(){
        vP = position.xy; vR = aD.w; vE = burnEdge(aD.xy);
        float gust = noise(aD.xy*.32 - vec2(uTime*.7,uTime*.25));
        vec3 c = vec3(aD.x, .14+aD.z*.26, aD.y); c.xz += vec2(.8,.3)*(gust-.25)*.2;
        vec4 mv = modelViewMatrix*vec4(c,1.);
        float s = mix(.022,.05,aD.w)*(1.-burnt(aD.xy));
        float t = (gust-.5)*1.4 + aD.z*6.; mat2 r = mat2(cos(t),-sin(t),sin(t),cos(t));
        mv.xy += r*(position.xy*vec2(1.,.72))*s; vD = -mv.z; gl_Position = projectionMatrix*mv;
      }`,
      fragmentShader: `${WORLD}
      varying vec2 vP; varying float vR, vD, vE;
      void main(){
        float r = length(vP), a = atan(vP.y,vP.x);
        if (r > .6+.36*abs(cos(a*2.5))) discard;
        vec3 petal = mix(vec3(.92,.96,.90), vec3(1.,.50,.56), vR > .55 ? smoothstep(.1,1.,r) : .08);
        vec3 col = petal*(.55+.5*r) + vec3(1.6,1.1,.35)*smoothstep(.3,.08,r) + vec3(6.,1.5,.2)*vE;
        gl_FragColor = vec4(addFog(col, vD*.8), 1.);
        ${OUT}
      }`,
    })
    const out = new THREE.Mesh(g, m)
    out.frustumCulled = false
    return out
  }, [])
  return <primitive object={mesh} />
}

/** Dark slabs that push up through the field once the fire line has gone by. */
function Structures() {
  const mesh = useMemo(() => {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const g = new THREE.InstancedBufferGeometry()
    g.index = box.index
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, box.attributes[k])
    const n = 54
    const d = new Float32Array(n * 4)
    const e = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(i) * 0.1
      const r = 8.5 + rand(i + 4) * 15
      d.set([Math.cos(a) * r, Math.sin(a) * r, 1.6 + rand(i + 8) ** 2 * 8, 0.35 + rand(i + 12) * 1.1], i * 4)
      e.set([a + (rand(i + 15) - 0.5) * 0.9, (rand(i + 19) - 0.5) * 0.32], i * 2)
    }
    g.setAttribute('aD', new THREE.InstancedBufferAttribute(d, 4))
    g.setAttribute('aE', new THREE.InstancedBufferAttribute(e, 2))
    const m = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `${WORLD}
      attribute vec4 aD; attribute vec2 aE; varying vec3 vN, vL; varying float vD, vS;
      void main(){
        float up = smoothstep(0.,1.,burnt(aD.xy)); vS = hash(aD.xy); vL = position;
        vec3 p = position; p.xz *= vec2(aD.w, aD.w*.34)*(1.-.45*p.y); p.y *= aD.z; p.x += p.y*aE.y;
        p.y += (up-1.)*(aD.z+.5);
        float c = cos(-aE.x+1.5708), s = sin(-aE.x+1.5708); mat2 r = mat2(c,-s,s,c);
        p.xz = r*p.xz; vN = normal; vN.xz = r*vN.xz; p.xz += aD.xy;
        vec4 mv = modelViewMatrix*vec4(p,1.); vD = -mv.z; gl_Position = projectionMatrix*mv;
      }`,
      fragmentShader: `${WORLD}
      varying vec3 vN, vL; varying float vD, vS;
      void main(){
        float plate = step(.94, fract(vL.y*(5.+vS*6.)));
        vec3 col = vec3(.022,.024,.025)*(1.-plate*.7);
        col += vec3(.55,.14,.03)*exp(-vL.y*3.2)*(.35+.65*max(vN.x*.5+vN.z*.5,0.));
        float slit = smoothstep(.035,.0,abs(vL.x-.12))*step(.18,vL.y)*step(vL.y,.18+vS*.55)*step(.5,vS);
        col += vec3(.1,2.2,1.1)*slit*(.6+.4*sin(uTime*2.+vS*40.));
        gl_FragColor = vec4(addFog(col, vD), 1.);
        ${OUT}
      }`,
    })
    const out = new THREE.Mesh(g, m)
    out.frustumCulled = false
    return out
  }, [])
  useFrame(() => { mesh.visible = live.mix > 0.05 })
  return <primitive object={mesh} />
}

/** Slow broken rings behind the armor. */
function Rings() {
  const group = useRef<THREE.Group>(null!)
  const spec = useMemo(() => [
    { r: 4.4, w: 0.012, arc: 4.4, v: 0.05, c: new THREE.Color(0.1, 1.5, 0.8) },
    { r: 4.75, w: 0.05, arc: 2.1, v: -0.08, c: new THREE.Color(0.03, 0.032, 0.034) },
    { r: 3.7, w: 0.009, arc: 1.3, v: 0.14, c: new THREE.Color(2.2, 0.6, 0.1) },
  ], [])
  useFrame((_, dt) => {
    const k = THREE.MathUtils.smoothstep(live.mix, 0.55, 1)
    group.current.visible = k > 0.01
    group.current.scale.setScalar(0.7 + k * 0.3)
    group.current.children.forEach((c, i) => {
      c.rotation.z += spec[i].v * dt
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k
    })
  })
  return (
    <group ref={group} position={[0, 2.2, -5.5]}>
      {spec.map((s, i) => (
        <mesh key={i}>
          <torusGeometry args={[s.r, s.w, 6, 120, s.arc]} />
          <meshBasicMaterial color={s.c} transparent />
        </mesh>
      ))}
    </group>
  )
}

export function Environment() {
  return (<><Sky /><Ground /><Grass /><Flowers /><Structures /><Rings /></>)
}
