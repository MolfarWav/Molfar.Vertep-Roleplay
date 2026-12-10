/**
 * #615 step 2, the client side of "Suggest" in the Relations tab: which lorebook entries go with the request, how kept proposals are written into the
 * card's Relations, and the proposal panel as static markup (no DOM library here). The plugin's side is in rp-profile-relations.test.ts.
 */
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const R = await import("../src/lib/card-relations");
const { RelationsTab } = await import("../src/components/character/relations-tab");
const { SuggestPanel, proposalStatus } = await import("../src/components/character/relations-suggest");

const card = (extras: Record<string, unknown> = {}, over: Record<string, unknown> = {}) =>
  ({
    id: "c1", name: "University", description: "Mira and Dara. Tomas and Ilya.", personality: "", scenario: "", firstMessage: "", embeddedLorebookId: null, linkedLorebookIds: [],
    cardExtras: { extensions: extras }, ...over,
  }) as never;
const entry = (title: string, content: string, over: Record<string, unknown> = {}) => ({ title, content, enabled: true, ...over }) as never;

describe("loreForPeople: what goes with the request", () => {
  const books = [{ entries: [
    entry("Mira", "Dara's rival since the exams."),
    entry("The old library", "Tomas studies here with Ilya."),
    entry("The weather", "It rains."),
    entry("Dara", "Sharp, proud.", { enabled: false }),
    entry("Prof. Venn", "Teaches them all.", { secret: { knownBy: [], cover: "", reveal: [] } }),
    entry("Prof. Venn", "A public line about Venn."),
    entry("", "no title"),
    entry("Empty", ""),
  ] }];
  const people = ["Mira", "Dara", "Tomas", "Ilya", "Prof. Venn"];
  it("an entry titled with a person comes first, then one whose text names a person; the rest, disabled and secret entries stay out", () => {
    expect(R.loreForPeople(books, people).map((e) => e.title)).toEqual(["Mira", "Prof. Venn", "The old library"]);
  });
  it("a short name does not match inside other words, and no person means no entry", () => {
    expect(R.loreForPeople([{ entries: [entry("Rain", "Ilya hates it.")] }], ["Al", "Ilya"]).map((e) => e.title)).toEqual(["Rain"]);
    expect(R.loreForPeople(books, [])).toEqual([]);
  });
  it("cuts each entry and the count", () => {
    const many = { entries: Array.from({ length: 60 }, (_, i) => entry("Mira " + i, "x".repeat(2000))) };
    const out = R.loreForPeople([many], ["Mira"]);
    expect(out).toHaveLength(R.SUGGEST_LORE_ENTRIES);
    expect(out[0]!.content.length).toBe(R.SUGGEST_LORE_CHARS);
  });
});

describe("lorePeople: who Suggest reads besides the graph", () => {
  const book = [{ entries: [
    entry("Cafe Linden", "Cafe Linden: a cafe by the station."),
    entry("Old Hanna", "Old Hanna: 60, the landlady."),
    entry("Reina Roe (Mira's rival)", "Reina Roe: 21, wants Mira's place on the team."),
    entry("Coach Sudo", "Aya Sudo: 34, head coach."),
    entry("Mira", "Mira: 21, a swimmer."),
    entry("Dana Vale", "Dana Vale: 22, off.", { enabled: false }),
    entry("Ivo Kern", "Ivo Kern: 23, hidden.", { secret: { knownBy: [], cover: "", reveal: [] } }),
  ] }] as never;
  it("takes the lorebook's people who are not on the graph, the ones that name somebody on it first", () => {
    expect(R.lorePeople(card(), book, ["Mira Koval", "Dara"])).toEqual(["Reina Roe", "Old Hanna", "Coach Sudo"]);
  });
  it("a removed person is not read again", () => {
    expect(R.lorePeople(card({ molfar_relations: { hidden: ["Reina Roe"], pairs: [] } }), book, ["Mira"])).not.toContain("Reina Roe");
  });
  it("a proposal that brings a new person says so", () => {
    const draft = { v: 1, at: 1, kind: "relations" as const, pairs: [{ from: "Reina Roe", to: "Mira", rung: 1 }] };
    const html = renderToStaticMarkup(<SuggestPanel c={card()} draft={draft} people={["Mira"]} onAccept={() => {}} onDiscard={() => {}} />);
    expect(html).toContain("Adds to the graph: Reina Roe");
  });
});

describe("applyProposal: kept proposals are saved like hand edits", () => {
  const profile = { molfar_profile: { v: 1, identity: { first: "Mira" }, relationships: [{ name: "Dara", relation: "rival", notes: "" }], cast: [{ identity: { first: "Dara" } }, { identity: { first: "Tomas" } }, { identity: { first: "Ilya" } }] } };
  it("writes closeness, feeling and ties, mirrors a two-sided tie onto the other direction, and keeps the Profile's word as the role", () => {
    const c = card(profile);
    const rows = R.applyProposal(c, [
      { from: "Mira", to: "Dara", rung: 2, feel: -40, ties: [{ type: "parent" }] },
      { from: "Tomas", to: "Ilya", rung: 4, feel: 35, role: "flatmate" },
    ]);
    expect(rows).toEqual([
      { from: "Mira", to: "Dara", role: "rival", rung: 2, feel: -40, ties: [{ type: "parent" }] },
      { from: "Dara", to: "Mira", ties: [{ type: "child" }] },
      { from: "Tomas", to: "Ilya", role: "flatmate", rung: 4, feel: 35 },
    ]);
  });
  it("leaves the rows the tab already states exactly as they were", () => {
    const c = card({ ...profile, molfar_relations: { pairs: [{ from: "Tomas", to: "Ilya", rung: 6, feel: 90 }] } });
    const rows = R.applyProposal(c, [{ from: "Ilya", to: "Tomas", rung: 4 }]);
    expect(rows).toContainEqual({ from: "Tomas", to: "Ilya", rung: 6, feel: 90 });
    expect(rows).toContainEqual({ from: "Ilya", to: "Tomas", rung: 4 });
  });
  it("nothing kept changes nothing", () => {
    const c = card({ molfar_relations: { pairs: [{ from: "A", to: "B", rung: 1 }] } });
    expect(R.applyProposal(c, [])).toEqual([{ from: "A", to: "B", rung: 1 }]);
  });
  it("statedDirections names only what the tab itself states, not the Profile's rows", () => {
    expect(R.statedDirections(card(profile))).toEqual([]);
    expect(R.statedDirections(card({ molfar_relations: { pairs: [{ from: "A", to: "B", rung: 1 }] } }))).toEqual([{ from: "A", to: "B" }]);
  });
});

describe("the proposal panel", () => {
  const c = card({
    molfar_profile: { v: 1, identity: { first: "Mira" }, relationships: [{ name: "Dara", relation: "rival", notes: "" }], cast: [{ identity: { first: "Dara" } }, { identity: { first: "Tomas" } }, { identity: { first: "Ilya" } }] },
    molfar_relations: { pairs: [{ from: "Ilya", to: "Tomas", rung: 4 }] },
  });
  const draft = {
    v: 1, at: 7, kind: "relations" as const, model: "c_x/some-model", note: "one note",
    pairs: [
      { from: "Tomas", to: "Ilya", rung: 4, feel: 35, why: "old friends" },
      { from: "Mira", to: "Dara", rung: 2, feel: -40, ties: [{ type: "rival" as const }], clamp: "cold" as const },
      { from: "Ilya", to: "Tomas", rung: 3 },
    ],
  };
  const out = renderToStaticMarkup(<SuggestPanel c={c} draft={draft} people={["Mira", "Dara", "Tomas", "Ilya"]} onAccept={() => {}} onDiscard={() => {}} />);
  it("tells the status of each direction: free, replacing a Profile row, already set here", () => {
    expect(proposalStatus(c, draft.pairs[0]!)).toBe("new");
    expect(proposalStatus(c, draft.pairs[1]!)).toBe("replaces");
    expect(proposalStatus(c, draft.pairs[2]!)).toBe("taken");
  });
  it("lists every direction, with the reason, the model and the notes", () => {
    expect(out).toContain('data-testid="relations-suggestion"');
    expect(out.split('data-testid="relations-suggestion-row"').length - 1).toBe(3);
    expect(out).toContain("Tomas → Ilya");
    expect(out).toContain("From the text: old friends");
    expect(out).toContain("Model: some-model.");
    expect(out).toContain("one note");
  });
  it("marks a replaced Profile row, an already set direction and a clamped start", () => {
    expect(out).toContain("Replaces the Profile row");
    expect(out).toContain("Already set here");
    expect(out).toContain("A cold feeling holds the closeness at acquaintance.");
  });
  it("starts with the free direction ticked and offers to keep exactly that one", () => {
    expect(out).toContain("Keep 1");
    expect(out).toContain("Discard");
  });
});

describe("the Suggest button in the tab", () => {
  const html = (c: never) => renderToStaticMarkup(<RelationsTab c={c} up={() => {}} tasks={{ requestFor: () => ({}) } as never} onOpenProfile={() => {}} />);
  it("is there, and off while the card names fewer than two people", () => {
    const few = html(card({}, { name: "Solo" }));
    expect(few).toMatch(/disabled=""[^>]*data-testid="relations-suggest"|data-testid="relations-suggest"[^>]*disabled=""/);
    const two = html(card({ molfar_relations: { pairs: [{ from: "A", to: "B", rung: 1 }] } }));
    expect(two).toContain('data-testid="relations-suggest"');
    expect(two).not.toMatch(/disabled=""[^>]*data-testid="relations-suggest"|data-testid="relations-suggest"[^>]*disabled=""/);
    expect(two).toContain("Suggest from text");
  });
});
