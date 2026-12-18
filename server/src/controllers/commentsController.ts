import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as commentsService from '../services/commentsService.js'

/** GET /api/posts/:id/comments?limit=&cursor= (US04) */
export async function listComments(req: Request, res: Response) {
  res.json(
    await commentsService.listComments(
      getAuthUserId(req),
      String(req.params.id),
      req.query as Record<string, unknown>
    )
  )
}

/** POST /api/posts/:id/comments (US04) */
export async function addComment(req: Request, res: Response) {
  const comment = await commentsService.addComment(
    getAuthUserId(req),
    String(req.params.id),
    req.body
  )
  res.status(201).json(comment)
}

/** DELETE /api/posts/:id/comments/:commentId (US04) */
export async function deleteComment(req: Request, res: Response) {
  await commentsService.deleteComment(
    getAuthUserId(req),
    String(req.params.id),
    String(req.params.commentId)
  )
  res.status(204).end()
}
