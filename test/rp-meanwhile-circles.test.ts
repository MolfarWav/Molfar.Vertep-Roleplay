// Rumours that go round a whole group or a place (Molfar.Vertep#564): who belongs, the roll, who hears it, what a secret does,
// a swipe, how the player overhears it, how it reads in a reply, and one pass end to end on a fake host.
import { describe, expect, it } from "bun:test";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";
// @ts-expect-error plain JS plugin
import * as lit from "../plugins/litopys/plugin.js";

/** Dice that give these numbers (0-99) in turn, then 99 (a miss). */
const dice = (...ns: number[]) => {
  const q = [...ns];
  return () => ((q.length ? q.shift()! : 99) + 0.5) / 100;
};

const PEOPLE = [
  { id: "user", kind: "person", name: "Mira" },
  { id: "p1", kind: "person", name: "Ada" },
  { id: "p2", kind: "person", name: "Bram" },
  { id: "p3", kind: "person", name: "Cora" },
  { id: "p4", kind: "person", name: "Dov" },
  { id: "p5", kind: "person", name: "Edda" },
];
const PLACES = [
  { id: "l1", kind: "place", name: "Salt Harbour" },
  { id: "l2", kind: "place", name: "Heron Tavern" },
  { id: "l3", kind: "place", name: "the inn" },
];
const index = mw.registryIndex([...PEOPLE, ...PLACES]);
const none = new Map();

const world = (entities: any[]) => ({ entities: entities.map((e, i) => ({ id: "n" + (i + 1), status: "active", text: "", ...e })), regIds: {} });
const by = (list: any[], id: string) => list.find((c) => c.id === id);

const inn = { id: "l1", token: "group:salt-harbour", kind: "place", name: "Salt Harbour", people: ["p2", "p3", "p4"], places: ["l1", "l2"] };
const guild = { id: "group:ravens", token: "group:ravens", kind: "group", name: "Ravens", people: ["p4", "p5"], places: [] };
const TEXT = "They say Ada hid something at the chapel.";
const rumour = (more: Record<string, unknown> = {}) =>
  mw.cleanRumour({ id: "r1", about: "m1", aboutText: "Ada hides the ledger.", visibility: "local", subject: "p1", carriers: [{ who: "p2", from: "", text: TEXT, truth: "true", key: "k1", at: 1 }], ...more });
const plan = (more: Record<string, unknown> = {}) => mw.planRumours({ rumours: [rumour()], events: [], facts: [], ties: new Map(), present: new Set(), circles: [inn], ...more });

describe("who belongs", () => {
  it("a record that names the group or the place, whatever the case ending, in either direction", () => {
    const list = mw.circlesOf({ index, stands: none, cards: [], world: world([
      { kind: "person", name: "Bram", text: "A sailor of the Guild of Ravens." },
      { kind: "person", name: "Cora", text: "Sells nets in Salt Harbour's market." },
      { kind: "group", name: "Guild of Ravens", text: "Smugglers led by Dov." },
      { kind: "place", name: "Salt Harbour", text: "Edda keeps the light here." },
    ]) });
    expect(by(list, "group:guild-of-ravens").people.sort()).toEqual(["p2", "p4"]);
    expect(by(list, "l1").people.sort()).toEqual(["p3", "p5"]);
  });

  it("reads Ukrainian endings", () => {
    expect(mw.namesCircle("Служить у Гільдії Воронів.", ["Гільдія Воронів"])).toBe(true);
    expect(mw.namesCircle("Служить у гільдії мечів.", ["Гільдія Воронів"])).toBe(false);
  });

  it("one plain word is too common to count, and the words must stand in one sentence", () => {
    expect(mw.namesCircle("She sleeps at the inn.", ["the inn"])).toBe(false);
    expect(mw.namesCircle("She left her home.", ["home"])).toBe(false);
    expect(mw.namesCircle("He sells salt. The harbour is far.", ["Salt Harbour"])).toBe(false);
  });

  it("members of the record, a card tag, and whoever the events left at the place; never the player", () => {
    const list = mw.circlesOf({ index, stands: new Map([["p5", { id: "l3", name: "the inn" }]]), cards: [{ ids: ["p2"], tags: ["faction: Ravens", "fantasy"] }], world: world([{ kind: "group", name: "Ravens", members: ["Cora", "Mira"] }]) });
    expect(by(list, "group:ravens").people).toEqual(["p3", "p2"]);
    expect(by(list, "l3").people).toEqual(["p5"]);
  });

  it("the talk of a place is heard inside it, a group's where the group is at home", () => {
    const list = mw.circlesOf({ index, stands: none, cards: [], world: world([
      { kind: "place", name: "Salt Harbour", text: "Home of the Ravens.", members: ["Bram"] },
      { kind: "place", name: "Heron Tavern", inside: "Salt Harbour" },
      { kind: "group", name: "Ravens", members: ["Dov"] },
    ]) });
    expect(by(list, "l1").places).toEqual(["l1", "l2"]);
    expect(by(list, "group:ravens").places).toEqual(["l1", "l2"]);
    // nobody belongs to the tavern: no circle of its own
    expect(by(list, "l2")).toBeUndefined();
  });

  it("a fact told to a group gives a rumour its tellers", () => {
    const facts = [{ id: "f1", status: "active", text: "Ada owes the guild.", knownBy: ["group:ravens"], subject: "Ada" }];
    expect(mw.factCandidates(facts, index)).toEqual([]);
    expect(mw.factCandidates(facts, index, [guild])[0].knowers).toEqual(["p4", "p5"]);
  });
});

describe("the roll", () => {
  it("one hit and everybody of the circle has heard it, except those in the scene and the one it is about", () => {
    // pick 0, roll 10 < 35, twist 50 >= 30
    const p = plan({ circles: [{ ...inn, people: [...inn.people, "p1"] }], present: new Set(["p3"]), random: dice(0, 10, 50) });
    expect(p.rolls).toEqual([
      { kind: "circle", rumour: "r1", who: "p2", circle: "Salt Harbour", need: 35, got: 10, hit: true },
      { kind: "twist", rumour: "r1", circle: "Salt Harbour", need: 30, got: 50, hit: false },
    ]);
    const { rumours, notes } = mw.applyRumours({ rumours: [rumour()], nextRumour: 2 }, p, new Map(), { key: "k2", at: 5 });
    expect(notes).toEqual([]);
    expect(rumours[0].circles).toEqual([{ id: "l1", kind: "place", name: "Salt Harbour", places: ["l1", "l2"], from: "p2", text: TEXT, truth: "true", key: "k2", at: 5 }]);
    expect(rumours[0].carriers.map((c: any) => [c.who, c.via ?? ""])).toEqual([["p2", ""], ["p4", "l1"]]);
    expect(mw.cleanRumour(JSON.parse(JSON.stringify(rumours[0])))).toEqual(rumours[0]);
  });

  it("a miss tells nobody; a secret is not even rolled for; nor the place the player is in", () => {
    expect(plan({ random: dice(0, 60) }).tells).toEqual([]);
    expect(plan({ rumours: [rumour({ visibility: "secret" })], random: dice(0, 0) }).rolls).toEqual([]);
    expect(plan({ scenePlace: "l2", random: dice(0, 0) }).rolls).toEqual([]);
    expect(plan({ circles: [], random: dice(0, 0) }).rolls).toEqual([]);
  });

  const told = (more: Record<string, unknown> = {}) => rumour({
    circles: [{ id: "l1", kind: "place", name: "Salt Harbour", places: ["l1", "l2"], from: "p2", text: TEXT, truth: "true", key: "k2", at: 2 }],
    carriers: [{ who: "p2", from: "", text: TEXT, truth: "true", key: "k1", at: 1 }, { who: "p4", from: "", via: "l1", text: TEXT, truth: "true", key: "k2", at: 2 }],
    ...more,
  });

  it("who comes by later hears it without a roll, and the circle is not told twice", () => {
    const p = plan({ rumours: [told()], random: dice(0, 0, 0, 0) });
    expect(p.joins).toEqual([{ rumour: "r1", circle: "l1", who: ["p3"] }]);
    expect(p.tells).toEqual([]);
    expect(mw.applyRumours({ rumours: [told()], nextRumour: 2 }, p, new Map(), { key: "k3", at: 9 }).rumours[0].carriers.map((c: any) => c.who)).toEqual(["p2", "p4", "p3"]);
  });

  it("goes on into another group through somebody who belongs to both", () => {
    const p = plan({ rumours: [told()], circles: [guild], random: dice(0, 0, 99) });
    expect(p.tells[0]).toMatchObject({ from: "p4", circle: { id: "group:ravens" }, who: ["p5"] });
  });

  it("one person speaks for the circle: its people do not each roll", () => {
    const ties = mw.tiesOf([["p3", "p5"], ["p4", "p5"]]);
    const r = told();
    r.carriers.push({ who: "p3", from: "", via: "l1", text: TEXT, truth: "true", key: "k2", at: 2 });
    expect(plan({ rumours: [r], ties, circles: [], random: dice(0, 99) }).rolls.length).toBe(1);
  });

  it("a changed version needs its words; without them the circle hears nothing", () => {
    const p = plan({ random: dice(0, 10, 5) });
    expect(mw.rumourTasks(p, (id: string) => index.resolve(id)?.name ?? id)).toContain('- r1, to g1: Bram tells "' + TEXT + '" to everybody at Salt Harbour');
    const st = { rumours: [rumour()], nextRumour: 2 };
    const got = mw.applyRumours(st, p, mw.rumourTexts([{ id: "r1", to: "g1", text: "They say Ada sold something at the chapel." }]), { key: "k2", at: 5 }).rumours[0];
    expect([got.circles[0].truth, got.circles[0].text, got.carriers[1].text]).toEqual(["twisted", "They say Ada sold something at the chapel.", "They say Ada sold something at the chapel."]);
    // the same words again are no changed version
    expect(mw.applyRumours(st, p, mw.rumourTexts([{ id: "r1", to: "g1", text: TEXT }]), { key: "k2", at: 5 }).rumours[0].circles[0].truth).toBe("true");
    const lost = mw.applyRumours(st, p, new Map(), { key: "k2", at: 5 });
    expect(lost.rumours[0].circles).toBeUndefined();
    expect(lost.notes[0]).toContain("Salt Harbour does not hear it");
  });

  it("a swipe takes the circle back with everybody who heard it there", () => {
    const back = mw.reconcileRumours([told()], new Set(["k1"]));
    expect(back.changed).toBe(true);
    expect(back.rumours[0].circles).toEqual([]);
    expect(back.rumours[0].carriers.map((c: any) => c.who)).toEqual(["p2"]);
    // a hearer of a later reply goes too when the telling itself is gone
    const late = told({ carriers: [...told().carriers, { who: "p3", from: "", via: "l1", text: TEXT, truth: "true", key: "k3", at: 3 }] });
    expect(mw.reconcileRumours([late], new Set(["k1", "k3"])).rumours[0].carriers.map((c: any) => c.who)).toEqual(["p2"]);
  });

  it("Hints name the group or place, not the words; Everything says who told it there", () => {
    const nameOf = (id: string) => index.resolve(id)?.name ?? "";
    const hints = mw.rumourView(told(), "hints", nameOf);
    expect(hints).toMatchObject({ heard: 2, circles: ["Salt Harbour"] });
    expect(JSON.stringify(hints)).not.toContain("chapel");
    expect(mw.rumourView(told(), "all", nameOf).talk).toEqual([{ name: "Salt Harbour", from: "Bram", text: TEXT, truth: "true", who: ["Dov"] }]);
  });

  it("the player overhears it where it is told, with nobody who carries it in sight", () => {
    const msgs = ["k1", "k2"].map((k) => ({ id: k, swipe: 0, role: "char", text: "x" }));
    const r = told();
    for (const x of [...r.carriers, ...r.circles]) x.key += "#0";
    const state = { ...mw.emptyState("c1"), rumours: [r] };
    const sc = { index, msgs, snaps: {}, present: new Set(["user"]), known: new Set(), voice: "", place: "Heron Tavern", direction: "", after: "k2#0", userText: "" };
    expect(mw.newsCandidates(state, sc)[0]).toMatchObject({ way: "murmur", by: "Salt Harbour", text: TEXT });
    expect(mw.newsCandidates(state, { ...sc, place: "the inn" })[0].way).toBe("");
    expect(mw.pickNews(state, sc, { news: "usual", rumours: true, rumourCircles: false }).hold).toBe("nothing");
    // somebody who is here and heard it says it themselves
    expect(mw.newsCandidates(state, { ...sc, present: new Set(["user", "p4"]) })[0]).toMatchObject({ way: "hearsay", by: "p4" });
    expect(mw.newsBlock({ way: "murmur", by: "Salt Harbour", text: TEXT }, (id: string) => id, "Mira")).toContain("Salt Harbour. Mira overhears it here");
  });
});

// ---------- in a reply, and one pass end to end ----------

type Files = Record<string, string>;
const makeFs = (files: Files) => ({
  read: (p: string) => {
    if (!(p in files)) throw new Error("ENOENT " + p);
    return files[p];
  },
  write: (p: string, t: string) => void (files[p] = t),
  list: (d: string) => Object.keys(files).filter((p) => p.startsWith(d + "/")).map((p) => p.slice(d.length + 1)),
  remove: (p: string) => void delete files[p],
});
const chat = (): Files => {
  const snap = (time: string, isNew = false) => ({ clock: { day: 1, time, place: "the mill" }, present: ["Mira"], scene: { new: isNew } });
  return {
    "chats/c1.meta.json": JSON.stringify({ id: "c1", model: "chat/model" }),
    "chats/c1.jsonl": [1, 2, 3, 4].map((i) => JSON.stringify({ id: "m" + i, role: i % 2 ? "assistant" : "user", swipe: 0 })).join("\n"),
    "dashboard/state/c1.json": JSON.stringify({ personIds: { mira: "user" }, snapshots: { "m1#0": snap("10:00"), "m2#0": snap("10:10"), "m3#0": snap("10:20", true), "m4#0": snap("10:30") } }),
    "registry/c1.json": JSON.stringify({ entities: [...PEOPLE.map((p) => ({ ...p, src: p.id === "user" ? "persona" : "world" })), ...PLACES] }),
    "world/state/c1.json": JSON.stringify({ ...world([
      { kind: "person", name: "Bram", text: "A sailor of Salt Harbour." },
      { kind: "person", name: "Cora", text: "Sells nets in Salt Harbour." },
      { kind: "place", name: "Salt Harbour" },
    ]), regIds: { n1: "p2", n2: "p3", n3: "l1" } }),
    "meanwhile/config.json": JSON.stringify({ enabled: true, spoilers: "all" }),
    "meanwhile/state/c1.json": JSON.stringify({ v: 1, chatId: "c1", events: [], rumours: [rumour({ about: "f1", carriers: [{ who: "p2", from: "", text: TEXT, truth: "true", key: "m1#0", at: 1 }] })], nextRumour: 2 }),
  };
};

describe("a pass", () => {
  const run = (files: Files, random: () => number) => {
    const host: any = { fs: makeFs(files), llm: { results: {}, request: () => {} }, random };
    const req = { method: "POST", path: "/meanwhile/run", body: { chatId: "c1", force: true } };
    const first = mw.handleRoute(req, host);
    host.llm.results = { meanwhile: { text: '{"events":[]}', model: "m/x" } };
    mw.handleRoute({ ...req, stash: first.stash }, host);
    return mw.handleRoute({ method: "GET", path: "/meanwhile/state", query: { chatId: "c1" } }, host).json;
  };

  it("tells the harbour, logs the roll by name, and the reply knows whose talk it is", () => {
    const files = chat();
    // no tie of Bram's: the first pick and roll are the circle's
    const st = run(files, dice(0, 10, 50));
    expect(st.circles).toEqual({ groups: 0, places: 1 });
    expect(st.rumours[0].talk).toEqual([{ name: "Salt Harbour", from: "Bram", text: TEXT, truth: "true", who: ["Cora"] }]);
    expect(st.log[0].rumours.rolls[0]).toMatchObject({ kind: "circle", who: "Bram", circle: "Salt Harbour", got: 10, need: 35, hit: true });
    const { facts } = lit.meanwhileRumours(makeFs(files), "c1", (n: string) => n);
    expect(facts[0]).toMatchObject({ knownBy: ["Bram", "Cora"], heardBy: ["Bram", "people of Salt Harbour"] });
    expect(lit.factLineOf(facts[0], false)).toBe("- Bram, people of Salt Harbour heard a rumour: " + TEXT);
  });

  it("under Nothing the log names neither the teller nor the place", () => {
    const files = chat();
    files["meanwhile/config.json"] = JSON.stringify({ enabled: true, spoilers: "none" });
    expect(JSON.stringify(run(files, dice(0, 10, 50)).log)).not.toContain("Harbour");
  });

  it("switched off, a rumour goes from person to person only", () => {
    const files = chat();
    files["meanwhile/config.json"] = JSON.stringify({ enabled: true, spoilers: "all", rumourCircles: false });
    const st = run(files, dice(0, 10, 50));
    expect(st.circles).toBeUndefined();
    expect(st.rumours[0].talk).toBeUndefined();
  });
});
