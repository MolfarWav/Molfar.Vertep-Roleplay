<!-- source: 49c4d6f065b8 -->
# Meanwhile : la vie hors écran

Meanwhile permet aux personnes qui ne sont pas dans la scène de faire des choses pendant que l'histoire continue : Bram vend un cheval au port, Ada cache le grand livre, un front se rapproche d'un pas de son objectif. C'est une version de test, désactivée par défaut.

## L'activer

Ouvrez la fiche **World** du chat et trouvez la carte **Meanwhile**. Activez "Let people off screen act". L'interrupteur vaut pour tous les chats. Il a besoin que le **Dashboard** soit activé, car Meanwhile lit les scènes depuis celui-ci, et il a besoin de quelqu'un pour agir : une fiche de personnage qui n'est pas dans la scène, ou une personne du carnet du World DM.

## Quand cela se déclenche

Une passe se lance après une réponse quand au moins deux nouvelles réponses sont arrivées et qu'une nouvelle scène a commencé ou que l'horloge de l'histoire a avancé de six heures. Une passe, c'est un appel au modèle. Elle utilise son propre modèle si vous en avez défini un (la ligne **Meanwhile model** de la carte), sinon celui du World DM, du capteur du Dashboard, de la Library, du chat, de l'application. La carte indique lequel. "Run a pass now" en lance une immédiatement.

Une passe demande jusqu'à trois petits événements. Elle lit la scène qui vient de se clore, les fils ouverts du Dashboard, les fronts et, pour chaque personne, l'endroit où le World DM l'a laissée, ce qu'elle veut, ses liens les plus proches et l'endroit où un événement antérieur l'a menée, pour qu'un événement la fasse avancer au lieu de rejouer le moment où elle est restée. L'application vérifie chacun d'eux : les personnes doivent être connues du chat, jamais votre personnage et jamais quelqu'un qui est dans la scène, et les effets doivent venir d'une liste courte. Un événement qui échoue à une vérification est écarté en entier, et le journal explique pourquoi. Un événement qui redit ce qu'un événement antérieur sur la même personne a déjà dit est lui aussi écarté (« repeats an earlier event »). Si un modèle ne répond rien, ou s'arrête au milieu de sa réponse, la passe réessaie une fois avec plus de marge ; une passe qui échoue attend dix minutes.

## Ce que montre la carte

- **What this card shows** : Nothing (seulement que quelque chose s'est passé), Hints (qui et où) ou Everything. La valeur par défaut est Hints, pour ne pas vous gâcher l'histoire.
- **Off screen so far** : les événements, selon ce que ce réglage autorise.
- **Log** : chaque passe : pourquoi elle s'est lancée (scène close, temps écoulé, à la main), combien d'événements le modèle a proposés et combien ont été gardés, pourquoi les autres ont été écartés, et l'erreur en cas d'échec.

## Ce que les événements font à l'histoire

Chaque événement gardé devient un souvenir pour les personnes à qui il est arrivé et pour celles qui l'ont vu, et pour personne d'autre : jamais votre personnage. Il atteint une réponse selon les règles habituelles du registre de l'histoire ([[litopys]]) : quand l'une de ces personnes parle, ou que l'une d'elles est dans la scène pour une réponse du narrateur ou d'un groupe. Quelqu'un qui sait peut alors l'évoquer, y faire allusion ou agir en conséquence ; les autres non. Un événement secret est aussi marqué "kept secret", afin qu'une réponse de groupe sache qui le garde. Les événements ne sont pas copiés dans les Facts de la Library : ils sont lus depuis le fichier Meanwhile à chaque réponse, donc ils ne coûtent rien à conserver et disparaissent avec le swipe. Le panneau "What fired" du prompt les liste comme n'importe quel fait.

Si vous désactivez Meanwhile, les événements cessent immédiatement d'atteindre les réponses.

## Ce que les événements changent

Un événement peut avoir des effets, et avec **Events change the world** activé (il l'est tant que Meanwhile l'est), ils comptent. L'horloge d'un front avance d'un cran. Deux personnes se rapprochent, se refroidissent ou se brouillent, et les relations entre personnages du Dashboard suivent ; un côté que vous réglez à la main reste le vôtre. Quelqu'un qui a déménagé se tient dans le nouveau lieu au passage suivant, jusqu'à ce que l'histoire le montre à nouveau. Le World DM lit ce qui s'est passé hors écran à son prochain tour : il met à jour les fiches des personnes qu'il a touchées et peut laisser la nouvelle atteindre la scène par un appel, un message ou une discussion. On ne lui confie jamais un événement secret.

Le World DM et le Dashboard comptent chaque événement une fois, dans la lecture qu'ils font de toute façon, donc il n'y a pas d'appel de modèle supplémentaire. Sous Everything, la carte liste les effets sous chaque événement et indique "counted at the next reading" pendant qu'un effet attend. Les événements antérieurs à l'activation de cette option ne sont pas comptés.

## Plans personnels hors écran

Avec **Own plans** activé dans les réglages du Dashboard ([[dashboard]]), un passage peut faire avancer le plan de quelqu'un qui est absent. L'application choisit une personne ayant un plan ouvert qui lui est propre et lance un dé de 1 à 100 : jusqu'à 50 la prochaine étape aboutit, jusqu'à 75 elle rencontre un obstacle, au-delà rien n'en sort cette fois-ci. Le modèle écrit l'étape comme l'un des événements et dit ce que la personne compte faire ensuite ; le plan dans le Dashboard prend cela comme nouvelle prochaine étape, et l'horloge d'un plan à long terme avance quand l'étape a abouti. Un plan concernant votre personnage ne bouge jamais de cette façon. Le journal montre de qui était le plan, le lancer et le résultat. L'interrupteur **People follow their own plans** le désactive.

## Dans le journal du Dashboard

Dans le Dashboard en grand, le **Journal** d'un personnage a une section **Off screen (Meanwhile)** avec les événements arrivés à ce personnage, du plus récent au plus ancien, dans la mesure où le réglage de la carte les laisse apparaître : seulement où et quand sous Hints, le texte sous Everything, et rien sous Nothing. Il ne lit que le fichier Meanwhile ; il n'écrit rien dans le Dashboard, donc il part avec un swipe et ne demande aucun réglage supplémentaire. Sur téléphone, le Journal n'est pas affiché.

## Rumeurs

Pendant que Meanwhile est activé, les gens se transmettent aussi ce qu'ils ont entendu. Une rumeur part d'un événement hors écran ou d'un fait que certaines personnes gardent (un secret dans l'historique de l'histoire), raconté par quelqu'un qui le connaît et qui n'est pas dans la scène. Elle peut être vraie, déformée (un détail changé) ou fausse. À chaque transmission, une personne qui porte une rumeur peut la raconter à quelqu'un à qui elle est liée (elles ont participé à un même événement, ou elles connaissent le même fait), et en chemin elle peut changer. Une rumeur que personne ne transmet pendant un moment s'estompe. Le réglage **Rumours spread** sous le réglage Meanwhile désactive ceci ; il est activé tant que Meanwhile est activé.

Cela ne coûte aucun appel supplémentaire : l'app lance les dés pour chaque étape (les nombres sont dans le log) et le même appel au modèle de la transmission écrit les mots. Si le modèle omet les mots qu'un lancer demandait, cette étape est laissée de côté et le log le signale.

La liste **Rumours** de la carte suit le même réglage que les événements : Hints montre de qui une rumeur parle et combien de personnes l'ont entendue ; Everything montre les mots, si elle est vraie, déformée ou fausse, qui l'a racontée à qui et ce que chacun a entendu. Une rumeur parvient à une réponse comme ouï-dire pour les personnes qui la portent (« heard as a rumour, not sure it is true ») ; la réponse d'un narrateur est aussi racontée quand elle est déformée ou fausse. Quelqu'un qui a entendu une rumeur vraie à propos d'un secret le soupçonne désormais (voir [[litopys]] « Suspicions and secrets »).

## Lettres avec des nouvelles

Avec **Letters from cards** activé (Characters > More), un personnage qui est absent et a pris part à un événement local ou public, ou porte une rumeur, peut vous écrire une courte lettre à ce sujet, de sa propre voix (une rumeur comme commérage). Les limites habituelles des lettres s'appliquent. Un événement secret n'est jamais raconté. Une fois la lettre écrite, votre personnage est considéré comme le sachant dans ce chat. Ouvrir la lettre la montre en entier ; son **Reply in the chat** ouvre le chat avec la lettre citée dans la zone de message.

## Nouvelles dans Social

L'app Social peut permettre à un personnage créé à partir d'une de vos cartes Roleplay de raconter à son forum quelque chose qui lui est arrivé hors écran, ou une rumeur qu'il a entendue : Social, l'onglet **Life** du profil, **Hears news from Roleplay**. Roleplay garde une courte liste de nouvelles locales et publiques pour lui (jamais un secret) ; Social la lit quand vous l'autorisez à lire Roleplay.

## Swipes et suppressions

Un événement, une nouvelle rumeur et chaque étape d'une rumeur appartiennent à la réponse après laquelle ils se sont produits. Si vous régénérez cette réponse, la nouvelle version est écrite sans l'événement ; si vous swipez ou supprimez cette réponse, les événements de cette passe partent aussi, de l'histoire également, et la passe suivante relit l'histoire depuis la dernière réponse encore présente.

Lié : [[world-dm]], [[dashboard]], [[litopys]]. Voir [[litopys]] "Who knows" pour la façon dont les secrets sont montrés.
