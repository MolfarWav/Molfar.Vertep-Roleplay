# Where Roleplay's settings are

Roleplay has no single settings page for everything. Settings sit near what they change, and two of them are in the main Molfar Vertep Settings. This page is a finder.

## Two Settings, not to be mixed

- **The main Settings** of Molfar Vertep (the gear of the whole page): models and connections, backups of the whole profile, updates. Choose and test models there; see [[vertep:settings]] and [[vertep:models]]. Starred models there appear as quick switches in a chat.
- **Roleplay settings**: the button "Roleplay settings" in the Home header (on a phone, in the menu). The main Settings list this app too: under "App settings" at the top, press the app (its name there is "Vertep") and it opens on this page. It has eleven sections: Appearance, Chat Behavior, Streaming, Themes, Prose Colors, Custom CSS, Card tasks, Helper models, Import, Data and Guide. A search box at the top filters them.

What the sections do, in short: Appearance is language, fonts, chat width and avatars; Chat Behavior has switches such as sending on Enter, confirming deletions, and "Spell check in the message box" and "Autocorrect in the message box" (both off by default: spell check underlines misspelled words and offers fixes, which for invented names means a lot of red; autocorrect lets the keyboard change words, which on a phone can fight asterisks, quotes and macros; they apply to the message box and the expanded editor); Streaming chooses to show replies as they are written or when finished; Card tasks picks the model used by card helpers ("Structure it", "Fill empty") when a card has none of its own; Helper models is a read-only list of every background helper (the Dashboard sensor, the Soul rating, "Structure it" and "Fill empty", the World DM after replies, the World build, Meanwhile, Direction, the Library, Letters from cards and the agents) with the model that runs now and where it comes from: its own setting, the Dashboard sensor, the World DM, the Library, the chat's model or the app's default. A helper whose own field is empty borrows the next one, so one field can decide what several helpers run on: the Dashboard's sensor model also runs the Soul rating, "Structure it", "Fill empty" and the agents when theirs are empty, and the World DM and Meanwhile when the World has no model for them. Each row says where to change its model. The same line, "Model in force: X (from)", sits under the Dashboard's sensor model and the Card tasks model; Import brings in presets, characters, lorebooks, chats and a backup zip (a SillyTavern preset arrives with its pick lists as Choices, the author's explanations as notes and its "do not touch" blocks locked, and its variables work as they do there, a value that holds other macros included; a preset exported from Roleplay comes back with all its Choices). "Backup zip" also takes a zipped SillyTavern data folder, or the zip from SillyTavern's "Download Backup": characters, lorebooks, presets, personas, groups and chats come in (a group keeps its members by their card file names, which of them are switched off, how the group answers, and its own chats; a member whose card is not in the zip is listed in the import notes), and a character's sprite folder (`characters/<Name>/joy.png` and the like) becomes that character's expression pictures. A big library is sent in several parts, one after another, and pictures that are not cards (backgrounds, thumbnails) are left out, as are chat backups, vector indexes, installed extensions (their saved regex scripts stay), user files and keys. A single chat of more than about 3 MB is listed as not imported: import that one on its own with "Chats"; Data exports and restores Roleplay's own data as a zip (the whole profile is saved by the main Settings' Backup) and has "Delete files of deleted chats": chats deleted before version 4.214.0 left their Dashboard, world and agent records behind, and this button says how many there are and removes them for good after you confirm; Guide shows or hides the short tours and "What's new".

## Settings that live elsewhere in Roleplay

- **Dashboard**: its "Settings" button, with tabs Sensor, Event vocabulary, "What the model sees" and "Tune with Molfar". See [[dashboard]].
- **Litopys**: the gear "Litopys settings" in the Library. See [[litopys]].
- **World DM**: the World sheet in the chat header and the World section; "World settings" holds the DM model. See [[world-dm]].
- **Agents**: the Canvas's Agents and "Agent sets" boards and the chat's Agents tab. See [[agents]].
- **Prompt and sampling**: the **Presets** section (sections you can switch, variables, samplers, and a peek at the final request) and the Canvas's Prompt board for one chat. A chat's Preset panel shows, under the preset's name, a "Works with" line: the features of this chat the preset has rules for (Dashboard, Litopys, World DM, dice...), and which of them are off in this chat.
- **A card's own**: its editor tabs, including colors, regex and advanced options. See [[characters]].
- **Lorebooks**: each book has its own rules (scan depth, size cap, Global switch). See [[memory]].
- **The Inbox** has per-kind switches for what counts as waiting on you: the Notices block of the Litopys settings (facts, portrait blocks, habits, quests, failures); the Soul tab has the one for souls. Each kind has its own colour in the chat's notices (see [[litopys]]).

## Tools

The **Tools** section is a row of tabs, grouped as Panels (plugin panels such as Tool Calling), Text & voice and System.

- **Regex**: find-and-replace scripts that work only in the places you switch on. A script with no flags in the Flags box replaces the first match only (add `g` for every match; a SillyTavern import keeps what the pattern said). A script that takes too long, or whose result would grow past about three million characters in one message (a pattern that matches an empty string everywhere, with a wrapper as its replacement), is skipped and the text is shown as it was.
- **Translation**: provider, two languages and an auto-translate mode; also translates the open chat.
- **Image Generation**: the chat model describes the scene and an image model draws it. Off by default. With interactive mode on, you check each prompt first.
- **TTS**: reads replies aloud. Off by default.
- **Data Bank**: text documents used for retrieval ([[memory]]).
- **Backgrounds**: the pictures behind your chats.
- **MCP**: tool servers shared by the engine. Each starts off in this app; switch on what you need.
- **Plugins**: shows which plugins run behind the app and what each may do. Installing, enabling and disabling happen with the Plugins button in Molfar Vertep, not here.
- **Tool Calling** (in Panels): lets the model use tools while writing. Dice Roller and Picture are built in and stay off until you switch them on.

Also: **Shortcuts** holds quick replies, which can run by themselves on events; Themes change the palette at once, Prose Colors recolor speech and narration, and Custom CSS is applied last. One chat can have its own CSS too: in the chat, **More** > **Chat CSS**. It shows as you type, applies to that chat only and wins over the global Custom CSS and the character's CSS.

Back to the [[index]].
