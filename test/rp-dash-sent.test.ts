/**
 * #706: what the Dashboard told the model stays beside the reply it made: the hook keeps the texts, the first look at the chat after the
 * reply gives them its key, and each version of a reply keeps its own.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-sent-"));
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

type Msg = { id: string; role: string; name?: string; text: string; swipe?: number; swipes?: string[] };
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
const ask = (m: ReturnType<typeof mockHost>, turn: Record<string, unknown>) => P.llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "system", content: "x" }, { role: "user", content: "hi" }] }, turn }, m.host);
const kept = (m: ReturnType<typeof mockHost>, message: string) => (drive(m, { method: "GET", path: "/dashboard/sent", query: { chatId: "c1", message } }).json.items ?? []) as any[];
const mood = (n: string) => ({ chars: { Aria: { mood: n } } });
const line = () => [U("m1", "Hello."), A("m2", "Welcome to the inn, traveller."), U("m3", "Good evening.")];
const start = () => {
  writeChat("c1", [U("m1", "Hello."), A("m2", "Welcome to the inn, traveller.")]);
  const mock = mockHost();
  run(mock, "c1", mood("wary"));
  return mock;
};

describe("the insert kept beside its reply", () => {
  it("a reply gets the texts of the request that made it, as they went", () => {
    const mock = start();
    const out = ask(mock, { op: "send", speakerName: "Aria", userText: "Good evening." }) as any;
    expect(kept(mock, "m2")).toEqual([]); // made before the Dashboard had anything
    writeChat("c1", [...line(), A("m4", "Sit by the fire.")]);
    const items = kept(mock, "m4");
    expect(items).toHaveLength(1);
    expect(items[0].parts).toEqual(out.promptSources.parts.map(({ label, text }: any) => ({ label, text })));
    expect(items[0].parts[0].text).toContain("wary");
    // the state moves on; what was sent does not
    run(mock, "c1", mood("cheerful"));
    expect(kept(mock, "m4")[0].parts[0].text).toContain("wary");
    expect(kept(mock, "m3")).toEqual([]);
  });

  it("a request that made no reply leaves nothing behind", () => {
    const mock = start();
    ask(mock, { op: "send", userText: "First try." });
    ask(mock, { op: "send", userText: "Good evening." });
    writeChat("c1", [...line(), A("m4", "Sit by the fire.")]);
    expect(kept(mock, "m4")).toHaveLength(1);
    ask(mock, { op: "impersonate" });
    expect(JSON.parse(fs.readFileSync(path.join(root, "dashboard/sent/c1.json"), "utf8")).pending).toBeUndefined();
  });

  it("each version of a reply has its own, also after another one is deleted; a continued reply has both", () => {
    const mock = start();
    ask(mock, { op: "send", userText: "Good evening." });
    const one = "Sit by the fire.";
    const two = "She points at the stairs.";
    writeChat("c1", [...line(), { ...A("m4", one), swipes: [one] }]);
    run(mock, "c1", mood("cheerful"));
    fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, injection: { maxTokens: 100 } }));
    ask(mock, { op: "swipe", targetId: "m4", userText: "Good evening." });
    expect(kept(mock, "m4")).toHaveLength(1); // the new version is not there yet: this is the first one's
    writeChat("c1", [...line(), { ...A("m4", two), swipes: [one, two], swipe: 1 }]);
    const second = kept(mock, "m4");
    expect(second).toHaveLength(1);
    // back to the first: its own
    writeChat("c1", [...line(), { ...A("m4", one), swipes: [one, two], swipe: 0 }]);
    const first = kept(mock, "m4");
    expect(first).toHaveLength(1);
    expect(first[0].at).not.toBe(second[0].at);
    // the first is deleted, the second takes its number
    writeChat("c1", [...line(), { ...A("m4", two), swipes: [two], swipe: 0 }]);
    expect(kept(mock, "m4")).toEqual(second);
    ask(mock, { op: "continue", targetId: "m4", userText: "" });
    expect(kept(mock, "m4")).toHaveLength(1);
    writeChat("c1", [...line(), { ...A("m4", two + " Then she smiles."), swipes: [two + " Then she smiles."], swipe: 0 }]);
    expect(kept(mock, "m4").map((i) => !!i.cont)).toEqual([false, true]);
  });

  it("versions that begin alike keep their own; a failed request's texts and a picture change nothing", () => {
    const mock = start();
    const head = "Day 3, evening, the inn. ".repeat(20);
    ask(mock, { op: "send", userText: "Good evening." });
    writeChat("c1", [...line(), { ...A("m4", head + "One."), swipes: [head + "One."] }]);
    run(mock, "c1", mood("cheerful"));
    ask(mock, { op: "swipe", targetId: "m4", userText: "Good evening." });
    writeChat("c1", [...line(), { ...A("m4", head + "Two."), swipes: [head + "One.", head + "Two."], swipe: 1 }]);
    const second = kept(mock, "m4");
    writeChat("c1", [...line(), { ...A("m4", head + "One."), swipes: [head + "One.", head + "Two."], swipe: 0 }]);
    const first = kept(mock, "m4");
    expect([first.length, second.length]).toEqual([1, 1]);
    expect(first[0].at).not.toBe(second[0].at);
    // a request that failed, then a picture, then a reply made with the insert off
    const after = [...line(), { ...A("m4", head + "One."), swipes: [head + "One."] }, U("m5", "Next.")];
    ask(mock, { op: "send", userText: "Next." });
    writeChat("c1", [...after, { ...A("p1", "A picture."), picture: true } as Msg]);
    expect(kept(mock, "p1")).toEqual([]);
    fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, injection: { enabled: false } }));
    ask(mock, { op: "send", userText: "Next." });
    writeChat("c1", [...after, A("m6", "She nods.")]);
    expect(kept(mock, "m6")).toEqual([]);
  });

  it("an edited reply keeps its own, and only the newest thirty are kept", () => {
    const mock = start();
    let msgs: Msg[] = line();
    for (let i = 0; i < 33; i++) {
      ask(mock, { op: "send", userText: "Line " + i });
      msgs = [...msgs, { ...A("r" + i, "Reply number " + i), swipes: ["Reply number " + i] }, U("u" + i, "Line " + i)];
      writeChat("c1", msgs);
    }
    expect(kept(mock, "r32")).toHaveLength(1);
    expect(kept(mock, "r0")).toEqual([]);
    writeChat("c1", msgs.map((m) => (m.id === "r32" ? { ...m, text: "Another beginning.", swipes: ["Another beginning."] } : m)));
    expect(kept(mock, "r32")).toHaveLength(1);
  });

  it("switched off, nothing is written; a bad request is refused", () => {
    const mock = start();
    fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, injection: { enabled: false } }));
    ask(mock, { op: "send", userText: "Hi." });
    expect(fs.existsSync(path.join(root, "dashboard/sent"))).toBe(false);
    expect(drive(mock, { method: "GET", path: "/dashboard/sent", query: { chatId: "../x" } }).status).toBe(400);
  });
});
