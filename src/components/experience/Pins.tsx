import * as THREE from 'three'
import { CHARACTERS, SLOTS } from '../../config/characters'
import { useStore } from '../../hooks/useCharacterState'
import { blip } from '../../lib/audio'
import { ModelPicker } from '../ui/ModelPicker'

/** DOM elements that follow points in the scene. The scene moves them, React only draws them. */
const els = new Map<string, HTMLElement>()
const v = new THREE.Vector3()
const ref = (id: string) => (el: HTMLElement | null) => { if (el) els.set(id, el); else els.delete(id) }

export function movePin(id: string, world: THREE.Vector3, camera: THREE.Camera, size: { width: number; height: number }, opacity: number) {
  const el = els.get(id)
  if (!el) return
  v.copy(world).project(camera)
  const show = opacity > 0.05 && v.z < 1
  el.style.visibility = show ? 'visible' : 'hidden'
  if (!show) return
  el.style.opacity = opacity.toFixed(2)
  el.style.transform = `translate(${((v.x + 1) * size.width) / 2}px, ${((1 - v.y) * size.height) / 2}px) translate(-50%, -50%)`
}

export function Pins() {
  const firefly = useStore((s) => !!s.models.firefly.model)
  const sam = useStore((s) => !!s.models.sam.model)
  const active = useStore((s) => s.hotspot)
  const has = { firefly, sam }
  return (
    <div className="pins">
      {SLOTS.map((slot) => !has[slot] && <div key={slot} ref={ref(`slot-${slot}`)} className="pin"><ModelPicker slot={slot} /></div>)}
      {sam && CHARACTERS.sam.hotspots.map((h) => (
        <div key={h.id} ref={ref(`spot-${h.id}`)} className="pin">
          <button className="hotspot" aria-label={h.label} aria-pressed={active === h.id}
            onClick={() => { blip(); useStore.getState().set({ hotspot: active === h.id ? null : h.id }) }} />
        </div>
      ))}
    </div>
  )
}
