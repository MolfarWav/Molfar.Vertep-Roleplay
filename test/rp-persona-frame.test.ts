import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { personaFrame, personaReminder, handleRoute } = await import(new URL("../plugins/engine/plugin.js", import.meta.url).href);

describe("the persona text in the prompt says who knows it", () => {
  it("puts one bracketed line before the sheet naming the player's character", () => {
    const out = personaFrame("Taras", "Tailor. Sewed a dress with military stripes.");
    expect(out).toStartWith("[Taras is the player's character.");
    expect(out).toContain("known to you, the narrator");
    expect(out).toContain("the story or their own description says");
    expect(out).toContain("never name, guess or hint");
    expect(out).toEndWith("\nTailor. Sewed a dress with military stripes.");
  });
  it("keeps the sheet itself unchanged", () => {
    const sheet = "Line one.\n\nLine two {{char}}.";
    expect(personaFrame("A", sheet).endsWith("\n" + sheet)).toBe(true);
  });
  it("adds nothing to an empty persona", () => {
    expect(personaFrame("Taras", "")).toBe("");
    expect(personaFrame("Taras", "  \n ")).toBe("  \n ");
  });
  it("falls back to a plain phrase when the name is empty", () => {
    expect(personaFrame("", "x")).toStartWith("[This is the player's character.");
    expect(personaReminder("")).toContain("the player's character's sheet");
  });
  it("is short (about 100 tokens, and 50 for the reminder)", () => {
    expect(personaFrame("Taras", "x").length).toBeLessThan(560);
    expect(personaReminder("Taras").length).toBeLessThan(240);
  });
});

describe("the reminder after the history", () => {
  let root: string;
  const put = (rel: string, v: unknown) => {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, JSON.stringify(v));
  };
  const preset = (personaText = "", personaOn = true) => ({
    id: "p",
    name: "P",
    prompts: [
      { identifier: "personaDescription", name: "Persona", role: "system", content: personaText, marker: true },
      { identifier: "chatHistory", name: "Chat history", marker: true },
    ],
    prompt_order: [{ character_id: 100001, order: [{ identifier: "personaDescription", enabled: personaOn }, { identifier: "chatHistory", enabled: true }] }],
  });
  const asked: any[] = [];
  const host = () => ({
    fs: {
      root,
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, s: string) => {
        const full = path.resolve(root, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, s);
      },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: (_key: string, spec: unknown) => void asked.push(spec), results: {}, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    log: () => {},
  });
  const call = (method: string, p: string, body?: unknown) => handleRoute({ method, path: p, query: {}, body }, host()) as any;
  const chat = () => call("POST", "/chats", { characterId: "c", presetId: "p" }).json.meta.id as string;
  const texts = (messages: { content: unknown }[]) => messages.map((m) => String(m.content));

  beforeEach(() => {
    asked.length = 0;
    root = fs.mkdtempSync(path.join(os.tmpdir(), "persona-frame-"));
    for (const d of ["characters/c", "personas", "presets", "regex", "groups", "lorebooks", "chats"]) fs.mkdirSync(path.join(root, d), { recursive: true });
    put("presets/default.json", preset());
    put("presets/p.json", preset());
    put("characters/c/card.json", { spec: "chara_card_v2", name: "Odarka", description: "An innkeeper.", first_mes: "Hi." });
    put("personas/you.json", { id: "you", name: "Taras", description: "A deserter." });
    put("settings.json", { model: "x/y", personaId: "you" });
  });
  afterEach(() => {
    try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ }
  });

  it("comes after the player's last message, and the prompt inspector names it", () => {
    const out = call("POST", "/prompt/preview", { chatId: chat(), userText: "Look at me." }).json;
    const list = texts(out.messages);
    expect(list.at(-1)).toBe(personaReminder("Taras"));
    expect(list.at(-2)).toContain("Look at me.");
    expect(out.sources.parts.map((x: { label: string }) => x.label)).toContain("Persona · who knows it");
  });

  it("is left out when the sheet did not go out in its frame: section off, the preset's own text, no persona text", () => {
    for (const [file, value] of [["presets/p.json", preset("", false)], ["presets/p.json", preset("About the user: {{persona}}")], ["personas/you.json", { id: "you", name: "Taras", description: "" }]] as const) {
      put(file, value);
      const all = texts(call("POST", "/prompt/preview", { chatId: chat(), userText: "Hi." }).json.messages).join("\n");
      expect(all).not.toContain("[Before you write");
      put("presets/p.json", preset());
    }
  });

  it("is not sent when the model writes the player's own line", () => {
    const id = chat();
    call("POST", "/chats/" + id + "/impersonate", {});
    expect(asked).toHaveLength(1);
    expect(JSON.stringify(asked[0])).toContain("PRIVATE SHEET");
    expect(JSON.stringify(asked[0])).not.toContain("[Before you write");
  });
});
