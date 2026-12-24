/**
 * #701: what stays and what goes. The player's own edits count in the very next reply, a reopened quest can be finished again, one who
 * left is said to have left and comes back without the old place and mood, layers are not a change of clothes, and a deleted swipe does
 * not lend its state to the one that takes its number.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-stay-"));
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
const readStateFile = (id: string) => JSON.parse(fs.readFileSync(path.join(root, "dashboard/state", id + ".json"), "utf8"));
type Msg = { id: string; role: string; name?: string; text: string; swipe?: number };
const U = (id: string, text: string): Msg => ({ id, role: "user", name: "You", text });
const A = (id: string, text: string): Msg => ({ id, role: "char", name: "Aria", text, swipe: 0 });
function writeChat(id: string, msgs: Msg[], meta: Record<string, unknown> = {}) {
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ title: "Chat " + id, characterId: "aria", userName: "You", model: "chat/model", updatedAt: Date.now(), ...meta }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}
const reply = (o: Record<string, unknown>) => JSON.stringify(o);
const three = () => [U("m1", "Hello."), A("m2", "I will not run."), U("m3", "Promise?")];


const insert = (m: ReturnType<typeof mockHost>, turn: Record<string, unknown> = { op: "send" }, chatId = "c1") =>
  P.buildInsert(m.host.fs, chatId, { op: "send", speakerName: "", targetId: "", userText: "hi", ...turn }, { injection: {}, said: { inject: true }, journal: { on: true, inject: true } });

const last = (chatId = "c1") => Object.values(readStateFile(chatId).snapshots as Record<string, any>).at(-1);
/** A chat read turn by turn: each answer is one more reply. */
const play = (...answers: (Record<string, unknown> | string)[]) => {
  for (const f of ["dashboard/state/c1.json", "registry/c1.json"]) fs.rmSync(path.join(root, f), { force: true });
  const msgs = three();
  const mock = mockHost();
  answers.forEach((a, i) => {
    if (i) msgs.push(A("r" + i, "She works on."), U("w" + i, "Hm."));
    writeChat("c1", msgs);
    mock.push(typeof a === "string" ? a : reply({ present: ["Aria"], ...a }));
    update(mock, "c1");
  });
  return mock;
};

const lines = (m: ReturnType<typeof mockHost>) => insert(m).text as string;

describe("the player's own edits", () => {
  it("a pair set by hand is in the next reply, and not in a swipe of the reply before it", () => {
    const mock = play({ present: ["Aria", "Bram"] }, { present: ["Aria", "Bram"] });
    const res = drive(mock, { method: "POST", path: "/dashboard/pair", body: { chatId: "c1", from: "Aria", to: "Bram", rung: 5, ties: [{ type: "sibling" }] } }).json;
    expect(res.ok).toBe(true);
    expect(lines(mock)).toContain("Aria to Bram: close, sibling");
    expect(insert(mock, { op: "swipe", targetId: "r1" }).text).not.toContain("sibling");
  });

  it("a plan written by hand is in the next reply", () => {
    fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, agenda: { on: true } }));
    const mock = play({});
    const res = drive(mock, { method: "POST", path: "/dashboard/agenda", body: { chatId: "c1", name: "Aria", op: "add", text: "Buy back the inn", doneWhen: "the deed is hers", horizon: "long" } }).json;
    expect(res.error).toBeUndefined();
    const got = P.buildInsert(mock.host.fs, "c1", { op: "send", speakerName: "Aria", targetId: "", userText: "hi" }, P.loadConfig ? P.loadConfig(mock.host.fs) : { injection: {}, agenda: { on: true } });
    expect(got.agendaText).toContain("Buy back the inn");
  });

  it("a quest reopened by hand stays open until the story settles it again", () => {
    const state = (m: ReturnType<typeof mockHost>) => drive(m, { method: "GET", path: "/dashboard/state", query: { chatId: "c1", view: "1" } }).json.view.threads.map((t: any) => t.id + " " + t.status);
    const mock = play({ threads: { open: ["Find the key"] } }, { threads: { resolved: ["t1"] } });
    drive(mock, { method: "POST", path: "/dashboard/notes", body: { chatId: "c1", op: "thread-edit", id: "t1", status: "open" } });
    expect(state(mock)).toEqual(["t1 open"]);
    const msgs = [...three(), A("r1", "She works on."), U("w1", "Hm."), A("r2", "The key is found."), U("w2", "Good.")];
    writeChat("c1", msgs);
    mock.push(reply({ present: ["Aria"], threads: { resolved: ["t1"] } }));
    update(mock, "c1");
    expect(state(mock)).toEqual(["t1 resolved"]);
  });
});

describe("one who leaves and comes back", () => {
  const both = { present: ["Aria", "Bram"], place: "the inn", chars: { Bram: { at: "by the stove", holding: "a frying pan", mood: "furious" } } };
  const gone = { present: ["Aria"], struck: ["Bram"] };
  it("is said to have left for two readings", () => {
    expect(lines(play(both, gone))).toContain("Present: You, Aria. No longer here: Bram.");
    expect(lines(play(both, gone, {}))).toContain("No longer here: Bram.");
    expect(lines(play(both, gone, {}, {}))).not.toContain("No longer here");
  });
  it("comes back without the old spot, mood and, in another place, the old pan", () => {
    const mock = play(both, gone, { present: ["Aria", "Bram"], place: "the forest" });
    expect(last().chars.Bram).toMatchObject({ at: null, mood: null, holding: null });
    expect(lines(mock)).not.toMatch(/stove|frying|furious/);
    play(both, gone, { present: ["Aria", "Bram"] });
    expect(last().chars.Bram).toMatchObject({ at: null, holding: "a frying pan" });
  });
});

describe("clothes and hands", () => {
  const worn = () => last().chars.Aria.items.filter((i: any) => i.kind === "wear").map((i: any) => i.text);
  const see = (...items: [string, string][]) => ({ chars: { Aria: { outfit: { see: items.map(([text, slot]) => ({ text, slot })) } } } });
  it("a cardigan over a blouse and armour over a tunic take nothing off", () => {
    play(see(["white blouse", "top"]), see(["grey cardigan", "top"]));
    expect(worn().sort()).toEqual(["grey cardigan", "white blouse"]);
    play(see(["linen tunic", "top"]), see(["steel armour", "full"]));
    expect(worn().sort()).toEqual(["linen tunic", "steel armour"]);
  });
  it("another blouse, or a dress, still does", () => {
    play(see(["white blouse", "top"]), see(["red blouse", "top"]));
    expect(worn()).toEqual(["red blouse"]);
    play(see(["white blouse", "top"], ["black skirt", "bottom"]), see(["red dress", "full"]));
    expect(worn()).toEqual(["red dress"]);
  });
  it("the hands of the others are told for three readings", () => {
    const pan = { present: ["Aria", "Bram"], chars: { Bram: { holding: "a frying pan" } } };
    const both = { present: ["Aria", "Bram"] };
    expect(insert(play(pan, both, both), { speakerName: "Aria" }).text).toContain("Bram: holding a frying pan.");
    expect(insert(play(pan, both, both, both), { speakerName: "Aria" }).text).not.toContain("frying");
  });
  it("the request to describe clothes is made twice, then once in a while", () => {
    const asked = [1, 2, 3, 4, 5, 6, 7].map((n) => lines(play(...Array.from({ length: n }, () => ({})))).includes("clothing is not described yet"));
    expect(asked).toEqual([true, true, false, false, false, false, true]);
  });
});

describe("one line for the others", () => {
  it("says an open enemy, a fear and a love", () => {
    const mock = play({ present: ["Aria", "Bram", "Cora"] });
    const file = path.join(root, "dashboard/state/c1.json");
    const st = readStateFile("c1");
    const chars = st.snapshots["m3#0"].chars;
    chars.Bram.hostility = 80;
    chars.Cora.stats = { ...chars.Cora.stats, attraction: 60, comfort: -50 };
    fs.writeFileSync(file, JSON.stringify(st));
    const text = insert(mock, { speakerName: "Aria" }).text;
    expect(text).toContain("Bram: openly hostile toward You.");
    expect(text).toContain("toward You (drawn to them and on edge near them).");
  });
});

describe("a deleted swipe", () => {
  it("does not lend its mood, notes and vows to the swipe that takes its number", () => {
    const first = "She throws the mug at the wall and screams.";
    const base = [U("m1", "Hello."), A("m2", "The inn is warm."), U("m3", "I am leaving.")];
    writeChat("c1", base.slice(0, 2));
    const mock = mockHost([reply({ present: ["Aria"], chars: { Aria: { mood: "calm" } } })]);
    update(mock, "c1");
    writeChat("c1", [...base, A("m4", first)]);
    mock.push(reply({ present: ["Aria"], chars: { Aria: { mood: "furious" } }, learned: [{ who: "Aria", text: "The user abandons her", how: "saw" }], said: [{ who: "Aria", text: "I will burn it all.", kind: "threat" }] }));
    update(mock, "c1");
    expect(lines(mock)).toContain("Mood: furious");
    // the first swipe is deleted: the quiet one is number 0 now
    writeChat("c1", [...base, A("m4", "She nods and pours another ale.")]);
    const got = insert(mock);
    expect(got.text + got.saidText).not.toMatch(/furious|abandons|burn it all/);
    expect(got.text).toContain("Mood: calm.");
    expect(got.behind).toBe(1);
    // a typing error fixed further on, or a Continue, keeps the reading
    writeChat("c1", [...base, A("m4", first + " Then she sits down.")]);
    expect(lines(mock)).toContain("Mood: furious");
  });
});
