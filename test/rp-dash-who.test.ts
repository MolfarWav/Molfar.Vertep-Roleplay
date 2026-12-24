/**
 * #699: the insert finds people by who they are, not by the letters. The other alphabet, a form of the name, a joined or renamed card
 * mean the same person; a common word that looks like a name does not; a part of the preset is not the player's line; and a group
 * member who is not in the scene speaks from their own state, never from somebody else's.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-who-"));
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

/** A narrator card with these people in the scene; the player's line is in no file yet. */
const narrator = (people: string[]) => {
  fs.mkdirSync(path.join(root, "characters/tale"), { recursive: true });
  fs.writeFileSync(path.join(root, "characters/tale/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "The Harbor Tale", description: "A narrator for a port town.", extensions: { molfar_card_type: "narrator" } }));
  writeChat("n", [U("m1", "Hello."), { ...A("m2", "The inn is full."), name: "The Harbor Tale" }], { characterId: "tale" });
  const mock = mockHost([reply({ present: people, learned: people.map((who) => ({ who, text: "The user met " + who, how: "saw" })) })]);
  update(mock, "n");
  return mock;
};
const focusOf = (m: ReturnType<typeof mockHost>, text: string) => insert(m, { userText: text, fresh: true }, "n").focus as string[];

describe("whom the player speaks to", () => {
  const cases: [string, string[], string[]][] = [
    ["Аня, що ти про мене знаєш?", ["Anya", "Bram"], ["Anya"]],
    ["Я питаю Аню про ключ.", ["Anya", "Bram"], ["Anya"]],
    ["Говорю з Анею.", ["Anya", "Bram"], ["Anya"]],
    ["Катерино, йди сюди!", ["Kateryna", "Bram"], ["Kateryna"]],
    ["Даю Арії води.", ["Aria", "Bram"], ["Aria"]],
    ["Anya, what do you know?", ["Аня", "Bram"], ["Аня"]],
    ["Підходжу до Марка.", ["Марк", "Bram"], ["Марк"]],
    ["Марку, стій!", ["Марк", "Bram"], ["Марк"]],
    ["Bram's cup is empty.", ["Anya", "Bram"], ["Bram"]],
    ["Will, wait for me!", ["Will", "Anya"], ["Will"]],
    ["I turn to Will and nod.", ["Will", "Anya"], ["Will"]],
    ["I look at Rose.", ["Rose", "Anya"], ["Rose"]],
    ["аня, привіт", ["Anya", "Bram"], ["Anya"]],
    ["hey bram, sit down", ["Anya", "Bram"], ["Bram"]],
    // not a name
    ["Any idea? An old man waits.", ["Anna", "Bram"], []],
    ["Ані звуку.", ["Anya", "Bram"], []],
    ["I will go with you.", ["Will", "Anya"], []],
    ["Will you come?", ["Will", "Anya"], []],
    ["He rose and left.", ["Rose", "Anya"], []],
    ["Він марно чекав.", ["Марк", "Anya"], []],
    ["I may stay. The mark is gone.", ["May", "Mark"], []],
    ["Він пішов.", ["Vin", "Anya"], []],
    ["I ride on in silence.", ["Medli", "Garrett"], []],
  ];
  for (const [text, people, want] of cases) it(`${text} (${people.join(", ")})`, () => expect(focusOf(narrator(people), text)).toEqual(want));

  it("the person found gets their full block with the notes", () => {
    const got = insert(narrator(["Anya", "Bram"]), { userText: "Аня, що ти про мене знаєш?", fresh: true }, "n").text as string;
    expect(got).toContain("[How Anya is right now:");
    expect(got).toContain("The user met Anya");
    expect(got).not.toContain("The user met Bram");
  });

  it("a part of the preset after the history is not the player's line", () => {
    const mock = narrator(["Anya", "Bram"]);
    const messages = [{ role: "system", content: "card" }, { role: "user", content: "Anya, sit with me." }, { role: "user", content: "Write the reply now. Bram is a fine name for a dog." }];
    const text = (turn: Record<string, unknown>) =>
      (P.llmRequest({ key: "reply", turn, request: { sessionId: "n", messages } }, mock.host) as any).messages.map((x: any) => x.content).find((c: string) => c.startsWith("[Background, the scene:")) as string;
    expect(text({ op: "send", userText: "Anya, sit with me." })).toContain("[How Anya is right now:");
    expect(text({ op: "send", userText: "Anya, sit with me." })).not.toContain("[How Bram");
    // a swipe carries no new line: the last one in the chat file counts
    writeChat("n", [U("m1", "Hello."), { ...A("m2", "The inn is full."), name: "The Harbor Tale" }, U("m3", "Anya, sit with me."), { ...A("m4", "She sits."), name: "The Harbor Tale" }], { characterId: "tale" });
    expect(text({ op: "swipe", targetId: "m4", userText: "" })).toContain("[How Anya is right now:");
  });
});

describe("a group member who is not in the scene", () => {
  const group = () => {
    fs.mkdirSync(path.join(root, "groups"), { recursive: true });
    fs.mkdirSync(path.join(root, "characters/bram"), { recursive: true });
    fs.writeFileSync(path.join(root, "characters/bram/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "Bram" }));
    fs.writeFileSync(path.join(root, "groups/g1.json"), JSON.stringify({ id: "g1", name: "Tavern", memberIds: ["aria", "bram"] }));
    const meta = { characterId: "aria", groupId: "g1", characterIds: ["aria", "bram"] };
    writeChat("n", three(), meta);
    const mock = mockHost([
      reply({ present: ["Aria", "Bram"], chars: { Bram: { mood: "sour", outfit: "a leather apron" } }, events: [{ id: "threat", weight: "pivotal", from: "user", to: "Bram" }], learned: [{ who: "Bram", text: "The user owes money", how: "saw" }] }),
      reply({ present: ["Aria"], struck: ["Bram"], chars: { Aria: { mood: "in love", goal: "to kiss You" } } }),
    ]);
    update(mock, "n");
    writeChat("n", [...three(), { ...A("m4", "The stairs creak. The room is quiet now."), name: "Aria" }], meta);
    update(mock, "n");
    return mock;
  };

  it("answers from their own last state, marked, and never from another's", () => {
    const got = insert(group(), { op: "send", speakerName: "Bram", userText: "Bram, wake up!", fresh: true }, "n");
    expect(got.focus).toEqual(["Bram"]);
    expect(got.text).toContain("[How Bram was when last in the scene (not in it now: the newest messages say why):");
    expect(got.text).toContain("The user owes money");
    expect(got.text).toContain("Last seen wearing: a leather apron.");
    expect(got.text).not.toContain("Mood: sour");
    expect(got.text).not.toContain("[How Aria");
    expect(got.text).not.toContain("to kiss You");
    expect(got.text).not.toContain("clothing is not described yet");
  });
});

describe("one person under two names", () => {
  const card = (name: string) => fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name }));

  it("a card renamed in the middle of a chat keeps its relationship", () => {
    writeChat("c1", three());
    const mock = mockHost([reply({ present: ["Aria"], events: [{ id: "threat", weight: "pivotal", from: "user", to: "Aria" }], learned: [{ who: "Aria", text: "The user limps", how: "saw" }] }), reply({ present: ["Selene"] })]);
    update(mock, "c1");
    card("Selene");
    const got = insert(mock, { speakerName: "Selene" });
    expect(got.focus).toEqual(["Aria"]);
    expect(got.text).toContain("[How Aria (Selene) is right now:");
    expect(got.text).toContain("The user limps");
    // the next reading takes the new name for the same person
    writeChat("c1", [...three(), { ...A("m4", "Selene nods."), name: "Selene" }]);
    update(mock, "c1");
    const st = readStateFile("c1");
    expect(Object.keys(st.snapshots["m4#0"].chars)).toEqual(["Aria"]);
    expect(st.snapshots["m4#0"].chars.Aria.stats.trust).toBeLessThan(0);
  });

  it("a person joined into another name is still the card that speaks", () => {
    writeChat("c1", three());
    const mock = mockHost([reply({ present: ["Aria", "Rhea"], learned: [{ who: "Aria", text: "The user limps", how: "saw" }] })]);
    update(mock, "c1");
    const res = drive(mock, { method: "POST", path: "/dashboard/notes", body: { chatId: "c1", op: "merge-character", from: "Aria", into: "Rhea" } });
    expect(res.json.error).toBeUndefined();
    const got = insert(mock, { speakerName: "Aria" });
    expect(got.focus).toEqual(["Rhea"]);
    expect(got.text).toContain("[How Rhea (Aria) is right now:");
    expect(got.text).toContain("The user limps");
  });

  it("the prompt and the Dashboard take the persona's name as it is now", () => {
    fs.mkdirSync(path.join(root, "personas"), { recursive: true });
    fs.writeFileSync(path.join(root, "personas/p1.json"), JSON.stringify({ id: "p1", name: "Taras" }));
    writeChat("c1", three(), { personaId: "p1", userName: "Old Name" });
    const mock = mockHost([reply({ present: ["Aria"] })]);
    update(mock, "c1");
    expect(insert(mock).text).toContain("Toward Taras:");
  });
});

describe("the player holds the scene (Direction's lock, #701)", () => {
  it("the scene line names the locked members, not the last reading's people", () => {
    fs.mkdirSync(path.join(root, "characters/bram"), { recursive: true });
    fs.writeFileSync(path.join(root, "characters/bram/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "Bram" }));
    fs.mkdirSync(path.join(root, "groups"), { recursive: true });
    fs.mkdirSync(path.join(root, "direction/state"), { recursive: true });
    fs.writeFileSync(path.join(root, "groups/g1.json"), JSON.stringify({ id: "g1", memberIds: ["aria", "bram"] }));
    writeChat("c1", [U("m1", "Hello."), A("m2", "We sit.")], { characterId: "aria", groupId: "g1", characterIds: ["aria", "bram"] });
    const mock = mockHost([reply({ present: ["Aria", "Bram"], chars: { Bram: { mood: "bored", at: "by the stove" } } })]);
    update(mock, "c1");
    expect(insert(mock, { speakerName: "Aria" }).text).toMatch(/Present: [^\n]*Bram/);
    fs.writeFileSync(path.join(root, "direction/state/c1.json"), JSON.stringify({ on: false, lock: { ids: ["aria"] } }));
    const text = insert(mock, { speakerName: "Aria" }).text as string;
    expect(text).toMatch(/Present: [^\n]*Aria/);
    expect(text).not.toMatch(/Present: [^\n]*Bram/);
    expect(text).not.toContain("by the stove");
    fs.writeFileSync(path.join(root, "direction/state/c1.json"), JSON.stringify({ on: true, lock: null }));
    expect(insert(mock, { speakerName: "Aria" }).text).toMatch(/Present: [^\n]*Bram/);
  });
});

it("an enemy who has come to trust and love is no longer told as an enemy (#701)", () => {
  const stats = { trust: 0, comfort: 0, attraction: 0, respect: 45, affection: 0 };
  expect(P.constellationOf(stats, "hostile").id).toBe("grudging_respect");
  expect(P.constellationOf({ ...stats, trust: 60, comfort: 50, attraction: 65, affection: 70 }, "hostile").id).toBe("passion");
});

it("with the roles merged, a part of the preset joined to the player's line does not move the clock (#702)", () => {
  writeChat("c1", [U("m1", "Hello."), A("m2", "We sit.")]);
  const mock = mockHost([reply({ present: ["Aria"], time: "18:00", minutes: 5 })]);
  update(mock, "c1");
  const ask = (shape: object | undefined, content: string) => {
    const out = P.llmRequest({ key: "reply", turn: { op: "send", chatId: "c1" }, request: { sessionId: "c1", messages: [{ role: "assistant", content: "We sit." }, { role: "user", content }], ...(shape ? { shape } : {}) } }, mock.host);
    return (out.messages as { content: string }[]).find((m) => m.content.includes("the scene"))!.content;
  };
  const both = "I nod.\n\nThree days later is a cliche.";
  expect(ask({ mode: "strict", user: "I nod." }, both)).toBe(ask(undefined, "I nod."));
  expect(ask({ mode: "strict", user: "Three days later I nod." }, both)).not.toBe(ask(undefined, "I nod."));
});
