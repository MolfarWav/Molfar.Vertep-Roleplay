// What a record can ask of the lorebook scan (Molfar.Vertep#569, phase 4): more keys with a rule, a condition on the scene,
// "stays on", a priority and a folder. They ride on the record as `lore`, entryOf writes them into the entry, and the engine's
// real scanner (wi-test) honours them.
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanLore, handleRoute } from "../plugins/world/plugin.js";

const engineUrl = new URL("../plugins/engine/plugin.js", import.meta.url).href;
const eng = (await import(engineUrl)) as { handleRoute: Function };
const J = (v: unknown) => JSON.stringify(v);

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "world-lore-"));
  for (const d of ["characters/odarka", "personas", "presets", "regex", "groups", "lorebooks", "chats", "world/library"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "presets", "default.json"), J({ id: "default", name: "Default", prompts: [], prompt_order: [] }));
  fs.writeFileSync(path.join(root, "characters", "odarka", "card.json"), J({ spec: "chara_card_v2", name: "Odarka", description: "A witch.", first_mes: "Hi." }));
  fs.writeFileSync(path.join(root, "settings.json"), J({ model: null }));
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
const world = (method: string, p: string, body?: unknown, query: Record<string, string> = {}) => {
  const r = handleRoute({ method, path: p, query, body }, host()) as any;
  return r.json ?? r;
};
const engine = (method: string, p: string, body?: unknown) => (eng.handleRoute({ method, path: p, query: {}, body }, host()) as { json: Record<string, any> }).json;
const WID = "w-abc123";
const seed = () =>
  fs.writeFileSync(path.join(root, "world", "library", WID + ".json"), J({
    v: 1, id: WID, name: "New Dawn", description: "", at: 1, settings: { level: "chronicler" },
    entities: [
      { id: "n1", kind: "person", name: "Anna", aliases: [], text: "Anna the smith keeps the forge.", status: "active", uid: 0 },
      { id: "n2", kind: "place", name: "Old Forge", aliases: ["the forge"], text: "Smoke and anvils.", status: "active", uid: 0 },
    ],
    fronts: [], deck: [], cast: [],
  }));
const libFile = () => JSON.parse(fs.readFileSync(path.join(root, "world", "library", WID + ".json"), "utf8"));
const entryOf = (name: string) => (world("GET", "/world/book", undefined, { worldId: WID }).book.entries as any[]).find((e) => e.title === name);

describe("cleanLore", () => {
  it("keeps the good, drops the rest, and says nothing when nothing is asked", () => {
    expect(cleanLore(undefined)).toBeUndefined();
    expect(cleanLore({})).toBeUndefined();
    expect(cleanLore({ secondaryKeys: [], sticky: 0, order: 100, latch: false })).toBeUndefined();
    const l = cleanLore({
      secondaryKeys: ["forge", "FORGE", " ", "night"], selectiveLogic: "NOT_ANY",
      moreKeys: [{ logic: "bogus", keys: ["a"] }, { logic: "AND_ALL", keys: [] }, 3, ...Array.from({ length: 9 }, () => ({ logic: "NOT_ANY", keys: ["x"] }))],
      sceneFilter: { places: ["Inn"], placesExclude: true, times: ["Night", "teatime"], weather: [] },
      latch: true, sticky: 3.4, order: 150, ignoreBudget: true, folder: "Places\\Taverns/ /A/B/C/D",
    })!;
    expect(l.secondaryKeys).toEqual(["forge", "night"]);
    expect(l.selectiveLogic).toBe("NOT_ANY");
    expect(l.moreKeys).toHaveLength(4);
    expect(l.moreKeys![0]).toEqual({ logic: "AND_ANY", keys: ["a"] });
    expect(l.sceneFilter).toEqual({ places: ["Inn"], placesExclude: true, present: [], presentExclude: false, times: ["night"], weather: [], weatherExclude: false });
    expect(l).toMatchObject({ latch: true, sticky: 3, order: 150, ignoreBudget: true, folder: "Places/Taverns/A/B/C/D" });
  });
  it("a scene filter with no list says nothing", () => {
    expect(cleanLore({ sceneFilter: { places: [], placesExclude: true } })).toBeUndefined();
  });
});

describe("lore on a saved world's records", () => {
  it("is stored with the record, shown by peek, and written into the entry", () => {
    seed();
    const lore = { secondaryKeys: ["forge", "smith"], selectiveLogic: "AND_ALL", sceneFilter: { places: ["Old Forge"], times: ["night"] }, latch: true, sticky: 4, order: 150, folder: "People/Smiths" };
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore } });
    expect(libFile().entities[0].lore).toMatchObject({ secondaryKeys: ["forge", "smith"], latch: true, sticky: 4 });
    expect(world("GET", "/world/peek", undefined, { worldId: WID }).records.find((r: any) => r.id === "n1").lore.folder).toBe("People/Smiths");
    const e = entryOf("Anna");
    expect(e).toMatchObject({ secondaryKeys: ["forge", "smith"], selectiveLogic: "AND_ALL", latch: true, sticky: 4, order: 150, folder: "People/Smiths", keys: ["Anna"] });
    expect(e.sceneFilter.places).toEqual(["Old Forge"]);
    expect(e.sceneFilter.times).toEqual(["night"]);
    // the other record is as before
    expect(entryOf("Old Forge")).toMatchObject({ secondaryKeys: [], selectiveLogic: "AND_ANY", order: 100 });
    expect("latch" in entryOf("Old Forge")).toBe(false);
  });

  it("an empty lore clears it, and a later edit of the text keeps it", () => {
    seed();
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore: { latch: true, ignoreBudget: true } } });
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", text: "Anna the smith, still at the forge." } });
    expect(libFile().entities[0].lore).toEqual({ latch: true, ignoreBudget: true });
    expect(entryOf("Anna").ignoreBudget).toBe(true);
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore: {} } });
    expect(libFile().entities[0].lore).toBeUndefined();
    expect("latch" in entryOf("Anna")).toBe(false);
    expect("ignoreBudget" in entryOf("Anna")).toBe(false);
  });

  it("a record added with lore carries it", () => {
    seed();
    world("PUT", "/world/records", { worldId: WID, op: "add", record: { name: "The Wardens", kind: "group", text: "They close the gate.", lore: { secondaryKeys: ["gate"] } } });
    expect(entryOf("The Wardens").secondaryKeys).toEqual(["gate"]);
  });

  it("a retired record still loses to living ones", () => {
    seed();
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore: { order: 150 } } });
    world("PUT", "/world/records", { worldId: WID, op: "retire", record: { id: "n1" } });
    expect(entryOf("Anna").order).toBe(50);
  });
});

describe("lore on a chat's records", () => {
  it("is written into the chat's world book and cleared again", () => {
    const chatId = engine("POST", "/chats", { characterId: "odarka" }).meta.id as string;
    world("PUT", "/world/records", { chatId, op: "add", record: { name: "Old Forge", kind: "place", text: "Smoke and anvils.", lore: { secondaryKeys: ["anvil"], latch: true, folder: "Places" } } });
    const bookFile = () => JSON.parse(fs.readFileSync(path.join(root, "lorebooks", "world-" + chatId + ".json"), "utf8"));
    const e = () => bookFile().entries.find((x: any) => x.title === "Old Forge");
    expect(e()).toMatchObject({ secondaryKeys: ["anvil"], latch: true, folder: "Places" });
    // the preview of a chat reads the same entries
    expect(world("GET", "/world/book", undefined, { chatId }).book.entries.find((x: any) => x.title === "Old Forge").secondaryKeys).toEqual(["anvil"]);
    const id = world("GET", "/world/peek", undefined, { chatId }).records[0].id;
    world("PUT", "/world/records", { chatId, op: "update", record: { id, lore: {} } });
    expect(e().secondaryKeys).toEqual([]);
    expect("latch" in e()).toBe(false);
    expect("folder" in e()).toBe(false);
  });
});

describe("the real scanner on the book the records make", () => {
  const scan = (text: string, scene?: Record<string, unknown>) => {
    const book = world("GET", "/world/book", undefined, { worldId: WID }).book;
    const out = engine("POST", "/wi-test", { text, books: [book], ...(scene ? { scene } : {}) });
    return (out.fired as any[]).map((f) => f.title ?? f.name ?? String(f.uid));
  };
  it("a plain record fires on its name", () => {
    seed();
    expect(scan("Anna waved.")).toEqual(["Anna"]);
  });
  it("secondary keys with a rule narrow it", () => {
    seed();
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore: { secondaryKeys: ["forge"] } } });
    expect(scan("Anna waved.")).toEqual([]);
    expect(scan("Anna waved at the forge.")).toContain("Anna");
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore: { secondaryKeys: ["market"], selectiveLogic: "NOT_ANY" } } });
    expect(scan("Anna waved at the forge.")).toContain("Anna");
    expect(scan("Anna waved at the market.")).toEqual([]);
  });
  it("a condition on the scene holds the record back, and lets it through", () => {
    seed();
    world("PUT", "/world/records", { worldId: WID, op: "update", record: { id: "n1", lore: { sceneFilter: { times: ["night"] } } } });
    expect(scan("Anna waved.", { time: "day" })).toEqual([]);
    expect(scan("Anna waved.", { time: "night" })).toEqual(["Anna"]);
  });
});
