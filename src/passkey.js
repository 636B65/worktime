// A passkey with the PRF extension returns the same secret for the same salt, after the device has
// checked a face, a fingerprint or its passcode. Worktime has no server, so only that secret matters.
const random = length => crypto.getRandomValues(new Uint8Array(length))
const timeout = 120_000

export const passkeysAvailable = () => 'PublicKeyCredential' in window && window.isSecureContext

const unsupported = () => Error('This device or password manager cannot use a passkey for encryption. Keep using your password.')

async function ask(request) {
  try {
    return await request
  } catch (error) {
    console.error(error)
    throw Error(['NotAllowedError', 'AbortError'].includes(error.name)
      ? 'The passkey was not used. Try again or use your password.' : 'The browser could not use a passkey. Use your password.')
  }
}

const secretFrom = credential => {
  const first = credential.getClientExtensionResults().prf?.results?.first
  return first && new Uint8Array(first)
}

export async function createPasskey() {
  const capabilities = await PublicKeyCredential.getClientCapabilities?.()
  if (capabilities?.['extension:prf'] === false) throw unsupported()
  const salt = random(32)
  const created = await ask(navigator.credentials.create({ publicKey: {
    challenge: random(32),
    rp: { name: 'Worktime' },
    user: { id: random(16), name: 'Worktime app lock', displayName: 'Worktime app lock' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    hints: ['client-device'],
    extensions: { prf: { eval: { first: salt } } },
    timeout,
  } }))
  const credential = new Uint8Array(created.rawId)
  if (!created.getClientExtensionResults().prf?.enabled) {
    forgetPasskey(credential)
    throw unsupported()
  }
  // Some devices only return the secret when the passkey is used.
  return { credential, salt, secret: secretFrom(created) }
}

export async function usePasskey({ credential, salt }) {
  const used = await ask(navigator.credentials.get({ publicKey: {
    challenge: random(32),
    allowCredentials: [{ type: 'public-key', id: credential }],
    userVerification: 'required',
    extensions: { prf: { eval: { first: salt } } },
    timeout,
  } }))
  const secret = secretFrom(used)
  if (!secret) throw unsupported()
  return secret
}

// Ask the password manager to hide a passkey that no longer opens anything. Few browsers support it.
export function forgetPasskey(credential) {
  const credentialId = btoa(String.fromCharCode(...credential)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  PublicKeyCredential.signalUnknownCredential?.({ rpId: location.hostname, credentialId }).catch(() => {})
}
