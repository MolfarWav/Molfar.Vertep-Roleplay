/**
 * #702: the preset's role shape holds after the hooks. The engine plugin merges the roles while it builds the prompt; the Dashboard,
 * Litopys and the World DM add system notes after that, so the agents plugin, the last hook, puts the shape right once more.
 */
import { describe, expect, it } from "bun:test";

const A = (await import(new URL("../plugins/agents/plugin.js", import.meta.url).href)) as Record<string, any>;
const sys = (content: string) => ({ role: "system", content });
const user = (content: string) => ({ role: "user", content });
const char = (content: string) => ({ role: "assistant", content });
const noted = [sys("Rules"), user("Hi"), char("Hello."), sys("[Relationship dashboard: calm]"), user("Sit down.")];
const roles = (list: { role: string }[]) => list.map((m) => m.role).join(" ");

describe("shapeRoles", () => {
  it("semi and strict: no system message inside the chat and no two turns of one role", () => {
    for (const mode of ["semi", "strict"]) {
      const out = A.shapeRoles(noted, { mode });
      expect(roles(out)).toBe("system user assistant user");
      expect(out[3].content).toBe("[Relationship dashboard: calm]\n\nSit down.");
    }
  });

  it("merge joins only what stands beside its own kind", () => {
    const out = A.shapeRoles([sys("Rules"), sys("[Memory]"), user("Hi"), char("Hello."), sys("[A]"), sys("[B]"), user("Sit down.")], { mode: "merge" });
    expect(roles(out)).toBe("system user assistant system user");
    expect(out[0].content).toBe("Rules\n\n[Memory]");
  });

  it("single: the notes go before the newest turn, not above the whole chat", () => {
    const body = "Rules\n\nHi\n\nHello.\n\nSit down.\n\nStay in character.";
    const out = A.shapeRoles([sys("[Relationship dashboard: calm]"), user(body)], { mode: "single", last: "Sit down." });
    expect(out).toEqual([user("Rules\n\nHi\n\nHello.\n\n[Relationship dashboard: calm]\n\nSit down.\n\nStay in character.")]);
  });

  it("a history sent as one message keeps the preset's sections where they were", () => {
    const list = [sys("Rules"), sys("Style"), sys("[Relationship dashboard: calm]"), char("You: Hi\nAria: Hello.\nYou: Sit down.")];
    const out = A.shapeRoles(list, { last: "You: Sit down." });
    expect(out).toEqual([sys("Rules"), sys("Style"), char("You: Hi\nAria: Hello.\n\n[Relationship dashboard: calm]\n\nYou: Sit down.")]);
  });

  it("the prefill stays last and alone", () => {
    const out = A.shapeRoles([...noted, char("Aria ")], { mode: "strict" }, "Aria ");
    expect(out.at(-1)).toEqual(char("Aria "));
    expect(roles(out)).toBe("system user assistant user assistant");
  });

  it("without a shape, or with nothing to put right, the request is left alone", () => {
    expect(A.shapeRoles(noted, undefined)).toBeNull();
    expect(A.shapeRoles([sys("Rules"), user("Hi")], { mode: "strict" })).toBeNull();
    expect(A.llmRequest({ key: "reply", request: { messages: noted } }, {})).toBeNull();
    expect(roles(A.llmRequest({ key: "reply", request: { messages: noted, shape: { mode: "semi" } } }, {}).messages)).toBe("system user assistant user");
  });
});
