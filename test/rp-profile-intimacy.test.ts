// Closeness, and the Summary that can stand in for Closeness and Sexuality (one or the other in the text, never both).
import { describe, expect, it, mock } from "bun:test";

mock.module("@/lib/types", () => ({}));

const {
  acceptDraft, acceptPersonaDraft, acceptSummary, adoptMarkedSections, compileProfile, compileProfileMarked, emptyFields, mergeFill,
  normalizeProfile, PERSONA_SECTION_IDS, profileOf, sectionOn, setSummaryCover, summaryContext, summaryFits, summaryHolds, summaryOn,
  summarySource, summaryStale, summaryStamp, summaryTakes, summaryWants, applyProfile, withSummary,
} = await import("../src/lib/profile");
import type { Profile } from "../src/lib/profile";
// @ts-expect-error a plain js module
const { cleanProfile, FILL_SYSTEM, handleRoute, INTIMACY_SYSTEM, SHAPE, SUMMARY_SYSTEM } = await import("../plugins/profile/plugin.js");
import { SECTION_FIELDS } from "../src/lib/profile";

const PROSE = "Hugs startle Mira at first; with those she trusts she holds on longer than she meant to.";
const base = (sections: Profile["sections"] = { closeness: true, sexuality: true }): Profile => ({
  identity: { first: "Mira", age: "31" },
  lists: { flaws: ["guarded"] },
  closeness: { touch: "freezes, then holds on", afterwards: "goes quiet" },
  sexuality: { orientation: "bi", boundaries: "asks to go slowly" },
  sections,
});
const withText = (p: Profile, on = true) => withSummary(p, { text: PROSE, on }, "intimacy");
const text = (p: Profile) => compileProfile(p).personality;

describe("Closeness", () => {
  it("is off until it is switched on, whatever it holds", () => {
    expect(sectionOn(base({}), "closeness")).toBe(false);
    expect(text(base({}))).toBe("Flaws: guarded");
    expect(text(base({ closeness: true }))).toBe("Flaws: guarded\n\nTouch: freezes, then holds on\nAfter closeness: goes quiet");
  });

  it("leaves a card that never had it exactly as it was", () => {
    const { closeness: _c, ...old } = base({ sexuality: true });
    expect(text(old)).toBe("Flaws: guarded\n\nOrientation: bi\nBoundaries: asks to go slowly");
  });

  it("Fill empty asks for it only while it is on, and never overwrites", () => {
    expect(emptyFields(base({})).closeness).toBeUndefined();
    expect(emptyFields(base()).closeness).toEqual(["affection", "lettingIn", "treasures"]);
    const next = mergeFill(base(), { closeness: { touch: "other", affection: "small gifts", enabled: true } });
    expect(next.closeness).toEqual({ touch: "freezes, then holds on", affection: "small gifts", afterwards: "goes quiet" });
  });

  it("what Structure it files stays in the text once accepted", () => {
    const profile = cleanProfile({ closeness: { touch: "keeps a distance", bogus: "x" } });
    expect(profile.closeness).toEqual({ touch: "keeps a distance", enabled: true });
    expect(text(profile)).toBe("Touch: keeps a distance");
  });

  it("the plugin knows the same fields as the form", () => {
    expect(SHAPE.closeness.text).toEqual([...SECTION_FIELDS.closeness.fields]);
  });

  it("a persona has none", () => {
    expect(PERSONA_SECTION_IDS).not.toContain("closeness");
    const p = acceptPersonaDraft({ name: "Ann" }, { profile: { identity: { first: "Ann" }, closeness: { enabled: true, touch: "x" } } });
    expect(p.description).not.toContain("Touch");
  });

  it("an export's headings read back", () => {
    const p = base({ closeness: true });
    const m = compileProfileMarked(p);
    expect(m.personality).toContain("## Closeness\nTouch: ");
    const back = profileOf({ cardExtras: undefined, ...adoptMarkedSections({ cardExtras: undefined, ...m }) } as never)!;
    expect(back.closeness).toEqual({ touch: "freezes, then holds on", afterwards: "goes quiet" });
  });
});

describe("the Intimacy Summary in the text", () => {
  it("takes the place of both sections, never beside them", () => {
    const out = text(withText(base()));
    expect(out).toBe(`Flaws: guarded\n\n${PROSE}`);
    expect(text(withText(base(), false))).toContain("Touch: ");
  });

  it("a section it does not cover is sent on its own", () => {
    const p = withText(setSummaryCover(base(), "sexuality", false));
    expect(p.intimacy!.covers).toEqual({ closeness: true, sexuality: false });
    expect(text(p)).toBe(`Flaws: guarded\n\n${PROSE}\n\nOrientation: bi\nBoundaries: asks to go slowly`);
  });

  it("is held back when a section it covers is switched off: the off section reaches no chat", () => {
    const p = { ...withText(base()), sections: { closeness: true, sexuality: false } };
    expect(summaryOn(p, "intimacy")).toBe(false);
    expect(text(p)).toBe("Flaws: guarded\n\nTouch: freezes, then holds on\nAfter closeness: goes quiet");
    expect(summaryStale(p, "intimacy")).toBe(true);
    // the user took that part out by hand and says so
    const fits = summaryFits(p, "intimacy");
    expect(fits.intimacy!.covers).toEqual({ closeness: true, sexuality: false });
    expect(text(fits)).toBe(`Flaws: guarded\n\n${PROSE}`);
  });

  it("with both sections off nothing is written", () => {
    const p = { ...withText(base()), sections: {} };
    expect(text(p)).toBe("Flaws: guarded");
    expect(text(withText(base({})))).toBe("Flaws: guarded");
  });

  it("does not depend on the Personality section or its Summary", () => {
    const p = withText({ ...withSummary(base(), { text: "A guarded woman.", on: true }), sections: { closeness: true, sexuality: true } });
    expect(text(p)).toBe(`A guarded woman.\n\n${PROSE}`);
    expect(text({ ...p, sections: { ...p.sections, personality: false } })).toBe(PROSE);
    expect(summaryHolds(p, "closeness")).toBe(true);
    expect(summaryHolds(p, "cognition")).toBe(false);
  });

  it("each character of a card has its own", () => {
    const p: Profile = { ...withText(base()), cast: [{ ...base(), identity: { first: "Olha" } }] };
    const out = text(p);
    expect(out).toContain(`### Mira\nFlaws: guarded\n\n${PROSE}`);
    expect(out.slice(out.indexOf("### Olha"))).toContain("Touch: ");
  });
});

describe("the switches and the stamp", () => {
  it("starts with both, less a section that is off", () => {
    expect(summaryWants(base(), "intimacy")).toEqual({ closeness: true, sexuality: true });
    expect(summaryTakes(base({ closeness: true }), "intimacy")).toEqual({ closeness: true, sexuality: false });
    expect(summarySource(base({ closeness: true }), undefined, "intimacy")).toBe("Touch: freezes, then holds on\nAfter closeness: goes quiet");
  });

  it("a changed field or switch makes the text old; the lists do not", () => {
    const p = withText(base());
    expect(summaryStale(p, "intimacy")).toBe(false);
    expect(summaryStale({ ...p, lists: { flaws: ["other"] } }, "intimacy")).toBe(false);
    expect(summaryStale({ ...p, closeness: { touch: "likes hugs" } }, "intimacy")).toBe(true);
    const off = setSummaryCover(p, "sexuality", false);
    expect(summaryStale(off, "intimacy")).toBe(true);
    expect(text(off)).toBe(text(p));
    // the Personality Summary has its own state
    expect(summaryStale(off)).toBe(false);
  });

  it("the context has the personality and not the fields it is written from", () => {
    const rest = summaryContext(base(), undefined, undefined, "intimacy");
    expect(rest).toContain("Age: 31");
    expect(rest).toContain("Flaws: guarded");
    expect(rest).not.toContain("Touch:");
    expect(rest).not.toContain("Boundaries:");
  });

  it("a wrong shape from a tool is mended", () => {
    const p = normalizeProfile({ intimacy: "Plain text", closeness: "x" });
    expect(p.intimacy).toEqual({ text: "Plain text" });
    expect(p.closeness).toBeUndefined();
    expect(summaryOn(p, "intimacy")).toBe(false);
    expect(normalizeProfile({ intimacy: { text: "a", covers: { closeness: true, cognition: true } } }).intimacy!.covers).toEqual({ closeness: true, sexuality: false });
  });
});

const card = (p: Profile) => ({
  versions: [], scenario: "", firstMessage: "", exampleDialogue: "", systemPromptOverride: "", postHistoryInstructions: "",
  description: "", personality: "", ...applyProfile({ cardExtras: undefined }, p, 1),
}) as never;

describe("accepting", () => {
  it("puts the text into chats and the one before into Versions, and leaves the other Summary alone", () => {
    const p = withSummary(base(), { text: "A guarded woman.", on: true });
    const covers = { closeness: true, sexuality: true };
    const patch = acceptSummary(card(p), { kind: "summary", part: "intimacy", text: PROSE, covers, from: summaryStamp(p, covers, "intimacy") }, 5)!;
    expect(patch.personality).toBe(`A guarded woman.\n\n${PROSE}`);
    expect(patch.versions![0]!.label).toStartWith("Before Summary");
    const next = profileOf(patch as never)!;
    expect(next.summary!.text).toBe("A guarded woman.");
    expect(summaryStale(next, "intimacy")).toBe(false);
  });

  it("Structure it puts the new fields into chats, not the old text", () => {
    const patch = acceptDraft(card(withText(base())), { profile: { closeness: { enabled: true, touch: "new" } } }, 5);
    expect(patch.personality).toContain("Touch: new");
    expect(patch.personality).not.toContain(PROSE);
    expect(profileOf(patch as never)!.intimacy!.text).toBe(PROSE);
  });
});

describe("the plugin's route", () => {
  const mk = (reply?: string) => {
    const files = new Map<string, string>([["characters/c1/card.json", JSON.stringify({ name: "Mira" })]]);
    const asked: any[] = [];
    const host = {
      fs: {
        read: (p: string) => files.get(p) ?? null, exists: (p: string) => files.has(p), write: (p: string, t: string) => { files.set(p, t); },
        remove: (p: string) => { files.delete(p); }, list: () => [],
      },
      llm: { results: reply === undefined ? {} : { summary: { text: reply, model: "m" } }, request: (_id: string, r: unknown) => { asked.push(r); } },
    };
    return { host, files, asked };
  };
  const body = { characterId: "c1", part: "intimacy", name: "Mira", fields: summarySource(base(), undefined, "intimacy"), covers: { closeness: true, sexuality: true }, from: "abcd", rest: "Age: 31" };
  const post = (host: unknown, b: unknown) => handleRoute({ method: "POST", path: "/profile/summary", query: {}, body: b }, host) as any;

  it("asks with its own prompt and the fields", () => {
    const m = mk();
    expect(post(m.host, body).__llmPending).toBe(true);
    expect(m.asked[0].systemPrompt).toBe(INTIMACY_SYSTEM);
    expect(m.asked[0].messages[0].content).toContain("Touch: freezes, then holds on");
    const other = mk();
    post(other.host, { ...body, part: undefined });
    expect(other.asked[0].systemPrompt).toBe(SUMMARY_SYSTEM);
  });

  it("files its proposal apart from the Personality one", () => {
    const m = mk(PROSE);
    const r = post(m.host, body);
    expect(r.json.draft).toMatchObject({ kind: "summary", part: "intimacy", text: PROSE, covers: { closeness: true, sexuality: true }, from: "abcd" });
    expect([...m.files.keys()]).toContain("profile-drafts/intimacy-c1.json");
    const get = (query: Record<string, string>) => (handleRoute({ method: "GET", path: "/profile/summary-draft", query }, m.host) as any).json.draft;
    expect(get({ characterId: "c1" })).toBeNull();
    expect(get({ characterId: "c1", part: "intimacy" }).text).toBe(PROSE);
  });

  it("writes nothing without a filled field, even when the author's text is there", () => {
    const m = mk();
    expect(post(m.host, { ...body, fields: "", original: { description: "A long text.", personality: "" } }).status).toBe(400);
    expect(m.asked).toHaveLength(0);
  });

  it("the prompts leave a character under 18 out, and the answer NONE files nothing", () => {
    expect(INTIMACY_SYSTEM).toContain("under 18");
    expect(FILL_SYSTEM).toContain("under 18");
    expect(INTIMACY_SYSTEM.split("\n")[0]).toContain("NONE");
    const m = mk("NONE");
    expect(post(m.host, body).json).toMatchObject({ ok: false });
    expect(m.files.size).toBe(1);
  });
});
