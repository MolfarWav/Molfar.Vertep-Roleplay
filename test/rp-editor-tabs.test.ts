import { describe, expect, it } from "bun:test";
import { EDITOR_TABS, TAB_PANELS, panelStep, tabOfPanel } from "../src/lib/editor-tabs";

describe("the card editor's tabs", () => {
  it("holds every panel once", () => {
    expect(EDITOR_TABS.flatMap((tab) => [...TAB_PANELS[tab]]).sort()).toEqual([
      "advanced", "colors", "core", "dialogue", "gallery", "lorebook",
      "memory", "profile", "regex", "relations", "soul", "sprites", "voice",
    ]);
  });

  it("maps every old tab to the tab that holds it now", () => {
    const held: Record<string, string> = {
      core: "core", dialogue: "core",
      profile: "profile", relations: "profile", soul: "soul", memory: "memory", lorebook: "lorebook",
      advanced: "advanced", regex: "advanced", colors: "look", sprites: "look", gallery: "look", voice: "look",
    };
    for (const [panel, tab] of Object.entries(held)) expect(tabOfPanel(panel), panel).toBe(tab);
  });

  it("opens a tab name itself, and Core for anything unknown", () => {
    expect(tabOfPanel("look")).toBe("look");
    // the last tab of the six-tab row: older links still name it
    expect(tabOfPanel("more")).toBe("advanced");
    expect(tabOfPanel(null)).toBe("core");
    expect(tabOfPanel("nope")).toBe("core");
  });

  it("steps through a tab's panels with the arrow keys", () => {
    expect(panelStep(TAB_PANELS.look, "sprites", "ArrowRight")).toBe("gallery");
    expect(panelStep(TAB_PANELS.look, "voice", "ArrowRight")).toBe("sprites");
    expect(panelStep(TAB_PANELS.core, "dialogue", "ArrowLeft")).toBe("core");
    expect(panelStep(TAB_PANELS.look, "sprites", "End")).toBe("voice");
    expect(panelStep(TAB_PANELS.look, "sprites", "a")).toBeUndefined();
  });

  it("steps through the seven tabs too", () => {
    expect(panelStep(EDITOR_TABS, "advanced", "ArrowRight")).toBe("core");
    expect(panelStep(EDITOR_TABS, "core", "End")).toBe("advanced");
  });
});
