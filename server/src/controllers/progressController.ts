import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as progressService from '../services/progressService.js'

/** POST /api/goals/:id/progress (US03): zapis postępu, odpowiedź z celem i zdarzeniami */
export async function addProgress(req: Request, res: Response) {
  const result = await progressService.addProgress(
    getAuthUserId(req),
    String(req.params.id),
    req.body
  )
  res.status(201).json(result)
}
