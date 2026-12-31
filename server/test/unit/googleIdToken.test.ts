import { describe, expect, it } from 'vitest'
import { parseIdToken } from '../../src/services/googleOAuthService.js'

const CLIENT_ID = 'abc.apps.googleusercontent.com'
const NOW = Date.UTC(2026, 11, 19, 12)

function token(claims: Record<string, unknown>): string {
  const payload = {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    exp: NOW / 1000 + 60,
    sub: '123',
    ...claims,
  }
  return `e30.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`
}

describe('parseIdToken (ADR-016)', () => {
  it('zwraca sub i potwierdzony e-mail małymi literami', () => {
    const profile = parseIdToken(
      token({ email: 'Ala@Gmail.com', email_verified: true }),
      CLIENT_ID,
      NOW
    )

    expect(profile).toEqual({ sub: '123', email: 'ala@gmail.com', emailVerified: true })
  })

  it.each([null, 1, 'tekst'])('odrzuca payload %j, który nie jest obiektem', (payload) => {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')

    expect(() => parseIdToken(`e30.${encoded}.sig`, CLIENT_ID, NOW)).toThrow('Niepoprawny payload')
  })

  it('odrzuca token dla innej aplikacji', () => {
    expect(() => parseIdToken(token({ aud: 'inna' }), CLIENT_ID, NOW)).toThrow(/innej aplikacji/)
  })

  it('odrzuca obcego wydawcę', () => {
    expect(() => parseIdToken(token({ iss: 'https://evil.pl' }), CLIENT_ID, NOW)).toThrow(/wydawca/)
  })

  it('odrzuca wygasły token', () => {
    expect(() => parseIdToken(token({ exp: NOW / 1000 - 1 }), CLIENT_ID, NOW)).toThrow(/wygasł/)
  })

  it('odrzuca token bez sub i zły format', () => {
    expect(() => parseIdToken(token({ sub: '' }), CLIENT_ID, NOW)).toThrow(/identyfikatora/)
    expect(() => parseIdToken('nie-jwt', CLIENT_ID, NOW)).toThrow(/format/)
  })
})
