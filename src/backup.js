import { checkNewPassword } from './password.js'

// The envelope version fixes all parameters. Imported files cannot choose the work factor.
const format = 'worktime-encrypted'
const iterations = 600_000
const encoder = new TextEncoder()
const additionalData = encoder.encode('worktime-encrypted:v1')

function base64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

// IndexedDB keeps binary fields that JSON.stringify would otherwise discard.
export function recoveryCopy(record) {
  return JSON.stringify(record, (_, value) => {
    if (value instanceof ArrayBuffer) return { type: 'ArrayBuffer', base64: base64(new Uint8Array(value)) }
    if (value instanceof Uint8Array) return { type: 'Uint8Array', base64: base64(value) }
    return value
  })
}

function bytes(value, length) {
  if (typeof value !== 'string') throw Error('Invalid encrypted backup.')
  let binary
  try { binary = atob(value) } catch { throw Error('Invalid encrypted backup.') }
  if (length && binary.length !== length) throw Error('Invalid encrypted backup.')
  const result = new Uint8Array(binary.length)
  for (let i = 0; i < result.length; i++) result[i] = binary.charCodeAt(i)
  return result
}

export async function deriveKey(password, salt) {
  if (!globalThis.crypto?.subtle) throw Error('Open Worktime over HTTPS to use encryption.')
  if (!password || password.length > 1024) throw Error('Enter your password.')
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations, salt }, key,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  )
}

// Devices can encode accented letters differently. Use one form for new backups.
export async function encryptBackup(plaintext, password) {
  checkNewPassword(password)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password.normalize('NFC'), salt)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, encoder.encode(plaintext))
  return JSON.stringify({
    format, version: 1, kdf: 'PBKDF2-SHA256', iterations, cipher: 'AES-256-GCM',
    salt: base64(salt), iv: base64(iv), ciphertext: base64(new Uint8Array(encrypted))
  })
}

export function isEncrypted(data) {
  return data?.format === format
}

export async function decryptBackup(data, password) {
  if (!isEncrypted(data) || data.version !== 1 || data.iterations !== iterations ||
      data.kdf !== 'PBKDF2-SHA256' || data.cipher !== 'AES-256-GCM') {
    throw Error('Unsupported encrypted backup format.')
  }
  const salt = bytes(data.salt, 16)
  const iv = bytes(data.iv, 12)
  const ciphertext = bytes(data.ciphertext)
  // Worktime 0.2.0 used the password exactly as typed, so try the other forms as well.
  for (const form of new Set([password.normalize('NFC'), password, password.normalize('NFD')])) {
    const key = await deriveKey(form, salt)
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, key, ciphertext)
      return new TextDecoder('utf-8', { fatal: true }).decode(plain)
    } catch { /* Try the next form. */ }
  }
  throw Error('Could not unlock this backup. Check your password and the file.')
}
