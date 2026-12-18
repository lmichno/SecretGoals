import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as feedService from '../services/feedService.js'
import * as supportService from '../services/supportService.js'

/** GET /api/feed?filter=&limit=&cursor= (US04): wpisy Społeczności od najnowszych */
export async function getFeed(req: Request, res: Response) {
  res.json(await feedService.getFeed(getAuthUserId(req), req.query as Record<string, unknown>))
}

/** GET /api/posts/:id (US04): jeden widoczny wpis */
export async function getPost(req: Request, res: Response) {
  res.json(await feedService.getPost(getAuthUserId(req), String(req.params.id)))
}

/** POST /api/posts/:id/support (US04): „Wspieram” */
export async function addSupport(req: Request, res: Response) {
  res.json(await supportService.setSupport(getAuthUserId(req), String(req.params.id), true))
}

/** DELETE /api/posts/:id/support (US04): cofnięcie „Wspieram” */
export async function removeSupport(req: Request, res: Response) {
  res.json(await supportService.setSupport(getAuthUserId(req), String(req.params.id), false))
}
