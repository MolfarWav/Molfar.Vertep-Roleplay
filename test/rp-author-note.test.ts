import { describe, expect, it } from "bun:test"
import { holdOf, NOTE_HOLDS, withHold, type AuthorNote } from "../src/lib/author-note"
(globalThis as any).location ??= { pathname: "/app/u/roleplay/", origin: "http://localhost", href: "http://localhost/app/u/roleplay/", search: "", hash: "" };
const { storyUnderWay } = await import("../src/components/chat/story-nudge")
const { windowUnsized } = await import("../src/components/chat/request-size")

const note: AuthorNote = { text: "keep it slow", position: "in-chat", depth: 4, role: "system", frequency: 1, includeInWIScan: true }

describe("how strongly the author's note is held", () => {
  it("a new chat's values are the normal step", () => {
    expect(holdOf(note)).toBe("normal")
  })
  it("each step reads back as itself and keeps the text and the lorebook switch", () => {
    for (const h of NOTE_HOLDS) {
      const next = withHold({ ...note, position: "after-system", role: "user", frequency: 5 }, h)
      expect(holdOf(next)).toBe(h)
      expect([next.text, next.includeInWIScan]).toEqual(["keep it slow", true])
    }
    expect(withHold(note, "strong").depth).toBeLessThan(withHold(note, "light").depth)
  })
  it("any other value is the player's own settings", () => {
    for (const patch of [{ depth: 2 }, { role: "user" as const }, { frequency: 3 }, { position: "before-system" as const }]) {
      expect(holdOf({ ...note, ...patch })).toBeNull()
    }
  })
})

describe("the Story, move button and the request-size warning", () => {
  it("the button waits for two messages of the player, or a long chat's later page", () => {
    const msg = (role: string) => ({ role })
    expect(storyUnderWay({ messages: [msg("assistant"), msg("user"), msg("assistant")] })).toBe(false)
    expect(storyUnderWay({ messages: [msg("user"), msg("assistant"), msg("user")] })).toBe(true)
    expect(storyUnderWay({ messages: [], firstIndex: 40 })).toBe(true)
  })
  it("60% of an unknown window is not switched off", () => {
    expect(windowUnsized({ cfg: {} as never, windowTokens: null })).toBe(true)
    expect(windowUnsized({ cfg: { promptAlert: "off" } as never, windowTokens: null })).toBe(false)
    expect(windowUnsized({ cfg: { promptAlert: "auto" } as never, windowTokens: 128000 })).toBe(false)
  })
})
