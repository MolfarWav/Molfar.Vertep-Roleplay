<!-- source: f3a1abe058cc -->
# Anima di un personaggio

Un'anima è il temperamento di un personaggio verso di te: come ti tratta all'inizio della storia, quanto velocemente cresce ogni sentimento e cosa lo ferisce o gli piace di più. È l'input dei numeri di relazione della Dashboard ([[dashboard]]). Ti serve questa pagina se vuoi che un personaggio reagisca a modo suo, o se ti chiedi perché è apparsa una proposta.

## Cosa contiene un'anima

Classe (romantica, alleata, neutrale o ostile), pronomi, valori iniziali per fiducia, comfort, attrazione, rispetto e affetto (da -20 a +20; 0 è uno sconosciuto), familiarità (quanto bene il personaggio ti conosce all'inizio della storia, da 0 a 100, a prescindere da come si sente; vuoto significa sconosciuto), tratti (dominanza, sicurezza, timidezza, pazienza, curiosità), spettri che inclinano quanto velocemente cresce un sentimento, fattori scatenanti e valori (cose che colpiscono più forte o piacciono di più), una riga sul come affronta la tensione e altri nomi con cui il personaggio è conosciuto. L'articolo della Guida *Soul of a character* spiega ogni campo.

L'anima non conserva ciò che accade in una storia. Non cambia mai durante il gioco; la Dashboard tiene i numeri che cambiano per ogni chat. Un personaggio senza anima gioca semplicemente neutrale, con ogni moltiplicatore a 1 e valori iniziali a 0.

## Dove si modifica

Apri una scheda, poi la scheda **Soul**. Ogni personaggio è una linguetta in alto: una scheda con un personaggio ha una linguetta, una scheda narratore ne ha una per ogni personaggio ricorrente. Scegli una linguetta e modifica i suoi campi, poi premi "Save soul". Il "Save changes" della scheda in fondo scrive anche le modifiche non salvate dell'anima, e uscendo dalla scheda con alcune viene chiesto prima. I tratti e gli spettri salvati sono fissi; "Edit" li sblocca e la scheda avverte che un cambiamento tocca i prossimi turni di ogni chat con questa scheda. "Delete soul" è nel menu "More actions". "Add" o "Add by hand" crea tu stesso un'anima per un nome.

Solo i personaggi principali ricevono un'anima. I passanti che la storia inventa ne restano senza, di proposito.

## Valutazione automatica e proposte

Per impostazione predefinita l'app propone un'anima per una scheda che non ne ha: subito dopo l'importazione e al primo aggiornamento della Dashboard di una chat. Un modello legge la scheda, i lorebook e i messaggi recenti. Una proposta non viene salvata nella scheda. Un banner mostra "Proposta (automatica)" con "Esamina", "Accetta tutto" e "Ignora"; oppure "Salva anima" su un singolo personaggio. Finché non decidi, la proposta agisce già nel gioco come anima provvisoria. "Ignora" ferma la valutazione automatica per questa scheda. Se una valutazione fallisce, il banner mostra "Riprova" e "Scegli un altro modello", e indica il modello che ha fallito e quello in vigore. Un modello che scegli lì sostituisce quello in vigore dove è impostato: il modello "Character writing" a livello di app (**Game setup → Models**) se è quello che viene eseguito, altrimenti quello della scheda stessa (scheda Profilo, "Models"). Il modello sensore della Dashboard viene lasciato com'è. Le proposte in attesa compaiono anche nella Posta in arrivo.

## Posso valutare di nuovo dalla schermata?

Sì, con lo stesso pulsante. L'unico pulsante di valutazione nella scheda Anima cambia etichetta in base a cosa è selezionato:

- Senza personaggio selezionato, o con uno che non ha ancora un'anima salvata: "Valuta ora". Valuta solo i personaggi che non hanno anima; se non ne resta nessuno dice solo che non c'è nulla di nuovo. Valutare un personaggio che non ha ancora un'anima si può fare anche con "Valuta questo personaggio".
- Con un personaggio che ha già un'anima salvata selezionato: "Valuta di nuovo". Chiede a un modello un'anima nuova per quel solo personaggio e la mostra come aggiornamento da esaminare accanto a quella salvata. Se hai modifiche non salvate chiede prima "Valutare di nuovo?" perché verrebbero sostituite. Se la nuova valutazione è uguale all'anima salvata, ti viene detto che non c'è nulla da cambiare.

Nulla viene sovrascritto finché non premi "Salva anima". La valutazione viene eseguita sul modello della scheda stessa (scheda Profilo, "Models"), altrimenti sul modello "Character writing" a livello di app, altrimenti sul "Modello sensore" della Dashboard, altrimenti sul modello predefinito dell'app (anche la valutazione automatica di una chat prova prima il modello della chat rispetto a quello predefinito). Una riga nella scheda indica quello in vigore e da dove proviene. L'interruttore "Valuta i personaggi automaticamente" nelle impostazioni della Dashboard controlla solo la prima valutazione automatica, non questo pulsante.

Puoi anche chiedere a Molfar nella sua chat di valutare o regolare un'anima; scrive lo stesso tipo di proposta ([[vertep:molfar]]).
