// The check of an action fits the scene (owner, 2026-12-24): when code rolls by itself, what a failure may cost, the guard against
// a run of failures, the player's word on the next roll, one judge for one reply, and the world's own die apart from the check.
import { describe, expect, it } from "bun:test";
import { badRun, DICE_TILTS, diceInsertFit, diceMute, diceOf, dicePrice, emptyState, guardRoll, handleRoute, llmRequest, pickFor, SCENE_KINDS } from "../plugins/world/plugin.js";
import * as engine from "../plugins/engine/plugin.js";
import { KIND_DIRECTION } from "../plugins/relations/plugin.js";

function memHost(files: Record<string, string>) {
  const host = {
    fs: {
      read: (p: string) => {
        if (!(p in files)) throw new Error("ENOENT " + p);
        return files[p]!;
      },
      write: (p: string, s: string) => { files[p] = s; },
      remove: (p: string) => { delete files[p]; },
      list: (dir: string) => Object.keys(files).filter((k) => k.startsWith(dir + "/")).map((k) => k.slice(dir.length + 1)),
    },
    log: (m: string) => { throw new Error(m); },
    llm: { request: () => {}, results: {} },
  };
  return { host: host as any, files };
}
const msg = (i: number, role: string, text: string) => ({ id: "m" + i, role, name: role === "user" ? "Taras" : "Odarka", text, swipe: 0 });
const talk = (n: number) => Array.from({ length: n * 2 }, (_, i) => msg(i, i % 2 ? "user" : "char", (i % 2 ? "We go on " : "She nods ") + i + "."));
const N = 6;
/** A chat whose newest reply the Dashboard read as `kind`; the action check rolls every time it may. */
function world(kind: string, settings: Record<string, unknown> = {}, state: Record<string, unknown> = {}) {
  return memHost({
    "chats/c1.meta.json": JSON.stringify({ id: "c1", characterId: "odarka", userName: "Taras", model: "c/chat" }),
    "chats/c1.jsonl": talk(N).map((m) => JSON.stringify(m)).join("\n") + "\n",
    "characters/odarka/card.json": JSON.stringify({ name: "Odarka", tags: [] }),
    "settings.json": JSON.stringify({ model: "c/default" }),
    "dashboard/state/c1.json": JSON.stringify({ v: 2, chatId: "c1", snapshots: { ["m" + (N * 2 - 2) + "#0"]: { scene: { new: false, kind, direction: (KIND_DIRECTION as any)[kind] }, clock: { place: "Path" }, present: ["Odarka"], chars: { Odarka: { stats: { trust: 0, comfort: 0, attraction: 0, respect: 0, affection: 0 } } } } } }),
    "world/state/c1.json": JSON.stringify({ ...emptyState("c1"), lastKey: "m1#0", settings: { level: "director", everyN: 5, cast: "off", dice: "strict", diceChance: 100, diceGuard: "off", ...settings }, ...state }),
  });
}
type World = ReturnType<typeof world>;
const ask = (m: World, turn: Record<string, unknown> = { op: "send" }) => llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "user", content: "We go." }] }, turn }, m.host) as any;
const labels = (m: World, turn?: Record<string, unknown>) => (ask(m, turn)?.promptSources.parts ?? []).map((p: any) => p.label);
const dice = (m: World, turn?: Record<string, unknown>) => String((ask(m, turn)?.promptSources.parts ?? []).find((p: any) => p.label === "Dice")?.text ?? "");
const route = (m: World, method: string, path: string, body: any) => handleRoute({ method, path, query: method === "GET" ? body : {}, ...(method === "GET" ? {} : { body }) }, m.host) as any;
const rolls = (m: World) => route(m, "GET", "/world/dice", { chatId: "c1" }).json.rolls as any[];
const pick = (m: World, p: string, odds?: string) => route(m, "POST", "/world/dice", { chatId: "c1", pick: p, ...(odds ? { odds } : {}) });
const story = (type: string) => ({ type, near: [], by: "dm" }) as any;

describe("when code rolls by itself", () => {
  it("never in a still or an explicit scene; tense scenes by default; nowhere when it waits for the player", () => {
    for (const k of ["rest", "care", "slow_burn", "heart_to_heart", "aftermath", "explicit"]) for (const w of ["tense", "any"]) expect(diceMute(k, w)).toBe("scene");
    for (const k of ["quarrel", "adventure", "chase", "combat", "secret", "threat"]) expect(diceMute(k, "tense")).toBe("");
    for (const k of ["home", "meal", "date", "celebration", "transition"]) expect([diceMute(k, "tense"), diceMute(k, "any")]).toEqual(["scene", ""]);
    for (const k of Object.keys(SCENE_KINDS)) expect(diceMute(k, "ask")).toBe("ask");
    // nobody named the scene: it may roll
    expect(diceMute("", "tense")).toBe("");
  });

  it("music on a laptop at home gets no roll, and the log says why", () => {
    const m = world("home");
    expect(labels(m)).toEqual([]);
    expect(rolls(m)[0]).toMatchObject({ gated: false, inserted: false, mute: "scene", scene: "home" });
  });

  it("a fight and a chase get one at the director's level too; an explicit scene never", () => {
    expect(labels(world("combat"))).toEqual(["Dice"]);
    expect(labels(world("chase"))).toEqual(["Dice"]);
    expect(labels(world("explicit"))).toEqual([]);
  });

  it("one judge for one reply: a big event decides instead (a direction of the player: rp-player-word.test.ts)", () => {
    const big = world("adventure", {}, { event: { text: "A cart overturns.", hard: true, sent: 0, retried: false, size: "big", stage: "land" } });
    expect(labels(big)).not.toContain("Dice");
    expect(rolls(big).find((r) => !r.kind)).toMatchObject({ mute: "event", inserted: false });
  });

  it("a step toward closeness is not checked beside the action's roll", () => {
    expect(labels(world("quarrel", { dicePace: 100 }))).toEqual(["Dice"]);
    expect(labels(world("home", { dicePace: 100 }))).toEqual(["Pace"]);
  });
});

describe("what a failure costs", () => {
  it("the scene sets it, a calm genre and the pause after a big event hold it down", () => {
    expect(dicePrice({ kind: "home" } as any)).toEqual({ size: "small", why: "scene" });
    expect(dicePrice({ kind: "quarrel" } as any)).toEqual({ size: "medium", why: "scene" });
    expect(dicePrice({ kind: "" } as any)).toEqual({ size: "medium", why: "scene" });
    expect(dicePrice({ kind: "combat", story: story("action") } as any)).toEqual({ size: "big", why: "scene" });
    expect(dicePrice({ kind: "combat", story: story("everyday") } as any).size).toBe("medium");
    expect(dicePrice({ kind: "combat", pause: 2 } as any)).toEqual({ size: "medium", why: "pause" });
  });

  it("the note: the price of the scene, what is settled stays settled, feelings and everyday actions are not rolled", () => {
    const roll = { gated: true, total: 4, outcome: "miss" } as any;
    const text = diceInsertFit(roll, { mode: "strict", stat: "auto", who: "", price: { size: "small", why: "scene" }, story: story("romance"), asked: false } as any);
    expect(text).toStartWith("[FATE");
    expect(text).toContain("Result: miss.");
    expect(text).toContain("What it costs here is small");
    expect(text).toContain("Nothing breaks");
    expect(text).toContain("stays settled");
    expect(text).toContain("nothing was rolled: it simply works");
    expect(text).toContain("What anyone feels is not rolled");
    expect(text).toContain("one step worse");
    // a clean success has no price; a roll the player asked for is about their action, whatever it is, and they weighed the odds
    const full = diceInsertFit({ gated: true, total: 11, outcome: "full", odds: 2 } as any, { mode: "flavour", stat: "auto", who: "", price: { size: "big", why: "scene" }, story: null, asked: true } as any);
    expect(full).not.toContain("What it costs");
    expect(full).not.toContain("nothing was rolled: it simply works");
    expect(full).not.toContain("one step");
    expect(full).toContain("The player asked for this roll");
  });

  it("the switch brings the old note back", () => {
    expect(dice(world("quarrel"))).toContain("stays settled");
    const old = dice(world("quarrel", { diceFit: "off" }));
    expect(old).toContain("2d6 =");
    expect(old).not.toContain("stays settled");
  });

  it("the log keeps the price and what set it", () => {
    const m = world("combat");
    ask(m);
    expect(rolls(m)[0]).toMatchObject({ price: "big", priceWhy: "scene", scene: "combat", inserted: true });
  });
});

describe("the guard against a run of failures", () => {
  it("+1 after one failure, and after two the worst is yes, but", () => {
    const roll = { gated: true, d1: 1, d2: 2, mod: 0, total: 3, outcome: "miss" } as any;
    expect(guardRoll(roll, 0, DICE_TILTS.even)).toEqual(roll);
    expect(guardRoll(roll, 1, DICE_TILTS.even)).toMatchObject({ total: 4, outcome: "miss", plus: 1, run: 1 });
    expect(guardRoll(roll, 2, DICE_TILTS.even)).toMatchObject({ total: 4, outcome: "yes_but", floor: true });
    expect(guardRoll({ ...roll, total: 10, outcome: "full" }, 2, DICE_TILTS.even)).not.toHaveProperty("floor");
  });

  it("counts the newest roll of each reply, stops at the first success, and does not count replies that are gone", () => {
    const msgs = talk(5);
    const r = (last: string, outcome: string, extra = {}) => ({ op: "send", last, outcome, gated: true, inserted: true, ...extra });
    expect(badRun([r("m1#0", "miss"), r("m3#0", "no_but")], msgs, 10)).toBe(2);
    expect(badRun([r("m1#0", "miss"), r("m3#0", "full")], msgs, 10)).toBe(0);
    // the reply after m3 was swiped into a better one
    expect(badRun([r("m1#0", "miss"), r("m3#0", "miss"), r("m4#0", "yes_but", { op: "swipe" })], msgs, 10)).toBe(0);
    expect(badRun([r("gone#0", "miss"), r("m3#0", "miss")], msgs, 10)).toBe(1);
    // a swipe of the newest reply does not count the version it replaces
    expect(badRun([r("m7#0", "miss")], msgs, 8)).toBe(0);
  });

  it("through the hook: two failures before it, and no roll of the next reply fails", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const m = world("quarrel", { diceGuard: "on", diceTilt: "harsh" });
      const bad = (last: string) => ({ at: 1, op: "send", n: 1, last, outcome: "miss", gated: true, inserted: true });
      m.files["world/dice/c1.json"] = JSON.stringify({ v: 1, rolls: [bad("m5#0"), bad("m7#0")] });
      ask(m, { op: "send", swipe: i });
      const row = rolls(m).at(-1);
      expect(row.run).toBe(2);
      seen.add(row.outcome);
      for (const o of Object.values(row.by.Odarka)) expect(["yes_but", "full"]).toContain(o as string);
    }
    expect([...seen].every((o) => o === "yes_but" || o === "full")).toBe(true);
  });
});

describe("the player's word on the next roll", () => {
  it("asks for a roll where code would not, with the odds; the word holds for that reply only", () => {
    const m = world("home", { diceWhen: "ask" });
    expect(labels(m)).toEqual([]);
    expect(rolls(m)).toEqual([]);
    expect(pick(m, "roll", "good").json.next).toMatchObject({ pick: "roll", odds: "good" });
    expect(dice(m)).toContain("The player asked for this roll");
    const row = rolls(m).at(-1);
    expect(row).toMatchObject({ from: "player", odds: "good", gated: true, inserted: true });
    expect(row.total).toBe(row.d1 + row.d2 + 2);
    // the reply is saved, a new line comes: nothing is left of the word
    m.files["chats/c1.jsonl"] += [msg(12, "char", "Fine."), msg(13, "user", "Next.")].map((x) => JSON.stringify(x)).join("\n") + "\n";
    expect(labels(m)).toEqual([]);
  });

  it("no roll: nothing is rolled in a chase, closeness neither, and the log says it was asked", () => {
    const m = world("chase", { dicePace: 100 });
    pick(m, "none");
    expect(labels(m)).toEqual([]);
    expect(rolls(m)[0]).toMatchObject({ mute: "player", inserted: false });
  });

  it("the word of a rewrite does not reach a message sent before the rewrite ran", () => {
    const msgs = [{ id: "a", role: "assistant", swipes: [{}], activeSwipe: 0 }] as any;
    const p = { pick: "none", odds: "even", swipe: true, set: "", at: 1 };
    expect(pickFor(p, msgs, "send")).toBe(null);
    expect(pickFor(p, msgs, "swipe")).toMatchObject({ pick: "none" });
  });

  it("an unknown word is refused, an empty one takes it back, and the rolls stay", () => {
    const m = world("chase");
    ask(m);
    expect(pick(m, "maybe").status).toBe(400);
    pick(m, "none");
    expect(pick(m, "").json.next).toBe(null);
    expect(rolls(m)).toHaveLength(1);
    expect(labels(m)).toEqual(["Dice"]);
  });

  it("which reply it is for: the next one, a stopped send again, and the swipes of it", () => {
    const msgs = talk(3);
    const sent = [...msgs, msg(6, "char", "So.")];
    expect(pickFor({ pick: "none", set: "m5#0" }, msgs, "send")).toMatchObject({ pick: "none" });
    // set for a reply that never read it: not for a later one
    expect(pickFor({ pick: "none", set: "m1#0" }, msgs, "send")).toBe(null);
    const used = { pick: "roll", odds: "bad", used: "m5#0", by: "send" };
    expect(pickFor(used, msgs, "send")).toMatchObject({ odds: "bad" });
    expect(pickFor(used, sent, "swipe")).toMatchObject({ odds: "bad" });
    expect(pickFor(used, sent, "send")).toBe(null);
    // "rewrite without the check": the swipes of that reply, not the next message even when the old version is showing
    const rewritten = { pick: "none", used: "m6#0", by: "swipe" };
    expect(pickFor(rewritten, sent, "swipe")).toMatchObject({ pick: "none" });
    expect(pickFor(rewritten, sent, "send")).toBe(null);
  });

  it("GET says what code does by itself here, for the button by the message box", () => {
    expect(route(world("home"), "GET", "/world/dice", { chatId: "c1" }).json.check).toMatchObject({ chance: 100, when: "tense", here: { kind: "home", mute: "scene", price: "small" } });
    expect(route(world("combat"), "GET", "/world/dice", { chatId: "c1" }).json.check.here).toMatchObject({ mute: "", price: "big" });
    expect(route(world("combat", { dice: "off" }), "GET", "/world/dice", { chatId: "c1" }).json.check).toBe(null);
  });
});

describe("the world's own die stands apart from the check", () => {
  const settings = (m: World, patch: Record<string, unknown>) => route(m, "PUT", "/world/settings", { chatId: "c1", ...patch }).json;
  it("a number left from before stays silent with the dice off, until one of the two is set again", () => {
    const m = world("walk", { dice: "off", diceLife: 100 });
    expect(labels(m)).toEqual([]);
    expect(settings(m, { diceTilt: "kind" }).dice.life).toBe(0);
    expect(settings(m, { diceLife: 100 }).dice).toMatchObject({ mode: "off", life: 100 });
    expect(labels(m)).toEqual(["Life"]);
  });

  it("switching the check off keeps a world that was breaking in", () => {
    const m = world("walk", { dice: "flavour", diceLife: 100 });
    expect(settings(m, { dice: "off" }).dice).toMatchObject({ mode: "off", life: 100 });
    // and one that never did stays silent
    const quiet = world("walk", { dice: "off", diceLife: 100 });
    expect(settings(quiet, { dice: "flavour" }).dice.life).toBe(100);
    expect(diceOf(null as any, { dice: "off", diceLife: 30, diceStat: "", diceChance: 0, diceTilt: "", dicePace: -1 } as any).life).toBe(0);
  });

  it("the preset flag vertep.life follows it", () => {
    const life = (s: Record<string, unknown>) => (engine as any).chatFeatures(world("walk", s).host.fs, { id: "c1" }).life;
    expect([life({ dice: "off", diceLife: 30 }), life({ dice: "off", diceLife: 30, lifeApart: true }), life({ dice: "strict", diceLife: 30 }), life({ dice: "strict", diceLife: 0 })]).toEqual([false, true, true, false]);
  });
});
