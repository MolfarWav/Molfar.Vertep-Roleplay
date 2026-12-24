<!-- source: d4d3ff4bfd39 -->
# Instellingen van lorebook-items

Elke instelling van een lorebook-item en van zijn boek, in de volgorde van de editor, met de standaardwaarde. Gebruik dit wanneer een item te vaak, te zelden of op de verkeerde plek vuurt; [[lorebooks]] legt het geheel uit.

Open een item op het tabblad **Entries** van een boek ("Add entry" maakt er een); wijzigingen wachten in een concept tot je onderaan op **Save changes** drukt (zie [[lorebooks]]); een oranje stip in de lijst markeert een gewijzigd item. In de lijst zegt het pictogram wat een item laat afgaan: een bliksem (altijd aan), een bericht (wanneer vermeld), een brein (op betekenis), een rode markering (een item met sleutels zonder sleutels, dat nooit afgaat; de chip **Needs attention** toont alleen deze). De regel onder de titel noemt de sleutels ervan. **Select several** wijzigt veel items tegelijk.

## De bovenkant van het item

- **Title** (niet verzonden) en een aan/uit-schakelaar.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: de tekst die verzonden wordt, met het aantal tokens. Kort, concreet, één onderwerp.
- **When it appears**: "Always on" (elk antwoord; houd er weinig en kort), "When mentioned" (de standaard: wanneer een sleutel in de chat staat) of "By meaning" (wanneer de recente chat qua betekenis dichtbij ligt; zie [[memory]]).
- **Keys**: typ een woord, dan Enter of een komma; één grondvorm van een Oekraïens of Russisch woord is genoeg. **regex keys** maakt van elke sleutel een reguliere expressie (een sleutel geschreven als `/pattern/` is dat sowieso). Een "When mentioned"-item zonder sleutels vuurt nooit.
- **Folder**: ordent alleen de lijst, verandert nooit wanneer het item vuurt ([[memory]]).

## Where it goes

- **Position** (standaard "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Zonder auteursnotitie gaan de twee notitieposities in op diepte 4. Wanneer de preset geen plek heeft voor de lore van het personage, komen die items aan het einde van het systeemblok.
- **Role** en **Depth**, alleen voor "In chat at depth": system (standaard), user of assistant; standaard diepte 4, geteld in berichten vanaf het einde (0 = na het nieuwste).
- **Order** (100): hoger gaat later op zijn plek en wint het budget.
- **Ignore budget** (uit): altijd ingevoegd; het neemt nog steeds ruimte in.

## Only when…

- **Secondary keys** met een **Logic**: "and any of" (één moet er zijn, de standaard), "and all of", "but none of", "but not all of" (faalt alleen wanneer ze er allemaal zijn). De hoofdsleutels moeten eerst raken. Een item dat "By meaning" binnenkwam, heeft nog steeds zijn secundaire sleutels nodig.
- **Add condition**: tot vier extra blokken, vijf in totaal, elk met een eigen regel. Elk moet gelden. Voorbeeld: sleutels *kasteel*, "but none of" *ruïnes*.
- **Chance** (100): de kans dat het vuurt wanneer het zou vuren; één keer per antwoord gegooid.
- **Only these speakers**: vuurt alleen wanneer een gekozen personage het antwoord uitspreekt; **Exclude them instead** betekent "nooit voor hen".
- **Only speakers with these tags**: hetzelfde op kaarttags.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (achtergrondverzoeken). Niets aangevinkt betekent alles. Een nieuwe versie van een antwoord telt als zowel swipe als regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** en **Weather**, zoals het Dashboard ze het laatst las ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** en **Or they learn it when this happens**, of **Start from a hidden trait** ([[memory]]).

## How long it stays

Geteld in berichten van de chat.

- **Stays on once it has fired** (uit): nadat zijn sleutels één keer hebben geraakt in deze chat, blijft het item de rest van de chat vuren. Het heeft sleutels nodig. Dat bericht wegknippen of wegswipen beëindigt het. Het slaat de kans en de cooldown over, niet de vertraging.
- **Sticky** (0): blijft dit aantal berichten aan nadat het vuurt, zonder nieuwe kansworp.
- **Cooldown** (0): nadat het heeft gevuurd, wacht het item dit aantal berichten voordat het weer kan vuren; met Sticky begint het wachten wanneer de sticky-tijd voorbij is. Je bericht en het antwoord zijn twee berichten, dus Cooldown 3 slaat het volgende antwoord over. Een swipe of regenerate van hetzelfde antwoord telt niet als opnieuw vuren. Voorbeeld: Sticky 3, Cooldown 5 houdt het weer van een scène drie berichten vast en rust daarna vijf.
- **Delay** (0): vuurt niet voordat de chat dit aantal berichten heeft.

## Groups and chains

- **Group name**: van één groep vuurt maar één item per ronde. Komma's zetten een item in meerdere groepen.
- **Weight** (100): de winnaar wordt willekeurig getrokken, gewogen met deze waarde.
- **Group scoring** ("Book default", "On", "Off"): de leden van wie de sleutels het meest raken, blijven in de trekking.
- **Prioritize in group**: wint van de trekking; bij meerdere zulke items de laagste Order. Een lid dat nog sticky is of aan blijft, verslaat ze allemaal.
- **Not triggered by other entries**: recursie kan het niet laten vuren.
- **Does not trigger others**: zijn tekst wordt niet gescand op meer sleutels.
- **Waits for recursion level** (0 = uit): vuurt pas vanaf die recursieronde.

## How its keys match

De eerste drie: "Book default", "On" of "Off".

- **Case sensitive**: de sleutel moet precies zo voorkomen als geschreven: geen woordvormen, geen ander alfabet en geen controle op hele woorden. Regex-sleutels negeren dit: ze letten nooit op hoofdletters.
- **Whole words**: een sleutel matcht een heel woord, niet een deel van een langer woord.
- **Word forms**: Oekraïense en Russische sleutels matchen elke vorm; een naam met een hoofdletter van vier letters of meer matcht ook in het andere alfabet.
- **Scan depth** (0 = die van het boek): hoeveel recente berichten dit item leest.
- **Also scan**: beschrijving, persoonlijkheid, scenario (van de sprekende kaart) en persona.
- **Automation id**: bewaard voor SillyTavern-boeken; Roleplay voert het niet uit.

## Het tabblad Rules van het boek

### What it reads

- **Scan depth** (4): hoeveel van de nieuwste berichten worden doorzocht.
- **Include names** (aan): de scan leest "Naam: tekst", zodat een naam een sleutel kan zijn.
- **Whole words** (aan), **Word forms** (aan), **Case sensitive** (uit): standaardwaarden voor zijn items.
- "If too few entries fire": **Min activations** (0 = uit) leest dieper in de chat tot er zoveel items vuren; **Min activations max depth** (0 = de hele chat) beperkt hoe ver.

### How much fits

- **Context %** (25): de ruimte begint bij een kwart van de context van het model, min de antwoordlengte ervan. Een hoger getal maakt haar groter; een lager getal maakt haar niet kleiner.
- **Budget cap** (0 = geen): een harde grens, in tekens (ongeveer vier per token).
- **Overflow alert**: bewaard, maar toont nog geen waarschuwing; What fired toont wat het budget wegsneed.

### Order and chains

- **Insertion strategy**: "Character first" (standaard: de boeken van de kaarten van de chat claimen eerst ruimte en komen eerst), "Global first" of "Evenly" (alleen Order telt).
- **Group scoring** (uit): de standaard voor zijn items.
- **Recursive scan** (aan): de tekst van gevuurde items wordt doorzocht op meer sleutels.
- **Max recursion** (2): scanrondes in totaal, de eerste meegerekend, dus 2 laat items één keer andere items activeren; 0 betekent 3.

### Wrapper text

- **Format template** (leeg: items gaan erin zoals ze zijn): omhult elk item van het boek; `{{original}}` markeert de tekst van het item. "Use default" zet `[Relevant lore: {{original}}]`.

De limieten van "By meaning" (hoeveel, hoe dichtbij) hebben hier geen bediening; zie [[memory]].
