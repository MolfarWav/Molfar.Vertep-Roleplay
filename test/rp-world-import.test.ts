// A world made by hand (user, 2026-12-05): an empty saved world, or one read from a library lorebook. Entries marked as a person,
// place, faction or thing become records (fromEntry, the entry's names, text and conditions); the rest is general lore that stays in
// the book, which the world keeps and copies into the world book of a chat started in it. The optional sorting call only suggests.
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adoptLoreEntries, bookMutes, handleRoute, importEntries, recordFromEntry, writeBook } from "../plugins/world/plugin.js";

const engineUrl = new URL("../plugins/engine/plugin.js", import.meta.url).href;
const eng = (await import(engineUrl)) as { handleRoute: Function };

const J = (v: unknown) => JSON.stringify(v);
let root: string;
let results: Record<string, unknown>;
let requests: { key: string; spec: Record<string, any> }[];

const BOOK = {
  id: "book-eld",
  name: "Eldoria",
  settings: {},
  entries: [
    { uid: 1, title: "Mira Vale", keys: ["Mira", "the healer"], content: "Mira Vale, the village healer.", status: "normal", enabled: true, order: 300, sticky: 2, folder: "People" },
    { uid: 2, title: "Ashford", keys: ["Ashford"], content: "A river town of mills.", constant: true, enabled: true },
    { uid: 3, title: "The Sundering", keys: ["Sundering"], content: "Three hundred years ago the sky broke.", enabled: true },
    { uid: 4, title: "Old note", keys: ["x"], content: "Turned off.", enabled: false },
    { uid: 5, title: "Who knows", keys: ["secret"], content: "The king is a fake.", enabled: true, secret: { knownBy: ["Mira"], cover: "", reveal: [] } },
    { uid: 6, keys: ["Silver Order", "Order"], content: "Knights of the moon.", enabled: true },
  ],
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "world-import-"));
  for (const d of ["characters/odarka", "personas", "presets", "regex", "groups", "lorebooks", "chats", "world/library"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "presets", "default.json"), J({ id: "default", name: "Default", prompts: [], prompt_order: [] }));
  fs.writeFileSync(path.join(root, "characters", "odarka", "card.json"), J({ spec: "chara_card_v2", name: "Odarka", description: "A witch.", first_mes: "Hi." }));
  fs.writeFileSync(path.join(root, "lorebooks", "book-eld.json"), J(BOOK));
  fs.writeFileSync(path.join(root, "settings.json"), J({ model: null }));
  results = {};
  requests = [];
});
afterEach(() => {
  try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ }
});
function host() {
  return {
    fs: {
      root,
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, content: string) => {
        const full = path.resolve(root, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: (key: string, spec: Record<string, any>) => { requests.push({ key, spec }); }, results, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    log: () => {},
  };
}
const world = (method: string, p: string, body?: unknown, query: Record<string, string> = {}) => {
  const r = handleRoute({ method, path: p, query, body }, host()) as any;
  return r.json ?? r;
};
const engine = (method: string, p: string, body?: unknown) => (eng.handleRoute({ method, path: p, query: {}, body }, host()) as { json: Record<string, any> }).json;
const readRel = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const lib = (id: string) => readRel("world/library/" + id + ".json");

describe("an empty world", () => {
  it("is a saved world at once, with the profile's level, and no book", () => {
    const r = world("POST", "/world/import", { name: "  Blank  ", description: "Nothing yet", level: "director", profile: "p-mine" });
    expect(r.ok).toBe(true);
    expect(r.worldId).toMatch(/^w-/);
    const w = lib(r.worldId);
    expect(w).toMatchObject({ name: "Blank", description: "Nothing yet", entities: [], fronts: [] });
    // a built-in profile is its level; a player's own profile id is kept
    expect(w.settings).toMatchObject({ level: "director", profile: "p-mine" });
    expect(w.lorebookIds).toBeUndefined();
    expect(r.worlds.map((x: any) => x.id)).toContain(r.worldId);
    expect(requests.length).toBe(0);
  });
  it("an unknown level becomes living; a missing name becomes World", () => {
    const r = world("POST", "/world/import", { level: "nonsense" });
    expect(lib(r.worldId)).toMatchObject({ name: "World", settings: { level: "living" } });
  });
});

describe("the preview", () => {
  it("lists the enabled entries, a title from the first key, and marks secret and constant", () => {
    const r = world("GET", "/world/import", undefined, { book: "book-eld" });
    expect(r.book).toEqual({ id: "book-eld", name: "Eldoria" });
    expect(r.entries.map((e: any) => e.uid)).toEqual([1, 2, 3, 5, 6]);
    expect(r.entries.find((e: any) => e.uid === 6).title).toBe("Silver Order");
    expect(r.entries.find((e: any) => e.uid === 2).constant).toBe(true);
    expect(r.entries.find((e: any) => e.uid === 5).secret).toBe(true);
    expect(r.entries[0].size).toBe(BOOK.entries[0]!.content.length);
  });
  it("answers 404 for a missing book and never reads a chat's own world book", () => {
    expect(world("GET", "/world/import", undefined, { book: "nope" }).error).toBe("no such lorebook");
    fs.writeFileSync(path.join(root, "lorebooks", "world-c1.json"), J({ id: "world-c1", ownerChatId: "c1", entries: [{ uid: 1, title: "X", content: "y" }] }));
    expect(importEntries(host().fs, "world-c1")).toBeNull();
  });
});

describe("a world from a lorebook", () => {
  const items = [{ uid: 1, kind: "person" }, { uid: 2, kind: "place" }, { uid: 3, kind: "lore" }, { uid: 5, kind: "person" }, { uid: 6, kind: "group" }];
  it("makes records of the marked entries and keeps the book for the rest", () => {
    const r = world("POST", "/world/import", { name: "Eldoria", book: "book-eld", items });
    expect(r.added).toEqual(["Mira Vale", "Ashford", "Silver Order"]);
    // the lore entry and the secret one stay in the book
    expect(r.kept).toBe(2);
    const w = lib(r.worldId);
    expect(w.lorebookIds).toEqual(["book-eld"]);
    const mira = w.entities.find((e: any) => e.name === "Mira Vale");
    expect(mira).toMatchObject({ kind: "person", aliases: ["Mira", "the healer"], text: "Mira Vale, the village healer.", by: "player", fromEntry: { book: "book-eld", uid: 1 } });
    expect(mira.lore).toEqual({ order: 300, sticky: 2, folder: "People" });
    expect(w.entities.find((e: any) => e.name === "Ashford").pinned).toBe(true);
    expect(w.entities.some((e: any) => e.name === "Who knows")).toBe(false);
  });
  it("adds to a saved world, never twice, and drops the book once nothing is left in it", () => {
    const first = world("POST", "/world/import", { name: "Eldoria", book: "book-eld", items: [{ uid: 1, kind: "person" }] });
    const again = world("POST", "/world/import", { worldId: first.worldId, book: "book-eld", items: [{ uid: 1, kind: "person" }, { uid: 2, kind: "place" }] });
    expect(again.added).toEqual(["Ashford"]);
    expect(again.skipped).toEqual(["Mira Vale"]);
    expect(lib(first.worldId).entities.map((e: any) => e.id)).toEqual(["n1", "n2"]);
    // a book with only made entries is not kept: a book without the secret one
    fs.writeFileSync(path.join(root, "lorebooks", "book-two.json"), J({ id: "book-two", name: "Two", entries: [{ uid: 7, title: "Bell Tower", content: "Rings at noon.", enabled: true }] }));
    const two = world("POST", "/world/import", { worldId: first.worldId, book: "book-two", items: [{ uid: 7, kind: "place" }] });
    expect(two.kept).toBe(0);
    expect(lib(first.worldId).lorebookIds).toEqual(["book-eld"]);
  });
  it("a name the world has already is skipped", () => {
    const w = world("POST", "/world/import", { name: "W" });
    const f = lib(w.worldId);
    f.entities = [{ id: "n1", kind: "place", name: "Ashford", aliases: [], text: "Ours.", status: "active", uid: 0 }];
    fs.writeFileSync(path.join(root, "world", "library", w.worldId + ".json"), J(f));
    const r = world("POST", "/world/import", { worldId: w.worldId, book: "book-eld", items: [{ uid: 2, kind: "place" }] });
    expect(r.skipped).toEqual(["Ashford"]);
    expect(lib(w.worldId).entities[0].text).toBe("Ours.");
    expect(world("GET", "/world/import", undefined, { book: "book-eld", worldId: w.worldId }).entries.find((e: any) => e.uid === 2).taken).toBe(true);
  });
  it("the player can take a book away from the world", () => {
    const r = world("POST", "/world/import", { name: "Eldoria", book: "book-eld", items: [] });
    expect(world("PUT", "/world/library", { id: r.worldId, lorebookIds: [] }).worlds[0].lorebookIds).toEqual([]);
    expect(lib(r.worldId).lorebookIds).toBeUndefined();
  });
});

describe("a chat started in the world", () => {
  it("gets the records and a copy of the general lore in its world book; a second carry replaces the copy", () => {
    const r = world("POST", "/world/import", { name: "Eldoria", book: "book-eld", items: [{ uid: 1, kind: "person" }, { uid: 2, kind: "place" }] });
    const chatId = engine("POST", "/chats", { characterId: "odarka" }).meta.id as string;
    expect(world("POST", "/world/carry", { toChatId: chatId, worldId: r.worldId }).ok).toBe(true);
    const book = readRel("lorebooks/world-" + chatId + ".json");
    const lore = book.entries.filter((e: any) => /^lore:/.test(e.memo));
    expect(lore.map((e: any) => e.memo)).toEqual(["lore:book-eld#3", "lore:book-eld#5", "lore:book-eld#6"]);
    expect(lore[0].content).toBe("Three hundred years ago the sky broke.");
    const uids = book.entries.map((e: any) => e.uid);
    expect(new Set(uids).size).toBe(uids.length);
    // the records' entries are muted where the book also fires
    expect(book.mutes).toEqual(["book-eld#1", "book-eld#2"]);
    expect(world("POST", "/world/carry", { toChatId: chatId, worldId: r.worldId, replace: true }).ok).toBe(true);
    expect(readRel("lorebooks/world-" + chatId + ".json").entries.filter((e: any) => /^lore:/.test(e.memo)).length).toBe(3);
  });
  it("a world of lore only still gets a world book", () => {
    const r = world("POST", "/world/import", { name: "Lore only", book: "book-eld", items: [] });
    const chatId = engine("POST", "/chats", { characterId: "odarka" }).meta.id as string;
    expect(world("POST", "/world/carry", { toChatId: chatId, worldId: r.worldId }).ok).toBe(true);
    expect(readRel("lorebooks/world-" + chatId + ".json").entries.length).toBe(5);
    expect(readRel("chats/" + chatId + ".meta.json").worldBookId).toBe("world-" + chatId);
  });
  it("writeBook keeps the copied lore", () => {
    const r = world("POST", "/world/import", { name: "Eldoria", book: "book-eld", items: [{ uid: 1, kind: "person" }] });
    const chatId = engine("POST", "/chats", { characterId: "odarka" }).meta.id as string;
    world("POST", "/world/carry", { toChatId: chatId, worldId: r.worldId });
    const s = readRel("world/state/" + chatId + ".json");
    writeBook(host().fs, s, "t");
    expect(readRel("lorebooks/world-" + chatId + ".json").entries.filter((e: any) => /^lore:/.test(e.memo)).length).toBe(4);
  });
});

describe("adding to the world with the DM", () => {
  it("accepting the draft keeps the world's lorebooks", () => {
    const r = world("POST", "/world/import", { name: "Eldoria", book: "book-eld", items: [{ uid: 1, kind: "person" }] });
    const begun = world("POST", "/world/start", { worldId: r.worldId, begin: true, extend: true, recipe: "interview" });
    expect(begun.ok).toBe(true);
    expect(world("PUT", "/world/draft", { worldId: r.worldId, op: "accept" }).worlds).toBeDefined();
    expect(lib(r.worldId).lorebookIds).toEqual(["book-eld"]);
    expect(lib(r.worldId).entities[0].fromEntry).toMatchObject({ book: "book-eld", uid: 1 });
  });
});

describe("helpers", () => {
  it("a record made from an entry is never offered for a swap, and its entry is muted", () => {
    const en = importEntries(host().fs, "book-eld")!.entries[0]!;
    const rec = recordFromEntry(en, "person", "n1", "book-eld", 1) as any;
    const state = { entities: [rec] };
    expect(adoptLoreEntries(state, [{ book: "book-eld", uid: 1, title: "Mira Vale", text: "..." }])).toBe(0);
    expect(rec.swapWith).toBeUndefined();
    expect(bookMutes(state)).toEqual(["book-eld#1"]);
  });
});

describe("sorting with the build model", () => {
  it("asks once, then maps the answer to the entries; a secret entry stays lore", () => {
    const first = world("POST", "/world/import/kinds", { book: "book-eld" });
    expect(first.__llmPending).toBe(true);
    expect(requests[0]!.key).toBe("world_import");
    expect(requests[0]!.spec.messages[0].content).toContain("[1] Mira Vale (keys: Mira, the healer)");
    results.world_import = { text: J({ kinds: [{ entry: 1, kind: "person" }, { entry: 2, kind: "place" }, { entry: 3, kind: "lore" }, { entry: 4, kind: "person" }, { entry: 5, kind: "group" }, { entry: 9, kind: "thing" }, { entry: 2, kind: "planet" }] }), model: "b/m" };
    const r = world("POST", "/world/import/kinds", { book: "book-eld" }, {});
    expect(r.ok).toBe(true);
    // entry 4 of the call is uid 5 (the secret one: lore); entry 5 is uid 6
    expect(r.kinds).toEqual({ 1: "person", 2: "place", 3: "lore", 5: "lore", 6: "group" });
  });
  it("only the asked entries", () => {
    world("POST", "/world/import/kinds", { book: "book-eld", uids: [3] });
    expect(requests[0]!.spec.messages[0].content).toContain("[1] The Sundering");
    expect(requests[0]!.spec.messages[0].content).not.toContain("Mira");
  });
});
