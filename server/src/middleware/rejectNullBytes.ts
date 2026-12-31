import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../utils/httpError.js'

/** Stos zamiast rekurencji: głęboko zagnieżdżone body nie może przepełnić stosu wywołań */
function containsNullByte(root: unknown): boolean {
  const pending = [root]
  while (pending.length > 0) {
    const value = pending.pop()
    if (typeof value === 'string') {
      if (value.includes('\0')) return true
    } else if (typeof value === 'object' && value !== null) {
      for (const nested of Object.values(value)) pending.push(nested)
    }
  }
  return false
}

/**
 * Odrzuca znak NUL w adresie i body (400). PostgreSQL nie przyjmuje go w tekście, więc bez tego
 * każde takie zapytanie kończyło się błędem 500. Jedno miejsce dla wszystkich endpointów.
 */
export function rejectNullBytes(req: Request, _res: Response, next: NextFunction) {
  // W surowym adresie NUL może wystąpić tylko jako %00 (zapis %2500 to zwykły tekst „%00”)
  if (req.originalUrl.includes('%00') || containsNullByte(req.body)) {
    next(new HttpError(400, 'Dane zawierają niedozwolony znak'))
    return
  }
  next()
}
