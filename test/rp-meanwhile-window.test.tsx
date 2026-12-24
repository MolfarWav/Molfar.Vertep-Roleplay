// The Meanwhile window's words and rows: where a piece of news stands, why the next reply carries none, the queue's log lines, and which
// buttons a state offers. As static markup and plain words, no browser.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { MeanwhileComing, MeanwhileEvent, MeanwhileState } from "../src/lib/meanwhile";

(globalThis as any).location ??= { pathname: "/app/u/roleplay/", origin: "http://localhost", href: "http://localhost/app/u/roleplay/", search: "", hash: "" };
const { newsComing, newsDue } = await import("../src/lib/meanwhile");
const { comingText, newsLogLine, newsTitle, wayText } = await import("../src/components/world/meanwhile-text");
const { EventRow, NewsNow } = await import("../src/components/world/meanwhile-window");
const { useToolItems } = await import("../src/components/chat/chat-tools");
const { DICTIONARIES, t: say } = await import("../src/lib/i18n");
const en = ((k: any, v?: any) => say(k, "en", v)) as any;
const uk = ((k: any, v?: any) => say(k, "uk", v)) as any;

const item = { ref: "m1", kind: "event", way: "witness", by: "Orysia", about: ["Ada"] } as const;
const event = (o: Partial<MeanwhileEvent> = {}): MeanwhileEvent => ({ id: "m1", visibility: "local", status: "active", who: ["Ada"], where: "the harbour", when: "noon", news: "draft", ...o });
const state = (coming: MeanwhileComing, events = [event()], enabled = true) => ({ config: { enabled, spoilers: "hints" }, coming, events, log: [] }) as unknown as MeanwhileState;
const now = (s: MeanwhileState) => renderToStaticMarkup(<NewsNow chatId="c1" state={s} />);
const buttons = (html: string) => [...html.matchAll(/data-testid="mw-act-(\w+)"/g)].map((m) => m[1]);

describe("the news on its way, in words", () => {
  it("says what it is as far as the window may show", () => {
    expect(newsTitle(en, { ...item, about: ["Ada"], text: "Ada sold the ring." })).toBe("Ada sold the ring.");
    expect(newsTitle(en, { ...item, about: ["Ada"] })).toBe("News: Ada");
    expect(newsTitle(en, { ...item, kind: "rumour", about: ["Ada"] })).toBe("Rumour: Ada");
    expect(newsTitle(en, { ref: "m1", kind: "event", way: "talk" })).toBe("News is on its way");
    expect(wayText(en, { way: "talk", by: "" })).toBe("through local talk");
  });
  it("says why the next reply carries it or carries none", () => {
    const line = (c: MeanwhileComing) => comingText(en, c);
    expect(line({ item: { ...item, about: [] }, why: "roll", try: 2 })).toBe("Goes into the next reply, through a witness: Orysia. Try 2 of 2.");
    expect(line({ item: { ...item, about: [] }, why: "pulled", try: 1 })).toContain("you pulled it in");
    expect(line({ item: { ...item, about: [] }, hold: "ask" })).toContain("Waits for your yes");
    expect(line({ item: { ...item, about: [] }, hold: "gap", left: 2 })).toContain("before it: 2.");
    expect(line({ item: { ...item, about: [] }, hold: "roll", got: 81, need: 60 })).toContain("rolled 81, news comes on 1 to 60");
    expect(line({ item: { ...item, about: [] }, hold: "scene", scene: "combat" })).toBe("Waits for the fight to end.");
    for (const hold of ["off", "part", "skip", "nothing"] as const) expect(line({ hold })).not.toContain("mw.");
  });
  it("only news that comes next, or waits for the player, earns a mark", () => {
    const it_ = { ...item, about: ["Ada"] };
    expect(newsDue(state({ item: it_, why: "roll" }))?.ref).toBe("m1");
    expect(newsDue(state({ item: it_, hold: "ask" }))?.ref).toBe("m1");
    expect(newsDue(state({ item: it_, hold: "gap", left: 1 }))).toBeNull();
    expect(newsComing(state({ item: it_, hold: "gap", left: 1 }))?.ref).toBe("m1");
    expect(newsComing(state({ item: it_ }, [], false))).toBeNull();
    expect(newsDue(null)).toBeNull();
  });
  it("logs the queue: who, why, the way, the dice and the try", () => {
    expect(newsLogLine(en, { at: 1, kind: "offer", ref: "m1", way: "witness", by: "Orysia", why: "roll", try: 1, got: 31, need: 60, about: ["Ada"] }))
      .toBe("News on its way: Ada. Its turn came. Through a witness: Orysia. Rolled 31, news comes on 1 to 60. Try 1 of 2.");
    expect(newsLogLine(en, { at: 1, kind: "held", ref: "m1", why: "combat" })).toBe("News put off. A fight is on.");
    expect(newsLogLine(uk, { at: 1, kind: "drop", ref: "m1", why: "hand" })).toBe("Ви прибрали з історії.");
  });
});

describe("what the player can do", () => {
  const coming = { item: { ...item, about: ["Ada"] }, why: "roll", try: 1 } as MeanwhileComing;
  it("on its way: pull it in now, leave it, remove it", () => {
    const html = now(state(coming, [event({ news: "way" })]));
    expect(html).toContain("News: Ada");
    expect(buttons(html)).toEqual(["pull", "fade", "drop"]);
  });
  it("waiting for a yes: the yes comes first", () => {
    expect(buttons(now(state({ ...coming, hold: "ask" }, [event({ news: "wait" })])))).toEqual(["yes", "fade", "drop"]);
  });
  it("chosen by hand: the choice can be taken back", () => {
    expect(buttons(now(state({ ...coming, why: "pulled" }, [event({ news: "way", mark: "pull" })])))).toEqual(["back", "drop"]);
  });
  it("nothing on its way: one line and no buttons; an older plugin shows nothing", () => {
    const html = now(state({ hold: "nothing" }));
    expect(html).toContain("No news is on its way.");
    expect(buttons(html)).toEqual([]);
    expect(now({ ...state({}), coming: undefined })).toBe("");
  });
  it("a row says where the news stands and which step of the chain it is; the text only when the plugin sent it", () => {
    const html = renderToStaticMarkup(<ul><EventRow chatId="c1" e={event({ news: "secret", step: 2, steps: 3 })} /></ul>);
    for (const s of ["Ada: the harbour", "secret", "2 of 3: it grows", "noon"]) expect(html).toContain(s);
    expect(renderToStaticMarkup(<ul><EventRow chatId="c1" e={{ id: "m1", visibility: "local", status: "active", news: "draft" }} /></ul>)).toContain("Something happened off screen");
  });
  it("the chat's Tools list it only in an app with the plugin", () => {
    const keys = (meanwhile?: { on: boolean; news: boolean }) => {
      let out: any[] = [];
      const Probe = () => { out = useToolItems({ noteWritten: false, loreFired: null, chapters: null, world: null, total: null, ...(meanwhile ? { meanwhile } : {}) }, {} as any, true); return null; };
      renderToStaticMarkup(<Probe />);
      return out;
    };
    expect(keys().map((i) => i.key)).not.toContain("meanwhile");
    expect(keys({ on: true, news: true }).find((i) => i.key === "meanwhile")).toMatchObject({ dot: "news", aria: "Meanwhile, News is on its way" });
    expect(keys({ on: false, news: false }).find((i) => i.key === "meanwhile")).toMatchObject({ dot: null, aria: "Meanwhile, Off" });
  });
});

it("every key the window builds at run time is in both dictionaries", () => {
  const keys = [
    ...["witness", "hearsay", "murmur", "trace", "word", "talk", "letter"].map((x) => `mw.way.${x}`), ...["off", "part", "skip", "nothing", "gap", "roll", "ask", "combat", "explicit"].map((x) => `mw.hold.${x}`),
    ...["way", "wait", "told", "secret", "draft", "gone"].map((x) => `mw.st.${x}`), ...["pull", "yes", "fade", "back", "drop"].flatMap((x) => [`mw.act.${x}`, `mw.act.${x}.hint`, `mw.toast.${x}`]),
    ...["restore", "apart"].flatMap((x) => [`mw.act.${x}`, `mw.toast.${x}`]), ...["offer", "held", "told", "no", "pull", "fade", "yes", "back", "drop", "restore"].map((x) => `mw.log.${x}`),
    ...["pulled", "approved", "retry", "asked", "roll", "combat", "explicit", "dice"].map((x) => `mw.log.why.${x}`), ...["made", "way", "waits", "told"].map((x) => `mw.step.${x}`),
    ...["secret", "local", "public"].map((x) => `mw.vis.${x}`), "chat.hint.meanwhile", "canvas.prompt.name.meanwhile",
  ];
  expect(keys.filter((k) => !(DICTIONARIES.en as any)[k] || !(DICTIONARIES.uk as any)[k])).toEqual([]);
});
