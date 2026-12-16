import type { NextFunction, Request, Response } from 'express'
import client from 'prom-client'

export const registry = new client.Registry()
client.collectDefaultMetrics({ register: registry })

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [registry],
})

/**
 * Zapisuje czas i status żądania pod szablonem trasy (nie surowym URL-em),
 * żeby parametry typu /api/goals/:id nie tworzyły osobnych serii metryk.
 */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.path === '/metrics') {
    next()
    return
  }

  const end = httpDuration.startTimer()
  res.on('finish', () => {
    const route = req.route ? `${req.baseUrl}${String(req.route.path)}` : 'unmatched'
    end({ method: req.method, route, status_code: String(res.statusCode) })
  })
  next()
}
