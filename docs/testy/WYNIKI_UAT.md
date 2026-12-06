# Wyniki automatycznych testów akceptacyjnych UAT (UI) – SecretGoals

Data wykonania: **06.12.2026** · Zakres: **Pełny scenariusz biznesowy + US01, US02, US03 + animacje i nagrody (ADR-022)** · Plan testów: [PLAN_TESTOW.md](PLAN_TESTOW.md) · Surowy wynik: [snapshots/uat-results.txt](snapshots/uat-results.txt)

Dokument podsumowuje wyniki automatycznych testów akceptacyjnych UAT uruchamianych przez interfejs
użytkownika w prawdziwej przeglądarce (Playwright). Testy sprawdzają działanie całej aplikacji
End-to-End (React + Vite → Express 5 → Prisma 7 → SQLite) w dwóch docelowych rozdzielczościach:
**telefon (`375×812`)** i **komputer (`1440×900`)**.

---

## 1. Środowisko i konfiguracja uruchomienia

| Parametr | Wartość |
| --- | --- |
| Narzędzie | **Playwright (`@playwright/test` v1.65.2)** |
| Przeglądarka | **Chromium** (Headless Shell dla `mobile`/`desktop`, widoczne okno Chromium w `demo`) |
| Projekty (rozdzielczości) | `mobile`: `375×812` (`isMobile: true`, `hasTouch: true`), `desktop`: `1440×900` |
| Tryb ruchu (`reducedMotion`) | `reduce` domyślnie dla testów funkcjonalnych (`playwright.config.ts`), `no-preference` w `animacje.spec.ts` oraz `playwright.demo.config.ts` |
| Backend i frontend | Uruchamiane automatycznie przez `webServer` w `playwright.config.ts`: Express na `http://127.0.0.1:5055`, Vite na `http://127.0.0.1:5175` |
| Baza danych | Odizolowana baza SQLite `server/prisma/e2e.db`, tworzona od zera z migracji Prisma (`e2e/startServer.ts` uruchamiany przez `tsx`), bez ingerencji w `dev.db`, `test.db` i `perf.db` |
| Strefa czasowa i język | `Europe/Warsaw`, `pl-PL` |
| Równoległość i artefakty | `2 workers` (dopasowane do 2 rdzeni CPU VM), ślad (`trace`), zrzut ekranu i wideo zapisywane przy błędzie; raport HTML w `e2e/playwright-report/` |
| Polecenia uruchomienia | `npm run test:e2e`, `npm run test:e2e:mobile`, `npm run test:e2e:desktop`, `npm run test:e2e:ui`, `npm run test:e2e:demo` |

---

## 2. Podsumowanie wyników

| Metryka | Wartość |
| --- | --- |
| Liczba plików testowych | **5** (`animacje`, `business-journey`, `us01-auth`, `us02-goals`, `us03-progress`) |
| Liczba unikalnych scenariuszy | **29** |
| Łączna liczba uruchomień (× 2 rozdzielczości) | **58** (`29 mobile` + `29 desktop`) |
| Zaliczone (**PASS**) | **58 / 58 (100%)** |
| Niezaliczone (**FAIL**) / powtórzenia (**retries**) | **0 / 0** |
| Całkowity czas wykonania zestawu | **4,6 min** |
| Tryb pokazu z pełnymi animacjami (`npm run test:e2e:demo`) | **1 / 1 PASS** (`46,4 s`, widoczna przeglądarka, `slowMo: 500`) |
| Surowy zrzut reportera listowego | [snapshots/uat-results.txt](snapshots/uat-results.txt) |
| Status kryterium zaliczenia ([PLAN_TESTOW.md – sekcja 6](PLAN_TESTOW.md#6-testy-akceptacyjne-przez-ui)) | **SPEŁNIONE** (100% PASS w obu rozdzielczościach) |

Dodatkowo zweryfikowano brak regresji na pozostałych poziomach:
- `npm run check` (`oxlint`, `prettier --check`, `tsc` dla `server`, `client` i `e2e`) – **PASS (0 błędów, 0 ostrzeżeń)**,
- `npm test` (testy jednostkowe i komponentowe API w `server/`) – **PASS (235 / 235 testów: 133 jednostkowe + 102 komponentowe API, 16 / 16 plików)**.

---

## 3. Zestawienie szczegółowe wszystkich scenariuszy

| # | Plik | Scenariusz | Mobile (`375×812`) | Desktop (`1440×900`) | Wynik |
| --- | --- | --- | ---: | ---: | --- |
| 1 | `business-journey.spec.ts` | Pełny cykl biznesowy E2E (US01 → US02 → US03 → Profil) | 24,2 s | 24,2 s | **PASS** |
| 2 | `us01-auth.spec.ts` | US01 sc. 1: rejestracja, ekran powitalny z aliasem, sesja po `reload` | 6,2 s | 6,7 s | **PASS** |
| 3 | `us01-auth.spec.ts` | US01: błędy walidacji formularza rejestracji | 3,4 s | 3,8 s | **PASS** |
| 4 | `us01-auth.spec.ts` | US01: zajęty adres e-mail (także wielkie litery) → 409 pod polem | 8,0 s | 8,9 s | **PASS** |
| 5 | `us01-auth.spec.ts` | US01: błędne dane logowania → jednolity komunikat błędu | 6,4 s | 8,1 s | **PASS** |
| 6 | `us01-auth.spec.ts` | US01: wylogowanie z `/profil` i ochrona trasy `/cele` | 6,0 s | 6,4 s | **PASS** |
| 7 | `us01-auth.spec.ts` | US01 sc. 2 (zakres bieżącego UI): alias widoczny, brak e-maila w DOM | 4,5 s | 5,0 s | **PASS** |
| 8 | `us02-goals.spec.ts` | US02 sc. 1: dodanie celu (nazwa, opis, kategoria, dokładna data terminu, widoczność) i trwałość po `reload` | 7,2 s | 7,9 s | **PASS** |
| 9 | `us02-goals.spec.ts` | US02 sc. 2: zapis bez nazwy → „Podaj nazwę celu”, modal otwarty, brak zapisu | 7,4 s | 7,3 s | **PASS** |
| 10 | `us02-goals.spec.ts` | US02: walidacja pól warunkowych (kwota docelowa i licznik tygodniowy) | 6,0 s | 6,4 s | **PASS** |
| 11 | `us02-goals.spec.ts` | US02: limit 5 aktywnych celów + odblokowanie 6. po archiwizacji | 12,8 s | 13,4 s | **PASS** |
| 12 | `us03-progress.spec.ts` | US03 sc. 1 i 2: seria dzienna — potknięcie, blokada duplikatu, usunięcie z historii (z potwierdzeniem), zaliczenie z notatką | 7,6 s | 7,8 s | **PASS** |
| 13 | `us03-progress.spec.ts` | US03: cel kwotowy — walidacja własnej kwoty, ukończenie 100%, ponowne otwarcie po cofnięciu wpłaty | 9,0 s | 8,5 s | **PASS** |
| 14 | `us03-progress.spec.ts` | US03: uzupełnianie zapomnianego dnia (backfill za wczoraj) | 9,1 s | 8,5 s | **PASS** |
| 15 | `us03-progress.spec.ts` | US03: decyzja po minięciu terminu (`DeadlineBanner`) — przedłużenie i ręczne zakończenie | 11,0 s | 7,4 s | **PASS** |
| 16 | `animacje.spec.ts` | Zmiana „Ogranicz ruch” w trakcie działania wyłącza cząsteczki | 8,6 s | 7,7 s | **PASS** |
| 17 | `animacje.spec.ts` | Zaliczenie dnia: cząsteczki pojawiają się i znikają, przycisk w stanie zaliczonym | 10,9 s | 12,3 s | **PASS** |
| 18 | `animacje.spec.ts` | Potknięcie nie odpala cząsteczek | 6,7 s | 7,6 s | **PASS** |
| 19 | `animacje.spec.ts` | Zaległy dzień: zielony ptaszek, potem wiersz znika | 11,7 s | 13,2 s | **PASS** |
| 20 | `animacje.spec.ts` | Podwójne kliknięcie zapisuje jeden dzień | 7,1 s | 7,1 s | **PASS** |
| 21 | `animacje.spec.ts` | „Cofnij” w trakcie animacji przywraca przyciski | 7,9 s | 7,6 s | **PASS** |
| 22 | `animacje.spec.ts` | Błąd zapisu (500): brak cząsteczek, jest komunikat błędu | 7,2 s | 7,3 s | **PASS** |
| 23 | `animacje.spec.ts` | Przełączenie celu w trakcie przytrzymania zaległego dnia nie sypie błędami | 13,8 s | 15,7 s | **PASS** |
| 24 | `animacje.spec.ts` | Modal „Nowy cel” otwiera się i zamyka z animacją | 5,3 s | 5,7 s | **PASS** |
| 25 | `animacje.spec.ts` | Kamień milowy 50%: średni wybuch, ukończenie 100%: konfetti | 14,2 s | 21,7 s | **PASS** |
| 26 | `animacje.spec.ts` | Nowy toast zastępuje stary bez dublowania | 8,1 s | 7,9 s | **PASS** |
| 27 | `animacje.spec.ts` | Przełączanie celów: zawsze najwyżej jedna karta „Wybrany cel” | 9,2 s | 8,6 s | **PASS** |
| 28 | `animacje.spec.ts` | Nawigacja Cele → Profil → Cele działa z przejściem | 7,3 s | 8,0 s | **PASS** |
| 29 | `animacje.spec.ts` | Nowy wpis pojawia się w historii, usunięty znika | 8,2 s | 8,3 s | **PASS** |

---

## 4. Przebieg głównego scenariusza biznesowego (`business-journey.spec.ts`)

Główny test akceptacyjny weryfikuje ciągłe korzystanie z aplikacji przez nowego użytkownika w 6
powiązanych etapach:

1. **Wejście jako gość i rejestracja (US01):** wejście na `/cele` wyświetla formularz logowania;
   przełączenie na zakładkę „Rejestracja”, test przycisku „Losuj” podglądu aliasu, wypełnienie
   danych z akceptacją regulaminu i utworzenie konta.
2. **Powitanie, anonimowość i sesja (US01):** weryfikacja ekranu „Witaj w Secret Goals”, formatu
   wygenerowanego aliasu (`PrzymiotnikRzeczownikLiczba`), braku adresu e-mail w treści strony oraz
   utrzymania sesji po przeładowaniu przeglądarki (`reload`).
3. **Cel 1 – Seria dzienna (US02 + US03):** dodanie publicznego celu „Zero nikotyny” z opisem
   i terminem, zapisanie dnia z notatką udostępnioną kibicom („Widoczne dla kibiców”), cofnięcie
   wpisu z toasta („Cofnij”) oraz ponowny zapis z prywatną notatką.
4. **Cel 2 – Cel kwotowy i kamienie milowe (US02 + US03):** dodanie publicznego celu „Poduszka
   finansowa” (`1 000 zł`), przełączanie między celami w `GoalSwitcher`, szybka wpłata `+500 zł`
   uruchamiająca modal **„50% celu osiągnięte”** z zapisem komentarza **„Pochwal się społeczności”**
   (`PATCH /api/posts/:id`), a następnie dopłata `500 zł` w modalu „Inna kwota” kończąca cel
   automatycznie na **100%** (modal **„Cel osiągnięty”**, odznaka „Ukończony”).
5. **Cel 3 – Licznik tygodniowy i zarządzanie celami (US02 + US03):** dodanie prywatnego celu
   „Bieganie w parku” (`3` razy w tygodniu), weryfikacja braku opcji udostępniania notatki,
   zliczanie sesji `+1` i `−`, archiwizacja celu oraz trwałe usunięcie ukończonego celu kwotowego.
6. **Profil, wylogowanie i powrót do konta (US01):** przejście do `/profil` (z paska bocznego na
   desktopie / dolnej nawigacji na mobile), sprawdzenie aliasu i braku e-maila, wylogowanie,
   potwierdzenie ochrony trasy `/cele` oraz ponowne zalogowanie weryfikujące zachowanie pozostałego
   celu i jego historii.

---

## 5. Uwagi, ograniczenia zakresu i dalsze kroki

- **US01 scenariusz 2 (profil innego użytkownika):** obecna wersja aplikacji nie zawiera jeszcze
  ekranu „Społeczność” ani publicznego profilu innej osoby (US04–US05). Testy UAT weryfikują więc
  anonimowość po stronie bieżącego UI (wyświetlanie aliasu i brak wycieku e-maila na `/cele` oraz
  `/profil`). Pełny scenariusz podglądu innego konta w przeglądarce dopiszemy po wdrożeniu US04.
- **Scenariusze zależne od upływu czasu (`backfill` i `DeadlineBanner`):** aby nie modyfikować
  zegara aplikacji ani nie czekać 24 godzin, testy w `us03-progress.spec.ts` oraz `animacje.spec.ts`
  przesuwają datę `createdAt` / `targetDate` pojedynczego celu bezpośrednio w odizolowanej bazie
  `e2e.db` przez pomocnik `e2e/helpers/db.ts`, a następnie weryfikują pełne zachowanie UI po
  przeładowaniu strony.
- **Tryb `reducedMotion`:** testy funkcjonalne (`us01`, `us02`, `us03`, `business-journey`) działają
  domyślnie w trybie `reducedMotion: 'reduce'`, co eliminuje opóźnienia animacji wyjścia. Sam ruch,
  cząsteczki i przejścia weryfikuje osobno `animacje.spec.ts` (`no-preference`) oraz tryb pokazu
  `npm run test:e2e:demo` (`no-preference`).
- **Część ręczna UAT:** automatyczny zestaw Playwright spełnia kryterium dla testów E2E
  (58/58 PASS). Do pełnego zamknięcia poziomu akceptacyjnego na prezentację pozostaje sesja ręczna
  z 3–5 osobami spoza zespołu według map podróży z `docs/user_journey/`.

---

## 6. Jak odtworzyć testy

Po zainstalowaniu zależności (`npm run install:all`) należy jednorazowo pobrać przeglądarkę Chromium
dla Playwrighta:

```bash
# Jednorazowa instalacja przeglądarki Chromium (Windows / macOS)
npx playwright install chromium

# Linux (dodatkowo doinstalowuje wymagane biblioteki systemowe)
npx playwright install --with-deps chromium

# Uruchomienie pełnego zestawu (mobile + desktop)
npm run test:e2e

# Uruchomienie wybranej rozdzielczości lub trybu interaktywnego
npm run test:e2e:mobile
npm run test:e2e:desktop
npm run test:e2e:ui

# Tryb pokazu: tylko scenariusz biznesowy, widoczna przeglądarka, pełne animacje, 0,5 s na krok
npm run test:e2e:demo
```

Surowy wynik ostatniego przebiegu zapisany w repozytorium znajduje się w
[snapshots/uat-results.txt](snapshots/uat-results.txt), a lokalny raport HTML generuje się w
`e2e/playwright-report/` (katalog ignorowany przez Git).
