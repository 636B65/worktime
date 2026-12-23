import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dateKey, dayStart, defaults, duration, hour, ledger, measure, minute, paused, period,
  punch, summary, timer, validate, weekNumber
} from '../src/time.js'
import { exportCsv, importBackup, importCsv } from '../src/transfer.js'

process.env.TZ = 'Europe/London'
const day = +new Date('2026-03-18T00:00')
const now = dayStart(day, 1)
const lunch = { ...defaults, autoLunch: true }
const shift = (start, end, rest = 0) => ({
  start: day + start * hour, end: day + end * hour, deduction: rest * minute, breaks: [], note: '', id: String(start)
})

test('starts with lunch off, targets weekdays only', () => {
  assert.equal(defaults.autoLunch, false)
  const days = ledger([shift(8, 17)], defaults, now)
  assert.equal(days.get(day).work, 9 * hour)
  for (const [type, count] of [['week', 5], ['month', 22], ['year', 261]]) {
    const total = summary(days, defaults, period(day, type))
    assert.equal(total.goal, 8 * hour * count)
    assert.equal(total.work, 9 * hour)
  }
})

test('ISO weeks straddle the year boundary', () => {
  const d = new Date('2021-01-01T10:00')
  assert.equal(weekNumber(d), 53)
  assert.equal(dateKey(period(d, 'week').from), '2020-12-28')
  assert.equal(weekNumber(period(d, 'week', 1).from), 1)
})

test('lunch applies once after threshold and uses existing breaks first', () => {
  const result = entries => ledger(entries, lunch, now).get(day)
  assert.equal(result([shift(8,13)]).lunch, 0)
  assert.equal(result([shift(8,14)]).lunch, 30 * minute)
  assert.equal(result([shift(8,14,45)]).lunch, 0)
  const split = result([shift(8,11,10), shift(13,17,5)])
  assert.equal(split.lunch, 15 * minute)
  assert.equal(split.work, 6.5 * hour)
  assert.equal(split.parts.reduce((sum,p) => sum + p.work, 0), split.work)
})

test('clock survives reload during breaks and closes a final break on stop', () => {
  let entries = punch([], 'start', day, '1')
  entries = punch(entries, 'pause', day + hour)
  entries = JSON.parse(JSON.stringify(entries))
  assert.ok(paused(entries[0]))
  assert.equal(measure(entries[0], day + 2 * hour).work, hour)
  entries = punch(entries, 'resume', day + 2 * hour)
  entries = punch(entries, 'pause', day + 3 * hour)
  entries = punch(entries, 'stop', day + 4 * hour)
  assert.equal(paused(entries[0]), false)
  assert.deepEqual(measure(entries[0], now), {work: 2 * hour, rest: 2 * hour})
  assert.equal(timer(2 * hour + 63_000), '02:01:03')
  assert.equal(duration(30_000), '< 1 min')
})

test('actual breaks spanning midnight are split at the correct instant', () => {
  const start = +new Date('2025-12-31T22:00')
  const entries = [{start, end:start + 4 * hour, breaks: [{start:start + 1.75 * hour, end:start + 2.5 * hour}]}]
  const days = ledger(entries, defaults, now)
  assert.equal(summary(days,defaults,period(start,'year')).work, 1.75 * hour)
  assert.equal(summary(days,defaults,period(start,'year',1)).work, 1.5 * hour)
})

test('clock changes use elapsed time, not difference of local hours', () => {
  for (const [date,hours] of [['2026-03-29',23],['2026-10-25',25]]) {
    const start = +new Date(date + 'T00:00')
    const days = ledger([{start, end:dayStart(start,1), breaks:[]}], defaults, now)
    assert.equal(days.get(start).work, hours * hour)
  }
})

test('rejects overlaps, inverted and future times, allows adjacent shifts', () => {
  const entries = [shift(9,12)]
  for (const invalid of [shift(10,11), shift(8,13), shift(15,14), shift(12,13,70), shift(23,26)]) {
    assert.ok(validate(invalid, entries, now))
  }
  assert.equal(validate(shift(12,13), entries, now), '')
})

test('JSON restores live data and rejects invalid structures', () => {
  const entries = punch([], 'start', day, '1')
  const state = {version:1, entries, settings:lunch}
  assert.deepEqual(importBackup(JSON.stringify(state), now), {entries, settings:lunch})
  for (const invalid of [{}, {...state,version:2}, {...state, entries:[...entries, shift(9,17)]},
    {...state, settings:{ ...lunch, dailyHours:-3 }}, {...state,entries:[{...shift(8,17),id:'"><script>'}]}]) {
    assert.throws(() => importBackup(JSON.stringify(invalid), now))
  }
})

test('CSV round-trips breaks, notes, special characters, and seconds', () => {
  const a = {...shift(8,11,12),note:'=test; "Coffee ☕"\nline 2'}
  const b = punch(punch(punch(punch([], 'start',day + 12 * hour + 1543,'2'),
    'pause',day + 13 * hour),'resume',day + 13.5 * hour),'stop',day + 16 * hour)
  const csv = exportCsv({entries:[a,...b],settings:lunch},now)
  const restored = importCsv(csv,[],now)
  assert.equal(restored[0].note, a.note)
  assert.equal(restored[0].deduction, a.deduction)
  assert.equal(restored[1].start,b[0].start)
  assert.deepEqual(restored[1].breaks,b[0].breaks)
  assert.throws(() => importCsv(csv, restored, now), /overlaps/)
})

test('CSV accepts simple times and rejects malformed rows', () => {
  const simple = 'Date,Start,End\n2026-03-18,08:00,16:30'
  assert.equal(importCsv(simple,[],now)[0].end,day + 16.5 * hour)
  assert.throws(() => importCsv(simple.replace('03-18','02-31'),[],now))
  assert.throws(() => importCsv(simple.replace('08:00','25:00'),[],now))
})

test('exports English CSV headers and accepts a full positional export from earlier releases', () => {
  const csv = exportCsv({ entries: [shift(8, 17, 15)], settings: defaults }, now)
  const [header, data] = csv.trim().split('\r\n')
  assert.equal(header, 'Date,Start,EndDate,End,Break_min,Lunch_min,Work_min,Note,BreakIntervals')
  const previous = 'Day;Start;LastDay;Stop;Rest_min;Lunch_min;Hours_min;Notes;Intervals'
  const [entry] = importCsv(previous + '\n' + data.replaceAll(',', ';'), [], now)
  assert.equal(entry.start, day + 8 * hour)
  assert.equal(entry.deduction, 15 * minute)
})
