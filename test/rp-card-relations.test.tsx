/**
 * #615: the card's own Relations (`extensions.molfar_relations`): the pure helpers the tab is built on, and the tab itself as static markup
 * (no DOM library here). The Dashboard's reading of the object is in rp-pair-card.test.ts.
 */
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const R = await import("../src/lib/card-relations");
const { RelationsTab } = await import("../src/components/character/relations-tab");

const card = (extras: Record<string, unknown> = {}, over: Record<string, unknown> = {}) =>
  ({
    id: "c1", name: "Aria", description: "", personality: "", scenario: "", firstMessage: "", embeddedLorebookId: null, linkedLorebookIds: [],
    cardExtras: { extensions: extras }, ...over,
  }) as never;
const narrator = (relations?: unknown) =>
  card({
    molfar_profile: {
      v: 1,
      identity: { first: "Mira" },
      relationships: [{ name: "Nika", relation: "rival", notes: "", rung: 2, feel: -40 }],
      cast: [{ identity: { first: "Nika" }, relationships: [{ name: "Mira", relation: "rival", notes: "" }] }, { identity: { first: "Oleh" } }],
    },
    ...(relations ? { molfar_relations: relations } : {}),
  }, { name: "University" });

describe("cleanRow and cleanRows", () => {
  it("keeps what a pair needs, trimmed and in range, and drops what names no pair", () => {
    expect(R.cleanRow({ from: " Mira ", to: "Nika", rung: "friend", feel: 400, ties: [{ type: "rival" }, { type: "nonsense" }], role: "  rival  " }))
      .toEqual({ from: "Mira", to: "Nika", rung: 4, feel: 100, ties: [{ type: "rival" }], role: "rival" });
    expect(R.cleanRow({ from: "Mira", to: "mira" })).toBeNull();
    expect(R.cleanRow({ from: "", to: "x" })).toBeNull();
    expect(R.cleanRow("x")).toBeNull();
    expect(R.cleanRow({ from: "A", to: "B", rung: 9, feel: "warm" })).toEqual({ from: "A", to: "B" });
  });
  it("one row per direction (the first wins) and no more than the plugin reads", () => {
    expect(R.cleanRows([{ from: "A", to: "B", rung: 1 }, { from: "a", to: "b", rung: 5 }, { from: "B", to: "A", rung: 2 }]).map((r) => [r.from, r.to, r.rung]))
      .toEqual([["A", "B", 1], ["B", "A", 2]]);
    const many = Array.from({ length: 300 }, (_, i) => ({ from: "P" + i, to: "Q" + i, rung: 1 }));
    expect(R.cleanRows(many)).toHaveLength(R.RELATIONS_ROWS_MAX);
  });
});

describe("relationsOf and withRelations", () => {
  it("reads nothing from a card with none, and writes and removes the object without touching other extensions", () => {
    const bare = card({ talkativeness: 0.4 });
    expect(R.relationsOf(bare)).toEqual({ people: [], hidden: [], pairs: [] });
    const withIt = R.withRelations(bare, { people: ["Zed", "zed", "Eli"], pairs: [{ from: "A", to: "B", rung: 2 }] });
    const ext = (withIt.cardExtras as { extensions: Record<string, unknown> }).extensions;
    expect(ext.talkativeness).toBe(0.4);
    expect(ext.molfar_relations).toEqual({ v: 1, people: ["Zed", "Eli"], pairs: [{ from: "A", to: "B", rung: 2 }] });
    expect(R.relationsOf(withIt as never).people).toEqual(["Zed", "Eli"]);
    const gone = R.withRelations({ ...bare, ...withIt } as never, { people: [], pairs: [] });
    expect((gone.cardExtras as { extensions: Record<string, unknown> }).extensions.molfar_relations).toBeUndefined();
    expect((gone.cardExtras as { extensions: Record<string, unknown> }).extensions.talkativeness).toBe(0.4);
  });
});

describe("what the profile says", () => {
  it("a narrator card's own character is the profile's identity, not the card's name; a single card keeps its name", () => {
    expect(R.profileOwners(narrator())).toEqual(["Mira", "Nika", "Oleh"]);
    expect(R.profileOwners(card({ molfar_profile: { identity: { first: "Ari" } } }))).toEqual(["Aria"]);
  });
  it("reads the rows of the profile and of each cast member as one direction each, with the card's word as the role", () => {
    expect(R.profileRows(narrator())).toEqual([
      { from: "Mira", to: "Nika", rung: 2, feel: -40, role: "rival" },
      { from: "Nika", to: "Mira", role: "rival" },
    ]);
  });
  it("a pair the tab states wins over the same direction of the profile; the other direction still comes from the profile", () => {
    const c = narrator({ pairs: [{ from: "Mira", to: "Nika", rung: 3, feel: 20 }] });
    const shown = R.effectivePairs(c);
    expect(shown.find((s) => s.row.from === "Mira" && s.row.to === "Nika")).toEqual({ row: { from: "Mira", to: "Nika", rung: 3, feel: 20 }, source: "tab" });
    expect(shown.find((s) => s.row.from === "Nika" && s.row.to === "Mira")?.source).toBe("profile");
    expect(shown).toHaveLength(2);
  });
});

describe("the people on the graph", () => {
  it("are the profile's characters, the names in rows, the ones added by hand and the lorebook's names the card uses, once each", () => {
    const c = narrator({ people: ["Zed", "oleh"], pairs: [{ from: "Mira", to: "Pavlo", rung: 1 }] });
    expect(R.cardPeople(c, ["Nika", "Dov"])).toEqual(["Mira", "Nika", "Oleh", "Pavlo", "Zed", "Dov"]);
  });
  it("lorebook names count when the card's own text uses them as whole words", () => {
    const person = (title: string) => ({ title, content: `${title}: 30, a lecturer.` });
    const books = [{ entries: [person("Pavlo"), person("Pav"), person("Ol"), person("Marshal Kane"), person("Pavlovsk")] }] as never;
    const c = { description: "Pavlo studies law. Marshal Kane teaches. Pavlovsky is far away.", personality: "", scenario: "", firstMessage: "" };
    expect(R.loreNames(c, books)).toEqual(["Pavlo", "Marshal Kane"]);
  });
  it("a title's notes are not part of the name", () => {
    expect(R.loreName("Dana Roe (Mira's rival)")).toBe("Dana Roe");
    expect(R.loreName("[NPC] Dana Roe")).toBe("Dana Roe");
    const books = [{ entries: [{ title: "Dana Roe (Mira's rival)", content: "Dana Roe: 26, a swimmer." }] }] as never;
    const c = { description: "Dana Roe waits.", personality: "", scenario: "", firstMessage: "" };
    expect(R.loreNames(c, books)).toEqual(["Dana Roe"]);
  });
  it("a place of the lorebook is not put on the graph, a person is", () => {
    const books = [{ entries: [
      { title: "Harbor College", content: "Harbor College: a private college by the sea. Mira teaches her classes there." },
      { title: "Cafe Linden", folder: "01 Places", content: "Cafe Linden: run by a 60-year-old widow." },
      { title: "Old Mill", content: "Old Mill: a 300-year-old ruin." },
      { title: "Floors 10-12", content: "Floors 10-12: 13, 14, and the stairs." },
      { title: "Dana Roe", content: "Dana Roe: 26, a young lecturer." },
      { title: "Ilko", content: "A quiet 21-year-old student." },
      { title: "Vesna", content: "Appearance: tall, grey coat." },
    ] }] as never;
    const names = ["Harbor College", "Cafe Linden", "Old Mill", "Floors 10-12", "Dana Roe", "Ilko", "Vesna"];
    const c = { description: names.join(". "), personality: "", scenario: "", firstMessage: "" };
    expect(R.loreNames(c, books)).toEqual(["Dana Roe", "Ilko", "Vesna"]);
  });
});

describe("saving one direction", () => {
  it("writes the direction, keeps its role and writes a two-sided tie onto the other direction", () => {
    const stated: ReturnType<typeof R.cleanRows> = [];
    const shown = [{ from: "Mira", to: "Nika", role: "rival" }, { from: "Nika", to: "Mira", rung: 2, ties: [{ type: "crush" as const }] }];
    const next = R.saveDirection(stated, shown, "Mira", "Nika", { rung: 2, feel: -40, ties: [{ type: "sibling" }, { type: "boss" }] });
    expect(next.find((r) => r.from === "Mira" && r.to === "Nika")).toEqual({ from: "Mira", to: "Nika", role: "rival", rung: 2, feel: -40, ties: [{ type: "sibling" }, { type: "boss" }] });
    // the other side keeps its own rung and one-sided tie and gets the mirrored ones
    expect(next.find((r) => r.from === "Nika" && r.to === "Mira")).toEqual({ from: "Nika", to: "Mira", rung: 2, ties: [{ type: "crush" }, { type: "sibling" }, { type: "subordinate" }] });
  });
  it("a one-sided tie stays on its side, and a direction left empty is dropped", () => {
    const next = R.saveDirection([], [], "A", "B", { rung: null, feel: null, ties: [{ type: "crush" }] });
    expect(next).toEqual([{ from: "A", to: "B", ties: [{ type: "crush" }] }]);
    expect(R.saveDirection(next, next, "A", "B", { rung: null, feel: null, ties: [] })).toEqual([]);
  });
  it("removing a person takes every row that names them", () => {
    expect(R.dropPerson([{ from: "A", to: "B" }, { from: "B", to: "C" }, { from: "C", to: "A" }, { from: "C", to: "D" }], "a")).toEqual([{ from: "B", to: "C" }, { from: "C", to: "D" }]);
  });
});

describe("the Relations tab", () => {
  const html = (c: never) => renderToStaticMarkup(<RelationsTab c={c} up={() => {}} tasks={{ requestFor: () => ({}) } as never} onOpenProfile={() => {}} />);
  it("shows the explanation, the link to the Profile, the map and the people form for a narrator card", () => {
    const out = html(narrator({ pairs: [{ from: "Mira", to: "Oleh", rung: 4, feel: 25 }] }));
    expect(out).toContain('data-testid="relations-tab"');
    expect(out).toContain('data-testid="relations-people"');
    expect(out).toContain('data-testid="dash-pair-graph"');
    expect(out.split('data-testid="dash-pair-node"').length - 1).toBe(3);
    expect(out).toContain("Mira");
    expect(out).toContain("Oleh");
  });
  it("asks for people on a card that names fewer than two", () => {
    const out = html(card({}));
    expect(out).toContain('data-testid="relations-tab"');
    expect(out).toContain("Add at least two people");
    expect(out).not.toContain('data-testid="dash-pair-graph"');
  });
});
