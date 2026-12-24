// The Memory tab and the Profile tab on a card that sends a Summary (Molfar.Vertep#678), rendered to static markup: the story's text behind a
// fold, a proposal inside its paragraph, where an accepted block goes, the notice about lost sentences, and the Profile's line about the stories.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { t } = await import("../src/lib/i18n");
const { GrowthBody, SECTION_ORDER } = await import("../src/components/character/memory-growth");
const { lostGrowth } = await import("../src/components/character/memory-growth-summary");
const { summaryStories } = await import("../src/components/profile/profile-summary");
type GrowthEntry = import("../src/components/character/memory-api").GrowthEntry;
type GrowthView = import("../src/components/character/memory-api").GrowthView;

const tt = ((key: never, vars?: never) => t(key, "en", vars)) as Parameters<typeof GrowthBody>[0]["t"];
const WAS = "Mira decides for everyone.";
const entry = (id: string, over: Partial<GrowthEntry> = {}): GrowthEntry => ({ id, section: "personality", kind: "changed", text: `text ${id}`, quote: WAS, on: true, state: "accepted", origin: "agent", at: 1, ...over });
const cite = { field: "personality" as const, before: "", quote: WAS, after: " She never says sorry.", tokens: 6, summary: true as const };
const view = (entries: GrowthEntry[], over: Partial<GrowthView> = {}, enabled = true): GrowthView => ({
  growth: { v: 2, next: 9, entries, inject: { enabled, maxTokens: 1500 } },
  sections: [...SECTION_ORDER],
  tokens: { used: 40, room: 1500, sent: 1, omitted: 0, live: entries.length },
  cites: { g1: cite },
  placed: ["g1"],
  summary: { count: 1, tokens: 12, people: [{ name: "", pieces: [{ text: "Mira asks first.", was: WAS, ids: ["g1"] }, { text: " She never says sorry." }] }] },
  ...over,
});
const chats = { chatId: null, title: "", chats: [], onPick: () => {}, onAll: () => {} };
const render = (data: GrowthView, props: Partial<Parameters<typeof GrowthBody>[0]> = {}) => renderToStaticMarkup(<GrowthBody card={{ id: "mira", name: "Mira" }} data={data} t={tt} act={async () => true} busy={false} onFindAll={() => {}} {...props} />);

describe("the Summary of the story", () => {
  it("is a closed fold that says how much was replaced and what it adds", () => {
    const html = render(view([entry("g1")]));
    expect(html).toContain("Summary in this story");
    expect(html).toContain("1 sentence replaced · +12 tokens");
  });
  it("asks for a chat while all of them are shown", () => {
    const html = render(view([entry("g1")]), { view: chats });
    expect(html).toContain("mem-grow-summary-pick");
    expect(html).not.toContain("fold-mem-grow-summary");
  });
  it("is not there when nothing was replaced, the lists are sent, or the portrait is off", () => {
    for (const v of [view([entry("g1")], { summary: { count: 0, tokens: 0, people: [] } }), view([entry("g1")], { summary: undefined }), view([entry("g1")], {}, false)]) {
      expect(render(v)).not.toContain("mem-grow-summary");
    }
  });
});

describe("a block and its sentence", () => {
  it("a proposal shows the new text where the old one is struck", () => {
    const html = render(view([entry("g1", { state: "proposed", text: "Mira asks first." })]));
    expect(html).toMatch(/line-through[^>]*>Mira decides for everyone\.<\/mark> <ins[^>]*>Mira asks first\.<\/ins> She never says sorry\./);
    expect(html).toContain("Put it in place of this sentence");
  });
  it("an accepted block says where it goes; on a card without a Summary it says nothing", () => {
    const html = render(view([entry("g1"), entry("g2", { kind: "added", quote: undefined, title: "Swims" })]));
    expect(html).toContain("In the Summary");
    expect(html).toContain("Separate part");
    expect(html).toContain("1 more stands in the Summary and takes none of this room.");
    expect(render(view([entry("g1")], { summary: undefined, placed: [] }))).not.toContain("mem-grow-place");
    expect(render(view([entry("g1")], { anew: ["g1"], placed: [] }))).toContain("mem-grow-anew");
  });
  it("two lost sentences bring one button for all; a single one has its own", () => {
    const two = view([entry("g1"), entry("g2"), entry("g3")], { cites: { g1: cite } });
    expect(lostGrowth(two).map((e) => e.id)).toEqual(["g2", "g3"]);
    expect(render(two)).toContain("mem-grow-lost-find");
    expect(render(view([entry("g1"), entry("g2")]))).not.toContain("mem-grow-lost-find");
  });
});

describe("the Profile tab's line", () => {
  const story = (id: string, chatId: string) => entry(id, { scope: "story", from: { chatId, title: "", at: 1 } });
  const v = view([story("g1", "c1"), story("g2", "c2"), entry("g3", { quote: undefined })], { placed: ["g1", "g2"], cites: { g1: cite, g2: cite } });
  it("counts the stories that say some of the text anew", () => {
    expect(summaryStories(v, ["c1", "c2", "c3"], `${WAS} More.`, [`${WAS} More.`])).toEqual({ changed: 2, lost: 0 });
  });
  it("counts the changes a rewrite left without their sentence, but not another character's", () => {
    expect(summaryStories(v, ["c1", "c2"], "All new.", ["All new."])).toEqual({ changed: 0, lost: 2 });
    expect(summaryStories(v, ["c1", "c2"], "All new.", ["All new.", WAS])).toEqual({ changed: 0, lost: 0 });
    expect(summaryStories(null, ["c1"], WAS, [WAS])).toEqual({ changed: 0, lost: 0 });
  });
});
