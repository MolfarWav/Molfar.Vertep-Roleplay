/**
 * Card operations for the built-in agent and the editors (Molfar.Vertep#623). What a field is and how it is
 * changed is src/lib/card-ops.ts, carried below as a generated block; this file only reads, checks and writes.
 *
 * Routes (relative to /v1/apps/roleplay). Nothing here takes a file path, only IDs.
 *   GET  /card-ops/outline?characterId=        name, subjects, text sizes, variants, relations, linked books, habits, revision
 *   GET  /card-ops/fields?characterId=&fields=core.scenario,profile.identity.age[&subject=][&from=&to=]   up to 8 fields
 *   GET  /card-ops/lore?bookId=[&q=word] | [&uids=1,2] | [&check=1]     find entries, read entries, check triggers
 *   POST /card-ops/preview {v:1, target:{kind:"card"|"lorebook", id}, base, changes}  -> {previewId, diff}; writes no card
 *          card change: {field, subject?, from?, to?, value, mode?}; lorebook change: {uid, field, value, mode?}
 *          (mode "fill", the default, writes only an empty field; "set" replaces)
 *   POST /card-ops/apply {v:1, previewId}      writes it if the file is still what was previewed -> {undoId}
 *   POST /card-ops/undo {v:1, undoId}          puts those fields back unless they changed again
 * A live trigger probe is the app's POST /wi-test; agent drafts are checked by GET /agents/drafts.
 */

// ==== BEGIN GENERATED: src/lib/card-ops.ts (bun scripts/sync-card-ops.ts) ====
// sources=94f49976c3e1ac6a block=53a22b3f06091c2d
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
var SEXUALITY = [
  ["orientation", "Orientation"],
  ["romantic", "Romantic orientation"],
  ["relationshipStyle", "Relationship style"],
  ["libido", "Libido"],
  ["position", "Position"],
  ["experience", "Experience"]
];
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
  behaviors: BEHAVIORS.map(([k]) => k),
  goals: GOALS.map(([k]) => k),
  background: [...BACKGROUND.map(([k]) => k), ...CIRCLES.map(([k]) => k), "summary"],
  trauma: ["coping"],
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
  for (const k of ["identity", "appearance", "lists", "behaviors", "goals", "background", "trauma", "sexuality", "sections", "notes", "compiled"]) {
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
function sectionOn(p, id) {
  const set = isObj(p.sections) ? p.sections[id] : undefined;
  if (typeof set === "boolean")
    return set;
  if (id === "sexuality")
    return isObj(p.sexuality) && p.sexuality.enabled === true;
  if (id === "trauma")
    return hasAny(p.trauma, ["experiences", "triggers", "coping"]);
  if (id === "circles")
    return hasAny(p.background, CIRCLE_KEYS);
  return true;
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
  const sx = isObj(p.sexuality) ? p.sexuality : {};
  const sexuality = on("sexuality") ? [
    ...lines(SEXUALITY, sx, filled),
    joined(sx.turnOns) && `Turn-ons: ${joined(sx.turnOns)}`,
    joined(sx.turnOffs) && `Turn-offs: ${joined(sx.turnOffs)}`,
    joined(sx.kinks) && `Kinks: ${joined(sx.kinks)}`,
    filled(sx.boundaries) && `Boundaries: ${filled(sx.boundaries)}`,
    filled(sx.notes) && `Intimacy notes: ${filled(sx.notes)}`
  ].filter(Boolean) : [];
  const notes = isObj(p.notes) ? p.notes : {};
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
      { title: "Personality", lines: part("personality", LISTS, p.lists, joined) },
      { title: "Behaviors", lines: part("behaviors", BEHAVIORS, p.behaviors, filled) },
      { title: "Goals", lines: part("goals", GOALS, p.goals, filled) },
      { title: "Trauma", lines: trauma },
      { title: "Sexuality", lines: sexuality },
      { title: "Notes", lines: [filled(notes.personality)].filter(Boolean) }
    ]
  };
}
var plain = (parts) => block(...parts.map((x) => x.lines));
function compileOne(p) {
  const parts = partsOf(p);
  return { description: plain(parts.description), personality: plain(parts.personality) };
}
var MARK_TITLES = ["Identity", "Appearance", "Background", "Circles", "Relationships", "Personality", "Behaviors", "Goals", "Trauma", "Sexuality", "Notes"];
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
  behaviors: { key: "behaviors", fields: BEHAVIORS.map(([k]) => k) },
  goals: { key: "goals", fields: GOALS.map(([k]) => k) },
  background: { key: "background", fields: [...BACKGROUND.map(([k]) => k), "summary"] },
  circles: { key: "background", fields: ["affiliations", ...CIRCLES.map(([k]) => k)] },
  trauma: { key: "trauma", fields: ["experiences", "triggers", "coping"] },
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

// src/lib/card-ops.ts
var MAX_CHANGES = 8;
var MAX_READS = 8;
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
    profile: [...PROFILE_FIELDS.keys()],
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
        if (root.v !== undefined && root.v !== PROFILE_VERSION)
          fail("This Profile was written by a newer version of the app.", 422);
        const free = !!normalizeProfile(root).free;
        const unwritten = !normalizeProfile(root).compiled && !str(c.description).trim() && !str(c.personality).trim();
        if (!free && !unwritten && profileOutOfDate(asExtras(c)))
          fail("The description or personality was edited by hand since the Profile wrote them. Settle that in the Profile tab first.", 422);
        const changed = { ...subject, [key]: { ...bagOf(subject[key]), [field]: v } };
        const next = index < 0 ? changed : { ...root, cast: root.cast.map((m, i) => i === index ? changed : m) };
        const compiled = applyProfile(asExtras(c), normalizeProfile(next), now);
        const stamp = bagOf(compiled.cardExtras?.extensions).molfar_profile.compiled;
        const stored = withProfile(asExtras(c), free ? next : { ...next, compiled: { ...next.compiled, ...stamp } });
        c.extensions = stored.cardExtras.extensions;
        if (!free) {
          c.description = compiled.description;
          c.personality = compiled.personality;
        }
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
  const subjects = root ? [
    { id: "main", name: profileName(normalizeProfile(root)).slice(0, 96) },
    ...cast.slice(0, 31).flatMap((m, i) => isBag(m) ? [{ id: `cast:${i + 1}`, name: profileName(normalizeProfile(m), i + 1).slice(0, 96) }] : [])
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
function changesOf(changes, keys) {
  const list = Array.isArray(changes) && changes.length && changes.length <= MAX_CHANGES ? changes : fail(`changes is a list of 1 to ${MAX_CHANGES}`);
  return list.map((raw) => {
    const c = onlyKeys(raw, keys, "change");
    if (c.mode !== undefined && c.mode !== "fill" && c.mode !== "set")
      fail("mode is fill or set");
    return { ...c, mode: c.mode ?? "fill" };
  });
}
function planCard(card, changes, now = Date.now()) {
  const next = clone(card);
  const diff = [];
  const seen = new Set;
  for (const change of changesOf(changes, ["field", "subject", "from", "to", "value", "mode"])) {
    const { value, mode, ...ref } = change;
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
      continue;
    access.put(next, after, now);
    diff.push({ ...ref, before: clipped(before, SHOWN_DIFF).value, after });
  }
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
var ENTRY_FIELDS = {
  content: "text",
  title: "text",
  memo: "text",
  folder: "text",
  keys: "list",
  secondaryKeys: "list",
  enabled: "bool",
  order: "order",
  status: "status"
};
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
function planBook(book, changes) {
  if (book.ownerChatId)
    fail("This book belongs to one chat's world; the World tab edits it.", 422);
  const changed = new Map;
  const diff = [];
  const seen = new Set;
  for (const change of changesOf(changes, ["uid", "field", "value", "mode"])) {
    const { uid, field, value, mode } = change;
    const kind = Object.prototype.hasOwnProperty.call(ENTRY_FIELDS, field) ? ENTRY_FIELDS[field] : fail(`Unknown entry field "${field}"`);
    if (seen.has(`${String(uid)}|${field}`))
      fail(`${field} of entry ${String(uid)} is changed twice`);
    seen.add(`${String(uid)}|${field}`);
    const entry = changed.get(uid) ?? clone(entriesOf(book).find((e) => e.uid === uid) ?? fail(`No entry ${String(uid)} in this book.`, 422));
    const before = entry[field];
    if (mode === "fill" && !isEmpty(before))
      fail(`${field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422);
    const after = kind === "list" ? listValue(value, field) : kind === "bool" ? typeof value === "boolean" ? value : fail(`${field} is true or false`) : kind === "order" ? intValue(value, field, -1e5, 1e5) : kind === "status" ? ["normal", "constant", "vectorized"].includes(value) ? value : fail("status is normal, constant or vectorized") : textValue(value, field);
    if (equal(before, after))
      continue;
    entry[field] = after;
    changed.set(uid, entry);
    diff.push({ uid, field, before: clipped(before, SHOWN_DIFF).value, after });
  }
  if (!diff.length)
    fail("Nothing would change.", 422);
  return { entries: [...changed.values()], diff };
}
function putEntries(book, entries) {
  const byUid = new Map(entries.map((e) => [e.uid, e]));
  return { ...book, entries: listOf(book.entries).map((e) => byUid.get(bagOf(e).uid) ?? e) };
}
// ==== END GENERATED: card-ops ====

const KEEP_MS = 60 * 60_000;
const DIR = ".cache/card-ops";
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const MAX_REPLY = 24_000;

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

const pathOf = (kind, id) => (kind === "card" ? "characters/" + id + "/card.json" : "lorebooks/" + id + ".json");

/** Size and write time, the mark the engine's own `rev` uses: hashing a card with inline images takes seconds in
 *  the sandbox. A hash of the text where the host has no stat. */
function revisionAt(fs, rel, text) {
  let st = null;
  try { st = typeof fs.stat === "function" ? fs.stat(rel) : null; } catch { /* hashed below */ }
  return st ? Number(st.size).toString(36) + "-" + Math.round(Number(st.mtimeMs) * 1000).toString(36) : revisionOf(text);
}

/** The stored text and its parse; 404 when there is no such card or book. */
function load(fs, kind, id) {
  let raw;
  try { raw = fs.read(pathOf(kind, id)); } catch { throw new CardOpError("No such " + kind + ": " + id, 404); }
  let value;
  try { value = JSON.parse(raw); } catch { throw new CardOpError("The stored " + kind + " is not valid JSON; nothing was changed.", 422); }
  if (!isBag(value)) throw new CardOpError("The stored " + kind + " is not an object.", 422);
  return { value, revision: revisionAt(fs, pathOf(kind, id), raw) };
}
const save = (fs, kind, id, value) => {
  const text = JSON.stringify(value, null, 2) + "\n";
  try { fs.write(pathOf(kind, id), text); } catch (e) {
    if (!String(e && e.message).includes("too large")) throw e;
    throw new CardOpError("This " + kind + " file is over the 4 MB a plugin may write (inline images). Nothing was written.", 413);
  }
  return revisionAt(fs, pathOf(kind, id), text);
};

const optionalJson = (fs, rel) => { try { return JSON.parse(fs.read(rel)); } catch { return null; } };
const listDir = (fs, dir) => { try { return fs.list(dir); } catch { return []; } };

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

// ---------- reads ----------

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
  const habits = memory && Array.isArray(memory.habits) ? memory.habits.length : 0;
  return { characterId, revision, ...cardOutline(card), books, habits };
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
  const head = {
    bookId,
    revision,
    name: String(book.name || "").slice(0, 80),
    ...(book.ownerChatId ? { chatWorldBook: true } : {}),
    usedBy: users.length,
    ...(users.length > 1 ? { shared: users.slice(0, 8) } : {}),
  };
  if (query.uids) return { ...head, entries: readEntries(book, String(query.uids).split(",").map(Number)) };
  if (query.check) return { ...head, check: checkBook(book) };
  return { ...head, ...findEntries(book, query.q, Number(query.limit) || 8) };
}

// ---------- writes ----------

function preview(fs, body) {
  exactKeys(body, ["v", "target", "base", "changes"], "request");
  if (body.v !== 1) throw new CardOpError("Unsupported request version");
  const target = exactKeys(body.target, ["kind", "id"], "target");
  if (target.kind !== "card" && target.kind !== "lorebook") throw new CardOpError("target.kind is card or lorebook");
  const id = idOf(target.id, "target.id");
  const { value, revision } = load(fs, target.kind, id);
  if (body.base !== revision) throw new CardOpError("The " + target.kind + " changed since it was read (or base is missing). Read it again.", 409);
  const now = Date.now();
  const plan = target.kind === "card" ? planCard(value, body.changes, now) : planBook(value, body.changes);
  const previewId = keep(fs, "preview", { kind: target.kind, id, base: revision, changes: body.changes, now });
  const shared = target.kind === "lorebook" ? cardsUsing(fs, id) : [];
  return {
    previewId,
    revision,
    diff: plan.diff,
    ...(plan.derived && plan.derived.length ? { alsoRewrites: plan.derived } : {}),
    ...(shared.length > 1 ? { affects: shared.slice(0, 8), affectsCount: shared.length } : {}),
  };
}

function apply(fs, body) {
  exactKeys(body, ["v", "previewId"], "request");
  if (body.v !== 1) throw new CardOpError("Unsupported request version");
  const wanted = held(fs, "preview", body.previewId);
  const { value, revision } = load(fs, wanted.kind, wanted.id);
  if (revision !== wanted.base) {
    drop(fs, body.previewId);
    throw new CardOpError("The " + wanted.kind + " changed after the preview. Nothing was written; read it again.", 409);
  }
  let next;
  let undo;
  if (wanted.kind === "card") {
    ({ card: next, undo } = applyPlan(value, planCard(value, wanted.changes, wanted.now)));
  } else {
    const plan = planBook(value, wanted.changes);
    const uids = plan.entries.map((e) => e.uid);
    undo = { before: value.entries.filter((e) => uids.includes(e && e.uid)), after: plan.entries };
    next = putEntries(value, plan.entries);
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
  const { value } = load(fs, record.kind, record.id);
  let next;
  if (record.kind === "card") {
    next = undoPlan(value, record.undo);
  } else {
    for (const was of record.undo.after) {
      const now = value.entries.find((e) => e && e.uid === was.uid);
      if (JSON.stringify(now) !== JSON.stringify(was)) throw new CardOpError("Entry " + was.uid + " was changed again since; undo would lose that.", 409);
    }
    next = putEntries(value, record.undo.before);
  }
  const revision = save(fs, record.kind, record.id, next);
  drop(fs, body.undoId);
  return { ok: true, revision };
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
    else if (req.method === "POST" && action === "preview") json = preview(host.fs, req.body);
    else if (req.method === "POST" && action === "apply") json = apply(host.fs, req.body);
    else if (req.method === "POST" && action === "undo") json = undo(host.fs, req.body);
    else return null;
    if (JSON.stringify(json).length > MAX_REPLY) return { status: 413, json: { error: "The answer is too large: ask for fewer fields or entries." } };
    return { status: 200, json };
  } catch (e) {
    if (e instanceof CardOpError) return { status: e.status, json: { error: e.message } };
    throw e;
  }
}
