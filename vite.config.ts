import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    strictPort: true,
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc',
        '.yarnrc.yml', '**/.git/**', '**/server/**', '**/data/**',
        '**/*.{sqlite,db}', '**/*.{sqlite,db}-*',
      ],
    },
  },
  preview: { strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
