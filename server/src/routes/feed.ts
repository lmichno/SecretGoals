import { Router } from 'express'
import { getFeed } from '../controllers/feedController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

// Feed Społeczności (US04, ADR-023)
const router = Router()

router.use(requireAuth)

router.get('/', asyncHandler(getFeed))

export default router
