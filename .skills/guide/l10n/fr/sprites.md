<!-- source: 11dc6a183199 -->
# Sprites et fenêtres de sprites

Les sprites sont de petites images d'un personnage, une par émotion, qui apparaissent par-dessus le chat et changent au fil de l'histoire. Cette page s'adresse à ceux qui veulent voir plusieurs personnages à la fois, dans un groupe ou avec une carte de narrateur, ou qui veulent obtenir un rendu de visual novel.

## Ce qu'est une fenêtre de sprite

Une fenêtre de sprite flotte au-dessus du chat et montre **un personnage**. Elle choisit l'image d'après les dernières répliques de ce personnage (voir « Comment l'émotion est choisie » ; aucun modèle n'est appelé), et l'image reste jusqu'à ce que le personnage reparle. Une carte de narrateur qui écrit ses personnages sous forme de répliques (« Aria : ... ») donne à chacun ses propres répliques ; une carte qui écrit en prose (« Aria rit de joie ») donne à chacun les phrases qui le nomment, et quand celles-ci n'expriment aucune émotion, c'est tout le message qui décide. Faites glisser une fenêtre où vous voulez, faites glisser son coin inférieur pour la redimensionner (double-clic sur le coin pour revenir à la taille par défaut) et appuyez sur **×** pour la replier en une petite pastille ronde ; appuyez sur la pastille pour la rouvrir.

Les sprites s'ajoutent à une carte dans l'éditeur, onglet **Look & voice**, **Sprites**. Roleplay settings > Chat behaviour a un interrupteur, « Character sprites », qui désactive toutes les fenêtres, et deux choix pour savoir quelle image va où.

## Quelle image va où

Un personnage peut avoir jusqu'à trois jeux d'images : **Portrait** (tête et épaules), **Waist up** et **Full body**. Chaque endroit de la conversation montre son propre jeu :

- **Beside the text** (l'avatar à gauche d'une réplique, et les petites images rondes au-dessus de la zone de message sur un téléphone) : Portrait, sauf si vous choisissez un autre jeu.
- **In the windows** : Waist up, sauf si vous choisissez un autre jeu.

Choisissez pour chaque conversation dans Roleplay settings > Chat behaviour : « Sprite beside the text » et « Sprite in the windows ». Choisissez pour une conversation dans l'engrenage d'une fenêtre de sprite, sous « Which picture goes where, in this chat » ; « As in Settings » y ramène. Un personnage qui n'a pas le jeu choisi montre le plus proche qu'il possède. Si l'engrenage dit que les sprites n'indiquent pas encore leur vue, ouvrez les Sprites de la carte et définissez la vue de ses images.

## Comment l'émotion est choisie

L'application lit la partie du personnage dans la réplique pour y trouver sentiments et gestes, en anglais, en ukrainien et en russe (« she smirked », « he yawned », « her cheeks flushed »). La fin d'une réplique pèse plus que son début, ce qui est raconté pèse plus que ce qui est dit à voix haute, et « not angry » ne compte pas comme de la colère.

Quand le Dashboard est activé, l'humeur qu'il a lue pour ce personnage compte aussi. Il décide quand le texte lui-même ne montre aucun sentiment ; un sentiment fort dans le texte passe en premier. Cela n'ajoute aucun appel de modèle.

Un petit jeu suffit. Avec douze visages (calme, sourire, timide, triste, en colère, surpris, rire, endormi, sourire en coin, amour, peur, dégoût), chaque sentiment que l'application connaît montre le visage le plus proche. Une réplique sans sentiment montre l'expression par défaut de la carte, puis le visage calme ou neutre, puis un visage joyeux, puis la première image. Les noms de fichiers peuvent être en ukrainien ou en russe aussi.

## Ajouter un dossier entier

Dans les Sprites de la carte, **Add a folder** (ou déposez un dossier sur le panneau) prend chaque image à l'intérieur. Les noms de fichiers indiquent l'émotion, et les noms de dossiers sont lus aussi : `portrait`, `avatars`, `bust`, `waist-up` ou `full` indiquent la vue, et un autre dossier est une tenue. Une fenêtre montre comment chaque fichier a été compris avant que quoi que ce soit soit enregistré.

## Une fenêtre ou plusieurs

Un nouveau chat a une fenêtre qui suit **celui qui parle**, comme toujours. Appuyez sur l'engrenage d'une fenêtre pour ouvrir **Sprite windows** :

- **Add window** (jusqu'à 8). Une nouvelle fenêtre affiche « Next in the scene ».
- **Shows**, par fenêtre : « Whoever speaks », « Next in the scene » ou un personnage précis (un membre du groupe ou une voix d'une carte de narrateur).
- **Transparent background**, par fenêtre : ni cadre ni fond, seulement l'image. Les clics la traversent jusqu'au texte du chat, donc une telle fenêtre se déplace avec la petite poignée en haut à gauche.
- **Visible part** : un curseur de 35 % à 100 % (100 % par défaut). Moins de 100 % n'affiche que le haut de chaque image, les jambes sont donc coupées (en buste jusqu'à la taille, ou un buste à 40 %) ; la hauteur de la fenêtre correspond alors à la partie visible, et l'image est dessinée plus grande en conséquence. Avec la bande sous le texte, cela donne le rendu visual novel et laisse au chat presque toute sa hauteur.
- **Windows are** : « In front of the text » (par défaut), « Behind the text » (le texte du chat est dessiné par-dessus les images, qui restent dessous ; chaque message reçoit un fond de la couleur de la page pour rester lisible, et le curseur **Text backing** règle son intensité de 0 % à 100 %, 55 % par défaut ; les boutons d'une fenêtre deviennent pâles et la fenêtre se déplace par sa poignée) ou « In a strip under the text » (le chat garde sous son texte une bande pour les fenêtres, si bien qu'aucun texte ne passe sous une image ; les fenêtres restent alors en bas et ne se déplacent que latéralement, et la bande a la hauteur de la plus haute fenêtre). Un téléphone propose au premier plan et derrière ; la bande est pour les tablettes et les ordinateurs.
- **Arrange** : « Row at the bottom » (le rendu visual novel) ou « Grid ». Elles ne font que placer les fenêtres ; vous les faites glisser ensuite.
- **Hide empty windows**.
- **Back to one window**.

La disposition est enregistrée **par chat, dans ce navigateur**. Elle ne suit pas sur un autre appareil.

## Qui est « dans la scène »

Les fenêtres « Next in the scene » montrent les personnes de la scène autres que celui qui parle, et un personnage **garde sa fenêtre** tant qu'il reste : personne ne saute dans une autre fenêtre quand quelqu'un d'autre parle. Quand un personnage quitte la scène, sa fenêtre devient vide (« Nobody here ») ou disparaît si « Hide empty windows » est activé, et le prochain arrivant prend une fenêtre libre.

La scène est la liste « Present » du Dashboard quand le Dashboard a lu l'histoire (voir [[dashboard]]). Sans lui, la scène est formée de ceux qui ont parlé dans les six derniers messages.

## Tenues

Un personnage qui a plus d'une tenue reçoit un petit sélecteur de tenue sur la fenêtre. Le choix est conservé pour le chat et est distinct pour chaque membre d'un groupe.

## Sur un téléphone

Un téléphone affiche **une seule fenêtre**, et tout reste au-dessus de la zone de saisie, quelle que soit la hauteur qu'elle prend :

- **L'image laisse passer les touchers.** Un balayage dessus fait défiler le chat. La fenêtre se déplace avec la poignée en haut à gauche, et l'engrenage (paramètres), le **×** (replier) et le coin (redimensionner) sont toujours visibles. La fenêtre reste entièrement à l'écran et au-dessus de la zone de saisie ; si elle ne tient pas, elle descend.
- **La rangée au-dessus de la zone de saisie** contient **Auto** et toutes les personnes de la scène sous forme de petites images rondes. Le personnage dans la fenêtre a un anneau. Touchez-en un autre pour l'y montrer : une épingle sur son image signifie que la fenêtre reste sur lui. Touchez celui qui est épinglé, ou **Auto**, et la fenêtre suit de nouveau celui qui parle.
- **Pendant que vous tapez**, la fenêtre et la rangée s'écartent, et reviennent quand la zone de saisie est vide ou que vous la quittez.
- Une fenêtre repliée est une petite pastille ronde : touchez-la et la fenêtre s'ouvre là où est la pastille, ramenée sur l'écran.
- **Une grande image par-dessus laquelle on peut encore lire.** Dans le menu de l'engrenage, réglez **Windows are** sur « Behind the text » : le texte du chat est dessiné par-dessus l'image avec un fond sous chaque message (le curseur **Text backing**), si bien que vous pouvez faire glisser le coin de la fenêtre pour la rendre aussi haute que le chat et continuer à lire. La bande sous le texte n'est pas proposée sur un téléphone.

Les fenêtres transparentes, la disposition et les fenêtres supplémentaires sont réservées aux tablettes et aux ordinateurs.

## Ce que cela ne fait pas

Cela ne dessine rien et ne lit pas l'histoire avec un modèle : un personnage sans sprites n'a pas de fenêtre, et un personnage qui n'a jamais parlé montre son image par défaut. Un membre de groupe sans sprites est ignoré.
