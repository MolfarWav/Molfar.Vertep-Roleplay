// The memory test without a model (Molfar.Vertep#694 item 1, #447): one made-up story whose record holds facts that were
// replaced, reworded and merged, notes moved from the Dashboard, a secret, a lie, an ended plan and a branch. It checks
// what the prompt would hold and in what order: "where two disagree, the later one is true now" must be true of the list (#689).
import { beforeEach, describe, expect, it } from "bun:test";
import { L, useRoot, readJson, writeJson, story, writeChat, mockHost, tick } from "./rp-memory-m2-kit";

useRoot();
beforeEach(() => writeJson("litopys/config.json", { arcNotice: "done", proposals: "risky" }));

const T0 = 1_700_000_000_000;
/** 60 messages, one a minute. */
const MSGS = story(60).map((m, i) => ({ ...m, at: T0 + i * 60_000 }));
const LINE = L.activeLine(MSGS);
const chapter = (id: string, from: number, to: number) => ({ id, from: "m" + from, to: "m" + to, count: to - from + 1, kind: "scene", text: `What happened from ${from} to ${to}.`, label: id, sig: L.chapterSig(LINE.slice(from - 1, to)), at: 1 });
const CHAPTERS = [chapter("c1", 1, 10), chapter("c2", 11, 20), chapter("c3", 21, 30), chapter("c4", 31, 40)];
const inChapter = (n: number) => ({ from: CHAPTERS[n - 1].from, to: CHAPTERS[n - 1].to, chapter: "c" + n });
const NOWHERE = { from: null, to: null };
const fact = (id: string, text: string, over: Record<string, any> = {}) => ({ id, text, subject: "Aria", knownBy: "all", type: "event", weight: "everyday", pinned: false, status: "active", src: NOWHERE, origin: "chapter", at: 1, updatedAt: 1, ...over });
const record = (facts: any[], over: Record<string, any> = {}) => ({ ...L.emptyChat("c1"), migrated: true, v2fix: true, chapters: CHAPTERS.map((c) => ({ ...c })), facts, counters: { chapter: 4, fact: 50, proposal: 50, arc: 0, habit: 0, turn: 0 }, ...over });
const rewrite = (id: string, target: string, text: string, ch: string, over: Record<string, any> = {}) => ({ id, op: "rewrite", targets: [target], text, reason: "chapter " + ch, chapter: ch, status: "pending", at: 1, ...over });

const insert = (st: any, over: Record<string, any> = {}) =>
  L.buildInsert({ st, line: LINE, dash: null, meta: { userName: "You" }, cfg: { ...L.DEFAULT_CONFIG, budget: 4000 }, scanText: "", speakerName: "Aria", promptCut: 45, ...over })?.text ?? "";
/** The given words in the order the prompt shows them; a word that is not there is left out. */
const order = (text: string, ...words: string[]) => words.filter((w) => text.includes(w)).sort((a, b) => text.indexOf(a) - text.indexOf(b));

const save = (st: any, dash?: Record<string, any>) => {
  writeChat("c1", MSGS as any);
  if (dash) writeJson("dashboard/state/c1.json", { v: 2, chatId: "c1", ...dash });
  writeJson("litopys/chats/c1.json", st);
};
const saved = () => readJson("litopys/chats/c1.json");
const byId = (st: any, id: string) => st.facts.find((f: any) => f.id === id);
/** The worker finds no closed scene to write in these stories, so a tick only tidies the record. */
const settleRecord = () => {
  const m = mockHost({ embed: false });
  try {
    tick(m);
  } catch (e) {
    if (!String(e).includes("no scripted reply")) throw e;
  }
  return saved();
};
const proposals = (body: Record<string, unknown>) => L.handleRoute({ method: "POST", path: "/litopys/proposals", body: { chatId: "c1", ...body } }, mockHost().host);
const facts = (body: Record<string, unknown>) => L.handleRoute({ method: "POST", path: "/litopys/facts", body: { chatId: "c1", ...body } }, mockHost().host);

describe("the later fact is the one that holds now (#689)", () => {
  it("a fact with no known place is shown before the ones that have one", () => {
    const st = record([fact("f1", "Aria waits in the LIGHTHOUSE.", { src: inChapter(3) }), fact("f2", "Aria is in the PHARMACY.", { origin: "dashboard" })]);
    expect(order(insert(st), "LIGHTHOUSE", "PHARMACY")).toEqual(["PHARMACY", "LIGHTHOUSE"]);
  });

  it("a note and a lie the Dashboard hands over stand at the message they were written at", () => {
    save(record([fact("f1", "Aria waits in the LIGHTHOUSE.", { src: inChapter(3) })]), {
      snapshots: { "m2#0": { turn: 1, present: ["Aria"] }, "m60#0": { turn: 50, present: ["Aria", "Bram"] } },
      notebook: { Aria: [{ id: "n1", text: "The player hides in the PHARMACY.", src: "m2#0", turn: 1, weight: "important" }] },
      said: { Aria: [{ id: "s1", kind: "lie", text: "The ship SANK.", src: "m4#0", turn: 2, heardBy: ["Bram"] }] },
    });
    writeJson("litopys/config.json", { arcNotice: "done", proposals: "ask" });
    // a note the user added by hand names a turn and no message
    writeJson("dashboard/notes/c1.json", { added: { Aria: [{ id: "u1", text: "The player limps on the LEFT leg.", turn: 3, tag: "important" }] } });
    const st = settleRecord();
    const placed = (word: string) => st.facts.find((f: any) => f.text.includes(word)).src;
    expect(placed("PHARMACY")).toEqual({ from: "m2", to: "m2" });
    expect(placed("SANK")).toEqual({ from: "m4", to: "m4" });
    expect(placed("LEFT")).toEqual({ from: "m2", to: "m2" });
    expect(order(insert(st), "LIGHTHOUSE", "PHARMACY")).toEqual(["PHARMACY", "LIGHTHOUSE"]);
  });

  it("a merged fact stands where its newest part stood, whichever part is named first", () => {
    const st = record(
      [
        fact("f1", "Aria took the job at the mill.", { src: inChapter(1) }),
        fact("f2", "Aria quarrels with the MILLER.", { src: inChapter(2) }),
        fact("f3", "Aria left the mill for good.", { src: inChapter(4) }),
      ],
      { proposals: [{ id: "p1", op: "merge", targets: ["f1", "f3"], text: "Aria worked at the mill and has LEFT it.", reason: "test", status: "pending", at: 1 }] },
    );
    expect(L.applyRisky(st, { ...L.DEFAULT_CONFIG, proposals: "risky" }, 9)).toBe(1);
    const merged = st.facts.at(-1);
    // it still says where it was first told
    expect(merged.src.chapter).toBe("c1");
    expect(order(insert(st), "MILLER", "LEFT")).toEqual(["MILLER", "LEFT"]);
  });

  it("a reworded fact stands at the chapter that reworded it, and an Undo puts it back", () => {
    const facts0 = [fact("f1", "Oren will not speak to Vesna.", { src: inChapter(1) }), fact("f2", "Oren PACKS for the road.", { src: inChapter(2) })];
    const p = rewrite("p1", "f1", "Oren FORGAVE Vesna.", "c3");
    for (const how of ["quiet", "risky", "accept"]) {
      const st = record(facts0.map((f) => ({ ...f })), { proposals: [{ ...p }], placed: true });
      save(st);
      if (how === "accept") expect(proposals({ id: "p1", op: "accept" }).status).toBe(200);
      else {
        expect((how === "quiet" ? L.applyQuiet : L.applyRisky)(st, { ...L.DEFAULT_CONFIG, proposals: how }, 9)).toBe(1);
        save(st);
      }
      expect(order(insert(saved()), "PACKS", "FORGAVE")).toEqual(["PACKS", "FORGAVE"]);
      if (how === "accept") continue;
      expect(proposals({ id: "p1", op: "undo" }).status).toBe(200);
      expect(byId(saved(), "f1").text).toBe("Oren will not speak to Vesna.");
      expect(byId(saved(), "f1").asOf).toBeUndefined();
    }
  });

  it("what the user writes by hand holds as of the last message", () => {
    save(record([fact("f1", "Aria waits in the LIGHTHOUSE.", { src: inChapter(4) })], { placed: true }));
    expect(facts({ op: "add", text: "Aria is on the FERRY." }).status).toBe(200);
    const st = saved();
    expect(st.facts.at(-1).asOf).toEqual(["m60"]);
    expect(order(insert(st), "LIGHTHOUSE", "FERRY")).toEqual(["LIGHTHOUSE", "FERRY"]);
  });

  it("when the newest message a fact speaks for is deleted, it falls back to the one before", () => {
    const at = L.factPlacer(LINE.slice(0, 25), new Map());
    expect(at(fact("f1", "x", { src: { from: "m1", to: "m10" }, asOf: ["m20", "m40"] }))).toBe(19);
    expect(at(fact("f2", "x"))).toBeUndefined();
  });
});

describe("records made before #689 are put in order once", () => {
  const old = () =>
    record(
      [
        fact("f1", "The player hides in the PHARMACY.", { origin: "dashboard", knownBy: ["Aria"] }),
        fact("f2", "The ship sank.", { origin: "dashboard", type: "belief", holder: "Bram", knownBy: ["Bram"], lie: "s1" }),
        fact("f3", "Oren forgave Vesna.", { src: inChapter(1) }),
        fact("f4", "Aria is on the ferry.", { origin: "user", at: T0 + 30.5 * 60_000 }),
        fact("f5", "part one", { status: "retired", mergedInto: "f7", src: inChapter(1) }),
        fact("f6", "part two", { status: "retired", mergedInto: "f7", src: inChapter(3) }),
        fact("f7", "both parts", { origin: "merge", merges: ["f5", "f6"], src: inChapter(1) }),
        fact("f8", "A note nobody can find any more.", { origin: "dashboard", knownBy: ["Aria"] }),
      ],
      { proposals: [rewrite("p1", "f3", "Oren forgave Vesna.", "c2", { status: "accepted", auto: true, undo: { text: "Oren is furious." } })], fromNotes: ["n1", "n9"], fromLies: ["s1~Bram"] },
    );
  const dash = {
    snapshots: { "m60#0": { turn: 50, present: ["Aria", "Bram"] } },
    notebook: { Aria: [{ id: "n1", text: "The player hides in the PHARMACY.", src: "m6#0", turn: 3, weight: "important" }] },
    said: { Aria: [{ id: "s1", kind: "lie", text: "The ship sank.", src: "m8#0", turn: 4, heardBy: ["Bram"] }] },
  };

  it("finds the note, the lie, the time, the chapter and the parts", () => {
    save(old(), dash);
    const st = settleRecord();
    expect(st.placed).toBe(true);
    expect(byId(st, "f1").src).toEqual({ from: "m6", to: "m6" });
    expect(byId(st, "f2").src).toEqual({ from: "m8", to: "m8" });
    expect(byId(st, "f3").asOf).toEqual(["m20"]);
    expect(byId(st, "f4").asOf).toEqual(["m31"]);
    expect(byId(st, "f7").asOf).toEqual(["m30"]);
    expect(byId(st, "f8").src).toEqual(NOWHERE);
    // no words, status or audience changed
    const plain = (s: any) => s.facts.map(({ src: _s, asOf: _a, ...f }: any) => f);
    expect(plain(st)).toEqual(plain(old()));
    // a rewrite of that time still comes back whole
    expect(proposals({ id: "p1", op: "undo" }).status).toBe(200);
    expect(byId(saved(), "f3")).toMatchObject({ text: "Oren is furious." });
    expect(byId(saved(), "f3").asOf).toBeUndefined();
  });

  it("runs once", () => {
    const st = old();
    const fsx = mockHost().host.fs;
    expect(L.placeOldFacts(fsx, "c1", st, dash, LINE)).toBe(true);
    expect(L.placeOldFacts(fsx, "c1", st, dash, LINE)).toBe(false);
  });
});

describe("a branch knows nothing from after its point (#689)", () => {
  const fork = (st: any, at: string) => L.forkFrom(mockHost().host.fs, st, LINE, at, "k", LINE.slice(0, LINE.findIndex((m: any) => m.id === at) + 1), 9);
  it("leaves a later note behind and keeps an earlier one", () => {
    const st = record([fact("f1", "early", { origin: "dashboard", src: { from: "m6", to: "m6" } }), fact("f2", "late", { origin: "dashboard", src: { from: "m36", to: "m36" } })]);
    expect(fork(st, "m20").facts.map((f: any) => f.text)).toEqual(["early"]);
  });
  it("gets the parts of a merge that was made of later facts too, and the old words of a later rewrite", () => {
    const st = record(
      [
        fact("f1", "Aria took the job.", { src: inChapter(1) }),
        fact("f2", "Aria left the job.", { src: inChapter(4) }),
        fact("f3", "Oren will not speak to Vesna.", { src: inChapter(1) }),
      ],
      { proposals: [{ id: "p1", op: "merge", targets: ["f1", "f2"], text: "Aria had the job and left it.", reason: "test", status: "pending", at: 1 }, rewrite("p2", "f3", "Oren forgave Vesna.", "c4")] },
    );
    expect(L.applyRisky(st, { ...L.DEFAULT_CONFIG, proposals: "risky" }, 9)).toBe(2);
    const live = (s: any) => s.facts.filter((f: any) => f.status === "active").map((f: any) => f.text).sort();
    expect(live(fork(st, "m20"))).toEqual(["Aria took the job.", "Oren will not speak to Vesna."]);
    expect(live(fork(st, "m40"))).toEqual(["Aria had the job and left it.", "Oren forgave Vesna."]);
    // the parent is untouched
    expect(live(st)).toEqual(["Aria had the job and left it.", "Oren forgave Vesna."]);
  });
  it("a part the user retired after the merge does not come back", () => {
    const parts = [fact("f1", "one", { status: "retired", mergedInto: "f3", src: inChapter(1) }), fact("f2", "two", { status: "retired", mergedInto: "f3", src: inChapter(4) })];
    const st = record([...parts, fact("f3", "both", { origin: "merge", merges: ["f1", "f2"], src: inChapter(1), asOf: ["m40"], status: "retired" })]);
    expect(fork(st, "m20").facts.filter((f: any) => f.status === "active")).toEqual([]);
  });
});

describe("who knows what, and what is over", () => {
  const st = () =>
    record([
      fact("f1", "Aria STOLE the ledger.", { knownBy: ["Aria"], secret: true, src: inChapter(1) }),
      fact("f2", "Aria was at HOME that night.", { subject: "Bram", type: "belief", holder: "Bram", knownBy: ["Bram"], prov: { Bram: { how: "told", from: "Aria" } }, src: inChapter(1) }),
      fact("f3", "Aria plans to sail NORTH.", { type: "plan", status: "superseded", src: inChapter(2) }),
      fact("f4", "Aria sailed north and came BACK.", { type: "change", supersedes: "f3", src: inChapter(3) }),
    ]);
  const dash = { snapshots: { "m60#0": { present: ["Aria", "Bram"], turn: 50 } } };
  const voice = (name: string) => insert(st(), { dash, speakerName: name, voices: new Set([name]) });
  it("a secret reaches only the one who keeps it", () => {
    expect(voice("Aria")).toContain("STOLE");
    expect(voice("Bram")).not.toContain("STOLE");
  });
  it("a lie reaches the one who believes it, as something told", () => {
    expect(voice("Bram")).toContain("Bram believes, told by Aria: Aria was at HOME that night.");
    expect(voice("Aria")).not.toContain("HOME");
  });
  it("a plan that ended is gone and its end is there", () => {
    expect(voice("Aria")).toContain("BACK");
    expect(voice("Aria")).not.toContain("NORTH");
  });
});
