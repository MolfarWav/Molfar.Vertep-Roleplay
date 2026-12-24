<!-- source: 959f0ae9c7f7 -->
# Wo Roleplays Einstellungen sind

Roleplay hat keine einzige Einstellungsseite für alles. Einstellungen liegen nahe bei dem, was sie ändern, und zwei davon sind in den Haupt-Einstellungen von Molfar Vertep. Diese Seite ist ein Wegweiser.

## Zwei Settings, nicht verwechseln

- **Die Haupt-Settings** von Molfar Vertep (das Zahnrad der ganzen Seite): Modelle und Verbindungen, Backups des gesamten Profils, Updates. Wähle und teste Modelle dort; siehe [[vertep:settings]] und [[vertep:models]]. Markierte Modelle erscheinen dort als Schnellwechsel in einem Chat.
- **Roleplay settings**: der Button „Roleplay settings“ in der Home-Kopfzeile (auf einem Telefon im Menü). Die Haupt-Settings listen diese App auch: Unter „App-Einstellungen“ oben tippst du die App an (dort heißt sie „Vertep“), und sie öffnet sich auf dieser Seite. Er hat diese Abschnitte: Appearance, Chat behaviour, Streaming, Themes, Text colours, Custom CSS, Import, My data und Guide. Das Suchfeld oben findet Einstellungen und Aktionen, auch nach anderen Wörtern, und springt zur Zeile. Slider haben −- und +-Buttons und ein Zurücksetzen.

Was die Abschnitte kurz tun: Appearance ist Sprache, Schriften, Chatbreite und Avatare; Chat behaviour hat Schalter in den Gruppen How I write, What stands under messages, Pictures and the map und More, wie Senden mit Enter, „Ask before deleting chats“, „Character sprites“ sowie „Spell check in the message box“ und „Autocorrect in the message box“ (beide standardmäßig aus: Spell check unterstreicht falsch geschriebene Wörter und bietet Korrekturen an, was bei erfundenen Namen viel Rot bedeutet; Autocorrect lässt die Tastatur Wörter ändern, was auf einem Telefon mit Sternchen, Anführungszeichen und Makros kollidieren kann; sie gelten für das Nachrichtenfeld und den erweiterten Editor); Streaming wählt, ob Antworten beim Schreiben oder erst fertig angezeigt werden; eingegebenes Custom CSS bleibt erhalten, wenn du den Abschnitt verlässt, und zeigt „Not applied yet“, bis du es anwendest. Die Modelle für Chat und Helfer sind nicht hier: sie sind in **Game setup → Models**, wo jede Karte sagt, welches Modell jetzt läuft und woher es kommt („Character writing“ bedient „Structure it“, „Fill empty“ und die Soul-Bewertung). Import holt Presets, Charaktere, Regex-Skripte, Lorebooks und Chats (ein SillyTavern-Preset kommt mit seinen Auswahllisten als Choices an, die Erklärungen des Autors als Notizen und seine „nicht anfassen“-Blöcke gesperrt, und seine Variablen funktionieren wie dort, einschließlich eines Werts, der andere Makros enthält; ein aus Roleplay exportiertes Preset kommt mit allen seinen Choices zurück). Ein Backup-ZIP wird in **My data** wiederhergestellt (Import hat einen Button, der dich dorthin bringt). **Restore** dort sagt zuerst, was in der Datei ist, und fragt nach. Es nimmt auch einen gezippten SillyTavern-Datenordner an, oder das ZIP aus SillyTaverns „Download Backup“: Charaktere, Lorebooks, Presets, Personas, Gruppen und Chats kommen herein (eine Gruppe behält ihre Mitglieder anhand der Dateinamen ihrer Karten, welche davon ausgeschaltet sind, wie die Gruppe antwortet und ihre eigenen Chats; ein Mitglied, dessen Karte nicht im ZIP ist, steht in den Import-Hinweisen), und der Sprite-Ordner eines Charakters (`characters/<Name>/joy.png` und ähnliche) wird zu den Ausdrucksbildern dieses Charakters. Eine große Bibliothek wird in mehreren Teilen nacheinander gesendet, und Bilder, die keine Karten sind (Hintergründe, Vorschaubilder), werden ausgelassen, ebenso Chat-Backups, Vektorindizes, installierte Erweiterungen (ihre gespeicherten Regex-Skripte bleiben), Benutzerdateien und Schlüssel. Ein einzelner Chat von mehr als etwa 3 MB wird als nicht importiert aufgeführt: Importiere diesen einen separat mit „Chats“; My data speichert eine Kopie von Roleplays eigenen Daten als ZIP und stellt sie wieder her (das ganze Profil wird durch das Backup der Haupt-Settings gesichert), hat unten **Reset look and settings** und hat „Delete files of deleted chats“: Chats, die vor Version 4.214.0 gelöscht wurden, ließen ihre Aufzeichnungen von Dashboard, Welt und Agenten zurück; dieser Knopf sagt, wie viele es sind, und löscht sie nach deiner Bestätigung endgültig; Guide zeigt oder verbirgt die kurzen Touren und „What's new“.

## Einstellungen, die anderswo in Roleplay liegen

- **Dashboard**: sein Button „Settings“, mit den Tabs Sensor, Event vocabulary, „What the model sees“ und „Tune with Molfar“. Siehe [[dashboard]].
- **Litopys**: das Zahnrad „Litopys settings“ in der Library. Siehe [[litopys]].
- **World DM**: das World-Sheet in der Chat-Kopfzeile und der Bereich World; „World settings“ enthält das DM-Modell. Siehe [[world-dm]].
- **Agents**: die Bretter Agents und „Agent sets“ des Canvas und der Agents-Tab des Chats. Siehe [[agents]].
- **Prompt und Sampling**: der Bereich **Presets** (Abschnitte, die du umschalten kannst, Variablen, Sampler und ein Blick auf die endgültige Anfrage) und das Prompt-Brett des Canvas für einen Chat. Das Preset-Panel eines Chats zeigt unter dem Namen des Presets eine Zeile „Works with“: die Funktionen dieses Chats, für die das Preset Regeln hat (Dashboard, Litopys, World DM, Würfel ...), und welche davon in diesem Chat aus sind.
- **Das Eigene einer Karte**: ihre Editor-Tabs, einschließlich Farben, Regex und erweiterter Optionen. Siehe [[characters]].
- **Lorebooks**: Jedes Buch hat seine eigenen Regeln (Scan-Tiefe, Größendeckel, Global-Schalter). Siehe [[memory]].
- **Die Inbox** hat Schalter pro Art, was als auf dich wartend zählt: der Block Notices in den Litopys-Einstellungen (Fakten, Porträtblöcke, Gewohnheiten, Quests, Fehler); den für Seelen gibt es in den Dashboard-Einstellungen („Tell me about proposed souls“). Jede Art hat in den Hinweisen des Chats ihre eigene Farbe (siehe [[litopys]]).

## Tools

Der Bereich **Tools** ist eine Reihe von Tabs, gruppiert als Tools for the model (Plugin-Panels wie Tool Calling), Text and voice und System.

- **Regex**: Suchen-und-Ersetzen-Skripte, die nur an den Stellen arbeiten, an denen du sie einschaltest. Ein Skript ohne Flags im Feld Flags ersetzt nur den ersten Treffer (füge `g` für jeden Treffer hinzu; ein SillyTavern-Import behält, was das Muster sagte). Ein Skript, das zu lange braucht oder dessen Ergebnis in einer Nachricht auf über etwa drei Millionen Zeichen anwachsen würde (ein Muster, das überall auf eine leere Zeichenkette passt, mit einem Wrapper als Ersatz), wird übersprungen und der Text wird so angezeigt, wie er war.
- **Translation**: Anbieter, zwei Sprachen und ein Auto-Übersetzungsmodus; übersetzt auch den offenen Chat.
- **Image Generation**: Das Chat-Modell beschreibt die Szene und ein Bildmodell zeichnet sie. Standardmäßig aus. Mit interaktivem Modus prüfst du jeden Prompt zuerst.
- **TTS**: liest Antworten vor. Standardmäßig aus.
- **Data Bank**: Textdokumente für den Abruf ([[memory]]).
- **Backgrounds**: die Bilder hinter deinen Chats.
- **MCP**: Werkzeugserver, die von der Engine geteilt werden. Jeder startet in dieser App aus; schalte ein, was du brauchst.
- **Plugins**: zeigt, welche Plugins hinter der App laufen und was jedes tun darf. Installieren, Aktivieren und Deaktivieren geschehen mit dem Plugins-Button in Molfar Vertep, nicht hier.
- **Tool Calling** (in Tools for the model): lässt das Modell beim Schreiben Werkzeuge nutzen. Dice Roller und Picture sind eingebaut und bleiben aus, bis du sie einschaltest.

Außerdem: **Shortcuts** enthält Schnellantworten, die selbstständig bei Ereignissen laufen können; Themes ändern die Farbpalette sofort, Text colours färben Rede und Erzählung um, und Custom CSS wird zuletzt angewendet. Ein Chat kann außerdem sein eigenes CSS haben: im Chat das **⋮**-Menü > **Chat CSS** (auf einem Telefon: **Menu** > **Looks**). Es zeigt sich, während du tippst, gilt nur für diesen Chat und hat Vorrang vor dem globalen Custom CSS und dem CSS der Karte.

Zurück zum [[index]].
