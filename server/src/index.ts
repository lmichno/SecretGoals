import { app } from './app.js'
import { config } from './config.js'
import { logger } from './logger.js'
import prisma from './prisma.js'
import { syncOfficialContent } from './services/officialContentService.js'

const SHUTDOWN_TIMEOUT_MS = 10_000

// Poradniki oficjalnego konta (ADR-027). Błąd nie blokuje startu: aplikacja działa bez nowych treści.
try {
  const guides = await syncOfficialContent()
  logger.info({ guides }, 'Zsynchronizowano poradniki Secret Goals')
} catch (err) {
  logger.error({ err }, 'Nie udało się zsynchronizować poradników Secret Goals')
}

const server = app.listen(config.port, () => {
  logger.info({ port: config.port }, 'Serwer Express uruchomiony')
})

let shuttingDown = false

function shutdown(reason: string, exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true

  const forceExitTimer = setTimeout(() => {
    logger.fatal(
      { reason, timeoutMs: SHUTDOWN_TIMEOUT_MS },
      'Przekroczono czas zamykania serwera — wymuszanie wyjścia'
    )
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)
  forceExitTimer.unref()

  logger.info({ reason, exitCode }, 'Zamykanie serwera Express')
  server.close(async (closeErr) => {
    try {
      if (closeErr) {
        logger.error({ err: closeErr }, 'Błąd zamykania serwera HTTP')
      }
      await prisma.$disconnect()
      clearTimeout(forceExitTimer)
      process.exit(closeErr ? 1 : exitCode)
    } catch (err) {
      logger.error({ err }, 'Błąd zamykania połączenia z bazą')
      clearTimeout(forceExitTimer)
      process.exit(1)
    }
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM', 0))
process.on('SIGINT', () => shutdown('SIGINT', 0))
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Nieobsłużony wyjątek procesu (uncaughtException)')
  shutdown('uncaughtException', 1)
})
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Nieobsłużone odrzucenie obietnicy (unhandledRejection)')
  shutdown('unhandledRejection', 1)
})
