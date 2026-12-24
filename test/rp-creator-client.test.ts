/**
 * The Creator's wizard on the app side (#629): pinned facts checked after a step, the card and its own lorebook built
 * from an expansion, and the two model picks kept in the browser.
 */
import { describe, expect, it } from "bun:test";
import { addPin, missingPins, pinKept } from "../src/lib/creator/pins";
import { begunSoul, buildCharacter, buildLorebook, layerCard, profileOf, pronounIn, pronounOf } from "../src/lib/creator/build";
import { ageClaims, ageClash } from "../src/lib/creator/checks";
import { relationsOf } from "../src/lib/card-relations";
import { soulsOf } from "../src/lib/soul";
import { loadCreatorModels, saveCreatorModels } from "../src/lib/creator/models";
import { profileOf as storedProfile } from "../src/lib/profile";
import { cardFrom, editCard, ideaFrom, newDraft, withConcepts, withWritten, type CreatorDraft } from "../src/lib/creator/draft";
import type { CrConcept, CrExpansion } from "../src/lib/creator/packs/character.js";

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
  it("an empty first name is filled from the card's name without the family name twice", () => {
    const named = (name: string, identity: Record<string, string>) => profileOf({ ...exp, name, profile: { identity } }).identity;
    expect(named("Marta Sey", { family: "Sey" })).toEqual({ first: "Marta", family: "Sey" });
    expect(named("Marta Sey", {})).toEqual({ first: "Marta Sey" });
    expect(named("Sey", { family: "Sey" })).toEqual({ first: "Sey", family: "Sey" });
  });
  it("gives a layer the text that will be saved", () => {
    const l = layerCard(exp);
    expect(l.name).toBe("Ira");
    expect(l.description).toContain("ferry captain");
    expect(l.first_mes).toBe("The horn sounds twice.");
    expect(profileOf(exp).notes).toEqual({ personality: "Because she owes everyone, she trusts no one." });
  });
});

describe("where the wizard's own parts go in a card", () => {
  const whole: CrExpansion = {
    ...exp, profile: { ...exp.profile, identity: { age: "34", occupation: "ferry captain", pronouns: "she/her" } }, summary: "Ira runs the last ferry.",
    bond: { who: "a debtor", knows: 15, class: "hostile", closer: "You pay.", away: "You pity her." },
    people: [{ name: "Pavlo", relation: "nephew", notes: "Works the ropes.", back: "aunt" }, { name: " ", relation: "nobody", notes: "", back: "" }],
  };
  const c = buildCharacter("char_1", 1000, whole, { opening: "Another night.", portrait: "data:image/png;base64,AAAA" });
  const p = storedProfile(c)!;
  it("the player and the people become Relationships, the other direction a relation of the card", () => {
    expect(p.relationships).toEqual([
      { name: "{{user}}", relation: "a debtor", notes: "Closer: You pay. Further away: You pity her." },
      { name: "Pavlo", relation: "nephew", notes: "Works the ropes." },
    ]);
    expect(relationsOf(c).pairs).toEqual([{ from: "Pavlo", to: "Ira", role: "aunt" }]);
  });
  it("the Summary is what chats read, the Soul begins where the user put it, and the opening and the picture are in place", () => {
    expect(c.personality).toContain("Ira runs the last ferry.");
    expect(soulsOf(c)).toMatchObject({ Ira: { pronouns: "she", class: "hostile", familiarity: 15, begun: true } });
    expect([c.altGreetings, c.avatar]).toEqual([["Another night."], "data:image/png;base64,AAAA"]);
  });
  it("a card without them stays plain: no soul, no relations, no second greeting", () => {
    const plain = buildCharacter("char_1", 1000, exp);
    expect([soulsOf(plain), relationsOf(plain).pairs, plain.altGreetings, storedProfile(plain)!.relationships]).toEqual([{}, [], [], undefined]);
    expect(begunSoul({ ...exp, bond: { who: "a debtor", knows: null, class: "", closer: "", away: "" } })).toBeNull();
  });
  it("reads she, he or neither from the character's own words, in both languages", () => {
    expect(["she/her", "вона/її", "він", "he/they", "they/them", "", "xe"].map(pronounOf)).toEqual(["she", "she", "he", "he", "they", "they", "they"]);
    expect(pronounIn({ identity: { gender: "жінка" } })).toBe("she");
    expect(pronounIn({ identity: { gender: "woman", pronouns: "they/them" } })).toBe("they");
  });
});

describe("the age, checked without a model", () => {
  it("finds the first place that does not fit the Profile", () => {
    expect(ageClash("41", "Not yet forty, she still counts.")).toMatchObject({ quote: "Not yet forty" });
    expect(ageClash("41", "A woman of the river, 41 years old, just past forty.")).toBeNull();
    expect(ageClash("41", "She was in her thirties.")).toMatchObject({ quote: "in her thirties" });
    expect(ageClash("41", "Їй 35, і вона втомилася.")).toMatchObject({ quote: "Їй 35" });
    expect(ageClash("41", "Forty years old and still counting.")).toMatchObject({ quote: "Forty years old" });
    expect(ageClash("41", "She is forty-one years old. Їй сорок один рік.")).toBeNull();
    expect(ageClash("41", "Їй сорок п’ять, не більше.")).toMatchObject({ quote: "Їй сорок п’ять" });
    expect(ageClash("41 рік", "Сорокарічна? Ні: 41-річна жінка.")).toBeNull();
  });
  it("leaves other numbers and a Profile without a number alone", () => {
    expect(ageClaims("Nearly forty men stood on the pier. The crossing takes 35 minutes. Over fifty boats sank.")).toEqual([]);
    expect(ageClash("ageless", "She is 12 years old.")).toBeNull();
    expect(ageClash("", "She is 12 years old.")).toBeNull();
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

describe("the wizard's screens", () => {
  /** A static render reads a store's initial state, so the draft goes in there. */
  const render = async (draft: CreatorDraft) => {
    (globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Dialog } = await import("../src/components/ui/dialog");
    const { useCreator } = await import("../src/lib/creator/wizard");
    const { CharacterCreator } = await import("../src/components/create/character-creator");
    const first = useCreator.getInitialState();
    Object.assign(first, { draft });
    try {
      return renderToStaticMarkup(createElement(Dialog, { open: true }, createElement(CharacterCreator, { onBack: () => {}, onClose: () => {}, onBlank: () => {} })));
    } finally { Object.assign(first, { draft: null }); }
  };
  const concept: CrConcept = { angle: "the debtor", arc: "erosion", name: "Ira", ageBand: "adult", summary: "Runs a ferry.", traits: ["counts coins"], pressure: "", contradiction: "", hook: "" };
  const idea: CreatorDraft = { ...newDraft({ char: "char_1", book: "book_1" }, 1), idea: "a ferry captain" };
  const concepts: CreatorDraft = { ...withConcepts(idea, [concept, { ...concept, name: "Mara" }], [{ q: "Who are you to her?", options: ["a passenger"] }]), askedFrom: ideaFrom(idea), step: "concepts", calls: 1 };
  const card = withWritten(concepts, exp, cardFrom(concepts));

  it("the idea: the field, the pins and a button with its price", async () => {
    const html = await render(idea);
    for (const id of ["creator-step-idea", "creator-idea", "creator-pin-input", "creator-ask"]) expect(html).toContain(`data-testid="${id}"`);
    expect(html).not.toContain('data-testid="creator-to-concepts"');
  });
  it("the idea again, unchanged: forward leads to the concepts and nothing is asked for", async () => {
    const html = await render({ ...concepts, step: "idea" });
    expect(html).toContain('data-testid="creator-to-concepts"');
    expect(html).not.toContain('data-testid="creator-ask"');
    const changed = await render({ ...concepts, step: "idea", idea: "a lighthouse keeper" });
    expect(changed).toContain('data-testid="creator-to-concepts"');
    expect(changed).toContain('data-testid="creator-ask"');
  });
  it("the concepts: every one of them, the questions and what used to be a step of its own", async () => {
    const html = await render(concepts);
    expect(html.split('data-testid="creator-concept"').length - 1).toBe(2);
    for (const id of ["creator-answer", "creator-depth-full", "creator-lang", "creator-write"]) expect(html).toContain(`data-testid="${id}"`);
    expect(html).not.toContain('data-testid="creator-to-card"');
    const again = await render({ ...card, step: "concepts" });
    expect(again).toContain('data-testid="creator-to-card"');
    expect(again).not.toContain('data-testid="creator-write"');
  });
  it("the card: its parts, the check of the pins and both ways to save", async () => {
    const html = await render({ ...card, pins: ["has a cat"] });
    for (const id of ["who", "summary", "bond", "people", "first", "dialogue", "lore", "portrait", "opening"]) expect(html).toContain(`data-testid="creator-part-${id}"`);
    for (const id of ["creator-name", "creator-pins-lost", "creator-save", "creator-save-chat"]) expect(html).toContain(`data-testid="${id}"`);
    // in the Profile's lists, which the Summary stands in for
    const listed = await render({ ...editCard(card, { summary: "Runs a ferry.", profile: { ...exp.profile, lists: { traits: ["dry humour"] } } }), pins: ["dry humour"] });
    expect([listed.includes('data-testid="creator-pins-unread"'), listed.includes('data-testid="creator-pins-lost"')]).toEqual([true, false]);
    for (const id of ["creator-redo", "creator-keep"]) expect(html).toContain(`data-testid="${id}"`);
    expect(await render({ ...card, pins: ["ferry captain"] })).toContain('data-testid="creator-pins-ok"');
  });
  it("the card: an age that differs between its places is pointed at", async () => {
    const older = editCard(card, { first_mes: "Nearly thirty, and tired." });
    const html = await render(older);
    expect(html).toContain('data-testid="creator-age"');
    expect(html).toContain('data-testid="creator-places"');
    expect(await render(card)).toContain('data-testid="creator-age-ok"');
  });
  it("notes and a picture: the same step with another source", async () => {
    const notes = await render({ ...idea, source: "notes", notes: "x" });
    expect([notes.includes('data-testid="creator-notes-file"'), notes.includes('data-testid="creator-idea"')]).toEqual([true, false]);
    const picture = await render({ ...idea, source: "picture" });
    for (const id of ["creator-picture-file", "creator-look", "creator-seen", "creator-idea"]) expect(picture).toContain(`data-testid="${id}"`);
  });
});
