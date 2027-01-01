import type { Slot } from './characters'
import type { Shot } from './shots'

export interface Beat {
  title: string
  text: string
  slot: Slot
  /** 0 = meadow, 1 = forge. Values between leave the fire part-way across the field. */
  world: number
  shot: Partial<Shot>
}

/** The girl behind the armor. */
export const GIRL: Beat[] = [
  {
    title: 'Meet her first',
    text: 'Before the armor, there is a girl who is quiet, warm, and curious about everything she has not had time to try.',
    slot: 'firefly', world: 0,
    shot: { az: -0.35, dist: 3.5, y: 1.15, ty: 0.95 },
  },
  {
    title: 'An ordinary life',
    text: 'Pale hair, soft green, a ribbon in the wind. What she wishes for would not impress anyone: a slow afternoon, and someone to spend it with.',
    slot: 'firefly', world: 0,
    shot: { az: 0.3, dist: 1.75, y: 1.5, ty: 1.42 },
  },
  {
    title: 'The company she keeps',
    text: 'She travels with the Stellaron Hunters. They know both of her names, and what each one costs.',
    slot: 'firefly', world: 0.12,
    shot: { az: -0.95, dist: 2.7, y: 1.0, ty: 1.1 },
  },
]

export const STORY: Beat[] = [
  {
    title: 'The Republic of Glamoth',
    text: 'A nation at war with the Swarm chose to grow its soldiers instead of raising them.',
    slot: 'sam', world: 1,
    shot: { az: 0.6, dist: 7.4, y: 0.4, ty: 1.7, sx: 0.2 },
  },
  {
    title: 'Made for a purpose',
    text: 'She was engineered for that war, and handed a duty before she was handed a childhood.',
    slot: 'firefly', world: 0.85,
    shot: { az: -0.5, dist: 3.4, y: 1.9, ty: 0.95, sx: 0.18 },
  },
  {
    title: 'A name made of metal',
    text: 'To most of the galaxy she is only SAM. Few who have met the armor know that anyone is inside.',
    slot: 'sam', world: 1,
    shot: { az: 0.2, dist: 3.1, y: 1.7, ty: 1.9, sx: 0.2 },
  },
  {
    title: 'The Stellaron Hunters',
    text: 'She joined them to look for a future that nobody had already written for her.',
    slot: 'sam', world: 0.55,
    shot: { az: -0.8, dist: 5.2, y: 1.0, ty: 1.3, sx: 0.2 },
  },
  {
    title: 'A small wish',
    text: 'The way she was made is also what is taking her time away. She spends what is left wanting simple things.',
    slot: 'firefly', world: 0.2,
    shot: { az: 0.45, dist: 2.3, y: 1.45, ty: 1.3, sx: 0.18 },
  },
  {
    title: 'Her own choice',
    text: 'The girl and the armor stop being opposites here. Both of them are hers to use.',
    slot: 'firefly', world: 0,
    shot: { az: -0.2, dist: 5.4, y: 0.8, ty: 1.15, sx: 0.2 },
  },
]
