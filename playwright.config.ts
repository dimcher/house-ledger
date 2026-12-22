import { defineConfig, devices } from '@playwright/test';

const PORT = 8791;
const STATE = '.wrangler/e2e';
const START = [
  `rm -rf ${STATE}`,
  `npx wrangler d1 migrations apply DB --local --persist-to ${STATE}`,
  `npx wrangler dev --port ${PORT} --persist-to ${STATE} --var LOCAL_USER:me@localhost --show-interactive-dev-session=false`,
].join(' && ');

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'iphone', use: devices['iPhone 15'] },
    { name: 'android', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: START,
    url: `http://localhost:${PORT}/api/lists`,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
