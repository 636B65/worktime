import './style.css'
import { read, write } from './storage.js'
import { clock, dateKey, dayStart, ledger, minute, newId, period, punch, timer, validate } from './time.js'
import { exportCsv, importBackup, importCsv, validSettings } from './transfer.js'
import { editor, modal, nav, view } from './views.js'

const main = document.querySelector('main')
const menu = document.querySelector('nav')
const dialog = document.querySelector('dialog')
const toast = document.querySelector('#toast')
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('worktime') : null
let state, page, lastRender, onSubmit, editing, noticeTimeout

function notify(message) {
  toast.textContent = message
  clearTimeout(noticeTimeout)
  noticeTimeout = setTimeout(() => { toast.textContent = '' }, 4500)
}

function fail(error) {
  const message = error instanceof DOMException ? 'Could not save your changes. Check the available space and storage permissions in your browser.' : error.message
  if (dialog.open) dialog.querySelector('.error').textContent = message
  else notify(message)
}

function render() {
  const now = Date.now()
  lastRender = now
  const days = ledger(state.entries, state.settings, now)
  main.innerHTML = view(state, days, now, page)
}

function navigate() {
  toast.textContent = ''
  let [route, type] = location.hash.slice(1).split('/')
  if (!['overview','reports','log','settings'].includes(route)) route = 'overview'
  if (route !== 'reports' || !['week','month','year'].includes(type)) {
    type = route === 'log' ? 'month' : 'week'
  }
  const canonical = '#' + route + (route === 'reports' ? '/' + type : '')
  if (location.hash && location.hash !== canonical) history.replaceState(null, '', canonical)
  page = { route, type, anchor: Date.now() }
  dialog.close()
  menu.innerHTML = nav(route)
  render()
  window.scrollTo(0, 0)
}

async function save(changes, message) {
  state = await write({ ...state, ...changes })
  channel?.postMessage(state.revision)
  dialog.close()
  render()
  if (message) notify(message)
}

function openModal(html, submit) {
  toast.textContent = ''
  dialog.innerHTML = html
  onSubmit = submit
  dialog.showModal()
}

function edit(entry, date) {
  editing = entry
  openModal(editor(entry, date, Date.now(), state.settings), async form => {
    const values = new FormData(form)
    const start = +new Date(values.get('startDate') + 'T' + values.get('start'))
    const end = +new Date(values.get('endDate') + 'T' + values.get('end'))
    const rest = Number(values.get('rest')) * minute
    // Keep exact seconds and break intervals when only editing a note.
    const unchanged = entry && ['startDate','start','endDate','end','rest'].every(name =>
      form.elements[name].value === form.elements[name].defaultValue)
    const updated = {
      ...(unchanged ? entry : { id: entry?.id ?? newId(), start, end, breaks: [], deduction: rest }),
      note: values.get('note').trim()
    }
    if (!unchanged && (dateKey(start) !== values.get('startDate') || dateKey(end) !== values.get('endDate') ||
        clock(start) !== values.get('start') || clock(end) !== values.get('end'))) {
      throw Error('This time does not exist in your time zone. Check the date and time.')
    }
    const error = validate(updated, state.entries, Date.now())
    if (error) throw Error(error)
    const entries = state.entries.filter(e => e.id !== updated.id)
    entries.push(updated)
    page.anchor = updated.start
    await save({ entries }, 'Shift saved')
  })
  const {startDate, endDate} = dialog.querySelector('form').elements
  startDate.onchange = () => {
    endDate.value = startDate.value
    endDate.setCustomValidity('')
  }
}

function download(json) {
  const { entries, settings, version } = state
  const text = json ? JSON.stringify({ version, settings, entries }, null, 2) : exportCsv(state, Date.now())
  const blob = new Blob([text], {type: json ? 'application/json' : 'text/csv;charset=utf-8'})
  const link = document.createElement('a')
  link.download = `worktime-${dateKey(Date.now())}.${json ? 'json' : 'csv'}`
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function shiftCount(count) {
  return count + (count === 1 ? ' shift' : ' shifts')
}

async function loadFile(input) {
  const file = input.files[0]
  if (!file) return
  const revision = state.revision
  const text = await file.text()
  if (state.revision !== revision) throw Error('Your shifts changed during import. Select the file again.')
  const json = input.accept === '.json'
  const now = Date.now()
  const data = json ? importBackup(text, now) : {entries: importCsv(text, state.entries, now)}
  const count = data.entries.length
  const title = json ? 'Restore backup?' : 'Import shifts?'
  const body = json ?
    `<p>This backup contains ${shiftCount(count)}. Restoring it will replace your ${shiftCount(state.entries.length)}, settings and any active timer.</p>
    <button type="button" data-action="json">Back up current data</button>` :
    `<p>Add ${shiftCount(count)} to your time log? Your existing shifts and settings will stay the same.</p>`
  openModal(modal(title, body, json ? 'Replace all' : 'Import', json), () =>
    save(json ? data : { entries: [...state.entries, ...data.entries] }, json ? 'Backup restored' : 'Shifts imported'))
}

// Keep validation messages in English even if the device uses another language.
document.addEventListener('invalid', event => {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const issue = input.validity
  const message = issue.rangeUnderflow ? 'Minimum value: ' + input.min
    : issue.rangeOverflow ? 'Maximum value: ' + input.max
    : issue.stepMismatch ? 'Use increments of ' + (input.step || '1') + '.'
    : 'Enter a valid ' + input.type + '.'
  input.setCustomValidity(message)
}, true)

document.addEventListener('input', event => {
  if (event.target instanceof HTMLInputElement) event.target.setCustomValidity('')
})

document.addEventListener('change', event => {
  const input = event.target
  if (input.name === 'autoLunch') input.form.querySelector('fieldset').disabled = !input.checked
  if (input.id === 'file') loadFile(input).catch(error =>
    fail(error instanceof SyntaxError ? Error('Could not read the file. Check its format.') : error))
})

document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]')
  if (!button) return
  const { action, date, id } = button.dataset
  const now = Date.now()
  try {
    switch (action) {
      case 'prev': case 'next': case 'today':
        page.anchor = action === 'today' ? now : period(page.anchor, page.type, action === 'prev' ? -1 : 1).from
        render()
        main.querySelector(`[data-action="${action}"]`)?.focus({preventScroll:true})
        break
      case 'start': case 'pause': case 'resume': case 'stop':
        button.disabled = true
        page.anchor = now
        await save({ entries: punch(state.entries, action, now, newId()) },
          action === 'stop' ? 'Shift saved' : '')
        break
      case 'add': edit(null, date ? Number(date) : dayStart(now)); break
      case 'edit': edit(state.entries.find(e => e.id === id)); break
      case 'delete':
        openModal(modal('Delete shift?', '<p>This will remove the shift from your time log and all reports.</p>', 'Delete', true),
          () => save({entries: state.entries.filter(e => e.id !== editing.id)}, 'Shift deleted'))
        break
      case 'close': dialog.close(); break
      case 'json': case 'csv': download(action === 'json'); break
      case 'import': case 'restore': {
        const input = document.querySelector('#file')
        input.accept = action === 'restore' ? '.json' : '.csv'
        input.value = ''
        input.click()
        break
      }
    }
  } catch (error) { button.disabled = false; fail(error) }
})

document.addEventListener('submit', async event => {
  event.preventDefault()
  const form = event.target
  const button = event.submitter
  if (button) button.disabled = true
  try {
    if (form.id === 'modal') await onSubmit(form)
    if (form.id === 'settings') {
      const fields = form.elements
      const settings = {
        dailyHours: fields.dailyHours.valueAsNumber, autoLunch: fields.autoLunch.checked,
        lunchMinutes: fields.lunchMinutes.valueAsNumber, lunchAfter: fields.lunchAfter.valueAsNumber
      }
      if (!validSettings(settings)) throw Error('Check your work target and lunch settings.')
      await save({settings}, 'Settings saved')
    }
  } catch (error) { fail(error) }
  finally { if (button) button.disabled = false }
})

function tick() {
  const now = Date.now()
  if (page.route === 'settings') return
  if (dayStart(now) !== dayStart(lastRender)) {
    if (dayStart(page.anchor) === dayStart(lastRender)) page.anchor = now
    render()
  }
  if (!state.entries.some(e => e.end === null)) return
  if (Math.floor(now / minute) !== Math.floor(lastRender / minute)) render()
  const display = main.querySelector('.timer')
  if (display) {
    const d = dayStart(now)
    const today = state.entries.filter(e => (e.end ?? now) >= d)
    display.textContent = timer(ledger(today, state.settings, now).get(d)?.work ?? 0)
  }
}

async function sync() {
  const stored = await read()
  if (state.revision !== stored.revision) {
    state = stored
    dialog.close()
    render()
    notify('Updated from another tab')
  }
  tick()
}

read().then(value => {
  state = value
  navigate()
  window.addEventListener('hashchange', navigate)
  if (channel) channel.onmessage = () => sync().catch(fail)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync().catch(fail)
  })
  setInterval(() => { if (!document.hidden) tick() }, 1000)
}).catch(error => {
  console.error(error)
  main.textContent = 'Could not open Worktime. Allow site storage in your browser and reload the page.'
})
