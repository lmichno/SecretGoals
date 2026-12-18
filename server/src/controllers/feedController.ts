import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as feedService from '../services/feedService.js'

/** GET /api/feed?filter=&limit=&cursor= (US04): wpisy Społeczności od najnowszych */
export async function getFeed(req: Request, res: Response) {
  res.json(await feedService.getFeed(getAuthUserId(req), req.query as Record<string, unknown>))
}

/** GET /api/posts/:id (US04): jeden widoczny wpis */
export async function getPost(req: Request, res: Response) {
  res.json(await feedService.getPost(getAuthUserId(req), String(req.params.id)))
}
