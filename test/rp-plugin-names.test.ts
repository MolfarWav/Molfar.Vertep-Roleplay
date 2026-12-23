/**
 * A plugin runs in the engine's own JavaScript runtime, which refuses a file that declares one name twice at the top level
 * ("invalid redefinition of global identifier"): every route of that plugin then fails. Bun lets it pass, so no other test sees it.
 */
import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(import.meta.dir, "../plugins");
const files = fs.readdirSync(dir).map((d) => path.join(dir, d, "plugin.js")).filter((f) => fs.existsSync(f));
const DECLARED = /^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/gm;

describe("a plugin's top-level names", () => {
  it("finds the plugins", () => expect(files.length).toBeGreaterThan(10));
  for (const f of files)
    it(path.basename(path.dirname(f)) + " declares each one once", () => {
      const seen = new Set<string>(), twice: string[] = [];
      for (const [, name] of fs.readFileSync(f, "utf8").matchAll(DECLARED)) seen.has(name!) ? twice.push(name!) : seen.add(name!);
      expect(twice).toEqual([]);
    });
});
