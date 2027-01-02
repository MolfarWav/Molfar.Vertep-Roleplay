/**
 * "Change with Molfar" (#630), the pure part: what a proposal may hold, what it does to a chat, a layout and a theme, the
 * way back, the contrast check and the ready examples. No browser, no model.
 */
import { describe, expect, it } from "bun:test";
import { arrangement, layoutOrder } from "../src/lib/layout-state";
import { applyDiff, chatAfter, chatToFlat, diffOf, draftInForce, flatToChat, flatToLayout, layoutAfter, layoutToFlat, newThemeOf, themeAfter, undoDiff } from "../src/lib/look/apply";
import { capsOf, scopesOf, type LookContext } from "../src/lib/look/capabilities";
import { contrastOf } from "../src/lib/look/contrast";
import { examplesFor, isBareHide } from "../src/lib/look/examples";
import { LK_BASES, LK_CHAT_BLOCKS, LK_FONTS, LK_SIZES, LK_VIEWS, lkCleanReply } from "../src/lib/look/pack.js";
import { colorsInForce, paletteVars } from "../src/lib/look/palette";
import { readable, reviewOf } from "../src/lib/look/review";
import { cleanChatLook, validateLook } from "../src/lib/look/validate";
import { CONTROL_SECTIONS } from "../src/lib/settings-index";
import { defaultSettings, seedThemes } from "../src/lib/seed";
import { DICTIONARIES } from "../src/lib/i18n";
import { cleanLookMeta } from "../plugins/engine/plugin.js";
import { outOfDate } from "../scripts/sync-look";

const vertep = seedThemes[0]!;
const settings = defaultSettings();
const ctx = (over: Partial<LookContext> = {}): LookContext => ({
  settings, theme: vertep,
  chat: { look: null, blocks: ["dashboard", "strip-quests", "strip-mood", "map", "portraits", "days"] },
  layout: { view: "scene.strip.v3", state: arrangement(null), ids: ["clock", "people", "attitude", "quests"] },
  ...over,
});
const chat = (...changes: unknown[]) => ({ version: 1, scope: "chat", changes });
const theme = (...changes: unknown[]) => ({ version: 1, scope: "newTheme", changes });
const layout = (...changes: unknown[]) => ({ version: 1, scope: "layout", changes });
const code = (raw: unknown, c = ctx()) => { const v = validateLook(raw, capsOf(c, (raw as { scope: "chat" }).scope)); return v.ok ? "ok" : v.code; };

describe("the validator", () => {
  it("takes the issue's own example, and keeps a colour in one spelling", () => {
    const v = validateLook({ version: 1, scope: "newTheme", changes: [{ op: "setColor", token: "quotes", value: "#D9B870" }] }, capsOf(ctx(), "newTheme"));
    expect(v).toEqual({ ok: true, proposal: { version: 1, scope: "newTheme", changes: [{ op: "setColor", token: "quotes", value: "#d9b870" }] } });
  });
  it("refuses a token nobody knows, and one another place owns", () => {
    expect(code(theme({ op: "setColor", token: "sidebar", value: "#112233" }))).toBe("token");
    expect(code(theme({ op: "setColor", token: "__proto__", value: "#112233" }))).toBe("token");
    expect(code(theme({ op: "setColor", token: "constructor", value: "#112233" }))).toBe("token");
    expect(code(chat({ op: "setColor", token: "chatBg", value: "#112233" }))).toBe("token");
  });
  it("refuses a value that could be anything but a colour", () => {
    for (const value of ["red", "#12345", "#1122334", "#112233;background:url(//x)", "url(https://x.example/a.png)", "var(--x)", "expression(alert(1))", 0x112233, null, ["#112233"]]) {
      expect(code(theme({ op: "setColor", token: "quotes", value })), String(value)).toBe("value");
    }
  });
  it("refuses a size out of range, a fraction and a word", () => {
    for (const value of [69, 151, 100.5, "100", NaN, Infinity]) expect(code(chat({ op: "setSize", size: "fontScale", value })), String(value)).toBe("range");
    expect(code(chat({ op: "setSize", size: "fontScale", value: 150 }))).toBe("ok");
    expect(code(chat({ op: "setSize", size: "z-index", value: 100 }))).toBe("token");
  });
  it("refuses an unknown property anywhere", () => {
    expect(code({ ...chat({ op: "hide", block: "map" }), css: "body{display:none}" })).toBe("property");
    expect(code(chat({ op: "hide", block: "map", selector: ".composer" }))).toBe("property");
    expect(code(theme({ op: "setColor", token: "quotes", value: "#d9b870", important: true }))).toBe("property");
  });
  it("refuses an unknown operation, block, font, theme, place and version", () => {
    expect(code(chat({ op: "deleteMessages" }))).toBe("op");
    expect(code(chat({ op: "setBase", theme: "theme_void" }))).toBe("op");
    expect(code(theme({ op: "hide", block: "map" }))).toBe("op");
    expect(code(chat({ op: "fold", block: "map" }))).toBe("op");
    expect(code(chat({ op: "hide", block: "composer" }))).toBe("block");
    expect(code(chat({ op: "hide", block: "sprites" }))).toBe("block"); // known, but this chat has none
    expect(code(chat({ op: "setFont", font: "Comic Sans" }))).toBe("value");
    expect(code(theme({ op: "setBase", theme: "theme_of_mine" }))).toBe("value");
    expect(code({ ...theme({ op: "setBase", theme: "theme_void" }), version: 2 })).toBe("version");
    expect(validateLook(theme({ op: "setBase", theme: "theme_void" }), capsOf(ctx(), "chat"))).toMatchObject({ ok: false, code: "scope" });
  });
  it("one wrong change rejects all of them", () => {
    expect(validateLook(chat({ op: "hide", block: "map" }, { op: "hide", block: "nope" }), capsOf(ctx(), "chat"))).toEqual({ ok: false, code: "block", at: "2" });
  });
  it("refuses an empty list, a flood, a repeated order and a name with markup", () => {
    expect(code(chat())).toBe("empty");
    expect(code(chat(...Array.from({ length: 25 }, () => ({ op: "hide", block: "map" }))))).toBe("many");
    expect(code(layout({ op: "order", blocks: ["quests", "quests"] }))).toBe("block");
    expect(code({ ...theme({ op: "setBase", theme: "theme_void" }), name: "<b>x</b>" })).toBe("name");
    expect(code({ ...chat({ op: "hide", block: "map" }), name: "x" })).toBe("name");
  });
  it("a place is offered only where it can be stored", () => {
    expect(scopesOf(ctx())).toEqual(["chat", "layout", "newTheme"]);
    expect(scopesOf(ctx({ chat: undefined, layout: undefined }))).toEqual(["newTheme"]);
    expect(scopesOf(ctx({ layout: { view: "character.core", state: arrangement(null), ids: ["name"] } }))).toEqual(["chat", "newTheme"]);
    expect(capsOf(ctx({ chat: undefined }), "chat")).toBeNull();
  });
});

describe("the tables agree with the app", () => {
  it("themes, fonts and sizes are the app's own", () => {
    expect(Object.keys(LK_BASES)).toEqual(seedThemes.map((t) => t.id));
    const look = CONTROL_SECTIONS.find((s) => s.id === "appearance")!.controls;
    for (const [id, s] of Object.entries(LK_SIZES)) {
      const c = look.find((x) => x.key === id);
      expect(c?.kind === "slider" && [c.min, c.max, c.unit], id).toEqual([s.min, s.max, s.unit]);
    }
    expect(Object.keys(LK_FONTS).sort()).toEqual(["georgia", "inter", "jetbrains", "noto", "noto-serif", "system", "times", "verdana"]);
  });
  it("every layout block is a real one", async () => {
    const read = (f: string) => Bun.file(new URL("../src/components/" + f, import.meta.url)).text();
    const files: Record<string, string[]> = {
      "scene.strip.v3": ["dashboard/dash-pins.tsx"], "dashboard.full.v3": ["dashboard/dash-wide.tsx"], "scene.person": ["dashboard/dash-tabs.tsx"], "scene.here": ["dashboard/dash-tabs.tsx"],
      "scene.quests": ["dashboard/dash-tabs.tsx"], "world.overview": ["world/world-controls.tsx"], "models.hub": ["settings/models-hub.tsx"],
    };
    expect(Object.keys(files).sort()).toEqual(Object.keys(LK_VIEWS).sort());
    for (const [view, list] of Object.entries(files)) {
      const src = (await Promise.all(list.map(read))).join("\n");
      for (const id of Object.keys(LK_VIEWS[view]!.blocks)) expect(src.includes(`id: '${id}'`) || new RegExp(`\\n  ${id}: \\[`).test(src), `${view} ${id}`).toBe(true);
    }
    const pins = Object.keys(LK_VIEWS["scene.strip.v3"]!.blocks).map((id) => "strip-" + id);
    expect(Object.keys(LK_CHAT_BLOCKS).filter((id) => id.startsWith("strip-")).sort()).toEqual(pins.sort());
    for (const id of Object.keys(LK_CHAT_BLOCKS)) if (!id.startsWith("strip-")) expect(DICTIONARIES.en[("look.block." + id) as "look.title"], id).toBeTruthy();
  });
  it("the plugin's copy of the pack is the source", () => expect(outOfDate()).toEqual([]));
  it("the engine cleans a stored look exactly as the app does", () => {
    const cases: unknown[] = [null, 3, [], {}, { v: 1 }, { colors: { quotes: "#D9B870", chatBg: "#000000", x: "#111111", italics: "red" }, sizes: { fontScale: 120, lineSpacing: 999, uiScale: 100 }, font: "georgia", hidden: ["map", "map", "composer", 4], css: "x" },
      { hidden: [] }, { hidden: ["strip-quests"] }, { font: "__proto__" }, { sizes: { paragraphSpacing: 0 } }, ...Object.keys(LK_CHAT_BLOCKS).map((id) => ({ hidden: [id] })), ...Object.keys(LK_FONTS).map((font) => ({ font }))];
    for (const c of cases) expect(cleanLookMeta(c), JSON.stringify(c)).toEqual(cleanChatLook(c) as never);
    expect(cleanChatLook(cases[5])).toEqual({ v: 1, colors: { quotes: "#d9b870" }, sizes: { fontScale: 120 }, font: "georgia", hidden: ["map"] });
  });
});

describe("one chat", () => {
  const was = { v: 1 as const, colors: { italics: "#aabbcc" }, hidden: ["map"] };
  const proposal = (validateLook(chat({ op: "setColor", token: "quotes", value: "#e0b36a" }, { op: "setSize", size: "fontScale", value: 120 }, { op: "hide", block: "strip-quests" }), capsOf(ctx(), "chat")) as { proposal: never }).proposal;
  it("a change lies over what the chat has, and hiding says nothing about the block's data", () => {
    expect(chatAfter(was, proposal)).toEqual({ v: 1, colors: { italics: "#aabbcc", quotes: "#e0b36a" }, sizes: { fontScale: 120 }, hidden: ["map", "strip-quests"] });
    expect(was).toEqual({ v: 1, colors: { italics: "#aabbcc" }, hidden: ["map"] });
  });
  it("undo takes back the accepted change and nothing else", () => {
    const diff = diffOf(chatToFlat(was), chatToFlat(chatAfter(was, proposal)));
    const kept = applyDiff(chatToFlat(was), diff);
    // afterwards, by hand: the narration colour and one more hidden block
    const later = { ...kept.next, "color.italics": "#ffffff", "hidden.days": true as const };
    expect(flatToChat(undoDiff(later, kept.done).next)).toEqual({ v: 1, colors: { italics: "#ffffff" }, hidden: ["map", "days"] });
  });
  it("a value changed by hand since the preview survives, and is counted", () => {
    const diff = diffOf(chatToFlat(was), chatToFlat(chatAfter(was, proposal)));
    const byHand = { ...chatToFlat(was), "size.fontScale": 90, "color.heading1": "#123456" };
    const r = applyDiff(byHand, diff);
    expect(r.skipped.map((s) => s.key)).toEqual(["size.fontScale"]);
    expect(flatToChat(r.next)).toEqual({ v: 1, colors: { italics: "#aabbcc", quotes: "#e0b36a", heading1: "#123456" }, sizes: { fontScale: 90 }, hidden: ["map", "strip-quests"] });
  });
  it("nothing left = no look at all, and show brings a block back", () => {
    expect(flatToChat({})).toBeNull();
    expect(chatAfter({ v: 1, hidden: ["map"] }, { version: 1, scope: "chat", changes: [{ op: "show", block: "map" }] })).toBeNull();
  });
});

describe("a layout on this device", () => {
  const ids = ["clock", "people", "attitude", "quests"];
  const stored = arrangement({ pins: ["people"], sizes: { clock: { span: 12, height: 200 } }, order: ["clock", "people", "attitude", "quests"] });
  const run = (...changes: unknown[]) => layoutAfter(stored, ids, (validateLook(layout(...changes), capsOf(ctx({ layout: { view: "scene.strip.v3", state: stored, ids } }), "layout")) as { proposal: never }).proposal);
  it("hiding is its own list; folding, pins and sizes stay what they were", () => {
    const next = run({ op: "hide", block: "quests" }, { op: "fold", block: "attitude" });
    expect([next.hidden, next.folded, next.pins, next.sizes]).toEqual([["quests"], ["attitude"], ["people"], stored.sizes]);
    expect(arrangement(null).hidden).toBeUndefined();
    expect(arrangement(JSON.parse(JSON.stringify(next))).hidden).toEqual(["quests"]);
    expect(run({ op: "hide", block: "quests" }, { op: "show", block: "quests" }).hidden).toBeUndefined();
  });
  it("an order puts the named blocks first, after the pinned ones, and keeps the rest", () => {
    expect(layoutOrder(run({ op: "order", blocks: ["quests", "attitude"] }), ids)).toEqual(["people", "quests", "attitude", "clock"]);
    // a block another scene had is not forgotten
    expect(layoutAfter(arrangement({ order: ["mood", ...ids] }), ids, { version: 1, scope: "layout", changes: [{ op: "order", blocks: ["quests"] }] }).order).toContain("mood");
  });
  it("undo leaves a block folded by hand since", () => {
    const next = run({ op: "hide", block: "quests" });
    const done = diffOf(layoutToFlat(stored, ids), layoutToFlat(next, ids));
    const later = { ...next, folded: ["clock"] };
    const back = flatToLayout(later, undoDiff(layoutToFlat(later, ids), done).next, ids);
    expect([back.hidden, back.folded, back.pins]).toEqual([undefined, ["clock"], ["people"]]);
  });
});

describe("a new theme", () => {
  const own = { quoteColor: "#ffffff", italicsColor: "#eeeeee" };
  it("starts from the colours in use or a named base, whatever the order, and leaves the preset alone", () => {
    const before = JSON.stringify(seedThemes);
    const d = themeAfter(vertep.colors, { quoteColor: "", italicsColor: "" }, seedThemes, { version: 1, scope: "newTheme", changes: [{ op: "setColor", token: "quotes", value: "#d9b870" }, { op: "setBase", theme: "theme_daylight" }] });
    expect([d.colors.chatBg, d.colors.quotes]).toEqual(["#fafafa", "#d9b870"]);
    expect(JSON.stringify(seedThemes)).toBe(before);
  });
  it("the user's own dialogue colour gives way only when the theme sets that colour", () => {
    const d = themeAfter(vertep.colors, own, seedThemes, { version: 1, scope: "newTheme", changes: [{ op: "setColor", token: "quotes", value: "#d9b870" }] });
    expect(d.own).toEqual({ quoteColor: "", italicsColor: "#eeeeee" });
    expect(draftInForce(d)).toMatchObject({ quotes: "#d9b870", italics: "#eeeeee" });
  });
  it("gets an id and a name nobody has, and is not a built-in one", () => {
    const t = newThemeOf({ colors: vertep.colors, own }, "Vertep", [...seedThemes, { ...vertep, id: "theme_a", name: "vertep 2" }], "theme_a");
    expect([t.id, t.name, t.builtin]).toEqual(["theme_a_2", "Vertep 3", false]);
  });
  it("the preview reads the same values as the renderer", () => {
    for (const t of seedThemes) {
      const seen = colorsInForce(t.colors, own);
      const vars = paletteVars(t.colors, own);
      expect([vars["--tap-quotes"], vars["--tap-italics"], vars["--tap-main-text"], vars["--background"], vars["--card"]]).toEqual([seen.quotes!, seen.italics!, seen.mainText!, seen.chatBg!, seen.uiBg!]);
    }
  });
});

describe("before and after", () => {
  it("says what changes, and says nothing when it is already so", () => {
    const r = reviewOf(ctx(), chat({ op: "setSize", size: "fontScale", value: 120 }, { op: "hide", block: "map" }), seedThemes)!;
    expect(r.rows).toEqual([{ kind: "size", what: "fontScale", before: 100, after: 120 }, { kind: "hidden", what: "map", after: true }]);
    expect(reviewOf(ctx(), chat({ op: "setSize", size: "fontScale", value: 100 }), seedThemes)!.diff).toEqual([]);
  });
  it("a weak colour is named and one press makes it readable; the background stays", () => {
    const c = ctx();
    const r = reviewOf(c, theme({ op: "setColor", token: "mainText", value: "#222222" }), seedThemes)!;
    expect(r.weak).toBe(true);
    const fixed = reviewOf(c, readable(c, r, seedThemes), seedThemes)!;
    expect(fixed.weak).toBe(false);
    expect(fixed.theme!.colors.chatBg).toBe(vertep.colors.chatBg);
  });
  it("a changed background is measured against the text that stayed", () => {
    const rows = contrastOf(colorsInForce(vertep.colors, { quoteColor: "", italicsColor: "" }), colorsInForce({ ...vertep.colors, chatBg: "#ffffff" }, { quoteColor: "", italicsColor: "" }));
    expect(rows.filter((x) => !x.ok).map((x) => x.text).sort()).toEqual(["italics", "mainText", "quotes"]);
  });
});

describe("the ready examples", () => {
  it("every one passes the validator and reads well, in every theme", () => {
    for (const t of seedThemes) {
      const c = ctx({ theme: t });
      const list = examplesFor({ chat: capsOf(c, "chat")!, layout: capsOf(c, "layout")!, newTheme: capsOf(c, "newTheme")! }, t.colors.chatBg);
      expect(list.map((e) => e.id), t.name).toEqual(["warmer", "larger", "quests", "forest"]);
      for (const e of list) {
        const r = reviewOf(c, e.proposal, seedThemes);
        expect(r?.rows.length, `${t.name} ${e.id}`).toBeGreaterThan(0);
        expect(r!.weak, `${t.name} ${e.id}`).toBe(false);
      }
    }
  });
  it("with no chat open only the theme ones are offered; a phone hides its bar", () => {
    const c = ctx({ chat: undefined, layout: undefined });
    expect(examplesFor({ newTheme: capsOf(c, "newTheme")! }, "#000000").map((e) => e.id)).toEqual(["warmer", "forest"]);
    const phone = ctx({ chat: { look: null, blocks: ["dashboard"] } });
    expect(examplesFor({ chat: capsOf(phone, "chat")! }, "#000000").map((e) => e.id)).toContain("dashboard");
  });
  it("a bare wish to hide is a question; a named one is not", () => {
    for (const s of ["remove this", "Hide it.", "please delete that", "прибери це", "Сховай", "будь ласка, прибери цей блок!"]) expect(isBareHide(s), s).toBe(true);
    for (const s of ["remove the quest strip", "сховай квести", "make this warmer", "hide this and the map", ""]) expect(isBareHide(s), s).toBe(false);
  });
});

describe("a model's answer", () => {
  const caps = capsOf(ctx(), "chat")!;
  it("is one of four shapes or nothing", () => {
    expect(lkCleanReply({ kind: "proposal", proposal: chat({ op: "hide", block: "map" }), cannot: "icons" }, caps)).toMatchObject({ kind: "proposal", cannot: "icons" });
    expect(lkCleanReply(chat({ op: "hide", block: "map" }), caps)).toMatchObject({ kind: "proposal" });
    expect(lkCleanReply({ kind: "question", question: "Which?", choices: ["The map", "Quests"] }, caps)).toEqual({ kind: "question", question: "Which?", choices: ["The map", "Quests"] });
    expect(lkCleanReply({ kind: "scope", scope: "newTheme" }, caps)).toEqual({ kind: "scope", scope: "newTheme" });
    expect(lkCleanReply({ kind: "unsupported", reason: "No such thing." }, caps)).toEqual({ kind: "unsupported", reason: "No such thing." });
  });
  it("anything else is an error, never a part of it", () => {
    for (const raw of [null, [], {}, { kind: "css", css: "*{}" }, { kind: "question", question: "Which?", choices: ["one"] }, { kind: "scope", scope: "everywhere" }, { kind: "unsupported" },
      { kind: "proposal", proposal: chat({ op: "hide", block: "map" }, { op: "hide", block: "composer" }) }, { kind: "proposal", proposal: chat({ op: "hide", block: "map" }), script: "x" }]) {
      expect((lkCleanReply(raw, caps) as { error?: string }).error, JSON.stringify(raw)).toBeTruthy();
    }
  });
  it("its words are plain text", () => {
    const r = lkCleanReply({ kind: "question", question: "Which <img src=x onerror=alert(1)>?\u0000", choices: ["<b>a</b>", "b"] }, caps) as { question: string; choices: string[] };
    expect(r.question + r.choices.join("")).not.toMatch(/[<>\u0000]/);
  });
});
