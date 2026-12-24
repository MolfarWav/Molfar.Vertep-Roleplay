// Molfar.Vertep#690: every message that leaves the prompt is told by a chapter, wherever the cut falls. The engine builds the
// request, the Litopys hook runs on that very request, and the test counts which messages reached the model, raw or by chapter.
import fs from "node:fs";
import { beforeEach, describe, expect, it } from "bun:test";
import { L, abs, mockHost, readJson, useRoot, writeJson } from "./rp-memory-m2-kit";

const E = (await import(new URL("../plugins/engine/plugin.js", import.meta.url).href)) as Record<string, any>;
useRoot();

const ID = "chat1";
const N = 200;
const WORDS = "word ".repeat(60);
const NAMES = ["Vey", "Kryll"];
type Opts = { window: number; config?: Record<string, unknown>; meta?: Record<string, unknown>; preset?: Record<string, unknown>; record?: (st: any) => void };

function seed({ window, config = {}, meta = {}, preset = {}, record }: Opts) {
  for (const d of ["characters/kryll", "personas", "presets", "groups", "lorebooks", "regex"]) fs.mkdirSync(abs(d), { recursive: true });
  writeJson("characters/kryll/card.json", { spec: "chara_card_v2", name: "Kryll", description: "A bartender.", first_mes: "" });
  writeJson("personas/vey.json", { id: "vey", name: "Vey", description: "" });
  writeJson("settings.json", { model: null, personaId: "vey" });
  writeJson("presets/default.json", { id: "default", name: "Default", prompts: [], prompt_order: [], openai_max_tokens: 512, openai_max_context: window, ...preset });
  writeJson("dashboard/config.json", { journal: { on: false } });
  writeJson("litopys/config.json", { recentMessages: 20, budgetMode: "fixed", budget: 3000, ...config });
  writeJson(`chats/${ID}.meta.json`, { id: ID, title: "t", characterId: "kryll", userName: "Vey", updatedAt: 1, ...meta });
  const msgs = Array.from({ length: N }, (_, i) => ({ id: "m" + (i + 1), role: i % 2 ? "char" : "user", name: NAMES[i % 2], charId: i % 2 ? "kryll" : null, text: `MSG${i + 1}. ${WORDS}`, at: i + 1, swipe: 0 }));
  fs.writeFileSync(abs(`chats/${ID}.jsonl`), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
  const chapters = Array.from({ length: 9 }, (_, k) => ({ id: "ch" + (k + 1), label: "L" + (k + 1), text: `CHAPTER<${k * 20 + 1}-${k * 20 + 20}> happened.`, from: "m" + (k * 20 + 1), to: "m" + (k * 20 + 20), count: 20, kind: "scene" }));
  const st = { ...L.emptyChat(ID), migrated: true, chapters, facts: [] as any[], counters: { chapter: 9, fact: 0, proposal: 0 } };
  record?.(st);
  writeJson(`litopys/chats/${ID}.json`, st);
}

const host = (m: any) => ({ ...m.host, zip: { entries: () => { throw new Error("no zip"); }, list: () => 0 } });
/** One request as the model gets it. */
function turn(op: "send" | "impersonate", window: number) {
  const m = mockHost();
  E.handleRoute({ method: "POST", path: `/chats/${ID}/${op}`, query: {}, body: { ...(op === "send" ? { text: "NEWEST " + WORDS } : {}), contextWindow: window, maxOutput: 512 } }, host(m));
  const req = m.requests.find((x) => x.key === "reply")!.req;
  const res = L.llmRequest({ key: "reply", request: req, turn: { op, chatId: ID, ...(op === "send" ? { speakerName: "Kryll" } : {}), contextTokens: window } }, m.host);
  return ((res?.messages ?? req.messages) as { content: string }[]).map((x) => x.content).join("\n");
}
function told(text: string) {
  const raw = new Set([...text.matchAll(/MSG(\d+)\./g)].map((x) => Number(x[1])));
  const chapters = [...text.matchAll(/CHAPTER<(\d+)-(\d+)>/g)].map((x) => [Number(x[1]), Number(x[2])]);
  const all = Array.from({ length: N }, (_, i) => i + 1);
  const by = (n: number) => chapters.some(([a, b]) => n >= a && n <= b);
  return { raw: raw.size, first: Math.min(...raw), chapters: chapters.length, lost: all.filter((n) => !raw.has(n) && !by(n)).length, twice: all.filter((n) => raw.has(n) && by(n)).length };
}
const chatMeta = () => (E.handleRoute({ method: "GET", path: `/chats/${ID}`, query: {} }, host(mockHost())) as any).json.meta;
beforeEach(() => fs.mkdirSync(abs("chats"), { recursive: true }));

describe("no message is in neither the prompt nor a chapter (#690)", () => {
  for (const window of [8000, 9000, 12000, 16000]) {
    it(`a window of ${window}: whole scenes leave, none is told twice`, () => {
      seed({ window });
      const got = told(turn("send", window));
      expect(got).toMatchObject({ lost: 0, twice: 0 });
      expect((got.first - 1) % 20).toBe(0);
      expect(chatMeta().promptCut.lost).toEqual({ count: 0, upTo: null });
    });
  }

  it("the history starts at the same message for several replies", () => {
    seed({ window: 12000 });
    const starts = Array.from({ length: 4 }, () => {
      const { first } = told(turn("send", 12000));
      const line = { role: "char", name: "Kryll", charId: "kryll", text: "A short answer.", at: 999, swipe: 0 };
      fs.appendFileSync(abs(`chats/${ID}.jsonl`), JSON.stringify({ ...line, id: "r" + Math.random().toString(36).slice(2) }) + "\n");
      return first;
    });
    expect(new Set(starts).size).toBe(1);
  });

  it("a scene with no chapter is lost, and the chat says how many messages; an outdated chapter still tells its scene", () => {
    seed({ window: 11000, record: (st) => st.chapters.splice(2, 1) });
    expect(told(turn("send", 11000)).lost).toBe(20);
    expect(chatMeta().promptCut.lost).toEqual({ count: 20, upTo: "m60" });
    seed({ window: 11000, record: (st) => { st.chapters[2].stale = true; } });
    expect(told(turn("send", 11000)).lost).toBe(0);
    expect(chatMeta().promptCut.lost.count).toBe(0);
  });

  it("a scene whose chapter the user deleted for good does not stop the cut", () => {
    seed({ window: 128000, config: { cutMode: "scenes", sceneKeep: 2 }, record: (st) => { st.skipScenes = [{ from: "m41", to: "m60", count: 20 }]; st.chapters.splice(2, 1); } });
    expect(chatMeta().litopysCut.count).toBe(180);
  });

  it("the filter \"last 30 messages\" in a big window brings the chapters of the rest", () => {
    seed({ window: 128000, meta: { promptBoard: { off: [], history: { lastN: 30 } } } });
    const got = told(turn("send", 128000));
    expect(got.raw).toBe(29);
    expect(got.lost).toBe(0);
  });

  it("a history sent as one message leaves its own record, not the one from before", () => {
    seed({ window: 9000 });
    turn("send", 9000);
    expect(readJson(`litopys/prompt-cut/${ID}.json`).count).toBeGreaterThan(0);
    const p = readJson("presets/default.json");
    writeJson("presets/default.json", { ...p, studio: { compactHistory: { enabled: true } } });
    expect(told(turn("send", 128000))).toMatchObject({ lost: 0, twice: 0 });
    expect(readJson(`litopys/prompt-cut/${ID}.json`)).toMatchObject({ count: 0, hist: [] });
  });

  it("with Litopys off for the chat every message left out counts as lost", () => {
    seed({ window: 9000, meta: { promptBoard: { off: ["plugin:litopys"] } } });
    expect(told(turn("send", 9000)).chapters).toBe(0);
    const { count, lost } = chatMeta().promptCut;
    expect(count).toBeGreaterThan(100);
    expect(lost.count).toBe(count);
  });
});

describe("Impersonate knows the story, and only what the player's character knows (#690)", () => {
  it("gets the chapters and the facts, without another's secret, and counts as no reply", () => {
    const fact = (id: string, text: string, knownBy: any) => ({ id, text, subject: "Kryll", knownBy, type: "event", weight: "everyday", pinned: false, status: "active", src: { from: "m1", to: "m2", chapter: "ch1" }, origin: "chapter", at: 1, updatedAt: 1 });
    seed({ window: 9000, record: (st) => {
      st.chapters[0].cast = ["Kryll"];
      st.facts = [fact("f1", "The bar burned DOWN.", "all"), fact("f2", "Vey PAID the debt.", ["Vey"]), fact("f3", "Kryll set the FIRE.", ["Kryll"])];
    } });
    const text = turn("impersonate", 9000);
    expect(told(text)).toMatchObject({ lost: 0, twice: 0 });
    expect(text).toContain("DOWN");
    expect(text).toContain("PAID");
    expect(text).not.toContain("FIRE");
    expect(fs.existsSync(abs(`litopys/insert/${ID}.json`))).toBe(false);
  });
});

describe("where the cut falls", () => {
  const line = Array.from({ length: 100 }, (_, i) => ({ id: "m" + i, text: "x" }));
  const cut = (ends: number[], maxCut: number, over: number) => E.litopysFitCut(line, ends, maxCut, over, () => 1);
  it("goes on to the end of the scene, but never for more than half of what fits, nor into the recent messages unless the window must", () => {
    expect(cut([20, 40, 60], 60, 0)).toBe(0);
    expect(cut([20, 40, 60], 60, 25)).toBe(40);
    expect(cut([20, 40], 40, 40)).toBe(40);
    // one long scene: going on to 90 would leave 10 of the 75 messages that fit
    expect(cut([90], 90, 25)).toBe(25);
    // the recent stretch starts at 30: the scene that ends at 40 waits
    expect(cut([20, 40], 30, 25)).toBe(25);
    // the window is already past it
    expect(cut([20, 40, 60], 30, 35)).toBe(40);
    // past what the chapters hold the window trims the rest itself
    expect(cut([20], 20, 50)).toBe(20);
    expect(cut([], 0, 50)).toBe(0);
  });
});

describe("the last chapter has room in a small budget", () => {
  const fact = (i: number, over: Record<string, unknown> = {}) => ({ id: "f" + i, text: `Kryll has the trait number ${i}, and it shows in most of what he does.`, subject: "Kryll", knownBy: "all", type: "trait", weight: "everyday", pinned: false, status: "active", src: { from: "m1", to: "m2" }, origin: "chapter", at: 1, updatedAt: 1, ...over });
  const build = (text: string, facts: any[], budget: number) => {
    const line = Array.from({ length: 40 }, (_, i) => ({ id: "m" + (i + 1), role: i % 2 ? "char" : "user", name: NAMES[i % 2], text: "x" }));
    const st = { ...L.emptyChat(ID), chapters: [{ id: "c1", from: "m1", to: "m20", count: 20, kind: "scene", label: "Fire", text }], facts };
    return L.buildInsert({ st, line, dash: null, meta: { userName: "Vey" }, cfg: { ...L.DEFAULT_CONFIG, budget }, scanText: "", speakerName: "Kryll", promptCut: 20 });
  };
  const many = Array.from({ length: 60 }, (_, i) => fact(i + 1));
  it("traits do not push it out", () => {
    const ins = build("They met at the bar. The bar burned at dawn.", many, 500);
    expect(ins.text).toContain("They met at the bar. The bar burned at dawn.");
    expect(ins.facts).toBeGreaterThan(5);
    expect(ins.tokens).toBeLessThanOrEqual(500);
  });
  it("one too long for the room gives its last sentences", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Event ${i + 1} took place in the burning bar that night.`).join(" ");
    const ins = build(text, [...many, ...[101, 102, 103, 104, 105].map((i) => fact(i, { pinned: true }))], 400);
    expect(ins.head).toContain("- Fire: … Event ");
    expect(ins.head).toContain("Event 30 took place");
    expect(ins.head).not.toContain("Event 1 took place");
    expect(ins.tokens).toBeLessThanOrEqual(400);
    for (const i of [101, 102, 103, 104, 105]) expect(ins.factIds).toContain("f" + i);
  });
});
