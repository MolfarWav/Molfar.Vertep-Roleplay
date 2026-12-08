/**
 * How a block of the living portrait sits against the card: what it costs, which sentence of the card it replaces (found word
 * for word, never invented), that the sentence then leaves the prompt, and that an update takes the place of the block with the
 * same title.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const plugin = (await import(new URL("../plugins/agents/plugin.js", import.meta.url).href)) as typeof import("../plugins/agents/plugin.js");
const { locateInCard, cutFromPrompt, parseGrowthQuote } = plugin;

type Json = Record<string, any>;
let root: string;
let requests: [string, Json][] = [];
let results: Record<string, Json> = {};
const host = () => ({
  fs: {
    root,
    read: (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8"),
    write: (rel: string, content: string) => { const full = path.resolve(root, rel); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, content, "utf8"); },
    list: (rel = ".") => fs.readdirSync(path.resolve(root, rel)).sort(),
    remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
  },
  store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
  llm: { request: (k: string, body: Json) => requests.push([k, body]), results, embed: () => {}, embedResults: {} },
  net: { request: () => {}, results: {} },
  log: () => {},
});
const call = (method: string, p: string, body?: unknown, query?: Json) =>
  plugin.handleRoute({ method, path: p, query: query ?? {}, body } as never, host() as never) as { status?: number; json?: Json; __llmPending?: boolean };
const view = () => call("GET", "/agents/growth", undefined, { cardId: "aria", chatId: "c1" }).json as Json;
const put = (body: Json) => call("PUT", "/agents/growth", { cardId: "aria", forChat: "c1", ...body }).json as Json;
const write = (rel: string, value: unknown) => host().fs.write(rel, typeof value === "string" ? value : JSON.stringify(value));

const DESCRIPTION = "Aria is a queen of Loria. She trusts her crown to protect her. {{char}} has never feared the dark.\n- Coping: prayer to the old light.";
const send = (system: string, history = "She trusts her crown to protect her.") =>
  plugin.llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "system", content: system }, { role: "user", content: history }] }, turn: { op: "continue" } } as never, host() as never) as Json | null;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "growth-cite-"));
  requests = [];
  results = {};
  write("characters/aria/card.json", { name: "Aria", description: DESCRIPTION, personality: "Proud and careful." });
  write("chats/c1.meta.json", { id: "c1", title: "Night", characterId: "aria" });
  write("chats/c1.jsonl", JSON.stringify({ id: "m0", role: "user", text: "Hi", swipe: 0 }) + "\n");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("finding what a block replaces in the card", () => {
  const texts: [string, string][] = [["description", DESCRIPTION]];
  it("gives the whole sentence, whatever part of it was quoted", () => {
    expect(locateInCard(texts, "trusts her crown")?.quote).toBe("She trusts her crown to protect her.");
    expect(locateInCard(texts, "“She trusts   her crown to protect her.”")?.quote).toBe("She trusts her crown to protect her.");
    expect(locateInCard(texts, "prayer to the old light")?.quote).toBe("Coping: prayer to the old light.");
  });
  it("gives nothing for words the card does not say, or too few of them", () => {
    expect(locateInCard(texts, "She believes her crown shields her")).toBeNull();
    expect(locateInCard(texts, "her")).toBeNull();
    expect(locateInCard(texts, "")).toBeNull();
  });
  it("reads the answer of a model", () => {
    expect(parseGrowthQuote('Here: {"quote":"She trusts"}')).toBe("She trusts");
    expect(parseGrowthQuote("nothing")).toBe("");
  });
});

describe("leaving the replaced sentence out of the prompt", () => {
  const cut = [{ quote: "{{char}} has never feared the dark.", user: "Taras", char: "Aria" }];
  it("cuts it from system messages, with the names filled in, and not from a chat line", () => {
    const out = cutFromPrompt([{ role: "system", content: "A queen. Aria has never feared the dark. Proud." }, { role: "user", content: "Aria has never feared the dark." }], cut);
    expect(out[0].content).toBe("A queen. Proud.");
    expect(out[1].content).toBe("Aria has never feared the dark.");
  });
  it("drops a list line it emptied and leaves other lines as they were", () => {
    const out = cutFromPrompt([{ role: "system", content: "Card:\n  indented stays\n- Coping: prayer to the old light.\n- Other" }], [{ quote: "Coping: prayer to the old light.", user: "", char: "" }]);
    expect(out[0].content).toBe("Card:\n  indented stays\n- Other");
  });
  it("returns the same messages when nothing matches", () => {
    const messages = [{ role: "system", content: "Unrelated." }];
    expect(cutFromPrompt(messages, cut)).toBe(messages);
  });
});

describe("a block against the card", () => {
  const add = (basis: string, extra: Json = {}) => put({ op: "add", section: "trauma", kind: "changed", title: "Void Terror", text: "She now fears the dark.", basis, ...extra });

  it("keeps the card's sentence, says its cost, and shows where it stands", () => {
    const out = add("trusts her crown");
    const e = out.growth.entries[0];
    expect(e.quote).toBe("She trusts her crown to protect her.");
    expect(e.basis).toBeUndefined();
    expect(out.cost[e.id]).toBeGreaterThan(8);
    expect(out.cites[e.id]).toMatchObject({ field: "description", before: "Aria is a queen of Loria. ", after: " {{char}} has never feared the dark." });
    expect(out.left).toEqual([]);
  });
  it("takes it out of the reply's system prompt while the block is on, not from the history", () => {
    const e = add("trusts her crown").growth.entries[0];
    const sent = send("Aria is a queen of Loria. She trusts her crown to protect her.")!;
    expect(sent.messages[0].content.startsWith("Aria is a queen of Loria.")).toBe(true);
    expect(sent.messages[0].content).not.toContain("trusts her crown");
    expect(sent.messages[0].content).toContain("She now fears the dark.");
    expect(sent.messages[1].content).toContain("trusts her crown");
    put({ op: "cut", id: e.id, cut: false });
    expect(send("She trusts her crown to protect her.")!.messages[0].content).toContain("trusts her crown");
    put({ op: "cut", id: e.id, cut: true });
    put({ op: "on", id: e.id, on: false });
    expect(send("She trusts her crown to protect her.")).toBeNull();
  });
  it("takes it out of a card the preset sends as a user message, and still not from the history", () => {
    add("trusts her crown");
    const filled = DESCRIPTION.replace("{{char}}", "Aria");
    const out = plugin.llmRequest(
      { key: "reply", request: { sessionId: "c1", messages: [
        { role: "system", content: "You are the narrator." },
        { role: "user", content: "Character:\n" + filled },
        { role: "assistant", content: "She trusts her crown to protect her." },
        { role: "user", content: "She trusts her crown to protect her." },
      ] }, turn: { op: "continue" } } as never,
      host() as never,
    ) as Json;
    expect(out.messages[1].content).not.toContain("trusts her crown");
    expect(out.messages[1].content).toContain("has never feared the dark");
    expect(out.messages[2].content).toBe("She trusts her crown to protect her.");
    expect(out.messages[3].content).toContain("She trusts her crown to protect her.");
  });
  it("cuts nothing for a block that does not fit the room", () => {
    add("trusts her crown", { text: "She now fears the dark. ".repeat(40) });
    put({ op: "inject", maxTokens: 100 });
    expect(view().left.length).toBe(1);
    expect(send("She trusts her crown to protect her.")).toBeNull();
  });
  it("keeps words the card does not say as a note, and cuts nothing", () => {
    const out = add("her trust in titles");
    expect(out.growth.entries[0].basis).toBe("her trust in titles");
    expect(out.growth.entries[0].quote).toBeUndefined();
    expect(send("She trusts her crown to protect her.")!.messages[0].content).toContain("trusts her crown");
  });
  it("says when the card no longer has the sentence", () => {
    const e = add("trusts her crown").growth.entries[0];
    write("characters/aria/card.json", { name: "Aria", description: "Aria is a queen." });
    const out = view();
    expect(out.growth.entries[0].quote).toBe("She trusts her crown to protect her.");
    expect(out.cites[e.id]).toBeUndefined();
  });
  it("drops the quote when the block stops being an update", () => {
    const e = add("trusts her crown").growth.entries[0];
    const out = put({ op: "edit", id: e.id, kind: "added" });
    expect(out.growth.entries[0].quote).toBeUndefined();
  });
});

describe("Find in the card", () => {
  const block = () => put({ op: "add", section: "trauma", kind: "changed", text: "She no longer relies on the crown." }).growth.entries[0];
  const locate = (id: string) => call("POST", "/agents/growth/locate", { cardId: "aria", id, forChat: "c1" });

  it("asks the model once and keeps only a sentence the card has", () => {
    const e = block();
    expect(locate(e.id).__llmPending).toBe(true);
    expect(requests[0][0]).toBe("growth_locate");
    expect(requests[0][1].messages[0].content).toContain("She trusts her crown to protect her.");
    results.growth_locate = { text: '{"quote":"She trusts her crown to protect her."}' };
    const out = locate(e.id).json as Json;
    expect(out.found).toBe(true);
    expect(out.growth.entries[0].quote).toBe("She trusts her crown to protect her.");
  });
  it("keeps nothing a model made up", () => {
    const e = block();
    results.growth_locate = { text: '{"quote":"She believes in nothing at all."}' };
    const out = locate(e.id).json as Json;
    expect(out.found).toBe(false);
    expect(out.growth.entries[0].quote).toBeUndefined();
  });
});

describe("Find in the card for a \"something new\" block", () => {
  const fresh = () => put({ op: "add", section: "trauma", kind: "added", title: "Crown doubt", text: "She no longer relies on the crown." }).growth.entries[0];
  const locate = (id: string) => call("POST", "/agents/growth/locate", { cardId: "aria", id, forChat: "c1" });

  it("turns the block into an update when the card already says the thing", () => {
    const e = fresh();
    expect(locate(e.id).__llmPending).toBe(true);
    results.growth_locate = { text: '{"quote":"She trusts her crown to protect her."}' };
    const out = locate(e.id).json as Json;
    expect(out.found).toBe(true);
    expect(out.growth.entries[0].kind).toBe("changed");
    expect(out.growth.entries[0].quote).toBe("She trusts her crown to protect her.");
    expect(out.cites[e.id]).toBeDefined();
  });
  it("leaves the block new when the card says nothing of it", () => {
    const e = fresh();
    results.growth_locate = { text: '{"quote":""}' };
    const out = locate(e.id).json as Json;
    expect(out.found).toBe(false);
    expect(out.growth.entries[0].kind).toBe("added");
    expect(out.growth.entries[0].quote).toBeUndefined();
  });
});

describe("the kind of a block the agent proposes (#572)", () => {
  const propose = (blocks: Json[]) => {
    results.growth_update = { text: JSON.stringify({ blocks }) };
    return (call("POST", "/agents/growth/update", { cardId: "aria", chatId: "c1" }).json as Json).growth.entries.find((e: Json) => e.state === "proposed");
  };

  it("a block the model calls new is an update when its basis is a sentence the card has", () => {
    const e = propose([{ section: "trauma", kind: "added", title: "Crown doubt", text: "She no longer relies on the crown.", basis: "She trusts her crown to protect her." }]);
    expect(e.kind).toBe("changed");
    expect(e.quote).toBe("She trusts her crown to protect her.");
  });
  it("a block called new with no basis, or one the card does not say, stays new", () => {
    expect(propose([{ section: "trauma", kind: "added", title: "Crown doubt", text: "She no longer relies on the crown.", basis: "" }]).kind).toBe("added");
  });
  it("a made-up basis on a new block is kept as a note and the block stays new", () => {
    const e = propose([{ section: "trauma", kind: "added", title: "Crown doubt", text: "She no longer relies on the crown.", basis: "her love of crowns" }]);
    expect(e.kind).toBe("added");
    expect(e.quote).toBeUndefined();
    expect(e.basis).toBe("her love of crowns");
  });
});

describe("an update of a block with the same title", () => {
  const seed = () => {
    const g = put({ op: "add", section: "trauma", kind: "added", title: "Void Terror", text: "She fears the void.", scope: "story", chatId: "c1" });
    return g.growth.entries[0];
  };
  const propose = (writes: Json[]) => {
    // the hand button's path: the model's blocks become proposals
    results.growth_update = { text: JSON.stringify({ blocks: writes }) };
    return call("POST", "/agents/growth/update", { cardId: "aria", chatId: "c1" }).json as Json;
  };

  it("is proposed as its revision, and accepting it leaves one block", () => {
    const first = seed();
    const out = propose([{ section: "trauma", kind: "changed", title: "void terror", text: "She fears Kael's power.", basis: "trusts her crown" }]);
    const proposal = out.growth.entries.find((e: Json) => e.state === "proposed");
    expect(proposal.revises).toBe(first.id);
    const after = put({ op: "accept", id: proposal.id });
    expect(after.growth.entries).toHaveLength(1);
    expect(after.growth.entries[0]).toMatchObject({ id: first.id, kind: "changed", text: "She fears Kael's power.", quote: "She trusts her crown to protect her.", prev: ["She fears the void."] });
  });
  it("does not merge two blocks that replace different sentences", () => {
    put({ op: "add", section: "trauma", kind: "changed", title: "The crown", text: "The crown protects nothing.", basis: "trusts her crown", scope: "story", chatId: "c1" });
    const out = propose([{ section: "trauma", kind: "changed", title: "The dark", text: "She dreads the dark.", basis: "never feared the dark" }]);
    expect(out.growth.entries.find((e: Json) => e.state === "proposed").revises).toBeUndefined();
  });
});
