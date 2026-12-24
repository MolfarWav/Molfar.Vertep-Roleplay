# Meanwhile: life off screen

Meanwhile lets the people who are not in the scene do things while the story goes on: Bram sells a horse at the harbour, Ada hides the ledger, a front moves a step closer to its goal. It is a test version, off by default.

## Turning it on

Open the chat's **World** sheet and find the card **Meanwhile**. Switch on "Let people off screen act". The switch is for all chats. It needs the **Dashboard** to be on, because Meanwhile reads the scenes from it, and it needs somebody to act: a character card that is not in the scene, or a person in the World DM's book.

## When it runs

A pass runs after a reply when at least two new replies have come and either a new scene began or the story clock moved by six hours. A new scene only minutes later waits until about an hour of story has passed since the last pass: nobody off screen has had time to do anything. When the clock says no time, or hardly moves for 24 replies, the scene counts anyway. One pass is one model call. It uses its own model if you set one (the **Meanwhile model** row in the card), else the World DM's, the Dashboard sensor's, the Library's, the chat's, the app's. The card says which. "Run a pass now" runs one at once.

A pass asks for up to three small events. It reads the story's day and hour, the last lines of the scene, the newest chapter, the Dashboard's open threads, the fronts and, for each person, where the World DM last left them, what they want, their closest ties and where an earlier event took them, so an event carries them forward instead of replaying the moment they were left in. The app checks each one: the people must be ones the chat knows, never your character and never anyone who is in the scene, and the effects must come from a short list. A person whose name looks like another spelling of your character (your first name with a surname, a short form of it) does not act either, and the log names them. An event also has to be written in the story's alphabet, and may not say what your character or somebody in the scene does. An event that fails a check is dropped whole, and the log says why. An event that says again what an earlier event about the same person already said is dropped too ("repeats an earlier event"). If a model answers nothing, or stops in the middle of its answer, the pass tries once more with more room; a pass that fails waits ten minutes.

## What the card shows

- **What this card shows**: Nothing (only that something happened), Hints (who and where) or Everything. The default is Hints, so the story is not spoiled for you.
- **Off screen so far**: the events, as that setting allows.
- **Log**: every pass: why it ran (scene closed, time passed, by hand), how many events the model offered and how many were kept, why the rest were dropped, and the error when it failed.

## What the events do to the story

Each kept event becomes a memory of the people it happened to and of those who saw it: never your character. An event that nobody hides also reaches others by itself. Somebody who comes into the scene after it happened has heard of it: a public event anywhere, a local one when the scene is at the event's own place. Somebody who has been with you all the time has not.

It reaches a reply by the usual rules of the story record ([[litopys]]): when one of those people speaks, or one of them is in the scene. In a reply of a single character's card, what the other people of the scene know (those without a card of their own) comes as a separate note that says it is theirs and not the character's; what they keep secret is left out. Someone who knows may then bring it up, hint at it or act on it; the others may not. A secret event is also marked "kept secret", so a group reply is told who keeps it. The events are not copied into the Library's Facts: they are read from the Meanwhile file for each reply, so they cost nothing to keep and leave with the swipe. The prompt's "What fired" panel lists them like any fact.

If you switch Meanwhile off, the events stop reaching replies at once.

## What the events change

An event may have effects, and with **Events change the world** on (it is on while Meanwhile is on) they count. A front's clock moves one step. Two people grow closer, cool or fall out, and the Dashboard's relations between characters follow; a side you set by hand stays yours. Somebody who moved stands in the new place at the next pass, until the story shows them again. A person an event touched keeps the mood it left them in: when you go to them, or name them in your message, the reply knows how they are and what caused it (for a secret event, only that they keep something to themselves). The World DM reads what happened off screen at its next turn: it updates the records of the people it touched and may let the news reach the scene by a call, a message or talk. It is never told a secret event.

The World DM and the Dashboard count each event once, in the reading they do anyway, so there is no extra model call. Under Everything the card lists the effects below each event and says "counted at the next reading" while one waits. Events from before you switched this on are not counted.

## Own plans off screen

With **Own plans** on in the Dashboard's settings ([[dashboard]]), a pass may move a plan of somebody who is away. The app picks one person with an open plan of their own and rolls from 1 to 100: up to 50 the next step works out, up to 75 it meets trouble, above that nothing comes of it this time. The model writes the step as one of the events and says what the person means to do next; the plan in the Dashboard takes that as its new next step, and a long-term plan's clock moves when the step worked out. A plan about your character never moves this way. The log shows whose plan it was, the roll and the result. The switch **People follow their own plans** turns it off.

## Meetings off screen

When events have left two absent people at the same place, the app picks one such pair a pass and rolls from 1 to 100: up to 60 they meet. The model writes the meeting as one of the events, and news can pass between them from then on. The log shows who, where, the roll and whether they met. The switch **People meet off screen** turns it off.

## Agreements

"I will come tomorrow at eight" is kept. With **People keep agreements** on (it is on while Meanwhile is on), the Dashboard's sensor writes down who agreed with whom, on what, where and when. It needs a day or an hour that both sides accepted; "some day" and a wish are not agreements. When the story's clock gets there, the reply is told what happens. The app rolled it when the agreement was made: up to 70 the person keeps it on time, up to 85 they are late by 15 to 57 minutes, up to 94 word comes that it is off, above that they forget. If the story jumps far past the time, the reply is told how it went. There is no extra model call, and it works with the World DM off. In the sensor's fast mode (**Fast: inside the story reply**) agreements are not noticed.

The list is in the Dashboard, under **Quests**, in the box **Agreements**. **Call off** removes one, with an Undo; **Show past** lists the earlier ones with how each went and its roll. The roll of one that still waits is not shown, so it cannot spoil the story. A swipe of the reply where they agreed takes the agreement back.

## In the Dashboard's journal

In the wide Dashboard, a character's **Journal** has an **Off screen (Meanwhile)** section with the events that happened to that character, newest first, as far as the card's setting lets them show: only where and when under Hints, the text under Everything, and nothing under Nothing. It only reads the Meanwhile file; it writes nothing into the Dashboard, so it goes with a swipe and needs no extra setting. On a phone the Journal is not shown.

## Rumours

While Meanwhile is on, people also pass on what they heard. A rumour starts from an off-screen event or from a fact some people keep (a secret in the story record), told by a witness or somebody else who was there, not by the person it is about, and only while they are not in the scene. It may be true, garbled (one detail changed) or false. At each pass a person who carries a rumour may tell it to someone they are tied to (they were in an event together, stand at the same place, have a relation in the Dashboard, or know the same fact), and on the way it may change. Each listener keeps the version they heard. People who were there themselves are not told. A rumour nobody passes on for a while fades. The switch **Rumours spread** under the Meanwhile switch turns this off; it is on while Meanwhile is on.

It costs no extra call: the app rolls the dice for every step (the numbers are in the log) and the same model call of the pass writes the words. If the model leaves out the words a roll asked for, that step is left out and the log says so.

The card's **Rumours** list follows the same setting as the events: Hints shows who a rumour is about and how many heard it; Everything shows the words, whether it is true, garbled or false, who told whom and what each one heard. A rumour reaches a reply as hearsay for the people who carry it ("heard as a rumour, not sure it is true"); a narrator's reply is also told when it is garbled or false. Someone who heard a true rumour about a secret now suspects it (see [[litopys]] "Suspicions and secrets").

## Letters with news

With **Letters from cards** on (Characters > More), a character who is away and took part in a local or public event, or carries a rumour, may write you a short letter about it, in their own voice (a rumour as gossip). The usual limits of letters apply. A secret event is never written about. Once the letter is written, your character counts as knowing it in that chat. Opening the letter shows it whole; its **Reply in the chat** opens the chat with the letter quoted in the message box.

## News in Social

The Social app can let a character made from one of your Roleplay cards tell its forum about something that happened to it off screen, or a rumour it heard: Social, the profile's **Life** tab, **Hears news from Roleplay**. Roleplay keeps a short list of local and public news for it (never a secret); Social reads it when you allow it to read Roleplay.

## Swipes and deletes

An event, a new rumour and each step of a rumour belong to the reply after which they happened. If you regenerate that reply, the new version is written without the event; if you swipe or delete that reply, the events of that pass go too, from the story as well, and the next pass reads the story again from the last reply that is still there.

Related: [[world-dm]], [[dashboard]], [[litopys]]. See [[litopys]] "Who knows" for how secrets are shown.
