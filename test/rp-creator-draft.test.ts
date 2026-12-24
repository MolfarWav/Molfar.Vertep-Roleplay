/**
 * The unfinished character of the New character wizard (#629): what counts as changed (and so costs a call), the versions
 * of a concept, the card before a rewrite, and the copy kept in the browser.
 */
import { describe, expect, it } from "bun:test";
import {
  DRAFT_STORE_MAX, VERSIONS_MAX, answeredQuestions, avoidFor, cardFresh, cardFrom, cardMark, conceptsFresh, dialogueBehind, draftName, draftToText, editCard, editWritten, ideaFrom,
  newDraft, pickedConcept, readDraftText, renameCard, showVersion, swapWritten, togglePin, wasPaid, withConcepts, withWritten, worthKeeping, writeCalls, type CreatorDraft,
} from "../src/lib/creator/draft";
import type { CrConcept, CrExpansion } from "../src/lib/creator/packs/character.js";

const concept = (name: string): CrConcept => ({ angle: "the debtor", arc: "erosion", name, pronouns: "she/her", ageBand: "adult", summary: `${name} runs a ferry.`, traits: ["counts coins"], pressure: "debt", contradiction: "generous", hook: "a fare unpaid" });
const card = (name: string): CrExpansion => ({
  name, tags: ["river"], profile: { identity: { first: name, age: "34" } }, notes: { personality: "Trusts no one.", description: "" },
  scenario: "Dawn at the pier.", first_mes: "The horn sounds twice.", lore: { needed: false, reason: "" },
});
const start = (over: Partial<CreatorDraft> = {}): CreatorDraft => ({ ...newDraft({ char: "char_1", book: "book_1" }, 1), idea: "a ferry captain", ...over });
const withThree = (d = start()): CreatorDraft => {
  const n = withConcepts(d, [concept("Ira"), concept("Mara"), concept("Ada")], [{ q: "Who are you to her?", options: ["a passenger", "a creditor"] }]);
  return { ...n, askedFrom: ideaFrom(d), step: "concepts" };
};
const written = (d: CreatorDraft, name = "Ira") => withWritten(d, card(name), cardFrom(d));

describe("going forward costs a call only when something changed", () => {
  it("concepts stay fresh until the idea, the wish or a pin changes", () => {
    const d = withThree();
    expect(conceptsFresh(d)).toBe(true);
    expect(conceptsFresh({ ...d, idea: " a ferry captain " })).toBe(true);
    expect(conceptsFresh({ ...d, idea: "a lighthouse keeper" })).toBe(false);
    expect(conceptsFresh({ ...d, wish: "darker" })).toBe(false);
    expect(conceptsFresh({ ...d, pins: ["Ira"] })).toBe(false);
    expect(conceptsFresh({ ...d, lang: "Ukrainian" })).toBe(true);
    expect(conceptsFresh(start())).toBe(false);
  });
  it("a trait pinned from a concept does not make the concepts old, but the card is to be written again", () => {
    const d = written(withThree());
    expect(cardFresh(d)).toBe(true);
    const pinned = togglePin(d, "counts coins");
    expect(pinned.pins).toEqual(["counts coins"]);
    expect(conceptsFresh(pinned)).toBe(true);
    expect(cardFresh(pinned)).toBe(false);
    expect(togglePin(pinned, "Counts Coins").pins).toEqual([]);
    expect(cardFresh(togglePin(pinned, "counts coins"))).toBe(true);
  });
  it("a card is fresh for the same concept, answers and size, and an edit of its text does not make it old", () => {
    const d = written(withThree());
    expect(cardFresh({ ...d, picked: 1 })).toBe(false);
    expect(cardFresh({ ...d, depth: "deep" })).toBe(false);
    expect(cardFresh({ ...d, lang: "Ukrainian" })).toBe(false);
    expect(cardFresh({ ...d, adult: true })).toBe(false);
    expect(cardFresh({ ...d, answers: { 0: "a creditor" } })).toBe(false);
    expect(cardFresh({ ...d, answers: { 0: "  " } })).toBe(true);
    expect(cardFresh(editCard(d, { scenario: "Night." }))).toBe(true);
    expect([writeCalls("quick"), writeCalls("full"), writeCalls("deep")]).toEqual([1, 2, 2]);
  });
  it("sends only answered questions, the user's own words too", () => {
    expect(answeredQuestions({ ...withThree(), answers: { 0: " her brother " } })).toEqual([{ q: "Who are you to her?", a: "her brother" }]);
    expect(answeredQuestions(withThree())).toEqual([]);
  });
});

describe("versions", () => {
  it("a new concept joins the ones before it, which stay reachable", () => {
    const d = withConcepts(withThree(), [concept("Vira")], null, 1);
    expect(d.slots.map((s) => s.versions.length)).toEqual([1, 2, 1]);
    expect(pickedConcept({ ...d, picked: 1 })?.name).toBe("Vira");
    expect(pickedConcept({ ...showVersion(d, 1, -1), picked: 1 })?.name).toBe("Mara");
    expect(showVersion(showVersion(d, 1, -1), 1, -1).slots[1]!.at).toBe(0);
    expect(showVersion(d, 1, 1).slots[1]!.at).toBe(1);
    expect(d.questions.length).toBe(1);
  });
  it("three new ones go beside the old ones, and only the last few are kept", () => {
    let d = withThree();
    for (let i = 0; i < 10; i++) d = withConcepts(d, [concept(`A${i}`), concept(`B${i}`), concept(`C${i}`)], []);
    expect(d.slots.length).toBe(3);
    expect(d.slots[0]!.versions.length).toBe(VERSIONS_MAX);
    expect(pickedConcept(d)?.name).toBe("A9");
    expect(d.questions).toEqual([]);
  });
  it("asks not to repeat what stood in the place either", () => {
    const d = withConcepts(withThree(), [concept("Vira")], null, 1);
    expect(avoidFor(d, 1)).toEqual(["the debtor: Ira", "the debtor: Ada", "the debtor: Mara", "the debtor: Vira"]);
    expect(avoidFor(d)).toEqual(["the debtor: Ira", "the debtor: Vira", "the debtor: Ada"]);
    expect(avoidFor(start())).toEqual([]);
  });
});

describe("the written card", () => {
  it("keeps the card before a rewrite one press away, both ways", () => {
    const one = written(withThree(), "Ira");
    expect(one.before).toBeNull();
    const two = written(one, "Irena");
    expect(two.written!.card.name).toBe("Irena");
    expect(two.before!.card.name).toBe("Ira");
    const back = swapWritten(two);
    expect([back.written!.card.name, back.before!.card.name]).toEqual(["Ira", "Irena"]);
    expect(swapWritten(one)).toBe(one);
  });
  it("moves the notes into the Profile, where the form shows them", () => {
    const w = written(withThree()).written!;
    expect(w.card.profile.notes).toEqual({ personality: "Trusts no one." });
    expect(w.card.notes).toEqual({ personality: "", description: "" });
  });
  it("another name reaches the Profile while the two still agree", () => {
    const d = written(withThree());
    const renamed = renameCard(d, "Iryna");
    expect(renamed.written!.card.name).toBe("Iryna");
    expect((renamed.written!.card.profile.identity as { first: string; age: string })).toEqual({ first: "Iryna", age: "34" });
    const own = editCard(d, { profile: { identity: { first: "Iryna Koval" } } });
    expect((renameCard(own, "Ira K.").written!.card.profile.identity as { first: string }).first).toBe("Iryna Koval");
  });
  it("tells that the dialogue is older than the card", () => {
    const d = written(withThree());
    const said = editWritten(d, { dialogue: "<START>", dialogueFrom: cardMark(d.written!.card) });
    expect(dialogueBehind(said.written!)).toBe(false);
    expect(dialogueBehind(editCard(said, { first_mes: "Silence." }).written!)).toBe(true);
    expect(dialogueBehind(editCard(said, { tags: ["x"] }).written!)).toBe(false);
    expect(dialogueBehind(d.written!)).toBe(false);
  });
});

describe("the copy in the browser", () => {
  it("comes back whole", () => {
    const d = { ...editWritten(written(written(withThree()), "Irena"), { dialogue: "<START>", dialogueFrom: "abc", book: { name: "River", entries: [{ kind: "lore" as const, title: "Law", keys: ["river"], content: "No boats.", constant: true }] } }), calls: 5, answers: { 0: "a creditor" }, adult: true };
    expect(readDraftText(draftToText(d))).toEqual(d);
  });
  it("is null for nothing, for junk and for a draft without its ids", () => {
    for (const raw of [null, "", "{", "[]", "5", JSON.stringify({ v: 2 }), JSON.stringify({ ...start(), ids: { char: "", book: "b" } })]) expect(readDraftText(raw)).toBeNull();
  });
  it("leaves out a part that does not hold together and steps back to where it still can stand", () => {
    const d = written(withThree());
    const broken = { ...d, written: { ...d.written, card: { name: 5 } }, slots: [{ versions: [{ nope: 1 }], at: 9 }, d.slots[1]], picked: 7, depth: "huge", pins: ["a", 5] };
    const r = readDraftText(JSON.stringify(broken))!;
    expect(r.written).toBeNull();
    expect(r.step).toBe("concepts");
    expect(r.slots.map((s) => s.versions[0]!.name)).toEqual(["Mara"]);
    expect([r.picked, r.depth, r.pins]).toEqual([0, "full", ["a"]]);
    expect(readDraftText(JSON.stringify({ ...broken, slots: [] }))!.step).toBe("idea");
  });
  it("drops the older card from the stored copy when the draft is very long", () => {
    const d = editCard(written(written(withThree()), "Irena"), { first_mes: "x".repeat(DRAFT_STORE_MAX) });
    expect(readDraftText(draftToText(d))!.before).toBeNull();
    expect(readDraftText(draftToText(d))!.written!.card.name).toBe("Irena");
  });
});

describe("what is worth keeping", () => {
  it("an untouched draft is not, a typed one is, and only a paid one asks before it goes", () => {
    expect(worthKeeping(null)).toBe(false);
    expect(worthKeeping(start({ idea: "  " }))).toBe(false);
    expect(worthKeeping(start())).toBe(true);
    expect([wasPaid(null), wasPaid(start()), wasPaid(withThree())]).toEqual([false, false, true]);
    expect([draftName(start()), draftName(withThree()), draftName(written(withThree(), "Irena"))]).toEqual(["", "Ira", "Irena"]);
  });
});
