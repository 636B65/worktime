import test from 'node:test'
import assert from 'node:assert/strict'
import { existingKey, isSealed, newKey, sameKey, seal, unseal } from '../src/lock.js'
import { defaults } from '../src/time.js'

const password = 'lösenord för test'
const state = { version: 1, revision: 7, settings: defaults, entries: [{ id: 'a', note: 'Secret client ☕' }] }

test('app lock restores the same state with the right password in either encoding', async () => {
  const record = await seal(state, await newKey(password.normalize('NFD')))
  assert.ok(isSealed(record))
  assert.deepEqual(await unseal(record, await existingKey(record, password.normalize('NFC'))), state)
  await assert.rejects(unseal(record, await existingKey(record, 'wrong password')))
})

test('the stored record exposes only the revision and uses a fresh IV for each save', async () => {
  const key = await newKey(password)
  const [first, second] = await Promise.all([seal(state, key), seal(state, key)])
  assert.deepEqual(Object.keys(first).sort(), ['data', 'iv', 'revision', 'salt', 'sealed'])
  assert.ok(!Buffer.from(first.data).includes('Secret'))
  assert.notDeepEqual(first.iv, second.iv)
  assert.equal(key.key.extractable, false)
})

test('app lock rejects altered records and tells keys apart', async () => {
  const key = await newKey(password)
  const record = await seal(state, key)
  await assert.rejects(unseal({ ...record, revision: 8 }, key))
  const data = new Uint8Array(record.data.slice(0))
  data[0] ^= 1
  await assert.rejects(unseal({ ...record, data }, key))
  assert.ok(sameKey(record, key))
  assert.equal(sameKey(record, await newKey(password)), false)
  assert.equal(sameKey(record, {}), false)
})

test('app lock requires 12 characters and leaves plain records alone', async () => {
  await assert.rejects(newKey('too short'), /12 characters/)
  assert.equal(isSealed(state), false)
  assert.equal(isSealed(undefined), false)
})
