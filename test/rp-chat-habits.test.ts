/**
 * Habits a character earns in a chat (#106): the chapter worker reports a habit it saw in a scene; a first sighting is
 * a candidate, a second chapter earns it, and an earned habit acts in this chat at once, can be switched off, rejected
 * or kept on the card. Most scenes give nothing.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "bun:test";
import { L, env, line, mockHost, readJson, story, useRoot, writeChat, writeJson } from "./rp-memory-m2-kit";

useRoot();

const route = (host: any, method: string, path: string, body?: any, query: Record<string, string> = {}) => L.handleRoute({ method, path, query, body }, host);
const ctx = (chatId: string, speakerName = "Aria") => ({
  key: "reply",
  request: { messages: [{ role: "system", content: "sys" }, { role: "user", content: "hello" }] },
  turn: { op: "send", chatId, speakerName },
});
const textOf = (res: any) => res.messages.map((m: any) => m.content).join("\n");
const SILENCE = { who: "Aria", name: "Answers threats with silence", rule: "When someone threatens her, she says nothing and keeps working.", when: "a threat is spoken", evidence: "Aria set down the knife and went on kneading the dough." };
const c = (chapterId: string, extra: Record<string, unknown> = {}) => ({ now: 5, chapterId, earnAfter: 2, userName: "You", sources: [], cardRules: [], ...extra });

function seedCard() {
  writeJson("characters/aria/card.json", { spec: "chara_card_v2", name: "Aria", description: "A quiet courier.", extensions: {} });
}

describe("chat habits: earning", () => {
  it("a first sighting is only a candidate; a second chapter earns it", () => {
    const st = L.emptyChat("c1");
    let r = L.applyHabits(st, [SILENCE], c("c1"));
    expect(r).toMatchObject({ added: 1, earned: 0 });
    expect(st.habits[0]).toMatchObject({ id: "k1", who: "Aria", status: "proposed", seen: 1, on: true, chapters: ["c1"] });
    expect(st.habits[0].evidence).toEqual([{ text: SILENCE.evidence, chapter: "c1" }]);
    // the model says it again, in other words, in a later chapter
    r = L.applyHabits(st, [{ ...SILENCE, name: "Silent under threat", rule: "If threatened she says nothing and keeps working.", evidence: "She did not answer the guard." }], c("c2"));
    expect(r).toMatchObject({ added: 0, reinforced: 1, earned: 1 });
    expect(st.habits).toHaveLength(1);
    expect(st.habits[0]).toMatchObject({ status: "active", seen: 2, chapters: ["c1", "c2"] });
    expect(st.habits[0].evidence).toHaveLength(2);
  });

  it("a reinforce by id counts; the same chapter written again is not a second sighting", () => {
    const st = L.emptyChat("c1");
    L.applyHabits(st, [SILENCE], c("c1"));
    L.applyHabits(st, [{ reinforce: "k1", evidence: "again" }], c("c1"));
    expect(st.habits[0]).toMatchObject({ seen: 1, status: "proposed" });
    L.applyHabits(st, [{ reinforce: "k1", evidence: "again" }], c("c2"));
    expect(st.habits[0]).toMatchObject({ seen: 2, status: "active" });
  });

  it("the threshold is a setting; nothing is earned for the user's character, a repeat of the card, or a rejected habit", () => {
    const st = L.emptyChat("c1");
    L.applyHabits(st, [SILENCE], c("c1", { earnAfter: 1 }));
    expect(st.habits[0].status).toBe("active");
    L.applyHabits(st, [{ ...SILENCE, who: "You", name: "Mine", rule: "Something about the user's character here." }], c("c2"));
    L.applyHabits(st, [{ who: "Aria", name: "Calm", rule: "She never raises her voice at anyone." }], c("c2", { cardRules: ["She never raises her voice at anyone."] }));
    expect(st.habits).toHaveLength(1);
    st.habits[0].status = "rejected";
    L.applyHabits(st, [{ ...SILENCE, evidence: "again" }], c("c3"));
    expect(st.habits).toHaveLength(1);
    expect(st.habits[0].status).toBe("rejected");
  });

  it("at most two new candidates a chapter, and the chat keeps a dozen", () => {
    const st = L.emptyChat("c1");
    const habits = Array.from({ length: 4 }, (_, i) => ({ who: "Aria", name: "Habit " + i, rule: ["She hums at the window", "He counts the coins twice", "They lock the shutters at dusk", "She salts the bread before tasting it"][i] }));
    L.applyHabits(st, habits, c("c1"));
    expect(st.habits).toHaveLength(2);
    for (let i = 0; i < 20; i++) L.applyHabits(st, [{ who: "Aria", name: "N" + i, rule: "Unique rule " + "abcdefghijklmnopqrst"[i] + i * 977 + " zyxwv" + "qrstuvwxyz"[i % 10].repeat(4) }], c("c" + (i + 2)));
    expect(st.habits.filter((k: any) => k.status !== "rejected").length).toBeLessThanOrEqual(12);
  });

  it("the worker is asked about habits only while they are on, and sees the known ones", () => {
    const st = L.emptyChat("c1");
    L.applyHabits(st, [SILENCE], c("c1"));
    const ln = line(story(10));
    const work = { scene: { from: "m1", to: "m6", fromIdx: 0, toIdx: 5, count: 6, kind: "scene", label: "" }, replaces: null };
    const on = L.buildWorkerRequest(st, work, ln, {}, { ...L.loadConfig({ read: () => { throw new Error("none"); } } as any), habits: true }, { userName: "You" });
    expect(on.systemPrompt).toContain("Habits (look at each named character in every scene)");
    expect(on.systemPrompt).toContain('"habits":[');
    const off = L.buildWorkerRequest(st, work, ln, {}, { ...L.DEFAULT_CONFIG, ...L.DEFAULT_PROMPTS, habits: false }, { userName: "You" });
    expect(off.systemPrompt).not.toContain("Habits (look at each");
    expect(off.messages[0].content).not.toContain("Known habits");
    expect(L.parseWorkerReply(JSON.stringify({ chapter: { label: "L", text: "T" }, habits: [SILENCE] })).habits).toHaveLength(1);
    expect(L.parseWorkerReply(JSON.stringify({ chapter: { label: "L", text: "T" } })).habits).toEqual([]);
  });

  it("the chapter result applies them to the chat record and tells it in the activity log", () => {
    const st = L.emptyChat("c1");
    const ln = line(story(10));
    const work = { scene: { from: "m1", to: "m6", fromIdx: 0, toIdx: 5, count: 6, kind: "scene", label: "" }, replaces: null };
    const parsed = L.parseWorkerReply(JSON.stringify({ chapter: { label: "Dough", text: "Aria kneaded the dough." }, habits: [SILENCE] }));
    L.applyWorkerResult(st, work, parsed, { now: 1, line: ln, habits: true, earnAfter: 1, userName: "You", sources: [], cardRules: [] });
    expect(st.habits[0].status).toBe("active");
    expect(st.activity.map((a: any) => a.kind)).toContain("habit.earn");
    const none = L.emptyChat("c2");
    L.applyWorkerResult(none, work, L.parseWorkerReply(JSON.stringify({ chapter: { label: "Quiet", text: "Nothing much happened." } })), { now: 1, line: ln, habits: true, earnAfter: 2, sources: [], cardRules: [] });
    expect(none.habits).toEqual([]);
  });
});

describe("chat habits: acting, and the user's say", () => {
  function seedEarned(on = true) {
    seedCard();
    writeChat("next", story(2, "x"), { title: "Next", characterId: "aria" });
    const st = L.emptyChat("next");
    L.applyHabits(st, [SILENCE], c("c1", { earnAfter: 1 }));
    st.habits[0].on = on;
    writeJson("litopys/chats/next.json", st);
  }

  it("an earned habit acts in this chat at once, as the habits part, with no habit on the card", () => {
    seedEarned();
    const { host } = mockHost();
    const res = L.llmRequest(ctx("next"), host);
    expect(textOf(res)).toContain("- Answers threats with silence: When someone threatens her");
    expect(res.promptSources.parts.map((p: any) => p.label)).toContain("Litopys · character habits");
    // a candidate does not act, a habit switched off does not, the chat switch turns the part off
    const st = readJson("litopys/chats/next.json");
    st.habits[0].status = "proposed";
    writeJson("litopys/chats/next.json", st);
    expect(L.llmRequest(ctx("next"), host)).toBeNull();
    st.habits[0].status = "active";
    st.habits[0].on = false;
    writeJson("litopys/chats/next.json", st);
    expect(L.llmRequest(ctx("next"), host)).toBeNull();
    // not in another chat of the card
    writeChat("other", story(2, "y"), { title: "Other", characterId: "aria" });
    st.habits[0].on = true;
    writeJson("litopys/chats/next.json", st);
    expect(L.llmRequest(ctx("other"), host)).toBeNull();
  });

  it("the routes: switch off, accept early, edit, reject", () => {
    seedCard();
    writeChat("next", story(2, "x"), { title: "Next", characterId: "aria" });
    const st = L.emptyChat("next");
    L.applyHabits(st, [SILENCE], c("c1"));
    writeJson("litopys/chats/next.json", st);
    const { host } = mockHost();
    const call = (body: any) => route(host, "POST", "/litopys/habits", { chatId: "next", id: "k1", ...body });
    expect(call({ op: "accept" }).json.habits[0]).toMatchObject({ status: "active" });
    // accepting by hand leaves a row in the activity log; accepting again (already active) does not add a second one
    call({ op: "accept" });
    const rows = readJson("litopys/chats/next.json").activity.filter((a: any) => a.kind === "habit.accept");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ by: "user", data: { who: "Aria", name: SILENCE.name } });
    expect(call({ op: "on", on: false }).json.habits[0]).toMatchObject({ on: false });
    expect(call({ op: "edit", rule: "She says nothing." }).json.habits[0]).toMatchObject({ rule: "She says nothing.", edited: true });
    expect(call({ op: "edit", name: "" }).status).toBe(400);
    expect(call({ op: "nope" }).status).toBe(400);
    expect(call({ op: "reject" }).json.habits).toEqual([]);
    expect(call({ op: "accept" }).status).toBe(404);
  });

  it("keeping it puts the habit on the card, where it acts in every chat, and the chat does not say it twice", () => {
    seedEarned();
    const { host } = mockHost();
    const r = route(host, "POST", "/litopys/habits", { chatId: "next", id: "k1", op: "keep" });
    expect(r.status).toBe(200);
    const mem = readJson("characters/aria/memory.json");
    expect(mem.habits).toEqual([expect.objectContaining({ name: SILENCE.name, origin: "story", state: "accepted", from: expect.objectContaining({ chatId: "next", title: "Next" }) })]);
    expect(readJson("litopys/chats/next.json").habits[0].kept).toMatchObject({ cardId: "aria" });
    expect(textOf(L.llmRequest(ctx("next"), host)).split("Answers threats with silence").length - 1).toBe(1);
    // another chat of the card now gets it
    writeChat("other", story(2, "y"), { title: "Other", characterId: "aria" });
    expect(textOf(L.llmRequest(ctx("other"), host))).toContain("Answers threats with silence");
    // keeping again is harmless; a candidate cannot be kept
    expect(route(host, "POST", "/litopys/habits", { chatId: "next", id: "k1", op: "keep" }).status).toBe(200);
    expect(readJson("characters/aria/memory.json").habits).toHaveLength(1);
  });

  it("a habit the card keeps in other words counts as kept; the card's old import routes are gone (#492)", () => {
    seedEarned();
    const { host } = mockHost();
    route(host, "PUT", "/litopys/card-memory", { cardId: "aria", habit: { name: "Silent under threat", rule: SILENCE.rule } });
    expect(route(host, "POST", "/litopys/habits", { chatId: "next", id: "k1", op: "keep" }).status).toBe(200);
    expect(readJson("characters/aria/memory.json").habits).toHaveLength(1);
    expect(readJson("litopys/chats/next.json").habits[0].kept).toMatchObject({ cardId: "aria" });
    expect(route(host, "POST", "/litopys/card-memory/preview", { cardId: "aria", chatId: "next" })).toBeNull();
    expect(route(host, "POST", "/litopys/card-memory/import", { cardId: "aria", chatId: "next", habits: ["k1"] })).toBeNull();
  });

  it("a candidate cannot be kept, and the chat view lists the habits without the rejected", () => {
    seedCard();
    writeChat("next", story(2, "x"), { title: "Next", characterId: "aria" });
    const st = L.emptyChat("next");
    L.applyHabits(st, [SILENCE], c("c1"));
    writeJson("litopys/chats/next.json", st);
    const { host } = mockHost();
    expect(route(host, "POST", "/litopys/habits", { chatId: "next", id: "k1", op: "keep" }).status).toBe(400);
    expect(route(host, "GET", "/litopys/chat", undefined, { chatId: "next" }).json.habits).toHaveLength(1);
  });

  it("the setting turns the watching off and the earn threshold is clamped", () => {
    const { host } = mockHost();
    expect(L.loadConfig(host.fs)).toMatchObject({ habits: true, habitsEarnAfter: 2 });
    const cfg = L.patchConfig(host.fs, { habits: false, habitsEarnAfter: 99 });
    expect(cfg).toMatchObject({ habits: false, habitsEarnAfter: 5 });
  });
});

describe("chat habits: what already stands on the card (#270)", () => {
  const SOURCES = ["Aria never raises her voice, even when she is angry; she goes quiet and keeps working.", "A quiet courier who delivers letters across the old town at dawn.", "She distrusts anyone who smiles too quickly."];

  it("a shortened version of a card sentence, or a rule whose every line is on the card, counts as the card's; a new reaction does not", () => {
    expect(L.repeatsCardText("Goes quiet when angry.", SOURCES)).toBe(true);
    expect(L.repeatsCardText("She distrusts smiling strangers.\nShe watches anyone who smiles too fast.", SOURCES)).toBe(true);
    expect(L.repeatsCardText("When angry she does not raise her voice. She goes quiet and keeps working.", SOURCES)).toBe(true);
    expect(L.repeatsCardText("She hums old songs while she kneads dough in the morning.", SOURCES)).toBe(false);
    expect(L.repeatsCardText(SILENCE.rule, SOURCES)).toBe(false);
    expect(L.repeatsCardText("Anything at all here.", [])).toBe(false);
  });

  it("applyHabits drops a repeat of the card and says so in its counts", () => {
    const st = L.emptyChat("c1");
    const r = L.applyHabits(st, [{ who: "Aria", name: "Quiet when angry", rule: "Goes quiet when angry." }, SILENCE], c("c1", { sources: SOURCES }));
    expect(st.habits.map((k: any) => k.name)).toEqual([SILENCE.name]);
    expect(r).toMatchObject({ got: 2, added: 1, repeatsCard: 1, over: 0 });
  });

  it("a habit left out for the per-chapter limit is counted apart from a repeat", () => {
    const st = L.emptyChat("c1");
    const rules = ["Hums an old song while she kneads the dough.", "Counts the coins twice before she hands over a parcel.", "Leaves the window open a hand's width, whatever the weather."];
    const r = L.applyHabits(st, rules.map((rule, i) => ({ who: "Aria", name: `Habit ${i}`, rule })), c("c1"));
    expect(r).toMatchObject({ got: 3, added: 2, repeatsCard: 0, over: 1 });
  });

  it("the worker is told what the card already keeps as a habit, and not asked when the habits are off", () => {
    const st = L.emptyChat("c1");
    const ln = line(story(10));
    const work = { scene: { from: "m1", to: "m6", fromIdx: 0, toIdx: 5, count: 6, kind: "scene", label: "" }, replaces: null };
    const cfg = { ...L.DEFAULT_CONFIG, ...L.DEFAULT_PROMPTS, habits: true };
    const on = L.buildWorkerRequest(st, work, ln, {}, cfg, { userName: "You" }, { cardRules: ["She never raises her voice at anyone.\nEven when she is angry."] });
    const all = JSON.stringify(on.messages ?? on);
    expect(all).toContain("Already on the card");
    expect(all).toContain("She never raises her voice at anyone. Even when she is angry.");
    const off = L.buildWorkerRequest(st, work, ln, {}, { ...cfg, habits: false }, { userName: "You" }, { cardRules: ["x rule"] });
    expect(JSON.stringify(off.messages ?? off)).not.toContain("Already on the card");
  });

  it("the card's own behaviour lines are what the worker is shown: labelled lines only, nothing about looks and no free sentences", () => {
    const card = {
      name: "Kaede",
      description: "Full name: Kaede Fuji\nAge: 20\nHair: long black hair\nQuirks: Twirls a strand of hair when anxious; adjusts her green hair clip when thinking.\n**Under stress:** Her voice goes flat and she looks away.\n- Turn-ons: sincere compliments",
      personality: "Kind and stubborn. She always counts the exits when she enters a room. Likes tea.\nBody language: arms folded when she disagrees.",
    };
    const lines = L.cardBehaviourLines(card);
    expect(lines).toEqual([
      "Quirks: Twirls a strand of hair when anxious; adjusts her green hair clip when thinking.",
      "Under stress: Her voice goes flat and she looks away.",
      "Body language: arms folded when she disagrees.",
    ]);
    expect(L.cardBehaviourLines({ description: "Quirks: a b" })).toEqual([]);
    expect(L.cardBehaviourLines(null)).toEqual([]);
    expect(L.cardBehaviourLines({ description: Array.from({ length: 20 }, (_, i) => `Quirk ${i}: does the thing number ${i}`).join("\n") })).toHaveLength(6);
  });

  it("cardHabitRules gives the accepted habits first, then the card's lines, and tags them by card in a group", () => {
    writeJson("characters/aria/card.json", { name: "Aria", description: "Quirks: hums while she works." });
    writeJson("characters/bo/card.json", { name: "Bo", description: "Habits: cracks his knuckles before a lie." });
    const fsx = { read: (rel: string) => readFileSync(resolve(env.root, rel), "utf8") };
    expect(L.cardHabitRules(fsx, { characterId: "aria" })).toEqual(["Quirks: hums while she works."]);
    writeJson("groups/g1.json", { memberIds: ["aria", "bo"] });
    expect(L.cardHabitRules(fsx, { groupId: "g1" })).toEqual(["Aria - Quirks: hums while she works.", "Bo - Habits: cracks his knuckles before a lie."]);
    expect(L.cardHabitRules(fsx, { characterId: "../x" })).toEqual([]);
  });
});

describe("habits of the user's character (#270)", () => {
  const KAEL = { who: "Kael Vorn", name: "Mocks while complying", rule: "When ordered to obey, he complies with exaggerated sarcastic submission.", when: "an order", evidence: "He bowed too low." };
  const persona = (extra: Record<string, unknown> = {}) => c("c1", { userName: "Kael", userNames: ["Kael"], ...extra });

  it("the persona's short name catches the full story name, and the other way round", () => {
    expect(L.isUserCharacter("Kael Vorn", persona())).toBe(true);
    expect(L.isUserCharacter("kael", persona())).toBe(true);
    expect(L.isUserCharacter("Kael", persona({ userName: "Kael Vorn", userNames: ["Kael Vorn"] }))).toBe(true);
    expect(L.isUserCharacter("Lord Kael of Vorn", persona())).toBe(true);
    // another person, and a name that only shares a title
    expect(L.isUserCharacter("Hestia", persona())).toBe(false);
    expect(L.isUserCharacter("Lord Voss", persona({ userName: "Lord Kael", userNames: ["Lord Kael"] }))).toBe(false);
    expect(L.isUserCharacter("Kael Vorn", { userName: "", userNames: [] })).toBe(false);
  });

  it("a card of this chat is never taken for the persona", () => {
    const isCardName = (n: string) => n.toLowerCase() === "anna petrova";
    expect(L.isUserCharacter("Anna Petrova", { userNames: ["Anna"], isCardName })).toBe(false);
    expect(L.isUserCharacter("Anna Smith", { userNames: ["Anna"], isCardName })).toBe(true);
    expect(L.isUserCharacter("Anna", { userNames: ["Anna"], isCardName })).toBe(true);
  });

  it("applyHabits drops the persona under the full name, counts it, and keeps the others", () => {
    const st = L.emptyChat("c1");
    const r = L.applyHabits(st, [KAEL, SILENCE, { reinforce: "k9", evidence: "x" }], persona());
    expect(r).toMatchObject({ got: 3, added: 1, user: 1 });
    expect(st.habits.map((k: any) => k.who)).toEqual(["Aria"]);
  });

  it("a habit the persona already carries is not reinforced", () => {
    const st = L.emptyChat("c1");
    st.habits.push({ id: "k1", who: "Kael Vorn", name: "Old", rule: "Does a thing.", status: "proposed", on: true, seen: 1, chapters: ["c0"], evidence: [] });
    st.counters.habit = 1;
    const r = L.applyHabits(st, [{ reinforce: "k1", evidence: "again" }], persona({ chapterId: "c2" }));
    expect(r).toMatchObject({ reinforced: 0, user: 1 });
    expect(st.habits[0]).toMatchObject({ seen: 1, status: "proposed" });
  });

  it("the worker is told who the user's character is, with the name settled", () => {
    const st = L.emptyChat("c1");
    const ln = line(story(10));
    const work = { scene: { from: "m1", to: "m6", fromIdx: 0, toIdx: 5, count: 6, kind: "scene", label: "" }, replaces: null };
    const cfg = { ...L.DEFAULT_CONFIG, ...L.DEFAULT_PROMPTS, habits: true };
    const on = L.buildWorkerRequest(st, work, ln, {}, cfg, { userName: "Kael" });
    expect(on.systemPrompt).toContain("The user's character is Kael");
    expect(on.systemPrompt).not.toContain("{{user}}");
    // no known name: no line, and no raw macro
    const none = L.buildWorkerRequest(st, work, ln, {}, cfg, {});
    expect(none.systemPrompt).not.toContain("The user's character is");
    expect(none.systemPrompt).not.toContain("{{user}}");
    // a customised chapter prompt gets its macros settled too
    const own = L.buildWorkerRequest(st, work, ln, {}, { ...cfg, chapter: "Retell it for {{user}}." }, { userName: "Kael" });
    expect(own.systemPrompt).toContain("Retell it for Kael.");
    // habits off: the line goes with the rule
    const off = L.buildWorkerRequest(st, work, ln, {}, { ...cfg, habits: false }, { userName: "Kael" });
    expect(off.systemPrompt).not.toContain("The user's character is");
  });

  it("userCharacterNames reads the chat's name, the persona record and the player's message names", () => {
    writeJson("personas/p1.json", { id: "p1", name: "Kael" });
    const fsx = { read: (rel: string) => readFileSync(resolve(env.root, rel), "utf8") } as any;
    const ln = line(story(4)).map((m: any, i: number) => (i === 1 ? { ...m, role: "user", name: "Kael Vorn" } : m));
    const names = L.userCharacterNames(fsx, { userName: "", personaId: "p1" }, ln, { fromIdx: 0, toIdx: 3 });
    expect(names).toEqual(["Kael", "You", "Kael Vorn"]);
    expect(L.userCharacterNames(fsx, { userName: "Kael" }, ln, null)).toEqual(["Kael"]);
  });
});
