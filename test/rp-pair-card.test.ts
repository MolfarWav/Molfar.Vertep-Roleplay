/**
 * #575: a pair the card states itself (extensions.molfar_profile.relationships) starts as a pair "from the card" when both people are on the Dashboard,
 * and only when the pair has no edge yet. The relation word becomes a tie; nothing else is guessed.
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

  it("does not touch a pair that already has an edge: the sensor's own words win", () => {
    const mock = mockHost();
    writeChat("c1", [U("m1", "Hello."), A("m2", "Aria and Bram."), U("m3", "Go on.")]);
    mock.push(sensor(["Aria", "Bram"], { edges: [{ from: "Aria", to: "Bram", role: "rival", warmth: "cold", ties: ["rival"] }] }));
    expect(update(mock, "c1").json.ok).toBe(true);
    const edge = side(lastEdges("c1"), "Aria", "Bram");
    expect(edge).toMatchObject({ role: "rival", ties: [{ type: "rival" }] });
    expect(edge.origin).toBeUndefined();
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
