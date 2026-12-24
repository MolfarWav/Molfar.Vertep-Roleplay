// "Write for me" results and unsent messages go back to their own chat's composer, never over
// newer typing (Discord tracker BUG-015, BUG-016; GitHub #29, #30).
import { beforeAll, beforeEach, describe, expect, it } from "bun:test";

const store = new Map<string, string>();
let fetchImpl: (url: string, init?: RequestInit) => Promise<Response> = () => Promise.reject(new Error("offline"));
let useApp: any;
let drafts: any;

beforeAll(async () => {
  (globalThis as any).location ??= { pathname: "/app/user/roleplay/", origin: "http://localhost", href: "http://localhost/app/user/roleplay/" };
  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  (globalThis as any).requestAnimationFrame ??= (fn: () => void) => setTimeout(fn, 0);
  (globalThis as any).fetch = (url: string, init?: RequestInit) => fetchImpl(String(url), init);
  useApp = (await import("../src/lib/store")).useApp;
  drafts = await import("../src/lib/drafts");
});

const chat = (id: string) => ({ id, characterId: null, title: id, messages: [], presetId: null, personaId: null, lorebookIds: [], createdAt: 0, updatedAt: 0 });
function deferred() {
  let resolve!: (r: Response) => void;
  const promise = new Promise<Response>((r) => { resolve = r; });
  return { promise, resolve };
}
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });

describe("composer fills", () => {
  it("a fill goes in only over the draft it started from", () => {
    expect(drafts.fillAction("", "")).toBe("put");
    expect(drafts.fillAction("old", "old")).toBe("put");
    expect(drafts.fillAction("old", "old and more")).toBe("offer");
    expect(drafts.fillAction("", "typed meanwhile")).toBe("offer");
  });

  it("a late impersonation result is kept for its own chat with the draft it started from", async () => {
    useApp.setState({ chats: [chat("A"), chat("B")], composerDrafts: {}, streaming: null });
    store.set(drafts.draftKey("A"), "half a thought");
    const a = deferred();
    const b = deferred();
    fetchImpl = (url) => (url.includes("/chats/A/") ? a.promise : b.promise);
    useApp.getState().impersonate("A");
    // the user moves to B and asks there too
    useApp.getState().impersonate("B");
    expect(useApp.getState().streaming?.chatId).toBe("B");
    // A lands first: B's "writing" state stays
    a.resolve(json({ text: "A's line" }));
    await new Promise((r) => setTimeout(r, 10));
    expect(useApp.getState().streaming?.chatId).toBe("B");
    b.resolve(json({ text: "B's line" }));
    await new Promise((r) => setTimeout(r, 10));
    expect(useApp.getState().streaming).toBeNull();
    const fills = useApp.getState().composerDrafts;
    expect(fills.A).toMatchObject({ chatId: "A", text: "A's line", base: "half a thought", kind: "impersonate" });
    expect(fills.B).toMatchObject({ chatId: "B", text: "B's line", base: "", kind: "impersonate" });
    // taking A's fill leaves B's
    useApp.getState().dropComposerDraft("A", fills.A.id);
    expect(Object.keys(useApp.getState().composerDrafts)).toEqual(["B"]);
    // an older id does not drop a newer fill
    useApp.getState().dropComposerDraft("B", "stale");
    expect(Object.keys(useApp.getState().composerDrafts)).toEqual(["B"]);
  });

  it("a send refused before it starts says not-sent", async () => {
    useApp.setState({ chats: [chat("A")], streaming: { chatId: "A", messageId: "x", full: "", shown: 0, startedAt: 0 } });
    expect(await useApp.getState().sendMessage("A", "hello")).toBe("not-sent");
    expect(await useApp.getState().sendMessage("missing", "hello")).toBe("not-sent");
  });

  it("a send whose request fails before the engine stored it says not-sent", async () => {
    useApp.setState({ chats: [chat("A")], streaming: null });
    fetchImpl = () => Promise.reject(new Error("offline"));
    expect(await useApp.getState().sendMessage("A", "lost words")).toBe("not-sent");
  });
});

// Deleted messages leave the screen at once and the disk when the notice with Undo closes (lib/held-deletes.ts).
describe("deleted messages can be put back", () => {
  const msg = (id: string) => ({ id, role: "char", content: id, swipes: [{ content: id }], activeSwipe: 0, createdAt: 0 });
  const ids = () => useApp.getState().chats[0].messages.map((m: any) => m.id);
  let calls: string[] = [];
  let held: any;
  beforeEach(async () => {
    held = await import("../src/lib/held-deletes");
    calls = [];
    fetchImpl = (url, init) => { calls.push(`${init?.method ?? "GET"} ${url.replace(/^.*\/ext/, "")}`); return Promise.resolve(json({ chats: [] })); };
    useApp.setState({ chats: [{ ...chat("D"), messages: ["m1", "m2", "m3", "m4"].map(msg) }], streaming: null });
  });
  const writes = () => calls.filter((c) => c.startsWith("DELETE"));

  it("one message, the ones below, and a cut: off the screen, nothing written yet", async () => {
    useApp.getState().deleteMessage("D", "m2", "this");
    expect(ids()).toEqual(["m1", "m3", "m4"]);
    useApp.getState().deleteMessage("D", "m3", "below");
    expect(ids()).toEqual(["m1", "m3"]);
    expect(writes()).toEqual([]);
    expect(held.isHeld("D", "m2")).toBe(true);
    await held.flushHeld("D");
    // in the order they were made, and the screen's list is free again
    expect(writes().map((c) => c.replace(/^.*messages/, ""))).toEqual(["/m2?scope=one", "/m3?scope=below"]);
    expect(held.isHeld("D", "m2")).toBe(false);
  });

  it("Undo brings them back to their places and writes nothing", async () => {
    const { toast } = await import("sonner");
    useApp.getState().deleteMessages("D", ["m3", "m4"]);
    expect(ids()).toEqual(["m1", "m2"]);
    const notice: any = toast.getHistory().at(-1);
    notice.action.onClick();
    expect(ids()).toEqual(["m1", "m2", "m3", "m4"]);
    await held.flushHeld("D");
    expect(writes()).toEqual([]);
  });

  it("a whole chat is two requests, not one per message", async () => {
    useApp.getState().deleteMessages("D", ["m1", "m2", "m3", "m4"]);
    expect(ids()).toEqual([]);
    await held.flushHeld("D");
    expect(writes().map((c) => c.replace(/^.*messages/, ""))).toEqual(["/m1?scope=below", "/m1?scope=one"]);
  });

  it("anything written to the chat waits until the deletion is on the disk", async () => {
    useApp.getState().deleteMessage("D", "m4", "this");
    const { j } = await import("../src/lib/engine");
    await j("/chats/D/send", { method: "POST", body: "{}" });
    const order = calls.filter((c) => !c.startsWith("GET")).map((c) => c.replace(/^(\w+).*\/(\w+)(\?.*)?$/, "$1 $2"));
    expect(order).toEqual(["DELETE m4", "POST rollback", "POST send"]);
  });
});

// "Reset look and local settings" resets the settings its dialog lists and keeps everything the user made (shortcuts,
// tags, own themes, folders, backgrounds, connection profiles, canvas boards, voices): these are written through to the
// engine, so emptying them deleted them for good. Lives here, not in a file of its own:
// every test file that loads the store adds one "location is not defined" error to the full run.
describe("reset look and local settings", () => {
  it("resets the look, keeps everything the user made, goes Home", async () => {
    fetchImpl = () => Promise.resolve(json({}));
    const folder = { id: "f1", name: "Fantasy", color: "#8ec9a8" };
    const background = { id: "b1", name: "Forest", url: "/x.png", type: "image", folderId: null, fitting: "cover" };
    const profile = { id: "p1", name: "Cheap", modelId: "m" };
    const own = { ...useApp.getState().themes[0], id: "mine", name: "Mine", builtin: false };
    const board = { placed: ["a"], positions: { a: { x: 1, y: 2 } } };
    const qr = [{ id: "q1", name: "Set", replies: [] }];
    const tags = [{ id: "t1", name: "Tag", color: "#fff", textColor: "#000", visible: true, asFolder: false, order: 0 }];
    useApp.setState((s: any) => ({
      settings: { ...s.settings, fontScale: 150, customCss: "body{}", activeThemeId: "mine", canvasBoard: board, tts: { ...s.settings.tts, charVoices: { c1: "aria" } } },
      themes: [...s.themes, own],
    }));
    useApp.setState({
      folders: [folder],
      backgrounds: [background],
      connectionProfiles: [profile],
      qrSets: qr,
      tags,
      view: "characters",
    });
    useApp.getState().resetAll();
    const st = useApp.getState();
    expect(st.settings).toMatchObject({ fontScale: 100, customCss: "", activeThemeId: "theme_vertep", canvasBoard: board });
    expect(st.settings.tts.charVoices).toEqual({ c1: "aria" });
    expect(st.themes.filter((x: any) => x.id === "mine")).toEqual([own]);
    expect(st.qrSets).toEqual(qr);
    expect(st.tags).toEqual(tags);
    expect(st.folders).toEqual([folder]);
    expect(st.backgrounds).toEqual([background]);
    expect(st.connectionProfiles).toEqual([profile]);
    expect(st.view).toBe("home");
    // the library write-through is debounced (500 ms): let it run while this file's fetch exists
    await new Promise((r) => setTimeout(r, 700));
  });
});
