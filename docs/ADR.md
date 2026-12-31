# Architecture Decision Records – SecretGoals

W tym pliku zapisujemy decyzje architektoniczne, które podjęliśmy przy budowie SecretGoals. Używamy
formatu **Architecture Decision Records** (Michael Nygard): każda decyzja ma stały numer, status,
kontekst, samą decyzję, rozważone alternatywy i konsekwencje.

**Statusy:**

- **Zaakceptowana** – decyzja obowiązuje. Kolumna „W kodzie” w spisie pokazuje, czy jest już
  wdrożona.
- **Proponowana** – pomysł do omówienia, jeszcze nie przyjęty.
- **Zastąpiona przez ADR-XXX** – decyzja nieaktualna. Starych wpisów nie usuwamy ani nie
  przepisujemy, tylko dodajemy nowy ADR i zmieniamy status starego.

**Jak dodajemy nową decyzję:** kopiujemy szablon z końca pliku, nadajemy kolejny numer i dopisujemy
wiersz do spisu. Decyzje zmieniające architekturę (nowa biblioteka, nowa warstwa, zmiana modelu
danych) zapisujemy tutaj _przed_ ich wdrożeniem.

## Spis decyzji

| Nr      | Decyzja                                                           | Status        | W kodzie  | Widok 4+1         |
| :------ | :---------------------------------------------------------------- | :------------ | :-------- | :---------------- |
| ADR-001 | Architektura klient–serwer (SPA + REST API) w jednym repozytorium | Zaakceptowana | Tak       | Fizyczny, Dev.    |
| ADR-002 | Frontend: React + Vite + Tailwind CSS                             | Zaakceptowana | Tak       | Deweloperski      |
| ADR-003 | Backend: Node.js + Express                                        | Zaakceptowana | Tak       | Deweloperski      |
| ADR-004 | Baza danych: SQLite + Prisma ORM                                  | Zaakceptowana | Tak       | Logiczny, Dane    |
| ADR-005 | Warstwy backendu: routes → controllers → services → Prisma        | Zaakceptowana | Tak       | Deweloperski      |
| ADR-006 | Kontrakt REST API pod `/api` w formacie JSON                      | Zaakceptowana | Tak       | Procesu           |
| ADR-007 | Anonimowość: alias publiczny, e-mail tylko do logowania           | Zaakceptowana | Częściowo | Logiczny, Dane    |
| ADR-008 | Uwierzytelnianie: hasło (bcrypt) + JWT w ciasteczku httpOnly      | Zaakceptowana | Tak       | Procesu           |
| ADR-009 | Walidacja danych na serwerze i w kliencie                         | Zaakceptowana | Częściowo | Procesu           |
| ADR-010 | Zmiany schematu bazy przez migracje Prisma                        | Zaakceptowana | Tak       | Dane              |
| ADR-011 | Model danych i feed oparty na tabeli `Post`                       | Zaakceptowana | Częściowo | Logiczny, Dane    |
| ADR-012 | Dopasowanie „rówieśnika” (US05) po kategorii celu                 | Zaakceptowana | Tak       | Logiczny, Procesu |
| ADR-013 | Frontend: routing, stan i komunikacja z API                       | Zaakceptowana | Nie       | Deweloperski      |
| ADR-014 | Responsywny web zamiast aplikacji mobilnej                        | Zaakceptowana | Tak       | Fizyczny          |
| ADR-015 | Jakość kodu: Oxlint, Prettier, Husky i review przez Pull Request  | Zaakceptowana | Tak       | Deweloperski      |
| ADR-016 | Logowanie przez Google i Facebook (OAuth 2.0)                     | Zaakceptowana | Nie       | Procesu, Dane     |
| ADR-017 | TypeScript na frontendzie i backendzie                            | Zaakceptowana | Tak       | Deweloperski      |
| ADR-018 | Testy API: Vitest + Supertest na osobnej bazie                    | Zaakceptowana | Tak       | Deweloperski      |
| ADR-019 | Reguły postępu, serii i kamieni milowych (US03)                   | Zaakceptowana | Tak       | Logiczny, Procesu |
| ADR-020 | Trwałe usuwanie celu (`DELETE /api/goals/:id`)                    | Zaakceptowana | Tak       | Logiczny, Dane    |
| ADR-021 | Narzędzia do testów wydajnościowych (k6) i E2E/UAT (Playwright)   | Zaakceptowana | Tak       | Deweloperski      |
| ADR-022 | Biblioteka animacji: Motion + canvas-confetti                     | Zaakceptowana | Tak       | Deweloperski      |
| ADR-023 | Społeczność: feed, „Wspieram” i komentarze (US04)                 | Zaakceptowana | Tak       | Logiczny, Procesu |
| ADR-024 | Obsługa błędów, Error Recovery i korelacja żądań                  | Zaakceptowana | Tak       | Procesu, Fizyczny |
| ADR-025 | Profil: zmiana aliasu, statystyki, ustawienia i eksport danych      | Zaakceptowana | Tak       | Logiczny, Dane    |
| ADR-026 | Pełnoekranowy kreator nowego celu                                 | Zaakceptowana | Tak       | Logiczny          |
| ADR-027 | Oficjalne konto Secret Goals, poradniki i media                   | Zaakceptowana | Tak       | Logiczny, Fizyczny |
| ADR-028 | Fuzzing backendu: fast-check w procesie testu                     | Zaakceptowana | Tak       | Deweloperski      |

Wymagania, z których wynikają decyzje (widok „+1”, czyli przypadki użycia), są w
[`docs/user-stories_and_use-case/user_stories.md`](user-stories_and_use-case/user_stories.md)
(US01–US05) oraz na diagramie przypadków użycia `docs/user-stories_and_use-case/usecase.jpg`.

---

## ADR-001: Architektura klient–serwer (SPA + REST API) w jednym repozytorium

**Status:** Zaakceptowana · **Data:** 2026-10-24

### Kontekst

SecretGoals to aplikacja webowa z kontami użytkowników, danymi współdzielonymi między nimi (feed
społeczności, komentarze, wsparcie) i interfejsem dla telefonu i komputera. Budujemy ją we dwójkę
w ramach jednego semestru, więc zależało nam na architekturze, którą łatwo ogarnąć i uruchomić
jednym poleceniem.

### Decyzja

- Podzieliliśmy aplikację na dwie części: **klienta** (Single Page Application w przeglądarce) i
  **serwer** (REST API), które komunikują się przez HTTP i JSON.
- Obie części trzymamy w **jednym repozytorium** (monorepo bez narzędzi typu Nx/Turborepo):
  `client/`, `server/`, `docs/`, a w katalogu głównym wspólne skrypty i konfiguracja jakości kodu.
- W trybie deweloperskim `npm run dev` uruchamia oba procesy przez `concurrently`. Serwer Vite
  (port 5173) przekazuje żądania `/api/*` do Expressa (port 5000) przez proxy, więc klient zawsze
  woła względne adresy `/api/...`.

### Rozważone alternatywy

- **Aplikacja renderowana po stronie serwera (np. Next.js, szablony EJS):** jedna technologia, ale
  więcej „magii” frameworka i trudniej rozdzielić pracę na frontend i backend.
- **Osobne repozytoria dla klienta i serwera:** dwa razy więcej konfiguracji i trudniej trzymać
  zgodne wersje i wspólne standardy.
- **Backend-as-a-Service (Firebase, Supabase):** mniej kodu, ale chcieliśmy samodzielnie
  zaprojektować architekturę, model danych i API.

### Konsekwencje

- (+) Wyraźny podział odpowiedzialności: UI w `client/`, logika i dane w `server/`.
- (+) `git clone`, `npm run install:all` i `npm run dev` wystarczą, żeby uruchomić całość.
- (+) Proxy Vite eliminuje problemy z CORS i adresami w trybie deweloperskim.
- (−) Trzy pliki `package.json` (root, client, server) i trzy `npm install` (skrypt `install:all`).
- (−) Typy danych API na razie opisujemy osobno w kliencie i na serwerze (ADR-017).

---

## ADR-002: Frontend: React + Vite + Tailwind CSS

**Status:** Zaakceptowana · **Data:** 2026-10-24 (zmieniona 2026-10-29)

### Kontekst

Prototyp UI v2 (`docs/prototypes/`) zakłada wiele interaktywnych widoków (przełącznik celów, feed
w stylu rolek, statystyki, popupy) w dwóch układach: telefon i desktop. Potrzebowaliśmy biblioteki
komponentowej z dużą społecznością i wygodnego sposobu na responsywne style.

### Decyzja

- Wybraliśmy **React 19** jako bibliotekę UI, z komponentami funkcyjnymi i hookami.
- **Vite** jako narzędzie budowania i serwer deweloperski (szybki start, HMR).
- **Tailwind CSS v4** (plugin `@tailwindcss/vite`) do stylowania, z kolorami i fontami z
  prototypu v2 (`#0F1115`, `#5BD69B`, Bricolage Grotesque, Inter).
- **Lucide** (`lucide-react`) jako jedyna biblioteka ikon.
- Piszemy w **TypeScripcie (TSX)**, szczegóły w ADR-017.

### Rozważone alternatywy

- **Vue / Svelte:** prostsza składnia, ale mniejszy ekosystem i mniej gotowych rozwiązań niż w
  React.
- **Create React App:** porzucony przez twórców, wolniejszy od Vite.
- **CSS Modules / zwykły CSS:** więcej plików i ręcznie pisanych media queries przy dwóch układach.

### Konsekwencje

- (+) Duża społeczność, łatwo znaleźć przykłady i pomoc.
- (+) Responsywność prefiksami Tailwinda (`md:`, `lg:`) bez osobnych arkuszy.
- (+) React, React Router i Lucide mają wbudowane typy, więc edytor podpowiada propsy komponentów.
- (−) Długie listy klas Tailwinda w JSX, które ograniczamy wydzielaniem komponentów.

---

## ADR-003: Backend: Node.js + Express

**Status:** Zaakceptowana · **Data:** 2026-10-24 (zmieniona 2026-10-29)

### Kontekst

Serwer ma udostępniać REST API dla kilku zasobów (użytkownicy, cele, postępy, posty, komentarze,
wsparcie) i obsługiwać logowanie. Obciążenie będzie niewielkie, a frontend piszemy w
TypeScripcie, więc chcieliśmy jednego języka w całym projekcie.

### Decyzja

- Wybraliśmy **Node.js + Express 4** w **TypeScripcie** (ADR-017), z modułami ES (`import`/`export`).
- Konfigurację trzymamy w zmiennych środowiskowych z pliku `server/.env` (`dotenv`). Wzór jest w
  `server/.env.example`, a prawdziwy `.env` nie trafia do repozytorium.
- W trybie deweloperskim serwer uruchamia `tsx watch` (zastępuje `nodemon`), który restartuje go
  po zmianach.

### Rozważone alternatywy

- **NestJS:** dobra struktura, ale dużo pojęć (moduły, dekoratory, DI) i narzuca własną
  architekturę, a my chcieliśmy prostego przepływu żądania.
- **Fastify:** szybszy, ale mniej materiałów i przykładów.
- **Python (Django/FastAPI) lub Java (Spring):** drugi język w projekcie, brak wspólnego kodu i
  narzędzi z frontendem.

### Konsekwencje

- (+) Jeden język (TypeScript) w całym projekcie.
- (+) Express jest minimalny i dobrze udokumentowany, przepływ żądania jest łatwy do prześledzenia.
- (−) Express niczego nie narzuca, więc strukturę kodu ustaliliśmy sami (ADR-005).
- (−) Express 4 nie łapie błędów z funkcji `async` automatycznie, więc każdy kontroler ma
  `try/catch` albo przekazuje błąd do middleware obsługi błędów (ADR-006).

---

## ADR-004: Baza danych: SQLite + Prisma ORM

**Status:** Zaakceptowana · **Data:** 2026-10-24 (uzupełniona 2026-11-08)

### Kontekst

Nasze dane są relacyjne (użytkownik ma cele, cel ma wpisy postępu, posty mają komentarze i
wsparcie). Chcieliśmy, żeby baza działała na naszych komputerach bez instalowania serwera bazy
danych.

### Decyzja

- Wybraliśmy **SQLite** z plikiem `server/prisma/dev.db` (poza repozytorium, `.gitignore`).
- Do bazy sięgamy wyłącznie przez **Prisma ORM**. Schemat jest w
  `server/prisma/schema.prisma`, a jedna współdzielona instancja klienta w `server/src/prisma.ts`.
- Od Prisma 7 (2026-11-08): adres bazy, ścieżka migracji i seed są w `server/prisma.config.ts`,
  klient generuje się do `server/src/generated/prisma` (poza repozytorium, tworzy go
  `npm install`), a z plikiem SQLite łączy się przez adapter `@prisma/adapter-better-sqlite3`.
  `DATABASE_URL` jest liczony od folderu `server/` (`file:./prisma/dev.db`).
- Identyfikatory rekordów to **UUID** (`@default(uuid())`), a nie kolejne liczby, żeby z adresu
  URL nie dało się odczytać liczby użytkowników ani zgadywać cudzych zasobów.
- Surowych zapytań SQL (`$queryRaw`) używamy tylko wyjątkowo (np. w health checku).

### Rozważone alternatywy

- **PostgreSQL / MySQL:** pełniejsze możliwości, ale wymagają instalacji serwera bazy.
- **MongoDB:** nasze dane są wyraźnie relacyjne, a dokumentowa baza utrudniłaby relacje i spójność.
- **Sequelize / Knex / czysty SQL:** więcej ręcznego kodu, brak tak czytelnego schematu i
  podpowiedzi jak w Prisma.

### Konsekwencje

- (+) Zero instalacji: baza to jeden plik, każdy z nas ma własną lokalną kopię.
- (+) Schemat Prisma jest jednocześnie dokumentacją modelu danych i podstawą ERD.
- (+) Prisma Studio (`npm run prisma:studio`) pozwala podejrzeć dane bez pisania SQL.
- (+) Prisma generuje typy TypeScript dla modeli, więc zapytania do bazy są sprawdzane przy
  kompilacji.
- (−) SQLite nie obsługuje typu `enum` w Prisma, więc typy wyliczeniowe zapisujemy jako `String`,
  w kodzie opisujemy je typem unii (np. `'daily_streak' | 'amount'`) i sprawdzamy w walidacji
  (ADR-009).
- (−) Ograniczona współbieżność zapisów, wystarczająca w naszej skali. Gdybyśmy kiedyś zmieniali
  bazę, Prisma ogranicza zmianę głównie do `provider` w schemacie.

---

## ADR-005: Warstwy backendu: routes → controllers → services → Prisma

**Status:** Zaakceptowana · **Data:** 2026-10-24

### Kontekst

Express nie narzuca struktury kodu. Chcieliśmy od początku ustalić, gdzie trafia jaka logika, żeby
kod był przewidywalny dla nas obojga, łatwy do przeglądania w PR-ach i żeby nie skończyło się
całym API w jednym `index.ts`.

### Decyzja

Podzieliliśmy kod serwera na warstwy, z których każda ma jedną odpowiedzialność:

| Warstwa     | Katalog                   | Odpowiedzialność                                                                    |
| :---------- | :------------------------ | :---------------------------------------------------------------------------------- |
| Routes      | `server/src/routes/`      | Mapowanie metody i ścieżki na kontroler, podpięcie middleware (np. `requireAuth`)   |
| Middleware  | `server/src/middleware/`  | Logika wspólna dla wielu tras: autoryzacja, obsługa błędów                          |
| Controllers | `server/src/controllers/` | Odczyt `req`, walidacja wejścia, wywołanie serwisu, ustawienie statusu i `res.json` |
| Services    | `server/src/services/`    | Logika biznesowa i zapytania Prisma, bez `req` i `res`                              |
| Prisma      | `server/src/prisma.ts`    | Jedna instancja klienta bazy                                                        |

Reguły:

- Zależności idą tylko w dół: route → controller → service → prisma. Serwis nie wie nic o HTTP.
- Jeden plik na zasób w każdej warstwie: `routes/goals.ts`, `controllers/goalsController.ts`,
  `services/goalsService.ts`.
- Kontroler nie importuje `prisma` bezpośrednio (wyjątek: `healthController`, który sprawdza samo
  połączenie z bazą).

Zapytania o cele są w `services/goalsService.ts`, a `goalsController.ts` tylko je wywołuje.

### Rozważone alternatywy

- **Wszystko w kontrolerach (2 warstwy):** mniej plików, ale logika biznesowa (np. liczenie serii)
  miesza się z obsługą HTTP i trudno ją ponownie użyć.
- **Podział według funkcji (`features/goals/...`):** wygodny w dużych projektach, ale przy kilku
  zasobach warstwy są czytelniejsze i odpowiadają diagramowi komponentów.

### Konsekwencje

- (+) Wiadomo, gdzie szukać kodu i gdzie dodać nowy, a w review łatwo sprawdzić, czy coś jest w
  dobrej warstwie.
- (+) Struktura bezpośrednio przekłada się na diagram komponentów (widok deweloperski).
- (+) Serwisy można testować bez uruchamiania serwera HTTP.
- (−) Więcej plików przy prostych operacjach CRUD.

---

## ADR-006: Kontrakt REST API pod `/api` w formacie JSON

**Status:** Zaakceptowana · **Data:** 2026-10-24 (uzupełniona 2026-10-29)

### Kontekst

Frontend i backend rozwijamy równolegle. Bez wspólnych zasad każdy endpoint zwracałby błędy i dane
w innym kształcie, a klient musiałby obsługiwać każdy przypadek osobno.

### Decyzja

- Wszystkie endpointy są pod prefiksem `/api`, a zasoby to rzeczowniki w liczbie mnogiej:
  `/api/auth`, `/api/goals`, `/api/goals/:id/progress`, `/api/feed`, `/api/posts/:id/comments`,
  `/api/posts/:id/support`.
- Metody HTTP stosujemy zgodnie z przeznaczeniem: `GET` odczyt, `POST` utworzenie, `PATCH`
  częściowa zmiana, `DELETE` usunięcie.
- Treść żądań i odpowiedzi to JSON. Daty w formacie ISO 8601 (UTC).
- Kody odpowiedzi: `200` OK, `201` utworzono, `204` brak treści, `400` błędne dane, `401`
  niezalogowany, `403` brak uprawnień, `404` nie znaleziono, `409` konflikt (np. zajęty e-mail),
  `500` błąd serwera.
- Błędy zawsze mają jeden kształt: `{ "error": "Komunikat dla użytkownika po polsku" }`, a przy
  błędach walidacji dodatkowo `"fields": { "title": "Tytuł celu jest wymagany" }`.
- Szczegóły techniczne błędów (stack trace, komunikaty Prismy) trafiają tylko do logów serwera
  (`console.error`), nigdy do odpowiedzi.
- Na końcu łańcucha w `index.ts` dodajemy jeden middleware obsługi błędów, który zamienia
  nieobsłużony wyjątek na `500` w powyższym formacie.
- Listy, które mogą rosnąć (feed, komentarze), zwracamy stronami: parametry `limit` i `cursor`
  (identyfikator ostatniego elementu), w odpowiedzi `{ "items": [...], "nextCursor": "..." }`.

### Rozważone alternatywy

- **GraphQL:** elastyczne zapytania, ale dodatkowa warstwa narzędzi, niepotrzebna przy kilku
  zasobach.
- **Brak ustalonego formatu błędów:** prostsze na start, ale każdy formularz w kliencie musiałby
  inaczej czytać błędy.

### Konsekwencje

- (+) Frontend ma jedną funkcję obsługi błędów (ADR-013).
- (+) API łatwo opisać na diagramach sekwencji i komunikacji.
- (+) Stronicowanie kursorem pasuje do feedu przewijanego jak rolki (dociąganie kolejnych wpisów).
- (+) Middleware `errorHandler` (`server/src/middleware/errorHandler.ts`) i klasa `HttpError`
  pilnują jednego formatu błędów w całym API.

---

## ADR-007: Anonimowość: alias publiczny, e-mail tylko do logowania

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Anonimowość to główny wyróżnik SecretGoals (z naszego badania rynku: „Zero-PII” w warstwie
publicznej). Jednocześnie US01 zakłada rejestrację e-mailem i hasłem. Użytkownik nie może być
rozpoznawalny dla innych, ale musi móc zalogować się na swoje konto z dowolnego urządzenia.

### Decyzja

- Rozdzieliliśmy dane konta na dwie warstwy:
  - **prywatną:** e-mail, hash hasła i powiązania z kontami Google/Facebook (ADR-016), używane
    wyłącznie do logowania,
  - **publiczną:** losowo generowany **alias** (np. `CichyLis42`) widoczny przy celach, postach i
    komentarzach.
- Alias generuje serwer (przymiotnik + rzeczownik + liczba) i sprawdza jego unikalność.
  Formularz rejestracji pobiera wolny alias z `GET /api/auth/alias`, a „Losuj” prosi o kolejny;
  wybrany alias idzie w `POST /api/auth/register`. Serwer przyjmuje tylko alias w formacie z
  generatora (słowa z naszych list), a zajęty odrzuca kodem 409. Użytkownik może wylosować nowy
  alias w profilu, ale nie wpisuje własnego, co zmniejsza ryzyko, że poda prawdziwe imię.
- **Żaden endpoint poza `GET /api/auth/me` (dane zalogowanego o sobie) nie zwraca e-maila.**
  Jedyny wyjątek to `GET /api/profile/export`, czyli kopia własnych danych (ADR-025).
  Serwisy zwracające dane innych użytkowników wybierają pola jawnie (`select: { id, alias }`),
  zamiast zwracać cały obiekt `User`.
- Nie zbieramy imienia, nazwiska, zdjęcia, numeru telefonu ani lokalizacji, także przy logowaniu
  przez Google/Facebook. Nie ma wyszukiwania użytkowników po e-mailu.
- Cel ma flagę widoczności (`isPublic`). Prywatny cel i jego wpisy nie pojawiają się w feedzie ani
  w dopasowaniu rówieśnika (ADR-012).

### Rozważone alternatywy

- **Konto bez e-maila (sam alias + hasło)**, jak w pierwotnej propozycji wartości z zajęć 1:
  maksymalna anonimowość, ale brak możliwości odzyskania konta i sprzeczność z US01.
- **Szyfrowanie lub hashowanie e-maila w bazie:** lepsza ochrona przy wycieku bazy, ale komplikuje
  logowanie i ewentualny reset hasła. Możemy do tego wrócić osobnym ADR-em.

### Konsekwencje

- (+) Realizuje US01 (scenariusz 2: e-mail niewidoczny dla innych).
- (+) Jasna reguła do review: każde zapytanie o dane innego użytkownika ma `select` bez `email` i
  `passwordHash`.
- (−) Pomyłka w jednym endpoincie (zwrócenie całego `User`) łamie anonimowość, dlatego sprawdzamy
  to przy każdym review.
- (−) E-mail jest w bazie w postaci jawnej, więc plik bazy traktujemy jako dane wrażliwe (nie
  commitujemy go i nie wysyłamy).

---

## ADR-008: Uwierzytelnianie: hasło (bcrypt) + JWT w ciasteczku httpOnly

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Większość historii użytkownika (US02–US05) zaczyna się od „użytkownik jest zalogowany”, a kolejnym
krokiem w projekcie jest rejestracja i logowanie (US01). Chcieliśmy rozwiązania bezpiecznego na
rozsądnym poziomie, bez zewnętrznych usług i bez przechowywania sesji na serwerze.

### Decyzja

- Hasła hashujemy biblioteką **bcrypt** (`bcryptjs`, koszt 10). Nigdy nie zapisujemy ani nie
  logujemy hasła w postaci jawnej.
- Po poprawnym logowaniu lub rejestracji serwer wystawia **JWT** (`jsonwebtoken`) z `userId` i
  czasem ważności 7 dni, podpisany sekretem `JWT_SECRET` z `server/.env`.
- Token trafia do **ciasteczka `httpOnly`, `sameSite=lax`** (w produkcji także `secure`), a nie do
  `localStorage`, więc skrypt na stronie nie ma do niego dostępu (ochrona przed kradzieżą tokenu
  przez XSS). Ciasteczko czyta `cookie-parser`.
- Endpointy:
  - `POST /api/auth/register` – e-mail + hasło → tworzy konto z aliasem, ustawia ciasteczko, `201`,
  - `POST /api/auth/login` – e-mail + hasło → ustawia ciasteczko, `200`,
  - `POST /api/auth/logout` – czyści ciasteczko, `204`,
  - `GET /api/auth/me` – dane zalogowanego (`id`, `alias`, `email`) albo `401`.
- Middleware `requireAuth` (`server/src/middleware/requireAuth.ts`) weryfikuje token, ustawia
  `req.userId` i zwraca `401`, gdy token jest nieprawidłowy. Podpinamy go w plikach `routes/` do
  każdej trasy wymagającej logowania.
- Właściciela zasobu bierzemy **zawsze z `req.userId`**, nigdy z treści żądania (np. `userId` w
  body jest ignorowane).
- Przy błędnym logowaniu zwracamy ten sam komunikat dla złego e-maila i złego hasła („Nieprawidłowy
  e-mail lub hasło”), żeby nie zdradzać, czy konto istnieje.
- Minimalne wymagania: poprawny format e-maila, hasło min. 8 znaków.
- Ten sam mechanizm (JWT w ciasteczku) wykorzystuje logowanie przez Google i Facebook (ADR-016).

### Rozważone alternatywy

- **Sesje po stronie serwera (`express-session` + tabela sesji):** łatwe wylogowanie ze wszystkich
  urządzeń, ale dodatkowy magazyn sesji i konfiguracja.
- **JWT w `localStorage` + nagłówek `Authorization`:** popularne w tutorialach, ale token jest
  dostępny dla każdego skryptu na stronie.
- **Zewnętrzny dostawca (Auth0, Firebase Auth, Clerk):** mniej kodu, ale dane logowania u strony
  trzeciej i mniej kontroli nad tym, co o użytkowniku przechowujemy.

### Konsekwencje

- (+) Serwer nie przechowuje sesji, wystarczy sprawdzić podpis tokenu.
- (+) Dzięki proxy Vite klient i API są pod tym samym adresem, więc ciasteczka działają bez
  dodatkowej konfiguracji CORS.
- (−) Wylogowanie usuwa ciasteczko, ale wystawiony token jest ważny do wygaśnięcia (akceptujemy to
  na tym etapie).
- (−) Ciasteczka wymagają ochrony przed CSRF. Uznaliśmy, że `sameSite=lax` i to, że zmiany stanu
  idą tylko przez `POST/PATCH/DELETE` z JSON, wystarczą w naszym zakresie.
- (−) Na razie nie mamy resetu hasła ani weryfikacji e-maila (możliwy przyszły ADR).

---

## ADR-009: Walidacja danych na serwerze i w kliencie

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Kryteria akceptacji wymagają odrzucania błędnych danych (US02: cel bez nazwy, US04: pusty
komentarz). Formularz w przeglądarce można obejść, wysyłając żądanie bezpośrednio do API, więc
sama walidacja w kliencie nie wystarczy.

### Decyzja

- **Serwer zawsze waliduje** każde wejście w kontrolerze, przed wywołaniem serwisu, i zwraca `400`
  w formacie z ADR-006 (`error` + `fields`). To serwer jest źródłem prawdy.
- **Klient waliduje to samo** przed wysłaniem, dla wygody użytkownika (natychmiastowy komunikat pod
  polem). Walidacja w kliencie nie zastępuje serwerowej.
- Teksty przycinamy (`trim`) przed sprawdzeniem, więc „ ” to pusty komentarz.
- Limity długości: tytuł celu do 100 znaków, opis do 1000, komentarz do 500.
- Reguły celu (US02, uzupełnione 2026-11-08): wartość docelowa zależy od typu (seria dzienna bez
  wartości, cel kwotowy w PLN większy od 0, licznik tygodniowy 1–7), termin w formacie
  `YYYY-MM-DD` od dziś (czas polski) do 5 lat naprzód, najwyżej 5 aktywnych celów na konto (`409`).
  Pełny kontrakt: [`docs/api/goals.md`](api/goals.md).
- Na razie walidację piszemy ręcznie (proste `if`). Gdy reguł przybędzie, wprowadzimy bibliotekę
  schematów (np. Zod) osobnym ADR-em.

### Rozważone alternatywy

- **Tylko walidacja w kliencie:** łatwo obejść, łamie kryteria akceptacji.
- **Zod od razu:** czytelne schematy współdzielone przez obie strony, ale przy kilku formularzach
  to więcej konfiguracji niż korzyści.

### Konsekwencje

- (+) Kryteria US02 i US04 są spełnione niezależnie od klienta.
- (−) Reguły są zapisane dwa razy (serwer i klient) i mogą się rozjechać, więc w review
  sprawdzamy, czy limity są takie same.

---

## ADR-010: Zmiany schematu bazy przez migracje Prisma

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Do tej pory synchronizowaliśmy schemat poleceniem `prisma db push`, które nie zostawia historii
zmian. Przy logowaniu i kolejnych historiach schemat będzie się często zmieniał, a każde z nas ma
własną lokalną bazę. Bez historii zmian trudno odtworzyć u siebie bazę po zmianach drugiej osoby.

### Decyzja

- Od implementacji rejestracji zmieniamy schemat przez **`prisma migrate dev --name <opis>`**.
  Wygenerowane pliki w `server/prisma/migrations/` **commitujemy** razem ze zmianą schematu.
- Po pobraniu zmian z repozytorium wystarczy `npx prisma migrate dev`, żeby lokalna baza miała
  aktualny schemat.
- Nie edytujemy ręcznie zacommitowanych migracji. Błąd poprawiamy nową migracją.
- Dane testowe ładuje skrypt seed (`server/prisma/seed.ts`, `npx prisma db seed`), a nie ręczne
  wpisy w Prisma Studio.
- Do skryptów `package.json` dodajemy `prisma:migrate`, a `prisma:push` zostaje tylko do
  jednorazowych eksperymentów.

### Rozważone alternatywy

- **Zostać przy `db push`:** szybsze przy prototypowaniu, ale bez historii i z ryzykiem utraty
  danych przy zmianach.

### Konsekwencje

- (+) Historia zmian schematu w Git i spójne bazy u nas obojga.
- (+) Seed daje powtarzalne dane do demonstracji na zajęciach.
- (−) Przy przejściu trzeba utworzyć migrację bazową (lokalna `dev.db` może zostać zresetowana).
- (−) Konflikty migracji przy równoległej pracy na dwóch gałęziach rozwiązujemy ręcznie, dlatego
  zmiany schematu robimy w jednym PR naraz.

---

## ADR-011: Model danych i feed oparty na tabeli `Post`

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Obecny schemat ma tylko `User` (alias) i `Goal` (z polem `streak`). Historie US01–US05 i prototyp
v2 wymagają konta z logowaniem, różnych typów celów (seria dzienna, cel kwotowy, licznik
tygodniowy), historii postępów z komentarzem, feedu społeczności, komentarzy i „wsparcia”.

Na start feed ma pokazywać proste rzeczy: nowe publiczne cele, meldunki z postępów, kamienie
milowe i poradniki. Wiemy jednak, że będziemy chcieli go rozbudowywać (np. rolki z wideo, ankiety,
inne rodzaje wpisów), więc model powinien pozwalać dodać nowy rodzaj wpisu bez przebudowy
komentarzy, wsparcia i samego feedu.

### Decyzja

Model danych opiera się na encjach (szczegóły pól pokaże diagram ERD):

| Encja           | Najważniejsze pola                                                                                            | Historia   |
| :-------------- | :------------------------------------------------------------------------------------------------------------ | :--------- |
| `User`          | `id`, `email` (unikalny, opcjonalny), `passwordHash` (opcjonalny), `alias` (unikalny), `role`, `createdAt`    | US01       |
| `AuthAccount`   | `userId`, `provider` (`google` / `facebook`), `providerUserId` (unikalna para z `provider`)                   | US01       |
| `Goal`          | `id`, `userId`, `title`, `description`, `type`, `category`, `targetValue`, `targetDate`, `isPublic`, `status`, `completedReason` | US02, US03, US05 |
| `ProgressEntry` | `id`, `goalId`, `day`, `kind`, `value`, `note` (komentarz do postępu), `isShared`, `createdAt`                | US03       |
| `Post`          | `id`, `authorId`, `type`, `goalId?`, `progressEntryId?`, `milestone?`, `content?`, `createdAt`                | US03, US04, US05 |
| `Comment`       | `id`, `postId`, `authorId`, `content`, `createdAt`                                                            | US04       |
| `Support`       | `postId`, `userId` (unikalna para), `createdAt`                                                               | US05       |

**Feed to tabela `Post`.** Każdy wpis widoczny w społeczności jest rekordem `Post` z polem `type`,
który mówi, czym jest wpis:

| `type`      | Kiedy powstaje                                                   | Powiązanie        |
| :---------- | :--------------------------------------------------------------- | :---------------- |
| `goal`      | Automatycznie przy utworzeniu publicznego celu („cel jako post”) | `goalId`          |
| `progress`  | Przy wpisie z notatką pokazaną kibicom w celu publicznym (meldunek, ADR-019) | `progressEntryId` |
| `milestone` | Automatycznie, gdy cel publiczny osiągnie próg z ADR-019 (np. 21 dni serii) | `goalId`, `progressEntryId` wpisu, który go wywołał, `milestone` |
| `guide`     | Poradnik dodany przez konto zespołu (`User.role = 'team'`)       | `content`         |

Zasady modelu:

- **Komentarze i wsparcie zawsze wskazują na `Post`**, niezależnie od jego typu. „Wspieram” przy
  celu to `Support` na poście typu `goal` tego celu.
- Posty typu `goal`, `progress` i `milestone` tworzy **serwis**, a nie klient (np. `goalsService`
  przy zapisie publicznego celu). Gdy cel staje się prywatny, serwis usuwa jego posty z feedu.
- **Nowy rodzaj wpisu** (np. rolka z wideo, ankieta) to nowa wartość `type` plus, jeśli potrzeba,
  osobna tabela z dodatkowymi danymi powiązana z `Post` (np. `PostMedia`). Komentarze, wsparcie,
  stronicowanie i endpoint `/api/feed` działają bez zmian.
- Feed (`GET /api/feed`) to lista postów od najnowszych, stronicowana kursorem (ADR-006), z filtrem
  typu („Kamienie milowe”, „Poradniki”) i kategorii celu („Podobne cele”, ADR-012).
- **Seria i postęp są wyliczane z `ProgressEntry`**, a nie trzymane jako licznik w `Goal`. Pole
  `Goal.streak` usuwamy przy pierwszej migracji (ADR-010), żeby licznik nie rozjechał się z
  historią.
- `Goal.type`: `daily_streak` | `amount` | `weekly_count` (string, ADR-004). Od niego zależą
  przyciski aktualizacji postępu w UI.
- `Goal.userId` staje się wymagane, bo po wprowadzeniu logowania każdy cel ma właściciela.
- Usunięcie użytkownika usuwa kaskadowo jego cele, wpisy postępu, posty, komentarze i wsparcie.

### Rozważone alternatywy

- **Feed składany z kilku tabel bez `Post`** (publiczne cele + udostępnione wpisy postępu): mniej
  tabel na start, ale każdy nowy rodzaj wpisu wymagałby zmian w zapytaniu feedu oraz w `Comment` i
  `Support`, które musiałyby wskazywać na kilka różnych tabel.
- **Osobna tabela dla każdego rodzaju wpisu** (`GoalPost`, `MilestonePost`, ...): czytelne pola, ale
  feed wymaga łączenia wielu tabel, a komentarze i wsparcie trzeba by powielać.
- **Licznik serii w `Goal`:** prostsze odczyty, ale łatwo o niespójność przy edycji historii.

### Konsekwencje

- (+) Model pokrywa historie US01–US05 i jest podstawą ERD oraz DFD.
- (+) Rozbudowa feedu o nowe rodzaje treści nie wymaga zmian w komentarzach, wsparciu ani
  stronicowaniu.
- (+) Statystyki (seria, procent realizacji, mapa aktywności) liczy jeden serwis z historii wpisów.
- (−) Część danych jest powiązana dwa razy (cel i jego post), więc serwisy muszą pilnować spójności
  (np. przy zmianie widoczności celu).
- (−) Większość pól `Post` jest opcjonalna i ich znaczenie zależy od `type`, co sprawdzamy w
  walidacji (ADR-009).
- (−) Wyliczanie serii przy każdym odczycie, akceptowalne w naszej skali.

---

## ADR-012: Dopasowanie „rówieśnika” (US05) po kategorii celu

**Status:** Zaakceptowana · **Data:** 2026-10-29 (uzupełniona 2026-11-08 i 2026-12-31)

### Kontekst

US05 zakłada, że na ekranie celu użytkownik automatycznie widzi wpis innej osoby z podobnym celem.
Musieliśmy zdefiniować „podobieństwo” tak, żeby dało się je zaimplementować i przetestować.

### Decyzja

- Przy tworzeniu celu użytkownik wybiera **kategorię** z zamkniętej listy, zapisywaną w
  `Goal.category`. Przy US02 przyjęliśmy listę z prototypu v2: `nalog`, `finanse`, `sport`,
  `kariera`, `zdrowie`, `inne` (jedno źródło na serwerze: `server/src/domain/goalRules.ts`).
  Gdy klient nie poda kategorii, serwer zapisuje `inne`.
- Rówieśnik to **publiczny cel innego użytkownika w tej samej kategorii** (i tego samego typu, jeśli
  taki istnieje), z aktywnością (wpis postępu) w ostatnich 7 dniach, licząc dzisiejszy. Cel musi być
  aktywny: zakończone i zarchiwizowane pomijamy.
- Spośród pasujących wybieramy losowo, ale **wynik jest stały przez cały dzień** dla danego celu
  (najmniejszy skrót SHA-256 z id celu, dnia i id kandydata). Dzięki temu po „Wspieram” i po
  odświeżeniu ekranu użytkownik widzi tę samą osobę, a następnego dnia może zobaczyć kogoś innego.
- Szanujemy ustawienia profilu (ADR-025): kto ukrył się w „Podobne cele”, nie jest rówieśnikiem, a
  tekst kamieni milowych pokazujemy tylko, gdy autor ich nie ukrył.
- Odpowiada za to `GET /api/goals/:id/peer`, który zwraca post celu rówieśnika (alias, tytuł,
  statystyki; ten sam obiekt co w feedzie) i jego ostatnią udostępnioną notatkę, albo `204`, gdy nikt
  nie pasuje (UI pokazuje wtedy stan „Szukamy kogoś z podobnym celem”). Notatki, której autor nie
  udostępnił, nie zwracamy. Kontrakt: [`docs/api/peer.md`](api/peer.md).
- Przycisk „Wspieram” tworzy rekord `Support` dla tego posta (`POST /api/posts/:id/support`).
  Ponowne kliknięcie nie tworzy duplikatu. Cofnięcie to `DELETE` na tym samym adresie (ADR-023, wdrożone w US04).

### Rozważone alternatywy

- **Podobieństwo tekstu tytułów (wyszukiwanie pełnotekstowe, embeddingi, AI):** lepsze dopasowania,
  ale złożone, trudne do przetestowania i zależne od zewnętrznych usług.
- **Tagi wpisywane przez użytkownika:** elastyczne, ale literówki i synonimy psują dopasowanie.
- **Nowe losowanie przy każdym żądaniu:** prostsze, ale karta zmieniałaby osobę po każdym
  odświeżeniu, także zaraz po kliknięciu „Wspieram”.
- **Zapamiętanie pary w bazie:** stały rówieśnik na dłużej, ale wymaga nowej tabeli i obsługi osób,
  które przestały być aktywne.

### Konsekwencje

- (+) Prosta, deterministyczna reguła, łatwa do pokazania na diagramie sekwencji.
- (+) Lista kategorii służy też do filtra „Podobne cele” w społeczności.
- (−) Dopasowanie jest zgrubne (wszyscy w kategorii `zdrowie` są „podobni”).
- (−) Do dopasowania trafiają tylko cele publiczne, zgodnie z ADR-007.

---

## ADR-013: Frontend: routing, stan i komunikacja z API

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Prototyp v2 ma widoki: Logowanie/Rejestracja, Cele, Społeczność, Profil, z nawigacją dolną na
telefonie i boczną na desktopie. Obecnie klient ma jeden komponent `App.jsx` z testem połączenia,
więc ustalamy strukturę, zanim zaczniemy dodawać widoki.

### Decyzja

- Do nawigacji używamy **React Router** (`/login`, `/goals`, `/community`, `/profile`). Widoki
  chronione przekierowują niezalogowanego na `/login`.
- Struktura katalogów `client/src/` (już założona):
  - `pages/` – jeden plik na widok (`GoalsPage.tsx`, `CommunityPage.tsx`, ...),
  - `components/` – komponenty wielokrotnego użytku (`GoalCard.tsx`, `BottomNav.tsx`, ...),
  - `hooks/` – własne hooki z logiką i pobieraniem danych (`useGoals.ts`, `useAuth.ts`),
  - `api/` – **jedyne miejsce, w którym wywołujemy `fetch`**. Wspólna funkcja `apiRequest` dodaje
    `credentials: 'include'` i nagłówek JSON oraz zamienia odpowiedź z błędem (ADR-006) na wyjątek
    z komunikatem.
- Stan globalny to tylko zalogowany użytkownik w **React Context** (`AuthContext`). Resztę stanu
  trzymają komponenty i hooki (`useState`, `useEffect`). Nie używamy Reduxa.
- Komponenty w `pages/` i `components/` nie wołają `fetch` bezpośrednio, tylko funkcje z `api/`
  (zwykle przez hook).

### Rozważone alternatywy

- **Redux / Zustand:** niepotrzebne przy jednym globalnym stanie (zalogowany użytkownik).
- **TanStack Query:** cache i odświeżanie danych, ale na tym etapie wystarczą nam zwykłe hooki.
  Możemy go wprowadzić później osobnym ADR-em, np. przy rozbudowie feedu.
- **Przełączanie widoków przez `useState` bez routera:** brak adresów URL, przycisk „wstecz” nie
  działa i nie da się wysłać linku do widoku.

### Konsekwencje

- (+) Jasne miejsca na kod: wygląd w `components/`, widok w `pages/`, dane w `hooks/` i `api/`.
- (+) Zmiana adresu lub formatu API dotyka tylko plików w `api/`.
- (−) Dodatkowa zależność `react-router` i obsługa tras chronionych.

---

## ADR-014: Responsywny web zamiast aplikacji mobilnej

**Status:** Zaakceptowana · **Data:** 2026-10-24

### Kontekst

Z habit trackera korzysta się głównie na telefonie, ale SecretGoals budujemy jako aplikację
webową i nie chcieliśmy utrzymywać dwóch baz kodu. Prototyp v2 projektuje każdy ekran w wersji
telefon i desktop.

### Decyzja

- Robimy jedną aplikację webową, **mobile-first**, dostosowaną do desktopu przez breakpointy
  Tailwinda.
- Na telefonie nawigacja dolna, na desktopie boczna. Feed społeczności przewija się pionowo na
  obu.
- Nie robimy aplikacji natywnej ani React Native. PWA (instalacja na ekranie głównym) to możliwe
  rozszerzenie, ale nie jest wymagane.

### Rozważone alternatywy

- **Aplikacja natywna / React Native:** lepsze doświadczenie na telefonie, ale osobny kod i
  publikacja w sklepach, poza zakresem projektu.
- **Tylko widok mobilny:** prostsze, ale słabe doświadczenie na komputerze, na którym będziemy
  prezentować aplikację na zajęciach.

### Konsekwencje

- (+) Jedna baza kodu, działa wszędzie, gdzie jest przeglądarka.
- (−) Brak natywnych powiadomień push (przypomnienia o nawykach).
- (−) Każdy widok sprawdzamy w dwóch szerokościach ekranu.

---

## ADR-015: Jakość kodu: Oxlint, Prettier, Husky i review przez Pull Request

**Status:** Zaakceptowana · **Data:** 2026-10-24 (uzupełniona 2026-10-29)

### Kontekst

Kod piszemy we dwójkę, równolegle i częściowo z pomocą narzędzi AI. Chcieliśmy, żeby styl i
podstawowe błędy pilnował automat, a w przeglądzie kodu skupiać się na logice i bezpieczeństwie
(np. żeby żaden endpoint nie ujawniał danych prywatnych).

### Decyzja

- **Oxlint** (konfiguracja `.oxlintrc.json` w katalogu głównym) – błędy `correctness` blokują
  commit, w kliencie dochodzą reguły hooków React i dostępności (`jsx-a11y`).
- **Prettier** – jednolite formatowanie (bez średników, pojedyncze cudzysłowy, 100 znaków).
- **Husky + lint-staged** – przed każdym commitem automatycznie `oxlint --fix` i
  `prettier --write` na zmienionych plikach.
- **Gałęzie i Pull Requesty:** nie pracujemy bezpośrednio na `main`. Zmiany trafiają przez gałąź
  `feature/<nazwa>` lub `fix/<nazwa>` i Pull Request, który przegląda druga osoba przed scaleniem.
- **Lista kontrolna review** (krótka, sprawdzana przy każdym PR):
  1. `npm run check` (linter, formatowanie i sprawdzenie typów) przechodzi bez błędów.
  2. Kod jest w odpowiedniej warstwie (ADR-005, ADR-013).
  3. Żaden endpoint nie zwraca `email` ani `passwordHash` innych użytkowników (ADR-007).
  4. Trasy zmieniające dane mają `requireAuth`, a właściciel jest brany z `req.userId` (ADR-008).
  5. Dane wejściowe są walidowane na serwerze (ADR-009).
  6. Zmiana schematu ma migrację (ADR-010).
  7. Brak sekretów, plików `.env` i baz `*.db` w commicie.
  8. Brak `any` i wyciszania błędów typów (`@ts-ignore`) bez komentarza z uzasadnieniem (ADR-017).

### Rozważone alternatywy

- **ESLint:** standard branżowy, ale wolniejszy i z bardziej złożoną konfiguracją niż Oxlint.
- **Commity bezpośrednio na `main`:** szybciej, ale bez szansy na wyłapanie błędów przed scaleniem.

### Konsekwencje

- (+) Styl i podstawowe błędy pilnuje automat, a review skupia się na logice i bezpieczeństwie.
- (+) Lista kontrolna łączy decyzje z tego pliku z codzienną pracą.
- (−) Hook pre-commit działa dopiero po `npm install` w katalogu głównym. Jeśli ktoś go pominie,
  niesformatowany kod wyłapie `npm run check` przy review.
- (−) Wymóg review spowalnia scalanie zmian.

---

## ADR-016: Logowanie przez Google i Facebook (OAuth 2.0)

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Rejestracja e-mailem i hasłem (ADR-008) to podstawa US01, ale logowanie jednym kliknięciem przez
Google lub Facebook obniża próg wejścia i zwalnia użytkownika z pamiętania kolejnego hasła.
Jednocześnie nie może to naruszyć anonimowości wobec innych użytkowników (ADR-007).

### Decyzja

- Obok e-maila i hasła dodajemy logowanie przez **Google** (OpenID Connect) i **Facebook**
  (OAuth 2.0). Wdrażamy je po działającej rejestracji e-mailem i hasłem.
- Przepływ obsługuje **Passport.js** (`passport-google-oauth20`, `passport-facebook`) w trybie bez
  sesji (`session: false`). Passport służy tylko do wymiany kodu z dostawcą, a po powrocie serwer
  wystawia **nasz własny JWT w ciasteczku**, tak samo jak w ADR-008. Reszta aplikacji (middleware
  `requireAuth`, `/api/auth/me`) nie wie, jak użytkownik się zalogował.
- Endpointy:
  - `GET /api/auth/google` i `GET /api/auth/facebook` – przekierowanie do dostawcy,
  - `GET /api/auth/google/callback` i `GET /api/auth/facebook/callback` – powrót od dostawcy,
    ustawienie ciasteczka i przekierowanie na `/goals`.
- Prosimy dostawcę o **minimalny zakres danych** (Google: `openid email`, Facebook: `email`).
  Zapisujemy tylko identyfikator użytkownika u dostawcy (`AuthAccount.providerUserId`) i e-mail.
  Nie pobieramy ani nie zapisujemy imienia, nazwiska ani zdjęcia profilowego.
- Alias generujemy tak samo jak przy zwykłej rejestracji. W interfejsie informujemy, że dane z
  Google/Facebooka nie są widoczne dla innych.
- Jeśli dostawca zwróci zweryfikowany e-mail, który ma już konto w SecretGoals, łączymy logowanie z
  tym kontem (nowy rekord `AuthAccount`). W przeciwnym razie tworzymy nowe konto. Konto założone
  przez Google/Facebook nie ma hasła (`passwordHash` jest pusty).
- Identyfikatory i sekrety aplikacji (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`) trzymamy w `server/.env`, a ich nazwy dopisujemy do
  `server/.env.example`.

### Rozważone alternatywy

- **Ręczna implementacja OAuth (bez Passporta):** pełna kontrola, ale więcej kodu związanego z
  bezpieczeństwem (parametr `state`, wymiana kodu, weryfikacja tokenu), w którym łatwo o błąd.
- **Firebase Auth / Auth0:** gotowe przyciski i obsługa wielu dostawców, ale dane logowania u
  strony trzeciej i drugi system tożsamości obok naszego JWT.
- **Tylko e-mail i hasło:** prościej, ale wygoda logowania jednym kliknięciem ma znaczenie przy
  aplikacji, do której wraca się codziennie.

### Konsekwencje

- (+) Szybsza rejestracja i brak kolejnego hasła do zapamiętania.
- (+) Jeden mechanizm sesji (JWT w ciasteczku) dla wszystkich metod logowania.
- (−) Google i Facebook wiedzą, że użytkownik korzysta z SecretGoals. Dla innych użytkowników
  pozostaje anonimowy, ale dlatego logowanie przez dostawcę jest opcją, a nie wymogiem.
- (−) Trzeba zarejestrować aplikację w Google Cloud Console i Meta for Developers oraz ustawić
  adresy powrotu (lokalnie `http://localhost:5173/api/auth/<dostawca>/callback`, przez proxy Vite).
- (−) Facebook nie zawsze zwraca e-mail. Takie konto powstaje bez e-maila (dlatego `User.email`
  jest opcjonalny) i nie da się go połączyć z istniejącym kontem.

### Aktualizacja (2026-12-19): wdrożenie Google

- Wdrożyliśmy na razie tylko **Google** (Facebook odłożony). Szczegóły i konfiguracja:
  [`docs/oauth-google.md`](oauth-google.md).
- Zamiast Passporta użyliśmy **krótkiej własnej implementacji** (Authorization Code + PKCE, `state`
  w ciasteczku httpOnly, `fetch` do endpointu tokenów Google). Passport w trybie `session: false`
  i tak wymagał własnego magazynu `state`, a nasz kod to dwa pliki z testami
  (`googleOAuthService.ts`, `googleAuthController.ts`), bez nowych zależności.
- Logowanie przez Google jest **opcjonalne w konfiguracji**: bez `GOOGLE_CLIENT_ID` i
  `GOOGLE_CLIENT_SECRET` serwer działa normalnie, `GET /api/auth/providers` zwraca
  `{ google: false }`, a przycisk „Kontynuuj z Google” pokazuje informację zamiast błędu.
- Po zalogowaniu przekierowujemy na `/cele` (nie `/goals`). Adres powrotu ustawia
  `GOOGLE_REDIRECT_URI`.

---

## ADR-017: TypeScript na frontendzie i backendzie

**Status:** Zaakceptowana · **Data:** 2026-10-29

### Kontekst

Pierwszy setup projektu powstał w JavaScripcie, ale od początku chcieliśmy pisać w TypeScripcie.
Model danych (ADR-011) ma sporo pól opcjonalnych i typów zależnych od pola `type`, a API zwraca
dane w ustalonym kształcie (ADR-006). Typy pozwalają wyłapać niezgodności w edytorze i przy
kompilacji, zanim trafią do PR.

### Decyzja

- Cały kod aplikacji piszemy w **TypeScripcie**: klient w `.ts`/`.tsx`, serwer w `.ts`. Pliki
  konfiguracyjne narzędzi mogą zostać w JS, jeśli narzędzie tego wymaga.
- W obu częściach włączamy tryb **`strict`** w `tsconfig.json`.
- **Klient:** Vite kompiluje TypeScript bez sprawdzania typów, więc typy sprawdza osobno
  `tsc --noEmit` (skrypt `typecheck`).
- **Serwer:** w trybie deweloperskim kod uruchamia `tsx watch`, a `npm run build --prefix server`
  kompiluje go `tsc` do `server/dist/`, skąd startuje `node dist/index.js`.
- Typy modeli bazy bierzemy z wygenerowanego klienta Prisma, a nie definiujemy ich ręcznie.
- Typy żądań i odpowiedzi API opisujemy w `client/src/api/types.ts`. Wspólny katalog typów dla
  klienta i serwera (np. `shared/`) rozważymy osobnym ADR-em, gdy API się ustabilizuje.
- Unikamy `any`. Dane spoza aplikacji (body żądania, odpowiedź z API) traktujemy jako `unknown` i
  zawężamy je walidacją (ADR-009).
- `npm run check` w katalogu głównym obejmuje też sprawdzenie typów w obu częściach, a Oxlint
  dostaje plugin `typescript`.
- Pierwotne pliki JS (`client/src/*.jsx`, `server/src/**/*.js`) przepisaliśmy na TypeScript
  29.10.2026, przed implementacją logowania.

### Rozważone alternatywy

- **JavaScript:** brak kroku kompilacji, ale błędy typów wychodzą dopiero w czasie działania, a
  przy modelu z wieloma polami opcjonalnymi to częste źródło błędów.
- **JavaScript z JSDoc i `checkJs`:** częściowe sprawdzanie typów bez zmiany rozszerzeń, ale
  rozwlekła składnia i słabsze wsparcie niż w zwykłym TypeScripcie.
- **`ts-node` / `nodemon` zamiast `tsx`:** wolniejszy start i więcej konfiguracji przy modułach ES.

### Konsekwencje

- (+) Edytor podpowiada pola modeli i odpowiedzi API, a literówki w nazwach pól wychodzą od razu.
- (+) Typy Prismy chronią przed zapytaniami o nieistniejące pola i relacje.
- (+) Typy pomagają w review: sygnatury funkcji serwisów pokazują, co przyjmują i zwracają.
- (−) Dochodzi krok kompilacji serwera i osobne sprawdzanie typów w kliencie.
- (−) Jednorazowa migracja istniejących plików JS i konfiguracji (`tsconfig.json`, skrypty,
  `.oxlintrc.json`, `lint-staged` dla `*.ts`/`*.tsx`).

---

## ADR-018: Testy API: Vitest + Supertest na osobnej bazie

**Status:** Zaakceptowana · **Data:** 2026-11-08

### Kontekst

Przy US01 odłożyliśmy testy automatyczne na później. Od US02 kryteria akceptacji zawierają reguły,
które łatwo zepsuć przy kolejnych historiach (brak nazwy celu, wartości zależne od typu, terminy,
limit aktywnych celów, post w feedzie tylko dla celu publicznego). Ręczne sprawdzanie każdej reguły
po każdej zmianie zajmuje dużo czasu i łatwo coś pominąć.

### Decyzja

- Testujemy API serwera przez HTTP: **Vitest** (runner, zgodny z TypeScript i ESM bez dodatkowej
  konfiguracji) + **Supertest** (żądania do aplikacji Express bez uruchamiania portu).
- Konfiguracja Express jest w `server/src/app.ts`, a `server/src/index.ts` tylko nasłuchuje na
  porcie, żeby testy mogły importować aplikację.
- Testy korzystają z osobnej bazy `server/prisma/test.db`. Przed uruchomieniem skrypt usuwa ten
  plik i tworzy bazę od zera przez `prisma migrate deploy` (ADR-010), więc `dev.db` jest bezpieczna.
  Przed każdym testem czyścimy dane.
- Każdy scenariusz z kryteriów akceptacji ma co najmniej jeden test (np. US02 scenariusz 2: cel bez
  nazwy zwraca `400` i nie trafia do bazy). Testy są w `server/test/`.
- Uruchamiamy je `npm test` (w głównym folderze lub w `server/`) przed oddaniem PR.

### Rozważone alternatywy

- **Jest:** popularny, ale wymaga dodatkowej konfiguracji dla TypeScriptu i modułów ESM.
- **Tylko ręczne testy (Postman, plik `.http`):** dobre do pokazania API, ale nie wyłapią
  regresji. Plik `server/requests/goals.http` zostawiamy jako uzupełnienie.
- **Baza w pamięci albo mocki Prismy:** szybsze, ale nie sprawdzają prawdziwych zapytań i migracji.

### Konsekwencje

- (+) Kryteria akceptacji są sprawdzane automatycznie, a wynik testów można pokazać w sprawozdaniu.
- (+) Testy przechodzą przez wszystkie warstwy (ADR-005) i prawdziwą bazę SQLite.
- (−) Dochodzą zależności deweloperskie (`vitest`, `supertest`) i trzeba pisać testy do nowych
  endpointów.
- (−) Testy korzystają z jednej bazy, więc pliki testów działają po kolei, a nie równolegle.

---

## ADR-019: Reguły postępu, serii i kamieni milowych (US03)

**Status:** Zaakceptowana · **Data:** 2026-12-03

### Kontekst

US03 to zapis postępu w trzech typach celu (seria dzienna, cel kwotowy, licznik tygodniowy) z
opcjonalną notatką. Chcieliśmy, żeby korzystanie z tego było szybkie, wyrozumiałe i nagradzające:
jedno kliknięcie na dzień, brak kary za jeden zapomniany wieczór, możliwość cofnięcia pomyłki,
świętowanie sukcesu i widoczny postęp w Społeczności, bez naruszania anonimowości (ADR-007). Pełny
opis z perspektywy użytkownika jest w `docs/superpowers/specs/2026-12-03-us03-postep-design.md`.

### Decyzja

- **Historia wpisów jest jedynym źródłem prawdy** (jak w ADR-011). Serię, sumę, licznik tygodnia,
  procent, dni do uzupełnienia, następny próg i minięty termin liczą czyste funkcje w
  `server/src/domain/goalStats.ts`, a serwer zwraca je w obiekcie celu (`stats`).
- **Wpis pamięta dzień, którego dotyczy** (`ProgressEntry.day`, czas polski, północ UTC) i swój
  rodzaj (`kind`: `done`, `slip`, `deposit`, `session`).
- **Seria dzienna:** jeden wpis na dzień; „Potknięcie” zeruje serię. Zapomniany dzień można
  uzupełnić do 2 dni wstecz; do tego czasu seria jest pokazywana jako trwająca (pusty dzień się nie
  liczy). Dzień starszy bez wpisu kończy serię, a „najdłuższa seria” i historia zostają.
- **Licznik tygodniowy:** tydzień pon–niedz, seria liczona w tygodniach z celem; bieżący tydzień
  nie przerywa serii, dopóki trwa.
- **Cel kwotowy:** sumy w groszach; po 100% cel sam przechodzi w `completed`
  (`Goal.completedReason = target`). Usunięcie wpisu, po którym suma spada poniżej celu, otwiera go
  ponownie. Cel zakończony ręcznie (`manual`, decyzja po terminie) nigdy nie otwiera się sam.
- **Kamienie milowe:** seria 7, 21, 30, 60, 100 dni (tylko z ciągłych, potwierdzonych dni; raz na
  serię), kwota 25, 50, 75% i 100% = `completed`, tygodnie 4 i 12 (raz na cel).
- **Społeczność:** zgoda zapada raz, przy wyborze „Publiczny” w formularzu celu. Kamień milowy celu
  publicznego tworzy post `milestone` automatycznie (bez tekstu użytkownika), a użytkownik może
  dopisać do niego tekst („Pochwal się społeczności”). Notatka jest prywatna, dopóki użytkownik nie
  wybierze „Pokaż notatkę kibicom”; wtedy staje się meldunkiem (`progress`) albo tekstem posta
  kamienia milowego z tego samego wpisu. Zwykły zapis nie tworzy posta. Cel prywatny nie tworzy
  żadnych postów.
- **Cofnięcie:** posty wskazują wpis, który je wywołał (`progressEntryId`), więc usunięcie wpisu
  usuwa je kaskadowo. Odpowiedź na zapis zawiera zdarzenia (`events`), z których frontend wie, kiedy
  pokazać gratulacje i konfetti.
- **Po terminie** nie oznaczamy celu jako porażki: `stats.deadlinePassed` sygnalizuje UI, że ma
  zapytać o przedłużenie, zakończenie albo archiwizację (`PATCH /api/goals/:id`).

### Rozważone alternatywy

- **Liczniki serii i sumy w `Goal`:** szybsze odczyty, ale cofanie i uzupełnianie dni wymagałyby
  poprawiania liczników, które łatwo rozjechałyby się z historią.
- **Post w feedzie przy każdym kliknięciu (jak w aplikacjach treningowych):** więcej ruchu w
  feedzie, ale zalewałby go wpisami bez treści.
- **Automatyczne publikowanie notatek:** najmniej klikania, ale notatki to wolny tekst, w którym
  łatwo o dane pozwalające kogoś rozpoznać, a cicha publikacja niszczy zaufanie do anonimowości.
- **Seria przerywana każdym dniem bez kliknięcia:** prostsze liczenie, ale jeden zapomniany wieczór
  kasowałby tygodnie pracy i zniechęcał do aplikacji.

### Konsekwencje

- (+) Cofanie i uzupełnianie dni działają bez naprawiania danych, a wszystkie ekrany pokazują te
  same liczby.
- (+) Reguły są czystymi funkcjami, więc pokrywają je szybkie testy jednostkowe.
- (+) Feed dostaje treść (kamienie milowe) bez wysiłku użytkownika i bez ryzyka dla anonimowości.
- (−) Statystyki liczymy przy każdym odczycie celu (akceptowalne w naszej skali, ADR-011).
- (−) Serwis musi pilnować w transakcji reguł, których nie wymusza baza (jeden wpis na dzień, próg
  raz na cel).

---

## ADR-020: Trwałe usuwanie celu (`DELETE /api/goals/:id`)

**Status:** Zaakceptowana · **Data:** 2026-12-05

### Kontekst

W ramach US03 wprowadziliśmy archiwizację celu (`PATCH /api/goals/:id` ze statusem `archived`),
która ukrywa cel z bieżącej listy, ale zostawia go w bazie danych. Użytkownik potrzebuje jednak
również możliwości trwałego usunięcia celu — na przykład utworzonego omyłkowo, testowego albo
takiego, którego nie chce już przechowywać w systemie. Trzeba było jasno określić, kiedy cel
można usunąć, czym usuwanie różni się od archiwizacji oraz co dzieje się z powiązanymi treściami w
Społeczności.

### Decyzja

- Udostępniamy endpoint `DELETE /api/goals/:id` (kontrakt w [`docs/api/goals.md`](api/goals.md)),
  który trwale usuwa cel w jednym zapytaniu (`prisma.goal.deleteMany` po `id` i `userId` z tokenu).
  Cudzy, nieistniejący albo już wcześniej usunięty cel (np. przy podwójnym kliknięciu) zwraca
  `404`, a poprawne usunięcie `204`.
- **Kiedy można usunąć:** właściciel może trwale usunąć swój cel w dowolnym statusie — aktywny,
  ukończony albo zarchiwizowany. W interfejsie usunięcie wymaga jawnego kroku potwierdzenia.
- **Różnica względem archiwizacji:**
  - **Archiwizacja** (`PATCH /api/goals/:id`, `status: 'archived'`) chowa cel z bieżącej listy
    `GET /api/goals` i zwalnia miejsce w limicie 5 aktywnych celów, ale zachowuje w bazie cel,
    jego historię wpisów postępu oraz dotychczasowe posty w Społeczności.
  - **Trwałe usunięcie** (`DELETE /api/goals/:id`) bezpowrotnie usuwa rekord `Goal` z bazy i
    zwalnia limit aktywnych celów (jeśli cel był aktywny).
- **Konsekwencje dla celu publicznego:** usunięcie celu usuwa kaskadowo w bazie
  (`onDelete: Cascade`) wszystkie jego wpisy postępu (`ProgressEntry`), wszystkie powiązane posty
  (`Post`: typu `goal`, `progress` i `milestone`), a w przypadku celu publicznego również **cudze
  komentarze (`Comment`) i wsparcia (`Support`)** dodane pod tymi postami przez innych
  użytkowników. W komunikacie potwierdzenia w UI uprzedzamy, że usunięcie jest trwałe i obejmuje
  wpisy oraz powiązane posty w Społeczności.

### Rozważone alternatywy

- **Tylko archiwizacja albo miękkie usuwanie (`deletedAt`):** chroni przed przypadkową utratą
  danych i zachowuje historię w bazie, ale nie pozwala użytkownikowi faktycznie skasować
  omyłkowo dodanego lub wrażliwego celu wraz z jego postami.
- **Zostawianie postów z cudzymi komentarzami (`onDelete: SetNull`):** zachowałoby wpisy innych
  osób w Społeczności, ale posty typu `goal` i `milestone` czerpią kontekst z celu (ADR-011),
  więc bez niego straciłyby sens i przeczyły oczekiwaniu użytkownika, że usunięty cel znika z
  aplikacji.

### Konsekwencje

- (+) Użytkownik ma pełną kontrolę nad swoimi celami i może trwale usuwać pomyłki.
- (+) Pojedyncze zapytanie `deleteMany` z warunkiem na właściciela eliminuje wyścig przy
  podwójnym kliknięciu (`204`, potem `404` zamiast `500`) i zachowuje regułę prywatności z ADR-008.
- (−) Operacja jest nieodwracalna — łagodzimy to jawnym potwierdzeniem przed usunięciem w UI.
- (−) Przy usunięciu celu publicznego znikają także komentarze i wsparcia innych użytkowników pod
  jego postami.

---

## ADR-021: Narzędzia do testów wydajnościowych (k6) i E2E/UAT (Playwright)

**Status:** Zaakceptowana · **Data:** 2026-12-05

### Kontekst

Testy jednostkowe i komponentowe API (ADR-018) weryfikują logikę biznesową oraz kontrakty HTTP na
pojedynczych żądaniach, ale nie sprawdzają zachowania serwera pod współbieżnym obciążeniem ani pełnych
przepływów użytkownika w przeglądarce w obu docelowych szerokościach ekranu (ADR-014). Potrzebowaliśmy
narzędzi do testów wydajnościowych i akceptacyjnych E2E, które pozwalają pisać scenariusze w
TypeScripcie (ADR-017) i działają powtarzalnie na odizolowanych bazach SQLite.

### Decyzja

- **Testy wydajnościowe API – Grafana k6** ze scenariuszami w TypeScripcie
  (`server/perf/scenarios/*.ts`) i orkiestratorem `server/perf/runPerf.ts`.
  - Testy uruchamiamy przeciwko zbudowanemu serwerowi (`dist/index.js`, `NODE_ENV=production`) na
    osobnej bazie `server/prisma/perf.db` przygotowywanej przez `server/perf/seedPerf.ts`.
  - Kryteria akceptacyjne (`thresholds`, m.in. percentyl `p95` i odsetek błędów) zapisujemy w kodzie
    scenariuszy, z rozdzieleniem fazy przygotowania (`phase:setup`) od pomiaru (`phase:measure`).
    Orkiestrator kończy się kodem wyjścia `1` przy niepowodzeniu scenariusza, z jawnym wyłączeniem
    `auth-login` (świadomy kompromis CPU dla `bcrypt` z ADR-008).
- **Testy akceptacyjne E2E / UAT przez UI – Playwright (`@playwright/test`)** ze scenariuszami w
  `e2e/tests/*.spec.ts` i konfiguracją w `playwright.config.ts`.
  - Każdy scenariusz wykonuje się w dwóch projektach: `mobile` (`375×812`, tryb dotykowy) i
    `desktop` (`1440×900`) w przeglądarce Chromium.
  - Sekcja `webServer` uruchamia automatycznie backend (`e2e/startServer.ts` na świeżej bazie
    `server/prisma/e2e.db`) oraz frontend Vite, dzięki czemu `dev.db`, `test.db` i `perf.db`
    pozostają nietknięte.
- Surowe snapshoty wyników z obu poziomów archiwizujemy w `docs/testy/snapshots/`, aby liczby w
  raportach miały pokrycie w repozytorium.

### Rozważone alternatywy

- **Wydajność – `autocannon` / Artillery / Apache JMeter:** `autocannon` jest prostszy dla
  pojedynczych endpointów, ale gorzej obsługuje wieloetapowe przepływy z logowaniem w `setup()`,
  własne metryki (`Trend`) i progi; JMeter wymaga JVM i konfiguracji w XML zamiast kodu TS.
- **E2E – Cypress / Selenium:** Cypress słabiej obsługuje wiele niezależnych kontekstów przeglądarki
  w jednym teście (np. równoległa rejestracja drugiego konta) i ma cięższy model uruchamiania;
  Selenium wymaga więcej ręcznego zarządzania sterownikiem oraz oczekiwaniami na elementy UI.

### Konsekwencje

- (+) Scenariusze wydajnościowe i E2E są w TypeScripcie i podlegają `npm run check` (spójność z
  ADR-015 i ADR-017).
- (+) Pełne pokrycie obu docelowych rozdzielczości (`mobile` i `desktop`) z automatycznym zbieraniem
  śladów (`trace`), zrzutów ekranu i nagrań wideo przy błędach.
- (+) Izolacja baz (`perf.db`, `e2e.db`) chroni dane deweloperskie i bazę testów API.
- (−) Odtworzenie testów wymaga lokalnej instalacji binarnego `k6` oraz przeglądarki Chromium
  (`npx playwright install chromium`).
- (−) Pełny przebieg k6 trwa ok. 10 minut i jest wrażliwy na obciążenie lokalnej maszyny, dlatego
  uruchamiamy go na żądanie (`npm run perf` / `npm run perf:smoke`), a nie w hooku pre-commit.

---

## ADR-022: Biblioteka animacji: Motion + canvas-confetti

**Status:** Zaakceptowana · **Data:** 2026-12-06

### Kontekst

Po wdrożeniu podstawowych przepływów US01–US03 interfejs działał poprawnie, ale zmiany stanów (np.
zaliczenie dnia, zamykanie modali, przełączanie celów czy pojawianie się toastów) następowały przez
natychmiastową podmianę DOM. Habit tracker potrzebuje dyskretnych, spójnych animacji wejścia/wyjścia,
przejść układu oraz stopniowanej nagrody cząsteczkami po udanym zapisie postępu — z pełnym
poszanowaniem ustawienia `prefers-reduced-motion` i bez rozchwiania automatycznych testów E2E.

### Decyzja

- Do animacji UI i przejść używamy biblioteki **`motion`** (`motion/react`), ze wspólnym modułem
  presetów [`client/src/lib/motion.ts`](../client/src/lib/motion.ts) (czasy, krzywe, sprężyna,
  globalna obsługa `MotionGlobalConfig.skipAnimations` przy `prefers-reduced-motion: reduce`).
- Do efektów cząsteczkowych (zaliczenie dnia, kamień milowy, konfetti przy 100%) używamy
  **`canvas-confetti`** opakowanego w [`client/src/lib/celebrate.ts`](../client/src/lib/celebrate.ts),
  rysującego na jednym leniwie tworzonym i automatycznie sprzątanym elemencie `<canvas>` w kolorach
  z tokenów motywu (`client/src/index.css`).
- Domyślny zestaw testów E2E (`playwright.config.ts`) działa z `reducedMotion: 'reduce'`, aby
  scenariusze funkcjonalne nie zależały od czasu trwania animacji; tryb pokazu (`playwright.demo.config.ts`)
  oraz dedykowany plik `e2e/tests/animacje.spec.ts` uruchamiają się z `reducedMotion: 'no-preference'`.

### Rozważone alternatywy

- **Opcja A – Sam CSS + View Transitions API:** zero dodatkowych zależności, ale animacje wyjścia
  (zamykanie modala, znikanie toastu, zwijanie zaliczonego dnia) wymagają ręcznego utrzymywania
  elementów w DOM do końca animacji, co sprzyja błędom i rozjazdowi stanów.
- **Opcja B – Motion (`motion/react`) + `canvas-confetti` (wybrana):** gotowe `AnimatePresence`,
  `layout`/`layoutId`, globalne wyłączanie ruchu przez `MotionGlobalConfig` oraz lekkie cząsteczki na
  jednym `<canvas>` z dowolnego punktu ekranu.
- **Opcja C – Mieszanka CSS i Motion:** nieco mniejsza paczka, ale dwa równoległe sposoby
  animowania w kodzie i niejednoznaczna granica stosowania.

### Konsekwencje

- (+) Jeden spójny wzorzec animacji i nagród w całej aplikacji z centralnymi presetami.
- (+) Natychmiastowe przejście do docelowego stanu przy `prefers-reduced-motion: reduce`, zachowujące
  stabilność testów E2E przy jednoczesnych pełnych animacjach w trybie demo i dla użytkowników.
- (−) Przyrost produkcyjnej paczki klienta o ok. 40 KB gzip dla dwóch nowych zależności.

---

## ADR-023: Społeczność: feed, „Wspieram” i komentarze (US04)

**Status:** Zaakceptowana · **Data:** 2026-12-18

### Kontekst

Po US02 i US03 wpisy w Społeczności powstają same (publiczny cel, meldunek z notatką, kamień
milowy), ale nie było jak ich przeglądać, wspierać ani komentować. Flow 5 z prototypu zakłada feed
z filtrami, serce „Wspieram”, panel komentarzy i przycisk „Wpis”. Musieliśmy ustalić, kto co
widzi, jak działa przełącznik wsparcia i kto może usuwać komentarze.

### Decyzja

- **Widoczność wpisu:** każdy zalogowany widzi poradnik zespołu oraz posty celów publicznych,
  które nie są zarchiwizowane. Archiwizacja celu chowa jego posty, a cel zakończony zostaje w
  feedzie. Wpis niewidoczny daje `404` we wszystkich endpointach (wpis, wsparcie, komentarze), bez
  zdradzania, że istnieje. Jeden warunek (`visiblePostWhere` w `feedService.ts`) pilnuje wszystkich
  ścieżek.
- **Feed** (`GET /api/feed`): od najnowszych, kursor (ADR-006), filtry `all` („Dla Ciebie”),
  `similar` („Podobne cele”: cudze wpisy z kategorii moich aktywnych celów, ADR-012),
  `milestones`, `guides`. Własne wpisy są w feedzie z flagą `isMine`.
- **Obiekt wpisu** niesie alias autora, cel z publicznym wycinkiem statystyk (te same funkcje co
  ekran celu, ADR-019), wpis postępu, liczniki wsparć i komentarzy oraz `supportedByMe`. Bez
  e-maila i id autora (ADR-007).
- **„Wspieram”:** `POST /api/posts/:id/support` dodaje, `DELETE` cofa; oba są idempotentne i
  zwracają aktualny licznik. Własnego wpisu nie da się wesprzeć (`403`).
- **Komentarze:** od najstarszych, do 500 znaków, pusty po `trim` daje `400` „Wpisz treść
  komentarza”. Usunąć może autor komentarza albo autor wpisu. Edycji komentarzy nie ma.
- **Własne wpisy z przycisku „Wpis” odkładamy.** Meldunki powstają już z notatki przy postępie
  (ADR-019), a poradniki dodaje konto zespołu (ADR-011).

Kontrakt dla frontendu: [`docs/api/community.md`](api/community.md).

### Rozważone alternatywy

- **Jeden `POST` jako przełącznik (drugi klik cofa):** prostszy klient, ale ponowienie po błędzie
  sieci odwróciłoby stan wsparcia.
- **Komentarze i wsparcie zagnieżdżone w odpowiedzi feedu:** mniej żądań, ale ciężki feed i brak
  stronicowania komentarzy.
- **Własne wpisy od razu:** pełny Flow 5, ale dubluje meldunek z postępu i zmienia ADR-011.

### Konsekwencje

- (+) Frontend ma wszystko do zakładki „Społeczność” poza przyciskiem „Wpis”.
- (+) US05 użyje gotowego wsparcia i obiektu wpisu przy rówieśniku.
- (+) Autor wpisu może posprzątać komentarze pod swoim wpisem bez osobnej moderacji.
- (−) Feed liczy statystyki celów przy każdym odczycie strony (jedno zbiorcze zapytanie na stronę).
- (−) Brak zgłaszania treści i moderacji przez zespół; wrócimy do tego, gdy feed urośnie.

---

## ADR-024: Obsługa błędów, Error Recovery i korelacja żądań

**Status:** Zaakceptowana · **Data:** 2026-12-18

### Kontekst

Aplikacja działa produkcyjnie na serwerze w kontenerach Docker za reverse proxy Caddy, z bazą
PostgreSQL, logowaniem strukturalnym w Pino, metrykami VictoriaMetrics oraz telemetrią frontendu w
Grafana Faro. Mimo solidnych podstaw (`errorHandler` z ADR-006, transakcje z `FOR UPDATE`, globalny
`ErrorBoundary` i `apiRequest`) na środowisku serwerowym występowały konkretne luki:

- brak globalnych handlerów `uncaughtException` i `unhandledRejection` oraz twardego limitu czasu w
  `shutdown()` w `server/src/index.ts`,
- wpadanie błędów technicznych Prisma/PostgreSQL (niedostępność bazy, timeout puli, deadlock) i
  `PayloadTooLargeError` w ogólne `500` bez korelacji `requestId`,
- brak timeoutu zapytania `SELECT 1` w `/api/health` i zwrot `500` zamiast `503`,
- brak timeoutu na `fetch()`, nieodporne parsowanie uciętego JSON-a i odpowiedzi HTML z proxy (np.
  `502 Bad Gateway` podczas restartu kontenera), brak automatycznego ponawiania odczytów `GET` oraz
  brak sygnalizacji trybu offline po stronie klienta,
- pojedynczy globalny `ErrorBoundary` wymuszający pełne przeładowanie strony i chowający nawigację.

### Decyzja

1. **Proces Node.js i graceful shutdown (`server/src/index.ts`):**
   - Stosujemy strategię _fail fast_ dla `uncaughtException` i `unhandledRejection`: logujemy
     szczegóły przez `logger.fatal`, zamykamy serwer HTTP i rozłączamy Prismę, po czym kończymy
     proces z kodem `1` (kontener restartuje Docker).
   - `shutdown()` (także dla `SIGTERM` i `SIGINT`) ma twardy timeout **10 s**, po którym wymusza
     zakończenie procesu, żeby wiszące połączenia nie blokowały deployu.
2. **Semantyczna klasyfikacja błędów i korelacja żądań (`server/src/logger.ts`,
   `server/src/middleware/errorHandler.ts`):**
   - Każde żądanie dostaje `req.id` (`pino-http` przejmuje poprawny nagłówek `X-Request-Id`, jeśli
     go dostanie, a w przeciwnym razie generuje UUID) i zwraca nagłówek `X-Request-Id` w odpowiedzi.
     Caddy w `vps-iac` dziś tego nagłówka nie ustawia, więc na produkcji id generuje backend.
   - Rozszerzamy `errorHandler` (jako siatkę bezpieczeństwa za priorytetowym `HttpError`):
     niedostępność bazy / timeout puli (`P1001`, `P1002`, `P2024`, kody połączeniowe `pg`,
     `PrismaClientInitializationError`) → **`503`**, konflikt/deadlock (`P2034`, `40P01`, `40001`)
     → **`409`** „Konflikt zapisu danych. Spróbuj ponownie.”, naruszenie unikalności (`P2002`,
     `23505`) → **`409`** „Taki rekord już istnieje.” (ponowienie nie pomoże), brak rekordu (`P2025`) → **`404`**, zbyt duża treść (`entity.too.large`)
     → **`413`**, pozostałe błędy → **`500`**.
   - Dla odpowiedzi **`5xx`** rozszerzamy kontrakt z ADR-006 o opcjonalne pole `requestId`
     (`{ error, requestId }`). Dla błędów `4xx` kontrakt `{ error, fields? }` pozostaje bez zmian.
3. **Odtwarzanie na backendzie (`server/src/utils/dbRetry.ts`, `healthController.ts`):**
   - Helper `withDbRetry` owija transakcje zapisu z `FOR UPDATE` (`createGoal`, `addProgress`,
     `deleteProgress`). Ponawia **wyłącznie** błędy, po których transakcja na pewno nie została
     zatwierdzona: deadlock `40P01`, serializacja `40001`/`P2034` (baza zrobiła `ROLLBACK`) oraz
     nieudane nawiązanie połączenia i timeout puli (`P1001`, `P2024`, `ECONNREFUSED` itd.: zapytanie
     nie wyszło) — maksymalnie 2 ponowienia (3 próby) z opóźnieniem ~100 ms → ~250 ms + jitter i
     logiem `logger.warn`. Nigdy nie ponawia `HttpError` (4xx), błędów walidacji ani zerwanego w
     trakcie połączenia (`ECONNRESET`, `57P01`, `08006`, `P1002` itd.): połączenie mogło paść już po
     `COMMIT`, więc ponowienie `createGoal` utworzyłoby drugi cel. Takie błędy od razu dają `503`.
   - `GET /api/health` nakłada timeout **3 s** na `SELECT 1` i przy błędzie lub przekroczeniu czasu
     zwraca **`503 Service Unavailable`**.
4. **Odporność komunikacji na frontendzie (`client/src/api/client.ts`, `useOnlineStatus.ts`,
   `OfflineBanner.tsx`):**
   - `apiRequest` używa `AbortController` z domyślnym timeoutem **15 s**, bezpiecznie parsuje
     odpowiedzi (uszkodzony JSON nie rzuca surowego `SyntaxError`), a dla odpowiedzi nie-JSON (np.
     strona HTML `502` z Caddy) zachowuje czytelny komunikat użytkownika zamiast surowego HTML.
   - `ApiError` przyjmuje opcjonalne pole `requestId`. Przy `5xx` komunikat dostaje dopisek
     „Kod błędu: abc12345” (8 pierwszych znaków `requestId`; w VictoriaLogs `requestId:abc12345*`),
     a błąd trafia do Faro z `requestId`, statusem, metodą i ścieżką w `context`.
   - Automatyczne ponawianie działa **wyłącznie dla `GET`** (max 2 ponowienia, 400 ms → 1000 ms)
     przy błędach sieci (`status === 0`) oraz `502`, `503`, `504`. Timeoutu nie ponawiamy: przy
     wiszącym serwerze dałoby to 3 × 15 s spinnera. Metody zapisujące
     (`POST`, `PATCH`, `DELETE`), błędy `4xx` i żądania przerwane przez `AbortSignal` nie są
     ponawiane automatycznie.
   - Hook `useOnlineStatus` i baner `OfflineBanner` w `AppLayout` sygnalizują brak sieci i znikają
     automatycznie po powrocie połączenia.
5. **Izolacja awarii UI i brak draftów w `sessionStorage` (`ErrorBoundary.tsx`, `AppLayout.tsx`):**
   - Globalny `ErrorBoundary` zostaje w `App.tsx`, a w `AppLayout.tsx` owijamy zawartość podstrony
     wariantem sekcyjnym (`variant="section"`, `resetKey={location.pathname}`): nawigacja pozostaje
     aktywna, przycisk „Spróbuj ponownie” robi miękki reset stanu, a zmiana zakładki automatycznie
     czyści błąd. Wyjątki nadal trafiają do Grafana Faro (`reportError`).
   - Świadomie nie zapisujemy wersji roboczych formularzy (`AddGoalForm`) w `sessionStorage`, bo
     formularz już zachowuje pola przy błędzie z API.

### Rozważone alternatywy

- **Tylko logowanie `unhandledRejection` bez kończenia procesu:** odrzucone, bo proces po
  nieobsłużonym wyjątku może działać dalej w niespójnym stanie.
- **Rozróżnianie wyłącznie `503` vs `500` w `errorHandler`:** odrzucone, bo dokładniejsze kody
  (`404`, `409`, `413`, `503`) poprawiają obserwowalność w VictoriaMetrics/Grafanie i obsługę po
  stronie klienta.
- **Osobne endpointy `/api/health/live` i `/api/health/ready`:** odrzucone na tym etapie (YAGNI;
  infrastruktura odpytuje `/api/health`).
- **Brak retry po stronie backendu lub klienta:** odrzucone, bo przejściowe konflikty blokad w
  PostgreSQL i krótkie restarty kontenera przy deployu można odzyskać niezauważalnie dla
  użytkownika.
- **Zapis draftu formularza w `sessionStorage`:** odrzucone jako zbędna złożoność i źródło
  nieaktualnych szkiców.

### Konsekwencje

- (+) Krótkie restarty kontenera i przejściowe konflikty w bazie odzyskują się automatycznie bez
  ekranów błędu. Klient nie ponawia zapisów (`POST`/`PATCH`/`DELETE`), a backend ponawia transakcję
  tylko wtedy, gdy na pewno nie została zatwierdzona, więc ponowienia nie dublują zapisów.
- (+) Błędy `5xx` widoczne u użytkownika (kod błędu) i w Faro można powiązać z logami Pino przez
  `X-Request-Id` / `requestId`.
- (+) Awaria renderowania na jednej podstronie nie odcina użytkownika od nawigacji i pozwala na
  miękkie odzyskanie stanu bez pełnego przeładowania strony.
- (−) Strategia _fail fast_ wymaga w konfiguracji Dockera polityki automatycznego restartu kontenera
  backendu. Spełnione: `roles/app_host/templates/compose.yml.j2` w repo `vps-iac` ma
  `restart: unless-stopped` dla `backend`, a healthcheck compose odpytuje `/api/health` (dla `503`
  `wget` też zwraca błąd, więc kontrakt „2xx tylko przy działającej bazie” się nie zmienia).
- (−) Nieudane żądanie `GET` przy niedostępnym backendzie (szybki błąd sieci albo `502`–`504`)
  zwróci błąd po ok. 1,4 s opóźnień retry (400 ms + 1000 ms) plus czas trzech prób. Przy wiszącym
  serwerze błąd pojawi się po timeoucie 15 s, bez ponawiania.

---

## ADR-025: Profil: zmiana aliasu, statystyki, ustawienia i eksport danych

**Status:** Zaakceptowana · **Data:** 2026-12-27

### Kontekst

Strona profilu miała tylko alias i wylogowanie, a na desktopie prowadziły do niej dwa miejsca w
pasku bocznym: pozycja „Profil” i karta z aliasem. Prototyp v2 zakłada zmianę aliasu, statystyki,
mapę aktywności i ustawienia. Musieliśmy ustalić, jak zmieniać alias bez utraty anonimowości i
które ustawienia mają sens przy obecnych funkcjach.

### Decyzja

- **Nawigacja:** na desktopie do profilu prowadzi tylko karta z aliasem na dole paska bocznego. Na
  telefonie zostaje pozycja „Profil” w dolnej nawigacji, bo tam karty nie ma.
- **Zmiana aliasu:** użytkownik losuje propozycje do skutku (`GET /api/auth/alias`) i zapisuje
  wybraną (`PATCH /api/profile/alias`). Serwer przyjmuje tylko format z generatora (ADR-007), więc
  nie da się wpisać imienia ani nazwy oficjalnego konta „Secret Goals”. Alias czytamy przez relację
  z autorem, więc zmienia się też przy starych wpisach i komentarzach.
- **Statystyki** (`GET /api/profile`): aktywne i ukończone cele, najdłuższa seria dni, otrzymane i
  udzielone wsparcie oraz mapa aktywności z 5 tygodni. Liczymy je z historii przy odczycie, tymi
  samymi funkcjami co ekran celu (ADR-019).
- **Ustawienia** to dwie kolumny w `User`: `showMilestones` (wyłączone chowa moje kamienie milowe w
  feedzie przed innymi) i `hideInSimilar` (włączone usuwa moje wpisy z filtra „Podobne cele” u
  innych). Działają przy odczycie feedu, więc niczego nie usuwają i można je cofnąć.
- **Hasło** (`POST /api/profile/password`) wymaga podania obecnego. Złe obecne hasło to `400` z
  polem, bo `401` klient traktuje jako koniec sesji. Konta z Google nie mają hasła (`409`).
- **Eksport** (`GET /api/profile/export`) zwraca JSON z własnymi danymi, bez hasha hasła i bez
  treści innych osób.

Kontrakt dla frontendu: [`docs/api/profile.md`](api/profile.md).

### Rozważone alternatywy

- **Własny tekst jako alias:** większa swoboda, ale wymaga filtra wulgaryzmów i listy zastrzeżonych
  nazw, a użytkownik może podać prawdziwe imię. Możemy do tego wrócić.
- **Usuwanie postów po wyłączeniu kamieni milowych:** prostszy feed, ale przepadają komentarze i
  wsparcie.
- **Przypomnienie o 20:00 z prototypu:** odłożone, bo aplikacja nie ma jeszcze powiadomień.

### Konsekwencje

- (+) Każda pozycja na ekranie działa; nie ma ustawień „na pokaz”.
- (+) Prawo dostępu do danych (RODO) użytkownik realizuje sam, bez pisania e-maila.
- (−) Zmiana hasła nie wylogowuje innych urządzeń: JWT jest bezstanowy i wygasa po 7 dniach
  (ADR-008).
- (−) Wyłączone kamienie milowe chowamy w feedzie, ale wpis otwarty bezpośrednio po id nadal działa.
- (−) Usunięcie konta nadal wymaga e-maila do zespołu.

---

## ADR-026: Pełnoekranowy kreator nowego celu

**Status:** Zaakceptowana · **Data:** 2026-12-27

### Kontekst

Formularz dodawania celu (US02) był jedną długą listą pól w oknie nad ekranem Cele. Na telefonie
wymagał przewijania, pokazywał wszystkie decyzje naraz i w niczym nie pomagał, a o limicie
5 aktywnych celów użytkownik dowiadywał się dopiero po wypełnieniu całości.

### Decyzja

Zastępujemy okno pełnoekranowym kreatorem pod adresem `/cele/nowy`, z jednym pytaniem na ekran:
kategoria → nazwa → sposób liczenia postępu → termin (opcjonalny) → opis (opcjonalny) →
podsumowanie z widocznością.

- **Podpowiedzi liczy klient, z prostych reguł** (`client/src/utils/goalWizard.ts`): gotowe nazwy dla
  kategorii, polecany typ celu z wartością (najpierw konkret z nazwy, np. „3 000 zł” albo „3 razy
  w tygodniu”, potem gotowa propozycja, na końcu domyślny typ kategorii) i tempo wynikające
  z terminu („Wychodzi około 837 zł miesięcznie”). Wybór użytkownika zawsze wygrywa z podpowiedzią.
- **Krok jest w adresie (`?krok=3`), a każde przejście to wpis w historii przeglądarki**, więc gest
  „wstecz” cofa o jeden krok. Wpisane dane trzymamy tylko w pamięci: po odświeżeniu kreator
  zaczyna się od początku i nie zostawia śladu po wrażliwym celu na cudzym urządzeniu.
- **`/cele/nowy` jest podtrasą ekranu Cele.** `GoalsPage` pozostaje zamontowany, więc lista celów
  nie wczytuje się ponownie, a limit aktywnych celów sprawdzamy już przy otwarciu.
- API i walidacja serwera się nie zmieniają (`docs/api/goals.md`). Błąd pola z serwera otwiera krok,
  na którym jest to pole.

### Rozważone alternatywy

- **Kroki w dotychczasowym oknie:** mniej zmian, ale na telefonie nadal mało miejsca i brak obsługi
  gestu „wstecz”.
- **Osobna strona poza `GoalsPage`:** prostszy routing, ale po zapisie trzeba ponownie pobrać listę
  i przekazywać, który cel wybrać.
- **Podpowiedzi z modelu językowego:** lepiej rozumiałyby nietypowe nazwy, ale treść celu
  wychodziłaby poza aplikację, co kłóci się z anonimowością.

### Konsekwencje

- (+) Jedna decyzja na ekran, a opcjonalne kroki można przejść jednym kliknięciem.
- (+) Kategoria jest teraz świadomym wyborem (wcześniej domyślnie „Inne”), więc lepiej działa
  dopasowanie rówieśnika (ADR-012).
- (−) Osoba, która dokładnie wie, czego chce, klika więcej razy niż w jednym formularzu.
- (−) Listę podpowiedzi utrzymujemy ręcznie w kodzie klienta.

---

## ADR-027: Oficjalne konto Secret Goals, poradniki i media

**Status:** Zaakceptowana · **Data:** 2026-12-27

### Kontekst

Społeczność ma filtr „Poradniki”, ale poradniki istniały tylko w danych testowych. Potrzebujemy
jednego konta, z którego publikujemy treści ze zdjęciami i krótkimi rolkami, i prostego sposobu na
dodawanie kolejnych. Nikt nie musi się na to konto logować, a panelu administratora nie mamy.

### Decyzja

- **Konto:** alias `Secret Goals`, `role = 'team'`, bez e-maila, hasła i Google, więc nie da się na
  nie zalogować. Dawne konto `ZespolSecretGoals` dostaje nową nazwę razem ze swoimi wpisami.
- **Treści w kodzie:** `server/src/content/guides.ts`. Po starcie serwera `syncOfficialContent()`
  zapisuje je w bazie po stałym kluczu `Post.slug`. Operacja jest idempotentna, zachowuje komentarze
  i wsparcie, niczego nie usuwa, a jej błąd nie blokuje startu aplikacji.
- **Data publikacji:** wpis z przyszłą datą pojawia się przy pierwszym starcie serwera po tej dacie.
- **Media:** tabela `PostMedia` (jeden do jednego z `Post`), zgodnie z ADR-011. Pliki są w
  `client/public/media/guides` i serwuje je Nginx. Dopuszczamy zdjęcie WebP albo rolkę MP4 (H.264,
  720×1280, do 15 s, bez dźwięku) z plakatem WebP.
- **Odtwarzanie:** gra tylko rolka na aktywnym slajdzie, dotknięcie ją pauzuje, a przy ograniczonym
  ruchu nie startuje sama. Każde medium ma opis `alt`.
- **Układ:** karta z medium trzyma proporcje 9:16, a obraz ma zawsze pełną szerokość, więc napisy w
  rolce nie tracą boków. Jeden gest dotykowy przesuwa feed najwyżej o jeden wpis
  (`useSingleSlideSwipe`), bo samo `scroll-snap-stop` nie zatrzymywało długiego, szybkiego gestu.
- **Oznaczenie AI:** zdjęcia i ujęcia wygenerowane przez AI mają przy wpisie dopisek „obraz AI” albo
  „wideo AI”.

### Rozważone alternatywy

- **Panel do publikowania w aplikacji:** wymaga ról, wysyłania plików i moderacji, a treści dodajemy
  rzadko i w repozytorium.
- **Osobny magazyn plików (S3):** ma sens przy plikach użytkowników. Kilkanaście MB naszych mediów
  mieści się w obrazie frontendu.
- **Osadzanie filmów z YouTube:** śledzi użytkowników i wymaga poluzowania CSP.

### Konsekwencje

- (+) Nowy poradnik to zwykły pull request z historią zmian i przeglądem treści.
- (−) Publikacja wymaga wdrożenia, a media powiększają repozytorium (dziś ok. 11 MB).
- (−) Usunięcie poradnika z pliku nie usuwa go z bazy, trzeba to zrobić osobno.

---

## ADR-028: Fuzzing backendu: fast-check w procesie testu

**Status:** Zaakceptowana · **Data:** 2026-12-31

### Kontekst

Zwykłe testy sprawdzają przypadki, które sami wymyśliliśmy. Chcemy też wiedzieć, jak backend
zachowuje się przy losowych i uszkodzonych danych, i mieć tę kontrolę przy każdym pull requeście.

### Decyzja

- Dane losuje biblioteka **fast-check**, a testy uruchamia Vitest z osobną konfiguracją
  (`npm run fuzz`, pliki w `server/fuzz/`) i osobną bazą `secretgoals_fuzz`.
- Serwer HTTP startuje w procesie testu na losowym porcie. Fuzzera nie da się skierować na VPS.
- Endpointy czytamy z routerów Expressa, a dla każdej odpowiedzi sprawdzamy stałe własności: brak
  5xx, format błędu z ADR-006, brak wycieków danych i brak dostępu bez sesji.
- W CI ziarno jest stałe. Nowych danych szukamy ręcznie przez `FUZZ_SEED=random`.
- Znak NUL odrzuca jeden middleware dla całego `/api`, a błędy, którymi Express odrzuca żądanie,
  `errorHandler` zwraca jako 4xx (400, 415) zamiast 500.

### Rozważone alternatywy

- **Schemathesis, RESTler:** generują żądania ze specyfikacji OpenAPI, której nie mamy.
- **Jazzer.js:** dobiera dane według pokrycia kodu, ale jest przeznaczony głównie dla pojedynczych
  funkcji i dodaje osobne narzędzie do uruchamiania.
- **OWASP ZAP na działającym serwerze:** CrowdSec mógłby zablokować nasz adres, a błędy wywołałyby
  alerty.

### Konsekwencje

- (+) Pierwszy przebieg znalazł 7 błędów, w tym zapis celu z kwotą 0 zł
  ([wyniki](testy/FUZZING.md)).
- (+) Nowy endpoint jest sprawdzany bez dopisywania testu.
- (−) CI trwa około minuty dłużej.
- (−) Stałe ziarno oznacza, że CI pilnuje znanych rodzajów błędów, a nie szuka nowych.

---

## Poza zakresem obecnych decyzji

Świadomie odkładamy na później (osobne ADR-y, gdy staną się potrzebne): testy jednostkowe komponentów
frontendu, wdrożenie aplikacji na serwer, konteneryzację i CI/CD, przechowywanie plików
wysyłanych przez użytkowników (media poradników opisuje ADR-027), reset hasła i weryfikację e-maila,
moderację treści i zgłaszanie nadużyć oraz powiadomienia o nawykach.

---

## Szablon nowego ADR

```markdown
## ADR-XXX: Krótki tytuł decyzji

**Status:** Proponowana · **Data:** RRRR-MM-DD

### Kontekst

Jaki problem rozwiązujemy i jakie mamy ograniczenia?

### Decyzja

Co postanowiliśmy zrobić (konkretnie: „robimy X”)?

### Rozważone alternatywy

- **Opcja A:** dlaczego jej nie wybraliśmy.

### Konsekwencje

- (+) Co zyskujemy.
- (−) Co tracimy albo co będziemy musieli zrobić.
```
