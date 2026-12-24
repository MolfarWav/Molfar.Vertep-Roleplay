<!-- source: 97ea7c4d84d9 -->
# Gdzie są ustawienia Roleplay

Roleplay nie ma jednej strony ustawień dla wszystkiego. Ustawienia siedzą blisko tego, co zmieniają, a dwa z nich są w głównych Ustawieniach Molfar Vertep. Ta strona to wyszukiwarka.

## Dwa Ustawienia, których nie wolno mylić

- **Główne Ustawienia** Molfar Vertep (zębatka całej strony): modele i połączenia, kopie zapasowe całego profilu, aktualizacje. Tam wybieraj i testuj modele; zobacz [[vertep:settings]] i [[vertep:models]]. Oznaczone gwiazdką modele pojawiają się jako szybkie przełączniki w czacie.
- **Ustawienia Roleplay**: przycisk „Roleplay settings” w nagłówku Home (na telefonie w menu). Główne Ustawienia wymieniają też tę aplikację: w sekcji „Ustawienia aplikacji” na górze naciśnij aplikację (tam nazywa się „Vertep”), a otworzy się ona na tej stronie. Ma sześć sekcji: Appearance, Chat behaviour, Streaming, Import, My data i Guide. Pole wyszukiwania na górze znajduje ustawienia i akcje, także po innych słowach, i przeskakuje do wiersza. Suwaki mają przyciski − i + oraz reset.

Co robią sekcje, w skrócie: Appearance to wszystko, co dotyczy wyglądu, na jednej stronie, z podglądem czatu, który pokazuje każdą zmianę naraz: **Language and theme**, **Chat text** (czcionka, rozmiar, odstępy, cudzysłowy), **Layout** (szerokość czatu, rozmiar interfejsu, awatary) oraz, zwinięte, **More: text colours and CSS**. Każdy blok ma własny przycisk **Defaults**, a komunikat po nim może przywrócić wszystko; Chat behaviour ma przełączniki w grupach How I write, What stands under messages, Pictures and the map i More, takie jak wysyłanie Enterem, „Ask before deleting chats”, „Character sprites” oraz „Spell check in the message box” i „Autocorrect in the message box” (oba domyślnie wyłączone: sprawdzanie pisowni podkreśla błędnie napisane słowa i proponuje poprawki, co przy wymyślonych imionach oznacza dużo czerwieni; autokorekta pozwala klawiaturze zmieniać słowa, co na telefonie może kolidować z gwiazdkami, cudzysłowami i makrami; działają w polu wiadomości i w rozszerzonym edytorze); Streaming wybiera pokazywanie odpowiedzi w trakcie pisania lub po ukończeniu; Custom CSS jest stosowany przez **Save changes** na dole; wpisana treść jest zachowana, jeśli opuścisz stronę przed zapisaniem. Modele dla czatu i pomocników nie są tutaj: są w **Game setup → Models**, gdzie każda karta mówi, który model działa teraz i skąd pochodzi („Character writing” obsługuje „Structure it”, „Fill empty” i ocenę Soul). Import wczytuje presety, postacie, skrypty regex, księgi wiedzy i czaty (preset z SillyTavern przychodzi ze swoimi listami wyboru jako Choices, wyjaśnieniami autora jako notatkami i blokami „nie dotykać” zablokowanymi, a jego zmienne działają tak jak tam, łącznie z wartością, która przechowuje inne makra; preset wyeksportowany z Roleplay wraca ze wszystkimi swoimi Choices). Kopia zapasowa zip jest przywracana w **My data** (Import ma przycisk, który tam prowadzi). **Restore** najpierw mówi, co jest w pliku, i pyta. Przyjmuje też spakowany folder danych SillyTavern, albo zip z „Download Backup” SillyTavern: wchodzą postacie, księgi wiedzy, presety, persony, grupy i czaty (grupa zachowuje swoich członków według nazw plików ich kart, informację, którzy są wyłączeni, sposób odpowiadania grupy i jej własne czaty; członek, którego karty nie ma w zipie, trafia do notatek importu), a folder sprite'ów postaci (`characters/<Name>/joy.png` i podobne) staje się obrazami wyrazów twarzy tej postaci. Duża biblioteka jest wysyłana w kilku częściach, jedna po drugiej, a obrazy, które nie są kartami (tła, miniatury), są pomijane, podobnie jak kopie zapasowe czatów, indeksy wektorowe, zainstalowane rozszerzenia (ich zapisane skrypty regex pozostają), pliki użytkownika i klucze. Pojedynczy czat większy niż około 3 MB jest wymieniony jako niezaimportowany: zaimportuj tylko ten jeden osobno przez „Chats”; My data zapisuje kopię własnych danych Roleplay jako zip i ją przywraca (cały profil zapisuje Kopia zapasowa głównych Ustawień), ma na dole **Reset look and settings** i ma „Delete files of deleted chats”: czaty usunięte przed wersją 4.214.0 zostawiły swoje zapisy Dashboardu, świata i agentów; ten przycisk mówi, ile ich jest, i po potwierdzeniu usuwa je na zawsze; Guide pokazuje lub ukrywa wycieczkę po pierwszym czacie i „What's new”.

## Ustawienia, które mieszkają gdzie indziej w Roleplay

- **Pulpit**: jego przycisk „Settings”, z kartami Sensor, Event vocabulary, „What the model sees” i „Tune with Molfar”. Zobacz [[dashboard]].
- **Litopys**: zębatka „Litopys settings” w Library. Zobacz [[litopys]].
- **World DM**: arkusz World w nagłówku czatu i sekcja World; „World settings” trzyma model DM. Zobacz [[world-dm]].
- **Agenci**: plansze Agents i „Agent sets” w Canvas oraz karta Agents czatu. Zobacz [[agents]].
- **Prompt i próbkowanie**: sekcja **Presets** (sekcje, które możesz przełączać, zmienne, samplery i podgląd końcowego zapytania) oraz plansza Prompt w Canvas dla jednego czatu. Panel Preset czatu pokazuje pod nazwą presetu wiersz „Works with”: funkcje tego czatu, dla których preset ma reguły (Dashboard, Litopys, World DM, kości...), oraz które z nich są w tym czacie wyłączone.
- **Własne karty**: jej karty edytora, w tym kolory, regex i opcje zaawansowane. Zobacz [[characters]].
- **Księgi wiedzy**: każda księga ma własne reguły (głębokość skanowania, limit rozmiaru, przełącznik Global). Zobacz [[memory]].
- **Inbox** ma przełączniki dla rodzajów rzeczy, które liczą się jako czekające na ciebie: blok Notices w ustawieniach Litopys (fakty, bloki portretu, nawyki, zadania, błędy); ustawienia Dashboardu mają przełącznik dla dusz („Tell me about proposed souls”). Każdy rodzaj ma w powiadomieniach czatu własny kolor (zob. [[litopys]]).

## Narzędzia

Sekcja **Tools** to rząd kart, zgrupowanych jako Tools for the model (panele wtyczek, takie jak Tool Calling), Text and voice i System.

- **Regex**: skrypty znajdź-i-zamień, które działają tylko w miejscach, w których je włączysz. Skrypt bez flag w polu Flags zastępuje tylko pierwsze dopasowanie (dodaj `g`, aby zastąpić każde dopasowanie; import z SillyTavern zachowuje to, co mówił wzorzec). Skrypt, który działa zbyt długo, albo którego wynik urósłby powyżej około trzech milionów znaków w jednej wiadomości (wzorzec pasujący do pustego ciągu wszędzie, z wrapperem jako zamiennikiem), jest pomijany, a tekst jest pokazywany tak, jak był.
- **Translation**: dostawca, dwa języki i tryb automatycznego tłumaczenia; tłumaczy też otwarty czat.
- **Image Generation**: model czatu opisuje scenę, a model obrazu ją rysuje. Domyślnie wyłączone. W trybie interaktywnym najpierw sprawdzasz każdy prompt.
- **TTS**: czyta odpowiedzi na głos. Domyślnie wyłączone.
- **Data Bank**: dokumenty tekstowe używane do wyszukiwania ([[memory]]).
- **Backgrounds**: obrazy za twoimi czatami.
- **MCP**: serwery narzędzi współdzielone przez silnik. Każdy zaczyna wyłączony w tej aplikacji; włącz to, czego potrzebujesz.
- **Plugins**: pokazuje, które wtyczki działają za aplikacją i co każda może robić. Instalowanie, włączanie i wyłączanie odbywa się przyciskiem Plugins w Molfar Vertep, nie tutaj.
- **Tool Calling** (w Tools for the model): pozwala modelowi używać narzędzi podczas pisania. Dice Roller i Picture są wbudowane i pozostają wyłączone, dopóki ich nie włączysz.

Także: **Shortcuts** trzyma szybkie odpowiedzi, które mogą uruchamiać się same przy zdarzeniach; w Appearance motyw zmienia paletę od razu, text colours przekolorowują mowę i narrację, a Custom CSS jest stosowany na końcu. Jeden czat może mieć też własny CSS: w czacie menu **⋮** > **Chat CSS** (na telefonie: **Menu** > **Looks**). Pokazuje się, gdy piszesz, działa tylko w tym czacie i wygrywa z globalnym Custom CSS oraz z CSS postaci.

Wróć do [[index]].
