import jwt from 'jsonwebtoken'
import { describe, expect, it, vi } from 'vitest'

// signAuthToken i verifyAuthToken nie potrzebują bazy, ale authService importuje klienta Prisma
vi.mock('../../src/prisma.js', () => ({ default: {} }))

const { config } = await import('../../src/config.js')
const { signAuthToken, verifyAuthToken } = await import('../../src/services/authService.js')

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

describe('token JWT (ADR-008)', () => {
  it('podpisany token wraca jako id użytkownika', () => {
    expect(verifyAuthToken(signAuthToken('user-1'))).toBe('user-1')
  })

  it('token jest ważny 7 dni, podpisany HS256, id w polu sub', () => {
    const decoded = jwt.decode(signAuthToken('user-1'), { complete: true })

    expect(decoded?.header.alg).toBe('HS256')
    const payload = decoded?.payload as jwt.JwtPayload
    expect(payload.sub).toBe('user-1')
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(7 * 24 * 60 * 60)
  })

  it('odrzuca token podpisany innym sekretem', () => {
    const forged = jwt.sign({}, 'inny-sekret', { subject: 'user-1', algorithm: 'HS256' })

    expect(verifyAuthToken(forged)).toBeNull()
  })

  it('odrzuca wygasły token', () => {
    const expired = jwt.sign({}, config.jwtSecret, { subject: 'user-1', expiresIn: -10 })

    expect(verifyAuthToken(expired)).toBeNull()
  })

  it('odrzuca token bez sub', () => {
    expect(verifyAuthToken(jwt.sign({ role: 'admin' }, config.jwtSecret))).toBeNull()
  })

  it('odrzuca token z algorytmem "none"', () => {
    const unsigned = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: 'user-1' })}.`

    expect(verifyAuthToken(unsigned)).toBeNull()
  })

  it.each(['', 'abc', 'a.b.c'])('odrzuca śmieci (%j)', (token) => {
    expect(verifyAuthToken(token)).toBeNull()
  })
})
