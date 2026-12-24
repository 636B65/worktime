import { maxNote, maxProject } from './transfer.js'
import {
  createElement, LayoutGrid, ListClock, ChartNoAxesColumn, Settings, CalendarDays, CalendarRange,
  ChevronLeft, ChevronRight, Play, Square, Coffee, Plus, Pencil, X, Trash2,
  Download, Upload, Check, Database, Timer, FileSpreadsheet, FileJson, Info, ShieldCheck, ExternalLink, BookOpen, LockKeyhole, LockKeyholeOpen, Palette, Scale, FileText, Tag, Fingerprint, Smartphone,
} from 'lucide'
import {
  balance, balanceStart, clock, dateKey, dayStart, daysBetween, duration, hour, measure, minute, monthStart, paused, fromKey,
  period, projectNames, projectTotals, signed, summary, timer, totalBalance, weekNumber, weekOn
} from './time.js'

const icons = { LayoutGrid, ListClock, ChartNoAxesColumn, Settings, CalendarDays, CalendarRange,
  ChevronLeft, ChevronRight, Play, Square, Coffee, Plus, Pencil, X, Trash2,
  Download, Upload, Check, Database, Timer, FileSpreadsheet, FileJson, Info, ShieldCheck, ExternalLink, BookOpen, LockKeyhole, LockKeyholeOpen, Palette, Scale, FileText, Tag, Fingerprint, Smartphone }
export function icon(name, size = 18) {
  return createElement(icons[name], { width: size, height: size, 'aria-hidden': 'true' }).outerHTML
}

export const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const routes = {
  overview: ['Overview', 'LayoutGrid'], log: ['Time log', 'ListClock'],
  reports: ['Reports', 'ChartNoAxesColumn'], settings: ['Settings', 'Settings'],
  about: ['About', 'Info']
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

// Suggest a backup two weeks after the first shift, then monthly if there is something new.
function reminder({ entries, confirmedAt, backupPending, remindAt, restoredAt }, now) {
  if (backupPending === false || (!entries.length && !confirmedAt && !restoredAt)) return ''
  const due = remindAt ?? entries.reduce((first, e) => Math.min(first, e.start), now) + 14 * 24 * hour
  if (now < due) return ''
  const age = confirmedAt ? `You last confirmed a backup ${Math.floor((now - confirmedAt) / (24 * hour))} days ago.` : 'No backup confirmed in this browser.'
  return `<section class="panel reminder"><p>${age} Save a copy of your latest data.</p>
    <div class="buttons">${action('json','Download','Back up')}<button type="button" class="plain" data-action="later">Remind me in a week</button></div></section>`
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
  const project = running ? `<button type="button" class="plain project" data-action="project">${icon('Tag', 15)}<span translate="no">${escape(running.project ?? 'Set project')}</span></button>` : ''
  if (today?.lunch) details.push('Lunch deduction ' + compactTime(today.lunch))
  return `<section class="hero">
    <div class="hero-label">Hours today <span class="badge ${rest ? 'paused' : running ? 'active' : ''}">${status}</span></div>
    <div class="timer" role="timer">${timer(today?.work ?? 0)}</div>
    <div class="buttons">${controls}</div>
    ${details.length ? `<div class="details">${escape(details.join(' · '))}</div>` : ''}
    ${project}
  </section>`
}

function progress(work, goal) {
  const value = goal ? Math.min(100, 100 * work / goal) : 0
  return `<progress class="track" aria-label="Time target" max="100" value="${value}"></progress>`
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
  }).join('')}${balanceCard(state, days, now)}</div>`
}

function balanceCard({ entries, settings }, days, now) {
  const total = totalBalance(days, settings, balanceStart(entries, settings), Infinity, now)
  const [h, m] = signed(total).split(':')
  return `<a class="card panel balance" href="#reports/year">
    <div class="card-title"><span class="color-icon">${icon('Scale', 20)}</span>Flex balance${icon('ChevronRight', 17)}</div>
    <div class="metric"><strong>${h}<small> h</small> ${+m}<small> min</small></strong><span>through yesterday</span></div>
  </a>`
}

export function periodName(type, { from, to }) {
  const year = new Date(from).getFullYear()
  if (type === 'week') return `Week ${weekNumber(from)}, ${shortDate(from)} – ${shortDate(dayStart(to, -1))} ${new Date(dayStart(to, -1)).getFullYear()}`
  return type === 'month' ? monthName(from) + ' ' + year : String(year)
}

const projectLabel = name => `<div class="project-name" translate="no">${icon('Tag', 13)}${escape(name)}</div>`

function selector(type, range, now) {
  const { from, to } = range
  const year = new Date(from).getFullYear()
  const dates = shortDate(from) + ' – ' + shortDate(dayStart(to, -1))
  const label = type === 'week' ? `Week ${weekNumber(from)}<span>${dates}${year !== new Date(now).getFullYear() ? ' ' + year : ''}</span>`
    : periodName(type, range)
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
      const edit = entry.end ? smallButton('edit', 'Pencil', 'Edit shift for ' + shortDate(d), `data-id="${escape(entry.id)}"`) :
        `<a class="icon" href="#overview" aria-label="View active shift">${icon('Timer')}</a>`
      return `<div class="row">
        <div>${label}${entry.project ? projectLabel(entry.project) : ''}${entry.note ? `<div class="note" translate="no">${escape(entry.note)}</div>` : ''}</div>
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
  const start = balanceStart(state.entries, state.settings)
  const groups = type === 'year' ? Array.from({length: 12}, (_, i) => monthStart(range.from, i)) : daysBetween(range.from, range.to)
  const body = groups.map(d => {
    const isMonth = type === 'year'
    const span = {from: d, to: isMonth ? monthStart(d, 1) : dayStart(d, 1)}
    const part = summary(days, state.settings, span)
    const change = balance(days, state.settings, start, span, now)
    const difference = change === null ? '–' : signed(change)
    return `<div class="report-row">${isMonth ? '<b>' + monthName(d) + '</b>' : dateLabel(d, now)}
      ${isMonth ? '' : `<span>${escape(compactTime(part.rest + part.lunch))}</span>`}<span>${compactTime(part.goal)}</span>
      <b>${escape(compactTime(part.work))}</b><span>${difference}</span>
      ${isMonth ? `<b>${change === null ? '–' : signed(totalBalance(days, state.settings, start, span.to, now))}</b>` : ''}</div>`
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
    <div class="report-row columns"><span>${type === 'year' ? 'Month' : 'Day'}</span>${type === 'year' ? '' : '<span>All breaks</span>'}<span>Target</span><span>Time worked</span><span>Difference</span>${type === 'year' ? '<span>Balance</span>' : ''}</div>
    ${body}</section>${projectReport(days, range)}`
}

function projectReport(days, range) {
  const totals = projectTotals(days, range)
  if (!totals.some(([name]) => name)) return ''
  const all = totals.reduce((sum, [, work]) => sum + work, 0)
  return `<section class="panel report projects year">
    <div class="panel-head"><h2>Projects</h2></div>
    ${totals.map(([name, work]) => `<div class="report-row"><div><b translate="no">${escape(name || 'No project')}</b>${progress(work, all)}</div>
      <b>${escape(compactTime(work))}</b><div>${name ? smallButton('rename', 'Pencil', 'Rename project', `data-id="${escape(name)}"`) : ''}</div></div>`).join('')}
  </section>`
}

function about() {
  const repository = 'https://github.com/636B65/worktime'
  const descriptions = {
    '@fontsource-variable/inter': ['Inter', 'Typeface'],
    idb: ['idb', 'Browser storage'],
    lucide: ['Lucide', 'Icons'],
    papaparse: ['Papa Parse', 'CSV files'],
  }
  const components = __COMPONENTS__.map(({ name, version, license }) => {
    const [label, purpose] = descriptions[name] ?? [name, '']
    return `<li><div><b>${escape(label)}</b><small>${escape(purpose)} · v${escape(version)}</small></div>
      <span>${escape(license)}</span></li>`
  }).join('')
  return `<section class="hero intro">
      <h2>Worktime <span class="badge">v${__APP_VERSION__}</span></h2>
      <p>Track your work hours and breaks on your phone or computer. Compare your totals with weekly, monthly and yearly targets.</p>
      <a class="text-link" href="${repository}">View project on GitHub ${icon('ExternalLink', 16)}</a>
    </section>
    <div class="about-grid">
      <section class="panel">
        <h2>${icon('Timer',21)} How it works</h2>
        <p>Clock in when you start. You can close the tab or lock your phone. Return to this browser to take a break or clock out. Use the time log to add or correct a shift.</p>
        <p>Worktime uses your device clock. Your records are editable and intended for personal tracking.</p>
        <h2>${icon('ShieldCheck',21)} Your privacy</h2>
        <p>No account is required. Worktime stores shifts and notes locally in this browser without syncing them to a server. Anyone with access to this browser profile can see them unless you turn on app lock.</p>
        <p>Clearing site data can erase your records. Save a password-protected backup before switching devices. The backup password and the app lock password are separate.</p>
        <a class="text-link" href="#settings">Backup settings ${icon('ChevronRight',16)}</a>
      </section>
      <section class="panel">
        <h2>${icon('BookOpen',21)} Open source licenses</h2>
        <p>Worktime is released under the <a href="${repository}/blob/main/LICENSE.md">MIT License</a>. You can use, modify and share it with its copyright and license notice.</p>
        <ul class="components">${components}</ul>
        <p>Some Lucide icons come from Feather and carry a separate MIT notice. Each component keeps its own license.</p>
        <a class="text-link" href="./licenses.html">All components and notices ${icon('ChevronRight',16)}</a>
      </section>
    </div>`
}

function choices(name, label, options, selected) {
  return `<div class="choices" role="group" aria-label="${label}">${Object.entries(options).map(([id, text]) =>
    `<button type="button" data-action="${name}" data-id="${id}" aria-pressed="${id === String(selected)}">${text}</button>`).join('')}</div>`
}

function passkeySettings({ available, stored }) {
  if (!available && !stored) return ''
  return `<h3>${icon('Fingerprint')} Face ID or fingerprint</h3>
      <p>${stored ? 'You can unlock Worktime with a passkey on this device. Your password still works.' : 'Unlock with a passkey instead of typing your password. Your password still works.'}
      Anyone who can use passkeys on this device, for example with its passcode, can open Worktime.</p>
      <div class="buttons">${stored ? action('passkey-off', 'Trash2', 'Remove passkey') : action('passkey-on', 'Fingerprint', 'Set up passkey')}</div>`
}

function lockSettings(locked, minutes, passkey) {
  return `<section class="panel">
      <h2>${icon('LockKeyhole',20)} App lock ${locked ? '<span class="badge active">On</span>' : ''}</h2>
      ${locked ? `<p>Your shifts, notes and settings are encrypted in this browser. Worktime locks when you close or reload the page, and after a time without activity. An active timer keeps counting while locked.</p>
      <h3>Lock after</h3>
      ${choices('lock-after', 'Lock after', { 1: '1 min', 5: '5 min', 15: '15 min', 60: '1 h' }, minutes)}
      <div class="buttons">${action('lock-now','LockKeyhole','Lock now','primary')}${action('lock-change','Pencil','Change password')}${action('lock-off','LockKeyholeOpen','Turn off')}</div>
      ${passkeySettings(passkey)}`
    : `<p>Encrypt your shifts, notes and settings in this browser and require a password to open them. If you forget the password, you can only recover your data from a backup.</p>
      <div class="buttons">${action('lock-on','LockKeyhole','Turn on app lock')}</div>`}
    </section>`
}

const themes = { auto: 'Auto', light: 'Light', dark: 'Dark' }

function appearance(theme) {
  return `<section class="panel">
      <h2>${icon('Palette',20)} Appearance</h2>
      <p>Auto follows the setting on your device. The choice only applies to this browser.</p>
      ${choices('theme', 'Theme', themes, theme)}
    </section>`
}

function installPanel({ installed, prompt }) {
  if (installed) return ''
  return `<section class="panel">
      <h2>${icon('Smartphone',20)} Install app</h2>
      <p>Installed, Worktime opens from your home screen and works offline. In Safari, choose <b>Share</b>, then <b>Add to Home Screen</b>, or <b>Add to Dock</b> on a Mac.</p>
      <p>Safari can delete website data after about a week without visits, but not data in installed apps. <b>The installed app starts empty in Safari.</b> Back up here first, then restore the backup in the app.</p>
      ${prompt ? `<div class="buttons">${action('install','Download','Install')}</div>` : ''}
    </section>`
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const inHours = minutes => +(minutes / 60).toFixed(2)

function scheduleNote({ schedule }) {
  if (schedule.length === 1) return ''
  const { from } = schedule.at(-1)
  return `<p class="limits">These hours apply from ${format(fromKey(from), {dateStyle:'long'})}. Earlier days keep their previous hours.</p>`
}

function settings({ settings: s, lockMinutes = 15, confirmedAt, restoredAt }, { locked, theme, passkey, install }, now) {
  const week = weekOn(now, s)
  return `<div class="settings">
    <form class="panel" id="settings">
      <h2>${icon('Timer',21)} Work schedule</h2>
      <div class="week" role="group" aria-label="Hours per weekday">${weekdays.map((name, i) =>
        `<label>${name}<input name="day${i}" type="number" step="0.01" min="0" max="24" required value="${inHours(week[i])}"></label>`).join('')}</div>
      <p>Hours to work each day, ${inHours(week.reduce((sum, n) => sum + n, 0))} h per week. Public holidays count as ordinary days.</p>
      ${scheduleNote(s)}
      <h3>${icon('Scale')} Flex balance</h3>
      <fieldset>
        <label>Count from<span class="field"><input name="balanceFrom" type="date" min="1970-01-01" max="${dateKey(now)}" value="${escape(s.balanceFrom)}"></span></label>
        <label>Opening balance (hours)<input name="opening" type="number" step="0.01" min="-10000" max="10000" required value="${inHours(s.balanceMinutes)}"></label>
      </fieldset>
      <p>The balance compares time worked with your target through yesterday. Without a date, it starts on the day of your first shift. Use a negative opening balance if you owe time.</p>
      <label class="switch">Automatic lunch deduction<input type="checkbox" name="autoLunch" ${s.autoLunch ? 'checked' : ''}></label>
      <fieldset id="lunch" ${s.autoLunch ? '' : 'disabled'}>
        <label>Lunch (minutes)<input name="lunchMinutes" type="number" min="1" max="720" required value="${escape(s.lunchMinutes)}"></label>
        <label>After (hours)<input name="lunchAfter" type="number" min="0" max="24" step="0.25" required value="${escape(s.lunchAfter)}"></label>
      </fieldset>
      <p>Once your total shift time for the day exceeds this limit, Worktime deducts lunch once. Recorded breaks count towards lunch. Lunch changes also apply to past shifts.</p>
      <button class="primary">${icon('Check')} Save settings</button>
    </form>
    <section class="panel">
      <h2>${icon('Database',20)} Backup and restore</h2>
      <p>${locked ? 'App lock does not cover downloaded files. Keep a separate backup in case you forget the password or the browser clears its storage.' : 'Anyone using this browser profile can see your shifts. Turn on app lock or use a separate profile on shared devices. Back up your data before clearing site storage.'}</p>
      <h3>${icon('FileJson')} JSON</h3>
      <p>Back up all shifts, your timer and settings with an optional password. Restoring replaces your local data after confirmation.</p>
      <div class="buttons">${action('json','LockKeyhole','Back up')}${action('restore','Upload','Restore')}</div>
      <p class="limits">${confirmedAt ? 'Last confirmed backup on ' + format(confirmedAt, {dateStyle:'long'}) : 'No backup confirmed in this browser.'}</p>
      ${restoredAt ? '<p class="limits">Last restore on ' + format(restoredAt, {dateStyle:'long'}) + '</p>' : ''}
      <h3>${icon('FileSpreadsheet')} CSV</h3>
      <p>CSV files are not encrypted. Import adds completed shifts and recalculates lunch deductions. Shifts cannot overlap.</p>
      <div class="buttons">${action('csv','Download','Export')}${action('import','Upload','Import')}</div>
      <p class="limits">Import up to 12 MiB per file. The log holds up to 20,000 shifts or 8 MiB of records.</p>
      <input type="file" id="file" hidden>
    </section>
    ${lockSettings(locked, lockMinutes, passkey)}
    ${installPanel(install)}
    ${appearance(theme)}
    <section class="panel">
      <h2>${icon('Trash2',20)} Start over</h2>
      <p>Erase all shifts, notes and settings from this browser${locked ? ' and turn off app lock' : ''}. Files you have downloaded are not affected.</p>
      <div class="buttons">${action('erase','Trash2','Erase all data','danger')}</div>
    </section>
  </div>`
}

export function view(state, days, now, {route, type, anchor}, options) {
  const right = route === 'overview' ?
    `<div class="date">${icon('CalendarDays', 17)}${format(now, {dateStyle:'full'})}</div>`
    : route === 'log' ? action('add', 'Plus', 'Add time', 'primary')
    : route === 'reports' ? action('report', 'FileText', 'Download PDF') : ''
  const range = period(anchor, type)
  let body
  if (route === 'log') body = log(days, now, range, true)
  else if (route === 'reports') body = reports(state, days, now, type, range)
  else if (route === 'settings') body = settings(state, options, now)
  else if (route === 'about') body = about()
  else body = reminder(state, now) + hero(state, days, now) + cards(state, days, now) + log(days, now, range)
  return `<div class="heading"><h1>${routes[route][0]}</h1>${right}</div>${body}`
}

export function modal(title, body, submit, danger = false, second = action('close','X','Cancel')) {
  // Without a field to focus, start at the heading instead of the close button.
  const focus = body.includes(' autofocus>') ? '' : ' tabindex="-1" autofocus'
  return `<form id="modal"><div class="modal-head"><h2 id="modal-title"${focus}>${title}</h2>${smallButton('close','X','Close')}</div>
    ${body}<div class="error" role="alert"></div>
    <div class="buttons">${second}<button class="primary ${danger ? 'stop' : ''}">${submit}</button></div></form>`
}

// Password managers use the account name to keep the two passwords apart.
const account = name => `<input type="text" name="username" autocomplete="username" value="${name}" readonly hidden>`
const lockAccount = account('Worktime app lock')

// Visible passwords must not reach spelling services or be changed by the keyboard.
const secret = 'type="password" spellcheck="false" autocapitalize="none" autocorrect="off" maxlength="1024" required'
const tool = (name, label) => `<button class="plain" type="button" data-action="${name}">${label}</button>`
const show = tool('show', 'Show password')

function newPassword(label) {
  return `<label>${label}<input ${secret} autocomplete="new-password" name="password" minlength="12"></label>
    <label>Confirm password<input ${secret} autocomplete="new-password" name="confirm"></label>
    <div class="tools">${show}${tool('suggest', 'Suggest a password')}</div>`
}

const currentPassword = (label, focus = true) => `<label>${label}<input ${secret} autocomplete="current-password" name="current"${focus ? ' autofocus' : ''}></label>`

export function passkeyForm(ready) {
  return ready ? modal('Set up passkey', '<p>Your password is correct. Your device now asks where to save the passkey.</p>', 'Create passkey')
    : modal('Set up passkey', `<p>Enter your password first. Worktime uses it to give the passkey access to your data.</p>
      ${lockAccount}${currentPassword('Password')}${show}`, 'Continue')
}

const projectField = (value, names) => `<label>Project (optional)<input name="project" type="text" list="projects" autocomplete="off" spellcheck="false" translate="no" maxlength="${maxProject}" value="${escape(value)}"></label>
    <datalist id="projects">${names.map(name => `<option value="${escape(name)}"></option>`).join('')}</datalist>`

export function projectForm({ project = '' }, entries) {
  return modal('Project for this shift', `<p>The whole shift belongs to this project. To switch projects during the day, clock out and clock in again.</p>
    ${projectField(project, projectNames(entries))}`, 'Save')
}

export function renameForm(name, count) {
  return modal('Rename project', `<p>This changes ${count}. Use the name of another project to merge them, or leave the field empty to remove the project from its shifts.</p>
    ${projectField(name, [])}`, 'Rename')
}

export function reportForm(label, name, projects) {
  return modal('Download report', `<p>${label}. Completed shifts only. The PDF is not encrypted.</p>
    <label>Your name (optional)<input name="name" type="text" autocomplete="name" spellcheck="false" maxlength="100" value="${escape(name)}"></label>
    ${projects.length ? `<label>Project<select name="project"><option value="all">All projects</option>${projects.map((project, i) =>
      `<option value="${i}" translate="no">${escape(project)}</option>`).join('')}<option value="none">No project</option></select></label>` : ''}
    <label class="switch">Include notes<input type="checkbox" name="notes"></label>`, 'Download PDF')
}

export function hoursForm() {
  return modal('When do the new hours apply?', `<p>Your new hours change the targets and flex balance. Choose <b>From today</b> to keep earlier days as they are.</p>`,
    'From today', false, action('hours-all', 'CalendarDays', 'All days'))
}

export function lockForm(mode, stored = false) {
  if (mode === 'remove') {
    return modal('Turn off app lock?', `<p>Your data will be stored without encryption in this browser.</p>
      ${lockAccount}${currentPassword('Current password')}${show}`, 'Turn off', true)
  }
  if (mode === 'change') {
    return modal('Change password', `${stored ? '<p>This also removes your passkey. Set it up again afterwards.</p>' : ''}` + lockAccount + currentPassword('Current password') + newPassword('New password'), 'Change password')
  }
  return modal('Turn on app lock', `<p>Choose at least 12 characters and keep the password somewhere safe. <b>Worktime cannot reset it.</b> Back up your data first.</p>
    <button type="button" data-action="json">Back up current data</button>
    ${lockAccount}${newPassword('Password')}`, 'Turn on')
}

export function restoreLockForm() {
  return modal('Protect restored data', `<p>Choose an app lock password for this browser. Keep it separate from the backup password. Worktime cannot reset it.</p>
    ${lockAccount}${newPassword('App lock password')}`, 'Encrypt and replace all', true)
}

export function eraseForm(shifts) {
  return modal('Erase all data?', `<p>This permanently removes ${shifts ? '<b>' + shifts + '</b>' : 'all shifts'}, any active timer, your settings and app lock from this browser. <b>You cannot undo this.</b> Only a backup can bring the data back.</p>
    ${shifts ? '<button type="button" data-action="json">Back up current data</button>' : ''}
    <label>Type ERASE to confirm<input type="text" name="confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" required></label>`, 'Erase everything', true)
}

export function damagedScreen() {
  return `<section class="panel unlock" id="damaged">
    <h1>Worktime could not read your data</h1>
    <p>The data stored in this browser is damaged. Download a copy first, then erase it and restore your latest backup.</p>
    <div class="buttons">${action('raw', 'Download', 'Download a copy')}</div>
    <div class="tools">${tool('erase', 'Erase all data')}</div>
  </section>`
}

export function lockScreen(passkey) {
  return `<form class="panel unlock" id="unlock">
    <h1>${icon('LockKeyhole', 26)} Worktime is locked</h1>
    <p>${passkey ? 'Use your passkey or enter your password' : 'Enter your password'} to open your time log. An active timer keeps counting.</p>
    ${passkey ? action('passkey-use', 'Fingerprint', 'Unlock with Face ID or fingerprint', 'primary wide') : ''}
    ${lockAccount}${currentPassword('Password', !passkey)}
    <div class="error" role="alert"></div>
    <div class="recovery" hidden>
      <p>Save a copy of the damaged encrypted record before erasing. Keep it private. This file is for recovery and cannot be imported as a backup.</p>
      ${action('raw', 'Download', 'Download damaged copy')}
    </div>
    <div class="buttons"><button class="${passkey ? '' : 'primary'}">${icon('LockKeyholeOpen')} Unlock</button></div>
    <div class="tools">${show}${tool('erase', 'Forgot your password?')}</div>
  </form>`
}

export function passwordForm(create) {
  const hint = create
    ? 'Choose at least 12 characters. Keep the password somewhere safe. Worktime cannot recover it.'
    : 'Enter the password used to create this backup. You can review the number of shifts before restoring.'
  const body = `<p>${hint}</p>${account('Worktime backup')}
    ${create ? newPassword('Backup password') + tool('plain', 'Download without encryption') : `<label>Backup password<input ${secret}
      autocomplete="current-password" name="password" autofocus></label>${show}`}`
  return modal(create ? 'Back up your data' : 'Unlock backup', body, create ? 'Encrypt and save' : 'Unlock')
}

export function editor(entry, date, now, { settings, entries }) {
  const end = entry?.end ?? Math.min(+new Date(dateKey(date) + 'T17:00'), Math.floor(now / minute) * minute)
  const start = entry?.start ?? Math.max(date, Math.min(+new Date(dateKey(date) + 'T08:00'), end - hour))
  const rest = entry ? Math.floor(measure(entry, now).rest / minute) : 0
  const fields = `<fieldset>
      <label>Start date<span class="field"><input type="date" min="1970-01-01" name="startDate" required value="${dateKey(start)}" max="${dateKey(now)}"></span></label>
      <label>End date<span class="field"><input type="date" min="1970-01-01" name="endDate" required value="${dateKey(end)}" max="${dateKey(now)}"></span></label>
    </fieldset>
    <fieldset>
      <label>Start<span class="field"><input type="time" name="start" required value="${clock(start)}"></span></label>
      <label>End<span class="field"><input type="time" name="end" required value="${clock(end)}"></span></label>
    </fieldset>
    <label>Break (minutes)<input type="number" name="rest" required min="0" value="${rest}"></label>
    ${settings.autoLunch ? '<p>Automatic lunch deduction is on. Enter only breaks you have already taken.</p>' : ''}
    ${projectField(entry ? entry.project ?? '' : projectNames(entries)[0] ?? '', projectNames(entries))}
    <label>Note (optional)<input name="note" type="text" autocomplete="off" spellcheck="false" translate="no" maxlength="${maxNote}" value="${escape(entry?.note ?? '')}"></label>
    ${entry ? action('delete','Trash2','Delete shift','remove') : ''}`
  return modal(entry ? 'Edit shift' : 'Add time', fields, 'Save shift')
}
