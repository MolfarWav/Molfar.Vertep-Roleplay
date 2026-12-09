/**
 * #615 follow-up (owner's screenshot): the same person under two spellings was two nodes, `{{user}}` was a node, and nobody could be removed.
 * One person = the same words in any order; the player is never a node; anyone can be removed from the graph and brought back.
 */
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const R = await import("../src/lib/card-relations");
const { RelationsTab } = await import("../src/components/character/relations-tab");

const card = (extras: Record<string, unknown> = {}, over: Record<string, unknown> = {}) =>
  ({
    id: "c1", name: "Yu Ji-eun", description: "", personality: "", scenario: "", firstMessage: "", embeddedLorebookId: null, linkedLorebookIds: [],
    cardExtras: { extensions: extras }, ...over,
  }) as never;
// the card of the owner's screenshot, in shape: the card's own character under one spelling, the profile under another, a mother, the player
const mother = (rel?: Record<string, unknown>) =>
  card({
    molfar_profile: {
      v: 1, identity: { first: "Ji-eun", family: "Yu" },
      relationships: [{ name: "Yu Ha-neul", relation: "mother" }, { name: "{{user}}", relation: "friend" }, { name: "Ha-neul Yu", relation: "mother", notes: "" }],
    },
    ...(rel ? { molfar_relations: rel } : {}),
  });

describe("one person, however the name is written", () => {
  it("personKey ignores case, punctuation and word order, and keeps different people apart", () => {
    expect(R.personKey("Yu Ji-eun")).toBe(R.personKey("Ji-eun Yu"));
    expect(R.personKey("  YU  ji eun ")).toBe(R.personKey("Ji-eun, Yu"));
    expect(R.personKey("Ji-eun")).not.toBe(R.personKey("Ji-eun Yu"));
    expect(R.personKey("Мирослава Коваль")).toBe(R.personKey("коваль мирослава"));
    expect(R.samePerson("!!", "??")).toBe(false);
  });
  it("the graph holds one node for a person the card, the profile and a row spell two ways, and none for the player", () => {
    expect(R.cardPeople(mother())).toEqual(["Yu Ji-eun", "Yu Ha-neul"]);
  });
  it("rows are shown under the node's name, one per direction, and a row that names the player is dropped", () => {
    const rows = R.effectivePairs(mother({ pairs: [{ from: "Ji-eun Yu", to: "Ha-neul Yu", rung: 5 }] }));
    expect(rows.map((r) => `${r.source}:${r.row.from}>${r.row.to}`)).toEqual(["tab:Yu Ji-eun>Ha-neul Yu"]);
  });
  it("a card that names {{char}} means its own character", () => {
    const c = card({ molfar_profile: { v: 1, relationships: [{ name: "Mira", relation: "friend" }] }, molfar_relations: { pairs: [{ from: "{{char}}", to: "Mira", rung: 4 }] } });
    expect(R.effectivePairs(c).map((r) => `${r.row.from}>${r.row.to}`)).toEqual(["Yu Ji-eun>Mira"]);
  });
  it("saving a side under one spelling replaces the row a card stored under the other", () => {
    const c = mother({ pairs: [{ from: "Ji-eun Yu", to: "Ha-neul Yu", rung: 2 }] });
    const next = R.saveDirection(R.statedRows(c), R.effectivePairs(c).map((p) => p.row), "Yu Ji-eun", "Yu Ha-neul", { rung: 5, feel: null, ties: [] });
    expect(next).toEqual([{ from: "Yu Ji-eun", to: "Yu Ha-neul", rung: 5 }]);
  });
  it("a proposal for a variant of a stated direction is taken, not a duplicate", () => {
    const c = mother({ pairs: [{ from: "Ji-eun Yu", to: "Ha-neul Yu", rung: 2 }] });
    expect(R.statedDirections(c)).toEqual([{ from: "Yu Ji-eun", to: "Ha-neul Yu" }]);
    expect(R.applyProposal(c, [{ from: "Ha-neul Yu", to: "Ji-eun Yu", rung: 4 }]).map((r) => `${r.from}>${r.to}`).sort()).toEqual(["Ha-neul Yu>Yu Ji-eun", "Yu Ji-eun>Ha-neul Yu"]);
  });
});

describe("removing a person from the graph", () => {
  it("hidden is stored with the card, and an empty object is removed with it", () => {
    const withIt = R.withRelations(mother(), { hidden: ["Yu Ha-neul", "yu ha-neul"], pairs: [] });
    const ext = (withIt.cardExtras as { extensions: Record<string, any> }).extensions;
    expect(ext.molfar_relations).toEqual({ v: 1, hidden: ["Yu Ha-neul"], pairs: [] });
    expect(R.relationsOf({ cardExtras: withIt.cardExtras } as never).hidden).toEqual(["Yu Ha-neul"]);
    const gone = R.withRelations({ cardExtras: withIt.cardExtras } as never, { hidden: [], pairs: [] });
    expect((gone.cardExtras as { extensions: Record<string, any> }).extensions.molfar_relations).toBeUndefined();
  });
  it("a removed person is off the graph under every spelling, and their rows, the Profile's too, are not shown", () => {
    const c = mother({ hidden: ["Ha-neul Yu"], pairs: [{ from: "Yu Ji-eun", to: "Yu Ha-neul", rung: 5 }] });
    expect(R.cardPeople(c)).toEqual(["Yu Ji-eun"]);
    expect(R.effectivePairs(c)).toEqual([]);
    expect(R.statedRows(c)).toEqual([]);
  });
  it("removing someone drops their tab rows; bringing them back shows the Profile's rows again", () => {
    const c = mother({ pairs: [{ from: "Yu Ji-eun", to: "Yu Ha-neul", rung: 5 }] });
    const stated = R.dropPerson(R.statedRows(c), "Ha-neul Yu");
    expect(stated).toEqual([]);
    const hidden = R.withRelations(c, { hidden: ["Ha-neul Yu"], pairs: stated });
    const back = R.withRelations({ cardExtras: hidden.cardExtras } as never, { hidden: [], pairs: [] });
    expect(R.cardPeople({ ...c, cardExtras: back.cardExtras } as never)).toEqual(["Yu Ji-eun", "Yu Ha-neul"]);
  });
  it("the removed person is not offered to Suggest", () => {
    expect(R.cardPeople(mother({ hidden: ["Yu Ha-neul"] }))).not.toContain("Yu Ha-neul");
  });
});

describe("the tab", () => {
  const html = (c: never) => renderToStaticMarkup(<RelationsTab c={c} up={() => {}} tasks={{ requestFor: () => ({}) } as never} onOpenProfile={() => {}} />);
  it("shows one node per person and never the player", () => {
    const out = html(mother({ pairs: [{ from: "Yu Ji-eun", to: "Yu Ha-neul", rung: 4 }] }));
    expect(out.split('data-testid="dash-pair-node"').length - 1).toBe(2);
    expect(out).not.toContain("{{user}}");
  });
  it("offers Remove on any person, even one the Profile names, and lists the removed ones to bring back", () => {
    const out = html(mother({ pairs: [{ from: "Yu Ji-eun", to: "Yu Ha-neul", rung: 4 }], hidden: ["Mira Vale"] }));
    expect(out).toContain('data-testid="relations-remove"');
    expect(out).toContain('data-testid="relations-removed"');
    expect(out).toContain("Bring back Mira Vale");
  });
});
