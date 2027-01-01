import { create } from 'zustand'
import type { Slot } from '../config/characters'
import type { Credit } from '../config/assets'
import type { Angle } from '../config/shots'
import type { Mood } from '../config/expressions'
import type { Reaction } from '../lib/reactions'
import type { LoadedModel } from '../lib/modelLoader'

export type ModelStatus = 'empty' | 'loading' | 'ready' | 'error'
export interface ModelState {
  status: ModelStatus
  progress: number
  error?: string
  model?: LoadedModel
  /** Clip picked by the visitor. Null lets the pose follow the section. */
  clip: string | null
  /** Expression picked by the visitor. Null lets the face follow the pose. */
  mood: Mood | null
  credit?: Credit
}
export type World = 'auto' | 'meadow' | 'forge'

interface State {
  booted: boolean
  section: number
  beat: number
  dual: Slot
  gallery: Slot
  galleryWorld: World
  angle: Angle | null
  hotspot: string | null
  muted: boolean
  explore: boolean
  models: Record<Slot, ModelState>
  /** A short answer to a touch. It sits on top of the pose and then lets go. */
  react: Record<Slot, Reaction | null>
  set: (s: Partial<Omit<State, 'set' | 'setModel' | 'setReact' | 'models' | 'react'>>) => void
  setReact: (slot: Slot, r: Reaction | null) => void
  setModel: (slot: Slot, m: Partial<ModelState>) => void
}

const empty: ModelState = { status: 'empty', progress: 0, clip: null, mood: null }

export const useStore = create<State>((set) => ({
  booted: false,
  section: 0,
  beat: 0,
  dual: 'firefly',
  gallery: 'firefly',
  galleryWorld: 'auto',
  angle: null,
  hotspot: null,
  muted: true,
  explore: false,
  models: { firefly: empty, sam: empty },
  react: { firefly: null, sam: null },
  set: (s) => set(s),
  setReact: (slot, r) => set((s) => ({ react: { ...s.react, [slot]: r } })),
  setModel: (slot, m) => set((s) => ({ models: { ...s.models, [slot]: { ...s.models[slot], ...m } } })),
}))

/** Values that change every frame. Kept out of React on purpose. */
export const live = {
  /** Frames drawn so far. The loading screen waits for the first few. */
  frames: 0,
  /** Continuous section index: 2.5 is halfway between sections 2 and 3. */
  scene: 0,
  /** Progress inside each section, 0 to 1. */
  local: [0, 0, 0, 0, 0, 0, 0],
  /** 0 = meadow, 1 = forge, smoothed. */
  mix: 0,
  /** Decaying impulse fired when the visitor switches character. */
  pulse: 0,
  present: { firefly: 1, sam: 0 } as Record<Slot, number>,
  pointer: { x: 0, y: 0 },
  yaw: 0,
  yawVel: 0,
  pitch: 0,
  zoom: 1,
  dragging: false,
  /** True while "Reset view" turns the character back to the front. */
  homing: false,
}

export const resetView = () => {
  live.yaw -= Math.PI * 2 * Math.round(live.yaw / (Math.PI * 2))
  live.homing = true
  live.yawVel = 0
  live.pitch = 0
  live.zoom = 1
}
export const zoomBy = (f: number) => {
  live.zoom = Math.min(1.7, Math.max(0.35, live.zoom * f))
}
