/**
 * #184 P8: the sensor's `edges` (a role and a warmth between two characters) reach the Dashboard insert as one short line.
 * A speaker gets only the ties it is part of; a narrator gets the ties of the people the turn is about first; at most four.
 */
import { describe, expect, it } from "bun:test";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

const snap = {
  edges: [
    { from: "Ada", to: "Bram", role: "rival", warmth: "cold" },
    { from: "Bram", to: "Cara", role: "sister", warmth: "warm" },
    { from: "Ada", to: "Cara", role: "", warmth: "" },
    { from: "Ada", to: "Gone", role: "friend", warmth: "warm" },
  ],
};

describe("edgesLine", () => {
  it("names only ties between people who are here", () => {
    const line = P.edgesLine(snap, ["Ada", "Bram", "Cara"], null, []);
    expect(line).toContain("Ada to Bram: rival, cold");
    expect(line).toContain("Bram to Cara: sister, warm");
    expect(line).not.toContain("Gone");
  });

  it("leaves out a tie with neither a role nor a warmth", () => {
    expect(P.edgesLine(snap, ["Ada", "Cara"], null, [])).toBe("");
  });

  it("gives a speaker only the ties it is part of", () => {
    const line = P.edgesLine(snap, ["Ada", "Bram", "Cara"], "Cara", ["Cara"]);
    expect(line).toContain("Bram to Cara");
    expect(line).not.toContain("Ada to Bram");
  });

  it("puts the ties of the focus first for a narrator and stops at four", () => {
    const many = { edges: ["B", "C", "D", "E", "F"].map((to) => ({ from: "A", to, role: "r", warmth: "w" })).concat([{ from: "F", to: "E", role: "x", warmth: "y" }]) };
    const line = P.edgesLine(many, ["A", "B", "C", "D", "E", "F"], null, ["F"]);
    expect(line.split(";").length).toBe(4);
    expect(line.indexOf("F to E")).toBeLessThan(line.indexOf("A to B"));
  });

  it("is empty without edges", () => {
    expect(P.edgesLine({}, ["Ada"], null, [])).toBe("");
    expect(P.edgesLine(null, [], null, [])).toBe("");
  });
});

describe("edgesLine, #574: closeness, ties and people who are away", () => {
  const chars = { Mira: {}, Oleh: {}, Dana: {}, Dmytro: {}, Clara: {}, Eva: {} };
  const edges = [
    { from: "Mira", to: "Oleh", role: "sister", warmth: "warm", rung: 5, feel: 58, ties: [{ type: "sibling" }] },
    { from: "Oleh", to: "Mira", role: "brother", warmth: "", rung: 5, feel: 61, ties: [{ type: "sibling" }] },
    { from: "Mira", to: "Dana", role: "", warmth: "", rung: 4, feel: 36 },
    { from: "Oleh", to: "Dana", role: "rival", warmth: "", rung: 2, feel: -22, ties: [{ type: "rival" }] },
    { from: "Mira", to: "Dmytro", role: "", warmth: "", rung: 2, feel: 4, ties: [{ type: "other", label: "old teacher" }] },
    { from: "Mira", to: "Clara", role: "", warmth: "", rung: 4, feel: 30 },
    { from: "Mira", to: "Eva", role: "acquaintance", warmth: "", rung: 2, feel: 2 },
    { from: "Dmytro", to: "Mira", role: "", warmth: "", rung: 5, feel: 40, ties: [{ type: "sibling" }] },
  ];
  const full = { edges, chars };

  it("says closeness, the model's words, a warm or cold from the feeling, and the ties, once each", () => {
    const line = P.edgesLine(full, ["Mira", "Oleh", "Dana"], null, []);
    expect(line).toContain("Mira to Oleh: sister, close, warm, sibling");
    expect(line).toContain("Oleh to Mira: brother, close, warm, sibling");
    expect(line).toContain("Mira to Dana: friend, warm");
    expect(line).toContain("Oleh to Dana: rival, acquaintance, cold");
    expect(line.match(/rival/g)?.length).toBe(1);
    expect(line.match(/sibling/g)?.length).toBe(2);
  });

  it("keeps a tie that has only closeness or ties; never a number", () => {
    const line = P.edgesLine({ edges: [{ from: "A", to: "B", role: "", warmth: "", rung: 3 }, { from: "B", to: "C", role: "", warmth: "", ties: [{ type: "boss" }] }] }, ["A", "B", "C"], null, []);
    expect(line).toContain("A to B: familiar");
    expect(line).toContain("B to C: boss");
    expect(line).not.toMatch(/\d/);
  });

  it("a pair with no words at all (a stranger, no ties) is left out", () => {
    expect(P.edgesLine({ edges: [{ from: "A", to: "B", role: "", warmth: "", rung: 0, feel: 3 }] }, ["A", "B"], null, [])).toBe("");
  });

  it("a speaker also gets their own side towards people who are away and matter, ties first, and at most two", () => {
    const line = P.edgesLine(full, ["Mira", "Oleh"], "Mira", ["Mira"]);
    expect(line).toContain("Mira to Oleh");
    expect(line).toContain("Mira to Dmytro (not here): acquaintance, old teacher");
    expect(line).toContain("Mira to Dana (not here): friend, warm");
    expect(line).not.toContain("Mira to Clara");
    expect(line).not.toContain("Mira to Eva");
    expect(line.indexOf("Dmytro")).toBeLessThan(line.indexOf("Dana"));
    expect(line).not.toContain("Dmytro to Mira");
  });

  it("someone who is not on the Dashboard any more is not named", () => {
    const line = P.edgesLine({ edges, chars: { Mira: {}, Oleh: {}, Clara: {} } }, ["Mira", "Oleh"], "Mira", ["Mira"]);
    expect(line).not.toContain("Dmytro");
    expect(line).toContain("Mira to Clara (not here)");
  });

  it("a narrator, and a speaker with no room left, get no people who are away", () => {
    expect(P.edgesLine(full, ["Mira", "Oleh"], null, ["Mira"])).not.toContain("not here");
    const crowd = { chars: { A: {}, B: {}, C: {}, D: {}, E: {}, Z: {} }, edges: ["B", "C", "D", "E"].map((to) => ({ from: "A", to, role: "r", warmth: "w" })).concat([{ from: "A", to: "Z", role: "sister", warmth: "", rung: 5, ties: [{ type: "sibling" }] } as any]) };
    expect(P.edgesLine(crowd, ["A", "B", "C", "D", "E"], "A", ["A"])).not.toContain("Z");
  });

  it("the whole line for a speaker stays small: four lines, about the room it had before", () => {
    const line = P.edgesLine(full, ["Mira", "Oleh", "Dana"], "Mira", ["Mira"]);
    expect(line.split(";").length).toBeLessThanOrEqual(4);
    expect(Math.ceil(line.length / 3.2)).toBeLessThan(110);
  });
});
