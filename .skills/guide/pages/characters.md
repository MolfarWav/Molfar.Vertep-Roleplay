# Characters, personas and groups

Everything you play with lives in four sections: Characters, Groups, Personas and Marketplace. This page says what each is for; the Help articles *Your characters*, *The card editor tabs* and *Groups of characters* have the details.

## Play or create

On desktop **Play** opens your character and persona galleries, group list, saved chats and Marketplace. Use **Create → New character** to start a character: **Write it myself** opens a blank card, **Import a card** takes a PNG or JSON card from another app. The **New character** button on the Characters page and on Home opens the same choice. **Create → New persona** lets you write, take the short interview or import a file.

## Arrange the editor

Choose **Customize layout** in the outlined button beside the character name. Drag desktop tabs or select one and use the arrows. **Pin tab** keeps it before unpinned tabs. **Tabs on side** puts the tabs alongside the editor. Every tab is made of blocks you can move and resize: under Core the portrait, name and tags, description and greetings; under Profile each section of the form; under Soul, Memory, Relations, Sprites and More each of their parts. Each tab keeps its own layout. The editor's header buttons move freely along two lines while you arrange. **Accordion** gives blocks collapsible headings. **Reset** restores tab and block layouts without changing the character.

## Cards

A card is a character: description, personality, scenario and a first message. A tag written `group: Guild of Ravens` or `faction: Guild of Ravens` also puts the card's character in that group, so a memory fact told to the group is known to them ([[litopys]]). The Characters section shows your cards as a grid or list, with search, tags, folders, favorites (a star) and several sorts. Open a card to edit it. Edits stay in a draft until "Save changes"; leaving with unsaved edits asks first.

Molfar, the built-in agent, can change one thing on a card, in its habits or in a lorebook without reading the whole file: a field, a new or deleted lorebook entry, a new book, a link to a book, one more character or soul, a gallery picture or a sprite. It shows you the exact change in the chat and writes it only when you press Apply, and only if nothing changed in between; it can undo it, again after your yes. A filled field, or a habit you already accepted, is replaced only when you asked for that; a habit Molfar adds waits in the Memory tab for your yes. If a book is shared, Molfar says which cards, groups, personas and chats the change reaches.

The editor has six tabs:

- **Core**: the card text, dialogue and greeting.
- **Profile**: the same description split into structured fields (identity, appearance, goals). Every save writes them back into the card text. A narrator card can describe a whole cast here. See "The Profile tab" below.
- **Soul**: how the character reacts to you, plus habits. See [[soul]].
- **Memory**: finished chats the character remembers. See [[memory]].
- **Lorebook**: books linked to this card.
- **More**: colors and voices, sprites (see [[sprites]]), gallery, regex, advanced settings.

A card may play several characters at once (a narrator or game master). Under Colors, "Voices" gives each speaker its own color. If you list no voices, the chat does it for you: a card that holds several characters (sections named after each) colors every character's lines by itself, each with a different color, kept with the chat. In any other chat, open the chat menu, "Voice colors", and turn the switch on; "Spread colors" gives everyone you have not picked a different color. This needs the Relationship dashboard, which supplies the list of characters. When voices are painted, a line is colored by whoever speaks it: the name that opens it ("Rhea:"), a name beside a speaking verb ("— No, — says Esh"), or a she or he that points at the one character of that gender named earlier in the same reply ("— Fine, — she says"). A speaker who is not on the list at all (a passer-by named only in the story) gets a color of their own, the same every time, kept away from the colors already used. Someone with no name at all ("— Sit down, — says the woman in glasses, looking at Natsumi") keeps the theme's color: a name further on in the narration does not lend them its color. A line that names nobody keeps the previous speaker's color; before anyone is named, the theme's color stays. If the story calls a character by another name than the card does (the card is "Aphrodite", the story says "Ada"), the chat may list two people and color them apart. Two ways to make them one: in the Relationship dashboard open the character's menu and choose "Same person as...", or add a line such as "Also called: Ada" to the card, so the name is known from the first reply. A short word in quotes in the middle of a sentence ("called it «treason» and left") is read as a term, not speech, and is not colored. To see why a line got its color, open the chat menu, "Voice colors", and turn on "Show who speaks and why": a small mark after each quote names the speaker and the rule.

## The Profile tab

The tab is a form that writes the card's Description and Personality, which is what chats read. It opens with a line saying so, and the "Free write" switch under it: with Free write on you write Description and Personality yourself and the fields stop changing them (they are kept, but chats do not see them). Accepting "Structure it" switches Free write off again.

Every section except Identity and Notes has an "In chats" switch. A section switched off keeps its fields but writes no text, so chats do not see it and every chat carries fewer tokens; "Fill empty" skips it too. Sexuality, Trauma and Circles start off until you turn them on or fill them.

Three buttons sit under the "Models" panel, each with the model it uses written beneath it:

- "Structure it" sorts the card's text into the fields. It reads a long card in parts.
- "Fill empty" proposes values for empty fields only. The portrait goes along only with the Appearance fields, to the picture model; everything else goes to the text model without the picture. A request for both is two calls and one proposal to review. On a card longer than the model's window it reads the parts that matter for the fields it fills (the Personality text for traits, fears and goals, the Description for looks and background), and the proposal says how much of the card it read.
- "Read from picture" rewrites the Appearance fields from the portrait or a picture you attach. "Rewrite fields that are already filled" is ticked unless you untick it, and the window remembers your choice.

"Models" holds two choices for this card, saved with "Save changes": the text model (Structure it, Fill empty, the Soul rating) and "Reading the portrait". "Don't send the portrait" keeps Fill empty text-only; Read from picture still works. A choice for every card is in Roleplay settings, "Card tasks".

**Relations.** The **Relations** tab, next to Profile and Soul (on a phone it is inside the **Profile** list), shows the same graph and list as the Dashboard, but for the card: how its characters stand to each other when a **new chat** begins. Its people come from the Profile (the card's own character and each added character of a narrator card, and every name in a Relationships row) and from the card's lorebooks: an entry about a person (it states an age or describes one, and is not in a folder of places) whose title the card's own text uses is on the graph by itself, and any other entry can be added from a list; you can also type a name. Open a pair to see both sides, and **Edit** one side: closeness (Stranger to Confidant), feeling (Cold, Cool, Neutral, Warm, Close) and ties (sibling, rival, boss and so on); each is optional, and a two-sided tie is written onto the other side too. A pair that only the Profile states (its Relationships rows) is marked **From the Profile**; saving a side in the tab keeps it with the card and leaves the Profile as it is. A cold feeling keeps a pair under Acquaintance, and a closeness from Acquaintance up needs a warm enough feeling, the same rules the Dashboard follows. It is static: a chat's Dashboard copies it once, when both people are on it and the pair has no edge yet ([[dashboard]]), and then follows the story by itself; a change here reaches new chats only. How a character feels about you is the Soul tab. A person who is written two ways with the same words ("Yu Ji-eun" and "Ji-eun Yu") is one node, and the player is never a node. **Remove** takes anyone off the graph, also a person the Profile or the lorebook names: their pairs go and a new chat starts no pair with them; **Bring back** puts them on again. **Suggest from text** asks the model of the card's own tasks (Models) to read the card and the entries of its lorebooks that mention its people, and to propose pairs, also with the lorebook's people who are not on the graph yet (such a proposal says **Adds to the graph**); each proposal shows the words of the text it rests on. Tick the ones to keep and press **Keep**, then Save changes. A direction you set in the tab is never offered again; one that would replace a Profile row starts unticked. Disabled and secret lorebook entries are not sent. A long card is read in parts. Group cards and personas do not have the tab; the Profile's Relationships section links to it.

## Personas

A persona is you: name, pronouns, description, avatar. The model sees it wherever the prompt speaks of the user. "Use this persona" makes it your default and switches the open chat to it. A persona can carry its own lorebooks and can be locked to chosen characters, so new chats with them start with it. The Lorebooks tab of a persona lists the books it carries (open one, unlink it, add more from a list you can search, or start a new one). A persona can have a book of its own ("New book" on an empty tab makes it, "Replace" swaps it): it travels inside the persona's file, so Export and Backup carry it and importing the file on another device brings it back, linked. Books it only links stay on that device's library; a link whose book is missing shows as a "Not in your library" row you can remove. Import on the Personas screen takes one persona from another app (a name and a description), a backup of several, or a `{ name: description }` list; a persona that names books you have not imported yet is imported anyway, with a note which ones are missing.

## Groups

A group puts several characters into one chat. "New group" opens a picker (search, favourites, tags, order of speaking); "Next" makes the group and opens its editor, where "Start chat" begins the first chat. The editor has Overview, Members, Scene, Turns, Direction, Lore and Chats. The Direction tab and the bar in a group chat are described in [[direction]]. The Turns tab decides who answers: Narrator (one reply voices everyone) or Each in turn. A new group starts as Narrator.

The Turns tab also has **How they talk**: **Interruptions** (members cut in, talk over each other or ignore a question when it fits their character), **Own goals** (members object, bargain or refuse when a plan goes against who they are, even if it creates tension with you) and **Draw in quiet members** (someone who has been quiet for a while gets more chances to answer, and a narrated scene is asked to bring them in). The first two are Off, Can or Should: Can allows it when it fits the scene, Should expects it, and if every reply turns into an argument, go back to Can. New groups start with Can and Draw in on; older groups keep everything off until you turn it on. The chat's own Turns button can change them for one chat only, and the New chat dialog of a group has the same three under **How they talk** (closed, showing "group default" until you change one), so a chat can start with its own. On the Members tab, open a member's "In this group" section to give them a **voice** that only this group uses: up to two speech habits (talks in fragments, never asks questions) and up to five sample lines. A few lines teach the rhythm better than adjectives, and different characters should answer the same news differently.

A group is not a card: deleting a group deletes its chats, never its members. Members without a color of their own get different colors automatically.

## Getting cards

- "Import card" accepts PNG or JSON files, one or many, and links to Chub, RisuRealm, CharaVault, Botbooru or a direct file.
- The Marketplace searches several sources at once; open a result to read the full card before importing. Each source has its own sort order and adult filter, and some need a manual download.
- Export writes a PNG with the card inside.
- "With Molfar" on Home (and in Lorebooks) asks Molfar to draft a card or a lorebook with you. See [[vertep:molfar]].

## Letters from cards

A card you have not played for a while can write you a short note in its own voice. The note lands in the inbox (Home's "Waiting on you", the inbox button in the rail) as a green Letter. Opening it shows the whole letter in a reader: who wrote, when, and why. A read letter leaves the count but stays in the inbox, greyed and marked Read, until you dismiss it. In the reader, **Reply in the chat** opens the old chat (or **Reply in a new chat** starts one with the card) with the letter quoted in the message box, for you to answer under it; nothing is sent until you send it, and the letter is done. A letter from a card with no Soul also has **Open the Soul tab**. **Dismiss** deletes the letter, **Stop letters** stops that card writing. A letter never writes into a chat by itself and never invents events.

It is **off until you turn it on**. While it is off, a green card "Let your characters write to you" sits at the top of the Characters section and in Home's "Waiting on you": **Turn on** switches it on at once, **Not now** hides the card for good. The numbers (days of idle, letters a day, days between letters from one card, the writing model) and the cards you stopped are in Characters, More, Letters from cards. Letters are checked every few hours while the app is open: a chat idle for 14 days, a card you never played for 14 days, and a played card with no Soul (once). If the writing model fails three checks in a row (or none is set), the inbox shows a red "Letters" failure with the reason, and Open takes you to the Letters settings; a letter that arrives, a different model or switching letters off clears it.

## Portraits for cards without one

A card with no picture of its own (nothing, or the default avatar) can be drawn. **One card:** in the card editor, "Draw" under the portrait opens a dialog: pick the image model, a text model (the Card tasks model) writes a description of the card, which you can edit, and the image model draws it. The picture goes to the card's Gallery at once and "Use as portrait" makes it the avatar. **Many cards:** Characters, More, "Draw missing portraits (N)" asks which model and then draws them one after another through the progress card; Cancel stops it between cards and a card that fails is listed with the reason.

"Draw with" lists the image models of Settings > Images: a local ComfyUI or Forge next to API models. The first choice is the app's own image model (Extensions > Image generation); a pick here is remembered for portraits only, and a persona's "Generate image" (Personas, the persona's portrait) offers the same "Draw with" and shares the pick. A tag-trained model gets a line of tags, an API model a paragraph. A card with only a name has nothing to describe, and the dialog says so. Image generation must be on (Extensions); the dialogs say so and open Extensions on its Image Generation tab.

## What a card does not hold

The Dashboard state, chapters and facts belong to each chat, not to the card. The card's Memory tab (kept habits, "How they changed") is also not part of the card and never appears in an export. The Soul, in contrast, is saved in the card.

Next: [[first-story]] for the first chat, or [[soul]] for the reaction profile.
