<!-- source: d4d3ff4bfd39 -->
# Ustawienia wpisów lorebooka

Każde ustawienie wpisu lorebooka i jego księgi, w kolejności edytora, z wartością domyślną. Użyj tej strony, gdy wpis działa za często, za rzadko albo w złym miejscu; [[lorebooks]] wyjaśnia całość.

Otwórz wpis na zakładce **Entries** księgi ("Add entry" tworzy nowy); zmiany czekają w wersji roboczej, dopóki nie naciśniesz **Save changes** na dole (zobacz [[lorebooks]]); pomarańczowa kropka na liście oznacza zmieniony wpis. Na liście ikona mówi, co uruchamia wpis: błyskawica (zawsze włączony), wiadomość (gdy wspomniany), mózg (po znaczeniu), czerwony znak (wpis z kluczami bez kluczy, który nigdy nie działa; chip **Needs attention** pokazuje tylko takie). Linia pod tytułem wymienia jego klucze. **Select several** zmienia wiele wpisów naraz.

## Góra wpisu

- **Title** (niewysyłany) i przełącznik wł./wył.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: tekst, który jest wysyłany, z liczbą tokenów. Krótko, konkretnie, jeden temat.
- **When it appears**: "Always on" (każda odpowiedź; niech będzie ich mało i niech będą krótkie), "When mentioned" (domyślnie: gdy klucz jest w czacie) albo "By meaning" (gdy ostatnia część czatu jest bliska znaczeniowo; zobacz [[memory]]).
- **Keys**: wpisz słowo, potem Enter albo przecinek; wystarczy jedna forma podstawowa słowa ukraińskiego lub rosyjskiego. **regex keys** zmienia każdy klucz w wyrażenie regularne (klucz zapisany jako `/pattern/` i tak nim jest). Wpis "When mentioned" bez kluczy nigdy nie zadziała.
- **Folder**: tylko porządkuje listę, nigdy nie zmienia tego, kiedy wpis działa ([[memory]]).

## Where it goes

- **Position** (domyślnie "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Bez notatki autora dwie pozycje notatki trafiają na głębokość 4. Gdy preset nie ma miejsca na lore postaci, te wpisy dołączają na końcu bloku systemowego.
- **Role** i **Depth**, tylko dla "In chat at depth": system (domyślnie), user albo assistant; domyślnie głębokość 4, liczona w wiadomościach od końca (0 = po najnowszej).
- **Order** (100): wyższy idzie dalej w swoim miejscu i wygrywa budżet.
- **Ignore budget** (wył.): wstawiany zawsze; nadal zajmuje miejsce.

## Only when…

- **Secondary keys** z **Logic**: "and any of" (jeden musi być, domyślnie), "and all of", "but none of", "but not all of" (nie jest spełniony tylko wtedy, gdy są wszystkie). Najpierw muszą trafić klucze główne. Wpis, który wszedł "By meaning", nadal potrzebuje swoich kluczy pomocniczych.
- **Add condition**: do czterech dodatkowych bloków, łącznie pięć, każdy z własną regułą. Każdy musi być spełniony. Przykład: klucze *zamek*, "but none of" *ruiny*.
- **Chance** (100): szansa, że wpis zadziała, gdy miałby zadziałać; losowana raz na odpowiedź.
- **Only these speakers**: działa tylko wtedy, gdy odpowiedź wypowiada wybrana postać; **Exclude them instead** znaczy "nigdy dla nich".
- **Only speakers with these tags**: to samo według tagów karty.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (zapytania w tle). Nic niezaznaczone znaczy wszystkie. Nowa wersja odpowiedzi liczy się i jako swipe, i jako regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** i **Weather**, tak jak ostatnio odczytał je Dashboard ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** i **Or they learn it when this happens**, albo **Start from a hidden trait** ([[memory]]).

## How long it stays

Liczone w wiadomościach czatu.

- **Stays on once it has fired** (wył.): gdy jego klucze raz trafią w tym czacie, wpis działa dalej do końca czatu. Potrzebuje kluczy. Wycięcie tej wiadomości albo zastąpienie jej swipe'em to kończy. Pomija szansę i cooldown, ale nie opóźnienie.
- **Sticky** (0): pozostaje aktywny przez tyle wiadomości po zadziałaniu, bez nowego losowania szansy.
- **Cooldown** (0): po zadziałaniu wpis czeka tyle wiadomości, zanim znów może zadziałać; ze Sticky czekanie zaczyna się, gdy czas sticky się skończy. Twoja wiadomość i odpowiedź to dwie wiadomości, więc Cooldown 3 pomija następną odpowiedź. Swipe ani regenerate tej samej odpowiedzi nie liczy się jako ponowne zadziałanie. Przykład: Sticky 3, Cooldown 5 utrzymuje pogodę sceny przez trzy wiadomości, potem odpoczywa przez pięć.
- **Delay** (0): nie działa, dopóki czat nie ma tylu wiadomości.

## Groups and chains

- **Group name**: z jednej grupy w jednej rundzie zadziała tylko jeden wpis. Przecinki umieszczają wpis w kilku grupach.
- **Weight** (100): zwycięzca jest losowany, z wagą według tej wartości.
- **Group scoring** ("Book default", "On", "Off"): w losowaniu zostają członkowie, których klucze mają najwięcej trafień.
- **Prioritize in group**: wygrywa z losowaniem; spośród kilku takich wpisów ten z najniższym Order. Członek, który jest jeszcze sticky albo pozostaje włączony, wygrywa ze wszystkimi.
- **Not triggered by other entries**: rekurencja nie może go uruchomić.
- **Does not trigger others**: jego tekst nie jest skanowany w poszukiwaniu kolejnych kluczy.
- **Waits for recursion level** (0 = wył.): działa dopiero od tej rundy rekurencji.

## How its keys match

Pierwsze trzy: "Book default", "On" albo "Off".

- **Case sensitive**: klucz musi wystąpić dokładnie tak, jak go zapisano: bez form słowa, drugiego alfabetu i sprawdzania całych słów. Klucze regex to ignorują: nigdy nie zwracają uwagi na wielkość liter.
- **Whole words**: klucz pasuje do całego słowa, nie do części dłuższego.
- **Word forms**: klucze ukraińskie i rosyjskie pasują do każdej formy; imię pisane wielką literą, z czterech liter lub dłuższe, pasuje też w drugim alfabecie.
- **Scan depth** (0 = wartość księgi): ile ostatnich wiadomości czyta ten wpis.
- **Also scan**: opis, osobowość, scenariusz (mówiącej karty) i persona.
- **Automation id**: zachowany dla ksiąg SillyTavern; Roleplay go nie uruchamia.

## Zakładka Rules księgi

### What it reads

- **Scan depth** (4): ile najnowszych wiadomości jest przeszukiwanych.
- **Include names** (wł.): skan czyta "Imię: tekst", więc imię może być kluczem.
- **Whole words** (wł.), **Word forms** (wł.), **Case sensitive** (wył.): wartości domyślne dla jej wpisów.
- "If too few entries fire": **Min activations** (0 = wył.) czyta głębiej w czacie, aż zadziała tyle wpisów; **Min activations max depth** (0 = cały czat) ogranicza, jak daleko.

### How much fits

- **Context %** (25): miejsce zaczyna się od jednej czwartej kontekstu modelu, minus długość jego odpowiedzi. Wyższa liczba je powiększa; niższa go nie zmniejsza.
- **Budget cap** (0 = brak): twardy limit, w znakach (około czterech na token).
- **Overflow alert**: zachowany, ale na razie nie pokazuje ostrzeżenia; What fired wymienia, co obciął budżet.

### Order and chains

- **Insertion strategy**: "Character first" (domyślnie: księgi kart czatu zajmują miejsce pierwsze i idą pierwsze), "Global first" albo "Evenly" (liczy się tylko Order).
- **Group scoring** (wył.): wartość domyślna dla jej wpisów.
- **Recursive scan** (wł.): tekst wpisów, które zadziałały, jest przeszukiwany w poszukiwaniu kolejnych kluczy.
- **Max recursion** (2): rundy skanu łącznie, wliczając pierwszą, więc 2 pozwala wpisom raz uruchomić inne wpisy; 0 znaczy 3.

### Wrapper text

- **Format template** (puste: wpisy trafiają takie, jakie są): obejmuje każdy wpis księgi; `{{original}}` oznacza tekst wpisu. "Use default" ustawia `[Relevant lore: {{original}}]`.

Limity "By meaning" (ile wpisów, jak blisko) nie mają tu ustawienia; zobacz [[memory]].
