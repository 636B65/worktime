import { keepStorage, read, write } from './storage.js'
import { clock, dateKey, dayStart, ledger, minute, newId, period, punch, timer, validate } from './time.js'
import { decryptBackup, encryptBackup, isEncrypted } from './backup.js'
import { checkLogSize, checkSize, exportCsv, importBackup, importCsv, maxBreaks, maxEntries, validateBackup, validSettings } from './transfer.js'
import { editor, modal, nav, passwordForm, view } from './views.js'

const main = document.querySelector('main')
const menu = document.querySelector('nav')
const dialog = document.querySelector('dialog')
const toast = document.querySelector('#toast')
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('worktime') : null
// The only Trusted Types policy the page's CSP allows. Escape user data in views.js.
const html = globalThis.trustedTypes?.createPolicy('worktime', { createHTML: text => text }) ??
  { createHTML: text => text }
const routeNames = ['overview', 'reports', 'log', 'settings', 'about']
const periodTypes = ['week', 'month', 'year']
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
  main.innerHTML = html.createHTML(view(state, days, now, page))
}

function navigate() {
  toast.textContent = ''
  // Use our own constants so text from the URL never reaches the HTML.
  const [hashRoute, hashType] = location.hash.slice(1).split('/')
  const route = routeNames.find(name => name === hashRoute) ?? 'overview'
  const type = route === 'log' ? 'month'
    : route === 'reports' ? periodTypes.find(name => name === hashType) ?? 'week' : 'week'
  const canonical = '#' + route + (route === 'reports' ? '/' + type : '')
  if (location.hash && location.hash !== canonical) history.replaceState(null, '', canonical)
  page = { route, type, anchor: Date.now() }
  dialog.close()
  menu.innerHTML = html.createHTML(nav(route))
  render()
  window.scrollTo(0, 0)
}

async function save(changes, message) {
  state = await write({ ...state, ...changes })
  channel?.postMessage(state.revision)
  keepStorage()
  dialog.close()
  render()
  if (message) notify(message)
}

function openModal(content, submit) {
  toast.textContent = ''
  dialog.innerHTML = html.createHTML(content)
  onSubmit = submit
  if (!dialog.open) dialog.showModal()
  else dialog.querySelector('[autofocus], .primary')?.focus()
}

dialog.addEventListener('close', () => {
  if (!dialog.open) {
    dialog.replaceChildren()
    onSubmit = null
    editing = null
  }
})

function requireShiftSpace() {
  if (state.entries.length >= maxEntries) throw Error('A time log can contain up to 20,000 shifts.')
}

function edit(entry, date) {
  if (!entry) requireShiftSpace()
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
    checkLogSize(entries)
    page.anchor = updated.start
    await save({ entries }, 'Shift saved')
  })
  const {startDate, endDate} = dialog.querySelector('form').elements
  startDate.onchange = () => {
    endDate.value = startDate.value
    endDate.setCustomValidity('')
  }
}

function snapshot() {
  const { entries, settings, version } = state
  return JSON.stringify({ version, settings, entries })
}

function download(text, extension) {
  const type = extension === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'
  const blob = new Blob([text], {type})
  checkSize(blob.size)
  const link = document.createElement('a')
  link.download = `worktime-${dateKey(Date.now())}.${extension}`
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function startBackup() {
  openModal(passwordForm(true), async form => {
    const {password, confirm} = form.elements
    if (password.value !== confirm.value) throw Error('The passwords do not match.')
    const encrypted = await encryptBackup(snapshot(), password.value)
    if (!form.isConnected || !dialog.open) return
    download(encrypted, 'encrypted.json')
    dialog.close()
  })
}

function shiftCount(count) {
  return count + (count === 1 ? ' shift' : ' shifts')
}

function requireRevision(revision) {
  if (state.revision !== revision) throw Error('Your shifts changed during import. Select the file again.')
}

async function loadFile(input) {
  const file = input.files[0]
  if (!file) return
  checkSize(file.size)
  const revision = state.revision
  const text = await file.text()
  if (!input.isConnected || dialog.open) return
  requireRevision(revision)
  if (input.accept === '.csv') {
    confirmImport({entries: importCsv(text, state.entries, Date.now())}, false, revision)
    return
  }
  const parsed = JSON.parse(text)
  if (!isEncrypted(parsed)) {
    confirmImport(validateBackup(parsed, Date.now()), true, revision)
    return
  }
  openModal(passwordForm(false), async form => {
    const plain = await decryptBackup(parsed, form.elements.password.value)
    if (!form.isConnected || !dialog.open) return
    requireRevision(revision)
    confirmImport(importBackup(plain, Date.now()), true, revision)
  })
}

function confirmImport(data, json, revision) {
  const count = data.entries.length
  const title = json ? 'Restore backup?' : 'Import shifts?'
  const body = json ?
    `<p>This backup contains ${shiftCount(count)}. Restoring it will replace your ${shiftCount(state.entries.length)}, settings and any active timer.</p>
    <button type="button" data-action="json">Back up current data</button>` :
    `<p>Add ${shiftCount(count)} to your time log? Your existing shifts and settings will stay the same.</p>`
  openModal(modal(title, body, json ? 'Replace all' : 'Import', json), () => {
    requireRevision(revision)
    return save(json ? data : { entries: [...state.entries, ...data.entries] }, json ? 'Backup restored' : 'Shifts imported')
  })
}

// Keep validation messages in English even if the device uses another language.
document.addEventListener('invalid', event => {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const issue = input.validity
  const message = issue.rangeUnderflow ? 'Minimum value: ' + input.min
    : issue.rangeOverflow ? 'Maximum value: ' + input.max
    : issue.tooShort ? 'Use at least ' + input.minLength + ' characters.'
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
      case 'start': case 'pause': case 'resume': case 'stop': {
        if (action === 'start') requireShiftSpace()
        if (action === 'pause' && state.entries.find(e => e.end == null)?.breaks.length >= maxBreaks) {
          throw Error('A shift can contain up to 256 breaks.')
        }
        button.disabled = true
        page.anchor = now
        const entries = punch(state.entries, action, now, newId())
        if (action === 'start' || action === 'pause') checkLogSize(entries)
        await save({ entries }, action === 'stop' ? 'Shift saved' : '')
        break
      }
      case 'add': edit(null, date ? Number(date) : dayStart(now)); break
      case 'edit': edit(state.entries.find(e => e.id === id)); break
      case 'delete':
        openModal(modal('Delete shift?', '<p>This will remove the shift from your time log and all reports.</p>', 'Delete', true),
          () => save({entries: state.entries.filter(e => e.id !== editing.id)}, 'Shift deleted'))
        break
      case 'close': dialog.close(); break
      case 'json': startBackup(); break
      case 'plain':
        download(snapshot(), 'json')
        dialog.close()
        break
      case 'csv': download(exportCsv(state, now), 'csv'); break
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
  if (page.route === 'settings' || page.route === 'about') return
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
