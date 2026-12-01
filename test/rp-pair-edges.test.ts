/**
 * #574 step 2: an edge between two characters carries optional rung, feel, ties and marks next to the old role and warmth.
 * Old edges stay valid, the sensor never sets rung or feel, ties it names are mirrored onto the opposite pair, a pair set by hand stays.
 */
import { describe, expect, it } from "bun:test";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

/** A context with the registry step already answered: `personName` finds the names in the cache. */
const ctxWith = (...names: string[]) => ({ reg: {}, nameCache: new Map(names.map((n) => [n, n])) });

describe("cleanEdge", () => {
  it("an old edge (from, to, role, warmth) comes out as it was, with no new keys", () => {
    expect(P.cleanEdge({ from: "Anna", to: "Boris", role: "sister", warmth: "warm" })).toEqual({ from: "Anna", to: "Boris", role: "sister", warmth: "warm" });
  });
  it("no one, the same person twice or junk is no edge", () => {
    expect(P.cleanEdge(null)).toBeNull();
    expect(P.cleanEdge("x")).toBeNull();
    expect(P.cleanEdge({ from: "Anna", to: "Anna" })).toBeNull();
    expect(P.cleanEdge({ from: "Anna" })).toBeNull();
  });
  it("keeps a rung by name or index, drops one that is not a rung", () => {
    expect(P.cleanEdge({ from: "A", to: "B", rung: "friend" }).rung).toBe(4);
    expect(P.cleanEdge({ from: "A", to: "B", rung: 6 }).rung).toBe(6);
    expect("rung" in P.cleanEdge({ from: "A", to: "B", rung: 9 })).toBe(false);
    expect("rung" in P.cleanEdge({ from: "A", to: "B", rung: "bestie" })).toBe(false);
  });
  it("rounds and clamps feel; a missing or non-number feel is no feel", () => {
    expect(P.cleanEdge({ from: "A", to: "B", feel: 12.6 }).feel).toBe(13);
    expect(P.cleanEdge({ from: "A", to: "B", feel: -400 }).feel).toBe(-100);
    expect(P.cleanEdge({ from: "A", to: "B", feel: "30" }).feel).toBe(30);
    expect(P.cleanEdge({ from: "A", to: "B", feel: 0 }).feel).toBe(0);
    expect("feel" in P.cleanEdge({ from: "A", to: "B", feel: "much" })).toBe(false);
    expect("feel" in P.cleanEdge({ from: "A", to: "B" })).toBe(false);
  });
  it("ties may be words or objects; unknown ones are dropped and an empty list leaves no key", () => {
    expect(P.cleanEdge({ from: "A", to: "B", ties: ["Sibling", { type: "rival" }, "wizard"] }).ties).toEqual([{ type: "sibling" }, { type: "rival" }]);
    expect("ties" in P.cleanEdge({ from: "A", to: "B", ties: ["wizard"] })).toBe(false);
    expect("ties" in P.cleanEdge({ from: "A", to: "B", ties: "sibling" })).toBe(false);
  });
  it("keeps the last four well-formed marks", () => {
    const marks = [1, 2, 3, 4, 5].map((n) => ({ turn: n, k: "rung", v: "friend" }));
    marks.push({ turn: 6, k: "bogus", v: "x" } as any, { turn: 7, k: "tie", v: "" } as any, { turn: NaN, k: "tie", v: "ex" } as any);
    const out = P.cleanEdge({ from: "A", to: "B", marks });
    expect(out.marks.map((m: any) => m.turn)).toEqual([2, 3, 4, 5]);
  });
  it("`by` is only ever \"player\"", () => {
    expect(P.cleanEdge({ from: "A", to: "B", by: "player" }).by).toBe("player");
    expect("by" in P.cleanEdge({ from: "A", to: "B", by: "sensor" })).toBe(false);
  });
});

describe("applyEdges", () => {
  const ctx = ctxWith("Anna", "Boris", "Clara");

  it("a first edge is stored; the user is never part of one", () => {
    const out = P.applyEdges(ctx, null, { edges: [{ from: "Anna", to: "Boris", role: "sister", warmth: "warm" }, { from: "Anna", to: "user", role: "x", warmth: "y" }] });
    expect(out).toEqual([{ from: "Anna", to: "Boris", role: "sister", warmth: "warm" }]);
  });

  it("a new reading of the same pair changes the words and keeps rung, feel, marks and by", () => {
    const before = [{ from: "Anna", to: "Boris", role: "sister", warmth: "warm", rung: 4, feel: 20, marks: [{ turn: 3, k: "rung", v: "friend", up: true }], by: "player" }];
    const out = P.applyEdges(ctx, { edges: before }, { edges: [{ from: "Anna", to: "Boris", role: "sister", warmth: "cold" }] });
    expect(out).toEqual([{ ...before[0], warmth: "cold" }]);
  });

  it("the sensor cannot set rung, feel, marks or by", () => {
    const out = P.applyEdges(ctx, null, { edges: [{ from: "Anna", to: "Boris", role: "rival", warmth: "cold", rung: 6, feel: 99, marks: [{ turn: 1, k: "rung", v: "x" }], by: "player" }] });
    expect(out).toEqual([{ from: "Anna", to: "Boris", role: "rival", warmth: "cold" }]);
  });

  it("an old snapshot (edges with only the old fields) goes through unchanged when the sensor says nothing about it", () => {
    const old = [{ from: "Anna", to: "Boris", role: "friend", warmth: "warm" }];
    expect(P.applyEdges(ctx, { edges: old }, {})).toEqual(old);
  });

  it("ties the story states are stored and mirrored onto the opposite pair, which is made when missing", () => {
    const out = P.applyEdges(ctx, null, { edges: [{ from: "Anna", to: "Boris", role: "mother", warmth: "warm", ties: ["parent"] }] });
    expect(out).toEqual([
      { from: "Anna", to: "Boris", role: "mother", warmth: "warm", ties: [{ type: "parent" }] },
      { from: "Boris", to: "Anna", role: "", warmth: "", ties: [{ type: "child" }] },
    ]);
  });

  it("a romantic tie is one way: nothing is written on the opposite side", () => {
    const out = P.applyEdges(ctx, null, { edges: [{ from: "Anna", to: "Boris", role: "x", warmth: "y", ties: ["crush"] }] });
    expect(out).toHaveLength(1);
    expect(out[0].ties).toEqual([{ type: "crush" }]);
  });

  it("the opposite pair keeps its own one-sided ties and takes the mirrored ones", () => {
    const before = [
      { from: "Anna", to: "Boris", role: "", warmth: "" },
      { from: "Boris", to: "Anna", role: "", warmth: "", ties: [{ type: "crush" }, { type: "child" }] },
    ];
    const out = P.applyEdges(ctx, { edges: before }, { edges: [{ from: "Anna", to: "Boris", role: "", warmth: "", ties: ["sibling"] }] });
    expect(out[0].ties).toEqual([{ type: "sibling" }]);
    expect(out[1].ties).toEqual([{ type: "sibling" }, { type: "crush" }]);
  });

  it("a pair set by hand keeps its ties against the sensor, and the sensor's mirror does not touch a hand-set opposite", () => {
    const before = [
      { from: "Anna", to: "Boris", role: "x", warmth: "y", ties: [{ type: "sibling" }], by: "player" },
      { from: "Boris", to: "Anna", role: "x", warmth: "y", ties: [{ type: "sibling" }], by: "player" },
      { from: "Clara", to: "Boris", role: "x", warmth: "y" },
    ];
    const out = P.applyEdges(ctx, { edges: before }, { edges: [{ from: "Anna", to: "Boris", role: "foes", warmth: "cold", ties: ["rival"] }, { from: "Clara", to: "Boris", role: "x", warmth: "y", ties: ["boss"] }] });
    expect(out[0].ties).toEqual([{ type: "sibling" }]);
    expect(out[0].role).toBe("foes");
    expect(out[1].ties).toEqual([{ type: "sibling" }]);
    expect(out.find((e: any) => e.from === "Boris" && e.to === "Clara").ties).toEqual([{ type: "subordinate" }]);
  });

  it("two readings in one report do not make a pair twice", () => {
    const out = P.applyEdges(ctx, null, { edges: [{ from: "Anna", to: "Boris", role: "a", warmth: "b" }, { from: "Anna", to: "Boris", role: "c", warmth: "d" }] });
    expect(out).toEqual([{ from: "Anna", to: "Boris", role: "c", warmth: "d" }]);
  });
});
