// The Game Master item on the rail (#183): a direct link to the World section's DM destination, like Agents is to a Canvas board.
import { describe, expect, it } from "bun:test";

(globalThis as unknown as { window: unknown }).window ??= { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true } };
(globalThis as unknown as { CustomEvent: unknown }).CustomEvent ??= class { constructor(public type: string, public init?: unknown) {} };
const { SECTIONS, RAIL_SECTIONS, PHONE_MORE_TILES, itemActive, itemId, isLinkItem, sectionsFor, sectionItemOf } = await import("../src/components/shell/sections");
const { parseWorldTop, readWorldTop, writeWorldTop } = await import("../src/lib/world-nav");
const { RAIL_HUES } = await import("../src/components/shell/rail-hues");

const dm = SECTIONS.find((s) => s.worldTop === "dm")!;
const worlds = SECTIONS.find((s) => s.worldTop === "worlds")!;
const chatWorlds = SECTIONS.find((s) => s.worldTop === "chats")!;

describe("Game Master link", () => {
  it("is a World link with its own id, label, icon and hue", () => {
    expect(dm).toBeTruthy();
    expect(dm.key).toBe("world");
    expect(itemId(dm)).toBe("dm");
    expect(dm.labelKey).toBe("nav.gameMaster");
    expect(dm.tier).toBe("backstage");
    expect(RAIL_HUES[dm.hue]).toContain("text-");
    const ids = RAIL_SECTIONS.map(itemId);
    expect(ids).toContain("worlds");
    expect(ids).toContain("chat-worlds");
    // every rail item keeps a hue of its own
    expect(new Set(RAIL_SECTIONS.map((s) => s.hue)).size).toBe(RAIL_SECTIONS.length);
  });

  it("is a tile in the phone's All sections sheet, but never a section in menus that list sections", () => {
    expect(PHONE_MORE_TILES.map(itemId)).toContain("dm");
    expect(isLinkItem(dm)).toBe(true);
    expect(sectionsFor(["world"])).toEqual([chatWorlds]);
    expect(sectionItemOf("world")).toBe(chatWorlds);
    expect(sectionItemOf("world", undefined, "worlds")).toBe(worlds);
    expect(sectionItemOf("world", undefined, "dm")).toBe(dm);
  });

  it("marks each destination current only while that World destination is open", () => {
    expect(itemActive(dm, true, "links", "dm")).toBe(true);
    expect(itemActive(worlds, true, "links", "dm")).toBe(false);
    expect(itemActive(dm, true, "links", "chats")).toBe(false);
    expect(itemActive(worlds, true, "links", "worlds")).toBe(true);
    expect(itemActive(chatWorlds, true, "links", "chats")).toBe(true);
    expect(itemActive(dm, false, "links", "dm")).toBe(false);
  });

  it("the World tab is read safely and shared", () => {
    expect(parseWorldTop("dm")).toBe("dm");
    expect(parseWorldTop("nonsense")).toBe("chats");
    expect(parseWorldTop(null)).toBe("chats");
    writeWorldTop("worlds");
    expect(readWorldTop()).toBe("worlds");
    writeWorldTop("chats");
    expect(readWorldTop()).toBe("chats");
  });
});
