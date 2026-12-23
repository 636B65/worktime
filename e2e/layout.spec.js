import { button, clockIn, dialog, expect, hour, restore, settings, shift, submit, test, turnOnLock, visit } from './helpers.js'

const routes = ['overview', 'log', 'reports/week', 'reports/year', 'settings', 'about']
const day = 24 * hour
const sample = () => ({ version: 2, settings: { ...settings, autoLunch: true, balanceMinutes: -12345 }, entries: Array.from({ length: 12 }, (_, i) =>
  shift(Date.now() - (13 - i) * day, 8.75, { note: 'En anteckning med ettlångtordutanmellanslag'.repeat(i % 3), ...(i % 4 && { project: ['', 'Åre', 'Ett projekt med ett ganska långt namn', 'B'.repeat(60)][i % 4] }) })) })

const background = page => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
const dark = 'rgb(15, 23, 38)'
const light = 'rgb(246, 248, 252)'

// Text outside the hero picture needs a contrast of at least 4.5:1.
const lowContrast = page => page.evaluate(() => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const parse = color => {
    canvas.clearRect(0, 0, 1, 1)
    canvas.fillStyle = color
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const mix = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3]))
  const luminance = color => {
    const [r, g, b] = color.map(value => (value /= 255) <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * b
  }
  const found = new Set()
  for (const element of document.querySelectorAll('header *, main *, dialog[open] *')) {
    const text = [...element.childNodes].some(node => node.nodeType === 3 && node.data.trim())
    if (!text || !element.getClientRects().length || element.closest('.hero, :disabled, [hidden]') || element.matches('option')) continue
    const layers = []
    for (let node = element; node; node = node.parentElement) {
      layers.push(parse(getComputedStyle(node).backgroundColor))
      if (layers.at(-1)[3] === 1) break
    }
    const under = layers.reverse().reduce((base, layer) => mix(layer, base), [255, 255, 255])
    const [high, low] = [luminance(mix(parse(getComputedStyle(element).color), under)), luminance(under)].sort((a, b) => b - a)
    const ratio = (high + .05) / (low + .05)
    if (ratio < 4.5) found.add(`${element.tagName}.${element.className} ${element.textContent.trim().slice(0, 20)} ${ratio.toFixed(2)}`)
  }
  return [...found]
})

for (const colorScheme of ['light', 'dark']) {
  test(`text is readable in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('./')
    await restore(page, sample())
    await clockIn(page)
    await turnOnLock(page)
    for (const route of routes) {
      await visit(page, route)
      await page.waitForTimeout(220)
      expect(await lowContrast(page), route).toEqual([])
    }
    for (const [route, name] of [['log', 'edit'], ['reports/month', 'report'], ['reports/year', 'rename']]) {
      await visit(page, route)
      await button(page, name).first().click()
      await page.waitForTimeout(220)
      expect(await lowContrast(page), name).toEqual([])
      await button(page, 'close').first().click()
    }
  })
}

test('nothing is cut off on narrow and wide screens', async ({ page }) => {
  await page.goto('./')
  await restore(page, sample())
  await clockIn(page)
  for (const width of [320, 375, 430, 768, 1100]) {
    await page.setViewportSize({ width, height: 800 })
    for (const route of routes) {
      await visit(page, route)
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        return [...document.querySelectorAll('main *, nav *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > limit + 1)
          .map(e => e.tagName + '.' + e.className).slice(0, 5)
      })
      expect(wide, `${route} at ${width}`).toEqual([])
      const squeezed = await page.evaluate(() => [...document.querySelectorAll('.report-row, .row, .card, .week')].flatMap(row => {
        const boxes = [...row.children].filter(e => e.getClientRects().length && e.textContent.trim()).filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
        return boxes.map(e => row.className + ': ' + e.textContent.trim().slice(0, 30))
      }).slice(0, 5))
      expect(squeezed, `${route} at ${width}`).toEqual([])
    }
  }
})

test('date and time fields line up in the editor', async ({ page }) => {
  for (const [width, date] of [[320, '2026-01-05'], [390, '2026-01-06'], [1100, '2026-01-07']]) {
    await page.setViewportSize({ width, height: 760 })
    await visit(page, 'log')
    await button(page, 'add').first().click()
    const size = await dialog(page).evaluate(element => {
      const box = name => {
        const input = element.querySelector(`[name=${name}]`)
        return (input.closest('.field') ?? input).getBoundingClientRect()
      }
      const [start, end] = [box('startDate'), box('endDate')]
      return { overflow: element.scrollWidth - element.clientWidth, gap: Math.round(end.left - start.right), heights: [start.height, box('start').height, box('rest').height, box('project').height] }
    })
    expect(size.overflow).toBeLessThanOrEqual(0)
    expect(size.gap).toBeGreaterThanOrEqual(8)
    expect(size.heights).toEqual([46, 46, 46, 46])
    await dialog(page).locator('[name=startDate]').fill(date)
    await submit(page)
    await expect(page.locator('#toast')).toHaveText('Shift saved')
  }
})

test('the theme follows the device until one is chosen', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await visit(page, 'settings')
  expect(await background(page)).toBe(dark)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await background(page)).toBe(light)
  const other = await context.newPage()
  await other.goto('./licenses.html')
  await page.locator('[name=day0]').fill('7')
  await page.locator('[data-id=dark]').click()
  expect(await background(page)).toBe(dark)
  await expect(page.locator('[name=day0]')).toHaveValue('7')
  await expect.poll(() => background(other)).toBe(dark)
  await page.reload()
  expect(await background(page)).toBe(dark)
  await page.locator('[data-id=auto]').click()
  expect(await background(page)).toBe(light)
})
