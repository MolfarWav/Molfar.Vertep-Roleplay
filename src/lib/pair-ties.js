/**
 * Pair ties: the vocabulary of how two characters (not the player) stand to each other in one chat (#574).
 * Design: .fork/handoff/character-relations-574/PLAN.md in the engine repo.
 *
 * The words (rungs, tie types and their mirror) are the same as Social's Life plugin (`LEVELS`, `TIE_TYPES`,
 * `cleanTies`, `mirrorTies` in Molfar.Vertep-Social `plugins/life/plugin.js`, #366). This is a copy of the
 * VOCABULARY only: Roleplay reads nothing from Social's people lists and writes nothing there (owner, 2026-12-02);
 * a chat's pairs are that chat's own story. When Social adds a rung or a tie type, change both files by hand.
 *
 * Plain JavaScript with no imports and no dependencies, because plugins load one file each and cannot import
 * from src/. `bun scripts/sync-pair-ties.ts` copies this file (with `export ` removed) into plugins/relations;
 * a test fails when the copy differs. Edit only this file, then run the script. Names carry the `pair` prefix
 * so that they cannot meet a name already in a plugin.
 */

/** The rungs of a pair, from nobody to the closest. An index into this list is a pair's `rung`. */
export const PAIR_RUNGS = ["stranger", "slight", "acquaintance", "penfriend", "friend", "close", "confidant"];

/**
 * What one person is to the other. `inverse`: what the other side is called when it is mirrored (family, work and
 * rivalry are two-sided); `romance`: one way, not mirrored; `other` carries a label of its own.
 */
export const PAIR_TIE_TYPES = {
  spouse: { inverse: "spouse" },
  parent: { inverse: "child" },
  child: { inverse: "parent" },
  sibling: { inverse: "sibling" },
  relative: { inverse: "relative" },
  colleague: { inverse: "colleague" },
  boss: { inverse: "subordinate" },
  subordinate: { inverse: "boss" },
  rival: { inverse: "rival" },
  other: {},
  crush: { romance: true },
  dating: { romance: true },
  partner: { romance: true },
  ex: { romance: true },
};

export const PAIR_TIES_MAX = 4;
export const PAIR_TIE_LABEL_CHARS = 40;

const pairHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** One line, trimmed and cut: a label comes from a model or from a hand and must not carry line breaks. */
function pairOneLine(s, max) {
  const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  return t.length > max ? t.slice(0, max).trim() : t;
}

/** Is this tie type a romantic one (one way, not mirrored). */
export const pairIsRomance = (type) => pairHas(PAIR_TIE_TYPES, type) && PAIR_TIE_TYPES[type].romance === true;

/** A tie list as it may be stored: known types, `other` with a label, no repeats, at most PAIR_TIES_MAX. */
export function pairCleanTies(raw) {
  const out = [];
  for (const t of Array.isArray(raw) ? raw : []) {
    if (!t || typeof t !== "object" || !pairHas(PAIR_TIE_TYPES, t.type)) continue;
    const label = t.type === "other" ? pairOneLine(t.label, PAIR_TIE_LABEL_CHARS) : "";
    if (t.type === "other" && !label) continue;
    if (out.some((x) => x.type === t.type && (x.label || "") === label)) continue;
    out.push({ type: t.type, ...(label ? { label } : {}) });
    if (out.length >= PAIR_TIES_MAX) break;
  }
  return out;
}

/** The ties the other side holds when `mine` is the list of ties on this side: the two-sided ones only, turned round. */
export const pairMirrorTies = (mine) =>
  pairCleanTies(mine)
    .filter((t) => PAIR_TIE_TYPES[t.type].inverse)
    .map((t) => ({ type: PAIR_TIE_TYPES[t.type].inverse }));

/**
 * The ties of the opposite side after `mine` (this side's ties) was mirrored onto it. The opposite side keeps its own ties in its own
 * order; a two-sided tie that `mine` no longer asks for goes; a mirrored tie it did not have is added at the end. Nothing is reshuffled.
 */
export function pairMirrorOnto(current, mine) {
  const want = pairMirrorTies(mine);
  const keep = pairCleanTies(current).filter((t) => !PAIR_TIE_TYPES[t.type].inverse || want.some((w) => w.type === t.type));
  return pairCleanTies([...keep, ...want.filter((w) => !keep.some((t) => t.type === w.type))]);
}

/** A rung as an index, or -1 when it is not one of PAIR_RUNGS. Accepts the name or the index. */
export function pairRungIndex(v) {
  if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < PAIR_RUNGS.length) return v;
  const i = PAIR_RUNGS.indexOf(v);
  return i;
}
