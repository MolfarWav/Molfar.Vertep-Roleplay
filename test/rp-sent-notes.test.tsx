// "What the Dashboard told the model" in a reply's Generation data (#706), as static markup.
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { SentList } = await import("../src/components/chat/sent-notes");

describe("the kept insert", () => {
  it("one row a part, with its size; a continued reply says so", () => {
    const html = renderToStaticMarkup(<SentList items={[{ at: 1, parts: [{ label: "Relationship dashboard", text: "[Background]" }] }, { at: 2, cont: true, parts: [{ label: "Dashboard · said", text: "x" }] }]} />);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain("When the reply was continued");
  });
  it("nothing kept: one line that says why", () => {
    expect(renderToStaticMarkup(<SentList items={[]} />)).toContain("sent-none");
  });
});
