import Papa from 'papaparse'
import { dateKey, fromKey, ledger, measure, minute, newId, projectName, validate } from './time.js'

export const maxFileBytes = 12 * 1024 * 1024
export const maxEntries = 20_000
export const maxNote = 2000
export const maxBreaks = 256
export const maxProject = 60
const maxSchedules = 100
// Raise this when the format changes, and convert older data in upgrade().
export const dataVersion = 2

export function checkSize(size) {
  if (!size || size > maxFileBytes) throw Error('Choose a non-empty file of up to 12 MiB.')
}

// Reserve space for the encryption envelope and base64 expansion on export.
export function checkLogSize(entries) {
  // Reserve room to clock out and end a break without exceeding the limit.
  const reserve = entries.some(e => e?.end === null) ? 32 : 0
  if (new Blob([JSON.stringify(entries)]).size + reserve > 8 * 1024 * 1024) {
    throw Error('The combined time log exceeds 8 MiB. Keep a backup before removing old shifts.')
  }
}

const hasOnly = (value, names) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).every(key => names.includes(key))

const inRange = (n, low, high) => Number.isFinite(n) && n >= low && n <= high
const timestamp = n => Number.isInteger(n) && inRange(n, 0, Date.UTC(9999, 0))

const wholeIn = (n, low, high) => Number.isInteger(n) && inRange(n, low, high)
const isDate = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && dateKey(fromKey(key)) === key
export const validWeek = week => Array.isArray(week) && week.length === 7 && week.every(n => wholeIn(n, 0, 1440))
const validProject = name => typeof name === 'string' && name.length > 0 && name.length <= maxProject &&
  name === projectName(name) && !/\p{Cc}/u.test(name)

export function validSettings(s) {
  return hasOnly(s, ['autoLunch', 'balanceFrom', 'balanceMinutes', 'lunchAfter', 'lunchMinutes', 'schedule']) &&
    typeof s.autoLunch === 'boolean' && wholeIn(s.lunchMinutes, 1, 720) &&
    inRange(s.lunchAfter, 0, 24) && Number.isInteger(s.lunchAfter * 4) &&
    (s.balanceFrom === '' || isDate(s.balanceFrom)) && wholeIn(s.balanceMinutes, -600_000, 600_000) &&
    Array.isArray(s.schedule) && inRange(s.schedule.length, 1, maxSchedules) &&
    s.schedule.every((item, i) => hasOnly(item, ['from', 'week']) && validWeek(item.week) &&
      (i ? isDate(item.from) && item.from > s.schedule[i - 1].from : item.from === ''))
}

// Worktime 0.6.0 and earlier stored one target for Monday to Friday. Check the result afterwards.
export function upgrade(data) {
  if (data?.version !== 1) return data
  const { dailyHours, ...settings } = data.settings ?? {}
  const day = dailyHours * 60
  return { ...data, version: 2, settings: {
    ...settings, schedule: [{ from: '', week: [day, day, day, day, day, 0, 0] }], balanceFrom: '', balanceMinutes: 0,
  } }
}

// Checks only what the app needs to open stored records. The rules for imported files are
// stricter, and applying them here could shut people out from shifts they already have.
export function readable(state) {
  const times = item => item !== null && typeof item === 'object' &&
    timestamp(item.start) && (item.end == null || timestamp(item.end))
  return Number.isInteger(state?.revision) && validSettings(state.settings) && Array.isArray(state.entries) &&
    state.entries.every(e => times(e) && typeof e.id === 'string' && typeof e.note === 'string' &&
      (e.project === undefined || typeof e.project === 'string') && Array.isArray(e.breaks) && e.breaks.every(times))
}

function checkEntries(entries, now) {
  if (entries.length > maxEntries) throw Error('A time log can contain up to 20,000 shifts.')
  if (entries.some(e => !hasOnly(e, ['id','start','end','breaks','deduction','note','project']))) {
    throw Error('Invalid shift data.')
  }
  checkLogSize(entries)
  const ids = new Set()
  let previousEnd = 0
  for (const e of [...entries].sort((a, b) => a.start - b.start)) {
    if (!timestamp(e.start) || e.start > now || (e.end !== null && !timestamp(e.end)) ||
        typeof e.note !== 'string' || e.note.length > maxNote || typeof e.id !== 'string' || !/^[\w-]{1,100}$/.test(e.id) ||
        ids.has(e.id) || !Array.isArray(e.breaks) || e.breaks.length > maxBreaks) throw Error('Invalid shift data.')
    if (e.project !== undefined && !validProject(e.project)) throw Error('Project names can contain up to 60 characters.')
    if (e.start < previousEnd) throw Error('A shift overlaps another shift in the file or in your time log.')
    if (e.deduction !== undefined && (!Number.isSafeInteger(e.deduction) || !inRange(e.deduction, 0, e.end - e.start) || !e.end || e.breaks.length)) {
      throw Error('Invalid break duration.')
    }
    if (e.end !== null) {
      const problem = validate(e, [], now)
      if (problem) throw Error(problem)
    }
    let last = e.start
    for (const b of e.breaks) {
      if (!hasOnly(b, ['start','end']) || !timestamp(b.start) || b.start < last || b.start > (e.end ?? now) ||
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
  checkSize(new Blob([text]).size)
  return validateBackup(JSON.parse(text), now)
}

export function validateBackup(file, now) {
  if (Number.isInteger(file?.version) && file.version > dataVersion) {
    throw Error('This backup comes from a newer version of Worktime. Reload the page and try again.')
  }
  const data = upgrade(file)
  if (!hasOnly(data, ['version','settings','entries']) || data.version !== dataVersion || !validSettings(data.settings) || !Array.isArray(data.entries)) {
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
const columns = ['Date', 'Start', 'EndDate', 'End', 'Break_min', 'Lunch_min', 'Work_min', 'Note', 'BreakIntervals', 'Project']
const legacyColumns = columns.slice(0, 9)

// Spreadsheets may split a note at line breaks, or at semicolons and tabs in some locales.
// Quote anything that could then start a cell as a formula. Existing apostrophes gain one
// more, so removing one on import restores the exact note.
const formula = String.raw`(?=[" ]*[=+\-@\t\r＝＋－＠])`
const cellStart = String.raw`(?<=^|[;,\t\r\n])`
const unsafeCell = new RegExp(`${cellStart}('*)${formula}`, 'g')
const quotedCell = new RegExp(`${cellStart}'('*)${formula}`, 'g')
const quoteFormulas = note => note.replace(unsafeCell, "'$1")
const unquoteFormulas = note => note.replace(quotedCell, '$1')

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
      minutes(lunch), minutes(work - lunch), quoteFormulas(e.note), e.breaks.length ? JSON.stringify(e.breaks) : '',
      quoteFormulas(e.project ?? '')]
  })
  return '\uFEFF' + Papa.unparse({ fields: columns, data }, { delimiter: ',' })
}

function parseTime(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(time)) {
    throw Error('Use YYYY-MM-DD dates and HH:MM times.')
  }
  const stamp = +new Date(date + 'T' + time)
  if (!timestamp(stamp) || dateKey(stamp) !== date || timeStamp(stamp).slice(0, 5) !== time.slice(0, 5)) {
    throw Error('Check the date (YYYY-MM-DD) and time (HH:MM).')
  }
  return stamp
}

export function importCsv(text, entries, now) {
  checkSize(new Blob([text]).size)
  const parsed = Papa.parse(text, {
    preview: maxEntries + 2, header: false, skipEmptyLines: 'greedy', delimitersToGuess: [';', ',', '\t'],
  })
  const fields = (parsed.data.shift() ?? []).map(name => name.trim())
  if (parsed.data.length + entries.length > maxEntries || parsed.meta.truncated) {
    throw Error('A time log can contain up to 20,000 shifts.')
  }
  // Older full exports used the same nine columns with localized labels.
  const legacy = fields.length === legacyColumns.length && fields[1] === 'Start' &&
    fields[5] === 'Lunch_min' && fields[4].endsWith('_min') && fields[6].endsWith('_min') &&
    !fields.includes('Date') && !fields.includes('End')
  if (parsed.errors.length || new Set(fields).size !== fields.length ||
      (!legacy && (!['Date','Start','End'].every(k => fields.includes(k)) || fields.some(k => !columns.includes(k))))) {
    throw Error('The CSV file needs Date, Start and End columns. Use an exported file as a template.')
  }
  const added = parsed.data.map(record => {
    if (record.length !== fields.length) throw Error('The CSV row does not match the header.')
    const row = Object.fromEntries((legacy ? legacyColumns : fields).map((name, i) => [name, record[i]]))
    const breaks = row.BreakIntervals ? JSON.parse(row.BreakIntervals) : []
    const e = {
      id: newId(), start: parseTime(row.Date, row.Start),
      end: parseTime(row.EndDate || row.Date, row.End), breaks,
      note: unquoteFormulas(row.Note ?? ''),
    }
    const project = projectName(unquoteFormulas(row.Project ?? ''))
    if (project) e.project = project
    if (!Array.isArray(breaks)) throw Error('Invalid break intervals.')
    if (!breaks.length) {
      const rest = row.Break_min || '0'
      if (!/^\d+(?:[.,]\d+)?$/.test(rest)) throw Error('Invalid break duration.')
      e.deduction = Math.round(Number(rest.replace(',', '.')) * minute)
    }
    return e
  })
  if (!added.length) throw Error('The file contains no shifts.')
  checkEntries([...entries, ...added], now)
  return added
}
