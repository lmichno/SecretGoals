import { app } from './app.js'
import { config } from './config.js'
import { logger } from './logger.js'
import prisma from './prisma.js'

const server = app.listen(config.port, () => {
  logger.info({ port: config.port }, 'Serwer Express uruchomiony')
})

let shuttingDown = false

function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return
  shuttingDown = true
  logger.info({ signal }, 'Zamykanie serwera Express')
  server.close(async () => {
    try {
      await prisma.$disconnect()
      process.exit(0)
    } catch (err) {
      logger.error({ err }, 'Błąd zamykania połączenia z bazą')
      process.exit(1)
    }
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
