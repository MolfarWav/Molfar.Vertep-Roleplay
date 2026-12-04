/**
 * #574 follow-up: Relations pairs may name the World DM's named people, not only the characters the Dashboard shows. The view lists them in
 * `world`, the pair route accepts them (the map, the list and "Add pair" read the same pool), and a retired or resting person, a place and a
 * person the Dashboard already shows are not offered.
 */
import { describe, expect, it } from "bun:test";
import * as relations from "../plugins/relations/plugin.js";
import { mapPeople, pairPeople } from "../src/components/dashboard/dash-pair-data";

type Edge = { from: string; to: string; by?: string; rung?: number };
const person = { stats: {}, pulse: {} };
const entity = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, kind: "person", name, aliases: [], text: "", status: "active", uid: 0, ...extra });

function fixture(withWorld = true) {
  const files = new Map<string, string>();
  const put = (key: string, value: unknown) => { files.set(key, JSON.stringify(value)); };
  put("chats/scene.meta.json", { characterId: "anna", userName: "Player", model: "local/mock" });
  put("characters/anna/card.json", { name: "Anna", extensions: { molfar_soul: { v: 1, characters: { Anna: { class: "ally" } } } } });
  put("dashboard/config.json", { mode: "manual", autoSoul: false });
  files.set("chats/scene.jsonl", [{ id: "greeting", role: "char", name: "Anna", text: "Bram waved.", swipe: 0 }].map((m) => JSON.stringify(m)).join("\n"));
  const snap = { turn: 1, chars: { Anna: person, Bram: person, Player: person }, present: ["Anna", "Bram"], edges: [] as Edge[] };
  put("dashboard/state/scene.json", { snapshots: { "greeting#0": snap } });
  if (withWorld) {
    put("world/state/scene.json", {
      v: 1,
      chatId: "scene",
      entities: [
        entity("n1", "Mara"),
        entity("n2", "Corvin", { relation: "family", weight: 2 }),
        entity("n3", "Old Tom", { status: "past" }),
        entity("n4", "Sleeper", { status: "dormant" }),
        entity("n5", "Bram"),
        { id: "l1", kind: "place", name: "Tavern", aliases: [], text: "", status: "active" },
        entity("n6", "Hale", { relation: "rival" }),
        // seen in a real chat: the DM wrote a role as a person
        entity("n7", "Guild courier boy"),
        entity("n8", "Dwarf clerk (north gate)"),
      ],
    });
  }
  const host = {
    fs: {
      read: (key: string) => files.get(key),
      write: (key: string, data: string) => { files.set(key, data); },
      list: (key: string) => [...files.keys()].filter((file) => file.startsWith(`${key}/`)).map((file) => file.slice(key.length + 1)),
      remove: (key: string) => { files.delete(key); },
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: () => {}, results: {} },
    log: () => {},
  };
  const call = (method: string, path: string, body?: Record<string, unknown>, query?: Record<string, string>) => relations.handleRoute({ method, path, body, query }, host);
  const get = () => call("GET", "/dashboard/state", undefined, { chatId: "scene", view: "1" }).json.view;
  const save = (body: Record<string, unknown>) => call("POST", "/dashboard/pair", { chatId: "scene", from: "Anna", to: "Corvin", rung: 3, ties: [], ...body });
  return { get, save };
}

describe("World people in the Relations pool", () => {
  it("the view lists active named people of the World that the Dashboard does not show, heaviest first", () => {
    const view = fixture().get();
    expect(view.order).toContain("Anna");
    expect(view.world).toEqual(["Corvin", "Hale", "Mara"]);
  });

  it("a chat with no World has an empty list", () => {
    expect(fixture(false).get().world).toEqual([]);
  });

  it("a pair with a World person is saved and comes back with the view", () => {
    const f = fixture();
    const result = f.save({});
    expect(result.json.ok).toBe(true);
    expect(result.json.edges.find((e: Edge) => e.from === "Anna" && e.to === "Corvin")).toMatchObject({ by: "player", rung: 3 });
    expect(f.get().edges.some((e: Edge) => e.from === "Anna" && e.to === "Corvin")).toBe(true);
    expect(f.get().world).toContain("Corvin");
  });

  it("a retired, resting or unknown name and a place are refused; the player is still refused", () => {
    const f = fixture();
    for (const to of ["Old Tom", "Sleeper", "Tavern", "Nobody", "Player", "Guild courier boy"]) expect(f.save({ to }).json.ok).toBe(false);
  });
});

describe("pairPeople and mapPeople", () => {
  const view = { order: ["Anna", "user", "Bram"], world: ["Corvin", "Bram", "Mara"] } as never;
  it("the pool is the Dashboard's people, then the World's, with no repeat and no user", () => {
    expect(pairPeople(view)).toEqual(["Anna", "Bram", "Corvin", "Mara"]);
    expect(pairPeople({ order: ["Anna", "Bram"] } as never)).toEqual(["Anna", "Bram"]);
  });
  it("the map takes people in the scene first, then people with a pair, then the rest, 12 at most", () => {
    const people = ["Anna", "Bram", "Corvin", "Mara", "Hale"];
    const pair = { id: "x", a: "Hale", b: "Mara" };
    expect(mapPeople(people, ["Bram"], [pair])).toEqual(["Bram", "Mara", "Hale", "Anna", "Corvin"]);
    const many = Array.from({ length: 20 }, (_, i) => `P${i}`);
    expect(mapPeople(many, [], [{ id: "y", a: "P19", b: "P18" }]).slice(0, 2)).toEqual(["P18", "P19"]);
    expect(mapPeople(many, [], [])).toHaveLength(12);
  });
});

describe("looksNamed", () => {
  const { looksNamed } = relations as unknown as { looksNamed: (s: string) => boolean };
  it("takes names and refuses roles, brackets and long phrases", () => {
    for (const ok of ["Mira Dane", "Owen Pike", "Hale", "Мира Дейн", "Ludwig von Berg", "Taras", "田中"]) expect(looksNamed(ok)).toBe(true);
    for (const no of ["Guild courier boy", "Dwarf clerk (north gate)", "Guild auditor", "dwarf clerk", "", "A B C D E F"]) expect(looksNamed(no)).toBe(false);
  });
});
