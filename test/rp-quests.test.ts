/**
 * #117 (from #94 and #86): threads are quests. A kind for each (main, side, everyday), steps under a main one,
 * a new one above its limit waits as a proposal instead of vanishing, a thread the story leaves alone gets a
 * proposal to close, and everyday ones end by themselves.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
const setConfig = (cfg: Record<string, unknown>) => fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, ...cfg }));
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-quests-"));
  for (const d of ["chats", "characters/aria", "dashboard", "litopys"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "Aria", extensions: { molfar_soul: { v: 1, characters: { Aria: { class: "ally" } } } } }));
  setConfig({});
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
    llm: { request: (key: string, req: any) => { const s = { key, req }; requests.push(s); pending.push(s); }, results, embed: () => {}, embedResults: {} },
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
const U = (id: string, text: string): Msg => ({ id, role: "user", name: "You", text });
const A = (id: string, text: string): Msg => ({ id, role: "char", name: "Aria", text, swipe: 0 });
function writeChat(id: string, msgs: Msg[]) {
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ title: "Chat " + id, characterId: "aria", userName: "You", model: "chat/model", updatedAt: Date.now() }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}
const reply = (o: Record<string, unknown>) => JSON.stringify(o);
const readStateFile = (id: string) => JSON.parse(fs.readFileSync(path.join(root, "dashboard/state", id + ".json"), "utf8"));
const view = (m: Mock) => drive(m, { method: "GET", path: "/dashboard/state", query: { chatId: "c1", view: "1" } }).json.view;
const notes = (m: Mock, body: Record<string, unknown>) => drive(m, { method: "POST", path: "/dashboard/notes", body: { chatId: "c1", ...body } });

// turn n of the chat is read when it has 2n+1 messages
let turns = 0;
function play(mock: Mock, threads: Record<string, unknown> | null, extra: Record<string, unknown> = {}) {
  turns += 1;
  const msgs: Msg[] = [];
  for (let i = 1; i <= 2 * turns + 1; i++) msgs.push(i % 2 ? U("m" + i, "Line " + i + ".") : A("m" + i, "Reply " + i + "."));
  writeChat("c1", msgs);
  mock.push(reply({ present: ["Aria"], minutes: 1, ...(threads ? { threads } : {}), ...extra }));
  drive(mock, { method: "POST", path: "/dashboard/update", body: { chatId: "c1", op: "send" } });
  return view(mock);
}
beforeEach(() => {
  turns = 0;
});
const open = (v: any) => v.threads.filter((t: any) => t.status === "open");
const item = (text: string, kind?: string, parent?: string, id: string | null = null) => ({ id, text, ...(kind ? { kind } : {}), ...(parent ? { parent } : {}) });

describe("kinds and steps from the sensor's report", () => {
  it("a new thread carries its kind; no kind, or an odd one, is a side quest", () => {
    const mock = mockHost();
    const v = play(mock, { open: [item("Find the key", "main"), item("Water the plants", "everyday"), item("Who is the stranger?"), item("Odd one", "epic")] });
    // the limit of main is 1, side 3: all four fit (everyday is not counted)
    expect(open(v).map((t: any) => [t.text, t.kind])).toEqual([["Find the key", "main"], ["Water the plants", "everyday"], ["Who is the stranger?", "side"], ["Odd one", "side"]]);
    expect(v.proposals).toEqual([]);
  });

  it("a step goes under an open main quest; under anything else it is a side quest", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main"), item("A side line", "side")] });
    const v = play(mock, {
      open: [item("Find the key", "main", undefined, "t1"), item("A side line", "side", undefined, "t2"), item("Search the cellar", "side", "t1"), item("Step under a side", "side", "t2")],
    });
    const by = (text: string) => v.threads.find((t: any) => t.text === text);
    expect(by("Search the cellar")).toMatchObject({ parent: "t1" });
    expect(by("Step under a side").parent).toBeUndefined();
  });

  it("a kept thread keeps its kind and parent even when the report repeats it without them", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    const v = play(mock, { open: [item("Find the key", undefined, undefined, "t1")] });
    expect(open(v)[0]).toMatchObject({ id: "t1", kind: "main" });
  });

  it("old snapshots (no kind) read as side quests", () => {
    expect(P.questKind({ id: "t1", text: "x", status: "open" })).toBe("side");
    expect(P.questKind({ kind: "main" })).toBe("main");
    expect(P.questKind({ kind: "nonsense" })).toBe("side");
  });

  it("a step goes with its main quest when that is resolved, and comes back when it is reopened", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Search the cellar", "side", "t1")] });
    // the owner closes the main quest: its open step closes with it, it is not left as a side quest
    notes(mock, { op: "thread-edit", id: "t1", status: "resolved" });
    const v = view(mock);
    expect(open(v)).toEqual([]);
    expect(v.threads.find((t: any) => t.text === "Search the cellar")).toMatchObject({ status: "resolved", parent: "t1" });
    notes(mock, { op: "thread-edit", id: "t1", status: "open" });
    expect(open(view(mock)).map((t: any) => [t.text, t.parent])).toEqual([["Find the key", undefined], ["Search the cellar", "t1"]]);
  });

  it("a step whose main quest is no longer main stands alone", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Search the cellar", "side", "t1")] });
    notes(mock, { op: "thread-edit", id: "t1", kind: "side" });
    expect(open(view(mock)).map((t: any) => [t.text, t.parent])).toEqual([["Find the key", undefined], ["Search the cellar", undefined]]);
  });
});

describe("the limits and the proposal queue (#86)", () => {
  it("a new quest above its limit waits as a proposal, once, with its kind", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    const v = play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Take the throne", "main")] });
    expect(open(v).map((t: any) => t.text)).toEqual(["Find the key"]);
    expect(v.proposals).toMatchObject([{ type: "open", why: "limit", kind: "main", text: "Take the throne" }]);
    // the sensor repeating it does not queue it twice
    const v2 = play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Take the throne", "main")] });
    expect(v2.proposals.length).toBe(1);
  });

  it("steps are limited per main quest", () => {
    setConfig({ maxSteps: 1 });
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    const v = play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Step one", "side", "t1"), item("Step two", "side", "t1")] });
    expect(open(v).filter((t: any) => t.parent).length).toBe(1);
    expect(v.proposals).toMatchObject([{ type: "open", parent: "t1", text: "Step two" }]);
  });

  it("accepting opens it; a full kind needs the quest it replaces", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    const v = play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Take the throne", "main")] });
    const id = v.proposals[0].id;
    const refused = notes(mock, { op: "proposal-accept", id });
    expect(refused.status).toBe(409);
    expect(open(view(mock)).length).toBe(1);
    const done = notes(mock, { op: "proposal-accept", id, replace: "t1" });
    expect(done.status).toBe(200);
    const after = view(mock);
    expect(open(after).map((t: any) => [t.text, t.kind, t.by])).toEqual([["Take the throne", "main", undefined]]);
    expect(after.threads.find((t: any) => t.id === "t1").status).toBe("resolved");
    expect(after.proposals).toEqual([]);
  });

  it("accepting with room just opens it", () => {
    setConfig({ maxMain: 2 });
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main"), item("A", "main"), item("B", "main")] });
    const v = view(mock);
    expect(v.proposals.length).toBe(1);
    // free a place first, then accept without a replacement
    notes(mock, { op: "thread-edit", id: "t2", status: "resolved" });
    expect(notes(mock, { op: "proposal-accept", id: v.proposals[0].id }).status).toBe(200);
    expect(open(view(mock)).map((t: any) => t.text)).toEqual(["Find the key", "B"]);
  });

  it("a rejected proposal is gone and the same text is not proposed again", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    const v = play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Take the throne", "main")] });
    expect(notes(mock, { op: "proposal-reject", id: v.proposals[0].id }).status).toBe(200);
    expect(view(mock).proposals).toEqual([]);
    const v2 = play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Take the throne", "main")] });
    expect(v2.proposals).toEqual([]);
  });

  it("the owner adding a quest at a full limit queues it instead of failing", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    const r = notes(mock, { op: "thread-add", text: "Take the throne", kind: "main" });
    expect(r.status).toBe(200);
    expect(r.json.queued).toBe(true);
    expect(r.json.view.proposals).toMatchObject([{ type: "open", by: "user", kind: "main", text: "Take the throne" }]);
    const id = r.json.view.proposals[0].id;
    expect(notes(mock, { op: "proposal-accept", id, replace: "t1" }).status).toBe(200);
    expect(open(view(mock)).map((t: any) => [t.text, t.kind])).toEqual([["Take the throne", "main"]]);
  });

  it("the owner's add and edit validate kind and parent", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main"), item("A side line", "side")] });
    expect(notes(mock, { op: "thread-add", text: "x", kind: "epic" }).status).toBe(400);
    expect(notes(mock, { op: "thread-add", text: "x", parent: "t2" }).status).toBe(400);
    expect(notes(mock, { op: "thread-add", text: "Search the cellar", parent: "t1" }).status).toBe(200);
    expect(notes(mock, { op: "thread-edit", id: "t2", kind: "everyday" }).status).toBe(200);
    expect(view(mock).threads.find((t: any) => t.id === "t2").kind).toBe("everyday");
    expect(notes(mock, { op: "thread-edit", id: "t2", parent: "t2" }).status).toBe(400);
    expect(notes(mock, { op: "thread-edit", id: "t2", parent: "t1" }).status).toBe(200);
    expect(view(mock).threads.find((t: any) => t.id === "t2").parent).toBe("t1");
    expect(notes(mock, { op: "thread-edit", id: "t2", parent: null }).status).toBe(200);
    expect(view(mock).threads.find((t: any) => t.id === "t2").parent).toBeUndefined();
  });

  it("the limits are settings, clamped", () => {
    const mock = mockHost();
    const put = (b: Record<string, unknown>) => drive(mock, { method: "PUT", path: "/dashboard/config", body: b }).json;
    const j = put({ maxMain: 99, maxThreads: 99, maxSteps: 0, maxEveryday: 99, everydayTurns: 99, retireAfter: 99 });
    expect([j.maxMain, j.maxThreads, j.maxSteps, j.maxEveryday, j.everydayTurns, j.retireAfter]).toEqual([10, 20, 1, 20, 30, 10]);
    // steps have no real ceiling
    expect(put({ maxSteps: 50 }).maxSteps).toBe(50);
    expect(put({ maxSteps: 99999 }).maxSteps).toBe(1000);
    // up to ten main and twenty side quests are accepted as typed
    const m = put({ maxMain: 10, maxThreads: 20 });
    expect([m.maxMain, m.maxThreads]).toEqual([10, 20]);
    // the defaults: 1 main, 3 side, 6 steps, 10 everyday
    const k = put({ maxMain: 1, maxThreads: 3, maxSteps: 6, maxEveryday: 10, everydayTurns: 8, retireAfter: 3 });
    expect([k.maxMain, k.maxThreads, k.maxSteps, k.maxEveryday, k.everydayTurns, k.retireAfter]).toEqual([1, 3, 6, 10, 8, 3]);
    const stored = JSON.parse(fs.readFileSync(path.join(root, "dashboard/config.json"), "utf8"));
    expect(stored.maxMain).toBeUndefined();
    expect(stored.maxSteps).toBeUndefined();
    expect(stored.maxEveryday).toBeUndefined();
    expect(stored.retireAfter).toBeUndefined();
  });
});

describe("threads left open (#86)", () => {
  const keep = (...ids: string[]) => ({ open: ids.map((id) => item("Who took the letter?", undefined, undefined, id)) });

  it("a thread the checks leave alone gets a close proposal, once", () => {
    setConfig({ threadCheckEvery: 1, retireAfter: 2 });
    const mock = mockHost();
    play(mock, { open: [item("Who took the letter?")] });
    const v2 = play(mock, keep("t1"));
    expect(v2.proposals).toEqual([]);
    const v3 = play(mock, keep("t1"));
    expect(v3.proposals).toMatchObject([{ type: "close", why: "stale", threadId: "t1", text: "Who took the letter?" }]);
    const v4 = play(mock, keep("t1"));
    expect(v4.proposals.length).toBe(1);
  });

  it("accepting closes the thread; keeping it waits as long again, then asks again", () => {
    setConfig({ threadCheckEvery: 1, retireAfter: 2 });
    const mock = mockHost();
    play(mock, { open: [item("Who took the letter?")] });
    play(mock, keep("t1"));
    const v3 = play(mock, keep("t1"));
    expect(notes(mock, { op: "proposal-reject", id: v3.proposals[0].id }).status).toBe(200);
    expect(view(mock).proposals).toEqual([]);
    expect(play(mock, keep("t1")).proposals).toEqual([]);
    const again = play(mock, keep("t1"));
    expect(again.proposals).toMatchObject([{ type: "close", threadId: "t1" }]);
    expect(notes(mock, { op: "proposal-accept", id: again.proposals[0].id }).status).toBe(200);
    const done = view(mock);
    expect(done.threads.find((t: any) => t.id === "t1").status).toBe("resolved");
    expect(done.proposals).toEqual([]);
  });

  it("a reworded thread starts over, and 0 never asks", () => {
    setConfig({ threadCheckEvery: 1, retireAfter: 2 });
    const mock = mockHost();
    play(mock, { open: [item("Who took the letter?")] });
    play(mock, keep("t1"));
    const v = play(mock, { open: [item("Who took the letter, and why?", undefined, undefined, "t1")] });
    expect(v.proposals).toEqual([]);
    setConfig({ threadCheckEvery: 1, retireAfter: 0 });
    for (let i = 0; i < 4; i++) expect(play(mock, { open: [item("Who took the letter, and why?", undefined, undefined, "t1")] }).proposals).toEqual([]);
  });

  it("everyday quests are never proposed for closing; they end by themselves", () => {
    setConfig({ threadCheckEvery: 1, retireAfter: 1, everydayTurns: 3 });
    const mock = mockHost();
    play(mock, { open: [item("Feed the cat", "everyday")] });
    const same = { open: [item("Feed the cat", "everyday", undefined, "t1")] };
    expect(open(play(mock, same)).length).toBe(1);
    expect(play(mock, same).proposals).toEqual([]);
    // turn 4: three turns after it opened (turn 1)
    const v = play(mock, same);
    expect(open(v).length).toBe(0);
    expect(v.threads[0]).toMatchObject({ id: "t1", status: "resolved", resolvedAt: 4 });
    expect(v.proposals).toEqual([]);
  });

  it("no more than ten everyday quests stay open, or as many as the setting says", () => {
    const mock = mockHost();
    const names = "abcdefghijkl".split("");
    const v = play(mock, { open: names.map((x) => item("Chore " + x, "everyday")) });
    expect(open(v).map((t: any) => t.text)).toEqual(names.slice(2).map((x) => "Chore " + x));
    const mock2 = mockHost();
    setConfig({ maxEveryday: 3 });
    const w = play(mock2, { open: names.slice(0, 5).map((x) => item("Errand " + x, "everyday")) });
    expect(open(w).map((t: any) => t.text)).toEqual(["Errand c", "Errand d", "Errand e"]);
  });
});

describe("what the sensor and the story model read", () => {
  it("the sensor sees each thread's kind and how full the limits are", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main"), item("Water the plants", "everyday")] });
    play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Water the plants", "everyday", undefined, "t2"), item("Search the cellar", "side", "t1")] });
    const input = mock.requests.at(-1)!.req.messages[0].content as string;
    expect(input).toContain('Open threads: t1 [main] "Find the key", t2 [everyday] "Water the plants"');
    expect(input).toContain("Open thread limits: main 1/1, side 0/3, steps per main thread 6 (everyday threads are not counted).");
    expect(P.DEFAULT_PROMPTS.sensor).toContain("Give each new thread a kind");
    expect(P.DEFAULT_PROMPTS.sensor).toContain("parent set to that main thread's id");
  });

  it("the reply gets main quests first with their steps, then side ones; everyday stay out", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main"), item("A side line", "side"), item("Feed the cat", "everyday")] });
    play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("A side line", "side", undefined, "t2"), item("Feed the cat", "everyday", undefined, "t3"), item("Search the cellar", "side", "t1")] });
    const turn = { op: "send", speakerName: "Aria", targetId: "", userText: "hi" };
    const ins = P.buildInsert(mock.host.fs, "c1", turn, P.loadConfig ? P.loadConfig(mock.host.fs) : { injection: {} });
    expect(ins.text).toContain("[Open threads the story can move toward: Find the key (next steps: Search the cellar); A side line.]");
    expect(ins.text).not.toContain("Feed the cat");
  });

  it("the previous default sensor prompt still counts as the default", () => {
    const past = P.PAST_DEFAULT_PROMPTS.sensor as string[];
    const before = past.at(-17)!;
    expect(before).toContain("up to the open thread limit given in the input");
    expect(before).not.toContain("Give each new thread a kind");
    expect(before.replace("- Keep open threads, up to the open thread limit given in the input: unanswered questions or promises that drive the story. A question, greeting or order with nothing at stake is not a thread.", past.at(-10)!.match(/- Keep open threads, up to the open thread limits[\s\S]*?parent set to that main thread's id\. Only main threads have steps\./)![0])).toBe(past.at(-16));
  });

  it("proposals ride the state file, not the snapshot, and a rebuilt state starts without them", () => {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main")] });
    play(mock, { open: [item("Find the key", "main", undefined, "t1"), item("Take the throne", "main")] });
    const st = readStateFile("c1");
    expect(st.proposals.length).toBe(1);
    expect(st.counters.proposal).toBe(1);
    expect(Object.values(st.snapshots).every((s: any) => s.proposals === undefined)).toBe(true);
  });
});

describe("Story, move with quests and a twist (#117)", () => {
  const ask = (mock: Mock, messages: any = [{ role: "system", content: "card" }, { role: "assistant", content: "Y" }, { role: "user", content: "Z" }]) =>
    P.llmRequest({ key: "reply", request: { sessionId: "c1", messages }, turn: { op: "send" } }, mock.host) as { messages: any[] };
  const arm = (mock: Mock, body: Record<string, unknown> = {}) => drive(mock, { method: "POST", path: "/dashboard/nudge", body: { chatId: "c1", ...body } });
  const lastText = (out: { messages: any[] }) => String(out.messages[out.messages.length - 1].content);
  const nudgeFile = () => path.join(root, "dashboard/nudge/c1.json");
  /** t1 main with steps t5 and t6, side t2 and t3, everyday t4 */
  function started() {
    const mock = mockHost();
    play(mock, { open: [item("Find the key", "main"), item("A side line", "side"), item("Another line", "side"), item("Feed the cat", "everyday")] });
    play(mock, {
      open: [
        item("Find the key", "main", undefined, "t1"), item("A side line", "side", undefined, "t2"), item("Another line", "side", undefined, "t3"), item("Feed the cat", "everyday", undefined, "t4"),
        item("Search the cellar", "side", "t1"), item("Ask the innkeeper", "side", "t1"),
      ],
    });
    return mock;
  }

  it("a twist is armed on its own and the next reply gets the twist note, once", () => {
    const mock = started();
    const armed = arm(mock, { twist: true, threadId: "t1" });
    expect(armed.json.nudge).toMatchObject({ threadId: null, twist: true });
    expect(JSON.parse(fs.readFileSync(nudgeFile(), "utf8"))).toMatchObject({ v: 1, threadId: null, twist: true });
    expect(view(mock).nudge).toMatchObject({ twist: true });
    const text = lastText(ask(mock));
    expect(text.startsWith("Z\n\n[For this reply only:")).toBe(true);
    expect(text).toContain("belongs to none of the open threads");
    expect(text).not.toContain("pulling on");
    expect(fs.existsSync(nudgeFile())).toBe(false);
    expect(lastText(ask(mock))).not.toContain("For this reply only");
  });

  it("arming a thread after a twist replaces it, and a plain nudge has no twist flag", () => {
    const mock = started();
    arm(mock, { twist: true });
    const next = arm(mock, { threadId: "t2" });
    expect(next.json.nudge.twist).toBeUndefined();
    expect(JSON.parse(fs.readFileSync(nudgeFile(), "utf8"))).toEqual({ v: 1, threadId: "t2", at: next.json.nudge.at });
  });

  it("a step can be picked; a main quest brings its steps; any means main and side quests, not steps or everyday", () => {
    const mock = started();
    expect(arm(mock, { threadId: "t5" }).status).toBe(200);
    expect(lastText(ask(mock))).toContain("pulling on this open thread: Search the cellar.");
    arm(mock, { threadId: "t1" });
    expect(lastText(ask(mock))).toContain("pulling on this open thread: Find the key (next steps: Search the cellar; Ask the innkeeper).");
    arm(mock);
    const any = lastText(ask(mock));
    expect(any).toContain("pulling on one of these open threads: Find the key (next steps: Search the cellar; Ask the innkeeper); A side line; Another line.");
    expect(any).not.toContain("Feed the cat");
  });

  it("with only everyday quests open, any still names them; with none, nothing", () => {
    const mock = mockHost();
    play(mock, { open: [item("Feed the cat", "everyday")] });
    arm(mock);
    expect(lastText(ask(mock))).toContain("pulling on one of these open threads: Feed the cat.");
  });

  it("the twist prompt is a setting with a default, and the old nudge prompt is untouched", () => {
    const mock = mockHost();
    const get = () => drive(mock, { method: "GET", path: "/dashboard/config" }).json;
    expect(get().nudgeTwist).toBe(P.DEFAULT_PROMPTS.nudgeTwist);
    expect(get().custom).not.toContain("nudgeTwist");
    drive(mock, { method: "PUT", path: "/dashboard/config", body: { nudgeTwist: "Surprise me." } });
    expect(get().nudgeTwist).toBe("Surprise me.");
    expect(get().custom).toContain("nudgeTwist");
    expect(get().nudge).toBe(P.DEFAULT_PROMPTS.nudge);
    expect(P.twistText(P.loadConfig ? P.loadConfig(mock.host.fs) : { nudgeTwist: "Surprise me." })).toBe("Surprise me.");
    drive(mock, { method: "DELETE", path: "/dashboard/config/prompts", query: { key: "nudgeTwist" } });
    expect(get().nudgeTwist).toBe(P.DEFAULT_PROMPTS.nudgeTwist);
  });
});

describe("event ids the sensor makes up (#86)", () => {
  const ev = (id: string, extra: Record<string, unknown> = {}) => ({ id, weight: "routine", from: "user", to: "Aria", quote: "a line", ...extra });
  const cfg = (m: Mock) => drive(m, { method: "GET", path: "/dashboard/config" }).json;

  it("a close id is the known event; an unclear one stays other", () => {
    const vocab = P.buildVocab([]);
    expect(P.matchEventId("jealousy", vocab)).toBe("jealous_scene");
    expect(P.matchEventId("check_on_her", vocab)).toBe("checked_on_her");
    expect(P.matchEventId("kept_her_promise", vocab)).toBe("kept_promise");
    expect(P.matchEventId("threatened", vocab)).toBe("threat");
    expect(P.matchEventId("gave_gift", vocab)).toBe("gift");
    // touched_her fits gentle_touch and unwanted_touch equally well: no guess
    expect(P.matchEventId("touched_her", vocab)).toBeNull();
    for (const bad of ["greeted", "", "the_her", "zzzz", "other"]) expect(P.matchEventId(bad, vocab)).toBeNull();
  });

  it("a report with made-up ids lands on the nearest event, or on other", () => {
    const mock = mockHost();
    const v = play(mock, null, { events: [ev("jealousy"), ev("check_on_her"), ev("greeted")] });
    expect(v.events.map((e: any) => [e.id, e.family])).toEqual([["jealous_scene", "conflict"], ["checked_on_her", "warmth"], ["other", "other"]]);
  });

  it("what nobody could place is counted across chats, with the last quote; matched ids are not in it", () => {
    const mock = mockHost();
    play(mock, null, { events: [ev("greeted", { quote: "Hello there" }), ev("jealousy")] });
    play(mock, null, { events: [ev("greeted", { quote: "Hi again" })] });
    expect(cfg(mock).otherSeen).toMatchObject([{ id: "greeted", n: 2, quote: "Hi again" }]);
    // once it is an event of its own, it leaves the list
    drive(mock, { method: "PUT", path: "/dashboard/events", body: { events: [{ id: "greeted", family: "warmth", meaning: "said hello", deltas: { trust: 1 } }] } });
    expect(cfg(mock).otherSeen).toEqual([]);
  });

  it("one id, or all of them, can be forgotten", () => {
    const mock = mockHost();
    play(mock, null, { events: [ev("greeted"), ev("waved")] });
    expect(cfg(mock).otherSeen.map((r: any) => r.id).sort()).toEqual(["greeted", "waved"]);
    expect(drive(mock, { method: "DELETE", path: "/dashboard/other-seen", body: { id: "nope" } }).status).toBe(404);
    expect(drive(mock, { method: "DELETE", path: "/dashboard/other-seen", body: { id: "greeted" } }).json.otherSeen.map((r: any) => r.id)).toEqual(["waved"]);
    expect(drive(mock, { method: "DELETE", path: "/dashboard/other-seen", body: {} }).json.otherSeen).toEqual([]);
  });

  it("a significant event with no quote counts as routine and the view says so; a quoted one and a pivotal one stay", () => {
    const mock = mockHost();
    const v = play(mock, null, { events: [ev("kept_promise", { weight: "significant", quote: "" }), ev("compliment", { weight: "significant", quote: "You did well" }), ev("kept_promise", { weight: "pivotal", quote: "" })] });
    expect(v.events.map((e: any) => e.weight)).toEqual(["routine", "significant", "pivotal"]);
    expect(v.keptOut).toMatchObject({ noQuote: 1, user: 0, absent: 0 });
    // the next report that has none clears the notice
    expect(play(mock, null, { events: [ev("compliment")] }).keptOut).toBeNull();
  });

  it("the list is bounded and ignores odd keys", () => {
    const mock = mockHost();
    play(mock, null, { events: Array.from({ length: 40 }, (_, i) => ev("odd_thing_" + String.fromCharCode(97 + (i % 26)) + i)).concat([ev("__proto__"), ev("Has Spaces!!")]) });
    const rows = cfg(mock).otherSeen;
    expect(rows.length).toBeLessThanOrEqual(30);
    expect(rows.some((r: any) => r.id.startsWith("__"))).toBe(false);
    expect(Object.getPrototypeOf(JSON.parse(fs.readFileSync(path.join(root, "dashboard/other-seen.json"), "utf8")).seen)).toBe(Object.prototype);
  });
});

// #400: a quest settled in two turns stayed open for forty, because the rules said "silence is not resolution".
describe("quests close when done, failed or dropped (#400)", () => {
  it("the default rules ask for a done-when and every-turn checks; the old rules are the newest past default", () => {
    const threads = P.DEFAULT_SENSOR_PARTS.threads as string;
    expect(threads).toContain(" | done when: ");
    expect(threads).toContain("Every turn, check every open thread");
    expect(threads).toContain("A thread tied to one scene ends with that scene.");
    expect(threads).not.toContain("Silence is not resolution");
    const past = P.PAST_DEFAULT_PROMPTS.sensor as string[];
    expect(past.at(-10)).toContain("Silence is not resolution: a thread nobody mentioned stays open.");
    // the newest past default is the previous default as a whole, so a saved copy of it follows the update
    // (the clock rules came after it: those lines are left out of both)
    const bare = (text: string) => text.replace(/\nThreads:\n[\s\S]*?\n\nKeep the whole reply compact/, "").replace(/^- (?:minutes|time and day|time|day):.*\n/gm, "");
    // (the newest past default is the default with the shut-out rule of #499 taken back, so the rules compared are the quest rules only)
    expect(bare(past.at(-10)!)).toBe(bare(past.at(-7)!));
  });

  it("splitDone keeps the goal as the text and the condition apart; a plain text is all goal", () => {
    expect(P.splitDone("Find the key | done when: the key is found or lost")).toEqual({ text: "Find the key", done: "the key is found or lost" });
    expect(P.splitDone("Find the key|Done When:  found")).toEqual({ text: "Find the key", done: "found" });
    expect(P.splitDone("Find the key")).toEqual({ text: "Find the key", done: "" });
    expect(P.splitDone(" | done when: nothing before it")).toEqual({ text: "| done when: nothing before it", done: "" });
    expect(P.splitDone(null)).toEqual({ text: "", done: "" });
  });

  it("a new quest stores its done-when apart; the box shows the goal, the sensor reads both", () => {
    const mock = mockHost();
    let v = play(mock, { open: [item("Find the key | done when: the key is in Aria's hands", "main")] });
    expect(open(v).map((t: any) => [t.text, t.done])).toEqual([["Find the key", "the key is in Aria's hands"]]);
    // the next turn's sensor input carries the condition back
    play(mock, { open: [item("Find the key", "main", undefined, "t1")] });
    const input = String(mock.requests.at(-1)!.req.messages[0].content);
    expect(input).toContain('t1 [main] "Find the key | done when: the key is in Aria\'s hands"');
    // a kept quest keeps its done-when when the report repeats the goal alone, and takes a new one when it is given
    v = view(mock);
    expect(open(v)[0].done).toBe("the key is in Aria's hands");
    v = play(mock, { open: [item("Find the key | done when: the key is found", "main", undefined, "t1")] });
    expect(open(v)[0]).toMatchObject({ text: "Find the key", done: "the key is found" });
    // the reply model is not given the condition
    expect(JSON.stringify(v.threads)).not.toContain("| done when");
  });

  it("a quest waiting above its limit keeps its done-when, and an accepted one carries it", () => {
    setConfig({ maxThreads: 1 });
    const mock = mockHost();
    play(mock, { open: [item("Who is the stranger?")] });
    let v = play(mock, { open: [item("Who is the stranger?", undefined, undefined, "t1"), item("Pay the debt | done when: the debt is paid")] });
    const p = v.proposals.find((x: any) => x.type === "open");
    expect(p).toMatchObject({ text: "Pay the debt", done: "the debt is paid" });
    notes(mock, { op: "proposal-accept", id: p.id, replace: "t1" });
    v = view(mock);
    expect(open(v).find((t: any) => t.text === "Pay the debt").done).toBe("the debt is paid");
  });

  it("a saved Threads part equal to a past default follows the new default", () => {
    const mock = mockHost();
    const oldThreads = P.PAST_DEFAULT_PROMPTS.sensor.at(-10).match(/Threads:\n[\s\S]*?(?=\n\nKeep the whole reply compact)/)[0];
    expect(oldThreads).toContain("Silence is not resolution");
    // as a settings page left open across the update would save it
    fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, sensorParts: { threads: oldThreads, role: "Blocks." } }));
    const cfg = drive(mock, { method: "GET", path: "/dashboard/config" }).json;
    expect(cfg.sensorParts.find((x: any) => x.key === "threads")).toMatchObject({ text: P.DEFAULT_SENSOR_PARTS.threads, custom: false });
    expect(cfg.sensorParts.find((x: any) => x.key === "role")).toMatchObject({ text: "Blocks.", custom: true });
    drive(mock, { method: "PUT", path: "/dashboard/config", body: { sensorParts: { threads: oldThreads } } });
    expect(JSON.parse(fs.readFileSync(path.join(root, "dashboard/config.json"), "utf8")).sensorParts).toEqual({ role: "Blocks." });
  });
});

// #461: a character pressed the user's character for "one true thing" every turn. The demand was recorded as a thread and
// as the character's goal, shown back as "Wants: ..." and "the open threads are there to pull on", and pressed again.
describe("a demand on the user's character closes once answered (#461)", () => {
  it("the default says it; the rules before it are the newest past default and a saved copy of them follows the default", () => {
    const threads = P.DEFAULT_SENSOR_PARTS.threads as string;
    expect(threads).toContain("or it is a demand on the user's character that they have answered, refused or turned aside once.");
    expect(threads).toContain("never write it as that character's goal");
    expect(threads).toContain("never one that nobody asked");
    const past = P.PAST_DEFAULT_PROMPTS.sensor as string[];
    const before = past.at(-8)!;
    expect(before).not.toContain("never write it as that character's goal");
    expect(before).toContain("Every turn, check every open thread");
    expect(before).toContain("nobody pursues it any more. A thread tied to one scene ends with that scene.");
    // the same prompt with the two changes taken back is the newest past default
    const text = P.DEFAULT_PROMPTS.sensor as string;
    const taken = past.at(-7)!
      .replace("nobody pursues it any more, or it is a demand on the user's character that they have answered, refused or turned aside once.", "or nobody pursues it any more.")
      .split("\n")
      .filter((l) => !l.includes("never write it as that character's goal"))
      .join("\n");
    expect(taken).toBe(before);
    const mock = mockHost();
    fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, sensor: before }));
    const cfg = drive(mock, { method: "GET", path: "/dashboard/config" }).json;
    expect(cfg.custom).toEqual([]);
    expect(cfg.sensor).toBe(text);
  });
});
