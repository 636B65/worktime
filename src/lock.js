import { deriveKey } from './backup.js'

const encoder = new TextEncoder()
// Tie the ciphertext to its purpose and revision so stored fields can't be mixed.
const additionalData = revision => encoder.encode('worktime-local:v1:' + revision)

export const minPassword = 12

export async function newKey(password) {
  if (password.length < minPassword) throw Error('Use at least 12 characters.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { salt, key: await deriveKey(password.normalize('NFC'), salt) }
}

export async function existingKey(record, password) {
  return { salt: record.salt, key: await deriveKey(password.normalize('NFC'), record.salt) }
}

export const isSealed = record => record?.sealed === 1

export const sameKey = (record, { salt }) =>
  Boolean(salt) && salt.length === record.salt.length && salt.every((byte, i) => byte === record.salt[i])

// Only the revision stays readable. It detects changes from other tabs.
export async function seal({ revision, ...content }, { key, salt }) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(revision) }, key, encoder.encode(JSON.stringify(content)))
  return { sealed: 1, revision, salt, iv, data }
}

export async function unseal({ revision, iv, data }, { key }) {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(revision) }, key, data)
  return { ...JSON.parse(new TextDecoder().decode(plain)), revision }
}
