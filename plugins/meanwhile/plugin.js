/**
 * Meanwhile (#449, M1a): people who are not in the scene act, and what they did becomes knowledge.
 *
 * This file is the PURE part, written first so the rules are tested before any model is called: what an event may be
 * (`cleanEvent`, `buildEvents`), when a pass is due (`dueReason`), how a swipe or a delete takes events back (`reconcile`),
 * what the model is asked (`buildPrompt`), how its answer is read (`parseEvents`), what Litopys is told (`factDraft`) and what
 * the panel may show (`spoilerView`). M1b adds the routes at the end of the file: a pass reads the chat, asks the model once (a
 * retry for an empty or rate-limited answer), keeps what passes the rules and writes a log; nothing reaches Litopys yet (M2a).
 *
 * The rules (owner, 2026-11-11 and 2026-11-18; decisions in .fork/handoff/meanwhile-449/DESIGN.md of the engine repo):
 *  - an event is `{ id, who[], what, where, when, witnesses[], visibility, effects[] }`; who and witnesses are registry ids of
 *    people, never the player's character ("user"), never anyone in the scene; effects come from a closed list;
 *  - a failed event is dropped whole, never repaired;
 *  - an event is tied to the message key (`id#swipe`) of the reply after which it happened; a swipe or delete takes it back;
 *  - the player's character never knows an event: `factDraft` names only the people it happened to or who saw it.
 *
 * Routes (under /v1/apps/roleplay/):
 *  GET  /meanwhile/state?chatId=      {config, model, due, events (as the spoiler setting allows), log, usage}
 *  PUT  /meanwhile/config {enabled?, model?, k?, clockHours?, minReplies?, spoilers?, offCards?}
 *  POST /meanwhile/run {chatId, force?}   one pass if due (force: now). {ok, kept, dropped, events} | {ok:false, reason}
 *       reason: off | combat | no-dashboard | few | quiet | cooldown | nobody | no-model | no-chat | busy | empty | bad-reply | error
 *
 * Files (fs root = the app's data/):
 *  meanwhile/config.json              what differs from DEFAULT_CONFIG
 *  meanwhile/state/<chatId>.json      { v: 1, chatId, cursor: "<message key of the last pass>", next: <number of the next event id>,
 *    passes: [{ key, at, reason, ids }], events: [{ id, who, what, where, whereName, when, witnesses, visibility, effects, afterKey, at,
 *    status: "active" | "undone" }], log: [{ at, reason, from, to, model, ms, offered, kept, dropped: [text], events: [{ id, who, visibility }], usage?, retried?, error? }],
 *    usage: { input, output, cost, runs }, lastFailAt }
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

export const DEFAULT_CONFIG = { enabled: false, model: "", k: 3, clockHours: 6, minReplies: 2, spoilers: "hints", offCards: [], rumours: true, effects: true, plans: true, meetings: true, agreements: true };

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
    // #675: what an event changes is counted (fronts, relations, records), and one person's own plan may move a step a pass
    effects: r.effects !== false,
    plans: r.plans !== false,
    // two absent people at one place may meet; agreements with a date are noticed and told by the Dashboard, the switch lives here
    meetings: r.meetings !== false,
    agreements: r.agreements !== false,
  };
}

export function emptyState(chatId) {
  return { v: 1, chatId, cursor: "", next: 1, passes: [], events: [], log: [], usage: { input: 0, output: 0, cost: 0, runs: 0 }, lastFailAt: 0, rumours: [], nextRumour: 1 };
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
  };
}

// ---------- the registry, read as the file keeps it ----------

/**
 * The registry's entities by id, merged ones followed to their target. `entities` is the `entities` array of
 * registry/<chatId>.json: [{ id, kind: person | thing | place, name, aliases: [{ text }], merged? }].
 * Names are matched by plain lower case and, in `presentIds`, through the Dashboard's `personIds` (name -> registry id), which has
 * already resolved a transliterated or one-letter-off spelling; a name the Dashboard never resolved is matched by plain lower case only.
 */
export function registryIndex(entities) {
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
  return { byId, resolve, byName };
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

const bad = (reason) => ({ ok: false, reason });

/** `ctx`: { index (registryIndex), present (Set of ids from presentIds), fronts (array of front ids) }. */
function personRef(ctx, v, what) {
  const id = str(v);
  if (!PERSON_ID.test(id) && id !== "user") return bad(what + ": " + (id || "empty") + " is not a person id");
  if (id === "user") return bad(what + ": the player's character never takes part");
  const e = ctx.index.resolve(id);
  if (!e) return bad(what + ": unknown id " + id);
  if (e.kind !== "person") return bad(what + ": " + id + " is not a person");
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
  return { ok: true, event: { who: who.ids, what, where, whereName, when: cut(str(raw.when), WHEN_MAX), witnesses: witnesses.ids, visibility: raw.visibility, effects } };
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
    events.push({ id: "m" + n++, ...r.event, ...plan, ...(ctx.applies ? { applies: true } : {}), afterKey: str(afterKey), at: now, status: "active" });
  });
  return { events, dropped, next: n };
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
 * moved by `clockHours`. Not due is `{ due: false, reason }`.
 */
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
  "- Use only the ids given. `who` are the people the event happens to (1 to 4), also the one it is done to (the patient being treated, the person taken somewhere); `witnesses` are other people who saw or heard it (0 to 4).",
  "- Nobody who is in the scene may appear, and never the player's character.",
  "- Move people on. The time that passed is real: someone who was left in a bad moment has since been treated, moved, questioned, or has done something about it; show where they have got to and what it changed. Never replay the moment they were left in.",
  "- Prefer events that touch an open thread, a front or a person's `now` line, in a way the scene's people could learn of later. A person with nothing to do stays out: an empty list is a good answer.",
  "- Do not decide what the player's character does or feels. Do not resolve a front's goal; it may only move closer.",
  "- `what` is one or two sentences (12 to 280 characters) in the language the story is told in; so are `where` (a place id from the list, or a few words) and `when` (a few words, or empty).",
  "- `visibility`: secret (only who and witnesses ever learn it), local (people nearby will hear of it), public (the whole place will).",
  "- `effects` (at most 3, usually none) are proposals from this list only: {\"type\":\"front_clock\",\"front\":\"f1\"}, {\"type\":\"relation\",\"a\":\"p1\",\"b\":\"p2\",\"change\":\"closer|cooler|break\"}, {\"type\":\"npc_moved\",\"who\":\"p1\",\"to\":\"l1\"}, {\"type\":\"injury_healed\",\"who\":\"p1\"}, {\"type\":\"mood\",\"who\":\"p1\",\"mood\":\"shaken, on edge\"} (how an event that touches a person leaves them, 1 to 5 words in English). A person in an effect must be in who or witnesses.",
  "- Do not repeat the recent events, not even reworded: an event is a step beyond them (a decision, a move, a meeting, a message), never the same moment again. If nothing fits, answer with an empty list.",
  "Answer with one JSON object and nothing else: {\"events\":[{\"who\":[\"p1\"],\"what\":\"...\",\"where\":\"l1\",\"when\":\"...\",\"witnesses\":[],\"visibility\":\"secret\",\"effects\":[]}]}",
].join("\n");

const line = (id, name, extra, max = 160) => "- " + id + " " + cut(str(name), 60) + (extra ? ": " + cut(str(extra), max) : "");
const firstSentence = (t) => (/^.{12,}?[.!?…](?=\s|$)/u.exec(str(t)) || [str(t)])[0];
const NOW_MAX = 200;
const ABOUT_MAX = 140;
const GOAL_MAX = 200;
const TIES_MAX = 3;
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
  out.push("Time that passed: " + spanWords(input.span || 0) + ".");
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
  // S3: the rumour texts the code's rolls asked for (rumourTasks), "" when none
  if (str(input.rumourTasks)) out.push(String(input.rumourTasks));
  // #675: the step of somebody's own plan the roll asked for (planTask), "" when none
  if (str(input.planTask)) out.push(String(input.planTask));
  // #675: two people the roll lets meet (meetTask), "" when none
  if (str(input.meetTask)) out.push(String(input.meetTask));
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
  if (mode === "hints") return hint;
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
export const CARRIERS_MAX = 12;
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
const RUMOUR_TEXT_MIN = 12;
const RUMOUR_TEXT_MAX = 200;
const RUMOUR_ID = /^r\d{1,6}$/;
const ABOUT_ID = /^[mf]\d{1,6}$/;
const TRUTH_SET = ["true", "twisted", "false"];

/** One stored rumour made safe, or null. */
export function cleanRumour(raw) {
  if (!isObj(raw) || !RUMOUR_ID.test(str(raw.id)) || !ABOUT_ID.test(str(raw.about))) return null;
  const carriers = arr(raw.carriers)
    .filter((c) => isObj(c) && str(c.who) && str(c.text))
    .map((c) => ({ who: str(c.who), from: str(c.from), text: cut(str(c.text), RUMOUR_TEXT_MAX), truth: TRUTH_SET.includes(c.truth) ? c.truth : "true", key: str(c.key), at: Number(c.at) || 0 }))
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
    quiet: num(raw.quiet, 0, 1000, 0),
    status: raw.status === "faded" ? "faded" : "active",
    // M3: a letter told the player; `by` is the carrier who wrote it
    ...(isObj(raw.toldUser) && str(raw.toldUser.letter) ? { toldUser: { letter: str(raw.toldUser.letter), by: str(raw.toldUser.by) } } : {}),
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
 * `facts` is the chat record's `facts`; names go through `index` (registry). Returns [{ id, text, knowers: [ids], visibility, subject }].
 */
export function factCandidates(facts, index) {
  const out = [];
  for (const f of arr(facts)) {
    if (!isObj(f) || f.status !== "active" || !/^f\d{1,6}$/.test(str(f.id)) || !str(f.text) || f.type === "belief" || f.origin === "meanwhile") continue;
    if (!Array.isArray(f.knownBy) || !f.knownBy.length) continue;
    const knowers = unique(f.knownBy.map((n) => index.byName(str(n))).filter((e) => e && e.kind === "person" && e.id !== "user").map((e) => str(e.id)));
    if (!knowers.length) continue;
    const subj = index.byName(str(f.subject));
    out.push({ id: str(f.id), text: cut(str(f.text), WHAT_MAX), knowers, visibility: f.secret === true ? "secret" : "local", subject: subj && subj.kind === "person" ? str(subj.id) : "" });
  }
  return out;
}

const roll = (random) => Math.floor((typeof random === "function" ? random() : Math.random()) * 100);
const pickOne = (list, random) => list[Math.min(list.length - 1, Math.floor((typeof random === "function" ? random() : Math.random()) * list.length))];

/**
 * What the code decides before the model is asked: which carriers pass a rumour on and whether a hop twists, whether a rumour is
 * born (about what, told by whom, how true), which rumours fade. Nothing is written; `rolls` is the log of every roll.
 * `rumours` the chat's active rumours, `events` its active events, `facts` from `factCandidates`, `ties` from `tiesOf`,
 * `present` a Set of ids in the scene. A carrier in the scene does not spread (they are busy in the story).
 */
export function planRumours({ rumours, events, facts, ties, present, random, on = true }) {
  const plan = { hops: [], birth: null, fades: [], rolls: [] };
  if (!on) return plan;
  const here = present instanceof Set ? present : new Set();
  const live = arr(rumours).filter((r) => isObj(r) && r.status === "active");
  for (const r of live) {
    const heard = new Set(r.carriers.map((c) => c.who));
    const need = SPREAD[r.visibility] ?? SPREAD.local;
    let hops = 0;
    for (const c of r.carriers) {
      if (hops >= HOPS_PER_PASS || heard.size >= CARRIERS_MAX) break;
      if (here.has(c.who)) continue;
      const got = roll(random);
      const hit = got < need;
      const can = [...(ties.get(c.who) || [])].filter((p) => !heard.has(p) && !here.has(p));
      plan.rolls.push({ kind: "spread", rumour: r.id, who: c.who, need, got, hit, ...(hit && !can.length ? { none: true } : {}) });
      if (!hit || !can.length) continue;
      const to = pickOne(can, random);
      const tg = roll(random);
      const twist = tg < TWIST;
      plan.rolls.push({ kind: "twist", rumour: r.id, who: to, need: TWIST, got: tg, hit: twist });
      plan.hops.push({ rumour: r.id, from: c.who, to, twist, text: c.text, truth: c.truth });
      heard.add(to);
      hops++;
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
      .map((c) => ({ ...c, tellers: c.knowers.filter((k) => k !== "user" && !here.has(k)) }))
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
    lines.push('- new: about ' + b.about + ' ("' + cut(b.aboutText, 160) + '"), told by ' + nameOf(b.source) + ". " + how);
  }
  for (const h of plan.hops.filter((x) => x.twist)) lines.push("- " + h.rumour + ": " + nameOf(h.from) + ' passes on "' + cut(h.text, 160) + '" to ' + nameOf(h.to) + "; write what " + nameOf(h.to) + " heard, with one detail changed.");
  if (!lines.length) return "";
  return [
    "Rumours to write (one short sentence each, 12 to 200 characters, in the story's language, as people say it: \"they say...\", \"I heard...\"):",
    ...lines,
    'Add them to your answer as "rumours":[{"id":"new","text":"..."},{"id":"r1","text":"..."}] next to "events".',
  ].join("\n");
}

/** The `rumours` texts of the answer: Map(id -> text), only texts of a fair length. */
export function rumourTexts(list) {
  const out = new Map();
  for (const x of arr(list)) {
    if (!isObj(x)) continue;
    const id = str(x.id);
    const text = str(x.text);
    if ((id === "new" || RUMOUR_ID.test(id)) && text.length >= RUMOUR_TEXT_MIN && text.length <= RUMOUR_TEXT_MAX * 2 && !out.has(id)) out.set(id, cut(text, RUMOUR_TEXT_MAX));
  }
  return out;
}

/**
 * The plan and the model's texts put into the state. A hop that twists and a birth both need their text: without it they are
 * left out (and said in `notes`); a plain hop passes the teller's own version. Returns { rumours, nextRumour, notes, born, hops }.
 */
export function applyRumours(state, plan, texts, { key, at }) {
  const notes = [];
  let next = num(state.nextRumour, 1, 1e9, 1);
  const byId = new Map(arr(state.rumours).map((r) => [r.id, { ...r, carriers: [...r.carriers] }]));
  const hopped = new Set();
  let hops = 0;
  for (const h of plan.hops) {
    const r = byId.get(h.rumour);
    if (!r || r.status !== "active" || r.carriers.some((c) => c.who === h.to)) continue;
    const text = h.twist ? texts.get(h.rumour) : h.text;
    if (!text) {
      notes.push(h.rumour + ": the changed version was not written, the hop to " + h.to + " is left out");
      continue;
    }
    r.carriers.push({ who: h.to, from: h.from, text, truth: h.twist && h.truth === "true" ? "twisted" : h.truth, key, at });
    hopped.add(r.id);
    hops++;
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
    else {
      const b = plan.birth;
      born = { id: "r" + next++, about: b.about, aboutText: b.aboutText, visibility: b.visibility, subject: b.subject, source: b.source, truth: b.truth, carriers: [{ who: b.source, from: "", text, truth: b.truth, key, at }], quiet: 0, status: "active" };
      byId.set(born.id, born);
    }
  }
  return { rumours: [...byId.values()], nextRumour: next, notes, born, hops };
}

/** A swipe or delete takes back the births and hops tied to a reply that is gone; a rumour whose source went is gone. */
export function reconcileRumours(rumours, lineKeys) {
  const out = [];
  let changed = false;
  for (const r of arr(rumours)) {
    const carriers = r.carriers.filter((c) => !c.key || lineKeys.has(c.key));
    if (carriers.length !== r.carriers.length) changed = true;
    if (!carriers.length || carriers[0].who !== r.carriers[0].who) {
      changed = true;
      continue;
    }
    out.push(carriers.length === r.carriers.length ? r : { ...r, carriers });
  }
  return { rumours: out, changed };
}

/**
 * What the panel may show of a rumour: `none` nothing (the caller leaves the list out), `hints` who it is about and how many
 * heard it, `all` the source's words, the truth and each carrier with the version they heard.
 */
export function rumourView(r, mode, nameOf) {
  const base = { id: r.id, status: r.status, about: nameOf(r.subject) || "", aboutId: r.about, heard: r.carriers.length };
  if (mode === "hints") return base;
  return { ...base, text: r.carriers[0].text, truth: r.truth, source: nameOf(r.source), carriers: r.carriers.map((c) => ({ who: nameOf(c.who), from: c.from ? nameOf(c.from) : "", text: c.text, truth: c.truth })) };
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
  return registryIndex(isObj(reg) ? reg.entities : []);
};

function readChat(fsx, chatId) {
  const meta = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  if (!isObj(meta)) return null;
  // every part and the tail, in full shape (chat-store.js)
  const msgs = chatMessages(fsx, chatId, meta).filter((m) => m.id !== undefined && m.id !== null && m.id !== "");
  return { meta, msgs };
}

/** The model in force and where it comes from: this plugin's, else the World's, the Dashboard sensor's, Litopys's, the chat's, the app's. */
export function modelFor(fsx, cfg, meta) {
  const world = readJson(fsx, "world/config.json", null);
  const dash = readJson(fsx, "dashboard/config.json", null);
  const lit = readJson(fsx, "litopys/config.json", null);
  const settings = readJson(fsx, "settings.json", null);
  const list = [
    ["meanwhile", cfg.model],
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
  const take = (id) => {
    const e = index.resolve(id);
    if (!e || e.kind !== "person" || e.id === "user" || present.has(str(e.id)) || seen.has(str(e.id))) return null;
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
  const input = {
    k: cfg.k,
    scene: { place: isObj(last.clock) ? str(last.clock.place) : "", label: isObj(last.scene) ? str(last.scene.label) : "", present: presentNames },
    threads: arr(last.threads).filter((t) => isObj(t) && t.status === "open" && str(t.text)).sort((a, b) => (a.kind === "main" ? 0 : 1) - (b.kind === "main" ? 0 : 1)).map((t) => str(t.text)),
    span: due.spanMinutes || 0,
    fronts: fronts.map((x) => ({ id: str(x.id), name: str(x.name), goal: str(x.goal), clock: x.clock, size: x.size })),
    npcs: npcs.slice(0, 12),
    absent: absent.slice(0, 10),
    places: places.slice(0, 12),
    recent: state.events.filter((e) => e.status === "active").slice(-6).map((e) => e.what),
  };
  // S3: the Litopys facts a rumour may be about (read only) and who may pass one to whom
  const lit = readJson(fsx, "litopys/chats/" + chatId + ".json", null);
  const facts = factCandidates(isObj(lit) ? lit.facts : [], index);
  const active = state.events.filter((e) => e.status === "active");
  // people seen at the same place (an event's place id, or its words) are tied too: on a real bench that doubled who could tell anyone
  const byPlace = new Map();
  for (const e of active) {
    const w = str(e.where).toLowerCase();
    if (w) byPlace.set(w, [...(byPlace.get(w) || []), ...e.who, ...e.witnesses]);
  }
  const ties = tiesOf([...active.map((e) => [...e.who, ...e.witnesses]), ...byPlace.values(), ...facts.map((x) => x.knowers)]);
  return { input, ctx: { index, present, fronts: fronts.map((x) => str(x.id)) }, people: npcs.length + absent.length, movers: [...input.npcs, ...input.absent].filter((p) => p.plan), pairs: meetPairs([...input.npcs, ...input.absent].map((p) => p.id), standing(state.events, index, snaps, msgs, personIds), state.events), facts, ties };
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
  const marked = r.state.log.map((l) => (l.to && !l.undone && !line.has(l.to) ? { ...l, undone: true } : l));
  const logChanged = marked.some((l, i) => l !== r.state.log[i]);
  if (!r.undone.length && !logChanged && !rr.changed && r.state.cursor === state.cursor && r.state.passes.length === state.passes.length) return state;
  const next = { ...dropUndone(r.state, r.undone.map((e) => e.id)), log: marked };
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
  return force && !d.due && d.reason === "quiet" ? { ...d, due: true, reason: "manual" } : d;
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
    const plan = planRumours({ rumours: state.rumours, events: state.events, facts: g.facts, ties: g.ties, present: g.ctx.present, on: cfg.rumours, random: typeof host.random === "function" ? host.random : undefined });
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
  const plan = isObj(stash.plan) ? { hops: arr(stash.plan.hops), birth: isObj(stash.plan.birth) ? stash.plan.birth : null, fades: arr(stash.plan.fades), rolls: arr(stash.plan.rolls) } : { hops: [], birth: null, fades: [], rolls: [] };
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
  const rum = applyRumours(st, plan, rumourTexts(parseRumours(r.text)), { key: due.to, at: now });
  st = { ...st, rumours: rum.rumours, nextRumour: rum.nextRumour };
  const rumLog = plan.rolls.length ? { rolls: plan.rolls.slice(0, 20), ...(rum.born ? { born: rum.born.id } : {}), ...(rum.hops ? { hops: rum.hops } : {}), ...(rum.notes.length ? { notes: rum.notes.slice(0, 6) } : {}) } : null;
  const carried = built.events.find((e) => e.plan);
  const ownLog = own ? { who: own.who, got: own.got, need: PLAN_DONE, outcome: own.outcome, text: own.text, ...(own.outcome === "wait" ? {} : { event: carried ? carried.id : "" }) } : null;
  const metIn = meet && meet.met ? built.events.find((e) => e.who.includes(meet.a) && e.who.includes(meet.b)) : null;
  const meetLog = meet ? { a: meet.a, b: meet.b, place: meet.place, got: meet.got, need: MEET, met: meet.met, ...(metIn ? { event: metIn.id } : {}) } : null;
  st = count({ ...st, lastFailAt: 0, log: [...st.log, { ...base, offered: raw.length, kept: built.events.length, dropped: built.dropped.map((d) => d.reason).slice(0, 10), events: built.events.map((e) => ({ id: e.id, who: e.who, visibility: e.visibility })), ...(rumLog ? { rumours: rumLog } : {}), ...(ownLog ? { plan: ownLog } : {}), ...(meetLog ? { meet: meetLog } : {}) }].slice(-LOG_KEEP) });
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
  const log = state.log.slice().reverse().map((l) => ({ ...l, dropped: arr(l.dropped).map(named), events: arr(l.events).map((e) => (cfg.spoilers === "none" ? { id: e.id, visibility: e.visibility } : { ...e, who: arr(e.who).map(nameOf) })), ...(l.rumours ? { rumours: rollsOf(l.rumours) } : {}), ...(isObj(l.plan) ? { plan: planOf(l.plan) } : {}), ...(isObj(l.meet) ? { meet: meetOf(l.meet) } : {}) }));
  // #675: what each event changed, and whether it was counted yet; only under Everything
  const world = readJson(fsx, "world/state/" + chatId + ".json", null);
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const snaps = isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {};
  const newest = chat.msgs.map(keyOf).reverse().find((k) => isObj(snaps[k]));
  const seen = { world: Number(isObj(world) && world.mwSeen) || 0, dash: Number(newest && snaps[newest].mwSeen) || 0 };
  const frontNames = new Map(arr(isObj(world) ? world.fronts : []).filter(isObj).map((f) => [str(f.id), str(f.name)]));
  const dashCfg = readJson(fsx, "dashboard/config.json", null);
  return ok({
    config: cfg,
    model: modelFor(fsx, cfg, chat.meta),
    due: { due: due.due, reason: due.reason, replies: due.replies || 0, spanMinutes: due.spanMinutes || 0 },
    events: state.events.filter((e) => e.status === "active").reverse().map((e) => ({ ...spoilerView(e, cfg.spoilers, index), ...(cfg.spoilers === "all" ? { effects: effectsView(e, nameOf, seen, frontNames) } : {}) })),
    // the Dashboard keeps the plans; with its Own plans off there is nothing to move
    ownPlans: isObj(dashCfg) && isObj(dashCfg.agenda) && dashCfg.agenda.on === true,
    // the Dashboard keeps the agreements: how many wait, for the line under the switch
    agreements: newest ? arr(snaps[newest].agreements).filter((a) => isObj(a) && a.status === "open").length : 0,
    // S3: what the spoiler setting allows (Nothing: none), active first, newest first
    rumours: cfg.spoilers === "none" ? [] : state.rumours.slice().reverse().sort((a, b) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1)).map((x) => rumourView(x, cfg.spoilers, nameOf)),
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
  return ok({ error: "not found" }, 404);
}
