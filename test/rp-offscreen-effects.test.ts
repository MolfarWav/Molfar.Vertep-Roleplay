/**
 * Life off screen that changes the story (Molfar.Vertep#675). What these tests hold: an absent person comes to the pass with their plan,
 * their ties and where a move left them; one step of one plan is rolled by code and written by the model; the World DM and the Dashboard
 * count every event once; a swipe takes it back; a secret event never reaches the DM's records; with the switch off nothing counts.
 */
import { describe, expect, it } from "bun:test";
import fs from "node:fs";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";
import * as world from "../plugins/world/plugin.js";

const dashboard = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;
const CHAT = "c1";
type Files = Record<string, string>;

const PLAN = { id: "g1", text: "Open the bakery", doneWhen: "the doors open", horizon: "arc", step: "Order flour", involvesUser: false, origin: "story", born: 1, touched: 1, quiet: 3, status: "open", clock: { size: 4, filled: 1 } };
const snap = (more: Record<string, unknown> = {}) => ({ turn: 1, clock: { day: 1, time: "10:00", place: "the mill" }, present: ["Cora"], scene: { new: false }, chars: { Ada: {}, Cora: {} }, ...more });
const msg = (i: number, swipe = 0) => ({ id: "m" + i, role: i % 2 ? "char" : "user", name: i % 2 ? "Cora" : "Mira", text: "Line " + i + ".", swipe });
const jsonl = (list: object[]) => list.map((m) => JSON.stringify(m)).join("\n") + "\n";

function files(more: Files = {}): Files {
  return {
    "chats/c1.meta.json": JSON.stringify({ id: CHAT, title: "The mill", characterId: "cora", userName: "Mira", model: "chat/model" }),
    "chats/c1.jsonl": jsonl([1, 2, 3, 4].map((i) => msg(i))),
    "settings.json": JSON.stringify({ model: "app/model" }),
    "characters/cora/card.json": JSON.stringify({ name: "Cora", description: "Cora runs the mill." }),
    "characters/ada/card.json": JSON.stringify({ name: "Ada", description: "{{char}} bakes bread for the whole valley. She is proud." }),
    "dashboard/config.json": JSON.stringify({ agenda: { on: true } }),
    "dashboard/state/c1.json": JSON.stringify({
      personIds: { ada: "p1", cora: "p3" },
      snapshots: {
        "m1#0": snap({ clock: { day: 1, time: "08:00", place: "the mill" } }), "m2#0": snap({ turn: 2 }), "m3#0": snap({ turn: 3, scene: { new: true } }),
        "m4#0": snap({ turn: 4, agenda: { Ada: [PLAN] }, edges: [{ from: "Ada", to: "Bram", role: "", warmth: "warm", feel: 40, ties: [{ type: "sibling" }] }, { from: "Ada", to: "Cora", role: "rival", warmth: "", feel: -30 }] }),
      },
    }),
    "registry/c1.json": JSON.stringify({ v: 1, chatId: CHAT, next: { p: 4, o: 1, l: 3 }, apart: [], suggest: [], entities: [
      { id: "user", kind: "person", name: "Mira", aliases: [], src: "persona" },
      { id: "p1", kind: "person", name: "Ada", aliases: [], src: "card", card: "ada" },
      { id: "p2", kind: "person", name: "Bram", aliases: [], src: "world" },
      { id: "p3", kind: "person", name: "Cora", aliases: [], src: "card", card: "cora" },
      { id: "l1", kind: "place", name: "the mill", aliases: [] },
      { id: "l2", kind: "place", name: "the harbour", aliases: [] },
    ] }),
    "world/state/c1.json": JSON.stringify({ settings: { level: "living", everyN: 1 }, fronts: [{ id: "f1", name: "The Guild", goal: "take the harbour", clock: 2, size: 6, status: "active" }], entities: [{ id: "n1", kind: "person", name: "Bram", status: "active", text: "Owes the Guild.", aliases: [] }], regIds: { n1: "p2" }, lastKey: "m2#0", levelKey: "m2#0" }),
    "meanwhile/config.json": JSON.stringify({ enabled: true, rumours: false }),
    ...more,
  };
}

function hostOf(f: Files, random?: () => number) {
  const asked: { key: string; req: any }[] = [];
  return {
    asked,
    files: f,
    ...(random ? { random } : {}),
    fs: {
      read: (p: string) => { if (!(p in f)) throw new Error("ENOENT " + p); return f[p]!; },
      write: (p: string, t: string) => void (f[p] = t),
      list: (d: string) => Object.keys(f).filter((p) => p.startsWith(d + "/")).map((p) => p.slice(d.length + 1)),
      remove: (p: string) => void delete f[p],
    },
    llm: { results: {} as Record<string, unknown>, request: (key: string, req: any) => void asked.push({ key, req }) },
  };
}
type Host = ReturnType<typeof hostOf>;
const drive = (plugin: any, h: Host, req: any, answer: string) => {
  h.llm.results = {};
  let stash: unknown;
  for (let i = 0; i < 4; i++) {
    const out = plugin.handleRoute({ query: {}, ...req, stash }, h);
    if (!out?.__llmPending) return out;
    h.llm.results = { ...h.llm.results, [h.asked[h.asked.length - 1]!.key]: { text: answer, model: "m/x" } };
    stash = out.stash;
  }
  throw new Error("too many passes");
};
const pass = (h: Host, events: object[]) => drive(mw, h, { method: "POST", path: "/meanwhile/run", body: { chatId: CHAT } }, JSON.stringify({ events }));
const view = (h: Host) => mw.handleRoute({ method: "GET", path: "/meanwhile/state", query: { chatId: CHAT } }, h).json;
const stored = (h: Host, p: string) => JSON.parse(h.files[p]!);
const rolls = (...n: number[]) => () => n.shift() ?? 0;
const EV = (more: Record<string, unknown> = {}) => ({ who: ["p1"], what: "Ada signs for the flour at the harbour.", where: "l2", when: "noon", witnesses: [], visibility: "local", effects: [], ...more });

describe("who an absent person is", () => {
  it("comes with a sentence of their card, their plan and their ties", () => {
    const h = hostOf(files(), rolls(0, 0.99));
    pass(h, []);
    const text = h.asked[0]!.req.messages[0].content as string;
    expect(text).toContain("p1 Ada: is: Ada bakes bread for the whole valley.; wants Open the bakery (next: Order flour); ties: Bram (sibling, warm), Cora (rival, cold)");
  });

  it("stands where an off-screen move left them, until the scene shows them again", () => {
    const moved = { v: 1, chatId: CHAT, next: 2, events: [{ id: "m1", ...EV({ effects: [{ type: "npc_moved", who: "p1", to: "l2" }] }), afterKey: "m2#0", status: "active" }] };
    const h = hostOf(files({ "meanwhile/state/c1.json": JSON.stringify(moved) }), rolls(0, 0.99));
    pass(h, []);
    expect(h.asked[0]!.req.messages[0].content).toContain("; at the harbour");
    const f = files({ "meanwhile/state/c1.json": JSON.stringify(moved) });
    const d = JSON.parse(f["dashboard/state/c1.json"]!);
    d.snapshots["m3#0"].present = ["Cora", "Ada"];
    f["dashboard/state/c1.json"] = JSON.stringify(d);
    const again = hostOf(f, rolls(0, 0.99));
    pass(again, []);
    expect(again.asked[0]!.req.messages[0].content).not.toContain("; at the harbour");
  });

  it("a plan about the player, a stuck one and a finished one do not move", () => {
    expect(mw.leadPlan([{ ...PLAN, involvesUser: true }, { ...PLAN, stuck: 4 }, { ...PLAN, status: "done" }])).toBeNull();
    expect(mw.leadPlan([PLAN, { ...PLAN, id: "g2", horizon: "today" }]).id).toBe("g2");
  });
});

describe("one step of one plan", () => {
  it("is rolled by code, written by the model and logged with the number", () => {
    const h = hostOf(files(), rolls(0, 0.2));
    pass(h, [EV({ plan: true, next: "Find a second oven" }), EV({ who: ["p2"], what: "Bram counts his coins twice.", plan: true, next: "x" })]);
    const text = h.asked[0]!.req.messages[0].content as string;
    expect(text).toContain("A plan that moves this time: p1 Ada wants: Open the bakery.");
    expect(text).toContain("it works out");
    const st = stored(h, "meanwhile/state/c1.json");
    expect(st.events[0].plan).toEqual({ who: "p1", id: "g1", outcome: "done", got: 21, next: "Find a second oven" });
    expect(st.events[1].plan).toBeUndefined();
    expect(st.log[0].plan).toMatchObject({ who: "p1", got: 21, outcome: "done", event: "m1" });
  });

  it("asks for nothing when nothing comes of it, with the switch off, or with Own plans off", () => {
    const quiet = hostOf(files(), rolls(0, 0.9));
    pass(quiet, [EV({ plan: true, next: "x" })]);
    expect(quiet.asked[0]!.req.messages[0].content).not.toContain("A plan that moves");
    expect(stored(quiet, "meanwhile/state/c1.json").events[0].plan).toBeUndefined();
    expect(view(quiet).log[0].plan).toMatchObject({ outcome: "wait", written: true, who: "Ada" });
    const off = hostOf(files({ "meanwhile/config.json": JSON.stringify({ enabled: true, rumours: false, plans: false }) }), rolls(0, 0.2));
    pass(off, [EV()]);
    expect(stored(off, "meanwhile/state/c1.json").log[0].plan).toBeUndefined();
    const none = hostOf(files({ "dashboard/config.json": "{}" }), rolls(0, 0.2));
    pass(none, [EV()]);
    expect(stored(none, "meanwhile/state/c1.json").log[0].plan).toBeUndefined();
    expect(view(none).ownPlans).toBe(false);
  });

  it("goes to somebody else next time, when there is somebody else", () => {
    const people = [{ id: "p1", name: "Ada", plan: PLAN }, { id: "p2", name: "Bram", plan: PLAN }];
    for (const r of [0, 0.5, 0.99]) expect(mw.rollPlan({ people, last: "p1", random: () => r }).who).toBe("p2");
    expect(mw.rollPlan({ people: people.slice(0, 1), last: "p1", random: () => 0 }).who).toBe("p1");
    expect([0, 0.499, 0.5, 0.749, 0.75].map((r) => mw.rollPlan({ people, random: () => r }).outcome)).toEqual(["done", "done", "snag", "snag", "wait"]);
  });

  it("the card shows effects with names only under Everything, and no name under Nothing", () => {
    const h = hostOf(files(), rolls(0, 0.2));
    pass(h, [EV({ plan: true, next: "Find an oven", effects: [{ type: "front_clock", front: "f1" }, { type: "relation", a: "p1", b: "p2", change: "closer" }] })]);
    const set = (spoilers: string) => { h.files["meanwhile/config.json"] = JSON.stringify({ enabled: true, spoilers }); return view(h); };
    expect(set("all").events[0].effects).toEqual([
      { type: "front_clock", front: "The Guild", done: false },
      { type: "relation", a: "Ada", b: "Bram", change: "closer", done: false },
      { type: "plan", who: "Ada", outcome: "done", next: "Find an oven", done: false },
    ]);
    expect(set("hints").events[0].effects).toBeUndefined();
    expect(set("hints").log[0].plan.text).toBeUndefined();
    expect(set("none").log[0].plan.who).toBeUndefined();
  });
});

/** The chat after a pass that followed m4, with two more messages. */
const after = (events: object[], more: Files = {}) => files({
  "chats/c1.jsonl": jsonl([1, 2, 3, 4, 5].map((i) => msg(i))),
  "meanwhile/state/c1.json": JSON.stringify({ v: 1, chatId: CHAT, cursor: "m4#0", next: 9, passes: [{ key: "m4#0", ids: [] }], events: events.map((e, i) => ({ id: "m" + (i + 1), afterKey: "m4#0", status: "active", applies: true, whereName: "the harbour", ...EV(), ...e })) }),
  ...more,
});
const dm = (h: Host) => drive(world, h, { method: "POST", path: "/world/update", body: { chatId: CHAT } }, JSON.stringify({ add: [], update: [], retire: [], fronts: [], event: null, summary: "" }));
const clock = (h: Host) => stored(h, "world/state/c1.json").fronts[0].clock;

describe("the World DM counts the events", () => {
  const TICK = { effects: [{ type: "front_clock", front: "f1" }] };
  it("moves the front once, tells the DM what happened, and never a secret", () => {
    const h = hostOf(after([TICK, { ...TICK, what: "Ada buries the ledger under the floor.", visibility: "secret" }]));
    const base = hostOf(files({ "chats/c1.jsonl": jsonl([1, 2, 3, 4, 5].map((i) => msg(i))) }));
    expect(dm(h).json.ok).toBe(true);
    dm(base);
    const text = h.asked[0]!.req.messages[0].content as string;
    expect(text).toContain("What happened off screen since the last look");
    expect(text).toContain("- Ada (the harbour): Ada signs for the flour at the harbour.");
    expect(text).not.toContain("ledger");
    expect(clock(h) - clock(base)).toBe(2);
    expect(stored(h, "world/state/c1.json").mwSeen).toBe(2);
    const was = clock(h);
    h.files["chats/c1.jsonl"] = jsonl([1, 2, 3, 4, 5, 6, 7].map((i) => msg(i)));
    h.asked.length = 0;
    dm(h);
    expect(h.asked[0]!.req.messages[0].content).not.toContain("What happened off screen");
    expect(clock(h) - was).toBeLessThanOrEqual(1);
    expect(stored(h, "world/state/c1.json").mwSeen).toBe(2);
  });

  it("a deleted reply takes the count back", () => {
    const h = hostOf(after([TICK]));
    dm(h);
    expect(stored(h, "world/state/c1.json").mwSeen).toBe(1);
    h.files["chats/c1.jsonl"] = jsonl([1, 2, 3, 4].map((i) => msg(i)));
    world.handleRoute({ method: "POST", path: "/world/rollback", query: {}, body: { chatId: CHAT } } as any, h as any);
    expect(clock(h)).toBe(2);
    expect(stored(h, "world/state/c1.json").mwSeen).toBeUndefined();
  });

  it("does not count an event made with the switch off, an undone one, or any while Meanwhile is off", () => {
    const keys = ["m4#0"];
    const read = (f: Files) => world.offscreenEvents(hostOf(f).fs as any, CHAT, 0, keys).length;
    expect(read(after([TICK]))).toBe(1);
    expect(read(after([{ ...TICK, applies: false }]))).toBe(0);
    expect(read(after([{ ...TICK, status: "undone" }]))).toBe(0);
    expect(read(after([{ ...TICK, afterKey: "m9#0" }]))).toBe(0);
    expect(read(after([TICK], { "meanwhile/config.json": "{}" }))).toBe(0);
    expect(read(after([TICK], { "meanwhile/config.json": JSON.stringify({ enabled: true, effects: false }) }))).toBe(0);
    expect(world.offscreenEvents(hostOf(after([TICK])).fs as any, CHAT, 1, keys)).toHaveLength(0);
  });

  it("the World DM and the Dashboard read the events with the same function", () => {
    const body = (p: string) => /export function offscreenEvents[\s\S]*?\n\}/.exec(fs.readFileSync(new URL("../plugins/" + p + "/plugin.js", import.meta.url), "utf8").replace(/\r\n/g, "\n"))![0];
    expect(body("relations")).toBe(body("world"));
  });
});

describe("the Dashboard counts the events", () => {
  const read = (h: Host, report: Record<string, unknown> = {}) => drive(dashboard, h, { method: "POST", path: "/dashboard/update", body: { chatId: CHAT, op: "send" } }, JSON.stringify({ present: ["Cora"], minutes: 5, chars: { Cora: { mood: "calm" } }, ...report }));
  const snaps = (h: Host) => stored(h, "dashboard/state/c1.json").snapshots;
  /** Ada and Bram on the Dashboard, with the Dashboard's own reading behind every message (the sensor builds the first four). */
  const played = (events: object[]) => {
    const f = files({ "chats/c1.jsonl": jsonl([msg(1)]) });
    delete f["dashboard/state/c1.json"];
    f["dashboard/config.json"] = JSON.stringify({ autoSoul: false, agenda: { on: true, scope: "present" } });
    const h = hostOf(f);
    read(h, { present: ["Cora", "Ada", "Bram"], chars: { Cora: {}, Ada: {}, Bram: {} }, edges: [{ from: "Ada", to: "Bram", role: "", warmth: "warm" }], agenda: { Ada: { open: [{ id: null, text: "Open the bakery", horizon: "arc", step: "Order flour", clock: 4 }] } } });
    f["chats/c1.jsonl"] = jsonl([1, 2, 3].map((i) => msg(i)));
    read(h);
    f["meanwhile/state/c1.json"] = JSON.stringify({ v: 1, events: events.map((e, i) => ({ id: "m" + (i + 1), afterKey: "m3#0", status: "active", applies: true, ...EV(), ...e })) });
    f["chats/c1.jsonl"] = jsonl([1, 2, 3, 4, 5].map((i) => msg(i)));
    return h;
  };
  const STEP = { plan: { who: "p1", id: "g1", outcome: "done", got: 12, next: "Find a second oven" }, effects: [{ type: "relation", a: "p1", b: "p2", change: "closer" }] };
  const feel = (s: any, a = "Ada", b = "Bram") => s.edges.find((e: any) => e.from === a && e.to === b)?.feel;

  it("moves the step, the clock and the pair once, and says so in the plans' log", () => {
    const h = played([STEP]);
    const before = JSON.stringify(snaps(h)["m3#0"]);
    expect(read(h).json.ok).toBe(true);
    const s = snaps(h)["m5#0"];
    expect(s.mwSeen).toBe(1);
    expect(s.agenda.Ada[0]).toMatchObject({ step: "Find a second oven", clock: { size: 4, filled: 1 } });
    expect(feel(s)).toBe((JSON.parse(before).edges.find((e: any) => e.from === "Ada").feel ?? 0) + 6);
    expect(feel(s, "Bram", "Ada")).toBe(6);
    expect(stored(h, "dashboard/state/c1.json").agendaLog.map((l: any) => l.why)).toContain("off screen, it worked out (roll 12)");
    // the reading it stands on is not touched
    expect(JSON.stringify(snaps(h)["m3#0"])).toBe(before);
    h.files["chats/c1.jsonl"] = jsonl([1, 2, 3, 4, 5, 6, 7].map((i) => msg(i)));
    read(h);
    expect(snaps(h)["m7#0"].agenda.Ada[0].clock.filled).toBe(1);
    expect(feel(snaps(h)["m7#0"])).toBe(feel(s));
  });

  it("a swipe of the reply it followed leaves nothing behind", () => {
    const h = played([STEP]);
    read(h);
    h.files["chats/c1.jsonl"] = jsonl([msg(1), msg(2), msg(3, 1), msg(4), msg(5, 1)]);
    read(h);
    const s = snaps(h)["m5#1"];
    expect(s.mwSeen).toBeUndefined();
    expect(s.agenda.Ada[0]).toMatchObject({ step: "Order flour", clock: { filled: 0 } });
  });

  it("trouble keeps the clock still, and a next step about the player is refused", () => {
    const h = played([{ plan: { who: "p1", id: "g1", outcome: "snag", got: 60, next: "Ask Mira for money" } }]);
    read(h);
    expect(snaps(h)["m5#0"].agenda.Ada[0]).toMatchObject({ step: "Order flour", clock: { filled: 0 } });
  });
});
