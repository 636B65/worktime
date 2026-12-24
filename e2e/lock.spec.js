import { button, clockIn, dialog, download, expect, hour, locked, now, oldSettings, password, shift, store, stored, submit, test, turnOnLock, unlock, visit } from './helpers.js'

const sealed = ['data', 'id', 'iv', 'keys', 'revision', 'sealed']

test('app lock encrypts, survives a reload and changes password', async ({ page }) => {
  await clockIn(page)
  await turnOnLock(page)
  expect((await stored(page)).names).toEqual(sealed)
  await visit(page, 'reports/year')
  await page.reload()
  await locked(page)
  await expect(page.locator('nav a')).toHaveCount(0)
  await unlock(page, 'wrong password')
  await expect(page.locator('.error')).toHaveText(/Could not unlock Worktime/)
  await unlock(page, password.normalize('NFD'))
  await expect(page.locator('.report.year')).toBeVisible()
  await visit(page, 'settings')
  const next = 'An entirely new password'
  await button(page, 'lock-change').click()
  await dialog(page).locator('[name=password]').fill(next)
  await dialog(page).locator('[name=confirm]').fill(next)
  await dialog(page).locator('[name=current]').fill('wrong')
  await submit(page)
  await expect(dialog(page)).toContainText('Could not unlock')
  await dialog(page).locator('[name=current]').fill(password)
  await submit(page)
  await expect(page.locator('#toast')).toHaveText('Password changed')
  await button(page, 'lock-now').click()
  await locked(page)
  await unlock(page)
  await expect(page.locator('.error')).toHaveText(/Could not unlock/)
  await unlock(page, next)
  await button(page, 'lock-off').click()
  await dialog(page).locator('[name=current]').fill(next)
  await submit(page)
  await expect(button(page, 'lock-on')).toBeVisible()
  expect((await stored(page)).entries).toHaveLength(1)
})

test('a time log locked by 0.6.0 opens and moves to the new format', async ({ page }) => {
  await page.goto('./')
  await expect(button(page, 'start')).toBeVisible()
  const weak = 'aaaaaaaaaaaa'
  const record = await page.evaluate(async ({ weak, content }) => {
    const bytes = text => new TextEncoder().encode(text)
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
    const material = await crypto.subtle.importKey('raw', bytes(weak), 'PBKDF2', false, ['deriveKey'])
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes('worktime-local:v1:40') }, key, bytes(JSON.stringify(content)))
    await new Promise(resolve => {
      indexedDB.open('worktime').onsuccess = ({ target: { result: db } }) => {
        const change = db.transaction('local', 'readwrite')
        change.objectStore('local').put({ sealed: 1, revision: 40, salt, iv, data }, 'state')
        change.oncomplete = () => { db.close(); resolve() }
      }
    })
  }, { weak, content: { version: 1, settings: { ...oldSettings, dailyHours: 6 }, lockMinutes: 60, entries: [shift(now - 3 * hour, 1, { note: 'Preserved' })] } })
  expect(record).toBeUndefined()
  await page.reload()
  await locked(page)
  await unlock(page, 'aaaaaaaaaaab')
  await expect(page.locator('.error')).toHaveText(/Could not unlock/)
  await unlock(page, weak)
  await expect(page.locator('.note')).toHaveText('Preserved')
  const after = await stored(page)
  expect(after).toMatchObject({ sealed: 2, revision: 41, methods: ['password'] })
  await page.reload()
  await unlock(page, weak)
  await visit(page, 'settings')
  await expect(page.locator('[name=day0]')).toHaveValue('6')
  await expect(page.locator('[data-action=lock-after][data-id="60"]')).toHaveAttribute('aria-pressed', 'true')
})

test('locking and unlocking reaches every tab', async ({ page, context }) => {
  await page.goto('./')
  const other = await context.newPage()
  await other.goto('./')
  await expect(button(other, 'start')).toBeVisible()
  await turnOnLock(page)
  await locked(other)
  await unlock(other)
  await button(other, 'start').click()
  await expect(page.locator('#toast')).toHaveText('Updated from another tab')
  await button(page, 'lock-now').click()
  await locked(other)
  await locked(page)
  // Locking also stops an unlock in progress.
  await other.locator('#unlock [name=current]').fill(password)
  await other.evaluate(() => {
    document.querySelector('#unlock .buttons button').click()
    new BroadcastChannel('worktime').postMessage('lock')
  })
  await expect(other.locator('.error')).toHaveText(/locked in another tab/)
  await locked(other)
})

test('the app locks after inactivity and removes what was on screen', async ({ page }) => {
  await page.goto('./')
  await turnOnLock(page)
  await visit(page, 'log')
  await button(page, 'add').first().click()
  await dialog(page).locator('[name=note]').fill('Unsubmitted client note 427')
  await page.clock.runFor(14 * 60_000)
  await expect(dialog(page)).toBeVisible()
  await page.clock.runFor(61_000)
  await locked(page)
  await expect(dialog(page)).toBeHidden()
  expect(await page.content()).not.toContain('Unsubmitted client note 427')
})

test('easy passwords are rejected and suggestions are accepted', async ({ page }) => {
  await visit(page, 'settings')
  await button(page, 'lock-on').click()
  const first = dialog(page).locator('[name=password]')
  await first.fill('aaaaaaaaaaaa')
  await dialog(page).locator('[name=confirm]').fill('aaaaaaaaaaaa')
  await submit(page)
  await expect(dialog(page)).toContainText('easy to guess')
  await button(page, 'suggest').click()
  await expect(dialog(page).locator('.error')).toBeEmpty()
  await expect(first).toHaveAttribute('type', 'text')
  expect(await first.inputValue()).toMatch(/^(\w{4}-){4}\w{4}$/)
  await submit(page)
  await expect(button(page, 'lock-now')).toBeVisible()
})

test('leaving the page locks it, also when going back', async ({ page }) => {
  await page.goto('./')
  await turnOnLock(page)
  await page.goto('./licenses.html')
  await page.goBack()
  await locked(page)
})

test('damaged encrypted data gives a useful message', async ({ page }) => {
  await page.goto('./')
  await turnOnLock(page)
  const change = damage => page.evaluate(damage => new Promise(resolve => {
    indexedDB.open('worktime').onsuccess = ({ target: { result: db } }) => {
      const change = db.transaction('local', 'readwrite')
      const local = change.objectStore('local')
      local.get('state').onsuccess = ({ target: { result: record } }) => {
        if (damage === 'data') new Uint8Array(record.data)[0] ^= 1
        else delete record.keys
        local.put(record, 'state')
      }
      change.oncomplete = () => { db.close(); resolve() }
    }
  }), damage)
  for (const damage of ['data', 'keys']) {
    await change(damage)
    await page.reload()
    await unlock(page)
    await expect(page.locator('.error')).toHaveText(/stored data is damaged/)
    const before = await stored(page)
    const { data } = await download(page, () => button(page, 'raw').click())
    const record = JSON.parse(data)
    expect(record.sealed).toBe(2)
    expect(record.data.type).toBe('ArrayBuffer')
    expect(Buffer.from(record.iv.base64, 'base64')).toHaveLength(12)
    expect(Buffer.from(record.data.base64, 'base64').length).toBeGreaterThan(16)
    if (damage === 'data') expect(record.keys.password.salt.type).toBe('Uint8Array')
    expect(await stored(page)).toEqual(before)
    await expect(button(page, 'erase')).toBeVisible()
  }
})

test('data from a newer version is left untouched', async ({ page, problems }) => {
  await page.goto('./')
  await expect(button(page, 'start')).toBeVisible()
  await store(page, { version: 99, revision: 1 })
  await page.reload()
  await expect(page.locator('main')).toHaveText(/newer version/)
  await expect(button(page, 'erase')).toHaveCount(0)
  expect(problems.splice(0)).toHaveLength(1)
})
