/**
 * Meanwhile rumours reach the story (#449 S3): Litopys lays each version a group of carriers heard as a rumour fact for their
 * replies (hearsay, never the player's), a reply that voices several is told when it is untrue or garbled, a carrier of a true
 * version suspects what it is about, and a swipe of the reply a hop followed takes it away.
 */
import { describe, expect, it } from "bun:test";
import { L, A, U, mockHost, useRoot, writeChat, writeJson, type Msg } from "./rp-memory-m2-kit";

useRoot();
const CHAT = "c1";
const entities = [
  { id: "user", kind: "person", name: "Mira", aliases: [], src: "persona" },
  { id: "p1", kind: "person", name: "Ada", aliases: [], src: "card" },
  { id: "p2", kind: "person", name: "Bram", aliases: [], src: "world" },
  { id: "p3", kind: "person", name: "Cora", aliases: [], src: "card" },
];
const ev = { id: "m1", who: ["p1"], what: "Ada hides the old ledger under the chapel floor.", where: "", whereName: "", when: "", witnesses: [], visibility: "secret", effects: [], afterKey: "m2#0", at: 5, status: "active" };
const rumour = (carriers: unknown[], more: Record<string, unknown> = {}) => ({ id: "r1", about: "m1", aboutText: ev.what, visibility: "secret", subject: "p1", source: "p1", truth: "true", carriers, quiet: 0, status: "active", ...more });
const seed = (rumours: unknown[], cfg: Record<string, unknown> = {}) => {
  writeJson("registry/" + CHAT + ".json", { chatId: CHAT, from: null, entities, apart: [], suggest: [] });
  writeJson("meanwhile/config.json", { v: 1, enabled: true, ...cfg });
  writeJson("meanwhile/state/" + CHAT + ".json", { v: 1, chatId: CHAT, cursor: "m4#0", next: 2, passes: [], events: [ev], log: [], usage: { input: 0, output: 0, cost: 0, runs: 0 }, lastFailAt: 0, rumours, nextRumour: 2 });
};
const msgs: Msg[] = [U("m1"), A("m2"), U("m3"), A("m4")];
const mk = () => {
  writeChat(CHAT, msgs, { userName: "Mira" });
  return mockHost().host;
};
const record = (host: ReturnType<typeof mk>) => L.withMeanwhile(L.emptyChat(CHAT), host.fs, CHAT, { userName: "Mira" });
const line = L.activeLine(msgs);
const cfg = { ...L.DEFAULT_CONFIG, budget: 800 };
const insert = (st: unknown, over: Record<string, unknown>) => L.buildInsert({ st, line, dash: null, meta: { userName: "Mira" }, cfg, scanText: "", speakerName: "", ...over });
const text = (r: { head?: string; tail?: string } | null) => (r ? `${r.head ?? ""}\n${r.tail ?? ""}` : "");

const told = { who: "p1", from: "", text: "They say Ada hid the ledger in the chapel.", truth: "true", key: "m2#0", at: 6 };
const toBram = { who: "p2", from: "p1", text: "They say Ada hid the ledger in the chapel.", truth: "true", key: "m4#0", at: 7 };
const toCoraGarbled = { who: "p3", from: "p2", text: "They say Bram hid the ledger in the mill.", truth: "twisted", key: "m4#0", at: 8 };

describe("rumours as facts", () => {
  it("one fact per version, known to its carriers, never the player; nothing with rumours switched off", () => {
    const host = mk();
    seed([rumour([told, toBram, toCoraGarbled])]);
    const r = L.meanwhileRumours(host.fs, CHAT, (n: string) => n);
    expect(r.facts.map((f: { id: string; knownBy: string[]; truth: string }) => [f.id, f.knownBy, f.truth])).toEqual([
      ["mr:r1:1", ["Ada", "Bram"], "true"],
      ["mr:r1:2", ["Cora"], "twisted"],
    ]);
    seed([rumour([told, toBram])], { rumours: false });
    expect(L.meanwhileRumours(host.fs, CHAT, (n: string) => n).facts).toEqual([]);
  });

  it("a carrier of a true version suspects what it is about; one who already knows does not", () => {
    const host = mk();
    seed([rumour([told, toBram, toCoraGarbled])]);
    const st = record(host);
    const event = st.facts.find((f: { id: string }) => f.id === "mw:m1");
    expect(event.knownBy).toEqual(["Ada"]);
    expect(event.suspectedBy).toEqual(["Bram"]);
  });

  it("a rumour about a Litopys fact makes its true carriers suspect that fact", () => {
    const host = mk();
    seed([rumour([{ ...told, who: "p2" }, { ...toBram, who: "p3", from: "p2" }], { about: "f7" })]);
    const st = L.emptyChat(CHAT);
    st.facts.push({ id: "f7", text: "Bram owes the Guild.", subject: "Bram", knownBy: ["Bram"], type: "event", weight: "everyday", pinned: false, status: "active", at: 1, updatedAt: 1 });
    const laid = L.withMeanwhile(st, host.fs, CHAT, { userName: "Mira" });
    expect(laid.facts.find((f: { id: string }) => f.id === "f7").suspectedBy).toEqual(["Cora"]);
    expect(st.facts[0].suspectedBy).toBeUndefined();
  });
});

describe("in a reply", () => {
  it("a carrier hears it as a rumour; one who never heard it does not get it", () => {
    const host = mk();
    seed([rumour([told, toBram])]);
    const st = record(host);
    const bram = text(insert(st, { speakerName: "Bram", voices: new Set(["bram"]) }));
    expect(bram).toContain("Heard as a rumour, not sure it is true: They say Ada hid the ledger");
    expect(text(insert(st, { speakerName: "Cora", voices: new Set(["cora"]) }))).not.toContain("hid the ledger");
  });

  it("a narrator's reply is told a garbled version is garbled", () => {
    const host = mk();
    seed([rumour([told, toBram, toCoraGarbled])]);
    const st = record(host);
    const dash = { v: 2, chatId: CHAT, snapshots: { "m4#0": { present: ["Cora", "Mira"], clock: {} } } };
    expect(text(insert(st, { dash }))).toContain("Cora heard a rumour from Bram: They say Bram hid the ledger in the mill. (garbled)");
  });

  it("a hop tied to the reply being replaced does not ride on its regenerate", () => {
    const host = mk();
    seed([rumour([told, toBram])]);
    const r = L.meanwhileRumours(host.fs, CHAT, (n: string) => n, { replacing: "m4#0" });
    expect(r.facts.map((f: { knownBy: string[] }) => f.knownBy)).toEqual([["Ada"]]);
  });
});
