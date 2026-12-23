export const minute = 60_000
export const hour = 60 * minute
const pad = n => String(n).padStart(2, '0')

// Local network previews may run over HTTP, where randomUUID is unavailable.
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}

export function dateKey(date) {
  const d = new Date(date)
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}

export function dayStart(date, offset = 0) {
  const d = new Date(date)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime()
}

export function monthStart(date, offset = 0) {
  const d = new Date(date)
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime()
}

export function monday(date) {
  return dayStart(date, -((new Date(date).getDay() + 6) % 7))
}

export function weekNumber(date) {
  const thursday = new Date(dayStart(monday(date), 3))
  const first = monday(new Date(thursday.getFullYear(), 0, 4))
  return 1 + Math.round((monday(date) - first) / (7 * 24 * hour))
}

export function daysBetween(from, to) {
  const days = []
  for (let d = from; d < to; d = dayStart(d, 1)) days.push(d)
  return days
}

export function clock(date) {
  const d = new Date(date)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

export function timer(ms) {
  const seconds = Math.floor(ms / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(':')
}

export function duration(ms) {
  if (ms > 0 && ms < minute) return '< 1 min'
  return Math.floor(ms / hour) + ' h ' + Math.floor(ms / minute % 60) + ' min'
}

const overlap = (a, b, from, to) => Math.max(0, Math.min(b, to) - Math.max(a, from))

// Split real breaks at midnight. For manual deductions only the total is known.
export function measure(entry, now, from = -Infinity, to = Infinity) {
  const end = entry.end ?? now
  const elapsed = overlap(entry.start, end, from, to)
  if (!elapsed) return { work: 0, rest: 0 }
  const rest = entry.deduction != null
    ? Math.round(entry.deduction * elapsed / (end - entry.start))
    : entry.breaks.reduce((sum, b) => sum + overlap(b.start, b.end ?? end, from, to), 0)
  return { work: elapsed - rest, rest }
}

export function paused(entry) {
  return entry?.breaks.at(-1)?.end === null
}

export function validate(entry, entries, now) {
  const { start, end, deduction } = entry
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(end)) return 'Enter the dates and times.'
  if (end <= start) return 'The end time must be after the start time.'
  if (end > now) return 'You cannot log time in the future.'
  if (deduction < 0 || deduction >= end - start) return 'The break must be shorter than the shift.'
  if (entries.some(e => e.id !== entry.id && start < (e.end ?? Infinity) && end > e.start)) {
    return 'This shift overlaps another shift.'
  }
  return ''
}

export function punch(entries, action, now, id) {
  const current = entries.find(e => e.end == null)
  if (action === 'start' && !current) {
    if (entries.some(e => e.end > now)) throw Error('Check the clock on your device.')
    return [...entries, { id, start: now, end: null, breaks: [], note: '' }]
  }
  if (!current) throw new Error('There is no active shift.')
  const changed = structuredClone(current)
  const last = changed.breaks.at(-1)
  if (now < (last?.end ?? last?.start ?? changed.start)) throw new Error('Check the clock on your device.')
  if (action === 'pause' && !paused(changed)) changed.breaks.push({ start: now, end: null })
  else if (action === 'resume' && paused(changed)) last.end = now
  else if (action === 'stop') {
    if (paused(changed)) last.end = now
    // A shift needs a length, or a backup that contains it could not be restored.
    changed.end = Math.max(now, changed.start + 1)
  } else throw new Error('This shift has already changed.')
  return entries.map(e => e === current ? changed : e)
}

export function period(date, type, offset = 0) {
  if (type === 'week') {
    const from = dayStart(monday(date), 7 * offset)
    return { from, to: dayStart(from, 7) }
  }
  if (type === 'month') {
    return { from: monthStart(date, offset), to: monthStart(date, offset + 1) }
  }
  const year = new Date(date).getFullYear() + offset
  return { from: +new Date(year, 0), to: +new Date(year + 1, 0) }
}

export const defaults = {
  dailyHours: 8, autoLunch: false, lunchMinutes: 30, lunchAfter: 5,
}

export function target(date, settings) {
  const day = new Date(date).getDay()
  return day === 0 || day === 6 ? 0 : settings.dailyHours * hour
}

// One minimum break per local calendar day, even if it has several shifts.
export function ledger(entries, settings, now) {
  const days = new Map()
  for (const entry of entries) {
    const end = entry.end ?? now
    const first = dayStart(entry.start)
    for (let d = first; d < end || d === first; d = dayStart(d, 1)) {
      if (!days.has(d)) days.set(d, { work: 0, rest: 0, lunch: 0, parts: [] })
      const day = days.get(d)
      const part = measure(entry, now, d, dayStart(d, 1))
      day.parts.push({ entry, ...part, lunch: 0 })
      day.work += part.work
      day.rest += part.rest
    }
  }
  for (const day of days.values()) {
    day.parts.sort((a, b) => a.entry.start - b.entry.start)
    if (!settings.autoLunch || day.work + day.rest <= settings.lunchAfter * hour) continue
    day.lunch = Math.min(day.work, Math.max(0, settings.lunchMinutes * minute - day.rest))
    day.work -= day.lunch
    let remaining = day.lunch
    for (const part of day.parts) {
      part.lunch = Math.min(remaining, part.work)
      part.work -= part.lunch
      remaining -= part.lunch
    }
  }
  return days
}

export function summary(days, settings, { from, to }) {
  const total = { work: 0, rest: 0, lunch: 0, goal: 0 }
  for (const d of daysBetween(from, to)) {
    const day = days.get(d)
    total.goal += target(d, settings)
    if (!day) continue
    total.work += day.work
    total.rest += day.rest
    total.lunch += day.lunch
  }
  return total
}
