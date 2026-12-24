<!-- source: d4d3ff4bfd39 -->
# Einstellungen eines Lorebook-Eintrags

Jede Einstellung eines Lorebook-Eintrags und seines Buchs, in der Reihenfolge des Editors, mit ihrem Standardwert. Nutze das, wenn ein Eintrag zu oft, zu selten oder an der falschen Stelle auslöst; [[lorebooks]] erklärt das Ganze.

Öffne einen Eintrag auf dem Tab **Entries** eines Buchs ("Add entry" legt einen an); Änderungen bleiben in einem Entwurf, bis du unten auf **Save changes** drückst (siehe [[lorebooks]]); ein gelber Punkt in der Liste markiert einen geänderten Eintrag. In der Liste sagt das Symbol, wodurch ein Eintrag ausgelöst wird: ein Blitz (immer an), eine Nachricht (bei Erwähnung), ein Gehirn (nach Bedeutung), eine rote Markierung (ein Schlüssel-Eintrag ohne Schlüssel, der nie auslöst; der Chip **Needs attention** zeigt nur diese). Die Zeile unter dem Titel nennt seine Schlüssel. **Select several** ändert viele Einträge auf einmal.

## Der obere Teil des Eintrags

- **Title** (wird nicht gesendet) und ein Ein/Aus-Schalter.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: der Text, der gesendet wird, mit seiner Tokenzahl. Kurz, konkret, ein Thema.
- **When it appears**: "Always on" (jede Antwort; halte diese wenige und kurz), "When mentioned" (der Standard: wenn ein Schlüssel im Chat steht) oder "By meaning" (wenn der neueste Chat im Sinn nahe ist; siehe [[memory]]).
- **Keys**: tippe ein Wort, dann Enter oder ein Komma; eine Grundform eines ukrainischen oder russischen Wortes genügt. **regex keys** macht jeden Schlüssel zu einem regulären Ausdruck (ein als `/pattern/` geschriebener Schlüssel ist ohnehin einer). Ein Eintrag "When mentioned" ohne Schlüssel löst nie aus.
- **Folder**: ordnet nur die Liste, ändert nie, wann der Eintrag auslöst ([[memory]]).

## Wohin er geht

- **Position** (Standard "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Ohne Autorennotiz gehen die beiden Notiz-Positionen in Tiefe 4 hinein. Wenn das Preset keinen Platz für die Lore der Figur hat, kommen diese Einträge ans Ende des Systemblocks.
- **Role** und **Depth**, nur für "In chat at depth": system (Standard), user oder assistant; Tiefe standardmäßig 4, gezählt in Nachrichten vom Ende (0 = nach der neuesten).
- **Order** (100): höher kommt an seiner Stelle später und gewinnt das Budget.
- **Ignore budget** (aus): wird immer eingefügt; er verbraucht trotzdem Platz.

## Only when…

- **Secondary keys** mit einer **Logic**: "and any of" (einer muss da sein, der Standard), "and all of", "but none of", "but not all of" (scheitert nur, wenn jeder da ist). Die Hauptschlüssel müssen zuerst treffen. Ein Eintrag, der "By meaning" hereinkam, braucht trotzdem seine sekundären Schlüssel.
- **Add condition**: bis zu vier weitere Blöcke, fünf insgesamt, jeder mit seiner eigenen Regel. Jeder muss erfüllt sein. Beispiel: Schlüssel *Burg*, "but none of" *Ruinen*.
- **Chance** (100): die Chance, dass er auslöst, wenn er auslösen würde; einmal pro Antwort gewürfelt.
- **Only these speakers**: löst nur aus, wenn eine gewählte Figur die Antwort spricht; **Exclude them instead** bedeutet "nie für sie".
- **Only speakers with these tags**: dasselbe nach Karten-Tags.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (Hintergrundanfragen). Keines angehakt bedeutet alle. Eine neue Version einer Antwort zählt sowohl als swipe als auch als regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** und **Weather**, wie das Dashboard sie zuletzt gelesen hat ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** und **Or they learn it when this happens**, oder **Start from a hidden trait** ([[memory]]).

## Wie lange er bleibt

Gezählt in Nachrichten des Chats.

- **Stays on once it has fired** (aus): nachdem seine Schlüssel in diesem Chat einmal getroffen haben, löst der Eintrag für den Rest des Chats weiter aus. Er braucht Schlüssel. Diese Nachricht wegzuschneiden oder wegzuswipen beendet es. Er überspringt die Chance und den Cooldown, nicht die Verzögerung.
- **Sticky** (0): bleibt so viele Nachrichten an, nachdem er ausgelöst hat, ohne neuen Chance-Wurf.
- **Cooldown** (0): nachdem er ausgelöst hat, wartet der Eintrag so viele Nachrichten, bevor er wieder auslösen kann; mit Sticky beginnt das Warten, wenn die Sticky-Zeit endet. Deine Nachricht und die Antwort sind zwei Nachrichten, Cooldown 3 überspringt also die nächste Antwort. Ein Swipe oder ein Regenerate derselben Antwort zählt nicht als neues Auslösen. Beispiel: Sticky 3, Cooldown 5 hält das Wetter einer Szene drei Nachrichten lang und ruht dann fünf.
- **Delay** (0): löst nicht aus, bis der Chat so viele Nachrichten hat.

## Gruppen und Ketten

- **Group name**: aus einer Gruppe löst pro Runde nur ein Eintrag aus. Kommas setzen einen Eintrag in mehrere Gruppen.
- **Weight** (100): der Gewinner wird zufällig gezogen, gewichtet danach.
- **Group scoring** ("Book default", "On", "Off"): die Mitglieder, deren Schlüssel am häufigsten treffen, bleiben in der Ziehung.
- **Prioritize in group**: gewinnt gegen die Ziehung; unter mehreren die niedrigste Order. Ein Mitglied, das noch sticky ist oder an bleibt, schlägt alle.
- **Not triggered by other entries**: Rekursion kann ihn nicht auslösen.
- **Does not trigger others**: sein Text wird nicht nach weiteren Schlüsseln durchsucht.
- **Waits for recursion level** (0 = aus): löst erst ab dieser Runde der Rekursion aus.

## Wie seine Schlüssel treffen

Die ersten drei: "Book default", "On" oder "Off".

- **Case sensitive**: der Schlüssel muss genau so erscheinen, wie er geschrieben ist: keine Wortformen, kein anderes Alphabet, keine Prüfung auf ganze Wörter. Regex-Schlüssel ignorieren das: sie achten nie auf Großschreibung.
- **Whole words**: ein Schlüssel trifft ein ganzes Wort, nicht einen Teil eines längeren.
- **Word forms**: ukrainische und russische Schlüssel treffen jede Form; ein großgeschriebener Name mit vier Buchstaben oder mehr trifft auch im anderen Alphabet.
- **Scan depth** (0 = die des Buchs): wie viele neueste Nachrichten dieser Eintrag liest.
- **Also scan**: Beschreibung, Persönlichkeit, Szenario (der sprechenden Karte) und Persona.
- **Automation id**: für SillyTavern-Bücher aufbewahrt; Roleplay führt sie nicht aus.

## Der Tab Rules des Buchs

### Was es liest

- **Scan depth** (4): wie viele der neuesten Nachrichten durchsucht werden.
- **Include names** (an): der Scan liest "Name: Text", sodass ein Name ein Schlüssel sein kann.
- **Whole words** (an), **Word forms** (an), **Case sensitive** (aus): Standardwerte für seine Einträge.
- "If too few entries fire": **Min activations** (0 = aus) liest tiefer in den Chat, bis so viele auslösen; **Min activations max depth** (0 = der ganze Chat) begrenzt, wie weit.

### Wie viel hineinpasst

- **Context %** (25): der Platz beginnt bei einem Viertel des Kontexts des Modells, abzüglich seiner Antwortlänge. Eine höhere Zahl macht ihn größer; eine niedrigere macht ihn nicht kleiner.
- **Budget cap** (0 = keine): eine harte Grenze, in Zeichen (etwa vier pro Token).
- **Overflow alert**: aufbewahrt, zeigt aber noch keine Warnung; What fired listet, was das Budget abgeschnitten hat.

### Reihenfolge und Ketten

- **Insertion strategy**: "Character first" (Standard: die Bücher der Karten des Chats beanspruchen zuerst Platz und kommen zuerst), "Global first" oder "Evenly" (nur Order zählt).
- **Group scoring** (aus): der Standardwert für seine Einträge.
- **Recursive scan** (an): der Text ausgelöster Einträge wird nach weiteren Schlüsseln durchsucht.
- **Max recursion** (2): Scan-Runden insgesamt, die erste eingeschlossen, also lässt 2 Einträge einmal Einträge auslösen; 0 bedeutet 3.

### Umhüllender Text

- **Format template** (leer: Einträge gehen so hinein, wie sie sind): umhüllt jeden Eintrag des Buchs; `{{original}}` markiert den Text des Eintrags. "Use default" setzt `[Relevant lore: {{original}}]`.

Grenzen für "By meaning" (wie viele, wie nah) haben hier keine Einstellung; siehe [[memory]].
