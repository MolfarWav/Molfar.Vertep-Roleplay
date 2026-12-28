/**
 * Card operations for the built-in agent and the editors (Molfar.Vertep#623, #632). What a field is and how it is
 * changed is src/lib/card-ops.ts, carried below as a generated block; this file only reads, checks and writes.
 *
 * Routes (relative to /v1/apps/roleplay). Nothing here takes a file path, only IDs.
 *   GET  /card-ops/outline?characterId=        name, subjects, text sizes, variants, relations, linked books, habits,
 *                                              pictures (gallery ids, sprite names), revision
 *   GET  /card-ops/fields?characterId=&fields=core.scenario,profile.identity.age[&subject=][&from=&to=]   up to 8 fields
 *   GET  /card-ops/lore?bookId=[&q=word] | [&uids=1,2] | [&check=1]     find entries, read entries, check triggers;
 *          usedBy (cards), alsoUsedBy {global, groups, personas, chats}
 *   GET  /card-ops/habits?characterId=         the card's habits and the revision of its memory file ("none": no file)
 *   POST /card-ops/preview {v:1, target, base, changes}  -> {previewId, diff}; writes nothing
 *          target {kind:"card", id}: {field, subject?, from?, to?, value, mode?}, or a list op {field, op, value?, subject?}
 *            on books.linked (add|remove), profile.cast (add), soul (add), gallery (add|remove), sprite (add|remove)
 *          target {kind:"lorebook", id}: {uid, field, value, mode?}, {op:"add", entry}, {op:"delete", uid}; up to 100
 *            (value null clears an optional field)
 *          target {kind:"new-lorebook", name} (no base): [{op:"add", entry}...] or none -> bookId
 *          target {kind:"habits", id: characterId}: {op:"add", name, rule, when?} (a proposal), {op:"edit", id, ...},
 *            {op:"remove", id}
 *          (mode "fill", the default, writes only an empty field and touches no accepted habit; "set" replaces)
 *   POST /card-ops/apply {v:1, previewId}      writes it if the file is still what was previewed -> {undoId}
 *   POST /card-ops/undo {v:1, undoId}          puts it back unless it changed again (a new book: removes it)
 * When the built-in agent calls apply or undo (the engine sets req.from "agent"), the route first answers 428
 * {confirm: {question, detail, yes, no}}; the engine shows that card and repeats the request with req.confirmed only
 * on the user's yes. A page's request can set neither. Engines before 1.x set no req.from: no card there.
 * A live trigger probe is the app's POST /wi-test; agent drafts are checked by GET /agents/drafts.
 */

// ==== BEGIN GENERATED: src/lib/card-ops.ts (bun scripts/sync-card-ops.ts) ====
// sources=5b4a883fb765f2ef block=e6ce40363f2a093b
// src/lib/pair-ties.js
var PAIR_RUNGS = ["stranger", "slight", "acquaintance", "penfriend", "friend", "close", "confidant"];
var PAIR_TIE_TYPES = {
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
  ex: { romance: true }
};
var PAIR_TIES_MAX = 4;
var PAIR_TIE_LABEL_CHARS = 40;
var pairHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function pairOneLine(s, max) {
  const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  return t.length > max ? t.slice(0, max).trim() : t;
}
function pairCleanTies(raw) {
  const out = [];
  for (const t of Array.isArray(raw) ? raw : []) {
    if (!t || typeof t !== "object" || !pairHas(PAIR_TIE_TYPES, t.type))
      continue;
    const label = t.type === "other" ? pairOneLine(t.label, PAIR_TIE_LABEL_CHARS) : "";
    if (t.type === "other" && !label)
      continue;
    if (out.some((x) => x.type === t.type && (x.label || "") === label))
      continue;
    out.push({ type: t.type, ...label ? { label } : {} });
    if (out.length >= PAIR_TIES_MAX)
      break;
  }
  return out;
}
var pairMirrorTies = (mine) => pairCleanTies(mine).filter((t) => PAIR_TIE_TYPES[t.type].inverse).map((t) => ({ type: PAIR_TIE_TYPES[t.type].inverse }));
function pairMirrorOnto(current, mine) {
  const want = pairMirrorTies(mine);
  const keep = pairCleanTies(current).filter((t) => !PAIR_TIE_TYPES[t.type].inverse || want.some((w) => w.type === t.type));
  return pairCleanTies([...keep, ...want.filter((w) => !keep.some((t) => t.type === w.type))]);
}
function pairRungIndex(v) {
  if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < PAIR_RUNGS.length)
    return v;
  const i = PAIR_RUNGS.indexOf(v);
  return i;
}

// src/lib/profile.ts
var PROFILE_VERSION = 1;
var SUMMARY_COVERS = { summary: ["cognition", "behaviors"], intimacy: ["closeness", "sexuality"] };
var summaryKindOf = (id) => id === "closeness" || id === "sexuality" ? "intimacy" : "summary";
var APPEARANCE = [
  ["face", "Face"],
  ["eyes", "Eyes"],
  ["hair", "Hair"],
  ["body", "Body"],
  ["height", "Height"],
  ["weight", "Weight"],
  ["measurements", "Measurements"],
  ["skin", "Skin"],
  ["marks", "Marks and scars"],
  ["attire", "Attire"],
  ["voice", "Voice"],
  ["scent", "Scent"],
  ["other", "Other"]
];
var LISTS = [
  ["strengths", "Strengths"],
  ["flaws", "Flaws"],
  ["traits", "Traits"],
  ["values", "Values"],
  ["fears", "Fears"],
  ["wishes", "Wishes"],
  ["secrets", "Secrets"],
  ["petPeeves", "Pet peeves"],
  ["guiltyPleasures", "Guilty pleasures"],
  ["coreBeliefs", "Core beliefs"]
];
var COGNITION = [
  ["livedExperience", "Lived experience"],
  ["selfPerception", "Self-perception"],
  ["blindSpots", "Blind spots"],
  ["thinkingStyle", "Thinking style"]
];
var BEHAVIORS = [
  ["speech", "Speech"],
  ["quirks", "Quirks"],
  ["habits", "Habits"],
  ["motivations", "Motivations"],
  ["social", "Socially"],
  ["underStress", "Under stress"],
  ["bodyLanguage", "Body language"],
  ["hobbies", "Hobbies"]
];
var GOALS = [
  ["life", "Life goal"],
  ["shortTerm", "Short-term goal"],
  ["career", "Career goal"],
  ["growth", "Wants to grow"],
  ["relationships", "Relationship goal"],
  ["unfinished", "Unfinished business"]
];
var BACKGROUND = [
  ["birthplace", "Birthplace"],
  ["nationality", "Nationality"],
  ["ethnicity", "Ethnicity"],
  ["culture", "Culture"],
  ["socialClass", "Social class"],
  ["location", "Lives in"],
  ["living", "Living conditions"],
  ["neighborhood", "Neighborhood"]
];
var CIRCLES = [
  ["circle", "Social circle"],
  ["politics", "Political views"],
  ["religion", "Religious beliefs"]
];
var CLOSENESS = [
  ["touch", "Touch"],
  ["affection", "Affection"],
  ["lettingIn", "Letting someone in"],
  ["treasures", "Treasures in closeness"],
  ["afterwards", "After closeness"]
];
var SEXUALITY = [
  ["orientation", "Orientation"],
  ["romantic", "Romantic orientation"],
  ["relationshipStyle", "Relationship style"],
  ["libido", "Libido"],
  ["position", "Position"],
  ["experience", "Experience"]
];
var RETIRED = new Set([
  "appearance.scent",
  "behaviors.quirks",
  "behaviors.habits",
  "behaviors.bodyLanguage",
  "behaviors.motivations",
  "behaviors.underStress"
]);
var RETIRED_HINTS = new Set(["motivations", "underStress", "scent", "quirks", "habits", "bodyLanguage"]);
var RETIRED_IDS = [...RETIRED].map((k) => k.split(".")[1]);
var SECTION_IDS = ["appearance", "personality", "cognition", "behaviors", "goals", "background", "circles", "trauma", "relationships", "closeness", "sexuality"];
var PERSONA_SECTION_IDS = SECTION_IDS.filter((id) => id !== "cognition" && id !== "closeness");
var isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var s = (v) => typeof v === "string" ? v : "";
var list = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
var filled = (v) => s(v).trim();
var joined = (v) => list(v).map((x) => x.trim()).filter(Boolean).join(", ");
var LIST_FIELDS = {
  identity: ["nicknames"],
  lists: LISTS.map(([k]) => k),
  background: ["affiliations"],
  trauma: ["experiences", "triggers"],
  sexuality: ["turnOns", "turnOffs", "kinks"]
};
var TEXT_FIELDS = {
  identity: ["first", "family", "title", "occupation", "age", "birthday", "gender", "pronouns", "comment"],
  appearance: APPEARANCE.map(([k]) => k),
  cognition: COGNITION.map(([k]) => k),
  behaviors: BEHAVIORS.map(([k]) => k),
  goals: GOALS.map(([k]) => k),
  background: [...BACKGROUND.map(([k]) => k), ...CIRCLES.map(([k]) => k), "summary"],
  trauma: ["coping"],
  closeness: CLOSENESS.map(([k]) => k),
  sexuality: [...SEXUALITY.map(([k]) => k), "boundaries", "notes"],
  notes: ["description", "personality"]
};
function asList(v) {
  if (Array.isArray(v))
    return v.flatMap((x) => typeof x === "string" ? [x] : typeof x === "number" ? [String(x)] : []);
  if (typeof v === "string")
    return v.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean);
  if (typeof v === "number")
    return [String(v)];
  return;
}
function asText(v) {
  if (typeof v === "string")
    return v;
  if (typeof v === "number" || typeof v === "boolean")
    return String(v);
  if (Array.isArray(v))
    return asList(v)?.join(", ");
  return;
}
function normalizeProfile(raw) {
  const p = isObj(raw) ? { ...raw } : {};
  for (const k of ["identity", "appearance", "lists", "cognition", "behaviors", "goals", "background", "trauma", "closeness", "sexuality", "sections", "notes", "compiled"]) {
    if (k in p && !isObj(p[k]))
      delete p[k];
  }
  for (const k of new Set([...Object.keys(LIST_FIELDS), ...Object.keys(TEXT_FIELDS)])) {
    if (!isObj(p[k]))
      continue;
    const bag = { ...p[k] };
    for (const f of LIST_FIELDS[k] ?? []) {
      if (!(f in bag))
        continue;
      const v = asList(bag[f]);
      if (v)
        bag[f] = v;
      else
        delete bag[f];
    }
    for (const f of TEXT_FIELDS[k] ?? []) {
      if (!(f in bag))
        continue;
      const v = asText(bag[f]);
      if (v !== undefined)
        bag[f] = v;
      else
        delete bag[f];
    }
    p[k] = bag;
  }
  for (const kind of ["summary", "intimacy"]) {
    if (!(kind in p))
      continue;
    if (typeof p[kind] === "string")
      p[kind] = { text: p[kind] };
    if (!isObj(p[kind])) {
      delete p[kind];
      continue;
    }
    const { text, on, covers, next, from, ...rest } = p[kind];
    p[kind] = {
      ...rest,
      ...asText(text) !== undefined ? { text: asText(text) } : {},
      ...typeof on === "boolean" ? { on } : {},
      ...isObj(covers) ? { covers: coversOf(covers, kind) } : {},
      ...isObj(next) ? { next: coversOf(next, kind) } : {},
      ...typeof from === "string" ? { from } : {}
    };
  }
  if (isObj(p.sections))
    p.sections = Object.fromEntries(Object.entries(p.sections).filter(([, v]) => typeof v === "boolean"));
  if ("free" in p && typeof p.free !== "boolean")
    p.free = !!p.free;
  if ("relationships" in p) {
    const rows = Array.isArray(p.relationships) ? p.relationships : isObj(p.relationships) ? Object.entries(p.relationships).map(([name, r]) => isObj(r) ? { name, ...r } : { name, relation: asText(r) ?? "" }) : [];
    p.relationships = rows.filter(isObj).map((r) => ({ ...r, name: asText(r.name) ?? "", relation: asText(r.relation) ?? "", notes: asText(r.notes) ?? "" }));
  }
  if ("cast" in p) {
    p.cast = (Array.isArray(p.cast) ? p.cast : []).filter(isObj).map((m) => {
      const { cast: _c, free: _f, compiled: _d, v: _v, ...rest } = m;
      return normalizeProfile(rest);
    });
  }
  return p;
}
function profileOf(c) {
  const ext = c.cardExtras?.extensions;
  const raw = isObj(ext) ? ext.molfar_profile : undefined;
  return isObj(raw) ? normalizeProfile(raw) : null;
}
function lines(rows, bag, value) {
  const b = isObj(bag) ? bag : {};
  return rows.map(([id, label]) => [label, value(b[id])]).filter(([, v]) => v).map(([label, v]) => `${label}: ${v}`);
}
var block = (...groups) => groups.map((g) => g.join(`
`)).filter(Boolean).join(`

`);
var hasAny = (bag, keys) => {
  const b = isObj(bag) ? bag : {};
  return keys.some((k) => (Array.isArray(b[k]) ? joined(b[k]) : filled(b[k])) !== "");
};
var CIRCLE_KEYS = ["affiliations", ...CIRCLES.map(([k]) => k)];
var COGNITION_KEYS = COGNITION.map(([k]) => k);
function sectionOn(p, id) {
  const set = isObj(p.sections) ? p.sections[id] : undefined;
  if (typeof set === "boolean")
    return set;
  if (id === "sexuality")
    return isObj(p.sexuality) && p.sexuality.enabled === true;
  if (id === "closeness")
    return isObj(p.closeness) && p.closeness.enabled === true;
  if (id === "trauma")
    return hasAny(p.trauma, ["experiences", "triggers", "coping"]);
  if (id === "circles")
    return hasAny(p.background, CIRCLE_KEYS);
  if (id === "cognition")
    return hasAny(p.cognition, COGNITION_KEYS);
  return true;
}
var coversOf = (v, kind = "summary") => Object.fromEntries(SUMMARY_COVERS[kind].map((id) => [id, isObj(v) && v[id] === true]));
var summaryBag = (p, kind = "summary") => {
  const bag = p[kind];
  return isObj(bag) ? bag : {};
};
var summaryText = (p, kind = "summary") => filled(summaryBag(p, kind).text);
function summaryOn(p, kind = "summary") {
  const bag = summaryBag(p, kind);
  if (bag.on !== true || summaryText(p, kind) === "")
    return false;
  if (kind === "summary")
    return sectionOn(p, "personality");
  const held = SUMMARY_COVERS.intimacy.filter((id) => coversOf(bag.covers, kind)[id]);
  return held.length > 0 && held.every((id) => sectionOn(p, id));
}
function summaryHolds(p, id) {
  const kind = summaryKindOf(id);
  return summaryOn(p, kind) && coversOf(summaryBag(p, kind).covers, kind)[id] === true;
}
function summaryWants(p, kind = "summary") {
  const s = summaryBag(p, kind);
  const set = isObj(s.next) ? s.next : s.covers;
  if (kind === "intimacy" && !isObj(set))
    return { closeness: true, sexuality: true };
  return coversOf(set, kind);
}
function summaryTakes(p, kind = "summary") {
  const want = summaryWants(p, kind);
  if (kind === "summary")
    return want;
  return Object.fromEntries(SUMMARY_COVERS.intimacy.map((id) => [id, want[id] === true && sectionOn(p, id)]));
}
var SPEECH = BEHAVIORS.filter(([k]) => k === "speech");
var NOT_SPEECH = BEHAVIORS.filter(([k]) => k !== "speech");
function sexualityLines(p) {
  const sx = isObj(p.sexuality) ? p.sexuality : {};
  return [
    ...lines(SEXUALITY, sx, filled),
    joined(sx.turnOns) && `Turn-ons: ${joined(sx.turnOns)}`,
    joined(sx.turnOffs) && `Turn-offs: ${joined(sx.turnOffs)}`,
    joined(sx.kinks) && `Kinks: ${joined(sx.kinks)}`,
    filled(sx.boundaries) && `Boundaries: ${filled(sx.boundaries)}`,
    filled(sx.notes) && `Intimacy notes: ${filled(sx.notes)}`
  ].filter(Boolean);
}
function summarySource(p, covers, kind = "summary") {
  const takes = covers ?? summaryTakes(p, kind);
  if (kind === "intimacy") {
    return block(takes.closeness && sectionOn(p, "closeness") ? lines(CLOSENESS, p.closeness, filled) : [], takes.sexuality && sectionOn(p, "sexuality") ? sexualityLines(p) : []);
  }
  return block(lines(LISTS, p.lists, joined), takes.cognition && sectionOn(p, "cognition") ? lines(COGNITION, p.cognition, filled) : [], takes.behaviors && sectionOn(p, "behaviors") ? lines(NOT_SPEECH, p.behaviors, filled) : []);
}
var summaryStamp = (p, covers, kind = "summary") => textHash(summarySource(p, covers, kind), "");
function summaryFits(p, kind = "summary") {
  const covers = summaryTakes(p, kind);
  const { next: _next, ...rest } = summaryBag(p, kind);
  return { ...p, [kind]: { ...rest, covers, from: summaryStamp(p, covers, kind) } };
}
function profileName(p, index = 0) {
  const id = isObj(p.identity) ? p.identity : {};
  const name = [filled(id.title), filled(id.first), filled(id.family)].filter(Boolean).join(" ");
  return name || list(id.nicknames).map((x) => x.trim()).find(Boolean) || `Character ${index + 1}`;
}
function castOf(p) {
  return Array.isArray(p.cast) ? p.cast.filter(isObj) : [];
}
function compileProfile(p) {
  const cast = castOf(p).map((m, i) => ({ name: profileName(m, i + 1), ...compileOne(m) })).filter((m) => m.description || m.personality);
  if (!cast.length)
    return compileOne(p);
  const all = [{ name: profileName(p), ...compileOne({ ...p, notes: {} }) }, ...cast];
  const notes = isObj(p.notes) ? p.notes : {};
  const join = (key) => [...all.filter((m) => m[key]).map((m) => `### ${m.name}
${m[key]}`), filled(notes[key])].filter(Boolean).join(`

`);
  return { description: join("description"), personality: join("personality") };
}
function partsOf(p) {
  const id = isObj(p.identity) ? p.identity : {};
  const name = [filled(id.title), filled(id.first), filled(id.family)].filter(Boolean).join(" ");
  const gender = [filled(id.gender), filled(id.pronouns) && `(${filled(id.pronouns)})`].filter(Boolean).join(" ");
  const identity = [
    name && `Full name: ${name}`,
    joined(id.nicknames) && `Also called: ${joined(id.nicknames)}`,
    filled(id.occupation) && `Occupation: ${filled(id.occupation)}`,
    filled(id.age) && `Age: ${filled(id.age)}`,
    filled(id.birthday) && `Birthday: ${filled(id.birthday)}`,
    gender && `Gender: ${gender}`
  ].filter(Boolean);
  const on = (id) => sectionOn(p, id);
  const bg = isObj(p.background) ? p.background : {};
  const background = on("background") ? [...lines(BACKGROUND, bg, filled), filled(bg.summary) && `Backstory: ${filled(bg.summary)}`].filter(Boolean) : [];
  const circles = on("circles") ? [joined(bg.affiliations) && `Affiliations: ${joined(bg.affiliations)}`, ...lines(CIRCLES, bg, filled)].filter(Boolean) : [];
  const tr = isObj(p.trauma) ? p.trauma : {};
  const trauma = on("trauma") ? [
    joined(tr.experiences) && `Trauma: ${joined(tr.experiences)}`,
    joined(tr.triggers) && `Triggered by: ${joined(tr.triggers)}`,
    filled(tr.coping) && `Copes by: ${filled(tr.coping)}`
  ].filter(Boolean) : [];
  const rel = !on("relationships") ? [] : (p.relationships ?? []).filter((r) => r.name.trim()).map((r) => `- ${r.name.trim()}${r.relation.trim() ? ` (${r.relation.trim()})` : ""}${r.notes.trim() ? `: ${r.notes.trim()}` : ""}`);
  const notes = isObj(p.notes) ? p.notes : {};
  const prose = summaryOn(p);
  const part = (id, rows, bag, value) => on(id) ? lines(rows, bag, value) : [];
  return {
    description: [
      { title: "Identity", lines: identity },
      { title: "Appearance", lines: part("appearance", APPEARANCE, p.appearance, filled) },
      { title: "Background", lines: background },
      { title: "Circles", lines: circles },
      { title: "Relationships", lines: rel.length ? ["Relationships:", ...rel] : [] },
      { title: "Notes", lines: [filled(notes.description)].filter(Boolean) }
    ],
    personality: [
      { title: "Personality", lines: prose ? [summaryText(p)] : part("personality", LISTS, p.lists, joined) },
      { title: "Cognition", lines: summaryHolds(p, "cognition") ? [] : part("cognition", COGNITION, p.cognition, filled) },
      { title: "Behaviors", lines: part("behaviors", summaryHolds(p, "behaviors") ? SPEECH : BEHAVIORS, p.behaviors, filled) },
      { title: "Goals", lines: part("goals", GOALS, p.goals, filled) },
      { title: "Trauma", lines: trauma },
      { title: "Intimacy", lines: summaryOn(p, "intimacy") ? [summaryText(p, "intimacy")] : [] },
      { title: "Closeness", lines: summaryHolds(p, "closeness") ? [] : part("closeness", CLOSENESS, p.closeness, filled) },
      { title: "Sexuality", lines: on("sexuality") && !summaryHolds(p, "sexuality") ? sexualityLines(p) : [] },
      { title: "Notes", lines: [filled(notes.personality)].filter(Boolean) }
    ]
  };
}
var plain = (parts) => block(...parts.map((x) => x.lines));
function compileOne(p) {
  const parts = partsOf(p);
  return { description: plain(parts.description), personality: plain(parts.personality) };
}
var MARK_TITLES = ["Identity", "Appearance", "Background", "Circles", "Relationships", "Personality", "Cognition", "Behaviors", "Goals", "Trauma", "Intimacy", "Closeness", "Sexuality", "Notes"];
var MARK = new RegExp(`^#{2,4} (?:${MARK_TITLES.join("|")})[ \\t]*$`);
function textHash(description, personality) {
  let h = 2166136261;
  const t = `${description}\x00${personality}`;
  for (let i = 0;i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function profileOutOfDate(c) {
  const p = profileOf(c);
  if (!p || p.free)
    return false;
  return p.compiled?.hash !== textHash(c.description, c.personality);
}
function withProfile(c, profile) {
  const extras = { ...c.cardExtras ?? {} };
  const hadExt = isObj(extras.extensions);
  const ext = hadExt ? { ...extras.extensions } : {};
  const had = "molfar_profile" in ext;
  if (profile)
    ext.molfar_profile = { ...profile, v: PROFILE_VERSION };
  else
    delete ext.molfar_profile;
  if (Object.keys(ext).length || had || hadExt)
    extras.extensions = ext;
  return { cardExtras: Object.keys(extras).length ? extras : undefined };
}
function applyProfile(c, profile, now = Date.now()) {
  if (profile.free)
    return withProfile(c, profile);
  const { description, personality } = compileProfile(profile);
  const next = { ...profile, compiled: { at: now, hash: textHash(description, personality) } };
  return { ...withProfile(c, next), description, personality };
}
var SECTION_FIELDS = {
  identity: { key: "identity", fields: ["first", "family", "title", "occupation", "age", "birthday", "gender", "pronouns", "nicknames"] },
  appearance: { key: "appearance", fields: APPEARANCE.map(([k]) => k) },
  personality: { key: "lists", fields: LISTS.map(([k]) => k) },
  cognition: { key: "cognition", fields: COGNITION.map(([k]) => k) },
  behaviors: { key: "behaviors", fields: BEHAVIORS.map(([k]) => k) },
  goals: { key: "goals", fields: GOALS.map(([k]) => k) },
  background: { key: "background", fields: [...BACKGROUND.map(([k]) => k), "summary"] },
  circles: { key: "background", fields: ["affiliations", ...CIRCLES.map(([k]) => k)] },
  trauma: { key: "trauma", fields: ["experiences", "triggers", "coping"] },
  closeness: { key: "closeness", fields: CLOSENESS.map(([k]) => k) },
  sexuality: { key: "sexuality", fields: [...SEXUALITY.map(([k]) => k), "turnOns", "turnOffs", "kinks", "boundaries", "notes"] }
};

// src/lib/card-relations.ts
var RELATIONS_VERSION = 1;
var RELATIONS_ROWS_MAX = 200;
var RELATIONS_PEOPLE_MAX = 60;
var isObj2 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var text = (v, max) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
function personKey(name) {
  const words = name.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort();
  return words.length ? words.join(" ") : name.trim().toLowerCase();
}
var same = (a, b) => personKey(a) === personKey(b);
var samePerson = same;
function cleanRow(raw) {
  if (!isObj2(raw))
    return null;
  const from = text(raw.from, 80);
  const to = text(raw.to, 80);
  if (!from || !to || same(from, to))
    return null;
  const row = { from, to };
  const rung = pairRungIndex(raw.rung);
  if (rung >= 0)
    row.rung = rung;
  if (typeof raw.feel === "number" && Number.isFinite(raw.feel))
    row.feel = Math.max(-100, Math.min(100, Math.round(raw.feel)));
  const ties = pairCleanTies(raw.ties);
  if (ties.length)
    row.ties = ties.slice(0, PAIR_TIES_MAX);
  const role = text(raw.role, 40);
  if (role)
    row.role = role;
  return row;
}
function cleanRows(raw) {
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const row = cleanRow(item);
    if (!row || out.some((r) => same(r.from, row.from) && same(r.to, row.to)))
      continue;
    out.push(row);
    if (out.length >= RELATIONS_ROWS_MAX)
      break;
  }
  return out;
}
function relationsOf(c) {
  const ext = c.cardExtras?.extensions;
  const raw = isObj2(ext) && isObj2(ext.molfar_relations) ? ext.molfar_relations : {};
  return { people: cleanPeople(raw.people), hidden: cleanPeople(raw.hidden), pairs: cleanRows(raw.pairs) };
}
function cleanPeople(raw) {
  const people = [];
  for (const name of Array.isArray(raw) ? raw : []) {
    const n = text(name, 80);
    if (n && !people.some((p) => same(p, n)))
      people.push(n);
    if (people.length >= RELATIONS_PEOPLE_MAX)
      break;
  }
  return people;
}
function withRelations(c, rel) {
  const extras = { ...c.cardExtras ?? {} };
  const hadExt = isObj2(extras.extensions);
  const ext = hadExt ? { ...extras.extensions } : {};
  const had = "molfar_relations" in ext;
  const people = cleanPeople(rel?.people);
  const hidden = cleanPeople(rel?.hidden);
  const pairs = cleanRows(rel?.pairs);
  if (rel && (people.length || hidden.length || pairs.length))
    ext.molfar_relations = { v: RELATIONS_VERSION, ...people.length ? { people } : {}, ...hidden.length ? { hidden } : {}, pairs };
  else
    delete ext.molfar_relations;
  if (Object.keys(ext).length || had || hadExt)
    extras.extensions = ext;
  return { cardExtras: Object.keys(extras).length ? extras : undefined };
}
function upsertRow(rows, row) {
  const rest = rows.filter((r) => !(same(r.from, row.from) && same(r.to, row.to)));
  const clean = cleanRow(row);
  const empty = !clean || clean.rung === undefined && clean.feel === undefined && !clean.ties && !clean.role;
  return empty ? rest : [...rest, clean];
}
function saveDirection(stated, shown, from, to, change) {
  const cur = shown.find((r) => same(r.from, from) && same(r.to, to));
  const opp = shown.find((r) => same(r.from, to) && same(r.to, from));
  const row = {
    from,
    to,
    ...cur?.role || change.role ? { role: cur?.role || change.role } : {},
    ...change.rung !== null ? { rung: change.rung } : {},
    ...change.feel !== null ? { feel: change.feel } : {},
    ...change.ties.length ? { ties: change.ties } : {}
  };
  let next = upsertRow(stated, row);
  const mirrored = pairMirrorOnto(opp?.ties, change.ties);
  if (opp || mirrored.length) {
    const back = { ...opp ?? { from: to, to: from }, ties: mirrored.length ? mirrored : undefined };
    if (!back.ties)
      delete back.ties;
    next = upsertRow(next, back);
  }
  return next;
}

// src/lib/lore-conditions.ts
var MORE_KEYS_MAX = 4;
var SCENE_BANDS = ["dawn", "morning", "late morning", "day", "evening", "night"];
var LOGICS = ["AND_ANY", "AND_ALL", "NOT_ANY", "NOT_ALL"];
var words = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.trim()).filter(Boolean) : [];
var sceneFilterEmpty = (f) => !f || !(f.places.length || f.present.length || f.times.length || f.weather.length);
function cleanMoreKeys(v) {
  if (!Array.isArray(v))
    return;
  const out = v.filter((b) => !!b && typeof b === "object" && !Array.isArray(b)).slice(0, MORE_KEYS_MAX).map((b) => ({ logic: LOGICS.includes(b.logic) ? b.logic : "AND_ANY", keys: words(b.keys) }));
  return out.length ? out : undefined;
}
function cleanSceneFilter(v) {
  if (!v || typeof v !== "object" || Array.isArray(v))
    return;
  const o = v;
  const f = {
    places: words(o.places),
    placesExclude: o.placesExclude === true,
    present: words(o.present),
    presentExclude: o.presentExclude === true,
    times: SCENE_BANDS.filter((b) => words(o.times).some((x) => x.toLowerCase() === b)),
    weather: words(o.weather),
    weatherExclude: o.weatherExclude === true
  };
  return sceneFilterEmpty(f) ? undefined : f;
}

// src/lib/card-ops.ts
var MAX_CHANGES = 8;
var MAX_READS = 8;
var MAX_BOOK_CHANGES = 100;
var MAX_TEXT = 20000;
var MAX_ITEMS = 40;
var MAX_ITEM = 300;
var SHOWN_TEXT = 1500;
var SHOWN_DIFF = 500;
var UNSAFE = ["__proto__", "constructor", "prototype"];

class CardOpError extends Error {
  status;
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
var fail = (message, status = 400) => {
  throw new CardOpError(message, status);
};
function isBag(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
var bagOf = (v) => isBag(v) ? v : {};
var listOf = (v) => Array.isArray(v) ? v : [];
var str = (v) => typeof v === "string" ? v : "";
var clone = (v) => v === undefined ? v : JSON.parse(JSON.stringify(v));
var equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var revisionOf = (text) => `${text.length.toString(36)}-${textHash(text, "")}`;
function onlyKeys(v, keys, what) {
  const bag = isBag(v) ? v : fail(`${what} must be an object`);
  const extra = Object.keys(bag).find((k) => !keys.includes(k));
  if (extra !== undefined)
    fail(`${what}: unknown key "${extra}"`);
  return bag;
}
function textValue(value, field, max = MAX_TEXT) {
  if (typeof value !== "string" || !value.trim())
    fail(`${field} takes a non-empty text`);
  if (value.length > max)
    fail(`${field} is over ${max} characters`);
  return value.trim();
}
function listValue(value, field) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_ITEMS)
    fail(`${field} takes a list of 1 to ${MAX_ITEMS} texts`);
  return value.map((item) => textValue(item, field, MAX_ITEM));
}
function intValue(value, field, min, max) {
  if (!Number.isInteger(value) || value < min || value > max)
    fail(`${field} takes a whole number from ${min} to ${max}`);
  return value;
}
var isEmpty = (v) => v === undefined || v === null || typeof v === "string" && !v.trim() || Array.isArray(v) && !v.length;
function clipped(value, max) {
  if (typeof value === "string")
    return value.length > max ? { value: `${value.slice(0, max)}…`, truncated: true, length: value.length } : { value };
  if (Array.isArray(value)) {
    const shown = value.slice(0, 20).map((x) => typeof x === "string" && x.length > 200 ? `${x.slice(0, 200)}…` : x);
    return equal(shown, value) ? { value } : { value: shown, truncated: true, length: value.length };
  }
  return { value: value === undefined ? null : value };
}
var CORE = {
  name: "text",
  description: "text",
  personality: "text",
  scenario: "text",
  first_mes: "text",
  mes_example: "text",
  system_prompt: "text",
  post_history_instructions: "text",
  creator_notes: "text",
  tags: "list",
  alternate_greetings: "list"
};
var VARIANTS = { description: "descVariants", personality: "personalityVariants", scenario: "scenarioVariants" };
var SOUL_CLASSES = ["romantic", "ally", "neutral", "hostile"];
var SOUL_PRONOUNS = ["she", "he", "they"];
var SOUL_GROUPS = {
  start: { keys: ["trust", "comfort", "attraction", "respect", "affection", "hostility"], min: -20, max: 20 },
  traits: { keys: ["dominance", "confidence", "shyness", "patience", "curiosity"], min: 0, max: 100 },
  spectra: { keys: ["introvert_extrovert", "cautious_reckless", "reserved_emotional", "lawful_rebellious", "suspicious_trusting", "pessimist_optimist"], min: 0, max: 100 }
};
var PROFILE_FIELDS = new Map(Object.values(SECTION_FIELDS).flatMap(({ key, fields }) => fields.map((field) => [`${key}.${field}`, { key, field }])));
var isListField = (key, field) => !!LIST_FIELDS[key]?.includes(field);
function fieldCatalogue() {
  return {
    core: Object.keys(CORE),
    profile: [...PROFILE_FIELDS.keys(), "summary", "intimacy"],
    soul: ["class", "pronouns", "coping", "aliases", ...Object.entries(SOUL_GROUPS).flatMap(([group, g]) => g.keys.map((k) => `${group}.${k}`))],
    variant: Object.keys(VARIANTS),
    relations: ["pair"]
  };
}
var extensionsOf = (card) => bagOf(card.extensions);
var profileRaw = (card) => isBag(extensionsOf(card).molfar_profile) ? extensionsOf(card).molfar_profile : undefined;
var soulsOf = (card) => bagOf(bagOf(extensionsOf(card).molfar_soul).characters);
var asExtras = (card) => ({ cardExtras: { extensions: extensionsOf(card) }, description: str(card.description), personality: str(card.personality) });
function profileSubject(profile, subject) {
  if (!profile)
    return fail("This card has no Profile: edit core fields, or start a Profile in the editor first.", 422);
  if (subject === undefined || subject === "main")
    return { profile, index: -1 };
  const match = typeof subject === "string" && /^cast:([1-9]\d{0,3})$/.exec(subject);
  const index = match ? Number(match[1]) - 1 : -1;
  const member = index >= 0 && Array.isArray(profile.cast) ? profile.cast[index] : undefined;
  if (!isBag(member))
    return fail("Unknown profile subject: take it from the outline.", 422);
  return { profile: member, index };
}
function writeProfile(c, next, now) {
  const root = profileRaw(c);
  if (root.v !== undefined && root.v !== PROFILE_VERSION)
    fail("This Profile was written by a newer version of the app.", 422);
  const free = !!normalizeProfile(root).free;
  const unwritten = !normalizeProfile(root).compiled && !str(c.description).trim() && !str(c.personality).trim();
  if (!free && !unwritten && profileOutOfDate(asExtras(c)))
    fail("The description or personality was edited by hand since the Profile wrote them. Settle that in the Profile tab first.", 422);
  const compiled = applyProfile(asExtras(c), normalizeProfile(next), now);
  const stamp = bagOf(compiled.cardExtras?.extensions).molfar_profile.compiled;
  const stored = withProfile(asExtras(c), free ? next : { ...next, compiled: { ...next.compiled, ...stamp } });
  c.extensions = stored.cardExtras.extensions;
  if (!free) {
    c.description = compiled.description;
    c.personality = compiled.personality;
  }
}
function splitField(field) {
  const text = typeof field === "string" ? field : "";
  const dot = text.indexOf(".");
  const group = text.slice(0, dot);
  const rest = text.slice(dot + 1);
  if (dot < 1 || !rest || text.split(".").some((k) => UNSAFE.includes(k)))
    fail(`Unknown field "${text}"`);
  return { group, rest };
}
function slot(card, ref) {
  const { group, rest } = splitField(ref.field);
  if (group === "core") {
    const kind = Object.prototype.hasOwnProperty.call(CORE, rest) ? CORE[rest] : fail(`Unknown field "${ref.field}"`);
    return {
      get: (c) => c[rest],
      check: (v) => kind === "list" ? listValue(v, ref.field) : textValue(v, ref.field),
      put: (c, v) => {
        const profile = profileRaw(c);
        if ((rest === "description" || rest === "personality") && profile && !normalizeProfile(profile).free) {
          fail(`This card's ${rest} is written from its Profile: change profile.* fields instead.`, 422);
        }
        c[rest] = v;
      }
    };
  }
  if (group === "profile" && (rest === "summary" || rest === "intimacy")) {
    const at = (c) => profileSubject(profileRaw(c), ref.subject);
    return {
      get: (c) => bagOf(at(c).profile[rest]).text,
      check: (v) => textValue(v, ref.field),
      put: (c, v, now) => {
        const root = profileRaw(c);
        const { profile: subject, index } = at(c);
        const stamped = summaryFits(normalizeProfile({ ...subject, [rest]: { ...bagOf(subject[rest]), text: v } }), rest);
        const changed = { ...subject, [rest]: stamped[rest] };
        writeProfile(c, index < 0 ? changed : { ...root, cast: root.cast.map((m, i) => i === index ? changed : m) }, now);
      }
    };
  }
  if (group === "profile") {
    const found = PROFILE_FIELDS.get(rest) ?? fail(`Unknown field "${ref.field}"`);
    const { key, field } = found;
    const at = (c) => profileSubject(profileRaw(c), ref.subject);
    return {
      get: (c) => bagOf(at(c).profile[key])[field],
      check: (v) => isListField(key, field) ? listValue(v, ref.field) : textValue(v, ref.field),
      put: (c, v, now) => {
        const root = profileRaw(c);
        const { profile: subject, index } = at(c);
        const changed = { ...subject, [key]: { ...bagOf(subject[key]), [field]: v } };
        writeProfile(c, index < 0 ? changed : { ...root, cast: root.cast.map((m, i) => i === index ? changed : m) }, now);
      }
    };
  }
  if (group === "soul") {
    const name = typeof ref.subject === "string" ? ref.subject : "";
    const soulAt = (c) => {
      const souls = soulsOf(c);
      if (!Object.prototype.hasOwnProperty.call(souls, name) || !isBag(souls[name]))
        fail("Unknown soul: subject is a soul name from the outline. A new soul is made in the Soul tab.", 422);
      return souls[name];
    };
    const [head = "", tail] = rest.split(".");
    let check;
    if (tail === undefined && head === "class")
      check = (v) => SOUL_CLASSES.includes(v) ? v : fail(`soul.class is one of ${SOUL_CLASSES.join(", ")}`);
    else if (tail === undefined && head === "pronouns")
      check = (v) => SOUL_PRONOUNS.includes(v) ? v : fail(`soul.pronouns is one of ${SOUL_PRONOUNS.join(", ")}`);
    else if (tail === undefined && head === "coping")
      check = (v) => textValue(v, ref.field, 300);
    else if (tail === undefined && head === "aliases")
      check = (v) => listValue(v, ref.field).length <= 16 ? listValue(v, ref.field) : fail("soul.aliases holds 16 names");
    else {
      const range = SOUL_GROUPS[head];
      if (!range || tail === undefined || !range.keys.includes(tail))
        fail(`Unknown field "${ref.field}"`);
      const [min, max] = tail === "hostility" ? [0, 100] : [range.min, range.max];
      check = (v) => intValue(v, ref.field, min, max);
    }
    return {
      get: (c) => tail === undefined ? soulAt(c)[head] : bagOf(soulAt(c)[head])[tail],
      check,
      put: (c, v) => {
        soulAt(c);
        const extensions = clone(extensionsOf(c));
        const soul = bagOf(extensions.molfar_soul);
        const characters = soul.characters;
        const one = characters[name];
        if (tail === undefined)
          one[head] = v;
        else
          one[head] = { ...bagOf(one[head]), [tail]: v };
        c.extensions = extensions;
      }
    };
  }
  if (group === "variant") {
    const key = Object.prototype.hasOwnProperty.call(VARIANTS, rest) ? VARIANTS[rest] : fail(`Unknown field "${ref.field}"`);
    const rows = (c) => listOf(bagOf(c.studio)[key]);
    const at = (c) => {
      const i = rows(c).findIndex((r) => bagOf(r).id === ref.subject);
      return i >= 0 ? i : fail("Unknown variant: subject is a variant id from the outline.", 422);
    };
    return {
      get: (c) => bagOf(rows(c)[at(c)]).content,
      check: (v) => textValue(v, ref.field),
      put: (c, v) => {
        const i = at(c);
        c.studio = { ...bagOf(c.studio), [key]: rows(c).map((r, n) => n === i ? { ...bagOf(r), content: v } : r) };
      }
    };
  }
  if (group === "relations" && rest === "pair") {
    const from = str(ref.from).trim();
    const to = str(ref.to).trim();
    if (!from || !to || samePerson(from, to))
      fail("relations.pair needs from and to: two different names");
    const rows = (c) => relationsOf(asExtras(c)).pairs;
    const at = (c) => rows(c).find((r) => samePerson(r.from, from) && samePerson(r.to, to));
    return {
      get: (c) => {
        const row = at(c);
        if (!row)
          return;
        const { from: _f, to: _t, ...state } = row;
        return state;
      },
      check: (v) => {
        const input = onlyKeys(v, ["rung", "feel", "ties", "role"], "relations.pair");
        const out = {};
        if (input.rung !== undefined)
          out.rung = intValue(input.rung, "rung", 0, 6);
        if (input.feel !== undefined)
          out.feel = intValue(input.feel, "feel", -100, 100);
        if (input.ties !== undefined) {
          const ties = listOf(input.ties);
          if (!Array.isArray(input.ties) || ties.length > 4 || ties.some((t) => !isBag(t) || !str(t.type)))
            fail("ties is a list of up to 4 { type, label? }");
          out.ties = ties;
        }
        if (input.role !== undefined)
          out.role = textValue(input.role, "role", 40);
        if (!Object.keys(out).length)
          fail("relations.pair states nothing");
        return out;
      },
      put: (c, v) => {
        const current = relationsOf(asExtras(c));
        const state = v;
        const had = at(c);
        const change = { rung: state.rung ?? had?.rung ?? null, feel: state.feel ?? had?.feel ?? null, ties: state.ties ?? had?.ties ?? [], ...state.role ?? had?.role ? { role: state.role ?? had?.role } : {} };
        const stated = state.role && had ? current.pairs.map((r) => r === had ? { ...r, role: state.role } : r) : current.pairs;
        const pairs = saveDirection(stated, stated, had?.from ?? from, had?.to ?? to, change);
        c.extensions = withRelations(asExtras(c), { ...current, pairs }).cardExtras.extensions;
      }
    };
  }
  return fail(`Unknown field "${ref.field}"`);
}
function cardOutline(card) {
  const root = profileRaw(card);
  const cast = root && Array.isArray(root.cast) ? root.cast : [];
  const summaryOf = (m) => {
    const p = normalizeProfile(m);
    return Object.fromEntries(["summary", "intimacy"].filter((kind) => summaryText(p, kind)).map((kind) => [kind, summaryOn(p, kind) ? "sent" : "kept"]));
  };
  const subjects = root ? [
    { id: "main", name: profileName(normalizeProfile(root)).slice(0, 96), ...summaryOf(root) },
    ...cast.slice(0, 31).flatMap((m, i) => isBag(m) ? [{ id: `cast:${i + 1}`, name: profileName(normalizeProfile(m), i + 1).slice(0, 96), ...summaryOf(m) }] : [])
  ] : [];
  const studio = bagOf(card.studio);
  const variants = Object.entries(VARIANTS).flatMap(([kind, key]) => listOf(studio[key]).slice(0, 20).map((v) => ({ field: `variant.${kind}`, subject: str(bagOf(v).id), label: str(bagOf(v).label).slice(0, 60), length: str(bagOf(v).content).length })));
  const sizes = Object.fromEntries(Object.keys(CORE).map((k) => [k, Array.isArray(card[k]) ? card[k].length : str(card[k]).length]).filter(([, n]) => n));
  const relations = relationsOf(asExtras(card));
  return {
    name: str(card.name).slice(0, 96),
    type: str(extensionsOf(card).molfar_card_type) || undefined,
    core: sizes,
    profile: root ? { subjects, writesText: !normalizeProfile(root).free, ...cast.length > 31 ? { truncated: true } : {} } : null,
    souls: Object.keys(soulsOf(card)).slice(0, 32),
    variants,
    relations: { pairs: relations.pairs.length, directions: relations.pairs.slice(0, 20).map((r) => ({ from: r.from, to: r.to })) }
  };
}
function readCardFields(card, refs) {
  const list = Array.isArray(refs) && refs.length && refs.length <= MAX_READS ? refs : fail(`fields is a list of 1 to ${MAX_READS}`);
  return list.map((raw) => {
    const ref = onlyKeys(raw, ["field", "subject", "from", "to"], "field");
    const value = slot(card, ref).get(card);
    return { ...ref, missing: isEmpty(value), ...clipped(value, SHOWN_TEXT) };
  });
}
function changesOf(changes, keys, max = MAX_CHANGES) {
  const list = Array.isArray(changes) && changes.length && changes.length <= max ? changes : fail(`changes is a list of 1 to ${max}`);
  return list.map((raw) => {
    const c = onlyKeys(raw, keys, "change");
    if (c.mode !== undefined && c.mode !== "fill" && c.mode !== "set")
      fail("mode is fill or set");
    return { ...c, mode: c.mode ?? "fill" };
  });
}
var BOOK_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
var ASSET_URL = /^\/v1\/assets\/[a-f0-9]{64}$/;
var validSoulName = (name) => name.length > 0 && name.length <= 60 && !UNSAFE.includes(name);
var MAX_CAST = 31;
var MAX_GALLERY = 200;
var MAX_SPRITES = 400;
var LIST_OPS = {
  "books.linked": ["add", "remove"],
  "profile.cast": ["add"],
  soul: ["add"],
  gallery: ["add", "remove"],
  sprite: ["add", "remove"]
};
var sameName = (a, b) => str(a).trim().toLowerCase() === str(b).trim().toLowerCase();
var spriteViewOf = (value) => {
  const v = typeof value === "string" ? value.trim().toLowerCase() : "";
  return ["portrait", "bust", "full"].includes(v) ? v : fail('sprite view is "portrait", "bust" or "full" (or leave it out)', 422);
};
var oneLine = (value, field, max) => {
  const text = textValue(value, field, max);
  return /[\r\n]/.test(text) ? fail(`${field} is one line`) : text;
};
function listChange(c, change, now, n, opts) {
  const { field, op, value, subject, mode } = change;
  const allowed = Object.prototype.hasOwnProperty.call(LIST_OPS, field) ? LIST_OPS[field] : fail(`${field} takes no op`);
  if (!op || !allowed.includes(op))
    fail(`${field} takes op ${allowed.join(" or ")}`);
  const studio = bagOf(c.studio);
  if (field === "books.linked") {
    const id = typeof value === "string" && BOOK_ID.test(value) ? value : fail("books.linked takes a lorebook id as value");
    const linked = listOf(studio.linkedLorebookIds).filter((x) => typeof x === "string");
    if (op === "add") {
      if (studio.embeddedLorebookId === id)
        fail("This is the card's own book already.", 422);
      if (linked.includes(id))
        fail("This book is linked already.", 422);
      if (opts.book) {
        const book = opts.book(id) ?? fail(`No lorebook ${id}.`, 422);
        if (book.ownerChatId)
          fail("A chat's world book is never linked to a card.", 422);
      }
      c.studio = { ...studio, linkedLorebookIds: [...linked, id] };
    } else {
      if (!linked.includes(id))
        fail("This book is not linked to the card.", 422);
      c.studio = { ...studio, linkedLorebookIds: linked.filter((x) => x !== id) };
    }
    return { before: op === "add" ? null : id, after: op === "add" ? id : null };
  }
  if (field === "profile.cast") {
    const root = profileRaw(c) ?? fail("This card has no Profile: start one in the editor first.", 422);
    const name = oneLine(value, "profile.cast", 80);
    const cast = Array.isArray(root.cast) ? root.cast : [];
    if (cast.length >= MAX_CAST)
      fail(`A card's Profile holds ${MAX_CAST} more characters at most.`, 422);
    if ([root, ...cast].some((m, i) => isBag(m) && sameName(profileName(normalizeProfile(m), i), name)))
      fail(`${name} is in the Profile already.`, 422);
    writeProfile(c, { ...root, cast: [...cast, { identity: { first: name } }] }, now);
    return { subject: `cast:${cast.length + 1}`, before: null, after: name };
  }
  if (field === "soul") {
    const name = str(subject).trim();
    if (!validSoulName(name))
      fail("soul takes the new name as subject: 1 to 60 characters");
    const extra = value === undefined ? {} : onlyKeys(value, ["class", "pronouns"], "soul");
    if (extra.class !== undefined && !SOUL_CLASSES.includes(extra.class))
      fail(`soul.class is one of ${SOUL_CLASSES.join(", ")}`);
    if (extra.pronouns !== undefined && !SOUL_PRONOUNS.includes(extra.pronouns))
      fail(`soul.pronouns is one of ${SOUL_PRONOUNS.join(", ")}`);
    if (Object.keys(soulsOf(c)).some((k) => sameName(k, name)))
      fail(`${name} has a soul already.`, 422);
    const extensions = clone(extensionsOf(c));
    const soul = bagOf(extensions.molfar_soul);
    const fresh = { ...extra, locked: true, ratedBy: "molfar" };
    extensions.molfar_soul = { ...soul, v: soul.v ?? 1, characters: { ...bagOf(soul.characters), [name]: fresh } };
    c.extensions = extensions;
    return { subject: name, before: null, after: fresh };
  }
  if (field === "gallery") {
    const items = listOf(studio.gallery);
    if (op === "add") {
      const input = onlyKeys(value, ["url", "caption"], "gallery");
      const url = typeof input.url === "string" && ASSET_URL.test(input.url) ? input.url : fail('gallery takes url "/v1/assets/<id>": a picture of the asset store');
      if (items.some((x) => bagOf(x).url === url))
        fail("This picture is in the gallery already.", 422);
      if (items.length >= MAX_GALLERY)
        fail(`The gallery holds ${MAX_GALLERY} pictures at most.`, 422);
      const item = { id: `gal_${(now + n).toString(36)}`, url, type: "image", caption: input.caption === undefined ? "" : oneLine(input.caption, "caption", 200) };
      c.studio = { ...studio, gallery: [...items, item] };
      return { subject: item.id, before: null, after: item };
    }
    const at = items.findIndex((x) => bagOf(x).id === subject);
    if (at < 0)
      fail("Unknown gallery item: subject is its id from the outline.", 422);
    c.studio = { ...studio, gallery: items.filter((_, i) => i !== at) };
    return { subject, before: items[at], after: null };
  }
  const input = onlyKeys(value, op === "add" ? ["name", "url", "character", "outfit", "view"] : ["name", "character", "outfit", "view"], "sprite");
  const key = {
    name: oneLine(input.name, "sprite name", 40),
    ...input.character !== undefined ? { character: oneLine(input.character, "sprite character", 60) } : {},
    ...input.outfit !== undefined && !sameName(input.outfit, "default") ? { outfit: oneLine(input.outfit, "sprite outfit", 40) } : {},
    ...input.view !== undefined && input.view !== "" ? { view: spriteViewOf(input.view) } : {}
  };
  const sprites = listOf(studio.expressions);
  const at = sprites.findIndex((s) => sameName(bagOf(s).name, key.name) && sameName(bagOf(s).character, key.character) && sameName(bagOf(s).outfit || "default", key.outfit || "default") && sameName(bagOf(s).view, key.view));
  if (op === "remove") {
    if (at < 0)
      fail("No such sprite on the card.", 422);
    c.studio = { ...studio, expressions: sprites.filter((_, i) => i !== at) };
    return { subject: key.name, before: sprites[at], after: null };
  }
  const url = typeof input.url === "string" && ASSET_URL.test(input.url) ? input.url : fail('sprite takes url "/v1/assets/<id>": a picture of the asset store');
  if (at >= 0 && mode !== "set")
    fail('This sprite is there already. Use mode "set" to replace its picture, after the user agrees.', 422);
  if (at < 0 && sprites.length >= MAX_SPRITES)
    fail(`A card holds ${MAX_SPRITES} sprites at most.`, 422);
  const sprite = { ...at >= 0 ? bagOf(sprites[at]) : key, url };
  c.studio = { ...studio, expressions: at >= 0 ? sprites.map((s, i) => i === at ? sprite : s) : [...sprites, sprite] };
  return { subject: key.name, before: at >= 0 ? sprites[at] : null, after: sprite };
}
function planCard(card, changes, now = Date.now(), opts = {}) {
  const next = clone(card);
  const diff = [];
  const seen = new Set;
  changesOf(changes, ["field", "subject", "from", "to", "value", "mode", "op"]).forEach((change, n) => {
    const { value, mode, op, ...ref } = change;
    if (op !== undefined) {
      const id = [ref.field, op, ref.subject ?? "", JSON.stringify(value ?? null)].join("|");
      if (seen.has(id))
        fail(`${ref.field} is changed twice`);
      seen.add(id);
      const { subject, before, after } = listChange(next, change, now, n, opts);
      diff.push({ field: ref.field, op, ...subject !== undefined ? { subject } : {}, before: clipped(before, SHOWN_DIFF).value, after });
      return;
    }
    if (Object.prototype.hasOwnProperty.call(LIST_OPS, ref.field))
      fail(`${ref.field} takes op ${LIST_OPS[ref.field].join(" or ")}`);
    const id = [ref.field, ref.subject ?? (ref.field.startsWith("profile.") ? "main" : ""), ref.from ?? "", ref.to ?? ""].join("|");
    if (seen.has(id))
      fail(`${ref.field} is changed twice`);
    seen.add(id);
    const access = slot(next, ref);
    const before = access.get(next);
    if (mode === "fill" && !isEmpty(before))
      fail(`${ref.field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422);
    const after = access.check(value);
    if (equal(before, after))
      return;
    access.put(next, after, now);
    diff.push({ ...ref, before: clipped(before, SHOWN_DIFF).value, after });
  });
  if (!diff.length)
    fail("Nothing would change.", 422);
  const set = {};
  const studio = {};
  for (const key of Object.keys(next))
    if (key !== "studio" && !equal(card[key], next[key]))
      set[key] = next[key];
  for (const key of Object.keys(bagOf(next.studio)))
    if (!equal(bagOf(card.studio)[key], bagOf(next.studio)[key]))
      studio[key] = bagOf(next.studio)[key];
  const derived = ["description", "personality"].filter((k) => (k in set) && !diff.some((d) => d.field === `core.${k}`));
  return { set, studio, diff, derived };
}
function applyPlan(card, plan) {
  const studioNow = bagOf(card.studio);
  const undo = { set: {}, unset: [], studio: {}, studioUnset: [], applied: clone({ set: plan.set, studio: plan.studio }) };
  for (const key of Object.keys(plan.set)) {
    if (key in card)
      undo.set[key] = clone(card[key]);
    else
      undo.unset.push(key);
  }
  for (const key of Object.keys(plan.studio)) {
    if (key in studioNow)
      undo.studio[key] = clone(studioNow[key]);
    else
      undo.studioUnset.push(key);
  }
  const next = { ...card, ...plan.set };
  if (Object.keys(plan.studio).length)
    next.studio = { ...studioNow, ...plan.studio };
  return { card: next, undo };
}
function undoPlan(card, undo) {
  const studio = { ...bagOf(card.studio) };
  for (const [key, value] of Object.entries(undo.applied.set))
    if (!equal(card[key], value))
      fail(`${key} was changed again since; undo would lose that.`, 409);
  for (const [key, value] of Object.entries(undo.applied.studio))
    if (!equal(studio[key], value))
      fail(`${key} was changed again since; undo would lose that.`, 409);
  const next = { ...card, ...undo.set };
  for (const key of undo.unset)
    delete next[key];
  if (Object.keys(undo.applied.studio).length) {
    Object.assign(studio, undo.studio);
    for (const key of undo.studioUnset)
      delete studio[key];
    next.studio = studio;
  }
  return next;
}
var MESSAGES = { min: 0, max: 9999 };
var ENTRY_FIELDS = {
  content: "text",
  title: "text",
  memo: "text",
  folder: "text",
  keys: "list",
  secondaryKeys: "list",
  enabled: "bool",
  order: { min: -1e5, max: 1e5 },
  status: ["normal", "constant", "vectorized"],
  keysRegex: "bool",
  selectiveLogic: ["AND_ANY", "AND_ALL", "NOT_ANY", "NOT_ALL"],
  moreKeys: "moreKeys",
  sceneFilter: "sceneFilter",
  position: ["before_char", "after_char", "before_em", "after_em", "before_an", "after_an", "at_depth"],
  depth: MESSAGES,
  role: ["system", "user", "assistant"],
  probability: { min: 1, max: 100 },
  group: "text",
  groupWeight: MESSAGES,
  groupPrioritize: "bool",
  sticky: MESSAGES,
  cooldown: MESSAGES,
  delay: MESSAGES,
  latch: "bool",
  secret: "secret",
  nonRecursable: "bool",
  preventFurtherRecursion: "bool",
  delayUntilRecursion: "bool",
  ignoreBudget: "bool"
};
var CLEARED = {
  memo: "",
  folder: undefined,
  secondaryKeys: [],
  group: "",
  probability: undefined,
  moreKeys: undefined,
  sceneFilter: undefined,
  secret: undefined
};
var has = (bag, key) => Object.prototype.hasOwnProperty.call(bag, key);
var entriesOf = (book) => listOf(book.entries).filter(isBag);
var badRegex = (key) => {
  const literal = /^\/(.*)\/([a-z]*)$/s.exec(key);
  try {
    new RegExp(literal ? literal[1] : key, literal ? literal[2] : "");
    return false;
  } catch {
    return true;
  }
};
function entryProblems(entry) {
  const keys = listOf(entry.keys).filter((k) => typeof k === "string" && !!k.trim());
  const out = [];
  if (!str(entry.content).trim())
    out.push("no content");
  const status = str(entry.status) || (entry.constant === true ? "constant" : "normal");
  if (status === "normal" && !keys.length)
    out.push("no keys and not constant: it never fires");
  if (entry.keysRegex === true) {
    for (const key of keys)
      if (badRegex(key))
        out.push(`bad regular expression: ${key.slice(0, 40)}`);
  }
  return out;
}
function findEntries(book, query, limit = 8) {
  const needle = str(query).trim().toLowerCase();
  const hits = entriesOf(book).filter((e) => !needle || [e.title, e.memo, e.content, ...listOf(e.keys)].some((v) => str(v).toLowerCase().includes(needle)));
  return {
    matched: hits.length,
    entries: hits.slice(0, Math.min(Math.max(1, limit), 20)).map((e) => ({
      uid: e.uid,
      title: str(e.title).slice(0, 80),
      keys: listOf(e.keys).slice(0, 8),
      enabled: e.enabled !== false,
      status: str(e.status) || "normal",
      length: str(e.content).length,
      ...entryProblems(e).length ? { problems: entryProblems(e) } : {}
    }))
  };
}
function checkBook(book) {
  const problems = entriesOf(book).filter((e) => e.enabled !== false).flatMap((e) => {
    const found = entryProblems(e);
    return found.length ? [{ uid: e.uid, title: str(e.title).slice(0, 80), problems: found }] : [];
  });
  const byKey = new Map;
  for (const e of entriesOf(book)) {
    if (e.enabled === false)
      continue;
    for (const key of listOf(e.keys)) {
      const id = str(key).trim().toLowerCase();
      if (id)
        byKey.set(id, [...byKey.get(id) ?? [], e.uid]);
    }
  }
  const shared = [...byKey].filter(([, uids]) => uids.length > 1).map(([key, uids]) => ({ key, uids }));
  return { entries: entriesOf(book).length, problems: problems.slice(0, 20), problemCount: problems.length, sharedKeys: shared.slice(0, 20), sharedKeyCount: shared.length };
}
function readEntries(book, uids) {
  const list = Array.isArray(uids) && uids.length && uids.length <= MAX_READS ? uids : fail(`uids is a list of 1 to ${MAX_READS}`);
  return list.map((uid) => {
    const entry = entriesOf(book).find((e) => e.uid === uid) ?? fail(`No entry ${String(uid)} in this book.`, 422);
    return Object.fromEntries([["uid", uid], ...Object.keys(ENTRY_FIELDS).filter((k) => entry[k] !== undefined).map((k) => [k, clipped(entry[k], SHOWN_TEXT).value])]);
  });
}
var entrySummary = (e) => ({ title: str(e.title).slice(0, 80), keys: listOf(e.keys).slice(0, 8), status: str(e.status) || "normal", length: str(e.content).length });
var wordsIn = (bag, key, field) => bag[key] === undefined || Array.isArray(bag[key]) && !bag[key].length ? [] : listValue(bag[key], `${field}.${key}`);
function entryValue(field, value) {
  const kind = has(ENTRY_FIELDS, field) ? ENTRY_FIELDS[field] : fail(`Unknown entry field "${field}"`);
  if (Array.isArray(kind))
    return kind.includes(value) ? value : fail(`${field} is one of ${kind.join(", ")}`);
  if (kind === "list")
    return listValue(value, field);
  if (kind === "bool")
    return typeof value === "boolean" ? value : fail(`${field} is true or false`);
  if (kind === "text")
    return textValue(value, field);
  if (kind === "secret") {
    const v = onlyKeys(value, ["knownBy", "cover", "reveal", "happens"], field);
    return {
      knownBy: wordsIn(v, "knownBy", field),
      cover: v.cover === undefined || v.cover === "" ? "" : textValue(v.cover, `${field}.cover`),
      reveal: wordsIn(v, "reveal", field),
      ...v.happens === undefined ? {} : { happens: textValue(v.happens, `${field}.happens`, 160) }
    };
  }
  if (kind === "moreKeys") {
    if (!Array.isArray(value) || !value.length || value.length > MORE_KEYS_MAX)
      fail(`${field} takes a list of 1 to ${MORE_KEYS_MAX} blocks {logic, keys}`);
    for (const raw of value) {
      const block = onlyKeys(raw, ["logic", "keys"], field);
      entryValue("selectiveLogic", block.logic);
      listValue(block.keys, `${field}.keys`);
    }
    return cleanMoreKeys(value);
  }
  if (kind === "sceneFilter") {
    const v = onlyKeys(value, ["places", "placesExclude", "present", "presentExclude", "times", "weather", "weatherExclude"], field);
    for (const key of ["places", "present", "weather"]) {
      wordsIn(v, key, field);
      if (v[`${key}Exclude`] !== undefined && typeof v[`${key}Exclude`] !== "boolean")
        fail(`${field}.${key}Exclude is true or false`);
    }
    const bad = wordsIn(v, "times", field).find((t) => !SCENE_BANDS.includes(t.toLowerCase()));
    if (bad)
      fail(`${field}.times is a list of ${SCENE_BANDS.join(", ")}`);
    return cleanSceneFilter(v) ?? fail(`${field} needs at least one place, name, time or weather`);
  }
  const range = kind;
  return intValue(value, field, range.min, range.max);
}
function newEntry(uid, raw) {
  const input = onlyKeys(raw, Object.keys(ENTRY_FIELDS), "entry");
  if (input.content === undefined)
    fail("A new entry needs content");
  const named = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, entryValue(k, v)]));
  const entry = {
    uid,
    title: "",
    memo: "",
    keys: [],
    keysRegex: false,
    secondaryKeys: [],
    selectiveLogic: "AND_ANY",
    status: "normal",
    content: "",
    position: "after_char",
    depth: 4,
    role: "system",
    order: 100,
    enabled: true,
    ...named
  };
  const problems = entryProblems(entry);
  if (problems.length)
    fail(`The new entry would not work: ${problems.join("; ")}`, 422);
  return entry;
}
function planBook(book, changes) {
  if (book.ownerChatId)
    fail("This book belongs to one chat's world; the World tab edits it.", 422);
  const changed = new Map;
  const added = [];
  const removed = [];
  const diff = [];
  const seen = new Set;
  let nextUid = entriesOf(book).reduce((n, e) => typeof e.uid === "number" && e.uid >= n ? e.uid + 1 : n, 1);
  const existing = (uid) => entriesOf(book).find((e) => e.uid === uid) ?? fail(`No entry ${String(uid)} in this book.`, 422);
  for (const change of changesOf(changes, ["uid", "field", "value", "mode", "op", "entry"], MAX_BOOK_CHANGES)) {
    const { uid, field, value, mode } = change;
    const op = change.op;
    if (op === "add") {
      onlyKeys(change, ["op", "entry", "mode"], "add");
      const entry = newEntry(nextUid++, change.entry);
      added.push(entry);
      diff.push({ uid: entry.uid, field: "entry", op: "add", before: null, after: entrySummary(entry) });
      continue;
    }
    if (op === "delete") {
      onlyKeys(change, ["op", "uid", "mode"], "delete");
      if (removed.includes(uid) || changed.has(uid))
        fail(`Entry ${String(uid)} is changed twice`);
      removed.push(uid);
      diff.push({ uid, field: "entry", op: "delete", before: entrySummary(existing(uid)), after: null });
      continue;
    }
    if (op !== undefined)
      fail("op is add or delete; an edit names uid and field");
    if (removed.includes(uid))
      fail(`Entry ${String(uid)} is deleted and changed`);
    if (seen.has(`${String(uid)}|${field}`))
      fail(`${field} of entry ${String(uid)} is changed twice`);
    seen.add(`${String(uid)}|${field}`);
    const entry = changed.get(uid) ?? clone(existing(uid));
    const before = entry[field];
    if (mode === "fill" && !isEmpty(before) && has(ENTRY_FIELDS, field))
      fail(`${field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422);
    const cleared = value === null && has(CLEARED, field);
    const after = cleared ? clone(CLEARED[field]) : entryValue(field, value);
    if (equal(before, after) || cleared && isEmpty(before))
      continue;
    if (after === undefined)
      delete entry[field];
    else
      entry[field] = after;
    changed.set(uid, entry);
    diff.push({ uid, field, before: clipped(before, SHOWN_DIFF).value, after: after ?? null });
  }
  if (!diff.length)
    fail("Nothing would change.", 422);
  return { entries: [...changed.values(), ...added], removed, diff };
}
function applyBook(book, plan) {
  const byUid = new Map(plan.entries.map((e) => [e.uid, e]));
  const undo = { was: [], now: [] };
  const entries = [];
  listOf(book.entries).forEach((e, index) => {
    const uid = bagOf(e).uid;
    if (plan.removed.includes(uid)) {
      undo.was.push({ uid, entry: clone(e), index });
      undo.now.push({ uid, entry: null });
    } else if (byUid.has(uid)) {
      undo.was.push({ uid, entry: clone(e), index });
      undo.now.push({ uid, entry: clone(byUid.get(uid)) });
      entries.push(byUid.get(uid));
      byUid.delete(uid);
    } else
      entries.push(e);
  });
  for (const [uid, entry] of byUid) {
    undo.was.push({ uid, entry: null, index: -1 });
    undo.now.push({ uid, entry: clone(entry) });
    entries.push(entry);
  }
  return { book: { ...book, entries }, undo };
}
function undoBook(book, undo) {
  const list = listOf(book.entries);
  for (const { uid, entry } of undo.now) {
    if (!equal(list.find((e) => bagOf(e).uid === uid) ?? null, entry))
      fail(`Entry ${String(uid)} was changed again since; undo would lose that.`, 409);
  }
  const back = new Map(undo.was.map((w) => [w.uid, w.entry]));
  const entries = list.flatMap((e) => {
    const uid = bagOf(e).uid;
    if (!back.has(uid))
      return [e];
    const was = back.get(uid);
    back.delete(uid);
    return was ? [was] : [];
  });
  for (const w of undo.was.filter((x) => x.entry && back.has(x.uid)).sort((a, b) => a.index - b.index))
    entries.splice(w.index < 0 ? entries.length : Math.min(w.index, entries.length), 0, w.entry);
  return { ...book, entries };
}
function planNewBook(name, changes) {
  const title = oneLine(name, "name", 120);
  const empty = {
    name: title,
    folderId: null,
    globalActive: false,
    linkedCharacterIds: [],
    entries: [],
    settings: { scanDepth: 4, contextPercent: 25, budgetCap: 0, minActivations: 0, maxRecursion: 2, insertionStrategy: "character_first", caseSensitive: false, wholeWords: true, groupScoring: false, recursiveScan: true, includeNames: true, overflowAlert: true },
    vectorized: { embedding: "all-MiniLM-L6-v2", queryMessages: 2, scoreThreshold: 0.35, topK: 10 },
    isEmbedded: false,
    formatTemplate: ""
  };
  if (changes === undefined || Array.isArray(changes) && !changes.length)
    return { book: empty, diff: [{ uid: null, field: "book", op: "add", before: null, after: { name: title, entries: 0 } }] };
  if (Array.isArray(changes) && changes.some((c) => bagOf(c).op !== "add"))
    fail('A new book takes only {op:"add", entry} changes');
  const plan = planBook(empty, changes);
  return { book: { ...empty, entries: plan.entries }, diff: [{ uid: null, field: "book", op: "add", before: null, after: { name: title, entries: plan.entries.length } }, ...plan.diff] };
}
var HABIT_MAX = 30;
var DICE_SAME = 0.85;
var APOS = /['’ʼ‘`´ʹ′]/g;
var trigrams = (text) => {
  const t = text.normalize("NFD").replace(/́/g, "").normalize("NFC").toLowerCase().replace(APOS, "'").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  const out = new Set;
  if (t.length < 3) {
    if (t)
      out.add(t);
    return out;
  }
  for (let i = 0;i + 3 <= t.length; i++)
    out.add(t.slice(i, i + 3));
  return out;
};
function similar(a, b) {
  const x = trigrams(a);
  const y = trigrams(b);
  if (!x.size || !y.size)
    return false;
  let hit = 0;
  for (const g of x)
    if (y.has(g))
      hit++;
  return 2 * hit / (x.size + y.size) >= DICE_SAME;
}
function habitsOf(memory) {
  const m = bagOf(memory);
  return listOf(m.habits ?? m.skills).filter((k) => isBag(k) && !!str(k.id));
}
var habitName = (v) => textValue(str(v).replace(/\s+/g, " "), "name", 80);
function habitRule(v) {
  const lines = str(v).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length || lines.length > 6)
    fail("rule takes 1 to 6 lines");
  return textValue(lines.join(`
`), "rule", 700);
}
var habitWhen = (v) => v === "" ? "" : oneLine(str(v).replace(/\s+/g, " "), "when", 160);
function planHabits(memory, changes) {
  const m = bagOf(memory);
  const habits = clone(habitsOf(memory));
  const top = habits.reduce((n, k) => Math.max(n, Number(str(k.id).replace(/\D/g, "")) || 0), 0);
  let counter = Math.max(Number(m.nextHabit ?? m.nextSkill) || 0, top);
  const diff = [];
  const touched = new Set;
  for (const change of changesOf(changes, ["op", "id", "name", "rule", "when", "on", "mode"])) {
    const { op, mode } = change;
    if (op === "add") {
      onlyKeys(change, ["op", "name", "rule", "when", "mode"], "add");
      if (habits.length >= HABIT_MAX)
        fail(`A card holds at most ${HABIT_MAX} habits.`, 422);
      const rule = habitRule(change.rule);
      if (habits.some((k) => similar(str(k.rule), rule)))
        fail("A habit with this rule is already there.", 422);
      const habit = { id: `k${++counter}`, name: habitName(change.name), rule, when: change.when === undefined ? "" : habitWhen(change.when), on: true, origin: "molfar", state: "proposed" };
      habits.push(habit);
      diff.push({ id: habit.id, field: "habit", op: "add", before: null, after: habit });
      continue;
    }
    if (op !== "edit" && op !== "remove")
      fail("op is add, edit or remove");
    const id = str(change.id);
    if (touched.has(id))
      fail(`Habit ${id} is changed twice`);
    touched.add(id);
    const at = habits.findIndex((k) => k.id === id);
    if (at < 0)
      fail(`No habit ${id} on this card.`, 422);
    const habit = habits[at];
    if (habit.state !== "proposed" && mode !== "set")
      fail(`Habit ${id} is the user's (accepted). Use mode "set" to change it, after the user agrees.`, 422);
    if (op === "remove") {
      onlyKeys(change, ["op", "id", "mode"], "remove");
      habits.splice(at, 1);
      diff.push({ id, field: "habit", op: "remove", before: habit, after: null });
      continue;
    }
    onlyKeys(change, ["op", "id", "name", "rule", "when", "on", "mode"], "edit");
    const next = { ...habit };
    if (change.name !== undefined)
      next.name = habitName(change.name);
    if (change.rule !== undefined)
      next.rule = habitRule(change.rule);
    if (change.when !== undefined)
      next.when = habitWhen(change.when);
    if (change.on !== undefined)
      next.on = typeof change.on === "boolean" ? change.on : fail("on is true or false");
    if (change.rule !== undefined && habits.some((k, i) => i !== at && similar(str(k.rule), str(next.rule))))
      fail("A habit with this rule is already there.", 422);
    for (const field of ["name", "rule", "when", "on"])
      if (!equal(habit[field], next[field]))
        diff.push({ id, field, before: clipped(habit[field], SHOWN_DIFF).value, after: next[field] });
    habits[at] = next;
  }
  if (!diff.length)
    fail("Nothing would change.", 422);
  const { skills: _s, nextSkill: _n, ...rest } = m;
  return { memory: { ...rest, v: rest.v ?? 1, habits, nextHabit: counter }, diff };
}
// ==== END GENERATED: card-ops ====
const KEEP_MS = 60 * 60_000;
const DIR = ".cache/card-ops";
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const MAX_REPLY = 24_000;
const MAX_CHAT_METAS = 1000;
const KINDS = ["card", "lorebook", "new-lorebook", "habits"];

function idOf(value, what) {
  if (typeof value !== "string" || !ID.test(value)) throw new CardOpError(what + " is missing or not an id");
  return value;
}
function exactKeys(value, keys, what) {
  if (!isBag(value)) throw new CardOpError(what + " must be an object");
  const extra = Object.keys(value).find((k) => !keys.includes(k));
  if (extra !== undefined) throw new CardOpError(what + ': unknown key "' + extra + '"');
  return value;
}

/** A new book is written as a lorebook; habits live in the card's memory file. */
const pathOf = (kind, id) =>
  kind === "card" ? "characters/" + id + "/card.json" : kind === "habits" ? "characters/" + id + "/memory.json" : "lorebooks/" + id + ".json";

/** Size and write time, the mark the engine's own `rev` uses: hashing a card with inline images takes seconds in
 *  the sandbox. A hash of the text where the host has no stat. */
function revisionAt(fs, rel, text) {
  let st = null;
  try { st = typeof fs.stat === "function" ? fs.stat(rel) : null; } catch { /* hashed below */ }
  return st ? Number(st.size).toString(36) + "-" + Math.round(Number(st.mtimeMs) * 1000).toString(36) : revisionOf(text);
}

/** The stored text and its parse; 404 when there is no such card or book. Habits of a card with no memory file
 *  yet are null, revision "none". */
function load(fs, kind, id) {
  if (kind === "habits") load(fs, "card", id);
  let raw;
  try { raw = fs.read(pathOf(kind, id)); } catch {
    if (kind === "habits") return { value: null, revision: "none" };
    throw new CardOpError("No such " + kind + ": " + id, 404);
  }
  let value;
  try { value = JSON.parse(raw); } catch { throw new CardOpError("The stored " + kind + " is not valid JSON; nothing was changed.", 422); }
  if (!isBag(value)) throw new CardOpError("The stored " + kind + " is not an object.", 422);
  return { value, revision: revisionAt(fs, pathOf(kind, id), raw) };
}
const save = (fs, kind, id, value) => {
  const text = JSON.stringify(value, null, 2) + "\n";
  try { fs.write(pathOf(kind, id), text); } catch (e) {
    if (!String(e && e.message).includes("too large")) throw e;
    throw new CardOpError("This " + kind + " file is over the 16 MB a plugin may write (inline images). Nothing was written.", 413);
  }
  return revisionAt(fs, pathOf(kind, id), text);
};

const optionalJson = (fs, rel) => { try { return JSON.parse(fs.read(rel)); } catch { return null; } };
const listDir = (fs, dir) => { try { return fs.list(dir); } catch { return []; } };
const bookAt = (fs) => (id) => (ID.test(id) ? optionalJson(fs, "lorebooks/" + id + ".json") : null);

// ---------- previews and undo records ----------

function keep(fs, kind, record) {
  const now = Date.now();
  for (const file of listDir(fs, DIR)) {
    const held = optionalJson(fs, DIR + "/" + file);
    if (!held || now - held.at > KEEP_MS) fs.remove(DIR + "/" + file);
  }
  const id = kind + "-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  fs.write(DIR + "/" + id + ".json", JSON.stringify({ ...record, at: now }));
  return id;
}

function held(fs, kind, id) {
  idOf(id, kind + " id");
  const record = id.startsWith(kind + "-") ? optionalJson(fs, DIR + "/" + id + ".json") : null;
  if (!record || Date.now() - record.at > KEEP_MS) throw new CardOpError("Unknown, expired or already used " + kind + ". Read again and preview again.", 404);
  return record;
}
const drop = (fs, id) => fs.remove(DIR + "/" + id + ".json");

// ---------- who uses a book ----------

/** Which cards name this book. A card with inline images is megabytes, so it is parsed only when its text has the id. */
function cardsUsing(fs, bookId) {
  const names = [];
  const needle = JSON.stringify(bookId);
  for (const cid of listDir(fs, "characters")) {
    if (cid.startsWith("_")) continue;
    let raw = "";
    try { raw = fs.read("characters/" + cid + "/card.json"); } catch { continue; }
    if (!raw.includes(needle)) continue;
    try {
      const card = JSON.parse(raw);
      const studio = isBag(card.studio) ? card.studio : {};
      if (studio.embeddedLorebookId === bookId || (studio.linkedLorebookIds || []).includes(bookId)) names.push({ id: cid, name: String(card.name || "").slice(0, 60) });
    } catch { /* an unreadable card links nothing */ }
  }
  return names;
}

/** Everything a change to this book reaches besides cards: groups (their own books), personas (bound books),
 *  chats (the books resolved into their meta, or their world book) and "every chat" for a global book. */
function othersUsing(fs, bookId, book) {
  const needle = JSON.stringify(bookId);
  const scan = (dir, suffix, test, label, limit) => {
    const out = [];
    let seen = 0;
    for (const file of listDir(fs, dir)) {
      if (!file.endsWith(suffix) || file.startsWith("_")) continue;
      if (limit && ++seen > limit) return { list: out, partial: true };
      let raw = "";
      try { raw = fs.read(dir + "/" + file); } catch { continue; }
      if (!raw.includes(needle)) continue;
      try {
        const v = JSON.parse(raw);
        if (isBag(v) && test(v)) out.push({ id: file.slice(0, -suffix.length), name: String(v[label] || "").slice(0, 60) });
      } catch { /* unreadable: names nothing */ }
    }
    return { list: out, partial: false };
  };
  const has = (list) => Array.isArray(list) && list.includes(bookId);
  const groups = scan("groups", ".json", (g) => g.embeddedLorebookId === bookId || has(g.linkedLorebookIds), "name").list;
  const personas = scan("personas", ".json", (p) => has(p.lorebookIds) || p.ownLorebookId === bookId, "name").list;
  const chats = scan("chats", ".meta.json", (m) => has(m.lorebookIds) || m.worldBookId === bookId, "title", MAX_CHAT_METAS);
  const out = {};
  if (book && book.globalActive === true) out.global = true;
  if (groups.length) out.groups = groups.slice(0, 8);
  if (personas.length) out.personas = personas.slice(0, 8);
  if (chats.list.length) { out.chats = chats.list.slice(0, 8); out.chatCount = chats.list.length; }
  if (chats.partial) out.chatsPartial = true;
  return out;
}

// ---------- reads ----------

function outline(fs, characterId) {
  const { value: card, revision } = load(fs, "card", characterId);
  const studio = isBag(card.studio) ? card.studio : {};
  const linked = Array.isArray(studio.linkedLorebookIds) ? studio.linkedLorebookIds : [];
  const embedded = typeof studio.embeddedLorebookId === "string" ? studio.embeddedLorebookId : "";
  const books = [...new Set([embedded, ...linked])].filter((b) => typeof b === "string" && ID.test(b)).slice(0, 12).map((bookId) => {
    const book = optionalJson(fs, "lorebooks/" + bookId + ".json");
    if (!book) return { id: bookId, missing: true };
    const others = cardsUsing(fs, bookId).filter((c) => c.id !== characterId);
    return {
      id: bookId,
      name: String(book.name || "").slice(0, 80),
      entries: Array.isArray(book.entries) ? book.entries.length : 0,
      as: bookId === embedded ? "embedded" : "linked",
      ...(others.length ? { sharedWithCount: others.length, sharedWith: others.slice(0, 8) } : {}),
    };
  });
  const memory = optionalJson(fs, "characters/" + characterId + "/memory.json");
  const habits = habitsOf(memory).length;
  // pictures by id and name only: a URL may be a data URL of hundreds of kilobytes
  const gallery = (Array.isArray(studio.gallery) ? studio.gallery : []).filter(isBag);
  const sprites = (Array.isArray(studio.expressions) ? studio.expressions : []).filter(isBag);
  const pictures = {
    gallery: gallery.slice(0, 20).map((g) => ({ id: String(g.id || ""), caption: String(g.caption || "").slice(0, 60), stored: ASSET_URL.test(String(g.url || "")) })),
    galleryCount: gallery.length,
    sprites: sprites.slice(0, 40).map((s) => ({ name: String(s.name || ""), ...(s.character ? { character: String(s.character) } : {}), ...(s.outfit ? { outfit: String(s.outfit) } : {}), ...(s.view ? { view: String(s.view) } : {}) })),
    spriteCount: sprites.length,
  };
  return { characterId, revision, ...cardOutline(card), books, habits, pictures };
}

function fields(fs, query) {
  const characterId = idOf(query.characterId, "characterId");
  const { value: card, revision } = load(fs, "card", characterId);
  const refs = String(query.fields || "").split(",").filter(Boolean).map((field) => ({
    field,
    ...(query.subject ? { subject: String(query.subject) } : {}),
    ...(field === "relations.pair" ? { from: String(query.from || ""), to: String(query.to || "") } : {}),
  }));
  return { characterId, revision, fields: readCardFields(card, refs) };
}

function lore(fs, query) {
  const bookId = idOf(query.bookId, "bookId");
  const { value: book, revision } = load(fs, "lorebook", bookId);
  const users = cardsUsing(fs, bookId);
  const others = othersUsing(fs, bookId, book);
  const head = {
    bookId,
    revision,
    name: String(book.name || "").slice(0, 80),
    ...(book.ownerChatId ? { chatWorldBook: true } : {}),
    usedBy: users.length,
    ...(users.length > 1 ? { shared: users.slice(0, 8) } : {}),
    ...(Object.keys(others).length ? { alsoUsedBy: others } : {}),
  };
  if (query.uids) return { ...head, entries: readEntries(book, String(query.uids).split(",").map(Number)) };
  if (query.check) return { ...head, check: checkBook(book) };
  return { ...head, ...findEntries(book, query.q, Number(query.limit) || 8) };
}

function habits(fs, query) {
  const characterId = idOf(query.characterId, "characterId");
  const { value, revision } = load(fs, "habits", characterId);
  const list = habitsOf(value).map((k) => ({ id: k.id, name: k.name, rule: k.rule, when: k.when || "", on: k.on !== false, origin: k.origin || "user", state: k.state === "proposed" ? "proposed" : "accepted" }));
  return { characterId, revision, habits: list, max: HABIT_MAX };
}

// ---------- writes ----------

/** The plan of a preview; run again at apply, against the file as it is then. */
function planOf(fs, kind, value, record) {
  if (kind === "card") return planCard(value, record.changes, record.now, { book: bookAt(fs) });
  if (kind === "lorebook") return planBook(value, record.changes);
  if (kind === "habits") return planHabits(value, record.changes);
  return planNewBook(record.name, record.changes);
}

/** A big lorebook change answers with its values cut short: the preview is kept already, and an answer over the
 *  limit would lose its id. */
function shortDiff(diff) {
  if (JSON.stringify(diff).length < MAX_REPLY / 2) return diff;
  const cut = (v) => (v === null || v === undefined ? null : v.title !== undefined ? { title: v.title } : shortValue(v).slice(0, 40));
  return diff.map((d) => ({ uid: d.uid, field: d.field, ...(d.op ? { op: d.op } : {}), before: cut(d.before), after: cut(d.after) }));
}

function preview(fs, body) {
  exactKeys(body, ["v", "target", "base", "changes"], "request");
  if (body.v !== 1) throw new CardOpError("Unsupported request version");
  const target = exactKeys(body.target, ["kind", "id", "name"], "target");
  if (!KINDS.includes(target.kind)) throw new CardOpError("target.kind is " + KINDS.join(", "));
  const now = Date.now();
  if (target.kind === "new-lorebook") {
    if (target.id !== undefined || body.base !== undefined) throw new CardOpError("A new book takes target.name, and no id or base");
    const plan = planNewBook(target.name, body.changes);
    const id = "book_" + Math.random().toString(36).slice(2, 10);
    const previewId = keep(fs, "preview", { kind: "new-lorebook", id, name: target.name, changes: body.changes, now });
    return { previewId, bookId: id, diff: shortDiff(plan.diff) };
  }
  if (target.name !== undefined) throw new CardOpError('target: unknown key "name"');
  const id = idOf(target.id, "target.id");
  const { value, revision } = load(fs, target.kind, id);
  if (body.base !== revision) throw new CardOpError("The " + target.kind + " changed since it was read (or base is missing). Read it again.", 409);
  const plan = planOf(fs, target.kind, value, { changes: body.changes, now });
  const previewId = keep(fs, "preview", { kind: target.kind, id, base: revision, changes: body.changes, now });
  const shared = target.kind === "lorebook" ? cardsUsing(fs, id) : [];
  const others = target.kind === "lorebook" ? othersUsing(fs, id, value) : {};
  return {
    previewId,
    revision,
    diff: target.kind === "lorebook" ? shortDiff(plan.diff) : plan.diff,
    ...(plan.derived && plan.derived.length ? { alsoRewrites: plan.derived } : {}),
    ...(shared.length > 1 ? { affects: shared.slice(0, 8), affectsCount: shared.length } : {}),
    ...(Object.keys(others).length ? { affectsAlso: others } : {}),
  };
}

function apply(fs, body) {
  exactKeys(body, ["v", "previewId"], "request");
  if (body.v !== 1) throw new CardOpError("Unsupported request version");
  const wanted = held(fs, "preview", body.previewId);
  if (wanted.kind === "new-lorebook") {
    if (optionalJson(fs, pathOf("lorebook", wanted.id))) { drop(fs, body.previewId); throw new CardOpError("A book with this id appeared meanwhile. Preview again.", 409); }
    const { book } = planNewBook(wanted.name, wanted.changes);
    const written = save(fs, "lorebook", wanted.id, { id: wanted.id, ...book });
    drop(fs, body.previewId);
    const undoId = keep(fs, "undo", { kind: "new-lorebook", id: wanted.id, written });
    return { ok: true, bookId: wanted.id, revision: written, undoId };
  }
  const { value, revision } = load(fs, wanted.kind, wanted.id);
  if (revision !== wanted.base) {
    drop(fs, body.previewId);
    throw new CardOpError("The " + wanted.kind + " changed after the preview. Nothing was written; read it again.", 409);
  }
  const plan = planOf(fs, wanted.kind, value, wanted);
  let next;
  let undo;
  if (wanted.kind === "card") ({ card: next, undo } = applyPlan(value, plan));
  else if (wanted.kind === "lorebook") ({ book: next, undo } = applyBook(value, plan));
  else {
    next = plan.memory;
    undo = { before: value, after: plan.memory.habits };
  }
  const written = save(fs, wanted.kind, wanted.id, next);
  drop(fs, body.previewId);
  const undoId = keep(fs, "undo", { kind: wanted.kind, id: wanted.id, undo });
  return { ok: true, revision: written, undoId };
}

function undo(fs, body) {
  exactKeys(body, ["v", "undoId"], "request");
  if (body.v !== 1) throw new CardOpError("Unsupported request version");
  const record = held(fs, "undo", body.undoId);
  if (record.kind === "new-lorebook") {
    const { revision } = load(fs, "lorebook", record.id);
    if (revision !== record.written) throw new CardOpError("The new book was changed since; undo would lose that.", 409);
    const users = cardsUsing(fs, record.id);
    const others = othersUsing(fs, record.id, null);
    if (users.length || Object.keys(others).length) throw new CardOpError("The new book is linked since: unlink it first.", 409);
    fs.remove(pathOf("lorebook", record.id));
    drop(fs, body.undoId);
    return { ok: true, removed: record.id };
  }
  const { value } = load(fs, record.kind, record.id);
  let next;
  if (record.kind === "card") next = undoPlan(value, record.undo);
  else if (record.kind === "lorebook") {
    // records written before #632 hold { before, after }: the changed entries as they were and as written
    const u = record.undo.now ? record.undo : { was: record.undo.before.map((e) => ({ uid: e.uid, entry: e, index: -1 })), now: record.undo.after.map((e) => ({ uid: e.uid, entry: e })) };
    next = undoBook(value, u);
  } else {
    if (JSON.stringify(habitsOf(value)) !== JSON.stringify(record.undo.after)) throw new CardOpError("The habits were changed again since; undo would lose that.", 409);
    // the counter stays where it is: an id is never given twice
    const was = record.undo.before;
    next = { ...value, habits: habitsOf(was) };
  }
  const revision = save(fs, record.kind, record.id, next);
  drop(fs, body.undoId);
  return { ok: true, revision };
}

// ---------- the user's yes (#632) ----------

/** One diff line for the card the user reads: where, what happens, the old and the new value in short. */
const shortValue = (v) => {
  if (v === null || v === undefined || v === "") return "(empty)";
  const text = typeof v === "string" ? v : JSON.stringify(v);
  return text.length > 160 ? text.slice(0, 157) + "..." : text;
};
/** A whole entry in one line, for a book: its title (or first keys) and what sets it off. */
const entryLine = (e) => (e.title || "(no title)") + (e.status === "constant" ? " [always on]" : e.keys && e.keys.length ? " (" + e.keys.slice(0, 4).join(", ") + (e.keys.length > 4 ? ", ..." : "") + ")" : "");
function diffLine(d) {
  if (d.field === "entry") return d.op === "add" ? "+ " + entryLine(d.after).slice(0, 160) : "- " + entryLine(d.before).slice(0, 160);
  const where = [d.field, d.subject, d.uid !== undefined ? "entry " + d.uid : undefined, d.id, d.from && d.to ? d.from + " -> " + d.to : undefined]
    .filter((x) => x !== undefined && x !== "")
    .join(" / ");
  if (d.op === "add") return "+ " + where + ": " + shortValue(d.after);
  if (d.op === "remove" || d.op === "delete") return "- " + where + ": " + shortValue(d.before);
  return "~ " + where + ": " + shortValue(d.before) + "  =>  " + shortValue(d.after);
}
const MAX_CARD_LINES = 100;
/** The engine cuts a card's detail at 4000 characters: stop before that, so the count and the footer stay on it. */
const MAX_CARD_TEXT = 3600;
function cardDetail(lines, footer) {
  const shown = [];
  let size = 0;
  for (const line of lines.slice(0, MAX_CARD_LINES)) {
    size += line.length + 1;
    if (size > MAX_CARD_TEXT && shown.length) break;
    shown.push(line);
  }
  if (lines.length > shown.length) shown.push("... and " + (lines.length - shown.length) + " more");
  return [...shown, ...(footer ? ["", footer] : [])].join("\n");
}
const nameOf = (fs, kind, id, value) => {
  const own = kind === "card" ? value && value.name : kind === "habits" ? (optionalJson(fs, pathOf("card", id)) || {}).name : value && value.name;
  return typeof own === "string" && own.trim() ? own.trim().slice(0, 80) : id;
};
const where = (kind, name) =>
  kind === "card" ? name + "'s card" : kind === "habits" ? name + "'s habits" : 'the lorebook "' + name + '"';

/** What the agent shows the user before an apply or an undo it asked for. Checks the request first, so a stale
 *  preview fails before anyone is asked. The engine sends the request again, marked confirmed, only on yes. */
function confirmFor(fs, action, body) {
  if (action === "apply") {
    exactKeys(body, ["v", "previewId"], "request");
    const wanted = held(fs, "preview", body.previewId);
    if (wanted.kind === "new-lorebook") {
      const entries = planNewBook(wanted.name, wanted.changes).diff.filter((d) => d.field === "entry");
      const n = entries.length;
      return { question: 'Create the lorebook "' + String(wanted.name).slice(0, 80) + '" with ' + n + (n === 1 ? " entry?" : " entries?"), ...(n ? { detail: cardDetail(entries.map(diffLine)) } : {}), yes: "Create", no: "Skip" };
    }
    const { value, revision } = load(fs, wanted.kind, wanted.id);
    if (revision !== wanted.base) throw new CardOpError("The " + wanted.kind + " changed after the preview. Nothing was written; read it again.", 409);
    const plan = planOf(fs, wanted.kind, value, wanted);
    const n = plan.diff.length;
    let footer = "";
    if (wanted.kind === "lorebook") {
      const cards = cardsUsing(fs, wanted.id);
      const others = othersUsing(fs, wanted.id, value);
      const reach = [
        cards.length > 1 ? cards.length + " cards" : "",
        others.groups ? others.groups.length + " groups" : "",
        others.personas ? others.personas.length + " personas" : "",
        others.chatCount ? others.chatCount + " chats" : "",
        others.global ? "every chat (global book)" : "",
      ].filter(Boolean);
      if (reach.length) footer = "This book is shared: the change reaches " + reach.join(", ") + ".";
    }
    return {
      question: "Change " + n + (n === 1 ? " thing" : " things") + " in " + where(wanted.kind, nameOf(fs, wanted.kind, wanted.id, value)) + "?",
      detail: cardDetail(plan.diff.map(diffLine), footer),
      yes: "Apply",
      no: "Skip",
    };
  }
  exactKeys(body, ["v", "undoId"], "request");
  const record = held(fs, "undo", body.undoId);
  if (record.kind === "new-lorebook") {
    const book = optionalJson(fs, pathOf("lorebook", record.id));
    return { question: 'Delete the lorebook "' + nameOf(fs, "lorebook", record.id, book) + '" that Molfar just made?', detail: "Undo of Molfar's change: the new book goes away.", yes: "Undo", no: "Keep it" };
  }
  const { value } = load(fs, record.kind, record.id);
  return { question: "Undo Molfar's change to " + where(record.kind, nameOf(fs, record.kind, record.id, value)) + "?", detail: "Puts back what was there before that change.", yes: "Undo", no: "Keep it" };
}

export function handleRoute(req, host) {
  const [head, action, rest] = String(req.path || "").replace(/^\/+/, "").split("/");
  if (head !== "card-ops" || rest !== undefined) return null;
  const query = req.query || {};
  try {
    let json = null;
    if (req.method === "GET" && action === "outline") json = outline(host.fs, idOf(query.characterId, "characterId"));
    else if (req.method === "GET" && action === "fields") json = fields(host.fs, query);
    else if (req.method === "GET" && action === "lore") json = lore(host.fs, query);
    else if (req.method === "GET" && action === "habits") json = habits(host.fs, query);
    // the field ids a reader may ask for (the engine's access for external apps, Molfar.Vertep#626)
    else if (req.method === "GET" && action === "catalogue") json = { fields: fieldCatalogue() };
    else if (req.method === "POST" && action === "preview") json = preview(host.fs, req.body);
    else if (req.method === "POST" && (action === "apply" || action === "undo") && req.from === "agent" && req.confirmed !== true) {
      // the agent writes only after the user's yes: the engine shows this card and repeats the request (#632)
      return { status: 428, json: { error: "This change waits for the user's yes.", confirm: confirmFor(host.fs, action, req.body) } };
    } else if (req.method === "POST" && action === "apply") json = apply(host.fs, req.body);
    else if (req.method === "POST" && action === "undo") json = undo(host.fs, req.body);
    else return null;
    if (JSON.stringify(json).length > MAX_REPLY) return { status: 413, json: { error: "The answer is too large: ask for fewer fields or entries." } };
    return { status: 200, json };
  } catch (e) {
    if (e instanceof CardOpError) return { status: e.status, json: { error: e.message } };
    throw e;
  }
}
