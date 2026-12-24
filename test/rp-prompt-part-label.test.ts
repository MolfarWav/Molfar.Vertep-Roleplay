/**
 * The prompt board's part labels come from plugins in English; partLabel shows them in the interface language.
 * A label a plugin pushes that the table does not know fails here, so a new label is never left in English by accident.
 */
import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import { partLabel, PART_LABELS, PART_PREFIXES, PART_SUFFIXES } from "../src/lib/prompt-part-label";
import { setLanguage } from "../src/lib/i18n";

const read = (rel: string) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");

// every fixed label a plugin writes into a prompt part: `label: "…"` next to a prompt-part kind or a parts push,
// and the engine's addPart(kind, "…", …). A literal followed by `+` is a start (or, begun with " · ", an end) of a longer label.
function pluginLabels(): { exact: string[]; starts: string[]; ends: string[] } {
  const exact = new Set<string>();
  const starts = new Set<string>();
  const ends = new Set<string>();
  const add = (lit: string, after: string, before: string) => {
    // a bare separator or a count marker ("book · entry", "file #3") joins names the plugin does not fix
    if (!lit.trim() || lit.trim() === "·" || lit.startsWith(" #") || lit === " · ") return;
    if (/^\s*\+/.test(after)) starts.add(lit);
    else if (lit.startsWith(" · ")) ends.add(lit);
    else exact.add(lit);
  };
  for (const dir of ["agents", "direction", "engine", "litopys", "meanwhile", "relations", "world"]) {
    const src = read(`../plugins/${dir}/plugin.js`);
    for (const line of src.split(/\r?\n/)) {
      // the label of a part: pushed into a parts list, or the kind says it is one (a board row has `key:` and is not a part)
      const isPart = /parts\.(push|unshift)\(/.test(line) || /kind: "(plugin|memory|dashboard)", label:/.test(line) || /label: [^,]*"Direction · (beat|rule)"/.test(line);
      if (isPart && !/\bkey: /.test(line)) {
        for (const m of line.matchAll(/label: "([^"]+)"(.*)$/g)) add(m[1]!, m[2]!, "");
        for (const m of line.matchAll(/label: [^,"]*\?\s*"([^"]+)"\s*:\s*"([^"]+)"/g)) { add(m[1]!, "", ""); add(m[2]!, "", ""); }
      }
      // multi-line push: the label sits on its own line right after `parts.push({`
      const own = /^\s*label: "([^"]+)",\s*$/.exec(line);
      if (own && dir === "direction") add(own[1]!, "", "");
      // the engine's addPart(kind, "label", text …)
      for (const m of line.matchAll(/addPart\((?:[^,"()]+|"[^"]*"),\s*(?:([^,"()]+)\+\s*)?"([^"]+)"(.*)$/g)) add(m[2]!, m[3]!, m[1] ?? "");
    }
  }
  return { exact: [...exact].sort(), starts: [...starts].sort(), ends: [...ends].sort() };
}

describe("partLabel", () => {
  it("translates a known label in Ukrainian and leaves English as it is", () => {
    const en = "Litopys · character habits";
    expect(partLabel(en, "en")).toBe(en);
    const uk = partLabel(en, "uk");
    expect(uk.length).toBeGreaterThan(0);
    expect(uk).not.toBe(en);
    expect(uk).toContain("Літопис");
  });

  it("translates a start and keeps the name after it", () => {
    expect(partLabel("Agent: Mood tracker", "uk")).toBe("Агент: Mood tracker");
    expect(partLabel("Persona · Anna", "uk")).toBe("Персона · Anna");
    expect(partLabel("Persona · Anna", "en")).toBe("Persona · Anna");
  });

  it("translates an end and keeps the card name before it", () => {
    expect(partLabel("Aria · description", "uk")).toBe("Aria · опис");
    expect(partLabel("Aria · post-history instructions", "en")).toBe("Aria · post-history instructions");
  });

  it("fills the count of the presence label with the right plural form", () => {
    expect(partLabel("Presence · 1 message left out", "uk")).toBe("Присутність · пропущено 1 повідомлення");
    expect(partLabel("Presence · 3 messages left out", "uk")).toBe("Присутність · пропущено 3 повідомлення");
    expect(partLabel("Presence · 7 messages left out", "uk")).toBe("Присутність · пропущено 7 повідомлень");
    expect(partLabel("Presence · 2 messages left out", "en")).toBe("Presence · 2 messages left out");
  });

  it("returns an unknown label unchanged", () => {
    expect(partLabel("Something a new plugin wrote", "uk")).toBe("Something a new plugin wrote");
    expect(partLabel("", "uk")).toBe("");
  });

  it("knows every label the plugins push (a new label without a translation fails here)", () => {
    const { exact, starts, ends } = pluginLabels();
    // the scan must find the labels, or it would pass on nothing
    expect(exact.length).toBeGreaterThan(30);
    expect(exact).toContain("Litopys · who knows what");
    expect(exact).toContain("Assistant prefill");
    const missing: string[] = [];
    for (const label of exact) {
      if (/^Presence · /.test(label)) continue; // the count label has its own test above
      if (!(label in PART_LABELS)) missing.push(label);
    }
    for (const s of starts) {
      if (s === "Presence · ") continue;
      if (!PART_PREFIXES.some(([p]) => p === s)) missing.push(`${s}…`);
    }
    for (const e of ends) if (!PART_SUFFIXES.some(([x]) => x === e)) missing.push(`…${e}`);
    expect(missing).toEqual([]);
  });

  it("gives every table entry a Ukrainian text that differs from the English one", () => {
    for (const label of Object.keys(PART_LABELS)) {
      const uk = partLabel(label, "uk");
      expect(uk.length, label).toBeGreaterThan(0);
      // proper names stay: only the label as a whole may match when it is one (World DM)
      if (label !== "World DM") expect(uk, label).not.toBe(label);
    }
    for (const [prefix] of PART_PREFIXES) expect(partLabel(`${prefix}X`, "uk"), prefix).not.toBe(`${prefix}X`);
    for (const [suffix] of PART_SUFFIXES) expect(partLabel(`X${suffix}`, "uk"), suffix).not.toBe(`X${suffix}`);
  });
  it("follows the app's language when none is passed (useT sets it), not the browser's", () => {
    setLanguage("uk");
    expect(partLabel("Litopys · character habits")).toBe(partLabel("Litopys · character habits", "uk"));
    setLanguage("en");
    expect(partLabel("Litopys · character habits")).toBe("Litopys · character habits");
  });
});
