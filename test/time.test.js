import test from 'node:test'
import assert from 'node:assert/strict'
import {
  balance, balanceStart, changeWeek, dateKey, dayStart, defaults, duration, fromKey, hour, ledger, measure, minute, paused, period,
  projectName, projectNames, projectTotals, punch, signed, summary, target, timer, totalBalance, validate, weekNumber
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
  const state = {version:2, entries, settings:lunch}
  assert.deepEqual(importBackup(JSON.stringify(state), now), {entries, settings:lunch})
  for (const invalid of [{}, {...state,version:3}, {...state, entries:[...entries, shift(9,17)]},
    {...state, settings:{ ...lunch, lunchMinutes:-3 }}, {...state,entries:[{...shift(8,17),id:'"><script>'}]}]) {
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
  assert.equal(header, 'Date,Start,EndDate,End,Break_min,Lunch_min,Work_min,Note,BreakIntervals,Project')
  const previous = 'Day;Start;LastDay;Stop;Rest_min;Lunch_min;Hours_min;Notes;Intervals'
  const [entry] = importCsv(previous + '\n' + data.replace(/,$/, '').replaceAll(',', ';'), [], now)
  assert.equal(entry.start, day + 8 * hour)
  assert.equal(entry.deduction, 15 * minute)
})

test('new hours apply from their date and leave earlier days alone', () => {
  const short = [480, 480, 480, 480, 240, 0, 60]
  const schedule = changeWeek(defaults.schedule, short, '2026-03-20')
  const settings = { ...defaults, schedule }
  assert.equal(target(fromKey('2026-03-19'), settings), 8 * hour)
  assert.equal(target(fromKey('2026-03-13'), settings), 8 * hour)
  assert.equal(target(fromKey('2026-03-20'), settings), 4 * hour)
  assert.equal(target(fromKey('2026-03-22'), settings), hour)
  // Changing back the same day, or replacing everything, leaves one item.
  assert.deepEqual(changeWeek(schedule, defaults.schedule[0].week, '2026-03-20'), defaults.schedule)
  assert.deepEqual(changeWeek(schedule, short, ''), [{ from: '', week: short }])
})

test('the flex balance counts finished days from the first shift', () => {
  // Wednesday 9 hours, nothing on Thursday, 2 hours on Saturday and work in progress on Monday.
  const at = (offset, from, to) => ({ ...shift(from, to), start: dayStart(day, offset) + from * hour, end: dayStart(day, offset) + to * hour })
  const entries = [at(0, 8, 17), at(3, 10, 12), at(5, 8, 10)]
  const monday = dayStart(day, 5) + 11 * hour
  const days = ledger(entries, defaults, monday)
  const start = balanceStart(entries, defaults)
  assert.equal(start, day)
  assert.equal(totalBalance(days, defaults, start, Infinity, monday), (1 - 8 - 8 + 2) * hour)
  assert.equal(balance(days, defaults, start, period(dayStart(day, -7), 'week'), monday), null)
  assert.equal(balance(days, defaults, start, { from: dayStart(day, 5), to: dayStart(day, 6) }, monday), null)
  const chosen = { ...defaults, balanceFrom: '2026-03-21', balanceMinutes: -90 }
  assert.equal(totalBalance(days, chosen, balanceStart(entries, chosen), Infinity, monday), 0.5 * hour)
  assert.equal(totalBalance(new Map(), defaults, balanceStart([], defaults), Infinity, monday), 0)
  assert.deepEqual([90, -45, 0, -0.5, 6000].map(n => signed(n * minute)), ['+1:30', '−0:45', '0:00', '0:00', '+100:00'])
})

test('projects follow the latest shift, keep one spelling and add up', () => {
  const first = { ...shift(8, 10), project: 'Acme' }
  const second = { ...shift(10, 11), project: 'Café' }
  const plain = shift(12, 13)
  assert.equal(punch([second, first], 'start', now, 'x').at(-1).project, 'Café')
  assert.ok(!('project' in punch([first, plain], 'start', now, 'x').at(-1)))
  assert.deepEqual(projectNames([first, plain, second]), ['Café', 'Acme'])
  assert.equal(projectName('  aCME ', ['Café', 'Acme']), 'Acme')
  assert.equal(projectName('a\t\n b'), 'a b')
  const days = ledger([first, second, plain], lunch, now)
  assert.deepEqual(projectTotals(days, period(day, 'week')), [['Acme', 2 * hour], ['Café', hour], ['', hour]])
})

test('CSV keeps projects and neutralizes formulas in their names', () => {
  const entries = [{ ...shift(8, 9), project: '=HYPERLINK("x")' }, { ...shift(9, 10), project: 'Client; +1' }, shift(10, 11)]
  const csv = exportCsv({ entries, settings: defaults }, now)
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`))
  assert.deepEqual(importCsv(csv, [], now).map(e => e.project), ['=HYPERLINK("x")', 'Client; +1', undefined])
})
