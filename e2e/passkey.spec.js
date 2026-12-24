import { button, clockIn, dialog, expect, locked, password, stored, submit, test, turnOnLock, unlock, visit } from './helpers.js'

test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium has a virtual authenticator')

async function authenticator(page, options) {
  const client = await page.context().newCDPSession(page)
  await client.send('WebAuthn.enable')
  const { authenticatorId } = await client.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true, ...options,
  } })
  return {
    verified: isUserVerified => client.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
    count: async () => (await client.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length,
    clear: () => client.send('WebAuthn.clearCredentials', { authenticatorId }),
  }
}

async function setUp(page, text = password) {
  await button(page, 'passkey-on').click()
  await dialog(page).locator('[name=current]').fill(text)
  await submit(page)
}

test('a passkey unlocks the app and saving keeps it', async ({ page, problems }) => {
  const device = await authenticator(page)
  await clockIn(page)
  await turnOnLock(page)
  await setUp(page, 'wrong password')
  await expect(dialog(page)).toContainText('Could not unlock')
  expect(await device.count()).toBe(0)
  await dialog(page).locator('[name=current]').fill(password)
  await submit(page)
  await dialog(page).getByRole('button', { name: 'Create passkey' }).click()
  await expect(button(page, 'passkey-off')).toBeVisible()
  expect((await stored(page)).methods).toEqual(['passkey', 'password'])
  await page.reload()
  await button(page, 'passkey-use').click()
  await visit(page, 'overview')
  // Every save writes a new record.
  await button(page, 'stop').click()
  await expect(button(page, 'start')).toBeVisible()
  expect((await stored(page)).methods).toEqual(['passkey', 'password'])
  // The device refuses without a face, a fingerprint or a passcode.
  await page.reload()
  await device.verified(false)
  await button(page, 'passkey-use').click()
  await expect(page.locator('.error')).toHaveText(/was not used/)
  await locked(page)
  await expect(button(page, 'passkey-use')).toBeEnabled()
  await unlock(page)
  await expect(button(page, 'start')).toBeVisible()
  problems.length = 0
})

test('changing the password or removing the passkey stops it from working', async ({ page }) => {
  await authenticator(page)
  await page.goto('./')
  await turnOnLock(page)
  for (const remove of [
    () => button(page, 'passkey-off').click(),
    async () => {
      await button(page, 'lock-change').click()
      await expect(dialog(page)).toContainText('removes your passkey')
      await dialog(page).locator('[name=current]').fill(password)
      await dialog(page).locator('[name=password]').fill('An entirely new password')
      await dialog(page).locator('[name=confirm]').fill('An entirely new password')
      await submit(page)
    }]) {
    await setUp(page)
    await dialog(page).getByRole('button', { name: 'Create passkey' }).click()
    await expect(button(page, 'passkey-off')).toBeVisible()
    await remove()
    await expect(button(page, 'passkey-on')).toBeVisible()
    expect((await stored(page)).methods).toEqual(['password'])
  }
  await page.reload()
  await locked(page)
  await expect(button(page, 'passkey-use')).toHaveCount(0)
})

test('a device without encryption support keeps the password', async ({ page }) => {
  await authenticator(page, { hasPrf: false })
  await page.goto('./')
  await turnOnLock(page)
  await setUp(page)
  await dialog(page).getByRole('button', { name: 'Create passkey' }).click()
  await expect(dialog(page)).toContainText('Keep using your password')
  expect((await stored(page)).methods).toEqual(['password'])
})
