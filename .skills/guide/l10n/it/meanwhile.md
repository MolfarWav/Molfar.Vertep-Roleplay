<!-- source: 40ede62ee9ca -->
# Nel frattempo: la vita fuori scena

Nel frattempo permette a chi non è nella scena di fare cose mentre la storia va avanti: Bram vende un cavallo al porto, Ada nasconde il registro, un fronte si avvicina di un passo al suo obiettivo. È una versione di prova, disattivata per impostazione predefinita.

## Come attivarlo

Apri il pannello **World** della chat e trova la scheda **Meanwhile**. Attiva "Let people off screen act". L'interruttore vale per tutte le chat. Serve che il **Dashboard** sia attivo, perché Nel frattempo legge le scene da lì, e serve qualcuno che agisca: una scheda personaggio che non è nella scena, o una persona nel libro del World DM.

## Quando viene eseguito

Un passaggio viene eseguito dopo una risposta quando sono arrivate almeno due nuove risposte e o è iniziata una nuova scena o l'orologio della storia si è spostato di sei ore. Un passaggio è una chiamata al modello. Usa un modello suo se ne hai impostato uno (la riga **Meanwhile model** della scheda), altrimenti quello del World DM, del sensore del Dashboard, della Library, della chat, dell'app. La scheda dice quale. "Run a pass now" ne esegue uno subito.

Un passaggio chiede fino a tre piccoli eventi. Legge la scena appena chiusa, i fili aperti del Dashboard, i fronti e, per ogni persona, il punto in cui il World DM l'ha lasciata, cosa vuole, i suoi legami più stretti e dove l'aveva portata un evento precedente, così che un evento la porti avanti invece di ripetere il momento in cui è rimasta. L'app controlla ciascuno: le persone devono essere quelle che la chat conosce, mai il tuo personaggio e mai qualcuno che è nella scena, e gli effetti devono venire da una lista breve. Un evento che non supera un controllo viene scartato del tutto, e il registro dice perché. Viene scartato anche un evento che ripete ciò che un evento precedente sulla stessa persona aveva già detto («repeats an earlier event»). Se un modello non risponde nulla, o si ferma a metà della risposta, il passaggio riprova una volta con più spazio; un passaggio che fallisce aspetta dieci minuti.

## Cosa mostra la scheda

- **What this card shows**: Nothing (solo che è successo qualcosa), Hints (chi e dove) o Everything. Il valore predefinito è Hints, così la storia non ti viene rovinata.
- **Off screen so far**: gli eventi, come li lascia vedere quell'impostazione.
- **Log**: ogni passaggio: perché è stato eseguito (scena chiusa, tempo passato, a mano), quanti eventi ha offerto il modello e quanti sono stati tenuti, perché gli altri sono stati scartati, e l'errore quando ha fallito.

## Cosa fanno gli eventi alla storia

Ogni evento tenuto diventa un ricordo delle persone a cui è capitato e di quelle che l'hanno visto, e di nessun altro: mai il tuo personaggio. Arriva a una risposta con le solite regole del registro della storia ([[litopys]]): quando una di quelle persone parla, o una di loro è nella scena per una risposta di un narratore o di un gruppo. Chi lo sa può poi tirarlo in ballo, accennarvi o agire di conseguenza; gli altri no. Un evento segreto è anche marcato "kept secret", così a una risposta di gruppo viene detto chi lo custodisce. Gli eventi non vengono copiati nei Facts della Library: vengono letti dal file di Nel frattempo per ogni risposta, quindi non costano nulla da tenere e se ne vanno con lo swipe. Il pannello "What fired" del prompt li elenca come qualsiasi fatto.

Se disattivi Nel frattempo, gli eventi smettono subito di arrivare alle risposte.

## Cosa cambiano gli eventi

Un evento può avere effetti, e con **Events change the world** attivo (lo è finché è attivo Nel frattempo) contano. L'orologio di un fronte si sposta di un passo. Due persone si avvicinano, si raffreddano o litigano, e le relazioni tra i personaggi del Dashboard seguono; un lato che imposti a mano resta tuo. Qualcuno che si è spostato si trova nel nuovo posto al passaggio successivo, finché la storia non lo mostra di nuovo. Una persona toccata da un evento conserva lo stato d'animo che le ha lasciato: quando vai da lei, o la nomini nel tuo messaggio, la risposta sa come sta e cosa l'ha causato (per un evento segreto, solo che tiene qualcosa per sé). Il World DM legge cosa è successo fuori scena al suo turno successivo: aggiorna i registri delle persone che ha toccato e può far arrivare la notizia alla scena con una chiamata, un messaggio o una conversazione. Non gli viene mai detto un evento segreto.

Il World DM e il Dashboard contano ogni evento una volta, nella lettura che fanno comunque, quindi non c'è una chiamata al modello in più. Con Everything attivo, la scheda elenca gli effetti sotto ogni evento e dice "counted at the next reading" mentre uno è in attesa. Gli eventi precedenti all'attivazione di questa opzione non vengono contati.

## Piani propri fuori scena

Con **Own plans** attivo nelle impostazioni del Dashboard ([[dashboard]]), un passaggio può far avanzare il piano di qualcuno che è via. L'app sceglie una persona con un piano aperto e suo, e tira da 1 a 100: fino a 50 il prossimo passo riesce, fino a 75 incontra problemi, oltre non ne viene niente stavolta. Il modello scrive il passo come uno degli eventi e dice cosa la persona intende fare dopo; il piano nel Dashboard lo prende come nuovo prossimo passo, e l'orologio di un piano a lungo termine si sposta quando il passo è riuscito. Un piano che riguarda il tuo personaggio non si muove mai in questo modo. Il registro mostra di chi era il piano, il tiro e il risultato. L'interruttore **People follow their own plans** lo disattiva.

## Incontri fuori scena

Quando gli eventi hanno lasciato due persone assenti nello stesso posto, l'app sceglie una coppia del genere a ogni passaggio e tira da 1 a 100: fino a 60 si incontrano. Il modello scrive l'incontro come uno degli eventi, e da quel momento le notizie possono passare tra loro. Il registro mostra chi, dove, il tiro e se si sono incontrati. L'interruttore **People meet off screen** lo disattiva.

## Accordi

"Verrò domani alle otto" viene mantenuto. Con **People keep agreements** attivo (lo è mentre Meanwhile è attivo), il sensore del Dashboard annota chi si è accordato con chi, su cosa, dove e quando. Serve un giorno o un'ora che entrambe le parti abbiano accettato; "un giorno" e un desiderio non sono accordi. Quando l'orologio della storia ci arriva, alla risposta viene detto cosa succede. L'app lo ha tirato quando l'accordo è stato preso: fino a 70 la persona lo mantiene in orario, fino a 85 arriva in ritardo da 15 a 57 minuti, fino a 94 arriva voce che è saltato, oltre quello se ne dimentica. Se la storia salta molto oltre l'orario, alla risposta viene detto com'è andata. Non c'è una chiamata extra al modello, e funziona con il World DM spento. Nella modalità veloce del sensore (**Fast: inside the story reply**) gli accordi non vengono registrati.

L'elenco è nel Dashboard, sotto **Quests**, nel riquadro **Agreements**. **Call off** ne rimuove uno, con un Undo; **Show past** elenca quelli precedenti con com'è andato ciascuno e il suo tiro. Il tiro di uno che aspetta ancora non viene mostrato, così non può rovinare la storia. Uno swipe della risposta dove si sono accordati revoca l'accordo.

## Nel diario del Dashboard

Nel Dashboard largo, il **Journal** di un personaggio ha una sezione **Off screen (Meanwhile)** con gli eventi capitati a quel personaggio, dal più recente, per quanto l'impostazione della scheda lascia loro mostrare: solo dove e quando sotto Hints, il testo sotto Everything, e nulla sotto Nothing. Legge solo il file di Nel frattempo; non scrive nulla nel Dashboard, quindi se ne va con uno swipe e non richiede impostazioni extra. Sul telefono il Journal non viene mostrato.

## Voci

Mentre Nel frattempo è attivo, le persone passano anche ciò che hanno sentito. Una voce nasce da un evento fuori scena o da un fatto che alcuni custodiscono (un segreto nel registro della storia), raccontata da qualcuno che lo sa e non è nella scena. Può essere vera, distorta (un dettaglio cambiato) o falsa. A ogni passaggio una persona che porta una voce può raccontarla a qualcuno a cui è legata (sono stati insieme in un evento, oppure conoscono lo stesso fatto), e lungo il cammino può cambiare. Una voce che nessuno passa per un po' svanisce. L'interruttore **Rumours spread** sotto l'interruttore Meanwhile lo disattiva; è attivo mentre Meanwhile è attivo.

Non costa nessuna chiamata extra: l'app tira i dadi per ogni passo (i numeri sono nel log) e la stessa chiamata al modello del passaggio scrive le parole. Se il modello omette le parole richieste da un tiro, quel passo viene lasciato fuori e il log lo dice.

La lista **Rumours** della scheda segue la stessa impostazione degli eventi: Hints mostra di chi è una voce e quante persone l'hanno sentita; Everything mostra le parole, se è vera, distorta o falsa, chi l'ha raccontata a chi e cosa ciascuno ha sentito. Una voce arriva a una risposta come sentito dire per le persone che la portano ("sentita come una voce, non si sa se sia vera"); la risposta di un narratore viene raccontata anche quando è distorta o falsa. Chi ha sentito una voce vera su un segreto ora lo sospetta (vedi [[litopys]] "Sospetti e segreti").

## Lettere con notizie

Con **Letters from cards** attivo (Characters > More), un personaggio che è via e ha preso parte a un evento locale o pubblico, o porta una voce, può scriverti una breve lettera al riguardo, con la propria voce (una voce come pettegolezzo). Valgono i soliti limiti delle lettere. Un evento segreto non viene mai scritto. Una volta scritta la lettera, il tuo personaggio conta come se lo sapesse in quella chat. Aprire la lettera la mostra per intero; il suo **Reply in the chat** apre la chat con la lettera citata nella casella del messaggio.

## Notizie in Social

L'app Social può permettere a un personaggio creato da una delle tue schede Roleplay di raccontare al suo forum qualcosa che gli è capitato fuori scena, o una voce che ha sentito: Social, la scheda **Life** del profilo, **Hears news from Roleplay**. Roleplay tiene per esso una breve lista di notizie locali e pubbliche (mai un segreto); Social la legge quando gli permetti di leggere Roleplay.

## Swipe ed eliminazioni

Un evento, un nuovo pettegolezzo e ogni fase di un pettegolezzo appartengono alla risposta dopo la quale sono successi. Se rigeneri quella risposta, la nuova versione viene scritta senza l'evento; se fai swipe o elimini quella risposta, se ne vanno anche gli eventi di quel passaggio, dalla storia pure, e il passaggio successivo rilegge la storia dall'ultima risposta che c'è ancora.

Correlati: [[world-dm]], [[dashboard]], [[litopys]]. Vedi [[litopys]] "Who knows" per come vengono mostrati i segreti.
