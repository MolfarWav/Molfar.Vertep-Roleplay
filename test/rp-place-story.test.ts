// The places map writes into the World book (#521): "Out of the story" with its undo, and the story's place added from the map.
// Runs on the real World plugin, so what the DM may and may not do with a retired place is checked here too.
import { describe, expect, it } from "bun:test";
import { applyReport, dmInput, emptyState, handleRoute, hereOf } from "../plugins/world/plugin.js";
import { layoutLevels, withPositions } from "../src/lib/place-map";
import { placeWithRooms, putBack, sceneName, sceneRecord, sceneRetired, takeOut, type EditRecord } from "../src/lib/place-story";
import type { WorldRecord } from "../src/lib/world";

const LONG = "The mill stands by the river. Its wheel broke in the flood. The miller hid a chest under the floor. Nobody has slept there since the fire of the old year. The loft still smells of rye and smoke.";
const rec = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, kind: "place", name, aliases: [] as string[], text: LONG, status: "active", uid: 0, at: 1, ...extra });

function world() {
  const files: Record<string, string> = {
    "chats/c1.meta.json": JSON.stringify({ id: "c1", title: "T", characterId: "odarka" }),
    "chats/c1.jsonl": "",
  };
  const fs = {
    read: (p: string) => {
      if (!(p in files)) throw new Error("ENOENT " + p);
      return files[p]!;
    },
    write: (p: string, v: string) => { files[p] = v; },
    remove: (p: string) => { delete files[p]; },
    list: (dir: string) => Object.keys(files).filter((k) => k.startsWith(dir + "/")).map((k) => k.slice(dir.length + 1)),
  };
  const st: any = {
    ...emptyState("c1"),
    nextId: 6,
    entities: [
      rec("n1", "Старий млин", { aliases: ["The Old Mill"], visits: 3, pinned: true }),
      rec("n2", "Loft", { size: "spot", inside: "Старий млин" }),
      rec("n3", "Cellar", { size: "spot", inside: "The Old Mill", text: "A dry cellar." }),
      rec("n4", "Ferry"),
      rec("n5", "Ferryman", { kind: "person" }),
    ],
    deck: [{ id: "e1", text: "Smoke rises over The Old Mill." }, { id: "e2", text: "The ferry sinks." }],
  };
  files["world/state/c1.json"] = JSON.stringify(st);
  const calls: string[] = [];
  const edit: EditRecord = async (op, record) => {
    calls.push(op + " " + (record.id ?? record.name));
    const r = handleRoute({ method: "PUT", path: "/world/records", body: { chatId: "c1", op, record } } as any, { fs } as any) as any;
    if (r.status >= 400) throw new Error(String(r.json.error));
    return r.json.records as WorldRecord[];
  };
  const state = () => JSON.parse(files["world/state/c1.json"]!);
  const peek = () => (handleRoute({ method: "GET", path: "/world/peek", query: { chatId: "c1" } } as any, { fs } as any) as any).json.records as WorldRecord[];
  return { edit, state, peek, calls };
}
const statuses = (list: WorldRecord[]) => Object.fromEntries(list.map((r) => [r.id, r.status]));

describe("a place taken out of the story", () => {
  it("leaves with its rooms, a room leaves alone, and a person is not a place", () => {
    const w = world();
    const book = w.peek();
    expect(placeWithRooms(book, "n1").map((r) => r.id).sort()).toEqual(["n1", "n2", "n3"]);
    expect(placeWithRooms(book, "n2").map((r) => r.id)).toEqual(["n2"]);
    expect(placeWithRooms(book, "n5")).toEqual([]);
    expect(placeWithRooms(book, "none")).toEqual([]);
  });

  it("is retired in the book, stands on no map, and the undo gives everything back as it was", async () => {
    const w = world();
    const before = w.peek();
    const map = withPositions(null, layoutLevels(before, null, null).layouts[0]!.added);
    const stood = map.nodes.n1;
    const was = placeWithRooms(before, "n1");
    const gone = await takeOut(w.edit, was);
    expect(statuses(gone)).toEqual({ n1: "past", n2: "past", n3: "past", n4: "active", n5: "active" });
    // the record is a short note now
    expect(gone.find((r) => r.id === "n1")!.text.length).toBeLessThan(LONG.length);
    expect(layoutLevels(gone, map, null).layouts[0]!.nodes.map((n) => n.id)).toEqual(["n4"]);

    const back = await putBack(w.edit, was);
    const plain = (list: WorldRecord[]) => [...list].sort((a, b) => a.id.localeCompare(b.id)).map(({ at: _at, by: _by, ...r }) => r);
    expect(plain(back)).toEqual(plain(before));
    expect(back.find((r) => r.id === "n1")!.text).toBe(LONG);
    // it stands where it stood
    const node = layoutLevels(back, map, null).layouts[0]!.nodes.find((n) => n.id === "n1")!;
    expect([node.x, node.y]).toEqual([stood!.x, stood!.y]);
    // a text that was not cut is not written a second time
    expect(w.calls).not.toContain("update n3");
  });

  it("a failure half way brings back what had left", async () => {
    const w = world();
    const was = placeWithRooms(w.peek(), "n1");
    const flaky: EditRecord = (op, r) => (op === "retire" && r.id === was[2]!.id ? Promise.reject(new Error("engine away")) : w.edit(op, r));
    await expect(takeOut(flaky, was)).rejects.toThrow("engine away");
    expect(Object.values(statuses(w.peek()))).toEqual(["active", "active", "active", "active", "active"]);
    expect(w.peek().find((r) => r.id === "n1")!.text).toBe(LONG);
  });

  it("the World DM does not write it again: not by its name, by another case, by an alias or by its id", async () => {
    const w = world();
    await takeOut(w.edit, placeWithRooms(w.peek(), "n1"));
    const st = w.state();
    const note = st.entities.find((e: any) => e.id === "n1").text;
    const n = applyReport(st, {
      add: [
        { kind: "place", name: "Старий млин", text: "The mill works again." },
        { kind: "place", name: "СТАРИЙ МЛИН", text: "The mill works again." },
        { kind: "place", name: "the old mill", text: "The mill works again." },
        { kind: "place", name: "Loft", size: "spot", inside: "Старий млин", text: "A new bed." },
      ],
      update: [{ id: "n1", text: "The mill works again." }, { name: "The Old Mill", text: "The mill works again." }],
    }, { cards: ["Odarka"], userName: "Taras", now: 2 } as any);
    expect(n).toBe(0);
    expect(st.entities.length).toBe(5);
    expect(st.entities.find((e: any) => e.id === "n1")).toMatchObject({ status: "past", text: note });
    // and it is told so
    const input = dmInput({ cards: ["Odarka"], userName: "Taras", entities: st.entities, msgs: [] } as any);
    expect(input).toContain("Retired (finished; do not change): n1 Старий млин, n2 Loft, n3 Cellar.");
  });

  it("the event cards that name it leave the deck and stay away after the undo (the question says so)", async () => {
    const w = world();
    const was = placeWithRooms(w.peek(), "n1");
    await takeOut(w.edit, was);
    await putBack(w.edit, was);
    expect(w.state().deck.map((c: any) => c.id)).toEqual(["e2"]);
  });
});

describe("the story's place the book lacks", () => {
  const sceneOf = (st: any, place: string) => hereOf(st, { place, present: [], chars: {}, objects: [] } as any, [], null as any).place?.name ?? null;

  it("added under its own name, the World finds the story there", async () => {
    const w = world();
    const line = "Harbour market, the fish stalls";
    expect(sceneOf(w.state(), line)).toBeNull();
    expect(sceneName(line)).toBe(line);
    await w.edit("add", sceneRecord(sceneName(line), "Stalls along the pier.", line));
    expect(sceneOf(w.state(), line)).toBe(line);
  });

  it("a shorter name that is in the line needs no alias; another name gets the line as one", async () => {
    const line = "Harbour market, the fish stalls";
    expect(sceneRecord("Harbour market", " Stalls. ", line)).toEqual({ kind: "place", name: "Harbour market", text: "Stalls.", aliases: [] });
    expect(sceneRecord("Базар", "Ряди.", line).aliases).toEqual([line]);
    // three letters are too few for the World to look for them inside the line
    expect(sceneRecord("Inn", "An inn.", "The Inn, upstairs").aliases).toEqual(["The Inn, upstairs"]);
    const w = world();
    await w.edit("add", sceneRecord("Базар", "Ряди.", line));
    expect(sceneOf(w.state(), line)).toBe("Базар");
  });

  it("a long line is cut to what a name holds", () => {
    expect(sceneName("  a   b ")).toBe("a b");
    expect(sceneName("x".repeat(200)).length).toBe(80);
  });

  it("a place of that name that is out of the story is brought back, not added", async () => {
    const w = world();
    expect(sceneRetired(w.peek(), "the old mill!")).toBeNull();
    await takeOut(w.edit, placeWithRooms(w.peek(), "n1"));
    expect(sceneRetired(w.peek(), "the old mill!")?.id).toBe("n1");
    expect(sceneRetired(w.peek(), "")).toBeNull();
    await expect(w.edit("add", sceneRecord("The Old Mill", "x", "The Old Mill"))).rejects.toThrow("a record with this name exists");
    expect(sceneRetired(await w.edit("restore", { id: "n1" }), "the old mill")).toBeNull();
  });
});
