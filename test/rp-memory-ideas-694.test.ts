// Molfar.Vertep#694: settled facts above the history, one answer at a time, a passage of the same chat, recollections that tell
// what their owner does not know, and facts told only when asked.
import { beforeEach, describe, expect, it } from "bun:test";
import { L, useRoot, readJson, writeJson, writeChat, mockHost } from "./rp-memory-m2-kit";

useRoot();
beforeEach(() => writeJson("litopys/config.json", { arcNotice: "done" }));

const LINE: any[] = Array.from({ length: 60 }, (_, i) => ({ id: "m" + (i + 1), role: i % 2 ? "char" : "user", name: i % 2 ? "Aria" : "Vey", text: `They walked on and talked of the weather, number ${i}.`, at: i + 1 }));
const chapter = (n: number, over: Record<string, any> = {}) => ({ id: "c" + n, label: "Scene " + n, text: `What happened in scene ${n}.`, from: "m" + (n * 10 - 9), to: "m" + n * 10, count: 10, kind: "scene", cast: ["Aria", "Vey"], at: n, sig: L.chapterSig(LINE.slice(n * 10 - 10, n * 10)), ...over });
const CHAPTERS = [1, 2, 3, 4, 5].map((n) => chapter(n));
const told = (n: number) => ({ from: "m" + (n * 10 - 9), to: "m" + n * 10, chapter: "c" + n });
const fact = (id: string, text: string, n: number, over: Record<string, any> = {}) => ({ id, text, subject: "Aria", knownBy: "all", type: "event", weight: "everyday", pinned: false, status: "active", src: told(n), origin: "chapter", at: 1, updatedAt: 1, ...over });
const record = (facts: any[], over: Record<string, any> = {}) => ({ ...L.emptyChat("c1"), migrated: true, v2fix: true, placed: true, chapters: CHAPTERS.map((c) => ({ ...c })), facts, counters: { chapter: 5, fact: 50, proposal: 0, arc: 0, habit: 0, turn: 0 }, ...over });
const ARIA = new Set(["aria"]);
const build = (facts: any[], over: Record<string, any> = {}) => L.buildInsert({ st: record(facts), line: LINE, dash: null, meta: { userName: "Vey" }, cfg: { ...L.DEFAULT_CONFIG, budget: 4000 }, scanText: "", speakerName: "Aria", promptCut: 30, voices: ARIA, ...over });

describe("settled facts stand above the history", () => {
  it("what was told before the first message of the prompt goes above, what came later below", () => {
    const r = build([fact("f1", "Aria sold the MILL.", 1), fact("f2", "Aria bought a BOAT.", 5, { pinned: true })]);
    expect(r.full).toBe(true);
    expect(r.head).toContain("MILL");
    expect(r.head).not.toContain("BOAT");
    expect(r.tail).toContain("BOAT");
    expect(r.tail).toContain(L.FACTS_NEWER);
  });
  it("the text above does not change with the scene: other words, other people, another pick order", () => {
    const facts = [1, 2, 3].flatMap((n) => ["lamp", "rope", "well"].map((w, i) => fact(`f${n}${i}`, `Aria spoke of the ${w} in scene ${n}.`, n)));
    const heads = ["lamp", "rope and well", ""].flatMap((scanText) => [null, { snapshots: { "m60#0": { turn: 1, present: ["Aria", "Bram"] } } }].map((dash) => build(facts, { scanText, dash }).head));
    expect(new Set(heads).size).toBe(1);
    expect(heads[0]).toContain("rope");
  });
  it("no fact below is older than one above: a narrator's list stops at the first fact that depends on who is here", () => {
    const facts = [fact("f1", "Everyone saw the FIRE.", 1), fact("f2", "Bram hid the KEY.", 2, { subject: "Bram", knownBy: ["Bram"] }), fact("f3", "The BRIDGE fell.", 3)];
    const dash = { snapshots: { "m60#0": { turn: 1, present: ["Aria", "Bram"] } } };
    const r = build(facts, { voices: null, dash });
    expect(r.head).toContain("FIRE");
    expect(r.tail.indexOf("KEY")).toBeGreaterThan(0);
    expect(r.tail.indexOf("BRIDGE")).toBeGreaterThan(r.tail.indexOf("KEY"));
    // Bram leaves: his fact goes, the text above stays as it was
    expect(build(facts, { voices: null, dash: { snapshots: { "m60#0": { turn: 1, present: ["Aria"] } } } }).head).toBe(r.head);
  });
  it("a fact hidden from the one who speaks neither shows nor holds the others back", () => {
    const r = build([fact("f1", "Bram STOLE it.", 1, { subject: "Bram", knownBy: ["Bram"], secret: true }), fact("f2", "The BRIDGE fell.", 2)]);
    expect(r.head).toContain("BRIDGE");
    expect(r.text).not.toContain("STOLE");
  });
  it("in a group that takes turns the text above is the same for every speaker", () => {
    const facts = [fact("f1", "The town BURNED.", 1), fact("f2", "Aria knows a SONG.", 2, { knownBy: ["Aria"] }), fact("f3", "The BRIDGE fell.", 3)];
    const roster = [new Set(["aria"]), new Set(["bram"])];
    const cast = { st: { ...record(facts), chapters: [] } };
    const [a, b] = [["aria", "Aria"], ["bram", "Bram"]].map(([v, speakerName]) => build(facts, { ...cast, roster, voices: new Set([v]), speakerName }));
    expect(a.head).toBe(b.head);
    expect(a.head).toContain("BURNED");
    expect(a.tail).toContain("SONG");
    expect(b.text).not.toContain("SONG");
  });
  it("a small budget ranks as before: the picked facts stay below", () => {
    const facts = Array.from({ length: 60 }, (_, i) => fact("f" + i, `Aria did errand number ${i} for the people of the mill and the river.`, 1 + (i % 3)));
    const r = build(facts, { cfg: { ...L.DEFAULT_CONFIG, budget: 400 } });
    expect(r.full).toBe(false);
    expect(r.head).not.toContain("errand");
    expect(r.tail).toContain("errand");
  });
});

describe("one answer at a time", () => {
  const scene = { from: "m51", to: "m60", fromIdx: 50, toIdx: 59, count: 10, kind: "scene" };
  const write = (facts: any[], ops: any[], over: Record<string, any> = {}, cfg: Record<string, any> = {}) => {
    const st = record(facts);
    L.applyWorkerResult(st, { scene }, { chapter: { label: "Six", text: "More happened." }, facts: ops }, { now: 9, line: LINE, witnesses: ["Aria", "Vey"], ...over });
    L.applyRisky(st, { ...L.DEFAULT_CONFIG, proposals: "risky", ...cfg }, 9);
    return st;
  };
  const add = (text: string, over: Record<string, any>) => ({ op: "add", text, subject: "Aria", knownBy: "all", type: "event", weight: "everyday", ...over });
  const of = (st: any, id: string) => st.facts.find((f: any) => f.id === id);

  it("reads the questions a model writes, and nothing else", () => {
    const canon = (n: string) => (n.trim().toLowerCase() === "bram" ? "Bram Holt" : n);
    expect(L.slotOf("home", "event")).toBe("home");
    expect(L.slotOf("Owner: the silver key", "event")).toBe("owner: silver key");
    expect(L.slotOf("owner of the silver key", "change")).toBe("owner: silver key");
    expect(L.slotOf("bond with Bram", "relation", canon)).toBe("bond: Bram Holt");
    for (const bad of ["owner", "mood: sad", "homework", "whereabouts: inn", "", null]) expect(L.slotOf(bad, "event")).toBe("");
    expect(L.slotOf("home", "plan")).toBe("");
  });
  it("a new owner takes the old one's place whoever the fact is about, and an Undo brings the old one back", () => {
    const st = write([fact("f1", "Aria has the silver key.", 1, { slot: "owner: silver key" })], [add("Bram has the silver key now.", { subject: "Bram", slot: "owner: silver keys" })]);
    expect(of(st, "f1").status).toBe("retired");
    const now = st.facts.at(-1);
    expect(now.replaces).toBe("f1");
    expect(L.buildInsert({ st, line: LINE, dash: null, meta: { userName: "Vey" }, cfg: { ...L.DEFAULT_CONFIG, budget: 4000 }, scanText: "", speakerName: "Aria", promptCut: 55, voices: ARIA }).text).toContain("Bram has the silver key now. (before that: Aria has the silver key.)");
    writeChat("c1", LINE as any);
    writeJson("litopys/chats/c1.json", st);
    const p = st.proposals.find((x: any) => x.op === "retire");
    expect(L.handleRoute({ method: "POST", path: "/litopys/proposals", body: { chatId: "c1", id: p.id, op: "undo" } }, mockHost().host).status).toBe(200);
    expect(of(readJson("litopys/chats/c1.json"), "f1").status).toBe("active");
    // the user's word: the old answer holds beside the new one again
    expect(readJson("litopys/chats/c1.json").facts.at(-1).replaces).toBeUndefined();
  });
  it("another subject's home, another thing and a later answer stay", () => {
    const st = write(
      [fact("f1", "Bram lives at the inn.", 1, { subject: "Bram", slot: "home" }), fact("f2", "Aria has the gold key.", 1, { slot: "owner: gold key" }), fact("f3", "Aria lives in the tower.", 6, { slot: "home", asOf: ["m60"], src: { from: "m60", to: "m60" } })],
      [add("Aria has the silver key.", { slot: "owner: silver key" })],
    );
    expect(st.facts.filter((f: any) => f.status === "active").length).toBe(4);
    const old = record([fact("f1", "Aria lives in the tower.", 5, { slot: "home" })]);
    L.applyWorkerResult(old, { scene: { ...scene, from: "m1", to: "m10", fromIdx: 0, toIdx: 9 } }, { chapter: { label: "One", text: "Told late." }, facts: [add("Aria lives at the mill.", { slot: "home" })] }, { now: 9, line: LINE, witnesses: ["Aria"] });
    expect(old.proposals.filter((p: any) => p.op === "retire")).toEqual([]);
  });
  it("who learned the new answer gets it alone, who did not keeps the old one, a narrator gets both", () => {
    const st = write([fact("f1", "Aria lives in the tower.", 1, { slot: "home" })], [add("Aria lives at the mill.", { slot: "home", knownBy: ["Aria", "Vey"] })]);
    expect(of(st, "f1").status).toBe("active");
    const text = (voices: any, over = {}) => L.buildInsert({ st, line: LINE, dash: null, meta: { userName: "Vey" }, cfg: { ...L.DEFAULT_CONFIG, budget: 4000 }, scanText: "", speakerName: "Aria", promptCut: 55, voices, ...over }).text;
    const [OLD, NEW] = ["- Aria lives in the tower.", "Aria lives at the mill. (known to: Aria, Vey) (before that: Aria lives in the tower.)"];
    expect(text(ARIA)).toContain(NEW);
    expect(text(ARIA)).not.toContain(OLD);
    st.chapters = [];
    const bram = text(new Set(["bram"]), { speakerName: "Bram" });
    expect(bram).toContain(OLD);
    expect(bram).not.toContain("mill");
    const both = text(null);
    expect(both).toContain(OLD);
    expect(both).toContain(NEW);
    // pinned by the user: it stays for everyone
    of(st, "f1").pinned = true;
    expect(text(ARIA)).toContain(OLD);
  });
  it("one thing said twice in a scene is no change", () => {
    const st = write([], [add("Aria and Bram are betrothed.", { type: "relation", slot: "bond: Bram" }), add("Bram is to marry Aria in the spring.", { subject: "Bram", type: "relation", slot: "bond: Aria" })]);
    expect(st.facts.map((f: any) => [f.status, f.replaces])).toEqual([["active", undefined], ["active", undefined]]);
  });
  it("an answer somebody still believes stays, and the prompt does not tell them what was before", () => {
    const st = write([fact("f1", "Aria has the silver key.", 1, { slot: "owner: silver key", knownBy: ["Aria", "Bram"] })], [add("Bram has the silver key.", { subject: "Bram", knownBy: ["Bram"], slot: "owner: silver key" })]);
    expect(of(st, "f1").status).toBe("active");
    const secret = write([fact("f1", "Bram has the silver key.", 1, { subject: "Bram", slot: "owner: silver key", knownBy: ["Bram"] })], [add("Aria has the silver key.", { slot: "owner: silver key" })]);
    expect(of(secret, "f1").status).toBe("retired");
    expect(L.buildInsert({ st: secret, line: LINE, dash: null, meta: { userName: "Vey" }, cfg: { ...L.DEFAULT_CONFIG, budget: 4000 }, scanText: "", speakerName: "Aria", promptCut: 55, voices: ARIA }).text).not.toContain("before that");
  });
  it("who only suspects the new answer is not told what was before", () => {
    const facts = [fact("f1", "Aria hid the ledger in the well.", 1, { status: "retired", knownBy: ["Aria"], slot: "state: ledger" }), fact("f2", "Aria burned the ledger.", 2, { knownBy: ["Aria"], suspectedBy: ["Bram"], slot: "state: ledger", replaces: "f1" })];
    const text = (who: string) => build(facts, { voices: new Set([who.toLowerCase()]), speakerName: who, st: { ...record(facts), chapters: [] } }).text;
    expect(text("Aria")).toContain("in the well");
    expect(text("Bram")).toContain("burned");
    expect(text("Bram")).not.toContain("in the well");
  });
  it("a bond is one from both sides", () => {
    const st = write([fact("f1", "Aria and Bram are friends.", 1, { type: "relation", slot: "bond: Bram" })], [add("Bram and Aria are married.", { subject: "Bram", type: "relation", slot: "bond: Aria" })]);
    expect(of(st, "f1").status).toBe("retired");
  });
  it("what the user pinned or wrote waits for the user", () => {
    for (const over of [{ pinned: true }, { edited: true }, { origin: "user" }]) {
      const st = write([fact("f1", "Aria lives in the tower.", 1, { slot: "home", ...over })], [add("Aria lives at the mill.", { slot: "home" })]);
      expect(of(st, "f1").status).toBe("active");
      expect(st.proposals.find((p: any) => p.op === "retire").status).toBe("pending");
    }
  });
  it("a branch made before the change has the old answer", () => {
    const st = write([fact("f1", "Aria lives in the tower.", 1, { slot: "home" })], [add("Aria lives at the mill.", { slot: "home" })]);
    const child = L.forkFrom(mockHost().host.fs, st, LINE, "m30", "k", LINE.slice(0, 30), 9);
    expect(child.facts.filter((f: any) => f.status === "active").map((f: any) => f.text)).toEqual(["Aria lives in the tower."]);
  });
  it("the writer sees the question beside a known fact, and none of it when the key is off", () => {
    const ask = (slots: boolean) => L.buildWorkerRequest(record([fact("f1", "Aria lives in the tower.", 1, { slot: "home" })]), { scene }, LINE, null, { ...L.DEFAULT_CONFIG, slots }, { userName: "Vey" });
    expect(ask(true).messages[0].content).toContain("f1: Aria lives in the tower. [home]");
    expect(ask(true).systemPrompt).toContain(L.SLOT_RULE);
    expect(ask(true).systemPrompt).toContain('"slot":"home"?');
    expect(ask(false).messages[0].content).not.toContain("[home]");
    expect(ask(false).systemPrompt).not.toContain("slot");
  });
});

describe("told only when asked", () => {
  const facts = [fact("f1", "Aria lost her brother in the flood.", 1, { quiet: true, also: ["repin"] }), fact("f2", "The BRIDGE fell.", 2)];
  it("stays out, comes when the scene speaks of it, and never above the history", () => {
    expect(build(facts, { askedText: "Nice weather today, Aria." }).text).not.toContain("brother");
    const r = build(facts, { askedText: "Did your brother drown in that flood?" });
    expect(r.tail).toContain(L.QUIET_HEAD + "\n- Aria lost her brother in the flood.");
    expect(r.head).toBe(build(facts, { askedText: "" }).head);
    expect(build(facts, { askedText: "Aria, Aria!" }).trace.rows).toContainEqual({ k: "f", i: "f1", s: "out", w: "quiet" });
  });
  it("the switch takes a pin off, a pin takes the switch off", () => {
    writeChat("c1", LINE as any);
    writeJson("litopys/chats/c1.json", record([fact("f1", "Aria lost her brother.", 1, { pinned: true })]));
    const run = (op: string) => {
      expect(L.handleRoute({ method: "POST", path: "/litopys/facts", body: { chatId: "c1", id: "f1", op } }, mockHost().host).status).toBe(200);
      const f = readJson("litopys/chats/c1.json").facts[0];
      return [f.pinned === true, f.quiet === true];
    };
    expect(run("quiet")).toEqual([false, true]);
    expect(run("pin")).toEqual([true, false]);
    expect(run("quiet")).toEqual([false, true]);
    expect(run("unquiet")).toEqual([false, false]);
  });
});

describe("a recollection that tells what its owner does not know", () => {
  const view = { who: "Aria", text: "I sat by the fire. Bram keeps the ledger under the floor, and I wonder why he frowns." };
  const secret = (over: Record<string, any> = {}) => fact("f1", "Bram keeps the ledger under the floor of the inn.", 1, { subject: "Bram", knownBy: ["Bram"], secret: true, ...over });
  const leaks = (facts: any[], v = view, ch = "c1") => L.hiddenFrom(record(facts))(v, ch);
  it("is held back while the fact is hidden from them", () => {
    expect(leaks([secret()])).toBe(true);
    expect(leaks([secret({ knownBy: ["Bram", "Aria"] })])).toBe(false);
    expect(leaks([secret({ status: "retired" })])).toBe(false);
  });
  it("what they saw in that very scene is theirs unless it is a secret", () => {
    expect(leaks([secret({ secret: undefined })])).toBe(false);
    expect(leaks([secret({ secret: undefined })], view, "c2")).toBe(true);
  });
  it("words they know from another fact, and common words, are no leak", () => {
    expect(leaks([secret(), fact("f2", "Vey told Aria: Bram keeps the ledger under the floor.", 2, { knownBy: ["Aria", "Vey"] })])).toBe(false);
    expect(leaks([secret()], { who: "Aria", text: "He was in the middle of the inn." })).toBe(false);
  });
});

describe("the lines a fact was read from", () => {
  const line = LINE.map((m, i) => (i === 12 ? { ...m, text: "Aria wrapped the turquoise heron clasp in oilcloth and buried it beneath the crooked juniper." } : { ...m, text: `They mended the ${["roof", "gate", "cart", "well", "fence"][i % 5]} and spoke of ${["rain", "bread", "wool", "salt"][i % 4]}.` }));
  const st = { chapters: CHAPTERS };
  const near = [2, 1, 3, 4, 5].map((n) => fact("f" + n, n === 2 ? "Aria hid the clasp under a juniper." : `They worked in scene ${n}.`, n));
  const ask = (scanText: string, over: Record<string, any> = {}) => L.ownPassageFor({ line, st, cut: 50, near, scanText, ...over });
  const Q = "Where is the turquoise heron clasp? Beneath the juniper?";
  it("come when the newest message asks about them, not in small talk", () => {
    const r = ask(Q);
    expect(r.text).toContain("oilcloth");
    expect(r.tokens).toBeLessThanOrEqual(200);
    expect(ask("They mended the roof and spoke of rain.")).toBeNull();
  });
  it("not when they are still in the prompt, nor for one who was not there", () => {
    expect(ask(Q, { cut: 15 })).toBeNull();
    expect(ask(Q, { voices: new Set(["bram"]) })).toBeNull();
  });
});
