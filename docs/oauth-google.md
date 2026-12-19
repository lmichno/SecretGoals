# Logowanie przez Google (ADR-016)

Logowanie i rejestracja przez Google są **opcjonalne**. Bez konfiguracji aplikacja działa normalnie:
przycisk „Kontynuuj z Google” jest widoczny, a po kliknięciu pokazuje informację, że logowanie przez
Google jest chwilowo niedostępne. Serwer nie rzuca wtedy żadnych błędów.

## Jak to działa

1. Przycisk prowadzi na `GET /api/auth/google` (pełne przejście strony). W trybie rejestracji
   dołączamy alias wylosowany w formularzu (`?alias=...`), żeby nowe konto dostało właśnie ten alias.
2. Serwer zapisuje w krótkotrwałym ciasteczku `sg_oauth_google` (10 min, httpOnly) losowy `state` i
   `code_verifier` (PKCE) i przekierowuje do Google z zakresem `openid email`.
3. Google wraca na `GET /api/auth/google/callback`. Serwer sprawdza `state`, wymienia kod na
   `id_token`, sprawdza wydawcę, odbiorcę i ważność tokenu.
4. Konto: istniejące powiązanie Google → to konto; potwierdzony e-mail z istniejącym kontem →
   dopinamy Google do tego konta; inaczej nowe konto bez hasła. Zapisujemy tylko identyfikator Google
   i e-mail, bez imienia i zdjęcia.
5. Serwer ustawia nasze zwykłe ciasteczko `sg_token` (ADR-008) i przekierowuje na `/cele`.
   Przy błędzie lub anulowaniu wraca na `/?google=blad`, a bez konfiguracji na `/?google=niedostepne`.

`GET /api/auth/providers` zwraca `{ "google": true | false }`, żeby frontend wiedział, czy przycisk działa.

## Konfiguracja w Google Cloud

1. W [Google Cloud Console](https://console.cloud.google.com/) utwórz projekt (np. „SecretGoals”).
2. Otwórz **Google Auth Platform** (menu: APIs & Services → OAuth consent screen) i kliknij
   **Get started**:
   - **App information:** nazwa „Secret Goals”, e-mail pomocy technicznej,
   - **Audience:** **External**,
   - **Contact information:** Twój e-mail, zaakceptuj zasady.
3. **Data Access:** dodaj zakresy `openid` i `.../auth/userinfo.email` (nie są „wrażliwe”, więc nie
   wymagają weryfikacji Google).
4. **Audience:** dopóki aplikacja jest w trybie **Testing**, zalogować się mogą tylko osoby dodane w
   **Test users** (do 100). Dodaj tam swoje konta. Na stałe: **Publish app** (przy samych zakresach
   `openid email` publikacja nie wymaga weryfikacji).
5. **Clients → Create client:** typ **Web application**, nazwa dowolna.
   - **Authorized JavaScript origins:** `http://localhost:5173`, `https://main.io.pamelo.pl`,
     `https://io.pamelo.pl`
   - **Authorized redirect URIs** (dokładnie, z końcówką):
     - `http://localhost:5173/api/auth/google/callback`
     - `https://main.io.pamelo.pl/api/auth/google/callback`
     - `https://io.pamelo.pl/api/auth/google/callback`
6. Skopiuj **Client ID** i **Client secret** (sekret widać w całości tylko przy tworzeniu).

## Zmienne środowiskowe

W `server/.env` (lokalnie):

```env
GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxx
GOOGLE_REDIRECT_URI=http://localhost:5173/api/auth/google/callback
```

Na serwerze każde środowisko potrzebuje własnego `GOOGLE_REDIRECT_URI`
(np. `https://io.pamelo.pl/api/auth/google/callback`). Żeby włączyć Google na VPS, trzeba przekazać te
trzy zmienne do kontenera backendu (sekrety GitHuba w `deploy.yml` + konfiguracja w `vps-iac`).
Wyłączenie = usunięcie `GOOGLE_CLIENT_ID` lub `GOOGLE_CLIENT_SECRET` i restart backendu; przycisk
zostaje, tylko pokazuje informację o niedostępności.
