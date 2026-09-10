import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3001' },
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc',
        '.yarnrc.yml', '**/.git/**', '**/server/**', '**/data/**',
        '**/*.{sqlite,db}', '**/*.{sqlite,db}-*',
      ],
    },
  },
  preview: { strictPort: true, proxy: { '/api': 'http://127.0.0.1:3001' } },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
