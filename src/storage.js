import { openDB } from 'idb'
import { existingKey, isSealed, newKey, sameKey, seal, unseal } from './lock.js'
import { defaults } from './time.js'
import { readable } from './transfer.js'

const database = openDB('worktime', 1, {
  upgrade(db) { db.createObjectStore('local') }
})
const unprotected = {}
// Holds the key in memory while the app is unlocked. Each change gets a new object, so
// work that started before a lock can tell that it has to discard its result.
let session = unprotected
let locks = 0

export class DamagedData extends Error {}

export const load = async () => (await database).get('local', 'state')
const empty = revision => ({ version: 1, revision, entries: [], settings: defaults })

export const isProtected = () => session !== unprotected

export function forgetKey() {
  session = unprotected
  locks++
}

// Returns null when the time log is locked.
export async function read() {
  const started = session
  const record = await load()
  if (session !== started) return read()
  if (!isSealed(record)) {
    session = unprotected
    if (record !== undefined && !readable(record)) throw new DamagedData('The stored data is damaged. Reload the page.')
    return record ?? empty(0)
  }
  if (!sameKey(record, session)) {
    session = unprotected
    return null
  }
  const state = await unseal(record, started)
  return session === started ? state : read()
}

async function open(password) {
  const record = await load()
  if (!isSealed(record)) throw Error('App lock changed in another tab. Reload the page and try again.')
  const opened = await existingKey(record, password)
  try {
    return { opened, state: await unseal(record, opened) }
  } catch {
    throw Error('Could not unlock Worktime. Check your password.')
  }
}

export async function unlock(password) {
  const started = locks
  const { opened, state } = await open(password)
  // Deriving the key takes a moment. Another tab may have locked the app meanwhile.
  if (locks !== started) throw Error('Worktime was locked in another tab. Try again.')
  session = opened
  return state
}

export async function checkPassword(password) { await open(password) }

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
// Returns null if the app was locked while saving. The change is still stored.
async function commit(state, target) {
  const started = session
  const next = { ...state, revision: state.revision + 1 }
  // Encrypt first. A transaction closes while it waits for anything but the database.
  const record = target === unprotected ? next : await seal(next, target)
  const db = await database
  const tx = db.transaction('local', 'readwrite')
  const saved = await tx.store.get('state')
  if ((saved?.revision ?? 0) !== state.revision) {
    throw new Error('Another tab changed your shifts. Reload the page and try again.')
  }
  await tx.store.put(record, 'state')
  await tx.done
  if (session !== started) return null
  session = target
  return next
}

export const write = state => commit(state, session)
export const protect = async (state, password) => commit(state, await newKey(password))
export const unprotect = state => commit(state, unprotected)

export async function erase() {
  const tx = (await database).transaction('local', 'readwrite')
  const saved = await tx.store.get('state')
  // Continue the count so other tabs notice the change.
  const state = empty((Number.isInteger(saved?.revision) ? saved.revision : 0) + 1)
  await tx.store.put(state, 'state')
  await tx.done
  session = unprotected
  return state
}
