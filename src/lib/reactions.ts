import * as THREE from 'three'
import type { Mood } from '../config/expressions'
import type { Slot } from '../config/characters'
import { live, useStore } from '../hooks/useCharacterState'
import { chime, clang } from './audio'

export interface Reaction { clip?: string; mood?: Mood }

/** Where each character can be touched, in CSS pixels. Written every frame by CharacterViewer. */
export const touch = {
  head: { on: false, x: 0, y: 0, r: 0 },
  firefly: { on: false, x: 0, top: 0, bottom: 0, r: 0 },
  sam: { on: false, x: 0, top: 0, bottom: 0, r: 0 },
}

/** Head pats, eased. `side` is where the hand is, from -1 to 1. */
export const pat = { amount: 0, side: 0, active: false }

/** Bursts of light waiting to be drawn: how many, and round whom. */
export const sparks: { slot: Slot; n: number }[] = []

const now = () => performance.now() / 1000
let holdUntil = 0
let length = 0
let auto = 0
let lastChime = 0
let owed = 0
const ends: Record<Slot, number> = { firefly: 0, sam: 0 }

function react(slot: Slot, r: Reaction, seconds: number) {
  const { model } = useStore.getState().models[slot]
  if (!model) return
  // Models without this pose still get the expression, light and sound.
  const clip = r.clip && model.clips.includes(r.clip) ? r.clip : undefined
  useStore.getState().setReact(slot, { ...r, clip })
  ends[slot] = now() + seconds
}

export function stopReaction(slot: Slot) {
  ends[slot] = 0
  if (useStore.getState().react[slot]) useStore.getState().setReact(slot, null)
}

export const onHead = (x: number, y: number) => touch.head.on && Math.hypot(x - touch.head.x, y - touch.head.y) < touch.head.r
export function onBody(slot: Slot, x: number, y: number) {
  const b = touch[slot]
  return b.on && y > b.top && y < b.bottom && Math.abs(x - b.x) < b.r
}

/** One movement of the hand on her head. */
export function stroke(x: number) {
  pat.side = THREE.MathUtils.clamp((x - touch.head.x) / (touch.head.r || 1), -1, 1)
  holdUntil = now() + 0.7
  if (pat.active) return
  pat.active = true
  length = 0
  stopReaction('firefly')
}

/** The same, from a button: a few strokes without a mouse. */
export function patOnce() {
  auto = now() + 2.7
  stroke(touch.head.x)
}

export function poke() {
  if (pat.active) return
  chime(0.5)
  react('firefly', { mood: 'surprised' }, 1.1)
}

const ANSWERS = ['Idle Proud', 'Idle Vow', 'Idle Kneel']
let answer = 0
/** SAM answers with pride first, then an oath, then a knee to the ground. */
export function salute() {
  const { model } = useStore.getState().models.sam
  if (!model || now() < ends.sam - 3.9) return
  react('sam', { clip: ANSWERS[answer++ % ANSWERS.length] }, 4.8)
  live.pulse = Math.max(live.pulse, 0.55)
  sparks.push({ slot: 'sam', n: 34 })
  clang()
}

export const glow = { sam: 0 }

/** Runs once per frame. */
export function tickReactions(dt: number) {
  const t = now()
  if (t < auto) {
    pat.side = Math.sin(t * 6.5) * 0.7
    holdUntil = t + 0.2
  }
  if (pat.active) {
    length += dt
    owed += dt * 7
    if (owed >= 1) { sparks.push({ slot: 'firefly', n: Math.floor(owed) }); owed %= 1 }
    if (t - lastChime > 0.42) { lastChime = t; chime(0.4 + Math.min(0.6, length * 0.15)) }
    if (t > holdUntil || live.present.firefly < 0.5) {
      pat.active = false
      // A quick pat earns a smile, a proper one makes her shy, and a long one goes to her heart.
      if (length > 5) { react('firefly', { clip: 'Idle Heartfelt', mood: 'content' }, 5); sparks.push({ slot: 'firefly', n: 14 }) }
      else if (length > 2.2) react('firefly', { clip: 'Idle Shy', mood: 'shy' }, 4)
      else react('firefly', { mood: 'smile' }, 1.8)
    }
  }
  pat.amount = THREE.MathUtils.damp(pat.amount, Number(pat.active), pat.active ? 7 : 4, dt)
  for (const slot of ['firefly', 'sam'] as Slot[]) if (ends[slot] && t > ends[slot]) stopReaction(slot)
  glow.sam = THREE.MathUtils.damp(glow.sam, Number(ends.sam > 0), ends.sam ? 5 : 1.8, dt)
}
