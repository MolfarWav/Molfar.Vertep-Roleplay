<!-- source: f3a1abe058cc -->
# Âme d'un personnage

Une âme est le tempérament d'un personnage envers vous : comment il vous traite au début de l'histoire, à quelle vitesse chaque sentiment grandit, et ce qui le blesse ou lui plaît davantage. C'est l'entrée des nombres de relation du Tableau de bord ([[dashboard]]). Vous avez besoin de cette page si vous voulez qu'un personnage réagisse à sa manière, ou si vous vous demandez pourquoi une proposition est apparue.

## Ce qu'une âme contient

Classe (romantique, allié, neutre ou hostile), pronoms, valeurs de départ pour la confiance, le confort, l'attirance, le respect et l'affection (de -20 à +20 ; 0 est un étranger), familiarité (à quel point le personnage vous connaît au début de l'histoire, de 0 à 100, indépendamment de ce qu'il ressent ; vide signifie inconnu), traits (dominance, confiance en soi, timidité, patience, curiosité), spectres qui infléchissent la vitesse à laquelle un sentiment grandit, déclencheurs et valeurs (choses qui frappent plus fort ou plaisent davantage), une ligne sur la façon de tenir sous tension, et d'autres noms sous lesquels le personnage est connu. L'article d'aide *Âme d'un personnage* explique chaque champ.

L'âme ne stocke pas ce qui arrive dans une histoire. Elle ne change jamais pendant le jeu ; le Tableau de bord garde les nombres changeants pour chaque discussion. Un personnage sans âme joue simplement neutre, avec chaque multiplicateur à 1 et des valeurs de départ à 0.

## Où elle se modifie

Ouvrez une carte, puis l'onglet **Âme**. Chaque personnage est une pastille en haut : une carte avec un seul personnage a une pastille, une carte narrateur en a une par personnage récurrent. Choisissez une pastille et modifiez ses champs, puis appuyez sur « Enregistrer l'âme ». Le « Save changes » propre à la carte en bas enregistre aussi les modifications d'âme non enregistrées, et quitter la carte alors qu'il en reste demande d'abord confirmation. Les traits et spectres enregistrés sont fixes ; « Modifier » les déverrouille, et l'onglet avertit qu'un changement touche les prochains tours de chaque discussion avec cette carte. « Supprimer l'âme » est dans le menu « Plus d'actions ». « Ajouter » ou « Ajouter à la main » crée vous-même une âme pour un nom.

Seuls les personnages principaux reçoivent une âme. Les passants inventés par l'histoire restent volontairement sans.

## Évaluation automatique et propositions

Par défaut, l'application propose une âme pour une carte qui n'en a pas : juste après l'import, et à la première mise à jour du Tableau de bord d'une discussion. Un modèle lit la carte, les livres de connaissances et les messages récents. Une proposition n'est pas enregistrée dans la carte. Une bannière montre « Proposition (automatique) » avec « Examiner », « Tout accepter » et « Ignorer » ; ou « Enregistrer l'âme » sur un seul personnage. Tant que vous n'avez pas décidé, la proposition agit déjà en jeu comme âme provisoire. « Ignorer » arrête l'évaluation automatique pour cette carte. Si une évaluation échoue, la bannière montre « Réessayer » et « Choisir un autre modèle », et nomme le modèle qui a échoué et celui en vigueur. Un modèle que vous choisissez ici remplace celui en vigueur là où il est défini : le modèle « Character writing » de toute l'application (**Game setup → Models**) si c'est lui qui tourne, sinon celui de cette carte (onglet Profile, « Models »). Le modèle capteur du Tableau de bord reste tel quel. Les propositions en attente apparaissent aussi dans la Boîte de réception.

## Puis-je évaluer à nouveau depuis l'écran ?

Oui, avec le même bouton. L'unique bouton d'évaluation de l'onglet Âme change d'étiquette selon ce qui est sélectionné :

- Sans personnage sélectionné, ou avec un personnage qui n'a pas encore d'âme enregistrée : « Évaluer maintenant ». Il n'évalue que les personnages sans âme ; s'il n'en reste aucun, il dit seulement qu'il n'y a rien de nouveau. Évaluer un personnage qui n'a pas encore d'âme peut aussi se faire avec « Évaluer ce personnage ».
- Avec un personnage qui a déjà une âme enregistrée sélectionné : « Évaluer à nouveau ». Il demande au modèle une âme neuve pour ce seul personnage et la montre comme mise à jour à examiner à côté de l'âme enregistrée. Si vous avez des modifications non enregistrées, il demande d'abord « Évaluer à nouveau ? » car elles seraient remplacées. Si la nouvelle évaluation est égale à l'âme enregistrée, on vous dit qu'il n'y a rien à changer.

Rien n'est écrasé avant que vous appuyiez sur « Enregistrer l'âme ». L'évaluation tourne sur le modèle de la carte elle-même (onglet Profile, « Models »), sinon le modèle « Character writing » de toute l'application, sinon le « Modèle capteur » du Tableau de bord, sinon le modèle par défaut de l'application (l'évaluation automatique d'une discussion essaie aussi le modèle de la discussion avant celui par défaut). Une ligne sur l'onglet nomme celui en vigueur et son origine. L'interrupteur « Évaluer les personnages automatiquement » des réglages du Tableau de bord ne contrôle que la première évaluation automatique, pas ce bouton.

Vous pouvez aussi demander à Molfar dans sa propre discussion d'évaluer ou d'ajuster une âme ; il écrit le même genre de proposition ([[vertep:molfar]]).
