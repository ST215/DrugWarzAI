import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['js/__tests__/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['js/game.js', 'js/data.js', 'js/ui.js'],
      reporter: ['text', 'text-summary'],
    },
  },
});
