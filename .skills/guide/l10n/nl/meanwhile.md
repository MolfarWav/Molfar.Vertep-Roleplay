<!-- source: 40ede62ee9ca -->
# Meanwhile: leven buiten het scherm

Meanwhile laat de mensen die niet in de scène zijn dingen doen terwijl het verhaal doorgaat: Bram verkoopt een paard in de haven, Ada verstopt het grootboek, een front komt een stap dichter bij zijn doel. Het is een testversie, standaard uit.

## Het aanzetten

Open het **World**-blad van de chat en zoek de kaart **Meanwhile**. Zet "Let people off screen act" aan. De schakelaar geldt voor alle chats. Hij heeft het **Dashboard** nodig om aan te staan, omdat Meanwhile de scènes daaruit leest, en hij heeft iemand nodig om te handelen: een personagekaart die niet in de scène is, of een persoon in het boek van de World DM.

## Wanneer het draait

Een pass draait na een antwoord wanneer er minstens twee nieuwe antwoorden zijn gekomen en er ofwel een nieuwe scène begon ofwel de verhaalstijd zes uur verschoof. Eén pass is één modelaanroep. Hij gebruikt zijn eigen model als je er een instelt (de rij **Meanwhile model** op de kaart), anders dat van de World DM, de Dashboard-sensor, de Library, de chat, de app. De kaart zegt welke. "Run a pass now" draait er meteen een.

Een pass vraagt om maximaal drie kleine gebeurtenissen. Hij leest de scène die net is afgesloten, de open draden van het Dashboard, de fronts en voor elke persoon waar de World DM die het laatst achterliet, wat die wil, zijn nauwste banden en waar een eerdere gebeurtenis die persoon bracht, zodat een gebeurtenis die persoon verder brengt in plaats van het moment waarin die achterbleef te herhalen. De app controleert elk ervan: de mensen moeten mensen zijn die de chat kent, nooit jouw personage en nooit iemand die in de scène is, en de effecten moeten uit een korte lijst komen. Een gebeurtenis die een controle niet doorstaat, wordt in zijn geheel geschrapt, en het log zegt waarom. Een gebeurtenis die opnieuw zegt wat een eerdere gebeurtenis over dezelfde persoon al zei, wordt ook geschrapt ("repeats an earlier event"). Als een model niets antwoordt, of midden in zijn antwoord stopt, probeert de pass het nog eens met meer ruimte; een pass die mislukt, wacht tien minuten.

## Wat de kaart toont

- **What this card shows**: Nothing (alleen dat er iets gebeurde), Hints (wie en waar) of Everything. De standaard is Hints, zodat het verhaal voor jou niet bedorven wordt.
- **Off screen so far**: de gebeurtenissen, voor zover die instelling het toelaat.
- **Log**: elke pass: waarom hij draaide (scène gesloten, tijd verstreken, met de hand), hoeveel gebeurtenissen het model aanbood en hoeveel er behouden bleven, waarom de rest werd geschrapt, en de fout toen hij mislukte.

## Wat de gebeurtenissen met het verhaal doen

Elke behouden gebeurtenis wordt een herinnering van de mensen die het overkwam en van wie het zag, en van niemand anders: nooit van jouw personage. Hij bereikt een antwoord volgens de gebruikelijke regels van het verhaalrecord ([[litopys]]): wanneer een van die mensen spreekt, of een van hen in de scène is voor een antwoord van een verteller of een groep. Iemand die het weet, kan het dan ter sprake brengen, erop zinspelen of ernaar handelen; de anderen niet. Een geheime gebeurtenis is ook gemarkeerd als "kept secret", zodat een groepsantwoord te horen krijgt wie het geheim houdt. De gebeurtenissen worden niet naar de Facts van de Library gekopieerd: ze worden voor elk antwoord uit het Meanwhile-bestand gelezen, dus ze kosten niets om te bewaren en verdwijnen met de swipe. Het paneel "What fired" van de prompt vermeldt ze als elk ander feit.

Als je Meanwhile uitzet, bereiken de gebeurtenissen de antwoorden meteen niet meer.

## Wat de gebeurtenissen veranderen

Een gebeurtenis kan gevolgen hebben, en met **Events change the world** aan (die staat aan zolang Meanwhile aan staat) tellen ze mee. De klok van een front schuift één stap op. Twee mensen groeien naar elkaar toe, bekoelen of krijgen ruzie, en de relaties tussen personages in het Dashboard volgen; een kant die je met de hand hebt gezet blijft van jou. Iemand die verhuisd is staat bij de volgende doorgang op de nieuwe plek, totdat het verhaal hen weer laat zien. Iemand die door een gebeurtenis geraakt is, behoudt de stemming waarin die gebeurtenis hem of haar heeft achtergelaten: ga je naar hen toe, of noem je hun naam in je bericht, dan weet het antwoord hoe ze zich voelen en waardoor dat komt (bij een geheime gebeurtenis alleen dat ze iets voor zichzelf houden). De World DM leest wat off screen gebeurd is bij zijn volgende beurt: hij werkt de records bij van de mensen die hij geraakt heeft en kan het nieuws de scène laten bereiken via een oproep, een bericht of een gesprek. Een geheime gebeurtenis wordt hem nooit verteld.

De World DM en het Dashboard tellen elke gebeurtenis één keer, in de lezing die ze toch al doen, dus er is geen extra model call. Onder Everything vermeldt de kaart de gevolgen onder elke gebeurtenis en zegt "counted at the next reading" zolang er een wacht. Gebeurtenissen van voordat je dit aanzette, worden niet geteld.

## Eigen plannen off screen

Met **Own plans** aan in de instellingen van het Dashboard ([[dashboard]]), kan een doorgang een plan verplaatsen van iemand die weg is. De app kiest één persoon met een open eigen plan en rolt van 1 tot 100: tot 50 lukt de volgende stap, tot 75 loopt die op moeilijkheden uit, daarboven komt er deze keer niets van terecht. Het model schrijft de stap als een van de gebeurtenissen en zegt wat de persoon nu van plan is; het plan in het Dashboard neemt dat als zijn nieuwe volgende stap, en de klok van een langetermijnplan schuift op wanneer de stap gelukt is. Een plan over jouw personage beweegt nooit op deze manier. Het log toont wiens plan het was, de worp en het resultaat. De schakelaar **People follow their own plans** zet dit uit.

## Ontmoetingen off screen

Wanneer gebeurtenissen twee afwezige personen op dezelfde plek hebben achtergelaten, kiest de app zo'n paar tijdens een doorgang en rolt van 1 tot 100: tot 60 ontmoeten ze elkaar. Het model schrijft de ontmoeting als een van de gebeurtenissen, en nieuws kan vanaf dan tussen hen overgaan. Het log toont wie, waar, de worp en of ze elkaar ontmoet hebben. De schakelaar **People meet off screen** zet dit uit.

## Afspraken

"Ik kom morgen om acht uur" wordt bewaard. Met **People keep agreements** aan (het staat aan zolang Meanwhile aan staat), schrijft de sensor van het Dashboard op wie met wie afsprak, waarover, waar en wanneer. Het heeft een dag of een uur nodig dat beide kanten aanvaardden; "ooit eens" en een wens zijn geen afspraken. Wanneer de klok van het verhaal daar aankomt, wordt aan het antwoord verteld wat er gebeurt. De app rolde het toen de afspraak gemaakt werd: tot 70 houdt de persoon zich er op tijd aan, tot 85 is die 15 tot 57 minuten te laat, tot 94 komt bericht dat het niet doorgaat, daarboven vergeet die het. Als het verhaal ver voorbij het tijdstip springt, wordt aan het antwoord verteld hoe het ging. Er is geen extra modelaanroep, en het werkt met de World DM uit. In de snelle modus van de sensor (**Fast: inside the story reply**) worden afspraken niet opgemerkt.

De lijst staat in het Dashboard, onder **Quests**, in het vak **Agreements**. **Call off** verwijdert er een, met een Undo; **Show past** zet de eerdere op een rij met hoe elke ging en zijn worp. De worp van een die nog wacht, wordt niet getoond, zodat die het verhaal niet kan verklappen. Een veeg van het antwoord waar ze afspraken, neemt de afspraak terug.

## In het journaal van het Dashboard

In het brede Dashboard heeft het **Journal** van een personage een sectie **Off screen (Meanwhile)** met de gebeurtenissen die dat personage overkwamen, nieuwste eerst, voor zover de instelling van de kaart ze laat zien: alleen waar en wanneer onder Hints, de tekst onder Everything, en niets onder Nothing. Het leest alleen het Meanwhile-bestand; het schrijft niets in het Dashboard, dus het verdwijnt met een swipe en heeft geen extra instelling nodig. Op een telefoon wordt het Journal niet getoond.

## Geruchten

Terwijl Meanwhile aan staat, geven mensen ook door wat ze hebben gehoord. Een gerucht begint bij een gebeurtenis buiten beeld of bij een feit dat sommige mensen kennen (een geheim in het verhaalverslag), verteld door iemand die het weet en niet in de scène is. Het kan waar zijn, verhaspeld (één detail veranderd) of onwaar. Bij elke doorgifte kan iemand die een gerucht draagt het vertellen aan iemand met wie die verbonden is (ze waren samen in een gebeurtenis, of ze kennen hetzelfde feit), en onderweg kan het veranderen. Een gerucht dat een tijd door niemand wordt doorgegeven, vervaagt. De schakelaar **Rumours spread** onder de Meanwhile-schakelaar zet dit uit; hij staat aan terwijl Meanwhile aan staat.

Het kost geen extra call: de app gooit de dobbelstenen voor elke stap (de getallen staan in het log) en dezelfde model-call van de doorgifte schrijft de woorden. Als het model de woorden weglaat die een worp vroeg, wordt die stap overgeslagen en zegt het log dat.

De **Rumours**-lijst van de kaart volgt dezelfde instelling als de gebeurtenissen: Hints toont over wie een gerucht gaat en hoeveel het hoorden; Everything toont de woorden, of het waar, verhaspeld of onwaar is, wie het aan wie vertelde en wat ieder hoorde. Een gerucht bereikt een antwoord als horen zeggen voor de mensen die het dragen ("gehoord als een gerucht, niet zeker of het waar is"); een antwoord van een verteller wordt ook verteld wanneer het verhaspeld of onwaar is. Iemand die een waar gerucht over een geheim heeft gehoord, vermoedt het nu (zie [[litopys]] "Suspicions and secrets").

## Brieven met nieuws

Met **Letters from cards** aan (Characters > More) kan een personage dat weg is en deelnam aan een lokale of publieke gebeurtenis, of een gerucht draagt, je een korte brief erover schrijven, in zijn eigen stem (een gerucht als roddel). De gebruikelijke beperkingen van brieven gelden. Over een geheime gebeurtenis wordt nooit geschreven. Zodra de brief is geschreven, geldt dat je personage het weet in die chat. De brief openen laat hem in zijn geheel zien; **Reply in the chat** opent de chat met de brief geciteerd in het berichtvak.

## Nieuws in Social

De Social-app kan een personage dat is gemaakt van een van je Roleplay-kaarten laten vertellen op zijn forum over iets dat het buiten beeld is overkomen, of over een gerucht dat het hoorde: Social, het **Life**-tabblad van het profiel, **Hears news from Roleplay**. Roleplay houdt een korte lijst bij van lokaal en publiek nieuws voor het personage (nooit een geheim); Social leest die wanneer je het toestaat Roleplay te lezen.

## Swipes en verwijderingen

Een gebeurtenis, een nieuw gerucht en elke stap van een gerucht horen bij het antwoord waarna ze gebeurden. Als je dat antwoord opnieuw genereert, wordt de nieuwe versie zonder de gebeurtenis geschreven; als je dat antwoord swipet of verwijdert, verdwijnen de gebeurtenissen van die pass ook, uit het verhaal zelf, en de volgende pass leest het verhaal opnieuw vanaf het laatste antwoord dat er nog is.

Gerelateerd: [[world-dm]], [[dashboard]], [[litopys]]. Zie [[litopys]] "Who knows" voor hoe geheimen worden getoond.
