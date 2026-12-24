// The Agreements box (#675, dash-agreements.tsx) and its lines in the Meanwhile card, as static markup and words: hidden on an older
// plugin and with nothing to show, empty, open rows with Call off, past ones behind a button, how each date and outcome is said.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Agreement, DashView } from "../src/lib/dashboard";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { AgreementsBox, agreementWhen, agreementHow } = await import("../src/components/dashboard/dash-agreements");
const { effectLine, meetLogLine } = await import("../src/components/world/world-meanwhile");
const { t: say } = await import("../src/lib/i18n");
const t = ((key: any, vars?: any) => say(key, "en", vars)) as any;

const one = (over: Partial<Agreement> = {}): Agreement => ({ id: "a1", who: "Ada", with: "user", what: "come to the mill", place: "the mill", day: 2, time: "20:00", inDays: 1, dateText: "", status: "open", born: 1, ...over });
const view = (list: Agreement[] | null, on = true, more: object = {}) => ({ chars: { Ada: { retired: [] } }, ...(list ? { agreements: { on, list } } : {}), ...more }) as unknown as DashView;
const render = (v: DashView) => renderToStaticMarkup(<AgreementsBox view={v} chatId="c1" onReload={() => {}} />);

describe("the Agreements box", () => {
  it("is not there on an older plugin, or switched off with nothing kept", () => {
    expect(render(view(null))).toBe("");
    expect(render(view([], false))).toBe("");
  });
  it("empty: one line of what goes there; off with something kept: says where the switch is", () => {
    expect(render(view([]))).toContain('data-testid="agreements-empty"');
    expect(render(view([one()], false))).toContain("Meanwhile");
  });
  it("an open one says who, what, where and when, with Call off only for a view that can edit", () => {
    const html = render(view([one()]));
    for (const s of ["Ada", "come to the mill (the mill)", "tomorrow, 20:00", "Call off"]) expect(html).toContain(s);
    expect(render(view([one()], true, { chars: { Ada: {} } }))).not.toContain("Call off");
  });
  it("past ones wait behind a button", () => {
    const html = render(view([one(), one({ id: "a2", status: "late", roll: 75, lateBy: 27 })]));
    expect(html).toContain("Show past (1)");
    expect(html).not.toContain("27 minutes late");
  });
  it("dates and outcomes in words", () => {
    expect(agreementWhen(t, one({ inDays: 0, approx: true, time: "09:00" }))).toBe("today, about 09:00");
    expect(agreementWhen(t, one({ inDays: 3, dateText: "Saturday 26 October 2026" }))).toBe("in 3 days (Saturday 26 October 2026), 20:00");
    expect(agreementWhen(t, one({ inDays: 3, date: "2026-10-26" }))).toBe("in 3 days (Mon, Oct 26, 2026), 20:00");
    expect(agreementWhen(((k: any, v?: any) => say(k, "uk", v)) as any, one({ inDays: 3, date: "2026-10-26" }), "uk")).toContain("жовт");
    expect(say("dash.agree.undo", "uk")).not.toBe(say("dash.agree.drop", "uk"));
    expect(agreementWhen(t, one({ inDays: -2 }))).toBe("2 days ago, 20:00");
    expect(agreementHow(t, one())).toBe("");
    expect(agreementHow(t, one({ status: "late", roll: 75, lateBy: 27, passed: true }))).toBe("27 minutes late. Roll 75 of 100: 1–70 on time, 71–85 late, 86–94 called off, 95–100 forgotten. The story had jumped over that time.");
    expect(agreementHow(t, one({ status: "done" }))).not.toContain("Roll");
  });
});

describe("the Meanwhile card's new lines", () => {
  it("a mood and a meeting", () => {
    expect(effectLine(t, { type: "mood", who: "Ada", mood: "shaken", done: false })).toBe("Mood of Ada: shaken · counted at the next reading");
    expect(meetLogLine(t, { a: "Ada", b: "Bram", place: "the harbour", got: 31, need: 60, met: true, written: true })).toBe("Meeting of Ada and Bram (the harbour): roll 31, they meet (1 to 60).");
    expect(meetLogLine(t, { got: 81, need: 60, met: false, written: true })).toBe("A meeting: roll 81, they miss each other (over 60).");
    expect(meetLogLine(t, { got: 5, need: 60, met: true, written: false })).toContain("did not write the meeting");
  });
});
