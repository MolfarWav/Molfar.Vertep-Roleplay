// The tier of every section (#448, T2): the rail's groups follow the tiers, so a group never mixes the lobby and Backstage.
import { describe, expect, it } from "bun:test";

(globalThis as unknown as { location: unknown }).location ??= { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { PHONE_MORE_TILES, RAIL_SECTIONS, SECTIONS, itemId, sectionGroups } = await import("../src/components/shell/sections");
const { HUBS, hubItem } = await import("../src/components/shell/hubs");
const { hubTiles } = await import("../src/components/shell/all-sections-sheet");
type HubItemId = import("../src/components/shell/hubs").HubItemId;

describe("section tiers", () => {
  it("every section has a tier, and the Stage is not a section", () => {
    for (const s of SECTIONS) expect(["playbill", "backstage"]).toContain(s.tier);
  });

  it("a rail group holds one tier", () => {
    for (const g of sectionGroups()) expect(new Set(g.map((s) => s.tier)).size).toBe(1);
  });

  it("the lobby comes first on the rail, Backstage after it", () => {
    const tiers = RAIL_SECTIONS.map((s) => s.tier);
    expect(tiers.indexOf("backstage")).toBeGreaterThan(tiers.lastIndexOf("playbill"));
  });

  it("the rail's lobby is Home, Chats and the people", () => {
    const lobby = RAIL_SECTIONS.filter((s) => s.tier === "playbill").map(itemId);
    expect(lobby).toEqual(["home", "chats", "characters", "groups", "marketplace", "personas", "worlds"]);
  });
});

describe("the four groups of sections (rail and phone)", () => {
  const ids = HUBS.flatMap((h) => h.items as readonly HubItemId[]);

  it("hold every section but Home, each once", () => {
    const sections = ids.filter((id) => !id.startsWith("new-"));
    expect(new Set(ids).size).toBe(ids.length);
    expect([...sections].sort()).toEqual(SECTIONS.map(itemId).filter((id) => id !== "home").sort());
    for (const id of ids) expect(hubItem(id), id).toBeTruthy();
  });

  it("the phone's sheet leaves out what the tab bar shows, but not in a chat, where the bar is hidden (Molfar.Vertep#511)", () => {
    const tiles = (inChat: boolean) => HUBS.flatMap((h) => hubTiles(h, inChat));
    for (const tile of PHONE_MORE_TILES) expect(tiles(false)).toContain(itemId(tile) as HubItemId);
    for (const id of ["chats", "characters"] as const) {
      expect(tiles(false)).not.toContain(id);
      expect(tiles(true)).toContain(id);
    }
  });
});
