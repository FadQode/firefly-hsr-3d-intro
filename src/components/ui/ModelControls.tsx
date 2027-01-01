import { useEffect } from 'react'
import { CHARACTERS, clipFor, SLOTS, type Slot } from '../../config/characters'
import { EXPRESSIONS, type Mood } from '../../config/expressions'
import { ANGLES } from '../../config/shots'
import { live, resetView, useStore, zoomBy, type World } from '../../hooks/useCharacterState'
import { removeModel } from '../../lib/assetRegistry'
import { blip, whoosh } from '../../lib/audio'
import { patOnce, salute, stopReaction } from '../../lib/reactions'
import { ModelPicker } from './ModelPicker'

export function CharacterSwitcher() {
  const dual = useStore((s) => s.dual)
  const flip = () => {
    const next: Slot = dual === 'sam' ? 'firefly' : 'sam'
    live.pulse = 1
    whoosh(next === 'sam')
    useStore.getState().set({ dual: next })
  }
  return (
    <button className="switch" role="switch" aria-checked={dual === 'sam'} aria-label="Switch between Firefly and SAM" onClick={flip}>
      <span className={`her ${dual === 'firefly' ? 'on' : ''}`}>FIREFLY</span>
      <span className="track"><span className="knob" /></span>
      <span className={`armor ${dual === 'sam' ? 'on' : ''}`}>SAM</span>
    </button>
  )
}

/** Lists only the clips found in the loaded file. */
export function ClipList({ slot }: { slot: Slot }) {
  const { model, clip, status } = useStore((s) => s.models[slot])
  const section = useStore((s) => s.section)
  if (status !== 'ready' || !model) return null
  const shown = clipFor(slot, clip, model.clips, model.animator.idle, section)
  if (!model.clips.length) {
    return <p className="copy text-[0.9375rem]">{model.animator.bones.length ? 'This file has no animations, so breathing, gaze and wind are added live.' : 'This model has no skeleton, so it can be turned and viewed but not posed.'}</p>
  }
  return (
    <div className="flex gap-x-5" role="group" aria-label="Poses">
      <span className="tag" aria-hidden>Pose</span>
      <div className="flex max-h-28 flex-wrap gap-x-5 overflow-y-auto">
      {model.clips.map((c) => (
        <button key={c} className="ctl" aria-pressed={shown === c} onClick={() => { blip(); stopReaction(slot); useStore.getState().setModel(slot, { clip: c }) }}>
          {c.split('|').pop()!.replace(/[_-]+/g, ' ').replace(/^idle (?=\S)/i, '')}
        </button>
      ))}
      </div>
    </div>
  )
}

/** Pressing the current expression again hands the face back to the pose. */
export function FaceList({ slot }: { slot: Slot }) {
  const { model, mood } = useStore((s) => s.models[slot])
  if (!model?.face.ready) return null
  return (
    <div className="flex gap-x-5" role="group" aria-label="Expressions">
      <span className="tag" aria-hidden>Face</span>
      <div className="flex flex-wrap gap-x-5">
      {(Object.keys(EXPRESSIONS) as Mood[]).map((m) => (
        <button key={m} className="ctl" aria-pressed={mood === m} onClick={() => { blip(); stopReaction(slot); useStore.getState().setModel(slot, { mood: mood === m ? null : m }) }}>{EXPRESSIONS[m].label}</button>
      ))}
      </div>
    </div>
  )
}

/** The touch reactions, for keyboards and for anyone who misses them. */
export function TouchButton({ slot }: { slot: Slot }) {
  const ready = useStore((s) => s.models[slot].status === 'ready')
  if (!ready) return null
  return <button className="ctl act" onClick={slot === 'sam' ? salute : patOnce}>{slot === 'sam' ? 'Salute SAM' : 'Pat her head'}</button>
}

export function AngleControls() {
  const angle = useStore((s) => s.angle)
  return (
    <div className="flex flex-wrap gap-x-5" role="group" aria-label="Camera angle">
      {ANGLES.map((a) => (
        <button key={a.id} className="ctl" aria-pressed={angle === a.id} onClick={() => { blip(); resetView(); useStore.getState().set({ angle: angle === a.id ? null : a.id }) }}>{a.label}</button>
      ))}
    </div>
  )
}

const WORLDS: { id: World; label: string }[] = [{ id: 'auto', label: 'Her own world' }, { id: 'meadow', label: 'Meadow' }, { id: 'forge', label: 'Forge' }]

async function setExplore(on: boolean) {
  useStore.getState().set({ explore: on })
  try {
    if (on) await document.documentElement.requestFullscreen?.()
    else if (document.fullscreenElement) await document.exitFullscreen()
  } catch { /* iPhones have no page fullscreen. The clean view still works. */ }
}

function Zoom() {
  return (
    <>
      <button className="ctl w-8 text-lg" aria-label="Zoom out" onClick={() => zoomBy(1.2)}>−</button>
      <button className="ctl w-8 text-lg" aria-label="Zoom in" onClick={() => zoomBy(1 / 1.2)}>+</button>
      <button className="ctl" onClick={() => { blip(); resetView() }}>Reset view</button>
    </>
  )
}

export function GalleryControls() {
  const slot = useStore((s) => s.gallery)
  const world = useStore((s) => s.galleryWorld)
  const status = useStore((s) => s.models[slot].status)
  const set = useStore((s) => s.set)
  return (
    <div className="flex w-full flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="order-last flex flex-col gap-1 md:order-none md:w-[36vw]">
      <div className="flex items-end gap-7">
        {SLOTS.map((s) => (
          <button key={s} aria-pressed={slot === s} onClick={() => { if (slot !== s) { live.pulse = 0.7; whoosh(s === 'sam'); set({ gallery: s }) } }}
            className={`${s === 'sam' ? 'armor' : 'her'} text-[clamp(1.7rem,3.6vw,3.2rem)] transition-opacity duration-500 ${slot === s ? '' : 'opacity-40 hover:opacity-70'}`}>
            {CHARACTERS[s].name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5" role="group" aria-label="Environment">
        {WORLDS.map((w) => <button key={w.id} className="ctl" aria-pressed={world === w.id} onClick={() => { blip(); set({ galleryWorld: w.id }) }}>{w.id === 'auto' ? (slot === 'sam' ? 'Its own world' : w.label) : w.label}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-x-5">
        <Zoom />
        <button className="ctl" onClick={() => void setExplore(true)}>Fullscreen</button>
        {status === 'ready' && <ModelPicker slot={slot} compact />}
        {status === 'ready' && <button className="ctl" onClick={() => void removeModel(slot)}>Remove</button>}
      </div>
      </div>
      <div className="md:w-[36vw]"><TouchButton slot={slot} /><ClipList slot={slot} /><FaceList slot={slot} /></div>
    </div>
  )
}

/** The only interface left in fullscreen view. */
export function ExploreBar() {
  const explore = useStore((s) => s.explore)
  const slot = useStore((s) => s.gallery)
  useEffect(() => {
    document.documentElement.classList.toggle('is-exploring', explore)
    if (!explore) return
    const leave = () => { if (!document.fullscreenElement) useStore.getState().set({ explore: false }) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') void setExplore(false) }
    document.addEventListener('fullscreenchange', leave)
    addEventListener('keydown', key)
    return () => { document.removeEventListener('fullscreenchange', leave); removeEventListener('keydown', key) }
  }, [explore])
  if (!explore) return null
  return (
    <div className="low fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-center gap-x-6 px-5 pb-6">
      <TouchButton slot={slot} />
      <ClipList slot={slot} />
      <FaceList slot={slot} />
      <Zoom />
      <button className="ctl" onClick={() => void setExplore(false)}>Close</button>
    </div>
  )
}
