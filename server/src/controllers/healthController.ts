import type { Request, Response } from 'express'
import { logger } from '../logger.js'
import prisma from '../prisma.js'

export async function getHealth(_req: Request, res: Response) {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({
      status: 'ok',
      message: 'Serwer Express i baza danych działają poprawnie',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    // Szczegóły tylko w logach serwera (ADR-006)
    logger.error({ err: error }, 'Błąd połączenia z bazą')
    res.status(500).json({ status: 'error', error: 'Błąd połączenia z bazą danych' })
  }
}
