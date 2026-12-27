import { Router } from 'express'
import {
  changeAlias,
  changePassword,
  exportData,
  getProfile,
  updateSettings,
} from '../controllers/profileController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.use(requireAuth)

router.get('/', asyncHandler(getProfile))
router.patch('/alias', asyncHandler(changeAlias))
router.patch('/settings', asyncHandler(updateSettings))
router.post('/password', asyncHandler(changePassword))
router.get('/export', asyncHandler(exportData))

export default router
