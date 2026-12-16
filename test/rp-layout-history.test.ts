// The arranging session (Step back, Undo changes, Default), the order of a row of buttons and the model search.
import { beforeEach, describe, expect, it } from "bun:test";
(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { beginSession, cancelSession, endSession, remember, restoreDefaults, sessionState, undoStep } = await import("../src/lib/layout-history");
const { matchOptions } = await import("../src/components/ui/search-select");

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});

/** one change of one of the session's keys, the way the layout components make it */
const change = (scope: string, key: string, value: string) => { remember(scope); localStorage.setItem(key, value); };

describe("an arranging session", () => {
  it("takes the changes back one at a time", () => {
    store.set("a", "1");
    beginSession("s", ["a", "b"]);
    expect(sessionState("s")).toEqual({ canUndo: false, changed: false });
    change("s", "a", "2");
    change("s", "b", "3");
    expect(sessionState("s")).toEqual({ canUndo: true, changed: true });
    undoStep("s");
    expect([store.get("a"), store.has("b")]).toEqual(["2", false]);
    undoStep("s");
    expect(store.get("a")).toBe("1");
    expect(sessionState("s")).toEqual({ canUndo: false, changed: false });
    endSession("s");
  });

  it("Undo changes returns to how it was when arranging began, and can itself be taken back", () => {
    store.set("a", "1");
    beginSession("s", ["a"]);
    change("s", "a", "2");
    change("s", "a", "3");
    cancelSession("s");
    expect(store.get("a")).toBe("1");
    undoStep("s");
    expect(store.get("a")).toBe("3");
    endSession("s");
  });

  it("Default writes the factory value of every key, not the value the session began with", () => {
    store.set("a", "mine");
    beginSession("s", ["a", "b"]);
    change("s", "b", "x");
    restoreDefaults("s", () => null);
    expect([store.has("a"), store.has("b")]).toEqual([false, false]);
    undoStep("s");
    expect([store.get("a"), store.get("b")]).toEqual(["mine", "x"]);
    endSession("s");
  });

  it("nothing is kept outside a session", () => {
    remember("closed");
    expect(sessionState("closed")).toEqual({ canUndo: false, changed: false });
  });
});

describe("model search", () => {
  const options = [
    { value: "a/deepseek-v4", label: "DeepSeek V4", group: "NanoGPT" },
    { value: "b/glm-5", label: "GLM 5.3", group: "OpenRouter" },
  ];
  it("matches the name, the id and the group, every word of the query", () => {
    expect(matchOptions(options, "glm").map((o) => o.value)).toEqual(["b/glm-5"]);
    expect(matchOptions(options, "nano deep").map((o) => o.value)).toEqual(["a/deepseek-v4"]);
    expect(matchOptions(options, "  ")).toEqual(options);
    expect(matchOptions(options, "nothing")).toEqual([]);
  });
});
