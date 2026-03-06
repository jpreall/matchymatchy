/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
  testDir: './tests',
  timeout: 120000,
  expect: {
    timeout: 10000,
  },
  retries: 0,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true,
    viewport: { width: 1600, height: 1100 },
    actionTimeout: 15000,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'python3 -m http.server 4173',
    port: 4173,
    timeout: 120000,
    reuseExistingServer: true,
  },
};

module.exports = config;
