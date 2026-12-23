import { deriveKey } from './backup.js'

const encoder = new TextEncoder()
const random = length => crypto.getRandomValues(new Uint8Array(length))
// Tie each ciphertext to its purpose so stored fields can't be mixed.
const cipher = (iv, context) => ({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) })
const dataContext = revision => 'worktime-local:v2:' + revision
const keyContext = (id, method) => `worktime-key:v1:${method}:${id.join('.')}`

// A random key encrypts the time log. The password and an optional passkey each unlock a copy of it.
// Records sealed by Worktime 0.6.0 and earlier used the password key directly.
export const isSealed = record => typeof record?.sealed === 'number'

const passwordKey = (password, salt) => deriveKey(password.normalize('NFC'), salt)

async function passkeyKey(secret, id) {
  const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: id, info: encoder.encode('worktime-passkey:v1') }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

async function wrap(raw, key, id, method) {
  const iv = random(12)
  return { iv, data: await crypto.subtle.encrypt(cipher(iv, keyContext(id, method)), key, raw) }
}

async function unwrap({ iv, data }, key, id, method) {
  return new Uint8Array(await crypto.subtle.decrypt(cipher(iv, keyContext(id, method)), key, data))
}

// The key in memory cannot be read back. Only the raw bytes can be wrapped, so keep them briefly.
export async function toSession(id, raw) {
  return { id, key: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) }
}

export async function newLock(password) {
  const id = random(16)
  const raw = random(32)
  const salt = random(16)
  const wrapped = await wrap(raw, await passwordKey(password, salt), id, 'password')
  const session = await toSession(id, raw)
  raw.fill(0)
  return { session, keys: { password: { salt, ...wrapped } } }
}

export async function openWithPassword({ id, keys }, password) {
  return unwrap(keys.password, await passwordKey(password, keys.password.salt), id, 'password')
}

export async function openWithPasskey({ id, keys }, secret) {
  return unwrap(keys.passkey, await passkeyKey(secret, id), id, 'passkey')
}

export async function wrapForPasskey({ id }, raw, { secret, credential, salt }) {
  return { credential, salt, ...await wrap(raw, await passkeyKey(secret, id), id, 'passkey') }
}

export const sameKey = (record, { id }) =>
  Boolean(id && record.id) && id.length === record.id.length && id.every((byte, i) => byte === record.id[i])

// Only the revision, the wrapped keys and their parameters stay readable.
export async function seal({ revision, ...content }, { id, key }) {
  const iv = random(12)
  const data = await crypto.subtle.encrypt(cipher(iv, dataContext(revision)), key, encoder.encode(JSON.stringify(content)))
  return { sealed: 2, revision, id, iv, data }
}

const parse = (plain, revision) => ({ ...JSON.parse(new TextDecoder().decode(plain)), revision })

export async function unseal({ revision, iv, data }, { key }) {
  return parse(await crypto.subtle.decrypt(cipher(iv, dataContext(revision)), key, data), revision)
}

export async function unsealFirstVersion({ revision, salt, iv, data }, password) {
  const key = await passwordKey(password, salt)
  return parse(await crypto.subtle.decrypt(cipher(iv, 'worktime-local:v1:' + revision), key, data), revision)
}
