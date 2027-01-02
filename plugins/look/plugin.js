/**
 * Look helper (#630): the model side of "Change with Molfar".
 *
 *   GET  /look/model    { model }   the model that would answer, '' = none is chosen: the engine takes the first it offers
 *   POST /look/propose  { task, request, caps }   one bounded model call
 *     -> { ok: true, reply, model } | { ok: false, code, error }
 *
 * The task id is the only thing trusted to say what to do: the instruction, the list of what can be changed and the
 * check of the answer are made here from the pack below. From the page come the request in words and the current
 * values; `lkCaps` keeps them to the tables, so nothing the page (or a text in it) adds reaches the model or widens the
 * answer. This file opens settings.json for the model's name and nothing else: no chat, card, persona or CSS.
 */

const obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v) => (typeof v === "string" ? v.trim() : "");
const ok = (json, status = 200) => ({ status, json });

/** The background helpers' model when one is set, else the app's default. */
export function lookModel(fsx) {
  let s = null;
  try { s = JSON.parse(fsx.read("settings.json")); } catch { /* a new install */ }
  return (obj(s) && obj(s.ui) && text(s.ui.helperModel)) || (obj(s) ? text(s.model) : "");
}

/** The JSON object in a reply, past thinking notes, prose and fences; null when there is none. */
export function readReply(raw) {
  let s = String(raw || "").replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/gi, "").trim();
  const fence = /```(?:json)?\s*([\s\S]*?)(?:```|$)/i.exec(s);
  if (fence && fence[1].includes("{")) s = fence[1];
  const end = s.lastIndexOf("}");
  for (let start = s.indexOf("{"); start >= 0 && start < end; start = s.indexOf("{", start + 1)) {
    try {
      const v = JSON.parse(s.slice(start, end + 1));
      if (obj(v)) return v;
    } catch { /* the next "{" */ }
  }
  return null;
}

function proposeRoute(req, host) {
  const b = obj(req.body) ? req.body : {};
  if (b.task !== LK_TASK) return ok({ error: "unknown task" }, 400);
  const caps = lkCaps(b.caps);
  if (!caps) return ok({ error: "nothing can be changed there" }, 400);
  if (!text(b.request)) return ok({ error: "a request is needed" }, 400);
  const r = host.llm.results.look;
  if (!r) {
    const model = lookModel(host.fs);
    host.llm.request("look", {
      ...(model ? { model } : {}),
      systemPrompt: LK_SYSTEM,
      messages: [{ role: "user", content: lkMessage(b.request, caps) }],
      presetParams: { temperature: 0.4, max_tokens: 1500 },
    });
    return { __llmPending: true, stash: {} };
  }
  if (r.error) {
    const error = text(r.error.message) || text(r.error) || "the model call failed";
    return ok({ ok: false, code: /no model(s are available| providers? configured|s? configured)/i.test(error) ? "no-model" : "model", error });
  }
  const parsed = readReply(r.text);
  const reply = parsed ? lkCleanReply(parsed, caps) : { error: "shape" };
  if (reply.error) return ok({ ok: false, code: "format", error: reply.error });
  return ok({ ok: true, reply, model: text(r.model) });
}

export function handleRoute(req, host) {
  const path = String((req && req.path) || "").split("?")[0];
  if (!path.startsWith("/look/")) return null;
  if (path === "/look/model" && req.method === "GET") return ok({ model: lookModel(host.fs) });
  if (path === "/look/propose" && req.method === "POST") return proposeRoute(req, host);
  return ok({ error: "not found" }, 404);
}

// ==== BEGIN GENERATED: src/lib/look/pack.js (bun scripts/sync-look.ts) ====
/**
 * Look pack `look.change@1` (#630): everything "Change with Molfar" may change, the one validator of a proposal, and
 * what a model is asked. A proposal is a short list of typed changes ("make quotes #d9b870"), never CSS, a selector,
 * an address, a script or a storage key, and one wrong item rejects it whole.
 *
 * Plain JavaScript with no imports, because plugins load one file each and cannot import from src/.
 * `bun scripts/sync-look.ts` copies this file (with `export ` removed) into plugins/look; a test fails when the copy
 * differs. Edit only this file, then run the script. Names start with `lk` or `LK_`.
 *
 * The labels here are English and go to the model. What the user reads is in src/lib/i18n.ts (`look.*`).
 */

const LK_TASK = "look.change@1";
const LK_VERSION = 1;
const LK_REQUEST_MAX = 400;
const LK_CHANGES_MAX = 24;
const LK_NAME_MAX = 40;

/** Where a change is kept: in one chat's file, on this device, or as a colour theme of its own. */
const LK_SCOPES = ["chat", "layout", "newTheme"];

/** What each place takes. */
const LK_OPS = {
  chat: ["setColor", "setSize", "setFont", "hide", "show"],
  layout: ["hide", "show", "fold", "unfold", "order"],
  newTheme: ["setBase", "setColor"],
};

/** Colours by id: the field of ThemePreset.colors. `chat` marks the ones one chat may have for itself (the text of the
 *  story): a chat's own page colour would fight the app's dark or light side. */
const LK_TOKENS = {
  mainText: { label: "text of the story", chat: true },
  quotes: { label: "spoken dialogue", chat: true },
  italics: { label: "narration and *actions*", chat: true },
  heading1: { label: "first-level headings", chat: true },
  heading2: { label: "second-level headings", chat: true },
  heading3: { label: "third-level headings", chat: true },
  chatBg: { label: "page background" },
  uiBg: { label: "panels and popups" },
  userTint: { label: "the user's messages and quiet buttons" },
  charTint: { label: "muted surfaces" },
  borders: { label: "borders and lines" },
  accent: { label: "brand accent" },
  cta: { label: "main button, links, ticks" },
};

const LK_SIZES = {
  fontScale: { label: "text size", min: 70, max: 150, unit: "%" },
  lineSpacing: { label: "line spacing", min: 110, max: 220, unit: "%" },
  paragraphSpacing: { label: "gap between paragraphs", min: 0, max: 32, unit: "px" },
};

const LK_FONTS = {
  "noto-serif": "Noto Serif", noto: "Noto Sans", system: "the system's own font", inter: "Inter", georgia: "Georgia (serif)",
  times: "Times New Roman (serif)", verdana: "Verdana", jetbrains: "JetBrains Mono (monospace)",
};

/** The themes a new one may start from: the app's own. A theme the user made is not named to a model. */
const LK_BASES = {
  theme_vertep: "Vertep: dark, warm text, red and cyan", theme_void: "Void: near black, green", theme_charcoal: "Charcoal: dark grey, green",
  theme_daylight: "Daylight: light", theme_ash: "Ash: warm dark grey, amber", theme_neon_tokyo: "Neon Tokyo Night: indigo, cyan, pink",
};

/** What can be put away in one chat. */
const LK_CHAT_BLOCKS = {
  dashboard: "the whole Scene state panel (the Dashboard) beside the chat; on a phone its bar under the header",
  "strip-clock": "time and weather in the Scene state strip",
  "strip-people": "the people present in the Scene state strip",
  "strip-changes": "what changed since the last reply, in the Scene state strip",
  "strip-attitude": "the character's attitude in the Scene state strip",
  "strip-quests": "the quest strip: the current quest in the Scene state strip",
  "strip-meanwhile": "what happens meanwhile, in the Scene state strip",
  "strip-here": "the place, in the Scene state strip",
  "strip-mood": "the character's mood, in the Scene state strip",
  "strip-outfit": "the outfit, in the Scene state strip",
  "strip-notes": "the notes counter in the Scene state strip",
  sprites: "the floating character sprite",
  map: "the floating map of places",
  bars: "the bars that agents draw above the chat",
  portraits: "portraits beside the replies",
  days: "date lines between days",
};

/** The layouts a device keeps (the scope id of `useLayoutMode`), with their blocks. */
const LK_VIEWS = {
  "scene.strip.v3": { label: "the Scene state strip beside the chat", blocks: {
    clock: "time and weather", people: "the people present", changes: "what changed since the last reply", attitude: "the character's attitude",
    quests: "the quest strip: the current quest", meanwhile: "what happens meanwhile", here: "the place", mood: "the character's mood", outfit: "the outfit", notes: "the notes counter" } },
  "dashboard.full.v3": { label: "the full Dashboard", blocks: {
    scene: "the scene: time, place, people", meanwhile: "what happens meanwhile", constellation: "the constellation picture", attitude: "attitude",
    mood: "mood and state", relations: "relations", outfit: "outfit and things", events: "what changed", story: "the story line", turns: "the chart by turns",
    notebook: "the character's notebook", journal: "the character's journal", threads: "quests", plans: "plans", agreements: "agreements",
    ensemble: "everyone together", details: "technical details" } },
  "scene.person": { label: "the Person tab of the Dashboard", blocks: {
    attitude: "attitude", relations: "relations", mood: "mood", outfit: "outfit and things", others: "others present", away: "people who are away" } },
  "scene.here": { label: "the Here tab of the Dashboard", blocks: { place: "the place", things: "things" } },
  "scene.quests": { label: "the Quests tab of the Dashboard", blocks: {
    threads: "quests", agenda: "plans", agreements: "agreements", meanwhile: "what happens meanwhile" } },
  "world.overview": { label: "the overview of a world", blocks: { summary: "the summary", actions: "settings and links" } },
  "models.hub": { label: "the Models page", blocks: {
    default: "the default model", helper: "the background helper model", "card-tasks": "character writing", dashboard: "Dashboard", "world-play": "World DM in play",
    "world-build": "World building", chronicle: "the chronicle", meanwhile: "meanwhile", direction: "direction", letters: "letters", agents: "agents",
    image: "picture generation", vision: "reading pictures", backgrounds: "backgrounds" } },
};

const LK_HEX = /^#[0-9a-f]{6}$/;
const lkIsObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const lkOwn = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
/** One line of plain text: no control characters, no markup brackets, capped. */
const lkLine = (v, n) => Array.from(typeof v === "string" ? v : "", (ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 || ch === "<" || ch === ">" ? " " : ch))
  .join("").replace(/\s+/g, " ").trim().slice(0, n);
const lkInt = (v, spec) => typeof v === "number" && Number.isInteger(v) && v >= spec.min && v <= spec.max;

/** The blocks a place knows, by id. */
function lkBlocksOf(scope, view) {
  if (scope === "chat") return LK_CHAT_BLOCKS;
  return scope === "layout" && lkOwn(LK_VIEWS, view) ? LK_VIEWS[view].blocks : {};
}

/**
 * What can be changed here, with the values in force: kept to the tables above, whatever was handed in. Built by the
 * app for the validator, and built again by the plugin from the request, so a page cannot widen it. null = no such place.
 */
function lkCaps(raw) {
  if (!lkIsObj(raw) || !LK_SCOPES.includes(raw.scope)) return null;
  const scope = raw.scope;
  const view = scope === "layout" ? String(raw.view || "") : "";
  if (scope === "layout" && !lkOwn(LK_VIEWS, view)) return null;
  const caps = { scope, view, colors: {}, sizes: {}, font: "", base: "", blocks: [], others: [] };
  if (scope !== "layout") {
    for (const [id, spec] of Object.entries(LK_TOKENS)) {
      if (scope === "chat" && !spec.chat) continue;
      const v = lkIsObj(raw.colors) && typeof raw.colors[id] === "string" ? raw.colors[id].toLowerCase() : "";
      caps.colors[id] = LK_HEX.test(v) ? v : "";
    }
  }
  if (scope === "chat") {
    for (const [id, spec] of Object.entries(LK_SIZES)) {
      const v = lkIsObj(raw.sizes) ? raw.sizes[id] : undefined;
      caps.sizes[id] = lkInt(v, spec) ? v : null;
    }
    caps.font = lkOwn(LK_FONTS, raw.font) ? raw.font : "";
  }
  if (scope === "newTheme") caps.base = lkOwn(LK_BASES, raw.base) ? raw.base : "";
  else {
    const known = lkBlocksOf(scope, view);
    for (const b of Array.isArray(raw.blocks) ? raw.blocks : []) {
      if (!lkIsObj(b) || !lkOwn(known, b.id) || caps.blocks.some((x) => x.id === b.id)) continue;
      caps.blocks.push({ id: b.id, hidden: b.hidden === true, ...(scope === "layout" ? { folded: b.folded === true } : {}) });
    }
  }
  for (const s of Array.isArray(raw.others) ? raw.others : []) if (LK_SCOPES.includes(s) && s !== scope && !caps.others.includes(s)) caps.others.push(s);
  return caps;
}

const lkBad = (code, at) => ({ ok: false, code, at });
/** The first property that is not in `allowed`, '' when there is none. */
const lkExtra = (o, allowed) => Object.keys(o).find((k) => !allowed.includes(k)) || "";

/** One change: the change as it is kept, or { code }. */
function lkChange(c, caps) {
  if (!lkIsObj(c)) return { code: "shape" };
  if (typeof c.op !== "string" || !LK_OPS[caps.scope].includes(c.op)) return { code: "op" };
  const only = (...keys) => lkExtra(c, ["op", ...keys]) !== "";
  const block = (id) => typeof id === "string" && caps.blocks.some((b) => b.id === id);
  switch (c.op) {
    case "setColor": {
      if (only("token", "value")) return { code: "property" };
      if (!lkOwn(caps.colors, c.token)) return { code: "token" };
      const value = typeof c.value === "string" ? c.value.toLowerCase() : "";
      return LK_HEX.test(value) ? { change: { op: c.op, token: c.token, value } } : { code: "value" };
    }
    case "setSize":
      if (only("size", "value")) return { code: "property" };
      if (!lkOwn(caps.sizes, c.size)) return { code: "token" };
      return lkInt(c.value, LK_SIZES[c.size]) ? { change: { op: c.op, size: c.size, value: c.value } } : { code: "range" };
    case "setFont":
      if (only("font")) return { code: "property" };
      return lkOwn(LK_FONTS, c.font) ? { change: { op: c.op, font: c.font } } : { code: "value" };
    case "setBase":
      if (only("theme")) return { code: "property" };
      return lkOwn(LK_BASES, c.theme) ? { change: { op: c.op, theme: c.theme } } : { code: "value" };
    case "order":
      if (only("blocks")) return { code: "property" };
      if (!Array.isArray(c.blocks) || !c.blocks.length || !c.blocks.every(block) || new Set(c.blocks).size !== c.blocks.length) return { code: "block" };
      return { change: { op: c.op, blocks: [...c.blocks] } };
    default:
      if (only("block")) return { code: "property" };
      return block(c.block) ? { change: { op: c.op, block: c.block } } : { code: "block" };
  }
}

/**
 * The one validator: fixed examples, a model's answer and anything else pass through it, against what can be changed
 * here now (`caps`, from lkCaps). One unknown property, token, block, place or a value out of range rejects the whole.
 */
function lkValidate(raw, caps) {
  if (!lkIsObj(raw) || !caps) return lkBad("shape", "");
  const extra = lkExtra(raw, ["version", "scope", "name", "changes"]);
  if (extra) return lkBad("property", lkLine(extra, 40));
  if (raw.version !== LK_VERSION) return lkBad("version", "");
  if (raw.scope !== caps.scope) return lkBad("scope", lkLine(raw.scope, 40));
  let name = "";
  if (raw.name !== undefined) {
    name = lkLine(raw.name, LK_NAME_MAX);
    if (caps.scope !== "newTheme" || !name || name !== raw.name) return lkBad("name", "");
  }
  if (!Array.isArray(raw.changes) || !raw.changes.length) return lkBad("empty", "");
  if (raw.changes.length > LK_CHANGES_MAX) return lkBad("many", "");
  const changes = [];
  for (let i = 0; i < raw.changes.length; i++) {
    const r = lkChange(raw.changes[i], caps);
    if (!r.change) return lkBad(r.code, String(i + 1));
    changes.push(r.change);
  }
  return { ok: true, proposal: { version: LK_VERSION, scope: caps.scope, ...(name ? { name } : {}), changes } };
}

// ---------- one chat's own look (chat meta `look`) ----------

/** A chat's look as it is stored, unknown and wrong parts dropped; null when nothing is left. */
function lkCleanChatLook(raw) {
  if (!lkIsObj(raw)) return null;
  const colors = {};
  const sizes = {};
  for (const [id, spec] of Object.entries(LK_TOKENS)) {
    const v = spec.chat && lkIsObj(raw.colors) && typeof raw.colors[id] === "string" ? raw.colors[id].toLowerCase() : "";
    if (LK_HEX.test(v)) colors[id] = v;
  }
  for (const [id, spec] of Object.entries(LK_SIZES)) if (lkIsObj(raw.sizes) && lkInt(raw.sizes[id], spec)) sizes[id] = raw.sizes[id];
  const hidden = [...new Set(Array.isArray(raw.hidden) ? raw.hidden.filter((id) => lkOwn(LK_CHAT_BLOCKS, id)) : [])];
  const look = {
    v: 1,
    ...(Object.keys(colors).length ? { colors } : {}),
    ...(Object.keys(sizes).length ? { sizes } : {}),
    ...(lkOwn(LK_FONTS, raw.font) ? { font: raw.font } : {}),
    ...(hidden.length ? { hidden } : {}),
  };
  return Object.keys(look).length > 1 ? look : null;
}

// ---------- the model's part ----------

const LK_SYSTEM = [
  "You change how a roleplay chat app looks. You get one request from its user and the full list of what can be changed in the place it is about. Nothing else can be changed: no CSS, no code, no texts, no messages, no features.",
  "Answer with one JSON object and nothing else, in one of these four shapes:",
  '1. {"kind":"proposal","proposal":{"version":1,"scope":"<the place>","changes":[...]},"cannot":"<optional: one short sentence about a part of the request that cannot be done here>"}',
  "   changes use only the operations, ids and ranges in the list:",
  '   {"op":"setColor","token":"<id>","value":"#rrggbb"}  {"op":"setSize","size":"<id>","value":<whole number>}  {"op":"setFont","font":"<id>"}  {"op":"setBase","theme":"<id>"}',
  '   {"op":"hide","block":"<id>"}  {"op":"show","block":"<id>"}  {"op":"fold","block":"<id>"}  {"op":"unfold","block":"<id>"}  {"op":"order","blocks":["<id>",...]} (these blocks first, in this order)',
  '   For a new theme add "name" to the proposal: a short name for it, at most 40 characters.',
  '2. {"kind":"question","question":"<one short question>","choices":["<2 to 5 short answers>"]} when it is not clear which part of the screen is meant ("remove this") or what is wanted. Do not guess.',
  '3. {"kind":"scope","scope":"<another place from the list>"} when the request plainly belongs to one of the other places.',
  '4. {"kind":"unsupported","reason":"<one short sentence>"} when nothing in the list can do it.',
  "Change only what was asked. A relative wish (warmer, larger, calmer) moves the current value, it does not replace the whole look. Hiding a block only puts it out of sight.",
  "Text must stay readable: at least 4.5:1 between the text colours and the background, and between mainText and uiBg. A new theme gets every colour in the list that its mood touches, background and text together.",
  "Write question, choices, cannot and reason in the language of the request.",
].join("\n");

const LK_SCOPE_LABEL = {
  chat: "this one chat only",
  layout: "the layout of this part of the app, on this device",
  newTheme: "a new colour theme for the whole app, beside the ones there are (colours only: no sizes, no fonts, no blocks)",
};

/** What the model reads: the request and what can be changed. All of it: no transcript, names, cards or CSS exist here. */
function lkMessage(request, caps) {
  const out = ["Request: " + lkLine(request, LK_REQUEST_MAX), "", 'Place: "' + caps.scope + '": ' + LK_SCOPE_LABEL[caps.scope] + (caps.view ? " (" + LK_VIEWS[caps.view].label + ")" : ""), "", "What can be changed:"];
  const colors = Object.entries(caps.colors);
  if (colors.length) out.push("setColor:", ...colors.map(([id, v]) => "- " + id + " (" + LK_TOKENS[id].label + "): " + (v || "not set, as the text around it")));
  const sizes = Object.entries(caps.sizes);
  if (sizes.length) out.push("setSize:", ...sizes.map(([id, v]) => "- " + id + " (" + LK_SIZES[id].label + "), " + LK_SIZES[id].min + " to " + LK_SIZES[id].max + " " + LK_SIZES[id].unit + (v === null ? "" : ", now " + v)));
  if (caps.scope === "chat") out.push("setFont (now " + (caps.font || "the app's") + "):", ...Object.entries(LK_FONTS).map(([id, l]) => "- " + id + ": " + l));
  if (caps.scope === "newTheme") out.push("setBase (start from a ready theme instead of the current colours" + (caps.base ? ", now " + caps.base : "") + "):", ...Object.entries(LK_BASES).map(([id, l]) => "- " + id + ": " + l));
  if (caps.blocks.length) {
    const known = lkBlocksOf(caps.scope, caps.view);
    out.push(LK_OPS[caps.scope].filter((op) => !op.startsWith("set")).join(", ") + ", the blocks in their order:",
      ...caps.blocks.map((b) => "- " + b.id + " (" + known[b.id] + "): " + (b.hidden ? "hidden" : b.folded ? "shown, folded" : "shown")));
  }
  if (caps.others.length) out.push("", "Other places:", ...caps.others.map((s) => '- "' + s + '": ' + LK_SCOPE_LABEL[s]));
  return out.join("\n");
}

/** A model's answer kept to what the app shows: { kind, ... }, or { error: <code> } when it is not one of the four shapes. */
function lkCleanReply(raw, caps) {
  if (!lkIsObj(raw)) return { error: "shape" };
  // a bare proposal, without the envelope
  const r = raw.kind === undefined && raw.changes !== undefined ? { kind: "proposal", proposal: raw } : raw;
  const extra = (...keys) => lkExtra(r, ["kind", ...keys]) !== "";
  if (r.kind === "proposal") {
    if (extra("proposal", "cannot")) return { error: "property" };
    const v = lkValidate(r.proposal, caps);
    if (!v.ok) return { error: v.code };
    const cannot = lkLine(r.cannot, 240);
    return { kind: "proposal", proposal: v.proposal, ...(cannot ? { cannot } : {}) };
  }
  if (r.kind === "question") {
    if (extra("question", "choices")) return { error: "property" };
    const question = lkLine(r.question, 200);
    const choices = [...new Set((Array.isArray(r.choices) ? r.choices : []).map((c) => lkLine(c, 80)).filter(Boolean))].slice(0, 5);
    return question && choices.length >= 2 ? { kind: "question", question, choices } : { error: "shape" };
  }
  if (r.kind === "scope") return !extra("scope") && caps.others.includes(r.scope) ? { kind: "scope", scope: r.scope } : { error: "scope" };
  if (r.kind === "unsupported") {
    const reason = lkLine(r.reason, 240);
    return reason && !extra("reason") ? { kind: "unsupported", reason } : { error: "shape" };
  }
  return { error: "shape" };
}
// ==== END GENERATED: look pack ====
