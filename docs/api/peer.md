# API rówieśnika (US05)

Kontrakt dla karty „Nie jesteś sam” na ekranie celów. Reguły opisuje ADR-012 w
[`docs/ADR.md`](../ADR.md), format błędów ADR-006. Przykładowe żądania:
[`server/requests/peer.http`](../../server/requests/peer.http).

## `GET /api/goals/:id/peer`

`:id` to id **mojego** celu, tego, który jest wybrany na ekranie.

| Odpowiedź | Kiedy                                      | Co pokazać                                            |
| :-------- | :----------------------------------------- | :---------------------------------------------------- |
| `200`     | znaleźliśmy osobę z podobnym celem         | karta rówieśnika                                      |
| `204`     | nikt teraz nie pasuje (odpowiedź bez body) | obecny stan „Szukamy kogoś z podobnym celem”          |
| `401`     | brak sesji                                 | jak wszędzie                                          |
| `404`     | cel nie istnieje albo nie jest mój         | `{ "error": "Nie znaleziono celu" }`                  |

```json
{
  "post": {
    "id": "5c1d…",
    "type": "goal",
    "milestone": null,
    "content": null,
    "createdAt": "2026-12-21T00:00:00.000Z",
    "author": { "alias": "WytrwalyBobr7", "isOfficial": false },
    "isMine": false,
    "goal": {
      "id": "9a0f…",
      "title": "Rzucam e-papierosa",
      "category": "nalog",
      "type": "daily_streak",
      "targetValue": null,
      "status": "active",
      "stats": {
        "currentStreak": 10,
        "longestStreak": 10,
        "total": null,
        "percent": null,
        "thisWeekCount": null
      }
    },
    "entry": null,
    "category": null,
    "media": null,
    "supportCount": 3,
    "commentCount": 0,
    "supportedByMe": false
  },
  "latestNote": {
    "content": "Dzień 10. Rano kryzys, ale przeczekałem 10 minut i minęło.",
    "createdAt": "2026-12-31T08:12:00.000Z"
  }
}
```

- `post` to ten sam obiekt wpisu co w feedzie ([`community.md`](community.md)), zawsze typu `goal`.
- Krótka informacja o postępach pochodzi z `post.goal.stats` i zależy od `post.goal.type`:
  `daily_streak` → `currentStreak` dni, `weekly_count` → `currentStreak` tygodni i `thisWeekCount` z
  `targetValue`, `amount` → `percent`. Rówieśnik może mieć **inny typ celu** niż ja.
- `latestNote` to ostatni tekst, który ta osoba sama pokazała społeczności przy tym celu (cytat na
  karcie). `null`, gdy niczego nie udostępniła: pokaż wtedy samą informację o postępach.

## Kto może być rówieśnikiem

Publiczny, aktywny cel innej osoby z tej samej kategorii, z wpisem postępu w ostatnich 7 dniach.
Cele tego samego typu mają pierwszeństwo. Osoby, które ukryły się w „Podobne cele”, pomijamy.

Wybór jest losowy, ale stały przez cały dzień (czas polski), więc odświeżenie nie zmienia osoby.
Inna osoba może się pojawić, gdy obecna przestanie pasować albo dołączy ktoś nowy.

## „Wspieram” na karcie

`POST /api/posts/{post.id}/support` i `DELETE` do cofnięcia, bez zmian względem
[`community.md`](community.md). Odpowiedź
`200 { "supportCount": 4, "supportedByMe": true }` wystarczy do pokazania „Wsparcie wysłane”, nie
trzeba pobierać rówieśnika ponownie. To wsparcie widać też przy tym wpisie w Społeczności.
`404` oznacza, że wpis właśnie zniknął (np. cel zarchiwizowano): pobierz rówieśnika jeszcze raz.
