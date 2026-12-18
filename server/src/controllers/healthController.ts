import type { Request, Response } from 'express'
import { logger } from '../logger.js'
import prisma from '../prisma.js'

export const HEALTH_DB_TIMEOUT_MS = 3_000

function queryWithTimeout<T>(query: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Przekroczono limit czasu zapytania do bazy (${timeoutMs} ms)`))
    }, timeoutMs)
    timer.unref()
  })
  // Chroni przed unhandledRejection, jeśli zapytanie odrzuci się już po wygaśnięciu timeoutu
  query.catch(() => {})
  return Promise.race([query, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}

export async function getHealth(_req: Request, res: Response) {
  try {
    await queryWithTimeout(prisma.$queryRaw`SELECT 1`, HEALTH_DB_TIMEOUT_MS)
    res.json({
      status: 'ok',
      message: 'Serwer Express i baza danych działają poprawnie',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    // Szczegóły tylko w logach serwera (ADR-006, ADR-024)
    logger.error({ err: error }, 'Błąd połączenia z bazą')
    res.status(503).json({ status: 'error', error: 'Błąd połączenia z bazą danych' })
  }
}
