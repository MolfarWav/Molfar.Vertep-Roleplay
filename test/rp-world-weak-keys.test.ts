/**
 * World records: a bare common noun is not a key for a place or a thing, and the keys come in the story's language plus English.
 * "DST kitchen" with the key "kitchen" brought the record in for every kitchen, the player's own included.
 */
import { describe, expect, it } from "bun:test";
import { CHRONICLER_SYSTEM, KEYS_SYSTEM, weakKey } from "../plugins/world/plugin.js";

describe("weakKey", () => {
  it("rejects a bare common noun for a place or a thing", () => {
    expect(weakKey("kitchen", "DST kitchen", "place")).toBe(true);
    expect(weakKey("Kitchen", "DST kitchen", "place")).toBe(true);
    expect(weakKey("dresser", "IKEA dresser", "thing")).toBe(true);
    expect(weakKey("house", "Ava's house", "place")).toBe(true);
  });
  it("rejects the Ukrainian and Russian forms of one", () => {
    expect(weakKey("кухня", "кухня DST", "place")).toBe(true);
    expect(weakKey("кухні", "кухня DST", "place")).toBe(true);
    expect(weakKey("будинок", "Будинок Ави", "place")).toBe(true);
  });
  it("keeps a key that carries its own name or owner", () => {
    expect(weakKey("DST kitchen", "DST kitchen", "place")).toBe(false);
    expect(weakKey("Ava's place", "Ava's house", "place")).toBe(false);
    expect(weakKey("кухня DST", "DST kitchen", "place")).toBe(false);
    expect(weakKey("Corvus", "Corvus Inn", "place")).toBe(false);
  });
  it("keeps a key that is the whole name of the record, and leaves people and groups alone", () => {
    expect(weakKey("kitchen", "Kitchen", "place")).toBe(false);
    expect(weakKey("kitchen", "DST kitchen", "person")).toBe(false);
    expect(weakKey("club", "Night Club", "group")).toBe(false);
  });
});

describe("the key prompts", () => {
  it("name the weak-key rule and ask for the English twin", () => {
    for (const prompt of [CHRONICLER_SYSTEM, KEYS_SYSTEM]) {
      expect(prompt).toContain("never just \"kitchen\"");
      expect(prompt).toContain("English twin");
      expect(prompt).not.toContain("its main word");
    }
  });
});
