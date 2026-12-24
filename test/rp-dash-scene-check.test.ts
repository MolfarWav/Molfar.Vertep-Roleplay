/**
 * #706: on the turns of the Thread check the sensor is also asked about the scene as a whole: who is listed as present and has not been
 * named since the last check, and the clothing sentences of those turns.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-check-"));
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
const input = (m: ReturnType<typeof mockHost>) => String(m.requests.at(-1)!.req.messages.at(-1).content);
const config = (o: Record<string, unknown>) => fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, ...o }));
/** A chat grown one turn at a time, each reply read by the sensor; `texts` are the replies, `out` what the sensor says of each. */
const play = (mock: ReturnType<typeof mockHost>, texts: string[], out: (i: number) => Record<string, unknown> = () => ({})) => {
  const msgs: Msg[] = [];
  const blocks: (string | null)[] = [];
  texts.forEach((text, i) => {
    msgs.push(U("u" + i, "I go on."), A("a" + i, text));
    writeChat("c1", msgs);
    mock.push(reply({ present: ["Aria", "Bram"], minutes: 2, ...out(i) }));
    expect(update(mock, "c1").json.ok).toBe(true);
    const t = input(mock);
    blocks.push(t.includes("Scene check\n") ? t.slice(t.indexOf("Scene check\n")).split("\n\n")[0]! : null);
  });
  return blocks;
};
const bare = "Aria tells an old story.";

describe("the scene check", () => {
  it("comes on every fifth turn only, and only with something to ask", () => {
    config({});
    const blocks = play(mockHost(), Array(10).fill(bare).map((t, i) => t + " " + i + " Bram nods."));
    expect(blocks).toEqual(Array(10).fill(null));
  });

  it("asks about somebody nobody has named since the last check, with the last sentence that did", () => {
    config({ threadCheckEvery: 3 });
    const blocks = play(mockHost(), ["Aria and Bram sit down. Bram looks for his coat by the door.", ...Array(8).fill(bare).map((t, i) => t + " " + i)]);
    expect(blocks.map((b) => b !== null)).toEqual([false, false, true, false, false, true, false, false, true]);
    expect(blocks[2]).not.toContain("Listed as present"); // only the coat, so far
    expect(blocks[5]).toContain('not named for 3 turns or more: Bram (last: "Bram looks for his coat by the door.")');
    expect(blocks[5]).not.toContain("Aria (last");
    expect(blocks[5]).toContain("when nothing shows that, they stay");
  });

  it("a name written in another alphabet counts as named", () => {
    config({ threadCheckEvery: 3 });
    const blocks = play(mockHost(), ["Aria and Bram sit down.", ...Array(8).fill(0).map((_, i) => "Брам мовчки киває, Арія сміється. " + i)]);
    expect(blocks.every((b) => b === null)).toBe(true);
  });

  it("quotes the clothing sentences since the last check, oldest first; the answer in the usual keys takes the garment off and the person out", () => {
    config({ threadCheckEvery: 3 });
    const mock = mockHost();
    const texts = ["Aria wears a red coat. Bram waits.", "Aria drops her red coat on a chair.", bare, bare + " 2", bare + " 3", bare + " 4"];
    const blocks = play(mock, texts, (i) => (i === 0 ? { chars: { Aria: { outfit: { see: [{ text: "red coat", slot: "outer" }] } } } } : {}));
    expect(blocks[2]).toMatch(/oldest first:\n- Aria wears a red coat\..*\n- Aria drops her red coat on a chair\./);
    // it missed the coat until it was asked
    expect(last("c1").chars.Aria.outfit).toBe("red coat");
    writeChat("c1", texts.flatMap((t, i) => [U("u" + i, "I go on."), A("a" + i, t + (i === 5 ? " Edited." : ""))]));
    mock.push(reply({ present: ["Aria"], struck: ["Bram"], minutes: 2, chars: { Aria: { outfit: { off: [{ id: last("c1").chars.Aria.items[0].id }] } } } }));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(last("c1").chars.Aria.outfit).toBeNull();
    expect(last("c1").present).toEqual(["Aria"]);
  });

  it("is off with the Thread check, and a hidden message is not quoted", () => {
    config({ threadCheckEvery: 0 });
    expect(play(mockHost(), ["Aria and Bram sit.", ...Array(9).fill(bare).map((t, i) => t + i)]).every((b) => b === null)).toBe(true);
    config({ threadCheckEvery: 3 });
    const line = [U("u0", "Hi."), { ...A("a0", "Aria wears a red coat."), hidden: true }, U("u1", "Hi."), A("a1", "Aria wears a green hat."), U("u2", "Now."), A("a2", bare)];
    const ctx = { fsx: mockHost().host.fs, meta: { characterId: "aria" }, cfg: { threadCheckEvery: 3 }, line: line.map((msg) => ({ key: msg.id, msg })), base: { key: "a1", snap: { turn: 2, present: ["Aria"], chars: {} } }, newMsgs: line.slice(4), characters: ["Aria"], userName: "You", userNames: ["You"], souls: {}, state: null };
    const check = P.sceneCheckOf(ctx);
    expect(check.clothes.map((h: any) => h.text)).toEqual(["Aria wears a green hat."]);
  });
});
