# API Społeczności (US04)

Kontrakt endpointów feedu, wsparcia i komentarzy dla frontendu. Reguły opisuje ADR-023 w
[`docs/ADR.md`](../ADR.md), format błędów ADR-006. Przykładowe żądania:
[`server/requests/community.http`](../../server/requests/community.http).

Wszystkie endpointy wymagają zalogowania (`401 { "error": "Musisz się zalogować" }`). Wpis, który
nie istnieje albo nie jest widoczny (cel prywatny lub zarchiwizowany), daje
`404 { "error": "Nie znaleziono wpisu" }`.

| Metoda i ścieżka                              | Co robi                                         | Odpowiedzi                 |
| :-------------------------------------------- | :---------------------------------------------- | :------------------------- |
| `GET /api/feed?filter=&limit=&cursor=`        | Feed od najnowszych                             | `200`, `400`, `401`        |
| `GET /api/posts/:id`                          | Jeden wpis (np. nagłówek panelu komentarzy)     | `200`, `401`, `404`        |
| `POST /api/posts/:id/support`                 | „Wspieram”                                      | `200`, `401`, `403`, `404` |
| `DELETE /api/posts/:id/support`               | Cofnięcie „Wspieram”                            | `200`, `401`, `404`        |
| `GET /api/posts/:id/comments?limit=&cursor=`  | Komentarze od najstarszych                      | `200`, `400`, `401`, `404` |
| `POST /api/posts/:id/comments`                | Dodanie komentarza                              | `201`, `400`, `401`, `404` |
| `DELETE /api/posts/:id/comments/:commentId`   | Usunięcie komentarza                            | `204`, `401`, `403`, `404` |

## Stronicowanie

Listy zwracają `{ "items": [...], "nextCursor": "…" | null }`. Kolejną stronę pobierasz z
`cursor=<nextCursor>`; `null` znaczy koniec. `limit`: feed 1–50 (domyślnie 20), komentarze 1–50
(domyślnie 50). Zły `limit` albo kursor spoza listy daje `400`. Po zmianie filtra zacznij bez
kursora.

## `GET /api/feed`

`filter` (domyślnie `all`):

| Wartość      | Zakładka          | Co zawiera                                                              |
| :----------- | :---------------- | :---------------------------------------------------------------------- |
| `all`        | „Dla Ciebie”      | wszystkie widoczne wpisy, także moje                                    |
| `similar`    | „Podobne cele”    | cudze wpisy z kategorii, w których mam aktywny cel (bez celów: pusto)   |
| `milestones` | „Kamienie milowe” | tylko `type: "milestone"`                                               |
| `guides`     | „Poradniki”       | tylko poradniki zespołu                                                 |

Nieznany filtr daje `400 { "error": "Nieznany filtr feedu" }`.

## Obiekt wpisu

```json
{
  "id": "5c1d…",
  "type": "milestone",
  "milestone": "streak_7",
  "content": "Tydzień bez papierosa. Nie wierzyłem, że dam radę.",
  "createdAt": "2026-12-05T00:00:00.000Z",
  "author": { "alias": "CichyLis42", "isOfficial": false },
  "isMine": false,
  "goal": {
    "id": "9a0f…",
    "title": "Zero nikotyny",
    "category": "nalog",
    "type": "daily_streak",
    "targetValue": null,
    "status": "active",
    "stats": {
      "currentStreak": 18,
      "longestStreak": 18,
      "total": null,
      "percent": null,
      "thisWeekCount": null
    }
  },
  "entry": { "day": "2026-12-05", "kind": "done", "value": 1 },
  "category": null,
  "media": null,
  "supportCount": 3,
  "commentCount": 4,
  "supportedByMe": true
}
```

- `type`: `goal` (nowy publiczny cel), `progress` (meldunek z notatki, treść w `content`),
  `milestone` (próg z ADR-019 w `milestone`, opcjonalny tekst „Pochwal się” w `content`), `guide`
  (poradnik zespołu: `goal` i `entry` są `null`, treść w `content`).
- `goal.stats` to aktualny stan celu (ten sam co na ekranie celu), a nie stan z chwili wpisu.
  Znaczenie pól opisuje [`goals.md`](goals.md).
- `entry` to wpis postępu, który utworzył post (dla `progress` i `milestone`), inaczej `null`.
- `author.isOfficial`: `true` dla konta Secret Goals (ADR-025).
- `category`: kategoria poradnika, `null` dla poradnika ogólnego i pozostałych typów (tam jest
  `goal.category`).
- `media`: zdjęcie albo rolka poradnika, inaczej `null`:
  `{ "kind": "video", "url": "/media/guides/….mp4", "posterUrl": "/media/guides/….webp", "alt": "…", "credit": "wideo AI" }`.
  Dla `kind: "image"` pole `posterUrl` jest `null`. `credit` też może być `null`.
- `isMine: true` przy własnym wpisie: serce „Wspieram” nie jest wtedy dostępne.

## „Wspieram”

`POST /api/posts/:id/support` i `DELETE /api/posts/:id/support` bez body. Oba zwracają
`200 { "supportCount": 3, "supportedByMe": true }` i można je bezpiecznie ponawiać (drugi `POST` nie
doda drugiego wsparcia, `DELETE` bez wsparcia też się uda). Własny wpis:
`403 { "error": "Nie możesz wspierać własnego wpisu" }`.

## Komentarze

```json
{
  "id": "c41b…",
  "content": "Trzymam kciuki za dzień 19.",
  "createdAt": "2026-12-18T17:52:00.000Z",
  "author": { "alias": "Night_Falcon55" },
  "isMine": false,
  "canDelete": true
}
```

- `POST` z body `{ "content": "…" }` zwraca `201` z komentarzem. Treść jest przycinana.
- Pusta treść (także same spacje):
  `400 { "error": "Popraw zaznaczone pola", "fields": { "content": "Wpisz treść komentarza" } }`.
  Ponad 500 znaków: `fields.content = "Komentarz może mieć najwyżej 500 znaków"`.
- `canDelete` jest `true` dla autora komentarza i autora wpisu. `DELETE` przez inną osobę daje
  `403`, nieistniejący komentarz albo komentarz spod innego wpisu `404`, sukces `204`.
