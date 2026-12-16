import { execSync } from 'node:child_process'
import { Client } from 'pg'

const DEFAULT_TEST_DB_URL = 'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_test'

async function ensureDatabaseExists(databaseUrl: string) {
  const parsed = new URL(databaseUrl)
  const dbName = parsed.pathname.replace(/^\//, '')
  if (!dbName || !/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Nieprawidłowa nazwa bazy danych w DATABASE_URL: "${dbName}"`)
  }

  const adminUrl = new URL(databaseUrl)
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

/**
 * Przed testami przygotowuje odizolowaną bazę testową w PostgreSQL i nakłada migracje
 * (ADR-010), dzięki czemu lokalna baza deweloperska pozostaje nietknięta.
 */
export default async function setup() {
  const databaseUrl =
    process.env.TEST_DATABASE_URL ??
    (process.env.CI ? process.env.DATABASE_URL : undefined) ??
    DEFAULT_TEST_DB_URL

  await ensureDatabaseExists(databaseUrl)

  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  })
}
