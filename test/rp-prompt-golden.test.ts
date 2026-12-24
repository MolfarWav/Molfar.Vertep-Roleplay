/**
 * Golden test of the WHOLE request of a roleplay reply. Every prompt hook has its own tests; this one shows what the model finally gets.
 * On a small made-up workspace it runs the real route of the engine plugin (send, next, swipe), then the real `llmRequest` hooks in the
 * engine's order (manifest priority, ties by id), then the engine's role rule, and compares the printed request with
 * test/golden-prompts/<scenario>.txt.
 *
 * After a wanted change: UPDATE_GOLDEN=1 bun test test/rp-prompt-golden.test.ts, then read the diff of the text files.
 *
 * The text of a preset section is printed as a short label, and only the section's name is compared: a preset edit does not break the files.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const APP = path.resolve(import.meta.dir, "..");
const GOLDEN = path.join(import.meta.dir, "golden-prompts");
const UPDATE = process.env.UPDATE_GOLDEN === "1";
const HINT = "if the change is wanted: UPDATE_GOLDEN=1 bun test test/rp-prompt-golden.test.ts, then read the diff";

// its own copy of each plugin: another test file of the same run may have changed the shared one (rp-memory-m2-kit does)
const load = (id: string) => import(new URL(`../plugins/${id}/plugin.js?golden`, import.meta.url).href) as Promise<Record<string, any>>;
const Engine = await load("engine");
const HOOKS = await Promise.all(
  ["agents", "direction", "litopys", "relations", "world"].map(async (id) => ({
    id,
    priority: JSON.parse(fs.readFileSync(path.join(APP, "plugins", id, "manifest.json"), "utf8")).priority as number,
    plugin: await load(id),
  })),
);
HOOKS.sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : 1));
const Dashboard = HOOKS.find((h) => h.id === "relations")!.plugin;
const Litopys = HOOKS.find((h) => h.id === "litopys")!.plugin;

// ---------- the workspace ----------
let root = "";
const realRandom = Math.random;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "golden-"));
  fs.mkdirSync(path.join(root, "presets"));
  fs.copyFileSync(path.join(APP, "data/presets/vertep-lite.json"), path.join(root, "presets/vertep-lite.json"));
  // the date of the story is set by the state; the clock and the dice of the app stand still
  setSystemTime(new Date("2026-01-15T12:00:00Z"));
  let seed = 7;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
});
afterEach(() => {
  setSystemTime();
  Math.random = realRandom;
  fs.rmSync(root, { recursive: true, force: true });
});

const write = (rel: string, v: unknown) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof v === "string" ? v : JSON.stringify(v));
};

/** A plugin host over the workspace; `answer` gives the waiting model calls the scripted text. */
function mockHost() {
  const results: Record<string, unknown> = {};
  const requests: { key: string; req: any }[] = [];
  const logs: string[] = [];
  const abs = (rel: string) => path.resolve(root, rel);
  const host = {
    fs: {
      read: (rel: string) => fs.readFileSync(abs(rel), "utf8"),
      write: (rel: string, text: string) => {
        fs.mkdirSync(path.dirname(abs(rel)), { recursive: true });
        fs.writeFileSync(abs(rel), text);
      },
      list: (rel = ".") => fs.readdirSync(abs(rel)).sort(),
      remove: (rel: string) => fs.rmSync(abs(rel), { recursive: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: (key: string, req: any) => requests.push({ key, req }), results, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    log: (x: string) => logs.push(x),
  };
  const answer = (text: string) => {
    for (const { key } of requests) results[key] = { text, model: "mock/sensor", usage: { input: 1, output: 1 }, genTimeMs: 1 };
  };
  return { host, requests, logs, answer };
}

type Msg = { id: string; role: "user" | "char"; name: string; charId?: string; text: string; at: number; swipe: number; swipes: string[] };
const PLAYER = "Taras";
const msg = (id: string, name: string, text: string): Msg => ({
  id, role: name === PLAYER ? "user" : "char", name, ...(name === PLAYER ? {} : { charId: name.toLowerCase() }), text, at: Date.now(), swipe: 0, swipes: [text],
});
const saveChat = (msgs: Msg[]) => write("chats/c1.jsonl", msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");

/** The Dashboard's own update route with a scripted sensor. */
function sense(report: unknown) {
  const m = mockHost();
  const call: Record<string, unknown> = { method: "POST", path: "/dashboard/update", query: {}, body: { chatId: "c1", op: "send" } };
  let out = Dashboard.handleRoute(call, m.host);
  for (let pass = 0; out?.__llmPending && pass < 3; pass++) {
    if (out.stash) call.stash = out.stash;
    m.answer(typeof report === "string" ? report : JSON.stringify(report));
    out = Dashboard.handleRoute(call, m.host);
  }
  return out;
}

/** Plays the lines as they came: [id, name, text, the sensor's report on it]. A line with no report was never read. */
function play(lines: [string, string, string, unknown?][]) {
  const msgs: Msg[] = [];
  for (const [id, name, text, report] of lines) {
    msgs.push(msg(id, name, text));
    saveChat(msgs);
    if (report) expect(sense(report)?.status).toBe(200);
  }
  return msgs;
}

const soul = (...names: string[]) => ({ molfar_soul: { v: 1, characters: Object.fromEntries(names.map((n) => [n, SOULS[n]])) } });
const SOULS: Record<string, unknown> = {
  Aria: { class: "neutral", start: { trust: 20, comfort: 10, attraction: 0, respect: 30, affection: 10 }, traits: { warmth: 80, courage: 20 }, coping: "polishes the same mug and tells {{user}} nothing is wrong" },
  Bram: { class: "neutral", start: { trust: -10, comfort: 0, attraction: 0, respect: 10, affection: 0 }, coping: "goes out to chop wood" },
  Cora: { class: "ally" },
  Dain: { class: "neutral" },
};
const card = (id: string, name: string, description: string, extensions: unknown) => write(`characters/${id}/card.json`, { spec: "chara_card_v2", name, description, extensions });
const members = () => {
  card("aria", "Aria", "Aria keeps the inn. She always wears a white apron.", soul("Aria"));
  card("bram", "Bram", "Bram mends carts and drinks at the inn.", soul("Bram"));
  card("cora", "Cora", "Cora carries the post over the ford.", soul("Cora"));
  write("groups/g1.json", { id: "g1", name: "The inn", mode: "list", generationMode: "swap", memberIds: ["aria", "bram", "cora"] });
};
/** What every chat has: the player, the settings of the plugins, the chat itself. */
const chat = (meta: Record<string, unknown>) => {
  write("settings.json", { model: "m", personaId: "you" });
  write("personas/you.json", { id: "you", name: PLAYER, description: "A courier who carries a sealed letter." });
  write("dashboard/config.json", { autoSoul: false, agenda: { on: true } });
  write("litopys/config.json", { recentMessages: 6, cutMode: "scenes", sceneKeep: 6, budgetMode: "fixed", budget: 800 });
  write("chats/c1.meta.json", { id: "c1", title: "The inn", tainted: true, userName: PLAYER, personaId: "you", presetId: "vertep-lite", ...meta });
};

// ---------- the pipeline ----------
type Out = { role: string; content: string; was?: string };
type Request = { system: string; messages: Out[]; presetParts: { label: string; text: string }[]; added: string[] };

function build(op: "send" | "next" | "swipe", body: Record<string, unknown>): Request {
  const m = mockHost();
  const out = Engine.handleRoute({ method: "POST", path: `/chats/c1/${op}`, query: {}, body }, m.host);
  const staged = m.requests.find((r) => r.key === "reply")?.req;
  if (!staged) throw new Error("the engine plugin asked for no reply: " + JSON.stringify(out).slice(0, 300));
  const { turn, promptSources, ...request } = staged;
  const added: string[] = [];
  for (const { id, plugin } of HOOKS) {
    const h = mockHost();
    const patch = plugin.llmRequest({ request: JSON.parse(JSON.stringify(request)), plugin: "engine", key: "reply", turn }, h.host);
    // a hook catches its own errors and only logs them
    expect({ id, logs: h.logs }).toEqual({ id, logs: [] });
    if (patch?.messages) request.messages = patch.messages;
    if (patch?.systemPrompt !== undefined) request.systemPrompt = patch.systemPrompt;
    added.push(...(patch?.promptSources?.parts ?? []).map((p: any) => p.label));
  }
  // the engine's rule (Molfar.Vertep src/models.ts): the leading system messages are the system prompt, a later one speaks as the user, in place
  const all: Out[] = request.messages;
  const first = all.findIndex((x) => x.role !== "system");
  const lead = first < 0 ? all.length : first;
  return {
    system: [request.systemPrompt, ...all.slice(0, lead).map((x) => x.content)].filter((t) => t?.trim()).join("\n\n"),
    messages: all.slice(lead).filter((x) => x.role !== "system" || x.content.trim()).map((x) => (x.role === "system" ? { role: "user", content: x.content, was: "system" } : x)),
    presetParts: promptSources.parts.filter((p: any) => p.kind === "preset"),
    added,
  };
}

/** The request as text, the preset sections folded into labels. */
function print(title: string, r: Request) {
  const missed = new Set(r.presetParts.map((p) => p.label));
  const fold = (text: string) => {
    for (const p of [...r.presetParts].sort((a, b) => b.text.length - a.text.length)) {
      if (!p.text || !text.includes(p.text)) continue;
      missed.delete(p.label);
      text = text.replace(p.text, () => `<<preset, ${p.label}: ${p.text.slice(0, 60).replace(/\s+/g, " ")}... (${p.text.length} characters)>>`);
    }
    return text;
  };
  const blocks = [`=== system prompt ===\n${fold(r.system)}`, ...r.messages.map((m, i) => `=== ${i + 1} ${m.role}${m.was ? " <-" + m.was : ""} ===\n${fold(m.content)}`)];
  // a section that is not found word for word would put its whole text into the file
  expect([...missed]).toEqual([]);
  return `${title}\n\n${blocks.join("\n\n")}\n`;
}
/** Only the name of a folded section counts. */
const bare = (text: string) => text.replace(/<<preset, (.*?): .*?>>/g, "<<preset, $1>>");

const SCENE = /\[Background, the scene\b/g;
const START = /\[Where things stand as the story begins\b/g;
const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

/** What holds for every request, whatever its wording. `line`: the player's line that must come after the Dashboard. */
function check(r: Request, text: string, want: { line?: string; read?: boolean }) {
  const own = bare(text);
  expect(own.match(/.{0,60}\{\{.{0,60}/g), "a raw macro reached the model").toBeNull();
  expect(own.match(/.*(\bundefined\b|\bnull\b|\bNaN\b|\[object Object\]).*/g)).toBeNull();
  for (const message of own.split(/^=== /m)) {
    let open = 0;
    for (const ch of message) {
      if (ch === "[") open++;
      if (ch === "]") open--;
      if (open < 0) break;
    }
    if (open) throw new Error("a bracketed note is not closed (or is closed twice):\n" + message);
  }
  // before the first reading the opening block stands in for the scene line
  expect({ scene: count(own, SCENE), start: count(own, START) }).toEqual(want.read === false ? { scene: 0, start: 1 } : { scene: 1, start: 0 });
  if (want.line) {
    const dash = r.messages.findIndex((m) => m.content.search(want.read === false ? START : SCENE) >= 0);
    const line = r.messages.findLastIndex((m) => m.role === "user" && !m.was && m.content.includes(want.line!));
    expect(dash).toBeGreaterThanOrEqual(0);
    expect(line, "the Dashboard must stand before the player's line").toBeGreaterThan(dash);
    // nothing but notes between them
    expect(r.messages.slice(dash, line).every((m) => m.was === "system")).toBe(true);
  }
}

const seen: string[] = [];
function golden(file: string, title: string, r: Request, want: Parameters<typeof check>[2] = {}) {
  seen.push(file);
  const text = print(title, r);
  const full = path.join(GOLDEN, file);
  if (UPDATE) {
    fs.mkdirSync(GOLDEN, { recursive: true });
    fs.writeFileSync(full, text);
  }
  check(r, text, want);
  if (!fs.existsSync(full)) throw new Error(`test/golden-prompts/${file} is missing; ${HINT}`);
  expect(bare(text), `the request differs from test/golden-prompts/${file}; ${HINT}`).toBe(bare(fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n")));
}

// ---------- the scenarios ----------
const EVENING = { time: "19:00", day: 1, date: "2026-10-26", place: "the inn", weather: "snow" };

/** One card, three exchanges. `reports` are the sensor's answers after r1, r2, r3. */
const cardChat = (reports: unknown[]) => {
  chat({ characterId: "aria" });
  card("aria", "Aria", "Aria keeps the inn. She always wears a white apron.", soul("Aria"));
  return play([
    ["g", "Aria", "The inn is warm and almost empty."],
    ["u1", PLAYER, "I shake the snow off and ask for ale."],
    ["r1", "Aria", "Aria fills a mug and names the price.", reports[0]],
    ["u2", PLAYER, "I pay and thank her for the fire."],
    ["r2", "Aria", "Aria counts the coins and smiles a little.", reports[1]],
    ["u3", PLAYER, "I ask who else came through today."],
    ["r3", "Aria", "Aria says nobody came, and looks away.", reports[2]],
  ]);
};
const R1 = {
  ...EVENING, present: ["Aria"], scene: { new: true, label: "A cold evening", kind: "company" },
  chars: { Aria: { mood: "calm", outfit: { see: [{ text: "a grey wool dress", slot: "top" }] }, holding: { see: [{ text: "a full mug" }] }, at: "behind the bar", thought: "He looks tired." } },
  learned: [{ who: "Aria", text: "Taras came through the snow on foot", how: "saw", weight: "important" }],
};
const R2 = { present: ["Aria"], minutes: 5, place: "the inn", chars: { Aria: { mood: "warm", holding: { gone: ["a full mug"] } } }, events: [{ id: "gratitude", weight: "routine", from: "user", to: "Aria" }] };
const R3 = { present: ["Aria"], minutes: 5, place: "the inn", chars: { Aria: { mood: "wary", thought: "I should not have said nobody." } } };

describe("the whole request of a reply", () => {
  it("1. a card chat, the state read for the last reply", () => {
    cardChat([R1, R2, R3]);
    golden("1-card-chat.txt", "A card chat; the Dashboard has read the last reply. Op: send.", build("send", { text: "Nobody? Not even the ferryman?" }), { line: "Not even the ferryman?" });
  });

  it("2. the same chat, the Dashboard two replies behind", () => {
    cardChat([R1, "The sensor broke.", "The sensor broke again."]);
    golden("2-dashboard-behind.txt", "The same card chat; the sensor failed on the last two replies. Op: send.", build("send", { text: "Nobody? Not even the ferryman?" }), { line: "Not even the ferryman?" });
  });

  it("3. a narrator card with four people, the player names one", () => {
    chat({ characterId: "narrator" });
    card("narrator", "Narrator", "Voices everyone at the inn: Aria, Bram, Cora and Dain.", soul("Aria", "Bram", "Cora", "Dain"));
    play([
      ["g", "Narrator", "Four people sit by the fire."],
      ["u1", PLAYER, "Evening, all."],
      ["r1", "Narrator", "Aria nods. Bram grunts. Cora hums. Dain sleeps.", {
        ...EVENING, present: ["Aria", "Bram", "Cora", "Dain"],
        chars: { Aria: { mood: "calm" }, Bram: { mood: "sour" }, Cora: { mood: "merry", thought: "So this is the one with the debt." }, Dain: { mood: "sleepy" } },
        learned: [{ who: "Cora", text: "Taras owes money to the ferryman", how: "heard", from: "Bram", weight: "key" }, { who: "Aria", text: "Taras carries a sealed letter", how: "saw", weight: "important" }],
      }],
    ]);
    golden("3-narrator-names-one.txt", "A narrator card with four people; the player speaks to Cora. Op: send.", build("send", { text: "Cora, what have you heard about me?" }), { line: "Cora, what have you heard" });
  });

  it("4. a group chat, the second speaker of a turn", () => {
    chat({ groupId: "g1" });
    members();
    play([
      ["g", "Aria", "Aria waves from the bar."],
      ["u1", PLAYER, "Evening, all."],
      ["r1", "Aria", "Aria pours ale for everyone.", {
        ...EVENING, present: ["Aria", "Bram", "Cora"], chars: { Aria: { mood: "calm" }, Bram: { mood: "sour", thought: "Another stranger." }, Cora: { mood: "merry" } },
        learned: [{ who: "Bram", text: "Taras was near the mill that night", how: "saw", weight: "important" }, { who: "Aria", text: "Taras carries a sealed letter", how: "saw", weight: "important" }],
      }],
      ["u2", PLAYER, "Who took the key of the mill?"],
      ["r2", "Aria", "Aria says it was not her and looks at Bram."],
    ]);
    golden("4-group-second-speaker.txt", "A group chat; Aria has answered, Bram speaks next, nobody has read Aria's reply yet. Op: next.", build("next", { charId: "bram" }));
  });

  it("5. a swipe: the last reply is written again from the state before it", () => {
    cardChat([R1, R2, R3]);
    const r = build("swipe", { dir: 1 });
    golden("5-swipe.txt", "The card chat of file 1; its last reply is written again. Op: swipe.", r, { line: "who else came through" });
    // neither the old reply nor what was read from it
    expect(JSON.stringify(r)).not.toMatch(/nobody came|I should not have said nobody/);
  });

  it("6. the first reply: nothing is read yet, the card has a soul and relations", () => {
    chat({ characterId: "aria" });
    card("aria", "Aria", "Aria keeps the inn with her brother Bram.", {
      ...soul("Aria", "Bram"), molfar_relations: { pairs: [{ from: "Aria", to: "Bram", role: "brother", rung: 5, ties: ["family"] }, { from: "Bram", to: "Aria", role: "sister", rung: 4, ties: ["family"] }] },
    });
    play([["g", "Aria", "Aria looks up. Bram goes on eating."]]);
    golden("6-first-reply.txt", "The first reply of a card chat; the Dashboard has read nothing, the card has souls and relations. Op: send.", build("send", { text: "Is there a room for the night?" }), { line: "Is there a room", read: false });
  });

  it("7. everything on", () => {
    members();
    write("lorebooks/b.json", { id: "b", name: "The mill", settings: {}, entries: [{ uid: 1, title: "Key", keys: ["key"], content: "The key of the mill is as long as a hand.", enabled: true, order: 1, position: "before_char" }] });
    write("agents/a1/manifest.json", { formatVersion: 1, id: "a1", version: "1.0.0", name: "Pace" });
    chat({ groupId: "g1", lorebookIds: ["b"], authorNoteObject: { text: "Keep it tense.", position: "in-chat", depth: 0, role: "system" }, agents: { v: 1, own: [{ agent: "a1", on: true }] } });
    const here = { present: ["Aria", "Bram", "Cora"], minutes: 5, place: "the inn" };
    const msgs = play([
      ["g", "Aria", "The inn is full."],
      ["u1", PLAYER, "I ask Aria for a room."],
      ["r1", "Aria", "Aria says there is one left.", {
        ...here, ...EVENING, scene: { new: true, label: "A cold evening", kind: "company" },
        chars: { Aria: { mood: "calm", outfit: { see: [{ text: "a grey wool dress", slot: "top" }] }, at: "behind the bar", thought: "He looks tired." }, Bram: { mood: "sour", holding: { see: [{ text: "a dagger" }] } } },
        learned: [{ who: "Aria", text: "Taras owes thirty silver to the ferryman", how: "heard", from: "Bram", weight: "key" }],
        objects: { add: [{ text: "a brass key", where: "on the bar" }, { text: "a lamp", where: "over the table" }] },
        threads: { open: [{ id: null, text: "Who stole the key of the mill?", kind: "main" }] },
        said: [{ who: "Aria", text: "I will find that key.", kind: "vow", strength: 3 }],
        edges: [{ from: "Aria", to: "Bram", role: "old friend", warmth: "warm", ties: ["friend"] }],
        agenda: { Aria: { open: [{ id: null, text: "Mend the roof before the snow is deep", doneWhen: "the roof is dry", horizon: "week", step: "Ask Bram for boards", involvesUser: false }] } },
      }],
      ["u2", PLAYER, "I put the mug down on the bar."],
      ["r2", "Aria", "Aria wipes the wet ring away.", { ...here, chars: { Aria: { mood: "calm" } } }],
      ["u3", PLAYER, "I ask about the mill."],
      ["r3", "Aria", "Aria lowers her voice.", { ...here, chars: { Aria: { mood: "wary" } } }],
      ["u4", PLAYER, "I wait."],
      ["r4", "Aria", "Aria looks at Bram and says no more.", { ...here, present: ["Aria", "Bram"], chars: { Aria: { mood: "wary", thought: "He knows more than he says." } } }],
    ]);
    // the story record: a chapter of the first exchanges, and facts
    const cut = Litopys.activeLine(msgs).slice(0, 3);
    const fact = (id: string, text: string, subject: string, knownBy: unknown, weight: string) => ({ id, text, subject, knownBy, type: "state", weight, status: "active", at: 1, updatedAt: 1, src: { from: "g", to: "r1" } });
    write("litopys/chats/c1.json", {
      ...Litopys.emptyChat("c1"), migrated: true, counters: { ...Litopys.emptyChat("c1").counters, fact: 2 },
      chapters: [{ id: "ch1", from: "g", to: "r1", count: 3, label: "Arrival", text: "Taras came to the inn at noon and took the last room.", kind: "scene", sig: Litopys.chapterSig(cut), at: 1, updatedAt: 1 }],
      facts: [fact("f1", "Taras owes thirty silver to the ferryman.", "Taras", ["Aria"], "key"), fact("f2", "The brass key of the mill is lost.", "world", "all", "important")],
    });
    write("world/state/c1.json", {
      chatId: "c1", settings: { level: "director", insert: true, leadUp: "off", dice: "off" },
      entities: [{ id: "e1", kind: "place", name: "the inn", text: "A low stone house by the ford.", status: "active" }],
      event: { text: "A messenger bursts in with news of a fire at the mill.", hard: false, sent: 0, retried: false },
    });
    write("direction/state/c1.json", { chatId: "c1", on: true, lock: { ids: ["aria", "bram"], at: 1 } });
    write("agents/inserts/c1.json", { items: [{ agent: "a1", label: "Pace", text: "Slow down a little." }] });
    const r = build("send", { text: "Aria, where is the key?" });
    golden("7-everything-on.txt", "A group chat with everything on: Litopys, the whole Dashboard, World, Direction, an agent, lore, an author's note. Op: send.", r, { line: "Aria, where is the key?" });
    // no plugin went silent
    expect(r.added).toEqual([
      "Litopys · full record, story so far", "Litopys · full record, facts",
      "Relationship dashboard", "Dashboard · journal", "Dashboard · own plans", "Dashboard · said",
      "World · here", "World DM", "Direction · lock", "Agent: Pace",
    ]);
  });
});

afterAll(() => {
  // a renamed scenario leaves no old file behind
  if (seen.length === 7) expect(fs.readdirSync(GOLDEN).sort()).toEqual([...seen].sort());
});
