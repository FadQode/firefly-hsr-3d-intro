import type { Mood } from './expressions'

export type Slot = 'firefly' | 'sam'
export const SLOTS: Slot[] = ['firefly', 'sam']

export interface Hotspot {
  id: string
  label: string
  text: string
  /** Bone to follow when the rig has a matching one. */
  bone?: RegExp
  /** Fallback position: x and z in units of height, y as a fraction of height. */
  at: [number, number, number]
}

export interface CharacterConfig {
  name: string
  /** Height in world units after normalising the loaded model. */
  height: number
  /** Extra yaw, in radians, if a model does not face +Z. */
  yaw: number
  /** Pose for each page section, by section number, used when the model has a clip of that name. */
  moods: Record<number, string>
  /** Expression that goes with each pose. */
  faces: Record<string, Mood>
  hotspots: Hotspot[]
}

export const CHARACTERS: Record<Slot, CharacterConfig> = {
  firefly: {
    name: 'Firefly',
    height: 1.7,
    yaw: 0,
    moods: { 1: 'Idle At Ease', 4: 'Idle Stargazing', 6: 'Idle At Ease' },
    faces: { 'Idle Reaching': 'smile', 'Idle Wave': 'smile', 'Idle Shy': 'shy', 'Idle Heartfelt': 'content', 'Idle Stargazing': 'wistful', 'Idle Twirl': 'smile' },
    hotspots: [],
  },
  sam: {
    name: 'SAM',
    height: 2.35,
    yaw: 0,
    moods: { 2: 'Idle Combat Stance', 4: 'Idle Launch', 5: 'Idle Strike' },
    faces: {},
    hotspots: [
      { id: 'helmet', label: 'Helmet', text: 'The only face most people ever see. It gives nothing away about who is behind it.', bone: /head$/i, at: [0, 0.93, 0.08] },
      { id: 'plating', label: 'Armor plating', text: 'Hard edges over a living person. Everything soft is on the inside.', bone: /(upper_?chest|spine_?0?[23]|chest)$/i, at: [0.12, 0.74, 0.12] },
      { id: 'limbs', label: 'Mechanical limbs', text: 'Built to strike, and moved by the same hands that would rather hold something gently.', bone: /(left|l)[_ .]?(fore_?arm|lower_?arm|elbow)|(fore_?arm|lower_?arm)[_ .]?(l|left)$/i, at: [0.25, 0.56, 0.05] },
      { id: 'core', label: 'Energy core', text: 'The light at the centre of the armor, and the warmest thing about it.', bone: /(spine|spine_?0?1)$/i, at: [0, 0.62, 0.14] },
      { id: 'thrusters', label: 'Thrusters', text: 'Turn the model around to see them. This is how a promise to arrive gets kept.', bone: /^chest$/i, at: [-0.14, 0.7, -0.16] },
    ],
  },
}

/** The clip to show: the visitor's pick if there is one, otherwise the pose that suits the section. */
export function clipFor(slot: Slot, picked: string | null, clips: string[], idle: string | null, section: number) {
  const mood = CHARACTERS[slot].moods[section]
  return picked ?? (mood && clips.includes(mood) ? mood : idle)
}
