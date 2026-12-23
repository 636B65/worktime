import {
  createElement, LayoutGrid, ListClock, ChartNoAxesColumn, Settings, CalendarDays, CalendarRange,
  ChevronLeft, ChevronRight, Play, Square, Coffee, Plus, Pencil, X, Trash2,
  Download, Upload, Check, Database, Timer, FileSpreadsheet, FileJson,
} from 'lucide'
import {
  clock, dateKey, dayStart, daysBetween, duration, hour, measure, minute, monthStart, paused,
  period, summary, timer, weekNumber
} from './time.js'

const icons = { LayoutGrid, ListClock, ChartNoAxesColumn, Settings, CalendarDays, CalendarRange,
  ChevronLeft, ChevronRight, Play, Square, Coffee, Plus, Pencil, X, Trash2,
  Download, Upload, Check, Database, Timer, FileSpreadsheet, FileJson }
export function icon(name, size = 18) {
  return createElement(icons[name], { width: size, height: size, 'aria-hidden': 'true' }).outerHTML
}

export const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const routes = {
  overview: ['Overview', 'LayoutGrid'], log: ['Time log', 'ListClock'],
  reports: ['Reports', 'ChartNoAxesColumn'], settings: ['Settings', 'Settings']
}
export function nav(route) {
  return Object.entries(routes).map(([id, [label, symbol]]) =>
    `<a href="#${id}" ${route === id ? 'aria-current="page"' : ''}>${icon(symbol, 19)}${label}</a>`
  ).join('')
}

const format = (date, options) => new Date(date).toLocaleDateString('en-GB', options)
const shortDate = d => format(d, {day:'numeric', month:'short'}).replace('.', '')
const monthName = d => format(d, {month:'long'})
const labels = { week: 'Week', month: 'Month', year: 'Year' }
const stats = {
  week: ['This week', 'CalendarRange'],
  month: ['This month', 'CalendarDays'],
  year: ['This year', 'ChartNoAxesColumn'],
}

function action(name, symbol, label, cls = '') {
  return `<button type="button" class="${cls}" data-action="${name}">${icon(symbol)}${label}</button>`
}

function smallButton(name, symbol, label, data = '') {
  return `<button type="button" class="icon" data-action="${name}" title="${label}" aria-label="${label}" ${data}>${icon(symbol)}</button>`
}

function compactTime(ms) {
  if (ms === 0) return '0 min'
  if (ms % hour === 0) return (ms / hour) + ' h'
  if (ms >= minute && ms < hour) return Math.floor(ms / minute) + ' min'
  return duration(ms)
}

function hero(state, days, now) {
  const running = state.entries.find(e => e.end === null)
  const rest = paused(running)
  const today = days.get(dayStart(now))
  const status = rest ? 'On break' : running ? 'Clocked in' : 'Clocked out'
  const controls = running ?
    action('stop', 'Square', 'Clock out', 'primary stop') +
    (rest ? action('resume', 'Play', 'Resume') : action('pause', 'Coffee', 'Take a break')) :
    action('start', 'Play', 'Clock in', 'primary') + action('add', 'Plus', 'Add time')
  const details = []
  if (running) details.push('Since ' + clock(running.start))
  if (today?.rest || rest) details.push('Break ' + compactTime(today?.rest ?? 0))
  if (today?.lunch) details.push('Lunch deduction ' + compactTime(today.lunch))
  return `<section class="hero">
    <div class="hero-label">Hours today <span class="badge ${rest ? 'paused' : running ? 'active' : ''}">${status}</span></div>
    <div class="timer" role="timer">${timer(today?.work ?? 0)}</div>
    <div class="buttons">${controls}</div>
    ${details.length ? `<div class="details">${escape(details.join(' · '))}</div>` : ''}
  </section>`
}

function progress(work, goal) {
  const value = goal ? Math.min(100, 100 * work / goal) : 0
  return `<div class="track"><div style="width:${value}%"></div></div>`
}

function cards(state, days, now) {
  return `<div class="cards">${Object.entries(stats).map(([key, [title, symbol]]) => {
    const {work, goal} = summary(days, state.settings, period(now, key))
    const h = Math.floor(work / hour)
    const m = Math.floor(work / minute % 60)
    return `<a class="card panel ${key}" href="#reports/${key}">
      <div class="card-title"><span class="color-icon">${icon(symbol, 20)}</span>${title}${icon('ChevronRight', 17)}</div>
      <div class="metric"><strong>${h}<small> h</small> ${m}<small> min</small></strong>
      <span>of ${+(goal/hour).toFixed(2)} h</span></div>
      ${progress(work, goal)}
    </a>`
  }).join('')}</div>`
}

function selector(type, range, now) {
  const { from, to } = range
  const year = new Date(from).getFullYear()
  const dates = shortDate(from) + ' – ' + shortDate(dayStart(to, -1))
  const label = type === 'week' ? `Week ${weekNumber(from)}<span>${dates}${year !== new Date(now).getFullYear() ? ' ' + year : ''}</span>`
    : type === 'month' ? monthName(from) + ' ' + year : year
  const unit = labels[type].toLowerCase()
  return `<div class="selector">${smallButton('prev','ChevronLeft','Previous ' + unit)}
    <button class="range" data-action="today" title="Go to current period">${label}</button>
    ${smallButton('next','ChevronRight','Next ' + unit)}</div>`
}

function dateLabel(d, now) {
  const today = d === dayStart(now)
  const day = format(d, {weekday: 'long'})
  return `<div class="day ${today ? 'today' : ''}"><b>${day}</b> <span>${shortDate(d)}</span>
    ${today ? '<em>Today</em>' : ''}</div>`
}

function rows(days, now, range, onlyLogged) {
  const dates = daysBetween(range.from, range.to)
  if (onlyLogged) dates.reverse()
  const rows = dates.map(d => {
    const day = days.get(d)
    if (!day && onlyLogged) return ''
    const label = dateLabel(d, now)
    const add = d <= now ? smallButton('add', 'Plus', 'Add time for ' + shortDate(d), `data-date="${d}"`) : ''
    if (!day) return `<div class="row empty">${label}<span>–</span><span>–</span><span>–</span><b>–</b><div>${add}</div></div>`
    return day.parts.map(({entry, rest, lunch, work}) => {
      const start = entry.start < d ? '00:00' : clock(entry.start)
      const stop = (entry.end ?? now) >= dayStart(d, 1) ? '24:00' : entry.end ? clock(entry.end) : 'Ongoing'
      const edit = entry.end ? smallButton('edit', 'Pencil', 'Edit shift for ' + shortDate(d), `data-id="${entry.id}"`) :
        `<a class="icon" href="#overview" aria-label="View active shift">${icon('Timer')}</a>`
      return `<div class="row">
        <div>${label}${entry.note ? `<div class="note">${escape(entry.note)}</div>` : ''}</div>
        <span class="start">${start}</span><span class="stop-time">${stop}</span>
        <span class="rest">${escape(compactTime(rest + lunch))}${lunch ? '<small>Lunch deduction ' + escape(compactTime(lunch)) + '</small>' : ''}</span>
        <b>${escape(duration(work))}</b><div>${edit}</div></div>`
    }).join('')
  }).join('')
  if (!rows) return `<div class="blank">${icon('ListClock', 32)}<strong>No shifts this month</strong>${action('add','Plus','Add time')}</div>`
  return `<div class="table"><div class="row columns"><span>Day</span><span>Start</span><span>End</span>
    <span>Break</span><span>Time worked</span></div>${rows}</div>`
}

function log(days, now, range, full = false) {
  return `<section class="panel log">
    <div class="panel-head"><h2>${full ? 'Recorded shifts' : 'Weekly overview'}</h2>
    ${selector(full ? 'month' : 'week', range, now)}</div>
    ${rows(days, now, range, full)}
    ${full ? '' : '<a class="full-log" href="#log">View time log ' + icon('ChevronRight', 16) + '</a>'}
  </section>`
}

function reports(state, days, now, type, range) {
  const total = summary(days, state.settings, range)
  const diff = total.goal - total.work
  const groups = type === 'year' ? Array.from({length: 12}, (_, i) => monthStart(range.from, i)) : daysBetween(range.from, range.to)
  const body = groups.map(d => {
    const isMonth = type === 'year'
    const part = summary(days, state.settings, {from: d, to: isMonth ? monthStart(d, 1) : dayStart(d, 1)})
    return `<div class="report-row">${isMonth ? '<b>' + monthName(d) + '</b>' : dateLabel(d, now)}
      <span>${escape(compactTime(part.rest + part.lunch))}</span><span>${compactTime(part.goal)}</span>
      <b>${escape(compactTime(part.work))}</b></div>`
  }).join('')
  return `<section class="panel report ${type}">
    <div class="panel-head"><div class="tabs">${Object.entries(labels).map(([key, label]) =>
      `<a href="#reports/${key}" ${type === key ? 'aria-current="true"' : ''}>${label}</a>`).join('')}</div>
    ${selector(type, range, now)}</div>
    <div class="report-total">
      <div><strong>${escape(duration(total.work))}</strong> of ${duration(total.goal)}</div>
      ${progress(total.work, total.goal)}
      <div>${escape(duration(Math.abs(diff)))} ${diff < 0 ? 'over target' : 'left to reach target'} · Breaks ${escape(compactTime(total.rest))} · Automatic lunch deduction ${escape(compactTime(total.lunch))}</div>
    </div>
    <div class="report-row columns"><span>${type === 'year' ? 'Month' : 'Day'}</span><span>All breaks</span><span>Target</span><span>Time worked</span></div>
    ${body}</section>`
}

function settings(s) {
  return `<div class="settings">
    <form class="panel" id="settings">
      <h2>${icon('Timer',21)} Work schedule</h2>
      <label>Daily target (hours)<input name="dailyHours" type="number" step="0.25" min="0" max="24" required value="${s.dailyHours}"></label>
      <p>The target applies Monday to Friday, including public holidays.</p>
      <label class="switch">Automatic lunch deduction<input type="checkbox" name="autoLunch" ${s.autoLunch ? 'checked' : ''}></label>
      <fieldset ${s.autoLunch ? '' : 'disabled'}>
        <label>Lunch (minutes)<input name="lunchMinutes" type="number" min="1" max="720" required value="${s.lunchMinutes}"></label>
        <label>After (hours)<input name="lunchAfter" type="number" min="0" max="24" step="0.25" required value="${s.lunchAfter}"></label>
      </fieldset>
      <p>Once your total shift time for the day exceeds this limit, Worktime deducts lunch once. Recorded breaks count towards lunch. Changes also apply to past shifts.</p>
      <button class="primary">${icon('Check')} Save settings</button>
    </form>
    <section class="panel">
      <h2>${icon('Database',20)} Backup and restore</h2>
      <p>Your data stays in this browser. Save a backup before clearing site data or switching devices.</p>
      <h3>${icon('FileJson')} JSON</h3>
      <p>Includes all shifts, the active timer and your settings. Restoring a backup replaces your local data.</p>
      <div class="buttons">${action('json','Download','Back up')}${action('restore','Upload','Restore')}</div>
      <h3>${icon('FileSpreadsheet')} CSV</h3>
      <p>Export completed shifts or import new ones. Shifts cannot overlap. Worktime recalculates lunch deductions using your settings.</p>
      <div class="buttons">${action('csv','Download','Export')}${action('import','Upload','Import')}</div>
      <input type="file" id="file" hidden>
    </section>
  </div>`
}

export function view(state, days, now, {route, type, anchor}) {
  const right = route === 'overview' ?
    `<div class="date">${icon('CalendarDays', 17)}${format(now, {dateStyle:'full'})}</div>`
    : route === 'log' ? action('add', 'Plus', 'Add time', 'primary') : ''
  const range = period(anchor, type)
  let body
  if (route === 'log') body = log(days, now, range, true)
  else if (route === 'reports') body = reports(state, days, now, type, range)
  else if (route === 'settings') body = settings(state.settings)
  else body = hero(state, days, now) + cards(state, days, now) + log(days, now, range)
  return `<div class="heading"><h1>${routes[route][0]}</h1>${right}</div>${body}`
}

export function modal(title, body, submit, danger = false) {
  return `<form id="modal"><div class="modal-head"><h2 id="modal-title">${title}</h2>${smallButton('close','X','Close')}</div>
    ${body}<div class="error" role="alert"></div>
    <div class="buttons">${action('close','X','Cancel')}<button class="primary ${danger ? 'stop' : ''}">${submit}</button></div></form>`
}

export function editor(entry, date, now, settings) {
  const end = entry?.end ?? Math.min(+new Date(dateKey(date) + 'T17:00'), Math.floor(now / minute) * minute)
  const start = entry?.start ?? Math.max(date, Math.min(+new Date(dateKey(date) + 'T08:00'), end - hour))
  const rest = entry ? Math.floor(measure(entry, now).rest / minute) : 0
  const fields = `<fieldset>
      <label>Start date<input type="date" min="1970-01-01" name="startDate" required value="${dateKey(start)}" max="${dateKey(now)}"></label>
      <label>End date<input type="date" min="1970-01-01" name="endDate" required value="${dateKey(end)}" max="${dateKey(now)}"></label>
    </fieldset>
    <fieldset>
      <label>Start<input type="time" name="start" required value="${clock(start)}"></label>
      <label>End<input type="time" name="end" required value="${clock(end)}"></label>
    </fieldset>
    <label>Break (minutes)<input type="number" name="rest" required min="0" value="${rest}"></label>
    ${settings.autoLunch ? '<p>Automatic lunch deduction is on. Enter only breaks you have already taken.</p>' : ''}
    <label>Note (optional)<input name="note" type="text" value="${escape(entry?.note ?? '')}"></label>
    ${entry ? action('delete','Trash2','Delete shift','remove') : ''}`
  return modal(entry ? 'Edit shift' : 'Add time', fields, 'Save shift')
}
