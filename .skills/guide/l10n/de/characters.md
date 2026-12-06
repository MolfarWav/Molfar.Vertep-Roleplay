<!-- source: 6ac4197530c9 -->
# Charaktere, Personas und Gruppen

Alles, womit du spielst, lebt in vier Bereichen: Characters, Groups, Personas und Marketplace. Diese Seite erklärt, wofür jeder da ist; die Hilfeartikel *Your characters*, *The card editor tabs* und *Groups of characters* enthalten die Details.

## Karten

Eine Karte ist ein Charakter: Beschreibung, Persönlichkeit, Szenario und eine erste Nachricht. Ein Tag wie `group: Guild of Ravens` oder `faction: Guild of Ravens` ordnet den Charakter der Karte auch dieser Gruppe zu, sodass ein der Gruppe mitgeteiltes Erinnerungsfaktum ihnen bekannt ist ([[litopys]]). Der Bereich Characters zeigt deine Karten als Raster oder Liste, mit Suche, Tags, Ordnern, Favoriten (ein Stern) und mehreren Sortierungen. Öffne eine Karte, um sie zu bearbeiten. Änderungen bleiben in einem Entwurf, bis du auf "Save changes" klickst; beim Verlassen mit ungespeicherten Änderungen wirst du zuerst gefragt.

Der Editor hat sechs Tabs:

- **Core**: der Kartentext, Dialog und Begrüßung.
- **Profile**: dieselbe Beschreibung, aufgeteilt in strukturierte Felder (Identität, Aussehen, Ziele). Jedes Speichern schreibt sie zurück in den Kartentext. Eine Erzählerkarte kann hier eine ganze Besetzung beschreiben. Siehe "Der Reiter Profile" unten.
- **Soul**: wie der Charakter auf dich reagiert, plus Gewohnheiten. Siehe [[soul]].
- **Memory**: abgeschlossene Chats, an die sich der Charakter erinnert. Siehe [[memory]].
- **Lorebook**: Bücher, die mit dieser Karte verknüpft sind.
- **More**: Farben und Stimmen, Sprites (siehe [[sprites]]), Galerie, Regex, erweiterte Einstellungen.

Eine Karte kann mehrere Charaktere gleichzeitig spielen (ein Erzähler oder Spielleiter). Unter Colors gibt "Voices" jedem Sprecher seine eigene Farbe. Wenn du keine Voices auflistest, erledigt der Chat das für dich: Eine Karte, die mehrere Charaktere enthält (Abschnitte nach jedem benannt), färbt die Zeilen jedes Charakters von selbst ein, jeweils mit einer anderen Farbe, die beim Chat gespeichert bleibt. In jedem anderen Chat öffne das Chat-Menü, "Voice colors", und schalte den Schalter ein; "Spread colors" gibt jedem, den du nicht ausgewählt hast, eine andere Farbe. Dafür braucht es das Relationship-Dashboard, das die Liste der Charaktere liefert. Wenn Voices eingefärbt sind, bekommt eine Zeile die Farbe ihres Sprechers: der Name, mit dem sie beginnt ("Rhea:"), ein Name neben einem Sprechverb ("— Nein, — sagt Esh") oder ein sie oder er, das auf den einen Charakter dieses Geschlechts zeigt, der früher in derselben Antwort genannt wurde ("— Gut, — sagt sie"). Ein Sprecher, der gar nicht auf der Liste steht (ein Passant, der nur in der Geschichte genannt wird), bekommt eine eigene Farbe, jedes Mal dieselbe, abseits der schon benutzten Farben. Jemand ganz ohne Namen ("— Setz dich, — sagt die Frau mit der Brille und sieht Natsumi an") behält die Farbe des Themes: Ein Name weiter hinten in der Erzählung leiht ihm seine Farbe nicht. Eine Zeile ohne Namen behält die Farbe des vorherigen Sprechers; bevor jemand genannt wird, bleibt die Farbe des Themes. Nennt die Geschichte einen Charakter mit einem anderen Namen als die Karte (die Karte heißt "Aphrodite", die Geschichte sagt "Ada"), kann der Chat zwei Personen auflisten und sie getrennt färben. Zwei Wege, sie zu einer zu machen: Im Relationship-Dashboard das Menü des Charakters öffnen und "Same person as..." wählen, oder der Karte eine Zeile wie "Also called: Ada" hinzufügen, damit der Name ab der ersten Antwort bekannt ist. Ein kurzes Wort in Anführungszeichen mitten im Satz ("nannte es «Verrat» und ging") wird als Begriff gelesen, nicht als Rede, und nicht gefärbt. Um zu sehen, warum eine Zeile ihre Farbe bekam, öffne das Chat-Menü, "Voice colors", und schalte "Show who speaks and why" ein: Ein kleines Zeichen nach jedem Zitat nennt den Sprecher und die Regel.

## Der Reiter Profile

Der Tab ist ein Formular, das Description und Personality der Karte schreibt, also das, was Chats lesen. Er öffnet mit einer Zeile, die das sagt, und dem Schalter "Free write" darunter: Mit Free write an schreibst du Description und Personality selbst, und die Felder hören auf, sie zu ändern (sie bleiben erhalten, aber Chats sehen sie nicht). "Structure it" anzunehmen schaltet Free write wieder aus.

Jeder Abschnitt außer Identity und Notes hat einen Schalter "In chats". Ein ausgeschalteter Abschnitt behält seine Felder, schreibt aber keinen Text, sodass Chats ihn nicht sehen und jeder Chat weniger Tokens trägt; "Fill empty" überspringt ihn ebenfalls. Sexuality, Trauma und Circles starten aus, bis du sie einschaltest oder ausfüllst.

Drei Buttons stehen unter dem Panel "Models", jeder mit dem verwendeten Modell darunter:

- "Structure it" sortiert den Text der Karte in die Felder. Es liest eine lange Karte in Teilen.
- "Fill empty" schlägt Werte nur für leere Felder vor. Das Porträt geht nur mit den Appearance-Feldern mit, zum Bildmodell; alles andere geht ohne das Bild zum Textmodell. Eine Anfrage für beides sind zwei Aufrufe und ein Vorschlag zum Prüfen. Bei einer Karte, die länger als das Fenster des Modells ist, liest es die Teile, die für die gefüllten Felder zählen (der Personality-Text für Eigenschaften, Ängste und Ziele, die Description für Aussehen und Hintergrund), und der Vorschlag sagt, wie viel der Karte es gelesen hat.
- "Read from picture" schreibt die Appearance-Felder aus dem Porträt oder einem von dir angehängten Bild neu. "Rewrite fields that are already filled" ist angehakt, solange du es nicht abhakst, und das Fenster merkt sich deine Wahl.

"Models" enthält zwei Auswahlen für diese Karte, gespeichert mit "Save changes": das Textmodell (Structure it, Fill empty, die Soul-Bewertung) und "Reading the portrait". "Don't send the portrait" hält Fill empty text-only; Read from picture funktioniert trotzdem. Eine Auswahl für jede Karte findest du in den Roleplay-Einstellungen, "Card tasks".

## Personas

Eine Persona bist du: Name, Pronomen, Beschreibung, Avatar. Das Modell sieht sie überall, wo der Prompt vom Benutzer spricht. "Use this persona" macht sie zu deiner Standardpersona und wechselt den offenen Chat auf sie. Eine Persona kann eigene Lorebooks mitführen und an ausgewählte Charaktere gebunden werden, sodass neue Chats mit ihnen mit ihr beginnen. Der Tab Lorebooks einer Persona listet die Bücher auf, die sie mitführt (öffne eines, hebe die Verknüpfung auf, füge weitere aus einer durchsuchbaren Liste hinzu oder beginne ein neues). Eine Persona kann ein eigenes Buch haben ("New book" auf einem leeren Tab erstellt es, "Replace" tauscht es aus): Es reist in der Datei der Persona mit, sodass Export und Backup es mitführen und das Importieren der Datei auf einem anderen Gerät es verknüpft zurückbringt. Bücher, die sie nur verknüpft, bleiben in der Bibliothek jenes Geräts; eine Verknüpfung, deren Buch fehlt, erscheint als Zeile "Not in your library", die du entfernen kannst. Der Import auf dem Bildschirm Personas übernimmt eine Persona aus einer anderen App (ein Name und eine Beschreibung), ein Backup mehrerer oder eine Liste `{ name: description }`; eine Persona, die Bücher nennt, die du noch nicht importiert hast, wird trotzdem importiert, mit einem Hinweis, welche fehlen.

## Gruppen

Eine Gruppe fasst mehrere Charaktere in einem Chat zusammen. "New group" öffnet eine Auswahl (Suche, Favoriten, Tags, Reihenfolge des Sprechens); "Next" erstellt die Gruppe und öffnet deren Editor, wo "Start chat" den ersten Chat beginnt. Der Editor hat Overview, Members, Scene, Turns, Direction, Lore und Chats. Der Reiter Direction und die Leiste in einem Gruppenchat werden in [[direction]] beschrieben. Der Reiter Turns legt fest, wer antwortet: Narrator (eine Antwort spricht für alle) oder Each in turn. Eine neue Gruppe startet als Narrator.

Der Tab Turns hat außerdem **How they talk**: **Interruptions** (Mitglieder fallen ins Wort, reden durcheinander oder ignorieren eine Frage, wenn es zu ihrem Charakter passt), **Own goals** (Mitglieder widersprechen, verhandeln oder lehnen ab, wenn ein Plan gegen ihre Persönlichkeit geht, selbst wenn das Spannung mit dir erzeugt) und **Draw in quiet members** (wer eine Weile still war, bekommt mehr Gelegenheiten zu antworten, und eine erzählte Szene wird gebeten, ihn einzubeziehen). Die ersten beiden sind Off, Can oder Should: Can erlaubt es, wenn es zur Szene passt, Should erwartet es, und wenn jede Antwort zu einem Streit wird, geh zurück zu Can. Neue Gruppen starten mit Can und Draw in an; ältere Gruppen lassen alles aus, bis du es einschaltest. Der Turns-Button des Chats kann sie für einen einzelnen Chat ändern, und der New chat-Dialog einer Gruppe hat dieselben drei unter **How they talk** (geschlossen, zeigt "group default", bis du eines änderst), sodass ein Chat mit eigenen starten kann. Öffne im Tab Members den Abschnitt "In this group" eines Mitglieds, um ihm eine **voice** zu geben, die nur diese Gruppe verwendet: bis zu zwei Sprachgewohnheiten (spricht in Fragmenten, stellt nie Fragen) und bis zu fünf Beispielzeilen. Ein paar Zeilen lehren den Rhythmus besser als Adjektive, und verschiedene Charaktere sollten auf dieselbe Nachricht unterschiedlich antworten.

Eine Gruppe ist keine Karte: Das Löschen einer Gruppe löscht ihre Chats, nie ihre Mitglieder. Mitglieder ohne eigene Farbe bekommen automatisch verschiedene Farben.

## Karten bekommen

- "Import card" akzeptiert PNG- oder JSON-Dateien, eine oder viele, und Links zu Chub, RisuRealm, CharaVault, Botbooru oder einer direkten Datei.
- Der Marketplace durchsucht mehrere Quellen auf einmal; öffne ein Ergebnis, um die vollständige Karte zu lesen, bevor du importierst. Jede Quelle hat ihre eigene Sortierreihenfolge und ihren eigenen Adult-Filter, und manche erfordern einen manuellen Download.
- Export schreibt eine PNG mit der Karte darin.
- "With Molfar" auf Home (und in Lorebooks) bittet Molfar, mit dir eine Karte oder ein Lorebook zu entwerfen. Siehe [[vertep:molfar]].

## Briefe von Karten

Eine Karte, die du eine Weile nicht gespielt hast, kann dir eine kurze Nachricht in ihrer eigenen Stimme schreiben. Die Nachricht landet im Posteingang (Homes "Waiting on you", der Posteingangs-Button in der Leiste) als grüner Letter. Ihn zu öffnen zeigt den ganzen Brief in einem Reader: wer geschrieben hat, wann und warum. Ein gelesener Brief verlässt den Zähler, bleibt aber im Posteingang, ausgegraut und als Gelesen markiert, bis du ihn entfernst. Im Reader öffnet **Reply in the chat** den alten Chat (oder **Reply in a new chat** startet einen mit der Karte), mit dem Brief zitiert im Nachrichtenfeld, damit du darunter antworten kannst; nichts wird gesendet, bis du es sendest, und der Brief ist erledigt. Ein Brief von einer Karte ohne Soul hat außerdem **Open the Soul tab**. **Dismiss** löscht den Brief, **Stop letters** stoppt das Schreiben dieser Karte. Ein Brief schreibt nie von selbst in einen Chat und erfindet nie Ereignisse.

Er ist **aus, bis du ihn einschaltest**. Solange er aus ist, steht oben im Bereich Characters und in Homes "Waiting on you" eine grüne Karte "Let your characters write to you": **Turn on** schaltet ihn sofort ein, **Not now** blendet die Karte endgültig aus. Die Zahlen (Tage der Untätigkeit, Briefe pro Tag, Tage zwischen Briefen einer Karte, das Schreibmodell) und die Karten, die du gestoppt hast, findest du unter Characters, More, Letters from cards. Briefe werden alle paar Stunden geprüft, während die App geöffnet ist: ein Chat, der 14 Tage untätig ist, eine Karte, die du 14 Tage nie gespielt hast, und eine gespielte Karte ohne Soul (einmal). Wenn das Schreibmodell dreimal hintereinander fehlschlägt (oder keines eingestellt ist), zeigt der Posteingang einen roten "Letters"-Fehler mit dem Grund, und Open bringt dich zu den Letters-Einstellungen; ein eintreffender Brief, ein anderes Modell oder das Ausschalten der Briefe behebt ihn.

## Porträts für Karten ohne eines

Eine Karte ohne eigenes Bild (nichts oder der Standard-Avatar) kann gezeichnet werden. **Eine Karte:** Im Karten-Editor öffnet "Draw" unter dem Porträt einen Dialog: Wähle das Bildmodell, ein Textmodell (das Card-tasks-Modell) schreibt eine Beschreibung der Karte, die du bearbeiten kannst, und das Bildmodell zeichnet sie. Das Bild geht sofort in die Galerie der Karte und "Use as portrait" macht es zum Avatar. **Viele Karten:** Characters, More, "Draw missing portraits (N)" fragt nach dem Modell und zeichnet sie dann nacheinander über die Fortschrittskarte; Cancel stoppt zwischen den Karten, und eine fehlgeschlagene Karte wird mit dem Grund aufgeführt.

"Draw with" listet die Bildmodelle von Settings > Images auf: ein lokales ComfyUI oder Forge neben API-Modellen. Die erste Wahl ist das eigene Bildmodell der App (Extensions > Image generation); eine Auswahl hier wird nur für Porträts gemerkt, und das "Generate image" einer Persona (Personas, das Porträt der Persona) bietet dasselbe "Draw with" und teilt die Auswahl. Ein tag-trainiertes Modell bekommt eine Zeile Tags, ein API-Modell einen Absatz. Eine Karte mit nur einem Namen hat nichts zu beschreiben, und der Dialog sagt das. Die Bildgenerierung muss an sein (Extensions); die Dialoge sagen das und öffnen Extensions auf seinem Image Generation-Tab.

## Was eine Karte nicht enthält

Der Zustand von Dashboard, Kapiteln und Fakten gehört zu jedem Chat, nicht zur Karte. Der Memory-Tab der Karte (beibehaltene Gewohnheiten, "How they changed") ist ebenfalls nicht Teil der Karte und erscheint nie in einem Export. Die Soul hingegen wird in der Karte gespeichert.

Weiter: [[first-story]] für den ersten Chat oder [[soul]] für das Reaktionsprofil.
