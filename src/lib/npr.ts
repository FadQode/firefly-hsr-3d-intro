/*
 * Character shading in the manner of Honkai: Star Rail.
 *
 * The techniques follow StarRailNPRShader by Stalo (https://github.com/stalomeow/StarRailNPRShader,
 * Copyright (C) 2023 Stalo, GPL-3.0), rewritten in GLSL for three.js and adapted to models that come
 * without light maps, ramps or face maps. Treat this file as GPL-3.0 if the site is ever published.
 */
import * as THREE from 'three'

/** Layers seen only by the character pass, never by the main camera. */
export const DEPTH_LAYER = 5
export const EYE_LAYER = 6

/** Filled once per frame by CharacterPass and read by every character material. */
export const N = {
  /** Red: view depth of the nearest character surface, 0 where there is none. Green: 1 where that surface is hair. */
  uCharDepth: { value: null as THREE.Texture | null },
  /** Colour of irises, lashes and brows, with their view depth in alpha. */
  uEyes: { value: null as THREE.Texture | null },
  uPixel: { value: new THREE.Vector2(1, 1) },
  /** cot(fov / 2), so widths stay the same on screen at any lens. */
  uLens: { value: 3.5 },
  uPass: { value: 0 },
  /** Weight of the ink line. Only tools/film.mjs changes it, to draw at other frame sizes. */
  uInk: { value: 1 },
}

export interface HeadUniforms {
  uHeadPos: { value: THREE.Vector3 }
  uHeadFwd: { value: THREE.Vector3 }
  uHeadUp: { value: THREE.Vector3 }
  /** Colour in the cheeks. */
  uBlush: { value: number }
  /** Extra power in the armor's lamps. */
  uGlow: { value: number }
}
export const createHead = (): HeadUniforms => ({
  uHeadPos: { value: new THREE.Vector3(0, 1.5, 0) },
  uHeadFwd: { value: new THREE.Vector3(0, 0, 1) },
  uHeadUp: { value: new THREE.Vector3(0, 1, 0) },
  uBlush: { value: 0 },
  uGlow: { value: 0 },
})

export const NPR_PARS = /* glsl */ `
  uniform sampler2D uCharDepth, uEyes;
  uniform vec2 uPixel;
  uniform float uLens, uPass, uBlush, uGlow;
  uniform vec3 uHeadPos, uHeadFwd, uHeadUp;
  vec2 nNearest(vec2 px) { return texture2D(uCharDepth, clamp(px / uPixel, 0., 1.)).rg; }
  float nDepthAt(vec2 px) { return nNearest(px).r; }
  // Adds a second light by hue only. Brightness never climbs above the stronger of the two.
  vec3 nTintBy(vec3 c, vec3 add) {
    vec3 s = c + add;
    float v = max(max(s.r, s.g), s.b);
    float cap = max(max(max(c.r, c.g), c.b), max(max(add.r, add.g), add.b));
    return v > 1e-4 ? s * cap / v : c;
  }
`

/** Runs in place of the physical result. Expects dSkin, dIris and dLamp from the map stage. */
export const NPR_SHADE = /* glsl */ `
#if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
{
  vec3 L = directionalLights[0].direction;
  vec3 V = normalize(vViewPosition);
  float NoL = dot(normal, L);
  float NoV = clamp(dot(normal, V), 0., 1.);
  float z = 1. / gl_FragCoord.w;

  // Shadows cast by the body on itself: chin on neck, sleeve on dress.
  float open = 1.;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow) {
      DirectionalLightShadow ds = directionalLightShadows[0];
      open = smoothstep(.3, .7, getShadow(directionalShadowMap[0], ds.shadowMapSize, ds.shadowIntensity, ds.shadowBias, ds.shadowRadius, vDirectionalShadowCoord[0]));
    }
  #endif
  float lit = smoothstep(-.01, .07, NoL) * open;

  // The face ignores its own bumps. The edge of the shadow is swept by where the head points.
  if (uFace > .5) {
    vec3 Lw = inverseTransformDirection(L, viewMatrix);
    vec3 flatL = normalize(Lw - uHeadUp * dot(Lw, uHeadUp));
    vec3 ball = vDis - uHeadPos;
    ball = normalize(ball - uHeadUp * dot(ball, uHeadUp) * .55);
    lit = smoothstep(-.03, .03, dot(ball, flatL) + .16);
    if (uPass > .5) {
      // Fringe shadow: look a little way towards the light for hair standing in front of the skin.
      float reach = .013 * uLens * .5 * uPixel.y / z;
      // Hair only. Testing any surface let the nose throw a smudge across the mouth.
      vec2 near = nNearest(gl_FragCoord.xy + L.xy * reach);
      float gap = z - near.r;
      lit *= 1. - step(.5, near.g) * smoothstep(.007, .011, gap) * step(gap, .16);
    }
  }

  // Two tones with a thin, more saturated line where they meet, in place of a ramp texture.
  vec3 shade = mix(vec3(.72, .68, .83), vec3(.33, .27, .33), uMix);
  shade = mix(shade, mix(vec3(.97, .76, .74), vec3(.54, .34, .32), uMix), dSkin);
  shade = mix(shade, mix(vec3(.77, .76, .91), vec3(.37, .31, .39), uMix), uHair);
  shade = mix(shade, mix(vec3(.66, .68, .80), vec3(.26, .22, .27), uMix), uArmor);
  vec3 light = mix(vec3(1.05, 1.02, .98), vec3(1.04, .78, .62), uMix);
  vec3 base = diffuseColor.rgb;
  vec3 col = base * mix(shade, light, lit);
  float seam = lit * (1. - lit) * 4.;
  col *= mix(vec3(1.), mix(vec3(1.06, .93, .90), vec3(1.2, .82, .66), uMix), seam * .6 * (1. - uArmor));

  // Irises are never in shadow.
  col = mix(col, base * 1.12, dIris * .9);

  // Shine is a hard-edged patch, tinted by the paint under it.
  float NoH = max(dot(normal, normalize(L + V)), 0.);
  float gloss = smoothstep(.42, .5, pow(NoH, mix(46., 22., uArmor))) * lit * (1. - uFace) * (1. - uHair) * (1. - dSkin);
  col += base * gloss * mix(.16, .55, uArmor) * light;

  // Hair shine follows the viewer, so it slides across the crown as she turns.
  if (uHair > .5) {
  vec3 hp = normalize(vDis - uHeadPos);
  float rise = dot(hp, uHeadUp) + (dNoise(vec3(vDis.x * 70., 3., vDis.z * 70.)) - .5) * .16;
  float ring = smoothstep(.50, .56, rise) * smoothstep(.74, .67, rise) * smoothstep(.45, .6, pow(NoV, 2.2));
  col += ring * lit * mix(vec3(.17, .16, .16), vec3(.20, .11, .07), uMix);
  }

  #if NUM_POINT_LIGHTS > 0
  {
    IncidentLight pl;
    getPointLightInfo(pointLights[0], -vViewPosition, pl);
    col = nTintBy(col, base * pl.color * max(dot(normal, pl.direction) * .7 + .3, 0.) * .16 * (1. - dIris));
  }
  #endif

  // Edge light of even width: lit only where something much further away sits a few pixels to the side.
  float side = normal.x < 0. ? -1. : 1.;
  float edge = 0.;
  if (uPass > .5) {
    float w = .0045 * uPixel.y * (uLens / 2.414) / sqrt(z);
    float d = nDepthAt(gl_FragCoord.xy + vec2(side * w, 0.));
    edge = smoothstep(.10, .17, (d < 1e-4 ? 1e3 : d) - z) * pow(1. - NoV, .55);
  } else edge = pow(1. - NoV, 3.5) * .6;
  vec3 rim = mix(vec3(1., .93, .86) * .42, side < 0. ? vec3(.16, 1., .62) * .95 : vec3(1., .46, .16) * .85, uMix);
  col += rim * edge * mix(.35, 1., mix(lit, 1., uMix)) * (.3 + .7 * base) * (1. - uFace * .55);

  // Surfaces turning away darken softly, which keeps pale cloth from looking flat.
  float away = smoothstep(.25, 1., pow(1. - NoV, 2.6)) * (1. - edge);
  col *= mix(vec3(1.), mix(vec3(.74, .69, .80), vec3(.95, .55, .50), dSkin), away * .55 * (1. - uFace));

  // Eyes and brows show faintly through the fringe while she faces the camera.
  if (uHair > .5 && uPass > .5) {
    vec4 eye = texture2D(uEyes, gl_FragCoord.xy / uPixel);
    float behind = eye.a - z;
    float facing = dot(uHeadFwd, normalize(cameraPosition - vDis));
    col = mix(col, eye.rgb, step(1e-4, eye.a) * step(-.01, behind) * step(behind, .14) * smoothstep(.4, .8, facing) * .42);
  }

  outgoingLight = mix(outgoingLight, col, uCel);
  outgoingLight += base * dLamp * (1.4 + uGlow * 2.6);
}
#endif
`

/** Averages normals across hard edges, so outlines do not split open at the corners of armor. */
export function addSmoothNormals(g: THREE.BufferGeometry) {
  if (g.attributes.aSmooth) return
  const p = g.attributes.position
  const n = g.attributes.normal
  const sums = new Map<string, THREE.Vector3>()
  const keys: string[] = []
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`
    keys.push(k)
    let s = sums.get(k)
    if (!s) sums.set(k, (s = new THREE.Vector3()))
    s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i)
  }
  const out = new Float32Array(p.count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.copy(sums.get(keys[i])!)
    // Two-sided sheets cancel out, so they keep their own normal.
    if (v.lengthSq() < 1e-3) v.set(n.getX(i), n.getY(i), n.getZ(i))
    v.normalize().toArray(out, i * 3)
  }
  g.setAttribute('aSmooth', new THREE.BufferAttribute(out, 3))
}
