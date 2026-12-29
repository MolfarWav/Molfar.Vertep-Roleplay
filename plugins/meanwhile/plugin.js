/**
 * Meanwhile (#449, M1a): people who are not in the scene act, and what they did becomes knowledge.
 *
 * This file is the PURE part, written first so the rules are tested before any model is called: what an event may be
 * (`cleanEvent`, `buildEvents`), when a pass is due (`dueReason`), how a swipe or a delete takes events back (`reconcile`),
 * what the model is asked (`buildPrompt`), how its answer is read (`parseEvents`), what Litopys is told (`factDraft`) and what
 * the panel may show (`spoilerView`). M1b adds the routes at the end of the file: a pass reads the chat, asks the model once (a
 * retry for an empty or rate-limited answer), keeps what passes the rules and writes a log. Litopys reads the events as facts (M2a),
 * and the queue ("news into the scene" below) brings at most one piece of news into a reply.
 *
 * The rules (owner, 2026-11-11 and 2026-11-18; decisions in .fork/handoff/meanwhile-449/DESIGN.md of the engine repo):
 *  - an event is `{ id, who[], what, where, when, witnesses[], visibility, effects[] }`; who and witnesses are registry ids of
 *    people, never the player's character ("user"), never anyone in the scene; effects come from a closed list;
 *  - a failed event is dropped whole, never repaired;
 *  - an event is tied to the message key (`id#swipe`) of the reply after which it happened; a swipe or delete takes it back;
 *  - the player's character never knows an event: `factDraft` names only the people it happened to or who saw it.
 *
 * Routes (under /v1/apps/roleplay/):
 *  GET  /meanwhile/state?chatId=      {config, model, due, events and rumours (as the spoiler setting allows), coming, marks, newsLog, log, usage}
 *  PUT  /meanwhile/config {enabled?, model?, k?, clockHours?, minReplies?, spoilers?, offCards?, rumours?, rumourCircles?, effects?, plans?, meetings?, agreements?, news?, newsAsk?}
 *  POST /meanwhile/run {chatId, force?}   one pass if due (force: now). {ok, kept, dropped, events} | {ok:false, reason}
 *       reason: off | combat | no-dashboard | few | quiet | cooldown | nobody | no-model | no-chat | busy | empty | bad-reply | error
 *
 *  POST /meanwhile/act {chatId, ref, do}   pull | fade | yes | back | drop | restore | without {key} | apart {id}
 *  hook llmRequest                         at most one piece of news as a note before the player's words
 *
 * Files (fs root = the app's data/):
 *  meanwhile/config.json              what differs from DEFAULT_CONFIG
 *  meanwhile/state/<chatId>.json      { v: 1, chatId, cursor: "<message key of the last pass>", next: <number of the next event id>,
 *    passes: [{ key, at, reason, ids }], events: [{ id, who, what, where, whereName, when, witnesses, visibility, effects, afterKey, at,
 *    status: "active" | "undone" }], log: [{ at, reason, from, to, model, ms, offered, kept, dropped: [text], events: [{ id, who, visibility }], usage?, retried?, error? }],
 *    usage: { input, output, cost, runs }, lastFailAt, rumours, offers, marks, skips, removed, newsLog } (all fields: docs/DATA-FORMATS.md)
 */

// ==== BEGIN GENERATED: src/lib/chat-store.js (bun scripts/sync-chat-store.ts) ====
/**
 * A chat's transcript on disk (Molfar.Vertep#537). Pasted into every plugin that reads or writes transcripts by
 * `bun scripts/sync-chat-store.ts`: edit this file, run the script, commit all. No imports, no host calls but `fsx`.
 *
 * - One copy of the chosen text. A line keeps `text`; `swipes[swipe]` is stored as null when it is the same text, and a
 *   message with one version stores no `swipes` at all. A greeting keeps both, since its swipes are raw (`{{user}}`) and
 *   `text` is expanded. Reading puts the full shape back, so every reader sees what it always saw.
 * - Pieces. A chat of more than CHAT_TAIL_MAX messages (or CHAT_TAIL_CHARS of lines) keeps its older messages in closed
 *   parts, `chats/<id>.parts/<n>.jsonl`, and only the live tail `chats/<id>.jsonl` is rewritten on a send. A part is
 *   rewritten only when a message in it changed. The meta lists the parts (`transcript.parts`) and carries what the
 *   chat list shows (`count`, `preview`, `hasUser`), so the list reads no transcript.
 * - Read on touch. `chats/<id>.parts/index.json` keeps the light fields of every message in the parts (id, swipe, role,
 *   name, flags: everything but CHAT_HEAVY). A read gives the tail's messages whole and the parts' messages as stand-ins
 *   with those fields; the first read or write of a heavy field (`text`, `swipes`, `extra`, ...) of one of them reads its
 *   part and fills every message of that part. A reader that needs only the message keys, or only the newest messages,
 *   never reads an old part. A save leaves a part alone when none of its stand-ins was touched.
 * - Order. A save that changes the set of parts writes the new parts and the index, then the meta, then the tail, then
 *   the meta again, and removes the parts no longer listed last. A reader that comes in between sees a message twice
 *   (once in a part, once in the old tail), never a hole; the reader keeps one copy of each id, the newer file's. The
 *   index is trusted for a part only when its `rev` is the one the meta lists.
 */

const CHAT_TAIL_MAX = 200;
const CHAT_PART_MSGS = 100;
// JS characters of lines: at most about three bytes each, so a part stays well under the engine's 4 MB write cap
const CHAT_PART_CHARS = 600000;
const CHAT_TAIL_CHARS = 900000;
/** The fields a stand-in leaves in its part until something touches them. */
const CHAT_HEAVY = ["text", "swipes", "extra", "translation", "attachments", "directions", "reasoning", "mes", "parts", "tools"];

const chatTailPath = (id) => "chats/" + id + ".jsonl";
const chatMetaPath = (id) => "chats/" + id + ".meta.json";
const chatPartsDir = (id) => "chats/" + id + ".parts";
const chatPartPath = (id, n) => chatPartsDir(id) + "/" + n + ".jsonl";
const chatIndexPath = (id) => chatPartsDir(id) + "/index.json";

const chatIsObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const chatHasId = (m) => m.id !== undefined && m.id !== null && m.id !== "";
const CHAT_HEAVY_SET = new Set(CHAT_HEAVY);
// what a read leaves on its array (not enumerable, so it never reaches JSON): the file texts it read, so a save of the
// same array rewrites only the files whose text changed without reading them again
const CHAT_READ = "__chatRead";
// what a stand-in carries until it is filled (not enumerable): { view, n, pos, row, len }
const CHAT_STUB = "__chatStub";
const CHAT_LOST = "__chatLost";
// where a message of a closed part came from (not enumerable, kept after a fill): { n, pos, rev }
const CHAT_FROM = "__chatFrom";
const chatSame = (a, b) => a === b || (typeof a === "object" && typeof b === "object" && JSON.stringify(a) === JSON.stringify(b));

/** A message as it is kept on disk: the chosen text once. `m` is not changed. */
function chatPack(m) {
  if (!chatIsObj(m) || typeof m.text !== "string" || !Array.isArray(m.swipes) || !Number.isInteger(m.swipe)) return m;
  if (m.swipes[m.swipe] !== m.text) return m;
  const o = Object.assign({}, m);
  if (m.swipes.length === 1 && m.swipe === 0) delete o.swipes;
  else {
    o.swipes = m.swipes.slice();
    o.swipes[m.swipe] = null;
  }
  return o;
}

/** A line as read back, in its full shape (changed in place and returned). */
function chatUnpack(m) {
  if (!chatIsObj(m) || typeof m.text !== "string" || !Number.isInteger(m.swipe)) return m;
  if (!Array.isArray(m.swipes)) {
    if (m.swipe === 0) m.swipes = [m.text];
  } else if (m.swipes[m.swipe] === null) m.swipes[m.swipe] = m.text;
  return m;
}

/** The parts the meta lists: [{n, count, first, last, user, rev}]. */
function chatPartsOf(meta) {
  const t = chatIsObj(meta) && chatIsObj(meta.transcript) ? meta.transcript : null;
  if (!t || !Array.isArray(t.parts)) return [];
  return t.parts.filter((p) => chatIsObj(p) && Number.isInteger(p.n) && p.n > 0);
}

function chatReadMeta(fsx, id) {
  try {
    const m = JSON.parse(fsx.read(chatMetaPath(id)));
    return chatIsObj(m) ? m : null;
  } catch {
    return null;
  }
}

/** Part numbers on disk, for a meta that does not say (one written before parts, or rebuilt by hand). */
function chatPartsOnDisk(fsx, id) {
  let names = [];
  try {
    names = fsx.list(chatPartsDir(id)) || [];
  } catch {
    return [];
  }
  return names
    .map((f) => /^([1-9][0-9]*)\.jsonl$/.exec(f))
    .filter(Boolean)
    .map((x) => Number(x[1]))
    .sort((a, b) => a - b);
}

/** The messages of one file's text, in full shape; lines that do not parse are left out. */
function chatParseLines(s) {
  const out = [];
  for (const line of s.split("\n")) {
    if (!line.trim()) continue;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    if (chatIsObj(m)) out.push(chatUnpack(m));
  }
  return out;
}

/**
 * What the engine reported for the chosen versions of some messages (`extra.usage`): how many had a usage, tokens in
 * and out, tokens read from the provider's cache, and the cost of those whose cost is known (as the page counts it: a
 * `costTotal` of 0 with tokens is not a known cost). Kept per part in the index, so the page's chat totals need no old
 * part.
 */
function chatUseOf(msgs, into) {
  const u = into || { n: 0, tin: 0, tout: 0, cached: 0, cost: 0, costN: 0 };
  for (const m of msgs) {
    const x = chatIsObj(m) && chatIsObj(m.extra) ? m.extra.usage : null;
    if (!chatIsObj(x)) continue;
    const i = Number(x.input) || 0;
    const o = Number(x.output) || 0;
    u.n++;
    u.tin += i;
    u.tout += o;
    u.cached += Number(x.cacheRead) || 0;
    if (x.costTotal != null && !(x.costTotal === 0 && i + o > 0)) {
      u.cost += Number(x.costTotal) || 0;
      u.costN++;
    }
  }
  return u;
}
const chatUseAdd = (u, v) => {
  for (const k of ["n", "tin", "tout", "cached", "cost", "costN"]) u[k] += Number(v[k]) || 0;
  return u;
};

/**
 * The usage totals (see chatUseOf) of the first `k` messages of a read: a whole part from its index entry, the rest
 * message by message. The page adds these to what it counts in the messages it holds.
 */
function chatUseBefore(msgs, k) {
  const read = msgs && msgs[CHAT_READ];
  const index = (read && read.index) || {};
  const u = chatUseOf([]);
  let i = 0;
  while (i < k) {
    const o = chatIsObj(msgs[i]) ? msgs[i][CHAT_FROM] : null;
    const e = o && o.pos === 0 ? index[o.n] : null;
    const len = e && chatIsObj(e.use) ? e.rows.length : 0;
    const end = len ? msgs[i + len - 1] : null;
    const eo = chatIsObj(end) ? end[CHAT_FROM] : null;
    if (len && i + len <= k && eo && eo.n === o.n && eo.pos === len - 1) {
      chatUseAdd(u, e.use);
      i += len;
      continue;
    }
    chatUseOf([msgs[i]], u);
    i++;
  }
  return u;
}

/** A message's light fields, in its key order, heavy ones as 0 (what the index keeps). */
function chatRowOf(m) {
  const row = {};
  for (const k of Object.keys(m)) row[k] = CHAT_HEAVY_SET.has(k) ? 0 : m[k];
  return row;
}

/** One part of a view, read once: its messages by id and by place. */
function chatPartOf(view, n) {
  let p = view.parts.get(n);
  if (p) return p;
  const rel = chatPartPath(view.id, n);
  const s = String(view.fsx.read(rel));
  view.raw[rel] = s;
  const msgs = chatParseLines(s);
  const byId = new Map();
  for (const m of msgs) if (chatHasId(m) && !byId.has(String(m.id))) byId.set(String(m.id), m);
  p = { msgs, byId };
  view.parts.set(n, p);
  return p;
}

/** Fill a stand-in from its part: its heavy fields, and the light ones nobody changed since the read. */
function chatFill(m) {
  const s = m[CHAT_STUB];
  if (!s) return;
  delete m[CHAT_STUB];
  let full = null;
  try {
    const p = chatPartOf(s.view, s.n);
    full = (chatHasId(m) && p.byId.get(String(m.id))) || p.msgs[s.pos] || null;
    if (full && chatHasId(m) && String(full.id) !== String(m.id)) full = null;
  } catch {}
  if (!full) {
    // the part changed or went since the read: find the message in the files as they are now
    try {
      const got = chatCollect(s.view.fsx, s.view.id, chatListed(s.view.fsx, s.view.id, chatReadMeta(s.view.fsx, s.view.id)), null);
      full = got.out.find((x) => chatHasId(x) && chatHasId(m) && String(x.id) === String(m.id)) || null;
    } catch {}
  }
  if (!full) {
    Object.defineProperty(m, CHAT_LOST, { value: true, enumerable: false, configurable: true });
    full = {};
  }
  // only the heavy fields still waiting for their part: one a caller set on the stand-in (a field the message did not
  // have, e.g. a first translation) is the caller's and stays
  for (const k of Object.keys(m)) {
    if (!CHAT_HEAVY_SET.has(k)) continue;
    const d = Object.getOwnPropertyDescriptor(m, k);
    if (!d || !d.get) continue;
    if (k in full) Object.defineProperty(m, k, { value: full[k], writable: true, enumerable: true, configurable: true });
    else delete m[k];
  }
  // a heavy field the read had and the caller deleted stays deleted; one the part gained since the read comes in
  for (const k of Object.keys(full)) {
    if (CHAT_HEAVY_SET.has(k)) {
      if (!(k in m) && !(k in s.row)) m[k] = full[k];
    } else if (!(k in m) ? !(k in s.row) : chatSame(m[k], s.row[k])) m[k] = full[k];
  }
}

/** A stand-in for a message of part `n` at `pos`, from its index row. */
function chatStub(view, n, pos, row, len) {
  const m = {};
  for (const k of Object.keys(row)) {
    if (!CHAT_HEAVY_SET.has(k)) {
      m[k] = row[k];
      continue;
    }
    Object.defineProperty(m, k, {
      enumerable: true,
      configurable: true,
      get() {
        chatFill(m);
        return m[k];
      },
      set(v) {
        chatFill(m);
        m[k] = v;
      },
    });
  }
  Object.defineProperty(m, CHAT_STUB, { value: { view, n, pos, row, len }, enumerable: false, configurable: true });
  return m;
}

/**
 * Where a message of a closed part lies: { n, pos, rev } (its part, its place in it, the part's rev), or null for a
 * message of the tail, one made since the read, or a part without a rev. A part's messages change only with its rev,
 * so whatever is worked out from them once can be kept by (n, rev, pos).
 */
function chatOrigin(m) {
  const o = chatIsObj(m) ? m[CHAT_FROM] : null;
  return o && Number.isInteger(o.rev) ? o : null;
}

/** A stand-in nobody touched: its heavy fields unread and its light fields as the index has them. */
function chatIntact(m, id) {
  const s = chatIsObj(m) ? m[CHAT_STUB] : null;
  if (!s || s.view.id !== id) return null;
  const keys = Object.keys(m);
  const rowKeys = Object.keys(s.row);
  if (keys.length !== rowKeys.length) return null;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k !== rowKeys[i]) return null;
    if (CHAT_HEAVY_SET.has(k)) {
      const d = Object.getOwnPropertyDescriptor(m, k);
      if (!d || !d.get) return null;
    } else if (!chatSame(m[k], s.row[k])) return null;
  }
  return s;
}

/** The index of the parts, by number, when it is the one the meta lists: {n: {rev, lens, rows}}. */
function chatTrustedIndex(fsx, id, meta) {
  const parts = chatPartsOf(meta);
  if (!parts.length) return {};
  let ix = null;
  try {
    ix = JSON.parse(fsx.read(chatIndexPath(id)));
  } catch {
    return {};
  }
  if (!chatIsObj(ix) || ix.v !== 1 || !Array.isArray(ix.parts)) return {};
  const out = {};
  for (const p of parts) {
    const e = ix.parts.find((x) => chatIsObj(x) && x.n === p.n);
    if (!e || !Number.isInteger(p.rev) || e.rev !== p.rev || !Array.isArray(e.rows) || e.rows.length !== p.count) continue;
    if (!Array.isArray(e.lens) || e.lens.length !== e.rows.length || !e.rows.every(chatIsObj)) continue;
    out[p.n] = e;
  }
  return out;
}

/** The part numbers to read: the meta's, or those on disk for a meta without the record. */
function chatListed(fsx, id, meta) {
  return chatIsObj(meta) && chatIsObj(meta.transcript) ? chatPartsOf(meta).map((p) => p.n) : chatPartsOnDisk(fsx, id);
}

/** The messages of the listed parts and the tail; parts with a trusted index entry as stand-ins (`index` null: none). */
function chatCollect(fsx, id, nums, index, revs) {
  const view = { fsx, id, raw: {}, parts: new Map(), index: index || {} };
  const from = (m, n, pos) => Object.defineProperty(m, CHAT_FROM, { value: { n, pos, rev: revs ? revs[n] : undefined }, enumerable: false, configurable: true });
  const out = [];
  const at = new Map();
  let missing = false;
  const put = (m) => {
    if (chatHasId(m)) {
      const k = String(m.id);
      // the same message in two files (a save in progress): the later file's copy, at the earlier place
      if (at.has(k)) {
        out[at.get(k)] = m;
        return;
      }
      at.set(k, out.length);
    }
    out.push(m);
  };
  for (const n of nums) {
    const e = index && index[n];
    if (e) {
      e.rows.forEach((row, pos) => put(from(chatStub(view, n, pos, row, e.lens[pos]), n, pos)));
      continue;
    }
    let p;
    try {
      p = chatPartOf(view, n);
    } catch {
      missing = true;
      continue;
    }
    p.msgs.forEach((m, pos) => put(from(m, n, pos)));
  }
  try {
    const s = String(fsx.read(chatTailPath(id)));
    view.raw[chatTailPath(id)] = s;
    for (const m of chatParseLines(s)) put(m);
  } catch {}
  return { out, view, missing };
}

/**
 * The chat's messages in order (the closed parts, then the tail), each in its full shape as far as any reader can
 * tell: a message of a part is read from its file when one of its heavy fields is first touched. Lines that do not
 * parse are left out. `meta` is the chat's meta when the caller has it (undefined: read it here).
 */
function chatMessages(fsx, id, meta) {
  let m = meta === undefined ? chatReadMeta(fsx, id) : meta;
  const revs = (x) => Object.fromEntries(chatPartsOf(x).map((p) => [p.n, p.rev]));
  let got = chatCollect(fsx, id, chatListed(fsx, id, m), chatTrustedIndex(fsx, id, m), revs(m));
  // a listed part went away: a save finished between our two reads; read again by its meta
  if (got.missing) {
    m = chatReadMeta(fsx, id);
    got = chatCollect(fsx, id, chatListed(fsx, id, m), chatTrustedIndex(fsx, id, m), revs(m));
  }
  Object.defineProperty(got.out, CHAT_READ, { value: { id, raw: got.view.raw, index: got.view.index }, enumerable: false });
  return got.out;
}

/** { meta, msgs } of a chat, or null when it has no meta. */
function chatRead(fsx, id) {
  const meta = chatReadMeta(fsx, id);
  if (!meta) return null;
  return { meta, msgs: chatMessages(fsx, id, meta) };
}

/** Which parts of a read were read from their files (for checks and measurements). */
function chatPartsRead(msgs) {
  const r = msgs && msgs[CHAT_READ];
  if (!r) return [];
  return Object.keys(r.raw)
    .map((rel) => /\/([1-9][0-9]*)\.jsonl$/.exec(rel))
    .filter(Boolean)
    .map((x) => Number(x[1]))
    .sort((a, b) => a - b);
}

/** What the chat list shows, from the messages. */
function chatSummaryOf(msgs, count) {
  const last = msgs.length ? msgs[msgs.length - 1] : null;
  return {
    count,
    preview: last && chatIsObj(last) ? String(last.text || "").slice(0, 160) : "",
    hasUser: msgs.some((m) => chatIsObj(m) && m.role === "user"),
  };
}

/**
 * The chat list's numbers for one chat: the meta's own when the tail on disk is the one the meta was written with
 * (`tailSize` is that file's size from fs.stat; null when unknown), else read from the files.
 */
function chatSummary(fsx, id, meta, tailSize) {
  const t = chatIsObj(meta) && chatIsObj(meta.transcript) ? meta.transcript : null;
  if (t && Number.isInteger(t.count) && Number.isInteger(t.tailSize) && t.tailSize === tailSize) {
    return { count: t.count, preview: String(t.preview || ""), hasUser: t.hasUser === true };
  }
  const parts = chatPartsOf(meta);
  if (t && parts.length && parts.every((p) => Number.isInteger(p.count))) {
    // the tail changed behind the meta's back (an older app, a hand edit): the parts' own numbers and the tail
    let lines = [];
    try {
      lines = String(fsx.read(chatTailPath(id))).split("\n").filter((l) => l.trim());
    } catch {}
    let last = null;
    for (let i = lines.length - 1; i >= 0 && !last; i--) {
      try {
        last = JSON.parse(lines[i]);
      } catch {}
    }
    return {
      count: parts.reduce((a, p) => a + p.count, 0) + lines.length,
      preview: last && chatIsObj(last) ? String(last.text || "").slice(0, 160) : "",
      hasUser: parts.some((p) => p.user === true) || lines.some((l) => l.includes('"role":"user"')),
    };
  }
  const msgs = chatMessages(fsx, id, meta);
  return chatSummaryOf(msgs, msgs.length);
}

/** Write `text` to `rel` unless the file already holds it (`raw` = what a read of the same array saw). */
function chatWriteIfChanged(fsx, rel, text, raw) {
  if (raw && Object.prototype.hasOwnProperty.call(raw, rel)) {
    if (raw[rel] === text) return false;
  } else {
    try {
      if (String(fsx.read(rel)) === text) return false;
    } catch {}
  }
  fsx.write(rel, text);
  return true;
}

/**
 * Where the parts of `msgs` fall: [{n, from, to, kept}] (`to` exclusive); the rest is the tail. An old part keeps its
 * number and its place: it ends after its last message, or, when that one is gone, before the first message of what
 * came after it. A part whose end cannot be found runs on into the next one (the next number goes), and an emptied part
 * goes. Messages past the old parts close into new parts, numbered above `top`, while the tail is too long.
 */
function chatPlan(prev, tailFirst, top, msgs, lenOf) {
  let total = 0;
  for (let k = 0; k < msgs.length; k++) total += lenOf(k);
  if (msgs.length <= CHAT_TAIL_MAX && total <= CHAT_TAIL_CHARS) return [];
  const first = new Map();
  msgs.forEach((m, k) => {
    if (chatIsObj(m) && chatHasId(m) && !first.has(String(m.id))) first.set(String(m.id), k);
  });
  const parts = [];
  let at = 0;
  let open = 0;
  for (let i = 0; i < prev.length; i++) {
    const p = prev[i];
    const where = (id) => {
      if (id === undefined || id === null || id === "") return -1;
      const k = first.get(String(id));
      return k === undefined || k < at ? -1 : k;
    };
    let end = -1;
    const j = where(p.last);
    if (j >= 0) end = j + 1;
    else {
      const q = where(i + 1 < prev.length ? prev[i + 1].first : tailFirst);
      if (q >= 0) end = q;
    }
    const n = open || p.n;
    if (end < 0) {
      open = n;
      continue;
    }
    open = 0;
    if (end > at) {
      parts.push({ n, from: at, to: end, kept: true });
      at = end;
    }
  }
  let left = msgs.length - at;
  let chars = 0;
  for (let k = at; k < msgs.length; k++) chars += lenOf(k);
  while (left > CHAT_TAIL_MAX || chars > CHAT_TAIL_CHARS) {
    let end = at;
    let c = 0;
    // at least one message to a part, at least one left in the tail
    while (end < msgs.length - 1 && end - at < CHAT_PART_MSGS && (end === at || c + lenOf(end) <= CHAT_PART_CHARS)) {
      c += lenOf(end);
      end++;
    }
    if (end === at) break;
    parts.push({ n: ++top, from: at, to: end, kept: false });
    left -= end - at;
    chars -= c;
    at = end;
  }
  return parts;
}

/**
 * Save a chat: its parts (only those whose text changed; a part none of whose stand-ins was touched is not even
 * rebuilt), the index, the tail, and the meta (its `transcript` is set here). Throws when a file cannot be written,
 * and when a message of the read could not be found in its part any more (nothing is written then).
 */
function chatSave(fsx, id, meta, msgs) {
  const read = msgs[CHAT_READ];
  const raw = read && read.id === id ? read.raw : null;
  const lines = new Array(msgs.length);
  const stubs = msgs.map((m) => chatIntact(m, id));
  const line = (k) => {
    if (lines[k] === undefined) {
      const m = msgs[k];
      if (chatIsObj(m) && m[CHAT_LOST]) throw new Error("chat " + id + " changed while it was read: a message of the read is gone from its part; nothing was saved");
      lines[k] = JSON.stringify(chatPack(m));
      if (chatIsObj(m) && m[CHAT_LOST]) throw new Error("chat " + id + " changed while it was read: a message of the read is gone from its part; nothing was saved");
    }
    return lines[k];
  };
  const lenOf = (k) => (stubs[k] ? stubs[k].len : line(k).length);
  const known = chatIsObj(meta.transcript);
  const prev = chatPartsOf(meta);
  const prevBy = new Map(prev.map((p) => [p.n, p]));
  // a meta that lost its record (rebuilt by hand) leaves parts on disk it does not name: none is kept, all go
  const onDisk = known ? prev.map((p) => p.n) : chatPartsOnDisk(fsx, id);
  const top = Math.max(0, ...prev.map((p) => p.n), ...onDisk);
  const plan = chatPlan(known ? prev : [], known ? meta.transcript.tailFirst : undefined, top, msgs, lenOf);
  // a part whose stand-ins are all there, untouched and in their place, is the file it was
  const untouched = (p) => {
    const old = prevBy.get(p.n);
    if (!p.kept || !old || old.count !== p.to - p.from || !Number.isInteger(old.rev)) return false;
    for (let k = p.from; k < p.to; k++) if (!stubs[k] || stubs[k].n !== p.n || stubs[k].pos !== k - p.from) return false;
    return true;
  };
  const same = plan.map(untouched);
  // every line that will be written is built before the first write, so a message that went missing stops the save
  const tailFrom = plan.length ? plan[plan.length - 1].to : 0;
  plan.forEach((p, i) => {
    if (!same[i]) for (let k = p.from; k < p.to; k++) line(k);
  });
  for (let k = tailFrom; k < msgs.length; k++) line(k);
  const text = (a, b) => (b > a ? lines.slice(a, b).join("\n") + "\n" : "");
  const listed = [];
  const entries = [];
  // an index entry without the usage totals is written again with them
  let indexOld = false;
  plan.forEach((p, i) => {
    const old = prevBy.get(p.n);
    let rev = old && Number.isInteger(old.rev) ? old.rev : 0;
    if (same[i]) {
      // the entry the stand-ins came from (a copied array of them still knows its read)
      const had = stubs[p.from].view.index ? stubs[p.from].view.index[p.n] : null;
      if (!(had && chatIsObj(had.use))) indexOld = true;
      const use = had && chatIsObj(had.use) ? had.use : chatUseOf(msgs.slice(p.from, p.to));
      entries.push({ n: p.n, rev, lens: stubs.slice(p.from, p.to).map((s) => s.len), rows: stubs.slice(p.from, p.to).map((s) => s.row), use });
    } else {
      const rel = chatPartPath(id, p.n);
      const wrote = p.kept && rev > 0 ? chatWriteIfChanged(fsx, rel, text(p.from, p.to), raw) : (fsx.write(rel, text(p.from, p.to)), true);
      if (wrote || !rev) rev++;
      entries.push({ n: p.n, rev, lens: lines.slice(p.from, p.to).map((l) => l.length), rows: msgs.slice(p.from, p.to).map(chatRowOf), use: chatUseOf(msgs.slice(p.from, p.to)) });
    }
    listed.push({
      n: p.n,
      count: p.to - p.from,
      first: msgs[p.from].id,
      last: msgs[p.to - 1].id,
      user: msgs.slice(p.from, p.to).some((m) => chatIsObj(m) && m.role === "user"),
      rev,
    });
  });
  if (listed.length && (indexOld || !(same.every(Boolean) && listed.length === prev.length && listed.every((p, i) => p.n === prev[i].n)))) {
    chatWriteIfChanged(fsx, chatIndexPath(id), JSON.stringify({ v: 1, parts: entries }), raw);
  }
  const tailFirst = tailFrom < msgs.length && chatIsObj(msgs[tailFrom]) ? msgs[tailFrom].id : undefined;
  const writeMeta = (tailSize) => {
    meta.transcript = { v: 1, ...chatSummaryOf(msgs, msgs.length), tailSize, ...(tailFirst !== undefined ? { tailFirst } : {}), parts: listed };
    fsx.write(chatMetaPath(id), JSON.stringify(meta, null, 2) + "\n");
  };
  const was = new Set(onDisk);
  const keep = new Set(listed.map((p) => p.n));
  // a new part is on record before the tail gives up the messages it holds
  if (listed.some((p) => !was.has(p.n))) writeMeta(null);
  chatWriteIfChanged(fsx, chatTailPath(id), text(tailFrom, msgs.length), raw);
  let tailSize = null;
  try {
    const st = typeof fsx.stat === "function" ? fsx.stat(chatTailPath(id)) : null;
    if (st && Number.isInteger(st.size)) tailSize = st.size;
  } catch {}
  writeMeta(tailSize);
  // a part no longer listed goes last, once nothing points at it
  if (!keep.size) {
    if (onDisk.length) {
      try {
        fsx.remove(chatPartsDir(id));
      } catch {}
    }
  } else {
    for (const n of onDisk) {
      if (keep.has(n)) continue;
      try {
        fsx.remove(chatPartPath(id, n));
      } catch {}
    }
  }
}

/** Remove a chat's transcript: the tail and every part (the meta and other files are the caller's). */
function chatRemove(fsx, id) {
  try {
    fsx.remove(chatTailPath(id));
  } catch {}
  try {
    fsx.remove(chatPartsDir(id));
  } catch {}
}
// ==== END GENERATED: chat-store ====
// ==== BEGIN GENERATED: src/lib/entity-registry.js (bun scripts/sync-registry.ts) ====
/**
 * Entity registry: one id per person (later thing and place) in a chat. Design: docs/ENTITY-REGISTRY.md.
 *
 * Plain JavaScript with no imports and no dependencies, because plugins load one file each and cannot import
 * from src/. `bun scripts/sync-registry.ts` copies this file (with `export ` removed) into plugins/relations,
 * plugins/world, plugins/litopys and plugins/meanwhile; a test fails when a copy differs. Edit only this file, then run the script.
 *
 * Everything takes and returns plain objects. Nothing here runs at load time except constant definitions.
 * Names that plugins might already use are prefixed `reg`; `resolveName` is the one exception.
 */

/** Title and honorific words (folded) that never count as a word of a name. */
const REG_TITLES = new Set([
  "queen", "king", "sir", "lady", "lord", "dr", "mr", "mrs", "ms", "miss", "prince", "princess", "captain", "master",
  "mistress", "professor", "sensei", "san", "kun", "chan", "sama", "the", "of", "and",
  "\u043a\u043e\u0440\u043e\u043b\u0435\u0432\u0430", "\u043a\u043e\u0440\u043e\u043b\u044c", "\u0441\u044d\u0440", "\u043b\u0435\u0434\u0438", "\u0433\u043e\u0441\u043f\u043e\u0436\u0430", "\u0433\u043e\u0441\u043f\u043e\u0434\u0438\u043d", "\u043f\u0440\u0438\u043d\u0446", "\u043f\u0440\u0438\u043d\u0446\u0435\u0441\u0441\u0430", "\u043f\u0430\u043d", "\u043f\u0430\u043d\u0456", "\u043f\u0430\u043d\u0438",
  "\u043a\u0430\u043f\u0438\u0442\u0430\u043d", "\u043a\u0430\u043f\u0456\u0442\u0430\u043d", "\u043f\u0440\u043e\u0444\u0435\u0441\u0441\u043e\u0440", "\u043f\u0440\u043e\u0444\u0435\u0441\u043e\u0440", "\u043c\u0438\u0441\u0441", "\u043c\u0456\u0441",
]);

/** Headings of a card description that are sections of text, not names of people (folded first words). */
const REG_STOP = new Set([
  "personality", "appearance", "background", "backstory", "description", "scenario", "history", "abilities", "ability",
  "skills", "skill", "relationships", "relationship", "setting", "world", "notes", "note", "traits", "trait", "likes",
  "dislikes", "physical", "clothing", "outfit", "behavior", "behaviour", "speech", "example", "examples", "dialogue",
  "greeting", "plot", "story", "rules", "rule", "instructions", "instruction", "characters", "character", "overview",
  "info", "information", "details", "summary", "goals", "goal", "secrets", "hobbies", "family", "occupation", "age",
  "gender", "body", "voice", "kinks", "quirks", "habits", "fears", "motivation", "role", "roles", "profile", "bio",
  "biography", "guidelines", "guideline", "characterization", "characterisation", "introduction", "intro", "mannerisms", "speaking", "special", "other", "additional", "important", "ooc",
  "system", "narrator", "tags", "genre", "tone", "style", "format", "stats", "stat", "inventory", "location", "locations",
  "\u043b\u0438\u0447\u043d\u043e\u0441\u0442\u044c", "\u0432\u043d\u0435\u0448\u043d\u043e\u0441\u0442\u044c", "\u0445\u0430\u0440\u0430\u043a\u0442\u0435\u0440", "\u043f\u0440\u0435\u0434\u044b\u0441\u0442\u043e\u0440\u0438\u044f", "\u0438\u0441\u0442\u043e\u0440\u0438\u044f", "\u043e\u043f\u0438\u0441\u0430\u043d\u0438\u0435", "\u0441\u0446\u0435\u043d\u0430\u0440\u0438\u0439", "\u0441\u0446\u0435\u043d\u0430\u0440\u0456\u0439", "\u043d\u0430\u0432\u044b\u043a\u0438", "\u043d\u0430\u0432\u0438\u0447\u043a\u0438",
  "\u0441\u043f\u043e\u0441\u043e\u0431\u043d\u043e\u0441\u0442\u0438", "\u0437\u0434\u0456\u0431\u043d\u043e\u0441\u0442\u0456", "\u043e\u0442\u043d\u043e\u0448\u0435\u043d\u0438\u044f", "\u0432\u0456\u0434\u043d\u043e\u0441\u0438\u043d\u0438", "\u043c\u0438\u0440", "\u0441\u0432\u0456\u0442", "\u0437\u0430\u043c\u0435\u0442\u043a\u0438", "\u043d\u043e\u0442\u0430\u0442\u043a\u0438", "\u043f\u0440\u0430\u0432\u0438\u043b\u0430", "\u043f\u0435\u0440\u0441\u043e\u043d\u0430\u0436\u0438",
  "\u043f\u0435\u0440\u0441\u043e\u043d\u0430\u0436\u0456", "\u043f\u0440\u0438\u043c\u0435\u0447\u0430\u043d\u0438\u0435", "\u043f\u0440\u0438\u043c\u0456\u0442\u043a\u0430", "\u0438\u043d\u0442\u0435\u0440\u0435\u0441\u044b", "\u0456\u043d\u0442\u0435\u0440\u0435\u0441\u0438", "\u043f\u0440\u0438\u0432\u044b\u0447\u043a\u0438", "\u0437\u0432\u0438\u0447\u043a\u0438", "\u043e\u0441\u043e\u0431\u0438\u0441\u0442\u0456\u0441\u0442\u044c", "\u043f\u0435\u0440\u0435\u0434\u0456\u0441\u0442\u043e\u0440\u0456\u044f",
  "\u043e\u043f\u0438\u0441", "\u0437\u043e\u0432\u043d\u0456\u0448\u043d\u0456\u0441\u0442\u044c", "\u0432\u043d\u0435\u0448\u043d\u0438\u0439", "\u0437\u043e\u0432\u043d\u0456\u0448\u043d\u0456\u0439", "\u0431\u0438\u043e\u0433\u0440\u0430\u0444\u0438\u044f", "\u0431\u0456\u043e\u0433\u0440\u0430\u0444\u0456\u044f", "\u0441\u044e\u0436\u0435\u0442", "\u0440\u0430\u0441\u0441\u043a\u0430\u0437\u0447\u0438\u043a", "\u043e\u043f\u043e\u0432\u0456\u0434\u0430\u0447",
]);

/** Words that make a long heading a phrase, not a name (folded). */
const REG_FUNC = new Set(["he", "she", "her", "his", "hers", "him", "they", "them", "their", "it", "its", "how", "what", "why", "when", "where", "who", "with", "without", "to", "for", "from", "in", "on", "at", "by", "is", "are", "was", "were", "be", "not", "no", "you", "your", "my", "our", "about", "as"]);

/** A card name or heading that is a narrator or a scenario, not a person. */
const REG_NARR = /narrat|\u0440\u0430\u0441\u0441\u043a\u0430\u0437\u0447\u0438\u043a|\u043e\u043f\u043e\u0432\u0456\u0434\u0430\u0447|\u043d\u0430\u0440\u0440\u0430\u0442\u043e\u0440|\u043d\u0430\u0440\u0430\u0442\u043e\u0440|\u043d\u0430\u0440\u0430\u0446\u0456\u044f|\u043d\u0430\u0440\u0430\u0446\u0438\u044f|storyteller|game ?master/iu;

/** Cyrillic (Russian and Ukrainian) to Latin, applied to folded text, so no \u0439 or \u0451 or \u0457. */
const REG_CYR = {
  "\u0430": "a", "\u0431": "b", "\u0432": "v", "\u0433": "g", "\u0491": "g", "\u0434": "d", "\u0435": "e", "\u0451": "e", "\u0436": "zh", "\u0437": "z", "\u0438": "i", "\u0439": "i",
  "\u0456": "i", "\u0457": "i", "\u044b": "i", "\u043a": "k", "\u043b": "l", "\u043c": "m", "\u043d": "n", "\u043e": "o", "\u043f": "p", "\u0440": "r", "\u0441": "s", "\u0442": "t",
  "\u0443": "u", "\u045e": "u", "\u0444": "f", "\u0445": "h", "\u0446": "ts", "\u0447": "ch", "\u0448": "sh", "\u0449": "shch", "\u044a": "", "\u044c": "", "\u044d": "e",
  "\u044e": "iu", "\u044f": "ia", "\u0454": "ie",
};

/** Lowercase, accents stripped from Latin and Cyrillic letters, every other mark (letter or digit excepted) a space, spaces collapsed. */
function regFold(s) {
  const text = String(s == null ? "" : s);
  if (text.length > 200) return regFoldRaw(text);
  let r = regFoldMemo.get(text);
  if (r === undefined) {
    r = regFoldRaw(text);
    if (regFoldMemo.size > 6000) regFoldMemo.clear();
    regFoldMemo.set(text, r);
  }
  return r;
}
// the same names and words are folded again and again (a lookup compares a word with every name of the registry): once each
const regFoldMemo = new Map();
function regFoldRaw(text) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/([\p{Script=Latin}\p{Script=Cyrillic}])\p{M}+/gu, "$1")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

/**
 * A key for comparing a name across Cyrillic and Latin spelling. Fold, Cyrillic to Latin, then one phonetic key:
 * ch->k, ph->f, ck->k, h after a consonant dropped (Rhea, Sh, Zh), c before e/i/y -> s else k, q->k, x->ks, y/j->i,
 * z->s, w->v, an i between a vowel and a vowel dropped (Reia = Rea), doubled letters collapsed.
 * Equal keys (Cyrillic and Latin spellings): Kaede, Isabella, Ember, Rhea, Geralt, Yor, Bayonetta, Denis, Sina, Mei,
 * Saki. One letter apart: Alisa and Alice (alisa/alise, the a/e ending). Alice/Alex and Mark/Mary have different keys;
 * Sina/Nina differ by one letter, which is why the near step needs different scripts and the same first letter.
 */
function regTranslit(s) {
  const text = String(s == null ? "" : s);
  if (text.length > 200) return regTranslitRaw(text);
  let r = regTranslitMemo.get(text);
  if (r === undefined) {
    r = regTranslitRaw(text);
    if (regTranslitMemo.size > 6000) regTranslitMemo.clear();
    regTranslitMemo.set(text, r);
  }
  return r;
}
const regTranslitMemo = new Map();
function regTranslitRaw(s) {
  let t = regFold(s).replace(/[\u0400-\u04ff]/g, (ch) => (ch in REG_CYR ? REG_CYR[ch] : ch));
  t = t
    .replace(/ch/g, "k")
    .replace(/kh/g, "h")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/([bcdfgjklmnpqrstvwxz])h/g, "$1")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cq]/g, "k")
    .replace(/x/g, "ks")
    .replace(/[yj]/g, "i")
    .replace(/z/g, "s")
    .replace(/w/g, "v")
    .replace(/([a-z0-9])\1+/g, "$1")
    .replace(/([aeou])i(?=[aeiou])/g, "$1")
    .replace(/([a-z0-9])\1+/g, "$1");
  return t.trim();
}

/** The folded words of a name without titles. */
function regTokens(name) {
  return regFold(name).split(" ").filter((w) => w && !REG_TITLES.has(w));
}

/** An empty registry. */
function regNew(chatId, from) {
  return { v: 1, chatId, from: from || null, next: { p: 1, o: 1, l: 1 }, entities: [], apart: [], suggest: [] };
}

const regIdIndexes = new WeakMap();
/** The entity with this id from an index of the list (id to position), kept per list and rebuilt when the list grows or shrinks,
 *  or when the position it names no longer holds that id. A miss is looked for in the list itself, so the answer is always the list's. */
function regById(ents, id) {
  let ix = regIdIndexes.get(ents);
  if (!ix || ix.n !== ents.length) {
    ix = { n: ents.length, at: new Map() };
    for (let i = ents.length - 1; i >= 0; i--) if (ents[i] && ents[i].id !== undefined) ix.at.set(ents[i].id, i);
    regIdIndexes.set(ents, ix);
  }
  const i = ix.at.get(id);
  if (i !== undefined && ents[i] && ents[i].id === id) return ents[i];
  return ents.find((e) => e && e.id === id) || null;
}

/** The entity with this id, following `merged` to the final target; null when missing or in a cycle. */
function regGet(reg, id) {
  const ents = reg && Array.isArray(reg.entities) ? reg.entities : [];
  let cur = regById(ents, id);
  for (let i = 0; cur && cur.merged; i++) {
    if (i > ents.length) return null;
    cur = regById(ents, cur.merged);
  }
  return cur;
}

const regOneLine = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const regKindLetter = { person: "p", thing: "o", place: "l" };

function regAliasList(entity, list, src) {
  for (const a of Array.isArray(list) ? list : []) {
    const t0 = a && typeof a === "object" ? a.text : a;
    if (typeof t0 !== "string") continue;
    const text = regOneLine(t0).slice(0, 80);
    const f = regFold(text);
    if (!f || f === regFold(entity.name) || entity.aliases.some((x) => regFold(x.text) === f)) continue;
    const s = a && typeof a === "object" && typeof a.src === "string" && a.src ? a.src : src;
    entity.aliases.push({ text, src: s });
  }
}

/** A new entity with the next id (p1, o1, l1). `aliases` are strings or { text, src }. Null when there is no name. */
function regAdd(reg, { kind = "person", name, src, card, aliases } = {}) {
  const nm = regOneLine(name).slice(0, 80);
  if (!regFold(nm)) return null;
  const k = regKindLetter[kind] ? kind : "person";
  const letter = regKindLetter[k];
  if (!reg.next || typeof reg.next !== "object") reg.next = { p: 1, o: 1, l: 1 };
  let n = Number(reg.next[letter]) || 1;
  while (reg.entities.some((e) => e.id === letter + n)) n++;
  reg.next[letter] = n + 1;
  const e = { id: letter + n, kind: k, name: nm, aliases: [], src: src || "seen" };
  if (card) e.card = String(card);
  regAliasList(e, aliases, e.src);
  reg.entities.push(e);
  return e;
}

/** Make or update the entity `user` (the persona). Old names stay as aliases. */
function regUser(reg, name) {
  const nm = regOneLine(name).slice(0, 80);
  let e = reg.entities.find((x) => x.id === "user");
  if (!regFold(nm)) return e || null;
  if (!e) {
    e = { id: "user", kind: "person", name: nm, aliases: [], src: "persona" };
    reg.entities.push(e);
    return e;
  }
  if (regFold(e.name) !== regFold(nm)) {
    const old = e.name;
    e.name = nm;
    e.aliases = e.aliases.filter((a) => regFold(a.text) !== regFold(nm));
    regAliasList(e, [old], "persona");
  }
  return e;
}

/** Add an alias (deduped by fold; empty and the entity's own name are ignored). On a merged id it goes to the target. True when added. */
function regAlias(reg, id, text, src) {
  const e = regGet(reg, id);
  if (!e) return false;
  // a place takes only a name of the same place: not its house or its street, not two rooms at once (another alphabet cannot be judged by words)
  const from = src || "seen";
  if (e.kind === "place" && (from === "seen" || from === "world") && regScript(String(text)) === regScript(e.name) && !regPlaceSame(text, e.name)) return false;
  const before = e.aliases.length;
  regAliasList(e, [text], src || "seen");
  return e.aliases.length > before;
}

function regWithin1(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
  return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

const regScript = (s) => (/[\u0400-\u04ff]/.test(s) ? "cyr" : "lat");
const regLen = (s) => s.replace(/ /g, "").length;

/** Words (folded) that join two names into one text: "hallway and kitchen" names two places, not one. */
const REG_JOIN = new Set(["and", "und", "et", "y", "e", "och", "og", "en", "oraz", "\u0438", "\u0456", "\u0439", "\u0442\u0430"]);

/** A place text as its levels, outer first: "Denis's house, kitchen" is [[denis, s, house], [kitchen]] (folded words, titles out). */
function regPlaceSegs(s) {
  return String(s == null ? "" : s)
    .split(/[,;:()]|\s[\u2014\u2013-]\s/)
    .map(regTokens)
    .filter((t) => t.length);
}

/** True when the innermost level of a place text names two places ("hallway and kitchen", "kitchen / hall"). */
function regJoined(s) {
  const parts = String(s == null ? "" : s).split(/[,;:()]|\s[\u2014\u2013-]\s/).filter((x) => regFold(x));
  const last = parts.length ? regFold(parts[parts.length - 1]).split(" ") : [];
  return last.some((w) => REG_JOIN.has(w)) || /[&/+]/.test(String(s == null ? "" : s));
}

/**
 * The places a text that names two of them means, each with the outer levels: "Denis's house, hallway and kitchen" is
 * ["Denis's house, hallway", "Denis's house, kitchen"]. A text that names one place is itself.
 */
function regPlaceParts(s) {
  const text = regOneLine(s);
  if (!regJoined(text)) return text ? [text] : [];
  const levels = text.split(/[,;:()]|\s[\u2014\u2013-]\s/).map((x) => x.trim()).filter((x) => regFold(x));
  if (!levels.length) return [];
  const outer = levels.slice(0, -1).join(", ");
  const join = new RegExp("\\s*[&/+]\\s*|\\s+(?:" + [...REG_JOIN].join("|") + ")\\s+", "iu");
  return levels[levels.length - 1]
    .split(join)
    .map((x) => x.trim())
    .filter((x) => regFold(x))
    .map((x) => (outer ? outer + ", " + x : x));
}

/** Every word of `small` inside `big`, in order (by fold or translit key). */
const regWithin = (small, big) => regInOrder(small.map(regTranslit), big.map(regTranslit), small, big);

/** Two levels of place texts hold one another (every word of one inside the other, in order). */
const regLevelFits = (x, y) => regWithin(x, y) || regWithin(y, x);

/**
 * Could two place texts be one place? Texts name levels in either order ("Denis's house, kitchen", "Class 3-B, Sakura
 * Academy"), so the order is not trusted. With as many levels each, every level pairs with the one in the same or the
 * mirrored position: "Denis's house, hallway" and "Denis's house, kitchen" are two places. With fewer levels on one side,
 * each of its levels holds a different level of the other: "hidden chamber" is "Underground dungeon, hidden chamber", and so
 * is "Underground dungeon", since words cannot tell the room from the house; that is good enough to tell whether the scene
 * moved, never enough to learn a name (regPlaceSame). A text that names two places is never one of them.
 */
function regPlaceFits(a, b) {
  const x = regPlaceSegs(a);
  const y = regPlaceSegs(b);
  if (!x.length || !y.length || regJoined(a) || regJoined(b)) return false;
  if (x.length === y.length) return regPlaceSame(a, b);
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  const used = new Set();
  return short.every((lv) => {
    const i = long.findIndex((l, k) => !used.has(k) && regLevelFits(lv, l));
    if (i < 0) return false;
    used.add(i);
    return true;
  });
}

/** One place for sure: as many levels each, every one paired in the same or the mirrored order. Only this teaches a place a name. */
function regPlaceSame(a, b) {
  const x = regPlaceSegs(a);
  const y = regPlaceSegs(b);
  if (!x.length || x.length !== y.length || regJoined(a) || regJoined(b)) return false;
  const same = x.every((lv, i) => regLevelFits(lv, y[i]));
  const mirrored = x.every((lv, i) => regLevelFits(lv, y[y.length - 1 - i]));
  return same || mirrored;
}

/** True when the user said these two are different people (ids are followed through merges). */
function regIsApart(reg, a, b) {
  const ga = regGet(reg, a);
  const gb = regGet(reg, b);
  if (!ga || !gb) return false;
  return (reg.apart || []).some((p) => {
    const x = regGet(reg, p[0]);
    const y = regGet(reg, p[1]);
    return !!x && !!y && ((x.id === ga.id && y.id === gb.id) || (x.id === gb.id && y.id === ga.id));
  });
}

/** True when every word of `small` appears in `big`, in the same order (a word matches by its fold or its translit key). */
function regInOrder(sk, bk, sw, bw) {
  let j = 0;
  for (let i = 0; i < sk.length; i++) {
    while (j < bk.length && bk[j] !== sk[i] && bw[j] !== sw[i]) j++;
    if (j >= bk.length) return false;
    j++;
  }
  return true;
}

function regFind(reg, text, kind, notWith, skip) {
  const raw = String(text == null ? "" : text);
  const f = regFold(raw);
  if (!f) return null;
  const want = kind || "person";
  const cands = [];
  const seen = new Map();
  for (const e of reg && Array.isArray(reg.entities) ? reg.entities : []) {
    const o = regGet(reg, e.id);
    if (!o || o.kind !== want) continue;
    if (skip && skip.indexOf(o.id) >= 0) continue;
    if (notWith && regIsApart(reg, o.id, notWith)) continue;
    let c = seen.get(o.id);
    if (!c) {
      c = { id: o.id, strs: [] };
      seen.set(o.id, c);
      cands.push(c);
    }
    c.strs.push(e.name);
    for (const a of e.aliases || []) c.strs.push(a.text);
  }
  const hit = (pred) => cands.filter((c) => c.strs.some(pred)).map((c) => c.id);
  const done = (ids, step) => (ids.length === 1 ? { id: ids[0], step } : ids.length > 1 ? { ambiguous: ids } : null);
  let r = done(hit((s) => regFold(s) === f), 1);
  if (r) return r;
  const key = regTranslit(raw);
  if (key) {
    r = done(hit((s) => regTranslit(s) === key), 2);
    if (r) return r;
  }
  const toks = regTokens(raw);
  if (toks.length === 1) {
    const w = toks[0];
    const wk = regTranslit(w);
    const ends = (s) => {
      const t = regTokens(s);
      return t.length ? [t[0], t[t.length - 1]] : [];
    };
    // the same word, or the same in another alphabet (Yuki written in Cyrillic is Yuki)
    r = done(hit((s) => ends(s).some((x) => x === w || regTranslit(x) === wk)), 3);
    if (r) return r;
    // one letter off in another alphabet (Alisa and Alice), only when no name matches exactly: Yuki in Cyrillic is not Yumi
    r = done(
      hit((s) =>
        ends(s).some((x) => {
          const xk = regTranslit(x);
          return regScript(x) !== regScript(w) && regLen(xk) >= 4 && regLen(wk) >= 4 && xk[0] === wk[0] && regWithin1(xk, wk);
        }),
      ),
      3,
    );
    if (r) return r;
  }
  if (toks.length >= 2 && want === "place") {
    // a place: the same innermost level (and outer level, when both have one); a part or a whole of it is another place
    r = done(hit((s) => regPlaceFits(raw, s)), 3.5);
    if (r) return r;
  } else if (toks.length >= 2) {
    // several words: all inside one candidate's name or alias in order ("Rhea Faeth" in "Queen of Elves Rhea Faeth"), or the reverse
    const tk = toks.map(regTranslit);
    r = done(
      hit((s) => {
        const t = regTokens(s);
        if (t.length < 2) return false;
        const k = t.map(regTranslit);
        return regInOrder(tk, k, toks, t) || regInOrder(k, tk, t, toks);
      }),
      3.5,
    );
    if (r) return r;
  }
  const sc = regScript(raw);
  r = done(
    hit((s) => {
      const fs = regFold(s);
      if (regLen(fs) >= 6 && regLen(f) >= 6 && regWithin1(fs, f)) return true;
      if (regScript(s) === sc) return false;
      const ks = regTranslit(s);
      return regLen(ks) >= 3 && regLen(key) >= 3 && ks[0] === key[0] && regWithin1(ks, key);
    }),
    4,
  );
  return r;
}

/**
 * Which entity does this word mean? `{ id, step }`, `{ ambiguous: [ids] }` or null. Steps, first hit wins:
 * 1 exact fold of a name or alias; 2 equal regTranslit key; 3 a single word (titles removed) equal to the first or
 * last word of exactly one entity's name or alias; 3.5 (3b) a text of two or more words that all sit, in order, inside
 * exactly one entity's name or alias, or the reverse (a name of two or more words inside the text); 4 near (fold keys one letter apart when both are 6+ letters, or
 * translit keys one letter apart when the spellings are in different scripts, 3+ letters, same first letter).
 * Merged entities are not candidates but their names point to the target. `notWith` (an id) skips candidates the
 * user marked apart from it. `user` is a candidate like the others: the caller decides what to do with it.
 */
function resolveName(reg, text, kind = "person", notWith) {
  return regFind(reg, text, kind, notWith, null);
}

/** Remember a story spelling found by steps 2-4 as an alias (src `seen`), so the next lookup is exact. True when added. */
function regLearn(reg, id, text) {
  if (!regTokens(text).length) return false;
  const e = regGet(reg, id);
  if (e && e.kind === "place" && (regJoined(text) || !regPlaceSame(text, e.name))) return false;
  return regAlias(reg, id, text, "seen");
}

const regPairHas = (p, a, b) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a);

/** Merge `fromId` into `intoId`. False (nothing changed) for `user` as the source, the same entity, an apart pair, or a missing id. */
function regMerge(reg, fromId, intoId) {
  const from = reg.entities.find((e) => e.id === fromId);
  const into = regGet(reg, intoId);
  if (!from || !into || from.merged || from.id === "user" || from.id === into.id) return false;
  if (from.kind !== into.kind || regIsApart(reg, from.id, into.id)) return false;
  from.merged = into.id;
  regAliasList(into, [from.name], "merged");
  regAliasList(into, from.aliases, "merged");
  const redirect = (x) => (x === from.id ? into.id : x);
  const apart = [];
  for (const p of reg.apart || []) {
    const a = redirect(p[0]);
    const b = redirect(p[1]);
    if (a !== b && !apart.some((q) => regPairHas(q, a, b))) apart.push([a, b]);
  }
  reg.apart = apart;
  const suggest = [];
  for (const s of reg.suggest || []) {
    const a = redirect(s.a);
    const b = redirect(s.b);
    if (a !== b && !suggest.some((q) => regPairHas([q.a, q.b], a, b))) suggest.push({ ...s, a, b });
  }
  reg.suggest = suggest;
  return true;
}

/** Record that two entities are different people (unordered, once); drops the suggestion for the pair. False when an id is missing or equal. */
function regApart(reg, a, b) {
  const x = regGet(reg, a);
  const y = regGet(reg, b);
  if (!x || !y || x.id === y.id) return false;
  if (!(reg.apart || []).some((p) => regPairHas(p, x.id, y.id))) {
    if (!Array.isArray(reg.apart)) reg.apart = [];
    reg.apart.push(x.id < y.id ? [x.id, y.id] : [y.id, x.id]);
  }
  reg.suggest = (reg.suggest || []).filter((s) => !regPairHas([s.a, s.b], x.id, y.id));
  return true;
}

/** Suggest that two entities may be one. Not when they are apart, already suggested, equal, or one is merged. True when added. */
function regSuggest(reg, a, b, why) {
  const x = reg.entities.find((e) => e.id === a);
  const y = reg.entities.find((e) => e.id === b);
  if (!x || !y || x.merged || y.merged || x.id === y.id) return false;
  if (regIsApart(reg, x.id, y.id)) return false;
  if (!Array.isArray(reg.suggest)) reg.suggest = [];
  if (reg.suggest.some((s) => regPairHas([s.a, s.b], x.id, y.id))) return false;
  reg.suggest.push({ a: x.id, b: y.id, why: regOneLine(why).slice(0, 80) });
  return true;
}

// ---------- names out of a character card ----------

const REG_NAME_LINE = /^(?:name|full name|\u0438\u043c\u044f|\u043f\u043e\u043b\u043d\u043e\u0435 \u0438\u043c\u044f|\u0456\u043c['’ʼ]\u044f|\u043f\u043e\u0432\u043d\u0435 \u0456\u043c['’ʼ]\u044f)\s*[:：]\s*(.+)$/iu;
const REG_ALIAS_LINE =
  /^(?:also called|also known as|aka|a\.k\.a\.?|nicknames?|aliases|alias|\u043f\u0440\u043e\u0437\u0432\u0438\u0449\u0435|\u043f\u0440\u043e\u0437\u0432\u0438\u0449\u0430|\u043f\u0441\u0435\u0432\u0434\u043e\u043d\u0438\u043c|\u0442\u0430\u043a\u0436\u0435\s+\p{L}+\s+\u043a\u0430\u043a|\u043f\u0440\u0456\u0437\u0432\u0438\u0441\u044c\u043a\u043e|\u043f\u0440\u0456\u0437\u0432\u0438\u0441\u044c\u043a\u0430|\u0442\u0430\u043a\u043e\u0436\s+\p{L}+\s+\u044f\u043a)\s*[:：]\s*(.+)$/iu;

/** Placeholders and markup out of a card text. */
function regTidy(s) {
  return String(s == null ? "" : s)
    .replace(/\{\{[^}]*\}\}|<\/?(?:char|user|bot)>/gi, " ")
    .replace(/[*`~#]+/g, "")
    .replace(/(^|\s)_+|_+(?=\s|$)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** The part of a card name before a separator ( - , — , – , | , ": " , "(" ), or the whole name. */
function regHead(n) {
  const m = n.match(/^(.+?)(?:\s+[-–—|]\s+|:\s+|\s*[(（[])/u);
  return m && m[1].trim() ? m[1].trim() : n;
}

/** Could this be a person's name: letters, at most three words that are not titles, short. */
function regPlausible(n) {
  return !!n && n.length <= 40 && /\p{L}/u.test(n) && regTokens(n).length >= 1 && regTokens(n).length <= 3;
}

/**
 * Could this be the name of a section or a `Name:` line: like regPlausible, but a role may come before the name
 * ("Maid and Familiar of Rhea Ember Feath"), so up to six words; a name of more than three words must be written as a
 * name (every word but the connectors capitalized or caseless) and contain no section word.
 */
function regPlausibleLong(n) {
  if (!n || n.length > 60 || !/\p{L}/u.test(n)) return false;
  const t = regTokens(n);
  if (t.length < 1 || t.length > 6) return false;
  if (t.length <= 3) return true;
  // a longer heading must read as a name: no pronoun, question or preposition (a sentence in title case is not one)
  if (t.some((w) => REG_FUNC.has(w))) return false;
  for (const w of regTidy(n).split(" ")) {
    const f = regFold(w);
    if (!f || REG_TITLES.has(f)) continue;
    if (REG_STOP.has(f)) return false;
    if (!/^\p{Lu}/u.test(w) && w.toLowerCase() !== w.toUpperCase()) return false;
  }
  return true;
}

/** The name a heading with a role in front ends with: the last two words when both are capitalized (or caseless) and not titles, else the last word. Null for under three words or when it is the whole name. */
function regTrailName(name) {
  const w = regTidy(name).split(" ").filter(Boolean);
  if (w.length < 3) return null;
  const cased = (x) => /\p{L}/u.test(x) && (/^\p{Lu}/u.test(x) || x.toLowerCase() === x.toUpperCase());
  const ok = (x) => cased(x) && !REG_TITLES.has(regFold(x));
  const last = w[w.length - 1];
  if (!ok(last)) return null;
  const prev = w[w.length - 2];
  const out = ok(prev) ? prev + " " + last : last;
  return regFold(out) === regFold(name) ? null : out;
}

function regCardPersonName(raw) {
  const n = regTidy(raw);
  if (!n || REG_NARR.test(n)) return null;
  if (/^(?:the|a|an)\s/i.test(n) && /[(（]/.test(n)) return null;
  const head = regHead(n);
  return regPlausible(head) ? head : null;
}

function regHeadingName(raw) {
  const n = regTidy(raw).replace(/:+$/, "").trim();
  if (!n || REG_NARR.test(n)) return null;
  const head = regHead(n);
  const words = regFold(head).split(" ");
  if (!regPlausibleLong(head)) return null;
  if (REG_STOP.has(regFold(head)) || (words.length <= 3 && (REG_STOP.has(words[0]) || REG_STOP.has(words[words.length - 1])))) return null;
  return head;
}

function regLineName(v) {
  const n = regTidy(v).replace(/\([^)]*\)|（[^）]*）/gu, " ").split(/[,;，；]/)[0].replace(/^["'“”«»]+|["'“”«»]+$/g, "").replace(/\s+/g, " ").trim();
  return regPlausible(n) ? n : null;
}

function regSplitAliases(v) {
  const out = [];
  for (let a of regTidy(v).replace(/\([^)]*\)|（[^）]*）/gu, " ").split(/\s*[,;，；]\s*|\s+(?:or|\u0438\u043b\u0438|\u0430\u0431\u043e)\s+/iu)) {
    a = a.replace(/^["'“”«»]+|["'“”«»]+$/g, "").replace(/\s+/g, " ").trim();
    if (a && a.length <= 40 && /\p{L}/u.test(a) && a.split(" ").length <= 5 && !REG_NARR.test(a)) out.push(a);
  }
  return out;
}

const regSame = (a, b) => {
  if (regFold(a) === regFold(b)) return true;
  const x = regTokens(a);
  const y = regTokens(b);
  if (!x.length || !y.length) return false;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.every((w) => l.indexOf(w) >= 0);
};

function regPushAlias(p, a) {
  const f = regFold(a);
  if (f && f !== regFold(p.name) && !p.aliases.some((x) => regFold(x) === f)) p.aliases.push(a);
}

/**
 * The people a character card names, for messy imported cards (nothing is required): the card name (or the part
 * before a separator), `### Name` / `## Name` sections, and lines like `Name:`, `Aliases:`, `Nickname:` (English,
 * Russian, Ukrainian). A card name that is a narrator, a scenario or a long title is not a person; two or more
 * name sections also make the card name not a person. Returns `{ persons: [{ name, aliases: [] }], cardIsPerson }`.
 */
function regCardNames(card) {
  const d = card && typeof card === "object" ? (card.data && typeof card.data === "object" ? card.data : card) : {};
  const cardName = regCardPersonName(d.name != null ? d.name : card && card.name);
  const desc = String(d.description != null ? d.description : card && card.description ? card.description : "");
  const secs = [{ head: null, declared: null, aliases: [] }];
  let cur = secs[0];
  for (const line of desc.split(/\r?\n/)) {
    const h = line.match(/^\s{0,3}#{2,3}\s+(.+?)\s*#*\s*$/);
    if (h) {
      const nm = regHeadingName(h[1]);
      if (nm) {
        cur = secs.find((s) => s.head && regFold(s.head) === regFold(nm)) || { head: nm, declared: null, aliases: [] };
        if (secs.indexOf(cur) < 0) secs.push(cur);
      }
      continue;
    }
    const cl = line.replace(/^[\s>*\-+•·]+/u, "").replace(/[*_`]+/g, "").trim();
    let m = cl.match(REG_NAME_LINE);
    if (m) {
      const v = regLineName(m[1]);
      if (v) {
        if (!cur.declared) cur.declared = v;
        else cur.aliases.push(v);
      }
      continue;
    }
    m = cl.match(REG_ALIAS_LINE);
    if (m) for (const a of regSplitAliases(m[1])) cur.aliases.push(a);
  }
  const heads = secs.slice(1);
  const cardIsPerson = !!cardName && heads.length < 2;
  const out = [];
  const put = (nm, al) => {
    let p = out.find((q) => regSame(q.name, nm));
    if (p) {
      if (regTokens(nm).length > regTokens(p.name).length) {
        const old = p.name;
        p.name = nm;
        regPushAlias(p, old);
      } else regPushAlias(p, nm);
    } else {
      p = { name: nm, aliases: [] };
      out.push(p);
    }
    for (const a of al) regPushAlias(p, a);
    return p;
  };
  let cp = null;
  if (cardIsPerson) cp = put(cardName, []);
  const sectionPersons = [];
  for (const s of heads) sectionPersons.push(put(s.declared || s.head, [...(s.declared && s.declared !== s.head ? [s.head] : []), ...s.aliases]));
  const s0 = secs[0];
  const target = cp || out[0] || null;
  if (target) {
    if (s0.declared) {
      if (regSame(target.name, s0.declared)) put(s0.declared, []);
      else if (cp) {
        const old = target.name;
        target.name = s0.declared;
        regPushAlias(target, old);
      } else regPushAlias(target, s0.declared);
    }
    for (const a of s0.aliases) regPushAlias(target, a);
  } else if (s0.declared) {
    put(s0.declared, s0.aliases);
  }
  // a role before the name ("Queen of Elves Rhea Faeth"): the name alone is another spelling of the section's person
  for (const p of sectionPersons) {
    const t = regTrailName(p.name);
    if (t) regPushAlias(p, t);
  }
  return { persons: out, cardIsPerson };
}

// ---------- the player's character ----------

/** Name-shaped text: two to four capitalized words (an initial may end in a dot), no possessive ("Marko's Mother" is somebody else). */
const REG_FULL_NAME = /^\p{Lu}[\p{L}'’ʼ-]*\.?(?: \p{Lu}[\p{L}'’ʼ-]*\.?){1,3}$/u;
const regNameShaped = (s) => REG_FULL_NAME.test(regTidy(s)) && !/['’ʼ]s(?: |$)/u.test(regTidy(s));

/**
 * The other names a persona's own text gives the player's character: its `Full name:` and `Aliases:` lines, and a surname written
 * beside the persona's one-word name ("Marko Zadorozhnyi grew up..."). At most six. A surname the persona never states is not guessed.
 */
function regPersonaNames(name, text) {
  const own = regTokens(name);
  const body = String(text == null ? "" : text).slice(0, 20000);
  if (!own.length || !body.trim()) return [];
  const out = [];
  const put = (n) => {
    const v = regOneLine(n).slice(0, 80);
    if (regFold(v) && regFold(v) !== regFold(name) && regTokens(v).length <= 4 && !out.some((x) => regFold(x) === regFold(v))) out.push(v);
  };
  const me = regCardNames({ name, description: body }).persons.find((p) => [p.name, ...p.aliases].some((n) => regSame(n, name)));
  if (me) for (const n of [me.name, ...me.aliases]) put(n);
  if (own.length === 1) {
    const key = regTranslit(own[0]);
    for (const m of regTidy(body.replace(/\r?\n/g, " | ")).matchAll(/\p{Lu}[\p{L}'’ʼ-]+(?: \p{Lu}[\p{L}'’ʼ-]+){1,2}/gu)) {
      const words = m[0].split(" ");
      const at = words.findIndex((w) => regTranslit(w) === key);
      // the name first, then the surname; a section word after it ("Marko Appearance") is no surname
      if (at < 0 || at === words.length - 1) continue;
      const full = words.slice(at, at + 2);
      if (regNameShaped(full.join(" ")) && !REG_STOP.has(regFold(full[1])) && !REG_FUNC.has(regFold(full[1]))) put(full.join(" "));
    }
  }
  return out.slice(0, 6);
}

/** One word is a short form of the other: the same beginning (across alphabets), 3+ letters, and 3 or more letters shorter (Vlad, Vladyslav). */
function regShortOf(a, b) {
  const [s, l] = regLen(a) <= regLen(b) ? [regTranslit(a), regTranslit(b)] : [regTranslit(b), regTranslit(a)];
  return regLen(s) >= 3 && regLen(l) - regLen(s) >= 3 && l.startsWith(s);
}

/**
 * Does this text look like another spelling of the player's character? "full": the persona's one-word name with a surname the persona
 * does not state, or its surname with an initial. "short": a short form of the first name (alone or with a surname that does not
 * contradict the known one). "" when it does not. A guess: nothing is merged on it; the caller only refuses to treat the text as
 * somebody else. Text that resolveName finds is not a matter for this function.
 */
function regLikeUser(reg, text) {
  const u = regGet(reg, "user");
  const raw = regTidy(text);
  const toks = regTokens(raw);
  if (!u || !toks.length || toks.length > 4 || (toks.length > 1 && !regNameShaped(raw))) return "";
  const keys = toks.map(regTranslit);
  let best = "";
  const spellings = [u.name, ...(u.aliases || []).map((a) => a.text)];
  const fulls = spellings.map((s) => regTokens(s).map(regTranslit)).filter((k) => k.length > 1);
  for (const s of spellings) {
    const mine = regTokens(s);
    if (!mine.length || mine.length > 4) continue;
    const mk = mine.map(regTranslit);
    // the first name alone says nothing against a surname, but the full name does when it is known
    if (toks.length > 1 && mk.length === 1 && fulls.some((k) => k[0] === mk[0])) continue;
    if (toks.length > 1) {
      // the persona states no surname here: any surname beside the same first name is taken for theirs
      if (mk.length === 1 && keys[0] === mk[0]) return "full";
      // "Kovalenko V.": every whole word is one of theirs, every initial begins one of the others
      if (mk.length > 1) {
        const left = [...mk];
        const whole = keys.filter((k) => k.length > 1);
        const fits = whole.length > 0 && whole.every((k) => left.includes(k) && left.splice(left.indexOf(k), 1)) && keys.filter((k) => k.length === 1).every((k) => left.some((w) => w[0] === k));
        if (fits) return "full";
      }
    }
    const surnameFits = toks.length === 1 || mk.length === 1 || keys[keys.length - 1] === mk[mk.length - 1];
    if (surnameFits && regShortOf(toks[0], mine[0])) best = "short";
  }
  return best;
}

/** The same question about a person of the registry: never about one from a card, a soul or a group, nor about one the user marked as another person. */
function regIsUserLike(reg, id) {
  const e = regGet(reg, id);
  if (!e || e.kind !== "person") return "";
  if (e.id === "user") return "full";
  if (["card", "soul", "group", "user"].includes(e.src) || regIsApart(reg, e.id, "user")) return "";
  return regLikeUser(reg, e.name);
}

// ---------- seeding ----------

function regSeedOne(reg, p, src, cardId) {
  const first = regFind(reg, p.name, "person", null, null);
  if (first && first.id === "user" && src === "card") return null;
  const r = regFind(reg, p.name, "person", null, ["user"]);
  // a soul that fits two people is not a third one
  if (r && r.ambiguous && src !== "card") return null;
  let e = null;
  if (r && r.id) {
    e = regGet(reg, r.id);
    if (src === "card" && e.id !== "user" && e.src !== "card" && regFold(e.name) !== regFold(p.name)) {
      // a soul or story entity that is a shorter spelling of this card person: the card person is the entity, the other joins it
      const made = regAdd(reg, { kind: "person", name: p.name, src, card: cardId });
      if (made) regMerge(reg, e.id, made.id);
      e = made || e;
    } else {
      regAlias(reg, e.id, p.name, src);
      if (cardId && src === "card" && !e.card) e.card = String(cardId);
    }
  } else {
    e = regAdd(reg, { kind: "person", name: p.name, src, card: src === "card" ? cardId : undefined });
  }
  if (!e) return null;
  for (const a of p.aliases || []) regAlias(reg, e.id, a, src);
  return e;
}

/**
 * Merge a soul, group or story entity into the card person it now resolves to (an old registry made before the card
 * reader learned to read role-prefixed headings has both). Only a clear match counts (steps 1 to 3b, one candidate, not
 * apart; a story entity is not merged on step 3, a single shared word). Returns the number of merges.
 */
function regReconcile(reg) {
  let n = 0;
  for (const e of reg.entities.slice()) {
    if (e.merged || e.id === "user" || e.kind !== "person" || !["soul", "seen", "group"].includes(e.src)) continue;
    const skip = reg.entities.filter((x) => x.kind !== "person" || x.merged || x.src !== "card").map((x) => x.id);
    const r = regFind(reg, e.name, "person", e.id, skip);
    // a single word that is the first or last word of a name (step 3) is a guess a story entity leaves to the user (a suggestion)
    if (r && r.id && r.step <= 3.5 && !(e.src === "seen" && r.step === 3) && regMerge(reg, e.id, r.id)) n++;
  }
  return n;
}

/**
 * Drop the card entities the cards no longer produce (an old registry holds a card title as a person) when nothing
 * refers to them: not merged, nothing merged into them, not in `keepIds` (the ids the caller still uses). Does nothing
 * without cards. Returns the number dropped. `cards` as in regSeed.
 */
function regPrune(reg, cards, keepIds) {
  const list = Array.isArray(cards) ? cards.filter((c) => c && typeof c === "object") : [];
  if (!list.length) return 0;
  const made = new Set();
  const ids = new Set();
  for (const item of list) {
    const wrapped = item.card && typeof item.card === "object";
    if (item.id != null && wrapped) ids.add(String(item.id));
    for (const p of regCardNames(wrapped ? item.card : item).persons) {
      made.add(regFold(p.name));
      for (const a of p.aliases) made.add(regFold(a));
    }
  }
  const keep = new Set(Array.isArray(keepIds) ? keepIds : keepIds ? [...keepIds] : []);
  const target = new Set(reg.entities.filter((e) => e.merged).map((e) => e.merged));
  const drop = new Set();
  for (const e of reg.entities) {
    if (e.src !== "card" || e.merged || e.id === "user" || e.kind !== "person" || keep.has(e.id) || target.has(e.id)) continue;
    if (e.card && ids.size && !ids.has(e.card)) continue;
    if (!made.has(regFold(e.name))) drop.add(e.id);
  }
  if (!drop.size) return 0;
  reg.entities = reg.entities.filter((e) => !drop.has(e.id));
  reg.apart = (reg.apart || []).filter((q) => !drop.has(q[0]) && !drop.has(q[1]));
  reg.suggest = (reg.suggest || []).filter((q) => !drop.has(q.a) && !drop.has(q.b));
  return drop.size;
}

/**
 * Make sure the people the chat starts with exist: the persona as `user`, every person of each card (`cards` are
 * card objects or { id, card }), and the card souls (`souls`: { [name]: { aliases? } }). Resolves first, so doing it
 * twice changes nothing. Returns the registry. `personaText` is the persona's own description: the full name it states becomes an
 * alias of `user`, and a story entity made from that name before is merged into it.
 */
function regSeed(reg, { cards = [], personaName, personaText, souls = {} } = {}) {
  if (personaName) regUser(reg, personaName);
  for (const item of Array.isArray(cards) ? cards : []) {
    if (!item || typeof item !== "object") continue;
    const wrapped = item.card && typeof item.card === "object";
    const card = wrapped ? item.card : item;
    const id = item.id;
    const named = regCardNames(card);
    // the card of one person was renamed: the person it was stays, and learns the new name (Molfar.Vertep#699)
    if (id && named.cardIsPerson && named.persons.length === 1 && !resolveName(reg, named.persons[0].name, "person")) {
      const mine = reg.entities.filter((e) => e.card === String(id) && !e.merged && e.id !== "user");
      if (mine.length === 1) regAliasList(mine[0], [named.persons[0].name], "card");
    }
    for (const p of named.persons) regSeedOne(reg, p, "card", id);
  }
  regReconcile(reg);
  if (personaName && personaText) {
    const others = reg.entities.filter((x) => x.kind !== "person" || x.merged || x.id === "user" || x.src === "seen").map((x) => x.id);
    for (const n of regPersonaNames(personaName, personaText)) {
      // a name that is also a card person's stays theirs
      if (!regFind(reg, n, "person", null, others)) regAlias(reg, "user", n, "persona");
    }
    const notUser = reg.entities.filter((x) => x.id !== "user").map((x) => x.id);
    for (const e of reg.entities.slice()) {
      if (e.merged || e.id === "user" || e.kind !== "person" || e.src !== "seen") continue;
      const r = regFind(reg, e.name, "person", e.id, notUser);
      if (r && r.id === "user" && (r.step <= 2 || r.step === 3.5)) regMerge(reg, e.id, "user");
    }
  }
  const names = souls && typeof souls === "object" ? Object.keys(souls) : [];
  for (const name of names) {
    const s = souls[name];
    regSeedOne(reg, { name, aliases: s && Array.isArray(s.aliases) ? s.aliases.filter((x) => typeof x === "string") : [] }, "soul");
  }
  return reg;
}

// ---------- files ----------

/** Where a chat's registry lives under the app's data folder. */
const regPath = (chatId) => "registry/" + String(chatId == null ? "" : chatId).replace(/[^\w-]/g, "_") + ".json";

const REG_ID = /^(?:user|[pol]\d+)$/;

/** A registry read from disk, made sound: malformed entities dropped, unique ids, `next` above every id, merges without cycles. */
function regValidate(raw, chatId, from) {
  const reg = regNew(chatId, from);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return reg;
  const ids = new Set();
  const kinds = { person: 1, thing: 1, place: 1 };
  // an older registry numbered things t1, t2 ...; they are o1, o2 ... now (threads kept t#)
  const oldThing = new Map();
  for (const e of Array.isArray(raw.entities) ? raw.entities : []) {
    if (e && typeof e === "object" && e.kind === "thing" && typeof e.id === "string" && /^t\d+$/.test(e.id)) oldThing.set(e.id, "o" + e.id.slice(1));
  }
  const upId = (x) => (oldThing.has(x) ? oldThing.get(x) : x);
  if (oldThing.size) {
    raw = {
      ...raw,
      entities: raw.entities.map((e) => (e && typeof e === "object" && (oldThing.has(e.id) || oldThing.has(e.merged)) ? { ...e, id: upId(e.id), ...(e.merged ? { merged: upId(e.merged) } : {}) } : e)),
      apart: Array.isArray(raw.apart) ? raw.apart.map((p) => (Array.isArray(p) ? p.map(upId) : p)) : raw.apart,
      suggest: Array.isArray(raw.suggest) ? raw.suggest.map((q) => (q && typeof q === "object" ? { ...q, a: upId(q.a), b: upId(q.b) } : q)) : raw.suggest,
    };
  }
  for (const e of Array.isArray(raw.entities) ? raw.entities : []) {
    if (!e || typeof e !== "object" || typeof e.id !== "string" || !REG_ID.test(e.id) || ids.has(e.id)) continue;
    const name = regOneLine(e.name).slice(0, 80);
    if (!regFold(name) || !kinds[e.kind]) continue;
    if (e.id !== "user" && regKindLetter[e.kind] !== e.id[0]) continue;
    const out = { id: e.id, kind: e.kind, name, aliases: [], src: typeof e.src === "string" && e.src ? e.src : "seen" };
    regAliasList(out, e.aliases, "seen");
    // a place alias learned by the looser rule of an older version (two rooms, or a room and its house) is dropped;
    // one in another alphabet cannot be judged by words and stays
    if (out.kind === "place") out.aliases = out.aliases.filter((a) => (a.src !== "seen" && a.src !== "world") || regScript(a.text) !== regScript(name) || regPlaceSame(a.text, name));
    if (typeof e.card === "string" && e.card) out.card = e.card;
    if (typeof e.merged === "string" && e.merged) out.merged = e.merged;
    ids.add(e.id);
    reg.entities.push(out);
  }
  for (const e of reg.entities) {
    if (e.merged && (!ids.has(e.merged) || e.merged === e.id || e.id === "user")) delete e.merged;
  }
  for (const e of reg.entities) {
    if (e.merged && !regGet(reg, e.id)) delete e.merged;
  }
  for (const e of reg.entities) {
    if (e.id === "user") continue;
    const n = Number(e.id.slice(1));
    const k = e.id[0];
    if (n >= reg.next[k]) reg.next[k] = n + 1;
  }
  for (const k of ["p", "o", "l"]) {
    const stored = raw.next && Number(k === "o" && raw.next.o == null ? raw.next.t : raw.next[k]);
    if (stored > reg.next[k] && stored < 1e9) reg.next[k] = Math.floor(stored);
  }
  for (const p of Array.isArray(raw.apart) ? raw.apart : []) {
    if (Array.isArray(p) && p.length === 2 && p[0] !== p[1] && ids.has(p[0]) && ids.has(p[1]) && !reg.apart.some((q) => regPairHas(q, p[0], p[1]))) {
      reg.apart.push([p[0], p[1]]);
    }
  }
  for (const s of Array.isArray(raw.suggest) ? raw.suggest : []) {
    if (s && typeof s === "object" && s.a !== s.b && ids.has(s.a) && ids.has(s.b) && !reg.suggest.some((q) => regPairHas([q.a, q.b], s.a, s.b))) {
      reg.suggest.push({ a: s.a, b: s.b, why: regOneLine(s.why).slice(0, 80) });
    }
  }
  return reg;
}

/**
 * The chat's registry: its own file; else a copy of the registry of chat `from` (a chat that continues another);
 * else an empty one. A malformed file gives an empty registry. `fsx` has read(rel) (throws when missing).
 */
function regLoad(fsx, chatId, from) {
  const readJson = (rel) => {
    try {
      return { ok: true, value: JSON.parse(fsx.read(rel)) };
    } catch (e) {
      return { ok: false, missing: !(e instanceof SyntaxError) };
    }
  };
  const own = readJson(regPath(chatId));
  if (own.ok) return regValidate(own.value, chatId, from || (own.value && own.value.from) || null);
  if (!own.missing) return regNew(chatId, from);
  if (from) {
    const base = readJson(regPath(from));
    if (base.ok) return regValidate(base.value, chatId, from);
  }
  return regNew(chatId, from);
}

/** Write the registry to its file. */
function regSave(fsx, reg) {
  fsx.write(regPath(reg.chatId), JSON.stringify(reg));
  return reg;
}
// ==== END GENERATED: entity-registry ====

export const DEFAULT_CONFIG = { enabled: false, model: "", k: 3, clockHours: 6, minReplies: 2, spoilers: "hints", offCards: [], rumours: true, rumourCircles: true, effects: true, plans: true, meetings: true, agreements: true, news: "usual", newsAsk: false };

const VISIBILITY = ["secret", "local", "public"];
const SPOILERS = ["none", "hints", "all"];
const RELATION_CHANGES = ["closer", "cooler", "break"];
const EFFECT_TYPES = ["front_clock", "relation", "item_moved", "npc_moved", "injury_healed", "mood"];
const WHAT_MIN = 12;
const WHAT_MAX = 280;
const WHERE_MAX = 80;
const WHEN_MAX = 60;
const PEOPLE_MAX = 4;
const EFFECTS_MAX = 3;
const PASSES_KEEP = 24;
const EVENTS_KEEP = 200;
const LOG_KEEP = 30;
const OFF_CARDS_MAX = 60;
const ID = /^[A-Za-z0-9_-]{1,120}$/;
const PLACE_ID = /^l\d{1,6}$/;
const PERSON_ID = /^p\d{1,6}$/;
const THING_ID = /^o\d{1,6}$/;
const FRONT_ID = /^f\d{1,6}$/;

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const cut = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() : s);
const num = (v, lo, hi, dflt) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
const unique = (list) => [...new Set(list)];

/** The message key the Dashboard and the World use for one version of a message. */
export const keyOf = (m) => m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0);

/** Only what differs from the defaults is kept, and everything is clamped. */
export function cleanConfig(raw) {
  const r = isObj(raw) ? raw : {};
  return {
    enabled: r.enabled === true,
    model: typeof r.model === "string" && /^\S{1,200}$/.test(r.model.trim()) ? r.model.trim() : "",
    k: num(r.k, 1, 6, DEFAULT_CONFIG.k),
    clockHours: num(r.clockHours, 1, 168, DEFAULT_CONFIG.clockHours),
    minReplies: num(r.minReplies, 1, 20, DEFAULT_CONFIG.minReplies),
    spoilers: SPOILERS.includes(r.spoilers) ? r.spoilers : DEFAULT_CONFIG.spoilers,
    // card ids whose character must not act off screen (the per-card switch)
    offCards: unique(arr(r.offCards).filter((c) => typeof c === "string" && ID.test(c))).slice(0, OFF_CARDS_MAX),
    // rumours (S3): on unless switched off; Meanwhile itself is off by default
    rumours: r.rumours !== false,
    // a rumour may be told to a whole group or to everybody at a place
    rumourCircles: r.rumourCircles !== false,
    // #675: what an event changes is counted (fronts, relations, records), and one person's own plan may move a step a pass
    effects: r.effects !== false,
    plans: r.plans !== false,
    // two absent people at one place may meet; agreements with a date are noticed and told by the Dashboard, the switch lives here
    meetings: r.meetings !== false,
    agreements: r.agreements !== false,
    // how often code brings an event or a rumour into the scene, and whether the player says yes first
    news: Object.hasOwn(NEWS_RATES, r.news) ? r.news : DEFAULT_CONFIG.news,
    newsAsk: r.newsAsk === true,
  };
}

export function emptyState(chatId) {
  return { v: 1, chatId, cursor: "", next: 1, passes: [], events: [], log: [], usage: { input: 0, output: 0, cost: 0, runs: 0 }, lastFailAt: 0, rumours: [], nextRumour: 1, offers: [], marks: {}, skips: [], removed: [], newsLog: [], nextOffer: 1 };
}

/** A loaded file made safe: wrong shapes become empty, unknown statuses become active. */
export function cleanState(raw, chatId) {
  const base = emptyState(chatId);
  if (!isObj(raw)) return base;
  const events = arr(raw.events)
    .filter((e) => isObj(e) && str(e.id) && str(e.what))
    .map((e) => ({ ...e, status: e.status === "undone" ? "undone" : "active" }));
  const passes = arr(raw.passes).filter((p) => isObj(p) && str(p.key)).slice(-PASSES_KEEP);
  return {
    v: 1,
    chatId,
    cursor: str(raw.cursor),
    next: num(raw.next, 1, 1e9, events.length + 1),
    passes,
    events: events.slice(-EVENTS_KEEP),
    log: arr(raw.log).filter(isObj).slice(-LOG_KEEP),
    usage: { ...base.usage, ...(isObj(raw.usage) ? Object.fromEntries(Object.entries(raw.usage).filter(([k, v]) => k in base.usage && Number.isFinite(v))) : {}) },
    lastFailAt: Number.isFinite(raw.lastFailAt) ? raw.lastFailAt : 0,
    rumours: arr(raw.rumours).map(cleanRumour).filter(Boolean),
    nextRumour: num(raw.nextRumour, 1, 1e9, arr(raw.rumours).length + 1),
    ...cleanNews(raw),
  };
}

// ---------- the registry, read as the file keeps it ----------

/**
 * The registry's entities by id, merged ones followed to their target. `entities` is the `entities` array of
 * registry/<chatId>.json: [{ id, kind: person | thing | place, name, aliases: [{ text }], merged? }].
 * Names are matched by plain lower case and, in `presentIds`, through the Dashboard's `personIds` (name -> registry id), which has
 * already resolved a transliterated or one-letter-off spelling; a name the Dashboard never resolved is matched by plain lower case only.
 * `player` holds the ids of story people whose name looks like another spelling of the player's character (regIsUserLike): the
 * registry never merges them on a guess, but they do not act, see or pass on anything here. `apart` is the registry's list of pairs
 * the user marked as two people.
 */
export function registryIndex(entities, apart) {
  const byId = new Map();
  for (const e of arr(entities)) if (isObj(e) && str(e.id)) byId.set(str(e.id), e);
  const resolve = (id) => {
    let e = byId.get(id);
    for (let hops = 0; e && str(e.merged) && hops < 8; hops++) e = byId.get(str(e.merged));
    return e && !str(e.merged) ? e : null;
  };
  // a name or an alias in plain lower case -> the entity it resolves to (the first one wins)
  const names = new Map();
  for (const [id] of byId) {
    const e = resolve(id);
    if (!e) continue;
    for (const n of [str(e.name), ...arr(e.aliases).map((a) => str(isObj(a) ? a.text : a))].filter(Boolean)) if (!names.has(n.toLowerCase())) names.set(n.toLowerCase(), e);
  }
  const byName = (name) => names.get(str(name).toLowerCase()) || null;
  const reg = { entities: [...byId.values()], apart: arr(apart) };
  const player = new Set(byId.has("user") ? [...byId.values()].filter((e) => e.kind === "person" && !str(e.merged) && str(e.id) !== "user" && regIsUserLike(reg, str(e.id))).map((e) => str(e.id)) : []);
  const isPlayer = (id) => {
    const e = resolve(id);
    return id === "user" || (!!e && (str(e.id) === "user" || player.has(str(e.id))));
  };
  return { byId, resolve, byName, player, isPlayer, reg };
}

const namesOf = (e) => [str(e.name), ...arr(e.aliases).map((a) => str(isObj(a) ? a.text : a))].filter(Boolean);

/** Registry ids of the people who stand in the scene, found by name, alias, or the id itself. */
export function presentIds(index, presentNames, personIds) {
  const want = new Set(arr(presentNames).map((n) => str(n).toLowerCase()).filter(Boolean));
  const out = new Set();
  // the Dashboard's own name -> registry id map (state.personIds) has resolved the spelling already
  if (isObj(personIds)) for (const [name, id] of Object.entries(personIds)) {
    const e = want.has(name.toLowerCase()) && typeof id === "string" ? index.resolve(id) : null;
    if (e && e.kind === "person") out.add(str(e.id));
  }
  for (const [id] of index.byId) {
    const e = index.resolve(id);
    if (!e || e.kind !== "person") continue;
    if (want.has(id.toLowerCase()) || namesOf(e).some((n) => want.has(n.toLowerCase()))) out.add(str(e.id));
  }
  return out;
}

// ---------- one event ----------

/** So many witnesses make a secret an open one. */
export const OPEN_WITNESSES = 3;

const bad = (reason) => ({ ok: false, reason });

/** `ctx`: { index (registryIndex), present (Set of ids from presentIds), fronts (array of front ids) }. */
function personRef(ctx, v, what) {
  const id = str(v);
  if (!PERSON_ID.test(id) && id !== "user") return bad(what + ": " + (id || "empty") + " is not a person id");
  if (id === "user") return bad(what + ": the player's character never takes part");
  const e = ctx.index.resolve(id);
  if (!e) return bad(what + ": unknown id " + id);
  if (e.kind !== "person") return bad(what + ": " + id + " is not a person");
  if (ctx.index.isPlayer(id)) return bad(what + ": " + id + " looks like the player's character");
  return { ok: true, id: str(e.id) };
}

function peopleList(ctx, raw, what, { min }) {
  const list = arr(raw).slice(0, 12);
  const ids = [];
  for (const v of list) {
    const r = personRef(ctx, v, what);
    if (!r.ok) return r;
    if (ctx.present.has(r.id)) return bad(what + ": " + r.id + " is in the scene");
    if (!ids.includes(r.id)) ids.push(r.id);
  }
  if (ids.length < min) return bad("no " + what);
  if (ids.length > PEOPLE_MAX) return bad("too many in " + what);
  return { ok: true, ids };
}

function cleanEffect(ctx, raw, knowers) {
  if (!isObj(raw) || !EFFECT_TYPES.includes(raw.type)) return bad("effect: type not in the list");
  const type = raw.type;
  if (type === "front_clock") {
    const front = str(raw.front);
    if (!FRONT_ID.test(front) || !arr(ctx.fronts).includes(front)) return bad("effect: unknown front " + front);
    return { ok: true, effect: { type, front } };
  }
  if (type === "relation") {
    const a = personRef(ctx, raw.a, "effect a");
    const b = personRef(ctx, raw.b, "effect b");
    if (!a.ok) return a;
    if (!b.ok) return b;
    if (a.id === b.id) return bad("effect: a relation needs two people");
    if (!RELATION_CHANGES.includes(raw.change)) return bad("effect: relation change not in the list");
    // one side must be in the event; the other may be anyone off screen (a model often writes "Elena begs Bram", with Bram only named)
    if (!knowers.includes(a.id) && !knowers.includes(b.id)) return bad("effect: a relation of people the event does not involve");
    if (ctx.present.has(a.id) || ctx.present.has(b.id)) return bad("effect: a relation of someone in the scene");
    return { ok: true, effect: { type, a: a.id, b: b.id, change: raw.change } };
  }
  if (type === "item_moved") {
    const item = str(raw.item);
    const thing = THING_ID.test(item) ? ctx.index.resolve(item) : null;
    if (!thing || thing.kind !== "thing") return bad("effect: unknown thing " + item);
    const to = str(raw.to);
    if (PLACE_ID.test(to)) {
      const pl = ctx.index.resolve(to);
      if (!pl || pl.kind !== "place") return bad("effect: unknown place " + to);
      return { ok: true, effect: { type, item: str(thing.id), to: str(pl.id) } };
    }
    const p = personRef(ctx, to, "effect to");
    if (!p.ok) return p;
    if (!knowers.includes(p.id)) return bad("effect: a thing given to someone the event does not involve");
    return { ok: true, effect: { type, item: str(thing.id), to: p.id } };
  }
  const who = personRef(ctx, raw.who, "effect who");
  if (!who.ok) return who;
  // a witness counts too, as the prompt says: "the herbalist sets his leg, seen by him" is an event about both
  if (!knowers.includes(who.id)) return bad("effect: " + who.id + " is not in who or witnesses");
  if (type === "injury_healed") return { ok: true, effect: { type, who: who.id } };
  if (type === "mood") {
    const mood = cut(str(raw.mood).replace(/[.!]+$/, ""), 80);
    return mood ? { ok: true, effect: { type, who: who.id, mood } } : bad("effect: mood without words");
  }
  const to = str(raw.to);
  const pl = PLACE_ID.test(to) ? ctx.index.resolve(to) : null;
  if (!pl || pl.kind !== "place") return bad("effect: unknown place " + to);
  return { ok: true, effect: { type, who: who.id, to: str(pl.id) } };
}

const lettersOf = (t, re) => (String(t).match(re) || []).length;
/** The script a text is written in: "cyr", "lat", or "" when it has too few letters or no clear majority. */
export function scriptOf(text) {
  const c = lettersOf(text, /\p{Script=Cyrillic}/gu);
  const l = lettersOf(text, /\p{Script=Latin}/gu);
  if (c + l < 12) return "";
  return c >= (c + l) * 0.7 ? "cyr" : l >= (c + l) * 0.7 ? "lat" : "";
}

/**
 * The language a story is told in, as a word for the prompt: Cyrillic is told apart by its own letters, Latin by its commonest
 * short words. "" when it cannot be told; the script alone is still checked.
 */
export function storyLanguage(text) {
  const t = str(text).toLowerCase();
  const script = scriptOf(t);
  if (script === "cyr") {
    const uk = lettersOf(t, /[іїєґ]/g);
    const ru = lettersOf(t, /[ыэъё]/g);
    return uk > ru ? "Ukrainian" : ru > uk ? "Russian" : "";
  }
  if (script !== "lat") return "";
  const words = t.split(/[^\p{L}']+/u).filter(Boolean);
  const share = (list) => words.filter((w) => list.includes(w)).length / (words.length || 1);
  const best = [
    ["English", ["the", "and", "of", "to", "was", "his", "her", "with", "that", "you", "she", "he"]],
    ["German", ["der", "die", "das", "und", "nicht", "ein", "eine", "ist", "ich", "sie", "mit", "er"]],
    ["French", ["le", "les", "des", "et", "une", "est", "pas", "dans", "elle", "il", "vous", "sur"]],
    ["Spanish", ["el", "los", "las", "una", "que", "con", "por", "su", "ella", "él", "está", "pero"]],
    ["Portuguese", ["o", "os", "uma", "que", "com", "não", "ela", "ele", "seu", "sua", "para", "mas"]],
    ["Italian", ["il", "gli", "una", "che", "con", "non", "lei", "lui", "della", "sono", "per", "era"]],
    ["Polish", ["się", "nie", "jest", "na", "że", "jak", "ale", "jego", "jej", "był", "była", "do"]],
  ].map(([name, list]) => [name, share(list)]).sort((a, b) => b[1] - a[1])[0];
  return best[1] >= 0.08 ? best[0] : "";
}

/**
 * Does the text name this person? A name of four or more letters is found by its beginning, so a case ending does not hide it; a
 * shorter one is matched whole or with one letter more. Alphabets are compared through regTranslit.
 */
export function namesPerson(text, e) {
  const words = regTokens(text).map(regTranslit);
  return namesOf(e).some((n) =>
    regTokens(n).map(regTranslit).some((k) => {
      const len = Array.from(k).length;
      if (len < 3) return false;
      const stem = len >= 4 ? k.slice(0, -1) : k;
      return words.some((w) => w.startsWith(stem) && w.length - k.length <= (len >= 4 ? 3 : 1));
    }),
  );
}

/**
 * Somebody the event may not move opens one of its sentences as the one who acts: the player's character, or a person who is in the
 * scene ("Marko nodded and left"). Only the plain form of the name at the start of a sentence counts: "Marko's letter" or a name
 * further on is only a mention. A first name the event's own people share is theirs. Returns the name, or "".
 */
export function movesOther(what, ctx, own) {
  const first = String(what).split(/(?<=[.!?…])\s+/).map((s) => (/^["'«“„]*([\p{L}-]+)(?!['’ʼ]s)/u.exec(s.trim()) || [])[1]).filter(Boolean).map(regTranslit);
  if (!first.length) return "";
  const heads = (e) => namesOf(e).map((n) => regTokens(n)[0]).filter((t) => t && Array.from(t).length >= 3).map(regTranslit);
  const mine = new Set(arr(own).map((id) => ctx.index.resolve(id)).filter(Boolean).flatMap(heads));
  for (const id of ["user", ...ctx.index.player, ...ctx.present]) {
    const e = ctx.index.resolve(id);
    if (e && heads(e).some((h) => first.includes(h) && !mine.has(h))) return str(e.name) || id;
  }
  return "";
}

/**
 * One event from the model's object, or the reason it fails. Nothing is repaired: any broken part drops the whole event.
 * The result has no id yet (`buildEvents` numbers it).
 */
export function cleanEvent(raw, ctx) {
  if (!isObj(raw)) return bad("not an object");
  const who = peopleList(ctx, raw.who, "who", { min: 1 });
  if (!who.ok) return who;
  const witnesses = peopleList(ctx, raw.witnesses, "witnesses", { min: 0 });
  if (!witnesses.ok) return witnesses;
  const knowers = unique([...who.ids, ...witnesses.ids]);
  const what = str(raw.what);
  if (what.length < WHAT_MIN) return bad("what is too short");
  if (what.length > WHAT_MAX) return bad("what is too long");
  if (!VISIBILITY.includes(raw.visibility)) return bad("visibility not in the list");
  if (ctx.script && scriptOf(what) && scriptOf(what) !== ctx.script) return bad("not in the story's language");
  const moved = movesOther(what, ctx, knowers);
  if (moved) return bad("it moves " + moved + ", who is not off screen");
  // three or more people saw it: that is not a secret, whatever the model called it
  const visibility = raw.visibility === "secret" && witnesses.ids.length >= OPEN_WITNESSES ? "local" : raw.visibility;
  const whereRaw = str(raw.where);
  let where = cut(whereRaw, WHERE_MAX);
  let whereName = where;
  if (PLACE_ID.test(whereRaw)) {
    const pl = ctx.index.resolve(whereRaw);
    if (!pl || pl.kind !== "place") return bad("where: unknown place " + whereRaw);
    where = str(pl.id);
    whereName = str(pl.name);
  }
  const effectsRaw = arr(raw.effects);
  if (effectsRaw.length > EFFECTS_MAX) return bad("too many effects");
  const effects = [];
  for (const e of effectsRaw) {
    const r = cleanEffect(ctx, e, knowers);
    if (!r.ok) return r;
    effects.push(r.effect);
  }
  return { ok: true, event: { who: who.ids, what, where, whereName, when: cut(str(raw.when), WHEN_MAX), witnesses: witnesses.ids, visibility, effects } };
}

const wordsOf = (t) => new Set(str(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3));
/** Share of the words two texts have in common, 0 to 1 (words in both over words in either). */
export function overlap(a, b) {
  const x = wordsOf(a);
  const y = wordsOf(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}
export const REPEAT_SHARE = 0.6;
const EARLIER_LOOK = 30;

/**
 * The events a pass keeps. `list` is the model's `events` array; at most `k` survive, in the order given, a repeated `what`
 * is dropped. `earlier` ([{ who, what }], the chat's active events) is checked too: an event about one of the same people whose
 * words are mostly the same as an earlier one is a repeat (a small model copies the recent events it was told not to repeat).
 * Returns { events, dropped: [{ index, reason }], next } with `next` the number for the following event id.
 * `afterKey` is the message key the pass read up to; every event is tied to it.
 */
export function buildEvents(list, ctx, { k = DEFAULT_CONFIG.k, afterKey, next = 1, now = 0, earlier = [] } = {}) {
  const events = [];
  const before = arr(earlier).slice(-EARLIER_LOOK).filter((e) => isObj(e) && arr(e.who).length);
  const dropped = [];
  const seen = new Set();
  let n = next;
  arr(list).forEach((raw, index) => {
    const r = cleanEvent(raw, ctx);
    if (!r.ok) return void dropped.push({ index, reason: r.reason });
    const sig = r.event.what.toLowerCase();
    if (seen.has(sig)) return void dropped.push({ index, reason: "repeats another event" });
    const twin = [...before, ...events].some((e) => e.who.some((w) => r.event.who.includes(w)) && overlap(e.what, r.event.what) >= REPEAT_SHARE);
    if (twin) return void dropped.push({ index, reason: "repeats an earlier event" });
    if (events.length >= k) return void dropped.push({ index, reason: "over the limit of " + k });
    seen.add(sig);
    // #675: the event that carries the rolled step of somebody's own plan (planTask); the first one that says so
    const p = ctx.plan && !events.some((e) => e.plan) && (raw.plan === true || str(raw.next)) && r.event.who.includes(ctx.plan.who) ? ctx.plan : null;
    const plan = p ? { plan: { who: p.who, id: p.id, outcome: p.outcome, got: p.got, next: cut(str(raw.next).split(" ").slice(0, 20).join(" "), 160) } } : {};
    // the next step of an earlier event (openEvents): one a pass, about one of the same people
    const from = str(raw.continues) && !events.some((e) => e.continues) ? arr(ctx.open).find((o) => o.id === str(raw.continues) && o.who.some((w) => r.event.who.includes(w))) : null;
    events.push({ id: "m" + n++, ...r.event, ...(from ? { continues: from.id } : {}), ...plan, ...(ctx.applies ? { applies: true } : {}), afterKey: str(afterKey), at: now, status: "active" });
  });
  return { events, dropped, next: n };
}

/** How many of the newest events a pass may carry on, and how old (in events) they may be. */
const OPEN_MAX = 3;
const OPEN_LOOK = 9;
/**
 * The events a pass may carry one step on: active, nothing follows them yet, fewer than STAGES steps, and somebody of theirs is
 * off screen now (`free`). [{ id, who, what, step }], newest last.
 */
export function openEvents(events, free) {
  const active = arr(events).filter((e) => e.status === "active");
  const done = new Set(active.map((e) => str(e.continues)).filter(Boolean));
  return active.slice(-OPEN_LOOK).filter((e) => !done.has(e.id) && e.who.some(free)).map((e) => ({ id: e.id, who: e.who, what: e.what, step: chainOf(active, e).length })).filter((e) => e.step < STAGES).slice(-OPEN_MAX);
}

// ---------- when a pass is due ----------

/** Minutes on the story clock `{ day, time: "HH:MM" }`, or null when it holds no hour. */
export function clockMinutes(clock) {
  if (!isObj(clock) || typeof clock.time !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(clock.time.trim());
  if (!m) return null;
  const day = Number.isFinite(Number(clock.day)) && Number(clock.day) >= 1 ? Math.floor(Number(clock.day)) : 1;
  return (day - 1) * 1440 + Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Whether a pass should run now, and why. `snaps` is the Dashboard's `snapshots` (message key -> snapshot with `scene.new`,
 * `clock`), `msgs` the chat's messages on the active line. A pass needs the switch, at least `minReplies` replies since the
 * cursor, and no fight; then either a new scene began since the cursor (the one before it closed), or the story clock
 * moved by `clockHours`. A new scene a few story minutes later is "soon": nobody off screen has had time to do anything, so it
 * waits until SCENE_MINUTES of story time have gathered since the last pass, or LONG_REPLIES replies when the clock hardly moves.
 * A clock that says no time does not hold a scene back. Not due is `{ due: false, reason }`.
 */
export const SCENE_MINUTES = 60;
export const LONG_REPLIES = 24;
export function dueReason({ state, cfg, msgs, snaps, inCombat = false }) {
  if (!cfg.enabled) return { due: false, reason: "off" };
  if (inCombat) return { due: false, reason: "combat" };
  const snapMap = isObj(snaps) ? snaps : {};
  const line = arr(msgs).map(keyOf).filter((k) => isObj(snapMap[k]));
  if (!line.length) return { due: false, reason: "no-dashboard" };
  const at = state.cursor ? line.indexOf(state.cursor) : -1;
  const newer = at >= 0 ? line.slice(at + 1) : line;
  if (newer.length < cfg.minReplies) return { due: false, reason: "few" };
  const to = newer[newer.length - 1];
  const sceneNew = newer.some((k) => isObj(snapMap[k].scene) && snapMap[k].scene.new === true);
  const from = clockMinutes(snapMap[at >= 0 ? line[at] : newer[0]].clock);
  const now = clockMinutes(snapMap[to].clock);
  const span = from !== null && now !== null && now > from ? now - from : 0;
  const base = { from: at >= 0 ? line[at] : "", to, replies: newer.length, spanMinutes: span };
  const timed = from !== null && now !== null;
  if (sceneNew && timed && span < SCENE_MINUTES && newer.length < LONG_REPLIES) return { due: false, reason: "soon", ...base };
  if (sceneNew) return { due: true, reason: "scene", ...base };
  if (span >= cfg.clockHours * 60) return { due: true, reason: "clock", ...base };
  return { due: false, reason: "quiet", ...base };
}

/** The story time that passed, as words for the prompt: "about 9 hours", "2 days". */
export function spanWords(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 90) return m + " minutes";
  if (m < 48 * 60) return "about " + Math.round(m / 60) + " hours";
  return Math.round(m / 1440) + " days";
}

// ---------- rollback ----------

/**
 * Takes back what a swipe or a delete removed. A pass whose message key is no longer on the line goes; so do its events
 * (marked `undone`, not erased: the caller retires their facts and then calls `dropUndone`). The cursor goes back to the
 * newest pass still on the line. Returns { state, undone: [events newly undone] }; the input is not changed.
 */
export function reconcile(state, msgs) {
  const line = new Set(arr(msgs).map(keyOf));
  const passes = state.passes.filter((p) => line.has(p.key));
  const undone = [];
  const events = state.events.map((e) => {
    if (e.status === "active" && !line.has(e.afterKey)) {
      const u = { ...e, status: "undone" };
      undone.push(u);
      return u;
    }
    return e;
  });
  const cursor = line.has(state.cursor) ? state.cursor : passes.length ? passes[passes.length - 1].key : "";
  return { state: { ...state, cursor, passes, events }, undone };
}

/** The undone events whose facts the caller has retired are removed for good. */
export function dropUndone(state, ids) {
  const gone = new Set(ids);
  return { ...state, events: state.events.filter((e) => !(e.status === "undone" && gone.has(e.id))) };
}

/** What a finished pass adds to the state: the events, the pass record and the new cursor. */
export function recordPass(state, { events, next, key, at, reason }) {
  const passes = [...state.passes, { key, at, reason, ids: events.map((e) => e.id) }].slice(-PASSES_KEEP);
  return { ...state, cursor: key, next, passes, events: [...state.events, ...events].slice(-EVENTS_KEEP) };
}

// ---------- the model's side ----------

const SYSTEM = [
  "You write what happens off screen in an ongoing story: what people who are NOT in the current scene do while time passes.",
  "You get the people (each with where they stand now, when known), the story's open threads, the fronts (factions with a goal and a clock), the places and the time that passed. Propose up to {K} small, concrete events that carry these people forward over that time. An event may be quiet: a visit, a purchase, a quarrel, a journey, a lie told, a secret kept, a message sent, a question asked.",
  "Rules:",
  "- Use only the ids given; somebody without an id may be mentioned in `what`, never listed. `who` are the people the event happens to (1 to 4), also the one it is done to (the patient being treated, the person taken somewhere); `witnesses` are other people who saw or heard it (0 to 4).",
  "- Nobody who is in the scene may act, and never the player's character: do not write what they do, say or feel, not even as part of somebody else's event.",
  "- The scene's last lines are only there so you know the hour, the mood and the facts. Do not continue them.",
  "- Move people on. The time that passed is real: someone who was left in a bad moment has since been treated, moved, questioned, or has done something about it; show where they have got to and what it changed. Never replay the moment they were left in.",
  "- Prefer events that touch an open thread, a front or a person's `now` line, in a way the scene's people could learn of later. A person with nothing to do stays out: an empty list is a good answer.",
  "- Do not decide what the player's character does or feels. Do not resolve a front's goal; it may only move closer.",
  "- `what` is one or two sentences (12 to 280 characters) in the language the story is told in; so are `where` (a place id from the list, or a few words) and `when` (a few words, or empty). Events fit the hour of the day and the time that passed: nobody crosses a country in an hour or shops at three in the morning.",
  "- `witnesses`: think who would have been around. A street, an inn or a palace is seldom empty.",
  "- `visibility`: local is the ordinary case (it is not hidden, so people of that place will hear of it), public (news the whole town or realm talks about), secret only when the people in it hide it on purpose.",
  "- `effects` (at most 3, usually none) are proposals from this list only: {\"type\":\"front_clock\",\"front\":\"f1\"}, {\"type\":\"relation\",\"a\":\"p1\",\"b\":\"p2\",\"change\":\"closer|cooler|break\"}, {\"type\":\"npc_moved\",\"who\":\"p1\",\"to\":\"l1\"}, {\"type\":\"injury_healed\",\"who\":\"p1\"}, {\"type\":\"mood\",\"who\":\"p1\",\"mood\":\"shaken, on edge\"} (how an event that touches a person leaves them, 1 to 5 words in English). A person in an effect must be in who or witnesses.",
  "- Do not repeat the recent events, not even reworded: an event is a step beyond them (a decision, a move, a meeting, a message), never the same moment again. If nothing fits, answer with an empty list.",
  "Answer with one JSON object and nothing else: {\"events\":[{\"who\":[\"p1\"],\"what\":\"...\",\"where\":\"l1\",\"when\":\"...\",\"witnesses\":[\"p2\"],\"visibility\":\"local\",\"effects\":[]}]}",
].join("\n");

const line = (id, name, extra, max = 160) => "- " + id + " " + cut(str(name), 60) + (extra ? ": " + cut(str(extra), max) : "");
const firstSentence = (t) => (/^.{12,}?[.!?…](?=\s|$)/u.exec(str(t)) || [str(t)])[0];
const NOW_MAX = 200;
const ABOUT_MAX = 140;
const GOAL_MAX = 200;
const TIES_MAX = 3;
const BEFORE_MAX = 400;
const SCENE_LINES = 2;
const SCENE_LINE_MAX = 360;
/** The end of a message as plain words: no code, no tags, no hidden thinking; cut at a word from the front. */
const tailWords = (t, max) => {
  const s = str(String(t || "").replace(/<(think|thinking|reasoning|vertep_plan)>[\s\S]*?<\/\1>/gi, " ").replace(/```[\s\S]*?```/g, " ").replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]{1,300}>/g, " ").replace(/[*_#>|]+/g, " "));
  return s.length > max ? "…" + s.slice(-max).replace(/^\S*\s/, "") : s;
};
const PERSON_MAX = 640;
const whoWords = (p) => [p.about ? "is: " + cut(str(p.about), ABOUT_MAX) : "", p.goal ? "wants " + cut(str(p.goal), GOAL_MAX) : "", arr(p.ties).length ? "ties: " + p.ties.slice(0, TIES_MAX).join(", ") : "", p.where ? "at " + str(p.where) : "", p.agreed ? "has agreed to: " + cut(str(p.agreed), 160) : ""];

/**
 * The request's text. `input`: { k, scene: { place, present: [names] }, span (minutes), fronts: [{ id, name, goal, clock, size }],
 * threads: [text] (the story's open threads), npcs: [{ id, name, now, about, goal, ties, where }] (`now`: where they stand in the story, `about`: who they are, `ties`: how they stand to others), absent: [{ id, name, about, goal, ties, where }] (card characters whose Meanwhile switch is on),
 * places: [{ id, name }], recent: [text] }. Lists are capped; `tokens` is an estimate (4 characters a token).
 */
export function buildPrompt(input) {
  const k = num(input.k, 1, 6, DEFAULT_CONFIG.k);
  const out = [];
  const sc = isObj(input.scene) ? input.scene : {};
  out.push("Now: " + (str(sc.place) ? "the scene is at " + cut(str(sc.place), 80) + ". " : "") + (str(sc.label) ? "It was: " + cut(str(sc.label), 100) + ". " : "") + (arr(sc.present).length ? "In the scene: " + arr(sc.present).slice(0, 12).map((n) => cut(str(n), 40)).join(", ") + "." : "Nobody else is in the scene."));
  const hour = isObj(input.clock) ? [Number(input.clock.day) >= 1 ? "day " + Math.floor(Number(input.clock.day)) + " of the story" : "", str(input.clock.time), str(input.clock.band), str(input.clock.weather)].map((x) => cut(x, 40)).filter(Boolean).join(", ") : "";
  if (hour) out.push("It is now: " + hour + ".");
  out.push("Time that passed: " + (input.span ? spanWords(input.span) : "not said; take it as a short while") + ".");
  if (str(input.before)) out.push("The story shortly before: " + cut(str(input.before), BEFORE_MAX));
  const lines = arr(input.lines).filter(isObj).map((m) => (str(m.name) ? cut(str(m.name), 40) + ": " : "") + str(m.text)).filter(Boolean);
  if (lines.length) out.push("The scene's last lines (do not continue them):\n" + lines.join("\n"));
  const fronts = arr(input.fronts).slice(0, 6);
  if (fronts.length) out.push("Fronts:\n" + fronts.map((f) => line(f.id, f.name, (f.goal ? "wants " + str(f.goal) : "") + (Number.isFinite(f.size) ? " (clock " + (Number(f.clock) || 0) + "/" + f.size + ")" : ""))).join("\n"));
  const threads = arr(input.threads).map((t) => cut(str(t), 160)).filter(Boolean).slice(0, 5);
  if (threads.length) out.push("Open threads of the story (not settled yet):\n" + threads.map((t) => "- " + t).join("\n"));
  const npcs = arr(input.npcs).slice(0, 12);
  if (npcs.length) out.push("People of the world:\n" + npcs.map((p) => line(p.id, p.name, [p.now ? "now: " + cut(str(p.now), NOW_MAX) : "", ...whoWords(p)].filter(Boolean).join("; "), PERSON_MAX)).join("\n"));
  const absent = arr(input.absent).slice(0, 10);
  if (absent.length) out.push("Characters who are away:\n" + absent.map((p) => line(p.id, p.name, whoWords(p).filter(Boolean).join("; "), PERSON_MAX)).join("\n"));
  const places = arr(input.places).slice(0, 12);
  if (places.length) out.push("Places:\n" + places.map((p) => line(p.id, p.name)).join("\n"));
  const recent = arr(input.recent).slice(-6);
  if (recent.length) out.push("Recent events (do not repeat):\n" + recent.map((t) => "- " + cut(str(t), 160)).join("\n"));
  const open = arr(input.open);
  if (open.length) out.push("Unfinished off screen. When it comes naturally, one of your events takes one of these a step on (what came of it, who found out, what they did next); add \"continues\":\"" + open[open.length - 1].id + "\" with its id and list one of the same people:\n" + open.map((o) => "- " + o.id + (o.step >= STAGES - 1 ? " (its next step ends it)" : "") + ": " + cut(str(o.what), 160)).join("\n"));
  // S3: the rumour texts the code's rolls asked for (rumourTasks), "" when none
  if (str(input.rumourTasks)) out.push(String(input.rumourTasks));
  // #675: the step of somebody's own plan the roll asked for (planTask), "" when none
  if (str(input.planTask)) out.push(String(input.planTask));
  // #675: two people the roll lets meet (meetTask), "" when none
  if (str(input.meetTask)) out.push(String(input.meetTask));
  // last, where a small model still remembers it
  if (str(input.language)) out.push("Write every `what`, `where`, `when`, `mood` and rumour in " + str(input.language) + ".");
  const system = SYSTEM.replace("{K}", String(k));
  const user = out.join("\n\n");
  return { system, user, tokens: Math.ceil((system.length + user.length) / 4) };
}

/** The first balanced `{...}` of `s` from `from`, or null. */
function firstObject(s, from) {
  const start = s.indexOf("{", from);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return s.slice(start, i + 1);
  }
  return null;
}

/**
 * The `events` array of the model's answer, or null when none can be read. The last balanced object with an `events` array
 * wins (a thinking model may write braces before the answer); code fences, a thinking block and trailing commas are ignored.
 */
export function parseEvents(text) {
  const v = answerObject(text);
  return v ? v.events : null;
}

/** The `rumours` list of the same answer object (S3), [] when there is none. */
export function parseRumours(text) {
  const v = answerObject(text);
  return v && Array.isArray(v.rumours) ? v.rumours : [];
}

function answerObject(text) {
  const s = String(text || "").replace(/^\s*<(think|thinking|reasoning)>[\s\S]*?<\/\1>/i, "").replace(/```(?:json)?/gi, " ").trim();
  let best = null;
  for (let from = 0; ; ) {
    const body = firstObject(s, from);
    if (!body) break;
    const at = s.indexOf(body, from);
    let v = null;
    try {
      v = JSON.parse(body.replace(/,\s*([}\]])/g, "$1"));
    } catch {}
    if (isObj(v) && Array.isArray(v.events)) {
      best = v;
      from = at + body.length;
    } else from = at + 1;
  }
  return best;
}

// ---------- what the rest of the app gets ----------

/**
 * The Litopys fact an event becomes (M2a sends it). `knownBy` names only the people it happened to and those who saw it, so
 * the player's character never knows it; a secret event also carries `secret: true`, which the leak check and the "who knows
 * what" note already honour (#416). `personaUnaware` says it on purpose.
 */
export function factDraft(event, index) {
  const names = [];
  for (const id of unique([...event.who, ...event.witnesses])) {
    if (id === "user") continue;
    const e = index.resolve(id);
    if (e && e.kind === "person" && str(e.name)) names.push(str(e.name));
  }
  return {
    text: event.what,
    subject: names[0] || "",
    knownBy: unique(names),
    type: "event",
    weight: "everyday",
    secret: event.visibility === "secret",
    origin: "meanwhile",
    eventId: event.id,
    personaUnaware: true,
  };
}

/**
 * What the panel may show of an event under the chat's spoiler setting: `none` only that something happened, `hints` who and
 * where but not what, `all` everything.
 */
export function spoilerView(event, mode, index) {
  const nameOf = (id) => {
    const e = index.resolve(id);
    return e && str(e.name) ? str(e.name) : id;
  };
  const base = { id: event.id, visibility: event.visibility, status: event.status };
  if (mode === "none") return base;
  const hint = { ...base, who: event.who.map(nameOf), where: event.whereName || event.where, when: event.when };
  // what the player has learned in the story is no spoiler any more
  if (mode === "hints") return event.toldUser ? { ...hint, what: event.what } : hint;
  return { ...hint, what: event.what, witnesses: event.witnesses.map(nameOf), effects: event.effects };
}

// ---------- own plans and effects (#675) ----------
// The Dashboard keeps what a character wants for themselves (snapshot `agenda`, #573). At most one step of one absent person's plan
// is played a pass: code picks the person and rolls how it goes, the model writes it as one of its events. Nothing is written into
// another plugin's files: the event carries the step and the effects, and each reader (the Dashboard, the World DM) counts it once and
// remembers the last number it counted in a snapshot of its own, so a swipe takes everything back.

/** Of 100: up to PLAN_DONE the step is done, up to PLAN_SNAG it meets trouble, above that nothing comes of it this time. */
export const PLAN_DONE = 50;
export const PLAN_SNAG = 75;

/** Whose plan moves this pass and how it goes, or null. `people`: [{ id, name, plan: { id, text, step } }]; `last`: who had the step before. */
export function rollPlan({ people, last = "", random = Math.random }) {
  const able = arr(people).filter((p) => isObj(p.plan) && str(p.plan.text));
  if (!able.length) return null;
  // somebody else than last time, when there is somebody else
  const pool = able.length > 1 ? able.filter((p) => p.id !== last) : able;
  const p = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const got = Math.min(100, Math.floor(random() * 100) + 1);
  return { who: p.id, name: p.name, id: p.plan.id, text: p.plan.text, step: str(p.plan.step), got, outcome: got <= PLAN_DONE ? "done" : got <= PLAN_SNAG ? "snag" : "wait" };
}

/** The line that asks the model for that step, "" when nothing comes of it. */
export function planTask(plan) {
  if (!isObj(plan) || plan.outcome === "wait") return "";
  return "A plan that moves this time: " + plan.who + " " + plan.name + " wants: " + cut(plan.text, 140) + ". " +
    (plan.step ? "Their next step: " + cut(plan.step, 160) + ". " : "They have no next step yet: choose a small one. ") +
    (plan.outcome === "done" ? "They take that step and it works out. " : "They try that step and it does not work out, for a plain reason. ") +
    "Write this as one of the events, with " + plan.who + " in `who`; in that event also give \"plan\": true and \"next\": what " + plan.name + (plan.outcome === "done" ? " means to do after it" : " means to try instead") + " (at most 20 words, never about the player's character). One step only: the plan itself is not finished.";
}

/** Of 100: up to this, two absent people who are at the same place meet. */
export const MEET = 60;
/** How many of the newest events are looked at for "they had an event together already". */
const MEET_LOOK = 8;

/** Registry id -> { id, name } of the place each person's newest event left them at: a move, or the place of an event they were in. The scene has not shown them since. */
export function standing(events, index, snaps, msgs, personIds) {
  const keys = arr(msgs).map(keyOf);
  const out = new Map();
  for (const e of arr(events)) {
    if (e.status !== "active") continue;
    const put = (who, place) => {
      const p = index.resolve(str(who));
      const pl = PLACE_ID.test(str(place)) ? index.resolve(str(place)) : null;
      if (p && pl && pl.kind === "place") out.set(str(p.id), { id: str(pl.id), name: str(pl.name), key: str(e.afterKey) });
    };
    for (const w of [...arr(e.who), ...arr(e.witnesses)]) put(w, e.where);
    for (const f of arr(e.effects)) if (f.type === "npc_moved") put(f.who, f.to);
  }
  const shown = (id, key) => keys.slice(keys.indexOf(key) + 1).some((k) => isObj(snaps[k]) && presentIds(index, arr(snaps[k].present).map(str), personIds).has(id));
  for (const [id, w] of out) if (shown(id, w.key)) out.delete(id);
  return out;
}

/** The pairs of `ids` who stand at one place and had no event together lately: [{ a, b, place }]. */
export function meetPairs(ids, where, events) {
  const lately = arr(events).filter((e) => e.status === "active").slice(-MEET_LOOK);
  const together = (a, b) => lately.some((e) => [...arr(e.who), ...arr(e.witnesses)].includes(a) && [...arr(e.who), ...arr(e.witnesses)].includes(b));
  const out = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const x = where.get(ids[i]);
      const y = where.get(ids[j]);
      if (x && y && x.id === y.id && !together(ids[i], ids[j])) out.push({ a: ids[i], b: ids[j], place: x.id });
    }
  return out;
}

/** Which pair may meet this pass and whether they do, or null when nobody shares a place. */
export function rollMeeting(pairs, random = Math.random) {
  if (!arr(pairs).length) return null;
  const p = pairs[Math.min(pairs.length - 1, Math.floor(random() * pairs.length))];
  const got = Math.min(100, Math.floor(random() * 100) + 1);
  return { ...p, got, met: got <= MEET };
}

/** The line that asks the model for that meeting, "" when they miss each other. */
export function meetTask(m, nameOf) {
  if (!isObj(m) || !m.met) return "";
  return "Two people who meet this time: " + m.a + " " + nameOf(m.a) + " and " + m.b + " " + nameOf(m.b) + ", both at " + m.place + " " + nameOf(m.place) + ". Write one of the events about it, with both in `who` and \"where\": \"" + m.place + "\": what they talk about or do, out of what each of them wants and knows. If they are strangers, a short exchange is enough.";
}

/** Registry id -> the Dashboard's entry of that person in `map` (an object keyed by Dashboard names). */
function byPerson(map, index, personIds) {
  const low = new Map(Object.entries(isObj(personIds) ? personIds : {}).map(([n, id]) => [n.toLowerCase(), id]));
  const out = new Map();
  for (const [name, v] of Object.entries(isObj(map) ? map : {})) {
    const id = low.get(name.toLowerCase());
    const e = (typeof id === "string" && index.resolve(id)) || index.byName(name);
    if (e && e.kind === "person" && !out.has(str(e.id))) out.set(str(e.id), { name, v });
  }
  return out;
}

const HORIZON_RANK = { today: 0, week: 1, arc: 2 };
/** The plan of one person that can move without the player: open, not about them, not stuck; today's before the week's before a long one. */
export function leadPlan(list) {
  return arr(list)
    .filter((t) => isObj(t) && t.status === "open" && str(t.text) && str(t.id) && t.involvesUser !== true && !t.stuck)
    .sort((a, b) => (HORIZON_RANK[a.horizon] ?? 1) - (HORIZON_RANK[b.horizon] ?? 1))
    .map((t) => ({ id: str(t.id), text: str(t.text), step: str(t.step) }))[0] || null;
}

/** How `name` stands to others, in a few words each, from the Dashboard's pairs: "Oda (sister, warm)". The strongest feelings first. */
export function tieWords(edges, name) {
  const words = (e) => {
    const ties = arr(e.ties).map((t) => str(isObj(t) ? t.label || t.type : t)).filter(Boolean).slice(0, 2);
    const feel = Number(e.feel);
    const how = str(e.warmth) || (Number.isFinite(feel) && feel >= 25 ? "warm" : Number.isFinite(feel) && feel <= -15 ? "cold" : "");
    return [...(ties.length ? ties : [str(e.role)]), how].filter(Boolean).join(", ");
  };
  return arr(edges)
    .filter((e) => isObj(e) && str(e.from) === name && str(e.to))
    .map((e) => ({ to: str(e.to), text: words(e), w: Math.abs(Number(e.feel) || 0) + (arr(e.ties).length ? 50 : 0) }))
    .filter((e) => e.text)
    .sort((a, b) => b.w - a.w)
    .slice(0, TIES_MAX)
    .map((e) => cut(e.to, 40) + " (" + cut(e.text, 60) + ")");
}

/** Registry id -> the place an off-screen move left them at. A person the scene has shown since is wherever the story put them. */
export function whereabouts(events, index, snaps, msgs, personIds) {
  const keys = arr(msgs).map(keyOf);
  const out = new Map();
  const seenAfter = (id, key) => {
    const at = keys.indexOf(key);
    return keys.slice(at + 1).some((k) => isObj(snaps[k]) && presentIds(index, arr(snaps[k].present).map(str), personIds).has(id));
  };
  for (const e of arr(events)) {
    if (e.status !== "active") continue;
    for (const f of arr(e.effects)) {
      if (f.type !== "npc_moved") continue;
      const who = index.resolve(str(f.who));
      const pl = index.resolve(str(f.to));
      if (who && pl) out.set(str(who.id), { place: str(pl.name), key: str(e.afterKey) });
    }
  }
  for (const [id, w] of out) if (seenAfter(id, w.key)) out.delete(id);
  return new Map([...out].map(([id, w]) => [id, w.place]));
}

/** What a card's own main character wants, for a chat whose Dashboard keeps no plans: the profile's goals. */
const cardGoal = (card) => {
  const p = isObj(card) && isObj(card.extensions) && isObj(card.extensions.molfar_profile) ? card.extensions.molfar_profile : {};
  const g = isObj(p.goals) ? p.goals : {};
  return firstSentence(["shortTerm", "unfinished", "life", "career"].map((k) => str(g[k])).find(Boolean) || "");
};
/** One plain sentence on a card's main character: the first real sentence of the description (a "Name: X" sheet gives none). */
const cardAbout = (card, names) => {
  const text = String((isObj(card) && (card.description || card.personality)) || "").replace(/\{\{\s*char\s*\}\}/gi, names.char).replace(/\{\{\s*user\s*\}\}/gi, names.user || "the user").replace(/[#*_>`<\[\]{}|]+/g, " ");
  const s = firstSentence(text);
  return /[.!?…]$/.test(s) && s.split(" ").length >= 4 && !/^[^.!?]{0,24}:/.test(s) ? s : "";
};

/** The effects of an event with names in place of ids; `done` says whether the reader that counts them has done so (absent: nothing to count). */
function effectsView(e, nameOf, seen, fronts) {
  const n = Number(str(e.id).slice(1)) || 0;
  const out = arr(e.effects).map((f) => ({
    type: f.type,
    ...(f.who ? { who: nameOf(f.who) } : {}),
    ...(f.a ? { a: nameOf(f.a), b: nameOf(f.b), change: f.change } : {}),
    ...(f.to ? { to: nameOf(f.to) } : {}),
    ...(f.item ? { item: nameOf(f.item) } : {}),
    ...(f.mood ? { mood: f.mood } : {}),
    ...(f.front ? { front: fronts.get(f.front) || f.front } : {}),
    ...(e.applies && f.type === "front_clock" ? { done: seen.world >= n } : e.applies && (f.type === "relation" || f.type === "mood") ? { done: seen.dash >= n } : {}),
  }));
  if (isObj(e.plan)) out.push({ type: "plan", who: nameOf(e.plan.who), outcome: e.plan.outcome, next: str(e.plan.next), done: seen.dash >= n });
  return out;
}

// ---------- rumours (S3, #449 round 2) ----------
// A rumour is what someone passes on about an off-screen event (`m#`) or a Litopys fact (`f#`, read only). It is born, it
// spreads between people who are tied (seen together in an event, or knowing the same fact) and it may change on the way.
// Code rolls every step (the numbers go into the log); the model only writes the words a roll asked for, in the same one call
// of the pass. A carrier keeps the version they heard; a swipe takes back every birth and hop tied to a reply that is gone.
// Design: .fork/handoff/meanwhile-449/DESIGN-2.md of the engine repo.

export const RUMOURS_MAX = 6;
export const CARRIERS_MAX = 24;
export const HOPS_PER_PASS = 2;
export const FADE_AFTER = 4;
/** Chance (of 100) that one carrier passes a rumour on in one pass, by how widely its subject is known. */
export const SPREAD = { public: 60, local: 45, secret: 25 };
export const TWIST = 30;
export const BIRTH = 35;
/** The truth of a new rumour: rolled, then the model writes words that fit it. */
export const TRUTHS = [
  ["true", 55],
  ["twisted", 30],
  ["false", 15],
];
/** Chance (of 100) that a carrier tells a whole circle, once a rumour a pass. A secret never goes this way. */
export const CIRCLE = { public: 55, local: 35 };
export const CIRCLES_MAX = 4;
const CIRCLE_ID = /^(?:l\d{1,6}|group:\S{1,60})$/;
const STEP_TO = /^g\d$/;
const RUMOUR_TEXT_MIN = 12;
const RUMOUR_TEXT_MAX = 200;
const RUMOUR_ID = /^r\d{1,6}$/;
const ABOUT_ID = /^[mf]\d{1,6}$/;
const TRUTH_SET = ["true", "twisted", "false"];

/** One stored rumour made safe, or null. */
export function cleanRumour(raw) {
  if (!isObj(raw) || !RUMOUR_ID.test(str(raw.id)) || !ABOUT_ID.test(str(raw.about))) return null;
  const heard = (c) => ({ from: str(c.from), text: cut(str(c.text), RUMOUR_TEXT_MAX), truth: TRUTH_SET.includes(c.truth) ? c.truth : "true", key: str(c.key), at: Number(c.at) || 0 });
  const circles = arr(raw.circles)
    .filter((c) => isObj(c) && CIRCLE_ID.test(str(c.id)) && str(c.name) && str(c.text))
    .map((c) => ({ id: str(c.id), kind: c.kind === "group" ? "group" : "place", name: cut(str(c.name), 60), places: arr(c.places).map(str).filter((x) => PLACE_ID.test(x)), ...heard(c) }))
    .slice(0, CIRCLES_MAX);
  const carriers = arr(raw.carriers)
    .filter((c) => isObj(c) && str(c.who) && str(c.text))
    // `via`: the circle whose talk they heard it in
    .map((c) => ({ who: str(c.who), ...heard(c), ...(circles.some((x) => x.id === str(c.via)) ? { via: str(c.via) } : {}) }))
    .slice(0, CARRIERS_MAX);
  if (!carriers.length) return null;
  return {
    id: str(raw.id),
    about: str(raw.about),
    aboutText: cut(str(raw.aboutText), WHAT_MAX),
    visibility: VISIBILITY.includes(raw.visibility) ? raw.visibility : "local",
    subject: str(raw.subject),
    source: carriers[0].who,
    truth: carriers[0].truth,
    carriers,
    ...(circles.length ? { circles } : {}),
    quiet: num(raw.quiet, 0, 1000, 0),
    status: raw.status === "faded" ? "faded" : "active",
    // M3: a letter told the player; `by` is the carrier who wrote it. `news`: the offer that brought it into the scene
    ...(isObj(raw.toldUser) && str(raw.toldUser.letter) ? { toldUser: { letter: str(raw.toldUser.letter), by: str(raw.toldUser.by) } } : isObj(raw.toldUser) && str(raw.toldUser.news) ? { toldUser: { news: str(raw.toldUser.news), by: str(raw.toldUser.by) } } : {}),
  };
}

/**
 * Who may pass a rumour to whom: people who appear together in an active event (who and witnesses), and the knowers of one
 * fact. `groups` is a list of id lists. Returns Map(id -> Set of ids), never the player's character.
 */
export function tiesOf(groups) {
  const ties = new Map();
  for (const g of arr(groups)) {
    const ids = unique(arr(g).filter((x) => typeof x === "string" && x && x !== "user"));
    for (const a of ids) for (const b of ids) if (a !== b) (ties.get(a) || ties.set(a, new Set()).get(a)).add(b);
  }
  return ties;
}

/**
 * The Litopys facts a rumour may be born about: active, not told to everyone, with at least one knower the registry knows.
 * `facts` is the chat record's `facts`; names go through `index` (registry), a "group:..." name through `circles`. Returns [{ id, text, knowers: [ids], visibility, subject }].
 */
export function factCandidates(facts, index, circles = []) {
  const out = [];
  for (const f of arr(facts)) {
    if (!isObj(f) || f.status !== "active" || !/^f\d{1,6}$/.test(str(f.id)) || !str(f.text) || f.type === "belief" || f.quiet === true || f.origin === "meanwhile") continue;
    if (!Array.isArray(f.knownBy) || !f.knownBy.length) continue;
    const knowers = unique(f.knownBy.flatMap((n) => {
      const c = arr(circles).find((x) => x.token === str(n).toLowerCase());
      const e = c ? null : index.byName(str(n));
      return c ? c.people : e && e.kind === "person" && e.id !== "user" ? [str(e.id)] : [];
    }));
    if (!knowers.length) continue;
    const subj = index.byName(str(f.subject));
    out.push({ id: str(f.id), text: cut(str(f.text), WHAT_MAX), knowers, visibility: f.secret === true ? "secret" : "local", subject: subj && subj.kind === "person" ? str(subj.id) : "" });
  }
  return out;
}

// ---------- circles: a group, or everybody at a place ----------

/** Words of a name that say nothing by themselves. */
const NAME_FILL = new Set("the a an of and at in on der die das des dem den von le la les du de del el los las di da do dos das il lo gli i".split(" "));
/** "Guild of Ravens" -> "group:guild-of-ravens": the token Litopys writes into a fact's `knownBy` (plugins/litopys `groupToken`). */
const circleToken = (name) => {
  const slug = str(name).normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
  return slug ? "group:" + slug : "";
};
const GROUP_TAG = /^\s*(?:group|faction)\s*:\s*(.{1,60}?)\s*$/i;

/**
 * Does the text name this group or place: every word of the name that carries meaning, in one sentence, whatever its case ending. A
 * name of one plain word ("the inn", "home") is too common to count.
 */
export function namesCircle(text, names) {
  const sentences = str(text).split(/(?<=[.!?…;])\s+/).map((s) => regTokens(s).map(regTranslit));
  return arr(names).some((name) => {
    const plain = str(name).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !NAME_FILL.has(w.toLowerCase()));
    if (!plain.length || (plain.length === 1 && (Array.from(plain[0]).length < 4 || !/^\p{Lu}/u.test(plain[0])))) return false;
    const want = plain.flatMap((w) => regTokens(w).map(regTranslit));
    return sentences.some((words) => want.every((k) => {
      const n = Array.from(k).length;
      const stem = n >= 4 ? k.slice(0, -1) : k;
      return words.some((w) => w.startsWith(stem) && w.length - k.length <= (n >= 4 ? 3 : 1));
    }));
  });
}

/**
 * The circles of a chat a rumour can go round: the World DM's groups, groups a card tag names, and places. Code finds who belongs, no
 * model call: `members` of the record, a card tag "group: <name>", a record that names the other in its text, and for a place whoever
 * the last events left there (`stands`, from `standing`). `cards` is [{ ids, tags }]. Returns [{ id, token, kind, name, people: [ids],
 * places: [ids of the places where its talk is heard] }], only those with somebody in them; the player's character never counts.
 */
export function circlesOf({ world, index, stands, cards }) {
  const recs = arr(isObj(world) ? world.entities : []).filter((e) => isObj(e) && str(e.name) && e.status !== "past");
  const regIds = isObj(world) && isObj(world.regIds) ? world.regIds : {};
  const people = [...index.byId.values()].filter((e) => e.kind === "person" && !str(e.merged) && !index.isPlayer(str(e.id)));
  const textOf = new Map();
  for (const r of recs) if (r.kind === "person") {
    const e = typeof regIds[r.id] === "string" ? index.resolve(regIds[r.id]) : index.byName(str(r.name));
    if (e && e.kind === "person") textOf.set(str(e.id), str(r.text) + " " + (isObj(r.hook) ? str(r.hook.text) : ""));
  }
  const names = (r) => [str(r.name), ...arr(r.aliases).map(str)].filter(Boolean);
  const belong = (r) => {
    const listed = arr(r.members).map((m) => index.byName(str(m))).filter((e) => e && e.kind === "person").map((e) => str(e.id));
    const told = people.filter((e) => namesCircle(textOf.get(str(e.id)) || "", names(r)) || namesPerson(str(r.text), e)).map((e) => str(e.id));
    return [...listed, ...told];
  };
  const placeOf = (r) => {
    const e = typeof regIds[r.id] === "string" ? index.resolve(regIds[r.id]) : index.byName(str(r.name));
    return e && e.kind === "place" ? str(e.id) : "";
  };
  const placeRecs = recs.filter((r) => r.kind === "place").map((r) => ({ r, id: placeOf(r) })).filter((x) => x.id);
  // what lies inside a place hears its talk too, two steps down
  const within = (id) => {
    let ring = placeRecs.filter((x) => x.id === id);
    const out = new Set([id]);
    for (let i = 0; i < 2; i++) {
      ring = placeRecs.filter((x) => str(x.r.inside) && !out.has(x.id) && ring.some((y) => names(y.r).some((n) => n.toLowerCase() === str(x.r.inside).toLowerCase())));
      for (const x of ring) out.add(x.id);
    }
    return [...out];
  };
  const out = new Map();
  const put = (id, kind, name, who, places) => {
    if (!id) return;
    const c = out.get(id) || { id, token: circleToken(name), kind, name: cut(str(name), 60), people: [], places: [] };
    out.set(id, { ...c, people: unique([...c.people, ...who.filter((x) => !index.isPlayer(x))]), places: unique([...c.places, ...places]) });
  };
  for (const { r, id } of placeRecs) put(id, "place", r.name, belong(r), within(id));
  for (const [who, w] of stands instanceof Map ? stands : []) put(w.id, "place", w.name, [who], [w.id]);
  for (const r of recs.filter((x) => x.kind === "group")) {
    const at = placeRecs.filter((x) => arr(x.r.members).some((m) => names(r).some((n) => n.toLowerCase() === str(m).toLowerCase())) || namesCircle(str(x.r.text), names(r)) || namesCircle(str(r.text), names(x.r)));
    put(circleToken(r.name), "group", r.name, belong(r), at.flatMap((x) => within(x.id)));
  }
  for (const c of arr(cards)) for (const tag of arr(c.tags)) {
    const m = GROUP_TAG.exec(str(tag));
    if (m) put(circleToken(m[1]), "group", m[1], arr(c.ids), []);
  }
  return [...out.values()].filter((c) => c.people.length);
}

const roll = (random) => Math.floor((typeof random === "function" ? random() : Math.random()) * 100);

// #564: who passes a rumour on, and to whom, follows the people. A carrier's chance is the subject's base (SPREAD) times how talkative
// they are and how close they stand to the one they would tell; with nothing known about either, it is the base, as before.
export const SPREAD_MIN = 5;
export const SPREAD_CAP = 95;
const TIE_MIN = 0.4;
const TIE_MAX = 2;
/** How readily `from` tells `to`, from the Dashboard's edge between them: warm and tied (family, friend) more, cold less; 1 = nothing known. */
export function tieFactor(edge) {
  if (!isObj(edge)) return 1;
  const feel = Number(edge.feel);
  const f = 1 + (Number.isFinite(feel) ? Math.max(-60, Math.min(100, feel)) / 100 : 0) + (arr(edge.ties).length ? 0.3 : 0);
  return Math.round(Math.max(TIE_MIN, Math.min(TIE_MAX, f)) * 100) / 100;
}
/** How talkative a person is, from their soul's introvert-outgoing spectrum (0 to 100): 0.5 for the quietest, 1.5 for the most outgoing; 1 = no soul. */
export function talkFactor(spectrum) {
  const v = Number(spectrum);
  return Number.isFinite(v) ? Math.round((0.5 + Math.max(0, Math.min(100, v)) / 100) * 100) / 100 : 1;
}
/** One of `list`, by weight (all equal = the same pick as `pickOne`, with one draw of `random`). */
const pickWeighted = (list, weights, random) => {
  const total = weights.reduce((n, w) => n + w, 0);
  if (!(total > 0) || weights.every((w) => w === weights[0])) return pickOne(list, random);
  let at = (typeof random === "function" ? random() : Math.random()) * total;
  for (let i = 0; i < list.length; i++) if ((at -= weights[i]) < 0) return list[i];
  return list[list.length - 1];
};
const pickOne = (list, random) => list[Math.min(list.length - 1, Math.floor((typeof random === "function" ? random() : Math.random()) * list.length))];

/**
 * What the code decides before the model is asked: which carriers pass a rumour on and whether a hop twists, whether a rumour is
 * born (about what, told by whom, how true), which rumours fade. Nothing is written; `rolls` is the log of every roll.
 * `rumours` the chat's active rumours, `events` its active events, `facts` from `factCandidates`, `ties` from `tiesOf`,
 * `present` a Set of ids in the scene. A carrier in the scene does not spread (they are busy in the story), and one with nobody left
 * to tell is not rolled for. A rumour is told by somebody other than the person it is about: a witness, or another who was there.
 * `circles` (from `circlesOf`): once a rumour a pass a carrier may tell a whole circle they belong to (`tells`); from then on its people
 * hear it as they come by, without a roll (`joins`), and of those who heard it there one a pass may carry it outside. The person it is
 * about never hears it, nor does the place the scene is in (`scenePlace`): the player would have been there.
 */
export function planRumours({ rumours, events, facts, ties, present, random, on = true, circles = [], scenePlace = "", tie = null, talk = null }) {
  // #564: `tie(from, to)` and `talk(who)` are factors (1 = nothing known); absent, every pair spreads at the subject's base
  const tieOf = (a, b) => (typeof tie === "function" ? Number(tie(a, b)) || 1 : 1);
  const talkOf = (who) => (typeof talk === "function" ? Number(talk(who)) || 1 : 1);
  const plan = { hops: [], tells: [], joins: [], birth: null, fades: [], rolls: [] };
  if (!on) return plan;
  const here = present instanceof Set ? present : new Set();
  const live = arr(rumours).filter((r) => isObj(r) && r.status === "active");
  // who was there, or knows the fact, hears no rumour about it
  const knew = new Map([...arr(events).filter(isObj).map((e) => [e.id, [...arr(e.who), ...arr(e.witnesses)]]), ...arr(facts).map((f) => [f.id, arr(f.knowers)])]);
  for (const r of live) {
    const first = knew.get(r.about) || [];
    const heard = new Set(r.carriers.map((c) => c.who));
    const need = SPREAD[r.visibility] ?? SPREAD.local;
    let hops = 0;
    // who may still be told: not in the scene, not the one it is about, not somebody who was there
    const open = (p) => !heard.has(p) && !here.has(p) && p !== r.subject && !first.includes(p);
    const tellable = (who) => [...(ties.get(who) || [])].filter(open);
    // people who heard it in a circle do not each roll: one of them speaks for the circle
    const speakers = [...r.carriers.filter((c) => !c.via), ...arr(r.circles).map((x) => {
      const mine = r.carriers.filter((c) => c.via === x.id && !here.has(c.who) && tellable(c.who).length);
      return mine.length ? pickOne(mine, random) : null;
    }).filter(Boolean)];
    for (const c of speakers) {
      if (hops >= HOPS_PER_PASS || heard.size >= CARRIERS_MAX) break;
      if (here.has(c.who)) continue;
      const can = tellable(c.who);
      if (!can.length) continue;
      // the teller's chance follows how talkative they are and the closest of the people they could tell; whom they tell, how close each is
      const weights = can.map((p) => tieOf(c.who, p));
      const chatty = talkOf(c.who);
      const mine = Math.max(SPREAD_MIN, Math.min(SPREAD_CAP, Math.round(need * chatty * Math.max(...weights))));
      const got = roll(random);
      const hit = got < mine;
      plan.rolls.push({ kind: "spread", rumour: r.id, who: c.who, need: mine, got, hit, ...(mine !== need ? { base: need, talk: chatty, tie: Math.max(...weights) } : {}) });
      if (!hit) continue;
      const to = pickWeighted(can, weights, random);
      const tg = roll(random);
      const twist = tg < TWIST;
      plan.rolls.push({ kind: "twist", rumour: r.id, who: to, need: TWIST, got: tg, hit: twist });
      plan.hops.push({ rumour: r.id, from: c.who, to, twist, text: c.text, truth: c.truth });
      heard.add(to);
      hops++;
    }
    const known = new Set(arr(r.circles).map((x) => x.id));
    for (const x of arr(r.circles)) {
      const c = arr(circles).find((y) => y.id === x.id);
      const who = c ? c.people.filter(open).slice(0, Math.max(0, CARRIERS_MAX - heard.size)) : [];
      if (!who.length) continue;
      plan.joins.push({ rumour: r.id, circle: x.id, who });
      for (const p of who) heard.add(p);
    }
    const chance = CIRCLE[r.visibility];
    if (chance && known.size < CIRCLES_MAX) {
      const can = r.carriers.filter((c) => !here.has(c.who)).flatMap((c) => arr(circles).filter((x) => x.people.includes(c.who) && !known.has(x.id) && !(scenePlace && x.places.includes(scenePlace)) && (x.places.length || x.people.some(open))).map((x) => ({ c, x })));
      if (can.length) {
        const { c, x } = pickOne(can, random);
        const got = roll(random);
        const hit = got < chance;
        plan.rolls.push({ kind: "circle", rumour: r.id, who: c.who, circle: x.name, need: chance, got, hit });
        if (hit) {
          const tg = roll(random);
          const twist = tg < TWIST;
          plan.rolls.push({ kind: "twist", rumour: r.id, circle: x.name, need: TWIST, got: tg, hit: twist });
          plan.tells.push({ rumour: r.id, from: c.who, to: "g" + Math.min(9, plan.tells.length + 1), circle: { id: x.id, kind: x.kind, name: x.name, places: x.places }, who: x.people.filter(open).slice(0, Math.max(0, CARRIERS_MAX - heard.size)), twist, text: c.text, truth: c.truth });
          hops++;
        }
      }
    }
    if (!hops && r.quiet + 1 >= FADE_AFTER) plan.fades.push(r.id);
  }
  if (live.length - plan.fades.length < RUMOURS_MAX) {
    const taken = new Set(live.map((r) => r.about));
    const cands = [
      ...arr(events)
        .filter((e) => isObj(e) && e.status === "active" && !taken.has(e.id))
        .map((e) => ({ id: e.id, text: e.what, knowers: unique([...arr(e.who), ...arr(e.witnesses)]), visibility: e.visibility, subject: arr(e.who)[0] || "" })),
      ...arr(facts).filter((f) => !taken.has(f.id)),
    ]
      .map((c) => ({ ...c, tellers: c.knowers.filter((k) => k !== "user" && k !== c.subject && !here.has(k)) }))
      .filter((c) => c.tellers.length);
    if (cands.length) {
      const got = roll(random);
      const hit = got < BIRTH;
      plan.rolls.push({ kind: "birth", need: BIRTH, got, hit });
      if (hit) {
        const c = pickOne(cands, random);
        const source = pickOne(c.tellers, random);
        const tr = roll(random);
        let acc = 0;
        const truth = (TRUTHS.find(([, w]) => tr < (acc += w)) || TRUTHS[0])[0];
        plan.rolls.push({ kind: "truth", rumour: "new", need: 100, got: tr, hit: true, truth });
        plan.birth = { about: c.id, aboutText: c.text, visibility: c.visibility, subject: c.subject, source, truth };
      }
    }
  }
  return plan;
}

/** What a changed version is. Asked only for "one detail changed", models gave the same words back or only added to them. */
const GARBLED = "It is GARBLED on the way: keep the people, but one important detail comes out wrong (another place, another thing, another reason, somebody else did it). It must contradict the words above in that detail.";

/** The plan's lines for the prompt: what the model must write in `rumours`. "" when nothing is asked. */
export function rumourTasks(plan, nameOf) {
  const lines = [];
  const b = plan.birth;
  if (b) {
    const how = {
      true: "It is TRUE: pass on what happened, as hearsay.",
      twisted: "It is GARBLED: keep the people but change one important detail (who did it, where, or what).",
      false: "It is FALSE: something that did not happen, about the same people, that sounds believable.",
    }[b.truth];
    lines.push('- new: about ' + b.about + ' ("' + cut(b.aboutText, 160) + '"), told by ' + nameOf(b.source) + ". " + (b.subject ? "Name " + nameOf(b.subject) + ". " : "") + how);
  }
  for (const h of plan.hops.filter((x) => x.twist)) lines.push("- " + h.rumour + ", to " + h.to + ": " + nameOf(h.from) + ' passes on "' + cut(h.text, 160) + '" to ' + nameOf(h.to) + "; write what " + nameOf(h.to) + " heard. " + GARBLED);
  for (const h of arr(plan.tells).filter((x) => x.twist)) lines.push("- " + h.rumour + ", to " + h.to + ": " + nameOf(h.from) + ' tells "' + cut(h.text, 160) + '" ' + (h.circle.kind === "group" ? "to the people of " : "to everybody at ") + h.circle.name + "; write what goes round there. " + GARBLED);
  if (!lines.length) return "";
  return [
    "Rumours to write (one short sentence each, 12 to 200 characters, in the story's language, as people say it: \"they say...\", \"word is...\"; never say who told it, the next person repeats the same words):",
    ...lines,
    'Add them to your answer as "rumours":[{"id":"new","text":"..."},{"id":"r1","to":"p2","text":"..."}] next to "events", one entry for each line above.',
  ].join("\n");
}

/**
 * The `rumours` texts of the answer, only those of a fair length. Two people may hear two versions of one rumour in a pass, so a text
 * is kept as `id:hearer` when the answer says who heard it, else as `id#n` in the order given; `id` alone is the first one.
 */
export function rumourTexts(list) {
  const out = new Map();
  for (const x of arr(list)) {
    if (!isObj(x)) continue;
    const id = str(x.id);
    const text = str(x.text);
    if ((id !== "new" && !RUMOUR_ID.test(id)) || text.length < RUMOUR_TEXT_MIN || text.length > RUMOUR_TEXT_MAX * 2) continue;
    const words = cut(text, RUMOUR_TEXT_MAX);
    if (!out.has(id)) out.set(id, words);
    if (id === "new") continue;
    const to = str(x.to);
    if (PERSON_ID.test(to) || STEP_TO.test(to)) {
      if (!out.has(id + ":" + to)) out.set(id + ":" + to, words);
    } else {
      let n = 1;
      while (out.has(id + "#" + n)) n++;
      out.set(id + "#" + n, words);
    }
  }
  return out;
}

/**
 * The plan and the model's texts put into the state. A hop that twists and a birth both need their text: without it they are
 * left out (and said in `notes`); a plain hop passes the teller's own version. `drifted(text, rumour)` says that a text talks about
 * somebody else altogether: it is left out too. Returns { rumours, nextRumour, notes, born, hops }.
 */
export function applyRumours(state, plan, texts, { key, at, drifted = () => false }) {
  const notes = [];
  let next = num(state.nextRumour, 1, 1e9, 1);
  const byId = new Map(arr(state.rumours).map((r) => [r.id, { ...r, carriers: [...r.carriers] }]));
  const hopped = new Set();
  let hops = 0;
  // the version written for this hearer; without a name on it, the texts of the rumour in the order its twisted hops were asked for
  const asked = new Map();
  const steps = [...plan.hops, ...arr(plan.tells)];
  const twistText = (h) => {
    const n = (asked.get(h.rumour) || 0) + 1;
    asked.set(h.rumour, n);
    const many = steps.filter((x) => x.twist && x.rumour === h.rumour).length > 1;
    return texts.get(h.rumour + ":" + h.to) || texts.get(h.rumour + "#" + n) || (many ? "" : texts.get(h.rumour));
  };
  for (const h of plan.hops) {
    const written = h.twist ? twistText(h) : h.text;
    const r = byId.get(h.rumour);
    if (!r || r.status !== "active" || r.carriers.some((c) => c.who === h.to)) continue;
    const text = written;
    if (!text) {
      notes.push(h.rumour + ": the changed version was not written, the hop to " + h.to + " is left out");
      continue;
    }
    if (h.twist && drifted(text, r)) {
      notes.push(h.rumour + ": the changed version is about somebody else, the hop to " + h.to + " is left out");
      continue;
    }
    r.carriers.push({ who: h.to, from: h.from, text, truth: toldTruth(h, text), key, at });
    hopped.add(r.id);
    hops++;
  }
  // a "changed" version in the teller's own words has changed nothing
  function toldTruth(h, text) {
    return h.twist && h.truth === "true" && text !== str(h.text) ? "twisted" : h.truth;
  }
  const joinIn = (r, x, who) => {
    for (const p of who) if (r.carriers.length < CARRIERS_MAX && !r.carriers.some((c) => c.who === p)) r.carriers.push({ who: p, from: "", via: x.id, text: x.text, truth: x.truth, key, at });
  };
  for (const h of arr(plan.tells)) {
    const text = h.twist ? twistText(h) : h.text;
    const r = byId.get(h.rumour);
    if (!r || r.status !== "active" || arr(r.circles).some((c) => c.id === h.circle.id)) continue;
    if (!text || (h.twist && drifted(text, r))) {
      notes.push(h.rumour + ": " + (text ? "the changed version is about somebody else" : "the changed version was not written") + ", " + h.circle.name + " does not hear it");
      continue;
    }
    const x = { ...h.circle, from: h.from, text, truth: toldTruth(h, text), key, at };
    r.circles = [...arr(r.circles), x];
    joinIn(r, x, arr(h.who));
    hopped.add(r.id);
  }
  for (const j of arr(plan.joins)) {
    const r = byId.get(j.rumour);
    const x = r && r.status === "active" ? arr(r.circles).find((c) => c.id === j.circle) : null;
    if (x) joinIn(r, x, arr(j.who));
  }
  for (const r of byId.values()) {
    if (r.status !== "active") continue;
    if (hopped.has(r.id)) r.quiet = 0;
    else if (plan.fades.includes(r.id)) r.status = "faded";
    else r.quiet = (r.quiet || 0) + 1;
  }
  let born = null;
  if (plan.birth) {
    const text = texts.get("new");
    if (!text) notes.push("the new rumour about " + plan.birth.about + " was not written");
    else if (drifted(text, plan.birth)) notes.push("the new rumour about " + plan.birth.about + " is about somebody else");
    else {
      const b = plan.birth;
      born = { id: "r" + next++, about: b.about, aboutText: b.aboutText, visibility: b.visibility, subject: b.subject, source: b.source, truth: b.truth, carriers: [{ who: b.source, from: "", text, truth: b.truth, key, at }], quiet: 0, status: "active" };
      byId.set(born.id, born);
    }
  }
  return { rumours: [...byId.values()], nextRumour: next, notes, born, hops };
}

/**
 * Whether a rumour's text left its subject: it names people the registry knows, and none of them is the subject, anybody its source
 * names, or anybody who tells or hears it. A text that names nobody ("they say the well is poisoned") stays.
 */
export function rumourDrift(index) {
  const people = [...index.byId.values()].filter((e) => e.kind === "person" && !str(e.merged));
  return (text, r) => {
    const named = people.filter((e) => namesPerson(text, e));
    if (!named.length) return false;
    const mine = new Set([str(r.subject), str(r.source), ...arr(r.carriers).map((c) => c.who)]);
    return !named.some((e) => mine.has(str(e.id)) || namesPerson(str(r.aboutText), e));
  };
}

/** A swipe or delete takes back the births and hops tied to a reply that is gone; a rumour whose source went is gone. */
export function reconcileRumours(rumours, lineKeys) {
  const out = [];
  let changed = false;
  for (const r of arr(rumours)) {
    const circles = arr(r.circles).filter((c) => !c.key || lineKeys.has(c.key));
    const fewer = circles.length !== arr(r.circles).length;
    const carriers = r.carriers.filter((c) => (!c.key || lineKeys.has(c.key)) && (!c.via || circles.some((x) => x.id === c.via)));
    if (fewer || carriers.length !== r.carriers.length) changed = true;
    if (!carriers.length || carriers[0].who !== r.carriers[0].who) {
      changed = true;
      continue;
    }
    out.push(!fewer && carriers.length === r.carriers.length ? r : { ...r, carriers, ...(r.circles ? { circles } : {}) });
  }
  return { rumours: out, changed };
}

/**
 * What the panel may show of a rumour: `none` nothing (the caller leaves the list out), `hints` who it is about, how many
 * heard it and which groups and places talk of it, `all` the source's words, the truth and each carrier with the version they heard.
 */
export function rumourView(r, mode, nameOf) {
  const base = { id: r.id, status: r.status, about: nameOf(r.subject) || "", aboutId: r.about, heard: r.carriers.length, ...(arr(r.circles).length ? { circles: r.circles.map((x) => x.name) } : {}) };
  if (mode === "hints") return base;
  const via = (c) => (c.via ? (r.circles.find((x) => x.id === c.via) || {}).name || "" : "");
  return { ...base, ...(arr(r.circles).length ? { talk: r.circles.map((x) => ({ name: x.name, from: nameOf(x.from), text: x.text, truth: x.truth, who: r.carriers.filter((c) => c.via === x.id).map((c) => nameOf(c.who)) })) } : {}), text: r.carriers[0].text, truth: r.truth, source: nameOf(r.source), carriers: r.carriers.map((c) => ({ who: nameOf(c.who), from: c.from ? nameOf(c.from) : "", text: c.text, truth: c.truth, ...(via(c) ? { via: via(c) } : {}) })) };
}

// ---------- letters (M3) ----------
// A card character who is away and took part in a local or public event, or carries a rumour, may write the player a letter about
// it (the Letters plugin writes it, read only from here). Once written, the item is marked `toldUser` so it is not written twice, and
// Litopys counts the player among those who know it. A secret event is never news.

export const NEWS_MAX = 10;

/**
 * The news of one chat: [{ characterId, ref, kind: "event" | "rumour", at }], newest first, one item per card. `present` is the
 * Set of ids in the scene now: someone there is not away. Only people the registry ties to a card can write.
 */
export function newsOf(state, index, present) {
  const out = [];
  const cardOf = (id) => {
    const e = index.resolve(id);
    return e && e.kind === "person" && e.src === "card" && str(e.card) && !present.has(str(e.id)) ? str(e.card) : "";
  };
  for (const e of arr(state.events)) {
    if (e.status !== "active" || e.toldUser || (e.visibility !== "local" && e.visibility !== "public")) continue;
    for (const id of unique([...arr(e.who), ...arr(e.witnesses)])) {
      const card = cardOf(id);
      if (card) out.push({ characterId: card, ref: e.id, kind: "event", at: Number(e.at) || 0, by: id });
    }
  }
  for (const r of arr(state.rumours)) {
    if (r.status !== "active" || r.toldUser) continue;
    for (const c of r.carriers) {
      const card = cardOf(c.who);
      if (card) out.push({ characterId: card, ref: r.id, kind: "rumour", at: Number(c.at) || 0, by: c.who });
    }
  }
  const seen = new Set();
  return out.sort((a, b) => b.at - a.at).filter((x) => !seen.has(x.characterId) && seen.add(x.characterId)).slice(0, NEWS_MAX);
}

/** Marks an event or a rumour as told to the player by a letter. Returns the new state, or null when there is no such item. */
export function markTold(state, ref, letterId, by) {
  const hit = (x) => x.id === ref && x.status === "active" && !x.toldUser;
  if (/^m\d+$/.test(ref)) {
    if (!state.events.some(hit)) return null;
    return { ...state, events: state.events.map((e) => (hit(e) ? { ...e, toldUser: letterId } : e)) };
  }
  if (!arr(state.rumours).some(hit)) return null;
  return { ...state, rumours: state.rumours.map((r) => (hit(r) ? { ...r, toldUser: { letter: letterId, by: str(by) } } : r)) };
}

// ---------- news into the scene (the queue) ----------
// An event nobody mentions is lost work. Code picks at most one piece of news for a reply, says how it gets there (somebody here saw it,
// heard it, a trace is in this place, word is sent, people talk) and rolls whether now is the moment; the reply gets a short note.
// The Dashboard's sensor then says whether the player learned it. An offer is tied to the reply before the one it was made to, so a
// swipe is offered the same news and a deleted message takes the offer back. A secret event is never brought by the queue on its own.

/** Replies between two pieces of news, and the chance (of 100) that a reply past the gap carries one. */
export const NEWS_RATES = { never: null, rare: { gap: 8, need: 40 }, usual: { gap: 3, need: 60 } };
/** How often one piece of news is offered before it is let go, and after how many replies nobody brings it up any more. */
export const NEWS_TRIES = 2;
export const NEWS_AGE = 40;
const OFFERS_KEEP = 60;
const NEWS_LOG_KEEP = 40;
const REMOVED_KEEP = 30;
const SKIPS_KEEP = 10;
/** Only the newest messages are looked at: older ones may be in a closed part of the transcript. */
const NEWS_LOOK = 120;
const NEWS_TEXT_MAX = 300;
/** The most tokens the note takes in the reply prompt (insertCeiling and the engine plugin's table say the same). */
export const NEWS_BLOCK_TOKENS = 420;
const NEWS_WAYS = ["witness", "hearsay", "murmur", "trace", "word", "talk"];
const NEWS_ACTS = ["pull", "fade", "yes"];
const NEWS_REF = /^[mr]\d{1,6}$/;
/** A chain of events that carry one another on: a start, a development, an end. */
export const STAGES = 3;

const spoken = (m) => m.role !== "user" && m.role !== "system" && !m.picture;
const isReply = (m) => spoken(m) && !!str(m.text);
/** The key of the reply before message `i`, "start" when there is none: what an offer to the reply at `i` is tied to. */
export function replyBefore(msgs, i) {
  for (let j = i - 1; j >= 0 && j >= i - NEWS_LOOK; j--) if (isReply(msgs[j])) return keyOf(msgs[j]);
  return "start";
}
/** The replies of the newest messages by what an offer to them is tied to: Map(key of the reply before -> { key, text }). */
export function replyRows(msgs) {
  const out = new Map();
  let prev = null;
  for (let i = Math.max(0, msgs.length - NEWS_LOOK); i < msgs.length; i++) {
    if (!isReply(msgs[i])) continue;
    out.set(prev === null ? replyBefore(msgs, i) : prev, { key: keyOf(msgs[i]), text: String(msgs[i].text || "") });
    prev = keyOf(msgs[i]);
  }
  return out;
}

/** 1 to 100 out of a text: the same reply and its swipes get the same roll. */
export function rollFrom(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return ((h >>> 0) % 100) + 1;
}

const stemsOf = (t) => new Set(str(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)));
/** Without the sensor's word: a reply that uses a third of the news' own words (at least three) told it. */
export function soundsIn(text, news) {
  const want = stemsOf(news);
  const has = stemsOf(text);
  let hit = 0;
  for (const w of want) if (has.has(w)) hit++;
  return hit >= 3 && hit / want.size >= 0.34;
}

/** What the queue keeps of a loaded file, made safe. */
function cleanNews(raw) {
  const offers = arr(raw.offers)
    .filter((o) => isObj(o) && NEWS_REF.test(str(o.ref)) && NEWS_WAYS.includes(o.way) && str(o.for))
    .map((o) => ({ ...o, with: arr(o.with).map(str).filter((x) => NEWS_REF.test(x)), text: cut(str(o.text), NEWS_TEXT_MAX), result: o.result === "told" || o.result === "no" ? o.result : "" }))
    .slice(-OFFERS_KEEP);
  return {
    offers,
    marks: Object.fromEntries(Object.entries(isObj(raw.marks) ? raw.marks : {}).filter(([k, v]) => NEWS_REF.test(k) && NEWS_ACTS.includes(v))),
    skips: arr(raw.skips).map(str).filter(Boolean).slice(-SKIPS_KEEP),
    removed: arr(raw.removed).filter((x) => isObj(x) && isObj(x.event) && /^m\d{1,6}$/.test(str(x.event.id))).map((x) => ({ event: x.event, rumours: arr(x.rumours).map(cleanRumour).filter(Boolean) })).slice(-REMOVED_KEEP),
    newsLog: arr(raw.newsLog).filter((l) => isObj(l) && str(l.kind)).slice(-NEWS_LOG_KEEP),
    nextOffer: num(raw.nextOffer, 1, 1e9, offers.length + 1),
  };
}

/** A line for the log, once: the same thing said again about the same reply changes nothing. */
const newsNote = (state, entry) => {
  const last = state.newsLog[state.newsLog.length - 1];
  if (last && last.kind === entry.kind && last.why === entry.why && last.ref === entry.ref && (last.for === entry.for || entry.kind === "held")) return state;
  return { ...state, newsLog: [...state.newsLog, entry].slice(-NEWS_LOG_KEEP) };
};

/**
 * What became of each offer: the reply it was made to, and whether the player learned the news there. The Dashboard's snapshot of that
 * reply says so (`news: { ref, told }`); a reply it has not read is judged by its words once `final` (the next reply is being built) or
 * once a snapshot without a word on it exists. What was told is marked on the event or the rumour (`toldUser`), and a mark whose
 * reply is gone is taken off. Returns the same object when nothing changed.
 */
export function settleOffers(state, msgs, snaps, { final = false, now = 0 } = {}) {
  if (!state.offers.length) return state;
  const rows = replyRows(msgs);
  const line = new Map(msgs.map((m, i) => [keyOf(m), i]));
  let next = state;
  const offers = [];
  for (const o of state.offers) {
    if (o.for !== "start" && !line.has(o.for)) continue;
    const r = rows.get(o.for);
    if (!r) {
      // no reply follows yet; far back in a long chat what was settled stays
      const far = (o.for === "start" ? -1 : line.get(o.for)) < msgs.length - NEWS_LOOK;
      offers.push(o.result && !far ? { ...o, reply: "", result: "" } : o);
      continue;
    }
    if (o.only && o.only !== r.key) {
      offers.push(o.result ? { ...o, reply: "", result: "" } : o);
      continue;
    }
    const snap = isObj(snaps[r.key]) ? snaps[r.key] : null;
    const said = snap && isObj(snap.news) && str(snap.news.ref) === o.ref ? snap.news : null;
    const result = said ? (said.told === true ? "told" : "no") : snap || final ? (soundsIn(r.text, o.text) ? "told" : "no") : o.reply === r.key ? o.result : "";
    if (result === o.result && o.reply === r.key) {
      offers.push(o);
      continue;
    }
    offers.push({ ...o, reply: r.key, result, judged: said ? "sensor" : "words" });
    if (result) next = newsNote(next, { at: now, kind: result, ref: o.ref, way: o.way, by: o.by, try: o.try, for: o.for });
  }
  const same = offers.length === state.offers.length && offers.every((o, i) => o === state.offers[i]);
  // which items the player knows by way of an offer: `news:<offer id>`; a letter's own mark is left alone
  const told = new Map();
  for (const o of offers) if (o.result === "told") for (const ref of [o.ref, ...o.with]) if (!told.has(ref)) told.set(ref, o);
  let touched = false;
  const events = next.events.map((e) => {
    const mine = str(e.toldUser);
    if (mine && !mine.startsWith("news:")) return e;
    const o = told.get(e.id);
    const want = o ? "news:" + o.id : "";
    if (want === mine) return e;
    touched = true;
    const { toldUser: _was, ...rest } = e;
    return want ? { ...rest, toldUser: want } : rest;
  });
  const rumours = next.rumours.map((r) => {
    if (isObj(r.toldUser) && r.toldUser.letter) return r;
    const o = told.get(r.id);
    const mine = isObj(r.toldUser) ? r.toldUser.news : "";
    if ((o ? o.id : "") === (mine || "")) return r;
    touched = true;
    const { toldUser: _was, ...rest } = r;
    return o ? { ...rest, toldUser: { news: o.id, by: o.teller || o.by } } : rest;
  });
  if (same && !touched) return state;
  return { ...next, offers, events, rumours };
}

/** The chain an event belongs to, oldest first: [event] when it carries nothing on. */
export function chainOf(events, e) {
  const byId = new Map(events.map((x) => [x.id, x]));
  const out = [e];
  for (let x = e; str(x.continues) && byId.has(x.continues) && out.length < STAGES; ) {
    x = byId.get(x.continues);
    if (out.includes(x)) break;
    out.unshift(x);
  }
  return out;
}

const triesOf = (state, ref) => state.offers.filter((o) => o.ref === ref && o.result === "no").length;
const replyCount = (msgs, key) => {
  const at = key === "start" ? -1 : msgs.findIndex((m) => keyOf(m) === key);
  if (at < 0 && key !== "start") return 0;
  let n = 0;
  for (let i = at + 1; i < msgs.length; i++) if (spoken(msgs[i])) n++;
  return n;
};

/**
 * Every piece of news that could still reach the player, best first: [{ ref, kind, text, with, way, by, teller, score, age, tries }].
 * `sc`: { index, msgs (up to the reply that is written), present (Set of ids), place (the scene's place, as words), known (Set of ids who
 * know the player: cards and people of the Dashboard), voice (the one person this reply may play, "" for all), userText }.
 * An item without a way is listed with `way: ""`: it waits for somebody who can bring it.
 */
export function newsCandidates(state, sc) {
  const { index } = sc;
  const keys = new Set(sc.msgs.map(keyOf));
  const active = state.events.filter((e) => e.status === "active" && keys.has(e.afterKey));
  const carriedOn = new Set(active.map((e) => str(e.continues)).filter(Boolean));
  const here = (id) => {
    const e = index.resolve(id);
    return !!e && sc.present.has(str(e.id)) && !index.isPlayer(id) && (!sc.voice || sc.voice === str(e.id));
  };
  const placeId = (words, id) => {
    const e = id ? index.resolve(id) : null;
    if (e) return str(e.id);
    return placeIdOf(index, words);
  };
  const scenePlace = placeId(sc.place, "");
  const heard = " " + str(sc.userText).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
  const askedAbout = (ids) => heard.trim() && ids.some((id) => {
    const e = index.resolve(id);
    // somebody who stands here is spoken to, not asked about
    if (!e || sc.present.has(str(e.id)) || index.isPlayer(id)) return false;
    return namesOf(e).some((n) => {
      const w = n.toLowerCase().split(/\s+/)[0];
      return w.length >= 3 && heard.includes(" " + (w.length > 5 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w));
    });
  });
  const out = [];
  const put = (x, ways) => {
    const mark = state.marks[x.ref] || "";
    if (mark === "fade") return;
    const pulled = mark === "pull";
    // asked for by hand it is tried twice more
    if (x.tries >= NEWS_TRIES * (pulled ? 2 : 1)) return;
    const asked = !x.secret && askedAbout(x.about);
    if (!pulled && !asked && x.age > NEWS_AGE) return;
    if (x.secret && !pulled) return;
    const way = ways.find((w) => w.ok) || (pulled || (asked && x.open) ? { way: x.secret ? "trace" : "talk", by: "", score: 1 } : null);
    out.push({ ...x, asked, pulled, approved: mark === "yes", way: way ? way.way : "", by: way ? way.by || "" : "", teller: way ? way.teller || "" : "", text: way && way.text ? way.text : x.text, score: (pulled ? 1000 : 0) + (asked ? 100 : 0) + (way ? way.score : 0) + (x.open ? 10 : 0) + (x.front ? 10 : 0) + Math.max(0, 10 - x.age) });
  };
  for (const e of active) {
    if (e.toldUser || carriedOn.has(e.id)) continue;
    const chain = chainOf(active, e).slice(0, -1).filter((x) => !x.toldUser && x.visibility !== "secret");
    const did = e.who.find(here) || "";
    const saw = e.witnesses.find(here) || "";
    const away = e.who.find((id) => {
      const p = index.resolve(id);
      return p && !index.isPlayer(id) && !sc.present.has(str(p.id)) && sc.known.has(str(p.id));
    }) || "";
    const there = placeId(e.whereName, PLACE_ID.test(e.where) ? e.where : "");
    put(
      { ref: e.id, kind: "event", text: e.what, before: chain.map((x) => x.what).join(" "), with: chain.map((x) => x.id), about: [...e.who, ...e.witnesses], secret: e.visibility === "secret", open: e.visibility === "public", front: arr(e.effects).some((f) => f.type === "front_clock"), age: replyCount(sc.msgs, e.afterKey), tries: triesOf(state, e.id), when: e.when, where: e.whereName || e.where, did: !!did },
      [
        { way: "witness", ok: !!(did || saw), by: did || saw, score: 30 },
        { way: "trace", ok: !!there && there === scenePlace, by: "", score: 20 },
        { way: "word", ok: !!away, by: away, score: 12 },
        { way: "talk", ok: e.visibility === "public", by: "", score: 5 },
      ],
    );
  }
  for (const r of state.rumours) {
    if (r.status !== "active" || r.toldUser) continue;
    const c = r.carriers.find((x) => here(x.who) && (!x.key || keys.has(x.key)));
    // the talk of this place, or of a group at home here: overheard, nobody has to be named
    const m = sc.circles === false || !scenePlace ? null : arr(r.circles).find((x) => x.places.includes(scenePlace) && (!x.key || keys.has(x.key)));
    const about = active.find((e) => e.id === r.about);
    // a true rumour of something the player knows already is no news
    if (about && about.toldUser && (c || m || r.carriers[0]).truth === "true") continue;
    put(
      { ref: r.id, kind: "rumour", text: (c || m || r.carriers[0]).text, before: "", with: [], about: [r.subject], secret: r.visibility === "secret", open: false, front: false, age: (m || r.carriers[0]).key ? replyCount(sc.msgs, (m || r.carriers[0]).key) : 0, tries: triesOf(state, r.id), when: "", where: "", did: false },
      [{ way: "hearsay", ok: !!c, by: c ? c.who : "", teller: c ? c.who : "", text: c ? c.text : "", score: 24 }, { way: "murmur", ok: !!m, by: m ? m.name : "", text: m ? m.text : "", score: 18 }],
    );
  }
  const n = (ref) => Number(ref.slice(1));
  return out.sort((a, b) => (b.way ? 1 : 0) - (a.way ? 1 : 0) || b.score - a.score || n(b.ref) - n(a.ref));
}

/**
 * What the next reply carries: { item, why, got, need, try } or { hold, item?, left?, got?, need? }. `why`: pulled (the player asked for
 * it), approved, retry (the first try did not sound), asked (the player speaks of somebody in it), roll. `hold`: off, skip, scene (a
 * fight or an intimate scene), nothing, ask (waits for the player's yes), gap (the last news was `left` replies too near), roll.
 */
export function pickNews(state, sc, cfg) {
  if (state.skips.includes(sc.after)) return { hold: "skip" };
  const all = newsCandidates(state, { ...sc, circles: cfg.rumours !== false && cfg.rumourCircles !== false });
  const list = all.filter((x) => x.way);
  const pulled = list.find((x) => x.pulled);
  if (pulled) return { item: pulled, why: "pulled", try: pulled.tries + 1 };
  const rate = NEWS_RATES[cfg.news];
  if (!rate) return { hold: "off" };
  const top = list[0] || null;
  if (!top) return { hold: "nothing", waiting: all.length };
  if (sc.direction === "combat" || sc.direction === "explicit") return { hold: "scene", item: top, scene: sc.direction };
  const last = state.offers.filter((o) => o.reply).slice(-1)[0];
  const again = last && last.result === "no" ? list.find((x) => x.ref === last.ref) : null;
  const asked = list.find((x) => x.asked);
  const pool = cfg.newsAsk ? list.filter((x) => x.approved) : list;
  if (cfg.newsAsk && !pool.length) return { hold: "ask", item: again || asked || top };
  if (again && pool.includes(again)) return { item: again, why: "retry", try: again.tries + 1 };
  if (asked && pool.includes(asked)) return { item: asked, why: "asked", try: asked.tries + 1 };
  if (cfg.newsAsk) return { item: pool[0], why: "approved", try: pool[0].tries + 1 };
  const since = last ? replyCount(sc.msgs, last.reply) : rate.gap;
  if (since < rate.gap) return { hold: "gap", item: top, left: rate.gap - since };
  const got = rollFrom(state.chatId + "|" + sc.after + "|news");
  if (got > rate.need) return { hold: "roll", item: top, got, need: rate.need };
  return { item: top, why: "roll", got, need: rate.need, try: top.tries + 1 };
}

/** A text of a model or a card as it goes into the note: a bracket would close the note, a macro would be expanded. */
const noteText = (v) => str(v).replace(/\{\{\s*user\s*\}\}/gi, "the player's character").replace(/\{\{|\}\}/g, "").replace(/\[/g, "(").replace(/\]/g, ")");

/** The note for the reply. The news itself is in the story's language, the rest in English, like every other insert. */
export function newsBlock(o, nameOf, user) {
  const by = o.by ? noteText(nameOf(o.by)) : "";
  const you = noteText(user) || "the player's character";
  const facts = (str(o.before) ? cut(noteText(o.before), 160) + " Then: " : "") + noteText(o.text);
  const at = [noteText(o.when), noteText(o.where)].filter(Boolean).join(", ");
  const how = {
    witness: by + (o.did ? " was part of this" : " saw or heard this") + " and brings it up now: in " + by + "'s own words and with " + by + "'s own feeling about it, or by a look or a slip if " + by + " would rather not say it straight.",
    hearsay: by + " heard this talk and passes it on as hearsay, in " + by + "'s own words. Nobody here can vouch for it.",
    murmur: "This is what people say to each other at or among: " + by + ". " + you + " overhears it here: people speak of it close by, and enough of it is said aloud that " + you + " learns who it is about and what is said of them. It is hearsay and nobody here can vouch for it. Leave the speakers nameless unless somebody the scene has shown is among them.",
    trace: "It happened in this very place. Something it left behind is noticed now, clear enough that " + you + " can tell what happened.",
    word: by + " is not here and lets " + you + " know now, the way people reach each other in this world: a call, a message, a letter, somebody sent with word.",
    talk: "It is no secret. It reaches the scene by talk nearby, a passer-by, a notice or the day's news, whichever this place has.",
  }[o.way];
  return "[News from off screen: " + you + " does not know this yet, and learns it in this reply.\n" + facts + (at ? " (" + at + ")" : "") + "\n" + how + "\nGive it a line or two inside the scene and let people react; do not turn the reply into a report. Answer what " + you + " just said or did as well. If the story has already shown otherwise, the story is right: leave this out. Never mention this note.]";
}

/** The same words the Dashboard takes for sleep (plugins/relations `ASLEEP`). */
const ASLEEP = /\b(?:asleep|sleeping|unconscious|passed out|knocked out|fainted|in a coma)\b/i;

/** The scene the next reply is written in, as the queue needs it. `msgs` end with the message before that reply. */
function newsScene(fsx, chatId, msgs, { speakerName = "", group = false, userText = "" } = {}) {
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const snaps = isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {};
  let last = {};
  for (let i = msgs.length - 1; i >= 0; i--) if (isObj(snaps[keyOf(msgs[i])])) {
    last = snaps[keyOf(msgs[i])];
    break;
  }
  const index = registryOf(fsx, chatId);
  const personIds = isObj(dash) ? dash.personIds : null;
  // who sleeps is in the scene and brings nothing
  const asleep = (n) => isObj(last.chars) && isObj(last.chars[n]) && ASLEEP.test(str(last.chars[n].condition));
  const present = presentIds(index, arr(last.present).map(str).filter((n) => !asleep(n)), personIds);
  const known = new Set(byPerson(isObj(last.chars) ? last.chars : {}, index, personIds).keys());
  for (const e of index.byId.values()) if (e.kind === "person" && e.src === "card") known.add(str((index.resolve(str(e.id)) || e).id));
  const voice = group && speakerName && !REG_NARR.test(speakerName) ? [...presentIds(index, [speakerName], personIds)][0] || "" : "";
  return { index, msgs, snaps, present, known, voice, place: isObj(last.clock) ? str(last.clock.place) : "", direction: isObj(last.scene) ? str(last.scene.direction) : "", after: replyBefore(msgs, msgs.length), userText };
}

/** The offer a pick becomes. */
const offerOf = (state, pick, sc, now) => {
  const x = pick.item;
  return { id: "n" + state.nextOffer, ref: x.ref, kind: x.kind, with: x.with, way: x.way, by: x.by, ...(x.teller ? { teller: x.teller } : {}), did: x.did, text: cut(x.text, NEWS_TEXT_MAX), before: cut(x.before, 160), when: x.when, where: x.where, for: sc.after, at: now, try: pick.try || 1, why: pick.why, ...(pick.need ? { got: pick.got, need: pick.need } : {}), result: "" };
};

const NEWS_OPS = ["send", "next", "swipe"];
/** The reply hook: at most one piece of news as a note before the player's words. It writes only this plugin's own state file. */
export function llmRequest(ctx, host) {
  if (!ctx || ctx.key !== "reply") return null;
  const req = ctx.request || {};
  const chatId = String(req.sessionId || "");
  const fsx = host && host.fs ? host.fs : null;
  if (!fsx || !ID.test(chatId) || !Array.isArray(req.messages)) return null;
  const turn = isObj(ctx.turn) ? ctx.turn : isObj(req.turn) ? req.turn : {};
  if (!NEWS_OPS.includes(str(turn.op))) return null;
  try {
    const cfg = readConfig(fsx);
    if (!cfg.enabled) return null;
    const chat = readChat(fsx, chatId);
    if (!chat || boardOff(chat.meta)) return null;
    const was = loadState(fsx, chatId);
    if (!was.events.length && !was.rumours.length) return null;
    let msgs = chat.msgs;
    if (str(turn.op) === "swipe") {
      // a swipe writes a reply again: the scene is what stood before it
      let at = msgs.length - 1;
      while (at >= 0 && (str(turn.targetId) ? msgs[at].id !== turn.targetId : !spoken(msgs[at]))) at--;
      if (at < 0) return null;
      msgs = msgs.slice(0, at);
    }
    // the player's words from the chat, not from the request: a preset may put its own text in the user role
    const line = msgs.slice(-NEWS_LOOK).filter((m) => m.role === "user" && !m.hidden && str(m.text)).slice(-1)[0];
    const userText = str(turn.userText) || (line ? str(line.text) : "");
    const sc = newsScene(fsx, chatId, msgs, { speakerName: str(turn.speakerName), group: !!chat.meta.groupId, userText: userText.slice(-1200) });
    const now = Date.now();
    let state = settleOffers(was, msgs, sc.snaps, { final: true, now });
    // a swipe of the reply gets the news its first version was offered
    let offer = state.skips.includes(sc.after) ? null : state.offers.find((o) => o.for === sc.after && !o.only) || null;
    if (!offer) {
      const pick = pickNews(state, sc, cfg);
      if (pick.item && !pick.hold) {
        offer = offerOf(state, pick, sc, now);
        state = newsNote({ ...state, offers: [...state.offers, offer].slice(-OFFERS_KEEP), nextOffer: state.nextOffer + 1 }, { at: now, kind: "offer", ref: offer.ref, way: offer.way, by: offer.by, why: offer.why, try: offer.try, ...(offer.need ? { got: offer.got, need: offer.need } : {}), for: sc.after });
      } else if (pick.hold === "scene" || pick.hold === "roll") {
        state = newsNote(state, { at: now, kind: "held", why: pick.hold === "scene" ? pick.scene : "roll", ref: pick.item.ref, ...(pick.need ? { got: pick.got, need: pick.need } : {}), for: sc.after });
      }
    }
    if (state !== was) saveState(fsx, state);
    if (!offer) return null;
    const user = sc.index.byId.get("user");
    const text = newsBlock(offer, nameIn(sc.index), user ? str(user.name) : "");
    return { messages: beforeLast(req.messages, text), promptSources: { parts: [{ kind: "plugin", label: "Meanwhile · news", text }] } };
  } catch (e) {
    try {
      host.log("meanwhile news: " + (e && e.message ? e.message : String(e)));
    } catch {}
    return null;
  }
}

const boardOff = (meta) => isObj(meta) && isObj(meta.promptBoard) && arr(meta.promptBoard.off).includes("plugin:meanwhile");
/** The note right before the newest message that is not a system one. */
function beforeLast(messages, text) {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i] && messages[i].role !== "system") return [...messages.slice(0, i), { role: "system", content: text }, ...messages.slice(i)];
  return [...messages, { role: "system", content: text }];
}

/** The room the note may take, for the engine plugin's reserve; its own table (hookInsertTable) says the same. */
export function insertCeiling(ctx, host) {
  const fsx = host && host.fs ? host.fs : null;
  const chatId = ctx && typeof ctx.chatId === "string" ? ctx.chatId : "";
  if (!fsx || !ID.test(chatId)) return { ceilings: [] };
  const cfg = readConfig(fsx);
  const on = cfg.enabled && !boardOff(readJson(fsx, "chats/" + chatId + ".meta.json", null));
  return { ceilings: [{ id: "meanwhile news", tokens: on ? NEWS_BLOCK_TOKENS : 0 }] };
}

/**
 * Where a piece of news stands: told (the player knows), gone (let go by hand, tried enough, too old, or carried on by a later event),
 * way (the next reply carries it), wait (it waits for the player's yes), secret, draft (nobody can bring it yet, or its turn is later).
 */
export function newsStatus(state, x, { coming, cfg, msgs }) {
  if (x.toldUser) return "told";
  const mark = state.marks[x.id] || "";
  if (mark === "fade") return "gone";
  if (coming && coming.item && coming.item.ref === x.id) {
    if (!coming.hold) return "way";
    if (coming.hold === "ask") return "wait";
    if (coming.hold !== "off") return "way";
  }
  if (mark === "pull") return triesOf(state, x.id) >= NEWS_TRIES * 2 ? "gone" : "way";
  if (x.visibility === "secret") return "secret";
  if (cfg.news === "never") return "draft";
  if (triesOf(state, x.id) >= NEWS_TRIES) return "gone";
  const key = x.afterKey || (arr(x.carriers)[0] || {}).key || "";
  if (key && replyCount(msgs, key) > NEWS_AGE) return "gone";
  if (x.afterKey && state.events.some((e) => e.status === "active" && e.continues === x.id)) return "gone";
  return "draft";
}

/**
 * POST /meanwhile/act { chatId, ref, do }: the player's say. pull: the next reply brings it; fade: it stays off screen; yes: it may come
 * (with "Ask me first"); back: takes any of these back; drop: the event leaves the story with its rumours (what was counted stays);
 * restore: puts it back; without { key }: the reply `key` is written again without its news; apart { id }: that person is not the player.
 */
function actRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  const ref = str(b.ref);
  const act = str(b.do);
  if (!ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 404);
  if (act === "apart") {
    const reg = regLoad(fsx, chatId);
    if (!PERSON_ID.test(str(b.id)) || !regApart(reg, "user", str(b.id))) return ok({ ok: false, reason: "gone" });
    regSave(fsx, reg);
    return ok({ ok: true });
  }
  const now = Date.now();
  let state = settle(fsx, loadState(fsx, chatId), chat.msgs);
  const log = (kind) => (state = newsNote(state, { at: now, kind, ref, by: "", why: "hand", for: "" }));
  if (act === "without") {
    const o = state.offers.find((x) => x.reply && x.reply === str(b.key));
    if (!o) return ok({ ok: false, reason: "gone" });
    // the player has just turned it down: what they asked for by hand before does not bring it straight back
    const { [o.ref]: _asked, ...marks } = state.marks;
    state = { ...state, marks, offers: state.offers.map((x) => (x === o ? { ...x, only: o.reply } : x)), skips: [...state.skips.filter((k) => k !== o.for), o.for].slice(-SKIPS_KEEP) };
    saveState(fsx, state);
    return ok({ ok: true });
  }
  if (!NEWS_REF.test(ref)) return ok({ error: "ref required" }, 400);
  if (act === "restore") {
    const x = state.removed.find((r) => r.event.id === ref);
    if (!x) return ok({ ok: false, reason: "gone" });
    const n = (e) => Number(str(e.id).slice(1));
    state = { ...state, removed: state.removed.filter((r) => r !== x), events: [...state.events, x.event].sort((p, q) => n(p) - n(q)), rumours: [...state.rumours, ...x.rumours].sort((p, q) => n(p) - n(q)) };
    log("restore");
  } else {
    const event = state.events.find((e) => e.id === ref && e.status === "active");
    const rumour = state.rumours.find((r) => r.id === ref);
    if (!event && !rumour) return ok({ ok: false, reason: "gone" });
    if (act === "drop") {
      const marks = { ...state.marks };
      delete marks[ref];
      state = event
        ? { ...state, marks, events: state.events.filter((e) => e !== event), rumours: state.rumours.filter((r) => r.about !== ref), removed: [...state.removed, { event, rumours: state.rumours.filter((r) => r.about === ref) }].slice(-REMOVED_KEEP) }
        : { ...state, marks, rumours: state.rumours.map((r) => (r === rumour ? { ...r, status: "faded" } : r)) };
      log("drop");
    } else if (NEWS_ACTS.includes(act)) {
      state = { ...state, marks: { ...state.marks, [ref]: act } };
      log(act);
    } else if (act === "back") {
      const marks = { ...state.marks };
      delete marks[ref];
      state = { ...state, marks };
      log("back");
    } else return ok({ error: "unknown action" }, 400);
  }
  saveState(fsx, state);
  try {
    writeFeed(fsx);
  } catch {}
  return ok({ ok: true });
}

// ---------- the feed for Social (M4) ----------
// `meanwhile/feed.json`: the newest local and public events and rumours of every chat with Meanwhile on, for the Social app to read
// (through its manifest's `reads`, after the user allowed it). Never a secret event, never a rumour about one, never an undone item.
// Social keeps its own world: it only lets a profile that is one of these cards tell its forum about one item.

export const FEED_FILE = "meanwhile/feed.json";
export const FEED_MAX = 50;

/** The feed items of one chat: [{ id, chatId, ref, kind, at, text, people: [names], cardIds: [ids], visibility }]. */
export function feedOf(chatId, state, index) {
  const nameOf = (id) => {
    const e = index.resolve(id);
    return e && e.kind === "person" && str(e.name) && e.id !== "user" ? str(e.name) : "";
  };
  const cardOf = (id) => {
    const e = index.resolve(id);
    return e && e.kind === "person" && e.src === "card" && str(e.card) ? str(e.card) : "";
  };
  const out = [];
  for (const e of arr(state.events)) {
    if (e.status !== "active" || (e.visibility !== "local" && e.visibility !== "public")) continue;
    const ids = unique([...arr(e.who), ...arr(e.witnesses)]);
    out.push({ id: chatId + "-" + e.id, chatId, ref: e.id, kind: "event", at: Number(e.at) || 0, text: e.what, people: ids.map(nameOf).filter(Boolean), cardIds: unique(ids.map(cardOf).filter(Boolean)), visibility: e.visibility });
  }
  for (const r of arr(state.rumours)) {
    if (r.status !== "active" || r.visibility === "secret") continue;
    const ids = r.carriers.map((c) => c.who);
    out.push({ id: chatId + "-" + r.id, chatId, ref: r.id, kind: "rumour", at: Math.max(...r.carriers.map((c) => Number(c.at) || 0)), text: r.carriers[0].text, people: unique(ids.map(nameOf).filter(Boolean)), cardIds: unique(ids.map(cardOf).filter(Boolean)), visibility: r.visibility });
  }
  return out;
}

/** Rewrites the feed from every chat's state (a pass or a rollback changed one). Nothing while Meanwhile is off. */
export function writeFeed(fsx) {
  const cfg = readConfig(fsx);
  let items = [];
  if (cfg.enabled) {
    let files = [];
    try {
      files = fsx.list(STATE_DIR.replace(/\/$/, ""));
    } catch {}
    for (const name of files) {
      const chatId = name.endsWith(".json") ? name.slice(0, -5) : "";
      if (!ID.test(chatId)) continue;
      items.push(...feedOf(chatId, loadState(fsx, chatId), registryOf(fsx, chatId)));
    }
    // a branch holds what happened before it too (#693): one event is one item
    const told = new Set();
    items = items.filter((x) => {
      const same = x.ref + "|" + x.at + "|" + x.text;
      return !told.has(same) && told.add(same);
    });
  }
  items = items.sort((a, b) => b.at - a.at).slice(0, FEED_MAX);
  const text = JSON.stringify({ v: 1, at: Date.now(), items }, null, 2);
  const was = readJson(fsx, FEED_FILE, null);
  // the same items: no write (the file's `at` alone would wake every reader)
  if (isObj(was) && JSON.stringify(was.items) === JSON.stringify(items)) return false;
  fsx.write(FEED_FILE, text);
  return true;
}

// ---------- routes (M1b) ----------

const CONFIG_FILE = "meanwhile/config.json";
const STATE_DIR = "meanwhile/state/";
const COOLDOWN_MS = 10 * 60 * 1000;
const MODEL_REF = /^\S{1,200}$/;
const OWN_SRC = ["persona", "card", "soul", "group"];
const MAX_TOKENS = 1500;
const RETRY_TOKENS = 6000;

const ok = (json, status) => ({ status: status || 200, json });
const readJson = (fsx, path, dflt) => {
  try {
    return JSON.parse(fsx.read(path));
  } catch {
    return dflt;
  }
};
export const readConfig = (fsx) => cleanConfig(readJson(fsx, CONFIG_FILE, {}));
const stateFile = (chatId) => STATE_DIR + chatId + ".json";
const loadState = (fsx, chatId) => cleanState(readJson(fsx, stateFile(chatId), null), chatId);
const saveState = (fsx, st) => fsx.write(stateFile(st.chatId), JSON.stringify(st, null, 2));
const registryOf = (fsx, chatId) => {
  const reg = readJson(fsx, "registry/" + chatId.replace(/[^\w-]/g, "_") + ".json", null);
  return registryIndex(isObj(reg) ? reg.entities : [], isObj(reg) ? reg.apart : []);
};
/** The app's one model for background helpers (settings.json `ui.helperModel`, Molfar.Vertep#570), '' when not set.
 *  A helper's own field comes before it; once it is set, no helper borrows another one's model any more. */
const helperModelOf = (fsx) => {
  const s = readJson(fsx, "settings.json", null);
  const m = isObj(s) && isObj(s.ui) && typeof s.ui.helperModel === "string" ? s.ui.helperModel.trim() : "";
  return /^\S{1,200}$/.test(m) ? m : "";
};

function readChat(fsx, chatId) {
  const meta = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  if (!isObj(meta)) return null;
  // every part and the tail, in full shape (chat-store.js)
  const msgs = chatMessages(fsx, chatId, meta).filter((m) => m.id !== undefined && m.id !== null && m.id !== "");
  return { meta, msgs };
}

/** The model in force and where it comes from: this plugin's, else the helper model (#570), else the World's, the Dashboard sensor's, Litopys's, the chat's, the app's. */
export function modelFor(fsx, cfg, meta) {
  const world = readJson(fsx, "world/config.json", null);
  const dash = readJson(fsx, "dashboard/config.json", null);
  const lit = readJson(fsx, "litopys/config.json", null);
  const settings = readJson(fsx, "settings.json", null);
  const list = [
    ["meanwhile", cfg.model],
    ["helper", helperModelOf(fsx)],
    ["world", isObj(world) ? world.model : ""],
    ["sensor", isObj(dash) ? dash.sensorModel : ""],
    ["litopys", isObj(lit) ? lit.model : ""],
    ["chat", meta && meta.model],
    ["default", isObj(settings) ? settings.model : ""],
  ];
  const hit = list.find(([, m]) => typeof m === "string" && MODEL_REF.test(m.trim()));
  return hit ? { model: hit[1].trim(), from: hit[0] } : { model: "", from: "none" };
}

const CARD_LINES_MAX = 300;
/**
 * What a card says about one of its people who is not its main character (a partner, a relative): the lines and sentences that
 * name them, a heading with the two lines under it, at most `max` characters. `names` = the name and the other names; `who` = the
 * names the card's macros stand for. "" when the card does not mention them. Copied between plugins/world and plugins/meanwhile.
 */
export function cardLines(card, names, who, max = CARD_LINES_MAX) {
  const c = card && typeof card === "object" ? (card.data && typeof card.data === "object" ? { ...card.data, ...card } : card) : {};
  const words = names.map((n) => String(n || "").trim()).filter((n) => Array.from(n).length >= 2);
  if (!words.length) return "";
  const re = new RegExp("(?<![\\p{L}\\p{N}])(?:" + words.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (Array.from(n).length >= 4 ? "\\p{L}{0,2}" : "")).join("|") + ")(?![\\p{L}\\p{N}])", "iu");
  const text = [c.description, c.personality, c.scenario].filter((t) => typeof t === "string").join("\n")
    .replace(/\{\{\s*user\s*\}\}/gi, (who && who.user) || "the user").replace(/\{\{\s*char\s*\}\}/gi, (who && who.char) || "the character");
  const lines = text.split(/\n+/).map((raw) => ({ head: /^\s*(#|\*\*[^*]+\*\*:?\s*$|\[|<)/.test(raw), text: raw.replace(/[#*_>`<\[\]]+/g, " ").replace(/\s+/g, " ").replace(/^\s*[-•]\s*/, "").trim() })).filter((l) => l.text);
  const out = [];
  let room = max;
  const put = (t) => {
    if (room <= 0 || out.includes(t)) return;
    out.push(t.length > room ? t.slice(0, Math.max(0, room - 1)).replace(/\s+\S*$/, "") + "…" : t);
    room -= t.length + 1;
  };
  for (let i = 0; i < lines.length && room > 0; i++) {
    if (!re.test(lines[i].text)) continue;
    if (lines[i].head || (lines[i].text.length < 60 && !/[.!?…]$/.test(lines[i].text))) {
      put(lines[i].text);
      for (let j = i + 1; j < lines.length && j <= i + 2 && !lines[j].head; j++) put(lines[j].text);
      continue;
    }
    for (const sentence of lines[i].text.split(/(?<=[.!?…])\s+/)) if (re.test(sentence)) put(sentence);
  }
  return out.join(" ").trim();
}

/** What a pass reads: the scene at message `due.to`, the world's fronts and people, the cards that are away, the places. */
export function gatherInput(fsx, chatId, state, cfg, due, msgs = []) {
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const snaps = isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {};
  const last = isObj(snaps[due.to]) ? snaps[due.to] : {};
  const index = registryOf(fsx, chatId);
  const presentNames = arr(last.present).map(str).filter(Boolean).slice(0, 12);
  const present = presentIds(index, presentNames, isObj(dash) ? dash.personIds : null);
  // #675: who an absent person is: their own plan, how they stand to others, where an off-screen move left them
  const personIds = isObj(dash) ? dash.personIds : null;
  const dashCfg = readJson(fsx, "dashboard/config.json", null);
  const plansOn = isObj(dashCfg) && isObj(dashCfg.agenda) && dashCfg.agenda.on === true;
  const plans = plansOn ? byPerson(last.agenda, index, personIds) : new Map();
  // an open agreement with a date (the Dashboard keeps them): the pass must not send that person away from it
  const agreed = new Map();
  if (cfg.agreements) {
    const today = Number(isObj(last.clock) && last.clock.day) || 1;
    for (const a of arr(last.agreements)) {
      if (!isObj(a) || a.status !== "open" || !str(a.who)) continue;
      const days = (Number(a.day) || today) - today;
      const says = str(a.what) + (str(a.place) ? " (" + str(a.place) + ")" : "") + ", " + (days <= 0 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days") + (a.approx ? "" : " at " + str(a.time));
      for (const id of byPerson({ [str(a.who)]: 1 }, index, personIds).keys()) if (!agreed.has(id)) agreed.set(id, says);
    }
  }
  const shown = byPerson({ ...(isObj(last.chars) ? last.chars : {}), ...Object.fromEntries(arr(last.edges).filter(isObj).map((e) => [str(e.from), 1])) }, index, personIds);
  const moved = whereabouts(state.events, index, snaps, msgs, personIds);
  const lifeOf = (id) => {
    const mine = plans.get(id);
    const plan = mine ? leadPlan(mine.v) : null;
    return { plan, goal: plan ? plan.text + (plan.step ? " (next: " + plan.step + ")" : "") : "", ties: shown.has(id) ? tieWords(last.edges, shown.get(id).name) : [], where: moved.get(id) || "", agreed: agreed.get(id) || "" };
  };
  const world = readJson(fsx, "world/state/" + chatId + ".json", null);
  const fronts = arr(isObj(world) ? world.fronts : []).filter((x) => isObj(x) && x.status !== "past" && /^f\d{1,6}$/.test(str(x.id)));
  const regIds = isObj(world) && isObj(world.regIds) ? world.regIds : {};
  const seen = new Set();
  // people of the world left out because they look like the player's character: the log names them
  const doubles = [];
  const take = (id) => {
    const e = index.resolve(id);
    if (e && index.player.has(str(e.id)) && !doubles.includes(str(e.id))) doubles.push(str(e.id));
    if (!e || e.kind !== "person" || index.isPlayer(id) || present.has(str(e.id)) || seen.has(str(e.id))) return null;
    seen.add(str(e.id));
    return e;
  };
  const npcs = [];
  for (const rec of arr(isObj(world) ? world.entities : [])) {
    if (!isObj(rec) || rec.kind !== "person" || rec.status === "past" || rec.status === "dormant") continue;
    const e = typeof regIds[rec.id] === "string" ? take(regIds[rec.id]) : null;
    if (!e || OWN_SRC.includes(e.src)) continue;
    const now = isObj(rec.hook) ? str(rec.hook.text) : "";
    npcs.push({ id: str(e.id), name: str(e.name), now, about: firstSentence(rec.text), ...lifeOf(str(e.id)) });
  }
  const absent = [];
  for (const e0 of index.byId.values()) {
    if (e0.kind !== "person" || e0.src !== "card" || cfg.offCards.includes(str(e0.card))) continue;
    const e = take(str(e0.id));
    if (!e) continue;
    // who they are, in the card's own words; of the card's main character one sentence (their own lines would be the whole card)
    const card = readJson(fsx, "characters/" + str(e0.card) + "/card.json", null);
    const main = isObj(card) && str(card.name).toLowerCase() === str(e.name).toLowerCase();
    const user = index.byId.get("user");
    const about = isObj(card) && !main && /^[\w-]+$/.test(str(e0.card)) ? cardLines(card, [str(e.name), ...arr(e.aliases).map((a) => str(isObj(a) ? a.text : a))], { user: user ? str(user.name) : "", char: str(card.name) }, ABOUT_MAX) : main ? cardAbout(card, { char: str(card.name), user: user ? str(user.name) : "" }) : "";
    const life = lifeOf(str(e.id));
    absent.push({ id: str(e.id), name: str(e.name), about, ...life, goal: life.goal || (main ? cardGoal(card) : "") });
  }
  const places = [...index.byId.values()].filter((e) => e.kind === "place" && !str(e.merged)).map((e) => ({ id: str(e.id), name: str(e.name) }));
  // the hour, the language and the end of the scene: what the pass must fit
  const at = msgs.findIndex((m) => keyOf(m) === due.to);
  const told = msgs.slice(0, at < 0 ? msgs.length : at + 1).filter((m) => str(m.text) && (m.role === "char" || m.role === "user"));
  const prose = told.filter((m) => m.role === "char").slice(-3).map((m) => tailWords(m.text, 1500)).join(" ");
  const lit = readJson(fsx, "litopys/chats/" + chatId + ".json", null);
  const chapter = arr(isObj(lit) ? lit.chapters : []).filter((c) => isObj(c) && str(c.text)).slice(-1)[0];
  const input = {
    k: cfg.k,
    clock: isObj(last.clock) ? last.clock : null,
    language: storyLanguage(prose),
    before: chapter ? str(chapter.text) : "",
    lines: told.slice(-SCENE_LINES).map((m) => ({ name: str(m.name), text: tailWords(m.text, SCENE_LINE_MAX) })),
    scene: { place: isObj(last.clock) ? str(last.clock.place) : "", label: isObj(last.scene) ? str(last.scene.label) : "", present: presentNames },
    threads: arr(last.threads).filter((t) => isObj(t) && t.status === "open" && str(t.text)).sort((a, b) => (a.kind === "main" ? 0 : 1) - (b.kind === "main" ? 0 : 1)).map((t) => str(t.text)),
    span: due.spanMinutes || 0,
    fronts: fronts.map((x) => ({ id: str(x.id), name: str(x.name), goal: str(x.goal), clock: x.clock, size: x.size })),
    npcs: npcs.slice(0, 12),
    absent: absent.slice(0, 10),
    places: places.slice(0, 12),
    recent: state.events.filter((e) => e.status === "active").slice(-6).map((e) => e.what),
    open: openEvents(state.events, (id) => {
      const e = index.resolve(id);
      return !!e && !present.has(str(e.id)) && !index.isPlayer(id);
    }),
  };
  // S3: the Litopys facts a rumour may be about (read only) and who may pass one to whom
  const stands = standing(state.events, index, snaps, msgs, personIds);
  const circles = cfg.rumours && cfg.rumourCircles ? circlesOf({ world, index, stands, cards: cardTags(fsx, index) }) : [];
  const facts = factCandidates(isObj(lit) ? lit.facts : [], index, circles);
  const active = state.events.filter((e) => e.status === "active");
  // people seen at the same place (an event's place id, or its words) are tied too: on a real bench that doubled who could tell anyone
  const byPlace = new Map();
  for (const e of active) {
    const w = str(e.where).toLowerCase();
    if (w) byPlace.set(w, [...(byPlace.get(w) || []), ...e.who, ...e.witnesses]);
  }
  // people who stand at one place now, and those with a relation on the Dashboard, talk to each other too
  const together = new Map();
  for (const [id, w] of stands) together.set(w.id, [...(together.get(w.id) || []), id]);
  const idOfName = (n) => [...byPerson({ [str(n)]: 1 }, index, personIds).keys()][0] || "";
  const related = arr(last.edges).filter(isObj).map((e) => [idOfName(e.from), idOfName(e.to)]).filter(([a, b]) => a && b);
  const ties = tiesOf([...active.map((e) => [...e.who, ...e.witnesses]), ...byPlace.values(), ...together.values(), ...related, ...circles.filter((c) => c.kind === "group").map((c) => c.people), ...facts.map((x) => x.knowers)].map((g) => g.filter((id) => !index.isPlayer(id))));
  // #564: how close two people stand (the Dashboard's edges) and how talkative a card's person is (their soul)
  const edgeOf = new Map();
  for (const e of arr(last.edges).filter(isObj)) {
    const a = idOfName(e.from);
    const b = idOfName(e.to);
    if (a && b) edgeOf.set(a + "\n" + b, e);
  }
  const talky = talkOfCards(fsx, index);
  const tie = (a, b) => tieFactor(edgeOf.get(a + "\n" + b));
  const talk = (who) => talky.get(who) ?? 1;
  return { input, doubles: doubles.slice(0, 6), ctx: { index, present, script: scriptOf(prose), fronts: fronts.map((x) => str(x.id)), open: input.open }, people: npcs.length + absent.length, movers: [...input.npcs, ...input.absent].filter((p) => p.plan), pairs: meetPairs([...input.npcs, ...input.absent].map((p) => p.id), standing(state.events, index, snaps, msgs, personIds), state.events), facts, ties, tie, talk, circles, scenePlace: placeIdOf(index, isObj(last.clock) ? last.clock.place : "") };
}

/** The registry id of a place by its words, "" when no place goes by them. */
const placeIdOf = (index, words) => {
  const hit = str(words) ? resolveName(index.reg, str(words), "place") : null;
  return hit && hit.id ? str(hit.id) : "";
};

/** The tags of the chat's cards with the people each card brought: a tag "group: <name>" puts them in that group. */
/** Registry id -> how talkative (talkFactor) for the people of a card that has a soul for them (`extensions.molfar_soul.characters`, by name). */
function talkOfCards(fsx, index) {
  const out = new Map();
  for (const e of index.byId.values()) {
    if (e.kind !== "person" || e.src !== "card" || str(e.merged) || !/^[\w-]+$/.test(str(e.card))) continue;
    const c = readJson(fsx, "characters/" + str(e.card) + "/card.json", null);
    const souls = isObj(c) && isObj(c.extensions) && isObj(c.extensions.molfar_soul) && isObj(c.extensions.molfar_soul.characters) ? c.extensions.molfar_soul.characters : {};
    const name = str(e.name).toLowerCase();
    const soul = Object.entries(souls).find(([n]) => str(n).toLowerCase() === name)?.[1];
    const v = isObj(soul) && isObj(soul.spectra) ? soul.spectra.introvert_extrovert : undefined;
    if (v !== undefined) out.set(str(e.id), talkFactor(v));
  }
  return out;
}

function cardTags(fsx, index) {
  const by = new Map();
  for (const e of index.byId.values()) if (e.kind === "person" && e.src === "card" && !str(e.merged) && /^[\w-]+$/.test(str(e.card))) by.set(str(e.card), [...(by.get(str(e.card)) || []), str(e.id)]);
  return [...by].map(([card, ids]) => {
    const c = readJson(fsx, "characters/" + card + "/card.json", null);
    return { ids, tags: arr(isObj(c) ? c.tags : []) };
  }).filter((c) => c.tags.length);
}

const nameIn = (index) => (id) => {
  const e = id ? index.resolve(id) : null;
  return e && str(e.name) ? str(e.name) : str(id);
};

const requestFor = (input, model, maxTokens) => {
  const p = buildPrompt(input);
  // NEVER set a reasoning field: the pass is a small structured answer
  return { ...(model ? { model } : {}), systemPrompt: p.system, messages: [{ role: "user", content: p.user }], presetParams: { temperature: 0.7, max_tokens: maxTokens } };
};

/** Takes back what a swipe or a delete removed. M2a will retire the events' Litopys facts first; until then there are none. */
function settle(fsx, state, msgs) {
  const lineKeys = new Set(arr(msgs).map(keyOf));
  const rr = reconcileRumours(state.rumours, lineKeys);
  if (rr.changed) state = { ...state, rumours: rr.rumours };
  const r = reconcile(state, msgs);
  // a log line of a pass whose reply is gone stays (it says what happened) but is marked, so it does not contradict the events
  const line = new Set(arr(msgs).map(keyOf));
  const removed = r.state.removed.filter((x) => line.has(str(x.event.afterKey)));
  const dash = r.state.offers.length ? readJson(fsx, "dashboard/state/" + state.chatId + ".json", null) : null;
  const st = settleOffers(removed.length === r.state.removed.length ? r.state : { ...r.state, removed }, arr(msgs), isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {}, { now: Date.now() });
  const marked = r.state.log.map((l) => (l.to && !l.undone && !line.has(l.to) ? { ...l, undone: true } : l));
  const logChanged = marked.some((l, i) => l !== r.state.log[i]);
  if (!r.undone.length && !logChanged && !rr.changed && st === r.state && r.state.cursor === state.cursor && r.state.passes.length === state.passes.length) return state;
  const next = { ...dropUndone(st, r.undone.map((e) => e.id)), log: marked };
  saveState(fsx, next);
  // M4: an undone item leaves the feed too
  try {
    writeFeed(fsx);
  } catch {}
  return next;
}

const dueFor = (state, cfg, chat, fsx, chatId, force) => {
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const snaps = isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {};
  const d = dueReason({ state, cfg: force ? { ...cfg, minReplies: 1 } : cfg, msgs: chat.msgs, snaps });
  return force && !d.due && (d.reason === "quiet" || d.reason === "soon") ? { ...d, due: true, reason: "manual" } : d;
};

const thinkingOnly = (r) => !r.error && !str(r.text) && !!str(r.reasoning);
const isRateLimit = (r) => /429|rate.?limit|too many requests/i.test(String((r && r.error) || ""));
const usageOf = (r) => (isObj(r.usage) ? { input: Number(r.usage.input) || 0, output: Number(r.usage.output) || 0, cost: r.usage.priced === false ? 0 : Number(r.usage.costTotal) || 0 } : null);

function runRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const chatId = String(b.chatId || "");
  if (!ID.test(chatId)) return ok({ ok: false, error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ ok: false, reason: "no-chat" }, 404);
  const cfg = readConfig(fsx);
  const now = Date.now();
  const state = settle(fsx, loadState(fsx, chatId), chat.msgs);
  const res = host.llm && isObj(host.llm.results) ? host.llm.results : {};
  const r = res.meanwhile_retry || res.meanwhile;
  const stash = isObj(req.stash) ? req.stash : {};
  if (!r) {
    if (!cfg.enabled) return ok({ ok: false, reason: "off" });
    if (b.force !== true && state.lastFailAt && now - state.lastFailAt < COOLDOWN_MS) return ok({ ok: false, reason: "cooldown" });
    const due = dueFor(state, cfg, chat, fsx, chatId, b.force === true);
    if (!due.due) return ok({ ok: false, reason: due.reason });
    const g = gatherInput(fsx, chatId, state, cfg, due, chat.msgs);
    if (!g.people) return ok({ ok: false, reason: "nobody" });
    const pick = modelFor(fsx, cfg, chat.meta);
    if (!pick.model) return ok({ ok: false, reason: "no-model" });
    // S3: the code rolls the rumours first; the model only writes the words a roll asked for
    const plan = planRumours({ rumours: state.rumours, events: state.events, facts: g.facts, ties: g.ties, tie: g.tie, talk: g.talk, present: g.ctx.present, on: cfg.rumours, circles: g.circles, scenePlace: g.scenePlace, random: typeof host.random === "function" ? host.random : undefined });
    // #675: one step of one absent person's own plan, rolled here too
    const lastPlan = state.log.slice().reverse().find((l) => isObj(l.plan) && !l.undone);
    const own = cfg.plans ? rollPlan({ people: g.movers, last: lastPlan ? str(lastPlan.plan.who) : "", ...(typeof host.random === "function" ? { random: host.random } : {}) }) : null;
    // two absent people at one place; a pass that writes one event leaves it to the plan
    const meet = cfg.meetings && (cfg.k > 1 || !planTask(own)) ? rollMeeting(g.pairs, typeof host.random === "function" ? host.random : undefined) : null;
    const input = { ...g.input, rumourTasks: rumourTasks(plan, nameIn(g.ctx.index)), planTask: planTask(own), meetTask: meetTask(meet, nameIn(g.ctx.index)) };
    host.llm.request("meanwhile", requestFor(input, pick.model, MAX_TOKENS));
    return { __llmPending: true, stash: { due, model: pick.model, started: now, retry: false, plan, own, meet } };
  }
  // the answer: the pass is pinned to the message it was started at
  const due = isObj(stash.due) ? stash.due : null;
  if (!due || !due.to) return ok({ ok: false, reason: "error", message: "the pass lost its start" });
  const g = gatherInput(fsx, chatId, state, cfg, due, chat.msgs);
  const own = isObj(stash.own) ? stash.own : null;
  const meet = isObj(stash.meet) ? stash.meet : null;
  const plan = isObj(stash.plan) ? { hops: arr(stash.plan.hops), tells: arr(stash.plan.tells), joins: arr(stash.plan.joins), birth: isObj(stash.plan.birth) ? stash.plan.birth : null, fades: arr(stash.plan.fades), rolls: arr(stash.plan.rolls) } : { hops: [], tells: [], joins: [], birth: null, fades: [], rolls: [] };
  const retry = stash.retry === true;
  const again = (maxTokens) => {
    host.llm.request("meanwhile_retry", requestFor({ ...g.input, rumourTasks: rumourTasks(plan, nameIn(g.ctx.index)), planTask: planTask(own), meetTask: meetTask(meet, nameIn(g.ctx.index)) }, stash.model, maxTokens));
    return { __llmPending: true, stash: { ...stash, retry: true } };
  };
  if (!retry && r.error && isRateLimit(r)) return again(MAX_TOKENS);
  if (!retry && !r.error && !str(r.text)) return again(thinkingOnly(r) ? RETRY_TOKENS : MAX_TOKENS);
  const usage = usageOf(r);
  const started = Number(stash.started) || now;
  const base = { at: now, reason: due.reason, from: due.from, to: due.to, model: str(r.model) && r.model !== "error" ? str(r.model) : stash.model, ms: Math.round(Number(r.genTimeMs) || now - started), ...(usage ? { usage } : {}), ...(retry ? { retried: true } : {}) };
  const count = (st) => ({ ...st, usage: { input: st.usage.input + (usage ? usage.input : 0), output: st.usage.output + (usage ? usage.output : 0), cost: st.usage.cost + (usage ? usage.cost : 0), runs: st.usage.runs + 1 } });
  const fail = (reason, message) => {
    const st = count({ ...state, lastFailAt: now, log: [...state.log, { ...base, offered: 0, kept: 0, dropped: [], error: reason + ": " + message }].slice(-LOG_KEEP) });
    saveState(fsx, st);
    return ok({ ok: false, reason, message });
  };
  if (r.error) return fail("error", String(r.error).split("\n")[0].slice(0, 300));
  if (!str(r.text)) return fail("empty", thinkingOnly(r) ? "the model spent its whole limit thinking" : "the model returned nothing");
  const raw = parseEvents(r.text);
  // a model that thinks before it answers can run out in the middle of the JSON: ask once more with the larger limit
  if (!raw && !retry && (str(r.reasoning) || str(r.text).includes("{"))) return again(RETRY_TOKENS);
  if (!raw) return fail("bad-reply", "no events list in the answer");
  const built = buildEvents(raw, { ...g.ctx, applies: cfg.effects, plan: own && own.outcome !== "wait" ? own : null }, { k: cfg.k, afterKey: due.to, next: state.next, now, earlier: state.events.filter((e) => e.status === "active") });
  let st = recordPass(state, { events: built.events, next: built.next, key: due.to, at: now, reason: due.reason });
  // S3: the rumours the rolls asked for, with the texts the model wrote (a missing text leaves that step out)
  const rum = applyRumours(st, plan, rumourTexts(parseRumours(r.text)), { key: due.to, at: now, drifted: rumourDrift(g.ctx.index) });
  st = { ...st, rumours: rum.rumours, nextRumour: rum.nextRumour };
  const rumLog = plan.rolls.length ? { rolls: plan.rolls.slice(0, 20), ...(rum.born ? { born: rum.born.id } : {}), ...(rum.hops ? { hops: rum.hops } : {}), ...(rum.notes.length ? { notes: rum.notes.slice(0, 6) } : {}) } : null;
  const carried = built.events.find((e) => e.plan);
  const ownLog = own ? { who: own.who, got: own.got, need: PLAN_DONE, outcome: own.outcome, text: own.text, ...(own.outcome === "wait" ? {} : { event: carried ? carried.id : "" }) } : null;
  const metIn = meet && meet.met ? built.events.find((e) => e.who.includes(meet.a) && e.who.includes(meet.b)) : null;
  const meetLog = meet ? { a: meet.a, b: meet.b, place: meet.place, got: meet.got, need: MEET, met: meet.met, ...(metIn ? { event: metIn.id } : {}) } : null;
  st = count({ ...st, lastFailAt: 0, log: [...st.log, { ...base, offered: raw.length, kept: built.events.length, dropped: built.dropped.map((d) => d.reason).slice(0, 10), ...(g.doubles.length ? { doubles: g.doubles } : {}), events: built.events.map((e) => ({ id: e.id, who: e.who, visibility: e.visibility })), ...(rumLog ? { rumours: rumLog } : {}), ...(ownLog ? { plan: ownLog } : {}), ...(meetLog ? { meet: meetLog } : {}) }].slice(-LOG_KEEP) });
  saveState(fsx, st);
  // M4: the feed Social may read
  try {
    writeFeed(fsx);
  } catch {}
  return ok({ ok: true, kept: built.events.length, offered: raw.length, dropped: built.dropped.length, events: built.events.map((e) => spoilerView(e, cfg.spoilers, g.ctx.index)) });
}

function stateRoute(req, host) {
  const fsx = host.fs;
  const chatId = String((req.query && req.query.chatId) || "");
  if (!ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 404);
  const cfg = readConfig(fsx);
  const state = settle(fsx, loadState(fsx, chatId), chat.msgs);
  const index = registryOf(fsx, chatId);
  const nameOf = (id) => {
    const e = index.resolve(id);
    return e && str(e.name) ? str(e.name) : id;
  };
  const due = dueFor(state, cfg, chat, fsx, chatId, false);
  // a dropped reason names registry ids ("p3 is in the scene"): say the names
  const named = (text) => String(text).replace(/\b[plo]\d{1,6}\b/g, (id) => nameOf(id));
  // a rumour roll names a person by id: the name, and under "Nothing" no names at all
  const rollsOf = (x) => (isObj(x) ? { ...x, rolls: arr(x.rolls).map((o) => (cfg.spoilers === "none" ? { kind: o.kind, need: o.need, got: o.got, hit: o.hit } : { ...o, ...(o.who ? { who: nameOf(o.who) } : {}) })), notes: arr(x.notes).map(named) } : undefined);
  // whose plan moved and how it went; under Nothing no name, the plan's words only under Everything
  const planOf = (p) => ({ got: p.got, need: p.need, outcome: p.outcome, written: p.outcome === "wait" || !!p.event, ...(cfg.spoilers === "none" ? {} : { who: nameOf(p.who) }), ...(cfg.spoilers === "all" ? { text: p.text } : {}) });
  const meetOf = (m) => ({ got: m.got, need: m.need, met: m.met === true, written: !m.met || !!m.event, ...(cfg.spoilers === "none" ? {} : { a: nameOf(m.a), b: nameOf(m.b), place: nameOf(m.place) }) });
  const log = state.log.slice().reverse().map((l) => ({ ...l, dropped: arr(l.dropped).map(named), ...(arr(l.doubles).length ? { doubles: l.doubles.map(nameOf), doubleIds: l.doubles } : {}), events: arr(l.events).map((e) => (cfg.spoilers === "none" ? { id: e.id, visibility: e.visibility } : { ...e, who: arr(e.who).map(nameOf) })), ...(l.rumours ? { rumours: rollsOf(l.rumours) } : {}), ...(isObj(l.plan) ? { plan: planOf(l.plan) } : {}), ...(isObj(l.meet) ? { meet: meetOf(l.meet) } : {}) }));
  // #675: what each event changed, and whether it was counted yet; only under Everything
  const world = readJson(fsx, "world/state/" + chatId + ".json", null);
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const snaps = isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {};
  const newest = chat.msgs.map(keyOf).reverse().find((k) => isObj(snaps[k]));
  const seen = { world: Number(isObj(world) && world.mwSeen) || 0, dash: Number(newest && snaps[newest].mwSeen) || 0 };
  const frontNames = new Map(arr(isObj(world) ? world.fronts : []).filter(isObj).map((f) => [str(f.id), str(f.name)]));
  const dashCfg = readJson(fsx, "dashboard/config.json", null);
  // the queue: what the next reply would carry, and where every piece of news stands
  const sc = newsScene(fsx, chatId, chat.msgs, { group: !!chat.meta.groupId });
  const coming = boardOff(chat.meta) ? { hold: "part" } : cfg.enabled && (state.events.length || state.rumours.length) ? pickNews(state, sc, cfg) : { hold: "nothing" };
  const about = (x) => unique(arr(x).filter((id) => !index.isPlayer(id)).map(nameOf));
  const itemOf = (x) => ({ ref: x.ref, kind: x.kind, way: x.way, ...(cfg.spoilers === "none" ? {} : { by: x.by ? nameOf(x.by) : "", about: about(x.about).slice(0, 3) }), ...(cfg.spoilers === "all" ? { text: x.text } : {}) });
  const comingView = { ...(coming.item ? { item: itemOf(coming.item) } : {}), ...Object.fromEntries(["hold", "why", "try", "got", "need", "left", "scene", "waiting"].filter((k) => coming[k] !== undefined).map((k) => [k, coming[k]])) };
  const told = new Map(state.offers.filter((o) => o.result === "told").flatMap((o) => [o.ref, ...o.with].map((ref) => [ref, o])));
  const newsOfItem = (x) => ({ news: newsStatus(state, x, { coming, cfg, msgs: chat.msgs }), ...(state.marks[x.id] ? { mark: state.marks[x.id] } : {}), ...(told.has(x.id) ? { told: { way: told.get(x.id).way, by: told.get(x.id).by ? nameOf(told.get(x.id).by) : "" } } : x.toldUser ? { told: { way: "letter", by: "" } } : {}) });
  const activeEvents = state.events.filter((e) => e.status === "active");
  const stepOf = (e) => (str(e.continues) || activeEvents.some((x) => x.continues === e.id) ? { step: chainOf(activeEvents, e).length, steps: STAGES } : {});
  // who is where, as far as an event or an earlier scene left them; nobody of the scene, nothing under "Nothing"
  const where = cfg.spoilers === "none" ? [] : [...standing(state.events, index, snaps, chat.msgs, isObj(dash) ? dash.personIds : null)].filter(([id]) => !sc.present.has(id) && !index.isPlayer(id)).slice(0, 8).map(([id, w]) => ({ who: nameOf(id), place: nameOf(w.id) }));
  const newsLog = state.newsLog.slice().reverse().map((l) => {
    const e = [...state.events, ...state.removed.map((x) => x.event)].find((x) => x.id === l.ref);
    const r = e ? null : state.rumours.find((x) => x.id === l.ref);
    return { at: l.at, kind: l.kind, ref: l.ref, ...(l.way ? { way: l.way } : {}), ...(l.why ? { why: l.why } : {}), ...(l.try ? { try: l.try } : {}), ...(l.need ? { got: l.got, need: l.need } : {}), ...(cfg.spoilers === "none" ? {} : { by: l.by ? nameOf(l.by) : "", about: about(e ? e.who : r ? [r.subject] : []) }) };
  });
  return ok({
    config: cfg,
    coming: comingView,
    // the mark under a reply that told a piece of news; the player has read it, so the words are no spoiler
    marks: cfg.enabled ? state.offers.filter((o) => o.result === "told" && o.reply).map((o) => ({ key: o.reply, ref: o.ref, kind: o.kind, way: o.way, by: o.by ? nameOf(o.by) : "", text: o.text, when: str(o.when), where: str(o.where) })) : [],
    where,
    newsLog,
    removed: state.removed.map((x) => ({ id: x.event.id, ...(cfg.spoilers === "none" ? {} : { who: about(x.event.who) }) })),
    model: modelFor(fsx, cfg, chat.meta),
    due: { due: due.due, reason: due.reason, replies: due.replies || 0, spanMinutes: due.spanMinutes || 0 },
    events: state.events.filter((e) => e.status === "active").reverse().map((e) => ({ ...spoilerView(e, cfg.spoilers, index), ...newsOfItem(e), ...stepOf(e), ...(cfg.spoilers === "all" ? { effects: effectsView(e, nameOf, seen, frontNames) } : {}) })),
    // the Dashboard keeps the plans; with its Own plans off there is nothing to move
    ownPlans: isObj(dashCfg) && isObj(dashCfg.agenda) && dashCfg.agenda.on === true,
    // the Dashboard keeps the agreements: how many wait, for the line under the switch
    agreements: newest ? arr(snaps[newest].agreements).filter((a) => isObj(a) && a.status === "open").length : 0,
    // how many groups and places a rumour can go round here, for the line under the switch
    ...(cfg.rumours && cfg.rumourCircles ? { circles: ((list) => ({ groups: list.filter((c) => c.kind === "group").length, places: list.filter((c) => c.kind === "place").length }))(circlesOf({ world, index, stands: standing(state.events, index, snaps, chat.msgs, isObj(dash) ? dash.personIds : null), cards: cardTags(fsx, index) })) } : {}),
    // S3: what the spoiler setting allows (Nothing: none), active first, newest first
    rumours: cfg.spoilers === "none" ? [] : state.rumours.slice().reverse().sort((a, b) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1)).map((x) => ({ ...rumourView(x, cfg.spoilers, nameOf), ...newsOfItem(x) })),
    log,
    usage: state.usage,
  });
}

/** GET /meanwhile/news: what the cards that are away could write to the player about, across the chats. */
function newsRoute(req, host) {
  const fsx = host.fs;
  const cfg = readConfig(fsx);
  if (!cfg.enabled) return ok({ news: [] });
  let files = [];
  try {
    files = fsx.list(STATE_DIR.replace(/\/$/, ""));
  } catch {}
  const news = [];
  for (const name of files) {
    const chatId = name.endsWith(".json") ? name.slice(0, -5) : "";
    if (!ID.test(chatId)) continue;
    const state = loadState(fsx, chatId);
    if (!state.events.length && !state.rumours.length) continue;
    const index = registryOf(fsx, chatId);
    const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
    const snaps = isObj(dash) && isObj(dash.snapshots) ? Object.values(dash.snapshots).filter(isObj) : [];
    const last = snaps.length ? snaps[snaps.length - 1] : {};
    const present = presentIds(index, arr(last.present).map(str), isObj(dash) ? dash.personIds : null);
    for (const n of newsOf(state, index, present)) news.push({ chatId, ...n });
  }
  const seen = new Set();
  return ok({ news: news.sort((a, b) => b.at - a.at).filter((x) => !seen.has(x.characterId) && seen.add(x.characterId)).slice(0, NEWS_MAX) });
}

/** POST /meanwhile/told {chatId, ref, letterId, by?}: a letter told the player this event or rumour. */
function toldRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  const ref = str(b.ref);
  const letterId = str(b.letterId);
  if (!ID.test(chatId) || !/^[mr]\d{1,6}$/.test(ref) || !ID.test(letterId)) return ok({ error: "chatId, ref and letterId required" }, 400);
  const next = markTold(loadState(fsx, chatId), ref, letterId, b.by);
  if (!next) return ok({ ok: false, reason: "gone" });
  saveState(fsx, next);
  return ok({ ok: true });
}

function configRoute(req, host) {
  const fsx = host.fs;
  if (req.method === "GET") {
    const cfg = readConfig(fsx);
    return ok({ config: cfg, model: modelFor(fsx, cfg, null) });
  }
  const next = cleanConfig({ ...readConfig(fsx), ...(isObj(req.body) ? req.body : {}) });
  fsx.write(CONFIG_FILE, JSON.stringify({ v: 1, ...next }, null, 2));
  // M4: switching Meanwhile off empties the feed; on fills it again
  try {
    writeFeed(fsx);
  } catch {}
  return ok({ config: next, model: modelFor(fsx, next, null) });
}

export function handleRoute(req, host) {
  const path = String((req && req.path) || "").split("?")[0];
  if (path !== "/meanwhile" && !path.startsWith("/meanwhile/")) return null;
  if (path === "/meanwhile/state" && req.method === "GET") return stateRoute(req, host);
  if (path === "/meanwhile/config" && (req.method === "GET" || req.method === "PUT")) return configRoute(req, host);
  if (path === "/meanwhile/run" && req.method === "POST") return runRoute(req, host);
  if (path === "/meanwhile/news" && req.method === "GET") return newsRoute(req, host);
  if (path === "/meanwhile/told" && req.method === "POST") return toldRoute(req, host);
  if (path === "/meanwhile/act" && req.method === "POST") return actRoute(req, host);
  return ok({ error: "not found" }, 404);
}
