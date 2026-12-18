# US04 – Społeczność: feed, „Wspieram” i komentarze (backend)

Data: 2026-12-18 · Status: zaakceptowany zakres (Łukasz, 2026-12-18)

## Po co

US04: zalogowany użytkownik przegląda wpisy w zakładce „Społeczność”, komentuje je, a pusty
komentarz nie zostaje opublikowany. Wpisy powstają już automatycznie z US02 i US03 (publiczny cel,
meldunek z notatką, kamień milowy), ale serwer nie umie ich jeszcze pokazać. Ten etap daje
frontendowi wszystko, czego potrzebuje Flow 5 z prototypu, poza pisaniem własnych wpisów.

## Cele

- Feed od najnowszych, dociągany kursorem (ADR-006), z filtrami: „Dla Ciebie”, „Podobne cele”,
  „Kamienie milowe”, „Poradniki”. Własne posty też są w feedzie.
- Każdy wpis: alias autora, cel i jego postęp, liczba wsparć i komentarzy, czy już wspieram.
- „Wspieram” jako przełącznik (dodaj / cofnij). US05 użyje go potem przy rówieśniku.
- Komentarze pod wpisem od najstarszych, do 500 znaków; pusty daje „Wpisz treść komentarza”.
  Komentarz może usunąć jego autor albo autor wpisu.
- Kontrakt API dla frontendu (`docs/api/community.md`), testy jak przy US03, nowy ADR.

## Poza zakresem

- Własne wpisy z przycisku „Wpis” (meldunek, poradnik). Decyzja Łukasza: wpisy i tak powstają
  automatycznie z postępów. Poradniki nadal dodaje tylko konto zespołu (ADR-011).
- Rówieśnik (US05), powiadomienia, zgłaszanie i moderacja treści, edycja komentarza.

## Podejścia

1. **Osobne endpointy feedu, wsparcia i komentarzy na tabeli `Post` (wybrane).** Zgodne z ADR-006
   i ADR-011, nie wymaga migracji, bo `Comment` i `Support` są już w schemacie.
2. Komentarze i wsparcie zagnieżdżone w odpowiedzi feedu: mniej zapytań w kliencie, ale feed robi
   się ciężki, a stronicowanie komentarzy niemożliwe.
3. Przełącznik wsparcia jako jeden `POST` (drugi klik cofa): prostszy klient, ale ponowienie po
   błędzie sieci może odwrócić stan. Wybraliśmy `POST` = dodaj (idempotentny) i `DELETE` = cofnij.

## Zasady

**Widoczność wpisu.** Wpis jest widoczny dla każdego zalogowanego, gdy jest poradnikiem (bez celu)
albo jego cel jest publiczny i nie jest zarchiwizowany. Archiwizacja chowa wpisy celu z feedu
(moja decyzja: użytkownik odłożył cel, więc nie wystawiamy go dalej). Niewidoczny wpis = `404`
we wszystkich endpointach (wsparcie, komentarze, pojedynczy wpis).

**Filtry** (`filter`): `all` (domyślny, „Dla Ciebie”), `similar` (wpisy innych osób z kategorii,
w których mam aktywny cel; bez aktywnych celów lista jest pusta), `milestones` (`type=milestone`),
`guides` (`type=guide`). Inna wartość = `400`.

**Stronicowanie.** `limit` 1–50, domyślnie 20; `cursor` = id ostatniego wpisu; kolejność
`createdAt desc, id desc`. Odpowiedź `{ items, nextCursor }`, `nextCursor = null` na końcu.
Nieznany kursor = `400`. Komentarze tak samo, ale od najstarszych i po 50.

**Obiekt wpisu** (feed i `GET /api/posts/:id`): `id`, `type`, `milestone`, `content`,
`createdAt`, `author { alias }`, `isMine`, `goal` (null dla poradnika: `id`, `title`, `category`,
`type`, `targetValue`, `status` i publiczny wycinek statystyk: `currentStreak`, `longestStreak`,
`total`, `percent`, `thisWeekCount`), `entry` (wpis postępu, który wywołał post: `day`, `kind`,
`value`; null dla postu celu i poradnika), `supportCount`, `commentCount`, `supportedByMe`.
Statystyki z `attachStats` (ADR-019), żeby feed pokazywał to samo co ekran celu. Bez e-maila
i id autora (ADR-007).

**Wsparcie.** `POST /api/posts/:id/support` dodaje (ponowne nic nie psuje), `DELETE` cofa (brak
wsparcia też daje sukces). Oba zwracają `{ supportCount, supportedByMe }`. Własnego wpisu nie da
się wesprzeć: `403 „Nie możesz wspierać własnego wpisu”`.

**Komentarze.** `GET /api/posts/:id/comments`, `POST` (`201`, treść po `trim`, pusta →
`400 fields.content „Wpisz treść komentarza”`, ponad 500 znaków → „Komentarz może mieć najwyżej
500 znaków”), `DELETE /api/posts/:id/comments/:commentId` (`204`; nie mój komentarz i nie mój wpis
→ `403`; brak → `404`). Obiekt: `id`, `content`, `createdAt`, `author { alias }`, `isMine`,
`canDelete`.

## Do zrobienia przy okazji

- ADR-023 (Społeczność), ADR-011/ADR-012 „W kodzie” i wzmianka o `POST`/`DELETE` wsparcia.
- Seed: drugie konto demo z publicznymi celami, komentarze i wsparcie, żeby feed nie był pusty.
- `server/requests/community.http`, plan testów (US04 w zakresie).

## Zostawione budującemu

Nazwy plików i podział na moduły (`feedService`, `commentsService`, walidacja), kształt zapytań
Prismy, dokładne komunikaty `404`.
