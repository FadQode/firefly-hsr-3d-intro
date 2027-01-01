function detectWebGL() {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600
const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
const low = mobile || memory <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4

/** Read once at start-up. Frame-rate changes after that are handled by PerformanceMonitor. */
export const device = {
  webgl: detectWebGL(),
  mobile,
  low,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  maxDpr: low ? 1.25 : 1.5,
  grass: low ? 3500 : 13000,
  flowers: low ? 120 : 320,
  particles: low ? 320 : 850,
  maxTexture: low ? 1024 : 2048,
  shadows: !low,
}
