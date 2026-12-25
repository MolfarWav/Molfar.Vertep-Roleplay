---
name: edit-large-card
description: Use when reading or changing fields of a Roleplay character card or lorebook: one field, example dialogues, a new lorebook, linking a book to a character, a new avatar, background or gallery picture. Triggers: "поправ картку", "зміни опис персонажа", "додай запис у лорбук", "знайди в лорбуку", "зроби аватар", "намалюй фон", "edit card", "lorebook entry", "make an avatar".
---

# Cards and lorebooks: the call order

Every step resends the whole conversation, so do not explore. Do not read the app's code, do not
run git, jq or python, do not list folders you do not need, never type a large JSON file out as
text. A typical task is: one json_get, at most two writes, a short report.

The fields and their meaning are in `apps/roleplay/docs/DATA-FORMATS.md`. Read it with one
`read_file` when the task touches a field you do not know; trust it over memory. For writing the
texts themselves load `card-craft` (characters) or `lorebook-craft` (worlds).

## Paths
- Card: `apps/roleplay/data/characters/<id>/card.json` (id = folder name; fields at the TOP level,
  not under `/data`).
- Lorebook: `apps/roleplay/data/lorebooks/<id>.json` (id = file name, repeated in `"id"`).
- Group: `apps/roleplay/data/groups/<id>.json` (not a card: members, shared scenario,
  openings, per-member settings, the group's own books; fields in DATA-FORMATS, "Groups").
- Files starting with `_` are AI-only templates: copy, never edit.
- Limit an entry only when the user asks: `"sceneFilter": { "places": [names], "present": [names], "times": [...], "weather": [...] }` makes it eligible only in such a scene (a room counts as part of its building; `placesExclude`, `presentExclude`, `weatherExclude` turn a list into "except"; it needs the Dashboard), and `"moreKeys": [{ "logic": "NOT_ANY", "keys": [...] }]` adds up to 4 more key rules that must all hold.
- A lorebook entry may be secret: `"secret": { "knownBy": [names], "cover": "what the others see", "reveal": [words], "happens": "one sentence" }`
  (DATA-FORMATS, "Entry fields"). A character who does not know it gets `cover` instead of `content` (nothing when
  `cover` is empty); a narrator gets the truth with a marker. Who knows grows in the chat by itself (a `reveal` word said
  while they are present) or by hand in the chat's What fired panel: never write `lore-known/` files yourself. Use it for a
  hidden identity or the true nature of a thing ("the old dagger" is the Soul-eater); keep `content` the truth.
  `happens` (optional, one short sentence such as "Jane is made to eat a clam") is a happening the Dashboard sensor watches for: when it says it took place, everyone in the scene learns the truth. A trait a character does not know about themself yet is a secret with an empty `knownBy`, no cover, `status: "constant"`, and a narrow `reveal` phrase or a `happens` sentence.
- `"latch": true` on an entry: once its keys have hit in a chat it keeps firing for the rest of that chat (the entry needs keys). Use it for a fact that must not drop out of the prompt once the story has reached it.
- A book with `ownerChatId` (`world-<chatId>.json`) is one chat's world book, kept by the World DM:
  never link it to a card or remove that field. Its records live in `data/world/state/<chatId>.json`
  (DATA-FORMATS, "World DM"); entries with a `world:` memo are rewritten from there on the next run.
- Never ask for or print `/avatar` or `/studio/avatar` (base64 images). Leave
  `/extensions/molfar_soul` to the Soul tab.
- `/extensions/molfar_translation` keeps the texts from before a translation
  (for "Restore original"): leave it alone. To translate a card, point the user
  to Translate in the character editor instead of rewriting fields one by one.
- `/studio/expressions` holds the emotion images, `[{ name, url, character?, outfit?, view? }]` (`url` is a `/v1/assets/<id>` URL, or base64 in older cards): never print a base64 value. `character` names one of the card's `/studio/voices` (absent: the card itself or sprites shared by all), `outfit` a set of clothes (absent: `default`); the same `name` repeats across characters and outfits, `view` is `portrait`, `bust` or `full` (absent: not said); so a sprite is told apart by (character, outfit, view, name), never by `name` alone. `/studio/outfit` is the outfit worn by default. A chat's own choice lives in its meta (`spriteOutfits`, `spriteViews`), not in the card. Do not write sprite images into the card by hand; the editor's Sprites tab stores them.
- A card with `/extensions/molfar_profile` (the Profile tab) has `description` and
  `personality` WRITTEN from that profile: change the profile's fields (DATA-FORMATS,
  "The profile"), not the two texts, or the next edit in the Profile tab overwrites yours.
  With the field changes, set `/extensions/molfar_profile/compiled` to `null`: the app then
  rewrites the two texts from the profile on its next load. When the profile has `"free": true`,
  edit the texts as usual. A section switched off
  in `sections` (`"trauma": false`) keeps its fields but writes nothing into the text.
  `cognition` (lived experience, self-perception, blind spots, thinking style) writes into
  `personality` right after the lists; personas have none. The retired fields
  (`appearance.scent`, `behaviors.quirks`, `behaviors.habits`, `behaviors.bodyLanguage`,
  `behaviors.motivations`, `behaviors.underStress`) are kept and still written when filled:
  never delete or move them on your own, and do not fill an empty one.
- **The Summary** (`/extensions/molfar_profile/summary`, also on each `cast` member): free prose that is sent INSTEAD of the
  `lists` when `"on": true` and `text` is not empty. Then a change in `lists` reaches no chat: change the prose too
  (`profile.summary` in card-ops), or tell the user that the Summary has to be rewritten (Profile tab, Personality, **Rewrite**).
  The outline of card-ops says which one is sent: `summary: "sent"` or `"kept"` on each subject. `covers` names the sections the
  prose holds (`cognition`, `behaviors`; Speech is always its own line): they are not sent on their own either. Do not switch `on`
  yourself: the user chooses in the tab.
- **Closeness and the Intimacy Summary.** `/extensions/molfar_profile/closeness` (`touch`, `affection`, `lettingIn`, `treasures`,
  `afterwards`) is how an adult character lives touch, tenderness and trust; `sexuality` is sex. Both are off until the user
  switches them on in `sections`. `/extensions/molfar_profile/intimacy` is a second Summary with the same rules, sent INSTEAD of the
  sections in its `covers` (`closeness`, `sexuality`): change the prose too (`profile.intimacy` in card-ops; the outline says
  `intimacy: "sent"` or `"kept"`). It is held back while a section it covers is off. Leave both sections empty for a character under 18.
- A narrator card may describe several characters in one profile: the profile's own fields are
  the first character, `/extensions/molfar_profile/cast` is a list of the others (same keys).
  To change or add a second character, edit `/extensions/molfar_profile/cast/<n>/...` or append
  to `cast`; the texts get a `### Name` part per character. Shared world text stays in the
  profile's `notes`.
- `/extensions/molfar_profile/relationships` (and the same list on each `cast` member) names who a character knows (`name`, `relation`, `notes`: it is compiled
  into the text). How the card's people STAND to each other when a new chat starts (closeness, feeling, ties) is `/extensions/molfar_relations`, the card's Relations
  tab: `{ "v": 1, "people": ["Pavlo"], "pairs": [{ "from": "Mira", "to": "Nika", "rung": 2, "feel": -40, "ties": [{ "type": "rival" }], "role": "rival" }] }`.
  One row per direction (`from` sees `to`). `rung` (0..6: stranger, slight, acquaintance, penfriend, friend, close, confidant) and `feel` (-100..100, or one of the
  words cold -40, cool -15, neutral 0, warm 25, close 50) are both optional; `ties` too (spouse, parent, child, sibling, relative, colleague, boss, subordinate,
  rival, crush, dating, partner, ex, or `{ "type": "other", "label": "mentor" }`); `role` is the card's word. A feud, a clique or an old friendship between two characters
  goes here, never into the Soul (the Soul is only the attitude to the user). It is static: only new chats read it, an existing chat keeps its pairs, and nothing
  is compiled into the text. A cold `feel` (-10 or lower) keeps a `rung` above 2 down to 2, and a `rung` from 2 up lifts a `feel` below what it needs.
  `hidden` (optional, a list of names) holds people the owner removed from the graph: no pair is shown or started with them, so never write a row that names one.
  A name with the same words in another order is the same person ("Yu Ji-eun", "Ji-eun Yu"); `{{user}}` is never a person here.
- A card exported with "Mark the profile sections" (the default) carries a heading before each part of
  `description` and `personality` (`## Identity`, `## Appearance`, `## Personality`, `## Cognition`, `## Behaviors`, ...; a cast
  uses `####` inside its `### Name` parts). The app takes them out again when such a file is imported. In a
  card that is already installed the two texts have no headings: never add them by hand, and do not move
  text between them.
- The model a card's tasks (Structure it, Fill empty, the Soul rating) run on is not in `card.json`: it is in
  `characters/<id>/card-tasks.json` (`model`, `maxInput`, `maxOutput`), written by the editor's Save changes.
  Leave that file alone.
- What the character does over many chats is not in `card.json` either: it is in
  `characters/<id>/memory.json`, edited in the card's Memory tab. The card keeps no stories (the facts of a
  finished story live in Litopys, per chat); a `sources` list in that file is an old story the app ignores and
  sends nowhere. Do not write `sources`, and do not copy its lines into `description` or the Soul. The one part
  you may write there is `habits`: short rules for how
  the character acts (not abilities), `{ id, name, rule (1-6 lines, one per \n), when (optional, one line),
  on: true, origin: "molfar", state: "proposed" }` appended to `/habits` (`id` "k" plus the next number after
  every id in the file, `nextHabit` is the app's counter). Always `state: "proposed"`: the user confirms it in
  the Memory tab, you never write an accepted one. If the file is missing, write
  `{"v":1,"sources":[],"habits":[]}` first. Keep a habit to a reaction or manner worth reusing in every chat,
  not a fact about one story, and not a copy of the card's own text. To choose and write habits, use the skill
  `card-habits`.
- How the character has changed over play is not in `card.json` either: it is the living portrait in `characters/<id>/growth.json`
  (blocks `{ section, kind, text, state }`), written only by the app's agents (the "Character growth" agent) and the card's
  Memory tab, and put into chats as "what has changed and come out, this wins over the description". Leave that file alone:
  do not write it by hand and do not copy its lines into `description`, `personality` or the Soul.
  A block may quote a sentence of the Summary and stand in its place in one story. Rewrite the Summary and those sentences are gone:
  tell the user that Memory tab > "How they changed" > **Find all** looks for their new place.
- The editor keeps a change as a draft until the user presses Save changes: a card you edit on disk while
  it is open in the editor can meet a draft, and the user then chooses which version to keep.

## Field by field: the app's card operations
For one or a few known fields, use these `app_request` routes (app `roleplay`) instead of reading
and writing the file. They answer with IDs and short values, check that nothing changed in between,
keep every other value of the card, and can undo. Plan mode allows only the GETs.
1. `GET /card-ops/outline?characterId=<id>`: the card's `revision`, subjects (`main`, `cast:1`…),
   text sizes, soul names, variants, relation pairs, linked books (and which other cards use them),
   the number of habits, and `pictures` (gallery item ids and captions, sprite names; no URLs).
2. `GET /card-ops/fields?characterId=<id>&fields=core.scenario,profile.identity.age` (up to 8;
   `&subject=` for a cast member, a soul name or a variant id; `relations.pair` takes `&from=&to=`).
3. `POST /card-ops/preview` with `{ "v": 1, "target": { "kind": "card", "id": "<id>" }, "base": "<revision>",
   "changes": [{ "field": "profile.identity.age", "subject": "main", "value": "31" }] }`. A change writes only
   an empty field; to replace a filled one add `"mode": "set"`, and only when the user asked for that.
   Field IDs: `core.*` (name, description, personality, scenario, first_mes, mes_example, system_prompt,
   post_history_instructions, creator_notes, tags, alternate_greetings), `profile.<section>.<field>` (the two
   texts are rewritten for you), `soul.class|pronouns|coping|aliases|start.*|traits.*|spectra.*`
   (subject = soul name; only a soul that exists), `variant.description|personality|scenario`
   (subject = variant id), `relations.pair` (`from`, `to`, value `{rung, feel, ties, role}`).
   Lists take `"op"` instead of a plain value:
   - `{ "field": "books.linked", "op": "add"|"remove", "value": "<book id>" }`: link or unlink a book.
   - `{ "field": "profile.cast", "op": "add", "value": "<name>" }`: one more character in the Profile.
   - `{ "field": "soul", "op": "add", "subject": "<name>", "value": { "class": "ally", "pronouns": "she" } }`:
     a new soul (value optional); then set its numbers with `soul.*` fields.
   - `{ "field": "gallery", "op": "add", "value": { "url": "/v1/assets/<id>", "caption": "…" } }`, or
     `"op": "remove", "subject": "<gallery id>"`.
   - `{ "field": "sprite", "op": "add", "value": { "name": "joy", "url": "/v1/assets/<id>", "character"?, "outfit"? } }`
     (`"mode": "set"` replaces the picture of a sprite that is there), or `"op": "remove"` with the same keys and no url.
   Pictures are only `/v1/assets/<id>` URLs of the asset store (a generated picture comes back as one). The avatar
   stays with the editor: it needs a picture shrunk to 512 px.
4. `POST /card-ops/apply` with `{ "v": 1, "previewId": "…" }`. The engine shows the user a card with the diff and
   writes only on their yes; on "Not sent" nothing changed, so do not retry it unasked.
   `POST /card-ops/undo` with `{ "v": 1, "undoId": "…" }` puts those fields back (the user confirms it too).
   An engine older than the card writes at once: then show the `diff` and get the user's yes before apply.
Lorebooks: `GET /card-ops/lore?bookId=<id>&q=<word>` finds entries, `&uids=1,2` reads them, `&check=1`
reports entries that can never fire and keys that fire several. Preview with `"kind": "lorebook"`, `base`
from that answer, changes `{ "uid": 2, "field": "keys", "value": ["fog"] }` (content, title, memo, folder,
keys, secondaryKeys, enabled, order, status), `{ "op": "add", "entry": { "title", "keys", "content", … } }`
(the next free uid; an entry that could never fire is refused) or `{ "op": "delete", "uid": 2 }`.
`affects` lists the other cards using the book, `affectsAlso` the groups, personas and chats (and `global`
for a book in every chat): the user's card names them too.
A new book: preview `{ "v": 1, "target": { "kind": "new-lorebook", "name": "Docks" }, "changes": [ {op:"add", entry}… ] }`
(no `base`); apply answers its `bookId`; then link it with `books.linked`. Undo removes the book while nothing links it.
Habits: `GET /card-ops/habits?characterId=<id>` lists them with a `revision` (`"none"`: no memory file yet).
Preview with `"kind": "habits", "id": "<card id>"`: `{ "op": "add", "name", "rule" (1 to 6 lines), "when"? }`
adds a proposal the user confirms in the Memory tab; `{ "op": "edit", "id": "k3", "name"?, "rule"?, "when"?, "on"? }`
and `{ "op": "remove", "id": "k3" }` touch an accepted habit only with `"mode": "set"`, after the user agrees.
To see what a line of text would actually trigger, `POST /wi-test`. Agent drafts are checked, without
running them, by `GET /agents/drafts`.
Not covered, use the calls below or the editor: the avatar, removing a cast member or a soul, a book's settings.

## The calls
1. Read: ONE `json_get` with every pointer you need, for example
   `pointers: ["/name", "/description", "/personality", "/scenario", "/first_mes", "/mes_example", "/studio/linkedLorebookIds", "/extensions/molfar_profile"]`.
   A value too big comes back as its shape: ask again for the part you need. If a linked book
   matters, json_get its `/entries` in the same reply.
2. Write the new texts in your head, in the card's language.
3. A new lorebook: `write_file` a small book with `"entries": []` (`settings` copied from
   `_example.json`), then ONE `json_set` with `{ pointer: "/entries", op: "append", value: {...} }`
   per entry (`uid` 1, 2, 3…, `enabled: true` as a boolean). A change to one entry:
   `json_set` on `/entries/<index>/<field>`; never renumber `uid`. Ukrainian and Russian keys: one
   base form each, word forms match on their own (DATA-FORMATS, `keys`).
   A big book may file its entries with an optional `folder` string per entry (DATA-FORMATS, `folder`),
   a path of up to three levels such as `Places/Taverns`: it only tidies the Entries tab, and it is not `group`.
4. ONE `json_set` on the card with every field change, plus the link when a book is new:
   `{ pointer: "/studio/linkedLorebookIds", op: "append", value: "<book id>" }` (json_set creates a
   missing `studio`; the book's own `linkedCharacterIds` is display only).
5. Report what changed. json_set and write_file commit on their own and open chats pick the change
   up within a second: do not read the file back or check with git. A write_file refusal means the
   JSON text is broken: fix the text, never patch the file afterwards.

## Where the scenario goes: `/studio/scenarioPlace`

`{ "position": "before-system" | "after-system" | "in-chat", "depth": 4, "role": "system" }`; set it with `json_set` (`op: "set"`), remove the key (`op: "delete"`) to give the place back to the preset. `depth` (messages from the end) counts only for `in-chat`; group chats ignore it.

## A standing note inside the chat: `/studio/depthPrompt`

`{ "text": "...", "depth": 4, "role": "system" }`: sent in every chat with the card, `depth` messages from the end (0 = after the newest). It costs its tokens with every reply: keep it to a sentence or two. An imported `extensions.depth_prompt` is copied here once; change this one, not the extension.

## Clothes at the start: `/studio/wardrobe`

What the character wears when a new chat begins:
`{ "v": 1, "slots": { "outer": [{ "id": "w1", "label": "black wool coat" }], "feet": [{ "id": "w2", "label": "brown boots" }] } }`.
Slots: `hair`, `makeup`, `marks`, `head`, `face`, `outer`, `top`, `bottom`, `full` (a dress or robe, instead of `top`
and `bottom`), `underTop`, `underBottom`, `legwear`, `feet`, `hands`, `accessories`, `held`. One thing per slot;
`marks` and `accessories` hold up to 12, `held` 2. Name the garment and its colour in `label`: the figure in the
editor and on the Dashboard is drawn from those words. `shape` is the user's own pick: keep it, do not write one.
Set the whole object with one `json_set`. A card without it uses the `Attire:` line of its description.

## Voices: one Narrator card, several speakers
A card that plays several characters (`extensions.molfar_card_type` = `narrator`) lists them in
`/studio/voices`: `[{ "name": "Aria", "color": "#e06c75" }]`. In a chat each voice's quoted speech gets its
colour; the speaker is the name that leads a paragraph before a colon (`**Aria:** "..."`) or the first name
in the line, outside quotes. An empty `color` takes the app's palette by position. Set the whole list in ONE
`json_set` (`{ pointer: "/studio/voices", op: "set", value: [...] }`); it is a display aid, not text for the
model.

## Pictures: avatar, background, gallery
1. Write the prompt from the card: ONE `json_get` of `/name`, `/description` (and
   `/extensions/molfar_profile/appearance` when there is a profile). Describe the look in English,
   no names. An avatar is a portrait: face and shoulders, plain or soft background.
2. `image_generate` with `list: true` first: the user's image models with what each is for.
   Take the one whose "for" fits (backgrounds, characters…) and pass its ref as `model`; with no
   fitting one, leave `model` out. A model marked "write tags" (ComfyUI, Forge) wants comma-separated Danbooru tags
   (`1girl, solo, silver hair, ...`) instead of sentences; a "prompt guidance" line under a model is
   the user's own rule for that server, follow it. Paid models ask the user on their own;
   a skip is final for this task.
3. Put the returned `/v1/assets/<id>` URL where it belongs, in ONE write:
   - Avatar: `json_set` on the card, `/avatar` and `/studio/avatar` both set to the URL. This
     replaces the old portrait; to keep it, append the URL to `/studio/altAvatars` instead.
   - Gallery: `{ pointer: "/studio/gallery", op: "append", value: { "id": "gal_<8 letters>", "url": "<url>", "type": "image", "caption": "<a few words>" } }`.
   - Background: `json_set` on `apps/roleplay/data/library.json`, `{ pointer: "/backgrounds", op: "append", value: { "id": "bg_<8 letters>", "name": "<name>", "url": "<url>", "type": "image", "folderId": null, "fitting": "cover" } }`;
     the user picks it in the chat's background menu.
4. Report with the URL as a Markdown image (`![Jude](/v1/assets/<id>)`) so the user sees it.
