import { Router } from 'express'
import {
  createGoal,
  deleteGoal,
  getGoal,
  getPeer,
  listGoals,
  updateGoal,
} from '../controllers/goalsController.js'
import { addProgress, deleteProgress, listProgress } from '../controllers/progressController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.use(requireAuth)

router.get('/', asyncHandler(listGoals))
router.post('/', asyncHandler(createGoal))
router.get('/:id', asyncHandler(getGoal))
router.get('/:id/peer', asyncHandler(getPeer))
router.patch('/:id', asyncHandler(updateGoal))
router.delete('/:id', asyncHandler(deleteGoal))
router.get('/:id/progress', asyncHandler(listProgress))
router.post('/:id/progress', asyncHandler(addProgress))
router.delete('/:id/progress/:entryId', asyncHandler(deleteProgress))

export default router
