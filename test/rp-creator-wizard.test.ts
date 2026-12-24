/**
 * The running side of the New character wizard (#629): a result lands in the draft even when nobody watches, a stopped
 * or an older call changes nothing, moving between the steps asks for nothing, and saving twice writes one record.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { Character } from "../src/lib/types";

(globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const mem: Record<string, string> = {};
const had = globalThis.localStorage;
Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } } });
const { useCreator, creatorClosed, flushCreatorDraft } = await import("../src/lib/creator/wizard");
const { useApp } = await import("../src/lib/store");
const { DRAFT_KEY, editCard, toggleKept, cardFresh, conceptsFresh, pickedConcept, readDraftText } = await import("../src/lib/creator/draft");

const concept = (name: string) => ({ angle: "the debtor", arc: "erosion", name, ageBand: "adult", summary: `${name} runs a ferry.`, traits: [], pressure: "", contradiction: "", hook: "" });
const card = (name: string) => ({ name, tags: [], profile: { identity: { first: name } }, notes: { personality: "", description: "" }, scenario: "Dawn.", first_mes: "The horn.", lore: { needed: false, reason: "" } });

interface Sent { step: string; body: Record<string, unknown>; reply: (v: unknown) => void }
const realFetch = globalThis.fetch;
let sent: Sent[] = [];
const last = () => sent[sent.length - 1]!;
/** lets the awaits between a reply and the store run */
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };
const steps = () => sent.map((s) => s.step);
const creator = () => useCreator.getState();

beforeEach(() => {
  sent = [];
  globalThis.fetch = ((url: string | URL | Request, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    const step = String(url instanceof Request ? url.url : url).split("/profile/create/")[1] ?? String(url);
    init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    sent.push({ step, body: JSON.parse(String(init?.body ?? "{}")), reply: (v) => resolve(new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } })) });
  })) as typeof fetch;
  useApp.setState({ newCharacterOpen: true });
  creator().fresh();
  creator().show("idea");
  creator().edit((d) => ({ ...d, idea: "a ferry captain" }));
});
afterEach(() => { creator().drop(); globalThis.fetch = realFetch; useApp.setState({ newCharacterOpen: false }); });
process.on("exit", () => { Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: had }); });

const three = async () => { const p = creator().ask(); last().reply({ ok: true, concepts: [concept("Ira"), concept("Mara"), concept("Ada")], questions: [], model: "m" }); await p; };
const write = async (name: string) => {
  const p = creator().write();
  last().reply({ ok: true, card: card(name), model: "m" });
  await settle();
  last().reply({ ok: true, mes_example: "<START>", model: "m" });
  await p;
};

describe("the calls", () => {
  it("idea, concepts, card with its dialogue: three calls, and moving about adds none", async () => {
    await three();
    expect(creator().draft!.step).toBe("concepts");
    await write("Ira");
    const d = creator().draft!;
    expect([d.step, d.written!.card.name, d.written!.dialogue, d.calls]).toEqual(["card", "Ira", "<START>", 3]);
    for (const step of ["concepts", "idea", "concepts", "card"] as const) creator().edit((x) => ({ ...x, step }));
    expect([conceptsFresh(creator().draft!), cardFresh(creator().draft!)]).toEqual([true, true]);
    expect(steps()).toEqual(["concepts", "expand", "dialogue"]);
  });
  it("Quick writes the card only", async () => {
    await three();
    creator().edit((d) => ({ ...d, depth: "quick" }));
    const p = creator().write();
    last().reply({ ok: true, card: card("Ira"), model: "m" });
    await p;
    expect(steps()).toEqual(["concepts", "expand"]);
    expect(creator().busy).toBeNull();
  });
  it("Deep writes the card, the dialogue, the lorebook and a second opening, one after another", async () => {
    await three();
    creator().edit((d) => ({ ...d, depth: "deep" }));
    const p = creator().write();
    last().reply({ ok: true, card: card("Ira"), model: "m" });
    await settle();
    last().reply({ ok: true, mes_example: "<START>", model: "m" });
    await settle();
    expect(creator().busy).toBe("lore");
    last().reply({ ok: true, lorebook: { name: "River", entries: [{ kind: "lore", title: "Law", keys: ["river"], content: "No boats.", constant: true }] }, model: "m" });
    await settle();
    expect(last().body).toMatchObject({ part: "opening" });
    last().reply({ ok: true, text: "Somewhere else, at night.", model: "m" });
    await p;
    expect(steps()).toEqual(["concepts", "expand", "dialogue", "lorebook", "part"]);
    expect([creator().draft!.written!.opening, creator().draft!.calls]).toEqual(["Somewhere else, at night.", 5]);
  });
  it("one part again: only it changes, the user's name stays, and a kept part is never sent", async () => {
    await three();
    await write("Ira");
    creator().edit((d) => editCard(d, { summary: "Old." }));
    let p = creator().redo("summary", "colder");
    expect(last().body).toMatchObject({ part: "summary", wish: "colder", current: "Old." });
    last().reply({ ok: true, summary: "New.", model: "m" });
    expect(await p).toBe(true);
    expect([creator().draft!.written!.card.summary, creator().draft!.written!.card.first_mes]).toEqual(["New.", "The horn."]);
    p = creator().redo("who", "");
    last().reply({ ok: true, profile: { identity: { first: "Somebody", age: "50" } }, model: "m" });
    await p;
    expect((creator().draft!.written!.card.profile.identity as { first: string; age: string })).toEqual({ first: "Ira", age: "50" });
    creator().edit((d) => toggleKept(d, "summary"));
    const n = sent.length;
    expect(await creator().redo("summary", "")).toBe(false);
    expect(sent.length).toBe(n);
  });
  it("the user's notes go with every step, and a kept part with the next card", async () => {
    creator().edit((d) => ({ ...d, source: "notes", notes: "Ira owes the guild." }));
    await three();
    expect(sent[0]!.body.notes).toBe("Ira owes the guild.");
    await write("Ira");
    creator().edit((d) => ({ ...toggleKept(d, "first"), depth: "quick" }));
    const p = creator().write();
    expect(last().body).toMatchObject({ notes: "Ira owes the guild.", keep: [{ part: "First message", text: "The horn." }] });
    last().reply({ ok: true, card: { ...card("Ira"), first_mes: "Other words." }, model: "m" });
    await p;
    expect(creator().draft!.written!.card.first_mes).toBe("The horn.");
  });
  it("a look at the picture becomes words the user corrects", async () => {
    creator().edit((d) => ({ ...d, source: "picture", portrait: "data:image/png;base64,AAAA" }));
    const p = creator().look();
    expect(steps()).toEqual(["look"]);
    expect(last().body.image).toEqual({ mimeType: "image/png", data: "AAAA" });
    last().reply({ ok: true, text: "A tall woman.", model: "m" });
    await p;
    expect([creator().draft!.seen, creator().draft!.calls]).toEqual(["A tall woman.", 1]);
  });
  it("a new concept in one place keeps the one before it and asks not to repeat it", async () => {
    await three();
    const p = creator().ask(1);
    expect(creator().busy).toBe(1);
    expect(last().body).toMatchObject({ count: 1, avoid: ["the debtor: Ira", "the debtor: Ada", "the debtor: Mara"] });
    last().reply({ ok: true, concepts: [concept("Vira")], questions: [], model: "m" });
    await p;
    expect(creator().draft!.slots[1]!.versions.map((c) => c.name)).toEqual(["Mara", "Vira"]);
  });
  it("the old card stays on hand until the new one is there, and after it", async () => {
    await three();
    await write("Ira");
    creator().edit((d) => ({ ...d, step: "concepts", depth: "deep" }));
    const p = creator().write();
    expect(creator().draft!.written!.card.name).toBe("Ira");
    last().reply({ ok: true, card: card("Irena"), model: "m" });
    await settle();
    last().reply({ ok: false, error: "too short", code: "format" });
    await p;
    // the lorebook and the second opening are not asked for after a layer that failed
    expect(steps().slice(-2)).toEqual(["expand", "dialogue"]);
    expect([creator().draft!.written!.card.name, creator().draft!.before!.card.name]).toEqual(["Irena", "Ira"]);
    expect(creator().problem?.text).toContain("too short");
  });
  it("never asks for the intimate parts of somebody under 18", async () => {
    await three();
    creator().edit((d) => ({ ...d, adult: true, slots: [{ versions: [{ ...pickedConcept(d)!, ageBand: "teen" }], at: 0 }] }));
    void creator().write();
    expect(last().body.adult).toBe(false);
    creator().stop();
  });
});

describe("leaving in the middle", () => {
  it("a reply that comes after the popup was closed lands in the draft and in the browser's copy", async () => {
    const p = creator().ask();
    useApp.setState({ newCharacterOpen: false });
    creatorClosed();
    last().reply({ ok: true, concepts: [concept("Ira")], questions: [], model: "m" });
    await p;
    expect(pickedConcept(creator().draft!)?.name).toBe("Ira");
    expect(readDraftText(mem[DRAFT_KEY] ?? null)?.slots[0]!.versions[0]!.name).toBe("Ira");
  });
  it("Stop drops the reply, and a step the user went to stays in front of them", async () => {
    const p = creator().ask();
    creator().stop();
    await p;
    expect([creator().busy, creator().draft!.slots.length, creator().draft!.calls, creator().problem]).toEqual([null, 0, 0, null]);
    await three();
    const w = creator().write();
    creator().edit((d) => ({ ...d, step: "idea", depth: "quick" }));
    last().reply({ ok: true, card: card("Ira"), model: "m" });
    await settle();
    creator().stop();
    await w;
    expect(creator().draft!.step).toBe("idea");
    expect(creator().draft!.written!.card.name).toBe("Ira");
  });
  it("no model set up: said plainly, and it is not counted as a call", async () => {
    const p = creator().ask();
    last().reply({ ok: false, error: "no model", code: "no-model" });
    await p;
    expect(creator().problem?.noModel).toBe(true);
    expect(creator().draft!.calls).toBe(0);
  });
  it("an untouched draft leaves nothing in the browser, a dropped one goes from there", () => {
    flushCreatorDraft();
    expect(readDraftText(mem[DRAFT_KEY] ?? null)?.idea).toBe("a ferry captain");
    creator().drop();
    expect(mem[DRAFT_KEY]).toBeUndefined();
    creator().fresh();
    expect(mem[DRAFT_KEY]).toBeUndefined();
  });
});

describe("saving", () => {
  it("a save that failed is tried again with the same ids, then the draft goes and the chat starts", async () => {
    await three();
    await write("Ira");
    const saved: Character[] = [];
    let ok = false;
    const chats: string[] = [];
    const before = { saveNewCharacter: useApp.getState().saveNewCharacter, startChatAndOpen: useApp.getState().startChatAndOpen };
    useApp.setState({
      saveNewCharacter: (c: Character, done?: (saved: boolean) => void) => { saved.push(c); done?.(ok); },
      startChatAndOpen: (id: string) => { chats.push(id); },
    } as unknown as Partial<ReturnType<typeof useApp.getState>>);
    let closed = 0;
    creator().save("chat", () => { closed++; });
    expect([creator().busy, closed, creator().draft?.written?.card.name]).toEqual([null, 0, "Ira"]);
    ok = true;
    creator().save("chat", () => { closed++; });
    expect([closed, creator().draft]).toEqual([1, null]);
    expect(saved[0]!.id).toBe(saved[1]!.id);
    expect(chats).toEqual([saved[1]!.id]);
    useApp.setState(before);
  });
});
