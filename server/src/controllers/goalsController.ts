import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as goalsService from '../services/goalsService.js'
import * as peerService from '../services/peerService.js'
import { parseGoalInput, parseGoalUpdate } from '../utils/goalValidation.js'
import { HttpError } from '../utils/httpError.js'

/** GET /api/goals: cele zalogowanego użytkownika (bez zarchiwizowanych) */
export async function listGoals(req: Request, res: Response) {
  const goals = await goalsService.findGoalsByUser(getAuthUserId(req))
  res.json(goals)
}

/** GET /api/goals/:id: cudzy cel daje 404, żeby nie zdradzać, że istnieje */
export async function getGoal(req: Request, res: Response) {
  const goal = await goalsService.findOwnGoal(getAuthUserId(req), String(req.params.id))
  if (!goal) throw new HttpError(404, 'Nie znaleziono celu')
  res.json(goal)
}

/** GET /api/goals/:id/peer (US05): osoba z podobnym celem albo 204, gdy nikt nie pasuje */
export async function getPeer(req: Request, res: Response) {
  const peer = await peerService.findPeer(getAuthUserId(req), String(req.params.id))
  if (!peer) {
    res.status(204).end()
    return
  }
  res.json(peer)
}

/** POST /api/goals (US02): właściciel zawsze z tokenu, nigdy z body (ADR-008) */
export async function createGoal(req: Request, res: Response) {
  const input = parseGoalInput(req.body)
  const goal = await goalsService.createGoal(getAuthUserId(req), input)
  req.log.info({ event: 'goal.created', goalId: goal.id }, 'goal created')
  res.status(201).json(goal)
}

/** PATCH /api/goals/:id (US03): nowy termin, ręczne zakończenie albo archiwizacja */
export async function updateGoal(req: Request, res: Response) {
  const input = parseGoalUpdate(req.body)
  const goal = await goalsService.updateGoal(getAuthUserId(req), String(req.params.id), input)
  req.log.info({ event: 'goal.updated', goalId: goal.id }, 'goal updated')
  res.json(goal)
}

/** DELETE /api/goals/:id: trwałe usunięcie celu wraz z historią i postami */
export async function deleteGoal(req: Request, res: Response) {
  const goalId = String(req.params.id)
  await goalsService.deleteGoal(getAuthUserId(req), goalId)
  req.log.info({ event: 'goal.deleted', goalId }, 'goal deleted')
  res.status(204).end()
}
