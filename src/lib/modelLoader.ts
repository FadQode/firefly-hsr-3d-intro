import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { Credit } from '../config/assets'
import { CHARACTERS, type Slot } from '../config/characters'
import { device } from '../hooks/useDeviceCapabilities'
import { applyDissolve, createDissolve, inkMaterial, passMaterial, type DissolveUniforms } from './dissolve'
import { addSmoothNormals, DEPTH_LAYER, EYE_LAYER } from './npr'
import { CharacterAnimator } from './animationManager'
import { FaceController } from './faceController'
import { stage } from './stage'

export interface LoadedModel {
  root: THREE.Group
  animator: Pick<CharacterAnimator, 'idle' | 'bones' | 'play' | 'update' | 'findBone' | 'dispose'>
  face: Pick<FaceController, 'ready' | 'update'>
  clips: string[]
  dissolve: DissolveUniforms
  credit?: Credit
  /** Pictures of the character instead of a mesh, see filmed.ts. */
  filmed?: boolean
  /** Called while the character is out of sight. */
  rest?: () => void
  triangles: number
  /** Tells the face and hair shading where the head is and which way it points. */
  trackHead: () => void
  dispose: () => void
}

const MAIN = /\.(glb|gltf|vrm|fbx)$/i
const base = (p: string) => decodeURIComponent(p).split(/[\\/]/).pop()!.toLowerCase()

function gltfLoader(manager: THREE.LoadingManager) {
  const loader = new GLTFLoader(manager)
  loader.setDRACOLoader(new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}decoders/draco/`))
  loader.setMeshoptDecoder(MeshoptDecoder)
  if (stage.gl) loader.setKTX2Loader(new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}decoders/basis/`).detectSupport(stage.gl))
  return loader
}

/** Loads one model from a set of files: a single GLB, or a GLTF/FBX with its textures alongside. */
export async function loadModel(slot: Slot, files: File[]): Promise<LoadedModel> {
  const main = files.find((f) => MAIN.test(f.name))
  if (!main) throw new Error('No GLB, GLTF, VRM or FBX file found in that selection.')

  const urls = new Map(files.map((f) => [base(f.name), URL.createObjectURL(f)]))
  const manager = new THREE.LoadingManager()
  manager.setURLModifier((url) => (/^(blob|data):/.test(url) && !urls.has(base(url)) ? url : urls.get(base(url)) ?? url))

  // Textures can finish after the model itself, so wait for the manager as well.
  let settle = () => {}
  const texturesDone = new Promise<void>((r) => { settle = r })
  manager.onLoad = () => settle()

  try {
    let scene: THREE.Object3D
    let clips: THREE.AnimationClip[]
    let credit: Credit | undefined
    if (/\.fbx$/i.test(main.name)) {
      const [{ FBXLoader }, { TGALoader }] = await Promise.all([
        import('three/examples/jsm/loaders/FBXLoader.js'),
        import('three/examples/jsm/loaders/TGALoader.js'),
      ])
      manager.addHandler(/\.tga$/i, new TGALoader(manager))
      const fbx = await new FBXLoader(manager).loadAsync(main.name)
      scene = fbx
      clips = fbx.animations
      await Promise.race([texturesDone, new Promise((r) => setTimeout(r, 8000))])
    } else {
      const gltf = await gltfLoader(manager).loadAsync(main.name)
      scene = gltf.scene
      clips = gltf.animations
      const extras = (gltf.asset as { extras?: Credit }).extras
      if (extras?.author || extras?.license) credit = extras
      else if (gltf.asset.copyright) credit = { author: gltf.asset.copyright }
    }
    return await prepare(slot, scene, clips, credit)
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('That file loaded')) throw e
    console.warn('[models] loader said:', e)
    throw new Error(`${main.name} could not be read. It may be damaged, or missing files that belong with it.`)
  } finally {
    setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 15000)
  }
}

/** Reads a hosted file with progress. Resolves to null when nothing is there. */
export async function fetchModelFile(url: string, onProgress: (p: number) => void): Promise<File | null> {
  const res = await fetch(url).catch(() => null)
  // Dev servers answer unknown paths with index.html, so check the type too.
  if (!res?.ok || !res.body || res.headers.get('content-type')?.includes('text/html')) return null
  const total = Number(res.headers.get('content-length')) || 0
  const reader = res.body.getReader()
  const parts: BlobPart[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value as BlobPart)
    got += value.length
    if (total) onProgress(got / total)
  }
  return new File(parts, base(url))
}

async function prepare(slot: Slot, scene: THREE.Object3D, clips: THREE.AnimationClip[], credit?: Credit): Promise<LoadedModel> {
  const cfg = CHARACTERS[slot]
  const dissolve = createDissolve(cfg.height, slot === 'sam' ? 1 : -1, slot === 'sam' ? '#ff6a1f' : '#8dffc4')
  const materials = new Map<THREE.Material, THREE.Material>()
  const textures = new Set<THREE.Texture>()
  let triangles = 0
  const strays: THREE.Object3D[] = []

  scene.traverse((o) => {
    if ((o as THREE.Light).isLight || (o as THREE.Camera).isCamera) strays.push(o)
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const g = mesh.geometry
    if (!g.attributes.normal) g.computeVertexNormals()
    triangles += (g.index?.count ?? g.attributes.position.count) / 3
    mesh.castShadow = true
    mesh.receiveShadow = !/eff/i.test((mesh.material as THREE.Material).name ?? '')
    mesh.frustumCulled = false
    const convert = (m: THREE.Material) => {
      let out = materials.get(m)
      if (!out) {
        out = toStandard(m, slot)
        applyDissolve(out, dissolve, {
          cel: slot === 'sam' ? 0.72 : 0.94,
          kind: slot === 'sam' ? 'armor' : /face|eye/i.test(m.name) ? 'face' : /hair/i.test(m.name) ? 'hair' : 'cloth',
        })
        for (const v of Object.values(out)) if (v instanceof THREE.Texture) textures.add(v)
        materials.set(m, out)
      }
      return out
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(convert) : convert(mesh.material)
  })
  strays.forEach((s) => s.removeFromParent())
  if (!triangles) throw new Error('That file loaded, but it contains no visible mesh.')
  await Promise.all([...textures].map(capTexture))

  const face = new FaceController(scene, dissolve.uBlush)
  const inks = device.low ? [] : addTwins(scene, dissolve)
  const animator = new CharacterAnimator(scene, clips)

  // Stand every model on the origin at a known height, whatever units it was exported in.
  const root = new THREE.Group()
  root.add(scene)
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(scene, true)
  const size = box.getSize(new THREE.Vector3())
  const s = cfg.height / (size.y || 1)
  const centre = box.getCenter(new THREE.Vector3())
  scene.scale.multiplyScalar(s)
  scene.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z)).multiplyScalar(s)
  const trackHead = followHead(root, animator, dissolve)
  root.rotation.y = cfg.yaw

  return {
    root, animator, face, clips: clips.map((c) => c.name), dissolve, credit, triangles: Math.round(triangles), trackHead,
    dispose() {
      animator.dispose()
      scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      materials.forEach((m, src) => { m.dispose(); src.dispose() })
      inks.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}

/** Adds the ink line, and the hidden copies the character pass draws. */
function addTwins(scene: THREE.Object3D, dissolve: DissolveUniforms) {
  const meshes: THREE.Mesh[] = []
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh) })
  const made: THREE.Material[] = []
  const twin = (mesh: THREE.Mesh, mat: THREE.Material, layer?: number) => {
    made.push(mat)
    const skinned = mesh as THREE.SkinnedMesh
    let copy: THREE.Mesh
    if (skinned.isSkinnedMesh) {
      const c = new THREE.SkinnedMesh(mesh.geometry, mat)
      c.bind(skinned.skeleton, skinned.bindMatrix)
      copy = c
    } else copy = new THREE.Mesh(mesh.geometry, mat)
    // One set of face weights drives the model, its outline and its hidden copies.
    if (mesh.morphTargetInfluences) copy.morphTargetInfluences = mesh.morphTargetInfluences
    copy.frustumCulled = false
    copy.raycast = () => {}
    if (layer !== undefined) copy.layers.set(layer)
    mesh.add(copy)
  }
  for (const mesh of meshes) {
    // Overlays such as eye shadows are thin sheets, and a line round them would show on the face.
    if (Array.isArray(mesh.material) || !(mesh.material as THREE.MeshStandardMaterial).map || /mask|shadow|eff/i.test(mesh.material.name)) continue
    addSmoothNormals(mesh.geometry)
    twin(mesh, inkMaterial(mesh.material, dissolve))
    twin(mesh, passMaterial(mesh.material, dissolve, false), DEPTH_LAYER)
    if (/face/i.test(mesh.material.name)) twin(mesh, passMaterial(mesh.material, dissolve, true), EYE_LAYER)
  }
  return made
}

/** Measured once at rest, so it works whichever way a rig's head bone is turned. */
function followHead(root: THREE.Group, animator: CharacterAnimator, u: DissolveUniforms) {
  root.updateMatrixWorld(true)
  let face: THREE.Mesh | undefined
  root.traverse((o) => { const m = o as THREE.Mesh; if (!face && m.isMesh && !Array.isArray(m.material) && /face(?!.*mask)/i.test(m.material.name)) face = m })
  const centre = u.uHeadPos.value
  if (face) {
    const box = new THREE.Box3().setFromObject(face, true)
    box.getCenter(centre)
    centre.z = box.max.z - (box.max.x - box.min.x) * 0.6
  }
  const bone = animator.findBone(/(^|[_ .:])head$/i)
  if (!bone) return () => {}
  if (!face) bone.getWorldPosition(centre)
  const at = bone.worldToLocal(centre.clone())
  const back = bone.getWorldQuaternion(new THREE.Quaternion()).invert()
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(back)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(back)
  return () => {
    bone.updateWorldMatrix(true, false)
    centre.copy(at).applyMatrix4(bone.matrixWorld)
    u.uHeadFwd.value.copy(fwd).transformDirection(bone.matrixWorld)
    u.uHeadUp.value.copy(up).transformDirection(bone.matrixWorld)
  }
}

/** Older formats carry Phong or Lambert. Convert so both characters share the same light. */
function toStandard(src: THREE.Material, slot: Slot): THREE.Material {
  const m = src as THREE.MeshPhongMaterial
  if ((src as THREE.MeshStandardMaterial).isMeshStandardMaterial) return relight(src as THREE.MeshStandardMaterial, slot)
  if ((src as THREE.MeshBasicMaterial).isMeshBasicMaterial) return src
  return new THREE.MeshStandardMaterial({
    name: m.name, color: m.color, map: m.map, normalMap: m.normalMap, alphaMap: m.alphaMap,
    emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest || (m.transparent ? 0.02 : 0),
    roughness: slot === 'sam' ? 0.42 : 0.78, metalness: slot === 'sam' ? 0.55 : 0,
  })
}

/**
 * Some exports put the colour texture in the emissive slot over black, which ignores every light.
 * Move it to the base colour and keep a little glow, so the model belongs to the scene it stands in.
 */
function relight(m: THREE.MeshStandardMaterial, slot: Slot) {
  if (!m.emissiveMap || m.map) return m
  m.map = m.emissiveMap
  m.color.set('#ffffff')
  m.emissive.setScalar(slot === 'sam' ? 0.12 : 0.15)
  m.emissiveIntensity = 1
  m.roughness = slot === 'sam' ? 0.46 : 0.82
  m.metalness = slot === 'sam' ? 0.4 : 0
  return m
}

/** Large source textures are the main memory cost of a character model. */
async function capTexture(t: THREE.Texture) {
  t.anisotropy = device.low ? 2 : 4
  const img = t.image as (HTMLImageElement | ImageBitmap) & { width: number; height: number } | undefined
  if (!img || (t as THREE.CompressedTexture).isCompressedTexture || (t as THREE.DataTexture).isDataTexture) return
  const k = device.maxTexture / Math.max(img.width, img.height)
  if (!(k < 1)) return
  // Not a 2D canvas: that multiplies colour by alpha, and game exports often keep other data in alpha.
  const small = await createImageBitmap(img, {
    resizeWidth: Math.round(img.width * k), resizeHeight: Math.round(img.height * k),
    resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none',
  }).catch(() => null)
  if (!small) return
  t.image = small
  t.needsUpdate = true
}
