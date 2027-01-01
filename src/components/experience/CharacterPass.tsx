import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Effect } from 'postprocessing'
import { live, useStore } from '../../hooks/useCharacterState'
import { DEPTH_LAYER, EYE_LAYER, N } from '../../lib/npr'

const target = () => new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false,
})

/** Draws character depth, then eyes, into two small buffers that the character materials read. */
export function CharacterPass() {
  const [depth, eyes] = useMemo(() => [target(), target()], [])
  const clear = useMemo(() => new THREE.Color(), [])
  useEffect(() => () => { N.uPass.value = 0; N.uCharDepth.value = null; N.uEyes.value = null; depth.dispose(); eyes.dispose() }, [depth, eyes])

  useFrame(({ gl, scene, camera }) => {
    const { models } = useStore.getState()
    const seen = (['firefly', 'sam'] as const).some((s) => models[s].model && !models[s].model.filmed && live.present[s] > 0.015)
    N.uPass.value = seen ? 1 : 0
    if (!seen) return
    gl.getDrawingBufferSize(N.uPixel.value)
    const { x, y } = N.uPixel.value
    if (depth.width !== x || depth.height !== y) { depth.setSize(x, y); eyes.setSize(x, y) }
    N.uLens.value = camera.projectionMatrix.elements[5]
    N.uCharDepth.value = depth.texture
    N.uEyes.value = eyes.texture

    const keep = { target: gl.getRenderTarget(), alpha: gl.getClearAlpha(), shadows: gl.shadowMap.autoUpdate, layers: camera.layers.mask, bg: scene.background }
    gl.getClearColor(clear)
    gl.setClearColor(0x000000, 0)
    gl.shadowMap.autoUpdate = false
    scene.background = null
    for (const [layer, rt] of [[DEPTH_LAYER, depth], [EYE_LAYER, eyes]] as const) {
      if (layer === EYE_LAYER && live.present.firefly < 0.015) break // Only she has eyes to show.
      camera.layers.set(layer)
      gl.setRenderTarget(rt)
      gl.clear()
      gl.render(scene, camera)
    }
    camera.layers.mask = keep.layers
    scene.background = keep.bg
    gl.shadowMap.autoUpdate = keep.shadows
    gl.setClearColor(clear, keep.alpha)
    gl.setRenderTarget(keep.target)
  })
  return null
}

/** Filmic curve with the constants StarRailNPRShader uses, lifted slightly to suit this scene's light. */
export class StarRailTone extends Effect {
  constructor() {
    super('StarRailTone', `void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
      vec3 x = max(inputColor.rgb, 0.) * 1.35;
      outputColor = vec4(clamp(x * (2.8 * x + .4) / (x * (2.1 * x + .5) + 1.5), 0., 1.), inputColor.a);
    }`)
  }
}
