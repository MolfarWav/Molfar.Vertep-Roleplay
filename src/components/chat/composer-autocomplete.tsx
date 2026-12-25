
import { useEffect, useRef } from "react"
import { TerminalWindow, BracketsCurly } from '@phosphor-icons/react'
import type { QuickReplySet } from "@/lib/types"
import { cn } from "@/lib/utils"
import { useT } from "@/hooks/use-t"
import { t as tNow, type MsgKey } from "@/lib/i18n"

export interface AcItem {
  key: string
  label: string
  insert: string
  /** Plain words: a macro's and a command's are ours (a key), a shortcut's is the user's own text. */
  hintKey?: MsgKey
  hint?: string
  kind: "slash" | "macro"
  /** slash commands that map to an app action rather than inserted text */
  action?: "continue" | "impersonate" | "regenerate" | "swipe" | "send" | "imagine" | "help" | "gallery"
  /**
   * Command accepts a trailing argument. Picking it from the list types the
   * command out and waits for the argument, rather than firing immediately on
   * an empty one.
   */
  takesArgs?: boolean
}

export const MACROS: { name: string; hintKey: MsgKey }[] = [
  { name: "char", hintKey: "u.composerAutocomplete.charName" },
  { name: "user", hintKey: "u.composerAutocomplete.userName" },
  { name: "persona", hintKey: "u.composerAutocomplete.personaDescription" },
  { name: "description", hintKey: "u.composerAutocomplete.charDescription" },
  { name: "personality", hintKey: "u.composerAutocomplete.charPersonality" },
  { name: "scenario", hintKey: "u.composerAutocomplete.chatScenario" },
  { name: "time", hintKey: "u.composerAutocomplete.currentTime" },
  { name: "date", hintKey: "u.composerAutocomplete.currentDate" },
  { name: "weekday", hintKey: "u.composerAutocomplete.currentWeekday" },
  { name: "isotime", hintKey: "u.composerAutocomplete.currentIsoTime" },
  { name: "isodate", hintKey: "u.composerAutocomplete.currentIsoDate" },
  { name: "random:a,b,c", hintKey: "u.composerAutocomplete.randomReroll" },
  { name: "pick:a,b,c", hintKey: "u.composerAutocomplete.randomStable" },
  { name: "roll:d20", hintKey: "u.composerAutocomplete.diceRoll" },
  { name: "lastMessage", hintKey: "u.composerAutocomplete.lastMessage" },
  { name: "lastUserMessage", hintKey: "u.composerAutocomplete.lastUserMessage" },
  { name: "lastCharMessage", hintKey: "u.composerAutocomplete.lastCharMessage" },
  { name: "idle_duration", hintKey: "u.composerAutocomplete.idleDuration" },
  { name: "group", hintKey: "u.composerAutocomplete.group" },
  { name: "notChar", hintKey: "u.composerAutocomplete.notChar" },
  { name: "setvar::name::value", hintKey: "u.composerAutocomplete.setVar" },
  { name: "getvar::name", hintKey: "u.composerAutocomplete.getVar" },
  { name: "addvar::name::2", hintKey: "u.composerAutocomplete.addVar" },
  { name: "incvar::name", hintKey: "u.composerAutocomplete.incVar" },
  { name: "decvar::name", hintKey: "u.composerAutocomplete.decVar" },
  { name: "summary", hintKey: "u.composerAutocomplete.summary" },
  { name: "newline", hintKey: "u.composerAutocomplete.newline" },
  { name: "trim", hintKey: "u.composerAutocomplete.trim" },
]

const BUILTIN_SLASH: AcItem[] = [
  { key: "/continue", label: "/continue", insert: "", hintKey: "u.composerAutocomplete.continueHint", kind: "slash", action: "continue" },
  { key: "/impersonate", label: "/impersonate", insert: "", hintKey: "u.composerAutocomplete.impersonateHint", kind: "slash", action: "impersonate" },
  { key: "/regenerate", label: "/regenerate", insert: "", hintKey: "u.composerAutocomplete.regenerateHint", kind: "slash", action: "regenerate" },
  { key: "/swipe", label: "/swipe", insert: "", hintKey: "u.composerAutocomplete.swipeHint", kind: "slash", action: "swipe" },
  { key: "/gallery", label: "/gallery", insert: "", hintKey: "u.composerAutocomplete.galleryHint", kind: "slash", action: "gallery" },
  { key: "/help", label: "/help", insert: "", hintKey: "u.composerAutocomplete.helpHint", kind: "slash", action: "help" },
]

/** Listed only when the image-generation extension is switched on. */
const IMAGINE: AcItem = {
  key: "/imagine", label: "/imagine", insert: "", kind: "slash", action: "imagine",
  takesArgs: true,
  hintKey: "u.composerAutocomplete.imagineHint",
}

/** Build the slash command list: built-ins plus quick replies (labeled). */
export function getSlashCommands(qrSets: QuickReplySet[], imageGenEnabled = false): AcItem[] {
  const fromQR: AcItem[] = qrSets
    .filter((s) => s.enabled)
    .flatMap((s) =>
      s.replies
        .filter((r) => !BUILTIN_SLASH.some((b) => b.key === r.message))
        .map((r) => ({
          key: `/qr-${r.id}`,
          label: `/${r.label.toLowerCase().replace(/\s+/g, "-")}`,
          insert: r.message,
          hint: tNow('u.composerAutocomplete.shortcut', undefined, { set: s.name, text: r.message.slice(0, 60) }),
          kind: "slash" as const,
          action: r.mode === "send" ? ("send" as const) : undefined,
        })),
    )
  return [...BUILTIN_SLASH, ...(imageGenEnabled ? [IMAGINE] : []), ...fromQR]
}

/** Subsequence fuzzy match, returns score (lower is better) or null. */
export function fuzzy(query: string, text: string): number | null {
  const q = query.toLowerCase()
  const t = text.toLowerCase()
  if (!q) return 0
  let qi = 0
  let score = 0
  let last = -1
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      score += last >= 0 ? ti - last - 1 : ti
      last = ti
      qi++
    }
  }
  return qi === q.length ? score : null
}

export interface Trigger {
  type: "slash" | "macro" | "mention"
  query: string
  start: number // index in value where the trigger token starts
}

/** Detect an active autocomplete trigger at the caret. */
export function detectTrigger(value: string, caret: number, allowMention = false): Trigger | null {
  const before = value.slice(0, caret)
  // slash: only at the very start of the message
  if (before.startsWith("/") && !/\s/.test(before)) {
    return { type: "slash", query: before.slice(1), start: 0 }
  }
  // macro: last "{{" with no closing "}}" after it, no newline inside
  const open = before.lastIndexOf("{{")
  if (open >= 0 && !before.slice(open).includes("}}") && !before.slice(open).includes("\n")) {
    return { type: "macro", query: before.slice(open + 2), start: open }
  }
  if (allowMention) {
    const at = before.lastIndexOf("@")
    if (at >= 0 && (at === 0 || /\s/.test(before[at - 1] ?? '')) && !/\s/.test(before.slice(at + 1))) {
      return { type: "mention", query: before.slice(at + 1), start: at }
    }
  }
  return null
}

export function AutocompletePopup({
  items,
  activeIndex,
  onSelect,
  onHover,
}: {
  items: AcItem[]
  activeIndex: number
  onSelect: (item: AcItem) => void
  onHover: (index: number) => void
}) {
  const t = useT()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = listRef.current?.children[activeIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: "nearest" })
  }, [activeIndex])

  if (items.length === 0) return null

  return (
    <div
      className="absolute bottom-full left-0 z-30 mb-1 max-h-64 w-full max-w-md overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg"
      role="listbox"
      aria-label={t('u.composerAutocomplete.ariaLabel')}
    >
      <div ref={listRef} className="flex flex-col">
        {items.map((item, i) => (
          <button
            key={item.key}
            type="button"
            role="option"
            aria-selected={i === activeIndex}
            onMouseEnter={() => onHover(i)}
            onMouseDown={(e) => { e.preventDefault(); onSelect(item) }}
            className={cn(
              "flex items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm",
              i === activeIndex ? "bg-accent text-accent-foreground" : "text-foreground",
            )}
          >
            {item.kind === "slash"
              ? <TerminalWindow className="size-3.5 shrink-0 self-center text-muted-foreground" aria-hidden />
              : <BracketsCurly className="size-3.5 shrink-0 self-center text-muted-foreground" aria-hidden />}
            <span className="shrink-0 font-mono text-xs font-semibold">{item.label}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{item.hintKey ? t(item.hintKey) : item.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
