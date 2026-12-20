// Wardrobe slots (Block 2, pass 2A): the data model, the changes, the migration from the free-text outfit and which
// wardrobe a chat shows. src/lib/wardrobe.ts; the engine's copy of the cleaning rules is in plugins/engine/plugin.js.
import { describe, expect, it } from "bun:test";
import {
  attireOf, baseOf, cardIdOfKey, cardWardrobe, chatWardrobe, cleanWardrobe, cleanWardrobes, clearNearby, clearSlot, emptyWardrobe,
  forgetNearby, nextWardrobeId, putItem, removeItem, setItemState, slotOf, SLOTS, splitOutfit, statesOf, wardrobeFromItems,
  wardrobeFromText, wardrobeKey, whereIs, withChatWardrobe, type Wardrobe,
} from "../src/lib/wardrobe";
import { cleanWardrobeMeta, cleanWardrobesMeta } from "../plugins/engine/plugin.js";

(globalThis as { location?: unknown }).location ??= { pathname: "/app/user/roleplay/", origin: "http://localhost", href: "http://localhost/app/user/roleplay/" };
const { cardToCharacter, characterToCard, chatPatchOf, engineChatToUI, groupToCharacter } = await import("../src/lib/engine");

const item = (id: string, label: string) => ({ id, label });
const w = (slots: Wardrobe["slots"], nearby?: Wardrobe["nearby"]): Wardrobe => ({ v: 1, slots, ...(nearby ? { nearby } : {}) });

describe("the slot list", () => {
  it("is the fixed list: 3 body slots and 13 worn slots", () => {
    expect([...SLOTS]).toEqual(["hair", "makeup", "marks", "head", "face", "outer", "top", "bottom", "full", "underTop", "underBottom", "legwear", "feet", "hands", "accessories", "held"]);
  });
});

describe("cleaning", () => {
  it("drops unknown slots, broken items and repeated ids; keeps a slot to its size; a card base has no nearby", () => {
    const raw = {
      v: 1,
      slots: {
        top: [item("w1", " white top "), item("w2", "second top")],
        held: [item("o1", "axe"), item("o2", "torch"), item("o3", "map")],
        marks: [item("w3", "scar"), { id: "bad id!", label: "x" }, { id: "w4", label: "  " }],
        feet: [item("w1", "again")],
        tail: [item("w9", "tail")],
      },
      nearby: [{ ...item("w5", "coat"), from: "outer", place: "l1" }, { ...item("w6", "hat"), from: "nowhere" }, { ...item("w3", "dup"), from: "marks" }],
    };
    expect(cleanWardrobe(raw)).toEqual(w(
      { top: [item("w1", "white top")], marks: [item("w3", "scar")], held: [item("o1", "axe"), item("o2", "torch")] },
      [{ ...item("w5", "coat"), from: "outer", place: "l1" }],
    ));
    expect(cleanWardrobe(raw, { base: true })?.nearby).toBeUndefined();
  });

  it("keeps an empty wardrobe (everything came off), refuses what is not one", () => {
    expect(cleanWardrobe({ v: 1, slots: {} })).toEqual(emptyWardrobe());
    expect(cleanWardrobe(null)).toBeNull();
    expect(cleanWardrobe([])).toBeNull();
    expect(cleanWardrobes({ "": { slots: {} }, "@a": 5 })).toEqual({ "": emptyWardrobe() });
    expect(cleanWardrobes({ x: 1 })).toBeNull();
  });

  it("keeps only known state flags, in order", () => {
    expect(cleanWardrobe(w({ top: [{ ...item("w1", "shirt"), state: ["open", "shiny", "wet"] }] }))?.slots.top).toEqual([{ ...item("w1", "shirt"), state: ["wet", "open"] }]);
  });

  it("the engine cleans a chat's wardrobes the same way", () => {
    const inputs: unknown[] = [
      null, 5, [], {},
      { "": { slots: { top: [item("w1", " a ")], feet: [item("w2", "boots"), item("w3", "more")], held: [item("w4", "x"), item("w5", "y"), item("w6", "z")] }, nearby: [{ ...item("w7", "coat"), from: "outer", place: " " }] } },
      { "@c": { v: 1, slots: { marks: Array.from({ length: 15 }, (_, i) => item("m" + i, "scar " + i)) }, nearby: Array.from({ length: 25 }, (_, i) => ({ ...item("n" + i, "thing"), from: "accessories" })) }, ["x".repeat(130)]: { slots: {} } },
      { a: { slots: { top: [{ id: "w1", label: "t", state: ["torn", "torn", "x"] }] } }, b: "no" },
    ];
    for (const v of inputs) expect(cleanWardrobesMeta(v)).toEqual(cleanWardrobes(v));
    expect(cleanWardrobeMeta({ slots: { top: [item("w1", "t")] }, nearby: [{ ...item("w2", "c"), from: "outer" }] }, true)).toEqual(cleanWardrobe({ slots: { top: [item("w1", "t")] }, nearby: [{ ...item("w2", "c"), from: "outer" }] }, { base: true }));
  });
});

describe("changes", () => {
  it("a one-item slot sends its old item to nearby; the old wardrobe is not touched", () => {
    const before = w({ top: [item("w1", "white top")] });
    const after = putItem(before, "top", item("w2", "red shirt"), "l1");
    expect(after.slots.top).toEqual([item("w2", "red shirt")]);
    expect(after.nearby).toEqual([{ ...item("w1", "white top"), from: "top", place: "l1" }]);
    expect(before.slots.top).toEqual([item("w1", "white top")]);
  });

  it("a full outfit clears top and bottom, and a top clears the full outfit", () => {
    const dressed = putItem(w({ top: [item("w1", "top")], bottom: [item("w2", "jeans")] }), "full", item("w3", "dress"));
    expect(dressed.slots).toEqual({ full: [item("w3", "dress")] });
    expect(dressed.nearby?.map((n) => [n.id, n.from])).toEqual([["w2", "bottom"], ["w1", "top"]]);
    // back: the top comes from nearby (not twice), the dress goes there
    const back = putItem(dressed, "top", item("w1", "top"));
    expect(back.slots).toEqual({ top: [item("w1", "top")] });
    expect(back.nearby?.map((n) => n.id)).toEqual(["w3", "w2"]);
  });

  it("held keeps the newest two; a multi slot updates an item of the same label", () => {
    let x = putItem(putItem(emptyWardrobe(), "held", item("o1", "axe")), "held", item("o2", "torch"));
    x = putItem(x, "held", item("o3", "map"));
    expect(x.slots.held?.map((i) => i.id)).toEqual(["o2", "o3"]);
    expect(x.nearby?.map((n) => [n.id, n.from])).toEqual([["o1", "held"]]);
    const y = putItem(w({ accessories: [item("w1", "Silver ring")] }), "accessories", { ...item("w2", "silver ring"), state: ["wet"] });
    expect(y.slots.accessories).toEqual([{ id: "w1", label: "silver ring", state: ["wet"] }]);
  });

  it("an item is in one place only: putting it in another slot moves it", () => {
    const x = putItem(w({ outer: [item("w1", "coat")] }), "held", item("w1", "coat"));
    expect(x.slots).toEqual({ held: [item("w1", "coat")] });
    expect(x.nearby).toBeUndefined();
  });

  it("remove, clear, state, forget, scene change", () => {
    const base = w({ top: [item("w1", "shirt")], accessories: [item("w2", "ring"), item("w3", "watch")] });
    const off = removeItem(base, "w1", "l2");
    expect(off.slots.top).toBeUndefined();
    expect(off.nearby).toEqual([{ ...item("w1", "shirt"), from: "top", place: "l2" }]);
    expect(removeItem(base, "nope")).toEqual(base);
    const cleared = clearSlot(base, "accessories");
    expect(cleared.slots.accessories).toBeUndefined();
    expect(cleared.nearby?.map((n) => n.id)).toEqual(["w3", "w2"]);
    const wet = setItemState(base, "w1", "wet", true);
    expect(wet.slots.top).toEqual([{ ...item("w1", "shirt"), state: ["wet"] }]);
    expect(setItemState(wet, "w1", "wet", false).slots.top).toEqual([item("w1", "shirt")]);
    expect(forgetNearby(off, "w1").nearby).toBeUndefined();
    const two = removeItem(removeItem(base, "w1", "l1"), "w2", "l2");
    expect(clearNearby(two, "l2").nearby?.map((n) => n.id)).toEqual(["w2"]);
    expect(clearNearby(two).nearby).toBeUndefined();
    expect(whereIs(two, "w1")).toBe("nearby");
    expect(whereIs(two, "w3")).toBe("accessories");
    expect(nextWardrobeId(two)).toBe("w4");
  });

  it("save to card keeps the slots and leaves nearby out", () => {
    const x = removeItem(w({ top: [item("w1", "shirt")], feet: [item("w2", "boots")] }), "w1");
    expect(baseOf(x)).toEqual(w({ feet: [item("w2", "boots")] }));
    expect(baseOf(removeItem(w({ top: [item("w1", "shirt")] }), "w1"))).toEqual(emptyWardrobe());
  });
});

describe("migration from the free-text outfit", () => {
  it("splits a list, keeps a colour pair together, and drops 'nothing'", () => {
    expect(splitOutfit("black jeans and a white top; grey coat")).toEqual(["black jeans", "white top", "grey coat"]);
    expect(splitOutfit("black and white dress, boots")).toEqual(["black and white dress", "boots"]);
    expect(splitOutfit("nothing")).toEqual([]);
    expect(splitOutfit("чорна і біла сукня, кеди")).toEqual(["чорна і біла сукня", "кеди"]);
  });

  it("sorts English, Ukrainian and Russian garments into slots", () => {
    const cases: [string, string | null][] = [
      ["leather jacket", "outer"], ["white top", "top"], ["high heels", "feet"], ["silk dress", "full"], ["black lace bra", "underTop"],
      ["cotton panties", "underBottom"], ["fishnet stockings", "legwear"], ["wide-brimmed hat", "head"], ["round glasses", "face"],
      ["long braid", "hair"], ["red lipstick", "makeup"], ["dragon tattoo", "marks"], ["leather gloves", "hands"], ["cape", "outer"],
      ["вишиванка", "top"], ["джинси", "bottom"], ["шкіряна куртка", "outer"], ["чорна сукня", "full"], ["кросівки", "feet"],
      ["окуляри", "face"], ["платье", "full"], ["кроссовки", "feet"], ["юбка", "bottom"], ["silver ring", null],
    ];
    for (const [label, slot] of cases) expect([label, slotOf(label)]).toEqual([label, slot]);
    expect(statesOf("wet torn shirt, unbuttoned")).toEqual(["wet", "torn", "open"]);
    expect(statesOf("мокра розстебнута сорочка")).toEqual(["wet", "open"]);
  });

  it("a card's Attire line becomes a base; what no slot names goes to accessories; a second top too", () => {
    const desc = "## Appearance\nEyes: grey\nAttire: **grey coat**, white top, black jeans, silver ring, red shirt, wet boots\nVoice: low";
    expect(attireOf(desc)).toBe("grey coat, white top, black jeans, silver ring, red shirt, wet boots");
    expect(wardrobeFromText(attireOf(desc))).toEqual(w({
      outer: [item("w1", "grey coat")], top: [item("w2", "white top")], bottom: [item("w3", "black jeans")],
      feet: [{ ...item("w6", "wet boots"), state: ["wet"] }],
      accessories: [item("w4", "silver ring"), item("w5", "red shirt")],
    }));
    expect(wardrobeFromText("")).toBeNull();
    expect(attireOf("Одяг: сукня")).toBe("сукня");
  });

  it("the Dashboard sensor's items keep their ids; held things go to held", () => {
    expect(wardrobeFromItems([
      { id: "o3", kind: "wear", text: "white top" }, { id: "o4", kind: "wear", text: "skirt, torn" },
      { id: "o7", kind: "hold", text: "axe" }, { id: "o8", kind: "wear", text: " " },
    ])).toEqual(w({ top: [item("o3", "white top")], bottom: [{ ...item("o4", "skirt, torn"), state: ["torn"] }], held: [item("o7", "axe")] }));
    expect(wardrobeFromItems([])).toBeNull();
  });
});

describe("which wardrobe a chat shows", () => {
  const card = { description: "Attire: grey coat" };
  const own = w({ top: [item("w1", "shirt")] });
  it("the chat's own copy, else the sensor's items, else the card base", () => {
    expect(chatWardrobe({ wardrobes: { "": own } }, "", card)).toEqual(own);
    expect(chatWardrobe({}, "", card, [{ id: "o1", kind: "wear", text: "dress" }])?.slots).toEqual({ full: [item("o1", "dress")] });
    expect(chatWardrobe({}, "", card)?.slots).toEqual({ outer: [item("w1", "grey coat")] });
    expect(chatWardrobe({}, "", { ...card, wardrobe: own })).toEqual(own);
    expect(cardWardrobe({ description: "no attire" })).toBeNull();
    // an empty copy is the chat's answer, not a reason to read the card
    expect(chatWardrobe({ wardrobes: { "": emptyWardrobe() } }, "", card)).toEqual(emptyWardrobe());
  });

  it("keys: the chat's own card, a group member; setting and dropping a copy", () => {
    expect(wardrobeKey("aria", "aria", false)).toBe("");
    expect(wardrobeKey("grp", "bo", true)).toBe("@bo");
    expect(cardIdOfKey("aria", "")).toBe("aria");
    expect(cardIdOfKey("grp", "@bo")).toBe("bo");
    expect(cardIdOfKey("aria", "Ren")).toBeNull();
    const set = withChatWardrobe(undefined, "@bo", emptyWardrobe());
    expect(set).toEqual({ "@bo": emptyWardrobe() });
    expect(withChatWardrobe(set, "@bo", null)).toBeUndefined();
  });
});

describe("the engine adapters", () => {
  it("a card keeps its base in studio.wardrobe, without nearby; a chat keeps its copies in the meta", () => {
    const base = w({ top: [item("w1", "shirt")] });
    const c = { ...groupToCharacter({ id: "x", name: "X", memberIds: [] } as never, []), isGroup: false, wardrobe: base };
    const card = characterToCard(c) as { studio: Record<string, unknown> };
    expect(card.studio.wardrobe).toEqual(base);
    const back = cardToCharacter({ ...card, studio: { ...card.studio, wardrobe: { ...base, nearby: [{ ...item("w2", "c"), from: "outer" }] } } } as never, "x");
    expect(back.wardrobe).toEqual(base);
    expect(cardToCharacter({ ...card, studio: { ...card.studio, wardrobe: undefined } } as never, "x").wardrobe).toBeUndefined();
    expect(chatPatchOf({ wardrobes: { "": base } })).toEqual({ wardrobes: { "": base } });
    expect(chatPatchOf({ wardrobes: undefined })).toEqual({ wardrobes: null });
    const chat = engineChatToUI({ id: "c", characterId: "x", createdAt: 1, wardrobes: { "": base, bad: 5 } } as never, []);
    expect(chat.wardrobes).toEqual({ "": base });
  });
});
