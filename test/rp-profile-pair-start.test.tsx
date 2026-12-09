/**
 * #612: a card's Relationships rows can carry the starting state of the pair (closeness `rung`, `feel`, `ties`).
 * The profile keeps them on the row and on a cast member's rows and writes nothing of them into the card text; the Profile tab's
 * "Starting pair" block and the Dashboard's pair editor share their controls (static markup, no DOM library here).
 */
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { compileProfile, normalizeProfile, profileOf } = await import("../src/lib/profile");
const { CardPairFields } = await import("../src/components/profile/card-pair-fields");
const { PairEditor } = await import("../src/components/dashboard/dash-pair-edit");

const row = { name: "Nika", relation: "rival", notes: "", rung: 2, feel: -40, ties: [{ type: "rival" }] };

describe("the starting pair on a Relationships row", () => {
  it("survives a normal pass, on the profile and on a cast member", () => {
    const p = normalizeProfile({ relationships: [row], cast: [{ identity: { first: "Mira" }, relationships: [row] }] });
    expect(p.relationships![0]).toEqual(row);
    expect(p.cast![0]!.relationships![0]).toEqual(row);
  });

  it("is read back from the card as saved", () => {
    const p = profileOf({ cardExtras: { extensions: { molfar_profile: { relationships: [row] } } } } as never);
    expect(p?.relationships?.[0]).toMatchObject({ rung: 2, feel: -40, ties: [{ type: "rival" }] });
  });

  it("never reaches the card text: the Relationships lines read as before", () => {
    const withState = compileProfile({ relationships: [row] });
    const without = compileProfile({ relationships: [{ name: "Nika", relation: "rival", notes: "" }] });
    expect(withState).toEqual(without);
    expect(withState.description).toContain("- Nika (rival)");
    expect(withState.description).not.toMatch(/rung|feel|-40/);
  });
});

describe("CardPairFields", () => {
  const render = (r: Parameters<typeof CardPairFields>[0]["row"]) => renderToStaticMarkup(<CardPairFields label="Nika" row={r} onChange={() => {}} />);
  it("is closed with a one-line summary: nothing set, or the closeness, feeling and ties", () => {
    const none = render({});
    expect(none).toContain('data-testid="card-pair"');
    expect(none).toContain('data-testid="card-pair-summary"');
    expect(none).toContain("not set");
    const set = render({ rung: 2, feel: -40, ties: [{ type: "rival" }] });
    expect(set).toContain("Acquaintance");
    expect(set).toContain("cold");
    expect(set).toContain("rival");
  });
  it("the summary shows the state the pair will really start in: a cold feeling holds a friend at acquaintance", () => {
    expect(render({ rung: 4, feel: -40 })).toContain("Acquaintance");
    expect(render({ rung: 4 })).toContain("warm");
  });
});

describe("the Dashboard's pair editor still has its two controls", () => {
  it("renders every closeness as a radio, and the ties list with its add button", () => {
    const html = renderToStaticMarkup(<PairEditor from="A" to="B" pending={false} onSave={() => {}} onCancel={() => {}} edge={{ from: "A", to: "B", role: "", warmth: "", rung: 3, ties: [{ type: "sibling" }] } as never} />);
    expect(html.split('type="radio"').length - 1).toBe(7);
    expect(html).toContain("data-tie-list");
    expect(html).toContain("<select");
    expect(html).toContain('data-testid="dash-pair-edit"');
  });
});
