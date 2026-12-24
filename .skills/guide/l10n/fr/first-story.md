<!-- source: 97efc1a7d132 -->
# Votre première histoire

Voici le chemin le plus court d'un Roleplay vide à une histoire qui tourne, et une liste de ce qui se passe tout seul pour que rien ne vous surprenne. Il vous faut d'abord une connexion à un modèle : voir [[vertep:models]].

## Étapes

1. **Choisissez un personnage.** Jusqu'à votre première discussion, Home affiche un personnage prêt à l'emploi, Dzvinka, avec un bouton **Start chat**. Si aucun modèle n'est encore connecté, appuyez d'abord sur **Connect a model** en haut ; la demande disparaît d'elle-même une fois qu'un modèle est là. Pour incarner quelqu'un d'autre, utilisez l'une des trois façons ci-dessous : **Import card** (un fichier PNG ou JSON), **Find one in the Marketplace** ou **Create your own**. Une carte que vous importez ou créez prend la place de Dzvinka sur Home. Après la première discussion, Home affiche cette discussion et votre bibliothèque, et la rangée **Add to Home** contient les autres blocs ; ceux qui ont quelque chose à montrer apparaissent tout seuls. Voir [[characters]].
2. **Enregistrez-la.** L'éditeur de carte garde les modifications dans un brouillon jusqu'à ce que vous appuyiez sur le gros bouton « Save changes » en bas.
3. **Choisissez un persona** (celui que vous incarnez) dans la section Personas, ou gardez celui par défaut. « Use this persona » en fait votre persona par défaut.
4. **Commencez une discussion.** Appuyez sur « New chat » sur la carte. Tant que votre persona est encore « You », l'étape demande d'abord « What is your name in the story? » (vous pouvez laisser vide). Appuyez sur **Start** : la discussion s'ouvre avec le premier message de la carte. Les presets et les agents se trouvent sous **Style of replies**.
5. **Vérifiez le modèle.** La pastille dans l'en-tête de la discussion a un onglet Model ; y choisir un modèle ne change que cette discussion.
6. **Écrivez.** Sous chaque réponse, vous pouvez feuilleter d'autres versions (balayages) ; la flèche droite sur la dernière version en demande une nouvelle. Pour refaire une réponse avec une direction, utilisez « Regenerate with a hint » dans le menu « + ». Pour orienter la réponse vers le message que vous écrivez, mettez l'instruction entre doubles crochets dedans, par exemple `J'entre. [[Aria cache un secret.]]` : le modèle la lit comme une indication de scène, et non comme quelque chose que vous avez dit (le menu « + » propose « Stage direction » pour taper les crochets à votre place). Le bouton « More » d'un message propose modifier, bifurquer, aperçu de requête et plus.

## Ce qui s'exécute tout seul

Une fois que la discussion a des réponses, des assistants en arrière-plan travaillent, chacun avec ses propres appels au modèle :

- Le Dashboard lit la scène après chaque réponse ([[dashboard]]).
- Litopys écrit un chapitre quand une scène se termine ([[litopys]]).
- Le World DM, à son niveau actif le plus bas (Chroniqueur), consigne les personnes et les lieux dans un livre pour cette discussion ([[world-dm]]).
- Une carte sans âme en reçoit une proposée automatiquement ([[soul]]).

Les échecs de ces tâches sont listés dans la Inbox.

## Si le modèle est petit, lent ou payé à l'appel

Les économies les plus rentables, dans l'ordre :

1. Dans les « Settings » du Dashboard, mettez le mode sur « Manual » (il ne se met alors à jour que lorsque vous appuyez sur « Refresh »), ou choisissez un petit modèle comme « Sensor model ».
2. Dans les « Litopys settings » de la Library, réduisez « Memory size » ou désactivez « Chapters and facts ».
3. Dans la feuille Monde, choisissez le niveau « Off » (il fait encore un petit appel quand la scène nomme un nouveau lieu) ou choisissez un « DM model (all chats) » bon marché.
4. Dans les réglages du Dashboard, désactivez « Rate characters automatically ».
5. Sur le Canvas, le tableau Prompt montre chaque partie de la prochaine requête avec ses jetons, et permet de désactiver des parties pour une discussion.

Une histoire qui s'est allongée demande ses propres mesures : voir [[long-chats]].

Les modèles gratuits à petite fenêtre de contexte s'en sortent mieux avec un Dashboard manuel et une « Compact memory ».

## Ensuite

[[memory]] explique les sortes de mémoire ; [[settings]] dit où tout se règle.
