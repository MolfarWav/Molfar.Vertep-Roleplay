// A hard event is set up one reply before it lands (Molfar.Vertep#606): the two notes on two replies in a row with no
// DM run in between, swipes and failed replies, the DM not replacing it, the switches and the mark under the reply.
import { describe, expect, it } from "bun:test";
import { applyLevel, dmInput, emptyState, handleRoute, leadUpOf, llmRequest } from "../plugins/world/plugin.js";

function memHost(files: Record<string, string> = {}) {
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
    llm: { request: () => {}, results: {} },
  };
  return { host, files };
}

const msg = (i: number, role: string, text: string) => ({ id: "m" + i, role, name: role === "user" ? "Taras" : "Odarka", text, swipe: 0 });
const STORY = [msg(0, "char", "Odarka stirs the pot."), msg(1, "user", "Who lives up the pass?")];
const EVENT = { text: "A knock at the door.", hard: true, sent: 0, retried: false };
const chat = (msgs: object[]) => msgs.map((m) => JSON.stringify(m)).join("\n") + "\n";
const world = (extra: Record<string, unknown> = {}, settings: Record<string, unknown> = {}) => memHost({
  "chats/c1.meta.json": JSON.stringify({ id: "c1", title: "The Pass", characterId: "odarka", userName: "Taras", model: "c/chat" }),
  "chats/c1.jsonl": chat(STORY),
  "characters/odarka/card.json": JSON.stringify({ name: "Odarka" }),
  "settings.json": JSON.stringify({ model: "c/default" }),
  "world/state/c1.json": JSON.stringify({ ...emptyState("c1"), settings: { level: "director", everyN: 5, stagnation: 6, onTransition: true, insert: true, ...settings }, event: EVENT, ...extra }),
});
type World = ReturnType<typeof world>;
const state = (m: World) => JSON.parse(m.files["world/state/c1.json"]!);
const send = (m: World, op = "send") => {
  const out = llmRequest({ key: "reply", request: { sessionId: "c1", messages: [{ role: "user", content: "We go." }] }, turn: { op } }, m.host) as any;
  return out ? String(out.messages.at(-1).content) : "";
};
/** The replies and lines of the player that follow STORY. */
const story = (m: World, ...more: object[]) => { m.files["chats/c1.jsonl"] = chat([...STORY, ...more]); };
const REPLY = msg(2, "char", "Boots on the path outside.");
const LINE = msg(3, "user", "Did you hear that?");
// not a "[WORLD EVENT" head: presets read that one as happening now
const SEED = "[COMING NEXT: set it up in this reply]";
const LAND = "[WORLD EVENT: must happen in this reply]";

describe("two replies in a row", () => {
  it("first the set-up, then the event, and the pause counts from the event", () => {
    const m = world();
    expect(send(m)).toContain(SEED);
    expect(state(m).event).toMatchObject({ sent: 0, seedAfter: "m1#0" });
    expect(state(m).breath).toBeUndefined();
    story(m, REPLY, LINE);
    const second = send(m);
    expect(second).toContain(LAND);
    expect(second).not.toContain(SEED);
    expect(SEED).not.toContain("WORLD EVENT");
    expect(state(m).event).toMatchObject({ sent: 1, after: "m3#0" });
    expect(state(m).breath).toEqual({ after: "m3#0" });
  });

  it("a swipe of the set-up sets it up again; a swipe of the event reply sends the event again", () => {
    const m = world();
    send(m);
    story(m, REPLY);
    expect(send(m, "swipe")).toContain(SEED);
    story(m, REPLY, LINE);
    expect(send(m)).toContain(LAND);
    story(m, REPLY, LINE, msg(4, "char", "A knock."));
    const again = send(m, "swipe");
    expect(again).toContain(LAND);
    expect(state(m).event.seedAfter).toBe("m1#0");
  });

  it("one swipe of the set-up and one of the event keep the event", () => {
    const m = world();
    send(m);
    story(m, REPLY);
    send(m, "swipe");
    story(m, REPLY, LINE);
    send(m);
    story(m, REPLY, LINE, msg(4, "char", "A knock."));
    expect(send(m, "swipe")).toContain(LAND);
    expect(state(m).event).toMatchObject({ seedSwiped: 1, swiped: 1 });
  });

  it("a set-up whose reply never came is sent again", () => {
    const m = world();
    send(m);
    expect(send(m)).toContain(SEED);
  });

  it("swiped away twice, the event is dropped", () => {
    const m = world();
    send(m);
    story(m, REPLY);
    expect(send(m, "swipe")).toContain(SEED);
    expect(send(m, "swipe")).not.toContain(SEED);
    expect(state(m).event).toBeNull();
  });

  it("a running pause holds the set-up too", () => {
    const m = world({ breath: { after: "m1#0" } });
    story(m, REPLY, LINE);
    expect(send(m)).not.toContain(SEED);
    expect(state(m).event.seedAfter).toBeUndefined();
  });
});

describe("the DM does not take it back", () => {
  const seeded = () => ({ ...emptyState("c1"), event: { ...EVENT, seedAfter: "m1#0" } });

  it("a run between the two replies keeps the event and does not judge it", () => {
    const st = seeded();
    applyLevel(st as never, { delivered: false, event: { text: "Another." } }, { level: "director", direction: null, now: 1 });
    expect(st.event).toMatchObject({ text: EVENT.text, seedAfter: "m1#0" });
  });

  it("a missed event can be replaced as before", () => {
    const st = seeded();
    st.event = { ...st.event, retried: true };
    applyLevel(st as never, { event: { text: "Another." } }, { level: "director", direction: null, now: 1 });
    expect(st.event).toMatchObject({ text: "Another.", sent: 0 });
    expect((st.event as { seedAfter?: string }).seedAfter).toBeUndefined();
  });

  it("the run is told it lands next", () => {
    const input = dmInput({ cards: [], userName: "Taras", entities: [], msgs: [], level: "director", fronts: [], event: { ...EVENT, seedAfter: "m1#0" } } as never);
    expect(input).toContain("it lands in the next reply: A knock at the door.");
    expect(input).not.toContain("replace it with a better one");
  });
});

describe("where it is off", () => {
  it("Total chaos, soft news, the chat's switch and the profile's option", () => {
    expect(leadUpOf({ base: "chaos", options: { leadUp: true } }, { leadUp: "on" })).toBe(false);
    expect(leadUpOf({ base: "living", options: {} }, {})).toBe(false);
    expect(leadUpOf({ base: "director", options: {} }, {})).toBe(true);
    expect(leadUpOf({ base: "director", options: { leadUp: false } }, {})).toBe(false);
    expect(leadUpOf({ base: "director", options: { leadUp: false } }, { leadUp: "on" })).toBe(true);
    expect(send(world({}, { level: "chaos" }))).toContain(LAND);
    expect(send(world({}, { leadUp: "off" }))).toContain(LAND);
  });
});

describe("what the player sees", () => {
  const route = (m: World, method: string, path: string, body?: unknown, query: Record<string, string> = {}) => (handleRoute({ method, path, query, body } as never, m.host as never) as any).json;
  const view = (m: World) => route(m, "GET", "/world/state", undefined, { chatId: "c1" });
  const marks = (m: World) => route(m, "GET", "/world/dice", undefined, { chatId: "c1" });

  it("the stage in the sheet and a mark per reply, with nothing of the event", () => {
    const m = world();
    expect(view(m)).toMatchObject({ leadUp: true, eventStage: "seed" });
    send(m);
    expect(view(m)).toMatchObject({ eventStage: "land" });
    story(m, REPLY, LINE);
    send(m);
    expect(view(m).eventStage).toBeUndefined();
    const rolls = marks(m).rolls;
    expect(rolls.map((r: any) => [r.kind, r.stage, r.inserted])).toEqual([["event", "seed", true], ["event", "land", true]]);
    expect(JSON.stringify(rolls)).not.toContain("knock");
  });

  it("the switches are saved; the mark is off until asked for", () => {
    const m = world();
    expect(marks(m).leadShow).toBe(false);
    const saved = route(m, "PUT", "/world/settings", { chatId: "c1", leadUp: false, leadShow: true });
    expect(saved.settings).toMatchObject({ leadUp: "off", leadShow: true });
    expect(saved.leadUp).toBe(false);
    expect(marks(m).leadShow).toBe(true);
  });

  it("levels with no hard events show no switch", () => {
    expect(view(world({}, { level: "chaos" })).leadUp).toBeUndefined();
    expect(view(world({}, { level: "living" })).leadUp).toBeUndefined();
  });
});
