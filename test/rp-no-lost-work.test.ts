// What the app may not lose behind the user's back: chats the boot sweep takes for abandoned, and messages around an Undo.
import { describe, expect, it } from "bun:test";
import { ABANDONED_AFTER_MS, isAbandonedChat } from "../src/lib/abandoned-chat";
import { chatWritten, holdDelete, isHeld, putBack, withoutHeld, flushHeld } from "../src/lib/held-deletes";

const now = 10 * ABANDONED_AFTER_MS;
const meta = (o: object = {}) => ({ id: "c", title: "t", characterId: "x", groupId: null, createdAt: 0, messageCount: 1, hasUser: false, ...o }) as any;

describe("the boot sweep", () => {
  it("takes a chat that holds a greeting and nobody touched for a day", () => {
    expect(isAbandonedChat(meta(), now)).toBe(true);
    expect(isAbandonedChat(meta({ messageCount: 0 }), now)).toBe(true);
  });
  it.each([
    ["a branch", { parentChatId: "p" }],
    ["a group chat", { groupId: "g", characterId: null }],
    ["a pinned chat", { pinned: true }],
    ["an archived chat", { archived: true }],
    ["a chat in a folder", { folderId: "f" }],
    ["a tagged chat", { chatTags: ["a"] }],
    ["a chat with its own lorebook", { lorebookIds: ["b"] }],
    ["a chat with an author's note", { authorNoteObject: { text: "keep it slow" } }],
    ["a chat made a moment ago on another device", { createdAt: now - 60_000 }],
    ["a chat with a user turn", { hasUser: true }],
    ["a chat that was played", { messageCount: 2 }],
    ["a chat that was written to", { tainted: true }],
    ["a chat whose transcript was not read", { messageCount: undefined }],
  ])("keeps %s", (_name, o) => expect(isAbandonedChat(meta(o), now)).toBe(false));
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
