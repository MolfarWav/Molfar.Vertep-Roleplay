/**
 * Growth review (roadmap P2): what the portrait may hold, and how a proposal is judged. Passing emotion belongs to the
 * Dashboard, events and disclosures to story memory (Litopys), only a lasting change of the character to a Growth block;
 * a character who only recognises a trait they already had changes their Cognition and nothing else. Every test plays the
 * model with a fixed answer, so what is checked is the code around it: the section, the character, the story, the switch,
 * the quote, the cut, the revision, the room, and what stays in the prompt once the card's own text has been cleaned up.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compileProfile, type Profile } from "../src/lib/profile";

const plugin = (await import(new URL("../plugins/agents/plugin.js", import.meta.url).href)) as typeof import("../plugins/agents/plugin.js");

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
  plugin.handleRoute({ method, path: p, query: query ?? {}, body } as never, host() as never) as { status?: number; json?: Json };
const put = (body: Json) => call("PUT", "/agents/growth", { cardId: "aria", forChat: "c1", ...body });
const view = () => call("GET", "/agents/growth", undefined, { cardId: "aria", chatId: "c1" }).json as Json;
const write = (rel: string, value: unknown) => host().fs.write(rel, typeof value === "string" ? value : JSON.stringify(value));
const disk = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const growthOf = () => disk("characters/aria/growth.json");

/** Plays the engine for the hand button: the first pass asks the model, the second reads `answer`. */
function update(answer: Json = { text: "{}" }, chatId = "c1") {
  const body = { cardId: "aria", chatId };
  results = {};
  requests = [];
  const first = plugin.handleRoute({ method: "POST", path: "/agents/growth/update", query: {}, body, stash: {} } as never, host() as never) as { json?: Json; __llmPending?: boolean; stash?: Json };
  const asked = requests;
  results = { growth_update: answer };
  const done = plugin.handleRoute({ method: "POST", path: "/agents/growth/update", query: {}, body, stash: first.stash } as never, host() as never) as { json?: Json; status?: number };
  return { asked, done };
}
const blocks = (...b: Json[]) => ({ text: JSON.stringify({ blocks: b }) });
const reply = (system: string) =>
  plugin.llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "system", content: system }, { role: "user", content: "Go on." }] }, turn: { op: "continue" } } as never, host() as never) as Json | null;

/** A card the way the Profile tab compiles it: a retired field (Habits) and a Cognition field both in Personality. */
const profile = (over: Json = {}): Profile => ({
  v: 2,
  identity: { name: "Aria" },
  lists: { traits: ["proud"], flaws: ["stubborn"] },
  cognition: { selfPerception: "Believes she is a hard, unfeeling person.", blindSpots: "Does not see how often she helps." },
  behaviors: { speech: "Clipped and formal.", habits: "Paces the walls at night." },
  ...over,
} as unknown as Profile);
const setCard = (p: Profile) => { const c = compileProfile(p); write("characters/aria/card.json", { name: "Aria", description: c.description, personality: c.personality }); return c.personality; };

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "growth-review-"));
  requests = [];
  results = {};
  write("chats/c1.meta.json", { id: "c1", title: "Night in the keep", characterId: "aria" });
  write("chats/c1.jsonl", [["user", "I tell her I saw her feed the stray dogs."], ["char", "She stiffens. 'Nobody was meant to see that.'"]].map(([role, text], i) => JSON.stringify({ id: "m" + i, role, text, swipe: 0 })).join("\n") + "\n");
});
afterEach(() => { try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* watcher races */ } });

describe("Cognition is a section of the portrait", () => {
  it("the routes list it right after Personality, and the prompt writes it in that place", () => {
    setCard(profile());
    const sections = view().sections as string[];
    expect(sections.indexOf("cognition")).toBe(sections.indexOf("personality") + 1);
    put({ op: "add", section: "cognition", text: "Knows she is kind, and says so only to the dogs." });
    put({ op: "add", section: "personality", text: "Warmer with the staff." });
    const part = (reply("Aria is proud.") as Json).messages[0].content as string;
    expect(part).toContain("## Personality (now)\nWarmer with the staff.\n\n## Cognition (now)\nKnows she is kind");
  });

  it("a model's block about how she sees herself is filed under Cognition, not 'other'", () => {
    setCard(profile());
    const r = update(blocks({ section: "cognition", kind: "changed", text: "Aria admits to herself that she is kind, and no longer calls it weakness.", basis: "Believes she is a hard, unfeeling person." }));
    expect(r.done.json!.added).toBe(1);
    expect(growthOf().entries[0]).toMatchObject({ section: "cognition", kind: "changed", state: "proposed" });
  });
});

describe("recognising a trait she already had changes self-perception alone", () => {
  it("the proposal sits beside the accepted Personality block, revises nothing and leaves it as it was", () => {
    setCard(profile());
    put({ op: "add", section: "personality", text: "Guarded, proud, quick to cut a conversation short." });
    const r = update(blocks({ section: "cognition", kind: "changed", text: "She now sees that she helps people, and hides it on purpose.", basis: "Believes she is a hard, unfeeling person." }));
    expect(r.done.json!.added).toBe(1);
    const proposal = growthOf().entries.find((e: Json) => e.state === "proposed");
    expect(proposal.revises).toBeUndefined();
    const after = put({ op: "accept", id: proposal.id }).json as Json;
    expect(after.growth.entries).toHaveLength(2);
    expect(after.growth.entries.find((e: Json) => e.section === "personality").text).toBe("Guarded, proud, quick to cut a conversation short.");
    const part = (reply("x") as Json).messages[0].content as string;
    expect(part).toContain("## Personality (now)\nGuarded, proud");
    expect(part).toContain("## Cognition (now)\nShe now sees that she helps people");
  });

  it("the question tells the model so, and tells it where passing moods and disclosures go instead", () => {
    setCard(profile());
    const prompt = update(blocks()).asked[0][1].messages[0].content as string;
    expect(prompt).toContain("cognition");
    expect(prompt).toMatch(/mood of one scene[^.]*Dashboard/i);
    expect(prompt).toMatch(/happened, was said or came out[^.]*story memory/i);
    expect(prompt).toMatch(/learns? something about \{?\{?[^.]*changes what that other person knows/i);
    expect(prompt).toMatch(/already[^.]*section cognition/i);
  });
});

describe("a rejected change", () => {
  it("leaves the card, the accepted blocks and the prompt as they were, and the next block gets a new id", () => {
    setCard(profile());
    put({ op: "add", section: "goals", text: "Wants to leave the guild." });
    const before = disk("characters/aria/card.json");
    update(blocks({ section: "personality", kind: "changed", text: "Aria is now openly affectionate.", basis: "" }));
    const proposal = growthOf().entries.find((e: Json) => e.state === "proposed");
    expect(JSON.stringify((reply("x") as Json).messages)).not.toContain("openly affectionate");
    put({ op: "delete", id: proposal.id });
    expect(growthOf().entries.map((e: Json) => e.text)).toEqual(["Wants to leave the guild."]);
    expect(disk("characters/aria/card.json")).toEqual(before);
    expect(JSON.stringify((reply("x") as Json).messages)).not.toContain("openly affectionate");
    update(blocks({ section: "goals", kind: "added", title: "Escape", text: "Plans to ride out at dawn.", basis: "" }));
    expect(growthOf().entries.at(-1).id).not.toBe(proposal.id);
  });
});

describe("a dismissed proposal is not offered again", () => {
  const dismissed = (text = "Aria is now openly affectionate.", chat = "c1") => {
    update(blocks({ section: "personality", kind: "changed", text, basis: "" }), chat);
    const id = growthOf().entries.find((e: Json) => e.state === "proposed").id;
    put({ op: "delete", id });
    return id;
  };

  it("is remembered: the next question lists it, and the same text (any case or spacing) is refused", () => {
    setCard(profile());
    dismissed();
    expect(growthOf().declined).toHaveLength(1);
    expect(growthOf().declined[0]).toMatchObject({ text: "Aria is now openly affectionate.", section: "personality", scope: "story", from: { chatId: "c1" } });
    const r = update(blocks({ section: "personality", kind: "changed", text: "aria  is NOW openly affectionate.", basis: "" }));
    expect(r.asked[0][1].messages[0].content).toContain("DECLINED these proposals");
    expect(r.asked[0][1].messages[0].content).toContain("[personality] Aria is now openly affectionate.");
    expect(r.done.json!.added).toBe(0);
    expect((r.done.json!.refused as string[]).join(" ")).toContain("declined before");
    expect(growthOf().entries).toHaveLength(0);
  });

  it("holds in that story only: another story of the card is not told, and may propose it", () => {
    setCard(profile());
    dismissed();
    write("chats/c2.meta.json", { id: "c2", title: "Another night", characterId: "aria" });
    write("chats/c2.jsonl", JSON.stringify({ id: "m0", role: "user", text: "Hello again.", swipe: 0 }) + "\n");
    const r = update(blocks({ section: "personality", kind: "changed", text: "Aria is now openly affectionate.", basis: "" }), "c2");
    expect(r.asked[0][1].messages[0].content).not.toContain("DECLINED");
    expect(r.done.json!.added).toBe(1);
  });

  it("a block the user had accepted and later removes is not a decline; the list keeps the newest 20", () => {
    setCard(profile());
    put({ op: "add", section: "goals", text: "Wants to leave the guild." });
    put({ op: "delete", id: "g1" });
    expect(growthOf().declined).toEqual([]);
    dismissed();
    expect(growthOf().declined).toHaveLength(1);
    for (let i = 0; i < 25; i++) dismissed("Aria changed in way number " + i + ".");
    const d = growthOf().declined;
    expect(d).toHaveLength(20);
    expect(d.at(-1).text).toBe("Aria changed in way number 24.");
  });

  it("a file written before the list existed reads as an empty one", () => {
    setCard(profile());
    write("characters/aria/growth.json", { v: 3, next: 2, entries: [{ id: "g1", section: "goals", kind: "changed", text: "Wants out.", state: "accepted", on: true, at: 1, origin: "user" }], inject: { enabled: true, maxTokens: 1500 } });
    expect(view().growth.declined ?? []).toEqual([]);
    expect(update(blocks()).asked[0][1].messages[0].content).not.toContain("DECLINED");
  });
});

describe("a revelation that only changes what another person knows", () => {
  it("makes no block: an answer with nothing lasting writes no file, and the Litopys facts are not touched", () => {
    setCard(profile());
    write("litopys/chats/c1.json", { v: 2, facts: [{ id: "f1", text: "Taras saw Aria feed the stray dogs.", kind: "event", knownBy: ["Taras", "Aria"] }] });
    const factsBefore = fs.readFileSync(path.join(root, "litopys/chats/c1.json"), "utf8");
    const r = update(blocks());
    expect(r.done.json!.added).toBe(0);
    expect(fs.existsSync(path.join(root, "characters/aria/growth.json"))).toBe(false);
    expect(fs.readFileSync(path.join(root, "litopys/chats/c1.json"), "utf8")).toBe(factsBefore);
  });
});

describe("a block whose revised text is switched off", () => {
  it("is not a revision of it: the user's switch is kept, and the new text is a block of its own", () => {
    setCard(profile());
    put({ op: "add", section: "personality", text: "Cold and proud." });
    put({ op: "on", id: "g1", on: false });
    const g = growthOf();
    g.entries[0].from = { chatId: "c1", title: "Night in the keep", at: 1 };
    g.entries[0].scope = "story";
    write("characters/aria/growth.json", g);
    update(blocks({ section: "personality", kind: "changed", text: "Warm in private.", basis: "" }));
    const proposal = growthOf().entries.find((e: Json) => e.state === "proposed");
    expect(proposal.revises).toBeUndefined();
    const after = put({ op: "accept", id: proposal.id }).json as Json;
    expect(after.growth.entries).toHaveLength(2);
    expect(after.growth.entries[0]).toMatchObject({ text: "Cold and proud.", on: false });
    expect((reply("x") as Json).messages[0].content).toContain("Warm in private.");
  });
});

describe("citations after the card's own text was cleaned up", () => {
  it("a quote from a retired field still cuts while the field is filled, and goes stale without harm once it is moved elsewhere", () => {
    const text = setCard(profile());
    expect(text).toContain("Habits: Paces the walls at night.");
    update(blocks({ section: "behaviors", kind: "changed", text: "She no longer paces; she sleeps through the night.", basis: "Paces the walls at night" }));
    const id = growthOf().entries[0].id;
    expect(growthOf().entries[0].quote).toBe("Habits: Paces the walls at night.");
    put({ op: "accept", id });
    expect(view().cites[id]).toBeDefined();
    const cut = (reply(text) as Json).messages[0].content as string;
    expect(cut).not.toContain("Paces the walls");
    expect(cut).toContain("Speech: Clipped and formal.");

    // the cleanup: Habits is retired for good, its fact now lives in Background
    const cleaned = setCard(profile({ behaviors: { speech: "Clipped and formal." }, background: { notes: "Used to pace the walls at night." } }));
    expect(cleaned).not.toContain("Habits:");
    const now = view();
    expect(now.cites[id]).toBeUndefined();
    expect(now.growth.entries[0].quote).toBe("Habits: Paces the walls at night.");
    const out = reply(cleaned) as Json;
    expect(out.messages[0].content).toContain("Speech: Clipped and formal.");
    expect(out.messages[0].content).toContain("She no longer paces");
  });

  it("a quote from a Cognition line is found as a whole line and cut the same way", () => {
    const text = setCard(profile());
    update(blocks({ section: "cognition", kind: "changed", text: "She knows now that she is kind.", basis: "Believes she is a hard, unfeeling person" }));
    const id = growthOf().entries[0].id;
    expect(growthOf().entries[0].quote).toBe("Self-perception: Believes she is a hard, unfeeling person.");
    put({ op: "accept", id });
    const out = (reply(text) as Json).messages[0].content as string;
    expect(out).not.toContain("hard, unfeeling");
    expect(out).toContain("Blind spots: Does not see how often she helps.");
  });
});

describe("what the user is told about a skipped proposal", () => {
  it("the hand button says why a block was left out, each time", () => {
    setCard(profile());
    put({ op: "add", section: "goals", text: "Wants to leave the guild." });
    const r = update(blocks({ section: "goals", kind: "changed", text: "wants to leave the guild.", basis: "" }));
    expect(r.done.json!.added).toBe(0);
    expect((r.done.json!.refused as string[]).join(" ")).toContain("already there");
  });
});
