/**
 * #691: the record follows the chat. Facts leave with the text they were read from (an edited scene, deleted messages), an answer
 * written for a text that changed meanwhile is not kept, a scene the model refuses does not stop the others, a stale chapter is
 * always picked again, an answer is not lost to a chat that became newer, and a long scene is cut into whole parts.
 */
import { beforeEach, describe, expect, it } from "bun:test";
import { A, L, type Msg, type Reply, U, chapterReply, mockHost, readJson, story, tick, useRoot, writeChat, writeDash, writeJson } from "./rp-memory-m2-kit";

useRoot();
beforeEach(() => writeJson("litopys/config.json", { arcMode: "off", proposals: "risky", habits: false }));

const saved = (id = "c1") => readJson(`litopys/chats/${id}.json`);
const active = (st: any) => st.facts.filter((f: any) => f.status === "active").map((f: any) => f.text);
const add = (text: string, over: Record<string, unknown> = {}) => ({ op: "add", text, subject: "Aria", knownBy: "all", ...over });
/** A scene of ten messages each: a new scene flag on the first message of the next. */
const TEN = (n: number) => Object.fromEntries(Array.from({ length: Math.floor((n - 1) / 10) }, (_, i) => [`m${(i + 1) * 10 + 1}`, { scene: { new: true } }]));
const with_ = (msgs: Msg[], at: number, text: string) => msgs.map((m, i) => (i === at - 1 ? { ...m, text } : m));
/** Ticks until nothing is asked any more; returns every request sent. */
function run(replies: Reply[], times = replies.length + 2, m = mockHost({ embed: false })) {
  const sent: any[] = [];
  m.replies.push(...replies);
  for (let i = 0; i < times; i++) sent.push(...tick(m).requests);
  return sent;
}
/** The failure wait is over. */
const waited = (id = "c1") => {
  const st = saved(id);
  if (st.worker?.retryAt) st.worker.retryAt = 1;
  writeJson(`litopys/chats/${id}.json`, st);
};
const seed = (msgs: Msg[], over: Record<string, unknown> = {}) => {
  writeChat("c1", msgs);
  writeDash("c1", TEN(msgs.length));
  if (Object.keys(over).length) writeJson("litopys/chats/c1.json", { ...L.emptyChat("c1"), migrated: true, v2fix: true, placed: true, mended: true, ...over });
};
const route = (body: Record<string, unknown>) => L.handleRoute({ method: "POST", path: "/litopys/scenes", body: { chatId: "c1", ...body } }, mockHost().host);

describe("an edited scene", () => {
  it("takes its old facts along; one told again keeps its id, and another scene's facts stay", () => {
    const msgs = story(26);
    seed(msgs);
    run([
      chapterReply("One", "Aria sold the mill.", [add("Aria sold the mill to Bram."), add("Aria limps on the left leg.")]),
      chapterReply("Two", "Aria bought a horse.", [add("Aria bought a grey horse.")]),
    ]);
    expect(active(saved())).toEqual(["Aria sold the mill to Bram.", "Aria limps on the left leg.", "Aria bought a grey horse."]);

    writeChat("c1", with_(msgs, 3, "You buy the mill instead of Bram."));
    const sent = run([chapterReply("One", "Aria kept the mill.", [add("Aria kept the old mill by the river."), add("Aria limps on the left leg.")])]);
    // the worker does not read the facts of the old text as known
    expect(sent).toHaveLength(1);
    expect(sent[0].req.messages[0].content).not.toContain("sold the mill");
    expect(sent[0].req.messages[0].content).toContain("grey horse");
    const st = saved();
    expect(active(st).sort()).toEqual(["Aria bought a grey horse.", "Aria kept the old mill by the river.", "Aria limps on the left leg."]);
    expect(st.facts.find((f: any) => f.text.includes("limps"))).toMatchObject({ id: "f2", status: "active" });
    expect(st.facts.find((f: any) => f.text.includes("sold"))).toMatchObject({ status: "retired", goneWith: "c1" });
  });

  it("leaves what the user wrote, edited or pinned; a pin the worker put by itself is not the user's", () => {
    const msgs = story(16);
    const base = { subject: "Aria", knownBy: "all", type: "event", weight: "key", status: "active", src: { from: "m1", to: "m10", chapter: "c1" }, at: 1, updatedAt: 1 };
    const facts = [
      { id: "f1", text: "by hand", origin: "user", ...base },
      { id: "f2", text: "edited", origin: "chapter", edited: true, ...base },
      { id: "f3", text: "pinned by the user", origin: "chapter", pinned: true, ...base },
      { id: "f4", text: "pinned by the worker", origin: "chapter", pinned: true, ...base },
    ];
    const ch = { id: "c1", from: "m1", to: "m10", count: 10, kind: "scene", text: "Old.", label: "", sig: "other", at: 1 };
    seed(msgs, { chapters: [ch], facts, proposals: [{ id: "p1", op: "pin", targets: ["f4"], status: "accepted", auto: true, chapter: "c1", at: 1 }], counters: { chapter: 1, fact: 4, proposal: 1, arc: 0, habit: 0, turn: 0 } });
    run([chapterReply("One", "New.")]);
    expect(active(saved())).toEqual(["by hand", "edited", "pinned by the user"]);
  });

  it("takes back what it did to facts of other scenes: a rewording, a retire, a replaced change, a merge", () => {
    const src = (n: number) => ({ from: `m${n * 10 - 9}`, to: `m${n * 10}`, chapter: "c" + n });
    const f = (id: string, text: string, n: number, over: Record<string, unknown> = {}) => ({ id, text, subject: "Aria", knownBy: "all", type: "event", weight: "everyday", pinned: false, status: "active", origin: "chapter", src: src(n), at: 1, updatedAt: 1, ...over });
    const st: any = {
      ...L.emptyChat("c1"),
      chapters: [1, 2].map((n) => ({ id: "c" + n, ...src(n), count: 10 })),
      facts: [
        f("f1", "Oren forgave Vesna.", 1),
        f("f2", "Aria owns the mill.", 1, { status: "retired" }),
        f("f3", "Aria has two hands.", 1, { type: "change", status: "superseded" }),
        f("f4", "Aria lost a hand.", 2, { type: "change", supersedes: "f3" }),
        f("f5", "Bram waits.", 1, { status: "retired", mergedInto: "f7" }),
        f("f6", "Bram left.", 2, { status: "retired", mergedInto: "f7" }),
        f("f7", "Bram waited and left.", 1, { origin: "merge", merges: ["f5", "f6"] }),
      ],
      proposals: [
        { id: "p1", op: "rewrite", targets: ["f1"], text: "Oren forgave Vesna.", status: "accepted", auto: true, chapter: "c2", undo: { text: "Oren is furious with Vesna.", asOf: [] } },
        { id: "p2", op: "retire", targets: ["f2"], status: "accepted", auto: true, chapter: "c2", undo: { retired: ["f2"] } },
        { id: "p3", op: "rewrite", targets: ["f5"], text: "x", status: "pending", chapter: "c2" },
      ],
    };
    const out = L.leaveWith(st, ["c2"], 9);
    expect(out.map((x: any) => x.id)).toEqual(["f4"]);
    expect(active(st)).toEqual(["Oren is furious with Vesna.", "Aria owns the mill.", "Aria has two hands.", "Bram waits."]);
    expect(st.facts.find((x: any) => x.id === "f6").status).toBe("retired");
    expect(st.proposals.map((p: any) => p.status)).toEqual(["rejected", "rejected", "expired"]);
  });

  it("finds the facts of a chapter the user deleted by hand once its scene is written anew", () => {
    const msgs = story(16);
    seed(msgs);
    run([chapterReply("One", "Old.", [add("Aria sold the mill to Bram.")])]);
    expect(L.handleRoute({ method: "POST", path: "/litopys/chapters", body: { chatId: "c1", op: "delete", id: "c1" } }, mockHost().host).status).toBe(200);
    // the delete dialog promises that the facts stay
    expect(active(saved())).toHaveLength(1);
    run([chapterReply("One", "Again.")]);
    expect(active(saved())).toHaveLength(1);
    writeChat("c1", with_(msgs, 3, "Nobody sells anything."));
    run([chapterReply("One", "Changed.")]);
    expect(active(saved())).toEqual([]);
  });
});

describe("deleted messages", () => {
  const written = () => {
    const msgs = story(36);
    seed(msgs);
    run([1, 2, 3].map((n) => chapterReply("S" + n, `Scene ${n}.`, [add(`Aria learned secret number ${n} of the abbey.`)])));
    expect(saved().chapters).toHaveLength(3);
    return msgs;
  };
  it("a scene that is gone takes its chapter and its facts, with no model call", () => {
    const msgs = written();
    writeChat("c1", msgs.filter((_, i) => i < 10 || i >= 20));
    expect(run([])).toHaveLength(0);
    const st = saved();
    expect(st.chapters.map((c: any) => c.id)).toEqual(["c1", "c3"]);
    expect(active(st)).toEqual(["Aria learned secret number 1 of the abbey.", "Aria learned secret number 3 of the abbey."]);
    expect(st.activity.at(-1)).toMatchObject({ kind: "chapter.gone", data: { chapters: 1, facts: 1 } });
    // nothing holds the cut
    expect(L.coveredCount(st, L.activeLine(msgs.filter((_, i) => i < 10 || i >= 20)))).toBe(20);
  });
  it("hidden messages are not deleted ones", () => {
    const msgs = written();
    writeChat("c1", msgs.map((m, i) => (i >= 10 && i < 20 ? { ...m, hidden: true } : m)));
    run([]);
    expect(active(saved())).toHaveLength(3);
    expect(saved().chapters).toHaveLength(3);
  });
  it("a chat whose files are not all here yet loses nothing", () => {
    const msgs = written();
    // the meta names a closed part that has not arrived
    writeChat("c1", msgs.slice(20), { transcript: { parts: [{ n: 1, rev: 1, count: 20 }] } });
    try {
      run([]);
    } catch {}
    expect(active(saved())).toHaveLength(3);
  });
});

describe("every stale chapter is picked again", () => {
  const chapter = (line: any[], id: string, from: number, to: number, stale = false) => ({ id, from: line[from - 1].id, to: line[to - 1].id, count: to - from + 1, kind: "scene", text: id, label: id, sig: stale ? "old" : L.chapterSig(line.slice(from - 1, to)), ...(stale ? { stale: true } : {}), at: 1 });
  const cfg = { ...L.DEFAULT_CONFIG, scene: { minMessages: 6, maxMessages: 40 } };
  const line = L.activeLine(story(30));
  const dash = { snapshots: { "m21#0": { scene: { new: true }, present: [] } } };

  it("the second of two chapters in one scene is written over its own messages", () => {
    const st = { ...L.emptyChat("c1"), chapters: [chapter(line, "c1", 1, 10), chapter(line, "c2", 11, 20, true)] };
    expect(L.pickWork(st, line, dash, cfg)).toMatchObject({ replaces: "c2", scene: { from: "m11", to: "m20", count: 10 } });
  });
  it("two stale ones that became one scene are written as one, and the other goes with its facts", () => {
    const st: any = { ...L.emptyChat("c1"), chapters: [chapter(line, "c1", 1, 10, true), chapter(line, "c2", 11, 20, true)] };
    const work = L.pickWork(st, line, dash, cfg);
    expect(work).toMatchObject({ replaces: "c1", absorbs: ["c2"], scene: { from: "m1", to: "m20" } });
    st.facts.push({ id: "f1", text: "Old.", subject: "Aria", knownBy: "all", status: "active", origin: "chapter", src: { from: "m11", to: "m20", chapter: "c2" } });
    L.applyWorkerResult(st, work, L.parseWorkerReply(chapterReply("Both", "New.")), { now: 5, line });
    expect(st.chapters.map((c: any) => [c.id, c.from, c.to])).toEqual([["c1", "m1", "m20"]]);
    expect(active(st)).toEqual([]);
    expect(L.pickWork(st, line, dash, cfg)).toBeNull();
    expect(L.coveredCount(st, line)).toBe(20);
  });
  it("a stale one whose messages another chapter tells goes", () => {
    const st: any = { ...L.emptyChat("c1"), chapters: [chapter(line, "c1", 1, 20), chapter(line, "c2", 11, 15, true)] };
    expect(L.dropGone(st, line, line, 5)).toBe(true);
    expect(st.chapters.map((c: any) => c.id)).toEqual(["c1"]);
  });
  it("three messages left at the end of a closed scene do not stop the cut", () => {
    const st: any = { ...L.emptyChat("c1"), chapters: [chapter(line, "c1", 1, 17)] };
    expect(L.pickWork(st, line, dash, cfg)).toMatchObject({ replaces: null, scene: { from: "m18", to: "m20", count: 3 } });
  });
});

describe("an edit while the model writes", () => {
  it("the answer for the old text is dropped and the scene is asked for again", () => {
    const msgs = story(16);
    seed(msgs);
    const m = mockHost({ embed: false });
    L.onTick({ pluginId: "litopys" }, m.host);
    expect(m.requests).toHaveLength(1);
    writeChat("c1", with_(msgs, 4, "Aria burns the mill down."));
    m.results[m.requests[0].key] = { text: chapterReply("Old", "The mill stands.", [add("The mill stands.")]), model: "x", usage: {} };
    L.onTick({ pluginId: "litopys" }, m.host);
    expect(saved().chapters).toHaveLength(0);
    expect(m.requests).toHaveLength(2);
    expect(m.requests[1].req.messages[0].content).toContain("burns the mill down");
    delete m.results[m.requests[0].key];
    m.results[m.requests[1].key] = { text: chapterReply("New", "The mill burned."), model: "x", usage: {} };
    L.onTick({ pluginId: "litopys" }, m.host);
    const st = saved();
    expect(st.chapters.map((c: any) => c.text)).toEqual(["The mill burned."]);
    expect(L.markStale(st, L.activeLine(with_(msgs, 4, "Aria burns the mill down.")))).toBe(false);
  });
});

describe("a scene the model refuses", () => {
  const NO = "I can't help with that.";
  /** Three tries of the first scene, the wait skipped each time. */
  const refuse = (reply: Reply = NO) => {
    let calls = 0;
    for (let i = 0; i < 3; i++) {
      calls += run([reply], 1).length;
      waited();
    }
    return calls;
  };
  it("is given up on after three tries, the next scenes go on, and the view shows it", () => {
    seed(story(26));
    expect(refuse()).toBe(3);
    const sent = run([chapterReply("Two", "Second.")], 4);
    expect(sent.map((s) => s.key)).toEqual(["lit_c1_m11_m20"]);
    const st = saved();
    expect(st.chapters.map((c: any) => c.from)).toEqual(["m11"]);
    const view = L.chatView(mockHost().host.fs, "c1");
    expect(view.worker).toMatchObject({ next: 0, refused: [{ from: "m1", to: "m10", fromNo: 1, toNo: 10, tries: 3, error: "empty or invalid reply" }] });
    expect(L.handleRoute({ method: "GET", path: "/litopys/chats" }, mockHost().host).json.items[0].worker.refused).toHaveLength(1);
  });
  it("Retry asks for it again; a chapter clears it", () => {
    seed(story(26));
    refuse();
    expect(route({ op: "retry", from: "m1", to: "m10" }).status).toBe(200);
    expect(run([chapterReply("One", "First."), chapterReply("Two", "Second.")]).map((s) => s.key)).toEqual(["lit_c1_m1_m10", "lit_c1_m11_m20"]);
    expect(saved().refused).toEqual([]);
    expect(route({ op: "retry", from: "m1", to: "m10" }).status).toBe(404);
  });
  it("Leave it out keeps the messages out of the record and the cut goes on", () => {
    seed(story(26));
    refuse();
    expect(route({ op: "leave", from: "m1", to: "m10" }).status).toBe(200);
    run([chapterReply("Two", "Second.")]);
    expect(L.coveredCount(saved(), L.activeLine(story(26)))).toBe(20);
  });
  it("an edit of its messages or another model tries again", () => {
    seed(story(26));
    refuse();
    const st = saved();
    const dash = readJson("dashboard/state/c1.json");
    const pick = (msgs: Msg[], model: string) => L.pickWork(st, L.activeLine(msgs), dash, L.DEFAULT_CONFIG, model).scene.from;
    expect(pick(story(26), "chat/model")).toBe("m11");
    expect(pick(with_(story(26), 2, "Aria smiles."), "chat/model")).toBe("m1");
    expect(pick(story(26), "other/model")).toBe("m1");
  });
  it("a connection that is down is not the scene's fault: it waits, as before", () => {
    seed(story(26));
    for (const error of ["429 rate limited", "fetch failed", "connect ECONNREFUSED: connection refused", "503 Service Unavailable"]) {
      run([{ error }], 1);
      waited();
    }
    expect(saved().refused).toBeUndefined();
    expect(run([chapterReply("One", "First."), chapterReply("Two", "Second.")])[0].key).toBe("lit_c1_m1_m10");
  });
  it("a rebuild that cannot write a scene keeps the chapter and the facts it had", () => {
    seed(story(16));
    run([chapterReply("One", "First.", [add("Aria sold the mill to Bram.")])]);
    expect(L.rebuildChat(mockHost().host.fs, "c1", L.loadConfig(mockHost().host.fs)).scenes).toBe(1);
    for (let i = 0; i < 3; i++) {
      run([NO], 1);
      const st = saved();
      if (st.rebuild?.worker) st.rebuild.worker.retryAt = 1;
      writeJson("litopys/chats/c1.json", st);
    }
    run([]);
    const st = saved();
    expect(st.chapters.map((c: any) => c.text)).toEqual(["First."]);
    expect(active(st)).toEqual(["Aria sold the mill to Bram."]);
  });
});

it("an answer is kept when another chat became the newer one", () => {
  const older = story(16);
  writeChat("c1", older, { updatedAt: Date.now() - 5000 });
  writeDash("c1", TEN(16));
  const m = mockHost({ embed: false });
  L.onTick({ pluginId: "litopys" }, m.host);
  expect(m.requests[0].key).toBe("lit_c1_m1_m10");
  writeChat("c2", story(16), { updatedAt: Date.now() + 5000 });
  writeDash("c2", TEN(16));
  m.results[m.requests[0].key] = { text: chapterReply("One", "First."), model: "x", usage: {} };
  L.onTick({ pluginId: "litopys" }, m.host);
  expect(saved("c1").chapters).toHaveLength(1);
});

it("a chat in one place, told as it grows, gets one chapter for every 40 messages", () => {
  const msgs = Array.from({ length: 600 }, (_, i) => (i % 2 ? A("m" + (i + 1), "Aria line " + i) : U("m" + (i + 1), "You line " + i)));
  const dash = { snapshots: { "m2#0": { clock: { day: 1, time: "10:00", place: "Hall" }, present: ["Aria"] } } };
  const st: any = L.emptyChat("c1");
  for (let n = 10; n <= 600; n += 2) {
    const line = L.activeLine(msgs.slice(0, n));
    for (let work = L.pickWork(st, line, dash, L.DEFAULT_CONFIG); work; work = L.pickWork(st, line, dash, L.DEFAULT_CONFIG)) L.applyWorkerResult(st, work, L.parseWorkerReply(chapterReply("P", "Text.")), { now: n, line });
  }
  expect(st.chapters.map((c: any) => c.count)).toEqual(Array(14).fill(40));
});

// what an independent review of the fix found
describe("no message is left without a chapter", () => {
  const ONE_PLACE = { m2: { place: "Hall" } };
  const part = (msgs: Msg[], id: string, from: number, to: number) => ({ id, from: `m${from}`, to: `m${to}`, count: to - from + 1, kind: "part", label: "", text: `Told in ${id}.`, sig: L.chapterSig(L.activeLine(msgs).slice(from - 1, to)), at: 1 });
  const told = (msgs: Msg[]) => {
    const line = L.activeLine(msgs);
    return saved().chapters.map((c: any) => { const r = L.rangeOf(c, line); return [r.fromIdx + 1, r.toIdx + 1]; });
  };
  /** Lets the worker write until it is quiet. */
  const settle = (msgs: Msg[]) => {
    writeChat("c1", msgs);
    return run(Array.from({ length: 12 }, () => chapterReply("Part", "They talk.")), 14).length;
  };

  it("a chapter with borders of its own is written anew whole when one of its messages is edited", () => {
    const msgs = story(210);
    writeDash("c1", ONE_PLACE);
    const chapters = [0, 1, 2, 3, 4].map((i) => part(msgs, `c${i + 1}`, i * 35 + 1, i * 35 + 35));
    writeJson("litopys/chats/c1.json", { ...L.emptyChat("c1"), migrated: true, v2fix: true, placed: true, mended: true, chapters, counters: { chapter: 5, fact: 0, proposal: 0, arc: 0, habit: 0, turn: 0 } });
    settle(msgs);
    const next = with_(msgs, 90, "Aria says otherwise.");
    // chapter 3 lies over the border at 80: one request, not two
    expect(settle(next)).toBe(1);
    expect(told(next)).toEqual([[1, 35], [36, 70], [71, 105], [106, 140], [141, 175], [176, 200]]);
    expect(L.coveredCount(saved(), L.activeLine(next))).toBe(200);
  });

  it("after a deletion the shifted chapters stay whole and nothing gets a chapter of one message", () => {
    let msgs = story(210);
    writeDash("c1", ONE_PLACE);
    settle(msgs);
    msgs = msgs.filter((m) => m.id !== "m10");
    settle(msgs);
    msgs = msgs.map((m) => (m.id === "m100" ? { ...m, text: "Aria says otherwise." } : m));
    settle(msgs);
    msgs = msgs.filter((m) => m.id !== "m81");
    settle(msgs);
    const line = L.activeLine(msgs);
    expect(L.coveredCount(saved(), line)).toBeGreaterThanOrEqual(line.length - 13);
    for (const [from, to] of told(msgs)) expect(to - from).toBeGreaterThanOrEqual(5);
    expect(settle(msgs)).toBe(0);
  });

  it("a chapter the user edited ends where its own messages end: the ones after it are told", () => {
    let msgs = story(30);
    writeDash("c1", { m2: { place: "Hall" }, m12: { place: "Garden" } });
    settle(msgs);
    const id = saved().chapters[0].id;
    expect(L.handleRoute({ method: "POST", path: "/litopys/chapters", body: { chatId: "c1", op: "edit", id, text: "My own words." } }, mockHost().host).status).toBe(200);
    settle(msgs);
    msgs = [...msgs.filter((m) => !["m8", "m9", "m10", "m11"].includes(m.id)), ...story(40).slice(30)];
    writeDash("c1", { m2: { place: "Hall" }, m12: { place: "Garden" }, m32: { place: "Mill" } });
    settle(msgs);
    const line = L.activeLine(msgs);
    const own = saved().chapters.find((c: any) => c.id === id);
    expect(own).toMatchObject({ text: "My own words.", to: "m7", count: 7 });
    // m12 to m31 have a chapter of their own
    expect(told(msgs).some(([from, to]: number[]) => line[from! - 1]!.id === "m12" && line[to! - 1]!.id === "m31")).toBe(true);
  });

  it("a scene left out and then cut shorter does not take the next messages along", () => {
    const msgs = story(130);
    writeDash("c1", ONE_PLACE);
    writeJson("litopys/chats/c1.json", { ...L.emptyChat("c1"), migrated: true, v2fix: true, placed: true, mended: true, skipScenes: [{ from: "m1", to: "m40", count: 40, at: 1 }] });
    const left = msgs.filter((m) => m.id !== "m5");
    settle(left);
    expect(L.coveredCount(saved(), L.activeLine(left))).toBeGreaterThanOrEqual(119);
  });
});

describe("refusals, once more", () => {
  const CLOSED = (error: string) => ({ error: `model error: ${error}` });
  it("a provider's filter counts against the scene though its words speak of a code and of credits", () => {
    expect(L.failureOf("model error: 403 requires moderation. Your input was flagged. No credits were charged.")).toBe("declined");
    expect(L.failureOf("model error: 402 Insufficient credits")).toBe("");
    expect(L.failureOf("connect ECONNREFUSED 127.0.0.1")).toBe("");
    expect(L.failureOf("The request timed out")).toBe("slow");
    expect(L.failureOf("")).toBe("declined");
  });
  it("a request that always runs out of time gives up later than a refusal", () => {
    seed(story(26));
    for (let i = 0; i < L.SLOW_TRIES; i++) {
      run([CLOSED("The request timed out")], 1);
      run([], 1);
      waited();
    }
    expect(saved().refused[0]).toMatchObject({ from: "m1", slow: L.SLOW_TRIES });
    expect(L.pickWork(saved(), L.activeLine(story(26)), readJson("dashboard/state/c1.json"), L.DEFAULT_CONFIG).scene.from).toBe("m11");
  });
  it("many refused scenes are all remembered", () => {
    const msgs = story(306);
    seed(msgs);
    const st = { ...L.emptyChat("c1"), migrated: true, v2fix: true, placed: true, mended: true, refused: Array.from({ length: 24 }, (_, i) => ({ from: `m${i * 10 + 1}`, to: `m${i * 10 + 10}`, sig: L.chapterSig(L.activeLine(msgs).slice(i * 10, i * 10 + 10)), n: 3, at: 1, model: "chat/model", error: "no" })) };
    writeJson("litopys/chats/c1.json", st);
    for (let i = 0; i < 3; i++) {
      run([{ text: "I can't help with that.", model: "x" }], 1);
      run([], 1);
      waited();
    }
    expect(saved().refused.filter((x: any) => x.n >= 3)).toHaveLength(25);
  });
});

describe("the user's word stays", () => {
  const chap = (msgs: Msg[], id: string, from: number, to: number) => ({ id, from: `m${from}`, to: `m${to}`, count: to - from + 1, kind: "scene", label: "", text: id, sig: L.chapterSig(L.activeLine(msgs).slice(from - 1, to)), at: 1 });
  const fact = (id: string, text: string, ch: any, over: Record<string, unknown> = {}) => ({ id, text, subject: "Aria", knownBy: "all", type: "event", weight: "everyday", pinned: false, status: "active", origin: "chapter", src: { from: ch.from, to: ch.to, chapter: ch.id }, at: 1, updatedAt: 1, ...over });
  const post = (path: string, body: Record<string, unknown>) => L.handleRoute({ method: "POST", path, body: { chatId: "c1", ...body } }, mockHost().host);

  it("a fact the user accepted or restored is not taken away with its scene", () => {
    const msgs = story(16);
    const c1 = chap(msgs, "c1", 1, 10);
    const waiting = { id: "p1", op: "add", targets: [], facts: [{ text: "Aria is no longer afraid of Bram.", subject: "Aria", knownBy: "all", type: "change", weight: "key", pinned: false, src: { from: "m1", to: "m10", chapter: "c1" }, origin: "chapter" }], text: "x", why: "change", status: "pending", chapter: "c1", at: 1 };
    seed(msgs, { chapters: [c1], facts: [fact("f1", "Aria owns the mill.", c1, { status: "retired", goneWith: "c1" })], proposals: [waiting], counters: { chapter: 1, fact: 1, proposal: 1, arc: 0, habit: 0, turn: 0 } });
    expect(post("/litopys/proposals", { op: "accept", id: "p1" }).status).toBe(200);
    expect(post("/litopys/facts", { op: "restore", id: "f1" }).status).toBe(200);
    writeChat("c1", with_(msgs, 3, "A typo is mended here."));
    run([chapterReply("One", "New.")]);
    expect(active(saved()).sort()).toEqual(["Aria is no longer afraid of Bram.", "Aria owns the mill."]);
    writeChat("c1", msgs.slice(10));
    run([]);
    expect(active(saved())).toHaveLength(2);
  });

  it("a fact the user edited comes back when a merge that holds it comes apart", () => {
    const msgs = story(26);
    const c1 = chap(msgs, "c1", 1, 10);
    const c2 = chap(msgs, "c2", 11, 20);
    const parts = [fact("f1", "Aria owns the mill.", c1, { status: "retired", mergedInto: "f3" }), fact("f2", "My own words on the mill.", c2, { status: "retired", mergedInto: "f3", edited: true })];
    seed(msgs, { chapters: [c1, c2], facts: [...parts, { ...fact("f3", "Aria owns and rents the mill.", c1), origin: "merge", merges: ["f1", "f2"] }], counters: { chapter: 2, fact: 3, proposal: 0, arc: 0, habit: 0, turn: 0 } });
    writeChat("c1", with_(msgs, 13, "A typo is mended here."));
    run([chapterReply("Two", "New.")]);
    expect(active(saved()).sort()).toEqual(["Aria owns the mill.", "My own words on the mill."]);
  });

  it("a chat file that is behind its list of messages loses nothing", () => {
    const msgs = story(56);
    const chapters = [0, 1, 2, 3, 4].map((i) => chap(msgs, `c${i + 1}`, i * 10 + 1, i * 10 + 10));
    seed(msgs, { chapters, facts: chapters.map((c, i) => fact(`f${i + 1}`, `Fact ${i + 1}.`, c)), counters: { chapter: 5, fact: 5, proposal: 0, arc: 0, habit: 0, turn: 0 } });
    writeChat("c1", msgs.slice(0, 25), { transcript: { v: 1, count: 56, tailSize: 99999, parts: [] } });
    run([]);
    expect(saved().chapters).toHaveLength(5);
    expect(active(saved())).toHaveLength(5);
  });
});
