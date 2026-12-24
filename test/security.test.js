import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decryptBackup, encryptBackup, isEncrypted } from '../src/backup.js'
import { checkLogSize, checkSize, exportCsv, importBackup, importCsv, maxEntries, maxFileBytes, maxNote, upgrade, validateBackup, readable } from '../src/transfer.js'
import { defaults, minute, punch } from '../src/time.js'
import { checkNewPassword, suggestPassword } from '../src/password.js'
import { licenseHtml, licenseText, packages } from '../scripts/licenses.js'

const now = Date.UTC(2026, 9, 15)
const shift = { id: 'one', note: 'Personal notes ☕', start: now - 60 * minute, end: now, breaks: [] }
const data = { version: 2, settings: defaults, entries: [shift] }
const password = 'example for automated testing'

test('encrypted backups restore the same data and use fresh parameters each time', async () => {
  const text = JSON.stringify(data)
  const first = JSON.parse(await encryptBackup(text, password))
  const second = JSON.parse(await encryptBackup(text, password))
  assert.ok(isEncrypted(first))
  assert.notEqual(first.iv, second.iv)
  assert.notEqual(first.salt, second.salt)
  assert.equal(first.entries, undefined)
  const plain = await decryptBackup(first, password)
  assert.deepEqual(importBackup(plain, now), importBackup(text, now))
})

test('the backup reader rejects unreadable files and incorrect passwords', async () => {
  await assert.rejects(encryptBackup('{}', 'short'), /12 characters/)
  const backup = JSON.parse(await encryptBackup(JSON.stringify(data), password))
  await assert.rejects(decryptBackup(backup, 'wrong password'), /Could not unlock/)
  await assert.rejects(decryptBackup({...backup, version: 2}, password), /Unsupported/)
  await assert.rejects(decryptBackup({...backup, ciphertext: ''}, password), /Could not unlock/)
})

test('passwords unlock backups regardless of how the device encodes accents', async () => {
  const text = JSON.stringify(data)
  const [composed, decomposed] = ['NFC', 'NFD'].map(form => 'A café near the park'.normalize(form))
  assert.notEqual(composed, decomposed)
  for (const [saved, typed] of [[composed, decomposed], [decomposed, composed]]) {
    assert.equal(await decryptBackup(JSON.parse(await encryptBackup(text, saved)), typed), text)
  }
  // Created by 0.2.0, which did not normalize passwords.
  const salt = new Uint8Array(16)
  const iv = new Uint8Array(12)
  const encode = value => new TextEncoder().encode(value)
  const raw = await crypto.subtle.importKey('raw', encode(decomposed), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600_000,salt}, raw,
    {name:'AES-GCM',length:256}, false, ['encrypt'])
  const encrypted = await crypto.subtle.encrypt(
    {name:'AES-GCM',iv,additionalData:encode('worktime-encrypted:v1')}, key, encode(text))
  const base64 = value => Buffer.from(value).toString('base64')
  const old = {format:'worktime-encrypted',version:1,kdf:'PBKDF2-SHA256',iterations:600_000,
    cipher:'AES-256-GCM',salt:base64(salt),iv:base64(iv),ciphertext:base64(encrypted)}
  for (const typed of [composed, decomposed]) assert.equal(await decryptBackup(old, typed), text)
})

test('CSV exports neutralize formulas in every possible cell and restore the exact note', () => {
  const cases = {
    '=1+1': "'=1+1",
    '=1+1\nline 2': "'=1+1\nline 2",
    'line 1\n@SUM(1)': "line 1\n'@SUM(1)",
    'office;=1+1': "office;'=1+1",
    'office;"=1+1"': "office;'\"=1+1\"",
    'a\t -1': "a\t' -1",
    "'=already quoted": "''=already quoted",
    '\t\t=1': "'\t'\t'=1",
    '＝1+1': "'＝1+1",
    "Client's office, 9-5 & a=b": "Client's office, 9-5 & a=b",
  }
  for (const [note, safe] of Object.entries(cases)) {
    const csv = exportCsv({ entries: [{ ...shift, note }], settings: defaults }, now)
    assert.ok(csv.includes(safe.replaceAll('"', '""')), JSON.stringify(note))
    assert.equal(importCsv(csv, [], now)[0].note, note)
  }
})

test('stored records open unless they are damaged', () => {
  const state = { version: 2, revision: 3, settings: defaults, entries: [shift] }
  // Imports reject these, but they can exist after a clock change and must still open.
  const instant = { ...shift, end: shift.start }
  const future = { ...shift, start: now + 864e5, end: null }
  assert.equal(readable(state), true)
  assert.equal(readable({ ...state, entries: [instant, future] }), true)
  for (const bad of [null, 'x', {}, { ...state, entries: null }, { ...state, entries: [null] }, { ...state, settings: null },
    { ...state, revision: '3' }, { ...state, entries: [{ ...shift, start: 'x' }] }, { ...state, entries: [{ ...shift, end: 8e15 }] },
    { ...state, entries: [{ ...shift, breaks: [null] }] }, { ...state, entries: [{ ...shift, note: undefined }] }]) {
    assert.equal(readable(bad), false, JSON.stringify(bad))
  }
})

test('data from 0.6.0 and earlier is upgraded and still checked', () => {
  const settings = { dailyHours: 7.5, autoLunch: true, lunchMinutes: 45, lunchAfter: 5 }
  const old = { version: 1, settings, entries: [shift] }
  const restored = validateBackup(structuredClone(old), now)
  assert.deepEqual(restored.settings.schedule, [{ from: '', week: [450, 450, 450, 450, 450, 0, 0] }])
  assert.equal(restored.settings.lunchMinutes, 45)
  assert.deepEqual(restored.entries, [shift])
  assert.ok(readable(upgrade({ ...old, revision: 9 })))
  for (const bad of [{ ...settings, dailyHours: 'x' }, { ...settings, dailyHours: 25 }, { ...settings, extra: 1 }, { dailyHours: 8 }, null]) {
    assert.throws(() => validateBackup({ ...old, settings: bad }, now), /not a valid/, JSON.stringify(bad))
  }
  assert.throws(() => validateBackup({ ...data, version: 3 }, now), /newer version/)
})

test('schedules, balances and projects are checked in restored files', () => {
  const week = defaults.schedule[0].week
  const later = from => [{ from: '', week }, { from, week }]
  const restore = changes => validateBackup({ ...data, settings: { ...defaults, ...changes } }, now)
  restore({ schedule: later('2026-02-28'), balanceFrom: '2026-01-01', balanceMinutes: -90 })
  for (const bad of [{ schedule: [] }, { schedule: later('2026-02-30') }, { schedule: later('') }, { schedule: later(['2026-01-01']) },
    { schedule: [{ from: '2026-01-01', week }] }, { schedule: [{ from: '', week: week.slice(1) }] }, { schedule: [{ from: '', week: [...week.slice(1), 1441] }] },
    { schedule: [{ from: '', week, extra: 1 }] }, { balanceFrom: '<img src=x>' }, { balanceMinutes: 0.5 }, { balanceMinutes: 1e9 }]) {
    assert.throws(() => restore(bad), /not a valid/, JSON.stringify(bad))
  }
  const named = project => validateBackup({ ...data, entries: [{ ...shift, project }] }, now)
  assert.equal(named('Client <Café>').entries[0].project, 'Client <Café>')
  for (const bad of ['', ' a', 'a  b', 'a\nb', 'a\u0000b', 'x'.repeat(61), 7, null]) assert.throws(() => named(bad), /Project names/, JSON.stringify(bad))
})

test('new passwords reject easy guesses and accept phrases and suggestions', () => {
  for (const weak of ['short', 'aaaaaaaaaaaa', '123456789012', '199001011234', 'worktimeworktime', 'Password1234', 'sunshine12345', 'caféhouse12345', 'abcabcabcabc', 'qwerty987654']) {
    assert.throws(() => checkNewPassword(weak), /12 characters|easy to guess/, weak)
  }
  for (const good of ['correct horse battery', 'blueberry bike Thursday', 'x7#kQ!2mZp9&']) checkNewPassword(good)
  const suggestions = Array.from({ length: 200 }, suggestPassword)
  assert.equal(new Set(suggestions).size, 200)
  for (const text of suggestions) {
    assert.match(text, /^([a-hjkmnp-z2-9]{4}-){4}[a-hjkmnp-z2-9]{4}$/)
    checkNewPassword(text)
  }
})

test('notes with random control characters survive a CSV round trip', () => {
  let seed = 1337
  const random = max => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % max
  const chars = ['=', '+', '-', '@', '\t', '\r', '\n', ';', ',', '"', "'", ' ', 'é', '\uFEFF', '＝', '\u2028', '\0']
  for (let i = 0; i < 2000; i++) {
    const note = Array.from({ length: 1 + random(8) }, () => chars[random(chars.length)]).join('')
    const csv = exportCsv({ entries: [{ ...shift, note }], settings: defaults }, now)
    assert.equal(importCsv(csv, [], now)[0].note, note, JSON.stringify(note))
  }
})

test('a shift that starts and stops at once can still be restored from a backup', () => {
  const entries = punch(punch([], 'start', now - 1000, 'a'), 'stop', now - 1000)
  assert.equal(validateBackup({ ...data, entries }, now).entries.length, 1)
})

test('check file size and record limits before replacing a time log', () => {
  assert.throws(() => checkSize(0))
  checkSize(maxFileBytes)
  assert.throws(() => checkLogSize([{note: 'x'.repeat(8 * 1024 * 1024)}]), /8 MiB/)
  assert.throws(() => checkSize(maxFileBytes + 1), /12 MiB/)
  assert.throws(() => validateBackup({...data, entries: Array(maxEntries + 1)}, now), /20,000/)
  for (const e of [null, {...shift, extra:true}, {...shift, note:'a'.repeat(maxNote + 1)},
    {...shift, breaks:Array(257).fill({start:now,end:now})}, {...shift,breaks:[null]},
    {...shift, deduction: -1}]) {
    assert.throws(() => validateBackup({...data, entries:[e]},now), /Invalid|break must/)
  }
  assert.throws(() => validateBackup({...data, settings:{...defaults, lunchMinutes: 0.1}},now))
})

test('reject ambiguous CSV columns, malformed time formats and partial rows', () => {
  for (const file of [
    'Date,Start,End,End\n2026-03-11,08:00,10:00,11:00',
    'Date,Start,End,Extra\n2026-03-11,08:00,10:00,text',
    'Date,Start,End\n2026-03-11,08:00,10:00\n2026-03-12,08:00',
    'Date,Start,End\n2026-03-11,08:00Z,10:00',
    'Date,Start,End,Break_min\n2026-03-11,08:00,10:00,unknown',
  ]) assert.throws(() => importCsv(file, [], now))
})

test('both notice formats cover all locked packages and the original browser notices', () => {
  const notices = licenseText()
  const page = licenseHtml()
  assert.match(notices, /Worktime contributors/)
  assert.match(notices, /Cole Bemis/)
  for (const item of packages) {
    assert.ok(notices.includes(item.name + ' ' + item.version + ' | ' + item.license))
    assert.ok(page.includes(item.name))
    if (!item.dev) {
      const license = readFileSync('node_modules/' + item.name + '/LICENSE', 'utf8')
      assert.ok(notices.includes(license.trim()))
    }
  }
})
