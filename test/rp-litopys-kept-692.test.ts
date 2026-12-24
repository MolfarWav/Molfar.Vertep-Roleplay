/**
 * #692: what the record lost while it was being written: a fact that denies an old one or changes its number was dropped as its
 * duplicate, a merge lost its search words and its secrecy, the chapter worker saw only the newest facts, a name given as a plain
 * string made everyone in the scene a knower, and one unreadable answer ended a Consolidate run.
 */
import { beforeEach, describe, expect, it } from "bun:test";
import { L, chapterReply, mockHost, readJson, story, tick, useRoot, writeChat, writeDash, writeJson } from "./rp-memory-m2-kit";

useRoot();
beforeEach(() => writeJson("litopys/config.json", { arcMode: "off", proposals: "ask" }));

const work = { scene: { from: "m1", to: "m6", fromIdx: 0, toIdx: 5, count: 6, kind: "scene", label: "" }, replaces: null };
const ln = () => L.activeLine(story(10));
const fact = (id: string, text: string, over: Record<string, unknown> = {}) => ({ id, text, subject: "Aria", knownBy: "all", type: "event", weight: "everyday", pinned: false, status: "active", src: { from: null, to: null }, origin: "chapter", at: 1, updatedAt: 1, ...over });
const record = (facts: any[], over: Record<string, unknown> = {}) => ({ ...L.emptyChat("c1"), migrated: true, facts, counters: { chapter: 0, fact: 500, proposal: 0, arc: 0, habit: 0, turn: 0 }, ...over });
const apply = (st: any, facts: unknown[], ctx: Record<string, unknown> = {}) =>
  L.applyWorkerResult(st, work, L.parseWorkerReply(JSON.stringify({ chapter: { label: "L", text: "T" }, facts })), { now: 5, line: ln(), witnesses: ["Aria", "Bram", "Oren"], ...ctx });
const texts = (st: any) => st.facts.filter((f: any) => f.status === "active").map((f: any) => f.text);

const DENIED = [
  ["Aria has agreed to marry Bram.", "Aria has not agreed to marry Bram."],
  ["Bram owes the miller 300 crowns.", "Bram owes the miller 800 crowns."],
  ["Арія погодилася вийти заміж за Брама.", "Арія не погодилася вийти заміж за Брама."],
  ["Aria trusts the old captain of the harbour guard.", "Aria distrusts the old captain of the harbour guard."],
  ["Aria hid the letter from Bram and didn't regret it.", "Aria hid the letter from Bram and did regret it."],
  ["Aria must be at the northern gate in three days.", "Aria must be at the northern gate in seven days."],
];
const SWAPPED = [
  ["The gate of the northern fortress is open to travellers.", "The gate of the northern fortress is closed to travellers."],
  ["Aria promised to meet Bram at the old lighthouse by the harbour.", "Aria promised to meet Oren at the old lighthouse by the harbour."],
];
const REPEATED = [
  ["Aria waits for Bram at the old lighthouse by the sea.", "Aria waited for Bram at the old lighthouse by the sea."],
  ["The river thawed early this year.", "The river thawed early this year"],
  ["Reina paid 340,000 yen to the clinic.", "Reina paid 340 000 yen to the clinic."],
  ["Aria did not open the sealed letter from the abbey.", "Aria didn't open the sealed letter from the abbey."],
];

describe("a fact that says otherwise is no duplicate", () => {
  it("one that denies the old one, changes its number or puts another word in its place is written", () => {
    for (const [old, now] of [...DENIED, ...SWAPPED]) {
      expect(L.diceSimilarity(old, now)).toBeGreaterThanOrEqual(0.8);
      const st = record([fact("f1", old)]);
      apply(st, [{ op: "add", text: now, subject: "Aria", knownBy: "all" }]);
      expect(texts(st)).toEqual([old, now]);
    }
  });
  it("the same thing in nearly the same words is still left out", () => {
    for (const [old, now] of REPEATED) {
      expect(L.diceSimilarity(old, now)).toBeGreaterThanOrEqual(0.85);
      const st = record([fact("f1", old)]);
      apply(st, [{ op: "add", text: now, subject: "Aria", knownBy: "all" }]);
      expect(texts(st)).toEqual([old]);
      expect(st.worker.skips[0].why).toBe("dup");
    }
  });
  it("an update that denies the fact is proposed, one that only rewords it is not", () => {
    for (const [old, now, n] of [...[...DENIED, ...SWAPPED].map((x) => [...x, 1] as const), ...REPEATED.map((x) => [...x, 0] as const)] as [string, string, number][]) {
      const st = record([fact("f1", old)]);
      apply(st, [{ op: "update", id: "f1", text: now }]);
      expect(st.proposals.filter((p: any) => p.op === "rewrite")).toHaveLength(n);
    }
  });
  it("a Consolidate rewrite that denies a fact is a change; one that swaps a synonym only rewords", () => {
    expect(L.isNearCopy(DENIED[0][0], DENIED[0][1])).toBe(false);
    expect(L.isNearCopy(DENIED[1][0], DENIED[1][1])).toBe(false);
    expect(L.isNearCopy("Aria lives in the old lighthouse by the northern harbour.", "Aria dwells in the old lighthouse by the northern harbour.")).toBe(true);
  });
  it("a Dashboard note that denies a fact becomes a fact too", () => {
    const st = record([fact("f1", "Aria has agreed to marry Bram.")], { fromNotes: [] });
    const line = L.activeLine(story(6));
    const dash = { snapshots: { "m6#0": { turn: 50, present: ["Aria"] } }, notebook: { Aria: [{ id: "n1", text: "Aria has not agreed to marry Bram.", src: "m2#0", turn: 1, weight: "important" }] } };
    expect(L.moveNotes(mockHost().host.fs, "c1", st, dash, line, "You", 9)).toBe(1);
  });
});

describe("a merged fact keeps what its parts carried", () => {
  const parts = () => [
    fact("f1", "Aria stole the ledger.", { knownBy: ["Aria", "Oren"], secret: true, suspectedBy: ["Bram"], provenBy: ["Oren"], also: ["крадіжка", "theft", "book"] }),
    fact("f2", "Aria burned the ledger.", { knownBy: ["Aria", "Oren"], secret: true, suspectedBy: ["Bram"], also: ["вогонь", "arson"] }),
  ];
  const merge = { id: "p1", op: "merge", targets: ["f1", "f2"], text: "Aria stole and burned the ledger.", reason: "test", status: "pending", at: 1 };
  const risky = { ...L.DEFAULT_CONFIG, proposals: "risky" };

  it("the search words, the secret, who suspects it and who can prove it", () => {
    const st = record(parts(), { proposals: [{ ...merge }] });
    expect(L.applyRisky(st, risky, 9)).toBe(1);
    const got = st.facts.at(-1);
    expect(got).toMatchObject({ origin: "merge", secret: true, suspectedBy: ["Bram"], provenBy: ["Oren"] });
    // each part gives its words in turn
    expect(got.also.slice(0, 4)).toEqual(["крадіжка", "вогонь", "theft", "arson"]);
    expect(L.rankFacts([...Array.from({ length: 6 }, (_, i) => fact("x" + i, "Oren counts the sheep " + i)), got], "Що то була за крадіжка?", undefined, undefined, {})[0].id).toBe(got.id);
  });
  it("a secret merged with what everyone knows waits for the user, and is no secret after a yes", () => {
    const st = record([parts()[0], fact("f2", "The ledger burned.")], { proposals: [{ ...merge }] });
    expect(L.applyRisky(st, risky, 9)).toBe(0);
    expect(st.proposals[0].why).toBe("widens");
  });
  it("a merge that would let someone suspect more than before waits", () => {
    const [a, b] = parts();
    const st = record([a, { ...b, suspectedBy: ["Bram", "Cael"] }], { proposals: [{ ...merge }] });
    expect(L.applyRisky(st, risky, 9)).toBe(0);
    expect(st.proposals[0].why).toBe("widens");
  });
  it("merges made before get theirs back from the parts, once, and the user's own answer stays", () => {
    const [a, b] = parts().map((f) => ({ ...f, status: "retired" }));
    const old = { origin: "merge", merges: ["f1", "f2"], knownBy: ["Aria", "Oren"] };
    const st = record([a, b, fact("f3", merge.text, old), fact("f4", merge.text, { ...old, edited: true }), fact("f5", "Both again.", { ...old, merges: ["f3"] })]);
    expect(L.mendMerges(st)).toBe(true);
    expect(st.facts[2]).toMatchObject({ secret: true, suspectedBy: ["Bram"], text: merge.text });
    expect(st.facts[2].also).toContain("theft");
    expect(st.facts[3].secret).toBeUndefined();
    expect(st.facts[3].also).toContain("theft");
    expect(st.facts[4].also).toContain("theft");
    expect(L.mendMerges(st)).toBe(false);
  });
  it("a new version of a changed fact, and one that waits for a yes, keep the secret", () => {
    const secret = fact("f1", "Aria lost her left hand.", { type: "change", knownBy: ["Aria"], secret: true, suspectedBy: ["Bram"], also: ["каліцтво"] });
    const now = record([{ ...secret }]);
    apply(now, [{ op: "update", id: "f1", text: "Aria wears an iron hand." }]);
    expect(now.facts.at(-1)).toMatchObject({ supersedes: "f1", secret: true, suspectedBy: ["Bram"], also: ["каліцтво"] });
    const asked = record([{ ...secret }]);
    apply(asked, [{ op: "update", id: "f1", text: "Aria wears an iron hand." }, { op: "add", text: "Oren became the king's spy.", subject: "Oren", type: "change", knownBy: ["Oren"], secret: true, suspectedBy: ["Bram"] }], { riskyAdds: true });
    expect(asked.proposals.map((p: any) => p.facts[0])).toMatchObject([{ secret: true, suspectedBy: ["Bram"] }, { secret: true, suspectedBy: ["Bram"] }]);
  });
});

describe("who knows a new fact, however the model writes it", () => {
  const knowers = (over: Record<string, unknown>) => {
    const st = record([]);
    apply(st, [{ op: "add", text: "Aria hides a key under the altar.", subject: "Aria", ...over }]);
    return st.facts[0];
  };
  it("a plain string names people, not everyone in the scene", () => {
    expect(knowers({ knownBy: "Aria", secret: true })).toMatchObject({ knownBy: ["Aria"], secret: true });
    expect(knowers({ knownBy: "Aria, Bram" }).knownBy).toEqual(["Aria", "Bram"]);
    expect(knowers({ knownBy: "Aria and Bram" }).knownBy).toEqual(["Aria", "Bram"]);
    expect(knowers({ knownBy: "Арія та Брам" }).knownBy).toEqual(["Aria", "Арія", "Брам"]);
    expect(knowers({ knownBy: "nobody" }).knownBy).toEqual(["Aria"]);
    expect(knowers({ knownBy: ["Aria"], suspectedBy: "Bram" }).suspectedBy).toEqual(["Bram"]);
  });
  it("all, in any form, is still everyone; nothing at all is still the scene", () => {
    for (const v of ["all", "All", ["all"], "everyone"]) expect(knowers({ knownBy: v }).knownBy).toBe("all");
    expect(knowers({}).knownBy).toEqual(["Aria", "Bram", "Oren"]);
    expect(knowers({ knownBy: ["Aria", "all"], secret: true })).toMatchObject({ knownBy: ["Aria"], secret: true });
  });
  it("the same for someone who learns a known fact", () => {
    const st = record([fact("f1", "Aria hides a key.", { knownBy: ["Aria"] })]);
    apply(st, [{ op: "knows", id: "f1", knownBy: "Bram" }, { op: "knows", id: "f1", suspectedBy: "Oren" }, { op: "knows", id: "f1", knownBy: "all" }]);
    expect(st.facts[0]).toMatchObject({ knownBy: ["Aria", "Bram"], suspectedBy: ["Oren"] });
  });
});

describe("the facts the chapter worker reads", () => {
  const many = Array.from({ length: 80 }, (_, i) => fact("f" + (i + 10), `Aria counted barrel ${i} in the cellar.`, { updatedAt: 100 + i }));
  const shown = (facts: any[], msgs = story(10)) =>
    L.buildWorkerRequest(record(facts), work, L.activeLine(msgs), {}, { ...L.DEFAULT_CONFIG, ...L.DEFAULT_PROMPTS }, { userName: "You" }).messages[0].content.split("Known facts\n")[1].split("\n\n")[0].split("\n").map((s: string) => s.split(":")[0]);
  it("an old pinned fact, an old key one and an old one the scene speaks of are among them", () => {
    const msgs = story(10).map((m, i) => (i === 2 ? { ...m, text: "You ask her about the drowned lantern." } : m));
    const old = [fact("f1", "Aria swore an oath.", { pinned: true }), fact("f2", "Aria is the queen's heir.", { weight: "key" }), fact("f3", "Aria found a drowned lantern."), fact("f4", "Aria sneezed.")];
    const ids = shown([...old, ...many], msgs);
    expect(ids).toHaveLength(40);
    expect(ids).toEqual(expect.arrayContaining(["f1", "f2", "f3"]));
    expect(ids).not.toContain("f4");
    // the newest are still there, and still first
    expect(ids.slice(0, 5)).toEqual(["f89", "f88", "f87", "f86", "f85"]);
  });
  it("a hundred pinned facts do not push out the new ones", () => {
    const pinned = Array.from({ length: 100 }, (_, i) => fact("p" + i, `Aria's vow number ${i}.`, { pinned: true, updatedAt: 1 }));
    expect(shown([...pinned, ...many]).filter((id: string) => id.startsWith("f")).length).toBeGreaterThanOrEqual(10);
  });
});

describe("reading a Consolidate answer", () => {
  const ids = ["f1", "f2", "f3"];
  const op = { op: "merge", ids: ["f1", "f2"], text: "Both.", reason: "" };
  const want = [{ op: "merge", targets: ["f1", "f2"], text: "Both.", reason: "" }];
  it("takes a bare list, ops grouped by kind, one op alone, and what a cut answer finished", () => {
    for (const v of [[op], { merge: [{ ids: op.ids, text: op.text }] }, op, { operations: [op] }]) expect(L.parseConsolidateReply(JSON.stringify(v), ids)).toEqual(want);
    expect(L.parseConsolidateReply(`{"ops":[${JSON.stringify(op)},{"op":"rewrite","id":"f3","te`, ids)).toEqual(want);
    expect(L.parseConsolidateReply(`[${JSON.stringify(op)},{"op":"rewr`, ids)).toEqual(want);
  });
  it("an empty object means nothing to fix; prose is no answer", () => {
    expect(L.parseConsolidateReply("{}", ids)).toEqual([]);
    expect(L.parseConsolidateReply("Nothing needs fixing.", ids)).toBeNull();
    expect(L.parseConsolidateReply('{"chapter":"x"}', ids)).toBeNull();
  });

  const seed = () => {
    writeChat("c1", story(30));
    writeJson("litopys/chats/c1.json", record(Array.from({ length: 24 }, (_, i) => fact("f" + (i + 1), `Aria remembers detail ${i + 1}.`)), { rev: 1 }));
    expect(L.consolidateRoute(mockHost().host.fs, { chatId: "c1", op: "start" }).status).toBe(200);
  };
  it("an unreadable answer is asked for once more, and the run goes on", () => {
    seed();
    const m = mockHost();
    const sent = tick(m, ["", JSON.stringify({ ops: [{ op: "retire", id: "f2", reason: "twice" }] })]).requests;
    expect(sent).toHaveLength(2);
    expect(sent[0].key).not.toBe(sent[1].key);
    tick(m);
    const st = readJson("litopys/chats/c1.json");
    expect(st.consolidate).toMatchObject({ state: "done", proposed: 1 });
  });
  it("two unreadable answers in a row end it, and the last one is kept to look at", () => {
    seed();
    const m = mockHost();
    tick(m, ["", "I found nothing to fix."]);
    tick(m);
    const st = readJson("litopys/chats/c1.json");
    expect(st.consolidate).toMatchObject({ state: "failed", error: "empty or invalid reply", reply: "I found nothing to fix." });
  });
});

it("the whole way: a scene that takes a promise back leaves both facts, the later one last", () => {
  writeChat("c1", story(16));
  writeDash("c1", { m9: { scene: { new: true } } });
  writeJson("litopys/chats/c1.json", record([fact("f1", DENIED[0][0])], { counters: { chapter: 0, fact: 1, proposal: 0 } }));
  tick(mockHost(), [chapterReply("The refusal", "Aria took her word back.", [{ op: "add", text: DENIED[0][1], subject: "Aria", knownBy: "all" }])]);
  expect(texts(readJson("litopys/chats/c1.json"))).toEqual([DENIED[0][0], DENIED[0][1]]);
});

describe("what an independent review found", () => {
  it("the same people the other way round, a hedge and who did it to whom are news", () => {
    const pairs = [
      ["Oren owes Bram 300 crowns for the mill.", "Bram owes Oren 300 crowns for the mill."],
      ["Aria betrayed Bram at the northern gate of the abbey.", "Aria was betrayed by Bram at the northern gate of the abbey."],
      ["Aria killed the captain of the northern guard with a knife.", "Aria almost killed the captain of the northern guard with a knife."],
      ["\u041e\u0440\u0435\u043d \u0432\u0438\u043d\u0435\u043d \u0411\u0440\u0430\u043c\u0443 \u0433\u0440\u043e\u0448\u0456 \u0437\u0430 \u0441\u0442\u0430\u0440\u0438\u0439 \u043c\u043b\u0438\u043d.", "\u0411\u0440\u0430\u043c \u0432\u0438\u043d\u0435\u043d \u041e\u0440\u0435\u043d\u0443 \u0433\u0440\u043e\u0448\u0456 \u0437\u0430 \u0441\u0442\u0430\u0440\u0438\u0439 \u043c\u043b\u0438\u043d."],
    ];
    for (const [a, b] of pairs) expect([a, L.sameFact(a, b)]).toEqual([a, false]);
  });
  it("'all present' is the people of the scene, not a person of that name", () => {
    for (const s of ["all present", "everyone in the scene", "\u0443\u0441\u0456 \u043f\u0440\u0438\u0441\u0443\u0442\u043d\u0456"]) expect(L.toldTo(s)).toEqual([]);
    expect(L.toldTo("\u0432\u0441\u0456")).toBe("all");
    expect(L.toldTo("only Aria")).toEqual(["Aria"]);
    expect(L.toldTo("Aria (secretly)")).toEqual(["Aria"]);
  });
});
