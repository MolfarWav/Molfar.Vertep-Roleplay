<!-- source: 11dc6a183199 -->
# Sprite e finestre degli sprite

Gli sprite sono piccole immagini di un personaggio, una per emozione, che compaiono sopra la chat e cambiano man mano che la storia procede. Questa pagina è per chi vuole vedere più personaggi insieme, in un gruppo o con una scheda narratore, o creare un aspetto da visual novel.

## Cos'è una finestra degli sprite

Una finestra degli sprite fluttua sopra la chat e mostra **un personaggio**. Sceglie l'immagine dalle ultime battute di quel personaggio (vedi "Come viene scelta l'emozione"; nessun modello viene chiamato), e l'immagine resta finché il personaggio non parla di nuovo. Una scheda narratore che scrive i suoi personaggi come battute ("Aria: ...") dà a ciascuno le proprie battute; una che scrive in prosa ("Aria ride di gioia") dà a ciascuno le frasi che li nominano, e quando queste non mostrano emozioni, decide l'intero messaggio. Trascina una finestra dove vuoi, trascina il suo angolo inferiore per ridimensionarla (doppio clic sull'angolo per tornare alla dimensione predefinita) e premi **×** per ripiegarla in una piccola pastiglia rotonda; premi la pastiglia per riportarla.

Gli sprite si aggiungono a una scheda nell'editor, scheda **Look & voice**, **Sprites**. Roleplay settings > Chat behaviour ha un interruttore, "Character sprites", che spegne tutte le finestre, e due scelte di quale immagine va dove.

## Quale immagine va dove

Un personaggio può avere fino a tre set di immagini: **Portrait** (testa e spalle), **Waist up** e **Full body**. Ogni posto nella chat mostra il suo set:

- **Beside the text** (l'avatar a sinistra di una risposta, e le piccole immagini rotonde sopra la casella del messaggio su un telefono): Portrait, a meno che tu non ne scelga un altro.
- **In the windows**: Waist up, a meno che tu non ne scelga un altro.

Scegli per ogni chat in Roleplay settings > Chat behaviour: "Sprite beside the text" e "Sprite in the windows". Scegli per una chat nell'ingranaggio di una finestra degli sprite, sotto "Which picture goes where, in this chat"; "As in Settings" torna indietro. Un personaggio che non ha il set scelto mostra quello più vicino che ha. Se l'ingranaggio dice che gli sprite non dicono ancora la loro vista, apri gli Sprites della card e imposta la vista delle sue immagini.

## Come viene scelta l'emozione

L'app legge la parte della risposta del personaggio per sentimenti e gesti, in inglese, ucraino e russo ("she smirked", "he yawned", "her cheeks flushed"). La fine di una risposta pesa più del suo inizio, ciò che viene raccontato pesa più di ciò che viene detto ad alta voce, e "not angry" non conta come arrabbiato.

Quando il Dashboard è attivo, conta anche l'umore che ha letto per quel personaggio. Decide quando il testo stesso non mostra alcun sentimento; un sentimento forte nel testo ha la precedenza. Questo non aggiunge chiamate al modello.

Un set piccolo è sufficiente. Con dodici facce (calma, sorriso, timida, triste, arrabbiata, sorpresa, risata, assonnata, compiaciuta, amore, spaventata, disgusto) ogni sentimento che l'app conosce mostra la faccia più vicina. Una risposta senza sentimento mostra l'espressione predefinita della card, poi la faccia calma o neutra, poi una allegra, poi la prima immagine. I nomi dei file possono essere anche in ucraino o russo.

## Aggiungere un'intera cartella

Negli Sprites della card, **Add a folder** (o trascina una cartella sul pannello) prende ogni immagine al suo interno. I nomi dei file dicono l'emozione, e anche i nomi delle cartelle vengono letti: `portrait`, `avatars`, `bust`, `waist-up` o `full` dicono la vista, e un'altra cartella è un outfit. Una finestra mostra come ogni file è stato interpretato prima che venga memorizzato qualcosa.

## Una finestra o più

Una nuova chat ha una finestra che segue **chi parla**, come sempre. Premi l'ingranaggio su una finestra per aprire **Sprite windows**:

- **Add window** (fino a 8). Una nuova finestra mostra "Next in the scene".
- **Shows**, per finestra: "Whoever speaks", "Next in the scene" o un personaggio specifico (un membro del gruppo o una voce di una scheda narratore).
- **Transparent background**, per finestra: niente cornice e niente fondo, solo l'immagine. I clic la attraversano fino al testo della chat, quindi una finestra così si sposta con la piccola maniglia nell'angolo in alto a sinistra.
- **Visible part**: un cursore dal 35% al 100% (100% per impostazione predefinita). Meno del 100% mostra solo la parte alta di ogni immagine, quindi le gambe sono tagliate (dalla vita in su, o un busto al 40%); l'altezza della finestra è allora la parte visibile, e l'immagine viene disegnata più grande di conseguenza. Insieme alla fascia sotto il testo, questo dà l'aspetto da visual novel e lascia alla chat quasi tutta la sua altezza.
- **Windows are**: "In front of the text" (predefinito), "Behind the text" (il testo della chat è disegnato sopra le immagini, che restano sotto; ogni messaggio riceve uno sfondo del colore della pagina per restare leggibile, e il cursore **Text backing** ne regola l'intensità da 0% a 100%, 55% per impostazione predefinita; i pulsanti di una finestra diventano tenui e la finestra si sposta con la sua maniglia) oppure "In a strip under the text" (la chat tiene sotto il suo testo una fascia per le finestre, quindi nessun testo finisce sotto un'immagine; le finestre restano allora in basso e si spostano solo di lato, e la fascia è alta quanto la finestra più alta). Un telefono offre davanti e dietro; la fascia è per tablet e computer.
- **Arrange**: "Row at the bottom" (l'aspetto da visual novel) o "Grid". Si limitano a disporre le finestre; da lì le trascini tu.
- **Hide empty windows**.
- **Back to one window**.

La disposizione viene salvata **per chat, in questo browser**. Non passa a un altro dispositivo.

## Chi è "nella scena"

Le finestre "Next in the scene" mostrano le persone della scena diverse da chi parla, e un personaggio **mantiene la sua finestra** finché resta: nessuno salta in un'altra finestra quando parla qualcun altro. Quando un personaggio lascia la scena, la sua finestra diventa vuota ("Nobody here") o scompare se "Hide empty windows" è attivo, e il prossimo arrivato occupa una finestra libera.

La scena è l'elenco "Present" della Dashboard quando la Dashboard ha letto la storia (vedi [[dashboard]]). Senza, la scena è formata da chi ha parlato negli ultimi sei messaggi.

## Outfit

Un personaggio con più di un outfit ottiene sulla finestra un piccolo selettore di outfit. La scelta viene ricordata per la chat ed è separata per ogni membro di un gruppo.

## Su un telefono

Un telefono mostra **una finestra**, e tutto resta sopra la casella dei messaggi, ovunque essa arrivi:

- **L'immagine lascia passare i tocchi.** Un swipe sopra di essa scorre la chat. La finestra si sposta con la maniglia nell'angolo in alto a sinistra, e l'ingranaggio (impostazioni), **×** (ripiega) e l'angolo (ridimensiona) sono sempre visibili. La finestra resta interamente sullo schermo e sopra la casella dei messaggi; se non ci sta, scende più in basso.
- **La riga sopra la casella dei messaggi** ha **Auto** e tutti quelli nella scena come piccole immagini rotonde. Il personaggio nella finestra ha un anello. Toccane un altro per mostrarlo lì: uno spillo sulla sua immagine significa che la finestra resta su di lui. Tocca quello con lo spillo, o **Auto**, e la finestra torna a seguire chi parla.
- **Mentre scrivi**, la finestra e la riga si fanno da parte, e tornano quando la casella dei messaggi è vuota o la lasci.
- Una finestra ripiegata è una piccola pastiglia rotonda: toccala e la finestra si apre dove si trova la pastiglia, riportata sullo schermo.
- **Un'immagine grande su cui puoi ancora leggere.** Nel menu dell'ingranaggio, imposta **Windows are** su "Behind the text": il testo della chat è disegnato sopra l'immagine con uno sfondo sotto ogni messaggio (il cursore **Text backing**), così puoi trascinare l'angolo della finestra per renderla alta quanto la chat e continuare a leggere. La fascia sotto il testo non è offerta su un telefono.

Finestre trasparenti, disposizione e finestre aggiuntive sono per tablet e computer.

## Cosa non fa

Non disegna nulla e non legge la storia con un modello: un personaggio senza sprite non ha finestra, e un personaggio che non ha mai parlato mostra la sua immagine predefinita. Un membro del gruppo senza sprite viene saltato.
