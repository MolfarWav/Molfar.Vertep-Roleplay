/**
 * #574: the words the Relations box shows. A pair that has only just met is not "warm"; a two-sided tie saved on one side is shown
 * as a change on the other side before it happens.
 */
import { describe, expect, it } from "bun:test";
import { edgeWarmth, mirrorBlocked, mirrorChange, pairWarmth, WARMTH_FROM } from "../src/components/dashboard/dash-pair-data";

const edge = (feel?: number) => ({ from: "A", to: "B", role: "", warmth: "", ...(feel === undefined ? {} : { feel }) });

describe("edgeWarmth", () => {
  it("no feeling is unknown; a small one is neutral; only ten or more is warm or cold", () => {
    expect(edgeWarmth(undefined)).toBe("unknown");
    expect(edgeWarmth(edge())).toBe("unknown");
    for (const feel of [0, 2, 5, WARMTH_FROM - 1, -(WARMTH_FROM - 1)]) expect(edgeWarmth(edge(feel))).toBe("neutral");
    expect(edgeWarmth(edge(WARMTH_FROM))).toBe("warm");
    expect(edgeWarmth(edge(80))).toBe("warm");
    expect(edgeWarmth(edge(-WARMTH_FROM))).toBe("cold");
  });
  it("the cold line is the engine's own: a feeling at -10 holds a pair under acquaintance", () => {
    expect(WARMTH_FROM).toBe(10);
  });
});

describe("pairWarmth", () => {
  it("one warm and one cold side is split; neutral next to warm is warm; nothing known is unknown", () => {
    expect(pairWarmth(edge(30), edge(-30))).toBe("mixed");
    expect(pairWarmth(edge(30), edge(3))).toBe("warm");
    expect(pairWarmth(edge(3), edge(4))).toBe("neutral");
    expect(pairWarmth(undefined, undefined)).toBe("unknown");
  });
});

describe("mirrorChange", () => {
  it("says what the opposite side gains and loses", () => {
    expect(mirrorChange([{ type: "parent" }], [])).toEqual({ add: [{ type: "child" }], remove: [] });
    expect(mirrorChange([], [{ type: "sibling" }, { type: "colleague" }])).toEqual({ add: [], remove: [{ type: "sibling" }, { type: "colleague" }] });
    expect(mirrorChange([{ type: "sibling" }], [{ type: "sibling" }, { type: "colleague" }])).toEqual({ add: [], remove: [{ type: "colleague" }] });
  });
  it("leaves one-sided ties and the opposite side's own romance alone", () => {
    expect(mirrorChange([{ type: "crush" }, { type: "other", label: "mentor" }], [{ type: "ex" }])).toEqual({ add: [], remove: [] });
  });
  it("no change when both sides already agree, and takes missing lists", () => {
    expect(mirrorChange([{ type: "parent" }], [{ type: "child" }])).toEqual({ add: [], remove: [] });
    expect(mirrorChange([], undefined)).toEqual({ add: [], remove: [] });
  });
});

describe("mirrorBlocked", () => {
  it("is true when the opposite side’s own ties and the mirrored ones do not fit in four", () => {
    const own = [{ type: "crush" }, { type: "dating" }, { type: "ex" }, { type: "partner" }] as const;
    expect(mirrorBlocked([{ type: "sibling" }], [...own])).toBe(true);
    expect(mirrorBlocked([{ type: "crush" }], [...own])).toBe(false);
    expect(mirrorBlocked([{ type: "sibling" }], [{ type: "crush" }, { type: "dating" }, { type: "ex" }])).toBe(false);
  });
  it("two-sided ties the opposite side already holds do not count twice", () => {
    expect(mirrorBlocked([{ type: "sibling" }], [{ type: "sibling" }, { type: "crush" }, { type: "dating" }, { type: "ex" }])).toBe(false);
  });
  it("takes missing lists", () => {
    expect(mirrorBlocked([], undefined)).toBe(false);
    expect(mirrorBlocked([{ type: "parent" }], undefined)).toBe(false);
  });
});
