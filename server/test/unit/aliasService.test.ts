import { beforeEach, describe, expect, it, vi } from 'vitest'

// Prawdziwy klient Prisma nie jest potrzebny: podmieniamy go na atrapę, więc test nie dotyka bazy
vi.mock('../../src/prisma.js', () => ({
  default: { user: { findUnique: vi.fn() } },
}))

const { default: prisma } = await import('../../src/prisma.js')
const { generateUniqueAlias, isGeneratedAlias } = await import('../../src/services/aliasService.js')

const findUnique = vi.mocked(prisma.user.findUnique)
const taken = { id: 'zajety' } as never

// Przymiotnik + rzeczownik (oba z wielkiej litery, z polskimi znakami) + liczba
const aliasPattern = (digits: number) =>
  new RegExp(`^\\p{Lu}\\p{Ll}+\\p{Lu}\\p{Ll}+\\d{${digits}}$`, 'u')

beforeEach(() => {
  findUnique.mockReset()
})

describe('generateUniqueAlias (ADR-007)', () => {
  it('zwraca alias w formacie PrzymiotnikRzeczownik + 2 cyfry, gdy jest wolny', async () => {
    findUnique.mockResolvedValue(null)

    const alias = await generateUniqueAlias()

    expect(alias).toMatch(aliasPattern(2))
    expect(findUnique).toHaveBeenCalledOnce()
    expect(findUnique).toHaveBeenCalledWith({ where: { alias }, select: { id: true } })
  })

  it('losuje ponownie, gdy alias jest zajęty', async () => {
    findUnique.mockResolvedValueOnce(taken).mockResolvedValueOnce(taken).mockResolvedValue(null)

    const alias = await generateUniqueAlias()

    expect(alias).toMatch(aliasPattern(2))
    expect(findUnique).toHaveBeenCalledTimes(3)
  })

  it('po 10 zajętych próbach wydłuża liczbę do 4 cyfr', async () => {
    for (let i = 0; i < 10; i++) findUnique.mockResolvedValueOnce(taken)
    findUnique.mockResolvedValue(null)

    const alias = await generateUniqueAlias()

    expect(alias).toMatch(aliasPattern(4))
    expect(findUnique).toHaveBeenCalledTimes(11)
  })

  it('po 20 nieudanych próbach rzuca błąd', async () => {
    findUnique.mockResolvedValue(taken)

    await expect(generateUniqueAlias()).rejects.toThrow(
      'Nie udało się wygenerować unikalnego aliasu'
    )
    expect(findUnique).toHaveBeenCalledTimes(20)
  })

  it('kolejne aliasy są losowe', async () => {
    findUnique.mockResolvedValue(null)

    const aliases = new Set(await Promise.all(Array.from({ length: 20 }, generateUniqueAlias)))

    // 30 × 30 × 90 kombinacji, więc 20 losowań praktycznie zawsze da kilka różnych wyników
    expect(aliases.size).toBeGreaterThan(1)
  })
})

describe('isGeneratedAlias (ADR-007)', () => {
  it('przyjmuje każdy alias z generatora', async () => {
    findUnique.mockResolvedValue(null)

    const aliases = await Promise.all(Array.from({ length: 50 }, generateUniqueAlias))

    expect(aliases.every(isGeneratedAlias)).toBe(true)
  })

  it.each(['CichyLis42', 'WiernySzczyt1234', 'BłękitnyNiedźwiedź10'])('przyjmuje %s', (alias) => {
    expect(isGeneratedAlias(alias)).toBe(true)
  })

  it.each([
    ['własny tekst', 'JanKowalski12'],
    ['brak liczby', 'CichyLis'],
    ['zero na początku liczby', 'CichyLis04'],
    ['3 cyfry', 'CichyLis123'],
    ['5 cyfr', 'CichyLis12345'],
    ['małe litery', 'cichylis42'],
    ['dopisek na końcu', 'CichyLis42 Jan'],
    ['pusty', ''],
  ])('odrzuca: %s', (_opis, alias) => {
    expect(isGeneratedAlias(alias)).toBe(false)
  })
})
