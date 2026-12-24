/**
 * The agents plugin (plugins/agents/plugin.js): install, permissions, a run after a reply in the engine's
 * two-phase style (the plugin asks, the test plays the model), the agent's own state, the run log and the hint for
 * the next reply. The generated copy of the checker and the executor must match their sources.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import keeper from "./fixtures/dungeon-keeper.vertep-agent.json";
import echo from "./fixtures/scene-echo.vertep-agent.json";
import moves from "./fixtures/next-moves.vertep-agent.json";
import mood from "./fixtures/mood-tracker.vertep-agent.json";
import { AGENT_MAX_ROUNDS, compileAgent } from "../src/canvas-kit/boards/agent-check.js";
import { generatedBlock, withBlock } from "../scripts/sync-agents-plugin";
import { chainAgent, hintAgent } from "./fixtures/chain-agent";

const plugin = (await import(new URL("../plugins/agents/plugin.js", import.meta.url).href)) as typeof import("../plugins/agents/plugin.js");
const engine = (await import(new URL("../plugins/engine/plugin.js", import.meta.url).href)) as typeof import("../plugins/engine/plugin.js");

type Json = Record<string, any>;
const copy = (f: unknown): any => JSON.parse(JSON.stringify(f));

describe("the generated block", () => {
  it("is what the sources say (run: bun scripts/sync-agents-plugin.ts)", () => {
    const now = fs.readFileSync(new URL("../plugins/agents/plugin.js", import.meta.url), "utf8");
    expect(withBlock(now, generatedBlock())).toBe(now);
  });
});

let root: string;
let requests: [string, Json][];
let results: Record<string, Json>;
const host = () => ({
  fs: {
    root,
    read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
    write: (rel: string, content: string) => { const full = path.resolve(root, rel); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, content, "utf8"); },
    list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
    remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
  },
  store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
  llm: { request: (k: string, body: Json) => requests.push([k, body]), results, embed: () => {}, embedResults: {} },
  net: { request: () => {}, results: {} },
  log: () => {},
});
const call = (method: string, p: string, body?: unknown, query?: Json, stash?: Json) =>
  plugin.handleRoute({ method, path: p, query: query ?? {}, body, stash } as never, host() as never) as { status?: number; json?: Json; __llmPending?: boolean };
const j = (p: string, method = "GET", body?: unknown, query?: Json) => call(method, p, body, query).json as Json;
const disk = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const exists = (rel: string) => fs.existsSync(path.join(root, rel));

/** A chat on disk: the transcript is the list of [role, text]. */
function makeChat(id: string, msgs: [string, string][], meta: Json = {}) {
  fs.mkdirSync(path.join(root, "chats"), { recursive: true });
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ id, title: "t", characterId: null, ...meta }));
  setMessages(id, msgs);
}
function setMessages(id: string, msgs: [string, string][], swipes: Record<number, number> = {}) {
  const lines = msgs.map(([role, text], i) => JSON.stringify({ id: "m" + i, role, name: role === "user" ? "Taras" : "Aria", text, swipe: swipes[i] ?? 0 }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), lines.join("\n") + "\n");
}
const CHAT: [string, string][] = [["char", "Welcome, keeper."], ["user", "I summon an imp."], ["char", "A small imp pops into the dark."]];
const useAgent = (id: string, extra: Json = {}) => {
  fs.mkdirSync(path.join(root, "agents", "presets"), { recursive: true });
  fs.writeFileSync(path.join(root, "agents", "presets", "p.json"), JSON.stringify({ format: "vertep-agent-preset", version: 1, id: "p", name: "P", items: [{ agent: id, on: true, ...extra }] }));
  fs.writeFileSync(path.join(root, "agents", "settings.json"), JSON.stringify({ defaultPreset: "p" }));
};
/** Run until the plugin stops asking, the way the engine does: it hands over only the newest pass's answers, and the stash
 *  the plugin returned. `answer` plays the model for each question. */
function runChat(chatId: string, body: Json = {}, answer: (q: Json, key: string) => Json = () => ({ text: "YES" })): Json {
  results = {};
  let stash: Json = { started: 1 };
  for (let pass = 0; pass < 12; pass++) {
    requests = [];
    const r = call("POST", "/agents/run", { chatId, ...body }, undefined, stash) as { json?: Json; __llmPending?: boolean; stash?: Json };
    if (!r.__llmPending) return r.json as Json;
    stash = r.stash ?? stash;
    results = {};
    for (const [k, q] of requests) results[k] = answer(q, k);
  }
  throw new Error("never finished");
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "agents-plugin-"));
  requests = [];
  results = {};
});
afterEach(() => { try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ } });

describe("a script that always runs out of time (#273)", () => {
  const ended = { agent: "a", status: "failed", reason: 'The script of "Count" failed: the script did not stop in 2.5 s and was ended' };
  const ok = { agent: "a", status: "ok" };
  it("is left alone after three such runs in a row, and a run that works ends it", () => {
    expect(plugin.scriptStuck([ended, ended, ended], "a")).toBe(true);
    expect(plugin.scriptStuck([ended, ended], "a")).toBe(false);
    expect(plugin.scriptStuck([ended, ended, ok, ended, ended], "a")).toBe(false);
    expect(plugin.scriptStuck([ended, ended, ended, ok], "a")).toBe(false);
    // other agents' runs do not count, nor do other failures
    expect(plugin.scriptStuck([ended, { agent: "b", status: "ok" }, ended, ended], "a")).toBe(true);
    expect(plugin.scriptStuck([ended, ended, { agent: "a", status: "failed", reason: "the model sent no answer" }], "a")).toBe(false);
    expect(plugin.scriptStuck([{ ...ended, reason: "the scripts of this run used up their time" }, ended, ended], "a")).toBe(true);
    expect(plugin.scriptStuck(undefined as never, "a")).toBe(false);
  });
});

describe("install and permissions", () => {
  it("installs a checked file, keeps it compiled, and waits for the user to confirm the permissions", () => {
    const r = j("/agents/install", "PUT", { file: copy(keeper) });
    expect(r).toMatchObject({ ok: true, id: "dungeon-keeper", updated: false, granted: [], unsupported: [] });
    expect(r.needs).toEqual(["llm", "read:lastUserMessage", "read:own.mana", "show:panel", "write:own.mana"]);
    expect(r.missing).toEqual(r.needs);
    const row = j("/agents/list").agents[0];
    expect(row).toMatchObject({ id: "dungeon-keeper", runnable: false, maxCalls: 1 });
    expect(row.blocker).toMatch(/Waiting for permission/);
    j("/agents/grant", "POST", { id: "dungeon-keeper", tokens: true });
    expect(j("/agents/list").agents[0]).toMatchObject({ runnable: true, blocker: "", missing: [] });
  });

  it("lists the places the chat may move an agent's results to, from its outputs and panels", () => {
    j("/agents/install", "PUT", { file: copy(keeper) });
    j("/agents/install", "PUT", { file: copy(moves) });
    j("/agents/install", "PUT", { file: copy(echo) });
    const by = Object.fromEntries(j("/agents/list").agents.map((a: any) => [a.id, a.places]));
    // choices go above the composer by default and may go to the log or the floating panel
    expect(by["next-moves"].slice(0, 3)).toEqual(["bottom", "log", "float"]);
    // an agent with panels may move them to either bar or the floating button
    expect(by["dungeon-keeper"]).toEqual(expect.arrayContaining(["top1", "top2", "float"]));
    for (const places of Object.values(by)) expect((places as string[]).length).toBeGreaterThan(0);
  });

  it("a file without a derived section is compiled on install", () => {
    const f = copy(keeper);
    delete f.agent.derived;
    const r = j("/agents/install", "PUT", { file: f, grant: true });
    expect(r.ok).toBe(true);
    expect(disk("agents/dungeon-keeper.vertep-agent.json").agent.derived.hash).toBe(keeper.agent.derived.hash);
    expect(r.missing).toEqual([]);
  });

  it("the list carries an estimate of what one run costs, for the screens to show before an agent is turned on (#396)", () => {
    j("/agents/install", "PUT", { file: copy(keeper) });
    const info = j("/agents/list").agents.find((x: Json) => x.id === "dungeon-keeper");
    const asks = keeper.nodes.filter((n: Json) => n.type === "model.ask");
    expect(info.cost.calls).toBe(keeper.agent.derived.maxCalls);
    expect(info.cost.tokensOut).toBe(asks.reduce((t: number, n: Json) => t + (n.params.maxTokens > 0 ? Math.min(n.params.maxTokens, 4000) : 600), 0));
    // every Ask card carries its own text and the framing, so the input side is never below that
    expect(info.cost.tokensIn).toBeGreaterThanOrEqual(asks.length * 70);
    // an agent that never asks a model costs nothing
    const code = copy(keeper);
    code.nodes = [{ id: "in", type: "agent.input", x: 0, y: 0, title: "Input", params: { give: [{ id: "last", source: "lastReply" }] } }, { id: "tpl", type: "text.template", x: 0, y: 0, title: "T", params: { text: "{{last}}" } }, { id: "out", type: "agent.output", x: 0, y: 0, title: "O", params: { kind: "note", title: "N" } }];
    code.edges = [{ id: "a", from: "in:last", to: "tpl:last" }, { id: "b", from: "tpl:text", to: "out:in" }];
    code.agent = { formatVersion: 1, id: "code-only", version: "1.0.0", name: "Code only", trigger: { when: "after" }, models: {}, limits: { maxCalls: 0 } };
    delete code.agent.derived;
    j("/agents/install", "PUT", { file: code });
    expect(j("/agents/list").agents.find((x: Json) => x.id === "code-only").cost).toEqual({ calls: 0, tokensIn: 0, tokensOut: 0 });
  });

  it("a file that lies about what it needs, or does not pass the check, is refused and not stored", () => {
    const lie = copy(keeper);
    lie.agent.derived.needs = ["llm"];
    const res = call("PUT", "/agents/install", { file: lie });
    expect(res.status).toBe(400);
    expect(res.json?.errors.map((e: Json) => e.code)).toContain("E_NEEDS_MISMATCH");
    const broken = copy(keeper);
    delete broken.agent.derived;
    broken.edges.pop();
    expect(call("PUT", "/agents/install", { file: broken }).status).toBe(400);
    expect(call("PUT", "/agents/install", { file: { nope: 1 } }).status).toBe(400);
    expect(call("PUT", "/agents/install", { file: { ...copy(keeper), title: "x".repeat(300000) } }).status).toBe(400);
    expect(exists("agents/dungeon-keeper.vertep-agent.json")).toBe(false);
  });

  it("only the permissions asked for can be granted, and an update keeps what was confirmed", () => {
    j("/agents/install", "PUT", { file: copy(keeper), grant: ["llm", "show:panel", "write:own.bogus"] });
    expect(j("/agents/list").agents[0].granted).toEqual(["llm", "show:panel"]);
    const f = copy(keeper);
    f.agent.version = "1.1.0";
    delete f.agent.derived;
    const r = j("/agents/install", "PUT", { file: f });
    expect(r).toMatchObject({ updated: true, granted: ["llm", "show:panel"] });
  });

  it("`added` marks only what a later version asks for: a half-answered first install has none", () => {
    j("/agents/install", "PUT", { file: copy(keeper) });
    expect(j("/agents/list").agents[0].added).toEqual([]);
    j("/agents/grant", "POST", { id: "dungeon-keeper", tokens: ["llm"] });
    const first = j("/agents/list").agents[0];
    expect(first.granted).toEqual(["llm"]);
    expect(first.missing.length).toBeGreaterThan(0);
    expect(first.added).toEqual([]);
    // the person answered for an older version that asked for "llm" only: every other need is new in this one
    fs.writeFileSync(path.join(root, "agents", "grants", "dungeon-keeper.json"), JSON.stringify({ v: 1, needs: ["llm"], asked: ["llm"] }));
    const later = j("/agents/list").agents[0];
    expect(later.added).toEqual(later.needs.filter((t: string) => t !== "llm" && !later.unsupported.includes(t)));
    expect(later.added.length).toBeGreaterThan(0);
  });

  it("an agent that writes Dashboard fields is asked for the write per field and can be granted it (#132)", () => {
    const r = j("/agents/install", "PUT", { file: copy(mood) });
    expect(r.unsupported).toEqual([]);
    expect(r.needs).toEqual(expect.arrayContaining(["read:state.mood", "write:state.mood"]));
    expect(r.missing).toEqual(r.needs);
    // one switch grants one field: the other stays off, and the agent waits for it
    j("/agents/grant", "POST", { id: "mood-tracker", tokens: r.needs.filter((t: string) => t !== "write:state.mood") });
    expect(j("/agents/list").agents[0].blocker).toMatch(/Waiting for permission/);
    j("/agents/grant", "POST", { id: "mood-tracker", tokens: true });
    expect(j("/agents/list").agents[0]).toMatchObject({ runnable: true, missing: [] });
  });

  it("a file that writes `present`, which agents may only read, is refused by the checker", () => {
    const f = copy(mood);
    f.nodes.find((n: Json) => n.id === "save").params.field = "present";
    delete f.agent.derived;
    const res = call("PUT", "/agents/install", { file: f });
    expect(res.status).toBe(400);
    expect(res.json?.errors.map((e: Json) => e.code)).toContain("E_DASH_FIELD");
  });

  it("remove deletes the file and the permissions", () => {
    j("/agents/install", "PUT", { file: copy(keeper), grant: true });
    j("/agents/dungeon-keeper", "DELETE");
    expect(j("/agents/list").agents).toEqual([]);
    expect(exists("agents/grants/dungeon-keeper.json")).toBe(false);
  });

  it("other paths are not ours", () => {
    expect(plugin.handleRoute({ method: "GET", path: "/world/state", query: {} } as never, host() as never)).toBeNull();
  });
});

describe("a run after a reply", () => {
  beforeEach(() => {
    j("/agents/install", "PUT", { file: copy(keeper), grant: true });
    makeChat("c1", CHAT);
    useAgent("dungeon-keeper");
  });

  it("asks the model first and changes nothing until it has the answer", () => {
    requests = [];
    const r = call("POST", "/agents/run", { chatId: "c1" });
    expect(r.__llmPending).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0][0]).toBe("ag_0_" + keeper.nodes.findIndex((n) => n.id === "ask"));
    expect(requests[0][1].messages[0].content).toContain("I summon an imp.");
    expect(requests[0][1].messages[0].content).toMatch(/YES or NO/);
    expect(exists("agents/state/c1/dungeon-keeper.json")).toBe(false);
  });

  it("YES pays 10 mana; the state, the log and the output are kept", () => {
    const r = runChat("c1");
    expect(r.ran).toEqual([{ agent: "dungeon-keeper", status: "ok", calls: 1, writes: 1, outputs: 1 }]);
    expect(j("/agents/state", "GET", undefined, { chatId: "c1", agent: "dungeon-keeper" }).own).toEqual({ mana: 40, rooms: [] });
    const log = j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ agent: "dungeon-keeper", key: "m2#0", status: "ok", calls: 1, writes: [{ op: "own.add", field: "mana", by: -10 }] });
  });

  it("the log keeps the model's answers by card id, so the Try tab can replay them (#211)", () => {
    runChat("c1");
    expect(j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0]).toMatchObject({ answers: { ask: "YES" } });
    expect(j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0].answersCut).toBeUndefined();
  });

  it("a long answer is cut in the log and marked as cut (#211)", () => {
    runChat("c1", {}, () => ({ text: "YES " + "x".repeat(7000) }));
    const run = j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0];
    expect(run.answers.ask).toHaveLength(6000);
    expect(run.answersCut).toEqual(["ask"]);
  });

  it("the same reply is not run twice, a regenerated one replaces the run instead of counting twice, a new reply counts", () => {
    runChat("c1");
    expect(runChat("c1").skipped).toEqual([{ agent: "dungeon-keeper", why: "already ran for this reply" }]);
    setMessages("c1", CHAT, { 2: 1 }); // swipe 2 of the last reply
    runChat("c1");
    expect(j("/agents/state", "GET", undefined, { chatId: "c1", agent: "dungeon-keeper" }).own.mana).toBe(40);
    setMessages("c1", [...CHAT, ["user", "Again."], ["char", "Another imp."]]);
    runChat("c1");
    expect(j("/agents/state", "GET", undefined, { chatId: "c1", agent: "dungeon-keeper" }).own.mana).toBe(30);
  });

  it("NO and an unreadable answer change nothing", () => {
    runChat("c1", {}, () => ({ text: "No." }));
    expect(j("/agents/state", "GET", undefined, { chatId: "c1", agent: "dungeon-keeper" }).own.mana).toBe(50);
    setMessages("c1", [...CHAT, ["user", "x"], ["char", "y"]]);
    runChat("c1", {}, () => ({ text: "Hmm, hard to say" }));
    expect(j("/agents/state", "GET", undefined, { chatId: "c1", agent: "dungeon-keeper" }).own.mana).toBe(50);
  });

  it("a failed model call is logged, leaves the state alone, and the next reply tries again", () => {
    const r = runChat("c1", {}, () => ({ error: "429 rate limit" }));
    expect(r.ran[0]).toMatchObject({ status: "failed" });
    expect(r.ran[0].reason).toContain("429");
    expect(exists("agents/state/c1/dungeon-keeper.json")).toBe(false);
    expect(runChat("c1").ran[0].status).toBe("ok"); // a failed run does not block a retry of the same reply
  });

  it("an empty answer counts as a failed call", () => {
    expect(runChat("c1", {}, () => ({ text: "  " })).ran[0].status).toBe("failed");
  });

  it("skips an agent that is off in the chat, is not installed, has no permission, or runs only by hand", () => {
    fs.writeFileSync(path.join(root, "chats", "c1.meta.json"), JSON.stringify({ id: "c1", agents: { v: 1, own: [{ agent: "dungeon-keeper", on: false }, { agent: "ghost-agent", on: true }] } }));
    expect(runChat("c1")).toEqual({ ok: true, ran: [], skipped: [{ agent: "ghost-agent", why: "not installed" }] });
    fs.writeFileSync(path.join(root, "chats", "c1.meta.json"), JSON.stringify({ id: "c1", agents: { v: 1, own: [{ agent: "dungeon-keeper", on: true, phase: "manual" }] } }));
    expect(runChat("c1").ran).toEqual([]);
    j("/agents/grant", "POST", { id: "dungeon-keeper", tokens: ["llm"] });
    fs.writeFileSync(path.join(root, "chats", "c1.meta.json"), JSON.stringify({ id: "c1" }));
    expect(runChat("c1").skipped[0].why).toMatch(/Waiting for permission/);
  });

  it("a manual run goes ahead whatever the trigger says; a before-agent is not started after a reply", () => {
    fs.writeFileSync(path.join(root, "chats", "c1.meta.json"), JSON.stringify({ id: "c1", agents: { v: 1, own: [{ agent: "dungeon-keeper", on: true, phase: "before" }] } }));
    expect(runChat("c1").skipped[0].why).toMatch(/runs before the reply, not after it/);
    expect(runChat("c1", { agent: "dungeon-keeper" }).ran[0].status).toBe("ok");
  });

  it("everyN and keywords gate the run", () => {
    const install = (trigger: Json) => { const f = copy(keeper); f.agent.trigger = trigger; delete f.agent.derived; j("/agents/install", "PUT", { file: f, grant: true }); };
    install({ when: "after", everyN: 2 });
    expect(runChat("c1").ran[0].status).toBe("ok"); // two replies: 2 % 2 == 0
    setMessages("c1", [...CHAT, ["user", "x"], ["char", "y"]]); // three replies
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/);
    install({ when: "after", keywords: ["dragon"] });
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/);
    setMessages("c1", [...CHAT, ["user", "x"], ["char", "The IMP bows."]]);
    install({ when: "after", keywords: ["imp"] });
    expect(runChat("c1").ran[0].status).toBe("ok"); // not case-sensitive, looked for in the last two messages
  });

  it("trigger.scan sets how many messages the keywords are looked for in (#396)", () => {
    const install = (trigger: Json) => { const f = copy(keeper); f.agent.trigger = trigger; delete f.agent.derived; return call("PUT", "/agents/install", { file: f, grant: true }); };
    // "imp" was said four messages ago: the last two messages (the default) do not hold it
    setMessages("c1", [["char", "Welcome, keeper."], ["user", "I summon an imp."], ["char", "It bows."], ["user", "Fine."], ["char", "Dark falls."]]);
    install({ when: "after", keywords: ["imp"] });
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/);
    install({ when: "after", keywords: ["imp"], scan: 3 });
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/); // the user message is fourth from the end
    install({ when: "after", keywords: ["imp"], scan: 4 });
    expect(runChat("c1").ran[0].status).toBe("ok");
    install({ when: "after", keywords: ["imp"], scan: 1 });
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/);
    // out of range or not a whole number: the checker refuses the file
    for (const bad of [0, 51, 2.5, "3"]) {
      const res = install({ when: "after", keywords: ["imp"], scan: bad });
      expect(res.status).toBe(400);
      expect(res.json?.errors.map((e: Json) => e.code)).toContain("E_TRIGGER");
    }
  });

  it("the user's own everyN replaces the author's, and clearing it brings the author's back", () => {
    const f = copy(keeper); f.agent.trigger = { when: "after", everyN: 2 }; delete f.agent.derived;
    j("/agents/install", "PUT", { file: f, grant: true });
    const own = (v: Json) => j("/agents/config", "PUT", { byAgent: v });
    setMessages("c1", [...CHAT, ["user", "x"], ["char", "y"]]); // three replies: the author's 2 does not fire
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/);
    own({ "dungeon-keeper": { everyN: 3 } }); // 3 % 3 == 0
    expect(runChat("c1").ran[0].status).toBe("ok");
    expect(j("/agents/list").agents.find((x: Json) => x.id === "dungeon-keeper").own.everyN).toBe(3);
    own({ "dungeon-keeper": { everyN: 99 } }); // out of range: dropped
    expect(j("/agents/config").byAgent).toBeUndefined();
    own({});
    expect(runChat("c1").skipped[0].why).toMatch(/trigger did not fire/);
  });
});

describe("model calls one behind another", () => {
  const answers = (q: Json) => ({ text: "ANSWER" + (q.messages[0].content as string).length });

  it("a chain of five dependent calls runs to the end, one question per round, with only the newest answers handed over each pass", () => {
    j("/agents/install", "PUT", { file: chainAgent(5), grant: true });
    makeChat("c1", CHAT);
    useAgent("chain");
    const rounds: number[] = [];
    const out = runChat("c1", {}, (q, k) => { rounds.push(1); return answers(q); });
    expect(rounds).toEqual([1, 1, 1, 1, 1]);
    expect(out.ran).toEqual([{ agent: "chain", status: "ok", calls: 5, writes: 0, outputs: 1 }]);
  });

  it("an agent that is still asking at the last allowed pass fails with a reason instead of vanishing", () => {
    j("/agents/install", "PUT", { file: chainAgent(2), grant: true });
    makeChat("c1", CHAT);
    useAgent("chain");
    requests = [];
    const r = call("POST", "/agents/run", { chatId: "c1" }, undefined, { started: 1, pass: 7 });
    expect(r.__llmPending).toBeUndefined();
    expect(requests).toEqual([]);
    expect((r.json as Json).ran[0]).toMatchObject({ agent: "chain", status: "failed" });
    expect((r.json as Json).ran[0].reason).toMatch(/more than 7 model calls one behind another/);
    expect(j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0]).toMatchObject({ agent: "chain", status: "failed" });
  });

  it("the manifest asks the engine for the passes the runner needs, and no more", () => {
    const m = JSON.parse(fs.readFileSync(new URL("../plugins/agents/manifest.json", import.meta.url), "utf8"));
    expect(m.limits.passes).toBe(AGENT_MAX_ROUNDS + 1);
    expect(m.limits.concurrency).toBeGreaterThan(1);
    expect(m.limits.concurrency).toBeLessThanOrEqual(4);
  });
});

/** What the engine does with a request hook: runs it, and while it asks the model runs it again with the newest answers and what it returned. */
function runHook(ctx: Json, answer: (q: Json) => Json = () => ({ text: "mind the guard" })): { patch: Json | null; passes: number } {
  let cur = ctx;
  results = {};
  for (let pass = 0; pass < 8; pass++) {
    requests = [];
    const out = plugin.llmRequest(cur as never, host() as never) as Json | null;
    if (!requests.length) return { patch: out, passes: pass + 1 };
    results = {};
    for (const [k, q] of requests) results[k] = answer(q);
    cur = out ?? cur;
  }
  throw new Error("the hook never finished");
}
const replyCtx = (text: string, op = "send"): Json => ({
  key: "reply", plugin: "roleplay__engine", turn: { op, chatId: "c1" },
  request: { sessionId: "c1", messages: [{ role: "system", content: "S" }, { role: "user", content: text }] },
});
const lastUserOf = (patch: Json | null): string => (patch ? patch.messages.at(-1).content : "");

describe("agents before the reply", () => {
  beforeEach(() => {
    j("/agents/install", "PUT", { file: hintAgent("watcher", "before"), grant: true });
    makeChat("c1", CHAT);
    useAgent("watcher");
  });

  it("asks about the message the user is sending and puts the answer into this very reply", () => {
    const seen: string[] = [];
    const { patch } = runHook(replyCtx("I open the door"), (q) => { seen.push(q.messages[0].content); return { text: "mind the guard" }; });
    expect(seen).toEqual(["One hint for: I open the door"]);
    expect(lastUserOf(patch)).toContain("I open the door");
    expect(lastUserOf(patch)).toContain("[Hint]\nmind the guard");
    expect(j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0]).toMatchObject({ agent: "watcher", status: "ok", phase: "before" });
  });

  it("the same message is not asked twice, a new one is", () => {
    runHook(replyCtx("I open the door"));
    let asked = 0;
    runHook(replyCtx("I open the door"), () => { asked++; return { text: "again" }; });
    expect(asked).toBe(0);
    runHook(replyCtx("I close it"), () => { asked++; return { text: "again" }; });
    expect(asked).toBe(1);
  });

  it("a failed question never stops the reply: no hint, the failure is logged with its reason", () => {
    const { patch } = runHook(replyCtx("I open the door"), () => ({ error: "429 rate limit" }));
    expect(patch).toBeNull();
    expect(j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0]).toMatchObject({ agent: "watcher", status: "failed", phase: "before" });
  });

  it("runs only on a send; a swipe reuses the hint of the last run", () => {
    runHook(replyCtx("I open the door"));
    let asked = 0;
    const { patch } = runHook(replyCtx("ignored", "swipe"), () => { asked++; return { text: "no" }; });
    expect(asked).toBe(0);
    expect(lastUserOf(patch)).toContain("mind the guard");
  });

  it("keywords are read in the message being sent", () => {
    const f = hintAgent("watcher", "before", { keywords: ["door"] });
    j("/agents/install", "PUT", { file: f, grant: true });
    let asked = 0;
    runHook(replyCtx("I sleep"), () => { asked++; return { text: "x" }; });
    expect(asked).toBe(0);
    runHook(replyCtx("I open the door"), () => { asked++; return { text: "x" }; });
    expect(asked).toBe(1);
  });

  it("an agent the reply does not wait for is left to the run beside the reply, whose hint goes into the next one", () => {
    useAgent("watcher", { wait: false });
    let asked = 0;
    const first = runHook(replyCtx("I open the door"), () => { asked++; return { text: "x" }; });
    expect(asked).toBe(0);
    expect(first.patch).toBeNull();
    const r = runChat("c1", { phase: "parallel", userText: "I open the door" }, () => ({ text: "mind the guard" }));
    expect(r.ran).toEqual([{ agent: "watcher", status: "ok", calls: 1, writes: 0, outputs: 1 }]);
    expect(j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0]).toMatchObject({ agent: "watcher", phase: "parallel" });
    expect(lastUserOf(runHook(replyCtx("I go on"), () => { asked++; return { text: "x" }; }).patch)).toContain("mind the guard");
    expect(asked).toBe(0);
  });
});

describe("agents beside the reply", () => {
  it("a parallel agent runs on what the user sent, which is not saved yet, and a normal run after the reply skips it", () => {
    j("/agents/install", "PUT", { file: hintAgent("side", "parallel", {}, { kind: "note", title: "Hint" }), grant: true });
    makeChat("c1", CHAT);
    useAgent("side");
    expect(runChat("c1").skipped[0].why).toMatch(/runs beside the reply, not after it/);
    expect(runChat("c1", { phase: "parallel" }).error).toBe("userText required");
    const seen: string[] = [];
    const r = runChat("c1", { phase: "parallel", userText: "I open the door" }, (q) => { seen.push(q.messages[0].content); return { text: "ok" }; });
    expect(r.ran[0]).toMatchObject({ agent: "side", status: "ok" });
    expect(seen).toEqual(["One hint for: I open the door"]);
    expect(runChat("c1", { phase: "parallel", userText: "I open the door" }).skipped[0].why).toBe("already ran for this message");
  });

  it("the wait switch is kept in the chat's items, like the engine's rules keep it", () => {
    fs.mkdirSync(path.join(root, "chats"), { recursive: true });
    fs.writeFileSync(path.join(root, "chats", "c1.meta.json"), JSON.stringify({ id: "c1", agents: { v: 1, own: [{ agent: "watcher", on: true, phase: "before", wait: false }, { agent: "other", on: true, wait: true }] } }));
    expect(plugin.chatAgents(host().fs as never, { agents: { v: 1, own: [{ agent: "watcher", on: true, wait: false }, { agent: "other", on: true, wait: true }] } } as never)).toEqual([
      { agent: "watcher", on: true, wait: false, show: null },
      { agent: "other", on: true, show: null },
    ]);
  });
});

describe("the same rules as the engine", () => {
  it("chatAgents gives what the engine's resolveChatAgents gives", () => {
    const presets = { rp: engine.cleanAgentPreset({ items: [{ agent: "scene-plan", phase: "before", wait: false }, { agent: "mood-tracker", on: false }] }, "rp") };
    fs.mkdirSync(path.join(root, "agents", "presets"), { recursive: true });
    fs.writeFileSync(path.join(root, "agents", "presets", "rp.json"), JSON.stringify(presets.rp));
    fs.writeFileSync(path.join(root, "agents", "settings.json"), JSON.stringify({ defaultPreset: "rp" }));
    const metas: (Json | undefined)[] = [undefined, {}, { agents: { v: 1, preset: "rp" } }, { agents: { v: 1, preset: "gone" } },
      { agents: { v: 1, own: [{ agent: "x-agent" }, { agent: "Bad Id" }, { agent: "x-agent" }] } },
      { agents: { v: 1, preset: "rp", show: { "scene-plan": "top1", "mood-tracker": "moon" } } },
      { agents: { v: 1, preset: "rp", also: { "scene-plan": true, "mood-tracker": false } } }, { agents: "nope" }];
    for (const meta of metas) {
      const want = engine.resolveChatAgents(meta?.agents && typeof meta.agents === "object" ? meta.agents : null, presets, "rp").items;
      expect(plugin.chatAgents(host().fs as never, meta ?? {})).toEqual(want);
    }
  });
});

describe("a hint for the next reply", () => {
  const hinter = (position = "after-history") => {
    const f = copy(keeper);
    f.agent = { formatVersion: 1, id: "scene-hint", version: "1.0.0", name: "Scene hint", trigger: { when: "after" }, models: {}, limits: { maxCalls: 0 } };
    f.nodes = [
      { id: "in", type: "agent.input", x: 0, y: 0, title: "Input", params: { give: [{ id: "last", source: "lastReply" }] } },
      { id: "tpl", type: "text.template", x: 0, y: 0, title: "Hint", params: { text: "Keep the imp in view. The last scene: {{last}}" } },
      { id: "out", type: "agent.output", x: 0, y: 0, title: "Out", params: { kind: "prompt-insert", label: "Scene hint", position } },
    ];
    f.edges = [{ id: "a", from: "in:last", to: "tpl:last" }, { id: "b", from: "tpl:text", to: "out:in" }];
    return compileAgent(f).file;
  };
  const reply = (chatId: string, messages: Json[]) => plugin.llmRequest({ key: "reply", request: { sessionId: chatId, messages } } as never, host() as never) as Json | null;

  beforeEach(() => {
    j("/agents/install", "PUT", { file: hinter(), grant: true });
    makeChat("c2", CHAT);
    useAgent("scene-hint");
  });

  it("adds the agent's text to the next reply request, with its label, and says where it came from", () => {
    expect(reply("c2", [{ role: "user", content: "Go on." }])).toBeNull(); // nothing yet
    expect(runChat("c2").ran[0]).toMatchObject({ status: "ok", calls: 0, outputs: 1 });
    const out = reply("c2", [{ role: "system", content: "S" }, { role: "user", content: "Go on." }]) as Json;
    expect(out.messages[1].content).toBe("Go on.\n\n[Scene hint]\nKeep the imp in view. The last scene: A small imp pops into the dark.");
    expect(out.promptSources.parts[0]).toMatchObject({ kind: "plugin", label: "Agent: Scene hint" });
  });

  it("is replaced by the agent's next run, and stops when the agent is switched off in the chat", () => {
    runChat("c2");
    setMessages("c2", [...CHAT, ["user", "x"], ["char", "The imp bows."]]);
    runChat("c2");
    const out = reply("c2", [{ role: "user", content: "Go on." }]) as Json;
    expect(out.messages[0].content).toContain("The imp bows.");
    expect(out.messages[0].content).not.toContain("pops into the dark");
    fs.writeFileSync(path.join(root, "chats", "c2.meta.json"), JSON.stringify({ id: "c2", agents: { v: 1, own: [{ agent: "scene-hint", on: false }] } }));
    expect(reply("c2", [{ role: "user", content: "Go on." }])).toBeNull();
  });

  it("puts the hint where its Output card says: the start or the end of the system prompt (#396)", () => {
    const HINT = "[Scene hint]\nKeep the imp in view. The last scene: A small imp pops into the dark.";
    const prompt = () => [{ role: "system", content: "S1" }, { role: "system", content: "S2" }, { role: "user", content: "Hi." }, { role: "assistant", content: "Yes." }, { role: "system", content: "Post note" }, { role: "user", content: "Go on." }];
    j("/agents/install", "PUT", { file: hinter("system-start"), grant: true });
    runChat("c2");
    let out = reply("c2", prompt()) as Json;
    expect(out.messages.map((m: Json) => m.content)).toEqual([HINT + "\n\nS1", "S2", "Hi.", "Yes.", "Post note", "Go on."]);
    expect(out.promptSources.parts[0]).toMatchObject({ kind: "plugin", label: "Agent: Scene hint" });
    j("/agents/install", "PUT", { file: hinter("system-end"), grant: true });
    runChat("c2"); // the same reply already ran: the stored hint keeps its old position until the next reply
    setMessages("c2", [...CHAT, ["user", "x"], ["char", "The imp bows."]]);
    runChat("c2");
    const HINT2 = "[Scene hint]\nKeep the imp in view. The last scene: The imp bows.";
    // the end of the block that opens the prompt, not the system note that comes after the history
    out = reply("c2", prompt()) as Json;
    expect(out.messages.map((m: Json) => m.content)).toEqual(["S1", "S2\n\n" + HINT2, "Hi.", "Yes.", "Post note", "Go on."]);
    // a prompt with no system message gets one of its own, in front
    out = reply("c2", [{ role: "user", content: "Go on." }]) as Json;
    expect(out.messages).toEqual([{ role: "system", content: HINT2 }, { role: "user", content: "Go on." }]);
  });

  it("refuses a position that is not one of the three, and one on a note (#396)", () => {
    const res = call("PUT", "/agents/install", { file: hinter("middle"), grant: true });
    expect(res.status).toBe(400);
    expect(res.json?.errors.map((e: Json) => e.code)).toContain("E_INSERT_POSITION");
    const f = hinter();
    f.nodes[2].params = { kind: "note", title: "N", position: "system-start" };
    delete f.agent.derived;
    const res2 = call("PUT", "/agents/install", { file: f, grant: true });
    expect(res2.json?.errors.map((e: Json) => e.code)).toContain("E_INSERT_POSITION");
  });

  it("only touches a reply request", () => {
    runChat("c2");
    expect(plugin.llmRequest({ key: "summary", request: { sessionId: "c2", messages: [] } } as never, host() as never)).toBeNull();
  });
});

describe("a note for the reply", () => {
  it("an agent with no model call runs at once and its note is kept under the reply's key, with the log fields the chat reads", () => {
    expect(j("/agents/install", "PUT", { file: copy(echo), grant: true })).toMatchObject({ ok: true, id: "scene-echo", missing: [] });
    makeChat("c1", CHAT);
    useAgent("scene-echo");
    expect(runChat("c1").ran).toEqual([{ agent: "scene-echo", status: "ok", calls: 0, writes: 0, outputs: 1 }]);
    const run = j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0];
    expect(run).toMatchObject({ agent: "scene-echo", key: "m2#0", status: "ok", calls: 0, writes: [] });
    expect(run.outputs).toEqual([expect.objectContaining({ kind: "note", title: "Scene echo", text: "The scene just said: A small imp pops into the dark." })]);
  });
});

describe("choices for the reply", () => {
  it("are kept as lines under the reply's key, and the agent needs show:choices", () => {
    const r = j("/agents/install", "PUT", { file: copy(moves), grant: true });
    expect(r).toMatchObject({ ok: true, id: "next-moves", missing: [] });
    makeChat("c1", CHAT);
    useAgent("next-moves");
    expect(runChat("c1").ran).toEqual([{ agent: "next-moves", status: "ok", calls: 0, writes: 0, outputs: 1 }]);
    const run = j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs[0];
    expect(run.outputs).toEqual([expect.objectContaining({ kind: "choices", choices: ["Look around", "Ask who is there", "Leave quietly"] })]);
  });
});

describe("drafts", () => {
  const put = (name: string, text: string) => {
    fs.mkdirSync(path.join(root, "agents/drafts"), { recursive: true });
    fs.writeFileSync(path.join(root, "agents/drafts", name + ".vertep-agent.json"), text, "utf8");
  };

  it("lists the files in agents/drafts with what an install would say about each", () => {
    put("scene-echo", JSON.stringify(copy(echo)));
    put("broken", "{ not json");
    const bad = copy(echo) as { edges: unknown[] };
    bad.edges = [{ id: "e1", from: "in:nope", to: "tpl:r" }];
    put("bad-wire", JSON.stringify(bad));
    const list = j("/agents/drafts").drafts;
    expect(list.map((d: Json) => d.name)).toEqual(["bad-wire", "broken", "scene-echo"]);
    const byName = Object.fromEntries(list.map((d: Json) => [d.name, d]));
    expect(byName["scene-echo"]).toMatchObject({ id: "scene-echo", title: "Scene echo", errors: [], needs: ["read:lastReply", "show:note"], installed: false });
    expect(byName["broken"].errors[0]).toMatchObject({ code: "E_JSON" });
    expect(byName["bad-wire"].errors.length).toBeGreaterThan(0);
  });

  it("names the card a finding blames (nodeTitle) in the drafts list and in the installed list", () => {
    const loose = copy(echo) as { nodes: { id: string; title: string }[]; edges: unknown[] };
    loose.edges = [];
    put("loose", JSON.stringify(loose));
    const errs = j("/agents/drafts").drafts[0].errors as Json[];
    const unwired = errs.find((e) => e.code === "E_UNWIRED");
    expect(unwired).toBeTruthy();
    expect(unwired!.nodeTitle).toBe(loose.nodes.find((n) => n.id === unwired!.node)!.title);
    // a finding about the whole file has no card to name
    expect(errs.find((e) => e.code === "E_INPUT_COUNT")?.nodeTitle).toBeUndefined();
  });

  it("installs a draft like an install does (the user still has to allow), and removes one", () => {
    put("scene-echo", JSON.stringify(copy(echo)));
    const r = j("/agents/drafts/install", "POST", { name: "scene-echo" });
    expect(r).toMatchObject({ ok: true, id: "scene-echo", granted: [] });
    expect(r.missing.length).toBeGreaterThan(0);
    expect(j("/agents/drafts").drafts[0].installed).toBe(true);
    expect(call("POST", "/agents/drafts/install", { name: "broken" }).status).toBe(404);
    put("broken", "{ not json");
    expect(call("POST", "/agents/drafts/install", { name: "broken" }).status).toBe(400);
    expect(j("/agents/drafts/broken", "DELETE")).toEqual({ ok: true });
    expect(exists("agents/drafts/broken.vertep-agent.json")).toBe(false);
  });
});

describe("editing a draft", () => {
  it("reads one back, saves a file with errors without a word, and copies an installed agent into the drafts", () => {
    expect(call("GET", "/agents/drafts/none").status).toBe(404);
    const edited = copy(echo) as { title: string; edges: unknown[] };
    edited.title = "Echo, half done";
    edited.edges = [];
    expect(j("/agents/drafts/half", "PUT", { file: edited })).toEqual({ ok: true, name: "half" });
    expect(j("/agents/drafts/half").file.title).toBe("Echo, half done");
    expect(j("/agents/drafts").drafts[0].errors.length).toBeGreaterThan(0);
    expect(call("PUT", "/agents/drafts/half", { nope: 1 }).status).toBe(400);
    expect(call("PUT", "/agents/drafts/bad name", { file: edited }).status).toBe(400);
    fs.writeFileSync(path.join(root, "agents/drafts/half.vertep-agent.json"), "{ nope", "utf8");
    expect(j("/agents/drafts/half").text).toBe("{ nope");
    j("/agents/install", "PUT", { file: copy(echo), grant: true });
    expect(j("/agents/drafts/copy", "POST", { id: "scene-echo" })).toEqual({ ok: true, name: "scene-echo" });
    const back = j("/agents/drafts/scene-echo").file;
    expect(back.agent.derived).toBeUndefined();
    expect(j("/agents/drafts/install", "POST", { name: "scene-echo" })).toMatchObject({ ok: true, updated: true });
    // a second copy opens the draft that is there: its edits are not lost
    j("/agents/drafts/scene-echo", "PUT", { file: { ...back, title: "Edited" } });
    expect(j("/agents/drafts/copy", "POST", { id: "scene-echo" })).toEqual({ ok: true, name: "scene-echo", existing: true });
    expect(j("/agents/drafts/scene-echo").file.title).toBe("Edited");
    expect(call("POST", "/agents/drafts/copy", { id: "ghost" }).status).toBe(404);
  });
});

describe("panels", () => {
  beforeEach(() => {
    j("/agents/install", "PUT", { file: copy(keeper), grant: true });
    makeChat("c1", CHAT);
    useAgent("dungeon-keeper");
  });

  it("gives the panels of the agents that are on, with the schema, the state and the state before the last run", () => {
    runChat("c1");
    const r = j("/agents/panels", "GET", undefined, { chatId: "c1" }).panels;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ agent: "dungeon-keeper", name: "Dungeon keeper", own: { mana: 40, rooms: [] }, prev: { mana: 50, rooms: [] } });
    expect(r[0].panels[0]).toMatchObject({ id: "keep", place: "float" });
    expect(r[0].schema.mana).toMatchObject({ type: "number", max: 100 });
  });

  it("an agent that is off, not allowed, or has no panels gives none", () => {
    useAgent("dungeon-keeper", { on: false });
    expect(j("/agents/panels", "GET", undefined, { chatId: "c1" }).panels).toEqual([]);
    useAgent("dungeon-keeper");
    j("/agents/grant", "POST", { id: "dungeon-keeper", tokens: [] });
    expect(j("/agents/panels", "GET", undefined, { chatId: "c1" }).panels).toEqual([]);
    j("/agents/install", "PUT", { file: copy(echo), grant: true });
    useAgent("scene-echo");
    expect(j("/agents/panels", "GET", undefined, { chatId: "c1" }).panels).toEqual([]);
  });

  it("wants a chat", () => {
    expect(call("GET", "/agents/panels", undefined, { chatId: "nope" }).status).toBe(404);
    expect(call("GET", "/agents/panels", undefined, {}).status).toBe(400);
  });
});

describe("config", () => {
  it("keeps a model per role and rejects junk", () => {
    expect(j("/agents/config", "PUT", { model: "openrouter/x", models: { fast: "openrouter/y", "bad role!": "z", slow: "has space" } })).toEqual({ model: "openrouter/x", models: { fast: "openrouter/y" } });
    expect(j("/agents/config")).toEqual({ model: "openrouter/x", models: { fast: "openrouter/y" } });
  });
  it("the question goes to the role's model", () => {
    j("/agents/config", "PUT", { models: { fast: "openrouter/y" } });
    j("/agents/install", "PUT", { file: copy(keeper), grant: true });
    makeChat("c1", CHAT);
    useAgent("dungeon-keeper");
    call("POST", "/agents/run", { chatId: "c1" });
    expect(requests[0][1].model).toBe("openrouter/y");
  });

  describe("the user's own choices for one agent", () => {
    const own = (v: Json) => j("/agents/config", "PUT", { byAgent: v });
    const ask = () => { makeChat("c1", CHAT); useAgent("dungeon-keeper"); requests.length = 0; call("POST", "/agents/run", { chatId: "c1" }); };

    it("keeps a model per role and a call limit, drops junk and an empty entry", () => {
      const next = own({
        "dungeon-keeper": { models: { fast: "openrouter/z", "bad role!": "q", slow: "has space" }, maxCalls: 2 },
        "Bad Id": { maxCalls: 1 },
        "scene-echo": { maxCalls: 0 },
        mood: { maxCalls: 99 },
      });
      expect(next.byAgent).toEqual({ "dungeon-keeper": { models: { fast: "openrouter/z" }, maxCalls: 2 } });
      expect(own({}).byAgent).toBeUndefined();
    });

    it("an agent's own model wins over the role's model and the default", () => {
      j("/agents/config", "PUT", { model: "openrouter/def", models: { fast: "openrouter/y" } });
      own({ "dungeon-keeper": { models: { fast: "openrouter/mine" } } });
      j("/agents/install", "PUT", { file: copy(keeper), grant: true });
      ask();
      expect(requests[0][1].model).toBe("openrouter/mine");
      own({});
      ask();
      expect(requests[0][1].model).toBe("openrouter/y");
    });

    it("the list carries the choices, and a limit below the agent's calls blocks it with the reason", () => {
      j("/agents/install", "PUT", { file: chainAgent(3), grant: true });
      const get = () => j("/agents/list").agents.find((x: Json) => x.id === "chain");
      expect(get().maxCalls).toBe(3);
      own({ chain: { models: { fast: "openrouter/mine" }, maxCalls: 3 } });
      expect(get().own).toEqual({ models: { fast: "openrouter/mine" }, maxCalls: 3, everyN: 0 });
      expect(get().runnable).toBe(true);
      expect(Object.keys(get().models)).toEqual(["fast"]);
      own({ chain: { maxCalls: 2 } });
      expect(get().runnable).toBe(false);
      expect(get().blocker).toBe("Can make up to 3 model calls a run, over your limit of 2 for this agent");
      makeChat("c1", CHAT);
      useAgent("chain");
      requests.length = 0;
      call("POST", "/agents/run", { chatId: "c1" });
      expect(requests).toEqual([]);
      own({});
      expect(get().runnable).toBe(true);
    });

    it("removing the agent drops its choices, and an update keeps them", () => {
      j("/agents/install", "PUT", { file: copy(keeper), grant: true });
      own({ "dungeon-keeper": { maxCalls: 5 }, other: { maxCalls: 3 } });
      j("/agents/install", "PUT", { file: copy(keeper), grant: true });
      expect(j("/agents/config").byAgent["dungeon-keeper"]).toEqual({ maxCalls: 5 });
      call("DELETE", "/agents/dungeon-keeper");
      expect(j("/agents/config").byAgent).toEqual({ other: { maxCalls: 3 } });
    });
  });
});

// ---------- the Dashboard as an agent sees it (#132): read only ----------

/** An agent that reads Dashboard fields into one question for the model. */
const dashAgent = (give: Json[], prompt: string, id = "dash-reader"): Json => {
  const f = hintAgent(id, "after", {}, { kind: "note", title: "Out" });
  f.nodes[0].params = { give };
  f.nodes[1].params = { ...f.nodes[1].params, prompt };
  f.edges = [...give.map((g) => ({ id: "w_" + g.id, from: "in:" + g.id, to: "ask:" + g.id })), { id: "e2", from: "ask:text", to: "out:in" }];
  return f;
};
const SNAPS = {
  "m0#0": { turn: 1, clock: { place: "the road", weather: "dry" }, present: ["Aria"], chars: { Aria: { mood: "tired", stats: { trust: 10 } } } },
  "m2#0": {
    turn: 3,
    clock: { place: "the tavern", weather: "rain" },
    present: ["Aria", "Maren", "Ghost"],
    chars: {
      Aria: { mood: "wary", outfit: "a cloak", holding: "a mug", goal: "", stats: { trust: 20, comfort: 15 } },
      Maren: { mood: "calm", goal: "leave before dawn", outfit: ["boots", "a scarf"], stats: { trust: 60, comfort: 40 } },
      Ghost: { mood: "gone" },
    },
  },
};
const writeDash = (chatId: string, state: Json) => {
  fs.mkdirSync(path.join(root, "dashboard", "state"), { recursive: true });
  fs.writeFileSync(path.join(root, "dashboard", "state", chatId + ".json"), JSON.stringify(state));
};
const msgsOf = (swipes: Record<number, number> = {}) => CHAT.map(([role, text], i) => ({ id: "m" + i, role, name: role === "user" ? "Taras" : "Aria", text, swipe: swipes[i] ?? 0 }));
const dashRead = (give: Json[], msgs = msgsOf()) => {
  const file = dashAgent(give, "x");
  const view = { chatId: "c1", msgs };
  return (plugin as any).dashFor(file, (plugin as any).dashSnapshot(host().fs, view), view) as Json;
};

describe("Dashboard fields for agents", () => {
  it("the scene fields come from the newest snapshot on the chat's line", () => {
    writeDash("c1", { snapshots: SNAPS });
    const d = dashRead([{ id: "p", source: "state", field: "place" }, { id: "w", source: "state", field: "weather" }, { id: "who", source: "state", field: "present" }]);
    expect(d).toEqual({ place: "the tavern", weather: "rain", present: "Aria, Maren, Ghost" });
  });

  it("a character field is about the one named in `of`, else the one who spoke last", () => {
    writeDash("c1", { snapshots: SNAPS });
    const d = dashRead([
      { id: "a", source: "state", field: "mood" },
      { id: "b", source: "state", field: "mood", of: "maren" },
      { id: "c", source: "state", field: "trust", as: "number" },
      { id: "d", source: "state", field: "comfort", as: "number", of: "Maren" },
      { id: "e", source: "state", field: "outfit", of: "Maren" },
      { id: "f", source: "state", field: "goal" },
      { id: "g", source: "state", field: "mood", of: "Nobody" },
    ]);
    expect(d).toEqual({ mood: "wary", "mood@maren": "calm", trust: 20, "comfort@Maren": 40, "outfit@Maren": "boots, a scarf" });
  });

  it("a branch sees the snapshot of its own line, not of the swipe it left", () => {
    writeDash("c1", { snapshots: SNAPS });
    // the last reply is on swipe 1 now: its snapshot belongs to the other branch, so the one before it stands
    const d = dashRead([{ id: "p", source: "state", field: "place" }], msgsOf({ 2: 1 }));
    expect(d).toEqual({ place: "the road" });
  });

  it("a character the user took off the Dashboard is gone", () => {
    writeDash("c1", { snapshots: SNAPS, removed: ["maren"] });
    const d = dashRead([{ id: "who", source: "state", field: "present" }, { id: "m", source: "state", field: "mood", of: "Maren" }]);
    expect(d).toEqual({ present: "Aria, Ghost" });
  });

  it("the date and the day count are readable (#402)", () => {
    const snaps = { "m2#0": { turn: 3, clock: { day: 4, place: "x" }, present: [], chars: {} } };
    const give = [{ id: "when", source: "state", field: "date" }, { id: "n", source: "state", field: "day", as: "number" }];
    writeDash("c1", { snapshots: snaps, calendar: { start: "2026-10-26", src: "text" } });
    expect(dashRead(give)).toEqual({ date: "Thursday 29 October 2026", day: 4 });
    // a world's own calendar: words, no ISO date
    writeDash("c1", { snapshots: snaps, calendar: { custom: { months: [{ name: "Frostmoon", days: 30 }], weekdays: ["Sunday", "Moonday"], era: "AR" }, cstart: { y: 1204, m: 1, d: 29 }, src: "user" } });
    expect(dashRead(give)).toEqual({ date: "Moonday 2 Frostmoon 1205 AR", day: 4 });
    // no calendar, or a hidden one: the day count is still there, the date is missing
    writeDash("c1", { snapshots: snaps });
    expect(dashRead(give)).toEqual({ day: 4 });
    writeDash("c1", { snapshots: snaps, calendar: { start: "2026-10-26", src: "text", off: true } });
    expect(dashRead(give)).toEqual({ day: 4 });
    // no day in the snapshot: neither
    writeDash("c1", { snapshots: { "m2#0": { turn: 3, clock: { place: "x" }, present: [], chars: {} } }, calendar: { start: "2026-10-26", src: "text" } });
    expect(dashRead(give)).toEqual({});
  });

  it("the agent's date reads the same as the Dashboard's, for every kind of calendar (#402)", async () => {
    const dash = (await import("../plugins/relations/plugin.js")) as { dateTextOf: (c: unknown, d: number) => string | null };
    const custom = { months: [{ name: "Frostmoon", days: 30 }, { name: "Ashmoon", days: 28 }, { name: "Longnight", days: 7 }], weekdays: ["Sunday", "Moonday", "Tuesday"], era: "AR" };
    const cals: unknown[] = [
      null, {}, { start: "2026-10-26", src: "text" }, { start: "2024-02-27", src: "user" }, { start: "0001-01-01", src: "user" }, { start: "2026-13-40", src: "user" },
      { start: "2026-10-26", off: true }, { custom, cstart: { y: 1204, m: 1, d: 29, wd: 2 } }, { custom, cstart: { y: -5, m: 3, d: 7 } },
      { custom: { ...custom, weekdays: [], era: "" }, cstart: { y: 10, m: 2, d: 1 } }, { custom, cstart: { y: 1, m: 9, d: 1 } }, { custom: { months: [] }, cstart: { y: 1, m: 1, d: 1 } },
    ];
    const agentDate = (cal: unknown, day: number) => {
      writeDash("c1", { snapshots: { "m2#0": { turn: 3, clock: { day }, present: [], chars: {} } }, calendar: cal });
      return dashRead([{ id: "when", source: "state", field: "date" }]).date ?? null;
    };
    for (const cal of cals) for (const day of [1, 2, 3, 29, 30, 31, 65, 66, 100, 366, 1000, 12345]) expect(agentDate(cal, day)).toEqual(dash.dateTextOf(cal, day));
  });

  it("`of` finds a character by another of its names, from the chat's entity registry", () => {
    writeDash("c1", { snapshots: SNAPS, personIds: { Aria: "p1", Maren: "p2" } });
    fs.mkdirSync(path.join(root, "registry"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "registry", "c1.json"),
      JSON.stringify({
        v: 1,
        chatId: "c1",
        entities: [
          { id: "p1", kind: "person", name: "Aria", aliases: [] },
          { id: "p2", kind: "person", name: "Maren Vale", aliases: [{ text: "Марен", src: "seen" }] },
          { id: "p3", kind: "person", name: "Mare", aliases: [], merged: "p2" },
        ],
      }),
    );
    const d = dashRead([
      { id: "a", source: "state", field: "mood", of: "Maren Vale" },
      { id: "b", source: "state", field: "mood", of: "марен" },
      { id: "c", source: "state", field: "mood", of: "Mare" },
      { id: "d", source: "state", field: "mood", of: "Nobody" },
    ]);
    expect(d).toEqual({ "mood@Maren Vale": "calm", "mood@марен": "calm", "mood@Mare": "calm" });
    fs.rmSync(path.join(root, "registry", "c1.json"));
  });

  it("no Dashboard state gives nothing, a chat that continues another gives the state it carried", () => {
    expect(dashRead([{ id: "p", source: "state", field: "place" }])).toEqual({});
    writeDash("c1", { snapshots: {}, inherited: { from: "old", snap: SNAPS["m2#0"] } });
    expect(dashRead([{ id: "p", source: "state", field: "place" }])).toEqual({ place: "the tavern" });
    writeDash("c1", { snapshots: {}, inherited: { off: true, from: "old", snap: SNAPS["m2#0"] } });
    expect(dashRead([{ id: "p", source: "state", field: "place" }])).toEqual({});
  });

  it("If operands read the Dashboard too", () => {
    writeDash("c1", { snapshots: SNAPS });
    const file = dashAgent([], "x");
    file.nodes.push({ id: "if", type: "logic.if", x: 0, y: 0, title: "If", params: { inputs: [], rows: [{ left: { from: "state", field: "trust", as: "number", of: "Maren" }, op: ">", right: { value: 50 } }] } });
    const view = { chatId: "c1", msgs: msgsOf() };
    expect((plugin as any).dashFor(file, (plugin as any).dashSnapshot(host().fs, view), view)).toEqual({ "trust@Maren": 60 });
  });

  it("the checker refuses a field off the list, a wrong type, and `of` on a scene field", () => {
    const codes = (give: Json[]) => ((compileAgent(dashAgent(give, give.map((g) => `{{${g.id}}}`).join(" "))) as any).report.errors as Json[]).map((e) => e.code);
    expect(codes([{ id: "t", source: "state", field: "threads" }])).toEqual(["E_DASH_FIELD"]);
    expect(codes([{ id: "t", source: "state", field: "trust" }])).toEqual(["E_DASH_TYPE"]);
    expect(codes([{ id: "t", source: "state", field: "place", of: "Aria" }])).toEqual(["E_DASH_OF"]);
    expect(codes([{ id: "t", source: "state", field: "mood", of: "" }])).toEqual(["E_DASH_OF"]);
    expect(codes([{ id: "t", source: "state", field: "mood", of: "Aria" }])).toEqual([]);
    const r = j("/agents/install", "PUT", { file: dashAgent([{ id: "t", source: "state", field: "threads" }], "{{t}}") });
    expect(r.errors[0].code).toBe("E_DASH_FIELD");
  });

  it("an agent that reads fields asks the model with the Dashboard's words; without the permission it waits", () => {
    const file = dashAgent([{ id: "place", source: "state", field: "place" }, { id: "mood", source: "state", field: "mood", of: "Maren" }], "At {{place}} Maren feels {{mood}}.");
    makeChat("c1", CHAT);
    writeDash("c1", { snapshots: SNAPS });
    const r = j("/agents/install", "PUT", { file });
    expect(r.unsupported).toEqual([]);
    expect(r.needs).toEqual(expect.arrayContaining(["read:state.place", "read:state.mood"]));
    useAgent("dash-reader");
    expect(runChat("c1").skipped).toEqual([{ agent: "dash-reader", why: expect.stringMatching(/Waiting for permission/) }]);
    j("/agents/grant", "POST", { id: "dash-reader", tokens: true });
    let asked = "";
    runChat("c1", {}, (q) => { asked = q.messages[0].content; return { text: "fine" }; });
    expect(asked).toContain("At the tavern Maren feels calm.");
  });

  describe("the World DM's dice (#155)", () => {
    const writeDice = (chatId: string, rolls: Json[]) => {
      fs.mkdirSync(path.join(root, "world", "dice"), { recursive: true });
      fs.writeFileSync(path.join(root, "world", "dice", chatId + ".json"), JSON.stringify({ v: 1, rolls }));
    };
    const read = (msgs = msgsOf()) => (plugin as any).diceFor(host().fs, { chatId: "c1", msgs }) as Json;
    // the reply is message 2 (index): a send made when 2 messages existed
    const roll = (more: Json) => ({ at: 100, n: 2, op: "send", inserted: true, ...more });

    it("says nothing was rolled when there is no log", () => {
      expect(read()).toEqual({ fate: { rolled: "no" }, life: { rolled: "no" }, pace: { rolled: "no" } });
    });

    it("reads the rolls made for the last reply, one per die", () => {
      writeDice("c1", [
        roll({ outcome: "yes_but" }),
        roll({ kind: "pace", outcome: "miss" }),
        roll({ kind: "life", tier: "notable" }),
        { at: 50, n: 0, op: "send", inserted: true, outcome: "full" }, // an older reply's
      ]);
      expect(read()).toEqual({ fate: { rolled: "yes", outcome: "yes_but" }, life: { rolled: "yes", outcome: "notable" }, pace: { rolled: "yes", outcome: "miss" } });
    });

    it("a roll that put nothing into the prompt does not count", () => {
      writeDice("c1", [roll({ kind: "pace", outcome: "full", inserted: false, gated: false })]);
      expect(read().pace).toEqual({ rolled: "no" });
    });

    it("a swipe or a continue is read through the reply it rewrote; the newest roll wins", () => {
      writeDice("c1", [
        roll({ outcome: "miss", at: 10 }),
        { at: 20, n: 3, op: "swipe", inserted: true, outcome: "full", last: "m2#0" },
        { at: 30, n: 3, op: "swipe", inserted: true, outcome: "no_but", last: "m2#1" },
        { at: 40, n: 3, op: "swipe", inserted: true, outcome: "full", last: "other#0" },
      ]);
      expect(read(msgsOf({ 2: 1 })).fate).toEqual({ rolled: "yes", outcome: "no_but" });
    });

    it("before the reply (the last message is the user's) nothing is rolled yet", () => {
      writeDice("c1", [roll({ outcome: "full", n: 1 })]);
      expect(read(msgsOf().slice(0, 2)).fate).toEqual({ rolled: "no" });
    });

    it("an If rule on a die asks for the read:dice permission", () => {
      const file = dashAgent([], "x");
      file.nodes.push({ id: "if", type: "logic.if", x: 0, y: 0, title: "If", params: { inputs: [], rows: [{ left: { from: "dice", die: "pace", what: "outcome" }, op: "in", right: { value: ["miss", "no_but"] } }] } });
      const r = (compileAgent(file) as any).report;
      expect(r.errors.map((e: Json) => e.code)).toEqual([]);
      expect(r.derived.needs).toContain("read:dice");
    });

    it("the checker refuses an unknown die or reading", () => {
      const codes = (left: Json) => {
        const file = dashAgent([], "x");
        file.nodes.push({ id: "if", type: "logic.if", x: 0, y: 0, title: "If", params: { inputs: [], rows: [{ left, op: "isYes" }] } });
        return ((compileAgent(file) as any).report.errors as Json[]).map((e) => e.code);
      };
      expect(codes({ from: "dice", die: "luck", what: "rolled" })).toContain("E_DICE_OPERAND");
      expect(codes({ from: "dice", die: "fate", what: "total" })).toContain("E_DICE_OPERAND");
      expect(codes({ from: "dice", die: "fate", what: "rolled" })).not.toContain("E_DICE_OPERAND");
    });
  });

  it("a missing Dashboard value skips the question instead of asking with a hole", () => {
    const file = dashAgent([{ id: "place", source: "state", field: "place" }], "At {{place}}.");
    makeChat("c1", CHAT);
    j("/agents/install", "PUT", { file, grant: true });
    useAgent("dash-reader");
    runChat("c1", {}, () => { throw new Error("the model must not be asked"); });
  });
});

// ---------- agents change Dashboard fields (#132, write) ----------

const ledgerOf = (chatId = "c1") => disk("dashboard/agent/" + chatId + ".json");
const snapOf = (key = "m2#0", chatId = "c1") => disk("dashboard/state/" + chatId + ".json").snapshots[key];
const dashSet = (writes: Json[], msgs = msgsOf(), agent = "mood-tracker") => (plugin as any).applyDashWrites(host().fs, "c1", { chatId: "c1", msgs }, agent, writes) as { applied: Json[]; refused: Json[] };

describe("agents change Dashboard fields", () => {
  const setup = () => { makeChat("c1", CHAT); writeDash("c1", { snapshots: SNAPS }); };

  it("a run of the mood agent changes the mood of the character who spoke, and the run says what it replaced", () => {
    setup();
    j("/agents/install", "PUT", { file: copy(mood), grant: true });
    useAgent("mood-tracker");
    const r = runChat("c1", {}, () => ({ text: '{"mood":"tense"}' }));
    expect(r.ran[0]).toMatchObject({ agent: "mood-tracker", status: "ok" });
    const aria = snapOf().chars.Aria;
    expect(aria.mood).toBe("tense");
    expect(aria.fresh).toContain("mood");
    // other characters, other snapshots and the sensor's other numbers are left alone
    expect(snapOf().chars.Maren.mood).toBe("calm");
    expect(snapOf("m0#0").chars.Aria.mood).toBe("tired");
    expect(aria.stats).toEqual({ trust: 20, comfort: 15 });
    const run = j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs.at(-1);
    expect(run.dash).toEqual([{ id: "d1", field: "mood", who: "Aria", before: "wary", after: "tense", key: "m2#0" }]);
    expect(ledgerOf().entries[0]).toMatchObject({ id: "d1", agent: "mood-tracker", key: "m2#0", field: "mood", who: "Aria", before: "wary", after: "tense" });
  });

  it("a number goes to the stat, clamped to -100..100, by the card's clamp and by its maxStep; text is cut", () => {
    setup();
    const r = dashSet([
      { op: "dash.set", field: "trust", of: "Maren", value: 250 },
      { op: "dash.set", field: "comfort", of: "Maren", value: -5, clamp: { min: 0 } },
      { op: "dash.set", field: "trust", value: 90, clamp: { maxStep: 5 } },
      { op: "dash.set", field: "goal", of: "Maren", value: "x".repeat(900) },
      { op: "dash.set", field: "weather", value: "fog" },
    ]);
    expect(r.refused).toEqual([]);
    const c = snapOf().chars;
    expect(c.Maren.stats).toEqual({ trust: 100, comfort: 0 });
    expect(c.Aria.stats.trust).toBe(25);
    expect(c.Maren.goal.length).toBe(300);
    expect(snapOf().clock.weather).toBe("fog");
  });

  it("leaves what the player locked alone: the place, and the clothes of somebody with a locked garment (#706)", () => {
    makeChat("c1", CHAT);
    const snaps = structuredClone(SNAPS) as any;
    snaps["m2#0"].chars.Maren.items = [{ id: "o1", kind: "wear", text: "boots", lock: true }];
    writeDash("c1", { snapshots: snaps, placeLock: { place: "the mill" } });
    const r = dashSet([
      { op: "dash.set", field: "place", value: "the road" },
      { op: "dash.set", field: "outfit", of: "Maren", value: "barefoot" },
      { op: "dash.set", field: "outfit", of: "Aria", value: "a grey cloak" },
    ]);
    expect(r.refused.map((x) => x.why)).toEqual(["the player locked the place", "the player locked a garment of Maren"]);
    expect(r.applied.map((x) => x.field)).toEqual(["outfit"]);
  });

  it("refuses what it cannot place, and says why", () => {
    setup();
    const why = (w: Json, msgs?: any) => dashSet([w], msgs).refused.map((x) => x.why);
    expect(why({ op: "dash.set", field: "present", value: "Aria" })).toEqual(["agents cannot change this Dashboard field"]);
    expect(why({ op: "dash.set", field: "mood", of: "Nobody", value: "calm" })).toEqual(['no character "Nobody" on the Dashboard']);
    expect(why({ op: "dash.set", field: "trust", of: "Aria", value: Number.NaN })).toEqual(["not a number"]);
    expect(why({ op: "dash.set", field: "mood", of: "Aria", value: "  " })).toEqual(["nothing to write"]);
    writeDash("c1", { snapshots: SNAPS, removed: ["maren"] });
    expect(why({ op: "dash.set", field: "mood", of: "Maren", value: "calm" })).toEqual(['no character "Maren" on the Dashboard']);
    // nothing was written for any of these
    expect(exists("dashboard/agent/c1.json")).toBe(false);
  });

  it("a chat the Dashboard has not read yet is not written to; a carried state is not written to either", () => {
    makeChat("c1", CHAT);
    expect(dashSet([{ op: "dash.set", field: "weather", value: "fog" }]).refused[0].why).toMatch(/has not read this chat yet/);
    writeDash("c1", { snapshots: {}, inherited: { from: "old", snap: SNAPS["m2#0"] } });
    expect(dashSet([{ op: "dash.set", field: "weather", value: "fog" }]).refused[0].why).toMatch(/has not read this chat yet/);
    expect(exists("dashboard/agent/c1.json")).toBe(false);
  });

  it("a branch writes to the snapshot of its own line", () => {
    setup();
    // the last reply is on another swipe: the snapshot before it stands
    dashSet([{ op: "dash.set", field: "weather", value: "fog" }], msgsOf({ 2: 1 }));
    expect(snapOf("m0#0").clock.weather).toBe("fog");
    expect(snapOf().clock.weather).toBe("rain");
  });

  it("doing the same write again replaces the entry and keeps what was there first", () => {
    setup();
    dashSet([{ op: "dash.set", field: "trust", of: "Maren", value: 70 }]);
    dashSet([{ op: "dash.set", field: "trust", of: "Maren", value: 80 }]);
    expect(ledgerOf().entries).toHaveLength(1);
    expect(ledgerOf().entries[0]).toMatchObject({ before: 60, after: 80 });
  });

  it("Undo puts the old value back; a second Undo, a changed field and a moved-on story are refused", () => {
    setup();
    dashSet([{ op: "dash.set", field: "mood", of: "Maren", value: "furious" }, { op: "dash.set", field: "trust", of: "Maren", value: 10 }]);
    const [mood1, trust1] = ledgerOf().entries;
    expect(j("/agents/dash-undo", "POST", { chatId: "c1", id: mood1.id })).toMatchObject({ ok: true, restored: "calm" });
    expect(snapOf().chars.Maren.mood).toBe("calm");
    expect(call("POST", "/agents/dash-undo", { chatId: "c1", id: mood1.id }).status).toBe(409);
    // the field was changed after the agent: left as it is
    const st = disk("dashboard/state/c1.json");
    st.snapshots["m2#0"].chars.Maren.stats.trust = 33;
    writeDash("c1", st);
    const changed = call("POST", "/agents/dash-undo", { chatId: "c1", id: trust1.id });
    expect(changed.status).toBe(409);
    expect(changed.json?.error).toMatch(/changed since/);
    // a newer snapshot has been built on the changed one
    st.snapshots["m2#0"].chars.Maren.stats.trust = 10;
    st.snapshots["m3#0"] = st.snapshots["m2#0"];
    writeDash("c1", st);
    setMessages("c1", [...CHAT, ["user", "Go on."]]);
    expect(call("POST", "/agents/dash-undo", { chatId: "c1", id: trust1.id }).status).toBe(409);
    expect(call("POST", "/agents/dash-undo", { chatId: "c1", id: "nope" }).status).toBe(404);
  });

  it("Undo of a number that had none gives 0, of a text that was empty gives it back empty", () => {
    setup();
    dashSet([{ op: "dash.set", field: "goal", of: "Aria", value: "find the key" }, { op: "dash.set", field: "attraction", of: "Aria", value: 15 }]);
    for (const e of ledgerOf().entries) j("/agents/dash-undo", "POST", { chatId: "c1", id: e.id });
    expect(snapOf().chars.Aria.goal).toBe("");
    expect(snapOf().chars.Aria.stats.attraction).toBe(0);
  });

  it("the checker holds a write card to the same rules as a read: type, `of` on a scene field, a clamp on text", () => {
    const codes = (params: Json) => {
      const f = copy(mood);
      f.nodes.find((n: Json) => n.id === "save").params = { as: "text", ...params };
      delete f.agent.derived;
      return ((compileAgent(f) as any).report.errors as Json[]).map((e) => e.code).filter((c) => c.startsWith("E_DASH"));
    };
    expect(codes({ field: "mood" })).toEqual([]);
    expect(codes({ field: "mood", of: "Aria" })).toEqual([]);
    expect(codes({ field: "threads" })).toEqual(["E_DASH_FIELD"]);
    expect(codes({ field: "trust" })).toEqual(["E_DASH_TYPE"]);
    expect(codes({ field: "place", of: "Aria" })).toEqual(["E_DASH_OF"]);
    expect(codes({ field: "mood", clamp: { max: 3 } })).toEqual(["E_DASH_CLAMP"]);
    expect(codes({ field: "trust", as: "number", clamp: { min: 5, max: 1 } })).toEqual(["E_DASH_CLAMP"]);
    expect(codes({ field: "trust", as: "number", of: "Aria", clamp: { min: -50, max: 50, maxStep: 5 } })).toEqual([]);
  });

  it("the write card names the character: only that one changes", () => {
    setup();
    const f = copy(mood);
    f.nodes.find((n: Json) => n.id === "save").params = { field: "mood", as: "text", of: " Maren " };
    delete f.agent.derived;
    j("/agents/install", "PUT", { file: f, grant: true });
    useAgent("mood-tracker");
    runChat("c1", {}, () => ({ text: '{"mood":"sad"}' }));
    expect(snapOf().chars.Maren.mood).toBe("sad");
    expect(snapOf().chars.Aria.mood).toBe("wary");
  });
});

describe("an If card's memory (#155)", () => {
  const gate = (ifParams: Json): Json => ({
    format: "vertep-canvas", version: 1, kind: "agent", title: "Gate",
    agent: { formatVersion: 1, id: "gate", version: "1.0.0", name: "Gate", description: "x", author: "t", trigger: { when: "after", everyN: 1, keywords: [] }, models: {}, limits: { maxCalls: 0, concurrency: 1 }, state: { hits: { type: "number", min: 0, max: 100, start: 0 } } },
    nodes: [
      { id: "in", type: "agent.input", x: 0, y: 0, title: "Input", params: { give: [{ id: "msg", source: "lastUserMessage" }] } },
      { id: "chk", type: "logic.if", x: 200, y: 0, title: "Check", params: { inputs: [], match: "all", rows: [{ left: { from: "chat", what: "messageCount" }, op: "gte", right: { value: 3 } }], ...ifParams } },
      { id: "add", type: "state.add", x: 400, y: 0, title: "Count", params: { field: "hits", amount: 1 } },
      { id: "out", type: "agent.output", x: 600, y: 0, title: "Out", params: { kind: "state-patch" } },
    ],
    edges: [{ id: "e2", from: "chk:yes", to: "add:when" }, { id: "e3", from: "add:done", to: "out:in" }],
  });
  const hits = () => disk("agents/state/c1/gate.json").own.hits;

  it("edge: a new reply while the condition stays true is held, a rerun of the same reply is not", () => {
    j("/agents/install", "PUT", { file: gate({ edge: true }), grant: true });
    makeChat("c1", CHAT);
    useAgent("gate");
    expect(runChat("c1").ran[0]).toMatchObject({ agent: "gate", status: "ok", writes: 1 });
    expect(hits()).toBe(1);
    expect(disk("agents/state/c1/gate.json")).toMatchObject({ n: 1, memo: { chk: { last: "yes", fired: 1, count: 1 } } });
    // the reply swiped to another version: the run replays from the run before it, so the edge fires again but the count does not double
    setMessages("c1", CHAT, { 2: 1 });
    expect(runChat("c1").ran[0]).toMatchObject({ status: "ok", writes: 1 });
    expect(hits()).toBe(1);
    expect(disk("agents/state/c1/gate.json").n).toBe(1);
    // a new reply: still true, so the edge holds it back
    setMessages("c1", [...CHAT, ["user", "More."], ["char", "Yes."]]);
    const held = runChat("c1");
    expect(held.ran[0]).toMatchObject({ status: "ok", writes: 0 });
    expect(hits()).toBe(1);
    expect(disk("agents/state/c1/gate.json")).toMatchObject({ n: 2, memo: { chk: { last: "yes", fired: 1 } } });
    const log = j("/agents/runs", "GET", undefined, { chatId: "c1" }).runs.at(-1);
    expect(log.trace.find((t: Json) => t.node === "chk")).toMatchObject({ status: "skipped", out: { held: "edge: it was already true last time" } });
  });

  it("starting the agent over forgets the memory", () => {
    j("/agents/install", "PUT", { file: gate({ once: true }), grant: true });
    makeChat("c1", CHAT);
    useAgent("gate");
    runChat("c1");
    expect(disk("agents/state/c1/gate.json").memo.chk.fired).toBe(1);
    call("DELETE", "/agents/state", undefined, { chatId: "c1", agent: "gate" });
    expect(exists("agents/state/c1/gate.json")).toBe(false);
    setMessages("c1", [...CHAT, ["user", "More."], ["char", "Yes."]]);
    expect(runChat("c1").ran[0]).toMatchObject({ writes: 1 });
    expect(hits()).toBe(1);
  });
});
