import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { httpLogger } from './logger.js'
import { metricsMiddleware, registry } from './metrics.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import authRoutes from './routes/auth.js'
import feedRoutes from './routes/feed.js'
import goalsRoutes from './routes/goals.js'
import healthRoutes from './routes/health.js'
import postsRoutes from './routes/posts.js'

const ALLOWED_ORIGINS = ['https://io.pamelo.pl', 'https://main.io.pamelo.pl']

/**
 * Aplikacja Express bez nasłuchiwania na porcie. Osobno od index.ts, żeby testy (Supertest)
 * mogły z niej korzystać bez uruchamiania serwera (ADR-018).
 */
export const app = express()

// Przed backendem stoi dokładnie jeden proxy (Caddy), więc req.ip ma wskazywać klienta
app.set('trust proxy', 1)

app.use(metricsMiddleware)
app.use(httpLogger)

// Metryki dla VictoriaMetrics: poza /api, bez uwierzytelniania i poza ograniczeniem CORS
app.get('/metrics', async (_req, res) => {
  res.type(registry.contentType)
  res.send(await registry.metrics())
})

app.use(
  '/api',
  cors({ origin: ALLOWED_ORIGINS, credentials: true, exposedHeaders: ['X-Request-Id'] })
)
app.use(express.json())
app.use(cookieParser())

app.use('/api/health', healthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/goals', goalsRoutes)
app.use('/api/posts', postsRoutes)
app.use('/api/feed', feedRoutes)

app.use('/api', notFoundHandler)
app.use(errorHandler)
