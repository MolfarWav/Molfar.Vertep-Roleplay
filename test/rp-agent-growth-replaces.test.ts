/**
 * "How they changed" replaces what the card says instead of piling up beside it: the helper reads the whole character, one item of
 * a Profile list ("Flaws: a, b, c") can be replaced without the others, a quote with the player's name finds {{user}}, and what
 * holds only with one person is an exception that leaves the card's line in.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const plugin = (await import(new URL("../plugins/agents/plugin.js", import.meta.url).href)) as typeof import("../plugins/agents/plugin.js");
const { cardForHelper, cutFromPrompt, locateInCard } = plugin;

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
  log: () => {},
});
const call = (method: string, p: string, body?: unknown, query?: Json) =>
  plugin.handleRoute({ method, path: p, query: query ?? {}, body } as never, host() as never) as { status?: number; json?: Json; __llmPending?: boolean };
const view = () => call("GET", "/agents/growth", undefined, { cardId: "mira", chatId: "c1" }).json as Json;
const put = (body: Json) => call("PUT", "/agents/growth", { cardId: "mira", forChat: "c1", ...body });
const write = (rel: string, value: unknown) => host().fs.write(rel, typeof value === "string" ? value : JSON.stringify(value));

const FLAWS = ["possessive", "mistakes a strong first impression for knowing someone", "loud, when she is nervous"];
const DESCRIPTION = "Full name: Mira Holm\nOccupation: archaeology student";
const PERSONALITY = [
  "Strengths: observant, loyal",
  "Flaws: " + FLAWS.join(", "),
  "Secrets: she researched {{user}}'s habits long before making contact, she keeps a fossil",
  "Pet peeves: lateness",
].join("\n");
const profile = { lists: { strengths: ["observant", "loyal"], flaws: FLAWS, secrets: ["she researched {{user}}'s habits long before making contact", "she keeps a fossil"], petPeeves: ["lateness"] } };
const setCard = (over: Json = {}) => write("characters/mira/card.json", { name: "Mira", description: DESCRIPTION, personality: PERSONALITY, extensions: { molfar_profile: profile }, ...over });

const system = () => DESCRIPTION + "\n\n" + PERSONALITY.replaceAll("{{user}}", "Danylo");
const sent = () => {
  const r = plugin.llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "system", content: system() }, { role: "user", content: "Hi" }] }, turn: { op: "continue" } } as never, host() as never) as Json | null;
  return ((r?.request?.messages ?? r?.messages ?? []) as Json[]).filter((m) => m.role === "system").map((m) => m.content).join("\n");
};
/** The hand button with a model that answers `blocks`; every proposal is accepted when `accept`. */
const update = (blocks: Json[], accept = true) => {
  requests = [];
  results = {};
  expect(call("POST", "/agents/growth/update", { cardId: "mira", chatId: "c1" }).__llmPending).toBe(true);
  const prompt = requests[0]![1].messages[0].content as string;
  results = { growth_update: { text: JSON.stringify({ blocks }) } };
  const answer = call("POST", "/agents/growth/update", { cardId: "mira", chatId: "c1" }).json as Json;
  if (accept) for (const e of answer.growth.entries.filter((x: Json) => x.state === "proposed")) put({ op: "accept", id: e.id });
  return { prompt, answer, entries: view().growth.entries as Json[] };
};
const block = (over: Json): Json => ({ section: "personality", kind: "changed", title: "", basis: "", text: "She asks before she decides for him.", ...over });

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "growth-replaces-"));
  requests = [];
  results = {};
  setCard();
  write("personas/p1.json", { id: "p1", name: "Danylo" });
  write("chats/c1.meta.json", { id: "c1", title: "Dig", characterId: "mira", personaId: "p1" });
  write("chats/c1.jsonl", JSON.stringify({ id: "m0", role: "user", text: "Hi", swipe: 0 }) + "\n");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("the card a helper reads", () => {
  const long = (n: number) => "The dig site lies by the river. ".repeat(Math.ceil(n / 32)).slice(0, n);
  it("is whole while it fits", () => {
    expect(cardForHelper({ name: "Mira", description: "A.", personality: "B.", scenario: "C." }, 100)).toBe("Mira\n\nA.\n\nB.\n\nC.");
  });
  it("keeps the personality when the description alone would fill the room", () => {
    const text = cardForHelper({ name: "Mira", description: long(9000), personality: PERSONALITY, scenario: long(3000) }, 4000);
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).toContain(PERSONALITY);
    expect(text).toContain("[…]");
  });
  it("gives a long personality more than half, and the description what is left", () => {
    const text = cardForHelper({ name: "Mira", description: "D".repeat(300), personality: long(9000) }, 4000);
    expect(text).toContain("D".repeat(300));
    expect(text.length).toBeGreaterThan(3800);
    expect(text.length).toBeLessThanOrEqual(4000);
  });
  it("the hand button's question holds the last line of the personality behind a long description", () => {
    setCard({ description: long(12000) });
    expect(update([], false).prompt).toContain("Pet peeves: lateness");
  });
});

describe("a list line of the Profile", () => {
  const texts: [string, string][] = [["description", DESCRIPTION], ["personality", PERSONALITY]];
  const lists = { Flaws: [FLAWS] };
  it("is quoted by the item, however short, not by the line", () => {
    expect(locateInCard(texts, "possessive", { lists })).toMatchObject({ field: "personality", quote: "possessive", list: "Flaws" });
    expect(locateInCard(texts, "Flaws: possessive", { lists })).toMatchObject({ quote: "possessive", list: "Flaws" });
    expect(locateInCard(texts, "a strong first impression", { lists })).toMatchObject({ quote: FLAWS[1], list: "Flaws" });
    expect(locateInCard(texts, "possessive, mistakes a strong first impression", { lists })?.quote).toBe(FLAWS[0] + ", " + FLAWS[1]);
  });
  it("keeps an item with a comma whole when the Profile says so", () => {
    expect(locateInCard(texts, "loud, when she is nervous", { lists })?.quote).toBe("loud, when she is nervous");
    expect(locateInCard(texts, "when she is nervous", { lists })?.quote).toBe("loud, when she is nervous");
  });
  it("finds nothing for a short word two lines have, or one that is only part of an item", () => {
    const two: [string, string][] = [["personality", "Traits: proud, kind\nValues: kind, honest"]];
    expect(locateInCard(two, "kind")).toBeNull();
    expect(locateInCard(two, "Values: kind")).toMatchObject({ quote: "kind", list: "Values" });
    expect(locateInCard(two, "hon")).toBeNull();
  });
  it("is prose, not a list, when sentences follow the label", () => {
    const prose: [string, string][] = [["personality", "Values: She believes in work, and in rest. She keeps her word."]];
    expect(locateInCard(prose, "She believes in work")).toMatchObject({ quote: "Values: She believes in work, and in rest." });
    expect(locateInCard(prose, "She believes in work")?.list).toBeUndefined();
  });
  it("a cut takes the whole line it was made for, not one that only starts the same", () => {
    const cut = { quote: "Flaws: shy", with: "", user: "", char: "" };
    expect(cutFromPrompt([{ role: "system", content: "Flaws: shy, loud\nFlaws: shy\nend" }], [cut])[0].content).toBe("Flaws: shy, loud\nend");
  });
});

describe("an update replaces the line in the prompt", () => {
  it("one item leaves, the others of the line stay", () => {
    const { entries } = update([block({ basis: "possessive" })]);
    expect(entries[0]).toMatchObject({ kind: "changed", quote: "possessive", list: "Flaws" });
    const text = sent();
    expect(text).toContain("Flaws: " + FLAWS[1] + ", " + FLAWS[2]);
    expect(text).not.toContain("possessive");
    expect(text).toContain("She asks before she decides for him.");
    expect(view().cites.g1).toMatchObject({ before: "Flaws: ", quote: "possessive", field: "personality" });
  });
  it("two blocks on one line both take their item, and the last item takes the line", () => {
    update([block({ basis: "possessive" }), block({ basis: FLAWS[1], text: "She waits to know people." }), block({ basis: "lateness", text: "She waits calmly." })]);
    const text = sent();
    expect(text).toContain("Flaws: loud, when she is nervous\n");
    expect(text).not.toContain("Pet peeves");
  });
  it("a switch keeps the item in", () => {
    update([block({ basis: "possessive" })]);
    put({ op: "cut", id: "g1", cut: false });
    expect(sent()).toContain("Flaws: possessive, ");
  });
  it("a quote with the player's name finds the card's {{user}}", () => {
    const { entries } = update([block({ basis: "she researched Danylo's habits long before making contact", text: "She told him how she found him." })]);
    expect(entries[0]).toMatchObject({ kind: "changed", quote: "she researched {{user}}'s habits long before making contact", list: "Secrets" });
    expect(sent()).toContain("Secrets: she keeps a fossil");
  });
  it("a whole-line quote written before items existed still takes the line", () => {
    write("characters/mira/growth.json", { v: 3, next: 2, entries: [{ id: "g1", section: "personality", kind: "changed", text: "Calm now.", quote: "Flaws: " + FLAWS.join(", "), on: true, state: "accepted", origin: "agent", at: 1 }] });
    expect(sent()).not.toContain("Flaws:");
  });
  it("on a card that voices several, the item of the character the block is about", () => {
    const personality = "### Mira\nFlaws: possessive, loud\n\n### Oksana\nFlaws: possessive, cold";
    setCard({ description: "", personality, extensions: { molfar_soul: { characters: { Mira: {}, Oksana: {} } } } });
    const { entries } = update([block({ basis: "possessive", who: "Oksana" })]);
    expect(entries[0]).toMatchObject({ of: "Oksana", quote: "possessive", list: "Flaws" });
    const r = plugin.llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "system", content: personality }] }, turn: { op: "continue" } } as never, host() as never) as Json;
    const text = JSON.stringify(r);
    expect(text).toContain("### Mira\\nFlaws: possessive, loud");
    expect(text).toContain("### Oksana\\nFlaws: cold");
  });
});

describe("an exception with one person", () => {
  const except = (over: Json = {}) => block({ kind: "except", toward: "Danylo", basis: "possessive", text: "She asks him first and takes a no.", ...over });
  it("leaves the card's line in and says whom it is about", () => {
    const { entries } = update([except()]);
    expect(entries[0]).toMatchObject({ kind: "except", toward: "Danylo", basis: "possessive" });
    expect(entries[0]!.quote).toBeUndefined();
    const text = sent();
    expect(text).toContain("Flaws: possessive, ");
    expect(text).toContain("## Personality (only with Danylo)\nShe asks him first and takes a no.");
    expect(text).toContain("with everyone else the character stays as described above");
  });
  it("a list item about that very person is replaced: it holds for nobody else", () => {
    const own = "decides for {{user}} without asking";
    setCard({ personality: "Flaws: possessive, " + own + "\nTraits: rude to Petro", extensions: {} });
    const { entries } = update([except({ basis: "decides for Danylo without asking", text: "She lets him choose." }), except({ basis: "rude to Petro", toward: "Petro", text: "She is kind to him." }), except()]);
    expect(entries.map((e) => [e.kind, e.quote ?? e.basis])).toEqual([["changed", own], ["changed", "rude to Petro"], ["except", "possessive"]]);
    expect(entries[0]!.toward).toBeUndefined();
  });
  it("with no name from the model it is about the player's character", () => {
    expect(update([except({ toward: "" })]).entries[0]).toMatchObject({ kind: "except", toward: "Danylo" });
  });
  it("revises an exception with the same person about the same line, never an update or another person's", () => {
    update([block({ basis: FLAWS[1], text: "She waits to know people." }), except(), except({ toward: "Oksana", text: "She lets Oksana go." })]);
    const again = update([except({ text: "She trusts him to come back." })], false).answer.growth.entries as Json[];
    const mine = again.find((e) => e.state === "proposed")!;
    expect(again.find((e) => e.id === mine.revises)).toMatchObject({ kind: "except", toward: "Danylo" });
  });
  it("written by hand needs the person; becoming an update drops them and takes the line out", () => {
    expect(put({ op: "add", section: "personality", kind: "except", text: "Soft." }).status).toBe(400);
    expect(put({ op: "add", section: "personality", kind: "except", text: "Soft.", toward: "Danylo", basis: "possessive" }).json!.growth.entries[0]).toMatchObject({ kind: "except", toward: "Danylo", basis: "possessive" });
    const e = put({ op: "edit", id: "g1", kind: "changed", basis: "possessive" }).json!.growth.entries[0];
    expect(e).toMatchObject({ kind: "changed", quote: "possessive", list: "Flaws" });
    expect(e.toward).toBeUndefined();
  });
});
