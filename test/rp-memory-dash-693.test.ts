/**
 * #693 "Dashboard memory": one block per item of the audit, each test named after its item. Every model answer is scripted; nothing leaves the process.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const load = async (name: string) => (await import(new URL(`../plugins/${name}/plugin.js`, import.meta.url).href)) as Record<string, any>;
const P = await load("relations");
const L = await load("litopys");
const E = await load("engine");
const M = await load("meanwhile");
const W = await load("world");

let root: string;
const abs = (rel: string) => path.join(root, rel);
const exists = (rel: string) => fs.existsSync(abs(rel));
const readJson = (rel: string): any => JSON.parse(fs.readFileSync(abs(rel), "utf8"));
function writeJson(rel: string, v: unknown) {
  fs.mkdirSync(path.dirname(abs(rel)), { recursive: true });
  fs.writeFileSync(abs(rel), JSON.stringify(v));
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-693-"));
  for (const d of ["chats", "characters/aria", "personas", "presets", "regex", "groups", "lorebooks", "dashboard", "litopys"]) fs.mkdirSync(abs(d), { recursive: true });
  writeJson("presets/default.json", { id: "default", name: "Default", prompts: [], prompt_order: [] });
  writeJson("settings.json", { model: null });
  writeJson("characters/aria/card.json", { spec: "chara_card_v2", name: "Aria", first_mes: "Hi.", extensions: { molfar_soul: { v: 1, characters: { Aria: { class: "ally" } } } } });
  writeJson("dashboard/config.json", { autoSoul: false });
});
afterEach(() => {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {
    /* watcher races */
  }
});

function mockHost(replies: string[] = []) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; req: any }[] = [];
  let pending: string[] = [];
  const queue = replies.slice();
  const host = {
    fs: {
      root,
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, content: string) => {
        const full = path.resolve(root, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      stat: (rels: string[]) => rels.map((r) => { const st = fs.statSync(path.resolve(root, r)); return { size: st.isDirectory() ? 0 : st.size, mtimeMs: st.mtimeMs, dir: st.isDirectory() }; }),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: {
      request: (key: string, req: any) => {
        requests.push({ key, req });
        pending.push(key);
      },
      results,
      embed: () => {},
      embedResults: {},
    },
    net: { request: () => {}, results: {} },
    log: () => {},
  };
  const clear = () => {
    for (const k of Object.keys(results)) delete results[k];
  };
  const answer = () => {
    clear();
    for (const key of pending) {
      const next = queue.shift();
      if (next === undefined) throw new Error("no scripted reply left for " + key);
      results[key] = { text: next, model: "mock/sensor", usage: { input: 100, output: 20 }, genTimeMs: 42 };
    }
    pending = [];
  };
  return { host, requests, answer, clear, push: (...r: string[]) => queue.push(...r) };
}
type Mock = ReturnType<typeof mockHost>;

/** One Dashboard request with its model passes; `between` runs while the sensor is reading (before its answer is in). */
function drive(mock: Mock, req: { method: string; path: string; body?: unknown; query?: Record<string, string> }, between?: () => void) {
  const call: any = { query: {}, ...req };
  mock.clear();
  let out = P.handleRoute(call, mock.host) as any;
  for (let pass = 0; out?.__llmPending && pass < 3; pass++) {
    if (out.stash) call.stash = JSON.parse(JSON.stringify(out.stash));
    if (pass === 0 && between) between();
    mock.answer();
    out = P.handleRoute(call, mock.host);
  }
  return out;
}
const update = (m: Mock, chatId: string, between?: () => void) => drive(m, { method: "POST", path: "/dashboard/update", body: { chatId, op: "send" } }, between);
const view = (chatId: string) => drive(mockHost(), { method: "GET", path: "/dashboard/state", query: { chatId, view: "1" } }).json;
const engine = (method: string, p: string, body?: unknown, query: Record<string, string> = {}) => E.handleRoute({ method, path: p, query, body }, mockHost().host) as { status?: number; json: any };
const state = (id: string) => readJson(`dashboard/state/${id}.json`);

type Msg = { id: string; role: string; name: string; charId?: string | null; text: string; swipe?: number; swipes?: string[] };
const U = (id: string, text: string): Msg => ({ id, role: "user", name: "You", charId: null, text });
const A = (id: string, text: string): Msg => ({ id, role: "char", name: "Aria", charId: "aria", text, swipe: 0, swipes: [text] });
function writeChat(id: string, msgs: Msg[], meta: Record<string, unknown> = {}) {
  writeJson(`chats/${id}.meta.json`, { id, title: "Chat " + id, characterId: "aria", userName: "You", model: "chat/model", updatedAt: Date.now(), ...meta });
  fs.writeFileSync(abs(`chats/${id}.jsonl`), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}
const reply = (o: Record<string, unknown>) => JSON.stringify({ present: ["Aria"], ...o });
const story = () => [
  U("m1", "Helo, I am the new gardener."),
  A("m2", "Welcome to the house."),
  U("m3", "I kept my promise about the gate."),
  A("m4", "Then I can trust you with the key."),
  U("m5", "I brought you a rose."),
  A("m6", "Nobody ever did that for me."),
];
/** Three readings of `story()`: at m2, m4 (a kept promise, a note, a quest, a vow) and m6 (a gift, a note, a vow). */
function play(id: string, meta: Record<string, unknown> = {}) {
  const msgs = story();
  const mock = mockHost([
    reply({ place: "Hall", minutes: 5 }),
    reply({
      place: "Garden",
      minutes: 10,
      events: [{ id: "kept_promise", weight: "significant", from: "user", to: "Aria", quote: "I kept my promise" }],
      chars: { Aria: { mood: "relieved", holding: "a key" } },
      learned: [{ who: "Aria", text: "The gardener keeps their word", how: "saw", weight: "important" }],
      said: [{ who: "Aria", text: "I will never lock the gate against you.", kind: "vow", strength: 3 }],
      threads: { open: [{ id: null, text: "Who has the second key?" }] },
    }),
    reply({
      place: "Kitchen",
      minutes: 10,
      events: [{ id: "gift", weight: "significant", from: "user", to: "Aria", quote: "I brought you a rose" }],
      learned: [{ who: "Aria", text: "The gardener grows roses behind the mill", how: "heard", from: "user", weight: "important" }],
      said: [{ who: "Aria", text: "Tomorrow I shall cook for you.", kind: "promise", strength: 3 }],
    }),
  ]);
  for (const n of [2, 4, 6]) {
    writeChat(id, msgs.slice(0, n), meta);
    expect(update(mock, id).json.ok).toBe(true);
  }
  return state(id);
}
const texts = (list: any) => (list || []).map((x: any) => x.text);

describe("#693 item 1: the Said list", () => {
  /** `n` old live entries of Aria's, all said long ago. */
  function full(n: number) {
    play("c1");
    const st = state("c1");
    st.snapshots["m6#0"].turn = 200;
    st.said.Aria = Array.from({ length: n }, (_, i) => ({ id: "s" + (i + 20), text: "Old oath " + "abcdefghijkl"[i]!.repeat(7) + " number " + i, kind: "vow", turn: 1 + i, src: "m2#0", source: "chat" }));
    writeJson("dashboard/state/c1.json", st);
    writeChat("c1", [...story(), U("m7", "And now?"), A("m8", "I will burn the harbour.")]);
  }
  const say = (strength: number) => reply({ said: [{ who: "Aria", text: "Touch the harbour and I will burn it.", kind: "threat", strength }] });

  it("item 1: a new vow is kept although the character already holds eight old ones", () => {
    full(8);
    update(mockHost([say(2)]), "c1");
    expect(texts(view("c1").view.chars.Aria.said)).toContain("Touch the harbour and I will burn it.");
  });

  it("item 1: the strongest vow is kept although the character already holds twelve old ones", () => {
    full(12);
    update(mockHost([say(3)]), "c1");
    expect(texts(view("c1").view.chars.Aria.said)).toContain("Touch the harbour and I will burn it.");
  });

  it("item 1: an entry the user removed from the list gives its place back", () => {
    full(8);
    writeJson("dashboard/notes/c1.json", { v: 1, edits: { s20: { retired: true }, s21: { retired: true } } });
    expect(view("c1").view.chars.Aria.said).toHaveLength(6);
    update(mockHost([say(2)]), "c1");
    expect(texts(view("c1").view.chars.Aria.said)).toContain("Touch the harbour and I will burn it.");
  });
});

describe("#693 item 2: a branch", () => {
  const fork = (id: string, messageId: string) => engine("POST", `/chats/${id}/fork`, { messageId }).json.meta.id as string;

  it("item 2: a branch starts with the Dashboard as it was at the branch message, and nothing later", () => {
    const st = play("c1");
    writeJson("dashboard/notes/c1.json", { v: 1, counter: 1, added: { Aria: [{ id: "u1", text: "Aria hums when she is nervous", how: "saw", turn: 2 }] }, edits: {} });
    const child = fork("c1", "m4");
    const v = view(child);
    expect(v.exists).toBe(true);
    expect(v.view.key).toBe("m4#0");
    expect(v.view.stale).toBe(false);
    const aria = v.view.chars.Aria;
    expect(aria.stats).toEqual(st.snapshots["m4#0"].chars.Aria.stats);
    expect(texts(aria.notebook).sort()).toEqual(["Aria hums when she is nervous", "The gardener keeps their word"]);
    expect(texts(aria.said)).toEqual(["I will never lock the gate against you."]);
    expect(texts(v.view.threads)).toEqual(["Who has the second key?"]);
    // what the first chat went on to is not in the branch's own file either
    expect(JSON.stringify(state(child))).not.toContain("roses behind the mill");
    // and it is the same reading, not a new one: no model call
    const m = mockHost();
    expect(update(m, child).json.unchanged).toBe(true);
    expect(m.requests).toHaveLength(0);
  });

  it("item 2: a branch of a chat that continues another keeps the link to the earlier chat", () => {
    writeChat("old", [U("a1", "Hello."), A("a2", "Hello.")]);
    writeChat("c1", story());
    writeJson("litopys/links.json", { v: 1, links: { c1: { from: "old", at: 1 } } });
    const child = fork("c1", "m4");
    expect(L.loadLinks(mockHost().host.fs)[child]?.from).toBe("old");
    expect(E.chatChain(mockHost().host.fs, child)).toEqual(["old"]);
  });

  it("item 2: a branch keeps what happened off screen up to the branch message (Meanwhile)", () => {
    writeChat("c1", story());
    writeJson("meanwhile/config.json", { v: 1, enabled: true });
    const ev = (id: string, afterKey: string, what: string) => ({ id, who: ["p1"], what, where: "", whereName: "", when: "", witnesses: [], visibility: "public", effects: [], status: "active", afterKey, at: 1 });
    writeJson("meanwhile/state/c1.json", { ...M.emptyState("c1"), cursor: "m6#0", next: 3, passes: [{ key: "m2#0", at: 1, reason: "scene", ids: ["m1"] }, { key: "m6#0", at: 2, reason: "scene", ids: ["m2"] }], events: [ev("m1", "m2#0", "Bram sold the boat."), ev("m2", "m6#0", "Bram bought it back.")] });
    expect(M.cleanState(readJson("meanwhile/state/c1.json"), "c1").events).toHaveLength(2);
    const child = fork("c1", "m4");
    expect(exists(`meanwhile/state/${child}.json`)).toBe(true);
    const st = M.cleanState(readJson(`meanwhile/state/${child}.json`), child);
    expect(st.events.map((e: any) => e.what)).toEqual(["Bram sold the boat."]);
    expect(st.cursor).toBe("m2#0");
  });

  it("item 2: the people keep their registry ids in a branch (the copied World DM state points at them)", () => {
    play("c1", { worldBookId: "world-c1" });
    const reg = readJson("registry/c1.json");
    expect(reg.entities.length).toBeGreaterThan(0);
    writeJson("lorebooks/world-c1.json", { id: "world-c1", name: "World", ownerChatId: "c1", settings: {}, entries: [] });
    writeJson("world/state/c1.json", { ...W.emptyState("c1"), lastKey: "m6#0", regIds: { n1: "p7" } });
    const child = fork("c1", "m4");
    expect(readJson(`world/state/${child}.json`).regIds).toEqual({ n1: "p7" });
    expect(exists(`registry/${child}.json`)).toBe(true);
    expect(readJson(`registry/${child}.json`).entities.map((e: any) => [e.id, e.name])).toEqual(reg.entities.map((e: any) => [e.id, e.name]));
  });

  it("item 2: the World DM of a branch does not know whom the story met after the branch message", () => {
    writeChat("c1", story(), { worldBookId: "world-c1" });
    writeJson("lorebooks/world-c1.json", { id: "world-c1", name: "World", ownerChatId: "c1", settings: {}, entries: [] });
    const person = (id: string, name: string) => ({ id, kind: "person", name, aliases: [], text: name + " lives here.", status: "active", at: 1 });
    const now = { ...W.emptyState("c1"), bookId: "world-c1", lastKey: "m6#0", nextId: 3, entities: [person("n1", "Maksym"), person("n2", "Oksana")] };
    const then = { ...now, lastKey: "m2#0", nextId: 2, entities: [person("n1", "Maksym")] };
    writeJson("world/state/c1.json", now);
    writeJson("world/snaps/c1.json", { v: 1, snaps: [{ upTo: "m6#0", at: 5, head: "m1", core: W.coreOf(then) }] });
    const child = fork("c1", "m4");
    // the way every World route opens a chat: the state brought in line with the chat's messages
    const st = readJson(`world/state/${child}.json`);
    W.reconcile(mockHost().host.fs, st, story().slice(0, 4));
    expect(st.entities.map((e: any) => e.name)).toEqual(["Maksym"]);
  });
});

describe("#693 item 3: an old message is edited or deleted", () => {
  const next = () => writeChat("c1", [...(engine("GET", "/chats/c1").json.messages as Msg[]), U("m7", "Good night."), A("m8", "Sleep well.")]);

  it("item 3: a typing error fixed in the first message keeps every later reading", () => {
    const was = play("c1");
    expect(engine("PATCH", "/chats/c1/messages/m1", { text: "Hello, I am the new gardener." }).json.message.text).toContain("Hello");
    next();
    const m = mockHost([reply({ minutes: 5 })]);
    expect(update(m, "c1").json.reread).toBeUndefined();
    const st = state("c1");
    expect(Object.keys(st.snapshots)).toEqual(expect.arrayContaining(["m2#0", "m4#0", "m6#0", "m8#0"]));
    expect(st.snapshots["m8#0"].base).toBe("m6#0");
    expect(st.snapshots["m8#0"].chars.Aria.stats.affection).toBe(was.snapshots["m6#0"].chars.Aria.stats.affection);
    expect(texts(view("c1").view.chars.Aria.said)).toEqual(["I will never lock the gate against you.", "Tomorrow I shall cook for you."]);
  });

  it("item 3: old history deleted from the top keeps the relationship", () => {
    const was = play("c1");
    expect(engine("DELETE", "/chats/c1/messages/m3", undefined, { scope: "above" }).json).toBeTruthy();
    expect((engine("GET", "/chats/c1").json.messages as Msg[]).map((x) => x.id)).not.toContain("m2");
    next();
    update(mockHost([reply({ minutes: 5 })]), "c1");
    const st = state("c1");
    expect(st.snapshots["m8#0"].base).toBe("m6#0");
    expect(st.snapshots["m8#0"].chars.Aria.stats).toEqual(was.snapshots["m6#0"].chars.Aria.stats);
  });
});

describe("#693 item 4: what a continued chat carried", () => {
  /** c2 continues c1 and has gone on for `age` turns since the carried notes and lies. */
  function carried() {
    writeChat("c1", story());
    writeChat("c2", [U("n1", "Another year."), A("n2", "So it is.")]);
    writeJson("litopys/links.json", { v: 1, links: { c2: { from: "c1", at: 1 } } });
    writeJson("dashboard/state/c2.json", {
      v: 2,
      chatId: "c2",
      inherited: { v: 1, from: "c1", title: "Chat c1", turn: 10, snap: { turn: 10, chars: { Aria: {} }, present: ["Aria"] } },
      snapshots: { "n2#0": { turn: 50, clock: { day: 9, time: null, place: null }, present: ["Aria"], chars: { Aria: {} } } },
      notebook: { Aria: [{ id: "n1", text: "The gardener once saved her brother from the river.", how: "saw", src: "inherit", fromChat: "c1", turn: 9, weight: "important" }] },
      said: { Bram: [{ id: "s1", text: "The mill burned down by itself.", kind: "lie", hidden: true, heardBy: ["Aria"], turn: 9, src: "inherit", fromChat: "c1", source: "chat" }] },
    });
  }
  const tick = () => {
    const m = mockHost();
    L.onTick({}, m.host);
  };

  it("item 4: an important carried note becomes a fact once it is too old for the Dashboard block", () => {
    carried();
    tick();
    expect(texts(readJson("litopys/chats/c2.json").facts)).toContain("The gardener once saved her brother from the river.");
  });

  it("item 4: a carried lie becomes a belief of the one who still believes it", () => {
    carried();
    tick();
    const st = readJson("litopys/chats/c2.json");
    const made = [...st.facts, ...st.proposals.flatMap((p: any) => p.facts || [])].filter((f: any) => f.type === "belief");
    expect(made.map((f: any) => [f.holder, f.text])).toEqual([["Aria", "The mill burned down by itself."]]);
  });
});

describe("#693 item 5: a pinned note", () => {
  const pinned = "The gardener keeps their word";
  /** How often the pinned note stands in the notes of the next reply, once it is older than the note age. */
  function told() {
    const st = play("c1");
    st.snapshots["m6#0"].turn = 60;
    writeJson("dashboard/state/c1.json", st);
    writeJson("dashboard/notes/c1.json", { v: 1, edits: { [st.notebook.Aria[0].id]: { tag: "pinned" } } });
    L.onTick({}, mockHost().host);
    const turn = { op: "send", chatId: "c1", speakerName: "Aria", targetId: "", userText: "Good evening." };
    const request = { sessionId: "c1", messages: [{ role: "system", content: "sys" }, { role: "user", content: "Good evening." }] };
    return [P, L].map((plugin) => JSON.stringify((plugin.llmRequest({ key: "reply", request, turn }, mockHost().host) || { messages: [] }).messages).split(pinned).length - 1);
  }

  it("item 5: a pinned note older than the note age goes out once, not in the Dashboard block and as a fact too", () => {
    const [dashboard, litopys] = told();
    expect(dashboard! + litopys!).toBe(1);
  });

  it("item 5 (guard, passes today): with the Dashboard block switched off the pinned note still goes out", () => {
    writeJson("dashboard/config.json", { autoSoul: false, injection: { enabled: false } });
    expect(told()).toEqual([0, 1]);
  });
});

describe("#693 item 6: the chat moves on while the sensor reads", () => {
  const start = () => writeChat("c1", story().slice(0, 2));
  const firstRead = () => reply({ place: "Hall", learned: [{ who: "Aria", text: "The newcomer is a gardener", how: "heard", from: "user", weight: "important" }] });

  it("item 6: messages sent while the sensor reads are read by the next call, not covered by the old answer", () => {
    start();
    const m = mockHost([firstRead()]);
    update(m, "c1", () => writeChat("c1", story().slice(0, 4)));
    expect(Object.keys(state("c1").snapshots)).toEqual(["m2#0"]);
    // the page asks again after the new reply
    m.push(reply({ place: "Garden" }));
    update(m, "c1");
    expect(m.requests).toHaveLength(2);
    expect(String(m.requests[1]!.req.messages[0].content)).toContain("Then I can trust you with the key.");
  });

  it("item 6: a swipe made while the sensor reads does not get the old swipe's answer", () => {
    start();
    const m = mockHost([firstRead()]);
    const [u, a] = story();
    const swiped = { ...a!, text: "Get out of my garden.", swipes: [a!.text, "Get out of my garden."], swipe: 1 };
    update(m, "c1", () => writeChat("c1", [u!, swiped]));
    expect(exists("dashboard/state/c1.json") ? Object.keys(state("c1").snapshots) : []).not.toContain("m2#1");
    m.push(reply({ place: "Garden" }));
    update(m, "c1");
    expect(m.requests).toHaveLength(2);
    expect(String(m.requests[1]!.req.messages[0].content)).toContain("Get out of my garden.");
  });
});

describe("#693 item 7: a deleted chat", () => {
  /** Every file the plugins keep under a chat's id (docs/DATA-FORMATS.md and each plugin's *_DIR). */
  const files = (id: string) => [
    `dashboard/state/${id}.json`, `dashboard/notes/${id}.json`, `dashboard/notice/${id}.json`, `dashboard/nudge/${id}.json`, `dashboard/fast/${id}.json`, `dashboard/rebase/${id}.json`,
    `dashboard/voices/${id}.json`, `dashboard/agent/${id}.json`,
    `agents/state/${id}/tracker.json`, `direction/state/${id}.json`, `meanwhile/state/${id}.json`, `registry/${id}.json`, `lore-known/${id}.json`,
    `fired-log/${id}.json`, `databank-trace/${id}.json`,
    `world/state/${id}.json`, `world/dice/${id}.json`, `world/snaps/${id}.json`,
    `litopys/chats/${id}.json`, `litopys/far/${id}.json`, `litopys/insert/${id}.json`, `litopys/fired/${id}.json`, `litopys/trace-ring/${id}.json`, `litopys/recall/${id}.json`, `litopys/embed-want/${id}.json`, `litopys/prompt-cut/${id}.json`,
    `.cache/litopys/vectors/${id}.json`, `.cache/litopys/recall-vectors/${id}.json`, `.cache/chat-scans/${id}.json`,
  ];
  const seed = (id: string) => {
    writeChat(id, story());
    for (const f of files(id)) writeJson(f, { v: 1, chatId: id });
  };
  const ticks = () => {
    for (let i = 0; i < 3; i++) for (const plugin of [P, L]) plugin.onTick({}, mockHost().host);
  };
  const left = (id: string) => files(id).filter(exists);

  it("item 7: deleting a chat leaves no file of it behind, and none of another chat's go", () => {
    seed("c1");
    seed("c2");
    engine("DELETE", "/chats/c1");
    ticks();
    expect(left("c1")).toEqual([]);
    for (const f of ["registry/c2.json", "dashboard/voices/c2.json", "agents/state/c2/tracker.json", "litopys/prompt-cut/c2.json"]) expect(exists(f)).toBe(true);
  });

  describe("files of chats deleted before (Settings > Data)", () => {
    const old = (id: string) => { for (const f of [...files(id), `agents/state/${id}`, `lorebooks/world-${id}.json`]) if (exists(f)) fs.utimesSync(abs(f), new Date(0), new Date(0)); };
    /** What the app did before 4.214.0: the transcript and the meta went, the rest stayed. */
    const goneOldWay = (id: string) => { seed(id); writeJson(`lorebooks/world-${id}.json`, { id: `world-${id}`, name: "World", entries: [], ownerChatId: id }); for (const f of fs.readdirSync(abs("chats"))) if (f.startsWith(id)) fs.rmSync(abs("chats/" + f), { recursive: true }); old(id); };
    const look = () => engine("GET", "/leftovers").json;
    const mine = (id: string) => files(id).filter((f) => !/litopys/.test(f) || /prompt-cut/.test(f));

    it("counts them, removes them for good and touches nothing of a living chat", () => {
      goneOldWay("c1");
      seed("c2");
      writeJson("lorebooks/world-c2.json", { id: "world-c2", name: "World", entries: [], ownerChatId: "c2" });
      writeJson("lorebooks/world-of-dragons.json", { id: "world-of-dragons", name: "Dragons", entries: [] });
      old("c2");
      const before = files("c2").map((f) => fs.readFileSync(abs(f), "utf8"));
      expect(look()).toMatchObject({ chats: 1, files: mine("c1").length + 1 });
      expect(look().bytes).toBeGreaterThan(0);
      expect(exists("registry/c1.json")).toBe(true); // looking removes nothing
      expect(engine("DELETE", "/leftovers").json).toEqual({ removed: mine("c1").length + 1, left: 0 });
      expect(mine("c1").filter(exists)).toEqual([]);
      expect(exists("agents/state/c1")).toBe(false);
      expect(exists("lorebooks/world-c1.json")).toBe(false);
      expect(files("c2").map((f) => fs.readFileSync(abs(f), "utf8"))).toEqual(before);
      expect(exists("lorebooks/world-c2.json") && exists("lorebooks/world-of-dragons.json") && exists("dashboard/config.json")).toBe(true);
      expect(look().files).toBe(0);
    });

    it("a chat with only its meta or only its messages is a living one, a fresh file waits, a world book in use stays", () => {
      seed("c1");
      seed("c2");
      old("c1");
      old("c2");
      fs.rmSync(abs("chats/c1.jsonl"));
      fs.rmSync(abs("chats/c2.meta.json"));
      expect(look().files).toBe(0);
      fs.rmSync(abs("chats/c2.jsonl"));
      writeJson("chats/c2.parts/index.json", {}); // a long chat's older parts
      expect(look().files).toBe(0);
      goneOldWay("c3");
      const n = look().files;
      fs.utimesSync(abs("registry/c3.json"), new Date(), new Date());
      expect(look().files).toBe(n - 1);
      writeJson("chats/c1.meta.json", { ...readJson("chats/c1.meta.json"), worldBookId: "world-c3" });
      expect(look().files).toBe(n - 2);
    });

    it("with no chats at all, or no chats folder, it offers nothing", () => {
      goneOldWay("c1");
      expect(look().files).toBe(0);
      fs.rmSync(abs("chats"), { recursive: true });
      expect(look().files).toBe(0);
      expect(engine("DELETE", "/leftovers").json).toEqual({ removed: 0, left: 0 });
      expect(exists("registry/c1.json")).toBe(true);
    });

    it("the page asks again until nothing is left, and stops when a call removes nothing", async () => {
      const { deleteLeftovers } = await import("../src/lib/leftovers");
      const answers = [{ removed: 1000, left: 500 }, { removed: 500, left: 0 }];
      expect(await deleteLeftovers(async () => answers.shift()!)).toEqual({ removed: 1500, left: 0 });
      expect(await deleteLeftovers(async () => ({ removed: 0, left: 3 }))).toEqual({ removed: 0, left: 3 });
    });
  });

  it("item 7: a character deleted with its chats leaves no file of those chats behind", () => {
    seed("c1");
    engine("DELETE", "/characters/aria");
    ticks();
    expect(left("c1")).toEqual([]);
  });
});

describe("#693: the edges", () => {
  const fork = (id: string, messageId: string) => engine("POST", `/chats/${id}/fork`, { messageId }).json.meta.id as string;

  it("a vow that made room for another comes back with a swipe, and one the user edited stays", () => {
    play("c1");
    const st = state("c1");
    st.said.Aria = Array.from({ length: 8 }, (_, i) => ({ id: "s" + (i + 20), text: "Old oath " + "abcdefgh"[i]!.repeat(7) + " number " + i, kind: "vow", turn: 1, src: "m2#0", source: "chat" }));
    st.snapshots["m6#0"].turn = 100;
    writeJson("dashboard/state/c1.json", st);
    writeJson("dashboard/notes/c1.json", { v: 1, edits: { s20: { text: "My own words of the oath" } } });
    const line = [...story(), U("m7", "And now?")];
    writeChat("c1", [...line, A("m8", "I will burn the harbour.")]);
    update(mockHost([reply({ said: [{ who: "Aria", text: "Touch the harbour and I will burn it.", kind: "threat", strength: 2 }] })]), "c1");
    const now = texts(view("c1").view.chars.Aria.said);
    expect(now).toHaveLength(8);
    expect(now).toContain("My own words of the oath");
    expect(now.join()).not.toContain("number 1");
    // another swipe says nothing of the kind
    writeChat("c1", [...line, { ...A("m8", "I will wait."), swipe: 1, swipes: ["I will burn the harbour.", "I will wait."] }]);
    update(mockHost([reply({})]), "c1");
    const back = texts(view("c1").view.chars.Aria.said);
    expect(back).toHaveLength(8);
    expect(back.join()).toContain("number 1");
    expect(back.join()).not.toContain("harbour");
  });

  it("an old message that now says something else is read anew, as before", () => {
    for (const [was, now] of [
      ["I kept my promise about the gate.", "I broke my word and left the gate wide open for the wolves."],
      ["I will give you 300 crowns for the old mill by the river.", "I will give you 800 crowns for the old mill by the river."],
      ["I will tell your father about the letter you hid.", "I will not tell your father about the letter you hid."],
    ]) expect([was, E.smallEdit(was, now)]).toEqual([was, false]);
    expect(E.smallEdit("Helo there.", "Hello there.")).toBe(true);
    play("c1");
    const m = mockHost([reply({ minutes: 5 })]);
    engine("PATCH", "/chats/c1/messages/m3", { text: "I broke my word and left the gate wide open for the wolves." });
    writeChat("c1", [...(engine("GET", "/chats/c1").json.messages as Msg[]), U("m7", "Good night."), A("m8", "Sleep well.")]);
    update(m, "c1");
    expect(state("c1").snapshots["m8#0"].base).toBe("m2#0");
  });

  it("an answer that comes after the one for a later message is dropped", () => {
    const msgs = story();
    writeChat("c1", msgs.slice(0, 2));
    const slow = mockHost([reply({ place: "Hall" })]);
    update(slow, "c1", () => {
      writeChat("c1", msgs.slice(0, 4));
      update(mockHost([reply({ place: "Garden" })]), "c1");
    });
    expect(Object.keys(state("c1").snapshots)).toEqual(["m4#0"]);
  });

  it("a note the earlier chat made a fact of is not a fact of the next chat too", () => {
    writeChat("c1", story());
    writeChat("c2", [U("n1", "Another year."), A("n2", "So it is.")]);
    writeJson("litopys/links.json", { v: 1, links: { c2: { from: "c1", at: 1 } } });
    writeJson("litopys/chats/c1.json", { ...L.emptyChat("c1"), migrated: true, fromNotes: ["n1"] });
    const note = (id: string, text: string) => ({ id, text, how: "saw", src: "inherit", fromChat: "c1", turn: 9, weight: "important" });
    writeJson("dashboard/state/c2.json", { v: 2, chatId: "c2", snapshots: { "n2#0": { turn: 50, present: ["Aria"], chars: { Aria: {} } } }, notebook: { Aria: [note("n1", "The gardener once saved her brother."), note("n2", "The well behind the chapel is dry.")] } });
    L.onTick({}, mockHost().host);
    expect(texts(readJson("litopys/chats/c2.json").facts)).toEqual(["The well behind the chapel is dry."]);
  });

  it("a branch does not tell the feed of off-screen news the same event twice", () => {
    writeChat("c1", story());
    writeJson("meanwhile/config.json", { v: 1, enabled: true });
    writeJson("meanwhile/state/c1.json", { ...M.emptyState("c1"), cursor: "m2#0", next: 2, passes: [{ key: "m2#0", at: 1, reason: "scene", ids: ["m1"] }], events: [{ id: "m1", who: ["p1"], what: "Bram sold the boat.", where: "", whereName: "", when: "", witnesses: [], visibility: "public", effects: [], status: "active", afterKey: "m2#0", at: 1 }] });
    const child = fork("c1", "m4");
    expect(exists(`meanwhile/state/${child}.json`)).toBe(true);
    M.writeFeed(mockHost().host.fs);
    expect(readJson(M.FEED_FILE).items).toHaveLength(1);
  });

  it("a branch of a chat without a Dashboard is a plain branch", () => {
    writeChat("c1", story());
    const child = fork("c1", "m4");
    for (const f of [`dashboard/state/${child}.json`, `registry/${child}.json`, `meanwhile/state/${child}.json`, "litopys/links.json"]) expect(exists(f)).toBe(false);
  });

  it("a character or a group deleted takes the chats' own world books, and nobody else's", () => {
    for (const [id, book, owner] of [["c1", "world-c1", "c1"], ["c2", "shared", "other"]] as const) {
      writeChat(id, story(), { worldBookId: book });
      writeJson(`lorebooks/${book}.json`, { id: book, name: book, ownerChatId: owner, entries: [] });
    }
    engine("DELETE", "/characters/aria");
    expect(exists("chats/c1.meta.json")).toBe(false);
    expect(exists("lorebooks/world-c1.json")).toBe(false);
    expect(exists("lorebooks/shared.json")).toBe(true);
  });

  it("history deleted from the top is carried on from: a swipe, an unread message and a branch keep the relationship, the notes and the vows", () => {
    const was = play("c1").snapshots["m6#0"];
    writeChat("c1", [...story(), U("m7", "And now?")]);
    // the newest message is all that stays, and no reading of its own stands on it
    engine("DELETE", "/chats/c1/messages/m7", undefined, { scope: "above" });
    const child = fork("c1", "m7");
    for (const id of ["c1", child]) {
      const line = [...(engine("GET", `/chats/${id}`).json.messages as Msg[])];
      expect(line.map((m) => m.id)).toEqual(["m7"]);
      writeChat(id, [...line, A("m8", "Well.")]);
      update(mockHost([reply({ minutes: 5 })]), id);
      writeChat(id, [...line, { ...A("m8", "Better."), swipe: 1, swipes: ["Well.", "Better."] }]);
      update(mockHost([reply({ minutes: 5 })]), id);
      const st = state(id);
      expect(st.trimmed).toBeUndefined();
      for (const key of ["m8#0", "m8#1"]) expect(st.snapshots[key].chars.Aria.stats).toEqual(was.chars.Aria.stats);
      expect(st.snapshots["m8#1"].turn).toBe(was.turn + 1);
      const v = view(id).view;
      expect(texts(v.chars.Aria.said)).toEqual(["I will never lock the gate against you.", "Tomorrow I shall cook for you."]);
      expect(texts(v.chars.Aria.notebook).sort()).toEqual(["The gardener grows roses behind the mill", "The gardener keeps their word"]);
      expect(texts(v.threads)).toEqual(["Who has the second key?"]);
      // it is the chat's own story, no other chat's
      expect(view(id).inherit ?? null).toBeNull();
    }
  });

  it("deleting from the top twice before the Dashboard reads anything keeps it too", () => {
    const was = play("c1").snapshots["m6#0"];
    writeChat("c1", [...story(), U("m7", "And now?"), U("m7b", "Hm?")]);
    engine("DELETE", "/chats/c1/messages/m6", undefined, { scope: "above" });
    engine("DELETE", "/chats/c1/messages/m7b", undefined, { scope: "above" });
    writeChat("c1", [U("m7b", "Hm?"), A("m8", "Well.")]);
    update(mockHost([reply({ minutes: 5 })]), "c1");
    expect(state("c1").snapshots["m8#0"].chars.Aria.stats).toEqual(was.chars.Aria.stats);
    expect(texts(view("c1").view.chars.Aria.said)).toHaveLength(2);
  });

  it("only a mended typing error is a small edit", () => {
    const same = [["I recieved your letter.", "I received your letter."], ["we went home,she slept", "We went home, she slept."], ["\u041f\u0440\u0438\u0432\u0456\u0442, \u044f \u043d\u043e\u0432\u0438\u0439 \u0441\u0430\u0434\u0456\u0432\u043d\u0438\u043a.", "\u041f\u0440\u0438\u0432\u0456\u0442, \u044f \u043d\u043e\u0432\u0438\u0439 \u0441\u0430\u0434\u043e\u0432\u043d\u0438\u043a."]];
    const other = [["Anna killed Maria at the old mill by the river.", "Maria killed Anna at the old mill by the river."], ["Kiss me", "Kill me"], ["I trust him with the key.", "I trust her with the key."], ["Meet me at six by the gate.", "Meet me at ten by the gate."], ["She is willing to go.", "She is unwilling to go."], ["\u0412\u043e\u043d\u0430 \u0437\u0433\u043e\u0434\u043d\u0430 \u0439\u0442\u0438.", "\u0412\u043e\u043d\u0430 \u043d\u0435\u0437\u0433\u043e\u0434\u043d\u0430 \u0439\u0442\u0438."], ["\u042f \u043b\u044e\u0431\u043b\u044e \u0442\u0435\u0431\u0435.", "\u042f \u0433\u0443\u0431\u043b\u044e \u0442\u0435\u0431\u0435."], ["The rain fell all night on the roof.", "The rain fell all night on the roof. She stabbed him."]];
    for (const [a, b] of same) expect([a, E.smallEdit(a!, b!)]).toEqual([a, true]);
    for (const [a, b] of other) expect([a, E.smallEdit(a!, b!)]).toEqual([a, false]);
  });

  it("a quest the user closed after the branch message is open in the branch", () => {
    play("c1");
    const id = view("c1").view.threads[0].id;
    expect(drive(mockHost(), { method: "POST", path: "/dashboard/notes", body: { chatId: "c1", op: "thread-edit", id, status: "resolved" } }).status).toBe(200);
    expect(view("c1").view.threads.filter((t: any) => t.status === "open")).toHaveLength(0);
    const child = fork("c1", "m4");
    expect(texts(view(child).view.threads.filter((t: any) => t.status === "open"))).toEqual(["Who has the second key?"]);
  });

  it("a vow said again after it made room counts again", () => {
    play("c1");
    const st = state("c1");
    st.said.Aria = Array.from({ length: 9 }, (_, i) => ({ id: "s" + (i + 20), text: "Old oath " + "abcdefghi"[i]!.repeat(7) + " number " + i, kind: "vow", turn: 1, src: "m2#0", source: "chat", ...(i === 0 ? { outBy: "m4#0" } : {}) }));
    st.snapshots["m6#0"].turn = 100;
    writeJson("dashboard/state/c1.json", st);
    writeChat("c1", [...story(), U("m7", "And now?"), A("m8", "Old oath once more.")]);
    update(mockHost([reply({ said: [{ who: "Aria", text: "Old oath aaaaaaa number 0", kind: "vow", strength: 2 }] })]), "c1");
    expect(texts(view("c1").view.chars.Aria.said)).toContain("Old oath aaaaaaa number 0");
  });

  it("a carried note the earlier chat's record tells already is no second fact", () => {
    writeChat("c1", story());
    writeChat("c2", [U("n1", "Another year."), A("n2", "So it is.")]);
    writeJson("litopys/links.json", { v: 1, links: { c2: { from: "c1", at: 1 } } });
    writeJson("litopys/chats/c1.json", { ...L.emptyChat("c1"), migrated: true, facts: [{ id: "f1", text: "The gardener once saved her brother.", subject: "world", knownBy: "all", type: "event", weight: "important", status: "active", origin: "user", src: { from: null, to: null }, at: 1, updatedAt: 1 }], counters: { chapter: 0, fact: 1, proposal: 0, arc: 0, habit: 0, turn: 0 } });
    writeJson("dashboard/state/c2.json", { v: 2, chatId: "c2", snapshots: { "n2#0": { turn: 50, present: ["Aria"], chars: { Aria: {} } } }, notebook: { Aria: [{ id: "n1", text: "The gardener once saved her brother.", how: "saw", src: "inherit", fromChat: "c1", turn: 9, weight: "important" }] } });
    L.onTick({}, mockHost().host);
    expect(exists("litopys/chats/c2.json") ? texts(readJson("litopys/chats/c2.json").facts) : []).toEqual([]);
  });
});

describe("#693 with the locks of #706", () => {
  const post = (path: string, body: Record<string, unknown>) => drive(mockHost(), { method: "POST", path, body });
  const dress = { see: [{ text: "red dress", slot: "full" }] };
  function dressed() {
    const all = story();
    const m = mockHost([reply({ place: "Hall", chars: { Aria: { outfit: dress } } }), reply({ place: "Garden" }), reply({ place: "Kitchen" })]);
    for (const n of [2, 4, 6]) {
      writeChat("c1", all.slice(0, n));
      expect(update(m, "c1").json.ok).toBe(true);
    }
    return m;
  }
  const items = (id: string, key: string) => state(id).snapshots[key].chars.Aria.items || [];

  it("a place locked after the branch message does not hold the branch, one that is the same place does", () => {
    dressed();
    expect(post("/dashboard/clock", { chatId: "c1", placeLock: true }).json.ok).toBe(true);
    const at = (m: string) => state(engine("POST", "/chats/c1/fork", { messageId: m }).json.meta.id).placeLock;
    expect(at("m2")).toBeUndefined();
    expect(at("m6")).toEqual({ place: "Kitchen" });
  });

  it("after history is deleted from the top a garment unlocked by hand stays unlocked through a swipe", () => {
    const m = dressed();
    const id = items("c1", "m6#0")[0].id;
    expect(post("/dashboard/notes", { chatId: "c1", op: "item-lock", name: "Aria", id, lock: true }).json.ok).toBe(true);
    engine("DELETE", "/chats/c1/messages/m5", undefined, { scope: "above" });
    expect(post("/dashboard/notes", { chatId: "c1", op: "item-lock", name: "Aria", id, lock: false }).json.ok).toBe(true);
    expect(JSON.stringify(state("c1").inherited.snap)).not.toContain('"lock":true');
    const line = engine("GET", "/chats/c1").json.messages as Msg[];
    writeChat("c1", [line[0]!, { ...line[1]!, swipe: 1, swipes: ["Nobody ever did that for me.", "She sits down."], text: "She sits down." }]);
    m.push(reply({ place: "Kitchen" }));
    update(m, "c1");
    expect(items("c1", "m6#1").map((i: any) => [i.text, i.lock])).toEqual([["red dress", undefined]]);
  });

  it("the locks can be taken off when every message the Dashboard read is deleted", () => {
    dressed();
    const id = items("c1", "m6#0")[0].id;
    post("/dashboard/notes", { chatId: "c1", op: "item-lock", name: "Aria", id, lock: true });
    post("/dashboard/clock", { chatId: "c1", placeLock: true });
    writeChat("c1", [...story(), U("m7", "And now?")]);
    engine("DELETE", "/chats/c1/messages/m7", undefined, { scope: "above" });
    expect(post("/dashboard/clock", { chatId: "c1", placeLock: false }).json.ok).toBe(true);
    expect(post("/dashboard/notes", { chatId: "c1", op: "item-lock", name: "Aria", id, lock: false }).json.ok).toBe(true);
    expect(state("c1").placeLock).toBeUndefined();
    expect(JSON.stringify(state("c1").inherited.snap)).not.toContain('"lock":true');
  });
});
