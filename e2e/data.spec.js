import { createServer } from 'node:http'
import { button, clockIn, dialog, download, expect, hour, locked, restore, settings, shift, store, stored, submit, test, turnOnLock, visit } from './helpers.js'

test('erase all data and restore a backup', async ({ page, context }) => {
  await clockIn(page)
  await turnOnLock(page)
  await button(page, 'json').click()
  const { data } = await download(page, () => button(page, 'plain').click())
  expect(Object.keys(JSON.parse(data)).sort()).toEqual(['entries', 'settings', 'version'])
  const other = await context.newPage()
  await page.reload()
  await locked(page)
  await other.goto('./')
  await locked(other)
  await button(page, 'erase').click()
  await dialog(page).locator('[name=confirm]').fill('nej')
  await submit(page)
  await expect(dialog(page)).toContainText('Type ERASE to confirm.')
  await dialog(page).locator('[name=confirm]').fill('erase')
  await submit(page)
  await expect(button(page, 'lock-on')).toBeVisible()
  expect((await stored(page)).entries).toEqual([])
  await expect(button(other, 'start')).toBeVisible()
  await restore(page, JSON.parse(data))
  await visit(page, 'overview')
  await expect(button(page, 'stop')).toBeVisible()
})

test('damaged data can be saved, erased and replaced', async ({ page, problems }) => {
  await page.goto('./')
  await expect(button(page, 'start')).toBeVisible()
  await store(page, { version: 2, revision: 4, settings, entries: [null] })
  await page.reload()
  await expect(page.locator('#damaged')).toBeVisible()
  const { name, data } = await download(page, () => button(page, 'raw').click())
  expect(name).toMatch(/damaged\.json$/)
  expect(JSON.parse(data).entries).toEqual([null])
  await button(page, 'erase').click()
  await dialog(page).locator('[name=confirm]').fill('ERASE')
  await submit(page)
  await expect(button(page, 'start')).toBeVisible()
  // The app logs why it could not open.
  expect(problems.splice(0)).toHaveLength(1)
})

test('imported text is never run or inserted as HTML', async ({ page }) => {
  const bad = ['<img src=x onerror=alert(1)>', '"><svg onload=alert(1)>', `' onfocus=alert(1) autofocus x='`, '</b><script>alert(1)</script>', '&lt;img src=x&gt;', '${alert(1)}']
  page.on('dialog', () => { throw Error('A script ran') })
  await page.goto('./')
  await restore(page, { version: 2, settings, entries: bad.map((text, i) => shift(Date.now() - (20 - i) * hour, .5, { note: text, project: text })) })
  const injected = () => page.evaluate(() => document.querySelectorAll('main img, main script, dialog img, dialog script, [onerror], [onload], [onfocus]').length)
  for (const route of ['overview', 'log', 'reports/week', 'reports/month', 'reports/year', 'settings']) {
    await visit(page, route)
    expect(await injected(), route).toBe(0)
  }
  await visit(page, 'reports/year')
  await button(page, 'report').click()
  expect(await injected()).toBe(0)
  await expect(dialog(page).locator('option')).toHaveCount(bad.length + 2)
  await button(page, 'close').first().click()
  for (let i = 0; i < bad.length; i++) {
    await button(page, 'rename').nth(i).click()
    expect(await injected()).toBe(0)
    expect(bad).toContain(await dialog(page).locator('[name=project]').inputValue())
    await button(page, 'close').first().click()
  }
  await page.goto('./#log/<img src=x onerror=alert(1)>')
  await expect(page).toHaveURL(/#log$/)
})

test('the app refuses to run inside another page', async ({ page, baseURL }) => {
  const server = createServer((_, response) => {
    response.setHeader('content-type', 'text/html')
    response.end(`<iframe src="${baseURL}" width=900 height=600></iframe>`)
  }).listen(0)
  await page.goto(`http://localhost:${server.address().port}/`)
  const frame = page.frameLocator('iframe')
  await expect(frame.locator('main')).toHaveText(/cannot run inside another page/)
  await expect(frame.locator('[data-action]')).toHaveCount(0)
  server.close()
})

test('the backup reminder waits, repeats and stays out of backups', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-02T09:00:00') })
  await clockIn(page)
  await page.clock.runFor(2000)
  await button(page, 'stop').click()
  await expect(page.locator('.reminder')).toHaveCount(0)
  const later = async date => {
    await page.clock.setSystemTime(new Date(date))
    await page.reload()
    await expect(page.locator('.hero')).toBeVisible()
  }
  await later('2026-03-17T09:00:00')
  await expect(page.locator('.reminder')).toContainText('not backed up')
  await button(page, 'later').click()
  await expect(page.locator('.reminder')).toHaveCount(0)
  await later('2026-03-25T09:00:00')
  await page.locator('.reminder [data-action=json]').click()
  await download(page, () => button(page, 'plain').click())
  await expect(page.locator('.reminder')).toHaveCount(0)
  await later('2026-05-10T10:00:00')
  await expect(page.locator('.reminder')).toHaveCount(0)
  await button(page, 'start').click()
  await expect(page.locator('.reminder')).toContainText('46 days ago')
})
