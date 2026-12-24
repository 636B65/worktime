import test from 'node:test'
import assert from 'node:assert/strict'
import { deriveKey } from '../src/backup.js'
import {
  isSealed, newLock, openWithPasskey, openWithPassword, sameKey, seal, toSession, unseal, unsealFirstVersion, wrapForPasskey
} from '../src/lock.js'
import { defaults } from '../src/time.js'

const password = 'Café test example'
const state = { version: 2, revision: 7, settings: defaults, entries: [{ id: 'a', note: 'Secret client ☕' }] }
const random = length => crypto.getRandomValues(new Uint8Array(length))
const passkey = () => ({ secret: random(32), credential: random(20), salt: random(32) })

async function sealed(text = password) {
  const { session, keys } = await newLock(text)
  return { session, record: { ...await seal(state, session), keys } }
}

test('app lock restores the same state with the right password in either encoding', async () => {
  const { record } = await sealed(password.normalize('NFD'))
  assert.ok(isSealed(record))
  const raw = await openWithPassword(record, password.normalize('NFC'))
  assert.deepEqual(await unseal(record, await toSession(record.id, raw)), state)
  await assert.rejects(openWithPassword(record, 'wrong password'))
})

test('the stored record exposes only the revision and uses a fresh IV for each save', async () => {
  const { session, record } = await sealed()
  assert.deepEqual(Object.keys(record).sort(), ['data', 'id', 'iv', 'keys', 'revision', 'sealed'])
  assert.ok(!Buffer.from(record.data).includes('Secret'))
  assert.notDeepEqual(record.iv, (await seal(state, session)).iv)
  assert.equal(session.key.extractable, false)
  await assert.rejects(crypto.subtle.exportKey('raw', session.key))
})

test('app lock rejects altered records and tells keys apart', async () => {
  const [{ session, record }, other] = await Promise.all([sealed(), sealed()])
  await assert.rejects(unseal({ ...record, revision: 8 }, session))
  const data = new Uint8Array(record.data.slice(0))
  data[0] ^= 1
  await assert.rejects(unseal({ ...record, data }, session))
  assert.ok(sameKey(record, session))
  assert.equal(sameKey(record, other.session), false)
  assert.equal(sameKey(record, {}), false)
  assert.equal(sameKey({ sealed: 1 }, session), false)
  // A wrapped key only works in the record it was made for.
  await assert.rejects(openWithPassword({ ...record, keys: other.record.keys }, 'wrong password'))
  await assert.rejects(openWithPassword({ ...record, id: other.record.id }, password))
})

test('a passkey unlocks the same key as the password and nothing else', async () => {
  const { record } = await sealed()
  const raw = await openWithPassword(record, password)
  const details = passkey()
  const stored = await wrapForPasskey(record, raw, details)
  assert.deepEqual(Object.keys(stored).sort(), ['credential', 'data', 'iv', 'salt'])
  assert.ok(!Buffer.from(stored.data).equals(Buffer.from(raw)))
  const both = { ...record, keys: { ...record.keys, passkey: stored } }
  assert.deepEqual(await openWithPasskey(both, details.secret), raw)
  assert.deepEqual(await openWithPassword(both, password), raw)
  await assert.rejects(openWithPasskey(both, random(32)))
  // The two copies cannot be swapped.
  await assert.rejects(openWithPassword({ ...both, keys: { password: { ...record.keys.password, iv: stored.iv, data: stored.data } } }, password))
})

test('records from 0.6.0 and earlier still open with their password', async () => {
  const { revision, ...content } = state
  const [salt, iv] = [random(16), random(12)]
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('worktime-local:v1:' + revision) },
    await deriveKey('aaaaaaaaaaaa', salt), new TextEncoder().encode(JSON.stringify(content)))
  const record = { sealed: 1, revision, salt, iv, data }
  assert.ok(isSealed(record))
  assert.deepEqual(await unsealFirstVersion(record, 'aaaaaaaaaaaa'), state)
  await assert.rejects(unsealFirstVersion(record, 'aaaaaaaaaaab'))
})

test('plain records are not mistaken for locked ones', () => {
  assert.equal(isSealed(state), false)
  assert.equal(isSealed(undefined), false)
})
