# US04 Społeczność (backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Feed Społeczności z filtrami, „Wspieram” i komentarze pod wpisami (US04) w REST API.

**Architecture:** Nowe serwisy `feedService` (widoczność, filtry, obiekt wpisu) i
`commentsService` na istniejących tabelach `Post`, `Support`, `Comment`; trasy w
`routes/posts.ts` i nowym `routes/feed.ts`. Bez migracji.

**Tech Stack:** TypeScript strict, Express 5, Prisma 7 (PostgreSQL), Vitest + Supertest.

**Spec:** `docs/superpowers/specs/2026-12-18-us04-spolecznosc-design.md`

## Global Constraints

- Format błędów ADR-006: `{ error, fields? }`; komunikaty po polsku.
- Niewidoczny lub nieistniejący wpis zawsze `404 „Nie znaleziono wpisu”`.
- Komentarz: `trim`, pusty → `fields.content = "Wpisz treść komentarza"`, limit 500 znaków →
  `"Komentarz może mieć najwyżej 500 znaków"`, ogólny `error: "Popraw zaznaczone pola"`.
- Feed: `limit` 1–50 (domyślnie 20), komentarze 1–50 (domyślnie 50).
- Bez e-maila i id autora w odpowiedziach (ADR-007).

## Review Focus

1. Wpis celu zarchiwizowanego lub prywatnego nie wycieka przez żaden endpoint (feed, wpis,
   wsparcie, komentarze) → `404`. Test w zadaniach 1 i 3.
2. Podwójne `POST /support` (ponowienie po błędzie sieci) nie daje błędu ani duplikatu. Test w
   zadaniu 2.
3. Kursor z innego filtra albo nieistniejący → `400`, nie `500`. Test w zadaniu 1.
4. Komentarz z samych spacji lub nie-tekst (`123`, `null`) → `400` z `fields.content`. Test w
   zadaniu 3.
5. Wpis z wieloma komentarzami i wsparciami: liczniki w feedzie zgadzają się po usunięciu
   komentarza i cofnięciu wsparcia. Test w zadaniu 3.

---

### Task 1: Feed i pojedynczy wpis

**Files:**

- Create: `server/src/domain/feedRules.ts`, `server/src/services/feedService.ts`,
  `server/src/controllers/feedController.ts`, `server/src/routes/feed.ts`
- Modify: `server/src/app.ts`, `server/src/routes/posts.ts`, `server/src/controllers/postsController.ts`
- Test: `server/test/feed.test.ts`, `server/test/unit/feedRules.test.ts`

**Interfaces:**

- Produces: `FEED_FILTERS = ['all','similar','milestones','guides']`, `parsePageQuery(query, {
defaultLimit, maxLimit }) → { limit, cursor }`, `parseFeedFilter(value) → FeedFilter` (400 przy
  błędzie); `visiblePostWhere: Prisma.PostWhereInput`; `findVisiblePost(postId) → { id, authorId }`
  (404); `getFeed(userId, query) → { items: PostDto[], nextCursor }`; `getPost(userId, postId) → PostDto`.

- [ ] Testy jednostkowe `parsePageQuery` (domyślny limit, `limit=0`/`51`/`abc` → 400, cursor
      pusty → null) i `parseFeedFilter` (brak → `all`, `xyz` → 400).
- [ ] Testy API: feed pokazuje posty publicznych celów obu użytkowników od najnowszych z
      `isMine`; prywatny i zarchiwizowany cel niewidoczny; `similar` pokazuje cudze posty z kategorii
      moich aktywnych celów i nie pokazuje moich; `milestones`/`guides` filtrują typ; stronicowanie
      `limit=2` daje `nextCursor` i kolejną stronę bez powtórzeń; zły kursor → 400; obiekt wpisu ma
      `author.alias`, `goal.stats.currentStreak`, `entry`, liczniki, brak `email`; `GET /api/posts/:id`
      daje ten sam obiekt, a dla zarchiwizowanego `404`; bez logowania `401`.
- [ ] Implementacja: kursor Prismy (`cursor: { id }, skip: 1`, `orderBy: [{createdAt:'desc'},{id:'desc'}]`,
      `take: limit + 1`), sprawdzenie, że kursor jest widoczny w danym filtrze (inaczej 400
      „Nieprawidłowy kursor”). Statystyki przez `attachStats` raz na stronę.
- [ ] `npx vitest run test/feed.test.ts test/unit/feedRules.test.ts` → PASS, `npm run typecheck`.
- [ ] Commit „Dodaj feed Społeczności”.

### Task 2: „Wspieram”

**Files:** Modify `feedService.ts` (albo nowy `supportService.ts`), `postsController.ts`,
`routes/posts.ts`. Test `server/test/support.test.ts`.

**Interfaces:** Consumes `findVisiblePost`. Produces `setSupport(userId, postId, on: boolean) →
{ supportCount, supportedByMe }`.

- [ ] Testy: `POST` daje `{1,true}`, drugi `POST` dalej `{1,true}`; `DELETE` daje `{0,false}`,
      drugi `DELETE` też; własny wpis → 403 „Nie możesz wspierać własnego wpisu”; prywatny/
      zarchiwizowany/nieistniejący → 404; feed pokazuje `supportedByMe`.
- [ ] Implementacja: `upsert` po `postId_userId` / `deleteMany`.
- [ ] Testy PASS, commit „Dodaj wsparcie wpisów”.

### Task 3: Komentarze

**Files:** Create `server/src/utils/commentValidation.ts`, `server/src/services/commentsService.ts`,
`server/src/controllers/commentsController.ts`; Modify `routes/posts.ts`. Test
`server/test/comments.test.ts`, `server/test/unit/commentValidation.test.ts`.

**Interfaces:** Consumes `findVisiblePost`, `parsePageQuery`. Produces `parseCommentInput(body) →
string`, `listComments`, `addComment`, `deleteComment`; `COMMENT_MAX_LENGTH = 500`.

- [ ] Testy jednostkowe walidacji (pusty, spacje, 500 ok, 501 źle, liczba/null → „Wpisz treść
      komentarza”).
- [ ] Testy API: dodanie `201` z `author.alias`, `isMine`, `canDelete`; lista od najstarszych ze
      stronicowaniem; autor wpisu widzi `canDelete` przy cudzym komentarzu; usuwanie przez autora
      komentarza i autora wpisu `204`, przez trzeciego `403`, zły id `404`; komentarz pod
      niewidocznym wpisem `404`; `commentCount` w feedzie po dodaniu i usunięciu.
- [ ] Testy PASS, commit „Dodaj komentarze do wpisów”.

### Task 4: Dokumentacja, seed, ręczne żądania

**Files:** Create `docs/api/community.md`, `server/requests/community.http`; Modify `docs/ADR.md`
(ADR-023, tabela, ADR-011/012), `server/prisma/seed.ts`, `docs/testy/PLAN_TESTOW.md`,
`docs/diagramy_danych/ERD.md` (status `Comment`/`Support`).

- [ ] Seed: konto `WytrwalyBobr7` (bez logowania) z publicznym celem w kategorii `nalog`, wpisy
      postępu z meldunkiem, komentarze od demo i do demo, wsparcie. Idempotentny (po aliasie/tytule).
- [ ] Seed przechodzi dwa razy z rzędu na czystej bazie.
- [ ] Pełne `npm test`, oxlint, prettier → zielone. Commit „Dokumentacja i seed US04”.
