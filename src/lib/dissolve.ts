import * as THREE from 'three'
import { U } from './glsl'
import { createHead, N, NPR_PARS, NPR_SHADE, type HeadUniforms } from './npr'

export interface DissolveUniforms extends HeadUniforms {
  /** 0 = hidden, 1 = fully present. */
  uReveal: { value: number }
  /** +1 builds from the ground up, -1 leaves from the ground up. */
  uDir: { value: number }
  uHeight: { value: number }
  uEdge: { value: THREE.Color }
}

export const createDissolve = (height: number, dir: 1 | -1, edge: string): DissolveUniforms => ({
  uReveal: { value: 1 },
  uDir: { value: dir },
  uHeight: { value: height },
  uEdge: { value: new THREE.Color(edge) },
  ...createHead(),
})

/**
 * Adds a burning edge to any built-in three.js material, so whatever model is loaded can
 * take part in the transformation. The girl clears from the feet up while the armor forms
 * behind the same line, which is what makes the swap read as one body.
 */
export interface ToonLook {
  /** How much of the shading is drawn in flat steps. 0 keeps realistic light. */
  cel: number
  /**
   * face:  one clean shadow edge that follows the head, plus the fringe shadow, with bright irises
   * hair:  cool shadows, shine round the crown, and eyes showing faintly through the fringe
   * armor: teal lights in the texture glow
   */
  kind: 'cloth' | 'face' | 'hair' | 'armor'
}

export function applyDissolve(mat: THREE.Material, u: DissolveUniforms, look: ToonLook = { cel: 0, kind: 'cloth' }) {
  const is = (k: ToonLook['kind']) => ({ value: Number(look.kind === k) })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, N, { uMix: U.uMix, uCel: { value: look.cel }, uFace: is('face'), uHair: is('hair'), uArmor: is('armor') })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDis;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvDis = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDis;
        uniform float uReveal, uDir, uHeight, uMix, uCel, uFace, uHair, uArmor;
        uniform vec3 uEdge;
        float dHash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float dNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
          return mix(mix(mix(dHash(i),dHash(i+vec3(1,0,0)),f.x),mix(dHash(i+vec3(0,1,0)),dHash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(dHash(i+vec3(0,0,1)),dHash(i+vec3(1,0,1)),f.x),mix(dHash(i+vec3(0,1,1)),dHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
        ${NPR_PARS}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float dCut = 1.;
        if (uReveal < .999) { // Noise is costly, and only needed while changing.
          float dH = clamp(vDis.y / uHeight, 0., 1.);
          float dN = (dNoise(vDis * 9.) - .5) * .22 + (dNoise(vDis * 34.) - .5) * .06;
          dCut = uDir > 0. ? mix(-.2, 1.2, uReveal) - dH + dN : dH - mix(1.2, -.2, uReveal) + dN;
          if (dCut < 0.) discard;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // Painted textures lose depth under real lights, so give a little back.
        float dL = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        vec3 dRaw = diffuseColor.rgb;
        // Skin is pale, slightly warm paint. Gold trim is far more saturated, so it falls outside.
        float dWarm = dRaw.r - dRaw.b;
        float dSkin = smoothstep(.03, .09, dWarm) * smoothstep(.62, .48, dWarm) * smoothstep(.32, .5, dL) * (1. - uArmor) * (1. - uHair);
        float dIris = uFace * smoothstep(.06, .2, dRaw.b - min(dRaw.r, dRaw.g));
        float dLamp = uArmor * smoothstep(.08, .25, min(dRaw.g, dRaw.b) - dRaw.r);
        diffuseColor.rgb = max(mix(vec3(dL), dRaw, 1.22 + dSkin * .3 + dIris * .2 + uHair * .3), 0.);
        diffuseColor.rgb *= mix(vec3(1.), vec3(1.05, .97, .93), dSkin) * (1. - uHair * .1);
        if (uFace > .5 && uBlush > .01) {
          vec3 bP = vDis - uHeadPos;
          float bX = abs(dot(bP, normalize(cross(uHeadUp, uHeadFwd)))), bY = dot(bP, uHeadUp);
          float bA = exp(-pow((bX - .043) / .017, 2.) - pow((bY + .033) / .0095, 2.));
          // Strong blushes get the short slanted strokes of a drawn face.
          float bL = smoothstep(.55, .95, sin((bX + bY * .45) * 1050.)) * smoothstep(.013, .010, abs(bX - .043)) * smoothstep(.0055, .0035, abs(bY + .034));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.02, .56, .55), dSkin * clamp(bA * uBlush * .85 + bL * smoothstep(.6, 1., uBlush) * .4, 0., 1.));
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `${NPR_SHADE}
        #include <opaque_fragment>
        gl_FragColor.rgb += uEdge * (1. - smoothstep(0., .07, dCut)) * 3.5 * step(uReveal, .995);`,
      )
  }
  mat.customProgramCacheKey = () => 'dissolve'
  mat.needsUpdate = true
}

/**
 * An inside-out copy drawn behind the model. What shows round the edge is the ink line.
 * It grows with distance, so the line keeps nearly the same weight in close-ups and wide shots.
 */
export function inkMaterial(src: THREE.Material, u: DissolveUniforms) {
  const map = (src as THREE.MeshStandardMaterial).map
  const ink = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.2, 0.13, 0.17), side: THREE.BackSide })
  applyDissolve(ink, u)
  const base = ink.onBeforeCompile
  ink.onBeforeCompile = (shader, r) => {
    base.call(ink, shader, r)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSmooth;\nuniform float uInk;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = aSmooth;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          vec3 iN = -transformedNormal; // three.js flips normals for back faces
        #else
          vec3 iN = normalMatrix * aSmooth;
        #endif
        iN = normalize(iN);
        iN.z = -.1;
        mvPosition.xyz += normalize(iN) * clamp(-mvPosition.z / projectionMatrix[1][1] * uInk * .0014, .0007, .0032);
        gl_Position = projectionMatrix * mvPosition;`)
  }
  ink.customProgramCacheKey = () => 'ink'
  return ink
}

/** Plain copies for the character pass: one writes depth, the other keeps only eyes, lashes and brows. */
export function passMaterial(src: THREE.Material, u: DissolveUniforms, eyes: boolean) {
  // Hair is marked, so only hair can drop a shadow on the face.
  const hair = /hair/i.test(src.name)
  const m = src as THREE.MeshStandardMaterial
  const out = new THREE.MeshBasicMaterial({ map: eyes || m.alphaTest ? m.map : null, side: m.side, alphaTest: m.alphaTest, toneMapped: false })
  applyDissolve(out, u, { cel: 0, kind: eyes ? 'face' : 'cloth' })
  const base = out.onBeforeCompile
  out.onBeforeCompile = (shader, r) => {
    base.call(out, shader, r)
    const end = shader.fragmentShader.lastIndexOf('}')
    shader.fragmentShader = shader.fragmentShader.slice(0, end) + (eyes
      ? 'float eM = max(dIris, 1. - smoothstep(.10, .22, dL)); gl_FragColor = eM > .4 ? vec4(diffuseColor.rgb * 1.1, 1. / gl_FragCoord.w) : vec4(0.); }'
      : `gl_FragColor = vec4(1. / gl_FragCoord.w, ${hair ? '1.' : '0.'}, 0., 1.); }`)
  }
  out.customProgramCacheKey = () => (eyes ? 'pass-eyes' : hair ? 'pass-hair' : 'pass-depth')
  return out
}
