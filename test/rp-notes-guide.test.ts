// The app's guide to its own bracketed notes, {{vertep.guide}} (#706): every note the plugins write is in it, the presets use it instead
// of a list of their own, and it speaks only of the features on in the chat.
import { describe, expect, it } from "bun:test";
import fs from "node:fs";

const eng = (await import(new URL("../plugins/engine/plugin.js", import.meta.url).href)) as any;
const read = (f: string) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PLUGINS = ["relations", "litopys", "world", "direction", "engine", "agents", "meanwhile"];
/** Bracketed openings in the plugins' code that the story model does not get as a note of the app, or that explain themselves in full. */
const NOT_NOTES = [
  "Example Chat", "Start a new chat", "Before you write", "Voices", "CAST", "COMING NEXT", "The player's wishes for this story", "The story clock and life off screen",
  "End this reply with the", "The people here follow their own plans while", "Scenario",
];

describe("the guide covers the plugins' notes", () => {
  const known = (eng.NOTES_GUIDE as { notes: string[] }[]).flatMap((r) => r.notes);
  const covers = (open: string) => known.some((n) => n.split("…").every((part, i) => (i === 0 ? open.startsWith(part.trim()) || part.trim().startsWith(open.trim()) : true)));
  it("each note's opening stands in the code of a plugin", () => {
    const code = PLUGINS.map((p) => read("plugins/" + p + "/plugin.js").replace(/export const NOTES_GUIDE = \[[^]*?\n\];/, "")).join("\n") + read("src/lib/seed.ts"); // the group nudge is the preset's own prompt
    for (const n of known) expect([n, code.includes("[" + n.split("…")[0]!.trim())]).toEqual([n, true]);
  });
  it("a note a plugin opens with a literal bracket is in the guide, or named here as one that needs none", () => {
    const missing: string[] = [];
    for (const p of PLUGINS) {
      const code = read("plugins/" + p + "/plugin.js").split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
      // "[Name of the note: ..." or "[Name of the note]" at the start of a string
      for (const m of code.matchAll(/["`]\[([A-Z][A-Za-z' ]{2,60}(?:\(Litopys\))?)(?=[:\],.]|"| —)/g)) {
        const open = m[1]!.trim();
        if (/^(String|SCENE_|NaN|Direction|[A-Z]+$)/.test(open) && !["CAST", "SCENE", "FATE", "PACE", "LIFE"].includes(open)) continue;
        if (!covers(open) && !NOT_NOTES.some((n) => open.startsWith(n))) missing.push(p + ": " + open);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});

describe("{{vertep.guide}}", () => {
  const off = Object.fromEntries((eng.FEATURE_NAMES as string[]).map((n) => [n, false]));
  const say = (features: Record<string, boolean> | null) => eng.expandMacros("## Notes\n{{vertep.guide}}\nEnd", { features, vars: {}, userName: "Taras" }) as string;
  it("speaks only of what is on in the chat", () => {
    const bare = say(off);
    expect(bare).toContain("[Direction for this reply only …]");
    for (const n of ["Litopys", "Background", "WORLD EVENT", "FATE", "Data bank"]) expect(bare).not.toContain(n);
    expect(say({ ...off, dashboard: true })).toContain("[How … is right now …]");
    expect(say({ ...off, group: true })).toContain("[SCENE EVENT …]");
    expect(say({ ...off, dice: true })).toContain("what Taras attempts");
    expect(say(off)).toMatch(/^## Notes\nVertep is the roleplay app[^]*\nEnd$/);
  });
  it("with no chat to ask it names them all, and a preset with it counts as explaining every feature", () => {
    for (const r of eng.NOTES_GUIDE) expect(say(null)).toContain("[" + r.notes[0] + " …]");
    expect(eng.presetFeatureNames({ prompts: [{ content: "{{vertep.guide}}" }] })).toEqual(eng.FEATURE_NAMES);
  });
  it("news from off screen is spoken of only while Meanwhile may send it", () => {
    const fsx = (c: object) => ({ read: (f: string) => { if (f !== "meanwhile/config.json") throw new Error("none"); return JSON.stringify(c); }, list: () => [] });
    expect(say(eng.chatFeatures(fsx({ enabled: true }), { id: "c1" }))).toContain("News from off screen");
    for (const c of [{}, { enabled: true, news: "never" }]) expect(say(eng.chatFeatures(fsx(c), { id: "c1" }))).not.toContain("off screen");
    expect(eng.chatFeatures(fsx({ enabled: true }), { id: "c1", promptBoard: { off: ["plugin:meanwhile"] } }).offscreen).toBeUndefined();
  });
  it("a group chat is known by its meta", () => {
    const fsx = { read: () => { throw new Error("none"); }, list: () => [] };
    expect(eng.chatFeatures(fsx, { id: "c1", groupId: "g" }).group).toBe(true);
    expect("group" in eng.chatFeatures(fsx, { id: "c1" })).toBe(false);
  });
  it("the built-in presets have the guide and no list of their own (Sola speaks of the notes in her own voice)", () => {
    for (const f of ["vertep-lite", "vertep-medium", "molfar", "frankenx"]) {
      for (const pre of ["", "_"]) {
        const text = read("data/presets/" + pre + f + ".json");
        expect(text.match(/\{\{vertep\.guide\}\}/g)).toHaveLength(2);
        expect(text).not.toMatch(/\[(Story record|Background, the scene|World news)/);
      }
    }
  });
});
