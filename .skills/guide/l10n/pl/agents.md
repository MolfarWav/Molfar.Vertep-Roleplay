<!-- source: 79392717c8a5 -->
# Agenci i kuźnia agentów

Agent to mały pomocnik, który budujesz z kart i połączeń. Odczytuje część czatu (przed odpowiedzią lub po niej, jak wybierzesz), może zadać modelowi jedno lub kilka krótkich pytań, prowadzi własne notatki i coś pokazuje: notkę pod odpowiedzią, przyciski do naciśnięcia, wskaźnik, mapę lub podpowiedź do następnej odpowiedzi. Przykłady: trzy proponowane następne ruchy, wskaźnik napięcia, mapa odwiedzonych miejsc. Ta strona jest dla tych, którzy chcą takich dodatków. Pomoc ma trzy artykuły o edytorze: „Agent editor: how an agent works”, „Agent editor: the cards” i „Agent editor: three ready agents”.

## Z czego składa się agent

Agent to dane, nie kod. W edytorze to plansza z **kart** połączonych **przewodami**:

- karta **Input** mówi, co agent może czytać (ostatnią odpowiedź, historię czatu, kartę postaci, personę, notatkę autora, fakty z Litopysa, wpisy z ksiąg wiedzy, datę i liczbę dni historii). Źródło, które w tym czacie nic nie ma (brak karty w czacie grupowym, brak zapisanych jeszcze faktów), zwykle zatrzymuje każdą kartę, która go potrzebuje; zaznacz **Chats with nothing here still run** przy tym źródle, a dotrze ono jako pusty tekst;
- karty **Ask the model** zadają modelowi jedno pytanie i biorą odpowiedź jako dowolny tekst, tak/nie lub kilka nazwanych pól;
- karty logiczne (karta If może zadziałać tylko wtedy, gdy jej odpowiedź zmieni się na Yes, tylko raz albo z pauzą po zadziałaniu, a jej reguły mogą zapytać, czy wartość zmieniła się od ostatniego przebiegu; dziennik przebiegów mówi, dlaczego odpowiedziała), oraz karty działające w kodzie bez modelu: kości, wybór linii, wycinanie lub wyciąganie tekstu;
- karta **Script**: kilka linii JavaScriptu, który piszesz, `(input, seed)` na wejściu i zwykły obiekt na wyjściu, z typowanymi wejściami i wyjściami. Działa w piaskownicy silnika (bez zegara, bez internetu, bez plików, około pół sekundy i 16 MB) i wymaga silnika od wersji 1.10.1; starszy silnik kończy agenta prostym komunikatem;
- karty **pamięci** agenta (liczby, tekst, tak/nie, listy), przechowywane dla każdego czatu osobno i poza Pulpitem;
- karta **Output**, która pokazuje wynik: „A note under the reply”, „Buttons to tap”, wartość stanu lub podpowiedź wstawianą do następnego promptu.

**Panels** (wskaźniki, liczniki, tabele, plansza kafelków) pokazują to, co przechowuje agent; nic w panelu nie działa, a jego przyciski tylko wstawiają tekst do pola wiadomości.

Kiedy agent działa, to jego **pas** (lane). Plik agenta nazywa pas, w którym startuje, a każdy czat może przenieść agenta na inny pas (zakładka Agents czatu albo plansza „Agent sets” w Canvas). Cztery pasy:

- **Before the reply**: odpowiedź czeka na agenta, a podpowiedź, którą zostawi, trafia do tej właśnie odpowiedzi. Trzymaj ją na jedno lub dwa szybkie pytania, bo czekanie dolicza się do każdej odpowiedzi. Przełącznik Wait w wierszu agenta wyłącza czekanie; agent działa wtedy obok odpowiedzi.
- **Beside the reply**: działa równocześnie, nie dodaje czekania i nie może wstawić podpowiedzi do odpowiedzi, obok której działa (notki, przyciski i panele działają).
- **After the reply**: zwykły pas dla notek, trackerów i wskaźników.
- **By hand**: działa tylko po naciśnięciu przycisku uruchomienia w jego wierszu.

Ponad pasem agent może działać przy każdej N-tej odpowiedzi albo tylko wtedy, gdy pojawią się wybrane słowa. Słowa szukane są w dwóch ostatnich wiadomościach, chyba że agent stanowi inaczej: zakładka Agent ma „Look back this many messages” (od 1 do 50), gdy słowa są ustawione.

## Gotowi agenci

Naciśnij „New agent” na planszy Agenci w **Canvas** (otwiera ją pozycja **Agents** na pasku bocznym). „Empty agent” daje kartę Input i notkę. „Start from a ready agent” oferuje jedenaście działających: Next moves, Pacing nudge, Story map, Scene recap, Territory board, Tension meter, Character growth (proponuje, jak zmienił się bohater, dla zakładki Memory karty; patrz strona o pamięci), Repetition guard, Canon guard, Ledger i RPG sheet (opisani niżej). Pod „Drafts” są agenci, których Molfar zapisał w twoim obszarze roboczym („Drafts from Molfar”).

### Gotowi agenci w nowym czacie

Krok przed rozpoczęciem nowego czatu ma zwijaną sekcję „Agents (optional)” z tymi samymi gotowymi agentami. Nic w niej nie jest włączone, dopóki tego nie zrobisz. Otwórz ją, a każdy agent pokaże zdanie o tym, co robi, szacunek kosztu na jedno uruchomienie („no model calls” dla działającego w kodzie) oraz „What it reads, changes and shows” z tymi samymi liniami, które wymienia strona uprawnień. „Turn on the suggested three” wybiera Repetition guard, Next moves i Scene recap — najtańsze, które od razu coś pokazują. Poniżej listy suma dla włączonych mówi „about N calls and T tokens per reply”. Naciśnięcie Start instaluje włączonych agentów, zezwala dokładnie na wymienione przez nich linie i zaczyna czat z nimi (razem z zestawem, który czat i tak by miał). Samo zajrzenie do zwijanej sekcji niczego nie instaluje i na nic nie zezwala. Agent, który jest już zainstalowany, zostaje użyty tak, jak jest, nigdy nie nadpisany. Ten, który potrzebuje nowszego silnika niż twój, mówi o tym i nie da się go włączyć. Czat grupowy nie pokazuje Character growth. Krok otwiera się sam jeden raz dla gracza, który ma jeden preset, brak opcji i brak zestawu agentów, aby gotowi agenci byli widoczni; potem otwiera się tylko wtedy, gdy jest coś innego do wyboru, jak wcześniej. Zmieniaj lub wyłączaj agentów później na karcie **Agents** czatu.

### Repetition guard, Canon guard i Ledger

Trzech gotowych agentów na problemy, na które natrafiają długie historie. Włączaj każdego osobno w czacie, jak każdego agenta, i przeczytaj jego uprawnienia, zanim je zatwierdzisz.

- **Repetition guard** powstrzymuje model przed powtarzaniem własnych słów. Po każdej odpowiedzi skrypt (bez wywołania modelu, więc na darmowym modelu nic nie kosztuje) czyta ostatnie sześć odpowiedzi postaci i znajduje wyrażenia o długości od trzech do pięciu słów wspólne dla dwóch odpowiedzi oraz początki zdań użyte trzy razy. Wkłada do następnego promptu najwyżej pięć wyrażeń jako „Do not reuse these phrases from earlier replies: ...” (około 40 do 80 tokenów). Działa na cyrylicy tak samo jak na łacinie. Czat bez powtórzeń nie dostaje żadnej wskazówki. Czyta historię czatu i uruchamia kod.
- **Canon guard** wyłapuje odpowiedź sprzeczną z kartą postaci albo z faktami zapisanymi przez Litopys (wygląd, imiona, miejsca, rzeczy, które ktoś posiada). Co trzecią odpowiedź czyta trzy ostatnie odpowiedzi, kartę i do 30 faktów i pyta model raz. Gdy znajdzie sprzeczność, zostawia notkę pod odpowiedzią, zakończoną przypomnieniem, by zaktualizować fakt w Litopys, jeśli historia naprawdę się zmieniła, oraz przycisk nad polem wiadomości, który wpisuje „(OOC: ...)” z poprawką; ty decydujesz, czy ją wysłać. Nigdy nie przepisuje odpowiedzi, nie zmienia karty ani faktu i pokazuje każdy problem tylko raz. Potrzebuje czatu z jedną postacią, który ma fakty Litopys; bez jednego z nich po cichu nic nie robi.
- **Ledger** prowadzi liczby, na których opiera się gra o zasoby: pieniądze, zapasy, skarbiec z dochodem na dzień, odliczania („przybycie za 4 dni”). Model zgłasza tylko to, co się zmieniło; skrypt robi wszystkie rachunki i przesuwa dni. Tabela stoi w pływającym oknie, a następna odpowiedź dostaje prawdziwe liczby, żeby żadnej nie zmyślała. Tylko liczby, nigdy przedmioty. Popraw liczbę sam, wpisując w wiadomości (ledger: gold = 500) albo (ledger: remove gold); działają też (ledger: timer Castle = 4) i (ledger: gold per day = 50). Pyta model raz na odpowiedź, ale tylko gdy odpowiedź lub twoja wiadomość zawiera cyfrę, liczebnik albo słowo o czasie (dzień, tydzień, noc, rano; po angielsku, ukraińsku i rosyjsku); odpowiedź bez nich nic nie kosztuje, a liczby i tak trafiają do promptu. Do 12 wierszy.

### RPG sheet

Gotowy agent do opowieści z odrobiną gry: fantasy road, załoga statku kosmicznego, miasto w ruinie. Prowadzi kartę twojej drużyny i przeciwników w scenie i pokazuje ją w pływającym oknie oraz na pasku. Każda osoba ma poziom, paski HP i MP, rany (lekkie, poważne, ciężkie, z miejscem), stany takie jak "poisoned" lub "down" oraz punkty do wydania po awansie na wyższy poziom. Drużyna ma też pieniądze i przedmioty. Przeciwnik to nazwa, poziom i rodzaj (brute, scout, archer, caster, tank, balanced); karta wylicza jego statystyki i HP oraz oznacza go jako **even**, **hard** lub **deadly** względem twojego najwyższego poziomu. Wrogowie są usuwani, gdy model stwierdzi, że walka się skończyła, albo po kilku odpowiedziach bez nich.

Model podaje tylko to, co pokazała opowieść ("hurt Mira: serious legs", "foe Orc: brute lv 3"). Skrypt wykonuje wszystkie obliczenia, według tych samych zasad co aplikacja RPG, więc Fight może później zacząć się od tej karty. Następna odpowiedź otrzymuje prawdziwy stan (poniżej 400 znaków), dzięki czemu rany, zapasy i wrogowie pozostają takie same z jednej odpowiedzi na drugą. Pyta model raz na odpowiedź, potrzebuje szybkiego modelu, czyta ostatnią odpowiedź, twoją wiadomość oraz listę obecnych z Dashboardu (opcjonalnie) i uruchamia kod.

Popraw kartę samodzielnie, zapisując ją w swojej wiadomości: (sheet: me = Kenji), (sheet: Kenji hp = 12), (sheet: Kenji level = 3), (sheet: Kenji might +1), aby wydać punkt, (sheet: money = 300), (sheet: currency = credits), (sheet: foe Orc lv 4 brute), (sheet: remove Mira) lub (sheet: reset). Dopóki nie zna twojego imienia, model jest o nie pytany raz; jeśli nie potrafi go podać, użyj (sheet: me = Name). Nie ma kości ani walki: o walce opowiada wyłącznie historia.

## Edytor

Zmiany zapisują się jako szkic chwilę po tym, jak przestaniesz. Trzy karty: Card (wybrana karta), Agent (nazwa, kiedy działa, jego pamięć, panele) i Try. Znacznik pokazuje „Passes the check”, liczbę problemów i ostrzeżeń oraz „N model calls per run”. Nie możesz zainstalować, gdy zostały problemy. „Export as a file” zapisuje jeden plik, którym możesz się podzielić. Arkusz czatu „Install and manage agents...” ma opcję „Install an agent file”, aby go wczytać.

### Opcje karty If

Karta If odpowiada Yes, No albo Unknown według swoich reguł i sama z siebie mówi Yes przy każdym przebiegu, dopóki reguły są spełnione. Pod regułami **When it answers Yes** to zmienia: "Every time" (domyślnie), "Only when it turns Yes" (zadziała przy przejściu z innej odpowiedzi na Yes, a potem dopiero po powrocie do innej odpowiedzi) albo "Only once in this chat". **Pause after it fires (runs)** pomija tyle przebiegów agenta po Yes, ile wpiszesz: od 0 do 50. Przebieg to jedna tura agenta, więc pauza 2 przy agencie działającym co trzecią odpowiedź trwa sześć odpowiedzi. Reguła może też użyć "changed since the last run": Yes, gdy wartość różni się od tej z ostatniego przebiegu. W formularzu każda reguła wybiera **What the rule reads**: wartość podłączoną przewodem, wartość z Pulpitu, czat (liczbę wiadomości, kto mówił ostatni) albo kość World DM (Fate, Life lub Pacing: czy wstawiła notkę do tej odpowiedzi i jaki był wynik). Odczytanie kości wymaga zgody "Read what the World DM’s dice said for the last reply" i działa tylko przy agencie, który uruchamia się po odpowiedzi. Wstrzymywane jest tylko Yes; No i Unknown wychodzą dalej. Agent pamięta to osobno dla każdego czatu, a "start over" na agencie to zapomina. Karta Try pokazuje, dlaczego karta odpowiedziała (regułę, odczytaną wartość i wynik) oraz, gdy wstrzymała Yes, która opcja to zrobiła; dziennik agenta pod odpowiedzią zawiera te same wiersze.

## Próba

Karta Try wykonuje jedną wymyśloną rundę, niczego nie zmieniając. Zmieniasz wejścia, a przewody na planszy pokazują, co się dzieje; bez modelu każda karta „Ask the model” używa przykładowej odpowiedzi, którą możesz edytować. Pod „A real chat” wybierz czat i „Fill from this chat”, aby wczytać to, co agent naprawdę by dostał. „Run with the model” pyta wtedy prawdziwy model prawdziwym pytaniem: do N wywołań, prawdziwe tokeny i nic nie zapisuje się do czatu ani do agenta.

Agent z kartą Script, któremu w czacie trzy przebiegi z rzędu skończą się przekroczeniem czasu, jest tam zostawiany w spokoju: zakładka Agents mówi, że jest wstrzymany (każdy taki przebieg kosztowałby 2,5 sekundy skryptu). Napraw skrypt i naciśnij **Run again**; jeden udany przebieg kończy pauzę. Kafelki planszy terytorium to przyciski: naciśnij jeden, a jego miejsce trafi do pola wiadomości (nic nie zostaje wysłane). Kartę listy można też ustawić na "Change an entry, or add it if there is none", żeby coś powiedziane dwa razy nie zapełniało listy.

## Instalacja, zgoda, włączanie w czacie

1. Naciśnij „Install” („Update” dla zmienionej kopii zainstalowanego agenta; aby coś zmienić, użyj „Edit a copy”).
2. Zgódź się raz: „Review permissions”, potem „Allow all” lub pozycja po pozycji. Agent działa, gdy każda linia jest włączona. Aktualizacja prosząca o więcej czeka na nową zgodę. Karta Script prosi o „Run its own small program”; lista zgód pokazuje jej kod („Read the code”), zanim na nią pozwolisz, a jeśli aktualizacja zmienia kod, zgoda jest pytana ponownie.
3. Dodaj go do czatu. W pigułce nagłówka czatu otwórz kartę **Agents**: „In this chat” pokazuje aktywnych agentów, „Installed” pokazuje pozostałych (wybierz jednego, aby go dodać). Agent, który nie jest jeszcze dozwolony, pokazuje **Allow…** w swoim wierszu: od razu otwiera okno uprawnień. Wiersz może teraz zostać uruchomiony ponownie, usunięty lub zatrzymać oczekującą na niego odpowiedź. Nowy czat nie ma agentów, dopóki ich nie dodasz lub nie wybierzesz zestawu.

**Zestaw** to nazwana lista agentów („Save this chat's list as a set”; „Make default” daje go nowym czatom). Plansza „Agent sets” w Canvas pokazuje koszt każdego zestawu w czasie i wywołaniach, a także przełącznik „Agents' notes in chats”, który ukrywa notatki wszystkich agentów. Miejsce wyniku każdego agenta można zmienić na karcie Agents czatu, spośród miejsc, które mu pasują.

Każda karta „Ask the model” to jedno wywołanie na przebieg; edytor pokazuje ich liczbę. „Every Nth reply” dzieli koszt. Karta Agents pokazuje też, co agenci naprawdę zrobili dla najnowszej odpowiedzi: ilu ich działało, ile było wywołań modelu, mniej więcej ile tokenów (gdy dostawca to podaje) i jak długo trwał najwolniejszy.

Który model odpowiada na pytania agenta: własny wybór agenta dla tej roli (na jego karcie w arkuszu Agents), a jeśli go nie ma, **Model for all agents** (u góry arkusza Agents), dalej model czujnika Dashboard, a na końcu model czatu. Strona ustawień *Helper models* pokazuje, który obowiązuje.

**Przetwarzanie wsadowe.** Karta „Ask the model” ma opcjonalne słowo **Batch with other agents**. Agenci, którzy działają w tym samym przebiegu, używają tego samego modelu i mają to samo słowo, wysyłają swoje pytania jako jedno żądanie, co oszczędza wywołania przy limicie szybkości modelu. Jeśli odpowiedzi modelu nie da się podzielić na właściwe części, każde pytanie zadawane jest osobno, więc najgorszy przypadek to jedno dodatkowe wywołanie. Zostaw puste (domyślnie), jeśli pytanie nigdy nie ma być dzielone. Przetwarzanie wsadowe pomaga najbardziej, gdy karty czytają tę samą historię; przy różnych wejściach oszczędność jest mała, a model z małym oknem może nie przyjąć kilku zadań naraz.

**Ile to kosztuje, zanim to włączysz.** Strona uprawnień i karta agenta w arkuszu Agents pokazują szacunek dla jednego przebiegu: wywołania oraz mniej więcej ile tokenów wchodzi i najwyżej ile wychodzi. Zakładka Agents dodaje wiersz z sumą na odpowiedź dla agentów włączonych w czacie, z już rozłożonym „Every Nth reply”. Jest liczona z plików agentów (długość ich pytań, co czytają, ich limity odpowiedzi), a nie z czatu, dlatego jest „około”: prawdziwe liczby zależą od czatu i modelu. Agent, który nie pyta modelu, to mówi.

**Gdzie trafia podpowiedź.** Karta Output typu podpowiedź („prompt-insert”) ma „Position in the prompt”: po historii (domyślnie, koniec ostatniej wiadomości gracza), na początku promptu systemowego albo na jego końcu. Podpowiedź w prompcie systemowym waży dla modelu więcej, więc trzymaj ją krótko. To te same uprawnienia co każda podpowiedź.
