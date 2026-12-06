/**
 * docs/COUPLINGS.md names files and symbols ("Touches", "Enforced in", "Fails in"). A rename leaves the map pointing at
 * nothing, and nobody notices until a session follows it into a wall (Molfar.Vertep#257, point 1). This test reads the
 * map and fails when a repository path it names is gone, or a code symbol it names is in no source file.
 *
 * What counts as a pointer: a backticked path under a folder of this repository (`src/...`, `plugins/...`, `test/...`,
 * `scripts/...`, `docs/...`, `.skills/...`), and a backticked identifier that cannot be an English word (camelCase,
 * snake_case, ALL_CAPS, a digit). A path with a placeholder (`<id>`, `*`) and a lower-case word (`transcript`) are not
 * checked: they name data or a field, not code.
 */
import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const MAP = path.join(ROOT, "docs/COUPLINGS.md");
const REPO_DIRS = ["src", "plugins", "test", "scripts", "docs", ".skills", "public"];
const CODE_DIRS = ["src", "plugins", "scripts", "test"];
const CODE_EXT = /\.(?:[cm]?[jt]sx?|json)$/;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".git")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (CODE_EXT.test(e.name)) out.push(p);
  }
  return out;
}

/** Every backticked span on the map's pointer lines, with the entry it belongs to. */
function pointers(md: string): { entry: string; span: string }[] {
  const out: { entry: string; span: string }[] = [];
  let entry = "(top)";
  for (const line of md.split(/\r?\n/)) {
    const h = /^###\s+(.*)$/.exec(line);
    if (h) { entry = (h[1] ?? "").trim(); continue; }
    if (!/^- \*\*(?:Touches|Enforced in|Fails in|Read on touch):\*\*/.test(line)) continue;
    for (const m of line.matchAll(/`([^`]+)`/g)) out.push({ entry, span: (m[1] ?? "").trim() });
  }
  return out;
}

const isRepoPath = (s: string) => REPO_DIRS.some((d) => s === d || s.startsWith(`${d}/`)) && !/[<>*{}\s]/.test(s);
// an identifier that is code, not a word: an inner capital, an underscore, a digit or all capitals
const isSymbol = (s: string) => /^[A-Za-z_$][\w$]*$/.test(s) && (/[a-z][A-Z]/.test(s) || /_/.test(s.slice(1)) || /\d/.test(s) || /^[A-Z][A-Z_]{2,}$/.test(s));

describe("docs/COUPLINGS.md pointers (Molfar.Vertep#257)", () => {
  const md = fs.readFileSync(MAP, "utf8");
  const all = pointers(md);
  const code = CODE_DIRS.flatMap((d) => walk(path.join(ROOT, d))).map((f) => fs.readFileSync(f, "utf8")).join("\n");

  it("reads a fair number of pointers (the parser still matches the map's shape)", () => {
    expect(all.filter((p) => isRepoPath(p.span)).length).toBeGreaterThan(100);
    expect(all.filter((p) => isSymbol(p.span)).length).toBeGreaterThan(100);
  });

  it("every repository path it names exists", () => {
    const missing = all.filter((p) => isRepoPath(p.span) && !fs.existsSync(path.join(ROOT, p.span.replace(/\/$/, "")))).map((p) => `${p.entry}: ${p.span}`);
    expect(missing).toEqual([]);
  });

  it("every code symbol it names is in a source file", () => {
    const missing = [...new Set(all.filter((p) => isSymbol(p.span) && !new RegExp(`(?<![\\w$])${p.span.replace(/\$/g, "\\$")}(?![\\w$])`).test(code)).map((p) => `${p.entry}: ${p.span}`))];
    expect(missing).toEqual([]);
  });
});
