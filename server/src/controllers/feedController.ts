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
  const postId = String(req.params.id)
  const result = await supportService.setSupport(getAuthUserId(req), postId, true)
  req.log.info({ event: 'support.added', postId }, 'support added')
  res.json(result)
}

/** DELETE /api/posts/:id/support (US04): cofnięcie „Wspieram” */
export async function removeSupport(req: Request, res: Response) {
  const postId = String(req.params.id)
  const result = await supportService.setSupport(getAuthUserId(req), postId, false)
  req.log.info({ event: 'support.removed', postId }, 'support removed')
  res.json(result)
}
