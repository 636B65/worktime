import { readFileSync } from 'node:fs'
import { expect, test as base } from '@playwright/test'

// Every test starts here and time moves on as usual, so results never depend on when they run.
export const now = +new Date('2026-03-18T09:00:00Z') // Wednesday, 10:00 in Paris.

// Fails a test when any page throws or logs an error, such as a blocked script.
export const test = base.extend({
  problems: [async ({ context }, use) => {
    await context.clock.install({ time: now })
    const problems = []
    context.on('weberror', error => problems.push(error.error().message))
    context.on('console', message => { if (message.type() === 'error') problems.push(message.text()) })
    await use(problems)
    expect(problems).toEqual([])
  }, { auto: true }],
})
export { expect }

export const password = 'A café beside the river'
export const hour = 3_600_000
export const oldSettings = { dailyHours: 8, autoLunch: false, lunchMinutes: 30, lunchAfter: 5 }
export const settings = {
  schedule: [{ from: '', week: [480, 480, 480, 480, 480, 0, 0] }], autoLunch: false, lunchMinutes: 30, lunchAfter: 5, balanceFrom: '', balanceMinutes: 0,
}

export const button = (page, action) => page.locator(`[data-action="${action}"]`)
export const dialog = page => page.locator('dialog')
export const submit = page => dialog(page).locator('.primary').click()

// Changing only the hash keeps the app running, so an unlocked time log stays open.
export async function visit(page, route) {
  await page.goto('./#' + route)
  await expect(page.locator(`nav a[href="#${route.split('/')[0]}"][aria-current]`)).toBeVisible()
}

export async function clockIn(page) {
  await page.goto('./')
  await button(page, 'start').click()
  await expect(button(page, 'stop')).toBeVisible()
}

export async function turnOnLock(page, text = password) {
  await visit(page, 'settings')
  await button(page, 'lock-on').click()
  await dialog(page).locator('[name=password]').fill(text)
  await dialog(page).locator('[name=confirm]').fill(text)
  await submit(page)
  await expect(button(page, 'lock-now')).toBeVisible()
  // WebKit can render the new settings before the close event clears the old form.
  await expect(dialog(page).locator('form')).toHaveCount(0)
}

export async function unlock(page, text = password) {
  await page.locator('#unlock [name=current]').fill(text)
  await page.locator('#unlock .buttons button').click()
}

export const locked = page => expect(page.locator('#unlock')).toBeVisible()

export async function download(page, start) {
  const [file] = await Promise.all([page.waitForEvent('download'), start()])
  return { name: file.suggestedFilename(), data: readFileSync(await file.path()) }
}

export async function restore(page, data) {
  await visit(page, 'settings')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'restore').click()])
  await chooser.setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
  await expect(dialog(page)).toContainText('Restore backup?')
  const plain = await dialog(page).locator('[name=protection]').count()
  if (plain) {
    await dialog(page).locator('[name=protection]').selectOption('plain')
    await submit(page)
    await expect(dialog(page)).toContainText('Store without encryption?')
  }
  await submit(page)
  await expect(page.locator('#toast')).toHaveText('Backup restored')
}

// Reads or replaces the stored record without going through the app.
export const stored = page => page.evaluate(() => new Promise(resolve => {
  indexedDB.open('worktime').onsuccess = ({ target: { result: db } }) => {
    const request = db.transaction('local').objectStore('local').get('state')
    request.onsuccess = () => {
      db.close()
      const { entries, revision, keys, sealed } = request.result
      resolve({ entries, revision, sealed, names: Object.keys(request.result).sort(), methods: Object.keys(keys ?? {}).sort() })
    }
  }
}))

export const store = (page, value) => page.evaluate(value => new Promise(resolve => {
  indexedDB.open('worktime').onsuccess = ({ target: { result: db } }) => {
    const change = db.transaction('local', 'readwrite')
    change.objectStore('local').put(value, 'state')
    change.oncomplete = () => { db.close(); resolve() }
  }
}), value)

export const shift = (start, hours, extra) => ({ id: 's' + start, start, end: start + hours * hour, breaks: [], note: '', ...extra })
