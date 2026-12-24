<!-- source: a7fbce4ebba4 -->
# Kierunek: kto jest w scenie

Kierunek działa w czatach grupowych. Po każdej odpowiedzi mały, tani model "reżysera" odczytuje scenę i określa, co to za scena (lekcja, przerwa, chwila sam na sam, randka) oraz którzy członkowie w niej uczestniczą. Członkowie, których nie ma w scenie, przestają odpowiadać i są pomijani w prompcie, dopóki historia ich nie sprowadzi z powrotem.

## Pasek

W czacie grupowym z włączonym Kierunkiem, pod paskiem członków, jest cienki pasek oznaczony "Direction" (na wąskim telefonie tylko ikona klapera). Każdy chip na obu paskach otwiera okno popup: portret członka (wycisz, odpowiedz teraz, karta, przenieś; na telefonie jeden przycisk **Present** zastępuje portrety, wyświetla listę wszystkich ze wskazaniem, kto jest w scenie, a kliknięcie imienia otwiera to samo okno), przycisk tury na końcu paska członków (styl tury, zachowanie grupy, tryb automatyczny) oraz chipy poniżej. Etykieta "Direction" otwiera to samo okno co **Rules**. Od lewej do prawej:

- **Chip sceny**: rodzaj sceny i kto jest obecny ("Alone moment, with Yuzu" lub "Lesson, 4 here"). Portrety na Dashboardzie bledną dla członków, o których mówi, że nie są w scenie. Kliknij, aby zobaczyć, kto jest w scenie, a kto nie, kiedy powstał ostatni raport oraz przycisk **Report now**, który ponownie pyta reżysera. Gdy reżyser czyta scenę, chip pokazuje "Reading the scene…".
- **Chip modelu**: model reżysera. Kliknij, aby zobaczyć tę samą listę modeli, co na górnym pasku czatu: modele oznaczone gwiazdką, a potem wszystkie modele według połączeń, z polem wyszukiwania.
- **Przełącznik**: Kierunek włączony lub wyłączony dla tego czatu.
- **Next**: chip, który pojawia się, gdy reguła gatunku albo beat z twojego planu ma notatkę czekającą na następną odpowiedź ("Next: Yuzu"). Znak x ją pomija.
- **Rules**: otwiera okno Kierunku z trzema zakładkami: **Rules**, **Plan** i **Log**. Stoi obok przełącznika, więc na telefonie pozostaje widoczny, z kropką, gdy reguły są włączone.

Gdy Kierunek jest wyłączony, nie ma paska, tylko chip **Direction: off** na pasku członków, a czat działa jak wcześniej. Kliknij chip, aby go włączyć; jeśli nie wybrano jeszcze modelu reżysera, najpierw o niego zapyta.

## Reguły gatunku

Gatunek to zestaw drobnych reguł, które przypadkiem wciągają ludzi do sceny, dzięki czemu historia danego gatunku nie stoi w miejscu. Otwórz **Rules** i wybierz gatunek z listy. Jest ich dziewięć: **School rom-com**, **Harem**, **Slice of life**, **Drama**, **Thriller**, **Detective**, **Steamy romance**, **Adventure** i **Horror**. Każdy ma trzy reguły, zbudowane z tych samych kilku rodzajów warunków (sam na sam z jednym członkiem przez kilka odpowiedzi, nikogo w pobliżu przez kilka odpowiedzi, scena danego rodzaju, tylko kilka osób obecnych) i tych samych trzech działań (ktoś wchodzi w sam środek chwili, ktoś dołącza, ktoś wraca). Karta reguły w jednym zdaniu mówi, co robi. Na przykład School rom-com ma:

- **Interrupted moment**: przez trzy odpowiedzi byłeś sam na sam z jednym członkiem, a ktoś wchodzi i wam przeszkadza.
- **Someone comes by**: przez trzy odpowiedzi nikogo nie było w pobliżu (nie w domu), i przychodzi członek.
- **Friends join the break**: podczas przerwy, lunchu lub zajęć w klubie, gdy obecne są jedna lub dwie osoby, dołącza przyjaciel.

Gatunek mówi też reżyserowi, jakich rodzajów scen szukać. Wszyscy dostają zwykłe rodzaje (lekcja, przerwa, lunch, klub, w drodze, wyjście, randka, chwila sam na sam, w domu, wydarzenie); gatunek dodaje kilka własnych, na przykład niebezpieczeństwo, śledztwo, kłótnię, sekret, noc, podróż, pracę, posiłek albo chwilę wytchnienia. Czat bez gatunku albo z School rom-com widzi tylko zwykłe rodzaje, więc dla niego nic się nie zmienia. Jak wszędzie w Kierunku, w jawnej scenie żadna reguła nie zadziała. Liczby każdego gatunku są pierwszymi przybliżeniami.

Czat zaczyna się bez gatunku i z wyłączonymi regułami, więc nic się nie zmienia, dopóki nie wybierzesz gatunku. Wybór gatunku włącza reguły. **Rules in this chat** wyłącza je ponownie i zachowuje gatunek. Reguły wymagają włączonego Kierunku, bo czytają jego raporty.

Po każdej odpowiedzi kod (a nie model) sprawdza reguły po kolei. Reguła może zadziałać, gdy spełnione są jej warunki, nie odpoczywa, a rzut dwiema kostkami osiąga jej liczbę. Jeśli zadziała, następna odpowiedź dostaje krótką notatkę o scenie ("Yuzu walks in on you and Hana and interrupts the moment"), a ta osoba liczy się jako obecna w scenie, więc jej karta zostaje wysłana w całości. Najwyżej jedna notatka na odpowiedź. Twoja własna didaskalia (słowa w podwójnych nawiasach kwadratowych), blokada, powrót po blokadzie oraz wydarzenie lub powracająca postać ze Świata mają pierwszeństwo. Reguła czeka wtedy na kolejną turę.

Każda karta reguły pokazuje swój stan: **Ready**, **Cooling down** (pozostałe odpowiedzi) lub **Quiet for the payoff**, oraz ile razy zadziałała w stronę nagrody. **Numbers** otwiera jej ustawienia:

- **2d6 needed**: rzut musi osiągnąć tę liczbę. Tekst obok podaje procent rzutów ("about 42%"). 2 zawsze zadziała, 13 nigdy.
- **Cooldown**: liczba odpowiedzi, przez które reguła milczy po zadziałaniu.
- **Payoff every** i **Then quiet**: za każdym K-tym zadziałaniem reguła odpoczywa jeszcze M odpowiedzi ("finally alone"). 0 wyłącza nagrodę.

**Fire now** umieszcza notatkę reguły w następnej odpowiedzi bez rzutu, bez cooldownu i bez liczenia do nagrody. Wymaga, by ktoś był poza sceną. **Skip** usuwa czekającą notatkę. Notatka, którą pominąłeś, albo odpowiedź, którą usunąłeś, zostaje zapomniana razem z cooldownem. Przesunięcie odpowiedzi, która niosła notatkę, daje nowej próbie tę samą notatkę.

Pod odpowiedzią, która niosła notatkę, mała linijka mówi, co się stało: "Direction: Mei joins (Friends join the break, 2d6 = 10, needed 9) · came". Ostatnie słowo to późniejszy raport reżysera: **came** (są w scenie), **only mentioned** (tylko wspomniani) lub **did not come** (nie przyszli). Zakładka **Log** pokazuje to samo, z rzutem i powodem, a także reguły, które rzucały i chybiły.

Grupa może ustawić **default genre** na swojej zakładce **Direction**. Nowe czaty tej grupy zaczynają się z włączonym tym gatunkiem. Liczby to pierwsze przybliżenia: zmień je w czacie, jeśli reguła zadziałała zbyt często lub zbyt rzadko.

**Who comes.** Każda karta reguły ma wybór **Who comes**: **Members** (domyślnie: ktoś z grupy, ten, kto był nieobecny najdłużej), **World people** (jedna osoba z Świata tego czatu, na przykład nauczyciel albo sąsiad, którego historia już ma) albo **Either** (gdy istnieją obie możliwości, decyduje moneta). Osoby ze Świata pochodzą z księgi World tego czatu; osoby przeniesione na emeryturę, ustawione tak, by nie wracały same, lub już obecne w scenie, są pomijane. Bez ludzi w World dwie pozostałe opcje są wyszarzone i mówią dlaczego. Notatka przy następnej odpowiedzi mówi, kim jest ta osoba, w jednym zdaniu z jej rekordu, i że nie jest jednym z członków grupy; nikt tutaj nie ma jej karty, więc model piszący gra ją na podstawie tego zdania. Osoba, która jest tylko na ławce, a nie w twojej grupie, może w ten sposób przerwać, dołączyć lub wpaść.

## Plan

**Beat** to coś, co chcesz, żeby się wydarzyło: "The bell rings and the class empties into the hall", "Mei brings a cake". Otwórz **Plan** i kliknij **Add beat**. Beat ma:

- **What happens**: zdanie lub dwa, jako didaskalia.
- **Who takes part** (opcjonalnie): członkowie, którzy są poza sceną, wchodzą do niej dla tego beatu. Pod **People from the World** możesz też wybrać osoby, które historia już zna (nauczyciel, rywal); notatka mówi piszącemu modelowi, kim są. Osoby wybiera się z księgi World tego czatu, więc dopóki jej nie ma, nie ma kogo wybrać.
- **When**: **After some replies** (liczone od chwili, gdy beat staje się następny; 0 oznacza od razu), **Scene** (gdy reżyser odczyta ten rodzaj sceny: lekcja, przerwa, randka...), **Place** (gdy miejsce z Dashboardu zawiera twoje słowa, na przykład "roof"; ignoruje wielkie litery) albo **By hand** (tylko gdy naciśniesz **Fire now**).
- **Wait for a new scene**: domyślnie włączone. Beat, który przyszedł na swoją kolej, nie wchodzi w środek chwili: czeka do sześciu odpowiedzi, aż historia zmieni miejsce albo przeskoczy w czasie, a potem idzie mimo wszystko. Beat miejsca idzie w chwili, gdy historia tam dotrze, a beat ręczny tylko wtedy, gdy go wystrzelisz.

Nie musisz pisać każdego beatu od zera. **From the genre** (obok **Add beat**) wyświetla gotowe beaty gatunku czatu ("A rumour about the two of them starts going around the school"); po wybraniu jednego edytor otwiera się wypełniony, więc dodajesz, kto bierze udział, i zapisujesz. Potrzebny jest gatunek wybrany w **Rules**. **Draft from the cards** prosi model reżysera, raz, o przeczytanie kart członków (oraz gatunku, jeśli jest) i zaproponowanie pięciu do ośmiu beatów w kolejności, oparte na tym, kim są te postacie. Zajmuje to kilka sekund do minuty. Propozycje otwierają się na karcie **Draft** z ptaszkiem przy każdej: odznacz te, których nie chcesz, i naciśnij **Add**, aby resztę dodać na koniec planu. Nic nie zostaje zapisane, dopóki nie dodasz; zamknięcie arkusza odrzuca szkic, a beat już obecny w planie nie jest proponowany ponownie. Szkic jest tylko tak dobry, jak model reżysera; potem edytuj beaty jak każde inne.

Plan idzie **po kolei**: rozpatrywany jest tylko pierwszy beat, który nie jest zakończony; pozostałe mówią "After the beats before it". Beat jest zakończony, gdy wszedł do historii, gdy został porzucony (reżyser dwa razy zauważył, że go pominięto) albo gdy go **Skip**niesz. Następny beat liczy odpowiedzi od chwili, gdy zakończył się poprzedni. Każda karta pokazuje, gdzie stoi jej beat: **Waiting** (pozostałe odpowiedzi), **Due, waiting for a new scene** (pozostałe odpowiedzi), **Goes with the next reply**, **Delivered** (przyszedł, tylko wspomniany albo wszedł, gdy nikt nie był nazwany), **Did not land**, **Skipped**. Jeśli coś wstrzymuje beat, karta mówi, co: Kierunek jest wyłączony, scena jest zablokowana albo scena jest jawna (beat nigdy nie wchodzi w jawnej scenie; idzie, gdy scena ją opuści). **Edit**, **Move up**, **Move down** i **Delete** zmieniają listę. **Fire now** wstawia beat do następnej odpowiedzi od razu, czego by nie czekał.

Beat korzysta z tego samego mechanizmu co reguła gatunku. Po każdej odpowiedzi kod sprawdza plan przed regułami, a notatka jedzie z następną odpowiedzią (jedna notatka na odpowiedź; blokada, powrót po blokadzie oraz wydarzenie lub powracająca postać ze Świata mają pierwszeństwo, a beat idzie dalej przy kolejnej odpowiedzi). Późniejszy raport reżysera mówi, czy osoby **came**, były **only mentioned**, czy beat **did not land**. Reżyser zna tylko członków grupy, więc przy jednej odpowiedzi, która niesie notatkę z osobami ze Świata, pyta się też, czy te osoby są w scenie; każda inna odpowiedź jest czytana jak dotąd. Beat, który nie wylądował, próbuje się jeszcze raz z ostrzejszą notatką, a potem zostaje porzucony. Odpowiedź, którą przesuniesz, daje nowej próbie tę samą notatkę. Odpowiedź, którą usuniesz, zwraca swój beat do planu.

## Wybór modelu

Jest jeden model reżysera dla wszystkich czatów i wszystkich grup. Wybierz go z chipa **Direction: off** lub z paska albo z zakładki **Direction** grupy. Nie ma wartości domyślnej: wybierasz sam. Wystarczy mały, szybki model, bo po każdej odpowiedzi wykonuje jedno krótkie wywołanie.

Nowy czat grupowy zaczyna się z włączonym Kierunkiem, gdy tylko wybierzesz model. Czaty, które już masz, nie są zmieniane. Każdy czat ma własny przełącznik.

## Kto jest nieobecny

Chip członka zmienia się, gdy ktoś jest poza sceną: obraz jest przyciemniony i pojawia się mała ikona drzwi. Ikona kłódki oznacza, że członka wykluczyła blokada (poniżej). Kliknij chip: wyskakujące okno napisze "Here" lub "Not in the scene".

Nieobecny członek nie wykonuje tur sam, a jego karta nie jest wysyłana do modelu. Jedna linijka mówi tylko, że nie ma go w scenie. Wymienienie go w wiadomości nadal go wzywa. Gdy reżyser znów go zobaczy, wraca cała jego karta.

## Blokada i powrót

Aby utrzymać scenę z jedną osobą, kliknij chip członka i wybierz **Only <name> in the scene**. Przed chipem sceny pojawi się chip "Only Yuzu", a pozostali zostaną poza sceną, cokolwiek powie reżyser. Kliknij x na tym chipie albo **Release the lock** w wyskakującym oknie członka, aby zwolnić. Przy następnej odpowiedzi pozostałym powie się, że mogą wrócić, a historia dostaje polecenie znalezienia im drogi wejścia.

## Gdy reżyser zawiedzie

Jeśli odpowiedzi reżysera nie da się odczytać albo wywołanie się nie uda, chip sceny pokazuje **No report**. Otwórz go, aby zobaczyć przyczynę. Czat korzysta wtedy z pomysłu Dashboardu na to, kto jest obecny, albo pozwala wszystkim odpowiadać jak dotąd. Nic z twojej historii nie przepada.

## Nowe grupy

**New group** otwiera szerokie okno (na telefonie pełny ekran). Nazwij grupę albo zostaw nazwę pustą, aby użyć pierwszych trzech członków. Szukaj, zawężaj za pomocą **All**, **Favourites** i **Recent**, używaj chipów tagów i sortowania (Name, Recently used, Most chats), a wybieraj, klikając portrety. Wybrani członkowie stoją w rzędzie na górze, w kolejności wypowiedzi. Strzałki przesuwają o jedno miejsce wcześniej lub później, x usuwa. **Next** wymaga dwóch postaci.

Po **Next** grupa zostaje utworzona, a jej edytor otwiera się z notatką: sprawdź, jak się gra, i rozpocznij pierwszy czat. **Start chat** to główny przycisk. Zakładka **Direction** ustala, czy nowe czaty tej grupy zaczynają się z włączonym Kierunkiem, i pokazuje model reżysera. Grupa na stronie Groups otwiera ten sam edytor, tak samo jak nazwa grupy na górze jej czatu. **Convert to group** na czacie indywidualnym również go otwiera, na wierzchu czatu; przy tylko jednej postaci mówi, że potrzebna jest jeszcze jedna, i oferuje Create lub Import. Pusty czat grupowy pokazuje "Write the first line" z **Start the scene** i mówi, kto odpowie.

W edytorze **Customize** porządkuje bloki otwartej zakładki: przeciągnij blok albo pociągnij jego bok. Na **Members** przeciągnij kartę (na telefonie za kropki), aby zmienić kolejność wypowiedzi, i naciśnij ją, aby otworzyć ustawienia tego członka w okienku.

Gdy zaczynasz kolejny czat grupy, krótki krok przed czatem ma przełącznik **Direction**: włączony, gdy domyślne ustawienie grupy jest włączone i wybrany jest model.

Zobacz także [[characters]] i [[dashboard]].
