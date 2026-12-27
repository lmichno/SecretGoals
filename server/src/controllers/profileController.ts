import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import * as profileService from '../services/profileService.js'
import { parseAliasChange, parsePasswordChange, parseSettings } from '../utils/profileValidation.js'

/** GET /api/profile: ustawienia, statystyki i mapa aktywności zalogowanego */
export async function getProfile(req: Request, res: Response) {
  res.json(await profileService.getProfile(getAuthUserId(req)))
}

/** PATCH /api/profile/alias: zapisuje alias wylosowany przez GET /api/auth/alias */
export async function changeAlias(req: Request, res: Response) {
  const user = await profileService.changeAlias(getAuthUserId(req), parseAliasChange(req.body))
  // Bez starego i nowego aliasu w logach: łączyłyby tożsamości, które użytkownik chciał rozdzielić
  req.log.info({ event: 'profile.alias.changed' }, 'alias changed')
  res.json({ alias: user.alias })
}

/** PATCH /api/profile/settings */
export async function updateSettings(req: Request, res: Response) {
  res.json(await profileService.updateSettings(getAuthUserId(req), parseSettings(req.body)))
}

/** POST /api/profile/password */
export async function changePassword(req: Request, res: Response) {
  await profileService.changePassword(getAuthUserId(req), parsePasswordChange(req.body))
  req.log.info({ event: 'profile.password.changed' }, 'password changed')
  res.status(204).end()
}

/** GET /api/profile/export: plik JSON z danymi użytkownika */
export async function exportData(req: Request, res: Response) {
  const data = await profileService.exportUserData(getAuthUserId(req))
  req.log.info({ event: 'profile.exported' }, 'user data exported')
  res.set('Cache-Control', 'no-store')
  res.attachment('secret-goals-moje-dane.json')
  res.type('application/json').send(JSON.stringify(data, null, 2))
}
