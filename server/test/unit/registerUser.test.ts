import { beforeEach, describe, expect, it, vi } from 'vitest'

// Kolizji aliasu nie da się wywołać przez API (alias jest losowy), więc atrapy Prisma i losowania
vi.mock('../../src/prisma.js', () => ({
  default: { user: { findUnique: vi.fn(), create: vi.fn() } },
}))
vi.mock('../../src/services/aliasService.js', () => ({ generateUniqueAlias: vi.fn() }))

const { default: prisma } = await import('../../src/prisma.js')
const { generateUniqueAlias } = await import('../../src/services/aliasService.js')
const { Prisma } = await import('../../src/generated/prisma/client.js')
const { registerUser } = await import('../../src/services/authService.js')
const { HttpError } = await import('../../src/utils/httpError.js')

const findUnique = vi.mocked(prisma.user.findUnique)
const create = vi.mocked(prisma.user.create)
const credentials = { email: 'test@secretgoals.pl', password: 'haslo1234' }

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(generateUniqueAlias)
    .mockResolvedValueOnce('CichyLis42')
    .mockResolvedValue('SzybkiWilk7')
  findUnique.mockResolvedValue(null)
})

describe('registerUser (US01)', () => {
  it('zapisuje hash hasła, a nie hasło', async () => {
    create.mockResolvedValue({ id: 'u1', alias: 'CichyLis42', email: credentials.email } as never)

    await registerUser(credentials)

    const data = create.mock.calls[0]?.[0].data
    expect(data).toMatchObject({ email: credentials.email, alias: 'CichyLis42' })
    expect(data?.passwordHash).toMatch(/^\$2[aby]\$10\$/)
  })

  it('kolizja aliasu przy zapisie: losuje nowy alias i próbuje jeszcze raz', async () => {
    create
      .mockRejectedValueOnce(uniqueViolation())
      .mockResolvedValue({ id: 'u1', alias: 'SzybkiWilk7', email: credentials.email } as never)

    const user = await registerUser(credentials)

    expect(user.alias).toBe('SzybkiWilk7')
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1]?.[0].data.alias).toBe('SzybkiWilk7')
  })

  it('naruszenie unikalności, gdy e-mail jest już zajęty, daje 409', async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValue({ id: 'inny' } as never)
    create.mockRejectedValue(uniqueViolation())

    const error = await registerUser(credentials).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({
      status: 409,
      fields: { email: 'Ten adres e-mail jest już zajęty' },
    })
    expect(create).toHaveBeenCalledOnce()
  })

  it('po 3 kolizjach aliasu poddaje się', async () => {
    create.mockRejectedValue(uniqueViolation())

    await expect(registerUser(credentials)).rejects.toThrow(
      'Nie udało się utworzyć konta z unikalnym aliasem'
    )
    expect(create).toHaveBeenCalledTimes(3)
  })

  it('zapisuje alias wybrany w formularzu zamiast losować nowy', async () => {
    create.mockResolvedValue({ id: 'u1', alias: 'NocnyRyś64', email: credentials.email } as never)

    const user = await registerUser({ ...credentials, alias: 'NocnyRyś64' })

    expect(user.alias).toBe('NocnyRyś64')
    expect(create.mock.calls[0]?.[0].data.alias).toBe('NocnyRyś64')
    expect(generateUniqueAlias).not.toHaveBeenCalled()
  })

  it('wybrany alias zajęty w tym samym momencie: 409 bez losowania innego', async () => {
    create.mockRejectedValue(uniqueViolation())

    const error = await registerUser({ ...credentials, alias: 'NocnyRyś64' }).catch(
      (e: unknown) => e
    )

    expect(error).toMatchObject({ status: 409, fields: { alias: expect.any(String) } })
    expect(create).toHaveBeenCalledOnce()
    expect(generateUniqueAlias).not.toHaveBeenCalled()
  })

  it('inny błąd bazy przekazuje dalej bez ponawiania', async () => {
    create.mockRejectedValue(new Error('SQLITE_BUSY'))

    await expect(registerUser(credentials)).rejects.toThrow('SQLITE_BUSY')
    expect(create).toHaveBeenCalledOnce()
  })
})
