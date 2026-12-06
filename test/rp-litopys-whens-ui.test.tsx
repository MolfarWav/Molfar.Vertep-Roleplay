// #275: a merged fact and a merge proposal say where in the story their parts were told (`whens`, worked out in #153).
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { WhensLine } = await import("../src/components/library/ledger-facts");

describe("WhensLine (#275)", () => {
  it("lists each place: the scene, then the date (or the day) and the hour, ~ for an approximate one", () => {
    const html = renderToStaticMarkup(
      <WhensLine whens={[{ scene: 1, of: 4, day: 2, time: "14:10" }, { scene: 3, of: 4, date: "2026-03-04", day: 5, time: "09:00", approx: true }, { chapter: "", day: 7 }]} />,
    );
    expect(html).toContain('data-testid="fact-whens"');
    expect(html).toContain("Told: scene 1, day 2 14:10 · scene 3, 2026-03-04 ~09:00 · day 7");
  });
  it("shows nothing when nothing is known", () => {
    expect(renderToStaticMarkup(<WhensLine whens={[]} />)).toBe("");
    expect(renderToStaticMarkup(<WhensLine />)).toBe("");
    expect(renderToStaticMarkup(<WhensLine whens={[{ chapter: "c1" }]} />)).toBe("");
  });
});
