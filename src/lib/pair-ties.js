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

/** The feeling a pair needs for the rung at this index. First guesses, like the stages of the user's bond: #546 asks for a long chat to calibrate them. */
export const PAIR_RUNG_FEEL = [0, 1, 10, 20, 35, 55, 75];

/** A feeling at or under this holds the pair under "acquaintance" (the same cap as Social's quarrel). */
export const PAIR_COLD_FEEL = -10;

/** The words a card offers for how one person feels about another, and the number each one stands for. A hand-written number is kept as it is. */
export const PAIR_FEELS = [
  { id: "cold", feel: -40 },
  { id: "cool", feel: -15 },
  { id: "neutral", feel: 0 },
  { id: "warm", feel: 25 },
  { id: "close", feel: 50 },
];

/** The word nearest to a feeling number, or "" when it is not a number. */
export function pairFeelWord(feel) {
  if (typeof feel !== "number" || !Number.isFinite(feel)) return "";
  let best = PAIR_FEELS[0];
  for (const f of PAIR_FEELS) if (Math.abs(f.feel - feel) < Math.abs(best.feel - feel)) best = f;
  return best.id;
}

/**
 * The starting closeness and feeling a card states for a pair (rung 0..6 by number or name, feel -100..100 by number or by one of
 * PAIR_FEELS), as the engine would hold them: a pair never starts in a state the first event of the sensor would undo.
 * A feeling at or under PAIR_COLD_FEEL holds the rung under "acquaintance" (note "cold"); a rung from "acquaintance" up lifts a feeling
 * that is below what it needs (note "floor"); a rung with no feeling gets the feeling it needs. A feeling with no rung stays alone: no closeness is guessed.
 * Returns { rung?, feel?, note }, note "" when nothing was changed. Missing and unreadable values are left out.
 */
export function pairStartState(rungIn, feelIn) {
  const out = { note: "" };
  let rung = pairRungIndex(rungIn);
  let feel = null;
  if (typeof feelIn === "number" && Number.isFinite(feelIn)) feel = Math.round(feelIn);
  else if (typeof feelIn === "string") {
    const word = PAIR_FEELS.find((f) => f.id === feelIn.trim().toLowerCase());
    if (word) feel = word.feel;
  }
  if (feel !== null) feel = Math.max(-100, Math.min(100, feel));
  if (rung >= 0 && feel !== null && feel <= PAIR_COLD_FEEL && rung > 2) {
    rung = 2;
    out.note = "cold";
  }
  if (rung >= 2 && feel === null) feel = PAIR_RUNG_FEEL[rung];
  else if (rung >= 2 && feel > PAIR_COLD_FEEL && feel < PAIR_RUNG_FEEL[rung]) {
    feel = PAIR_RUNG_FEEL[rung];
    out.note = "floor";
  }
  if (rung >= 0) out.rung = rung;
  if (feel !== null) out.feel = feel;
  return out;
}
