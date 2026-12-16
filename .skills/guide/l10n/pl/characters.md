<!-- source: 8aad64f63504 -->
# Postacie, persony i grupy

Wszystko, czym grasz, znajduje się w czterech sekcjach: Characters, Groups, Personas i Marketplace. Ta strona mówi, do czego służy każda z nich; szczegóły znajdziesz w artykułach pomocy *Your characters*, *The card editor tabs* i *Groups of characters*.

## Zagraj lub twórz

Na komputerze **Play** otwiera galerie postaci i person, listę grup, zapisane czaty oraz Marketplace. Użyj **Create → New character**, aby dodać pustą kartę. **Create → New persona** pozwala napisać personę, wziąć udział w krótkim wywiadzie lub zaimportować plik.

## Rozmieszczanie edytora

Wybierz **Customize layout** w przycisku z obramowaniem obok imienia postaci. Przeciągaj zakładki na komputerze albo wybierz jedną i użyj strzałek. **Pin tab** przytrzymuje ją przed nieprzypiętymi zakładkami. **Tabs on side** umieszcza zakładki obok edytora. Każda zakładka składa się z bloków, które możesz przenosić i zmieniać ich rozmiar: w Core portret, imię i tagi, opis i powitania; w Profile każda sekcja formularza; w Soul, Memory, Relations, Sprites i More każda z ich części. Każda zakładka zachowuje własny układ. Przyciski nagłówka edytora poruszają się swobodnie wzdłuż dwóch linii, gdy rozmieszczasz. **Accordion** daje blokom zwijane nagłówki. **Reset** przywraca układy zakładek i bloków bez zmieniania postaci.

## Karty

Karta to postać: opis, osobowość, scena i pierwsza wiadomość. Tag zapisany jako `group: Guild of Ravens` lub `faction: Guild of Ravens` umieszcza postać z karty w tej grupie, więc fakt pamięci przekazany grupie jest im znany ([[litopys]]). Sekcja Characters pokazuje twoje karty jako siatkę lub listę, z wyszukiwaniem, tagami, folderami, ulubionymi (gwiazdka) i kilkoma sortowaniami. Otwórz kartę, aby ją edytować. Zmiany pozostają w wersji roboczej do momentu „Save changes"; wyjście z niezapisanymi zmianami najpierw pyta o potwierdzenie.

Molfar, wbudowany agent, może zmienić jedną rzecz na karcie, w jej nawykach lub w lorebooku bez czytania całego pliku: pole, nowy lub usunięty wpis lorebooka, nową księgę, powiązanie z księgą, jeszcze jedną postać lub duszę, obrazek galerii albo sprite. Pokazuje dokładną zmianę na czacie i zapisuje ją dopiero, gdy naciśniesz Apply, i tylko jeśli w międzyczasie nic się nie zmieniło; może ją cofnąć, znowu po twoim „tak”. Wypełnione pole albo nawyk, który już zaakceptowałeś, zastępuje tylko na twoją prośbę; nawyk dodany przez Molfara czeka na twoje „tak” w zakładce Memory. Jeśli księga jest wspólna, Molfar mówi, do których kart, grup, person i czatów dociera zmiana.

Edytor ma sześć zakładek:

- **Core**: tekst karty, dialog i powitanie.
- **Profile**: ten sam opis podzielony na ustrukturyzowane pola (tożsamość, wygląd, cele). Każdy zapis wpisuje je z powrotem do tekstu karty. Karta narratora może tu opisać całą obsadę. Zobacz „Zakładka Profile” poniżej.
- **Soul**: jak postać reaguje na ciebie, plus nawyki. Zobacz [[soul]].
- **Memory**: zakończone czaty, które postać pamięta. Zobacz [[memory]].
- **Lorebook**: księgi powiązane z tą kartą.
- **More**: kolory i głosy, sprites (zobacz [[sprites]]), galeria, regex, ustawienia zaawansowane.

Karta może odgrywać kilka postaci naraz (narrator lub mistrz gry). W sekcji Colors opcja „Voices" daje każdemu mówcy własny kolor. Jeśli nie wymienisz żadnych głosów, czat zrobi to za ciebie: karta zawierająca kilka postaci (sekcje nazwane po każdej z nich) sama koloruje kwestie każdej postaci, każdą innym kolorem, zachowanym wraz z czatem. W każdym innym czacie otwórz menu czatu, „Voice colors", i włącz przełącznik; „Spread colors" daje każdemu, kogo nie wybrałeś, inny kolor. Wymaga to Dashboardu Relationship, który dostarcza listę postaci. Gdy głosy są pokolorowane, linia dostaje kolor tego, kto ją mówi: imię, którym się zaczyna („Rhea:"), imię obok czasownika mowy („— Nie, — mówi Esh"), albo ona lub on wskazujący na jedyną postać tej płci wymienioną wcześniej w tej samej odpowiedzi („— Dobrze, — mówi ona"). Mówca, którego nie ma na liście (przechodzień wspomniany tylko w historii), dostaje własny kolor, za każdym razem ten sam, z dala od kolorów już użytych. Ktoś zupełnie bez imienia („— Siadaj, — mówi kobieta w okularach, patrząc na Natsumi") zachowuje kolor motywu: imię pojawiające się dalej w narracji nie użycza mu swojego koloru. Linia, która nikogo nie nazywa, zachowuje kolor poprzedniego mówcy; zanim ktokolwiek zostanie wymieniony, zostaje kolor motywu. Jeśli historia nazywa postać inaczej niż karta (karta: „Afrodyta", historia: „Ada"), czat może wypisać dwie osoby i pokolorować je osobno. Dwa sposoby, by uczynić je jedną: w Dashboardzie Relationship otwórz menu postaci i wybierz „Same person as...", albo dodaj do karty linijkę w rodzaju „Also called: Ada", aby imię było znane od pierwszej odpowiedzi. Krótkie słowo w cudzysłowie w środku zdania („nazwał to «zdradą» i odszedł") jest czytane jako termin, nie jako mowa, i nie dostaje koloru. Aby zobaczyć, dlaczego linia dostała kolor, otwórz menu czatu, „Voice colors", i włącz „Show who speaks and why": mały znak za każdym cytatem wskazuje mówcę i regułę.

## Zakładka Profile

Zakładka to formularz, który zapisuje Description i Personality karty, czyli to, co czytają czaty. Otwiera się z linijką, która to mówi, i przełącznikiem „Free write" pod nią: przy włączonym Free write sam piszesz Description i Personality, a pola przestają je zmieniać (są zachowane, ale czaty ich nie widzą). Zaakceptowanie „Structure it" ponownie wyłącza Free write.

Każda sekcja oprócz Identity i Notes ma przełącznik „In chats". Sekcja wyłączona zachowuje swoje pola, ale nie zapisuje tekstu, więc czaty jej nie widzą i każdy czat niesie mniej tokenów; „Fill empty" też ją pomija. Sexuality, Trauma i Circles zaczynają wyłączone, dopóki ich nie włączysz lub nie wypełnisz.

Trzy przyciski znajdują się pod panelem „Models", każdy z używanym przez siebie modelem zapisanym pod nim:

- „Structure it" sortuje tekst karty do pól. Długą kartę czyta w częściach.
- „Fill empty" proponuje wartości tylko dla pustych pól. Portret idzie wraz z polami Appearance, do modelu obrazu; wszystko inne trafia do modelu tekstowego bez obrazu. Prośba o jedno i drugie to dwa wywołania i jedna propozycja do przejrzenia. Na karcie dłuższej niż okno modelu czyta części, które mają znaczenie dla wypełnianych pól (tekst Personality dla cech, lęków i celów, Description dla wyglądu i tła), a propozycja mówi, ile karty przeczytała.
- „Read from picture" przepisuje pola Appearance z portretu lub obrazu, który załączysz. „Rewrite fields that are already filled" jest zaznaczone, dopóki tego nie odznaczysz, a okno pamięta twój wybór.

„Models" zawiera dwa wybory dla tej karty, zapisywane przez „Save changes": model tekstowy (Structure it, Fill empty, ocena Soul) i „Reading the portrait". „Don't send the portrait" utrzymuje Fill empty jako tekstowe; Read from picture nadal działa. Wybór dla każdej karty jest w ustawieniach Roleplay, „Card tasks".

**Relacje.** Zakładka **Relations**, obok Profile i Soul (na telefonie znajduje się na liście **Profile**), pokazuje ten sam graf i listę co Dashboard, ale dla karty: jak jej postacie stoją wobec siebie, gdy zaczyna się **new chat**. Jej osoby pochodzą z Profile (własna postać karty i każda dodana postać karty narratora oraz każde imię w wierszu Relacji) oraz z lorebooków karty: wpis o osobie (podaje wiek lub ją opisuje i nie znajduje się w folderze miejsc) którego tytułu używa tekst samej karty, jest na grafie sam z siebie, a każdy inny wpis można dodać z listy; można też wpisać imię. Otwórz parę, aby zobaczyć obie strony, i **Edit** jedną stronę: bliskość (Stranger to Confidant), uczucie (Cold, Cool, Neutral, Warm, Close) i więzi (sibling, rival, boss i tak dalej); każde jest opcjonalne, a więź dwustronna jest zapisywana także po drugiej stronie. Para, którą określa tylko Profile (jej wiersze Relacji), jest oznaczona jako **From the Profile**; zapisanie strony w zakładce zachowuje ją przy karcie i pozostawia Profile bez zmian. Zimne uczucie utrzymuje parę poniżej Acquaintance, a bliskość od Acquaintance w górę wymaga wystarczająco ciepłego uczucia, według tych samych zasad, których przestrzega Dashboard. Jest statyczna: Dashboard czatu kopiuje ją raz, gdy obie osoby są na nim, a para nie ma jeszcze krawędzi ([[dashboard]]), a potem sam podąża za historią; zmiana tutaj dociera tylko do nowych czatów. To, jak postać czuje się wobec ciebie, to zakładka Soul. Osoba zapisana na dwa sposoby tymi samymi słowami („Yu Ji-eun” i „Ji-eun Yu”) to jeden węzeł, a gracz nigdy nie jest węzłem. **Remove** usuwa kogoś z grafu, także osobę, którą wymienia Profile lub lorebook: jej pary znikają, a nowy czat nie zaczyna z nią żadnej pary; **Bring back** umieszcza ją z powrotem. **Suggest from text** prosi model zadań własnych karty (Models) o przeczytanie karty oraz tych wpisów jej lorebooków, które wspominają jej osoby, i o zaproponowanie par, także z osobami z lorebooka, których jeszcze nie ma na grafie (taka propozycja mówi **Adds to the graph**); każda propozycja pokazuje słowa tekstu, na których się opiera. Zaznacz te, które chcesz zachować, i naciśnij **Keep**, a następnie Save changes. Kierunek ustawiony w zakładce nigdy nie jest proponowany ponownie; ten, który zastąpiłby wiersz Profile, zaczyna odznaczony. Wyłączone i sekretne wpisy lorebooków nie są wysyłane. Długa karta jest czytana w częściach. Karty grupowe i persony nie mają tej zakładki; sekcja Relacji w Profile prowadzi do niej.

## Persony

Persona to ty: imię, zaimki, opis, awatar. Model widzi ją wszędzie, gdzie prompt mówi o użytkowniku. „Use this persona" czyni ją twoją domyślną i przełącza na nią otwarty czat. Persona może mieć własne lorebooki i może być przypisana do wybranych postaci, więc nowe czaty z nimi zaczynają się z nią. Zakładka Lorebooks persony wyświetla księgi, które nosi (otwórz jedną, odłącz ją, dodaj więcej z listy, którą możesz przeszukiwać, lub zacznij nową). Persona może mieć własną księgę („New book" na pustej zakładce ją tworzy, „Replace" ją podmienia): podróżuje wewnątrz pliku persony, więc Export i Backup ją przenoszą, a import pliku na innym urządzeniu przywraca ją, powiązaną. Księgi, które tylko linkuje, pozostają w bibliotece tego urządzenia; link, którego księgi brakuje, pokazuje się jako wiersz „Not in your library", który możesz usunąć. Import na ekranie Personas przyjmuje jedną personę z innej aplikacji (imię i opis), kopię zapasową kilku lub listę `{ name: description }`; persona, która wymienia niezaimportowane jeszcze księgi, i tak zostaje zaimportowana, z notatką, których brakuje.

## Grupy

Grupa umieszcza kilka postaci w jednym czacie. "New group" otwiera selektor (wyszukiwanie, ulubione, tagi, kolejność mówienia); "Next" tworzy grupę i otwiera jej edytor, gdzie "Start chat" rozpoczyna pierwszy czat. Edytor ma zakładki Overview, Members, Scene, Turns, Direction, Lore i Chats. Zakładka Direction oraz pasek w czacie grupowym są opisane w [[direction]]. Zakładka Turns decyduje, kto odpowiada: Narrator (jedna odpowiedź wypowiada wszystkich) lub Each in turn. Nowa grupa zaczyna jako Narrator.

Zakładka Turns ma też **How they talk**: **Interruptions** (członkowie wtrącają się, mówią jeden przez drugiego lub ignorują pytanie, gdy pasuje to do ich charakteru), **Own goals** (członkowie sprzeciwiają się, targują lub odmawiają, gdy plan jest sprzeczny z tym, kim są, nawet jeśli tworzy to napięcie z tobą) i **Draw in quiet members** (ktoś, kto od dawna milczał, dostaje więcej szans na odpowiedź, a narratowana scena jest proszona o wciągnięcie go). Pierwsze dwie opcje to Off, Can lub Should: Can pozwala, gdy pasuje to do sceny, Should tego oczekuje, a jeśli każda odpowiedź zamienia się w kłótnię, wróć do Can. Nowe grupy zaczynają z Can i Draw in włączonymi; starsze grupy pozostają z wszystkim wyłączonym, dopóki tego nie włączysz. Przycisk Turns w czacie może je zmienić tylko dla jednego czatu, a okno dialogowe New chat grupy ma te same trzy opcje pod **How they talk** (zamknięte, pokazujące „group default", dopóki którejś nie zmienisz), więc czat może zacząć z własnymi. Na zakładce Members otwórz sekcję „In this group" członka, aby dać mu **voice**, którego używa tylko ta grupa: do dwóch nawyków mowy (mówi fragmentami, nigdy nie zadaje pytań) i do pięciu przykładowych kwestii. Kilka kwestii uczy rytmu lepiej niż przymiotniki, a różne postacie powinny odpowiadać na tę samą wiadomość inaczej.

Grupa to nie karta: usunięcie grupy usuwa jej czaty, nigdy jej członków. Członkowie bez własnego koloru dostają automatycznie różne kolory.

## Zdobywanie kart

- „Import card" przyjmuje pliki PNG lub JSON, jeden lub wiele, oraz linki do Chub, RisuRealm, CharaVault, Botbooru lub bezpośredniego pliku.
- Marketplace przeszukuje kilka źródeł naraz; otwórz wynik, aby przeczytać całą kartę przed importem. Każde źródło ma własną kolejność sortowania i filtr treści dla dorosłych, a niektóre wymagają ręcznego pobrania.
- Export zapisuje PNG z kartą w środku.
- „With Molfar" na Home (oraz w Lorebooks) prosi Molfara o wspólne napisanie karty lub lorebooka. Zobacz [[vertep:molfar]].

## Listy od kart

Karta, w którą dawno nie grałeś, może napisać do ciebie krótką notatkę własnym głosem. Notatka trafia do skrzynki odbiorczej („Waiting on you" na Home, przycisk skrzynki na pasku) jako zielony Letter. Otwarcie go pokazuje cały list w czytniku: kto napisał, kiedy i dlaczego. Przeczytany list znika z licznika, ale zostaje w skrzynce, wyszarzony i oznaczony jako Read, dopóki go nie odrzucisz. W czytniku **Reply in the chat** otwiera stary czat (albo **Reply in a new chat** zaczyna nowy z kartą) z listem zacytowanym w polu wiadomości, abyś mógł pod nim odpowiedzieć; nic nie zostaje wysłane, dopóki tego nie zrobisz, a list jest zakończony. List od karty bez Soul ma też **Open the Soul tab**. **Dismiss** usuwa list, **Stop letters** zatrzymuje pisanie przez tę kartę. List nigdy sam nie pisze do czatu i nigdy nie wymyśla wydarzeń.

Jest **wyłączony, dopóki go nie włączysz**. Gdy jest wyłączony, na górze sekcji Characters i w „Waiting on you" na Home widnieje zielona karta „Let your characters write to you": **Turn on** włącza go od razu, **Not now** ukrywa kartę na dobre. Liczby (dni bezczynności, listy dziennie, dni między listami od jednej karty, model piszący) i karty, które zatrzymałeś, są w Characters, More, Letters from cards. Listy są sprawdzane co kilka godzin, gdy aplikacja jest otwarta: czat bezczynny przez 14 dni, karta, w którą nigdy nie grałeś, przez 14 dni, oraz rozegrana karta bez Soul (raz). Jeśli model piszący zawiedzie trzy kontrole z rzędu (lub żaden nie jest ustawiony), skrzynka pokazuje czerwony błąd „Letters" z powodem, a Open przenosi cię do ustawień Letters; nadchodzący list, inny model lub wyłączenie listów go czyści.

## Portrety dla kart, które go nie mają

Karta bez własnego obrazu (nic lub domyślny awatar) może zostać narysowana. **Jedna karta:** w edytorze karty „Draw" pod portretem otwiera okno dialogowe: wybierz model obrazu, model tekstowy (model Card tasks) pisze opis karty, który możesz edytować, a model obrazu go rysuje. Obraz trafia od razu do galerii karty, a „Use as portrait" czyni go awatarem. **Wiele kart:** Characters, More, „Draw missing portraits (N)" pyta o model, a następnie rysuje je jedną po drugiej przez kartę postępu; Cancel zatrzymuje to między kartami, a karta, która zawiedzie, jest wymieniona z powodem.

„Draw with" wyświetla modele obrazów z Settings > Images: lokalny ComfyUI lub Forge obok modeli API. Pierwszy wybór to własny model obrazu aplikacji (Extensions > Image generation); wybór tutaj jest zapamiętywany tylko dla portretów, a „Generate image" persony (Personas, portret persony) oferuje to samo „Draw with" i dzieli ten wybór. Model wytrenowany na tagach dostaje wiersz tagów, model API akapit. Karta z samym imieniem nie ma czego opisywać i okno dialogowe to mówi. Generowanie obrazów musi być włączone (Extensions); okna dialogowe to mówią i otwierają Extensions na jego zakładce Image Generation.

## Czego karta nie przechowuje

Stan Dashboard, rozdziały i fakty należą do każdego czatu, a nie do karty. Zakładka Memory karty (zachowane nawyki, "How they changed") również nie jest częścią karty i nigdy nie pojawia się w eksporcie. Natomiast Soul jest zapisywany w karcie.

Dalej: [[first-story]] o pierwszym czacie lub [[soul]] o profilu reakcji.
