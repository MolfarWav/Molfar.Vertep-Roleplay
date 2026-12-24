# Entity registry: one id per person, thing and place

Status: phases A (persons) and B (things and places) are built and in use; the voice colours (2026-11-05) are a consumer. Issue: MolfarWav/Molfar.Vertep#240 (with #212, #236). Owner's decisions 2026-11-04. Phase C (the Forge and the RPG app reading ids) is still ahead.

## Why

The features were built one by one and pass **words** to each other. Each store has its own ids or none:

| Feature | Persons | Things | Places |
|---|---|---|---|
| Dashboard (sensor, `plugins/relations`) | keyed by the name string: stats, notebook, events, edges; a card soul has `aliases` | worn and held items have ids (#236); scene objects are words | the scene place and "at" are free text |
| World DM (`plugins/world`) | NPC records `n3` with aliases; card characters are skipped by name; carry is keyed by name | records `n3`, but `holder` is a **name** | records `n3`, but `inside` is a **name** |
| Litopys (`plugins/litopys`) | `subject`, `knownBy` are names | inside fact text | inside fact text |
| Cards, groups, narrator voices | the card name, group members, `### Name` sections | | |
| Forge agents, the planned RPG app (#123) | would read Dashboard fields by name | | |

So one person becomes two ("Sina Rose" and "Sina" in a real chat, both rated from zero; "Fallen Queen Turned Public Use Slave", a card title, became a second Seraphina), a sword in the Dashboard and the same sword in the World DM are unrelated, and the World DM cannot say who holds a thing in a way the Dashboard understands. The owner's direction: ids decided by code wherever possible, words only for showing; the same ids later go to the RPG app and the Forge.

## Shape

One file per chat: `data/registry/<chatId>.json`.

```json
{
  "v": 1,
  "chatId": "cmw1...",
  "from": "cmvz...",
  "next": { "p": 6, "t": 1, "l": 1 },
  "entities": [
    { "id": "user", "kind": "person", "name": "Denis", "aliases": [], "src": "persona" },
    { "id": "p1", "kind": "person", "name": "Kaede Fuji", "aliases": [{ "text": "Kaede", "src": "card" }, { "text": "Каэде", "src": "seen" }], "src": "card", "card": "kaede-fuji" },
    { "id": "p4", "kind": "person", "name": "Sina", "aliases": [], "src": "seen", "merged": "p1" }
  ],
  "apart": [["p2", "p5"]],
  "suggest": [{ "a": "p5", "b": "p2", "why": "first name" }]
}
```

- `kind`: `person` now (phase A); `thing` and `place` in phase B. Ids: `p1`, `o1`, `l1`; the user's character is always `user`.
- `src`: where the entity came from: `persona`, `card`, `soul`, `group`, `seen` (the story), `world` (a World DM record, phase B), `user` (made by hand).
- `merged`: an entity merged into another; every lookup of it returns the target, so old references keep working.
- `apart`: pairs the user said are different people; never matched to each other again.
- `suggest`: pairs that might be one person; the Dashboard offers "Same as X? Merge / Different".
- A chat that continues another (the Dashboard's inheritance) starts from that chat's registry (`from`), so people stay the same. A registry shared by every chat of a world can come later.

## Finding the entity a word means

One function, `resolveName(registry, text, kind)`, kept as one block of code that `scripts/sync-registry.ts` copies into each plugin that needs it (plugins cannot import each other); a test fails when a copy differs, as `sync-agents-plugin` does for the agents block. Steps, the first hit wins:

1. an alias or name exactly (case-insensitive, spaces and punctuation folded);
2. the same after transliteration (Cyrillic, Ukrainian and Latin letters to one key: Каэде and Kaede, Рея and Rhea);
3. a single word that is the first or last word of exactly one person's name or alias ("Sina" for "Sina Rose"); titles do not count ("Queen", "Sir", "Lady", "Dr" ...);
3b. a text of two or more words (titles removed) whose words all sit, in order, inside exactly one person's name or alias ("Rhea Faeth" in "Queen of Elves Rhea Faeth"), or the reverse, a name of two or more words inside the text;
4. one letter off for names of 6 letters or more, when exactly one entity is that close;
5. nothing: the caller decides (a new person, or nothing for a thing that is only mentioned).

A card of one person that was renamed (its person has the card id, and the new name is nobody's) keeps its person: the new name is an alias (Molfar.Vertep#699).

Two candidates at the same step is no match (the caller creates the entity and the pair goes to `suggest`). A pair in `apart` never matches. When a story spelling is found by steps 2-4 it is saved as an alias (`src: "seen"`), so the next lookup is exact.

## Where names come from (imported cards are not tidy)

Most imported cards do not state names precisely, so nothing here is required and nothing is trusted alone:

- the card name, and the part before a separator when it reads like a title: "Kyomi - Arranged Marriage" gives "Kyomi", "Vaela — Twilight Bloom" gives "Vaela". A card name that is a title or a narrator ("Campus Sluts", "The Apartment (Portal Six)", "Narrator: Sakura Academy Isekai") does **not** become a person by itself: a person is made only when the story or the sensor uses the name for one;
- `### Name` sections (a card of several characters gives a person per section; a heading may put a role before the name, "Queen of Elves Rhea Faeth": up to six words if it reads as a name, and the trailing name, the last two capitalized words or the last word, is an alias; a card with two or more such sections is never a person itself);
- lines like `Name:`, `Full name:`, `Also called:`, `Nickname(s):`, `Aliases:` (and their Ukrainian and Russian forms);
- a card soul's `aliases`, group members, narrator voices, the persona's name for `user`;
- the persona's description: its `Full name:` and `Aliases:` lines and a surname beside the persona's one-word name become aliases of `user` (`regPersonaNames`), and a story entity made from such a name before is merged into `user`. A name the persona does not state is never merged: `regIsUserLike` only says that a story person looks like the player (first name with an unknown surname, a short form, a surname with an initial), and Meanwhile keeps such a person from acting. A card's, a soul's or a group's person and a pair marked `apart` are never taken for the player;
- an older registry made before the card reader read these headings is repaired on load (`regPrune`, `regReconcile`): a card entity the cards no longer produce goes when nothing refers to it (the Dashboard's `personIds` count), and a soul or story entity that now resolves to a card person is merged into it;
- the story itself: every name the sensor reports, resolved by the steps above, so the registry grows from use even when the card says nothing.

## Bridges

Phase A, persons:
- **Dashboard**: the sensor's names go through `resolveName` before a character is made (today `canonName`); the Characters block of the sensor input lists each person with their aliases; a new person with a weak candidate goes to `suggest`; merge and "different person" in the Dashboard's character list (stats, notebook, history, items of the merged one go to the target; its other spelling becomes an alias).
- **World DM**: "characters with their own cards" and a thing's holder are resolved through the registry, so the DM records neither a card character as an NPC nor a holder under a second spelling.
- **Litopys**: `subject` and `knownBy` are resolved when facts are written.

Phase B, things and places:
- registry kinds `thing` and `place`; Dashboard items and scene objects get a `ref` to the registry; World DM records become registry entities (their `n` id kept as `world`); the scene place is an id when the World DM knows it. **Planned, not built:** `holder` and `inside` becoming ids. Today they stay names (see "Holder, inside and place: names on purpose" below).

Phase C, outside:
- the Forge reads and writes Dashboard fields by id; the RPG app contract carries ids with names for display (`{ v, entities: [{ id, kind, name }] }`), so "silver sword" handed to the RPG app comes back as the same `t3`.

## Dashboard UI for phase A (plan, before code)

Where: the Person tab of the Dashboard (`src/components/dashboard/dash-tabs.tsx` `PersonPanel`) and the side strip, on the character the user is looking at. The header of `AttitudeCard` (`src/components/dashboard/dash-cards.tsx`) already has "Remove from the Dashboard" (`UserMinus`) for "the same person is listed twice"; merge belongs next to it. Steps from a chat: click a portrait in the strip (or open the Dashboard), then the header button: two steps, each labelled.

1. **The header button becomes a small menu** (`src/components/ui/dropdown-menu.tsx`, trigger: icon button with `aria-label` "Manage {name}", 40 px on phones): "Same person as..." (a list of the other characters with portrait and name; picking one opens `src/components/ui/confirm.tsx` saying what moves: relationship, notes, history and things go to the chosen one, this name becomes another name of theirs) and "Remove from the Dashboard" (the existing action and dialog, destructive).
2. **A suggestion callout** at the top of `PersonPanel` when the registry suggests a pair with the focused character: soft background, border and icon in the people tone (as other callouts in the Dashboard), one line "{name} may be the same person as {other}" with the reason ("same first name", "same name in another alphabet", "one letter apart"), and two buttons: "Merge into {other}" (tonal primary) and "Different people" (outline). On phones the buttons stack full width, 40 px. The "Since your last reply" row gets a chip for it, so the user sees it without opening the person.
3. **States:** none (nothing shown), suggestion, working (buttons disabled, spinner on the pressed one), done (toast "Merged into {other}" / "Kept apart"; the merged portrait disappears, the target's numbers show the merged history), error (toast with the reason; nothing changed). A merge is confirmed first; there is no undo in phase A (the dialog says so). "Different people" needs no confirmation (it only stops the suggestion).
4. Strings in English and Ukrainian (`src/lib/i18n.ts`); guide page `.skills/guide/pages/dashboard.md` updated.

Variants considered: (a) menu in the header plus the callout (chosen: the action sits on the thing it changes, and the suggestion comes to the user); (b) a "Cast" section in Dashboard settings with all characters (one place for everything, but far from where a duplicate is noticed); (c) dragging one portrait onto another (quick with a mouse, invisible and awkward on phones).

## Phase B in detail: things and places

**Things.** One id per thing, wherever it is: on someone, in someone's hands, lying in the scene, or recorded by the World DM.
- Registry kind `thing`, ids `o1, o2 ...`. The Dashboard's worn and held items (today `i1, i2` per character) and the scene's objects (today plain words) both carry the registry id as their `id`; an old snapshot's items and objects get registered when read.
- Why `o`, not `t`: the Dashboard sensor also lists open threads with ids `t1, t2 ...`, and a model answering with ids could mix a thread up with a thing. Things are `o#` (object), persons `p#` and `user`, places `l#`, threads `t#`. An older registry or Dashboard state with `t#` things is renamed to `o#` when it is read.
- The sensor sees every thing with its id: `Wearing: o3 white top; o4 pleated skirt`, `Holding: o7 axe`, `Objects here: o9 sneakers (at the entrance)`. It reports `see` / `off` for worn and held things as today, and objects as `{ add: [{ text, where }], move: [{ id, where }], remove: [id] }`. Putting a thing down is `off` with `where`: the same id moves to the objects. Picking one up or putting it on is `see` with the object's id: the same id leaves the objects. Handing a thing to someone is `off` on one and `see` with the id on the other. A thing is in one place only: code removes it from wherever it was when it shows up elsewhere, so a thing cannot be held and lying around at once, and nothing is "set down" unless the sensor said where.
- Words are a fallback only, as now: a report without an id is matched to a listed thing by the registry's resolver within the scene (the character's items, then the objects), and a new thing gets a new id.
- The World DM's thing records (`n3`) are linked to the registry the same way as its persons (`regIds`), so a sword the World DM recorded and the sword in Kaede's hands are one `o5`; `holder` stays a person's display name resolved through the registry (phase A; see "Holder, inside and place: names on purpose") and, when the thing is linked, the World DM can say who holds it from the Dashboard's items.

**Places.** Registry kind `place`, ids `l1, l2 ...`. The scene place the sensor reports (`clock.place`) is resolved to a place id and kept beside the text (`clock.placeId`); the World DM's place records are linked to the same ids, and "is this the same place" (today `samePlace`, a comparison of words) compares ids first. A spot inside a place ("by the window") stays text in phase B.

**Holder, inside and place: names on purpose (state of the code, 2026-11-11).** A World DM thing record stores `holder` (a person's display name) or `place` (a place's name), and a place record stores `inside` (the parent place's name), never ids (`spaceFields`, `plugins/world/plugin.js`). What the registry does is keep the spelling single: `canonSpace` (in `applyReport`) writes a `holder` as the app names that person (`regCanon` -> `regDisplay`) and an `inside` or `place` as the record the registry says it is (`canonPlaceName`), and `cleanEntity` keeps the strings as they are. The id of a thing or a place is reached through the record's link (`state.regIds`, the World DM's `n3` -> registry `o5` / `l2`), not through `holder` or `inside`. So a reader that needs "who holds `o5`" asks the registry or the Dashboard's items (`items` with ids on each person), and reads the World DM's `holder` as a label. Ids in these fields would be a storage change (migration of every saved world, the Records tab, the prompt text) and is only worth it if a consumer needs it; the planned RPG app's inventory (#123) should read `regIds` and the Dashboard's `items`, not wait for this.

**Order and measures.** B1 the Dashboard (ids for items and objects, the sensor protocol for objects, migration), B2 the World DM (thing and place records linked, holder and place by registry, `hereOf` by ids). The replay corpus counts duplicates and phantom objects as now and gets one more check: the same thing keeps one id across hands and the floor (the Kaede sneakers: worn, taken off at the entrance, still `t#` there).

## Where things are: one pointer per thing (owner, 2026-11-04)

Every thing and person points to where it is, by id: a thing at a person (worn or held), at a place, or at a spot of a place; a person at a place. One pointer per entity, never a list kept on both sides: "what is in the café" is the list of everything that points to the café, worked out when asked. Two lists (the café lists the cup, the cup says it is in the café) drift apart the moment one write is missed, which is the kind of drift this work removes.

The pointers belong to the Dashboard's snapshot of each message, not to the registry: a swiped or deleted reply must take its moves back with it, and the registry is not kept per message. In practice: the items of each character (on that person), `layout.objects` (at the scene's place), and, new, the objects of places the story left keep their place id, so walking back into the café finds the cup where it was left instead of an empty room (today the objects are cleared when the place changes). Spots ("by the window") are text inside a place for now; they become ids when the World DM records them as places.

## After the first live test (2026-11-04)

The first chats played on phase B showed four gaps; each is closed in code, not by asking a model to be careful.

- **One id across languages.** The sensor names things in its own words (often English), the World DM in the story's language, and words alone cannot tell that "a vial of murky liquid" and "пузырёк с мутной жидкостью" are one thing. The World DM's input now shows the tracker's ids (`Where the scene is now: l2 forest clearing`, `Things: o31 a vial of murky liquid (at Ember's feet)`), and its record carries `"ref": "o31"` (the rule sits in the locked output part of its prompt, so an edited prompt keeps it). Code links the record to that id and keeps the record's name as an alias; an `update` with a ref folds a copy the World had made of its own into the tracker's entity. A ref of the wrong kind or an unknown id is ignored. A thing the tracker keeps that no record is linked to yet (lying, or held by someone, as a vial in Ember's hand) and the scene's place when no place record is linked to it are listed for the DM with their ids too, so it can tie a record it made earlier in its own words with an update's ref; the sweep alone saw only unrecorded things lying around.
- **A ref is checked for twins, and a spot may share its place's id (#514).** The DM's ref on a place record is dropped when the record shares a name or an alias with another place record (any status but dormant) that is not linked to that id: it is a second record of a place the book already has, and linking it would put its names on the tracker's entity. A spot (`size: spot`, `inside` naming the record that holds the id) may take the same id, so "dark forest, camp with loot" can resolve to the camp. A scene place that is linked already but whose text has two levels is listed for the DM again, with the names of the place records that are not linked to it.
- **Places compare level by level.** A place text is read as levels split at commas, in either order ("Denis's house, kitchen" names the house first, "Class 3-B, Sakura Academy" the room first). With as many levels each, every level must hold the one in the same or the mirrored position: "forest clearing" and "forest clearing under the moon" are one place, "Denis's house, hallway" and "Denis's house, kitchen" are two, and so are "Denis's house" and "Denis's street, in front of his house". With fewer levels on one side ("hidden chamber" against "Underground dungeon, hidden chamber") each of its levels must hold a different level of the other; words cannot tell the room from the house there, so that is enough to say the scene did not move but never enough to learn a name. A place learns a name (sensor, World DM, an alias at load) only from a text with the same levels: the World's "Sakura Academy" is not a name of "Class 3-B, Sakura Academy". A text that names two places ("the hallway and the kitchen") is never learned; it means the place the scene is in when that is one of them, else the first. Place aliases an older version learned by the looser rule are dropped when the registry is read (one in another alphabet stays, words cannot judge it).
- **Repairs for chats the first version migrated.** One character's thing that got two ids (keyed once by its words, once by its item id) is joined, the later id merged into the earlier and every snapshot pointing at the earlier; what an older snapshot kept only in `layout.left` moves under the place id in `layout.byPlace`. Both run once per state (`thingsFixed: 1`).
- **A garment's name is the garment.** The sensor's outfit rule says the text names the item as it is (colour, fabric, cut, a lasting state such as torn or burnt), never what it touches or where it drags: a gown "dragging in wet grass gathering leaves" had leaves on the Dashboard.
- **What a thing is.** The sensor's object rule says it: a thing a hand can pick up or move, never what a character wears or holds, a living creature, a liquid, a stain, smoke, light, a sound or a spell. The word scan knows more things that are held (a vial, a potion, an axe, a dagger, a torch, a scroll and their Russian, Ukrainian and other forms), so a sentence like "Ember picks up the vial" reaches the sensor as a hint.

- **Whose garment a pronoun means.** The word scan cannot know whose clothes "She leaned over, her short skirt riding up" are, and a model reading a long reply of a large cast skipped such sentences. Each hint without a cast name now says which cast name the same paragraph gave just before it ("the paragraph named Akari Hayashi just before it"); the user's name never counts. Names in another alphabet are found through the registry ("Юки" is Yuki Tanaka): a Cyrillic х is h (Хана = Hana), and an exact word wins over one letter off, so "Юки" is no longer Yuki or Yumi.

Agents of the Agent forge (#132) find a Dashboard character by any of its registry names: `of: "Rhea"` or `"Эмбер"` reads and writes the Dashboard's "Rhea Faeth" or "Ember".

## Measured, not guessed

`scripts/sensor-replay.ts` with the local corpus gets cases with name variants (Kaede and Каэде, Sina and Sina Rose, a card title as a speaker) and a count of duplicate persons; the two chats with real duplicates are replayed before and after.

## Voice colours (2026-11-05)

A consumer of the persons, not part of the core: `GET/POST /dashboard/voices` (plugins/relations) keeps one colour per person id in `dashboard/voices/<chatId>.json` (`mode` auto/on/off, `colors`, `hand` = picked by the user). The people are the registry's persons that are not merged and not `user`; the client paints a message with a matcher over a person's name and aliases (`src/lib/chat-voices.ts`). `auto` is on when two or more persons come from the same card (a multi-character card). A new person takes the first colour nobody holds (the app palette, then golden-angle hues); a merge frees the colour of the merged id; a spread recolours everyone not picked by hand.

## Related

#212 (clothes and objects: duplicates, a removal that never lands, a Russian chat), #185 (outfit as changes), #236 (the sensor reads whole replies, the item ledger), #123 (RPG app: action checks and ids), #184 (memory and who knows what).
