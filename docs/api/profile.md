# API profilu

Kontrakt endpointów ekranu Profil. Reguły opisuje ADR-025 w [`docs/ADR.md`](../ADR.md), format
błędów ADR-006. Wszystkie endpointy wymagają zalogowania
(`401 { "error": "Musisz się zalogować" }`) i dotyczą tylko zalogowanego użytkownika.

| Metoda i ścieżka              | Co robi                                  | Odpowiedzi                 |
| :---------------------------- | :--------------------------------------- | :------------------------- |
| `GET /api/profile`            | Ustawienia, statystyki, mapa aktywności  | `200`, `401`               |
| `PATCH /api/profile/alias`    | Zapisuje wylosowany alias                | `200`, `400`, `401`, `409` |
| `PATCH /api/profile/settings` | Zmienia jedno albo oba ustawienia        | `200`, `400`, `401`        |
| `POST /api/profile/password`  | Zmienia hasło                            | `204`, `400`, `401`, `409` |
| `GET /api/profile/export`     | Kopia danych użytkownika (JSON)          | `200`, `401`               |

## `GET /api/profile`

```json
{
  "alias": "CichyLis42",
  "createdAt": "2026-12-01T10:00:00.000Z",
  "hasPassword": true,
  "settings": { "showMilestones": true, "hideInSimilar": false },
  "stats": {
    "activeGoals": 3,
    "completedGoals": 1,
    "longestStreakDays": 18,
    "supportReceived": 61,
    "supportGiven": 48
  },
  "activity": [{ "day": "2026-11-23", "count": 0 }]
}
```

- `hasPassword: false` oznacza konto założone przez Google: nie pokazuj zmiany hasła.
- `longestStreakDays` liczy tylko cele typu „seria dzienna”, także zarchiwizowane.
- `activity` idzie dzień po dniu od poniedziałku sprzed 4 tygodni do dziś (29–35 pozycji), a
  `count` to liczba wpisów postępu ze wszystkich celów.
- E-maila tu nie ma: zwraca go `GET /api/auth/me`.

## `PATCH /api/profile/alias`

Body `{ "alias": "UważnyKruk15" }`, gdzie alias pochodzi z `GET /api/auth/alias`. Odpowiedź:
`{ "alias": "UważnyKruk15" }`. Tekst spoza generatora daje `400`, a zajęty alias `409`, oba z polem
`fields.alias`. Po `409` wylosuj następny.

## `PATCH /api/profile/settings`

Body z co najmniej jednym polem `showMilestones` albo `hideInSimilar` (boolean). Zwraca oba.

## `POST /api/profile/password`

Body `{ "currentPassword": "…", "newPassword": "…" }`. Nowe hasło: co najmniej 8 znaków, inne niż
obecne. Złe obecne hasło daje `400` z `fields.currentPassword`, konto bez hasła `409`.

## `GET /api/profile/export`

Plik `secret-goals-moje-dane.json`: `account` (z e-mailem), `goals` z wpisami postępu, `posts`,
`comments` i `supports`. Przy komentarzach i wsparciu jest tylko `postId`, bez treści innych osób.
