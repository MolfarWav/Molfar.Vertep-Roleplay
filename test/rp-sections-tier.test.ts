// The tier of every section (#448, T2): the rail's groups follow the tiers, so a group never mixes the lobby and Backstage.
import { describe, expect, it } from "bun:test";
import { CHAT_MENU_TILES, PHONE_MORE_TILES, RAIL_SECTIONS, SECTIONS, itemId, sectionGroups } from "../src/components/shell/sections";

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

describe("the chat Menu's Go to on a phone (Molfar.Vertep#511)", () => {
  it("offers every section the More sheet offers, and Characters", () => {
    const menu = CHAT_MENU_TILES.map(itemId);
    for (const tile of PHONE_MORE_TILES) expect(menu).toContain(itemId(tile));
    expect(menu).toContain("characters");
    expect(menu).not.toContain("home");
    expect(menu).not.toContain("chats");
  });
});
