import { live, useStore } from '../hooks/useCharacterState'

/* Everything here is synthesised in the browser. There are no audio files to license. */
let ctx: AudioContext | null = null
let master: GainNode
let meadow: GainNode
let forge: GainNode
let echo: DelayNode
let noise: AudioBuffer

const osc = (type: OscillatorType, freq: number, gain: number, to: AudioNode, detune = 0) => {
  const o = ctx!.createOscillator()
  const g = ctx!.createGain()
  o.type = type
  o.frequency.value = freq
  o.detune.value = detune
  g.gain.value = gain
  o.connect(g).connect(to)
  o.start()
  return { o, g }
}
const filter = (type: BiquadFilterType, freq: number, q: number, to: AudioNode) => {
  const f = ctx!.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  f.connect(to)
  return f
}
const hiss = (to: AudioNode, gain: number) => {
  const s = ctx!.createBufferSource()
  const g = ctx!.createGain()
  s.buffer = noise
  s.loop = true
  g.gain.value = gain
  s.connect(g).connect(to)
  s.start()
  return s
}

function build() {
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  meadow = ctx.createGain()
  forge = ctx.createGain()
  forge.gain.value = 0
  meadow.connect(master)
  forge.connect(master)

  echo = ctx.createDelay(2)
  echo.delayTime.value = 0.52
  const fb = ctx.createGain()
  fb.gain.value = 0.46
  echo.connect(filter('lowpass', 2100, 0.3, fb))
  fb.connect(echo)
  fb.connect(master)

  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

  // Meadow: a soft open chord with wind behind it.
  const pad = filter('lowpass', 720, 0.4, meadow)
  for (const [f, g] of [[146.83, 0.05], [220, 0.04], [293.66, 0.026], [369.99, 0.016]]) {
    osc('triangle', f, g, pad, -5)
    osc('sine', f, g, pad, 6)
  }
  const wind = filter('bandpass', 460, 0.7, meadow)
  hiss(wind, 0.035)
  osc('sine', 0.09, 170, wind.frequency as unknown as AudioNode)

  // Forge: a low engine beat, two detuned saws and a slow furnace breath.
  const low = filter('lowpass', 190, 3, forge)
  osc('sawtooth', 36.7, 0.16, low)
  osc('sawtooth', 36.7, 0.16, low, 13)
  osc('square', 73.4, 0.03, low, -9)
  osc('sine', 0.13, 80, low.frequency as unknown as AudioNode)
  const fire = filter('bandpass', 240, 0.5, forge)
  hiss(fire, 0.16)
  osc('sine', 0.21, 110, fire.frequency as unknown as AudioNode)

  bell()
  setInterval(() => {
    if (!ctx || ctx.state !== 'running') return
    const t = ctx.currentTime
    meadow.gain.setTargetAtTime(1 - live.mix, t, 0.5)
    forge.gain.setTargetAtTime(live.mix * 0.85, t, 0.5)
  }, 160)
}

const NOTES = [587.33, 659.25, 739.99, 880, 987.77, 1174.66]
function bell() {
  if (ctx!.state === 'running' && !useStore.getState().muted) {
    if (live.mix < 0.4) tone(NOTES[Math.floor(Math.random() * NOTES.length)], 0.03, 2.6)
    else if (live.mix > 0.8) tone(55 + Math.random() * 25, 0.09, 1.5, 'triangle')
  }
  setTimeout(bell, 1400 + Math.random() * 3400)
}

function tone(freq: number, gain: number, dur: number, type: OscillatorType = 'sine') {
  if (!ctx || useStore.getState().muted) return
  const t = ctx.currentTime
  const { o, g } = osc(type, freq, 0, master)
  g.connect(echo)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.stop(t + dur + 0.05)
}

export const blip = () => tone(live.mix > 0.5 ? 220 : 880, 0.035, 0.16, live.mix > 0.5 ? 'triangle' : 'sine')

/** Small bells for a head pat, climbing as it goes on. */
let step = 0
export function chime(level: number) {
  tone(NOTES[step++ % NOTES.length] * (level > 0.8 ? 2 : 1), 0.03 + level * 0.02, 0.9)
}

/** Struck metal and a breath from the furnace, for SAM's answer. */
export function clang() {
  tone(196, 0.09, 1.1, 'triangle')
  tone(293.7, 0.05, 0.8, 'triangle')
  whoosh(true)
}

/** A rush of air for the switch, rising into the armor and falling back out of it. */
export function whoosh(up: boolean) {
  if (!ctx || useStore.getState().muted) return
  const t = ctx.currentTime
  const g = ctx.createGain()
  g.connect(master)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.35)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5)
  const f = filter('bandpass', up ? 160 : 1500, 1.4, g)
  f.frequency.exponentialRampToValueAtTime(up ? 1900 : 220, t + 1.1)
  hiss(f, 1).stop(t + 1.6)
  if (up) tone(48, 0.3, 1.4, 'triangle')
}

export async function toggleSound() {
  const muted = !useStore.getState().muted
  useStore.getState().set({ muted })
  if (!muted && !ctx) build()
  if (!ctx) return
  if (!muted) await ctx.resume()
  master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.4)
  if (muted) setTimeout(() => { if (useStore.getState().muted) void ctx?.suspend() }, 1500)
}
