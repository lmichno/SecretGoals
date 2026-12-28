# Poradniki oficjalnego konta Secret Goals

Wszystkie poradniki publikuje konto `Secret Goals`. Nie da się na nie zalogować, treści dodajemy w
kodzie (ADR-027 w [`ADR.md`](ADR.md)).

## Jak dodać poradnik

1. Dopisz obiekt do [`server/src/content/guides.ts`](../server/src/content/guides.ts): `slug`,
   `category` (`null` = ogólny), `title`, `body`, `publishedAt`.
2. Jeśli ma zdjęcie albo rolkę, wrzuć pliki do `client/public/media/guides/` i dodaj pole `media`:
   - zdjęcie: `<slug>.webp`, pion 9:16, szerokość 768–1080 px, do ok. 200 kB,
   - rolka: `<slug>.mp4` (H.264, 720×1280, do 15 s, bez dźwięku) i plakat `<slug>.webp`.
3. Uruchom `npm run test --prefix server -- officialContent`. Test sprawdza klucze, daty i pliki.
4. Po wdrożeniu serwer sam zapisze wpis w bazie. Lokalnie wystarczy restart serwera.

Poprawka tekstu działa tak samo, komentarze i wsparcie zostają. **Nie zmieniaj `slug`** po
publikacji. Usunięcie z pliku nie usuwa wpisu z bazy.

## Zasady treści

- Jeden problem na poradnik, 3–5 kroków, które da się zrobić dzisiaj. Zwracamy się na „Ty”, bez
  form zależnych od płci.
- Liczby i fakty o zdrowiu sprawdzamy w źródle. Przy odstawianiu alkoholu, lekach i kryzysie
  odsyłamy do lekarza albo na bezpłatny telefon.
- Zdjęcie pokazuje konkretną sytuację z tekstu. Bez napisów na obrazie, bez logo marek.
- Materiał z AI ma `credit: 'obraz AI'` albo `'wideo AI'`. Własne animacje nie potrzebują dopisku.

## Rolki

Generator jest w [`tools/reels`](../tools/reels/README.md).

## Prompt do zdjęć

Działa w Nano Banana (Gemini, Figma). Podmień tylko scenę, format 9:16:

> Candid documentary photo, vertical 9:16. Scene: [konkretne miejsce i przedmioty w polskim
> mieszkaniu lub mieście]. No people. Natural available light, muted realistic colours, slight film
> grain, ordinary lived-in details, small imperfections. Lower third calm, dark and empty. No
> lettering, no logos, no frames, no collage, no illustration, no 3D render.

Sceny z ludźmi wychodziły jak rysunki, dlatego pokazujemy miejsca i przedmioty. Nie piszemy w
prompcie o miejscu na tekst, bo model potrafi dorysować napis.
