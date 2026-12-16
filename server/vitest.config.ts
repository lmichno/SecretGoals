import { defineConfig } from 'vitest/config'

// Testy jednostkowe (test/unit) i komponentowe API (test/*.test.ts), plan w docs/testy/PLAN_TESTOW.md.
// Osobna baza secretgoals_test w PostgreSQL, żeby nie ruszać lokalnej bazy deweloperskiej.
// Zmienne ustawiamy tutaj, bo dotenv nie nadpisuje już ustawionych, a .env.* jest w .gitignore.
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  (process.env.CI ? process.env.DATABASE_URL : undefined) ??
  'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_test'

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: testDatabaseUrl,
      JWT_SECRET: 'sekret-tylko-do-testow',
      NODE_ENV: 'test',
    },
    globalSetup: './test/globalSetup.ts',
    include: ['test/**/*.test.ts'],
    // Wszystkie pliki korzystają z jednej bazy, więc bez równoległości
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Klient Prisma jest generowany, a index.ts tylko uruchamia serwer na porcie
      exclude: ['src/generated/**', 'src/index.ts'],
      reporter: [['text', { skipFull: false, maxCols: 110 }], 'html', 'json-summary'],
      reportsDirectory: './coverage',
      // Próg z planu testów: spadek poniżej przerywa npm run test:coverage
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
})
