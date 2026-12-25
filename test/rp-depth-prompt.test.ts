/**
 * The Depth prompt of a card and of a group (Molfar.Vertep#722): it was saved and never sent. What these tests hold: it reaches the
 * request at its depth and role; in a group the speaker's goes, or everybody's who joined the prompt; the chat can switch it off.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { partLabel } from "../src/lib/prompt-part-label";

(globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { groupToCharacter } = await import("../src/lib/engine");
const { handleRoute, depthPromptOf, cleanPromptBoard } = await import(new URL("../plugins/engine/plugin.js", import.meta.url).href);

let root: string;
const put = (rel: string, v: unknown) => {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, JSON.stringify(v));
};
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
  llm: { request: () => {}, results: {}, embed: () => {}, embedResults: {} },
  net: { request: () => {}, results: {} },
  log: () => {},
});
const call = (method: string, p: string, body?: unknown) => handleRoute({ method, path: p, query: {}, body }, host()) as any;
const card = (id: string, name: string, depthPrompt?: unknown) =>
  put(`characters/${id}/card.json`, { spec: "chara_card_v2", name, description: "DESC", first_mes: "Hi.", ...(depthPrompt ? { studio: { depthPrompt } } : {}) });
const peek = (meta: object = {}) => {
  put("chats/x.meta.json", { id: "x", characterId: "c", presetId: "p", updatedAt: 1, ...meta });
  fs.writeFileSync(path.join(root, "chats/x.jsonl"), ["user", "char", "user", "char"].map((role, i) => JSON.stringify({ id: `m${i}`, role, text: `T${i}`, at: i + 1 })).join("\n") + "\n");
  const out = call("POST", "/prompt/preview", { chatId: "x", userText: "NOW" }).json;
  return { list: (out.messages as { role: string; content: string }[]).map((m) => ({ role: m.role, text: String(m.content) })), sources: out.sources };
};
const all = (meta: object = {}) => peek(meta).list.map((m) => m.text).join("\n");
const group = (more: object = {}) => put("groups/g.json", { id: "g", name: "G", memberIds: ["c", "d"], ...more });
const inGroup = { characterId: undefined, groupId: "g" };

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "depth-prompt-"));
  for (const d of ["characters/c", "personas", "presets", "regex", "groups", "lorebooks", "chats"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  put("settings.json", { model: "x/y" });
  put("presets/p.json", {
    id: "p", name: "P",
    prompts: [{ identifier: "main", name: "Main", role: "system", content: "MAIN", marker: true }, { identifier: "chatHistory", name: "Chat history", marker: true }],
    prompt_order: [{ character_id: 100001, order: ["main", "chatHistory"].map((identifier) => ({ identifier, enabled: true })) }],
  });
  card("c", "Odarka", { text: "{{char}} whispers.", depth: 1, role: "user" });
  card("d", "Danylo", { text: "{{char}} shouts.", depth: 0, role: "system" });
});
afterEach(() => { try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ } });

describe("a card's depth prompt", () => {
  it("stands in the history at its depth and role, as written", () => {
    const { list, sources } = peek();
    const at = list.findIndex((m) => m.text === "Odarka whispers.");
    expect(list[at]?.role).toBe("user");
    expect(list[at + 1]?.text).toBe("NOW");
    expect(list.length).toBe(at + 2);
    const part = sources.parts.find((x: any) => x.key === "depthPrompt");
    expect(part).toMatchObject({ kind: "card", label: "Odarka · depth prompt", text: "Odarka whispers." });
    expect(partLabel(part.label, "uk")).toBe("Odarka · нотатка на глибині");
  });

  it("adds nothing when the card has none, and no row on the prompt board", () => {
    card("c", "Odarka", { text: "  ", depth: 1, role: "user" });
    const { list, sources } = peek();
    expect(list.map((m) => m.text)).toEqual(expect.arrayContaining(["T3", "NOW"]));
    expect(sources.board.some((x: any) => x.key === "depthPrompt")).toBe(false);
  });

  it("goes before the author's note of the same depth", () => {
    card("c", "Odarka", { text: "CARDNOTE", depth: 2, role: "system" });
    const text = all({ authorNoteObject: { text: "CHATNOTE", position: "in-chat", depth: 2, role: "system" } });
    expect(text.indexOf("CARDNOTE")).toBeGreaterThan(-1);
    expect(text.indexOf("CARDNOTE")).toBeLessThan(text.indexOf("CHATNOTE"));
  });

  it("is switched off for one chat on the prompt board", () => {
    const board = cleanPromptBoard({ v: 1, off: ["depthPrompt"] });
    expect(board).toEqual({ v: 1, off: ["depthPrompt"] });
    const { list, sources } = peek({ promptBoard: board });
    expect(list.some((m) => m.text.includes("whispers"))).toBe(false);
    expect(sources.board.find((x: any) => x.key === "depthPrompt").state).toBe("off");
    expect(sources.omitted.some((x: any) => x.key === "depthPrompt")).toBe(true);
  });

  it("reads odd values safely", () => {
    expect(depthPromptOf(null)).toBeNull();
    expect(depthPromptOf({ depthPrompt: { text: 5 } })).toBeNull();
    expect(depthPromptOf({ depthPrompt: { text: "a" } })).toEqual({ text: "a", depth: 4, role: "system" });
    expect(depthPromptOf({ depthPrompt: { text: "a", depth: null, role: "narrator" } })).toEqual({ text: "a", depth: 4, role: "system" });
    expect(depthPromptOf({ depthPrompt: { text: "a", depth: -2, role: "assistant" } })).toEqual({ text: "a", depth: 0, role: "assistant" });
  });
});

describe("in a group", () => {
  it("sends the speaker's only when one card is in the prompt", () => {
    group({ generationMode: "swap" });
    const text = all(inGroup);
    expect(text.includes("Odarka whispers.")).not.toBe(text.includes("Danylo shouts."));
    expect(text).not.toContain("[Odarka]");
  });

  for (const generationMode of ["append", "narrator"]) {
    it(`sends everybody's in ${generationMode} mode, each under its name, without a muted member`, () => {
      group({ generationMode });
      const text = all(inGroup);
      expect(text).toContain("[Odarka]\nOdarka whispers.");
      expect(text).toContain("[Danylo]\nDanylo shouts.");
      group({ generationMode: "narrator", mutedIds: ["d"] });
      expect(all(inGroup)).not.toContain("shouts.");
    });
  }

  it("sends the group's own note beside them, and the app reads it back from the group", () => {
    const depthPrompt = { text: "Rain never stops.", depth: 0, role: "system" as const };
    group({ generationMode: "swap" });
    expect(call("PATCH", "/groups/g", { depthPrompt }).status ?? 200).toBe(200);
    const saved = JSON.parse(fs.readFileSync(path.join(root, "groups/g.json"), "utf8"));
    expect(saved.memberIds).toEqual(["c", "d"]);
    expect(groupToCharacter(saved, []).depthPrompt).toEqual(depthPrompt);
    expect(all(inGroup)).toContain("Rain never stops.");
    expect(groupToCharacter({ name: "G", memberIds: [] }, []).depthPrompt).toEqual({ text: "", depth: 4, role: "system" });
  });
});
