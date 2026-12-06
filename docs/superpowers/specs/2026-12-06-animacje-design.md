# Ożywienie interfejsu: animacje, przejścia i nagrody – projekt

Data: 2026-12-06 · Status: do akceptacji (po przeglądzie wykonawcy) · Zakres: frontend (`client/`), testy E2E, dokumentacja

## 1. Po co

Aplikacja działa, ale dziś tylko podmienia dane: kliknięcie „Zaliczone na dziś” zmienia napis
przycisku i nic więcej. Chcemy, żeby Secret Goals było „żywe”: reagowało na użytkownika, płynnie
przechodziło między stanami i **nagradzało** go w chwili sukcesu. Habit tracker żyje z codziennego
powrotu, a mała, przyjemna reakcja na zaliczenie dnia jest jednym z powodów, dla których się wraca.

Ton nagród ustalił Łukasz:

- **Zaliczenie dnia: subtelnie.** Małe cząsteczki z miejsca przycisku i zachowanie jak w Google
  Tasks: element robi się zielony z ptaszkiem, potem wygasa i znika (zwija się).
- **Ukończenie całego celu: konfetti** (już istnieje w `MilestoneCelebrationModal`, zostaje jako
  największa nagroda).

Kontekst, który to uzasadnia: część użytkowników walczy z nałogiem i korzysta z aplikacji
anonimowo, więc codzienna nagroda nie może być krzykliwa ani przyciągać wzroku osób obok.

## 2. Cele, nie-cele, anty-cele

### Cele

1. Nagroda za zapis postępu (sekcja 5), stopniowana: drobna → średnia → konfetti.
2. Animacje wejścia i wyjścia: modale, toast, baner terminu, wpisy historii.
3. Płynne przejścia: między stronami (Cele ↔ Profil), między celami w przełączniku, paski postępu
   i liczby w statystykach.
4. Drobne mikrointerakcje: wciśnięcie przycisku, przesuwający się wskaźnik wybranego celu.
5. Szacunek dla ustawienia systemowego „Ogranicz ruch” (`prefers-reduced-motion`).
6. Testy E2E nadal stabilne i niezależne od czasu trwania animacji; jeden test sprawdza same
   animacje; pokaz `npm run test:e2e:demo` pokazuje pełne animacje.

### Nie-cele

- Dźwięki, wibracje, odznaki, punkty, poziomy i inne nowe mechaniki grywalizacji.
- Nowe ekrany i funkcje (Społeczność, US04/US05). Ten projekt tylko animuje to, co już jest.
- Szkielety ładowania (skeletony) i zmiany wyglądu statycznego (kolory, układ, typografia).
- Zmiany w backendzie.

### Anty-cele (porażka, nawet jeśli „działa”)

- Animacja, która każe czekać: żadna nie blokuje kolejnego kliknięcia, poza modalami nic nie
  zasłania interfejsu, a przejścia trwają krótko (sekcja 4).
- Fajerwerki przy codziennym zaliczeniu albo jakakolwiek nagroda przy „Potknięciu” (potknięcie
  ma być spokojne, bez kary i bez świętowania).
- Ruch u osoby, która ma włączone „Ogranicz ruch”.
- Testy, które przechodzą tylko dzięki `waitForTimeout` albo które losowo padają przez animacje.
- Przesunięcia układu, przez które przycisk „ucieka” spod kursora w trakcie animacji.

## 3. Podejście

Rozważyliśmy trzy:

- **A. Sam CSS + View Transitions API.** Zero zależności, ale animacje wyjścia (zamykanie modala,
  znikanie toastu, zwijanie zaliczonego dnia) wymagają ręcznego trzymania elementu w DOM do końca
  animacji. Łatwo o błędy i rozjazd stanów.
- **B. Motion (`motion`, dawne framer-motion) + `canvas-confetti`.** Motion daje animacje wyjścia
  (`AnimatePresence`), płynne zwijanie i przesuwanie (`layout`, `layoutId`) i globalną obsługę
  „Ogranicz ruch”. `canvas-confetti` rysuje cząsteczki na jednym `<canvas>` (lekko, bez setek divów)
  i umie wystrzelić je z dowolnego punktu ekranu. Koszt: dwie zależności, ok. 40 KB gzip.
- **C. Mieszanka** CSS i Motion. Mniejsza paczka, ale dwa style w kodzie i reguła „kiedy który”,
  której łatwo nie przestrzegać.

**Wybraliśmy B** (decyzja Łukasza): jeden spójny sposób animowania, dobrze znany i prosty do
stosowania według gotowych wzorców. Decyzję zapisujemy jako ADR-022 w `docs/ADR.md`.

Wersje w chwili pisania: `motion` 15.0.1 (peer: React 18/19), `canvas-confetti` 1.9.4,
`@types/canvas-confetti` 1.9.0. Builder bierze najnowsze zgodne.

## 4. Wspólne zasady ruchu (moja propozycja)

Jeden plik z presetami, z którego korzysta cały kod: `client/src/lib/motion.ts`. Komponenty nie
wpisują własnych czasów i krzywych, tylko używają presetów. Dzięki temu całość jest spójna, a
zmiana tempa to jedna linijka.

| Preset | Czas | Użycie |
|---|---|---|
| `fast` | 150 ms | przyciski, wskaźniki, drobne zmiany |
| `base` | 220 ms | wejścia/wyjścia kart, toastów, wpisów, przejścia stron |
| `slow` | 350 ms | modale, zwijanie zaliczonego dnia |
| `spring` | sprężyna bez odbicia (bounce ≈ 0.15) | wskaźnik celu, „podskok” liczby |

- Wejścia: `easeOut`, wyjścia: `easeIn`, krótsze od wejść (ok. 70% czasu).
- Przesunięcia małe (8–16 px), bez obrotów i skalowania powyżej 1.05 poza nagrodami.
- Animujemy tylko `opacity`, `transform` i (przy zwijaniu) wysokość przez `layout`.
- Każdy element, który znika, ma animację wyjścia przez `AnimatePresence`.
- Tokeny opisujemy też w `docs/design/DESIGN_SYSTEM.md` (nowa sekcja „Ruch”) i w
  `client/AGENTS.md` (krótka reguła: „animacje tylko przez Motion i presety z `lib/motion.ts`,
  cząsteczki tylko przez `lib/celebrate.ts`”).

## 5. Nagrody (stopniowanie)

Wszystkie cząsteczki idą przez jeden moduł `client/src/lib/celebrate.ts` (opakowanie na
`canvas-confetti`, kolory z motywu: `accent` #5BD69B, jaśniejsza zieleń, niebieski `support`
#8AB4FF tylko w konfetti 100%). Canvas ma `pointer-events: none` i nie zasłania kliknięć.

| Zdarzenie | Nagroda |
|---|---|
| **Zaliczenie dnia** (seria dzienna, dziś) | mały wybuch ok. 20–30 drobnych zielonych cząsteczek z miejsca klikniętego przycisku, krótki zasięg, gaśnie w < 1 s. Przycisk zmienia się w zielony stan z ptaszkiem (ptaszek wskakuje), a pole notatki (i „Pokaż notatkę kibicom”) wygasza się i zwija, w jego miejsce wsuwa się komunikat „Dzień zapisany…” (szczegóły w 7a). Liczba serii w statystykach celu i w pigułce przełącznika „podskakuje”. |
| **Uzupełnienie zaległego dnia** („Wczoraj”, „Przedwczoraj”) | dokładnie jak Google Tasks: wiersz dnia robi się zielony z ptaszkiem, po ok. 600 ms wygasa i zwija się, a reszta przesuwa się płynnie w górę. Mały wybuch cząsteczek jak wyżej. |
| **+1 w liczniku tygodniowym, wpłata w celu kwotowym** | ten sam mały wybuch z przycisku; pasek postępu płynnie dojeżdża do nowej wartości, liczby podskakują. |
| **Potknięcie** | bez cząsteczek i bez zieleni. Spokojna zmiana stanu (krótki fade), nic więcej. |
| **Kamień milowy** (modal) | modal wjeżdża (sprężyna), średni wybuch cząsteczek zza modala (ok. 60–80 sztuk), bez deszczu konfetti. *Moja propozycja; Łukasz mówił tylko o dniu i całym celu.* |
| **Ukończenie celu 100%** (modal) | pełne konfetti: dwie salwy z boków ekranu z `canvas-confetti`, zastępujące obecne konfetti z CSS (`sg-confetti-*` w `index.css` i `SubtleConfetti` do usunięcia). |
| **Cofnij** (toast) | odwrócenie stanu bez nagrody: zwinięty wiersz wraca, przyciski wracają płynnie. |

Zasada: nagroda odpala się **po potwierdzeniu zapisu przez serwer** (gdy `submitProgress` zwróci
`ok`), nie po samym kliknięciu, żeby nie świętować zapisu, który się nie udał. Pozycję wybuchu
bierzemy z prostokąta klikniętego przycisku zapamiętanego przy kliknięciu (jeśli przycisk zniknął,
ze środka karty).

## 6. Przejścia i animacje wejścia/wyjścia

| Miejsce | Zachowanie |
|---|---|
| Strony Cele ↔ Profil (`AppLayout`) | fade + przesunięcie 8 px w górę przy wejściu, sam fade przy wyjściu, `mode="wait"`. |
| Przełączenie celu (`GoalsPage`, `GoalSwitcher`) | zawartość celu (baner, karty) fade + przesunięcie 12 px w stronę zgodną z kierunkiem (cel dalej na liście → z prawej), `mode="wait"`; wskaźnik wybranej pigułki przesuwa się między pigułkami (`layoutId`). |
| Lista celów | nowo dodany cel wskakuje do przełącznika; zarchiwizowany/usunięty wygasa. |
| Modale (`AddGoalModal`, `CustomAmountModal`, `MilestoneCelebrationModal`) | tło fade; na mobile arkusz wjeżdża z dołu, na desktopie okno skaluje się 0.96 → 1 z fade; animowane wyjście. |
| Toast (`ProgressToast`) | wjazd z dołu + fade, wyjście fade + lekki zjazd; nowy toast zastępuje stary bez nakładania się (`mode="wait"` albo `popLayout`, byle w DOM był najwyżej jeden toast z rolą `status`/`alert`). |
| Historia postępów | nowy wpis wsuwa się na górę, usunięty zwija się (`layout`), „Pokaż więcej” dokłada wpisy z lekkim kaskadowym wejściem (max 5 animowanych). |
| Baner terminu (`DeadlineBanner`) | wjazd i zwinięcie po decyzji. |
| Paski postępu (`ProgressBar`) i liczby (`StatTile`, odznaki w pigułkach) | pasek animuje szerokość (`scaleX` od lewej), liczba przy zmianie robi krótki „podskok” (skala 1 → 1.12 → 1). Bez odliczania cyfra po cyfrze. |
| Przyciski (`Button`, `GoalPill`) | lekkie wciśnięcie (`scale 0.97`) przy kliknięciu. |
| Logowanie → aplikacja | ekran aplikacji pojawia się z fade. |

Treści, które się zamieniają, a mają tę samą etykietę dostępności (np. `aria-label="Wybrany cel"`),
**nigdy** nie mogą być w DOM jednocześnie (stąd `mode="wait"`), bo podwoiłyby elementy dla
czytników ekranu i dla testów.

## 7. „Ogranicz ruch” i testy automatyczne

### Ogranicz ruch

- Przy starcie aplikacji i przy zmianie ustawienia (`matchMedia('(prefers-reduced-motion: reduce)')`)
  ustawiamy `MotionGlobalConfig.skipAnimations = true` (API Motion). Wtedy **wszystkie**
  animacje Motion, także wyjścia, kończą się natychmiast, a elementy znikają z DOM od razu.
- `celebrate.ts` nie strzela cząsteczkami (`disableForReducedMotion: true` w `canvas-confetti`
  plus własny warunek).
- Dla użytkownika z tym ustawieniem aplikacja działa jak dziś: bez ruchu, ale ze wszystkimi
  zmianami stanu (zielony ptaszek, zwinięty wiersz itd. pojawiają się od razu).

### Testy E2E (Playwright)

- W `playwright.config.ts` w `use` dodajemy `reducedMotion: 'reduce'`. Dzięki temu wszystkie
  obecne scenariusze (30 = 15 × mobile/desktop) działają bez animacji i bez zmian w krokach.
  Playwright i tak czeka przed kliknięciem, aż element przestanie się ruszać, ale natychmiastowe
  wyjścia usuwają ryzyko, że znikający modal lub toast zasłoni przycisk albo zdubluje rolę.
- W `playwright.demo.config.ts` projekt `demo` dostaje `reducedMotion: 'no-preference'`, żeby
  pokaz na prezentacji miał pełne animacje.
- Nowy plik `e2e/tests/animacje.spec.ts` z `test.use({ reducedMotion: 'no-preference' })`:
  - zaliczenie dnia: po kliknięciu pojawia się canvas cząsteczek, panel zwija się do
    „Dzień 1 zaliczony”, a canvas po chwili znika;
  - uzupełnienie zaległego dnia: wiersz znika z DOM po animacji;
  - „Potknięcie” nie odpala cząsteczek;
  - otwarcie i zamknięcie modala „Nowy cel” kończy się jego zniknięciem;
  - ten sam scenariusz z `reducedMotion: 'reduce'`: brak canvasu cząsteczek.
  Asercje tylko przez auto-czekające `expect(...)`, **bez** `waitForTimeout`.
- Żeby test mógł sprawdzić cząsteczki, canvas `canvas-confetti` tworzymy sami (jeden
  `<canvas data-testid="sg-celebration-canvas" aria-hidden="true">` w `document.body`, usuwany po
  zakończeniu efektu) i przekazujemy go do `confetti.create(canvas, { resize: true })`.
- `business-journey.spec.ts` z pokazu nie wymaga zmian; jeśli w trybie demo z animacjami
  coś będzie niestabilne, poprawiamy aplikację, a nie dokładamy czekania w teście.
- Testy jednostkowe frontendu dziś nie istnieją; nie dodajemy ich w tym zadaniu.

## 7a. Ustalenia po przeglądzie projektu (moje decyzje)

1. **Struktura stanu „zaliczone” się nie zmienia.** Dziś po zaliczeniu oba przyciski zostają
   (wyłączone), główny ma napis „Dzień N zaliczony”, pole notatki znika, a pojawia się komunikat
   „Dzień zapisany. Wróć jutro…”. Animujemy dokładnie to przejście: główny przycisk zmienia kolor
   na zielony z wskakującym ptaszkiem, pole notatki wygasza się i zwija (`AnimatePresence` +
   `layout`), komunikat wsuwa się. Nie zmieniamy tekstów, ról ani nazw przycisków, więc kroki
   testów E2E (`Dzień 1 zaliczony` jako wyłączony przycisk, wyłączone „Potknięcie”) zostają.
2. **Animacja tylko przy przejściu.** Po odświeżeniu strony stan „zaliczone” pokazuje się od razu,
   bez animacji (`initial={false}` tam, gdzie trzeba). Przy „Potknięciu” to samo przejście, ale
   bez zieleni, ptaszka i cząsteczek.
3. **Zaległe dni („Wczoraj”, „Przedwczoraj”).** Po potwierdzeniu zapisu wiersz zostaje lokalnie
   jeszcze ok. 600 ms w zielonym stanie z ptaszkiem, z **wyłączonymi** przyciskami, potem się
   zwija. Przy „Ogranicz ruch” (a więc i w testach E2E) nie ma tego przytrzymania: wiersz znika od
   razu. Przytrzymanie realizujemy timerem, więc warunek na „Ogranicz ruch” jest jawnie w kodzie
   (wspólny hook `usePrefersReducedMotion` w `lib/motion.ts`), a nie tylko w Motion.
4. Numer ADR: **ADR-022**.

## 8. Ograniczenia

- TypeScript strict, bez `any`; `npm run typecheck`, `npm run lint` i cały Playwright muszą
  przechodzić.
- Tylko tokeny kolorów z motywu (`client/src/index.css`), żadnych gradientów i cieni (reguły z
  `client/AGENTS.md`); kolory cząsteczek pobieramy z tokenów, nie wpisujemy ręcznie w komponentach.
- Bez zmian tekstów, etykiet ARIA i nazw przycisków, na których opierają się testy E2E.
- Modale zostają na obecnym `<dialog open>` z własnym zarządzaniem fokusem; animujemy ich
  zawartość i tło, a `AnimatePresence` obejmuje `<dialog>` z zewnątrz.
- Wszystko w `client/` jest wspólnym kodem z osobą robiącą frontend, więc zmiany idą małymi
  commitami na branchu `feature/animacje` i przez PR.

## 9. Co zostawiamy wykonawcy

- Dokładne liczby cząsteczek, prędkość, rozrzut i grawitacja (w granicach z sekcji 5), byle mały
  wybuch był mały, a całość wyglądała spójnie na mobile i desktopie.
- Czy wskaźnik pigułki to `layoutId` na tle czy na obramowaniu; czy „podskok” liczby to osobny
  komponent `AnimatedNumber`, czy wariant w `StatTile`.
- Podział na commity i kolejność prac (plan to rozpisze).
- Jeśli któraś animacja okaże się technicznie kłopotliwa (np. `layout` w siatce na desktopie),
  można ją uprościć do samego fade, zapisując to w opisie PR.
