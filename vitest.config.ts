import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['js/__tests__/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['js/game.ts', 'js/data.ts', 'js/ui.ts'],
      reporter: ['text', 'text-summary'],
    },
  },
});
