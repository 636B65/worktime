import { button, clockIn, expect, test, visit } from './helpers.js'

test.skip(({ browserName }) => browserName !== 'chromium', 'Other test browsers cannot go offline with a service worker')

const ready = page => page.evaluate(async () => {
  const { active } = await navigator.serviceWorker.ready
  if (active.state !== 'activated') await new Promise(resolve => { active.onstatechange = () => active.state === 'activated' && resolve() })
})

test('the app opens, saves and shows licenses offline', async ({ page, context, problems }) => {
  await clockIn(page)
  await ready(page)
  await context.setOffline(true)
  await page.reload()
  await button(page, 'stop').click()
  await expect(button(page, 'start')).toBeVisible()
  await visit(page, 'about')
  await page.locator('a[href="./licenses.html"]').click()
  await expect(page.locator('h1')).toHaveText('Open source licenses')
  expect(await page.evaluate(() => document.fonts.check('16px Inter'))).toBe(true)
  await context.setOffline(false)
  // Failed network attempts are expected while offline.
  problems.length = 0
})

test('a changed file in the shared cache is never run', async ({ page, context, problems }) => {
  await page.goto('./')
  await ready(page)
  const changed = await page.evaluate(async () => {
    const [name] = (await caches.keys()).filter(key => key.startsWith('worktime-app-'))
    const cache = await caches.open(name)
    const scripts = (await cache.keys()).filter(({ url }) => url.endsWith('.js'))
    for (const { url } of scripts) await cache.put(url, new Response('document.title = "Changed"', { headers: { 'Content-Type': 'text/javascript' } }))
    await caches.open('another-project')
    return scripts.length
  })
  expect(changed).toBe(2)
  await page.reload()
  await expect(button(page, 'start')).toBeVisible()
  await expect(page).toHaveTitle(/Time tracker/)
  await context.setOffline(true)
  await page.reload().catch(() => {})
  await expect(page).not.toHaveTitle('Changed')
  await context.setOffline(false)
  problems.length = 0
})
