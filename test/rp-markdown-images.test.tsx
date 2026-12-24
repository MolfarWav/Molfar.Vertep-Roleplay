// Pictures written in Markdown show as pictures, and the Marketplace's creator notes render Markdown with CSS off.
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as unknown as { location: unknown }).location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
const { Markdown } = await import("../src/components/markdown");
const { onImageError } = await import("../src/lib/utils");
const html = (md: string, css = true) => renderToStaticMarkup(<Markdown content={md} css={css} />);

describe("markdown pictures", () => {
  it("renders ![]() as a picture through the image proxy, not as a link", () => {
    const out = html("![a cat](https://files.catbox.moe/cat.png)");
    expect(out).toContain("<img");
    expect(out).toContain(`src="/v1/apps/roleplay/img?url=${encodeURIComponent("https://files.catbox.moe/cat.png").replace(/&/g, "&amp;")}"`);
    expect(out).not.toContain("<a ");
  });
  it("renders a stored picture directly", () => {
    expect(html("![](/v1/assets/abc)")).toContain('src="/v1/assets/abc"');
  });
});

describe("onImageError (what MessageImage relies on)", () => {
  // it times through window.setTimeout; lend it one for these tests only, other files check for a real window
  const g = globalThis as unknown as { window?: unknown };
  // a file that ran before may have left a window of its own, without timers: put it back afterwards
  const had = "window" in g;
  const left = g.window;
  beforeAll(() => { g.window = globalThis; });
  afterAll(() => { if (had) g.window = left; else delete g.window; });
  const img = (src: string, loaded: boolean) =>
    ({ getAttribute: () => src, isConnected: true, complete: loaded, naturalWidth: loaded ? 10 : 0 }) as unknown as HTMLImageElement;
  it("waits for the bridge on an /v1/ address and keeps a picture that loaded meanwhile", async () => {
    let gaveUp = false;
    const el = img("/v1/apps/roleplay/img?url=x", false);
    onImageError(el, () => { gaveUp = true; }, 5);
    expect(gaveUp).toBe(false);
    Object.assign(el, { complete: true, naturalWidth: 10 });
    await new Promise((r) => setTimeout(r, 20));
    expect(gaveUp).toBe(false);
  });
  it("gives up on an /v1/ address that never loads, and at once on any other", async () => {
    let gaveUp = 0;
    onImageError(img("/v1/apps/roleplay/img?url=x", false), () => { gaveUp++; }, 5);
    await new Promise((r) => setTimeout(r, 20));
    onImageError(img("blob:x", false), () => { gaveUp++; });
    expect(gaveUp).toBe(2);
  });
});

describe("Markdown with css off", () => {
  const src = "<style>p{color:red}</style>\n\n<p style=\"color:red\">**hi** there</p>\n\n# Title\n\n![](https://files.catbox.moe/a.png)";
  it("drops style blocks, their text and inline styles, keeps Markdown and pictures", () => {
    const out = html(src, false);
    expect(out).not.toContain("<style");
    expect(out).not.toContain("color:red");
    expect(out).not.toContain("p{");
    expect(out).toContain("<h1");
    expect(out).toContain("<img");
  });
  it("leaves the CSS on by default", () => {
    expect(html(src)).toContain("color:red");
  });
});

describe("image hosts the proxy takes", () => {
  it("studio-import lists imgur, ImgBB and Postimages direct-image hosts", async () => {
    const manifest = JSON.parse(await Bun.file(new URL("../plugins/studio-import/manifest.json", import.meta.url)).text()) as { networkHosts: string[]; permissions: string[] };
    expect(manifest.permissions).toContain("network");
    for (const host of ["i.imgur.com", "i.ibb.co", "i.postimg.cc", "files.catbox.moe"]) expect(manifest.networkHosts).toContain(host);
  });
});
