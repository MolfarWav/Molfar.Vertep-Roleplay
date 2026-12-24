> Roleplay is the main app of [Molfar Vertep](https://github.com/MolfarWav/Molfar.Vertep),
> which installs and updates it from this repository. It began as a fork of
> [ProjectChrysalis/Roleplay-Chrysalis](https://github.com/ProjectChrysalis/Roleplay-Chrysalis)
> and is licensed under the same AGPL-3.0 (see `LICENSE`). Changes are listed in `CHANGELOG.md`.

# Roleplay

**A roleplay studio for power users, the main app of Molfar Vertep.**

Chat with characters, run group scenes, shape every prompt, and keep all of it
on your own device. Roleplay runs inside Molfar Vertep, so it works with any
model provider Molfar Vertep connects to, and like every app there it is plain
files: ask Molfar, the built-in agent, for a feature and he builds it into your
copy while you watch.

The user guide (what each part of the app is and how the parts fit) is in
`.skills/guide/pages/`, also readable in Molfar Vertep under Help > Guide.

## Features

**Chats**
- Streaming replies with swipes, continue, impersonate and stop
- Edit, hide, bookmark, move and delete any message
- Branches: fork a chat at any message and switch between branches
- Group chats with turn order by list or by who was mentioned, muting and force-speak
- Markdown with code highlighting and math, plus a translation option per message
- Text to speech, including free voices that need no key

**Characters and personas**
- Tabbed character editor: description, personality, scenario, greetings,
  example messages and a picture gallery
- Alternate greetings, tags and folders
- Personas you switch per chat
- Expression sprites that follow the mood of the reply
- A built-in marketplace browser for finding and downloading character cards

**Prompts and memory**
- Presets with a drag-and-drop prompt manager and every sampler setting
- Lorebooks (world info), global or linked to a character or persona
- Regex scripts for input, output, prompts and display
- Litopys story memory: a chapter for every scene, arcs, and facts with who knows what, put back into the prompt within a budget you set
- Dashboard: relationships, a notebook of what each character knows, quests, and what was said and promised
- Character memory: a long memory for a card (also a persona or a world) built from chats you import, and what each character remembers of a scene
- Data bank: attach documents a chat can draw on, or save a story as a snapshot book that remembers who knew what; passages are found by words and ranked by meaning when embeddings are on
- Macros and chat-local variables

**More**
- Tool calling: dice rolls, pictures drawn mid-reply, and your own tools
- Image generation from the scene, a character or a face
- Shortcuts (quick replies) that can run on startup, on chat change, and on each message
- Themes and chat backgrounds, plus a Ctrl+K command palette
- Works on phones, with a layout made for small screens

**Your data**
- Imports PNG and JSON character cards (V2 and V3), chat transcripts, presets,
  lorebooks, regex scripts, personas and themes in the common community formats
- Full backup and restore as one zip
- Everything is stored as files in your Molfar Vertep workspace, with history

## Card sources

The Store has six sources, picked in the switcher at the top. The last choice
and each source's own search and page are remembered.

| Source | What it needs | How it works |
|---|---|---|
| Chub | nothing | Search, filters and install, all inside the app. |
| RisuRealm | nothing | Search, sort (recommended, trending, newest, random, most downloaded) and install inside the app. The listing shows the author's description; the card itself is read after install. |
| CharaVault (archive) | nothing | Search with tags, excluded tags, creator, token range, lorebook, origin (where the archived card came from) and ten sort orders, with thumbnails; install inside the app. |
| Wyvern | nothing | Search (relevance when you type, else Popular, Recommended, Newest, Most liked, Most chats), tags and install inside the app. |
| Pygmalion | nothing | Search, five sort orders and install inside the app. |
| JannyAI | your own browser download | Search with tags, excluded tags, token range, adult and low-quality switches and four sort orders inside the app, but JannyAI blocks apps from downloading: press "Get on JannyAI", download the PNG there and drop it on the bar above the results. |

RisuRealm, CharaVault and JannyAI have a "Show adult cards" switch (off by default,
remembered per source). Filters and tags are kept per source too. On RisuRealm,
"Most downloaded" only orders a search, so it needs a search word.

**Paste a card link.** The link box in the Store header (and "Import from a
link" on the Characters page) installs a card from a link:

- chub, RisuRealm, CharaVault, Wyvern and Pygmalion card pages;
- a direct file link on GitHub (a `github.com/.../blob/...` page works too),
  Hugging Face, Catbox or Discord's CDN;
- JannyAI and JanitorAI pages are never fetched. For JannyAI the app offers to open the
  page; download the card there and drop it on the JannyAI bar. JanitorAI sends a
  character itself, through its own API proxy setting: Characters, Import, From JanitorAI.

For any other host, download the file in your browser and drop it on the bar in
the JannyAI source (it accepts any PNG, JSON or charx card, whatever its origin).

**Caveats.**

- CharaVault is an archive of cards collected from other sites (chub, JannyAI,
  RisuAI and more). Check the original author before you share a card.
- Wyvern shows SFW cards only without an account. Lorebooks linked on Wyvern
  are not readable without one, so they do not come with the import (the
  listing says how many are linked, and the install says so).
- Pygmalion shows SFW cards only without an account.
- JannyAI's search uses the public search key its own site uses; if that key
  changes the Store says so, and the drop bar still works.
- RisuRealm has no public search API; the app reads its search page, which may
  change. If it does, the Store says so instead of showing wrong results.

**Limits.** Links must be https. A downloaded card is at most 16 MB; a
RisuRealm card larger than that must be downloaded in the browser and dropped.
Search answers are reused for five minutes within a session.

## Install

1. Install [Molfar Vertep](https://github.com/MolfarWav/Molfar.Vertep#install).
2. On first start, pick **Roleplay** on the welcome screen. You can also find it
   later on the start page under **Store**.
3. Add a model connection in **Settings > API connections** and start chatting.

To install a specific copy, use **Import app** on the start page with
`https://github.com/MolfarWav/Molfar.Vertep-Roleplay`.

## Updates

Roleplay updates on its own, separately from Molfar Vertep. The start page tells you
when a new version is out. Updating merges it with any changes you or the agent
made to your copy, and never touches your chats, characters or other data.

## Development

The app is a React + Tailwind frontend in `src/` and sandboxed backend plugins
in `plugins/`. Molfar Vertep builds it in the browser, so there is no dev server to
run.

```sh
bun install
bun run typecheck
bun test
```

To try changes, point a Molfar Vertep install at your fork with **Import app**, or
copy your working tree over `apps/roleplay/` in a Molfar Vertep workspace (leave
`data/`, `node_modules/` and `dist/` alone). `AGENTS.md` is the technical guide
to how the app is put together.

Bump `version` in `manifest.json` with every release, and the plugin's own
`manifest.json` version whenever its `plugin.js` changes.

## Credits

- **Sola V5 Flame** (the built-in preset "Sola V5 Flame (Vertep)") is the work of **Pyrxpia**: [Sola hub](https://pyrxpia.github.io/sola-hub/), [GitHub](https://github.com/Pyrxpia/sola-hub). It is ported to Molfar Vertep with her permission; the original lives in her hub.

## License

Licensed under the **GNU Affero General Public License v3.0 only** (AGPL-3.0-only).
See [LICENSE](LICENSE).
