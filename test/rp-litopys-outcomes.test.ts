// #580: the outcome check. A plan the characters carried out used to stay a plan to the end of the chat (nothing asked the
// worker to close it), so a done plan came back as a new event. The worker now gets the open plans in their own block and a
// rule to tell how each one ended; the answer rides the rewrite proposal and also turns the plan into an event.
import { describe, expect, it } from "bun:test";
import { L, line, mockHost, readJson, story, useRoot, writeChat, writeJson } from "./rp-memory-m2-kit";

useRoot();

const fact = (id: string, over: Record<string, any> = {}) => ({ id, text: "Fact " + id + " about the old mill.", subject: "Aria", knownBy: "all", type: "event", weight: "everyday", pinned: false, status: "active", src: { from: null, to: null }, origin: "chapter", at: 1, updatedAt: 1, ...over });
const plan = (id: string, over: Record<string, any> = {}) => fact(id, { type: "plan", text: "Aria and Bram agreed to bait the thief with the lantern " + id + ".", ...over });
const chat = (facts: any[], proposals: any[] = []) => {
  const st = L.emptyChat("c1");
  st.migrated = true;
  st.facts = facts;
  st.proposals = proposals;
  st.counters.fact = facts.length;
  st.counters.proposal = proposals.length;
  return st;
};
const ln = line(story(10));
const work = { scene: { from: "m1", to: "m6", fromIdx: 0, toIdx: 5, count: 6, kind: "scene", label: "" }, replaces: null };
const cfg = { ...L.DEFAULT_CONFIG, ...L.DEFAULT_PROMPTS };
const request = (st: any, c: Record<string, unknown> = {}) => L.buildWorkerRequest(st, work, ln, {}, { ...cfg, ...c }, { userName: "You" });
const apply = (st: any, ops: any[]) => L.applyWorkerResult(st, work, L.parseWorkerReply(JSON.stringify({ chapter: { label: "L", text: "T" }, facts: ops })), { now: 9, line: ln, sources: [], cardRules: [], witnesses: ["Aria"] });
const close = (id: string, text: string) => ({ op: "update", id, text, type: "event" });
const prop = (id: string, targets: string[], over: Record<string, any> = {}) => ({ id, op: "rewrite", targets, text: "Aria baited the thief and caught him.", reason: "chapter c1", toType: "event", status: "pending", at: 1, ...over });
const route = (m: any, body: Record<string, unknown>) => L.handleRoute({ method: "POST", path: "/litopys/proposals", body: { chatId: "c1", ...body } }, m.host);

describe("the worker is shown the open plans (#580)", () => {
  it("plans get their own block and the rule, and leave the Known facts", () => {
    const st = chat([fact("f1"), plan("f2"), plan("f3")]);
    const req = request(st);
    const user = req.messages[0].content;
    expect(user).toContain("Open plans\nf2: ");
    expect(user).toContain("f3: ");
    expect(user.split("Known facts\n")[1].split("\n\n")[0]).not.toContain("f2:");
    expect(user).toContain("Known facts\nf1: ");
    expect(req.systemPrompt).toContain("Open plans (check each one)");
    expect(req.systemPrompt).toContain('{"op":"update","id":"f7","text":"how it ended","type":"event"}');
  });

  it("without a plan there is no block, no rule and no extra op shape", () => {
    const req = request(chat([fact("f1")]));
    expect(req.messages[0].content).not.toContain("Open plans");
    expect(req.systemPrompt).not.toContain("Open plans (check each one)");
    expect(req.systemPrompt).not.toContain('"how it ended"');
  });

  it("a scene with only plans still names them as known (a cause or a knows op can point at one)", () => {
    const req = request(chat([plan("f1")]));
    expect(req.systemPrompt).toContain('"op":"knows"');
    expect(req.systemPrompt).toContain("Causes (optional");
  });

  it("a plan of someone who is not in the scene is not shown", () => {
    const req = request(chat([plan("f1", { subject: "Zed", knownBy: ["Zed"] })]));
    expect(req.messages[0].content).not.toContain("Open plans");
  });

  it("pinned plans first, then the newest; at most twelve; a plan whose closure already waits is left out", () => {
    const facts = Array.from({ length: 15 }, (_, i) => plan("f" + (i + 1), { updatedAt: i + 1 }));
    facts[0] = plan("f1", { updatedAt: 1, pinned: true });
    const st = chat(facts, [prop("p1", ["f15"])]);
    const shown = L.openPlansOf(st, facts).map((f: any) => f.id);
    expect(shown).toHaveLength(L.OPEN_PLANS_MAX);
    expect(shown[0]).toBe("f1");
    expect(shown).not.toContain("f15");
    expect(shown[1]).toBe("f14");
  });
});

describe("a closing update (#580)", () => {
  it("an update with type event on a plan becomes a rewrite proposal that carries toType, and is counted", () => {
    const st = chat([plan("f1")]);
    apply(st, [close("f1", "Aria and Bram baited the thief with the lantern and caught him.")]);
    expect(st.proposals).toHaveLength(1);
    expect(st.proposals[0]).toMatchObject({ op: "rewrite", targets: ["f1"], toType: "event", status: "pending", text: "Aria and Bram baited the thief with the lantern and caught him." });
    expect(st.worker.facts.closed).toBe(1);
    // nothing changes until the proposal is accepted
    expect(st.facts[0].type).toBe("plan");
  });

  it("a closure that nearly repeats the plan is still proposed: the type is the change", () => {
    const st = chat([plan("f1", { text: "Aria and Bram agreed to bait the thief with the lantern." })]);
    apply(st, [close("f1", "Aria and Bram agreed to bait the thief with the lantern.")]);
    expect(st.proposals[0]).toMatchObject({ toType: "event" });
  });

  it("an ordinary update of a plan keeps the plan; a closing update of an event is an ordinary rewrite", () => {
    const st = chat([plan("f1"), fact("f2", { text: "Aria hid the key under the stone by the well." })]);
    apply(st, [{ op: "update", id: "f1", text: "Aria and Bram will bait the thief at midnight, not at dusk." }, close("f2", "Aria hid the key under the stone by the well, and Bram found it there.")]);
    const by = Object.fromEntries(st.proposals.map((p: any) => [p.targets[0], p]));
    expect(by.f1.toType).toBeUndefined();
    expect(by.f2.toType).toBeUndefined();
    expect(st.worker.facts.closed).toBeUndefined();
  });

  it("the same closure is not proposed twice while one waits", () => {
    const st = chat([plan("f1")]);
    apply(st, [close("f1", "Aria and Bram baited the thief and caught him at the mill gate.")]);
    apply(st, [close("f1", "Aria and Bram baited the thief and caught him at the mill gate.")]);
    expect(st.proposals).toHaveLength(1);
  });
});

describe("accepting a closure (#580)", () => {
  const cfgRisky = { proposals: "risky", pinLimit: 5 };

  it("risky mode applies it with an Undo: new text, type event; a pinned plan waits", () => {
    const st = chat([plan("f1"), plan("f2", { pinned: true })], [prop("p1", ["f1"]), prop("p2", ["f2"])]);
    expect(L.applyRisky(st, cfgRisky, 100)).toBe(1);
    const f1 = st.facts.find((f: any) => f.id === "f1");
    expect(f1).toMatchObject({ type: "event", text: "Aria baited the thief and caught him." });
    expect(st.proposals[0]).toMatchObject({ status: "accepted", auto: true, undo: { type: "plan" } });
    expect(st.facts.find((f: any) => f.id === "f2").type).toBe("plan");
    expect(st.proposals[1]).toMatchObject({ status: "pending", why: "protected" });
  });

  it("quiet mode applies it too, and leaves a pinned plan", () => {
    const st = chat([plan("f1"), plan("f2", { pinned: true })], [prop("p1", ["f1"]), prop("p2", ["f2"])]);
    expect(L.applyQuiet(st, { proposals: "quiet", pinLimit: 5 }, 100)).toBe(1);
    expect(st.facts.find((f: any) => f.id === "f1").type).toBe("event");
    expect(st.facts.find((f: any) => f.id === "f2").type).toBe("plan");
  });

  it("a closure whose text equals the plan's is still applied (the type changes)", () => {
    const same = "Aria and Bram agreed to bait the thief.";
    const st = chat([plan("f1", { text: same })], [prop("p1", ["f1"], { text: same })]);
    expect(L.applyRisky(st, cfgRisky, 100)).toBe(1);
    expect(st.facts[0].type).toBe("event");
  });

  it("ask mode leaves everything waiting", () => {
    const st = chat([plan("f1")], [prop("p1", ["f1"])]);
    expect(L.applyRisky(st, { proposals: "ask" }, 1)).toBe(0);
    expect(L.applyQuiet(st, { proposals: "ask" }, 1)).toBe(0);
    expect(st.facts[0].type).toBe("plan");
  });

  it("the user's yes in the Library turns the plan into an event; Undo of an automatic closure brings the plan back", () => {
    writeChat("c1", story(5), { updatedAt: Date.now() });
    const m = mockHost();
    const st = chat([plan("f1"), plan("f2")], [prop("p1", ["f1"]), prop("p2", ["f2"], { text: "Aria baited the thief at the gate." })]);
    L.applyRisky(st, cfgRisky, 100);
    writeJson("litopys/chats/c1.json", st);
    // p1 and p2 were both applied by risky mode; take p2 back, then ask for a new closure and accept it by hand
    expect(route(m, { op: "undo", id: "p2" }).status).toBe(200);
    let after = readJson("litopys/chats/c1.json");
    expect(after.facts.find((f: any) => f.id === "f2")).toMatchObject({ type: "plan", text: "Aria and Bram agreed to bait the thief with the lantern f2." });
    after.proposals.push(prop("p3", ["f2"], { text: "Aria baited the thief at the gate." }));
    writeJson("litopys/chats/c1.json", after);
    expect(route(m, { op: "accept", id: "p3" }).status).toBe(200);
    after = readJson("litopys/chats/c1.json");
    expect(after.facts.find((f: any) => f.id === "f2")).toMatchObject({ type: "event", text: "Aria baited the thief at the gate.", edited: true });
    // a closed plan is not listed as open any more
    expect(L.openPlansOf(after, after.facts).map((f: any) => f.id)).toEqual([]);
  });
});
