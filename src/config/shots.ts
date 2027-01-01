export interface Shot {
  /** Camera azimuth around the character, radians. */
  az: number
  dist: number
  /** Camera height. */
  y: number
  /** Look-at height. */
  ty: number
  fov: number
  /** Where the character sits on screen, as a fraction of the viewport from centre. */
  sx: number
  sy: number
}

export const BASE: Shot = { az: 0, dist: 5, y: 1.2, ty: 1, fov: 32, sx: 0, sy: 0 }

const shot = (s: Partial<Shot>): Shot => ({ ...BASE, ...s })

/** One per section, in page order. Story and girl sections override these per beat. */
export const SHOTS: Shot[] = [
  shot({ az: 0.22, dist: 4.5, y: 1.0, ty: 0.98, sx: 0.17 }),
  shot({ az: -0.35, dist: 3.5, y: 1.15, ty: 0.95, sx: -0.2 }),
  shot({ az: -0.32, dist: 6.5, y: 0.5, ty: 1.08, sx: 0.15 }),
  shot({ az: 0, dist: 6.6, y: 1.0, ty: 1.12 }),
  shot({ az: 0.6, dist: 7.4, y: 0.4, ty: 1.7, sx: 0.2 }),
  shot({ az: 0.15, dist: 5.4, y: 1.1, ty: 1.08 }),
  shot({ az: -0.25, dist: 6.4, y: 0.55, ty: 1.35, sx: 0.18 }),
]

export type Angle = 'full' | 'portrait' | 'profile' | 'back'
export const ANGLES: { id: Angle; label: string; shot: Partial<Shot> }[] = [
  { id: 'full', label: 'Full', shot: { az: -0.2, dist: 4.3, y: 1.0, ty: 0.9 } },
  { id: 'portrait', label: 'Portrait', shot: { az: 0.18, dist: 1.55, y: 1.5, ty: 1.46 } },
  { id: 'profile', label: 'Profile', shot: { az: 1.45, dist: 2.7, y: 1.2, ty: 1.15 } },
  { id: 'back', label: 'Back', shot: { az: 3.0, dist: 3.9, y: 1.3, ty: 0.95 } },
]
