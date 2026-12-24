/**
 * #575: a pair the card states itself (extensions.molfar_profile.relationships) starts as a pair "from the card" when both people are on the Dashboard,
 * and only when the pair has no edge yet. The relation word becomes a tie; nothing else is guessed. The card's word and tie hold against the
 * sensor's until an event of the story turns the pair (#706).
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import * as R from "../src/lib/pair-ties.js";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dash-inherit-"));
  for (const d of ["chats", "characters/aria", "dashboard", "litopys"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name: "Aria", extensions: { molfar_soul: { v: 1, characters: { Aria: { class: "ally" } } }, molfar_profile: { v: 1, relationships: [{ name: "Bram", relation: "older brother" }, { name: "Cora", relation: "school friend from the old town" }, { name: "Dov", relation: "boss" }, { name: "Eli", relation: "колишній чоловік" }] } } }));
  fs.writeFileSync(path.join(root, "dashboard/config.json"), JSON.stringify({ autoSoul: false }));
});
afterEach(() => {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {}
});

function mockHost(replies: string[] = []) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; req: any }[] = [];
  let pending: { key: string; req: any }[] = [];
  const queue = replies.slice();
  const host = {
    fs: {
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, content: string) => {
        const full = path.resolve(root, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: {
      request: (key: string, req: any) => {
        const s = { key, req };
        requests.push(s);
        pending.push(s);
      },
      results,
      embed: () => {},
      embedResults: {},
    },
    net: { request: () => {}, results: {} },
    log: () => {},
  };
  const answer = () => {
    for (const k of Object.keys(results)) delete results[k];
    for (const { key } of pending) {
      const next = queue.shift();
      if (next === undefined) throw new Error("no scripted reply left for " + key);
      results[key] = { text: next, model: "mock/sensor", usage: { input: 100, output: 20 }, genTimeMs: 42 };
    }
    pending = [];
  };
  return { host, requests, answer, push: (...r: string[]) => queue.push(...r) };
}

function drive(mock: ReturnType<typeof mockHost>, req: { method: string; path: string; body?: unknown; query?: Record<string, string> }) {
  const call: any = { query: {}, ...req };
  for (const k of Object.keys(mock.host.llm.results)) delete (mock.host.llm.results as any)[k];
  let out = P.handleRoute(call, mock.host) as any;
  for (let pass = 0; out?.__llmPending && pass < 3; pass++) {
    if (out.stash) call.stash = out.stash;
    mock.answer();
    out = P.handleRoute(call, mock.host);
  }
  return out;
}
const update = (m: ReturnType<typeof mockHost>, chatId: string) => drive(m, { method: "POST", path: "/dashboard/update", body: { chatId, op: "send" } });
const view = (m: ReturnType<typeof mockHost>, chatId: string) => drive(m, { method: "GET", path: "/dashboard/state", query: { chatId, view: "1" } }).json;
const stateFile = (id: string) => path.join(root, "dashboard/state", id + ".json");
const readStateFile = (id: string) => JSON.parse(fs.readFileSync(stateFile(id), "utf8"));

type Msg = { id: string; role: string; name?: string; text: string; swipe?: number };
const U = (id: string, text: string): Msg => ({ id, role: "user", name: "You", text });
const A = (id: string, text: string): Msg => ({ id, role: "char", name: "Aria", text, swipe: 0 });
function writeChat(id: string, msgs: Msg[], meta: Record<string, unknown> = {}) {
  fs.writeFileSync(path.join(root, "chats", id + ".meta.json"), JSON.stringify({ title: "Chat " + id, characterId: "aria", userName: "You", model: "chat/model", updatedAt: Date.now(), ...meta }));
  fs.writeFileSync(path.join(root, "chats", id + ".jsonl"), msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
}
const link = (from: string, chatId: string) => fs.writeFileSync(path.join(root, "litopys/links.json"), JSON.stringify({ v: 1, links: { [chatId]: { from, at: 1 } } }));
const reply = (o: Record<string, unknown>) => JSON.stringify(o);


describe("tieOfRelation", () => {
  const t = (x: string | undefined) => P.tieOfRelation(x);
  it("maps the words of a card to a tie, first match wins", () => {
    expect(t("older brother")).toEqual({ type: "sibling" });
    expect(t("Sister")).toEqual({ type: "sibling" });
    expect(t("step-mother")).toEqual({ type: "parent" });
    expect(t("his daughter")).toEqual({ type: "child" });
    expect(t("wife")).toEqual({ type: "spouse" });
    expect(t("ex-wife")).toEqual({ type: "ex" });
    expect(t("колишній чоловік")).toEqual({ type: "ex" });
    expect(t("сестра")).toEqual({ type: "sibling" });
    expect(t("мати")).toEqual({ type: "parent" });
    expect(t("her boss")).toEqual({ type: "boss" });
    expect(t("co-worker")).toEqual({ type: "colleague" });
    expect(t("rival")).toEqual({ type: "rival" });
    expect(t("girlfriend")).toEqual({ type: "dating" });
    expect(t("grandmother")).toEqual({ type: "relative" });
  });
  it("keeps what it does not know as `other` with the card's own words, cut to 40 characters; nothing for an empty word", () => {
    expect(t("school friend")).toEqual({ type: "other", label: "school friend" });
    expect(t("x".repeat(80))?.label?.length).toBeLessThanOrEqual(40);
    expect(t("")).toBeNull();
    expect(t(undefined)).toBeNull();
  });
  it("a word that only contains a kind inside another word is not that kind", () => {
    expect(t("brotherhood sworn")).toEqual({ type: "other", label: "brotherhood sworn" });
  });
  it("only known tie types ever come out", () => {
    for (const w of ["brother", "boss", "ex", "random words"]) expect(Object.keys(R.PAIR_TIE_TYPES)).toContain(t(w)!.type);
  });
});

describe("pairs from the card", () => {
  const sensor = (present: string[], extra: Record<string, unknown> = {}) =>
    reply({ present, minutes: 5, chars: Object.fromEntries(present.map((n) => [n, { mood: "calm" }])), ...extra });
  const lastEdges = (id: string) => {
    const s = readStateFile(id);
    return s.snapshots[Object.keys(s.snapshots).at(-1)!].edges as any[];
  };
  const side = (edges: any[], from: string, to: string) => edges.find((e) => e.from === from && e.to === to);

  it("starts a pair for each relation whose person is on the Dashboard, and mirrors a two-sided tie", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram, Cora and Dov are here."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram", "Cora", "Dov"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Aria", "Bram")).toMatchObject({ role: "older brother", ties: [{ type: "sibling" }], origin: "card" });
    expect(side(edges, "Bram", "Aria")).toMatchObject({ ties: [{ type: "sibling" }], origin: "card" });
    expect(side(edges, "Aria", "Cora")).toMatchObject({ ties: [{ type: "other", label: "school friend from the old town" }], origin: "card" });
    expect(side(edges, "Aria", "Cora").role).toBe(""); // the label says it; the role would repeat it
    expect(side(edges, "Cora", "Aria")).toBeUndefined(); // a one-sided tie is not mirrored
    expect(side(edges, "Aria", "Dov")).toMatchObject({ ties: [{ type: "boss" }] });
    expect(side(edges, "Dov", "Aria")).toMatchObject({ ties: [{ type: "subordinate" }] });
    // no closeness and no feeling are guessed
    expect(side(edges, "Aria", "Bram").rung).toBeUndefined();
    expect(side(edges, "Aria", "Bram").feel).toBeUndefined();
  });

  it("starts nothing for a person who is not on the Dashboard, and never makes a person up", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Only Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(edges.map((e: any) => e.from + ">" + e.to).sort()).toEqual(["Aria>Bram", "Bram>Aria"]);
    const text = JSON.stringify(readStateFile("c1"));
    expect(text).not.toContain("Eli");
    expect(text).not.toContain("Dov");
  });

  it("believes the card against the sensor's first word, on both sides, and shows the sensor what the card says (#706)", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"], { edges: [{ from: "Aria", to: "Bram", role: "rival", warmth: "cold", ties: ["rival"] }, { from: "Bram", to: "Aria", role: "boss", warmth: "wary", ties: ["boss"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(side(lastEdges("c1"), "Aria", "Bram")).toMatchObject({ role: "older brother", warmth: "cold", ties: [{ type: "sibling" }], origin: "card" });
    expect(side(lastEdges("c1"), "Bram", "Aria")).toMatchObject({ warmth: "wary", ties: [{ type: "sibling" }], origin: "card" });

    // a quarrel does not make them something else
    fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), JSON.stringify(A("m4", "They argue.")) + "\n" + JSON.stringify(U("m5", "Go on.")) + "\n");
    mock.push(sensor(["Aria", "Bram"], { pairEvents: [{ from: "Aria", to: "Bram", event: "quarrel" }], edges: [{ from: "Aria", to: "Bram", role: "rival", warmth: "cold", ties: ["rival"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    const sent = JSON.stringify(mock.requests.at(-1)!.req);
    expect(sent).toContain("Stated by their character cards");
    expect(sent).toContain("Bram is Aria's older brother");
    expect(side(lastEdges("c1"), "Aria", "Bram")).toMatchObject({ role: "older brother", ties: [{ type: "sibling" }], origin: "card" });
  });

  it("a tie the sensor names on the side the card says nothing about does not rewrite the card's side", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Cora."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Cora"], { edges: [{ from: "Cora", to: "Aria", role: "enemy", warmth: "cold", ties: ["rival"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(side(lastEdges("c1"), "Aria", "Cora").ties).toEqual([{ type: "other", label: "school friend from the old town" }]);
  });

  it("the story turns the pair: from a betrayal on, in the same report already, the sensor's words count", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Dov."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Dov"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(side(lastEdges("c1"), "Aria", "Dov")).toMatchObject({ ties: [{ type: "boss" }], origin: "card" });
    fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), JSON.stringify(A("m4", "Dov sells her out.")) + "\n" + JSON.stringify(U("m5", "Go on.")) + "\n");
    mock.push(sensor(["Aria", "Dov"], { pairEvents: [{ from: "Dov", to: "Aria", event: "betrayal" }], edges: [{ from: "Aria", to: "Dov", role: "enemy", warmth: "hateful", ties: ["rival"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edge = side(lastEdges("c1"), "Aria", "Dov");
    expect(edge).toMatchObject({ role: "enemy", warmth: "hateful", ties: [{ type: "rival" }] });
    expect(edge.origin).toBeUndefined();
    expect(side(lastEdges("c1"), "Dov", "Aria").ties).toEqual([{ type: "rival" }]);
  });

  it("a brother who betrays is still a brother: the card's family tie stays beside the story's", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"], { pairEvents: [{ from: "Bram", to: "Aria", event: "betrayal" }], edges: [{ from: "Aria", to: "Bram", role: "traitor", warmth: "hurt", ties: ["rival"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    const kin = (e: any) => e.ties.map((t: any) => t.type).sort();
    expect(side(lastEdges("c1"), "Aria", "Bram")).toMatchObject({ role: "traitor", origin: "card" });
    expect(kin(side(lastEdges("c1"), "Aria", "Bram"))).toEqual(["rival", "sibling"]);
    expect(kin(side(lastEdges("c1"), "Bram", "Aria"))).toEqual(["rival", "sibling"]);
    // and in the next readings too
    fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), JSON.stringify(A("m4", "Later.")) + "\n" + JSON.stringify(U("m5", "Go on.")) + "\n");
    mock.push(sensor(["Aria", "Bram"], { edges: [{ from: "Aria", to: "Bram", role: "enemy", warmth: "cold", ties: ["boss"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(side(lastEdges("c1"), "Aria", "Bram").role).toBe("enemy");
    expect(kin(side(lastEdges("c1"), "Aria", "Bram"))).toEqual(["boss", "sibling"]);
  });

  it("a pair from before the mark is the story's: the sensor's words stood there under the card's name", () => {
    const old = { from: "Aria", to: "Dov", role: "waiting for his answer", warmth: "warm", origin: "card", ties: [{ type: "dating" }] };
    expect(P.mergeEdge(old, { from: "Aria", to: "Dov", role: "fiancee", warmth: "warm", ties: [{ type: "partner" }] })).toMatchObject({ role: "fiancee", ties: [{ type: "partner" }] });
  });

  it("a pair the player changed and gave back to automatic follows the story, not the card", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Dov."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Dov"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const pair = (body: object) => drive(mock, { method: "POST", path: "/dashboard/pair", body: { chatId: "c1", from: "Aria", to: "Dov", ...body } }).json;
    expect(pair({ rung: 3, ties: [{ type: "dating" }] }).ok).toBe(true);
    expect(pair({ auto: true }).ok).toBe(true);
    fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), JSON.stringify(A("m4", "They marry.")) + "\n" + JSON.stringify(U("m5", "Go on.")) + "\n");
    mock.push(sensor(["Aria", "Dov"], { edges: [{ from: "Aria", to: "Dov", role: "wife", warmth: "loving", ties: ["spouse"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(side(lastEdges("c1"), "Aria", "Dov")).toMatchObject({ role: "wife", ties: [{ type: "spouse" }] });
  });

  it("a pair the sensor described before the card said anything stays the sensor's", () => {
    const edges = [{ from: "Aria", to: "Bram", role: "rival", warmth: "cold" }];
    expect(P.mergeEdge(edges[0], { from: "Aria", to: "Bram", role: "friend", warmth: "warm", ties: [{ type: "colleague" }] })).toMatchObject({ role: "friend", ties: [{ type: "colleague" }] });
  });

  it("starts a pair only once: the next reading keeps it, and a hand edit stays", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const saved = drive(mock, { method: "POST", path: "/dashboard/pair", body: { chatId: "c1", from: "Aria", to: "Bram", rung: 5, ties: [{ type: "sibling" }] } }).json;
    expect(saved.ok).toBe(true);
    fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), JSON.stringify(A("m4", "More.")) + "\n");
    mock.push(sensor(["Aria", "Bram"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const last = lastEdges("c1");
    expect(side(last, "Aria", "Bram")).toMatchObject({ rung: 5, by: "player", origin: "card", ties: [{ type: "sibling" }] });
    expect(last.filter((e: any) => e.from === "Aria" && e.to === "Bram")).toHaveLength(1);
  });
});

// ---------- #612: the card states the starting closeness and feeling, and a narrator card's cast has pairs too ----------

describe("pairStartState", () => {
  const s = R.pairStartState;
  it("leaves out what the card does not state, and what is not a closeness or a feeling", () => {
    expect(s(undefined, undefined)).toEqual({ note: "" });
    expect(s("nonsense", "nonsense")).toEqual({ note: "" });
    expect(s(9, null)).toEqual({ note: "" });
  });
  it("a closeness from acquaintance up with no feeling gets the feeling it needs; a lower one stays alone", () => {
    expect(s(4, undefined)).toEqual({ rung: 4, feel: 35, note: "" });
    expect(s("friend", undefined)).toEqual({ rung: 4, feel: 35, note: "" });
    expect(s(2, undefined)).toEqual({ rung: 2, feel: 10, note: "" });
    expect(s(1, undefined)).toEqual({ rung: 1, note: "" });
    expect(s(0, undefined)).toEqual({ rung: 0, note: "" });
  });
  it("a feeling alone stays alone: no closeness is guessed", () => {
    expect(s(undefined, 60)).toEqual({ feel: 60, note: "" });
    expect(s(undefined, -80)).toEqual({ feel: -80, note: "" });
  });
  it("reads a feeling as a number or as one of the card's words, and keeps it within -100..100", () => {
    expect(s(undefined, "cold")).toEqual({ feel: -40, note: "" });
    expect(s(undefined, " Warm ")).toEqual({ feel: 25, note: "" });
    expect(s(undefined, 500)?.feel).toBe(100);
    expect(s(undefined, -500)?.feel).toBe(-100);
    expect(s(undefined, 12.6)?.feel).toBe(13);
  });
  it("a cold feeling holds the closeness under acquaintance, as it does for the sensor", () => {
    expect(s(4, -40)).toEqual({ rung: 2, feel: -40, note: "cold" });
    expect(s(2, -40)).toEqual({ rung: 2, feel: -40, note: "" }); // rivals who know each other: kept as it is
    expect(s(1, -15)).toEqual({ rung: 1, feel: -15, note: "" });
  });
  it("a closeness lifts a feeling that is below what it needs, unless the feeling is cold", () => {
    expect(s(4, 0)).toEqual({ rung: 4, feel: 35, note: "floor" });
    expect(s(3, 25)).toEqual({ rung: 3, feel: 25, note: "" });
    expect(s(6, 50)).toEqual({ rung: 6, feel: 75, note: "floor" });
  });
  it("every closeness and feeling the card can state is a state the sensor does not undo", () => {
    for (let rung = 0; rung < R.PAIR_RUNGS.length; rung++) {
      for (const word of R.PAIR_FEELS) {
        const start = s(rung, word.feel);
        const next = P.stepPair({ from: "A", to: "B", role: "", warmth: "", rung: start.rung, feel: start.feel }, "helped", 0, 1);
        expect(next.rung).toBeGreaterThanOrEqual(start.rung!);
        expect(next.feel).toBe(start.feel!);
      }
    }
  });
  it("names the words of the card's feelings in order, each at its own number", () => {
    expect(R.PAIR_FEELS.map((f: { id: string }) => f.id)).toEqual(["cold", "cool", "neutral", "warm", "close"]);
    for (const f of R.PAIR_FEELS) expect(R.pairFeelWord(f.feel)).toBe(f.id);
    expect(R.pairFeelWord(-100)).toBe("cold");
    expect(R.pairFeelWord(100)).toBe("close");
    expect(R.pairFeelWord(undefined as any)).toBe("");
  });
});

describe("the card's closeness and feeling, and the cast's pairs", () => {
  const sensor = (present: string[], extra: Record<string, unknown> = {}) =>
    reply({ present, minutes: 5, chars: Object.fromEntries(present.map((n) => [n, { mood: "calm" }])), ...extra });
  const lastEdges = (id: string) => {
    const s = readStateFile(id);
    return s.snapshots[Object.keys(s.snapshots).at(-1)!].edges as any[];
  };
  const side = (edges: any[], from: string, to: string) => edges.find((e) => e.from === from && e.to === to);
  const setCard = (name: string, profile: Record<string, unknown>) =>
    fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name, extensions: { molfar_profile: { v: 1, ...profile } } }));
  const first = (name: string, relationships: unknown[]) => ({ identity: { first: name }, relationships });

  it("starts a pair with the closeness and feeling the row states, one direction only; the mirrored tie carries none", () => {
    setCard("Aria", { relationships: [{ name: "Bram", relation: "older brother", rung: 4, feel: 40 }, { name: "Cora", relation: "rival", rung: 2, feel: -40 }] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria, Bram and Cora."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram", "Cora"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Aria", "Bram")).toMatchObject({ rung: 4, feel: 40, origin: "card", ties: [{ type: "sibling" }] });
    expect(side(edges, "Bram", "Aria")).toMatchObject({ ties: [{ type: "sibling" }], origin: "card" });
    expect(side(edges, "Bram", "Aria").rung).toBeUndefined();
    expect(side(edges, "Bram", "Aria").feel).toBeUndefined();
    expect(side(edges, "Aria", "Cora")).toMatchObject({ rung: 2, feel: -40, ties: [{ type: "rival" }] });
  });

  it("holds the card to the sensor's own numbers: a cold feeling keeps a friend at acquaintance, a closeness gets the feeling it needs", () => {
    setCard("Aria", { relationships: [{ name: "Bram", rung: 4, feel: -40 }, { name: "Cora", rung: "friend" }, { name: "Dov", rung: 4, feel: 0 }] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria, Bram, Cora, Dov."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram", "Cora", "Dov"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Aria", "Bram")).toMatchObject({ rung: 2, feel: -40 });
    expect(side(edges, "Aria", "Cora")).toMatchObject({ rung: 4, feel: 35 });
    expect(side(edges, "Aria", "Dov")).toMatchObject({ rung: 4, feel: 35 });
    // none of them has a tie: the rows say no relation word
    for (const to of ["Bram", "Cora", "Dov"]) expect(side(edges, "Aria", to).ties).toBeUndefined();
  });

  it("a row with a relation word only starts exactly the pair it started before: no closeness, no feeling", () => {
    setCard("Aria", { relationships: [{ name: "Bram", relation: "older brother" }] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(side(lastEdges("c1"), "Aria", "Bram")).toEqual({ from: "Aria", to: "Bram", role: "older brother", warmth: "", ties: [{ type: "sibling" }], origin: "card", stated: true });
  });

  it("takes the row's own ties over the ones its words stand for, and starts a pair with no relation word at all", () => {
    setCard("Aria", { relationships: [{ name: "Bram", relation: "the one from the old story", ties: [{ type: "rival" }, { type: "colleague" }], rung: 2 }] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Aria", "Bram")).toMatchObject({ role: "the one from the old story", ties: [{ type: "rival" }, { type: "colleague" }], rung: 2 });
    expect(side(edges, "Bram", "Aria")).toMatchObject({ ties: [{ type: "rival" }, { type: "colleague" }] });
  });

  it("a narrator card's cast has pairs: two rivals and two old friends, each from its own member", () => {
    setCard("University", {
      identity: {},
      cast: [
        first("Mira", [{ name: "Nika", relation: "rival", rung: 2, feel: -40 }, { name: "Oleh", relation: "old friend", rung: 4, feel: 35 }]),
        first("Nika", [{ name: "Mira", relation: "rival", rung: 2, feel: -15 }]),
        first("Oleh", [{ name: "Mira", relation: "old friend", rung: 4, feel: 55 }]),
      ],
    });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Mira, Nika and Oleh."), U("m3", "Go on.")]);
    mock.push(sensor(["Mira", "Nika", "Oleh"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    // each member's own direction carries its own feeling
    expect(side(edges, "Mira", "Nika")).toMatchObject({ rung: 2, feel: -40, origin: "card", ties: [{ type: "rival" }] });
    expect(side(edges, "Nika", "Mira")).toMatchObject({ rung: 2, feel: -15, origin: "card", ties: [{ type: "rival" }] });
    expect(side(edges, "Mira", "Oleh")).toMatchObject({ rung: 4, feel: 35, origin: "card", ties: [{ type: "other", label: "old friend" }] });
    expect(side(edges, "Oleh", "Mira")).toMatchObject({ rung: 4, feel: 55, origin: "card" });
    expect(edges.filter((e) => e.from === "Mira" && e.to === "Nika")).toHaveLength(1);
    expect(edges).toHaveLength(4);
    // the card's own name is not a person on the Dashboard: it seeds nothing
    expect(JSON.stringify(edges)).not.toContain("University");
  });

  it("on a narrator card the profile's own fields are its first character: its rows start pairs too, though the card's name is not a person", () => {
    setCard("University", {
      identity: { first: "Mira" },
      relationships: [{ name: "Nika", relation: "rival", rung: 2, feel: -40 }, { name: "Oleh", relation: "old friend", rung: 4, feel: 25 }],
      cast: [first("Nika", [{ name: "Mira", relation: "rival", rung: 2, feel: -15 }]), first("Oleh", [{ name: "Mira", relation: "old friend", rung: 4, feel: 50 }])],
    });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Mira, Nika and Oleh."), U("m3", "Go on.")]);
    mock.push(sensor(["Mira", "Nika", "Oleh"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Mira", "Nika")).toMatchObject({ rung: 2, feel: -40 });
    expect(side(edges, "Nika", "Mira")).toMatchObject({ rung: 2, feel: -15 });
    expect(side(edges, "Mira", "Oleh")).toMatchObject({ rung: 4, feel: 35 }); // a friend needs at least 35: the card said 25
    expect(side(edges, "Oleh", "Mira")).toMatchObject({ rung: 4, feel: 50 });
    expect(edges).toHaveLength(4);
  });

  it("a cast member is found by the first name when the Dashboard shows it that way, and by the full name when it has one", () => {
    setCard("University", { cast: [{ identity: { first: "Mira", family: "Koval" }, relationships: [{ name: "Nika", relation: "rival", rung: 2, feel: -40 }] }, { identity: { first: "Oleh" }, relationships: [{ name: "Mira", relation: "old friend", rung: 3 }] }] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Mira, Nika and Oleh."), U("m3", "Go on.")]);
    mock.push(sensor(["Mira", "Nika", "Oleh"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Mira", "Nika")).toMatchObject({ rung: 2, feel: -40 });
    expect(side(edges, "Oleh", "Mira")).toMatchObject({ rung: 3, feel: 20 });
  });

  it("makes nobody up: a name the Dashboard does not know, a cast member who is not there, and a row naming the user start nothing", () => {
    setCard("University", {
      cast: [first("Mira", [{ name: "Zed", relation: "rival", rung: 2, feel: -40 }, { name: "You", relation: "friend", rung: 4 }, { name: "Nika", relation: "rival" }]), first("Pavlo", [{ name: "Nika", relation: "rival", rung: 2 }])],
    });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Mira and Nika."), U("m3", "Go on.")]);
    mock.push(sensor(["Mira", "Nika"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(edges.map((e) => e.from + ">" + e.to).sort()).toEqual(["Mira>Nika", "Nika>Mira"]);
    const text = JSON.stringify(readStateFile("c1"));
    expect(text).not.toContain("Zed");
    expect(text).not.toContain("Pavlo");
  });

  it("starts from the card on the sensor's first report too: its closeness, its feeling and its tie, with the sensor's warmth", () => {
    setCard("University", { cast: [first("Mira", [{ name: "Nika", relation: "rival", rung: 2, feel: -40 }, { name: "Oleh", relation: "old friend", rung: 4, feel: 35 }])] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Mira, Nika and Oleh."), U("m3", "Go on.")]);
    mock.push(sensor(["Mira", "Nika", "Oleh"], { edges: [{ from: "Mira", to: "Nika", role: "classmate", warmth: "warm", ties: ["colleague"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Mira", "Nika")).toMatchObject({ role: "rival", warmth: "warm", rung: 2, feel: -40, ties: [{ type: "rival" }], origin: "card" });
    expect(side(edges, "Mira", "Oleh")).toMatchObject({ rung: 4, feel: 35 }); // the other pair is new and starts from the card
  });

  it("a card edited after the pair began changes nothing there, and a hand edit stays", () => {
    setCard("Aria", { relationships: [{ name: "Bram", relation: "older brother" }, { name: "Cora", relation: "rival" }] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria, Bram and Cora."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram", "Cora"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    expect(drive(mock, { method: "POST", path: "/dashboard/pair", body: { chatId: "c1", from: "Aria", to: "Cora", rung: 5, ties: [{ type: "rival" }] } }).json.ok).toBe(true);
    // the author now gives both rows a closeness and a feeling
    setCard("Aria", { relationships: [{ name: "Bram", relation: "older brother", rung: 4, feel: 60 }, { name: "Cora", relation: "rival", rung: 2, feel: -50 }] });
    fs.appendFileSync(path.join(root, "chats", "c1.jsonl"), JSON.stringify(A("m4", "More.")) + "\n");
    mock.push(sensor(["Aria", "Bram", "Cora"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edges = lastEdges("c1");
    expect(side(edges, "Aria", "Bram").rung).toBeUndefined();
    expect(side(edges, "Aria", "Bram").feel).toBeUndefined();
    expect(side(edges, "Aria", "Cora")).toMatchObject({ rung: 5, by: "player" });
    expect(side(edges, "Aria", "Cora").feel).toBeUndefined();
  });

  it("a seeded pair reaches the reply prompt as words, the cold one as cold", () => {
    setCard("University", { cast: [first("Mira", [{ name: "Nika", relation: "rival", rung: 2, feel: -40 }, { name: "Oleh", relation: "old friend", rung: 4 }])] });
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Mira, Nika and Oleh."), U("m3", "Go on.")]);
    mock.push(sensor(["Mira", "Nika", "Oleh"]));
    expect(update(mock, "c1").json.ok).toBe(true);
    const snap = { edges: lastEdges("c1") };
    const line = P.edgesLine(snap, ["Mira", "Nika", "Oleh"], "Mira", []);
    expect(line).toContain("Mira to Nika: rival, acquaintance, cold");
    expect(line).toContain("Mira to Oleh: friend, warm, old friend");
  });
});

// ---------- #615: the card's own Relations tab (extensions.molfar_relations) ----------

describe("pairs from the card's Relations tab", () => {
  const sensor = (present: string[], extra: Record<string, unknown> = {}) =>
    reply({ present, minutes: 5, chars: Object.fromEntries(present.map((n) => [n, { mood: "calm" }])), ...extra });
  const lastEdges = (id: string) => {
    const s = readStateFile(id);
    return s.snapshots[Object.keys(s.snapshots).at(-1)!].edges as any[];
  };
  const side = (edges: any[], from: string, to: string) => edges.find((e) => e.from === from && e.to === to);
  const setExt = (name: string, ext: Record<string, unknown>) =>
    fs.writeFileSync(path.join(root, "characters/aria/card.json"), JSON.stringify({ spec: "chara_card_v2", name, extensions: ext }));
  const run = (present: string[], extra: Record<string, unknown> = {}) => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", present.join(", ") + "."), U("m3", "Go on.")]);
    mock.push(sensor(present, extra));
    expect(update(mock, "c1").json.ok).toBe(true);
    return { mock, edges: lastEdges("c1") };
  };

  it("starts each direction from its own row, with no profile on the card at all", () => {
    setExt("Aria", { molfar_relations: { v: 1, pairs: [
      { from: "Aria", to: "Bram", rung: 4, feel: 40, ties: [{ type: "sibling" }], role: "older brother" },
      { from: "Bram", to: "Aria", rung: 2, feel: -15 },
      { from: "Aria", to: "Cora", rung: 2, feel: -40, ties: [{ type: "rival" }] },
    ] } });
    const { edges } = run(["Aria", "Bram", "Cora"]);
    expect(side(edges, "Aria", "Bram")).toEqual({ from: "Aria", to: "Bram", role: "older brother", warmth: "", origin: "card", stated: true, ties: [{ type: "sibling" }], rung: 4, feel: 40 });
    // the other direction has its own closeness and feeling, and the mirrored tie
    expect(side(edges, "Bram", "Aria")).toMatchObject({ rung: 2, feel: -15, origin: "card", ties: [{ type: "sibling" }] });
    expect(side(edges, "Aria", "Cora")).toMatchObject({ rung: 2, feel: -40, ties: [{ type: "rival" }] });
    expect(side(edges, "Cora", "Aria")).toMatchObject({ ties: [{ type: "rival" }] }); // a rivalry is two-sided
  });

  it("holds a row to the sensor's numbers, and a row that states nothing starts nothing", () => {
    setExt("Aria", { molfar_relations: { v: 1, pairs: [{ from: "Aria", to: "Bram", rung: 4, feel: -40 }, { from: "Aria", to: "Cora" }] } });
    const { edges } = run(["Aria", "Bram", "Cora"]);
    expect(side(edges, "Aria", "Bram")).toMatchObject({ rung: 2, feel: -40 });
    expect(edges.filter((e) => e.to === "Cora" || e.from === "Cora")).toHaveLength(0);
  });

  it("a pair the tab states wins over the same direction in the Profile; the profile's other direction still starts", () => {
    setExt("Aria", {
      molfar_profile: { v: 1, relationships: [{ name: "Bram", relation: "rival", rung: 1, feel: 5 }] },
      molfar_relations: { v: 1, pairs: [{ from: "Aria", to: "Bram", rung: 5, feel: 60 }] },
    });
    const { edges } = run(["Aria", "Bram"]);
    expect(side(edges, "Aria", "Bram")).toMatchObject({ rung: 5, feel: 60 });
    expect(edges.filter((e) => e.from === "Aria" && e.to === "Bram")).toHaveLength(1);
  });

  it("a person the owner removed from the tab's graph starts no pair, in either direction, whoever stated it and however the name is ordered", () => {
    setExt("Aria", {
      molfar_profile: { v: 1, relationships: [{ name: "Cora Vale", relation: "rival" }, { name: "Bram", relation: "brother" }] },
      molfar_relations: { v: 1, hidden: ["Vale, Cora"], pairs: [{ from: "Bram", to: "Cora", rung: 4 }, { from: "Aria", to: "Bram", rung: 3, feel: 20 }] },
    });
    const { edges } = run(["Aria", "Bram", "Cora Vale"]);
    expect(edges.filter((e) => e.from === "Cora Vale" || e.to === "Cora Vale")).toHaveLength(0);
    expect(side(edges, "Aria", "Bram")).toMatchObject({ rung: 3, feel: 20 });
  });

  it("without a removed person the same card still starts the pair", () => {
    setExt("Aria", { molfar_profile: { v: 1, relationships: [{ name: "Cora Vale", relation: "rival" }] }, molfar_relations: { v: 1, pairs: [{ from: "Aria", to: "Bram", rung: 3, feel: 20 }] } });
    const { edges } = run(["Aria", "Bram", "Cora Vale"]);
    expect(side(edges, "Aria", "Cora Vale")).toBeDefined();
  });

  it("the Profile still starts the pairs the tab does not state", () => {
    setExt("Aria", {
      molfar_profile: { v: 1, relationships: [{ name: "Cora", relation: "school friend", rung: 3 }] },
      molfar_relations: { v: 1, pairs: [{ from: "Aria", to: "Bram", rung: 2 }] },
    });
    const { edges } = run(["Aria", "Bram", "Cora"]);
    expect(side(edges, "Aria", "Bram")).toMatchObject({ rung: 2 });
    expect(side(edges, "Aria", "Cora")).toMatchObject({ rung: 3, feel: 20, ties: [{ type: "other", label: "school friend" }] });
  });

  it("makes nobody up; a row with a closeness and no word leaves the word to the sensor", () => {
    setExt("Aria", { molfar_relations: { v: 1, pairs: [{ from: "Aria", to: "Zed", rung: 3 }, { from: "Aria", to: "Bram", rung: 5, feel: 70 }, { from: "Aria", to: "Cora", rung: 4 }] } });
    const { edges } = run(["Aria", "Bram", "Cora"], { edges: [{ from: "Aria", to: "Bram", role: "classmate", warmth: "warm" }] });
    expect(JSON.stringify(readStateFile("c1"))).not.toContain("Zed");
    expect(side(edges, "Aria", "Bram")).toMatchObject({ role: "classmate", rung: 5, feel: 70, origin: "card" });
    expect(side(edges, "Aria", "Cora")).toMatchObject({ rung: 4 });
  });
});
