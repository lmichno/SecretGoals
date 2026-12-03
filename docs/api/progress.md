# API postępu (US03)

Kontrakt endpointów postępu dla frontendu. Reguły (seria, uzupełnianie dni, kamienie milowe,
Społeczność) opisuje ADR-019 w [`docs/ADR.md`](../ADR.md), a format błędów ADR-006. Obiekt celu ze
statystykami opisuje [`goals.md`](goals.md). Przykładowe żądania:
[`server/requests/progress.http`](../../server/requests/progress.http).

Wszystkie endpointy wymagają zalogowania (`401 { "error": "Musisz się zalogować" }`). Cudzy albo
nieistniejący cel, wpis lub post daje `404`, bez zdradzania, że istnieje.

| Metoda i ścieżka                            | Co robi                                                     | Odpowiedzi                        |
| :------------------------------------------ | :---------------------------------------------------------- | :-------------------------------- |
| `POST /api/goals/:id/progress`              | Zapisuje postęp mojego aktywnego celu                       | `201`, `400`, `401`, `404`, `409` |
| `DELETE /api/goals/:id/progress/:entryId`   | Usuwa wpis („Cofnij”, „−”, usunięcie z historii)            | `200`, `401`, `404`, `409`        |
| `GET /api/goals/:id/progress?cursor=`       | Historia celu od najnowszych wpisów, po 30 na stronę        | `200`, `401`, `404`               |
| `PATCH /api/posts/:id`                      | Tekst „Pochwal się społeczności” na poście kamienia milowego | `200`, `400`, `401`, `404`        |

Zmianę terminu, ręczne zakończenie i archiwizację celu (pytanie po terminie) opisuje
`PATCH /api/goals/:id` w [`goals.md`](goals.md).

## Obiekt wpisu

```json
{
  "id": "0b7e…",
  "day": "2026-12-03",
  "kind": "done",
  "value": 1,
  "note": "Ciężko o 14:00, ale kawa bez papierosa zaliczona.",
  "isShared": false,
  "createdAt": "2026-12-03T19:12:00.000Z"
}
```

- `day` to dzień, którego dotyczy wpis (czas polski), a nie moment kliknięcia.
- `kind`: `done` („Zaliczone na dziś”) i `slip` („Potknięcie”) w serii dziennej, `deposit` (wpłata,
  `value` = kwota w zł) w celu kwotowym, `session` (trening) w liczniku tygodniowym.
- `isShared` = notatka widoczna w Społeczności.

## `POST /api/goals/:id/progress`

Treść żądania (JSON). Przy zwykłym kliknięciu wystarczy `{}` (seria, licznik) albo `{ "amount": 100 }`.

| Pole        | Typ                 | Domyślnie                      | Reguła i komunikat błędu                                                                                                                                                                         |
| :---------- | :------------------ | :----------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`      | string              | `done` / `deposit` / `session` | musi pasować do typu celu: „Wybierz rodzaj wpisu”                                                                                                                                                |
| `amount`    | number              | brak                           | tylko cel kwotowy: > 0 i ≤ 10 000 000 zł, zaokrąglana do groszy: „Podaj kwotę większą od 0 zł”, „Kwota może wynosić najwyżej 10 000 000 zł”                                                     |
| `day`       | string `YYYY-MM-DD` | dziś (czas polski)             | dziś albo do 2 dni wstecz, nie sprzed utworzenia celu: „Podaj poprawną datę”, „Nie można zapisać postępu na przyszły dzień”, „Ten dzień jest już za daleko, żeby go uzupełnić”, „Cel nie istniał jeszcze tego dnia” |
| `note`      | string              | `null`                         | po obcięciu spacji do 500 znaków, pusta = `null`: „Notatka może mieć najwyżej 500 znaków”, „Notatka musi być tekstem”                                                                           |
| `shareNote` | boolean             | `false`                        | „Pokaż notatkę kibicom”; działa tylko w celu publicznym i z notatką: „Wybierz, czy pokazać notatkę kibicom”                                                                                     |

### Odpowiedź `201`

```json
{
  "entry": { "…": "obiekt wpisu" },
  "goal": { "…": "obiekt celu ze statystykami (goals.md)" },
  "events": [{ "kind": "milestone", "key": "streak_7", "postId": "c1f…" }]
}
```

Klient podmienia cel na liście na `goal` (bez dodatkowego zapytania) i pokazuje toast
„Zapisano · Cofnij”. Cofnij wywołuje `DELETE` z `entry.id`.

`events` mówi, co uczcić:

| `kind`      | `key`                                                           | Co pokazuje UI                                                                                     |
| :---------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| `milestone` | `streak_7`, `streak_21`, …, `amount_25`, `amount_50`, `amount_75`, `weeks_4`, `weeks_12` | gratulacje; przy celu publicznym mocne pole „Pochwal się społeczności” (tekst do `postId`)          |
| `completed` | `completed`                                                     | konfetti, gratulacje, propozycja nowego celu („taki sam” / „ambitniejszy”), „Pochwal się społeczności” |

`postId` jest `null` w celu prywatnym (świętujemy tylko u użytkownika, nic nie trafia do feedu).

### Błędy

- `400` z `fields` (tabela wyżej), wszystkie naraz.
- `409 { "error": "Ten dzień jest już zapisany" }`: seria dzienna ma już wpis tego dnia (przycisk
  „Zaliczone na dziś” powinien być wtedy nieaktywny: `stats.doneToday`).
- `409 { "error": "Ten cel jest już zakończony" }`: cel ukończony albo zarchiwizowany.

### Co trafia do Społeczności (cel publiczny)

- Zwykły zapis nie tworzy posta. Karta celu w feedzie pokaże aktualne statystyki (US04).
- Kamień milowy tworzy post `milestone` automatycznie (treść generowana z progu, bez tekstu
  użytkownika). Notatka z `shareNote` trafia do tego samego posta.
- Notatka z `shareNote` bez progu tworzy meldunek (post `progress`).

## Uzupełnianie dni

`stats.daysToFill` w obiekcie celu (seria dzienna) zawiera dni z ostatnich dwóch, które nie mają
wpisu. UI pyta „Wczoraj nie zaznaczyłeś. Było zaliczone?”, a odpowiedź to `POST` z
`{ "day": "2026-12-02" }` (albo `{ "day": "…", "kind": "slip" }`). Seria jest pokazywana jako
trwająca, dopóki dzień da się uzupełnić; gdy wypadnie z okna, seria liczy się od nowa.

## `DELETE /api/goals/:id/progress/:entryId`

Usuwa wpis razem ze wszystkim, co z niego wynikło (meldunek, post kamienia milowego). Gdy cel
kwotowy ukończył się sam, a suma spadnie poniżej celu, wraca do aktywnych. Cel zakończony ręcznie
zostaje zakończony.

`200 { "goal": { … } }` z celem po zmianie. `404 { "error": "Nie znaleziono wpisu" }`, gdy wpis nie
należy do tego celu. `409 { "error": "Ten cel jest zarchiwizowany" }`.

W liczniku tygodniowym przycisk „−” usuwa ostatni trening z bieżącego tygodnia (najnowszy wpis z
historii z `day` od poniedziałku).

## `GET /api/goals/:id/progress`

```json
{ "items": [{ "…": "obiekt wpisu" }], "nextCursor": "0b7e…" }
```

Wpisy od najnowszego dnia, po 30. Następna strona: `?cursor=<nextCursor>`. `nextCursor: null` =
koniec historii. Tu widać notatki (US03 sc. 2).

## `PATCH /api/posts/:id`

Treść: `{ "content": "Tydzień bez papierosa!" }`. Tylko mój post typu `milestone` (także
`completed`). Tekst po obcięciu spacji do 500 znaków, pusty = `null` (usuwa tekst). Można go
zmieniać.

`200 { "id": "…", "milestone": "streak_7", "content": "Tydzień bez papierosa!" }`. Błędy: `400`
z `fields.content` („Wpis może mieć najwyżej 500 znaków”, „Wpis musi być tekstem”), `404
{ "error": "Nie znaleziono wpisu" }`.
