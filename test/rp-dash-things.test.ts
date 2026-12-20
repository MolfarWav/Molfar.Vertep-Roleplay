/**
 * Entity registry phase B1: every thing of the Dashboard (worn, held, lying in the scene) has one registry id (o1, o2 ...)
 * that follows it, and the scene's place has a place id (l1 ...). A thing is in one place only; the objects of a place the
 * story left wait under its id; a state from before the ids is migrated once.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-things-"));
  for (const d of ["chats", "dashboard", "litopys", "groups"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false }));
});
afterEach(() => {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {}
});

function mockHost(replies: string[] = []) {
  const results: Record<string, unknown> = {};
  let pending: string[] = [];
  const queue = replies.slice();
  const requests: { key: string; req: any }[] = [];
  const host = {
    fs: {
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
    llm: {
      request: (key: string, req: any) => {
        pending.push(key);
        requests.push({ key, req });
      },
      results,
      embed: () => {},
      embedResults: {},
    },
    net: { request: () => {}, results: {} },
    log: () => {},
  };
  const answer = () => {
    for (const k of Object.keys(results)) delete results[k];
    for (const key of pending) {
      const next = queue.shift();
      if (next === undefined) throw new Error("no scripted reply left for " + key);
      results[key] = { text: next, model: "mock/sensor", usage: { input: 100, output: 20 }, genTimeMs: 42 };
    }
    pending = [];
  };
  return { host, answer, requests, push: (...r: string[]) => queue.push(...r) };
}
type Mock = ReturnType<typeof mockHost>;

function drive(mock: Mock, req: { method: string; path: string; body?: unknown; query?: Record<string, string> }) {
  const call: any = { query: {}, ...req };
  for (const k of Object.keys(mock.host.llm.results)) delete (mock.host.llm.results as any)[k];
  let out = P.handleRoute(call, mock.host) as any;
  for (let pass = 0; out?.__llmPending && pass < 3; pass++) {
    if (out.stash) call.stash = out.stash;
    mock.answer();
    out = P.handleRoute(call, mock.host);
  }
  return out;
}

type Msg = { id: string; role: string; name?: string; text: string; swipe?: number };
function chat(id: string, turns: number) {
  const msgs: Msg[] = [];
  for (let i = 0; i < turns; i++) msgs.push({ id: "u" + i, role: "user", name: "You", text: "Go on " + i + "." }, { id: "a" + i, role: "char", name: "Aria", text: "She does something " + i + ".", swipe: 0 });
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ title: "Chat " + id, userName: "You", model: "chat/model", updatedAt: Date.now() }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}

const stateFile = (id: string) => path.join(root, "dashboard/state", id + ".json");
const readState = (id: string) => JSON.parse(fs.readFileSync(stateFile(id), "utf8"));
const readRegistry = (id: string) => JSON.parse(fs.readFileSync(path.join(root, "registry", id + ".json"), "utf8"));
const snaps = (id: string) => Object.values(readState(id).snapshots as Record<string, any>).sort((a, b) => a.turn - b.turn);
const lastSnap = (id: string) => snaps(id).at(-1);

/** A story with the same people in every turn: each call is one more turn with the scripted sensor report. */
function story() {
  const mock = mockHost();
  let turn = 0;
  const play = (o: Record<string, unknown>) => {
    chat("c1", ++turn);
    mock.push(JSON.stringify({ minutes: 5, present: ["Aria", "Bram"], ...o }));
    const out = drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send" } });
    expect(out.json.ok).toBe(true);
    return lastSnap("c1");
  };
  const lastPrompt = () => String(mock.requests.at(-1)!.req.messages[0].content);
  return { mock, play, lastPrompt };
}
const itemsOf = (snap: any, who: string) => (snap.chars[who]?.items ?? []).map((i: any) => i.id + " " + i.text);
const objectsOf = (snap: any) => (snap.layout.objects ?? []).map((o: any) => o.id + " " + o.item + (o.where ? " (" + o.where + ")" : ""));

describe("a thing keeps one registry id", () => {
  it("the sensor input tells a thread (t1) from a thing (o1)", () => {
    const { play, lastPrompt } = story();
    play({ chars: { Bram: { holding: { see: [{ text: "axe" }] } } }, threads: { open: [{ id: null, text: "Who has the key?" }] } });
    play({ chars: { Aria: { mood: "calm" } } });
    const text = lastPrompt();
    expect(text).toContain("Holding: o1 axe");
    expect(text).toContain('Open threads: t1 [side] "Who has the key?"');
    expect(text).not.toMatch(/\bt[0-9]+ axe/);
    expect(text).not.toMatch(/\bo[0-9]+ \[/);
  });
  it("taken off with a place and picked up again: the same id, in the registry and in the Previous state", () => {
    const { play, lastPrompt } = story();
    let snap = play({ chars: { Aria: { outfit: { see: [{ text: "white sneakers" }, { text: "grey skirt" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual(["o1 white sneakers", "o2 grey skirt"]);
    snap = play({ chars: { Aria: { outfit: { off: [{ id: "o1", where: "at the entrance" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual(["o2 grey skirt"]);
    expect(objectsOf(snap)).toEqual(["o1 white sneakers (at the entrance)"]);
    snap = play({ chars: { Aria: { mood: "calm" } } });
    expect(lastPrompt()).toContain("Wearing: o2 grey skirt");
    expect(lastPrompt()).toContain("Objects here: o1 white sneakers (at the entrance).");
    // she puts them on again by their id
    snap = play({ chars: { Aria: { outfit: { see: [{ id: "o1" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual(["o2 grey skirt", "o1 white sneakers"]);
    expect(objectsOf(snap)).toEqual([]);
    const reg = readRegistry("c1");
    expect(reg.entities.filter((e: any) => e.kind === "thing").map((e: any) => e.id)).toEqual(["o1", "o2"]);
  });

  it("an axe handed from one character to another moves its id", () => {
    const { play } = story();
    play({ chars: { Aria: { holding: { see: [{ text: "an axe" }] } } } });
    const snap = play({ chars: { Aria: { holding: { off: [{ id: "o1" }] } }, Bram: { holding: { see: [{ id: "o1" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual([]);
    expect(itemsOf(snap, "Bram")).toEqual(["o1 an axe"]);
    expect(objectsOf(snap)).toEqual([]);
  });

  it("a see on the receiver alone is enough: the thing leaves the giver, and is never held twice", () => {
    const { play } = story();
    play({ chars: { Aria: { holding: { see: [{ text: "an axe" }] } } } });
    const snap = play({ chars: { Bram: { holding: { see: [{ id: "o1" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual([]);
    expect(itemsOf(snap, "Bram")).toEqual(["o1 an axe"]);
    expect(snap.chars.Aria.holding).toBeNull();
  });

  it("a thing is never both held and lying around: picked up from the floor by id, or reported lying while held", () => {
    const { play } = story();
    play({ chars: { Aria: { holding: { see: [{ text: "an axe" }] } } } });
    let snap = play({ chars: { Aria: { holding: { off: [{ id: "o1", where: "on the floor" }] } } } });
    expect(objectsOf(snap)).toEqual(["o1 an axe (on the floor)"]);
    snap = play({ chars: { Bram: { holding: { see: [{ id: "o1" }] } } } });
    expect(objectsOf(snap)).toEqual([]);
    expect(itemsOf(snap, "Bram")).toEqual(["o1 an axe"]);
    // the sensor lists it among the objects again by mistake: the holder wins
    snap = play({ objects: { add: [{ id: "o1", where: "on the table" }, { text: "axe", where: "on the table" }] } });
    expect(objectsOf(snap)).toEqual([]);
    expect(itemsOf(snap, "Bram")).toEqual(["o1 an axe"]);
  });

  it("off without where takes the thing off her and invents no place", () => {
    const { play } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "red scarf" }] } } } });
    const snap = play({ chars: { Aria: { outfit: { off: [{ id: "o1" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual([]);
    expect(objectsOf(snap)).toEqual([]);
    expect(snap.chars.Aria.outfit).toBeNull();
  });

  it("words without an id find the lying thing; an object add by words after an off without where is the same thing", () => {
    const { play } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "white sneakers" }] } } } });
    let snap = play({ chars: { Aria: { outfit: { off: [{ id: "o1" }] } } }, objects: { add: [{ text: "sneakers", where: "by the door" }] } });
    expect(objectsOf(snap)).toEqual(["o1 white sneakers (by the door)"]);
    // she picks them up again, said in words only
    snap = play({ chars: { Aria: { holding: { see: [{ text: "sneakers" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual(["o1 white sneakers"]);
    expect(objectsOf(snap)).toEqual([]);
    // a new object is new; move and remove work by id
    snap = play({ objects: { add: [{ text: "oil lamp", where: "on the shelf" }] } });
    expect(objectsOf(snap)).toEqual(["o2 oil lamp (on the shelf)"]);
    snap = play({ objects: { move: [{ id: "o2", where: "on the table" }] } });
    expect(objectsOf(snap)).toEqual(["o2 oil lamp (on the table)"]);
    snap = play({ objects: { remove: ["o2"] } });
    expect(objectsOf(snap)).toEqual([]);
  });

  it("the older sensor formats still work: { add, remove } for clothes, { item } for objects", () => {
    const { play } = story();
    play({ chars: { Aria: { outfit: { add: ["pink cardigan", "grey jeans"] } } }, objects: { add: [{ item: "armchair", where: "by the window" }] } });
    const snap = play({ chars: { Aria: { outfit: { remove: ["cardigan"] } } }, objects: { add: [{ item: "cardigan", where: "on the sofa" }], remove: ["armchair"] } });
    expect(itemsOf(snap, "Aria")).toEqual(["o2 grey jeans"]);
    expect(objectsOf(snap)).toEqual(["o1 pink cardigan (on the sofa)"]);
  });
});

describe("places", () => {
  it("the place id is kept, a respelling of the same place is not a move, another place is", () => {
    const { play } = story();
    let snap = play({ place: "the hall", objects: { add: [{ text: "oil lamp", where: "on the shelf" }] } });
    expect(snap.clock.placeId).toBe("l1");
    snap = play({ place: "hall" });
    expect(snap.clock.placeId).toBe("l1");
    expect(objectsOf(snap)).toEqual(["o1 oil lamp (on the shelf)"]);
    snap = play({ place: "the garden" });
    expect(snap.clock.placeId).toBe("l2");
    expect(objectsOf(snap)).toEqual([]);
    expect(readRegistry("c1").entities.filter((e: any) => e.kind === "place").map((e: any) => e.id)).toEqual(["l1", "l2"]);
  });

  it("leaving a place keeps its objects under the place id, and coming back returns them; a thing taken along is not left behind", () => {
    const { play } = story();
    play({ place: "the hall", objects: { add: [{ text: "oil lamp", where: "on the shelf" }, { text: "brass key", where: "on the floor" }] } });
    let snap = play({ place: "the garden", objects: { add: [{ text: "watering can", where: "by the gate" }] } });
    expect(objectsOf(snap)).toEqual(["o3 watering can (by the gate)"]);
    expect(snap.layout.byPlace.l1.map((o: any) => o.id)).toEqual(["o1", "o2"]);
    // back in the hall: its objects are there again, the garden's wait
    snap = play({ place: "the hall" });
    expect(objectsOf(snap)).toEqual(["o1 oil lamp (on the shelf)", "o2 brass key (on the floor)"]);
    expect(snap.layout.byPlace.l2.map((o: any) => o.id)).toEqual(["o3"]);
    expect(snap.layout.byPlace.l1).toBeUndefined();
    // she takes the key and walks out: it is hers, not left in the hall
    snap = play({ chars: { Aria: { holding: { see: [{ id: "o2" }] } } } });
    snap = play({ place: "the garden" });
    expect(itemsOf(snap, "Aria")).toEqual(["o2 brass key"]);
    expect(objectsOf(snap)).toEqual(["o3 watering can (by the gate)"]);
    expect(snap.layout.byPlace.l1.map((o: any) => o.id)).toEqual(["o1"]);
  });

  it("without place ids the words decide, as before", () => {
    expect(P.advanceClock({ place: "the hall" }, { place: "the hall" }, "send").place).toBe("the hall");
  });
});

describe("a state from before the registry ids", () => {
  it("gets stable ids across snapshots, and is written back with them", () => {
    const { play } = story();
    play({ place: "the hall", chars: { Aria: { outfit: { see: [{ text: "white sneakers" }, { text: "grey skirt" }] } } } });
    play({ chars: { Aria: { outfit: { off: [{ id: "o1", where: "at the entrance" }] } } } });
    play({ chars: { Aria: { mood: "calm" } } });
    // make the file look like an older one: i1, i2 per character, objects without ids, no place ids, no registry
    const st = readState("c1");
    for (const sn of Object.values(st.snapshots as Record<string, any>)) {
      for (const c of Object.values(sn.chars as Record<string, any>)) {
        c.items = (c.items ?? []).map((i: any) => ({ ...i, id: i.text.includes("sneakers") ? "i1" : "i2" }));
        c.itemSeq = 2;
      }
      sn.layout.objects = (sn.layout.objects ?? []).map((o: any) => ({ item: o.item, where: o.where }));
      delete sn.clock.placeId;
    }
    delete st.thingIds;
    fs.writeFileSync(stateFile("c1"), JSON.stringify(st));
    fs.rmSync(path.join(root, "registry"), { recursive: true, force: true });

    const mock = mockHost();
    chat("c1", 4);
    mock.push(JSON.stringify({ minutes: 5, present: ["Aria"], chars: { Aria: { outfit: { see: [{ id: "i1" }] } } } }));
    expect(drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send" } }).json.ok).toBe(true);

    const all = snaps("c1");
    const idsOf = (sn: any, text: string) => [...(sn.chars.Aria.items ?? []), ...(sn.layout.objects ?? [])].filter((x: any) => (x.text ?? x.item).includes(text)).map((x: any) => x.id);
    // the skirt is the same thing in every snapshot (the migrated three and the new one)
    const skirt = all.map((sn) => idsOf(sn, "skirt")[0]);
    expect(new Set(skirt).size).toBe(1);
    expect(skirt[0]).toMatch(/^o\d+$/);
    // the sneakers: worn in the first snapshot, lying in the second and third, and the sensor's old id i1 puts them on again in the fourth
    const sneakers = all.map((sn) => idsOf(sn, "sneakers")[0]);
    expect(sneakers[0]).toMatch(/^o\d+$/);
    expect(new Set(sneakers).size).toBe(1);
    expect(all.at(-1).chars.Aria.items.map((i: any) => i.text)).toContain("white sneakers");
    expect(all.at(-1).layout.objects).toEqual([]);
    // the ids were written back, with the place ids and the registry
    expect(all.every((sn) => /^l\d+$/.test(sn.clock.placeId))).toBe(true);
    expect(readRegistry("c1").entities.filter((e: any) => e.kind === "thing").length).toBeGreaterThanOrEqual(2);
    expect(Object.values(readState("c1").thingIds as Record<string, string>)).toContain(skirt[0]);
  });
});

describe("repairs of states the first id version migrated", () => {
  it("a thing keyed once by its words and once by its item id gets one id", () => {
    const { play } = story();
    play({ place: "the hall", chars: { Aria: { outfit: { see: [{ text: "grey skirt" }] } } } });
    play({ chars: { Aria: { mood: "calm" } } });
    // the first snapshot as the oldest format (words only), the second with item ids i1
    const st = readState("c1");
    const [s1, s2] = Object.values(st.snapshots as Record<string, any>).sort((a, b) => a.turn - b.turn);
    s1.chars.Aria = { ...s1.chars.Aria, outfit: "grey skirt" };
    delete s1.chars.Aria.items;
    s2.chars.Aria.items = [{ id: "i1", kind: "wear", text: "grey skirt" }];
    for (const sn of [s1, s2]) delete sn.clock.placeId;
    delete st.thingIds;
    delete st.thingsFixed;
    fs.writeFileSync(stateFile("c1"), JSON.stringify(st));
    fs.rmSync(path.join(root, "registry"), { recursive: true, force: true });

    const mock = mockHost();
    chat("c1", 3);
    mock.push(JSON.stringify({ minutes: 5, present: ["Aria"], chars: { Aria: { mood: "fine" } } }));
    expect(drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send" } }).json.ok).toBe(true);
    const ids = snaps("c1").map((sn) => sn.chars.Aria.items.find((i: any) => i.text === "grey skirt").id);
    expect(new Set(ids).size).toBe(1);
    expect(readRegistry("c1").entities.filter((e: any) => e.kind === "thing" && !e.merged).length).toBe(1);
  });

  it("twins already in a state are joined: the later id merges into the earlier and the snapshots use the earlier", () => {
    const { play } = story();
    play({ place: "the hall", chars: { Aria: { outfit: { see: [{ text: "grey skirt" }] } } } });
    const st = readState("c1");
    const reg = readRegistry("c1");
    const first = reg.entities.find((e: any) => e.kind === "thing").id;
    reg.entities.push({ id: "o9", kind: "thing", name: "grey skirt", aliases: [], src: "seen" });
    reg.next.o = 10;
    fs.writeFileSync(path.join(root, "registry", "c1.json"), JSON.stringify(reg));
    st.thingIds = { "Aria|wear|grey skirt": first, "Aria|i1": "o9" };
    const sn = Object.values(st.snapshots as Record<string, any>)[0];
    sn.chars.Aria.items = sn.chars.Aria.items.map((i: any) => ({ ...i, id: "o9" }));
    delete st.thingsFixed;
    fs.writeFileSync(stateFile("c1"), JSON.stringify(st));

    const mock = mockHost();
    chat("c1", 2);
    mock.push(JSON.stringify({ minutes: 5, present: ["Aria"], chars: { Aria: { mood: "fine" } } }));
    expect(drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send" } }).json.ok).toBe(true);
    expect(snaps("c1").map((s) => s.chars.Aria.items[0].id)).toEqual([first, first]);
    expect(readRegistry("c1").entities.find((e: any) => e.id === "o9").merged).toBe(first);
  });

  it("what an older snapshot kept in layout.left waits under the place id, and is there when the story comes back", () => {
    const { play } = story();
    play({ place: "the cellar", objects: { add: [{ text: "brass lamp", where: "on the shelf" }] } });
    play({ place: "the garden" });
    // the older shape: the cellar's things only in layout.left, no byPlace
    const st = readState("c1");
    const last = Object.values(st.snapshots as Record<string, any>).sort((a, b) => b.turn - a.turn)[0];
    expect(last.layout.left.objects.length).toBe(1);
    delete last.layout.byPlace;
    delete st.thingsFixed;
    fs.writeFileSync(stateFile("c1"), JSON.stringify(st));

    const mock = mockHost();
    chat("c1", 3);
    mock.push(JSON.stringify({ minutes: 5, present: ["Aria", "Bram"], place: "the cellar" }));
    expect(drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send" } }).json.ok).toBe(true);
    expect(objectsOf(lastSnap("c1")).join(" ")).toContain("brass lamp");
  });
});

// Found in the owner's Kaede chat (2026-11-15): eight worn items on the Dashboard, four of them wrong.
describe("clothes do not pile up", () => {
  const item = (id: string, kind: "wear" | "hold", text: string) => ({ id, kind, text });

  it("a character out of the scene keeps her ids in the Previous state, so coming back makes no second cardigan", () => {
    const { play, lastPrompt } = story();
    let snap = play({ chars: { Aria: { outfit: { see: [{ text: "white form-fitting spaghetti-strap top" }, { text: "dark blue knit cardigan" }] } } } });
    expect(itemsOf(snap, "Aria")).toEqual(["o1 white form-fitting spaghetti-strap top", "o2 dark blue knit cardigan"]);
    // the sensor empties the scene for one turn
    play({ present: [], struck: ["Aria", "Bram"] });
    play({ present: ["Aria"], chars: { Aria: { mood: "calm" } } });
    const text = lastPrompt();
    expect(text).toContain("Present: .");
    expect(text).toContain("Aria (not in the scene before; if the new messages show them, these are their things, report them by these ids): Wearing: o1 white form-fitting spaghetti-strap top [top]; o2 dark blue knit cardigan [outer].");
  });

  it("the same garment in other words and with no id is the listed one; another colour is a second garment", () => {
    const start = [item("o1", "wear", "white form-fitting spaghetti-strap top"), item("o2", "wear", "dark blue knit cardigan sleeves pulled down"), item("o3", "wear", "grey wool skirt")];
    let n = 3;
    const opts = { newId: () => "o" + ++n };
    let r = P.applyLedger(start, 3, "wear", { see: [{ text: "dark blue wool cardigan" }, { text: "white knit top" }] }, [], opts);
    expect(r.items).toEqual(start);
    expect(r.seen).toEqual(["o2", "o1"]);
    r = P.applyLedger(start, 3, "wear", { see: [{ text: "blue plaid pleated uniform skirt" }, { text: "black thigh-high stockings" }] }, [], opts);
    expect(r.items.map((i: any) => i.id + " " + i.text).slice(3)).toEqual(["o4 blue plaid pleated uniform skirt", "o5 black thigh-high stockings"]);
    // two listed garments of the kind: code cannot say which one is meant, so the report stays a new item as before
    const two = [item("o1", "wear", "grey jacket"), item("o2", "wear", "club jacket")];
    r = P.applyLedger(two, 2, "wear", { see: [{ text: "wet bomber jacket" }] });
    expect(r.items.length).toBe(3);
    // held things are not joined by kind
    r = P.applyLedger([item("o1", "hold", "red shoes")], 1, "hold", { see: [{ text: "old shoes" }] });
    expect(r.items.length).toBe(2);
  });

  it("a 'new state' that says the item was left somewhere takes it off, with the place", () => {
    const start = [item("o1", "wear", "grey wool skirt"), item("o2", "wear", "dark blue cardigan unbuttoned"), item("o3", "wear", "wet sneakers")];
    const r = P.applyLedger(start, 3, "wear", { see: [{ id: "o1", text: "grey wool skirt, left behind in the room" }, { id: "o2", text: "thrown on the hanger" }, { id: "o3", text: "wet sneakers, squelching inside" }] });
    expect(r.items.map((i: any) => i.id)).toEqual(["o3"]);
    expect(r.off).toEqual([
      { id: "o1", item: "grey wool skirt", where: "in the room" },
      { id: "o2", item: "dark blue cardigan unbuttoned", where: "on the hanger" },
    ]);
    expect(r.seen).toEqual(["o3"]);
    expect(P.goneWhere("jacket thrown over the shoulders")).toBe(null);
    expect(P.goneWhere("jacket draped over her arm")).toBe(null);
    expect(P.goneWhere("white gown dragging on the floor")).toBe(null);
    expect(P.goneWhere("cardigan, taken off")).toBe("");
    expect(P.goneWhere("phone, left on the nightstand")).toBe("on the nightstand");
  });

  it("a text that does not speak of the listed item is not its new state", () => {
    const start = [item("o1", "wear", "white and gold gown")];
    let r = P.applyLedger(start, 1, "wear", { see: [{ id: "o1", text: "a fresh dark stain spreading down the thigh" }] });
    expect(r.items).toEqual(start);
    expect(r.seen).toEqual(["o1"]);
    // the same gown, torn: still a new state
    r = P.applyLedger(start, 1, "wear", { see: [{ id: "o1", text: "torn white dress" }] });
    expect(r.items[0].text).toBe("torn white dress");
  });
});

describe("the user corrects worn and held items by hand", () => {
  const act = (mock: Mock, body: Record<string, unknown>) => drive(mock, { method: "POST", path: "/dashboard/notes", body: { chatId: "c1", ...body } });

  it("remove takes the item out of every snapshot, the sensor no longer sees its id, and put brings it back", () => {
    const { mock, play, lastPrompt } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "white top" }, { text: "grey wool skirt" }] }, holding: { see: [{ text: "phone" }] } } } });
    let snap = play({ chars: { Aria: { mood: "calm" } } });
    expect(itemsOf(snap, "Aria")).toEqual(["o1 white top", "o2 grey wool skirt", "o3 phone"]);
    let out = act(mock, { op: "item-remove", name: "Aria", id: "o2" });
    expect(out.json.ok).toBe(true);
    expect(out.json.view.chars.Aria.outfit).toBe("white top");
    expect(snaps("c1").map((s: any) => itemsOf(s, "Aria").join(" | "))).toEqual(["o1 white top | o3 phone", "o1 white top | o3 phone"]);
    play({ chars: { Aria: { mood: "calm" } } });
    expect(lastPrompt()).toContain("Wearing: o1 white top [top].");
    expect(lastPrompt()).not.toContain("grey wool skirt");
    out = act(mock, { op: "item-put", name: "Aria", id: "o2", kind: "wear", text: "grey wool skirt" });
    expect(out.json.view.chars.Aria.outfit).toBe("white top, grey wool skirt");
    expect(act(mock, { op: "item-put", name: "Aria", id: "o2", kind: "wear", text: "grey wool skirt" }).status).toBe(409);
  });

  it("rename keeps the id and the kind", () => {
    const { mock, play } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "dark blue knit cardigan sleeves pulled down over her hands" }] } } } });
    const out = act(mock, { op: "item-rename", name: "Aria", id: "o1", text: "dark blue knit cardigan" });
    expect(out.json.ok).toBe(true);
    expect(itemsOf(lastSnap("c1"), "Aria")).toEqual(["o1 dark blue knit cardigan"]);
    expect(lastSnap("c1").chars.Aria.items[0].kind).toBe("wear");
  });

  it("refuses an unknown character, an unknown item and an empty name", () => {
    const { mock, play } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "white top" }] } } } });
    expect(act(mock, { op: "item-remove", name: "Nobody", id: "o1" }).status).toBe(404);
    expect(act(mock, { op: "item-remove", name: "Aria", id: "o9" }).status).toBe(404);
    expect(act(mock, { op: "item-remove", name: "Aria", id: "x" }).status).toBe(400);
    expect(act(mock, { op: "item-rename", name: "Aria", id: "o1", text: "  " }).status).toBe(400);
    expect(itemsOf(lastSnap("c1"), "Aria")).toEqual(["o1 white top"]);
  });

  it("slot moves a worn thing, and what it pushes out lies nearby in every snapshot", () => {
    const { mock, play, lastPrompt } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "white top" }, { text: "silk scarf" }] } } } });
    play({ chars: { Aria: { mood: "calm" } } });
    const out = act(mock, { op: "item-slot", name: "Aria", id: "o2", slot: "top" });
    expect(out.json.ok).toBe(true);
    for (const s of snaps("c1")) {
      expect(itemsOf(s, "Aria")).toEqual(["o2 silk scarf"]);
      expect(s.chars.Aria.items[0].slot).toBe("top");
      expect(s.layout.objects).toContainEqual({ id: "o1", item: "white top", where: "nearby" });
    }
    play({ chars: { Aria: { mood: "calm" } } });
    expect(lastPrompt()).toContain("Wearing: o2 silk scarf [top].");
  });

  it("state sets and clears wet, torn and open on a worn thing", () => {
    const { mock, play, lastPrompt } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "white top" }] }, holding: { see: [{ text: "phone" }] } } } });
    expect(act(mock, { op: "item-state", name: "Aria", id: "o1", state: ["torn", "wet"] }).json.ok).toBe(true);
    expect(lastSnap("c1").chars.Aria.items[0].state).toEqual(["wet", "torn"]);
    play({ chars: { Aria: { mood: "calm" } } });
    expect(lastPrompt()).toContain("o1 white top [top] (wet, torn)");
    expect(act(mock, { op: "item-state", name: "Aria", id: "o1", state: [] }).json.ok).toBe(true);
    expect(lastSnap("c1").chars.Aria.items[0].state).toBeUndefined();
  });

  it("slot and state refuse a held thing, an unknown slot or state, and an unknown item", () => {
    const { mock, play } = story();
    play({ chars: { Aria: { outfit: { see: [{ text: "white top" }] }, holding: { see: [{ text: "phone" }] } } } });
    expect(act(mock, { op: "item-slot", name: "Aria", id: "o2", slot: "top" }).status).toBe(400);
    expect(act(mock, { op: "item-slot", name: "Aria", id: "o1", slot: "pocket" }).status).toBe(400);
    expect(act(mock, { op: "item-state", name: "Aria", id: "o1", state: ["muddy"] }).status).toBe(400);
    expect(act(mock, { op: "item-state", name: "Aria", id: "o1" }).status).toBe(400);
    expect(act(mock, { op: "item-slot", name: "Aria", id: "o9", slot: "top" }).status).toBe(404);
    expect(act(mock, { op: "item-state", name: "Nobody", id: "o1", state: [] }).status).toBe(404);
  });
});
