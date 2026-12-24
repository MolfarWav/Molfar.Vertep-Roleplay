<!-- source: bc29defb4783 -->
# Lorebooks

Un lorebook contient de courtes notes sur un monde : lieux, gens, règles, objets. Chaque note est une **entrée**, et elle ne rejoint la requête au modèle que lorsque la conversation en a besoin. Lisez ceci pour bâtir un monde ou pour comprendre pourquoi un personnage savait quelque chose.

Utilisez-le pour des faits stables qui ne comptent que lorsqu'ils surviennent ; [[memory]] le compare avec la carte, le Soul, Litopys et le Data Bank.

## Où se trouvent les livres

La section **Lorebooks** liste tous les livres. Le **+** au-dessus de la liste crée un livre vide, un avec Molfar, ou importe un fichier ; l'entonnoir ne garde que les livres globaux, propres, partagés ou non liés. Un livre ouvert a les onglets **Entries**, **Rules** (ses réglages) et **Used by** (ses cartes). Les livres d'une carte se trouvent dans son onglet **Lorebook** de l'éditeur de carte ; dans une conversation, **Backstage** les ouvre par-dessus la conversation.

**Enregistrement.** Un livre se sauvegarde comme une carte. Tant que quelque chose n'est pas enregistré, une barre reste en bas avec **Save changes** : une seule barre pour tout le livre, ses entrées et ses règles. **Show changes** liste chaque entrée modifiée, nouvelle ou supprimée, avec ce qu'elle était et ce qu'elle est devenue, et **Put back** ne restaure qu'elle. **Discard** abandonne tout, et **Bring them back** annule cela. Ouvrir un autre livre ou quitter demande d'abord confirmation. Export enregistre le livre tel qu'il est stocké, donc il demande aussi confirmation en cas de modifications non enregistrées.

## Comment un livre atteint une conversation

Une conversation lit ensemble :

- chaque livre dont l'interrupteur **Global** est activé ;
- le livre propre de la carte et les livres qu'elle lie (onglet **Lorebook** : "Add a book…", "New book", "Replace…", "Unlink") ;
- dans un groupe, les livres propres du groupe (onglet **Lore**) et les livres des membres, selon ce que dit **Members' books** : "All members' books" (par défaut), "Only the speaker's books" ou "None of the members' books" ;
- les livres de votre persona (son onglet **Lorebooks**) ;
- le livre du monde de la conversation, écrit par le World DM ([[world-dm]]) ; il ne figure pas dans la liste Lorebooks.

Le tableau de prompt peut désactiver un livre pour une conversation ([[canvas]]). Plusieurs livres partagent un même espace dans le prompt, et le plus grand **Scan depth** parmi eux vaut pour tous. Une carte exportée emporte son propre livre, pas les livres liés.

## Comment une entrée entre

1. **Analyse.** Avant chaque réplique, l'app lit les messages les plus récents (**Scan depth**, 4 par défaut ; les messages masqués sont ignorés) et le message que vous envoyez. **Include names** ajoute les noms de ceux qui parlent ; la note de l'auteur s'y joint avec son interrupteur "Include in World Info scan".
2. **Clés.** Une entrée **When mentioned** se déclenche quand l'une de ses clés figure dans ce texte, comme mot entier par défaut. Une clé en ukrainien ou en russe correspond à toutes les formes de son mot (les mots de trois lettres ou moins, seulement tels qu'ils sont écrits), et un nom avec une majuscule correspond aussi dans l'autre alphabet : *Kael* trouve «Каел». Une clé de plusieurs mots exige qu'ils soient côte à côte, dans l'ordre.
3. **Conditions.** Les clés secondaires, la probabilité, celui qui parle, la scène et les minuteurs peuvent encore la retenir ([[lorebook-entries]]).
4. Les entrées **Always on** vont dans chaque réplique ; les entrées **By meaning** se déclenchent quand la conversation est proche par le sens, avec un modèle d'embeddings ([[memory]]).
5. **Récursion.** Avec **Recursive scan** activé (par défaut), le texte des entrées déclenchées est analysé aussi, de sorte qu'une entrée peut en amener une autre.
6. **Place.** Les entrées partagent un budget, environ un quart du contexte du modèle. Un **Order** plus élevé réclame la place en premier ; une entrée qui ne tient pas est laissée de côté, tandis qu'une plus courte peut encore tenir. **Ignore budget** entre toujours.
7. **Emplacement.** Chaque entrée va à sa **Position** ; au même endroit, l'Order le plus bas vient en premier.

## Voir ce qui s'est déclenché

**What fired** (le menu **Story** de l'en-tête de la conversation) montre ce qui est entré dans la dernière réplique, ce qui a été retenu et pourquoi ([[memory]]). Dans un livre, **Test triggers** vérifie un message collé ("Use chat" emprunte les minuteurs et la carte d'une conversation) ; **Active in the open chat**, dans le menu "More" de la liste des livres, vérifie la conversation ouverte. Les deux ne lisent que les clés et ne tirent jamais la probabilité.

## Importer, exporter, traduire

L'import accepte les fichiers propres de l'app et les fichiers World Info de SillyTavern ; les entrées sans texte sont ignorées. L'export (le ⋮ au-dessus de la liste, ou dans le livre) enregistre un livre, ou tous dans un zip, au format de l'app avec Global désactivé. **Translate this lorebook** (le menu "More" du livre) garde les anciennes clés à côté des nouvelles.

## Molfar et vos livres

**+**, **Create with Molfar** au-dessus de la liste des livres construit un livre avec vous. Molfar peut aussi ajouter, modifier et supprimer des entrées, créer un livre et le lier. Il montre un tel changement dans sa conversation et n'écrit que lorsque vous appuyez sur **Apply** ; pour un livre partagé, la carte du changement indique combien d'autres cartes, groupes, personas et conversations il atteint. L'annulation demande aussi confirmation. Le livre du monde d'une conversation se modifie dans l'onglet World. Un gros travail, comme un monde entier, il peut l'écrire directement dans le fichier ; sa réponse dit ce qui a changé. Voir [[characters]], [[vertep:molfar]].
