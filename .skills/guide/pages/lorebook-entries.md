# Lorebook entry settings

Every setting of a lorebook entry and of its book, in the editor's order, with its default. Use it when an entry fires too often, too rarely or in the wrong place; [[lorebooks]] explains the whole.

Open an entry on a book's **Entries** tab ("Add entry" makes one); changes wait in a draft until you press **Save changes** at the bottom (see [[lorebooks]]); an amber dot in the list marks a changed entry. In the list the icon says what makes an entry fire: a lightning (always on), a message (when mentioned), a brain (by meaning), a red mark (a keyed entry with no keys, which never fires; the **Needs attention** chip shows only these). The line under the title names its keys. **Select several** changes many entries at once.

## The top of the entry

- **Title** (not sent) and an on/off switch.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: the text that is sent, with its token count. Short, concrete, one topic.
- **When it appears**: "Always on" (every reply; keep these few and short), "When mentioned" (the default: when a key is in the chat) or "By meaning" (when the recent chat is close in meaning; see [[memory]]).
- **Keys**: type a word, then Enter or a comma; one base form of a Ukrainian or Russian word is enough. **regex keys** makes every key a regular expression (a key written as `/pattern/` is one anyway). A "When mentioned" entry with no keys never fires.
- **Folder**: only tidies the list, never changes when the entry fires ([[memory]]).

## Where it goes

- **Position** (default "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". With no author's note, the two note positions go in at depth 4. When the preset has no place for the character's lore, those entries join the end of the system block.
- **Role** and **Depth**, only for "In chat at depth": system (default), user or assistant; depth 4 by default, counted in messages from the end (0 = after the newest).
- **Order** (100): higher goes later in its place and wins the budget.
- **Ignore budget** (off): always inserted; it still uses up room.

## Only when…

- **Secondary keys** with a **Logic**: "and any of" (one must be there, the default), "and all of", "but none of", "but not all of" (it fails only when every one is there). The main keys must hit first. An entry that came in "By meaning" still needs its secondary keys.
- **Add condition**: up to four more blocks, five in all, each with its own rule. Every one must hold. Example: keys *castle*, "but none of" *ruins*.
- **Chance** (100): the chance it fires when it would; rolled once per reply.
- **Only these speakers**: fires only when a picked character speaks the reply; **Exclude them instead** means "never for them".
- **Only speakers with these tags**: the same by card tags.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (background requests). None checked means all. A new version of a reply counts as both swipe and regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** and **Weather**, as the Dashboard last read them ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** and **Or they learn it when this happens**, or **Start from a hidden trait** ([[memory]]).

## How long it stays

Counted in messages of the chat.

- **Stays on once it has fired** (off): after its keys have hit once in this chat, the entry keeps firing for the rest of it. It needs keys. Cutting or swiping away that message ends it. It skips the chance and the cooldown, not the delay.
- **Sticky** (0): stays on for this many messages after it fires, without a new chance roll.
- **Cooldown** (0): after it fires, the entry waits this many messages before it can fire again; with Sticky, the wait starts when the sticky time ends. Your message and the reply are two messages, so Cooldown 3 skips the next reply. A swipe or a regenerate of the same reply does not count as firing again. Example: Sticky 3, Cooldown 5 keeps a scene's weather for three messages, then rests for five.
- **Delay** (0): does not fire until the chat has this many messages.

## Groups and chains

- **Group name**: of one group only one entry fires per round. Commas put an entry in several groups.
- **Weight** (100): the winner is drawn at random, weighted by this.
- **Group scoring** ("Book default", "On", "Off"): the members whose keys hit most stay in the draw.
- **Prioritize in group**: wins over the draw; among several, the lowest Order. A member still sticky or staying on beats all.
- **Not triggered by other entries**: recursion cannot fire it.
- **Does not trigger others**: its text is not scanned for more keys.
- **Waits for recursion level** (0 = off): fires only from that round of recursion on.

## How its keys match

The first three: "Book default", "On" or "Off".

- **Case sensitive**: the key must appear exactly as written: no word forms, other alphabet or whole-word check. Regex keys ignore it: they never look at capitals.
- **Whole words**: a key matches a whole word, not part of a longer one.
- **Word forms**: Ukrainian and Russian keys match every form; a capitalised name of four letters or more also matches in the other alphabet.
- **Scan depth** (0 = the book's): how many recent messages this entry reads.
- **Also scan**: description, personality, scenario (of the speaking card) and persona.
- **Automation id**: kept for SillyTavern books; Roleplay does not run it.

## The book's Rules tab

### What it reads

- **Scan depth** (4): how many of the newest messages are searched.
- **Include names** (on): the scan reads "Name: text", so a name can be a key.
- **Whole words** (on), **Word forms** (on), **Case sensitive** (off): defaults for its entries.
- "If too few entries fire": **Min activations** (0 = off) reads deeper into the chat until this many fire; **Min activations max depth** (0 = the whole chat) limits how far.

### How much fits

- **Context %** (25): the room starts at a quarter of the model's context, minus its reply length. A higher number makes it larger; a lower one does not make it smaller.
- **Budget cap** (0 = none): a hard limit, in characters (about four to a token).
- **Overflow alert**: kept, but shows no warning yet; What fired lists what the budget cut.

### Order and chains

- **Insertion strategy**: "Character first" (default: the books of the chat's cards claim room first and come first), "Global first", or "Evenly" (only Order counts).
- **Group scoring** (off): the default for its entries.
- **Recursive scan** (on): the text of fired entries is searched for more keys.
- **Max recursion** (2): scan rounds in all, the first included, so 2 lets entries trigger entries once; 0 means 3.

### Wrapper text

- **Format template** (blank: entries go in as they are): wraps every entry of the book; `{{original}}` marks the entry's text. "Use default" sets `[Relevant lore: {{original}}]`.

"By meaning" limits (how many, how close) have no control here; see [[memory]].
