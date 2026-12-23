/**
 * The player's word is read last: what World, Direction and the agents add to a reply goes above a [[stage direction]] and a
 * regenerate hint, and what the story brings on its own (an event, a person, a rule's note) waits for a directed reply to pass,
 * for three directed replies in a row at most. An empty send does not use a spent direction again.
 */
import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import * as world from "../plugins/world/plugin.js";
// @ts-expect-error plain JS plugin
import * as direction from "../plugins/direction/plugin.js";
// @ts-expect-error plain JS plugin
import * as agents from "../plugins/agents/plugin.js";
import { eventLineKey } from "../src/components/world/world-summaries";

const eng = (await import(new URL("../plugins/engine/plugin.js", import.meta.url).href)) as {
  stageDirectionsBlock: (d: string[], role: string) => string;
  personaReminder: (name: string) => string;
  handleRoute: Function;
};

type Msg = { role: string; content: string };
type Files = Record<string, string>;
const CHAT = "c1";
function hostOf(files: Files) {
  return {
    fs: {
      read: (p: string) => {
        if (!(p in files)) throw new Error("ENOENT " + p);
        return files[p]!;
      },
      write: (p: string, t: string) => void (files[p] = t),
      list: (dir = "") => [...new Set(Object.keys(files).filter((p) => p.startsWith(dir + "/")).map((p) => p.slice(dir.length + 1).split("/")[0]!))],
      remove: (p: string) => void delete files[p],
    },
    llm: { request: () => {}, results: {} as Record<string, unknown>, embed: () => {}, embedResults: {} },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    net: { request: () => {}, results: {} },
    log: (x: string) => { throw new Error("logged: " + x); },
  };
}
const DIR = "A quiet scene. Nobody interrupts.";
const HINT = "[Direction for this reply only: shorter]";
const row = (id: string, role: string, text: string, more: Record<string, unknown> = {}) => ({ id, role, name: role === "user" ? "Kai" : "Anna", ...(role === "char" ? { charId: "anna" } : {}), text, swipe: 0, ...more });
const lines = (rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
/** The end of a request the way the engine plugin builds it: the player's words, the persona reminder, then their direction and hint. */
const tail = (o: { dir?: string; role?: string; hint?: boolean; squash?: boolean } = {}): Msg[] => {
  const out: Msg[] = [{ role: "assistant", content: "She pours tea." }, { role: "user", content: "I sit down." }];
  const sys: Msg[] = [{ role: "system", content: eng.personaReminder("Kai") }];
  if (o.dir) (o.role === "user" ? out : sys).push({ role: o.role ?? "system", content: eng.stageDirectionsBlock([o.dir], o.role ?? "system") });
  if (o.hint) sys.push({ role: "system", content: HINT });
  return [...out, ...(o.squash ? [{ role: "system", content: sys.map((m) => m.content).join("\n") }] : sys)];
};
const flat = (ms: Msg[]) => ms.map((m) => m.content).join("\n~\n");
const reqOf = (messages: Msg[], op = "send") => ({ key: "reply", request: { sessionId: CHAT, messages }, turn: { op, speakerName: "Anna" } });

const STORY = [row("g", "char", "Hello.", { greeting: true }), row("u1", "user", "Hi."), row("r1", "char", "She pours tea.")];
const EVENT = "A messenger bursts in with news of a fire.";
function worldFiles(rows: unknown[] = STORY, event: Record<string, unknown> | null = {}, settings: Record<string, unknown> = {}): Files {
  return {
    ["chats/" + CHAT + ".meta.json"]: JSON.stringify({ id: CHAT, characterId: "anna", title: "T" }),
    ["chats/" + CHAT + ".jsonl"]: lines(rows),
    "characters/anna/card.json": JSON.stringify({ name: "Anna", description: "Runs a tea house." }),
    ["world/state/" + CHAT + ".json"]: JSON.stringify({
      chatId: CHAT, settings: { level: "director", insert: true, leadUp: "off", ...settings },
      ...(event ? { event: { text: EVENT, hard: true, sent: 0, retried: false, ...event } } : {}),
    }),
  };
}
const worldState = (files: Files) => JSON.parse(files["world/state/" + CHAT + ".json"]!);
const runWorld = (files: Files, messages: Msg[], op = "send") => world.llmRequest(reqOf(messages, op), hostOf(files)) as { messages: Msg[]; promptSources: { parts: { label: string }[] } } | null;

describe("what a plugin adds goes above the player's word", () => {
  it("nothing directed: the event is the last thing, as before", () => {
    const out = runWorld(worldFiles(), tail())!;
    expect(out.messages.at(-1)!.content).toContain(EVENT);
  });

  it("a regenerate hint stays last, and the event still comes with that reply", () => {
    const files = worldFiles([...STORY, row("u2", "user", "I sit down."), row("r2", "char", "Old try.")]);
    const out = runWorld(files, tail({ hint: true }), "swipe")!;
    expect(out.messages.at(-1)!.content).toBe(HINT);
    expect(flat(out.messages)).toContain(EVENT);
    expect(worldState(files).event.sent).toBe(1);
  });

  it("system messages squashed into one: the text goes between the notes", () => {
    const out = runWorld(worldFiles([...STORY, row("u2", "user", "I sit down."), row("r2", "char", "Old try.")]), tail({ hint: true, squash: true }), "swipe")!;
    const last = out.messages.at(-1)!.content;
    expect(last.endsWith(HINT)).toBe(true);
    expect(last.indexOf(EVENT)).toBeGreaterThan(last.indexOf("no character has read"));
    expect(last.indexOf(EVENT)).toBeLessThan(last.indexOf(HINT));
    expect(out.messages).toHaveLength(tail({ hint: true, squash: true }).length);
  });

  it("the same words in an older message do not count: only what follows the last reply", () => {
    const old: Msg[] = [{ role: "user", content: HINT }, ...tail()];
    const out = runWorld(worldFiles(), old)!;
    expect(out.messages[0]!.content).toBe(HINT);
    expect(out.messages.at(-1)!.content).toContain(EVENT);
  });

  it("an agent's hint goes above it too", () => {
    const files: Files = {
      ["chats/" + CHAT + ".meta.json"]: JSON.stringify({ id: CHAT, characterId: "anna", agents: { v: 1, own: [{ agent: "a1", on: true }] } }),
      ["chats/" + CHAT + ".jsonl"]: lines(STORY),
      "characters/anna/card.json": JSON.stringify({ name: "Anna" }),
      "agents/a1/manifest.json": JSON.stringify({ formatVersion: 1, id: "a1", version: "1.0.0", name: "A" }),
      ["agents/inserts/" + CHAT + ".json"]: JSON.stringify({ items: [{ agent: "a1", label: "Pace", text: "Slow down a little." }] }),
    };
    const out = agents.llmRequest(reqOf(tail({ dir: DIR }), "next"), hostOf(files)) as { messages: Msg[] };
    expect(out.messages.at(-1)!.content).toContain(DIR);
    expect(flat(out.messages)).toContain("Slow down a little.");
  });
});

describe("the story's own events wait for a directed reply", () => {
  for (const role of ["system", "user"]) {
    it("World holds the event, says why, and brings it with the next reply (" + role + " wording)", () => {
      const files = worldFiles();
      const out = runWorld(files, tail({ dir: DIR, role }));
      expect(out ? flat(out.messages) : "").not.toContain(EVENT);
      expect(worldState(files).event).toMatchObject({ sent: 0, waited: "player" });
      const view = (world.handleRoute({ method: "GET", path: "/world/state", query: { chatId: CHAT } }, hostOf(files)) as { json: Record<string, unknown> }).json;
      expect(view.eventWaited).toBe(true);

      files["chats/" + CHAT + ".jsonl"] = lines([...STORY, row("u2", "user", "I sit down.", { directions: [DIR] }), row("r2", "char", "A quiet evening.")]);
      const next = runWorld(files, tail())!;
      expect(next.messages.at(-1)!.content).toContain(EVENT);
      expect(worldState(files).event.sent).toBe(1);
    });
  }

  it("a swipe of a directed reply holds it too", () => {
    const files = worldFiles([...STORY, row("u2", "user", "I sit down.", { directions: [DIR] }), row("r2", "char", "A quiet evening.")]);
    const out = runWorld(files, tail({ dir: DIR }), "swipe");
    expect(out ? flat(out.messages) : "").not.toContain(EVENT);
  });

  it("a player who directs every message: after three such replies the event comes, above the direction", () => {
    const rows: unknown[] = [...STORY];
    for (let i = 2; i <= 4; i++) {
      const files = worldFiles(rows);
      const out = runWorld(files, tail({ dir: DIR }));
      expect(out ? flat(out.messages) : "").not.toContain(EVENT);
      rows.push(row("u" + i, "user", "On.", { directions: [DIR] }), row("r" + i, "char", "So it goes."));
    }
    const out = runWorld(worldFiles(rows), tail({ dir: DIR }))!;
    expect(flat(out.messages)).toContain(EVENT);
    expect(out.messages.at(-1)!.content).toContain(DIR);
  });

  it("the dice stay (they answer the player); the world breaking in waits and the log says so", () => {
    const files = worldFiles(STORY, null, { dice: "flavour", diceChance: 100, diceLife: 100 });
    const out = runWorld(files, tail({ dir: DIR }))!;
    expect(out.promptSources.parts.map((p) => p.label)).toEqual(["Dice"]);
    expect(out.messages.at(-1)!.content).toContain(DIR);
    const rolls = JSON.parse(files["world/dice/" + CHAT + ".json"]!).rolls as { kind?: string; held?: string; inserted: boolean }[];
    expect(rolls.find((r) => r.kind === "life")).toMatchObject({ held: "player", inserted: false });
  });

  it("the panel's line about a waiting event", () => {
    expect(eventLineKey({ eventStage: "seed" })).toBe("world.eventSeed");
    expect(eventLineKey({ eventStage: "land" })).toBe("world.eventLand");
    expect(eventLineKey({})).toBe("world.eventWaiting");
    expect(eventLineKey({ eventStage: "land", eventWaited: true })).toBe("world.eventWaited");
  });
});

describe("Direction", () => {
  const files = (): Files => ({
    ["chats/" + CHAT + ".meta.json"]: JSON.stringify({ id: CHAT, groupId: "g1" }),
    ["chats/" + CHAT + ".jsonl"]: lines(STORY),
    "groups/g1.json": JSON.stringify({ id: "g1", memberIds: ["anna", "bob"], generationMode: "narrator" }),
    "characters/anna/card.json": JSON.stringify({ name: "Anna" }),
    "characters/bob/card.json": JSON.stringify({ name: "Bob" }),
    ["direction/state/" + CHAT + ".json"]: JSON.stringify({
      v: 1, chatId: CHAT, on: true, rules: { set: "romcom", on: true, edits: {} },
      next: { id: "f1", rule: "interrupted", kind: "interrupt", who: ["bob"], after: "r1#0", at: 1 },
      fires: [{ id: "f1", rule: "interrupted", kind: "interrupt", after: "r1#0", n: 1, who: ["bob"], result: null, carrier: "" }],
    }),
  });
  const run = (f: Files, messages: Msg[]) => direction.llmRequest(reqOf(messages), hostOf(f)) as { messages: Msg[] } | null;

  it("a rule's note yields to the player's direction, and the log names the player", () => {
    const plain = files();
    expect(flat(run(plain, tail())!.messages)).toContain("Bob");
    const f = files();
    expect(run(f, tail({ dir: DIR }))).toBe(null);
    const log = JSON.parse(f["direction/state/" + CHAT + ".json"]!).log as { result?: string; by?: string }[];
    expect(log.at(-1)).toMatchObject({ result: "yielded", by: "player" });
  });

  it("the lock is the player's own setting: it goes with the reply, above the direction", () => {
    const f = files();
    const st = JSON.parse(f["direction/state/" + CHAT + ".json"]!);
    f["direction/state/" + CHAT + ".json"] = JSON.stringify({ ...st, next: null, lock: { ids: ["anna"], at: 1 } });
    const out = run(f, tail({ dir: DIR }))!;
    expect(out.messages.at(-1)!.content).toContain(DIR);
    expect(flat(out.messages)).toMatch(/only Anna/i);
  });
});

describe("one block in three plugins", () => {
  const src = (p: string) => fs.readFileSync(new URL("../plugins/" + p + "/plugin.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const cut = (s: string, a: string, b: string) => s.slice(s.indexOf(a), s.indexOf(b) + b.length);
  it("the copies are equal", () => {
    const block = (p: string) => cut(src(p), "// ---------- the player's word is read last ----------", "// ---------- end of the player's word ----------");
    expect(block("world").length).toBeGreaterThan(500);
    expect(block("direction")).toBe(block("world"));
    expect(block("agents")).toBe(block("world"));
    const wait = (p: string) => cut(src(p), "/** Replies in a row a player may direct", "return run < DIRECTED_WAIT;\n}");
    expect(wait("world").length).toBeGreaterThan(300);
    expect(wait("direction")).toBe(wait("world"));
  });
  it("the marks are the engine plugin's own words", () => {
    const mark = /(^|\n)(Stage directions for this reply \(out of character|\[Stage directions, an out-of-character instruction)/;
    expect(eng.stageDirectionsBlock(["x"], "system")).toMatch(mark);
    expect(eng.stageDirectionsBlock(["x"], "user")).toMatch(mark);
    expect(src("engine")).toContain('"[Direction for this reply only: " + hint + "]"');
  });
});

describe("a direction is for one reply", () => {
  const files = (rows: unknown[]): Files => ({
    ["chats/" + CHAT + ".meta.json"]: JSON.stringify({ id: CHAT, characterId: "anna", presetId: "default" }),
    ["chats/" + CHAT + ".jsonl"]: lines(rows),
    "characters/anna/card.json": JSON.stringify({ spec: "chara_card_v2", name: "Anna", description: "Runs a tea house.", first_mes: "Hi." }),
    "presets/default.json": JSON.stringify({ id: "default", name: "Default", prompts: [], prompt_order: [] }),
    "settings.json": JSON.stringify({ model: "m" }),
  });
  /** The request an op stages, on a host that records it. */
  const asked = (rows: unknown[], op: string, body: unknown): string => {
    let got = "";
    const h = { ...hostOf(files(rows)), log: () => {} };
    h.llm.request = ((_k: string, r: { messages: Msg[] }) => { got = flat(r.messages); }) as never;
    eng.handleRoute({ method: "POST", path: `/chats/${CHAT}/${op}`, query: {}, body }, h);
    return got;
  };
  const skip = "Time skip: 3 days.";
  const jumped = [...STORY, row("u2", "user", "", { directions: [skip] }), row("r2", "char", "Three days later she closes the shop.")];

  it("an empty send after the reply does not jump again; the reply's own swipe does", () => {
    expect(asked(STORY, "send", { text: "[[" + skip + "]]" })).toContain(skip);
    expect(asked(jumped, "send", { text: "" })).not.toContain(skip);
    expect(asked(jumped, "swipe", { dir: 1 })).toContain(skip);
  });
});
