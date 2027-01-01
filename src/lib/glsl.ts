/** Uniforms shared by every world shader, so one number moves the whole scene. */
export const U = {
  uTime: { value: 0 },
  uMix: { value: 0 },
  uPulse: { value: 0 },
}

export const NOISE = /* glsl */ `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*noise(p); p = p*2.03 + 17.1; a *= .5; } return s; }
`

/**
 * The transformation is one fire line that starts at the character's feet and runs outward.
 * Grass, flowers, ground, structures and particles all ask the same question: has it passed me?
 */
export const WORLD = /* glsl */ `
uniform float uTime, uMix, uPulse;
${NOISE}
float burnFront(){ return pow(uMix, 1.7) * 44.; }
float burnDist(vec2 p){ return length(p) + (noise(p * .9) - .5) * 2.6; }
float burnt(vec2 p){ return step(.001, uMix) * (1. - smoothstep(burnFront() - 1.6, burnFront(), burnDist(p))); }
float burnEdge(vec2 p){ return exp(-abs(burnDist(p) - burnFront() + .5) * 1.7) * smoothstep(0., .02, uMix) * (1. - smoothstep(.88, 1., uMix)); }
vec3 fogColor(){ return mix(vec3(.27, .43, .31), vec3(.055, .024, .014), smoothstep(.1, .9, uMix)); }
vec3 addFog(vec3 c, float d){ return mix(c, fogColor(), 1. - exp(-d * d * .0026)); }
`

export const OUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`
