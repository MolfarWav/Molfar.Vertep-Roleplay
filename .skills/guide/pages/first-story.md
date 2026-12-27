# Your first story

This is the shortest path from an empty Roleplay to a running story, and a list of what happens by itself so that nothing surprises you. You need a model connection first: see [[vertep:models]].

## Steps

1. **Pick a character.** Until your first chat, Home shows one ready character, Dzvinka, with a **Start chat** button. If no model is connected yet, press **Connect a model** at the top first; the request goes away by itself once a model is there. To play someone else, use one of the three ways below: **Import card** (a PNG or JSON file), **Find one in the Marketplace** or **Create your own**. A card you bring or make takes Dzvinka's place on Home. After the first chat Home shows that chat and your library, and the row **Add to Home** has the other blocks; those with something to show come by themselves. See [[characters]].
2. **Save it.** The card editor keeps edits in a draft until you press the big "Save changes" button at the bottom.
3. **Pick a persona** (who you play) in the Personas section, or keep the default. "Use this persona" makes it your default.
4. **Start a chat.** Press "New chat" on the card. While your persona is still "You", the step first asks "What is your name in the story?" (you can leave it empty). Press **Start**: the chat opens with the card's first message. Preset and agents are under **Style of replies**.
5. **Check the model.** **Generation > Model** in the chat header (on a phone: Menu) shows it; picking a model there changes this chat only.
6. **Write.** Under each reply you can flip through other versions (swipes); the right arrow on the last version asks for a new one. To redo a reply with direction, use "Regenerate with a hint" in the "+" menu. To steer the reply to the message you are writing, put the instruction in double brackets inside it, for example `I walk in. [[Aria is hiding a secret.]]`: the model reads it as a stage direction, not as something you said (the "+" menu has "Stage direction" to type the brackets for you). The "More" button on a message offers edit, fork, prompt peek and more.

## What runs by itself

Once the chat has replies, background helpers work, each with its own model calls:

- The Dashboard reads the scene after every reply ([[dashboard]]).
- Litopys writes a chapter when a scene closes ([[litopys]]).
- The World DM, at its lowest active level (Chronicler), records people and places into a book for this chat ([[world-dm]]).
- A card with no soul gets one proposed automatically ([[soul]]).

Failures of these jobs are listed in the Inbox.

## If the model is small, slow or paid by the call

The cheapest savings, in order:

1. In the Dashboard's "Settings", set the mode to "Manual" (it then updates only when you press Refresh), or choose a small model as the "Sensor model".
2. In the Library's "Litopys settings", lower "Memory size" or switch "Chapters and facts" off.
3. In the World sheet, pick the "Off" level (it still makes a small call when the scene names a new place) or choose a cheap "DM model (all chats)".
4. In the Dashboard settings, switch "Rate characters automatically" off.
5. On the Canvas, the Prompt board shows every part of the next request with its tokens, and lets you switch parts off for one chat.

A story that has grown long needs its own measures: see [[long-chats]].

Free models with small context windows do best with a Manual dashboard and a Compact memory.

## Next

[[memory]] explains the kinds of memory; [[settings]] says where everything is set.
