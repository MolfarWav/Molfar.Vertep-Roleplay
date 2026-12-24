// Wardrobe slots, pass 2B: the Dashboard sensor gives worn things a slot and a state, and code keeps the slot rules
// (plugins/relations/plugin.js: applyLedger, settleSlots, the Start outfit block). The word table is the same as src/lib/wardrobe.ts.
import { beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as P from "../plugins/relations/plugin.js";
import { SLOT_WORDS, SLOTS, STATE_WORDS, chatWardrobe, wardrobeFromItems } from "../src/lib/wardrobe";

const wear = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, kind: "wear", text, ...extra });
// a registry mints thing ids once for the whole chat: one counter for every call here
let minted = 50;
const ledger = (items: unknown[], report: unknown) => P.applyLedger(items, 0, "wear", report, [], { newId: () => "o" + ++minted });

describe("the sensor's slots are the wardrobe's", () => {
  it("same slots (held is the holding ledger) and the same word tables", () => {
    expect(P.WEAR_SLOTS).toEqual(SLOTS.filter((s) => s !== "held"));
    expect(P.WEAR_SLOT_WORDS).toEqual(SLOT_WORDS);
    expect(P.WEAR_STATE_WORDS).toEqual(STATE_WORDS);
    expect(P.wearSlotOf("pink knit cardigan")).toBe("outer");
  });
});

describe("applyLedger with slots", () => {
  beforeEach(() => { minted = 50; });
  it("a new worn thing keeps the slot the sensor gave; without one it counts in the slot its words point to, unwritten", () => {
    const r = ledger([], { see: [{ text: "white top", slot: "top" }, { text: "leather boots" }, { text: "silver ring", slot: "nowhere" }] });
    expect(r.items.map((i: { text: string; slot?: string }) => [i.text, i.slot])).toEqual([["white top", "top"], ["leather boots", undefined], ["silver ring", undefined]]);
    expect(r.items.map(P.slotOfItem)).toEqual(["top", "feet", "accessories"]);
    expect(r.off).toEqual([]);
  });

  it("a new thing put in a one-item slot takes the old one off: it lies nearby under its id", () => {
    const r = ledger([wear("o1", "white top", { slot: "top" }), wear("o2", "jeans", { slot: "bottom" })], { see: [{ text: "red shirt", slot: "top" }] });
    expect(r.items.map((i: { id: string }) => i.id)).toEqual(["o2", "o51"]);
    expect(r.off).toEqual([{ id: "o1", item: "white top", where: "nearby" }]);
  });

  it("a dress takes off top and bottom; a top takes off the dress", () => {
    const dressed = ledger([wear("o1", "white top", { slot: "top" }), wear("o2", "jeans", { slot: "bottom" }), wear("o3", "boots", { slot: "feet" })], { see: [{ text: "green silk dress", slot: "full" }] });
    expect(dressed.items.map((i: { id: string }) => i.id)).toEqual(["o3", "o51"]);
    expect(dressed.off.map((o: { id: string }) => o.id)).toEqual(["o1", "o2"]);
    const back = ledger(dressed.items, { see: [{ id: "o1", slot: "top" }] });
    // o1 is not this character's any more (it lies in the scene), so the id alone does nothing here; a new top does
    expect(back.items.map((i: { id: string }) => i.id)).toEqual(["o3", "o51"]);
    const top = ledger(dressed.items, { see: [{ text: "black tee", slot: "top" }] });
    expect(top.off).toEqual([{ id: "o51", item: "green silk dress", where: "nearby" }]);
    expect(top.items.map((i: { id: string }) => i.id)).toEqual(["o3", "o52"]);
  });

  it("a slot guessed from words never takes a garment off (only one the sensor named does)", () => {
    const r = ledger([wear("o1", "white top", { slot: "top" })], { see: [{ text: "black tank top" }] });
    expect(r.items.map((i: { id: string }) => i.id)).toEqual(["o1", "o51"]);
    expect(r.off).toEqual([]);
  });

  it("a listed thing moves to another slot, and its state is set and cleared", () => {
    const moved = ledger([wear("o1", "denim jacket", { slot: "outer" })], { see: [{ id: "o1", slot: "accessories", state: ["wet"] }] });
    expect(moved.items).toEqual([wear("o1", "denim jacket", { slot: "accessories", state: ["wet"] })]);
    expect(moved.changed).toBe(true);
    const dry = ledger(moved.items, { see: [{ id: "o1", state: [] }] });
    expect(dry.items).toEqual([wear("o1", "denim jacket", { slot: "accessories" })]);
    // a state word in the new text sets it too
    const torn = ledger([wear("o2", "white silk gown", { slot: "full" })], { see: [{ id: "o2", text: "torn white silk gown" }] });
    expect(torn.items[0]).toEqual(wear("o2", "torn white silk gown", { slot: "full", state: ["torn"] }));
  });

  it("an old pair in one slot stays as it is until something fresh comes", () => {
    const r = ledger([wear("o1", "white top"), wear("o2", "black tee")], { see: [{ id: "o1" }] });
    expect(r.items.map((i: { id: string }) => i.id)).toEqual(["o1", "o2"]);
    expect(r.off).toEqual([]);
  });

  it("itemsOf keeps a known slot and the states, on worn things only", () => {
    expect(P.itemsOf({ items: [wear("o1", "top", { slot: "top", state: ["wet", "x"] }), wear("o2", "cap", { slot: "hat" }), { id: "o3", kind: "hold", text: "axe", slot: "top" }] })).toEqual([
      wear("o1", "top", { slot: "top", state: ["wet"] }), wear("o2", "cap"), { id: "o3", kind: "hold", text: "axe" },
    ]);
  });
});

describe("the sensor prompt", () => {
  it("asks for slots and states, and the previous default is a past one", () => {
    const d = P.DEFAULT_PROMPTS.sensor as string;
    expect(d).toContain("A worn thing has a slot");
    expect(P.OUTPUT_SHAPE).toContain('"slot": "top"');
    const past = P.PAST_DEFAULT_PROMPTS.sensor as string[];
    expect(past).not.toContain(d);
    expect(past.at(-3)).toBe(past.at(-2)!.replace(/ A worn thing has a slot[^]*?when it no longer holds\./, ""));
    expect(new Set(past).size).toBe(past.length);
  });
});

describe("the start outfit", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rp-wardrobe-"));
  const writeCard = (id: string, name: string, description: string, studio: Record<string, unknown> = {}) => {
    fs.mkdirSync(path.join(root, "characters", id), { recursive: true });
    fs.writeFileSync(path.join(root, "characters", id, "card.json"), JSON.stringify({ spec: "chara_card_v2", name, description, studio, extensions: {} }));
  };
  const fsxOf = () => ({ read: (f: string) => fs.readFileSync(path.join(root, f), "utf8"), list: (d: string) => fs.readdirSync(path.join(root, d)), write: () => {} });
  const base = { v: 1, slots: { top: [{ id: "w1", label: "white top" }], feet: [{ id: "w2", label: "boots" }], held: [{ id: "w3", label: "axe" }] } };

  it("a card's wardrobe stands for its Attire line; the chat's own start wins over the card", () => {
    writeCard("aria", "Aria", "Attire: a green cloak\n\n### Bram\nOutfit: a grey coat", { wardrobe: base });
    expect(P.cardAttires(fsxOf(), { characterId: "aria" })).toEqual([
      { name: "Aria", text: "white top [top]; boots [feet]", base: true },
      { name: "Bram", text: "a grey coat" },
    ]);
    const own = { "": { v: 1, slots: { full: [{ id: "w9", label: "red dress" }] } } };
    expect(P.cardAttires(fsxOf(), { characterId: "aria", wardrobes: own })[0]).toEqual({ name: "Aria", text: "red dress [full]", base: true });
    // a group member reads its own key
    expect(P.wardrobeLine({ slots: { marks: [{ id: "a", label: "scar" }, { id: "b", label: "tattoo" }] } })).toBe("scar [marks]; tattoo [marks]");
  });
});

describe("what the chat shows", () => {
  it("the sensor's slots and states; the newest two held things", () => {
    const w = wardrobeFromItems([
      { id: "o1", kind: "wear", text: "denim jacket", slot: "accessories" }, { id: "o2", kind: "wear", text: "white top", state: ["wet"] },
      { id: "o3", kind: "hold", text: "bag" }, { id: "o4", kind: "hold", text: "axe" }, { id: "o5", kind: "hold", text: "torch" },
    ]);
    expect(w?.slots).toEqual({ top: [{ id: "o2", label: "white top", state: ["wet"] }], accessories: [{ id: "o1", label: "denim jacket" }], held: [{ id: "o4", label: "axe" }, { id: "o5", label: "torch" }] });
  });

  it("once the sensor has things, they win over the chat's start and the card", () => {
    const start = { v: 1 as const, slots: { full: [{ id: "w1", label: "dress" }] } };
    expect(chatWardrobe({ wardrobes: { "": start } }, "", null, [{ id: "o1", kind: "wear", text: "coat" }])?.slots).toEqual({ outer: [{ id: "o1", label: "coat" }] });
    expect(chatWardrobe({ wardrobes: { "": start } }, "", null, [])).toEqual(start);
  });
});
