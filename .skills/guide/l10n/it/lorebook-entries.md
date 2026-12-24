<!-- source: d4d3ff4bfd39 -->
# Impostazioni delle voci di lorebook

Ogni impostazione di una voce di lorebook e del suo libro, nell'ordine dell'editor, con il suo valore predefinito. Usala quando una voce scatta troppo spesso, troppo di rado o nel punto sbagliato; [[lorebooks]] spiega l'insieme.

Apri una voce nella scheda **Entries** di un libro ("Add entry" ne crea una); le modifiche restano in una bozza finché non premi **Save changes** in fondo (vedi [[lorebooks]]); un puntino ambra nell'elenco segnala una voce modificata. Nell'elenco l'icona dice cosa fa scattare una voce: un fulmine (sempre attiva), un messaggio (quando viene menzionata), un cervello (per significato), un segno rosso (una voce con chiavi ma senza chiavi, che non scatta mai; il filtro **Needs attention** mostra solo queste). La riga sotto il titolo indica le sue chiavi. **Select several** cambia molte voci in una volta.

## La parte alta della voce

- **Title** (non inviato) e un interruttore on/off.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: il testo che viene inviato, con il suo conteggio di token. Breve, concreto, un solo argomento.
- **When it appears**: "Always on" (ogni risposta; tienile poche e brevi), "When mentioned" (il predefinito: quando una chiave è nella chat) o "By meaning" (quando la chat recente è vicina nel significato; vedi [[memory]]).
- **Keys**: scrivi una parola, poi Invio o una virgola; basta una forma base di una parola ucraina o russa. **regex keys** rende ogni chiave un'espressione regolare (una chiave scritta come `/pattern/` lo è comunque). Una voce "When mentioned" senza chiavi non scatta mai.
- **Folder**: serve solo a ordinare l'elenco, non cambia mai quando la voce scatta ([[memory]]).

## Where it goes

- **Position** (predefinito "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Senza nota dell'autore, le due posizioni della nota entrano a profondità 4. Quando il preset non ha un posto per il lore del personaggio, quelle voci si uniscono alla fine del blocco di sistema.
- **Role** e **Depth**, solo per "In chat at depth": system (predefinito), user o assistant; profondità 4 per impostazione predefinita, contata in messaggi dalla fine (0 = dopo il più recente).
- **Order** (100): più alto va più avanti nel suo punto e vince il budget.
- **Ignore budget** (disattivato): inserita sempre; occupa comunque spazio.

## Only when…

- **Secondary keys** con una **Logic**: "and any of" (una deve esserci, il predefinito), "and all of", "but none of", "but not all of" (fallisce solo quando ci sono tutte). Le chiavi principali devono colpire per prime. Una voce entrata "By meaning" ha comunque bisogno delle sue chiavi secondarie.
- **Add condition**: fino a quattro blocchi in più, cinque in tutto, ciascuno con la propria regola. Ognuno deve essere soddisfatto. Esempio: chiavi *castello*, "but none of" *rovine*.
- **Chance** (100): la probabilità che scatti quando scatterebbe; tirata una volta per risposta.
- **Only these speakers**: scatta solo quando la risposta è pronunciata da un personaggio scelto; **Exclude them instead** significa "mai per loro".
- **Only speakers with these tags**: lo stesso, in base ai tag delle card.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (richieste in background). Nessuna spuntata significa tutte. Una nuova versione di una risposta conta sia come swipe sia come regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** e **Weather**, come li ha letti l'ultima volta la Dashboard ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** e **Or they learn it when this happens**, oppure **Start from a hidden trait** ([[memory]]).

## How long it stays

Contato in messaggi della chat.

- **Stays on once it has fired** (disattivato): dopo che le sue chiavi hanno colpito una volta in questa chat, la voce continua a scattare per il resto della chat. Ha bisogno di chiavi. Tagliare quel messaggio o farne lo swipe la termina. Salta la probabilità e il cooldown, non il ritardo.
- **Sticky** (0): resta attiva per questo numero di messaggi dopo essere scattata, senza un nuovo tiro di probabilità.
- **Cooldown** (0): dopo essere scattata, la voce aspetta questo numero di messaggi prima di poter scattare di nuovo; con Sticky, l'attesa parte quando il tempo sticky finisce. Il tuo messaggio e la risposta sono due messaggi, quindi Cooldown 3 salta la risposta successiva. Uno swipe o un regenerate della stessa risposta non conta come un nuovo scatto. Esempio: Sticky 3, Cooldown 5 mantiene il tempo atmosferico di una scena per tre messaggi, poi riposa per cinque.
- **Delay** (0): non scatta finché la chat non ha questo numero di messaggi.

## Groups and chains

- **Group name**: di un gruppo scatta una sola voce per giro. Le virgole mettono una voce in più gruppi.
- **Weight** (100): il vincitore è estratto a caso, pesato da questo valore.
- **Group scoring** ("Book default", "On", "Off"): restano nell'estrazione i membri le cui chiavi colpiscono di più.
- **Prioritize in group**: vince sull'estrazione; tra più voci così, quella con l'Order più basso. Un membro ancora sticky o che resta attivo le batte tutte.
- **Not triggered by other entries**: la ricorsione non può farla scattare.
- **Does not trigger others**: il suo testo non viene scansionato per altre chiavi.
- **Waits for recursion level** (0 = disattivato): scatta solo da quel giro di ricorsione in poi.

## How its keys match

Le prime tre: "Book default", "On" o "Off".

- **Case sensitive**: la chiave deve comparire esattamente come scritta: niente forme della parola, altro alfabeto o controllo della parola intera. Le chiavi regex lo ignorano: non guardano mai le maiuscole.
- **Whole words**: una chiave corrisponde a una parola intera, non a parte di una più lunga.
- **Word forms**: le chiavi ucraine e russe corrispondono a ogni forma; un nome con la maiuscola di quattro lettere o più corrisponde anche nell'altro alfabeto.
- **Scan depth** (0 = quella del libro): quanti messaggi recenti legge questa voce.
- **Also scan**: descrizione, personalità, scenario (della card che parla) e persona.
- **Automation id**: conservato per i libri di SillyTavern; Roleplay non lo esegue.

## La scheda Rules del libro

### What it reads

- **Scan depth** (4): quanti dei messaggi più recenti vengono cercati.
- **Include names** (attivo): la scansione legge "Nome: testo", quindi un nome può essere una chiave.
- **Whole words** (attivo), **Word forms** (attivo), **Case sensitive** (disattivato): i valori predefiniti per le sue voci.
- "If too few entries fire": **Min activations** (0 = disattivato) legge più a fondo nella chat finché non scattano tante voci quante indicate; **Min activations max depth** (0 = tutta la chat) limita fin dove.

### How much fits

- **Context %** (25): lo spazio parte da un quarto del contesto del modello, meno la lunghezza della sua risposta. Un numero più alto lo rende più grande; uno più basso non lo rende più piccolo.
- **Budget cap** (0 = nessuno): un limite rigido, in caratteri (circa quattro per token).
- **Overflow alert**: conservato, ma per ora non mostra alcun avviso; What fired elenca cosa ha tagliato il budget.

### Order and chains

- **Insertion strategy**: "Character first" (predefinito: i libri delle card della chat prendono lo spazio per primi e vengono per primi), "Global first" o "Evenly" (conta solo l'Order).
- **Group scoring** (disattivato): il predefinito per le sue voci.
- **Recursive scan** (attivo): il testo delle voci scattate viene cercato per altre chiavi.
- **Max recursion** (2): giri di scansione in tutto, il primo incluso, quindi 2 permette alle voci di attivare altre voci una volta; 0 significa 3.

### Wrapper text

- **Format template** (vuoto: le voci entrano così come sono): avvolge ogni voce del libro; `{{original}}` segna il testo della voce. "Use default" imposta `[Relevant lore: {{original}}]`.

I limiti di "By meaning" (quante voci, quanto vicine) non hanno un controllo qui; vedi [[memory]].
