// The engine's bare "not allowed for this app" (a copy of Roleplay it does not count as official) is told in words that
// can help: an update cannot make an edited copy official, the switch on the app's page on Home can (Molfar.Vertep#783).
import { afterEach, describe, expect, it } from "bun:test";
import { askMolfar, openSettingsTab, openShellApp } from "../src/lib/shell-bridge";

const g = globalThis as { window?: unknown };
afterEach(() => {
  delete g.window;
});

const refuse = (why: string) => () => Promise.reject(new Error(why));
const reasonOf = (p: Promise<unknown>) => p.then(() => "opened", (e: Error) => e.message);

describe("a refused shell action", () => {
  it("names the place and the switch, and no longer sends the user to an update", async () => {
    const no = refuse("not allowed for this app");
    g.window = { chrysalisShell: { askMolfar: no, openApp: no, openSettingsTab: no } };
    const said = await Promise.all([reasonOf(askMolfar("hi")), reasonOf(openShellApp("social")), reasonOf(openSettingsTab("memory"))]);
    for (const text of said) {
      expect(text).toContain("Links to Settings and Molfar");
      expect(text).not.toContain("{where}");
      expect(text.toLowerCase()).not.toContain("update");
    }
    expect(said[1]).toContain("other apps");
  });

  it("keeps any other reason as the engine gave it", async () => {
    g.window = { chrysalisShell: { askMolfar: refuse("too many requests") } };
    expect(await reasonOf(askMolfar("hi"))).toBe("too many requests");
  });
});
