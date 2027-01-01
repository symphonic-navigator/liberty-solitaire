import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1280, height: 720 }, locale: 'en-GB' },
  webServer: { command: 'pnpm exec vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: !process.env.CI },
})
