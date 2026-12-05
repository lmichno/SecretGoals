import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const REPO_ROOT = resolve(__dirname, '../..')
const E2E_DB_PATH = resolve(REPO_ROOT, 'server/prisma/e2e.db')
const serverRequire = createRequire(resolve(REPO_ROOT, 'server/package.json'))

interface SqliteStatement {
  run: (...params: unknown[]) => { changes: number }
}

interface SqliteDatabase {
  prepare: (sql: string) => SqliteStatement
  close: () => void
}

type SqliteConstructor = new (path: string) => SqliteDatabase
const BetterSqlite3 = serverRequire('better-sqlite3') as SqliteConstructor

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
 * Ustawia termin realizacji celu w bazie e2e.db (np. w przeszłości),
 * aby przetestować baner decyzji po terminie (DeadlineBanner).
 */
export function setGoalTargetDateInDb(email: string, goalTitle: string, day: string): void {
  const db = new BetterSqlite3(E2E_DB_PATH)
  try {
    const result = db
      .prepare(
        `UPDATE Goal
         SET targetDate = ?
         WHERE title = ?
           AND userId = (SELECT id FROM User WHERE email = ?)`
      )
      .run(`${day}T00:00:00.000Z`, goalTitle, email.toLowerCase())

    if (result.changes !== 1) {
      throw new Error(
        `Nie zaktualizowano terminu celu "${goalTitle}" dla ${email} (zmieniono: ${result.changes}).`
      )
    }
  } finally {
    db.close()
  }
}

/**
 * Cofnięcie daty utworzenia celu w bazie e2e.db, aby przetestować uzupełnianie
 * zapomnianych dni (backfill do 2 dni wstecz w US03).
 */
export function setGoalCreatedAtInDb(email: string, goalTitle: string, day: string): void {
  const db = new BetterSqlite3(E2E_DB_PATH)
  try {
    const result = db
      .prepare(
        `UPDATE Goal
         SET createdAt = ?
         WHERE title = ?
           AND userId = (SELECT id FROM User WHERE email = ?)`
      )
      .run(`${day}T12:00:00.000Z`, goalTitle, email.toLowerCase())

    if (result.changes !== 1) {
      throw new Error(
        `Nie zaktualizowano createdAt celu "${goalTitle}" dla ${email} (zmieniono: ${result.changes}).`
      )
    }
  } finally {
    db.close()
  }
}
