<!-- source: bc29defb4783 -->
# Lorebooks

Ein Lorebook enthält kurze Notizen über eine Welt: Orte, Personen, Regeln, Dinge. Jede Notiz ist ein **Eintrag**, und sie kommt nur dann in die Anfrage an das Modell, wenn der Chat sie braucht. Lies das, um eine Welt aufzubauen oder um zu sehen, warum eine Figur etwas wusste.

Nutze es für feste Fakten, die nur zählen, wenn sie zur Sprache kommen; [[memory]] vergleicht es mit der Karte, der Soul, Litopys und der Data Bank.

## Wo die Bücher liegen

Der Bereich **Lorebooks** listet jedes Buch. Das **+** über der Liste legt ein leeres Buch an, eines mit Molfar oder importiert eine Datei; der Trichter behält nur globale, eigene, geteilte oder nicht verknüpfte Bücher. Ein geöffnetes Buch hat die Tabs **Entries**, **Rules** (seine Einstellungen) und **Used by** (seine Karten). Die Bücher einer Karte stehen auf ihrem Tab **Lorebook** im Karteneditor; in einem Chat öffnet **Backstage** sie über dem Chat.

**Speichern.** Ein Buch wird wie eine Karte gespeichert. Solange etwas nicht gespeichert ist, erscheint unten eine Leiste mit **Save changes**: eine Leiste für das ganze Buch, seine Einträge und seine Regeln. **Show changes** listet jeden geänderten, neuen und gelöschten Eintrag auf, mit dem, was er war, und dem, was er jetzt ist, und **Put back** stellt nur diesen einen wieder her. **Discard** verwirft alles, und **Bring them back** macht das rückgängig. Wenn du ein anderes Buch öffnest oder den Bereich verlässt, wirst du vorher gefragt. Export speichert das gespeicherte Buch, deshalb wird auch dort nach ungespeicherten Änderungen gefragt.

## Wie ein Buch einen Chat erreicht

Ein Chat liest zusammen:

- jedes Buch mit eingeschaltetem **Global**-Schalter;
- das eigene Buch der Karte und die Bücher, die sie verknüpft (Tab **Lorebook**: "Add a book…", "New book", "Replace…", "Unlink");
- in einer Gruppe die eigenen Bücher der Gruppe (Tab **Lore**) und die Bücher der Mitglieder, wie **Members' books** es festlegt: "All members' books" (Standard), "Only the speaker's books" oder "None of the members' books";
- die Bücher deiner Persona (ihr Tab **Lorebooks**);
- das Weltbuch des Chats, vom World DM geschrieben ([[world-dm]]); es steht nicht in der Lorebooks-Liste.

Das Prompt-Board kann ein Buch für einen Chat abschalten ([[canvas]]). Mehrere Bücher teilen sich einen Platz im Prompt, und die größte **Scan depth** unter ihnen gilt für alle. Eine exportierte Karte nimmt ihr eigenes Buch mit, nicht die verknüpften.

## Wie ein Eintrag hineinkommt

1. **Scan.** Vor jeder Antwort liest die App die neuesten Nachrichten (**Scan depth**, standardmäßig 4; ausgeblendete werden übersprungen) und die Nachricht, die du sendest. **Include names** fügt die Namen der Sprechenden hinzu; die Autorennotiz kommt mit ihrem Schalter "Include in World Info scan" dazu.
2. **Schlüssel.** Ein Eintrag **When mentioned** löst aus, wenn einer seiner Schlüssel in diesem Text steht, standardmäßig als ganzes Wort. Ein ukrainischer oder russischer Schlüssel trifft jede Form seines Wortes (Wörter mit drei Buchstaben oder weniger nur so, wie sie geschrieben sind), und ein großgeschriebener Name trifft auch im anderen Alphabet: *Kael* findet «Каел». Ein Schlüssel aus mehreren Wörtern braucht sie nebeneinander, in dieser Reihenfolge.
3. **Bedingungen.** Sekundäre Schlüssel, die Chance, der Sprecher, die Szene und Timer können ihn noch zurückhalten ([[lorebook-entries]]).
4. Einträge **Always on** gehen in jede Antwort; Einträge **By meaning** lösen aus, wenn der Chat ihnen im Sinn nahe ist, mit einem Embeddings-Modell ([[memory]]).
5. **Rekursion.** Mit eingeschaltetem **Recursive scan** (Standard) wird auch der Text ausgelöster Einträge durchsucht, sodass ein Eintrag einen anderen hereinholen kann.
6. **Platz.** Einträge teilen sich ein Budget, etwa ein Viertel des Kontexts des Modells. Höhere **Order** beansprucht zuerst Platz; ein Eintrag, der nicht passt, wird weggelassen, während ein kürzerer noch passen kann. **Ignore budget** geht immer hinein.
7. **Platzierung.** Jeder Eintrag geht an seine **Position**; an derselben Stelle kommt niedrigere Order zuerst.

## Sehen, was ausgelöst hat

**What fired** (das **Story**-Menü der Chat-Kopfzeile) zeigt, was in die letzte Antwort ging, was zurückgehalten wurde und warum ([[memory]]). In einem Buch prüft **Test triggers** eine eingefügte Nachricht ("Use chat" leiht die Timer und die Karte eines Chats); **Active in the open chat** im "More"-Menü der Bücherliste prüft den offenen Chat. Beide lesen nur Schlüssel und würfeln nie die Chance aus.

## Importieren, exportieren, übersetzen

Der Import nimmt die eigenen Dateien der App und World-Info-Dateien von SillyTavern; Einträge ohne Text werden übersprungen. Der Export (das ⋮ über der Liste oder im Buch) speichert ein Buch, oder alle in einer Zip-Datei, im Format der App mit ausgeschaltetem Global. **Translate this lorebook** (das "More"-Menü des Buchs) behält die alten Schlüssel neben den neuen.

## Molfar und deine Bücher

**+**, **Create with Molfar** über der Bücherliste baut ein Buch mit dir. Molfar kann auch Einträge hinzufügen, ändern und löschen, ein Buch anlegen und es verknüpfen. Er zeigt eine solche Änderung in seinem Chat und schreibt nur, wenn du **Apply** drückst; bei einem geteilten Buch nennt die Änderungskarte, wie viele andere Karten, Gruppen, Personas und Chats es erreicht. Auch das Rückgängigmachen fragt nach. Das Weltbuch eines Chats wird im Tab World bearbeitet. Eine große Aufgabe, etwa eine ganze Welt, schreibt er unter Umständen direkt in die Datei; seine Antwort sagt, was sich geändert hat. Siehe [[characters]], [[vertep:molfar]].
