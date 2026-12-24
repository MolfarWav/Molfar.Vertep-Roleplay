/**
 * #700: what a small model answers. Filler words are no news, a wrapper is taken off, an answer that is almost JSON is mended, one
 * that says nothing is asked for once more and never counts as read; sleep, wounds, a talk by text and quests with no id keep.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-answers-"));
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
const start = { place: "the inn", chars: { Aria: { mood: "calm", at: "behind the bar" } }, userAt: "by the fire" };

describe("an answer that is almost JSON", () => {
  const good = { present: ["Aria"], place: "the inn" };
  const cases: [string, string][] = [
    ["a wrapper", '{"report": {"present": ["Aria"], "place": "the inn"}}'],
    ["a comment", '{\n  "present": ["Aria"], // only her\n  "place": "the inn" /* same */\n}'],
    ["a line break in a string", '{"present": ["Aria"], "place": "the inn"}'.replace("the inn", "the inn\n")],
  ];
  for (const [name, text] of cases) it(name, () => expect(P.parseSensorText(text)).toMatchObject({ present: ["Aria"], place: expect.stringContaining("the inn") }));
  it("a quote mark nobody escaped", () => {
    const v = P.parseSensorText('{"present": ["Aria"], "said": [{"who": "Aria", "text": "He said "go", and I went", "kind": "vow"}], "place": "the "Red Fox" inn"}');
    expect(v.said[0].text).toBe('He said "go", and I went');
    expect(v.place).toBe('the "Red Fox" inn');
    expect(v.__partial).toBeUndefined();
  });
  it("a good answer is read as it is, a link in it too", () => {
    expect(P.parseSensorText(JSON.stringify({ ...good, place: "http://x.y/z" }))).toEqual({ ...good, place: "http://x.y/z" });
  });
});

describe("an answer that says nothing", () => {
  for (const bad of ["{}", '{"error": "I cannot help with that"}', "Sorry, no."]) {
    it(bad + " is asked for once more, and the second answer counts", () => {
      writeChat("c1", three());
      const mock = mockHost([bad, reply({ present: ["Aria"], place: "the inn" })]);
      expect(update(mock, "c1").json.ok).toBe(true);
      expect(mock.requests.map((x) => x.key)).toEqual(["sensor", "sensor_retry"]);
      expect(last().clock.place).toBe("the inn");
    });
  }
  it("twice is an error, and the messages stay unread", () => {
    writeChat("c1", three());
    const mock = mockHost(["{}", "{}"]);
    expect(update(mock, "c1").json).toMatchObject({ ok: false, error: "sensor reply had no known fields" });
    expect(readStateFile("c1").snapshots).toEqual({});
  });
});

describe("filler words", () => {
  it("a place called 'same' moves nobody, and 'unknown' is no mood", () => {
    const mock = play(start, { place: "same", weather: "unknown", chars: { Aria: { mood: "unknown", condition: "none", goal: "N/A", at: "unchanged" } } });
    expect(last().clock).toMatchObject({ place: "the inn", weather: null });
    expect(last().chars.Aria).toMatchObject({ mood: "calm", condition: null, at: "behind the bar" });
    expect(insert(mock).text).toContain("behind the bar");
    expect(insert(mock).text).not.toMatch(/unknown|none|N\/A/i);
  });
  it("userGone 'no' is not a place the player left for", () => {
    play(start, { userGone: "no" });
    expect(last().userGone).toBeUndefined();
    play(start, { userGone: "to the market" }, { userGone: "no" });
    expect(last().userGone).toBeUndefined();
    play(start, { userGone: "to the market" });
    expect(last().userGone).toBe("to the market");
  });
  it("hands that hold nothing are empty; clothes of 'none' are no news", () => {
    play({ chars: { Aria: { holding: "a mug", outfit: "a grey dress" } } }, { chars: { Aria: { holding: "nothing", outfit: "none" } } });
    expect(last().chars.Aria.holding).toBeNull();
    expect(last().chars.Aria.outfit).toBe("a grey dress");
  });
  it("real words that look close stay", () => {
    const out = P.cleanReport({ place: "Nothing Hill", weather: "same grey sky", chars: { Aria: { mood: "neutral", condition: "no longer bleeding" } } });
    expect(out).toEqual({ place: "Nothing Hill", weather: "same grey sky", chars: { Aria: { mood: "neutral", condition: "no longer bleeding" } } });
  });
});

describe("the body", () => {
  it("a wound is told until the story ends it, and the sensor sees it", () => {
    const mock = play(start, { chars: { Aria: { condition: "a deep wound in the side" } } }, {}, {});
    expect(insert(mock).text).toContain("Body, from before: a deep wound in the side.");
    expect(mock.requests.at(-1)!.req.messages[0].content).toContain("Condition: a deep wound in the side.");
    const healed = play(start, { chars: { Aria: { condition: "a deep wound in the side" } } }, { chars: { Aria: { condition: "healed" } } });
    expect(last().chars.Aria.condition).toBeNull();
    expect(insert(healed).text).not.toContain("Body");
  });
  it("a passing state is told for its turn only", () => {
    expect(insert(play(start, { chars: { Aria: { condition: "out of breath" } } })).text).toContain("Body: out of breath.");
    expect(insert(play(start, { chars: { Aria: { condition: "out of breath" } } }, {})).text).not.toContain("Body");
  });
  it("a sleeper is present and learns nothing until they wake", () => {
    const fact = (text: string) => ({ learned: [{ who: "Aria", text, how: "saw" }] });
    play(start, { chars: { Aria: { condition: "asleep" } }, ...fact("The user covered her") }, fact("The user took the key"));
    const st = readStateFile("c1");
    expect(last().present).toEqual(["Aria"]);
    expect(st.notebook.Aria.map((n: any) => n.text)).toEqual(["The user covered her"]);
    play(start, { chars: { Aria: { condition: "asleep" } } }, { chars: { Aria: { condition: "awake" } }, ...fact("The user took the key") });
    expect(readStateFile("c1").notebook.Aria.map((n: any) => n.text)).toContain("The user took the key");
  });
});

describe("what was lost without a word", () => {
  it("a fact under the key the rule itself uses", () => {
    play({ learned: [{ who: "Aria", what: "The user limps", how: "saw" }] });
    expect(readStateFile("c1").notebook.Aria[0].text).toBe("The user limps");
  });
  it("a fifth fact, when it is the one that matters", () => {
    const small = ["The user drinks ale", "The hall is loud tonight", "A dog sleeps near the door", "Rain falls on the old roof"].map((text) => ({ who: "Aria", text, how: "saw", weight: "everyday" }));
    play({ learned: [...small, { who: "Aria", text: "The user is the lost heir", how: "heard", weight: "key" }] });
    const texts = readStateFile("c1").notebook.Aria.map((n: any) => n.text);
    expect(texts).toContain("The user is the lost heir");
    expect(texts).toHaveLength(4);
  });
  it("a secret said aloud to three people is known by all three", () => {
    writeChat("c1", three());
    const all = ["Aria", "Bram", "Cora"];
    const mock = mockHost([reply({ present: all, learned: [...all.map((who) => ({ who, text: "The user killed the king", how: "heard", weight: "key" })), ...all.map((who) => ({ who, text: "They drank together", how: "saw" }))] })]);
    update(mock, "c1");
    const st = readStateFile("c1");
    for (const n of all) expect(st.notebook[n].map((x: any) => x.text)).toEqual(["The user killed the king"]);
  });
});

describe("the name", () => {
  const text = (o: Record<string, unknown>) => insert(play({ names: [{ who: "Aria", ...o }] })).text as string;
  it("a pet name with no word about the name is no 'never heard it'", () => {
    expect(text({ calls: "dear" })).not.toContain("never heard");
    expect(text({ calls: "stranger" })).toContain("never heard You's name");
    expect(text({ calls: "dear", heardUserName: false })).toContain("never heard You's name");
  });
});

describe("in touch from elsewhere", () => {
  it("ends when two readings say nothing of it", () => {
    const by = { chars: { Aria: { contact: "text" } } };
    play(by, {});
    expect(last().chars.Aria.contact).toBe("text");
    play(by, {}, {}, {});
    expect(last().chars.Aria.contact).toBeNull();
    play(by, {}, by, {});
    expect(last().chars.Aria.contact).toBe("text");
  });
});

describe("quests", () => {
  it("the same quest with no id is not a second one", () => {
    play({ threads: { open: ["Find the stolen key"] } }, { threads: { open: ["Find the stolen key."] } }, { threads: { open: ["find a stolen key", "Find the stolen ring"] } });
    expect(last().threads.filter((t: any) => t.status === "open").map((t: any) => t.text)).toEqual(["Find the stolen key", "Find the stolen ring"]);
  });
});

describe("Hide from AI", () => {
  it("a hidden message never reaches the sensor, and hiding old ones reads nothing again", () => {
    const secret = { ...U("m5", "OOC: she is the villain."), hidden: true } as any;
    writeChat("c1", [...three(), A("m4", "She nods."), secret, A("m6", "She leaves.")]);
    const mock = mockHost([reply({ present: ["Aria"] })]);
    update(mock, "c1");
    const input = mock.requests[0]!.req.messages[0].content as string;
    expect(input).toContain("She leaves.");
    expect(input).not.toContain("villain");
    // the player hides the beginning to save tokens
    writeChat("c1", [...three().map((m) => ({ ...m, hidden: true })), A("m4", "She nods."), secret, A("m6", "She leaves.")] as any);
    expect(update(mock, "c1").json.unchanged).toBe(true);
    // only a hidden note is new: nothing to read, and the Dashboard is not behind
    writeChat("c1", [...three(), A("m4", "She nods."), secret, A("m6", "She leaves."), { ...U("m7", "OOC note"), hidden: true } as any]);
    expect(update(mock, "c1").json.unchanged).toBe(true);
    expect(drive(mock, { method: "GET", path: "/dashboard/state", query: { chatId: "c1", view: "1" } }).json.view.stale).toBe(false);
    expect(mock.requests).toHaveLength(1);
  });
});

describe("who joins the scene", () => {
  it("a person only talked about, or named in a hidden plan, does not", () => {
    fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "Tale", description: "### Aria\nA keeper.\n### Bram\nA smith.", extensions: { molfar_soul: { v: 1, characters: { Aria: { class: "ally" }, Bram: { class: "neutral" } } } } }));
    const run = (text: string) => {
      writeChat("c1", [U("m1", "Hello."), { ...A("m2", text), name: "Tale" }]);
      const mock = mockHost([reply({ present: ["Aria"] })]);
      update(mock, "c1");
      const p = last().present;
      fs.rmSync(path.join(root, "dashboard/state/c1.json"));
      return p;
    };
    expect(run('Aria sighs. "Bram is late. Bram is always late."')).toEqual(["Aria"]);
    expect(run("<plan>Bram may come. Bram has the key.</plan>Aria sighs.")).toEqual(["Aria"]);
    expect(run("Aria sighs. Bram sits down. Bram pours ale.")).toEqual(["Aria", "Bram"]);
  });
});
