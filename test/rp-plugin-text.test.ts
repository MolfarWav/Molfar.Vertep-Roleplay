// The app's own plugins speak the player's language: every name and text they send has a `pt.` key.
import { describe, expect, it } from "bun:test"
import fs from "node:fs"
import path from "node:path"
import { DICTIONARIES } from "../src/lib/i18n"
import { uiPanel } from "../plugins/tools/plugin.js"

const ROOT = path.join(import.meta.dir, "../plugins")
const known = new Set(Object.entries(DICTIONARIES.en).filter(([k]) => k.startsWith("pt.")).map(([, v]) => v as string))

describe("texts of the built-in plugins are translated", () => {
  for (const id of fs.readdirSync(ROOT)) {
    const file = path.join(ROOT, id, "manifest.json")
    if (!fs.existsSync(file)) continue
    it(id, () => {
      const m = JSON.parse(fs.readFileSync(file, "utf8")) as { name: string; description: string }
      expect([m.name, m.description].filter((s) => !known.has(s))).toEqual([])
    })
  }

  it("the tools panel", () => {
    const files = new Map<string, string>()
    const none = { fs: {
      exists: (p: string) => files.has(p), list: () => [...files.keys()], write: (p: string, v: string) => { files.set(p, v) },
      read: (p: string) => { if (!files.has(p)) throw new Error("none"); return files.get(p) },
    } }
    const panel = uiPanel({}, none) as unknown as {
      label: string; hint: string; create: { label: string }
      items: { title: string; subtitle: string; badge?: string; deleteLabel?: string; note?: string; fields: { label: string }[] }[]
    }
    expect(panel.items.length).toBeGreaterThan(0)
    const texts = [panel.label, panel.hint, panel.create.label,
      ...panel.items.flatMap((i) => [i.title, i.subtitle, i.badge, i.deleteLabel, i.note, ...i.fields.map((f) => f.label)])]
    expect(texts.filter((s) => s && s !== "Lovense" && !known.has(s))).toEqual([])
  })
})
