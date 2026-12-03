import { Router } from 'express'
import { updatePost } from '../controllers/postsController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

// Posty Społeczności. Feed, komentarze i wsparcie dojdą w US04 i US05.
const router = Router()

router.use(requireAuth)

router.patch('/:id', asyncHandler(updatePost))

export default router
