<!-- source: f0f86b1ccd44 -->
# Waar de instellingen van Roleplay zijn

Roleplay heeft geen enkele instellingenpagina voor alles. Instellingen staan dicht bij wat ze wijzigen, en twee ervan zitten in de hoofdinstellingen van Molfar Vertep. Deze pagina is een wegwijzer.

## Twee instellingen, niet te verwarren

- **De hoofdinstellingen** van Molfar Vertep (het tandwiel van de hele pagina): modellen en verbindingen, back-ups van het hele profiel, updates. Kies en test daar modellen; zie [[vertep:settings]] en [[vertep:models]]. Modellen met een ster verschijnen daar als snelle wissels in een chat.
- **Roleplay-instellingen**: de knop "Roleplay settings" in de Home-kop (op een telefoon, in het menu). De hoofdinstellingen tonen deze app ook: onder "App-instellingen" bovenaan tik je op de app (daar heet hij "Vertep") en opent hij op deze pagina. Hij heeft elf secties: Appearance, Chat Behavior, Streaming, Themes, Prose Colors, Custom CSS, Card tasks, Helper models, Import, Data en Guide. Een zoekvak bovenaan filtert ze.

Wat de secties kort doen: Appearance is taal, lettertypen, chatbreedte en avatars; Chat Behavior heeft schakelaars zoals verzenden op Enter, verwijderingen bevestigen en "Spell check in the message box" en "Autocorrect in the message box" (beide standaard uit: spellingcontrole onderstreept verkeerd gespelde woorden en biedt correcties aan, wat bij verzonnen namen veel rood betekent; autocorrectie laat het toetsenbord woorden aanpassen, wat op een telefoon kan botsen met sterretjes, aanhalingstekens en macro's; ze gelden voor het berichtvak en de uitgebreide editor); Streaming kiest om antwoorden te tonen terwijl ze worden geschreven of wanneer ze klaar zijn; Card tasks kiest het model dat kaarthelpers gebruiken ("Structure it", "Fill empty") wanneer een kaart geen eigen heeft; Helper models is een alleen-lezen lijst van elke achtergrondhelper (de Dashboard-sensor, de Soul-beoordeling, "Structure it" en "Fill empty", de World DM na antwoorden, de World-bouw, Meanwhile, Direction, de Library, Letters from cards en de agents) met het model dat nu draait en waar het vandaan komt: de eigen instelling, de Dashboard-sensor, de World DM, de Library, het chatmodel of het standaardmodel van de app. Een helper wiens eigen veld leeg is, leent de volgende, zodat één veld kan bepalen waarop meerdere helpers draaien: het sensormodel van het Dashboard draait ook de Soul-beoordeling, "Structure it", "Fill empty" en de agents als die van henzelf leeg zijn, en de World DM en Meanwhile als de World daar geen model voor heeft. Elke rij zegt waar je het model wijzigt. Dezelfde regel, "Model in force: X (from)", staat onder het sensormodel van het Dashboard en het Card tasks-model; Import haalt presets, personages, lorebooks, chats en een back-upzip binnen (een SillyTavern-preset komt binnen met zijn keuzelijsten als Choices, de uitleg van de auteur als notities en zijn "do not touch"-blokken vergrendeld, en zijn variabelen werken zoals daar, inclusief een waarde die andere macro's bevat; een preset die uit Roleplay is geëxporteerd komt terug met al zijn Choices). "Back-upzip" neemt ook een gezipte SillyTavern-gegevensmap aan, of de zip van SillyTaverns "Download Backup": personages, lorebooks, presets, persona's, groepen en chats komen binnen (een groep houdt haar leden aan de hand van de bestandsnamen van hun kaarten, welke uit staan, hoe de groep antwoordt en haar eigen chats; een lid wiens kaart niet in de zip zit, staat in de importnotities), en de spritemap van een personage (`characters/<Name>/joy.png` en dergelijke) wordt de expressiebeelden van dat personage. Een grote bibliotheek wordt in meerdere delen na elkaar verzonden, en afbeeldingen die geen kaarten zijn (achtergronden, miniaturen) worden weggelaten, net als chatback-ups, vectorindexen, geïnstalleerde extensies (hun opgeslagen regex-scripts blijven), gebruikersbestanden en sleutels. Een enkele chat van meer dan ongeveer 3 MB wordt vermeld als niet geïmporteerd: importeer die ene apart met "Chats"; Data exporteert en herstelt Roleplay's eigen data als zip (het hele profiel wordt opgeslagen door de Backup van de hoofdinstellingen) en heeft "Delete files of deleted chats": chats die vóór versie 4.214.0 zijn verwijderd, lieten hun gegevens van Dashboard, wereld en agents achter; deze knop zegt hoeveel het er zijn en verwijdert ze voorgoed nadat je bevestigt; Guide toont of verbergt de korte rondleidingen en "What's new".

## Instellingen die elders in Roleplay wonen

- **Dashboard**: zijn knop "Settings", met tabbladen Sensor, Event vocabulary, "What the model sees" en "Tune with Molfar". Zie [[dashboard]].
- **Litopys**: het tandwiel "Litopys settings" in de Library. Zie [[litopys]].
- **World DM**: het World-blad in de chatkop en de sectie World; "World settings" bevat het DM-model. Zie [[world-dm]].
- **Agents**: de Agents- en "Agent sets"-borden van het Canvas en het tabblad Agents van de chat. Zie [[agents]].
- **Prompt en sampling**: de sectie **Presets** (secties die je kunt wisselen, variabelen, samplers, en een blik op de uiteindelijke aanvraag) en het Prompt-bord van het Canvas voor één chat. Het Preset-paneel van een chat toont onder de naam van de preset een regel "Works with": de functies van deze chat waarvoor de preset regels heeft (Dashboard, Litopys, World DM, dice...), en welke daarvan in deze chat uit staan.
- **De eigen instellingen van een kaart**: zijn editortabbladen, inclusief kleuren, regex en geavanceerde opties. Zie [[characters]].
- **Lorebooks**: elk boek heeft eigen regels (scan depth, size cap, Global-schakelaar). Zie [[memory]].
- **De Inbox** heeft schakelaars per soort voor wat geldt als wachtend op jou: het blok Notices in de Litopys-instellingen (feiten, portretblokken, gewoontes, quests, mislukkingen); die voor zielen staat op het tabblad Soul. Elke soort heeft zijn eigen kleur in de meldingen van de chat (zie [[litopys]]).

## Tools

De sectie **Tools** is een rij tabbladen, gegroepeerd als Panels (pluginpanelen zoals Tool Calling), Text & voice en System.

- **Regex**: zoek-en-vervangscripts die alleen werken op de plaatsen die je inschakelt. Een script zonder flags in het vak Flags vervangt alleen de eerste overeenkomst (voeg `g` toe voor elke overeenkomst; een SillyTavern-import behoudt wat het patroon zei). Een script dat te lang duurt, of waarvan het resultaat in één bericht voorbij ongeveer drie miljoen tekens zou groeien (een patroon dat overal op een lege string past, met een wrapper als vervanging), wordt overgeslagen en de tekst wordt getoond zoals hij was.
- **Translation**: provider, twee talen en een automatische vertaalmodus; vertaalt ook de open chat.
- **Image Generation**: het chatmodel beschrijft de scène en een beeldmodel tekent hem. Standaard uit. Met interactieve modus aan controleer je elke prompt eerst.
- **TTS**: leest antwoorden voor. Standaard uit.
- **Data Bank**: tekstdocumenten die worden gebruikt voor opvraging ([[memory]]).
- **Backgrounds**: de afbeeldingen achter je chats.
- **MCP**: toolservers gedeeld door de engine. Elke start uit in deze app; schakel in wat je nodig hebt.
- **Plugins**: toont welke plugins achter de app draaien en wat elk mag. Installeren, inschakelen en uitschakelen gebeurt met de knop Plugins in Molfar Vertep, niet hier.
- **Tool Calling** (in Panels): laat het model tools gebruiken tijdens het schrijven. Dice Roller en Picture zijn ingebouwd en blijven uit totdat je ze inschakelt.

Ook: **Shortcuts** bevat snelle antwoorden, die zelf kunnen draaien bij gebeurtenissen; Themes wijzigen het palet meteen, Prose Colors herkleuren spraak en vertelling, en Custom CSS wordt als laatste toegepast. Een chat kan ook zijn eigen CSS hebben: in de chat, **More** > **Chat CSS**. Die verschijnt terwijl je typt, geldt alleen voor die chat en wint van de globale Custom CSS en de CSS van het personage.

Terug naar de [[index]].
