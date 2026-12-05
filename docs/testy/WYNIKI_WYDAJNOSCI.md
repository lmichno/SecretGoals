# Wyniki testów wydajnościowych SecretGoals

Data pomiaru: **05.12.2026** · Zakres: **US01, US02, US03 + `GET /api/health`** · Plan testów: [PLAN_TESTOW.md](PLAN_TESTOW.md) · Surowy wynik JSON: [snapshots/perf-summary.json](snapshots/perf-summary.json)

Dokument podsumowuje wyniki testów niefunkcjonalnych (wydajnościowych) backendu SecretGoals.
Sprawdziliśmy zachowanie systemu w dwóch wymiarach obciążenia:

1. **Liczba zadań na jednostkę czasu (współbieżność / przepustowość / rampa do 200 VU)** –
   scenariusze 1–5 i 7.
2. **Rozmiar danych (skala historii wpisów i rozmiar notatki)** – scenariusz 6 (`data-volume`),
   porównujący konta z 50, 1 000 i 5 000 wpisów postępu.

---

## 1. Środowisko i konfiguracja pomiaru

| Parametr | Wartość |
| --- | --- |
| Narzędzie | **k6 v2.4.0** (`windows/amd64`, scenariusze w TypeScripcie `server/perf/scenarios/*.ts`) |
| Środowisko uruchomieniowe | **Node.js v24.21.0**, Express 5 (`dist/index.js`, `NODE_ENV=production`) |
| Baza danych | Osobna baza SQLite `server/prisma/perf.db` (Prisma 7 + `better-sqlite3`, migracje z `prisma migrate deploy`) |
| Wolumen danych w `perf.db` | **293** użytkowników, **910** celów, **24 050** wpisów postępu, **660** postów, **650** wsparć |
| Sprzęt | Intel Core Ultra 5 125U (14 wątków logicznych), 15,5 GB RAM, Windows 11 (`win32 10.0.26300`) |
| Sieć | Pomiar lokalny (`http://127.0.0.1:5050`), brak narzutu sieci zewnętrznej |
| Uruchomienie | `npm run perf` (pełny zestaw ~10 min) lub `npm run perf:smoke` (szybka weryfikacja ~1,5 min) |
| Surowy zrzut wyników | [snapshots/perf-summary.json](snapshots/perf-summary.json) |

> **Uwaga techniczna:** serwer w trybie `NODE_ENV=production` ustawia flagę `Secure` na ciasteczku
> `sg_token` (`server/src/utils/authCookie.ts`). Aby testować bez modyfikowania kodu produkcyjnego,
> skrypty k6 odczytują token z nagłówka `Set-Cookie` podczas `setup()` i przekazują go jawnie w
> nagłówku `Cookie`. Logowania w `setup()` są oznaczone tagiem `phase:setup`, a wszystkie scenariusze
> definiują próg dla podmetryki `http_req_duration{phase:measure}`, dzięki czemu logowania z fazy
> przygotowania są wykluczone z raportowanych percentyli czasu odpowiedzi.
>
> **Bramka kodu wyjścia (`server/perf/runPerf.ts`):** skrypt kończy się kodem wyjścia `1`, gdy
> którykolwiek scenariusz nie spełni swoich progów. Z tej bramki wyłączono wyłącznie scenariusz
> `auth-login` (`knownFailure: true`), ponieważ przekroczenie progu `p95` wynika z celowo wysokiego
> kosztu `bcrypt` (ADR-008) – szczegóły w sekcji 4.

---

## 2. Zestawienie zbiorcze wszystkich 7 scenariuszy

Łącznie wykonano **709 000 żądań HTTP** (metryka `http_reqs`), w tym **708 907 żądań pomiarowych**
(`phase:measure`) oraz **93 żądania logowania w fazie przygotowania** (`phase:setup`: 20 w
`goals-read`, 10 w `goals-write`, 10 w `progress-flow`, 3 w `data-volume` i 50 w `stress-ramp`).
Wszystkie żądania zakończyły się przy **0,00% błędów HTTP** oraz **100% zaliczonych asercji**
(`checks`). Percentyle `p50`, `p95` i `p99` w tabeli dotyczą wyłącznie fazy pomiaru (`phase:measure`).

| # | Scenariusz | Obciążenie | Żądania (`http_reqs`) | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Błędy | Kryterium | Wynik |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1 | `health` (`GET /api/health`)¹ | 50 VU, 60 s | 595 871 | 9 930,4 | 4,71 | **9,24** | 12,34 | 0% | p95 < 50 ms, błędy < 1% | **PASS** |
| 2 | `goals-read` (`GET /api/goals`) | 20 VU, 60 s | 22 493 | 363,9 | 50,80 | **63,13** | 73,77 | 0% | p95 < 200 ms, błędy < 1% | **PASS** |
| 3 | `goals-write` (`POST→GET→DELETE /api/goals`) | 10 VU, 60 s | 8 293 | 135,5 | 58,43 | **90,37** | 857,09 | 0% | p95 < 300 ms, błędy < 1% | **PASS** |
| 4 | `auth-login` (`POST /api/auth/login`)² | 10 VU, 60 s | 689 | 11,4 | 837,74 | **1 433,03** | 1 597,98 | 0% | p95 < 500 ms, błędy < 1% | **FAIL** (świadomy – próg p95) |
| 5 | `progress-flow` (`POST→GET×2→DELETE /progress`) | 10 VU, 60 s | 9 126 | 147,4 | 55,64 | **112,65** | 737,83 | 0% | zapis/usun. < 300 ms, odczyt < 200 ms | **PASS** |
| 6 | `data-volume` (profile S / M / L) | 10 VU × 30 s / profil | 7 135 | 75,2 | 101,64 | **300,49** | 576,75 | 0% | S < 200 ms, M < 300 ms, L < 500 ms | **PASS** |
| 7 | `stress-ramp` (`GET /api/goals`) | 10 → 200 VU, 180 s | 65 393 | 354,1 | 232,58 | **526,93** | 600,27 | 0% | próg p95 > 1 000 ms (obserwacja) | **nie przekroczono 1 s p95 do 200 VU** |

¹ **Uwaga dot. `health`:** wysoki wynik **9 930 RPS** dotyczy wyłącznie lekkiego endpointu
technicznego (punkt odniesienia / *baseline*, bez uwierzytelniania i logiki domenowej) i **nie
odzwierciedla przepustowości operacji biznesowych** (dla celów i postępów wynosi ona 75–364 RPS).

² **Uwaga dot. `auth-login`:** status **FAIL** oznacza **wyłącznie przekroczenie przyjętego progu
czasowego (`p95 = 1 433,03 ms > 500 ms`), a nie awarię czy błędy aplikacji** – wszystkie 689 żądań
zakończyło się poprawnym statusem `200 OK` (0% błędów, 100% zaliczonych asercji). Wynik był
przewidywany w [PLAN_TESTOW.md – sekcja 5](PLAN_TESTOW.md#5-testy-wydajnościowe) jako świadomy
kompromis bezpieczeństwa (bcrypt cost 10, ADR-008) i dlatego scenariusz ten jest wyłączony z bramki
kodu wyjścia w `runPerf.ts` – szczegóły w sekcji 4.

---

## 3. Szczegółowe wyniki podscenariuszy

### 3.1. Operacje zapisu celów (`goals-write`) i postępu US03 (`progress-flow`)

| Scenariusz | Endpoint | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) | Próg p95 | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `goals-write` | `POST /api/goals` (transakcja + post) | 68,69 | **98,42** | 539,18 | 1 211,12 | < 300 ms | **PASS** |
| `goals-write` | `GET /api/goals` (po utworzeniu) | 54,69 | **85,66** | 937,43 | 1 591,89 | < 300 ms | **PASS** |
| `progress-flow` | `POST /api/goals/:id/progress` (z notatką publiczną) | 81,16 | **123,27** | 811,21 | 1 259,42 | < 300 ms | **PASS** |
| `progress-flow` | `GET /api/goals/:id/progress` (stronicowanie kursorem, 30 el.) | 30,98 | **91,61** | 171,46 | 1 248,88 | < 200 ms | **PASS** |
| `progress-flow` | `DELETE /api/goals/:id/progress/:entryId` | 59,41 | **121,18** | 724,48 | 1 257,80 | < 300 ms | **PASS** |

Wszystkie operacje mieszczą się w kryterium `p95` z **2–3-krotnym zapasem**, bez ani jednego błędu
`SQLITE_BUSY` ani `500`. Widoczny skok na `p99` (539–937 ms) potwierdza oczekiwaną serializację
równoległych transakcji zapisu w SQLite (jeden zapis naraz).

### 3.2. Wpływ rozmiaru danych (`data-volume`: S vs M vs L)

Każdy profil to konto z **5 aktywnymi celami** i różną liczbą historycznych wpisów postępu oraz
wspierających. Zapis postępu wykonywany jest z maksymalnym dozwolonym rozmiarem notatki (**500
znaków**, `shareNote: true`). Przyjęte progi `p95` (`S < 200 ms`, `M < 300 ms`, `L < 500 ms`) to
**wewnętrzne kryterium akceptacyjne przyjęte przez zespół** na potrzeby projektu, a nie zewnętrzne
SLA.

| Profil | Rozmiar danych na konto | `GET /api/goals` p50 / **p95** | `GET /progress` p50 / **p95** | `POST /progress` (500 zn.) p50 / **p95** | Próg `GET /api/goals` (zespół) | Status |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **S (mały)** | 50 wpisów (10/cel), 5 kibiców/cel | 118,47 / **186,54 ms** | 101,40 / **161,02 ms** | 124,80 / **206,14 ms** | p95 < 200 ms | **PASS** |
| **M (średni)** | 1 000 wpisów (200/cel), 25 kibiców/cel (20×) | 96,10 / **144,81 ms** | 57,94 / **113,06 ms** | 71,48 / **119,94 ms** | p95 < 300 ms | **PASS** |
| **L (duży)** | 5 000 wpisów (1 000/cel), 100 kibiców/cel (100×) | 269,98 / **394,31 ms** | 180,57 / **347,00 ms** | 117,04 / **288,63 ms** | p95 < 500 ms | **PASS** |

**Obserwacje:**
- Wszystkie trzy profile spełniły założone przez zespół progi `p95` (`186,5 ms < 200 ms`,
  `144,8 ms < 300 ms`, `394,3 ms < 500 ms`). Wyraźny skok opóźnienia pojawia się w profilu **L**
  (5 000 wpisów na konto), gdzie `p95` dla `GET /api/goals` rośnie do **394,31 ms** (wobec
  144,8–186,5 ms w profilach S i M; wyższy wynik profilu S w stosunku do M wynika z rozgrzewania
  pętli zdarzeń i zmiennego obciążenia lokalnego laptopa).
- **Hipoteza dotycząca przyczyny spowolnienia w profilu L:** głównym czynnikiem spowolnienia jest
  prawdopodobnie funkcja `attachStats()` (`server/src/services/goalsService.ts`), która przy każdym
  żądaniu `GET /api/goals` pobiera z SQLite wszystkie 5 000 rekordów `ProgressEntry` i 500 rekordów
  `Support`, po czym synchronicznie liczy serie i sumy w pamięci (`computeGoalStats`). Jako hipotezę
  stawiamy też, że te synchroniczne obliczenia JS na jednowątkowym procesie Node.js opóźniają
  równoległe zapytania `GET /progress` w profilu L (wzrost `p95` do 347,00 ms mimo stałego limitu
  30 rekordów). Potwierdzenie wymagałoby osobnego profilowania CPU (`--cpu-prof`).

### 3.3. Rampa do załamania (`stress-ramp`: `GET /api/goals`, 10 → 200 VU w 3 min)

| Przedział aktywnych VU | avg (ms) | p50 (ms) | p90 (ms) | **p95 (ms)** | p99 (ms) | max (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 – 50 VU | 59,80 | 52,88 | 118,63 | **128,34** | 156,00 | 516,31 |
| 51 – 100 VU | 206,73 | 204,17 | 264,37 | **274,94** | 398,16 | 523,43 |
| 101 – 150 VU | 344,01 | 335,93 | 405,49 | **439,23** | 532,45 | 801,60 |
| 151 – 200 VU | 490,04 | 481,05 | 567,48 | **595,79** | 741,53 | 1 092,70 |

**Punkt załamania (`p95 > 1 000 ms`):**
- **Punktu załamania nie osiągnięto w testowanym zakresie (do 200 VU).** W najwyższym paśmie
  151–200 VU percentyl `p95` wyniósł **595,79 ms** (a dla całego przebiegu `phase:measure` –
  **526,93 ms**), przy **0 błędach HTTP** na **65 343 żądaniach pomiarowych** (`65 393` łącznie
  z 50 logowaniami w `setup()`).
- Pojedyncze najwolniejsze żądanie osiągnęło `1 092,70 ms` przy 199 aktywnych VU, jednak `p95` i
  `p99` pozostały wyraźnie poniżej 1 000 ms. Nie ekstrapolujemy dalszego punktu załamania poza
  zmierzony zakres 200 VU.

---

## 4. Zidentyfikowane wąskie gardła i wnioski

1. **Logowanie (`POST /api/auth/login`) – główne wąskie gardło CPU (świadomy kompromis, nie błąd):**
   - Przy 10 stałych VU (ciągłe logowanie bez pauz) przepustowość wynosi **11,4 logowań/s**, a
     `p95 = 1 433,03 ms` (powyżej progu 500 ms). **Status `FAIL` wynika wyłącznie z przekroczenia
     progu opóźnienia, a nie z błędów czy niestabilności serwera** (689/689 odpowiedzi `200 OK`,
     0% błędów).
   - Przyczyną jest użycie `bcryptjs` (implementacja w czystym JS obciążająca główną pętlę zdarzeń
     Node.js) z kosztem `BCRYPT_COST = 10`.
   - **Decyzja:** zgodnie z ADR-008 i [PLAN_TESTOW.md – sekcja 5](PLAN_TESTOW.md#5-testy-wydajnościowe)
     **nie obniżamy kosztu bcrypt**. Dla projektu studenckiego ~11 logowań/s (blisko 700 logowań na
     minutę) stanowi duży zapas, a w przyszłości najprostszą optymalizacją bez utraty bezpieczeństwa
     jest zamiana `bcryptjs` na natywny `bcrypt` lub `argon2` działający w wątkach `libuv`.
   - Ponieważ jest to świadomy, udokumentowany kompromis, orkiestrator `server/perf/runPerf.ts`
     wyłącza `auth-login` z bramki kodu wyjścia (`knownFailure: true`), podczas gdy niepowodzenie
     dowolnego innego scenariusza kończy skrypt kodem wyjścia `1`.
2. **Transakcje zapisu SQLite – „ogon” na `p99`:**
   - W scenariuszach zapisu (`goals-write`, `progress-flow`) `p95` wynosi 85–123 ms, lecz `p99`
     sięga 539–937 ms wskutek blokowania zapisu w pliku SQLite. W skali aplikacji jest to w pełni
     akceptowalne (0% błędów); przed wdrożeniem produkcyjnym warto rozważyć włączenie trybu WAL
     (`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`) lub migrację do PostgreSQL (ADR-004).
3. **Przeliczanie statystyk z pełnej historii (`attachStats`) dla bardzo długich serii:**
   - Do 1 000 wpisów na cel (prawie 3 lata codziennych wpisów na każdym z 5 celów jednocześnie)
     `GET /api/goals` nadal mieści się w `p95 = 394,31 ms` (< 500 ms). Przy dalszym wzroście
     (kilkanaście tysięcy wpisów na konto) naturalną optymalizacją byłoby zbuforowanie podsumowania
     statystyk lub agregacja po stronie bazy.

---

## 5. Jak odtworzyć pomiary

### Instalacja narzędzia k6

```bash
# Windows (WinGet)
winget install k6 --source winget

# macOS (Homebrew)
brew install k6

# Linux (Debian / Ubuntu – oficjalne repozytorium Grafana)
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
```

Dla innych dystrybucji Linuxa dostępne są binaria i pakiety RPM na stronie
https://grafana.com/docs/k6/latest/set-up/install-k6/.

### Uruchomienie testów

Wszystkie skrypty (w TypeScripcie) znajdują się w `server/perf/`:

```bash
# Szybki test weryfikacyjny (wszystkie 7 scenariuszy, ok. 1,5 min)
npm run perf:smoke

# Pełny zestaw pomiarowy (wszystkie 7 scenariuszy, ok. 10 min)
npm run perf

# Wybrane scenariusze (z katalogu server/)
npx tsx perf/runPerf.ts --only health,data-volume
```

Surowe raporty JSON z ostatniego uruchomienia trafiają do `server/perf/results/` (katalog ignorowany
przez Git), a zarchiwizowany snapshot podsumowania z pełnego przebiegu znajduje się w
[snapshots/perf-summary.json](snapshots/perf-summary.json).
