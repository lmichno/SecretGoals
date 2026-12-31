# SecretGoals

Anonimowa platforma webowa łącząca mechanizmy śledzenia celów i nawyków ze wsparciem społecznościowym.

## Stos technologiczny

- **Język:** TypeScript (tryb `strict`) w kliencie i serwerze
- **Frontend (`/client`):** React 19, Vite, Tailwind CSS v4, Lucide Icons
- **Backend (`/server`):** Node.js, Express.js, `tsx` (tryb deweloperski)
- **Baza danych:** PostgreSQL 17 + Prisma ORM
- **Zarządzanie procesami:** Concurrently (uruchamianie jednym poleceniem)
- **Jakość kodu:** Oxlint (linter), Prettier (formatter), Husky + lint-staged (hook przed commitem)

---

## Struktura projektu

```
SecretGoals/
├── client/                 # Frontend (React + Vite)
│   ├── public/             # Pliki statyczne
│   └── src/
│       ├── api/            # Funkcje komunikacji z backendem (fetch /api/...)
│       ├── components/     # Komponenty UI wielokrotnego użytku
│       ├── hooks/          # Własne hooki React
│       ├── pages/          # Widoki/zakładki: Cele, Społeczność, Profil
│       ├── App.tsx
│       └── main.tsx
├── server/                 # Backend (Express)
│   ├── prisma/             # Schemat bazy (schema.prisma), migracje, seed.ts
│   └── src/
│       ├── controllers/    # Logika obsługi żądań
│       ├── middleware/     # Middleware Express (np. autoryzacja)
│       ├── routes/         # Definicje endpointów /api/...
│       ├── services/       # Logika biznesowa i dostęp do danych
│       ├── prisma.ts       # Klient Prisma
│       └── index.ts        # Punkt wejścia serwera
├── docs/                   # Dokumentacja: ADR, badanie rynku, user stories, SysML, prototypy UI
├── .husky/                 # Hooki Git (pre-commit)
├── .editorconfig           # Wspólne ustawienia edytora
├── .oxlintrc.json          # Konfiguracja lintera
├── .prettierrc.json        # Konfiguracja formattera
└── package.json            # Skrypty uruchamiające całość
```

---

## Szybki start

### 1. Instalacja zależności

W głównym folderze projektu:

```bash
npm run install:all
```

LUB manualnie:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

`npm install` w głównym folderze automatycznie instaluje hook Git (Husky).

### 2. Konfiguracja i baza danych

Uruchom lokalnie PostgreSQL 17 (np. przez Docker):

```bash
docker run -d --name secretgoals-pg \
  -e POSTGRES_USER=secretgoals \
  -e POSTGRES_PASSWORD=secretgoals \
  -e POSTGRES_DB=secretgoals \
  -p 5432:5432 \
  postgres:17-alpine
```

Skopiuj `server/.env.example` do `server/.env` i ustaw własny `JWT_SECRET` (bez niego serwer się nie uruchomi). Domyślny `DATABASE_URL` to `postgresql://secretgoals:secretgoals@localhost:5432/secretgoals`.
Potem utwórz schemat bazy z migracji i załaduj dane testowe:

```bash
npm run prisma:migrate
npm run prisma:seed
```

Seed tworzy konto demo `demo@secretgoals.pl` / `demo1234`. Po pobraniu z repozytorium nowych migracji wystarczy ponownie `npm run prisma:migrate`.

### 3. Uruchomienie aplikacji deweloperskiej

W głównym folderze:

```bash
npm run dev
```

Polecenie to równolegle uruchamia:

- **Serwer Express:** `http://localhost:5000`
- **Klient Vite (React):** `http://localhost:5173` (z wbudowanym proxy `/api` skierowanym na port 5000)

---

## Przydatne polecenia

| Polecenie                | Opis                                                                                               |
| :----------------------- | :------------------------------------------------------------------------------------------------- |
| `npm run dev`            | Uruchamia jednocześnie backend i frontend                                                          |
| `npm run dev:server`     | Uruchamia tylko backend Express                                                                    |
| `npm run dev:client`     | Uruchamia tylko frontend React (Vite)                                                              |
| `npm run build`          | Sprawdza typy i buduje produkcyjną wersję frontendu                                                |
| `npm run lint`           | Sprawdza cały kod linterem (Oxlint)                                                                |
| `npm run lint:fix`       | Poprawia automatycznie to, co linter potrafi naprawić                                              |
| `npm run format`         | Formatuje cały projekt Prettierem                                                                  |
| `npm run format:check`   | Sprawdza formatowanie bez zmieniania plików                                                        |
| `npm run typecheck`      | Sprawdza typy TypeScript w serwerze i kliencie                                                     |
| `npm test`               | Uruchamia testy API serwera (Vitest + Supertest, osobna baza `secretgoals_test`, ADR-018)          |
| `npm run fuzz`           | Fuzzing API i walidacji na osobnej bazie `secretgoals_fuzz` ([opis](docs/testy/FUZZING.md))        |
| `npm run check`          | Lint + formatowanie + typy (np. przed oddaniem zadania)                                            |
| `npm run prisma:studio`  | Otwiera graficzny interfejs Prisma Studio dla bazy PostgreSQL                                      |
| `npm run prisma:migrate` | Tworzy/aktualizuje bazę z migracji; po zmianie schematu: `npm run prisma:migrate -- --name <opis>` |
| `npm run prisma:seed`    | Ładuje dane testowe (`server/prisma/seed.ts`)                                                      |
| `npm run prisma:push`    | Tylko do jednorazowych eksperymentów (bez historii zmian)                                          |

---

## Standardy kodowania

### Styl kodu (wymuszany przez Prettier)

- 2 spacje wcięcia, końce linii LF, kodowanie UTF-8 (`.editorconfig`).
- Bez średników, pojedyncze cudzysłowy, przecinki na końcu wielolinijkowych obiektów i tablic.
- Maksymalna długość linii: 100 znaków.

### Reguły lintera (Oxlint)

- Błędy poprawności (`correctness`) blokują commit, podejrzane konstrukcje (`suspicious`) dają ostrzeżenie.
- `===` zamiast `==`, `const`/`let` zamiast `var`, brak nieużywanych zmiennych.
- W kliencie: reguły hooków React (`rules-of-hooks`, `exhaustive-deps`) i dostępności (`jsx-a11y`).

### Nazewnictwo

- Komponenty React i ich pliki: `PascalCase` (`GoalCard.tsx`).
- Hooki: `useCamelCase` (`useGoals.ts`).
- Pozostałe pliki, funkcje i zmienne: `camelCase` (`goalsController.ts`).
- Typy i interfejsy: `PascalCase` (`ServerStatus`, `CreateGoalInput`).
- Endpointy API: rzeczowniki w liczbie mnogiej pod `/api` (`/api/goals`).
- Modele Prisma: `PascalCase` w liczbie pojedynczej (`Goal`, `User`).

### TypeScript

- Cały kod piszemy w TypeScripcie (`.ts`, `.tsx`), w trybie `strict`.
- Zakaz `any` (wymusza linter). Dane z zewnątrz (body żądania, odpowiedź API) traktujemy jako
  `unknown` i sprawdzamy przed użyciem.
- Na serwerze importy lokalnych plików piszemy z końcówką `.js`, mimo że plik ma `.ts`
  (`import goalsRoutes from './routes/goals.js'`). Tego wymaga Node.js przy modułach ES, a
  TypeScript sam znajdzie właściwy plik. W kliencie końcówek nie podajemy.
- Typy modeli bazy bierzemy z klienta Prisma, nie piszemy ich ręcznie.

### Automatyczne wymuszanie

Przed każdym commitem Husky uruchamia `lint-staged`, który na zmienionych plikach odpala `oxlint --fix` i `prettier --write`. Commit z błędem lintera zostaje zatrzymany.

### Git

- Gałąź główna: `main`. Nowe funkcje na gałęziach `feature/<nazwa>`, poprawki na `fix/<nazwa>`.
- Komunikaty commitów w trybie rozkazującym, krótko i konkretnie (np. „Dodaj endpoint listy celów”).
- Pliki `.env` i bazy `*.db` nie trafiają do repozytorium (`.gitignore`), wzór konfiguracji jest w `server/.env.example`.

### Wdrożenia

- Testy, budowanie obrazów i deploy to jeden workflow `CI/CD` (`.github/workflows/ci.yml`). Deploy na main i na prod rusza dopiero po zielonych testach.
- Merge do `main` buduje obrazy w GHCR (tag = SHA commita) i wdraża je na `main.io.pamelo.pl` (środowisko testowe, za basic auth).
- Produkcja (`io.pamelo.pl`): tag `vX.Y.Z` na commicie z `main`, który już przeszedł deploy na main. Prod nie buduje obrazów, tylko wdraża te z main, więc trafia na niego dokładnie to, co było testowane.

  ```bash
  git switch main && git pull
  git tag v1.2.0 && git push origin v1.2.0
  ```

- Nie ma brancha `production`. Tag na commicie spoza `main` (np. merge commit) nie ma obrazów i job `Deploy na prod` go odrzuci.
- Tagów `v*` nie da się przesunąć ani usunąć (ruleset `release-tag`). Pomyłka = nowa wersja.

## API logowania

Uwierzytelnianie opisuje ADR-008: token JWT w ciasteczku `httpOnly` (`sg_token`), więc klient nie przechowuje tokenu sam, wystarczy wysyłać żądania na `/api` (proxy Vite).

| Metoda i ścieżka          | Body                          | Odpowiedź                                                                                                             |
| :------------------------ | :---------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/alias`     | brak                          | `200 { alias }`: wolny alias do pokazania w formularzu (nie rezerwuje go)                                             |
| `POST /api/auth/register` | `{ email, password, alias? }` | `201 { id, alias, email }` + ciasteczko; `400` błędy pól (też alias spoza generatora), `409` zajęty e-mail albo alias |
| `POST /api/auth/login`    | `{ email, password }`         | `200 { id, alias, email }` + ciasteczko; `401` zły e-mail lub hasło                                                   |
| `POST /api/auth/logout`   | brak                          | `204`, czyści ciasteczko                                                                                              |
| `GET /api/auth/me`        | brak                          | `200 { id, alias, email }` albo `401`                                                                                 |

Błędy mają kształt `{ "error": "...", "fields": { "email": "..." } }` (ADR-006). Trasy wymagające logowania (np. `/api/goals`) mają middleware `requireAuth`, a id użytkownika w kontrolerze daje `getAuthUserId(req)`.

## Decyzje architektoniczne i obserwowalność

- Decyzje architektoniczne (stack, warstwy, API, logowanie, model danych) są w
  [docs/ADR.md](docs/ADR.md).
- Rejestrowanie zdarzeń (przepływ logów, tabela zdarzeń, zasady RODO, retencja i przykładowe
  zapytania w Grafanie) opisuje [docs/logging.md](docs/logging.md).
- Dodawanie poradników, zdjęć i rolek oficjalnego konta opisuje [docs/poradniki.md](docs/poradniki.md).

## Prototyp UI

Aktualny prototyp interfejsu (telefon i desktop: Cele, Społeczność, Profil) opisuje [docs/prototypes/README.md](docs/prototypes/README.md).

Frontend budujemy według [docs/prototypes/UI_GUIDE.md](docs/prototypes/UI_GUIDE.md) (zrzuty ekranów, zasady) i [docs/design/DESIGN_SYSTEM.md](docs/design/DESIGN_SYSTEM.md) (motyw w `client/src/index.css`, komponenty w `client/src/components/ui`).
