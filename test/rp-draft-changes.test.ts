// The list of unsaved changes in the save bar of the card and persona editors (#715, RPB-26): its rows, taking one back,
// the excerpts, the persona's leave guard, and a name in both languages for every field that can stand in it.
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { changedPersonaPanels, effectivePatch, FIELD_PANEL, PERSONA_PANEL } from "../src/lib/card-draft";
import { draftChanges, excerpts, revertChange } from "../src/lib/draft-changes";
import { cardUnsaved, guardLeaving, hasUnsaved, movesFromPersona, noteSaveBar, noteUnsaved, personaUnsaved, saveBarShown, setLeaveGuard } from "../src/lib/leave-guard";
import type { Character, Persona } from "../src/lib/types";

const card = (over: object = {}) => ({
  id: "c1", name: "Mira", tags: ["a"], description: "Old text", personality: "calm", avatar: "x.png", scenario: "", voices: [],
  cardExtras: { extensions: { molfar_profile: { v: 1 }, molfar_soul: { a: 1 }, talkativeness: "0.5" } }, ...over,
}) as unknown as Character;
const rowsOf = (base: Character, draft: object) => draftChanges(base, effectivePatch(base, draft as Partial<Character>));

describe("the rows of the list", () => {
  it("shows a changed text with what stood there, and nothing for a field typed back", () => {
    expect(rowsOf(card(), { name: "Mirra", description: "Old text" })).toEqual([{ id: "name", keys: ["name"], parts: [{ before: "Mira", after: "Mirra" }] }]);
  });

  it("keeps a profile edit and the texts it rewrote in one row, taken back together", () => {
    const base = card();
    const draft = { description: "New text", tags: ["a", "b"], cardExtras: { extensions: { molfar_profile: { v: 1, identity: { age: "30" } }, molfar_soul: { a: 1 }, talkativeness: "0.5" } } };
    const rows = rowsOf(base, draft);
    expect(rows.map((r) => r.id)).toEqual(["profile", "tags"]);
    expect(rows[0]!.parts).toEqual([{ before: "Old text", after: "New text" }]);
    const left = effectivePatch(base, revertChange(base, draft, rows[0]!) as Partial<Character>);
    expect(left).toEqual({ tags: ["a", "b"] });
  });

  it("takes talkativeness back without touching the profile edit beside it", () => {
    const base = card();
    const draft = { cardExtras: { extensions: { molfar_profile: { v: 2 }, molfar_soul: { a: 1 }, talkativeness: "0.9" } } };
    const rows = rowsOf(base, draft);
    expect(rows.map((r) => r.id)).toEqual(["profile", "talkativeness"]);
    const out = revertChange(base, draft, rows[1]!) as { cardExtras: { extensions: object } };
    expect(out.cardExtras.extensions).toEqual({ molfar_profile: { v: 2 }, molfar_soul: { a: 1 }, talkativeness: "0.5" });
  });

  it("lists other card data as a row of its own", () => {
    const base = card();
    const draft = { cardExtras: { extensions: { molfar_profile: { v: 1 }, molfar_soul: { a: 2 }, talkativeness: "0.5" } } };
    const rows = rowsOf(base, draft);
    expect(rows.map((r) => r.id)).toEqual(["cardExtras"]);
    expect(effectivePatch(base, revertChange(base, draft, rows[0]!) as Partial<Character>)).toEqual({});
  });

  it("takes back the first extra a card without any was given", () => {
    const base = card({ cardExtras: undefined });
    const draft = { cardExtras: { extensions: { talkativeness: "0.9" } } };
    const rows = rowsOf(base, draft);
    expect(rows.map((r) => r.id)).toEqual(["talkativeness"]);
    expect(effectivePatch(base, revertChange(base, draft, rows[0]!) as Partial<Character>)).toEqual({});
  });

  it("puts a field and its variants in one row, a picture as a picture, a list without a text as changed", () => {
    const rows = rowsOf(card(), { description: "B", descVariants: [{ id: "v", label: "V", content: "A" }], avatar: "y.png", voices: [{ name: "Ivo" }] });
    expect(rows).toEqual([
      { id: "description", keys: ["description", "descVariants"], parts: [{ before: "Old text", after: "B" }] },
      { id: "avatar", keys: ["avatar"], parts: [], image: { before: "x.png", after: "y.png" } },
      { id: "voices", keys: ["voices"], parts: [] },
    ]);
  });
});

describe("the excerpt", () => {
  it("cuts on word borders and marks only the changed words", () => {
    const x = excerpts("She keeps the lighthouse alone.", "She keeps the lightship alone.");
    expect(x.before).toEqual({ pre: "She keeps the ", mid: "lighthouse", post: " alone." });
    expect(x.after.mid).toBe("lightship");
  });

  it("shortens a long text around the change and a long insertion itself", () => {
    const long = "word ".repeat(60);
    const x = excerpts(`${long}cat ${long}`, `${long}dog ${"new ".repeat(200)}${long}`);
    expect(x.before.pre.length).toBeLessThan(45);
    expect(x.before.pre.startsWith("…word")).toBe(true);
    expect(x.after.mid.endsWith("…")).toBe(true);
    expect(x.after.mid.length).toBeLessThan(245);
  });

  it("handles a text that was empty or was emptied", () => {
    expect(excerpts("", "Hi")).toEqual({ before: { pre: "", mid: "", post: "" }, after: { pre: "", mid: "Hi", post: "" } });
    expect(excerpts("Привіт світе", "").before.mid).toBe("Привіт світе");
  });
});

describe("a persona's draft", () => {
  const persona = (over: object = {}) => ({ id: "p1", name: "Ada", description: "D", binding: "default", boundCharacterIds: [], autoLock: false, tags: [], ...over }) as unknown as Persona;
  it("marks the tab the edit was made in: a profile edit is not a description edit", () => {
    expect([...changedPersonaPanels(persona(), { profile: { v: 1 }, description: "E" })]).toEqual(["profile"]);
    expect([...changedPersonaPanels(persona(), { description: "E", autoLock: true })].sort()).toEqual(["bindings", "core"]);
    expect([...changedPersonaPanels(persona(), { name: "Ada L" })]).toEqual([]);
  });

  it("is left when its section closes or another persona is opened, not when a window opens over it", () => {
    const home = { view: "home", drawer: "personas", drawerParents: [] };
    expect(movesFromPersona(home, { drawer: null })).toBe(true);
    expect(movesFromPersona(home, { drawer: "chats", drawerParents: ["personas"] })).toBe(false);
    expect(movesFromPersona(home, { focusPersonaId: "p2" })).toBe(true);
    expect(movesFromPersona(home, { focusPersonaId: null })).toBe(false);
    expect(movesFromPersona({ view: "personas", drawer: null }, { view: "chat" })).toBe(true);
    expect(movesFromPersona(home, { personas: [] })).toBe(false);
  });

  it("asks for a card and a persona open together one after the other, then moves", () => {
    const state: Record<string, unknown> = { view: "home", drawer: "personas", drawerParents: ["characters"], activeCharacterId: "c1", activeChatId: null };
    const set = guardLeaving((p: unknown) => { Object.assign(state, p); }, () => state);
    const asked: [string, () => void][] = [];
    const offs = [
      setLeaveGuard({ dirty: () => true, ask: (go) => { asked.push(["card", go]); } }),
      setLeaveGuard({ dirty: () => true, moves: movesFromPersona, ask: (go) => { asked.push(["persona", go]); } }),
    ];
    set({ view: "chat", drawer: null, drawerParents: [] });
    expect(asked.map((x) => x[0])).toEqual(["card"]);
    asked[0]![1]();
    expect(asked.map((x) => x[0])).toEqual(["card", "persona"]);
    expect(state.view).toBe("home");
    asked[1]![1]();
    expect(state.view).toBe("chat");
    for (const off of offs) off();
  });

  it("puts the dot in the window of the editor that has changes", () => {
    noteUnsaved("persona", true);
    expect([cardUnsaved(), personaUnsaved(), hasUnsaved()]).toEqual([false, true, true]);
    noteUnsaved("persona", false);
    expect(hasUnsaved()).toBe(false);
    const [first, second] = [noteSaveBar(), noteSaveBar()];
    first();
    expect(saveBarShown()).toBe(true);
    second();
    expect(saveBarShown()).toBe(false);
  });
});

it("every field that can stand in the list has a name in both languages", () => {
  const src = readFileSync(new URL("../src/lib/i18n.ts", import.meta.url), "utf8");
  const header = ["name", "nickname", "avatar", "tags", "pronouns", "title", "talkativeness", "cardExtras"];
  const own = new Set([...Object.keys(FIELD_PANEL), ...Object.keys(PERSONA_PANEL), ...header].filter((k) => !k.endsWith("Variants")));
  const missing = [...own].filter((k) => src.split(`'cd.f.${k}':`).length !== 3);
  expect(missing).toEqual([]);
});
