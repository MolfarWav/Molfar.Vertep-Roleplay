<!-- source: 7bee531749ee -->
# Tymczasem: życie poza ekranem

Tymczasem pozwala osobom, które nie są w scenie, robić rzeczy, gdy historia toczy się dalej: Bram sprzedaje konia w porcie, Ada ukrywa księgę, front zbliża się o krok do celu. To wersja testowa, domyślnie wyłączona.

## Jak to włączyć

Otwórz arkusz **World** czatu i znajdź kartę **Meanwhile**. Włącz "Let people off screen act". Przełącznik działa dla wszystkich czatów. Wymaga włączonego **Dashboard**, bo Meanwhile czyta z niego sceny, i wymaga kogoś, kto może działać: karty postaci, której nie ma w scenie, albo osoby z księgi World DM.

## Kiedy to działa

Przebieg uruchamia się po odpowiedzi, gdy pojawiły się co najmniej dwie nowe odpowiedzi i albo zaczęła się nowa scena, albo zegar historii przesunął się o sześć godzin. Jeden przebieg to jedno wywołanie modelu. Używa własnego modelu, jeśli go ustawisz (wiersz **Meanwhile model** na karcie), a jeśli nie — modelu World DM, czujnika Dashboard, Library, czatu, aplikacji. Karta mówi którego. "Run a pass now" uruchamia jeden od razu.

Przebieg prosi o maksymalnie trzy małe zdarzenia. Czyta scenę, która właśnie się zamknęła, otwarte wątki Dashboard, fronty i dla każdej osoby to, gdzie World DM ostatnio ją zostawił, tak by zdarzenie popychało ją dalej, zamiast odtwarzać chwilę, w której została. Aplikacja sprawdza każde z nich: osoby muszą być znane czatowi, nigdy twoja postać i nigdy nikt, kto jest w scenie, a skutki muszą pochodzić z krótkiej listy. Zdarzenie, które nie przejdzie sprawdzenia, jest odrzucane w całości, a dziennik mówi dlaczego. Odrzucane jest też zdarzenie, które powtarza to, co wcześniejsze zdarzenie o tej samej osobie już powiedziało („repeats an earlier event”). Jeśli model nic nie odpowie lub przerwie w połowie odpowiedzi, przebieg próbuje jeszcze raz z większym marginesem; przebieg, który się nie powiedzie, czeka dziesięć minut.

## Co pokazuje karta

- **What this card shows**: Nothing (tylko że coś się stało), Hints (kto i gdzie) albo Everything. Domyślnie Hints, żeby historia nie była ci zdradzana.
- **Off screen so far**: zdarzenia, tak jak pozwala to ustawienie.
- **Log**: każdy przebieg: dlaczego się uruchomił (scena zamknięta, czas minął, ręcznie), ile zdarzeń zaproponował model i ile zostało zachowanych, dlaczego resztę odrzucono, oraz błąd, gdy się nie powiodło.

## Co zdarzenia robią z historią

Każde zachowane zdarzenie staje się wspomnieniem osób, którym się przydarzyło, i tych, które je widziały, i nikogo więcej: nigdy twojej postaci. Dociera do odpowiedzi według zwykłych zasad zapisu historii ([[litopys]]): gdy jedna z tych osób mówi albo jedna z nich jest w scenie przy odpowiedzi narratora lub grupy. Ktoś, kto wie, może to potem poruszyć, napomknąć o tym albo zadziałać na tej podstawie; inni nie mogą. Zdarzenie tajne jest też oznaczone jako "kept secret", więc odpowiedź grupowa wie, kto je zachowuje. Zdarzenia nie są kopiowane do Facts w Library: są czytane z pliku Meanwhile przy każdej odpowiedzi, więc nic nie kosztuje ich trzymanie i odchodzą ze swipe'em. Panel "What fired" w prompcie wymienia je jak każdy fakt.

Jeśli wyłączysz Meanwhile, zdarzenia natychmiast przestają docierać do odpowiedzi.

## W dzienniku Dashboard

W szerokim Dashboard **Journal** postaci ma sekcję **Off screen (Meanwhile)** ze zdarzeniami, które przydarzyły się tej postaci, od najnowszych, tak jak pozwala na to ustawienie karty: tylko gdzie i kiedy przy Hints, tekst przy Everything, a nic przy Nothing. Czyta tylko plik Meanwhile; nic nie zapisuje do Dashboard, więc odchodzi ze swipe'em i nie wymaga dodatkowego ustawienia. Na telefonie Journal nie jest pokazywany.

## Plotki

Gdy Meanwhile jest włączone, ludzie przekazują też to, co usłyszeli. Plotka zaczyna się od zdarzenia poza ekranem albo od faktu, który niektórzy znają (tajemnica w zapisie historii), opowiedzianego przez kogoś, kto go zna i nie jest w scenie. Może być prawdziwa, przekręcona (zmieniony jeden szczegół) albo fałszywa. Przy każdym przekazaniu osoba nosząca plotkę może opowiedzieć ją komuś, z kim jest związana (byli razem w zdarzeniu albo znają ten sam fakt), a po drodze może się ona zmienić. Plotka, której nikt przez jakiś czas nie przekazuje, blaknie. Przełącznik **Rumours spread** pod przełącznikiem Meanwhile to wyłącza; jest włączony, dopóki Meanwhile jest włączone.

Nie kosztuje to dodatkowego wywołania: aplikacja rzuca kośćmi przy każdym kroku (liczby są w logu), a to samo wywołanie modelu w danym przekazaniu zapisuje słowa. Jeśli model pominie słowa, o które prosił rzut, ten krok zostaje pominięty, a log to odnotowuje.

Lista **Rumours** na karcie działa według tego samego ustawienia co zdarzenia: Hints pokazuje, kogo dotyczy plotka i ile osób ją usłyszało; Everything pokazuje słowa, czy jest prawdziwa, przekręcona czy fałszywa, kto komu powiedział i co każdy usłyszał. Plotka dociera do odpowiedzi jako zasłyszana wieść dla osób, które ją noszą („usłyszane jako plotka, nie wiadomo, czy prawdziwe”); odpowiedź narratora jest też podawana, gdy plotka jest przekręcona lub fałszywa. Ktoś, kto usłyszał prawdziwą plotkę o tajemnicy, teraz ją podejrzewa (zobacz [[litopys]] „Podejrzenia i tajemnice”).

## Listy z nowinami

Gdy **Letters from cards** jest włączone (Characters > More), postać, która jest nieobecna i brała udział w lokalnym lub publicznym zdarzeniu albo nosi plotkę, może napisać do ciebie krótki list o tym, własnym głosem (plotka jako pogłoska). Obowiązują zwykłe ograniczenia listów. O zdarzeniu tajnym nigdy się nie pisze. Gdy list zostanie napisany, twoja postać liczy się jako znająca to w tym czacie. Otwarcie listu pokazuje go w całości; jego **Reply in the chat** otwiera czat z listem zacytowanym w polu wiadomości.

## Nowiny w Social

Aplikacja Social może pozwolić postaci stworzonej z jednej z twoich kart Roleplay opowiedzieć swojemu forum o czymś, co przydarzyło się jej poza ekranem, albo o plotce, którą usłyszała: Social, zakładka profilu **Life**, **Hears news from Roleplay**. Roleplay prowadzi dla niej krótką listę lokalnych i publicznych nowin (nigdy tajnych); Social czyta ją, gdy pozwolisz mu czytać Roleplay.

## Swipe'y i usuwanie

Zdarzenie, nowa plotka i każdy krok plotki należą do odpowiedzi, po której się stały. Jeśli wygenerujesz tę odpowiedź ponownie, nowa wersja jest zapisywana bez zdarzenia; jeśli zrobisz swipe lub usuniesz tę odpowiedź, zdarzenia tego przebiegu też odchodzą, również z historii, a następny przebieg czyta historię od nowa od ostatniej odpowiedzi, która wciąż tam jest.

Powiązane: [[world-dm]], [[dashboard]], [[litopys]]. Jak pokazywane są sekrety, zobacz [[litopys]] "Who knows".
