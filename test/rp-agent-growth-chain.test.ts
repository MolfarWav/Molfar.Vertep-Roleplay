/**
 * One matter that changes again and again in "How they changed": she leaves him, she dates another, she is engaged. Each step takes
 * the place of the one before, also when the proposals waited together or the model called one of them new, and a new skill stands
 * beside what was there and never takes its place.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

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
  log: () => {},
});
const call = (method: string, p: string, body?: unknown, query?: Json) =>
  plugin.handleRoute({ method, path: p, query: query ?? {}, body } as never, host() as never) as { status?: number; json?: Json; __llmPending?: boolean };
const entries = (chatId = "c1") => (call("GET", "/agents/growth", undefined, { cardId: "mira", chatId }).json as Json).growth.entries as Json[];
const one = (id: string) => entries().find((e) => e.id === id) as Json;
const put = (body: Json) => call("PUT", "/agents/growth", { cardId: "mira", forChat: "c1", ...body });
const write = (rel: string, value: unknown) => host().fs.write(rel, typeof value === "string" ? value : JSON.stringify(value));

const TOXIC = "She lives with Viktor, who controls her phone and her money.";
const DESCRIPTION = "Mira is 24.\n" + TOXIC;
const PERSONALITY = "She is quiet and careful.";
const LEFT = "She left Viktor and lives alone, wary of new men.";
const DATES = "She is dating Pavlo and lets herself trust him slowly.";
const ENGAGED = "She is engaged to Pavlo and calls him her fiance.";
const SKILL = "She fences well enough to hold her ground.";

const sent = (chatId = "c1") => {
  const r = plugin.llmRequest({ key: "reply", request: { sessionId: chatId, messages: [{ role: "system", content: DESCRIPTION + "\n\n" + PERSONALITY }, { role: "user", content: "Hi" }] }, turn: { op: "continue" } } as never, host() as never) as Json | null;
  return ((r?.request?.messages ?? r?.messages ?? []) as Json[]).filter((m) => m.role === "system").map((m) => m.content).join("\n");
};
/** The hand button with a model that answers `blocks`. Every press is a run of its own. */
let clock = 0;
const realNow = Date.now;
const update = (...blocks: Json[]) => {
  clock += 1000;
  requests = [];
  results = {};
  call("POST", "/agents/growth/update", { cardId: "mira", chatId: "c1" });
  results = { growth_update: { text: JSON.stringify({ blocks }) } };
  call("POST", "/agents/growth/update", { cardId: "mira", chatId: "c1" });
  return requests[0]![1].messages[0].content as string;
};
const block = (text: string, over: Json = {}): Json => ({ section: "relationships", kind: "changed", title: "", basis: "", text, ...over });
const accept = (...ids: string[]) => { for (const id of ids) { clock += 1000; expect(put({ op: "accept", id }).status ?? 200).toBe(200); } };

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "growth-chain-"));
  requests = [];
  results = {};
  clock = 1_800_000_000_000;
  Date.now = () => clock;
  write("characters/mira/card.json", { name: "Mira", description: DESCRIPTION, personality: PERSONALITY });
  write("personas/p1.json", { id: "p1", name: "Danylo" });
  for (const id of ["c1", "c2"]) {
    write(`chats/${id}.meta.json`, { id, title: id, characterId: "mira", personaId: "p1" });
    write(`chats/${id}.jsonl`, JSON.stringify({ id: "m0", role: "user", text: "Hi", swipe: 0 }) + "\n");
  }
});
afterEach(() => { Date.now = realNow; fs.rmSync(root, { recursive: true, force: true }); });

describe("proposals about one matter that waited together", () => {
  it("become one block when they are accepted one after another", () => {
    for (const t of [LEFT, DATES, ENGAGED]) update(block(t, { basis: TOXIC }));
    expect(entries().map((e) => e.state)).toEqual(["proposed", "proposed", "proposed"]);
    accept("g1");
    // the next one already shows what it takes the place of
    expect(one("g2").revises).toBe("g1");
    accept("g2", "g3");
    expect(entries()).toHaveLength(1);
    expect(one("g1")).toMatchObject({ text: ENGAGED, prev: [DATES, LEFT], quote: TOXIC, kind: "changed" });
    expect(sent()).toContain(ENGAGED);
    for (const gone of [TOXIC, LEFT, DATES]) expect(sent()).not.toContain(gone);
  });
  it("follow a waiting block the model quoted, whichever is accepted first", () => {
    update(block(LEFT, { basis: TOXIC }));
    update(block(DATES, { basis: LEFT }));
    update(block(ENGAGED, { basis: DATES }));
    expect(one("g3").quote).toBe(TOXIC);
    accept("g3");
    expect(one("g2").revises).toBe("g3");
    expect(sent()).toContain(ENGAGED);
    expect(sent()).not.toContain(TOXIC);
    accept("g1", "g2");
    expect(entries()).toHaveLength(1);
  });
  it("keep their place when the one between them is declined", () => {
    update(block(LEFT, { kind: "added", title: "On her own" }));
    accept("g1");
    update(block(DATES, { basis: LEFT }));
    update(block(ENGAGED, { basis: DATES }));
    put({ op: "delete", id: "g2" });
    accept("g3");
    expect(entries().map((e) => e.text)).toEqual([ENGAGED]);
  });
  it("leave two blocks of one run on one sentence side by side", () => {
    update(block(LEFT, { basis: TOXIC }), block("She guards her phone and her money herself.", { section: "behaviors", basis: TOXIC }));
    accept("g1", "g2");
    expect(entries()).toHaveLength(2);
    // the same when both update a block that was there
    update(block(DATES, { basis: LEFT }), block("She shares her money with nobody.", { basis: LEFT }));
    accept("g3");
    expect(one("g4").revises).toBeUndefined();
    accept("g4");
    expect(entries().map((e) => e.text)).toEqual([DATES, "She guards her phone and her money herself.", "She shares her money with nobody."]);
  });
});

describe("something new", () => {
  it("stands beside what is there, one after another", () => {
    update(block(LEFT, { basis: TOXIC }));
    update(block(SKILL, { section: "behaviors", kind: "added", title: "Fencing" }));
    update(block("She is bolder with strangers.", { section: "personality", kind: "added", title: "Bolder" }));
    accept("g1", "g2", "g3");
    expect(entries().map((e) => [e.kind, e.text])).toEqual([["changed", LEFT], ["added", SKILL], ["added", "She is bolder with strangers."]]);
    for (const t of [LEFT, SKILL, "She is bolder with strangers."]) expect(sent()).toContain(t);
  });
  it("takes a block's place when the user says so, and the card's sentence stays out", () => {
    update(block(LEFT, { basis: TOXIC }));
    accept("g1");
    update(block(DATES, { kind: "added", title: "New partner" }));
    expect(one("g2").revises).toBeUndefined();
    put({ op: "replace", id: "g2", target: "g1" });
    expect(one("g2").revises).toBe("g1");
    accept("g2");
    expect(entries()).toHaveLength(1);
    expect(one("g1")).toMatchObject({ kind: "changed", text: DATES, prev: [LEFT], quote: TOXIC });
    expect(sent()).not.toContain(LEFT);
    expect(sent()).not.toContain(TOXIC);
  });
  it("is found when the model copies its title or its whole row with the line", () => {
    update(block(LEFT, { kind: "added", title: "On her own" }));
    accept("g1");
    update(block("On her own: " + DATES, { basis: "On her own: " + LEFT }));
    expect(one("g2")).toMatchObject({ revises: "g1", text: DATES });
    update(block(ENGAGED, { basis: "- [relationships, new] On her own: " + LEFT.slice(0, 40) + "…" }));
    expect(one("g3").revises).toBe("g1");
  });
  it("takes no place any more when the user edits an update into something new", () => {
    update(block(LEFT, { basis: TOXIC }));
    accept("g1");
    update(block(SKILL));
    expect(one("g2").revises).toBe("g1");
    put({ op: "edit", id: "g2", kind: "added", title: "Fencing" });
    accept("g2");
    expect(entries().map((e) => e.text)).toEqual([LEFT, SKILL]);
  });
});

describe("the user's word on what a proposal replaces", () => {
  it("puts an update beside the block it would have replaced", () => {
    update(block(LEFT, { basis: TOXIC }));
    accept("g1");
    update(block("She has made one friend, Olha.", { basis: TOXIC }));
    expect(one("g2").revises).toBe("g1");
    put({ op: "replace", id: "g2" });
    expect(one("g2")).toMatchObject({ beside: true });
    expect(one("g2").revises).toBeUndefined();
    accept("g2");
    expect(entries().map((e) => e.text)).toEqual([LEFT, "She has made one friend, Olha."]);
    expect(one("g2").beside).toBeUndefined();
  });
  it("leaves a block of every chat as it is in the other stories", () => {
    put({ op: "add", section: "relationships", kind: "changed", text: LEFT, basis: TOXIC });
    update(block(DATES, { kind: "added", title: "New partner" }));
    put({ op: "replace", id: "g2", target: "g1" });
    expect(one("g2").over).toBe("g1");
    accept("g2");
    expect(sent()).toContain(DATES);
    for (const gone of [LEFT, TOXIC]) expect(sent()).not.toContain(gone);
    expect(sent("c2")).toContain(LEFT);
    expect(sent("c2")).not.toContain(DATES);
  });
  it("refuses a block that waits, is off or is gone, and a block that is not a proposal", () => {
    update(block(LEFT, { basis: TOXIC }));
    update(block(DATES, { kind: "added", title: "New partner" }));
    expect(put({ op: "replace", id: "g2", target: "g1" }).status).toBe(400);
    accept("g1");
    expect(put({ op: "replace", id: "g2", target: "g9" }).status).toBe(400);
    expect(put({ op: "replace", id: "g1", target: "g1" }).status).toBe(400);
    put({ op: "on", id: "g1", on: false });
    expect(put({ op: "replace", id: "g2", target: "g1" }).status).toBe(400);
  });
});

describe("what the model is told", () => {
  it("asks for a written block that is no longer true, and says something new goes beside it", () => {
    expect(update()).not.toContain("Check these blocks first");
    update(block(LEFT + " " + "She counts every coin and keeps the door locked at night. ".repeat(5), { basis: TOXIC }));
    accept("g1");
    const prompt = update();
    expect(prompt).toContain("Check these blocks first");
    expect(prompt).toContain('goes beside it as "added"');
    // more than the first two lines of a block, so the model can see what in it is no longer true
    expect(prompt.split("keeps the door locked").length).toBeGreaterThan(5);
  });
});
