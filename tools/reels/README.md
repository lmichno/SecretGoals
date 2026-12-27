# Rolki do poradników

Każda rolka to funkcja `draw(g, t, video)` w `reels.js`, rysowana na płótnie 720×1280. `render.mjs`
otwiera `render.html` w przeglądarce i zapisuje `<slug>.mp4` (H.264, bez dźwięku) oraz plakat
`<slug>.webp` w `client/public/media/guides/`.

```bash
npm install --prefix tools/reels
node tools/reels/render.mjs                     # wszystkie rolki
node tools/reels/render.mjs oddech-4-6          # wybrana
node tools/reels/render.mjs --preview podglad   # klatki do sprawdzenia, bez kodowania
```

Domyślnie używamy Edge, bo Chromium z Playwrighta nie koduje H.264. Inną przeglądarkę wskazuje
`REELS_BROWSER`.

## Klipy wideo

Dwie rolki używają ujęć wygenerowanych w Canvie. Surowych plików nie trzymamy w repo. Pobierz je do
`tools/reels/footage/` albo wskaż folder w `REELS_FOOTAGE`.

| Rolka                      | Plik        | ID w Canvie   |
| :------------------------- | :---------- | :------------ |
| `glod-nikotynowy-10-minut` | `woda.mp4`  | `VAHe77ofQBA` |
| `dwie-minuty-na-start`     | `start.mp4` | `VAHe7w-sL44` |

Tekst rolki trzymamy krótki (jedno zdanie na ekran). Pełna treść jest w opisie poradnika.
