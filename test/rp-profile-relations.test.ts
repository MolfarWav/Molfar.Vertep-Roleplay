/**
 * The Relations tab's "Suggest" (plugins/profile/plugin.js, POST /profile/relations, #615 step 2): the two-phase route, the draft it
 * files, and how a model reply is kept to the listed people and the known words. Nothing here writes a card.
 */
import { describe, expect, it } from "bun:test";
import { cleanRelations, handleRoute, mergeRelations, relLore, relPeople, relSkip } from "../plugins/profile/plugin.js";

function memHost(files: Record<string, string> = {}) {
  const results: Record<string, unknown> = {};
  const requests: { key: string; spec: Record<string, any> }[] = [];
  const host = {
    fs: {
      read: (p: string) => {
        if (!(p in files)) throw new Error("ENOENT " + p);
        return files[p]!;
      },
      write: (p: string, s: string) => { files[p] = s; },
      remove: (p: string) => { delete files[p]; },
    },
    llm: { request: (key: string, spec: Record<string, any>) => { requests.push({ key, spec }); }, results },
  };
  return { host, files, results, requests };
}

const card = {
  spec: "chara_card_v2",
  name: "University",
  description: "Mira and Dara are rivals since the entrance exams. Old friends Tomas and Ilya share a flat. Prof. Venn teaches them all.",
  personality: "A busy campus.",
};
const PEOPLE = ["Mira", "Dara", "Tomas", "Ilya", "Prof. Venn"];
const reply = (o: unknown) => ({ text: JSON.stringify(o), model: "c/m" });
const post = (m: ReturnType<typeof memHost>, body: Record<string, unknown>) =>
  handleRoute({ method: "POST", path: "/profile/relations", query: {}, body: { characterId: "uni", ...body } }, m.host) as { __llmPending?: boolean; status?: number; json: Record<string, any> };

describe("cleanRelations: a model reply kept to the listed people", () => {
  it("keeps listed names (case ignored, spelled as listed), words for closeness and feeling, ties and the reason", () => {
    const out = cleanRelations(
      reply({ pairs: [{ from: "mira", to: "DARA", rung: "Acquaintance", feel: "cold", ties: ["rival"], role: "rival", why: "rivals since the exams" }] }),
      PEOPLE,
      [],
    ) as { pairs: Record<string, any>[] };
    expect(out.pairs).toEqual([{ from: "Mira", to: "Dara", rung: 2, feel: -40, ties: [{ type: "rival" }], why: "rivals since the exams" }]);
  });

  it("drops a pair that names someone not listed, the user, or the same person twice", () => {
    const out = cleanRelations(
      reply({ pairs: [
        { from: "Mira", to: "Stranger", rung: "friend" },
        { from: "{{user}}", to: "Mira", rung: "friend" },
        { from: "Mira", to: "Mira", rung: "friend" },
        { from: "Tomas", to: "Ilya", rung: "friend" },
      ] }),
      PEOPLE,
      [],
    ) as { pairs: { from: string; to: string }[] };
    expect(out.pairs.map((p) => `${p.from}>${p.to}`)).toEqual(["Tomas>Ilya"]);
  });

  it("holds a cold pair under acquaintance and lifts a feeling a close rung cannot have, and says so", () => {
    const out = cleanRelations(
      reply({ pairs: [
        { from: "Mira", to: "Dara", rung: "close", feel: "cold" },
        { from: "Tomas", to: "Ilya", rung: "close", feel: 20 },
        { from: "Ilya", to: "Tomas", rung: "friend" },
      ] }),
      PEOPLE,
      [],
    ) as { pairs: Record<string, any>[] };
    expect(out.pairs[0]).toMatchObject({ rung: 2, feel: -40, clamp: "cold" });
    expect(out.pairs[1]).toMatchObject({ rung: 5, feel: 55, clamp: "floor" });
    expect(out.pairs[2]).toMatchObject({ rung: 4, feel: 35 });
    expect(out.pairs[2]!.clamp).toBeUndefined();
  });

  it("never proposes a direction the card already states, and keeps the first of a repeated one", () => {
    const out = cleanRelations(
      reply({ pairs: [
        { from: "Mira", to: "Dara", rung: "slight" },
        { from: "Mira", to: "Dara", rung: "friend" },
        { from: "Dara", to: "Mira", rung: "slight" },
      ] }),
      PEOPLE,
      [{ from: "dara", to: "MIRA" }],
    ) as { pairs: Record<string, any>[] };
    expect(out.pairs).toHaveLength(1);
    expect(out.pairs[0]).toMatchObject({ from: "Mira", to: "Dara", rung: 1 });
  });

  it("drops unknown tie types, keeps `other` only with a label, strips markup and control characters from text", () => {
    const out = cleanRelations(
      reply({ pairs: [{ from: "Mira", to: "Prof. Venn", ties: ["subordinate", "nemesis", { type: "other", label: "mentor" }, { type: "other" }], role: "<b>pupil</b>\n", why: "x\u0007y" }] }),
      PEOPLE,
      [],
    ) as { pairs: Record<string, any>[] };
    expect(out.pairs[0]!.ties).toEqual([{ type: "subordinate" }, { type: "other", label: "mentor" }]);
    expect(out.pairs[0]!.role).toBe("pupil");
    expect(out.pairs[0]!.why).toBe("x y");
  });

  it("a role that only repeats a tie is dropped, one that adds a word stays", () => {
    const out = cleanRelations(reply({ pairs: [{ from: "Mira", to: "Dara", ties: ["rival"], role: "Rival" }, { from: "Dara", to: "Mira", ties: ["rival"], role: "nemesis" }] }), PEOPLE, []) as { pairs: Record<string, any>[] };
    expect(out.pairs[0]!.role).toBeUndefined();
    expect(out.pairs[1]!.role).toBe("nemesis");
  });

  it("a pair with nothing in it is not a pair", () => {
    const out = cleanRelations(reply({ pairs: [{ from: "Mira", to: "Dara", rung: "unknown", feel: "so-so" }] }), PEOPLE, []) as { pairs: unknown[] };
    expect(out.pairs).toEqual([]);
  });

  it("names a failed call, a reply that is not JSON and one cut short", () => {
    expect(cleanRelations({ error: "429 rate limited" }, PEOPLE, [])).toEqual({ error: "429 rate limited" });
    expect((cleanRelations({ text: "sorry, I cannot" }, PEOPLE, []) as { error: string }).error).toContain("JSON");
    expect((cleanRelations({ text: '{"pairs":[{"from":"Mira"' }, PEOPLE, []) as { error: string }).error).toContain("cut off");
  });

  it("accepts a reply in a fence, with thinking left inline", () => {
    const text = '<think>{"x":1}</think>```json\n{"pairs":[{"from":"Tomas","to":"Ilya","rung":"friend"}]}\n```';
    expect((cleanRelations({ text }, PEOPLE, []) as { pairs: unknown[] }).pairs).toHaveLength(1);
  });
});

describe("what the app sends", () => {
  it("people: plain, no repeats, capped", () => {
    expect(relPeople(["Mira", " mira ", "<b>Dara</b>", "", 5, "Tomas"])).toEqual(["Mira", "Dara", "Tomas"]);
    expect(relPeople(Array.from({ length: 80 }, (_, i) => "P" + i))).toHaveLength(40);
    expect(relPeople("nope")).toEqual([]);
  });
  it("skip: pairs with both names", () => {
    expect(relSkip([{ from: "A", to: "B" }, { from: "A" }, "x", null])).toEqual([{ from: "A", to: "B" }]);
  });
  it("lore: titled entries with text, cut, and no more than the budget", () => {
    const lore = relLore([{ title: "Mira", content: "x".repeat(2000) }, { title: "", content: "no title" }, { title: "Dara", content: "short" }], 5000);
    expect(lore.map((e) => e.title)).toEqual(["Mira", "Dara"]);
    expect(lore[0]!.content.length).toBe(700);
    expect(relLore([{ title: "Mira", content: "y".repeat(600) }, { title: "Dara", content: "z".repeat(600) }], 700)).toHaveLength(1);
  });
});

describe("mergeRelations: the parts of a long card", () => {
  it("a direction an earlier part gave stays; a new one is added; notes join", () => {
    const merged = mergeRelations(
      { pairs: [{ from: "Mira", to: "Dara", rung: 2 }], note: "a" },
      { pairs: [{ from: "Mira", to: "Dara", rung: 5 }, { from: "Tomas", to: "Ilya", rung: 4 }], note: "b", model: "c/m" },
    ) as { pairs: Record<string, any>[]; note: string; model: string };
    expect(merged.pairs.map((p) => `${p.from}>${p.to}:${p.rung}`)).toEqual(["Mira>Dara:2", "Tomas>Ilya:4"]);
    expect(merged.note).toBe("a b");
    expect(merged.model).toBe("c/m");
  });
});

describe("POST /profile/relations", () => {
  const files = () => ({ "characters/uni/card.json": JSON.stringify(card), "settings.json": JSON.stringify({ model: "c/m" }) });

  it("asks the model once with the people, the card and the lore, then files the draft and leaves the card alone", () => {
    const m = memHost(files());
    const body = { people: PEOPLE, lore: [{ title: "Prof. Venn", content: "Strict, fair." }], skip: [{ from: "Tomas", to: "Ilya" }] };
    const first = post(m, body);
    expect(first.__llmPending).toBe(true);
    expect(m.requests[0]!.key).toBe("relations");
    expect(m.requests[0]!.spec.model).toBe("c/m");
    const sent = m.requests[0]!.spec.messages[0].content as string;
    expect(sent).toContain("- Prof. Venn");
    expect(sent).toContain("rivals since the entrance exams");
    expect(sent).toContain("Prof. Venn: Strict, fair.");
    expect(sent).toContain("Tomas -> Ilya");
    m.results.relations = reply({ pairs: [{ from: "Mira", to: "Dara", rung: "acquaintance", feel: "cold", ties: ["rival"] }, { from: "Tomas", to: "Ilya", rung: "friend" }], note: "ok" });
    const second = post(m, body);
    expect(second.json.ok).toBe(true);
    const saved = JSON.parse(m.files["profile-drafts/relations-uni.json"]!);
    expect(saved.kind).toBe("relations");
    expect(saved.pairs).toEqual([{ from: "Mira", to: "Dara", rung: 2, feel: -40, ties: [{ type: "rival" }] }]);
    expect(saved.note).toBe("ok");
    expect(JSON.parse(m.files["characters/uni/card.json"]!)).toEqual(card);
    const got = handleRoute({ method: "GET", path: "/profile/relations-draft", query: { characterId: "uni" } }, m.host) as { json: { draft: { pairs: unknown[] } } };
    expect(got.json.draft.pairs).toHaveLength(1);
    handleRoute({ method: "DELETE", path: "/profile/relations-draft", query: { characterId: "uni" } }, m.host);
    expect(m.files["profile-drafts/relations-uni.json"]).toBeUndefined();
  });

  it("the Structure it draft of the same card is a different file", () => {
    const m = memHost({ ...files(), "profile-drafts/uni.json": JSON.stringify({ v: 1, at: 1, profile: { identity: { first: "Mira" } } }) });
    m.results.relations = reply({ pairs: [{ from: "Mira", to: "Dara", rung: "slight" }] });
    post(m, { people: PEOPLE });
    expect(JSON.parse(m.files["profile-drafts/uni.json"]!).profile).toEqual({ identity: { first: "Mira" } });
    expect(m.files["profile-drafts/relations-uni.json"]).toBeDefined();
  });

  it("no pair found: nothing is filed, and the reply says so", () => {
    const m = memHost({ ...files(), "profile-drafts/relations-uni.json": JSON.stringify({ pairs: [{ from: "A", to: "B" }] }) });
    m.results.relations = reply({ pairs: [], note: "the card names no relation" });
    const out = post(m, { people: PEOPLE });
    expect(out.json).toMatchObject({ ok: true, draft: null, note: "the card names no relation" });
    expect(m.files["profile-drafts/relations-uni.json"]).toBeUndefined();
  });

  it("a failed call files nothing", () => {
    const m = memHost(files());
    m.results.relations = { error: "429 rate limited" };
    expect(post(m, { people: PEOPLE }).json).toEqual({ ok: false, error: "429 rate limited" });
    expect(m.files["profile-drafts/relations-uni.json"]).toBeUndefined();
  });

  it("refuses a bad id, a missing card, a persona, fewer than two people and an empty card", () => {
    const m = memHost({ ...files(), "characters/e/card.json": JSON.stringify({ name: "E", description: "", personality: "" }) });
    const call = (body: Record<string, unknown>) => (handleRoute({ method: "POST", path: "/profile/relations", query: {}, body }, m.host) as { status: number }).status;
    expect(call({ characterId: "../x", people: PEOPLE })).toBe(400);
    expect(call({ characterId: "nope", people: PEOPLE })).toBe(404);
    expect(call({ personaId: "p1", people: PEOPLE })).toBe(404);
    expect(call({ characterId: "uni", people: ["Mira"] })).toBe(400);
    expect(call({ characterId: "e", people: PEOPLE })).toBe(400);
    expect(m.requests).toEqual([]);
  });

  it("an empty card is still read when the lorebook has entries about the people", () => {
    const m = memHost({ "characters/e/card.json": JSON.stringify({ name: "E", description: "", personality: "" }) });
    const out = handleRoute({ method: "POST", path: "/profile/relations", query: {}, body: { characterId: "e", people: PEOPLE, lore: [{ title: "Mira", content: "Dara's rival." }] } }, m.host) as { __llmPending?: boolean };
    expect(out.__llmPending).toBe(true);
  });

  it("reads a long card in parts, one request each, and merges them into one draft", () => {
    const long = { ...card, description: "Mira and Dara are rivals.\n\n" + "Filler about the campus. ".repeat(400) + "\n\nTomas and Ilya are old friends.", personality: "" };
    const m = memHost({ "characters/uni/card.json": JSON.stringify(long) });
    const body = (part: number) => ({ people: PEOPLE, limits: { inputChars: 3000, outputTokens: 2000 }, part });
    expect(post(m, body(0)).__llmPending).toBe(true);
    m.results.relations = reply({ pairs: [{ from: "Mira", to: "Dara", rung: "acquaintance", feel: "cold" }] });
    const first = post(m, body(0)).json;
    expect(first.done).toBe(false);
    expect(first.parts).toBeGreaterThan(1);
    expect(handleRoute({ method: "GET", path: "/profile/relations-draft", query: { characterId: "uni" } }, m.host)).toMatchObject({ json: { draft: null } });
    delete m.results.relations;
    const last = first.parts - 1;
    for (let part = 1; part <= last; part++) {
      expect(post(m, body(part)).__llmPending).toBe(true);
      m.results.relations = reply({ pairs: part === last ? [{ from: "Tomas", to: "Ilya", rung: "friend" }] : [] });
      const r = post(m, body(part)).json;
      delete m.results.relations;
      if (part === last) {
        expect(r.done).toBe(true);
        expect(r.draft.pairs.map((p: { from: string }) => p.from)).toEqual(["Mira", "Tomas"]);
        expect(r.draft.partial).toBeUndefined();
      }
    }
  });
});
