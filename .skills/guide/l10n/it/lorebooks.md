<!-- source: bc29defb4783 -->
# Lorebook

Un lorebook contiene brevi note su un mondo: luoghi, persone, regole, cose. Ogni nota è una **voce**, e si unisce alla richiesta al modello solo quando la chat ne ha bisogno. Leggi questa pagina per costruire un mondo o per capire perché un personaggio sapeva qualcosa.

Usalo per fatti stabili che contano solo quando vengono fuori; [[memory]] lo confronta con la card, la Soul, Litopys e il Data Bank.

## Dove stanno i libri

La sezione **Lorebooks** elenca tutti i libri. Il **+** sopra l'elenco crea un libro vuoto, uno con Molfar, o importa un file; l'imbuto tiene solo i libri globali, propri, condivisi o non collegati. Un libro aperto ha le schede **Entries**, **Rules** (le sue impostazioni) e **Used by** (le sue card). I libri di una card sono nella sua scheda **Lorebook** nell'editor della card; in una chat, **Backstage** li apre sopra la chat.

**Salvataggio.** Un libro si salva come una scheda. Finché qualcosa non è salvato, in basso compare una barra con **Save changes**: una sola barra per tutto il libro, le sue voci e le sue regole. **Show changes** elenca ogni voce modificata, nuova ed eliminata con com'era e com'è ora, e **Put back** ripristina solo quella. **Discard** scarta tutto, e **Bring them back** annulla quell'operazione. Aprire un altro libro o uscire chiede prima conferma. L'esportazione salva il libro memorizzato, quindi chiede anche delle modifiche non salvate.

## Come un libro arriva in una chat

Una chat legge insieme:

- ogni libro con l'interruttore **Global** attivo;
- il libro proprio della card e i libri che collega (scheda **Lorebook**: "Add a book…", "New book", "Replace…", "Unlink");
- in un gruppo, i libri propri del gruppo (scheda **Lore**) e i libri dei membri, come dice **Members' books**: "All members' books" (predefinito), "Only the speaker's books" o "None of the members' books";
- i libri della tua persona (la sua scheda **Lorebooks**);
- il world book della chat, scritto dal World DM ([[world-dm]]); non compare nell'elenco Lorebooks.

La board del prompt può spegnere un libro per una sola chat ([[canvas]]). Più libri condividono un unico spazio nel prompt, e la **Scan depth** più grande tra loro vale per tutti. Una card esportata porta con sé il proprio libro, non quelli collegati.

## Come entra una voce

1. **Scansione.** Prima di ogni risposta l'app legge i messaggi più recenti (**Scan depth**, 4 per impostazione predefinita; quelli nascosti vengono saltati) e il messaggio che invii. **Include names** aggiunge i nomi di chi parla; la nota dell'autore si unisce con il suo interruttore "Include in World Info scan".
2. **Chiavi.** Una voce **When mentioned** scatta quando una delle sue chiavi è in quel testo, come parola intera per impostazione predefinita. Una chiave in ucraino o russo corrisponde a ogni forma della sua parola (le parole di tre lettere o meno solo come sono scritte), e un nome con la maiuscola corrisponde anche nell'altro alfabeto: *Kael* trova «Каел». Una chiave di più parole le richiede una accanto all'altra, nell'ordine.
3. **Condizioni.** Chiavi secondarie, probabilità, chi parla, scena e timer possono ancora trattenerla ([[lorebook-entries]]).
4. Le voci **Always on** entrano in ogni risposta; le voci **By meaning** scattano quando la chat è vicina nel significato, con un modello di embeddings ([[memory]]).
5. **Ricorsione.** Con **Recursive scan** attivo (predefinito), viene scansionato anche il testo delle voci scattate, così una voce può portarne dentro un'altra.
6. **Spazio.** Le voci condividono un budget, circa un quarto del contesto del modello. Un **Order** più alto si prende lo spazio per primo; una voce che non ci sta resta fuori, mentre una più corta può ancora entrare. **Ignore budget** entra sempre.
7. **Posizionamento.** Ogni voce va nella sua **Position**; nello stesso punto, un Order più basso viene prima.

## Vedere cosa è scattato

**What fired** (il menu **Story** dell'intestazione della chat) mostra cosa è entrato nell'ultima risposta, cosa è stato trattenuto e perché ([[memory]]). In un libro, **Test triggers** controlla un messaggio incollato ("Use chat" prende in prestito i timer e la card di una chat); **Active in the open chat**, nel menu "More" dell'elenco dei libri, controlla la chat aperta. Entrambi leggono solo le chiavi e non tirano mai la probabilità.

## Importare, esportare, tradurre

L'importazione accetta i file dell'app stessa e i file World Info di SillyTavern; le voci senza testo vengono saltate. L'esportazione (il ⋮ sopra l'elenco, o nel libro) salva un libro, o tutti in uno zip, nel formato dell'app con Global disattivato. **Translate this lorebook** (il menu "More" del libro) conserva le vecchie chiavi accanto alle nuove.

## Molfar e i tuoi libri

**+**, **Create with Molfar** sopra l'elenco dei libri costruisce un libro insieme a te. Molfar può anche aggiungere, cambiare ed eliminare voci, creare un libro e collegarlo. Mostra una modifica del genere nella sua chat e scrive solo quando premi **Apply**; per un libro condiviso la card indica quante altre card, gruppi, personas e chat raggiunge. Anche l'annullamento chiede conferma. Il world book di una chat si modifica nella scheda World. Un lavoro grande, come un mondo intero, può scriverlo direttamente nel file; la sua risposta dice cosa è cambiato. Vedi [[characters]], [[vertep:molfar]].
