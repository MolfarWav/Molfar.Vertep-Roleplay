<!-- source: 1cb7ab60f41d -->
# Tymczasem: życie poza ekranem

Tymczasem pozwala osobom, które nie są w scenie, robić rzeczy, gdy historia toczy się dalej: Bram sprzedaje konia w porcie, Ada ukrywa księgę, front zbliża się o krok do celu. To wersja testowa, domyślnie wyłączona.

## Gdzie tego szukać

W czacie: **Story** w nagłówku, potem **Meanwhile** (gwiazdka obok przypina go do nagłówka). Na telefonie: **Menu**, a potem kafelek **Meanwhile**. Różowa kropka znaczy, że nowiny wejdą do następnej odpowiedzi albo czekają na twoje „tak”.

Jest też w Dashboard: blok **Meanwhile** w otwartym Dashboard i ostatnie pole karty **Quests**. W otwartym Dashboard **Side panel** ma chip **Meanwhile**: naciśnij go, a blok zostanie przypięty obok czatu, naciśnij ponownie, a zniknie (na początku nie jest przypięty). Na telefonie pasek Dashboard nad czatem pokazuje małą klepsydrę, gdy nowiny są w drodze. Arkusz World DM i strona World czatu mają kafelek, który otwiera to samo okno.

## Jak to włączyć

Otwórz okno i włącz "Let people off screen act". Przełącznik działa dla wszystkich czatów. Wymaga włączonego **Dashboard**, bo Meanwhile czyta z niego sceny, i wymaga kogoś, kto może działać: karty postaci, której nie ma w scenie, albo osoby z księgi World DM.

## Kiedy to działa

Przebieg uruchamia się po odpowiedzi, gdy pojawiły się co najmniej dwie nowe odpowiedzi i albo zaczęła się nowa scena, albo zegar historii przesunął się o sześć godzin. Nowa scena zaledwie kilka minut później czeka, aż od ostatniego przebiegu minie około godziny historii: nikt poza sceną nie zdążył jeszcze nic zrobić. Gdy zegar nie pokazuje czasu albo prawie się nie rusza przez 24 odpowiedzi, scena liczy się mimo to. Jeden przebieg to jedno wywołanie modelu. Używa własnego modelu, jeśli go ustawisz (**Settings** w oknie, **Meanwhile model**), a jeśli nie — modelu World DM, czujnika Dashboard, Library, czatu, aplikacji. Okno mówi którego. "Run a pass now" uruchamia jeden od razu.

Przebieg prosi o maksymalnie trzy małe zdarzenia. Czyta dzień i godzinę historii, ostatnie linie sceny, najnowszy rozdział, otwarte wątki Dashboard, fronty i dla każdej osoby to, gdzie World DM ostatnio ją zostawił, czego chce, jej najbliższe więzi i gdzie wcześniejsze zdarzenie ją zaprowadziło, tak by zdarzenie popychało ją dalej, zamiast odtwarzać chwilę, w której została. Aplikacja sprawdza każde z nich: osoby muszą być znane czatowi, nigdy twoja postać i nigdy nikt, kto jest w scenie, a skutki muszą pochodzić z krótkiej listy. Osoba, której imię wygląda jak inna pisownia twojej postaci (twoje imię z nazwiskiem, jego skrócona forma), też nie działa, a dziennik ją wymienia. Zdarzenie musi być też zapisane alfabetem historii i nie może mówić, co robi twoja postać albo ktoś w scenie. Zdarzenie, które nie przejdzie sprawdzenia, jest odrzucane w całości, a dziennik mówi dlaczego. Odrzucane jest też zdarzenie, które powtarza to, co wcześniejsze zdarzenie o tej samej osobie już powiedziało („repeats an earlier event”). Jeśli model nic nie odpowie lub przerwie w połowie odpowiedzi, przebieg próbuje jeszcze raz z większym marginesem; przebieg, który się nie powiedzie, czeka dziesięć minut.

## Co pokazuje okno

- **What this window shows**: Nothing (tylko że coś się stało), Hints (kto i gdzie) albo Everything. Domyślnie Hints, żeby historia nie była ci zdradzana.
- **Now**: nowiny w drodze, a potem **Off screen so far**, zdarzenia, tak jak pozwala to ustawienie. Naciśnij jedno, aby zobaczyć, jak może do ciebie dotrzeć i co możesz z nim zrobić. „2 of 3” znaczy, że zdarzenie niesie ze sobą wcześniejsze.
- **Rumours**, **Settings** i **Log**. Dziennik ma każdy przebieg (dlaczego się uruchomił, ile zdarzeń zaproponował model, ile zostało zachowanych i dlaczego resztę odrzucono) i każdą nowinę: kto ją przyniósł, dlaczego, rzut kością i czy odpowiedź ją przekazała.

## Jak nowiny do ciebie docierają

Przed każdą odpowiedzią aplikacja szuka nowiny, która może właśnie teraz dotrzeć do sceny, i bierze najwyżej jedną. Sposób wybiera sama:

- ktoś w scenie brał w tym udział albo to widział i porusza to;
- ktoś w scenie usłyszał plotkę i ją przekazuje;
- plotka krąży po tym samym miejscu albo w grupie, która tu jest u siebie, a ty ją słyszysz;
- stało się w tym samym miejscu, a ślad zostaje znaleziony;
- ktoś, kto cię zna, jest daleko i daje ci znać: telefon, wiadomość, list;
- o zdarzeniu publicznym rozmawia się w pobliżu.

Odpowiedź dostaje krótką notkę z nowiną i sposobem, w części prompa "News from off screen". Po odpowiedzi czujnik Dashboard mówi, czy twoja postać się o niej dowiedziała (to jedna linia więcej w czytaniu, które i tak wykonuje, bez dodatkowego wywołania). Jeśli odpowiedź jej nie przekazała, nowina dostaje jeszcze jedną szansę, a potem zostaje poza ekranem. Nowina, której nikt nie mógł przekazać przez 40 odpowiedzi, jest puszczana.

**News in the scene** (Settings) ustawia, jak często: **Usual** zostawia co najmniej 3 odpowiedzi między dwiema nowinami, a potem każda odpowiedź ma szansę 60 na 100; **Rare** to 8 odpowiedzi i 40 na 100; **Never** zostawia to postaciom, które mogą pamiętać to, co wiedzą. Jeśli wymienisz albo o coś zapytasz o osobę, której dotyczy nowina, przychodzi bez rzutu kością. Podczas walki albo sceny intymnej nowiny czekają. Zdarzenie tajne nigdy nie przychodzi samo.

Co możesz zrobić z nowiną, w oknie albo w bloku Dashboard:

- **Pull into the scene**: wchodzi do następnej odpowiedzi, z kością lub bez. To jedyny sposób, w jaki przychodzi zdarzenie tajne.
- **Leave off screen**: nie jest już przynoszona. **Undo my choice** cofa oba wybory.
- **Remove**: wychodzi z historii wraz ze swoimi plotkami; powiadomienie ma Undo. To, co World DM i Dashboard już policzyły, zostaje.
- Przy włączonym **Ask me first** nowina czeka, aż naciśniesz **Yes, into the scene**.

Odpowiedź, która przekazała nowinę, ma mały przycisk **klepsydra** na końcu swoich przycisków. Naciśnij go, aby zobaczyć nowinę, otworzyć okno albo **Write it without the news**: odpowiedź zostaje wygenerowana ponownie, a nowina wraca do oczekiwania.

Aby pominąć notkę tylko w jednym czacie, wyłącz "News from off screen" na tablicy Prompt ([[canvas]]).

## Co zdarzenia robią z historią

Każde zachowane zdarzenie staje się wspomnieniem osób, którym się przydarzyło, i tych, które je widziały: nigdy twojej postaci. Zdarzenie, którego nikt nie ukrywa, dociera też do innych samo. Ktoś, kto wchodzi do sceny po tym, jak się stało, o nim słyszał: o zdarzeniu publicznym wszędzie, o lokalnym, gdy scena jest w miejscu zdarzenia. Ktoś, kto był z tobą cały czas — nie.

Dociera do odpowiedzi według zwykłych zasad zapisu historii ([[litopys]]): gdy jedna z tych osób mówi albo jedna z nich jest w scenie. W odpowiedzi pojedynczej karty postaci to, co wiedzą inni ludzie sceny (ci bez własnej karty), przychodzi jako osobna notka mówiąca, że to ich wiedza, a nie postaci; to, co trzymają w sekrecie, jest pomijane. Ktoś, kto wie, może to potem poruszyć, napomknąć o tym albo zadziałać na tej podstawie; inni nie mogą. Zdarzenie tajne jest też oznaczone jako "kept secret", więc odpowiedź grupowa wie, kto je zachowuje. Zdarzenia nie są kopiowane do Facts w Library: są czytane z pliku Meanwhile przy każdej odpowiedzi, więc nic nie kosztuje ich trzymanie i odchodzą ze swipe'em. Panel "What fired" w prompcie wymienia je jak każdy fakt.

Jeśli wyłączysz Meanwhile, zdarzenia natychmiast przestają docierać do odpowiedzi.

## Co zmieniają zdarzenia

Zdarzenie może mieć skutki i przy włączonym **Events change the world** (a jest włączone, dopóki działa Meanwhile) są one brane pod uwagę. Zegar frontu przesuwa się o krok. Dwie osoby zbliżają się do siebie, ochładzają albo zrywają, a relacje między postaciami w Dashboard podążają za tym; strona ustawiona ręcznie pozostaje twoja. Ktoś, kto się przeprowadził, stoi w nowym miejscu przy następnym przebiegu, dopóki historia znów go nie pokaże. Osoba, którą dotknęło zdarzenie, zachowuje nastrój, w jakim ją pozostawiło: gdy do niej idziesz albo wymieniasz ją w wiadomości, odpowiedź uwzględnia, jak się czuje i co to spowodowało (w przypadku zdarzenia tajnego tylko to, że coś zachowuje dla siebie). World DM czyta, co zdarzyło się poza sceną, w swojej następnej turze: aktualizuje zapisy ludzi, których to dotknęło, i może pozwolić wieściom dotrzeć na scenę przez telefon, wiadomość albo rozmowę. Nigdy nie mówi mu się o zdarzeniu tajnym.

World DM i Dashboard liczą każde zdarzenie raz, przy czytaniu, które i tak wykonują, więc nie ma dodatkowego wywołania modelu. W Everything okno wymienia skutki pod każdym zdarzeniem i mówi „counted at the next reading”, dopóki któreś czeka. Zdarzenia sprzed włączenia tej opcji nie są liczone.

## Własne plany poza sceną

Przy włączonych **Own plans** w ustawieniach Dashboard ([[dashboard]]) przebieg może posunąć plan kogoś, kogo nie ma w pobliżu. Aplikacja wybiera jedną osobę z otwartym własnym planem i rzuca od 1 do 100: do 50 następny krok się udaje, do 75 napotyka kłopoty, powyżej nic z tego tym razem nie wychodzi. Model zapisuje ten krok jako jedno ze zdarzeń i mówi, co dana osoba zamierza zrobić dalej; plan w Dashboard przyjmuje to jako swój nowy następny krok, a zegar planu długoterminowego przesuwa się, gdy krok się udał. Plan dotyczący twojej postaci nigdy nie posuwa się w ten sposób. Dziennik pokazuje, czyj to był plan, rzut i wynik. Przełącznik **People follow their own plans** wyłącza to.

## Spotkania poza sceną

Gdy zdarzenia zostawiły dwie nieobecne osoby w tym samym miejscu, aplikacja wybiera jedną taką parę na przebieg i rzuca od 1 do 100: do 60 spotykają się. Model zapisuje to spotkanie jako jedno ze zdarzeń i od tej chwili wieści mogą między nimi krążyć. Dziennik pokazuje, kto, gdzie, rzut i czy się spotkali. Przełącznik **People meet off screen** wyłącza to.

## Umowy

„Przyjdę jutro o ósmej” zostaje zapamiętane. Przy włączonym **People keep agreements** (a jest włączone, gdy włączony jest Meanwhile) sensor Dashboard zapisuje, kto się z kim umówił, na co, gdzie i kiedy. Wymaga to dnia albo godziny, które obie strony przyjęły; „kiedyś” i życzenie to nie umowy. Gdy zegar opowieści tam dotrze, odpowiedź dowiaduje się, co zaszło. Aplikacja rzuciła już przy zawieraniu umowy: do 70 osoba dotrzymuje jej na czas, do 85 spóźnia się o 15 do 57 minut, do 94 przychodzi wiadomość, że umowa jest odwołana, powyżej zapomina. Jeśli opowieść przeskoczy daleko poza ten czas, odpowiedź dowiaduje się, jak poszło. Nie ma dodatkowego wywołania modelu i działa to przy wyłączonym World DM. W szybkim trybie sensora (**Fast: inside the story reply**) umowy nie są zapisywane.

Lista jest w Dashboard, pod **Quests**, w polu **Agreements**. **Call off** usuwa jedną, z Undo; **Show past** pokazuje wcześniejsze z tym, jak poszło, i z rzutem. Rzutu umowy, która jeszcze czeka, nie widać, żeby nie psuł opowieści. Przesunięcie odpowiedzi w miejscu, gdzie się umówili, cofa umowę.

## W dzienniku Dashboard

W szerokim Dashboard **Journal** postaci ma sekcję **Off screen (Meanwhile)** ze zdarzeniami, które przydarzyły się tej postaci, od najnowszych, tak jak pozwala na to ustawienie okna: tylko gdzie i kiedy przy Hints, tekst przy Everything, a nic przy Nothing. Czyta tylko plik Meanwhile; nic nie zapisuje do Dashboard, więc odchodzi ze swipe'em i nie wymaga dodatkowego ustawienia.

## Plotki

Gdy Meanwhile jest włączone, ludzie przekazują też to, co usłyszeli. Plotka zaczyna się od zdarzenia poza ekranem albo od faktu, który niektórzy trzymają (tajemnica w zapisie historii), opowiedzianego przez świadka albo kogoś innego, kto tam był, a nie przez osobę, której dotyczy, i tylko wtedy, gdy nie jest w scenie. Może być prawdziwa, przekręcona (zmieniony jeden szczegół) albo fałszywa. Przy każdym przekazaniu osoba nosząca plotkę może opowiedzieć ją komuś, z kim jest związana (byli razem w zdarzeniu, stoją w tym samym miejscu, mają relację w Dashboard albo znają ten sam fakt), a po drodze może się ona zmienić. Każdy słuchacz zachowuje wersję, którą usłyszał. Osoby, które same tam były, dowiadują się o niej. Plotka, której nikt przez jakiś czas nie przekazuje, blaknie. Przełącznik **Rumours spread** w Settings to wyłącza; jest włączony, dopóki Meanwhile jest włączone.

Plotka może też krążyć po całej grupie albo miejscu. Podczas przebiegu ktoś, kto ją nosi, może powiedzieć wszystkim tam: szansa wynosi 55 na 100, gdy chodzi o coś publicznego, i 35, gdy o coś lokalnego. Od tej chwili osoby z tej grupy albo miejsca ją znają. Ci, którzy przyjdą później, też ją słyszą, a jedna z tych osób może ją przekazać dalej, także do innej grupy, do której należy. Gdy przyjdziesz do tego miejsca, możesz ją usłyszeć, nawet jeśli nie ma tam nikogo, kogo znasz. Tajemnica nigdy nie rozchodzi się w ten sposób, a osoba, której dotyczy plotka, jej nie słyszy.

Grupy i miejsca pochodzą z zapisów World DM. Ktoś należy do grupy lub miejsca, gdy jego zapis je wymienia, gdy ono wymienia jego albo gdy zdarzenie zostawiło go w tym miejscu. Tag karty "group: Name" też działa. Przełącznik **Rumours go round groups and places** w Settings to wyłącza; linia pod nim mówi, ile ma ich ten czat.

Nie kosztuje to dodatkowego wywołania: aplikacja rzuca kośćmi przy każdym kroku (liczby są w logu), a to samo wywołanie modelu w danym przekazaniu zapisuje słowa. Jeśli model pominie słowa, o które prosił rzut, ten krok zostaje pominięty, a log to odnotowuje.

Karta **Rumours** działa według tego samego ustawienia co zdarzenia: Hints pokazuje, kogo dotyczy plotka, ile osób ją usłyszało i które grupy i miejsca o niej mówią; Everything pokazuje słowa, czy jest prawdziwa, przekręcona czy fałszywa, kto komu powiedział i co każdy usłyszał. Plotka dociera do odpowiedzi jako zasłyszana wieść dla osób, które ją noszą („usłyszane jako plotka, nie wiadomo, czy prawdziwe”); odpowiedź narratora jest też podawana, gdy plotka jest przekręcona lub fałszywa. Ktoś, kto usłyszał prawdziwą plotkę o tajemnicy, teraz ją podejrzewa (zobacz [[litopys]] „Podejrzenia i tajemnice”).

## Listy z nowinami

Gdy **Letters from cards** jest włączone (Characters > More), postać, która jest nieobecna i brała udział w lokalnym lub publicznym zdarzeniu albo nosi plotkę, może napisać do ciebie krótki list o tym, własnym głosem (plotka jako pogłoska). Obowiązują zwykłe ograniczenia listów. O zdarzeniu tajnym nigdy się nie pisze. Gdy list zostanie napisany, twoja postać liczy się jako znająca to w tym czacie. Otwarcie listu pokazuje go w całości; jego **Reply in the chat** otwiera czat z listem zacytowanym w polu wiadomości.

## Nowiny w Social

Aplikacja Social może pozwolić postaci stworzonej z jednej z twoich kart Roleplay opowiedzieć swojemu forum o czymś, co przydarzyło się jej poza ekranem, albo o plotce, którą usłyszała: Social, zakładka profilu **Life**, **Hears news from Roleplay**. Roleplay prowadzi dla niej krótką listę lokalnych i publicznych nowin (nigdy tajnych); Social czyta ją, gdy pozwolisz mu czytać Roleplay.

## Swipe'y i usuwanie

Zdarzenie, nowa plotka i każdy krok plotki należą do odpowiedzi, po której się stały. Jeśli wygenerujesz tę odpowiedź ponownie, nowa wersja jest zapisywana bez zdarzenia; jeśli zrobisz swipe lub usuniesz tę odpowiedź, zdarzenia tego przebiegu też odchodzą, również z historii, a następny przebieg czyta historię od nowa od ostatniej odpowiedzi, która wciąż tam jest.

Powiązane: [[world-dm]], [[dashboard]], [[litopys]]. Jak pokazywane są sekrety, zobacz [[litopys]] "Who knows".
