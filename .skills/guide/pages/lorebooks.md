# Lorebooks

A lorebook holds short notes about a world: places, people, rules, things. Each note is an **entry**, and it joins the request to the model only when the chat needs it. Read this to build a world or to see why a character knew something.

Use it for stable facts that matter only when they come up; [[memory]] compares it with the card, Soul, Litopys and the Data Bank.

## Where books live

The **Lorebooks** section lists every book. The **+** above the list makes an empty book, one with Molfar, or imports a file; the funnel keeps global, own, shared or unlinked books only. An open book has the tabs **Entries**, **Rules** (its settings) and **Used by** (its cards). A card's books are on its **Lorebook** tab in the card editor; in a chat, **Backstage** opens them over the chat.

**Saving.** A book is saved like a card. While something is not saved, a bar stands at the bottom with **Save changes**: one bar for the whole book, its entries and its rules. **Show changes** lists every changed, new and deleted entry with what it was and what it is now, and **Put back** returns that one alone. **Discard** drops everything, and **Bring them back** undoes that. Opening another book or leaving asks first. Export saves the stored book, so it asks about unsaved changes too.

## How a book reaches a chat

A chat reads together:

- every book with the **Global** switch on;
- the card's own book and the books it links (**Lorebook** tab: "Add a book…", "New book", "Replace…", "Unlink");
- in a group, the group's own books (**Lore** tab) and the members' books, as **Members' books** says: "All members' books" (default), "Only the speaker's books" or "None of the members' books";
- the books of your persona (its **Lorebooks** tab);
- the chat's world book, written by the World DM ([[world-dm]]); it is not in the Lorebooks list.

The Prompt board can switch a book off for one chat ([[canvas]]). Several books share one room in the prompt, and the largest **Scan depth** among them counts for all. An exported card takes its own book along, not linked ones.

## How an entry gets in

1. **Scan.** Before each reply the app reads the newest messages (**Scan depth**, 4 by default; hidden ones skipped) and the message you send. **Include names** adds speakers' names; the author's note joins with its "Include in World Info scan" switch.
2. **Keys.** A **When mentioned** entry fires when one of its keys is in that text, as a whole word by default. A Ukrainian or Russian key matches every form of its word (words of three letters or fewer only as written), and a capitalised name also matches in the other alphabet: *Kael* finds «Каел». A key of several words needs them side by side, in order.
3. **Conditions.** Secondary keys, the chance, speaker, scene and timers can still hold it back ([[lorebook-entries]]).
4. **Always on** entries go into every reply; **By meaning** entries fire when the chat is close in meaning, with an embeddings model ([[memory]]).
5. **Recursion.** With **Recursive scan** on (default), fired entries' text is scanned too, so one entry can bring in another.
6. **Room.** Entries share a budget, about a quarter of the model's context. Higher **Order** claims room first; an entry that does not fit is left out, while a shorter one may still fit. **Ignore budget** always goes in.
7. **Placement.** Each entry goes to its **Position**; within one place, lower Order comes first.

## Seeing what fired

**What fired** (the chat header's **Story** menu) shows what went into the last reply, what was held back and why ([[memory]]). In a book, **Test triggers** checks a pasted message ("Use chat" lends a chat's timers and card); **Active in the open chat**, in the book list's "More" menu, checks the open chat. Both read keys only and never roll the chance.

## Import, export, translate

Import takes the app's own files and SillyTavern World Info files; entries with no text are skipped. Export (the ⋮ above the list, or in the book) saves one book, or all in a zip, in the app's format with Global off. **Translate this lorebook** (the book's "More" menu) keeps the old keys beside the new.

## Molfar and your books

**+**, **Create with Molfar** above the book list builds a book with you. Molfar can also add, change and delete entries, make a book and link it. He shows such a change in his chat and writes only when you press **Apply**; for a shared book the card names how many other cards, groups, personas and chats it reaches. Undo asks too. A chat's world book is edited in the World tab. A large job, such as a whole world, he may write straight to the file; his reply says what changed. See [[characters]], [[vertep:molfar]].
