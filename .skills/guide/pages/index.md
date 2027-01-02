# Roleplay: the overview

Roleplay is the story app of Molfar Vertep: you keep character cards, play chats with them, and let the app track the scene, remember the story and run the world around you. This page is a map. The app's own **Help** (in the rail) has a short article for nearly every screen; this guide explains how the parts fit together. Connect providers in the main Settings ([[vertep:models]]). Open **Game setup → Models** to choose which available models handle each task.

## Arrange blocks and panes

Choose **Customize layout** in the full dashboard, scene details, Models or chat world overview; in the character editor it is **Actions**, **Arrange the blocks** (every part has its own layout). Grab a block by its title bar and drag it; drag its left edge, right edge, bottom edge or corner to resize it, and double-click the bottom edge for automatic height. **Snap grid** keeps blocks in columns and moves the others out of the way. **Free** lets you put each block anywhere, also over another; the one you touch comes to the front. Pin keeps a block in the first group of the grid. **List** stacks the blocks. **Columns** returns them to columns. From the keyboard, focus the handle and use the arrows (Shift + arrows resize). **Accordion** gives each block a clickable heading. The caret folds an individual block without discarding its contents. **Done** leaves edit mode. While arranging, **Step back** takes back the last change, **Undo changes** returns to how it was when you began, and **Default** restores the layout the app came with. These choices stay in this browser.

On desktop, drag the divider between a list and its editor to change the list size. Use **Panels** in the list header to cycle through the four sides or reset. The caret hides or restores the list. This works in Lorebooks, Library, World, Presets, Regex and Roleplay settings.

## Choose models by task

In **Game setup → Models**, choose a default for replies and separate models for helpers such as the Dashboard, World DM, Litopys and Agents. **Helpers (all)** sets one model for every background helper at once: a helper's own model still comes first, and while it is set no helper borrows the Dashboard's model; left empty, each helper keeps its own fallbacks. The play model updates the world during a chat. The build model creates the initial world. A choice for a specific card or chat can take precedence over the app default. **Image generation** draws pictures. **World backgrounds** can follow that choice or use another image model for scenery. **Image recognition** reads portraits and names backgrounds. Only connected models that accept images are offered for recognition. Automatic follows the engine. Every card on this page says which model runs now and where it comes from; **Character writing** is the model for the card helpers. Changing a model does not start a generation.

## Windows
The chat header and the Scene state strip can be arranged too. For the header open the **Set up** menu and choose **Customize layout**: drag a button anywhere between the title and the right edge, and add lines between buttons with **Divider** (the × on a line removes it). The strip has its own **Customize** button beside **Open dashboard**.


On desktop every section opens as a window, and several can be open at once. The rail and the page behind stay usable. Drag the title bar to move a window, or an edge or corner to resize it. Drag it to the left or right side of the screen to fill that half, or to the top to maximize it; a double click on the title bar does the same. Windows you have not moved stand in a ladder, each a title bar lower than the one behind, so you can read and press every title; the one you press comes to the front. An orange dot in a title means unsaved changes. Escape closes the front window. The "⋯" button in the title bar holds the rest: **Keep this window open** (the pin) keeps it when you go to Home or a chat, above the other windows. **Minimize** puts it in the dock at the bottom; drag the dock to move it. Other popups behave the same way: they move by their top strip, resize by their edges, snap to a side or the top, and remember their place. **Dim the background** sets how dark the page behind is. **Reset place and size** puts a window back into the ladder. Places and sizes stay in this browser. A window too narrow for a list and an item side by side (half of the screen, for example) shows one at a time: the list, then what you pick on the whole width, with a back button to the list. Small screens keep full screen sections.

To reorder chat shortcuts, pin at least two tools with the stars in the header menus. Open **Story** and choose **Customize pinned tools**. Drag a row or use the arrows, then choose **Done**.

## Where things are

On desktop choose Home or open one of four menus. On a phone use the bottom tabs; **More** opens **All sections** in the same four groups. Inside a chat, **Menu** ends with **Home** and **All sections**.

- **Play** opens Chats, the character and persona galleries, Groups and Marketplace.
- **Create** starts a new character card or opens the persona creator with writing, interview and file options.
- **Story & lore** contains Lorebooks, Library, Canvas, Chat worlds and My worlds.
- **Game setup** contains Game Master, Models, Presets, Agents, Shortcuts, Tools and Roleplay settings. Its badge includes pending Game Master memory proposals.
- **Inbox** and **Help** remain at the bottom. Help opens with five first questions as numbered steps and a search; the articles are folded by topic below. The Inbox lists work waiting on you, such as failed background jobs and suggestions.

Sections open in centered dialogs. Opening a linked section goes one level deeper; **Back** returns one level, and **Escape** closes the current dialog. Reopening a section already on the path returns to its existing dialog. On phones, section pages and navigation outside a chat keep their page layout. The **?** in the title of a section says what is there and can show it step by step; the only tour that starts by itself is the one in your first chat.

Roleplay's own settings have no rail item. Open them in **Game setup**, or with the "Roleplay settings" button in the Home header, which is there after your first chat (on a phone, in the menu).

The World section has three destinations in its list: **Chats**, **Worlds** and **DM**. Choose a chat or saved world to open its overview. The buttons above it (**Places**, **World book**, **Backgrounds**, and **Details** for a saved world) open each part in a popup. A new world starts from **Create → New world**. **DM** contains shared profiles and DM memory; the gear opens World settings. In a chat, **Build world** and **Run history** sit above those buttons.

On a phone the bottom tabs are hidden inside a chat. Press **Menu**: at its end **Home** leaves the chat and **All sections** lists every section. A section opens over the chat, so the chat stays where it was. **Back to chat** at the bottom (or the arrow at the top) closes the section.

## Inside a chat

The chat header groups tools into **Story**, **Set up**, **Generation**, and **Usage** menus. Each action includes a short description. The chat's title renames it, and with several chats a chip like "2 of 3" switches between them. The model shows as "Auto: name" when the chat has none of its own, or "Connect a model" when nothing can answer. While you edit a message, Ctrl+Enter saves and Esc cancels (it asks if you changed something). The **⋮** menu of the chat and the **+** menu by the message box open as popups, each group of actions in its own colour. The avatar and More menus also explain their commands. You can star up to three actions to keep shortcuts beside the menus. Story holds Author's note, Memory, World, Meanwhile, What fired and What this chat carries. Set up opens the card, preset, lorebooks or Dashboard settings of this chat, and Customize layout. Generation switches the preset, persona, model or agents. A phone has no such row: **Menu** holds the same actions as coloured tiles (Branches and bookmarks, Looks, Manage chat, Set up, find, chat info) with the tool buttons and the Preset, Model and Agents buttons above them, and each tile opens a popup. The **Looks** group also opens the chat's backgrounds with the drawing tools, and turns the floating portraits and the places map on or off. A tall message box has a grip on top: drag it to set how tall the box may get, double click for automatic. In the Preset picker, **Saved setups** lets you load or save named choices and star the default for new chats. The **More** button on a message opens its actions (a sheet from the bottom on a phone), and the **+** menu beside the composer holds Polish, Regenerate with a hint, Stage direction, image generation and more.

Three helpers watch the story and cost extra model calls, so it is worth knowing them:

- The **Dashboard** reads each scene: [[dashboard]], with one input, the [[soul]] of a character.
- **Litopys** writes chapters and facts: [[litopys]].
- The **World DM** keeps a book of people and places: [[world-dm]].

## Pages in this guide

- [[first-story]]: from nothing to your first reply, and what to switch off on a small or slow model.
- [[characters]]: cards, the card editor, personas, groups, import.
- [[sprites]]: sprites over the chat, several windows for a group or a narrator, the visual-novel look.
- [[soul]], [[dashboard]], [[litopys]], [[world-dm]], [[agents]]: the story machinery.
- [[direction]]: in a group chat a small director model reads who is in the scene; the bar, the lock, new groups.
- [[meanwhile]]: people off screen act between scenes (a test version, off by default).
- [[places-map]]: the floating map of the chat's places, with roads and a picture of your own.
- [[places-map-levels]]: several maps in one chat (a country, a city, a dungeon) and drawing a map with the image model.
- [[memory]]: which kind of memory to use for what.
- [[lorebooks]] and [[lorebook-entries]]: what a lorebook is, how its entries reach a reply, and every setting.
- [[canvas]]: chat links, the prompt board and the agent forge.
- [[long-chats]]: why a long chat gets slow or costly, what cuts it, and how to carry a story into a new chat.
- [[look]]: another colour, larger text or fewer blocks in your own words, for one chat, this device or as a new theme.
- [[settings]]: where each setting lives.

New to Molfar Vertep itself? Start with [[vertep:first-steps]] and the [[vertep:glossary]].
