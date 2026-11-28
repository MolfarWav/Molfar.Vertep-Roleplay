/**
 * Every lorebook entry field through the ways a book leaves the app and comes back (Molfar.Vertep#550): a backup zip
 * restored whole, one book file taken out of that zip, and the book inside an exported card.
 */
import { afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { engineLorebookToUI, lorebookToEngine, lorebookToCharacterBook } = await import("../src/lib/engine");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const S = (await import(new URL("../plugins/studio-import/plugin.js", import.meta.url).href)) as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const E = (await import(new URL("../plugins/engine/plugin.js", import.meta.url).href)) as any;

const FULL = {
  uid: 1, title: "Title", memo: "A note", keys: ["a"], keysRegex: true, secondaryKeys: ["b"], selectiveLogic: "NOT_ALL",
  content: "Content", enabled: false, order: 42, position: "before_em", depth: 4, role: "system", probability: 55, status: "vectorized",
  group: "g", groupWeight: 30, groupPrioritize: true, sticky: 2, cooldown: 3, delay: 4, characterFilter: ["cm1"], characterFilterExclude: true,
  tagFilter: ["t"], triggerFilters: ["swipe"], nonRecursable: true, preventFurtherRecursion: true, ignoreBudget: true, delayUntilRecursion: 2,
  automationId: "auto", matchSources: { description: true, personality: false, scenario: true, persona: false }, scanDepthOverride: 9,
  caseSensitiveOverride: true, wholeWordsOverride: false, groupScoringOverride: true, wordFormsOverride: false, folder: "F/G",
  secret: { knownBy: ["M"], cover: "c", reveal: ["r"], happens: "h" }, latch: true,
  moreKeys: [{ logic: "NOT_ANY", keys: ["x"] }],
  sceneFilter: { places: ["p"], placesExclude: true, present: ["q"], presentExclude: false, times: ["night"], weather: ["rain"], weatherExclude: false },
};

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

function workspace(zipEntries: Record<string, string> = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "lore-backup-"));
  roots.push(root);
  const built: { name: string; text: string }[] = [];
  const host = {
    fs: {
      root,
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
      write: (rel: string, text: string) => { const f = path.resolve(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); },
      list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    zip: {
      entries: () => zipEntries,
      list: () => Object.keys(zipEntries).length,
      build: (files: { name: string; text: string }[]) => { built.push(...files); return "eA=="; },
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: () => {}, results: {}, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    log: () => {},
  };
  return { host, built };
}

/** The zip of a workspace holding the full entry and the card its filter names (by an id a restore will not keep). */
function backup() {
  const w = workspace();
  w.host.fs.write("lorebooks/b1.json", JSON.stringify({ id: "b1", name: "B", entries: [FULL] }));
  w.host.fs.write("characters/cm1/card.json", JSON.stringify({ spec: "chara_card_v2", name: "Aria" }));
  w.host.fs.write("settings.json", "{}");
  E.handleRoute({ method: "GET", path: "/export/backup", query: {}, body: {} }, w.host);
  return Object.fromEntries(w.built.filter((f) => typeof f.text === "string").map((f) => [f.name, f.text]));
}

function imported(route: string, body: unknown, zip?: Record<string, string>, seed?: (w: ReturnType<typeof workspace>) => void) {
  const w = workspace(zip);
  seed?.(w);
  const out = S.handleRoute({ method: "POST", path: route, query: {}, body }, w.host);
  const book = JSON.parse(w.host.fs.read("lorebooks/" + out.json.lorebooks[0] + ".json"));
  return { entry: book.entries[0] as Record<string, unknown>, book, w };
}

/** An entry as the app reads it, so two stored shapes of one entry compare equal. */
const seen = (entry: unknown) => {
  const e = { ...(lorebookToEngine(engineLorebookToUI({ name: "B", entries: [entry] } as never, "b")).entries[0] as Record<string, unknown>) };
  delete e.uid;
  return e;
};

describe("a lorebook entry out of the app and back", () => {
  it("a restored backup keeps every field, and the speaker filter follows the card to its new id", () => {
    const { entry, w } = imported("/import/zip", { zipBase64: "x" }, backup());
    const cardId = w.host.fs.list("characters")[0]!;
    expect(cardId).not.toBe("cm1");
    expect(seen(entry)).toEqual(seen({ ...FULL, characterFilter: [cardId] }));
  });

  it("one book file taken out of the zip keeps them too; with no such card the filter holds the name", () => {
    const world = JSON.parse(backup()["worlds/b.json"]!);
    const { entry, book } = imported("/import/batch", { worldInfo: [{ ...world, name: "b" }] });
    expect(seen(entry)).toEqual(seen({ ...FULL, characterFilter: ["Aria"] }));
    expect(book.globalActive).toBeUndefined();
  });

  it("the part other apps read says the position, the speakers by name and the reply kinds", () => {
    const world = JSON.parse(backup()["worlds/b.json"]!);
    expect(world.entries["1"]).toMatchObject({ position: 5, characterFilter: { isExclude: true, names: ["Aria"], tags: ["t"] }, triggers: ["swipe"] });
  });

  it("the book inside a card keeps every field", () => {
    const card = lorebookToCharacterBook(engineLorebookToUI({ name: "B", entries: [FULL] } as never, "b")) as { entries: unknown[] };
    const { entry } = imported("/import/batch", { worldInfo: [{ name: "b", entries: card.entries }] });
    expect(seen(entry)).toEqual(seen(FULL));
  });
});
