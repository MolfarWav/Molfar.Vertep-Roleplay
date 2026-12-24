/**
 * The first reply knows how things stand: before the Dashboard has read anything, the insert says what the cards themselves state
 * (the bond a soul starts with, the pairs), by code. It says nothing of the scene, saves nothing, and leaves once the sensor has read.
 */
import { describe, expect, it } from "bun:test";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

type Files = Record<string, string>;
const J = JSON.stringify;
function hostOf(files: Files) {
  const writes: string[] = [];
  return {
    writes,
    fs: {
      read: (p: string) => { if (!(p in files)) throw new Error("ENOENT " + p); return files[p]!; },
      write: (p: string, t: string) => { writes.push(p); files[p] = t; },
      list: (dir = "") => [...new Set(Object.keys(files).filter((p) => p.startsWith(dir + "/")).map((p) => p.slice(dir.length + 1).split("/")[0]!))],
      remove: (p: string) => { delete files[p]; },
    },
    llm: { request: () => {}, results: {}, embed: () => {}, embedResults: {} },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    net: { request: () => {}, results: {} },
    log: (x: string) => { throw new Error("logged: " + x); },
  };
}
const row = (id: string, role: string, text: string, more: Record<string, unknown> = {}) => J({ id, role, name: role === "user" ? "Kai" : "Anna", ...(role === "char" ? { charId: "anna" } : {}), text, swipe: 0, ...more });
const GREET = row("g", "char", "The tea house is quiet.", { greeting: true });
const pair = (from: string, to: string, role: string, more = {}) => ({ from, to, role, ties: [], ...more });
const soul = (name: string, start: Record<string, number>, more = {}) => ({ molfar_soul: { v: 1, characters: { [name]: { class: "neutral", start, ...more } } } });
const card = (name: string, extensions: Record<string, unknown> = {}) => J({ spec: "chara_card_v2", name, description: "x", extensions });

const ANNA = card("Anna", { ...soul("Anna", { trust: 18, affection: 16, attraction: 0, respect: 10 }, { familiarity: 85 }), molfar_relations: { pairs: [pair("Anna", "Bob", "brother", { rung: 5 })] } });
const BOB = card("Bob", soul("Bob", { trust: -18, respect: -12 }));
const files = (o: { meta?: Record<string, unknown>; rows?: string[]; group?: Record<string, unknown> | null; more?: Files } = {}): Files => ({
  "chats/c1.meta.json": J({ id: "c1", userName: "Kai", ...(o.group === null ? { characterId: "anna" } : { groupId: "g1" }), ...o.meta }),
  "chats/c1.jsonl": (o.rows ?? [GREET, row("u1", "user", "Hello.")]).join("\n") + "\n",
  "groups/g1.json": J({ id: "g1", name: "G", memberIds: ["anna", "bob"], mode: "natural", generationMode: "swap", ...o.group }),
  "characters/anna/card.json": ANNA,
  "characters/bob/card.json": BOB,
  ...o.more,
});
const CFG = { injection: {}, bond: { inject: true } };
const insert = (f: Files, turn: Record<string, unknown> = {}, cfg: unknown = CFG) => P.buildInsert(hostOf(f).fs, "c1", { op: "send", speakerName: "Anna", targetId: "", userText: "Hello.", ...turn }, cfg);

describe("the first reply of a chat", () => {
  it("knows the speaker's bond and the pair the card states, and claims nothing about the scene", () => {
    const got = insert(files());
    expect(got.start).toBe(true);
    expect(got.text).toContain("Anna toward Kai: ");
    expect(got.text).toMatch(/How they stand to each other: Anna to Bob: [^;]*close/);
    expect(got.text).toContain("has been close to Kai for years");
    expect(got.text).not.toMatch(/Present:|Mood|\d/);
    expect(got.text).not.toContain("Bob toward Kai");
  });

  it("the other member's feelings go only to their own reply", () => {
    const got = insert(files(), { speakerName: "Bob" });
    expect(got.text).toContain("Bob toward Kai: ");
    expect(got.text).not.toContain("Anna toward Kai");
  });

  it("a group that cannot say who speaks gets nothing; a narrator group gets the people the opening is about", () => {
    expect(insert(files(), { speakerName: "" })).toBe(null);
    const narrated = files({ group: { generationMode: "narrator" }, rows: [row("g", "char", "Anna sweeps the floor.", { greeting: true })] });
    const got = insert(narrated, { speakerName: "G", userText: "I look for Bob." });
    expect(got.text).toContain("Anna toward Kai: ");
    expect(got.text).toContain("Bob toward Kai: ");
  });

  it("a chat with one character works the same way", () => {
    const got = insert(files({ group: null }));
    expect(got.text).toContain("Anna toward Kai: ");
    expect(got.text).not.toContain("How they stand");
  });

  it("the bond words follow their switch", () => {
    const warm = { "characters/anna/card.json": card("Anna", soul("Anna", { trust: 20, comfort: 20, affection: 20, attraction: 20, respect: 20 }, { familiarity: 60 })) };
    const words = P.bondWords(P.constellationOf({ trust: 20, comfort: 20, affection: 20, attraction: 20, respect: 20 }, "neutral").id, 60).split("{user}").join("Kai") as string;
    const on = insert(files({ more: warm })).text as string;
    const off = insert(files({ more: warm }), {}, { injection: {}, bond: { inject: false } }).text as string;
    expect(words).not.toBe("");
    expect(on).toContain("Anna toward Kai: " + words);
    expect(off).not.toContain(words);
    expect(off).toContain("Anna toward Kai: ");
  });

  it("cards that say nothing add nothing", () => {
    const plain = { "characters/anna/card.json": card("Anna"), "characters/bob/card.json": card("Bob") };
    expect(insert(files({ more: plain }))).toBe(null);
  });
});

describe("when it stops", () => {
  const replies = (n: number) => [GREET, ...Array.from({ length: n }, (_, i) => [row("u" + i, "user", "And?"), row("r" + i, "char", "So.")]).flat(), row("ux", "user", "Hello.")];
  it("a story past its start is not told how it began; a swipe of the first reply still is", () => {
    expect(insert(files({ rows: replies(2) }))?.start).toBe(true);
    expect(insert(files({ rows: replies(3) }))).toBe(null);
    expect(insert(files({ rows: replies(3).slice(0, -1) }), { op: "swipe", targetId: "r0" })?.start).toBe(true);
  });
  it("a chat that continues another one is not: its cards are older than its story", () => {
    expect(insert(files({ more: { "litopys/links.json": J({ links: { c1: { from: "c0" } } }) } }))).toBe(null);
  });
  it("what the Dashboard has read wins", () => {
    const more = { "dashboard/state/c1.json": J({ v: 1, chatId: "c1", snapshots: { "g#0": { turn: 1, at: 1, present: ["Anna"], chars: { Anna: { cls: "neutral", stats: { trust: -40 }, pulse: { excitement: 12, arousal: 9 }, mood: "angry" } }, events: [], edges: [], threads: [] } } }) };
    const got = insert(files({ more }));
    expect(got.start).toBeUndefined();
    expect(got.text).toContain("How Anna is right now");
  });
});

describe("in the request", () => {
  const ask = (f: Files) => {
    const h = hostOf(f);
    const out = P.llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "user", content: "Hello." }] }, turn: { op: "send", speakerName: "Anna" } }, h);
    return { out, writes: h.writes };
  };
  it("goes in above the player's line, named in the prompt view, and writes no state", () => {
    const { out, writes } = ask(files());
    expect(out.messages.at(-1).content).toBe("Hello.");
    expect(out.messages[0].content).toContain("Anna toward Kai: ");
    expect(out.promptSources.parts[0].label).toBe("Relationship dashboard");
    // only the copy of what was sent, kept for the reply (#706)
    expect(writes).toEqual(["dashboard/sent/c1.json"]);
  });
  it("follows the Dashboard's own switches", () => {
    expect(ask(files({ more: { "dashboard/config.json": J({ injection: { enabled: false } }) } })).out).toBe(null);
    expect(ask(files({ meta: { promptBoard: { off: ["plugin:relations"] } } })).out).toBe(null);
  });
  it("Settings shows it as the next reply would get it", () => {
    const r = P.handleRoute({ method: "GET", path: "/dashboard/preview", query: { chatId: "c1", speaker: "Anna" } }, hostOf(files()));
    expect(r.json.insert.text).toContain("Anna toward Kai: ");
  });
});
