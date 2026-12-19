import { Router } from 'express'
import { login, logout, me, register, suggestAlias } from '../controllers/authController.js'
import { googleCallback, providers, startGoogleAuth } from '../controllers/googleAuthController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.get('/alias', asyncHandler(suggestAlias))
router.post('/register', asyncHandler(register))
router.post('/login', asyncHandler(login))
router.post('/logout', asyncHandler(logout))
router.get('/providers', providers)
router.get('/google', startGoogleAuth)
router.get('/google/callback', asyncHandler(googleCallback))
router.get('/me', requireAuth, asyncHandler(me))

export default router
