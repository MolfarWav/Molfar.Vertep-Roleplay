/**
 * The Creator's wizard on the app side (#629): pinned facts checked after a step, the card and its own lorebook built
 * from an expansion, and the two model picks kept in the browser.
 */
import { describe, expect, it } from "bun:test";
import { addPin, missingPins, pinKept } from "../src/lib/creator/pins";
import { buildCharacter, buildLorebook, layerCard, profileOf } from "../src/lib/creator/build";
import { loadCreatorModels, saveCreatorModels } from "../src/lib/creator/models";
import { profileOf as storedProfile } from "../src/lib/profile";
import type { CrExpansion } from "../src/lib/creator/packs/character.js";

const exp: CrExpansion = {
  name: "Ira",
  tags: ["noir", "harbour"],
  profile: { identity: { age: "34", occupation: "ferry captain" }, behaviors: { speech: "Short sentences, river slang." }, lists: { fears: ["debt collectors"] } },
  notes: { personality: "Because she owes everyone, she trusts no one.", description: "" },
  scenario: "Dawn at the pier.",
  first_mes: "The horn sounds twice.",
  lore: { needed: true, reason: "the river guild" },
};

describe("pinned facts", () => {
  it("finds a pin whole, by its words in any order, or by a Cyrillic word with another ending", () => {
    expect(pinKept("Her name is Ira", "Ira, her name.")).toBe(true);
    expect(pinKept("ferry captain", "She is the captain of a ferry.")).toBe(true);
    expect(pinKept("Живе в Одесі", "Вона живе в Одеса з дитинства")).toBe(true);
    expect(missingPins(["age 34", "has a cat"], "Age: 34. A dog.")).toEqual(["has a cat"]);
  });
  it("adds a pin once, trimmed and capped", () => {
    expect(addPin(["Ira"], " ira ")).toEqual(["Ira"]);
    expect(addPin([], "  x  ")).toEqual(["x"]);
    expect(addPin(Array.from({ length: 12 }, (_, i) => `p${i}`), "more").length).toBe(12);
    expect(addPin([], "y".repeat(500))[0]!.length).toBe(120);
  });
});

describe("building the card", () => {
  it("writes the Profile in and compiles it into description and personality", () => {
    const c = buildCharacter("char_1", 1000, exp, { exampleDialogue: "<START>\n{{char}}: \"Hm.\"", bookId: "book_1" });
    expect(c.id).toBe("char_1");
    expect(c.name).toBe("Ira");
    expect(c.scenario).toBe("Dawn at the pier.");
    expect(c.firstMessage).toBe("The horn sounds twice.");
    expect(c.tags).toEqual(["noir", "harbour"]);
    expect(c.embeddedLorebookId).toBe("book_1");
    expect(c.exampleDialogue).toContain("<START>");
    expect(c.description).toContain("ferry captain");
    expect(c.personality).toContain("Short sentences");
    expect(c.personality).toContain("trusts no one");
    const p = storedProfile(c)!;
    expect(p.identity?.first).toBe("Ira");
    expect(p.compiled?.at).toBe(1000);
  });
  it("is the same card for the same draft (a second save writes one record)", () => {
    expect(buildCharacter("char_1", 5, exp)).toEqual(buildCharacter("char_1", 5, exp));
  });
  it("gives a layer the text that will be saved", () => {
    const l = layerCard(exp);
    expect(l.name).toBe("Ira");
    expect(l.description).toContain("ferry captain");
    expect(l.first_mes).toBe("The horn sounds twice.");
    expect(profileOf(exp).notes).toEqual({ personality: "Because she owes everyone, she trusts no one." });
  });
});

describe("building the lorebook", () => {
  it("makes an embedded book linked to the card, constant and secret entries kept", () => {
    const b = buildLorebook("book_1", "River", [
      { kind: "faction", title: "The Guild", keys: ["The Guild", "guild"], content: "Wants the pier.", constant: false },
      { kind: "lore", title: "River law", keys: ["river"], content: "No boat sails at night.", constant: true },
      { kind: "person", title: "Mara", keys: ["Mara"], content: "A smuggler.", constant: false, secret: { knownBy: ["Ira"], cover: "a fishmonger", reveal: ["ledger"] } },
    ], "char_1", (i) => `we_${i}`);
    expect(b.isEmbedded).toBe(true);
    expect(b.linkedCharacterIds).toEqual(["char_1"]);
    expect(b.entries.map((e) => e.id)).toEqual(["we_0", "we_1", "we_2"]);
    expect(b.entries[1]!.status).toBe("constant");
    expect(b.entries[0]!.status).toBe("normal");
    expect(b.entries[2]!.secret).toEqual({ knownBy: ["Ira"], cover: "a fishmonger", reveal: ["ledger"] });
    expect(b.entries[0]!.order).toBe(100);
  });
});

describe("the two models", () => {
  it("keeps both picks and drops anything unreadable", () => {
    const mem: Record<string, string> = {};
    const store = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    expect(loadCreatorModels(store)).toEqual({ ideas: "", writing: "" });
    saveCreatorModels({ ideas: "c/lively", writing: "c/careful" }, store);
    expect(loadCreatorModels(store)).toEqual({ ideas: "c/lively", writing: "c/careful" });
    mem["rp.creator.models"] = JSON.stringify({ ideas: "has space", writing: 5 });
    expect(loadCreatorModels(store)).toEqual({ ideas: "", writing: "" });
    mem["rp.creator.models"] = "{not json";
    expect(loadCreatorModels(store)).toEqual({ ideas: "", writing: "" });
  });
});

describe("the wizard's first step", () => {
  it("renders the idea, the pins, the wish and the two model picks, with nothing saved", async () => {
    (globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Dialog } = await import("../src/components/ui/dialog");
    const { CharacterCreator } = await import("../src/components/create/character-creator");
    const html = renderToStaticMarkup(createElement(Dialog, { open: true }, createElement(CharacterCreator, { onBack: () => {}, onClose: () => {}, onBlank: () => {} })));
    expect(html).toContain('data-testid="creator-step-idea"');
    expect(html).toContain('data-testid="creator-idea"');
    expect(html).toContain('data-testid="creator-pin-input"');
    expect(html).toContain('data-testid="creator-ask"');
  });
});
