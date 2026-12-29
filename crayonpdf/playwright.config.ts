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
    // The app as it goes on a plain web host, doing everything itself.
    { name: 'desktop', grepInvert: /@server/, use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', grepInvert: /@server/, use: { ...devices['Pixel 7'] } },
    // The app as Docker builds it, with the conversion server.
    { name: 'server-desktop', grep: /@server/, use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4175' } },
    { name: 'server-mobile', grep: /@server/, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4175' } },
  ],
  webServer: [
    {
      command: 'npm run build:server -- --outDir dist-server && npm run build && (npm run preview -- --outDir dist-server --port 4175 --strictPort --bypass-lock & npm run preview -- --port 4173 --strictPort --bypass-lock)',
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
