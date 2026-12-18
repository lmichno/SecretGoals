import { Router } from 'express'
import { addComment, deleteComment, listComments } from '../controllers/commentsController.js'
import { addSupport, getPost, removeSupport } from '../controllers/feedController.js'
import { updatePost } from '../controllers/postsController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

// Posty Społeczności: odczyt, wsparcie i komentarze (US04), "Pochwal się" (US03)
const router = Router()

router.use(requireAuth)

router.get('/:id', asyncHandler(getPost))
router.patch('/:id', asyncHandler(updatePost))
router.post('/:id/support', asyncHandler(addSupport))
router.delete('/:id/support', asyncHandler(removeSupport))
router.get('/:id/comments', asyncHandler(listComments))
router.post('/:id/comments', asyncHandler(addComment))
router.delete('/:id/comments/:commentId', asyncHandler(deleteComment))

export default router
