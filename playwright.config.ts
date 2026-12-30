import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // Each test opens its own Basefit with its own profile and files.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // One at a time: Electron itself dies at launch when several copies compete for the last bit of memory.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list'
})
