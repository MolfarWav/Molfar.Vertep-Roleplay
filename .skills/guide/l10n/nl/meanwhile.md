<!-- source: 1cb7ab60f41d -->
# Meanwhile: leven buiten het scherm

Meanwhile laat de mensen die niet in de scène zijn dingen doen terwijl het verhaal doorgaat: Bram verkoopt een paard in de haven, Ada verstopt het grootboek, een front komt een stap dichter bij zijn doel. Het is een testversie, standaard uit.

## Waar het zit

In de chat: **Story** in de kop, dan **Meanwhile** (het sterretje ernaast zet het vast in de kop). Op een telefoon: **Menu**, dan de tegel **Meanwhile**. Een roze stip betekent dat nieuws het volgende antwoord in gaat of op je ja wacht.

Het zit ook in het Dashboard: een **Meanwhile**-blok in het open Dashboard, en het laatste vak van het tabblad **Quests**. In het open Dashboard heeft **Side panel** een **Meanwhile**-chip: druk erop en het blok wordt naast de chat vastgezet, druk nog eens en het is weg (aanvankelijk staat het niet vast). Op een telefoon toont de balk van het Dashboard boven de chat een klein zandloper terwijl nieuws onderweg is. Het blad van de World DM en de World-pagina van de chat hebben een tegel die hetzelfde venster opent.

## Het aanzetten

Open het venster en zet "Let people off screen act" aan. De schakelaar geldt voor alle chats. Hij heeft het **Dashboard** nodig om aan te staan, omdat Meanwhile de scènes daaruit leest, en hij heeft iemand nodig om te handelen: een personagekaart die niet in de scène is, of een persoon in het boek van de World DM.

## Wanneer het draait

Een pass draait na een antwoord wanneer er minstens twee nieuwe antwoorden zijn gekomen en er ofwel een nieuwe scène begon ofwel de verhaal-tijd zes uur verschoof. Een nieuwe scène die maar enkele minuten later begint, wacht tot er ongeveer een uur verhaal is verstreken sinds de laatste pass: niemand buiten beeld heeft dan iets kunnen doen. Wanneer de klok geen tijd aangeeft, of nauwelijks beweegt gedurende 24 antwoorden, telt de scène toch. Eén pass is één modelaanroep. Hij gebruikt zijn eigen model als je er een instelt (**Settings** in het venster, **Meanwhile model**), anders dat van de World DM, de Dashboard-sensor, de Library, de chat, de app. Het venster zegt welke. "Run a pass now" draait er meteen een.

Een pass vraagt om maximaal drie kleine gebeurtenissen. Hij leest de dag en het uur van het verhaal, de laatste regels van de scène, het nieuwste hoofdstuk, de open draden van het Dashboard, de fronts en voor elke persoon waar de World DM die het laatst achterliet, wat die wil, zijn nauwste banden en waar een eerdere gebeurtenis die persoon bracht, zodat een gebeurtenis die persoon verder brengt in plaats van het moment waarin die achterbleef te herhalen. De app controleert elk ervan: de mensen moeten mensen zijn die de chat kent, nooit jouw personage en nooit iemand die in de scène is, en de effecten moeten uit een korte lijst komen. Iemand wiens naam eruitziet als een andere spelling van jouw personage (je voornaam met een achternaam, een verkorte vorm ervan) handelt ook niet, en het log noemt die. Een gebeurtenis moet ook geschreven zijn in het alfabet van het verhaal en mag niet zeggen wat jouw personage of iemand in de scène doet. Een gebeurtenis die een controle niet doorstaat, wordt in zijn geheel geschrapt, en het log zegt waarom. Een gebeurtenis die opnieuw zegt wat een eerdere gebeurtenis over dezelfde persoon al zei, wordt ook geschrapt ("repeats an earlier event"). Als een model niets antwoordt, of midden in zijn antwoord stopt, probeert de pass het nog eens met meer ruimte; een pass die mislukt, wacht tien minuten.

## Wat het venster toont

- **What this window shows**: Nothing (alleen dat er iets gebeurde), Hints (wie en waar) of Everything. De standaard is Hints, zodat het verhaal voor jou niet bedorven wordt.
- **Now**: het nieuws onderweg, dan **Off screen so far**, de gebeurtenissen voor zover die instelling het toelaat. Druk op een gebeurtenis om te zien hoe die je kan bereiken en wat je ermee kunt doen. "2 of 3" betekent dat de gebeurtenis een eerdere met zich meedraagt.
- **Rumours**, **Settings** en **Log**. Het log bevat elke pass (waarom hij draaide, hoeveel gebeurtenissen het model aanbood, hoeveel er behouden bleven en waarom de rest werd geschrapt) en elk nieuwtje: wie het bracht, waarom, de worpen en of het antwoord het vertelde.

## Hoe nieuws je bereikt

Vóór elk antwoord zoekt de app een nieuwtje dat de scène nu kan bereiken, en neemt er hoogstens één. Het kiest de weg zelf:

- iemand in de scène nam eraan deel of zag het, en brengt het ter sprake;
- iemand in de scène hoorde het gerucht en geeft het door;
- een gerucht gaat rond op deze plek, of bij een groep die hier thuis is, en jij vangt het op;
- het gebeurde op deze plek, en een spoor ervan wordt gevonden;
- iemand die je kent is weg en laat je iets weten: een oproep, een bericht, een brief;
- over een publieke gebeurtenis wordt vlakbij gepraat.

Het antwoord krijgt een korte notitie met het nieuws en de manier, in het promptdeel "News from off screen". Na het antwoord zegt de sensor van het Dashboard of jouw personage het leerde (het is één regel extra in de lezing die hij toch al doet, geen extra call). Vertelde het antwoord het niet, dan krijgt het nieuwtje nog één kans, daarna blijft het buiten beeld. Nieuws dat niemand 40 antwoorden lang kon brengen, wordt losgelaten.

**News in the scene** (Settings) stelt in hoe vaak: **Usual** laat minstens 3 antwoorden tussen twee nieuwtjes, en daarna heeft elk antwoord 60 op 100 kans; **Rare** is 8 antwoorden en 40 op 100; **Never** laat het aan de personages, die zich nog steeds kunnen herinneren wat ze weten. Noem of vraag je naar iemand over wie het nieuws gaat, dan komt het zonder dobbelstenen. Tijdens een gevecht of een intieme scène wacht het nieuws. Een geheime gebeurtenis komt nooit vanzelf.

Wat je met een nieuwtje kunt doen, in het venster of in het blok van het Dashboard:

- **Pull into the scene**: het gaat het volgende antwoord in, met of zonder worp. Dit is de enige manier waarop een geheime gebeurtenis komt.
- **Leave off screen**: het wordt niet opnieuw gebracht. **Undo my choice** maakt beide ongedaan.
- **Remove**: het verlaat het verhaal met zijn geruchten; de melding heeft Undo. Wat de World DM en het Dashboard al geteld hebben, blijft.
- Met **Ask me first** aan wacht het nieuws tot je op **Yes, into the scene** drukt.

Een antwoord dat nieuws vertelde heeft een klein **zandloper**-knopje aan het einde van zijn knoppen. Druk erop om het nieuws te zien, het venster te openen, of **Write it without the news**: het antwoord wordt opnieuw gegenereerd en het nieuws gaat terug naar wachten.

Om de notitie alleen in één chat weg te laten, zet "News from off screen" uit op het Prompt-bord ([[canvas]]).

## Wat de gebeurtenissen met het verhaal doen

Elke behouden gebeurtenis wordt een herinnering van de mensen die het overkwam en van wie het zag: nooit van jouw personage. Een gebeurtenis die niemand verbergt bereikt anderen ook vanzelf. Iemand die na de gebeurtenis de scène binnenkomt heeft ervan gehoord: een publieke gebeurtenis overal, een lokale wanneer de scène op de plek van de gebeurtenis zelf is. Iemand die de hele tijd bij je is geweest heeft dat niet.

Hij bereikt een antwoord volgens de gebruikelijke regels van het verhaalrecord ([[litopys]]): wanneer een van die mensen spreekt, of een van hen in de scène is. In een antwoord van de kaart van één personage komt wat de andere mensen van de scène weten (zij zonder eigen kaart) als een aparte notitie die zegt dat het van hen is en niet van het personage; wat ze geheimhouden wordt weggelaten. Iemand die het weet, kan het dan ter sprake brengen, erop zinspelen of ernaar handelen; de anderen niet. Een geheime gebeurtenis is ook gemarkeerd als "kept secret", zodat een groepsantwoord te horen krijgt wie het geheim houdt. De gebeurtenissen worden niet naar de Facts van de Library gekopieerd: ze worden voor elk antwoord uit het Meanwhile-bestand gelezen, dus ze kosten niets om te bewaren en verdwijnen met de swipe. Het paneel "What fired" van de prompt vermeldt ze als elk ander feit.

Als je Meanwhile uitzet, bereiken de gebeurtenissen de antwoorden meteen niet meer.

## Wat de gebeurtenissen veranderen

Een gebeurtenis kan gevolgen hebben, en met **Events change the world** aan (die staat aan zolang Meanwhile aan staat) tellen ze mee. De klok van een front schuift één stap op. Twee mensen groeien naar elkaar toe, bekoelen of krijgen ruzie, en de relaties tussen personages in het Dashboard volgen; een kant die je met de hand hebt gezet blijft van jou. Iemand die verhuisd is staat bij de volgende doorgang op de nieuwe plek, totdat het verhaal hen weer laat zien. Iemand die door een gebeurtenis geraakt is, behoudt de stemming waarin die gebeurtenis hem of haar heeft achtergelaten: ga je naar hen toe, of noem je hun naam in je bericht, dan weet het antwoord hoe ze zich voelen en waardoor dat komt (bij een geheime gebeurtenis alleen dat ze iets voor zichzelf houden). De World DM leest wat off screen gebeurd is bij zijn volgende beurt: hij werkt de records bij van de mensen die hij geraakt heeft en kan het nieuws de scène laten bereiken via een oproep, een bericht of een gesprek. Een geheime gebeurtenis wordt hem nooit verteld.

De World DM en het Dashboard tellen elke gebeurtenis één keer, in de lezing die ze toch al doen, dus er is geen extra model call. Onder Everything vermeldt het venster de gevolgen onder elke gebeurtenis en zegt "counted at the next reading" zolang er een wacht. Gebeurtenissen van voordat je dit aanzette, worden niet geteld.

## Eigen plannen off screen

Met **Own plans** aan in de instellingen van het Dashboard ([[dashboard]]), kan een doorgang een plan verplaatsen van iemand die weg is. De app kiest één persoon met een open eigen plan en rolt van 1 tot 100: tot 50 lukt de volgende stap, tot 75 loopt die op moeilijkheden uit, daarboven komt er deze keer niets van terecht. Het model schrijft de stap als een van de gebeurtenissen en zegt wat de persoon nu van plan is; het plan in het Dashboard neemt dat als zijn nieuwe volgende stap, en de klok van een langetermijnplan schuift op wanneer de stap gelukt is. Een plan over jouw personage beweegt nooit op deze manier. Het log toont wiens plan het was, de worp en het resultaat. De schakelaar **People follow their own plans** zet dit uit.

## Ontmoetingen off screen

Wanneer gebeurtenissen twee afwezige personen op dezelfde plek hebben achtergelaten, kiest de app zo'n paar tijdens een doorgang en rolt van 1 tot 100: tot 60 ontmoeten ze elkaar. Het model schrijft de ontmoeting als een van de gebeurtenissen, en nieuws kan vanaf dan tussen hen overgaan. Het log toont wie, waar, de worp en of ze elkaar ontmoet hebben. De schakelaar **People meet off screen** zet dit uit.

## Afspraken

"Ik kom morgen om acht uur" wordt bewaard. Met **People keep agreements** aan (het staat aan zolang Meanwhile aan staat), schrijft de sensor van het Dashboard op wie met wie afsprak, waarover, waar en wanneer. Het heeft een dag of een uur nodig dat beide kanten aanvaardden; "ooit eens" en een wens zijn geen afspraken. Wanneer de klok van het verhaal daar aankomt, wordt aan het antwoord verteld wat er gebeurt. De app rolde het toen de afspraak gemaakt werd: tot 70 houdt de persoon zich er op tijd aan, tot 85 is die 15 tot 57 minuten te laat, tot 94 komt bericht dat het niet doorgaat, daarboven vergeet die het. Als het verhaal ver voorbij het tijdstip springt, wordt aan het antwoord verteld hoe het ging. Er is geen extra modelaanroep, en het werkt met de World DM uit. In de snelle modus van de sensor (**Fast: inside the story reply**) worden afspraken niet opgemerkt.

De lijst staat in het Dashboard, onder **Quests**, in het vak **Agreements**. **Call off** verwijdert er een, met een Undo; **Show past** zet de eerdere op een rij met hoe elke ging en zijn worp. De worp van een die nog wacht, wordt niet getoond, zodat die het verhaal niet kan verklappen. Een veeg van het antwoord waar ze afspraken, neemt de afspraak terug.

## In het journaal van het Dashboard

In het brede Dashboard heeft het **Journal** van een personage een sectie **Off screen (Meanwhile)** met de gebeurtenissen die dat personage overkwamen, nieuwste eerst, voor zover de instelling van het venster ze laat zien: alleen waar en wanneer onder Hints, de tekst onder Everything, en niets onder Nothing. Het leest alleen het Meanwhile-bestand; het schrijft niets in het Dashboard, dus het verdwijnt met een swipe en heeft geen extra instelling nodig.

## Geruchten

Terwijl Meanwhile aan staat, geven mensen ook door wat ze hebben gehoord. Een gerucht begint bij een gebeurtenis buiten beeld of bij een feit dat sommige mensen bewaren (een geheim in het verhaalverslag), verteld door een getuige of iemand anders die erbij was, niet door degene over wie het gaat, en alleen zolang die niet in de scène is. Het kan waar zijn, verhaspeld (één detail veranderd) of onwaar. Bij elke doorgang kan iemand die een gerucht draagt het vertellen aan iemand met wie die verbonden is (ze waren samen in een gebeurtenis, staan op dezelfde plek, hebben een relatie in het Dashboard, of kennen hetzelfde feit), en onderweg kan het veranderen. Elke luisteraar houdt de versie die die hoorde. Mensen die er zelf bij waren, wordt het niet verteld. Een gerucht dat een tijd door niemand wordt doorgegeven, vervaagt. De schakelaar **Rumours spread** in Settings zet dit uit; hij staat aan terwijl Meanwhile aan staat.

Een gerucht kan ook een hele groep of een plek rondgaan. Eens per pass kan iemand die het draagt het daar aan iedereen vertellen: de kans is 55 op 100 voor iets publieks en 35 voor iets lokaals. Vanaf dan kennen de mensen van die groep of plek het. Wie later langskomt hoort het ook, en een van hen kan het verder dragen, ook naar een andere groep waar die bij hoort. Wanneer jij op die plek komt, kun je het opvangen, zelfs als er niemand is die je kent. Een geheim gaat nooit deze weg, en de persoon over wie het gerucht gaat hoort het niet.

Groepen en plekken komen uit de records van de World DM. Iemand hoort bij een groep wanneer zijn record die noemt, wanneer die hem noemt, of wanneer een gebeurtenis hem op die plek heeft achtergelaten. Een tag "group: Name" van een kaart werkt ook. De schakelaar **Rumours go round groups and places** in Settings zet dit uit; de regel eronder zegt hoeveel deze chat er heeft.

Het kost geen extra call: de app gooit de dobbelstenen voor elke stap (de getallen staan in het log) en dezelfde model-call van de doorgifte schrijft de woorden. Als het model de woorden weglaat die een worp vroeg, wordt die stap overgeslagen en zegt het log dat.

Het tabblad **Rumours** volgt dezelfde instelling als de gebeurtenissen: Hints toont over wie een gerucht gaat, hoeveel het hoorden en welke groepen en plekken erover praten; Everything toont de woorden, of het waar, verhaspeld of onwaar is, wie het aan wie vertelde en wat ieder hoorde. Een gerucht bereikt een antwoord als horen zeggen voor de mensen die het dragen ("heard as a rumour, not sure it is true"); een antwoord van een verteller wordt ook verteld wanneer het verhaspeld of onwaar is. Iemand die een waar gerucht over een geheim heeft gehoord, vermoedt het nu (zie [[litopys]] "Suspicions and secrets").

## Brieven met nieuws

Met **Letters from cards** aan (Characters > More) kan een personage dat weg is en deelnam aan een lokale of publieke gebeurtenis, of een gerucht draagt, je een korte brief erover schrijven, in zijn eigen stem (een gerucht als roddel). De gebruikelijke beperkingen van brieven gelden. Over een geheime gebeurtenis wordt nooit geschreven. Zodra de brief is geschreven, geldt dat je personage het weet in die chat. De brief openen laat hem in zijn geheel zien; **Reply in the chat** opent de chat met de brief geciteerd in het berichtvak.

## Nieuws in Social

De Social-app kan een personage dat is gemaakt van een van je Roleplay-kaarten laten vertellen op zijn forum over iets dat het buiten beeld is overkomen, of over een gerucht dat het hoorde: Social, het **Life**-tabblad van het profiel, **Hears news from Roleplay**. Roleplay houdt een korte lijst bij van lokaal en publiek nieuws voor het personage (nooit een geheim); Social leest die wanneer je het toestaat Roleplay te lezen.

## Swipes en verwijderingen

Een gebeurtenis, een nieuw gerucht en elke stap van een gerucht horen bij het antwoord waarna ze gebeurden. Als je dat antwoord opnieuw genereert, wordt de nieuwe versie zonder de gebeurtenis geschreven; als je dat antwoord swipet of verwijdert, verdwijnen de gebeurtenissen van die pass ook, uit het verhaal zelf, en de volgende pass leest het verhaal opnieuw vanaf het laatste antwoord dat er nog is.

Gerelateerd: [[world-dm]], [[dashboard]], [[litopys]]. Zie [[litopys]] "Who knows" voor hoe geheimen worden getoond.
