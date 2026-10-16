import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:8080',
    headless: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
  webServer: {
    // --ignore-lock keeps Astro in the foreground (it backgrounds itself when it detects an AI agent)
    command: 'bun run compile && bunx astro dev --ignore-lock',
    port: 8080,
    reuseExistingServer: true,
    timeout: 30000,
  },
});
