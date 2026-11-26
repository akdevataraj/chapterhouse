import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4100',
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chrome', use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: 'mobile-chrome',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: 'node server/src/index.js',
    url: 'http://127.0.0.1:4100/api/health',
    reuseExistingServer: false,
    timeout: 30000,
    env: {
      NODE_ENV: 'test',
      PORT: '4100',
      HOST: '127.0.0.1',
      CLIENT_ORIGIN: 'http://127.0.0.1:4100',
      MONGODB_URI: process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/chapterhouse_e2e',
      AI_PROVIDER: 'guided',
    },
  },
});
