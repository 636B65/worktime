import Papa from 'papaparse'
import { dateKey, ledger, measure, minute, newId, validate } from './time.js'

const inRange = (n, low, high) => Number.isFinite(n) && n >= low && n <= high
const timestamp = n => Number.isInteger(n) && inRange(n, 0, Date.UTC(9999, 0))

export function validSettings(s) {
  return s && typeof s.autoLunch === 'boolean' &&
    inRange(s.dailyHours, 0, 24) && inRange(s.lunchMinutes, 1, 720) &&
    inRange(s.lunchAfter, 0, 24)
}

function checkEntries(entries, now) {
  const ids = new Set()
  let previousEnd = 0
  for (const e of [...entries].sort((a, b) => a.start - b.start)) {
    if (!timestamp(e.start) || e.start > now || (e.end !== null && !timestamp(e.end)) ||
        typeof e.note !== 'string' || typeof e.id !== 'string' || !/^[\w-]{1,100}$/.test(e.id) ||
        ids.has(e.id) || !Array.isArray(e.breaks)) throw Error('Invalid shift data.')
    if (e.start < previousEnd) throw Error('A shift overlaps another shift in the file or in your time log.')
    if (e.end !== null) {
      const problem = validate(e, [], now)
      if (problem) throw Error(problem)
    }
    if (e.deduction != null && (!inRange(e.deduction, 0, e.end - e.start) || !e.end || e.breaks.length)) {
      throw Error('Invalid break duration.')
    }
    let last = e.start
    for (const b of e.breaks) {
      if (!timestamp(b.start) || b.start < last || b.start > (e.end ?? now) ||
          !(b.end === null && e.end === null || timestamp(b.end) && inRange(b.end, b.start, e.end ?? now))) {
        throw Error('Invalid break in the file.')
      }
      last = b.end ?? Infinity
    }
    ids.add(e.id)
    previousEnd = e.end ?? Infinity
  }
}

export function importBackup(text, now) {
  const data = JSON.parse(text)
  if (data?.version !== 1 || !validSettings(data.settings) || !Array.isArray(data.entries)) {
    throw Error('This file is not a valid Worktime backup.')
  }
  checkEntries(data.entries, now)
  return { entries: data.entries, settings: data.settings }
}

function timeStamp(ms) {
  const d = new Date(ms)
  return d.toTimeString().slice(0, 8) + (ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0') : '')
}

const minutes = ms => +(ms / minute).toFixed(6)
const columns = ['Date', 'Start', 'EndDate', 'End', 'Break_min', 'Lunch_min', 'Work_min', 'Note', 'BreakIntervals']

export function exportCsv(state, now) {
  const amounts = new Map()
  for (const day of ledger(state.entries, state.settings, now).values()) {
    for (const part of day.parts) {
      amounts.set(part.entry, (amounts.get(part.entry) ?? 0) + part.lunch)
    }
  }
  const data = state.entries.filter(e => e.end !== null).sort((a, b) => a.start - b.start).map(e => {
    const { rest, work } = measure(e, now)
    const lunch = amounts.get(e) ?? 0
    return [dateKey(e.start), timeStamp(e.start), dateKey(e.end), timeStamp(e.end), minutes(rest),
      minutes(lunch), minutes(work - lunch), e.note, e.breaks.length ? JSON.stringify(e.breaks) : '']
  })
  return '\uFEFF' + Papa.unparse({ fields: columns, data }, { delimiter: ',', escapeFormulae: true })
}

function parseTime(date, time) {
  const stamp = +new Date(date + 'T' + time)
  if (!timestamp(stamp) || dateKey(stamp) !== date || timeStamp(stamp).slice(0, 5) !== time.slice(0, 5)) {
    throw Error('Check the date (YYYY-MM-DD) and time (HH:MM).')
  }
  return stamp
}

export function importCsv(text, entries, now) {
  const parsed = Papa.parse(text, {
    header: true, skipEmptyLines: 'greedy', delimitersToGuess: [';', ',', '\t'],
    transformHeader: s => s.trim(),
  })
  const fields = parsed.meta.fields
  // Older full exports used the same nine columns with localized labels.
  const legacy = fields.length === columns.length && fields[1] === 'Start' &&
    fields[5] === 'Lunch_min' && fields[4].endsWith('_min') && fields[6].endsWith('_min') &&
    !fields.includes('Date') && !fields.includes('End')
  if (parsed.errors.length || (!legacy && !['Date','Start','End'].every(k => fields.includes(k)))) {
    throw Error('The CSV file needs Date, Start and End columns. Use an exported file as a template.')
  }
  const added = parsed.data.map(record => {
    const row = legacy ? Object.fromEntries(columns.map((name, i) => [name, record[fields[i]]])) : record
    const breaks = row.BreakIntervals ? JSON.parse(row.BreakIntervals) : []
    const e = {
      id: newId(), start: parseTime(row.Date, row.Start),
      end: parseTime(row.EndDate || row.Date, row.End), breaks,
      note: (row.Note ?? '').replace(/^'(?=[=+@\-\t\r])/, ''),
    }
    if (!breaks.length) e.deduction = Math.round(Number((row.Break_min || '0').replace(',', '.')) * minute)
    return e
  })
  if (!added.length) throw Error('The file contains no shifts.')
  checkEntries([...entries, ...added], now)
  return added
}
