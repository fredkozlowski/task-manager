import { defineConfig, devices } from '@playwright/test'

// The e2e suite drives the real app end to end. `npm run e2e` must work cold, so
// the webServer array boots BOTH servers: the ASP.NET backend on 5177 and Vite on
// 5173. Locally (the common dev case) it reuses already-running servers; in CI it
// never does, so a stale process can't mask a broken cold boot (reuseExistingServer:
// !process.env.CI).
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'dotnet run',
      cwd: '../backend/TaskManager.Api',
      url: 'http://localhost:5177/api/auth/me',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
