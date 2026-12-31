// Meanwhile rumours (S3, Molfar.Vertep#449 round 2): who may tell whom, the rolls of a pass (spread, twist, birth, truth,
// fade), the texts the model writes, rollback by a swipe, what the panel may show, and one pass end to end on a fake host.
import { describe, expect, it } from "bun:test";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";

/** Dice that give these numbers (0-99) in turn, then 99 (a miss). */
const dice = (...ns: number[]) => {
  const q = [...ns];
  return () => ((q.length ? q.shift()! : 99) + 0.5) / 100;
};

const index = mw.registryIndex([
  { id: "user", kind: "person", name: "Mira" },
  { id: "p1", kind: "person", name: "Ada", aliases: [{ text: "Adelina" }] },
  { id: "p2", kind: "person", name: "Bram" },
  { id: "p3", kind: "person", name: "Cora" },
  { id: "p4", kind: "person", name: "Dov" },
  { id: "p9", kind: "person", name: "Old Ada", merged: "p1" },
]);
const nameOf = (id: string) => index.resolve(id)?.name ?? id;

const rumour = (more: Record<string, unknown> = {}) =>
  mw.cleanRumour({
    id: "r1",
    about: "m1",
    aboutText: "Ada hides the ledger.",
    visibility: "local",
    subject: "p1",
    carriers: [{ who: "p1", from: "", text: "They say Ada hid something at the chapel.", truth: "true", key: "k1", at: 1 }],
    ...more,
  });

describe("ties and candidates", () => {
  it("ties people seen together, never the player", () => {
    const ties = mw.tiesOf([["p1", "p2", "user"], ["p2", "p3"]]);
    expect([...ties.get("p2")!].sort()).toEqual(["p1", "p3"]);
    expect(ties.has("user")).toBe(false);
    expect(ties.get("p1")!.has("user")).toBe(false);
  });

  it("takes Litopys facts known to a few, by registry name or alias", () => {
    const facts = [
      { id: "f1", status: "active", text: "Adelina owes Bram money.", knownBy: ["Adelina", "Bram"], subject: "Ada", secret: true },
      { id: "f2", status: "active", text: "The mill burned.", knownBy: "all" },
      { id: "f3", status: "active", text: "Mira lied.", knownBy: ["Mira"] },
      { id: "f4", status: "retired", text: "Old.", knownBy: ["Ada"] },
      { id: "mw:m1", status: "active", text: "Off screen.", knownBy: ["Ada"], origin: "meanwhile" },
    ];
    expect(mw.factCandidates(facts, index)).toEqual([{ id: "f1", text: "Adelina owes Bram money.", knowers: ["p1", "p2"], visibility: "secret", subject: "p1" }]);
  });
});

describe("the rolls of a pass", () => {
  const ties = mw.tiesOf([["p1", "p2"], ["p2", "p3"]]);

  it("spreads on a roll under the chance, to a tie who has not heard it, and rolls a twist", () => {
    // spread 10 < 45 (local) -> hit; pick index (0.5 -> only p2); twist 50 >= 30 -> plain
    const plan = mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, present: new Set(), random: dice(10, 0, 50) });
    expect(plan.hops).toEqual([{ rumour: "r1", from: "p1", to: "p2", twist: false, text: "They say Ada hid something at the chapel.", truth: "true" }]);
    expect(plan.rolls.map((r: any) => [r.kind, r.got, r.hit])).toEqual([["spread", 10, true], ["twist", 50, false]]);
  });

  it("misses over the chance; a secret spreads less than a public one", () => {
    expect(mw.planRumours({ rumours: [rumour({ visibility: "secret" })], events: [], facts: [], ties, present: new Set(), random: dice(30) }).hops).toEqual([]);
    expect(mw.planRumours({ rumours: [rumour({ visibility: "public" })], events: [], facts: [], ties, present: new Set(), random: dice(30, 0, 99) }).hops.length).toBe(1);
  });

  it("a carrier in the scene does not spread, and nobody in the scene hears it", () => {
    const busy = mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, present: new Set(["p1"]), random: dice(0) });
    expect(busy.hops).toEqual([]);
    const shut = mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, present: new Set(["p2"]), random: dice(0) });
    expect(shut.hops).toEqual([]);
    // nobody is left to tell: there is nothing to roll for
    expect(shut.rolls).toEqual([]);
  });

  it("fades a rumour that went nowhere for a while", () => {
    const plan = mw.planRumours({ rumours: [rumour({ quiet: mw.FADE_AFTER - 1 })], events: [], facts: [], ties, present: new Set(), random: dice(99) });
    expect(plan.fades).toEqual(["r1"]);
  });

  it("is born from an event with a teller out of the scene, its truth rolled", () => {
    const events = [{ id: "m2", status: "active", who: ["p3"], witnesses: ["p4"], what: "Cora sells the boat.", visibility: "local" }];
    // birth 20 < 35; candidate index 0; teller: p3 or p4 (0.5 -> p4); truth 60 -> twisted (55..85)
    const plan = mw.planRumours({ rumours: [], events, facts: [], ties, present: new Set(), random: dice(20, 0, 50, 60) });
    expect(plan.birth).toEqual({ about: "m2", aboutText: "Cora sells the boat.", visibility: "local", subject: "p3", source: "p4", truth: "twisted" });
    expect(plan.rolls.find((r: any) => r.kind === "truth")).toMatchObject({ got: 60, truth: "twisted" });
  });

  it("is never born about something already rumoured, or when everyone who knows is in the scene", () => {
    const events = [{ id: "m1", status: "active", who: ["p1"], witnesses: [], what: "Ada hides the ledger.", visibility: "local" }];
    expect(mw.planRumours({ rumours: [rumour()], events, facts: [], ties: new Map(), present: new Set(), random: dice(0, 0, 0, 0) }).birth).toBeNull();
    const events2 = [{ id: "m2", status: "active", who: ["p3"], witnesses: [], what: "Cora sells the boat.", visibility: "public" }];
    const plan = mw.planRumours({ rumours: [], events: events2, facts: [], ties, present: new Set(["p3"]), random: dice(0) });
    expect(plan.birth).toBeNull();
    expect(plan.rolls).toEqual([]);
  });

  it("does nothing with the switch off", () => {
    expect(mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, present: new Set(), random: dice(0), on: false })).toEqual({ hops: [], tells: [], joins: [], birth: null, fades: [], rolls: [] });
  });
});

describe("the model's texts and the state", () => {
  const base = { rumours: [rumour()], nextRumour: 2 };

  it("asks only for the words a roll needs", () => {
    const plan = { hops: [{ rumour: "r1", from: "p1", to: "p2", twist: true, text: "They say Ada hid something.", truth: "true" }, { rumour: "r1", from: "p1", to: "p3", twist: false, text: "x", truth: "true" }], birth: { about: "m2", aboutText: "Cora sells the boat.", visibility: "local", subject: "p3", source: "p4", truth: "false" }, fades: [], rolls: [] };
    const text = mw.rumourTasks(plan, nameOf);
    expect(text).toContain("- new: about m2");
    expect(text).toContain("told by Dov");
    expect(text).toContain("FALSE");
    expect(text).toContain("- r1, to p2: Ada passes on");
    expect(text).not.toContain("to Cora");
    expect(mw.rumourTasks({ hops: [], birth: null, fades: [], rolls: [] }, nameOf)).toBe("");
  });

  it("reads the texts, dropping short ones and unknown ids", () => {
    const m = mw.rumourTexts([{ id: "new", text: "They say Cora sold the boat to pay a debt." }, { id: "r1", text: "short" }, { id: "x9", text: "A text long enough to keep here." }, null]);
    expect([...m.keys()]).toEqual(["new"]);
    expect(mw.parseRumours('{"events":[],"rumours":[{"id":"new","text":"hi there you all"}]}')).toEqual([{ id: "new", text: "hi there you all" }]);
    expect(mw.parseRumours('{"events":[]}')).toEqual([]);
  });

  it("a plain hop passes the teller's words; a twist without its words is left out and said", () => {
    const plan = { hops: [{ rumour: "r1", from: "p1", to: "p2", twist: false, text: "They say Ada hid something at the chapel.", truth: "true" }, { rumour: "r1", from: "p1", to: "p3", twist: true, text: "x", truth: "true" }], birth: null, fades: [], rolls: [] };
    const out = mw.applyRumours(base, plan, new Map(), { key: "k2", at: 2 });
    const r = out.rumours[0];
    expect(r.carriers.map((c: any) => c.who)).toEqual(["p1", "p2"]);
    expect(r.carriers[1]).toMatchObject({ from: "p1", truth: "true", key: "k2" });
    expect(out.notes[0]).toContain("left out");
    expect(out.hops).toBe(1);
  });

  it("a twisted hop of a true rumour carries a garbled version", () => {
    const plan = { hops: [{ rumour: "r1", from: "p1", to: "p2", twist: true, text: "x", truth: "true" }], birth: null, fades: [], rolls: [] };
    const out = mw.applyRumours(base, plan, new Map([["r1", "They say Bram hid something at the mill."]]), { key: "k2", at: 2 });
    expect(out.rumours[0].carriers[1]).toMatchObject({ who: "p2", text: "They say Bram hid something at the mill.", truth: "twisted" });
  });

  it("a birth with its words becomes r<next>; without them nothing is born", () => {
    const plan = { hops: [], birth: { about: "m2", aboutText: "Cora sells the boat.", visibility: "public", subject: "p3", source: "p4", truth: "true" }, fades: [], rolls: [] };
    const born = mw.applyRumours(base, plan, new Map([["new", "I heard Cora sold her boat."]]), { key: "k2", at: 2 });
    expect(born.born).toMatchObject({ id: "r2", source: "p4", truth: "true", status: "active" });
    expect(born.nextRumour).toBe(3);
    const none = mw.applyRumours(base, plan, new Map(), { key: "k2", at: 2 });
    expect(none.born).toBeNull();
    expect(none.rumours.length).toBe(1);
  });

  it("counts quiet passes and fades the planned ones", () => {
    const out = mw.applyRumours(base, { hops: [], birth: null, fades: [], rolls: [] }, new Map(), { key: "k2", at: 2 });
    expect(out.rumours[0].quiet).toBe(1);
    const faded = mw.applyRumours(base, { hops: [], birth: null, fades: ["r1"], rolls: [] }, new Map(), { key: "k2", at: 2 });
    expect(faded.rumours[0].status).toBe("faded");
  });

  it("a swipe takes back a hop, and a rumour whose birth is gone", () => {
    const r = { ...rumour(), carriers: [...rumour()!.carriers, { who: "p2", from: "p1", text: "t", truth: "true", key: "k2", at: 2 }] };
    const kept = mw.reconcileRumours([r], new Set(["k1"]));
    expect(kept.changed).toBe(true);
    expect(kept.rumours[0].carriers.map((c: any) => c.who)).toEqual(["p1"]);
    expect(mw.reconcileRumours([r], new Set(["k2"])).rumours).toEqual([]);
    expect(mw.reconcileRumours([r], new Set(["k1", "k2"])).changed).toBe(false);
  });

  it("shows who it is about and how many heard it under Hints, the words and the truth under Everything", () => {
    const r = rumour()!;
    expect(mw.rumourView(r, "hints", nameOf)).toEqual({ id: "r1", status: "active", about: "Ada", aboutId: "m1", heard: 1 });
    expect(mw.rumourView(r, "all", nameOf)).toMatchObject({ text: "They say Ada hid something at the chapel.", truth: "true", source: "Ada", carriers: [{ who: "Ada", from: "" }] });
  });

  it("drops a broken stored rumour", () => {
    expect(mw.cleanRumour({ id: "r1", about: "m1", carriers: [] })).toBeNull();
    expect(mw.cleanRumour({ id: "x", about: "m1", carriers: [{ who: "p1", text: "t" }] })).toBeNull();
    expect(mw.cleanState({ rumours: [{ id: "r1" }, rumour()] }, "c1").rumours.length).toBe(1);
    expect(mw.cleanConfig({}).rumours).toBe(true);
    expect(mw.cleanConfig({ rumours: false }).rumours).toBe(false);
  });
});

// ---------- one pass end to end ----------

type Files = Record<string, string>;
const CHAT = "c1";
function makeFs(files: Files) {
  return {
    read: (p: string) => {
      if (!(p in files)) throw new Error("ENOENT " + p);
      return files[p];
    },
    write: (p: string, t: string) => void (files[p] = t),
    list: (d: string) => Object.keys(files).filter((p) => p.startsWith(d + "/")).map((p) => p.slice(d.length + 1)),
    remove: (p: string) => void delete files[p],
  };
}
const snap = (time: string, more: Record<string, unknown> = {}) => ({ clock: { day: 1, time, place: "the mill" }, present: ["Mira"], scene: { new: false }, ...more });
function world(): Files {
  const msgs = [1, 2, 3, 4].map((i) => JSON.stringify({ id: "m" + i, role: i % 2 ? "assistant" : "user", swipe: 0 })).join("\n");
  return {
    ["chats/" + CHAT + ".meta.json"]: JSON.stringify({ id: CHAT, model: "chat/model" }),
    ["chats/" + CHAT + ".jsonl"]: msgs,
    ["dashboard/state/" + CHAT + ".json"]: JSON.stringify({ personIds: { mira: "user" }, snapshots: { "m1#0": snap("10:00"), "m2#0": snap("10:10"), "m3#0": snap("10:20", { scene: { new: true } }), "m4#0": snap("10:30") } }),
    ["registry/" + CHAT + ".json"]: JSON.stringify({
      entities: [
        { id: "user", kind: "person", name: "Mira", src: "persona" },
        { id: "p1", kind: "person", name: "Ada", src: "card", card: "card-ada" },
        { id: "p2", kind: "person", name: "Bram", src: "card", card: "card-bram" },
      ],
    }),
    ["litopys/chats/" + CHAT + ".json"]: JSON.stringify({ facts: [{ id: "f1", status: "active", text: "Ada owes Bram money.", knownBy: ["Ada", "Bram"], subject: "Ada", secret: true }] }),
    "meanwhile/config.json": JSON.stringify({ enabled: true, spoilers: "all" }),
  };
}

describe("a pass with a rumour", () => {
  it("rolls first, asks for the words with the events, keeps the rumour and logs every roll", () => {
    const files = world();
    const asked: any[] = [];
    // birth 0 < 35; candidate 0 (f1); teller index 0 (p2: p1 is who it is about); truth 10 -> true
    const host: any = { fs: makeFs(files), llm: { results: {}, request: (key: string, req: any) => void asked.push({ key, req }) }, random: dice(0, 0, 0, 10) };
    let out = mw.handleRoute({ method: "POST", path: "/meanwhile/run", body: { chatId: CHAT, force: true } }, host);
    expect(out.__llmPending).toBe(true);
    expect(asked[0].req.messages[0].content).toContain("- new: about f1");
    host.llm.results = { meanwhile: { text: JSON.stringify({ events: [], rumours: [{ id: "new", text: "Word is Ada owes Bram a lot of money." }] }), model: "m/x" } };
    out = mw.handleRoute({ method: "POST", path: "/meanwhile/run", body: { chatId: CHAT, force: true }, stash: out.stash }, host);
    expect(out.json.ok).toBe(true);
    const saved = JSON.parse(files["meanwhile/state/" + CHAT + ".json"]!);
    expect(saved.rumours[0]).toMatchObject({ id: "r1", about: "f1", source: "p2", truth: "true", carriers: [{ who: "p2", key: "m4#0" }] });
    const st = mw.handleRoute({ method: "GET", path: "/meanwhile/state", query: { chatId: CHAT } }, host).json;
    expect(st.rumours[0]).toMatchObject({ id: "r1", about: "Ada", heard: 1, text: "Word is Ada owes Bram a lot of money." });
    expect(st.log[0].rumours.born).toBe("r1");
    expect(st.log[0].rumours.rolls.map((r: any) => r.kind)).toEqual(["birth", "truth"]);
  });

  it("hides the rumours under Nothing and takes them back with a swipe", () => {
    const files = world();
    files["meanwhile/state/" + CHAT + ".json"] = JSON.stringify({ v: 1, chatId: CHAT, events: [], rumours: [rumour({ about: "f1", carriers: [{ who: "p1", from: "", text: "They say Ada owes Bram.", truth: "true", key: "m4#0", at: 1 }] })], nextRumour: 2 });
    files["meanwhile/config.json"] = JSON.stringify({ enabled: true, spoilers: "none" });
    const host: any = { fs: makeFs(files), llm: { results: {}, request: () => {} } };
    expect(mw.handleRoute({ method: "GET", path: "/meanwhile/state", query: { chatId: CHAT } }, host).json.rumours).toEqual([]);
    // the reply the rumour was born after is swiped away
    files["chats/" + CHAT + ".jsonl"] = [1, 2, 3].map((i) => JSON.stringify({ id: "m" + i, role: i % 2 ? "assistant" : "user", swipe: 0 })).join("\n");
    mw.handleRoute({ method: "GET", path: "/meanwhile/state", query: { chatId: CHAT } }, host);
    expect(JSON.parse(files["meanwhile/state/" + CHAT + ".json"]!).rumours).toEqual([]);
  });
});

describe("spread by relation and talkativeness (#564)", () => {
  const ties = mw.tiesOf([["p1", "p2"], ["p1", "p3"]]);

  it("turns an edge and a soul into factors: warm and tied more, cold less, nothing known = 1", () => {
    expect(mw.tieFactor(null)).toBe(1);
    expect(mw.tieFactor({ feel: 50 })).toBe(1.5);
    expect(mw.tieFactor({ feel: 50, ties: [{ type: "friend" }] })).toBe(1.8);
    expect(mw.tieFactor({ feel: -100 })).toBe(0.4);
    expect(mw.talkFactor(undefined)).toBe(1);
    expect(mw.talkFactor(0)).toBe(0.5);
    expect(mw.talkFactor(100)).toBe(1.5);
  });

  it("a talkative teller close to someone passes it on where the base would not, and tells the closest more often", () => {
    // base 45 (local): a roll of 60 misses as before
    expect(mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, present: new Set(), random: dice(60, 0, 50) }).hops).toEqual([]);
    const tie = (a: string, b: string) => (a === "p1" && b === "p3" ? 1.8 : 1);
    const plan = mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, tie, talk: () => 1.2, present: new Set(), random: dice(60, 50, 50) });
    expect(plan.rolls[0]).toMatchObject({ kind: "spread", need: 95, got: 60, hit: true, base: 45, talk: 1.2, tie: 1.8 });
    // weights 1 (p2) and 1.8 (p3): a draw of 0.505 of 2.8 lands on p2's share only below 1/2.8 = 0.36, so p3
    expect(plan.hops[0]?.to).toBe("p3");
  });

  it("a quiet teller among cold ties rarely tells, never below the floor", () => {
    const plan = mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties, tie: () => 0.4, talk: () => 0.5, present: new Set(), random: dice(10) });
    expect(plan.rolls[0]).toMatchObject({ need: 9, got: 10, hit: false });
    const floor = mw.planRumours({ rumours: [rumour({ visibility: "secret" })], events: [], facts: [], ties, tie: () => 0.4, talk: () => 0.5, present: new Set(), random: dice(4, 0, 50) });
    expect(floor.rolls[0]).toMatchObject({ need: 5, hit: true });
  });
});
