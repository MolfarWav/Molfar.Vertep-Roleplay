<!-- source: d4d3ff4bfd39 -->
# Réglages d'une entrée de lorebook

Chaque réglage d'une entrée de lorebook et de son livre, dans l'ordre de l'éditeur, avec sa valeur par défaut. Servez-vous-en quand une entrée se déclenche trop souvent, trop rarement ou au mauvais endroit ; [[lorebooks]] explique l'ensemble.

Ouvrez une entrée dans l'onglet **Entries** d'un livre ("Add entry" en crée une) ; les modifications restent dans un brouillon jusqu'à ce que vous cliquiez sur **Save changes** en bas (voir [[lorebooks]]) ; un point orange dans la liste signale une entrée modifiée. Dans la liste, l'icône indique ce qui déclenche une entrée : un éclair (toujours active), un message (quand elle est mentionnée), un cerveau (par le sens), une marque rouge (une entrée à clés sans clés, qui ne se déclenche jamais ; la puce **Needs attention** n'affiche que celles-ci). La ligne sous le titre indique ses clés. **Select several** modifie plusieurs entrées à la fois.

## Le haut de l'entrée

- **Title** (non envoyé) et un interrupteur marche/arrêt.
- "More" : "Copy to book", "Duplicate", "Delete entry".
- **Content** : le texte envoyé, avec son nombre de tokens. Court, concret, un seul sujet.
- **When it appears** : "Always on" (chaque réplique ; gardez-les peu nombreuses et courtes), "When mentioned" (par défaut : quand une clé figure dans la conversation) ou "By meaning" (quand la conversation récente est proche par le sens ; voir [[memory]]).
- **Keys** : tapez un mot, puis Entrée ou une virgule ; une seule forme de base d'un mot ukrainien ou russe suffit. **regex keys** fait de chaque clé une expression régulière (une clé écrite `/pattern/` en est une de toute façon). Une entrée "When mentioned" sans clés ne se déclenche jamais.
- **Folder** : range seulement la liste, ne change jamais le moment où l'entrée se déclenche ([[memory]]).

## Où elle va

- **Position** (par défaut "After character") : "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Sans note de l'auteur, les deux positions de la note entrent à la profondeur 4. Quand le preset n'a pas de place pour le lore du personnage, ces entrées rejoignent la fin du bloc système.
- **Role** et **Depth**, seulement pour "In chat at depth" : system (par défaut), user ou assistant ; profondeur 4 par défaut, comptée en messages depuis la fin (0 = après le plus récent).
- **Order** (100) : plus élevé vient plus tard à son emplacement et gagne le budget.
- **Ignore budget** (désactivé) : toujours inséré ; il occupe quand même de la place.

## Only when…

- **Secondary keys** avec une **Logic** : "and any of" (l'une doit être présente, par défaut), "and all of", "but none of", "but not all of" (n'échoue que lorsque toutes sont présentes). Les clés principales doivent correspondre d'abord. Une entrée venue par "By meaning" a toujours besoin de ses clés secondaires.
- **Add condition** : jusqu'à quatre blocs de plus, cinq en tout, chacun avec sa propre règle. Chacun doit être rempli. Exemple : clés *château*, "but none of" *ruines*.
- **Chance** (100) : la probabilité qu'elle se déclenche quand elle le ferait ; tirée une fois par réplique.
- **Only these speakers** : ne se déclenche que lorsqu'un personnage choisi dit la réplique ; **Exclude them instead** signifie « jamais pour eux ».
- **Only speakers with these tags** : la même chose par tags de carte.
- **Only for these kinds of reply** : normal, continue, impersonate, swipe, regenerate, quiet (requêtes en arrière-plan). Aucune cochée signifie toutes. Une nouvelle version d'une réplique compte à la fois comme swipe et comme regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** et **Weather**, tels que le Dashboard les a lus en dernier ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** et **Or they learn it when this happens**, ou **Start from a hidden trait** ([[memory]]).

## Combien de temps elle reste

Compté en messages de la conversation.

- **Stays on once it has fired** (désactivé) : une fois que ses clés ont correspondu dans cette conversation, l'entrée continue de se déclencher jusqu'à la fin de celle-ci. Elle a besoin de clés. Couper ce message ou le remplacer par un swipe y met fin. Elle saute la probabilité et le cooldown, pas le délai.
- **Sticky** (0) : reste active pendant ce nombre de messages après s'être déclenchée, sans nouveau tirage de probabilité.
- **Cooldown** (0) : après s'être déclenchée, l'entrée attend ce nombre de messages avant de pouvoir se déclencher à nouveau ; avec Sticky, l'attente commence quand le temps Sticky se termine. Votre message et la réponse font deux messages, donc Cooldown 3 saute la réponse suivante. Un swipe ou un regenerate de la même réponse ne compte pas comme un nouveau déclenchement. Exemple : Sticky 3, Cooldown 5 garde la météo d'une scène pendant trois messages, puis se repose pendant cinq.
- **Delay** (0) : ne se déclenche pas tant que la conversation n'a pas ce nombre de messages.

## Groupes et chaînes

- **Group name** : dans un groupe, une seule entrée se déclenche par tour. Des virgules placent une entrée dans plusieurs groupes.
- **Weight** (100) : le gagnant est tiré au hasard, pondéré par cette valeur.
- **Group scoring** ("Book default", "On", "Off") : les membres dont les clés correspondent le plus restent dans le tirage.
- **Prioritize in group** : l'emporte sur le tirage ; entre plusieurs, l'Order le plus bas. Un membre encore sticky ou resté actif l'emporte sur tous.
- **Not triggered by other entries** : la récursion ne peut pas la déclencher.
- **Does not trigger others** : son texte n'est pas analysé pour d'autres clés.
- **Waits for recursion level** (0 = désactivé) : ne se déclenche qu'à partir de ce tour de récursion.

## Comment ses clés correspondent

Les trois premiers : "Book default", "On" ou "Off".

- **Case sensitive** : la clé doit apparaître exactement comme elle est écrite : pas de formes du mot, pas d'autre alphabet, pas de vérification de mot entier. Les clés regex l'ignorent : elles ne tiennent jamais compte des majuscules.
- **Whole words** : une clé correspond à un mot entier, pas à une partie d'un mot plus long.
- **Word forms** : les clés en ukrainien et en russe correspondent à toutes les formes ; un nom avec une majuscule de quatre lettres ou plus correspond aussi dans l'autre alphabet.
- **Scan depth** (0 = celui du livre) : combien de messages récents cette entrée lit.
- **Also scan** : description, personnalité, scénario (de la carte qui parle) et persona.
- **Automation id** : conservé pour les livres SillyTavern ; Roleplay ne l'exécute pas.

## L'onglet Rules du livre

### Ce qu'il lit

- **Scan depth** (4) : combien des messages les plus récents sont analysés.
- **Include names** (activé) : l'analyse lit "Nom : texte", donc un nom peut être une clé.
- **Whole words** (activé), **Word forms** (activé), **Case sensitive** (désactivé) : valeurs par défaut pour ses entrées.
- "If too few entries fire" : **Min activations** (0 = désactivé) lit plus loin dans la conversation jusqu'à ce que ce nombre se déclenche ; **Min activations max depth** (0 = toute la conversation) limite jusqu'où.

### Combien tient

- **Context %** (25) : la place commence à un quart du contexte du modèle, moins la longueur de sa réplique. Un nombre plus élevé l'agrandit ; un nombre plus bas ne la réduit pas.
- **Budget cap** (0 = aucun) : une limite stricte, en caractères (environ quatre par token).
- **Overflow alert** : conservé, mais n'affiche encore aucun avertissement ; What fired liste ce que le budget a coupé.

### Ordre et chaînes

- **Insertion strategy** : "Character first" (par défaut : les livres des cartes de la conversation réclament la place en premier et viennent en premier), "Global first" ou "Evenly" (seul l'Order compte).
- **Group scoring** (désactivé) : la valeur par défaut pour ses entrées.
- **Recursive scan** (activé) : le texte des entrées déclenchées est analysé pour d'autres clés.
- **Max recursion** (2) : tours d'analyse en tout, le premier compris, donc 2 permet aux entrées d'en déclencher d'autres une fois ; 0 signifie 3.

### Texte d'enveloppe

- **Format template** (vide : les entrées entrent telles quelles) : enveloppe chaque entrée du livre ; `{{original}}` marque le texte de l'entrée. "Use default" met `[Relevant lore: {{original}}]`.

Les limites de "By meaning" (combien, à quelle proximité) n'ont pas de réglage ici ; voir [[memory]].
