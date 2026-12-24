<!-- source: a7fbce4ebba4 -->
# Direzione: chi è nella scena

La Direzione è per le chat di gruppo. Dopo ogni risposta, un piccolo ed economico modello "direttore" legge la scena e dice che tipo di scena è (una lezione, una pausa, un momento da soli, un appuntamento) e quali membri sono presenti. I membri che non ci sono smettono di rispondere e vengono esclusi dal prompt finché la storia non li riporta.

## La barra

In una chat di gruppo con la Direzione attiva c'è una barra sottile sotto la barra dei membri, contrassegnata "Direction" (su un telefono stretto solo l'icona della clapper). Ogni chip di entrambe le barre apre una finestra popup: il ritratto di un membro (mute, rispondi ora, la carta, sposta; su un telefono un solo pulsante **Present** sostituisce i ritratti, elenca tutti con chi è nella scena, e un tocco su un nome apre la stessa finestra), il pulsante del turno alla fine della barra dei membri (stile del turno, comportamento di gruppo, modalità automatica), e i chip qui sotto. L'etichetta "Direction" apre la stessa finestra di **Rules**. Da sinistra a destra:

- **Il chip della scena**: il tipo di scena e chi è qui ("Alone moment, with Yuzu" o "Lesson, 4 here"). I ritratti della Dashboard si attenuano per i membri che dice non essere nella scena. Toccalo per vedere chi è qui e chi non è nella scena, quando è stato fatto l'ultimo rapporto, e un pulsante **Report now** che chiede di nuovo al direttore. Mentre il direttore legge, il chip dice "Reading the scene…".
- **Il chip del modello**: il modello del direttore. Toccalo per avere la stessa lista di modelli della barra superiore della chat: modelli preferiti, poi tutti i modelli per connessione, con una casella di ricerca.
- **L'interruttore**: Direzione attivata o disattivata per questa chat.
- **Next**: un chip che compare mentre una regola di genere o un beat del tuo piano ha una nota in attesa della risposta successiva ("Next: Yuzu"). La x la salta.
- **Rules**: apre la finestra Direction con tre schede, **Rules**, **Plan** e **Log**. Sta accanto all'interruttore, così resta visibile su un telefono, con un puntino mentre le regole sono attive.

Mentre la Direzione è disattivata non c'è barra, solo un chip **Direction: off** nella striscia dei membri, e la chat funziona come prima. Tocca il chip per attivarla; se non è ancora selezionato un modello del direttore, ne chiede prima uno.

## Regole di genere

Un genere è un insieme di piccole regole che portano le persone nella scena per caso, così una storia di quel genere non si blocca. Apri **Rules** e scegli un genere dalla lista. Ce ne sono nove: **School rom-com**, **Harem**, **Slice of life**, **Drama**, **Thriller**, **Detective**, **Steamy romance**, **Adventure** e **Horror**. Ognuno ha tre regole, costruite con gli stessi pochi tipi di condizione (solo con un membro per alcune risposte, nessuno in giro per alcune risposte, la scena è di un certo tipo, solo pochi presenti) e le stesse tre azioni (qualcuno sorprende il momento, qualcuno si unisce, qualcuno ritorna). La scheda di una regola dice in una frase che cosa fa. Per esempio, School rom-com ha:

- **Interrupted moment**: sei rimasto solo con un membro per tre risposte, e qualcuno entra e vi interrompe.
- **Someone comes by**: per tre risposte non c'è stato nessuno in giro (non a casa), e un membro passa a trovarti.
- **Friends join the break**: durante una pausa, il pranzo o il club con una o due persone presenti, si unisce un amico.

Un genere dice anche al direttore quali tipi di scena cercare. Tutti ricevono quelli abituali (lezione, pausa, pranzo, club, per strada, uscita, appuntamento, momento da soli, a casa, evento); un genere ne aggiunge alcuni propri, come pericolo, indagine, litigio, segreto, notte, viaggio, lavoro, pasto o tempo libero. Una chat senza genere, o con School rom-com, vede solo quelli abituali, quindi per lei non cambia nulla. Come in ogni Direction, nessuna regola scatta in una scena esplicita. I numeri di ogni genere sono prime stime.

Una chat parte senza genere e con le regole spente, quindi nulla cambia finché non ne scegli uno. Scegliere un genere accende le regole; **Rules in this chat** le spegne di nuovo e mantiene il genere. Le regole hanno bisogno che il direttore sia attivo: leggono i suoi rapporti.

Dopo ogni risposta, il codice (non un modello) controlla le regole in ordine. Una regola può scattare quando le sue condizioni sono vere, non è in pausa e un lancio di due dadi raggiunge il suo numero. Se scatta, la risposta successiva riceve una breve nota di scena ("Yuzu walks in on you and Hana and interrupts the moment") e la persona conta come presente, così la sua scheda viene inviata intera. Al massimo una nota per risposta. La tua indicazione di scena (parole tra doppie parentesi quadre), il blocco, un ritorno dopo il blocco, e un evento o una persona che torna da World passano prima; la regola attende allora un altro turno.

Ogni scheda di regola mostra il suo stato: **Ready**, **Cooling down** (risposte rimaste) oppure **Quiet for the payoff**, e quante volte è scattata verso il finale. **Numbers** apre le sue impostazioni:

- **2d6 needed**: il lancio deve raggiungere questo numero; il testo accanto indica la percentuale di lanci ("about 42%"). 2 scatta sempre, 13 mai.
- **Cooldown**: risposte per cui la regola resta in silenzio dopo essere scattata.
- **Payoff every** e **Then quiet**: ogni K-esima volta che scatta, la regola riposa per altre M risposte ("finally alone"). 0 disattiva il finale.

**Fire now** mette la nota della regola sulla risposta successiva senza lancio, senza cooldown e senza contare verso il finale; serve che qualcuno sia assente. **Skip** scarta una nota in attesa. Una nota saltata o una risposta eliminata vengono dimenticate, insieme al loro cooldown; far scorrere la risposta che portava una nota dà al nuovo tentativo la stessa nota.

Sotto la risposta che portava una nota, una piccola riga dice cosa è successo: "Direction: Mei joins (Friends join the break, 2d6 = 10, needed 9) · came". L'ultima parola è il rapporto successivo del direttore: **came** (sono nella scena), **only mentioned** (solo menzionata) oppure **did not come** (non è venuta). La scheda **Log** elenca la stessa cosa con il lancio e il motivo, e anche le regole che hanno lanciato e mancato.

Un gruppo può impostare un **default genre** nella sua scheda **Direction**; le sue nuove chat partono con quel genere attivo. I numeri sono prime stime: cambiali in una chat se una regola scatta troppo spesso o troppo raramente.

**Who comes.** Ogni scheda di regola ha una scelta **Who comes**: **Members** (il valore predefinito: qualcuno del gruppo, quello assente da più tempo), **World people** (una persona del World di questa chat, come un insegnante o un vicino che la storia ha già) oppure **Either** (una moneta decide quando esistono entrambe). Le persone del World arrivano dal libro World della chat; restano fuori quelle ritirate, quelle impostate per non tornare da sole, e quelle già nella scena. Senza persone nel World, le altre due opzioni sono disattivate e dicono perché. La nota della risposta successiva dice chi è la persona, in una frase dalla sua scheda, e che non fa parte del gruppo; nessuno qui ha la sua scheda, quindi il modello che scrive la interpreta a partire da quella frase. Una persona che è solo in panchina e non nel tuo gruppo può interrompere, unirsi o passare a trovarti in questo modo.

## Il piano

Un **beat** è qualcosa che vuoi che accada: "La campanella suona e la classe si svuota nell'atrio", "Mei porta una torta". Apri **Plan** e tocca **Add beat**. Un beat ha:

- **What happens**: una o due frasi, come indicazione di scena.
- **Who takes part** (facoltativo): i membri assenti entrano nella scena per lui. Sotto **People from the World** puoi anche scegliere persone che la storia ha già (un insegnante, un rivale); la nota dice al modello che scrive chi sono. Le persone si scelgono dal libro World della chat, quindi non c'è nulla da scegliere finché non ne ha.
- **When**: **After some replies** (conteggiate dal momento in cui il beat diventa il successivo; 0 vuol dire subito), **Scene** (quando il direttore legge quel tipo di scena: una lezione, una pausa, un appuntamento...), **Place** (quando il luogo della Dashboard contiene le tue parole, come "roof"; non distingue le maiuscole) oppure **By hand** (solo quando premi **Fire now**).
- **Wait for a new scene**: attivo di default. Un beat in scadenza non interrompe nel mezzo di un momento: attende fino a 6 risposte che la storia cambi luogo o salti nel tempo, poi va comunque. Un beat di luogo parte nel momento in cui la storia ci arriva, e un beat **By hand** solo quando lo lanci.

Non devi scrivere ogni beat da zero. **From the genre** (accanto a **Add beat**) elenca beat pronti del genere della chat ("A rumour about the two of them starts going around the school"); scegliendone uno si apre l'editor compilato, tu aggiungi chi partecipa e salvi. Serve un genere scelto in **Rules**. **Draft from the cards** chiede una sola volta al modello del direttore di leggere le schede dei membri (e il genere, se c'è) e di suggerire da cinque a otto beat in ordine, costruiti su chi sono questi personaggi. Ci vogliono da qualche secondo a un minuto. I suggerimenti si aprono in una scheda **Draft** con una spunta su ciascuno: togli la spunta a quelli che non vuoi e premi **Add** per mettere gli altri in fondo al piano. Non si salva nulla finché non aggiungi; chiudere il foglio scarta la bozza, e un beat già presente nel piano non viene suggerito di nuovo. La bozza vale quanto il modello del direttore; modifica poi i beat come gli altri.

Il piano va **in ordine**: viene guardato solo il primo beat non concluso; quelli dietro dicono "After the beats before it". Un beat è concluso quando è arrivato, quando è stato abbandonato (il direttore lo ha visto lasciato fuori due volte) o quando lo **Skip**pi. Il beat successivo conta le sue risposte dalla fine di quello precedente. Ogni scheda indica a che punto è il suo beat: **Waiting** (risposte rimaste), **Due, waiting for a new scene** (risposte rimaste), **Goes with the next reply**, **Delivered** (came, only mentioned, o entrato quando nessuno era nominato), **Did not land**, **Skipped**. Se qualcosa trattiene un beat, la scheda dice perché: la Direzione è spenta, la scena è bloccata, oppure la scena è esplicita (un beat non scatta mai in una scena esplicita; parte quando la scena la lascia). **Edit**, **Move up**, **Move down** e **Delete** cambiano la lista; **Fire now** mette il beat sulla risposta successiva subito, qualunque cosa stia aspettando.

Un beat usa lo stesso meccanismo di una regola di genere: dopo ogni risposta, il codice controlla il piano prima delle regole; la nota viaggia con la risposta successiva (una nota per risposta; il blocco, un ritorno dopo il blocco, e un evento o una persona che torna da World passano prima, e il beat riparte alla risposta successiva), e il rapporto successivo del direttore dice se sono **came**, **only mentioned**, o se il beat **did not land**. Poiché il direttore conosce solo i membri del gruppo, per l'unica risposta che porta una nota con persone di World gli si chiede anche se quelle persone sono nella scena; ogni altra risposta viene letta come prima. Un beat che non è andato a segno viene ritentato una volta con una nota più rigorosa, poi abbandonato. Una risposta che fai scorrere dà al nuovo tentativo la stessa nota; una risposta che elimini riporta indietro il suo beat.

## Scegliere il modello

C'è un solo modello direttore per tutte le chat e tutti i gruppi. Sceglilo dal chip **Direction: off** o dalla barra, o dalla scheda **Direction** del gruppo. Non c'è un predefinito: scegli tu. Un modello piccolo e veloce basta: costa una breve chiamata dopo ogni risposta.

Una nuova chat di gruppo parte con la Direzione attiva non appena viene scelto un modello. Le chat che avevi già non vengono toccate. Ogni chat ha il proprio interruttore.

## Chi è assente

Il chip di un membro cambia quando qualcuno è fuori dalla scena: l'immagine si attenua e porta un piccolo segno di porta. Un segno di lucchetto indica che il blocco (sotto) lo ha lasciato fuori. Tocca un chip: il suo popover dice "Here" o "Not in the scene".

Un membro assente non prende turni da solo e la sua scheda non viene inviata al modello: solo una riga dice che non è nella scena. Nominarlo nel tuo messaggio lo richiama comunque. Quando il direttore lo vede tornare, la sua scheda completa ritorna.

## Il blocco e il ritorno

Per tenere una scena con una persona sola, tocca il chip di un membro e scegli **Only <name> in the scene**. Un chip "Only Yuzu" compare prima del chip della scena, e gli altri restano fuori qualunque cosa dica il direttore. Tocca la x su quel chip, o **Release the lock** nel popover di un membro, per rilasciarlo. Alla risposta successiva, agli altri viene detto che possono tornare e alla storia viene chiesto di dare loro un modo per rientrare.

## Se il direttore fallisce

Se la risposta del direttore non può essere letta, o la chiamata fallisce, il chip della scena dice **No report**; aprilo per vedere perché. La chat usa allora l'idea che la Dashboard ha su chi è qui, oppure lascia rispondere tutti come prima. Nulla della tua storia va perso.

## Nuovi gruppi

**New group** apre una finestra ampia (a schermo intero su telefono). Dai un nome al gruppo, o lascia il nome vuoto per usare i primi tre membri. Cerca, restringi con **All**, **Favourites** e **Recent**, usa i chip dei tag e un ordinamento (Name, Recently used, Most chats), e tocca i ritratti per scegliere. I membri scelti stanno in una riga in alto, in ordine di parola; le frecce spostano uno prima o dopo, la x lo rimuove. **Next** richiede due caratteri.

Dopo **Next** il gruppo viene creato e il suo editor si apre con una nota: controlla come funziona, poi avvia la prima chat. **Start chat** è il pulsante principale. La scheda **Direction** imposta se le nuove chat di questo gruppo partono con la Direzione attiva, e mostra il modello del direttore. Un gruppo nella pagina dei gruppi apre lo stesso editor, e così fa il nome del gruppo in cima alla sua chat. **Convert to group** su una chat singola apre anch'esso l'editor, sopra la chat; con un solo personaggio dice che ne serve un altro e offre Create o Import. Una chat di gruppo vuota mostra "Write the first line" con **Start the scene** e dice chi risponderà.

Nell'editor, **Customize** dispone i blocchi della scheda aperta: trascina un blocco o tira il suo lato. In **Members**, trascina una scheda (su telefono dai puntini) per cambiare l'ordine di parola, e premila per aprire le impostazioni di quel membro in un popup.

Quando avvii una chat successiva di un gruppo, il breve passaggio prima della chat ha un interruttore **Direction**: attivo quando l'impostazione predefinita del gruppo è attiva e un modello è stato scelto.

Vedi anche [[characters]] e [[dashboard]].
