const minPassword = 12
const common = ['password', 'passcode', 'changeme', 'worktime', 'qwerty', 'asdfgh', 'admin', 'letmein', 'welcome', 'sunshine', 'iloveyou']

// Remove runs such as 1234, dcba and aaaa. They add length but are easy to guess.
function withoutRuns(text) {
  const codes = Array.from(text, char => char.codePointAt(0))
  const kept = []
  for (let i = 0; i < codes.length;) {
    const step = codes[i + 1] - codes[i]
    let end = i + 1
    if (Math.abs(step) <= 1) while (codes[end] - codes[end - 1] === step) end++
    if (end - i < 3) end = i + 1
    if (end === i + 1) kept.push(codes[i])
    i = end
  }
  return kept
}

// Stops the first guesses of an attacker with a copy of the encrypted data. It cannot measure strength.
export function checkNewPassword(password) {
  if (password.length < minPassword) throw Error('Use at least 12 characters.')
  let rest = password.normalize('NFC').toLowerCase()
  for (const word of common) rest = rest.replaceAll(word, '')
  // Catch a short word with a numeric suffix in any script, including accented text.
  const numberedWord = /^\p{L}{1,10}\p{N}+[\p{P}\p{S}]*$/u.test(rest)
  if (numberedWord || /^[\d\s+-]*$/.test(password) || new Set(withoutRuns(rest)).size < 6) {
    throw Error('This password is easy to guess. Use several unrelated words or choose Suggest a password.')
  }
}

// 20 characters from 31 give about 99 bits. Characters that look alike are left out.
export function suggestPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  const limit = 256 - 256 % alphabet.length
  let result = ''
  while (result.length < 20) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      // Skip the uneven tail so every character is equally likely.
      if (byte < limit && result.length < 20) result += alphabet[byte % alphabet.length]
    }
  }
  return result.match(/.{4}/g).join('-')
}
