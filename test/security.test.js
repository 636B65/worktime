import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decryptBackup, encryptBackup, isEncrypted } from '../src/backup.js'
import { checkLogSize, checkSize, importBackup, importCsv, maxEntries, maxFileBytes, maxNote, validateBackup } from '../src/transfer.js'
import { defaults, minute } from '../src/time.js'
import { licenseHtml, licenseText, packages } from '../scripts/licenses.js'

const now = Date.UTC(2026, 9, 15)
const shift = { id: 'one', note: 'Personal notes ☕', start: now - 60 * minute, end: now, breaks: [] }
const data = { version: 1, settings: defaults, entries: [shift] }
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
