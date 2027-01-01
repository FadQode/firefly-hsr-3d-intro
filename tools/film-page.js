// Runs inside the local site (see film.mjs). Films a character, lit and shaded as the scene shows it, on a clear background.
const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n))
const load = (n) => import(/* @vite-ignore */ url(n))

export const FPS = 24
const SECONDS = 5 // One loop of every pose, see rigger.mjs
const TURNS = 36
const HALF = 2.6 // Metres above and below the look-at point that the widest frame covers
const ROOM = 1.25 // Keeps light brighter than white, so lamps still bloom
const BONES = [/head$/i, /(upper_?chest|spine_?0?[23]|chest)$/i, /(left|l)[_ .]?(fore_?arm|lower_?arm|elbow)/i, /(spine|spine_?0?1)$/i, /^chest$/i]

const THREE = await load('/deps/three.js')
const { _roots } = await load('react-three_fiber')
const { useStore, live } = await load('useCharacterState.ts')
const { U } = await load('lib/glsl.ts')
const { N } = await load('lib/npr.ts')
const { CHARACTERS } = await load('config/characters.ts')
const bunny = await import(/* @vite-ignore */ '/node_modules/mediabunny/dist/bundles/mediabunny.mjs')

const st = [..._roots.values()][0].store.getState()
const { gl, scene, camera } = st
st.setFrameloop('never')

let job = null
const own = {}
for (const slot of ['firefly', 'sam']) {
  const { model } = useStore.getState().models[slot]
  const a = model.animator
  const f = model.face
  own[slot] = { play: a.play.bind(a), update: a.update.bind(a), face: f.update.bind(f), model }
  a.play = () => {}
  a.update = () => {
    if (job?.slot !== slot) return
    own[slot].update(job.dt, { x: 0, y: 0 }, 1, true)
    const g = model.root.parent
    g.position.set(0, 0, 0)
    g.rotation.y = job.yaw
    live.mix = U.uMix.value = job.mix
    live.pulse = U.uPulse.value = 0
    model.dissolve.uReveal.value = 1
    aim()
  }
  f.update = () => { if (job?.slot === slot) own[slot].face(job.dt, job.mood, true) }
}

/** The camera stands where the scene's camera stands, but only draws the part with the character in it. */
function aim() {
  const { az, dist, y, ty, full, crop } = job
  camera.position.set(Math.sin(az) * dist, y, Math.cos(az) * dist)
  camera.lookAt(0, ty, 0)
  camera.fov = THREE.MathUtils.RAD2DEG * 2 * Math.atan(HALF / Math.hypot(dist, y - ty))
  camera.aspect = 1
  camera.setViewOffset(full, full, ...crop)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  N.uInk.value = camera.projectionMatrix.elements[5] / 3.487
}

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, split: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  vertexShader: 'varying vec2 v; void main(){ v = vec2(uv.x, 1.-uv.y); gl_Position = vec4(position.xy, 0., 1.); }',
  // The same tone curve as the site. The player runs it backwards, so the picture is not graded twice.
  fragmentShader: `uniform sampler2D t; uniform float split; varying vec2 v;
    void main(){
      bool right = split > .5 && v.x > .5;
      vec4 c = texture2D(t, split > .5 ? vec2(fract(v.x*2.), v.y) : v);
      float a = clamp(c.a, 0., 1.);
      vec3 x = max(c.rgb / max(a, 1e-4), 0.) * 1.35;
      vec3 y = clamp(x*(2.8*x+.4)/(x*(2.1*x+.5)+1.5) / ${ROOM}, 0., 1.);
      y = mix(y*12.92, 1.055*pow(y, vec3(1./2.4))-.055, step(.0031308, y));
      gl_FragColor = split > .5 ? vec4(right ? vec3(a) : y*a, 1.) : vec4(y, a);
    }`,
}))
const stage = new THREE.Scene().add(quad)
const lens = new THREE.Camera()
let clock = 100

function shoot(split) {
  const [, , w, h] = job.crop
  gl.setDrawingBufferSize(w, h, 1)
  live.present = { firefly: +(job.slot === 'firefly'), sam: +(job.slot === 'sam') }
  st.advance((clock += 1e-4), true) // Lights and the character pass
  const root = own[job.slot].model.root
  const keep = scene.children.map((o) => [o, o.visible])
  for (const [o] of keep) { let p = root; while (p && p !== o) p = p.parent; if (!p && !o.isLight) o.visible = false }
  const bg = scene.background
  scene.background = null
  job.hdr ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })
  job.out ??= new THREE.WebGLRenderTarget(split ? w * 2 : w, h)
  aim()
  gl.setClearColor(0, 0)
  gl.setRenderTarget(job.hdr)
  gl.clear()
  gl.render(scene, camera)
  scene.background = bg
  for (const [o, v] of keep) o.visible = v
  quad.material.uniforms.t.value = job.hdr.texture
  quad.material.uniforms.split.value = +split
  gl.setRenderTarget(job.out)
  gl.render(stage, lens)
  const px = new Uint8ClampedArray(job.out.width * h * 4)
  gl.readRenderTargetPixels(job.out, 0, 0, job.out.width, h, px)
  gl.setRenderTarget(null)
  return new ImageData(px, job.out.width, h)
}

function done() { job.hdr?.dispose(); job.out?.dispose(); job.hdr = job.out = null }

function begin(o) {
  done0()
  const pose = o.pose
  job = { yaw: 0, dt: 0, mood: CHARACTERS[o.slot].faces[pose] ?? 'calm', ...o, full: 400, crop: [0, 0, 400, 400] }
  const { model, play, update, face } = own[o.slot]
  model.animator.mixer.stopAllAction()
  model.animator.current = null
  play(pose, 0)
  for (let i = 0; i < 5; i++) { update(1, { x: 0, y: 0 }, 1, true); face(1, job.mood, true) }
}
const done0 = () => { if (job) done() }

/** Finds the smallest frame that holds every picture, in metres on the plane through the character. */
function frame(steps, each, ppm, multiple, maxW = 4096, maxH = 4096) {
  let [x0, x1, y0, y1] = [400, 0, 400, 0]
  for (let i = 0; i < steps; i++) {
    each(i, steps)
    const { data } = shoot(false)
    for (let y = 0; y < 400; y++) for (let x = 0; x < 400; x++) if (data[(y * 400 + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  }
  done()
  const m = (2 * HALF) / 400
  const pad = 0.05
  const box = { l: x0 * m - pad, t: y0 * m - pad, w: (x1 - x0 + 1) * m + pad * 2, h: (y1 - y0 + 1) * m + pad * 2 }
  const k = Math.min(ppm, maxW / box.w, maxH / box.h)
  const size = [box.w, box.h].map((v) => Math.floor((v * k) / multiple) * multiple)
  job.full = Math.round(2 * HALF * k)
  job.crop = [Math.round(box.l * k), Math.round(box.t * k), ...size]
  const q = (v) => +v.toFixed(4)
  const [cx, cy, cw, ch] = job.crop.map((v) => v / k)
  return { box: [q(cx - HALF), q(cx + cw - HALF), q(HALF - cy - ch), q(HALF - cy)], size }
}

const mean = (list) => list[0].map((_, i) => +(list.reduce((s, v) => s + v[i], 0) / list.length).toFixed(3))
function mark(into) {
  const { model } = own[job.slot]
  into.head.push(model.dissolve.uHeadPos.value.toArray())
  into.up.push(model.dissolve.uHeadUp.value.toArray())
  if (job.slot !== 'sam') return
  for (const re of BONES) {
    const b = model.animator.findBone(re)
    if (b) (into.bones[b.name] ??= []).push(b.getWorldPosition(new THREE.Vector3()).toArray())
  }
}
const marks = () => ({ head: [], up: [], bones: {} })
const settle = (k) => ({ head: mean(k.head), up: mean(k.up), ...(Object.keys(k.bones).length && { bones: Object.fromEntries(Object.entries(k.bones).map(([n, v]) => [n, mean(v)])) }) })
const info = (o) => ({ az: o.az, tilt: +Math.atan2(o.y - o.ty, o.dist).toFixed(4), ty: o.ty, mix: o.mix })
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }

/** A seamless loop: colour on the left, its mask on the right. */
export async function loop(o) {
  begin(o)
  const f = frame(20, () => { job.dt = SECONDS / 20 }, o.ppm, 16, 1008, 1440)
  const [w, h] = f.size
  const canvas = new OffscreenCanvas(w * 2, h)
  const ctx = canvas.getContext('2d')
  const out = new bunny.Output({ format: new bunny.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new bunny.BufferTarget() })
  const src = new bunny.CanvasSource(canvas, { codec: 'avc', bitrate: Math.round(w * h * 2 * FPS * 0.05), keyFrameInterval: 5, latencyMode: 'quality' })
  out.addVideoTrack(src, { frameRate: FPS })
  await out.start()
  const face = useStore.getState().models[o.slot].model.face
  const at = marks()
  job.dt = 1 / FPS
  const blink = 30 + Math.floor((o.pose.length * 7 + (o.scene.charCodeAt(0) % 9) * 5) % 60)
  for (let i = 0; i < SECONDS * FPS; i++) {
    if (i === blink) face.lid = 0
    ctx.putImageData(shoot(true), 0, 0)
    mark(at)
    await src.add(i / FPS, 1 / FPS)
  }
  await out.finalize()
  done()
  return { data: b64(out.target.buffer), entry: { ...info(o), ...f, ...settle(at) } }
}

/** Every side of one pose on a single sheet. */
export async function turn(o) {
  begin(o)
  const spin = (i, n) => { job.yaw = (i / n) * Math.PI * 2 }
  const f = frame(TURNS, spin, o.ppm, 2, 682, 682)
  const [w, h] = f.size
  const canvas = new OffscreenCanvas(w * 6, h * 6)
  const ctx = canvas.getContext('2d')
  const at = marks()
  for (let i = 0; i < TURNS; i++) {
    spin(i, TURNS)
    ctx.putImageData(shoot(false), (i % 6) * w, Math.floor(i / 6) * h)
    if (!i) mark(at)
  }
  done()
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })
  return { data: b64(await blob.arrayBuffer()), entry: { ...info(o), ...f, n: TURNS, cols: 6, ...settle(at) } }
}
