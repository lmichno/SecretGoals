// Treści oficjalnego konta Secret Goals (ADR-027). To jest jedyne miejsce, w którym dodajemy i
// poprawiamy poradniki: po starcie serwera trafiają stąd do bazy (officialContentService.ts).
// Jak dodać poradnik ze zdjęciem albo rolką: docs/poradniki.md.
import type { GoalCategory } from '../domain/goalRules.js'

export interface GuideMedia {
  /** Plik to client/public/media/guides/<slug>.webp (dla rolki plakat) i <slug>.mp4 (rolka) */
  kind: 'image' | 'video'
  alt: string
  /** Pochodzenie materiału widoczne przy wpisie, np. "obraz AI" */
  credit?: string
}

export interface OfficialGuide {
  /** Stały klucz. Po publikacji nie zmieniaj, bo powstanie drugi wpis bez komentarzy i wsparć. */
  slug: string
  /** null = poradnik ogólny, dla każdego celu */
  category: GoalCategory | null
  title: string
  body: string
  /** Data w feedzie. Wpis z przyszłą datą pojawi się przy pierwszym starcie serwera po tej dacie. */
  publishedAt: string
  media?: GuideMedia
}

const AI_IMAGE = 'obraz AI'
const AI_VIDEO = 'wideo AI'

export const OFFICIAL_GUIDES: readonly OfficialGuide[] = [
  // --- Ogólne ---
  {
    slug: 'cel-ktory-da-sie-odhaczyc',
    category: null,
    title: 'Cel, który da się odhaczyć',
    body: [
      '„Będę zdrowiej żyć” trudno zaliczyć. „Spacer 20 minut po obiedzie” już tak.',
      '1. Zapisz czynność, a nie efekt: co dokładnie robisz.',
      '2. Dodaj porę albo miejsce.',
      '3. Zmniejsz ją tak, żeby wyszła także w gorszy dzień.',
      '4. Po dwóch tygodniach sprawdź, czy chcesz podnieść poprzeczkę.',
    ].join('\n'),
    publishedAt: '2026-12-27T08:00:00Z',
    media: {
      kind: 'image',
      alt: 'Buty do chodzenia i kurtka na wieszaku przy otwartych drzwiach mieszkania.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'potkniecie-to-nie-zero',
    category: null,
    title: 'Potknięcie i co dalej',
    body: [
      'Licznik serii rusza od nowa, ale historia i najdłuższa seria zostają. Umiesz już to robić.',
      '1. Zapisz potknięcie bez tłumaczenia się.',
      '2. Dopisz jedno zdanie: co było tuż przed nim.',
      '3. Jutro zrób najmniejszą wersję nawyku. Nie nadrabiaj podwójnie.',
    ].join('\n'),
    publishedAt: '2026-12-26T17:00:00Z',
    media: {
      kind: 'video',
      alt: 'Animacja: siatka dni z zielonymi znaczkami, jeden dzień z kreską i kolejne znów zaliczone.',
    },
  },
  {
    slug: 'plan-jesli-to',
    category: null,
    title: 'Plan „jeśli, to” na trudny moment',
    body: [
      'Motywacja bywa różna, dlatego decyzję lepiej podjąć wcześniej.',
      '1. Wypisz trzy sytuacje, w których zwykle odpuszczasz.',
      '2. Do każdej dopisz gotową reakcję: „Jeśli wrócę po 20, to zrobię tylko rozgrzewkę”.',
      '3. Trzymaj listę tam, gdzie ją zobaczysz, na przykład w opisie celu.',
    ].join('\n'),
    publishedAt: '2026-12-23T08:00:00Z',
    media: {
      kind: 'image',
      alt: 'Rozłożona mata do ćwiczeń przed kanapą, na której leżą rzucona kurtka i torba.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'oddech-4-6',
    category: null,
    title: 'Oddech 4–6 na napięcie',
    body: [
      'Dłuższy wydech pomaga się uspokoić, gdy masz ochotę rzucić wszystko albo sięgnąć po stary nawyk.',
      'Wdech nosem przez 4 sekundy, wydech ustami przez 6. Powtórz 6 razy, to minuta.',
      'Jeśli kręci Ci się w głowie, wróć do zwykłego oddechu.',
    ].join('\n'),
    publishedAt: '2026-12-24T09:00:00Z',
    media: {
      kind: 'video',
      alt: 'Animacja: niebieskie koło rośnie przez 4 sekundy wdechu i maleje przez 6 sekund wydechu.',
    },
  },
  {
    slug: 'ile-trwa-wyrobienie-nawyku',
    category: null,
    title: '21 dni to mit',
    body: [
      'W badaniu z University College London nawyk utrwalał się średnio po 66 dniach, a u różnych osób trwało to od 18 do 254 dni.',
      'Jeśli po trzech tygodniach nadal musisz się pilnować, wszystko jest w porządku.',
      '1. Planuj w miesiącach, nie w dniach.',
      '2. Trzymaj stałą porę i miejsce.',
      '3. Prosty nawyk utrwali się szybciej niż złożony.',
    ].join('\n'),
    publishedAt: '2026-12-19T09:00:00Z',
    media: {
      kind: 'image',
      alt: 'Ścieżka wydeptana w trawie między blokami w pochmurny poranek.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'gdy-potrzebujesz-wsparcia',
    category: null,
    title: 'Kiedy aplikacja to za mało',
    body: [
      'Jeśli jest Ci bardzo ciężko, porozmawiaj z człowiekiem. Te numery są bezpłatne i całodobowe:',
      '116 123: dorośli w kryzysie emocjonalnym',
      '116 111: dzieci i młodzież',
      '800 70 2222: Centrum Wsparcia dla dorosłych',
      'Gdy zagrożone jest życie lub zdrowie, dzwoń pod 112.',
    ].join('\n'),
    publishedAt: '2026-12-15T09:00:00Z',
    media: {
      kind: 'image',
      alt: 'Dwa kubki i koc na stoliku na balkonie o zmierzchu, w tle świecą okna bloków.',
      credit: AI_IMAGE,
    },
  },

  // --- Nałogi ---
  {
    slug: 'glod-nikotynowy-10-minut',
    category: 'nalog',
    title: 'Głód nikotynowy: przeczekaj 10 minut',
    body: [
      'Pojedyncza fala głodu zwykle słabnie po kilku minutach. Zajmij na ten czas ręce i usta.',
      '1. Nalej szklankę wody i pij małymi łykami.',
      '2. Zmień miejsce: okno, balkon bez popielniczki, inny pokój.',
      '3. Po 10 minutach zdecyduj jeszcze raz.',
    ].join('\n'),
    publishedAt: '2026-12-27T07:00:00Z',
    media: {
      kind: 'video',
      alt: 'Ktoś nalewa wodę do szklanki, pije powoli przy oknie w deszczowy wieczór i odstawia szklankę.',
      credit: AI_VIDEO,
    },
  },
  {
    slug: 'pierwsze-dni-bez-papierosa',
    category: 'nalog',
    title: 'Pierwsze dni bez papierosa',
    body: [
      'Najtrudniejszych jest zwykle kilka pierwszych dni. Potem objawy słabną przez 2–4 tygodnie.',
      '1. Dzień wcześniej wyrzuć papierosy, zapalniczki i popielniczki.',
      '2. Zmień poranek: kawa w innym miejscu albo herbata.',
      '3. Zapytaj lekarza lub farmaceutę o plastry, gumy albo leki. Zwiększają szansę na sukces.',
      '4. Zadzwoń do Poradni Pomocy Palącym: 801 108 108.',
    ].join('\n'),
    publishedAt: '2026-12-22T08:00:00Z',
    media: {
      kind: 'image',
      alt: 'Kuchnia rano: umyte naczynia na suszarce, uchylone okno i miska mandarynek.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'wieczor-bez-alkoholu',
    category: 'nalog',
    title: 'Wieczór bez alkoholu',
    body: [
      '1. Weź napój bezalkoholowy od razu po wejściu. Pełna szklanka kończy większość pytań.',
      '2. Przygotuj jedno zdanie: „Dzisiaj nie piję, mam jutro plany”. Nie musisz nic wyjaśniać.',
      '3. Ustal godzinę wyjścia i sposób powrotu.',
      'Jeśli pijesz codziennie i dużo, nie odstawiaj alkoholu z dnia na dzień bez rozmowy z lekarzem. Nagłe odstawienie bywa niebezpieczne.',
    ].join('\n'),
    publishedAt: '2026-12-20T16:00:00Z',
    media: {
      kind: 'image',
      alt: 'Szklanka wody z lodem i cytryną oraz miska precelków na stole, w tle lampa i kurtka na krześle.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'mniej-scrollowania',
    category: 'nalog',
    title: 'Mniej scrollowania wieczorem',
    body: [
      '1. Wyznacz telefonowi miejsce, na przykład miskę przy drzwiach. Po 21 tam leży.',
      '2. Wyloguj się z aplikacji, która wciąga najbardziej. Dodatkowy krok daje chwilę na decyzję.',
      '3. Przygotuj zamiennik: książkę, puzzle, prysznic, telefon do kogoś bliskiego.',
    ].join('\n'),
    publishedAt: '2026-12-17T17:00:00Z',
    media: {
      kind: 'image',
      alt: 'Telefon ekranem w dół i klucze w misce na szafce w przedpokoju.',
      credit: AI_IMAGE,
    },
  },

  // --- Finanse ---
  {
    slug: 'zasada-48-godzin',
    category: 'finanse',
    title: 'Zasada 48 godzin przy zakupach',
    body: [
      '1. Dodaj rzecz do koszyka i zamknij kartę na dwa dni.',
      '2. Po 48 godzinach zapytaj siebie, czy nadal tego chcesz.',
      '3. Kwotę, która została w portfelu, od razu przelej na ratę albo oszczędności i zapisz jako wpłatę.',
    ].join('\n'),
    publishedAt: '2026-12-26T09:00:00Z',
    media: {
      kind: 'video',
      alt: 'Animacja: metka z ceną 249 zł, zegar odliczający 48 godzin i ta sama kwota wpłacona na cel.',
    },
  },
  {
    slug: 'kula-sniezna',
    category: 'finanse',
    title: 'Kula śnieżna: spłata kilku długów',
    body: [
      '1. Wypisz długi od najmniejszego do największego.',
      '2. We wszystkich płać ratę minimalną, a każdą nadwyżkę kieruj w najmniejszy.',
      '3. Gdy zniknie, dołóż całą jego ratę do następnego.',
      'Wolisz zapłacić mniej odsetek? Zacznij od długu z najwyższym oprocentowaniem (metoda lawiny).',
      'Gdy rat nie da się udźwignąć, skorzystaj z nieodpłatnej pomocy prawnej w swoim powiecie.',
    ].join('\n'),
    publishedAt: '2026-12-21T09:00:00Z',
    media: {
      kind: 'video',
      alt: 'Animacja: trzy długi spłacane po kolei, rata rośnie ze 100 do 250 i 450 zł.',
    },
  },
  {
    slug: 'poduszka-finansowa',
    category: 'finanse',
    title: 'Poduszka finansowa od 20 zł',
    body: [
      '1. Załóż osobne konto oszczędnościowe, bez karty.',
      '2. Ustaw stały przelew na dzień po wypłacie. Nawet 20 zł.',
      '3. Pierwszy próg to 1000 zł na nagłe wydatki.',
      '4. Potem celuj w trzy miesiące podstawowych kosztów.',
    ].join('\n'),
    publishedAt: '2026-12-16T09:00:00Z',
    media: {
      kind: 'image',
      alt: 'Słoik z monetami na parapecie, za mokrą szybą świecą okna bloku.',
      credit: AI_IMAGE,
    },
  },

  // --- Sport ---
  {
    slug: 'dwie-minuty-na-start',
    category: 'sport',
    title: 'Dwie minuty na start',
    body: [
      'Najtrudniejsze jest wyjście z domu, więc umów się ze sobą tylko na to.',
      '1. Wieczorem połóż buty i strój przy drzwiach.',
      '2. Rano ubierz się i wyjdź na 2 minuty.',
      '3. Potem możesz wrócić bez wyrzutów sumienia. Jutro znowu.',
    ].join('\n'),
    publishedAt: '2026-12-25T09:00:00Z',
    media: {
      kind: 'video',
      alt: 'Ktoś wiąże buty do biegania, wychodzi z kamienicy i biegnie pustą ulicą o świcie.',
      credit: AI_VIDEO,
    },
  },
  {
    slug: 'bieganie-od-zera',
    category: 'sport',
    title: 'Bieganie od zera',
    body: [
      '1. Trzy razy w tygodniu: 1 minuta truchtu, 2 minuty marszu, 8 powtórzeń.',
      '2. Biegnij w tempie, w którym możesz rozmawiać.',
      '3. Co tydzień wydłuż trucht o pół minuty albo zostań na tym samym poziomie.',
      '4. Ból stawu to sygnał do przerwy. Zmęczone mięśnie są normalne.',
      'Przy chorobie serca lub długiej przerwie od ruchu zapytaj najpierw lekarza.',
    ].join('\n'),
    publishedAt: '2026-12-18T08:00:00Z',
    media: {
      kind: 'image',
      alt: 'Pusta alejka w parku w jesiennej mgle, między drzewami przebija się słońce.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'pierwszy-miesiac-na-silowni',
    category: 'sport',
    title: 'Pierwszy miesiąc na siłowni',
    body: [
      '1. Dwa treningi całego ciała w tygodniu wystarczą.',
      '2. Pięć ruchów: przysiad, wyciskanie, wiosłowanie, martwy ciąg z lekkim ciężarem, plank.',
      '3. Po 2–3 serie. Kończ, gdy czujesz, że zostały Ci jeszcze 2–3 powtórzenia.',
      '4. Zapisuj ciężary. Dokładaj dopiero, gdy technika jest pewna.',
    ].join('\n'),
    publishedAt: '2026-12-14T08:00:00Z',
    media: {
      kind: 'image',
      alt: 'Dwa lekkie hantle na podłodze siłowni przy ławce z przewieszonym ręcznikiem.',
      credit: AI_IMAGE,
    },
  },

  // --- Zdrowie ---
  {
    slug: 'stala-pora-wstawania',
    category: 'zdrowie',
    title: 'Lepszy sen zaczyna się rano',
    body: [
      '1. Wstawaj o stałej porze, także w weekend (różnica do godziny).',
      '2. Zaraz po wstaniu odsłoń okno albo wyjdź na światło.',
      '3. Ostatnia kawa najpóźniej 8 godzin przed snem.',
      '4. Telefon ładuj poza sypialnią.',
      'Większość dorosłych potrzebuje co najmniej 7 godzin. Jeśli źle śpisz od miesięcy, porozmawiaj z lekarzem.',
    ].join('\n'),
    publishedAt: '2026-12-23T18:00:00Z',
    media: {
      kind: 'image',
      alt: 'Niepościelone łóżko rano, zasłona odsunięta do połowy i słońce na poduszce.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'wiecej-warzyw-bez-diety',
    category: 'zdrowie',
    title: 'Więcej warzyw bez diety',
    body: [
      'WHO zaleca co najmniej 400 g warzyw i owoców dziennie, czyli około pięciu porcji.',
      '1. Dołóż jedną porcję do posiłku, który już jesz. Niczego nie zabieraj.',
      '2. Raz w tygodniu upiecz blachę warzyw na trzy dni.',
      '3. Mrożonki też się liczą.',
    ].join('\n'),
    publishedAt: '2026-12-18T17:00:00Z',
    media: {
      kind: 'image',
      alt: 'Blacha pieczonych marchewek, buraków, papryki i cebuli na kuchence.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'ruch-przy-biurku',
    category: 'zdrowie',
    title: 'Ruch w dniu przy biurku',
    body: [
      '1. Rozmowy telefoniczne prowadź na stojąco albo w marszu.',
      '2. Co godzinę wstań na 2 minuty. Mała szklanka wody sama o tym przypomni.',
      '3. Wysiądź przystanek wcześniej.',
      'WHO zaleca dorosłym 150–300 minut umiarkowanego ruchu w tygodniu. Każda minuta się liczy.',
    ].join('\n'),
    publishedAt: '2026-12-15T17:00:00Z',
    media: {
      kind: 'image',
      alt: 'Biurko przy oknie z laptopem i szklankami wody, obok odsunięte puste krzesło.',
      credit: AI_IMAGE,
    },
  },

  // --- Kariera i nauka ---
  {
    slug: 'jedno-zadanie-25-minut',
    category: 'kariera',
    title: '25 minut na jedno zadanie',
    body: [
      '1. Zapisz na kartce jedno zadanie. Konkretne: „strony 12–18”, a nie „uczyć się”.',
      '2. Telefon połóż w innym pokoju.',
      '3. Pracuj 25 minut, potem 5 minut przerwy bez ekranu.',
      '4. Po czterech rundach zrób dłuższą przerwę.',
    ].join('\n'),
    publishedAt: '2026-12-24T16:00:00Z',
    media: {
      kind: 'video',
      alt: 'Animacja: powiadomienia odlatują z ekranu, zegar odlicza 25 minut pracy i 5 minut przerwy.',
    },
  },
  {
    slug: 'nauka-do-egzaminu',
    category: 'kariera',
    title: 'Nauka do egzaminu: odpytuj się',
    body: [
      'Ponowne czytanie notatek daje złudzenie, że umiesz. Przypominanie sobie z głowy uczy skuteczniej.',
      '1. Po rozdziale zamknij zeszyt i wypisz wszystko, co pamiętasz.',
      '2. Sprawdź braki i wróć tylko do nich.',
      '3. Powtórz po 1, 3 i 7 dniach.',
      '4. Rób stare egzaminy na czas.',
    ].join('\n'),
    publishedAt: '2026-12-20T09:00:00Z',
    media: {
      kind: 'image',
      alt: 'Zamknięty zeszyt z ołówkiem, puste fiszki i kubek herbaty na biurku przy oknie.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'szukanie-pracy',
    category: 'kariera',
    title: 'Szukanie pracy bez wypalenia',
    body: [
      'Na odpowiedź firmy nie masz wpływu, a na liczbę wysłanych zgłoszeń masz. Mierz to drugie.',
      '1. Ustaw cel tygodniowy, na przykład 3 dopasowane zgłoszenia.',
      '2. Prowadź tabelę: firma, data, etap, następny krok.',
      '3. Po tygodniu ciszy wyślij jedną krótką wiadomość.',
      '4. Jeden dzień w tygodniu bez ofert.',
    ].join('\n'),
    publishedAt: '2026-12-16T17:00:00Z',
    media: {
      kind: 'image',
      alt: 'Teczka i złożony parasol na ławce przy mokrej ulicy, w tle nadjeżdża tramwaj.',
      credit: AI_IMAGE,
    },
  },

  // --- Inne ---
  {
    slug: 'doczep-nowy-nawyk',
    category: 'inne',
    title: 'Doczep nowy nawyk do starego',
    body: [
      'Stary nawyk masz już w głowie, więc może przypominać o nowym.',
      '1. Wybierz coś, co robisz codziennie: kawa, mycie zębów, powrót do domu.',
      '2. Ułóż zdanie: „Po kawie czytam dwie strony”.',
      '3. Przygotuj wszystko obok. Książka leży przy kubku.',
    ].join('\n'),
    publishedAt: '2026-12-22T17:00:00Z',
    media: {
      kind: 'video',
      alt: 'Animacja: karta „2 strony książki” łączy się z kartą „Poranna kawa”.',
    },
  },
  {
    slug: 'czytanie-10-stron',
    category: 'inne',
    title: '10 stron dziennie',
    body: [
      'Dziesięć stron dziennie to około 3650 stron w roku, czyli kilkanaście książek.',
      '1. Zostaw książkę tam, gdzie zwykle sięgasz po telefon.',
      '2. Czytaj o stałej porze, choćby 10 minut.',
      '3. Nudną książkę odłóż po 50 stronach. Nie musisz jej kończyć.',
    ].join('\n'),
    publishedAt: '2026-12-19T17:00:00Z',
    media: {
      kind: 'image',
      alt: 'Zielony fotel wieczorem, na nim otwarta książka i koc, obok zapalona lampa.',
      credit: AI_IMAGE,
    },
  },
  {
    slug: 'jezyk-15-minut',
    category: 'inne',
    title: 'Język obcy w 15 minut dziennie',
    body: [
      'Krótko i codziennie działa lepiej niż dwie godziny w niedzielę.',
      '1. 5 minut powtórek słówek z fiszek.',
      '2. 5 minut słuchania: ten sam krótki fragment dwa razy.',
      '3. 5 minut mówienia na głos, choćby do siebie. Opisz, co właśnie robisz.',
    ].join('\n'),
    publishedAt: '2026-12-17T08:00:00Z',
    media: {
      kind: 'image',
      alt: 'Puste fiszki, kubek i słuchawki na kuchennym stole przy oknie.',
      credit: AI_IMAGE,
    },
  },
]
