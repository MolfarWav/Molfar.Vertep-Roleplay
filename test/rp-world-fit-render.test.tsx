// "Scene and story" in the World DM panel: the lists are the plugin's, every kind, type and reason has a word in both languages, the
// log lines read as sentences, and the card shows the pickers for each state (static markup, no DOM library here).
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { GIVES, SCENE_KINDS, STORY_TYPES } from "../plugins/world/plugin.js";
import type { WorldFit } from "../src/lib/world";

// the shell's engine client reads `location` when it loads: give it one before the component is imported
(globalThis as any).location ??= { origin: "http://localhost", href: "http://localhost/", protocol: "http:", host: "localhost", hostname: "localhost", pathname: "/", search: "", hash: "" };
const { FitCard, carriesLine, fitLine, fitSummary, styleByType, toldBy, withDraft } = await import("../src/components/world/world-fit");
const { greetingKey } = await import("../src/hooks/use-story-read");
const { rollLine } = await import("../src/components/world/dice-log");
const { WORLD_KIND_GROUPS, WORLD_NEAR, WORLD_STORY_TYPES } = await import("../src/lib/world");
const { DICTIONARIES, t: translate } = await import("../src/lib/i18n");

describe("the app's lists and words", () => {
  const t = (lang: "en" | "uk") => ((key: any, vars?: any) => {
    if (typeof (DICTIONARIES as any)[lang][key] !== "string") throw new Error("no text " + key);
    return translate(key, lang, vars);
  }) as any;
  it("know the same kinds and types as the plugin, each with a word in both languages", () => {
    expect(WORLD_KIND_GROUPS.flatMap(([, kinds]) => [...kinds]).sort() as string[]).toEqual(Object.keys(SCENE_KINDS).sort());
    expect([...WORLD_STORY_TYPES].sort() as string[]).toEqual(Object.keys(STORY_TYPES).filter((x) => x !== "own").sort());
    expect(WORLD_NEAR as any).toEqual(Object.fromEntries(Object.entries(STORY_TYPES).map(([k, v]) => [k, v.near])));
    for (const lang of ["en", "uk"] as const) {
      for (const [g, kinds] of WORLD_KIND_GROUPS) { t(lang)("world.kinds." + g); for (const k of kinds) t(lang)("world.kind." + k); }
      for (const x of WORLD_STORY_TYPES) t(lang)("world.type." + x);
      for (const g of Object.keys(GIVES)) t(lang)("world.gives." + g);
      for (const why of ["pause", "early", "ladder", "level"]) { t(lang)("world.fit.why." + why); t(lang)("world.fit.short." + why); }
    }
  });
  it("the log says the scene, what was drawn, what became of it and why", () => {
    const line = (r: any) => fitLine(t("en"), { at: 1, n: 3, ...r });
    expect(line({ src: "run", what: "sent", kind: "walk", size: "small", draw: "small", gives: "comic", lean: "drama", who: "Maksym" })).toBe("a walk: drew small (to laugh, drama, Maksym); the DM sent small");
    expect(line({ src: "run", what: "none", kind: "rest", draw: "none", gives: "comic" })).toBe("rest: drew nothing");
    expect(line({ src: "run", what: "none", kind: "rest", draw: "medium" })).toBe("rest: drew medium; the DM sent nothing");
    expect(line({ src: "run", what: "parked", kind: "walk", size: "big", draw: "medium" })).toBe("a walk: drew medium; the DM wrote a big one: it waits for another scene");
    expect(line({ src: "event", what: "parked", kind: "walk", size: "big" })).toBe("a walk: the big event does not fit here, it waits");
    expect(line({ src: "life", what: "smaller", kind: "rest", size: "small", was: "big", why: "scene" })).toBe("rest: the world breaks in, small instead of big (the scene is quiet)");
    expect(line({ src: "cast", what: "sent", kind: "company", size: "medium", who: "Olya" })).toBe("among friends: Olya comes back, medium");
    expect(fitLine(t("uk"), { at: 1, n: 1, src: "life", what: "smaller", kind: "walk", size: "medium", was: "big", why: "ladder" } as any)).toBe("прогулянка: світ втручається, середня замість: велика (перед нею не було меншої)");
  });
  it("one line says what the scene can carry and what sets the limit", () => {
    expect(carriesLine(t("en"), { max: "medium", why: "scene" })).toContain("a big one waits for another scene");
    expect(carriesLine(t("en"), { max: "medium", why: "ladder" })).toContain("something smaller has to come");
    expect(carriesLine(t("en"), { max: "", why: "scene" })).toContain("the DM waits");
  });
});

describe("the mark under a reply", () => {
  const en = ((key: any, vars?: any) => translate(key, "en", vars)) as any;
  it("a die or a return made smaller says what it was", () => {
    const life = { at: 1, kind: "life", op: "send", gated: true, tier: "minor" };
    expect(rollLine(en, life as any)).toBe("the world intervenes: a small thing");
    expect(rollLine(en, { ...life, was: "major", scene: "walk" } as any)).toBe("the world intervenes: a small thing · made smaller for the scene, rolled: a large turn");
    const cast = { at: 1, kind: "cast", op: "send", who: "Olya", band: "medium", via: "life", tier: "notable", silence: 30, gated: true };
    expect(rollLine(en, { ...cast, was: "big" } as any)).toContain("made smaller for the scene, rolled: ");
    expect(rollLine(en, cast as any)).not.toContain("made smaller");
  });
});

describe("the card", () => {
  const story = { type: "comedy", near: ["everyday", "romance"], by: "tags" } as const;
  const fit = (extra: Partial<WorldFit> = {}): WorldFit => ({ on: true, kind: "walk", by: "sensor", sensorKind: "walk", max: "medium", why: "scene", story: { ...story, near: [...story.near] }, autoStory: { ...story, near: [...story.near] }, later: false, ...extra });
  const card = (f: WorldFit, level = "director", on = true) => renderToStaticMarkup(
    <FitCard chatId="c1" view={{ settings: { level }, usage: { runs: 1 }, lastRunAt: 1, eventWaiting: false, fit: f } as any} save={async () => {}} on={on} />
  );
  const chips = (html: string) => [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>/g)].map((m) => ({ on: m[1] === "true", disabled: / disabled=""/.test(m[0]) }));

  it("the switch, both pickers, the neighbours and the log at a level with events", () => {
    const html = card(fit());
    for (const id of ["fit-kind", "fit-story", "fit-near", "fit-log"]) expect(html).toContain(`data-testid="${id}"`);
    expect(html).toContain('role="switch"');
    expect(chips(html).filter((c) => c.on).length).toBe(2);
    expect(chips(html).length).toBe(WORLD_STORY_TYPES.length - 2); // not itself and not "any"
    expect(html).not.toContain('data-testid="fit-later"');
  });
  it("what the DM read from the card, with a button to read again; before that a button to read now", () => {
    const html = card(fit({ canRead: true, read: { about: "Two people keep a bakery.", style: "Warm and slow.", at: 5 } }));
    expect(html).toContain("Two people keep a bakery.");
    expect(html).toContain("Warm and slow.");
    expect(html).toContain("Read again");
    expect(card(fit({ canRead: true, read: null }))).toContain("Read now");
    for (const f of [fit(), fit({ canRead: true, on: false })]) expect(card(f)).not.toContain('data-testid="fit-read"');
  });
  it("an edit counts as the player's before it is saved, so the button that replaces it asks", () => {
    const f = fit({ canRead: true, read: { about: "A.", style: "B.", at: 5, by: "dm" } });
    expect(toldBy(f, {})?.by).toBe("dm");
    expect(toldBy(f, { read: { about: "Mine.", style: "" } })).toEqual({ about: "Mine.", style: "", by: "player" });
    expect(toldBy(fit(), {})).toBe(null);
  });
  it("a type picked over the reading takes over how it is told, the player's own words do not give way", () => {
    const f = fit({ canRead: true, read: { about: "A.", style: "Slow.", at: 5, by: "dm", type: "everyday" } });
    expect(styleByType(f, {})).toBe(false);
    expect(styleByType(f, { story: { type: "thriller" } })).toBe(true);
    expect(styleByType(f, { story: { type: "everyday" } })).toBe(false);
    expect(styleByType(f, { story: { type: "thriller" }, read: { about: "A.", style: "Mine." } })).toBe(false);
    expect(styleByType({ ...f, read: { ...f.read!, by: "player" } }, { story: { type: "thriller" } })).toBe(false);
  });
  it("the user's own genre goes by its name at once, before the save is answered", () => {
    const own = { id: "g_abcd", name: "Farce", text: "Silly." };
    expect(withDraft(fit(), { story: { type: "own", own } }).story).toEqual({ type: "own", own, near: [], by: "player" });
    expect(fitSummary(((k: string) => k) as any, { ...fit(), story: { type: "own", own, near: [], by: "player" } })).toContain("Farce");
  });
  it("a greeting is read only while it stands alone", () => {
    const m = (role: string, activeSwipe = 0) => ({ id: "m1", role, activeSwipe }) as any;
    expect(greetingKey({ messages: [m("assistant", 2)] } as any)).toBe("m1#2");
    expect(greetingKey({ messages: [m("assistant"), m("user")] } as any)).toBe(null);
    expect(greetingKey({ messages: [m("user")] } as any)).toBe(null);
    expect(greetingKey({ messages: [m("assistant")], firstIndex: 40 } as any)).toBe(null);
    expect(greetingKey(undefined)).toBe(null);
  });
  it("a waiting big event is one line, with nothing about what it is", () => {
    expect(card(fit({ later: true }))).toContain('data-testid="fit-later"');
  });
  it("four neighbours are the most: the rest are disabled, the picked ones can still be taken off", () => {
    const html = card(fit({ story: { type: "comedy", near: ["everyday", "romance", "drama", "adventure"], by: "player" } }));
    expect(chips(html).filter((c) => c.on).every((c) => !c.disabled)).toBe(true);
    expect(chips(html).filter((c) => !c.on).every((c) => c.disabled)).toBe(true);
  });
  it("no type yet, or any type: no neighbours to pick", () => {
    expect(card(fit({ story: null, autoStory: null }))).not.toContain('data-testid="fit-near"');
    expect(card(fit({ story: { type: "any", near: [], by: "player" } }))).not.toContain('data-testid="fit-near"');
  });
  it("switched off: the pickers are disabled and the card says why", () => {
    const html = card(fit({ on: false }));
    expect(html).toContain("Switched off: only the level and the pause decide");
    expect(chips(html).every((c) => c.disabled)).toBe(true);
  });
  it("a pick shows before it is saved: a new type with what it borders on, the scene by itself again", () => {
    const f = fit({ kind: "adventure", by: "player" });
    expect(withDraft(f, {})).toEqual({ kind: "adventure", by: "player", story: f.story });
    expect(withDraft(f, { story: { type: "romance" } }).story).toEqual({ type: "romance", near: ["everyday", "comedy", "drama", "mystery"], by: "player" });
    expect(withDraft(f, { story: { type: "romance", near: [] } }).story!.near).toEqual([]);
    expect(withDraft(f, { kind: "", story: null })).toEqual({ kind: "walk", by: "sensor", story: f.autoStory });
  });
  it("switched off, nothing is said to wait", () => {
    expect(card(fit({ on: false, later: true }))).not.toContain('data-testid="fit-later"');
  });
  it("a level without events keeps the type and drops the log", () => {
    const html = card(fit(), "chronicler");
    expect(html).not.toContain('data-testid="fit-log"');
    expect(html).toContain('data-testid="fit-story"');
  });
  it("the DM off: the controls are disabled", () => {
    expect(chips(card(fit(), "director", false)).every((c) => c.disabled)).toBe(true);
  });
  it("the tile's line: the scene and the story, or what is known of them", () => {
    const en = ((key: any, vars?: any) => translate(key, "en", vars)) as any;
    expect(fitSummary(en, fit())).toBe("a walk · comedy");
    expect(fitSummary(en, fit({ kind: null, story: null }))).toBe(null);
    expect(fitSummary(en, null)).toBe(null);
  });
});
