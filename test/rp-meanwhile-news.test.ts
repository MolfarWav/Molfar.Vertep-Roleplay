/**
 * Off-screen news reaches the scene (the queue of plugins/meanwhile): what may be brought and how, when, what the reply is told, how the
 * Dashboard says whether the player learned it, and that a swipe, a deleted message and the player's own say are honoured.
 */
import { describe, expect, it } from "bun:test";
// @ts-expect-error plain JS plugin
import * as mw from "../plugins/meanwhile/plugin.js";
// @ts-expect-error plain JS plugin
import * as D from "../plugins/relations/plugin.js";
// @ts-expect-error plain JS plugin
import * as L from "../plugins/litopys/plugin.js";

type Json = any;
const CHAT = "c1";
const person = (id: string, name: string, more: Json = {}) => ({ id, kind: "person", name, aliases: [], src: "seen", ...more });
const PEOPLE = [
  person("user", "Marko", { src: "persona" }), person("p1", "Ada", { src: "card", card: "ada" }), person("p2", "Bram"), person("p3", "Cora", { src: "card", card: "cora" }), person("p4", "Orysia"),
  { id: "l1", kind: "place", name: "the mill", aliases: [] }, { id: "l2", kind: "place", name: "the harbour", aliases: [] },
];
const RING = "Ada sold her mother's silver ring to the moneylender at the harbour.";
const event = (id: string, more: Json = {}) => ({ id, who: ["p1"], what: RING, where: "l2", whereName: "the harbour", when: "noon", witnesses: ["p4"], visibility: "local", effects: [], afterKey: "a1#0", at: 1, status: "active", ...more });
const user = (id: string, text = "I sit down.") => ({ id, role: "user", name: "Marko", text, swipe: 0 });
const reply = (id: string, text = "Cora pours the tea and looks at the river.", swipe = 0) => ({ id, role: "char", name: "Cora", text, swipe, swipes: Array.from({ length: swipe + 1 }, () => text) });
const snap = (more: Json = {}) => ({ at: 1, turn: 1, clock: { day: 3, time: "18:00", place: "the mill" }, present: ["Marko", "Cora", "Orysia"], chars: { Cora: {} }, scene: { new: false, direction: "domestic" }, ...more });

function makeHost(o: { msgs?: Json[]; events?: Json[]; rumours?: Json[]; config?: Json; snaps?: Json; state?: Json; meta?: Json } = {}) {
  const msgs = o.msgs ?? [reply("a1"), user("u1")];
  const files: Record<string, string> = {
    "chats/c1.meta.json": JSON.stringify({ id: CHAT, characterId: "cora", ...o.meta }),
    "chats/c1.jsonl": msgs.map((m) => JSON.stringify(m)).join("\n"),
    "registry/c1.json": JSON.stringify({ v: 1, chatId: CHAT, next: { p: 9, o: 1, l: 3 }, apart: [], suggest: [], entities: PEOPLE }),
    "dashboard/state/c1.json": JSON.stringify({ personIds: {}, snapshots: o.snaps ?? { "a1#0": snap() } }),
    "meanwhile/config.json": JSON.stringify({ enabled: true, spoilers: "all", ...o.config }),
    "meanwhile/state/c1.json": JSON.stringify({ v: 1, chatId: CHAT, next: 9, passes: [], events: o.events ?? [event("m1")], rumours: o.rumours ?? [], log: [], ...o.state }),
  };
  const fs = {
    read: (p: string) => { if (files[p] === undefined) throw new Error("no " + p); return files[p]!; },
    write: (p: string, t: string) => void (files[p] = t),
    exists: (p: string) => files[p] !== undefined,
    list: () => ["c1.json"],
    remove: (p: string) => void delete files[p],
  };
  const host = { fs, log: () => {}, llm: { results: {}, request: () => {} } };
  const set = (list: Json[]) => (files["chats/c1.jsonl"] = list.map((m) => JSON.stringify(m)).join("\n"));
  const snaps = (s: Json) => (files["dashboard/state/c1.json"] = JSON.stringify({ personIds: {}, snapshots: s }));
  const state = () => JSON.parse(files["meanwhile/state/c1.json"]!);
  const send = (op = "send", more: Json = {}, text = "I sit down.") => {
    const out = mw.llmRequest({ key: "reply", request: { sessionId: CHAT, messages: [{ role: "system", content: "S" }, { role: "assistant", content: "…" }, { role: "user", content: text }] }, turn: { op, speakerName: "Cora", ...more } }, host);
    return out ? (out.promptSources.parts[0].text as string) : "";
  };
  const route = (method: string, path: string, body?: Json) => mw.handleRoute({ method, path, body, query: { chatId: CHAT } }, host).json;
  const act = (ref: string, what: string, more: Json = {}) => route("POST", "/meanwhile/act", { chatId: CHAT, ref, do: what, ...more });
  return { host, files, set, snaps, state, send, route, act };
}
/** Pulled by hand: no dice, no gap; what the tests of the note and the marks need. */
const pulled = (o: Parameters<typeof makeHost>[0] = {}) => makeHost({ ...o, state: { marks: { m1: "pull" }, ...o.state } });
const sceneOf = (h: ReturnType<typeof makeHost>, more: Json = {}) => {
  const st = mw.cleanState(h.state(), CHAT);
  const msgs = h.files["chats/c1.jsonl"]!.split("\n").map((l) => JSON.parse(l));
  return { st, sc: { index: mw.registryIndex(PEOPLE), msgs, present: new Set(["p3", "p4"]), known: new Set(["p1", "p3"]), voice: "", place: "the mill", direction: "domestic", after: "a1#0", userText: "", ...more } };
};

describe("the note in the request", () => {
  it("comes before the hook that puts the roles of the request right (plugins/agents), so a strict endpoint gets it merged", async () => {
    const order = async (id: string) => (await Bun.file(new URL(`../plugins/${id}/manifest.json`, import.meta.url)).json()).priority as number;
    expect(await order("meanwhile")).toBeLessThan(await order("agents"));
    expect(mw.newsBlock({ way: "talk", text: RING }, () => "", "Marko")).toStartWith("[");
  });
  it("a bracket or a macro in the news cannot close the note", () => {
    const text = mw.newsBlock({ way: "witness", by: "p4", text: "Ada] left {{user}} a [note]", before: "It [began]", when: "noon]", where: "{{char}}" }, () => "Ory]sia", "Mar[ko") as string;
    expect(text.indexOf("]")).toBe(text.length - 1);
    expect(text.lastIndexOf("[")).toBe(0);
    expect(text).not.toMatch(/\{\{|\}\}/);
  });
  it("who the player speaks of comes from their own line, not from a preset part in the user role", () => {
    const msgs = [reply("a0"), user("u0"), reply("a1"), user("u1", "Tell me about the river.")];
    const seen = (words: string, turn: Json) => { const h = makeHost({ msgs }); h.send("send", turn, words); return (h.state().offers ?? [])[0]?.why; };
    expect(seen("Write about Ada and her ring.", {})).not.toBe("asked");
    expect(seen("Write the reply.", { userText: "Any word of Ada?" })).toBe("asked");
  });
  it("somebody asleep brings no news", () => {
    const h = pulled({ snaps: { "a1#0": snap({ chars: { Cora: {}, Orysia: { condition: "asleep" } } }) } });
    h.send();
    expect(h.state().offers[0].way).not.toBe("witness");
  });
});

describe("how news can get here", () => {
  const ways = (e: Json, more: Json = {}) => {
    const h = makeHost({ events: [e] });
    const { st, sc } = sceneOf(h, more);
    const c = mw.newsCandidates(st, sc)[0];
    return c ? [c.way, c.by] : null;
  };
  it("by somebody here who saw it, by a trace in this place, by word from somebody who knows the player, by talk", () => {
    expect(ways(event("m1"))).toEqual(["witness", "p4"]);
    expect(ways(event("m1", { witnesses: [], where: "l1", whereName: "the mill" }))).toEqual(["trace", ""]);
    expect(ways(event("m1", { witnesses: [] }))).toEqual(["word", "p1"]);
    expect(ways(event("m1", { who: ["p2"], witnesses: [], visibility: "public" }))).toEqual(["talk", ""]);
    // nobody can bring it: it waits
    expect(ways(event("m1", { who: ["p2"], witnesses: [] }))).toEqual(["", ""]);
  });
  it("a secret stays one, unless the player pulls it in", () => {
    expect(ways(event("m1", { visibility: "secret" }))).toBeNull();
    const h = pulled({ events: [event("m1", { visibility: "secret" })] });
    expect(h.send()).toContain(RING);
  });
  it("in a group only the speaker's own knowledge is theirs to tell", () => {
    expect(ways(event("m1"), { voice: "p3" })).toEqual(["word", "p1"]);
    expect(ways(event("m1"), { voice: "p4" })).toEqual(["witness", "p4"]);
  });
  it("a rumour comes in its carrier's own version", () => {
    const h = makeHost({ events: [], rumours: [{ id: "r1", about: "f3", subject: "p1", visibility: "local", quiet: 0, status: "active", carriers: [{ who: "p2", from: "", text: "Ada pawned a ring.", truth: "true", key: "a1#0" }, { who: "p4", from: "p2", text: "Ada pawned a stolen crown.", truth: "twisted", key: "a1#0" }] }] });
    const { st, sc } = sceneOf(h);
    const c = mw.newsCandidates(st, sc)[0];
    expect([c.way, c.by, c.text]).toEqual(["hearsay", "p4", "Ada pawned a stolen crown."]);
  });
  it("only the newest step of a chain is news, and it brings the untold steps before it", () => {
    const h = makeHost({ events: [event("m1"), event("m2", { what: "The moneylender shows the ring to the whole tavern.", continues: "m1" })] });
    const { st, sc } = sceneOf(h);
    const list = mw.newsCandidates(st, sc);
    expect(list.map((c: Json) => c.ref)).toEqual(["m2"]);
    expect([list[0].with, list[0].before]).toEqual([["m1"], RING]);
  });
});

describe("when it comes", () => {
  const pick = (o: Json = {}, cfg: Json = {}, sc: Json = {}) => {
    const s = sceneOf(makeHost(o), sc);
    return mw.pickNews(s.st, s.sc, mw.cleanConfig({ enabled: true, ...cfg }));
  };
  // a chat id whose roll is under or over the threshold, found by trying: the roll itself is a plain hash
  const roll = mw.rollFrom(CHAT + "|a1#0|news") as number;
  it("on a roll of the dice, the same for a reply and its swipe", () => {
    const p = pick();
    expect([p.got, p.need]).toEqual([roll, 60]);
    expect(p.hold ?? "").toBe(roll > 60 ? "roll" : "");
    const many = Array.from({ length: 400 }, (_, i) => mw.rollFrom("chat|m" + i + "#0|news") as number);
    expect(Math.min(...many)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...many)).toBeLessThanOrEqual(100);
    const hit = many.filter((x) => x <= 60).length / many.length;
    expect(hit).toBeGreaterThan(0.5);
    expect(hit).toBeLessThan(0.7);
  });
  it("at once when the player asks after somebody in it, not when they speak to somebody here", () => {
    expect(pick({}, {}, { userText: "Any word of Ada?" })).toMatchObject({ why: "asked", item: { ref: "m1" } });
    expect(pick({}, {}, { userText: "Orysia, sit down." }).why ?? "roll").toBe("roll");
  });
  it("never in a fight or an intimate scene, unless pulled", () => {
    expect(pick({}, {}, { direction: "combat" })).toMatchObject({ hold: "scene", scene: "combat" });
    expect(pick({}, {}, { direction: "explicit", userText: "Ada?" }).hold).toBe("scene");
    expect(pick({ state: { marks: { m1: "pull" } } }, {}, { direction: "combat" }).why).toBe("pulled");
  });
  it("with a gap after the last one, never with the rate at never, only on a yes with Ask me first", () => {
    const offers = [{ id: "n1", ref: "m7", way: "witness", by: "p4", for: "a0#0", text: "x", reply: "a1#0", result: "told" }];
    expect(pick({ state: { offers } })).toMatchObject({ hold: "gap", left: 3 });
    expect(pick({ state: { offers } }, { news: "rare" })).toMatchObject({ hold: "gap", left: 8 });
    expect(pick({}, { news: "never" }).hold).toBe("off");
    expect(pick({}, { newsAsk: true }, { userText: "Ada?" }).hold).toBe("ask");
    expect(pick({ state: { marks: { m1: "yes" } } }, { newsAsk: true }).why).toBe("approved");
  });
  it("a second time right away when it did not sound, then it is let go", () => {
    const no = (id: string) => ({ id, ref: "m1", way: "witness", by: "p4", for: "x" + id + "#0", text: RING, reply: "a1#0", result: "no" });
    expect(pick({ state: { offers: [no("n1")] } })).toMatchObject({ why: "retry", try: 2 });
    expect(pick({ state: { offers: [no("n1"), no("n2")] } }).hold).toBe("nothing");
  });
  it("not after forty replies", () => {
    const msgs = [reply("a1"), ...Array.from({ length: 41 }, (_, i) => reply("b" + i))];
    expect(pick({ msgs }).hold).toBe("nothing");
  });
});

describe("the note in the reply", () => {
  it("says what, who brings it and how, right before the player's words", () => {
    const h = pulled();
    const out = mw.llmRequest({ key: "reply", request: { sessionId: CHAT, messages: [{ role: "system", content: "S" }, { role: "user", content: "Hi" }] }, turn: { op: "send" } }, h.host);
    expect(out.messages.map((m: Json) => m.role)).toEqual(["system", "system", "user"]);
    const text = out.messages[1].content as string;
    expect(text).toContain(RING);
    expect(text).toContain("Marko does not know this yet");
    expect(text).toContain("Orysia saw or heard this");
    expect(text).toContain("noon, the harbour");
    expect(out.promptSources.parts[0]).toMatchObject({ kind: "plugin", label: "Meanwhile · news" });
  });
  it("fits the room reserved for it at its longest", () => {
    const long = "The moneylender's boy ran over the bridge with the ledger under his coat. ".repeat(5).slice(0, 299);
    for (const way of ["witness", "hearsay", "murmur", "trace", "word", "talk"]) {
      const text = mw.newsBlock({ way, by: "p1", text: long, before: long, when: "late in the evening", where: "the harbour" }, () => "Oleksandra Hordiienko", "Maksymilian") as string;
      expect(Math.ceil(text.length / 4)).toBeLessThanOrEqual(mw.NEWS_BLOCK_TOKENS);
    }
  });
  it("is nothing with Meanwhile off, with the part switched off on the board, for a continue and for impersonate", () => {
    expect(pulled({ config: { enabled: false } }).send()).toBe("");
    expect(pulled({ meta: { promptBoard: { off: ["plugin:meanwhile"] } } }).send()).toBe("");
    expect(pulled().send("continue")).toBe("");
    expect(pulled().send("impersonate")).toBe("");
  });
});

describe("whether it sounded", () => {
  const after = [reply("a1"), user("u1"), reply("a2", "Orysia leans in.")];
  it("the Dashboard's word counts: told marks the event, the player's character knows it from then on", () => {
    const h = pulled();
    h.send();
    h.set(after);
    h.snaps({ "a1#0": snap(), "a2#0": snap({ news: { ref: "m1", told: true } }) });
    expect(h.route("GET", "/meanwhile/state").marks).toMatchObject([{ key: "a2#0", ref: "m1", way: "witness", by: "Orysia", text: RING }]);
    expect(h.state().events[0].toldUser).toBe("news:n1");
    const facts = L.meanwhileFacts(h.host.fs, CHAT, null, { keys: new Set(["a1#0", "u1#0", "a2#0"]) });
    expect(facts[0].knownBy).toContain("Marko");
    expect(h.route("GET", "/meanwhile/state").events[0]).toMatchObject({ news: "told", told: { way: "witness", by: "Orysia" } });
  });
  it("without its word the reply's own words are compared, when the next reply is built", () => {
    const h = pulled();
    h.send();
    h.set([...after.slice(0, 2), reply("a2", "Orysia lowers her voice: Ada sold that silver ring, her mother's, to the moneylender."), user("u2")]);
    h.send();
    expect(h.state().offers[0]).toMatchObject({ result: "told", judged: "words" });
    const quiet = pulled();
    quiet.send();
    quiet.set([...after, user("u2")]);
    expect(quiet.send()).toContain(RING);
    expect(quiet.state().offers.map((o: Json) => [o.result, o.try])).toEqual([["no", 1], ["", 2]]);
  });
  it("a swipe is offered the same news; the mark goes with the swipe that told it", () => {
    const h = pulled();
    const first = h.send();
    h.set(after);
    h.snaps({ "a1#0": snap(), "a2#0": snap({ news: { ref: "m1", told: true } }) });
    h.route("GET", "/meanwhile/state");
    expect(h.send("swipe", { targetId: "a2" })).toBe(first);
    expect(h.state().offers).toHaveLength(1);
    h.set([...after.slice(0, 2), reply("a2", "Cora yawns.", 1)]);
    h.snaps({ "a1#0": snap(), "a2#0": snap({ news: { ref: "m1", told: true } }), "a2#1": snap({ news: { ref: "m1", told: false } }) });
    expect(h.route("GET", "/meanwhile/state").marks).toEqual([]);
    expect(h.state().events[0].toldUser).toBeUndefined();
  });
  it("a deleted reply takes the offer's answer back", () => {
    const h = pulled();
    h.send();
    h.set(after);
    h.snaps({ "a1#0": snap(), "a2#0": snap({ news: { ref: "m1", told: true } }) });
    h.route("GET", "/meanwhile/state");
    h.set(after.slice(0, 2));
    expect(h.route("GET", "/meanwhile/state").events[0].news).toBe("way");
  });
  it("a letter's own mark is left alone", () => {
    const h = makeHost({ events: [event("m1", { toldUser: "letter-1" })], state: { offers: [{ id: "n1", ref: "m2", way: "talk", by: "", for: "a1#0", text: "x", result: "" }] } });
    h.route("GET", "/meanwhile/state");
    expect(h.state().events[0].toldUser).toBe("letter-1");
  });
});

describe("the player's say", () => {
  it("written again without the news: that reply gets no note, the news goes back to the queue", () => {
    const h = pulled();
    h.send();
    h.set([reply("a1"), user("u1"), reply("a2")]);
    h.snaps({ "a1#0": snap(), "a2#0": snap({ news: { ref: "m1", told: true } }) });
    h.route("GET", "/meanwhile/state");
    expect(h.act("", "without", { key: "a2#0" })).toEqual({ ok: true });
    expect(h.send("swipe", { targetId: "a2" })).toBe("");
    h.set([reply("a1"), user("u1"), reply("a2", "Cora yawns.", 1), user("u2")]);
    h.route("GET", "/meanwhile/state");
    expect(h.state().events[0].toldUser).toBeUndefined();
    // turned down: the earlier "pull it in" does not bring it straight back, a new one does
    expect(h.state().marks).toEqual({});
    h.act("m1", "pull");
    expect(h.send()).toContain(RING);
  });
  it("let it be, take it out of the story, put it back", () => {
    const h = makeHost({ rumours: [{ id: "r1", about: "m1", subject: "p1", visibility: "local", quiet: 0, status: "active", carriers: [{ who: "p4", from: "", text: "Ada pawned a ring.", truth: "true", key: "a1#0" }] }] });
    h.act("m1", "fade");
    expect(h.route("GET", "/meanwhile/state").events[0]).toMatchObject({ news: "gone", mark: "fade" });
    h.act("m1", "back");
    expect(h.route("GET", "/meanwhile/state").events[0].mark).toBeUndefined();
    h.act("m1", "drop");
    const gone = h.route("GET", "/meanwhile/state");
    expect([gone.events, gone.rumours, gone.removed]).toEqual([[], [], [{ id: "m1", who: ["Ada"] }]]);
    expect(L.meanwhileFacts(h.host.fs, CHAT, null, {})).toEqual([]);
    h.act("m1", "restore");
    const back = h.route("GET", "/meanwhile/state");
    expect([back.events.length, back.rumours.length, back.removed]).toEqual([1, 1, []]);
    expect(h.act("m99", "pull")).toEqual({ ok: false, reason: "gone" });
  });
  it("a person who only looks like the player is told apart", () => {
    const h = makeHost();
    const reg = JSON.parse(h.files["registry/c1.json"]!);
    reg.entities.push(person("p5", "Marko Koval"));
    h.files["registry/c1.json"] = JSON.stringify(reg);
    expect(h.act("", "apart", { id: "p5" })).toEqual({ ok: true });
    expect(mw.registryIndex(JSON.parse(h.files["registry/c1.json"]!).entities, JSON.parse(h.files["registry/c1.json"]!).apart).isPlayer("p5")).toBe(false);
  });
});

describe("the state for the window", () => {
  it("under Nothing says only that something is on its way; under Hints who; under Everything the words", () => {
    const view = (spoilers: string) => pulled({ config: { spoilers } }).route("GET", "/meanwhile/state").coming;
    expect(view("none")).toEqual({ item: { ref: "m1", kind: "event", way: "witness" }, why: "pulled", try: 1 });
    expect(view("hints").item).toEqual({ ref: "m1", kind: "event", way: "witness", by: "Orysia", about: ["Ada", "Orysia"] });
    expect(view("all").item.text).toBe(RING);
  });
});

describe("the Dashboard's side", () => {
  const line = [reply("a1"), user("u1"), reply("a2")].map((m) => ({ key: m.id + "#0", msg: m }));
  it("is asked only about a reply that was offered news, and keeps told or no", () => {
    const h = pulled();
    expect(D.newsOffered(h.host.fs, CHAT, line)).toBeNull();
    expect(D.newsRule(null)).toBe("");
    h.send();
    const news = D.newsOffered(h.host.fs, CHAT, line);
    expect(news).toEqual({ ref: "m1", text: RING });
    expect(D.newsRule(news, "Marko")).toContain(RING);
    expect(D.newsTold(news, "Told")).toEqual({ ref: "m1", told: true });
    expect(D.newsTold(news, "no")).toEqual({ ref: "m1", told: false });
    expect(D.newsTold(news, "perhaps")).toBeNull();
    // the reply before it was offered nothing
    expect(D.newsOffered(h.host.fs, CHAT, line.slice(0, 1))).toBeNull();
  });
});

describe("events that go on", () => {
  const ctx = (open: Json[]) => ({ index: mw.registryIndex(PEOPLE), present: new Set(["p3"]), fronts: [], open });
  const raw = (more: Json = {}) => ({ who: ["p1"], what: "Ada comes back for the ring and finds the shop shut.", where: "l2", when: "", witnesses: [], visibility: "local", effects: [], ...more });
  it("the pass is given the unfinished ones, and one of its events may take one a step on", () => {
    const open = mw.openEvents([event("m1"), event("m2", { who: ["p3"] })], (id: string) => id !== "p3");
    expect(open).toEqual([{ id: "m1", who: ["p1"], what: RING, step: 1 }]);
    expect(mw.buildPrompt({ k: 2, open }).user).toContain('"continues":"m1"');
    const built = mw.buildEvents([raw({ continues: "m1" })], ctx(open), { next: 3, afterKey: "a1#0" });
    expect(built.events[0].continues).toBe("m1");
    // an id it was not given, or other people: an event of its own
    expect(mw.buildEvents([raw({ continues: "m9" })], ctx(open), { next: 3 }).events[0].continues).toBeUndefined();
    expect(mw.buildEvents([raw({ who: ["p2"], continues: "m1" })], ctx(open), { next: 3 }).events[0].continues).toBeUndefined();
  });
  it("the third step is the last", () => {
    const chain = [event("m1"), event("m2", { continues: "m1" }), event("m3", { continues: "m2" })];
    expect(mw.openEvents(chain, () => true)).toEqual([]);
    expect(mw.openEvents(chain.slice(0, 2), () => true)[0]).toMatchObject({ id: "m2", step: 2 });
    expect(mw.buildPrompt({ k: 2, open: mw.openEvents(chain.slice(0, 2), () => true) }).user).toContain("its next step ends it");
  });
});
