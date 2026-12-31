import * as fc from 'fast-check'

/** Teksty, na których najczęściej wykładają się walidacja, baza i logi */
const TRICKY_STRINGS = [
  '',
  ' ',
  '\u0000',
  'przed\u0000po',
  '\ud800', // samotny surogat, niepoprawny UTF-16
  '\u202Etxet',
  '\u200B',
  '👩‍👩‍👧‍👦'.repeat(20),
  'ﷺ'.repeat(30),
  "' OR 1=1; --",
  '"; DROP TABLE "User"; --',
  '<script>alert(1)</script>',
  '../../../etc/passwd',
  '%00',
  '${7*7}',
  '__proto__',
  'null',
  'NaN',
  '\r\nSet-Cookie: x=1',
  'a'.repeat(101),
  'a'.repeat(501),
  'a'.repeat(1001),
  'a'.repeat(20_000),
]

export const trickyString = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(...TRICKY_STRINGS) },
  { weight: 1, arbitrary: fc.string({ unit: 'binary', maxLength: 40 }) },
  { weight: 1, arbitrary: fc.string({ unit: 'grapheme', maxLength: 120 }) }
)

export const trickyNumber = fc.oneof(
  fc.constantFrom(0, -0, -1, 1, 7, 8, 1.5, 0.001, 0.0049, 0.005, 1e-9, 10_000_000, 10_000_000.004),
  fc.constantFrom(1e308, -1e308, Number.MAX_SAFE_INTEGER + 1, 5e-324),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  fc.integer()
)

const trickyDay = fc.oneof(
  fc.constantFrom('2026-02-30', '0000-00-00', '0000-01-01', '9999-12-31', '2028-02-29', '2026-1-1'),
  fc.constantFrom('2026-12-31T00:00:00Z', '-2026-01-01', '٢٠٢٦-٠١-٠١'),
  // Od wczoraj-10 do za 6 lat: obie granice terminu i okna uzupełniania
  fc
    .integer({ min: -10, max: 6 * 366 })
    .map((n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10))
)

/** Dowolna wartość pola JSON, często złego typu */
export const trickyValue: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 5, arbitrary: trickyString },
  { weight: 3, arbitrary: trickyNumber },
  { weight: 2, arbitrary: trickyDay },
  { weight: 2, arbitrary: fc.constantFrom(null, true, false, [], {}, [[]], ['done'], { a: 1 }) },
  { weight: 1, arbitrary: fc.jsonValue({ maxDepth: 3 }) }
)

export type BodyFields = Record<string, fc.Arbitrary<unknown>>

/**
 * Body do endpointu: poprawne, z popsutymi polami albo zupełnie przypadkowe. Mutowanie poprawnych
 * danych jest ważne, bo czysto losowe odpadają na pierwszej walidacji i nie docierają do bazy.
 */
export function bodyFor(fields: BodyFields): fc.Arbitrary<unknown> {
  const names = Object.keys(fields)
  const valid = fc.record(fields)
  if (names.length === 0) return fc.oneof(fc.constant({}), trickyValue)

  const mutated = fc
    .tuple(
      valid,
      fc.dictionary(fc.constantFrom(...names, '__proto__', 'userId'), trickyValue, {
        minKeys: 1,
        maxKeys: 2,
      }),
      fc.subarray(names, { maxLength: 1 })
    )
    .map(([base, changes, removed]) => {
      const body: Record<string, unknown> = { ...base, ...changes }
      for (const name of removed) delete body[name]
      return body
    })

  return fc.oneof(
    { weight: 3, arbitrary: valid },
    { weight: 6, arbitrary: mutated },
    { weight: 1, arbitrary: trickyValue }
  )
}

export interface WireBody {
  text: string
  headers: Record<string, string>
}

/** Sposób wysłania body: zwykle poprawny JSON, czasem uszkodzony albo ze złymi nagłówkami */
export function wireBody(body: fc.Arbitrary<unknown>): fc.Arbitrary<WireBody> {
  const json = body.map((value) => JSON.stringify(value) ?? '')
  const jsonHeaders = { 'content-type': 'application/json' }

  const broken = fc.oneof(
    json.map((text) => text.slice(0, -1)),
    fc.constantFrom('{', '{"a":1,}', '\u0000', '\ufeff{}', 'undefined', '{"a":1}{"b":2}'),
    // Bardzo głębokie zagnieżdżenie (poniżej limitu 100 kB) sprawdza rekurencję
    fc.constantFrom('['.repeat(45_000) + ']'.repeat(45_000), '{"title":'.repeat(9_000)),
    // Powyżej limitu 100 kB
    fc.constant(JSON.stringify({ title: 'a'.repeat(150_000) })),
    fc.string({ unit: 'binary', maxLength: 60 })
  )
  const strangeHeaders = fc.constantFrom<Record<string, string>>(
    {},
    { 'content-type': 'text/plain' },
    { 'content-type': 'application/x-www-form-urlencoded' },
    { 'content-type': 'application/json; charset=nieznany' },
    { 'content-type': 'application/json; charset=utf-16' },
    { 'content-type': ';;;' },
    { 'content-type': 'application/json', 'content-encoding': 'nieznany' },
    { 'content-type': 'application/json', 'content-encoding': 'gzip' },
    { 'content-type': 'application/json', 'content-encoding': 'br' }
  )

  return fc.oneof(
    { weight: 8, arbitrary: json.map((text) => ({ text, headers: jsonHeaders })) },
    { weight: 1, arbitrary: broken.map((text) => ({ text, headers: jsonHeaders })) },
    { weight: 1, arbitrary: fc.record({ text: json, headers: strangeHeaders }) }
  )
}

/** Fragment adresu już po zakodowaniu; część wartości ma celowo zepsute kodowanie */
export const encodedTrickyPart = fc.oneof(
  // toWellFormed: encodeURIComponent rzuca wyjątek dla samotnych surogatów
  { weight: 3, arbitrary: trickyString.map((s) => encodeURIComponent(s.toWellFormed())) },
  { weight: 1, arbitrary: fc.constantFrom('%', '%E0%A4%A', '%zz', '%C0%80', '%00', '..', '*') }
)
