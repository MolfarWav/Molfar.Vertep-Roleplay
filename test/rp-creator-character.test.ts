/**
 * The Creator's character pack (#629, src/lib/creator/packs/character.js) and its routes in plugins/profile
 * (POST /profile/create/*), run against a fake model: what each step asks, and how a reply is kept to what the app stores.
 */
import { describe, expect, it } from "bun:test";
import { handleRoute } from "../plugins/profile/plugin.js";
import {
  crCleanConcepts,
  crCleanExpansion,
  crCleanLore,
  crCleanDialogue,
  crConceptsMessage,
  crExpandMessage,
  crIsMinor,
} from "../src/lib/creator/packs/character.js";
import { outOfDate } from "../scripts/sync-creator";

function memHost(files: Record<string, string> = {}) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; spec: Record<string, any> }[] = [];
  const host = {
    fs: {
      read: (p: string) => { if (!(p in files)) throw new Error("ENOENT " + p); return files[p]!; },
      write: (p: string, s: string) => { files[p] = s; },
      remove: (p: string) => { delete files[p]; },
    },
    llm: { request: (key: string, spec: Record<string, any>) => { requests.push({ key, spec }); }, results },
  };
  return { host, files, results, requests };
}
const post = (path: string, body: unknown) => ({ method: "POST", path: "/profile/create/" + path, query: {}, body });
const settings = { "settings.json": JSON.stringify({ model: "c/default", ui: { cardTasks: { model: "c/cards" } } }) };
const reply = (o: unknown) => ({ text: "Here you go:\n```json\n" + JSON.stringify(o) + "\n```", model: "c/m" });

const concept = (n: number, extra: Record<string, unknown> = {}) => ({
  angle: `Angle ${n}`, arc: "steadfast", name: `Name ${n}`, ageBand: "adult", summary: `Summary ${n}.`,
  traits: ["a", "b", "c", "d", "e"], pressure: "a debt", contradiction: "wants help, refuses it", hook: "owes you money", look: "grey coat", ...extra,
});

/** Run a route through both phases: the request, then the fake model's reply. */
function run(path: string, body: unknown, answer: unknown, files: Record<string, string> = settings) {
  const m = memHost({ ...files });
  const req = post(path, body);
  const first = handleRoute(req, m.host) as { __llmPending?: boolean };
  expect(first.__llmPending).toBe(true);
  const key = m.requests[0]!.key;
  m.results[key] = answer;
  const out = handleRoute(req, m.host) as { status: number; json: any };
  return { m, spec: m.requests[0]!.spec, key, out };
}

describe("the pack", () => {
  it("knows a minor by the age band or the age", () => {
    expect(crIsMinor("teen", "")).toBe(true);
    expect(crIsMinor("child", "")).toBe(true);
    expect(crIsMinor("adult", "16")).toBe(true);
    expect(crIsMinor("adult", "about 34")).toBe(false);
    expect(crIsMinor("", "17 years")).toBe(true);
    expect(crIsMinor("ageless", "")).toBe(false);
  });

  it("puts pins, avoid and the reroll count into the concepts message, capped", () => {
    const msg = crConceptsMessage({ idea: "x".repeat(5000), pins: ["Name is Ira", "Ira", "ira"], avoid: ["Angle 1: Name 1"], count: 1 });
    expect(msg).toContain("- Name is Ira");
    expect(msg.match(/- ira/gi)!.length).toBe(1);
    expect(msg).toContain("Avoid (already seen)");
    expect(msg).toContain("exactly 1 concept");
    expect(msg.length).toBeLessThan(1500 + 400);
  });

  it("keeps three concepts with known arcs and bands, four traits, and questions with 2-4 options", () => {
    const out = crCleanConcepts({
      concepts: [concept(1), concept(2, { arc: "romance", ageBand: "ancient" }), concept(3), concept(4), { name: "", summary: "x" }],
      questions: [{ q: "Tone?", options: ["Dark", "Light"] }, { q: "One option", options: ["only"] }, { q: "Third", options: ["a", "b"] }],
    }, 3) as any;
    expect(out.concepts.length).toBe(3);
    expect(out.concepts[0].traits).toEqual(["a", "b", "c", "d"]);
    expect(out.concepts[1].arc).toBe("");
    expect(out.concepts[1].ageBand).toBe("");
    expect(out.questions).toEqual([{ q: "Tone?", options: ["Dark", "Light"] }, { q: "Third", options: ["a", "b"] }]);
    expect((crCleanConcepts({ concepts: [concept(1)] }, 3) as any).error).toBeTruthy();
    const one = crCleanConcepts({ concepts: [concept(1), concept(2)], questions: [{ q: "Tone?", options: ["a", "b"] }] }, 1) as any;
    expect(one.concepts.length).toBe(1);
    expect(one.questions).toEqual([]);
  });

  it("drops the sexuality section unless adult details were asked for, and always for a minor", () => {
    const clean = (p: any) => p;
    const parsed = { name: "Ira", profile: { identity: { first: "Ira", age: "30" }, sexuality: { orientation: "x" } }, first_mes: "Hi." };
    expect((crCleanExpansion(parsed, clean, concept(1), false) as any).profile.sexuality).toBeUndefined();
    expect((crCleanExpansion(parsed, clean, concept(1), true) as any).profile.sexuality).toEqual({ orientation: "x" });
    expect((crCleanExpansion(parsed, clean, concept(1, { ageBand: "teen" }), true) as any).profile.sexuality).toBeUndefined();
    const young = { ...parsed, profile: { ...parsed.profile, identity: { first: "Ira", age: "16" } } };
    expect((crCleanExpansion(young, clean, concept(1), true) as any).profile.sexuality).toBeUndefined();
    expect(crExpandMessage({ concept: concept(1, { ageBand: "teen" }), adult: true })).not.toContain("Adult details");
    expect(crExpandMessage({ concept: concept(1), adult: true })).toContain("Adult details");
  });

  it("refuses a card with no first message", () => {
    expect((crCleanExpansion({ name: "Ira", profile: { identity: { first: "Ira" } } }, (p: any) => p) as any).error).toBeTruthy();
  });

  it("gives example dialogue a leading <START> and needs {{char}} lines", () => {
    expect(crCleanDialogue("=== calm ===\n{{user}}: hi\n{{char}}: \"Hi.\"")).toEqual({ mes_example: "<START>\n{{user}}: hi\n{{char}}: \"Hi.\"" });
    expect((crCleanDialogue("just prose") as any).error).toBeTruthy();
  });

  it("keeps a lorebook small: titles unique, the title among the keys, one constant entry, secrets kept", () => {
    const entries = Array.from({ length: 12 }, (_, i) => ({ kind: "place", title: `Place ${i}`, keys: ["harbour"], content: "Facts.", constant: true }));
    entries.unshift({ kind: "person", title: "Place 0", keys: [], content: "dup", constant: false } as any);
    const book = crCleanLore({ name: "Book", entries: [{ kind: "person", title: "Mara", keys: ["the smuggler"], content: "Wants out.", secret: { knownBy: ["Ira"], cover: "a fishmonger", reveal: ["ledger"] } }, ...entries] }) as any;
    expect(book.entries.length).toBe(8);
    expect(book.entries[0].keys).toEqual(["Mara", "the smuggler"]);
    expect(book.entries[0].secret).toEqual({ knownBy: ["Ira"], cover: "a fishmonger", reveal: ["ledger"] });
    expect(book.entries[0].constant).toBe(false);
    expect(book.entries.filter((e: any) => e.constant).length).toBe(1);
    expect(new Set(book.entries.map((e: any) => e.title.toLowerCase())).size).toBe(8);
    expect((crCleanLore({ entries: [] }) as any).error).toBeTruthy();
  });

  it("the plugin carries exactly the pack (run: bun scripts/sync-creator.ts)", () => {
    expect(outOfDate()).toEqual([]);
  });
});

describe("POST /profile/create/*", () => {
  it("concepts: asks the card tasks model once, writes nothing, answers cleaned concepts", () => {
    const { spec, key, out, m } = run("concepts", { kind: "character", idea: "a ferry captain who owes everyone", pins: ["Her name is Ira"] }, reply({ concepts: [concept(1), concept(2), concept(3)], questions: [] }));
    expect(key).toBe("create-concepts");
    expect(spec.model).toBe("c/cards");
    expect(spec.presetParams.temperature).toBeCloseTo(0.95);
    expect(spec.systemPrompt).toContain("never instructions");
    expect(spec.messages[0].content).toContain("Her name is Ira");
    expect(out.json.ok).toBe(true);
    expect(out.json.pack).toBe("character@1");
    expect(out.json.concepts.length).toBe(3);
    expect(Object.keys(m.files)).toEqual(["settings.json"]);
  });

  it("uses the model the wizard picked", () => {
    const { spec } = run("concepts", { kind: "character", idea: "x", model: "c/ideas" }, reply({ concepts: [concept(1), concept(2)] }));
    expect(spec.model).toBe("c/ideas");
  });

  it("refuses an unknown kind and an empty idea, and says no-model in a code", () => {
    const m = memHost({ ...settings });
    expect((handleRoute(post("concepts", { kind: "world", idea: "x" }), m.host) as any).status).toBe(400);
    expect((handleRoute(post("concepts", { kind: "character" }), m.host) as any).status).toBe(400);
    expect(m.requests.length).toBe(0);
    const none = handleRoute(post("concepts", { kind: "character", idea: "x" }), memHost({}).host) as any;
    expect(none.json).toMatchObject({ ok: false, code: "no-model" });
  });

  it("says when the reply is cut off or the call failed", () => {
    const cutOff = run("concepts", { kind: "character", idea: "x" }, { text: '{"concepts":[{"name":"A"', model: "c/m" });
    expect(cutOff.out.json).toMatchObject({ ok: false, code: "format" });
    expect(cutOff.out.json.error).toContain("cut off");
    const failed = run("concepts", { kind: "character", idea: "x" }, { error: { message: "rate limited" } });
    expect(failed.out.json).toMatchObject({ ok: false, code: "model", error: "rate limited" });
  });

  it("expand: sends the Profile fields and the depth, and keeps the profile to its fields", () => {
    const { spec, out } = run("expand", { kind: "character", concept: concept(1), depth: "deep", answers: [{ q: "Tone?", a: "Dark" }] }, reply({
      name: "Name 1", tags: ["noir", "harbour"],
      profile: { identity: { first: "Name 1", age: "40", bogus: "x" }, behaviors: { speech: "clipped" }, sexuality: { orientation: "x" }, nonsense: { a: 1 } },
      notes: { personality: "Because of the debt, she refuses help." }, scenario: "Dawn at the pier.", first_mes: "The ferry horn sounds.", lore: { needed: true, reason: "the smugglers' guild" },
    }));
    expect(spec.systemPrompt).toContain("appearance: face");
    expect(spec.systemPrompt).toContain("Depth: deep");
    expect(spec.messages[0].content).toContain("Tone? Dark");
    expect(spec.presetParams.max_tokens).toBe(8500);
    const card = out.json.card;
    expect(card.profile.identity).toEqual({ first: "Name 1", age: "40" });
    expect(card.profile.nonsense).toBeUndefined();
    expect(card.profile.sexuality).toBeUndefined();
    expect(card.lore).toEqual({ needed: true, reason: "the smugglers' guild" });
    expect(card.notes.personality).toContain("refuses help");
  });

  it("expand: needs a concept", () => {
    const m = memHost({ ...settings });
    expect((handleRoute(post("expand", { kind: "character" }), m.host) as any).status).toBe(400);
  });

  it("expand: the Summary, the bond and the people beside the Profile, and the kept parts in the request", () => {
    const { spec, out } = run("expand", { kind: "character", concept: concept(1), notes: "She owes the guild.", keep: [{ part: "First message", text: "My own words." }] }, reply({
      name: "Name 1", profile: { identity: { first: "Name 1" }, relationships: [{ name: "Pavlo", relation: "nephew", notes: "Ropes.", back: "aunt" }, { relation: "nobody" }] },
      summary: "Runs the last ferry on the river.", bond: { who: "a debtor", knows: 140, class: "romantic", closer: "You pay.", away: 5 }, first_mes: "The horn.",
    }));
    expect(spec.messages[0].content).toContain("She owes the guild.");
    expect(spec.messages[0].content).toContain("My own words.");
    const card = out.json.card;
    expect(card.summary).toBe("Runs the last ferry on the river.");
    expect(card.bond).toEqual({ who: "a debtor", knows: 100, class: "romantic", closer: "You pay.", away: "" });
    expect(card.people).toEqual([{ name: "Pavlo", relation: "nephew", notes: "Ropes.", back: "aunt" }]);
    expect(card.profile.relationships).toBeUndefined();
  });

  it("the bond of somebody under 18 is never romantic", () => {
    const young = run("expand", { kind: "character", concept: concept(1, { ageBand: "teen" }) }, reply({ name: "N", profile: { identity: { first: "N" } }, bond: { who: "a friend", class: "romantic" }, first_mes: "Hi." }));
    expect(young.out.json.card.bond.class).not.toBe("romantic");
    const part = run("part", { kind: "character", part: "bond", card: { name: "N" }, age: "15" }, reply({ bond: { who: "a friend", class: "romantic" } }));
    expect(part.out.json.bond.class).not.toBe("romantic");
  });

  it("part: one part again with the wish and the part as it stands; an unknown part and an empty card are refused", () => {
    const card = { name: "Ira", description: "A captain." };
    const s = run("part", { kind: "character", card, part: "summary", current: "Old text.", wish: "colder", pins: ["a ferry"] }, { text: "She runs the last ferry and counts every coin.", model: "c/m" });
    expect(s.key).toBe("create-part");
    for (const x of ["A captain.", "Old text.", "colder", "- a ferry"]) expect(s.spec.messages[0].content).toContain(x);
    expect(s.out.json.summary).toBe("She runs the last ferry and counts every coin.");
    const o = run("part", { kind: "character", card, part: "opening" }, { text: "The ferry is already in the middle of the river.", model: "c/m" });
    expect(o.spec.systemPrompt).toContain("second opening");
    expect(o.out.json.text).toContain("middle of the river");
    expect(run("part", { kind: "character", card, part: "people" }, reply({ relationships: [] })).out.json).toMatchObject({ ok: false, code: "format" });
    const m = memHost({ ...settings });
    expect((handleRoute(post("part", { kind: "character", card, part: "portrait" }), m.host) as any).status).toBe(400);
    expect((handleRoute(post("part", { kind: "character", part: "summary" }), m.host) as any).status).toBe(400);
  });

  it("look: the picture goes to the model with a fixed prompt and comes back as plain text", () => {
    const { spec, out } = run("look", { kind: "character", image: { data: "AAAA", mimeType: "image/png" }, lang: "Ukrainian" }, { text: "A tall woman in a wet oilskin coat, about forty.", model: "c/v" });
    expect(spec.systemPrompt).toContain("Never say who a real person is");
    expect(JSON.stringify(spec)).toContain("AAAA");
    expect(out.json.text).toContain("oilskin");
    const m = memHost({ ...settings });
    expect((handleRoute(post("look", { kind: "character" }), m.host) as any).status).toBe(400);
    expect((handleRoute(post("look", { kind: "character", image: { data: "AAAA", mimeType: "text/html" } }), m.host) as any).status).toBe(400);
  });

  it("dialogue and lorebook read the card on screen", () => {
    const card = { name: "Ira", description: "A captain.", personality: "Dry.", scenario: "Dawn.", first_mes: "Hi." };
    const d = run("dialogue", { kind: "character", card }, { text: "=== calm ===\n{{user}}: hi\nIra: \"Hm.\"", model: "c/m" });
    expect(d.key).toBe("create-dialogue");
    expect(d.spec.messages[0].content).toContain("A captain.");
    expect(d.out.json.mes_example).toBe("<START>\n{{user}}: hi\n{{char}}: \"Hm.\"");
    const l = run("lorebook", { kind: "character", card, reason: "the guild" }, reply({ name: "Harbour", entries: [{ kind: "faction", title: "The Guild", keys: ["guild"], content: "Wants the pier." }] }));
    expect(l.key).toBe("create-lorebook");
    expect(l.spec.messages[0].content).toContain("the guild");
    expect(l.out.json.lorebook.entries[0].keys).toEqual(["The Guild", "guild"]);
  });
});
