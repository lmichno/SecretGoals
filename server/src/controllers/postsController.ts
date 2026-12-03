import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as postsService from '../services/postsService.js'

/** PATCH /api/posts/:id (US03): tekst "Pochwal się" na moim poście kamienia milowego */
export async function updatePost(req: Request, res: Response) {
  const post = await postsService.setMilestoneText(
    getAuthUserId(req),
    String(req.params.id),
    req.body
  )
  res.json(post)
}
