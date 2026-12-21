/**
 * Souls on the card (src/lib/soul.ts): the round trip through the card format,
 * the ranges of the contract, the spectrum bands and the draft for Molfar.
 */
import { describe, expect, it } from "bun:test";
// engine.ts reads the frame URL at import time; give it one outside a browser
(globalThis as { location?: unknown }).location ??= { pathname: "/app/user/roleplay/", origin: "http://localhost", href: "http://localhost/app/user/roleplay/" };
const { cardToCharacter, characterToCard } = await import("../src/lib/engine");
import {
  cardTypeOf, clampSoul, finalizeSoul, isNarratorSelf, molfarCandidates, molfarDraftText, minorOf, overlaySoul, refreshOverlays, soulsOf, spectrumBand, stableJson, validSoulName, withCardType, withMinor, withSouls,
  type Soul, type SoulMap,
} from "../src/lib/soul";
import { ASK_MOLFAR_MAX } from "../src/lib/shell-bridge";
import { DICTIONARIES } from "../src/lib/i18n";
import { SPECTRA, TRAITS, STATS, CLASSES, PRONOUNS } from "../src/lib/soul";

const medli: Soul = {
  class: "ally",
  pronouns: "she",
  traits: { shyness: 72 },
  futureField: { keep: "me" },
  locked: true,
  ratedBy: "user",
};

const baseCard = () => ({
  spec: "chara_card_v2",
  name: "Nest",
  description: "d",
  extensions: { talkativeness: "0.5", other_mod: { a: 1 } },
  nickname: "x",
});

/** card → character → patch → card → character, like a save and a reload. */
function roundTrip(char: ReturnType<typeof cardToCharacter>, souls: SoulMap) {
  const patched = { ...char, ...withSouls(char, souls) };
  return cardToCharacter(characterToCard(patched) as never, patched.id);
}

describe("soulsOf", () => {
  it("is empty for a card without souls and tolerates junk", () => {
    expect(soulsOf({})).toEqual({});
    expect(soulsOf({ cardExtras: { extensions: "no" } })).toEqual({});
    expect(soulsOf({ cardExtras: { extensions: { molfar_soul: [] } } })).toEqual({});
    expect(soulsOf({ cardExtras: { extensions: { molfar_soul: { characters: { A: "x", B: { class: "ally" } } } } } }))
      .toEqual({ B: { class: "ally" } });
  });

  it("never lets a soul called __proto__ in", () => {
    const raw = JSON.parse('{"extensions":{"molfar_soul":{"characters":{"__proto__":{"class":"ally"},"Ok":{}}}}}');
    expect(Object.keys(soulsOf({ cardExtras: raw }))).toEqual(["Ok"]);
    expect(validSoulName("__proto__")).toBe(false);
    expect(validSoulName("  ")).toBe(false);
    expect(validSoulName("Medli")).toBe(true);
  });
});

describe("withSouls round trip", () => {
  it("keeps the souls, the other extensions keys, the other card keys and unknown soul keys", () => {
    const char = cardToCharacter(baseCard() as never, "nest");
    const again = roundTrip(char, { Medli: medli });
    expect(soulsOf(again)).toEqual({ Medli: medli });
    expect((soulsOf(again).Medli as Soul).futureField).toEqual({ keep: "me" });
    const ext = again.cardExtras!.extensions as Record<string, unknown>;
    expect(ext.talkativeness).toBe("0.5");
    expect(ext.other_mod).toEqual({ a: 1 });
    expect((ext.molfar_soul as { v: number }).v).toBe(1);
    // card v3 nickname is a field of its own now (4.199.0), still kept through the round trip
    expect(again.nickname).toBe("x");
  });

  it("saving twice keeps everything", () => {
    const char = cardToCharacter(baseCard() as never, "nest");
    const once = roundTrip(char, { Medli: medli });
    const twice = roundTrip(once, { Medli: medli, Garrett: { class: "neutral" } });
    expect(Object.keys(soulsOf(twice))).toEqual(["Medli", "Garrett"]);
    const ext = twice.cardExtras!.extensions as Record<string, unknown>;
    expect(ext.other_mod).toEqual({ a: 1 });
    expect(ext.talkativeness).toBe("0.5");
  });

  it("works on a card with no extras at all", () => {
    const char = cardToCharacter({ spec: "chara_card_v2", name: "Bare" } as never, "bare");
    expect(char.cardExtras).toBeUndefined();
    const again = roundTrip(char, { Bare: { class: "romantic" } });
    expect(soulsOf(again)).toEqual({ Bare: { class: "romantic" } });
  });

  it("keeps unknown keys of molfar_soul itself", () => {
    const char = cardToCharacter({ ...baseCard(), extensions: { molfar_soul: { v: 1, characters: { A: {} }, rings: [1] } } } as never, "n");
    const again = roundTrip(char, { A: { class: "ally" } });
    const mol = (again.cardExtras!.extensions as Record<string, any>).molfar_soul;
    expect(mol.rings).toEqual([1]);
    expect(mol.characters.A.class).toBe("ally");
  });

  it("no souls removes molfar_soul and keeps the rest of extensions", () => {
    const char = cardToCharacter(baseCard() as never, "nest");
    const withOne = roundTrip(char, { Medli: medli });
    const none = roundTrip(withOne, {});
    const ext = none.cardExtras!.extensions as Record<string, unknown>;
    expect("molfar_soul" in ext).toBe(false);
    expect(ext.other_mod).toEqual({ a: 1 });
    expect(soulsOf(none)).toEqual({});
  });

  it("no souls leaves an empty extensions when molfar_soul was all it held", () => {
    const char = cardToCharacter({ spec: "chara_card_v2", name: "Bare", extensions: { molfar_soul: { v: 1, characters: { A: {} } } } } as never, "bare");
    const none = roundTrip(char, {});
    expect(none.cardExtras).toEqual({ extensions: {} });
    expect(characterToCard(none).extensions).toEqual({});
    expect(soulsOf(none)).toEqual({});
  });

  it("does not touch an empty extensions object it did not fill", () => {
    const char = cardToCharacter({ spec: "chara_card_v2", name: "Bare", extensions: {} } as never, "bare");
    expect(withSouls(char, {}).cardExtras).toEqual(char.cardExtras);
  });
});

describe("clampSoul", () => {
  it("clamps ranges to integers and keeps unknown keys", () => {
    const s = clampSoul({
      class: "hostile",
      start: { trust: 99, comfort: -99, attraction: 3.6, hostility: 250 },
      traits: { shyness: 140, dominance: -4, patience: 50.4 },
      spectra: { introvert_extrovert: 101, pessimist_optimist: -1 },
      pulseBase: { arousal: 400 },
      mystery: 7,
    });
    expect(s.start).toEqual({ trust: 20, comfort: -20, attraction: 4, hostility: 100 });
    expect(s.traits).toEqual({ shyness: 100, dominance: 0, patience: 50 });
    expect(s.spectra).toEqual({ introvert_extrovert: 100, pessimist_optimist: 0 });
    expect(s.pulseBase).toEqual({ arousal: 100 });
    expect(s.mystery).toBe(7);
  });

  it("drops hostility outside the hostile class, bad enums and non-finite numbers", () => {
    const s = clampSoul({ class: "ally", start: { hostility: 30, trust: Number.NaN } as never, pronouns: "xe" as never });
    expect(s.start).toEqual({});
    expect(s.pronouns).toBeUndefined();
    expect(clampSoul({ class: "weird" as never }).class).toBeUndefined();
  });

  it("limits rules, aliases and coping", () => {
    const rules = Array.from({ length: 20 }, (_, i) => ({ cue: ` cue ${i} `, event: "raised_voice", stat: "comfort", x: i === 0 ? 9 : 1.5 }));
    const s = clampSoul({
      triggers: [...rules, { cue: "  ", event: "e", stat: "trust", x: 2 }],
      values: [{ cue: "kept word", event: "kept_promise", stat: "trust", x: 0.2 }],
      aliases: ["A", "a", " B ", "", ...Array.from({ length: 20 }, (_, i) => `n${i}`)],
      coping: "x".repeat(500),
    });
    expect(s.triggers).toHaveLength(12);
    expect(s.triggers![0]).toMatchObject({ cue: "cue 0", x: 3 });
    expect(s.values![0]!.x).toBe(1);
    expect(s.aliases).toHaveLength(16);
    expect(s.aliases!.slice(0, 2)).toEqual(["A", "B"]);
    expect(s.coping).toHaveLength(300);
  });

  it("leaves a clean soul alone", () => {
    expect(clampSoul(medli)).toEqual(medli);
  });

  it("familiarity: its own 0..100 scale outside the ±20 start, unknown stays absent", () => {
    expect(clampSoul({ familiarity: 75, start: { trust: 50 } })).toEqual({ familiarity: 75, start: { trust: 20 } });
    expect(clampSoul({ familiarity: 140 }).familiarity).toBe(100);
    expect(clampSoul({ familiarity: -3 }).familiarity).toBe(0);
    expect(clampSoul({ familiarity: 33.6 }).familiarity).toBe(34);
    expect(clampSoul({ familiarity: 0 }).familiarity).toBe(0);
    expect(clampSoul({ familiarity: Number.NaN })).not.toHaveProperty("familiarity");
    // a numeric string reads as its number, as the start values do and as the plugin's normalizeSoul reads it
    expect(clampSoul({ familiarity: "50" as never }).familiarity).toBe(50);
    expect(clampSoul({ familiarity: "lots" as never })).not.toHaveProperty("familiarity");
    expect(clampSoul({ class: "ally" })).not.toHaveProperty("familiarity");
  });
});

describe("spectrumBand", () => {
  it("has its edges where the contract puts them", () => {
    expect([0, 24, 25, 44, 45, 55, 56, 75, 76, 100].map(spectrumBand)).toEqual([
      "farLeft", "farLeft", "left", "left", "middle", "middle", "right", "right", "farRight", "farRight",
    ]);
  });
});

describe("molfarDraftText", () => {
  const character = { id: "nest", name: "Nest" };
  it("names the card, the sources and the one file to write", () => {
    const text = molfarDraftText({ character, names: ["Garrett"], lorebookIds: ["book1"], chatIds: ["c1", "c2"] });
    expect(text).toContain('"Nest" (id nest)');
    expect(text).toContain("Characters: Garrett.");
    expect(text).toContain("data/characters/nest/card.json");
    expect(text).toContain("book1");
    expect(text).toContain("data/dashboard/soul-drafts/nest.json");
    expect(text).toContain('"by": "molfar"');
    expect(text.endsWith(" ")).toBe(true);
  });

  it("says 'its main characters' when no names are given", () => {
    expect(molfarDraftText({ character, names: [], lorebookIds: [], chatIds: [] })).toContain("Characters: its main characters.");
  });

  it("stays within the limit however much it is given", () => {
    const text = molfarDraftText({
      character: { id: "n".repeat(60), name: "N".repeat(200) },
      names: Array.from({ length: 200 }, (_, i) => `Character with a long name number ${i}`),
      lorebookIds: Array.from({ length: 100 }, (_, i) => `lorebook-${i}-${"x".repeat(50)}`),
      chatIds: ["a", "b", "c", "d", "e"],
    });
    expect(text.length).toBeLessThanOrEqual(ASK_MOLFAR_MAX);
    expect(text).toContain("data/dashboard/soul-drafts/");
  });
});

describe("stableJson", () => {
  it("ignores key order and undefined values", () => {
    expect(stableJson({ b: 1, a: { d: 2, c: [1, { z: 1, y: 2 }] }, u: undefined })).toBe(stableJson({ a: { c: [1, { y: 2, z: 1 }], d: 2 }, b: 1 }));
    expect(stableJson({ a: 1 })).not.toBe(stableJson({ a: 2 }));
  });
});

describe("soul strings", () => {
  it("every stat, trait, spectrum word, class and pronoun has an English and a Ukrainian label", () => {
    const keys = [
      ...STATS.map((s) => `soul.stat.${s}`),
      ...TRAITS.map((s) => `soul.trait.${s}`),
      ...SPECTRA.flatMap(([, l, r]) => [`soul.spec.${l}`, `soul.spec.${r}`]),
      ...CLASSES.map((s) => `soul.class.${s}`),
      ...PRONOUNS.map((s) => `soul.pron.${s}`),
    ];
    for (const k of keys) {
      expect((DICTIONARIES.en as Record<string, string>)[k], k).toBeTruthy();
      expect((DICTIONARIES.uk as Record<string, string>)[k], k).toBeTruthy();
    }
  });
});

describe("minor names", () => {
  const withBoth = () => {
    const char = cardToCharacter({ ...baseCard(), extensions: { ...baseCard().extensions, molfar_soul: { v: 1, characters: { A: { class: "ally" } }, rings: [1] } } } as never, "n");
    return char;
  };

  it("minorOf reads the list tolerantly: trimmed, unique case-insensitively, at most 64", () => {
    expect(minorOf({})).toEqual([]);
    expect(minorOf({ cardExtras: { extensions: { molfar_soul: { minor: "no" } } } })).toEqual([]);
    expect(minorOf({ cardExtras: { extensions: { molfar_soul: { minor: [" Guard ", "guard", "", 3, "Cook"] } } } })).toEqual(["Guard", "Cook"]);
    const many = Array.from({ length: 80 }, (_, i) => `n${i}`);
    expect(minorOf({ cardExtras: { extensions: { molfar_soul: { minor: many } } } })).toHaveLength(64);
  });

  it("withMinor keeps characters, unknown keys and other extensions", () => {
    const char = withBoth();
    const next = { ...char, ...withMinor(char, [" стражник ", "Стражник", "Cook"]) };
    expect(minorOf(next)).toEqual(["стражник", "Cook"]);
    expect(soulsOf(next)).toEqual({ A: { class: "ally" } });
    const ext = next.cardExtras!.extensions as Record<string, any>;
    expect(ext.other_mod).toEqual({ a: 1 });
    expect(ext.molfar_soul.rings).toEqual([1]);
  });

  it("withSouls keeps minor", () => {
    const char = { ...withBoth(), ...withMinor(withBoth(), ["Cook"]) };
    const saved = { ...char, ...withSouls(char, { A: { class: "ally" }, B: {} }) };
    expect(minorOf(saved)).toEqual(["Cook"]);
    const none = { ...saved, ...withSouls(saved, {}) };
    expect(minorOf(none)).toEqual(["Cook"]);
    expect(soulsOf(none)).toEqual({});
  });

  it("an empty list drops minor, and the bag when nothing else is in it", () => {
    const char = cardToCharacter({ spec: "chara_card_v2", name: "Bare" } as never, "bare");
    const one = { ...char, ...withMinor(char, ["Cook"]) };
    expect(minorOf(one)).toEqual(["Cook"]);
    const cleared = { ...one, ...withMinor(one, []) };
    expect(cleared.cardExtras).toEqual({ extensions: {} });
    const kept = { ...withBoth(), ...withMinor(withBoth(), []) };
    expect(soulsOf(kept)).toEqual({ A: { class: "ally" } });
  });

  it("round-trips through the card format", () => {
    const char = cardToCharacter(baseCard() as never, "nest");
    const again = cardToCharacter(characterToCard({ ...char, ...withMinor(char, ["Cook"]) }) as never, "nest");
    expect(minorOf(again)).toEqual(["Cook"]);
    expect((again.cardExtras!.extensions as Record<string, unknown>).other_mod).toEqual({ a: 1 });
  });
});

describe("card kind", () => {
  it("cardTypeOf reads a known kind and nothing else", () => {
    expect(cardTypeOf({})).toBeNull();
    expect(cardTypeOf({ cardExtras: { extensions: { molfar_card_type: "narrator" } } })).toBe("narrator");
    expect(cardTypeOf({ cardExtras: { extensions: { molfar_card_type: "wizard" } } })).toBeNull();
    expect(cardTypeOf({ cardExtras: { extensions: "no" } })).toBeNull();
  });

  it("withCardType keeps souls, minor and every other extensions key, through the card format", () => {
    const char = cardToCharacter({ ...baseCard(), extensions: { ...baseCard().extensions, molfar_soul: { v: 1, characters: { A: { class: "ally" } }, minor: ["Cook"] } } } as never, "n");
    const typed = { ...char, ...withCardType(char, "narrator") };
    const again = cardToCharacter(characterToCard(typed) as never, "n");
    expect(cardTypeOf(again)).toBe("narrator");
    expect(soulsOf(again)).toEqual({ A: { class: "ally" } });
    expect(minorOf(again)).toEqual(["Cook"]);
    expect((again.cardExtras!.extensions as Record<string, unknown>).other_mod).toEqual({ a: 1 });
    // souls and minor writes keep the kind
    const saved = { ...typed, ...withSouls(typed, { B: {} }), };
    expect(cardTypeOf(saved)).toBe("narrator");
    expect(cardTypeOf({ ...typed, ...withMinor(typed, []) })).toBe("narrator");
  });

  it("clearing the kind removes the key, also when it was all there was, through a save that merges", () => {
    const bare = cardToCharacter({ spec: "chara_card_v2", name: "Bare" } as never, "b");
    const set = { ...bare, ...withCardType(bare, "single") };
    expect(cardTypeOf(set)).toBe("single");
    const cleared0 = { ...set, ...withCardType(set, null) };
    expect(cardTypeOf(cleared0)).toBeNull();
    // the engine writes the old card file merged with the card it is sent
    const onDisk = { ...characterToCard(set), ...characterToCard(cleared0) };
    expect(cardTypeOf(cardToCharacter(onDisk as never, "b"))).toBeNull();
    expect(cardTypeOf(cardToCharacter(characterToCard(cleared0) as never, "b"))).toBeNull();
    const char = cardToCharacter(baseCard() as never, "n");
    const cleared = { ...char, ...withCardType({ ...char, ...withCardType(char, "group") }, null) };
    expect("molfar_card_type" in (cleared.cardExtras!.extensions as object)).toBe(false);
    expect((cleared.cardExtras!.extensions as Record<string, unknown>).other_mod).toEqual({ a: 1 });
  });
});

describe("refreshOverlays", () => {
  const saved: SoulMap = { Medli: { class: "ally", traits: { dominance: 40 }, locked: true, ratedBy: "user" } };
  const v1: Soul = { class: "ally", traits: { dominance: 55 } };
  const v2: Soul = { class: "ally", traits: { dominance: 70 } };
  // the state right after v1 was laid over the saved Medli
  const shown = () => ({
    work: { Medli: overlaySoul(v1, "molfar") } as SoulMap,
    proposedNames: ["Medli"],
    overlaidFrom: { Medli: stableJson(v1) },
    edited: new Set<string>(),
    wasBlank: new Set<string>(),
  });

  it("changes nothing while the proposal is the one that was laid over", () => {
    const r = refreshOverlays({ ...shown(), saved, proposals: { Medli: v1 }, by: "molfar" });
    expect(r.changed).toBe(false);
    expect(r.work.Medli).toEqual(overlaySoul(v1, "molfar"));
    expect(r.proposedNames).toEqual(["Medli"]);
  });

  it("puts a newer proposal in, signed by who made it, and remembers it", () => {
    const r = refreshOverlays({ ...shown(), saved, proposals: { Medli: v2 }, by: "auto" });
    expect(r.changed).toBe(true);
    expect(r.work.Medli).toEqual({ ...v2, ratedBy: "auto" });
    expect(r.overlaidFrom.Medli).toBe(stableJson(v2));
    expect(r.proposedNames).toEqual(["Medli"]);
  });

  it("leaves a soul the user edited since", () => {
    const s = shown();
    s.work.Medli = { ...s.work.Medli!, traits: { dominance: 10 } };
    s.edited.add("Medli");
    const r = refreshOverlays({ ...s, saved, proposals: { Medli: v2 }, by: "molfar" });
    expect(r.work.Medli!.traits).toEqual({ dominance: 10 });
    expect(r.proposedNames).toEqual(["Medli"]);
  });

  it("puts the saved soul back when the proposal is gone", () => {
    const r = refreshOverlays({ ...shown(), saved, proposals: {} });
    expect(r.work.Medli).toEqual(saved.Medli);
    expect(r.proposedNames).toEqual([]);
    expect(r.overlaidFrom).toEqual({});
  });

  it("a gone proposal for a name without a saved soul: blank if it was blank, else removed", () => {
    const s = { ...shown(), work: { T: overlaySoul(v1, "auto") } as SoulMap, proposedNames: ["T"], overlaidFrom: { T: stableJson(v1) } };
    const blank = refreshOverlays({ ...s, saved: {}, proposals: {}, wasBlank: new Set(["T"]) });
    expect(blank.work.T).toEqual({});
    expect(blank.reblank).toEqual(["T"]);
    const gone = refreshOverlays({ ...s, saved: {}, proposals: {} });
    expect("T" in gone.work).toBe(false);
    expect(gone.reblank).toEqual([]);
  });

  it("a gone proposal does not undo the user's edits, but the name stops being proposed", () => {
    const s = shown();
    s.work.Medli = { ...s.work.Medli!, traits: { dominance: 10 } };
    s.edited.add("Medli");
    const r = refreshOverlays({ ...s, saved, proposals: {} });
    expect(r.work.Medli!.traits).toEqual({ dominance: 10 });
    expect(r.proposedNames).toEqual([]);
  });

  it("does not mutate its input", () => {
    const s = shown();
    const before = stableJson([s.work, s.proposedNames, s.overlaidFrom]);
    refreshOverlays({ ...s, saved, proposals: { Medli: v2 }, by: "molfar" });
    expect(stableJson([s.work, s.proposedNames, s.overlaidFrom])).toBe(before);
  });

  it("what the form shows after a refresh is what a save writes", () => {
    const r = refreshOverlays({ ...shown(), saved, proposals: { Medli: v2 }, by: "molfar" });
    const written = finalizeSoul(r.work.Medli!, false);
    expect(written).toEqual({ ...clampSoul(v2), ratedBy: "molfar", locked: true });
    expect((written.traits as { dominance: number }).dominance).toBe(70);
    // an edited soul is signed by the user
    expect(finalizeSoul(r.work.Medli!, true).ratedBy).toBe("user");
  });
});

describe("molfarCandidates", () => {
  const base = { cardName: "Yes, My Liege", cardType: "narrator" as const, guests: [], minor: [], draft: null };

  it("the narrator case: known names, aliases, minor names and the card's own name are left out", () => {
    const names = molfarCandidates({
      ...base,
      seen: ["Yes, My Liege", "Kefka", "стражник", "Medli", "Медли", "Chandra"],
      souls: { Medli: { aliases: ["Медли"] }, "T'Sha": {} },
      draft: { characters: {}, minor: ["Kefka", "стражник"] },
    });
    expect(names).toEqual(["Chandra"]);
  });

  it("the card's own name stays for other kinds", () => {
    const seen = ["Nest", "Garrett"];
    expect(molfarCandidates({ ...base, cardName: "Nest", cardType: "single", seen, souls: {} })).toEqual(["Nest", "Garrett"]);
    expect(molfarCandidates({ ...base, cardName: "Nest", cardType: null, seen, souls: {} })).toEqual(["Nest", "Garrett"]);
    expect(molfarCandidates({ ...base, cardName: "nest", cardType: "narrator", seen, souls: {} })).toEqual(["Garrett"]);
  });

  it("guests come first, names are unique case-insensitively, souls come from several maps", () => {
    const names = molfarCandidates({
      ...base,
      guests: ["Garrett", "Zed"],
      seen: ["garrett", "Ivo", "ZED", "Nia"],
      souls: [{ Nia: {} }, { Ivo: {} }],
    });
    expect(names).toEqual(["Garrett", "Zed"]);
  });

  it("proposed names, their aliases and the card's minor names are left out", () => {
    const names = molfarCandidates({
      ...base,
      seen: ["Ann", "Анна", "Bob", "Cook", "Dee"],
      souls: {},
      minor: ["cook"],
      draft: { characters: { Ann: { aliases: ["Анна"] }, Bob: {} } },
    });
    expect(names).toEqual(["Dee"]);
  });

  it("is empty when everybody is known", () => {
    expect(molfarCandidates({ ...base, seen: ["A"], souls: { A: {} } })).toEqual([]);
  });
});

describe("isNarratorSelf", () => {
  it("is true only for the card's own name on a narrator card, ignoring case and spaces", () => {
    expect(isNarratorSelf({ cardName: "Yes, My Liege", cardType: "narrator" }, " yes, my liege ")).toBe(true);
    expect(isNarratorSelf({ cardName: "Yes, My Liege", cardType: "narrator" }, "Medli")).toBe(false);
    expect(isNarratorSelf({ cardName: "Nest", cardType: "single" }, "Nest")).toBe(false);
    expect(isNarratorSelf({ cardName: "Nest", cardType: null }, "Nest")).toBe(false);
  });
});
