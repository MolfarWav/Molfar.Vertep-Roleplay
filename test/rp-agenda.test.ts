/**
 * #573: a character's own plans (agenda). The sensor keeps them in the call it already makes, behind a switch (off by default); the card seeds
 * them; the guards and the log live in code. Run through the whole plugin with a scripted sensor.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
const GOALS = { shortTerm: "Open the bakery before the festival. Then more.", life: "Become a master baker.", unfinished: "Make peace with her father.", career: "Run a chain." };
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-agenda-"));
  for (const d of ["chats", "characters/aria", "dashboard", "litopys"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  writeCard({ goals: GOALS });
  writeConfig({ on: true });
});
afterEach(() => {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {}
});

function writeCard(profile: Record<string, unknown> | null) {
  fs.writeFileSync(
    path.join(root, "characters/aria/card.json"),
    JSON.stringify({ spec: "chara_card_v2", name: "Aria", extensions: { molfar_soul: { v: 1, characters: { Aria: { class: "ally" } } }, ...(profile ? { molfar_profile: { v: 1, ...profile } } : {}) } }),
  );
}
function writeConfig(agenda: Record<string, unknown> | null, more: Record<string, unknown> = {}) {
  fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false, ...(agenda ? { agenda } : {}), ...more }));
}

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
const lastSnap = (id: string) => {
  const s = readStateFile(id);
  return s.snapshots[Object.keys(s.snapshots).sort((a, b) => s.snapshots[a].turn - s.snapshots[b].turn).at(-1)!];
};

type Msg = { id: string; role: string; name?: string; text: string; swipe?: number };
const U = (id: string, text: string): Msg => ({ id, role: "user", name: "You", text });
const A = (id: string, text: string): Msg => ({ id, role: "char", name: "Aria", text, swipe: 0 });
function writeChat(id: string, msgs: Msg[], meta: Record<string, unknown> = {}) {
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ title: "Chat " + id, characterId: "aria", userName: "You", model: "chat/model", updatedAt: Date.now(), ...meta }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}
/** The chat grown to `n` exchanges (the player's line, then Aria's). */
const grow = (id: string, n: number, meta: Record<string, unknown> = {}) => {
  const msgs: Msg[] = [];
  for (let i = 1; i <= n; i++) msgs.push(U("u" + i, "Line " + i + " from the player."), A("a" + i, "Aria answers " + i + "."));
  writeChat(id, msgs, meta);
};
const sensor = (agenda?: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ present: ["Aria"], minutes: 5, chars: { Aria: { mood: "calm" } }, ...(agenda ? { agenda } : {}), ...extra });
const plan = (over: Record<string, unknown> = {}) => ({ id: null, text: "Open the bakery", doneWhen: "the doors open", horizon: "week", step: "Order flour on Monday", involvesUser: false, ...over });
const log = (id: string) => (readStateFile(id).agendaLog ?? []) as any[];
const plansOf = (id: string, who = "Aria") => (lastSnap(id).agenda?.[who] ?? []) as any[];

describe("the switch", () => {
  it("is off by default: no rule in the sensor prompt, nothing stored, even when a model reports plans", () => {
    writeConfig(null);
    const mock = mockHost([sensor({ Aria: { open: [plan()] } })]);
    grow("c1", 1);
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(mock.requests[0].req.systemPrompt).not.toContain("Own plans");
    expect(lastSnap("c1").agenda).toBeUndefined();
    expect(readStateFile("c1").agendaLog).toBeUndefined();
  });
  it("on: the sensor is told the rule once and the shape of the key", () => {
    const mock = mockHost([sensor()]);
    grow("c1", 1);
    update(mock, "c1");
    const sys = mock.requests[0].req.systemPrompt as string;
    expect(sys).toContain("Own plans");
    expect(sys).toContain("\"agenda\"");
    expect(sys).toContain("speaker, or the (at most three)");
    expect(sys.split("Own plans\n").length).toBe(2);
  });
  it("the scope setting changes the wording", () => {
    writeConfig({ on: true, scope: "present" });
    const mock = mockHost([sensor()]);
    grow("c1", 1);
    update(mock, "c1");
    expect(mock.requests[0].req.systemPrompt).toContain("every character who is present");
  });
  it("is read and saved through the config route, defaults dropped", () => {
    const mock = mockHost();
    writeConfig(null);
    expect(drive(mock, { method: "GET", path: "/dashboard/config" }).json.agenda).toEqual({ on: false, scope: "focus", todayTurns: 8, weekTurns: 30, stuck: "ask" });
    drive(mock, { method: "PUT", path: "/dashboard/config", body: { agenda: { on: true, scope: "present", todayTurns: 5, weekTurns: 30, stuck: "drop" } } });
    expect(JSON.parse(fs.readFileSync(path.join(root, "dashboard/config.json"), "utf8")).agenda).toEqual({ on: true, scope: "present", todayTurns: 5, stuck: "drop" });
    expect(drive(mock, { method: "GET", path: "/dashboard/config" }).json.agenda).toEqual({ on: true, scope: "present", todayTurns: 5, weekTurns: 30, stuck: "drop" });
    drive(mock, { method: "PUT", path: "/dashboard/config", body: { agenda: { stuck: "sometimes" } } });
    expect(P.agendaStuckOf(JSON.parse(fs.readFileSync(path.join(root, "dashboard/config.json"), "utf8")))).toBe("drop");
    expect(P.agendaStuckOf({})).toBe("ask");
    expect(P.agendaOnOf({})).toBe(false);
    expect(P.agendaTodayOf({ agenda: { todayTurns: 500 } })).toBe(50);
    expect(P.agendaWeekOf({ agenda: { weekTurns: 1 } })).toBe(5);
  });
});

describe("seeds from the card", () => {
  it("a person's card goals start up to two plans, once, with the origin card", () => {
    const mock = mockHost([sensor(), sensor()]);
    grow("c1", 1);
    update(mock, "c1");
    const plans = plansOf("c1");
    expect(plans.length).toBe(2);
    expect(plans[0]).toMatchObject({ text: "Open the bakery before the festival.", horizon: "week", origin: "card", status: "open" });
    expect(plans[1]).toMatchObject({ text: "Make peace with her father.", horizon: "arc", origin: "card" });
    expect(log("c1").map((l) => [l.what, l.why])).toEqual([["opened", "from the card"], ["opened", "from the card"]]);
    // a second turn does not seed again
    grow("c1", 2);
    update(mock, "c1");
    expect(plansOf("c1").map((t) => t.id)).toEqual(plans.map((t) => t.id));
  });
  it("a card with no profile has none, and is not read again", () => {
    writeCard(null);
    const mock = mockHost([sensor()]);
    grow("c1", 1);
    update(mock, "c1");
    expect(lastSnap("c1").agenda).toEqual({ Aria: [] });
  });
});

describe("what the sensor reports", () => {
  it("lists the open plans in the next Previous state", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan()] } }), sensor()]);
    grow("c1", 1);
    update(mock, "c1");
    grow("c1", 2);
    update(mock, "c1");
    const input = mock.requests[1].req.messages[0].content as string;
    expect(input).toContain("Own plans of Aria: g1 (week) Open the bakery; done when: the doors open; next step: Order flour on Monday.");
  });
  it("a plan with no step says so, so the sensor gives a seeded plan its step (#573 bench)", () => {
    const mock = mockHost([sensor(), sensor()]);
    grow("c1", 1);
    update(mock, "c1");
    grow("c1", 2);
    update(mock, "c1");
    const input = mock.requests[1].req.messages[0].content as string;
    expect(input).toMatch(/Own plans of Aria: g1 \(week\) [^|]*; next step: none yet/);
  });
  it("opens, steps, ticks, finishes and drops", () => {
    writeCard(null);
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ horizon: "arc", clock: 4 })] } }),
      sensor({ Aria: { open: [plan({ id: "g1", horizon: "arc", step: "Sign the lease" })], tick: ["g1"] } }),
      sensor({ Aria: { open: [plan({ text: "Learn to ski", horizon: "today", step: "Rent skis" })] , done: ["g1"] } }),
      sensor({ Aria: { dropped: ["g2"] } }),
    ]);
    for (let n = 1; n <= 4; n++) {
      grow("c1", n);
      update(mock, "c1");
      if (n === 1) expect(plansOf("c1")[0]).toMatchObject({ id: "g1", horizon: "arc", clock: { size: 4, filled: 0 }, origin: "story", born: 1 });
      if (n === 2) expect(plansOf("c1")[0]).toMatchObject({ step: "Sign the lease", clock: { filled: 1 }, touched: 2 });
    }
    const plans = plansOf("c1");
    expect(plans.map((t) => [t.id, t.status])).toEqual([["g2", "dropped"], ["g1", "done"]]);
    expect(log("c1").map((l) => l.what)).toEqual(["opened", "stepped", "ticked", "done", "opened", "dropped"]);
  });
  it("a report for someone the turn is not about is ignored (one-card chat: only the card)", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan()] }, Bram: { open: [plan({ text: "Leave town" })] } }, { present: ["Aria", "Bram"], chars: { Aria: { mood: "calm" }, Bram: { mood: "tense" } } })]);
    grow("c1", 1);
    update(mock, "c1");
    expect(Object.keys(lastSnap("c1").agenda)).toEqual(["Aria"]);
  });
});

describe("the guards", () => {
  it("1. at most three open plans; a fourth is blocked and logged", () => {
    writeCard(null);
    const texts = ["Open the bakery", "Find a flat", "Learn the violin", "Visit the coast"];
    const mock = mockHost([sensor({ Aria: { open: texts.map((text) => plan({ text, step: "Start " + text })) } })]);
    grow("c1", 1);
    update(mock, "c1");
    expect(plansOf("c1").length).toBe(3);
    expect(log("c1").at(-1)).toMatchObject({ what: "blocked", why: "three plans are open already", text: "Visit the coast" });
  });
  it("1. at most one plan about the user's character", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan({ text: "Win back the player", involvesUser: true }), plan({ text: "Keep the shop afloat", involvesUser: true })] } })]);
    grow("c1", 1);
    update(mock, "c1");
    expect(plansOf("c1").map((t) => [t.text, t.involvesUser])).toEqual([["Win back the player", true]]);
    expect(log("c1").at(-1)).toMatchObject({ what: "blocked", why: "one plan about the user's character is open already" });
  });
  it("2. a plan or step that names the user's character is marked as about them, and then rule 1 applies", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan({ text: "Keep the shop afloat", step: "Go and find You at the docks" }), plan({ text: "Trust the user", step: "Wait" })] } })]);
    grow("c1", 1);
    update(mock, "c1");
    expect(plansOf("c1").map((t) => [t.text, t.involvesUser])).toEqual([["Keep the shop afloat", true]]);
    expect(log("c1").map((l) => l.why)).toEqual(["its words name the user's character: marked as about them", "one plan about the user's character is open already"]);
  });
  it("2. the log says when the sensor itself marked a plan as about the user's character", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan({ text: "Open the bakery" })] } }), sensor({ Aria: { open: [plan({ id: "g1", involvesUser: true, step: "Bake for the stranger" })] } })]);
    for (let n = 1; n <= 2; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    expect(log("c1").find((l) => l.what === "marked")).toMatchObject({ why: "the sensor marked it as about them" });
  });
  it("2. a step that starts to name the user's character on a plan already open marks it, or is refused when another plan holds the place", () => {
    writeCard(null);
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ text: "Open the bakery" }), plan({ text: "Learn the violin", step: "Buy strings" })] } }),
      sensor({ Aria: { open: [plan({ id: "g1", step: "Ask You to taste the bread" })] } }),
      sensor({ Aria: { open: [plan({ id: "g2", step: "Follow You home" })] } }),
    ]);
    for (let n = 1; n <= 3; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    const plans = plansOf("c1");
    expect(plans.find((t) => t.id === "g1")).toMatchObject({ involvesUser: true, step: "Ask You to taste the bread" });
    expect(plans.find((t) => t.id === "g2")).toMatchObject({ involvesUser: false, step: "Buy strings" });
    expect(log("c1").map((l) => l.what)).toEqual(["opened", "opened", "marked", "stepped", "blocked"]);
  });
  it("3. a new plan that shares more than half its words with an open one updates it", () => {
    writeCard(null);
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ text: "Open the little bakery on the square" })] } }),
      sensor({ Aria: { open: [plan({ text: "Open the bakery on the square soon", step: "Paint the sign" })] } }),
    ]);
    for (let n = 1; n <= 2; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    expect(plansOf("c1").length).toBe(1);
    expect(plansOf("c1")[0]).toMatchObject({ id: "g1", text: "Open the bakery on the square soon", step: "Paint the sign" });
    expect(log("c1").map((l) => l.what)).toEqual(["opened", "merged", "stepped"]);
    expect(P.agendaOverlap("Open the bakery", "Learn the violin")).toBe(0);
  });
  it("4. a today plan left alone becomes a week plan; a week plan left alone ends as stale", () => {
    writeCard(null);
    writeConfig({ on: true, todayTurns: 2, weekTurns: 5 });
    const mock = mockHost([sensor({ Aria: { open: [plan({ horizon: "today" })] } }), ...Array.from({ length: 8 }, () => sensor())]);
    const horizons: string[] = [];
    for (let n = 1; n <= 9; n++) {
      grow("c1", n);
      update(mock, "c1");
      horizons.push(plansOf("c1")[0].horizon + ":" + plansOf("c1")[0].status);
    }
    expect(horizons).toEqual(["today:open", "today:open", "week:open", "week:open", "week:open", "week:open", "week:open", "week:dropped", "week:dropped"]);
    expect(log("c1").filter((l) => ["demoted", "dropped"].includes(l.what)).map((l) => [l.what, l.turn])).toEqual([["demoted", 3], ["dropped", 8]]);
  });
  it("4. nothing ages while the user's character is away; an arc never ages", () => {
    writeCard(null);
    writeConfig({ on: true, todayTurns: 2, weekTurns: 5 });
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ horizon: "today" }), plan({ text: "Learn the violin", horizon: "arc", step: "Buy strings" })] } }, { userGone: "to class" }),
      ...Array.from({ length: 7 }, () => sensor()),
    ]);
    for (let n = 1; n <= 8; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    expect(plansOf("c1").map((t) => [t.horizon, t.status])).toEqual([["today", "open"], ["arc", "open"]]);
  });
  it("5. a clock ticks on a long-term plan with a clock only, and a full clock stays open", () => {
    writeCard(null);
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ horizon: "arc", clock: 4 }), plan({ text: "Learn the violin", step: "Buy strings" })] } }),
      sensor({ Aria: { tick: ["g1", "g1", "g2"] } }),
      sensor({ Aria: { tick: ["g1"] } }),
      sensor({ Aria: { tick: ["g1"] } }),
      sensor({ Aria: { tick: ["g1"] } }),
      sensor({ Aria: { tick: ["g1"] } }),
    ]);
    for (let n = 1; n <= 6; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    expect(plansOf("c1").find((t) => t.id === "g1")).toMatchObject({ status: "open", clock: { size: 4, filled: 4 } });
    const l = log("c1");
    expect(l.filter((x) => x.what === "ticked").length).toBe(4);
    expect(l.filter((x) => x.what === "blocked").map((x) => x.why)).toEqual(["only a long-term plan with a clock ticks", "the clock is full: ready, the story or the player decides"]);
  });
  it("6. the same step again is not progress", () => {
    writeCard(null);
    writeConfig({ on: true, todayTurns: 2, weekTurns: 5 });
    const mock = mockHost([sensor({ Aria: { open: [plan({ horizon: "today" })] } }), ...Array.from({ length: 2 }, () => sensor({ Aria: { open: [plan({ id: "g1", horizon: "today" })] } }))]);
    for (let n = 1; n <= 3; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    // not touched since turn 1: it aged and moved down although it was reported each turn
    expect(plansOf("c1")[0]).toMatchObject({ touched: 1, horizon: "week" });
    expect(log("c1").map((l) => l.what)).toEqual(["opened", "demoted"]);
  });
  it("closed plans keep the newest ten; the open ones come first", () => {
    writeCard(null);
    // thirteen different wants (one told in similar words would be the same plan, and a plan that just ended is not opened again)
    const wants = ["Open the bakery", "Find a flat", "Learn the violin", "Visit the coast", "Paint the fence", "Sell the boat", "Plant tomatoes", "Fix the roof", "Write a letter", "Bake rye bread", "Catch a trout", "Sew a coat", "Climb the hill"];
    const one = (i: number) => sensor({ Aria: { open: [plan({ text: wants[i - 1], step: "Do " + i })], ...(i > 1 ? { done: ["g" + (i - 1)] } : {}) } });
    const mock = mockHost(Array.from({ length: 13 }, (_, i) => one(i + 1)));
    for (let n = 1; n <= 13; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    const plans = plansOf("c1");
    expect(plans.filter((t) => t.status === "open").length).toBe(1);
    expect(plans.filter((t) => t.status === "done").length).toBe(10);
    expect(plans[0].status).toBe("open");
  });
});

describe("the log and a swipe", () => {
  it("keeps the newest 60 lines, each with its turn and who", () => {
    writeCard(null);
    expect(P.applyAgenda).toBeDefined();
    const mock = mockHost([sensor({ Aria: { open: [plan()] } })]);
    grow("c1", 1);
    update(mock, "c1");
    expect(log("c1")[0]).toMatchObject({ turn: 1, who: "Aria", id: "g1", what: "opened", why: "the text shows it" });
  });
  it("a re-read of the same message writes its lines once, and a dropped snapshot takes its lines with it", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan()] } }), sensor({ Aria: { open: [plan({ id: "g1", step: "Sign the lease" })] } }), sensor({ Aria: { open: [plan({ id: "g1", step: "Sign the lease" })] } })]);
    grow("c1", 1);
    update(mock, "c1");
    grow("c1", 2);
    update(mock, "c1");
    expect(log("c1").map((l) => l.what)).toEqual(["opened", "stepped"]);
    // the second reply is swiped: the snapshot of turn 2 is read again from the first
    const msgs = fs.readFileSync(path.join(root, "chats/c1.jsonl"), "utf8").trim().split("\n").map((s) => JSON.parse(s));
    msgs[3].text = "Aria answers another way.";
    fs.writeFileSync(path.join(root, "chats/c1.jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
    update(mock, "c1");
    expect(log("c1").map((l) => l.what)).toEqual(["opened", "stepped"]);
    expect(plansOf("c1")[0].step).toBe("Sign the lease");
  });
});

describe("a group chat", () => {
  it("scope focus: the people the last messages are about, at most three; scope present: everyone", () => {
    const ctx = (scope: string, line: any[]) => ({ cfg: { agenda: { on: true, scope } }, characters: ["Aria", "Bram"], meta: { groupId: "g" }, line: line.map((msg) => ({ msg })), userName: "You", userNames: ["You"] });
    const present = ["Aria", "Bram", "Cora", "Dov", "You"];
    const line = [{ text: "Dov looks at Cora.", name: "Aria", role: "char" }];
    expect(P.agendaWho(ctx("present", line), present)).toEqual(["Aria", "Bram", "Cora", "Dov"]);
    const focus = P.agendaWho(ctx("focus", line), present);
    expect(focus.length).toBe(3);
    expect([...focus].sort()).toEqual(["Aria", "Cora", "Dov"]); // Bram, named nowhere, is the one left out
    // a one-card chat with the card in the scene: the card
    expect(P.agendaWho({ ...ctx("focus", []), characters: ["Aria"], meta: {} }, ["Aria", "Bram"])).toEqual(["Aria"]);
  });
});

describe("the reply prompt", () => {
  const SYS = (content: string) => ({ role: "system", content });
  const askAt = (mock: ReturnType<typeof mockHost>, chatId: string, extra: Record<string, unknown> = {}) =>
    P.llmRequest({ key: "reply", request: { sessionId: chatId, messages: [SYS("card"), { role: "user", content: "Hi." }] }, turn: { op: "send", speakerName: "Aria" }, ...extra }, mock.host) as any;
  const labels = (out: any) => out.promptSources.parts.map((p: { label: string }) => p.label);
  const two = [plan({ text: "Open the bakery", step: "Order flour on Monday" }), plan({ text: "Buy flour today", horizon: "today", step: "Walk to the mill", doneWhen: "the sacks are home" })];

  it("the lead plan only (today before this week) with its step and finish line, as its own part after the dashboard part", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: two } })]);
    grow("c1", 1);
    update(mock, "c1");
    const out = askAt(mock, "c1");
    expect(labels(out)).toEqual(["Relationship dashboard", "Dashboard · own plans"]);
    const text = out.promptSources.parts[1].text as string;
    expect(text).toBe("[Own plans: Aria wants Buy flour today (today); next step: Walk to the mill; done when: the sacks are home.]");
    expect(out.messages.at(-1)).toEqual({ role: "user", content: "Hi." });
    expect(out.messages.at(-2)).toEqual({ role: "system", content: text });
  });
  it("while the user's character is away every open plan comes, and the people here are told to follow their own", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: two } }, { userGone: "to class" })]);
    grow("c1", 1);
    update(mock, "c1");
    const text = askAt(mock, "c1").promptSources.parts.find((p: { label: string }) => p.label === "Dashboard · own plans").text as string;
    expect(text).toContain("Buy flour today (today)");
    expect(text).toContain(" | also Open the bakery (this week)");
    expect(text).toContain("[The people here follow their own plans while You is away.]");
  });
  it("a plan about the user's character says so; a plan with no open plan, or a switch that is off, adds nothing", () => {
    writeCard(null);
    const mock = mockHost([sensor({ Aria: { open: [plan({ text: "Win back the player", involvesUser: true })] } })]);
    grow("c1", 1);
    update(mock, "c1");
    expect(askAt(mock, "c1").promptSources.parts[1].text).toContain("(this week, about You)");
    writeConfig({ on: false });
    expect(labels(askAt(mock, "c1"))).toEqual(["Relationship dashboard"]);
    writeConfig({ on: true });
    expect(P.agendaBlock({ agenda: { Aria: [{ id: "g1", text: "Old", status: "done", horizon: "week" }] } }, "You", ["Aria"], {})).toBe("");
  });
  it("a group chat that cannot say who speaks gets none; the named speaker gets only their own plans", () => {
    writeCard(null);
    fs.mkdirSync(path.join(root, "groups"), { recursive: true });
    fs.writeFileSync(path.join(root, "groups/g1.json"), JSON.stringify({ memberIds: ["aria"], mode: "round" }));
    const mock = mockHost([sensor({ Aria: { open: two } })]);
    grow("g", 1, { characterId: undefined, groupId: "g1" });
    update(mock, "g");
    expect(labels(askAt(mock, "g", { turn: { op: "send" } }))).toEqual(["Relationship dashboard"]);
    expect(labels(askAt(mock, "g"))).toContain("Dashboard · own plans");
  });
  it("one person is cut to the block's budget, whatever the plans say", () => {
    const long = (n: number) => ({ id: "g" + n, text: "word ".repeat(120) + n, step: "x ".repeat(60), horizon: "week", status: "open", born: n });
    const text = P.agendaBlock({ userGone: "away", agenda: { Aria: [long(1), long(2), long(3)] } }, "You", ["Aria"], {});
    expect(Math.ceil(text.split("\n")[0].length / 3.2)).toBeLessThanOrEqual(P.AGENDA_BLOCK_TOKENS + 2);
  });
});

describe("the player's own edits", () => {
  const post = (mock: ReturnType<typeof mockHost>, body: Record<string, unknown>) => drive(mock, { method: "POST", path: "/dashboard/agenda", body: { chatId: "c1", name: "Aria", ...body } });
  const viewOf = (mock: ReturnType<typeof mockHost>) => drive(mock, { method: "GET", path: "/dashboard/state", query: { chatId: "c1", view: "1" } }).json.view;
  const started = (replies: string[] = [sensor({ Aria: { open: [plan({ text: "Open the bakery" })] } })]) => {
    writeCard(null);
    const mock = mockHost(replies);
    grow("c1", 1);
    update(mock, "c1");
    return mock;
  };

  it("adds a plan with an id of its own, edits it, finishes it, and the view shows each step", () => {
    const mock = started();
    const added = post(mock, { op: "add", text: "Learn the violin", doneWhen: "plays a song", horizon: "arc", clock: 6 });
    expect(added.json.ok).toBe(true);
    expect(added.json.plans.map((t: any) => [t.id, t.origin, t.by])).toEqual([["g1", "story", undefined], ["p1", "player", "player"]]);
    expect(viewOf(mock).agenda.Aria.find((t: any) => t.id === "p1")).toMatchObject({ text: "Learn the violin", horizon: "arc", clock: { size: 6, filled: 0 } });
    post(mock, { op: "edit", id: "p1", text: "Learn the cello", step: "Rent one", horizon: "arc" });
    post(mock, { op: "clock", id: "p1", filled: 2 });
    expect(viewOf(mock).agenda.Aria.find((t: any) => t.id === "p1")).toMatchObject({ text: "Learn the cello", step: "Rent one", clock: { size: 6, filled: 2 }, by: "player" });
    post(mock, { op: "done", id: "g1" });
    post(mock, { op: "drop", id: "p1" });
    expect(viewOf(mock).agenda.Aria.map((t: any) => [t.id, t.status])).toEqual([["g1", "done"], ["p1", "dropped"]]);
  });
  it("refuses in plain words: switch off, no text, a fourth plan, a second plan about the user's character, an unknown plan, someone not on the Dashboard", () => {
    const mock = started();
    expect(post(mock, { op: "add", text: "  " }).json.code).toBe("agenda-text");
    expect(post(mock, { op: "add", text: "A", involvesUser: true }).json.ok).toBe(true);
    expect(post(mock, { op: "add", text: "B", involvesUser: true }).json.code).toBe("agenda-user-limit");
    expect(post(mock, { op: "add", text: "C" }).json.ok).toBe(true);
    expect(post(mock, { op: "add", text: "D" }).json.code).toBe("agenda-full");
    expect(post(mock, { op: "edit", id: "p1", involvesUser: true }).json.ok).toBe(true);
    expect(post(mock, { op: "edit", id: "p2", involvesUser: true }).json.code).toBe("agenda-user-limit");
    expect(post(mock, { op: "edit", id: "nope", text: "x" }).status ?? post(mock, { op: "edit", id: "nope", text: "x" }).json.ok).toBeTruthy();
    expect(post(mock, { op: "add", text: "x", name: "Nobody" }).json.ok).toBe(false);
    expect(post(mock, { op: "add", text: "x", name: "You" }).json.ok).toBe(false);
    writeConfig({ on: false });
    expect(post(mock, { op: "add", text: "x" }).json.code).toBe("agenda-off");
  });
  it("a re-read of the message keeps the edit, and the sensor's next report works on it; a hand-set plan does not age", () => {
    writeConfig({ on: true, todayTurns: 2, weekTurns: 3 });
    const mock = started([
      sensor({ Aria: { open: [plan({ text: "Open the bakery", horizon: "today" })] } }),
      sensor({ Aria: { open: [plan({ id: "g1", horizon: "today", step: "Paint the sign" })] } }),
      ...Array.from({ length: 5 }, () => sensor()),
    ]);
    post(mock, { op: "edit", id: "g1", text: "Open the bakery on the square", horizon: "today", step: "Pick a date" });
    grow("c1", 2);
    update(mock, "c1");
    // the second report was read on top of the player's edit: the text is theirs, the step is the sensor's newest
    expect(plansOf("c1")[0]).toMatchObject({ text: "Open the bakery on the square", step: "Paint the sign", by: "player" });
    for (let n = 3; n <= 7; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    expect(plansOf("c1")[0]).toMatchObject({ horizon: "today", status: "open" });
  });
  it("an edit made on a reply that is swiped away is gone with it", () => {
    const mock = started([sensor({ Aria: { open: [plan({ text: "Open the bakery" })] } }), sensor()]);
    post(mock, { op: "add", text: "Learn the violin" });
    expect(viewOf(mock).agenda.Aria.length).toBe(2);
    const msgs = fs.readFileSync(path.join(root, "chats/c1.jsonl"), "utf8").trim().split("\n").map((s) => JSON.parse(s));
    msgs[1].swipe = 1;
    msgs[1].text = "Aria answers another way.";
    fs.writeFileSync(path.join(root, "chats/c1.jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
    update(mock, "c1");
    // the new reading starts over from nothing: the plan the sensor had put in the first one and the edit made on it are not on this line
    expect(viewOf(mock).agenda.Aria).toBeUndefined();
  });
});

describe("a plan said again as it was", () => {
  it("is no event: nothing is logged and nothing moves", () => {
    writeCard(null);
    const same = sensor({ Aria: { open: [plan()] } });
    const mock = mockHost([same, same, same]);
    for (let n = 1; n <= 3; n++) {
      grow("c1", n);
      update(mock, "c1");
    }
    expect(log("c1").map((l) => l.what)).toEqual(["opened"]);
    expect(plansOf("c1").length).toBe(1);
    expect(plansOf("c1")[0]).toMatchObject({ id: "g1", touched: 1, quiet: 2 });
  });
});

// A character who presses the same want every turn moves its step every turn, so "left alone" never comes: the plan lives forever and,
// told to the story model each turn, keeps itself alive (seen in a real chat: a "today" plan open for 25 turns over three story days).
describe("the Plan check and stuck plans", () => {
  /** n turns where the sensor moves g1's step each time (or, from turn `reword`, rewords it); returns the mock. */
  const press = (n: number, opts: { reword?: number; cfg?: Record<string, unknown>; agenda?: Record<string, unknown> } = {}) => {
    writeCard(null);
    writeConfig({ on: true, ...(opts.agenda ?? {}) }, { threadCheckEvery: 2, retireAfter: 2, ...(opts.cfg ?? {}) });
    const replies = [sensor({ Aria: { open: [plan({ text: "Find out what You wants" })] } })];
    for (let i = 2; i <= n; i++) replies.push(sensor({ Aria: { open: [plan({ id: "g1", text: opts.reword && i >= opts.reword ? "Make You leave town for good" : "Find out what You wants", step: "Corner You again, try " + i })] } }));
    const mock = mockHost(replies);
    for (let i = 1; i <= n; i++) {
      grow("c1", i);
      update(mock, "c1");
    }
    return mock;
  };
  // one sensor call a turn: request i is turn i + 1
  const userText = (mock: ReturnType<typeof mockHost>, i: number) => String(mock.requests[i].req.messages[0].content);

  it("asks the sensor every N turns about plans that old, counted from birth: a new step does not make a plan younger", () => {
    const mock = press(4);
    expect(userText(mock, 1)).not.toContain("Plan check");
    expect(userText(mock, 3)).toContain("Plan check");
    expect(userText(mock, 3)).toContain('Aria g1 "Find out what You wants" (3 turns)');
    expect(plansOf("c1")[0]).toMatchObject({ id: "g1", checked: 1 });
    expect(plansOf("c1")[0].stuck).toBeUndefined();
  });

  it("a plan the checks find the same retireAfter times is stuck: logged, kept out of the story, and the player can keep it", () => {
    const mock = press(6);
    const g1 = plansOf("c1")[0];
    expect(g1).toMatchObject({ status: "open", checked: 2, stuck: 6 });
    expect(log("c1").at(-1)).toMatchObject({ what: "stuck", id: "g1" });
    expect(log("c1").at(-1).why).toContain("open 5 turns");
    expect(P.agendaBlock(lastSnap("c1"), "You", ["Aria"], { agenda: { on: true } })).toBe("");
    const kept = drive(mock, { method: "POST", path: "/dashboard/agenda", body: { chatId: "c1", name: "Aria", op: "keep", id: "g1" } });
    expect(kept.json.ok).toBe(true);
    const view = drive(mock, { method: "GET", path: "/dashboard/state", query: { chatId: "c1", view: "1" } }).json.view;
    const seen = view.agenda.Aria.find((t: any) => t.id === "g1");
    expect(seen.stuck).toBeUndefined();
    expect(seen.keptAt).toBe(6);
    expect(view.agendaCfg).toMatchObject({ stuck: "ask", checkEvery: 2 });
  });

  it("with agenda.stuck \"drop\" a stuck plan ends by itself, with the reason in the log", () => {
    press(6, { agenda: { stuck: "drop" } });
    expect(plansOf("c1")[0]).toMatchObject({ id: "g1", status: "dropped", closedAt: 6 });
    expect(log("c1").at(-1)).toMatchObject({ what: "dropped" });
    expect(log("c1").at(-1).why).toMatch(/^stuck: open 5 turns/);
  });

  it("other words are another want: the checks start over", () => {
    press(6, { reword: 6 });
    const g1 = plansOf("c1")[0];
    expect(g1.text).toBe("Make You leave town for good");
    expect(g1.checked).toBeUndefined();
    expect(g1.stuck).toBeUndefined();
  });

  it("no checks while the Thread check is off", () => {
    const off = press(6, { cfg: { threadCheckEvery: 0 } });
    expect(off.requests.some((r) => String(r.req.messages?.[0]?.content ?? "").includes("Plan check"))).toBe(false);
    expect(plansOf("c1")[0].stuck).toBeUndefined();
  });

  it("a plan that just ended cannot be opened again in the same words by the sensor (closed and reopened in one report, seen live)", () => {
    writeCard(null);
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ text: "Find out what Rhea is hiding" })] } }),
      sensor({ Aria: { done: ["g1"], open: [plan({ text: "Find out what Rhea is hiding from her" })] } }),
      sensor({ Aria: { open: [plan({ text: "Find out what Rhea is hiding" })] } }),
    ]);
    for (let i = 1; i <= 3; i++) {
      grow("c1", i);
      update(mock, "c1");
    }
    expect(plansOf("c1").filter((t) => t.status === "open")).toEqual([]);
    expect(log("c1").filter((l) => l.what === "blocked").map((l) => l.why)).toEqual(["the same plan ended 0 turns ago", "the same plan ended 1 turns ago"]);
  });

  it("a today plan becomes a week plan on the next story day, and the sensor cannot set it back", () => {
    writeCard(null);
    const mock = mockHost([
      sensor({ Aria: { open: [plan({ text: "Catch You after class", horizon: "today" })] } }, { time: "evening", minutes: 10 }),
      sensor({ Aria: { open: [plan({ id: "g1", text: "Catch You after class", horizon: "today", step: "Wait by the door" })] } }, { minutes: 600 }),
      sensor({ Aria: { open: [plan({ id: "g1", text: "Catch You after class", horizon: "today", step: "Wait by the gate" })] } }, { minutes: 5 }),
    ]);
    for (let i = 1; i <= 3; i++) {
      grow("c1", i);
      update(mock, "c1");
    }
    expect(plansOf("c1")[0]).toMatchObject({ id: "g1", horizon: "week", bornDay: 1 });
    expect(log("c1").filter((l) => l.what === "demoted").map((l) => l.why)).toEqual(["a new story day (day 2): now a plan for the week"]);
  });
});
