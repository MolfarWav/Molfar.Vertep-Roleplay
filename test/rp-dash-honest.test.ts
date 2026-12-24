/**
 * #697: the insert is honest. A state the story has gone past says how old it is and leaves out what passes in a turn; a mood does not
 * "shift" for ever; a vow edited out of the text is gone; the notebook line never says what a character does not know; and every
 * feeling gets warmer from step to step.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-honest-"));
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
const seen = (o: Record<string, unknown> = {}) =>
  reply({
    present: ["Aria"],
    events: [{ id: "compliment", weight: "significant", from: "user", to: "Aria" }],
    chars: { Aria: { mood: "calm", at: "behind the bar", holding: "a full mug", thought: "He looks tired." } },
    learned: [{ who: "Aria", text: "The user limps", how: "saw" }],
    ...o,
  });
const more = (n: number) => Array.from({ length: n }, (_, i) => [U("u" + i, "And then?"), A("a" + i, "She shrugs.")]).flat();

describe("how old the state is", () => {
  it("counts the replies written after the state", () => {
    const line = P.activeLine([...three(), A("m4", "One."), U("m5", "Go on."), A("m6", "Two.")]);
    const at = { key: "m2#0" };
    expect(P.repliesBehind(line, at, { op: "send" })).toBe(2);
    // a swipe writes its target again, Continue goes on with it
    expect(P.repliesBehind(line, at, { op: "swipe", targetId: "m4" })).toBe(0);
    expect(P.repliesBehind(line, at, { op: "continue", targetId: "m4" })).toBe(1);
    expect(P.repliesBehind(line, { key: "m6#0" }, { op: "send" })).toBe(0);
    // a hidden message is not in the prompt, so it does not age the state
    expect(P.repliesBehind(P.activeLine([...three(), { ...A("m4", "One."), hidden: true } as any]), at, { op: "send" })).toBe(0);
  });

  it("a state of the last reply is told as now, with everything in it", () => {
    writeChat("c1", three());
    const mock = mockHost([seen()]);
    update(mock, "c1");
    const got = insert(mock);
    expect(got.behind).toBe(0);
    expect(got.text).toContain("[How Aria is right now:");
    expect(got.text).toContain("Mood: calm.");
    expect(got.text).toContain("behind the bar");
    expect(got.text).not.toContain("ago");
  });

  it("one reply behind: the age is said, and what may have changed in it is not asked for", () => {
    writeChat("c1", three());
    const mock = mockHost([seen()]);
    update(mock, "c1");
    writeChat("c1", [...three(), ...more(1)]);
    const got = insert(mock);
    expect(got.behind).toBe(1);
    expect(got.text).toStartWith("[Background, the scene: as it was one reply ago; the messages after that are newer, and where they differ they are right. ");
    expect(got.text).toContain("[How Aria was one reply ago (the newer messages come first):");
    expect(got.text).toContain("Mood: calm.");
    expect(got.text).toContain("[Where things stand, as of one reply ago (the newer message comes first).");
    expect(got.text).not.toContain("right now");
    expect(got.text).not.toContain("clothing is not described yet");
    expect(got.journalText).toContain("One reply ago: He looks tired.");
  });

  it("further behind: the feelings and the notes stay, the mood, the hands and the places do not", () => {
    writeChat("c1", three());
    const mock = mockHost([seen()]);
    update(mock, "c1");
    for (const [n, words] of [[3, "a few replies ago"], [7, "many replies ago"]] as const) {
      writeChat("c1", [...three(), ...more(n)]);
      const got = insert(mock);
      expect(got.behind).toBe(n);
      expect(got.text).toContain("[How Aria was " + words);
      expect(got.text).toContain("Toward You:");
      expect(got.text).toContain("The user limps");
      for (const gone of ["Mood:", "Holding:", "behind the bar", "Where things stand"]) expect(got.text).not.toContain(gone);
      expect(got.journalText).not.toContain("He looks tired.");
    }
  });
});

describe("a mood ends", () => {
  it("it shifts once, and with no news it stops being the mood now", () => {
    writeChat("c1", three());
    const mock = mockHost([seen()]);
    update(mock, "c1");
    const msgs = three();
    const next = (i: number, o: Record<string, unknown>) => {
      msgs.push(A("r" + i, "She works on."), U("w" + i, "Hm."));
      writeChat("c1", msgs);
      mock.push(reply({ present: ["Aria"], ...o }));
      update(mock, "c1");
      return insert(mock).text as string;
    };
    expect(next(1, { chars: { Aria: { mood: "wary" } } })).toContain("Mood: wary, shifting from calm.");
    expect(next(2, {})).toContain("Mood: wary.");
    expect(next(3, {})).toContain("Mood: wary.");
    expect(next(4, {})).toContain("Mood: wary.");
    expect(next(5, {})).not.toContain("Mood:");
    // the same word reported again is news: the mood holds
    expect(next(6, { chars: { Aria: { mood: "wary" } } })).toContain("Mood: wary.");
    expect(Object.values(readStateFile("c1").snapshots as Record<string, any>).at(-1).chars.Aria.moodWas).toBeNull();
  });

  it("a state from before moodTurn keeps its mood", () => {
    writeChat("c1", three());
    const mock = mockHost([seen()]);
    update(mock, "c1");
    const file = path.join(root, "dashboard/state/c1.json");
    const st = readStateFile("c1");
    const snap = Object.values(st.snapshots as Record<string, any>).at(-1);
    delete snap.chars.Aria.moodTurn;
    snap.turn = 40;
    fs.writeFileSync(file, JSON.stringify(st));
    expect(insert(mock).text).toContain("Mood: calm");
  });
});

describe("what was said goes with its text", () => {
  it("a vow edited out of the reply is no longer held against anyone", () => {
    writeChat("c1", three());
    const mock = mockHost([seen({ said: [{ who: "Aria", text: "I will not run.", kind: "vow" }] })]);
    update(mock, "c1");
    expect(insert(mock).saidText).toContain("I will not run.");
    // the reply is edited and read again: the vow is not in it any more
    writeChat("c1", [U("m1", "Hello."), A("m2", "She says nothing."), U("m3", "Promise?")]);
    mock.push(seen());
    const out = drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send", force: true } });
    expect(out.status ?? 200).toBe(200);
    expect(insert(mock).saidText).toBe("");
    expect(Object.values(readStateFile("c1").said ?? {}).flat()).toEqual([]);
  });
});

describe("the notebook line", () => {
  it("says what was learned and where the rest comes from, never what a character does not know", () => {
    writeChat("c1", three());
    const mock = mockHost([seen()]);
    update(mock, "c1");
    const text = insert(mock).text as string;
    expect(text).toContain("What Aria learned about You lately (not all Aria knows): Saw: The user limps.");
    expect(text).toContain("The rest Aria knows only from their own card, their memories and what the story showed or told them.");
    expect(text).not.toMatch(/does not know|Nothing yet/);
  });

  it("with no notes it still keeps the limit", () => {
    writeChat("c1", three());
    const mock = mockHost([seen({ learned: [] })]);
    update(mock, "c1");
    expect(insert(mock).text).toContain("What Aria knows about You: only what comes from their own card, their memories and what the story showed or told them.");
  });
});

describe("the steps of a feeling", () => {
  const who = { user: "Sam", their: "their", self: "themself" };
  // the words as they are, step by step: a change here is a change of what the model reads, so read the steps in order before updating
  it("each step of comfort and affection is warmer than the one before", () => {
    expect([8, 20, 50, 80].map((v) => P.tierPhrase("comfort", v, who))).toEqual(["a little more at ease near Sam", "mostly relaxed near Sam", "at ease near Sam, lets silences stand", "wholly at ease, guard down"]);
    expect([8, 20, 50, 80].map((v) => P.tierPhrase("affection", v, who))).toEqual(["friendly enough, warms to Sam a little", "likes Sam, warmer than politeness asks for", "fond of Sam, remembers small things", "cares openly, seeks Sam out and worries when Sam is hurt"]);
  });
});
