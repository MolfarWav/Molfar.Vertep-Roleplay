/**
 * Agreements with a date, meetings off screen and a mood with its cause (Molfar.Vertep#675, points 2 and 5). What these tests hold: the
 * sensor is asked only while Meanwhile and the switch are on; code reads the date, rolls once and never shows the roll early; the insert
 * tells it when the clock is there and stops after; a swipe takes it back; the player can call one off; two absent people at one place are
 * rolled a meeting; a mood comes back with its cause, never a secret one's.
 */
import { describe, expect, it } from "bun:test";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;
const CHAT = "c1";
type Files = Record<string, string>;
const msg = (i: number, swipe = 0, text = "Line " + i + ".") => ({ id: "m" + i, role: i % 2 ? "char" : "user", name: i % 2 ? "Cora" : "Mira", text, swipe });
const jsonl = (list: object[]) => list.map((m) => JSON.stringify(m)).join("\n") + "\n";
const ON = JSON.stringify({ enabled: true });

function hostOf(more: Files = {}, random?: () => number) {
  const f: Files = {
    "chats/c1.meta.json": JSON.stringify({ id: CHAT, title: "The mill", characterId: "cora", userName: "Mira", model: "chat/model" }),
    "chats/c1.jsonl": jsonl([msg(1)]),
    "settings.json": JSON.stringify({ model: "app/model" }),
    "characters/cora/card.json": JSON.stringify({ name: "Cora", description: "Cora runs the mill." }),
    "characters/ada/card.json": JSON.stringify({ name: "Ada", description: "Ada bakes bread for the whole valley." }),
    "dashboard/config.json": JSON.stringify({ autoSoul: false }),
    "registry/c1.json": JSON.stringify({ v: 1, chatId: CHAT, next: { p: 4, o: 1, l: 3 }, apart: [], suggest: [], entities: [
      { id: "user", kind: "person", name: "Mira", aliases: [], src: "persona" },
      { id: "p1", kind: "person", name: "Ada", aliases: [], src: "card", card: "ada" },
      { id: "p2", kind: "person", name: "Bram", aliases: [], src: "world" },
      { id: "p3", kind: "person", name: "Cora", aliases: [], src: "card", card: "cora" },
      { id: "l1", kind: "place", name: "the mill", aliases: [] },
      { id: "l2", kind: "place", name: "the harbour", aliases: [] },
    ] }),
    "meanwhile/config.json": ON,
    ...more,
  };
  const asked: { key: string; req: any }[] = [];
  return {
    asked, files: f, log: () => {}, ...(random ? { random } : {}),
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
const stored = (h: Host, p = "dashboard/state/c1.json") => JSON.parse(h.files[p]!);
const chat = (h: Host, list: object[]) => void (h.files["chats/c1.jsonl"] = jsonl(list));
/** One reading of the newest reply. */
const read = (h: Host, report: Record<string, unknown> = {}) => {
  const r = drive(P, h, { method: "POST", path: "/dashboard/update", body: { chatId: CHAT, op: "send" } }, JSON.stringify({ present: ["Cora", "Ada"], minutes: 5, chars: { Cora: {}, Ada: {} }, ...report }));
  expect(r.json.ok).toBe(true);
};
const list = (h: Host, key: string) => stored(h).snapshots[key].agreements ?? [];
/** What the next reply's prompt carries about agreements; `text` is the player's line. */
const told = (h: Host, text = "Go on.") => {
  const out = P.llmRequest({ key: "reply", request: { sessionId: CHAT, messages: [{ role: "user", content: text }] } }, h);
  return (out?.promptSources?.parts ?? []).find((p: any) => p.label === "Dashboard · agreements")?.text ?? "";
};
const route = (h: Host, body: object) => P.handleRoute({ method: "POST", path: "/dashboard/agreement", query: {}, body: { chatId: CHAT, ...body } }, h);
const view = (h: Host) => P.handleRoute({ method: "GET", path: "/dashboard/state", query: { chatId: CHAT, view: "1" } }, h).json.view;
const COME = { id: null, who: "Ada", with: "user", what: "to come to the mill.", place: "the mill", days: 1, time: "20:00" };
/** Day 1, 18:00 at the mill: Ada has agreed to come tomorrow at eight. `roll` replaces the rolled number. */
const agreed = (roll: number, raw: object = COME, more: Files = {}) => {
  const h = hostOf(more);
  read(h, { time: "18:00", place: "the mill", agreements: { new: [raw] } });
  const st = stored(h);
  for (const a of st.snapshots["m1#0"].agreements ?? []) a.roll = roll;
  h.files["dashboard/state/c1.json"] = JSON.stringify(st);
  return h;
};
const words = new WeakMap<Host, Record<number, string>>();
/** The chat with n messages; a message keeps the words it was given. */
const line = (h: Host, n: number, says: Record<number, string> = {}) => {
  const all = { ...words.get(h), ...says };
  words.set(h, all);
  chat(h, Array.from({ length: n }, (_, i) => msg(i + 1, 0, all[i + 1])));
};

describe("the sensor's part", () => {
  it("is asked only while Meanwhile and its switch are on, and names the open ones", () => {
    const system = (cfg: string) => { const h = hostOf({ "meanwhile/config.json": cfg }); read(h); return h.asked[0]!.req.systemPrompt as string; };
    expect(system(ON)).toContain("Add one more key to the JSON, \"agreements\"");
    expect(system("{}")).not.toContain("agreements");
    expect(system(JSON.stringify({ enabled: true, agreements: false }))).not.toContain("agreements");
    const h = agreed(10);
    line(h, 3);
    read(h);
    expect(h.asked.at(-1)!.req.messages[0].content).toContain("Agreements: a1 Ada with Mira: come to the mill (the mill), day 2, 20:00.");
  });

  it("keeps a named person's agreement with the date worked out, and nothing for the player, a stranger or no date", () => {
    expect(list(agreed(10), "m1#0")).toEqual([{ id: "a1", who: "Ada", with: "user", what: "come to the mill", place: "the mill", day: 2, time: "20:00", roll: 10, made: 18 * 60, born: 1, status: "open" }]);
    for (const bad of [{ who: "Mira" }, { who: "user" }, { who: "Zed" }, { time: "", days: null }, { time: "", days: 0 }, { days: -1 }, { days: 400 }, { what: "" }]) expect(list(agreed(10, { ...COME, ...bad }), "m1#0")).toEqual([]);
    const h = hostOf({ "meanwhile/config.json": "{}" });
    read(h, { time: "18:00", agreements: { new: [COME] } });
    expect(list(h, "m1#0")).toEqual([]);
  });

  it("reads hours, parts of the day and times already behind", () => {
    const at = (raw: object, time = "18:00") => P.agreementTime(raw, { day: 3, time });
    expect(at({ days: 0, time: "20:00" })).toEqual({ day: 3, time: "20:00" });
    expect(at({ days: 0, time: "8:00" })).toEqual({ day: 4, time: "08:00" });
    expect(at({ days: 0, time: "17:40" })).toBeNull();
    expect(at({ days: 1, time: "morning" })).toEqual({ day: 4, time: "09:00", approx: true });
    expect(at({ days: 2, time: "" })).toEqual({ day: 5, time: "14:00", approx: true });
    expect(at({ days: 0, time: "evening" }, "19:30")).toEqual({ day: 3, time: "20:30", approx: true });
    expect(at({ days: 0, time: "morning" })).toBeNull();
    expect(at({ time: "20:00" })).toEqual({ day: 3, time: "20:00" });
  });

  it("the same one told again is one record; a moved one keeps its id and roll", () => {
    const h = agreed(10);
    line(h, 3);
    read(h, { agreements: { new: [{ ...COME, id: null, what: "come over to the mill" }] } });
    expect(list(h, "m3#0")).toHaveLength(1);
    line(h, 5);
    // a model may call the moved one over as well, with or without its id: the new date wins
    read(h, { agreements: { new: [{ ...COME, id: null, days: 2, time: "12:00" }], over: ["a1"] } });
    expect(list(h, "m5#0")).toMatchObject([{ id: "a1", day: 3, time: "12:00", roll: 10, status: "open" }]);
    line(h, 7);
    read(h, { agreements: { over: ["a1", "a9"] } });
    expect(list(h, "m7#0")).toMatchObject([{ id: "a1", status: "done" }]);
  });

  it("the roll is of 100, the same for a re-read of one message, and the four ends split it", () => {
    const one = () => { const h = hostOf(); read(h, { time: "18:00", agreements: { new: [COME] } }); return list(h, "m1#0")[0].roll; };
    expect(one()).toBe(one());
    expect(one()).toBeGreaterThanOrEqual(1);
    expect(one()).toBeLessThanOrEqual(100);
    expect([1, 70, 71, 85, 86, 94, 95, 100].map(P.agreementOutcome)).toEqual(["kept", "kept", "late", "late", "off", "off", "forgot", "forgot"]);
    expect([70, 71, 85, 86].map(P.agreementLate)).toEqual([0, 15, 57, 0]);
  });
});

describe("the reply's part", () => {
  /** The story at a time of day 2, read after message 3. */
  const at = (roll: number, time: string, report: object = {}) => {
    const h = agreed(roll);
    line(h, 3, { 2: "The next day." });
    read(h, { day: 2, time, present: ["Cora"], ...report });
    expect(stored(h).snapshots["m3#0"].clock).toMatchObject({ day: 2, time });
    return h;
  };

  it("says nothing before the time, and each end in its own words when it comes", () => {
    expect(told(agreed(10))).toBe("");
    expect(told(at(10, "19:30"))).toBe("");
    expect(told(at(10, "19:55"))).toContain("Ada agreed with Mira: come to the mill (the mill), today at 20:00. It is that time now, and Ada keeps it");
    expect(told(at(75, "20:05"))).toContain("Ada is late: not there yet");
    expect(told(at(75, "20:40"))).toContain("27 minutes late, and keeps it now");
    expect(told(at(90, "19:05"))).toContain("word of that reaches Mira now");
    expect(told(at(98, "20:05"))).toBe("");
    expect(told(at(98, "20:20"))).toContain("Ada forgot");
    expect(told(at(10, "23:30"))).toContain("The story has moved past that time: Ada kept it.");
  });

  it("follows the player's own words about time, before any reading", () => {
    const h = at(10, "17:00");
    expect(told(h)).toBe("");
    line(h, 4, { 4: "Three hours later I am still here." });
    expect(told(h, "Three hours later I am still here.")).toContain("Ada keeps it");
  });

  it("closes once the person is there, tells an absent one twice, and stops", () => {
    const h = at(10, "20:00");
    line(h, 5);
    read(h);
    expect(list(h, "m5#0")).toMatchObject([{ status: "kept", told: 1 }]);
    expect(told(h)).toBe("");
    const g = at(10, "20:00");
    line(g, 5);
    read(g, { present: ["Cora"] });
    expect(list(g, "m5#0")).toMatchObject([{ status: "open", told: 1 }]);
    expect(told(g)).toContain("Ada keeps it");
    line(g, 7);
    read(g, { present: ["Cora"] });
    expect(list(g, "m7#0")).toMatchObject([{ status: "kept", told: 2 }]);
  });

  it("a late one waits to be late, then closes as late", () => {
    const h = at(75, "20:00");
    line(h, 5);
    read(h, { present: ["Cora"], minutes: 30 });
    expect(list(h, "m5#0")).toMatchObject([{ status: "open" }]);
    expect(list(h, "m5#0")[0].told).toBeUndefined();
    line(h, 7);
    read(h);
    expect(list(h, "m7#0")).toMatchObject([{ status: "late" }]);
  });

  it("a swipe of the reply that made it takes it back, and a swipe after it does not lose it", () => {
    const h = at(10, "20:00");
    line(h, 5);
    read(h);
    chat(h, [msg(1), msg(2, 0, "The next day."), msg(3), msg(4), msg(5, 1)]);
    expect(told(h)).toContain("Ada keeps it");
    chat(h, [msg(1, 1)]);
    read(h, { time: "18:00" });
    expect(list(h, "m1#1")).toEqual([]);
  });

  it("the player calls it off and takes that back", () => {
    const h = at(10, "20:00");
    expect(route(h, { id: "a1", op: "drop" }).json.ok).toBe(true);
    expect(told(h)).toBe("");
    expect(view(h).agreements.list).toMatchObject([{ id: "a1", status: "hand" }]);
    expect(route(h, { id: "a1", op: "restore" }).json.ok).toBe(true);
    expect(told(h)).toContain("Ada keeps it");
    expect(route(h, { id: "a7", op: "drop" }).status).toBe(404);
    expect(route(h, { id: "a1", op: "burn" }).status).toBe(400);
  });

  it("is silent with the switch or Meanwhile off, and its room is reserved only while Meanwhile is on", () => {
    const h = at(10, "20:00");
    const row = () => (P.insertCeiling({ chatId: CHAT }, h).ceilings as any[]).find((r) => r.id === "dashboard agreements")?.tokens;
    expect(row()).toBe(P.AGREEMENT_BLOCK_TOKENS);
    h.files["meanwhile/config.json"] = JSON.stringify({ enabled: true, agreements: false });
    expect(told(h)).toBe("");
    h.files["meanwhile/config.json"] = "{}";
    expect(told(h)).toBe("");
    expect(row()).toBeUndefined();
  });

  it("the Dashboard shows an open one without its roll, and a past one with it", () => {
    const h = at(75, "17:00");
    const open = view(h).agreements;
    expect(open.on).toBe(true);
    expect(open.list).toMatchObject([{ id: "a1", who: "Ada", inDays: 0, status: "open" }]);
    expect(JSON.stringify(open)).not.toContain("roll");
    line(h, 5);
    read(h, { time: "20:45" });
    line(h, 7);
    read(h);
    expect(view(h).agreements.list).toMatchObject([{ status: "late", roll: 75, lateBy: 27 }]);
  });
});

describe("off screen", () => {
  const event = (more: object) => ({ id: "m1", who: ["p1"], what: "Ada finds her oven cracked in two.", where: "l2", whereName: "the harbour", when: "", witnesses: [], visibility: "local", effects: [], afterKey: "m1#0", at: 1, status: "active", applies: true, ...more });
  const moodStory = (more: object = {}) => {
    const h = hostOf();
    read(h, { time: "18:00", place: "the mill" });
    line(h, 3);
    read(h, { present: ["Cora"] });
    h.files["meanwhile/state/c1.json"] = JSON.stringify({ v: 1, events: [event({ afterKey: "m3#0", effects: [{ type: "mood", who: "p1", mood: "shaken" }], ...more })] });
    line(h, 5);
    read(h, { present: ["Cora"] });
    return h;
  };

  it("a mood stays with the absent person and comes back with its cause when the player reaches for them", () => {
    const h = moodStory();
    expect(stored(h).snapshots["m5#0"].chars.Ada).toMatchObject({ mood: "shaken", moodFrom: { what: "Ada finds her oven cracked in two." } });
    expect(told(h)).toBe("");
    expect(told(h, "I knock on Ada's door.")).toContain("their mood is: shaken. What caused it: Ada finds her oven cracked in two.");
    line(h, 7);
    read(h);
    expect(stored(h).snapshots["m7#0"].chars.Ada.moodFrom).toBeUndefined();
  });

  it("never tells the cause of a secret", () => {
    const text = told(moodStory({ visibility: "secret" }), "I knock on Ada's door.");
    expect(text).toContain("They keep to themselves what caused it.");
    expect(text).not.toContain("oven");
  });

  it("the pass knows what an absent person agreed to", () => {
    const h = agreed(10);
    line(h, 3);
    read(h, { present: ["Cora"] });
    drive(mw, h, { method: "POST", path: "/meanwhile/run", body: { chatId: CHAT, force: true } }, JSON.stringify({ events: [] }));
    expect(h.asked.at(-1)!.req.messages[0].content).toContain("has agreed to: come to the mill (the mill), tomorrow at 20:00");
  });

  it("two absent people at one place are rolled a meeting, once, and the log says how it went", () => {
    const run = (roll: number, answer: object[], config: object = {}) => {
      const seq = [0, roll];
      const h = hostOf({
        "meanwhile/config.json": JSON.stringify({ enabled: true, rumours: false, plans: false, spoilers: "all", ...config }),
        "world/state/c1.json": JSON.stringify({ entities: [{ id: "n1", kind: "person", name: "Bram", text: "A sailor.", status: "active" }], regIds: { n1: "p2" } }),
        "meanwhile/state/c1.json": JSON.stringify({ v: 1, next: 3, events: [event({}), event({ id: "m2", who: ["p2"], what: "Bram mends his nets on the pier." })] }),
      }, () => seq.shift() ?? 0);
      read(h, { present: ["Cora"], time: "18:00", place: "the mill" });
      line(h, 3);
      read(h, { present: ["Cora"] });
      drive(mw, h, { method: "POST", path: "/meanwhile/run", body: { chatId: CHAT, force: true } }, JSON.stringify({ events: answer }));
      return { h, text: h.asked.at(-1)!.req.messages[0].content as string, log: mw.handleRoute({ method: "GET", path: "/meanwhile/state", query: { chatId: CHAT } }, h).json.log[0] };
    };
    const met = run(0.3, [{ who: ["p1", "p2"], what: "Ada asks Bram to carry flour across the bay.", where: "l2", when: "", witnesses: [], visibility: "local", effects: [] }]);
    expect(met.text).toContain("Two people who meet this time");
    expect(met.log.meet).toEqual({ got: 31, need: 60, met: true, written: true, a: "Bram", b: "Ada", place: "the harbour" });
    const missed = run(0.8, []);
    expect(missed.text).not.toContain("Two people who meet");
    expect(missed.log.meet).toMatchObject({ got: 81, met: false, written: true });
    expect(run(0.3, []).log.meet).toMatchObject({ met: true, written: false });
    expect(run(0.3, [], { meetings: false }).log.meet).toBeUndefined();
    // they have just had an event together: not again
    const ev = JSON.parse(met.h.files["meanwhile/state/c1.json"]!).events;
    const index = { resolve: (id: string) => ({ p1: { id: "p1", kind: "person" }, p2: { id: "p2", kind: "person" }, l2: { id: "l2", kind: "place", name: "the harbour" } } as any)[id] };
    expect(mw.meetPairs(["p1", "p2"], mw.standing(ev, index, {}, [], {}), ev)).toEqual([]);
  });

  it("a mood effect needs words and a person of the event", () => {
    const people: Record<string, any> = { p1: { id: "p1", kind: "person", name: "Ada" }, p2: { id: "p2", kind: "person", name: "Bram" } };
    const ctx = { index: mw.registryIndex(Object.values(people)), present: new Set(), fronts: [] };
    const make = (effect: object) => mw.cleanEvent({ who: ["p1"], what: "Ada finds her oven cracked.", where: "", when: "", witnesses: [], visibility: "local", effects: [effect] }, ctx);
    expect(make({ type: "mood", who: "p1", mood: "shaken." }).event.effects).toEqual([{ type: "mood", who: "p1", mood: "shaken" }]);
    expect(make({ type: "mood", who: "p1", mood: "" }).ok).toBe(false);
    expect(make({ type: "mood", who: "p2", mood: "sad" }).ok).toBe(false);
  });
});
