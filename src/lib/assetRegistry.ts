import { ASSETS, type Credit } from '../config/assets'
import type { Slot } from '../config/characters'
import { useStore } from '../hooks/useCharacterState'
import { fetchModelFile, loadModel } from './modelLoader'

/* Dropped models are kept in IndexedDB. They stay on this computer and are never uploaded. */
const open = () =>
  new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open('beyond-the-shell', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('models')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
async function db<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const d = await open()
    return await new Promise<T>((res, rej) => {
      const r = fn(d.transaction('models', mode).objectStore('models'))
      r.onsuccess = () => { res(r.result); d.close() }
      r.onerror = () => { rej(r.error); d.close() }
    })
  } catch {
    return undefined // Private windows can refuse storage. The model still works for this visit.
  }
}

async function install(slot: Slot, files: File[], credit?: Credit) {
  const { setModel } = useStore.getState()
  setModel(slot, { status: 'loading', progress: 0.9, error: undefined })
  try {
    const model = await loadModel(slot, files)
    const old = useStore.getState().models[slot].model
    setModel(slot, { status: 'ready', progress: 1, model, clip: null, credit: model.credit ?? credit })
    old?.dispose()
    return true
  } catch (e) {
    const had = useStore.getState().models[slot].model
    setModel(slot, { status: had ? 'ready' : 'error', error: e instanceof Error ? e.message : 'That file could not be read.' })
    return false
  }
}

export async function placeModel(slot: Slot, files: File[]) {
  if (await install(slot, files)) await db('readwrite', (s) => s.put(files, slot))
}

export async function removeModel(slot: Slot) {
  const { models, setModel } = useStore.getState()
  const old = models[slot].model
  setModel(slot, { status: 'empty', model: undefined, clip: null, credit: undefined, progress: 0, error: undefined })
  old?.dispose()
  await db('readwrite', (s) => s.delete(slot))
}

const started = new Set<Slot>()
/** Dropped file first, then /public/models. Each slot is only ever requested once. */
export async function ensureModel(slot: Slot) {
  if (started.has(slot)) return
  started.add(slot)
  const { setModel } = useStore.getState()
  setModel(slot, { status: 'loading', progress: 0 })
  const saved = await db<File[]>('readonly', (s) => s.get(slot))
  if (saved?.length) return void (await install(slot, saved))
  const file = await fetchModelFile(ASSETS[slot].url, (p) => setModel(slot, { progress: p * 0.9 }))
  if (useStore.getState().models[slot].status === 'ready') return
  if (file) await install(slot, [file], ASSETS[slot].credit)
  else setModel(slot, { status: 'empty', progress: 0 })
}

/** Reads dropped files, walking into folders so FBX textures come along. */
export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[]
  if (!entries.length) return [...dt.files]
  const out: File[] = []
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) return void out.push(await new Promise<File>((r, j) => (e as FileSystemFileEntry).file(r, j)))
    const reader = (e as FileSystemDirectoryEntry).createReader()
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((r, j) => reader.readEntries(r, j))
      if (!batch.length) break
      for (const b of batch) await walk(b)
    }
  }
  for (const e of entries) await walk(e)
  return out
}
