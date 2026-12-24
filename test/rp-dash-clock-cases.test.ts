/**
 * #698: the story clock. What a reply says about time backs the day the sensor reports; speech beside *actions*, plans and questions are
 * not time that passed; an empty send carries no new line; a date belongs to the message it was read in; and the weather of yesterday
 * does not fall for ever.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-clock-cases-"));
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

const clock = (time: string, day = 1, extra: Record<string, unknown> = {}) => ({ day, time, minutes: 0, band: null, place: null, weather: null, ...extra });
/** The clock after a turn: the player's line, the reply, what the sensor reported. */
const after = (from: ReturnType<typeof clock>, user: string, reply_: string, out: Record<string, unknown>) => {
  const mine = P.settleHint(from, P.readTimeWords(user));
  const all = P.settleHint(from, P.readTimeWords([user, reply_]));
  const c = P.advanceClock(from, P.withTimeHints(out, from, mine), "send", mine, all);
  return c.day + " " + c.time;
};

describe("what the reply says backs the sensor", () => {
  const cases: [string, string, string, Record<string, unknown>, string][] = [
    ["English, days", "19:00", "Three days later, the ship came in.", { day: 4, time: "19:00" }, "4 19:00"],
    ["Ukrainian, days", "19:00", "Через три дні корабель прийшов.", { day: 4, time: "19:00" }, "4 19:00"],
    ["Russian, a week", "19:00", "Через неделю корабль пришёл.", { day: 8, time: "19:00" }, "8 19:00"],
    ["the next day, a later time", "19:00", "The next day, at 20:30, she knocked.", { day: 2, time: "20:30" }, "2 20:30"],
    ["the next evening in Ukrainian", "19:00", "Наступного вечора о 20:30 вона постукала.", { day: 2, time: "20:30" }, "2 20:30"],
    // nothing in the text: an invented jump is still held to a day, and a later hour is the same day
    ["no words, an invented jump", "19:00", "She sleeps.", { day: 6, time: "07:00" }, "2 07:00"],
    ["no words, a later hour", "19:00", "She reads on.", { day: 2, time: "20:30" }, "1 20:30"],
    // a promise in the reply does not back a jump
    ["a promise in quotes", "19:00", '"Three days later I will be back," she says.', { day: 4, time: "19:30" }, "1 19:30"],
  ];
  for (const [name, from, text, out, want] of cases) it(name, () => expect(after(clock(from), "I wait.", text, out)).toBe(want));

  it("the reply's words move nothing by themselves: the sensor decides", () => {
    expect(after(clock("19:00"), "I wait.", "Three days later, the ship came in.", { minutes: 5 })).toBe("1 19:05");
  });
});

describe("speech, plans and questions are not time that passed", () => {
  const silent = [
    "*I smile.* Let's have dinner at 8:30 tomorrow",
    "*Я усміхаюся.* Через тиждень у мене іспит",
    "*Улыбаюсь.* Встретимся через два часа в 9 вечера",
    "See you at 9 pm. *I wave and leave.*",
    "Tomorrow at 9:30 we leave for the coast.",
    "Давай зустрінемось о 9:30.",
    "Я буду через годину.",
    "Shall we meet in the square at 21:00?",
    "We'll be back after two hours.",
  ];
  for (const text of silent) it(text, () => expect(P.readTimeWords(text).hits).toEqual([]));

  const told: [string, Record<string, unknown>][] = [
    ["*Two hours later I come back.* Did you miss me?", { minutes: 120 }],
    ["*Через годину я повертаюсь.* Сумувала?", { minutes: 60 }],
    ["Did he come? Two hours later there was still no word.", { minutes: 120 }],
    ["She was *really* tired. Half an hour later she slept.", { minutes: 30 }],
    ['*She thinks: not today.* "Go." Two hours later the rain stopped.', { minutes: 120 }],
    ["*I nod.*\nThe next morning, at 9 a.m., the bell rings.", { days: 1, time: "09:00" }],
  ];
  for (const [text, want] of told) it(text.replace("\n", " / "), () => expect(P.readTimeWords(text)).toMatchObject(want));

  it("each message marks its speech its own way", () => {
    expect(P.readTimeWords(["*I nod.* See you in the square at 21:00", '"Go," she says. Two hours later it rains.'])).toMatchObject({ time: null, minutes: 120 });
  });
});

describe("the words a sensor writes for a time", () => {
  const cases: [string, string][] = [["9:30 PM", "21:30"], ["21:30:00", "21:30"], ["about 21:30", "21:30"], ["9 pm", "21:00"], ["noon", "12:00"], ["afternoon", "14:00"], ["Late evening", "23:00"], ["evening", "19:00"]];
  for (const [said, want] of cases) it(said, () => expect(P.advanceClock(clock("10:00"), { time: said }, "send", null).time).toBe(want));
  it("no time at all is no news", () => {
    for (const said of ["25:99", "soon", "", null, undefined]) expect(P.advanceClock(clock("10:00"), { time: said, minutes: 5 }, "send", null).time).toBe("10:05");
  });
});

describe("an empty send", () => {
  const setup = () => {
    writeChat("c1", [U("m1", "Hello."), A("m2", "Welcome."), U("m3", "*Two hours later I am still here.*"), A("m4", "She pours tea.")]);
    const mock = mockHost([reply({ present: ["Aria"], time: "19:00" })]);
    update(mock, "c1");
    return mock;
  };
  const scene = (m: ReturnType<typeof mockHost>, messages: { role: string; content: string }[]) => {
    const out = P.llmRequest({ key: "reply", turn: { op: "send" }, request: { sessionId: "c1", messages } }, m.host) as any;
    return out.messages.map((x: any) => x.content).find((c: string) => c.startsWith("[Background, the scene:")) as string;
  };
  const old = [{ role: "system", content: "card" }, { role: "user", content: "*Two hours later I am still here.*" }, { role: "assistant", content: "She pours tea." }];

  it("does not pass the old line's two hours again", () => {
    const mock = setup();
    const at = readStateFile("c1").snapshots["m4#0"].clock.time;
    expect(scene(mock, old)).toContain(at + ",");
    // also where the line reached the request in other words (a macro, a regex script)
    expect(scene(mock, [old[0]!, { role: "user", content: "*Two hours later I'm still here.*" }, old[2]!])).toContain(at + ",");
    // a preview has no request, only the text
    expect(insert(mock, { userText: "*Two hours later I am still here.*" }).text).toContain(at + ",");
  });

  it("a new line the file does not hold yet still moves it", () => {
    const mock = setup();
    const h = Number(readStateFile("c1").snapshots["m4#0"].clock.time.slice(0, 2));
    expect(scene(mock, [...old, { role: "user", content: "*An hour later I get up.*" }])).toContain(String(h + 1).padStart(2, "0") + ":");
  });
});

describe("a date belongs to its message", () => {
  const dateNow = (m: ReturnType<typeof mockHost>) => drive(m, { method: "GET", path: "/dashboard/state", query: { chatId: "c1", view: "1" } }).json.view;
  it("a rejected swipe takes its date away, and swiping back brings it", () => {
    const base = [U("m1", "Hello."), A("m2", "Welcome.")];
    writeChat("c1", base);
    const mock = mockHost([reply({ present: ["Aria"], date: "1893-06-12" })]);
    update(mock, "c1");
    expect(dateNow(mock).clock.date).toBe("1893-06-12");
    writeChat("c1", [...base, U("m3", "What year is it?"), A("m4", "It is 1920.")]);
    mock.push(reply({ present: ["Aria"], date: "1920-01-05" }));
    update(mock, "c1");
    expect(dateNow(mock).clock.date).toBe("1920-01-05");
    writeChat("c1", [...base, U("m3", "What year is it?"), { ...A("m4", "She laughs."), swipe: 1 }]);
    mock.push(reply({ present: ["Aria"] }));
    update(mock, "c1");
    expect(dateNow(mock).clock.date).toBe("1893-06-12");
    // readers that take the calendar as it is (the agents) see the same date
    expect(readStateFile("c1").calendar.start).toBe("1893-06-12");
    writeChat("c1", [...base, U("m3", "What year is it?"), A("m4", "It is 1920.")]);
    expect(dateNow(mock).clock.date).toBe("1920-01-05");
    expect(insert(mock).text).toContain("1920");
  });
});

describe("the weather", () => {
  const snow = (time: string, day = 1) => clock(time, day, { weather: "snow" });
  it("stands within the day and past midnight, and is gone the next morning unless said", () => {
    expect(P.advanceClock(snow("10:00"), { minutes: 300 }, "send", null).weather).toBe("snow");
    expect(P.advanceClock(snow("23:50"), { minutes: 30 }, "send", null)).toMatchObject({ day: 2, weather: "snow" });
    expect(P.advanceClock(snow("22:00"), { day: 2, time: "09:00" }, "send", null).weather).toBeNull();
    expect(P.advanceClock(snow("22:00"), { day: 2, time: "09:00", weather: "sun" }, "send", null).weather).toBe("sun");
  });
});
