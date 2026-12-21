// The world package (docs/WORLD-PACKAGE.md): the pure reading of the file (src/lib/world-package.ts) with the fixture, and the
// World DM route that saves its world (POST /world/library/package), with the opening a chat started in it is offered.
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chatTarget, compileCardFromProfile, groupMemberIds, nearestSize, parseWorldPackage, personaFields, worldBody, PACKAGE_LIMITS } from "../src/lib/world-package";
import { handleRoute } from "../plugins/world/plugin.js";

const FIXTURE = JSON.parse(fs.readFileSync(path.join(import.meta.dir, "fixtures", "world-package-v1.json"), "utf8"));
const clone = () => JSON.parse(JSON.stringify(FIXTURE));
const parse = (raw: unknown) => {
  const r = parseWorldPackage(raw);
  if (!r.ok) throw new Error(r.error);
  return r.pkg;
};

describe("reading a package", () => {
  it("refuses a wrong format or version, with a message", () => {
    expect(parseWorldPackage({ format: "something", v: 1 })).toMatchObject({ ok: false });
    expect(parseWorldPackage(null)).toMatchObject({ ok: false });
    const v2 = parseWorldPackage({ format: "vertep.world-package", v: 2 });
    expect(v2.ok).toBe(false);
    if (!v2.ok) expect(v2.error).toContain("version 2");
  });

  it("reads the fixture whole", () => {
    const pkg = parse(FIXTURE);
    expect(pkg.source).toEqual({ app: "fixture", title: "The Salt Road", exportedAt: "2026-12-21T12:00:00Z" });
    expect(pkg.persona).toMatchObject({ key: "hero", name: "Tarn", title: "Captain of the Grey Lantern band" });
    expect(pkg.cards.map((c) => [c.key, c.name])).toEqual([["mira", "Mira"], ["oskar", "Oskar"]]);
    expect(pkg.cards[0]!.avatar).toStartWith("data:image/png;base64,");
    expect(pkg.lorebooks).toHaveLength(1);
    expect(pkg.lorebooks[0]).toMatchObject({ key: "lore", name: "The Salt Road: lore" });
    expect(pkg.world!.level).toBe("living");
    expect(pkg.world!.entities).toHaveLength(5);
    expect(pkg.world!.fronts).toEqual([
      { name: "Raiders in the dunes", goal: "take a caravan before it reaches the gate", clock: 2, size: 6 },
      { name: "Vey's debt", goal: "get rid of the band before they press for payment", clock: 1, size: 4 },
    ]);
    expect(pkg.world!.deck).toHaveLength(2);
    expect(pkg.world!.lorebooks).toEqual(["lore"]);
    expect(pkg.world!.opening!.firstMessage).toContain("Vey's seal");
    expect(pkg.group).toEqual({ name: "The Grey Lantern band", members: ["mira", "oskar"], generationMode: "narrator" });
    expect(pkg.chat).toEqual({ persona: "hero", with: "group" });
    expect(pkg.notes).toEqual([]);
  });

  it("links the records' keys to the names of the records they name", () => {
    const e = parse(FIXTURE).world!.entities;
    const by = (n: string) => e.find((x) => x.name === n)!;
    expect(by("The Drowned Lamp")).toMatchObject({ inside: "Westmere", size: "spot" });
    expect(by("The Brine Guild").members).toEqual(["Magistrate Vey"]);
    expect(by("The guild seal").holder).toBe("Magistrate Vey");
    // "wary" is not one of the World DM's relations: dropped, the record stays
    expect(by("Magistrate Vey").relation).toBeUndefined();
  });

  it("drops a key that names nothing, or a record of the wrong kind, and skips unknown kinds", () => {
    const raw = clone();
    raw.world.entities.push(
      { key: "x1", kind: "monster", name: "A wyrm", text: "?" },
      { key: "box", kind: "thing", name: "A box", text: "", place: "nowhere", holder: "westmere" },
      { key: "hall", kind: "place", name: "Hall", text: "", inside: "vey", members: ["guild", "vey", "ghost"] },
      { kind: "person", name: "Gone one", text: "x".repeat(5000), status: "gone", relation: "ally", pinned: true },
    );
    const pkg = parse(raw);
    const e = pkg.world!.entities;
    expect(e.some((x) => x.name === "A wyrm")).toBe(false);
    const box = e.find((x) => x.name === "A box")!;
    expect(box.holder).toBeUndefined();
    expect(box.place).toBeUndefined();
    const hall = e.find((x) => x.name === "Hall")!;
    expect(hall.inside).toBeUndefined();
    expect(hall.members).toEqual(["Magistrate Vey"]);
    const gone = e.find((x) => x.name === "Gone one")!;
    expect(gone).toMatchObject({ status: "past", relation: "ally", pinned: true });
    expect(gone.text).toHaveLength(PACKAGE_LIMITS.entityText);
    expect(pkg.notes.join("\n")).toContain("unknown kind");
  });

  it("cuts lists and texts to the limits, never refuses", () => {
    const raw = clone();
    raw.cards = Array.from({ length: 30 }, (_, i) => ({ key: "c" + i, card: { name: "C" + i } }));
    raw.world.fronts = Array.from({ length: 11 }, (_, i) => ({ name: "F" + i, goal: "g".repeat(500), clock: 99, size: i }));
    raw.world.deck = Array.from({ length: 30 }, (_, i) => ({ text: "e" + i + "x".repeat(500) }));
    raw.world.entities = Array.from({ length: 320 }, (_, i) => ({ kind: "place", name: "P" + i, aliases: Array.from({ length: 10 }, (_, k) => "a" + k), text: "" }));
    raw.world.name = "N".repeat(200);
    raw.world.opening.scenario = "s".repeat(9000);
    raw.lorebooks[0].book.entries = Array.from({ length: 700 }, (_, i) => ({ uid: i, keys: ["k"], content: "c" }));
    raw.group.members = Array.from({ length: 15 }, (_, i) => "c" + i);
    const pkg = parse(raw);
    expect(pkg.cards).toHaveLength(24);
    expect(pkg.world!.fronts).toHaveLength(8);
    expect(pkg.world!.fronts[0]!.goal).toHaveLength(300);
    // size: the nearest of 4, 6, 8; clock: 0 to size
    expect(pkg.world!.fronts.map((f) => f.size)).toEqual([4, 4, 4, 4, 4, 6, 6, 8]);
    expect(pkg.world!.fronts.every((f) => f.clock === f.size)).toBe(true);
    expect(pkg.world!.deck).toHaveLength(24);
    expect(pkg.world!.deck[0]!.text).toHaveLength(400);
    expect(pkg.world!.entities).toHaveLength(300);
    expect(pkg.world!.entities[0]!.aliases).toHaveLength(6);
    expect(pkg.world!.name).toHaveLength(PACKAGE_LIMITS.worldName);
    expect(pkg.world!.opening!.scenario).toHaveLength(PACKAGE_LIMITS.scenario);
    expect((pkg.lorebooks[0]!.book.entries as unknown[]).length).toBe(600);
    expect(pkg.group!.members).toHaveLength(12);
    expect(pkg.notes.length).toBeGreaterThan(3);
  });

  it("reads clock sizes to the nearest one", () => {
    expect([3, 5, 7, 9, "x", -2].map(nearestSize)).toEqual([4, 6, 8, 8, 6, 4]);
  });

  it("leaves a bad avatar out, and a level it does not know becomes living", () => {
    const raw = clone();
    raw.cards[0].avatar = "https://example.com/a.png";
    raw.world.settings.level = "chaos-plus";
    raw.group.generationMode = "shout";
    const pkg = parse(raw);
    expect(pkg.cards[0]!.avatar).toBeUndefined();
    expect(pkg.world!.level).toBe("living");
    expect(pkg.group!.generationMode).toBe("narrator");
  });

  it("is a card import when it has only cards", () => {
    const pkg = parse({ format: "vertep.world-package", v: 1, cards: [{ card: { name: "Solo" } }] });
    expect(pkg).toMatchObject({ persona: null, world: null, group: null, lorebooks: [] });
    expect(pkg.cards[0]).toMatchObject({ key: null, name: "Solo" });
  });
});

describe("profiles", () => {
  it("compiles an empty description and personality from the card's profile, and stamps it", () => {
    const card = parse(FIXTURE).cards[0]!.card;
    const out = compileCardFromProfile(card) as Record<string, any>;
    expect(out.description).toContain("scout");
    expect(out.description).toContain("salt flats");
    expect(out.personality).toContain("quiet");
    expect(out.extensions.molfar_profile.compiled.hash).toMatch(/^[0-9a-f]{8}$/);
    // the input is not changed
    expect((card as Record<string, any>).description).toBe("");
  });

  it("keeps a written description, and leaves a card without a profile alone", () => {
    const card = { ...clone().cards[0].card, description: "Mine." };
    const out = compileCardFromProfile(card) as Record<string, any>;
    expect(out.description).toBe("Mine.");
    expect(out.personality).toContain("quiet");
    expect(out.extensions.molfar_profile.compiled).toBeUndefined();
    const plain = { name: "Plain", description: "" };
    expect(compileCardFromProfile(plain)).toBe(plain);
  });

  it("works on a card under `data`", () => {
    const flat = clone().cards[1].card;
    const out = compileCardFromProfile({ spec: "chara_card_v2", data: flat }) as Record<string, any>;
    expect(out.spec).toBe("chara_card_v2");
    expect(out.data.description).toContain("healer");
  });

  it("compiles the persona's description from its profile when it is empty", () => {
    const p = personaFields(parse(FIXTURE).persona!);
    expect(p.name).toBe("Tarn");
    expect(p.description).toContain("sellsword captain");
    expect(p.description).toContain("Westmere");
    expect(p.profile).toBeDefined();
  });
});

describe("linking new ids", () => {
  const pkg = parse(FIXTURE);
  const cardIds = new Map([["mira", "mira-1"], ["oskar", "oskar-1"]]);

  it("gives the world its books' new ids and the group its cards' new ids", () => {
    const body = worldBody(pkg.world!, new Map([["lore", "book_9"]]));
    expect(body.lorebookIds).toEqual(["book_9"]);
    expect(body.opening).toEqual(pkg.world!.opening!);
    expect(worldBody(pkg.world!, new Map()).lorebookIds).toEqual([]);
    expect(groupMemberIds(pkg.group!, new Map([["mira", "mira-1"]]))).toEqual(["mira-1"]);
  });

  it("opens the chat with the group or one card, as the persona", () => {
    const ids = { groupId: "grp_1", cardIds, allCardIds: ["mira-1", "oskar-1"], personaId: "pers_1" };
    expect(chatTarget(pkg, ids)).toEqual({ charId: "grp_1", personaId: "pers_1" });
    expect(chatTarget({ ...pkg, chat: { persona: "hero", with: "oskar" } }, ids)).toEqual({ charId: "oskar-1", personaId: "pers_1" });
    expect(chatTarget({ ...pkg, chat: { persona: "someone", with: "nobody" } }, ids)).toEqual({ charId: null, personaId: null });
    expect(chatTarget({ ...pkg, chat: { persona: null, with: null } }, { ...ids, groupId: null, allCardIds: ["mira-1"] })).toEqual({ charId: "mira-1", personaId: "pers_1" });
  });
});

// ---------- the World DM route ----------
const J = (v: unknown) => JSON.stringify(v);
let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "world-package-"));
  for (const d of ["characters/mira", "personas", "presets", "groups", "lorebooks", "chats", "world/library"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "presets", "default.json"), J({ id: "default", name: "Default", prompts: [], prompt_order: [] }));
  fs.writeFileSync(path.join(root, "characters", "mira", "card.json"), J({ spec: "chara_card_v2", name: "Mira", description: "A scout.", first_mes: "Hi." }));
  fs.writeFileSync(path.join(root, "lorebooks", "book_9.json"), J({ id: "book_9", name: "Lore", settings: {}, entries: [{ uid: 1, keys: ["tithe"], content: "A tenth of the salt.", enabled: true }] }));
  fs.writeFileSync(path.join(root, "settings.json"), J({ model: null }));
  const meta = { id: "chat-1", title: "Road", characterId: "mira", groupId: null, personaId: null, userName: "Tarn", lorebookIds: [], createdAt: 1, updatedAt: 1 };
  fs.writeFileSync(path.join(root, "chats", "chat-1.meta.json"), J(meta));
  fs.writeFileSync(path.join(root, "chats", "chat-1.jsonl"), J({ id: "g1", role: "char", name: "Mira", text: "Hi.", swipes: ["Hi."], swipe: 0, greeting: true }) + "\n");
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
    llm: { request: () => {}, results: {}, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    log: () => {},
  };
}
const world = (method: string, p: string, body?: unknown) => {
  const r = handleRoute({ method, path: p, query: {}, body }, host()) as any;
  return r.json ?? r;
};
const lib = (id: string) => JSON.parse(fs.readFileSync(path.join(root, "world/library", id + ".json"), "utf8"));

describe("POST /world/library/package", () => {
  it("saves the package's world with records, fronts, deck, books and opening", () => {
    const body = worldBody(parse(FIXTURE).world!, new Map([["lore", "book_9"]]));
    const r = world("POST", "/world/library/package", body);
    expect(r).toMatchObject({ ok: true, records: 5, fronts: 2, deck: 2 });
    const w = lib(r.id);
    expect(w).toMatchObject({ name: "The Salt Road", from: null, lorebookIds: ["book_9"], settings: { level: "living" } });
    expect(w.entities.map((e: any) => e.id)).toEqual(["n1", "n2", "n3", "n4", "n5"]);
    expect(w.entities.find((e: any) => e.name === "The Drowned Lamp")).toMatchObject({ kind: "place", size: "spot", inside: "Westmere", by: "player", status: "active" });
    expect(w.entities.find((e: any) => e.name === "The guild seal")).toMatchObject({ holder: "Magistrate Vey" });
    expect(w.fronts.map((f: any) => [f.id, f.clock, f.size, f.status])).toEqual([["f1", 2, 6, "active"], ["f2", 1, 4, "active"]]);
    expect(w.deck.map((c: any) => c.id)).toEqual(["e1", "e2"]);
    expect(w.opening.scenario).toContain("Grey Lantern");
    // the list row says the world has an opening
    expect(r.worlds.find((x: any) => x.id === r.id).opening).toBe(true);
  });

  it("drops a book id that is not in the library, and a world name too long is cut", () => {
    const r = world("POST", "/world/library/package", { name: "x".repeat(200), lorebookIds: ["book_9", "book_gone"], entities: [{ kind: "dragon", name: "Bad" }] });
    const w = lib(r.id);
    expect(w.lorebookIds).toEqual(["book_9"]);
    expect(w.name.length).toBeLessThanOrEqual(60);
    expect(w.entities).toEqual([]);
    expect(w.opening).toBeUndefined();
  });

  it("keeps the opening through a rename, and a chat started in the world is offered it", () => {
    const r = world("POST", "/world/library/package", worldBody(parse(FIXTURE).world!, new Map()));
    world("PUT", "/world/library", { id: r.id, name: "Renamed" });
    expect(lib(r.id).opening.firstMessage).toContain("Snow hisses");
    const carried = world("POST", "/world/carry", { toChatId: "chat-1", worldId: r.id });
    expect(carried.ok).toBe(true);
    expect(carried.opening).toEqual(lib(r.id).opening);
    // a world without one answers none
    const bare = world("POST", "/world/library/package", { name: "Bare", entities: [{ kind: "place", name: "Somewhere", text: "" }] });
    const again = world("POST", "/world/carry", { toChatId: "chat-1", worldId: bare.id, replace: true });
    expect(again.opening).toBeUndefined();
  });
});
