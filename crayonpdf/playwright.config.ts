import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 20_000,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', serviceWorkers: 'block', trace: 'off', actionTimeout: 5_000,
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'npm run build && npm run preview -- --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { API_TARGET: 'http://127.0.0.1:4174' },
    },
    {
      command: 'npm run server',
      url: 'http://127.0.0.1:4174/api/health',
      reuseExistingServer: !process.env.CI,
      env: { PORT: '4174', HOST: '127.0.0.1', RATE_LIMIT: '10000', DATA_DIR: join(tmpdir(), 'crayonpdf-e2e'), FEEDBACK_DIR: join(tmpdir(), 'crayonpdf-e2e-feedback') },
    },
  ],
});
