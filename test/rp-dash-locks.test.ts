/**
 * #706: what the player locked on the Dashboard, a garment or the place of the scene, stays whatever the sensor reports.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-locks-"));
  for (const d of ["chats", "characters/aria", "dashboard", "litopys"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "Aria", extensions: { molfar_soul: { v: 1, characters: { Aria: { class: "ally" } } } } }));
  fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false }));
});
afterEach(() => {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {}
});

function mockHost(replies: string[] = []) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; req: any }[] = [];
  let pending: { key: string; req: any }[] = [];
  const queue = replies.slice();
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
        const s = { key, req };
        requests.push(s);
        pending.push(s);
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
    for (const { key } of pending) {
      const next = queue.shift();
      if (next === undefined) throw new Error("no scripted reply left for " + key);
      results[key] = { text: next, model: "mock/sensor", usage: { input: 100, output: 20 }, genTimeMs: 42 };
    }
    pending = [];
  };
  return { host, requests, answer, push: (...r: string[]) => queue.push(...r) };
}

function drive(mock: ReturnType<typeof mockHost>, req: { method: string; path: string; body?: unknown; query?: Record<string, string> }) {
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
const update = (m: ReturnType<typeof mockHost>, chatId: string) => drive(m, { method: "POST", path: "/dashboard/update", body: { chatId, op: "send" } });
const view = (m: ReturnType<typeof mockHost>, chatId: string) => drive(m, { method: "GET", path: "/dashboard/state", query: { chatId, view: "1" } }).json;
const stateFile = (id: string) => path.join(root, "dashboard/state", id + ".json");
const readStateFile = (id: string) => JSON.parse(fs.readFileSync(stateFile(id), "utf8"));

type Msg = { id: string; role: string; name?: string; text: string; swipe?: number };
const U = (id: string, text: string): Msg => ({ id, role: "user", name: "You", text });
const A = (id: string, text: string): Msg => ({ id, role: "char", name: "Aria", text, swipe: 0 });
function writeChat(id: string, msgs: Msg[], meta: Record<string, unknown> = {}) {
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ title: "Chat " + id, characterId: "aria", userName: "You", model: "chat/model", updatedAt: Date.now(), ...meta }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}
const link = (from: string, chatId: string) => fs.writeFileSync(path.join(root, "litopys/links.json"), JSON.stringify({ v: 1, links: { [chatId]: { from, at: 1 } } }));
const reply = (o: Record<string, unknown>) => JSON.stringify(o);


const today = P.localToday();
const run = (mock: ReturnType<typeof mockHost>, chatId: string, out: Record<string, unknown>) => {
  mock.push(reply({ present: ["Aria"], ...out }));
  expect(update(mock, chatId).json.ok).toBe(true);
};
const three = () => [U("m1", "Hello."), A("m2", "Welcome."), U("m3", "Good evening.")];
const grow = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? A("m" + (i + 1), "Reply " + (i + 1)) : U("m" + (i + 1), "Line " + (i + 1))));

const clockOf = (id: string) => {
  const s = readStateFile(id);
  const keys = Object.keys(s.snapshots);
  return s.snapshots[keys[keys.length - 1]!].clock;
};
const edit = (m: ReturnType<typeof mockHost>, body: Record<string, unknown>) => drive(m, { method: "POST", path: "/dashboard/clock", body: { chatId: "c1", ...body } });

const last = (id: string) => {
  const s = readStateFile(id);
  return s.snapshots[Object.keys(s.snapshots).at(-1)!];
};
const act = (m: ReturnType<typeof mockHost>, body: Record<string, unknown>) => drive(m, { method: "POST", path: "/dashboard/notes", body: { chatId: "c1", ...body } });
const wear = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, kind: "wear", text, ...extra });
let minted = 50;
const ledger = (items: unknown[], report: unknown, opts: Record<string, unknown> = {}) => P.applyLedger(items, 0, "wear", report, [], { newId: () => "o" + ++minted, ...opts });
const texts = (r: any) => r.items.map((i: any) => i.text);
const dress = wear("o1", "red dress", { slot: "full", lock: true });

describe("a locked garment in the ledger", () => {
  it("is not taken off, reworded, moved or given a state", () => {
    for (const report of [
      { off: [{ id: "o1" }] },
      { off: [{ id: "o1", where: "on the chair" }] },
      { off: ["red dress"] },
      { see: [{ id: "o1", text: "red dress, left behind in the room" }] },
      { see: [{ id: "o1", text: "torn red dress", state: ["torn"] }] },
      { see: [{ id: "o1", slot: "outer" }] },
      { see: [{ text: "long red silk dress", slot: "full" }] },
      { remove: ["red dress"], add: ["torn red dress"] },
    ]) {
      const r = ledger([dress], report);
      expect(r.items).toEqual([dress]);
      expect(r.off).toEqual([]);
      expect(r.changed).toBe(false);
    }
  });

  it("nothing takes its place, and what does not stand in its way is still put on", () => {
    const r = ledger([dress], { see: [{ text: "white blouse", slot: "top" }, { text: "blue gown", slot: "full" }, { text: "leather boots", slot: "feet" }, { text: "grey wool coat", slot: "outer" }] });
    expect(texts(r)).toEqual(["red dress", "leather boots", "grey wool coat"]);
    expect(r.off).toEqual([]);
    expect(r.added).toEqual(["leather boots", "grey wool coat"]);
  });

  it("a dress does not come over a locked top, a cardigan does", () => {
    const top = wear("o1", "white blouse", { slot: "top", lock: true });
    expect(texts(ledger([top, wear("o2", "jeans", { slot: "bottom" })], { see: [{ text: "green dress", slot: "full" }] }))).toEqual(["white blouse", "jeans"]);
    expect(texts(ledger([top], { see: [{ text: "pink cardigan", slot: "top" }] }))).toEqual(["white blouse", "pink cardigan"]);
  });

  it("nobody else takes it over, and an unlocked item works as before", () => {
    const r = ledger([], { see: [{ id: "o1", text: "red dress" }] }, { known: new Map([["o1", "red dress"]]), locked: new Set(["o1"]) });
    expect(r.items).toEqual([]);
    expect(ledger([wear("o1", "red dress", { slot: "full" })], { off: [{ id: "o1" }] }).items).toEqual([]);
  });

  it("the lock is kept on worn items only", () => {
    expect(P.itemsOf({ items: [dress, { id: "o2", kind: "hold", text: "cup", lock: true }] })).toEqual([dress, { id: "o2", kind: "hold", text: "cup" }]);
  });
});

describe("locks in a chat", () => {
  const start = () => {
    writeChat("c1", three());
    const mock = mockHost();
    run(mock, "c1", { place: "the kitchen", chars: { Aria: { mood: "calm", outfit: { see: [{ text: "red dress", slot: "full" }] } } } });
    return mock;
  };
  const undressed = { place: "the garden", chars: { Aria: { mood: "calm", outfit: { off: ["red dress"], see: [{ text: "blue jeans", slot: "bottom" }] } } } };
  const more = () => fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), [A("m4", "Later."), U("m5", "Go on.")].map((m) => JSON.stringify(m)).join("\n") + "\n");

  // the last line edited: its reading is made again from the snapshot before it
  const reworded = (text: string) => {
    const file = path.join(root, "chats", "c1.jsonl");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").split("\n").map((l) => (l.includes('"m5"') ? JSON.stringify(U("m5", text)) : l)).join("\n"));
  };

  it("a garment locked by hand outlives the sensor's report; unlocked, it goes", () => {
    const mock = start();
    const id = last("c1").chars.Aria.items[0].id;
    expect(act(mock, { op: "item-lock", name: "Aria", id, lock: true }).json.ok).toBe(true);
    expect(view(mock, "c1").view.chars.Aria.items[0]).toMatchObject({ text: "red dress", lock: true });
    more();
    run(mock, "c1", undressed);
    expect(last("c1").chars.Aria.items.map((i: any) => i.text)).toEqual(["red dress"]);
    const asked = JSON.stringify(mock.requests.at(-1)!.req);
    expect(asked).toContain("red dress [full] (locked)");
    expect(asked).toContain("(locked) = the player keeps this garment");
    // the same line read again: still locked
    reworded("Go on, please.");
    run(mock, "c1", undressed);
    expect(last("c1").chars.Aria.outfit).toBe("red dress");
    expect(act(mock, { op: "item-lock", name: "Aria", id, lock: false }).json.ok).toBe(true);
    reworded("Go on now.");
    run(mock, "c1", undressed);
    expect(last("c1").chars.Aria.outfit).toBe("blue jeans");
    expect(JSON.stringify(mock.requests.at(-1)!.req)).not.toContain("(locked)");
  });

  it("refuses a lock on nothing, on a thing in the hands, and a slot a locked garment has", () => {
    const mock = start();
    const id = last("c1").chars.Aria.items[0].id;
    expect(act(mock, { op: "item-lock", name: "Aria", id }).status).toBe(400);
    expect(act(mock, { op: "item-lock", name: "Aria", id: "o99", lock: true }).status).toBe(404);
    expect(act(mock, { op: "item-lock", name: "Nobody", id, lock: true }).status).toBe(404);
    more();
    run(mock, "c1", { chars: { Aria: { outfit: { see: [{ text: "grey coat", slot: "outer" }] }, holding: { see: [{ text: "tin cup" }] } } } });
    const items = last("c1").chars.Aria.items as any[];
    expect(act(mock, { op: "item-lock", name: "Aria", id: items.find((i) => i.kind === "hold").id, lock: true }).status).toBe(400);
    act(mock, { op: "item-lock", name: "Aria", id, lock: true });
    expect(act(mock, { op: "item-slot", name: "Aria", id: items.find((i) => i.text === "grey coat").id, slot: "full" }).status).toBe(409);
  });

  it("a locked place holds, also over a re-read; the place can be corrected; unlocked, the scene moves", () => {
    const mock = start();
    const clock = (body: Record<string, unknown>) => drive(mock, { method: "POST", path: "/dashboard/clock", body: { chatId: "c1", ...body } });
    expect(clock({ place: "the old kitchen", placeLock: true }).json.clock).toMatchObject({ place: "the old kitchen", placeLock: true });
    expect(last("c1").clock.hand).toBeUndefined(); // the time was not touched
    more();
    run(mock, "c1", { place: "the garden", minutes: 5 });
    expect(last("c1").clock.place).toBe("the old kitchen");
    expect(JSON.stringify(mock.requests.at(-1)!.req)).toContain("The player locked the place");
    reworded("Go on, please.");
    run(mock, "c1", { place: "the garden", minutes: 5 });
    expect(last("c1").clock.place).toBe("the old kitchen");
    expect(view(mock, "c1").view.clock.placeLock).toBe(true);
    expect(clock({ placeLock: false }).json.clock.placeLock).toBeUndefined();
    reworded("Go on now.");
    run(mock, "c1", { place: "the garden", minutes: 5 });
    expect(last("c1").clock.place).toBe("the garden");
  });

  it("a swipe keeps a garment and a place locked on the very reply it replaces, in the prompt too", () => {
    const first = () => [U("m1", "Hello."), A("m2", "Welcome.")];
    writeChat("c1", first());
    const mock = mockHost();
    run(mock, "c1", { place: "the kitchen", chars: { Aria: { mood: "calm", outfit: { see: [{ text: "grey apron", slot: "outer" }, { text: "linen trousers", slot: "bottom" }] } } } });
    const reply4 = (text: string, swipes: string[]) => writeChat("c1", [...first(), U("m3", "Later."), { ...A("m4", text), swipes, swipe: swipes.length - 1 } as Msg]);
    reply4("She comes down in a red dress.", ["She comes down in a red dress."]);
    run(mock, "c1", { chars: { Aria: { mood: "calm", outfit: { see: [{ text: "red dress", slot: "full" }] } } } });
    const it = last("c1").chars.Aria.items.find((i: any) => i.text === "red dress");
    act(mock, { op: "item-lock", name: "Aria", id: it.id, lock: true });
    drive(mock, { method: "POST", path: "/dashboard/clock", body: { chatId: "c1", place: "the harbour", placeLock: true } });
    const state = readStateFile("c1");
    expect(state.places["m4#0"].place).toBe("the harbour");
    // the request of the swipe stands on the reading before, which knows neither
    const text = P.buildInsert(mock.host.fs, "c1", { op: "swipe", speakerName: "Aria", targetId: "m4", userText: "Later." }, { injection: {} }).text as string;
    expect(text).toContain("the harbour");
    expect(text).not.toContain("the kitchen");
    reply4("She comes down.", ["She comes down in a red dress.", "She comes down."]);
    run(mock, "c1", { place: "the kitchen", chars: { Aria: { mood: "calm", outfit: { see: [{ text: "blue jeans", slot: "bottom" }, { text: "red dress" }] } } } });
    const now = readStateFile("c1").snapshots["m4#1"];
    expect(now.clock.place).toBe("the harbour");
    expect(now.chars.Aria.items.map((i: any) => [i.id, i.text, !!i.lock])).toEqual([[expect.any(String), "grey apron", false], [it.id, "red dress", true]]);
    // unlocked, it is gone from the other versions as well
    act(mock, { op: "item-lock", name: "Aria", id: it.id, lock: false });
    expect(P.lockedItemsIn(readStateFile("c1")).size).toBe(0);
  });

  it("a locked coat reported in the hands stays worn, and there is no second one", () => {
    const coat = wear("o1", "grey coat", { slot: "outer", lock: true });
    for (const see of [{ id: "o1", text: "grey coat" }, { text: "grey coat" }]) expect(P.applyLedger([coat], 0, "hold", { see: [see] }, [], { newId: () => "o9" }).items).toEqual([coat]);
  });

  it("refuses a bad place or lock", () => {
    const mock = start();
    for (const body of [{ place: "  " }, { place: 5 }, { placeLock: "yes" }]) expect(drive(mock, { method: "POST", path: "/dashboard/clock", body: { chatId: "c1", ...body } }).status).toBe(400);
  });
});
