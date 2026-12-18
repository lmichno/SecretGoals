import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as progressService from '../services/progressService.js'

/** POST /api/goals/:id/progress (US03): zapis postępu, odpowiedź z celem i zdarzeniami */
export async function addProgress(req: Request, res: Response) {
  const goalId = String(req.params.id)
  const result = await progressService.addProgress(getAuthUserId(req), goalId, req.body)
  req.log.info({ event: 'progress.created', goalId, entryId: result.entry.id }, 'progress created')
  res.status(201).json(result)
}

/** DELETE /api/goals/:id/progress/:entryId (US03): Cofnij, "−" i usuwanie z historii */
export async function deleteProgress(req: Request, res: Response) {
  const goalId = String(req.params.id)
  const entryId = String(req.params.entryId)
  const result = await progressService.deleteProgress(getAuthUserId(req), goalId, entryId)
  req.log.info({ event: 'progress.deleted', goalId, entryId }, 'progress deleted')
  res.json(result)
}

/** GET /api/goals/:id/progress?cursor= (US03): historia celu z notatkami */
export async function listProgress(req: Request, res: Response) {
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined
  const result = await progressService.listProgress(
    getAuthUserId(req),
    String(req.params.id),
    cursor
  )
  res.json(result)
}
