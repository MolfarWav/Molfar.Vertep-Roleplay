/**
 * "How they changed" on a card that sends a Summary (Molfar.Vertep#678): the story's copy of the prose says the block's text where the
 * replaced sentence stood. The card and every other story keep the original, and a sentence the request does not have never loses its block.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyProfile, compileProfile, normalizeProfile } from "../src/lib/profile";

const plugin = (await import(new URL("../plugins/agents/plugin.js", import.meta.url).href)) as typeof import("../plugins/agents/plugin.js");

type Json = Record<string, any>;
let root: string;
let requests: [string, Json][] = [];
let results: Record<string, Json> = {};
const host = () => ({
  fs: {
    root,
    read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
    write: (rel: string, content: string) => { const full = path.resolve(root, rel); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, content, "utf8"); },
    list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
    remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
  },
  store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
  llm: { request: (k: string, body: Json) => requests.push([k, body]), results, embed: () => {}, embedResults: {} },
  net: { request: () => {}, results: {} },
  log: (m: string) => { throw new Error(m); },
});
const call = (method: string, p: string, body?: unknown, query?: Json) =>
  plugin.handleRoute({ method, path: p, query: query ?? {}, body } as never, host() as never) as { status?: number; json?: Json; __llmPending?: boolean };
const view = (chatId = "c1") => call("GET", "/agents/growth", undefined, { cardId: "mira", ...(chatId ? { chatId } : {}) }).json as Json;
const put = (body: Json) => call("PUT", "/agents/growth", { cardId: "mira", forChat: "c1", ...body });
const write = (rel: string, value: unknown) => host().fs.write(rel, typeof value === "string" ? value : JSON.stringify(value));
const card = () => JSON.parse(host().fs.read("characters/mira/card.json")) as Json;

const ORDERS = "Mira decides for everyone and calls it care.";
const SORRY = "She never apologises, though at night she goes over every word.";
const JEALOUS = "She is jealous of {{user}}'s friends and says so aloud.";
const RIVER = "Deep water frightens her more than she admits.";
const PROSE = `${ORDERS} ${SORRY} ${JEALOUS}\n\n${RIVER}`;
const profileFor = (summary: Json, over: Json = {}) => normalizeProfile({ identity: { first: "Mira" }, lists: { flaws: ["possessive", "jealous"] }, behaviors: { speech: "short orders" }, summary, ...over });
const setCard = (summary: Json = { text: PROSE, on: true }, over: Json = {}) => {
  const p = profileFor(summary, over)!;
  const c = applyProfile({ cardExtras: {} }, p) as Json;
  write("characters/mira/card.json", { name: "Mira", description: c.description, personality: c.personality, extensions: c.cardExtras.extensions });
};
const chat = (id: string) => {
  write(`chats/${id}.meta.json`, { id, title: "Story " + id, characterId: "mira", personaId: "p1" });
  write(`chats/${id}.jsonl`, JSON.stringify({ id: "m0", role: "user", text: "Hi", swipe: 0 }) + "\n");
};
/** The prompt that leaves; `text` = what a preset sent instead of the card's own words. */
const sent = (chatId = "c1", text?: string) => {
  const c = card();
  const system = text ?? (c.description + "\n\n" + c.personality).replaceAll("{{user}}", "Danylo");
  const r = plugin.llmRequest({ key: "reply", request: { sessionId: chatId, messages: [{ role: "system", content: system }, { role: "user", content: "Hi" }] }, turn: { op: "continue" } } as never, host() as never) as Json | null;
  return r ? (r.messages as Json[]).filter((m) => m.role === "system").map((m) => m.content).join("\n") : system;
};
const update = (blocks: Json[], accept = true, chatId = "c1") => {
  requests = [];
  results = {};
  expect(call("POST", "/agents/growth/update", { cardId: "mira", chatId }).__llmPending).toBe(true);
  const prompt = requests[0]![1].messages[0].content as string;
  results = { growth_update: { text: JSON.stringify({ blocks }) } };
  const answer = call("POST", "/agents/growth/update", { cardId: "mira", chatId }).json as Json;
  if (accept) for (const e of answer.growth.entries.filter((x: Json) => x.state === "proposed")) put({ op: "accept", id: e.id });
  return { prompt, answer, entries: view().growth.entries as Json[] };
};
const block = (over: Json): Json => ({ section: "personality", kind: "changed", title: "", basis: ORDERS, text: "Mira asks before she decides, and it costs her.", ...over });
const ceiling = () => (plugin.insertCeiling({ chatId: "c1" } as never, host() as never) as Json).ceilings[0].tokens as number;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "growth-summary-"));
  requests = [];
  results = {};
  setCard();
  write("personas/p1.json", { id: "p1", name: "Danylo" });
  chat("c1");
  chat("c2");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("a sentence of the Summary", () => {
  it("is said anew where it stood, and only in the story it came from", () => {
    const before = card();
    update([block({})]);
    const text = sent();
    expect(text).toContain(`Mira asks before she decides, and it costs her. ${SORRY}`);
    expect(text).not.toContain(ORDERS);
    expect(text).not.toContain("has changed");
    expect(sent("c2")).toContain(ORDERS);
    expect(card()).toEqual(before);
  });
  it("beside a block that is an exception, which stays in the part of its own", () => {
    update([block({}), block({ kind: "except", toward: "Danylo", basis: RIVER, text: "She lets him hold her hand on the bridge." })]);
    const text = sent();
    expect(text).toContain("Mira asks before she decides");
    expect(text).toContain(RIVER);
    expect(text).toContain("## Personality (only with Danylo)\nShe lets him hold her hand");
    expect(text).not.toContain("## Personality (now)");
  });
  it("with {{user}} in it, or two at once, or a text that says a sentence another block replaces", () => {
    update([
      block({ text: `Mira asks first. ${SORRY}` }),
      block({ basis: SORRY, text: "She says sorry once, quietly." }),
      block({ basis: "She is jealous of Danylo's friends and says so aloud.", text: "She shares {{user}} with his friends." }),
    ]);
    const text = sent();
    expect(text).toContain(`Mira asks first. ${SORRY} She says sorry once, quietly. She shares Danylo with his friends.\n\n${RIVER}`);
  });
  it("stays when the block is off, when its switch keeps it, or when the lists are sent", () => {
    update([block({})]);
    put({ op: "cut", id: "g1", cut: false });
    expect(sent()).toContain(ORDERS);
    expect(sent()).toContain("## Personality (now)\nMira asks");
    put({ op: "cut", id: "g1", cut: true });
    put({ op: "on", id: "g1", on: false });
    expect(sent()).toContain(ORDERS);
    expect(sent()).not.toContain("Mira asks");
    put({ op: "on", id: "g1", on: true });
    setCard({ text: PROSE, on: false });
    expect(sent()).toContain("## Personality (now)\nMira asks");
    // back on: the block finds its sentence without a new search
    setCard();
    expect(sent()).toContain(`it costs her. ${SORRY}`);
  });
  it("keeps the block in its own part when the request has other words", () => {
    update([block({}), block({ basis: RIVER, text: "She swims at dawn." })]);
    const text = sent("c1", `You play Mira. ${ORDERS} She likes tea.`);
    expect(text).toContain("You play Mira. Mira asks before she decides, and it costs her. She likes tea.");
    expect(text).toContain("## Personality (now)\nShe swims at dawn.");
  });
  it("of the right character when a card voices several", () => {
    const own = "She keeps her word whatever it costs her.";
    const p = { cast: [{ identity: { first: "Oksana" }, summary: { text: `Oksana laughs first. ${own}`, on: true } }] };
    setCard({ text: `${ORDERS} ${own}`, on: true }, p);
    const c = card();
    c.extensions.molfar_soul = { characters: { Mira: {}, Oksana: {} } };
    write("characters/mira/card.json", c);
    update([block({ basis: own, who: "Oksana", text: "She breaks her word when it hurts Mira." })]);
    expect(sent()).toContain(`${ORDERS} ${own}`);
    expect(sent()).toContain("Oksana laughs first. She breaks her word when it hurts Mira.");
    expect(view().summary.people.map((x: Json) => x.name)).toEqual(["Oksana"]);
  });
});

describe("the second change of the same sentence", () => {
  const A = "Mira asks before she decides, and it costs her. She still packs his bag.";
  it("the helper reads the story's text, and the block it quotes is the one that is revised", () => {
    update([block({ text: A })]);
    update([block({ basis: SORRY, text: "She says sorry now." })]);
    const { prompt, answer } = update([block({ basis: "Mira asks before she decides, and it costs her.", text: "Mira asks, and likes the answers." })], false);
    expect(prompt).toContain(A + " She says sorry now.");
    expect(prompt).not.toContain(ORDERS);
    expect(prompt).toContain("(already in the card's text)");
    const p = answer.growth.entries.find((e: Json) => e.state === "proposed");
    expect(p).toMatchObject({ revises: "g1", quote: ORDERS, text: "Mira asks, and likes the answers. She still packs his bag." });
    put({ op: "accept", id: p.id });
    expect(sent()).toContain("Mira asks, and likes the answers. She still packs his bag. She says sorry now.");
    expect(view().growth.entries[0].prev).toEqual([A]);
  });
  it("does not touch the text another story uses", () => {
    put({ op: "add", ...block({ text: A }) });
    expect(sent("c2")).toContain(A);
    const { answer } = update([block({ basis: A, text: "Mira asks, and likes the answers." })]);
    const mine = answer.growth.entries.find((e: Json) => e.id === "g2");
    expect(mine).toMatchObject({ over: "g1", quote: ORDERS });
    expect(mine.revises).toBeUndefined();
    expect(sent()).toContain(`Mira asks, and likes the answers. ${SORRY}`);
    expect(sent()).not.toContain("packs his bag");
    expect(sent("c2")).toContain(A);
    expect(view().anew).toEqual(["g1"]);
    put({ op: "on", id: "g2", on: false });
    expect(sent()).toContain(A);
  });
  it("on a card without a Summary the quoted block is the one that is revised too", () => {
    setCard({ text: PROSE, on: false });
    const c = card();
    write("characters/mira/card.json", { ...c, personality: `${ORDERS}\n${SORRY}`, extensions: {} });
    update([block({ text: A })]);
    update([block({ basis: SORRY, text: "She says sorry now." })]);
    const { answer } = update([block({ basis: A, text: "Mira asks gladly." })], false);
    expect(answer.growth.entries.find((e: Json) => e.state === "proposed")).toMatchObject({ revises: "g1", text: "Mira asks gladly." });
  });
});

describe("the room and the history budget", () => {
  it("a sentence in place takes no room, and what it adds is still reserved", () => {
    put({ op: "inject", maxTokens: 100 });
    const long = "Mira asks before she decides. " + "She waits for the answer and keeps her hands still. ".repeat(12).trim();
    const none = ceiling();
    update([block({ text: long }), block({ basis: "", kind: "added", title: "Swims", text: "She swims at dawn." })]);
    const v = view();
    expect(v.placed).toEqual(["g1"]);
    expect(v.left).toEqual([]);
    expect(v.tokens.sent).toBe(1);
    expect(sent()).toContain(long);
    expect(ceiling() - none).toBeGreaterThan(v.summary.tokens);
  });
  it("reserves the separate part too, for a request that turns out to have other words", () => {
    update([block({ text: "She asks." })]);
    expect(ceiling()).toBeGreaterThan(30);
  });
});

describe("what the Memory tab gets", () => {
  it("the story's Summary in pieces, with what each new one replaced", () => {
    update([block({})]);
    const v = view();
    expect(v.cites.g1.summary).toBe(true);
    expect(v.summary).toMatchObject({ count: 1, people: [{ name: "", pieces: [{ text: "Mira asks before she decides, and it costs her.", was: ORDERS, ids: ["g1"] }, { text: PROSE.slice(ORDERS.length).replace("{{user}}", "Danylo") }] }] });
    expect(view("c2").summary).toMatchObject({ count: 0, people: [] });
  });
  it("no Summary at all while the lists are sent", () => {
    setCard({ text: PROSE, on: false });
    expect(view().summary).toBeUndefined();
  });
});

describe("after the Summary is written again", () => {
  const NEW = { text: "Mira runs every plan and thinks of it as kindness. Apologies come late, as food. She fears the river.", on: true };
  const locate = (quotes: Json[]) => {
    requests = [];
    results = {};
    expect(call("POST", "/agents/growth/locate", { cardId: "mira", all: true, forChat: "c1" }).__llmPending).toBe(true);
    const prompt = requests[0]![1].messages[0].content as string;
    results = { growth_locate_all: { text: JSON.stringify({ quotes }) } };
    return { prompt, answer: call("POST", "/agents/growth/locate", { cardId: "mira", all: true, forChat: "c1" }).json as Json };
  };
  beforeEach(() => { update([block({}), block({ basis: SORRY, text: "She says sorry now." })]); });
  it("the blocks go in the separate part until one request finds their sentences", () => {
    setCard(NEW);
    expect(sent()).toContain("## Personality (now)\nMira asks");
    const { prompt, answer } = locate([{ id: "g1", quote: "Mira runs every plan and thinks of it as kindness." }, { id: "g2", quote: "" }]);
    expect(prompt).toContain("was: " + ORDERS);
    expect(answer).toMatchObject({ found: 1, asked: 2 });
    const text = sent();
    expect(text).toContain("Mira asks before she decides, and it costs her. Apologies come late");
    expect(text).toContain("## Personality (now)\nShe says sorry now.");
    // the old text again (a version restored, say): both find what they quoted before
    setCard();
    expect(sent()).toContain("Mira asks before she decides, and it costs her. She says sorry now. She is jealous");
  });
  it("asks nothing when every sentence is there, and an edit of a lost block's text keeps its sentence", () => {
    expect(call("POST", "/agents/growth/locate", { cardId: "mira", all: true }).json).toMatchObject({ found: 0, asked: 0 });
    setCard(NEW);
    put({ op: "edit", id: "g1", section: "personality", kind: "changed", title: "", text: "Mira asks.", basis: ORDERS });
    expect(view().growth.entries[0]).toMatchObject({ text: "Mira asks.", quote: ORDERS });
  });
});

it("the profile compiles the Summary into the personality the plugin looks in", () => {
  expect(compileProfile(profileFor({ text: PROSE, on: true })!).personality).toContain(PROSE);
});

describe("the Intimacy Summary of the same card", () => {
  const TOUCH = "Hugs startle her, and she waits for them to be over.";
  const CLOSE = `${TOUCH} A kiss on the forehead means more to her than any other.`;
  const intimacy = { closeness: { touch: "x" }, sections: { closeness: true }, intimacy: { text: CLOSE, on: true, covers: { closeness: true, sexuality: false } } };

  it("a story changes a sentence of it where it stands, and only in that story", () => {
    chat("c1");
    chat("c2");
    setCard({ text: PROSE, on: true }, intimacy);
    update([block({ section: "closeness", basis: TOUCH, text: "She leans into his hugs before she notices it." })]);
    const mine = sent("c1");
    expect(mine).toContain("She leans into his hugs before she notices it. A kiss on the forehead");
    expect(mine).not.toContain(TOUCH);
    expect(mine).toContain(ORDERS);
    expect(sent("c2")).toContain(CLOSE);
    expect(view().growth.entries[0].section).toBe("closeness");
    expect(view().placed).toHaveLength(1);
  });

  it("one that is not sent, because its section is off, is no place to put a block", () => {
    chat("c1");
    setCard({ text: PROSE, on: true }, { ...intimacy, sections: {} });
    expect(card().personality).not.toContain(TOUCH);
    expect(sent()).not.toContain(TOUCH);
  });
});
