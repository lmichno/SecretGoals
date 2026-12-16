import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const REPO_ROOT = resolve(__dirname, '../..')
const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  (process.env.CI ? process.env.DATABASE_URL : undefined) ??
  'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_e2e'
const serverRequire = createRequire(resolve(REPO_ROOT, 'server/package.json'))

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

const { Client } = serverRequire('pg') as PgModule

/** Zwraca dzisiejszą datę YYYY-MM-DD w strefie czasowej aplikacji (Europe/Warsaw). */
export function getTodayWarsaw(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date())
}

/** Przesuwa datę YYYY-MM-DD o zadaną liczbę dni (dodatnią lub ujemną). */
export function shiftDay(day: string, deltaDays: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, date + deltaDays))
  const y = utc.getUTCFullYear()
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0')
  const d = String(utc.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Formatuje datę YYYY-MM-DD tak jak UI (np. „19 stycznia 2027”). */
export function formatTargetDatePl(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * Ustawia termin realizacji celu w bazie E2E (np. w przeszłości),
 * aby przetestować baner decyzji po terminie (DeadlineBanner).
 */
export async function setGoalTargetDateInDb(
  email: string,
  goalTitle: string,
  day: string
): Promise<void> {
  const client = new Client({ connectionString: E2E_DATABASE_URL })
  await client.connect()
  try {
    const result = await client.query(
      `UPDATE "Goal"
       SET "targetDate" = $1
       WHERE "title" = $2
         AND "userId" = (SELECT "id" FROM "User" WHERE "email" = $3)`,
      [`${day}T00:00:00.000Z`, goalTitle, email.toLowerCase()]
    )

    if (result.rowCount !== 1) {
      throw new Error(
        `Nie zaktualizowano terminu celu "${goalTitle}" dla ${email} (zmieniono: ${result.rowCount ?? 0}).`
      )
    }
  } finally {
    await client.end()
  }
}

/**
 * Cofnięcie daty utworzenia celu w bazie E2E, aby przetestować uzupełnianie
 * zapomnianych dni (backfill do 2 dni wstecz w US03).
 */
export async function setGoalCreatedAtInDb(
  email: string,
  goalTitle: string,
  day: string
): Promise<void> {
  const client = new Client({ connectionString: E2E_DATABASE_URL })
  await client.connect()
  try {
    const result = await client.query(
      `UPDATE "Goal"
       SET "createdAt" = $1
       WHERE "title" = $2
         AND "userId" = (SELECT "id" FROM "User" WHERE "email" = $3)`,
      [`${day}T12:00:00.000Z`, goalTitle, email.toLowerCase()]
    )

    if (result.rowCount !== 1) {
      throw new Error(
        `Nie zaktualizowano createdAt celu "${goalTitle}" dla ${email} (zmieniono: ${result.rowCount ?? 0}).`
      )
    }
  } finally {
    await client.end()
  }
}
