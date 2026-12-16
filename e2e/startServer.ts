/**
 * Uruchamia backend Express dla testów E2E Playwrighta na odizolowanej bazie PostgreSQL
 * (domyślnie secretgoals_e2e). Przed startem upewnia się, że baza istnieje, nakłada migracje
 * Prisma i czyści dane, dzięki czemu lokalna baza deweloperska i testowa pozostają nietknięte.
 */
import { execSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

interface PgQueryResult {
  rowCount: number | null
}

interface PgClient {
  connect: () => Promise<void>
  query: (sql: string, params?: unknown[]) => Promise<PgQueryResult>
  end: () => Promise<void>
}

interface PgModule {
  Client: new (config: { connectionString: string }) => PgClient
}

const SERVER_DIR = fileURLToPath(new URL('../server', import.meta.url))
const serverRequire = createRequire(new URL('../server/package.json', import.meta.url))
const { Client } = serverRequire('pg') as PgModule

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_e2e'

const env: NodeJS.ProcessEnv = {
  ...process.env,
  PORT: process.env.PORT ?? '5055',
  DATABASE_URL: databaseUrl,
  JWT_SECRET: process.env.JWT_SECRET ?? 'e2e-test-secret-do-not-use-in-prod',
  NODE_ENV: process.env.NODE_ENV ?? 'test',
}

async function ensureDatabaseExists(url: string): Promise<void> {
  const parsed = new URL(url)
  const dbName = parsed.pathname.replace(/^\//, '')
  if (!dbName || !/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Nieprawidłowa nazwa bazy danych w DATABASE_URL: "${dbName}"`)
  }

  const adminUrl = new URL(url)
  adminUrl.pathname = '/postgres'

  const client = new Client({ connectionString: adminUrl.toString() })
  await client.connect()
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`)
    }
  } catch (err: unknown) {
    const code = (err as { code?: string }).code
    if (code !== '42P04' && code !== '23505') throw err
  } finally {
    await client.end()
  }
}

async function resetE2eData(url: string): Promise<void> {
  const client = new Client({ connectionString: url })
  await client.connect()
  try {
    await client.query('TRUNCATE TABLE "User" CASCADE')
  } finally {
    await client.end()
  }
}

async function main() {
  await ensureDatabaseExists(databaseUrl)

  execSync('npx prisma migrate deploy', {
    cwd: SERVER_DIR,
    stdio: 'inherit',
    env,
  })

  await resetE2eData(databaseUrl)

  const child = spawn('npx tsx src/index.ts', {
    cwd: SERVER_DIR,
    stdio: 'inherit',
    shell: true,
    env,
  })

  const forwardSignal = (signal: NodeJS.Signals) => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill(signal)
    }
  }

  process.on('SIGINT', () => forwardSignal('SIGINT'))
  process.on('SIGTERM', () => forwardSignal('SIGTERM'))

  child.on('exit', (code) => {
    process.exit(code ?? 0)
  })
}

main().catch((err) => {
  console.error('Nie udało się uruchomić serwera E2E:', err)
  process.exit(1)
})
