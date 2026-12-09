<!-- source: 41fbb94c57fe -->
# Personaggi, persone e gruppi

Tutto ciò con cui giochi vive in quattro sezioni: Characters, Groups, Personas e Marketplace. Questa pagina spiega a cosa serve ciascuna; gli articoli della Guida *Your characters*, *The card editor tabs* e *Groups of characters* contengono i dettagli.

## Schede

Una scheda è un personaggio: descrizione, personalità, scenario e un primo messaggio. Un tag scritto `group: Guild of Ravens` o `faction: Guild of Ravens` inserisce anche il personaggio della scheda in quel gruppo, così un fatto di memoria raccontato al gruppo è noto a loro ([[litopys]]). La sezione Characters mostra le tue schede come griglia o elenco, con ricerca, tag, cartelle, preferiti (una stella) e diversi ordinamenti. Apri una scheda per modificarla. Le modifiche restano in una bozza fino a "Save changes"; uscendo con modifiche non salvate viene chiesto prima.

L'editor ha sei schede:

- **Core**: il testo della scheda, il dialogo e il saluto.
- **Profile**: la stessa descrizione suddivisa in campi strutturati (identità, aspetto, obiettivi). Ogni salvataggio li riscrive nel testo della scheda. Una scheda narratore può descrivere qui un intero cast. Vedi "La scheda Profile" qui sotto.
- **Soul**: come il personaggio reagisce a te, più le abitudini. Vedi [[soul]].
- **Memory**: le chat concluse che il personaggio ricorda. Vedi [[memory]].
- **Lorebook**: i libri collegati a questa scheda.
- **More**: colori e voci, sprite (vedi [[sprites]]), galleria, regex, impostazioni avanzate.

Una scheda può interpretare più personaggi contemporaneamente (un narratore o game master). In Colors, "Voices" assegna a ogni interlocutore il proprio colore. Se non elenchi voci, ci pensa la chat: una scheda che contiene più personaggi (sezioni intitolate a ciascuno) colora da sola le battute di ogni personaggio, ognuno con un colore diverso, mantenuto con la chat. In qualsiasi altra chat, apri il menu della chat, "Voice colors", e attiva l'interruttore; "Spread colors" assegna un colore diverso a chiunque tu non abbia scelto. Questo richiede la dashboard Relationship, che fornisce l'elenco dei personaggi. Quando le voci sono colorate, una battuta prende il colore di chi la pronuncia: il nome con cui si apre ("Rhea:"), un nome accanto a un verbo di parlato ("— No, — dice Esh"), oppure un lei o lui che indica l'unico personaggio di quel genere nominato prima nella stessa risposta ("— Va bene, — dice lei"). Un parlante che non è nell'elenco (un passante nominato solo nella storia) riceve un colore proprio, sempre lo stesso, lontano dai colori già usati. Chi non ha alcun nome ("— Siediti, — dice la donna con gli occhiali, guardando Natsumi") mantiene il colore del tema: un nome più avanti nella narrazione non gli presta il proprio colore. Una battuta che non nomina nessuno mantiene il colore del parlante precedente; prima che qualcuno venga nominato, resta il colore del tema. Se la storia chiama un personaggio con un nome diverso da quello della scheda (la scheda dice "Afrodite", la storia dice "Ada"), la chat può elencare due persone e colorarle separatamente. Due modi per renderle una sola: nella dashboard Relationship apri il menu del personaggio e scegli "Same person as...", oppure aggiungi alla scheda una riga come "Also called: Ada", così il nome è noto dalla prima risposta. Una parola breve tra virgolette nel mezzo di una frase ("lo chiamò «tradimento» e se ne andò") è letta come termine, non come parlato, e non viene colorata. Per capire perché una battuta ha quel colore, apri il menu della chat, "Voice colors", e attiva "Show who speaks and why": un piccolo segno dopo ogni citazione indica il parlante e la regola.

## La scheda Profile

La scheda è un modulo che scrive la Description e la Personality della scheda, che è ciò che leggono le chat. Si apre con una riga che lo dice, e sotto l'interruttore "Free write": con Free write attivo scrivi tu Description e Personality e i campi smettono di modificarle (vengono conservati, ma le chat non li vedono). Accettare "Structure it" disattiva di nuovo Free write.

Ogni sezione tranne Identity e Notes ha un interruttore "In chats". Una sezione disattivata conserva i suoi campi ma non scrive testo, quindi le chat non la vedono e ogni chat porta meno token; anche "Fill empty" la salta. Sexuality, Trauma e Circles partono disattivati finché non li attivi o li compili.

Tre pulsanti stanno sotto il pannello "Models", ciascuno con il modello che usa scritto sotto:

- "Structure it" ordina il testo della scheda nei campi. Legge una scheda lunga a parti.
- "Fill empty" propone valori solo per i campi vuoti. Il ritratto va insieme solo ai campi Appearance, al modello di immagini; tutto il resto va al modello di testo senza l'immagine. Una richiesta per entrambi è due chiamate e una proposta da rivedere. Su una scheda più lunga della finestra del modello legge le parti che contano per i campi che compila (il testo Personality per tratti, paure e obiettivi, la Description per aspetto e background), e la proposta dice quanto della scheda ha letto.
- "Read from picture" riscrive i campi Appearance dal ritratto o da un'immagine che alleghi. "Rewrite fields that are already filled" è spuntato a meno che tu non lo deselezioni, e la finestra ricorda la tua scelta.

"Models" contiene due scelte per questa scheda, salvate con "Save changes": il modello di testo (Structure it, Fill empty, il rating Soul) e "Reading the portrait". "Don't send the portrait" mantiene Fill empty solo testo; Read from picture funziona comunque. Una scelta per ogni scheda è in Roleplay settings, "Card tasks".

**Relazioni e la coppia iniziale.** Ogni riga di Relazioni (un nome, come sono legati, note) ha sotto di sé un blocco **Starting pair**, ripiegato, con un riepilogo su una riga di ciò che è impostato. Indica come questo personaggio e quella persona si pongono l'uno rispetto all'altra quando inizia una nuova chat, tra loro due. Non è come il personaggio si sente nei tuoi confronti: quello è la scheda Soul. Scegli una vicinanza (da Stranger a Confidant), un sentimento (Cold, Cool, Neutral, Warm, Close) e dei legami (sibling, rival, boss e così via); ciascuno è facoltativo, e senza alcun legame scelto la parola della relazione viene letta come uno. Un sentimento freddo mantiene una coppia sotto Acquaintance, e una vicinanza da Acquaintance in su richiede un sentimento sufficientemente caldo, così il blocco mostra lo stato in cui la coppia inizierà davvero. Una scheda narratore assegna a ogni personaggio aggiunto le proprie righe di Relazioni, così una sola scheda può descrivere un'intera rete di rivali e vecchi amici. La Dashboard lo legge una volta, quando entrambe le persone sono presenti e la coppia non ha ancora un legame ([[dashboard]]); una chat che ha già la coppia la mantiene, quindi una scheda che modifichi in seguito cambia solo le nuove coppie. La coppia è contrassegnata **from the card** e può essere modificata a mano come qualsiasi altra. I personas non la hanno.

## Persone

Una persona sei tu: nome, pronomi, descrizione, avatar. Il modello la vede ovunque il prompt parli dell'utente. "Use this persona" la rende la tua predefinita e passa la chat aperta a quella. Una persona può portare i propri lorebook e può essere bloccata su personaggi scelti, così le nuove chat con loro iniziano con essa. La scheda Lorebooks di una persona elenca i libri che porta (aprine uno, scollegalo, aggiungine altri da un elenco in cui puoi cercare, o iniziane uno nuovo). Una persona può avere un libro proprio ("New book" su una scheda vuota lo crea, "Replace" lo sostituisce): viaggia dentro il file della persona, così Export e Backup lo portano con sé e importare il file su un altro dispositivo lo riporta indietro, collegato. I libri che si limitano a collegare restano nella libreria di quel dispositivo; un collegamento il cui libro manca appare come riga "Not in your library" che puoi rimuovere. Import nella schermata Personas accetta una persona da un'altra app (un nome e una descrizione), un backup di più persone, o un elenco `{ name: description }`; una persona che nomina libri che non hai ancora importato viene importata comunque, con una nota su quali mancano.

## Gruppi

Un gruppo mette più personaggi in una chat. "New group" apre un selettore (ricerca, preferiti, tag, ordine di parola); "Next" crea il gruppo e apre il suo editor, dove "Start chat" avvia la prima chat. L'editor ha Overview, Members, Scene, Turns, Direction, Lore e Chats. La scheda Direction e la barra in una chat di gruppo sono descritte in [[direction]]. La scheda Turns decide chi risponde: Narrator (una risposta parla per tutti) o Each in turn. Un nuovo gruppo inizia come Narrator.

La scheda Turns ha anche **How they talk**: **Interruptions** (i membri si inseriscono, parlano sopra gli altri o ignorano una domanda quando si addice al loro carattere), **Own goals** (i membri obiettano, contrattano o rifiutano quando un piano va contro chi sono, anche se crea tensione con te) e **Draw in quiet members** (chi è stato in silenzio per un po' ha più occasioni di rispondere, e a una scena narrata viene chiesto di coinvolgerlo). I primi due sono Off, Can o Should: Can lo consente quando si addice alla scena, Should se lo aspetta, e se ogni risposta diventa un litigio, torna a Can. I nuovi gruppi iniziano con Can e Draw in attivi; i gruppi più vecchi tengono tutto disattivato finché non lo attivi. Il pulsante Turns della chat può cambiarli solo per una chat, e la finestra New chat di un gruppo ha gli stessi tre sotto **How they talk** (chiusi, mostrando "group default" finché non ne cambi uno), così una chat può iniziare con i propri. Nella scheda Members, apri la sezione "In this group" di un membro per dargli una **voice** che usa solo questo gruppo: fino a due abitudini di parlato (parla a frammenti, non fa mai domande) e fino a cinque battute di esempio. Poche righe insegnano il ritmo meglio degli aggettivi, e personaggi diversi dovrebbero rispondere alla stessa notizia in modo diverso.

Un gruppo non è una scheda: eliminare un gruppo elimina le sue chat, mai i suoi membri. I membri senza un colore proprio ricevono automaticamente colori diversi.

## Ottenere schede

- "Import card" accetta file PNG o JSON, uno o molti, e link a Chub, RisuRealm, CharaVault, Botbooru o a un file diretto.
- Il Marketplace cerca in più fonti contemporaneamente; apri un risultato per leggere la scheda completa prima di importarla. Ogni fonte ha il proprio ordinamento e filtro per adulti, e alcune richiedono un download manuale.
- Export scrive un PNG con la scheda dentro.
- "With Molfar" su Home (e in Lorebooks) chiede a Molfar di abbozzare con te una scheda o un lorebook. Vedi [[vertep:molfar]].

## Lettere dalle schede

Una scheda che non giochi da un po' può scriverti una breve nota con la propria voce. La nota arriva nella inbox ("Waiting on you" di Home, il pulsante inbox nella barra laterale) come Lettera verde. Aprirla mostra l'intera lettera in un lettore: chi l'ha scritta, quando e perché. Una lettera letta esce dal conteggio ma resta nella inbox, in grigio e segnata come Letta, finché non la elimini. Nel lettore, **Reply in the chat** apre la vecchia chat (oppure **Reply in a new chat** ne inizia una con la scheda) con la lettera citata nella casella del messaggio, per rispondere sotto di essa; non viene inviato nulla finché non invii tu, e la lettera è conclusa. Una lettera da una scheda senza Anima ha anche **Open the Soul tab**. **Dismiss** elimina la lettera, **Stop letters** interrompe le lettere di quella scheda. Una lettera non scrive mai in una chat da sola e non inventa mai eventi.

È **disattivata finché non la attivi**. Mentre è disattivata, una scheda verde "Let your characters write to you" sta in cima alla sezione Characters e in "Waiting on you" di Home: **Turn on** la attiva subito, **Not now** nasconde la scheda per sempre. I numeri (giorni di inattività, lettere al giorno, giorni tra lettere di una stessa scheda, il modello di scrittura) e le schede che hai fermato sono in Characters, More, Letters from cards. Le lettere vengono controllate ogni poche ore mentre l'app è aperta: una chat inattiva da 14 giorni, una scheda mai giocata per 14 giorni, e una scheda giocata senza Soul (una volta). Se il modello di scrittura fallisce tre controlli di fila (o nessuno è impostato), la inbox mostra un errore rosso "Letters" con il motivo, e Open ti porta alle impostazioni delle Letters; una lettera che arriva, un modello diverso o disattivare le lettere lo cancella.

## Ritratti per schede che non ne hanno

Una scheda senza un'immagine propria (niente, o l'avatar predefinito) può essere disegnata. **Una scheda:** nell'editor della scheda, "Draw" sotto il ritratto apre una finestra: scegli il modello di immagini, un modello di testo (il modello Card tasks) scrive una descrizione della scheda, che puoi modificare, e il modello di immagini la disegna. L'immagine va subito nella Gallery della scheda e "Use as portrait" la rende l'avatar. **Molte schede:** Characters, More, "Draw missing portraits (N)" chiede quale modello e poi le disegna una dopo l'altra tramite la scheda di avanzamento; Cancel si ferma tra una scheda e l'altra e una scheda che fallisce è elencata con il motivo.

"Draw with" elenca i modelli di immagini di Settings > Images: un ComfyUI o Forge locale accanto ai modelli API. La prima scelta è il modello di immagini dell'app (Extensions > Image generation); una scelta qui viene ricordata solo per i ritratti, e il "Generate image" di una persona (Personas, il ritratto della persona) offre lo stesso "Draw with" e condivide la scelta. Un modello addestrato sui tag riceve una riga di tag, un modello API un paragrafo. Una scheda con solo un nome non ha nulla da descrivere, e la finestra lo dice. La generazione di immagini deve essere attiva (Extensions); le finestre lo dicono e aprono Extensions sulla sua scheda Image Generation.

## Cosa non contiene una scheda

Lo stato di Dashboard, i capitoli e i fatti appartengono a ogni chat, non alla card. Anche la tab Memory della card (abitudini mantenute, "How they changed") non fa parte della card e non compare mai in un export. La Soul, al contrario, è salvata nella card.

Poi: [[first-story]] per la prima chat, o [[soul]] per il profilo di reazione.
