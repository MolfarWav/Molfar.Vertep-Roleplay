/**
 * The Profile's Cognition section and its retired fields (P1-A): cognition compiles once into Personality right
 * after the lists, starts off until filled, belongs to characters and cast members but not personas; the retired
 * fields (scent, quirks, habits, bodyLanguage, motivations, underStress) keep compiling while filled, are not
 * offered when empty, never come from a model, and survive accepting a Structure it draft. All data is fictional.
 */
import { describe, expect, it } from "bun:test";
import {
  APPEARANCE, BACKGROUND, BEHAVIORS, CIRCLES, CLOSENESS, COGNITION, GOALS, LISTS, RETIRED, SEXUALITY, SECTION_FIELDS,
  acceptDraft, acceptPersonaDraft, adoptMarkedSections, compileProfile, compileProfileMarked, emptyFields, keepRetired,
  mergeFill, normalizeProfile, profileFromMarked, profileOf, sectionOn, skippedFields, withProfile, type Profile,
} from "../src/lib/profile";
import { profileFill } from "../src/lib/persona-list";
import { FIELDS, FILL_SYSTEM, SHAPE, SYSTEM, cleanProfile, handleRoute } from "../plugins/profile/plugin.js";
import { crExpandSystem, CR_DIALOGUE_SYSTEM } from "../src/lib/creator/packs/character.js";

const cognition = { livedExperience: "Has run a night ferry for ten years; has never been to the capital", selfPerception: "Thinks she is the calm one", blindSpots: "Snaps first when a passenger is late", thinkingStyle: "Counts exits before faces" };
const card = (profile: Profile | null) => ({ description: "", personality: "", versions: [], scenario: "", firstMessage: "", exampleDialogue: "", systemPromptOverride: "", postHistoryInstructions: "", ...withProfile({}, profile) });

describe("cognition: compile", () => {
  it("writes one labelled block into personality, right after the Personality lists and before Behaviors", () => {
    const p: Profile = { identity: { first: "Mara" }, lists: { traits: ["steady"] }, cognition, behaviors: { speech: "Short sentences" } };
    const { description, personality } = compileProfile(p);
    expect(description).toBe("Full name: Mara");
    expect(personality).toBe([
      "Traits: steady",
      [
        `Lived experience: ${cognition.livedExperience}`,
        `Self-perception: ${cognition.selfPerception}`,
        `Blind spots: ${cognition.blindSpots}`,
        `Thinking style: ${cognition.thinkingStyle}`,
      ].join("\n"),
      "Speech: Short sentences",
    ].join("\n\n"));
    expect(personality.split("Lived experience:").length).toBe(2);
  });

  it("adds nothing when empty, and nothing when switched off", () => {
    const base: Profile = { lists: { traits: ["steady"] }, behaviors: { speech: "Short sentences" } };
    const plain = compileProfile(base);
    expect(compileProfile({ ...base, cognition: { livedExperience: "  ", blindSpots: "" } })).toEqual(plain);
    expect(compileProfile({ ...base, cognition, sections: { cognition: false } })).toEqual(plain);
  });

  it("starts off until a field is filled, so a whole-profile Fill empty does not ask for it", () => {
    expect(sectionOn({}, "cognition")).toBe(false);
    expect(sectionOn({ cognition: { thinkingStyle: "x" } }, "cognition")).toBe(true);
    expect(sectionOn({ sections: { cognition: true } }, "cognition")).toBe(true);
    expect(emptyFields({ identity: { first: "Mara" } }).cognition).toBeUndefined();
    expect(emptyFields({}, "cognition")).toEqual({ cognition: COGNITION.map(([k]) => k) });
    expect(emptyFields({ cognition: { selfPerception: "x" } }).cognition).toEqual(["livedExperience", "blindSpots", "thinkingStyle"]);
  });

  it("is read tolerantly and filled by Fill empty without overwriting", () => {
    const n = normalizeProfile({ cognition: { livedExperience: 3, blindSpots: ["a", "b"], thinkingStyle: { x: 1 } } });
    expect(n.cognition).toEqual({ livedExperience: "3", blindSpots: "a, b" });
    const merged = mergeFill({ cognition: { selfPerception: "mine" } }, { cognition: { selfPerception: "model", thinkingStyle: "model" } });
    expect(merged.cognition).toEqual({ selfPerception: "mine", thinkingStyle: "model" });
  });

  it("a cast member has its own cognition inside its part", () => {
    const p: Profile = { identity: { first: "Mara" }, lists: { traits: ["steady"] }, cast: [{ identity: { first: "Ivo" }, cognition: { thinkingStyle: "Trusts the first number he hears" } }] };
    const { personality } = compileProfile(p);
    expect(personality).toBe("### Mara\nTraits: steady\n\n### Ivo\nThinking style: Trusts the first number he hears");
    expect(normalizeProfile(p).cast![0]!.cognition).toEqual({ thinkingStyle: "Trusts the first number he hears" });
  });
});

describe("cognition: marked export", () => {
  it("gets a ## Cognition heading and reads back into the same profile", () => {
    const p: Profile = { identity: { first: "Mara" }, lists: { traits: ["steady"] }, cognition, behaviors: { speech: "Short sentences" } };
    const m = compileProfileMarked(p);
    expect(m.personality).toContain("## Personality\nTraits: steady\n\n## Cognition\nLived experience:");
    expect(m.personality.indexOf("## Cognition")).toBeLessThan(m.personality.indexOf("## Behaviors"));
    const back = profileFromMarked(m.description, m.personality)!;
    expect(back.cognition).toEqual(cognition);
    expect(compileProfile(back)).toEqual(compileProfile(p));
    const patch = adoptMarkedSections({ description: m.description, personality: m.personality, cardExtras: {} })!;
    expect(patch.personality).toBe(compileProfile(p).personality);
    expect(profileOf(patch as never)!.cognition).toEqual(cognition);
  });
});

describe("retired fields", () => {
  const retired: Profile = { appearance: { eyes: "grey", scent: "tar and salt" }, behaviors: { speech: "Short", quirks: "Taps the rail", habits: "Checks the knots", motivations: "Pay the debt", underStress: "Goes quiet", bodyLanguage: "Arms folded" } };

  it("still compile, with their old labels, while filled", () => {
    const { description, personality } = compileProfile(retired);
    expect(description).toBe("Eyes: grey\nScent: tar and salt");
    expect(personality).toBe("Speech: Short\nQuirks: Taps the rail\nHabits: Checks the knots\nMotivations: Pay the debt\nUnder stress: Goes quiet\nBody language: Arms folded");
    const back = profileFromMarked(compileProfileMarked(retired).description, compileProfileMarked(retired).personality)!;
    expect(compileProfile(back)).toEqual(compileProfile(retired));
  });

  it("are skipped when empty: not asked by Fill empty, not offered", () => {
    expect([...RETIRED].sort()).toEqual(["appearance.scent", "behaviors.bodyLanguage", "behaviors.habits", "behaviors.motivations", "behaviors.quirks", "behaviors.underStress"]);
    const skip = skippedFields({});
    for (const k of RETIRED) expect(skip.has(k.split(".")[1]!)).toBe(true);
    const empty = emptyFields({ identity: { first: "Mara" } });
    expect(empty.behaviors).toEqual(["speech", "social", "hobbies"]);
    expect(empty.appearance).not.toContain("scent");
    expect(emptyFields({}, "behaviors")).toEqual({ behaviors: ["speech", "social", "hobbies"] });
  });

  it("a stored profile keeps them through the tolerant read", () => {
    expect(normalizeProfile(retired)).toEqual(retired);
  });

  it("accepting Structure it carries them over when the draft lacks them", () => {
    const prev: Profile = { ...retired, identity: { first: "Mara", comment: "private" }, cast: [{ identity: { first: "Ivo" }, behaviors: { quirks: "Hums" } }] };
    const c = card(prev);
    const draft = { kind: "structure" as const, profile: { identity: { first: "Mara" }, appearance: { eyes: "green" }, behaviors: { speech: "Clipped", quirks: "" } }, cast: [{ identity: { first: "Ivo" }, behaviors: { speech: "Loud" } }, { identity: { first: "Lene" } }], leftover: { description: "", personality: "" } };
    const patch = acceptDraft(c as never, draft, 1);
    const next = profileOf(patch as never)!;
    expect(next.appearance).toEqual({ eyes: "green", scent: "tar and salt" });
    expect(next.behaviors).toEqual({ speech: "Clipped", quirks: "Taps the rail", habits: "Checks the knots", motivations: "Pay the debt", underStress: "Goes quiet", bodyLanguage: "Arms folded" });
    expect(next.identity?.comment).toBe("private");
    expect(next.cast![0]!.behaviors).toEqual({ speech: "Loud", quirks: "Hums" });
    expect(next.cast![1]!.behaviors).toBeUndefined();
    expect(patch.personality).toContain("Quirks: Taps the rail");
  });

  it("follows each character by name when Structure it puts another one first", () => {
    const prev: Profile = { identity: { first: "Mara" }, behaviors: { quirks: "Taps the rail" }, cast: [{ identity: { first: "Ivo" }, behaviors: { quirks: "Hums" } }] };
    const draft = { kind: "structure" as const, profile: { identity: { first: "Ivo" }, behaviors: { speech: "Loud" } }, cast: [{ identity: { first: "Mara" }, behaviors: { speech: "Clipped" } }], leftover: { description: "", personality: "" } };
    const next = profileOf(acceptDraft(card(prev) as never, draft, 1) as never)!;
    expect(next.behaviors).toEqual({ speech: "Loud", quirks: "Hums" });
    expect(next.cast![0]!.behaviors).toEqual({ speech: "Clipped", quirks: "Taps the rail" });
    // a new first character, the old one found again in the cast: nothing of the old one's is put on the new one
    const moved = { ...draft, profile: { identity: { first: "Lene" } } };
    const after = profileOf(acceptDraft(card(prev) as never, moved, 1) as never)!;
    expect(after.behaviors).toBeUndefined();
    expect(after.cast![0]!.behaviors).toEqual({ speech: "Clipped", quirks: "Taps the rail" });
  });

  it("a value the draft has wins over the kept one", () => {
    expect(keepRetired({ behaviors: { quirks: "old" } }, { behaviors: { quirks: "new" } }).behaviors).toEqual({ quirks: "new" });
    expect(keepRetired({}, { behaviors: { speech: "x" } })).toEqual({ behaviors: { speech: "x" } });
  });
});

describe("personas", () => {
  it("count nine sections and never cognition", () => {
    expect(profileFill({ profile: {} }).total).toBe(9);
    expect(profileFill({ profile: { cognition } }).filled).toBe(0);
    expect(profileFill({ profile: { lists: { traits: ["x"] }, cognition } }).label).toBe("1/9");
  });

  it("Structure it on a persona drops a proposed cognition and keeps retired values", () => {
    const patch = acceptPersonaDraft({ name: "Pat", profile: { behaviors: { habits: "Reads late" } } }, { profile: { identity: { first: "Pat" }, cognition, behaviors: { speech: "Dry" } }, leftover: {} }, 1);
    const p = patch.profile as Profile;
    expect(p.cognition).toBeUndefined();
    expect(p.behaviors).toEqual({ speech: "Dry", habits: "Reads late" });
    expect(patch.description).not.toContain("Lived experience");
  });

  it("the plugin's persona Structure it asks for no cognition and files none", () => {
    const files: Record<string, string> = { "personas/pat.json": JSON.stringify({ id: "pat", name: "Pat", description: "Pat is a tired archivist." }) };
    const requests: { key: string; spec: Record<string, any> }[] = [];
    const results: Record<string, unknown> = {};
    const host = { fs: { read: (p: string) => { if (!(p in files)) throw new Error("ENOENT"); return files[p]!; }, write: (p: string, s: string) => { files[p] = s; }, remove: (p: string) => { delete files[p]; } }, llm: { request: (key: string, spec: Record<string, any>) => { requests.push({ key, spec }); }, results } };
    const req = { method: "POST", path: "/profile/structure", query: {}, body: { personaId: "pat" } };
    handleRoute(req, host);
    expect(requests[0]!.spec.systemPrompt).toContain("leave `cast`, `cognition` and `closeness` out");
    results.structure = { text: JSON.stringify({ profile: { identity: { first: "Pat", occupation: "archivist" }, cognition: { selfPerception: "x" }, closeness: { touch: "x" } } }) };
    handleRoute(req, host);
    expect(JSON.parse(files["profile-drafts/persona-pat.json"]!).profile).toEqual({ identity: { first: "Pat", occupation: "archivist" } });
  });
});

describe("the profile plugin", () => {
  it("SHAPE matches profile.ts, less the retired fields", () => {
    const tables: Record<string, string[]> = {
      appearance: APPEARANCE.map(([k]) => k), lists: LISTS.map(([k]) => k), cognition: COGNITION.map(([k]) => k), behaviors: BEHAVIORS.map(([k]) => k),
      goals: GOALS.map(([k]) => k), background: [...BACKGROUND.map(([k]) => k), ...CIRCLES.map(([k]) => k), "summary", "affiliations"],
      trauma: ["experiences", "triggers", "coping"], closeness: CLOSENESS.map(([k]) => k), sexuality: [...SEXUALITY.map(([k]) => k), "turnOns", "turnOffs", "kinks", "boundaries", "notes"],
      identity: SECTION_FIELDS.identity.fields as string[],
    };
    expect(Object.keys(SHAPE).sort()).toEqual(Object.keys(tables).sort());
    for (const [section, fields] of Object.entries(tables)) {
      const shape = (SHAPE as Record<string, { text: string[]; lists: string[] }>)[section]!;
      const live = fields.filter((f) => !RETIRED.has(`${section}.${f}`));
      expect([...shape.text, ...shape.lists].sort()).toEqual([...live].sort());
    }
  });

  it("cleanProfile keeps cognition and drops retired keys from model output", () => {
    const out = cleanProfile({ appearance: { eyes: "grey", scent: "smoke" }, behaviors: { speech: "Short", quirks: "x", underStress: "y" }, cognition: { blindSpots: "z", other: "w" } });
    expect(out).toEqual({ appearance: { eyes: "grey" }, behaviors: { speech: "Short" }, cognition: { blindSpots: "z" } });
  });

  it("tells models about cognition and no longer about the retired fields", () => {
    const text = [...FIELDS, SYSTEM, FILL_SYSTEM, crExpandSystem(FIELDS, "deep"), crExpandSystem(FIELDS, "full"), CR_DIALOGUE_SYSTEM].join("\n");
    for (const word of ["scent", "quirks", "underStress", "bodyLanguage", "motivations", "habits,"]) expect(text).not.toContain(word);
    expect(FIELDS.join("\n")).toContain("cognition: livedExperience");
    expect(SYSTEM).toContain("Leave blindSpots out unless the card shows a gap");
    expect(FILL_SYSTEM).toContain("Cognition may suggest detail");
    expect(crExpandSystem(FIELDS, "deep")).toContain("cognition (all four fields)");
    expect(crExpandSystem(FIELDS, "quick")).not.toContain("cognition (");
  });
});
