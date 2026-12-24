import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Runs against a production build talking to the local Supabase stack (`npx supabase start`).
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'off',
    // Some CI containers ship one Chromium build; use it instead of downloading another.
    launchOptions: existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: 'npm run start -- -p 3000',
    url: 'http://127.0.0.1:3000/robots.txt',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
