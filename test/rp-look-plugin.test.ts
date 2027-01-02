/**
 * The model side of "Change with Molfar" (#630, plugins/look): one bounded call, what is in it and what can never be, and
 * an answer that is either a checked list of changes or an error. Run against a fake model.
 */
import { describe, expect, it } from "bun:test";
import { handleRoute, lookModel, readReply } from "../plugins/look/plugin.js";
import { arrangement } from "../src/lib/layout-state";
import { capsOf, type LookContext } from "../src/lib/look/capabilities";
import { LK_SYSTEM, LK_TASK } from "../src/lib/look/pack.js";
import { defaultSettings, seedThemes } from "../src/lib/seed";

(globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { lookBody } = await import("../src/lib/look/api");

function host(files: Record<string, string> = { "settings.json": JSON.stringify({ model: "c/default", ui: {} }) }) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; spec: Record<string, any> }[] = [];
  const opened: string[] = [];
  return {
    requests, results, opened,
    h: { fs: { read: (p: string) => { opened.push(p); if (!(p in files)) throw new Error("ENOENT"); return files[p]!; }, write: () => { throw new Error("nothing is written"); } },
      llm: { request: (key: string, spec: Record<string, any>) => { requests.push({ key, spec }); }, results } },
  };
}
const post = (body: unknown) => ({ method: "POST", path: "/look/propose", query: {}, body });
const ctx: LookContext = {
  settings: defaultSettings(), theme: seedThemes[0]!,
  chat: { look: null, blocks: ["strip-quests", "map"] },
  layout: { view: "scene.strip.v3", state: arrangement(null), ids: ["clock", "quests"] },
};
const caps = capsOf(ctx, "chat")!;
const ask = (request: string, c: unknown = caps) => ({ task: LK_TASK, request, caps: c });
const answer = (body: unknown, reply: unknown) => {
  const k = host();
  handleRoute(post(body), k.h);
  k.results.look = typeof reply === "object" && reply && "error" in reply ? reply : { text: typeof reply === "string" ? reply : "Sure:\n```json\n" + JSON.stringify(reply) + "\n```", model: "c/m" };
  return (handleRoute(post(body), k.h) as { json: Record<string, any> }).json;
};

describe("the request", () => {
  it("is one call, with the instruction of the plugin and no tools", () => {
    const k = host();
    expect(handleRoute(post(ask("warmer dialogue")), k.h)).toEqual({ __llmPending: true, stash: {} } as never);
    expect(k.requests).toHaveLength(1);
    expect(Object.keys(k.requests[0]!.spec).sort()).toEqual(["messages", "model", "presetParams", "systemPrompt"]);
    expect(k.requests[0]!.spec.systemPrompt).toBe(LK_SYSTEM);
    expect(k.requests[0]!.spec.messages).toHaveLength(1);
    expect(k.opened).toEqual(["settings.json"]);
    // the second pass reads the result, it does not ask again
    k.results.look = { text: "{}", model: "c/m" };
    handleRoute(post(ask("warmer dialogue")), k.h);
    expect(k.requests).toHaveLength(1);
  });

  it("carries nothing of the user's texts: not the chat, a card, a name, a theme's name or their CSS", () => {
    const S = "SENTINEL";
    const settings = { ...defaultSettings(), customCss: `.x{content:"${S}-css"}`, activeThemeId: "theme_mine" };
    const mine = { ...seedThemes[0]!, id: "theme_mine", name: `${S}-theme`, builtin: false };
    const dirty = {
      settings, theme: mine,
      chat: { look: { v: 1, colors: {}, note: `${S}-look` }, blocks: ["map", `${S}-block`], title: `${S}-title`, messages: [{ text: `${S}-message` }], css: `${S}-chatcss` },
      layout: { view: "scene.strip.v3", state: arrangement(null), ids: ["clock", "quests", `${S}-name`] },
      character: { name: `${S}-card`, description: `${S}-desc` },
    } as unknown as LookContext;
    for (const scope of ["chat", "layout", "newTheme"] as const) {
      const body = lookBody("warmer dialogue", capsOf(dirty, scope)!);
      expect(JSON.stringify(body), scope).not.toContain(S);
      const k = host();
      handleRoute(post(body), k.h);
      expect(JSON.stringify(k.requests), scope).not.toContain(S);
      expect(k.requests[0]!.spec.messages[0].content).toContain("warmer dialogue");
    }
  });

  it("a page cannot widen it: extra fields, ids, values and instructions are dropped", () => {
    const k = host();
    const S = "SENTINEL";
    const wide = { ...caps, note: S, system: S, colors: { ...caps.colors, quotes: S, evil: "#112233" }, font: S, blocks: [...caps.blocks, { id: "composer" }, { id: "days", hidden: S, label: S }], others: ["newTheme", S] };
    handleRoute(post({ ...ask("x", wide), systemPrompt: S, messages: [S], tools: [S], model: S }), k.h);
    const sent = JSON.stringify(k.requests);
    expect(sent).not.toContain(S);
    expect(sent).not.toContain("composer");
    expect(sent).not.toContain("evil");
    expect(k.requests[0]!.spec.model).toBe("c/default");
  });

  it("a long request is cut, an unknown task, place or an empty one is refused before any call", () => {
    const k = host();
    handleRoute(post(ask("a".repeat(5000))), k.h);
    expect(k.requests[0]!.spec.messages[0].content.length).toBeLessThan(3500);
    for (const body of [{ ...ask("x"), task: "look.change@2" }, { ...ask("x"), task: undefined }, ask("x", { scope: "everything" }), ask("x", { scope: "layout", view: "character.core" }), ask("  "), null]) {
      const n = host();
      expect((handleRoute(post(body), n.h) as { status: number }).status, JSON.stringify(body)).toBe(400);
      expect(n.requests).toHaveLength(0);
    }
  });

  it("the helpers' model, else the default; with neither the engine picks, and no model at all has its own name", () => {
    expect(lookModel(host({ "settings.json": JSON.stringify({ model: "c/default", ui: { helperModel: "c/help" } }) }).h.fs)).toBe("c/help");
    expect(lookModel(host().h.fs)).toBe("c/default");
    const none = host({});
    handleRoute(post(ask("x")), none.h);
    expect("model" in none.requests[0]!.spec).toBe(false);
    expect(answer(ask("x"), { error: "no models configured: add a connection" })).toMatchObject({ ok: false, code: "no-model" });
    expect((handleRoute({ method: "GET", path: "/look/model" }, none.h) as { json: unknown }).json).toEqual({ model: "" });
  });
});

describe("the answer", () => {
  const good = { kind: "proposal", proposal: { version: 1, scope: "chat", changes: [{ op: "hide", block: "strip-quests" }] } };
  it("a checked proposal, a question, another place or a no", () => {
    expect(answer(ask("hide quests"), good)).toMatchObject({ ok: true, model: "c/m", reply: good });
    expect(answer(ask("remove this thing"), { kind: "question", question: "Which one?", choices: ["Quests", "Map"] })).toMatchObject({ ok: true, reply: { kind: "question", choices: ["Quests", "Map"] } });
    expect(answer(ask("a forest theme"), { kind: "scope", scope: "newTheme" })).toMatchObject({ ok: true, reply: { scope: "newTheme" } });
    expect(answer(ask("new icons"), { kind: "unsupported", reason: "Icons cannot be changed." })).toMatchObject({ ok: true, reply: { kind: "unsupported" } });
  });
  it("a malformed, a wide or a cut answer is a format error, and nothing of it comes through", () => {
    for (const reply of ["I would make it warmer.", "", "{\"kind\":\"proposal\",\"proposal\":{\"version\":1,", { kind: "proposal", proposal: { ...good.proposal, css: "*{display:none}" } },
      { kind: "proposal", proposal: { version: 1, scope: "chat", changes: [{ op: "hide", block: "days" }] } }, { kind: "proposal", proposal: { version: 1, scope: "newTheme", changes: [{ op: "setColor", token: "quotes", value: "#ffffff" }] } }]) {
      const r = answer(ask("x"), reply);
      expect([r.ok, r.code, "reply" in r], JSON.stringify(reply)).toEqual([false, "format", false]);
    }
  });
  it("a failed call is the model's error", () => expect(answer(ask("x"), { error: { message: "overloaded" } })).toEqual({ ok: false, code: "model", error: "overloaded" }));
  it("finds the object past thinking and prose", () => {
    expect(readReply('<think>{"kind":"no"}</think> Here {so} it is: {"kind":"yes"} bye')).toEqual({ kind: "yes" });
    expect(readReply("none")).toBeNull();
  });
});
