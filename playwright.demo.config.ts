import { defineConfig } from '@playwright/test'
import baseConfig from './playwright.config'

// Tryb pokazu na prezentacji: jeden scenariusz biznesowy w widocznej,
// zwolnionej przeglądarce (desktop). Uruchamianie: npm run test:e2e:demo
const desktop = baseConfig.projects?.find((project) => project.name === 'desktop')

export default defineConfig({
  ...baseConfig,
  testMatch: 'business-journey.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: 'list',
  projects: [
    {
      name: 'demo',
      use: {
        ...desktop?.use,
        viewport: null,
        reducedMotion: 'no-preference',
        headless: false,
        launchOptions: {
          slowMo: 500,
          args: ['--start-maximized'],
        },
      },
    },
  ],
})
