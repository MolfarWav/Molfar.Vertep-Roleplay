/**
 * #574 step 3: the sensor names an event between two characters (not the user's); code turns it into feeling and rung
 * on the two edges of the pair. The event list is short, an unknown event counts for nothing, a pair set by hand is left alone.
 */
import fs from "node:fs";
import { describe, expect, it } from "bun:test";

import { PAIR_RUNGS } from "../src/lib/pair-ties.js";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

const ctxWith = (...names: string[]) => ({ reg: {}, nameCache: new Map(names.map((n) => [n, n])) });
const ctx = ctxWith("Anna", "Boris", "Clara", "Dmytro", "Eva");
// a name the registry does not take for a person: null
ctx.nameCache.set("Nobody", null as any);
ctx.nameCache.set("user", "user");
const side = (edges: any[], from: string, to: string) => edges.find((e) => e.from === from && e.to === to);
const report = (...pairEvents: any[]) => ({ pairEvents });

describe("the event list", () => {
  it("is short, and every entry says how much the feeling moves", () => {
    const names = Object.keys(P.PAIR_EVENTS);
    expect(names.length).toBeLessThanOrEqual(16);
    for (const n of names) expect(Number.isInteger(P.PAIR_EVENTS[n].feel)).toBe(true);
  });
  it("the thresholds go up, one rung at a time", () => {
    for (let i = 1; i < P.PAIR_RUNG_FEEL.length; i++) expect(P.PAIR_RUNG_FEEL[i]).toBeGreaterThan(P.PAIR_RUNG_FEEL[i - 1]);
    expect(P.PAIR_RUNG_FEEL.length).toBe(PAIR_RUNGS.length);
  });
});

describe("applyPairEvents", () => {
  it("a directed event: the one acted on feels all of it towards the doer, the doer half; both edges are made", () => {
    const out = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: "helped" }), 5);
    expect(side(out, "Boris", "Anna")).toMatchObject({ feel: 6, ev: { k: "helped", turn: 5 } });
    expect(side(out, "Anna", "Boris")).toMatchObject({ feel: 3 });
  });

  it("a mutual event moves both sides all the way", () => {
    const out = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: "quarrel" }), 2);
    expect(side(out, "Anna", "Boris").feel).toBe(-8);
    expect(side(out, "Boris", "Anna").feel).toBe(-8);
  });

  it("an event that is not in the list counts for nothing, and the edges are not made", () => {
    expect(P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: "adored" }, { from: "Anna", to: "Boris", event: "toString" }, { from: "Anna", to: "Boris" }), 1)).toEqual([]);
  });

  it("an id of the user's Event vocabulary of the same meaning is read as its pair event; one with no pair meaning still counts for nothing (#576)", () => {
    const out = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: "insult" }), 1);
    expect(side(out, "Boris", "Anna")).toMatchObject({ feel: -8, ev: { k: "quarrel", turn: 1 } });
    const hit = P.applyPairEvents(ctx, [], report({ from: "Boris", to: "Anna", event: "attacked_her" }), 1);
    expect(side(hit, "Anna", "Boris").feel).toBe(-14);
    for (const k of ["tender_kiss", "hug", "gave_order", "overruled_her", "unwanted_touch", "manipulated_her"]) {
      expect(P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: k }), 1)).toEqual([]);
    }
  });

  it("every alias is an id of the user's Event vocabulary and points to a pair event", () => {
    const src = fs.readFileSync(new URL("../plugins/relations/plugin.js", import.meta.url), "utf8");
    for (const [from, to] of Object.entries(P.PAIR_EVENT_ALIASES as Record<string, string>)) {
      expect(src).toContain(`", "${from}", "`);
      expect(Object.keys(P.PAIR_EVENTS)).toContain(to);
      expect(Object.keys(P.PAIR_EVENTS)).not.toContain(from);
    }
  });

  it("the user is never part of a pair event, nor the same person twice, nor someone who is not a person", () => {
    const out = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "user", event: "helped" }, { from: "user", to: "Anna", event: "helped" }, { from: "Anna", to: "Anna", event: "helped" }, { from: "Anna", to: "Nobody", event: "helped" }), 1);
    expect(out).toEqual([]);
  });

  it("the name of the event may be written in any case", () => {
    const out = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: " Helped " }), 1);
    expect(side(out, "Boris", "Anna").feel).toBe(6);
  });

  it("one event per pair in a report, either way round; at most four pairs", () => {
    const out = P.applyPairEvents(ctx, [], report(
      { from: "Anna", to: "Boris", event: "helped" },
      { from: "Boris", to: "Anna", event: "quarrel" },
      { from: "Anna", to: "Clara", event: "helped" },
      { from: "Anna", to: "Dmytro", event: "helped" },
      { from: "Anna", to: "Eva", event: "helped" },
      { from: "Clara", to: "Dmytro", event: "helped" },
    ), 1);
    expect(side(out, "Boris", "Anna").feel).toBe(6);
    expect(side(out, "Eva", "Anna").feel).toBe(6);
    expect(side(out, "Dmytro", "Clara")).toBeUndefined();
    expect(out).toHaveLength(8);
  });

  it("the same event for the same pair on the next turn is not counted again; two turns on it is", () => {
    const first = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: "helped" }), 5);
    const again = P.applyPairEvents(ctx, first.map((e: any) => ({ ...e })), report({ from: "Anna", to: "Boris", event: "helped" }), 6);
    expect(side(again, "Boris", "Anna").feel).toBe(6);
    const later = P.applyPairEvents(ctx, again.map((e: any) => ({ ...e })), report({ from: "Anna", to: "Boris", event: "helped" }), 7);
    expect(side(later, "Boris", "Anna").feel).toBe(12);
    const other = P.applyPairEvents(ctx, first.map((e: any) => ({ ...e })), report({ from: "Anna", to: "Boris", event: "confided" }), 6);
    expect(side(other, "Boris", "Anna").feel).toBe(14);
  });

  it("only the direction set by hand is left as it is", () => {
    const hand = [{ from: "Boris", to: "Anna", role: "", warmth: "", rung: 5, feel: 60, by: "player" }];
    const out = P.applyPairEvents(ctx, structuredClone(hand), report({ from: "Anna", to: "Boris", event: "betrayal" }), 9);
    expect(side(out, "Boris", "Anna")).toEqual(hand[0]);
    expect(side(out, "Anna", "Boris")).toMatchObject({ rung: 0, feel: -12 });
  });

  it("no list, or anything that is not a list, changes nothing", () => {
    const edges = [{ from: "Anna", to: "Boris", role: "x", warmth: "y" }];
    expect(P.applyPairEvents(ctx, edges, {}, 1)).toEqual(edges);
    expect(P.applyPairEvents(ctx, edges, { pairEvents: "helped" }, 1)).toEqual(edges);
    expect(P.applyPairEvents(ctx, edges, null, 1)).toEqual(edges);
  });

  it("the old words of an edge stay when an event moves it", () => {
    const edges = [{ from: "Boris", to: "Anna", role: "sister", warmth: "warm", ties: [{ type: "sibling" }] }];
    const out = P.applyPairEvents(ctx, edges, report({ from: "Anna", to: "Boris", event: "helped" }), 3);
    expect(side(out, "Boris", "Anna")).toMatchObject({ role: "sister", warmth: "warm", ties: [{ type: "sibling" }], feel: 6 });
  });
});

describe("the rung", () => {
  const run = (events: string[], start: any[] = []) => {
    let edges: any[] = start;
    events.forEach((event, i) => {
      // two turns apart, so the repeat guard stays out of the way
      edges = P.applyPairEvents(ctx, edges, report({ from: "Anna", to: "Boris", event }), 1 + i * 2);
    });
    return side(edges, "Boris", "Anna");
  };

  it("first contact makes a stranger a slight acquaintance, and writes a milestone", () => {
    const e = run(["met"]);
    expect(e.rung).toBe(1);
    expect(e.marks).toEqual([{ turn: 1, k: "rung", v: "slight", up: true }]);
  });

  it("good turns raise it one step at a time and the feeling carries it", () => {
    const e = run(["met", "helped", "confided", "confided", "helped", "alliance", "alliance", "alliance"]);
    expect(e.feel).toBeGreaterThanOrEqual(20);
    expect(e.rung).toBeGreaterThanOrEqual(3);
    const marks = e.marks.map((m: any) => m.v);
    expect(marks).toEqual([...new Set(marks)]);
    expect(e.marks.length).toBeLessThanOrEqual(4);
  });

  it("never rises by two steps in one turn, even when the feeling has jumped past two thresholds", () => {
    const start = [{ from: "Boris", to: "Anna", role: "", warmth: "", rung: 1, feel: 54 }];
    expect(run(["confided"], start).rung).toBe(2);
  });

  it("a quarrel does not lower a rung by itself, but a cold feeling holds it under acquaintance, and betrayal caps it", () => {
    const start = [{ from: "Boris", to: "Anna", role: "", warmth: "", rung: 5, feel: 60 }];
    expect(run(["quarrel"], start).rung).toBe(5);
    const cold = [{ from: "Boris", to: "Anna", role: "", warmth: "", rung: 5, feel: -4 }];
    const e = run(["quarrel"], cold);
    expect(e.feel).toBe(-12);
    expect(e.rung).toBe(2);
    expect(e.marks.at(-1)).toEqual({ turn: 1, k: "rung", v: "acquaintance" });
    expect(run(["betrayal"], start).rung).toBe(2);
  });

  it("feeling stays between -100 and 100", () => {
    const hot = [{ from: "Boris", to: "Anna", role: "", warmth: "", rung: 6, feel: 98 }];
    expect(run(["reconciled"], hot).feel).toBe(100);
    const cold = [{ from: "Boris", to: "Anna", role: "", warmth: "", rung: 0, feel: -95 }];
    expect(run(["betrayal"], cold).feel).toBe(-100);
  });
});

describe("a snapshot carries the new fields through", () => {
  it("cleanEdge keeps ev and drops a malformed one", () => {
    expect(P.cleanEdge({ from: "A", to: "B", ev: { k: "helped", turn: 3 } }).ev).toEqual({ k: "helped", turn: 3 });
    expect("ev" in P.cleanEdge({ from: "A", to: "B", ev: { k: "", turn: 3 } })).toBe(false);
    expect("ev" in P.cleanEdge({ from: "A", to: "B", ev: "helped" })).toBe(false);
  });
  it("applyEdges keeps what an event wrote, and the sensor still cannot write it", () => {
    const ev = P.applyPairEvents(ctx, [], report({ from: "Anna", to: "Boris", event: "helped" }), 2);
    const next = P.applyEdges(ctx, { edges: ev }, { edges: [{ from: "Boris", to: "Anna", role: "sister", warmth: "warm", feel: 99, ev: { k: "x", turn: 99 } }] });
    expect(side(next, "Boris", "Anna")).toMatchObject({ role: "sister", feel: 6, ev: { k: "helped", turn: 2 } });
  });
});

describe("the sensor prompt asks for them", () => {
  const text = P.DEFAULT_PROMPTS.sensor as string;
  const past = P.PAST_DEFAULT_PROMPTS.sensor as string[];

  it("names every event of the table, and no other", () => {
    const rule = text.split("\n").find((l) => l.startsWith("- pairEvents:"))!;
    expect(rule).toBeDefined();
    for (const name of Object.keys(P.PAIR_EVENTS)) expect(rule).toContain(name);
  });

  it("the shape carries pairEvents and ties", () => {
    expect(P.OUTPUT_SHAPE).toContain('"pairEvents": [ { "from": "name", "to": "name", "event": "id" } ]');
    expect(P.OUTPUT_SHAPE).toContain('"ties": ["type"]');
  });

  // the default those versions led to, before the wardrobe slots (Block 2B) changed the outfit rule
  const pairDefault = past.at(-2)!;

  it("the version before is a past default without the rule, and it differs by exactly the three pair lines", () => {
    const before = past.at(-4)!;
    expect(before).not.toContain("pairEvents");
    expect(before).toContain('- Between two other characters, name no event: describe it in "edges".');
    const extra = pairDefault.split("\n").filter((l) => !before.split("\n").includes(l));
    expect(extra).toHaveLength(3);
    expect(before.split("\n").filter((l) => !pairDefault.split("\n").includes(l))).toHaveLength(2);
  });


  it("each event has a trigger line, and the rule sends a deed between two other characters to pairEvents, not to events (#575)", () => {
    const rule = text.split("\n").find((l) => l.startsWith("- pairEvents:"))!;
    for (const name of Object.keys(P.PAIR_EVENTS)) expect(rule).toMatch(new RegExp(name + ": "));
    expect(rule).toContain('is never an entry in "events": it is one entry in pairEvents');
  });

  it("the previous wording is a past default and differs from the default it led to by that one line", () => {
    const newest = past.at(-3)!;
    expect(newest).toContain("(first real contact)");
    expect(newest).not.toContain('is never an entry in "events"');
    const extra = pairDefault.split("\n").filter((l) => !newest.split("\n").includes(l));
    expect(extra).toHaveLength(1);
    expect(newest.split("\n").filter((l) => !pairDefault.split("\n").includes(l))).toHaveLength(1);
  });
});
