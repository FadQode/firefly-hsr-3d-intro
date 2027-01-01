import { ASSETS } from '../config/assets'
import type { Slot } from '../config/characters'
import { useStore } from '../hooks/useCharacterState'
import { filmed, loadFilmed } from './filmed'
import type { LoadedModel } from './modelLoader'

const started = new Set<Slot>()

/**
 * Brings a character in. Each one is only ever requested once.
 * `bun run dev` uses the 3D models in public/models. The built site uses the filmed characters.
 */
export async function ensureModel(slot: Slot) {
  if (started.has(slot)) return
  started.add(slot)
  const { setModel } = useStore.getState()
  const onProgress = (progress: number) => setModel(slot, { progress })
  setModel(slot, { status: 'loading', progress: 0, error: undefined })
  try {
    let model: LoadedModel | undefined
    if (import.meta.env.DEV && !filmed) {
      const { fetchModelFile, loadModel } = await import('./modelLoader')
      const file = await fetchModelFile(ASSETS[slot].url, (p) => onProgress(p * 0.9))
      if (file) model = await loadModel(slot, [file])
    }
    model ??= await loadFilmed(slot, onProgress)
    setModel(slot, { status: 'ready', progress: 1, model, clip: null, credit: model.credit ?? ASSETS[slot].credit })
  } catch (e) {
    console.warn('[characters]', e)
    setModel(slot, { status: 'error', error: e instanceof Error ? e.message : 'This character could not be loaded.' })
  }
}
