import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as postsService from '../services/postsService.js'

/** PATCH /api/posts/:id (US03): tekst "Pochwal się" na moim poście kamienia milowego */
export async function updatePost(req: Request, res: Response) {
  const postId = String(req.params.id)
  const post = await postsService.setMilestoneText(getAuthUserId(req), postId, req.body)
  req.log.info({ event: 'post.updated', postId: post.id }, 'post updated')
  res.json(post)
}
