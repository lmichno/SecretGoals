import { randomInt } from 'node:crypto'

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} musi być dodatnią liczbą całkowitą, a jest: "${raw}"`)
  }
  return value
}

/**
 * Ziarno generatora. Stałe domyślnie, żeby CI na tym samym kodzie dawało ten sam wynik.
 * FUZZ_SEED=random szuka na nowych danych, a wypisane ziarno pozwala powtórzyć przebieg.
 */
export const FUZZ_SEED =
  process.env.FUZZ_SEED === 'random' ? randomInt(1, 2 ** 31) : positiveInt('FUZZ_SEED', 20261231)

/** Liczba żądań na endpoint i przypadków na funkcję */
export const FUZZ_RUNS = positiveInt('FUZZ_RUNS', 300)

/** Endpointy liczące bcrypt (ok. 50–100 ms na żądanie) dostają mniej żądań */
export const FUZZ_SLOW_RUNS = Math.max(1, Math.ceil(FUZZ_RUNS / 4))
