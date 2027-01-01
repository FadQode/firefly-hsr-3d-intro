/** How far each face control is moved, 0 to 1. browTilt and smile also take negative values. */
export type Face = Partial<Record<'blinkLeft' | 'blinkRight' | 'joyLeft' | 'joyRight' | 'wide' | 'browUp' | 'browTilt' | 'smile' | 'open' | 'round', number>>

export interface Expression {
  label: string
  face: Face
  /** Colour in the cheeks, 0 to 1. */
  blush?: number
}

// Firefly is gentle and a little shy, so her mouth stays closed and nothing goes to its limit.
export const EXPRESSIONS = {
  calm: { label: 'Calm', face: { smile: 0.2 } },
  smile: { label: 'Smile', face: { smile: 0.6, blinkLeft: 0.1, blinkRight: 0.1, browUp: 0.25 }, blush: 0.25 },
  content: { label: 'Content', face: { blinkLeft: 0.32, blinkRight: 0.32, smile: 0.62, browUp: 0.3 }, blush: 0.55 },
  shy: { label: 'Shy', face: { blinkLeft: 0.3, blinkRight: 0.3, browTilt: -0.6, browUp: 0.15, smile: 0.4 }, blush: 0.9 },
  wistful: { label: 'Wistful', face: { blinkLeft: 0.24, blinkRight: 0.24, browTilt: -0.5, smile: 0.25 } },
  wink: { label: 'Wink', face: { joyLeft: 1, smile: 0.6, browUp: 0.25 }, blush: 0.3 },
  surprised: { label: 'Surprised', face: { wide: 0.6, browUp: 0.7, open: 0.28, round: 0.7, smile: -0.25 }, blush: 0.3 },
  sad: { label: 'Sad', face: { blinkLeft: 0.28, blinkRight: 0.28, browTilt: -0.9, smile: -0.45 } },
  determined: { label: 'Determined', face: { blinkLeft: 0.1, blinkRight: 0.1, browTilt: 0.65, browUp: -0.15 } },
} satisfies Record<string, Expression>

export type Mood = keyof typeof EXPRESSIONS
