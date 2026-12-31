# Plan testów SecretGoals

Autorzy: Łukasz Michno, Aleksandra Nowak · wersja 2.3 z 31.12.2026

Dokument opisuje, jak testujemy aplikację na czterech poziomach: jednostkowym, komponentowym
(integracyjnym API), wydajnościowym i akceptacyjnym (UAT przez interfejs). Dla każdego poziomu
podajemy zakres, narzędzia, kryteria zaliczenia i stan prac. Poziomy jednostkowy, komponentowy,
wydajnościowy oraz automatyczna część UAT (Playwright) działają w repozytorium; na prezentację
(13.12.2026) pozostaje przeprowadzenie ręcznej sesji UAT z osobami spoza zespołu.

## 1. Zakres

Testujemy to, co jest już zaimplementowane:

- **US01** rejestracja, logowanie, anonimowy alias, sesja w ciasteczku `sg_token` (JWT, httpOnly),
- **US02** dodawanie celu, lista celów i trwałe usuwanie celu (`POST/GET /api/goals`,
  `GET/DELETE /api/goals/:id`, ADR-020),
- **US03** aktualizowanie postępów: zapis, uzupełnianie dni, cofanie, historia, statystyki celu,
  kamienie milowe, decyzja po terminie (`/api/goals/:id/progress`, `PATCH /api/goals/:id`,
  `PATCH /api/posts/:id`, reguły w ADR-019),
- **US04** Społeczność: feed z filtrami, „Wspieram”, komentarze (`/api/feed`,
  `/api/posts/:id`, `/api/posts/:id/support`, `/api/posts/:id/comments`, ADR-023),
- wspólne elementy backendu: walidacja, format błędów `{ error, fields? }` (ADR-006),
  `GET /api/health`.

Poza zakresem tej wersji: US05 (jeszcze jej nie ma), testy jednostkowe komponentów React,
bezpieczeństwo poza tym, co wynika z kryteriów US01 (np. pentesty), dostępność (WCAG).

## 2. Poziomy testów w skrócie

| Poziom | Co sprawdza | Narzędzia | Gdzie | Stan |
| --- | --- | --- | --- | --- |
| Jednostkowe | czyste funkcje i pojedyncze moduły bez bazy i HTTP | Vitest, `vi.mock` | `server/test/unit/` | zrobione: 133 testy |
| Komponentowe (integracyjne API) | endpoint przez wszystkie warstwy: trasa, kontroler, serwis, Prisma, SQLite | Vitest + Supertest, baza `test.db` | `server/test/*.test.ts` | zrobione: 102 testy (US01, US02, US03, health; łącznie 235 testów z jednostkowymi) |
| Wydajnościowe | czas odpowiedzi, odsetek błędów i skalowanie z rozmiarem danych pod obciążeniem | k6 (ADR-021) | `server/perf/` | zrobione: 7 scenariuszy – 6 zaliczonych, 1 świadomie niezaliczony dla logowania ([wyniki](WYNIKI_WYDAJNOSCI.md), [snapshot](snapshots/perf-summary.json)) |
| Akceptacyjne (UAT przez UI) | pełny scenariusz biznesowy, kryteria akceptacji US01–US03 oraz animacje i nagrody w przeglądarce (telefon i komputer) | Playwright (ADR-021) + sesja z osobami spoza zespołu | `e2e/` | automatyczne zrobione: 29 scenariuszy × 2 rozdzielczości = 58 testów (`reducedMotion: 'reduce'` domyślnie, `animacje.spec.ts` i `test:e2e:demo` z pełnymi animacjami; [wyniki](WYNIKI_UAT.md), [snapshot](snapshots/uat-results.txt)); sesja ręczna zaplanowana |
| Fuzzing | zachowanie backendu przy losowych i niepoprawnych danych | Vitest + fast-check (ADR-028) | `server/fuzz/` | zrobione 31.12.2026: 8 325 żądań do 30 endpointów, znalezione i poprawione 7 błędów ([wyniki](FUZZING.md)) |

Uruchamianie:
- w `server/`: `npm test` (wszystko – 235 testów), `npm run test:unit`, `npm run test:api`, `npm run test:coverage` (z raportem pokrycia w `server/coverage/`),
- w katalogu głównym (wymaga jednorazowego `npx playwright install chromium`, na Linuxie `npx playwright install --with-deps chromium`): `npm run test:e2e` (Playwright na `mobile` i `desktop`), `npm run test:e2e:mobile`, `npm run test:e2e:desktop`, `npm run test:e2e:ui`, `npm run test:e2e:demo` (pokaz z pełnymi animacjami),
- w katalogu głównym: `npm run fuzz` (fuzzing, opcje w [FUZZING.md](FUZZING.md#4-uruchamianie)),
- w katalogu głównym (wymaga lokalnej instalacji `k6` – instrukcja dla Windows, macOS i Linuxa w [WYNIKI_WYDAJNOSCI.md](WYNIKI_WYDAJNOSCI.md#5-jak-odtworzyć-pomiary)): `npm run perf` (pełny zestaw) lub `npm run perf:smoke` (szybka weryfikacja).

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
| US02 / ADR-020: usuwanie celu | trwałe usunięcie celu (`DELETE /api/goals/:id`) z wpisami postępu, postami oraz kaskadowo cudzymi komentarzami i wsparciem, usuwanie celu ukończonego i zarchiwizowanego, równoczesne podwójne usunięcie (`204` i `404`), cudzy lub nieistniejący cel → 404, bez logowania → 401 |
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

**Stan:** wdrożone w `server/perf/` (`npm run perf` / `npm run perf:smoke`, 6 zaliczonych i 1
świadomie niezaliczony scenariusz dla logowania). Szczegółowy raport z pełnego przebiegu
(05.12.2026) znajduje się w [WYNIKI_WYDAJNOSCI.md](WYNIKI_WYDAJNOSCI.md), a surowy zrzut JSON w
[snapshots/perf-summary.json](snapshots/perf-summary.json).

**Narzędzie:** k6 (scenariusze w TypeScripcie, progi `thresholds` oceniają wynik PASS/FAIL oraz kod
wyjścia po zakończeniu scenariusza – bez przerywania przebiegu w trakcie, raport z percentylami;
decyzja w ADR-021). Alternatywa: autocannon, prostszy, ale bez scenariuszy z logowaniem i progów.

**Środowisko:** zbudowany serwer (`npm run build`, `node dist/index.js`) z `NODE_ENV=production`,
osobna baza `perf.db` wypełniona `server/perf/seedPerf.ts` (293 konta, 910 celów, 24 050 wpisów),
pomiar lokalny (`http://127.0.0.1:5050`, bez wpływu sieci).

| Scenariusz | Obciążenie | Kryterium zaliczenia | Wynik (05.12.2026) |
| --- | --- | --- | --- |
| `GET /api/health` (punkt odniesienia) | 50 VU, 1 min | p95 < 50 ms, błędy < 1% | **PASS** (p95 = 9,2 ms, 9 930 RPS) |
| `GET /api/goals` zalogowanego użytkownika | 20 VU, 1 min | p95 < 200 ms, błędy < 1% | **PASS** (p95 = 63,1 ms, 364 RPS) |
| `POST /api/goals` + `GET /api/goals` (+ `DELETE`) | 10 VU, 1 min | p95 < 300 ms, błędy < 1% | **PASS** (p95 = 90,4 ms, 136 RPS) |
| `POST /api/auth/login` | 10 VU, 1 min | p95 < 500 ms, błędy < 1% | **FAIL** (p95 = 1 433,0 ms, 0% błędów – świadomy kompromis bcrypt) |
| Przepływ US03 (`POST/GET/DELETE /progress`) | 10 VU, 1 min | zapis < 300 ms, odczyt < 200 ms | **PASS** (p95 = 112,7 ms, 147 RPS) |
| Rozmiar danych (`data-volume`: S / M / L) | 10 VU × 30 s / profil | S < 200 ms, M < 300 ms, L < 500 ms (kryterium zespołu) | **PASS** (S: 186,5 ms, M: 144,8 ms, L: 394,3 ms) |
| Rampa do załamania (`GET /api/goals`) | 10 → 200 VU w 3 min | liczba VU dla p95 > 1 s | **nie przekroczono 1 s p95 do 200 VU** (p95 = 595,8 ms w paśmie 151–200 VU, 0% błędów) |

Zgodnie z przewidywaniami najwolniejsze okazało się logowanie: `bcryptjs` z kosztem 10 celowo
zajmuje procesor (ADR-008) – utrzymujemy ten koszt jako świadomy kompromis bezpieczeństwa (dlatego
scenariusz `auth-login` jest wyłączony z bramki kodu wyjścia w `runPerf.ts`). Drugim zaobserwowanym
gardłem są piki `p99` (0,54–0,94 s) przy równoległym zapisie do SQLite.

## 6. Testy akceptacyjne przez UI

**Cel:** potwierdzić, że historie **US01, US02 i US03** oraz pełny przepływ biznesowy działają
z punktu widzenia użytkownika, w prawdziwej przeglądarce, na telefonie (`375×812`) i komputerze
(`1440×900`).

**Stan części automatycznej:** wdrożone w `e2e/` (`npm run test:e2e`, decyzja w ADR-021).
Szczegółowy raport z pełnego uruchomienia (06.12.2026) znajduje się w [WYNIKI_UAT.md](WYNIKI_UAT.md),
a surowy wynik reportera w [snapshots/uat-results.txt](snapshots/uat-results.txt).

**Część automatyczna: Playwright.** Konfiguracja (`playwright.config.ts`) uruchamia przez
`webServer` odizolowany backend Express (`127.0.0.1:5055`) na świeżej bazie `server/prisma/e2e.db`
(tworzonej z migracji przez `e2e/startServer.ts` uruchamiany przez `tsx`, bez naruszania `dev.db`
i `test.db`) oraz klienta Vite (`127.0.0.1:5175`). Każdy scenariusz przechodzi w dwóch projektach:
`mobile` (`375×812`, `isMobile: true`, `hasTouch: true`) i `desktop` (`1440×900`). Domyślny
zestaw działa w trybie `reducedMotion: 'reduce'` (stabilność bez zależności od czasu trwania
animacji), natomiast dedykowany plik `animacje.spec.ts` oraz pokaz `npm run test:e2e:demo`
uruchamiają się z `reducedMotion: 'no-preference'`. Przy błędzie zapisywane są ślad (`trace`),
zrzut ekranu i nagranie wideo, a raport HTML trafia do `e2e/playwright-report/`.

| Plik / Scenariusz | Kroki | Oczekiwany wynik | Wynik (06.12.2026) |
| --- | --- | --- | --- |
| `business-journey.spec.ts` (pełny cykl E2E) | rejestracja z podglądem aliasu → powitanie i `reload` → seria dzienna z notatką i cofnięciem → cel kwotowy (kamień milowy 50% + „Pochwal się” + ukończenie 100%) → licznik tygodniowy prywatny (`+1`/`−`) → archiwizacja i usunięcie → `/profil`, wylogowanie i ponowne logowanie | pełny cykl biznesowy US01–US03 działa spójnie i utrwala dane w bazie | **PASS** (mobile + desktop + demo) |
| `us01-auth.spec.ts`: US01 sc. 1 | rejestracja poprawnym e-mailem i hasłem | ekran powitalny z aliasem, sesja zostaje po odświeżeniu | **PASS** (mobile + desktop) |
| `us01-auth.spec.ts`: US01 błędy | niepoprawne pola rejestracji, zajęty e-mail (także wielkie litery), złe dane logowania | komunikaty pod polami / alert 401, brak przejścia dalej | **PASS** (mobile + desktop) |
| `us01-auth.spec.ts`: US01 sc. 2 (bieżący UI) | sprawdzenie `/cele` i `/profil` po zalogowaniu *(pełny podgląd profilu innej osoby dojdzie z US04–US05)* | widoczny anonimowy alias, brak adresu e-mail w treści strony | **PASS** (mobile + desktop) |
| `us01-auth.spec.ts`: US01 wylogowanie | wylogowanie z `/profil`, wejście na `/cele` | wyświetlenie ekranu logowania, brak dostępu do celów | **PASS** (mobile + desktop) |
| `us02-goals.spec.ts`: US02 sc. 1 | dodanie celu z nazwą, opisem, kategorią, terminem i widocznością | cel na liście „Twoje cele” z poprawną datą terminu (również po `reload`) | **PASS** (mobile + desktop) |
| `us02-goals.spec.ts`: US02 sc. 2 i walidacja | przejście dalej bez kategorii i bez nazwy, kwota `0`, wyjście z kreatora z potwierdzeniem | komunikat „Podaj nazwę celu” / walidacja pola, kreator zostaje na kroku, cel niezapisany | **PASS** (mobile + desktop, 27.12.2026) |
| `us02-goals.spec.ts`: kreator (ADR-026) | podpowiedź nazwy, sposobu liczenia i tempa do terminu, „wstecz” przeglądarki, poprawka z podsumowania, odświeżenie w środku | podpowiedzi zgodne z kategorią i nazwą, cofanie o jeden krok, powrót do podsumowania po poprawce | **PASS** (mobile + desktop, 27.12.2026) |
| `us02-goals.spec.ts`: US02 limit | 5 aktywnych celów → otwarcie kreatora → archiwizacja jednego → ponowne dodanie | informacja o limicie od razu po otwarciu; po archiwizacji 6. cel się zapisuje | **PASS** (mobile + desktop, 27.12.2026) |
| `us03-progress.spec.ts`: seria dzienna i notatki | potknięcie z notatką, blokada duplikatu, usunięcie z historii (z potwierdzeniem), zaliczenie dnia | aktualizacja serii, blokada ponownego zapisu tego samego dnia, spójna historia | **PASS** (mobile + desktop) |
| `us03-progress.spec.ts`: cel kwotowy 100% i cofanie | walidacja własnej kwoty (`0`), wpłata 100%, cofnięcie wpłaty z historii (z potwierdzeniem) | automatyczne ukończenie celu (modal „Cel osiągnięty”), cofnięcie otwiera cel ponownie | **PASS** (mobile + desktop) |
| `us03-progress.spec.ts`: backfill i termin | uzupełnienie zapomnianego dnia („Wczoraj”), baner po minięciu terminu (`DeadlineBanner`) | uzupełnienie zwiększa serię do `1 dzień z rzędu`; przedłużenie lub zakończenie zamyka baner terminu | **PASS** (mobile + desktop) |
| `animacje.spec.ts`: nagrody, przejścia i „Ogranicz ruch” (14 scenariuszy) | zmiana `reducedMotion` w locie, cząsteczki przy zaliczeniu dnia / kamieniu milowym 50% / konfetti 100%, brak cząsteczek przy potknięciu i błędzie 500, przytrzymanie i zwinięcie zaległego dnia, podwójne kliknięcie, „Cofnij” w trakcie animacji, kreator „Nowy cel”, zastępowanie toastu, przełączanie celów i nawigacji bez dublowania ról ARIA, dodanie i usunięcie wpisu z historii | nagrody odpalają się po sukcesie i sprzątają canvas, przejścia nie dublują ról ARIA, w trybie `reduce` brak cząsteczek i błędów w konsoli | **PASS** (mobile + desktop) |

**Część ręczna: sesja UAT.** 3–5 osób spoza zespołu dostaje zadania z map podróży użytkownika
(`docs/user_journey`) bez instrukcji obsługi. Zapisujemy, czy zadanie się udało, ile trwało i gdzie
osoba się zawahała. Wyniki porównamy z punktami bólu z map podróży.

**Kryterium zaliczenia:** wszystkie scenariusze Playwright przechodzą w obu rozdzielczościach
(**spełnione: 58/58 PASS**), a w sesji ręcznej co najmniej 80% zadań kończy się sukcesem bez pomocy.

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
| 3.12.2026 | testy jednostkowe i komponentowe US03 (reguły z ADR-019) |
| 4.12.2026 | pierwsza wersja testów wydajnościowych k6 ([WYNIKI_WYDAJNOSCI.md](WYNIKI_WYDAJNOSCI.md)) oraz automatycznych testów UAT Playwright dla US01–US03 ([WYNIKI_UAT.md](WYNIKI_UAT.md)) |
| 5.12.2026 | testy API dla ADR-020 (`DELETE /api/goals/:id`, łącznie 235 testów), migracja scenariuszy k6 i `startServer` do TS, poprawki po code review, ADR-021 oraz zarchiwizowane snapshoty wyników w `docs/testy/snapshots/` |
| 6.12.2026 | wdrożenie animacji, przejść i nagród (ADR-022), tryb `reducedMotion: 'reduce'` dla testów funkcjonalnych, 14 nowych scenariuszy E2E w `animacje.spec.ts` (łącznie **58/58 PASS**) oraz weryfikacja trybu pokazu `npm run test:e2e:demo` z pełnymi animacjami |
| do prezentacji (13.12.2026) | sesja ręczna UAT z 3–5 osobami spoza zespołu i podsumowanie obserwacji |
| 31.12.2026 | fuzzing backendu z poprawkami znalezionych błędów, uruchamiany w CI ([FUZZING.md](FUZZING.md)) |
| później | testy dla US04–US05, uruchamianie testów w CI przy każdym PR |
