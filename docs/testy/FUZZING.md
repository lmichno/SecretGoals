# Fuzzing backendu SecretGoals

Data przebiegu: **31.12.2026** · Zakres: **całe API, walidacja, protokół HTTP** · Plan testów:
[PLAN_TESTOW.md](PLAN_TESTOW.md) · Decyzja: ADR-028 · Surowe wyniki:
[przed poprawkami](snapshots/fuzzing-przed.json), [po poprawkach](snapshots/fuzzing-po.json)

Fuzzing polega na wysyłaniu do programu dużej liczby losowych i niepoprawnych danych, żeby wywołać
awarię, której nie przewidzieliśmy w zwykłych testach. Nie znamy poprawnej odpowiedzi na losowe
dane, dlatego zamiast konkretnego wyniku sprawdzamy własności, które muszą zachodzić zawsze.

## 1. Wynik w skrócie

| | Przed poprawkami | Po poprawkach |
| --- | ---: | ---: |
| Żądania HTTP do 30 endpointów | 8 325 | 8 325 |
| Odpowiedzi 500 | **335 (4,0%)** | **0** |
| Własności walidacji i logiki, które nie przeszły | 3 z 7 | 0 z 7 |
| Awarie procesu serwera | 0 | 0 |

Oba przebiegi używają tego samego ziarna (`20261231`), więc porównujemy te same rodzaje danych.
Po poprawkach dodatkowy przebieg z losowym ziarnem (4 164 żądania) też nie znalazł błędów.

## 2. Co i jak testujemy

| Plik w `server/fuzz/` | Co dostaje losowe dane | Liczba przypadków |
| --- | --- | ---: |
| `api.fuzz.ts` | każdy endpoint: parametry ścieżki, query, body, nagłówki, ciasteczko sesji i dane od Google | 300 na endpoint (75 tam, gdzie liczymy bcrypt) |
| `logic.fuzz.ts` | funkcje walidacji, token Google, statystyki celu | 6 000 na funkcję, statystyki 300 |
| `http.fuzz.ts` | surowe bajty HTTP z podmienionymi fragmentami | 300 |

**Dane.** Większość żądań powstaje przez zepsucie poprawnego: losujemy jedno lub dwa pola i
wstawiamy w nie trudną wartość (znak NUL, samotny surogat Unicode, próba SQL injection, 20 000
znaków, `1e308`, `2026-02-30`, zły typ). Czysto losowe dane odpadłyby na pierwszej walidacji i nie
dotarłyby do bazy. Test pilnuje, żeby w endpointach z przygotowanymi danymi część żądań się udała.

**Lista endpointów** jest czytana z routerów Expressa, więc nowy endpoint trafia do fuzzingu sam.

**Własności sprawdzane dla każdej odpowiedzi API:**

1. serwer odpowiada w 10 s, a kod nie jest z grupy 5xx,
2. błąd 4xx to JSON z polem `error` (ADR-006),
3. odpowiedź nie zawiera hasha hasła, śladu stosu, szczegółów bazy ani e-maila innej osoby,
4. bez poprawnej sesji nie da się dostać do chronionego endpointu,
5. na końcu `GET /api/health` nadal zwraca 200.

## 3. Znalezione błędy

| # | Dane wejściowe | Przed | Po | Przyczyna i poprawka |
| --- | --- | --- | --- | --- |
| 1 | Znak NUL w tekście albo w adresie, np. `GET /api/goals/%00` | 500 (60 razy) | 400 | PostgreSQL nie zapisuje NUL w tekście. Odrzuca go middleware `rejectNullBytes`, wspólny dla całego `/api` |
| 2 | Zły zapis procentowy w adresie, np. `GET /api/goals/%zz` | 500 (119 razy) | 400 | `errorHandler` nie rozpoznawał błędów, którymi Express odrzuca żądanie |
| 3 | Nagłówek `Content-Encoding: gzip` lub `br`, a body nie jest skompresowane | 500 (90 razy) | 400 | jak wyżej |
| 4 | Nieznany `charset` w `Content-Type` | 500 (34 razy) | 415 | jak wyżej |
| 5 | Nieznany `Content-Encoding` | 500 (32 razy) | 415 | jak wyżej |
| 6 | Cel kwotowy albo wpłata poniżej grosza, np. `0.001` | zapis kwoty 0 zł | 400 | Sprawdzaliśmy, czy kwota jest większa od zera, przed zaokrągleniem do groszy, a nie po nim |
| 7 | Token Google z payloadem `null` | `TypeError` | kontrolowany błąd | Zakładaliśmy, że payload jest obiektem. Użytkownik i tak wracał na ekran logowania, więc skutek był tylko w logach |

Błędy 1–5 nie wyłączały serwera i nie ujawniały szczegółów technicznych, ale każde takie żądanie
zapisywało w logach błąd aplikacji. Ktoś z zewnątrz mógł więc wywoływać fałszywe alerty. Błąd 6
psuł dane: cel z kwotą 0 zł nie mógł sam się ukończyć, bez względu na wpłaty.

Każdy błąd ma osobny test regresji: `server/test/invalidRequests.test.ts` oraz testy jednostkowe
`errorHandler`, `goalValidation`, `progressValidation` i `googleIdToken`.

## 4. Uruchamianie

```bash
npm run fuzz                          # to samo co w CI, ok. minuty
FUZZ_SEED=random npm run fuzz         # nowe losowe dane
FUZZ_SEED=123 FUZZ_RUNS=2000 npm run fuzz   # konkretne ziarno, więcej przypadków
```

W PowerShellu zmienne ustawia się przed poleceniem: `$env:FUZZ_SEED = "random"; npm run fuzz`.

Potrzebny jest lokalny PostgreSQL. Fuzzer sam tworzy bazę `secretgoals_fuzz` (inny adres:
`FUZZ_DATABASE_URL`) i **czyści ją przy każdym przebiegu**, więc nie wolno wskazywać bazy z danymi.
Aplikacja działa w procesie testu, dlatego fuzzera nie da się skierować na `io.pamelo.pl`.

Wynik API trafia do `server/fuzz/results/api.json`. Przy błędzie test wypisuje najkrótsze żądanie,
które go wywołało, a ziarno jest w nazwie testu i pozwala powtórzyć przebieg.

W CI fuzzing działa przy każdym pull requeście i na `main`, przed deployem. Ziarno jest tam stałe,
żeby pull request nie czerwieniał przez dane, które nie mają związku z jego zmianą.

## 5. Ograniczenia

- Fuzzer nie mierzy pokrycia kodu i nie kieruje się nim przy doborze danych.
- Nie obejmuje frontendu, Caddy ani równoczesnych żądań (te sprawdzają testy API i k6).
- Terminy celów losujemy względem dzisiejszego dnia, więc przebieg z tym samym ziarnem innego dnia
  ma inne daty.
