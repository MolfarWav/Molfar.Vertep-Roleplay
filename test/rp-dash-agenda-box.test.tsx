// The Own plans box (#573, dash-agenda.tsx) rendered to static markup: off, empty, the rows with their marks, the finished ones kept behind a
// button, the clock, no edit controls for a view that cannot edit, the log lines, the lead-plan line of the Journal box. Data attributes and
// counts, not the words.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AgendaPlan, DashView } from "../src/lib/dashboard";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { AgendaBox, AgendaLog, leadPlanText } = await import("../src/components/dashboard/dash-agenda");
const { JournalView } = await import("../src/components/dashboard/dash-journal");
const { agendaOpen } = await import("../src/lib/dashboard");

const plan = (over: Partial<AgendaPlan> = {}): AgendaPlan => ({ id: "g1", text: "Open the bakery", doneWhen: "the doors open", horizon: "week", step: "Order flour", involvesUser: false, origin: "story", born: 1, touched: 1, status: "open", ...over });
const view = (plans: AgendaPlan[], over: Record<string, unknown> = {}, on = true) =>
  ({ chars: { Aria: { retired: [] } }, agenda: { Aria: plans }, agendaCfg: { on, scope: "focus", todayTurns: 8, weekTurns: 30 }, ...over }) as unknown as DashView;
const render = (v: DashView) => renderToStaticMarkup(<AgendaBox view={v} chatId="c1" focus="Aria" onReload={() => {}} />);
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("the Own plans box", () => {
  it("an older plugin says nothing about plans: no box at all", () => {
    expect(render({ chars: { Aria: {} } } as unknown as DashView)).toBe("");
  });
  it("off: one line and the way to the setting, no rows, no Add", () => {
    const html = render(view([plan()], {}, false));
    expect(html).toContain('data-testid="dash-plans"');
    expect(count(html, 'data-testid="plan-row"')).toBe(0);
    expect(html).not.toContain("plan-form");
  });
  it("on and empty: the empty line, and Add for a view that can edit", () => {
    const html = render(view([]));
    expect(html).toContain('data-testid="plans-empty"');
    expect(html).toContain("Add a plan");
  });
  it("one row per open plan, nearest horizon first, with its step, finish line and marks", () => {
    const html = render(view([plan({ id: "g1", horizon: "arc", text: "Become a master baker", origin: "card", clock: { size: 4, filled: 4 } }), plan({ id: "g2", horizon: "today", text: "Buy flour", involvesUser: true }), plan({ id: "g3", text: "Find a flat", origin: "player", by: "player" })]));
    expect(count(html, 'data-testid="plan-row"')).toBe(3);
    expect(html.indexOf("Buy flour")).toBeLessThan(html.indexOf("Find a flat"));
    expect(html.indexOf("Find a flat")).toBeLessThan(html.indexOf("Become a master baker"));
    expect(html).toContain("From the card");
    expect(html).toContain("About you");
    expect(html).toContain("Set by you");
    expect(html).toContain('data-testid="plan-clock"');
    expect(html).toContain("Ready: the story or you decide");
    expect(html).toContain("Next step");
    expect(html).toContain("Done when");
  });
  it("the Add button is off at three open plans, and the full sentence says why", () => {
    const html = render(view([plan({ id: "g1" }), plan({ id: "g2", text: "B" }), plan({ id: "g3", text: "C" })]));
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[^<]*(<svg[^>]*>.*?<\/svg>)?Add a plan/s);
    expect(html).toContain("Three plans are open already");
  });
  it("finished plans are behind a button, not in the list", () => {
    const html = render(view([plan(), plan({ id: "g2", text: "Old plan", status: "done" })]));
    expect(html).toContain("Show finished (1)");
    expect(html).not.toContain("Old plan");
  });
  it("a view that cannot edit shows the plans but no controls", () => {
    const html = render(view([plan()], { chars: { Aria: {} } }));
    expect(count(html, 'data-testid="plan-row"')).toBe(1);
    expect(html).not.toContain("Mark as done");
    expect(html).not.toContain("Add a plan");
  });
  it("an open plan says how long it has been open and since which day; an older engine without a birth says nothing", () => {
    const html = render(view([plan({ born: 3, bornDay: 2 })], { turn: 28 }));
    expect(html).toContain('data-testid="plan-age"');
    expect(html).toContain("Open for 25 turns");
    expect(html).toContain("since day 2");
    expect(render(view([plan({ born: 0 })], { turn: 28 }))).not.toContain("plan-age");
  });
  it("a stuck plan asks: Done, Drop and Keep it for a view that can edit, one plain line for one that cannot", () => {
    const html = render(view([plan({ born: 3, stuck: 27 })], { turn: 28 }));
    expect(html).toContain('data-testid="plan-stuck"');
    expect(html).toContain("Looks stuck.");
    expect(html).toContain("Keep it");
    const ro = render(view([plan({ born: 3, stuck: 27 })], { turn: 28, chars: { Aria: {} } }));
    expect(ro).not.toContain('data-testid="plan-stuck"');
    expect(ro).toContain("Looks stuck.");
    expect(render(view([plan({ born: 3 })], { turn: 28 }))).not.toContain("plan-stuck");
  });
  it("the helpers: nearest horizon first, the lead plan only while plans are on", () => {
    expect(agendaOpen([plan({ id: "a", horizon: "arc" }), plan({ id: "b", horizon: "today" }), plan({ id: "c", status: "dropped" })]).map((p) => p.id)).toEqual(["b", "a"]);
    expect(leadPlanText(view([plan({ horizon: "arc" }), plan({ id: "g2", text: "Buy flour", horizon: "today" })]), "Aria")).toBe("Buy flour");
    expect(leadPlanText(view([plan()], {}, false), "Aria")).toBeNull();
    expect(leadPlanText(view([]), "Aria")).toBeNull();
  });
});

describe("the log and the Journal line", () => {
  it("the log says who, what and why, newest first as given; empty and loading have their own lines", () => {
    const lines = [{ turn: 7, who: "Aria", what: "blocked", why: "three plans are open already", text: "Visit the coast" }, { turn: 6, who: "Aria", what: "opened", why: "the text shows it", text: "Open the bakery" }];
    const html = renderToStaticMarkup(<AgendaLog lines={lines} />);
    expect(count(html, "<li")).toBe(2);
    expect(html.indexOf("Visit the coast")).toBeLessThan(html.indexOf("Open the bakery"));
    expect(html).toContain("three plans are open already");
    expect(renderToStaticMarkup(<AgendaLog lines={[]} />)).toContain("plans-log-empty");
    expect(renderToStaticMarkup(<AgendaLog lines={null} />)).not.toContain("<li");
  });
  it("the Journal box shows the lead plan under the thought, and nothing when there is none", () => {
    const char = { cls: "ally", name: null, notebook: [], history: [], series: [], thought: null, thoughtTurn: null, thoughtFresh: true, journal: [] } as never;
    const on = { on: true, inject: true, thoughtTurns: 3, maxTokens: 120 };
    expect(renderToStaticMarkup(<JournalView name="Aria" char={char} turn={1} journal={on} entries={null} wants="Buy flour" />)).toContain('data-testid="dash-journal-wants"');
    expect(renderToStaticMarkup(<JournalView name="Aria" char={char} turn={1} journal={on} entries={null} wants={null} />)).not.toContain("dash-journal-wants");
  });
});
