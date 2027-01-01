import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CHARACTERS, SLOTS, type Slot } from '../../config/characters'
import { useStore } from '../../hooks/useCharacterState'
import { filesFromDrop, placeModel } from '../../lib/assetRegistry'

/** File button for one character. Accepts several files so FBX and GLTF textures can come too. */
export function ModelPicker({ slot, compact }: { slot: Slot; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const { status, error } = useStore((s) => s.models[slot])
  const name = CHARACTERS[slot].name
  const busy = status === 'loading'
  return (
    <div className={compact ? '' : 'w-64 text-center'}>
      <button className={compact ? 'ctl' : 'pick'} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Loading…' : compact ? 'Replace model' : `Place your ${name} model`}
      </button>
      {!compact && !busy && <p className="mt-3 text-sm leading-snug">Choose a GLB, GLTF, VRM or FBX file, or drop it anywhere on the page.</p>}
      {error && <p role="alert" className="mt-2 text-sm leading-snug font-semibold">{error}</p>}
      <input
        ref={input} type="file" multiple hidden accept=".glb,.gltf,.vrm,.fbx,.bin,image/*,.tga,.ktx2"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void placeModel(slot, files)
        }}
      />
    </div>
  )
}

/** Shown while a file is dragged over the window: one half of the screen for each of them. */
export function DropZone() {
  const [over, setOver] = useState(false)
  const [side, setSide] = useState<Slot>('firefly')
  useEffect(() => {
    let timer = 0
    const sideOf = (e: DragEvent): Slot => (e.clientX < innerWidth / 2 ? 'firefly' : 'sam')
    const drag = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      setOver(true)
      setSide(sideOf(e))
      clearTimeout(timer)
      timer = window.setTimeout(() => setOver(false), 250)
    }
    const drop = async (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      setOver(false)
      const slot = sideOf(e)
      const files = await filesFromDrop(e.dataTransfer)
      if (files.length) await placeModel(slot, files)
    }
    addEventListener('dragover', drag)
    addEventListener('drop', drop)
    return () => { removeEventListener('dragover', drag); removeEventListener('drop', drop); clearTimeout(timer) }
  }, [])
  return (
    <AnimatePresence>
      {over && (
        <motion.div className="fixed inset-0 z-50 grid grid-cols-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {SLOTS.map((s) => (
            <div key={s} className="grid place-items-center p-6 text-center transition-opacity duration-200"
              style={{ background: s === 'sam' ? 'rgb(20 9 5 / .93)' : 'rgb(196 222 203 / .93)', color: s === 'sam' ? '#ffb27a' : '#0d352f', opacity: side === s ? 1 : 0.6 }}>
              <div>
                <p className={s === 'sam' ? 'armor' : 'her'} style={{ fontSize: 'clamp(2.2rem,6vw,6rem)' }}>{CHARACTERS[s].name}</p>
                <p className="mt-4">Drop here to place this model</p>
              </div>
            </div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
