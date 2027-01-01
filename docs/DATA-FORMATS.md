# Data formats: characters, lorebooks, presets

The files under `data/` as the app writes and reads them. Agents (Molfar) and people editing files by
hand work from this page; the card, lorebook and preset skills in `.skills/` point here instead of
copying it. `test/rp-data-formats.test.ts` fails when the code writes a field this page does not name:
**a change to these formats updates this page in the same commit.**

Change files with the agent's `json_get` / `json_set` tools: one field at a time, the format kept,
committed. Never type a large JSON file out as text. Files whose name starts with `_` (for example
`data/lorebooks/_example.json`) are AI-only templates: copy one to make a real entity, never edit it.
Open pages pick up a changed file within about a second.

`data/.cache/` holds files the app rebuilds on its own (the character index the app starts from:
`.cache/characters-index/<n>.json`). It stays on this device: no git, backup or sync. Never edit
it; deleting it is safe and only makes the next start slower. A card changed by hand or by Molfar
shows in the list on the next start or refresh: the index re-reads any card whose size or change
time moved.

## Characters: `data/characters/<id>/card.json`

The folder name is the character id. The card is Character Card V2 written FLAT: the fields sit at
the top level, not under `data`.

### Card fields
| Field | What it is |
|---|---|
| `spec` | Always `"chara_card_v2"`. |
| `name` | Display name; `{{char}}` in prompts. |
| `description` | Who the character is: appearance, background, the world around them. |
| `personality` | How they think, feel and behave. |
| `scenario` | Where and how the story starts; the situation, not the backstory. |
| `first_mes` | The opening message of a new chat. |
| `alternate_greetings` | More opening messages (array of strings); a chat can start from any. |
| `group_only_greetings` | Openings used only in group chats (array of strings). |
| `mes_example` | Example dialogue: blocks that start with `<START>`, turns as `{{user}}: …` and `{{char}}: …`. |
| `system_prompt` | Replaces the preset's main prompt for this character (leave empty to keep the preset's). |
| `post_history_instructions` | Sent after the chat history, as the last instruction. |
| `creator_notes` | Notes for people; never sent to the model. |
| `creator` | Author name. |
| `character_version` | Version string of the card. |
| `tags` | Array of strings. A tag written `group: <Name>` or `faction: <Name>` also puts the card's characters in that group for Litopys (`knownBy`, see "Groups"); other tags mean nothing to the memory. |
| `avatar` | The portrait as a base64 data URL or a stored media URL. Tens of KB: never print or send it. |
| `extensions` | Free object for other tools. Known keys: `molfar_card_type` (`narrator`, `single`, `group`, `assistant`, `other`), `molfar_soul` (the dashboard's Soul tab, `docs/SOUL.md`: leave it to that tab). `molfar_profile` (the editor's Profile tab, below). `molfar_translation` (written by Translate: `{ target, provider, at, original: { <field>: <text before the translation> } }`, used by "Restore original"; leave it alone). `talkativeness` (0..1, how readily the character speaks up in a group; missing or SillyTavern's usual 0.5 means unset, and groups then guess it from `description` + `personality`). Imported cards carry others (`world`, `fav`, `chub`…): keep them. |
| `studio` | The app's own bag, below. |

Unknown top-level fields from an imported card are kept as they are and written back.

### The `studio` bag
An imported card may have no `studio` yet; json_set creates it when you set a key inside.
| Key | What it is |
|---|---|
| `avatar` | Same image as `avatar` above. Never print it. |
| `altAvatars` | Other portraits (URLs or data URLs). |
| `linkedLorebookIds` | Lorebook ids this character uses (array). **This is how a book is linked to a character.** |
| `embeddedLorebookId` | The book that came inside an imported card, or `null`. Also in scope. |
| `depthPrompt` | `{ text, depth, role }`: a note inserted `depth` messages from the end of the chat (default 4, 0 = after the newest), as written, macros filled, `role` `system` (default), `user` or `assistant`. In a group: the speaker's in `swap`; in `append` and `narrator` that of every member whose card is in the prompt, under `[Name]`. `promptBoard.off` with `depthPrompt` leaves it out of one chat. Sent since 4.228.0; before that it was only stored. |
| `scenarioPlace` | `{ position, depth, role }`: the card sends its `scenario` to this place instead of the preset's Scenario section. `position`: `before-system`, `after-system` or `in-chat`; `depth` (0..100, default 4) counts messages from the end for `in-chat`; `role`: `system` (default), `user`, `assistant`. Absent (the default): the preset decides. With it set, the preset's Scenario section is skipped and `{{scenario}}` is empty for that request, so the text goes once, under a `[Scenario]` line. Group chats ignore it; turning the Scenario section off for a chat still turns it off. The chat's World DM scenario and a scenario variant follow the same place. |
| `descVariants`, `personalityVariants`, `scenarioVariants` | Alternate texts for the field: `[{ id, label, content }]`; a chat picks one in its own settings. |
| `versions` | Saved snapshots: `[{ id, label, savedAt, snapshot }]`. |
| `stats` | Tracked bars: `[{ id, name, initial, max, color }]`. |
| `colors` | `{ name, dialogue, bubble }` CSS colors for this character's messages. `dialogue` is the base colour of the quoted speech in the card's own replies (not in a group, where each member's colour comes from `memberSettings` or the card, and not in the player's messages); a voice named on a line paints that line in its own colour over it. |
| `voices` | `[{ name, color }]`: whom a Narrator-type card (`molfar_card_type` `narrator`) speaks as. In a chat each voice's quoted speech takes its `color` (empty = the app's palette by position). The speaker is the name that leads a paragraph before a colon (`**Aria:** "..."`), else the first name in the line outside quotes; a line naming nobody keeps the previous speaker. Dialogue after a dash (`— text`, with the author's words between two dashes) is tinted like quoted speech, and a name is also found in the other script (`Ember` = `Эмбер`). Absent or empty: one dialogue colour as before. Display only: it never reaches the prompt. Code: `src/lib/dialogue-voices.ts` (`cardVoices`, `leadVoiceIn`). |
| `expressions`, `defaultExpression`, `outfit` | Sprite images per emotion: `[{ name, url, character?, outfit?, view? }]`. `character` is the name of one of the card's `voices` (a Narrator card that plays several people; absent: the card itself, or sprites shared by everyone) and `outfit` a set of clothes (absent: `default`); `view` is how much of the character the picture shows, `portrait` (head and shoulders), `bust` (a cut between chest and knees) or `full` (the whole body), absent when not said (every sprite before views). A sprite is identified by (`character`, `outfit`, `view`, `name`), all compared without case, so `joy` can exist once per character, outfit and view. A card without these fields works as before. `studio.outfit` is the outfit worn by default (absent: `default`); a chat's own choice is `spriteOutfits` in its meta (`chats/<id>.meta.json`: `{ "<voice name>": "<outfit>" }`, key `""` for the card itself, key `"@<card id>"` for a member of a group, so each member has an outfit of its own), and it wins. Which sprite shows: the speaker's own sprites (a voice that has none uses the shared ones), inside them the wanted outfit (else `default`, else the first), inside that outfit the view, and inside that the emotion. The view depends on the place: the portrait beside a reply and the sprite windows each have their own. The chat's choice is `spriteViews` in its meta, key `#avatar` for the portrait and `#window` for the windows; a key of `spriteOutfits` there is an older choice for one character and wins in the windows. Without them the app's settings `spriteAvatarView` and `spriteWindowView` decide (`portrait`, `bust` or `full`; absent: `portrait` and `bust`). A view the outfit lacks falls to the closest framing; the outfit and the view win over the emotion. In a Narrator card's message the speaker is the voice whose `Name:` line comes last. In a CHARX the sprites are `emotion` assets named `<emotion>` (plain), `<outfit>__<emotion>` or `<character>__<outfit>__<emotion>` (double underscore; a sprite with a view has `@<view>` on its outfit part, `default@full__joy`; the importer splits the name back, since `card.json` of a CHARX does not hold `studio.expressions`). `url` is (`url` is `/v1/assets/<id>` (the engine's asset store: sprites added or imported since Roleplay 4.74.0, up to 1024 px, WebP with transparency) or a data URL (older sprites, at most 256-768 px; they move to the asset store the next time the card's sprites are edited, and an import into an engine without the store still falls back to data URLs of a shrunk size)), and the one shown by default. |
| `gallery` | `[{ id, url, type: "image" \| "video", caption }]`. `url` is `/v1/assets/<id>` (the engine's asset store; images added since Roleplay 4.43.0 and generated pictures) or a data URL (older items; they move to the asset store on the next gallery add). |
| `wardrobe` | The wardrobe base: what the character wears, in fixed slots (see "Wardrobe slots" under Chats). Same shape as a chat's copy, without `nearby`. A chat never changes it; "save to card" copies a chat's wardrobe here. Absent: the app reads the card's `Attire:` line (and its translations) into slots for display, and nothing is written until the user saves. |
| `voiceProvider`, `voiceId` | Text-to-speech voice. |
| `characterRegexIds` | Regex scripts that apply only to this character. |
| `css` | Custom CSS for this character's chat. |
| `favorite`, `folderId`, `createdAt`, `lastChatAt` | Library state: leave them alone. |

### The profile: `extensions.molfar_profile`
The editor's Profile tab: the card split into fields, modeled on Lorebary's character editor. It is
the editing form only. Every save COMPILES it into `description` and `personality`, which stay what
the prompt, presets and every export use; other clients see plain text. Empty fields never reach the
text. Every key is optional; unknown keys are kept. Code: `src/lib/profile.ts`.

    { "v": 1,
      "identity":   { "first": "", "family": "", "title": "", "occupation": "", "nicknames": [], "age": "", "birthday": "", "gender": "", "pronouns": "", "comment": "" },
      "appearance": { "face": "", "eyes": "", "hair": "", "body": "", "height": "", "weight": "", "measurements": "", "skin": "", "marks": "", "attire": "", "voice": "", "scent": "", "other": "" },
      "lists":      { "strengths": [], "flaws": [], "traits": [], "values": [], "fears": [], "wishes": [], "secrets": [], "petPeeves": [], "guiltyPleasures": [], "coreBeliefs": [] },
      "summary":    { "text": "", "on": false, "covers": { "cognition": false, "behaviors": false }, "from": "", "at": 0, "model": "" },
      "cognition":  { "livedExperience": "", "selfPerception": "", "blindSpots": "", "thinkingStyle": "" },
      "behaviors":  { "speech": "", "quirks": "", "habits": "", "motivations": "", "social": "", "underStress": "", "bodyLanguage": "", "hobbies": "" },
      "goals":      { "life": "", "shortTerm": "", "career": "", "growth": "", "relationships": "", "unfinished": "" },
      "background": { "birthplace": "", "nationality": "", "ethnicity": "", "culture": "", "socialClass": "", "location": "", "living": "", "neighborhood": "", "summary": "",
                      "affiliations": [], "circle": "", "politics": "", "religion": "" },
      "trauma":     { "experiences": [], "triggers": [], "coping": "" },
      "relationships": [ { "name": "", "relation": "", "notes": "", "rung": 0, "feel": 0, "ties": [] } ],
      "intimacy":   { "text": "", "on": false, "covers": { "closeness": false, "sexuality": false }, "from": "", "at": 0, "model": "" },
      "closeness":  { "enabled": false, "touch": "", "affection": "", "lettingIn": "", "treasures": "", "afterwards": "" },
      "sexuality":  { "enabled": false, "orientation": "", "romantic": "", "relationshipStyle": "", "libido": "", "position": "", "experience": "",
                      "turnOns": [], "turnOffs": [], "kinks": [], "boundaries": "", "notes": "" },
      "sections":   { "appearance": true, "personality": true, "cognition": false, "behaviors": true, "goals": true, "background": true, "circles": false, "trauma": false, "relationships": true, "closeness": false, "sexuality": false },
      "notes":      { "description": "", "personality": "" },
      "free": false,
      "compiled":   { "at": 0, "hash": "" },
      "cast":       [ { "identity": { "first": "" }, "appearance": {}, "lists": {}, "cognition": {}, "behaviors": {}, "goals": {}, "background": {}, "trauma": {},
                        "relationships": [], "closeness": {}, "sexuality": {}, "sections": {}, "notes": { "description": "", "personality": "" } } ] }
| Key | What it is |
|---|---|
| `identity`, `appearance`, `background`, `relationships`, `notes.description` | Compiled into `description` as labeled lines (`Eyes: grey`), in this order: identity, appearance, origin and backstory, circles (`affiliations`, `circle`, `politics`, `religion`), relationships, notes. `identity.comment` is private: never compiled. `measurements` is bust-waist-hips. |
| `lists`, `cognition`, `behaviors`, `goals`, `trauma`, `closeness`, `sexuality`, `notes.personality` | Compiled into `personality`, in this order. Lists are joined with commas. `cognition` (labels `Lived experience`, `Self-perception`, `Blind spots`, `Thinking style`) comes once, right after the lists: lived experience is concrete and local (situations handled, and what is still unfamiliar), self-perception is what the character believes about themselves, blind spots are supported differences between that belief and how they act, thinking style is what they notice and how they judge. Characters and cast members only: a persona's form neither shows nor counts it, and Structure it on a persona drops it. |
| `summary` | The Summary (Molfar.Vertep#678): the character in free prose. With `on: true` and a text in it, it is compiled as the Personality part IN PLACE of every line of `lists`; otherwise the lists are. One or the other, never both; the lists stay in the form either way, and an off `personality` section sends neither. `covers` names the sections the text holds: `cognition` then writes nothing of its own, `behaviors` only `Speech`. `next` (optional, same keys) is what the form's switches ask of the next writing when that differs from `covers`; it changes nothing in the text. `from` is a hash of the fields the text was written from (`summaryStamp`): another hash means they changed since, and the form says so. A text without `on` is kept and not sent. Every `cast` member has its own; a persona's form does not show it. Written by the Profile tab's **Write Summary** (`POST /profile/summary`, proposal in `data/profile-drafts/summary-<characterId>.json`, `summary-<characterId>-<n>.json` for the n-th cast member) or by hand. It reads the author's own text from the card's versions (`studio.versions`, the oldest one labelled `Before Structure it`), so the automatic versions (20 are kept) never push that one out. |
| `closeness` | How the character lives touch, tenderness and trust, apart from sex. Labels: `Touch`, `Affection`, `Letting someone in` (`lettingIn`), `Treasures in closeness`, `After closeness` (`afterwards`). Off until `sections.closeness` is true; `closeness.enabled` is set by Structure it when the card already states these things, so accepting its draft does not take them out of the text. Adult characters only, like `sexuality`: by the prompts, not by a check of the age. Characters and cast members only, not personas. |
| `intimacy` | The Intimacy Summary: the same shape and rules as `summary`, for `closeness` and `sexuality`. With `on: true` and a text it is compiled after `trauma` IN PLACE of the lines of every section in `covers`; a section it does not cover writes its own lines. It is sent only while every section it covers is switched on: with Sexuality off, a text that covers it is held back and the fields that are on go instead. The form's two switches start as both. Written by **Write Summary** at the bottom of the Intimacy section (`POST /profile/summary` with `part: "intimacy"`, proposal in `data/profile-drafts/intimacy-<characterId>[-<n>].json`), from filled fields only: the author's own text gives shades, never the subject. |
| Retired fields | `appearance.scent`, `behaviors.quirks`, `behaviors.habits`, `behaviors.bodyLanguage`, `behaviors.motivations`, `behaviors.underStress` (`RETIRED` in `src/lib/profile.ts`). Never deleted: a filled one is still read, compiled into the text with its old label (`Quirks: ...`, `Under stress: ...`), round-trips through the export headings and is shown in the form with a hint where it belongs now (motivations in Goals, coping under stress in the Soul's coping, the rest in Speech, Socially, Background or Notes). An empty one is hidden, and Fill empty, Structure it, Read from picture and the Creator never ask for or write one (the profile plugin's `SHAPE` leaves them out, so a model's value is dropped). Accepting a Structure it draft keeps the retired values the profile (and each cast member found again by name) already had. |
| `relationships[]` | `name`, `relation` and `notes` are compiled (`- Mira (sister): notes`). The optional `rung`, `feel` and `ties` (Molfar.Vertep#612, Roleplay 4.191.0) are the starting state of the pair between this character and `name` in a new chat; they are never compiled into the text. Since 4.192.0 the app no longer writes them: the card's Relations tab does ("Card relations", below). The Dashboard still reads them as a fallback for a pair the tab does not state. `rung` 0..6 (an index into `PAIR_RUNGS`, or its name), `feel` -100..100 (a number, or one of the words `cold` -40, `cool` -15, `neutral` 0, `warm` 25, `close` 50), `ties` a list as in `edges[].ties` (up to four, `{ type, label? }`). A persona's rows carry none of them. |
| `sections` | Section switches. An off section keeps its fields and writes nothing. Keys: `appearance`, `personality` (the `lists`), `cognition`, `behaviors`, `goals`, `background` (origin and backstory), `circles`, `trauma`, `relationships`, `closeness`, `sexuality`. A missing key: `sexuality` and `closeness` follow their own `enabled` (off by default, adult characters only), `trauma`, `circles` and `cognition` are on once one of their fields is filled, the rest are on. |
| `notes` | Text that fits no field; it follows the fields. Starting a profile moves the card's old text here, so nothing changes until fields are filled. |
| `free` | Free write: the profile is kept but no longer writes the card. |
| `cast` | More characters on the same card (a narrator card that describes several people). Each member has the same keys as the profile itself, except `free`, `compiled`, `v` and `cast`. The profile's own fields are the first character. With a member that writes something, both texts are written in parts: `### <name>` and that character's lines, the first character first, then each member in order. The profile's own `notes` come after all parts as shared text; a member's `notes` stay inside its part. The name is `title first family`, else the first nickname, else `Character <n>`. A member that writes nothing is skipped; with no such member, the text is the same as without `cast`. Structure it on a card that describes several named characters files the first as the profile and the rest as `cast` (the draft in `profile-drafts/<id>.json` has `cast`); it is offered while every member is still blank. Fill empty works on any character: a member is found in the text by the name in its Identity (the draft carries `member`, its place in `cast`, 1 = the first); Read from picture fills the first character only. |
| `compiled` | When the profile last wrote the card and an FNV-1a hash of `description` + `personality` as written. A different hash means the text was edited by hand; the tab then offers to keep the additions, rewrite, or switch to Free write. |

**Section headings in exports.** The live `description` and `personality` are the plain compiled text above.
When a card is exported (PNG, CHARX, JSON) with "Mark the profile sections" on (the default, kept per browser),
the exported text gets a heading before each section's lines, so another client shows where a line comes from:
`description`: `## Identity`, `## Appearance`, `## Background`, `## Circles`, `## Relationships`, `## Notes`;
`personality`: `## Personality`, `## Cognition`, `## Behaviors`, `## Goals`, `## Trauma`, `## Intimacy` (the prose), `## Closeness`, `## Sexuality`, `## Notes`. A section that writes
nothing has no heading. With a `cast`, each `### <name>` part keeps its place and has `####` headings inside, and the
shared notes come last under `## Notes`. The exported card still carries `extensions.molfar_profile`. A card with
Free write, or whose text was edited by hand after the profile wrote it, is exported as it is. Taking the heading
lines out gives exactly the plain text. On load, a card whose text carries these headings loses them: with the
profile on the card when the text without them is what the profile wrote (the hash in `compiled`); without the
profile, when the lines read back into a profile that compiles to exactly the same text (a line no field owns, text
before the first heading or a cast stops it, and the card is left as it came). Code: `compileProfileMarked`,
`adoptMarkedSections` in `src/lib/profile.ts`.

**The model for a card's tasks.** Not part of the card: `characters/<id>/card-tasks.json`
(`{ "model": "<ref>", "visionModel": "<ref>" | "none" | "settings", "maxInput": <tokens>, "maxOutput": <tokens> }`, every key optional; the file is absent when
the card has no choice of its own). It is read and written by the profile plugin (`GET/PUT /profile/card-tasks`)
and saved by the editor's Save changes. `visionModel` is the model that reads this card's portrait: `none` = Fill empty does not send the portrait (Read from picture still reads, with the engine's Vision model), `settings` = the engine's Vision model on purpose, a ref = that model; absent = the choice an older build kept in the browser (`rp.profile.visionModel`), else the Vision model. Structure it, Fill empty and the Soul rating run on: the model in the
request (an unsaved pick) -> the card's `model` -> the app-wide `ui.cardTasks.model` in `settings.json` (Models,
Character writing) -> the app-wide helper model `ui.helperModel` (Models, Helpers (all), #570) -> the Dashboard's `sensorModel` -> the app's default `model` (the automatic Soul rating of a chat's characters,
`soulModel` in the relations plugin, also tries the chat's own model between `sensorModel` and the default; Rate now has no chat). The editor sends the model's real limits
with a request (`limits: { inputChars, outputTokens }`); a card longer than `inputChars` is read in parts
(`/profile/structure` with `part`, answers `{ part, parts, done }`) and the parts' proposals are merged into one draft. Fill empty is one call: on a card longer than `inputChars` it sends the pieces that matter for the fields it asks (sections that write Personality: lists, cognition, behaviors, goals, trauma, sexuality read the Personality text first; the others the Description; a request for both takes pieces from each) and the draft carries `read: { used, total }`, the characters of Description and Personality sent and held.

**The card's long memory.** Not part of the card either: `characters/<id>/memory.json`, written by the Litopys
plugin (`GET/PUT/DELETE /litopys/card-memory`) and edited in the card's Memory tab; it is never in `card.json` or in
an export. Since #492 it holds the card's habits (below) and nothing else that is used: the card keeps no stories.
Before that it also held stories, snapshots of chats the user imported: `{ "v": 1, "next": <n>, "sources": [ { "id":
"s1", "chatId", "title", "importedAt", "on": true, "canon": "main"|"separate", "arc": "<a short summary>", "facts":
[{ "text", "subject" }], "notes": [{ "who", "how", "text" }], "said": [{ "who", "text", "kind" }] } ], "inject": {
"enabled": true, "maxTokens": 400, "habitsMaxTokens": 250 } }`. The `sources` already in a file stay as they are: they
are read back and written unchanged when a habit is saved, but nothing sends them to a prompt, reports them as carried or
shows them, and no route reads, edits or removes one (`PUT /litopys/card-memory` with `source` and `DELETE ...&sourceId=`
answer 400 "a card keeps no stories"; `POST /litopys/card-memory/preview` and `/import` are gone, and
`POST /litopys/memory/preview` and `/import` answer 400 for `kind: "card"`). The view `GET /litopys/card-memory` answers
`{ kind: "card", cardId, memory, habitsTokens, habitsBudget }`. `inject.enabled` and `inject.maxTokens` are kept for the
file's shape and are not used for a card. Keys the app does not know are kept when it saves the file. The story summary
job (`POST /litopys/story-summary { chatId, op: "start"|"cancel" }`, a job on the chat's record in
`litopys/chats/<chatId>.json`: `storySummary: { state: "working"|"done"|"failed", at, sig, text?, model?, error? }`; `sig`
is the record it was written from, so the preview says `stale` once a chapter changed; its prompt is `summary` in the
Litopys config) now serves the import dialog of a persona's or a world's memory only. The prompt `cardMemory` of the
Litopys config (the sentence after "character memory") is gone with the part it worded; an old `cardMemory` key in
`litopys/config.json` is ignored.

**The card's habits** (#106; called skills until Roleplay 4.67.0, and files with the old keys `skills`, `nextSkill`,
`inject.skillsMaxTokens` are still read and are written back with the new ones) are in the same file, key `habits`: short rule blocks for how the character acts (not
abilities): `{ "id": "k1", "name": "<up to 80 characters>", "rule": "<1 to 6 lines, one per \n>", "when": "<optional,
one line>", "on": true, "origin": "user"|"molfar"|"story", "state": "accepted"|"proposed", "from": { "chatId",
"title", "at" } }` (`from` only when a story or a chat gave it; the title is a copy, the chat may be gone). At most 30;
the counter `nextHabit` keeps ids from being reused; `inject.habitsMaxTokens` (50 to 800, default 250) is their room.
A `proposed` habit (written by Molfar or proposed from a story) waits in the Memory tab for the user's yes and is
never injected before it; an accepted habit that is `on` is. Routes: `PUT /litopys/card-memory` with `habit: {
name, rule, when? }` (add), `{ id, name?, rule?, when?, on?, state?: "accepted" }` (change or confirm) and
`DELETE ...?cardId=&habitId=`. In a reply the Litopys plugin builds one more part, "Litopys · character habits"
(own Prompt board switch `plugin:cardhabits`), after the backstory: the card's habits that are on and
accepted, in the order of the file, until the room is spent; a habit whose every sentence the card's own text or a
line already in the prompt says is left out, and a memory fact that only repeats a habit's rule is left out of the
memory part. The text depends only on the file and the card, so it does not move between replies. A habit needs
no imported story and no Litopys record.

**Habits earned in a chat.** Litopys also watches for them: when it writes a scene's chapter it may report a habit a
character clearly showed (most scenes give none). They are kept in the chat's own record,
`litopys/chats/<chatId>.json`, key `habits` (counter `counters.habit`): `{ "id": "k1", "who": "<character>", "name",
"rule", "when", "status": "proposed"|"active"|"rejected", "on": true, "seen": <chapters>, "chapters": ["c1", ...],
"evidence": [{ "text", "chapter" }] (the last three), "origin": "chapter", "earnedAt", "kept": { "cardId", "at" } }`.
A first sighting is a `proposed` candidate; seen in `habitsEarnAfter` different chapters (Litopys setting, default 2,
1 to 5; `habits: false` stops the watching) it becomes `active` and then acts in this chat at once, in the same
"Litopys · character habits" part (after the card's own habits; one the card already keeps is not said twice). The
user can accept it early, switch it off, edit it, reject it (a tombstone: it does not come back) or keep it on the
card (`POST /litopys/habits { chatId, id, op: "on"|"accept"|"reject"|"edit"|"keep" }`), which copies it into
`characters/<id>/memory.json` as an accepted habit with `origin: "story"` and `from`. A candidate never acts. The
activity log notes "habit.seen" and "habit.earn". Not for the user's character, not for what the card says; at most
two new candidates a chapter and twelve live ones a chat. A rule that restates the card is dropped (`repeatsSource`, `repeatsCardText`: close by Dice, mostly contained in one sentence, or every line of it on the card); the worker is shown the card's accepted habits as "Already on the card", and `worker.habits` of the chat file says how many it offered, kept, dropped as a repeat and dropped for the limit.

**The living portrait: how the character changed (growth, Molfar.Vertep#396).** What the story did to a character, written as
BLOCKS like the card's own text and named by the Profile tab's sections, apart from the habits (rules for how they act) and from
`memory.json` (which Litopys owns): `characters/<id>/growth.json`, written only by the agents plugin, edited in the card's Memory
tab (`GET|PUT /agents/growth`), never in `card.json` or an export. Shape: `{ "v": 3, "next": <n>, "entries": [ { "id": "g1",
"section": "background"|"relationships"|"personality"|"cognition"|"behaviors"|"goals"|"trauma"|"closeness"|"sexuality"|"other", "kind": "changed"|"except"|"added", "toward": "<only on except: one person, up to 60>",
"title": "<optional, up to 80>", "text": "<up to 1200 characters>", "basis": "<optional, up to 500: what it replaces, in words the card does not have>", "quote": "<optional, up to 500: the card's own sentences it replaces>", "list": "<optional: the label of the list line the quote is items of, like Flaws>", "former": [ { "quote", "list"? } ], "over": "<id>", "cut": false, "prev":
["<older text>", ...], "revises": "<id>", "on": true, "state": "proposed"|"accepted", "origin": "agent"|"user", "agent": "<agent
id>", "runKey": "<message id>#<swipe>", "from": { "chatId", "title", "at" }, "scope": "story", "chats": ["<chatId>"], "skip": ["<chatId>"], "at": <ms> } ], "inject": { "enabled": true,
"maxTokens": 1500 } }`. A "changed" block says how that part of the character is NOW (it updates what the card says), an "except" block holds only with one person (`toward`) while the card stays true with everyone else, an "added"
block is something that came out in the story (a relationship, a secret, a skill, the past). Identity (name, age) and appearance
are not sections on purpose, they hardly ever change; a rare scar is an `other` block. `cognition` is the Profile's Cognition (lived experience, self-perception, blind spots, thinking style, compiled into Personality) and sits right after `personality`: a character who only recognises or admits a trait they already had gets ONE `cognition` block and no rewrite of `personality` or `behaviors`. The proposers (the recipe `character-growth` from 2.4.0 and the hand button) sort before they write: the mood of one scene is Dashboard state, what happened, was said or came out (and who learned it, `knownBy`) is story memory, and when another character learns something about the character that changes what that other person knows, not the character; only a lasting change in the character themself is a block. A v1 file (`was`, `now`) is read as one
`changed` block of `other` with the text "Was: ... Now: ...". At most 200 entries. `declined` (optional, newest 20) lists the proposals the user dismissed: `{ "text", "section", "of"?, "scope"?: "story", "from"?: { "chatId" }, "at" }`. Dismissing a `proposed` block adds one (removing an accepted block does not); a story-bound note holds in that chat and the chats that continue it. The next run is told about the newest 8 ("The user DECLINED these proposals") and a proposal with the same text (case and spacing ignored) and character is refused as "declined before". A file without it reads as an empty list. `inject.maxTokens` is the user's room, 100 to 8000
(default 1500); over it the newest accepted blocks stay (one that does not fit is skipped, a smaller older one may still go in).
`inject.remind` (boolean, default false) repeats the two newest live blocks (500 characters each) at the end of the prompt, in the last user
message, behind a line that says they win over the card (the stronger override; counted in `insertCeiling`). `POST /agents/growth/update`
`{ cardId, chatId }` is the hand button: one model call (two passes, like a trial) over the card, the existing blocks and the last 40
messages of a solo chat of this card, proposing up to 4 blocks (agent id `hand`) with the same rules as `write.growth`; it answers the
`GET` shape plus `added`, `refused`, `model`. The `GET` answer also carries `text`, the part as the prompt gets it.
What a block costs and replaces: the answer carries `cost` (`{ <block id>: tokens }`, the block's share of the room: its text, its heading and framing), `left` (ids of accepted blocks that are on and not sent) and `cites` (`{ <block id>: { field: "description"|"personality"|"scenario", before, quote, after, tokens } }`, where the card says the block's `quote` now). `quote` exists only on a "changed" block and only as text found in those card fields (any spacing, either shape of quote marks; at least 12 characters), widened to whole sentences or lines. In a list line of a Profile card ("Flaws: a, b, c", the labels of `LIST_LINES`) the unit is the item, of any length: the entry then keeps `list` (the label), only its items leave the line, and the line itself leaves when none is left; items are read from `extensions.molfar_profile.lists` when the card has them (an item may hold a comma), else split at commas. A short item two list lines have is found only with its label in front ("Values: kind"). A name in the needle matches the card's {{user}} or {{char}}. A quote with no `list` that is a whole list line (written before 4.205.0) still takes the line. An "except" block has no `quote` and cuts nothing: the card's line it is an exception to is kept as `basis`; its heading in the prompt is "## Personality (only with <toward>)"; with no `toward` from the model it is the user's character of the chat; it revises only an "except" block with the same `toward`. `quote` comes from `write.growth`'s `basis` or the hand button's when the card says it (the hand button and `locate` read up to 24000 characters of the card, `cardForHelper`: a card longer than the room gives the personality at least half of it, so a long description never pushes it out), from the user's "Replaces" on `add` / `edit`, or from `POST /agents/growth/locate` `{ cardId, id, forChat? }` (one model call, answers the `GET` shape plus `found`). A quote the card no longer has stays stored with no `cite`. While an accepted, on, quoting block is sent in the growth part, its quote (with {{user}} and {{char}} filled too) is taken out of the system messages of the reply request, and out of a whole card field (80 characters or more) that a preset sends as a user or assistant message, never out of the chat history; `PUT { op: "cut", id, cut: false }` keeps it in. A proposal whose `basis` is the text of an accepted block, or the same sentence of the card, revises that block whatever the section (in a Summary only the quoted sentence of its text is replaced); one with another `scope` gets `over` instead. Else a proposal whose title matches an accepted block of the same section, character, scope and chat `revises` it whatever the kind; otherwise a "changed" block revises the section's newest "changed" block unless the two quote different sentences.
A card that sends a Summary (`molfar_profile.summary.on`, also a cast member's; found as text in `personality`, so a Summary that is off or not compiled does not count): a "changed" block whose `quote` lies inside it, with no `list` and not `cut: false`, stands IN the prose (`growthSwaps`). In a reply its text takes the sentence's place and it is not in the separate part; it takes nothing of `inject.maxTokens`, and `insertCeiling` reserves what it adds, or the whole separate part when that is more. When the request does not have the sentence (a preset or a card variant with other words) the block goes into the separate part as on any other card. Two blocks on one sentence stand one after the other, the older first. The hand button and an agent's `card` source read the card as that story has it (`cardInStory`), and the `growth` source marks such blocks "(already in the card's text)". The `GET` answer then carries `summary`: `{ people: [ { name, pieces: [ { text, was?, ids? } ] } ], count, tokens }` (a row for each character with a changed sentence; `was` = what a piece replaced; `tokens` = what the changes add or save), `placed` (ids that stand in the prose) and `summary: true` on a cite inside it.
`former` (up to 3) are sentences the block quoted before its present `quote`: when the card says one of them again and not the present one, that one counts (`quotedNow`), so switching lists and Summary back and forth needs no search. `POST /agents/growth/locate` `{ cardId, all: true, forChat? }` looks in one model call for the sentence of every block that lost it (up to 30), and answers `found` and `asked` as numbers.
`over` is the id of a block that also acts in other chats and says the same sentence: where the block with `over` acts, the other is not sent (`growthLive`; `anew` in the `GET` answer), and everywhere else it stays.

In a group chat (`groups/<id>.json`, `memberIds`; the chat's `turns.generationMode` wins over the group's, "swap" when neither says): "swap" carries only the speaker's part (`ctx.turn.speakerId`; none when nobody speaks), "append" and "narrator" carry every member that has live blocks under one shared room, the biggest `inject.maxTokens` among them, shared out member by member (what one leaves over goes to the next); a member's own switch and the chat's `plugin:cardgrowth` switch still apply. `insertCeiling` reserves every member's part for "append" and "narrator" and the biggest single part for "swap". `write.growth` has an optional input `who` (a member's name, case does not matter): in a group chat it picks the member whose file gets the block, a missing or unknown name refuses the block; the hand button sends the name of the card it is on. A reminder in a group repeats the two newest blocks across the members that turned it on.
A card that voices several characters (#450: two or more souls in `extensions.molfar_soul.characters`, or one soul on a `narrator` card; none for a card that is one character) keeps a portrait of each: an entry has `of` (the soul's name as the card spells it, up to 60), none = the card as a whole (every entry written before). `GET /agents/growth` then also answers `cast: [names]`; `add` and `edit` take `of` (a name or an alias, case does not matter; another name, or any name on a plain card, is a 400; an empty `of` on `edit` removes it). A block revises only an accepted block with the same `of`. The part in the prompt starts "How the characters of <card> have changed..." and has one `# <name>` heading per character, the card's own blocks first; with no entry named it is the old text. `write.growth`'s `who` names the character (or, in a group chat, a member, or a character a member's card voices); a missing name is taken from the block's text when exactly one character is named in it (a whole word, a name or an alias), else the block is refused and the reason is in the run log. The Input source `growth` starts with a line that lists the cast.
Where a block acts (#450): with no `scope` it goes into every chat of the card (every block written before, and every block the user writes without a chat). `scope: "story"` (the blocks an agent or the hand button writes; only with a `from.chatId`) binds it to its story: it acts in the chat it came from, in the chats that continue it (`litopys/links.json`, `{ child: { from } }`, the chats further down the chain, not the earlier ones), and in the chats listed in `chats` (up to 60, the user chose them); `skip` (up to 60) lists chats where the block is off whatever the scope says. `GET /agents/growth?cardId=&chatId=` answers for that chat: `tokens`, `text` and `reach` (`{ <block id>: "card"|"source"|"continues"|"chosen"|"skipped"|"none" }`) are what that chat is sent and why; every story block also carries a computed `continues` (the chat ids that continue it). `PUT` ops: `add` takes an optional `scope: "story"` with `chatId` (a chat of this card, alone or in a group it is in; anything else is a 400): the user's block gets `from: { chatId, title, at }` and acts in that story (Molfar.Vertep#542); `{ op: "scope", id, scope: "card"|"story" }` (a block with no `from.chatId` cannot be a story block: 400; going back to `card` drops `chats`) and `{ op: "chat", id, chatId, apply: true|false }` (switches the block on or off in one chat: on a story block it adds the chat to `chats`, or clears its `skip`; off removes it from `chats` or adds it to `skip`); with `forChat` in the body the answer is about that chat. A proposal revises only an accepted block that has the same `scope`, is switched on and acts in the proposal's chat (a block the user switched off is left as it is: accepting a revision into it would change nothing in any prompt). The prompt part is built from the blocks that act in the chat being sent (`growthPart`, also in `insertCeiling`). v3 (Molfar.Vertep#540): reading a file older than v3 gives an agent's block (`origin: "agent"`) that has a `from.chatId` and no `scope` the scope `story` when `chats/<that id>.meta.json` exists (a block from a deleted chat stays card-wide); the next write saves the file as v3, and a v3 file is never bound again, because `{ op: "scope", scope: "card" }` removes `scope`. The Input source `growth` and the hand button's "what is already written" list only the blocks that act in their chat, and "a text already in the file" is checked against those blocks too. The Memory tab's Chat picker reads the file with `?chatId=` and sends `forChat` with every `PUT`.
An agent's `write.growth` card adds `proposed` blocks (at most 2 a run, a solo chat only; a text already in the file is not added
twice; a re-run of the same reply replaces that agent's still-proposed blocks of it). A proposal that updates an accepted
block (same title, or "changed" about a section that already has a "changed" block; see "What a block costs and replaces") carries
`revises` (its id): accepting it replaces that block's text and moves the old
text to `prev` (3 kept), and `revert` brings it back. What a proposal replaces is worked out again when it is accepted
(`growthTarget`): the block it was linked to, else, for a "changed" one, the accepted block that by now stands for the same `quote`,
so proposals that waited together end up as one block; two blocks of one run (`runKey`) on one sentence stay two, and "added" is never
paired. A `basis` that is the text of a waiting proposal links to that proposal (`revises` may hold the id of a proposal; its `quote` is
taken over). The `GET` answer gives every proposal the `revises` or `over` it would be accepted by. `PUT { op: "replace", id, target }`
puts a proposal in the place of an accepted block the user picked (same `of`, on, acting in that story; a card-wide block gives `over`);
without `target` it goes beside the others and keeps `beside: true` until it is accepted. Editing a proposal's kind to "added" drops its link. Nothing is put in a prompt before the user accepts it. In a reply the
agents plugin adds one part "Agents · character growth" at the end of the leading system block, after the card's sections and the
persona: "How <name> has changed and what has come out over the story so far. Where this differs from the character description and
personality above, this is more recent and wins.", then `## Personality (now)` and so on in the Profile's section order (the
"changed" blocks of a section together, each "added" block under its own title). The card's own text stays in the prompt: a
Profile card's `description` and `personality` are compiled text without section headings, so a section cannot be cut out of
them reliably. Own Prompt board switch `plugin:cardgrowth`; the plugin's `insertCeiling` counts the part. The card is never edited,
so a card with a Profile (whose `description` and `personality` are rebuilt on save) keeps its portrait.

**What each character remembers of a scene (#99).** A chapter in `litopys/chats/<chatId>.json` may carry `views`:
`[{ "who": "<name as the scene spells it>", "text": "<1-2 sentences, first person, at most 300 characters>" }]`, at most 8, one per
name. The chapter worker writes them in the same call as the chapter, only when the scene has at least one named character
besides the player (a 1:1 scene counts, since the character journal) (Litopys setting `recollections`, default on; the player's name, "Narrator" and a narrator group's own
name never count), and only what that character saw, heard or was told, how it left them feeling and what they want or mean to do now because of it. Each one is at most `recollectChars` characters (Litopys setting, default 300, 150 to 1000): the worker is told the number, and a longer text is cut after its last whole sentence (else at a word), never in the middle of a word. `POST /litopys/chapters { chatId, op: "edit", id, views }`
replaces them (an empty list removes them; a views-only edit does not mark the chapter `edited`). A reply carries the
recollections of the scenes that have left the prompt, newest first within `recollectBudget` tokens (Litopys setting, default 300,
100 to 1500), whole scenes only: the speaking card's own, or everyone's it voices (a group in narrator mode, a narrator card).
The newest of those scenes rides right before the player's message ("Litopys · latest recollection", after "who knows what");
the older ones sit above the history ("Litopys · recollections"). Both are muted by the Prompt board key `plugin:recollections`
and listed together as `recollections { scenes, who, tokens, text }` in `GET /litopys/carries`.

**Who witnessed a scene (#184).** A chapter may carry `cast`: `["<name as the scene spells it>", ...]`, at most 12, the named characters of the scene besides the player (the same list the recollections use, kept even when there are fewer than two). The chapter worker writes it; a chapter without it (older, hand-made, or a scene with nobody named) is visible to every reply. A reply spoken by one character leaves out a chapter whose cast does not include that character (and an arc that holds such a chapter; its witnessed chapters ride alone), in the story insert and in the backstory of a continued chat. A reply that voices several characters (a narrator, a group in narrator mode) gets every chapter. Facts have their own `knownBy`: a fact whose `knownBy` is missing or unusable is written with the scene's cast instead of `"all"`. `GET /litopys/chat?chatId=` lists `cast` on each chapter.

**Names go through the entity registry.** When a chapter is written, a fact's `subject`, its `knownBy` names, the chapter's `cast` and the `views` names are resolved through the chat's registry (`registry/<chatId>.json`, read; seeded from the chat's cards and persona if it is missing): the user's names become the user's name as the chat knows it (`meta.userName`), a person becomes the Dashboard's display name for it (`personIds`), else the registry name; `world`, `all` and a name nobody answers to stay as written. Litopys never adds a person to the registry. When a reply is built, `knownBy`, `subject` and the present names are compared the same way, so `Seraphina` in `knownBy` counts for `Queen Seraphina`.

**Word-for-word recall (#184 step 8, #264).** Config keys (`litopys/config.json`): `verbatim` (`true` default since 4.101.0; only an explicit `false` turns it off) and `verbatimBudget` (tokens, 150 to 1200, default 400), `verbatimMeaning` (`false` default, the scene's vector may also open an old chapter) and `verbatimMeaningZ` (2 to 8, default 4, hand-edited). When on, a chat that continues earlier chats (`litopys/links.json`, the whole chain, up to 40) may carry one or two passages of the ORIGINAL messages of those chats, in a part labelled "Litopys · earlier, word for word" (board key `plugin:verbatim`) above the facts. The passages come from a per-chat index that keeps no text (v3, Molfar.Vertep#539): `litopys/recall/<chatId>.json` = `{ v: 3, rev, sig, built, n, z, title, cut?, p }` (`rev` is the chat's Litopys record `rev` when it was made; `sig` the chat's text when it was made, its closed parts with their revs and the size of its tail, `"1:3,2:1|48211"`; `n` the chunk count; `z` the size the chunks were cut at; `cut` how many chunks past the cap were left out, absent when none; `p` the rare stems, `{ "<stem>": [chunk index] }`, a stem kept when it is in at most a tenth of the chunks and at most six) and `litopys/recall/<chatId>.q.json` = `{ v: 3, built, q: [{ a, b, o?, e?, h, c?, k? }] }` (written first; a reader uses it only when its `built` is the head's). A chunk is about 700 to 2000 characters of "Name: text" lines: `a` and `b` its first and last message id, `o` the first piece of `a` when it starts inside a long message (a message longer than `z` is cut at sentence ends), `e` the end piece of `b` when it stops inside one, `h` the FNV-1a of its text, `c` the `cast` of the chapter it lies in, `k` that chapter's id. A chunk never crosses a chapter or a closed part of the chat (`chats/<id>.parts/`). A reply reads a picked chunk's text from the chat through the chat store, so it reads the one part the chunk lies in (a short chat: its one file); a chunk whose text no longer has hash `h` (its messages were edited) is left out. At most 12000 chunks a chat; a chat too long for that at 700 characters is cut again in bigger chunks, up to 2000. The index of v2 kept the text in `litopys/recall/<chatId>.t.json` = `{ v: 2, chunks: [{ t, a, b, c?, k? }] }` and at most 2400 chunks; a v2 index still answers until the tick rebuilds it as v3, which removes the `.t.json`. The index is built when a chat gets a successor (`POST /litopys/links` with a new link, the moment the earlier chat goes to the Archive; skipped with `verbatim: false`), else by the tick (one chat a tick, also for links made earlier), else on the first reply that needs it; the tick refreshes it when the record's `rev` changes, when `sig` does (a part was rewritten, the tail changed), or when it is of an older version. A chat with nothing to index (empty, or too big for a file) leaves `litopys/recall/<chatId>.none.json` = `{ v: 3, rev, sig }` so it is not tried again until its `rev` or text changes; a build writes the same marker with `trying: true` before it starts and removes it when it is done, so a build that runs out of the call's time is not tried on every tick. A marker of an older version is tried again once. All of it is deleted with the chat. A chunk is let in when the chance of sharing that many of the scan's rare stems by luck is below 0.3% (a Poisson tail times the chunk count); two to three words that appear once are enough, a long scan or a big chat asks for more. The newest reply's insert file (`litopys/insert/<chatId>.json`) keeps `verbatim: { tokens, chunks, chats, rows: [{ c, i, t, a, b, w, n, z?, x }] }` and `GET /litopys/trace` returns `trace.verbatim: [{ chat, title, words, text, meaning? }]` for it. **Door B (meaning).** With `verbatimMeaning` on and the engine's scene vector present (`ctx.turn.scanVec`, `scanModel`), the chapters of the nearest 12 earlier chats that have a vector of that model in `.cache/litopys/vectors/<chatId>.json` (a vector whose `hash` no longer matches the chapter text, or of another model, is skipped) form a pool; a chapter whose cosine is at least `verbatimMeaningZ` deviations above the pool's mean (a pool under 4 opens nothing) is open, at most two. In an open chapter the passage (the chunk with `k` = the chapter id) that shares the most of the scan's rare stems is added with `w: 0` and `z`, after the passages the words found; a chapter with no shared rare stem adds nothing. When several of its passages share a rare stem and every one of them has a vector of the scene's model in `.cache/litopys/recall-vectors/<chatId>.json` (`{ "<chunk hash h>": { vector, m } }`, split in `.pN` files as the chapter vectors are; device-local, not synced), the one with the highest cosine to the scene is added instead, and the row carries `cos` and `of` (how many were compared; `GET /litopys/trace` gives `closest: { of, cos }`). Otherwise the reply asks for the vectors of that chapter's passages that lack one: `litopys/embed-want/rv_<chatId>.json` = `{ more, at, batch, hs: [chunk hash], asked }` (at most 64, one request a chat, not while the last embeddings call is failing); the tick sends their texts (engine key `lit_rv_<chatId>`) and keeps what comes back. A rebuild of the index drops the vectors of chunks that are gone. The scene still needs three stems of its own, as for words. The index is `v: 2` since door B (`k` is new); an older one is made again by the tick. The Fired log (`litopys/fired/<chatId>.json`) keeps `verbatim: { n, at, chunks, chats, tokens }` (replies that carried a passage, the reply count at the last one, and what the last one held); `GET /litopys/fired` returns it in `log.verbatim`.

**Groups (#184 P7).** An entry of a fact's `knownBy` may be a group token: `group:` and the slug of the group's name (lower case; letters and digits, other runs become one dash; `Guild of Ravens` is `group:guild-of-ravens`). It means every member of the group. A group exists when a card tag reads `group: <Name>` or `faction: <Name>` (that card's characters are members; no other tag is a group), or when a World DM record of kind `group` or `place` has `members` (below); one name is one group wherever it is written. Code: `groupToken`, `chatGroups`, `groupLabel` (Litopys); the chat's groups ride on its canon (`litCanon(...).groups`), so a caller that has the canon has the groups. Read by the speaker filter, the narrator's brief, the backstory and the worker's Known facts; the worker also gets a "Groups here" list when a member is in the scene and may write a token, and a token that is not one of the chat's groups is dropped from its answer. The facts route turns a typed `group: Guild of Ravens` into the token. A snapshot book copies the member names when it is saved (at most 40) and keeps a token no group answers to, so that passage stays hidden. The Dashboard's leak check skips facts told to a group; card, persona and world memory take facts known to all only. A chat that continues another reads the groups of its own cards and world.

**Turning points (#288).** Events the story turns on (a betrayal, a death, a vow kept or broken, a secret coming out). Their own list `turns` in `litopys/chats/<chatId>.json` (counter `counters.turn`, ids `t1`, `t2`, ...), never `facts`, so fact ranking, merging and compression do not touch them. An item: `{ id, text, chapterId, cast, knownBy, stances, origin, at, updatedAt, edited?, overriddenBy?, overriddenAt?, overrides?, pending? }`. `text` is 2-4 sentences, at most 450 characters, kept almost word for word. `knownBy` is `"all"` or a list of names/group tokens, as for a fact (a character who did not witness it and was not told does not get it); the worker writes the scene's witnesses. `untrue`, `liar`, `believers` (optional) mark a turning point that retells a lie told in front of others in the scene (#184 P4: the code compares its text with the scene's lies, `sceneLies`): the listeners in `believers` read it as plain in their own reply, everyone else reads it with "(untrue: Bram believes it, told by Ada)"; `POST /litopys/turns { op: "edit", id, untrue: false }` says it was not a lie. A lie that is exposed later does not change the turning point by itself: a later turning point undoes it, or the user edits it. `stances` is `{ "<name>": "<one line, at most 120 characters>" }`, at most 6: how each character it touched feels about it now. `origin`: `chapter` (the worker), `mark` (the reader marked the scene or a chapter), `user`. `overriddenBy` names the later turning point that undid it (the earlier one stays; `overrides` is the back pointer); a rebuilt chapter makes its own `chapter`/`mark` turning point again and leaves `user` and `edited` ones. `pending` holds what the worker wanted to change in a turning point the user wrote or edited and did not apply: `{ kind: "override", by: "<turn id>", reason, at }` or `{ kind: "stance", who, line, reason, at }`; answered with `POST /litopys/turns { op: "resolve", id, kind, by | who, accept }`. **Where they come from, no extra call:** the chapter worker's reply may carry `turns: [{ "op": "add", "text", "stances": [{ "who", "line" }], "undoes"?: "t1" }, { "op": "stance", "id": "t1", "who", "line" }]` (one `add` at most; a single `turn` object is read as an add; Litopys setting `turns`, default true, a hand-edited key); a scene the reader marked always gets one (the chapter's own words stand in when the model gave none); a Dashboard `said` line of strength 3 now carries `hinge: true` and is shown to the worker as a candidate. The worker is shown the turning points the scene's people know (`Known turning points`). **Routes:** `POST /litopys/turns { chatId, op }` with `add` (`text`, `stances?`, `knownBy?`), `mark` (`chapterId`; a chapter marks once), `edit` (`id`, `text?`, `knownBy?`, `stances?`; marks it `edited`), `remove` (what it undid is active again), `undo` (`id`, `by` = the later one; no `by` puts it back), `resolve`; `GET /litopys/chat?chatId=` lists `turns`. A fork brings the turning points of the chapters it copies. **In the prompt:** each chat of the backstory chain shows its turning points under "Turning points:" (newest first, at most half of that chat's room, `turnsShown` active ones across the whole chain (Litopys setting, 3 to 30, default 12; the far part takes two thirds of them at most); one the later events undid reads `... (later undone: <the later one>)` in the near tier and is left out of the far tier; a stance line shows only for a character who is here). Reading code: `turnsFor`, `turnLine`, `applyTurns`, `turnRoute` in the Litopys plugin.

**The far tier of a long backstory (#288).** The backstory reads the nearest three earlier chats of the chain whole (`CHAIN_MAX`, unchanged). Every older chat (up to 40 back) goes into one condensed part placed before them: its header says "far: chats 1-2 of this story, condensed" (chat 1 is the oldest of the chain), then the turning points (up to 8), the pinned and key facts, and one line per fresh arc (a chapter no arc holds gets a line of its own), at most 240 characters a line. No model call. Its share is Litopys setting `farShare` (percent of `linkBudget`, 5 to 40, default 18; Library > Litopys settings > "In the prompt"), taken before the near shares; what it does not use goes to the near chats. When it is short, the oldest chats are cut first and the turning points last. The speaker filter is the near part's (`knownBy`, chapter `cast`). The insert file `litopys/insert/<chatId>.json` gets `backstory.far { chats, first, last, tokens, turns, facts, units }`, and `GET /litopys/carries` answers the far part as `backstoryFar { chats, first, last, tokens, turns, facts, units, text }` apart from `backstory` (the near chats; `null` when only the far part exists). **Cache:** each finished chat is read as a small digest `litopys/far/<chatId>.json` (`{ v, chatId, rev, units, facts, turns }`, all of the chat's, filtered by who speaks only when read); `saveChatFile` deletes it whenever that chat's record is saved, so it is made again only after a change, and `pruneOrphans` removes it with the chat. Card memory's chain rule still stops at three links; the Data Bank's follows the whole chain (up to 40), so a snapshot book saved for an old chat reaches the whole story after it.

**Recall scoring (#99).** Which facts and chapters go into the Litopys insert when they do not all fit is ranked by the words of
the last messages (`rankFacts`, `rankChapters`). Besides a rare word counting by how few facts have it, a name found in the text
(a capitalised word that does not open a sentence, a fact's `subject` or who knows it) weighs 1.6 times more, two content words in a
row that the last messages also have in a row add half of their weights again, and a word that many of the chat's newest 200
messages use weighs `1 / (1 + 3 * share)` of what it would (only once the chat has 20 messages). Config key `recallScoring`:
`"phrases"` (default) or `"words"` for the old rule; it has no setting in the app and is kept when the settings page saves.

**One answer at a time (#694).** A fact may carry `slot`, the question it answers when only one answer can hold: `home`, `job: <place>`,
`rank: <group>`, `owner: <thing>`, `leader: <group>`, `state: <part or thing>`, `bond: <name>`; anything else is dropped (`slotOf`). The
chapter model writes it (config key `slots`, default `true`, no setting in the app). A new fact with the same question (`slotKeyOf`: by
word stems; `owner` and `leader` whoever the subject is, a bond from either side, the others by subject) gets `replaces: "<fact id>"`,
unless the older one is told later in the story or in the same scene. When everyone who knew the old fact knows the new one, a `retire`
proposal with `by: "<new fact id>"` goes the way of every other proposal; otherwise the old one stays `active` for those who believe it,
and a reply by one character who knows the new one does not get the old (`replacedFor`; a narrator gets both). In the prompt the new fact
ends with "(before that: ...)" for those who knew the old. Refusing or undoing the retire, or restoring the old fact, removes `replaces`.

**A passage of the same chat (#694).** With `verbatim` on, the newest message may bring back one passage (at most 200 tokens) of this
chat's own messages from before the prompt's first one: only the scenes of the best matching facts are searched, only ones the speaker
witnessed, and only when it shares more rare words than luck explains (`ownPassageFor`). Its room comes out of the memory size, so
nothing is reserved. Part "Litopys · earlier in this chat, word for word", board key `plugin:verbatim`; the insert file keeps
`ownPassage: { tokens, a, b, n }` (message ids and how many rare words), no text.

**Told only when asked (#694).** `quiet: true` on a fact: it stays `active` and out of every prompt until the newest two messages share
two of its words (names do not count; its `also` words do), then it rides after the history under a line of its own. Never together with
`pinned`. `POST /litopys/facts { op: "quiet" | "unquiet" }`. The backstory of a continued chat, "who knows what", Meanwhile and the
agents' fact list leave quiet facts out.

**When a merged fact was told (#153).** Consolidate shows the model, beside each fact, where it was told: `{scene 3, 2026-03-04 14:10}` is
the fact's chapter, counted in story order, and the Dashboard clock at the chapter's first message (the calendar date when the chat has
one, else the day count, and the hour when the clock has one; a guessed hour has a `~`; whatever is not known is left out). The prompt
tells the model to keep how many times and when in the merged sentence, or not to merge. A merge proposal and the fact made from it carry
`whens: [{ scene, of, chapter, day?, date?, time?, approx? }]`, the anchors of the parts in story order (at most 8, each place once;
a part that was itself a merge brings its own `whens`). Nothing reads `whens` back into the prompt of a reply; it is the record of the merge.

**Where a fact stands in the story (#689).** `src: { from, to, chapter? }` says where a fact was first told; `asOf: ["<message id>", ...]`
(optional, at most 40) lists later messages its present words speak for: the places of a merge's parts, the end of the chapter that
reworded it, the last message when the user wrote it by hand. In the prompt a fact stands at the latest of them still in the chat
(`factPlacer`); one with neither goes first, because the block says the later fact wins. A note or lie moved from the Dashboard has the
message it was written at in `src`. `placed: true` on the record: facts made before this were given their places, once
(`placeOldFacts`). An accepted rewrite proposal keeps `undo: { text, type?, asOf }`, which a branch from an earlier message uses to put the old words back.

**Causes between facts (#178).** A fact in `litopys/chats/<chatId>.json` may carry `because: "<id of an earlier fact of the same
chat>"`: at most one, written by the chapter worker on a new fact (an `add`, or the `update` of a `change` that replaces a fact; the
worker prompt asks for it only when the scene has Known facts to point at, and the parser reads `because`, `cause`, `caused_by`, an id
as `f3`, `F3` or `3`, and ignores anything else, an unknown id included; the chapter is never refused for it). The link is kept
when the cause is later retired, replaced (`superseded`) or merged away, and the Library says so; a Consolidate merge gives the merged
fact the first cause its parts had (never one of the parts, never one that points back at a part) and repoints the facts that named
a part to the merged fact; deleting a fact clears the links that named it; a rebuild or a branch drops a link to a fact left behind.
Recall: after the insert is filled the usual way, each picked fact whose cause is active, known to those present and not already
in the prompt gets the cause right after it, if the budget still has room; it never replaces a fact that ranked on its own, and it
follows one step only. `fact.because` is not used by the full record (everything is there anyway). The sidecar
`litopys/insert/<chatId>.json` records what it did: `causes { pulled, missed, together }` for the last reply (a cause added; an
active cause that did not fit; cause and effect both there already) and `causeStats { replies, pulled, missed, together }` over the
chat, only once a link was in play; `GET /litopys/carries` repeats both under `litopys`. Config key `causeLinks` (`false`, default since
Roleplay 4.106.0; the old key `causes` is no longer read): `true` asks the worker for causes, reads `because` in its replies and lets recall use it;
no setting in the app, a hand-edited key. While it is off nothing new is written, but links already in a chat stay readable in the Library.

**Who can prove it (Molfar.Vertep#449 S2).** A fact may carry `provenBy: ["<name>", ...]` (at most 12, canonical names, no group
token; each one is also in `knownBy`: a name given as a prover that was not a knower is added to `knownBy`; a fact with `knownBy: "all"`
has none). The chapter worker is asked for it with the suspects (`provenBy` on an `add`, and `{op: "knows", id, provenBy: [names]}`);
`POST /litopys/facts` takes `provenBy` (a list) on `add` and `edit`. A fact line says `can be proven by: A`; the "who knows what" brief
says `(A can prove it)`.

**Suspects and secrets (Molfar.Vertep#416).** A fact may carry `suspectedBy: ["<name>", ...]` (at most 12, canonical names, never
a name that is in `knownBy`, never a group token; a fact with `knownBy: "all"` has none) and `secret: true` (its knowers keep it
from the others; never on a fact everyone knows). The chapter worker writes both when the Litopys setting `suspects` is on
(default): `suspectedBy` and `secret` on an `add`, and the op `{op: "knows", id, knownBy?: [names], suspectedBy?: [names]}`
(also accepted as `learn`, `suspect`) that adds new knowers or suspects to a known fact without rewriting it; a new knower
leaves the suspects, and a name a flagged reply leaked (#184 P3) is not taken. `POST /litopys/facts` takes `suspectedBy` (a list)
and `secret` (a boolean) on `add` and `edit`; `op: "know"` (someone found out) also drops that name from the suspects.
What a reply gets: a speaker who only suspects a fact gets it as `- (only a suspicion, not known for sure) <text>`; every fact
line says `(known to: A; suspected by: B; kept secret)` as it applies; the "who knows what" brief says
`Only A knows (B suspects; keeps it secret): ...` and tells a suspect to hint, never to act as if certain. The leak check
counts a suspect with the knowers (it does not flag them). The far digest and snapshot books keep `knownBy` only.
A merged fact, and a new version of a `change` fact, keep `secret`, `suspectedBy` and `provenBy` of what they were made from (#692; `knowingOf`);
a merge that would let someone suspect more than before waits for the user (`widensKnowledge`). `mended: true` on the record: merges made
before got these and their search words back from their parts, once (`mendMerges`; who knows a fact the user edited is left alone).

**Facts follow their scene (#691).** When a stale chapter is written again, or its first message is deleted from the chat (hidden is not deleted),
the facts told there (`origin: "chapter"`, `src.chapter`) become `status: "retired"` with `goneWith: "<chapter id>"`, except the ones the user wrote,
edited, accepted, restored (`kept: true` on the fact) or pinned; a merge that holds one of them comes apart, and what that chapter changed by itself in other facts is taken back (`leaveWith`,
`dropGone`). A fact the new text tells again keeps its id. `inFlight.sig` is the signature of the text a chapter was asked for: an answer for a
text that changed meanwhile is dropped and asked for again.

**Scenes the model refuses (#691).** `refused: [{ from, to, sig, n, slow?, at, model, error }]` on the record: closed scenes whose request brought no chapter
`n` times (a failed connection is not counted; a request out of time counts in `slow`). From `n` = 3 or `slow` = 6 the worker passes over the scene while its text (`sig`) and the model are the same.
`worker.refused` in `GET /litopys/chat` and `/litopys/chats` lists them; `POST /litopys/scenes { chatId, op: "retry" | "leave", from, to }` settles one.

**When a new fact is a duplicate (#692).** A fact the record already holds in nearly the same letters (trigram likeness 0.85) is left out, unless
one of the two denies the other, gives another number, names the same people the other way round, hedges ("almost"), or puts one other word in the place of one of its own (`saysOtherwise`, `sameFact`): then
both stay and the later one wins by its place. The model's `knownBy`, `suspectedBy` and `provenBy` may be a list or one string ("Aria and Bram").
A Consolidate run (`consolidate` on the record) asks once more for an answer it cannot read (`again: <batch>`), and a failed one keeps the start
of that answer in `reply` (at most 1000 characters, never sent to a model).

**Remote contact note (Molfar.Vertep#415).** `litopys/config.json` `remoteNote` (default `true`). When the Dashboard snapshot of
a player's message (the snapshot of the reply that answers it; the newest message takes the latest snapshot) has someone in
`present` whose `chars[<name>].contact` is `text`, `letter`, `call` or `video`, the reply's request gets a system line right
after that message: `[<Name> is elsewhere, in touch by text: of this message <Name> gets only the text <player> sends; what
<player> does or says aloud there, <Name> does not see or hear.]` (a call: only the voice and the sounds near the phone; a
video call: only what the camera shows). At most the last 8 player messages still in the prompt get one; messages are found
by the `hist` hashes of `litopys/prompt-cut/<chatId>.json`, after the presence cut (a cut message gets none). It follows the
chat's Litopys switch (`plugin:litopys`). The insert file records `remote: { notes }`; the Request size parts list each line as
"Remote contact · what reached them".

**A chapter the user edited (#691)** carries `ids`, the ids of its messages: when its last ones are deleted, `to` and `count` move to the last one left.

**Beliefs (#184 P4, step 2).** A fact of `type: "belief"` is what one character was told in a lie and still takes as true. Fields
beyond a normal fact: `holder` (the one who believes it, also `subject`, and the only name in `knownBy`, so the speaker filter gives
it to that character's reply alone), `truth: false`, `prov: { "<holder>": { how: "told", from: "<liar>" } }` (how the holder
knows it; only beliefs carry it), `lie: "<id of the Dashboard's said entry>"` (the link that lets it end), `origin: "dashboard"`.
Code makes them, never the chapter worker (the `typeMap` of the worker does not accept `belief`): on the Litopys tick, a lie of the
Dashboard's Said list (`dashboard/state/<chat>.json` `said`, see `heardBy` and `exposed` there) older than the Dashboard's
`noteAgeTurns` (30 turns by default) gets one belief for each person who still believes it, at most once (`fromLies:
["<lie id>~<holder>"]` in the chat file). A lie or a note carried in from an earlier chat (`src: "inherit"`) moves too, unless an earlier
chat of the chain moved it or holds that fact (#693); a pinned note stays in the Dashboard's block and does not move while the block is on. A belief is retired when its holder learns the truth (the Dashboard's `exposed`, or the
user's `knows-truth`) or the user removes the lie from the Said list; a lie that is only off the line (a rewind) leaves the
belief alone. In the insert a belief reads `- Bram believes, told by Ada: <text>`, and `(untrue)` is added when the reply voices
several characters; the worker's Known facts show it as `(Bram believes this, and it is untrue)`, and a lie told in the scene
rides in the worker request as "Told as true, but untrue" so it is not written down as a fact. The speaker filter keeps it
out of card memory (that takes `knownBy: "all"` only), so `characters/<id>/memory.json` is unchanged. A belief is not
a secret: the Dashboard's leak check leaves it out. Retiring a belief by hand (`POST /litopys/facts { op: "retire" }`) writes the
holder into `edits[<lie id>].exposed` of the chat's note overlay, so the Dashboard stops giving the lie to that person too. The
"he found out" action (`op: "know"`) also records how: `prov: { "<name>": { how: "told", from: "user" } }`.

**Memory trace (#184 P6).** The sidecar `litopys/insert/<chatId>.json` also keeps `trace` for the last reply, ids and codes only (2-4 KB at most, so a reply pays almost nothing):
`{ v: 1, kn: [<canonical names of whoever the filter let through>], one: <true when one character spoke>, n: { live, hidden, seen, inF, drop, unseen, held }, full, limit, op, speaker, rows: [...] }`.
A row is `{ k: "f" | "c" | "a", i: <fact, chapter or arc id>, s: "in" | "out", w: <reason>, r?: <rank> }`; reasons for facts are `pin`, `change`, `trait`, `rank`, `cause` (in) and `budget`, `speaker` (out);
for chapters `bridge`, `arc`, `rank` (in) and `budget`, `unseen` (out, the speaker did not witness it). At most 40 rows for what went in and 15 per kind for what stayed out (the counts in `n` are exact).
`GET /litopys/trace?chatId=` joins the rest when someone looks: the fact and chapter texts, who knows each fact as `{ name, id }` (the registry id of the person, `""` when the registry does not know them),
the speaker and the knowers. It only reads; the registry is never seeded or saved there. The Data Bank writes `databank-trace/<chatId>.json` for a real reply (never for a preview):
`{ at, gen, off, hits: [{ file, n, score, state: "in" | "room" }], scoped: [{ file, scope, target }], scopedMore }`, read by `GET /databank/trace?chatId=`. The Prompt board's Memory view (Canvas > Prompt > Memory) shows both,
with the Dashboard's open leak hits and its last `keptOut`.

The traces of the replies before the newest one live in a short ring: `litopys/trace-ring/<chatId>.json` is `{ list: [{ at, tokens, trace }] }`, newest first, at most 4 (written by the reply hook from the
insert file's previous `trace`; removed with the chat by the sweep). The Data Bank keeps the same in its file as `prev: [<earlier entries without prev>]`, 4 at most; its `gen` is the kind of turn (`send`, `next` for "Answer now", `swipe`, `continue`, `impersonate`), and once more than 20 trace files exist, the files of chats that are gone are removed after a write. `GET /litopys/trace?chatId=&back=N` answers the N-th newest
(0 = the newest, past the ring = the oldest kept) and lists them all as `replies: [{ at, op, speaker }]`; the view pairs a reply with the Data Bank entry written at or just before it (30 s at most), because the two plugins
cannot share an id. The Dashboard's leak hits and `keptOut` only describe the newest reply; `keptOut.rows` is `[{ why: "user" | "absent" | "noQuote", who, text }]`, 8 at most, one row for each fact or event the sensor wrote and could not keep. The worker records what it left out of its last scene in `worker.skips` of the chat file, `[{ why, text, id? }]`, 12 at most:
`dup` (a near copy of an active fact), `source` (only repeats the card or lorebook), `cap` (the ninth and later ops of a scene), `gone` (an update or retire names a fact that is not active), `same` (an identical proposal waits),
with `worker.chapter` the chapter the run wrote; the route answers it as `worker` (null when nothing was left out). The next run replaces it.

**What fired (#253).** `assemble` also writes `fired-log/<chatId>.json` for a real reply (never a preview; the kinds `send`, `next`, `swipe`, `continue`): `{ v: 1, since, replies, at, lore: { "<bookId>:<uid>": { n, at, t, b, v: { key, vector, sticky }, best? } }, bank: { "<file>#<n>": { n, at, f, p, best? } }, last: { gen, at, reply, by, used, budget, scanDepth, fired[], skipped[], blocked[], keys } }`. `last` holds the rows the chat's "last reply" view shows (the same row shape as `POST /wi-status`, plus `bookId`; a vector hit held back by secondary keys is a `blocked` row with `reason: "secondary"`, `via: "vector"` and its `score`); `n` counts the replies an entry or a passage went into the prompt (always-on entries are not counted; a Data Bank passage counts only when it went in); `at` is the number of the reply that counted it last. A swipe or a "continue" takes the reply before it back out first (`last.keys`), so a regenerate does not double the count. Deleting messages does not roll counts back: they are approximate. 300 entries a source at most (the least used and oldest drop first); the files of chats that are gone are removed after a write once more than 20 exist. `GET /fired-log?chatId=` answers `{ chatId, log }` (`log: null` before the first reply after the update), `&brief=1` answers `{ brief: { replies, since, loreFired } }`.
`GET /fired-books?chatId=` (#258, #259; read-only, nothing is stored) answers `{ chatId, since, replies, capped, model, books: [{ id, name, off, entries, disabled, constant, never: [{ uid, title, keys, vectorized }] (40 at most), neverTotal, vec: { items, have, other, missing } }] }` for the books in the chat's scope (the chat's `lorebookIds`, its persona's, its world book): `never` = enabled, not always-on entries whose key is not in `lore`; `since` is null before the first reply, and `capped` says `lore` holds 300 entries so a missing one may only have been dropped; `vec` counts the entries set to "By meaning" that have a usable vector (made by the model in use, from the text as it is now), one of another model, or none.

Litopys keeps its own counters, `litopys/fired/<chatId>.json` = `{ v: 1, since, replies, facts: { id: { n, at } }, chapters: { id: { n, at } }, far?: { n, at, chats, first, last, tokens, turns, facts, units }, last: { op, at, keys } }` (`far` counts the replies that carried the far part of a long backstory (#288) and what it held the last time; `last.keys.far` lets a swipe take it back; written by the reply hook after the insert file, same replace rule, 200 of each at most, removed with the chat), and `GET /litopys/fired?chatId=` joins the texts and who knows each fact for the 30 most counted of each kind. It passes `far` through, and `GET /litopys/trace` carries `trace.far` (the same fields without the counters) for the newest reply.

**Snapshot books (#184).** A story saved on the Data Bank shelf. It is a Data Bank file (`databank/<id>.json`, the file the engine plugin searches, lists and traces) with these keys besides the plain ones (`id`, `name`, `enabled`, `addedAt`, `size`, `chunks`): `kind: "snapshot"`, `scope: "chat"`, `scopeTargetId` (the first reader) and `scopeChatIds` (the chats that read it, at most 24; a chat that continues one of them on the Canvas reads it too, up to 40 links back (`CHAIN_WALK_MAX` in the engine plugin, the whole chain the Litopys backstory walks), and this chain rule holds for every chat-scoped file), and `source: { chatId, title, takenAt, family, version }`, a copy that never reads the chat again. A book is never global or per card. `chunks` are `{ i, kind: "chapter" | "arc" | "fact", ref, text, cast?, knownBy?, terms? }`: one for each chapter (`label: text`), arc and active fact of the chat's record, at most 800; a `fact` chunk has `knownBy` (`"all"` or the names), a `chapter` or `arc` chunk has `cast` (the names; an arc takes the union of its chapters' casts, and none when one of its chapters has no cast); `terms` (word stems) are added by the engine on first search. Saved by the Litopys plugin: `GET /litopys/book?chatId=` (`{ chatId, title, chapters, arcs, facts, tokens, capped, readers, books }`, `readers` = the chats that continue it, `books` = the books already made from it) and `POST /litopys/book { chatId, readers, name?, update? }` (at least one existing reader; `update` is the id of one of this chat's books: the new file is the next `version` of the same `family`, its name gets ` v<N>`, and the old one is switched off with `enabled: false` and stays). After it is saved only the readers (`PATCH /databank/<id> { scopeChatIds }`), the text of a passage (`{ chunk: { i, text } }`) and the removal of a passage (`{ chunk: { i, drop: true } }`) change; a passage keeps its `i`. `GET /databank` lists a book with `kind`, `source` and `scopeChatIds`, and `GET /databank/<id>` answers its passages. **Who may read a passage:** in a reply spoken by one character (not a narrator or a group roster turn, not "write my line") the engine plugin's `searchDatabank` skips a `fact` chunk whose `knownBy` lists names and not the speaker, and a `chapter` or `arc` chunk whose `cast` lists names and not the speaker; names are compared by `norm()` and, as whole first words ("Aria" and "Aria Blackwood"), there is no registry in that plugin. The count goes to the Data Bank trace as `hidden`. A chunk without `kind` (a plain document) is never filtered.

**Data Bank vectors (#184 DB-vec).** `.cache/databank-vectors/<fileId>.json` = `{ v: 1, m: <model>, dim, chunks: { "<chunk i>": [numbers rounded to 4 decimals] } }`, one file per Data Bank file, one model per file. Written only by the Litopys plugin, on a click: `GET /litopys/shelf` answers the same view as `/litopys/vectors` for the whole shelf (`chatId: "shelf"`, `state`, `items`, `have`, `missing`, `other`, `tokens`, `model`, `via`, `failing`) plus `files: [{ id, name, items, have, other }]`; `POST /litopys/shelf { fileId? }` writes `litopys/embed-want/db_<fileId>.json` for the file (or for every file with gaps) and the tick fills it in batches of 64 (`lit_db_<fileId>` is the embed key; a chat's request is `lit_emb_<chatId>`; the `db_` prefix keeps the orphan sweep off these requests). A file embedded by another model than the status file's is `other` and is replaced as a whole. The engine plugin only reads them and deletes them: `PATCH /databank/<id>` with an edited or dropped passage removes that passage's vector (a vector is never checked against its text, so this removal is what keeps it true), `DELETE /databank/<id>` removes the file. **Ranking:** when the reply has a scan vector, `searchDatabank` takes the cosine of every visible passage that has a vector of the same model as the scan vector (`scanModel`; a file with no `m` counts for any), turns it into a z-score over those passages (at least 4 of them), and multiplies the lexical score of each passage the words already let in by `1 + 1.5 * min(3, z) / 3` when z is above 0. A passage with no word hit is never let in by its vector (measured: the best match of an unrelated question is as close as the best match of a relevant one). The Data Bank trace gets `sem: { ranked, have, seen }` (absent when the reply had no scan vector), and a reply embeds its scan window when any `.cache/databank-vectors/*.json` exists, as it does for Litopys vectors. **A long file** (passages of a 3072-number model pass the 4 MB write cap at about 150) goes on in `.cache/databank-vectors/<fileId>.p2.json`, ... (`{ chunks }` only) and the main file carries `"_more": <number of extra files>`; the engine plugin reads them together, drops a passage's vector in the file that has it and deletes every extra file with the Data Bank file (#267).

**Automatic filling (#184).** Litopys setting `autoEmbed` (default on): the tick calls `autoEmbedScan` at most every 5 minutes (stamp in `litopys/embed-auto.json` = `{ at }`) and, only when an embeddings call has worked (`.cache/litopys/embed-status.json` has `ok: true` and a model, or the engine's `embed-status.json` has `ok: true`), the last call is not failing and no request is running, writes the same request files as the buttons (`litopys/embed-want/<chatId>.json`, `db_<fileId>.json`) for every chat and Data Bank file with gaps. One target over 300,000 tokens (four characters a token) is skipped, one look asks for 300,000 in all, at most 25 requests; the tick then carries them out one per tick in batches of 64. The chapter worker still embeds up to 64 gaps of its chat after each scene.

**Search words (#184).** A fact and a chapter in `litopys/chats/<chatId>.json` may carry `also: ["word", ...]`: at most 8 lowercase words of at most 24 characters (one or two words each), written by the chapter worker next to the text, as synonyms of its key nouns, verbs and places and, when the story is not in English, the same words in the story's own language (the record is written in English by default, so a question in another language shares no word with it). The parser drops repeats and any word the text already has (`cleanAlso`). Only the word search reads them (`rankFacts`, `rankChapters`, the same weights as the text); the insert never shows them, vectors are made from the text alone, and a record without them works as before (nothing is required). A merged fact takes the words of its parts in turn (#692). Old facts and chapters have none until a Rebuild. Config key `searchWords` (`true`, default; the Memory settings switch); `false` stops asking the worker and ignores `also` in its replies, and what was written stays and stays searchable. Bench: `test/rp-recall-mrr-bench.test.ts`.

**Scenes set apart by hand.** `litopys/chats/<chatId>.json`, key `marks`: `[{ "id": "s1", "from": "<message id>", "to": "<message id>", "at": <ms> }]`.
A marked run of messages is always a scene of its own: the sensor's boundaries inside it are dropped, `scene.minMessages`
does not fold it into the scene before, it counts as closed even at the end of the chat, its chapter carries
`marked: true` and the chapter worker is told it is a turning point. `POST /litopys/scenes { chatId, op: "mark", from, to }`
or `{ chatId, op: "unmark", id }`; chapters over the same messages (not ones the user edited: those refuse the call) are marked
stale and rewritten for the new layout. Overlapping marks and marks whose messages are gone are ignored.
A mark may carry `title` (at most 80 characters, from a suggested scene); the record shows it until the chapter has a label.
`{ chatId, op: "mark-many", ranges: [{ from, to, title? }] }` saves several at once, all or none (one overlap refuses the lot).

**Suggested scenes.** `litopys/chats/<chatId>.json`, key `sceneSuggest` (a job the reader starts; it is not part of the
story): `{ state: "working" | "done" | "failed", at, runs: [{ from, to }], run, pos, n, scenes: [{ from, to, title, why }], error? }`.
`POST /litopys/scenes { chatId, op: "suggest" }` reads the messages that no scene holds (a hand mark, a chapter that is not stale,
a scene the reader kept out), in runs of at most 40 messages, one request per run on the worker's next pass (the text of a message
is cut to 320 characters); the model answers `{ "scenes": [{ "from": 12, "to": 19, "title", "why" }] }` by message number, from 1,
and the parser drops out-of-range, overlapping and one-message entries. A run longer than 40 messages goes on from the message after
the last scene found. Nothing becomes a scene until `mark-many` saves it (which also clears the job); `op: "suggest-cancel"` stops
a running job and `op: "suggest-clear"` drops a finished one. `GET /litopys/chat` answers `sceneSuggest: { free, state, scenes, error, at }`
(`free` = messages in no scene; `scenes` only when done, as `{ id, from, to, fromNo, toNo, title, why }`, and a scene that a mark
saved since then covers is left out). Reading code: `takenIdx`, `freeRuns`, `suggestStep`, `parseSuggestReply`, `markManyRoute`.

**Settings for one chat (#122).** `litopys/chats/<chatId>.json`, key `config`, optional: only what the chat sets for itself,
laid over `litopys/config.json` wherever the plugin works on that chat (the worker's tick, the insert, the chat's view, a
rebuild, the pin limit of facts and proposals), and in the engine plugin's cut (`litopysOwnCut`: `recentMessages`, `cutMode`, `sceneKeep`).
`{ "scene": { "minMessages": 1-40, "maxMessages": 10-200 }, "recentMessages": 6-200, "pinLimit": 1-20, "cutMode": "fit"|"scenes", "sceneKeep": 2+, "autoScenes": true }`.
`autoScenes` (#354) is the chat's own switch (no global one; kept only when `true`) that lets the worker start the "Suggested scenes"
job below by itself: on a tick with no chapter work left, when 20 or more messages are in no scene (`AUTO_SUGGEST_FREE`), no job is
running, no suggested scene is still on offer and 20 messages have come since the last try (`st.sceneAuto: { len, at }`, the line's
length when it asked). The job is the ordinary one with `auto: true` (shown by `sceneSuggest.auto` and the card's "found by itself");
nothing is saved as a scene until the reader does it. Reading code: `autoSuggestDue`, `autoSuggestStart`.
A missing key follows the global value; any other key is dropped when the file is read. A maximum below the minimum rises to the
minimum. `POST /litopys/chat-config { chatId, config }` replaces the whole object (`config: null` or `{}` removes it; 409 during a
rebuild, 404 for a chat with no record yet); `GET /litopys/chat` returns `chatConfig` (the chat's own, cleaned) and
`globalConfig` (the global values of the same keys). Chapters already written are not touched; a rebuild reads the new lengths.

**Litopys config: `litopys/config.json`.** Only the keys the user changed need to be there; the plugin fills the rest
(`GET/PUT /litopys/config`). The ones that decide what the memory does:
- `budget` (200 to 16000, default 800): the most tokens the story record may take in a reply. When every known fact and
  every chapter before the cut (a fresh arc in place of its chapters) fit, all of it is sent with no ranking (the
  chapters in story order above the history, the facts below it: the sidecar `litopys/insert/<chatId>.json` has
  `full: true`, and the Prompt board part says "full record"). When it does not fit, chapters and arcs are held at
  least 40% of what is left after the pinned facts, the facts of those present and the chapter just before the cut,
  and what one kind leaves unused goes to the other; at most 60 ranked chapters. An item goes in whole or not at all, except
  the chapter just before the cut: its room is kept after the pinned facts, and when the whole does not fit its last sentences go in (#690).
- `budgetMode` (`auto`, default, or `fixed`): in `auto` the memory size is 15% of the model's context window (at least
  800, at most 16000) when the engine says the window in the turn labels (`turn.contextTokens`); without that label, or
  in `fixed`, `budget` is used. A config that has a `budget` and no `budgetMode` counts as `fixed` (a size the user chose
  before auto became the default); `budgetModeOf` in the Litopys plugin and `hookInsertBreakdown` in the engine plugin
  apply the same rule. 15% is a first guess, not tuned on real chats.
- `cutMode` (`fit`, default, or `scenes`) and `sceneKeep` (`litopys/config.json`): which of the messages a chapter
  holds leave the prompt. `fit`: the cut is a ceiling (what chapters cover, outside the last `recentMessages`, default
  100) and only as many leave as the model's window has no room for, up to the end of that scene (#690, `litopysFitCut`: not when
  it would take more than half of what fits, nor into the recent messages unless the window is there already; the cut then falls
  inside the scene and its chapter goes in as well); a chat that fits is sent in full. `scenes`: a
  scene leaves whole as soon as a chapter (or an arc over chapters) holds it, never in part, and the last `sceneKeep`
  messages (2 and up, no upper limit that matters) always stay after it; the window still trims the rest. After a real
  generation the engine writes `litopys/prompt-cut/<chatId>.json` (`{ count, upTo, hist }`: where the prompt's word-for-word
  history began, `count` 0 = the whole chat; `hist` is `[{ id, h }]`, the message id and a hash of role and text of each history
  message as sent, at most 400, for the presence cut, empty when the history goes as one message; `off: true` when Litopys was off for the chat); the Litopys insert carries a chapter for every message before it, and in
  both modes exactly those (#283: `fit` used to take the larger of its own cut and the engine's, which put a chapter beside
  messages the prompt still carried). `litopys/config.json` `recentTokens` (#283, 0 = off, else 500 to 400000): the direct tail is
  the newest messages that fit that many tokens (at least 2, at most 200) instead of `recentMessages` of them; global only. `GET /chats/:id` returns that as `meta.promptCut` (with `lost: { count, upTo }`, the messages before it that no chapter holds, and the last of them) and the ceiling (or, in `scenes`, the
  cut) as `meta.litopysCut`.
- `promptAlert` (`auto`, default, `tokens` or `off`) and `promptAlertTokens` (1000 to 5000000, default 30000; `litopys/config.json`, #261):
  when the chat's popup offers a continuation chat. The size is what the model was sent for the newest reply (`usage.input` plus cached input
  of the active swipe); the same number is on the header's request-size button. `auto`: 60% of the model's context window (no popup when the window is unknown); `tokens`: the number
  in `promptAlertTokens`; `off`: never. "Not now" is the browser's (`rp.bigPrompt.<chatId>` in localStorage), not config.
**Where vectors live (Molfar.Vertep#374, 4.112.0).** Every vector is tagged with the model that made it, and one of another model is made again, so two devices on two models that shared the files rewrote each other's after every sync. All matching-by-meaning vectors and the "does embedding work here" status are therefore **local to a device**, in the app's local cache (`.cache/`, which sync, git and backups leave out; every device builds its own): `.cache/litopys/vectors/<chatId>.json`, `.cache/lorebooks/.vectors*.json` (and `.vectors-error.json`), `.cache/databank-vectors/<fileId>.json`, `.cache/embed-status.json` (the engine plugin's) and `.cache/litopys/embed-status.json`. Chapters, facts, chats and the rest of Litopys stay in the synced folders. Files an older version kept at `litopys/vectors/`, `lorebooks/.vectors*.json`, `databank-vectors/`, `embed-status.json` and `litopys/embed-status.json` are copied to the local cache the first time they are read; a local file is never replaced by an older synced one. The old vector files are left where they are (#389): removing them, as 4.112.0 did, travelled through the sync and wiped the vectors of a device that had not updated yet, which then embedded everything again. They are never written again and an updated device never reads them once its own copy exists; only the old status files are removed.

- Vectors (`.cache/litopys/vectors/<chatId>.json`, `{ id: { hash, vector, m? } }`, one for each chapter and active fact. The engine refuses a plugin write of 4 MB or more, and a long chat with a 3072-number model passes that (about 25 KB a vector), so a record that does not fit in about 2 MB goes on in `<chatId>.p2.json`, `.p3.json`, ... (same shape) and the main file carries `"_more": <number of extra files>`; an id never starts with `_`. A small chat has the one file only, as before. Numbers are written rounded to 4 decimals, compact. A missing extra file only makes its vectors gaps, which are embedded again. Written
  after a chapter when an embedding connection exists, or on the user's click, see below): when the engine passes the embedding of the scan window
  (`turn.scanVec`), the facts and chapters that are ranked get a bonus for being near it in meaning (an arc takes the
  nearest of its chapters). The bonus is relative to the pool's mean cosine, so models that score "unrelated" at
  different levels behave alike; a vector whose `hash` no longer matches the text, or of another size, is ignored.
  Fewer than 4 vectors in the pool, no `scanVec`, or an engine that does not pass it: words alone, as before.
  **Models (#184).** `m` is the embeddings model that made the vector (from `host.llm.embedInfo`; absent on vectors from
  before it was recorded). When the engine passes `turn.scanModel` and both sides know a model, a vector of another
  model is ignored when ranking and counts as a gap (`why: "other"`) for the next embed; a vector without `m` counts
  for any model unless its length differs from `dim` of `.cache/litopys/embed-status.json`. `embed-status.json` is
  `{ ok, checkedAt, model?, via?, dim? }`: `model`, `via` and `dim` are those of the last good batch and survive a
  failed call; after a failed call the plugin does not ask again for an hour (the engine keeps its own one-hour pause).
  The chapter worker embeds the new items of a scene by itself. Everything else (a chat that has none yet, a changed
  model) is embedded only when the user asks: `POST /litopys/vectors { chatId }` writes
  `litopys/embed-want/<chatId>.json` (`{ more, at, batch: [{ id, hash }] | null, asked? }`, removed with the chat); the
  tick embeds 64 gaps at a time, one request at a time, until none is left, and drops the request after a failed
  batch or one that did not answer in 2 minutes. `GET /litopys/vectors?chatId=` answers
  `{ chatId, state, items, have, missing, other, tokens, model, via, failing }`: `items` = active facts + chapters with
  text, `state` one of `empty`, `all`, `partial`, `none`, `other`, `failing`, `working`, `tokens` = a rough cost of
  embedding `missing + other` (four characters a token). The insert trace carries `sem`: `{ scan, have, seen, model?, dim? }`
  when the reply was ranked by meaning, or `{ scan: false, why }` with `why` `novec` (no vectors file yet, so the engine
  does not embed the scan window), `failing` or `noscan`; `GET /litopys/trace` passes it on as `trace.sem`.
- `arcMode` (`ask`, `auto`, `off`): `auto` merges older chapters into an arc by itself (it only adds the arc over its
  chapters; nothing is deleted), `ask` offers the merge in the Library. A new install is `auto`. The first time the
  config is read, an install that already has Litopys data (a config file, chat records or the 1.x store) is written
  down as keeping its choice (`ask` when it never made one) with `arcNotice: "pending"`: the Library offers the switch
  once, and either answer, or any choice of `arcMode`, sets `arcNotice` to `done`.
- `proposals` (`ask`, `risky` or `quiet`; `ask` is the default of an install that already had data, a new install is stamped `risky`): in `quiet` a `pin` or a `rewrite` proposed by the chapter worker or by
  Consolidate is applied at once. The proposal stays in the chat's `proposals` as `status: "accepted", auto: true`
  with an `undo` note, and the chat's Activity gets a `proposal.auto` row; `POST /litopys/proposals { chatId, id, op: "undo" }`
  takes it back (the proposal becomes `rejected` with `undone: true`, a `proposal.undo` row is written) and refuses
  with 409 `changed since` when the fact was changed after it. Never a `retire` or a `merge`; a rewrite of a fact the
  user wrote, edited or pinned, and a pin past the pin limit, stay pending. (The Dashboard's own proposals are another plugin and
  are not touched.) `risky` (#184 P5) applies every pending `pin`, `rewrite`, `retire` and `merge` the same way, with an `undo`
  note (a retire keeps the ids it retired; a merge keeps the new fact's id, the parts' pins and the causes it repointed, and
  its Undo removes the merged fact and restores the parts), except the risky ones, which stay pending with `why`: `widens`
  (a merge whose parts' `knownBy` differ, or mix `"all"` with names), `protected` (a change to a fact that is pinned, `edited`,
  `origin: "user"` or `weight: "key"`), `kind` (a change to a `change` or `belief` fact). A new fact that waits is a proposal
  `{ id, op: "add", targets: [], facts: [<draft without id>], text, why, reason, status: "pending" }` where `why` is `change`
  (a `change` fact, or a new version of one: the draft then has `supersedes`), `belief` (the beliefs of one lie, one draft for
  each person who heard it) or `contradicts` (a new fact about a subject whose pinned, edited or user-written fact it nearly
  restates: three or more shared word stems and half of the shorter text, a guess). Accepting it (`op: "accept"`) gives each draft
  an id and `status: "active"`, and retires the fact a draft `supersedes`; rejecting it adds nothing. A pending belief whose
  holder learns the truth first drops out of `facts`, and the proposal expires with none left. The list of chats
  (`GET /litopys/chats`) carries `why: { code: n }` for the pending proposals that have a reason. Only `risky` queues adds; in
  `ask` and `quiet` a new fact is added at once as before, and a rebuild's new generation never queues.
- `autoConsolidate` (`true`, `false`, or `null` = on only while `proposals` is `quiet`): starts Consolidate facts by
  itself when the chat has 20 or more active facts, 15 or more of them written since the last run began
  (`consolidateAt: { active, at }` on the chat record, set by every run; a fact a merge made, `origin: "merge"`, does not
  count; before a first run every fact does; #488) and none is running and none of its proposals waits. Its proposals
  follow `proposals`. A merged or rewritten sentence over 300 characters is dropped, not cut, and a merge no shorter than
  its parts together is not proposed.
- `foldFacts` (`true` or `false`, default `false`; #488): Consolidate may also propose a fold: a merge of two or more
  small facts (`weight: everyday`, not pinned, not `secret`, not a belief) of one subject that the same people know.
  It is stored as a `merge` proposal with `fold: true` and applied like one. A merged fact stored cut off before
  4.145.0 (`origin: "merge"`, 300 characters, no sentence end) is shown to the model with the texts of its `merges`.

To change a profiled card's text, change the profile fields and leave `description` / `personality`
alone (the next save in the app would rewrite them), or set `free: true` first. A profile written
outside the tab (Molfar, a hand edit) leaves `compiled` out (or sets it to `null`): the next time the
app loads, it writes `description` and `personality` from the profile and keeps the old text as a
version. A profile that would write nothing is left alone.
"Structure it" (button in the tab) asks the model to split the card's text into fields and files a
proposal in `data/profile-drafts/<id>.json` (`kind: "structure"`); accepting it replaces the profile's
sections (keeping the retired fields' values), puts the text that fit no field in `notes`, and saves the old text as a version.
It takes only what the text supports (cognition included; `blindSpots` only with grounds), keeps an exaggeration the
concept rests on, and adds no diagnosis, hidden trauma or contradiction the text lacks.
"Fill empty" asks the model for the empty fields of the switched-on sections (or one section) and files
`kind: "fill"` (Cognition is off until a field is filled, so a whole-profile Fill empty skips it; its own section's
Fill empty may suggest detail that fits the text, for review); accepting it writes only fields that are still empty, never relationships, and saves the
old text as a version, unless Free write is on (the text did not change). The app sends the portrait only with the `appearance` fields, to the card's picture model (the request's `model`, else the engine's Vision model) with that model's own `limits`; every other field is a call without the picture to the card's task model. A request for both is two calls: the second names the draft the first filed with `mergeAt` (its `at`), and its values join that draft (`models` lists both models). "Read from picture" (`replace: true`) rewrites filled appearance fields.

## Personas: `data/personas/<id>.json`

The user's side of a chat. `name` is `{{user}}`; `description` is what the prompt's persona part
carries; also `title`, `pronouns`, `avatar`, `lorebookIds` (books bound to the persona), `binding`,
`boundCharacterIds`, `autoLock`, `folderId`, `createdAt`. `profile` (optional) is the same shape as a
card's `molfar_profile`, written by the Personas page's five questions, its Profile section, Structure it
and Fill empty (drafts in `data/profile-drafts/persona-<id>.json`): `description` is then compiled from all
of it as one text (`identity.comment` holds the private "what I want from stories" note and is never
compiled; both notes texts go into `notes.description`). Text added by hand after the compiled lines is kept on the next save; an edit inside
them is replaced after the app asks.

**A persona's and a saved world's long memory** (issue #99). Not part of the persona or the world either:
`memory/personas/<personaId>.json` and `memory/worlds/<worldId>.json` (a World DM library world, `w-<id>`), written by
the Litopys plugin and never inside `personas/<id>.json`, `world/library/<id>.json` or an export. The same file as the
card's memory used to be (see the card section: `sources` with `chatId`, a copy of the `title`, `arc`, `facts`, and `inject`),
with these differences: `notes`, `said` and `habits` stay empty (an import writes only the summary and the facts), `canon` is not used (one canon: every source that is
`on` counts), the default `inject.maxTokens` is 300 (100 to 1500). Routes: `GET/PUT/DELETE /litopys/memory` with `kind`
(`card`, `persona`, `world`) and `id` (query for GET and DELETE, body for PUT), `POST /litopys/memory/preview` and
`/import` with `{ kind: "persona"|"world", id, chatId, ... }` (a card has no stories to import, #492). The import
preview offers the chat's story and, for a persona, the active facts everybody knows whose subject is the persona (its
name now or the `userName` the chat used) or whose text names it; for a world, the facts about the world itself
(subject `world` or type `world`). The chats an owner can import from: for a persona, the chats it plays in (the chat's
`personaId`, else the app's `settings.personaId`); for a world, the chats whose `world/state/<chatId>.json` has
`origin: { kind: "library", worldId }`.

**A chat takes them in on its own, off by default**: the chat meta's `memory.persona` / `memory.world` (`true` = this
chat gets the persona's / the world's memory; `PATCH /chats/:id { memory: { persona: true } }`, each flag on its own). Which persona or world: the chat's current persona, and the world the chat
was started in. In a reply the Litopys plugin builds "Litopys · persona memory" and "Litopys · world memory" (Prompt
board switches `plugin:personamemory` and `plugin:worldmemory`, listed on the board only once the chat took the memory
in; the switch then only mutes it), after the character habits: a source is skipped when its `chatId` is the chat
itself or in its backstory chain, and a line is left out when the chat's Litopys facts (and its chain's), the story so
far, the notes carried in, the persona's / world's `description` or the
cards' own text already say it. Same cache rule as the card's: the text does not move between replies. Deleting a chat
changes nothing (a source keeps its copy); deleting the persona or the world leaves the file in place and the chat
simply gets nothing. `GET /litopys/carries` also answers `personaMemory` / `worldMemory`
(`{ id, name, taken, stories, tokens, dupes, sources, text }` or `null`) for the "What this chat carries" panel.

## Groups: `data/groups/<id>.json`

A group is not a card: it names its members (cards stay where they are) and how they share a chat. A group
chat's meta has `groupId` and no `characterId`. Deleting a group deletes its chats; its members stay.
Edit groups in the app's group editor (Characters, Groups); every field below is optional except the first two.

| Field | What it is |
|---|---|
| `name`, `memberIds` | The group's name; member card ids in speaking order. |
| `mode` | Who answers: `natural` (whoever the user names, else one pick by talkativeness), `list` (everyone in order), `manual` (only a triggered member). |
| `mutedIds` | Members that get no turns; their card and books stay out of the prompt and they bring no opening. |
| `generationMode` | `narrator` (one reply voices every unmuted member, stored with the group's id as `charId`; new groups start here), `swap` (the speaker's card only; the default when the field is absent) or `append` (every unmuted member's card). |
| `sourceChats` | Only on a group imported from SillyTavern: the ids of its chat files (`group chats/<id>.jsonl`), so the import can place each chat in this group even when the file comes in a later request. Nothing else reads it. |
| `colorDialogue` | Colour each member's dialogue in this group's chats (default on): `memberSettings.<id>.color`, else the card's dialogue colour, else a palette colour by position. |
| `allowSelfResponses`, `autoMode`, `autoDelaySec` | The same member may answer twice in a row; the group keeps talking on its own every N seconds. |
| `banter`, `pushback` | Group dynamics, each `off` / `can` / `should` (absent = `off`, so older groups play as before; a new group starts at `can`). `banter`: members may interrupt, talk over each other or ignore a question when it fits their character (one scene line, about 45 tokens). `pushback`: members act on their own goals and may object, bargain or refuse, even against the player's plan. `can` softens the wording, `should` states it as expected. |
| `spotlight` | `true` draws quiet members back in (absent = off; a new group starts on). In `natural` mode a member's weight is talkativeness x (1 + min(quiet turns, 6) x 0.25), where quiet turns = replies since that member last spoke (a named member still wins; muted members are never picked). In `narrator` and `append` groups a present member quiet for 6 or more turns adds one line to the scene text ("Name has been quiet for N turns; give them a natural way into the scene."), two names at most; in narrator mode "quiet" means the name is not in the recent replies. |
| `answerBack` | `0` (absent = 0), `1` or `2`: a member whom a reply addresses by name answers at once, without the player's message, at most this many follow-up replies a turn, each one more model call. Works in `natural` mode of `swap` and `append` groups. The address is read by code: a name inside spoken words, at the start of a sentence or after a comma, in any case form and script; a reply that ends on the player starts no answer. Whatever the value, on an empty send a member the last reply addressed weighs 6 times more, and one it only named 2 times more. |
| `favorite`, `avatar`, `tags`, `note` | Library fields; `avatar` empty = the members' portraits; `note` is never sent to the model. |
| `scenario` | Shared scenario: replaces every member's own scenario in this group's chats. |
| `depthPrompt` | `{ text, depth, role }`: the group's own standing note inside the history, beside the members' (same rules as a card's). |
| `openings` | Narrated lines a new chat opens with (the first shows, the others are swipes). |
| `memberSettings` | `{ <memberId>: { talkativeness?, opening?, color?, voice? } }`: talkativeness 0..1 wins over the card's; `opening` is `"group"` (default: the card's group-only greetings), `"none"`, or a number (that greeting of the card: 0 = first message, then the alternates); `color` is the member's dialogue colour here; `voice` is `{ quirks: string[], lines: string[] }` (at most 2 speech habits of 120 characters and 5 sample lines of 240), how the member sounds in this group: it rides with the scene text as one row per member (swap: the speaker's only; narrator and append: every unmuted member). |
| `embeddedLorebookId`, `linkedLorebookIds` | The group's own books, scanned in every chat of the group. |
| `memberBooks` | Members' books in this group: `all` (default), `speaker` (only the current speaker's), `off`. Global and persona books always stay. |
| `openingMessage` | Older field: a system line at the start of a new chat. |

`mode`, `generationMode`, `mutedIds`, `allowSelfResponses`, `autoMode`, `autoDelaySec` and the order of `memberIds`
are the defaults for the group's chats. A chat can override any of them in its meta, `chats/<id>.meta.json`:
`turns: { generationMode?, mode?, allowSelfResponses?, banter?, pushback?, spotlight?, answerBack?, autoMode?, autoDelaySec?, mutedIds?, order? }`. A key set
there wins for that chat only; a missing key follows the group, so a change to the group reaches every chat that
did not change that key. `order` lists member ids in this chat's speaking order (members it does not name go
last). Set with `PATCH /chats/<id>` `{ turns }` (the whole object; `null` = follow the group again) or at creation,
`POST /chats` `{ groupId, turns }`. A narrator always answers, whatever `mode` says.

## Chats: `data/chats/<id>.meta.json`, `<id>.jsonl` and `<id>.parts/`

A chat is its meta (`<id>.meta.json`: title, card or group, persona, preset, model and the keys in the sections
below) and its messages, one JSON object per line. Read and write messages through the chat store,
`src/lib/chat-store.js` (pasted into the plugins by `bun scripts/sync-chat-store.ts`): `chatRead` and
`chatMessages` give every message in its full shape, `chatSave` writes. A plugin or script that reads
`<id>.jsonl` by itself sees only the newest part of a long chat (Molfar.Vertep#537).

- A message: `{ id, name, charId, role, text, at, swipes, swipe, extra, hidden, greeting, picture, attachments, translation, directions }`,
  most of them optional; `role` is `user`, `char` or `system`. `text` is the shown text, macros filled in. `swipes` are
  the versions of a reply, kept raw (a greeting's `{{user}}` stays), `swipe` is the chosen one, and `extra.swipeMeta[i]`
  belongs to `swipes[i]`.
- The chosen text is stored once. When `swipes[swipe]` is the same text as `text`, the line has `null` in that
  slot, and a message with one version (`swipes: [text]`, `swipe: 0`) has no `swipes`. A greeting whose raw text
  differs from `text` keeps both. The store puts the full shape back on read; a hand edit may write either shape.
- A long chat (more than 200 messages, or about 900,000 characters of lines) keeps its older messages in closed
  parts, `chats/<id>.parts/1.jsonl`, `2.jsonl`, ... (about 100 messages each; numbers only grow), and
  `chats/<id>.jsonl` holds the newest messages: the only file a send rewrites. A part is rewritten only when a
  message in it changes. A chat cut back below the limit is one file again.
- `transcript` in the meta is the store's record, written with every save: `{ v, count, preview, hasUser, tailSize, tailFirst, parts }`,
  each of `parts` `{ n, count, first, last, user, rev }` (the part file's number, how many messages, the ids of its first
  and last message, whether the player speaks in it, and `rev`, which goes up by one each time the part file is
  rewritten). `count`, `preview` and `hasUser` are what the chat list shows,
  good while the tail's size is still `tailSize` (the list re-reads a tail changed behind the meta). Leave it to the
  store; a meta without it makes the store look in `<id>.parts/` for the parts.
- `chats/<id>.parts/index.json` is `{ v, parts: [{ n, rev, lens, rows, use }] }`: for each part, the light fields of its
  messages (`rows`, each message with its heavy fields `text`, `swipes`, `extra`, `translation`, `attachments`,
  `directions`, `reasoning`, `mes`, `parts`, `tools` written as `0`), each line's length (`lens`) and the usage totals
  of the part's chosen versions (`use`: `{ n, tin, tout, cached, cost, costN }`, what the page's chat header adds for
  the messages it has not loaded). It is
  rewritten only when a part changes, and trusted for a part only when its `rev` is the meta's. With it a read gives
  a part's messages as stand-ins that read their part on the first touch of a heavy field: a plugin that needs only
  the ids, roles and swipe numbers of the whole chat, or the texts of the newest messages, reads no old part. Walk
  from the newest message back when you need the newest ones (`filter(...).slice(-n)` touches every text). Whatever
  is worked out from a part's messages can be kept by `chatOrigin(m)` (`{ n, pos, rev }`): two such keeps live
  in `.cache/` (this device only): `.cache/chat-scans/<chatId>.json` (the engine: which old messages hold a secret
  entry's reveal word) and `.cache/litopys/checked/<chatId>.json` (Litopys: chapters checked against unchanged parts).
- Going back to a Roleplay version older than parts: close the app and run `bun scripts/chat-join.ts <data dir>`,
  which joins every chat back into one whole file.

### Per-chat prompt switches
A chat's meta can have a `promptBoard` object, `{ v: 1, off?: string[], history? }`, listing prompt parts this
chat leaves out. Absent = everything on (today's behaviour). Keys in `off` are `section:<id>` (a preset section),
`book:<lorebookId>`, `databank`, `authorNote`, `depthPrompt`, `stageDirections`, `plugin:litopys`, `plugin:relations`. `plugin:litopys` also stops
the Litopys background worker (chapters, arcs, summaries, embeddings) for the chat, not only its insert. `section:chatHistory` is
never allowed. `history` filters the chat history sent with every request, `{ lastN, only, thinking }`
(defaults `{ lastN: 0, only: "all", thinking: true }`, stored only when it differs): `only` keeps the
player's (`user`) or the character's (`char`) messages, `lastN > 0` keeps the last N of those, and
`thinking: false` strips `<think>`/`<thinking>` blocks (and the preset's reasoning tags) from the text;
it applies after the Litopys cut and before the context-budget trim. Forks inherit `promptBoard` (`fork`
copies the whole meta). Plugins honour their own key. Set with `PATCH /chats/<id>` `{ promptBoard }`
(`null` = back to everything on). The prompt preview (`POST /prompt/preview`) returns `sources.board`,
the ordered list of switchable things (`{ key, label, kind, state }`, state `on`, `off`, `preset-off`,
`condition`, `not-this-generation` or `empty`), and every part and omitted row carries the `key` it
belongs to.

### Stage directions: `directions` on a player's message (Molfar.Vertep#368)
Text in `[[double brackets]]` in a message the player sends (or edits) is cut out of the words and kept beside
them: a user line of `chats/<id>.jsonl` can have `directions: string[]` (at most 8, each at most 2000
characters, trimmed), and its `text` (and `swipes[0]`) is the clean text. A message of directions alone is
stored with `text: ""`. `POST /chats/<id>/send` and the cancelled-commit route take the raw typed text and split
it themselves; `PATCH /chats/<id>/messages/<mid>` takes `{ directions: string[] }` (the list to keep; `[]`
clears it) and adds any `[[...]]` typed in an edited `text`. `[[x]](url)` is a markdown link, not a direction.
Single brackets are never directions. Every other reader (the lorebook scan, Litopys, the Dashboard sensor,
export) sees the clean `text`. The prompt carries the directions of the NEWEST player message only, as one part
labelled "Stage directions" (key `stageDirections`) at the end of the request, before a regenerate hint: role
`system` by default, or `user` when the preset says `studio.stageDirectionsRole: "user"`. A chat can leave it
out with `promptBoard.off` containing `stageDirections`. It is not added to an impersonation. A player message
with no words and only directions is no turn of the story in the history (note: the engine sends only a leading system run as the system prompt, so a `system` direction part at the end reaches the model with role `user` on the wire, like the author's note at a depth; the two choices then differ in wording, not in role); the reply to it is written as to a
message that is not there (an empty send).

### Archived chats: `archived` in the chat meta (#263)
`chats/<id>.meta.json` may carry `archived: true` (`PATCH /chats/<id> { archived: true | false }`; absent = not archived). It is a status, not a move: the chat file stays in `chats/`, so everything keyed by the chat id (links in `litopys/links.json`, snapshot books, the Canvas) keeps working. The engine plugin refuses, with `409 { error: "archived" }`, every route that changes the transcript of an archived chat: `send`, `next`, `swipe`, `continue`, `impersonate`, `reset`, `preset` (POST), `messages` (POST, PATCH, DELETE, with `/swipe`, `/swipes`, `/move`). Reading, `PATCH` of the meta (rename, pin, `archived: false`), `fork`, export and `DELETE` of the chat stay open. The page hides an archived chat from the Chats list (the amber Archive row opens them) and Home, shows a banner and puts "Continue in a new chat" where the composer was, and takes the editing controls off its messages. A fork of an archived chat is a normal chat (the fork does not copy `archived`).

The page archives the earlier chat by itself when another chat starts to continue it (a Canvas link, the one-click continue, the new-chat step's Continues): config key `archiveOnContinue` (`true` default; `litopys/config.json`; Litopys settings > "Archive the earlier chat when it is continued"). `POST /litopys/links { chatId, from }` does it in the same call: when the link is new (not the same `from` again) and `archiveOnContinue` is not off, it sets `archived: true` on the earlier chat's meta (nothing else in it changes) and answers `{ links, archived: [<earlier chat id>] }` (`archived` is empty when nothing moved, and absent from an older plugin). The page reloads that chat and shows a toast with Undo (a `PATCH` with `archived: false`). A removed link, an unchanged link and an already archived chat archive nothing. Forks (`parentChatId`) never count. An archived chat's preset and picks are read only in the page too (the engine answers 409).

### Wardrobe slots: `wardrobes` in the chat meta (Block 2)
What a character wears, as fixed slots instead of free text (src/lib/wardrobe.ts). The card holds the base (`studio.wardrobe`). A chat may keep its own start per character in `chats/<id>.meta.json` `wardrobes` (`PATCH /chats/<id> { wardrobes }`, `null` or `{}` clears it), keyed like `spriteOutfits`: `""` the chat's own card, `"@<card id>"` a member of a group (one per character per chat), a voice's name for a voice of a Narrator card. In play the live copy is the Dashboard sensor's worn and held things in the chat's snapshots (`items`, each worn thing with its `slot`, see "Worn and held things" under Dashboard state), so a swipe or a regenerated reply rolls clothes back with the turn; the card never changes in play.
A wardrobe is `{ v: 1, slots: { "<slot>": [ { id, label, state?, shape? } ] }, nearby?: [ { id, label, state?, from, place? } ] }`:
- Slots, in this order: body `hair`, `makeup`, `marks` (up to 12: tattoos, scars, piercings); worn `head`, `face` (glasses, mask), `outer`, `top`, `bottom`, `full` (dress, robe, jumpsuit, armour), `underTop`, `underBottom`, `legwear`, `feet`, `hands`, `accessories` (up to 12), `held` (up to 2). Every other slot holds one item. Only filled slots are written; an empty `slots` is a real answer (everything came off) and is kept.
- An item: `id` (letters, digits, `_`, `-`, up to 24; `w1`, `w2` ... for items made here, a Dashboard thing keeps its registry id `o3`), `label` (up to 120 characters), `state` (optional, any of `wet`, `torn`, `open`), `shape` (optional, 2 to 12 lowercase letters: the shape the user picked for the figure, an id of the slot in `GARMENTS`, src/lib/garments.ts, such as `gown` or `robe`; absent, the shape is read from the label). The colour is never stored: it is read from the label, and a thing that names none is drawn grey. An id is in one place only.
- `nearby`: things taken off, newest first, up to 20: not deleted. `from` is the slot it came from, `place` the scene's place id when known. A card base has none. (In play, what comes off lies among the scene's `layout.objects`.)
- Rules for a change: a one-item slot sends its old item to `nearby`; putting on `full` sends `top` and `bottom` there, and `top` or `bottom` sends `full`; `held` keeps the newest two.
- What a chat shows for a character (`chatWardrobe`): once the sensor has recorded their things, those items (a worn thing in its `slot`, else the slot its words point to; the newest two held things in `held`, since the sensor's holding also lists what is carried); before that the chat's own start, else the card base, else the card's `Attire:` line read into slots. The sensor gets that start as a "Start outfit" block on the turns nothing is recorded for the character yet. Nothing is migrated on disk: the old `outfit` texts stay where they are. "Save to card" (`saveWardrobeToCard`) writes what the chat shows, without `nearby`, to `studio.wardrobe`, and keeps the `shape` of the things the card already had.

### Chat CSS: `css` in the chat meta
`chats/<id>.meta.json` may carry `css`: a string of up to 20000 characters, the chat's own stylesheet (Chat menu > Chat CSS; `PATCH /chats/<id> { css }`, `null` or blank clears it). The chat view scopes every selector to that chat's root (`html`, `:root` and `body` mean the chat itself, so `:root { --tap-h1: #22d3ee }` colours this chat only), drops `@import` and `@font-face`, and mounts it after the global Custom CSS (Roleplay settings) and the character's `css`, so it wins where they disagree. Nothing else reads it; a branch starts with a copy (a fork copies the whole meta), a continued chat does not.

### Chat look: `look` in the chat meta (Molfar.Vertep#630)
`chats/<id>.meta.json` may carry `look`, what this chat has for itself over the theme and the text settings (Chat menu > Looks > Change with Molfar; `PATCH /chats/<id> { look }`, `null` or nothing valid in it clears it; replaced whole): `{ v: 1, colors?: { mainText?, quotes?, italics?, heading1?, heading2?, heading3? }, sizes?: { fontScale?, lineSpacing?, paragraphSpacing? }, font?, hidden?: [ "<block id>" ] }`.
- A colour is `#rrggbb`. Text colours only: a page colour of one chat would fight the app's dark or light side. Sizes are whole numbers in the ranges of the sliders in Appearance: `fontScale` 70 to 150 (%), `lineSpacing` 110 to 220 (%), `paragraphSpacing` 0 to 32 (px). `font` is an id of `LK_FONTS`, `hidden` holds ids of `LK_CHAT_BLOCKS` (both in `src/lib/look/pack.js`). An unknown id or a value out of range is dropped by the engine plugin (`cleanLookMeta`).
- An absent field follows the theme and `settings.ui`; nothing is copied there from a chat. The values are set on the chat's own root (`[data-chat-id]`), so no other chat sees them and a stylesheet wins only with `!important`. A character's own dialogue colour (`colors.dialogue`) still paints its lines.
- `hidden` only keeps a block off the screen: the sensor, quests, notes and the map's route tracker work on. The chat shows "Restore hidden" while the list is not empty.
- Nothing of it reaches the model. A branch starts with a copy, a continued chat does not.

Two neighbours that are not in the chat: a layout's hidden blocks are an optional `hidden` list in the browser's own `vertep.layout.v2.<screen>` (beside the order, folds and sizes; not in `data/`, so neither synced nor in a backup), and a theme made this way is an ordinary entry of `themes` in `library.json` (`{ id, name, builtIn: false, colors }`), switched on through `settings.ui.activeThemeId`.

### Places map: `placeMap` in the chat meta
`chats/<id>.meta.json` may carry `placeMap`, the chat's places map (Molfar.Vertep#454; `PATCH /chats/<id> { placeMap }`, `null` or an empty value clears it): `{ v: 1, nodes: { "<World place record id>": { x, y } }, routes: [ { a, b, minutes?, via? } ], picture?: { id }, at?: "<record id>", labels?: { "<record id>": "<name>" }, icons?: { "<record id>": "<kind>-<n>" } }`. Positions are in board units (the board is 1600 x 1000; values are clamped to 70 from the edge), at most 200 nodes. `routes` are unordered pairs of whole places the story moved between or the player joined by hand (`a` sorts before `b`, no repeats, at most 400, the newest kept); a road may carry `minutes` (the walking time, a whole number 1 to 999999, set from the travel window; at the scale of the map it is on) and `via` (the road's own name, up to 120 characters, no brackets); `picture` is one of `{ id }` (the player's own picture, an asset of the engine's store, `/v1/assets/<id>`, fitted into the board's frame), `{ builtin: "<pack>/<map id>" }` (a ready map of the engine's map packs, `/v1/map-packs/<pack>/<map id>.webp`), or `{ none: true }` (the dotted grid); absent = the app picks a ready map by code from the places; `at` is the whole place the route tracker saw the story in last; `here` is the place the player marked by hand as the one the story is in (`{ id: "<record id>", scene: "<the Dashboard's place line it was marked against, up to 120 characters>" }`): it holds only while the Dashboard names no place of the book and its place line is still that one, then the map treats it as the scene's place (the mark, travel from it, roads), and it is shared by all maps; `labels` are names the player gave places on the map only (1 to 80 characters, spaces squeezed, at most 200): the World record keeps its own name, which the book, the Dashboard and the story use, so a label never changes what a place is; `hidden` is a list of place record ids the player hid from every map (unique, at most 200; a whole place's rooms are hidden with it, a room alone hides only itself; the record and its position stay, so showing it again puts it back), shared by all maps; `hiddenOn` (`{ "<level id, main = the first map>": ["<record id>", ...] }`, #521) holds what the player hid from one map only (a room, mostly), so that map leaves it out and the others still show it, and a map that is removed takes its list along; `icons` are icons the player picked by hand (a file of the engine's icon set: lowercase words and a number 1 to 99, such as `tavern-3`; no entry = the icon the name says; a key the engine has no file for shows the name's icon). More maps in one chat (levels, Molfar.Vertep#473): the fields above (`nodes`, `routes`, `picture`) are the FIRST map, which may also carry `name` (1 to 40 characters, default "Map") and `scale` (`"region"` or `"world"`; absent = town); `levels?: [ { id: "l1", name, scale: "town" | "region" | "world", plan?: "<record id>", nodes, routes, picture? } ]` (at most 12, `id` is `l` and a number, `name` 1 to 40 characters, same rules for `nodes`, `routes` and `picture` as above) are the others. `scale` says how long a board unit takes on foot (town 10 units a minute, region one unit in 3 minutes, world one unit in 40), so a trip says minutes, hours or days; `plan` is the place the level is the plan of (a city's map), which gives that place an Open button and the level a way back. A place stands on a map only where it has a position in that map's `nodes`; a place with none anywhere goes to the map the story is on (a city, village or castle also to the region and world maps); `at`, `here`, `labels`, `icons` and `hidden` are shared by all maps. A road is kept on the map that has both its places. The map on view is not here (`localStorage`, `rp.map.level.<chatId>`). Everything is a view of the World book's place records (`data/world/`): a record that leaves the book leaves the map, its position stays in `nodes` while the 200 cap allows. The window's own position, size and fold are not here (`localStorage`, per chat, per browser). Nothing else reads it; a fork does not copy it. Written by the map window and the route tracker (`src/lib/place-map.ts`).

## Lorebooks: `data/lorebooks/<id>.json`

The id is the file name without `.json`, repeated in `"id"`. A chat uses: every book with
`globalActive: true`, the character's `studio.embeddedLorebookId`, every id in the character's
`studio.linkedLorebookIds` (in a group chat: every member's, filtered by the group's `memberBooks`, plus the
group's own books), the books bound to the active persona, and the chat's own world book (the chat meta's
`worldBookId`, below).
Links live on the card (or the group) only; the book's old `linkedCharacterIds` field is not read.

### Book fields
| Field | What it is |
|---|---|
| `id`, `name` | Id (= file name) and display name. |
| `globalActive` | `true`: in every chat. |
| `linkedCharacterIds` | Old field, not read (see above). |
| `entries` | The entries, below. |
| `settings` | Scan settings: `scanDepth` (messages scanned for keys), `contextPercent` (the room starts at 25% of the context; a number above 25 raises it, a lower one does nothing) and `budgetCap` (a hard limit in characters, 0 = none), `minActivations` (fewer entries fired: scan deeper into the chat until this many fire), `minActivationsDepthMax` (how deep that may go, 0 = the whole chat), `maxRecursion` (scan rounds in all, the first included; 0 = 3), `insertionStrategy` (`character_first`: entries of the character's books come first and claim the budget first; `global_first`: global books first; `evenly`: by `order` only), `caseSensitive` (regex keys ignore it), `wholeWords`, `groupScoring`, `recursiveScan`, `includeNames` (the scan reads "Name: text", so a name can be a key), `overflowAlert` (kept for imported books, nothing reads it), `wordForms` (Cyrillic keys match every form of their words, and a key that is a name, some word of 4+ letters written with a capital, also matches the same name in the other script by its phonetic spelling: `Kael` fires on "Каел", "Каелу", and `Каел` on "Kael"; absent = on). Copy them from `_example.json`. |
| `vectorized` | Settings for entries with `status: "vectorized"`. `topK`: the most entries of this book a message may let in by meaning (default 10). `thresholdMode`: absent or `"auto"` = an entry fires when its cosine to the message stands out from the book's other vectors (mean + 2 standard deviations, at least +0.10 and never below 0.25; a book with fewer than 4 vectors uses 0.55); `"fixed"` = fires at `scoreThreshold`. Without `"fixed"`, `scoreThreshold` is ignored (every book carries 0.35 from before; it was a number for one model). `embedding` and `queryMessages` are kept for old files and not read. An entry's vector is made from its title, text and keys, and cached in `.cache/lorebooks/.vectors.json` as `{hash, vector, m}` (compact, rounded to 4 decimals; a cache that does not fit in about 2 MB goes on in `.cache/lorebooks/.vectors.p2.json`, ... with `"_more"` in the main file; a failed write leaves `.cache/lorebooks/.vectors-error.json` `{ at, error }` until the next good one, #267) (`m` = the model; a vector without `m` or with another model than the message's is not used). A vector lets an entry past its primary keys only; its secondary keys still apply. |
| `isEmbedded` | The book came inside a card. |
| `formatTemplate` | Optional wrapper for each inserted entry: `{{original}}` marks the entry's text (`[Lore: {{original}}]`); empty = unwrapped. |
| `folderId` | Library folder. |
| `folders` | Optional list of entry folder names (strings, same rules as an entry's `folder`; a path lists a nested folder, its parents exist without being listed) that exist even with no entry in them, so a new folder can start empty. An entry's `folder` that is not listed still shows its folder; a name listed with no entries shows an empty folder. Written by the editor's New folder and Move to folder; leave it out when you file entries by script. |
| `folderTones` | Optional map of folder name to a colour: `sky`, `emerald`, `violet`, `pink`, `teal` or `slate` (no entry = amber). Cosmetic only; a name that is not a folder, or a colour not in the list, is dropped on save. Set by the folder menu's Rename or recolour. |
| `ownerChatId` | Set only on a chat's world book (World DM): the chat that owns it. Such a book is never in the Lorebooks library or any picker; only that chat scans it (through its meta's `worldBookId`), a fork gets its own copy and deleting the chat deletes the book. Never set it on another book. |

### Entry fields
| Field | What it is |
|---|---|
| `uid` | Number, unique in the book: 1, 2, 3… Never renumber: timed effects and vectors key on it. |
| `title`, `memo` | Name and a note for people; not sent. |
| `keys` | Words that fire the entry, matched as whole words. Ukrainian and Russian keys match every form of their words: one base form is enough (`вежа` fires on `вежі`, `вежу`, `вежею`); a key of several words fires when those words stand side by side in that order, each in any form (`Червона Вежа` fires on `до Червоної Вежі`). Words of 3 letters or fewer match only exactly. |
| `keysRegex` | `true`: keys are regular expressions. |
| `secondaryKeys`, `selectiveLogic` | Optional second key list and how it combines with `keys`: `AND_ANY`, `AND_ALL`, `NOT_ANY`, `NOT_ALL`. |
| `moreKeys` | Optional (Molfar.Vertep#547). Up to 4 more key blocks, `[{ "logic": "NOT_ANY", "keys": [...] }]`, with the same four rules. Every block, the secondary keys included, must hold; a block with no keys says nothing. For "either of these" use one `AND_ANY` block. They apply to a hit by meaning too. |
| `sceneFilter` | Optional (Molfar.Vertep#547). `{ places, placesExclude, present, presentExclude, times, weather, weatherExclude }`: the entry is eligible only in such a scene, whatever its status (constant and sticky included). Inside one list any word is enough; every filled list must hold. Read from the Dashboard's newest snapshot on the line (`clock.place`, `placeId`, `present`, `clock.band`, `clock.weather`), so a move written now counts from the next reply. `places` are NAMES, not record ids (a book is shared by chats): matched against the place line, the registry's spellings and the World DM's record with every place it is `inside`, so a room counts as part of its building and not the reverse. `present`: character names, any spelling the registry knows; the user's character is not in the Dashboard's list. `times`: `dawn`, `morning`, `late morning`, `day`, `evening`, `night`. `weather`: words looked for in the weather line. `...Exclude: true` turns a list into "except". A part of the scene nobody read holds an "only" condition back (blocked reason `place`, `present`, `time` or `weather`, `detail: { want, have, exclude, unknown? }`) and lets an "except" one through. Omit the field when there is no condition. SillyTavern export carries both fields as `extensions.molfar_more_keys` and `extensions.molfar_scene`; other apps ignore them. A card book also carries `molfar_latch`, `molfar_keys_regex`, `molfar_word_forms`, `molfar_folder` and `molfar_memo`. A backup zip restores each book from its own copy (`_studio.native`, also read when one book file from the zip is imported by hand) and repoints speaker filters by card name (`_studio._filterNames`, Molfar.Vertep#550). |
| `status` | `"normal"` fires on a key, `"constant"` is sent every message (keep those few and short), `"vectorized"` fires by meaning. The source of truth: never write the old `constant` boolean. |
| `content` | The text inserted when the entry fires: short, concrete, one topic. |
| `enabled` | `true` or `false` (a boolean, not a string). |
| `position` | `before_char` or `after_char` (around the character definition), `before_em` / `after_em` (around the example dialogues), `before_an` / `after_an` (around the author's note; without a note they go in at depth 4), `at_depth` (inside the chat, `depth` messages from the end). When the preset has no place for a position, the entry joins the end of the system block. |
| `depth`, `role` | For `at_depth`: how deep, and as which role (`system`, `user`, `assistant`). |
| `order` | Higher is inserted later (closer to the end) and wins when the budget runs out. Default 100. |
| `probability` | Percent chance to fire when keyed; omit for always. |
| `group`, `groupWeight`, `groupPrioritize` | Entries in one group: only one fires, picked by weight or priority. |
| `folder` | Optional. The folder the entry sits in on the book's Entries tab: a folder path: up to 16 levels joined by `/` (three in earlier versions) (`Places/Taverns`), each level one line of up to 60 characters; a backslash counts as `/`, empty levels are dropped, deeper levels are cut. Missing or empty = no folder. A folder is its path (no folder objects, no ids): it exists while an entry carries it (or a path below it) or the book's `folders` lists it, and a parent exists as soon as a folder below it does. The tab shows folders in natural order, level by level (`00 - Core` before `05 - Characters`, a folder right before the ones inside it). It only tidies the list: the prompt engine never reads it, it does not touch `order`, and it is not `group` (above: one entry of a group fires). To file a whole book: set `folder` on each entry when you append it. Books and exports from before folders have none and read as before. |
| `sticky`, `cooldown`, `delay` | Timed effects, in messages: stays on, waits before firing again, waits before the first firing. `cooldown` counts from the firing, or from the end of `sticky` when the entry has one; a swipe or a regenerate of the reply the entry fired on does not hit it (chat meta `wiTimed.cooldown[id].fired`). |
| `latch` | Optional. `true` = "stays on once it has fired": after the entry's keys have hit once in this chat (an earlier window of the chat, scanned the way the entry's own scan depth would have seen it), it keeps firing on every later reply, even when the words have left the scan window. Worked out from the chat at every scan and never stored (`activateWorldInfo` `latchOf`), so cutting or swiping away the message that set it off ends it, and a new chat starts without it. It needs keys (a constant entry is always on; a vector-only entry has no keys to hit). It skips the chance roll, the cooldown and the recursion delays like a sticky entry, but not a delay, a speaker filter or a secret the speaker does not know. A row says `via: "latch"` with `since` (the index of that message in the chat) and `key`. Missing = off; ST exports carry it as `extensions.molfar_latch`. |
| `characterFilter`, `characterFilterExclude`, `tagFilter`, `triggerFilters` | Fire only when the speaking character is in `characterFilter` (ids or names) or has a tag from `tagFilter`; `characterFilterExclude: true` turns it into "never for them". `triggerFilters`: only on these generation types (`normal`, `continue`, `impersonate`, `swipe`, `regenerate`, `quiet`). Empty lists = no filter. |
| `secret` | Optional (Molfar.Vertep#416): `{ knownBy: [names], cover: "text", reveal: [words], happens?: "one sentence" }`; present = the entry is secret. `happens` is a happening the Dashboard sensor watches for ("Jane is made to eat a clam", at most 160 characters; at most 8 entries are watched per chat): the sensor's prompt gets it as one more line with the entry's id and its report may name the id in `happened`, which the snapshot keeps; everyone in that snapshot's `present` then learns the truth (`how: "happened"`, `word` = the sentence). It needs the Dashboard with its own sensor call; fast mode does not carry it. A reply spoken by one character gets `content` only when that character knows it; anyone else gets `cover`, or nothing when `cover` is empty (held back with reason `secret`). A reply that voices several characters (a group narrator or append turn, a card whose names are more than one: name, `data.name`, Soul characters) gets `content` plus `[Secret: only A and B know this. Everyone else knows it only as: <cover>. Nobody else may act on the truth.]`. Impersonation speaks as the persona. Who knows, per chat, computed at every scan and never stored: `knownBy` (from the start); heard: a message of the active line (or the pending text) whose text matches a `reveal` word (the scan's own key matcher) teaches its author and everyone in the Dashboard's `present` for it (a player's message: the snapshot of the reply that answers it; the newest: the latest snapshot; no snapshot: the author only); plus `lore-known/<chatId>.json` `{ v: 1, add: { "<bookId>#<uid>": [names] }, remove: { ... } }`, kept by `POST /lore-known { chatId, entry, who, op: "add" \| "remove" }` (a removal beats the other three). `GET /lore-known?chatId=` lists the chat's secret entries with `knowers: [{ name, how: "start" \| "heard" \| "manual", word? }]` and `people` (names to suggest). Names match case-blind, or as a whole-word part of a longer name ("Yae Miko" in "Sugar Mommy \| Yae Miko"). The cover also replaces the content in recursion. Fired rows carry `secret: "known" \| "cover" \| "marked"` and `knowers`. SillyTavern export: `extensions.molfar_secret`. |
| `nonRecursable`, `preventFurtherRecursion`, `delayUntilRecursion` | How entries trigger each other. |
| `scanDepthOverride`, `caseSensitiveOverride`, `wholeWordsOverride`, `wordFormsOverride`, `groupScoringOverride` | Per-entry overrides of the book settings; `null` = the book setting. `wordFormsOverride: false` makes a Cyrillic key match only the exact text (and turns the cross-script name match off). |
| `ignoreBudget` | Insert even when the budget is used up. |
| `matchSources` | `{ description, personality, scenario, persona }`: also scan these texts for keys. |
| `automationId` | SillyTavern's quick-reply automation id. Kept for import and export; Roleplay does not run it. |

The built-in agent never writes a book's file: a new book, and every edit, goes through the card operations
(`/card-ops/preview` and `/card-ops/apply`, skill `lorebook-craft`), which show the user the change and write on
their yes (Molfar.Vertep#643).

## World DM: `data/world/`

The World DM plugin (`plugins/world/`) keeps the world around the characters for one chat. Off unless the
player switches it on for that chat. It writes:

- `lorebooks/world-<chatId>.json`: the chat's world book, a normal lorebook with `ownerChatId`. One entry per
  record, `memo` `world:<recordId>` (`world:n3 (retired)` once retired), `keys` = the name and aliases (a model-written alias that is a bare common noun of a place or a thing, such as "kitchen" for "DST kitchen", is dropped by `weakKey`; the keeper and the key builder ask for the story language plus English twins),
  `content` = "Name: text" (a retired record: "Name (gone from the story): text", #428). The DM rewrites only entries whose memo starts
  with `world:`; any other entry in the book is left alone. `mutes` (#428, only when there is one): `["<book id>#<uid>"]`, the card lorebook
  entries linked to retired people (`bookMutes`); the engine plugin's scan skips them, only in the chat that owns the book (`ownerChatId`).
- the chat meta's `worldBookId`: names that book; the engine adds it to the chat's scope before every reply.
- `world/state/<chatId>.json`: `{ v: 1, chatId, bookId, settings: { level, everyN, recordsEveryN, stagnation,
  onTransition, onPlace, insert, textMax, changesMax }, lastKey, levelKey?, lastPlace?, nextId, entities: [{ id, kind, name, aliases, text, status, uid, at? }], nextFront,
  fronts: [{ id, name, goal, clock, size, status, stirred?, at?, by? }], event, direction?, transitionKey?, log: [{ at, key,
  reason, changes, fronts, summary }], lastRunAt?, lastModel?, lastError? }`.
  - `entities[].lore` (optional, Molfar.Vertep#569, phase 4): what the player asks of the lorebook scan for the record, in the lorebook entry's own field names: `secondaryKeys` (up to 12 words) with `selectiveLogic` (`AND_ALL`, `NOT_ANY` or `NOT_ALL`; `AND_ANY` is the default and is not stored), `moreKeys` (up to 4 `{ logic, keys }` blocks), `sceneFilter` (`places`, `present`, `times` of dawn, morning, late morning, day, evening, night, `weather`, each list with an `...Exclude` flag), `latch`, `sticky` (messages), `order` (not stored at 100), `ignoreBudget` and `folder` (up to three levels, 60 characters each). `entryOf` writes each into the entry of the world book (a field the record lacks is removed from the entry, which is the plugin's own); `GET /world/book?chatId=|worldId=` returns the book the records make, for the Try it box (the engine's `wi-test` reads it). The DM never writes `lore`; a rollback keeps it with the player's other edits of a record. A retired record's `order` is 50 whatever `lore.order` says.
  - `fronts[].by` (Molfar.Vertep#569): `"player"` on a front the player wrote or changed by hand (`PUT /world/fronts`), with `at`; a rollback keeps such a front. `frontsDropped` (optional): `[{ id, at }]`, fronts the player deleted, so a rollback does not bring them back. `deckEditedAt` (optional): when the player last wrote the events deck (`PUT /world/deck/cards`); a rollback after that keeps the deck as it is. A front's `size` is 4, 6 or 8, `clock` 0 to `size`; at most 8 active fronts, at most 24 deck cards of up to 400 characters. A saved world of the library (`world/library/<id>.json`) holds `fronts` and `deck` the same way.
  - `regIds` (optional): `{ "n3": "p7" }`, the entity registry person (`registry/<chatId>.json`) of each NPC `person` record. A card
    character or the user (registry source `persona`, `card`, `soul`, `group`) is never recorded as an NPC, whatever the spelling; an NPC
    spelled two ways is one record (the second spelling joins its aliases). A thing's `holder` and the keys of `carry` are written
    as the person's name in the Dashboard (its `personIds`), else the registry name; the user's character is the key/holder `user`.
  - `stirred` (a front, optional, #155): `true` after a code tick rolled 5-6 on a d6 for that front. The next full DM run names the front in its
    input ("Stirred since the last look ...", worded by the clock stage) and then lets the flag go. Set only when the profile's `clocks` is `code`.
  - Code clocks (profile option `clocks: "code"`): every `clockEvery` replies read, each active front rolls a d6 (`tickClocks`, seeded by chat and the run's
    `upTo`, so a rerun rolls the same): 1-2 nothing, 3-4 +1 segment, 5-6 +1 segment and `stirred`. The model's own tick ops are ignored.
  - Secret threads (Molfar.Vertep#545): `settings.secrets` (0-3, 0 = off), `settings.hintEvery` (0-30 replies, default 6, 0 = events only),
    `settings.secretShow` (a mark under a hinted reply). State, all optional: `secrets` `[{ id: "s1", idea (300), surfaced: [up to 4, each 240, no line twice], hint (320; 200 before 4.186.0; a longer text is cut at a sentence or word end by `cutWhole`),
    status: "active"|"done", by: "dm"|"player", at, hintAfter?, hintedAt?, editedAt? }]`, `nextSecret`, `secretOrigins` (the last 2 events'
    thread ids, "" = not a thread's; an event may be a thread's only when both are ""), `secretMark` `{ after, id }` (the message the last
    hint followed; `id` "" only starts the clock), `secretLog` (last 30 `{ at, what, id, why?, text? }`), `secretNext` (the player's
    "send next"), `secretGone` (dropped by the player, kept out by a rollback). `secrets`, `nextSecret`, `secretOrigins`, `secretLog` are
    core keys of the rollback. The text leaves the plugin only through `GET /world/secrets`; `GET /world/state` has `secrets: { count,
    nextIn, held }`. A saved world of the library keeps the settings, never the threads. The dice log gets `{ kind: "secret" }` rows
    with no content.
  - A hard event set up one reply ahead (Molfar.Vertep#606): `settings.leadUp` ("on", "off", "" = the profile's `options.leadUp`,
    true by default; levels director, antagonist, anime, fanservice), `settings.leadShow` (a mark under such replies). The first request gets
    the set-up note and the event gets `seedAfter` (the message that reply followed; `seedSwiped?` counts its swipes); `sent` stays 0 until
    the event itself goes out with the next request. A run in between neither judges nor replaces it. The dice log gets
    `{ kind: "event", stage: "seed" | "land", inserted }` rows (a hard event sent with the lead off is "land"), never the event's text. The
    state route answers `leadUp` (absent where it cannot work) and `eventStage` ("seed" | "land") for a waiting hard event.
  - Events that fit the scene (2026-12-23): `settings.fit` (true by default, old chats too; false = only the level and the pause decide, as before).
    Every event has a `size` (`small`, `medium`, `big`), `gives` (what it leaves to those present: `closer`, `friction`, `comic`, `chore`,
    `past`, `news`, `choice`, `clue`, `obstacle`, `danger`) and `lean` (the story type it came from). `SCENE_KINDS` gives each of the 27 kinds of
    a scene a mood (`still`, `quiet`, `open`, `loud`) with the largest size it carries; `capOf` lowers it to medium during the pause and, outside a
    `loud` scene and below Total chaos, in the first 8 replies or when nothing smaller came since the last big one. The code draws the size and the purpose before the run and tells the DM.
    State, all optional: `later` (a big event waiting for a scene that carries it: `{ text, n, at, gives?, lean?, asked? }`, `n` = the reply it was
    written at, `asked` = the scene the DM was asked about it in; let go after 40 replies), `signs` (smaller events since the last big one), `quietRuns`, `pick` `{ kind, start }` (the player's word on this scene, until the
    Dashboard reports a new one), `story` `{ type, own?, near: [up to 4], by: "dm" | "player" }` (the player's word goes over `read`; without either: the cards' tags;
    `type: "own"` is a genre of the user's own, `own` = its `{ id, name, text }` as of the last save, see `world/genres.json`),
    `read` `{ open, at, type?, near?, about?, style?, by?: "player", tries? }` (what the DM took from the card: `open` = the greeting it read as
    `id#swipe`, `about` and `style` at most 600 characters, `by` = they are the player's words, `tries` = failed calls, two at most), `fitLog` (last 40
    `{ at, n, src: "run"|"event"|"life"|"cast"|"later"|"read", what, kind?, size?, was?, max?, why?, draw?, gives?, lean?, reason?, who? }`, never an
    event's text). `later` and `quietRuns` are core keys of the rollback. A major life roll and a big return are made smaller in the dice log
    too (`was` = the size before, `scene` = the kind). `GET /world/fit?chatId=` returns the view and the log; `PUT /world/fit { chatId, kind?,
    story?, read? }` sets the player's word (`kind: ""` = the Dashboard's, `story: null` = the DM's or the tags', `read: { about, style }`).
    `POST /world/read { chatId, lang?, again? }` = one model call that fills `read`; it answers `skipped` when there is nothing to read. `GET /world/state` has `fit: { on,
    kind, by, sensorKind, dmKind, max, why, story, autoStory, later, read, canRead, readDue, genres }`.
  - People of the card for the DM: with `settings.fit` on, a full run above the chronicler also gets up to 6 people whom the chat's cards
    name and who are not in the scene, with the card's own lines about them and how many replies ago they were last named. Nothing is stored.
  - The pause after a big event (Molfar.Vertep 2026-11-23): `settings.breather` (replies, 0-20; -1 or absent = the profile's `options.breather`,
    default 4; 0 = no pause) and `breath` (optional, `{ after }`: the key `<id>#<swipe>` of the message the reply that carried the last big
    event followed). A big event is a hard DM event or a `major` life roll that was sent. That reply and the next `breather` replies are
    the pause (`pauseLeft`): a waiting hard event stays pending (`sent: 0`), a major life roll is logged with `inserted: false, held: "pause", pause`.
    Soft news, minor and notable life rolls, the dice on the action and people coming back are not held. A swipe of the carrying reply drops
    the mark (it is set again if the new reply carries one); a mark whose message is gone holds nothing. While it lasts the DM's input says
    so, and that an event sent now should be an aftermath or a clue. The state route answers `breather` (in force) and `pause` (replies left).
  - `level`: `off`, `chronicler` (records only), `living` (fronts tick off screen, soft news), `director` (shown as
    "Storyteller" since Molfar.Vertep#502; the id stays), `antagonist`, `anime` (Molfar.Vertep#500: anime fantasy, the extraordinary
    enters an ordinary story by omen, sign and reveal), `fanservice` (Molfar.Vertep#506: light situation comedy made from the scene;
    hard events, none in a fight), `chaos` (a hard event for the next reply). `antagonist`, `anime` and `chaos`
    also send events, the life die and the pacing die in a fight; the check of an action rolls in a fight at every level that has it. The built-in `anime` profile has `options.eventByClock` on unless the player turned it off.
  - The check of an action (`settings`, empty = the profile's `options`): `dice`, `diceStat`, `diceChance`, `diceTilt`, `dicePace`, and since
    2026-12-24 `diceWhen` (`ask`, `tense`, `any`; default `tense`), `diceFit` and `diceGuard` (`on`, `off` or empty in a chat, booleans in a
    profile; default on). `diceLife` is the world's own die and needs no `dice`: `lifeApart: true` (set by code the first time either is
    saved) says so, and without it a number left from an older version stays silent while the dice are off. `lifeShow` (`on`, `off`, empty =
    as `diceShow`) marks the replies the world broke into.
  - `world/dice/<chatId>.json` is `{ v, rolls, next? }`. A roll of an action also has `scene`, `mute` (no roll: `scene`, `directed`, `event`,
    `player`), `from: "player"` with `odds` (`even`, `good`, `bad`), `price` (`small`, `medium`, `big`) with `priceWhy` (`scene`, `story`,
    `pause`), `run` (failures in a row before it), `plus` and `floor` (raised to `yes_but`). `next` is the player's word on the next roll,
    `{ pick: "roll" | "none", odds, set, used?, by?, swipe?, at }` (`swipe`: only for the reply being rewritten), written by `POST /world/dice { chatId, pick, odds?, swipe? }` just before the reply is asked for.
  - Profile blocks (`world/profiles/<id>.json`, `blocks`): `keeper`, `level`, `shared`, `event` and, at the levels with events,
    `life` (Molfar.Vertep#500): what each size of the "life intervenes" die means, one line each, `minor: ...`, `notable: ...`,
    `major: ...`; a missing or broken line keeps the level's default (`lifeBlock`, `lifeTiers`). Each level has its own defaults
    (the antagonist keeps the old text; the director's major turn fits the genre and is a danger only where the story already is one).
  - Triggers: `everyN` = after that many new replies (1-50, default 5); `stagnation` = when the scene stood still
    that many replies (0 = never, default 6; x2 at home, x0.5 on the road, paused in a fight); `onTransition` = right
    after a time skip. The last two need the Relationship dashboard. Nothing runs in an explicit scene.
  - On by default (4.78): a chat with NO state file counts as switched on at `chronicler`; its first run writes
    the file and starts reading at the last `everyN * 2` messages. A state file with `level: "off"` is what keeps a
    chat off. A chat whose cards are all `extensions.molfar_card_type: "assistant"` is not switched on by itself.
  - `recordsEveryN` (0-50; 0 = same as `everyN`): how often the records are written. Below `everyN` the extra runs
    are records-only (no fronts, no event). `onPlace` (default true): a records-only run, reason `place`, when the
    Dashboard's `clock.place` differs from `lastPlace` (compared without case or punctuation) and at least two
    replies are unread. `levelKey` = the newest message a full run read (fronts and events count from it);
    `lastPlace` = the place the last run saw.
  - `textMax` (200-3000, default 900) is the size of a record's text (a retired one keeps 40% of it, at least 240);
    `changesMax` (4-20, default 12) is the changes one run may make. Both are named in the DM's prompt (the
    `{changes}` and `{text}` marks of the keeper block) and enforced by code.
  - Groups and members (#184 P7). A record of kind `group` or `place` may carry `members`: the names of the people who
    belong to it (at most 30, each up to 80 characters, each once; a list that is sent replaces the old one, `[]` clears it).
    Only the player sets it (the Records tab, `PUT /world/records`); the DM neither writes nor asks for it. Litopys reads it
    as a group named like the record (`docs/DATA-FORMATS.md`, "Groups"); a retired record is not read.
  - Places, things and carry (4.78, #176). Records of kind `place` may carry `size: "spot"` (a room or corner) and
    `inside` (the name of the bigger place it belongs to); a `thing` may carry `holder` (a person's name) or `place`
    (a place's name), never both. Names, not ids: code matches them to records by name or alias, without case or
    punctuation. A place also has `visits` (counted by code when the Dashboard's place changes). All optional.
  - `carrySource` (`sensor` default, or `dm`): who keeps what the characters wear and hold. `sensor`: the Dashboard
    sensor's own `outfit` (split into items at commas, `;`, "and", "і", "та", "и") and `holding` for each character in
    the scene; the DM is not asked for `carry` and its `carry` is ignored. `dm`: the DM's `carry` lists as below.
    Places and things (records) are always the DM's. `GET /world/here` gives `carrySource`, `carry` (from the chosen
    source; sensor entries have `hands`, the text of `holding`, and `nearby`: the objects the sensor saw lying in the scene
    (`layout.objects`, as "item (where)"), minus the things that have a record; the same list for every present
    character, shown on the Dashboard only, never put into the reply prompt) and `sensor` (always the sensor's lines, to compare).
  - A place may also carry `background`: the id of a picture in the app's Backgrounds library. Only the player (the
    Places tab) or the app after a generated set sets it; the DM's replies cannot. With "Change the background by
    scene" on, a scene in that place shows the picture (a spot without one takes its place's);
    `GET /world/here` gives it as `background`. The set planner is given each place's other names and its parent.
  - `carry`: `{ "<character>": { wearing: [..], carried: [{ what, where? }], nearby: [..], at } }` for the user's
    character and the cards' characters only; lists are cut to 12 items (nearby 8, 60 characters each). The DM sends
    `carry: [{ who, wearing?, carried?, nearby? }]`; a list that is sent replaces the old one, one left out stays.
  - `lastChange`: `{ at, ids, carry }`, the record ids and characters the last run changed (the Dashboard's counters).
  - The world book entry of a spot or a placed thing says where: `Ceramic vase (held by Mei): text`.
  - Hook part "World · here" (a prompt part, board key `plugin:world`, never in an explicit scene): the record of the
    scene's place (a spot is cut short, with its parent's first sentence), the things placed there, and what the
    people in the scene wear and carry, at most 900 characters, no model call. No place match and no carry: nothing.
  - `GET /world/here?chatId=` returns `{ on, scenePlace, place, parent, spots, things, held, asleep, carry, present,
    changed }` for the Dashboard.
  - Run `reason`: `every`, `records`, `place`, `stagnation`, `transition`, `manual`, `start`, `deck`, `keys`.
  - `insert`: `false` keeps the DM running but sends the story model no events (also the chat's prompt board key
    `plugin:world`).
  - `lastKey` = `<messageId>#<swipe>` of the newest message the DM has read; `kind` is `person`, `place`, `group`,
    `thing` (4.133: `fact` is read only, so an old note still shows; the DM, the Start recipes and the form no longer write one, and a kind
    nobody knows drops the record instead of making a note); `status` `active`, `past` (retired: kept, text cut to two sentences; `gone`
    `{ events, cards, groups }` says what retiring took with it (#428, `retireEffects`): the events deck's cards that named it, the cast deck's
    cards tied to the person or of the group's faction, the groups the person left; a restore by hand puts the person back into those groups,
    the cards stay dropped; the DM's and the player's retire both do it) or
    `dormant` (put to rest by the tidy-up; out of the book and the DM's input, `restore` wakes it); `uid` = its entry in the world book.
  - A front: `id` f1.., a goal and a clock `clock`/`size` (`size` 4, 6 or 8; full = the goal comes true).
  - `recent` (Molfar.Vertep#506, optional): `[{ text, at? }]`, the last 5 events the story showed (a run answered `delivered: true`),
    oldest first, text up to 200 characters; the DM's input lists them and asks for a different kind of thing. A core key: undoing a run
    restores it. A missed event is not added.
  - `event`: `{ text, hard, sent, retried, swiped?, at?, sentAt?, after?, seedAfter?, seedSwiped?, place?, placeId? }` or null (`swiped`, #428: how many times the player
    swiped away the reply that carried it; at 2 (`EVENT_SWIPES`) the event is dropped; a deleted or failed reply is not counted): added after the chat history
    of the next reply (`sent` counts the replies that carried it); the next run checks the story, sends a missed one
    once more, then drops it. The check reads the messages after the carrier (`after` = the message the carrying reply
    followed), also the ones a sweep already took (`eventSince`, the first 6, as "Already read in earlier runs");
    `place`/`placeId` are where the story was when it was written: a missed event waiting for its second send is
    dropped by the `llmRequest` hook when the Dashboard's place is another one (`retryStale`).
  - `direction`: the scene direction the DM named last (used when the Dashboard has none); `transitionKey`: the
    Dashboard snapshot of the last time skip it ran on.
  - Cast (#424, 4.131). A `person` or `group` record may carry `relation` (`ally`, `family`, `rival`, `enemy`, `neutral`) and `weight`
    (0 acquaintance, 1 friend or rival, 2 family, partner or central; no weight = what the relation says: family 2, ally, rival and enemy 1,
    else 0). A `person` may also carry `swapWith: { book, uid, title }` (the lorebook entry whose title is their name, found by code; a bench `link` is the other way to have one), `swap` (`"on"` = the record speaks for that entry and the world book's `mutes` skips it in this chat; `"off"` = the player gave it back, the DM is not asked again; absent = not yet) and `swapTries` (1 to 9, runs that offered the entry's text without the DM rewriting the record; at 3 the offers stop). The DM sees the entry's text in its input ("Lorebook text of people in this run") for up to 4 people it reads in full, and an add or update of the text after that sets `swap: "on"`. A person may also carry `link: { book, uid, title }` (the lorebook entry it is: a link, not a copy; the entry keeps firing by its
    keys; a stub of weight 1 or more is always in the prompt, the heaviest 8) and `noReturn: true` (the player switched "bring back automatically"
    off). `status` may be `dormant` (put to rest by the tidy-up of a later release: out of the book, off the bench; `restore` wakes it). Settings:
    `cast` (`off` | `rare` | `normal` | `often`; absent = `off`, so a file from before stays off; a new chat starts on the profile's `options.cast`,
    default `normal`) and `castShow` (a mark under the reply, for testing). State: `entrance` (a person coming back: `{ id, name, band: small | medium
    | big, silence, via: silence | life, sent, retried, n, roll?, d?, mod?, weight?, threshold?, tier?, seen?, floor?, after?, sentAt? }`; one at a time, rides like the
    event: `sent` counts the replies that carried it, `after` is the message the carrier followed, a carrier that is gone sends it again) and
    `lastEntrance` (`{ id, n, band, ok, res }`, `res` = `came` | `mentioned` | `missed` and `ok` is true only for `came`; an older file with `ok` alone reads as came or missed; the gap before the next one is counted from `n`, the number of replies then). Both are in the
    rollback's core keys, and so is `castWait` (`{ n }`, #496: the reply count at which a due person began waiting for a scene boundary; up to 6 replies, setting `castBoundary`, default true; nothing waits when neither the Dashboard nor the Direction director can say). A person is on stage in a message when the Dashboard's scene for it names them (the registry id first, else the name; a far person who texts or calls is in
    the scene too, with a `contact`). A message with no Dashboard snapshot counts by its text instead: a name or alias (a name the registry gives to someone else is
    dropped). With a snapshot a name in the text is only a mention (4.132.2). Two silences, looking back 400 messages: `stage` = replies since the person was last on
    stage (it drives the threshold and the roll) and `mentioned` = replies since they were last named or on stage (shown, never more than `stage`). Without a
    Dashboard the two are the same. The judge reads the carrier reply: on stage = `came`; only named (needs a snapshot) = `mentioned`, no second try; neither = a
    stricter second try, then `missed`. After a medium or big return that ended as `mentioned` the gap to the next one is half (rounded up) and its band is at
    least medium (`floor: true` on the entrance; the die's own roll is kept).
    Threshold: Rare 60, Normal 30, Often 15, times 0.75 to 1.25 fixed per person and chat. Roll: 2d6 + 0 to 3 (a step per half threshold of
    silence past it) + weight; 6 or less small, 7 to 9 medium, 10 and more big; the Life die gives its tier's band (minor small, notable medium, major big).
    Each return is a line of `world/dice/<chatId>.json`: `{ kind: "cast", id, who, via, band, silence, threshold, weight, d, mod, total, tier?, retried?,
    result?: came | mentioned | again | missed, seen?, floor?, n, last, lastSwipes, op, inserted }`.
  - Routes: `POST /world/bench {chatId, lang?}` (one build call over the enabled, non-secret entries of the chat's cards' books; `people: [{ entry, name,
    aliases, line, relation, weight }]`; adds linked records or the link to a record the world already has) and `GET /world/cast?chatId=` (Frequency, each
    person's silence and threshold, the entrance, the last one, how many entries could be adopted). The Start draft gets a step `{ bench: true }` (before the
    fronts) unless `bench: false` is sent.
  - Book (#424, 4.133). A `thing` may carry `why`: `clue`, `hidden`, `promise`, `gift`, `weapon` or `contested` (the DM writes it in `add` and
    `update`, "" clears it; the form has it). The tidy-up (`tidyBook`, setting `tidy`, default true; a switch in the chat's World DM panel) runs
    from `updateRoute` after settle, at most every 10 replies and not in a chat under 10 replies: an active thing that was in the last pass's
    list (`state.tidy.seen`; a younger one is judged next time), is named by fewer than 3 of the last 10 replies (its name or an alias, read
    from the chat), is not pinned, has no `why` of `clue`, `hidden` or `promise`, and does not belong to a named character (its `holder` is the
    player's character, a card character or an active person record, or the Dashboard has it in `scene.chars[..]` holding or items) goes to
    `dormant`. A `dormant` thing named by 2 of the last 10 replies, or named again by the DM, is `active` again. The first pass of a chat only
    takes the list; "Tidy now" (`POST /world/tidy`) runs at once and, with no earlier pass, judges every thing. People, places and groups are never
    put to rest. State: `tidy { n, seen }` (the reply count of the last pass and the things it saw) and `tidyLog` (up to 60 lines `{ at, n, id,
    name, act: archive | wake, count, via: code | dm, why? }`), both in the rollback's core keys. The sweep no longer offers the objects lying
    around (only places). Step 0 of the DM's memory: `signals` (up to 200 lines `{ at, op: add | edit | pin | retire | restore | delete | swipe | reject | kept, kind, name,
    madeBy, text?, lenBefore?, lenAfter? }`), written by the records route for a chat (not for a saved world), never rewound. `swipe`, `reject`
    and `kept` have `kind: "event"` (#428), the event's first words as `name` and its text: a swipe of the carrying reply, the event dropped
    after two, an event the DM judged delivered. A name whose newest
    signal is `delete` is not recorded again by the DM (`removedNames`; code drops the add) and the newest 30 are told to it as "Do not
    record (the player removed): …". Routes: `GET /world/tidy?chatId=` (`on`, `every`, `replies`, `next`, `first`, `active`, `asleep`, `log` newest
    first), `POST /world/tidy {chatId}` (a pass now; also `archived` and `woken` names). `GET /world/state` also has `kinds` (active records per
    kind), `notes` (active old notes) and `archive` (every record that is not active).
  - The DM's input (4.132.2). `dmInput` takes a Set of record ids (`full`, built by `fullRecordIds`) and sends only those in full; every other active record is one
    line `id · kind · name` followed by one sentence saying so. In full: records named in the new part of the story (name or alias), pinned ones, the scene's place
    with its parent and spots, things placed there or held by people in the scene, the people in the scene, and bench people due within one `everyN` of their
    threshold (`benchSoon`, on the silence on stage; nothing when the cast is off). The DM can still change or retire any record by id. No Set = every record in full.
  - The DM's memory (#425, step 5, first half: levers). Settings `things` (`all` default | `reasons` = only a thing with `why` clue, hidden or promise | `off`; code drops the DM's new thing that does not pass, and the DM's input says so) and `learn` (default true; off = no proposals). A person record drawn from the cast deck has `src: "deck"` (a person from the lorebooks has `link`); a `delete` signal carries `src` `deck` or `bench` for them. State `learned` (not in `CORE_KEYS`: a swipe does not undo an answer; not carried with a saved world): `next` (id counter), `rules` (this chat's: `{ id: "r1", scope: "chat", lever: { key, to }, was, source: proposal | player, ev?, at }`), `proposals` (up to 3: `{ id: "q1", key, lever: { key, from, to }, ev: { n, total, share, min, thr, days, names (up to 8), kind?, len? }, at }`), `answered` (up to 20 `{ key, at, answer: chat | all | no | removed }`: a lever is asked again only on signals newer than its last answer), `applied` (up to what each all-chats rule replaced here: `{ id: "g1", key, to, was? }`), `log` (up to 60 lines `{ at, act: raise | answer | remove | edit | add | reset, key, to?, answer?, scope?, ev? }`). Levers (`key`): `things`, `textMax` (200 to 3000), `cast` (a lower Frequency); a rule only tightens. `world/learned.json`: `{ v: 1, next, rules: [{ id: "g1", scope: "all", lever, source, ev?, at }], queue: [{ chatId, id, key, at }] }` (the rules for all chats and an index of proposals waiting, so the tab shows a dot without reading every state file); the file goes away when both lists are empty. Routes: `GET /world/learned?chatId=` and `POST /world/learned/answer | rule | remove | edit | clear | reset`.
  - The DM's memory, second half: rules in words (#425). A rule has `lever` or `text` (one line, up to 160 characters, control characters and line breaks turned into spaces): `{ id, scope: chat | all, text, source: proposal | player, ev?, at }`, in `state.learned.rules` or `world/learned.json`. A proposal in words is `{ id, key: "words", ev { n, total, share, min, thr, days, names, kind: person | place | group, manual? }, text, state: pending | ready | error, err?, at }`: raised by code when the DM's own people, places or groups (not those from the deck or the lorebooks, which have the `cast` lever) the player deleted are 5 or more and 60% in the window; `text` is empty and `state` is `pending` until `POST /world/learned/phrase` (one call of its own on the build model, key `world_learn`) writes it; the reply `{ "rule": "..." }` is cut to one line, an empty rule means no clear pattern (the proposal goes, and counts as a `no` for that kind), a reply that is not JSON or a failed call leaves `state: error` and `retry: true` asks again. `manual: true` asks for a proposal from any removed or shortened records with no threshold (409 when nothing was removed, or a rule in words already waits). `answered` and queue lines may have `key: "words"` (answered lines a `kind`); log acts add `phrase` (`result: ok | none | error`, `text`). A rule in words for all chats needs `confirm: true` on the answer or the rule (409 `confirm needed` without it). The block the DM reads: `What this player prefers (...)` and one `- text` line per rule, this chat's and all chats' together, newest first, at most 10 rules and 600 characters of rule text (the first one that does not fit and every older one are left out; `GET /world/learned` marks each rule `inPrompt` and gives `limits`); it follows the words for the levers in `dmInput` and is the `note` of the view. Rules in words never enter a saved world.
  - The DM's memory, #428. A rule in words may have `about: "story"` (from a proposal on events, or `about: "story"` on `POST /world/learned/rule`): the DM's input gives the story rules their own block (`What this player wants in the story (...)`, after the book's block, inside the same 10 rules and 600 characters), and while the settings `learn` and `learnWriter` (default true) are on, the newest 3 of them, 320 characters at most, go into the reply's request as the part `World · wishes` (the `llmRequest` hook; insert ceiling row `world wishes`, 122 tokens, in both tables). A proposal on events: `key: "words"`, `ev.kind: "event"`, raised when the events dropped after two swipes (`reject`) are 3 or more and 30% of those and the delivered ones (`kept`) in the window (`LEARN_THRESHOLDS.events`); its rule is written by the same call with its own instructions (`LEARN_EVENTS_SYSTEM`, the dropped and the kept events). `answered` lines may have `kind: "event"`; log act `reject` (`text` = the event). Positive signals: the newest 5 records still active whose newest `pin`, `add` or `restore` signal names them (`keptRecords`) are named in the DM's input after the rules (`Records this player keeps on purpose ...`) and in the rule call; `GET /world/learned` gives them as `kept` and the switch as `writer`.
  - Cast deck (#424, step 4). Cards of people the story has not met. State `cast`: up to 24 cards `{ id: "c1", name, aliases (up to 4), faction, tie, want
    (up to 200), text (up to 1200), relation? }`. `faction` is the name of a group record or an active front; `tie` is the name of ONE person who already
    exists (an active person record, a card of the chat, or the user's character; empty = loose, the person then comes in on behalf of the faction); `want` is
    their own want. A card is not in the prompt and not in the world book, and the DM never sees it, until it is drawn. A name is kept once (also against the
    records). Also in the core keys: `castBuild { n }` (the reply count of the last refill try) and `castLog` (up to 40 lines `{ at, n, added, factions, error?,
    forced? }`). The deck rides a saved world and a carry into a new chat (the run fields do not). Settings: `castDeck` (a switch; absent = off, so a file from
    before stays off; a new chat starts on the profile's `options.castDeck`, default true), `castPer` (people per faction, 1 to 4, default 2), `castLen`
    (`short` 5 to 6 sentences, `normal` 6 to 8, `long` 8 to 10, default normal).
  - Building. A recipe has `cast: { factions (0 to 6, default 3), per (1 to 4, default 2), prompt }`. A Start (`POST /world/start` begin) takes `cast: false` or
    `cast: { on?, factions?, per?, len? }` (on unless the profile's `castDeck` or the request says no) and plans `{ cast: true, part: i }` steps after the
    fronts, one per four factions; the draft has `cast` (cards) and `castOpts { factions, per, len }` and accept takes `drop.cast` (card ids), keeps a name
    once, turns `castDeck` on and stores `castPer` and `castLen`. A step with no faction to write for passes with no call. The factions are the active
    groups first, then the active fronts. The answer is `{ cast: [{ faction, name, aliases, tie, want, text, relation }] }`; code skips a faction that was not
    asked for, a name the world, the cards or the deck have, more than `per` for a faction, and leaves a `tie` nobody goes by empty.
  - Refill. `GET /world/state` has `cast` (cards left) and `castRefill` (the switch and the cast are on, fewer than 3 cards, a faction exists, and the last try is
    10 replies old or none): the app then calls `POST /world/cast/refill {chatId, force?, lang?}` once. One build call for the (at most four) factions with the fewest
    cards; the cards are merged into the deck, never replace it; `force` (the button "Add new people now") skips the rule and keeps only the room (24). Answers
    `{ ok, added, left }`, `skipped: "not due" | "full"`, or `ok: false` with `code` (`no-factions`, or the model's error). Every try is a line of `castLog`.
  - Drawing. When nobody on the bench is due (`planEntrance` has the first call), `planDeckEntrance` starts a new person: the silence is the replies since the last
    entrance of any kind, the threshold is the Frequency's (60/30/15 with the per-chat jitter), the roll is the same 2d6 + silence step (weight 0), the gap and
    the guards are the bench's. The card is picked (`pickCard`): its tie is in the scene (+4), its faction has a front that is stirred or half full (+2), its
    faction is among the scene's place record's `members` or named in its text (+1), then a seeded chance. The `entrance` is the bench's with `src: "deck"`,
    `id` = the card's id, `faction`, `tie`, `pick` (`tie` | `front` | `place` | `random`); the note carries the card's text, want and tie. The judge (`came`
    or `mentioned`) turns the card into a `person` record (id `n#`, the card's text cut to `textMax`, `relation`, a member of its faction's group record) and the
    registry and the world book learn it; `missed` after the second try keeps the card. A name the world got meanwhile leaves no second record (the card goes).
    `lastEntrance` has `src: "deck"`. The dice-log line has `src: "deck"`, `faction`, `tie` or `loose: true`, `pick`.
  - Routes: `GET /world/cast/cards?chatId=` and `POST /world/cast/cards {chatId, op: "edit" | "delete", id, name?, aliases?, tie?, want?, text?}` (a name a card or a
    record has: 409 `clash`; a tie nobody goes by: 409 `tie`). `GET /world/cast` has `deck` (`on`, `switch`, `left`, `factions`, `loose`, `per`, `len`, `silence`,
    `threshold`, `wait`, `refill`, `refillAgo`, `log` newest first), never the cards.
  - A reason to come back. A `person` record may carry `hook: { text (up to 200), at }`: the DM's own words for why this person comes back now. When a bench
    person is within one `everyN` of the threshold, the DM's input says "May come back soon: n3 Mira (silent 27)" and how to answer; the reply may carry
    `returns: [{ id, why }]` (only for those it was told about). The next return of that person uses the hook in place of the record's first sentence, and
    the hook is spent when that return is judged (a second try keeps it). The system prompt does not change.
- The Relationship dashboard's snapshot has `scene.kind` (one of 27: `home`, `meal`, `work`, `rest`, `care`, `first_meeting`, `date`,
  `walk`, `slow_burn`, `heart_to_heart`, `explicit`, `company`, `celebration`, `quarrel`, `making_up`, `journey`, `adventure`,
  `hostile_place`, `secret`, `negotiation`, `investigation`, `threat`, `chase`, `combat`, `disaster`, `aftermath`, `transition`) and the
  rougher `scene.direction` the code derives from it (`KIND_DIRECTION`: `domestic`, `social`, `intrigue`, `investigation`,
  `travel`, `combat`, `explicit`, `transition`), which every older reader keeps using; a sensor that still answers with a direction gets
  its nearest kind. In an explicit scene `scene.before` and `scene.beforeKind` hold what it interrupted. The DM reads them from
  `dashboard/state/<chatId>.json`.
- `world/genres.json`: `{ genres: [{ id: "g_...", name, text }] }`, the user's own genres for every chat (at most 40; name 60 characters, text 1200).
  GET, POST `{ id?, name, text }` (no id = a new one) and DELETE `?id=` on `/world/genres`. A chat reads the genre it plays from this list each time and falls
  back to its own copy when the genre was deleted; deleting writes the last words into the chats that play it.
- `world/config.json`: only what differs from `{ model: "", buildModel: "", maxTokens: 1500, imageModel: "",
  autoBackground: false, defaultProfile: "" }` (`defaultProfile` = the profile a new chat starts with: a built-in
  level above the chronicler (`living`, `director`, `antagonist`, `chaos`) or one of the player's own (`p-...`); empty =
  the chronicler; the DM "off" is never a default; a chat takes the profile's level, own id and `defaults` when the DM
  switches itself on for it, and a chat that already has a state file keeps its own; `model` = the play model after replies, `buildModel` = the model of a Start, empty = the
  fallbacks the World section shows; `imageModel` = the backgrounds' image model, empty = the app's; `autoBackground`
  = new chats in a world switch backgrounds by scene).
- Backgrounds of a world: a folder of the app's Backgrounds library (`library.json`, `backgrounds`: `{ id, name,
  url, type, folderId, fitting, tags? }`), linked as `backgroundFolderId` in the chat's state and in a saved world.
  `name` is an English snake_case place name (`tavern`, `tavern_2`), `tags` English words for kind, time, weather
  and mood; new images are stored as WebP in the engine's asset store (`url` = `/v1/assets/<id>`), never as data
  URLs in `library.json`. The chat meta's `autoBackground: { on, folderId, draw?, style? }` lets the Dashboard sensor pick the
  image that fits the scene (its snapshot's `background` = the image's name); the app then sets `backgroundId`.
  With `draw: true` (World > Backgrounds, "Draw places that have no picture"; needs image generation on) the sensor may also name a
  place the folder has no picture of, as a short name of two to four words, and the app draws it: the chat's model describes the
  place (`POST /chats/:id/image-prompt`, mode `background`, `subject` = the name and the World's own record of the place when it has one), the
  World's image model (else the app's) draws it, and it is filed into the folder under the sensor's name, so the next pick finds it. Its `tags` are that name plus, when the scene's World
  record of the place (`GET /world/here` `place`) has the same words, the record's name and aliases, and the record's `background` is set to it
  when it had none. A name is matched by its words (#278): small words and time of day or weather are left out (`placeWordKey`, copied as
  `backdropWordKey` in the relations plugin), so "Lyra's quarters at night" finds `lyra_quarters`; the sensor plugin matches picture
  names only, the app also tags and the record's names.
  One drawing at a time across the app, a chat at most once a minute, a place that failed waits 15 minutes.
  `style` (up to 200 characters, English words such as `medieval fantasy, candlelight`) is the chat's own look for its drawn backgrounds: it goes
  to the description call as `setting` and is appended to the end of the final image prompt, for a place drawn on the spot and for a set.

  Phase B (#240): thing and place records are linked to the chat's entity registry too, in the same `state.regIds` (`{ "<recordId>": "<registryId>" }`): a thing to `o#`, a place to `l#`, a person to `p#`. The World looks a name up in the registry (any spelling); a hit links to that id, otherwise it adds the entity with `src: "world"`. Records from older states are linked on the next DM run. The DM's input shows the scene tracker's ids (the scene's place `l#`, the swept things `o#`), and an `add` or `update` may carry `"ref": "o31"` (or `l2`): the record is linked to that registry entity whatever language it is named in, its name becomes an alias there, and an update's ref folds a registry copy the World had made itself (`src: "world"`) into it. A ref of the wrong kind or unknown to the registry is ignored. `inside` (a place's parent) and a thing's `place` are written as the linked place record's name; `holder` stays a person's display name. `state.lastPlaceId` is the registry id of the place the last run saw. The Here view compares places by id first (the sensor's `clock.placeId` against the record's link), then by words. A thing the Dashboard holds (`items`) or shows lying here (`layout.objects`, `layout.byPlace`) with the same `t#` is shown once, with the Dashboard's holder or position winning.

- Start (building a world before play): `state.draft` holds a Start in progress or waiting for the player
  (`{ recipe, cardIds, answers, lang, steps, done, entities, fronts, deck, at, error? }`); it reaches the world only
  when the player accepts it. `state.origin` says where the world came from (`cards` / `recipe` with the recipe and
  card ids, `library` with the world id, `chat` with the chat it was carried from). `state.deck`: the events deck
  (`[{ id: "e1", text }]`, profile option `deck`): the DM's events come only from it, each card used once.
- `world/recipes/<id>.json`: what a Start builds. `{ name, description, mode?, questions: [{ id, text, options?,
  default? }], sections: [{ id, kinds, max, prompt }], fronts: { count, prompt } }`. `mode` is `"learn"` (the default:
  each section reads every 6000-character chunk of the cards and records what the texts say) or `"invent"` (the
  cards are the input, the world is new: each section is one call that reads a short brief, each card's fields cut
  short and only the titles of its books' entries, and the build prompt says to invent, never retell). Built in:
  `from-cards` (invent: setting, people, trouble, then fronts) and `interview` (invent); a file with a built-in's id
  replaces it (without `mode` it becomes a learning recipe), any other id adds one.
- `world/library/w-<id>.json`: a saved world: `{ v: 1, id, name, description, at, from: { chatId, title },
  settings, entities, fronts, deck, lorebookIds?, opening? }`. "New chat in this world" copies it (or another chat's world) into a chat's
  state: records and fronts as they stand, clocks included; the run fields start fresh. `from` is null for a world
  built without a chat. A world made by hand (`POST /world/import`, 2026-12-05) is saved at once: empty, or with
  records made from a library lorebook's entries. Such a record carries `fromEntry: { book, uid, title }` (any kind; the
  entry's title, keys as aliases, text cut to 3000, its conditions as `lore`, constant as `pinned`, `by: "player"`);
  the world book's `mutes` skips that entry in a chat where its book also fires, and the record is never made twice.
  `lorebookIds` (at most 8): books whose other entries are the world's general lore; "New chat in this world" copies
  them, as the library book is then, into the chat's world book with `memo: "lore:<book>#<uid>"` and new uids (a second
  carry replaces the copy; `writeBook` keeps them, their memo is not `world:`). A book with no entries left out of the
  records is not kept. A secret entry never becomes a record.
  `opening` (optional, 2026-12-21): `{ scenario, firstMessage }` (4000 and 6000 characters, the chat's own limits), the
  world's own start, written by a world package (`docs/WORLD-PACKAGE.md`, `POST /world/library/package`, which mints
  record ids `n1...` and front ids `f1...`, marks records `by: "player"` and keeps only books that exist). `/world/carry`
  from such a world answers it as `opening`, and the opening dialog of "New chat in this world" fills its fields with it in
  place of a drafted one; the player edits them before the chat starts. The list row (`GET /world/library`) has
  `opening: true` when the world has one.
- `world/library/w-<id>.draft.json`: a world being built without a chat ("New world" in the Worlds tab): `{ name,
  description, at, settings, draft, usage, log }`, the same draft as a chat's start. Accepting it writes
  `w-<id>.json` and removes this file; discarding removes it. The Worlds list shows it until then.
- The chat meta's `worldScenario: { text, mode }`: the chat's own scenario, set from the World section. `mode`
  `replace` (default) puts it in place of the card's (or group's) scenario in every prompt of this chat, `append`
  adds it after. A chat's own first message is written into the greeting as its first swipe; the card's
  greetings stay behind it as swipes.

To change a record, edit it in the state file (`entities`): the next run writes the book from there and
overwrites hand edits to `world:` entries. Entries of your own in the book stay. Never remove `ownerChatId`.

## Presets: `data/presets/<id>.json`

A preset is the prompt the model gets around the chat, plus sampler settings. The file uses the
SillyTavern prompt-list shape. Every preset is editable, `default` included, unless its
`studio.readOnly` is `true`; the user's default is the one with `studio.isDefault: true`. To try
something risky, copy the preset to a new id first.

### Fields
| Field | What it is |
|---|---|
| `id`, `name` | Id (= file name) and display name. |
| `prompts` | The sections: `[{ identifier, name, role, marker, content, injection_position?, injection_depth? }]`. |
| `prompt_order` | `[{ character_id, order: [{ identifier, enabled }] }]`: the order and on/off state. The app reads the list with `character_id` 100001 first, then any non-empty one; it writes 100000. |
| `temperature`, `top_p`, `top_k`, `min_p`, `repetition_penalty`, `frequency_penalty`, `presence_penalty`, `seed`, `stop` | Samplers this preset asks for. On an engine with model parameters (0.9.2+) the MODEL's values win: they live in the workspace `model-params.json`, set in Settings under the model (Molfar asks the user before changing that file); the preset fills only what the model leaves unset. Change the preset's values HERE. |
| `samplers_override_model` | `true`: this preset's samplers win over the model's parameters (the editor's switch, `studio.samplersOverrideModel`). |
| `openai_max_tokens` | Reply length limit, in tokens. When the model's max output is known (0.9.2+), that is used instead. |
| `openai_max_context` | Not used (since 4.72.0). A preset carries no context window: the window is the model's (the catalog, the provider's model list, or the override in Settings, Models). A file or an import that still has the field is read and ignored; an unknown window is budgeted as 32768 tokens, and the chat says so. |
| `reasoning`, `reasoningTags`, `thinkingBudget` | Reasoning effort (`low`, `medium`, `high`), the tags of inline thinking, its token budget. |
| `utilityPrompts` | Prompts of app features (summary, impersonate, empty send, polish…), lifted from `studio` for the engine. `polish` (#15) is the instruction for Polish in the composer: the chat's model corrects and enriches the player's draft. Blank or missing = the built-in prompt (`plugins/polish/plugin.js`). `impersonation`, `continueNudge` and `polish` expand the preset's macros like its sections (#237): the chat's picks, `{{#if}}`, the variables the sections set, `vertep.*` (Polish runs in its own plugin and reads picks and chat variables, not the flags). |
| `studio.stageDirectionsRole` | `"system"` (default) or `"user"`: the wording of the "Stage directions" instruction built from the `[[...]]` of the player's newest message (Presets, Shaping): a plain note, or (`"user"`) a bracketed one. Both reach the model with role `user` on the wire (see the note under Stage directions above); the field keeps the role the engine builds the part with. |
| `studio` | The editor's full copy of the preset: `sections` (with `injectionTriggers`, `groupId`, `condition`, `locked`, `note`), `groups`, `variables` (see Variables), `description`, `samplers` (`{ value, enabled }` pairs; the engine reads only `seed`, `stopStrings`, `logitBias` and `assistantPrefill` from here), `worldInfo` settings, `utilityPrompts`. |
| other numbers (`top_a`, `typical_p`, `dry_*`, `xtc_*`, `dynatemp_*`, `mirostat_*` …) | Extra samplers from imported presets; sent when set. |

### Sections
- `identifier`: unique in the preset. `marker: true` marks a slot the app fills: `main` (main prompt,
  editable text), `charDescription`, `charPersonality`, `scenario`, `personaDescription`,
  `dialogueExamples`, `chatHistory`, `worldInfoBefore`, `worldInfoAfter`, `postHistory`, `nsfw`.
  `main` holds the main prompt text; a character's `system_prompt` replaces it unless the section
  forbids overrides (`studio.sections[].forbidOverrides`). Every other marker is filled from the chat
  (the card's fields, the persona, world info, the card's `post_history_instructions`), and a
  NON-EMPTY `content` there REPLACES that text: leave marker `content` empty unless you mean it.
- `role`: `system`, `user` or `assistant`.
- `injection_position: "absolute"` with `injection_depth`: the section goes inside the chat, that
  many messages from the end; without it the section sits where it is in the order.
- The text of a section is `prompts[].content`; its place and on/off state are in `prompt_order`.
  A new section needs both: a `prompts` item and an `order` item. Section groups and conditions
  live only in `studio.sections` / `studio.groups`: change them in the editor.
- `studio.sections[].condition` turns a section on or off by a variable: `name` (on when set and
  not false/0/no/off), `!name` (the opposite), `name==value`, `name!=value`.
- `studio.sections[].locked: true`: the preset's author says the block must stay as it is ("DO NOT
  TOUCH") or stay off ("DO NOT ENABLE"); the editor shows a lock and the import never makes it an
  option. `studio.sections[].note`: the author's explanation of the block, shown in the editor, never
  sent to the model. Both are set by the SillyTavern import (#239).

### Export and import
Export writes a SillyTavern-shaped file (`prompts`, `prompt_order`, samplers, the bound regex
scripts under `extensions.regex_scripts`) plus the whole `studio` bag without `readOnly`,
`isDefault` and `folderId` (#238). Import takes a file whose `studio` has `sections` as this app's own
format: Choices, conditions, groups, triggers, locks and notes come back as they were, under a new id,
editable. A file without the bag goes through the SillyTavern importer (`src/lib/st-structure.ts`),
whose rule is that the preset with its default picks sends what the file sends with its own on/off
state:
- a prompt of nothing but `{{setvar}}` becomes a text variable only when it is on, outside any
  group, without a pick tag, and the only prompt setting its names; any other stays a section (an
  off one stays off, so its `{{getvar}}` reads empty as in SillyTavern);
- `[PICK n: TAG]` anywhere in a toggle's name: the toggles with the same TAG make one choice named
  TAG (pick one when n is 1 and the file has at most one of them on); `[PICK 1: ↓]` / `[PICK 1: ↑]`
  pair a toggle with the one below / above into a pick-one choice; a pick tag never opens a group;
- a header prompt (a name drawn as a rule, "pick one" words, an empty custom marker) opens a group;
  its toggles become a choice when the header says "pick one" or most of them are off, unless the
  group holds pick tags (its other toggles stay plain switches); the header's comment or text is the
  choice's question;
- "do not touch / turn off / delete" in a name or the first `{{// }}` comment: `locked`, as in the
  file, never an option; "do not enable": `locked` and off, with the whole group under such a header;
- every `{{// }}` comment that reads as prose (four words or more, not a lock) is kept: the first
  sentence of the first one is the option's `hint`, all of them the section's `note`; a prompt of
  nothing but comments (a README) becomes the start of the preset's `description`.

### Variables (options the user picks per chat)
`studio.variables`: `[{ id, name, label, type, defaultValue, question? }]`. `type`: `choice`,
`toggle` (`"true"`/`"false"`), `text`, `number`, `slider`, older `dropdown` / `multi` (`options`:
strings). A `choice` has `choices: [{ id, label, value, hint? }]` (`label` is what the user sees, `value`
the prompt text, which may hold macros, `hint` an optional plain line, about 160 characters, shown to
the player on the option and never sent to the model), `multi` (several picks, values joined with `separator`,
default ", "), `display` (`list` or `buttons`), `defaults` (choice ids; none = the first option of a
single choice). Sections read a variable as `{{name}}` or `{{var:name}}`, in `{{#if}}` blocks and in
`condition`. Each chat keeps its own picks in `chats/<id>.meta.json`: `presetVars: { <presetId>:
{ <name>: value } }` (choice ids, a string otherwise; missing or unknown = the default), `presetAt`
(when the user last chose them: a new chat with the same character starts from that chat's preset
and picks) and `presetNotes` (what changed after which message, shown in the chat, never sent to the
model). Marinara presets (`type: "marinara_preset"`) import with their choice blocks as `choice`
variables. `frankenx`, `molfar`, `vertep-lite` and `vertep-medium` are the built-in read-only presets: copy one to change its text. `vertep-medium` is a hand-made JSON (no generator script): Vertep Middle with a Braille-spaces module at the top; its three regex scripts (`data/regex/mid-braille-*.json`, scope `preset`, target `vertep-medium`) put Braille spaces back to normal on screen and out of reasoning, and into the user's own messages on send; an update adds them from `data/_vertep-medium-regex.json` when missing (4.114.0). `vertep-lite` is generated by `scripts/vertep-lite.ts` (edit the script, run `bun scripts/vertep-lite.ts`, never the JSON by hand); its micro plan rides in `<plan>` tags that the preset's `reasoningTags` split into the thinking block. Molfar's regex scripts (`data/regex/molfar-*.json`, scope `preset`) hide its `<molfar_plan>`, `<inner_voice>` and `<focus_log>` blocks; an update adds them from `data/_molfar-regex.json` when missing.

## App settings: image generation

`data/settings.json` → `ui.imageGen` holds the Image Generation tab. Besides `enabled`, `model`, `promptPrefix`, `negativePrompt`, `interactive` and `saveToGallery` it has `promptStyle` (`"auto"` or absent, `"description"`, `"tags"`: how the picture prompt is written) and `modelApi` (the `api` of the picked image model, written by the app; with `promptStyle` auto, `comfyui` and `a1111` mean Danbooru tags, anything else a description). Engine 1.2.1+ also gives the app `modelStyle` (`"tags"` or `"description"`: the image server's own Prompt style in the engine's Settings > Images, which beats the `modelApi` rule) and `modelInstructions` (the server's prompt guidance, up to 1,000 characters, passed to whoever writes the prompt). The app refreshes all three at start and when the Image Generation tab shows the model.

## Macros and regex scripts

Card fields, lorebook entries and preset sections may use macros; the engine expands them when it
builds the prompt. Names are case-insensitive.
- `{{char}}`, `{{user}}`: the character's and the persona's names. `{{newline}}`, `{{trim}}`.
- `{{roll:1d20}}` (also `2d6+1`, or a bare `20`): a dice roll by the engine. `{{random::a::b::c}}`
  picks one each time; `{{pick::a::b::c}}` picks once and keeps it for that chat. Use these instead
  of asking the model to invent random results.
- `{{setvar::name::value}}`, `{{getvar::name}}`, `{{addvar::name::n}}`, `{{incvar::name}}`,
  `{{decvar::name}}`: variables kept per chat. `addvar` adds numbers, appends anything else, and shows nothing
  (as in SillyTavern; before #516 it showed the sum). `{{setglobalvar}}` and the other global-variable macros are
  the same chat variables. `<USER>`, `<BOT>` and `<CHAR>` are `{{user}}` and `{{char}}`.
- SillyTavern's nested forms (Molfar.Vertep#516): a macro inside another (`{{setvar::rule::{{user}} leads}}`,
  `{{getvar::{{pick::a::b}}}}`), the block `{{#setvar::name}}…{{/setvar}}` (stores its body, shows nothing),
  and `{{#if::value}}` or `{{#if {{getvar::a}}{{getvar::b}}}}` (true when the expanded value is not empty and
  not false/0/no/off, `!` in front negates; `{{#if::name}}` with a bare name reads that variable). A text that
  has any of them is read as a tree: left to right, inner macros first, a setvar stores its value already
  expanded, a branch not taken runs nothing, and this `{{#if}}` keeps its text as written (the app's own
  `{{#if name == ...}}` below still eats one newline at each end). A text without them goes through the
  older flat passes, which run every setvar of the text before any getvar.
- SillyTavern's newer macros, read the same way (as SillyBunny's MacroCstWalker runs them): `{{.name}}` reads the
  chat variable a setvar writes (`$name` too, the globals being chat variables here); `{{.name = v}}` writes it
  and shows nothing; `{{.name++}}` / `{{.name--}}` show the new value; `+=`, `-=`, `||`, `??`, `||=`, `??=`;
  `{{.name == v}}` and `!=` give `true`/`false` comparing the value as written (quotes included), `>`, `<`, `>=`,
  `<=` compare numbers. `{{#if .name}}` tests the variable. `{{if cond}}…{{else}}…{{/if}}` without `#` is
  SillyTavern's own form: the same test, its content trimmed (and dedented); `{{if cond::content}}` is the inline
  one. Spaces inside the braces are allowed (`{{ if !.x }}`, `{{ /if }}`, `{{ trim }}`). Falsy here is SillyTavern's
  list: empty, `false`, `0`, `off`. One difference on purpose: a setvar value may hold a `|` (SillyTavern's newer
  parser fails on it and drops the whole setvar; its older one and this app keep it).
- SillyTavern's names and examples (Molfar.Vertep#518): `{{group}}` (also `{{charIfNotGroup}}`, `<GROUP>`,
  `<CHARIFNOTGROUP>`) lists every member of a group chat, `{{groupNotMuted}}` the unmuted ones, `{{notChar}}`
  everyone but the speaker, each as "a, b, c"; outside a group the first three are the character and `{{notChar}}`
  is the user. `{{mesExamplesRaw}}` is the speaking card's example dialogue as written, `{{mesExamples}}` the same
  cut at each `<START>` under an `[Example Chat]` line (the line the examples marker uses). In prompt text `\{` and
  `\}` lose the backslash after the macros, as in SillyTavern; regex patterns keep it.
- Not run: `{{outlet}}` (SillyTavern's World Info outlets) and extension macros such as Lucid Loom's are unknown
  macros (the import report lists them).
- `{{name}}` / `{{var:name}}`: a preset variable (see Presets). `{{#if name == "value"}}…{{else if
  other}}…{{else}}…{{/if}}` keeps one branch: `==`, `!=`, `contains`, `not contains`, `&&`, `||`,
  `!`, parentheses, `name == "a" || "b"`; a bare name is true when set and not false/0/no/off. Names
  read `{{user}}`, `{{char}}`, preset variables, then chat variables; comparisons ignore case and a
  choice matches by its value or its label.
- `vertep.<name>` (#237): whether an app feature can add its notes to this reply, `true` or `false`,
  in `{{#if vertep.dice}}…{{/if}}`, in a section's `condition` (`vertep.dice`, `!vertep.world`) or as
  `{{vertep.dice}}`. Names: `litopys`, `memories` (per-character recollections), `castknowledge` (who
  knows what), `hiddenplan`, `dashboard`, `fastsensor` (the reply must end with `<vertep_state>`),
  `world`, `worldnews` (World DM events), `dice` (FATE), `life` (LIFE), `databank`, `authornote`.
  They are computed once per reply by `chatFeatures` (engine plugin) from the same switches and files
  the plugins' hooks read (`meta.promptBoard.off`, `litopys/config.json`, `dashboard/config.json`,
  `world/state/<chatId>.json`, `world/profiles/`); `test/rp-chat-features.test.ts` checks them against
  the hooks. A flag is a hint: `true` means the feature may speak, not that it will this turn. A preset
  or chat variable cannot stand in for one, and `{{setvar}}` on a `vertep.` name is ignored. Use a flag
  to drop a rule where its feature cannot speak; keep "when this note is present" wording in the rule.

Regex scripts are `data/regex/<id>.json`, one script per file (copy `data/regex/_example.json`; a file whose
name starts with `_` is a template the app list skips). Fields, as the engine reads them:

| Field | Meaning |
|---|---|
| `id`, `scriptName` | Id (= file name) and the name shown in the app. |
| `findRegex` | The pattern, without `/` delimiters; a pattern longer than 500 characters or one that does not compile does nothing. |
| `flags` | JavaScript regex flags; `g` when missing. |
| `replaceString` | The replacement: `$1`, `$<name>` (captured groups), `{{match}}` (the whole match), macros. Groups and `{{match}}` are cleaned of the `trimStrings`. Empty = delete the match. |
| `placement` | WHERE it applies, a list of the texts the script sees (the app shows them as switches): `user_input` (the player's messages), `ai_output` (the characters' replies), `slash` (slash-command output), `wi` (lorebook entry text), `reasoning` (the model's thinking). Other names are ignored. |
| `markdownOnly` | `true`: changes only what is shown on screen; the saved text and the prompt stay as they are. Default `false`. |
| `promptOnly` | `true`: changes only what the model reads; the saved text and the screen stay as they are. Default `false`. |
| `scope`, `scopeTargetId` | `global` (everywhere, `scopeTargetId` null), `character` (that card, or a group that has it as a member), `chat` (that chat id) or `preset` (that preset id; the default preset when a chat has none). A non-global script without a `scopeTargetId` never applies. Global scripts run first, then preset, then character and chat. |
| `minDepth`, `maxDepth` | The window of history messages the script touches (in the prompt and on screen), counted from the newest one (0 = the last message); `null` = no limit. |
| `trimStrings` | Strings removed from every captured group and from `{{match}}` before they go into the replacement. |
| `runOnEdit` | `true`: also rewrites a saved message when the player edits it. Default `false`. |
| `macroMode` | Whether macros in the pattern are expanded first: `none` (default, the pattern is used as written), `raw` (macros expanded as they are) or `escaped` (their values are regex-escaped). |
| `disabled` | `true` turns the script off. |
| `order` | Run order inside the same scope (smaller first), then by name. |

When it runs follows from `markdownOnly` and `promptOnly`:
- `{{vertep.guide}}` (#706): the app's own guide to its bracketed notes (`NOTES_GUIDE`, engine plugin): what the app is, one line for each
  kind of note whose feature is on in this chat, and the rule for tags. A preset puts it where its list of notes would stand and adds only
  what is its own (its order of priorities, its voice). Without a chat (a cost estimate) it names every kind. A new note, or a new opening
  of an old one, goes into the table: `test/rp-notes-guide.test.ts` fails for one that is in neither the table nor its list of exceptions.
  The built-in Lite, Medium, Molfar and FRANKENX use it; Sola describes the notes in her own voice, with the flags.
- neither: the text is rewritten as the message is saved, so the chat file holds the new text and the screen and the prompt both show it;
- `markdownOnly`: only the screen changes (hide a block, restyle text);
- `promptOnly`: only the prompt changes (drop something from what the model reads);
- both: the screen and the prompt change, the saved text does not.

Old files (before the two flags) listed `display` and `prompt` among the `placement` values; the app still reads them as the
flags that did the same (`prompt` also turns on `wi`) and writes the new form when it saves. Write the new form.

## Card relations: `extensions.molfar_relations`

The card editor's Relations tab (Molfar.Vertep#615, Roleplay 4.192.0), next to Soul and Profile, for character cards (not groups). It is the **static** starting state of how the card's people stand to each other when a NEW chat begins. Nothing writes it back from a chat: a chat's Dashboard copies it into its own pairs (`seedCardPairs`, once, for people who are on the Dashboard and whose pair has no edge yet) and then follows the story on its own, so a change here reaches new chats only. Code: `src/lib/card-relations.ts`, `src/components/character/relations-tab.tsx`.

    { "v": 1,
      "people": [ "Pavlo" ],
      "pairs": [ { "from": "Mira", "to": "Nika", "rung": 2, "feel": -40, "ties": [ { "type": "rival" } ], "role": "rival" } ] }

| Key | What it is |
|---|---|
| `pairs[]` | One row per direction, like a Dashboard edge: `from` sees `to`. `rung` 0..6 (an index into `PAIR_RUNGS`, or its name), `feel` -100..100 (a number; the tab offers cold -40, cool -15, neutral 0, warm 25, close 50), `ties` (up to four, `{ type, label? }`, types as in "Character pairs"), `role` (the card's own word, 40 characters). All optional; a row that states none of them starts nothing. At most 200 rows; one row per direction (the first wins). `feel` and `rung` are held to the sensor's numbers by `pairStartState` (a feel of -10 or lower holds a rung above 2 at 2; a rung from 2 up lifts a lower feel; a feel alone starts no rung). A two-sided tie is mirrored onto the other direction when a chat starts; the tab also writes the mirrored tie onto the opposite row when it saves one side, so it shows what a new chat starts with. |
| `hidden` | Names the owner removed from the graph (at most 60; the tab's Remove, undone by Bring back). A hidden person is not shown, the tab's rows that name them are dropped when they are removed, the Profile's rows that name them are not shown, and the Dashboard starts no pair with them (`seedCardPairs` skips every row of this card that names one, in either direction, tab or Profile). |
| `people` | Names added by hand (at most 60). The graph's other people are not stored: they come from the Profile (the card's own character, which on a card with a cast is the profile's identity name, then each cast member, then every name in a Relationships row), from the pairs, and from the lorebooks attached to the card (an entry that reads as a person (it states an age or has a person's fields, and is not in a folder of places: `readsAsPerson`) and whose title the card's own text uses as a whole word; any other entry can be added from a list). |

**Names.** One person is one set of words: case, punctuation and word order are ignored (`personKey`, `personWords` in the plugin), so "Yu Ji-eun" and "Ji-eun Yu" are one node; the spelling met first stands for them (the profile's characters, then the tab's rows, then the Profile's rows, then `people`; `nameResolver`). `{{user}}`, `<user>`, `user` and `you` are never a person of the card (the Soul is about the player) and a row that names one is not shown; `{{char}}` is the card's own character. Stored rows keep the spelling they were saved with; the tab reads and writes them under its own.

The Profile's Relationships rows are shown in the tab as pairs "From the Profile" and stay a fallback for the Dashboard; saving a side in the tab writes a row of its own and does not change the Profile. The Soul is only the character's attitude to the user: a feud between characters belongs here. A leaked `rung`/`feel`/`ties` of 4.191.0 on a Profile row keeps working.

**Suggest from text** (Roleplay 4.193.0, #615 step 2). The tab's button asks the `profile` plugin (`POST /profile/relations`, the card's task model and limits, like Structure it) to propose pairs. The app sends the people on the graph and then the people of the card's lorebooks who are not on it (`lorePeople`: they read as a person, the entry is enabled and not secret; an entry that names someone on the graph first), 40 at most together, the directions the tab already states (`skip`: never proposed; the Profile's own rows are not in it, so a proposal may replace one, which the panel says) and up to 40 lorebook entries of the card's books about those people (an entry titled with a person first, then entries whose text names one; disabled and secret entries are never sent). The plugin reads the card text in parts when it is longer than the model's window (one request per part, `part` in the body, the proposals merged, the first answer for a direction wins) and files `data/profile-drafts/relations-<characterId>.json`: `{ v: 1, at, kind: "relations", model?, note?, pairs: [ { from, to, rung?, feel?, ties?, role?, why?, clamp? } ] }` (`GET`/`DELETE /profile/relations-draft?characterId=` read and discard it). A name that is not one of the sent people, the user, a repeated direction and a pair that states nothing are dropped; `rung`/`feel` go through `pairStartState` (`clamp`: `cold` or `floor` says it moved them) so the draft shows what a new chat would start with; a `role` that only repeats a tie is dropped. The plugin never writes the card: the owner ticks the pairs to keep (a direction the tab states is shown as taken and not changed; one that would replace a Profile row starts unticked) and the tab saves them like hand edits (`applyProposal`, which mirrors a two-sided tie and keeps a role the card already has), then the owner presses Save changes. A reply with no usable pair files nothing.

## Dashboard state: `data/dashboard/state/<chatId>.json`

Written by the Dashboard plugin, one file per chat. Besides `snapshots` (one per message key), `notebook` (what each
character saw, heard or guessed), `names` and `history`:

- A snapshot may carry `userGone: "to class"`: the user's character left the scene and the story stays with the others (at most 120 characters; absent = in the scene). The sensor reports it as `userGone` (a rule added in code after the output shape, `USER_GONE_RULE`, in the sensor call and in fast mode; `""` = back); without a report the value is carried until the text puts the user's character back (`userAt`, or an event from the user to a character with no remote `contact`; `userGoneOf`). While it is set, `layout.userAt` is null, the sensor's Previous state says "<user>: not in the scene (left ...)", and the reply prompt's scene line leaves the user out of "Present:" and says the people there go on with their own business.
- A snapshot may carry `happened: ["<bookId>#<uid>", ...]`: the secret lorebook entries whose `secret.happens` the sensor says took place in the new messages (only ids it was asked about; an id already marked in a snapshot is not asked again). The engine reads it with `present` to let those in the scene learn the entry (`happenedOfLine`). No other reader.

- The event table (Molfar.Vertep#394): 88 default rows `[family, id, meaning, deltas, level]` in `EVENT_ROWS` of the relations plugin, seven families (trust, warmth, power, body, conflict, care, knowledge) and `other`. `level` is how close two people usually are when the act is ordinary (0 anyone, 1 warm, 2 close, 3 intimate). The **stage** of the two is worked out by code from the five numbers before each turn (`stageOf`: stranger below 15 of mean closeness, acquaintance below 30, friend below 55, close above; a couple at attraction 40 and affection 40 and trust 20; -1, no stage, when affection or trust is below -15). An act with a level above the stage counts x1.5 on its good effects on the five numbers, one below it x0.5; level 0, a cold bond, harm and the pulses (excitement, arousal) are never scaled. Each snapshot's character may have `carry` (signed fractions by disposition, absolute value below one) and `routineGains` (IDs of routine player actions credited this turn). Missing fields mean zero carry and no previous actions. Cap the signed turn sum before adding carry, apply whole points toward zero and save the remainder. Drop outward overflow at either scale limit. Repeating a credited routine player action toward the same character within this turn or the next skips only its positive disposition effects. A skipped repeat does not restart the wait. Harm, pulse, hostility, scene events and higher weights bypass this repeat rule. The math line of the event says it ("x2 intimate act at the stranger stage"). A user row in `dashboard/events.json` may carry `level` (0 to 3, or null for none); one that does not keeps its default's. Tests: `test/rp-dash-stage.test.ts` (also the table's house rules: a good act moves a number by 1 to 2, harm by up to 5).
- Familiarity (P1-B): how well a character knows the user, a scale of its own beside the five feelings. A snapshot's `chars[<name>]` carries `familiarity` (0..100, up to two decimals) and `familiaritySeed` (the start it was seeded with: the soul's `familiarity`, else `familiarityEstimate` of the start values, `round(0.8 x mean of positive trust, comfort, affection)`, at most 50), next to `stats`, never inside them. While an encounter lasts it may also carry `familiarityRun` (the experience counted in this encounter so far, raw units), `familiarityNew` (what a new meeting still owes, paid with the first exchange between the two) and `familiarityIds` (the event ids counted this turn; the same id on the next turn counts nothing, it is dropped when the character leaves the scene). It is worked out from the previous snapshot only (`familiarityStep`, `FAMILIARITY` in `plugins/relations/plugin.js`), so a swipe, a retry or a fork gives the same number, and it never falls. A meeting is the character present now and not in the previous snapshot, a new scene (`scene.new` or a change of place) or a new `clock.day` while present; it is worth `meet` (2.4) plus `day` (1) for each story day spent together (at most 3), paid only once the two exchange something. A shared experience is an event between the user and the character (either way), or a `knowledge` event of the scene on either of them while the character is there, of the families `knowledge`, `trust`, `care` or `conflict` and the warmth events where the two learn about each other (`long_talk`, `inside_joke`, `remembered_detail`, `shared_interest`, `checked_on_her`, `shared_routine`) at any weight, and of the others (praise, gifts, flirting, touch) only when `significant` or `pivotal`: `routine` 0.9, `significant` 1.8, `pivotal` 2.7, x1.5 for what shows the user's reliability (`kept_promise`, `broke_promise`, `told_truth`, `caught_lying`, `owned_mistake`, `kept_her_secret`, `betrayed_secret`, `manipulated_her`), at most 3.6 a turn, worth `raw / (1 + run / 20)` inside one encounter. The gain is multiplied by `(1 - familiarity/100)^2`. An entry from before familiarity gets `familiarityOf`: the estimate of its current numbers, never below the soul's start, and at least 25 when its numbers make a warm bond. A soul whose `familiarity` changes after the entry was made moves it by the difference (like `seed` for the stats). `GET /dashboard/state?view=1` gives `chars[<name>].familiarity` as a whole number (the Dashboard shows it as a word, "Knows you: a little"). In the reply prompt the number is never said: the bond line takes at most one qualifier from it (`bondWords`): a warm bond under 25 adds "though they still know little of each other" (passion says "intensely drawn to ... and fond of ..." until 40, devoted "strongly attached to ..." under 25), a cold bond from 60 adds "knows <user> well", friendly from 40 drops "still getting to know each other".
- Character pairs (Molfar.Vertep#574) live in snapshot `edges` as one row per direction: `{ from, to, role, warmth, rung?, feel?, ties?, marks?, ev?, by?, origin? }`. Older rows with only the names and words remain valid. Closeness is a rung from 0 to 6; feeling is signed and capped at 100. Optional `marks` hold the last four milestones and `ev` holds the last counted event. A recorded card origin is `origin: "card"`. Edges belong to a single chat.
- Manual pair changes are in `dashboard/notes/<chatId>.json` under `pairChanges`, one record per turn and direction. `POST /dashboard/pair { chatId, from, to, rung, ties }` records a choice anchored to the active message key (`src`) and returns the current edges. `auto: true` drops the manual lock for that direction and keeps its current values. Shared ties mirror, while one-sided ties stay local. The view and the sensor replay edits on the current line. The sensor writes no `by` or `origin` fields.
- Sensor report (#574): `pairEvents: [{ from, to, event }]`, `event` one of `met helped confided alliance flirt kiss favour_asked distance quarrel threat betrayal broke_up reconciled` (`PAIR_EVENTS` in `plugins/relations`); an id of the user's Event vocabulary of the same meaning is read as its pair event (`PAIR_EVENT_ALIASES`, #576: `insult` is `quarrel`, `attacked_her` is `threat`, `shared_secret` is `confided`...); anything else, the user’s character, a hand-set pair, and the same event on the next turn are dropped. `edges[].ties` may be words ("sibling") or `{ type, label? }`. The sensor cannot write `rung`, `feel`, `marks`, `ev` or `by`; `applyPairEvents` does (`feel` -100..100, `rung` 0..6 by `PAIR_RUNG_FEEL`, one step up a turn, held under 2 from `feel` <= -10 or a betrayal). `ev` is `{ k, turn }`, the last counted event.
- Pairs from a card (#575, #612, #615): `seedCardPairs` reads the card's Relations tab (`extensions.molfar_relations.pairs`, "Card relations", read first: its rows are found on the Dashboard by name, one direction each, and win over the same direction of a profile row) and then `extensions.molfar_profile.relationships` (`{ name, relation, notes, rung?, feel?, ties? }`) of each card of the chat and of each `cast[].relationships` (the owner is the cast member, found on the Dashboard by `first family`, `title first family`, `first`, then its nicknames; the card's own name is not a person for a narrator card unless it is on the Dashboard). A row is one direction, from its owner to `name`. For two people who are on the Dashboard and whose pair has no edge in either direction yet, it adds `{ from, to, role: relation, warmth: "", ties, rung?, feel?, origin: "card" }`: `ties` are the row's own (`cardPairOf`), else the one `tieOfRelation` maps the relation word to (English, Ukrainian and Russian words, else `other` with the card’s words); `rung` and `feel` are held to the sensor's own numbers by `pairStartState` (in `src/lib/pair-ties.js`, copied into the plugin): a `feel` of -10 or lower holds a `rung` above 2 at 2, a `rung` from 2 up lifts a lower `feel` to `PAIR_RUNG_FEEL[rung]` and, with no `feel`, gets that one, and a `feel` alone starts no `rung`. A row with no tie, `rung` or `feel` starts nothing. A two-sided tie is mirrored onto the other side; `rung` and `feel` never are (one side only), but when the other person's own row names this one, it starts the other direction in the same pass, so each card says its own side. The mirrored edge carries `origin: "card"` too. A pair that has an edge in either direction is never touched, so a card edited later changes new pairs only. The cards are read before the sensor's report of the turn (#706), and an edge with `stated: true` (beside `origin: "card"`) and a role or a tie keeps both against the sensor's `edges` (`mergeEdge`, `fromCard`; only `warmth` follows), also when the sensor names a two-sided tie on the other side. One of `PAIR_TURNS` (alliance, kiss, betrayal, broke_up, reconciled), or a `break` off screen, drops `stated` and `origin`, and from then on the sensor's words count, in the same report already; a side with a family tie (parent, child, sibling, relative) keeps `origin` with `turned: true`, and that tie stays beside what the sensor names. The player's own other ties, or "Use automatic", end it the same way. An edge from before #706 has `origin` without `stated`: the sensor may have written over it, so it follows the sensor as it did. The sensor's Previous state lists the pairs that still stand so (`cardPairLines`). A name the registry does not know is never made into a person, and a row that names the user starts nothing; a row that names a person of the card's `molfar_relations.hidden` starts nothing either. A card without these fields behaves exactly as in #575.
- A character's own plans (Molfar.Vertep#573) live in snapshot `agenda`: `{ "<name>": [plan] }`, open plans first (at most 3 open), then the last 10 closed. A plan is `{ id: "g<N>" | "p<N>", text (140), doneWhen (100), horizon: "today" | "week" | "arc", step (at most 20 words), involvesUser, origin: "card" | "story" | "player", by?: "player", born, touched, quiet, status: "open" | "done" | "dropped", clock?: { size: 4 | 6 | 8, filled }, closedAt?, bornDay?, checked?, stuck?, keptAt? }` (4.186.0: `bornDay` the story day it was born on, filled from the snapshot of its birth for an older plan; `checked` the Plan checks it lived through with the same words; `stuck` the turn it was found stuck, on open plans only; `keptAt` the turn the player kept it). `g` ids come from the state counter `counters.agenda` (the card's seeds and the sensor), `p` ids from the overlay's `agendaCounter` (the player). A person whose card has no profile goals has `[]`: nothing is read twice. Config `agenda: { on (false), scope: "focus" | "present", todayTurns (8), weekTurns (30), stuck: "ask" | "drop" ("ask") }`; with `on` false nothing is asked, kept or sent (the data carries on in the snapshots).
- Sensor report (#573), asked only while `agenda.on`: `agenda: { "<name>": { open: [{ id|null, text, doneWhen, horizon, step, involvesUser, clock? }], done: [id], dropped: [id], tick: [id] } }`. The rule text is `agendaRule` (appended in code like `USER_GONE_RULE`, so no past default of the prompt). The guards are in `applyAgenda`: at most 3 open plans, at most one with `involvesUser` (a text or step that names the user's character is marked as about them), a new plan sharing more than half its words with an open one updates it, `quiet` counts the turns a plan was in scope and not touched (a day plan at `todayTurns` becomes a week plan, a week plan at `weekTurns` is dropped; nothing ages while `userGone`; a plan with `by: "player"` never ages and keeps its words), a clock ticks once a turn and a full one stays open, the same step is no progress, a `today` plan whose `bornDay` is before the reading's story day becomes `week` (and the report cannot set it back), a new plan in the words of one that ended less than 10 turns ago (`AGENDA_REOPEN_TURNS`, same overlap rule) is blocked. The Plan check (`plansInCheck`, 4.186.0): on the turns of the Thread check (`threadCheckEvery`), the sensor prompt lists the open plans (not `by: "player"`) of the people who count that are that many turns old, counted from `born`, so a new step does not reset it; one left with the same words gets `checked` + 1 (other words reset it), and at `retireAfter` checks it is `stuck` (config `stuck: "ask"`: kept out of the reply's `[Own plans]` until the player answers with done, drop or the route op `keep`, which clears it and sets `keptAt`; no new stuck mark for `retireAfter × threadCheckEvery` turns after) or dropped (`stuck: "drop"`). Fast mode asks nothing and counts nothing. Every event is a line of `state.agendaLog` `{ turn, src, who, what, why, id?, text? }`, the newest 60; lines of a dropped snapshot go with it.
- The player's edits of plans (#573) are in `dashboard/notes/<chatId>.json` under `agendaChanges` (at most 200): `{ src, name, op: "add" | "edit" | "done" | "drop" | "clock", id, turn, ... }`, anchored to a message key like `pairChanges` (a re-read replays it, a swipe takes it off). `POST /dashboard/agenda` takes `{ chatId, name, op, id?, text?, doneWhen?, horizon?, step?, involvesUser?, clock?, filled? }` and answers `{ ok, plans }` or `{ ok: false, error, code }` (`agenda-off`, `agenda-text`, `agenda-full`, `agenda-user-limit`).
- The reply (#573): `agendaBlock` makes the part "Dashboard · own plans": `[Own plans: <name> wants <text> (<horizon>); next step: ...; done when: ...]` for the speaker (the focus people of a narrator chat, up to 3, or everyone present up to 6), only where the notebook may show; every open plan and "The people here follow their own plans while <user> is away." while `userGone`. At most `AGENDA_BLOCK_TOKENS` (120) a person.
- Agreements with a date (Molfar.Vertep#675) live in snapshot `agreements`: open ones first (at most 6), then the last 8 past ones. One is `{ id: "a<N>", who, with: "user" | name, what (120), place (80), day, time: "HH:MM", approx?, roll: 1..100, made (story minutes when it was made), born (turn), status: "open" | "kept" | "late" | "off" | "forgot" | "done", told?, passed?, closedAt? }`. `N` comes from the state counter `counters.agreement`. `roll` is a hash of the message key, the person and the time: 1-70 kept, 71-85 late (`agreementLate`, 15 to 57 minutes), 86-94 off, 95-100 forgot. `done`: the sensor said the story settled it before the time.
- Sensor report, asked only when the reply it reads was offered news from off screen: `news: "told" | "no"` (a part of it counts as told); the snapshot of that reply keeps `news: { ref, told }` (Meanwhile reads it to know what the player learned).
- Sensor report (#675), asked only while Meanwhile is on and `agreements` is not false in `meanwhile/config.json`: `agreements: { new: [{ id|null, who, with, what, place, days, time }], over: [id] }`; `days` counts from the day the new messages end on, `time` is "HH:MM", a part of the day or "". The rule text is `agreementRule`, the guards are in `applyAgreements` and `agreementTime`. Fast mode does not ask.
- `dashboard/notes/<chatId>.json` `agreementsOff` (at most 60 ids): agreements the player called off. `POST /dashboard/agreement { chatId, id, op: "drop" | "restore" }`. The view's `agreements: { on, list }` never carries the roll of an open one; a called off one has status `hand`.
- The reply (#675): `agreementsBlock` makes the part "Dashboard · agreements" (at most 200 tokens): up to two agreements the clock has reached (`agreementPhase`), and the mood of an absent person the player's line names. That mood is `chars.<name>.moodFrom: { what | secret, day }`, set by an off-screen `mood` effect and gone with the first reading that finds the person in the scene.
- The snapshot's `clock` (Molfar.Vertep#406): `{ day, time, minutes, band, place, weather, approx?, hand? }` (`hand: true`, #490: the user set the time or day by hand with `POST /dashboard/clock { chatId, time?, day?, auto?, place?, placeLock? }`; `advanceClock` then ignores a time the sensor names unless the player's own lines state one, and a stated time clears it). The format did not change; how it is
  worked out did (`advanceClock`, `readTimeWords`, `withTimeHints`, `settleHint` in `plugins/relations/plugin.js`). The sensor's `time` is where
  the clock stands at the END of the new messages: a named `HH:MM` or part of the day is set as it is and the sensor's `minutes` are not added on
  top (`clock.minutes` then holds how far the clock really moved); a `time` equal to the Previous state's exact time is a copy and is ignored
  (the minutes move it); minutes move the clock only when no new time is named, and a part of the day they already reach is that moment
  (`approx: true`), else the part's start. A day the sensor claims is taken at most one ahead, unless the text says more (`readTimeWords`
  finds "three days later" or "day 5"); and not at all when the named time is later than the clock's own with no midnight between and no
  word about a new day in the text. `readTimeWords(text)` reads Ukrainian, Russian and English phrases outside direct speech (quotes, «»,
  dash lines) and answers `{ minutes, time, days, band, dayNo, nextBand, hits }`; it is used three ways: a "Time words" block in the sensor
  input (all new messages), a fill for what the sensor missed (the player's lines only), and the clock of the scene line in the next
  reply's prompt (`buildInsert`: the player's lines after the newest snapshot, for that prompt only, nothing is stored).
  The scene line also says how far the clock moved since the reading before (`sinceWords`: "12:56 (5 min after 12:51)"), and `GET /dashboard/state?view=1`
  has `prevClock: { day, time, approx? }` (the clock one reading before, null without one) for the Dashboard's small "12:51 →" line.

- `calendar` (#113): `{ start: "YYYY-MM-DD", src: "text" | "today" | "user", off?: true, inherited?: true }`, the date of story day 1. A snapshot keeps only the day number (`clock.day`); the date of a day is `start` plus `day - 1`, worked out when read, so moving the calendar moves every day at once. `src: "text"` = the sensor read a whole date in the text (its `date` key, `YYYY-MM-DD`, or null); `today` = counted from the clock of the machine; `user` = set by the user and never moved by the text; `off` hides the date; `inherited` = carried from the earlier chat of a continued one (dropped with the rest of the inherited state). `clock.time` may be a time guessed from the part of the day, then `clock.approx: true`. `POST /dashboard/calendar { chatId, date?, custom?, present?, off? }` (`date` null or `custom` null = automatic again); `GET /dashboard/state` has `calendar` (where it stands) and `clock.date`. **A world's own calendar (#272):** `calendar` is then `{ custom: { months: [{ name, days }] (1 to 24, 1 to 100 days), weekdays?: [name] (up to 14), era?: text }, cstart: { y, m, d, wd? }, src: "user", off?: true }` and has no `start`: `cstart` is the date of story day 1 (year, month number from 1, day, index of its weekday), the date of a day is worked out by `customDateOf` (days walk through the months, the year turns over, weekdays cycle; any whole year within a million, also negative), and `dateOf` answers null for it, so every ISO consumer (Litopys anchors, the scenes' `date`) sees no date and keeps "day N". `POST` with `custom` and `present` (the date of the story's present day, which the server turns into `cstart`) sets it, 400 for a bad calendar or a date that does not exist in it; the sensor's date and the text never move it. `GET /dashboard/state` then has `calendar: { source: "user", off, custom, today }` and `clock.dateText` / `scenes[].dateText` (the date as words, "Fireday 30 Greenmoon 1204 AR") with `date` null; the prompt's clock line and the scene's background line say that text. A date read from the text (#698) also keeps `dates: { "<message key>": "YYYY-MM-DD" }` (day 1 as each message on the chat's line put it, the newest 40) and `base: { start, src }`, the calendar from before any was read; `start` is the newest date stated on the active line, else the base, so a rejected swipe or a deleted message takes its date with it. A state from before has neither and is taken as it is.
- A locked place (#706): `state.placeLock: { place }`, set and cleared by `placeLock` of `POST /dashboard/clock`; `place` there corrects the newest reading's place (and the lock's, when it is on). While it is set, `applySensor` puts that place in for whatever the sensor said, for every reading of the chat, so a swipe or a re-read keeps it; the view's `clock` carries `placeLock: true`. An agent's `dash.set` of `place`, or of the `outfit` of somebody with a locked garment, is refused.
- The scene check (#706): on the turns of the Thread check (`threadCheckEvery`, not in fast mode) `sceneCheckOf` lists the present people whom no message since the last check names (with the last sentence that did) and the clothing sentences of those turns, at most 6 and 10; with neither there is no block. The answer comes in the usual keys, `struck` and `chars.<name>.outfit`.
- `dashboard/sent/<chatId>.json` (#706): what the Dashboard told the model, as sent: `{ v: 1, pending?, items: [{ key: "<messageId>#<swipe>", head, at, op, cont?, parts: [{ label, text }] }] }`, the newest 30. The `llmRequest` hook writes `pending` (the reply has no id yet) with the place in the chat it was made for; the reading of the reply, the next request or `GET /dashboard/sent?chatId=&message=` gives it its key. `head` is the start of the reply's text, so a deleted swipe does not hand its texts to the one that takes its number. `cont`: a continued reply, kept beside the first request's. The fast mode's instructions are left out. Gone with the chat.
- Worn and held items corrected by hand (`POST /dashboard/notes`): `{ op: "item-remove", name, id }` takes the item out of every snapshot that holds it (a swipe reads the turn again from the snapshot before, so the newest one alone is not enough); `{ op: "item-rename", name, id, text }` changes its text there and keeps the id and kind; `{ op: "item-put", name, id, kind, text }` puts an item back into the newest snapshot (the undo of a removal; 409 when the id is already on the character). The registry record of the thing is not touched. `{ op: "item-slot", name, id, slot }` moves a worn item to one of the wear slots in every snapshot that holds it and keeps the slot rules as if it was put on this turn: what it pushes out of the slot comes off and lies in that snapshot's `layout.objects` with `where: "nearby"`. `{ op: "item-state", name, id, state }` sets the worn item's `state` (a list of `wet`, `torn`, `open`; `[]` clears it) in every snapshot that holds it. Both refuse a held item (400). `{ op: "item-lock", name, id, lock }` (#706) sets or clears `lock: true` on a worn item in every snapshot that holds it: `applyLedger` then neither takes it off, rewords it, moves it nor gives it a state, `lockBars` keeps out whatever would take its place, nobody else takes it over, and the sensor's Previous state says `(locked)`. A garment that first showed in the reply being swiped is in no snapshot before it: `lockedItemsIn` finds the locked ones in any snapshot of the chat, and the new reading and the insert get them back. An `item-slot` into a slot a locked garment holds is refused (409).
- `trimmed`: `{ keys: ["<message key>"], last: "<message key>" }`, left by the engine when old history is deleted from the top
  (`DELETE /chats/:id/messages/:mid?scope=above`, #693): the deleted messages and the last reading among them. The next load turns that
  reading into `inherited` (`from: null`) with its notes, vows, names and journal lines at `src: "inherit"`, and takes `trimmed` away.
- A branch (`POST /chats/:id/fork`, engine `forkStory`, #693) gets its own copy of this file, `dashboard/notes`, `meanwhile/state`, `registry`,
  `dashboard/voices`, `lore-known`, `world/snaps` and the `litopys/links.json` entry, without anything whose message key, turn or `at` is later than the
  branch message. Not copied: `agents/state`, `direction/state`, `world/dice`. A small edit of an old message (engine `smallEdit`) signs the
  later snapshots anew (`resignDash`); any other edit has the chat read again from there. A deleted chat takes every file under its id (`chatDelete`). What chats deleted before 4.214.0 left is counted by `GET /leftovers` and removed by `DELETE /leftovers` (`chatLeftovers`; at most 1,000 files a call, `{ removed, left }`), only when the player asks in Settings > Data.
- `removed`: `["<character>"]`, names the user took off the Dashboard (`POST /dashboard/notes` `{ op: "remove-character", name }`): the name is gone from every snapshot's `chars` and `present` and the sensor's next reading does not bring it back. Notes, history and what the character said stay under the name.
- `personIds` (#240): `{ "<Dashboard name>": "<registry id>" }`, which person of the chat's entity registry (below) each character name of the Dashboard stands for. The first name a person has on the Dashboard stays its name, so snapshots and the UI keep their keys; a name written later by the sensor is looked up in the registry and shown under that first name. Two names that older versions kept for one person get an id each (and a suggestion), never one id: the user decides. A continued chat copies it from the earlier chat.
- `notPersons` (#240): `["campus sluts"]`, labels that are no people (a card title or a narrator, folded: lower case, punctuation as a space), up to 100. The Dashboard never makes a character from one of these names, and an older snapshot that kept one hides it. A card that is not a person (a narrator, several `### Name` sections, a long title) contributes its name and the speaker names of its messages; a card that is a person contributes them as spellings of that person instead.
- `said`: `{ "<character>": [ { id: "s1", text, kind, hidden?, turn, src, source: "chat" } ] }`, what the character said
  and is held to (#98). `kind` is `vow`, `promise`, `threat`, `confession`, `secret`, `order`, `refusal`, `lie` or
  `other`; a `lie` is stored `hidden: true` (the user sees it only after revealing). `src` is the message key that wrote
  it (the entry counts only while that message is on the chat's line), `source` is `chat` today and may be another kind
  of writer later. Its own part in the reply prompt (`Dashboard · said`), not the notebook's budget. The sensor
  reports it in the `said` list; `said.perTurn` (1-4, default 1; the sensor also gives each a `strength` 1-3 and only 2 or 3 is kept, one kind per speaker within 3 turns counts once, a speaker holds about 8 live entries, 12 with a strength of 3: the oldest then gets `outBy: "<message key>"` and rests while that reply is on the line (#693), a line the Notebook holds is skipped) and `said.inject` are in `data/dashboard/config.json`.
  A `lie` also carries `heardBy: ["<name>"]` (#184 P4): the people present when it was told, never the liar or the
  user's character; they take it as true. `exposed: [{ who, by, turn }]` records who learned better, `by` being the
  snapshot key that wrote it (it counts only while that snapshot is on the line, so a rewound reply brings the belief
  back). The user's own "knows the truth now" is `exposed: ["<name>"]` on the entry's edit in
  `dashboard/notes/<chat>.json` (`POST /dashboard/notes` `{ op: "knows-truth", id, name }`). The remaining believers
  (`heardBy` minus `exposed`) are shown to each listener's own reply as "was told by <liar>: ..." in the same part, and to
  the sensor as a notebook line `s3~Bram heard from Ada: ... (untrue; Bram does not know)`; retiring that id ends the
  belief. A chat that continues this one keeps `heardBy` as it stands and drops `exposed`. All fields are optional.
  The user's own reading of an entry (#184 P4) is `lie: true` or `lie: false` on its edit in `dashboard/notes/<chat>.json`
  (`POST /dashboard/notes { op: "set-lie", id, lie }`): `true` on a statement that is not a `lie` makes it one (hidden, with
  `heardBy` kept on the edit as the people in the scene at that moment), `false` on a `lie` takes it off (kind `other`, no
  believers, and the beliefs it made in Litopys end); setting it to what the sensor said removes the edit. The view marks it
  `userLie` or `notLie`.
- The character journal. In a snapshot's `chars[<name>]`: `thought` (string, at most 200 characters, or null) and `thoughtTurn`
  (the snapshot's `turn` it was written on). The sensor writes a thought for each present character every turn it has
  something to say; otherwise the old one is carried unchanged, and the reply prompt shows it only while
  `turn - thoughtTurn < journal.thoughtTurns` (default 3). The sensor never sees the previous thought. Not carried into a
  chat that continues another.
- The mood (#697). In a snapshot's `chars[<name>]`: `mood`, `moodWas` (the mood before, only in the snapshot where the mood
  changed, else null) and `moodTurn` (the snapshot's `turn` the sensor last reported a mood on, also when it is the same word;
  absent in older states). The reply prompt leaves the mood out once `moodTurn` is more than 3 turns old.
- The body (#700): `condition` and `conditionTurn` (the `turn` it was last reported on; absent in older states). A lasting one (a
  wound, an illness, sleep) is told in the reply prompt for up to 12 readings and shown to the sensor until it reports another, or
  "none"/"healed" (then `condition` is null). `contactTurn` is the `turn` a `contact` was last reported on: after two readings with no
  word of it the person is in the scene in person. `names` entries may carry `unsure: true`: the sensor gave a form of address and did
  not say whether the name is known, so nothing is claimed about it.
- Coming and going (#701): a character out of the scene keeps `leftPlace`, the place they left the story in; `heldTurn` is the `turn`
  the sensor last spoke of their hands. A snapshot's `head` (`"<length>:<signature>"` of the first 60 characters of the message it was
  read from) tells a deleted swipe's state from the swipe that took its number; older snapshots have none and are taken as they are.
  A quest edit in `dashboard/notes/<chat>.json` carries `at`, the `turn` of the change: a reopened quest the story resolves later stays
  resolved.
- Texts of the state go into the reply prompt through `promptText` (#702): macros expanded, line breaks as spaces, `[` and `]` as
  round brackets. The files keep them as written. `insertCeiling` measures the insert as it would be written now; the old fixed figures
  are its floor.
- How old the state in the reply prompt is (#697) is not stored: `repliesBehind` counts the replies on the chat's line after
  the snapshot. Above 0 the insert says its age ("one reply ago") in place of "right now"; above 1 it leaves out the mood and
  the places. Reading a message again clears what its first reading wrote in `notebook`, `names`, `history`, `journal` and
  `said`, and the `exposed` marks it put on earlier lies.
- `journal`: `{ "<character>": [ { id: "j1", about, text, by: "sensor" | "user", turn, src } ] }`, how the character sees a
  person now (`about` is another character or the player; at most 200 characters, first person, in the story's language,
  one constant `JOURNAL_LANGUAGE` in the plugin). `src` is the message key that wrote it, as for `said`. The effective line
  for a person is the newest one (a `by: "user"` line always wins; no route writes them yet). Per person the bag keeps the
  newest 4 sensor lines, so a swipe shows the line before. The sensor reports them in `people` (at most 2 a turn, only for a
  present character, never from the player; a line kept out is counted in `keptOut`). Carried like `said` (`src: "inherit"`)
  and dropped by Start clean. Reply prompt: its own part `Dashboard · journal` (after the Dashboard block, before `said`),
  for the characters whose notebook shows; mute per chat with the prompt board key `plugin:journal`. Config in
  **Worn and held things (#236, ids from the entity registry).** Each character of a snapshot keeps `items: [{ id, kind: "wear" | "hold", text, slot?, state? }]` (`slot` and `state` on worn things, Block 2B: see "Slots of worn things" below); `id` is the thing's registry id (`o1`, `o2` ... in `registry/<chatId>.json`), the same wherever the thing is (`itemSeq` is a leftover of the old per-character `i1` ids);
  `outfit` and `holding` are those items' texts joined with commas, so every reader of the old fields works as before. A snapshot from before
  the ledger gets its items from the two texts when it is read. The sensor's Previous state lists the items with their ids (`Wearing: o3 white top; o4 skirt`, `Holding: o7 axe`, `Objects here: o9 sneakers (at the entrance)`; up to three characters who are out of the scene keep a line with their ids too, so one who comes back is reported by id),
  and the sensor reports `outfit` and `holding` as `{ "see": [ { "id": "o3" }, { "id": "o4", "text": "skirt, torn" }, { "text": "new thing" } ], "off": [ { "id": "o5", "where": "on the sofa" } ] }`:
  Three guards in `applyLedger` read English item texts: a `text` on a listed id that says the item is gone ("left behind in the room", "thrown on the hanger"; `goneWhere`) is an `off` with that place; a `text` that names neither the item nor its kind is dropped and the listed wording stays; a worn item with no id that is the same kind of garment as exactly one listed item, with no colour against it (`sameKindOfGarment`), is that item.
  `see` names what the new messages show (an id for a listed item, with a `text` only for more detail or a new state, which is the same item;
  an id of an object lying in the scene or of a thing another character carries picks it up or takes it over; no id for a new thing), `off` names ids taken
  off or put down: with `where` the same id lies there among the scene objects, without `where` the thing only leaves the character (no place is invented).
  Handing a thing over is `off` on one and `see` with the id on the other. Words find a thing only when the sensor gave no id: first the character's own items,
  then the objects (and a thing just taken off), by the Dashboard's word match and then the registry's `resolveName` (never its one-letter-off step); else it is new.
  **One place only:** after a turn a thing id is on one character (worn or held), or among the objects, never both; a thing a character reports in `see` this turn wins over where it was.
  The scene's `layout.objects` are `[{ id, item, where }]`; the sensor reports them as `objects: { add: [ { "text", "where" } ], move: [ { "id", "where" } ], "remove": [ id ] }`
  (the older `{ add: [ { item, where } ], remove: [ item ] }` in words still works). `layout.byPlace` is `{ "<place id>": [ objects ] }`: what lay in a place the story left, kept
  under its id (at most 8 places); when the scene comes back to that place id its objects return, and a thing taken along is not also left there.
  `clock.placeId` is the registry place id (`l1` ...) of `clock.place`; "did the scene move" compares place ids first (a respelling the registry resolves to the same place is not a move)
  and the words only when an id is missing. **Migration:** a state from before these ids (items `i1` per character, objects without ids, clocks without `placeId`) is migrated on the next
  update, once: the same `character + i#` gives the same `o#` in every snapshot (`thingIds` in the state file keeps the keys; a snapshot from before the ledger keys by the item's words),
  an object without an id takes the id of the item a character had in the turn before when its words match, else gets its own, and the state is written back with the ids and the registry with the things and places.
  Once per state (`thingsFixed: 1`): one character's thing that the first migration gave two ids (by its words and by its item id) is joined, the later id merged into the earlier in the registry and in every snapshot, and what a snapshot kept only in `layout.left` is put under its place id in `layout.byPlace`.
  A sensor reply that still uses an `i1` id is read through `thingIds`. The older formats still work for a sensor prompt a user saved
  before: a plain text (the full list) and `{ add, remove }`. A held or worn item is never also kept among the scene `objects`. Each character
  also keeps `shownTurn`, the turn the story last showed their clothes; when it is `layout.clothesEvery` turns old (default 6, `0` switches it off, in
  `data/dashboard/config.json`) the prompt insert asks the writer to mention one or two characters' clothing again, briefly. This does not depend on the preset or the sensor prompt.
  `scripts/sensor-replay.ts` replays a saved chat through the sensor and scores the result against hand-written labels (`--turns N` for the first N replies; every model answer and the text values written in Cyrillic are kept in the results file). `scripts/sensor-bench.ts` (#576) runs invented Ukrainian scenes (pair events and general quality) on the three working sensor models and prints the table to keep next to a sensor prompt change.
  The state file's `usage` is `{ calls, inTokens, cachedTokens?, outTokens, lastMs, fast? }`. Since 4.187.0 `inTokens` is the whole prompt (the engine's `input` plus what the provider served from its cache) and `cachedTokens` the cached part; counts written before left the cached part out.
  `data/dashboard/lexicon.json` (optional, #236): words for the sensor's word scan, `{ wear: [...], dress: [...], touch: [...], carry: [...], off?: true }`.
  Code scans the whole new messages (before any cut) and hands the sentences that hold one of these words to the sensor as hints
  ("Word scan" block). Built-in lists cover clothing, dressing verbs and contact in many languages; this file adds to them. An entry
  is a stem (matches a word that starts with it, up to 4 more letters), `word!` (that word alone, or with s/es), a phrase (has a
  space or hyphen) or, for CJK text, a string matched anywhere. `off: true` turns the scan off.
  **Slots of worn things (Block 2B).** A worn item has `slot`, one of the wardrobe's worn and body slots (`hair`, `makeup`, `marks`, `head`, `face`, `outer`, `top`, `bottom`, `full`, `underTop`, `underBottom`, `legwear`, `feet`, `hands`, `accessories`; held things are the holding ledger), and may have `state` (any of `wet`, `torn`, `open`). The Previous state lists a worn item as `o3 white top [top]` (and `(wet)` after it when it has a state). The sensor gives `slot` with a new worn thing in `see` (`{ "text": "white top", "slot": "top" }`), and with a listed one only when it moves; `state` is a list, `[]` clears it, and a state word in the item's text (torn, wet, unbuttoned) sets it too. Code keeps the slot rules after every report (`settleSlots`): a one-item slot keeps the thing put on this turn and the others come off; a full outfit takes off top and bottom, a top or bottom takes off the full outfit; `marks` and `accessories` keep 12. What comes off this way lies among the scene's objects with `where: "nearby"`, under its id. An item from before the slots gets its slot from its words (the same word table as src/lib/wardrobe.ts, `WEAR_SLOT_WORDS`), else `accessories`. An older report without `slot` still works.
  **Start outfit (Block 2B).** While nothing is recorded for a present character, the sensor input gets a "Start outfit" block with the character's wardrobe start (the chat meta's `wardrobes`, else the card's `studio.wardrobe`), each thing with its slot, and is asked to report it under `see` unless the new messages show otherwise. A card with a wardrobe gives no Card attire line for itself.
  The sensor input also gets a "Card attire" block: the `Attire:` (or Outfit, Clothing, Wardrobe, and their translations) line of each present
  character from the card description, while the character has no recorded outfit or the new text names clothes. A `### Name` heading starts a
  section of its own, so a card of several characters gives each their line. It is a reference for wording only.
  `data/dashboard/config.json`: `journal: { on: true, inject: true, thoughtTurns: 3 (1-10), maxTokens: 120 (40-400, per character) }`.
  The entries part of the journal is Litopys `views` (above), unchanged in storage.
- `leaks` (#184 P3; remote kind Molfar.Vertep#415): `{ "<messageId>#<swipe>": { at, items: [ { who, factId, text, quote, status: "open" | "found" | "ignored", answeredAt?, remote? } ] } }`. A remote hit has `remote: "text" | "letter" | "call" | "video"` and `factId: "remote:<id of the newest player message>"`: in a scene where the base snapshot has someone in touch from elsewhere, every reply is checked (no code step), the sensor being shown the player's messages of that scene (the last 3, newest first, 1500 characters each, 3500 in all) as what that character must not react to beyond the channel; there is no "found out" for it. Otherwise: replies that let a character act on a secret it does not know (a restricted Litopys fact, `knownBy` a list without that name). Code finds the candidates (the new messages share content words with the fact), the sensor's call confirms (key `leaks` in its reply, `[{ id: "L1", quote }]` naming the lines it was shown) or, in fast mode, a small call made only when there were candidates. Config `leakCheck` (default true) turns it off. An open item holds back what the character would learn from that reply: its notebook notes are not written, and the Litopys chapter worker does not make it a knower of a fact that says the same (and is told the reply is not canon). `POST /dashboard/leak { chatId, key, who, factId, op: "found" | "ignore" }` closes an item (the app first calls `POST /litopys/facts { op: "know", id, who }` for "found out", which adds the name to the fact's `knownBy`); `GET /dashboard/state?view=1` lists the open ones as `leaks`. A re-read of the reply, an edit or a swipe replaces its item.
- Threads are quests (#117). A thread in a snapshot's `threads` is `{ id, text, done?, since, status: open|resolved, kind?,
  parent?, checked?, keptAt?, by?, resolvedAt? }`. `done` (#400, up to 200 characters) is the condition that ends the
  quest: the sensor writes a new quest's text as `goal | done when: condition`, code keeps the goal as `text` (what the
  Quests box shows) and the condition as `done`, and the next sensor input shows both again (`"goal | done when:
  condition"`). The sensor checks every open quest each turn and resolves it when it is done, failed or dropped (its
  scene is over, nobody pursues it). A kept quest keeps its `done` unless the report gives a new one; an `open` proposal
  and a quest accepted from one carry it too (`threads.added[].done`). Older files have no `done`. `kind` is `main`, `side` or `everyday` (missing = `side`, so every
  older file reads as side quests); `parent` is the id of an open main quest and makes the thread a step of it (a step
  closes with its main quest while that is resolved and is open again if it is reopened; when the parent is gone or no
  longer main, the step stands alone). Limits (config): `maxMain` 1-10 (default 1), `maxThreads` 1-20 side quests
  (default 3), `maxSteps` 1-1000 per main quest (default 6, no real ceiling); everyday ones are not counted against those, at most `maxEveryday` (1-20, default 10) stay open and each
  is closed by code after `everydayTurns` (0-30, default 8; 0 = never). `checked` counts Thread checks the story left
  the thread unchanged; at `retireAfter` (0-10, default 3; 0 = never) a main or side quest gets a `close` proposal.
  `keptAt` is the turn the owner said "keep open".
- `proposals`: `[ { id: "p1", type: "open"|"close", why: "limit"|"stale", turn, text, done?, kind?, parent?, threadId? } ]`,
  at most 8, newest last; `proposalsDropped` counts unanswered ones pushed out. An `open` proposal is a new quest that
  did not fit its limit (it is kept, not lost); a `close` proposal is a quest the story left alone. The owner's
  answers live in the notes overlay `data/dashboard/notes/<chatId>.json` (`threads.dismissed` ids, `threads.queued`
  quests the owner added at a full limit, `threads.added[].kind|parent|proposed`, `threads.edits[id].kind|parent|keptAt`),
  never in this file. Ops of `POST /dashboard/notes`: `thread-add {text, kind?, parent?}` (a full limit queues it),
  `thread-edit {id, text?, status?, kind?, parent?}`, `proposal-accept {id, replace?}` (a full kind names the open quest
  it replaces) and `proposal-reject {id}`. The sensor's `threads.open` items may carry `kind` and `parent`; a kept
  thread ignores them.
- Event ids the vocabulary does not have (#86): the sensor's id is first matched to the nearest known event (words of
  the id compared by stem, at least half of each side's words, a tie means no match: `jealousy` is `jealous_scene`,
  `check_on_her` is `checked_on_her`); what is still unknown counts as `other`. Those ids are counted across all chats
  in `data/dashboard/other-seen.json`: `{ v: 1, seen: { "<id>": { n, at, quote } } }` (30 most seen ids,
  lower-case words joined by `_`), listed in `GET /dashboard/config` as `otherSeen` without the ones that are events by
  now; `DELETE /dashboard/other-seen {id?}` forgets one or all. A `significant` event with an empty quote counts as
  `routine` (a `pivotal` one is kept); `keptOut.noQuote` says how many in the last report.
- `inherited` (#100): present when the chat continues another one (the link in `data/litopys/links.json`):
  `{ from, title, at, turn, notes, threads, snap }` with `snap` = the earlier chat's last snapshot (numbers, moods,
  scene, open threads) that the first sensor run reads on from; or `{ off: true, from, title }` after "Start clean".
  Carried notebook, names, `journal` and `said` entries have `src: "inherit"` and `fromChat`. Start clean also turns the Litopys
  backstory of that chat off.
- Joining two characters (#240). `POST /dashboard/notes { chatId, op: "merge-character", from, into }` (Dashboard names): `from` is the same person as `into`. In the registry `from` is merged into `into` (its names become spellings of `into`); in this file every snapshot (and `inherited.snap`) drops `from` where `into` is there (`into`'s numbers stay; `from`'s items join `into`'s, each keeping its registry id) and renames it where `into` is not; `present`, `events` (from, to), `edges`, `notebook` (also the `from` of a note), `said`, `names`, `history`, `journal` (also `about`), `leaks` and the user's own notes in the overlay move to `into` (a near copy of a note is not added twice); `personIds[from]` is removed. Refused with an `error`: the user's character (400), an empty or the same name (400), a name the Dashboard does not show (404), a pair marked different (409). `{ op: "apart-characters", a, b }` records the pair as different people in the registry and drops its suggestion; later reports never join them. Both answer `{ ok: true, view }`.

### The entity registry: `data/registry/<chatId>.json` (#240)

One file per chat, written by the Dashboard plugin (World DM and Litopys read it). One id per person, so one person is never two Dashboard characters. Design: `docs/ENTITY-REGISTRY.md`.

```json
{ "v": 1, "chatId": "c2", "from": "c1", "next": { "p": 6, "t": 1, "l": 1 },
  "entities": [
    { "id": "user", "kind": "person", "name": "Denis", "aliases": [{ "text": "Dan", "src": "persona" }], "src": "persona" },
    { "id": "p1", "kind": "person", "name": "Kaede Fuji", "aliases": [{ "text": "Kae", "src": "card" }, { "text": "Каэде", "src": "seen" }], "src": "card", "card": "kaede" },
    { "id": "p4", "kind": "person", "name": "Seraphina", "aliases": [], "src": "seen", "merged": "p2" } ],
  "apart": [["p2", "p5"]],
  "suggest": [{ "a": "p5", "b": "p2", "why": "same first name" }] }
```

- `kind` is `person` (`thing` and `place` come later); ids are `p1`, `o1`, `l1`, and `user` for the user's character (the persona's name; every earlier name of the user is an alias).
- `src`: `persona`, `card` (also `card` = the card id on the entity), `soul`, `group`, `seen` (the sensor wrote the name), `user`. An alias has its own `src` (`card`, `soul`, `seen`, `merged`, `persona`).
- `merged`: the entity was joined into another; every lookup of it returns the target. `apart`: pairs the user said are different people. `suggest`: pairs that may be one person, with a short `why` (`same first name`, `same name in another alphabet`, `one letter apart`, `two people fit`, `shares a word of the name`, `same name`).
- A name is found in this order: an exact name or alias, the same after transliteration, a single word that is the first or last word of exactly one person's name (titles do not count), a name one letter off. Two candidates at one step is no match: a new person and a suggestion. A spelling found by the last three steps is saved as an alias.
- Filled on every sensor run (idempotent): the persona and the user's names, the people of each member card (the card name, `### Name` sections, `Name:` / `Aliases:` lines), the card souls, the card name and the speaker names of the card's messages (aliases of the card's person). A chat that continues another starts as a copy of that chat's file (`from`), so ids stay the same.
- `GET /dashboard/state?view=1` has `suggest: [{ a, b, why }]`, the Dashboard names of two characters that may be one person (both are on the Dashboard); empty when there is none. The sensor's "Characters" block lists each person once with up to four other spellings (`Kaede Fuji (ally, she; also: Kae, Каэде)`), never the user's.

## Letters from cards: `data/letters/` (the Letters plugin; leave it to the Letters dialog)

Optional (#72), off until the player turns it on in Characters > More > Letters from cards. A card that is idle, never played, or played without a Soul writes a short in-character note; nothing is ever written into a chat.

| File | What it is |
|---|---|
| `letters/config.json` | Only what differs from the defaults: `enabled` (false), `idleDays` (14, 7-90), `perDay` (3, 1-10), `perCardDays` (30, 7-180), `model` (empty = Litopys' model, else the app's default). |
| `letters/inbox/<id>.json` | One unread letter: `{v, id, characterId, chatId?, why: "idle" or "unplayed" or "nosoul" or "meanwhile", ref?, by?, text, at, model}`. A `meanwhile` letter (#449 M3) tells the player about an off-screen event (`ref` "m3") or a rumour (`ref` "r1") of that chat's Meanwhile; `by` is the registry id of the character who wrote it. Deleted when opened or dismissed. |
| `letters/cards/<characterId>.json` | `{v, lastAt, lastWhy, soulAskedAt, muted}`: the card's cooldown, the once-only Soul nudge and the "do not write again" mark. Survives a dismissed letter. |
| `letters/day.json` | `{day, n}`: letters written today (UTC day). |

Not a file: the failure streak (#198, 4.109.0) is the browser's, `rp.letters.fails` in localStorage, `{n, since, code, message}` (`src/lib/letters-core.ts` `nextStreak`). Three passes in a row that wanted a letter and failed on the model (`error`, `no-model`, `bad-reply`) put the failure row in the inbox; a letter that arrives, another writing model or switching letters off clears it. So another device or browser starts its own count, and sync or backup carries none of it.

## Meanwhile: `data/meanwhile/` (the Meanwhile plugin, #449)
- `meanwhile/config.json`: only what differs from the defaults. `enabled` (false), `model` (""), `k` (3 events a pass, 1 to 6), `clockHours` (6), `minReplies` (2), `spoilers` (`none` | `hints` | `all`, default `hints`), `offCards` (card ids whose character does not act off screen), `rumours` (true: rumours spread while Meanwhile is on), `rumourCircles` (true: a rumour may be told to a whole group or to everybody at a place, Molfar.Vertep#564), `effects` (true: what an event changes is counted, #675), `plans` (true: a pass may move one step of one absent person's own plan, #675), `meetings` (true: two absent people at one place may meet, #675), `agreements` (true: the Dashboard notices agreements with a date and tells them when the time comes, #675), `news` (`never` | `rare` | `usual`, default `usual`: how often the queue brings news into a reply), `newsAsk` (false; true: news waits for the player's yes).
- `meanwhile/state/<chatId>.json`: `{ v: 1, chatId, cursor, next, passes: [{ key, at, reason, ids }], events: [...], log: [...], usage, lastFailAt, rumours: [...], nextRumour }`. `cursor` and each pass `key` is a message key `id#swipe`. An event is `{ id: "m1", who: [registry person ids], what, where (a place id or words), whereName, when, witnesses: [ids], visibility: "secret" | "local" | "public", effects: [...], afterKey, at, status: "active" | "undone" }`. `who` and `witnesses` are never the player's character ("user") and never anyone who was in the scene; effects are `front_clock {front}`, `relation {a, b, change: closer | cooler | break}`, `item_moved {item, to}`, `npc_moved {who, to}` and `mood {who, mood}` (#675, a few words in English), `injury_healed {who}`, each about people the event involves (for the last two, anyone in `who` or `witnesses`). The pass offers the model all but `item_moved`: the prompt lists no things, so an item id could only be made up. A swipe or a delete that removes the message `afterKey` marks the event `undone`; the caller retires its Litopys fact and then erases it. An event a letter told the player about carries `toldUser: "<letter id>"` (M3). `applies: true` (#675): made while `effects` was on, so the World DM and the Dashboard count it once; an event without it never counts. `plan: { who, id, outcome: "done" | "snag", got, next }` (#675): the event carries a step of that person's Dashboard plan `id`. A log entry may carry `plan: { who, got, need, outcome: "done" | "snag" | "wait", text, event? }` (`event: ""` = the model did not write it) and `doubles: [ids]`, the people left out because their names look like the player's character. Counted so far: `mwSeen`, the number of the last event counted, in `world/state/<chatId>.json` (a core key, so a rollback restores it) and in each Dashboard snapshot.
- An event may carry `continues: "<event id>"`: it takes that earlier event a step on (at most 3 in a chain); an event another one continues is not offered as news itself.
- The news queue, in the same state file: `offers` (the newest 60), `marks`, `skips` (10), `removed` (30), `newsLog` (40), `nextOffer`.
  - An offer: `{ id: "n1", ref: "m3" | "r1", kind: "event" | "rumour", with: [refs told along with it], way: "witness" | "hearsay" | "murmur" | "trace" | "word" | "talk", by (a registry id; for `murmur` the name of the group or place), teller?, did, text, before, when, where, for, at, try, why: "pulled" | "approved" | "retry" | "asked" | "roll", got?, need?, result: "" | "told" | "no", reply, judged: "sensor" | "words", only? }`. `for` is the key of the reply before the one it was made to (`start` for the first), so a swipe is offered the same news; `reply` is the key of the reply that got it; `only` ties it to one swipe after "Write it without the news", and `skips` then holds the `for` whose next version gets none. An offer whose `for` left the line is dropped.
  - `marks`: `{ "<ref>": "pull" | "fade" | "yes" }`, the player's say. `removed`: `[{ event, rumours }]`, what "Remove" took out, for Undo. `newsLog`: `[{ at, kind: "offer" | "held" | "told" | "no" | "pull" | "fade" | "yes" | "back" | "drop" | "restore", ref, way?, by?, why?, try?, got?, need?, for }]`.
  - What an offer told is marked on its event `toldUser: "news:<offer id>"` or its rumour `toldUser: { news: "<offer id>", by }`; the mark leaves with the reply.
- `GET /meanwhile/state` adds for the app, never stored: `coming` (`{ item?, why?, hold?: "off" | "part" | "skip" | "nothing" | "gap" | "roll" | "ask" | "scene", try?, got?, need?, left?, scene? }`), `news` on each event and rumour (`way` | `wait` | `told` | `secret` | `draft` | `gone`), `newsLog` in names, and `marks` (a list here: the replies that told news, `[{ key, ref, kind, way, by, text, when, where }]`). `POST /meanwhile/act { chatId, ref, do }` is the player's say.
- `promptBoard.off` of a chat may hold `plugin:meanwhile`: that chat gets no news note.
- A rumour (S3): `{ id: "r1", about: "m3" | "f12" (a Meanwhile event or a Litopys fact), aboutText, visibility (of what it is about), subject (registry id), source, truth: "true" | "twisted" | "false", carriers: [{ who, from ("" for the source), text (the version this carrier heard), truth (of that version), key (the pass's message key), at, via? (the id of the circle whose talk they heard it in; `from` is then empty) }], circles?: [{ id: "l3" (a place's registry id) | "group:<slug>", kind: "place" | "group", name, places: [registry ids of the places where its talk is overheard], from, text, truth, key, at }], quiet (passes with no hop), status: "active" | "faded", toldUser?: { letter, by } }`. At most 6 active rumours a chat, 24 carriers and 4 circles a rumour. A carrier or a circle whose `key` leaves the line is dropped on the next read, and with a circle everybody who heard it there; a rumour whose source went is dropped whole. A log entry may carry `rumours: { rolls: [{ kind: spread | circle | twist | birth | truth, rumour?, who?, circle? (its name), need, got, hit, none? (older logs only: a hit with nobody to tell), truth? }], born?, hops?, notes? }`.
- Circles are not stored by themselves: each pass finds them (`circlesOf`): the World DM's `group` and `place` records, groups a card tag names (`group: <name>`), and places. Who belongs: the record's `members`, a card tag, a person's record that names the group or place or the other way round (all the words of the name in one sentence; a name of one plain lower-case word does not count), and for a place whoever the last events left there. A group's talk is overheard at the places whose record lists or names it, or that its own record names; a place's also in what lies inside it, two steps down.
- The Litopys facts a rumour becomes (S3): one per version, id `mr:<rumour id>:<n>`, `rumour: true`, `truth`, `knownBy` the carriers of that version (the player's name too once a letter passed it on), `told` the teller when there is one (or "the talk at or among <circle>"), `heardBy` the names a reply that voices several reads instead of `knownBy` when a circle talks of it. Built in memory like the event facts (`meanwhileRumours`); a carrier of a true version is laid into the `suspectedBy` of what it is about (`mw:m3` or `f12`), in memory only.
- `meanwhile/feed.json` (M4): `{ v: 1, at, items: [{ id: "<chatId>-<ref>", chatId, ref, kind: "event" | "rumour", at, text, people: [names], cardIds: [card ids], visibility: "local" | "public" }] }`, the newest 50 of every chat; never a secret event or a rumour about one. Rewritten after a pass, a rollback and a config change; Social reads it (its manifest's `reads`).
- The Litopys fact an event becomes (M2a): a fact with id `mw:<event id>`, `origin: "meanwhile"`, `knownBy` = the canonical names of who and witnesses (never the player's), and, for the reply itself, of the people of the scene who could have heard of an event that is not secret (`heardOf`: here now and away from the scene at some reply since `afterKey`; a `local` event only at its own place), `secret: true` for a secret event, `src.to` the message the event follows. It is built in memory by Litopys (`meanwhileFacts`, `withMeanwhile`) for each reply, the What fired trace and the carries preview, from `meanwhile/state/<chatId>.json`, and only while `meanwhile/config.json` has `enabled: true`; the newest 30 active events. It is never written into `litopys/chats/<id>.json`, so the Library's Facts tab does not list it and a swipe (which marks the event undone) removes it. `factDraft` in the Meanwhile plugin is the same shape; `test/rp-meanwhile-memory.test.ts` keeps the two equal.

## Direction: `data/direction/` (the Direction plugin, Molfar.Vertep#496)

- `direction/config.json`: `{ "v": 1, "model": "<connection/model>" }`, one director model for every chat; `""` = none (the
  director makes no call and a chat plays as before).
- `direction/state/<chatId>.json`: `{ v: 1, chatId, on: true | false | null, lock: { ids: [memberId], at } | null,
  returning: { ids: [memberId], after: "<msgId>#<swipe>", at } | null, reports: [{ key: "<msgId>#<swipe>", at, tag, present:
  [memberId], sceneNew, model, ms, usage? }], log: [{ at, kind: report | error | on | off | lock | release, ... }],
  usage: { input, output, runs } }`. Reports and the log keep the newest 30. `tag` is one of lesson, break, lunch, club,
  commute, group_out, date, alone_moment, at_home, event. A report whose reply was swiped or deleted is dropped on the next
  read; `returning` is spent after the first reply that follows `after`.
- Genre rules (phase 2), in the same state file: `rules: { set: "" | "romcom", on, edits: { <ruleId>: { on?, need?, cooldown?, k?, m? } } }`
  (the built-in sets and their rules live in the plugin, only the player's edits are stored; a chat starts with no set and the rules
  off), `next: { id, rule, kind: interrupt | join | return, who: [memberId], with: [memberId], after: "<msgId>#<swipe>", forced, at } | null`
  (the note for the first reply after `after`; the engine counts `who` as present for that reply), `fires: [{ id, rule, kind, who, with,
  after, n, roll: { d1, d2, total, need } | null, tension, hold, payoff, result: came | mentioned | missed | yielded | null, carrier:
  "<msgId>#<swipe>" | "", forced, why, at }]` (the ledger the cooldown and the payoff are counted from; the newest 40; a firing whose
  `after` is gone from the line is dropped on the next read). The log gains `rule` (fired or missed, with the roll), `result`, `rules`, `skip`.
- The beat plan (phase 3a), in the same state file: `plan: { beats: [{ id, text, who: [memberId], when: { kind: "replies", n } | { kind: "tag",
  tag } | { kind: "place", place } | { kind: "manual" }, wait, skipped, skipN, addedN, dueKey, dueN, dueWhy }] }` (at most 20 beats, text at most
  400 characters; `skipN`, `addedN` (reply count when added or skipped), `dueKey` (`<msgId>#<swipe>` of the reply it became due on), `dueN`, `dueWhy`
  are the plugin's, never a client's). A beat's firing is a `fires` entry with `rule: "beat:<id>"`, `kind: "beat"`, a `next` of that kind
  (`who` may be empty), and result `sent` when nobody was named; a beat's status (waiting, due, queued, delivered, skipped, failed) is derived
  from the ledger. `dueKey` is cleared when its reply leaves the line. The log gains `beat` lines (`state: due | fired`).
- People of the World (phase 3b), same state file: a beat has `npc: ["n3"]` (ids of `person` records of the chat's `world/state/<chatId>.json`;
  read only, never written by this plugin), a rule edit has `from: "members" | "world" | "any"` (default members), a `fires` entry and a
  `next` have `npc: [id]` (a note may name a World person alone), a report has `others: [id]` only when the director was asked about the
  people a queued note names (a prompt line "others: ..." for that one reply). Result: `came` = named in `others`, `mentioned` = the name
  is in the reply, `sent` = a beat with nobody named. Members only are counted as present by the engine's `directionScene`; a World
  person has no card there.
- Genre sets (phase 4): `rules.set` may be `romcom`, `harem`, `slice`, `drama`, `thriller`, `detective`, `steamy`, `adventure` or `horror`
  (the sets live in the plugin: three rules each, extra scene kinds, three beat templates; only a chat's edits are stored). A report's `tag`
  may be any of the base ten (lesson, break, lunch, club, commute, group_out, date, alone_moment, at_home, event) or the nine extras (work,
  meal, downtime, argument, travel, danger, investigation, secret, night); the director is offered the base ten plus the chat's set's own
  extras. No file holds a draft: `POST /direction/draft` returns beats and the client saves the ones kept with `PUT /direction/plan`.
- A group file may carry `"direction": false`: its new chats start with Direction off. Absent = on once a model is picked.
  `"directionSet": "romcom"` makes its new chats start with that genre set on.
- Read by the engine plugin (`directionScene`) as well as by the Direction plugin; change both readers together.

## Agents: `data/agents/<id>.vertep-agent.json` (checked and run by the Agents plugin; no screen writes it yet)

An agent is data, not code: one Canvas file (`vertep-canvas` v1) with `kind: "agent"` and an `agent` header,
checked by `validateAgent` (`src/canvas-kit/boards/agent-check.js`) before anything runs it. The same function serves the
editor, the install screen and the runner. It is plain synchronous JavaScript with no imports, because the engine's QuickJS
sandbox loads one file per plugin and has no `TextEncoder` or `crypto.subtle` (the hash is a hand-written SHA-256); the
editor imports it typed through `agent-check.d.ts`, and `agent.ts` only adds the Canvas board on top. Design notes: issue #127 in Molfar.Vertep.

```json
{ "format": "vertep-canvas", "version": 1, "kind": "agent", "title": "Mood tracker",
  "agent": { "formatVersion": 1, "id": "mood-tracker", "version": "1.0.0", "name": "…", "description": "…", "author": "…",
             "trigger": { "when": "after", "everyN": 1, "keywords": [] },
             "models": { "fast": { "hint": "cheap, answers in JSON" } },
             "limits": { "maxCalls": 1, "concurrency": 1 },
             "derived": { "needs": ["llm", "read:lastReply"], "maxCalls": 1, "hash": "sha256:…" } },
  "nodes": [ … ], "edges": [ … ] }
```

- `agent.id` is a lowercase slug (2-41 characters). `trigger.when` is `before`, `parallel`, `after` or `manual`.
  `trigger.scan` (optional, a whole number from 1 to 50, default 2) is how many of the newest messages the `keywords` are
  looked for in; another value is `E_TRIGGER`. An older Roleplay ignores the field and looks at two.
  `models` names roles (`fast`), never a model id and never a key: the user maps a role to a connection at install.
- `derived` is computed from the cards: `needs` (permission tokens, sorted), `maxCalls` (model calls per run) and
  `hash` (sha256 of the header without `derived`, the cards without `x`/`y`, and the wires). A file whose `derived`
  disagrees with its cards is refused (`E_NEEDS_MISMATCH`, `E_CALLS_MISMATCH`, `E_HASH`), so a file cannot ask for
  more than the install screen showed. `compileAgent` fills it.
- Permission tokens: `llm`, `read:<source>` (`lastReply`, `lastUserMessage`, `history`, `card`, `persona`, `summary`,
  `authorNote`, `myPrevious`, `preGenInjections`, `parallelResults`), `read:state.<field>`, `write:state.<field>`
  (the Dashboard's fields), `read:own.<field>`, `write:own.<field>` (the agent's own state), `write:prompt`,
  `show:note`, `show:choices`, `show:panel` (the agent has a `panels` section).
- Ports are derived from a card's `params` (one input per `{{slot}}`, one output per JSON `shape` field) and use only
  `A-Z a-z 0-9 _ -`. Wire types are `text`, `number`, `flag`, `signal`; an output feeds an input of the same type, an input
  takes one wire, and the wires make no loop.
- Cards: `agent.input` (exactly one; `params.give`; an entry may carry `optional: true` (#403): a source with nothing for this chat then arrives as an empty text instead of missing data, which would skip every card that needs it; not for a number `state` field, `E_INPUT_OPTIONAL`; the trace of a skipped card and of the Input says `missing: <ids>`), `agent.output` (one or more; `params.kind` = `state-patch`,
  `note`, `prompt-insert` or `choices`, optional `params.show`), `text.template`, `model.ask` (`role`, `prompt`,
  `answer.as` = `text`, `yesno` or `json` with `shape`, `maxTokens`), `data.parse`, `logic.if` (outputs `yes`, `no`,
  `unknown`; missing data is Unknown, never No; optional `edge`, `once`, `cooldown`: below), `logic.merge`, `write.state` (`field`, `as`, optional `of`, optional `clamp`, optional `when` signal; below),
  `note`, and four cards for the agent's own state (below). A card of an unknown type is kept and warned about (`W_UNKNOWN_TYPE`); the agent will not run.
- Dashboard fields an agent may read (#132; reading only): an Input entry `{ id, source: "state", field, as, of? }` or an If
  operand `{ from: "state", field, as, of? }`. `field` must be on the list `DASH_FIELDS` of the checker, which keeps the
  user's own notes, the threads and what the characters said closed (anything else is `E_DASH_FIELD`). Scene fields, text:
  `present` (the names in the scene, joined with ", "), `place`, `weather`, `date` (the in-story date as the Dashboard words it, a
  world's own calendar too; missing without a calendar or with it hidden) and, a number, `day` (the day count of the story, 1 on
  the first day; `as: "number"`; read-only like `present`, so no Write card may name `present`, `date` or `day`, #402). Character fields: text `mood`, `condition`,
  `outfit`, `holding`, `goal`, and numbers `trust`, `comfort`, `attraction`, `respect`, `affection` (the Dashboard's
  disposition numbers). `as` is `number` for the numbers and `text` for the rest (`E_DASH_TYPE`). `of` names a character
  (case does not matter, and any other name of that person in the chat's entity registry finds it too: "Rhea" for "Rhea Faeth";
  `E_DASH_OF` on a scene field or an empty name); without it a character field is about whoever
  wrote the last reply in the chat, else the first character in the scene. The permission is the field alone
  (`read:state.comfort`), whichever character it is read for. The host reads `dashboard/state/<chatId>.json` and takes
  the newest snapshot among the chat's own messages (a swiped-away branch is not seen; a chat that continues another
  stands on the state it carried until it has its own), leaving out characters the user removed from the Dashboard.
  A value the Dashboard does not have is missing: a card that needs it is skipped, an If says Unknown. The executor gets
  the values in `ctx.dash` under `dashKey`: `field`, or `field@name` with `of`.
- The living portrait (#396): a `write.growth` card (permission `write:card.growth`; inputs `text`, optional `section`, `kind`,
  `title`, `basis` (all text), optional `when`; output `done`) stages `{ op: "growth.add", text, section, kind, title, basis }`, which the
  host turns into a `proposed` block of `characters/<id>/growth.json` (format above; an unknown `section` becomes `other`, a `kind`
  other than `added` is `changed`). The Input source `growth` (permission `read:growth`) gives what is already there in this chat (the blocks that act in it, #540), newest 20, one
  line a block ("- [personality] Title: text"), or "(nothing yet)"; missing in a group chat. The ready agent "Character growth"
  (`recipe-growth`) asks one question every eighth reply (the user's own "Every Nth reply" changes it) and writes one block.
- Dashboard fields an agent may change (#132, write): a `write.state` card `{ field, as, of?, clamp? }` with the permission
  `write:state.<field>`, one per field. The list is `DASH_WRITE_FIELDS` of the checker: the readable ones except `present`
  (it decides who is on the Dashboard at all), 12 fields. `as` and `of` follow the same rules as reading (`E_DASH_TYPE`,
  `E_DASH_OF`); `clamp: { min?, max?, maxStep? }` belongs to number fields (`E_DASH_CLAMP`). The staged write is
  `{ op: "dash.set", field, of?, value, clamp? }`. After a successful run the host applies it to the newest snapshot
  among the chat's own messages (the one the agent read; a swiped-away branch is not touched), for the character named in
  `of`, else whoever wrote the last reply. A chat the Dashboard has not read yet, a character that is not on the
  Dashboard (or was removed), an empty text and a value that is not a number are refused, and the run lists them under
  `refused`. A number is cut to a whole number in -100..100, then by `clamp.min`/`max`, then to `maxStep` from the
  current value; text is cut to 300 characters (200 for `place` and `weather`). A text field is marked fresh, so the
  next reply's Dashboard note carries it. Nothing is locked: the later writer wins. An agent runs after the sensor of the
  same reply, so its value stands for that turn; after that a text field changes only when the sensor reports a change,
  and a number carries on from the written value with the sensor's events added. Every applied write is kept in
  `dashboard/agent/<chatId>.json`, `{ v: 1, counter, entries: [{ id, agent, key, field, who?, before, after, at, undone? }] }`
  (`key` = the snapshot, `before` = the value replaced, exactly as it was stored), one entry for an agent, field, character and snapshot
  (a run done again replaces it and keeps the first `before`). The run record gets `dash: [{ id, field, who?, before, after, key }]`
  and `GET /agents/runs` marks the undone ones. `POST /agents/dash-undo { chatId, id }` puts `before` back, only while that
  snapshot is still the newest on the line and the field still holds what the agent wrote (else 409 with the reason).
  The Dashboard plugin (`relations`) applies the ledger again to a snapshot it makes anew (a message read again), so an
  earlier edit of the chat does not lose the change; an undone entry, or one whose message is off the line, is ignored.
- Code cards, no model and no permission, 0 model calls: `random.dice` (`count` 1 to 20, default 1; `sides` 2 to 1000,
  default 20; optional `bonus` -1000 to 1000; optional `when` signal; outputs `total` (number) and `rolls` (text,
  "4, 17")), `random.pick` (`items`: 2 to 40 `{ text, weight? }`, a weight 1 to 100 or 1 when absent; optional `when`; outputs
  `text` and `index`, 1-based), `text.extract` (`pattern` of up to 200 characters, optional `flags` from `i`, `m`, `s`, `group`
  0 to 9 and not above the pattern's groups, `all`: every match up to 20 joined with `join` (default `, `); input `in`;
  outputs `match`, and `none` (signal) when nothing matched, so the match path is skipped) and `text.cut` (`keep` `first`
  or `last`, `unit` `chars`, `words` or `lines`, `n` 1 to 20000; input `in`, output `text`). A bad parameter is `E_PARAM`, a
  pattern that does not compile `E_REGEX`. A pattern with a repeated group that holds a repeat or a choice, or a back
  reference, is `E_REGEX_RISK`: such a pattern can run for very long on a short text, and the plugin sandbox would be stopped
  after seconds. Dice and picks are seeded: the host passes `ctx.seed` = chat id, agent id and the turn key (`id#swipe`), so every
  pass of one run rolls the same, a regenerated reply with the same swipe repeats its roll, and a new swipe rolls again.
- `code.script` (the Script card, needs the permission `run:code`; checker `checkScript`, executor branch in `agent-run.js`):
  `{ code, inputs: [{ id, type }], outputs: [{ id, type }] }`, `type` is `text`, `number` or `flag`, at most 8 of each, `code` up to
  8000 characters, at most 6 Script cards in one agent (`E_SCRIPT_LIMIT`). `code` is the body of a function `(input, seed)` that
  returns a plain object; `input` has one key per declared input (a flag is `true`/`false`/`null`), `seed` is a string that is the same
  for every pass of one run. Ports: one input per `inputs` entry, one output per `outputs` entry, an optional `when` (signal in) and an
  optional `failed` (signal out). A bad shape is `E_PARAM`; code that does not parse is `E_SCRIPT_SYNTAX` (a best-effort check, the
  sandbox is the real one). The card waits like a model card (it counts toward `AGENT_MAX_ROUNDS`, and `E_ROUNDS` says "waits for
  the model or a script"). The executor asks the host: `{ node, kind: "script", code, input }` in `requests`, and the answer for the
  card is `{ value }` or `{ error }`. A failed script goes to the `failed` wire if one is drawn, else the run fails with the reason.
  Outputs are checked against their type: a number must be finite, a flag must be a boolean (it travels as `yes`/`no`), a text is a
  string or a number, clipped to the text limit. An output the code leaves out is missing data (a card that needs it is skipped).
  The permission is tied to the code: `agents/grants/<id>.json` keeps a fingerprint of the Script cards' code that was allowed (`codeSig`),
  and code that differs (an update, or a hand edit of the file) drops `run:code` from `needs` and `asked`, so the Allow page asks again.
  The sandbox is the engine's (engine 1.10.1+, `host.script`, the plugin permission `script`; an older engine fails the agent with
  "this Molfar Vertep is too old to run one"): QuickJS in a worker of its own, no clock (`Date`, timers, `performance`), no network,
  no files, no `process` or `env`; `Math.random` follows `seed`, so a reply runs the same every time. Limits: 1.5 s on the clock (it also counts time the device gave the engine no CPU; older engines allowed 0.5 s),
  16 MB of memory, 64 KB in, 32 KB out, 3.5 s of wall time for one script and 4 s for a pass, 16 scripts per pass. The code is
  data, never the plugin's source. The Allow page lists every Script card's code under "Read the code". Editor trial: the page asks
  `POST /agents/script` `{ code, input, seed }` (answers `{ ok, value }` or `{ ok: false, error }`) and runs the agent again with the answers.
- The `history` source takes `last` (the newest N messages, 1 to 60, default 10), `only` (`user` or `char`), `thinking`, and
  `tokens` (100 to 100000, optional: the oldest messages are dropped until the text fits, the newest is always kept; the
  size is estimated by script, not counted by the model's tokenizer). The agent's user can also set how often it runs
  (`byAgent.<id>.everyN`, 1 to 50, in place of the author's `trigger.everyN`).
- Input sources read by the host (`give[].source`, permission `read:<source>`): `litopysFacts` (the chat's active Litopys
  facts, pinned first then the newest, `limit` 1 to 60, default 20, one "- fact" line each; missing when Litopys has no
  record for the chat) and `lorebook` (entries of the books the chat uses, in this order: the card's embedded and linked
  books, the chat's own and its world book, then the global ones; entries that are enabled and constant, or whose keys appear
  in the last six messages; `limit` 1 to 20, default 8, "- title: text" lines). The lorebook source is an approximation of the
  app's scan: keys are plain text, regular-expression keys, groups, probability and timed effects are not applied, and a group
  chat reads only the first character's books.
- `params.show` on an Output, where a result may appear: `state-patch` → `log`, `feed`, `top1`, `top2`, `float`, `toast`;
  `note` → `note`, `log`, `feed`, `top1`, `float`; `prompt-insert` → `inspector`, `note`; `choices` → `bottom`, `log`,
  `float`. Anything else is `E_SHOW_NOT_ALLOWED`. A `parallel` agent cannot insert into the prompt (`E_PARALLEL_INSERT`).
- `params.position` on a `prompt-insert` Output, where the text goes in the outgoing prompt: `after-history` (the default, the
  end of the last player message), `system-start` (the start of the first system message) or `system-end` (the end of the last
  system message of the block that opens the prompt). A prompt with no system message gets one of its own. Another value, or a
  position on another kind, is `E_INSERT_POSITION`. The permission is the same `write:prompt`; the text is clipped at 4000
  characters and carries the agent's label. `replace` of existing prompt text is not offered.
- Own state (`agent.state`): fields the agent declares, kept apart from the Dashboard. A field is `{ "type": "number",
  "min", "max", "start" }`, `text`, `flag`, or `{ "type": "list", "item": { "name": "text", "level": "number" }, "max": 20 }`
  (a list must have `max`, 1 to 500, and 1 to 8 entry fields; at most 40 fields). Field names start with a letter and use
  `A-Z a-z 0-9 _ -`. Numbers are kept by code, not by the model: the model reports events, `logic.if` checks, the
  state cards count, and a number stays inside its `min`/`max`.
- State cards, each with the field in `params.field`: `state.read` (`as`; output `value`), `state.set` (`as`; input `value`),
  `state.add` (number field only; a fixed `amount` or a wire into the optional `by`), `state.list` (`op` = `add`, `update`,
  `upsert` or `remove`; `upsert` writes `list.upsert`: the entry whose `key` field equals the item's is changed, else a new one
  is added (a full list refuses it), so a tile or place said again does not use up the list; `item` repeats the entry shape; `key` names the entry field that finds the entry for `update`/`upsert`/`remove`; the
  inputs are the entry fields, or just `key` for `remove`). The three writers take an optional `when` signal and give
  `done`. A card that names a missing field is `E_STATE_UNKNOWN`; a type that does not match the schema is `E_STATE_TYPE`.
- Panels (`agent.panels`, at most 4): `{ "id", "title", "place": "float" | "top1" | "top2", "widgets": [ … ] }`, at most
  20 widgets. A panel describes, never runs: widgets `meter`, `number`, `counter` (a number field), `table` (a list
  field and its `columns`), `list`, `log` (a list field), `text` (a text field), `actions` (1 to 8 `{ label, send }`;
  `send` is put into the composer, nothing is sent by itself), `html` and `grid`. `bind` must name a state field of the right
  type (`E_BIND`); an unknown widget or bad `actions` is `E_WIDGET`.
- `html` widget, mode A (the author writes the markup): `template` up to 8192 characters, an optional `height` of the frame (a whole number of pixels, 40 to 600, default 80; else `E_WIDGET`), slots `{{field}}`, `{{#each list}}…{{/each}}` (the entry's fields
  inside, no nested `each`) and `{{#if field}}…{{/if}}`. The checker refuses a template with a slot that is not a field
  (`E_TPL_FIELD`), an unclosed block (`E_TPL_UNCLOSED`), or markup that can run code or load something
  (`E_TPL_FORBIDDEN`: script, frames, forms, `<link>`, event handlers, `src`/`href`, `url()`, `@import`). The check is
  deliberately loose and is not the only guard: the renderer must still escape every value and show the result in the
  sealed `srcdoc` frame without scripts. The app does this (`src/lib/agent-template.ts`, `components/chat/agent-html.tsx`):
  values are escaped, an `{{#each}}` takes at most 50 entries, a flag prints ✓ or –, a missing field prints nothing,
  the frame has `sandbox=""` and a `Content-Security-Policy` of `default-src 'none'; style-src 'unsafe-inline'; img-src data:`,
  and a template the checker would refuse is not drawn. The widget shows in the floating window; a bar above the chat
  skips it. `templateProblems(template, state)` of the checker is what the editor shows while the template is typed.
- `html` widget, mode B (the model or a Script card writes the markup): `{ "w": "html", "bind": "<text field>", "height"? }`, with no
  `template`. A widget has `template` or `bind`, never both and never neither (`E_WIDGET`); a `bind` that is not a `text` field of the
  agent is `E_BIND`. The app reads the field at draw time and passes the string through `cleanMarkup` (`src/lib/agent-markup.ts`), an
  allow-list tokenizer and rewriter: HTML and SVG tags from a fixed list, attributes from a fixed list with a shape check, `style`
  limited to a list of properties and values without `url()`, `expression`, `@import` or `behavior`; the content of `script`,
  `style`, frames, `object`, `embed`, `form`, `link`, `meta`, `base` and comments is dropped with the tag; no `href`, `src`, `xlink:href`
  or event handler survives; at most 8192 characters and depth 20, the rest is cut. The clean string goes into the same sealed frame as
  mode A (`sandbox=""`, the same CSP), so mode B adds nothing the frame did not already forbid. An empty field shows "Nothing drawn yet."
  Tests: `test/rp-agent-markup.test.ts` (about 50 hostile vectors and a fuzz), `test/rp-agent-script.test.ts`.
- `grid` widget (a board of tiles: a map of territory, a dungeon floor): `{ "w": "grid", "label"?, "bind", "cols", "rows", "x", "y", "cell", "legend" }`.
  `bind` is a **list** field whose entries have two number fields and a text field; `x` and `y` (two different number
  fields) give the column and the row, `cell` (a text field) the tile's state; a wrong name is `E_BIND`. `cols` and
  `rows` are whole numbers from 1 to 16 (`E_WIDGET`). Optional `send` (1 to 200 characters, only the slots `{{col}}`, `{{row}}`
  and `{{state}}`; `E_WIDGET` otherwise) makes every tile, empty ones too, a button that puts that text in the message box
  (`insertIntoComposer`, nothing is sent); without it a board is only to look at. `legend` is 1 to 8 states `{ "value", "label", "tone", "mark"? }`:
  `value` (1 to 40 characters, unique) is the text the entry holds in its `cell` field, `label` (1 to 30 characters) is
  what the person reads, `tone` is one of `ok` (green), `info` (blue), `warn` (amber), `bad` (red), `accent` (violet),
  `muted` (grey) and `mark` (one or two characters, default the first letter of the label) goes on the tile, so colour is
  never the only sign. The colours belong to the app (they follow the theme); a file cannot name one. Columns and rows
  count from 1. An entry is one tile; when two entries name the same tile the later one wins, so a state changes by
  saying the tile again (a list at its `max` takes no new entry, so ask for a new one only when a tile changed). A number
  is rounded to the nearest tile; an entry outside the board, or without numbers, is not drawn and the widget says how many
  were left out. A state that the legend does not name is drawn as a grey tile with a question mark. Tiles with no entry are
  empty. Without `send` nothing on a board is a button. It shows in the floating window; a bar above the chat skips it. The app does this in
  `src/lib/agent-grid.ts` (`gridModel`) and `components/chat/agent-grid.tsx`; the editor has a form for it. Recipes that use
  widgets: `recipe-map` (an `html` widget draws a free-field map from a list of `{ name, x, y }`, up to 50 places, and rings the place the story is in, 1.1.0) and `recipe-territory` (a
  `grid` that writes its tiles with `upsert` on a `tile` text key and has `send`, 1.1.0), both in `.skills/agent-craft/references`.
- Trial run (editor only): `runAgent(file, { …, explain: true }, answers)` also returns `wires`, `{ "<node>:<port>": { state: "value", value } | { state: "skip" | "wait" | "missing" } }` for every output port. The runner plugin never sets `explain`. `src/lib/agent-dry.ts` loops the executor, answering each model request from the person's text or an example.
- Presets, `data/agents/presets/<id>.json` (written by the engine plugin, not yet by any screen):
  `{ "format": "vertep-agent-preset", "version": 1, "id", "name", "items": [ { "agent": "<agent id>", "on": true,
  "phase": "before" | "parallel" | "after" | "manual", "wait"?: false } ] }`. `wait: false` (only read for an agent that runs
  `before` the reply) means the reply does not wait for it: it runs beside the reply and its hint goes into the next reply;
  absent = the reply waits and the hint goes into this reply. A preset names agents, never holds them, and gives no
  permissions (the user confirmed those when installing the agent). The order of `items` is the order inside a phase;
  `phase` is optional (the agent's own `trigger.when` then applies); at most 50 items, an agent once. Routes:
  `GET /agent-presets`, `GET|PUT|DELETE /agent-presets/<id>` (PUT cleans the file and refuses one without `items`).
- The agents' settings, `data/agents/settings.json` `{ "defaultPreset": "<preset id>" | null, "silentNotes"?: true }`, `GET|PUT /agent-settings` (a PUT changes only the fields it names). `silentNotes` hides every agent's *notes* in the chats (under the reply, the feed, pop-ups); choices, panels and prompt inserts are not affected and the run log keeps the notes. Absent = notes are shown.
  A chat with no binding follows it.
- A chat's binding, meta `agents`: `{ "v": 1, "preset"?, "own"?, "show"?, "also"? }`. With `preset` and no `own` the chat follows the
  preset live (a change to the preset reaches it at once). The first change made in the chat (turn an agent off, add or
  remove one, reorder, change a phase, pick another place to show) writes `own`, a copy of the items as they were, and from
  then on the chat does not follow the preset; `own: []` means "no agents". `show` maps an agent id to the place the user
  chose (`log`, `feed`, `top1`, `top2`, `float`, `toast`, `note`, `bottom`, `inspector`); whether that place suits the
  agent's Output is checked when it runs. `also` maps an agent id to `true`: the chat draws that agent's latest run in a folded block above the composer as well as in its place (`components/chat/agent-block.tsx`; a reset drops it). The chat's Agents tab offers only the places in the agent's `places`. A `note` shown in `feed` is drawn as a plain muted line under the reply instead of a card. A preset or an agent that is gone does not break the chat: the entry is
  skipped. Forks copy the binding with the rest of the meta. Set whole with `PATCH /chats/<id>` `{ agents }` (`null` = back
  to the default) or at creation, `POST /chats` `{ agents }`. Better, one change at a time: `POST /chats/<id>/agents`
  `{ op }` with `op` = `preset` (`preset`: id or null; drops `own`), `reset` (drops `own` and `show`), `add` (`agent`, `phase?`),
  `remove`, `toggle` (`on`), `phase`, `move` (`to`: position), `show` (`place`: a place or null), `also` (`on`: true = also in the block), `wait` (`wait`: false = the reply does
  not wait for this agent, true = it does); it answers what runs now,
  as does `GET /chats/<id>/agents`: `{ presetId, presetMissing, followsPreset, items: [ { agent, on, phase?, show, also? } ], silentNotes }` (`silentNotes`: the agents' notes are switched off, see the agents' settings below).
**The If card's memory (#155).** `logic.if` may carry `edge` (boolean), `once` (boolean) and `cooldown` (a whole number, 0 to 50,
in runs of the agent; `E_IF_FIRE` otherwise). They only hold back a Yes: `edge` lets it through when the card did not say Yes the
last time it answered Yes or No (an Unknown does not count and does not reset it), `once` only the first time, `cooldown: N` not
until N runs have passed since it last fired. A held Yes fires none of the three outputs (the card is skipped, so is what hangs on
it); No and Unknown are never held. The rule operator `changed` (all three types; no right side) answers Yes when the value
differs from what the card saw on its last run, No on the first look or when it did not change, Unknown when the value is missing.
The card's memory is `{ last, fired, count, seen }` per card id; the host keeps it in the agent's state file (below) and a card
that is gone loses it. The run log's trace for an If has `out.why`: every rule with what it read (`comfort (15) lt 20 = yes`),
and a held card shows `out.held` (`edge: it was already true last time`).
**What an If rule reads (#155).** A rule's `left` (and `right`) is a literal `{ value }`, or one of `{ from: "wire", port }`, `{ from: "state", field, as, of? }`
(a Dashboard field, #132), `{ from: "chat", what: "messageCount" | "lastSpeaker" }` and `{ from: "dice", die: "fate" | "life" | "pace",
what: "rolled" | "outcome" }` (the World DM's dice; `E_DICE_OPERAND` otherwise). `rolled` is a flag (`yes` when that die put a note into
the reply the run follows, else `no`), `outcome` is text: `miss`, `no_but`, `yes_but` or `full` for the fate and pacing dice, `minor`, `notable`
or `major` for the life die; a die that did not roll has no outcome (the rule is Unknown). A card with a die operand needs the
permission `read:dice`. The host fills `ctx.dice = { fate|life|pace: { rolled: "yes"|"no", outcome? } }` from the chat's roll log
(`world/dice/<chatId>.json`, `diceFor` in the runner plugin): the rolls with `inserted: true` that belong to the last reply (a `send` or `next` roll
made when the chat had as many messages as the reply's index; a `swipe` or `continue` roll that names the reply), the newest per die. An agent that
runs before or beside the reply finds nothing rolled yet, so dice rules belong to agents that run after the reply. After a swipe back to an older
version of a reply the newest roll is read, not the one of that version. A run reads the dice of the reply it follows; there is no cascade (a rule
cannot trigger another run), so there is nothing to cap: the graph has no loops (`E_CYCLE`).

### Running an agent (`agent-run.js`)

`runAgent(file, ctx, answers)` in `src/canvas-kit/boards/agent-run.js` runs a checked file for one turn. It is pure: it never
calls a model or touches a file, and it is called again with more `answers` until it is done, like the engine's two-phase
generation. `ctx` = `{ inputs, own, dash, chat, memo, n }` (`memo` is the If cards' memory, `n` the number of this run of the agent in the chat): `inputs` is what the host read for the Input card, by `give` id; `own` the
agent's own fields; `dash` the Dashboard fields (`state` sources and `state` operands read these); `chat` = `{ messageCount,
lastSpeaker }`. `answers` = `{ <model.ask card id>: { text } | { error } }`. The result is one of:
- `{ status: "need", requests }`: the `model.ask` calls that can run now (all independent ones at once), each `{ node, role,
  prompt, maxTokens }`. The prompt already carries the format the card expects (YES/NO on the first line, or JSON in the
  card's `shape`).
- `{ status: "done", writes, outputs, calls, trace, memo }`: `memo` is the If cards' memory after the run; `writes` are staged changes (`dash.set`, `own.set`, `own.add`,
  `list.add`, `list.update`, `list.remove`), applied by the host only after a successful run, with
  `applyWrites(schema, own, writes)`; `outputs` are what the Output cards produced (`state-patch`, `prompt-insert`, `note`,
  `choices`, each with its `show`); `trace` says for every card whether it ran, was skipped or waited.
- `{ status: "failed", reason, node }`: a model call failed, an answer did not fit the card's `shape`, or `data.parse` failed
  with no `failed` wire.

A wire carries a value, or *skipped* (that path did not fire), or *missing* (an empty field, an unread source). A card that
needs a value and gets either is skipped, and so is everything that depends only on it; a skipped card costs nothing.
`logic.if` is the exception: missing data is `unknown` there, never `no` (a rule on a number that is not there answers
Unknown; `isSet` and `isMissing` ask exactly that). A YES/NO answer the executor cannot read is `unknown` too. `applyWrites`
keeps numbers inside the field's `min`/`max` (and a card's `maxStep`), refuses a wrong type or a missing field, and a full
list takes no new entry; each refusal is returned, nothing throws. `agent-run.js` shares the sandbox rules of the checker
(no async, no globals) and its only import is the checker; the runner plugin carries both pasted together.

### The runner: `plugins/agents`

The Agents plugin installs checked agent files and runs them: after a reply, before it (inside the plugin's `llmRequest` hook) and
beside it (a call the app makes when a send starts). The routes below and the hook are the whole interface. Files, all under `data/agents/`: `<id>.vertep-agent.json` (the installed, compiled agent),
`grants/<id>.json` (`{ v: 1, needs: [...], asked?: [...] }`: what the user confirmed, and every need the person was shown, so `GET /agents/list` can report `added`, the needs a later version asks for), `config.json` (`{ model?, models?: { <role>: <model> } }`),
`state/<chatId>/<id>.json` (`{ v: 1, own, last, before }`: the agent's own fields in that chat, the text it left for its
`myPrevious`, and the state and message id before its last run), `runs/<chatId>.json` (`{ v: 1, runs }`, the newest 100) and
`inserts/<chatId>.json` (`{ v: 1, items }`, hints waiting for the next reply). A run record may carry `tokens: { in, out }` (what its model answers used, when the provider told), `batched` (how many of its questions went out in a batch) and, from 4.183.0, `answers` (the model's text answers of that run by card id, each cut to 6000 characters, `AG_ANSWER_MAX`; a Script card's result is not kept) with `answersCut` (the card ids whose answer was cut). A failed run keeps them too. The Try tab replays them through `replies` of `POST /agents/dry` (#211).
  **Batching.** A `model.ask` card may have `batchKey` (null, or up to 40 of `A-Za-z0-9_-`; anything else is `E_BATCH_KEY`). In one pass, cards of any agents with the same `batchKey` and the same model (two or more, at most 20) go as ONE request `bt_<n>`: the prompts under `===== TASK k =====`, the answers expected under `===== ANSWER k =====` marker lines, output limit the sum of the cards' limits (cap 8000). A reply that is not exactly the n answers in order, or a failed call, puts those cards in the stash's `nobatch` and they are asked singly in the next pass. A card with no key is never batched.
- `POST /agents/inspect` `{ files: [...] }` (at most 20): what agent files WOULD be, writing nothing: for each `{ id, name, description, version, trigger, needs, granted, missing, unsupported, maxCalls, cost, installed, scriptsMissing }` or `{ error }`. The new-chat step uses it to show what a ready agent reads, shows and costs before anything is installed; `installed` = an agent of that id exists (the step never overwrites it); `scriptsMissing` = the file has a Script card and this engine cannot run one.
- `PUT /agents/install` `{ file, grant? }`: checks the file (a file that lies in `derived` is refused with the checker's
  errors and nothing is stored; one without `derived` is compiled), stores it and answers `{ id, needs, granted, missing,
  unsupported, warnings }`. `grant`: `true` or a list of permissions the user confirmed. A new version keeps the permissions
  already confirmed for what it still asks; it runs only when everything it asks for is confirmed.
- `GET /agents/list` (each agent also carries `places`: where the chat may move its results, from its Outputs and panels, the author's default first), `POST /agents/grant` `{ id, tokens }`, `DELETE /agents/<id>`, `GET|PUT /agents/config`. `agents/config.json` also holds the user's own choices per agent, never the agent's file: `byAgent: { <id>: { models?: { <role>: <model> }, maxCalls? } }` (`PUT` with `byAgent` replaces the whole map; `maxCalls` 1 to 50). The list carries them as `own` (with the agent's `models`, the roles its author named). The model for a question is the agent's own `models[role]`, then the app-wide `models[role]`, then `model`, then the rest of the chain below. An agent whose cards can make more calls than its `maxCalls` is blocked (`blocker`: "Can make up to N model calls a run, over your limit of M for this agent") and does not run; removing the agent drops its entry, an update keeps it.
- `POST /agents/run` `{ chatId, agent? }`: runs the agents the chat uses (its binding, see above) that are set to run `after` a
  reply, in the engine's two-phase style: it asks the models and is called again with the answers. The model for a question is
  the agent's own `byAgent[id].models[role]`, else the `models[role]` of `config.json`, else its `model`, else the Dashboard sensor's, else the chat's, else the app's. Skipped
  and why: not installed, off, waiting for permission, trigger (`everyN`, `keywords`) did not fire, already ran for this reply.
  `agent` runs that one agent by hand whatever its trigger says. A failed run is logged and leaves the state as it was.
  An agent whose last 3 runs in this chat all failed because a Script card was ended for taking too long (`scriptStuck`) is
  skipped with "Paused: its script ran out of time ..." until it is run by hand and a run works; each such run costs the
  script's whole 3.5 s of wall time (#273).
  A regenerated reply replaces the run of the same message instead of counting twice (only the newest run is undone this way).
  `phase` (default `after`) is `after` or `parallel`: with `parallel` the call comes from the app when a send starts, carries
  `userText` (what the user wrote, not saved yet) and runs the agents set to run `parallel`, and those set to run `before` with
  `wait: false`. They read the saved chat and that text as the last user message; a hint they leave goes into the next
  reply. An agent set to run `before` the reply with `wait` on runs in the request hook of a `send` (not on a swipe, continue or
  a group member's turn, which reuse the hint of the last run): it reads the saved chat plus the message as the model gets it,
  and its hint is added to this reply. If it fails, the reply goes without the hint and the failure is in the log
  (`phase: "before"`); the app shows it with a Run again button, which runs that agent by hand (`agent`). The run of the same
  message is not repeated (`already ran for this message`); the number of replies for `everyN` counts the one being made.
  The runner carries the answers of earlier rounds in the stash (route) or in the hook's ctx (`stash`), because the engine hands
  a plugin only the newest round's answers.
  Rounds: every question that can be asked now is asked in one round, so cards side by side cost one round, not many; a
  question that needs an earlier answer waits for the next round. The plugin's `manifest.json` carries
  `limits: { passes: 8, concurrency: 3 }`, which the engine reads (engine 1.5.0 and later; an older engine keeps 3 passes and
  runs an agent with more than two model calls in a row never to the end). The checker refuses an agent with more than
  `AGENT_MAX_ROUNDS` (7) model calls on one path (`E_ROUNDS`), and a run that is still asking after the seventh round fails
  with that reason in the log instead of vanishing. The engine runs the questions of one round up to three at a time, at least
  250 ms apart, and tries a question again after a 429.
- `GET /agents/state?chatId&agent` (the agent's own fields), `DELETE` the same (start over), `GET /agents/runs?chatId`, `GET /agents/panels?chatId` (the panels of the chat's agents that are on and allowed, each with its state schema, its state and the state before the last run; the app draws them in `top1`, `top2` or the floating button).
- **Trial on a real chat.** `POST /agents/dry` `{ chatId, file | draft | agent, probe?, live?, inputs?, own?, replies?, model?, seed? }`
  reads the chat and runs one agent over it; nothing is written (not the chat, the agent's memory, the run log or the
  Dashboard). The agent is the editor's file as it stands (`file`), a draft by name (`draft`) or an installed id (`agent`); a
  file that does not pass the check is refused with 400 and the checker's `errors`. The Input card is read by the same
  readers a real run uses; `inputs` (by give id; `""` = empty) and `own` (memory fields) replace what the chat has. `probe: true`
  only answers `{ source, chat: { id, title, messages, lastSpeaker }, maxCalls, models, inputs: [{ id, source, field?, text,
  tokens, empty }], own }`, where `models` is the model each role would ask. Without `live` no model is called: each model card
  gets `replies[<card id>]` or an example in the format it asks for. With `live: true` the questions go to the model: for a role,
  `model`, else what the user chose for the agent (`byAgent`, `models`, `model` of `agents/config.json`), else the chat's own model,
  else the app's (not the Dashboard sensor's); it refuses when the agent can make more calls than the user's limit for it (400).
  The answer is the editor's trial result: `status`, `reason`, `node`, `calls`, `asked` (`node`, `prompt`, `reply`, `example`,
  `model?`, `error?`), `wires`, `nodes`, `trace`, `ownWrites`, `dashWrites`, `refused`, `ownAfter`, `outputs`, plus `live` and,
  when live, `usage` (`input`, `output`, `cost`, `priced`). The editor's Try tab uses it ("A real chat": fills the boxes from the
  chat, then runs with the model once and keeps the answers in the boxes, or takes the `answers` of a logged run of the
  agent in that chat from `GET /agents/runs`, "Answers from a past run"); Molfar's `agent_dry_run` tool wraps it. A trial seed
  defaults to `<chatId>|<agentId>|dry`, so dice and picks repeat.
- **Checker findings in lists.** The `errors` and `warnings` of `GET /agents/list` and `GET /agents/drafts` are `{ code, message, node?, nodeTitle? }`: `node` is the card's id and `nodeTitle` its title (added by the plugin, so a list can name the card without the file). The app shows a sentence per code (`src/lib/agent-issues.ts`, keys `ag.issue.<CODE>` and `.fix`) with the code as a small chip; a code with no text shows `message`.
- **Drafts.** A file Molfar (or anyone) writes to `data/agents/drafts/<name>.vertep-agent.json` waits there for the user. The
  Agents sheet lists the drafts with what an install would say about each (`errors` and `warnings`, the checker's own codes
  and messages) and an Install button; a draft with errors cannot be installed. `GET /agents/drafts` (`{ drafts: [{ name, id,
  title, description, needs, maxCalls, installed, errors, warnings }] }`, at most 50), `POST /agents/drafts/install { name }`
  (the same reply as `PUT /agents/install`; the user still has to allow), `DELETE /agents/drafts/<name>`. The file needs no
  `agent.derived`: the check fills it in. The draft stays after install, so a fixed file can be installed again as an update.
  The editor (Canvas, tab Agents) also uses `GET /agents/drafts/<name>` (`{ name, file }`, or `{ name, text }` when the file is
  not JSON), `PUT /agents/drafts/<name> { file }` (saved as it stands; not checked, work in progress may have errors) and
  `POST /agents/drafts/copy { id }` (a copy of an installed agent as a draft, without `derived`; a draft of that name that is
  already there is kept and returned with `existing: true`). A name is 1 to 100 characters: letters, digits, `_`, `-`.
- **The editor (the Forge).** Canvas has a third tab, Agents: the drafts as a list, a new agent from a ready recipe, and one
  agent as cards on its own board (`forge/agent-board.tsx`: a row for each port, wires from port to port; the Chat links board of the kit is unchanged) with a form for the picked card and a tab for the agent itself (name, id, trigger,
  its own state fields, panels by forms with the JSON folded below; renaming a state field renames it in the cards and panels too). It checks the file as it changes with the same checker the plugin uses, saves the draft
  after a short pause, and installs it through the drafts route; Install is off while the check has errors. The recipes it starts
  from are the skill's JSON files, copied into `src/lib/forge-recipes.ts` by `bun scripts/sync-agent-recipes.ts` (a test fails
  when the copy is old). A phone gets the cards as a list and the same forms in a sheet.
- **Choices.** An Output `choices` (up to 6 lines, one per choice) belongs to the reply it was made for. While that reply is the
  last message of the chat, `bottom` (also the default) shows the choices as buttons above the composer, `float` puts them in the
  floating card, `log` under the agent's line of the run log. A tap puts the text in the composer; it never sends. Once the user
  writes, the buttons are gone.
- **Hint for the next reply.** An Output `prompt-insert` is kept in `inserts/<chatId>.json` and added to the end of the last user
  message of the next reply request (`position` is not used yet), with the agent's label, for as long as the agent is on in
  the chat; the agent's next run replaces it.
- **Not yet.** The sources `preGenInjections` and `parallelResults`: an agent that needs them installs but does not run, and says so.
  The source `summary` gives the agent nothing (it reads as empty). The triggers `before` and `parallel` do run (see the runner's
  `phase` above).
- The plugin carries a generated copy of `agent-check.js` and `agent-run.js` between two marker lines; after editing either,
  run `bun scripts/sync-agents-plugin.ts` (a test fails when the copy is old).

Errors the checker raises: `E_ENVELOPE`, `E_FORMAT_VERSION`, `E_ID`, `E_TRIGGER`, `E_DUP_NODE`, `E_PORT_ID`,
`E_ROLE`, `E_IF_EMPTY`, `E_IF_OP`, `E_IF_OPERAND`, `E_INPUT_COUNT`, `E_OUTPUT_COUNT`, `E_INSERT_POSITION`, `E_SHOW_NOT_ALLOWED`,
`E_EDGE_NODE`, `E_EDGE_PORT`, `E_EDGE_DIRECTION`, `E_TYPE`, `E_TWO_WIRES`, `E_UNWIRED`, `E_CYCLE`, `E_ROUNDS`, `E_BUDGET`,
`E_STATE_FIELD`, `E_STATE_LIMIT`, `E_STATE_UNKNOWN`, `E_STATE_TYPE`, `E_STATE_OP`, `E_PANEL`, `E_WIDGET`, `E_BIND`,
`E_TPL_FIELD`, `E_TPL_UNCLOSED`, `E_TPL_FORBIDDEN`, `E_SCRIPT_LIMIT`, `E_SCRIPT_SYNTAX`; the derived-field errors `E_NEEDS_MISMATCH`, `E_CALLS_MISMATCH`, `E_HASH`; warnings
`W_UNKNOWN_TYPE`, `W_ISLAND`. Tests: `test/rp-agent-board.test.ts`, `test/rp-agent-grid.test.tsx` (the grid widget), `test/rp-agent-run.test.ts` and `test/rp-agent-check-sandbox.test.ts` (runs the source in a bare context; examples: `test/fixtures/mood-tracker.vertep-agent.json`, and `dungeon-keeper.vertep-agent.json` with own state and a panel).

### The persona file: `personas/<id>.json`
Pass-through JSON: `id, name, avatar, title, description, pronouns, lorebookIds, binding, boundCharacterIds, autoLock, createdAt, profile, dialogueColor` as before, and since Roleplay 4.79.0:

| Field | Meaning |
|---|---|
| `tags` | Names of the persona's tags (strings). A tag marked `asFolder` in the shared tag list (`library.json`, entries with `scope: "persona"`) is also a folder: the persona is in every folder it has a tag for. |
| `gallery` | `string[]` of stored media urls: portraits generated for the persona. `avatar` is the one in use. |
| `cardTasks` | `{ model?, visionModel?, maxInput?, maxOutput? }`: the models for this persona's Structure it, Fill empty and portrait reading, same shape as a character's card tasks. |
| `ownLorebookId` | The one of `lorebookIds` that is the persona's own book, or missing. The id is also in `lorebookIds`, so the prompt engine, which reads `lorebookIds`, is unchanged. Unlinking it clears this field; deleting the book clears it too. |
| `lorebook` | Only in an exported file (Personas > Export, Backup): the own book inline, in the stored book shape of `lorebooks/<id>.json` without its `id`. Import stores it as a new book (a new id, a name that does not clash: `Name (2)`), sets `ownLorebookId` to it, links it first and removes the old own id from `lorebookIds`. It is never kept in `personas/<id>.json`. A persona can only own one book; every other id in `lorebookIds` is a plain link and travels as an id only. |
| `folderId` | Not used. |
