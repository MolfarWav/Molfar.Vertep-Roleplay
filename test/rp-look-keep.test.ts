/**
 * Keeping and taking back (#630): a preview writes nothing, each place writes only to its own storage, two chats stay apart,
 * a failed save changes nothing, and a late, stopped or slow answer is dropped.
 */
import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import type { Chat } from "../src/lib/types";

(globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const mem: Record<string, string> = {};
let writes = 0;
let full = false;
const had = globalThis.localStorage;
Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: {
  getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { if (full) throw new Error("quota"); writes++; mem[k] = v; }, removeItem: (k: string) => { writes++; delete mem[k]; } } });
const { useApp } = await import("../src/lib/store");
const { defaultSettings, seedThemes } = await import("../src/lib/seed");
const { loadLayout, layoutKey, saveLayout } = await import("../src/lib/layout-store");
const { arrangement } = await import("../src/lib/layout-state");
const { chatToFlat, diffOf } = await import("../src/lib/look/apply");
const { keepChat, keepLayout, keepReset, keepTheme, restoreHidden, takeBack } = await import("../src/lib/look/commit");
const { clearPreview, showPreview, useLookPreview } = await import("../src/lib/look/preview");
const { reviewOf } = await import("../src/lib/look/review");
const { createHelperRun } = await import("../src/lib/molfar/helper-run");
const realFetch = globalThis.fetch;
afterAll(() => { globalThis.fetch = realFetch; Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: had }); });

let sent: { url: string; method: string; body: any }[] = [];
let fail = false;
const st = () => useApp.getState();
/** the store's own copy of the screen (zustand persist) is written on every change of it; a layout is a key of its own */
const layoutKeys = () => Object.keys(mem).filter((k) => k.startsWith("vertep.layout"));
const look = (id: string) => st().chats.find((c) => c.id === id)?.look ?? null;
const chat = (id: string, more: Partial<Chat> = {}) => ({ id, characterId: "c1", title: id, messages: [], ...more }) as unknown as Chat;
const ids = ["clock", "people", "quests"];
const review = (proposal: unknown, chatId = "A") => reviewOf({
  settings: st().settings, theme: st().themes.find((t) => t.id === st().settings.activeThemeId)!,
  chat: { look: look(chatId), blocks: ["strip-quests", "map", "days"] }, layout: { view: "scene.strip.v3", state: loadLayout("scene.strip.v3"), ids },
}, proposal, st().themes)!;
const inChat = (...changes: unknown[]) => ({ version: 1, scope: "chat", changes });
const quests = inChat({ op: "hide", block: "strip-quests" }, { op: "setColor", token: "quotes", value: "#e0b36a" });
const forest = { version: 1, scope: "newTheme", name: "Forest", changes: [{ op: "setColor", token: "chatBg", value: "#0c120e" }, { op: "setColor", token: "quotes", value: "#cdb06f" }] };

beforeEach(() => {
  sent = []; fail = false; full = false; writes = 0;
  for (const k of Object.keys(mem)) delete mem[k];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
    return fail ? new Response(JSON.stringify({ error: "disk full" }), { status: 500, headers: { "content-type": "application/json" } }) : new Response("{}", { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  useApp.setState({ chats: [chat("A"), chat("B")], settings: defaultSettings(), themes: [...seedThemes] });
  sent = []; writes = 0;
  clearPreview();
});

describe("the preview", () => {
  it("writes nothing: no request, no browser storage, no setting, no theme, no chat", () => {
    const before = JSON.stringify([st().settings, st().themes, st().chats]);
    const a = review(quests);
    showPreview({ chat: { id: "A", look: a.chat ?? null } });
    expect(useLookPreview.getState().chat!.look).toEqual({ v: 1, colors: { quotes: "#e0b36a" }, hidden: ["strip-quests"] });
    showPreview({ theme: review(forest).theme! });
    showPreview({ layout: { view: "scene.strip.v3", state: review({ version: 1, scope: "layout", changes: [{ op: "hide", block: "quests" }] }).layout! } });
    expect(useLookPreview.getState().theme).toBeNull(); // one at a time
    clearPreview();
    expect([sent.length, writes, JSON.stringify([st().settings, st().themes, st().chats])]).toEqual([0, 0, before]);
    expect(useLookPreview.getState()).toMatchObject({ chat: null, layout: null, theme: null });
  });
});

describe("one chat", () => {
  it("A is changed, B is not, and A is still changed after B was open; no setting of the app is touched", async () => {
    const before = JSON.stringify(st().settings);
    useApp.setState({ activeChatId: "A" });
    const kept = await keepChat("A", review(quests).diff);
    expect(kept).toMatchObject({ scope: "chat", chatId: "A", skipped: 0 });
    useApp.setState({ activeChatId: "B" });
    expect(look("B")).toBeNull();
    await keepChat("B", review(inChat({ op: "hide", block: "map" }), "B").diff);
    useApp.setState({ activeChatId: "A" });
    expect([look("A"), look("B")]).toEqual([{ v: 1, colors: { quotes: "#e0b36a" }, hidden: ["strip-quests"] }, { v: 1, hidden: ["map"] }]);
    expect(sent.map((s) => [s.method, s.url.split("/").pop(), Object.keys(s.body)])).toEqual([["PATCH", "A", ["look"]], ["PATCH", "B", ["look"]]]);
    expect([JSON.stringify(st().settings), layoutKeys()]).toEqual([before, []]);
    expect(await takeBack(kept!)).toBe(true);
    expect([look("A"), look("B")]).toEqual([null, { v: 1, hidden: ["map"] }]);
    expect(sent[2]!.body).toEqual({ look: null });
  });
  it("what was changed by hand between the preview and Apply stays", async () => {
    const r = review(inChat({ op: "setSize", size: "fontScale", value: 120 }, { op: "hide", block: "map" }));
    await st().setChatLook("A", { v: 1, sizes: { fontScale: 90 }, hidden: ["days"] });
    const kept = await keepChat("A", r.diff);
    expect([kept!.skipped, look("A")]).toEqual([1, { v: 1, sizes: { fontScale: 90 }, hidden: ["days", "map"] }]);
    await takeBack(kept!);
    expect(look("A")).toEqual({ v: 1, sizes: { fontScale: 90 }, hidden: ["days"] });
  });
  it("hidden blocks come back by themselves; the colours stay", async () => {
    await keepChat("A", review(quests).diff);
    const back = await restoreHidden("A");
    expect(look("A")).toEqual({ v: 1, colors: { quotes: "#e0b36a" } });
    await takeBack(back!);
    expect(look("A")?.hidden).toEqual(["strip-quests"]);
    const reset = await keepReset("chat", "A", "", []);
    expect(look("A")).toBeNull();
    await takeBack(reset!);
    expect(chatToFlat(look("A"))).toEqual({ "color.quotes": "#e0b36a", "hidden.strip-quests": true });
  });
  it("a failed save changes nothing", async () => {
    fail = true;
    expect(await keepChat("A", review(quests).diff)).toBeNull();
    expect(look("A")).toBeNull();
  });
});

describe("a layout", () => {
  const hide = { version: 1, scope: "layout", changes: [{ op: "hide", block: "quests" }, { op: "order", blocks: ["people"] }] };
  it("is kept in this browser only, under its own key, and goes back", async () => {
    saveLayout("scene.strip.v3", arrangement({ pins: ["clock"], sizes: { clock: { span: 12, height: 90 } } }));
    const was = mem[layoutKey("scene.strip.v3")];
    const kept = keepLayout("scene.strip.v3", ids, review(hide).diff)!;
    expect(loadLayout("scene.strip.v3")).toMatchObject({ hidden: ["quests"], pins: ["clock"], sizes: { clock: { span: 12, height: 90 } } });
    expect([layoutKeys(), sent.length, look("A")]).toEqual([[layoutKey("scene.strip.v3")], 0, null]);
    await takeBack(kept);
    expect(loadLayout("scene.strip.v3").hidden).toBeUndefined();
    expect(JSON.parse(was!).pins).toEqual(loadLayout("scene.strip.v3").pins);
  });
  it("a browser that keeps nothing says so", () => { const r = review(hide); full = true; expect(keepLayout("scene.strip.v3", ids, r.diff)).toBeNull(); });
});

describe("a new theme", () => {
  it("joins the library on the disk first, then is switched to; the old preset is as it was", async () => {
    st().updateSettings({ quoteColor: "#ffffff" });
    const r = review(forest);
    expect(r.ownOff).toEqual(["quotes"]);
    const kept = await keepTheme(r.theme!, "Forest", r.before);
    const put = sent.find((s) => s.method === "PUT" && s.url.endsWith("/library"))!;
    const made = put.body.themes.at(-1);
    expect([made.name, made.builtin, made.colors.chatBg]).toEqual(["Forest", false, "#0c120e"]);
    expect(st().themes.slice(0, seedThemes.length)).toEqual(seedThemes);
    expect([st().settings.activeThemeId, st().settings.quoteColor]).toEqual([made.id, ""]);
    expect(await takeBack(kept!)).toBe(true);
    expect([st().themes.length, st().settings.activeThemeId, st().settings.quoteColor]).toEqual([seedThemes.length, "theme_vertep", "#ffffff"]);
  });
  it("when it cannot be saved, the theme in use stays in use", async () => {
    fail = true;
    const r = review(forest);
    expect(await keepTheme(r.theme!, "Forest", r.before)).toBeNull();
    expect([st().settings.activeThemeId, st().themes.length]).toEqual(["theme_vertep", seedThemes.length]);
  });
  it("undo after another theme was picked leaves that pick", async () => {
    const r = review(forest);
    const kept = await keepTheme(r.theme!, "Forest", r.before);
    st().updateSettings({ activeThemeId: "theme_void" });
    await takeBack(kept!);
    expect([st().settings.activeThemeId, st().themes.some((t) => t.name === "Forest")]).toEqual(["theme_void", false]);
  });
});

describe("one question at a time", () => {
  const ok = (value: string) => ({ ok: true as const, value, model: "m" });
  it("a stopped and an overtaken answer are dropped; the signal is used", async () => {
    const run = createHelperRun(1000);
    let first!: (v: ReturnType<typeof ok>) => void;
    let aborted = false;
    const a = run.ask((signal) => { signal.addEventListener("abort", () => { aborted = true; }); return new Promise((r) => { first = r; }); });
    const b = run.ask(async () => ok("second"));
    first(ok("first"));
    expect([await a, await b, aborted]).toEqual([null, ok("second"), true]);
    const c = run.ask(async () => ok("late"));
    run.stop();
    expect(await c).toBeNull();
  });
  it("too slow and unreachable are failures with a name", async () => {
    const run = createHelperRun(5);
    expect(await run.ask(() => new Promise(() => {}))).toEqual({ ok: false, code: "timeout" });
    expect(await run.ask(async () => { throw new Error("offline"); })).toEqual({ ok: false, code: "network", detail: "offline" });
  });
  it("a diff of two equal looks is empty", () => expect(diffOf({ a: 1 }, { a: 1 })).toEqual([]));
});
