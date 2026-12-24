// The lock on a worn thing and on the place of the scene (#706), as static markup.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Clock, DashItem } from "../src/lib/dashboard";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { SlotControls, OutfitFigure, freshNames, outfitRows } = await import("../src/components/dashboard/dash-wardrobe");
const { SceneBlock } = await import("../src/components/dashboard/dash-common");

const item = (lock?: boolean): DashItem => ({ id: "o1", kind: "wear", text: "red dress", slot: "full", ...(lock ? { lock } : {}) });
const act = async () => true;

describe("the lock on a garment", () => {
  it("the edit row says whether it is on, and names the garment", () => {
    const button = (html: string) => /<button[^>]*data-testid="dash-item-lock"[^>]*>.*?<\/button>/.exec(html)?.[0] ?? "";
    const open = button(renderToStaticMarkup(<SlotControls name="Aria" item={item()} act={act} />));
    expect(open).toContain('aria-pressed="false"');
    expect(open).toContain("Lock: red dress");
    const shut = button(renderToStaticMarkup(<SlotControls name="Aria" item={item(true)} act={act} />));
    expect(shut).toContain('aria-pressed="true"');
    expect(shut).toContain("Locked");
  });
  it("the card marks a locked garment, and only that one", () => {
    const html = renderToStaticMarkup(<OutfitFigure {...outfitRows([item(true), { id: "o2", kind: "wear", text: "boots", slot: "feet" }], [], new Set(), null)} />);
    expect(html.match(/aria-label="Locked"/g)).toHaveLength(1);
  });
});

describe("the figure on the Dashboard", () => {
  const card = { v: 1 as const, slots: { full: [{ id: "w1", label: "Red dress", shape: "robe" }], hair: [{ id: "w2", label: "ginger braid" }] } };
  const char = { outfit: "red dress, boots", holding: "lantern", prev: { outfit: "red dress", holding: null } } as unknown as Parameters<typeof freshNames>[0];
  it("dresses in what is worn and held, with the card's hair and the shape picked there", () => {
    const rows = outfitRows([item(), { id: "o2", kind: "wear", text: "boots", slot: "feet" }], ["lantern"], freshNames(char), card);
    const html = renderToStaticMarkup(<OutfitFigure {...rows} />);
    expect([...html.matchAll(/data-garment="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(["feet.ankl", "full.robe", "hair.bra", "held.lan"]);
    // hair is on the figure only
    expect(html).not.toContain(">Hair<");
    expect(rows.worn.map((r) => [r.label, !!r.fresh])).toEqual([["red dress", false], ["boots", true]]);
    expect(rows.held[0]?.fresh).toBe(true);
  });
  it("nothing is new when the reply before recorded no clothes", () => {
    expect(freshNames({ ...char, prev: null } as typeof char).size).toBe(0);
  });
});

describe("the lock on the place", () => {
  const clock: Clock = { day: 1, time: "10:00", minutes: 0, band: "morning", place: "the kitchen", weather: null };
  it("shows beside the place only while it is on", () => {
    expect(renderToStaticMarkup(<SceneBlock clock={{ ...clock, placeLock: true }} />)).toContain("dash-place-locked");
    expect(renderToStaticMarkup(<SceneBlock clock={clock} />)).not.toContain("dash-place-locked");
  });
});
