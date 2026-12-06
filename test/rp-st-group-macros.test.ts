/**
 * SillyTavern's name lists and the card's examples as macros (Molfar.Vertep#518): {{group}} (alias {{charIfNotGroup}},
 * legacy <GROUP> and <CHARIFNOTGROUP>), {{groupNotMuted}}, {{notChar}}, {{mesExamples}}, {{mesExamplesRaw}}; and \{ \}
 * losing the backslash in prompt text, as SillyTavern's last step does.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scanMacros } from "../src/lib/preset-report";

const engineUrl = new URL("../plugins/engine/plugin.js", import.meta.url).href;
type Engine = typeof import("../plugins/engine/plugin.js");
const E = (await import(engineUrl)) as Engine & { handleRoute: Function };

const mc = (extra: Record<string, unknown> = {}) =>
  ({ userName: "Anna", charName: "Arthur", chatId: "c1", vars: {}, ...extra }) as Parameters<Engine["expandMacros"]>[1];

describe("name lists", () => {
  it("a solo chat: {{group}} and {{charIfNotGroup}} are the character, {{notChar}} the user", () => {
    const t = "{{group}}|{{charIfNotGroup}}|{{groupNotMuted}}|{{notChar}}|<GROUP>|<CHARIFNOTGROUP>";
    expect(E.expandMacros(t, mc())).toBe("Arthur|Arthur|Arthur|Anna|Arthur|Arthur");
  });

  it("a group: everyone, the unmuted, everyone but the speaker", () => {
    const members = [{ id: "a", card: { name: "Arthur" } }, { id: "b", card: { name: "Bo" } }, { id: "c", name: "Cy" }];
    const names = E.stGroupNames(members, { mutedIds: ["b"] }, "Arthur");
    expect(names).toEqual({ groupNames: "Arthur, Bo, Cy", groupNotMuted: "Arthur, Cy", notChar: "Bo, Cy" });
    const out = E.expandMacros("{{GROUP}} / {{groupNotMuted}} / {{notChar}} / {{charIfNotGroup}}", mc(names));
    expect(out).toBe("Arthur, Bo, Cy / Arthur, Cy / Bo, Cy / Arthur, Bo, Cy");
    expect(E.stGroupNames(null as never, null, "Arthur")).toEqual({});
  });

  it("inside SillyTavern's nested forms too", () => {
    const vars: Record<string, string> = {};
    const out = E.expandMacros("{{setvar::who::{{notChar}}}}{{#if::{{group}}}}[{{getvar::who}}]{{/if}}", mc({ vars, notChar: "Bo" }));
    expect(out).toBe("[Bo]");
    expect(vars.who).toBe("Bo");
  });
});

describe("example dialogue", () => {
  const raw = "<START>\n{{user}}: Hi.\n{{char}}: Hello, {{user}}.\n<START>\n{{char}}: Again.";

  it("{{mesExamplesRaw}} is the field as written, {{mesExamples}} one block per <START>, both with the names", () => {
    expect(E.expandMacros("{{mesExamplesRaw}}", mc({ mesExamples: raw }))).toBe("<START>\nAnna: Hi.\nArthur: Hello, Anna.\n<START>\nArthur: Again.");
    expect(E.expandMacros("{{mesExamples}}", mc({ mesExamples: raw }))).toBe("[Example Chat]\nAnna: Hi.\nArthur: Hello, Anna.\n[Example Chat]\nArthur: Again.\n");
  });

  it("text with no <START> is one block; empty or a lone <START> is nothing", () => {
    expect(E.formatMesExamples("  {{char}}: Yo.  ")).toBe("[Example Chat]\n{{char}}: Yo.\n");
    expect(E.formatMesExamples("<START>")).toBe("");
    expect(E.formatMesExamples("")).toBe("");
    expect(E.expandMacros("[{{mesExamples}}]", mc())).toBe("[]");
  });
});

describe("escaped braces", () => {
  it("lose the backslash; a macro beside them still runs", () => {
    expect(E.unescapeBraces("\\{\\{not a macro\\}\\} {{x}}")).toBe("{{not a macro}} {{x}}");
    expect(E.unescapeBraces("C:\\path \\n")).toBe("C:\\path \\n");
  });
});

describe("the import report", () => {
  it("no longer lists the new macros as unknown; outlets still are", () => {
    const r = scanMacros(["{{group}} {{notChar}} {{charIfNotGroup}} {{groupNotMuted}} {{mesExamples}} {{mesExamplesRaw}} {{outlet::top}}"]);
    expect(r).toEqual([{ name: "outlet", count: 1 }]);
  });
});

describe("in an assembled prompt", () => {
  let root: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "st-group-macros-"));
    for (const d of ["characters", "personas", "presets", "regex", "groups", "lorebooks", "chats"]) fs.mkdirSync(path.join(root, d), { recursive: true });
    fs.writeFileSync(path.join(root, "presets", "default.json"), JSON.stringify({
      id: "default", name: "Default", prompt_order: [], openai_max_context: 8192, openai_max_tokens: 512,
      prompts: [
        { identifier: "main", name: "Main", role: "system", enabled: true, content: "Cast: {{group}}. Others: {{notChar}}. Awake: {{groupNotMuted}}. Brace: \\{x\\}.\n{{mesExamples}}" },
        { identifier: "chatHistory", name: "History", marker: true, enabled: true },
      ],
    }));
    for (const [id, name] of [["aria", "Aria"], ["bo", "Bo"], ["cy", "Cy"]] as const) {
      fs.mkdirSync(path.join(root, "characters", id), { recursive: true });
      fs.writeFileSync(path.join(root, "characters", id, "card.json"), JSON.stringify({ spec: "chara_card_v2", name, description: "x", first_mes: "Hi.", mes_example: `<START>\n{{char}}: I am ${name}.` }));
    }
    fs.writeFileSync(path.join(root, "groups", "trio.json"), JSON.stringify({ id: "trio", name: "Trio", memberIds: ["aria", "bo", "cy"], mode: "list", mutedIds: ["cy"] }));
    fs.writeFileSync(path.join(root, "personas", "you.json"), JSON.stringify({ id: "you", name: "You", description: "" }));
    fs.writeFileSync(path.join(root, "settings.json"), JSON.stringify({ model: null, personaId: "you" }));
  });
  afterEach(() => {
    try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ }
  });
  const host = () => ({
    fs: {
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, content: string) => {
        const full = path.resolve(root, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: () => {}, results: {}, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    zip: { entries: () => { throw new Error("no zip"); }, list: () => 0 },
    log: () => {},
  });
  const call = (h: ReturnType<typeof host>, method: string, p: string, body?: unknown) =>
    ((E.handleRoute({ method, path: p, query: {}, body }, h) as { json?: Record<string, any> })?.json ?? {}) as Record<string, any>;

  it("a group chat: the speaker's examples and the members' names", () => {
    const h = host();
    const id = call(h, "POST", "/chats", { groupId: "trio" }).meta.id as string;
    const all = JSON.stringify(call(h, "POST", "/prompt/preview", { chatId: id }));
    expect(all).toContain("Cast: Aria, Bo, Cy. Others: Bo, Cy. Awake: Aria, Bo. Brace: {x}.");
    expect(all).toContain("[Example Chat]\\nAria: I am Aria.");
    expect(all).not.toContain("{{");
  });

  it("a solo chat: the character and the user", () => {
    const h = host();
    const id = call(h, "POST", "/chats", { characterId: "bo" }).meta.id as string;
    const all = JSON.stringify(call(h, "POST", "/prompt/preview", { chatId: id }));
    expect(all).toContain("Cast: Bo. Others: You. Awake: Bo.");
    expect(all).toContain("[Example Chat]\\nBo: I am Bo.");
  });
});
