# Plan testów SecretGoals

Autorzy: Łukasz Michno, Aleksandra Nowak · wersja z 29.11.2026

Dokument opisuje, jak testujemy aplikację na czterech poziomach: jednostkowym, komponentowym
(integracyjnym API), wydajnościowym i akceptacyjnym (UAT przez interfejs). Dla każdego poziomu
podajemy zakres, narzędzia, kryteria zaliczenia i stan prac. Poziomy jednostkowy i komponentowy
działają w repozytorium, a wydajnościowy i UAT przygotujemy na prezentację (13.12.2026).

## 1. Zakres

Testujemy to, co jest już zaimplementowane:

- **US01** rejestracja, logowanie, anonimowy alias, sesja w ciasteczku `sg_token` (JWT, httpOnly),
- **US02** dodawanie celu i lista celów (`POST/GET /api/goals`, `GET /api/goals/:id`),
- **US03** aktualizowanie postępów: zapis, uzupełnianie dni, cofanie, historia, statystyki celu,
  kamienie milowe, decyzja po terminie (`/api/goals/:id/progress`, `PATCH /api/goals/:id`,
  `PATCH /api/posts/:id`, reguły w ADR-019),
- wspólne elementy backendu: walidacja, format błędów `{ error, fields? }` (ADR-006),
  `GET /api/health`.

Poza zakresem tej wersji: US04–US05 (jeszcze ich nie ma), testy jednostkowe komponentów React,
bezpieczeństwo poza tym, co wynika z kryteriów US01 (np. pentesty), dostępność (WCAG).

## 2. Poziomy testów w skrócie

| Poziom | Co sprawdza | Narzędzia | Gdzie | Stan |
| --- | --- | --- | --- | --- |
| Jednostkowe | czyste funkcje i pojedyncze moduły bez bazy i HTTP | Vitest, `vi.mock` | `server/test/unit/` | zrobione: 133 testy |
| Komponentowe (integracyjne API) | endpoint przez wszystkie warstwy: trasa, kontroler, serwis, Prisma, SQLite | Vitest + Supertest, baza `test.db` | `server/test/*.test.ts` | zrobione: 93 testy (US01, US02, US03, health) |
| Wydajnościowe | czas odpowiedzi, odsetek błędów i skalowanie z rozmiarem danych pod obciążeniem | k6 | `server/perf/` | zrobione: 7 scenariuszy ([wyniki](WYNIKI_WYDAJNOSCI.md)) |
| Akceptacyjne (UAT przez UI) | scenariusze z kryteriów akceptacji w przeglądarce, telefon i komputer | Playwright + sesja z osobami spoza zespołu | `e2e/` (plan) | zaplanowane |

Uruchamianie (w `server/`): `npm test` (wszystko), `npm run test:unit`, `npm run test:api`,
`npm run test:coverage` (z raportem pokrycia w `server/coverage/`).

## 3. Testy jednostkowe

**Cel:** szybko sprawdzić reguły biznesowe i obsługę błędów na wartościach brzegowych, bez
uruchamiania serwera i bazy. Cały zestaw działa w około 5 sekund.

**Techniki:** klasy równoważności i wartości brzegowe (np. hasło 7/8 znaków, 72/74 bajty UTF-8,
licznik tygodniowy 0/1/7/8, termin dziś / za 5 lat / dzień później), stała data „teraz” zamiast
zegara systemowego, atrapy (`vi.mock`) w miejscu klienta Prisma tam, gdzie moduł go importuje.

| Moduł | Co sprawdzamy |
| --- | --- |
| `utils/validation.ts` (`parseCredentials`) | normalizacja e-maila, puste i nietekstowe pola, format i długość e-maila, reguły hasła tylko przy rejestracji, limit 72 bajtów bcrypt |
| `utils/goalValidation.ts` | strefa czasowa Europe/Warsaw (też czas letni), wartości domyślne, zbieranie wszystkich błędów naraz, granice kwoty i licznika, poprawność dat (29 lutego), pomijanie pól spoza listy |
| `domain/days.ts` | dzień w czasie polskim (23:30 UTC = następny dzień), dodawanie dni przez zmianę czasu, poniedziałek tygodnia, nieistniejące daty |
| `domain/goalStats.ts` (`computeGoalStats`) | seria z dniem do uzupełnienia, koniec serii po 3 dniach, potknięcie, cel utworzony dziś i wieczorem, grosze (3 × 0,10 zł = 100%), tygodnie (bieżący niezaliczony nie przerywa serii), następny próg, minięty termin |
| `domain/goalStats.ts` (`newMilestones`) | próg tylko z ciągłych dni, próg po uzupełnieniu luki, łączenie dwóch serii (tylko wyższy próg), powtórka po potknięciu, progi kwoty naraz, tygodnie |
| `utils/progressValidation.ts` | rodzaj wpisu zależny od typu celu, kwota (granice, grosze), okno 2 dni wstecz, dzień w przyszłości i sprzed utworzenia celu, notatka (limit 500), `shareNote`, wszystkie błędy naraz |
| `utils/goalValidation.ts` (`parseGoalUpdate`) | przedłużenie i usunięcie terminu, zakończenie i archiwizacja, pusta zmiana, nieznany status |
| `utils/httpError.ts` | kod, komunikat i pola błędu |
| `middleware/errorHandler.ts` | mapowanie `HttpError`, niepoprawny JSON → 400, nieznany błąd → 500 bez szczegółów, `headersSent` |
| `services/aliasService.ts` | format aliasu, ponowne losowanie przy kolizji, wydłużenie liczby po 10 próbach, błąd po 20 |
| `services/authService.ts` (token) | podpis HS256, ważność 7 dni, odrzucanie cudzego podpisu, wygasłego tokenu, braku `sub`, algorytmu `none` |
| `services/authService.ts` (`registerUser`) | hash zamiast hasła, ponowienie przy kolizji aliasu, 409 przy zajętym e-mailu, limit 3 prób, przekazanie innych błędów bazy |

Atrapy Prismy stosujemy tylko na tym poziomie. ADR-018 zostaje w mocy: endpointy testujemy na
prawdziwej bazie (poziom komponentowy), a atrapy pozwalają sprawdzić ścieżki, których nie da się
wywołać przez API, np. kolizję losowego aliasu.

## 4. Testy komponentowe (integracyjne API)

**Cel:** sprawdzić każdy scenariusz z kryteriów akceptacji na działającej aplikacji Express
i prawdziwej bazie SQLite (ADR-018).

**Środowisko:** `globalSetup` usuwa `prisma/test.db` i tworzy ją od zera przez
`prisma migrate deploy`, przed każdym testem czyścimy dane. Zmienne (`DATABASE_URL`,
`JWT_SECRET`, `NODE_ENV=test`) ustawia `vitest.config.ts`, więc `dev.db` i `.env` nie są używane.
Pliki działają po kolei, bo dzielą jedną bazę.

| Historia | Scenariusze (wybrane) |
| --- | --- |
| US01 sc. 1: rejestracja | 201 z aliasem, e-mail zapisany małymi literami, hash bcrypt w bazie, alias w formacie PrzymiotnikRzeczownikLiczba i różny dla kont, 409 przy zajętym e-mailu (też inną wielkością liter), 400 z polami przy złych danych i brak konta, równoczesne rejestracje tego samego e-maila |
| US01 sc. 2: prywatność | odpowiedzi nie zawierają `passwordHash`; e-mail dostaje tylko sam właściciel konta (rejestracja, logowanie, `/api/auth/me`); profilu publicznego jeszcze nie ma, więc pełny scenariusz sprawdzimy w UAT |
| US01: sesja | ciasteczko `sg_token`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=604800`, bez `Secure` poza produkcją; ten sam komunikat 401 dla złego e-maila i hasła; `/me` bez tokenu, ze sfałszowanym tokenem i po usunięciu konta (401 i wyczyszczone ciasteczko); wylogowanie |
| US02 sc. 1 i 2 | zapis celu i post w feedzie tylko dla celu publicznego, brak nazwy → 400 bez zapisu, walidacja typu, kwoty, terminu i widoczności, limit 5 aktywnych celów, właściciel z tokenu, cudzy cel → 404 |
| US03 sc. 1: zapis postępu | zaliczenie dnia i odświeżone statystyki, 409 przy drugim zapisie dnia, dwa równoczesne kliknięcia → jeden wpis, kilka treningów dziennie, kamień milowy z postem powiązanym z wpisem, cel prywatny bez postów, cel kwotowy kończy się sam na 100% (też przy groszach), próg raz na cel, cudzy cel → 404 |
| US03 sc. 2: notatka | notatka prywatna domyślnie, meldunek po „Pokaż notatkę kibicom” tylko w celu publicznym, notatka przy kamieniu milowym w tym samym poście, historia z notatkami stronami po 30 |
| US03: cofanie i termin | cofnięcie usuwa wpis i posty, cofnięcie wpłaty otwiera cel ukończony automatycznie (ręcznie zakończony zostaje), cel zarchiwizowany → 409, cudzy wpis → 404; minięty termin w statystykach, przedłużenie, ręczne zakończenie bez posta, archiwizacja; tekst „Pochwal się” na poście kamienia milowego |
| Wspólne | niepoprawny JSON → 400, nieznana ścieżka → 404, `GET /api/health` (baza działa i nie działa) |

**Błąd znaleziony przez testy:** test równoczesnych rejestracji tego samego e-maila zwracał
`[201, 500, 500]` zamiast `[201, 409, 409]`. Prisma 7 z adapterem better-sqlite3 nie podaje
`meta.target` w błędzie P2002, więc serwer brał naruszenie unikalności e-maila za kolizję aliasu,
trzy razy ponawiał zapis i kończył błędem 500. Zmieniliśmy obsługę tak, żeby po P2002 sprawdzała
w bazie, czy e-mail jest już zajęty.

## 5. Testy wydajnościowe

**Cel:** sprawdzić, czy API odpowiada szybko przy obciążeniu typowym dla projektu studenckiego,
zbadać wpływ rozmiaru danych (liczba wpisów postępu na konto) i znaleźć wąskie gardła przed
wdrożeniem feedu i komentarzy (US04–US05).

**Stan:** wdrożone w `server/perf/` (`npm run perf` / `npm run perf:smoke`). Szczegółowy raport
z pełnego przebiegu (04.12.2026) znajduje się w [WYNIKI_WYDAJNOSCI.md](WYNIKI_WYDAJNOSCI.md).

**Narzędzie:** k6 (scenariusze w JavaScript, progi `thresholds` przerywają test, raport z
percentylami). Alternatywa: autocannon, prostszy, ale bez scenariuszy z logowaniem i progów.

**Środowisko:** zbudowany serwer (`npm run build`, `node dist/index.js`) z `NODE_ENV=production`,
osobna baza `perf.db` wypełniona `server/perf/seedPerf.ts` (293 konta, 910 celów, 24 050 wpisów),
pomiar lokalny (`http://127.0.0.1:5050`, bez wpływu sieci).

| Scenariusz | Obciążenie | Kryterium zaliczenia | Wynik (04.12.2026) |
| --- | --- | --- | --- |
| `GET /api/health` (punkt odniesienia) | 50 VU, 1 min | p95 < 50 ms, błędy < 1% | **PASS** (p95 = 10,1 ms, 10 922 RPS) |
| `GET /api/goals` zalogowanego użytkownika | 20 VU, 1 min | p95 < 200 ms, błędy < 1% | **PASS** (p95 = 48,9 ms, 483 RPS) |
| `POST /api/goals` + `GET /api/goals` (+ `DELETE`) | 10 VU, 1 min | p95 < 300 ms, błędy < 1% | **PASS** (p95 = 59,6 ms, 177 RPS) |
| `POST /api/auth/login` | 10 VU, 1 min | p95 < 500 ms, błędy < 1% | **FAIL** (p95 = 912,4 ms, 0% błędów – kompromis bcrypt) |
| Przepływ US03 (`POST/GET/DELETE /progress`) | 10 VU, 1 min | zapis < 300 ms, odczyt < 200 ms | **PASS** (p95 = 63,3 ms, 211 RPS) |
| Rozmiar danych (`data-volume`: S / M / L) | 10 VU × 30 s / profil | S < 200 ms, M < 300 ms, L < 500 ms | **PASS** (S: 61,8 ms, M: 76,0 ms, L: 250,4 ms) |
| Rampa do załamania (`GET /api/goals`) | 10 → 200 VU w 3 min | liczba VU dla p95 > 1 s | **PASS** (do 200 VU p95 = 419,0 ms, 0% błędów) |

Zgodnie z przewidywaniami najwolniejsze okazało się logowanie: `bcryptjs` z kosztem 10 celowo
zajmuje procesor (ADR-008) – utrzymujemy ten koszt jako świadomy kompromis bezpieczeństwa.
Drugim zaobserwowanym gardłem są piki `p99` (0,67–1,25 s) przy równoległym zapisie do SQLite.

## 6. Testy akceptacyjne przez UI (plan)

**Cel:** potwierdzić, że historie US01 i US02 działają z punktu widzenia użytkownika, w
przeglądarce, na telefonie i komputerze.

**Część automatyczna: Playwright.** Testy E2E uruchamiają klienta (Vite) i serwer na bazie
testowej, a każdy scenariusz z kryteriów akceptacji przechodzą w dwóch rozdzielczościach
(375×812 i 1440×900). Wybraliśmy Playwright, bo sam uruchamia serwery (`webServer`), ma emulację
urządzeń i nagrywa ślad przy błędzie. Alternatywa: Cypress, ale gorzej obsługuje kilka kart i
emulację telefonu.

| Scenariusz | Kroki | Oczekiwany wynik |
| --- | --- | --- |
| US01 sc. 1 | rejestracja poprawnym e-mailem i hasłem | ekran powitalny z aliasem, sesja zostaje po odświeżeniu |
| US01: błędy | zajęty e-mail, za krótkie hasło | komunikat pod polem, brak przejścia dalej |
| US01 sc. 2 | podgląd danych innego użytkownika (gdy powstanie profil publiczny) | widoczny alias, brak e-maila w treści strony |
| US01: wylogowanie | wyloguj, wejdź na `/cele` | przekierowanie do logowania |
| US02 sc. 1 | dodanie celu z nazwą, opisem, terminem i widocznością | cel na liście „Moje cele” |
| US02 sc. 2 | zapis bez nazwy | komunikat „Podaj nazwę celu”, formularz otwarty, cel niezapisany |
| US02: limit | szósty aktywny cel | komunikat o limicie 5 celów |

**Część ręczna: sesja UAT.** 3–5 osób spoza zespołu dostaje zadania z map podróży użytkownika
(`docs/user_journey`) bez instrukcji obsługi. Zapisujemy, czy zadanie się udało, ile trwało i gdzie
osoba się zawahała. Wyniki porównamy z punktami bólu z map podróży.

**Kryterium zaliczenia:** wszystkie scenariusze Playwright przechodzą w obu rozdzielczościach,
a w sesji ręcznej co najmniej 80% zadań kończy się sukcesem bez pomocy.

## 7. Kryteria wejścia i wyjścia

- Kod trafia do `main` przez PR tylko wtedy, gdy przechodzą `npm run check` i `npm test`.
- Pokrycie kodu backendu (bez wygenerowanego klienta Prisma i `index.ts`) nie może spaść poniżej
  80% dla linii, gałęzi, funkcji i instrukcji. Próg sprawdza `npm run test:coverage` i kończy się
  błędem, gdy nie jest spełniony. Obecnie (po US03): 99,8% linii, 94,4% gałęzi, 100% funkcji.
- Każdy nowy scenariusz z kryteriów akceptacji (US04–US05) dostaje co najmniej jeden test
  komponentowy, a po powstaniu UI także test Playwright.
- Błąd znaleziony ręcznie najpierw zapisujemy jako test, który nie przechodzi, a dopiero potem
  poprawiamy kod.

## 8. Harmonogram

| Termin | Zakres |
| --- | --- |
| zajęcia 8 (sprawozdanie) | plan testów, testy jednostkowe, rozszerzone testy US01, raport pokrycia, poprawka błędu z równoczesną rejestracją |
| do prezentacji (13.12.2026) | skrypty k6 i wyniki pomiarów, testy Playwright dla US01 i US02, sesja UAT z 3–5 osobami, podsumowanie wyników |
| 3.12.2026 | testy jednostkowe i komponentowe US03 (reguły z ADR-019) |
| później | testy dla US04–US05, uruchamianie testów w CI przy każdym PR |
