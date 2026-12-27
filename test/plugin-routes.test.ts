// The engine (1.31.0 and later) runs a plugin only for the paths its manifest names (`routes`), instead of asking every
// plugin of the app in turn, each of them evaluating its whole source (Molfar.Vertep#741). A path left out of a manifest
// is a 404, so these tests read the paths from the code and from the page.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dir, "..", "plugins");
const manifest = (id: string) => JSON.parse(readFileSync(path.join(root, id, "manifest.json"), "utf8"));
const plugins = readdirSync(root).filter((id) => (manifest(id).permissions ?? []).includes("routes"));
const routesOf = (id: string): string[] => manifest(id).routes ?? [];
const covers = (routes: string[], p: string) => routes.some((r) => p === r || p.startsWith(`${r}/`));
const host = { fs: { exists: () => false, read: () => { throw new Error("ENOENT"); }, readMany: (ps: string[]) => ps.map(() => null), list: () => [], stat: () => null, write() {}, remove() {} }, llm: { results: {}, request() {} }, store: { get: () => null, set() {} } };

test("every plugin with routes names its paths, and no two plugins name the same one", () => {
  const seen = new Map<string, string>();
  for (const id of plugins) {
    const routes = routesOf(id);
    expect(routes.length, id).toBeGreaterThan(0);
    for (const r of routes) {
      expect(r, id).toMatch(/^\/[a-z][a-z0-9-]*$/);
      expect(seen.get(r), `${r} in ${id} and ${seen.get(r)}`).toBeUndefined();
      seen.set(r, id);
    }
  }
});

test("a manifest names every path its plugin compares a request with", () => {
  const missed = new Set<string>();
  for (const id of plugins) {
    const code = readFileSync(path.join(root, id, "plugin.js"), "utf8");
    const found = [
      ...[...code.matchAll(/\b(?:path|req\.path)\s*(?:===|!==)\s*"(\/[a-z][\w/-]*)"/g)].map((m) => m[1]!),
      ...[...code.matchAll(/\b(?:path|req\.path)\.startsWith\("(\/[a-z][\w/-]*)"\)/g)].map((m) => m[1]!),
      // the engine plugin names its first path part `head` (elsewhere `head` is something else, a card field)
      ...(id === "engine" ? [...code.matchAll(/\bhead\s*(?:===|!==)\s*"([a-z][\w-]*)"/g)].map((m) => `/${m[1]}`) : []),
    ];
    // the engine plugin's plain JSON kinds: `for (const kind of ["personas", ...])` compared with `head`
    if (id === "engine") for (const m of code.matchAll(/for \(const kind of \[([^\]]+)\]\)\s*\{\s*if \(head !== kind\)/g)) for (const k of m[1]!.matchAll(/"([a-z-]+)"/g)) found.push(`/${k[1]}`);
    for (const p of found) if (!covers(routesOf(id), p.replace(/\/$/, ""))) missed.add(`${id}: ${p}`);
  }
  expect([...missed]).toEqual([]);
});

// served by the engine itself, not by a plugin of the app
const ENGINE_OWN = ["/mcp", "/card-catch", "/img", "/file"];

test("every path the page asks for belongs to a plugin", () => {
  const all = [...plugins.flatMap(routesOf), ...ENGINE_OWN];
  const src = path.join(root, "..", "src");
  const missed = new Set<string>();
  for (const f of readdirSync(src, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(f)) continue;
    const text = readFileSync(path.join(src, f), "utf8");
    for (const m of text.matchAll(/\bj(?:<[^()]*>)?\(\s*['"`](\/[a-z][\w-]*)/g)) if (!covers(all, m[1]!)) missed.add(`${f}: ${m[1]}`);
    for (const m of text.matchAll(/\$\{API\}(\/[a-z][\w-]*)/g)) if (!covers(all, m[1]!)) missed.add(`${f}: ${m[1]}`);
  }
  expect([...missed]).toEqual([]);
});

for (const id of plugins) {
  test(`${id} leaves the paths of the other plugins alone`, async () => {
    const plugin = await import(path.join(root, id, "plugin.js"));
    const foreign = ["/nobody", ...plugins.filter((x) => x !== id).flatMap(routesOf)].flatMap((p) => [p, `${p}/x`]);
    for (const p of foreign) for (const method of ["GET", "POST"]) {
      let out: unknown = null;
      try {
        out = plugin.handleRoute({ method, path: p, query: {}, body: {} }, host);
      } catch {
        out = null; // a plugin that throws on a path it does not own would still answer nothing useful; the engine skips it now anyway
      }
      expect(out ?? null, `${method} ${p}`).toBeNull();
    }
  });
}
