<!-- source: 11dc6a183199 -->
# Sprites und Sprite-Fenster

Sprites sind kleine Bilder einer Figur, eines pro Emotion, die über dem Chat erscheinen und sich mit dem Verlauf der Geschichte ändern. Diese Seite ist für alle, die mehrere Figuren gleichzeitig sehen möchten, in einer Gruppe oder mit einer Erzählerkarte, oder die einen Visual-Novel-Look aufbauen wollen.

## Was ein Sprite-Fenster ist

Ein Sprite-Fenster schwebt über dem Chat und zeigt **eine Figur**. Das Bild wird anhand der letzten eigenen Zeilen dieser Figur gewählt (siehe "Wie die Emotion gewählt wird"; es wird kein Modell aufgerufen), und es bleibt, bis die Figur wieder spricht. Eine Erzählerkarte, die ihre Figuren als Zeilen schreibt ("Aria: ..."), gibt jeder ihre eigenen Zeilen; eine, die Prosa schreibt ("Aria lacht vor Freude"), gibt jeder die Sätze, die sie nennen, und wenn diese keine Emotion zeigen, entscheidet die ganze Nachricht. Ziehe ein Fenster an eine beliebige Stelle, ziehe seine untere Ecke, um die Größe zu ändern (Doppelklick auf die Ecke stellt die Standardgröße wieder her), und drücke **×**, um es zu einem kleinen runden Chip zusammenzuklappen; drücke auf den Chip, um es zurückzuholen.

Sprites fügst du einer Karte im Editor hinzu, im Tab **Look & voice**, unter **Sprites**. Roleplay settings > Chat behaviour hat einen Schalter, "Character sprites", der jedes Fenster ausschaltet, und zwei Auswahlmöglichkeiten, welches Bild wohin geht.

## Welches Bild wohin gehört

Eine Figur kann bis zu drei Bildersätze haben: **Portrait** (Kopf und Schultern), **Waist up** und **Full body**. Jeder Ort im Chat zeigt seinen eigenen Satz:

- **Beside the text** (der Avatar links von einer Antwort und die kleinen runden Bilder über dem Nachrichtenfeld auf einem Telefon): Portrait, sofern du kein anderes wählst.
- **In the windows**: Waist up, sofern du kein anderes wählst.

Wähle für jeden Chat in Roleplay settings > Chat behaviour: "Sprite beside the text" und "Sprite in the windows". Wähle für einen Chat im Zahnrad eines Sprite-Fensters, unter "Which picture goes where, in this chat"; "As in Settings" führt zurück. Eine Figur, der der gewählte Satz fehlt, zeigt den nächsten, den sie hat. Wenn das Zahnrad sagt, dass die Sprites ihre Ansicht noch nicht angeben, öffne die Sprites der Karte und setze die Ansicht ihrer Bilder.

## Wie die Emotion gewählt wird

Die App liest den eigenen Teil der Figur in der Antwort nach Gefühlen und Gesten, auf Englisch, Ukrainisch und Russisch ("she smirked", "he yawned", "her cheeks flushed"). Das Ende einer Antwort wiegt mehr als ihr Anfang, Erzähltes wiegt mehr als laut Gesagtes, und "not angry" zählt nicht als verärgert.

Wenn das Dashboard an ist, zählt auch die Stimmung, die es für diese Figur gelesen hat. Es entscheidet, wenn der Text selbst kein Gefühl zeigt; ein starkes Gefühl im Text hat Vorrang. Das fügt keinen Modellaufruf hinzu.

Ein kleiner Satz genügt. Mit zwölf Gesichtern (calm, smile, shy, sad, angry, surprised, laugh, sleepy, smirk, love, scared, disgust) zeigt jedes Gefühl, das die App kennt, das nächste Gesicht. Eine Antwort ohne Gefühl zeigt den Standardausdruck der Karte, dann das ruhige oder neutrale Gesicht, dann ein fröhliches, dann das erste Bild. Dateinamen dürfen auch auf Ukrainisch oder Russisch sein.

## Einen ganzen Ordner hinzufügen

In den Sprites der Karte übernimmt **Add a folder** (oder ziehe einen Ordner auf das Panel) jedes Bild darin. Dateinamen nennen die Emotion, und Ordnernamen werden ebenfalls gelesen: `portrait`, `avatars`, `bust`, `waist-up` oder `full` nennen die Ansicht, und ein weiterer Ordner ist ein Outfit. Ein Fenster zeigt, wie jede Datei verstanden wurde, bevor etwas gespeichert wird.

## Ein Fenster oder mehrere

Ein neuer Chat hat ein Fenster, das wie immer **dem folgt, der gerade spricht**. Drücke das Zahnrad an einem Fenster, um **Sprite windows** zu öffnen:

- **Add window** (bis zu 8). Ein neues Fenster zeigt "Next in the scene".
- **Shows**, pro Fenster: "Whoever speaks", "Next in the scene" oder eine bestimmte Figur (ein Mitglied der Gruppe oder eine Stimme einer Erzählerkarte).
- **Transparent background**, pro Fenster: kein Rahmen und kein Hintergrund, nur das Bild. Klicks gehen durch das Fenster hindurch zum Chattext, deshalb wird ein solches Fenster am kleinen Griff in seiner oberen linken Ecke verschoben.
- **Visible part**: ein Regler von 35 % bis 100 % (standardmäßig 100 %). Weniger als 100 % zeigt nur den oberen Teil jedes Bildes, die Beine werden also abgeschnitten (Halbfigur, bei 40 % nur Büste); die Höhe eines Fensters ist dann der sichtbare Teil, und das Bild wird dafür größer gezeichnet. Zusammen mit dem Streifen unter dem Text ergibt das den Visual-Novel-Look und lässt dem Chat den größten Teil seiner Höhe.
- **Windows are**: "In front of the text" (Standard), "Behind the text" (der Chattext wird über den Bildern gezeichnet, die darunter bleiben; jede Nachricht bekommt einen Hintergrund in der Seitenfarbe, damit sie lesbar bleibt, und der Regler **Text backing** stellt dessen Stärke von 0 % bis 100 % ein, standardmäßig 55 %; die Schaltflächen eines Fensters werden blass und das Fenster wird an seinem Griff verschoben) oder "In a strip under the text" (der Chat behält unter seinem Text einen Streifen für die Fenster, sodass nie Text unter einem Bild liegt; die Fenster bleiben dann unten und lassen sich nur seitwärts verschieben, und der Streifen ist so hoch wie das höchste Fenster). Ein Smartphone bietet vorne und hinten an; der Streifen ist für Tablets und Computer.
- **Arrange**: "Row at the bottom" (der Visual-Novel-Look) oder "Grid". Sie ordnen die Fenster nur an; von dort aus ziehst du sie selbst.
- **Hide empty windows**.
- **Back to one window**.

Das Layout wird **pro Chat in diesem Browser** gespeichert. Es wandert nicht auf ein anderes Gerät.

## Wer "in der Szene" ist

Fenster mit "Next in the scene" zeigen die Personen der Szene außer der sprechenden, und eine Figur **behält ihr Fenster**, solange sie bleibt: Niemand springt in ein anderes Fenster, wenn jemand anderes spricht. Verlässt eine Figur die Szene, wird ihr Fenster leer ("Nobody here") oder verschwindet, wenn "Hide empty windows" an ist, und der nächste Neuankömmling nimmt ein freies Fenster.

Die Szene ist die Liste "Present" im Dashboard, wenn das Dashboard die Geschichte gelesen hat (siehe [[dashboard]]). Ohne es besteht die Szene aus allen, die in den letzten sechs Nachrichten gesprochen haben.

## Outfits

Eine Figur mit mehr als einem Outfit bekommt am Fenster einen kleinen Outfit-Schalter. Die Wahl wird für den Chat gemerkt und gilt für jedes Gruppenmitglied getrennt.

## Auf dem Smartphone

Ein Smartphone zeigt **ein Fenster**, und alles bleibt über dem Nachrichtenfeld, wo immer es auch hin wächst:

- **Das Bild lässt Berührungen durch.** Ein Wischen darüber scrollt den Chat. Das Fenster wird am Griff in seiner oberen linken Ecke verschoben, und das Zahnrad (Einstellungen), **×** (Zuklappen) und die Ecke (Größe ändern) sind immer sichtbar. Das Fenster bleibt vollständig auf dem Bildschirm und über dem Nachrichtenfeld; wenn es nicht passt, wird es niedriger.
- **Die Reihe über dem Nachrichtenfeld** hat **Auto** und alle in der Szene als kleine runde Bilder. Die Figur im Fenster hat einen Ring. Tippe auf eine andere, um sie dort zu zeigen: Eine Nadel auf ihrem Bild bedeutet, dass das Fenster auf ihr bleibt. Tippe auf die angeheftete oder auf **Auto**, und das Fenster folgt wieder dem, der spricht.
- **Während du tippst**, treten das Fenster und die Reihe zur Seite und kommen zurück, wenn das Nachrichtenfeld leer ist oder du es verlässt.
- Ein zugeklapptes Fenster ist ein kleiner runder Chip: Tippe darauf, und das Fenster öffnet sich dort, wo der Chip ist, zurück auf den Bildschirm gezogen.
- **Ein großes Bild, über dem du noch lesen kannst.** Im Zahnrad-Menü setze **Windows are** auf "Behind the text": Der Chattext wird über dem Bild gezeichnet, mit einem Hintergrund unter jeder Nachricht (der Regler **Text backing**), sodass du die Ecke des Fensters ziehen kannst, um es so hoch wie den Chat zu machen und weiterzulesen. Der Streifen unter dem Text wird auf einem Smartphone nicht angeboten.

Transparente Fenster, Anordnen und zusätzliche Fenster gibt es nur auf Tablets und Computern.

## Was es nicht tut

Es zeichnet nichts und liest die Geschichte nicht mit einem Modell: Eine Figur ohne Sprites hat kein Fenster, und eine Figur, die nie gesprochen hat, zeigt ihr Standardbild. Ein Gruppenmitglied ohne Sprites wird übersprungen.
