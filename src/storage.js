import { openDB } from 'idb'
import { defaults } from './time.js'

const database = openDB('worktime', 1, {
  upgrade(db) { db.createObjectStore('local') }
})

export async function read() {
  return (await database).get('local', 'state').then(value => value ?? {
    version: 1, revision: 0, entries: [], settings: defaults
  })
}

let requested = false

// Ask the browser not to evict the time log when the device runs low on space.
export async function keepStorage() {
  if (requested || !navigator.storage?.persist) return
  requested = true
  try {
    if (!await navigator.storage.persisted()) await navigator.storage.persist()
  } catch { /* Records are still saved, without protection from eviction. */ }
}

// Check the revision inside the write transaction so two tabs can't overwrite one another.
export async function write(state) {
  const db = await database
  const tx = db.transaction('local', 'readwrite')
  const saved = await tx.store.get('state')
  if ((saved?.revision ?? 0) !== state.revision) {
    throw new Error('Another tab changed your shifts. Reload the page and try again.')
  }
  const next = { ...state, revision: state.revision + 1 }
  await tx.store.put(next, 'state')
  await tx.done
  return next
}
