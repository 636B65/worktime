import { openDB } from 'idb'
import {
  isSealed, newLock, openWithPasskey, openWithPassword, sameKey, seal, toSession, unseal, unsealFirstVersion, wrapForPasskey
} from './lock.js'
import { checkNewPassword } from './password.js'
import { defaults } from './time.js'
import { dataVersion, readable, upgrade } from './transfer.js'

const database = openDB('worktime', 1, {
  upgrade(db) { db.createObjectStore('local') }
})
const unprotected = {}
// Holds the key in memory while the app is unlocked. The count changes with it, so work
// that started before a lock can tell that it has to discard its result.
let session = unprotected
let changes = 0
let passkey = null

function use(next) {
  session = next
  changes++
}

export class DamagedData extends Error {}
export class NewerData extends Error {}

export async function load() {
  const record = await (await database).get('local', 'state')
  passkey = record?.keys?.passkey ?? null
  return record
}

const empty = revision => ({ version: dataVersion, revision, entries: [], settings: defaults })

export const isProtected = () => session !== unprotected
// The passkey that opens the stored record, known even while the app is locked.
export const storedPasskey = () => passkey
export const forgetKey = () => use(unprotected)

function requireSupported(version, supported) {
  if (version > supported) throw new NewerData('A newer version of Worktime saved this data. Connect to the internet, close every Worktime tab and open it again.')
}

function accept(stored) {
  requireSupported(stored?.version, dataVersion)
  const state = upgrade(stored)
  if (!readable(state)) throw new DamagedData('The stored data is damaged. Reload the page.')
  return state
}

// Returns null when the time log is locked.
export async function read() {
  const started = changes
  const record = await load()
  if (changes !== started) return read()
  if (!isSealed(record)) {
    if (isProtected()) use(unprotected)
    return record === undefined ? empty(0) : accept(record)
  }
  if (!sameKey(record, session)) {
    if (isProtected()) use(unprotected)
    return null
  }
  const state = accept(await unseal(record, session))
  return changes === started ? state : read()
}

async function loadSealed() {
  const record = await load()
  if (!isSealed(record)) throw Error('App lock changed in another tab. Reload the page and try again.')
  requireSupported(record.sealed, 2)
  return record
}

const damaged = 'The stored data is damaged. Save a recovery copy before erasing and restoring a backup.'

async function decrypt(work, message) {
  try {
    return await work
  } catch (error) {
    if (error instanceof DOMException && message !== damaged) throw Error(message)
    // The record lacks a part or has one of the wrong type.
    if (error instanceof TypeError || error instanceof DOMException || error instanceof SyntaxError) throw new DamagedData(damaged)
    throw error
  }
}

const wrongPassword = 'Could not unlock Worktime. Check your password.'
// Unwrapping a key takes a moment. Another tab may have locked the app meanwhile.
function requireUnchanged(started) {
  if (changes !== started) throw Error('Worktime was locked in another tab. Try again.')
}

async function unlockWith(record, raw, started) {
  const opened = await toSession(record.id, raw)
  raw.fill(0)
  // The key was right, so a failure here means that the data changed.
  const state = accept(await decrypt(unseal(record, opened), damaged))
  requireUnchanged(started)
  use(opened)
  return state
}

export async function unlock(password) {
  const started = changes
  const record = await loadSealed()
  if (record.sealed === 2) {
    return unlockWith(record, await decrypt(openWithPassword(record, password), wrongPassword), started)
  }
  const state = accept(await decrypt(unsealFirstVersion(record, password), wrongPassword))
  // Move to the current format. The password stays the same, even if new ones must be stronger.
  const lock = await newLock(password)
  requireUnchanged(started)
  const saved = await commit(state, lock.session, lock.keys)
  if (!saved) requireUnchanged(started)
  return saved
}

export async function unlockWithPasskey(secret) {
  const started = changes
  const record = await loadSealed()
  if (!record.keys?.passkey) throw Error('This passkey is no longer set up. Use your password.')
  const raw = await decrypt(openWithPasskey(record, secret), 'This passkey could not unlock Worktime. Use your password.')
  return unlockWith(record, raw, started)
}

// Returns the key that a new passkey should unlock. Clear it after use.
export async function checkPassword(password) {
  const record = await loadSealed()
  return { id: record.id, raw: await decrypt(openWithPassword(record, password), wrongPassword) }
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
// Returns null if the app was locked while saving. The change is still stored.
async function commit(state, target = session, keys) {
  const started = changes
  const next = { ...state, version: dataVersion, revision: state.revision + 1 }
  // Encrypt first. A transaction closes while it waits for anything but the database.
  const record = target === unprotected ? next : await seal(next, target)
  const db = await database
  const tx = db.transaction('local', 'readwrite')
  const saved = await tx.store.get('state')
  if ((saved?.revision ?? 0) !== state.revision) {
    throw new Error('Another tab changed your shifts. Reload the page and try again.')
  }
  // The same revision means that the stored keys belong to this session.
  if (target !== unprotected) record.keys = keys ?? saved.keys
  await tx.store.put(record, 'state')
  await tx.done
  passkey = record.keys?.passkey ?? null
  if (changes !== started) return null
  if (target !== session) use(target)
  return next
}

export const write = state => commit(state)
export const unprotect = state => commit(state, unprotected)

// Changing the password also replaces the key, so older copies of the record stay useless.
export async function protect(state, password) {
  checkNewPassword(password)
  const lock = await newLock(password)
  return commit(state, lock.session, lock.keys)
}

export async function addPasskey(state, { id, raw }, details) {
  const record = await loadSealed()
  if (!sameKey(record, { id })) throw Error('Your password changed in another tab. Try again.')
  return commit(state, session, { ...record.keys, passkey: await wrapForPasskey(record, raw, details) })
}

export async function removePasskey(state) {
  const { keys } = await loadSealed()
  return commit(state, session, { password: keys.password })
}

export async function erase() {
  const tx = (await database).transaction('local', 'readwrite')
  const saved = await tx.store.get('state')
  // Continue the count so other tabs notice the change.
  const state = empty((Number.isInteger(saved?.revision) ? saved.revision : 0) + 1)
  await tx.store.put(state, 'state')
  await tx.done
  passkey = null
  use(unprotected)
  return state
}
