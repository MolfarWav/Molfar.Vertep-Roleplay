---
name: lorebook-craft
description: Use when creating, expanding, fixing or planning a Roleplay lorebook (world info): a world from zero, new entries, lore that feels flat or does not fire. Triggers: "зроби лорбук", "розшир світ", "лор не спрацьовує", "create a lorebook", "world info entries".
---
# Lorebook Craft

Without a plan, lorebooks become a pile of isolated nouns: entries that never fire, duplicate facts spread across files, and hidden truth leaking into every message. This skill builds and fixes lorebooks as one system: plan the entries first, send them as one change the user confirms, check consistency in the head.

## Procedure

1. **Plan in the head before touching files.** Decide: new book or existing, which character links to it, and the entry list with purpose, anchors, and visibility. For a big world, show the user a short outline (entry titles only) and let them confirm. Never read app source code to do this.

2. **Load format details only when needed.** The fields this procedure touches: `entries`, `settings`, `uid`, `keys`, `status`, `content`, `position`, `depth`, `order`, `secondaryKeys`, `group`, `folder`, `secret`, `sticky`, `cooldown`, recursion flags, `/studio/linkedLorebookIds` on the card. For any other field, or to check what one of these means, `read_file` `apps/roleplay/docs/DATA-FORMATS.md` once.

3. **Every write goes through the user's yes.** Never write a lorebook file yourself (`write_file`, `edit_file`, `json_set`, a script), not even a new one or a whole world. Send the change with `app_request` (app `roleplay`): `POST /card-ops/preview`, then `POST /card-ops/apply` with `{ "v": 1, "previewId": "…" }`. The engine shows the user a card with the change and writes on their yes. On "Not sent" nothing was written: ask what to change, do not send the same thing again.

4. **New book: one card for the whole book.**
   - Preview `{ "v": 1, "target": { "kind": "new-lorebook", "name": "…" }, "changes": [ { "op": "add", "entry": {…} }, … ] }`, every planned entry in this one call, up to 100. A bigger world: the first 100 with the book, the rest as changes to it.
   - An entry needs `content`, and `keys` unless its `status` is `constant` or `vectorized`. It may carry any field of step 2; what you leave out gets the app's defaults. No `uid`: the book numbers its entries.
   - A book of about 30 entries or more: give each entry a `folder` (a short name such as `Places`, `05 - Characters`, or a path such as `Places/Taverns`, at most three levels). Folders only tidy the Entries tab; they never change when an entry fires, and they are not `group`.
   - Apply answers the `bookId`. Link it: `GET /card-ops/outline?characterId=<id>` for the card's `revision`, then preview and apply `{ "field": "books.linked", "op": "add", "value": "<bookId>" }` on the card.

5. **Existing book: one card for all its edits.**
   - Read with one `json_get` on `apps/roleplay/data/lorebooks/<id>.json` for `/entries` (or the shape if the book is huge). Reading a file is fine; writing it is not.
   - `GET /card-ops/lore?bookId=<id>&check=1` gives the `revision` and the entries that can never fire.
   - Preview with `"target": { "kind": "lorebook", "id": "<id>" }`, `"base": "<revision>"` and up to 100 changes: `{ "uid": 2, "field": "content", "value": "…", "mode": "set" }` (`"value": null` clears an optional field), `{ "op": "add", "entry": {…} }`, `{ "op": "delete", "uid": 2 }`.
   - The book's own settings (scan depth, budget) and its name have no operation: tell the user what to set in the book's settings.

6. **For architecture-heavy work**, load a reference before planning:
   - New substantial world: `references/world-spine.md`, then `references/entry-plan.md`.
   - Expanding or auditing an existing world: `references/consistency.md`, then `references/entry-plan.md`.
   - Fixing a flat or non-firing book: `references/entry-plan.md` only.

7. **Run the final checklist in the head** (no tool calls). Fix problems by editing the entry plan, not by adding more entries.

8. **Tell the user briefly** what changed and what to try in a chat.

## Craft rules

- Plan before prose. Each entry needs a purpose: a decision, behavior, or continuity problem it supports. Split when subjects activate in different contexts; merge when two entries always appear together.
- One topic per entry. Content is short, concrete, and answers what the thing is, how it connects to other canon, and what changes when it becomes relevant.
- Anchor entries. Each important entry connects to at least two other canon elements: a structural anchor (rule, boundary, institution) and a relational anchor (dependency, conflict, history, consequence). Name-dropping is not anchoring.
- Design keys for how people type. Ukrainian and Russian keys: one base form each, word forms match on their own (list extra forms only where the stem changes, and for words of 3 letters or fewer). Include the English or Latin name if the story uses one. Avoid broad common words that cause false positives.
- Keep constant entries few and short. Use them only for load-bearing facts that must apply every message. Do not use probability to hide a structural dependency.
- Separate knowledge layers: what is objectively true, who knows it, who believes a false version, and what evidence exists. Do not leak hidden truth through omniscient prose.
- A hidden truth that a keyword would otherwise hand to everyone (a disguised person, an unidentified artifact, a secret affair) gets `secret: { knownBy: [who knows from the start], cover: "what everyone else sees", reveal: [the words that give it away] }`: `content` stays the truth, `cover` is the version the others live with. Keep `reveal` to the true name or a phrase only the reveal would use, not the common key. A trait a character does not know about themself yet (a craving, a fear) is the same shape: `knownBy: []`, `cover: ""`, `status: "constant"`, and either a narrow `reveal` phrase or `happens: "one sentence of what must take place"` (the Dashboard sensor judges it). For a fact that must stay in the prompt once the story has reached it, set `latch: true` (the entry needs keys) instead of a very long `sticky`.
- An entry that only matters somewhere or sometimes gets conditions, not more keys (formats: `moreKeys` and `sceneFilter` in `docs/DATA-FORMATS.md`, "Lorebooks"): `sceneFilter: { places: [names], present: [names], times: [...], weather: [...] }` for a place, a character being there, a time of day or weather; `moreKeys: [{ logic: "NOT_ANY", keys: [...] }]` for a second rule on words. Ambient text for a place is a `constant` entry with `sceneFilter.places`. Add them only when the user wants the entry limited: they need the Dashboard, and without its reading the entry stays out.
- Stable lore vs state. Lorebook content holds stable or slowly changing knowledge. Current location, inventory, relationship scores, and active conditions belong in chat state, not lorebook entries.
- Respect the token budget. Entries compete for context. `order` decides what survives when the budget runs out; give higher order to entries that matter most in active scenes.
- A flat book is not fixed by adding nouns. Diagnose the missing layer: no governing pressure, entries with no anchors, all facts equally visible, mechanics with no lived consequences.

## Reference files

- `references/world-spine.md` — load for a new substantial world: governing logic, topology, tensions, consequence chains.
- `references/entry-plan.md` — load when planning entries, designing keys, deciding constant vs keyed, recursion, and budget.
- `references/consistency.md` — load when expanding or auditing: canon ledger, contradiction classes, drift repair.

## Final checklist

Run in the head before the final write:

- Every planned entry has a purpose and at least one trigger scenario.
- Keys are the base forms of the words the user will actually type; no broad false-positive words.
- Constant entries are few and short; the rest are keyed or vectorized.
- Each important entry has two meaningful anchors, not just names mentioned.
- Hidden truth is not written into entries public characters would not know.
- No mutable state (inventory, relationship score, current location) stored as lore.
- Entry order reflects priority under token pressure.
- The book id is linked to the character card after creation.

Tell the user: what was created or changed, which book is linked, and one sentence on what to try in a chat (for example: mention the key phrase to trigger the new entry, or start a scene that crosses a boundary the entry defines).
