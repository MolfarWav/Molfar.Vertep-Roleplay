# Sprites and sprite windows

Sprites are small pictures of a character, one per emotion, that appear over the chat and change as the story moves. This page is for anyone who wants to see several characters at once, in a group or with a narrator card, or to build a visual-novel look.

## What a sprite window is

A sprite window floats over the chat and shows **one character**. It picks the picture from that character's own last lines (see "How the emotion is chosen"; no model is called), and the picture stays until the character speaks again. A narrator card that writes its characters as lines ("Aria: ...") gives each one their own lines; one that writes prose ("Aria laughs with joy") gives each one the sentences that name them, and when those show no emotion, the whole message decides. Drag a window anywhere, drag its lower corner to resize it (double-click the corner to go back to the default size), and press **×** to fold it into a small round chip; press the chip to bring it back.

Sprites are added to a card in the editor, **Look & voice** tab, **Sprites**. Roleplay settings > Chat behaviour has a switch, "Character sprites", that turns every window off, and two choices of which picture goes where.

## Which picture goes where

A character may have up to three sets of pictures: **Portrait** (head and shoulders), **Waist up** and **Full body**. Each place in the chat shows its own set:

- **Beside the text** (the avatar left of a reply, and the small round pictures above the message box on a phone): Portrait, unless you choose another.
- **In the windows**: Waist up, unless you choose another.

Choose for every chat in Roleplay settings > Chat behaviour: "Sprite beside the text" and "Sprite in the windows". Choose for one chat in the gear of a sprite window, under "Which picture goes where, in this chat"; "As in Settings" goes back. A character that lacks the chosen set shows the closest one it has. If the gear says that the sprites do not say their view yet, open the card's Sprites and set the view of its pictures.

## How the emotion is chosen

The app reads the character's own part of the reply for feelings and gestures, in English, Ukrainian and Russian ("she smirked", "he yawned", "her cheeks flushed"). The end of a reply weighs more than its start, what is told weighs more than what is said aloud, and "not angry" does not count as angry.

When the Dashboard is on, the mood it read for that character counts too. It decides when the text itself shows no feeling; a strong feeling in the text goes first. This adds no model call.

A small set is enough. With twelve faces (calm, smile, shy, sad, angry, surprised, laugh, sleepy, smirk, love, scared, disgust) every feeling the app knows shows the closest face. A reply with no feeling shows the card's default expression, then the calm or neutral face, then a cheerful one, then the first picture. File names may be in Ukrainian or Russian too.

## Adding a whole folder

In the card's Sprites, **Add a folder** (or drop a folder on the panel) takes every picture inside. File names say the emotion, and folder names are read too: `portrait`, `avatars`, `bust`, `waist-up` or `full` say the view, and another folder is an outfit. A window shows how each file was understood before anything is stored.

## One window, or several

A new chat has one window that follows **whoever speaks**, as always. Press the gear on a window to open **Sprite windows**:

- **Add window** (up to 8). A new window shows "Next in the scene".
- **Shows**, per window: "Whoever speaks", "Next in the scene", or one named character (a member of the group, or one voice of a narrator card).
- **Transparent background**, per window: no frame and no backing, only the picture. Clicks pass through it to the chat text, so such a window is moved by the small grip in its top-left corner.
- **Visible part**: a slider from 35% to 100% (100% by default). Less than 100% shows only the top of each picture, so the legs are cut off (waist up, or a bust at 40%); a window's height is then the part that shows, and the picture is drawn bigger for it. Together with the strip under the text this gives the visual-novel look and leaves the chat most of its height.
- **Windows are**: "In front of the text" (the default), "Behind the text" (the chat text is drawn over the pictures, which stay under it; each message gets a backing in the page colour so it stays readable, and the **Text backing** slider sets its strength from 0% to 100%, 55% by default; the buttons of a window become faint and the window is moved by its grip) or "In a strip under the text" (the chat keeps a band under its text for the windows, so no text ever lies under a picture; the windows then stay at the bottom and move sideways only, and the strip is as tall as the tallest window). A phone offers in front and behind; the strip is for tablets and computers.
- **Arrange**: "Row at the bottom" (the visual-novel look) or "Grid". They only place the windows; drag them from there.
- **Hide empty windows**.
- **Back to one window**.

The layout is saved **per chat, in this browser**. It does not travel to another device.

## Who is "in the scene"

"Next in the scene" windows show the people of the scene other than the speaker, and a character **keeps their window** while they stay: nobody jumps to another window when someone else speaks. When a character leaves the scene, their window goes blank ("Nobody here"), or disappears if "Hide empty windows" is on, and the next newcomer takes a free window.

The scene is the Dashboard's "Present" list when the Dashboard has read the story (see [[dashboard]]). Without it, the scene is whoever spoke in the last six messages.

## Outfits

A character with more than one outfit gets a small outfit switch on the window. The choice is kept for the chat and is separate for every member of a group.

## On a phone

A phone shows **one window**, and everything stays above the message box, wherever it grows to:

- **The picture lets touches through.** A swipe over it scrolls the chat. The window is moved by the grip in its top-left corner, and the gear (settings), **×** (fold) and the corner (resize) are always visible. The window stays wholly on the screen and above the message box; if it does not fit, it gets lower.
- **The row above the message box** has **Auto** and everyone in the scene as small round pictures. The character in the window has a ring. Tap another to show them there: a pin on their picture means the window stays on them. Tap the pinned one, or **Auto**, and the window follows whoever speaks again.
- **While you type**, the window and the row step aside, and come back when the message box is empty or you leave it.
- A folded window is a small round chip: tap it and the window opens where the chip is, pulled back onto the screen.
- **A big picture you can still read over.** In the gear's menu, set **Windows are** to "Behind the text": the chat text is drawn over the picture with a backing under each message (the **Text backing** slider), so you can drag the window's corner to make it as tall as the chat and keep reading. The strip under the text is not offered on a phone.

Transparent windows, arranging and extra windows are for tablets and computers.

## What it does not do

It does not draw anything and does not read the story with a model: a character with no sprites has no window, and a character who never spoke shows their default picture. A group member without sprites is skipped.
