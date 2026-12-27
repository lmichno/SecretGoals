# Rejestrowanie zdarzeń (Logging) w SecretGoals

Dokument opisuje architekturę logowania, listę zbieranych zdarzeń biznesowych i technicznych,
zasady ochrony prywatności (RODO), retencję oraz sposób przeglądania logów w Grafanie.

---

## 1. Przepływ logów

Wszystkie logi aplikacji trafiają centralnie do **VictoriaLogs** i są przeglądane w **Grafanie**.
Nie zapisujemy logów do plików na dysku ani do osobnej tabeli audytowej w bazie danych.

```mermaid
flowchart LR
  BE["Backend (Express + Pino JSON)"] -->|stdout| DJ["Docker / journald"]
  DJ --> ALLOY["Grafana Alloy"]
  FE["Frontend (React + Grafana Faro)"] -->|"POST /collect"| ALLOY
  ALLOY --> VL["VictoriaLogs (retencja 14 dni)"]
  VL --> GRAF["Grafana (dashboard Zdarzenia + alerty)"]
```

- **Backend** loguje w formacie JSON przez `pino` i `pino-http` na `stdout`. Docker przekazuje
  strumień do `journald`, skąd **Grafana Alloy** wysyła wpisy do **VictoriaLogs**.
- Każde żądanie HTTP jest logowane (poza odpytywanymi cyklicznie `/metrics` i `/api/health`).
  Odpowiedzi `4xx` mają poziom `warn`, `5xx` — `error`, a nieobsłużony crash procesu (`uncaughtException`,
  `unhandledRejection`, timeout zamykania) — `fatal`.
- **Frontend** korzysta z **Grafana Faro** (`client/src/faro.ts`). Zbiera nieobsłużone wyjątki,
  błędy z `ErrorBoundary`, odpowiedzi `5xx` z API oraz zdarzenia sieciowe i timeouty (`api.network_error`,
  `api.timeout`, `network.offline`, `network.online`), wysyłając je na `/collect`.
- Zdarzenia biznesowe (rejestracja, logowanie, cele, postęp, społeczność) loguje **wyłącznie backend** —
  frontendowi nie można w pełni ufać, a backend widzi każdą operację.

---

## 2. Tabela zbieranych zdarzeń

Logujemy wyłącznie ustaloną listę zdarzeń o jasnym celu diagnostycznym lub bezpieczeństwa.

### Zdarzenia backendu (biznesowe)

| Zdarzenie (`event`)    | Poziom | Pola (poza kontekstem bazowym) | Po co                                                      |
| :--------------------- | :----- | :----------------------------- | :--------------------------------------------------------- |
| `auth.register`        | `info` | `userId`                       | liczba nowych rejestracji w czasie                         |
| `auth.login.succeeded` | `info` | `userId`                       | kto i kiedy się logował (przydatne przy podejrzeniu przejęcia konta) |
| `auth.login.failed`    | `warn` | `reason` (`invalid_password`, `user_not_found`, `no_password`) | wykrywanie prób zgadywania haseł (klient nadal dostaje ogólne 401) |
| `auth.logout`          | `info` | `userId` (jeśli sesja ważna)   | domknięcie sesji użytkownika                               |
| `profile.alias.changed` | `info` | `userId` | zmiana aliasu; bez starego i nowego aliasu, żeby nie łączyć tożsamości |
| `profile.password.changed` | `info` | `userId` | zmiana hasła (przydatne przy podejrzeniu przejęcia konta) |
| `profile.exported`     | `info` | `userId`                       | pobranie kopii danych                                      |
| `goal.created`         | `info` | `userId`, `goalId`             | aktywność w aplikacji                                      |
| `goal.updated`         | `info` | `userId`, `goalId`             | aktywność w aplikacji (zmiana terminu, zakończenie, archiwizacja) |
| `goal.deleted`         | `info` | `userId`, `goalId`             | aktywność + ślad w razie zgłoszenia „zniknął mi cel”       |
| `progress.created`     | `info` | `userId`, `goalId`, `entryId`  | aktywność zapisywania postępów (bez treści notatki)        |
| `progress.deleted`     | `info` | `userId`, `goalId`, `entryId`  | cofnięcie lub usunięcie wpisu postępu                      |
| `post.updated`         | `info` | `userId`, `postId`             | edycja tekstu „Pochwal się” na poście kamienia milowego    |
| `support.added`        | `info` | `userId`, `postId`             | aktywność wspierania („Wspieram”) w Społeczności           |
| `support.removed`      | `info` | `userId`, `postId`             | cofnięcie wsparcia w Społeczności                          |
| `comment.created`      | `info` | `userId`, `postId`, `commentId` | aktywność komentowania (bez treści komentarza)            |
| `comment.deleted`      | `info` | `userId`, `postId`, `commentId` | ślad po usunięciu komentarza przez autora lub właściciela posta |

### Zdarzenia frontendu (techniczne, Grafana Faro)

| Zdarzenie (`event`) | Pola / atrybuty                                         | Po co                                                            |
| :------------------ | :------------------------------------------------------ | :--------------------------------------------------------------- |
| `api.network_error` | `method`, `path`, `attempts`, `online`, `requestId`\*   | wykrywanie sytuacji, gdy `fetch` nie dotarł do serwera (DNS, zerwane połączenie) |
| `api.timeout`       | `method`, `path`, `attempts`, `timeoutMs`, `requestId`\* | wykrywanie zbyt wolnych lub wiszących żądań (limit 15 s)        |
| `network.offline`   | —                                                       | przeglądarka zgłosiła utratę sieci — odróżnienie awarii serwera od braku zasięgu |
| `network.online`    | —                                                       | przeglądarka zgłosiła powrót sieci                               |

\* Pole `requestId` jest dołączane zawsze, gdy żądanie zdążyło otrzymać nagłówek `X-Request-Id` lub pole `requestId` z odpowiedzi serwera. Wyjątki `5xx` wysyłane przez `reportError` również zawierają `requestId`, `status`, `method`, `path` i `attempts`.

---

## 3. Pola w logu i ochrona danych (RODO)

### Pola dodawane automatycznie

Każda linia logu backendu zawiera automatycznie:

- `service` — nazwa usługi (domyślnie `secretgoals-backend`),
- `env` — środowisko (`prod`, `main`, lokalnie `development` / `test`),
- `version` — wersja aplikacji (SHA commita przekazywane przy budowie obrazu Docker jako `APP_VERSION`),
- `requestId` — identyfikator żądania (`X-Request-Id`), po którym łączymy błąd z frontendu z logiem backendu,
- `userId` — wewnętrzny identyfikator zalogowanego użytkownika (doklejany automatycznie do `req.log` przez `requireAuth` oraz po rejestracji/logowaniu),
- `event` — nazwa zdarzenia z tabeli powyżej (dla zdarzeń biznesowych),
- `msg` — krótki, czytelny opis zdarzenia.

W kontrolerze wystarczy jedno wywołanie bez ręcznego przekazywania kontekstu:

```ts
req.log.info({ event: 'goal.created', goalId: goal.id }, 'goal created')
```

### Czego nigdy nie logujemy (RODO i bezpieczeństwo)

Zgodnie z zasadą minimalizacji danych (RODO) oraz anonimowości w SecretGoals (ADR-007) **nigdy nie logujemy**:

- **adresów e-mail** — dana osobowa; w logach posługujemy się wyłącznie nieczytelnym identyfikatorem `userId`,
- **adresów IP** (`remoteAddress`, `X-Forwarded-For`, `X-Real-IP`, `Forwarded`) — adres IP stanowi daną osobową w rozumieniu RODO i nie jest potrzebny do obsługi projektu,
- **haseł i hashy haseł** (`password`, `passwordHash`),
- **tokenów i ciasteczek** (`Authorization`, `Cookie`, `Set-Cookie`, `sg_token`),
- **treści tworzonych przez użytkowników** — tytułów i opisów celów, notatek postępu, treści postów i komentarzy (użytkownicy mogą wpisywać tam wrażliwe informacje osobiste).

Ochrona działa dwuwarstwowo:

1. Własne serializery `pino-http` (`server/src/logger.ts`) logują dla żądań HTTP wyłącznie `req.method`, `req.url` i `res.statusCode` — bez `remoteAddress` i nagłówków.
2. Konfiguracja `redact` w Pino (`REDACT_PATHS`) nadpisuje jako `[REDACTED]` ewentualne przypadkowe pola `email`, `password`, `passwordHash`, `token`, `cookie`, `ip`, `remoteAddress` oraz nagłówki `authorization`, `cookie`, `set-cookie`, `x-forwarded-for`, `x-real-ip`.

Poprawność zdarzeń i brak wycieku wrażliwych danych pilnują testy automatyczne w `server/test/logging.test.ts` i `server/test/unit/logger.test.ts`.

---

## 4. Poziomy logów, konwencja nazw i format lokalny

### Konwencja nazw zdarzeń

Nazwy zdarzeń zapisujemy małymi literami po angielsku w formacie:

- `obszar.akcja` (np. `auth.register`, `goal.created`, `comment.deleted`),
- `obszar.akcja.wynik` (np. `auth.login.succeeded`, `auth.login.failed`).

Dzięki spójnym prefiksom w Grafanie można filtrować cały obszar jednym zapytaniem, np. `event:auth.*`.

### Poziomy logowania

- `info` — normalne zdarzenie biznesowe lub udane żądanie HTTP (`2xx`/`3xx`),
- `warn` — zdarzenie podejrzane albo błąd po stronie klienta (nieudane logowanie `auth.login.failed`, konflikt zapisu w bazie, odpowiedzi HTTP `4xx`),
- `error` — awaria po naszej stronie (odpowiedzi HTTP `5xx`, niedostępność bazy danych, nieobsłużony wyjątek żądania),
- `fatal` — błąd krytyczny powodujący zatrzymanie procesu (`uncaughtException`, `unhandledRejection`, przekroczenie limitu czasu graceful shutdown).

### Format wyświetlania

- **Produkcja i `main`:** surowy JSON na `stdout` (umożliwia szybkie filtrowanie po każdym polu w VictoriaLogs).
- **Lokalny development (`npm run dev`):** automatycznie aktywowany `pino-pretty` — kolorowe, czytelne linie w terminalu. Aby podejrzeć lokalnie surowy JSON, ustaw `LOG_FORMAT=json`.

---

## 5. Retencja i backupy

- **Retencja:** VictoriaLogs przechowuje logi przez **14 dni**; starsze wpisy są usuwane automatycznie.
- **Rozmiar:** pojedyncza linia zdarzenia ma ok. 0,5 KB przed kompresją. Nawet przy ~2000 zdarzeń dziennie daje to ok. 1 MB dziennie przed kompresją (kilka MB po kompresji w skali 14 dni), więc logi nie zagrażają pojemności dysku.
- **Backupy:** dane VictoriaLogs **nie są objęte kopiami zapasowymi** (backup obejmuje wyłącznie bazy danych, konfigurację Grafany i pliki konfiguracyjne aplikacji). Dzięki temu logi nie powiększają rozmiaru backupów w buckecie.

---

## 6. Gdzie oglądać logi i przykładowe zapytania

Logi przeglądamy w **Grafanie** (źródło danych **VictoriaLogs**, w tym dashboard **„Zdarzenia”** z tabelą ostatnich zdarzeń, wykresem udanych/nieudanych logowań, liczbą rejestracji i listą ostatnich błędów).

Przykładowe zapytania LogsQL:

```text
# Wszystkie zdarzenia związane z uwierzytelnianiem
service:secretgoals-backend event:auth.*

# Nieudane próby logowania (wykrywanie zgadywania haseł)
service:secretgoals-backend event:auth.login.failed

# Powiązanie błędu zgłoszonego przez użytkownika (kod błędu = pierwsze 8 znaków requestId)
requestId:abc12345*

# Aktywność dotycząca konkretnego celu
service:secretgoals-backend goalId:"<id-celu>"

# Historia zdarzeń wybranego użytkownika
service:secretgoals-backend userId:"<id-uzytkownika>"

# Błędy po stronie backendu (poziom error i fatal)
service:secretgoals-backend level:(50 OR 60)

# Błędy sieciowe i timeouty zgłaszane przez frontend (Grafana Faro)
api.network_error OR api.timeout

# Zdarzenia utraty i powrotu sieci w przeglądarce
network.offline OR network.online
```
