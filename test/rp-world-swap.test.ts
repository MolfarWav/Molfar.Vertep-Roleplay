/**
 * A person's record that speaks for their lorebook entry. The lorebook says who someone was at the start, the DM's record says who they are
 * now; while both fire the chat reads both and a story that moved on is contradicted. So when the DM has written the record with the entry's
 * text in front of it, the entry is skipped in this chat (the world book's `mutes`). Fail open: no rewrite, the entry keeps firing.
 * Matching is by name, never by key: "Guild auditor" is not the entry "Guild".
 */
import { describe, expect, it } from "bun:test";
import { adoptLoreEntries, applyReport, benchConstant, bookMutes, dmInput, emptyState, loreAsk, matchLoreEntry, normalizeState } from "../plugins/world/plugin.js";

const person = (id: string, name: string, over: Record<string, unknown> = {}) => ({ id, kind: "person", name, aliases: [] as string[], text: name + " works at the guild.", status: "active", uid: 0, ...over });
const entry = (uid: number, title: string, over: Record<string, unknown> = {}) => ({ book: "lore1", uid, title, text: title + ": the old description.", ...over });
const entries = [
  entry(1, "World rules", { constant: true }),
  entry(3, "Guild"),
  entry(52, "Mira Dane"),
  entry(57, "NPC - Tomas Reed (neighbour)"),
  entry(62, "Secret: Mira is a spy"),
  entry(40, "Floors 1-4"),
];
const msgs = [{ id: "m1", role: "user", name: "Taras", text: "Mira waves.", swipe: 0 }];

describe("matchLoreEntry", () => {
  it("takes an entry whose title is the person's name, or holds a name of two words", () => {
    expect(matchLoreEntry(person("n1", "Mira Dane"), entries)?.uid).toBe(52);
    expect(matchLoreEntry(person("n2", "Tomas Reed"), entries)?.uid).toBe(57);
    expect(matchLoreEntry(person("n3", "Somebody", { aliases: ["Mira Dane"] }), entries)?.uid).toBe(52);
  });
  it("never goes by a key or a one-word part: 'Guild auditor' is not the entry 'Guild'", () => {
    expect(matchLoreEntry(person("n1", "Owen Pike", { aliases: ["Guild auditor", "Pike"] }), entries)).toBeNull();
    expect(matchLoreEntry(person("n2", "Tomas"), entries)).toBeNull();
  });
  it("skips constant, secret and 'Secret:' entries", () => {
    expect(matchLoreEntry(person("n1", "World rules"), entries)).toBeNull();
    expect(matchLoreEntry(person("n2", "Mira is a spy"), entries)).toBeNull();
    expect(matchLoreEntry(person("n3", "Mira Dane"), [entry(9, "Mira Dane", { secret: true })])).toBeNull();
  });
});

describe("adoptLoreEntries and loreAsk", () => {
  it("links only people, once per entry, and leaves a bench link and a refusal alone", () => {
    const state = { ...emptyState("c1"), entities: [
      person("n1", "Mira Dane"),
      person("n2", "Mira Dane", { aliases: [] }),
      { ...person("n3", "Floors 1-4"), kind: "place" },
      person("n4", "Tomas Reed", { link: { book: "lore1", uid: 99, title: "x" } }),
      person("n5", "Tomas Reed", { swap: "off" }),
    ] } as never as { entities: ReturnType<typeof person>[] };
    expect(adoptLoreEntries(state as never, entries as never)).toBe(1);
    expect((state.entities[0] as never as { swapWith: unknown }).swapWith).toEqual({ book: "lore1", uid: 52, title: "Mira Dane" });
    expect((state.entities[1] as never as { swapWith?: unknown }).swapWith).toBeUndefined();
    expect((state.entities[2] as never as { swapWith?: unknown }).swapWith).toBeUndefined();
    expect((state.entities[4] as never as { swapWith?: unknown }).swapWith).toBeUndefined();
  });

  it("asks only about people the DM reads in full, up to four, and not again after three tries or an answer", () => {
    const base = Array.from({ length: 6 }, (_, i) => person("n" + (i + 1), "Mira Dane " + i, { swapWith: { book: "lore1", uid: 52, title: "Mira Dane" } }));
    const state = { ...emptyState("c1"), entities: base } as never;
    expect(loreAsk(state, new Set(["n1", "n2"]), entries as never).map((l) => l.id)).toEqual(["n1", "n2"]);
    expect(loreAsk(state, new Set(["n1", "n2", "n3", "n4", "n5", "n6"]), entries as never)).toHaveLength(4);
    expect(loreAsk(state, new Set(), entries as never)).toEqual([]);
    base[0] = { ...base[0], swapTries: 3 } as never;
    base[1] = { ...base[1], swap: "on" } as never;
    expect(loreAsk(state, new Set(["n1", "n2", "n3"]), entries as never).map((l) => l.id)).toEqual(["n3"]);
  });

  it("the DM input shows the entry's text and says what to do with it; nothing to show, no block", () => {
    const text = dmInput({ cards: [], userName: "Taras", entities: [person("n1", "Mira Dane")] as never, msgs: msgs as never, lore: { list: [{ id: "n1", name: "Mira Dane", text: "Strict and lecturing." }], max: 900 } } as never);
    expect(text).toContain("Lorebook text of people in this run");
    expect(text).toContain("n1 · Mira Dane: Strict and lecturing.");
    expect(text).toContain("within 900 characters");
    expect(dmInput({ cards: [], userName: "Taras", entities: [person("n1", "Mira Dane")] as never, msgs: msgs as never } as never)).not.toContain("Lorebook text of people");
  });
});

describe("the swap", () => {
  const withLink = () => ({ ...emptyState("c1"), nextId: 2, entities: [person("n1", "Mira Dane", { swapWith: { book: "lore1", uid: 52, title: "Mira Dane" } })] }) as never as ReturnType<typeof emptyState> & { entities: Record<string, unknown>[] };
  const ctx = (lore?: Set<string>) => ({ cards: [], userName: "Taras", now: 1, touched: new Set<string>(), rc: null, ...(lore ? { lore } : {}) }) as never;

  it("an update of the text after the DM saw the entry mutes the entry; before that nothing is muted", () => {
    const state = withLink();
    expect(bookMutes(state as never)).toEqual([]);
    applyReport(state as never, { update: [{ id: "n1", text: "Strict, lecturing, now Taras's guarantor." }] }, ctx(new Set(["n1"])));
    expect(state.entities[0].swap).toBe("on");
    expect(bookMutes(state as never)).toEqual(["lore1#52"]);
  });

  it("fails open: an update of a person whose entry was not shown, or the same text again, mutes nothing", () => {
    const a = withLink();
    applyReport(a as never, { update: [{ id: "n1", text: "Changed text." }] }, ctx());
    expect(a.entities[0].swap).toBeUndefined();
    expect(bookMutes(a as never)).toEqual([]);
    const b = withLink();
    applyReport(b as never, { update: [{ id: "n1", text: "Mira Dane works at the guild." }] }, ctx(new Set(["n1"])));
    expect(b.entities[0].swap).toBeUndefined();
    expect(b.entities[0].swapTries).toBe(1);
  });

  it("an add that names a known person counts as an update", () => {
    const state = withLink();
    applyReport(state as never, { add: [{ kind: "person", name: "Mira Dane", text: "A new line about Mira." }] }, ctx(new Set(["n1"])));
    expect(state.entities[0].swap).toBe("on");
  });

  it("the player's 'off' keeps the entry firing and the DM is not asked again; 'on' survives the state file", () => {
    const state = withLink();
    state.entities[0].swap = "off";
    applyReport(state as never, { update: [{ id: "n1", text: "Something else." }] }, ctx(new Set(["n1"])));
    expect(state.entities[0].swap).toBe("off");
    expect(bookMutes(state as never)).toEqual([]);
    const saved = normalizeState(JSON.parse(JSON.stringify({ ...withLink(), entities: [person("n1", "Mira Dane", { swapWith: { book: "lore1", uid: 52, title: "Mira Dane" }, swap: "on", swapTries: 2 })] })), "c1") as { entities: Record<string, unknown>[] };
    expect(saved.entities[0]).toMatchObject({ swap: "on", swapTries: 2, swapWith: { book: "lore1", uid: 52 } });
    expect(bookMutes(saved as never)).toEqual(["lore1#52"]);
  });

  it("a retired person's entry is muted as before, and a swapped bench person stops being a constant stub", () => {
    const state = { ...emptyState("c1"), entities: [
      person("n1", "Old Tom", { status: "past", link: { book: "lore1", uid: 7, title: "Old Tom" } }),
      person("n2", "Mira Dane", { link: { book: "lore1", uid: 52, title: "Mira Dane" }, weight: 1 }),
    ] } as never as { entities: Record<string, unknown>[] };
    expect(bookMutes(state as never)).toEqual(["lore1#7"]);
    expect(benchConstant(state as never).has("n2")).toBe(true);
    state.entities[1].swap = "on";
    expect(bookMutes(state as never)).toEqual(["lore1#7", "lore1#52"]);
    expect(benchConstant(state as never).has("n2")).toBe(false);
  });
});
