import { defineConfig, devices } from '@playwright/test';

// Las pruebas necesitan una base con los datos de los seeders y la modifican: nunca use la base real.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 45000,
  expect: { timeout: 10000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
    ignoreHTTPSErrors: true,
    locale: 'es-SV',
    timezoneId: 'America/El_Salvador',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'sesiones', testMatch: /\.setup\.js$/ },
    {
      name: 'chromium',
      dependencies: ['sesiones'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      dependencies: ['sesiones'],
      testMatch: /(home|pantallas)\.spec\.js$/,
      use: { ...devices['Pixel 5'] },
    },
  ],
});
