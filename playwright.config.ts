import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// The cloud sandbox ships its own Chromium. Everywhere else Playwright finds the one it installed.
const sandboxChromium = '/opt/pw-browsers/chromium';

/** A published copy to test. Left out, the app is built and served on this computer. */
const address = process.env.ADDRESS || undefined;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: process.env.CI ? 2 : 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: address ?? 'http://localhost:4173',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
    // Otherwise every test would download the whole app. The offline test turns it on for itself.
    serviceWorkers: 'block',
    launchOptions: {
      ...(existsSync(sandboxChromium) ? { executablePath: sandboxChromium } : {}),
      // Software WebGL, so the 3D screens also run on machines without a graphics card.
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  ...(address ? {} : { webServer: {
    command: 'npm run build && npm run preview -- --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 240_000,
  } }),
});
