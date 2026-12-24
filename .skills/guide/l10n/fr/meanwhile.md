<!-- source: c09bca66bc64 -->
# Meanwhile : la vie hors écran

Meanwhile permet aux personnes qui ne sont pas dans la scène de faire des choses pendant que l'histoire continue : Bram vend un cheval au port, Ada cache le grand livre, un front se rapproche d'un pas de son objectif. C'est une version de test, désactivée par défaut.

## Où le trouver

Dans le chat : **Tools** dans l'en-tête, puis **Meanwhile** (l'étoile à côté l'épingle dans l'en-tête). Sur téléphone : **Menu**, puis la tuile **Meanwhile**. Un point rose signifie qu'une nouvelle entre dans la prochaine réponse ou attend votre oui.

Il est aussi dans le Dashboard : un bloc **Meanwhile** dans le Dashboard ouvert, et la dernière boîte de l'onglet **Quests**. Dans le Dashboard ouvert, le **Side panel** a une puce **Meanwhile** : appuyez dessus et le bloc est épinglé à côté du chat, appuyez encore et il disparaît (il n'est pas épinglé au départ). Sur téléphone, la barre du Dashboard au-dessus du chat montre un petit sablier pendant qu'une nouvelle est en route. La fiche du World DM et la page World du chat ont une tuile qui ouvre la même fenêtre.

## L'activer

Ouvrez la fenêtre et activez "Let people off screen act". L'interrupteur vaut pour tous les chats. Il a besoin que le **Dashboard** soit activé, car Meanwhile lit les scènes depuis celui-ci, et il a besoin de quelqu'un pour agir : une fiche de personnage qui n'est pas dans la scène, ou une personne du carnet du World DM.

## Quand cela se déclenche

Une passe se lance après une réponse quand au moins deux nouvelles réponses sont arrivées et qu'une nouvelle scène a commencé ou que l'horloge de l'histoire a avancé de six heures. Une nouvelle scène quelques minutes plus tard attend qu'environ une heure d'histoire se soit écoulée depuis la dernière passe : personne hors écran n'a eu le temps de faire quoi que ce soit. Quand l'horloge n'indique pas de temps, ou ne bouge presque pas pendant 24 réponses, la scène compte quand même. Une passe, c'est un appel au modèle. Elle utilise son propre modèle si vous en avez défini un (**Settings** dans la fenêtre, **Meanwhile model**), sinon celui du World DM, du capteur du Dashboard, de la Library, du chat, de l'application. La fenêtre indique lequel. "Run a pass now" en lance une immédiatement.

Une passe demande jusqu'à trois petits événements. Elle lit le jour et l'heure de l'histoire, les dernières lignes de la scène, le chapitre le plus récent, les fils ouverts du Dashboard, les fronts et, pour chaque personne, l'endroit où le World DM l'a laissée, ce qu'elle veut, ses liens les plus proches et l'endroit où un événement antérieur l'a menée, pour qu'un événement la fasse avancer au lieu de rejouer le moment où elle est restée. L'application vérifie chacun d'eux : les personnes doivent être connues du chat, jamais votre personnage et jamais quelqu'un qui est dans la scène, et les effets doivent venir d'une liste courte. Une personne dont le nom ressemble à une autre orthographe de votre personnage (votre prénom avec un nom de famille, une forme abrégée) n'agit pas non plus, et le journal la nomme. Un événement doit aussi être écrit dans l'alphabet de l'histoire, et ne peut pas dire ce que fait votre personnage ou quelqu'un de la scène. Un événement qui échoue à une vérification est écarté en entier, et le journal explique pourquoi. Un événement qui redit ce qu'un événement antérieur sur la même personne a déjà dit est lui aussi écarté (« repeats an earlier event »). Si un modèle ne répond rien, ou s'arrête au milieu de sa réponse, la passe réessaie une fois avec plus de marge ; une passe qui échoue attend dix minutes.

## Ce que montre la fenêtre

- **What this window shows** : Nothing (seulement que quelque chose s'est passé), Hints (qui et où) ou Everything. La valeur par défaut est Hints, pour ne pas vous gâcher l'histoire.
- **Now** : les nouvelles en route, puis **Off screen so far**, les événements selon ce que ce réglage autorise. Appuyez sur l'un d'eux pour voir comment il peut vous parvenir et ce que vous pouvez en faire. « 2 of 3 » signifie que l'événement en transporte un autre.
- **Rumours**, **Settings** et **Log**. Le journal contient chaque passe (pourquoi elle s'est lancée, combien d'événements le modèle a proposés, combien ont été gardés et pourquoi les autres ont été écartés) et chaque nouvelle : qui l'a apportée, pourquoi, les dés et si la réponse l'a racontée.

## Comment une nouvelle vous parvient

Avant chaque réponse, l'application cherche une nouvelle qui peut atteindre la scène maintenant, et en prend au plus une. Elle choisit le moyen elle-même :

- quelqu'un dans la scène y a pris part ou l'a vue, et la mentionne ;
- quelqu'un dans la scène a entendu la rumeur et la transmet ;
- une rumeur circule à cet endroit même, ou dans un groupe qui est chez lui ici, et vous l'entendez par hasard ;
- elle s'est passée à cet endroit même, et on en trouve une trace ;
- quelqu'un qui vous connaît est absent et vous prévient : un appel, un message, une lettre ;
- un événement public se commente tout près.

La réponse reçoit une courte note avec la nouvelle et le moyen, dans la partie du prompt "News from off screen". Après la réponse, le capteur du Dashboard dit si votre personnage l'a apprise (c'est une ligne de plus dans la lecture qu'il fait de toute façon, aucun appel en plus). Si la réponse ne l'a pas racontée, la nouvelle a droit à un nouvel essai, puis elle reste hors écran. Une nouvelle que personne n'a pu apporter pendant 40 réponses est abandonnée.

**News in the scene** (Settings) règle la fréquence : **Usual** laisse au moins 3 réponses entre deux nouvelles, puis chaque réponse a 60 chances sur 100 ; **Rare**, 8 réponses et 40 sur 100 ; **Never** laisse cela aux personnages, qui peuvent quand même se souvenir de ce qu'ils savent. Si vous nommez ou interrogez quelqu'un dont parle la nouvelle, elle vient sans les dés. Pendant un combat ou une scène intime, la nouvelle attend. Un événement secret ne vient jamais tout seul.

Ce que vous pouvez faire d'une nouvelle, dans la fenêtre ou dans le bloc du Dashboard :

- **Pull into the scene** : elle entre dans la prochaine réponse, avec ou sans les dés. C'est le seul moyen pour qu'un événement secret arrive.
- **Leave off screen** : elle n'est plus apportée. **Undo my choice** annule l'un ou l'autre.
- **Remove** : elle quitte l'histoire avec ses rumeurs ; l'avis a un Undo. Ce que le World DM et le Dashboard ont déjà compté reste.
- Avec **Ask me first** activé, la nouvelle attend que vous appuyiez sur **Yes, into the scene**.

Une réponse qui a raconté une nouvelle a un petit bouton **sablier** au bout de ses boutons. Appuyez dessus pour voir la nouvelle, ouvrir la fenêtre, ou **Write it without the news** : la réponse est régénérée et la nouvelle revient en attente.

Pour laisser la note de côté dans un seul chat, désactivez "News from off screen" sur le Prompt board ([[canvas]]).

## Ce que les événements font à l'histoire

Chaque événement gardé devient un souvenir pour les personnes à qui il est arrivé et pour celles qui l'ont vu : jamais votre personnage. Un événement que personne ne cache atteint aussi les autres tout seul. Quelqu'un qui entre dans la scène après qu'il s'est produit en a entendu parler : un événement public partout, un événement local quand la scène se trouve à l'endroit même de l'événement. Quelqu'un qui a été avec vous tout ce temps, non.

Il atteint une réponse selon les règles habituelles du registre de l'histoire ([[litopys]]) : quand l'une de ces personnes parle, ou que l'une d'elles est dans la scène. Dans une réponse de la carte d'un seul personnage, ce que les autres personnes de la scène savent (celles sans carte propre) arrive en note séparée qui dit que c'est le leur et non celui du personnage ; ce qu'elles gardent secret est laissé de côté. Quelqu'un qui sait peut alors l'évoquer, y faire allusion ou agir en conséquence ; les autres non. Un événement secret est aussi marqué "kept secret", afin qu'une réponse de groupe sache qui le garde. Les événements ne sont pas copiés dans les Facts de la Library : ils sont lus depuis le fichier Meanwhile à chaque réponse, donc ils ne coûtent rien à conserver et disparaissent avec le swipe. Le panneau "What fired" du prompt les liste comme n'importe quel fait.

Si vous désactivez Meanwhile, les événements cessent immédiatement d'atteindre les réponses.

## Ce que les événements changent

Un événement peut avoir des effets, et avec **Events change the world** activé (il l'est tant que Meanwhile l'est), ils comptent. L'horloge d'un front avance d'un cran. Deux personnes se rapprochent, se refroidissent ou se brouillent, et les relations entre personnages du Dashboard suivent ; un côté que vous réglez à la main reste le vôtre. Quelqu'un qui a déménagé se tient dans le nouveau lieu au passage suivant, jusqu'à ce que l'histoire le montre à nouveau. Une personne qu'un événement a touchée garde l'humeur qu'il lui a laissée : quand vous allez vers elle, ou que vous la nommez dans votre message, la réponse sait comment elle va et ce qui l'a causé (pour un événement secret, seulement qu'elle garde quelque chose pour elle). Le World DM lit ce qui s'est passé hors écran à son prochain tour : il met à jour les fiches des personnes qu'il a touchées et peut laisser la nouvelle atteindre la scène par un appel, un message ou une discussion. On ne lui confie jamais un événement secret.

Le World DM et le Dashboard comptent chaque événement une fois, dans la lecture qu'ils font de toute façon, donc il n'y a pas d'appel de modèle supplémentaire. Sous Everything, la fenêtre liste les effets sous chaque événement et indique "counted at the next reading" pendant qu'un effet attend. Les événements antérieurs à l'activation de cette option ne sont pas comptés.

## Plans personnels hors écran

Avec **Own plans** activé dans les réglages du Dashboard ([[dashboard]]), un passage peut faire avancer le plan de quelqu'un qui est absent. L'application choisit une personne ayant un plan ouvert qui lui est propre et lance un dé de 1 à 100 : jusqu'à 50 la prochaine étape aboutit, jusqu'à 75 elle rencontre un obstacle, au-delà rien n'en sort cette fois-ci. Le modèle écrit l'étape comme l'un des événements et dit ce que la personne compte faire ensuite ; le plan dans le Dashboard prend cela comme nouvelle prochaine étape, et l'horloge d'un plan à long terme avance quand l'étape a abouti. Un plan concernant votre personnage ne bouge jamais de cette façon. Le journal montre de qui était le plan, le lancer et le résultat. L'interrupteur **People follow their own plans** le désactive.

## Rencontres hors écran

Quand les événements ont laissé deux personnes absentes au même endroit, l'application choisit une telle paire par passage et lance un dé de 1 à 100 : jusqu'à 60 elles se rencontrent. Le modèle écrit la rencontre comme l'un des événements, et des nouvelles peuvent passer entre elles à partir de là. Le journal montre qui, où, le lancer et si elles se sont rencontrées. L'interrupteur **People meet off screen** le désactive.

## Accords

« Je viendrai demain à huit heures » est conservé. Avec **People keep agreements** activé (il l'est quand Meanwhile est activé), le détecteur du Dashboard note qui s'est mis d'accord avec qui, sur quoi, où et quand. Il faut un jour ou une heure que les deux côtés ont acceptés ; « un jour » et un souhait ne sont pas des accords. Quand l'horloge de l'histoire y arrive, la réponse est informée de ce qui se passe. L'application l'a lancé quand l'accord a été conclu : jusqu'à 70 la personne le tient à l'heure, jusqu'à 85 elle a un retard de 15 à 57 minutes, jusqu'à 94 la nouvelle vient qu'il est annulé, au-delà elle oublie. Si l'histoire saute loin après l'heure, la réponse est informée de la façon dont cela s'est passé. Il n'y a pas d'appel de modèle supplémentaire, et cela fonctionne avec le World DM désactivé. Dans le mode rapide du capteur (**Fast: inside the story reply**), les accords ne sont pas relevés.

La liste est dans le Dashboard, sous **Quests**, dans la boîte **Agreements**. **Call off** en retire un, avec un Undo ; **Show past** liste les précédents avec la façon dont chacun s'est passé et son lancer. Le lancer de celui qui attend encore n'est pas montré, pour qu'il ne puisse pas gâcher l'histoire. Un glissement de la réponse là où ils se sont mis d'accord reprend l'accord.

## Dans le journal du Dashboard

Dans le Dashboard en grand, le **Journal** d'un personnage a une section **Off screen (Meanwhile)** avec les événements arrivés à ce personnage, du plus récent au plus ancien, dans la mesure où le réglage de la fenêtre les laisse apparaître : seulement où et quand sous Hints, le texte sous Everything, et rien sous Nothing. Il ne lit que le fichier Meanwhile ; il n'écrit rien dans le Dashboard, donc il part avec un swipe et ne demande aucun réglage supplémentaire.

## Rumeurs

Pendant que Meanwhile est activé, les gens se transmettent aussi ce qu'ils ont entendu. Une rumeur part d'un événement hors écran ou d'un fait que certaines personnes gardent (un secret dans l'historique de l'histoire), raconté par un témoin ou quelqu'un d'autre qui était là, pas par la personne concernée, et seulement tant qu'elle n'est pas dans la scène. Elle peut être vraie, déformée (un détail changé) ou fausse. À chaque passe, une personne qui porte une rumeur peut la raconter à quelqu'un à qui elle est liée (elles ont participé à un même événement, se trouvent au même endroit, ont une relation dans le Dashboard, ou connaissent le même fait), et en chemin elle peut changer. Chaque auditeur garde la version qu'il a entendue. Les personnes qui étaient là elles-mêmes ne sont pas mises au courant. Une rumeur que personne ne transmet pendant un moment s'estompe. L'interrupteur **Rumours spread** dans Settings désactive ceci ; il est activé tant que Meanwhile est activé.

Une rumeur peut aussi circuler dans tout un groupe ou un lieu. À chaque passe, une personne qui la porte peut la raconter à tout le monde sur place : 55 chances sur 100 pour un événement public et 35 pour un événement local. Dès lors, les personnes de ce groupe ou de ce lieu la connaissent. Celles qui passent par là plus tard l'entendent aussi, et l'une d'elles peut la transmettre, y compris dans un autre groupe auquel elle appartient. Quand vous venez à cet endroit, vous pouvez l'entendre par hasard, même si personne que vous connaissez ne s'y trouve. Un secret ne circule jamais de cette façon, et la personne dont parle la rumeur ne l'entend pas.

Les groupes et les lieux viennent des fiches du World DM. Une personne appartient à un groupe ou à un lieu quand sa fiche le nomme, quand la fiche de ce groupe ou de ce lieu la nomme, ou quand un événement l'a laissée à cet endroit. L'étiquette « group: Name » d'une carte fonctionne aussi. L'interrupteur **Rumours go round groups and places** dans Settings désactive ceci ; la ligne en dessous indique combien ce chat en a.

Cela ne coûte aucun appel supplémentaire : l'app lance les dés pour chaque étape (les nombres sont dans le log) et le même appel au modèle de la transmission écrit les mots. Si le modèle omet les mots qu'un lancer demandait, cette étape est laissée de côté et le log le signale.

L'onglet **Rumours** suit le même réglage que les événements : Hints montre de qui une rumeur parle, combien de personnes l'ont entendue et quels groupes et quels lieux en parlent ; Everything montre les mots, si elle est vraie, déformée ou fausse, qui l'a racontée à qui et ce que chacun a entendu. Une rumeur parvient à une réponse comme ouï-dire pour les personnes qui la portent (« heard as a rumour, not sure it is true ») ; la réponse d'un narrateur est aussi racontée quand elle est déformée ou fausse. Quelqu'un qui a entendu une rumeur vraie à propos d'un secret le soupçonne désormais (voir [[litopys]] « Suspicions and secrets »).

## Lettres avec des nouvelles

Avec **Letters from cards** activé (Characters > More), un personnage qui est absent et a pris part à un événement local ou public, ou porte une rumeur, peut vous écrire une courte lettre à ce sujet, de sa propre voix (une rumeur comme commérage). Les limites habituelles des lettres s'appliquent. Un événement secret n'est jamais raconté. Une fois la lettre écrite, votre personnage est considéré comme le sachant dans ce chat. Ouvrir la lettre la montre en entier ; son **Reply in the chat** ouvre le chat avec la lettre citée dans la zone de message.

## Nouvelles dans Social

L'app Social peut permettre à un personnage créé à partir d'une de vos cartes Roleplay de raconter à son forum quelque chose qui lui est arrivé hors écran, ou une rumeur qu'il a entendue : Social, l'onglet **Life** du profil, **Hears news from Roleplay**. Roleplay garde une courte liste de nouvelles locales et publiques pour lui (jamais un secret) ; Social la lit quand vous l'autorisez à lire Roleplay.

## Swipes et suppressions

Un événement, une nouvelle rumeur et chaque étape d'une rumeur appartiennent à la réponse après laquelle ils se sont produits. Si vous régénérez cette réponse, la nouvelle version est écrite sans l'événement ; si vous swipez ou supprimez cette réponse, les événements de cette passe partent aussi, de l'histoire également, et la passe suivante relit l'histoire depuis la dernière réponse encore présente.

Lié : [[world-dm]], [[dashboard]], [[litopys]]. Voir [[litopys]] "Who knows" pour la façon dont les secrets sont montrés.
