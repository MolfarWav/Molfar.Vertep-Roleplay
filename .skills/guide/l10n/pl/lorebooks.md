<!-- source: bc29defb4783 -->
# Lorebooki

Lorebook przechowuje krótkie notatki o świecie: miejsca, ludzi, zasady, rzeczy. Każda notatka to **wpis**, który dołącza do zapytania do modelu tylko wtedy, gdy czat go potrzebuje. Przeczytaj tę stronę, by zbudować świat albo zobaczyć, skąd postać coś wiedziała.

Używaj go do stałych faktów, które mają znaczenie tylko wtedy, gdy się pojawią; [[memory]] porównuje go z kartą, Soul, Litopys i Data Bank.

## Gdzie są księgi

Sekcja **Lorebooks** wymienia wszystkie księgi. **+** nad listą tworzy pustą księgę, księgę z Molfarem albo importuje plik; lejek zatrzymuje tylko księgi globalne, własne, udostępnione lub niepodłączone. Otwarta księga ma zakładki **Entries**, **Rules** (jej ustawienia) i **Used by** (jej karty). Księgi karty są na jej zakładce **Lorebook** w edytorze karty; w czacie **Backstage** otwiera je nad czatem.

**Zapisywanie.** Książka zapisuje się jak karta. Dopóki coś nie jest zapisane, na dole widnieje pasek z **Save changes**: jeden pasek dla całej książki, jej wpisów i reguł. **Show changes** wyświetla każdy zmieniony, nowy i usunięty wpis wraz z tym, czym był i czym jest teraz, a **Put back** przywraca tylko ten jeden. **Discard** odrzuca wszystko, a **Bring them back** cofa to. Otwarcie innej książki lub wyjście najpierw pyta. Eksport zapisuje zapisaną książkę, więc również pyta o niezapisane zmiany.

## Jak księga trafia do czatu

Czat czyta razem:

- każdą księgę z włączonym przełącznikiem **Global**;
- własną księgę karty i księgi, które karta podłącza (zakładka **Lorebook**: "Add a book…", "New book", "Replace…", "Unlink");
- w grupie własne księgi grupy (zakładka **Lore**) i księgi członków, tak jak mówi **Members' books**: "All members' books" (domyślnie), "Only the speaker's books" albo "None of the members' books";
- księgi twojej persony (jej zakładka **Lorebooks**);
- księgę świata czatu, pisaną przez World DM ([[world-dm]]); nie ma jej na liście Lorebooks.

Tablica promptu może wyłączyć księgę dla jednego czatu ([[canvas]]). Kilka ksiąg dzieli jedno miejsce w prompcie, a największa **Scan depth** spośród nich obowiązuje wszystkie. Wyeksportowana karta zabiera ze sobą własną księgę, nie podłączone.

## Jak wpis się dostaje

1. **Skan.** Przed każdą odpowiedzią aplikacja czyta najnowsze wiadomości (**Scan depth**, domyślnie 4; ukryte są pomijane) i wiadomość, którą wysyłasz. **Include names** dodaje imiona mówiących; notatka autora dołącza przez swój przełącznik "Include in World Info scan".
2. **Klucze.** Wpis **When mentioned** zadziała, gdy jeden z jego kluczy jest w tym tekście, domyślnie jako całe słowo. Klucz ukraiński lub rosyjski pasuje do każdej formy swojego słowa (słowa z trzech liter lub krótsze tylko tak, jak są zapisane), a imię pisane wielką literą pasuje też w drugim alfabecie: *Kael* znajduje «Каел». Klucz z kilku słów wymaga ich obok siebie, w tej kolejności.
3. **Warunki.** Klucze pomocnicze, szansa, mówiący, scena i liczniki czasu mogą go jeszcze wstrzymać ([[lorebook-entries]]).
4. Wpisy **Always on** trafiają do każdej odpowiedzi; wpisy **By meaning** działają, gdy czat jest bliski znaczeniowo, z modelem embeddingów ([[memory]]).
5. **Rekurencja.** Przy włączonym **Recursive scan** (domyślnie) skanowany jest też tekst wpisów, które zadziałały, więc jeden wpis może wciągnąć inny.
6. **Miejsce.** Wpisy dzielą budżet, około jednej czwartej kontekstu modelu. Wyższy **Order** zajmuje miejsce pierwszy; wpis, który się nie mieści, zostaje pominięty, a krótszy może się jeszcze zmieścić. **Ignore budget** trafia zawsze.
7. **Umieszczenie.** Każdy wpis idzie na swoją **Position**; w obrębie jednego miejsca niższy Order jest pierwszy.

## Co zadziałało

**What fired** (menu **Story** nagłówka czatu) pokazuje, co weszło do ostatniej odpowiedzi, co wstrzymano i dlaczego ([[memory]]). W księdze **Test triggers** sprawdza wklejoną wiadomość ("Use chat" pożycza liczniki i kartę czatu); **Active in the open chat**, w menu "More" listy ksiąg, sprawdza otwarty czat. Oba czytają tylko klucze i nigdy nie losują szansy.

## Import, eksport, tłumaczenie

Import przyjmuje własne pliki aplikacji i pliki World Info z SillyTavern; wpisy bez tekstu są pomijane. Export (⋮ nad listą albo w księdze) zapisuje jedną księgę albo wszystkie w zipie, w formacie aplikacji, z wyłączonym Global. **Translate this lorebook** (menu "More" księgi) zachowuje stare klucze obok nowych.

## Molfar i twoje księgi

**+**, **Create with Molfar** nad listą ksiąg buduje księgę razem z tobą. Molfar może też dodawać, zmieniać i usuwać wpisy, utworzyć księgę i ją podłączyć. Pokazuje taką zmianę w swoim czacie i zapisuje dopiero, gdy naciśniesz **Apply**; dla wspólnej księgi karta podaje, do ilu innych kart, grup, person i czatów ona trafia. Cofnięcie też pyta o zgodę. Księgę świata czatu edytuje się w zakładce World. Dużą pracę, taką jak cały świat, może zapisać prosto do pliku; jego odpowiedź mówi, co się zmieniło. Zobacz [[characters]], [[vertep:molfar]].
