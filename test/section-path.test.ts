import { describe, expect, it } from "bun:test";
import { closeSection, openSection, type SectionPath } from "../src/lib/section-path";

describe("nested section path", () => {
  it("opens sections as a stack and closes back to the parent", () => {
    let path: SectionPath = { drawer: null, drawerParents: [] };
    path = openSection(path, "characters");
    expect(path).toEqual({ drawer: "characters", drawerParents: [] });

    path = openSection(path, "lorebooks");
    expect(path).toEqual({ drawer: "lorebooks", drawerParents: ["characters"] });
    path = closeSection(path);
    expect(path).toEqual({ drawer: "characters", drawerParents: [] });
  });

  it("returns to an existing ancestor without duplicating it", () => {
    const path = openSection(
      { drawer: "lorebooks", drawerParents: ["characters", "world"] },
      "characters",
    );
    expect(path).toEqual({ drawer: "characters", drawerParents: [] });
  });

  it("closes the root section to an empty path", () => {
    expect(closeSection({ drawer: "characters", drawerParents: [] })).toEqual({ drawer: null, drawerParents: [] });
  });
});
