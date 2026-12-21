# World package: `vertep.world-package` v1

One JSON file that carries a whole story into Roleplay: the player's persona, character cards, lorebooks, a
saved World DM world with its records, fronts and events deck, a group, and the opening of the first chat.
Any app or tool may write it (a game, a world builder, a backup of a campaign). Roleplay reads it with one
importer and makes everything in one step. The import is a one-time copy: nothing links back to the app that
wrote the file, and nothing is ever written to it.

File name: anything; `*.vertep-world.json` is the convention. Size: at most 20 MB (avatars are data URLs inside).
Fixture: `test/fixtures/world-package-v1.json`. An app that writes this format keeps a copy of the fixture and
names this repository's commit it was taken from.

## Rules

- `format` must be `"vertep.world-package"` and `v` must be `1`. Anything else is refused with a message, nothing
  is written.
- Items refer to each other by `key` (a short string unique in its list, `[A-Za-z0-9_-]{1,40}`). Keys live only in
  the file: the importer mints new ids and links what the keys linked.
- Every part except `format` and `v` is optional. A package with only cards is a card import.
- Unknown fields are ignored at the top level and kept where the inner format keeps them (a card's unknown fields
  pass through, as in any card import).
- Text is plain text. Lists and texts over the limits below are cut, never refused.
- Numbers are limited to what Roleplay itself uses (a front's clock and size, a profile's `rung`/`feel`, a soul's
  scales). A writer keeps its own game numbers out.

## Shape

```json
{
  "format": "vertep.world-package",
  "v": 1,
  "source": { "app": "my-game", "title": "The north road campaign", "exportedAt": "2026-12-21T12:00:00Z" },
  "lang": "uk",
  "persona": { "key": "hero", "name": "...", "description": "...", "title": "", "pronouns": "",
               "profile": { "v": 1 }, "avatar": "data:image/png;base64,..." },
  "cards": [ { "key": "mira", "card": { "spec": "chara_card_v2", "name": "Mira" }, "avatar": "data:image/png;base64,..." } ],
  "lorebooks": [ { "key": "lore", "book": { "name": "...", "settings": {}, "entries": [] } } ],
  "world": {
    "name": "...", "description": "...",
    "settings": { "level": "living" },
    "entities": [ { "key": "e1", "kind": "place", "name": "...", "aliases": [], "text": "..." } ],
    "fronts": [ { "name": "...", "goal": "...", "clock": 2, "size": 6 } ],
    "deck": [ { "text": "..." } ],
    "lorebooks": ["lore"],
    "opening": { "scenario": "...", "firstMessage": "..." }
  },
  "group": { "name": "...", "members": ["mira"], "generationMode": "narrator" },
  "chat": { "persona": "hero", "with": "group" }
}
```

| Part | What it is | Limits |
|---|---|---|
| `source` | Who wrote the file. `app` (40), `title` (120), `exportedAt` (ISO time). Shown in the import summary; the world's `from` stays null. | |
| `lang` | The language the texts are in (`uk`, `en`...). Informational. | |
| `persona` | A persona as `data/personas/<id>.json` takes it: `name`, `description`, `title`, `pronouns`, `profile` (the `molfar_profile` shape, `docs/DATA-FORMATS.md`), `avatar` (data URL). With a `profile` and an empty `description`, the description is compiled from the profile. | one |
| `cards[]` | `card` (with a `name`) is a card as any card import takes it (V2 flat or `{spec, data}`; `extensions.molfar_profile`, `molfar_soul`, `molfar_relations`, `molfar_card_type`, an embedded `character_book` all as in a normal import). `avatar` is a data URL (PNG, JPEG or WebP). With a profile and empty `description`/`personality`, both are compiled from the profile. | 24 cards |
| `lorebooks[]` | `book` is a native lorebook (`docs/DATA-FORMATS.md`, Lorebooks): entries with `uid`, `keys`, `content`, `status`, `position`, and the Molfar fields (`latch`, `secret`, `sceneFilter`, `folder`...). Secrets travel here: an entry with `secret: { knownBy, cover }`. | 8 books, 600 entries each |
| `world` | A saved world of the library (`world/library/w-<id>.json`). See below. | one |
| `group` | A group of the package's cards. `name` (80), `members` are card keys, `generationMode` is `narrator` (default), `swap` or `append`. A group none of whose members is a card of the package is not made. | 12 members |
| `chat` | What the importer opens at the end: the new-chat step in `world` with `persona` (a persona key) and `with` (`"group"`, or one card key). Without `with`: the group, else the only card. Without `persona`: the package's persona. The chat itself is created by the player there. | |

### `world`

- `name` (60), `description` (300): what a saved world keeps.
- `settings`: only `level` is read (`off`, `chronicler`, `living`, `director`, `antagonist`, `anime`, `fanservice`;
  anything else: `living`). The rest of the settings start as a new world's.
- `entities[]` (at most 300): `{ key?, kind, name, aliases?, text, status?, pinned?, relation?, members?, inside?, place?, holder? }`.
  `kind` is `person`, `place`, `group` or `thing` (anything else is skipped). `name` (80), `aliases` (6, 80 each),
  `text` (3000; a `gone` record keeps 1200), `status` (`active` default, or `gone`), `pinned` (boolean), `relation` (on a
  person or group: `ally`, `family`, `rival`, `enemy` or `neutral`; anything else is dropped). `members` (on a group or
  place) are entity keys of persons; `inside` (on a place) is a place's key, and makes the place a spot of that place;
  `place` and `holder` (on a thing) are a place's and a person's key (a holder wins over a place). A key that names
  nothing, or names a record of the wrong kind, is dropped. The importer turns each key into the name of the record it
  names, since the World DM links its records by name. A person who is also one of the package's cards or the persona
  should not be an entity: the World DM never records a card character as an NPC.
- `fronts[]` (at most 8): `{ name (80), goal (300), clock, size }`. `size` is 4, 6 or 8 (other numbers: the nearest);
  `clock` is 0 to `size`. All start `active`.
- `deck[]` (at most 24): `{ text (400) }`, the events deck.
- `lorebooks`: keys of the package's books that are the world's general lore (the saved world's `lorebookIds`, at most 8).
- `opening`: `{ scenario (4000), firstMessage (6000) }`, the limits of a chat's own scenario and first message. "New chat
  in this world" offers them in the opening dialog in place of a drafted one; the player can still edit them, or have the
  DM draft others, before the chat starts. `{{user}}` and `{{char}}` work in the first message as in a card's.

## What the importer does

Where: World > Worlds > **Import a world package**, or any card import of a JSON file (Characters, Home, New character):
a JSON file with this `format` goes to this importer instead. Code: `src/lib/world-package.ts` (reading, limits, keys;
pure, tested in `test/rp-world-package.test.ts`), `src/lib/world-package-import.ts` (the steps), and the World DM route
`POST /world/library/package` (`plugins/world`), which saves the world.

In this order, each step reported to the import progress card:

1. Check `format` and `v`; read the parts and cut them to the limits (what was cut is shown as notes).
2. Persona: create it (profile kept; an empty description is compiled from the profile).
3. Cards: import them with their avatars (one request per card, so each key gets its own id); remember key -> new id.
4. Lorebooks: store each as a native book (a book in another shape goes through the world-info importer); remember key -> new id.
5. World: save a library world with the records, fronts, deck, lorebook ids and opening.
6. Group: create it with the cards' new ids.
7. Open the World section on the new world with "New chat in this world" ready for `chat.with` and `chat.persona`.

If a step fails, the steps already done stay (they are ordinary items the player can delete), the summary says which
step failed and why, and nothing after it runs. Cancel on the progress card stops between steps the same way.
