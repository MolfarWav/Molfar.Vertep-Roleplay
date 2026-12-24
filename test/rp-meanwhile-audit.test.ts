/**
 * The 2026-12 audit of Meanwhile and rumours: the player's character under another spelling, the language and the hour the model
 * writes for, who an open event reaches, rumours with a version for each hearer, and what an NPC knows in a card's reply.
 */
import { describe, expect, it } from "bun:test";
import * as R from "../src/lib/entity-registry.js";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";
// @ts-expect-error plain JS plugin
import * as L from "../plugins/litopys/plugin.js";

type Json = any;
const CHAT = "c1";
const memFs = (files: Record<string, unknown>) => {
  const f: Record<string, string> = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  return { files: f, read: (p: string) => { if (f[p] === undefined) throw new Error("no " + p); return f[p]!; }, write: (p: string, t: string) => void (f[p] = t), exists: (p: string) => f[p] !== undefined, list: () => [], remove: (p: string) => void delete f[p] };
};
const person = (id: string, name: string, more: Json = {}) => ({ id, kind: "person", name, aliases: [], src: "seen", ...more });

describe("the persona's other names", () => {
  it("come from the persona's own text: the full name line and a surname beside the name", () => {
    expect(R.regPersonaNames("Marko", "Full name: Marko Hordiienko\nAge: 30")).toContain("Marko Hordiienko");
    expect(R.regPersonaNames("Марко", "Марко Гордієнко виріс біля моря.")).toEqual(["Марко Гордієнко"]);
    expect(R.regPersonaNames("Marko", "Marko grew up by the sea. Marko's Mother is stern.")).toEqual([]);
    expect(R.regPersonaNames("Marko", "")).toEqual([]);
  });
  it("become aliases of the player, and a duplicate made before is merged into the player", () => {
    const reg = R.regNew(CHAT);
    R.regUser(reg, "Marko");
    const twin = R.regAdd(reg, { name: "Marko Hordiienko", src: "seen" })!;
    R.regSeed(reg, { personaName: "Marko", personaText: "Full name: Marko Hordiienko" });
    expect(R.resolveName(reg, "Marko Hordiienko")!.id).toBe("user");
    expect(R.resolveName(reg, "Марко Гордієнко")!.id).toBe("user");
    expect(R.regGet(reg, twin.id)!.id).toBe("user");
  });
  it("never take a card's person", () => {
    const reg = R.regNew(CHAT);
    R.regUser(reg, "Marko");
    R.regAdd(reg, { name: "Marko Hordiienko", src: "card", card: "m" });
    R.regSeed(reg, { personaName: "Marko", personaText: "Marko Hordiienko is his cousin's full name." });
    expect(R.resolveName(reg, "Marko Hordiienko")!.id).not.toBe("user");
  });
  it("a likeness is only a guess: a surname the persona does not state, a short form, a surname with an initial", () => {
    const reg = R.regNew(CHAT);
    R.regUser(reg, "Vladyslav");
    expect(R.regLikeUser(reg, "Vladyslav Koval")).toBe("full");
    expect(R.regLikeUser(reg, "Влад")).toBe("short");
    expect(R.regLikeUser(reg, "Viktor")).toBe("");
    R.regAlias(reg, "user", "Vladyslav Koval", "persona");
    expect(R.regLikeUser(reg, "Koval V.")).toBe("full");
    expect(R.regLikeUser(reg, "Vlad Marchuk")).toBe("");
    const near = R.regAdd(reg, { name: "Влад", src: "seen" })!;
    expect(R.regIsUserLike(reg, near.id)).toBe("short");
    R.regApart(reg, near.id, "user");
    expect(R.regIsUserLike(reg, near.id)).toBe("");
    const card = R.regAdd(reg, { name: "Vlad", src: "card", card: "x" });
    if (card) expect(R.regIsUserLike(reg, card.id)).toBe("");
  });
});

const PEOPLE = [person("user", "Marko", { src: "persona" }), person("p1", "Ada"), person("p2", "Bram"), person("p3", "Cora", { src: "card", card: "cora" }), person("p4", "Marko Hordiienko"), { id: "l1", kind: "place", name: "the mill", aliases: [] }, { id: "l2", kind: "place", name: "the harbour", aliases: [] }];
const index = mw.registryIndex(PEOPLE);
const ctx = (more: Json = {}) => ({ index, present: new Set(["p3"]), fronts: [], ...more });
const ev = (more: Json = {}) => ({ who: ["p1"], what: "Ada signs for the flour at the harbour.", where: "l2", when: "noon", witnesses: ["p2"], visibility: "local", effects: [], ...more });

describe("what an event may be", () => {
  it("nobody who looks like the player's character takes part, under any id", () => {
    expect(mw.cleanEvent(ev({ who: ["p4"] }), ctx()).reason).toMatch(/looks like the player/);
    expect(mw.cleanEvent(ev({ witnesses: ["p4"] }), ctx()).reason).toMatch(/looks like the player/);
    // the user said they are two people
    expect(mw.cleanEvent(ev({ who: ["p4"] }), ctx({ index: mw.registryIndex(PEOPLE, [["p4", "user"]]) })).ok).toBe(true);
  });
  it("a sentence that opens with the player or somebody in the scene moves them, a mention does not", () => {
    expect(mw.cleanEvent(ev({ what: "Ada waits at the harbour. Marko nods and pays her." }), ctx()).reason).toMatch(/moves Marko/);
    expect(mw.cleanEvent(ev({ what: "Cora hands Ada the key to the mill." }), ctx()).reason).toMatch(/moves Cora/);
    expect(mw.cleanEvent(ev({ what: "Ada reads the letter from Marko and burns it." }), ctx()).ok).toBe(true);
    expect(mw.cleanEvent(ev({ what: "Marko's letter reaches Ada at the harbour." }), ctx()).ok).toBe(true);
  });
  it("is in the script the story is told in", () => {
    expect(mw.cleanEvent(ev(), ctx({ script: "cyr" })).reason).toMatch(/language/);
    expect(mw.cleanEvent(ev({ what: "Ада забирає борошно в порту й підписує папери." }), ctx({ script: "cyr" })).ok).toBe(true);
    expect(mw.cleanEvent(ev(), ctx({ script: "" })).ok).toBe(true);
  });
  it("three witnesses make a secret an open one", () => {
    const many = mw.registryIndex([...PEOPLE, person("p5", "Dov"), person("p6", "Edda")]);
    expect(mw.cleanEvent(ev({ visibility: "secret" }), ctx({ index: many })).event.visibility).toBe("secret");
    expect(mw.cleanEvent(ev({ visibility: "secret", witnesses: ["p2", "p5", "p6"] }), ctx({ index: many })).event.visibility).toBe("local");
  });
});

describe("the story's language", () => {
  it("is told by its letters or its commonest words", () => {
    expect(mw.storyLanguage("Вона їде до міста, бо її чекає ґанок і тиша.")).toBe("Ukrainian");
    expect(mw.storyLanguage("Она уже была в городе, и её ждали чужие рыбы.")).toBe("Russian");
    expect(mw.storyLanguage("She walked to the mill and looked at the river with her brother.")).toBe("English");
    expect(mw.storyLanguage("Er ging mit der Frau und das Kind ist nicht müde.")).toBe("German");
    expect(mw.storyLanguage("ok")).toBe("");
  });
});

const snap = (time: string, more: Json = {}) => ({ clock: { day: 3, time, band: "evening", place: "the mill" }, present: ["Marko", "Cora"], scene: { new: false }, ...more });
const files = (more: Json = {}) => ({
  "chats/c1.meta.json": { id: CHAT, characterId: "cora", userName: "Marko" },
  "chats/c1.jsonl": ["m1", "m2", "m3", "m4"].map((id, i) => JSON.stringify({ id, role: i % 2 ? "char" : "user", name: i % 2 ? "Cora" : "Marko", text: i % 2 ? "Вона дивиться на річку й каже, що їй холодно. <b>Її</b> плечі тремтять." : "Марко сідає поруч.", swipe: 0 })).join("\n"),
  "characters/cora/card.json": { name: "Cora", description: "Cora runs the mill." },
  "registry/c1.json": { v: 1, chatId: CHAT, next: { p: 9, o: 1, l: 3 }, apart: [], suggest: [], entities: PEOPLE },
  "dashboard/state/c1.json": { personIds: {}, snapshots: { "m1#0": snap("18:00"), "m2#0": snap("20:00"), "m3#0": snap("20:10"), "m4#0": snap("20:30") } },
  "world/state/c1.json": { fronts: [], regIds: { n1: "p1", n2: "p4" }, entities: [{ id: "n1", kind: "person", name: "Ada", status: "active", text: "Sells flour." }, { id: "n2", kind: "person", name: "Marko Hordiienko", status: "active", text: "A traveller." }] },
  "meanwhile/config.json": { enabled: true },
  ...more,
});

describe("what the pass is told", () => {
  const input = () => mw.gatherInput(memFs(files()), CHAT, mw.emptyState(CHAT), mw.cleanConfig({ enabled: true }), { to: "m4#0", spanMinutes: 150 }, ["m1", "m2", "m3", "m4"].map((id, i) => ({ id, swipe: 0, role: i % 2 ? "char" : "user", name: i % 2 ? "Cora" : "Marko", text: i % 2 ? "Вона дивиться на річку й каже, що їй холодно. <b>Її</b> плечі тремтять." : "Марко сідає поруч." })));
  it("has the hour, the language and the scene's last lines, and leaves the player's double out", () => {
    const g = input();
    expect(g.input.npcs.map((p: Json) => p.id)).toEqual(["p1"]);
    expect(g.doubles).toEqual(["p4"]);
    const { user } = mw.buildPrompt(g.input);
    expect(user).toContain("It is now: day 3 of the story, 20:30, evening.");
    expect(user).toContain("Cora: Вона дивиться на річку й каже, що їй холодно. Її плечі тремтять.");
    expect(user.trimEnd().endsWith("in Ukrainian.")).toBe(true);
    expect(g.ctx.script).toBe("cyr");
  });
  it("the sample answer does not teach the model to hide everything", () => {
    const { system } = mw.buildPrompt(input().input);
    expect(system).toContain('"visibility":"local"');
    expect(system).not.toContain('"witnesses":[],"visibility":"secret"');
  });
});

describe("rumours", () => {
  const rumour = (more: Json = {}) => ({ id: "r1", about: "m1", aboutText: "Ada hides a ledger at the mill.", visibility: "local", subject: "p1", source: "p2", truth: "true", carriers: [{ who: "p2", from: "", text: "They say Ada hid something.", truth: "true", key: "", at: 1 }], quiet: 0, status: "active", ...more });
  it("is told by somebody other than the person it is about", () => {
    const alone = mw.planRumours({ rumours: [], events: [{ id: "m1", status: "active", what: "x", who: ["p1"], witnesses: [], visibility: "local" }], facts: [], ties: new Map(), present: new Set(), random: () => 0 });
    expect(alone.birth).toBeNull();
    const seen = mw.planRumours({ rumours: [], events: [{ id: "m1", status: "active", what: "x", who: ["p1"], witnesses: ["p2"], visibility: "local" }], facts: [], ties: new Map(), present: new Set(), random: () => 0 });
    expect(seen.birth).toMatchObject({ subject: "p1", source: "p2" });
  });
  it("two people who hear a changed version in one pass each get their own", () => {
    const hop = (to: string) => ({ rumour: "r1", from: "p2", to, twist: true, text: "x", truth: "true" });
    const plan = { hops: [hop("p5"), hop("p6")], birth: null, fades: [], rolls: [] };
    const named = mw.applyRumours({ rumours: [rumour()], nextRumour: 2 }, plan, mw.rumourTexts([{ id: "r1", to: "p6", text: "They say Ada burned it." }, { id: "r1", to: "p5", text: "They say Ada sold it." }]), { key: "m4#0", at: 2 });
    expect(named.rumours[0].carriers.slice(1).map((c: Json) => [c.who, c.text])).toEqual([["p5", "They say Ada sold it."], ["p6", "They say Ada burned it."]]);
    const inOrder = mw.applyRumours({ rumours: [rumour()], nextRumour: 2 }, plan, mw.rumourTexts([{ id: "r1", text: "They say Ada sold it." }, { id: "r1", text: "They say Ada burned it." }]), { key: "m4#0", at: 2 });
    expect(inOrder.hops).toBe(2);
    const one = mw.applyRumours({ rumours: [rumour()], nextRumour: 2 }, plan, mw.rumourTexts([{ id: "r1", text: "They say Ada sold it." }]), { key: "m4#0", at: 2 });
    expect(one.hops).toBe(1);
    expect(one.notes).toHaveLength(1);
  });
  it("a text that talks about somebody else is left out, one that names nobody stays", () => {
    const drifted = mw.rumourDrift(index);
    expect(drifted("They say Cora drowned a man.", rumour())).toBe(true);
    expect(drifted("They say Ada drowned a man.", rumour())).toBe(false);
    expect(drifted("They say somebody hid a ledger.", rumour())).toBe(false);
  });
});

describe("who an open event reaches", () => {
  const canon = (n: string) => n;
  const event = (more: Json = {}) => ({ id: "m1", status: "active", who: ["p1"], witnesses: [], what: "Ada sells the mill's flour at half price.", where: "l1", whereName: "the mill", visibility: "local", effects: [], afterKey: "m2#0", at: 1, ...more });
  const facts = (e: Json, snaps: Json) => L.meanwhileFacts(memFs(files({ "meanwhile/state/c1.json": { v: 1, chatId: CHAT, events: [e] }, "dashboard/state/c1.json": { personIds: {}, snapshots: snaps } })), CHAT, canon, { keys: new Set(["m1#0", "m2#0", "m3#0", "m4#0"]) });
  const with_ = (...names: string[]) => ["Marko", ...names];
  const came = { "m2#0": snap("20:00", { present: with_("Cora") }), "m3#0": snap("20:10", { present: with_("Cora") }), "m4#0": snap("20:30", { present: with_("Cora", "Bram") }) };
  it("somebody who came since knows it; the card that never left the player, and the player, do not", () => {
    expect(facts(event(), came)[0].knownBy).toEqual(["Ada", "Bram"]);
  });
  it("a local event stays at its place, a public one does not, a secret one goes nowhere", () => {
    expect(facts(event({ where: "l2", whereName: "the harbour" }), came)[0].knownBy).toEqual(["Ada"]);
    expect(facts(event({ where: "l2", whereName: "the harbour", visibility: "public" }), came)[0].knownBy).toEqual(["Ada", "Bram"]);
    expect(facts(event({ visibility: "secret" }), came)[0].knownBy).toEqual(["Ada"]);
  });
  it("without the snapshot of its own reply nobody is added", () => {
    expect(facts(event({ afterKey: "m1#0" }), came)[0].knownBy).toEqual(["Ada"]);
  });
  it("an old event about the player's double never reaches a reply", () => {
    expect(facts(event({ who: ["p4"] }), came)).toEqual([]);
    expect(facts(event({ witnesses: ["p4"] }), came)).toEqual([]);
  });
});

describe("what an NPC knows in a card's reply", () => {
  const line = [{ id: "m1", role: "user", name: "Marko", text: "x", swipe: 0 }];
  const dash = { snapshots: { "m1#0": { present: ["Marko", "Cora", "Bram"], clock: {} } } };
  const st = { facts: [
    { id: "f1", text: "Ada sold the mill.", knownBy: ["Bram"], status: "active", type: "event" },
    { id: "f2", text: "Cora is ill.", knownBy: ["Cora", "Bram"], status: "active", type: "event" },
    { id: "f3", text: "Marko lied.", knownBy: ["Marko"], status: "active", type: "event" },
    { id: "f4", text: "They say the well is bad.", knownBy: ["Bram"], status: "active", type: "event", rumour: true },
  ] };
  const ask = (more: Json = {}) => L.castKnowledgeFor({ st, line, dash, meta: { userName: "Marko" }, speakerName: "Cora", canon: (n: string) => n, voices: new Set(["cora"]), cards: ["cora"], ...more });
  it("rides as theirs: not what the card knows, not what only the player knows", () => {
    const { text } = ask();
    expect(text).toContain("Cora does not know any of this");
    expect(text).toContain("Only Bram knows: Ada sold the mill.; (a rumour they heard) They say the well is bad.");
    expect(text).not.toContain("Cora is ill");
    expect(text).not.toContain("Marko lied");
  });
  it("a person with a card of their own answers for themself", () => {
    expect(ask({ cards: ["cora", "bram"] })).toBeNull();
  });
  it("a reply that voices several is worded as before", () => {
    const many = ask({ voices: undefined })!.text;
    expect(many).toContain("Who knows what (Litopys)");
    expect(many).toContain("Only Marko knows: Marko lied.");
    expect(many).not.toContain("the well is bad");
  });
});
