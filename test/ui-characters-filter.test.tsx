// The Filter button of the Characters page and the chips beside it, rendered to static markup (no DOM library here).
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { ActiveFilters, CharactersFilter, tagsToShow } = await import("../src/components/views/characters-filter");

const names = Array.from({ length: 20 }, (_, i) => `tag${String(i).padStart(2, "0")}`);
const counts = new Map(names.map((n, i) => [n, 20 - i]));

describe("tagsToShow", () => {
  it("shows the twelve most used, or all of them when asked", () => {
    expect(tagsToShow(names, counts, [], "", false)).toEqual(names.slice(0, 12));
    expect(tagsToShow(names, counts, [], "", true)).toHaveLength(20);
  });
  it("a chosen tag comes first even when it is rare", () => {
    expect(tagsToShow(names, counts, ["tag19"], "", false)[0]).toBe("tag19");
  });
  it("a search looks through all of them, in any letter case", () => {
    expect(tagsToShow(names, counts, [], " TAG1 ", false)).toEqual(names.slice(10));
    expect(tagsToShow(names, counts, [], "zzz", false)).toEqual([]);
  });
});

describe("the Filter button", () => {
  const button = (chosen: string[], creator: string | null) => renderToStaticMarkup(
    <CharactersFilter tags={names} counts={counts} chosen={chosen} onToggleTag={() => {}} creators={[]} creator={creator} onCreator={() => {}} sort="recent" onSort={() => {}} onManage={() => {}} onClear={() => {}} />,
  );
  it("counts what narrows the list, and shows no number when nothing does", () => {
    expect(button(["tag01", "tag02"], "ann")).toContain(">3<");
    expect(button([], null)).not.toMatch(/tabular-nums/);
  });
});

describe("ActiveFilters", () => {
  it("each filter is a button named after what it takes away", () => {
    const html = renderToStaticMarkup(<ActiveFilters items={[{ key: "a", label: "Noir", onRemove: () => {} }]} />);
    expect(html).toMatch(/aria-label="[^"]*Noir"/);
    expect(html.match(/data-testid="active-filter"/g)?.length).toBe(1);
  });
});
