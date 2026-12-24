<!-- source: 40ede62ee9ca -->
# Währenddessen: Das Leben abseits des Bildschirms

Währenddessen lässt die Menschen, die nicht in der Szene sind, Dinge tun, während die Geschichte weitergeht: Bram verkauft am Hafen ein Pferd, Ada versteckt das Hauptbuch, eine Front rückt ihrem Ziel einen Schritt näher. Es ist eine Testversion, standardmäßig aus.

## Einschalten

Öffne das **World**-Blatt des Chats und finde die Karte **Meanwhile**. Schalte "Let people off screen act" ein. Der Schalter gilt für alle Chats. Er braucht das **Dashboard**, weil Währenddessen die Szenen daraus liest, und er braucht jemanden, der handelt: eine Charakterkarte, die nicht in der Szene ist, oder eine Person im Buch des World DM.

## Wann es läuft

Ein Durchlauf startet nach einer Antwort, wenn mindestens zwei neue Antworten eingegangen sind und entweder eine neue Szene begonnen hat oder die Story-Uhr um sechs Stunden weitergelaufen ist. Ein Durchlauf ist ein Modellaufruf. Er nutzt sein eigenes Modell, wenn du eines einstellst (die Zeile **Meanwhile model** in der Karte), sonst das des World DM, des Dashboard-Sensors, der Library, des Chats, der App. Die Karte sagt, welches. "Run a pass now" führt sofort einen aus.

Ein Durchlauf fragt nach bis zu drei kleinen Ereignissen. Er liest die Szene, die gerade endete, die offenen Fäden des Dashboards, die Fronten und für jede Person, wo der World DM sie zuletzt zurückgelassen hat, was sie will, ihre engsten Bindungen und wohin ein früheres Ereignis sie gebracht hat, damit ein Ereignis sie weiterbringt, statt den Moment zu wiederholen, in dem sie zurückblieb. Die App prüft jedes einzelne: Die Personen müssen welche sein, die der Chat kennt, niemals dein Charakter und niemals jemand, der in der Szene ist, und die Wirkungen müssen aus einer kurzen Liste stammen. Ein Ereignis, das eine Prüfung nicht besteht, wird komplett verworfen, und das Log sagt, warum. Ein Ereignis, das noch einmal sagt, was ein früheres Ereignis über dieselbe Person schon gesagt hat, wird ebenfalls verworfen („repeats an earlier event“). Wenn ein Modell nichts antwortet oder mitten in seiner Antwort stoppt, versucht der Durchlauf es einmal mehr mit mehr Spielraum; ein Durchlauf, der scheitert, wartet zehn Minuten.

## Was die Karte zeigt

- **What this card shows**: Nothing (nur dass etwas passiert ist), Hints (wer und wo) oder Everything. Standard ist Hints, damit die Geschichte für dich nicht verdorben wird.
- **Off screen so far**: die Ereignisse, soweit diese Einstellung es zulässt.
- **Log**: jeder Durchlauf: warum er lief (Szene geschlossen, Zeit vergangen, von Hand), wie viele Ereignisse das Modell angeboten hat und wie viele behalten wurden, warum der Rest verworfen wurde, und der Fehler, wenn er gescheitert ist.

## Was die Ereignisse mit der Geschichte machen

Jedes behaltene Ereignis wird zu einer Erinnerung der Menschen, denen es widerfahren ist, und derer, die es gesehen haben, und von niemandem sonst: niemals deines Charakters. Es erreicht eine Antwort nach den üblichen Regeln des Story-Records ([[litopys]]): wenn einer dieser Menschen spricht, oder einer von ihnen für eine Erzähler- oder Gruppenantwort in der Szene ist. Wer davon weiß, kann es dann zur Sprache bringen, darauf anspielen oder danach handeln; die anderen dürfen nicht. Ein geheimes Ereignis wird außerdem mit "kept secret" markiert, damit einer Gruppenantwort gesagt wird, wer es geheim hält. Die Ereignisse werden nicht in die Facts der Library kopiert: Sie werden für jede Antwort aus der Währenddessen-Datei gelesen, kosten also nichts zum Behalten und verschwinden mit dem Swipe. Das "What fired"-Panel des Prompts listet sie wie jeden Fact.

Wenn du Währenddessen ausschaltest, erreichen die Ereignisse die Antworten sofort nicht mehr.

## Was die Ereignisse verändern

Ein Ereignis kann Wirkungen haben, und mit **Events change the world** an (es ist an, solange Währenddessen an ist) zählen sie. Die Uhr einer Front rückt einen Schritt vor. Zwei Menschen kommen sich näher, kühlen ab oder überwerfen sich, und die Beziehungen zwischen Charakteren im Dashboard folgen dem; eine Seite, die du von Hand gesetzt hast, bleibt deine. Jemand, der umgezogen ist, steht beim nächsten Durchgang am neuen Ort, bis die Geschichte sie wieder zeigt. Ein Mensch, den ein Ereignis berührt hat, behält die Stimmung, in der es ihn zurückgelassen hat: Wenn du zu ihm gehst oder ihn in deiner Nachricht nennst, weiß die Antwort, wie es ihm geht und was der Auslöser war (bei einem geheimen Ereignis nur, dass er etwas für sich behält). Der World DM liest bei seinem nächsten Zug, was abseits der Bühne geschehen ist: Er aktualisiert die Aufzeichnungen der Menschen, die es betroffen hat, und kann die Neuigkeit die Szene per Anruf, Nachricht oder Gespräch erreichen lassen. Ein geheimes Ereignis wird ihm niemals mitgeteilt.

Der World DM und das Dashboard zählen jedes Ereignis einmal, bei der Lektüre, die sie ohnehin vornehmen, es gibt also keinen zusätzlichen Model-Call. Unter Everything listet die Karte die Wirkungen unter jedem Ereignis und sagt "counted at the next reading", solange eines wartet. Ereignisse von bevor du dies eingeschaltet hast, werden nicht gezählt.

## Eigene Pläne abseits der Bühne

Mit **Own plans** an in den Einstellungen des Dashboards ([[dashboard]]) kann ein Durchgang den Plan von jemandem bewegen, der abwesend ist. Die App wählt eine Person mit einem offenen eigenen Plan und würfelt von 1 bis 100: Bis 50 gelingt der nächste Schritt, bis 75 stößt er auf Schwierigkeiten, darüber wird diesmal nichts daraus. Das Model schreibt den Schritt als eines der Ereignisse und sagt, was die Person als Nächstes vorhat; der Plan im Dashboard übernimmt das als seinen neuen nächsten Schritt, und die Uhr eines langfristigen Plans rückt vor, wenn der Schritt gelungen ist. Ein Plan, der deinen Charakter betrifft, bewegt sich auf diese Weise nie. Das Log zeigt, wessen Plan es war, den Wurf und das Ergebnis. Der Schalter **People follow their own plans** schaltet es ab.

## Treffen abseits der Bühne

Wenn Ereignisse zwei abwesende Personen am selben Ort zurückgelassen haben, wählt die App ein solches Paar pro Durchgang und würfelt von 1 bis 100: Bis 60 treffen sie sich. Das Model schreibt das Treffen als eines der Ereignisse, und Neuigkeiten können von da an zwischen ihnen weitergegeben werden. Das Log zeigt, wer, wo, den Wurf und ob sie sich getroffen haben. Der Schalter **People meet off screen** schaltet es ab.

## Abmachungen

„Ich komme morgen um acht“ wird eingehalten. Mit **People keep agreements** an (das ist an, solange Meanwhile an ist), schreibt der Sensor des Dashboards auf, wer mit wem was, wo und wann vereinbart hat. Es braucht einen Tag oder eine Stunde, die beide Seiten angenommen haben; „irgendwann“ und ein Wunsch sind keine Abmachungen. Wenn die Uhr der Geschichte dort ankommt, wird der Antwort gesagt, was passiert. Die App hat gewürfelt, als die Abmachung getroffen wurde: Bis 70 hält die Person sie pünktlich ein, bis 85 verspätet sie sich um 15 bis 57 Minuten, bis 94 kommt Wort, dass es nichts wird, darüber vergisst sie es. Wenn die Geschichte weit über die Zeit springt, wird der Antwort gesagt, wie es gelaufen ist. Es gibt keinen zusätzlichen Aufruf des Models, und es funktioniert mit dem World DM aus. Im schnellen Modus des Sensors (**Fast: inside the story reply**) werden Abmachungen nicht erfasst.

Die Liste steht im Dashboard, unter **Quests**, im Kasten **Agreements**. **Call off** entfernt eine, mit einem Undo; **Show past** listet die früheren auf, mit Verlauf und Wurf. Der Wurf einer noch ausstehenden wird nicht gezeigt, damit er die Geschichte nicht verderben kann. Ein Wischen der Antwort, wo sie zugestimmt haben, nimmt die Abmachung zurück.

## Im Journal des Dashboards

Im breiten Dashboard hat das **Journal** eines Charakters einen Abschnitt **Off screen (Meanwhile)** mit den Ereignissen, die diesem Charakter widerfahren sind, neueste zuerst, soweit die Einstellung der Karte sie zeigen lässt: unter Hints nur wo und wann, unter Everything den Text, und unter Nothing nichts. Es liest nur die Währenddessen-Datei; es schreibt nichts ins Dashboard, geht also mit einem Swipe und braucht keine zusätzliche Einstellung. Auf einem Handy wird das Journal nicht angezeigt.

## Gerüchte

Während Meanwhile an ist, geben die Leute auch weiter, was sie gehört haben. Ein Gerücht entsteht aus einem Ereignis außerhalb des Bildschirms oder aus einer Tatsache, die manche Leute kennen (ein Geheimnis im Story-Record), erzählt von jemandem, der es weiß und nicht in der Szene ist. Es kann wahr, verfälscht (ein Detail geändert) oder falsch sein. Bei jeder Weitergabe kann eine Person, die ein Gerücht trägt, es jemandem erzählen, mit dem sie verbunden ist (sie waren zusammen in einem Ereignis, oder sie kennen dieselbe Tatsache), und unterwegs kann es sich ändern. Ein Gerücht, das eine Weile von niemandem weitergegeben wird, verblasst. Der Schalter **Rumours spread** unter dem Meanwhile-Schalter schaltet dies aus; er ist an, solange Meanwhile an ist.

Es kostet keinen zusätzlichen Call: Die App würfelt für jeden Schritt (die Zahlen stehen im Log) und derselbe Model-Call der Weitergabe schreibt die Worte. Wenn das Modell die Worte weglässt, die ein Wurf verlangt hat, wird dieser Schritt ausgelassen und das Log sagt es.

Die **Rumours**-Liste der Karte folgt derselben Einstellung wie die Ereignisse: Hints zeigt, um wen ein Gerücht geht und wie viele es gehört haben; Everything zeigt die Worte, ob es wahr, verfälscht oder falsch ist, wer wem erzählt hat und was jeder Einzelne gehört hat. Ein Gerücht erreicht eine Antwort als Hörensagen für die Personen, die es tragen („als Gerücht gehört, nicht sicher, ob es wahr ist“); eine Antwort eines Erzählers wird auch erzählt, wenn es verfälscht oder falsch ist. Wer ein wahres Gerücht über ein Geheimnis gehört hat, ahnt es nun (siehe [[litopys]] „Suspicions and secrets“).

## Briefe mit Neuigkeiten

Mit **Letters from cards** an (Characters > More) kann ein Charakter, der fort ist und an einem lokalen oder öffentlichen Ereignis teilgenommen hat oder ein Gerücht trägt, dir einen kurzen Brief darüber schreiben, in seiner eigenen Stimme (ein Gerücht als Klatsch). Die üblichen Grenzen von Briefen gelten. Über ein geheimes Ereignis wird nie geschrieben. Sobald der Brief geschrieben ist, gilt dein Charakter in diesem Chat als wissend. Das Öffnen des Briefes zeigt ihn ganz; sein **Reply in the chat** öffnet den Chat mit dem Brief zitiert im Nachrichtenfeld.

## Neuigkeiten in Social

Die Social-App kann einen Charakter, der aus einer deiner Roleplay-Karten erstellt wurde, in seinem Forum von etwas erzählen lassen, das ihm außerhalb des Bildschirms widerfahren ist, oder von einem Gerücht, das er gehört hat: Social, der **Life**-Tab des Profils, **Hears news from Roleplay**. Roleplay führt eine kurze Liste lokaler und öffentlicher Neuigkeiten für ihn (nie ein Geheimnis); Social liest sie, wenn du es Roleplay lesen lässt.

## Swipes und Löschungen

Ein Ereignis, ein neues Gerücht und jeder Schritt eines Gerüchts gehören zu der Antwort, nach der sie passiert sind. Wenn du diese Antwort neu generierst, wird die neue Version ohne das Ereignis geschrieben; wenn du diese Antwort swipest oder löschst, gehen die Ereignisse dieses Durchlaufs mit, auch aus der Geschichte, und der nächste Durchlauf liest die Geschichte wieder ab der letzten Antwort, die noch da ist.

Verwandt: [[world-dm]], [[dashboard]], [[litopys]]. Siehe [[litopys]] "Who knows", um zu erfahren, wie Geheimnisse gezeigt werden.
