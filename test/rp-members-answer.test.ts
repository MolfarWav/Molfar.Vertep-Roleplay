/**
 * Members answer each other: who a reply speaks to is read by code, an empty send picks that member more often, and with the
 * group's setting on they answer at once, within the turn's budget.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const E = (await import(new URL("../plugins/engine/plugin.js", import.meta.url).href)) as {
  handleRoute: Function; replyAddress: Function; speechParts: Function; groupTurnPick: Function; groupTurnPlan: Function; answerNext: Function; lastMarks: Function;
};
(globalThis as { location?: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://localhost" };
const { chatGroupSettings, mergeChatTurns, engineMessageToUI } = await import("../src/lib/engine");

const M = [
  { id: "anna", name: "Anna" }, { id: "bob", name: "Bob" }, { id: "hana", name: "Hana Morimoto" },
  { id: "andrii", name: "Андрій Коваль" }, { id: "oleg", name: "Олег" }, { id: "maria", name: "Марія" },
];
const to = (text: string, by: string) => E.replyAddress(text, M, by, "Kai").to as string;

describe("who a reply speaks to", () => {
  const cases: [string, string, string, string][] = [
    ["a name opens the sentence", '"Bob, where were you?" Anna asks.', "anna", "bob"],
    ["a name after a comma", 'Anna looks up. "Where were you, Bob?"', "anna", "bob"],
    ["one word", '"Bob?"', "anna", "bob"],
    ["a greeting before it", '"Hey Bob, sit down."', "anna", "bob"],
    ["a kind word before it", '"Oh, my dear Hana, no."', "bob", "hana"],
    ["a full name is one address", '"Hana Morimoto, stand up!"', "anna", "hana"],
    ["talking about someone is not", '"I saw Bob yesterday." She shrugs.', "anna", ""],
    ["a question about someone is not", '"Where is Bob?"', "anna", ""],
    ["a list is not", '"I saw Hana, Bob, and Carl there."', "anna", ""],
    ["a name in the narration is not", "Anna looks at Bob and says nothing.", "anna", ""],
    ["the last one addressed counts", '"Kai, sit. Bob, what do you want?"', "anna", "bob"],
    ["the player addressed last: nobody", '"Bob, sit. Kai, what do you want?"', "anna", ""],
    ["she turns to the player", '"Hey Bob, sit." She turns to you. "And you, why did you come?"', "anna", ""],
    ["she turns to the player by name", '"Hey Bob, sit." She turns to Kai. "Why did you come?"', "anna", ""],
    ["the reply already voiced the answer", '"Where were you, Bob?" Bob shrugs. "In the kitchen."', "anna", ""],
    ["a dialogue with dashes, a Latin name in a Slavic case", "— Бобе, де ти був? — спитала Анна. — Відповідай.", "anna", "bob"],
    ["guillemets", "«Де ти була, Анно?» — буркнув він.", "bob", "anna"],
    ["a Cyrillic name in its vocative", '"Андрію, ходи сюди"', "bob", "andrii"],
    ["г turns into ж", '"Слухай, Олеже, досить."', "bob", "oleg"],
    ["a name on -ія", '"Маріє, ти чуєш?"', "bob", "maria"],
    ["a mention in another case", '"Я бачила Андрія в саду."', "bob", ""],
    ["turning to the player in Ukrainian", '"Не чіпай її, Бобе." Вона дивиться на тебе.', "anna", ""],
    ["no quotes: what is not an action is said", "*She sighs.* Bob, are you serious? *She folds her arms.*", "anna", "bob"],
    ["coloured dialogue", '<font color="#fff">"Bob, stop."</font>', "anna", "bob"],
    ["a word that opens a sentence is not a name", '"Він пішов." Вона мовчить.', "bob", ""],
  ];
  for (const [what, text, by, want] of cases) it(what, () => expect(to(text, by)).toBe(want));

  it("a family name two members share names nobody; the speaker is never addressed", () => {
    const pair = [{ id: "a", name: "Anna Stone" }, { id: "b", name: "Bob Stone" }];
    expect(E.replyAddress('"Stone, come here."', pair, "x", "Kai").to).toBe("");
    expect(E.replyAddress('"Anna, think," she tells herself.', pair, "a", "Kai").to).toBe("");
  });
  it("marks tell an address from a mention", () => {
    const { marks } = E.replyAddress('"Bob, did you see Hana?"', M, "anna", "Kai");
    expect([marks.get("bob"), marks.get("hana"), marks.get("anna")]).toEqual(["direct", "named", undefined]);
  });
  it("empty and broken text is nobody", () => {
    for (const t of ["", null, undefined, '"', "***", "«Бобе"]) expect(E.replyAddress(t, M, "anna", "Kai").to).toBe("");
  });
});

describe("the player names who answers", () => {
  const g = { mode: "natural", generationMode: "swap", memberIds: ["anna", "bob", "hana"] };
  it("the member who just spoke answers when named; unnamed, they still skip a turn", () => {
    expect(E.groupTurnPick(g, M, "bob", "Bob, sit down.", null)).toMatchObject({ plan: [{ id: "bob" }], why: "named" });
    for (let i = 0; i < 60; i++) expect(E.groupTurnPlan(g, M, "bob", "Sit down.")[0].id).not.toBe("bob");
  });
});

describe("an empty send", () => {
  const three = ["anna", "bob", "hana"].map((id) => ({ ...M.find((m) => m.id === id)!, card: { extensions: { talkativeness: 0.6 } } }));
  const g = { mode: "natural", generationMode: "swap", memberIds: ["anna", "bob", "hana"], allowSelfResponses: true };
  const share = (text: string, marks: unknown) => {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let n = 0;
    for (let i = 0; i < 3000; i++) if (E.groupTurnPlan(g, three, null, text, rnd, null, null, marks)[0].id === "bob") n++;
    return n / 3000;
  };
  it("the one spoken to is picked more often, not always; a mention weighs less", () => {
    expect(share("", null)).toBeCloseTo(1 / 3, 1);
    expect(share("", new Map([["bob", "direct"]]))).toBeCloseTo(6 / 8, 1);
    expect(share("", new Map([["bob", "named"]]))).toBeCloseTo(2 / 4, 1);
  });
  it("the player's own words decide, not the reply before them", () => {
    expect(share("I shrug.", new Map([["bob", "direct"]]))).toBeCloseTo(1 / 3, 1);
    expect(E.lastMarks([{ role: "char", charId: "anna", text: '"Bob?"' }, { role: "user", text: "Hm." }], three, "Kai")).toBe(null);
    expect(E.lastMarks([{ role: "char", charId: "anna", text: '"Bob?"' }], three, "Kai").get("bob")).toBe("direct");
    expect(E.lastMarks([], three, "Kai")).toBe(null);
  });
  it("the pick says why and how likely it was", () => {
    const pick = E.groupTurnPick(g, three, null, "", null, null, null, new Map([["bob", "direct"]]));
    expect(pick).toMatchObject({ why: "direct", share: 75 });
    expect(E.groupTurnPick(g, three, null, "Hana?", null, null, null, null).why).toBe("named");
    expect(E.groupTurnPick(g, three, null, "", null, null, null, null).why).toBe("chance");
    expect(E.groupTurnPick({ ...g, mode: "list" }, three, null, "", null, null, null, null).why).toBe("order");
  });
});

describe("who answers at once", () => {
  const g = { mode: "natural", generationMode: "swap", memberIds: ["anna", "bob"], answerBack: 1 };
  const bob = { to: "bob" };
  it("only with the setting on, within its budget", () => {
    expect(E.answerNext(g, M, bob, "anna", 0, null)).toBe("bob");
    expect(E.answerNext(g, M, bob, "anna", 1, null)).toBe("");
    expect(E.answerNext({ ...g, answerBack: 2 }, M, bob, "anna", 1, null)).toBe("bob");
    expect(E.answerNext({ ...g, answerBack: 9 }, M, bob, "anna", 2, null)).toBe("");
    expect(E.answerNext({ ...g, answerBack: undefined }, M, bob, "anna", 0, null)).toBe("");
  });
  it("not in a narrator, ordered or manual group", () => {
    for (const x of [{ generationMode: "narrator" }, { mode: "list" }, { mode: "manual" }]) expect(E.answerNext({ ...g, ...x }, M, bob, "anna", 0, null)).toBe("");
  });
  it("not a muted member, one who left the scene, or one who is not in the group", () => {
    expect(E.answerNext({ ...g, mutedIds: ["bob"] }, M, bob, "anna", 0, null)).toBe("");
    expect(E.answerNext(g, M, bob, "anna", 0, { present: new Set(["anna"]) })).toBe("");
    expect(E.answerNext(g, M, bob, "anna", 0, { present: new Set(["anna", "bob"]) })).toBe("bob");
    expect(E.answerNext(g, M, { to: "hana" }, "anna", 0, null)).toBe("");
  });
});

describe("the setting", () => {
  const g = { name: "g", memberIds: [], answerBack: 1 as const };
  it("the group's default, the chat's own, dropped when equal", () => {
    expect(chatGroupSettings({ name: "g", memberIds: [] }).answerBack).toBe(0);
    expect(chatGroupSettings(g).answerBack).toBe(1);
    expect(chatGroupSettings(g, { answerBack: 0 }).answerBack).toBe(0);
    expect(mergeChatTurns(g, undefined, { answerBack: 2 })).toEqual({ answerBack: 2 });
    expect(mergeChatTurns(g, { answerBack: 2 }, { answerBack: 1 })).toBeUndefined();
  });
});

describe("a turn through the routes", () => {
  let root: string;
  const requests: { stream?: { name?: string } }[] = [];
  const host = {
    fs: {
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, content: string) => { const full = path.resolve(root, rel); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, content, "utf8"); },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: (_k: string, r: never) => void requests.push(r), results: {} as Record<string, unknown>, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    zip: { entries: () => { throw new Error("no zip"); }, list: () => 0 },
    log: () => {},
  };
  beforeEach(() => {
    requests.length = 0;
    root = fs.mkdtempSync(path.join(os.tmpdir(), "answer-"));
    for (const d of ["characters", "personas", "presets", "regex", "groups", "lorebooks", "chats"]) fs.mkdirSync(path.join(root, d), { recursive: true });
    fs.writeFileSync(path.join(root, "presets", "default.json"), JSON.stringify({ id: "default", name: "Default", prompts: [], prompt_order: [] }));
    for (const [id, name] of [["aria", "Aria"], ["bo", "Bo"], ["cy", "Cy"]] as const) {
      fs.mkdirSync(path.join(root, "characters", id), { recursive: true });
      fs.writeFileSync(path.join(root, "characters", id, "card.json"), JSON.stringify({ spec: "chara_card_v2", name, description: "x", first_mes: "Hi." }));
    }
    fs.writeFileSync(path.join(root, "personas", "you.json"), JSON.stringify({ id: "you", name: "Kai", description: "" }));
    fs.writeFileSync(path.join(root, "settings.json"), JSON.stringify({ model: null, personaId: "you" }));
  });
  afterEach(() => { host.llm.results = {}; try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ } });
  const call = (method: string, p: string, body?: unknown, stash?: unknown) => E.handleRoute({ method, path: p, query: {}, body, ...(stash ? { stash } : {}) }, host) as { json: any; stash?: unknown };
  /** One reply the way the engine runs it: the request, then the model's words. */
  const turn = (id: string, op: string, body: Record<string, unknown>, reply: string) => {
    host.llm.results = {};
    const a = call("POST", `/chats/${id}/${op}`, body);
    host.llm.results = { reply: { text: reply, model: "m" } };
    const b = call("POST", `/chats/${id}/${op}`, body, a.stash);
    host.llm.results = {};
    return b.json;
  };
  const start = (g: Record<string, unknown>) => {
    fs.writeFileSync(path.join(root, "groups", "trio.json"), JSON.stringify({ id: "trio", name: "Trio", memberIds: ["aria", "bo", "cy"], mode: "natural", generationMode: "swap", mutedIds: [], ...g }));
    return call("POST", "/chats", { groupId: "trio" }).json.meta.id as string;
  };

  it("two follow-ups at most, each written by the one spoken to, and the stored reply says why", () => {
    const id = start({ answerBack: 2 });
    const one = turn(id, "send", { text: "Aria, go on." }, '"Bo, where were you?"');
    expect([one.reply.charId, one.queue, one.chain]).toEqual(["aria", ["bo"], 1]);
    expect(one.reply.extra.turn).toMatchObject({ why: "named" });
    const two = turn(id, "next", { charId: one.queue[0], chain: one.chain }, '"At the docks, Aria."');
    expect([two.reply.charId, two.queue, two.chain]).toEqual(["bo", ["aria"], 2]);
    expect(two.reply.extra.turn).toEqual({ why: "answer", by: "Aria" });
    const three = turn(id, "next", { charId: "aria", chain: two.chain }, '"Bo, that is a lie."');
    expect(three.queue).toBeUndefined();
    expect(engineMessageToUI(three.reply).turn).toEqual({ why: "answer", by: "Bo" });
  });

  it("off by default: nobody answers by themselves", () => {
    const id = start({});
    expect(turn(id, "send", { text: "Aria, go on." }, '"Bo, where were you?"').queue).toBeUndefined();
  });

  it("the player named two: both speak first, only the last one's words can start an answer", () => {
    const id = start({ answerBack: 1 });
    const one = turn(id, "send", { text: "Aria and Bo, talk." }, '"Cy, help me."');
    expect([one.queue, one.chain]).toEqual([["bo"], undefined]);
    expect(turn(id, "next", { charId: "bo", more: true }, '"Cy, wait."').queue).toBeUndefined();
    expect(turn(id, "next", { charId: "bo" }, '"Cy, wait."').queue).toEqual(["cy"]);
  });

  it("an empty send after a question goes to the one asked more often, and says so", () => {
    const id = start({});
    turn(id, "send", { text: "Aria?" }, '"Bo, where were you?"');
    const roll = Math.random;
    Math.random = () => 0.5;
    try {
      const r = turn(id, "send", { text: "", allowEmpty: true }, '"Out."');
      expect(r.reply.charId).toBe("bo");
      expect(r.reply.extra.turn).toMatchObject({ why: "direct", by: "Aria" });
      expect(r.reply.extra.turn.share).toBeGreaterThan(70);
    } finally { Math.random = roll; }
  });

  it("a chat's own value is kept and cleaned", () => {
    const id = start({ answerBack: 2 });
    call("PATCH", `/chats/${id}`, { turns: { answerBack: 0 } });
    expect(turn(id, "send", { text: "Aria, go on." }, '"Bo, where were you?"').queue).toBeUndefined();
    call("PATCH", `/chats/${id}`, { turns: { answerBack: 7 } });
    expect(JSON.parse(fs.readFileSync(path.join(root, "chats", `${id}.meta.json`), "utf8")).turns).toEqual({ answerBack: 2 });
  });
});
