import { defineConfig, devices } from '@playwright/test'

const port = 4173
const chromium = process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}

// Runs against the production build. WebKit is the engine behind Safari.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: `http://localhost:${port}/`, locale: 'en-GB', timezoneId: 'Europe/Paris' },
  webServer: { command: `node node_modules/vite/bin/vite.js preview --port ${port} --strictPort --bypass-lock`, port },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromium } },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'webkit-iphone', use: devices['iPhone 15'] },
  ],
})
