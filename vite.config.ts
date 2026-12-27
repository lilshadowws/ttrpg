import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { fontLicences } from './server/fontLicences.ts';
import { relayPlugin } from './server/relay.ts';

export default defineConfig({
  // Relative paths, so the build works from any folder on any static host.
  base: './',
  plugins: [react(), tailwindcss(), relayPlugin(), fontLicences()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 1200,
    // The licences of all libraries in the bundle, linked from the credits page.
    license: { fileName: 'licences-software.md' },
  },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.{ts,tsx}'],
    css: false,
  },
});
