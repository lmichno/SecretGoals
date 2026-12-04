# Wyniki testów wydajnościowych SecretGoals

Data pomiaru: **04.12.2026** · Zakres: **US01, US02, US03 + `GET /api/health`** · Plan testów: [PLAN_TESTOW.md](PLAN_TESTOW.md)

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
| Narzędzie | **k6 v2.4.0** (`windows/amd64`) |
| Środowisko uruchomieniowe | **Node.js v24.21.0**, Express 5 (`dist/index.js`, `NODE_ENV=production`) |
| Baza danych | Osobna baza SQLite `server/prisma/perf.db` (Prisma 7 + `better-sqlite3`, migracje z `prisma migrate deploy`) |
| Wolumen danych w `perf.db` | **293** użytkowników, **910** celów, **24 050** wpisów postępu, **660** postów, **650** wsparć |
| Sprzęt | Intel Core Ultra 5 125U (14 wątków logicznych), 15,5 GB RAM, Windows 11 (`win32 10.0.26300`) |
| Sieć | Pomiar lokalny (`http://127.0.0.1:5050`), brak narzutu sieci zewnętrznej |
| Uruchomienie | `npm run perf` (pełny zestaw ~10 min) lub `npm run perf:smoke` (szybka weryfikacja ~1,5 min) |

> **Uwaga techniczna:** serwer w trybie `NODE_ENV=production` ustawia flagę `Secure` na ciasteczku
> `sg_token` (`server/src/utils/authCookie.ts`). Aby testować bez modyfikowania kodu produkcyjnego,
> skrypty k6 odczytują token z nagłówka `Set-Cookie` podczas `setup()` i przekazują go jawnie w
> nagłówku `Cookie`. Logowania w `setup()` są oznaczone tagiem `phase:setup` i nie obciążają
> mierzonych percentyli `phase:measure`.

---

## 2. Zestawienie zbiorcze wszystkich 7 scenariuszy

Łącznie wykonano **812 521 żądań HTTP** przy **0,00% błędów HTTP** oraz **100% zaliczonych asercji**
(`checks`).

| # | Scenariusz | Obciążenie | Żądania | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Błędy | Kryterium | Wynik |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1 | `health` (`GET /api/health`)¹ | 50 VU, 60 s | 655 388 | 10 922,0 | 4,22 | **10,13** | 12,81 | 0% | p95 < 50 ms, błędy < 1% | **PASS** |
| 2 | `goals-read` (`GET /api/goals`) | 20 VU, 60 s | 29 749 | 482,6 | 37,97 | **48,86** | 63,77 | 0% | p95 < 200 ms, błędy < 1% | **PASS** |
| 3 | `goals-write` (`POST→GET→DELETE /api/goals`) | 10 VU, 60 s | 10 939 | 177,4 | 44,47 | **59,63** | 730,74 | 0% | p95 < 300 ms, błędy < 1% | **PASS** |
| 4 | `auth-login` (`POST /api/auth/login`)² | 10 VU, 60 s | 996 | 16,5 | 606,88 | **912,41** | 1 026,25 | 0% | p95 < 500 ms, błędy < 1% | **FAIL** (próg p95) |
| 5 | `progress-flow` (`POST→GET×2→DELETE /progress`) | 10 VU, 60 s | 12 846 | 211,3 | 35,81 | **63,34** | 465,74 | 0% | zapis/usun. < 300 ms, odczyt < 200 ms | **PASS** |
| 6 | `data-volume` (profile S / M / L) | 10 VU × 30 s / profil | 12 487 | 132,3 | 54,93 | **179,65** | 590,78 | 0% | S < 200 ms, M < 300 ms, L < 500 ms | **PASS** |
| 7 | `stress-ramp` (`GET /api/goals`) | 10 → 200 VU, 180 s | 90 116 | 490,6 | 171,12 | **384,66** | 428,77 | 0% | próg p95 > 1 000 ms (obserwacja) | **PASS** |

¹ **Uwaga dot. `health`:** wysoki wynik **10 922 RPS** dotyczy wyłącznie lekkiego endpointu
technicznego (punkt odniesienia / *baseline*, bez uwierzytelniania i logiki domenowej) i **nie
odzwierciedla przepustowości operacji biznesowych** (dla celów i postępów wynosi ona 132–491 RPS).

² **Uwaga dot. `auth-login`:** status **FAIL** oznacza **wyłącznie przekroczenie przyjętego progu
czasowego (`p95 = 912,41 ms > 500 ms`), a nie awarię czy błędy aplikacji** – wszystkie 996 żądań
zakończyło się poprawnym statusem `200 OK` (0% błędów, 100% zaliczonych asercji). Wynik był
przewidywany w [PLAN_TESTOW.md](PLAN_TESTOW.md#L112-L114) jako świadomy kompromis bezpieczeństwa
(bcrypt cost 10, ADR-008) – szczegóły w sekcji 4.

---

## 3. Szczegółowe wyniki podscenariuszy

### 3.1. Operacje zapisu celów (`goals-write`) i postępu US03 (`progress-flow`)

| Scenariusz | Endpoint | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) | Próg p95 | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `goals-write` | `POST /api/goals` (transakcja + post) | 52,96 | **63,03** | 1 246,90 | 1 545,69 | < 300 ms | **PASS** |
| `goals-write` | `GET /api/goals` (po utworzeniu) | 38,49 | **55,00** | 376,31 | 1 541,41 | < 300 ms | **PASS** |
| `progress-flow` | `POST /api/goals/:id/progress` (z notatką publiczną) | 46,26 | **67,09** | 1 104,51 | 1 635,29 | < 300 ms | **PASS** |
| `progress-flow` | `GET /api/goals/:id/progress` (stronicowanie kursorem) | 29,07 | **57,26** | 68,54 | 1 502,20 | < 200 ms | **PASS** |
| `progress-flow` | `DELETE /api/goals/:id/progress/:entryId` | 37,97 | **64,45** | 667,23 | 1 634,43 | < 300 ms | **PASS** |

Wszystkie operacje mieszczą się w kryterium `p95` z **3–4-krotnym zapasem**, bez ani jednego błędu
`SQLITE_BUSY` ani `500`. Widoczny skok na `p99` (667–1 247 ms) potwierdza oczekiwaną serializację
równoległych transakcji zapisu w SQLite (jeden zapis naraz).

### 3.2. Wpływ rozmiaru danych (`data-volume`: S vs M vs L)

Każdy profil to konto z **5 aktywnymi celami** i różną liczbą historycznych wpisów postępu oraz
wspierających. Zapis postępu wykonywany jest z maksymalnym dozwolonym rozmiarem notatki (**500
znaków**, `shareNote: true`).

| Profil | Rozmiar danych na konto | `GET /api/goals` p50 / **p95** | `GET /progress` p50 / **p95** | `POST /progress` (500 zn.) p50 / **p95** | Próg `GET /api/goals` | Status |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **S (mały)** | 50 wpisów (10/cel), 5 kibiców/cel | 38,17 / **61,83 ms** | 30,82 / **50,69 ms** | 40,90 / **67,91 ms** | p95 < 200 ms | **PASS** |
| **M (średni)** | 1 000 wpisów (200/cel), 25 kibiców/cel (20×) | 67,18 / **76,04 ms** | 38,56 / **64,83 ms** | 50,37 / **76,63 ms** | p95 < 300 ms | **PASS** |
| **L (duży)** | 5 000 wpisów (1 000/cel), 100 kibiców/cel (100×) | 179,49 / **250,42 ms** | 135,33 / **227,67 ms** | 76,62 / **137,70 ms** | p95 < 500 ms | **PASS** |

**Obserwacje:**
- Zwiększenie rozmiaru historii **100-krotnie** (z 50 do 5 000 wpisów na konto) podnosi `p95`
  odczytu `GET /api/goals` ok. **4-krotnie** (z 61,8 ms do 250,4 ms) – nadal o połowę poniżej progu
  500 ms.
- Głównym kosztem w profilu **L** jest funkcja `attachStats()` (`server/src/services/goalsService.ts`),
  która dla każdego żądania `GET /api/goals` pobiera z SQLite wszystkie 5 000 rekordów
  `ProgressEntry` i 500 rekordów `Support`, po czym liczy serie i sumy w pamięci (`computeGoalStats`).
- Wpływa to także pośrednio na `GET /progress` w profilu L (wzrost z 50,7 ms do 227,7 ms), ponieważ
  ciężkie synchroniczne obliczenia JS w `attachStats()` na tym samym jednowątkowym procesie Node.js
  opóźniają obsługę równoległych lekkich zapytań.

### 3.3. Rampa do załamania (`stress-ramp`: `GET /api/goals`, 10 → 200 VU w 3 min)

| Przedział aktywnych VU | avg (ms) | p50 (ms) | p90 (ms) | **p95 (ms)** | p99 (ms) | max (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 – 50 VU | 43,50 | 37,48 | 86,78 | **94,01** | 109,45 | 617,24 |
| 51 – 100 VU | 150,75 | 149,02 | 184,85 | **192,90** | 284,32 | 581,01 |
| 101 – 150 VU | 253,39 | 249,44 | 306,16 | **322,77** | 371,82 | 546,35 |
| 151 – 200 VU | 357,64 | 350,84 | 404,97 | **418,96** | 563,91 | 881,90 |

**Punkt załamania (`p95 > 1 000 ms`):**
- W całym testowanym zakresie **do 200 VU próg 1 s nie został przekroczony** (`p95 = 418,96 ms`
  w paśmie 151–200 VU, maksymalny pojedynczy czas `881,90 ms`, **0 błędów** na 90 066 żądań).
- Serwer stabilnie wysyca przepustowość jednego procesu Node.js na poziomie **~485–490 RPS**, przez
  co opóźnienie rośnie bardzo przewidywalnie i liniowo: ok. **+2,05 ms na każde dodatkowe VU**
  (zgodnie z prawem Little'a: $W \approx \text{VU} / 490\text{ s}$).
- Ekstrapolacja wskazuje, że przekroczenie `p95 > 1 000 ms` nastąpiłoby dopiero przy ok.
  **450–490 równoczesnych VU** stale odpytujących `GET /api/goals` bez przerw (`think time = 0`).

---

## 4. Zidentyfikowane wąskie gardła i wnioski

1. **Logowanie (`POST /api/auth/login`) – główne wąskie gardło CPU (świadomy kompromis, nie błąd):**
   - Przy 10 stałych VU (ciągłe logowanie bez pauz) przepustowość wynosi **16,5 logowań/s**, a
     `p95 = 912,41 ms` (powyżej progu 500 ms). **Status `FAIL` wynika wyłącznie z przekroczenia
     progu opóźnienia, a nie z błędów czy niestabilności serwera** (996/996 odpowiedzi `200 OK`,
     0% błędów).
   - Przyczyną jest użycie `bcryptjs` (implementacja w czystym JS obciążająca główną pętlę zdarzeń
     Node.js) z kosztem `BCRYPT_COST = 10` (~60 ms CPU na weryfikację hasła).
   - **Decyzja:** zgodnie z ADR-008 i [PLAN_TESTOW.md](PLAN_TESTOW.md#L112-L114) **nie obniżamy
     kosztu bcrypt**. Dla projektu studenckiego 16,5 logowań/s (blisko 1 000 logowań na minutę)
     stanowi ogromny zapas, a w przyszłości najprostszą optymalizacją bez utraty bezpieczeństwa jest
     zamiana `bcryptjs` na natywny `bcrypt` lub `argon2` działający w wątkach `libuv`.
2. **Transakcje zapisu SQLite – „ogon” na `p99`:**
   - W scenariuszach zapisu (`goals-write`, `progress-flow`) `p95` wynosi 59–67 ms, lecz `p99`
     sięga 667–1 247 ms wskutek blokowania zapisu w pliku SQLite. W skali aplikacji jest to w pełni
     akceptowalne (0% błędów); przed wdrożeniem produkcyjnym warto rozważyć włączenie trybu WAL
     (`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`) lub migrację do PostgreSQL (ADR-004).
3. **Przeliczanie statystyk z pełnej historii (`attachStats`) dla bardzo długich serii:**
   - Do 1 000 wpisów na cel (prawie 3 lata codziennych wpisów na każdym z 5 celów jednocześnie)
     `GET /api/goals` nadal mieści się w `p95 = 250 ms`. Przy dalszym wzroście (kilkanaście tysięcy
     wpisów na konto) naturalną optymalizacją byłoby zbuforowanie podsumowania statystyk lub
     agregacja po stronie bazy.

---

## 5. Jak odtworzyć pomiary

Wszystkie skrypty znajdują się w `server/perf/`:

```bash
# Szybki test weryfikacyjny (wszystkie 7 scenariuszy, ok. 1,5 min)
npm run perf:smoke

# Pełny zestaw pomiarowy (wszystkie 7 scenariuszy, ok. 10 min)
npm run perf

# Wybrane scenariusze (z katalogu server/)
npx tsx perf/runPerf.ts --only health,data-volume
```

Surowe raporty JSON z ostatniego uruchomienia trafiają do `server/perf/results/` (katalog ignorowany
przez Git).
