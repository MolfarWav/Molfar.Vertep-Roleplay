// The lock on a worn thing and on the place of the scene (#706), as static markup.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Clock, DashItem } from "../src/lib/dashboard";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { SlotControls, SlotRows } = await import("../src/components/dashboard/dash-wardrobe");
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
    const html = renderToStaticMarkup(<SlotRows items={[item(true), { id: "o2", kind: "wear", text: "boots", slot: "feet" }]} />);
    expect(html.match(/aria-label="Locked"/g)).toHaveLength(1);
  });
});

describe("the lock on the place", () => {
  const clock: Clock = { day: 1, time: "10:00", minutes: 0, band: "morning", place: "the kitchen", weather: null };
  it("shows beside the place only while it is on", () => {
    expect(renderToStaticMarkup(<SceneBlock clock={{ ...clock, placeLock: true }} />)).toContain("dash-place-locked");
    expect(renderToStaticMarkup(<SceneBlock clock={clock} />)).not.toContain("dash-place-locked");
  });
});
