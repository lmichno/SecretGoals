# US03: Aktualizowanie postępów (backend) – projekt

Data: 2026-12-03 · Status: do akceptacji · Zakres: backend + dokumentacja (frontend robimy osobno,
na podstawie kontraktu API z tego projektu)

## 1. Po co i dla kogo

US03: „Jako użytkownik realizujący cel chcę aktualizować swoje postępy, aby monitorować osiągnięcia i
utrzymać motywację”. Scenariusz 1: zapis postępu i odświeżony widok celu. Scenariusz 2: komentarz
(notatka) do postępu zapisany razem z nim i widoczny w widoku celu.

Najważniejsze dla nas jest to, żeby po wdrożeniu korzystanie z tego było **szybkie, wyrozumiałe i
nagradzające**, a nie było kolejnym formularzem. Konkretnie:

- zapis dzisiejszego postępu to jedno kliknięcie, notatka jest opcjonalna,
- jedna zapomniana wieczorna aktualizacja nie kasuje miesiąca pracy,
- pomyłkę da się cofnąć od razu i później,
- sukces (kamień milowy, 100%) jest świętowany, a społeczność widzi postęp bez tego, żeby
  użytkownik musiał coś „postować”,
- anonimowość jest nienaruszona: nic, co napisał użytkownik, nie trafia publicznie bez jego decyzji.

### Cele

- Zapis postępu dla trzech typów celu (seria dzienna, cel kwotowy, licznik tygodniowy).
- Uzupełnianie zapomnianych dni (maks. 2 dni wstecz), cofanie i usuwanie wpisów.
- Statystyki celu liczone przez serwer i zwracane z każdym celem.
- Automatyczne kamienie milowe i ukończenie celu kwotowego, z informacją dla frontendu, że ma
  pokazać świętowanie.
- Postęp celu publicznego widoczny w Społeczności bez dodatkowej decyzji (zgoda raz, przy wyborze
  „Publiczny”); notatki tylko po świadomym „Pokaż notatkę kibicom”.
- Obsługa minionego terminu: przedłużenie, zakończenie albo archiwizacja celu.

### Poza zakresem

- Frontend US03 (osobne zadanie; ten projekt daje mu kontrakt API i dane demo).
- Czytanie feedu, sortowanie i wygląd kart w Społeczności (US04), „Wspieram” (US05). US03 tylko
  tworzy posty, które te historie pokażą.
- Zmiana widoczności celu (publiczny ↔ prywatny), edycja treści wpisu, przypomnienia i powiadomienia
  push.

### Czego chcemy uniknąć (porażka, nawet jeśli „działa”)

- Seria kasowana przez jeden dzień bez otwarcia aplikacji.
- Czerwone „Nie udało się” po terminie.
- Notatka użytkownika, która trafia do feedu bez jego wiedzy.
- Feed zalany wpisami „Anon zaliczył dzień 13”.
- Liczby na dwóch ekranach, które się różnią (np. seria w przełączniku i na karcie).

## 2. Jak to działa z perspektywy użytkownika

### Seria dzienna (np. „Zero nikotyny”)

- „Zaliczone na dziś” zapisuje dzisiejszy dzień. Drugi zapis tego samego dnia jest odrzucany
  (przycisk w UI i tak jest wtedy nieaktywny).
- „Potknięcie” też jest wpisem dnia: zeruje bieżącą serię i zostaje w historii. Następny zaliczony
  dzień zaczyna serię od 1.
- Zapomniany dzień: jeśli wczoraj lub przedwczoraj nie ma wpisu, serwer zwraca te dni jako „do
  uzupełnienia”, a UI pyta „Wczoraj nie zaznaczyłeś. Było zaliczone?”. Do czasu uzupełnienia seria
  nadal jest pokazywana jako trwająca.
- Dzień starszy niż 2 dni bez wpisu nie da się już uzupełnić i przerywa serię („po 3 dniach seria
  się kończy”). Licznik wraca do 0, ale „najdłuższa seria” i cała historia zostają.
- Dzień liczymy po czasie polskim (Europe/Warsaw), tak jak termin celu w US02.

### Cel kwotowy (np. „Spłacić kartę, 8 000 zł”)

- „+100 zł”, „+500 zł”, „Inna kwota” zapisują wpłatę (kwota > 0, do 10 mln zł, zaokrąglana do
  groszy, jak `targetValue` w US02). Wpłaty można przebić ponad cel.
- Po osiągnięciu 100% cel sam przechodzi w status „ukończony” (zwalnia miejsce w limicie 5
  aktywnych). Serwer zgłasza to frontendowi jako zdarzenie, a UI pokazuje konfetti, gratulacje,
  propozycję nowego celu („taki sam” albo „ambitniejszy”, formularz wypełniony z wyprzedzeniem) i
  pole „Pochwal się społeczności”.

### Licznik tygodniowy (np. „Bieganie 3× w tygodniu”)

- Tydzień trwa od poniedziałku do niedzieli (czas polski). „+1” zapisuje trening, „−” cofa ostatni
  trening z bieżącego tygodnia (to zwykłe usunięcie wpisu).
- Przebicie celu (4/3) jest w porządku. Nowy tydzień startuje od 0, bez kary za środę bez treningu.
- Seria liczy się w tygodniach: „5 tygodni z rzędu z celem”. Bieżący tydzień nie przerywa serii,
  dopóki się nie skończy.

### Pomyłki

- Po każdym zapisie UI pokazuje „Zapisano · Cofnij”. Cofnięcie usuwa wpis **razem ze wszystkim, co z
  niego wynikło**: meldunkiem w feedzie, postem kamienia milowego i ukończeniem celu (cel wraca do
  aktywnych).
- Ten sam mechanizm działa z historii celu, więc pomyłkę zauważoną następnego dnia też da się
  usunąć.

### Notatka (scenariusz 2)

- Każdy wpis może mieć notatkę (do 500 znaków). Domyślnie jest prywatna i widać ją w historii celu.
- Przełącznik „Pokaż notatkę kibicom” (domyślnie wyłączony, dostępny tylko dla celu publicznego)
  tworzy z niej meldunek w Społeczności.

### Społeczność: zgoda raz, przy tworzeniu celu

- Opis opcji „Publiczny” w formularzu celu mówi: „Inni zobaczą Twój alias i postęp. Notatki tylko,
  jeśli zechcesz.” To jest jedyna zgoda; potem nikt nie musi niczego „postować”.
- Zwykły zapis postępu **nie tworzy osobnego posta**. Post celu (istniejący od US02) pokazuje
  aktualne statystyki, liczone przy odczycie feedu (US04).
- **Kamień milowy celu publicznego tworzy post automatycznie** (treść generowana, np. „21 dni bez
  przerwy”, bez tekstu użytkownika, więc bez ryzyka dla anonimowości). W tym momencie UI mocno
  podsuwa pole „Pochwal się społeczności”; to, co użytkownik wpisze, dokleja się do **tego samego**
  posta (bez duplikatu).
- Cel prywatny: nic nie wychodzi poza konto. Kamienie milowe i 100% są świętowane tylko u
  użytkownika, bez postów.
- W widoku własnego celu użytkownik widzi liczbę kibiców („14 osób Ci kibicuje”) – to jego nagroda,
  bez wchodzenia do feedu. Dopóki nie ma US05, liczba wynosi 0.

### Progi kamieni milowych

| Typ celu           | Progi                                       |
| :----------------- | :------------------------------------------ |
| Seria dzienna      | 7, 21, 30, 60, 100 dni serii                |
| Cel kwotowy        | 25%, 50%, 75%, 100% (100% = ukończenie)     |
| Licznik tygodniowy | 4 i 12 tygodni z rzędu z celem              |

Próg „wpada” wpisem, który go przekroczył (także wpisem uzupełnionym wstecz). Po potknięciu i
ponownym dojściu do 7 dni kamień milowy pojawia się znowu: dla osoby wychodzącej z nałogu to
prawdziwe osiągnięcie.

### Po terminie

Gdy minął termin celu aktywnego (a cel kwotowy nie doszedł do 100%), serwer oznacza to w
statystykach, a UI przy następnym wejściu spokojnie pyta: **przedłużyć termin, uznać za zakończony
czy zarchiwizować**. Nigdy automatycznie nie oznaczamy celu jako porażki. Do czasu decyzji cel działa
normalnie.

## 3. Podejście

Rozważaliśmy też trzymanie liczników (seria, suma wpłat) w tabeli celu oraz osobny post w feedzie
dla każdego kliknięcia. Wybraliśmy jedno podejście, zgodne z ADR-011:

- **Historia wpisów jest jedynym źródłem prawdy.** Serię, sumę, licznik tygodnia, progi i „dni do
  uzupełnienia” liczy jedna czysta funkcja (wpisy celu + „dziś”), zwracana z każdym obiektem celu.
  Cofnięcie i uzupełnianie dni działają wtedy same, bez naprawiania liczników.
- **Wpis pamięta dzień, którego dotyczy**, a nie tylko moment kliknięcia, oraz swój rodzaj.
- **Posty powstają w serwisie, w tej samej transakcji co wpis**, i są powiązane z wpisem, który je
  wywołał, więc usunięcie wpisu usuwa je kaskadowo.
- **Odpowiedź na zapis zawiera zaktualizowany cel ze statystykami i listę zdarzeń** (kamień milowy,
  ukończenie), więc frontend odświeża widok i pokazuje świętowanie bez dodatkowych zapytań.

## 4. Zmiany w danych

`ProgressEntry` dostaje dwa pola (migracja `prisma migrate dev`, ADR-010; bez nowych tabel):

- `day` – dzień, którego dotyczy wpis (sam dzień, zapisany jako północ UTC, jak `targetDate`),
- `kind` – `done` | `slip` (seria dzienna), `deposit` (kwotowy, `value` = kwota w zł), `session`
  (tygodniowy).

`Post` dostaje pole `milestone` (np. `streak_21`, `amount_50`, `weeks_4`, `completed`) dla postów
typu `milestone`. Post kamienia milowego wskazuje też `goalId` i `progressEntryId` wpisu, który go
wywołał; `content` to opcjonalny tekst „Pochwal się”. Indeks na `ProgressEntry(goalId, day)`.

`Goal` dostaje pole `completedReason` (`target` | `manual` | null): czy cel ukończył się sam po
dojściu do 100%, czy użytkownik zakończył go ręcznie. Od tego zależy, czy usunięcie wpisu może cel
otworzyć ponownie (sekcja 7a).

Reguły (jeden wpis dziennie w serii dziennej itd.) pilnuje serwis w transakcji, nie ograniczenie w
bazie, bo licznik tygodniowy dopuszcza kilka wpisów dziennie.

## 5. Co udostępnia API (opis, bez nazw technicznych)

Szczegóły ścieżek i pól ustali kontrakt `docs/api/progress.md`, pisany razem z kodem.

1. **Zapis postępu** dla mojego aktywnego celu: rodzaj (zależny od typu celu), kwota (tylko
   kwotowy), dzień (domyślnie dziś, maks. 2 dni wstecz, nie w przyszłości), notatka, „pokaż
   kibicom”. Odpowiedź: wpis, cel ze statystykami, zdarzenia.
2. **Usunięcie wpisu** (Cofnij, „−”, historia). Odpowiedź: cel ze statystykami po zmianie.
3. **Historia celu**: wpisy od najnowszych z notatkami, stronicowana kursorem (ADR-006).
4. **Tekst „Pochwal się”** dla posta mojego kamienia milowego (ustawienie albo zmiana).
5. **Decyzja po terminie**: nowy termin (te same reguły co w US02), status „ukończony” albo
   „zarchiwizowany”.
6. **Cele (US02) zwracają statystyki**: lista i pojedynczy cel dostają ten sam blok statystyk.

Statystyki w obiekcie celu: bieżąca i najdłuższa seria (dni albo tygodnie), suma wpłat i procent,
liczba treningów w tym tygodniu, czy dziś już zapisano, dni do uzupełnienia, następny próg kamienia
milowego, czy minął termin, liczba kibiców.

Błędy (format z ADR-006): `400` z polami (np. „Podaj kwotę większą od 0 zł”, „Ten dzień jest już za
daleko, żeby go uzupełnić”), `404` dla cudzego lub nieistniejącego celu i wpisu, `409` „Ten dzień
jest już zapisany” oraz „Ten cel jest już zakończony” (wpis do celu nieaktywnego).

## 6. Wpływ na gotowe historie i dokumentację

| Miejsce | Zmiana |
| :------ | :----- |
| US01 | Bez zmian. |
| US02 backend | Obiekt celu ze statystykami (lista i szczegół); decyzja po terminie (termin, status). Limit 5 aktywnych bez zmian; cofnięcie ukończenia może chwilowo dać 6 aktywnych (świadomie nie blokujemy cofnięcia). |
| US02 frontend | Nowy opis opcji „Publiczny” (sekcja 2). Karta „Jak dziś idzie?” przestaje być atrapą w ramach frontendu US03. |
| `user_stories.md` | Treść US03 bez zmian, nadal pasuje. |
| `docs/ADR.md` | Nowa decyzja ADR-019 „Reguły postępu, serii i kamieni milowych” (sekcje 2–4). ADR-011: tabela typów postów (meldunek tylko z notatki pokazanej kibicom, kamień milowy z progami z ADR-019), nowe pola. |
| `docs/api` | Nowy `progress.md`; w `goals.md` blok statystyk i decyzja po terminie. |
| `docs/diagramy_danych/ERD.md` | Nowe pola `day`, `kind`, `milestone`; `ProgressEntry` „w kodzie”. DFD bez zmian (procesy 3 i 4 już opisują US03). |
| `docs/testy/PLAN_TESTOW.md` | Sekcja US03: testy jednostkowe liczenia statystyk (seria, uzupełnianie, potknięcie, tygodnie, progi, strefa czasowa) i testy API (zapis, 409, cofnięcie z kaskadą, cudzy cel). |
| `server/prisma/seed.ts` | Konto demo z historią: seria dzienna 18 dni z jednym dniem do uzupełnienia, cel kwotowy 3 200 / 8 000 zł, licznik tygodniowy z kilkoma tygodniami. Daty liczone od dnia uruchomienia seeda. |
| Prototyp (Flow 4) | Opcjonalnie, nie blokuje backendu: meldunek domyślnie wyłączony i przemianowany, Cofnij, uzupełnianie dni, ekran 100%, pytanie po terminie. |

## 7. Decyzje

Ustalone przez Łukasza (2026-12-03): uzupełnianie zapomnianych dni i koniec serii po 3 dniach;
„Cofnij” po zapisie; świętowanie i propozycje przy 100%; meldunek domyślnie wyłączony; spokojne
pytanie po terminie; licznik tygodniowy jak w sekcji 2; zgoda raz przy „Publiczny”, automatyczny
postęp i kamienie milowe dla celów publicznych, mocne „Pochwal się społeczności” przy kamieniu
milowym; jedno podejście (sekcja 3).

Nasze propozycje przyjęte w rozmowie: czas polski, uzupełnianie 2 dni wstecz, progi kamieni
milowych, zwykły zapis bez osobnego posta, seed z historią.

## 7a. Doprecyzowania po przeglądzie projektu

Przed planem projekt przeczytał recenzent pod kątem miejsc, w których budujący musiałby zgadywać.
Poniższe rozstrzygnęliśmy sami, zgodnie z zasadami z sekcji 1–2:

1. **Seria z dniem do uzupełnienia.** Dni 1–6 zaliczone, wczoraj pusto, dziś zaliczone: UI pokazuje
   serię 7 z dopiskiem „uzupełnij wczoraj” (puste dni w oknie uzupełniania nie przerywają serii, ale
   też się do niej nie liczą). Gdy dzień wypadnie z okna, seria to tylko dni po luce (tu 1), a stara
   seria zostaje w „najdłuższej serii”.
2. **Kamienie milowe liczymy tylko z potwierdzonych, ciągłych dni**, bez luk. W przykładzie wyżej
   próg 7 nie wpada dziś, tylko w chwili uzupełnienia wczoraj (post wiąże się z tym wpisem). Gdy
   uzupełnienie łączy dwie serie (10 + 1 + 12 = 23), wpadają tylko progi większe od dłuższej z
   łączonych serii (tu 21), więc nie ma drugiego „7 dni”.
3. **Powtórki kamieni milowych.** Seria dzienna: raz na serię (po potknięciu można zdobyć je
   znowu). Cel kwotowy i licznik tygodniowy: każdy próg raz na cel; jeśli post progu już istnieje,
   nie tworzymy drugiego.
4. **Ukończenie i cofanie.** Cel kwotowy ukończony automatycznie (`completedReason = target`) wraca do
   aktywnych, gdy po usunięciu dowolnego wpisu suma spadnie poniżej celu; jego post „ukończony”
   znika razem z wpisem, który go wywołał, albo jest usuwany przy ponownym otwarciu. Cel zakończony
   ręcznie (`manual`) nigdy nie otwiera się sam. Wpisy celu ukończonego można usuwać, celu
   zarchiwizowanego nie (`409`).
5. **Jeden post na jeden wpis.** Gdy wpis z notatką „pokaż kibicom” przekracza też próg, powstaje
   jeden post kamienia milowego, a notatka staje się jego tekstem (można go potem zmienić w „Pochwal
   się”). Tekst „Pochwal się” można dodać także do posta „ukończony”.
6. **Ręczne zakończenie** (decyzja po terminie albo w dowolnym momencie dla celu aktywnego) tylko
   zmienia status: bez posta „ukończony” i bez świętowania, bo cel mógł nie dojść do 100%, a feed nie
   może mówić nieprawdy. Archiwizacja działa tak samo. Przedłużenie terminu ma reguły z US02.

## 8. Do ustalenia przy implementacji

Nazwy ścieżek i pól, kształt odpowiedzi, podział na pliki (zgodnie z ADR-005: routes → controllers →
services, czyste reguły w `server/src/domain`), sposób wstrzyknięcia „dziś” do testów, limit
stronicowania historii.
