# Roleplay: the overview

Roleplay is the story app of Molfar Vertep: you keep character cards, play chats with them, and let the app track the scene, remember the story and run the world around you. This page is a map. The app's own **Help** (in the rail) has a short article for nearly every screen; this guide explains how the parts fit together. Connect providers in the main Settings ([[vertep:models]]). Open **Game setup → Models** to choose which available models handle each task.

## Arrange blocks and panes

Choose **Customize layout** in the character editor, full dashboard, scene details, Models or chat world overview. Drag a block by the dotted handle, or use the arrows. Pin keeps it in the first group. Drag the width control or click to cycle widths. Drag the height control or click to return to automatic height. **List** stacks the blocks. **Grid** returns them to columns. **Accordion** gives each block a clickable heading. The caret folds an individual block without discarding its contents. **Done** leaves edit mode. **Reset** restores the current layout. These choices stay in this browser.

On desktop, drag the divider between a list and its editor to change the list size. Use **Panels** in the list header to cycle through the four sides or reset. The caret hides or restores the list. This works in Chats, Lorebooks, Library, World, Presets, Regex and Roleplay settings.

## Choose models by task

In **Game setup → Models**, choose a default for replies and separate models for helpers such as the Dashboard, World DM, Litopys and Agents. The play model updates the world during a chat. The build model creates the initial world. A choice for a specific card or chat can take precedence over the app default. **Image generation** draws pictures. **World backgrounds** can follow that choice or use another image model for scenery. **Image recognition** reads portraits and names backgrounds. Only connected models that accept images are offered for recognition. Automatic follows the engine. Changing a model does not start a generation.

## Customize windows

On desktop, select **Customize window** next to the expand button of a section. Drag the title to move the window or its edges and corners to resize it. With the edit button focused, arrow keys move and Shift + arrows resize. Choose **Done** to leave edit mode or **Reset** to restore the original size and position. Each section remembers its own layout in this browser. Full screen and small screens use the available space.

To reorder chat shortcuts, pin at least two tools with the stars in the header menus. Open **Tools** and choose **Customize pinned tools**. Drag a row or use the arrows, then choose **Done**.

## Where things are

The desktop rail keeps **Home** and **Chats** in view and groups the rest into three hubs: **Create**, **Story & lore**, and **Game setup**. Open a hub to see its destinations and short descriptions; the **World DM** shortcut opens the DM controls directly. Counts mark work waiting on you. On a phone, use the bottom tabs outside a chat; inside a chat, open **Menu** and choose **Go to**.

- **Create**: Characters, Groups, Personas, Marketplace, World and Agents.
- **Story & lore**: Lorebooks, Library, Canvas and World.
- **Game setup**: Game Master, Models, Presets, Shortcuts, Tools and Roleplay settings.
- **Inbox** and **Help** remain at the bottom. The Inbox lists work waiting on you, such as failed background jobs and suggestions.

Sections open in centered dialogs. Opening a linked section goes one level deeper; **Back** returns one level, and **Escape** closes the current dialog. Reopening a section already on the path returns to its existing dialog. On phones, section pages and navigation outside a chat keep their page layout.

Roleplay's own settings have no rail item. Open them with the "Roleplay settings" button in the Home header (on a phone, in the menu).

The World section has three destinations in its list: **Chats**, **Worlds** and **DM**. Choose a chat or saved world to open its overview and tabs. **DM** contains shared profiles and DM memory; the gear opens World settings. In a chat, **Start** and **Runs** are buttons above the tabs, while saved worlds have a **Start** tab and no Runs.

On a phone the bottom tabs are hidden inside a chat. Press **Menu**: **Go to** at its end lists every section. A section opens over the chat, so the chat stays where it was. **Back to chat** at the bottom (or the arrow at the top) closes the section.

## Inside a chat

The chat header groups tools into **Tools**, **Generation**, **Usage**, and **Editors** menus. Each action includes a short description. The avatar, More and composer action menus also explain their commands. You can star up to three actions to keep shortcuts beside the menus. Editors opens the relevant card, preset, lorebook or other story editor. Generation switches the preset, persona, model or agents. On a phone the same actions are listed in the chat menu. In the Preset picker, **Saved setups** lets you load or save named choices and star the default for new chats. The **More** button on a message opens its actions, and the **+** menu beside the composer holds Polish, Regenerate with a hint, Stage direction, image generation and more.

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
- [[canvas]]: chat links, the prompt board and the agent forge.
- [[long-chats]]: why a long chat gets slow or costly, what cuts it, and how to carry a story into a new chat.
- [[settings]]: where each setting lives.

New to Molfar Vertep itself? Start with [[vertep:first-steps]] and the [[vertep:glossary]].
