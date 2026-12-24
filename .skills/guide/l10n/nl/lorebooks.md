<!-- source: bc29defb4783 -->
# Lorebooks

Een lorebook bevat korte notities over een wereld: plaatsen, mensen, regels, dingen. Elke notitie is een **item**, en het komt alleen bij het verzoek aan het model wanneer de chat het nodig heeft. Lees dit om een wereld te bouwen of om te zien waarom een personage iets wist.

Gebruik het voor vaste feiten die er alleen toe doen wanneer ze ter sprake komen; [[memory]] vergelijkt het met de kaart, Soul, Litopys en de Data Bank.

## Waar boeken staan

De sectie **Lorebooks** toont elk boek. De **+** boven de lijst maakt een leeg boek, een met Molfar, of importeert een bestand; de filter houdt alleen globale, eigen, gedeelde of niet-gekoppelde boeken. Een geopend boek heeft de tabbladen **Entries**, **Rules** (de instellingen ervan) en **Used by** (de kaarten ervan). De boeken van een kaart staan op het tabblad **Lorebook** in de kaarteditor; in een chat opent **Backstage** ze over de chat heen.

**Opslaan.** Een boek wordt opgeslagen zoals een kaart. Zolang er iets niet is opgeslagen, staat onderaan een balk met **Save changes**: één balk voor het hele boek, de entries en de regels. **Show changes** toont elke gewijzigde, nieuwe en verwijderde entry met wat het was en wat het nu is, en **Put back** zet alleen die ene terug. **Discard** gooit alles weg, en **Bring them back** maakt dat ongedaan. Een ander boek openen of weggaan vraagt eerst om bevestiging. Exporteren slaat het opgeslagen boek op, dus het vraagt ook naar niet-opgeslagen wijzigingen.

## Hoe een boek een chat bereikt

Een chat leest samen:

- elk boek met de schakelaar **Global** aan;
- het eigen boek van de kaart en de boeken die ze koppelt (tabblad **Lorebook**: "Add a book…", "New book", "Replace…", "Unlink");
- in een groep de eigen boeken van de groep (tabblad **Lore**) en de boeken van de leden, zoals **Members' books** zegt: "All members' books" (standaard), "Only the speaker's books" of "None of the members' books";
- de boeken van je persona (het tabblad **Lorebooks** ervan);
- het wereldboek van de chat, geschreven door de World DM ([[world-dm]]); het staat niet in de Lorebooks-lijst.

Het promptbord kan een boek voor één chat uitzetten ([[canvas]]). Meerdere boeken delen één ruimte in de prompt, en de grootste **Scan depth** onder hen geldt voor allemaal. Een geëxporteerde kaart neemt haar eigen boek mee, niet de gekoppelde.

## Hoe een item binnenkomt

1. **Scan.** Voor elk antwoord leest de app de nieuwste berichten (**Scan depth**, standaard 4; verborgen berichten worden overgeslagen) en het bericht dat je verstuurt. **Include names** voegt de namen van sprekers toe; de auteursnotitie doet mee via haar schakelaar "Include in World Info scan".
2. **Sleutels.** Een **When mentioned**-item vuurt wanneer een van zijn sleutels in die tekst staat, standaard als heel woord. Een Oekraïense of Russische sleutel matcht elke vorm van zijn woord (woorden van drie letters of minder alleen zoals geschreven), en een naam met een hoofdletter matcht ook in het andere alfabet: *Kael* vindt «Каел». Een sleutel van meerdere woorden heeft ze naast elkaar nodig, in volgorde.
3. **Voorwaarden.** Secundaire sleutels, de kans, de spreker, de scène en timers kunnen het nog tegenhouden ([[lorebook-entries]]).
4. **Always on**-items gaan in elk antwoord; **By meaning**-items vuren wanneer de chat qua betekenis dichtbij ligt, met een embeddings-model ([[memory]]).
5. **Recursie.** Met **Recursive scan** aan (standaard) wordt ook de tekst van gevuurde items gescand, zodat het ene item een ander kan binnenhalen.
6. **Ruimte.** Items delen een budget, ongeveer een kwart van de context van het model. Een hogere **Order** claimt eerst ruimte; een item dat niet past, blijft buiten, terwijl een korter item nog kan passen. **Ignore budget** gaat er altijd in.
7. **Plaatsing.** Elk item gaat naar zijn **Position**; binnen één plek komt een lagere Order eerst.

## Zien wat vuurde

**What fired** (het **Story**-menu van de chatheader) toont wat in het laatste antwoord ging, wat werd tegengehouden en waarom ([[memory]]). In een boek controleert **Test triggers** een geplakt bericht ("Use chat" leent de timers en de kaart van een chat); **Active in the open chat**, in het "More"-menu van de boekenlijst, controleert de open chat. Beide lezen alleen sleutels en gooien nooit voor de kans.

## Importeren, exporteren, vertalen

Importeren neemt de eigen bestanden van de app en World Info-bestanden van SillyTavern; items zonder tekst worden overgeslagen. Exporteren (de ⋮ boven de lijst, of in het boek) bewaart één boek, of alle boeken in een zip, in het formaat van de app met Global uit. **Translate this lorebook** (het "More"-menu van het boek) houdt de oude sleutels naast de nieuwe.

## Molfar en je boeken

**+**, **Create with Molfar** boven de boekenlijst bouwt samen met jou een boek. Molfar kan ook items toevoegen, wijzigen en verwijderen, een boek maken en het koppelen. Hij toont zo'n wijziging in zijn chat en schrijft pas wanneer je op **Apply** drukt; voor een gedeeld boek noemt de kaart hoeveel andere kaarten, groepen, persona's en chats het bereikt. Ook ongedaan maken vraagt het eerst. Het wereldboek van een chat bewerk je in het tabblad World. Een grote klus, zoals een hele wereld, kan hij rechtstreeks naar het bestand schrijven; zijn antwoord zegt wat er veranderde. Zie [[characters]], [[vertep:molfar]].
