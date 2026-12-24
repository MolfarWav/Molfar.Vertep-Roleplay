// A person who is a line in somebody else's card (a partner, a relative) stays out of the DM's record, so nobody could play
// them: the DM and Meanwhile now read what the card says of them while they are away (owner, 2026-12-23).
import { describe, expect, it } from "bun:test";
import * as M from "../plugins/meanwhile/plugin.js";
import { cardLines as meanwhileLines } from "../plugins/meanwhile/plugin.js";
import { cardLines, cardPeople, dmInput, emptyState, frameInput, frameOf, handleRoute } from "../plugins/world/plugin.js";

const CARD = {
  name: "Odarka",
  description: [
    "Odarka is a student of the pass school. She lives with two friends.",
    "### Maksym (24), Odarka's boyfriend",
    "- Works nights at the toll.",
    "- Calls {{user}} \"the lodger\" and is jealous.",
    "- Third line, too far from the heading.",
    "### Home",
    "Her father keeps bees. Maksym hates the bees. The house is old.",
  ].join("\n"),
  personality: "",
  scenario: "{{char}} hides from Maksym that {{user}} moved in.",
};
const who = { user: "Taras", char: "Odarka" };

describe("cardLines", () => {
  it("Meanwhile carries the same function", () => {
    expect(meanwhileLines.toString().replace(/\r\n/g, "\n")).toBe(cardLines.toString().replace(/\r\n/g, "\n"));
  });
  it("takes the heading with two lines under it and the sentences that name the person", () => {
    const text = cardLines(CARD, ["Maksym"], who);
    expect(text).toBe('Maksym (24), Odarka\'s boyfriend Works nights at the toll. Calls Taras "the lodger" and is jealous. Maksym hates the bees. Odarka hides from Maksym that Taras moved in.');
  });
  it("reads a case ending, keeps to the limit and says nothing of a stranger", () => {
    expect(cardLines({ description: "Вона живе з Максимом. Інше речення." }, ["Максим"], who)).toBe("Вона живе з Максимом.");
    expect(cardLines(CARD, ["Maksym"], who, 40).length).toBeLessThanOrEqual(40);
    expect(cardLines(CARD, ["Olya"], who)).toBe("");
    expect(cardLines(null, ["Olya"], who)).toBe("");
  });
  it("is the same in Meanwhile", () => {
    for (const names of [["Maksym"], ["Odarka"], ["Home", "bees"], ["x"]]) for (const max of [40, 140, 300]) expect((M as any).cardLines(CARD, names, who, max)).toBe(cardLines(CARD, names, who, max));
    expect(String((M as any).cardLines)).toBe(String(cardLines));
  });
});

const reg = (extra: object[] = []) => ({
  v: 1, chatId: "c1", from: null, next: { p: 5, o: 1, l: 1 }, apart: [], suggest: [],
  entities: [
    { id: "user", kind: "person", name: "Taras", aliases: [], src: "persona" },
    { id: "p1", kind: "person", name: "Odarka", aliases: [], src: "card", card: "odarka" },
    { id: "p2", kind: "person", name: "Maksym", aliases: [], src: "card", card: "odarka" },
    ...extra,
  ],
});
const msg = (i: number, role: string, text: string) => ({ id: "m" + i, role, name: role === "user" ? "Taras" : "Odarka", text, swipe: 0 });
const talk = (n: number, at = -1) => Array.from({ length: n * 2 }, (_, i) => msg(i, i % 2 ? "user" : "char", i === at ? "Maksym would hate this." : "They talk."));

function memHost(files: Record<string, string>) {
  const requests: any[] = [];
  const host = {
    fs: {
      read: (p: string) => {
        if (!(p in files)) throw new Error("ENOENT " + p);
        return files[p]!;
      },
      write: (p: string, s: string) => { files[p] = s; },
      remove: (p: string) => { delete files[p]; },
      list: (dir: string) => Object.keys(files).filter((k) => k.startsWith(dir + "/")).map((k) => k.slice(dir.length + 1)),
    },
    llm: { request: (key: string, spec: any) => { requests.push({ key, spec }); }, results: {} },
  };
  return { host, files, requests };
}
const META = { id: "c1", title: "The Pass", characterId: "odarka", userName: "Taras", model: "c/chat" };
const files = (msgs: object[]) => ({
  "chats/c1.meta.json": JSON.stringify(META),
  "chats/c1.jsonl": msgs.map((m) => JSON.stringify(m)).join("\n") + "\n",
  "characters/odarka/card.json": JSON.stringify(CARD),
  "settings.json": JSON.stringify({ model: "c/default" }),
  "registry/c1.json": JSON.stringify(reg()),
});

describe("cardPeople: who of the cards is away", () => {
  const list = (msgs: any[], present: string[] = ["Odarka"]) => cardPeople(memHost(files(msgs)).host.fs as any, META as any, { reg: reg(), ids: null, dirty: false } as any, ["Odarka"], { present } as any, msgs, "Taras") as any[];
  it("a second person of the card, with how long the story has not named them", () => {
    expect(list(talk(12))).toMatchObject([{ name: "Maksym", away: -1 }]);
    expect(list(talk(12, 4))).toMatchObject([{ name: "Maksym", away: 9 }]);
    expect(list(talk(12))[0].text).toContain("boyfriend");
  });
  it("a heading the registry took for a person is not one: a place, a subject, a pair", () => {
    const more = [["p3", "Pass School"], ["p4", "Geology"], ["p5", "Odarka + Maksym"]].map(([id, name]) => ({ id, kind: "person", name, aliases: [], src: "card", card: "odarka" }));
    const card = { ...CARD, description: CARD.description + "\n### Pass School\nHe who enters pays.\n### Geology\nA hard subject.\n### Odarka + Maksym\nThey fight." };
    const m = memHost({ ...files(talk(12)), "characters/odarka/card.json": JSON.stringify(card) });
    expect((cardPeople(m.host.fs as any, META as any, { reg: reg(more), ids: null, dirty: false } as any, ["Odarka"], { present: ["Odarka"] } as any, talk(12) as any, "Taras") as any[]).map((p) => p.name)).toEqual(["Maksym"]);
  });
  it("not the card's main character, and nobody who is in the scene", () => {
    expect(list(talk(12), ["Odarka", "Maksym"])).toEqual([]);
    expect(list(talk(12), []).map((p) => p.name)).toEqual(["Maksym"]);
  });
});

describe("the DM's run", () => {
  it("reads what the card says of them, and they still stay out of the record", () => {
    const m = memHost({ ...files(talk(12)), "world/state/c1.json": JSON.stringify({ ...emptyState("c1"), lastKey: "m1#0", settings: { level: "director", everyN: 5 } }) });
    handleRoute({ method: "POST", path: "/world/update", query: {}, body: { chatId: "c1" } }, m.host as any);
    const input = m.requests[0].spec.messages[0].content as string;
    expect(input).toContain("Characters with their own cards (do not record): Odarka, Maksym");
    expect(input).toContain("- Maksym (not in the story so far): Maksym (24), Odarka's boyfriend Works nights at the toll.");
  });
  it("not with the switch off, and not for the chronicler", () => {
    for (const settings of [{ level: "director", fit: false }, { level: "chronicler" }]) {
      const m = memHost({ ...files(talk(12)), "world/state/c1.json": JSON.stringify({ ...emptyState("c1"), lastKey: "m1#0", settings }) });
      handleRoute({ method: "POST", path: "/world/update", query: {}, body: { chatId: "c1" } }, m.host as any);
      expect(m.requests[0].spec.messages[0].content).not.toContain("People of the cards");
    }
    expect(dmInput({ cards: ["Odarka"], userName: "Taras", entities: [], msgs: talk(2), level: "director", fronts: [], event: null } as any)).not.toContain("People of the cards");
  });
  it("one who has been away for long is asked for by name now and then, never one just seen", () => {
    const frames = (away: number, replies = 30) => Array.from({ length: 200 }, (_, i) => (frameOf as any)({ state: { settings: {}, signs: 1 }, scene: { kind: "walk", start: "", direction: "domestic" }, level: "director", replies, pause: 0, reason: "manual", seed: "s" + i, story: null, people: [{ name: "Maksym", text: "x", away }] }));
    const share = (list: any[]) => list.filter((f) => f.from === "Maksym").length / list.length;
    expect(share(frames(20))).toBeGreaterThan(0.35);
    expect(share(frames(20))).toBeLessThan(0.65);
    expect(share(frames(-1))).toBeGreaterThan(0.35);
    expect(share(frames(3))).toBe(0);
    expect(share(frames(-1, 6))).toBe(0);
    const f = frames(20).find((x) => x.from);
    expect((frameInput as any)(f, { story: null, now: 30 }).join("\n")).toContain("Let it come from Maksym, who has been away");
  });
});

describe("Meanwhile", () => {
  it("knows who an absent person of the card is; of the main character one sentence", () => {
    const m = memHost({ ...files(talk(12)), "dashboard/state/c1.json": JSON.stringify({ v: 2, chatId: "c1", snapshots: { "m22#0": { scene: { new: false }, clock: { place: "Path" }, present: [] } } }) });
    const W = M as any;
    const { input } = W.gatherInput(m.host.fs, "c1", W.emptyState ? W.emptyState("c1") : { events: [], rumours: [] }, W.cleanConfig({ on: true }), { to: "m22#0", spanMinutes: 60 });
    const by = Object.fromEntries(input.absent.map((p: any) => [p.name, p.about]));
    expect(by.Maksym).toContain("boyfriend");
    expect(by.Odarka).toBe("Odarka is a student of the pass school.");
    expect(W.buildPrompt(input).user).toContain("Maksym: is: Maksym (24), Odarka's boyfriend");
  });
});
