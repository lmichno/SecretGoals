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
  const postId = String(req.params.id)
  const comment = await commentsService.addComment(getAuthUserId(req), postId, req.body)
  req.log.info({ event: 'comment.created', postId, commentId: comment.id }, 'comment created')
  res.status(201).json(comment)
}

/** DELETE /api/posts/:id/comments/:commentId (US04) */
export async function deleteComment(req: Request, res: Response) {
  const postId = String(req.params.id)
  const commentId = String(req.params.commentId)
  await commentsService.deleteComment(getAuthUserId(req), postId, commentId)
  req.log.info({ event: 'comment.deleted', postId, commentId }, 'comment deleted')
  res.status(204).end()
}
