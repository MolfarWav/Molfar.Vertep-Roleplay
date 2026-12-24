<!-- source: f3a1abe058cc -->
# Ziel van een personage

Een ziel is het temperament van een personage tegenover jou: hoe ze je behandelen wanneer het verhaal begint, hoe snel elk gevoel groeit, en wat hen meer kwetst of pleziert. Het is de invoer van de relatienummers van het Dashboard ([[dashboard]]). Je hebt deze pagina nodig als je wilt dat een personage op zijn eigen manier reageert, of als je je afvraagt waarom een voorstel verscheen.

## Wat een ziel bevat

Klasse (romantisch, bondgenoot, neutraal of vijandig), voornaamwoorden, startwaarden voor vertrouwen, comfort, aantrekking, respect en genegenheid (van -20 tot +20; 0 is een vreemde), bekendheid (hoe goed het personage je kent wanneer het verhaal begint, 0 tot 100, los van hoe ze zich voelen; leeg betekent onbekend), eigenschappen (dominantie, zelfvertrouwen, verlegenheid, geduld, nieuwsgierigheid), spectra die kantelen hoe snel een gevoel groeit, triggers en waarden (dingen die harder raken of meer plezieren), een zin over omgaan onder spanning, en andere namen waaronder het personage bekendstaat. Het Help-artikel *Ziel van een personage* legt elk veld uit.

De ziel bewaart niet wat er in een verhaal gebeurt. Hij verandert nooit tijdens het spel; het Dashboard bewaart de veranderende getallen per chat. Een personage zonder ziel speelt simpelweg neutraal, met elke vermenigvuldiger op 1 en startwaarden van 0.

## Waar hij wordt bewerkt

Open een kaart, dan het tabblad **Ziel**. Elk personage is een chip bovenaan: een kaart met één personage heeft één chip, een vertellerkaart heeft er een per terugkerend personage. Kies een chip en bewerk de velden, en druk dan op "Ziel opslaan". De eigen "Save changes" van de kaart onderaan schrijft niet-opgeslagen zielbewerkingen ook weg, en weggaan van de kaart met enkele ervan vraagt eerst om bevestiging. Opgeslagen eigenschappen en spectra liggen vast; "Bewerken" ontgrendelt ze, en het tabblad waarschuwt dat een wijziging de volgende beurten van elke chat met deze kaart raakt. "Ziel verwijderen" staat in het menu "Meer acties". "Toevoegen" of "Met de hand toevoegen" maakt zelf een ziel voor een naam.

Alleen hoofdpersonages krijgen een ziel. Voorbijgangers die het verhaal verzint, worden bewust zonder gelaten.

## Automatische beoordeling en voorstellen

Standaard stelt de app een ziel voor voor een kaart die er geen heeft: direct na importeren, en bij de eerste Dashboard-update van een chat. Een model leest de kaart, de lorebooks en recente berichten. Een voorstel wordt niet in de kaart opgeslagen. Een banner toont "Voorstel (automatisch)" met "Beoordelen", "Alles accepteren" en "Negeren"; of "Ziel opslaan" bij één personage. Tot je beslist, werkt het voorstel al in het spel als voorlopige ziel. "Negeren" stopt automatische beoordeling voor deze kaart. Als een beoordeling mislukt, toont de banner "Opnieuw proberen" en "Kies een ander model", en noemt het model dat mislukte en het model dat van kracht is. Een model dat je daar kiest vervangt het model dat van kracht is waar dat is ingesteld: het app-brede "Character writing"-model (**Game setup → Models**) als dat draait, anders het eigen model van deze kaart (tabblad Profiel, "Models"). Het sensormodel van het Dashboard blijft zoals het is. Wachtende voorstellen verschijnen ook in de Inbox.

## Kan ik opnieuw beoordelen vanaf het scherm?

Ja, met dezelfde knop. De ene beoordeelknop in het tabblad Ziel verandert zijn label met wat is geselecteerd:

- Zonder geselecteerd personage, of een zonder opgeslagen ziel: "Nu beoordelen". Het beoordeelt alleen de personages zonder ziel; als er geen over zijn, zegt het alleen dat er niets nieuws is. Een personage dat nog geen ziel heeft, kan ook worden beoordeeld met "Beoordeel dit personage".
- Met een personage dat al een opgeslagen ziel heeft geselecteerd: "Opnieuw beoordelen". Het vraagt een model om een verse ziel voor dat ene personage en toont die als een update om naast de opgeslagen ziel te beoordelen. Als je niet-opgeslagen bewerkingen hebt, vraagt het eerst "Opnieuw beoordelen?" omdat ze zouden worden vervangen. Als de nieuwe beoordeling gelijk is aan de opgeslagen ziel, krijg je te horen dat er niets te wijzigen is.

Niets wordt overschreven totdat je op "Ziel opslaan" drukt. De beoordeling draait op het eigen model van de kaart (tabblad Profiel, "Models"), anders het app-brede "Character writing"-model, anders het "Sensormodel" van het Dashboard, anders het standaardmodel van de app (de automatische beoordeling van een chat probeert ook het chatmodel voor het standaardmodel). Een regel op het tabblad noemt het model dat van kracht is en waar het vandaan komt. De schakelaar "Personages automatisch beoordelen" in de Dashboard-instellingen regelt alleen de automatische eerste beoordeling, niet deze knop.

Je kunt Molfar ook in zijn eigen chat vragen om een ziel te beoordelen of aan te passen; het schrijft hetzelfde soort voorstel ([[vertep:molfar]]).
