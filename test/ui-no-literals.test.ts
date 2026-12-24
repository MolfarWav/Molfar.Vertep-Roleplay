// The chat screens listed here speak the player's language: no English written straight into the markup
// (JSX text, placeholder / title / aria-label / alt / label / hint / description, toasts).
// Add a file here once it is clean. The repo has no TypeScript parser, so the file goes through Bun's
// transpiler (comments and types gone, JSX turned into calls) and a small tokenizer reads the result.
import { describe, expect, it } from "bun:test"
import fs from "node:fs"
import path from "node:path"

const FILES = [
  "chat-view", "author-note", "composer", "story-nudge", "director-bar",
  "group-member-bar", "group-empty", "chat-quick-bar", "convert-to-group-dialog", "request-size",
].map((f) => `src/components/chat/${f}.tsx`)

/** Names and symbols that read the same in every language. */
const ALLOWED = new Set(["⇧Tab", "[[ ]]"])

const KEYS = new Set(["children", "placeholder", "title", "aria-label", "alt", "label", "hint", "description"])

type Token = { kind: "str" | "word" | "punct" | "regex"; text: string }

function tokenize(code: string): Token[] {
  const out: Token[] = []
  let i = 0
  /** Reads a template from its backtick; the static parts become string tokens, the holes are tokenized in place. */
  const template = () => {
    let part = ""
    out.push({ kind: "punct", text: "`" })
    for (i++; i < code.length && code[i] !== "`"; i++) {
      if (code[i] === "\\") { part += code[i + 1]; i++ }
      else if (code[i] === "$" && code[i + 1] === "{") {
        out.push({ kind: "str", text: part })
        part = ""
        i += 2
        run(true)
      } else part += code[i]
    }
    out.push({ kind: "str", text: part }, { kind: "punct", text: "`" })
  }
  const run = (hole: boolean) => {
    let depth = 0
    for (; i < code.length; i++) {
      const c = code[i]!
      const prev = out[out.length - 1]
      if (/\s/.test(c)) continue
      if (c === '"' || c === "'") {
        let s = ""
        for (i++; i < code.length && code[i] !== c; i++) s += code[i] === "\\" ? JSON.parse(`"\\${code[i + 1] === "u" ? code.slice(i + 1, (i += 5) + 1) : "n"}"`) : code[i]
        out.push({ kind: "str", text: s })
      } else if (c === "`") template()
      else if (c === "/" && code[i + 1] === "/") { while (i < code.length && code[i] !== "\n") i++ }
      else if (c === "/" && (!prev || (prev.kind === "punct" && !/[)\]}`]/.test(prev.text)) || prev.text === "return")) {
        let inClass = false
        for (i++; i < code.length && (inClass || code[i] !== "/"); i++) {
          if (code[i] === "\\") i++
          else if (code[i] === "[") inClass = true
          else if (code[i] === "]") inClass = false
        }
        out.push({ kind: "regex", text: "/" })
      } else if (/[\p{L}\p{N}_$]/u.test(c)) {
        let w = c
        while (i + 1 < code.length && /[\p{L}\p{N}_$]/u.test(code[i + 1]!)) w += code[++i]
        out.push({ kind: "word", text: w })
      } else {
        if (hole && c === "}" && depth === 0) return
        if (c === "{") depth++
        if (c === "}") depth--
        const op = /^(===|!==|==|!=|&&|\|\||\?\?|=>)/.exec(code.slice(i, i + 3))?.[0] ?? c
        i += op.length - 1
        out.push({ kind: "punct", text: op })
      }
    }
  }
  run(false)
  return out
}

function literals(source: string): string[] {
  const tokens = tokenize(new Bun.Transpiler({ loader: "tsx" }).transformSync(source))
  const out: string[] = []
  const report = (text: string) => {
    const s = text.trim()
    if (/\p{L}{2}/u.test(s) && !ALLOWED.has(s)) out.push(s)
  }
  const is = (k: number, ...texts: string[]) => tokens[k]?.kind === "punct" && texts.includes(tokens[k]!.text)
  const close = (k: number): number => {
    for (let depth = 0; k < tokens.length; k++) {
      if (is(k, "(", "[", "{")) depth++
      else if (is(k, ")", "]", "}") && --depth === 0) return k
    }
    return k
  }
  /** The strings one value can put on screen, from token `k` to the next comma of its level. Calls and objects are not entered. */
  const shown = (k: number) => {
    let arrays = 0
    for (; k < tokens.length; k++) {
      const tok = tokens[k]!
      if (tok.kind === "str") {
        if (tokens[k + 1]?.text === "in") continue
        // a string that is only compared, or a ternary's condition, is not on screen
        if (!is(k - 1, "===", "!==", "==", "!=") && !is(k + 1, "===", "!==", "==", "!=", "&&", "?")) report(tok.text)
      } else if (tok.kind !== "punct") continue
      else if (tok.text === "(" && tokens[k - 1]?.kind === "word") k = close(k)
      else if (tok.text === "{") k = close(k)
      else if (tok.text === "[") {
        if (tokens[k - 1]?.kind === "word") k = close(k)
        else if (is(close(k) + 1, ".")) k = close(k)
        else arrays++
      } else if (tok.text === "]") { if (arrays-- === 0) return }
      else if (tok.text === "," && arrays === 0) return
      else if (tok.text === "}" || tok.text === ";") return
    }
  }
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k]!
    if (tok.kind !== "punct" && is(k + 1, ":") && is(k - 1, "{", ",") && KEYS.has(tok.text)) shown(k + 2)
    else if (tok.text === "toast" && tok.kind === "word") {
      if (is(k + 1, "(")) shown(k + 2)
      else if (is(k + 1, ".") && is(k + 3, "(")) shown(k + 4)
    }
  }
  return out
}

describe("no hard-written English in the chat screens", () => {
  it("the scanner sees text, attributes, branches and toasts", () => {
    const found = literals(`export const a = (n: string, on: boolean) => { toast.error(\`\${n} is too large\`); return <p title="Tip here">Hello there {on ? "Yes" : t("key.name")}{n === "mode" && <b>{t("other.key")}</b>}</p> }`)
    expect(found.sort()).toEqual(["Hello there", "Tip here", "Yes", "is too large"])
  })
  for (const file of FILES) {
    it(file, () => {
      expect(literals(fs.readFileSync(path.join(import.meta.dir, "..", file), "utf8"))).toEqual([])
    })
  }
})
