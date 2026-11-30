<!-- source: 14d1852848aa -->
# Wo Roleplays Einstellungen sind

Roleplay hat keine einzige Einstellungsseite für alles. Einstellungen liegen nahe bei dem, was sie ändern, und zwei davon sind in den Haupt-Einstellungen von Molfar Vertep. Diese Seite ist ein Wegweiser.

## Zwei Settings, nicht verwechseln

- **Die Haupt-Settings** von Molfar Vertep (das Zahnrad der ganzen Seite): Modelle und Verbindungen, Backups des gesamten Profils, Updates. Wähle und teste Modelle dort; siehe [[vertep:settings]] und [[vertep:models]]. Markierte Modelle erscheinen dort als Schnellwechsel in einem Chat.
- **Roleplay settings**: der Button „Roleplay settings“ in der Home-Kopfzeile (auf einem Telefon im Menü). Die Haupt-Settings listen diese App auch: Unter „App-Einstellungen“ oben tippst du die App an (dort heißt sie „Vertep“), und sie öffnet sich auf dieser Seite. Er hat elf Abschnitte: Appearance, Chat Behavior, Streaming, Themes, Prose Colors, Custom CSS, Card tasks, Helper models, Import, Data und Guide. Ein Suchfeld oben filtert sie.

Was die Abschnitte kurz tun: Appearance ist Sprache, Schriften, Chatbreite und Avatare; Chat Behavior hat Schalter wie Senden mit Enter, das Bestätigen von Löschungen sowie „Spell check in the message box“ und „Autocorrect in the message box“ (beide standardmäßig aus: Spell check unterstreicht falsch geschriebene Wörter und bietet Korrekturen an, was bei erfundenen Namen viel Rot bedeutet; Autocorrect lässt die Tastatur Wörter ändern, was auf einem Telefon mit Sternchen, Anführungszeichen und Makros kollidieren kann; sie gelten für das Nachrichtenfeld und den erweiterten Editor); Streaming wählt, ob Antworten beim Schreiben oder erst fertig angezeigt werden; Card tasks wählt das Modell, das Kartenhelfer („Structure it“, „Fill empty“) nutzen, wenn eine Karte kein eigenes hat; *Helper models* ist eine nur lesbare Liste jedes Hintergrundhelfers (der Dashboard-Sensor, die Soul-Bewertung, „Structure it“ und „Fill empty“, der World DM nach Antworten, der World-Aufbau, Währenddessen, Direction, die Library, Briefe aus Karten und die Agenten) mit dem Modell, das jetzt läuft, und woher es kommt: aus der eigenen Einstellung, dem Dashboard-Sensor, dem World DM, der Library, dem Modell des Chats oder dem Standard der App. Ein Helfer, dessen eigenes Feld leer ist, übernimmt das des nächsten, sodass ein Feld bestimmen kann, womit mehrere Helfer laufen: Das Sensor-Modell des Dashboards betreibt auch die Soul-Bewertung, „Structure it“, „Fill empty“ und die Agenten, wenn deren eigene leer sind, sowie den World DM und Währenddessen, wenn die Welt dafür kein Modell hat. Jede Zeile sagt, wo ihr Modell zu ändern ist. Dieselbe Zeile „Model in force: X (from)“ steht unter dem Sensor-Modell des Dashboards und dem Modell der Card tasks; Import holt Presets, Charaktere, Lorebooks, Chats und ein Backup-ZIP (ein SillyTavern-Preset kommt mit seinen Auswahllisten als Choices an, die Erklärungen des Autors als Notizen und seine „nicht anfassen“-Blöcke gesperrt, und seine Variablen funktionieren wie dort, einschließlich eines Werts, der andere Makros enthält; ein aus Roleplay exportiertes Preset kommt mit allen seinen Choices zurück). „Backup-ZIP“ nimmt auch einen gezippten SillyTavern-Datenordner an, oder das ZIP aus SillyTaverns „Download Backup“: Charaktere, Lorebooks, Presets, Personas, Gruppen und Chats kommen herein (eine Gruppe behält ihre Mitglieder anhand der Dateinamen ihrer Karten, welche davon ausgeschaltet sind, wie die Gruppe antwortet und ihre eigenen Chats; ein Mitglied, dessen Karte nicht im ZIP ist, steht in den Import-Hinweisen), und der Sprite-Ordner eines Charakters (`characters/<Name>/joy.png` und ähnliche) wird zu den Ausdrucksbildern dieses Charakters. Eine große Bibliothek wird in mehreren Teilen nacheinander gesendet, und Bilder, die keine Karten sind (Hintergründe, Vorschaubilder), werden ausgelassen, ebenso Chat-Backups, Vektorindizes, installierte Erweiterungen (ihre gespeicherten Regex-Skripte bleiben), Benutzerdateien und Schlüssel. Ein einzelner Chat von mehr als etwa 3 MB wird als nicht importiert aufgeführt: Importiere diesen einen separat mit „Chats“; Data exportiert und stellt Roleplays eigene Daten als ZIP wieder her (das ganze Profil wird durch das Backup der Haupt-Settings gesichert); Guide zeigt oder verbirgt die kurzen Touren und „What's new“.

## Einstellungen, die anderswo in Roleplay liegen

- **Dashboard**: sein Button „Settings“, mit den Tabs Sensor, Event vocabulary, „What the model sees“ und „Tune with Molfar“. Siehe [[dashboard]].
- **Litopys**: das Zahnrad „Litopys settings“ in der Library. Siehe [[litopys]].
- **World DM**: das World-Sheet in der Chat-Kopfzeile und der Bereich World; „World settings“ enthält das DM-Modell. Siehe [[world-dm]].
- **Agents**: die Bretter Agents und „Agent sets“ des Canvas und der Agents-Tab des Chats. Siehe [[agents]].
- **Prompt und Sampling**: der Bereich **Presets** (Abschnitte, die du umschalten kannst, Variablen, Sampler und ein Blick auf die endgültige Anfrage) und das Prompt-Brett des Canvas für einen Chat. Das Preset-Panel eines Chats zeigt unter dem Namen des Presets eine Zeile „Works with“: die Funktionen dieses Chats, für die das Preset Regeln hat (Dashboard, Litopys, World DM, Würfel ...), und welche davon in diesem Chat aus sind.
- **Das Eigene einer Karte**: ihre Editor-Tabs, einschließlich Farben, Regex und erweiterter Optionen. Siehe [[characters]].
- **Lorebooks**: Jedes Buch hat seine eigenen Regeln (Scan-Tiefe, Größendeckel, Global-Schalter). Siehe [[memory]].
- **Die Inbox** hat Schalter pro Art, was als auf dich wartend zählt: der Block Notices in den Litopys-Einstellungen (Fakten, Porträtblöcke, Gewohnheiten, Quests, Fehler); den für Seelen gibt es im Reiter Soul. Jede Art hat in den Hinweisen des Chats ihre eigene Farbe (siehe [[litopys]]).

## Tools

Der Bereich **Tools** ist eine Reihe von Tabs, gruppiert als Panels (Plugin-Panels wie Tool Calling), Text & voice und System.

- **Regex**: Suchen-und-Ersetzen-Skripte, die nur an den Stellen arbeiten, an denen du sie einschaltest. Ein Skript ohne Flags im Feld Flags ersetzt nur den ersten Treffer (füge `g` für jeden Treffer hinzu; ein SillyTavern-Import behält, was das Muster sagte). Ein Skript, das zu lange braucht oder dessen Ergebnis in einer Nachricht auf über etwa drei Millionen Zeichen anwachsen würde (ein Muster, das überall auf eine leere Zeichenkette passt, mit einem Wrapper als Ersatz), wird übersprungen und der Text wird so angezeigt, wie er war.
- **Translation**: Anbieter, zwei Sprachen und ein Auto-Übersetzungsmodus; übersetzt auch den offenen Chat.
- **Image Generation**: Das Chat-Modell beschreibt die Szene und ein Bildmodell zeichnet sie. Standardmäßig aus. Mit interaktivem Modus prüfst du jeden Prompt zuerst.
- **TTS**: liest Antworten vor. Standardmäßig aus.
- **Data Bank**: Textdokumente für den Abruf ([[memory]]).
- **Backgrounds**: die Bilder hinter deinen Chats.
- **MCP**: Werkzeugserver, die von der Engine geteilt werden. Jeder startet in dieser App aus; schalte ein, was du brauchst.
- **Plugins**: zeigt, welche Plugins hinter der App laufen und was jedes tun darf. Installieren, Aktivieren und Deaktivieren geschehen mit dem Plugins-Button in Molfar Vertep, nicht hier.
- **Tool Calling** (in Panels): lässt das Modell beim Schreiben Werkzeuge nutzen. Dice Roller und Picture sind eingebaut und bleiben aus, bis du sie einschaltest.

Außerdem: **Shortcuts** enthält Schnellantworten, die selbstständig bei Ereignissen laufen können; Themes ändern die Farbpalette sofort, Prose Colors färben Rede und Erzählung um, und Custom CSS wird zuletzt angewendet. Ein Chat kann außerdem sein eigenes CSS haben: im Chat **More** > **Chat CSS**. Es zeigt sich, während du tippst, gilt nur für diesen Chat und hat Vorrang vor dem globalen Custom CSS und dem CSS der Karte.

Zurück zum [[index]].
