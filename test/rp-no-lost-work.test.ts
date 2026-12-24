// What the app may not lose behind the user's back: chats that only look unused, and messages around an Undo.
import { describe, expect, it } from "bun:test";
import { chatToResume, isNotStarted } from "../src/lib/chat-list";
import { chatWritten, holdDelete, isHeld, putBack, withoutHeld, flushHeld } from "../src/lib/held-deletes";
import { needsPlayerName, personaForNewChat } from "../src/lib/new-chat";

const chat = (o: object = {}) => ({ id: "c", updatedAt: 1, messages: [], messageCount: 1, hasUser: false, parentChatId: null, branches: [], folderId: null, chatTags: [], authorNote: { text: "" }, ...o }) as any;

describe("chats that are not started", () => {
  it("is a chat that holds a greeting at most", () => {
    expect(isNotStarted(chat())).toBe(true);
    expect(isNotStarted(chat({ messageCount: 0 }))).toBe(true);
    expect(isNotStarted(chat({ messages: [{ role: "assistant" }] }))).toBe(true);
  });
  it.each([
    ["a branch", { parentChatId: "p" }],
    ["a chat with branches", { branches: [{ id: "b" }] }],
    ["a pinned chat", { pinned: true }],
    ["an archived chat", { archived: true }],
    ["a chat in a folder", { folderId: "f" }],
    ["a tagged chat", { chatTags: ["a"] }],
    ["a chat with an author's note", { authorNote: { text: "keep it slow" } }],
    ["a chat with a user turn", { hasUser: true }],
    ["a chat whose first line was just sent", { messages: [{ role: "user" }] }],
    ["a chat played on without a line", { messageCount: 3 }],
  ])("keeps %s out", (_name, o) => expect(isNotStarted(chat(o))).toBe(false));
  it("never counts a group chat", () => expect(isNotStarted(chat(), true)).toBe(false));
  it("continues the newest started chat, else the newest", () => {
    const old = chat({ id: "played", hasUser: true, updatedAt: 1 });
    const fresh = chat({ id: "fresh", updatedAt: 9 });
    expect(chatToResume([fresh, old])?.id).toBe("played");
    expect(chatToResume([fresh])?.id).toBe("fresh");
    expect(chatToResume([])).toBeNull();
  });
});

describe("messages waiting for Undo", () => {
  const m = (...ids: string[]) => ids.map((id) => ({ id }));
  it("an answer of the engine comes without them until they are written", async () => {
    let done!: () => void;
    const h = holdDelete("A", ["2"], () => new Promise((r) => { done = r; }));
    expect(withoutHeld("A", m("1", "2", "3"))).toEqual(m("1", "3"));
    expect(withoutHeld("B", m("1", "2"))).toEqual(m("1", "2"));
    h.commit();
    await Promise.resolve();
    expect(isHeld("A", "2")).toBe(true); // on its way: still hidden
    expect(h.undo()).toBe(false);
    done();
    await flushHeld("A");
    expect(isHeld("A", "2")).toBe(false);
  });
  it("a failed deletion shows them again and does not block the next one", async () => {
    holdDelete("A", ["1"], () => Promise.reject(new Error("offline")));
    let ran = false;
    holdDelete("A", ["2"], async () => { ran = true; });
    await flushHeld("A");
    expect(ran).toBe(true);
    expect(isHeld("A", "1")).toBe(false);
  });
  it("puts back only what was undone, in place", () => {
    const ids = new Set(["2"]);
    expect(putBack(m("1", "2", "3"), m("1", "3"), ids)).toEqual(m("1", "2", "3"));
    // 3 was deleted by a later deletion, 4 arrived, 0 is an older page
    expect(putBack(m("1", "2", "3"), m("0", "1", "4"), ids)).toEqual(m("0", "1", "2", "4"));
    expect(putBack(m("1", "2"), [], new Set(["1", "2"]))).toEqual(m("1", "2"));
  });
  it("knows which requests write to a chat", () => {
    expect(chatWritten("/chats/a%20b/send", "POST", "{}")).toBe("a b");
    expect(chatWritten("/chats/x?tail=5", undefined, undefined)).toBeNull();
    expect(chatWritten("/world/run", "POST", '{"chatId":"x"}')).toBe("x");
    expect(chatWritten("/world/rollback", "POST", '{"chatId":"x"}')).toBeNull();
    expect(chatWritten("/characters/x", "PUT", "{}")).toBeNull();
  });
});

describe("the player's name", () => {
  const p = (o: object) => ({ id: "you", name: "You", isDefault: true, binding: "none", boundCharacterIds: [], ...o }) as any;
  it("is asked for only while the shipped persona is called You", () => {
    expect(needsPlayerName(p({}))).toBe(true);
    expect(needsPlayerName(p({ name: "Ira" }))).toBe(false);
    expect(needsPlayerName(p({ id: "pers-1" }))).toBe(false);
    expect(needsPlayerName(undefined)).toBe(false);
  });
  it("belongs to the persona the chat will use", () => {
    const bound = p({ id: "b", name: "Nell", isDefault: false, binding: "character", boundCharacterIds: ["aria"] });
    expect(personaForNewChat([p({}), bound], "aria")?.id).toBe("b");
    expect(personaForNewChat([p({}), bound], "other")?.id).toBe("you");
  });
});
