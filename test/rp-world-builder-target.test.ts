// The World builder (Molfar.Vertep#569): settings, the state view, the events deck and the cast deck work on a saved
// world of the library ({ worldId }) the way they work on a chat ({ chatId }). A saved world has no chat: nothing is read
// from messages, and every write goes back to its library file.
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { handleRoute } from "../plugins/world/plugin.js";

const J = (v: unknown) => JSON.stringify(v);
let root: string;
let results: Record<string, unknown>;
let requests: { key: string; spec: Record<string, any> }[];
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "world-builder-"));
  for (const d of ["characters", "personas", "presets", "regex", "groups", "lorebooks", "chats", "world/library"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "presets", "default.json"), J({ id: "default", name: "Default", prompts: [], prompt_order: [] }));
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
const libFile = (id: string) => JSON.parse(fs.readFileSync(path.join(root, "world", "library", id + ".json"), "utf8"));

const WID = "w-abc123";
const seed = () =>
  fs.writeFileSync(path.join(root, "world", "library", WID + ".json"), J({
    v: 1, id: WID, name: "New Dawn", description: "", at: 1,
    settings: { level: "chronicler" },
    entities: [
      { id: "n1", kind: "group", name: "The Guild", aliases: [], text: "Smiths who keep the old law.", status: "active", uid: 0 },
      { id: "n2", kind: "place", name: "Old Forge", aliases: [], text: "Smoke and anvils.", status: "active", uid: 0 },
    ],
    fronts: [{ id: "f1", name: "The Guild's pride", goal: "Rule the town", clock: 1, size: 6, status: "active" }],
    deck: [{ id: "e1", text: "A stranger asks for the forge." }],
    cast: [],
  }));

describe("a saved world as a route target", () => {
  it("GET /world/state reads the world's own state, with no messages", () => {
    seed();
    const v = world("GET", "/world/state", undefined, { worldId: WID });
    expect(v.records).toBe(2);
    expect(v.fronts).toBe(1);
    expect(v.deck).toBe(1);
    expect(v.settings.level).toBe("chronicler");
    expect(v.sensor).toBe(false);
    expect(v.behind).toEqual({ messages: 0, runs: 0 });
  });

  it("PUT /world/settings saves into the library file and answers the new view", () => {
    seed();
    const v = world("PUT", "/world/settings", { worldId: WID, level: "antagonist", everyN: 4, insert: false });
    expect(v.settings.level).toBe("antagonist");
    expect(v.settings.everyN).toBe(4);
    const f = libFile(WID);
    expect(f.settings.level).toBe("antagonist");
    expect(f.settings.everyN).toBe(4);
    // nothing else of the world moved
    expect(f.entities).toHaveLength(2);
    expect(f.fronts).toHaveLength(1);
    expect(f.deck).toHaveLength(1);
  });

  it("an unknown level is refused, an unknown world is 404", () => {
    seed();
    expect(world("PUT", "/world/settings", { worldId: WID, level: "nonsense" }).error).toBe("unknown or unfinished level");
    expect(world("PUT", "/world/settings", { worldId: "w-nothere1", level: "chronicler" }).error).toBe("no such world");
    expect(world("GET", "/world/state", undefined, { worldId: "../etc" }).error).toBe("no such world");
  });

  it("no chatId and no worldId is the old chatId error", () => {
    expect(world("PUT", "/world/settings", { level: "chronicler" }).error).toBe("chatId required");
    expect(world("GET", "/world/state", undefined, {}).error).toBe("chatId required");
  });

  it("POST /world/deck builds the events deck of the world", () => {
    seed();
    expect(world("POST", "/world/deck", { worldId: WID }).__llmPending).toBe(true);
    expect(requests[0]!.key).toBe("world_deck");
    expect(requests[0]!.spec.messages[0].content).toContain("The Guild");
    for (const k of Object.keys(results)) delete results[k];
    results.world_deck = { text: J({ deck: Array.from({ length: 9 }, (_, i) => ({ text: `Event ${i + 1}.` })) }), model: "b/build", genTimeMs: 10 };
    expect(world("POST", "/world/deck", { worldId: WID })).toEqual({ ok: true, deck: 9 });
    expect(libFile(WID).deck).toHaveLength(9);
    expect(world("GET", "/world/state", undefined, { worldId: WID }).deck).toBe(9);
  });

  it("a failed deck build keeps the old deck", () => {
    seed();
    results.world_deck = { error: { message: "boom", code: "server" }, model: "b/build", genTimeMs: 10 };
    const r = world("POST", "/world/deck", { worldId: WID });
    expect(r.ok).toBe(false);
    expect(libFile(WID).deck).toHaveLength(1);
  });

  it("the cast deck: cards of a saved world are listed, edited and deleted", () => {
    seed();
    const fileCast = [{ id: "c1", name: "Bram", aliases: [], faction: "The Guild", tie: "", want: "to be trusted", text: "A young smith.", at: 1 }];
    const f = libFile(WID);
    fs.writeFileSync(path.join(root, "world", "library", WID + ".json"), J({ ...f, cast: fileCast }));
    const list = world("GET", "/world/cast/cards", undefined, { worldId: WID });
    expect(list.cards).toHaveLength(1);
    expect(list.cards[0].name).toBe("Bram");
    const edited = world("POST", "/world/cast/cards", { worldId: WID, op: "edit", id: list.cards[0].id, text: "A young smith with a limp." });
    expect(edited.cards[0].text).toBe("A young smith with a limp.");
    expect(libFile(WID).cast[0].text).toBe("A young smith with a limp.");
    expect(world("POST", "/world/cast/cards", { worldId: WID, op: "delete", id: list.cards[0].id }).cards).toEqual([]);
    expect(libFile(WID).cast ?? []).toHaveLength(0);
  });

  it("GET /world/cast reads a saved world without a chat", () => {
    seed();
    const s = world("GET", "/world/cast", undefined, { worldId: WID });
    expect(s.replies).toBe(0);
    expect(s.people).toEqual([]);
    expect(s.lorePeople).toBe(0);
  });

  it("a saved world can be added to: a draft over it, accepted into the same file", () => {
    seed();
    // a world saved from a chat keeps where it came from
    fs.writeFileSync(path.join(root, "world", "library", WID + ".json"), J({ ...libFile(WID), from: { chatId: "c9", title: "Old chat" }, backgroundFolderId: "f-abc" }));
    // a peek of a saved world with no draft says so, and makes no draft file
    expect(world("POST", "/world/start", { worldId: WID, peek: true })).toEqual({ ok: true, draft: null });
    expect(fs.existsSync(path.join(root, "world", "library", WID + ".draft.json"))).toBe(false);
    const begun = world("POST", "/world/start", { worldId: WID, begin: true, extend: true, recipe: "interview", answers: { genre: "Steppe fantasy" } });
    expect(begun.worldId).toBe(WID);
    expect(begun.draft.total).toBeGreaterThan(0);
    // the world is still in the saved list, and not in the list of worlds being built
    const listed = world("GET", "/world/library");
    expect(listed.worlds.map((w: any) => w.id)).toEqual([WID]);
    expect(listed.building).toEqual([]);
    // build steps: the first adds a record the world lacks and one it has, the others add nothing
    const step = (text: string) => {
      for (const k of Object.keys(results)) delete results[k];
      results.world_build = { text, model: "b/build", genTimeMs: 10 };
      return world("POST", "/world/start", { worldId: WID });
    };
    let out: any = step(J({ add: [{ kind: "place", name: "Red Tower", text: "A tower." }, { kind: "group", name: "The Guild", text: "Again." }] }));
    for (let i = 1; i < begun.draft.total; i++) out = step(J({ add: [] }));
    expect(out.draft.done).toBe(begun.draft.total);
    const accepted = world("PUT", "/world/draft", { worldId: WID, op: "accept" });
    expect(accepted.ok).toBe(true);
    const f = libFile(WID);
    expect(f.entities.map((e: any) => e.name).sort()).toEqual(["Old Forge", "Red Tower", "The Guild"]);
    expect(f.name).toBe("New Dawn");
    expect(f.from).toEqual({ chatId: "c9", title: "Old chat" });
    expect(f.backgroundFolderId).toBe("f-abc");
    expect(f.fronts).toHaveLength(1);
    expect(fs.existsSync(path.join(root, "world", "library", WID + ".draft.json"))).toBe(false);
  });

  it("discarding an addition leaves the saved world as it was", () => {
    seed();
    const before = fs.readFileSync(path.join(root, "world", "library", WID + ".json"), "utf8");
    world("POST", "/world/start", { worldId: WID, begin: true, extend: true, recipe: "interview", answers: { genre: "x" } });
    const r = world("PUT", "/world/draft", { worldId: WID, op: "discard" });
    expect(r.ok).toBe(true);
    expect(fs.readFileSync(path.join(root, "world", "library", WID + ".json"), "utf8")).toBe(before);
    expect(world("GET", "/world/library").worlds).toHaveLength(1);
  });

  it("extend of a world that does not exist is 404", () => {
    expect(world("POST", "/world/start", { worldId: "w-nothere1", begin: true, extend: true, recipe: "interview" }).error).toBe("no such world");
  });

  it("fronts: add, change, retire, restore, delete, on a saved world (#569)", () => {
    seed();
    const plans = world("GET", "/world/plans", undefined, { worldId: WID });
    expect(plans.fronts).toHaveLength(1);
    expect(plans.deck).toHaveLength(1);
    expect(plans.sizes).toEqual([4, 6, 8]);
    const added = world("PUT", "/world/fronts", { worldId: WID, op: "add", front: { name: "The Wardens", goal: "Close the gate", size: 8, clock: 99 } });
    const w = added.fronts.find((f: any) => f.name === "The Wardens");
    expect(w).toMatchObject({ goal: "Close the gate", size: 8, clock: 8, status: "active", by: "player" });
    expect(libFile(WID).fronts).toHaveLength(2);
    // a name twice, an empty name, an unknown id
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "add", front: { name: "the wardens" } }).code).toBe("clash");
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "add", front: { name: "  " } }).error).toBe("a front needs a name");
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "update", front: { id: "f99", name: "x" } }).error).toBe("no such front");
    // a smaller clock size pulls the clock in
    const small = world("PUT", "/world/fronts", { worldId: WID, op: "update", front: { id: w.id, size: 4 } });
    expect(small.fronts.find((f: any) => f.id === w.id)).toMatchObject({ size: 4, clock: 4 });
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "update", front: { id: w.id, clock: 1, goal: "Open it" } }).fronts.find((f: any) => f.id === w.id)).toMatchObject({ clock: 1, goal: "Open it" });
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "retire", front: { id: w.id } }).fronts.find((f: any) => f.id === w.id).status).toBe("past");
    expect(world("GET", "/world/state", undefined, { worldId: WID }).fronts).toBe(1);
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "restore", front: { id: w.id } }).fronts.find((f: any) => f.id === w.id).status).toBe("active");
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "delete", front: { id: w.id } }).fronts.map((f: any) => f.id)).toEqual(["f1"]);
    expect(libFile(WID).fronts).toHaveLength(1);
  });

  it("fronts: a full list is refused", () => {
    seed();
    for (let i = 0; i < 7; i++) expect(world("PUT", "/world/fronts", { worldId: WID, op: "add", front: { name: "Front " + i } }).fronts).toBeDefined();
    expect(world("PUT", "/world/fronts", { worldId: WID, op: "add", front: { name: "One too many" } }).code).toBe("full");
  });

  it("deck cards: add, edit, delete, on a saved world (#569)", () => {
    seed();
    const added = world("PUT", "/world/deck/cards", { worldId: WID, op: "add", text: "A plague ship docks." });
    expect(added.deck.map((c: any) => c.text)).toEqual(["A stranger asks for the forge.", "A plague ship docks."]);
    const id = added.deck[1].id;
    expect(id).toBe("e2");
    expect(world("PUT", "/world/deck/cards", { worldId: WID, op: "edit", id, text: "A plague ship burns." }).deck[1].text).toBe("A plague ship burns.");
    expect(libFile(WID).deck[1].text).toBe("A plague ship burns.");
    expect(world("PUT", "/world/deck/cards", { worldId: WID, op: "add", text: " " }).error).toBe("a card needs a text");
    expect(world("PUT", "/world/deck/cards", { worldId: WID, op: "edit", id: "e99", text: "x" }).error).toBe("no such card");
    expect(world("PUT", "/world/deck/cards", { worldId: WID, op: "delete", id }).deck).toHaveLength(1);
    expect(world("GET", "/world/state", undefined, { worldId: WID }).deck).toBe(1);
  });

  it("the cast refill on a world writes people for its factions", () => {
    seed();
    expect(world("POST", "/world/cast/refill", { worldId: WID }).__llmPending).toBe(true);
    expect(requests[0]!.key).toBe("world_cast");
  });
});
