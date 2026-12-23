// Events that fit the scene (owner, 2026-12-23): every push of the story has a size, every kind of scene has a largest
// size it can carry, a big event waits for a scene that can, and the story keeps to its type and its neighbours.
import { describe, expect, it } from "bun:test";
import { DIRECTION_KIND as SENSOR_PLAIN, KIND_DIRECTION } from "../plugins/relations/plugin.js";
import {
  capOf, DIRECTION_KIND, drawGives, drawLean, dueReason, emptyState, frameInput, frameOf, GIVES, handleRoute, insertCeiling, kindOf, LEVELS, llmRequest,
  normalizeState, SCENE_KINDS, sceneOf, SIZES, STORY_TOKENS, STORY_TYPES, storyFromTags, storyInsert,
} from "../plugins/world/plugin.js";
import { hookInsertBreakdown } from "../plugins/engine/plugin.js";

const W = { capOf, frameOf, frameInput, drawGives, drawLean, SCENE_KINDS, GIVES, STORY_TYPES } as any;

function memHost(files: Record<string, string>) {
  const requests: any[] = [];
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
    llm: { request: (key: string, spec: any) => { requests.push({ key, spec }); }, results: {} as Record<string, any> },
  };
  return { host, files, requests };
}

const msg = (i: number, role: string, text: string) => ({ id: "m" + i, role, name: role === "user" ? "Taras" : "Odarka", text, swipe: 0 });
/** n replies, a line of the player after each. */
const talk = (n: number) => Array.from({ length: n * 2 }, (_, i) => msg(i, i % 2 ? "user" : "char", (i % 2 ? "We go on " : "She nods ") + i + "."));
const last = (n: number) => "m" + (n * 2 - 1) + "#0";
const snapOf = (kind: string, extra: Record<string, unknown> = {}) => ({ scene: { new: false, kind, direction: (KIND_DIRECTION as any)[kind], ...extra }, clock: { place: "Path" }, present: ["Odarka"] });
const EVENT = { text: "A cart overturns on the path.", hard: true, sent: 0, retried: false, size: "big" };

/** A chat of `n` replies whose newest reply the Dashboard read as `kind`. */
function world(kind: string, { n = 12, state = {}, settings = {}, tags = [] as string[], snaps = {} as Record<string, unknown> } = {}) {
  return memHost({
    "chats/c1.meta.json": JSON.stringify({ id: "c1", title: "The Pass", characterId: "odarka", userName: "Taras", model: "c/chat" }),
    "chats/c1.jsonl": talk(n).map((m) => JSON.stringify(m)).join("\n") + "\n",
    "characters/odarka/card.json": JSON.stringify({ name: "Odarka", tags }),
    "settings.json": JSON.stringify({ model: "c/default" }),
    "dashboard/state/c1.json": JSON.stringify({ v: 2, chatId: "c1", snapshots: { ...snaps, ["m" + (n * 2 - 2) + "#0"]: snapOf(kind) } }),
    "world/state/c1.json": JSON.stringify({ ...emptyState("c1"), lastKey: "m1#0", settings: { level: "director", everyN: 5, ...settings }, ...state }),
  });
}
type World = ReturnType<typeof world>;
const stateOf = (m: World) => JSON.parse(m.files["world/state/c1.json"]!);
const send = (m: World, op = "send") => {
  const out = llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "user", content: "We go." }] }, turn: { op } }, m.host) as any;
  return out ? String(out.messages.at(-1).content) : "";
};
const route = (m: World, method: string, path: string, body?: any, stash?: unknown) =>
  handleRoute({ method, path, query: method === "GET" ? body : {}, ...(method === "GET" ? {} : { body }), ...(stash ? { stash } : {}) }, m.host) as any;
/** One run of the DM with this answer; returns what it read. */
function run(m: World, answer: Record<string, unknown>, auto = false) {
  m.host.llm.results = {};
  const first = route(m, "POST", "/world/update", { chatId: "c1", ...(auto ? { auto: true } : {}) });
  const input = m.requests.at(-1)?.spec.messages[0].content as string;
  m.host.llm.results = { world: { text: JSON.stringify({ add: [], summary: "", ...answer }) } };
  route(m, "POST", "/world/update", { chatId: "c1", ...(auto ? { auto: true } : {}) }, first.stash);
  return input;
}

describe("the kinds of a scene", () => {
  it("are the Dashboard's, with the same directions", () => {
    expect(Object.keys(SCENE_KINDS).sort()).toEqual(Object.keys(KIND_DIRECTION).sort());
    for (const [k, v] of Object.entries(SCENE_KINDS) as any) {
      expect(v.dir).toBe((KIND_DIRECTION as any)[k]);
      for (const g of v.gives) expect(Object.keys(GIVES)).toContain(g);
      expect(v.gives.length > 0).toBe(k !== "explicit");
    }
    expect(DIRECTION_KIND).toEqual(SENSOR_PLAIN as any);
  });

  it("a snapshot of before the kinds reads as its direction's plain kind", () => {
    const m = world("walk");
    m.files["dashboard/state/c1.json"] = JSON.stringify({ v: 2, chatId: "c1", snapshots: { "m22#0": { scene: { new: false, direction: "travel" }, clock: { place: "Road" }, present: [] } } });
    expect(sceneOf(m.host.fs as any, "c1", talk(12) as any)).toMatchObject({ kind: "journey", start: "" });
  });

  it("without the Dashboard the DM's own direction gives the kind, so a quiet scene still holds a big event back", () => {
    const m = world("walk", { state: { direction: "domestic", event: { ...EVENT } } });
    delete m.files["dashboard/state/c1.json"];
    expect(kindOf(stateOf(m), null)).toBe("home");
    expect(route(m, "GET", "/world/fit", { chatId: "c1" }).json).toMatchObject({ kind: "home", by: "dm", sensorKind: null, dmKind: "home", max: "medium" });
    expect(send(m)).not.toContain("cart overturns");
    expect(stateOf(m).later).toMatchObject({ text: "A cart overturns on the path." });
    // the Dashboard's word goes over the DM's
    const both = world("adventure", { state: { direction: "domestic" } });
    expect(route(both, "GET", "/world/fit", { chatId: "c1" }).json).toMatchObject({ kind: "adventure", by: "sensor", dmKind: null });
  });

  it("the player's word holds until the Dashboard reports a new scene", () => {
    const m = world("adventure");
    expect(route(m, "PUT", "/world/fit", { chatId: "c1", kind: "slow_burn" }).json).toMatchObject({ kind: "slow_burn", by: "player", max: "medium" });
    const scene = { kind: "adventure", direction: "travel", start: "" };
    expect(kindOf(stateOf(m), scene as any)).toBe("slow_burn");
    expect(kindOf(stateOf(m), { ...scene, start: "m22#0" } as any)).toBe("adventure");
    expect(route(m, "PUT", "/world/fit", { chatId: "c1", kind: "" }).json).toMatchObject({ kind: "adventure", by: "sensor" });
    expect(route(m, "PUT", "/world/fit", { chatId: "c1", kind: "party" }).status).toBe(400);
  });
});

describe("the largest event a scene can carry", () => {
  const cap = (kind: string | null, extra = {}) => W.capOf({ kind, level: "director", replies: 30, pause: 0, signs: 1, ...extra });
  it("quiet kinds stop at medium, open and loud ones take a big one, an explicit one nothing", () => {
    for (const k of ["home", "meal", "work", "rest", "care", "first_meeting", "date", "walk", "slow_burn", "heart_to_heart", "company", "making_up", "aftermath"]) expect(cap(k)).toEqual({ max: "medium", why: "scene" });
    for (const k of ["adventure", "journey", "quarrel", "investigation", "threat", "disaster", null]) expect(cap(k)).toEqual({ max: "big", why: "" });
    expect(cap("explicit").max).toBe("");
  });
  it("on every level, total chaos included; living stays a touch", () => {
    for (const level of ["director", "antagonist", "anime", "fanservice", "chaos"]) expect(cap("walk", { level }).max).toBe("medium");
    expect(cap("adventure", { level: "living" })).toEqual({ max: "small", why: "level" });
  });
  it("a big one needs the pause to be over, a story that has begun and a smaller one before it", () => {
    expect(cap("adventure", { pause: 2 })).toEqual({ max: "medium", why: "pause" });
    expect(cap("adventure", { replies: 7 })).toEqual({ max: "medium", why: "early" });
    expect(cap("adventure", { signs: 0 })).toEqual({ max: "medium", why: "ladder" });
    // the danger is in the open already, or the level is sudden by its nature
    expect(cap("threat", { replies: 2, signs: 0 }).max).toBe("big");
    expect(cap("adventure", { replies: 2, signs: 0, level: "chaos" }).max).toBe("big");
  });
  it("a blind push is a touch in a still scene", () => {
    expect(cap("rest", { blind: true }).max).toBe("small");
    expect(cap("walk", { blind: true }).max).toBe("medium");
  });
});

describe("the draw", () => {
  const draws = (kind: string, extra: any = {}) => Array.from({ length: 300 }, (_, i) => W.frameOf({ state: { settings: {}, signs: 1, ...extra.state }, scene: { kind, start: "", direction: (KIND_DIRECTION as any)[kind] }, level: "director", replies: 30, pause: 0, reason: "every", story: null, ...extra, seed: "s" + i }));
  const share = (list: any[], size: string) => list.filter((f) => f.draw === size).length / list.length;
  it("is the same for the same seed and never above what the scene carries", () => {
    expect(draws("walk")).toEqual(draws("walk"));
    for (const k of ["rest", "home", "walk", "company"]) expect(share(draws(k), "big")).toBe(0);
    expect(share(draws("adventure"), "big")).toBeGreaterThan(0);
  });
  it("mostly leaves a scene that moves alone, and steps in when it stands still or nothing came for long", () => {
    expect(share(draws("rest"), "none")).toBeGreaterThan(0.5);
    expect(share(draws("rest", { reason: "stagnation" }), "none")).toBeLessThan(0.4);
    expect(share(draws("rest", { state: { quietRuns: 3 } }), "none")).toBeLessThan(0.3);
    // the player asked for the world to move
    expect(share(draws("rest", { reason: "manual" }), "none")).toBe(0);
  });
  it("gives the people something else each time, and no danger in a calm story", () => {
    const rnd = () => Math.random();
    for (let i = 0; i < 60; i++) {
      expect(W.drawGives(rnd, { kind: "walk", level: "director", story: null, pause: 0, last: "comic" })).not.toBe("comic");
      expect(W.drawGives(rnd, { kind: "adventure", level: "antagonist", story: { type: "romance", near: [] }, pause: 0 })).not.toBe("danger");
      expect(["danger", "obstacle"]).not.toContain(W.drawGives(rnd, { kind: "threat", level: "director", story: null, pause: 2 }));
    }
  });
  it("after two events of the story's own type the third is from one it borders on", () => {
    const story = { type: "comedy", near: ["drama", "everyday"] };
    for (let i = 0; i < 40; i++) expect(story.near).toContain(W.drawLean(Math.random, story, [{ lean: "comedy" }, { lean: "comedy" }]));
    expect(W.drawLean(() => 0.9, story, [{ lean: "comedy" }, { lean: "drama" }])).toBe("comedy");
    expect(W.drawLean(Math.random, { type: "any", near: [] }, [])).toBe("");
  });
});

describe("the reply", () => {
  it("a big event does not land in a quiet scene: it waits off stage and the log says why", () => {
    for (const level of LEVELS.filter((l: string) => !["off", "chronicler", "living"].includes(l))) {
      const m = world("walk", { state: { event: EVENT }, settings: { level } });
      expect(send(m)).not.toContain("cart overturns");
      expect(stateOf(m)).toMatchObject({ event: null, later: { text: EVENT.text, n: 13 } });
      expect(stateOf(m).fitLog.at(-1)).toMatchObject({ src: "event", what: "parked", kind: "walk", size: "big", max: "medium", why: "scene" });
      expect(stateOf(m).breath).toBeUndefined();
    }
  });
  it("an event from before the sizes counts as big when it was a hard one", () => {
    const { size, ...old } = EVENT;
    const m = world("home", { state: { event: old } });
    expect(send(m)).not.toContain("cart overturns");
    expect(stateOf(m).later.text).toBe(EVENT.text);
  });
  it("on the road it is set up, lands, and the pause starts", () => {
    const m = world("journey", { state: { event: EVENT } });
    expect(send(m)).toContain("[COMING NEXT: set it up in this reply]");
    m.files["chats/c1.jsonl"] = [...talk(12), msg(24, "char", "A wheel creaks."), msg(25, "user", "What is that?")].map((x) => JSON.stringify(x)).join("\n") + "\n";
    // the story showed it coming: it lands even if the scene has turned quiet since
    m.files["dashboard/state/c1.json"] = JSON.stringify({ v: 2, chatId: "c1", snapshots: { "m24#0": snapOf("rest") } });
    expect(send(m)).toContain("[WORLD EVENT: must happen in this reply]");
    expect(stateOf(m).breath).toEqual({ after: "m25#0" });
    expect(stateOf(m).fitLog.map((r: any) => r.what)).toEqual(["seed", "land"]);
  });
  it("a medium one lands at once, keeps the scene's subject and starts no pause", () => {
    const m = world("walk", { state: { event: { ...EVENT, size: "medium", gives: "comic" } } });
    const text = send(m);
    expect(text).toContain("[WORLD EVENT: must happen in this reply]");
    expect(text).toContain("The scene keeps its subject and its mood");
    expect(text).toContain("What it leaves to them: something to laugh at.");
    expect(stateOf(m)).toMatchObject({ event: { sent: 1 }, signs: 1 });
    expect(stateOf(m).breath).toBeUndefined();
  });
  it("a small one is a touch, also with a profile's own event text", () => {
    const m = world("walk", { state: { event: { ...EVENT, hard: false, size: "small" } } });
    const text = send(m);
    expect(text).toContain("[A small touch for this reply: A cart overturns on the path.");
    expect(text).not.toContain("WORLD EVENT");
  });
  it("the pause holds a big one only", () => {
    const state = { breath: { after: last(11) } };
    const big = world("journey", { state: { ...state, event: EVENT } });
    expect(send(big)).not.toContain("cart overturns");
    expect(stateOf(big).event.sent).toBe(0);
    const medium = world("journey", { state: { ...state, event: { ...EVENT, size: "medium" } } });
    expect(send(medium)).toContain("cart overturns");
  });
  it("a big one that waited too long is let go", () => {
    const m = world("walk", { n: 45, state: { later: { text: "A flood.", n: 2 } } });
    send(m);
    expect(stateOf(m).later).toBeUndefined();
    expect(stateOf(m).fitLog.at(-1)).toMatchObject({ src: "later", what: "old" });
  });
});

describe("the life die", () => {
  const roll = (kind: string, i: number, extra: any = {}) => {
    const m = world(kind, extra);
    m.files["chats/c1.jsonl"] = m.files["chats/c1.jsonl"]!.replace("We go on 1.", "We go on, " + i + ".").replace(/"id":"m(\d+)"/g, (_, d) => '"id":"m' + d + '"');
    const list = m.files["chats/c1.jsonl"]!.trim().split("\n").map((l) => JSON.parse(l));
    list.at(-1).id = "z" + i;
    m.files["chats/c1.jsonl"] = list.map((l: any) => JSON.stringify(l)).join("\n") + "\n";
    route(m, "PUT", "/world/profiles", { id: "director", options: { dice: "flavour", diceStat: "auto", diceChance: 1, diceLife: 100 } });
    const text = send(m);
    return { m, text, life: JSON.parse(m.files["world/dice/c1.json"]!).rolls.find((r: any) => r.kind === "life") };
  };
  const tiers = (kind: string, extra: any = {}) => new Set(Array.from({ length: 40 }, (_, i) => roll(kind, i, extra).life.tier));
  it("brings no major turn into a quiet scene and only a touch into a still one", () => {
    expect([...tiers("walk")].sort()).toEqual(["minor", "notable"]);
    expect([...tiers("rest")]).toEqual(["minor"]);
    expect(tiers("journey", { state: { signs: 1 } }).has("major")).toBe(true);
    // the owner's truck: a crash into a shop in the first replies of a chat
    expect(tiers("journey", { n: 5, state: { signs: 1 } }).has("major")).toBe(false);
  });
  it("says in both logs what it was made of", () => {
    for (let i = 0; i < 80; i++) {
      const { m, text, life } = roll("walk", i);
      if (life.was !== "major") continue;
      expect(life).toMatchObject({ tier: "notable", scene: "walk", inserted: true });
      expect(text).toContain("[LIFE: the world intervenes in this reply, notable.");
      expect(text).toContain("What it leaves to them:");
      expect(stateOf(m).fitLog.at(-1)).toMatchObject({ src: "life", what: "smaller", size: "medium", was: "big", why: "scene" });
      return;
    }
    throw new Error("no major roll in 80 seeds");
  });
});

describe("a run of the DM", () => {
  it("reads the scene, the draw and the story, and the event keeps its size and its purpose", () => {
    const m = world("walk", { tags: ["Romance", "School"] });
    const input = run(m, { event: { text: "A dog steals a glove.", size: "small" } });
    expect(input).toContain("The scene now: walk. It can carry a medium event at most.");
    expect(input).toContain("The story: romance, and it borders on everyday life, comedy, drama.");
    expect(input).toMatch(/Send a (small|medium) event/);
    expect(input).not.toContain("big = ");
    expect(stateOf(m)).toMatchObject({ event: { text: "A dog steals a glove.", size: "small", hard: false }, story: { type: "romance", by: "tags" } });
    expect(stateOf(m).event.gives).toBe(stateOf(m).fitLog.at(-1).gives);
    expect(stateOf(m).fitLog.at(-1)).toMatchObject({ src: "run", what: "sent", reason: "manual", kind: "walk", size: "small" });
  });
  it("a big one sent into a quiet scene waits off stage; the next runs hear of it and may drop it", () => {
    const m = world("walk");
    run(m, { event: { text: "The bridge falls.", size: "big" } });
    expect(stateOf(m)).toMatchObject({ event: null, later: { text: "The bridge falls." } });
    m.files["chats/c1.jsonl"] += JSON.stringify(msg(24, "char", "They walk on.")) + "\n";
    const input = run(m, { event: null, later: "drop" });
    expect(input).toContain("A big event waits off stage");
    expect(input).toContain("Not in this scene");
    expect(stateOf(m).later).toBeUndefined();
    expect(stateOf(m).fitLog.some((r: any) => r.src === "later" && r.what === "dropped")).toBe(true);
  });
  it("a scene that can carry it calls the DM once to ask if it still fits", () => {
    const later = { text: "The bridge falls.", n: 9 };
    const m = world("adventure", { state: { later, signs: 1, lastKey: "m21#0", levelKey: "m21#0" } });
    const scene = sceneOf(m.host.fs as any, "c1", talk(12) as any);
    expect(dueReason(normalizeState(stateOf(m), "c1"), talk(12) as any, scene as any)).toBe("later");
    const input = run(m, { event: null }, true);
    expect(input).toContain("This scene can. Send it as this run's event");
    expect(input).toContain("Send a big event");
    // kept, and not asked again in the same scene
    expect(stateOf(m).later).toMatchObject({ text: later.text, asked: "" });
    m.files["chats/c1.jsonl"] += JSON.stringify(msg(24, "char", "On.")) + "\n";
    expect(dueReason(normalizeState(stateOf(m), "c1"), [...talk(12), msg(24, "char", "On.")] as any, scene as any)).not.toBe("later");
    // sent now: it is the event, and nothing waits any more
    run(m, { event: { text: "The bridge falls under them.", size: "big" } });
    expect(stateOf(m)).toMatchObject({ event: { size: "big", hard: true } });
    expect(stateOf(m).later).toBeUndefined();
  });
  it("against a draw of none only a small one goes", () => {
    // stands on the seed: find a chat length whose automatic run draws none
    for (let n = 8; n < 60; n++) {
      const m = world("rest", { n });
      run(m, { event: { text: "A guest arrives.", size: "medium" } }, true);
      const row = stateOf(m).fitLog.at(-1);
      if (row.draw !== "none") continue;
      expect(row).toMatchObject({ what: "skipped", why: "draw", size: "medium" });
      expect(stateOf(m)).toMatchObject({ event: null, quietRuns: 1 });
      return;
    }
    throw new Error("no draw of none");
  });
  it("a small one the reply left out is not sent again", () => {
    const m = world("walk", { state: { event: { ...EVENT, hard: false, size: "small", sent: 1, after: "m3#0" } } });
    run(m, { delivered: false, event: null });
    expect(stateOf(m).event).toBe(null);
  });
  it("switched off, the run and the reply are as before", () => {
    const m = world("walk", { tags: ["Romance"], settings: { fit: false } });
    const input = run(m, { event: { text: "The bridge falls." } });
    expect(input).not.toContain("This run's event");
    expect(input).not.toContain("The story:");
    expect(stateOf(m).event).toMatchObject({ hard: true, sent: 0 });
    expect(stateOf(m).event.size).toBeUndefined();
    expect(stateOf(m).fitLog).toBeUndefined();
    expect(send(m)).toContain("[COMING NEXT: set it up in this reply]");
  });
});

describe("the type of the story", () => {
  it("is read from the cards' tags, the sharpest first", () => {
    expect(storyFromTags(["Female", "Slice of life", "Romance"])).toEqual({ type: "romance", near: ["everyday", "comedy", "drama"], by: "tags" });
    expect(storyFromTags(["romance", "Adventure", "Fantasy"])).toMatchObject({ type: "adventure", near: ["romance", "everyday", "drama", "comedy"] });
    expect(storyFromTags(["повсякдення", "комедія"])).toMatchObject({ type: "comedy" });
    expect(storyFromTags(["elf", "OC"])).toBe(null);
  });
  it("the DM names it when the tags do not", () => {
    const m = world("walk", { tags: ["elf"] });
    expect(run(m, { story: "Comedy" })).toContain("What kind of story this is has not been said yet.");
    expect(stateOf(m).story).toEqual({ type: "comedy", near: ["everyday", "romance", "drama"], by: "dm" });
  });
  it("the player's word stands, reaches every reply and can be taken back", () => {
    const m = world("walk", { tags: ["romance"], settings: { level: "chronicler" } });
    expect(send(m)).not.toContain("[The story:");
    const view = route(m, "PUT", "/world/fit", { chatId: "c1", story: { type: "comedy", near: ["drama", "comedy", "nonsense"] } }).json;
    expect(view.story).toEqual({ type: "comedy", near: ["drama"], by: "player" });
    expect(send(m)).toContain("[The story: comedy, bordering on drama. At stake in it: pride");
    expect(route(m, "PUT", "/world/fit", { chatId: "c1", story: null }).json.story).toMatchObject({ type: "romance", by: "tags" });
    expect(route(m, "PUT", "/world/fit", { chatId: "c1", story: { type: "saga" } }).status).toBe(400);
  });
  it("every type has neighbours that exist, and its line fits the room kept for it", () => {
    for (const [type, v] of Object.entries(STORY_TYPES) as any) {
      for (const n of v.near) expect(Object.keys(STORY_TYPES)).toContain(n);
      const near = Object.keys(STORY_TYPES).filter((x) => x !== type && x !== "any").sort((a, b) => b.length - a.length).slice(0, 4);
      expect(storyInsert({ type, near } as any).length / 3.5).toBeLessThan(STORY_TOKENS);
    }
    const m = world("walk", { state: { story: { type: "comedy", near: [], by: "player" } } });
    const own = (insertCeiling({ chatId: "c1" }, m.host as any) as any).ceilings.find((r: any) => r.id === "world story");
    expect(own.tokens).toBe(STORY_TOKENS);
    const rows = hookInsertBreakdown(m.host.fs as any, "c1", JSON.parse(m.files["chats/c1.meta.json"]!), 32000, null as any) as any[];
    expect(rows.find((r) => r.id === "world story")?.tokens).toBe(STORY_TOKENS);
  });
});

describe("the state and the sheet", () => {
  it("keeps what is known and drops what is not", () => {
    const s = normalizeState({ settings: { level: "director" }, later: { text: "x", gives: "gold" }, signs: 500, pick: { kind: "party" }, story: { type: "opera" }, fitLog: [{ src: "run", what: "sent", size: "huge", kind: "walk" }, { src: "?" }, 4] }, "c1") as any;
    expect(s.settings.fit).toBe(true);
    expect(s.later).toEqual({ text: "x", n: 0 });
    expect(s.signs).toBe(99);
    expect(s.pick).toBeUndefined();
    expect(s.story).toBeUndefined();
    expect(s.fitLog).toEqual([{ at: 0, n: 0, src: "run", what: "sent", kind: "walk" }]);
  });
  it("the view says the kind, what it carries and that a big one waits, never what it is", () => {
    const m = world("walk", { tags: ["comedy"], state: { later: { text: "The bridge falls.", n: 3 } } });
    const view = route(m, "GET", "/world/state", { chatId: "c1" }).json;
    const story = { type: "comedy", near: ["everyday", "romance", "drama"], by: "tags" };
    expect(view.fit).toEqual({ on: true, kind: "walk", by: "sensor", sensorKind: "walk", dmKind: null, max: "medium", why: "scene", story, autoStory: story, later: true });
    // the player's word goes over both, and the pickers still show what "automatic" would be
    const mine = route(m, "PUT", "/world/fit", { chatId: "c1", kind: "chase", story: { type: "horror" } }).json;
    expect(mine).toMatchObject({ kind: "chase", by: "player", sensorKind: "walk", story: { type: "horror", by: "player" }, autoStory: story });
    const fit = route(m, "GET", "/world/fit", { chatId: "c1" }).json;
    expect(JSON.stringify(fit)).not.toContain("bridge");
    expect(Object.keys(fit.kinds)).toHaveLength(27);
    expect(SIZES).toEqual(["small", "medium", "big"]);
  });
});
