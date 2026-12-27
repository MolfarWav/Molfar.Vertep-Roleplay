// Manage tags merges tags that differ only in letter case (#712): which spelling stays, what each card and the tag list get, and the undo.
import { describe, expect, it } from "bun:test";
import { mergedRecords, mergedTags, tagKey, tagTwins, unmergedRecords, unmergedTags } from "../src/lib/tag-twins";
import { saveInTurn } from "../src/lib/save-in-turn";
import type { Tag } from "../src/lib/types";

const card = (...tags: string[]) => ({ tags });
const tag = (name: string, order: number, more: Partial<Tag> = {}): Tag => ({ id: `t${order}`, name, color: `#00000${order}`, textColor: "#ffffff", visible: true, asFolder: false, order, ...more });

describe("tags that differ only in letter case", () => {
  it("finds the pairs, keeps the spelling most cards use and counts the cards that change", () => {
    const cards = [card("academy", "noir"), card("Academy"), card("Academy", "Noir city"), card("ACADEMY", "academy")];
    // academy 2, Academy 2, ACADEMY 1: the tie goes to the one the list has first
    expect(tagTwins(cards, ["Academy", "academy"])).toEqual([
      { keep: "Academy", names: [{ name: "Academy", n: 2 }, { name: "academy", n: 2 }, { name: "ACADEMY", n: 1 }], cards: 2 },
    ]);
    expect(tagTwins([...cards, card("academy")], ["Academy", "academy"])[0]!.keep).toBe("academy");
  });

  it("a tag that is only on cards counts, and one that is only in the list too", () => {
    expect(tagTwins([card("elf"), card("Elf"), card("Elf")], [])).toEqual([{ keep: "Elf", names: [{ name: "Elf", n: 2 }, { name: "elf", n: 1 }], cards: 1 }]);
    expect(tagTwins([card("Elf")], ["elf"])).toEqual([{ keep: "Elf", names: [{ name: "Elf", n: 1 }, { name: "elf", n: 0 }], cards: 0 }]);
  });

  it("a card with the same tag twice is one card, and an empty name is no tag", () => {
    expect(tagTwins([card("elf", "elf"), card("Elf"), card("Elf")], ["", " "])[0]!.names).toEqual([{ name: "Elf", n: 2 }, { name: "elf", n: 1 }]);
  });

  it("works for Cyrillic", () => {
    const cards = [card("маги"), card("Маги"), card("МАГИ", "їжа"), card("Маги", "Їжа")];
    expect(tagTwins(cards, []).map((g) => [g.keep, g.cards])).toEqual([["Маги", 2], ["їжа", 1]]);
    expect(mergedTags(["Ґанок", "ҐАНОК", "ліс"], "ґанок")).toEqual(["ґанок", "ліс"]);
    // "й" as one sign and as "и" with a breve
    expect(tagKey("Й")).toBe(tagKey("и\u0306"));
  });

  it("different words are not twins", () => {
    expect(tagTwins([card("elf", "elves", "half-elf", "half elf")], ["Dwarf"])).toEqual([]);
  });
});

describe("a card's tags", () => {
  it("every spelling becomes the kept one, once, where the first stood", () => {
    expect(mergedTags(["noir", "academy", "x", "Academy"], "Academy")).toEqual(["noir", "Academy", "x"]);
    expect(mergedTags(["Academy", "x", "academy"], "Academy")).toEqual(["Academy", "x"]);
  });

  it("a card that has only the kept spelling, or none, is not touched", () => {
    expect(mergedTags(["Academy", "x"], "Academy")).toBeNull();
    expect(mergedTags(["x"], "Academy")).toBeNull();
  });

  it("the undo gives the card what it had", () => {
    for (const before of [["noir", "academy", "x", "Academy"], ["ACADEMY"], ["Academy", "x", "academy"]]) {
      expect(unmergedTags(mergedTags(before, "Academy")!, before, "Academy")).toEqual(before);
    }
  });

  it("the undo keeps what changed on the card since", () => {
    expect(unmergedTags(["Academy", "x", "new"], ["academy", "x"], "Academy")).toEqual(["academy", "x", "new"]);
    // the tag was taken off the card meanwhile: it does not come back
    expect(unmergedTags(["x"], ["academy", "x"], "Academy")).toBeNull();
    expect(unmergedTags(["Academy"], ["Academy"], "Academy")).toBeNull();
  });
});

describe("the tag list", () => {
  it("keeps the kept spelling's colour and visibility and drops the others", () => {
    const list = [tag("academy", 0), tag("noir", 1), tag("Academy", 2, { visible: false })];
    expect(mergedRecords(list, "Academy")).toEqual([list[1]!, list[2]!]);
  });

  it("the kept spelling was only on cards: the first of the others takes its name", () => {
    const list = [tag("ACADEMY", 3, { visible: false }), tag("academy", 0, { color: "#abcdef" })];
    expect(mergedRecords(list, "Academy")).toEqual([{ ...list[1]!, name: "Academy" }]);
  });

  it("a folder stays a folder whichever spelling it was", () => {
    const list = [tag("academy", 0, { asFolder: true }), tag("Academy", 1)];
    expect(mergedRecords(list, "Academy")).toEqual([{ ...list[1]!, asFolder: true }]);
  });

  it("a spelling still on a card that did not save keeps its record", () => {
    const list = [tag("academy", 0), tag("Academy", 1), tag("ACADEMY", 2)];
    expect(mergedRecords(list, "Academy", undefined, new Set(["academy"])).map((t) => t.name)).toEqual(["academy", "Academy"]);
    expect(mergedRecords([list[0]!], "Academy", undefined, new Set(["academy"]))).toEqual([list[0]!]);
  });

  it("personas and characters do not mix", () => {
    const list = [tag("academy", 0), tag("Academy", 1), tag("academy", 2, { scope: "persona" }), tag("Academy", 3, { scope: "persona" })];
    expect(mergedRecords(list, "Academy").map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
    expect(mergedRecords(list, "Academy", "persona").map((t) => t.id)).toEqual(["t0", "t1", "t3"]);
  });

  it("the undo puts the group's records back and leaves the rest as it is now", () => {
    const before = [tag("ACADEMY", 0, { asFolder: true }), tag("academy", 1), tag("noir", 2)];
    const now = [...mergedRecords(before, "Academy").map((t) => (t.name === "noir" ? { ...t, color: "#123456" } : t)), tag("made since", 3)];
    const back = unmergedRecords(now, before, "Academy").sort((a, b) => a.order - b.order);
    expect(back).toEqual([before[0]!, before[1]!, { ...before[2]!, color: "#123456" }, tag("made since", 3)]);
  });
});

describe("saving many cards", () => {
  it("saves a few at a time and counts them", async () => {
    let now = 0;
    let most = 0;
    const counts: number[] = [];
    const rows = Array.from({ length: 20 }, (_, i) => i);
    const saved = await saveInTurn(rows, async () => {
      most = Math.max(most, ++now);
      await Promise.resolve();
      now--;
      return true;
    }, (n) => counts.push(n));
    expect(saved).toEqual(rows);
    expect(most).toBeLessThanOrEqual(4);
    expect(counts.at(-1)).toBe(20);
  });

  it("stops at a failure and says which were saved", async () => {
    let calls = 0;
    const rows = Array.from({ length: 50 }, (_, i) => i);
    const saved = await saveInTurn(rows, async (i) => {
      calls++;
      await Promise.resolve();
      if (i === 6) throw new Error("engine away");
      return true;
    });
    expect(saved).not.toContain(6);
    expect(saved.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(calls).toBeLessThan(12);
    expect(await saveInTurn([], async () => true)).toEqual([]);
  });
});
