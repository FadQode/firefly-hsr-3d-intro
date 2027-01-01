import type { Slot } from './characters'

export interface Credit {
  title?: string
  author?: string
  license?: string
  source?: string
  /** Who prepared the file, when that is not the author. */
  sharedBy?: string
  /** Anything changed for this site. */
  changes?: string
}

/**
 * The files carry no name. Their preview pictures are signed only with a white dripping skull.
 * Once you know who that is, put the name in `sharedBy` and the page in `source`.
 */
const MODELS: Credit = {
  author: 'HoYoverse',
  sharedBy: 'an artist who signs with a dripping skull, name not given',
  changes: 'Skeletons, poses and expressions were added for this site',
}

/**
 * Files placed here load automatically. Models dropped onto the page take priority
 * and are remembered in this browser only.
 *
 * Credits embedded in a GLB (Sketchfab does this) are read automatically.
 * Fill `credit` in only when the file carries none.
 */
export const ASSETS: Record<Slot, { url: string; credit?: Credit }> = {
  firefly: { url: `${import.meta.env.BASE_URL}models/firefly-posed.glb`, credit: MODELS },
  sam: { url: `${import.meta.env.BASE_URL}models/sam-posed.glb`, credit: MODELS },
}
