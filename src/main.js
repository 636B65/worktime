import {
  addPasskey, checkPassword, DamagedData, erase, forgetKey, isProtected, keepStorage, load, NewerData, protect, read,
  removePasskey, storedPasskey, unlock, unlockWithPasskey, unprotect, write
} from './storage.js'
import {
  changeWeek, clock, dateKey, dayStart, ledger, minute, newId, period, projectName, projectNames, punch, timer, validate, weekOn
} from './time.js'
import { createPasskey, forgetPasskey, passkeysAvailable, usePasskey } from './passkey.js'
import { timeReport } from './report.js'
import { suggestPassword } from './password.js'
import { decryptBackup, encryptBackup, isEncrypted, recoveryCopy } from './backup.js'
import { isSealed } from './lock.js'
import { checkLogSize, checkSize, exportCsv, importBackup, importCsv, maxBreaks, maxEntries, validateBackup, validSettings, validWeek } from './transfer.js'
import {
  damagedScreen, editor, eraseForm, hoursForm, lockForm, lockScreen, modal, nav, passkeyForm, passwordForm, periodName, projectForm, renameForm, reportForm, restoreLockForm, view
} from './views.js'

const main = document.querySelector('main')
const menu = document.querySelector('nav')
const dialog = document.querySelector('dialog')
const toast = document.querySelector('#toast')
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('worktime') : null
// The only Trusted Types policy the page's CSP allows. Escape user data in views.js.
const rules = {
  createHTML: text => text,
  createScriptURL: url => {
    if (url !== './sw.js') throw TypeError('Unexpected script')
    return url
  },
}
const html = globalThis.trustedTypes?.createPolicy('worktime', rules) ?? rules
const routeNames = ['overview', 'reports', 'log', 'settings', 'about']
const periodTypes = ['week', 'month', 'year']
const day = 24 * 60 * minute
// The state is null while the app is locked.
let state = null
let page, lastRender, onSubmit, editing, noticeTimeout, installPrompt
let lastActive = Date.now()
let allDays = null

function notify(message) {
  toast.textContent = message
  clearTimeout(noticeTimeout)
  noticeTimeout = setTimeout(() => { toast.textContent = '' }, 4500)
}

function fail(error) {
  const recovery = main.querySelector('#unlock .recovery')
  if (recovery && error instanceof DamagedData) recovery.hidden = false
  // Only errors thrown by Worktime have messages meant for people.
  const message = error instanceof DOMException ? 'Could not save your changes. Check the available space and storage permissions in your browser.'
    : error.constructor === Error || error instanceof DamagedData || error instanceof NewerData ? error.message : 'Something went wrong. Check the file or reload the page.'
  const place = (dialog.open ? dialog : main).querySelector('.error')
  if (place) place.textContent = message
  else notify(message)
}

function render() {
  const shown = state ? page.route : ''
  if (menu.dataset.route !== shown) {
    menu.innerHTML = html.createHTML(shown && nav(shown))
    menu.dataset.route = shown
  }
  if (!state) {
    if (!main.querySelector('#unlock')) main.innerHTML = html.createHTML(lockScreen(storedPasskey()))
    return
  }
  const now = Date.now()
  lastRender = now
  const days = ledger(state.entries, state.settings, now)
  main.innerHTML = html.createHTML(view(state, days, now, page, {
    locked: isProtected(), theme: currentTheme(), passkey: { available: passkeysAvailable(), stored: storedPasskey() },
    install: { installed: matchMedia('(display-mode: standalone)').matches, prompt: installPrompt },
  }))
}

// Kept outside the time log so the lock screen can use it. It is not part of backups.
const currentTheme = () => document.documentElement.dataset.theme ?? 'auto'

function setTheme(theme) {
  if (theme === 'auto') localStorage.removeItem('worktime-theme')
  else localStorage.setItem('worktime-theme', theme)
  window.dispatchEvent(new Event('worktime-theme'))
  // Update in place to keep unsaved settings.
  for (const button of main.querySelectorAll('[data-action="theme"]')) {
    button.setAttribute('aria-pressed', button.dataset.id === theme)
  }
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
  render()
  window.scrollTo(0, 0)
}

async function save(changes, message, store = write) {
  // Only edits to fields in snapshot() make a confirmed backup stale.
  if (changes.entries || changes.settings) changes = { backupPending: true, ...changes }
  const saved = await store({ ...state, ...changes })
  channel?.postMessage('changed')
  keepStorage()
  // The app may have locked while saving.
  if (!saved) return sync()
  state = saved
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

// Remove the key, the records and everything on screen that shows them.
function lock() {
  forgetKey()
  state = null
  onSubmit = null
  allDays = null
  editing = null
  dialog.close()
  dialog.replaceChildren()
  toast.textContent = ''
  render()
}

function lockWhenIdle() {
  if (state && isProtected() && Date.now() - lastActive >= (state.lockMinutes ?? 15) * minute) lock()
}

function setUpLock(change) {
  const passkey = storedPasskey()
  openModal(lockForm(change ? 'change' : 'create', passkey), async form => {
    const { current, password, confirm } = form.elements
    if (password.value !== confirm.value) throw Error('The passwords do not match.')
    if (change) await checkPassword(current.value)
    if (!form.isConnected || !dialog.open) return
    await save({}, change ? 'Password changed' : 'App lock is on', value => protect(value, password.value))
    if (passkey) forgetPasskey(passkey.credential)
  })
}

// Ask for the password first. Browsers only open the passkey dialog shortly after a click.
function setUpPasskey() {
  openModal(passkeyForm(false), async form => {
    const access = await checkPassword(form.elements.current.value)
    if (!form.isConnected || !dialog.open) return
    let created
    openModal(passkeyForm(true), async () => {
      created ??= await createPasskey()
      const secret = created.secret ?? await usePasskey(created)
      if (!dialog.open) return
      await save({}, 'Passkey is set up', value => addPasskey(value, access, { ...created, secret }))
      access.raw.fill(0)
    })
  })
}

function opened(value) {
  lastActive = Date.now()
  state = value
  page.anchor = lastActive
  render()
}

function removeLock() {
  openModal(lockForm('remove'), async form => {
    await checkPassword(form.elements.current.value)
    if (!form.isConnected || !dialog.open) return
    const passkey = storedPasskey()
    await save({}, 'App lock is off', unprotect)
    if (passkey) forgetPasskey(passkey.credential)
  })
}

function confirmErase() {
  // The number of shifts is unknown while the app is locked.
  openModal(eraseForm(state && shiftCount(state.entries.length)), async form => {
    if (form.elements.confirm.value.trim().toUpperCase() !== 'ERASE') throw Error('Type ERASE to confirm.')
    const passkey = storedPasskey()
    state = await erase()
    channel?.postMessage('changed')
    if (passkey) forgetPasskey(passkey.credential)
    // The app never started if the stored data was damaged.
    if (main.querySelector('#damaged')) return location.reload()
    page.anchor = Date.now()
    dialog.close()
    render()
    setTheme('auto')
    notify('All data erased')
  })
}

// Store no empty name, so shifts without a project look the same as in older backups.
function setProject(entry, text) {
  const name = projectName(text, projectNames(state.entries))
  if (name) entry.project = name
  else delete entry.project
}

function chooseProject() {
  const running = state.entries.find(e => e.end === null)
  openModal(projectForm(running, state.entries), async form => {
    const updated = { ...running }
    setProject(updated, form.elements.project.value)
    const entries = state.entries.map(e => e.id === updated.id ? updated : e)
    checkLogSize(entries)
    await save({ entries })
  })
}

function renameProject(name) {
  const count = state.entries.filter(e => e.project === name).length
  openModal(renameForm(name, shiftCount(count)), async form => {
    // A different spelling of the same name is a real change, so leave the old one out.
    const next = projectName(form.elements.project.value, projectNames(state.entries).filter(other => other !== name))
    const entries = state.entries.map(({ project, ...e }) => {
      const kept = project === name ? next : project
      return kept ? { ...e, project: kept } : e
    })
    checkLogSize(entries)
    await save({ entries }, next ? 'Project renamed' : 'Project removed')
  })
}

function startReport() {
  const range = period(page.anchor, page.type)
  const label = periodName(page.type, range)
  const projects = projectNames(state.entries)
  openModal(reportForm(label, state.reportName ?? '', projects), async form => {
    const { name, project, notes } = form.elements
    const choice = project?.value ?? 'all'
    const { pdf, complete } = timeReport({
      entries: state.entries, settings: state.settings, range, label, name: name.value.trim(), notes: notes.checked, now: Date.now(),
      project: choice === 'all' ? null : choice === 'none' ? '' : projects[choice],
    })
    // The writer only produces single-byte characters.
    download(Uint8Array.from(pdf, char => char.charCodeAt(0)), 'pdf', `worktime-${dateKey(range.from)}`)
    dialog.close()
    if (name.value.trim() !== (state.reportName ?? '')) await save({ reportName: name.value.trim() })
    notify(complete ? 'Report downloaded' : 'Report downloaded. Some characters are not available in the PDF.')
  })
}

function saveSettings(form) {
  const fields = form.elements
  const week = Array.from({ length: 7 }, (_, i) => Math.round(fields['day' + i].valueAsNumber * 60))
  const settings = {
    ...state.settings, autoLunch: fields.autoLunch.checked,
    lunchMinutes: fields.lunchMinutes.valueAsNumber, lunchAfter: fields.lunchAfter.valueAsNumber,
    balanceFrom: fields.balanceFrom.value, balanceMinutes: Math.round(fields.opening.valueAsNumber * 60),
  }
  if (!validWeek(week) || !validSettings(settings)) throw Error('Check your hours, flex balance and lunch settings.')
  const store = from => {
    const updated = { ...settings, schedule: changeWeek(settings.schedule, week, from) }
    if (!validSettings(updated)) throw Error('You have changed your hours too many times. Choose All days.')
    return save({ settings: updated }, 'Settings saved')
  }
  const today = dateKey(Date.now())
  if (weekOn(Date.now(), settings).join() === week.join()) return save({ settings }, 'Settings saved')
  // Without earlier shifts there is nothing to keep.
  if (!state.entries.some(e => dateKey(e.start) < today)) return store('')
  openModal(hoursForm(), () => store(today))
  allDays = () => store('')
}

function requireShiftSpace() {
  if (state.entries.length >= maxEntries) throw Error('A time log can contain up to 20,000 shifts.')
}

function edit(entry, date) {
  if (!entry) requireShiftSpace()
  editing = entry
  openModal(editor(entry, date, Date.now(), state), async form => {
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
    setProject(updated, values.get('project'))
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

// A browser can decline a download without notifying the page.
function requestBackup(content, extension, revision) {
  requireRevision(revision)
  const filename = download(content, extension)
  openModal(modal('Did you save the backup?', `<p>Check your downloads for <b>${filename}</b>. Confirm only after the file has finished saving.</p>
    <p>If you cancelled or cannot find the file, choose Cancel. Your backup reminder will stay unchanged.</p>`, 'I saved the file'), () => {
    requireRevision(revision)
    const now = Date.now()
    return save({ confirmedAt: now, backupPending: false, remindAt: now + 30 * day }, 'Backup confirmed')
  })
}

function showPasswords(form, visible) {
  for (const input of form.querySelectorAll('[autocomplete$="-password"]')) {
    input.type = visible ? 'text' : 'password'
  }
  const button = form.querySelector('[data-action="show"]')
  if (button) button.textContent = visible ? 'Hide password' : 'Show password'
}

function download(content, extension, name = `worktime-${dateKey(Date.now())}`) {
  const type = { csv: 'text/csv;charset=utf-8', pdf: 'application/pdf' }[extension] ?? 'application/json'
  const blob = new Blob([content], {type})
  checkSize(blob.size)
  const link = document.createElement('a')
  link.download = `${name}.${extension}`
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  return link.download
}

function startBackup() {
  openModal(passwordForm(true), async form => {
    const {password, confirm} = form.elements
    if (password.value !== confirm.value) throw Error('The passwords do not match.')
    const revision = state.revision
    const encrypted = await encryptBackup(snapshot(), password.value)
    if (!form.isConnected || !dialog.open) return
    requestBackup(encrypted, 'encrypted.json', revision)
  })
}

function shiftCount(count) {
  return count + (count === 1 ? ' shift' : ' shifts')
}

function requireRevision(revision) {
  if (state?.revision !== revision) throw Error('Your data changed. Start again with the latest version.')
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
    confirmImport(importBackup(plain, Date.now()), true, revision, true)
  })
}

function confirmImport(data, json, revision, encrypted = false) {
  const count = data.entries.length
  if (!json) {
    const body = `<p>Add ${shiftCount(count)} to your time log? Your existing shifts and settings will stay the same.</p>`
    return openModal(modal('Import shifts?', body, 'Import'), () => {
      requireRevision(revision)
      return save({ entries: [...state.entries, ...data.entries] }, 'Shifts imported')
    })
  }
  const locked = isProtected()
  const protection = locked ? '<p>App lock is on. Your restored data will stay encrypted with your current app lock.</p>' :
    `<p><b>App lock is off.</b> Anyone using this browser profile can read unencrypted shifts. A backup password only protects the file.</p>
    <label>Local storage<select name="protection" required>
      <option value="lock">Set up app lock</option>
      <option value="plain"${encrypted ? '' : ' selected'}>Store without encryption</option>
    </select></label>`
  const body = `<p>This backup contains ${shiftCount(count)}. Restoring it will replace your ${shiftCount(state.entries.length)}, settings and any active timer.</p>
    <button type="button" data-action="json">Back up current data</button>${protection}`
  function restore(store) {
    requireRevision(revision)
    const now = Date.now()
    return save({ ...data, restoredAt: now, backupPending: false, remindAt: now + 30 * day }, 'Backup restored', store)
  }
  openModal(modal('Restore backup?', body, locked ? 'Replace all' : 'Continue', true), form => {
    requireRevision(revision)
    if (locked) return restore()
    if (form.elements.protection.value === 'plain') {
      return openModal(modal('Store without encryption?', '<p>Your restored time log will be readable by anyone using this browser profile.</p>', 'Replace without encryption', true), () => restore())
    }
    openModal(restoreLockForm(), form => {
      const { password, confirm } = form.elements
      if (password.value !== confirm.value) throw Error('The passwords do not match.')
      // Encrypt before the first write, including on an empty profile.
      return restore(value => protect(value, password.value))
    })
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
  if (input.name === 'autoLunch') input.form.querySelector('#lunch').disabled = !input.checked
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
      case 'lock-on': setUpLock(false); break
      case 'lock-change': setUpLock(true); break
      case 'lock-off': removeLock(); break
      case 'lock-now':
        channel?.postMessage('lock')
        lock()
        break
      case 'erase': confirmErase(); break
      case 'passkey-on': setUpPasskey(); break
      case 'passkey-off': {
        const { credential } = storedPasskey()
        await save({}, 'Passkey removed', removePasskey)
        forgetPasskey(credential)
        break
      }
      case 'passkey-use':
        button.disabled = true
        opened(await unlockWithPasskey(await usePasskey(storedPasskey())))
        break
      case 'project': chooseProject(); break
      case 'rename': renameProject(id); break
      case 'report': startReport(); break
      case 'hours-all': await allDays(); break
      case 'install': {
        const prompt = installPrompt
        installPrompt = null
        await prompt?.prompt()
        render()
        break
      }
      case 'lock-after':
        await save({ lockMinutes: Number(id) })
        main.querySelector(`[data-action="lock-after"][data-id="${id}"]`)?.focus({ preventScroll: true })
        break
      case 'later': await save({ remindAt: now + 7 * day }); break
      case 'show': showPasswords(button.form, button.form.querySelector('[type="password"]') !== null); break
      case 'suggest': {
        const { password, confirm } = button.form.elements
        password.value = confirm.value = suggestPassword()
        password.setCustomValidity('')
        confirm.setCustomValidity('')
        showPasswords(button.form, true)
        button.form.querySelector('.error').textContent = ''
        password.select()
        break
      }
      case 'theme': setTheme(id); break
      case 'plain':
        requestBackup(snapshot(), 'json', state.revision)
        break
      case 'raw': {
        const record = await load()
        if (isSealed(record) !== Boolean(main.querySelector('#unlock'))) throw Error('Stored data changed. Reload the page.')
        download(recoveryCopy(record), 'damaged.json')
        break
      }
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
  // Browsers may remember what was typed in visible text fields.
  showPasswords(form, false)
  try {
    if (form.id === 'modal') await onSubmit(form)
    if (form.id === 'unlock') opened(await unlock(form.elements.current.value))
    if (form.id === 'settings') await saveSettings(form)
  } catch (error) { fail(error) }
  finally { if (button) button.disabled = false }
})

function tick() {
  if (!state) return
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
  if (!stored) {
    if (state || !main.querySelector('#unlock')) lock()
    return
  }
  if (state?.revision !== stored.revision) {
    state = stored
    dialog.close()
    render()
    notify('Updated from another tab')
  }
  tick()
}

function start(value) {
  state = value
  navigate()
  window.addEventListener('hashchange', navigate)
  if (channel) channel.onmessage = ({ data }) => {
    if (data === 'lock' && state && isProtected()) return lock()
    // Stop an unlock that is in progress.
    if (data === 'lock' && !state) forgetKey()
    sync().catch(fail)
  }
  // Check before counting activity. A device waking from sleep must not skip the lock.
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    document.addEventListener(type, () => {
      lockWhenIdle()
      lastActive = Date.now()
    }, { capture: true, passive: true })
  }
  document.addEventListener('visibilitychange', () => {
    lockWhenIdle()
    if (!document.hidden) sync().catch(fail)
  })
  // The browser may keep a closed page in memory and show it again.
  window.addEventListener('pagehide', () => {
    if (!state) forgetKey()
    else if (isProtected()) lock()
  })
  setInterval(() => {
    lockWhenIdle()
    if (!document.hidden) tick()
  }, 1000)
}

// Another site could place an invisible copy of the app under its own buttons.
if (window.top !== window.self) {
  main.innerHTML = html.createHTML('<p>Worktime cannot run inside another page. <a class="text-link" href="./" target="_top">Open Worktime</a></p>')
} else read().then(start).catch(error => {
  console.error(error)
  if (error instanceof DamagedData) main.innerHTML = html.createHTML(damagedScreen())
  else if (error instanceof NewerData) main.textContent = error.message
  else main.textContent = 'Could not open Worktime. Allow site storage in your browser and reload the page.'
})

// Chromium offers its own install dialog. Other browsers use the steps in the settings.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  installPrompt = event
})

// Keeps a copy of the app for offline use. It never stores shifts.
if (import.meta.env.PROD && window.top === window.self && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(html.createScriptURL('./sw.js')).catch(console.error)
}
