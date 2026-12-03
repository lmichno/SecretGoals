import { Router } from 'express'
import { createGoal, getGoal, listGoals } from '../controllers/goalsController.js'
import { addProgress } from '../controllers/progressController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.use(requireAuth)

router.get('/', asyncHandler(listGoals))
router.post('/', asyncHandler(createGoal))
router.get('/:id', asyncHandler(getGoal))
router.post('/:id/progress', asyncHandler(addProgress))

export default router
