import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import type pino from 'pino'
import { createHttpLogger, httpLogger } from './logger.js'
import { metricsMiddleware, registry } from './metrics.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { rejectNullBytes } from './middleware/rejectNullBytes.js'
import authRoutes from './routes/auth.js'
import feedRoutes from './routes/feed.js'
import goalsRoutes from './routes/goals.js'
import healthRoutes from './routes/health.js'
import postsRoutes from './routes/posts.js'
import profileRoutes from './routes/profile.js'

const ALLOWED_ORIGINS = ['https://io.pamelo.pl', 'https://main.io.pamelo.pl']

/**
 * Tworzy aplikację Express bez nasłuchiwania na porcie. Pozwala testom (Supertest)
 * przekazać własny logger Pino i weryfikować strukturalne logi bez ruszania globalnego loggera.
 */
export function createApp(customLogger?: pino.Logger) {
  const instance = express()

  // Przed backendem stoi dokładnie jeden proxy (Caddy), więc req.ip ma wskazywać klienta
  instance.set('trust proxy', 1)

  instance.use(metricsMiddleware)
  instance.use(customLogger ? createHttpLogger(customLogger) : httpLogger)

  // Metryki dla VictoriaMetrics: poza /api, bez uwierzytelniania i poza ograniczeniem CORS
  instance.get('/metrics', async (_req, res) => {
    res.type(registry.contentType)
    res.send(await registry.metrics())
  })

  instance.use(
    '/api',
    cors({ origin: ALLOWED_ORIGINS, credentials: true, exposedHeaders: ['X-Request-Id'] })
  )
  instance.use(express.json())
  instance.use(cookieParser())
  instance.use('/api', rejectNullBytes)

  instance.use('/api/health', healthRoutes)
  instance.use('/api/auth', authRoutes)
  instance.use('/api/goals', goalsRoutes)
  instance.use('/api/posts', postsRoutes)
  instance.use('/api/feed', feedRoutes)
  instance.use('/api/profile', profileRoutes)

  instance.use('/api', notFoundHandler)
  instance.use(errorHandler)

  return instance
}

/**
 * Aplikacja Express bez nasłuchiwania na porcie. Osobno od index.ts, żeby testy (Supertest)
 * mogły z niej korzystać bez uruchamiania serwera (ADR-018).
 */
export const app = createApp()
