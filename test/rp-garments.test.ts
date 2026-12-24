// The wardrobe figure: which shape, colour and pattern a garment's name gives, and the rules of the card's one-line input.
import { describe, expect, it } from "bun:test";
import { GARMENTS, autoShape, colorOf, isDrawn, patternOf, shapeOf } from "../src/lib/garments";
import { SLOTS, cleanWardrobe, dressFromLine, editItem, emptyWardrobe, keepShapes, slotOf, wardrobeFromText, type SlotKey } from "../src/lib/wardrobe";
import { cleanWardrobesMeta } from "../plugins/engine/plugin.js";

const idOf = (slot: SlotKey, label: string) => autoShape(slot, label)?.id ?? null;

describe("garment shapes", () => {
  it("ids are unique in a slot and pass the stored item's rule", () => {
    for (const slot of SLOTS) {
      if (!isDrawn(slot)) continue;
      const ids = GARMENTS[slot].shapes.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z]{2,12}$/);
    }
  });
  it("words pick the shape in three languages, the usual one otherwise", () => {
    expect(idOf("full", "long green dress")).toBe("maxi");
    expect(idOf("full", "довга зелена сукня")).toBe("maxi");
    expect(idOf("full", "короткое платье")).toBe("mini");
    expect(idOf("full", "пишна синя сукня")).toBe("gown");
    expect(idOf("full", "сіра сукня")).toBe("midi");
    expect(idOf("bottom", "довга спідниця")).toBe("slon");
    expect(idOf("bottom", "short skirt")).toBe("smin");
    expect(idOf("bottom", "чорні джинси")).toBe("trou");
    expect(idOf("feet", "riding boots")).toBe("high");
    expect(idOf("feet", "worn boots")).toBe("ankl");
    expect(idOf("top", "hoodie")).toBe("hood");
    expect(idOf("top", "tank top")).toBe("tank");
  });
  it("what hangs on a garment does not change it", () => {
    expect(idOf("outer", "плащ із каптуром")).toBe("cloa");
    expect(idOf("outer", "coat with a cape")).toBe("coat");
    expect(idOf("full", "black and white ball gown")).toBe("gown");
    expect(colorOf("green dress with a red belt")).toBe(colorOf("green dress"));
    expect(colorOf("сукня з червоним поясом")).toBeNull();
  });
  it("an unknown accessory or held thing is not drawn; makeup never is", () => {
    expect(idOf("accessories", "щось дивне")).toBeNull();
    expect(idOf("held", "a cat")).toBeNull();
    expect(idOf("accessories", "вовняна шаль")).toBe("shaw");
    expect(idOf("held", "ліхтар")).toBe("lan");
    expect(idOf("makeup", "red lipstick")).toBeNull();
  });
  it("a shape picked by hand wins, an unknown id does not", () => {
    expect(shapeOf("full", { label: "сіра сукня", shape: "robe" })?.id).toBe("robe");
    expect(shapeOf("full", { label: "сіра сукня", shape: "nope" })?.id).toBe("midi");
  });
});

describe("garment colours", () => {
  it("every form of the word counts, and whole Latin words only", () => {
    const grey = colorOf("grey dress");
    for (const l of ["сірий худі", "сіра сукня", "сірі капці", "серое пальто"]) expect(colorOf(l)).toBe(grey);
    const white = colorOf("white shirt");
    for (const l of ["білий светр", "біла хустка", "белая рубашка"]) expect(colorOf(l)).toBe(white);
    expect(colorOf("tank top")).toBeNull();
    expect(colorOf("embroidered shirt")).toBeNull();
  });
  it("no colour in the name gives none; a colour stem inside another word is not a colour", () => {
    for (const l of ["чоботи", "сережки", "мереживна білизна", "wool coat"]) expect(colorOf(l)).toBeNull();
  });
  it("dark and light shade the named colour; a material colours what names none", () => {
    expect(colorOf("темно-синє пальто")).not.toBe(colorOf("синє пальто"));
    expect(colorOf("light blue shirt")).not.toBe(colorOf("blue shirt"));
    expect(colorOf("шкіряний пояс")).toBe(colorOf("leather belt"));
    expect(colorOf("чорний шкіряний пояс")).toBe(colorOf("black belt"));
    expect(colorOf("дерев’яне намисто")).toBe(colorOf("wooden beads"));
  });
  it("patterns", () => {
    expect(patternOf("червона картата спідниця")).toBe("plaid");
    expect(patternOf("striped tee")).toBe("stripes");
    expect(patternOf("халат у горошок")).toBe("dots");
    expect(patternOf("plain shirt")).toBeNull();
  });
});

describe("the card's one-line input", () => {
  it("sorts the line, says what is odd and what came off", () => {
    const start = wardrobeFromText("сіра сукня, чоботи")!;
    const r = dressFromLine(start, "чорна сорочка, джинси, хвіст");
    expect(r.wardrobe.slots.top?.[0]?.label).toBe("чорна сорочка");
    expect(r.wardrobe.slots.full).toBeUndefined();
    expect(r.wardrobe.slots.feet?.[0]?.label).toBe("чоботи");
    expect(r.wardrobe.nearby).toBeUndefined();
    expect(r).toMatchObject({ put: 3, odd: ["хвіст"], off: ["сіра сукня"] });
  });
  it("the line knows a ring and a necklace as accessories, not as odd things", () => {
    const r = dressFromLine(emptyWardrobe(), "silver ring, дерев'яне намисто, gizmo");
    expect(r.odd).toEqual(["gizmo"]);
    expect(r.wardrobe.slots.accessories?.length).toBe(3);
  });

  it("two things of one line do not push each other out", () => {
    const r = dressFromLine(emptyWardrobe(), "white shirt, grey sweater, red dress");
    expect(r.wardrobe.slots.top?.[0]?.label).toBe("white shirt");
    expect(r.wardrobe.slots.accessories?.map((i) => i.label)).toEqual(["grey sweater", "red dress"]);
    expect(r.off).toEqual([]);
  });
  it("new garment words", () => {
    expect(["корсет", "waistcoat", "зелений вінок", "накидка", "руде каре", "свитер", "светр"].map(slotOf)).toEqual(["top", "outer", "head", "outer", "hair", "top", "top"]);
  });
});

describe("the drawing picked by hand is stored", () => {
  const w = { v: 1, slots: { full: [{ id: "w1", label: "сіра сукня", shape: "robe" }], feet: [{ id: "w2", label: "boots", shape: "<b>" }] } };
  it("the page and the engine clean it the same way", () => {
    const page = cleanWardrobe(w);
    expect(page?.slots.full?.[0]?.shape).toBe("robe");
    expect(page?.slots.feet?.[0]?.shape).toBeUndefined();
    expect(cleanWardrobesMeta({ "": w })).toEqual({ "": page });
  });
  it("editing keeps the item; an empty shape gives it back to the words", () => {
    const page = cleanWardrobe(w)!;
    expect(editItem(page, "w1", { label: "синя сукня" }).slots.full).toEqual([{ id: "w1", label: "синя сукня", shape: "robe" }]);
    expect(editItem(page, "w1", { shape: "" }).slots.full).toEqual([{ id: "w1", label: "сіра сукня" }]);
    expect(editItem(page, "w1", { label: "  " })).toEqual(page);
  });
  it("saving a chat's clothes to the card keeps it for the same garment", () => {
    const chat = cleanWardrobe({ v: 1, slots: { full: [{ id: "o7", label: "Сіра сукня" }], feet: [{ id: "o8", label: "shoes" }] } })!;
    expect(keepShapes(chat, cleanWardrobe(w)).slots.full).toEqual([{ id: "o7", label: "Сіра сукня", shape: "robe" }]);
    expect(keepShapes(chat, null)).toEqual(chat);
  });
});
