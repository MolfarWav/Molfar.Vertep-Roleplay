<!-- source: 8d55c076b5ef -->
# Dove stanno le impostazioni di Roleplay

Roleplay non ha un'unica pagina di impostazioni per tutto. Le impostazioni stanno vicino a ciò che cambiano, e due di esse sono nelle Impostazioni principali di Molfar Vertep. Questa pagina è un indice.

## Due Impostazioni, da non confondere

- **The main Settings** di Molfar Vertep (l'ingranaggio dell'intera pagina): modelli e connessioni, backup dell'intero profilo, aggiornamenti. Scegli e prova i modelli lì; vedi [[vertep:settings]] e [[vertep:models]]. I modelli con stella lì compaiono come cambi rapidi in una chat.
- **Roleplay settings**: il pulsante "Roleplay settings" nell'intestazione della Home (su un telefono, nel menu). Anche le Impostazioni principali elencano questa app: sotto "Impostazioni delle app", in alto, premi l'app (lì si chiama "Vertep") e si apre su questa pagina. Ha undici sezioni: Aspetto, Comportamento chat, Streaming, Temi, Colori della prosa, CSS personalizzato, Attività sulle schede, Modelli di supporto, Importazione, Dati e Guida. Una casella di ricerca in alto le filtra.

Cosa fanno le sezioni, in breve: Aspetto è lingua, caratteri, larghezza della chat e avatar; Comportamento chat ha interruttori come invio con Invio, conferma delle eliminazioni e "Spell check in the message box" e "Autocorrect in the message box" (entrambi disattivati per impostazione predefinita: il controllo ortografico sottolinea le parole scritte male e propone correzioni, il che con i nomi inventati significa molto rosso; la correzione automatica lascia che la tastiera cambi le parole, cosa che su un telefono può scontrarsi con asterischi, virgolette e macro; si applicano alla casella del messaggio e all'editor espanso); Streaming sceglie se mostrare le risposte mentre vengono scritte o a conclusione; Attività sulle schede sceglie il modello usato dagli aiutanti delle schede ("Structure it", "Fill empty") quando una scheda non ha un suo modello; *Modelli di supporto* è un elenco di sola lettura di ogni aiutante in background (il sensore della Dashboard, la valutazione di Soul, "Structure it" e "Fill empty", il World DM dopo le risposte, la costruzione del World, Nel frattempo, Direction, la Library, Letters from cards e gli agenti) con il modello che gira ora e da dove viene: la propria impostazione, il sensore della Dashboard, il World DM, la Library, il modello della chat o il predefinito dell'app. Un aiutante il cui campo è vuoto prende quello del successivo, quindi un solo campo può decidere su cosa girano più aiutanti: il modello sensore della Dashboard fa girare anche la valutazione di Soul, "Structure it", "Fill empty" e gli agenti quando i loro sono vuoti, e il World DM e Nel frattempo quando il World non ha un modello per loro. Ogni riga dice dove cambiare il suo modello. La stessa riga, "Model in force: X (from)", sta sotto il modello sensore della Dashboard e il modello di Attività sulle schede; Importazione porta dentro preset, personaggi, lorebook, chat e uno zip di backup (un preset SillyTavern arriva con le sue liste di scelta come Scelte, le spiegazioni dell'autore come note e i suoi blocchi "non toccare" bloccati, e le sue variabili funzionano come funzionano lì, un valore che contiene altre macro incluse; un preset esportato da Roleplay torna con tutte le sue Scelte). "Zip di backup" accetta anche una cartella di dati SillyTavern compressa, o lo zip di "Download Backup" di SillyTavern: entrano personaggi, lorebook, preset, persona e chat, e la cartella degli sprite di un personaggio (`characters/<Name>/joy.png` e simili) diventa le immagini di espressione di quel personaggio. Una libreria grande viene inviata in più parti, una dopo l'altra, e le immagini che non sono schede (sfondi, miniature) vengono lasciate fuori, così come i backup delle chat, gli indici vettoriali, le estensioni installate (i loro script regex salvati restano), i file utente e le chiavi. Le chat di gruppo di SillyTavern non vengono importate. Una singola chat di più di circa 3 MB è elencata come non importata: importa quella da sola con "Chat"; Dati esporta e ripristina i dati propri di Roleplay come zip (l'intero profilo viene salvato dal Backup delle Impostazioni principali); Guida mostra o nasconde i brevi tour e le "What's new".

## Impostazioni che vivono altrove in Roleplay

- **Dashboard**: il suo pulsante "Settings", con le schede Sensor, Vocabolario eventi, "What the model sees" e "Tune with Molfar". Vedi [[dashboard]].
- **Litopys**: l'ingranaggio "Litopys settings" nella Library. Vedi [[litopys]].
- **World DM**: il foglio World nell'intestazione della chat e la sezione World; "World settings" contiene il modello DM. Vedi [[world-dm]].
- **Agents**: le bacheche Agents e "Agent sets" del Canvas e la scheda Agenti della chat. Vedi [[agents]].
- **Prompt e campionamento**: la sezione **Presets** (sezioni che puoi cambiare, variabili, campionatori e un'anteprima della richiesta finale) e la bacheca Prompt del Canvas per una chat. Il pannello Preset di una chat mostra, sotto il nome del preset, una riga "Works with": le funzioni di questa chat per cui il preset ha delle regole (Dashboard, Litopys, World DM, dadi...), e quali di esse sono disattivate in questa chat.
- **Le impostazioni di una scheda**: le schede del suo editor, inclusi colori, regex e opzioni avanzate. Vedi [[characters]].
- **Lorebooks**: ogni libro ha le proprie regole (profondità di scansione, limite di dimensione, interruttore Global). Vedi [[memory]].
- **La Inbox** ha interruttori per tipo per ciò che conta come in attesa di te: il blocco Notices delle impostazioni di Litopys (fatti, blocchi del ritratto, abitudini, missioni, errori); quello per le anime è nella scheda Soul. Ogni tipo ha il suo colore negli avvisi della chat (vedi [[litopys]]).

## Strumenti

La sezione **Tools** è una fila di schede, raggruppate in Pannelli (pannelli dei plugin come Tool Calling), Testo e voce e Sistema.

- **Regex**: script di trova-e-sostituisci che funzionano solo nei posti in cui li attivi. Uno script senza flag nella casella Flags sostituisce solo la prima corrispondenza (aggiungi `g` per ogni corrispondenza; un'importazione da SillyTavern mantiene ciò che diceva il pattern). Uno script che impiega troppo tempo, o il cui risultato supererebbe circa tre milioni di caratteri in un singolo messaggio (un pattern che corrisponde a una stringa vuota ovunque, con un wrapper come sostituzione), viene saltato e il testo viene mostrato com'era.
- **Translation**: provider, due lingue e una modalità di traduzione automatica; traduce anche la chat aperta.
- **Image Generation**: il modello della chat descrive la scena e un modello di immagini la disegna. Disattivata per impostazione predefinita. Con la modalità interattiva attiva, controlli prima ogni prompt.
- **TTS**: legge le risposte ad alta voce. Disattivato per impostazione predefinita.
- **Data Bank**: documenti di testo usati per il recupero ([[memory]]).
- **Backgrounds**: le immagini dietro le tue chat.
- **MCP**: server di strumenti condivisi dal motore. Ognuno parte disattivato in questa app; attiva ciò che ti serve.
- **Plugins**: mostra quali plugin girano dietro l'app e cosa può fare ciascuno. Installazione, attivazione e disattivazione avvengono con il pulsante Plugins in Molfar Vertep, non qui.
- **Tool Calling** (in Pannelli): consente al modello di usare strumenti mentre scrive. Dado e Immagine sono integrati e restano disattivati finché non li accendi.

Inoltre: **Shortcuts** contiene le risposte rapide, che possono essere eseguite da sole in base agli eventi; Temi cambia subito la tavolozza, Colori della prosa ricolora discorso e narrazione, e il CSS personalizzato viene applicato per ultimo. Una chat può avere anche un proprio CSS: nella chat, **More** > **Chat CSS**. Si vede mentre scrivi, si applica solo a quella chat e prevale sul CSS personalizzato globale e sul CSS del personaggio.

Torna all'[[index]].
