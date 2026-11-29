/**
 * Meanwhile letters (#449 M3): a card that is away and took part in a local or public event, or carries a rumour, may write the
 * player about it through the Letters plugin. Held here: what counts as news (never a secret event, never someone in the scene,
 * one item per card), the letter's request and its stored ref, the client's order of candidates, the "told" mark, and that a told
 * item counts the player among those who know it.
 */
import { describe, expect, it } from "bun:test";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";
// @ts-expect-error plain JS plugin
import { buildLetterRequest, handleRoute as lettersRoute, newsItem } from "../plugins/letters/plugin.js";
import { candidatesFor, newsOf as clientNews } from "../src/lib/letters-core";
import { L, mockHost, useRoot, writeChat, writeJson, A, U } from "./rp-memory-m2-kit";

useRoot();
const CHAT = "ch1";
const entities = [
  { id: "user", kind: "person", name: "Mira", src: "persona" },
  { id: "p1", kind: "person", name: "Ilsa", src: "card", card: "c1" },
  { id: "p2", kind: "person", name: "Bram", src: "world" },
  { id: "p3", kind: "person", name: "Cora", src: "card", card: "c3" },
];
const index = mw.registryIndex(entities);
const ev = (id: string, more: Record<string, unknown> = {}) => ({ id, who: ["p1"], witnesses: [], what: "Ilsa sold her ferry to the Guild at dawn.", visibility: "local", status: "active", at: 5, afterKey: "m2#0", ...more });
const rumour = (more: Record<string, unknown> = {}) =>
  mw.cleanRumour({ id: "r1", about: "m9", subject: "p2", carriers: [{ who: "p2", from: "", text: "They say Bram cheats at dice.", truth: "true", key: "m2#0", at: 3 }, { who: "p3", from: "p2", text: "They say Bram cheats at dice.", truth: "true", key: "m2#0", at: 7 }], ...more });

describe("what counts as news", () => {
  it("an event a card took part in, local or public; never secret, never told twice, never someone in the scene", () => {
    const state = { events: [ev("m1"), ev("m2", { visibility: "secret" }), ev("m3", { toldUser: "x" }), ev("m4", { who: ["p2"] })], rumours: [] };
    expect(mw.newsOf(state, index, new Set())).toEqual([{ characterId: "c1", ref: "m1", kind: "event", at: 5, by: "p1" }]);
    expect(mw.newsOf(state, index, new Set(["p1"]))).toEqual([]);
  });
  it("a rumour a card carries; one item per card, newest first", () => {
    const state = { events: [ev("m1", { at: 2 })], rumours: [rumour()] };
    expect(mw.newsOf(state, index, new Set()).map((n: any) => [n.characterId, n.ref])).toEqual([["c3", "r1"], ["c1", "m1"]]);
  });
  it("marks an item told once; a gone or told item is refused", () => {
    const state = { events: [ev("m1")], rumours: [rumour()] };
    const a = mw.markTold(state, "m1", "c1-x", "p1");
    expect(a.events[0].toldUser).toBe("c1-x");
    expect(mw.markTold(a, "m1", "c1-y", "p1")).toBeNull();
    const b = mw.markTold(state, "r1", "c3-x", "p3");
    expect(b.rumours[0].toldUser).toEqual({ letter: "c3-x", by: "p3" });
    expect(mw.cleanRumour(b.rumours[0]).toldUser).toEqual({ letter: "c3-x", by: "p3" });
    expect(mw.markTold(state, "m7", "x", "")).toBeNull();
  });
});

function memHost(files: Record<string, string>) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; spec: Record<string, any> }[] = [];
  return {
    files,
    requests,
    results,
    host: {
      fs: {
        read: (p: string) => { if (!(p in files)) throw new Error("ENOENT " + p); return files[p]!; },
        write: (p: string, s: string) => { files[p] = s; },
        remove: (p: string) => { delete files[p]; },
        list: (dir: string) => Object.keys(files).filter((f) => f.startsWith(dir + "/") && !f.slice(dir.length + 1).includes("/")).map((f) => f.slice(dir.length + 1)),
      },
      llm: { request: (key: string, spec: Record<string, any>) => void requests.push({ key, spec }), results },
    },
  };
}
const files = (state: unknown) => ({
  "letters/config.json": JSON.stringify({ enabled: true }),
  "settings.json": JSON.stringify({ model: "c/default" }),
  "characters/c1/card.json": JSON.stringify({ name: "Ilsa", description: "A ferry captain." }),
  "characters/c3/card.json": JSON.stringify({ name: "Cora", description: "A seamstress." }),
  ["chats/" + CHAT + ".meta.json"]: JSON.stringify({ id: CHAT, characterId: "c1", userName: "Mira" }),
  ["registry/" + CHAT + ".json"]: JSON.stringify({ entities }),
  ["meanwhile/state/" + CHAT + ".json"]: JSON.stringify(state),
  "meanwhile/config.json": JSON.stringify({ enabled: true }),
});

describe("the news letter", () => {
  it("reads the item only for a card that is part of it", () => {
    const m = memHost(files({ events: [ev("m1"), ev("m2", { visibility: "secret" })], rumours: [rumour()] }));
    expect(newsItem(m.host.fs, CHAT, "m1", "c1")).toEqual({ kind: "event", text: "Ilsa sold her ferry to the Guild at dawn.", by: "p1" });
    expect(newsItem(m.host.fs, CHAT, "m1", "c3")).toBeNull();
    expect(newsItem(m.host.fs, CHAT, "m2", "c1")).toBeNull();
    expect(newsItem(m.host.fs, CHAT, "r1", "c3")).toEqual({ kind: "rumour", text: "They say Bram cheats at dice.", by: "p3" });
  });
  it("asks for news in the character's voice; a rumour as gossip", () => {
    const ev1 = buildLetterRequest({ why: "meanwhile", card: { name: "Ilsa" }, recent: [], summary: "", lang: "en", model: "", news: { kind: "event", text: "Ilsa sold her ferry." } });
    expect(ev1.messages[0].content).toContain("What happened to you while the reader was away\nIlsa sold her ferry.");
    const r1 = buildLetterRequest({ why: "meanwhile", card: { name: "Cora" }, recent: [], summary: "", lang: "en", model: "", news: { kind: "rumour", text: "They say Bram cheats." } });
    expect(r1.messages[0].content).toContain("a rumour; you do not know if it is true");
  });
  it("writes a letter that keeps its ref and who wrote it; a gone item is refused", () => {
    const m = memHost(files({ events: [ev("m1")], rumours: [] }));
    const body = { characterId: "c1", chatId: CHAT, why: "meanwhile", ref: "m1", lang: "en" };
    const first = lettersRoute({ method: "POST", path: "/letters/write", query: {}, body }, m.host) as any;
    expect(first.__llmPending).toBe(true);
    m.results.letter = { text: "I sold the old ferry this morning. The Guild paid well, and I already miss her.", model: "c/m" };
    const done = lettersRoute({ method: "POST", path: "/letters/write", query: {}, body, stash: first.stash }, m.host) as any;
    expect(done.json.letter).toMatchObject({ why: "meanwhile", ref: "m1", by: "p1", chatId: CHAT });
    const m2 = memHost(files({ events: [ev("m1", { toldUser: "x" })], rumours: [] }));
    expect((lettersRoute({ method: "POST", path: "/letters/write", query: {}, body }, m2.host) as any).json).toEqual({ ok: false, reason: "no-news" });
    expect((lettersRoute({ method: "POST", path: "/letters/write", query: {}, body: { ...body, ref: "" } }, m2.host) as any).status).toBe(400);
  });
  it("the news route lists items across chats, and told marks them", () => {
    const m = memHost(files({ events: [ev("m1")], rumours: [] }));
    const news = (mw.handleRoute({ method: "GET", path: "/meanwhile/news", query: {} }, m.host) as any).json.news;
    expect(news).toEqual([{ chatId: CHAT, characterId: "c1", ref: "m1", kind: "event", at: 5, by: "p1" }]);
    expect((mw.handleRoute({ method: "POST", path: "/meanwhile/told", body: { chatId: CHAT, ref: "m1", letterId: "c1-x" } }, m.host) as any).json.ok).toBe(true);
    expect((mw.handleRoute({ method: "GET", path: "/meanwhile/news", query: {} }, m.host) as any).json.news).toEqual([]);
  });
});

describe("the client", () => {
  const DAY = 86_400_000;
  const now = 1_000 * DAY;
  const card = (id: string, extra: Record<string, unknown> = {}) => ({ id, isGroup: false, cardExtras: undefined, createdAt: now - 40 * DAY, lastChatAt: 0, ...extra }) as any;
  it("asks news after the idle chats and before the unplayed cards, one per card", () => {
    const out = candidatesFor({
      now, config: { idleDays: 14 }, skip: new Set<string>(),
      characters: [card("a", { lastChatAt: 1 }), card("b", { lastChatAt: 1 }), card("c")],
      chats: [{ id: "ca", characterId: "a", updatedAt: now - 20 * DAY }, { id: "cb", characterId: "b", updatedAt: now - DAY }],
      news: [{ chatId: "cb", characterId: "b", ref: "m1", kind: "event", at: 1 }, { chatId: "ca", characterId: "a", ref: "r1", kind: "rumour", at: 2 }],
    })
    expect(out.map((c) => `${c.why}:${c.characterId}${c.ref ? ":" + c.ref : ""}`)).toEqual(["idle:a", "meanwhile:b:m1", "unplayed:c"]);
  });
  it("reads the news route tolerantly", () => {
    expect(clientNews({ news: [{ chatId: "c", characterId: "a", ref: "m1", kind: "event", at: 1 }, { chatId: "c", characterId: "a", ref: "zz" }] })).toHaveLength(1);
    expect(clientNews(null)).toEqual([]);
  });
});

describe("Litopys after a letter", () => {
  it("a told event and the told rumour version count the player among those who know", () => {
    writeChat(CHAT, [U("m1"), A("m2")], { userName: "Mira" });
    writeJson("registry/" + CHAT + ".json", { chatId: CHAT, from: null, entities: entities.map((e) => ({ ...e, aliases: [] })), apart: [], suggest: [] });
    writeJson("meanwhile/config.json", { v: 1, enabled: true });
    writeJson("meanwhile/state/" + CHAT + ".json", { v: 1, chatId: CHAT, events: [ev("m1", { toldUser: "c1-x" })], rumours: [{ ...rumour(), toldUser: { letter: "c3-x", by: "p3" } }] });
    const host = mockHost().host;
    const facts = L.meanwhileFacts(host.fs, CHAT, (n: string) => n);
    expect(facts[0].knownBy).toEqual(["Ilsa", "Mira"]);
    const rum = L.meanwhileRumours(host.fs, CHAT, (n: string) => n);
    expect(rum.facts[0].knownBy).toEqual(["Bram", "Cora", "Mira"]);
  });
});

describe("the feed for Social (M4)", () => {
  it("local and public events and rumours, never a secret or one about a secret, with names and card ids", () => {
    const state = { events: [ev("m1", { witnesses: ["p2"] }), ev("m2", { visibility: "secret" })], rumours: [rumour({ visibility: "local" }), rumour({ id: "r2", visibility: "secret" })] };
    const items = mw.feedOf(CHAT, state, index);
    expect(items.map((i: any) => [i.id, i.kind, i.people, i.cardIds])).toEqual([
      ["ch1-m1", "event", ["Ilsa", "Bram"], ["c1"]],
      ["ch1-r1", "rumour", ["Bram", "Cora"], ["c3"]],
    ]);
  });
  it("is written after a pass and on a config change, and empty while Meanwhile is off", () => {
    const m = memHost(files({ events: [ev("m1")], rumours: [] }));
    expect(mw.writeFeed(m.host.fs)).toBe(true);
    expect(JSON.parse(m.files["meanwhile/feed.json"]!).items.map((i: any) => i.id)).toEqual(["ch1-m1"]);
    expect(mw.writeFeed(m.host.fs)).toBe(false);
    mw.handleRoute({ method: "PUT", path: "/meanwhile/config", body: { enabled: false } }, m.host);
    expect(JSON.parse(m.files["meanwhile/feed.json"]!).items).toEqual([]);
  });
});
