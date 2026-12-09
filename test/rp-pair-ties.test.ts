/**
 * Pair ties (src/lib/pair-ties.js, #574): the vocabulary of how two characters stand to each other, and its copy in
 * plugins/relations. The words are Social Life's (#366); nothing is read from Social's data.
 */
import { describe, expect, it } from "bun:test";
import * as P from "../src/lib/pair-ties.js";
import { generatedBlock, outOfDate, PLUGINS, withBlock } from "../scripts/sync-pair-ties";
import fs from "node:fs";

describe("rungs and tie types", () => {
  it("keeps Social's seven rungs in order", () => {
    expect(P.PAIR_RUNGS).toEqual(["stranger", "slight", "acquaintance", "penfriend", "friend", "close", "confidant"]);
  });
  it("every two-sided type has an inverse that is itself a type, and the inverse of the inverse is the type", () => {
    for (const [type, def] of Object.entries<any>(P.PAIR_TIE_TYPES)) {
      if (!def.inverse) continue;
      expect(P.PAIR_TIE_TYPES[def.inverse]).toBeDefined();
      expect(P.PAIR_TIE_TYPES[def.inverse].inverse).toBe(type);
    }
  });
  it("a romantic type is one way: no inverse", () => {
    for (const type of ["crush", "dating", "partner", "ex"]) {
      expect(P.pairIsRomance(type)).toBe(true);
      expect((P.PAIR_TIE_TYPES as any)[type].inverse).toBeUndefined();
    }
    expect(P.pairIsRomance("sibling")).toBe(false);
    expect(P.pairIsRomance("nonsense")).toBe(false);
    expect(P.pairIsRomance("constructor")).toBe(false);
  });
});

describe("pairCleanTies", () => {
  it("keeps known types, drops unknown ones and repeats, and stops at four", () => {
    const out = P.pairCleanTies([
      { type: "sibling" }, { type: "sibling" }, { type: "wizard" }, { type: "rival" }, { type: "boss" }, { type: "ex" }, { type: "crush" },
    ]);
    expect(out.map((t: any) => t.type)).toEqual(["sibling", "rival", "boss", "ex"]);
  });
  it("`other` needs a label, which is one line and at most 40 characters", () => {
    expect(P.pairCleanTies([{ type: "other" }, { type: "other", label: "   " }])).toEqual([]);
    const [t] = P.pairCleanTies([{ type: "other", label: "old\nfriend  of the house " + "x".repeat(60) }]);
    expect(t.label).not.toContain("\n");
    expect(t.label.length).toBeLessThanOrEqual(40);
    expect(t.label.startsWith("old friend of the house")).toBe(true);
  });
  it("a label on a type that is not `other` is dropped", () => {
    expect(P.pairCleanTies([{ type: "sibling", label: "twin" }])).toEqual([{ type: "sibling" }]);
  });
  it("takes anything: no list, junk entries, names from the prototype", () => {
    expect(P.pairCleanTies(undefined)).toEqual([]);
    expect(P.pairCleanTies("sibling")).toEqual([]);
    expect(P.pairCleanTies([null, 3, "x", { type: "toString" }, { type: "__proto__" }])).toEqual([]);
  });
});

describe("pairMirrorTies", () => {
  it("turns two-sided ties round and leaves romantic ones", () => {
    expect(P.pairMirrorTies([{ type: "parent" }, { type: "boss" }, { type: "sibling" }, { type: "crush" }, { type: "other", label: "mentor" }])).toEqual([
      { type: "child" }, { type: "subordinate" }, { type: "sibling" },
    ]);
  });
  it("mirroring twice gives the two-sided ties back", () => {
    const mine = [{ type: "parent" }, { type: "rival" }];
    expect(P.pairMirrorTies(P.pairMirrorTies(mine))).toEqual(mine);
  });
});

describe("pairRungIndex", () => {
  it("accepts a name or an index, and says -1 for anything else", () => {
    expect(P.pairRungIndex("friend")).toBe(4);
    expect(P.pairRungIndex(6)).toBe(6);
    expect(P.pairRungIndex(7)).toBe(-1);
    expect(P.pairRungIndex(-1)).toBe(-1);
    expect(P.pairRungIndex(2.5)).toBe(-1);
    expect(P.pairRungIndex("best friends")).toBe(-1);
    expect(P.pairRungIndex(undefined)).toBe(-1);
  });
});

describe("the copy in the plugin", () => {
  it("the plugin carries exactly the source (run: bun scripts/sync-pair-ties.ts)", () => {
    expect(PLUGINS).toEqual(["plugins/relations/plugin.js", "plugins/profile/plugin.js"]);
    expect(outOfDate()).toEqual([]);
  });
  it("the block is the source without `export`, and replacing it twice gives the same file", () => {
    const block = generatedBlock();
    expect(block).not.toMatch(/^export /m);
    expect(block).toContain("function pairCleanTies(");
    for (const rel of PLUGINS) {
      const text = fs.readFileSync(rel, "utf8").replace(/\r\n/g, "\n");
      const once = withBlock(text, block);
      expect(once).toBe(text);
      expect(withBlock(once as string, block)).toBe(once);
    }
  });
  it("a plugin without the markers is reported, not rewritten", () => {
    expect(withBlock("no markers here", generatedBlock())).toBeNull();
  });
});

describe("pairMirrorOnto", () => {
  it("keeps the opposite side's own order, drops two-sided ties that are no longer asked for, adds new ones at the end", () => {
    const current = [{ type: "crush" }, { type: "child" }, { type: "other", label: "mentor" }, { type: "colleague" }];
    expect(P.pairMirrorOnto(current, [{ type: "parent" }, { type: "boss" }])).toEqual([
      { type: "crush" }, { type: "child" }, { type: "other", label: "mentor" }, { type: "subordinate" },
    ]);
  });
  it("an empty ask removes every two-sided tie and keeps the one-sided ones", () => {
    expect(P.pairMirrorOnto([{ type: "sibling" }, { type: "ex" }], [])).toEqual([{ type: "ex" }]);
  });
  it("takes anything for the current side", () => {
    expect(P.pairMirrorOnto(undefined, [{ type: "parent" }])).toEqual([{ type: "child" }]);
    expect(P.pairMirrorOnto("x", "y")).toEqual([]);
  });
  it("never more than four", () => {
    const current = [{ type: "crush" }, { type: "dating" }, { type: "ex" }, { type: "partner" }];
    expect(P.pairMirrorOnto(current, [{ type: "sibling" }])).toHaveLength(4);
  });
});
