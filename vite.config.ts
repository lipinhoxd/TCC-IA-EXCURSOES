import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { strictPort: true },
  preview: { strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
