import { defineConfig } from 'vitest/config'

// Testy fuzzingowe (docs/testy/FUZZING.md). Osobna konfiguracja, bo trwają dłużej niż zwykłe testy
// i mają własną bazę. Fuzzer sam uruchamia aplikację w procesie testu, więc nie da się go
// skierować na działający serwer.
const fuzzDatabaseUrl =
  process.env.FUZZ_DATABASE_URL ??
  'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_fuzz'

// globalSetup jest wspólny z testami API i stąd bierze adres bazy do utworzenia i migracji
process.env.TEST_DATABASE_URL = fuzzDatabaseUrl

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: fuzzDatabaseUrl,
      JWT_SECRET: 'sekret-tylko-do-testow',
      NODE_ENV: 'test',
    },
    globalSetup: './test/globalSetup.ts',
    include: ['fuzz/**/*.fuzz.ts'],
    fileParallelism: false,
    testTimeout: 180_000,
    hookTimeout: 30_000,
  },
})
