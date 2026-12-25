/**
 * Where a card sends its scenario (studio.scenarioPlace). What these tests hold: without a choice the prompt is as before; a chosen
 * place sends the text once, also past a preset's own {{scenario}}; a group ignores it; the choice survives the app's own save.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanScenarioPlace } from "../src/lib/scenario-place";

const { handleRoute, scenarioPlaceOf } = await import(new URL("../plugins/engine/plugin.js", import.meta.url).href);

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

const SCEN = "A lighthouse in a storm, {{char}} waits.";
const SAID = "A lighthouse in a storm, Odarka waits.";
const card = (studio?: object, id = "c") => put(`characters/${id}/card.json`, { spec: "chara_card_v2", name: "Odarka", description: "DESC", scenario: SCEN, first_mes: "Hi.", ...(studio ? { studio } : {}) });
const preset = (own = "") => put("presets/p.json", {
  id: "p", name: "P",
  prompts: [
    { identifier: "main", name: "Main", role: "system", content: "MAIN", marker: true },
    { identifier: "scenario", name: "Scenario", role: "system", content: "", marker: true },
    { identifier: "charDescription", name: "Desc", role: "system", content: "", marker: true },
    { identifier: "own", name: "Own", role: "system", content: own || "OWN" },
    { identifier: "chatHistory", name: "Chat history", marker: true },
  ],
  prompt_order: [{ character_id: 100001, order: ["main", "scenario", "charDescription", "own", "chatHistory"].map((identifier) => ({ identifier, enabled: true })) }],
});
/** The request's messages for a chat that already has four turns, and its source list. */
const peek = (meta: object = {}) => {
  put("chats/x.meta.json", { id: "x", characterId: "c", presetId: "p", updatedAt: 1, ...meta });
  fs.writeFileSync(path.join(root, "chats/x.jsonl"), ["user", "char", "user", "char"].map((role, i) => JSON.stringify({ id: `m${i}`, role, text: `T${i}`, at: i + 1 })).join("\n") + "\n");
  const out = call("POST", "/prompt/preview", { chatId: "x", userText: "NOW" }).json;
  return { list: (out.messages as { role: string; content: string }[]).map((m) => ({ role: m.role, text: String(m.content) })), sources: out.sources };
};
const times = (list: { text: string }[]) => list.map((m) => m.text).join("\n").split("lighthouse").length - 1;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "scenario-place-"));
  for (const d of ["characters/c", "personas", "presets", "regex", "groups", "lorebooks", "chats"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  put("settings.json", { model: "x/y" });
  preset();
  card();
});
afterEach(() => { try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ } });

describe("the scenario's place in the prompt", () => {
  it("is the preset's section without a choice, with no heading added", () => {
    const { list } = peek();
    expect(times(list)).toBe(1);
    const all = list.map((m) => m.text).join("\n");
    expect(all).not.toContain("[Scenario]");
    expect(all.indexOf(SAID)).toBeLessThan(all.indexOf("DESC"));
  });

  it("goes first, or last above the chat", () => {
    card({ scenarioPlace: { position: "before-system" } });
    const first = peek().list;
    expect(first[0]!.text).toStartWith(`[Scenario]\n${SAID}`);
    expect(times(first)).toBe(1);
    card({ scenarioPlace: { position: "after-system" } });
    const all = peek().list.map((m) => m.text).join("\n");
    expect(all.indexOf(SAID)).toBeGreaterThan(all.indexOf("OWN"));
    expect(all.indexOf(SAID)).toBeLessThan(all.indexOf("T0"));
  });

  it("stands inside the chat at its depth and role, and a depth past the start is the start", () => {
    card({ scenarioPlace: { position: "in-chat", depth: 2, role: "user" } });
    const { list, sources } = peek();
    const at = list.findIndex((m) => m.text.includes("lighthouse"));
    expect(list[at]!.role).toBe("user");
    expect(list.slice(at + 1).map((m) => m.text).join("|")).toBe("T3|NOW");
    expect(times(list)).toBe(1);
    expect(sources.parts.filter((p: { label: string }) => p.label === "Odarka · scenario")).toHaveLength(1);
    card({ scenarioPlace: { position: "in-chat", depth: 90 } });
    const far = peek().list;
    expect(far.findIndex((m) => m.text.includes("lighthouse"))).toBeLessThan(far.findIndex((m) => m.text === "T0"));
  });

  it("is sent once when a preset writes {{scenario}} itself", () => {
    preset("About: {{scenario}}");
    expect(times(peek().list)).toBe(2);
    card({ scenarioPlace: { position: "in-chat", depth: 0 } });
    expect(times(peek().list)).toBe(1);
  });

  it("obeys the chat's switch, and carries the chat's own scenario and the chosen variant", () => {
    const studio = { scenarioPlace: { position: "in-chat", depth: 1 }, scenarioVariants: [{ id: "v", label: "V", content: "VARIANT" }] };
    card(studio);
    expect(times(peek({ promptBoard: { v: 1, off: ["section:scenario"] } }).list)).toBe(0);
    expect(peek({ worldScenario: { text: "WORLD", mode: "replace" } }).list.some((m) => m.text === "[Scenario]\nWORLD")).toBe(true);
    expect(peek({ fieldVariantSelection: { scenario: "v" } }).list.some((m) => m.text === "[Scenario]\nVARIANT")).toBe(true);
  });

  it("is ignored in a group: the preset's place", () => {
    card({ scenarioPlace: { position: "in-chat", depth: 0 } });
    card(undefined, "d");
    put("groups/g.json", { id: "g", name: "G", memberIds: ["c", "d"], generationMode: "swap" });
    const all = peek({ characterId: undefined, groupId: "g" }).list.map((m) => m.text).join("\n");
    expect(all).toContain("lighthouse");
    expect(all).not.toContain("[Scenario]");
  });
});

describe("the stored choice", () => {
  it("is read the same by the app and the engine", () => {
    for (const v of [undefined, null, {}, { position: "top" }, { position: "in-chat" }, { position: "in-chat", depth: null }, { position: "in-chat", depth: "2", role: "user" },
      { position: "in-chat", depth: -3, role: "x" }, { position: "before-system", depth: 500, role: "assistant" }, { position: "in-chat", depth: "x" }]) {
      expect(cleanScenarioPlace(v) ?? null).toEqual(scenarioPlaceOf({ studio: { scenarioPlace: v } }));
    }
  });

  it("goes back to the preset when the app saves the card without it", () => {
    card({ scenarioPlace: { position: "in-chat", depth: 1, role: "system" }, other: 1 });
    const now = JSON.parse(fs.readFileSync(path.join(root, "characters/c/card.json"), "utf8"));
    call("PUT", "/characters/c", { ...now, studio: { css: "" } });
    const saved = JSON.parse(fs.readFileSync(path.join(root, "characters/c/card.json"), "utf8"));
    expect(saved.studio.scenarioPlace).toBeUndefined();
    expect(saved.studio.other).toBe(1);
  });
});
