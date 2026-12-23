import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { canWrite, textWidth, wrapText, writePdf, createPage } from '../src/pdf.js'
import { reportRows, timeReport } from '../src/report.js'
import { builtFiles, serviceWorker } from '../scripts/worker.js'
import { dayStart, defaults, hour, minute, period } from '../src/time.js'

const day = +new Date(2026, 2, 18)
const now = +new Date(2026, 3, 2)
const range = period(day, 'month')
const shift = (start, end, extra) => ({ id: String(start), start: day + start * hour, end: day + end * hour, breaks: [], note: '', ...extra })
const entries = [
  shift(8, 12, { project: 'Acme', note: 'Private ) Tj ET' }),
  shift(22, 26, { deduction: 30 * minute }),
  shift(30, 31, { end: null, project: 'Running' }),
]
const args = { entries, settings: defaults, range, label: 'March 2026', name: 'Åsa', project: null, notes: false, now }
const hex = text => Buffer.from(text, 'latin1').toString('hex')

test('reports split days, skip active shifts and filter by project', () => {
  const { rows } = reportRows(entries, defaults, range, null)
  assert.deepEqual(rows.map(r => [r.date, r.start, r.end, r.work, r.rest]),
    [[day, '08:00', '12:00', 240, 0], [day, '22:00', '24:00', 105, 15], [dayStart(day, 1), '00:00', '02:00', 105, 15]])
  assert.deepEqual(reportRows(entries, defaults, range, 'Acme').rows.map(r => r.work), [240])
  assert.equal(reportRows(entries, defaults, range, '').rows.length, 2)
  assert.equal(reportRows(entries, defaults, period(day, 'month', 1), null).rows.length, 0)
})

test('notes only appear when asked for and text cannot become commands', () => {
  const without = timeReport(args).pdf
  assert.ok(without.includes(hex('Acme')) && without.includes(hex('Åsa')))
  assert.ok(!without.includes(hex('Private')) && !without.includes('Running') && !without.includes(hex('Running')))
  const { pdf, complete } = timeReport({ ...args, notes: true })
  assert.ok(pdf.includes(hex('Private ) Tj ET')) && !pdf.includes('Private'))
  assert.equal(complete, true)
  assert.ok(!/[^\n\x20-\x7e]/.test(pdf))
})

test('targets are left out for one project and for unfinished periods', () => {
  const target = hex('Target')
  assert.ok(timeReport(args).pdf.includes(target))
  assert.ok(!timeReport({ ...args, project: 'Acme' }).pdf.includes(target))
  assert.ok(!timeReport({ ...args, now: dayStart(day, 3) }).pdf.includes(target))
})

test('the PDF index points at every object, also over several pages', () => {
  const long = Array.from({ length: 28 }, (_, i) => shift(-24 * 17 + 24 * i + 8, -24 * 17 + 24 * i + 16, { note: 'Word '.repeat(60) }))
  const { pdf } = timeReport({ ...args, entries: long, notes: true })
  const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map(m => Number(m[1]))
  assert.ok(pdf.match(/\/Type \/Page /g).length > 2)
  offsets.forEach((offset, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj\n`, offset)))
  assert.ok(pdf.startsWith('xref\n', Number(pdf.match(/startxref\n(\d+)/)[1])))
  for (const [, length, content] of pdf.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g)) assert.equal(content.length, Number(length))
  assert.ok(writePdf('Å ☕', [createPage()]).includes('/Title <feff00c500202615>'))
})

test('text is measured, wrapped and checked against the fonts', () => {
  assert.equal(textWidth('Aa1 ', 10), 6.67 + 5.56 + 5.56 + 2.78)
  assert.ok(wrapText('x'.repeat(200) + ' some words', 10, 100).every(line => textWidth(line, 10) <= 100))
  assert.deepEqual(wrapText('  ', 10, 100), [])
  assert.ok(canWrite('Åäö é € – “ok” ?'))
  assert.equal(canWrite('王'), false)
})

test('the offline copy lists every built file with its checksum', () => {
  const dir = mkdtempSync(join(tmpdir(), 'worktime-'))
  try {
    mkdirSync(join(dir, 'assets'))
    for (const name of ['index.html', 'theme.js', 'licenses.txt', 'sw.js', 'assets/app.js']) writeFileSync(join(dir, name), name)
    assert.deepEqual(Object.keys(builtFiles(dir)), ['assets/app.js', '', 'theme.js'])
    const first = serviceWorker(dir)
    assert.ok(!/__[A-Z]+__/.test(first) && first.includes(builtFiles(dir)['theme.js']))
    writeFileSync(join(dir, 'theme.js'), 'changed')
    assert.notEqual(first.match(/prefix \+ (.*)/)[1], serviceWorker(dir).match(/prefix \+ (.*)/)[1])
  } finally {
    rmSync(dir, { recursive: true })
  }
})
