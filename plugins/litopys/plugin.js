/**
 * Litopys 2.0: chapters and facts per chat, and the story record each reply carries.
 *
 * One chapter per closed scene, built by one model call per tick (the oldest
 * closed scene that has none), plus fact operations that come back with it.
 * Before each reply (llmRequest) it inserts chapters of what left the prompt and facts, within
 * the user's token budget (see M3-SPEC.md), in two blocks: the chapter just before the history
 * above it, the rest just before the newest turn (so the provider's prompt cache keeps the
 * history). The module is evaluated afresh on every pass of a hook, so all state lives in files.
 *
 * Files (under data/litopys/):
 *   chats/<chatId>.json      chapters, facts, proposals, the scene in progress,
 *                            counters and the worker's last run
 *   (.cache/litopys/vectors/<chatId>.json   { id: { hash, vector } } for chapters and facts: the local cache,
 *                            not synced, every device makes its own, #374)
 *   config.json              the user's changes to the defaults
 *   (.cache/litopys/embed-status.json   { ok, checkedAt }: a failed embed pauses for 1 hour; local, not synced)
 *   store.json, proposals.json   Litopys 1.x, kept as a backup; read by the
 *                            migration, trimmed for deleted chats
 *
 * Routes (under /v1/apps/roleplay/):
 *  GET /litopys/config . PUT /litopys/config
 *  DELETE /litopys/config/prompts   back to the shipped prompts (?key=chapter|arc|summary|remembers|continues: only that one)
 *  GET|PUT|DELETE /litopys/memory ?kind=card|persona|world&id=   a long memory by owner (memory/personas/<id>.json,
 *                            memory/worlds/<id>.json; a card's is characters/<id>/memory.json and keeps only habits since #492);
 *                            POST /litopys/memory/preview and /import { kind: persona|world, id, chatId, ... }: a card has no
 *                            stories to import. /litopys/card-memory (GET|PUT|DELETE) is the card's habits and their room.
 */

// PART A: utils, config, legacy store, chat reading, scenes, worker request / parse / apply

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

const LITOPYS_DIR = "litopys";
const CHAT_DIR = "litopys/chats/";
/** One small digest of a finished chat for the far tier of a long chain (#288): rebuilt only when that chat's record is saved. */
const FAR_DIR = "litopys/far/";
/** Vectors and the embeddings status are derived data and tagged with the model that made them: two devices on two models
 *  that shared the files rewrote each other's after every sync (#374). They live in the local cache (not in git, backups or
 *  sync); files an older version kept in the synced `litopys/` folder are moved over the first time they are read. */
const VECTOR_DIR = ".cache/litopys/vectors/";
const LEGACY_VECTOR_DIR = "litopys/vectors/";
const CONFIG_FILE = "litopys/config.json";
const STORE_FILE = "litopys/store.json";
const PROPOSALS_FILE = "litopys/proposals.json";
const EMBED_STATUS_FILE = ".cache/litopys/embed-status.json";
const LEGACY_EMBED_STATUS_FILE = "litopys/embed-status.json";
const ENGINE_EMBED_STATUS_FILE = ".cache/embed-status.json";
const VAULT_DIR = "vault-chats";
const RETRY_MS = 600000;
// output limits of the Library calls; badReply names a cut answer by them
const WORKER_MAX_TOKENS = 2000, ARC_MAX_TOKENS = 1500, CONSOLIDATE_MAX_TOKENS = 1500, SUGGEST_MAX_TOKENS = 1500, SUMMARY_MAX_TOKENS = 1200;
/** The most tokens the prompt insert may be given (wave 1 of the memory work; it was 4000). */
export const BUDGET_MAX = 16000;
/** Auto memory size: this share of the model's context window, never below AUTO_MIN. A first guess, to be tuned on real chats. */
export const AUTO_SHARE = 0.15;
export const AUTO_MIN = 800;
/** The memory size for a model with `contextTokens` of context; null when the engine did not say. */
export function autoBudget(contextTokens) {
  const n = Number(contextTokens);
  return Number.isFinite(n) && n > 0 ? clamp(Math.round(n * AUTO_SHARE), AUTO_MIN, BUDGET_MAX) : null;
}
/** Sanity cap on the chapters and arcs the ranked insert considers; the budget is the real limit. */
const CHAPTERS_MAX = 60;
/** Of what is left after the pinned and present facts and the bridge, chapters and arcs get at least this share. */
const CHAPTER_SHARE = 0.4;
const DICE_LIMIT = 0.85;

// ---------- tiny utils ----------
export function readJson(fsx, path, dflt) {
  try {
    return JSON.parse(fsx.read(path));
  } catch {
    return dflt;
  }
}
/** The app's one model for background helpers (settings.json `ui.helperModel`, Molfar.Vertep#570), '' when not set.
 *  A helper's own field comes before it; once it is set, no helper borrows another one's model any more. */
const helperModelOf = (fsx) => {
  const s = readJson(fsx, "settings.json", null);
  const m = isObj(s) && isObj(s.ui) && typeof s.ui.helperModel === "string" ? s.ui.helperModel.trim() : "";
  return /^\S{1,200}$/.test(m) ? m : "";
};

/** The model Litopys asks: its own, else the helper model (#570, on a config from `loadConfig`), else the chat's. */
export const litModel = (cfg, meta) => str(cfg && cfg.model) || str(cfg && cfg.helperModel) || str(meta && meta.model);

export function isObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function clamp(n, lo, hi) {
  const v = Number(n);
  if (!Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

export function str(v) {
  return typeof v === "string" ? v.trim() : "";
}

export function cut(s, n) {
  return str(s).slice(0, n);
}

export function cutMiddle(s, max) {
  return s.length <= max ? s : s.slice(0, Math.floor((max - 3) / 2)) + " … " + s.slice(s.length - Math.floor((max - 3) / 2));
}

// The worker reads a scene's messages under one budget (a short one keeps all, long ones share the rest, never below the floor).
const SCENE_TEXT_MAX = 12000;
const SCENE_MSG_FLOOR = 1500;

/** The longest a message may be so that the messages together fit the budget. */
export function fairCap(lens, budget, floor) {
  const sorted = [...lens].sort((a, b) => a - b);
  let left = budget;
  for (let i = 0; i < sorted.length; i++) {
    const share = left / (sorted.length - i);
    if (sorted[i] <= share) left -= sorted[i];
    else return Math.max(floor, Math.floor(share));
  }
  return Infinity;
}

export function arr(v) {
  return Array.isArray(v) ? v : [];
}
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

export function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

// FNV-1a 32-bit, 8 hex chars
export function fnv1a(s) {
  s = String(s || "");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** FNV-1a of the covered messages' texts joined by char code 1. msgs = array of message objects. */
export function chapterSig(msgs) {
  const s = arr(msgs).map((m) => String((m && m.text) || "")).join(String.fromCharCode(1));
  return fnv1a(s);
}

const WORD_APOS = /['\u2019\u02BC\u2018`\u00B4\u02B9\u2032]/g;
function normText(s) {
  return String(s).normalize("NFD").replace(/\u0301/g, "").normalize("NFC").toLowerCase().replace(WORD_APOS, "'").replace(/\u0451/g, "\u0435");
}

function trigrams(text) {
  const t = normText(text).replace(/\s+/g, " ").trim();
  const out = new Set();
  if (t.length < 3) {
    if (t) out.add(t);
    return out;
  }
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
}

/** Dice similarity of two texts by character trigrams, 0 to 1. */
export function diceSimilarity(a, b) {
  const x = trigrams(a);
  const y = trigrams(b);
  if (!x.size || !y.size) return 0;
  let hit = 0;
  for (const g of x) if (y.has(g)) hit++;
  return (2 * hit) / (x.size + y.size);
}

// ---------- the duplicate guard: near in letters, different in meaning (#692) ----------
// Trigram likeness is blind to the one word that turns a sentence around: "has agreed" / "has not agreed" is 0.954 and
// "owes 300" / "owes 800" is 0.947, both over DICE_LIMIT, so the new truth was dropped and the old one stayed.
/** Words that deny (English, Ukrainian, Russian; an English "n't" counts too). */
const DENIALS = new Set("not no never none nobody nothing nowhere neither nor without cannot \u043d\u0435 \u043d\u0456 \u043d\u0456\u043a\u043e\u043b\u0438 \u043d\u0456\u0445\u0442\u043e \u043d\u0456\u043a\u043e\u0433\u043e \u043d\u0456\u043a\u043e\u043c\u0443 \u043d\u0456\u0447\u043e\u0433\u043e \u043d\u0456\u0434\u0435 \u0436\u043e\u0434\u0435\u043d \u0436\u043e\u0434\u043d\u0430 \u0436\u043e\u0434\u043d\u043e\u0433\u043e \u0436\u043e\u0434\u043d\u043e\u0457 \u043d\u0435\u043c\u0430\u0454 \u043d\u0435\u043c\u0430 \u0431\u0435\u0437 \u043d\u0435\u0442 \u043d\u0438 \u043d\u0438\u043a\u043e\u0433\u0434\u0430 \u043d\u0438\u043a\u0442\u043e \u043d\u0438\u043a\u043e\u0433\u043e \u043d\u0438\u043a\u043e\u043c\u0443 \u043d\u0438\u0447\u0435\u0433\u043e \u043d\u0438\u0433\u0434\u0435 \u043d\u0435\u043b\u044c\u0437\u044f".split(" "));
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, thousand: 1000, once: "1x", twice: "2x", first: "1st", second: "2nd", third: "3rd" };
/** Beginnings that turn a word into its opposite: trusts / distrusts, able / unable. */
const DENYING_PREFIXES = ["un", "in", "im", "ir", "il", "dis", "non", "\u043d\u0435", "\u0431\u0435\u0437", "\u0431\u0435\u0441"];

/** Words that take back a part of what is said: "almost killed" is no killing (English, Ukrainian). "by" tells who did it from whom it was done to. */
const HEDGES = new Set("almost nearly half maybe perhaps possibly probably allegedly supposedly former formerly used longer anymore by \u043c\u0430\u0439\u0436\u0435 \u043c\u0430\u0431\u0443\u0442\u044c \u043c\u043e\u0436\u043b\u0438\u0432\u043e \u043b\u0435\u0434\u044c \u043d\u0456\u0431\u0438\u0442\u043e \u043a\u043e\u043b\u0438\u0441\u044c \u043a\u043e\u043b\u0438\u0448\u043d\u0456\u0439 \u043a\u043e\u043b\u0438\u0448\u043d\u044f".split(" "));

/** The words of a text without the thousand separators of its numbers: "340,000" is one number. */
const guardWords = (text) =>
  normText(text)
    .replace(/(\d)[ ,\u00a0](?=\d{3}(?!\d))/g, "$1")
    .split(/[^\p{L}\p{N}'.:]+/u)
    .map((w) => w.replace(/^['.:]+|['.:]+$/g, ""))
    .filter(Boolean);
/** The same word in another form ("waits", "waited"). A name only by its ending: Marko and Marta are two people. */
function wordVariant(a, b, name) {
  if (a === b || sameWordM3b(a, b)) return true;
  if (name) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i >= 3 && i >= Math.min(a.length, b.length) - 2 && i >= Math.max(a.length, b.length) / 2;
}
/** Does one of two near-equal texts deny the other, give another number, hedge ("almost") or turn the people round ("Oren owes Bram" / "Bram owes Oren")? With `swap` also: does it put another word in the place of one of its own (open / closed, Bram / Oren)? */
export function saysOtherwise(a, b, swap = false) {
  const x = guardWords(a);
  const y = guardWords(b);
  const denials = (list) => list.filter((w) => DENIALS.has(w) || w.endsWith("n't")).length;
  if (denials(x) !== denials(y)) return true;
  const numbers = (list) => list.map((w) => (/\d/.test(w) ? w : Object.hasOwn(NUMBER_WORDS, w) ? String(NUMBER_WORDS[w]) : "")).filter(Boolean).sort().join(" ");
  if (numbers(x) !== numbers(y)) return true;
  // the words of one text the other does not have, in any form
  const names = new Set([...String(a).matchAll(/\p{Lu}[\p{L}\p{N}']+/gu), ...String(b).matchAll(/\p{Lu}[\p{L}\p{N}']+/gu)].map((m) => normText(m[0])));
  const own = (list, other) => [...new Set(list)].filter((w) => !other.some((o) => wordVariant(w, o, names.has(w) && names.has(o))));
  const left = own(x, y);
  const right = own(y, x);
  if (left.some((w) => right.some((o) => DENYING_PREFIXES.some((p) => (w.length > 3 && o.startsWith(p) && wordVariant(w, o.slice(p.length))) || (o.length > 3 && w.startsWith(p) && wordVariant(o, w.slice(p.length))))))) return true;
  const hedges = (list) => list.filter((w) => HEDGES.has(w)).length;
  if (hedges(x) !== hedges(y)) return true;
  // the same people the other way round: "Oren owes Bram" / "Bram owes Oren"
  const people = (list) => [...new Set(list.filter((w) => names.has(w)))];
  const px = people(x);
  const seen = people(y).map((w) => px.findIndex((o) => wordVariant(w, o, true))).filter((i) => i >= 0);
  if (seen.some((v, i) => i > 0 && v < seen[i - 1])) return true;
  if (!swap) return false;
  const plain = (list) => list.filter((w) => !WORD_STOP_M3B.has(w));
  // one for one: "telling her" / "having told her" only rewords
  return plain(left).length > 0 && plain(left).length === plain(right).length;
}
/** Does the record already hold this fact: nearly the same letters, and no word that says otherwise. A swapped word counts as news: a fact too many can be merged later, a dropped one is gone. */
export function sameFact(a, b) {
  return diceSimilarity(a, b) >= DICE_LIMIT && !saysOtherwise(a, b, true);
}

/** Token estimate by script (ported from engine): ASCII ~3.5 chars a token,
 *  other letters ~2, CJK and the rest 1. */
export function estimateTokens(text) {
  const s = String(text == null ? "" : text);
  let ascii = 0;
  let alpha = 0;
  let other = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) ascii++;
    else if (c < 0x2e80) alpha++;
    else other++;
  }
  return Math.ceil(ascii / 3.5 + alpha / 2 + other);
}

// ---------- config ----------
/** Without a Dashboard snapshot, whoever wrote in this many latest messages counts as present. */
const PRESENT_WINDOW = 20;
/** Direct messages kept after the cut scenes: from 2, no upper limit that matters (a huge number cuts nothing). */
const SCENE_KEEP_MAX = 100000;

export const DEFAULT_CONFIG = {
  enabled: true,
  model: "",
  recentMessages: 100,
  // #283: the direct tail by size: when above 0, the newest messages that fit this many tokens (at least 2, at most 200) stay
  // in the prompt instead of `recentMessages` of them. 0 = count messages. The engine plugin reads it too (litopysCut).
  recentTokens: 0,
  // "fit": the model's window decides how much of what chapters cover leaves the prompt; "scenes": a scene
  // leaves whole as soon as its chapter exists, and sceneKeep (2 and up, no upper limit in practice) direct messages stay after the last one
  cutMode: "fit",
  sceneKeep: 2,
  // the request size past which the chat popup offers a new chat (#261): "auto" = 60% of the model's window, "tokens" = promptAlertTokens, "off" = never
  promptAlert: "auto",
  promptAlertTokens: 30000,
  // when a chat becomes another chat's earlier chat (a link in the Canvas, a one-click continue, a continuation picked in the new-chat step) it moves to the Archive (#263); linkRoute does it, this is its switch
  archiveOnContinue: true,
  scene: {
    minMessages: 6,
    maxMessages: 40,
  },
  pinLimit: 5,
  insert: true,
  budget: 800,
  // "auto": a share of the model's window (AUTO_SHARE, 800 to BUDGET_MAX). A config that has a `budget` of its own and no mode
  // keeps "fixed" (see budgetModeOf); the engine's hook reserve reads the same rule, so change both
  budgetMode: "auto",
  // 0.9.2: the most the backstory of a linked earlier chat may take (0 = none)
  linkBudget: 800,
  // M4d arcs: older chapters merged into one summary when they outgrow the budget. A new install merges by itself
  // (a merge only adds an arc over its chapters, nothing is deleted); an install that already had Litopys data
  // keeps "ask" until its owner switches (stampInstall)
  arcMode: "auto",
  // #543: the original chapters ride while they fit the memory size; arcs take their place only when they do not
  arcsWhenNeeded: true,
  // "pending": the Library offers an install that kept "ask" to switch to "auto", once; "done": nothing to offer
  arcNotice: "done",
  // wave 1: "ask" waits for a click on every proposal; "quiet" applies a pin or a rewrite by itself and logs it with an Undo.
  // #184 P5: "risky" applies every proposal by itself with an Undo except the risky ones (a merge that widens who knows a fact,
  // a change to something pinned, edited or key, a change or belief fact), which wait with the reason; a new install gets it (stampInstall)
  // (a retire or a merge always waits)
  proposals: "ask",
  // Consolidate facts runs by itself after this many new facts; null = on only while proposals are "quiet"
  autoConsolidate: null,
  // #488: Consolidate may also fold small everyday facts of one stretch into one dense fact; off until the user turns it on
  foldFacts: false,
  arcKeep: 4,
  arcThreshold: 0,
  arcSizeMin: 5,
  arcSizeMax: 8,
  arcWords: 150,
  // #106: the chapter worker also watches for habits a character shows again and again (habits); a candidate
  // is earned (starts to act in the chat) once it was seen in this many chapters
  habits: true,
  habitsEarnAfter: 2,
  // #99: when a scene has a named character besides the player (one is enough), the worker also writes what each of them
  // remembers of it and what they want now (chapter.views); the reply of a character carries its own, the narrator's carries all
  recollections: true,
  // #184: once an embeddings call has worked, a scan every few minutes asks for the missing vectors of every chat and Data Bank file by itself
  // (a target whose gap costs more than AUTO_EMBED_MAX_TOKENS stays a button); off = vectors only on a click and after a scene
  autoEmbed: true,
  // the room of the "what the character remembers" blocks (head and tail together), in tokens
  recollectBudget: 300,
  // how long one person's recollection of a scene may be, in characters (the model is told; a longer one is cut at a sentence)
  recollectChars: 300,
  // #184 P1d: a short "who knows what" brief for a reply that voices several characters (on by default since the leak bench: fewer narrator leaks on small models)
  castKnowledge: true,
  // #289: the recent messages a speaking character was not present for (the Dashboard's `present`) leave that character's
  // prompt, a run of them as one line "[Bram was not here: 6 messages]". "groups" (default): only a group's replies;
  // "all": a card chat too; "off". The chat's own switch is the Prompt board item `plugin:presence`.
  presenceCut: "groups",
  // #415: in a scene where someone is in touch by text, call or video, a line after each player message in the prompt says
  // what reached them (the text sent, the voice, the camera), so the far character does not react to the rest. On by default.
  remoteNote: true,
  // #416: the chapter worker also says who only suspects a fact and which facts their knowers keep secret
  suspects: true,
  // #694: a fact that says how something stands now names the question it answers (`slot`), and a newer answer takes its place. No setting in the app.
  slots: true,
  // #184 P1d: on top of the brief, ask a reply that voices several characters to open with a hidden plan, one "knows" line per
  // acting character (<vertep_plan>, cut by the engine plugin from every saved reply, with any preset). Off by default.
  hiddenPlan: false,
  // #184 step 8 (#264): passages of the earlier chats of the chain, word for word, found by rare shared words. On by default
  // since 4.101.0 (a chat that continues none, or has no shared rare words, gets nothing); the budget is in tokens
  // (VERBATIM_MIN to VERBATIM_MAX)
  verbatim: true,
  verbatimBudget: 400,
  // #264 door B: the scene's vector may also open one or two old CHAPTERS (the chapter vectors already on disk), and a rare word
  // shared with a passage of that chapter picks the passage. Off by default until it is calibrated on a real long story (#300);
  // `verbatimMeaningZ` (2 to 8, hand-edited) is how many deviations above the pool's mean a chapter must lie
  verbatimMeaning: false,
  verbatimMeaningZ: 4,
  // #184: the chapter worker also writes a few search words (synonyms, the story's own language) for each new fact and for the chapter,
  // kept as `also` and read only by the word search, never shown to the model
  searchWords: true,
  // #99 piece 3: how the lexical recall weighs a match. "phrases" (default): a name, two words in a row and a word the chat
  // does not use all the time weigh differently; "words": the old rule, a rare word counts the same wherever it stands.
  // No setting in the app: a hand-edited key to go back if the new rule does worse for someone.
  recallScoring: "phrases",
  // #178: a new fact may name the earlier fact that caused it (fact.because); when the insert picks an effect and
  // the budget has room, its cause (if active) rides right after it. Off by default since 4.106.0: on real chats the worker
  // wrote 0 causes in more than 100 facts, so the extra prompt rule only cost tokens. No setting in the app: a hand-edited
  // key to turn it on. `loadConfig` turns it into `cfg.causes`; the old `causes` key is no longer read (a saved config
  // carried `causes: true` from the old default).
  causeLinks: false,
  // #288: the worker may report a turning point of the story (a betrayal, a death, a vow broken) and how characters feel about it. No setting in the app.
  turns: true,
  // #288: the far part's share of the backstory budget (percent) and how many active turning points ride across the whole chain
  farShare: 18,
  turnsShown: 12,
};

/** ask: the Library offers a merge; auto: the worker merges by itself; off: no new arcs. */
export const ARC_MODES = ["ask", "auto", "off"];
export const PROPOSAL_MODES = ["ask", "risky", "quiet"];

// What the memory parts are FOR (#110): the characters lived it. "Do not retell it" alone was read as "do not mention it".
// It also says the past shapes how they act now: a record read only as "do not contradict" stayed a reference sheet.
/** How the facts block reads its own order: written oldest first, so a later fact that contradicts an earlier one is the one that holds. */
export const FACT_ORDER = "The facts are listed oldest first; where two disagree, the later one is true now and the earlier one is what used to be.";
/** #694: said where facts stand above the history, and where newer ones follow it. */
export const FACTS_ABOVE = "Whatever the messages below or a later note say otherwise is newer and wins.";
export const FACTS_NEWER = "They are newer than the facts above the messages.";
export const REMEMBERS = "The characters remember it: it really happened to them, it shapes how they feel and act now, and a question about it gets a real answer. Let it show in what they do and say, not by retelling it; do not contradict it.";
export const CONTINUES =
  "This chat CONTINUES that story. The characters remember it: it really happened to them, so treat it as established canon and let it show naturally. When a character is asked or reminded of it, they recognise it and answer from it. The opening messages of this chat may read like a first meeting: treat them as a later scene of the same story. Do not retell it unprompted, do not contradict it.";
// The sentences that tell the model what the memory parts are FOR are editable like the writing prompts (#113):
// the bracketed lead of each part stays in code, only the sentence after it is the user's.
// The memory parts are written in English (owner decision 2026-10-07) while a story may not be: said once per reply, on the
// first Litopys block, so the story model does not drift into English. The Dashboard's CLOSING says the same for its block.
export const LANGUAGE_NOTE = "(These memory notes are in English for the app: write the reply in the language the story is written in.)";

export const DEFAULT_PROMPTS = {
  chapter: [
    "You keep the story record of an ongoing roleplay. From the Scene messages, write the chapter of what happened and the durable facts that came out of it. The Previous chapter and the Known facts are background: do not retell them, repeat them or contradict them without cause.",
    "",
    "Chapter:",
    "- 3-6 sentences, past tense, third person, names not pronouns.",
    "- State consequences, not a retelling: who won or lost, who is hurt, what was gained or lost, how people's feelings toward each other changed, what was decided or promised, who learned what.",
    "- Never invent; use only what the messages say.",
    "",
    "Facts:",
    "- Durable things only, one short self-contained sentence each, at most 8.",
    "- subject: a name, the user's character's name, or \"world\".",
    "- knownBy: names who witnessed or were told, or \"all\".",
    "- type: event|trait|change|relation|world|plan. change = a lasting change that overrides the character card (a lost arm, a new scar, a title).",
    "- weight: everyday|important|key.",
    "- To change a known fact: {op:\"update\", id, text} or {op:\"retire\", id, reason}. New facts {op:\"add\", ...}. Never repeat a known fact.",
    "- Use only what the messages say; never invent and never add knowledge from outside the story.",
    "",
    "Language: write the chapter, its label and the facts in English, whatever language the story is written in. Keep every name exactly as the story spells it, in its own script: never translate or transliterate a name.",
    "",
    "Reply with ONE JSON object and nothing else. No code fences, no commentary.",
  ].join("\n"),
  arc: [
    "You keep the story record of an ongoing roleplay. The Chapters below follow each other in the story. Merge them into one arc: what this stretch of the story changed, for a reader who will never see the chapters.",
    "",
    "- Past tense, third person, names not pronouns.",
    "- State consequences, not a retelling: who won or lost, who is hurt, what was gained or lost, how people's feelings toward each other changed, what was decided or promised, who learned what, what is still open.",
    "- When a later chapter undoes or settles something from an earlier one, keep only how it ended.",
    "- Never invent; use only what the chapters say.",
    "- label: 2-6 words naming this stretch of the story.",
    "",
    "Language: write the arc and its label in English, whatever language the chapters are in. Keep every name exactly as the chapters spell it, in its own script: never translate or transliterate a name.",
    "",
    "Reply with ONE JSON object and nothing else. No code fences, no commentary.",
  ].join("\n"),
  // the summary of a whole chat for a persona's or a world's memory (#113): asked for in the import dialog, reviewed there
  summary: [
    "You keep the story record of an ongoing roleplay. The Record below is the story so far, as arcs and chapters in order. Write the summary of the whole story that a character who lived through it would carry into a new story with the same people.",
    "",
    "- Past tense, third person, names not pronouns.",
    "- Keep what lasts: what happened in order, who did what to whom, how people's feelings toward each other changed, what was decided or promised, what is still open. Leave out scene detail and dialogue.",
    "- When a later part undoes or settles something from an earlier one, keep only how it ended.",
    "- Never invent; use only the record.",
    "",
    "Language: write the summary in English, whatever language the record is in. Keep every name exactly as the record spells it, in its own script: never translate or transliterate a name.",
    "",
    "Reply with the summary text only: plain prose, no title, no list, no code fences.",
  ].join("\n"),
  // what the memory parts say about themselves (#113): sent with the story, not to a writing model
  remembers: REMEMBERS,
  continues: CONTINUES,
};

export const ARC_SHAPE = '{"arc":{"label":"2-6 words","text":"the arc"}}';

export const WORKER_SHAPE =
  '{"chapter":{"label":"2-5 words","text":"3-6 sentences"},"facts":[{"op":"add","text":"","subject":"","knownBy":["names"]|"all","type":"event|trait|change|relation|world|plan","weight":"everyday|important|key"},{"op":"update","id":"f3","text":"","type":"change"?},{"op":"retire","id":"f4","reason":""}]}';

/** Added to the chapter prompt while habits are on (#106), so a customised chapter prompt keeps working. */
export const HABITS_RULE = [
  "Habits (look at each named character in every scene):",
  "- A habit is a habit or reaction a character clearly showed in this scene and will show again in any story: how they act in a situation. Not an ability, not a fact about the story, not a mood, and not something listed under Already on the card, not even in other words.",
  "- Add one when a character did something characteristic, in their own way and not just what anyone would do: {who, name, rule, when, evidence}. At most 2 per scene. Never for the user's character. Leave the list empty when no one did.",
  "- name: 2-6 words. rule: 1-3 short lines saying what they do. when: one short line, or \"\". evidence: a short quote or one line on what they did in this scene.",
  "- When a Known habit showed again, give {reinforce: its id, evidence} and no new habit.",
].join("\n");
/** Added to the habits rule when the player's name is known (#270). The worker sees only a label like `[Kael]` on the player's
 *  lines and no line says who the player is, so it wrote habits for the player under the full story name. `{{user}}` is
 *  settled by `expandNames` when the request is built. */
export const HABITS_USER_RULE = "- The user's character is {{user}} (the story may also give them a surname or a nickname). Never report a habit for them, even when they act in this scene.";
export const HABITS_SHAPE = ',"habits":[{"who":"","name":"","rule":"","when":"","evidence":""},{"reinforce":"k2","evidence":""}]';

/** Added to the chapter prompt when the scene has a named character besides the player (#99: one is enough). */
export const recollectionsRule = (chars) => [
  "Recollections:",
  "- For each character listed under Characters, write what THEY remember of this scene: first person, past tense for what happened, in their own voice, whole sentences, at most " + clamp(intOf(chars, VIEW_CHARS), VIEW_CHARS_MIN, VIEW_CHARS_MAX) + " characters each (a longer one is cut).",
  "- Only what that character saw, heard, did or was told in this scene, how it left them feeling, and what they want or mean to do now as a result of it (present tense, one short clause). Nothing they were not present for, nothing another character thought in private.",
  "- Different characters remember the same event differently: keep each one's own view. Never invent; use only the messages. Skip a character who has nothing of their own to remember.",
].join("\n");
export const RECOLLECTIONS_SHAPE = ',"views":[{"who":"a name from Characters","text":"I ..."}]';
/** Added to the chapter prompt while causes are on and the scene has Known facts to point at (#178). */
export const CAUSE_RULE = [
  "Causes (optional, usually none):",
  '- When a new fact happened BECAUSE of a Known fact, add "because": that fact\'s id (one id, like "f3"). Only a cause the messages show; leave it out otherwise.',
].join("\n");
export const CAUSE_SHAPE = ',"because":"f3"?';

/** Added to the chapter prompt (#416): who only suspects a fact, and a fact its knowers keep secret. */
export const KNOWING_RULE = [
  "Suspicions and secrets (optional, usually none):",
  "- suspectedBy: names who only suspect a fact (a hint, a clue, a guess) without knowing it. Never a name that is in knownBy.",
  "- secret: true when those who know keep the fact hidden from the others (an affair, a crime, a hidden plan).",
  "- provenBy: names of knowers who hold proof they could show (a letter, a photo, a record, a witness they can bring). Only when the messages show the proof.",
  '- When someone in the scene came to know or to suspect a Known fact, or got proof of it, give {op:"knows", id, knownBy:[names]}, {op:"knows", id, suspectedBy:[names]} or {op:"knows", id, provenBy:[names]}: only the new names.',
].join("\n");
export const KNOWING_SHAPE = ',"suspectedBy":["names"]?,"provenBy":["names"]?,"secret":true?';
export const KNOWS_OP_SHAPE = ',{"op":"knows","id":"f5","knownBy":["names"]?,"suspectedBy":["names"]?,"provenBy":["names"]?}';

/** Added to the chapter prompt (#694): the question a fact answers when only one answer can hold at a time. */
export const SLOT_RULE = [
  "One answer at a time (optional, only for some new facts):",
  '- When a new fact says how something STANDS now and only one answer can be true at a time, add "slot", the question it answers. Only these: "home" (where the subject lives), "job: <employer or place>", "rank: <group>", "owner: <thing>" (who has it now), "leader: <group or place>", "state: <body part or thing>" (its lasting condition), "bond: <name>" (what the subject and that person are to each other: strangers, friends, lovers, married, enemies).',
  "- Known facts that have a slot show it in [brackets]. A newer answer to the same question: an add with the very same slot words. It takes the old fact's place, so give no update or retire for it.",
  "- No slot for an event, a plan, a habit, a mood, an opinion or where someone is at the moment.",
].join("\n");
export const SLOT_SHAPE = ',"slot":"home"?';

/**
 * Added to the chapter prompt while the scene's people have a plan not finished yet (#580). The worker had no reason to close
 * one: a plan stayed a plan to the end of the chat, and a done plan came back as a new event.
 */
export const OUTCOME_RULE = [
  "Open plans (check each one):",
  "- Each line under Open plans is something a character meant, planned or agreed to do, and it is not marked finished yet.",
  "- Only an ending the Scene messages SHOW counts: the plan was carried out, failed, was refused or was dropped in the scene itself. A character saying that it was done, or will be done, somewhere out of sight is not an ending.",
  '- Then give {"op":"update","id":"f7","text":"how it ended","type":"event"}: one sentence in English, past tense, about THAT plan only (the same people, the same thing) and what came of it. Do not put another plan or other news into it.',
  "- Otherwise leave it alone: no update, no retire, no guess.",
].join("\n");
export const OUTCOME_OP_SHAPE = ',{"op":"update","id":"f7","text":"how it ended","type":"event"}';
/** Most open plans one scene's worker is shown, those the user pinned first. */
export const OPEN_PLANS_MAX = 12;

/**
 * #580: the plans of this scene's people not finished yet, for the worker's own block. A plan whose closure already waits for the
 * user is left out (it would be proposed twice). Pinned first, then the newest. `facts` are the scene's active facts.
 */
export function openPlansOf(st, facts) {
  const waiting = new Set(arr(st && st.proposals).filter((p) => isObj(p) && p.status === "pending" && p.op === "rewrite" && p.toType === "event").flatMap((p) => arr(p.targets)));
  return arr(facts)
    .filter((f) => f.type === "plan" && !waiting.has(f.id))
    .sort((a, b) => (b.pinned === true ? 1 : 0) - (a.pinned === true ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, OPEN_PLANS_MAX);
}

/**
 * Added to the chapter prompt while search words are on (#184). The record is searched by words, and a question seldom uses the
 * words the fact was written with (a synonym, or another language: the default record is English whatever the story's language).
 */
export const SEARCH_RULE = [
  "Search words (optional):",
  '- For the chapter and for each new fact add "also": 3 to 6 other words someone might use when asking about it later. Synonyms and near terms for its key nouns, verbs and places; and, when the story is not written in English, the same key words in the story\'s own language.',
  "- Single lowercase words. No names (names are matched already), no words the text already has, nothing the text does not mean.",
].join("\n");
export const SEARCH_SHAPE = ',"also":["word"]?';

/**
 * Added to the chapter prompt while turning points are on (#288). A turning point is an event the whole story turns on, kept almost word
 * for word in every later chat of the chain, with how the people it touched feel about it. Reported rarely; one a scene at most.
 */
export const TURNS_RULE = [
  "Turning points (optional, usually none):",
  "- A turning point is an event the story turns on: a betrayal, a death, a vow kept or broken, a secret coming out, a choice that closed a door. Not a mood, a detail or a routine scene. Most scenes have none. Report at most one add.",
  '- Add it as {"op":"add","text":...}: 2 to 4 sentences close to what the messages show, who did what and what it cost. Keep names and the telling detail; do not turn it into a theme.',
  '- stances: one line for each character it touched, how they feel about it now: {"who":"a name","line":"short"}. Up to 6. Only what the messages show.',
  '- When it rests on a lie told in the scene (see "Told as true, but untrue"), write what was told and by whom; the app marks it untrue and keeps it from those who know the truth as fact.',
  '- When it undoes an earlier turning point under Known turning points (a vow released, a lie exposed), add "undoes": that id.',
  '- When a character\'s feeling about a Known turning point changed in this scene, give {"op":"stance","id":"t1","who":"a name","line":"short"} and no new turning point for it.',
].join("\n");
export const TURNS_SHAPE = ',"turns":[{"op":"add","text":"2-4 sentences","stances":[{"who":"","line":""}],"undoes":"t1"?},{"op":"stance","id":"t1","who":"","line":""}]';
/** What a turning point keeps, and how many a chain shows at once. */
const TURN_CHARS = 450;
const STANCE_CHARS = 120;
const STANCES_MAX = 6;
const TURNS_KEEP = 40;
export const TURNS_SHOWN = 12;
export const TURNS_SHOWN_MIN = 3;
export const TURNS_SHOWN_MAX = 30;
/** At most this many search words to a chapter or a fact, each this long. */
const ALSO_MAX = 8;
const ALSO_CHARS = 24;
/** The search words as kept: lowercase, short, no repeats, none the text already has. */
export function cleanAlso(list, text) {
  const have = new Set(wordTokensM3b(str(text)).map(wordStemM3b));
  const out = [];
  for (const raw of arr(list)) {
    const w = cut(str(raw).toLowerCase(), ALSO_CHARS);
    const key = wordStemM3b(w);
    if (!w || w.split(/\s+/).length > 2 || have.has(key) || out.includes(w)) continue;
    out.push(w);
    have.add(key);
    if (out.length >= ALSO_MAX) break;
  }
  return out;
}
/** What the word search reads of a fact or a chapter: its text (with the label of a chapter) and its search words. */
const indexText = (x) => (str(x.label) ? str(x.label) + " " : "") + str(x.text) + (Array.isArray(x.also) && x.also.length ? " " + x.also.map(str).join(" ") : "");

/** At most this many recollections to a chapter, each this long (the worker may ramble). */
const VIEWS_MAX = 8;
const VIEW_CHARS = 300;
const VIEW_CHARS_MIN = 150;
const VIEW_CHARS_MAX = 1000;
/** The words a scene's speaker list leaves out: the voice of the story, not a character. */
const NOT_A_CAST = new Set(["narrator", "system", "user", "you", "assistant", "game master", "gm", "dm"]);

const PROMPT_KEYS = Object.keys(DEFAULT_PROMPTS);
const PAST_DEFAULT_PROMPTS = {
  // before 2026-10-07 the chapter followed the story's language
  chapter: [
    DEFAULT_PROMPTS.chapter.replace(
      "Language: write the chapter, its label and the facts in English, whatever language the story is written in. Keep every name exactly as the story spells it, in its own script: never translate or transliterate a name.",
      "Language: write the chapter and the facts in the language the story is written in (the language most messages use). Keep every name exactly as the story spells it.",
    ),
  ],
};

const promptKey = (s) => String(s || "").replace(/\s+/g, " ").trim();
const isDefaultPrompt = (key, text) =>
  !promptKey(text) || [DEFAULT_PROMPTS[key], ...(PAST_DEFAULT_PROMPTS[key] || [])].some((d) => promptKey(d) === promptKey(text));

// ---------- legacy store helpers (exactly as in the 1.x file) ----------
const LEGACY_DIR = "archivarius/";
export function moveLegacy(fsx) {
  try {
    if (fsx.list(LITOPYS_DIR).includes("store.json")) return;
  } catch {}
  const old = readJson(fsx, LEGACY_DIR + "store.json", null);
  if (old === null) return;
  try {
    fsx.write(STORE_FILE, JSON.stringify(old, null, 2));
    for (const file of [PROPOSALS_FILE, CONFIG_FILE]) {
      const name = file.split("/").pop();
      let have = true;
      try {
        have = fsx.list(LITOPYS_DIR).includes(name);
      } catch {
        have = false;
      }
      if (have) continue;
      const prev = readJson(fsx, LEGACY_DIR + name, null);
      if (prev !== null) fsx.write(file, JSON.stringify(prev, null, 2));
    }
  } catch {}
}

export function readOwn(fsx, file, dflt) {
  moveLegacy(fsx);
  return readJson(fsx, file, dflt);
}

export function loadStore(fsx) {
  return readOwn(fsx, STORE_FILE, { chats: {} });
}

export function saveStore(fsx, s) {
  fsx.write(STORE_FILE, JSON.stringify(s, null, 2));
}

export function loadProposals(fsx) {
  return readOwn(fsx, PROPOSALS_FILE, { items: [] });
}

export function saveProposals(fsx, p) {
  fsx.write(PROPOSALS_FILE, JSON.stringify(p, null, 2));
}

/**
 * Memory wave 1: arcs merge by themselves on a new install, and an install that already has Litopys data keeps
 * its choice ("ask" when it never made one) and is offered the switch once. Told apart by what is on disk the
 * first time the config is read, then written down in config.json so a later chat file cannot change the answer.
 */
function stampInstall(fsx) {
  const raw = readOwn(fsx, CONFIG_FILE, null);
  if (isObj(raw) && "arcNotice" in raw) return;
  let hasData = isObj(raw);
  if (!hasData) {
    try {
      hasData = fsx.list(CHAT_DIR.replace(/\/$/, "")).length > 0 || fsx.list(LITOPYS_DIR.replace(/\/$/, "")).includes("store.json");
    } catch {}
  }
  const next = isObj(raw) ? { ...raw } : {};
  if (hasData) {
    if (!ARC_MODES.includes(next.arcMode)) next.arcMode = "ask";
    next.arcNotice = next.arcMode === "ask" ? "pending" : "done";
  } else {
    next.arcMode = "auto";
    next.arcNotice = "done";
    // #184 P5: a new install reviews only the risky changes; one that already had data keeps what it chose ("ask" by default)
    if (!PROPOSAL_MODES.includes(next.proposals)) next.proposals = "risky";
  }
  try {
    fsx.write(CONFIG_FILE, JSON.stringify(next, null, 2));
  } catch {}
}

/** config.json as stored, minus prompts that are a default (so they follow it). */
function storedConfig(fsx) {
  stampInstall(fsx);
  const raw = readOwn(fsx, CONFIG_FILE, null);
  // only keys this version knows: the 1.x keys (extractEveryNTurns, inject, ...) are ignored
  const cfg = {};
  if (isObj(raw)) {
    // habits were called skills until 4.67.0: the old keys are read when the new ones are not there
    if (!("habits" in raw) && "skills" in raw) raw.habits = raw.skills;
    if (!("habitsEarnAfter" in raw) && "skillsEarnAfter" in raw) raw.habitsEarnAfter = raw.skillsEarnAfter;
    for (const key of Object.keys(DEFAULT_CONFIG)) if (key in raw) cfg[key] = raw[key];
    for (const key of PROMPT_KEYS) if (typeof raw[key] === "string" && !isDefaultPrompt(key, raw[key])) cfg[key] = raw[key];
  }
  return cfg;
}

/**
 * The memory size mode of a stored config: what it says, else "fixed" when the user saved a size of their own (before the default
 * became auto, a number in the file was the only way to choose one), else "auto". plugins/engine `hookInsertBreakdown` repeats this rule.
 */
export function budgetModeOf(stored) {
  const s = isObj(stored) ? stored : {};
  if (s.budgetMode === "auto" || s.budgetMode === "fixed") return s.budgetMode;
  return "budget" in s ? "fixed" : "auto";
}

/** The config in effect: defaults, then what the user chose. */
export function loadConfig(fsx) {
  const stored = storedConfig(fsx);
  const scene = { ...DEFAULT_CONFIG.scene, ...(isObj(stored.scene) ? stored.scene : {}) };
  const cfg = { ...DEFAULT_CONFIG, ...DEFAULT_PROMPTS, ...stored };
  // derived, never stored (patchConfig starts from the stored file): the app's helper model (#570)
  cfg.helperModel = helperModelOf(fsx);
  cfg.scene = {
    minMessages: clamp(scene.minMessages, 1, 40),
    maxMessages: clamp(scene.maxMessages, 10, 200),
  };
  if (cfg.scene.maxMessages < cfg.scene.minMessages) cfg.scene.maxMessages = cfg.scene.minMessages;
  cfg.recentMessages = clamp(cfg.recentMessages, 6, 200);
  cfg.recentTokens = Number(cfg.recentTokens) > 0 ? clamp(intOf(cfg.recentTokens, 0), RECENT_TOKENS_MIN, RECENT_TOKENS_MAX) : 0;
  cfg.cutMode = cfg.cutMode === "scenes" ? "scenes" : "fit";
  cfg.sceneKeep = clamp(cfg.sceneKeep, 2, SCENE_KEEP_MAX);
  cfg.promptAlert = cfg.promptAlert === "tokens" || cfg.promptAlert === "off" ? cfg.promptAlert : "auto";
  cfg.promptAlertTokens = clamp(intOf(cfg.promptAlertTokens, 30000), 1000, 5000000);
  cfg.archiveOnContinue = cfg.archiveOnContinue !== false;
  cfg.pinLimit = clamp(cfg.pinLimit, 1, 20);
  cfg.insert = cfg.insert !== false;
  cfg.budget = clamp(cfg.budget, 200, BUDGET_MAX);
  cfg.budgetMode = budgetModeOf(stored);
  cfg.linkBudget = clamp(intOf(cfg.linkBudget, 800), 0, 3000);
  cfg.arcMode = ARC_MODES.includes(cfg.arcMode) ? cfg.arcMode : DEFAULT_CONFIG.arcMode;
  cfg.arcNotice = cfg.arcNotice === "pending" ? "pending" : "done";
  cfg.arcsWhenNeeded = cfg.arcsWhenNeeded !== false;
  cfg.proposals = PROPOSAL_MODES.includes(cfg.proposals) ? cfg.proposals : DEFAULT_CONFIG.proposals;
  cfg.autoConsolidate = typeof cfg.autoConsolidate === "boolean" ? cfg.autoConsolidate : null;
  cfg.foldFacts = cfg.foldFacts === true;
  cfg.arcKeep = clamp(intOf(cfg.arcKeep, 4), 1, 50);
  cfg.arcThreshold = arcThresholdValue(cfg.arcThreshold);
  cfg.arcSizeMin = clamp(intOf(cfg.arcSizeMin, 5), 2, 20);
  cfg.arcSizeMax = Math.max(cfg.arcSizeMin, clamp(intOf(cfg.arcSizeMax, 8), 2, 30));
  cfg.arcWords = clamp(intOf(cfg.arcWords, 150), 40, 400);
  cfg.habits = cfg.habits !== false;
  cfg.habitsEarnAfter = clamp(intOf(cfg.habitsEarnAfter, 2), 1, 5);
  cfg.recollections = cfg.recollections !== false;
  cfg.autoEmbed = cfg.autoEmbed !== false;
  cfg.recollectBudget = clamp(intOf(cfg.recollectBudget, RECOLLECT_TOKENS), RECOLLECT_MIN, RECOLLECT_MAX);
  cfg.recollectChars = clamp(intOf(cfg.recollectChars, VIEW_CHARS), VIEW_CHARS_MIN, VIEW_CHARS_MAX);
  cfg.castKnowledge = cfg.castKnowledge !== false;
  cfg.presenceCut = PRESENCE_MODES.includes(cfg.presenceCut) ? cfg.presenceCut : "groups";
  cfg.remoteNote = cfg.remoteNote !== false;
  cfg.suspects = cfg.suspects !== false;
  cfg.hiddenPlan = cfg.hiddenPlan === true;
  cfg.verbatim = cfg.verbatim !== false;
  cfg.verbatimBudget = clamp(intOf(cfg.verbatimBudget, VERBATIM_BUDGET), VERBATIM_MIN, VERBATIM_MAX);
  cfg.verbatimMeaning = cfg.verbatimMeaning === true;
  cfg.verbatimMeaningZ = Number.isFinite(Number(cfg.verbatimMeaningZ)) ? Math.min(MEANING_Z_MAX, Math.max(MEANING_Z_MIN, Number(cfg.verbatimMeaningZ))) : MEANING_Z;
  cfg.searchWords = cfg.searchWords !== false;
  cfg.recallScoring = cfg.recallScoring === "words" ? "words" : "phrases";
  cfg.causes = cfg.causeLinks === true;
  cfg.turns = cfg.turns !== false;
  cfg.farShare = clamp(intOf(cfg.farShare, FAR_SHARE_PCT), FAR_SHARE_MIN, FAR_SHARE_MAX);
  cfg.turnsShown = clamp(intOf(cfg.turnsShown, TURNS_SHOWN), TURNS_SHOWN_MIN, TURNS_SHOWN_MAX);
  return cfg;
}

/**
 * #122 part 2: the settings a chat may keep for itself (st.config). Same shape as the global config, only the keys
 * the chat set; an absent key follows Library > Litopys settings. Anything else in the object is dropped.
 * { scene: { minMessages?, maxMessages? }, recentMessages?, pinLimit?, cutMode?, sceneKeep?, autoScenes? }
 * `autoScenes` (#354) has no global setting: it is a chat's own switch, off when absent.
 */
export function cleanChatConfig(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  const sc = isObj(raw.scene) ? raw.scene : {};
  const scene = {};
  if (sc.minMessages !== undefined && sc.minMessages !== null) scene.minMessages = clamp(intOf(sc.minMessages, DEFAULT_CONFIG.scene.minMessages), 1, 40);
  if (sc.maxMessages !== undefined && sc.maxMessages !== null) scene.maxMessages = clamp(intOf(sc.maxMessages, DEFAULT_CONFIG.scene.maxMessages), 10, 200);
  if (Object.keys(scene).length) out.scene = scene;
  if (raw.recentMessages !== undefined && raw.recentMessages !== null) out.recentMessages = clamp(intOf(raw.recentMessages, DEFAULT_CONFIG.recentMessages), 6, 200);
  if (raw.pinLimit !== undefined && raw.pinLimit !== null) out.pinLimit = clamp(intOf(raw.pinLimit, DEFAULT_CONFIG.pinLimit), 1, 20);
  if (raw.cutMode === "scenes" || raw.cutMode === "fit") out.cutMode = raw.cutMode;
  if (raw.sceneKeep !== undefined && raw.sceneKeep !== null) out.sceneKeep = clamp(intOf(raw.sceneKeep, DEFAULT_CONFIG.sceneKeep), 2, SCENE_KEEP_MAX);
  if (raw.autoScenes === true) out.autoScenes = true;
  return out;
}

/** The config for one chat: the global one with the chat's own settings laid over it (st.config). Without any, the global object itself. */
export function withChatConfig(cfg, st) {
  const own = cleanChatConfig(st && st.config);
  if (!Object.keys(own).length) return cfg;
  const out = { ...cfg, ...own, scene: { ...cfg.scene, ...(own.scene || {}) } };
  if (out.scene.maxMessages < out.scene.minMessages) out.scene.maxMessages = out.scene.minMessages;
  return out;
}

/** A whole number from a value, or the fallback when it is not a number. */
function intOf(v, dflt) {
  return v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v)) ? Math.round(Number(v)) : dflt;
}

/** 0 = follow the budget (twice the insert budget), else 200..40000 tokens. */
function arcThresholdValue(v) {
  const n = intOf(v, 0);
  return n <= 0 ? 0 : clamp(n, 200, 40000);
}

/** The tokens the older chapters may take before an arc is offered. */
export function arcThresholdOf(cfg) {
  return (cfg && cfg.arcThreshold) || 2 * clamp(cfg && cfg.budget, 200, BUDGET_MAX);
}

/** The PUT logic described in item 13. Writes the file, returns loadConfig(fsx). */
export function patchConfig(fsx, body) {
  const b0 = body && typeof body === "object" ? body : {};
  const b = b0.values && typeof b0.values === "object" ? { ...b0, ...b0.values } : b0;
  const stored = storedConfig(fsx);
  const next = { ...DEFAULT_CONFIG, ...stored };
  if (b.enabled !== undefined) next.enabled = b.enabled !== false && b.enabled !== "off";
  if (b.model !== undefined) next.model = typeof b.model === "string" ? b.model.trim().slice(0, 160) : "";
  if (b.recentMessages !== undefined) next.recentMessages = clamp(intOf(b.recentMessages, 100), 6, 200);
  if (b.recentTokens !== undefined) next.recentTokens = Number(b.recentTokens) > 0 ? clamp(intOf(b.recentTokens, 0), RECENT_TOKENS_MIN, RECENT_TOKENS_MAX) : 0;
  if (b.cutMode !== undefined) next.cutMode = b.cutMode === "scenes" ? "scenes" : "fit";
  if (b.sceneKeep !== undefined) next.sceneKeep = clamp(intOf(b.sceneKeep, 2), 2, SCENE_KEEP_MAX);
  if (b.promptAlert !== undefined) next.promptAlert = b.promptAlert === "tokens" || b.promptAlert === "off" ? b.promptAlert : "auto";
  if (b.promptAlertTokens !== undefined) next.promptAlertTokens = clamp(intOf(b.promptAlertTokens, 30000), 1000, 5000000);
  if (b.archiveOnContinue !== undefined) next.archiveOnContinue = b.archiveOnContinue !== false && b.archiveOnContinue !== "off";
  if (b.pinLimit !== undefined) next.pinLimit = clamp(intOf(b.pinLimit, 5), 1, 20);
  if (b.insert !== undefined) next.insert = b.insert !== false && b.insert !== "off";
  if (b.budget !== undefined) next.budget = clamp(intOf(b.budget, 800), 200, BUDGET_MAX);
  if (b.budgetMode !== undefined) next.budgetMode = b.budgetMode === "fixed" ? "fixed" : "auto";
  if (b.linkBudget !== undefined) next.linkBudget = clamp(intOf(b.linkBudget, 800), 0, 3000);
  if (b.arcMode !== undefined) {
    next.arcMode = ARC_MODES.includes(str(b.arcMode)) ? str(b.arcMode) : DEFAULT_CONFIG.arcMode;
    // a choice made on purpose settles the offer
    next.arcNotice = "done";
  }
  if (b.arcNotice !== undefined) next.arcNotice = "done";
  if (b.arcsWhenNeeded !== undefined) next.arcsWhenNeeded = b.arcsWhenNeeded !== false && b.arcsWhenNeeded !== "off";
  if (b.proposals !== undefined) next.proposals = PROPOSAL_MODES.includes(str(b.proposals)) ? str(b.proposals) : DEFAULT_CONFIG.proposals;
  if (b.autoConsolidate !== undefined) next.autoConsolidate = typeof b.autoConsolidate === "boolean" ? b.autoConsolidate : null;
  if (b.foldFacts !== undefined) next.foldFacts = b.foldFacts === true;
  if (b.arcKeep !== undefined) next.arcKeep = clamp(intOf(b.arcKeep, 4), 1, 50);
  if (b.arcThreshold !== undefined) next.arcThreshold = arcThresholdValue(b.arcThreshold);
  if (b.arcSizeMin !== undefined) next.arcSizeMin = clamp(intOf(b.arcSizeMin, 5), 2, 20);
  if (b.arcSizeMax !== undefined) next.arcSizeMax = clamp(intOf(b.arcSizeMax, 8), 2, 30);
  if (b.arcWords !== undefined) next.arcWords = clamp(intOf(b.arcWords, 150), 40, 400);
  if (b.habits !== undefined) next.habits = b.habits !== false && b.habits !== "off";
  if (b.habitsEarnAfter !== undefined) next.habitsEarnAfter = clamp(intOf(b.habitsEarnAfter, 2), 1, 5);
  if (b.recollections !== undefined) next.recollections = b.recollections !== false && b.recollections !== "off";
  if (b.autoEmbed !== undefined) next.autoEmbed = b.autoEmbed !== false && b.autoEmbed !== "off";
  if (b.recollectBudget !== undefined) next.recollectBudget = clamp(intOf(b.recollectBudget, RECOLLECT_TOKENS), RECOLLECT_MIN, RECOLLECT_MAX);
  if (b.recollectChars !== undefined) next.recollectChars = clamp(intOf(b.recollectChars, VIEW_CHARS), VIEW_CHARS_MIN, VIEW_CHARS_MAX);
  if (b.castKnowledge !== undefined) next.castKnowledge = b.castKnowledge !== false && b.castKnowledge !== "off";
  if (b.presenceCut !== undefined) next.presenceCut = PRESENCE_MODES.includes(b.presenceCut) ? b.presenceCut : "groups";
  if (b.remoteNote !== undefined) next.remoteNote = b.remoteNote !== false && b.remoteNote !== "off";
  if (b.suspects !== undefined) next.suspects = b.suspects !== false && b.suspects !== "off";
  if (b.searchWords !== undefined) next.searchWords = b.searchWords !== false && b.searchWords !== "off";
  if (b.hiddenPlan !== undefined) next.hiddenPlan = b.hiddenPlan === true || b.hiddenPlan === "on";
  if (b.verbatim !== undefined) next.verbatim = b.verbatim === true || b.verbatim === "on";
  if (b.verbatimBudget !== undefined) next.verbatimBudget = clamp(intOf(b.verbatimBudget, VERBATIM_BUDGET), VERBATIM_MIN, VERBATIM_MAX);
  if (b.verbatimMeaning !== undefined) next.verbatimMeaning = b.verbatimMeaning === true || b.verbatimMeaning === "on";
  if (b.farShare !== undefined) next.farShare = clamp(intOf(b.farShare, FAR_SHARE_PCT), FAR_SHARE_MIN, FAR_SHARE_MAX);
  if (b.turnsShown !== undefined) next.turnsShown = clamp(intOf(b.turnsShown, TURNS_SHOWN), TURNS_SHOWN_MIN, TURNS_SHOWN_MAX);
  // a max below the min follows the min
  if (intOf(next.arcSizeMax, 8) < intOf(next.arcSizeMin, 5)) next.arcSizeMax = intOf(next.arcSizeMin, 5);
  next.scene = { ...DEFAULT_CONFIG.scene, ...(isObj(stored.scene) ? stored.scene : {}) };
  const sc = { ...(isObj(b.scene) ? b.scene : {}), ...(b.scene_minMessages !== undefined ? { minMessages: b.scene_minMessages } : {}), ...(b.scene_maxMessages !== undefined ? { maxMessages: b.scene_maxMessages } : {}) };
  if (sc.minMessages !== undefined) next.scene.minMessages = clamp(intOf(sc.minMessages, 6), 1, 40);
  if (sc.maxMessages !== undefined) next.scene.maxMessages = clamp(intOf(sc.maxMessages, 40), 10, 200);
  if (next.scene.maxMessages < next.scene.minMessages) next.scene.maxMessages = next.scene.minMessages;
  for (const key of PROMPT_KEYS) {
    if (typeof b[key] !== "string") continue;
    if (isDefaultPrompt(key, b[key])) delete next[key];
    else next[key] = b[key].slice(0, 8000);
  }
  fsx.write(CONFIG_FILE, JSON.stringify(next, null, 2));
  return loadConfig(fsx);
}

/** Deletes the stored prompts (only `only` when it names one), returns loadConfig(fsx). */
export function resetPrompts(fsx, only) {
  const stored = storedConfig(fsx);
  for (const key of PROMPT_KEYS) if (!only || only === key) delete stored[key];
  fsx.write(CONFIG_FILE, JSON.stringify(stored, null, 2));
  return loadConfig(fsx);
}

/** Which prompts the user changed. */
export function customPrompts(fsx) {
  return PROMPT_KEYS.filter((key) => key in storedConfig(fsx));
}

// ---------- chat reading ----------
export function readChat(fsx, chatId) {
  const meta = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  if (!isObj(meta)) return null;
  // every part and the tail, in full shape (chat-store.js)
  return { meta, msgs: chatMessages(fsx, chatId, meta) };
}

/** The ACTIVE LINE array of message objects (role user|char, non-empty id, hidden !== true). */
export function activeLine(msgs) {
  return msgs.filter(
    (m) =>
      (m.role === "user" || m.role === "char") &&
      m.id !== undefined &&
      m.id !== null &&
      m.id !== "" &&
      m.hidden !== true,
  );
}

export function readDash(fsx, chatId) {
  return readJson(fsx, "dashboard/state/" + chatId + ".json", { snapshots: {} });
}

const JUMP_MINUTES = 360;
/** The place a snapshot's clock carries ("" when none). */
const placeOf = (snap) => (snap && isObj(snap.clock) ? str(snap.clock.place) : "");

/** The sensor rewords places ("east road" / "the road east"): same when one holds the other or they read alike. */
export function samePlace(a, b) {
  const x = normText(a).replace(/\s+/g, " ").trim();
  const y = normText(b).replace(/\s+/g, " ").trim();
  if (!x || !y) return true;
  if (x.includes(y) || y.includes(x)) return true;
  return diceSimilarity(x, y) >= 0.6;
}

export function snapOf(dash, msg) {
  if (!dash || !isObj(dash.snapshots)) return null;
  const key = msg.id + "#" + (Number.isFinite(msg.swipe) ? msg.swipe : 0);
  const s = dash.snapshots[key];
  return isObj(s) ? s : null;
}

// ---------- scenes ----------
function clockMinutes(clock) {
  if (!clock || !clock.time) return null;
  const [h, m] = String(clock.time).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const day = Number(clock.day) || 1;
  return (day - 1) * 1440 + h * 60 + m;
}

/** The marks (st.marks: message id pairs the reader set apart) as index ranges in the line; unknown ids and overlaps are left out. */
export function markRanges(line, marks) {
  const out = [];
  for (const m of arr(marks)) {
    if (!isObj(m)) continue;
    const fromIdx = line.findIndex((x) => x.id === m.from);
    const toIdx = line.findIndex((x) => x.id === m.to);
    if (fromIdx < 0 || toIdx < fromIdx) continue;
    out.push({ id: m.id, fromIdx, toIdx, title: str(m.title) });
  }
  out.sort((a, b) => a.fromIdx - b.fromIdx);
  return out.filter((r, i) => i === 0 || r.fromIdx > out[i - 1].toIdx);
}

/**
 * findScenes(line, dash, cfg, marks) -> [{ from, to, fromIdx, toIdx, count, kind, label, place, closed, open }]
 * Covers the whole line without gaps.
 */
export function findScenes(line, dash, cfg, marks) {
  if (!line.length) return [];
  const cfgScene = cfg.scene || DEFAULT_CONFIG.scene;
  const minMessages = clamp(cfgScene.minMessages, 1, 40);
  const maxMessages = clamp(cfgScene.maxMessages, 10, 200);
  const hasDash = dash && isObj(dash.snapshots) && Object.keys(dash.snapshots).length > 0;

  // Boundaries: a sensor flag, a new place, a clock jump of more than 6 hours. A new place or a
  // jump is a hard boundary (the chat header shows it too): the scene before it closes whatever
  // the length of the one after. A sensor flag alone is soft: a short scene behind it folds back.
  const bounds = new Set([0]);
  const hard = new Set();
  let prevClock = null;
  let prevPlace = null;
  let sawSnap = false;
  for (let i = 0; i < line.length; i++) {
    const snap = hasDash ? snapOf(dash, line[i]) : null;
    if (!snap) continue;
    sawSnap = true;
    const place = placeOf(snap);
    const minutes = clockMinutes(snap.clock);
    const placeChanged = !!(place && prevPlace && !samePlace(place, prevPlace));
    const timeJump = minutes !== null && prevClock !== null && Math.abs(minutes - prevClock) > JUMP_MINUTES;
    if (i > 0 && ((snap.scene && snap.scene.new === true) || placeChanged || timeJump)) bounds.add(i);
    if (i > 0 && (placeChanged || timeJump)) hard.add(i);
    if (place) prevPlace = place;
    if (minutes !== null) prevClock = minutes;
  }

  // no dashboard data: every maxMessages messages is a boundary
  if (!sawSnap) {
    for (let i = maxMessages; i < line.length; i += maxMessages) bounds.add(i);
  }

  // Scenes the reader marked (st.marks): each stands alone, whatever the sensor saw inside it and
  // however short it is. A boundary inside a marked range is dropped; its two ends become boundaries.
  const marked = markRanges(line, marks);
  for (const r of marked) {
    for (const b of [...bounds]) if (b > r.fromIdx && b <= r.toIdx) bounds.delete(b);
    if (r.fromIdx > 0) bounds.add(r.fromIdx);
    if (r.toIdx + 1 < line.length) bounds.add(r.toIdx + 1);
  }
  const isMarked = (r) => marked.some((m) => m.fromIdx === r.fromIdx && m.toIdx === r.toIdx);

  // Build raw scenes
  const raw = [];
  const boundArr = [...bounds].sort((a, b) => a - b);
  for (let i = 0; i < boundArr.length; i++) {
    const fromIdx = boundArr[i];
    const toIdx = i + 1 < boundArr.length ? boundArr[i + 1] - 1 : line.length - 1;
    if (toIdx < fromIdx) continue;
    raw.push({ fromIdx, toIdx });
  }
  if (!raw.length) raw.push({ fromIdx: 0, toIdx: line.length - 1 });

  // Merge short scenes into previous (only those a sensor flag alone started); a short first scene (a greeting) joins the next one
  const merged = [];
  for (const r of raw) {
    const len = r.toIdx - r.fromIdx + 1;
    const own = isMarked(r);
    // a marked scene is never folded into the one before it, and nothing is folded into it
    if (len < minMessages && merged.length && !own && !hard.has(r.fromIdx) && !merged[merged.length - 1].marked) {
      merged[merged.length - 1].toIdx = r.toIdx;
    } else {
      merged.push({ ...r, marked: own });
    }
  }
  if (merged.length > 1 && !merged[0].marked && !merged[1].marked && merged[0].toIdx - merged[0].fromIdx + 1 < minMessages) {
    merged[1].fromIdx = merged[0].fromIdx;
    merged.shift();
  }

  // Split long scenes into parts
  const scenes = [];
  for (const r of merged) {
    const len = r.toIdx - r.fromIdx + 1;
    if (len > maxMessages) {
      // whole parts from the scene's start, the rest in the last one. Parts of equal size moved their borders with every
      // message a growing scene got, so each border left a small chapter: 54 to 82 of them for 600 messages (#691)
      for (let fromIdx = r.fromIdx; fromIdx <= r.toIdx; fromIdx += maxMessages) {
        scenes.push({ fromIdx, toIdx: Math.min(r.toIdx, fromIdx + maxMessages - 1), kind: "part", whole: r.fromIdx, marked: r.marked === true });
      }
    } else {
      scenes.push({ fromIdx: r.fromIdx, toIdx: r.toIdx, kind: "scene", marked: r.marked === true });
    }
  }

  // Finalize scenes
  const result = [];
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const from = line[s.fromIdx].id;
    const to = line[s.toIdx].id;
    const count = s.toIdx - s.fromIdx + 1;
    // label: the first sensor label in the scene (a greeting has no snapshot), else the place;
    // place: of the last snapshot in the scene
    let label = "";
    let firstPlace = "";
    let lastPlace = null;
    for (let j = s.fromIdx; j <= s.toIdx; j++) {
      const snap = snapOf(dash, line[j]);
      if (!label && snap && snap.scene && str(snap.scene.label)) label = cut(snap.scene.label, 80);
      const p = snap ? placeOf(snap) : "";
      if (!p) continue;
      if (!firstPlace) firstPlace = p;
      lastPlace = p;
    }
    if (!label) label = firstPlace;
    // closed: a later scene exists. A later scene shorter than minMessages would have merged
    // into this one, so the boundary is settled. recentMessages only decides what the prompt
    // keeps word for word; a chapter may be written while its messages are still recent.
    // a scene the reader marked is closed at once, even at the end of the chat
    const closed = i < scenes.length - 1 || s.marked === true;
    result.push({
      from,
      to,
      fromIdx: s.fromIdx,
      toIdx: s.toIdx,
      count,
      kind: s.kind,
      label,
      place: lastPlace,
      closed,
      open: false,
      marked: s.marked === true,
      // the parts of one long scene name the message it began at
      ...(s.kind === "part" ? { whole: s.whole } : {}),
    });
  }
  // Mark the last scene as open
  if (result.length) result[result.length - 1].open = true;
  return result;
}

/**
 * Where a chapter sits in the line: { fromIdx, toIdx, orphan, partial }.
 * orphan: its first message is gone (no range). partial: its last message is gone,
 * the range then runs count messages from the first one.
 */
export function rangeOf(ch, line) {
  const at = (id) => line.findIndex((m) => m.id === id);
  const fromIdx = ch && ch.from ? at(ch.from) : -1;
  if (fromIdx < 0) return { fromIdx: -1, toIdx: -1, orphan: true, partial: false };
  const toAt = at(ch.to);
  if (toAt >= fromIdx) return { fromIdx, toIdx: toAt, orphan: false, partial: false };
  return { fromIdx, toIdx: Math.min(line.length - 1, fromIdx + Math.max(1, Number(ch.count) || 1) - 1), orphan: false, partial: true };
}

/**
 * A chapter the user edited keeps the ids of its messages (`ids`): when its last ones are deleted it ends at the last one left. By
 * its count alone it would lie over the messages after it, and nobody would tell those (#691). True when it changed.
 */
function fitEdited(ch, line) {
  if (!isObj(ch) || ch.edited !== true) return false;
  const r = rangeOf(ch, line);
  if (r.orphan) return false;
  if (!r.partial) {
    const ids = line.slice(r.fromIdx, r.toIdx + 1).map((m) => m.id);
    if (Array.isArray(ch.ids) && ch.ids.length === ids.length && ids.every((id, i) => id === ch.ids[i])) return false;
    ch.ids = ids;
    return true;
  }
  if (!Array.isArray(ch.ids)) return false;
  const mine = new Set(ch.ids);
  let last = r.fromIdx;
  for (let i = r.fromIdx; i <= r.toIdx; i++) if (mine.has(line[i].id)) last = i;
  ch.to = line[last].id;
  ch.count = last - r.fromIdx + 1;
  ch.ids = line.slice(r.fromIdx, last + 1).map((m) => m.id);
  return true;
}

/** A chapter whose messages changed (or went missing) is stale. True when any chapter changed. */
export function markStale(st, line, checked) {
  let changed = false;
  for (const ch of st.chapters) {
    // the user wrote it: it stays until the user rewrites or deletes it (else the cut would stop there)
    if (ch.edited === true) continue;
    const r = rangeOf(ch, line);
    let stale = r.orphan || r.partial;
    if (!stale) {
      const covered = line.slice(r.fromIdx, r.toIdx + 1);
      // a chapter checked before against these very closed parts of the chat needs no second reading of them
      const key = checked ? partsKeyOf(covered) : "";
      if (!key || checked.get(ch) !== key) {
        stale = chapterSig(covered) !== ch.sig;
        if (!stale && key) checked.put(ch, key);
      }
    }
    if (stale && !ch.stale) {
      ch.stale = true;
      changed = true;
    }
  }
  return changed;
}

/**
 * The closed parts a run of messages lies in, with their revs and how many messages ("1:3,2:1/80"), or "" when one of
 * them is in the live tail or the chat has no parts (chat-store.js `chatOrigin`). A part changes only with its rev, so
 * a chapter checked once against these parts has the same text until the key changes.
 */
function partsKeyOf(msgs) {
  const parts = [];
  for (const m of msgs) {
    const o = chatOrigin(m);
    if (!o) return "";
    const k = o.n + ":" + o.rev;
    if (parts[parts.length - 1] !== k) parts.push(k);
  }
  return parts.length ? parts.join(",") + "/" + msgs.length : "";
}
/** The chapters this device checked against unchanged closed parts (`.cache/litopys/checked/<chatId>.json`, no git or sync). */
function checkedChapters(fsx, chatId) {
  const rel = ".cache/litopys/checked/" + chatId + ".json";
  let data = null;
  let dirty = false;
  const load = () => {
    if (data) return data;
    data = readJson(fsx, rel, null);
    if (!isObj(data) || data.v !== 1 || !isObj(data.chapters)) data = { v: 1, chapters: {} };
    return data;
  };
  const name = (ch) => str(ch.id) + "#" + str(ch.sig);
  return {
    get: (ch) => load().chapters[name(ch)],
    put: (ch, key) => {
      load().chapters[name(ch)] = key;
      dirty = true;
    },
    save: () => {
      if (!dirty) return;
      dirty = false;
      try {
        fsx.write(rel, JSON.stringify(data));
      } catch {
        /* a cache: the next tick checks again */
      }
    },
  };
}

/**
 * M3b item 2: the covered count of a chat line. A chapter counts from index 0
 * while it is not stale and not orphan; a merged chapter counts. A gap or a
 * stale/orphan chapter stops the coverage. Chapters past a gap do not count.
 */
export function coveredCount(st, line) {
  if (!st || !Array.isArray(st.chapters) || !Array.isArray(line) || !line.length) return 0;
  const ranges = st.chapters
    .filter((ch) => isObj(ch) && (ch.stale !== true || ch.edited === true))
    .map((ch) => ({ ...rangeOf(ch, line), edited: ch.edited === true }))
    .concat(skipRanges(st, line))
    .filter((r) => !r.orphan && (!r.partial || r.edited))
    .sort((a, b) => a.fromIdx - b.fromIdx);
  let covered = 0;
  for (const r of ranges) {
    if (r.fromIdx > covered) break;
    if (r.toIdx + 1 > covered) covered = r.toIdx + 1;
  }
  return Math.min(covered, line.length);
}

/** The ends (count of line messages up to the end of a chapter) of the chapters covering the line from its
 *  start without a gap, ascending: where a whole scene ends. Same coverage rules as coveredCount. */
export function sceneEnds(st, line) {
  if (!st || !Array.isArray(st.chapters) || !Array.isArray(line) || !line.length) return [];
  const ranges = st.chapters
    .filter((ch) => isObj(ch) && (ch.stale !== true || ch.edited === true))
    .map((ch) => ({ ...rangeOf(ch, line), edited: ch.edited === true }))
    .concat(skipRanges(st, line))
    .filter((r) => !r.orphan && (!r.partial || r.edited))
    .sort((a, b) => a.fromIdx - b.fromIdx);
  let covered = 0;
  const ends = new Set();
  for (const r of ranges) {
    if (r.fromIdx > covered) break;
    if (r.toIdx + 1 > covered) covered = r.toIdx + 1;
    ends.add(Math.min(r.toIdx + 1, line.length));
  }
  return [...ends].sort((a, b) => a - b);
}

/** The most and the least `recentTokens` may be set to (0 = off). */
const RECENT_TOKENS_MIN = 500;
const RECENT_TOKENS_MAX = 400000;
/**
 * How many of the newest messages stay in the prompt as the direct tail (#283): `recentMessages`, or, when `recentTokens` is
 * set, as many of the newest as fit that many tokens (at least 2, at most 200), so a long turn and a one-liner no longer weigh
 * the same. A copy of the rule is in plugins/engine (`litopysRecent`); change both.
 */
export function recentCount(line, cfg) {
  const fixed = (cfg && cfg.recentMessages) || DEFAULT_CONFIG.recentMessages;
  const budget = Number(cfg && cfg.recentTokens);
  if (!(budget > 0)) return fixed;
  let used = 0;
  let n = 0;
  for (let i = line.length - 1; i >= 0 && n < 200; i--) {
    used += estimateTokens(str(line[i] && line[i].text)) + 4;
    if (used > budget && n >= 2) break;
    n++;
  }
  return Math.max(2, n);
}

/**
 * M3b item 2: the cut count = covered, at most line.length - recentMessages. In cutMode "scenes" it is
 * the end of the last whole scene that leaves sceneKeep messages after it (a scene goes whole or not at all).
 */
export function cutCount(st, line, cfg) {
  if (cfg && cfg.cutMode === "scenes") {
    const limit = line.length - clamp(cfg.sceneKeep, 2, SCENE_KEEP_MAX);
    const ends = sceneEnds(st, line).filter((e) => e <= limit);
    return ends.length ? ends[ends.length - 1] : 0;
  }
  const covered = coveredCount(st, line);
  const recent = recentCount(line, cfg);
  const limit = Math.max(0, line.length - recent);
  return Math.max(0, Math.min(covered, limit));
}


/**
 * The oldest closed scene that needs a chapter: { scene, replaces, absorbs? } or null.
 * A scene has a chapter when one overlaps it. A stale chapter of kind scene or part (not
 * merged, not edited) is rebuilt in place, over the messages no other chapter tells; `absorbs` are the other stale
 * chapters inside that stretch, which the new one replaces too (#691). A merged chapter (the old summary) ends
 * mid-scene: the part of the scene after it still gets its own chapter.
 * `model`: the model that would write it; a scene that model refused (`st.refused`) is passed over.
 */
export function pickWork(st, line, dash, cfg, model) {
  return workList(st, line, dash, cfg, 1, model)[0] || null;
}

/** M4a: how many closed scenes still wait for a chapter (the "next" of the worker line). */
export function countWork(st, line, dash, cfg, model) {
  return workList(st, line, dash, cfg, Infinity, model).length;
}

/**
 * Where the user deleted a chapter and asked to keep it gone (st.skipScenes, message ids): the
 * worker never chapters those messages again, and the cut counts them as held, or the cut
 * would stop there for good.
 */
export function skipRanges(st, line) {
  const out = [];
  for (const s of arr(st && st.skipScenes)) {
    if (!isObj(s)) continue;
    const fromIdx = line.findIndex((m) => m.id === s.from);
    if (fromIdx < 0) continue;
    let toIdx = line.findIndex((m) => m.id === s.to);
    if (toIdx < fromIdx) toIdx = Math.min(line.length - 1, fromIdx + Math.max(1, Number(s.count) || 1) - 1);
    out.push({ fromIdx, toIdx, orphan: false, partial: false });
  }
  return out;
}

function workList(st, line, dash, cfg, limit, model) {
  const ranges = st.chapters.map((ch) => ({ ch, r: rangeOf(ch, line) })).filter((x) => !x.r.orphan);
  const skips = skipRanges(st, line);
  const out = [];
  const add = (work) => {
    if (!isRefused(st, work.scene, line, model)) out.push(work);
  };
  const part = (scene, fromIdx, toIdx) => ({ ...scene, from: line[fromIdx].id, to: line[toIdx].id, fromIdx, toIdx, count: toIdx - fromIdx + 1 });
  const size = cfg.scene || DEFAULT_CONFIG.scene;
  const min = clamp(size.minMessages, 1, 40);
  const max = clamp(size.maxMessages, 10, 200);
  // every run of a closed scene that no usable chapter tells and the user did not leave out gets a chapter, or the cut would stop
  // there for good; a stale chapter in the run is replaced
  const usable = [...ranges.filter((x) => x.ch.kind === "merged" || !x.ch.stale || x.ch.edited).map((x) => x.r), ...skips];
  const old = ranges.filter((x) => x.ch.kind !== "merged" && x.ch.stale && !x.ch.edited);
  const put = ({ scene, fromIdx, toIdx }) => {
    const over = old.filter((x) => x.r.fromIdx <= toIdx && x.r.toIdx >= fromIdx);
    const target = over.find((x) => x.r.fromIdx === fromIdx && x.r.toIdx === toIdx) || over[0];
    const absorbs = over.filter((x) => x !== target && x.r.fromIdx >= fromIdx && x.r.toIdx <= toIdx).map((x) => x.ch.id);
    add({ scene: fromIdx === scene.fromIdx && toIdx === scene.toIdx ? scene : part(scene, fromIdx, toIdx), replaces: target ? target.ch.id : null, ...(absorbs.length ? { absorbs } : {}) });
  };
  const scenes = findScenes(line, dash, cfg, st.marks);
  let held = null;
  for (const scene of scenes) {
    if (out.length >= limit) break;
    const runs = untoldRuns(scene, usable);
    // the parts of one long scene are cut by number, not by meaning: after a deletion a chapter lies over a border and leaves a
    // few messages on each side of it, which go together
    if (held) {
      const next = runs[0];
      const count = next ? next.toIdx - held.fromIdx + 1 : 0;
      const small = next && Math.min(held.toIdx - held.fromIdx + 1, next.toIdx - next.fromIdx + 1) < min;
      if (next && scene.closed && scene.whole === held.scene.whole && next.fromIdx === held.toIdx + 1 && count <= (small ? max + min : max)) runs[0] = { fromIdx: held.fromIdx, toIdx: next.toIdx };
      // a few messages before a part that is still open wait for it
      else if (scene.closed || scene.whole !== held.scene.whole || held.toIdx - held.fromIdx + 1 >= min || !next || next.fromIdx !== held.toIdx + 1 || old.some((x) => x.r.fromIdx <= held.toIdx && x.r.toIdx >= held.fromIdx)) put(held);
      held = null;
      if (out.length >= limit) break;
    }
    if (!scene.closed) break;
    const last = runs[runs.length - 1];
    for (const run of runs) {
      if (run === last && scene.kind === "part" && run.toIdx === scene.toIdx) held = { scene, ...run };
      else put({ scene, ...run });
    }
  }
  if (held && out.length < limit) put(held);
  return out;
}

/** The runs of a scene's messages that none of these index ranges holds, in order. */
function untoldRuns(scene, ranges) {
  const near = ranges.filter((r) => r.fromIdx <= scene.toIdx && r.toIdx >= scene.fromIdx).sort((a, b) => a.fromIdx - b.fromIdx);
  const runs = [];
  let i = scene.fromIdx;
  for (const r of near) {
    if (r.fromIdx > i) runs.push({ fromIdx: i, toIdx: r.fromIdx - 1 });
    i = Math.max(i, r.toIdx + 1);
  }
  if (i <= scene.toIdx) runs.push({ fromIdx: i, toIdx: scene.toIdx });
  return runs;
}

// ---------- a scene the model will not write (#691) ----------
// st.refused = [{ from, to, sig, n, at, model, error }]: the closed scenes whose request brought no chapter, with how many
// times. After SCENE_TRIES the worker goes on to the next scene and this one waits for the reader's Retry, for an edit of its
// messages (`sig`) or for another model. A failure of the connection is no refusal: it is not counted, and the worker waits. A
// request that ran out of time may be either, so it has a longer count of its own (`slow`, SLOW_TRIES).
export const SCENE_TRIES = 3;
export const SLOW_TRIES = 6;
const DECLINED = /moderat|flagged|safety|prohibit|content.?(?:policy|filter)|usage polic|harmful|sensitive|refus(?:al|ed to|es)|recitation/i;
const SLOW = /time(?:d)?[ -]?out|\b(?:408|504|524)\b|deadline/i;
const OUTAGE = /rate.?limit|too many requests|\b(?:401|402|403|408|429|5\d\d)\b|abort|network|fetch failed|socket|econn|enotfound|resolve host|overloaded|unavailable|unauthorized|api key|credit|quota|billing|no model|not configured/i;
const refusedOf = (st, scene) => arr(st && st.refused).find((x) => isObj(x) && x.from === scene.from && x.to === scene.to);
const gaveUp = (x) => isObj(x) && (Number(x.n) >= SCENE_TRIES || Number(x.slow) >= SLOW_TRIES);
/** What a failed request says of its scene: "declined" (no chapter came, or a filter stopped it), "slow" (out of time) or "" (the connection, the key, the balance: nothing about the scene). */
export function failureOf(error) {
  const e = str(error);
  if (!e || DECLINED.test(e)) return "declined";
  if (SLOW.test(e)) return "slow";
  return OUTAGE.test(e) ? "" : "declined";
}
const sceneSig = (scene, line) => chapterSig(line.slice(scene.fromIdx, scene.toIdx + 1));
function isRefused(st, scene, line, model) {
  const x = refusedOf(st, scene);
  return gaveUp(x) && x.sig === sceneSig(scene, line) && (!model || !x.model || x.model === model);
}
/** One more request for this scene that brought no chapter; `why` as `failureOf` says. */
function noteRefused(st, scene, line, message, model, now, why) {
  const was = refusedOf(st, scene);
  const sig = sceneSig(scene, line);
  const same = !!was && was.sig === sig && was.model === str(model);
  const n = (same && Number(was.n)) || 0;
  const slow = (same && Number(was.slow)) || 0;
  const here = new Set(line.map((m) => m.id));
  // no limit on how many wait: one dropped from the list would be asked again for ever
  st.refused = arr(st.refused).filter((x) => isObj(x) && x !== was && here.has(x.from) && here.has(x.to));
  st.refused.push({ from: scene.from, to: scene.to, sig, n: why === "slow" ? n : n + 1, ...(why === "slow" || slow ? { slow: why === "slow" ? slow + 1 : slow } : {}), at: now, model: str(model), error: cut(str(message), 200) });
}
/** The scenes given up on as they stand now, with message numbers, for the view. */
function refusedView(st, line, model) {
  const out = [];
  for (const x of arr(st && st.refused)) {
    if (!isObj(x)) continue;
    const fromIdx = line ? line.findIndex((m) => m.id === x.from) : -1;
    const toIdx = line ? line.findIndex((m) => m.id === x.to) : -1;
    if (line ? fromIdx < 0 || toIdx < fromIdx || !isRefused(st, { from: x.from, to: x.to, fromIdx, toIdx }, line, model) : !gaveUp(x)) continue;
    out.push({ from: str(x.from), to: str(x.to), fromNo: fromIdx + 1, toNo: toIdx + 1, tries: Math.max(Number(x.n) || 0, Number(x.slow) || 0), at: Number(x.at) || 0, error: str(x.error) });
  }
  return out;
}

// ---------- the entity registry (#240): a person keeps one name across Litopys, the World DM and the Dashboard ----------
/** One name per person: a function that lower-cases a name, or its canonical form through the registry's canon. */
const keyOf = (canon) => (typeof canon === "function" ? (n) => str(canon(str(n))).toLowerCase() : (n) => str(n).toLowerCase());

// ---------- groups of people (#184 P7): a faction, a region ----------
/** A fact's `knownBy` may name a whole group by its token: "group:" and the slug of the group's name. */
const GROUP_PREFIX = "group:";
export const isGroupToken = (k) => typeof k === "string" && k.toLowerCase().startsWith(GROUP_PREFIX);
/** "Guild of Ravens" -> "group:guild-of-ravens"; "" when the name has no letter or digit. */
export function groupToken(name) {
  const slug = str(name).normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
  return slug ? GROUP_PREFIX + slug : "";
}
/** A card tag that makes its character a member: "group: Guild of Ravens" or "faction: Guild of Ravens". */
const GROUP_TAG = /^\s*(?:group|faction)\s*:\s*(.{1,60}?)\s*$/i;
const GROUP_SHOWN = 6;
const GROUP_PEOPLE_SHOWN = 8;

/**
 * The groups of a chat and who belongs to them: a card tag "group: <name>" (or "faction: <name>") puts that card's character in
 * the group, and a World DM record of kind group or place with `members` lists people by name. The same name is the same
 * group wherever it is written. Names are compared as `canon` says (the registry), like every other knownBy name. Read only;
 * null when the chat has no group.
 */
export function chatGroups(fsx, chatId, meta, canon) {
  const key = keyOf(canon);
  const byToken = new Map();
  const put = (groupName, member) => {
    const token = groupToken(groupName);
    const k = key(member);
    if (!token || !k) return;
    let g = byToken.get(token);
    if (!g) byToken.set(token, (g = { token, name: cut(str(groupName), 60), members: new Map() }));
    if (!g.members.has(k)) g.members.set(k, str(member));
  };
  for (const { card } of chatCards(fsx, meta)) {
    const names = [...cardNamesOf(card)];
    for (const tag of arr(isObj(card) ? card.tags : [])) {
      const m = GROUP_TAG.exec(str(tag));
      if (m) for (const n of names) put(m[1], n);
    }
  }
  if (SAFE_ID.test(str(chatId))) {
    const world = readJson(fsx, "world/state/" + chatId + ".json", null);
    for (const e of arr(isObj(world) ? world.entities : [])) {
      if (!isObj(e) || (e.kind !== "group" && e.kind !== "place") || e.status === "past" || !Array.isArray(e.members)) continue;
      for (const m of e.members) put(e.name, m);
    }
  }
  if (!byToken.size) return null;
  const list = [...byToken.values()];
  return {
    has: (token) => byToken.has(str(token).toLowerCase()),
    nameOf: (token) => (byToken.get(str(token).toLowerCase()) || {}).name || "",
    /** the keyed names of a group's members */
    membersOf: (token) => new Set((byToken.get(str(token).toLowerCase()) || { members: new Map() }).members.keys()),
    /** the display names of a group's members */
    peopleOf: (token) => [...(byToken.get(str(token).toLowerCase()) || { members: new Map() }).members.values()],
    /** the tokens of the groups that have a member among these keyed names */
    tokensFor: (keys) => new Set(list.filter((g) => [...g.members.keys()].some((k) => keys.has(k))).map((g) => g.token)),
    /** the groups that have a member among these keyed names, for the worker's list */
    listFor: (keys) => list.filter((g) => [...g.members.keys()].some((k) => keys.has(k))).slice(0, GROUP_SHOWN).map((g) => ({ token: g.token, name: g.name, people: [...g.members.values()].slice(0, GROUP_PEOPLE_SHOWN) })),
  };
}

/** A knownBy entry as people read it: a group token as "Guild of Ravens (group)", any other name as written. */
export function groupLabel(k, groups) {
  if (!isGroupToken(k)) return k;
  const name = groups && groups.nameOf(k);
  return name ? name + " (group)" : str(k).slice(GROUP_PREFIX.length) + " (group)";
}

/** The same name once (case-insensitive), first spelling kept. */
function dedupeNames(list) {
  const seen = new Set();
  return list.filter((n) => !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
}

/**
 * name -> the canonical name of the person it means, through the chat's registry: the user's names give the user's name as
 * Litopys writes it (`userName`), a person the Dashboard's display name for the id (`ids` = its `personIds`) else the
 * registry's name. "world", "all", the empty name and a name no person answers to stay as written. Nothing is written.
 */
export function makeCanon(reg, { userName, ids } = {}) {
  if (!isObj(reg) || !Array.isArray(reg.entities)) return (n) => str(n);
  const memo = new Map();
  const idLike = /^(?:user|[pol]\d+)$/;
  const display = (e) => {
    if (e.id === "user") return str(userName) || e.name;
    if (isObj(ids)) {
      for (const [k, v] of Object.entries(ids)) {
        if (typeof v === "string" && !idLike.test(k)) {
          const t = regGet(reg, v);
          if (t && t.id === e.id) return k;
        }
        if (typeof v === "string" && idLike.test(k)) {
          const t = regGet(reg, k);
          if (t && t.id === e.id) return v;
        }
      }
    }
    return e.name;
  };
  return (name) => {
    const s = str(name);
    const low = s.toLowerCase();
    if (!s || low === "world" || low === "all") return s;
    if (memo.has(low)) return memo.get(low);
    const r = resolveName(reg, s, "person");
    const e = r && r.id ? regGet(reg, r.id) : null;
    const out = e ? display(e) : s;
    memo.set(low, out);
    return out;
  };
}

/** The member cards of a chat as { id, card }, for seeding the registry. */
function chatCards(fsx, meta) {
  const ids = [];
  if (meta && meta.groupId) for (const id of arr((readJson(fsx, "groups/" + str(meta.groupId) + ".json", null) || {}).memberIds)) ids.push(str(id));
  else if (meta && meta.characterId) ids.push(str(meta.characterId));
  const out = [];
  for (const id of ids) {
    if (!SAFE_ID.test(id)) continue;
    const card = readJson(fsx, "characters/" + id + "/card.json", null);
    if (isObj(card)) out.push({ id, card });
  }
  return out;
}

/**
 * The canon function of a chat. The registry file is the Dashboard's and the World DM's too: it is only read, except that a
 * chat with no registry yet (or `seed`, on the write path) gets the cards' people and the persona added (regSeed is
 * idempotent, saved only when it changed something). Litopys never makes a person of a name it only meets.
 */
export function litCanon(fsx, chatId, meta, dash, seed) {
  try {
    const reg = regLoad(fsx, chatId);
    if (seed || !reg.entities.length) {
      const before = JSON.stringify(reg);
      const doc = (meta && SAFE_ID.test(str(meta.personaId)) ? readJson(fsx, "personas/" + str(meta.personaId) + ".json", null) : null) || {};
      regSeed(reg, { cards: chatCards(fsx, meta), personaName: str(meta && meta.userName) || str(doc.name), personaText: str(doc.description) });
      if (JSON.stringify(reg) !== before) regSave(fsx, reg);
    }
    const d = isObj(dash) ? dash : readDash(fsx, chatId);
    const canon = makeCanon(reg, { userName: meta && meta.userName, ids: isObj(d) && isObj(d.personIds) ? d.personIds : null });
    // the chat's groups ride on the canon: "who is this person" and "which groups is this person in" are one lookup (#184 P7)
    try {
      const groups = chatGroups(fsx, chatId, meta, canon);
      if (groups) canon.groups = groups;
    } catch {}
    return canon;
  } catch {
    return (n) => str(n);
  }
}

/** The scene's character names: message names + user + present names from snapshots. */
export function sceneNames(scene, line, dash, meta) {
  const names = new Set();
  for (let i = scene.fromIdx; i <= scene.toIdx; i++) {
    const m = line[i];
    if (m.name) names.add(m.name);
    if (dash && isObj(dash.snapshots)) {
      const snap = snapOf(dash, m);
      if (snap && Array.isArray(snap.present)) {
        for (const p of snap.present) if (typeof p === "string") names.add(p);
      }
    }
  }
  if (meta && meta.userName) names.add(meta.userName);
  return [...names];
}

/**
 * The named characters of a scene besides the player (#99): who could have a recollection of it. The player's own
 * name and the voice of the story (a narrator, a group in narrator mode: `notCast`) are left out. Fewer than two
 * means there is no one to tell a different story from, so the worker is not asked.
 */
export function sceneCast(scene, line, dash, meta, notCast = [], canon) {
  const nm = typeof canon === "function" ? (n) => str(canon(str(n))) : (n) => str(n);
  // a name the Dashboard's user removed from the cast is no one to remember the scene either
  const skip = new Set([...NOT_A_CAST, ...arr(notCast).map((n) => str(n).toLowerCase()), ...arr(dash && dash.removed).map((n) => str(n).toLowerCase())]);
  const userNames = new Set();
  if (meta && str(meta.userName)) userNames.add(str(meta.userName).toLowerCase());
  for (let i = scene.fromIdx; i <= scene.toIdx; i++) if (line[i] && line[i].role === "user" && str(line[i].name)) userNames.add(str(line[i].name).toLowerCase());
  const seen = new Set();
  const out = [];
  for (const n of sceneNames(scene, line, dash, meta)) {
    const own = str(n).toLowerCase();
    const key = nm(n).toLowerCase();
    if (!key || skip.has(own) || skip.has(key) || userNames.has(own) || userNames.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(nm(n));
  }
  return out;
}

/** item 6: returns the request object for host.llm.request. */
/** {{user}} and {{char}} (case-insensitive, spaces inside the braces allowed) in text that goes to a helper model as
 *  input. An empty name leaves its macro raw. Comments, variable reads and writes, {{newline}}, {{trim}} and {{random}} are settled (#283); other macros stay raw. Copied from plugins/relations, world, letters,
 *  agents (#156); test/rp-helper-names.test.ts keeps the copies equal. */
export function expandNames(text, userName, charName) {
  if (typeof text !== "string" || text.indexOf("{{") < 0) return text;
  const u = typeof userName === "string" ? userName.trim() : "";
  const c = typeof charName === "string" ? charName.trim() : "";
  let out = text;
  if (u) out = out.replace(/\{\{\s*user\s*\}\}/gi, () => u);
  if (c) out = out.replace(/\{\{\s*char\s*\}\}/gi, () => c);
  // macros with nothing for a helper to read (#283): comments, variable writes and reads (their values live in the preset, which
  // a helper call does not carry), line breaks and random picks (the first choice) are settled here, so the helper does not read
  // `{{getvar::mood}}` as story text. {{if}} blocks and the other macros stay raw.
  out = out
    .replace(/\{\{\s*\/\/[\s\S]*?\}\}/g, "")
    .replace(/\{\{\s*(?:setvar|setglobalvar|addvar|addglobalvar|incvar|decvar|getvar|getglobalvar)\s*::[^{}]*\}\}/gi, "")
    .replace(/\{\{\s*(?:trim|noop)\s*\}\}/gi, "")
    .replace(/\{\{\s*newline\s*\}\}/gi, "\n")
    .replace(/\{\{\s*(?:random|pick)\s*::([^{}]*)\}\}/gi, (_m, a) => a.split("::")[0].trim())
    .replace(/\{\{\s*(?:random|pick)\s*:([^:{}][^{}]*)\}\}/gi, (_m, a) => a.split(",")[0].trim());
  return out;
}

/** The names {{user}} and {{char}} stand for in a helper request: the persona, and the card only in a solo chat (#156). */
export function helperNames(fsx, meta) {
  const m = meta && typeof meta === "object" ? meta : {};
  let user = str(m.userName);
  if (!user && SAFE_ID.test(str(m.personaId))) user = str((readJson(fsx, "personas/" + str(m.personaId) + ".json", null) || {}).name);
  const solo = new Set([str(m.characterId), ...arr(m.characterIds).map(str)].filter(Boolean));
  let char = "";
  if (!m.groupId && solo.size === 1 && SAFE_ID.test([...solo][0])) {
    const card = readJson(fsx, "characters/" + [...solo][0] + "/card.json", null);
    char = isObj(card) ? str(card.name) || (isObj(card.data) ? str(card.data.name) : "") : "";
  }
  return { user, char };
}

/** M4d: words in a text (letters and digits between spaces), for the chapter size check. */
export function wordCount(text) {
  return String(text || "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** The words of the messages a scene covers. */
export function sceneWords(line, scene) {
  let n = 0;
  for (let i = scene.fromIdx; i <= scene.toIdx && i < line.length; i++) n += wordCount(line[i] && line[i].text);
  return n;
}

/** M4d: a chapter longer than the messages it replaces saves nothing; retried once at a third of their words. */
export function sizeLimit(line, scene) {
  return Math.max(20, Math.ceil(sceneWords(line, scene) / 3));
}

/**
 * The regex scripts of "regex/", parsed (a script that does not parse is left out). One host call for all of them when the engine has
 * `fs.readMany` (Molfar.Vertep#432: 161 scripts read one call each cost about half a second a pass; one call costs 35 ms), else one
 * call each, as before.
 */
function readRegexFilesL(fsx, names) {
  const paths = names.map((f) => "regex/" + f);
  let texts = null;
  if (typeof fsx.readMany === "function") { try { texts = fsx.readMany(paths); } catch {} }
  if (!Array.isArray(texts) || texts.length !== paths.length) texts = paths.map((p) => { try { return fsx.read(p); } catch { return null; } });
  return texts.map((t) => { try { return t == null ? null : JSON.parse(t); } catch { return null; } }).filter(Boolean);
}


/** The story as the model reads it. A preset hides blocks of a reply (a plan, an inner voice, a log) with prompt-only
 *  regex scripts that delete them; a cut of a reply must not spend its characters on those. Returns (text, role) -> text
 *  for one chat. Only scripts that replace a match with nothing are run (no macros, no depth limits), the stored text
 *  never changes. */
export function storyView(fsx, meta) {
  const m = meta && typeof meta === "object" ? meta : {};
  const chars = [m.characterId, ...(Array.isArray(m.characterIds) ? m.characterIds : [])].filter(Boolean);
  const inScope = (s) => {
    const sc = s.scope || "global";
    if (sc === "global") return true;
    if (!s.scopeTargetId) return false;
    if (sc === "chat") return s.scopeTargetId === m.id;
    if (sc === "character") return chars.includes(s.scopeTargetId);
    if (sc === "preset") return s.scopeTargetId === (m.presetId || "default");
    return false;
  };
  // the prompt stage: a script with the promptOnly flag, or one saved before the flags that listed "prompt"
  const forPrompt = (s) => {
    if (typeof s.promptOnly === "boolean" || typeof s.markdownOnly === "boolean") return s.promptOnly === true;
    const pl = Array.isArray(s.placement) ? s.placement : [];
    return !pl.includes("display") || pl.includes("prompt");
  };
  const wheres = (s) => (Array.isArray(s.placement) ? s.placement : []);
  let found = [];
  try {
    found = readRegexFilesL(fsx, fsx.list("regex").filter((f) => f.endsWith(".json")));
  } catch { return (text) => text; }
  const compiled = [];
  for (const s of found) {
    if (s.disabled || !inScope(s) || !forPrompt(s)) continue;
    if (String(s.replaceString ?? "") !== "" || (s.macroMode && s.macroMode !== "none")) continue;
    if ((s.minDepth != null && s.minDepth >= 0) || (s.maxDepth != null && s.maxDepth >= 0)) continue;
    const find = String(s.findRegex ?? "");
    if (!find || find.length > 500) continue;
    try { compiled.push({ re: new RegExp(find, s.flags || "g"), where: wheres(s) }); } catch {}
  }
  if (!compiled.length) return (text) => text;
  return (text, role) => {
    const place = role === "user" ? "user_input" : "ai_output";
    let out = String(text).slice(0, 20000);
    for (const c of compiled) {
      if (c.where.length && !c.where.includes(place)) continue;
      c.re.lastIndex = 0;
      out = out.replace(c.re, "");
    }
    return out;
  };
}

/** The content words of a text as 5-letter prefixes (an ending does not matter). */
const heldStems = (text) => [...new Set(String(text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)))];

/** Does the text say what a held text says? At least two shared content words and half of the shorter one's. */
function saysHeld(text, held) {
  const a = heldStems(text);
  const b = new Set(heldStems(held));
  const shared = a.filter((w) => b.has(w)).length;
  return shared >= 2 && shared >= Math.ceil(Math.min(a.length, b.size) * 0.5);
}

/**
 * #184 P3: the open leak hits (the Dashboard's, answered by nobody yet) of the replies in this scene:
 * [{ who, texts }] with the secret and the quote. What the leaking character did in the reply is not canon.
 */
export function heldLeaks(dash, line, scene) {
  if (!dash || !isObj(dash.leaks) || !scene) return [];
  const keys = new Set();
  for (let i = scene.fromIdx; i <= scene.toIdx && i < line.length; i++) {
    const m = line[i];
    if (m) keys.add(m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0));
  }
  const out = [];
  for (const [key, rec] of Object.entries(dash.leaks)) {
    if (!keys.has(key) || !isObj(rec)) continue;
    for (const it of arr(rec.items)) if (isObj(it) && it.status === "open" && str(it.who)) out.push({ who: str(it.who), texts: [str(it.text), str(it.quote)].filter(Boolean) });
  }
  return out;
}

/** #184 P4: the lies the Dashboard recorded in this scene's replies, with the people who heard them: [{ liar, to, text }]. */
export function sceneLies(dash, line, scene) {
  if (!dash || !isObj(dash.said) || !scene) return [];
  const keys = new Set();
  for (let i = scene.fromIdx; i <= scene.toIdx && i < line.length; i++) {
    const m = line[i];
    if (m) keys.add(m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0));
  }
  const out = [];
  for (const [liar, list] of Object.entries(dash.said)) {
    for (const s of arr(list)) {
      if (!isObj(s) || s.kind !== "lie" || !keys.has(s.src) || !str(s.text)) continue;
      const to = arr(s.heardBy).map(str).filter((n) => n && n !== liar);
      if (to.length) out.push({ liar, to, text: cut(str(s.text), 300) });
    }
  }
  return out.slice(0, 4);
}

/** How many Known facts one scene's worker reads, and how many of them are kept for the pinned, the key ones and the ones the scene speaks of. */
const KNOWN_FACTS = 40;
const KNOWN_PINNED = 12;
const KNOWN_KEY = 8;
const KNOWN_NEAR = 10;
/**
 * #692: the Known facts of a scene when there are more than fit: the pinned ones, the key ones and the ones the scene speaks of
 * get their places first, the newest fill the rest. Only the newest were shown, so an older fact could never be corrected.
 * `facts` come newest first and keep that order.
 */
export function knownFactsFor(facts, sceneText) {
  if (facts.length <= KNOWN_FACTS) return facts;
  const pick = new Set();
  const take = (list, most) => {
    let n = 0;
    for (const f of list) {
      if (n >= most || pick.size >= KNOWN_FACTS) return;
      if (pick.has(f)) continue;
      pick.add(f);
      n++;
    }
  };
  take(facts.filter((f) => f.pinned === true), KNOWN_PINNED);
  take(facts.filter((f) => f.weight === "key"), KNOWN_KEY);
  take(rankFacts(facts, sceneText, undefined, undefined, {}), KNOWN_NEAR);
  take(facts, KNOWN_FACTS);
  return facts.filter((f) => pick.has(f));
}

export function buildWorkerRequest(st, work, line, dash, cfg, meta, opts = {}) {
  const scene = work.scene;
  const who = opts.names || {};
  const model = litModel(cfg, meta);
  const parts = [];

  // Previous chapter
  const prevCh = st.chapters.filter((c) => {
    const r = rangeOf(c, line);
    return !r.orphan && r.toIdx < scene.fromIdx;
  }).sort((a, b) => rangeOf(b, line).toIdx - rangeOf(a, line).toIdx)[0];
  if (prevCh) parts.push("Previous chapter\n" + prevCh.text);

  // Known facts. Names are compared through the entity registry (opts.canon): "Seraphina" counts for "Queen Seraphina"
  const key = keyOf(opts.canon);
  const names = sceneNames(scene, line, dash, meta);
  const nameSet = new Set(names.map(key));
  // a fact told to a group reaches the worker when a member is in the scene (#184 P7)
  const groups = opts.canon && opts.canon.groups ? opts.canon.groups : null;
  const nameSetG = groups ? new Set([...nameSet, ...groups.tokensFor(nameSet)]) : nameSet;
  // #691: the facts of the chapter this one replaces were read from the old text: the worker writes them anew
  const own = new Set(work.replaces ? [work.replaces, ...arr(work.absorbs)] : []);
  const inside = own.size ? toldInside(st, scene, line) : () => false;
  const activeFacts = st.facts.filter((f) => {
    if (f.status !== "active") return false;
    if (own.size && f.origin === "chapter" && isObj(f.src) && (own.has(str(f.src.chapter)) || inside(f)) && !userKeeps(st, f)) return false;
    const subj = str(f.subject).toLowerCase();
    if (subj === "world") return true;
    if (nameSet.has(key(f.subject))) return true;
    if (f.knownBy === "all") return false;
    if (Array.isArray(f.knownBy)) {
      return f.knownBy.some((k) => nameSetG.has(key(k)));
    }
    return false;
  });
  activeFacts.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  // the scene as the worker reads it
  const sceneMsgs = [];
  for (let i = scene.fromIdx; i <= scene.toIdx; i++) {
    const m = line[i];
    const name = m.role === "user" ? meta && meta.userName ? meta.userName : m.name : m.name || "Character";
    const text = str(opts.view ? opts.view(String(m.text), m.role) : m.text);
    if (text) sceneMsgs.push({ name, text });
  }
  // #580: the plans not finished yet get their own block, so the worker checks each against the scene
  const openPlans = openPlansOf(st, activeFacts);
  const openIds = new Set(openPlans.map((f) => f.id));
  const factLines = knownFactsFor(activeFacts.filter((f) => !openIds.has(f.id)), sceneMsgs.map((m) => m.text).join("\n")).map((f) => f.id + ": " + (f.type === "belief" ? "(" + str(f.holder) + " believes this, and it is untrue) " : "") + f.text + (cfg.slots !== false && str(f.slot) ? " [" + str(f.slot) + "]" : ""));
  if (factLines.length) parts.push("Known facts\n" + factLines.join("\n"));
  if (openPlans.length) parts.push("Open plans\n" + openPlans.map((f) => f.id + ": " + f.text).join("\n"));
  // the groups of people in this scene: the worker may name one in knownBy by its token (#184 P7)
  const groupsHere = groups ? groups.listFor(nameSet) : [];
  if (groupsHere.length) {
    parts.push("Groups here\nWhen a fact was learned by the whole group (an order given to it, news told to all of it), knownBy may hold the group's token instead of its people. Use a token only for such a fact; otherwise list the people, and never invent a token.\n" + groupsHere.map((g) => "- " + g.name + " = " + g.token + ": " + g.people.join(", ")).join("\n"));
  }

  // a reply of this scene was flagged: a character seems to act on a secret it does not know; not canon until the user says so
  const flagged = heldLeaks(dash, line, scene);
  if (flagged.length) parts.push("Not canon (flagged)\n" + flagged.map((h) => "- " + h.who + " may have acted on a secret " + h.who + " does not know (" + h.texts[0] + "). Do not record that " + h.who + " knows it.").join("\n"));

  // the turning points this scene may touch: the ones these people know (#288)
  const turnsOn = cfg.turns !== false;
  const knownTurns = turnsOn ? arr(st.turns).filter((t) => t.status !== "removed" && !t.overriddenBy && (t.knownBy === "all" || (Array.isArray(t.knownBy) && t.knownBy.some((k) => nameSetG.has(key(k)))))).slice(-8) : [];
  if (knownTurns.length) parts.push("Known turning points\n" + knownTurns.map((t) => t.id + ": " + cut(t.text, 200) + untrueTail(t) + stanceTail(t)).join("\n"));
  const hinges = turnsOn ? sceneHinges(dash, line, scene) : [];
  if (hinges.length) parts.push("Said, and the story may hinge on it\n" + hinges.map((h) => "- " + h.who + ": " + h.text).join("\n"));

  // a lie told in front of others in this scene (#184 P4): the listeners believe it, but it is not a fact of the story
  const lies = sceneLies(dash, line, scene);
  if (lies.length) parts.push("Told as true, but untrue\n" + lies.map((l) => "- " + l.liar + " told " + l.to.join(", ") + ": " + l.text + " They believe it. Do not record it as a fact, and do not write it into the chapter as true.").join("\n"));

  // Scene messages: read whole when they fit one budget; a long one keeps its start and end, never the first 1500 only (#236)
  const sceneCap = fairCap(sceneMsgs.map((x) => x.text.length), SCENE_TEXT_MAX, SCENE_MSG_FLOOR);
  const msgLines = sceneMsgs.map((x) => "[" + x.name + "] " + cutMiddle(x.text, sceneCap));
  // #99: who could remember this scene on their own: any named character besides the player
  const cast = cfg.recollections !== false ? sceneCast(scene, line, dash, meta, opts.notCast, opts.canon) : [];
  const viewsOn = cast.length >= 1;
  if (viewsOn) parts.push("Characters\n" + cast.map((n) => "- " + n).join("\n"));
  parts.push("Scene messages\n" + msgLines.join("\n"));

  const habitsOn = cfg.habits !== false;
  if (habitsOn) {
    const known = (st.habits || [])
      .filter((k) => k.status !== "rejected" && nameSet.has(key(k.who)))
      .slice(0, 12)
      .map((k) => k.id + ": " + k.who + " - " + k.name + ": " + str(k.rule).split("\n").join(" "));
    if (known.length) parts.splice(parts.length - 1, 0, "Known habits\n" + known.join("\n"));
    // what the card already keeps as a habit: the worker would otherwise earn it a second time
    const onCard = arr(opts.cardRules).map((r) => cut(str(r).split("\n").join(" "), 200)).filter(Boolean).slice(0, 14);
    if (onCard.length) parts.splice(parts.length - 1, 0, "Already on the card (do not report these again)\n" + onCard.map((r) => "- " + r).join("\n"));
  }
  const userText = parts.join("\n\n");
  // #178: only when there is a known fact to point at
  const hasKnown = factLines.length + openPlans.length > 0;
  const causesOn = cfg.causes !== false && hasKnown;
  const base = causesOn ? WORKER_SHAPE.replace('"weight":"everyday|important|key"}', '"weight":"everyday|important|key"' + CAUSE_SHAPE + "}") : WORKER_SHAPE;
  const alsoOn = cfg.searchWords !== false;
  const baseAlso = alsoOn ? base.replace(/("weight":"everyday\|important\|key"(?:,"because":"f3"\?)?)\}/, "$1" + SEARCH_SHAPE + "}").replace('"text":"3-6 sentences"', '"text":"3-6 sentences"' + SEARCH_SHAPE) : base;
  // #416: who suspects, and secrets; the "knows" op only when there is a known fact to point at
  const knowingOn = cfg.suspects !== false;
  const baseKnowing = knowingOn
    ? baseAlso.replace('"knownBy":["names"]|"all"', '"knownBy":["names"]|"all"' + KNOWING_SHAPE).replace(/\{"op":"retire","id":"f4","reason":""\}/, (m) => m + (hasKnown ? KNOWS_OP_SHAPE : ""))
    : baseAlso;
  // #580: the closing update, only while there is an open plan to close
  const baseOutcome = openPlans.length ? baseKnowing.replace(/\{"op":"retire","id":"f4","reason":""\}/, (m) => m + OUTCOME_OP_SHAPE) : baseKnowing;
  const slotsOn = cfg.slots !== false;
  const baseSlots = slotsOn ? baseOutcome.replace('"type":"event|trait|change|relation|world|plan"', (m) => m + SLOT_SHAPE) : baseOutcome;
  const shape = baseSlots.replace(/\}$/, (habitsOn ? HABITS_SHAPE : "") + (viewsOn ? RECOLLECTIONS_SHAPE : "") + (turnsOn ? TURNS_SHAPE : "") + "}");
  let systemPrompt = (cfg.chapter || DEFAULT_PROMPTS.chapter) + (knowingOn ? "\n\n" + KNOWING_RULE : "") + (slotsOn ? "\n\n" + SLOT_RULE : "") + (habitsOn ? "\n\n" + HABITS_RULE + (who.user || str(meta && meta.userName) ? "\n" + HABITS_USER_RULE : "") : "") + (causesOn ? "\n\n" + CAUSE_RULE : "") + (openPlans.length ? "\n\n" + OUTCOME_RULE : "") + (viewsOn ? "\n\n" + recollectionsRule(cfg.recollectChars) : "") + (alsoOn ? "\n\n" + SEARCH_RULE : "") + (turnsOn ? "\n\n" + TURNS_RULE : "") + "\n\nOutput shape\n" + shape;
  // the reader set this scene apart by hand: say why it is its own chapter
  if (scene.marked) systemPrompt += "\n\nThe reader marked this scene as important, a turning point. Keep what happened, who did what, and what changed for the characters because of it, even though the scene is short." + (turnsOn ? " Report it as a turning point (one add)." : "");
  // the first answer retold the scene at full length: ask again, shorter
  if (opts.maxWords) systemPrompt += "\n\nSize: the chapter text must be at most " + opts.maxWords + " words, far shorter than the messages. Keep only the consequences.";

  // {{user}} and {{char}} in the prompt itself (a custom chapter prompt too) are settled like the ones in the scene (#270)
  const req = {
    systemPrompt: expandNames(systemPrompt, who.user || str(meta && meta.userName), who.char),
    messages: [{ role: "user", content: expandNames(userText, who.user || str(meta && meta.userName), who.char) }],
    presetParams: { temperature: 0.3, max_tokens: WORKER_MAX_TOKENS },
  };
  if (model) req.model = model;
  // NEVER set a reasoning field (reasoning stays off)
  return req;
}

// ---------- M3b insert: the Litopys block before each reply ----------
// The lexical ranking below is ported from relations rankNotes (plugins/relations/plugin.js):
// rare-word matches weighted by ln(1 + N / df), stems by the relations stemmer,
// with weight bonus: key +6, important +3, everyday 0. Chapters score on label + text.
const WORD_APOS_M3B = /['\u2019\u02BC\u2018`\u00B4\u02B9\u2032]/g;
const WORD_STOP_M3B = new Set(
  (
    "the and for are but not you all any can had her was his that this with have " +
    "from they them then than there here what when where which while who whom will your into upon over under " +
    "again once only very just also been being because both each more most other some such too own same about " +
    "after before between during through above below off out up down further she him hers its our ours " +
    "their theirs myself yourself himself herself itself ourselves themselves " +
    "\u0456 \u0439 \u0442\u0430 \u0430 \u0430\u043B\u0435 \u0430\u0431\u043E \u0449\u043E \u0446\u0435 \u044F\u043A \u0442\u0430\u043A \u043D\u0435 \u043D\u0456 \u0436 \u0436\u0435 \u0431\u0438 \u0431 \u0431\u043E \u0432 \u0443 \u043D\u0430 \u0434\u043E \u0437 \u0456\u0437 \u0437\u0456 \u0437\u0430 \u0432\u0456\u0434 \u0434\u043B\u044F \u043F\u043E \u043F\u0440\u043E \u043F\u0440\u0438 \u043F\u0456\u0434 \u043D\u0430\u0434 \u043C\u0456\u0436 \u0447\u0435\u0440\u0435\u0437 \u0449\u043E\u0431 " +
    "\u043A\u043E\u043B\u0438 \u0434\u0435 \u0442\u0430\u043C \u0442\u0443\u0442 \u0432\u0436\u0435 \u0449\u0435 \u0442\u0435\u0436 \u0442\u0430\u043A\u043E\u0436 \u043B\u0438\u0448\u0435 \u0442\u0456\u043B\u044C\u043A\u0438 \u0434\u0443\u0436\u0435 \u0439\u043E\u0433\u043E \u0457\u0457 \u0457\u0445 \u0457\u0439 \u0439\u043E\u043C\u0443 \u0432\u0456\u043D \u0432\u043E\u043D\u0430 \u0432\u043E\u043D\u043E \u0432\u043E\u043D\u0438 \u043C\u0438 \u0432\u0438 \u044F \u0442\u0438 \u043C\u0435\u043D\u0435 \u0442\u0435\u0431\u0435 \u0441\u0435\u0431\u0435 " +
    "\u043C\u0456\u0439 \u043C\u043E\u044F \u043C\u043E\u0454 \u043C\u043E\u0457 \u0442\u0432\u0456\u0439 \u0442\u0432\u043E\u044F \u0441\u0432\u0456\u0439 \u0441\u0432\u043E\u044F \u0446\u0435\u0439 \u0446\u044F \u0446\u0456 \u0442\u043E\u0439 \u0442\u0435 \u0431\u0443\u0432 \u0431\u0443\u043B\u0430 \u0431\u0443\u043B\u043E \u0431\u0443\u043B\u0438 \u0454 \u0431\u0443\u0434\u0435 \u0431\u0443\u0442\u0438 \u043C\u043E\u0436\u0435 \u0442\u0440\u0435\u0431\u0430 " +
    "\u0438 \u0432\u043E \u0447\u0442\u043E \u043E\u043D \u043E\u043D\u0430 \u043E\u043D\u043E \u043E\u043D\u0438 \u0441 \u0441\u043E \u043A\u0430\u043A \u0442\u043E \u0432\u0441\u0435 \u0442\u0430\u043A \u0435\u0433\u043E \u0435\u0435 \u043D\u043E \u0434\u0430 \u043A \u0432\u044B \u0431\u044B \u0442\u043E\u043B\u044C\u043A\u043E \u043C\u043D\u0435 \u0432\u043E\u0442 \u043E\u0442 \u043C\u0435\u043D\u044F \u0435\u0449\u0435 \u043D\u0435\u0442 \u043E \u0438\u0437 \u0435\u043C\u0443 \u043A\u043E\u0433\u0434\u0430 \u0434\u0430\u0436\u0435 " +
    "\u043D\u0443 \u043B\u0438 \u0435\u0441\u043B\u0438 \u0443\u0436\u0435 \u0438\u043B\u0438 \u043D\u0438 \u0431\u044B\u0442\u044C \u0431\u044B\u043B \u043D\u0435\u0433\u043E \u0432\u0430\u0441 \u0432\u0435\u0434\u044C \u043F\u043E\u0442\u043E\u043C \u0441\u0435\u0431\u044F \u043D\u0438\u0447\u0435\u0433\u043E \u0435\u0439 \u0442\u0443\u0442 \u0433\u0434\u0435 \u0435\u0441\u0442\u044C \u043D\u0430\u0434\u043E \u043D\u0435\u0439 \u043C\u044B \u0442\u0435\u0431\u044F \u0447\u0435\u043C \u0441\u0430\u043C \u0431\u0435\u0437 " +
    "\u0447\u0435\u0433\u043E \u0440\u0430\u0437 \u0442\u043E\u0436\u0435 \u043F\u043E\u0434 \u043A\u0442\u043E \u044D\u0442\u043E\u0442 \u0442\u043E\u0433\u043E \u043F\u043E\u0442\u043E\u043C\u0443 \u044D\u0442\u043E\u0433\u043E \u043A\u0430\u043A\u043E\u0439 \u0437\u0434\u0435\u0441\u044C \u044D\u0442\u043E\u043C \u043C\u043E\u0439 \u0442\u0435\u043C \u0447\u0442\u043E\u0431\u044B \u0441\u0435\u0439\u0447\u0430\u0441"
  ).split(" "),
);
function normTextM3b(s) {
  return String(s).normalize("NFD").replace(/\u0301/g, "").normalize("NFC").toLowerCase().replace(WORD_APOS_M3B, "'").replace(/\u0451/g, "\u0435");
}
export function wordTokensM3b(s) {
  return normTextM3b(s)
    .split(/[^\p{L}\p{N}']+/u)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter((t) => t && !WORD_STOP_M3B.has(t));
}
const WORD_SUFFIX_M3B = /(\u0430\u043C\u0438|\u044F\u043C\u0438|\u043E\u0432\u0456|\u0435\u0432\u0456|\u043E\u0433\u043E|\u043E\u043C\u0443|\u0438\u043C\u0438|\u0435\u043C\u0443|\u0456\u0439|\u043E\u0457|\u043E\u044E|\u0435\u044E|\u044F\u0445|\u0430\u0445|\u0456\u0432|\u044F\u043C|\u0430\u043C|\u043E\u043C|\u0435\u043C|\u0438\u043C|\u0438\u0445|\u0438\u0439|\u044B\u0439|\u0430\u044F|\u044F\u044F|\u043E\u0435|\u0435\u0435|\u0443\u044E|\u044E\u044E|\u043E\u0432|\u0435\u0432|\u0435\u0439|\u044B|\u0438|\u0456|\u0430|\u044F|\u0443|\u044E|\u043E|\u0435|\u044C|\u0439)$/;
function wordStemM3b(t) {
  if (t.length <= 3) return t;
  const r = t.replace(WORD_SUFFIX_M3B, "");
  return r.length >= 3 ? r : t;
}
/** Two words are the same: short ones exactly, longer ones by stem (ported from relations). */
export function sameWordM3b(a, b) {
  if (a.length <= 3 || b.length <= 3) return a === b;
  const x = wordStemM3b(a);
  const y = wordStemM3b(b);
  if (x === y) return true;
  const [sh, lg] = x.length <= y.length ? [x, y] : [y, x];
  return sh.length >= 4 && lg.startsWith(sh) && lg.length - sh.length <= 2;
}
/**
 * `(word) => scan.some((w) => sameWordM3b(word, w))` with the scan indexed once (as relations
 * sceneMatcher): many facts against a long scan ran the insert hook past the script time limit.
 */
export function scanMatcherM3b(scanWords) {
  const exact = new Set(scanWords);
  const stems = new Set();
  const prefixes = new Set();
  for (const w of exact) {
    if (w.length <= 3) continue;
    const y = wordStemM3b(w);
    stems.add(y);
    for (const cut of [1, 2]) if (y.length - cut >= 4) prefixes.add(y.slice(0, y.length - cut));
  }
  return (word) => {
    if (word.length <= 3) return exact.has(word);
    const x = wordStemM3b(word);
    if (stems.has(x) || prefixes.has(x)) return true;
    for (const cut of [1, 2]) if (x.length - cut >= 4 && stems.has(x.slice(0, x.length - cut))) return true;
    return false;
  };
}
const weightBonus = (f) => (f && f.weight === "key" ? 6 : f && f.weight === "important" ? 3 : 0);
/** A fact's lexical score against the scan text (ported from relations rankNotes plus weight bonus). */
function factScore(f, scan, inScan, df, n) {
  const keys = wordTokensM3b(indexText(f));
  let score = weightBonus(f);
  if (scan.length) {
    for (const k of keys) {
      if (inScan(k)) {
        score += 10 * Math.log(1 + n / (df.get(wordStemM3b(k)) || 1));
      }
    }
  }
  return score;
}
/** Turns for a fact's recency to fall to about a third; see factRecency. */
const RECENCY_SPAN = 40;
/** How many uses count toward the use bonus. */
const USE_CAP = 5;
/**
 * #50: a ranking factor in 0.5-1.2 from how lately a fact was written or surfaced in a prompt and
 * how often it was used. `written` and `lastUsed` are turns (line positions), `uses` a count.
 * A fact with no known turn (written by hand, migrated) gets 1: it ranks as before.
 */
export function factRecency({ written, lastUsed, uses }, turn) {
  const seen = Math.max(Number.isFinite(written) ? written : -1, Number.isFinite(lastUsed) ? lastUsed : -1);
  if (seen < 0) return 1;
  const age = Math.max(0, turn - seen);
  const used = Math.min(USE_CAP, Math.max(0, Number(uses) || 0)) / USE_CAP;
  return 0.5 + 0.5 * Math.exp(-age / RECENCY_SPAN) + 0.2 * used;
}
/** Cosine of two vectors; null on a shape mismatch, a non-number or a zero vector. */
export function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? null : dot / Math.sqrt(na * nb);
}
/** What a standard deviation above the pool's mean cosine adds to a score; about one rare word hit. */
const SEM_WEIGHT = 12;
/** Past this many deviations a match adds no more. */
const SEM_Z_CAP = 3;
/** Fewest items with a vector for the pool's mean and spread to mean anything. */
const SEM_MIN_POOL = 4;
/**
 * Wave 2: a score bonus per item from how close its vector lies to the scan window's. Cosines are
 * compared inside the pool, not against a fixed line, because models differ in what "unrelated"
 * scores (0.1 for one, 0.75 for another); only items above the pool's mean get a bonus, so the
 * words still decide when the vectors say nothing. `sem` is `{ vec, of(item) -> vector | null }`;
 * no `sem`, a pool of fewer than SEM_MIN_POOL, or equal cosines: no bonus, ranking is by words alone.
 */
export function semanticBonuses(items, sem) {
  const out = new Map();
  if (!sem || !Array.isArray(sem.vec) || !sem.vec.length) return out;
  const cos = [];
  for (const it of items) {
    const v = sem.of(it);
    const c = v ? cosine(v, sem.vec) : null;
    if (c !== null) cos.push([it, c]);
  }
  if (cos.length < SEM_MIN_POOL) return out;
  const mean = cos.reduce((t, [, c]) => t + c, 0) / cos.length;
  const sd = Math.sqrt(cos.reduce((t, [, c]) => t + (c - mean) * (c - mean), 0) / cos.length);
  if (!(sd > 1e-6)) return out;
  for (const [it, c] of cos) {
    const z = (c - mean) / sd;
    if (z > 0) out.set(it, SEM_WEIGHT * Math.min(SEM_Z_CAP, z));
  }
  return out;
}
/**
 * A stored vector, when it is still of the text it was made from (an edited fact's old vector is not) and, when both the
 * vector and the caller know the embeddings model, of that model: vectors of different models do not compare (#184).
 * A vector stored before models were recorded has no `m` and counts for any model.
 */
function vectorOf(vectors, id, text, model) {
  const e = isObj(vectors) ? vectors[id] : null;
  if (!isObj(e) || e.hash !== fnv1a(text) || !Array.isArray(e.vector)) return null;
  if (model && typeof e.m === "string" && e.m && e.m !== model) return null;
  return e.vector;
}
/** An arc has no vector of its own: it takes the vector of the member chapter nearest to the scan window. */
export function bestMemberVector(members, vectors, scanVec, model) {
  let best = null;
  let bestCos = -2;
  for (const c of arr(members).filter(isObj)) {
    const v = vectorOf(vectors, c.id, str(c.text), model);
    const k = v ? cosine(v, scanVec) : null;
    if (k !== null && k > bestCos) {
      bestCos = k;
      best = v;
    }
  }
  return best;
}
// ---------- recall scoring: names, phrases, words the chat uses all the time (#99 piece 3) ----------
/** A name found in the text counts this much more than a plain word of the same rarity. */
const NAME_WEIGHT = 1.6;
/** Two content words in a row that the scan also has in a row add this share of their own weights again. */
const PHRASE_SHARE = 0.5;
/** A word that every message of the chat uses weighs 1 / (1 + FREQ_K) of what it would. */
const FREQ_K = 3;
/** Fewest messages for the chat's own word counts to mean anything, and how many of the newest are read. */
const FREQ_MIN_MSGS = 20;
const FREQ_WINDOW = 200;

/**
 * How many of the chat's newest messages use a word (by stem): `share(stem)` in 0..1, or null when the chat is too
 * short to say. Words like "door" or "said" that every scene has tell nothing about which fact matters now.
 */
export function chatWordShare(line) {
  // from the newest back: an older message of a long chat is read from its part only when it is needed (chat-store.js)
  const all = arr(line);
  const msgs = [];
  for (let i = all.length - 1; i >= 0 && msgs.length < FREQ_WINDOW; i--) if (isObj(all[i]) && str(all[i].text)) msgs.push(all[i]);
  msgs.reverse();
  if (msgs.length < FREQ_MIN_MSGS) return null;
  const count = new Map();
  for (const m of msgs) {
    for (const w of new Set(wordTokensM3b(str(m.text)).map(wordStemM3b))) count.set(w, (count.get(w) || 0) + 1);
  }
  return (stem) => (count.get(stem) || 0) / msgs.length;
}

/** The stems of the names in a text: a capitalised word that does not open a sentence, and the given names (a fact's subject, who knows it). */
function nameStems(text, given) {
  const out = new Set();
  const add = (w) => {
    const t = wordTokensM3b(w)[0];
    if (t) out.add(wordStemM3b(t));
  };
  const src = String(text);
  for (const m of src.matchAll(/\p{L}[\p{L}'’]*/gu)) {
    const w = m[0];
    if (w.length < 3 || w === w.toLowerCase() || w === w.toUpperCase()) continue;
    const before = src.slice(0, m.index).replace(/[\s"'“”«(\[*_]+$/u, "");
    if (!before || /[.!?…:;\n]$/u.test(before)) continue;
    add(w);
  }
  for (const g of arr(given)) if (str(g) && str(g).toLowerCase() !== "world" && str(g).toLowerCase() !== "all") add(str(g));
  return out;
}

/**
 * A scorer for a pool of items: `(item) => lexical score against the scan`. With no `opts` it is the old rule (a word of
 * the item that the scan has adds 10 * ln(1 + N / df), df counted inside the pool). With `opts` ({ share }): a name
 * weighs NAME_WEIGHT times more, a word the chat uses in many messages weighs less (share), and two content words
 * in a row that the scan has in a row add PHRASE_SHARE of their weights again.
 */
function lexicalScorer(list, textOf, givenOf, scanText, opts) {
  const df = new Map();
  const toks = new Map();
  for (const it of list) {
    const all = wordTokensM3b(textOf(it));
    toks.set(it, all);
    for (const w of new Set(all.map(wordStemM3b))) df.set(w, (df.get(w) || 0) + 1);
  }
  const n = Math.max(1, list.length);
  const scan = wordTokensM3b(scanText || "");
  const inScan = scanMatcherM3b(scan);
  const share = opts && typeof opts.share === "function" ? opts.share : null;
  const scanPairs = new Set();
  if (opts) for (let i = 0; i + 1 < scan.length; i++) scanPairs.add(wordStemM3b(scan[i]) + " " + wordStemM3b(scan[i + 1]));
  return (it) => {
    if (!scan.length) return 0;
    const all = toks.get(it);
    const names = opts ? nameStems(textOf(it), givenOf ? givenOf(it) : []) : null;
    const weight = (k) => {
      const stem = wordStemM3b(k);
      let w = 10 * Math.log(1 + n / (df.get(stem) || 1));
      if (opts) {
        if (names.has(stem)) w *= NAME_WEIGHT;
        if (share) w /= 1 + FREQ_K * share(stem);
      }
      return w;
    };
    let score = 0;
    for (const k of new Set(all)) if (inScan(k)) score += weight(k);
    if (opts && scanPairs.size) {
      const seen = new Set();
      for (let i = 0; i + 1 < all.length; i++) {
        const pair = wordStemM3b(all[i]) + " " + wordStemM3b(all[i + 1]);
        if (seen.has(pair) || !scanPairs.has(pair)) continue;
        seen.add(pair);
        score += PHRASE_SHARE * (weight(all[i]) + weight(all[i + 1]));
      }
    }
    return score;
  };
}

/**
 * Rank facts for group d: relevant facts, newest first on ties. `recency(f)` (optional, #50)
 * multiplies a fact's relevance; `sem` (optional, wave 2) adds the vector bonus to it; `opts` (optional, #99) is the
 * recall scoring with names, phrases and the chat's own word counts ({ share }, see lexicalScorer). Nothing here
 * changes anything on disk.
 */
export function rankFacts(facts, scanText, recency, sem, opts) {
  const list = arr(facts).filter(isObj);
  if (opts) {
    const lex = lexicalScorer(list, indexText, (f) => [f.subject, ...(Array.isArray(f.knownBy) ? f.knownBy : [])], scanText, opts);
    const extra = semanticBonuses(list, sem);
    return list
      .map((f) => ({ f, score: (weightBonus(f) + lex(f) + (extra.get(f) || 0)) * (recency ? recency(f) : 1) }))
      .sort((a, b) => b.score - a.score || (b.f.updatedAt || 0) - (a.f.updatedAt || 0))
      .map((x) => x.f);
  }
  const df = new Map();
  const keysMap = new Map();
  for (const f of list) {
    const ks = [...new Set(wordTokensM3b(indexText(f)))];
    keysMap.set(f, ks);
    for (const w of new Set(ks.map(wordStemM3b))) df.set(w, (df.get(w) || 0) + 1);
  }
  const n = Math.max(1, list.length);
  const scan = wordTokensM3b(scanText || "");
  const inScan = scanMatcherM3b(scan);
  const bonus = semanticBonuses(list, sem);
  return list
    .map((f) => ({ f, score: (factScore(f, scan, inScan, df, n) + (bonus.get(f) || 0)) * (recency ? recency(f) : 1) }))
    .sort((a, b) => b.score - a.score || (b.f.updatedAt || 0) - (a.f.updatedAt || 0))
    .map((x) => x.f);
}
/** Rank chapters before the cut: score on label + text (and, wave 2, the vector bonus); the bridge chapter stays first when it qualifies. */
export function rankChapters(chapters, scanText, sem, opts) {
  const list = arr(chapters).filter(isObj);
  if (opts) {
    const lex = lexicalScorer(list, indexText, null, scanText, opts);
    const extra = semanticBonuses(list, sem);
    return list
      .map((ch) => ({ ch, score: lex(ch) + (extra.get(ch) || 0) }))
      .sort((a, b) => b.score - a.score || (b.ch.at || 0) - (a.ch.at || 0))
      .map((x) => x.ch);
  }
  const df = new Map();
  const keysMap = new Map();
  for (const ch of list) {
    const ks = [...new Set(wordTokensM3b(indexText(ch)))];
    keysMap.set(ch, ks);
    for (const w of new Set(ks.map(wordStemM3b))) df.set(w, (df.get(w) || 0) + 1);
  }
  const n = Math.max(1, list.length);
  const scan = wordTokensM3b(scanText || "");
  const inScan = scanMatcherM3b(scan);
  const bonus = semanticBonuses(list, sem);
  const score = (ch) => {
    let s = bonus.get(ch) || 0;
    if (scan.length) {
      for (const k of keysMap.get(ch)) {
        if (inScan(k)) {
          s += 10 * Math.log(1 + n / (df.get(wordStemM3b(k)) || 1));
        }
      }
    }
    return s;
  };
  return list
    .map((ch) => ({ ch, score: score(ch) }))
    .sort((a, b) => b.score - a.score || (b.ch.at || 0) - (a.ch.at || 0))
    .map((x) => x.ch);
}

/** Who is present: the newest snapshot of the line, else the names in the recent window; the speaker and the player too. */
function presentNames({ line, dash, meta, speakerName }) {
  const present = new Set();
  let snapFound = false;
  for (let i = line.length - 1; i >= 0 && !snapFound; i--) {
    const snap = snapOf(dash, line[i]);
    if (snap && Array.isArray(snap.present)) {
      snapFound = true;
      for (const p of snap.present) if (str(p)) present.add(str(p));
    }
  }
  if (!snapFound) {
    for (const m of line.slice(-PRESENT_WINDOW)) if (str(m.name)) present.add(str(m.name));
  }
  if (str(speakerName)) present.add(str(speakerName));
  const userName = str(meta && meta.userName) || "You";
  present.add(userName);
  return { present, userName };
}

/** At most this many names are kept as the cast of a chapter. */
const CAST_MAX = 12;

/**
 * Did this speaker witness the chapter (#184 P2)? A chapter with no cast (written before the cast was kept, or a scene
 * with nobody named) is visible to all. `voices` null means a reply that voices several: everything is visible.
 */
export function witnessed(ch, voices, key = (n) => str(n).toLowerCase()) {
  if (!(voices instanceof Set) || !voices.size) return true;
  const cast = arr(ch && ch.cast).map(key).filter(Boolean);
  return !cast.length || cast.some((n) => voices.has(n));
}

/** The room of the "who knows what" brief, in tokens. */
const CAST_TOKENS = 250;

/**
 * #184 P1d: for a reply that voices several characters, the facts only some of the people here know, grouped by who
 * knows them ("Only Aria and Bram know: ..."): the narrator sees at a glance what each character may use. Built from
 * the record, no model call. null when everyone here knows everything that is restricted, or nothing is.
 */
/** Most Meanwhile events (#449) read as facts at once; older ones stay in their file but leave the memory. */
const MEANWHILE_FACTS_MAX = 30;

/**
 * The events Meanwhile kept (#449, plugins/meanwhile), as facts for the insert. They are never stored in this chat's record: they
 * live in meanwhile/state/<chat>.json, so a swipe or a delete that takes an event back takes its fact away with it, and a switched-off
 * Meanwhile stops feeding the story at once. Each fact is told to the people it happened to and those who saw it, by their canonical
 * names, and never to the player's character; a secret event is also marked secret (#416). The ordinary rules then decide who gets it:
 * a reply spoken by one of them, or a scene they are in. Same shape as plugins/meanwhile `factDraft` (a test holds the two together).
 *
 * `opts.keys` (the message keys `id#swipe` of the active line) drops an event whose message is no longer on it: a swipe or a delete
 * has not yet been settled by the Meanwhile state, which does that on its next read. `opts.replacing` is the key of the reply this turn
 * replaces (a regenerate): an event that follows that reply is not told to the reply that takes its place.
 *
 * With `opts.keys` an event that is not secret also reaches people of the scene who could have heard of it (`heardOf`). An event that
 * happened to the player's character under another spelling of their name (an old chat's duplicate) is left out whole.
 */
export function meanwhileFacts(fsx, chatId, canon, opts) {
  // (sceneSince and heardOf below say who of the scene has heard of an open event)
  const cfg = readJson(fsx, "meanwhile/config.json", null);
  if (!isObj(cfg) || cfg.enabled !== true) return [];
  const raw = readJson(fsx, "meanwhile/state/" + chatId + ".json", null);
  const o = isObj(opts) ? opts : {};
  const events = isObj(raw)
    ? arr(raw.events)
        .filter((e) => isObj(e) && e.status !== "undone" && str(e.what) && str(e.id))
        .filter((e) => !(o.keys instanceof Set) || o.keys.has(str(e.afterKey)))
        .filter((e) => !o.replacing || str(e.afterKey) !== o.replacing)
        .slice(-MEANWHILE_FACTS_MAX)
    : [];
  if (!events.length) return [];
  const reg = regLoad(fsx, chatId);
  // M3: a letter told the player; then the player's character knows it too
  const userName = (() => {
    const u = regGet(reg, "user");
    return u && str(u.name) ? str(u.name) : "";
  })();
  const scene = o.keys instanceof Set ? sceneSince(fsx, chatId, [...o.keys], canon) : null;
  const out = [];
  for (const e of events) {
    if ([...arr(e.who), ...arr(e.witnesses)].some((id) => typeof id === "string" && id !== "user" && regIsUserLike(reg, id))) continue;
    const names = [];
    for (const id of [...arr(e.who), ...arr(e.witnesses)]) {
      const p = typeof id === "string" && id !== "user" ? regGet(reg, id) : null;
      if (!p || p.kind !== "person" || !str(p.name)) continue;
      const n = typeof canon === "function" ? str(canon(str(p.name))) || str(p.name) : str(p.name);
      if (!names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
    }
    if (!names.length) continue;
    for (const n of heardOf(e, scene, reg)) if (n.toLowerCase() !== userName.toLowerCase() && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
    if (str(e.toldUser) && userName && !names.some((x) => x.toLowerCase() === userName.toLowerCase())) names.push(userName);
    const at = Number(e.at) || 0;
    const to = str(e.afterKey).split("#")[0];
    out.push({
      id: "mw:" + str(e.id),
      text: str(e.what),
      subject: names[0],
      knownBy: names,
      type: "event",
      weight: "everyday",
      pinned: false,
      status: "active",
      ...(e.visibility === "secret" ? { secret: true } : {}),
      origin: "meanwhile",
      src: { from: null, to: to || null },
      at,
      updatedAt: at,
    });
  }
  return out;
}

/** The scene as the Dashboard keeps it, along the active line: who stands in it now, where, and who stood in it at each earlier reply. */
function sceneSince(fsx, chatId, keys, canon) {
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const snaps = isObj(dash) && isObj(dash.snapshots) ? dash.snapshots : {};
  const nameOf = (n) => (typeof canon === "function" ? str(canon(str(n))) || str(n) : str(n));
  const rows = keys.filter((k) => isObj(snaps[k]) && Array.isArray(snaps[k].present)).map((k) => ({ key: k, present: snaps[k].present.map(nameOf).filter(Boolean), place: isObj(snaps[k].clock) ? str(snaps[k].clock.place) : "" }));
  return rows.length ? rows : null;
}

/**
 * Who of the scene has heard of an event that nobody hides: people who are here now and were away from the player's scene at some
 * moment since it happened (somebody who never left the player's side has heard nothing). A public event reaches all of them, a local
 * one only in a scene at the event's own place. The event's reply must still have its Dashboard snapshot; without it nobody is added.
 */
function heardOf(e, rows, reg) {
  if (!rows || (e.visibility !== "public" && e.visibility !== "local")) return [];
  const from = rows.findIndex((r) => r.key === str(e.afterKey));
  if (from < 0) return [];
  const now = rows[rows.length - 1];
  if (e.visibility === "local") {
    const idOf = (t) => {
      const hit = str(t) ? resolveName(reg, str(t), "place") : null;
      return hit && hit.id ? hit.id : "";
    };
    const there = /^l\d+$/.test(str(e.where)) ? (regGet(reg, str(e.where)) || {}).id : idOf(e.whereName);
    const same = there ? idOf(now.place) === there : !!str(e.whereName) && regFold(str(e.whereName)) === regFold(now.place);
    if (!same) return [];
  }
  const since = rows.slice(from).map((r) => new Set(r.present.map((n) => n.toLowerCase())));
  return now.present.filter((n) => since.some((s) => !s.has(n.toLowerCase())));
}

const RUMOUR_FACTS_MAX = 12;

/**
 * Meanwhile's rumours (#449 S3) as facts for the reply and the suspicion they bring. Each version a group of carriers heard
 * becomes one fact `mr:<rumour id>:<n>` with `rumour: true` and `truth`, known to those carriers (never the player's character).
 * A carrier of a TRUE version suspects the thing it is about: `suspects` maps that fact's id (`mw:m3` or `f12`) to their names.
 * `opts` as for `meanwhileFacts` (a carrier tied to a reply being replaced or not on the line is left out).
 */
export function meanwhileRumours(fsx, chatId, canon, opts) {
  const none = { facts: [], suspects: new Map() };
  const cfg = readJson(fsx, "meanwhile/config.json", null);
  if (!isObj(cfg) || cfg.enabled !== true || cfg.rumours === false) return none;
  const raw = readJson(fsx, "meanwhile/state/" + chatId + ".json", null);
  const o = isObj(opts) ? opts : {};
  const list = isObj(raw) ? arr(raw.rumours).filter((r) => isObj(r) && r.status !== "faded" && str(r.id) && arr(r.carriers).length).slice(-RUMOUR_FACTS_MAX) : [];
  if (!list.length) return none;
  const reg = regLoad(fsx, chatId);
  const nameOf = (id) => {
    const p = typeof id === "string" && id && id !== "user" ? regGet(reg, id) : null;
    if (!p || p.kind !== "person" || !str(p.name) || regIsUserLike(reg, p.id)) return "";
    return typeof canon === "function" ? str(canon(str(p.name))) || str(p.name) : str(p.name);
  };
  const facts = [];
  const suspects = new Map();
  for (const r of list) {
    const carriers = arr(r.carriers).filter((c) => isObj(c) && str(c.text) && (!(o.keys instanceof Set) || !str(c.key) || o.keys.has(str(c.key))) && !(o.replacing && str(c.key) === o.replacing));
    if (!carriers.length) continue;
    const versions = new Map();
    for (const c of carriers) {
      const n = nameOf(c.who);
      if (!n) continue;
      const k = str(c.text);
      if (!versions.has(k)) versions.set(k, { text: k, truth: ["true", "twisted", "false"].includes(c.truth) ? c.truth : "true", names: [], tellers: new Set(), own: [], talk: new Set(), at: Number(c.at) || 0 });
      const v = versions.get(k);
      if (!v.names.some((x) => x.toLowerCase() === n.toLowerCase())) v.names.push(n);
      // `via`: heard in the talk of a group or a place, not from one person
      const circle = str(c.via) ? arr(r.circles).find((x) => isObj(x) && x.id === c.via && str(x.name)) : null;
      if (circle) v.talk.add(str(circle.name));
      else v.own.push(n);
      v.tellers.add(circle ? "the talk at or among " + str(circle.name) : nameOf(c.from));
    }
    // M3: the version a letter passed on reaches the player too
    const told = isObj(r.toldUser) ? str(r.toldUser.by) : "";
    const toldName = told ? nameOf(told) : "";
    const user = (() => {
      const u = regGet(reg, "user");
      return u && str(u.name) ? str(u.name) : "";
    })();
    let i = 0;
    for (const v of versions.values()) {
      if (!v.names.length) continue;
      if (toldName && user && v.names.some((x) => x.toLowerCase() === toldName.toLowerCase()) && !v.names.some((x) => x.toLowerCase() === user.toLowerCase())) v.names.push(user);
      facts.push({ id: "mr:" + str(r.id) + ":" + ++i, text: v.text, subject: nameOf(r.subject) || v.names[0], knownBy: v.names, type: "event", weight: "everyday", pinned: false, status: "active", rumour: true, truth: v.truth, ...(v.tellers.size === 1 && [...v.tellers][0] ? { told: [...v.tellers][0] } : {}), ...(v.talk.size ? { heardBy: [...new Set(v.own), ...[...v.talk].map((x) => "people of " + x)] } : {}), origin: "meanwhile", src: { from: null, to: null }, at: v.at, updatedAt: v.at });
      if (v.truth === "true") {
        const about = str(r.about);
        const id = /^m\d+$/.test(about) ? "mw:" + about : about;
        suspects.set(id, [...(suspects.get(id) || []), ...v.names]);
      }
    }
  }
  return { facts, suspects };
}

/** The chat's record with the Meanwhile events and rumours laid over its facts (the record itself is not touched). */
export function withMeanwhile(st, fsx, chatId, meta, opts) {
  if (!st) return st;
  const cfg = readJson(fsx, "meanwhile/config.json", null);
  if (!isObj(cfg) || cfg.enabled !== true) return st;
  try {
    const canon = litCanon(fsx, chatId, meta);
    const extra = meanwhileFacts(fsx, chatId, canon, opts);
    const rum = meanwhileRumours(fsx, chatId, canon, opts);
    if (!extra.length && !rum.facts.length) return st;
    // a carrier of a true rumour suspects what it is about, unless they know it already
    const withSus = (f) => {
      const names = rum.suspects.get(str(f.id));
      if (!names || !isObj(f) || f.knownBy === "all") return f;
      const known = new Set(arr(f.knownBy).map((n) => str(n).toLowerCase()));
      const sus = [...arr(f.suspectedBy)];
      for (const n of names) if (!known.has(n.toLowerCase()) && !sus.some((x) => str(x).toLowerCase() === n.toLowerCase())) sus.push(n);
      return sus.length === arr(f.suspectedBy).length ? f : { ...f, suspectedBy: sus };
    };
    return { ...st, facts: [...arr(st.facts), ...extra, ...rum.facts].map(withSus) };
  } catch {
    return st;
  }
}

/**
 * Who knows what among the people of the scene. By default for a reply that voices several characters. With `voices` (the names of
 * the one character a card speaks for) and `cards` (every person who has a card in this chat): only what the others in the scene know,
 * people without a card of their own, whom that card's reply also moves; the card's own knowledge is in the story record already, and
 * what is kept secret is left out.
 */
export function castKnowledgeFor({ st, line, dash, meta, speakerName, notCast = [], canon, voices, cards = [] }) {
  if (!st || !Array.isArray(line) || !line.length) return null;
  const kf = keyOf(canon);
  const { present } = presentNames({ line, dash, meta, speakerName });
  const skip = new Set([...NOT_A_CAST, ...arr(notCast).map((n) => str(n).toLowerCase())]);
  const userKey = (str(meta && meta.userName) || "You").toLowerCase();
  // one entry per person, however the scene spells the name (the registry), shown by its canonical name
  const seenPeople = new Set();
  const people = [...present]
    .filter((n) => !skip.has(n.toLowerCase()) || n.toLowerCase() === userKey)
    .map((n) => (typeof canon === "function" ? str(canon(n)) || n : n))
    .filter((n) => !seenPeople.has(n.toLowerCase()) && seenPeople.add(n.toLowerCase()));
  if (people.length < 2) return null;
  const solo = voices instanceof Set && voices.size ? new Set([...voices].map(kf)) : null;
  const own = solo ? new Set([...solo, userKey, kf(userKey), ...arr(cards).map(kf)]) : null;
  const npcs = solo ? people.filter((n) => !own.has(kf(n))) : [];
  if (solo && !npcs.length) return null;
  const groupsOf = canon && canon.groups ? canon.groups : null;
  const groups = new Map();
  for (const f of arr(st.facts)) {
    if (!isObj(f) || f.status !== "active" || !str(f.text) || !Array.isArray(f.knownBy) || f.quiet === true || (f.rumour === true && !solo)) continue;
    const by = new Set();
    for (const k of f.knownBy) {
      // a group token means each of its members (#184 P7)
      if (isGroupToken(k) && groupsOf && groupsOf.has(k)) for (const m of groupsOf.membersOf(k)) by.add(m);
      else by.add(kf(k));
    }
    const who = people.filter((n) => by.has(kf(n)));
    if (who.length === people.length) continue;
    if (solo) {
      // what the card's own character knows is in the record; what nobody without a card knows is not this note's matter; and what
      // somebody hides stays out: a note to the very character it is hidden from is not worth the risk
      if (f.secret === true) continue;
      if ([...solo].some((v) => by.has(v))) continue;
      const theirs = npcs.filter((n) => by.has(kf(n)));
      if (!theirs.length) continue;
      const key = theirs.join("\u0000");
      if (!groups.has(key)) groups.set(key, { who: theirs, sus: [], proof: [], secret: false, texts: [] });
      groups.get(key).texts.push((f.rumour === true ? "(a rumour they heard) " : "") + cut(str(f.text), 160));
      continue;
    }
    // an off-screen event nobody here knows stays out of the note: it would tell a narrator what the player must not read
    if (f.origin === "meanwhile" && !who.length) continue;
    // #416: who only suspects it, and whether its knowers keep it secret
    const susBy = new Set(arr(f.suspectedBy).map((k) => kf(k)));
    const sus = people.filter((n) => !by.has(kf(n)) && susBy.has(kf(n)));
    const secret = f.secret === true && who.length > 0;
    // #449 S2: a knower here who can prove it
    const pr = new Set(arr(f.provenBy).map((k) => kf(k)));
    const proof = who.filter((n) => pr.has(kf(n)));
    const key = who.join("\u0000") + "\u0001" + sus.join("\u0000") + "\u0003" + proof.join("\u0000") + (secret ? "\u0002" : "");
    if (!groups.has(key)) groups.set(key, { who, sus, proof, secret, texts: [] });
    groups.get(key).texts.push(cut(str(f.text), 100));
  }
  if (!groups.size) return null;
  const soloName = solo ? people.find((n) => solo.has(kf(n))) || str(speakerName) || "The character you play" : "";
  const head = solo ? "[What others here know (Litopys): " + soloName + " does not know any of this. It may show only in the words and acts of the person it names, when they have a reason to bring it up.]" : "[Who knows what (Litopys): a character acts only on what they know. Never let one use what only another knows; a suspect may hint or probe, never act as if certain.]";
  const extra = (g) => {
    const bits = [...(g.sus.length ? [g.sus.join(" and ") + (g.sus.length > 1 ? " suspect" : " suspects")] : []), ...(g.proof && g.proof.length ? [g.proof.join(" and ") + " can prove it"] : []), ...(g.secret ? [(g.who.length > 1 ? "they keep" : "keeps") + " it secret"] : [])];
    return bits.length ? " (" + bits.join("; ") + ")" : "";
  };
  const lineOf = (g) => (g.who.length ? "Only " + g.who.join(" and ") + (g.who.length > 1 ? " know" : " knows") : "None of them here knows, it is said elsewhere") + extra(g) + ": " + g.texts.slice(-4).join("; ");
  const rows = [...groups.values()].sort((a, b) => a.who.length - b.who.length).slice(0, 6);
  while (rows.length && estimateTokens([head, ...rows.map(lineOf)].join("\n")) > CAST_TOKENS) rows.pop();
  if (!rows.length) return null;
  const text = [head, ...rows.map(lineOf)].join("\n");
  return { text, tokens: estimateTokens(text), groups: rows.length };
}

/**
 * #184 P1d: the optional instruction to open a reply that voices several characters with a hidden plan, one `knows` line
 * per acting character. It rides only with the brief (no restricted fact, nothing to plan). The engine plugin cuts the tag
 * from the saved reply, so it works with every preset.
 */
export const HIDDEN_PLAN_TAG = "vertep_plan";
export function hiddenPlanNote() {
  return (
    "[Hidden plan (Litopys): this reply voices several characters. Begin it with <" + HIDDEN_PLAN_TAG + ">, then one line per character who speaks or acts in it, " +
    "in the form `Name knows: what that character may use here from the list above, or nothing`, then </" + HIDDEN_PLAN_TAG + ">, " +
    "and only then the reply itself. The plan is cut out before anyone reads the reply; never mention it in the story. " +
    "A character acts only on what their line says.]"
  );
}
/** The turns a plan can ride on: a new reply, not a Continue. */
const PLAN_OPS = ["send", "next", "swipe", ""];

/** #184 P6: most rows of the trace kept for what went in, and for each kind of what stayed out. */
const TRACE_IN = 40;
const TRACE_OUT = 15;

// ---------- where a fact stands in the story (#689) ----------
/** At most this many messages are kept in a fact's `asOf`. */
const AS_OF_MAX = 40;
/**
 * `src` says where a fact was first told. `asOf` lists the later messages its present words speak for: the places of the
 * parts of a merge, the end of the chapter that reworded it, the last message when the user wrote it by hand. The fact
 * stands at the latest of them still on the line, so a message that is gone falls back to the one before.
 */
export function placesOf(f) {
  const src = isObj(f) && isObj(f.src) ? f.src : {};
  return [...new Set([str(src.to), ...arr(isObj(f) ? f.asOf : null).map(str)].filter(Boolean))];
}
/** Adds messages to a fact's `asOf` (never its own `src.to`). Returns whether anything changed. */
function addPlaces(f, ids) {
  const have = placesOf(f);
  const fresh = [...new Set(arr(ids).map(str).filter(Boolean))].filter((id) => !have.includes(id));
  if (!fresh.length) return false;
  f.asOf = [...arr(f.asOf), ...fresh].slice(-AS_OF_MAX);
  return true;
}
/**
 * fact -> the index in the line it stands at, undefined when nothing says. A fact the user or Meanwhile wrote names no
 * message sometimes: it was true when it was written, so the last message sent by then is its place.
 */
export function factPlacer(line, ranges) {
  const pos = new Map(line.map((m, i) => [m.id, i]));
  return (f) => {
    const src = isObj(f.src) ? f.src : {};
    const at = placesOf(f).map((id) => pos.get(id)).filter((i) => i !== undefined);
    if (!pos.has(src.to)) {
      const r = src.chapter && ranges ? ranges.get(src.chapter) : null;
      if (r && !r.orphan) at.push(r.toIdx);
    }
    if (at.length) return Math.max(...at);
    const i = f.origin === "user" || f.origin === "meanwhile" ? indexAtTime(line, f.at) : -1;
    return i >= 0 ? i : undefined;
  };
}
/** The last message sent by that time, -1 when none was (or the messages carry no time). */
function indexAtTime(line, time) {
  const t = Number(time);
  if (!(t > 0)) return -1;
  for (let i = line.length - 1; i >= 0; i--) if (Number(line[i].at) > 0 && Number(line[i].at) <= t) return i;
  return -1;
}

/**
 * One fact as a line of the insert. A belief (#184 P4) reads as what its holder was told, not as a fact: in the holder's
 * own reply (`solo`) it is plain, since the holder takes it as true; a reply that voices several says it is untrue.
 */
export function factLineOf(f, solo, groups, suspicion) {
  // #449 S3: a rumour is hearsay to those who carry it; a reply that voices several is told when it is not true
  if (isObj(f) && f.rumour === true) {
    const who = arr(f.heardBy || f.knownBy).map(str).filter(Boolean);
    const from = str(f.told) ? " from " + str(f.told) : "";
    const truth = solo ? "" : f.truth === "false" ? " (untrue)" : f.truth === "twisted" ? " (garbled)" : "";
    return "- " + (solo ? "Heard as a rumour" + from + ", not sure it is true: " : (who.join(", ") || "Someone") + " heard a rumour" + from + ": ") + str(f.text) + truth;
  }
  if (isObj(f) && f.type === "belief") {
    const holder = str(f.holder);
    const from = str(isObj(f.prov) && isObj(f.prov[holder]) ? f.prov[holder].from : "");
    return "- " + (holder || "Someone") + " believes" + (from ? ", told by " + from : "") + ": " + str(f.text) + (solo ? "" : " (untrue)");
  }
  // #416: who only suspects it, and whether it is kept secret, ride in the same bracket
  const known = Array.isArray(f.knownBy) && f.knownBy.length ? ["known to: " + f.knownBy.map((k) => groupLabel(k, groups)).join(", ")] : [];
  const sus = arr(f.suspectedBy).filter((n) => str(n));
  const proof = arr(f.provenBy).filter((n) => str(n));
  const tail = [...known, ...(sus.length ? ["suspected by: " + sus.join(", ")] : []), ...(proof.length ? ["can be proven by: " + proof.join(", ")] : []), ...(f.secret === true && known.length ? ["kept secret"] : [])];
  return "- " + (suspicion ? "(only a suspicion, not known for sure) " : "") + str(f.text) + (tail.length ? " (" + tail.join("; ") + ")" : "");
}

/** What stood before, behind the fact that took its place. */
const beforeNote = (old) => " (before that: " + cut(str(old.text), 100) + ")";
/** Over the quiet facts that go in because the scene speaks of them. */
export const QUIET_HEAD = "True as well, but nobody brings it up unless asked:";
/** #694: does the text speak of a fact? Two of its own words (names do not count) must be there, or the only one it has. */
export function askedAbout(text) {
  const words = wordTokensM3b(text || "");
  const has = scanMatcherM3b(words);
  return (f) => {
    if (!words.length) return false;
    const names = nameStems(str(f.text), [f.subject, ...(Array.isArray(f.knownBy) ? f.knownBy : [])].flatMap((n) => str(n).split(/\s+/)));
    const own = new Map(wordTokensM3b(indexText(f)).filter((w) => w.length > 3).map((w) => [wordStemM3b(w), w]));
    for (const n of names) own.delete(n);
    return own.size > 0 && [...own.values()].filter((w) => has(w)).length >= Math.min(2, own.size);
  };
}

/**
 * #694: which facts may ride above the history: told before `cut` (or at no known place) and in the prompt of every reply of this
 * chat whoever is in the scene, so the text above the history does not change from reply to reply. `voices`: the one who speaks
 * (one card's chat); `roster`: the names of each member of a group that takes turns, for each of whom it must hold; neither: a
 * narrator, who always has what everyone or the player's character knows.
 */
export function settledFacts({ live, cut, placeOf, key, userName, voices, roster, groups }) {
  const one = voices instanceof Set && voices.size > 0;
  const turnsTaken = Array.isArray(roster) && roster.length > 0;
  const minds = (turnsTaken ? roster.map((r) => new Set([...r].map(key))) : one ? [voices] : [new Set([key(userName)])]).map((m) => (groups ? new Set([...m, ...groups.tokensFor(m)]) : m));
  const among = (names, mind) => arr(names).some((k) => mind.has(key(k)));
  // "yes": in every reply, "no": in none of them, "some": it depends on who speaks or who is in the scene
  const comes = (f) => {
    if (f.knownBy === "all") return "yes";
    if (!Array.isArray(f.knownBy)) return "some";
    if (one && !turnsTaken) return among(f.knownBy, minds[0]) || among(f.suspectedBy, minds[0]) ? "yes" : "no";
    return minds.every((m) => among(f.knownBy, m)) ? "yes" : "some";
  };
  // oldest first, up to the first fact that cannot go: so every fact below is newer than every fact above, and "the later one is
  // true now" holds across the two lists (#689)
  const out = new Set();
  for (const { f, at } of live.map((f, i) => ({ f, i, at: placeOf(f) ?? -1 })).sort((x, y) => x.at - y.at || x.i - y.i)) {
    const when = comes(f);
    if (when === "no") continue;
    if (when === "some" || at >= cut) break;
    out.add(f);
  }
  return out;
}

/** The fill order and text of the Litopys insert; null when nothing can be inserted. */
export function buildInsert({ st, line, dash, meta, cfg, scanText, speakerName, used, scanVec, scanModel, vectors, promptCut, voices: voices0, canon, player, roster, askedText }) {
  if (!st || !Array.isArray(line) || !line.length) return null;
  // the engine says where the last prompt's history started (null: it did not say). That is the cut, in both modes: the window
  // may have dropped more than the recent window allows (what lies before is carried here), and a message the prompt still
  // carries is not carried a second time as a chapter (#283: in "fit" mode `max(own, told)` did that when the window had room).
  // Without the engine's word the cut is what the chapters and the recent window allow.
  const told = Number.isInteger(promptCut) && promptCut >= 0 ? Math.min(line.length, promptCut) : null;
  const own = cutCount(st, line, cfg);
  const cut = told === null ? own : told;
  const { present, userName } = presentNames({ line, dash, meta, speakerName });
  // names are compared through the entity registry (canon): "Seraphina" in knownBy counts for "Queen Seraphina" here
  const key = keyOf(canon);
  const here = new Set([...present].map(key));
  const subj = (f) => (str(f.subject).toLowerCase() === "world" ? "world" : key(f.subject));
  const voices = voices0 instanceof Set && voices0.size ? new Set([...voices0].map(key)) : voices0;

  // #184 P2: a character's reply gets what that character knows (or everyone does), never what only the player or
  // another one present knows; a reply that voices several (`voices` unset) gets what anyone present knows
  const knowers = voices instanceof Set && voices.size ? voices : here;
  // a fact told to a whole group is known to each member who is speaking or here (#184 P7)
  const groups = canon && canon.groups ? canon.groups : null;
  const knowsAs = groups ? new Set([...knowers, ...groups.tokensFor(knowers)]) : knowers;
  // A fact with no `knownBy` at all (an old file, a hand edit, an import) records no audience: it counts as known to the people
  // in the scene, not to everyone and not to no one (#283; with 20 characters "everyone" would be a leak, "no one" a lost fact).
  // A reply by one voice gets it when that voice is in the scene (or the Dashboard has no scene to say), a narrator's always.
  const noAudience = (f) => f.knownBy === undefined || f.knownBy === null;
  const inScene = !(voices instanceof Set && voices.size) || here.size === 0 || [...voices].some((v) => here.has(v));
  const known = (f) => f.knownBy === "all" || (Array.isArray(f.knownBy) && f.knownBy.some((k) => knowsAs.has(key(k)))) || (noAudience(f) && inScene);
  // #416: a fact the reply's people only suspect goes in marked as a suspicion
  const suspectOnly = (f) => !known(f) && Array.isArray(f.suspectedBy) && f.suspectedBy.some((k) => knowsAs.has(key(k)));
  // #694: a quiet fact ("only when asked") stays out until the scene speaks of it; then it says so, below the history
  const isAsked = askedAbout(str(askedText) || scanText);
  // an answer that changed (`replaces`) reaches those who know the new one only behind it. A narrator gets both: who is in the scene
  // changes from reply to reply, and the text above the history must not
  const minds = Array.isArray(roster) && roster.length ? roster.map((r) => new Set([...r].map(key))) : voices instanceof Set && voices.size ? [voices] : [];
  const changed = replacedFor(st, minds, key, groups);
  const onRecord = arr(st.facts).filter((f) => isObj(f) && f.status === "active" && str(f.text) && !changed(f));
  const live = onRecord.filter((f) => f.quiet !== true || isAsked(f));
  const quietOut = onRecord.filter((f) => f.quiet === true && !live.includes(f) && (known(f) || suspectOnly(f)));
  const active = live.filter((f) => known(f) || suspectOnly(f));
  const ranges = new Map(arr(st.chapters).filter(isObj).map((ch) => [ch.id, rangeOf(ch, line)]));
  // a chapter the speaking character did not witness stays out, and so does an arc that holds one (its witnessed
  // chapters then ride by themselves)
  // (`player`: the player's own line. The player's character was in every scene of the chat, named in the cast or not)
  const beforeAll = chaptersBeforeCut(st, line, cut, told !== null);
  const allBefore = beforeAll.filter((ch) => witnessed(ch, player ? null : voices, key));
  if (!active.length && !allBefore.length) return null;
  // M4d: a fresh arc whose chapters all left the prompt rides in their place, never beside them
  const beforeIds = new Set(allBefore.map((ch) => ch.id));
  // #543: with arcs off, existing ones stay in the file but never in the prompt
  const arcs = cfg && cfg.arcMode === "off" ? [] : freshArcs(st).filter((a) => a.chapterIds.every((id) => beforeIds.has(id)));
  const held = new Set(arcs.flatMap((a) => a.chapterIds));
  for (const a of arcs) ranges.set(a.id, { fromIdx: Math.min(...a.chapterIds.map((id) => ranges.get(id).fromIdx)), toIdx: Math.max(...a.chapterIds.map((id) => ranges.get(id).toIdx)) });
  const beforeCut = allBefore.filter((ch) => !held.has(ch.id));

  // fill order: a) pinned facts of present characters or the world, b) change/trait of present
  // characters, c) the last chapter before the cut, d) other facts by relevance, e) other chapters
  const a = active.filter((f) => f.pinned === true && (subj(f) === "world" || here.has(subj(f))));
  const b = active.filter((f) => !a.includes(f) && (f.type === "change" || f.type === "trait") && here.has(subj(f)));
  const bridge = beforeCut.slice().sort((x, y) => ranges.get(y.id).toIdx - ranges.get(x.id).toIdx)[0] || null;
  const stillSeen = (f) => {
    // a fact whose chapter lies wholly after the cut: its messages are still in the prompt
    const r = f.src && f.src.chapter ? ranges.get(f.src.chapter) : null;
    return !!(r && !r.orphan && r.fromIdx >= cut);
  };
  // #50: recent and used facts rank a little higher; `used` is the insert file's record
  const writtenAt = factPlacer(line, ranges);
  const usedBy = isObj(used) ? used : {};
  const recency = (f) => {
    const u = isObj(usedBy[f.id]) ? usedBy[f.id] : {};
    return factRecency({ written: writtenAt(f), lastUsed: Number(u.turn), uses: u.n }, line.length);
  };
  const rest = active.filter((f) => !a.includes(f) && !b.includes(f) && !stillSeen(f));
  // wave 2: when the engine embedded the scan window and Litopys holds vectors, meaning counts beside words;
  // an arc has no vector of its own: it takes the best of its chapters'
  const useVec = Array.isArray(scanVec) && scanVec.length > 0 && isObj(vectors);
  // how many of the ranked items had a usable vector, for the memory trace (#184): counted where the ranking asks, no second pass
  const semCount = { seen: 0, have: 0 };
  const counted = (v) => {
    semCount.seen++;
    if (v) semCount.have++;
    return v;
  };
  const factSem = useVec && { vec: scanVec, of: (f) => counted(vectorOf(vectors, f.id, str(f.text), scanModel)) };
  const chapterVec = (ch) => counted(arcs.includes(ch) ? bestMemberVector(arr(ch.chapterIds).map((id) => allBefore.find((c) => c.id === id)), vectors, scanVec, scanModel) : vectorOf(vectors, ch.id, str(ch.text), scanModel));
  const chapterSem = useVec && { vec: scanVec, of: chapterVec };
  // #99: names, phrases and the chat's own word counts weigh in, unless the hand-edited key asks for the old rule
  const recall = cfg && cfg.recallScoring === "words" ? null : { share: chatWordShare(line) };
  const d = rankFacts(rest, scanText, recency, factSem, recall);
  const e = rankChapters([...beforeCut.filter((ch) => ch !== bridge), ...arcs], scanText, chapterSem, recall).slice(0, CHAPTERS_MAX);

  // Two blocks, for the provider's prompt cache: the bridge chapter changes only when a chapter
  // closes (the history above it changes then too), so it rides above the history; facts and the
  // chapters picked by relevance change every reply, so they ride after the newest turn.
  const headHeader = "[Story record (Litopys): what happened just before the messages below. " + (cfg.remembers || REMEMBERS) + "]";
  // the player's own wording (`remembers`) follows the header as it always did; the order of the facts is said after it
  const tailHeader = "[Story record (Litopys): earlier chapters and what stays true. " + (cfg.remembers || REMEMBERS) + " " + FACT_ORDER + "]";
  // the facts are picked by rank but shown in the order they were written, so "the later one wins" can be read off the list;
  // one with no known place goes first, where the header lets any later fact overrule it (#689: at the end it read as the newest
  // truth), and equal places keep the order they were picked in
  const inTime = (list) =>
    list
      .map((f, i) => ({ f, i, at: writtenAt(f) }))
      .sort((x, y) => (x.at ?? -1) - (y.at ?? -1) || x.i - y.i)
      .map((x) => x.f);
  const solo = voices instanceof Set && voices.size === 1;
  // #694: what a fact took the place of rides behind it, for those who knew it; one the user brought back is a fact of its own
  const byFactId = new Map(arr(st.facts).filter(isObj).map((f) => [f.id, f]));
  const beforeOf = (f) => {
    const old = f.replaces ? byFactId.get(f.replaces) : null;
    return old && !old.mergedInto && str(old.text) && !suspectOnly(f) && knowToo(f, old) ? beforeNote(old) : "";
  };
  const factLine = (f) => factLineOf(f, solo, groups, suspectOnly(f)) + beforeOf(f);
  /** The facts of a block: the ordinary ones, then the quiet ones the scene speaks of, which stand in no order with the rest. */
  const factLines = (list) => {
    const plain = list.filter((f) => f.quiet !== true);
    const quiet = list.filter((f) => f.quiet === true);
    return [...(plain.length ? ["Facts:", ...plain.map(factLine)] : []), ...(quiet.length ? [QUIET_HEAD, ...quiet.map(factLine)] : [])];
  };
  // the last chapter shortened to its closing sentences, when a small budget has no room for the whole (#690)
  const closing = new Map();
  const chapterLine = (ch) => "- " + (str(ch.label) ? str(ch.label) + ": " : "") + (closing.get(ch.id) ?? str(ch.text));
  const budget = clamp(cfg && cfg.budget, 200, BUDGET_MAX);
  const byStory = (list) => list.slice().sort((x, y) => ranges.get(x.id).fromIdx - ranges.get(y.id).fromIdx);
  const arcsOf = (list) => list.filter((x) => arcs.includes(x)).length;
  // #184 P6: why each fact and chapter is in or out, as ids and codes only (names and texts are joined when it is read)
  const pulled = new Set();
  const inA = new Set(a);
  const inB = new Set(b);
  const dRank = new Map(d.map((f, i) => [f, i + 1]));
  const eRank = new Map(e.map((c, i) => [c, i + 1]));
  const traceOf = (facts, chapters, full) => {
    const inF = new Set(facts);
    const inC = new Set(chapters);
    const rows = [];
    for (const f of facts.slice(0, TRACE_IN)) {
      const why = pulled.has(f) ? "cause" : inA.has(f) ? "pin" : inB.has(f) ? str(f.type) : "rank";
      rows.push({ k: "f", i: f.id, s: "in", w: why, ...(dRank.has(f) ? { r: dRank.get(f) } : {}) });
    }
    const addOut = (list, w, rank) => list.slice(0, TRACE_OUT).forEach((x) => rows.push({ k: "f", i: x.id, s: "out", w, ...(rank && rank.has(x) ? { r: rank.get(x) } : {}) }));
    const dropped = d.filter((f) => !inF.has(f));
    const hidden = live.filter((f) => !known(f));
    addOut(dropped, "budget", dRank);
    addOut(hidden.slice(-TRACE_OUT), "speaker");
    addOut(quietOut, "quiet");
    for (const c of chapters.slice(0, TRACE_IN)) rows.push({ k: arcs.includes(c) ? "a" : "c", i: c.id, s: "in", w: c === bridge ? "bridge" : arcs.includes(c) ? "arc" : "rank", ...(eRank.has(c) ? { r: eRank.get(c) } : {}) });
    const lost = e.filter((c) => !inC.has(c));
    for (const c of lost.slice(0, TRACE_OUT)) rows.push({ k: arcs.includes(c) ? "a" : "c", i: c.id, s: "out", w: "budget", r: eRank.get(c) });
    const unseen = beforeAll.filter((ch) => !allBefore.includes(ch));
    for (const c of unseen.slice(0, TRACE_OUT)) rows.push({ k: "c", i: c.id, s: "out", w: "unseen" });
    return {
      v: 1,
      kn: [...knowers],
      one: voices instanceof Set && voices.size > 0,
      n: { live: live.length, hidden: hidden.length, seen: active.length - a.length - b.length - rest.length, inF: facts.length, drop: dropped.length, unseen: unseen.length, held: held.size },
      full: !!full,
      limit: budget,
      // meaning search: was the scan embedded and compared, and how many ranked items had a vector (the hook adds why not)
      sem: useVec ? { scan: true, have: semCount.have, seen: semCount.seen } : { scan: false },
      rows,
    };
  };
  const result = (facts, chapters, head, tail, full) => {
    const text = [head, tail].filter(Boolean).join("\n\n");
    return { text, head, tail, tokens: estimateTokens(text), facts: facts.length, chapters: chapters.length - arcsOf(chapters), arcs: arcsOf(chapters), cut, full, factIds: facts.map((f) => f.id), near: [...d, ...b, ...a].filter((f) => (writtenAt(f) ?? line.length) < cut), trace: traceOf(facts, chapters, full) };
  };

  // Full record: when everything known fits, none of it is ranked away. The chapters (the fresh arcs in
  // place of their chapters) ride above the history in story order, so the head holds the same text until
  // the next chapter closes; the facts ride in the tail.
  const allChapters = byStory([...beforeCut, ...arcs]);
  const allFacts = [...a, ...b, ...d];
  // #694: a fact told before the first message of the history says the same in every reply until the cut moves (and then the
  // history changes too), so it rides above the history with the chapters, where the provider's cache keeps it. What was told
  // later stays after the history: above it, it would read as older than messages it came after.
  const above = settledFacts({ live: live.filter((f) => f.quiet !== true), cut, placeOf: writtenAt, key, userName, voices, roster, groups });
  // (in the order of the record where places are equal, never in the order of the pick: the pick follows the scene)
  const picked = new Set(allFacts);
  const headFacts = [...above].filter((f) => picked.has(f));
  const tailFacts = inTime(allFacts.filter((f) => !above.has(f)));
  const headOf = (list) =>
    list.length || headFacts.length
      ? [
          "[Story record (Litopys): the story so far, up to the messages below. " + (cfg.remembers || REMEMBERS) + (headFacts.length ? " " + FACT_ORDER + " " + FACTS_ABOVE : "") + "]",
          ...(headFacts.length && list.length ? ["Chapters:"] : []),
          ...list.map(chapterLine),
          ...factLines(headFacts),
        ].join("\n")
      : "";
  const fullHead = headOf(allChapters);
  const fullTail = tailFacts.length ? ["[Story record (Litopys): what stays true. " + (cfg.remembers || REMEMBERS) + " " + FACT_ORDER + (headFacts.length && tailFacts.some((f) => f.quiet !== true) ? " " + FACTS_NEWER : "") + "]", ...factLines(tailFacts)].join("\n") : "";
  const fits = (head) => estimateTokens([head, fullTail].filter(Boolean).join("\n\n")) <= budget;
  // #543: an arc is the shorter form of its chapters, wanted only when the chapters themselves do not fit
  if (arcs.length && cfg.arcsWhenNeeded !== false) {
    const chapters = byStory(allBefore);
    const head = headOf(chapters);
    if (fits(head)) return result(allFacts, chapters, head, fullTail, true);
  }
  if (fits(fullHead)) return result(allFacts, allChapters, fullHead, fullTail, true);

  // Ranked: each item goes in whole or not at all; a group stops at its first item that does not fit
  const facts = [];
  const chapters = [];
  const renderHead = () => (bridge && chapters.includes(bridge) ? [headHeader, chapterLine(bridge)].join("\n") : "");
  const renderTail = () => {
    const others = chapters.filter((ch) => ch !== bridge);
    if (!others.length && !facts.length) return "";
    const out = [tailHeader];
    if (others.length) out.push("Earlier chapters:", ...byStory(others).map(chapterLine));
    out.push(...factLines(inTime(facts)));
    return out.join("\n");
  };
  const render = () => [renderHead(), renderTail()].filter(Boolean).join("\n\n");
  /** Adds items from `from` on while the whole insert stays within `limit`; returns where it stopped. */
  const fill = (list, items, from, limit) => {
    let i = from;
    for (; i < items.length; i++) {
      list.push(items[i]);
      if (estimateTokens(render()) <= limit) continue;
      list.pop();
      break;
    }
    return i;
  };
  fill(facts, a, 0, budget);
  // the last chapter tells what the prompt lost right before its first message: its room is kept from the changes and traits,
  // which have no limit of their own and could take all of a small budget (#690). Pinned facts still go first.
  const bridgeRoom = bridge ? estimateTokens([headHeader, chapterLine(bridge)].join("\n")) + 2 : 0;
  const free = budget - estimateTokens(render());
  const nextB = fill(facts, b, 0, budget - (bridgeRoom <= free ? bridgeRoom : Math.ceil(free / 2)));
  if (bridge && !fill(chapters, [bridge], 0, budget)) {
    // not even then: its last sentences, as many as fit, for they lead into the first message of the history
    const sentences = str(bridge.text).split(SENTENCE_SPLIT).filter((s) => s.trim());
    chapters.push(bridge);
    let from = sentences.length;
    for (; from > 0; from--) {
      closing.set(bridge.id, "… " + sentences.slice(from - 1).join(" "));
      if (estimateTokens(render()) > budget) break;
    }
    if (from < sentences.length) closing.set(bridge.id, "… " + sentences.slice(from).join(" "));
    else {
      closing.delete(bridge.id);
      chapters.pop();
    }
  }
  fill(facts, b, nextB, budget);
  // chapters and arcs are held a share of what is left (when both kinds exist); what one leaves unused the other takes
  const left = budget - estimateTokens(render());
  const factLimit = d.length && e.length ? budget - Math.ceil(CHAPTER_SHARE * Math.max(0, left)) : budget;
  const next = fill(facts, d, 0, factLimit);
  fill(chapters, e, 0, budget);
  fill(facts, d, next, budget);
  if (!facts.length && !chapters.length) return null;
  // #178: an effect that was picked brings its cause (right after it in the pick; the text shows both in written order), when the cause is active, not already in the
  // prompt and still fits. This runs after everything else is placed, so it only ever uses what was left over:
  // it can never push out a fact that ranked on its own. One step only (a cause's own cause is not followed).
  const causes = { pulled: 0, missed: 0, together: 0 };
  if (!cfg || cfg.causes !== false) {
    const byId = new Map(active.map((f) => [f.id, f]));
    for (const effect of facts.slice()) {
      const cause = effect.because ? byId.get(effect.because) : null;
      if (!cause || cause === effect || stillSeen(cause)) continue;
      if (facts.includes(cause)) {
        causes.together++;
        continue;
      }
      facts.splice(facts.indexOf(effect) + 1, 0, cause);
      if (estimateTokens(render()) <= budget) {
        causes.pulled++;
        pulled.add(cause);
      } else {
        facts.splice(facts.indexOf(cause), 1);
        causes.missed++;
      }
    }
  }
  return { ...result(facts, chapters, renderHead(), renderTail(), false), causes };
}

/**
 * #178, the measurement: what causes did in this reply (`causes`: pulled in after their effect, missed because they did
 * not fit, already there beside it) and the running total over the replies of the chat (`causeStats`), for the
 * insert file. Nothing when the chat has no link in its insert (and none counted before), so a chat without
 * causes gets no new keys.
 */
export function causeRecord(prev, insert) {
  const c = insert && isObj(insert.causes) ? insert.causes : null;
  const before = isObj(prev) && isObj(prev.causeStats) ? prev.causeStats : null;
  const now = c && (c.pulled || c.missed || c.together) ? c : null;
  if (!now && !before) return {};
  const n = (v) => Math.max(0, Number(v) || 0);
  const total = {
    replies: n(before && before.replies) + (now ? 1 : 0),
    pulled: n(before && before.pulled) + (now ? now.pulled : 0),
    missed: n(before && before.missed) + (now ? now.missed : 0),
    together: n(before && before.together) + (now ? now.together : 0),
  };
  return { causes: now ? { pulled: now.pulled, missed: now.missed, together: now.together } : { pulled: 0, missed: 0, together: 0 }, causeStats: total };
}

/** Most facts the insert file keeps a use record for: the most recently used win. */
const USED_KEEP = 500;
/** The insert file's use record after a prompt included `factIds` at `turn` (#50). */
export function markUsed(used, factIds, turn) {
  const next = { ...(isObj(used) ? used : {}) };
  for (const id of arr(factIds)) {
    if (!str(id)) continue;
    const u = isObj(next[id]) ? next[id] : {};
    next[id] = { n: Math.min(USE_CAP, (Number(u.n) || 0) + 1), turn };
  }
  const ids = Object.keys(next);
  if (ids.length <= USED_KEEP) return next;
  const keep = ids.sort((x, y) => (Number(next[y].turn) || 0) - (Number(next[x].turn) || 0)).slice(0, USED_KEEP);
  return Object.fromEntries(keep.map((id) => [id, next[id]]));
}

/** Insert one system message after the leading system block (ported from relations withInsert). */
// the line a preset puts right before the story starts ("[Start a new chat]"): memory belongs above it
const CHAT_START_MARK = /^\[?\s*start a new (chat|story|roleplay|scene)\s*\]?$/i;
function withInsert(messages, text) {
  let lead = 0;
  while (lead < messages.length && messages[lead] && messages[lead].role === "system") lead++;
  let at = lead;
  while (at > 0 && typeof messages[at - 1].content === "string" && CHAT_START_MARK.test(messages[at - 1].content.trim())) at--;
  return [...messages.slice(0, at), { role: "system", content: text }, ...messages.slice(at)];
}

/**
 * Insert one system message just before the newest turn (the user's line, or the reply that
 * Continue extends): what changes every reply goes below the history, so the provider's prompt
 * cache keeps the history above it, and the user's line stays last for the notes that end it.
 * (The dashboard plugin carries the same function.)
 */
function withTailInsert(messages, text) {
  let last = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i] && messages[i].role !== "system") {
      last = i;
      break;
    }
  }
  if (last < 0) return [...messages, { role: "system", content: text }];
  return [...messages.slice(0, last), { role: "system", content: text }, ...messages.slice(last)];
}

/** M3b item 3: read files, build the insert, insert the block, write st.lastInsert. */
/**
 * insertCeiling (Molfar.Vertep#220): the most prompt tokens Litopys may add to the next request of this chat, one row per
 * block, from its own config and defaults. The engine plugin reserves room for them before it trims the history. The row ids
 * and the rules are the ones plugins/engine `hookInsertBreakdown` keeps as its fallback (an older engine, a plugin that
 * does not answer): change them together. A block the chat cannot have, or a switch that is off, counts as 0.
 */
export function insertCeiling(ctx, host) {
  const fsx = host && host.fs ? host.fs : null;
  const chatId = ctx && typeof ctx.chatId === "string" ? ctx.chatId : "";
  if (!fsx || !SAFE_CHAT_ID.test(chatId)) return { ceilings: [] };
  const m = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  const meta = isObj(m) ? m : {};
  const offList = isObj(meta.promptBoard) && Array.isArray(meta.promptBoard.off) ? meta.promptBoard.off.map(String) : [];
  const off = (key) => offList.includes(key);
  const rows = [];
  const add = (id, tokens) => {
    if (tokens > 0) rows.push({ id, tokens: Math.round(tokens) });
  };
  const cfg = loadConfig(fsx);
  const grouped = !!(meta.groupId && SAFE_ID.test(String(meta.groupId)));
  const members = grouped ? arr((readJson(fsx, "groups/" + meta.groupId + ".json", null) || {}).memberIds).map(String) : [];
  const links = readJson(fsx, LINKS_FILE, null);
  const linked = !!(isObj(links) && isObj(links.links) && links.links[chatId]);
  if (cfg.enabled === false || cfg.insert === false) return ceilingAnswer(rows);

  if (!off("plugin:litopys")) {
    // the fixed size, or "auto": a share of the model's window (the engine says it with ?window=)
    const auto = budgetModeOf(storedConfig(fsx)) === "auto" ? autoBudget(ctx && ctx.windowTokens) : null;
    add("litopys", (auto ?? clamp(intOf(cfg.budget, 800), 200, BUDGET_MAX)) + 100);
    // a chat that continues an earlier one also gets its backstory block (linkBudget)
    if (linked && cfg.linkBudget > 0) add("litopys backstory", cfg.linkBudget + 100);
  }
  // the card's habits: only the speaker's, so the biggest of the cards in the chat (its stories are not sent any more, #492)
  let habits = 0;
  for (const id of new Set([meta.characterId, ...members].map((x) => str(x)).filter((x) => SAFE_ID.test(x)))) {
    const f = loadMemory(fsx, id, "card");
    if (!f.inject.enabled) continue;
    if (f.habits.length) habits = Math.max(habits, f.inject.habitsMaxTokens);
  }
  if (!off("plugin:cardhabits") && !off("plugin:cardskills")) add("litopys habits", habits);
  // a persona's and a world's memory are the chat's own opt-in (meta.memory.persona / .world)
  const taken = isObj(meta.memory) ? meta.memory : {};
  if (taken.persona === true && !off("plugin:personamemory")) {
    const pid = str(meta.personaId) || str((readJson(fsx, "settings.json", null) || {}).personaId);
    const f = SAFE_ID.test(pid) ? loadMemory(fsx, pid, "persona") : null;
    if (f && f.sources.length) add("litopys persona memory", f.inject.maxTokens);
  }
  if (taken.world === true && !off("plugin:worldmemory")) {
    const wid = worldIdOf(fsx, chatId);
    const f = SAFE_ID.test(wid) ? loadMemory(fsx, wid, "world") : null;
    if (f && f.sources.length) add("litopys world memory", f.inject.maxTokens);
  }
  // what the characters remember of old scenes: a group has casts, and a chat whose last insert had some
  // (#283: also a chat whose record already holds a view for a chapter, so the first reply with a new recollection has its room)
  const ins = readJson(fsx, INSERT_DIR + chatId + ".json", null);
  const recRecord = readJson(fsx, "litopys/chats/" + chatId + ".json", null);
  const hasViews = isObj(recRecord) && arr(recRecord.chapters).some((ch) => isObj(ch) && arr(ch.views).length > 0);
  if (cfg.recollections !== false && !off("plugin:recollections") && (grouped || hasViews || (isObj(ins) && ins.recollections))) add("litopys recollections", cfg.recollectBudget);
  // word-for-word passages of the earlier chats of the chain: only a chat that continues another
  if (cfg.verbatim !== false && !off("plugin:verbatim") && linked) add("litopys verbatim", cfg.verbatimBudget);
  // who knows what, and the optional hidden plan: only a reply that voices several characters (a group, a card with
  // several names). A chat with no card is not reserved.
  // A chat with no card (or one whose card is missing) has no sole voice either, and Litopys runs its brief for it (#283)
  const severalVoices = grouped || cardNamesOf(cardOf(fsx, str(meta.characterId))).size !== 1;
  if (severalVoices && cfg.castKnowledge !== false && !off("plugin:litopys")) {
    add("litopys who knows what", CAST_TOKENS);
    if (cfg.hiddenPlan === true) add("litopys hidden plan", HIDDEN_PLAN_RESERVE);
  }
  return ceilingAnswer(rows);
}
/** An answer with no row would read as no answer at all (the engine drops empty ones and its plugin falls back to its table): a zero row says "asked, nothing to reserve". */
const ceilingAnswer = (rows) => ({ ceilings: rows.length ? rows : [{ id: "litopys", tokens: 0 }] });
/** The most the hidden plan's instruction and the lines the model writes under it may take. */
const HIDDEN_PLAN_RESERVE = 130;

// ---------- the presence cut (#289) ----------
const PRESENCE_MODES = ["groups", "all", "off"];
/** A short hash of one prompt message (role and text): FNV-1a over the UTF-16 units. A copy lives in plugins/engine (it writes
 *  the hashes of the history it sent, `litopys/prompt-cut/<chat>.json` `hist`); change both. */
export function promptHash(role, content) {
  const t = String(role) + "\n" + String(content);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36) + "." + t.length;
}

/**
 * The recent messages of the raw history that the speaking character was not present for (#289, like the Presence extension for
 * SillyTavern). Who was there comes from the Dashboard: a message's snapshot `present` (the state at the end of the new
 * messages), and for a player's message the snapshot of the reply that answers it. A run of such messages becomes one system
 * line, so the model knows time passed and does not stitch the neighbours together:
 *   `[Bram was not here: 6 messages]`, or, when the scene did not change place after Bram was last in it, that he was within
 *   earshot and heard voices and noise but not the words.
 * Kept always: the speaker's own messages, the newest message, a message with no snapshot (unknown is visible), a message the
 * hashes cannot find in the request. Nothing is cut when the speaker is on no snapshot at all (a name the Dashboard does not
 * match): that would hide a whole story. The messages are the request's own; `hist` is what the engine wrote for the prompt
 * (`prompt-cut` `hist`: `[{ id, h }]`). Returns `{ messages, cut, runs: [{ n, near }] }`, or `{ reason }` when it did nothing.
 */
/**
 * The character a reply is to be written from (#392): the name in "Continue the story from <name>'s point of view." (the
 * composer's "Continue from someone's view", src/lib/pov.ts). The engine cuts the [[brackets]] out of the message and sends the
 * direction as a block with the newest turn (a system message or inside the user's, by the preset), so the last few messages of
 * the request are searched, newest first. "" when there is none. Only that sentence counts: a hand-written "OOC: Pov Alice" is
 * the model's to read.
 */
export function povNameOf(messages) {
  if (!Array.isArray(messages)) return "";
  const tail = messages.slice(-4);
  for (let i = tail.length - 1; i >= 0; i--) {
    const m = tail[i];
    if (!m || typeof m.content !== "string") continue;
    const hit = /Continue the story from (.{1,60}?)'s point of view\./.exec(m.content);
    if (hit) return hit[1].trim();
  }
  return "";
}

export function presenceCutFor({ messages, hist, line, dash, speakerName, voices, canon }) {
  if (!Array.isArray(messages) || !Array.isArray(hist) || !hist.length) return { reason: "no prompt record" };
  if (!Array.isArray(line) || !line.length || !isObj(dash) || !isObj(dash.snapshots)) return { reason: "no snapshots" };
  if (!(voices instanceof Set) || !voices.size) return { reason: "not one voice" };
  const key = keyOf(canon);
  const mine = new Set([...voices].map(key));
  if (str(speakerName)) mine.add(key(speakerName));
  const presentOf = (snap) => {
    if (!isObj(snap) || !Array.isArray(snap.present)) return null;
    const s = new Set();
    for (const p of snap.present) if (typeof p === "string" && p.trim()) s.add(key(p));
    return s.size ? s : null;
  };
  const hasMine = (s) => !!s && [...mine].some((k) => s.has(k));
  // who was there for each message of the line: a reply by its own snapshot, a player's message by the next reply's
  const presAt = new Array(line.length).fill(null);
  const placeAt = new Array(line.length).fill("");
  let nextPres = null;
  let nextPlace = "";
  for (let i = line.length - 1; i >= 0; i--) {
    if (line[i].role === "char") {
      const s = snapOf(dash, line[i]);
      nextPres = presentOf(s);
      nextPlace = placeOf(s);
      presAt[i] = nextPres;
      placeAt[i] = nextPlace;
    } else {
      presAt[i] = nextPres;
      placeAt[i] = nextPlace;
    }
  }
  if (!presAt.some(hasMine)) return { reason: "the speaker is on no Dashboard snapshot" };
  // which request message is which history turn: by the hash of role and text
  const hashes = messages.map((m) => (m && typeof m.content === "string" ? promptHash(m.role, m.content) : null));
  const found = [];
  let from = 0;
  for (const e of hist) {
    let at = -1;
    if (isObj(e) && typeof e.h === "string") {
      for (let j = from; j < messages.length; j++) {
        if (hashes[j] === e.h) {
          at = j;
          break;
        }
      }
    }
    if (at >= 0) from = at + 1;
    found.push(at);
  }
  const lineAt = new Map(line.map((m, i) => [m.id, i]));
  const absent = hist.map((e, k) => {
    if (found[k] < 0 || k === hist.length - 1) return false;
    const li = lineAt.get(e && e.id);
    if (li === undefined) return false;
    const m = line[li];
    if (m.role === "char" && mine.has(key(m.name))) return false;
    const pr = presAt[li];
    return !!pr && !hasMine(pr);
  });
  const name = str(speakerName) || "This character";
  const drop = new Set();
  const at = new Map();
  const runs = [];
  for (let k = 0; k < hist.length; k++) {
    if (!absent[k]) continue;
    let b = k;
    while (b + 1 < hist.length && absent[b + 1]) b++;
    const n = b - k + 1;
    // within earshot: the speaker was in the scene just before, and the scene's place did not change over the run
    const first = lineAt.get(hist[k].id);
    let prevPres = null;
    let prevPlace = "";
    for (let i = first - 1; i >= 0; i--) {
      if (presAt[i]) {
        prevPres = presAt[i];
        prevPlace = placeAt[i];
        break;
      }
    }
    let near = hasMine(prevPres) && !!prevPlace;
    for (let x = k; near && x <= b; x++) {
      const li = lineAt.get(hist[x].id);
      if (!placeAt[li] || !samePlace(placeAt[li], prevPlace)) near = false;
    }
    const plural = n === 1 ? "message" : "messages";
    const text = near
      ? "[" + name + " was out of the room, within earshot, for " + n + " " + plural + ": " + name + " heard voices and noise, not the words]"
      : "[" + name + " was not here: " + n + " " + plural + "]";
    at.set(found[k], text);
    for (let x = k; x <= b; x++) drop.add(found[x]);
    runs.push({ n, near, text });
    k = b;
  }
  if (!runs.length) return { messages, cut: 0, runs: [], lines: [] };
  const out = [];
  messages.forEach((m, j) => {
    if (at.has(j)) out.push({ role: "system", content: at.get(j) });
    if (!drop.has(j)) out.push(m);
  });
  return { messages: out, cut: runs.reduce((t, r) => t + r.n, 0), runs, lines: runs.map((r) => ({ n: r.n, text: r.text })) };
}

// ---------- #415: what reaches someone in touch from elsewhere ----------
// The Dashboard marks a character who talks with the player's character by text, letter, call or video (`chars[n].contact`).
// Its scene line says so once, far above; a model that reads the player's whole message (actions, words said aloud
// alone, the text sent) still lets the far character react to all of it (a coffee machine wished for aloud, then
// offered by text). So each player message of such a scene that is still in the prompt gets one line right after it.
const REMOTE_KINDS = { text: "text", letter: "text", call: "call", video: "video" };
const REMOTE_NOTES_MAX = 8;

/** The far characters of a snapshot by kind of contact: Map("text" | "call" | "video" -> [names]), or null. */
export function farOfSnap(snap) {
  if (!isObj(snap) || !Array.isArray(snap.present) || !isObj(snap.chars)) return null;
  const out = new Map();
  for (const n of snap.present) {
    const c = typeof n === "string" && isObj(snap.chars[n]) ? snap.chars[n] : null;
    const kind = c ? REMOTE_KINDS[str(c.contact)] : null;
    if (!kind) continue;
    if (!out.has(kind)) out.set(kind, []);
    out.get(kind).push(n);
  }
  return out.size ? out : null;
}

/** The line after a player's message for one kind of contact; names are written out (no pronouns). */
export function remoteNoteText(kind, names, user) {
  const who = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
  const one = names.length === 1;
  const u = str(user) || "the user's character";
  if (kind === "call") return who + (one ? " is" : " are") + " on a call with " + u + ": " + who + " only " + (one ? "hears " : "hear ") + u + "'s voice and the sounds near the phone, nothing done in silence.";
  if (kind === "video") return who + (one ? " is" : " are") + " on a video call with " + u + ": " + who + " only " + (one ? "sees" : "see") + " what is in " + u + "'s camera and " + (one ? "hears" : "hear") + " what is near it.";
  return who + (one ? " is" : " are") + " elsewhere, in touch by text: of this message " + who + " " + (one ? "gets" : "get") + " only the text " + u + " sends; what " + u + " does or says aloud there, " + who + " " + (one ? "does" : "do") + " not see or hear.";
}

/**
 * Notes after the player's messages of a remote scene (#415). The scene of a player's message is the snapshot of the reply
 * that answers it; the newest (not answered yet) takes the latest snapshot. Request messages are found as the presence cut
 * finds them (the `hist` hashes), so a message the cut removed is simply not found. At most the last REMOTE_NOTES_MAX
 * player messages get a note. Returns { messages, notes, lines }.
 */
export function remoteNotesFor({ messages, hist, line, dash }) {
  const none = { messages, notes: 0, lines: [] };
  if (!Array.isArray(messages) || !Array.isArray(hist) || !hist.length || !Array.isArray(line) || !line.length) return none;
  if (!isObj(dash) || !isObj(dash.snapshots)) return none;
  const farAt = new Array(line.length).fill(null);
  let latest = null;
  for (const m of line) if (m.role === "char") latest = snapOf(dash, m) || latest;
  let next = latest;
  for (let i = line.length - 1; i >= 0; i--) {
    if (line[i].role === "char") next = snapOf(dash, line[i]);
    else if (line[i].role === "user") farAt[i] = farOfSnap(next);
  }
  if (!farAt.some(Boolean)) return none;
  const hashes = messages.map((m) => (m && typeof m.content === "string" ? promptHash(m.role, m.content) : null));
  const lineAt = new Map(line.map((m, i) => [m.id, i]));
  const at = new Map();
  let from = 0;
  for (const e of hist) {
    if (!isObj(e) || typeof e.h !== "string") continue;
    let j = -1;
    for (let k = from; k < messages.length; k++) {
      if (hashes[k] === e.h) {
        j = k;
        break;
      }
    }
    if (j < 0) continue;
    from = j + 1;
    const li = lineAt.get(e.id);
    if (li === undefined || line[li].role !== "user" || !farAt[li]) continue;
    const user = str(line[li].name);
    at.set(j, "[" + [...farAt[li]].map(([kind, names]) => remoteNoteText(kind, names, user)).join(" ") + "]");
  }
  const keep = [...at.keys()].sort((a, b) => a - b).slice(-REMOTE_NOTES_MAX);
  if (!keep.length) return none;
  const chosen = new Set(keep);
  const out = [];
  messages.forEach((m, j) => {
    out.push(m);
    if (chosen.has(j)) out.push({ role: "system", content: at.get(j) });
  });
  return { messages: out, notes: keep.length, lines: keep.map((j) => at.get(j)) };
}

/** The newest `n` messages of a request that somebody wrote (no system ones), as one text. */
const newestOf = (messages, n) =>
  messages
    .filter((m) => m && m.role !== "system" && typeof m.content === "string")
    .slice(-n)
    .map((m) => m.content)
    .join("\n");

/**
 * Impersonate writes the player's own line from the same cut history a reply gets, so it needs the story before it (#690):
 * the backstory and this chat's record, with only what the player's character knows. The rest of the blocks are about the
 * character who answers. No insert file and no count: it is not a reply.
 */
function impersonateInsert(ctx, host) {
  const chatId = str(ctx.turn.chatId);
  const fsx = host && host.fs ? host.fs : null;
  const messages0 = isObj(ctx.request) ? ctx.request.messages : null;
  if (!SAFE_CHAT_ID.test(chatId) || !Array.isArray(messages0) || !fsx || offForChat(fsx, chatId, "plugin:litopys")) return null;
  try {
    const cfg = loadConfig(fsx);
    const rc = cfg.enabled === false || cfg.insert === false ? null : readChat(fsx, chatId);
    if (!rc) return null;
    const line = activeLine(rc.msgs);
    const speakerName = str(rc.meta.userName) || "You";
    const voices = new Set([speakerName.toLowerCase()]);
    const back = buildBackstory({ fsx, chatId, line, meta: rc.meta, cfg, speakerName, voices });
    const st = loadChatFile(fsx, chatId);
    const autoSize = cfg.budgetMode === "auto" ? autoBudget(ctx.turn.contextTokens) : null;
    const chatCfg = withChatConfig(cfg, st);
    const scanText = messages0.filter((m) => m && m.role !== "system" && typeof m.content === "string").slice(-6).map((m) => m.content).join("\n");
    const insert = st && line.length ? buildInsert({ st, line, dash: readDash(fsx, chatId), meta: rc.meta, cfg: autoSize ? { ...chatCfg, budget: autoSize } : chatCfg, scanText, askedText: newestOf(messages0, 2), speakerName, promptCut: promptCutOf(fsx, chatId, line), voices, canon: litCanon(fsx, chatId, rc.meta), player: true }) : null;
    const blocks = [
      back && { label: "Litopys · backstory", text: back.text },
      insert && insert.head && { label: "Litopys · story so far", text: insert.head },
      insert && insert.tail && { label: "Litopys · facts and earlier chapters", text: insert.tail, tail: true },
    ].filter(Boolean);
    if (!blocks.length) return null;
    blocks[0].text = blocks[0].text.replace(/\s*$/, "") + "\n" + LANGUAGE_NOTE;
    let messages = messages0;
    for (const b of blocks) messages = b.tail ? withTailInsert(messages, b.text) : withInsert(messages, b.text);
    return { messages, promptSources: { parts: blocks.map((b) => ({ kind: "memory", label: b.label, text: b.text.trim() })) } };
  } catch (e) {
    try {
      host.log("litopys impersonate: " + (e && e.message ? e.message : String(e)));
    } catch {}
    return null;
  }
}

export function llmRequest(ctx, host) {
  if (!ctx || ctx.key !== "reply" || !ctx.turn) return null;
  if (ctx.turn.op === "impersonate") return impersonateInsert(ctx, host);
  const chatId = str(ctx.turn.chatId);
  if (!SAFE_CHAT_ID.test(chatId)) return null;
  const req = ctx.request || {};
  if (!Array.isArray(req.messages)) return null;
  const fsx = host && host.fs ? host.fs : null;
  if (!fsx) return null;
  // the Litopys switch does not take the card's own memory with it: that one has its own (plugin:cardmemory)
  const litOff = offForChat(fsx, chatId, "plugin:litopys");
  // persona and world memory are the chat's own opt-in (meta.memory.persona / .world), muted by their own switches
  const takenIn = (kind) => {
    const m = readJson(fsx, "chats/" + chatId + ".meta.json", null);
    return !!(m && isObj(m.memory) && m.memory[kind] === true) && !offForChat(fsx, chatId, kind === "persona" ? "plugin:personamemory" : "plugin:worldmemory");
  };
  const takesPersona = takenIn("persona");
  const takesWorld = takenIn("world");
  if (litOff && offForChat(fsx, chatId, "plugin:cardmemory") && offForChat(fsx, chatId, "plugin:cardhabits") && !takesPersona && !takesWorld) return null;
  try {
    const cfg = loadConfig(fsx);
    if (cfg.enabled === false || cfg.insert === false) return null;
    const rc = readChat(fsx, chatId);
    if (!rc) return null;
    const line = activeLine(rc.msgs);
    const speakerName = str(ctx.turn.speakerName);
    // a chat that continues an earlier one gets its story from the first reply on, with or without a record of its own
    const back = litOff ? null : buildBackstory({ fsx, chatId, line, meta: rc.meta, cfg, speakerName, voices: soleVoice(fsx, rc.meta, speakerName) });
    const st = litOff ? null : loadChatFile(fsx, chatId);
    // the events Meanwhile kept, as facts for this reply only (#449); the record on disk is not touched
    // (a chat with no record yet still gets them: its story has not closed a scene, but people off screen have acted)
    // an event follows a message of the line; a regenerate replaces the last reply, so what follows it is not told to its replacement
    const msgKey = (m) => str(m.id) + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0);
    const mwOpts = { keys: new Set(line.map(msgKey)), replacing: ctx.turn.op === "swipe" && line.length ? msgKey(line[line.length - 1]) : "" };
    let stm = st ? withMeanwhile(st, fsx, chatId, rc.meta, mwOpts) : null;
    if (!st && !litOff) {
      const blank = emptyChat(chatId);
      const laid = withMeanwhile(blank, fsx, chatId, rc.meta, mwOpts);
      stm = laid === blank ? null : laid;
    }
    const scanText = req.messages
      .filter((m) => m && m.role !== "system" && typeof m.content === "string")
      .slice(-6)
      .map((m) => m.content)
      .join("\n");
    // the use record (#50) lives in the insert file: one write per reply, gone with the chat
    const prevInsert = litOff ? null : readJson(fsx, INSERT_DIR + chatId + ".json", null);
    const used = isObj(prevInsert) && isObj(prevInsert.used) ? prevInsert.used : {};
    // wave 2: the engine embedded the scan window (ctx.turn.scanVec); Litopys ranks by it too when it holds vectors
    // Auto memory size: a share of the model's context window (the engine says it in the turn labels)
    const autoSize = cfg.budgetMode === "auto" ? autoBudget(ctx.turn.contextTokens) : null;
    // this chat's own scene, recent-message and pin settings laid over the global ones (#122)
    const chatCfg = withChatConfig(cfg, st);
    const sizedCfg = autoSize ? { ...chatCfg, budget: autoSize } : chatCfg;
    const scanVec = Array.isArray(ctx.turn.scanVec) && ctx.turn.scanVec.length ? ctx.turn.scanVec : null;
    // the model that made the scan vector (the engine says it): vectors of another model are not compared
    const scanModel = scanVec && typeof ctx.turn.scanModel === "string" ? ctx.turn.scanModel : "";
    const vectors = scanVec && st ? loadVectors(fsx, chatId) : null;
    const insertWith = (withCfg) => buildInsert({ st: stm, line, dash: readDash(fsx, chatId), meta: rc.meta, cfg: withCfg, scanText, askedText: newestOf(req.messages, 2), speakerName, used, scanVec, scanModel, vectors, promptCut: promptCutOf(fsx, chatId, line), voices: soleVoice(fsx, rc.meta, speakerName), roster: speakersOf(fsx, rc.meta), canon: litCanon(fsx, chatId, rc.meta) });
    let insert = !litOff && stm && line.length ? insertWith(sizedCfg) : null;
    // the card's long memory: after what the story and the Dashboard already say, so it never says it twice
    // Only what does not change from reply to reply is compared with: the blocks sit above the history
    // (like the backstory), so a text that moved with the scene or the Dashboard would break the provider's
    // prompt cache every turn. The story so far is stable between chapters; the per-reply tail is not used.
    const stable = [insert && insert.head].filter(Boolean).flatMap((t) => String(t).split("\n"));
    // the player's character and the world, when this chat took their memory in. The card's own stories are not sent any more
    // (#492): Litopys keeps the facts. A story already saved on a card stays in its file and is ignored.
    const memoryOwn = (kind, taken, prior) => {
      if (!taken) return null;
      try {
        return ownerMemoryFor({ fsx, kind, chatId, meta: rc.meta, chosen: [...stable, ...prior], dash: readDash(fsx, chatId) });
      } catch (e) {
        try {
          host.log("litopys " + kind + " memory: " + (e && e.message ? e.message : String(e)));
        } catch {}
        return null;
      }
    };
    const personaMem = memoryOwn("persona", takesPersona, []);
    const worldMem = memoryOwn("world", takesWorld, personaMem ? String(personaMem.text).split("\n") : []);
    // what the character does, from its card's habits (#106): rules, so they need no story and no Litopys record
    let habits = null;
    if (!offForChat(fsx, chatId, "plugin:cardhabits")) {
      try {
        habits = cardHabitsFor({ fsx, chatId, meta: rc.meta, speakerName, chosen: stable });
      } catch (e) {
        try {
          host.log("litopys card habits: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    // what the characters remember of the scenes that left the prompt (#99): from the chat's own record, so it follows the Litopys switch too
    let recall = null;
    if (st && line.length && cfg.recollections !== false && !offForChat(fsx, chatId, "plugin:recollections")) {
      try {
        recall = recollectionsFor({ fsx, meta: rc.meta, st, line, cut: insert ? insert.cut : cutCount(st, line, chatCfg), speakerName, budget: cfg.recollectBudget, canon: litCanon(fsx, chatId, rc.meta) });
      } catch (e) {
        try {
          host.log("litopys recollections: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    // who knows what, for a reply that voices several characters (#184 P1d); a single character's reply is filtered already
    // (a single character's reply also moves the people of the scene who have no card: what they know rides as theirs, never as the card's)
    let castKn = null;
    const oneVoice = soleVoice(fsx, rc.meta, speakerName);
    if (stm && line.length && cfg.castKnowledge !== false) {
      try {
        castKn = castKnowledgeFor({ st: stm, line, dash: readDash(fsx, chatId), meta: rc.meta, speakerName, notCast: narratorNames(fsx, rc.meta), canon: litCanon(fsx, chatId, rc.meta), ...(oneVoice ? { voices: oneVoice, cards: chatCards(fsx, rc.meta).flatMap((c) => [...cardNamesOf(c.card)]) } : {}) });
      } catch (e) {
        try {
          host.log("litopys who knows what: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    // word-for-word passages of the earlier chats of the chain (#184 step 8): on by default, off with its own switch, the Litopys
    // switch and with "start clean" (the chat's Dashboard)
    let verbatim = null;
    if (!litOff && cfg.verbatim === true && line.length && !offForChat(fsx, chatId, "plugin:verbatim")) {
      try {
        const dashNow = readDash(fsx, chatId);
        if (!(isObj(dashNow) && isObj(dashNow.inherited) && dashNow.inherited.off === true)) {
          const vcanon = litCanon(fsx, chatId, rc.meta);
          const vkey = keyOf(vcanon);
          const sole = soleVoice(fsx, rc.meta, speakerName);
          const recent = req.messages
            .filter((m) => m && m.role !== "system" && typeof m.content === "string")
            .slice(-RECALL_SCAN_MESSAGES)
            .map((m) => m.content)
            .join("\n");
          verbatim = verbatimFor({
            fsx,
            chatId,
            scanText: recent,
            voices: sole instanceof Set && sole.size ? new Set([...sole].map(vkey)) : null,
            key: vkey,
            budget: cfg.verbatimBudget,
            meaning: cfg.verbatimMeaning === true && scanVec ? { vec: scanVec, model: scanModel, z: cfg.verbatimMeaningZ } : null,
          });
        }
      } catch (e) {
        try {
          host.log("litopys verbatim: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    // #694: the lines a fact of this very chat was read from, when the newest message asks about them; the same switch
    let own = null;
    if (insert && st && cfg.verbatim === true && !offForChat(fsx, chatId, "plugin:verbatim")) {
      try {
        const ownKey = keyOf(litCanon(fsx, chatId, rc.meta));
        const sole = soleVoice(fsx, rc.meta, speakerName);
        own = ownPassageFor({ line, st, cut: insert.cut, near: insert.near, scanText: newestOf(req.messages, 1), voices: sole ? new Set([...sole].map(ownKey)) : null, key: ownKey });
        // its room is the record's own budget: what is free, else the weakest facts step back. When that would turn a full record
        // into a picked one, or move the text above the history, the passage is not worth it
        if (own && insert.tokens + own.tokens > insert.trace.limit) {
          const less = insert.full ? null : insertWith({ ...sizedCfg, budget: insert.trace.limit - own.tokens });
          if (less && less.head === insert.head) insert = less;
          else own = null;
        }
      } catch (e) {
        try {
          host.log("litopys passage: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    // the hidden plan: only beside the brief, only on a new reply
    let plan = null;
    if (castKn && !oneVoice && cfg.hiddenPlan === true && PLAN_OPS.includes(str(ctx.turn.op))) plan = hiddenPlanNote();
    // #289: the recent messages this speaker was not present for leave the history (a group's replies by default)
    let presence = null;
    // #392: "Continue from someone's view" names the character the reply is written from; that name is the speaker here
    // (a narrator card has no sole voice, so the cut had nobody to work for), in any chat
    const pov = povNameOf(req.messages);
    if (cfg.presenceCut !== "off" && (pov || cfg.presenceCut === "all" || str(rc.meta.groupId)) && !offForChat(fsx, chatId, "plugin:presence")) {
      try {
        const sole = pov ? new Set([pov]) : soleVoice(fsx, rc.meta, speakerName);
        const rec = readJson(fsx, "litopys/prompt-cut/" + chatId + ".json", null);
        presence = presenceCutFor({
          messages: req.messages,
          hist: isObj(rec) ? rec.hist : null,
          line,
          dash: readDash(fsx, chatId),
          speakerName: pov || speakerName,
          voices: sole,
          canon: litCanon(fsx, chatId, rc.meta),
        });
      } catch (e) {
        try {
          host.log("litopys presence: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    // #415: after each player message of a remote scene, what reached the one far away (on the presence cut's output);
    // it follows the chat's Litopys switch like the story record
    let remote = null;
    if (cfg.remoteNote !== false && !litOff) {
      try {
        const rec = readJson(fsx, "litopys/prompt-cut/" + chatId + ".json", null);
        remote = remoteNotesFor({ messages: presence && presence.cut > 0 ? presence.messages : req.messages, hist: isObj(rec) ? rec.hist : null, line, dash: readDash(fsx, chatId) });
      } catch (e) {
        try {
          host.log("litopys remote: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
    if (!insert && !back && !personaMem && !worldMem && !habits && !recall && !castKn && !verbatim && !(presence && presence.cut > 0) && !(remote && remote.notes > 0)) return null;
    // #184 P6: the trace of the reply before this one moves into a short ring (the newest stays in the insert file)
    try {
      if (isObj(prevInsert) && isObj(prevInsert.trace)) pushTraceRing(fsx, chatId, prevInsert);
    } catch {}
    try {
      noteScanModel(fsx, scanModel, scanVec ? scanVec.length : 0);
    } catch {}
    // never write the chat file here: the worker may be saving a chapter at the same time
    try {
      fsx.write(
        INSERT_DIR + chatId + ".json",
        JSON.stringify({
          used: insert ? markUsed(used, insert.factIds, line.length) : used,
          at: Date.now(),
          tokens: insert ? insert.tokens : 0,
          facts: insert ? insert.facts : 0,
          chapters: insert ? insert.chapters : 0,
          arcs: insert ? insert.arcs : 0,
          cut: insert ? insert.cut : 0,
          ...(insert && insert.full ? { full: true } : {}),
          ...(insert && insert.trace ? { trace: { ...insert.trace, op: str(ctx.turn.op), speaker: str(speakerName), sem: semOf(fsx, chatId, insert.trace.sem, scanModel, scanVec ? scanVec.length : 0) } } : {}),
          ...causeRecord(prevInsert, insert),
          ...(back ? { backstory: { from: back.from, ...(back.chain ? { chain: back.chain } : {}), tokens: back.tokens, facts: back.facts, chapters: back.chapters, ...(back.turns ? { turns: back.turns } : {}), ...(back.far ? { far: { chats: back.far.chats, first: back.far.first, last: back.far.last, tokens: back.far.tokens, turns: back.far.turns, facts: back.far.facts, units: back.far.units } } : {}) } } : {}),
          ...(personaMem ? { personaMemory: { personaId: personaMem.ownerId, tokens: personaMem.tokens, sources: personaMem.sources, dupes: personaMem.dupes } } : {}),
          ...(worldMem ? { worldMemory: { worldId: worldMem.ownerId, tokens: worldMem.tokens, sources: worldMem.sources, dupes: worldMem.dupes } } : {}),
          ...(habits ? { cardHabits: { cardId: habits.cardId, tokens: habits.tokens, habits: habits.habits, dupes: habits.dupes } } : {}),
          ...(recall ? { recollections: { tokens: recall.tokens, scenes: recall.scenes, who: recall.who } } : {}),
          ...(verbatim ? { verbatim: { tokens: verbatim.tokens, chunks: verbatim.chunks, chats: verbatim.chats, rows: verbatim.rows } } : {}),
          ...(own ? { ownPassage: { tokens: own.tokens, a: own.a, b: own.b, n: own.n } } : {}),
          ...(presence && presence.cut > 0 ? { presence: { cut: presence.cut, runs: presence.runs.length, near: presence.runs.filter((r) => r.near).length, speaker: str(speakerName) } } : {}),
          ...(remote && remote.notes > 0 ? { remote: { notes: remote.notes } } : {}),
        }),
      );
    } catch {}
    // in how many replies each fact and chapter went in (#253)
    try {
      const farUsed = back && back.far ? back.far : null;
      const verbUsed = verbatim && verbatim.chunks ? { chunks: verbatim.chunks, chats: verbatim.chats, tokens: verbatim.tokens } : null;
      if ((insert && insert.trace) || farUsed || verbUsed) recordLitFired(fsx, chatId, str(ctx.turn.op), insert && insert.trace ? insert.trace.rows : [], farUsed, verbUsed);
    } catch {}
    // the backstory first (it is the older story), then the chat's own record
    let messages = remote && remote.notes > 0 ? remote.messages : presence && presence.cut > 0 ? presence.messages : req.messages;
    const promptSources = { parts: [] };
    if (presence && presence.cut > 0) {
      for (const line of presence.lines || []) promptSources.parts.push({ kind: "memory", label: "Presence · " + line.n + (line.n === 1 ? " message" : " messages") + " left out", text: line.text });
    }
    if (remote && remote.notes > 0) {
      for (const text of remote.lines) promptSources.parts.push({ kind: "memory", label: "Remote contact · what reached them", text });
    }
    // the language note rides once, on whichever block comes first
    let langLeft = true;
    const said = (text) => {
      const t = String(text || "");
      if (!langLeft || !t.trim()) return t;
      langLeft = false;
      return t.replace(/\s*$/, "") + "\n" + LANGUAGE_NOTE;
    };
    if (back) {
      const t_back_text = said(back.text);
      messages = withInsert(messages, t_back_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · backstory", text: t_back_text.trim() });
    }
    if (personaMem) {
      const t_personaMem_text = said(personaMem.text);
      messages = withInsert(messages, t_personaMem_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · persona memory", text: t_personaMem_text.trim() });
    }
    if (worldMem) {
      const t_worldMem_text = said(worldMem.text);
      messages = withInsert(messages, t_worldMem_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · world memory", text: t_worldMem_text.trim() });
    }
    if (habits) {
      const t_habits_text = said(habits.text);
      messages = withInsert(messages, t_habits_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · character habits", text: t_habits_text.trim() });
    }
    if (recall && recall.text) {
      const t_recall_text = said(recall.text);
      messages = withInsert(messages, t_recall_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · recollections", text: t_recall_text.trim() });
    }
    if (verbatim && verbatim.text) {
      // which passage fits changes with every reply, so it follows the history: above it, it broke the provider's cache (#694)
      const t_verbatim_text = said(verbatim.text);
      messages = withTailInsert(messages, t_verbatim_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · earlier, word for word", text: t_verbatim_text.trim() });
    }
    if (own) {
      const t_own_text = said(own.text);
      messages = withTailInsert(messages, t_own_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · earlier in this chat, word for word", text: t_own_text.trim() });
    }
    if (insert && insert.head) {
      const t_insert_head = said(insert.head);
      messages = withInsert(messages, t_insert_head);
      promptSources.parts.push({ kind: "memory", label: insert.full ? "Litopys · full record, story so far" : "Litopys · story so far", text: t_insert_head.trim() });
    }
    if (insert && insert.tail) {
      const t_insert_tail = said(insert.tail);
      messages = withTailInsert(messages, t_insert_tail);
      promptSources.parts.push({ kind: "memory", label: insert.full ? "Litopys · full record, facts" : "Litopys · facts and earlier chapters", text: t_insert_tail.trim() });
    }
    if (castKn) {
      const t_castKn_text = said(castKn.text);
      messages = withTailInsert(messages, t_castKn_text);
      promptSources.parts.push({ kind: "memory", label: "Litopys · who knows what", text: t_castKn_text.trim() });
    }
    if (recall && recall.tail) {
      const t_recall_tail = said(recall.tail);
      messages = withTailInsert(messages, t_recall_tail);
      promptSources.parts.push({ kind: "memory", label: "Litopys · latest recollection", text: t_recall_tail.trim() });
    }
    if (plan) {
      messages = withTailInsert(messages, plan);
      promptSources.parts.push({ kind: "memory", label: "Litopys · hidden plan", text: plan });
    }
    return { messages, ...(promptSources.parts.length ? { promptSources } : {}) };
  } catch (e) {
    try {
      host.log("litopys insert: " + (e && e.message ? e.message : String(e)));
    } catch {}
    return null;
  }
}
const SAFE_CHAT_ID = /^[A-Za-z0-9_-]{1,128}$/;


// ---------- reply parsing ----------
function firstObject(s) {
  const start = s.indexOf("{");
  if (start < 0) return { body: null, cuts: [] };
  const stack = [];
  const cuts = [];
  let inString = false;
  let escaped = false;
  let out = "";
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === "\"") inString = false;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] === "}" || s[j] === "]") continue;
      cuts.push(out + stack.slice().reverse().join(""));
    }
    out += ch;
    if (ch === "\"") inString = true;
    else if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === "]") {
      stack.pop();
      if (!stack.length) return { body: out, cuts: [] };
    }
  }
  return { body: null, cuts: cuts.reverse() };
}

const parseObj = (body) => {
  try {
    const v = JSON.parse(body);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
};

/** The fact ops wherever the model put them: "facts", "fact_ops", "ops", or inside "chapter". */
function factOps(v) {
  for (const x of [v.facts, v.fact_ops, v.factOps, v.ops, isObj(v.chapter) ? v.chapter.facts : undefined]) {
    if (Array.isArray(x)) return x.slice(0, 12);
  }
  return [];
}

/** The chapter as asked ({chapter:{label,text}}) or flat ({chapter:"label", text} or {label, text}). */
function workerShape(v) {
  if (!v) return null;
  let label = "";
  let text = "";
  if (isObj(v.chapter)) {
    label = str(v.chapter.label || v.chapter.title);
    text = str(v.chapter.text);
  } else if (typeof v.chapter === "string" && str(v.text)) {
    label = str(v.chapter);
    text = str(v.text);
  } else if (typeof v.chapter === "string") {
    text = str(v.chapter);
    label = str(v.label || v.title);
  } else if (str(v.text)) {
    label = str(v.label || v.title);
    text = str(v.text);
  }
  if (!text) return null;
  const also = isObj(v.chapter) ? v.chapter.also : v.also;
  return { chapter: { label: cut(label, 80), text: cut(text, 1500), ...(Array.isArray(also) ? { also } : {}) }, facts: factOps(v), habits: habitList(v), views: viewList(v), ...(turnOps(v).length ? { turns: turnOps(v) } : {}) };
}

/** The worker's turning-point ops wherever the model put them: a list under `turns`, or one `turn` object (read as an add). */
function turnOps(v) {
  const raw = Array.isArray(v.turns) ? v.turns : isObj(v.turn) ? [{ op: "add", ...v.turn }] : [];
  return raw.filter(isObj).slice(0, 4);
}

/** item 7: parse the worker's reply JSON, tolerating a cut reply. */
export function parseWorkerReply(text) {
  if (!text) return null;
  let s = String(text).trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(s);
  if (fence) s = fence[1].trim();
  const fo = firstObject(s);
  if (fo.body) {
    const got = workerShape(parseObj(fo.body));
    if (got) return got;
  }
  for (const cutStr of fo.cuts) {
    const got = workerShape(parseObj(cutStr));
    if (got) return got;
  }
  return null;
}

// ---------- quiet proposals (memory wave 1) ----------
/**
 * With config `proposals: "quiet"`, a pin or a rewrite the worker (or Consolidate) proposes is applied at once: the
 * proposal is kept as accepted with `auto: true` and what is needed to take it back, and the Activity gets a row
 * with an Undo. Never a retire or a merge. Left pending, for the user: a rewrite of a fact the user wrote or edited or
 * pinned, and a pin that would pass the pin limit. Returns how many were applied.
 */
export function applyQuiet(st, cfg, now) {
  if (!cfg || cfg.proposals !== "quiet") return 0;
  let n = 0;
  for (const p of st.proposals) {
    if (!isObj(p) || p.status !== "pending" || (p.op !== "pin" && p.op !== "rewrite")) continue;
    const target = st.facts.find((f) => f.id === arr(p.targets)[0] && f.status === "active");
    if (!target) continue;
    if (p.op === "rewrite") {
      const text = cut(str(p.text), 300);
      if (!text || (text === str(target.text) && !closesPlan(p, target)) || target.edited === true || target.pinned === true) continue;
      rewriteFact(st, p, target, text, now);
      settle(p, "accepted", now);
    } else {
      if (target.pinned === true || pinFact(st, target, "", Number(cfg.pinLimit) || 5, now)) continue;
      p.undo = { pinned: true };
    }
    p.auto = true;
    const text = p.op === "pin" ? str(target.text) : str(p.text);
    addActivity(st, "worker", "proposal.auto", "Applied a proposal by itself: " + str(p.op) + " " + quote(text), [p.id, target.id], now, { op: str(p.op), text });
    n++;
  }
  return n;
}

// ---------- review by risk (#184 P5) ----------
const knownSet = (f) => (f.knownBy === "all" ? null : new Set(arr(f.knownBy).map((k) => str(k).toLowerCase())));

// ---------- facts leave with the text they were read from (#691) ----------
/** A fact that stays whatever happens to its scene: written, edited, accepted, restored (`kept`) or pinned by the user, or a note of the Dashboard. A pin the worker applied by itself is not the user's. */
function userKeeps(st, f) {
  if (f.origin === "user" || f.origin === "dashboard" || f.edited === true || f.kept === true) return true;
  return f.pinned === true && !arr(st.proposals).some((p) => isObj(p) && p.op === "pin" && p.auto === true && p.status === "accepted" && arr(p.targets).includes(f.id));
}

/**
 * These chapters are rewritten or their messages are gone: what they alone stand behind leaves the record. Their facts retire
 * (`goneWith` names the chapter), except the ones `userKeeps`; a merge that holds one of them is taken apart and its other parts come
 * back; what these chapters reworded, retired or replaced in facts of other scenes by themselves is as it was before; their
 * waiting proposals expire. `also(f)`: more facts to treat as told there. Returns the retired facts.
 */
export function leaveWith(st, ids, now, also) {
  const gone = new Set(ids);
  const told = (f) => isObj(f) && f.origin === "chapter" && isObj(f.src) && (gone.has(str(f.src.chapter)) || (typeof also === "function" && also(f)));
  const byId = new Map(st.facts.filter(isObj).map((f) => [f.id, f]));
  for (const p of st.proposals.slice().reverse()) {
    if (!isObj(p) || !gone.has(str(p.chapter))) continue;
    if (p.status === "pending") {
      settle(p, "expired", now);
      continue;
    }
    if (p.auto !== true || p.status !== "accepted" || !isObj(p.undo)) continue;
    const target = byId.get(arr(p.targets)[0]);
    let back = false;
    if (p.op === "rewrite" && target && target.status === "active" && target.edited !== true && str(target.text) === cut(str(p.text), 300)) {
      unrewriteFact(st, p, target);
      target.updatedAt = now;
      back = true;
    } else if (p.op === "retire") back = Array.isArray(undoRetireOrMerge(st, p, now));
    if (!back) continue;
    p.status = "rejected";
    p.undone = true;
    p.settledAt = now;
  }
  const retire = (f) => {
    f.status = "retired";
    f.pinned = false;
    f.goneWith = isObj(f.src) ? str(f.src.chapter) : "";
    f.updatedAt = now;
    expireProposals(st, f.id, now);
  };
  // merges, the newest first: a merge of merges comes apart level by level
  const holds = (f, seen = new Set()) => !!f && !seen.has(f.id) && (told(f) || (f.origin === "merge" && arr(f.merges).some((id) => holds(byId.get(id), seen.add(f.id)))));
  for (const m of st.facts.slice().reverse()) {
    if (!isObj(m) || m.origin !== "merge" || m.status !== "active" || userKeeps(st, m) || !holds(m)) continue;
    retire(m);
    for (const id of arr(m.merges)) {
      const f = byId.get(id);
      if (!f || f.status !== "retired" || f.mergedInto !== m.id) continue;
      delete f.mergedInto;
      if (told(f) && !userKeeps(st, f)) continue;
      f.status = "active";
      f.updatedAt = now;
    }
  }
  const out = [];
  for (const f of st.facts) {
    if (!told(f) || f.status !== "active" || userKeeps(st, f)) continue;
    retire(f);
    out.push(f);
  }
  // what one of them had replaced holds again
  for (const f of out) {
    const old = f.supersedes ? byId.get(f.supersedes) : null;
    if (!old || old.status !== "superseded" || told(old) || st.facts.some((x) => isObj(x) && x.status === "active" && x.supersedes === old.id)) continue;
    old.status = "active";
    old.updatedAt = now;
  }
  return out;
}

/** Told by this chapter, or by one the user deleted whose messages lie inside the scene (its facts stayed, and no record names them any more). */
function toldInside(st, scene, line) {
  const have = new Set(st.chapters.map((c) => c.id));
  const at = new Map(line.map((m, i) => [m.id, i]));
  const inside = (id) => at.has(id) && at.get(id) >= scene.fromIdx && at.get(id) <= scene.toIdx;
  return (f) => !!str(f.src.chapter) && !have.has(f.src.chapter) && inside(f.src.from) && inside(f.src.to);
}

/**
 * Chapters whose first message was deleted, and facts whose chapter and messages are both gone, leave the record: the facts as
 * in `leaveWith`, the turning points with them. A hidden message is not a deleted one. What is left of such a scene gets a
 * chapter of its own. A stale chapter whose messages other chapters tell goes too. `msgs`: every message of the chat. Returns whether the record changed.
 */
export function dropGone(st, line, msgs, now) {
  const all = new Set(msgs.map((m) => m && m.id));
  const plain = (ch) => isObj(ch) && ch.kind !== "merged" && ch.edited !== true;
  const gone = st.chapters.filter((ch) => plain(ch) && !!str(ch.from) && !all.has(ch.from));
  const fresh = st.chapters.filter((ch) => isObj(ch) && (ch.stale !== true || ch.edited === true)).map((ch) => ({ ch, r: rangeOf(ch, line) })).filter((x) => !x.r.orphan);
  for (const ch of st.chapters) {
    if (!plain(ch) || ch.stale !== true || gone.includes(ch)) continue;
    const r = rangeOf(ch, line);
    if (!r.orphan && !untoldRuns(r, fresh.map((x) => x.r)).length) gone.push(ch);
  }
  const have = new Set(st.chapters.filter((ch) => !gone.includes(ch)).map((ch) => ch.id));
  const lost = (f) => !!str(f.src.chapter) && !have.has(f.src.chapter) && !!f.src.from && !!f.src.to && !all.has(f.src.from) && !all.has(f.src.to);
  if (!gone.length && !st.facts.some((f) => isObj(f) && f.status === "active" && f.origin === "chapter" && isObj(f.src) && lost(f) && !userKeeps(st, f))) return false;
  const ids = gone.map((ch) => ch.id);
  const left = leaveWith(st, ids, now, lost);
  for (const t of arr(st.turns).filter((x) => ids.includes(x.chapterId) && x.origin !== "user" && x.edited !== true)) dropTurn(st, t.id);
  st.chapters = st.chapters.filter((ch) => !gone.includes(ch));
  if (!gone.length && !left.length) return false;
  addActivity(st, "worker", "chapter.gone", gone.length + " chapters and " + left.length + " facts left the record: their messages were deleted", [...ids, ...left.map((f) => f.id)], now, { chapters: gone.length, facts: left.length });
  return true;
}

/** Is every message of the chat here? While a sync brings the files a part may be missing or the tail behind, and messages only look deleted. */
function wholeChat(rc) {
  const count = isObj(rc.meta) && isObj(rc.meta.transcript) ? rc.meta.transcript.count : null;
  if (Number.isInteger(count) && count !== rc.msgs.length) return false;
  const read = new Set(rc.msgs.map((m) => (chatOrigin(m) || {}).n));
  return chatPartsOf(rc.meta).every((p) => read.has(p.n));
}

/** Would merging these facts tell someone what only others knew? A restricted fact next to a public one, or restricted sets that differ. */
export function widensKnowledge(parts) {
  if (!Array.isArray(parts) || parts.length < 2) return false;
  const sets = parts.map(knownSet);
  if (sets.every((s) => s === null)) return false;
  if (sets.some((s) => s === null)) return true;
  const union = new Set(sets.flatMap((s) => [...s]));
  if (sets.some((s) => s.size < union.size)) return true;
  // who suspects one part would suspect all of them (#692)
  const hints = parts.map((f) => new Set(arr(f.suspectedBy).map((k) => str(k).toLowerCase())));
  const hinted = new Set(hints.flatMap((s) => [...s]));
  return hints.some((s) => s.size < hinted.size);
}

/** Why a change to these facts must wait for the user: "widens", "protected" (pinned, edited, written by the user, key) or "kind" (a change or belief fact); "" when it is routine. */
export function riskOf(st, p) {
  const targets = arr(p.targets).map((id) => st.facts.find((f) => f.id === id && f.status === "active")).filter(Boolean);
  if (!targets.length) return "";
  if (p.op === "merge" && widensKnowledge(targets)) return "widens";
  if (p.op !== "pin" && targets.some((f) => f.pinned === true || f.edited === true || f.origin === "user" || f.weight === "key")) return "protected";
  if (p.op !== "pin" && targets.some((f) => f.type === "change" || f.type === "belief")) return "kind";
  return "";
}

/**
 * A new fact the worker wants to add that the user should see first: a `change` fact (it overrides the card), or one
 * that says nearly the same of a subject as a fact the user pinned, wrote or edited without being a copy of it (it may
 * contradict it; a guess by shared word stems, three or more and half of the shorter text). "" when it is routine.
 */
export function addRisk(st, draft) {
  if (draft.type === "change") return "change";
  if (draft.type === "belief") return "belief";
  const mine = heldStems(draft.text);
  for (const f of st.facts) {
    if (!isObj(f) || f.status !== "active" || str(f.subject).toLowerCase() !== str(draft.subject).toLowerCase()) continue;
    if (!(f.pinned === true || f.edited === true || f.origin === "user")) continue;
    const other = new Set(heldStems(f.text));
    const shared = mine.filter((w) => other.has(w)).length;
    if (shared >= 3 && shared >= Math.ceil(Math.min(mine.length, other.size) * 0.5)) return "contradicts";
  }
  return "";
}

/** A new fact that waits: a proposal to add it (`facts` are drafts without ids), with why it waits. */
function queueAdd(st, drafts, why, reason, chapterId, now, origin) {
  st.counters.proposal = (Number(st.counters.proposal) || 0) + 1;
  st.proposals.push({ id: "p" + st.counters.proposal, op: "add", targets: [], facts: drafts, text: drafts[0] ? str(drafts[0].text) : "", why, reason, status: "pending", ...(chapterId ? { chapter: chapterId } : {}), ...(origin ? { origin } : {}), at: now });
}

/** The proposal's `add`: the drafts become facts with new ids; a draft that replaces a fact retires that one. Returns the new ids. */
function acceptAdd(st, p, now, line = []) {
  const ids = [];
  for (const d of arr(p.facts)) {
    if (!isObj(d) || !str(d.text)) continue;
    const { supersedes, ...rest } = d;
    const old = supersedes ? st.facts.find((f) => f.id === supersedes && f.status === "active") : null;
    // a draft written by an older plugin or by hand may lack fields the rest of the record relies on
    const fact = { subject: "world", knownBy: "all", type: "event", weight: "everyday", src: { from: null, to: null }, origin: "chapter", ...rest, id: "f" + ++st.counters.fact, status: "active", pinned: old ? old.pinned === true : rest.pinned === true, ...(old ? { supersedes: old.id } : {}), at: now, updatedAt: now };
    if (old) {
      old.status = "superseded";
      old.updatedAt = now;
    }
    st.facts.push(fact);
    if (str(fact.slot)) closeSlot(st, fact, line, now);
    ids.push(fact.id);
  }
  return ids;
}

/**
 * #692: what one fact made of others keeps besides the words and the knowers: the search words of all of them (facts are in
 * English, a chat mostly is not, so without them only vectors find the fact), who suspects it, who can prove it, and that it
 * is a secret when any part was one. Missing keys are left out.
 */
function knowingOf(parts, knownBy, text) {
  const words = parts.map((f) => arr(f.also));
  // a word of each part in turn, so a long list of the first does not push out the others
  const turns = Array.from({ length: Math.max(0, ...words.map((w) => w.length)) }, (_, i) => words.map((w) => w[i]).filter(Boolean)).flat();
  const also = cleanAlso(turns, text);
  const suspectedBy = knownBy === "all" ? [] : suspectsOf(parts.flatMap((f) => arr(f.suspectedBy)), knownBy);
  const provenBy = proversOf(parts.flatMap((f) => arr(f.provenBy)), knownBy).provenBy;
  const secret = knownBy !== "all" && parts.some((f) => f.secret === true);
  return { ...(suspectedBy.length ? { suspectedBy } : {}), ...(provenBy.length ? { provenBy } : {}), ...(secret ? { secret: true } : {}), ...(also.length ? { also } : {}) };
}

/** Facts merged before #692 get those back from their parts, once per chat; the user's own answer on who knows an edited fact stays. Returns whether the record changed. */
export function mendMerges(st) {
  if (st.mended) return false;
  st.mended = true;
  // facts are listed in the order they were made, so a merge of merges finds its parts already mended
  for (const f of st.facts) {
    if (!isObj(f) || f.origin !== "merge") continue;
    const parts = st.facts.filter((x) => isObj(x) && arr(f.merges).includes(x.id));
    const got = knowingOf(parts, f.knownBy, f.text);
    if (f.edited === true) for (const k of ["suspectedBy", "provenBy", "secret"]) delete got[k];
    for (const [k, v] of Object.entries(got)) if (f[k] === undefined) f[k] = v;
  }
  return true;
}

/**
 * Merges the facts of a merge proposal into one new fact (the parts are retired and point to it). Returns { merged, moved }
 * where `moved` lists the facts whose cause was repointed ([id, old because]) so an Undo can put them back.
 */
function mergeFacts(st, p, targets, text, now) {
  const first = targets[0];
  const knownBy = targets.some((f) => f.knownBy === "all") ? "all" : knownByOf(targets.flatMap((f) => arr(f.knownBy))) || "all";
  const weight = FACT_WEIGHTS[Math.max(...targets.map((f) => Math.max(0, FACT_WEIGHTS.indexOf(f.weight))))];
  const merged = {
    id: "f" + ++st.counters.fact,
    text,
    subject: first.subject,
    knownBy,
    ...knowingOf(targets, knownBy, text),
    type: first.type,
    weight,
    // the merged fact keeps a pin its parts of the same subject had: that subject's pin count does not grow
    pinned: targets.some((f) => f.pinned === true && sameName(f.subject, first.subject)),
    status: "active",
    src: isObj(first.src) ? { ...first.src } : { from: null, to: null },
    origin: "merge",
    merges: targets.map((f) => f.id),
    // #153: where its parts were told (the proposal worked it out); kept so a later pass still sees the count and the order
    ...(Array.isArray(p.whens) && p.whens.length ? { whens: p.whens.slice(0, 8) } : {}),
    at: now,
    updatedAt: now,
  };
  // #178: the survivor keeps the first cause of its parts that is not one of the parts themselves, and every
  // fact that named a part as its cause now names the survivor
  const partIds = new Set(targets.map((f) => f.id));
  const backsToPart = (id) => partIds.has(str((st.facts.find((x) => x.id === id) || {}).because));
  const cause = targets.map((f) => str(f.because)).find((id) => id && !partIds.has(id) && !backsToPart(id));
  if (cause) merged.because = cause;
  // #689: it says what its newest part says, so it stands there and not where the first part was told
  addPlaces(merged, targets.flatMap(placesOf));
  const moved = [];
  for (const f of st.facts) {
    if (!partIds.has(f.id) && partIds.has(str(f.because))) {
      moved.push([f.id, f.because]);
      f.because = merged.id;
    }
  }
  const was = targets.map((f) => [f.id, f.pinned === true]);
  for (const f of targets) {
    f.status = "retired";
    f.pinned = false;
    f.mergedInto = merged.id;
    f.updatedAt = now;
  }
  st.facts.push(merged);
  return { merged, moved, was };
}

/**
 * With config `proposals: "risky"`: every pending pin, rewrite, retire and merge applies by itself with an Undo, except
 * the risky ones (`riskOf`), which stay pending with `why`. Returns how many were applied. A rewrite or retire is never
 * applied to a fact the user pinned, wrote or edited: that is "protected" and waits.
 */
export function applyRisky(st, cfg, now) {
  if (!cfg || cfg.proposals !== "risky") return 0;
  let n = 0;
  for (const p of st.proposals) {
    if (!isObj(p) || p.status !== "pending" || !["pin", "rewrite", "retire", "merge"].includes(p.op)) continue;
    const why = riskOf(st, p);
    if (why) {
      p.why = why;
      continue;
    }
    const targets = arr(p.targets).map((id) => st.facts.find((f) => f.id === id && f.status === "active"));
    if (!targets.length || targets.some((f) => !f)) continue;
    const ids = [p.id, ...targets.map((f) => f.id)];
    let said = str(p.text);
    if (p.op === "rewrite") {
      const text = cut(str(p.text), 300);
      if (!text || (text === str(targets[0].text) && !closesPlan(p, targets[0]))) continue;
      rewriteFact(st, p, targets[0], text, now);
    } else if (p.op === "pin") {
      if (targets[0].pinned === true || pinFact(st, targets[0], "", Number(cfg.pinLimit) || 5, now)) continue;
      p.undo = { pinned: true };
      said = str(targets[0].text);
    } else if (p.op === "retire") {
      for (const f of targets) {
        f.status = "retired";
        f.pinned = false;
        f.updatedAt = now;
      }
      p.undo = { retired: targets.map((f) => f.id) };
      said = targets.map((f) => str(f.text)).join(" / ");
    } else {
      const text = cut(str(p.text), 300);
      if (!text || targets.length < 2) continue;
      const { merged, moved, was } = mergeFacts(st, p, targets, text, now);
      p.undo = { merged: merged.id, moved, was };
      ids.push(merged.id);
    }
    p.auto = true;
    settle(p, "accepted", now);
    addActivity(st, "worker", "proposal.auto", "Applied a proposal by itself: " + str(p.op) + " " + quote(said), ids, now, { op: str(p.op), text: said });
    n++;
  }
  return n;
}

/** #580: does this rewrite close a plan (the worker told how it ended)? Only a fact still of type plan. */
export const closesPlan = (p, fact) => isObj(p) && p.toType === "event" && isObj(fact) && fact.type === "plan";
/** What an Undo needs to put back when the rewrite closes a plan. */
const closeUndo = (p, fact) => (closesPlan(p, fact) ? { type: "plan" } : {});
/** A closing rewrite also turns the plan into an event, so it is no longer listed as open. */
function applyClosure(p, fact) {
  if (closesPlan(p, fact)) fact.type = "event";
}

/** Where the chapter behind a proposal ends: the message its new words speak for ("" for one Consolidate made). */
const proposalPlace = (st, p) => str((arr(st.chapters).find((ch) => isObj(ch) && ch.id === p.chapter) || {}).to);
/** A rewrite takes effect: the new words, the place they speak for (#689), and what an Undo or a branch needs to put back. */
function rewriteFact(st, p, fact, text, now) {
  p.undo = { text: str(fact.text), ...closeUndo(p, fact), asOf: arr(fact.asOf).slice() };
  fact.text = text;
  applyClosure(p, fact);
  addPlaces(fact, [proposalPlace(st, p)]);
  fact.updatedAt = now;
}
/** The fact as it was before that rewrite. */
function unrewriteFact(st, p, fact) {
  fact.text = str(p.undo.text);
  // #580: a closing rewrite turned the plan into an event: take that back too
  if (p.undo.type === "plan" && fact.type === "event") fact.type = "plan";
  // one applied before #689 did not keep the places: the migration gave it the chapter's
  const was = Array.isArray(p.undo.asOf) ? p.undo.asOf.slice() : arr(fact.asOf).filter((id) => id !== proposalPlace(st, p));
  if (was.length) fact.asOf = was;
  else delete fact.asOf;
}

/** Takes back an automatic retire or merge, unless a fact it touched changed since. */
function undoRetireOrMerge(st, p, now) {
  if (p.op === "retire") {
    const facts = arr(p.undo.retired).map((id) => st.facts.find((f) => f.id === id));
    if (!facts.length || facts.some((f) => !f || f.status !== "retired")) return { status: 409, json: { error: "changed since" } };
    for (const f of facts) {
      f.status = "active";
      f.updatedAt = now;
    }
    stillHolds(st, facts.map((f) => f.id));
    return facts;
  }
  const merged = st.facts.find((f) => f.id === p.undo.merged);
  if (!merged || merged.status !== "active" || merged.edited === true || str(merged.text) !== str(p.text)) return { status: 409, json: { error: "changed since" } };
  const parts = arr(p.targets).map((id) => st.facts.find((f) => f.id === id));
  if (parts.some((f) => !f || f.status !== "retired" || f.mergedInto !== merged.id)) return { status: 409, json: { error: "changed since" } };
  const pinned = new Map(arr(p.undo.was).map(([id, v]) => [id, v === true]));
  for (const f of parts) {
    f.status = "active";
    f.pinned = pinned.get(f.id) === true;
    delete f.mergedInto;
    f.updatedAt = now;
  }
  for (const [id, because] of arr(p.undo.moved)) {
    const f = st.facts.find((x) => x.id === id);
    if (f) f.because = because;
  }
  st.facts.splice(st.facts.indexOf(merged), 1);
  return parts;
}

/** POST /litopys/proposals op "undo": takes back a proposal applied by itself, unless the fact changed since. */
function undoProposal(st, p, now) {
  if (p.auto !== true || p.status !== "accepted" || !isObj(p.undo)) return { status: 409, json: { error: "nothing to undo" } };
  if (p.op === "retire" || p.op === "merge") {
    const done = undoRetireOrMerge(st, p, now);
    if (!Array.isArray(done)) return done;
    p.status = "rejected";
    p.undone = true;
    p.settledAt = now;
    addActivity(st, "user", "proposal.undo", "Took back a proposal: " + str(p.op) + " " + quote(p.op === "merge" ? str(p.text) : done.map((f) => str(f.text)).join(" / ")), [p.id, ...done.map((f) => f.id)], now, { op: str(p.op), text: p.op === "merge" ? str(p.text) : done.map((f) => str(f.text)).join(" / ") });
    return null;
  }
  const target = st.facts.find((f) => f.id === arr(p.targets)[0] && f.status === "active");
  if (!target) return { status: 409, json: { error: "target gone" } };
  if (p.op === "rewrite") {
    if (str(target.text) !== str(p.text)) return { status: 409, json: { error: "changed since" } };
    unrewriteFact(st, p, target);
  } else {
    if (target.pinned !== true) return { status: 409, json: { error: "changed since" } };
    target.pinned = false;
  }
  target.updatedAt = now;
  p.status = "rejected";
  p.undone = true;
  p.settledAt = now;
  const text = p.op === "pin" ? str(target.text) : str(p.text);
  addActivity(st, "user", "proposal.undo", "Took back a proposal: " + str(p.op) + " " + quote(text), [p.id, target.id], now, { op: str(p.op), text });
  return null;
}

// ---------- one answer at a time (#694) ----------
/** The questions a fact may answer; `about`: it needs a thing, a group or a person after it; `shared`: the answer is one for the whole story, whoever the fact is about. */
const SLOTS = { home: {}, job: { about: true }, rank: { about: true }, owner: { about: true, shared: true }, leader: { about: true, shared: true }, state: { about: true }, bond: { about: true } };
const SLOT_TYPES = new Set(["event", "trait", "change", "relation", "world"]);
/** A model's slot as kept ("owner: silver key", "bond: Bram"), or "" when it is none of the questions or lacks what it is about. */
export function slotOf(raw, type, canon = (n) => str(n)) {
  if (!SLOT_TYPES.has(type)) return "";
  const m = /^\s*([a-z]+)\s*(?:[:\-\u2013]\s*|\s+(?:of|at|in|with|to)\s+|\s+|$)(.*)$/iu.exec(str(raw));
  const kind = m ? m[1].toLowerCase() : "";
  if (!Object.hasOwn(SLOTS, kind)) return "";
  if (!SLOTS[kind].about) return kind;
  const about = kind === "bond" ? str(canon(m[2])) : wordTokensM3b(m[2]).slice(0, 5).join(" ");
  return about ? kind + ": " + cut(about, 60) : "";
}
/** What two facts must share to answer one question: the slot by word stems, and the subject unless the answer is shared. A bond is the same from both sides. */
function slotKeyOf(f) {
  const slot = str(f.slot);
  const kind = slot.split(":")[0];
  if (!Object.hasOwn(SLOTS, kind)) return "";
  const about = slot.slice(kind.length + 1).trim().toLowerCase();
  const subject = str(f.subject).toLowerCase();
  if (kind === "bond") return "bond|" + [subject, about].sort().join("|");
  return kind + "|" + (SLOTS[kind].shared ? "" : subject) + "|" + wordTokensM3b(about).map((w) => wordStemM3b(w).replace(/([a-z]{2}[^\W\ds])s$/, "$1")).join(" ");
}
/** Does everyone who knew the old fact know the new one? If not, the old one is still what they believe. */
const knowToo = (old, next) => next.knownBy === "all" || (Array.isArray(old.knownBy) && Array.isArray(next.knownBy) && old.knownBy.every((k) => next.knownBy.some((n) => sameName(k, n))));
/**
 * A new fact answers a question an older fact answers too: a proposal to retire the older one, which goes the way of every other
 * retire (at once with an Undo, or waiting for the user), and `replaces`, so the prompt can say what used to be. An answer told
 * later in the story is not touched.
 */
function closeSlot(st, fact, line, now) {
  const key = slotKeyOf(fact);
  if (!key) return;
  const place = factPlacer(line, new Map(st.chapters.filter(isObj).map((ch) => [ch.id, rangeOf(ch, line)])));
  const at = place(fact);
  const chapter = isObj(fact.src) ? str(fact.src.chapter) : "";
  // (two answers of one scene are left alone: it is mostly one thing said twice)
  const old = st.facts.filter((f) => isObj(f) && f !== fact && f.status === "active" && f.type !== "belief" && f.rumour !== true && slotKeyOf(f) === key && !(chapter && isObj(f.src) && f.src.chapter === chapter) && (place(f) ?? -1) <= (at ?? line.length)).sort((x, y) => (place(x) ?? -1) - (place(y) ?? -1));
  for (const f of old) {
    fact.replaces = f.id;
    // somebody who knew the old answer has not learned the new one: it stays for them, and `replacedFor` keeps it from the others
    if (!knowToo(f, fact)) continue;
    if (st.proposals.some((p) => isObj(p) && p.op === "retire" && p.status === "pending" && arr(p.targets).includes(f.id))) continue;
    st.proposals.push({ id: "p" + ++st.counters.proposal, op: "retire", targets: [f.id], reason: "a newer fact says how it stands now: " + cut(str(fact.text), 160), by: fact.id, status: "pending", ...(chapter ? { chapter } : {}), at: now });
  }
}

/** The user said the older answer still holds (a retire refused or undone, a fact restored): nothing takes its place any more. */
function stillHolds(st, ids) {
  for (const f of st.facts) if (isObj(f) && ids.includes(f.replaces)) delete f.replaces;
}
/**
 * `(fact) => true` for an active fact a newer answer took the place of, for the people of `minds` (sets of names): each of them who
 * knows the old one knows the new one. One the user pinned, wrote, edited or brought back stays, and so does one whose retire waits.
 */
function replacedFor(st, minds, key, groups) {
  const next = new Map();
  for (const f of arr(st.facts)) if (isObj(f) && f.status === "active" && str(f.replaces)) next.set(f.replaces, [...(next.get(f.replaces) || []), f]);
  if (!next.size || !minds.length) return () => false;
  const waits = new Set(arr(st.proposals).filter((p) => isObj(p) && p.op === "retire" && p.status === "pending").flatMap((p) => arr(p.targets)));
  const heads = minds.map((m) => (groups ? new Set([...m, ...groups.tokensFor(m)]) : m));
  const knows = (f, mind) => f.knownBy === "all" || (Array.isArray(f.knownBy) && f.knownBy.some((k) => mind.has(key(k))));
  return (f) => {
    if (!next.has(f.id) || f.pinned === true || f.edited === true || f.kept === true || f.origin === "user" || waits.has(f.id)) return false;
    return next.get(f.id).some((n) => heads.every((m) => !knows(f, m) || knows(n, m)));
  };
}

// ---------- applying the worker result ----------
/** Models drop "op" on new facts or say "new": no id means add. */
/** #416: the suspects of a fact, canonical, without its knowers (a knower knows, so does not merely suspect); at most 12. */
/**
 * #449 S2: who can prove a fact, cleaned: names (no group token), at most 12, each one a knower. A name that is not a knower yet
 * is returned in `learn` so the caller adds it to `knownBy` (holding proof means knowing). A fact everyone knows has no provers.
 */
export function proversOf(v, knownBy, canon) {
  const c = typeof canon === "function" ? canon : (x) => x;
  if (knownBy === "all") return { provenBy: [], learn: [] };
  const knowers = Array.isArray(knownBy) ? knownBy : [];
  const provenBy = [];
  const learn = [];
  for (const raw of Array.isArray(v) ? v : []) {
    const n = str(c(str(raw)));
    if (!n || isGroupToken(n) || provenBy.some((x) => sameName(x, n))) continue;
    provenBy.push(n);
    if (!knowers.some((k) => sameName(k, n))) learn.push(n);
  }
  return { provenBy: provenBy.slice(0, 12), learn: learn.slice(0, 12) };
}

export function suspectsOf(v, knownBy, canon) {
  const c = typeof canon === "function" ? canon : (x) => x;
  const knowers = Array.isArray(knownBy) ? knownBy : [];
  const out = [];
  for (const raw of Array.isArray(v) ? v : []) {
    const n = str(c(str(raw)));
    if (!n || isGroupToken(n) || knowers.some((k) => sameName(k, n)) || out.some((x) => sameName(x, n))) continue;
    out.push(n);
  }
  return out.slice(0, 12);
}

/** #692: names the way a model gives them: a list, or one string ("Aria", "Aria and Bram"). */
function namesIn(v) {
  if (Array.isArray(v)) return v.map((x) => str(x)).filter(Boolean);
  if (typeof v !== "string") return [];
  return str(v).replace(/\([^)]*\)/g, " ").split(/\s*[,;\/&+\n]\s*|\s+(?:and|\u0442\u0430|\u0456|\u0439|\u0438)\s+/iu).map((x) => str(x).replace(/^(?:only|just|\u043b\u0438\u0448\u0435|\u0442\u0456\u043b\u044c\u043a\u0438|\u0442\u043e\u043b\u044c\u043a\u043e)\s+|\s+(?:only|alone)$/giu, "")).filter(Boolean);
}
const EVERYONE = /^(?:all|everyone|everybody|public|\u0432\u0441\u0456|\u0443\u0441\u0456|\u0432\u0441\u0435)$/iu;
/** The people of the scene in other words than their names: "all present", "everyone in the scene", "\u0443\u0441\u0456 \u043f\u0440\u0438\u0441\u0443\u0442\u043d\u0456". */
const PRESENT = /\b(?:present|here|witness(?:es)?|others?|in the (?:scene|room))\b|\u043f\u0440\u0438\u0441\u0443\u0442\u043d|\u0441\u0432\u0456\u0434\u043a|\u0441\u0432\u0438\u0434\u0435\u0442\u0435\u043b|\u0443 \u0441\u0446\u0435\u043d\u0456|\u0432 \u0441\u0446\u0435\u043d\u0435/iu;
const NO_ONE = /^(?:none|nobody|no one|no-one)$/i;
/** Who knows a new fact by the model's `knownBy`: "all", the names it gave, or [] when it gave none (the caller takes the people of the scene). A secret is never everyone's while a name stands beside it. */
export function toldTo(v, secret) {
  const list = namesIn(v);
  // "all present" is the scene's people, whoever else is named
  if (list.some((n) => PRESENT.test(n) && !EVERYONE.test(n) && n === n.toLowerCase().replace(/^./, n[0]))) return [];
  const names = list.filter((n) => !EVERYONE.test(n));
  if (names.length < list.length && !(secret && names.length)) return "all";
  return names;
}

function factOp(op) {
  const raw = str(op.op || op.action).toLowerCase();
  if (raw === "add" || raw === "new" || raw === "create" || raw === "insert") return "add";
  if (raw === "update" || raw === "edit" || raw === "change") return "update";
  if (raw === "retire" || raw === "remove" || raw === "delete") return "retire";
  if (raw === "knows" || raw === "learn" || raw === "learns" || raw === "suspect" || raw === "suspects") return "knows";
  return raw || (op.id === undefined || op.id === null || op.id === "" ? "add" : "");
}

/**
 * #178: the id of the earlier fact a new fact says it came from, or "". Wherever the model put it ("because", "cause",
 * "caused_by"), as "f3", "F3", 3 or "f3: the river thawed"; only one id, and only a fact of this record that is not the
 * new fact itself. Anything else is ignored: a wrong or missing cause never fails the chapter.
 */
export function causeOf(st, op) {
  if (!isObj(op)) return "";
  const raw = [op.because, op.cause, op.causedBy, op.caused_by, op.dueTo].find((x) => x !== undefined && x !== null && x !== "" && (typeof x === "string" || typeof x === "number"));
  if (raw === undefined) return "";
  const m = /^\s*f?(\d{1,9})\b/i.exec(String(raw));
  if (!m) return "";
  const id = "f" + Number(m[1]);
  return arr(st && st.facts).some((f) => isObj(f) && f.id === id) ? id : "";
}

/** #184 P6: at most this many left-out ops are remembered for the Memory view. */
const SKIPS_MAX = 12;

/** Chapters stay in story order; one whose messages are gone goes last. */
function sortChapters(st, line) {
  const pos = new Map(st.chapters.map((c) => {
    const r = rangeOf(c, line);
    return [c, r.orphan ? line.length : r.fromIdx];
  }));
  st.chapters.sort((a, b) => pos.get(a) - pos.get(b));
}

/** item 8: mutate st including st.worker; returns the chapter object made. */
export function applyWorkerResult(st, work, parsed, ctx) {
  const { scene, replaces } = work;
  const absorbs = arr(work.absorbs);
  const { now, model, usage, ms, line } = ctx;
  // the entity registry (ctx.canon): a person keeps one name; "world" and "all" and unknown names stay as written
  const canon = typeof ctx.canon === "function" ? (n) => str(ctx.canon(str(n))) || str(n) : (n) => str(n);
  const chapterId = replaces || "c" + ++st.counters.chapter;
  const factAdds = [];
  let skipped = 0;
  // #580: plans this scene's worker told the ending of (their closing rewrites wait like any rewrite)
  let closed = 0;
  // #184 P6: what the worker left out of this scene's fact ops and why, so the Memory view can say so (last run only)
  const skips = [];
  const skip = (why, op, id) => {
    if (skips.length < SKIPS_MAX) skips.push({ why, text: cut(str(op && (op.text || op.reason)), 140), ...(id ? { id } : {}) });
  };

  // #691: the facts of the text that was here before leave first; one the new text tells again comes back as itself
  const before = replaces ? leaveWith(st, [replaces, ...absorbs], now, toldInside(st, scene, line)) : [];
  for (const t of arr(st.turns).filter((x) => absorbs.includes(x.chapterId) && x.origin !== "user" && x.edited !== true)) dropTurn(st, t.id);
  if (absorbs.length) st.chapters = st.chapters.filter((c) => !absorbs.includes(c.id));

  const newChapter = {
    id: chapterId,
    from: scene.from,
    to: scene.to,
    count: scene.count,
    sig: chapterSig(line.slice(scene.fromIdx, scene.toIdx + 1)),
    label: cut(parsed.chapter.label, 80) || scene.label || "",
    text: cut(parsed.chapter.text, 1500),
    kind: scene.kind,
    at: now,
  };
  const chapterAlso = ctx.searchWords === false ? [] : cleanAlso(parsed.chapter.also, newChapter.label + " " + newChapter.text);
  if (chapterAlso.length) newChapter.also = chapterAlso;
  if (scene.marked) newChapter.marked = true;
  if (scene.place) newChapter.place = scene.place;
  // #99: what each character remembers of the scene; only asked for (and kept) when the scene had a named character
  const views = ctx.cast && ctx.cast.length >= 1 ? cleanViews(parsed.views, ctx.cast, ctx.recollectChars, typeof ctx.canon === "function" ? canon : undefined) : [];
  if (views.length) newChapter.views = views;
  // #184 P2: who witnessed the scene, so a character's reply can leave out a chapter that character did not see
  const cast = dedupeNames(arr(ctx.witnesses).map(str).filter(Boolean).map(canon)).slice(0, CAST_MAX);
  if (cast.length) newChapter.cast = cast;
  if (model) newChapter.model = model;
  const at = replaces ? st.chapters.findIndex((c) => c.id === replaces) : -1;
  if (at >= 0) st.chapters[at] = newChapter;
  else st.chapters.push(newChapter);
  sortChapters(st, line);

  // Fact ops
  const ops = arr(parsed.facts);
  for (let oi = 0; oi < ops.length; oi++) {
    const op = ops[oi];
    if (!isObj(op)) break;
    if (factAdds.length >= 8) {
      // room for 8 new or changed facts a scene: the rest are not looked at
      for (const rest of ops.slice(oi)) if (isObj(rest)) skip("cap", rest, str(rest.id));
      break;
    }
    const opName = factOp(op);
    if (opName === "add") {
      const text = cut(op.text, 300);
      if (!text) continue;
      const subject = canon(op.subject) || "world";
      // a model that says nothing (or nothing usable) about who knows gets the people of the scene, not everyone (#184 P1a)
      // a group token stays only when it is one of this chat's groups (#184 P7)
      const chatGroupsHere = ctx.canon && ctx.canon.groups ? ctx.canon.groups : null;
      const given = toldTo(op.knownBy, op.secret === true);
      // "nobody" leaves the one it is about, never the whole scene
      const heard = given === "all" ? [] : given.map((n) => (NO_ONE.test(n) ? subject : n));
      const told = dedupeNames(heard.map(canon)).filter((n) => !isGroupToken(n) || (chatGroupsHere && chatGroupsHere.has(n)));
      const witnesses = dedupeNames(arr(ctx.witnesses).map(str).filter(Boolean).map(canon));
      let knownBy = given === "all" ? "all" : told.length ? told : witnesses.length ? witnesses : "all";
      // #184 P3: a fact that says what a flagged reply leaked does not make the leaking character a knower
      for (const h of arr(ctx.held)) {
        if (!h.texts.some((t) => saysHeld(text, t))) continue;
        const without = (list) => list.filter((k) => k.toLowerCase() !== canon(h.who).toLowerCase());
        knownBy = knownBy === "all" ? (witnesses.length ? without(witnesses) : knownBy) : without(knownBy);
        if (Array.isArray(knownBy) && !knownBy.length) knownBy = [subject];
      }
      // a character knows what is about them; models often list only the others
      if (Array.isArray(knownBy) && subject.toLowerCase() !== "world" && !knownBy.some((k) => k.toLowerCase() === subject.toLowerCase())) knownBy = [subject, ...knownBy];
      // #416: who only suspects it (never a knower), and whether its knowers keep it secret
      // #449 S2: who can prove it (each a knower)
      const proof = proversOf(namesIn(op.provenBy), knownBy, canon);
      if (proof.learn.length && Array.isArray(knownBy)) knownBy = [...knownBy, ...proof.learn];
      const suspectedBy = knownBy === "all" ? [] : suspectsOf(namesIn(op.suspectedBy), knownBy, canon);
      const secret = op.secret === true && knownBy !== "all";
      const typeMap = ["event", "trait", "change", "relation", "world", "plan"];
      const type = typeMap.includes(op.type) ? op.type : "event";
      const weightMap = ["everyday", "important", "key"];
      const weight = weightMap.includes(op.weight) ? op.weight : "everyday";
      // an active fact of the same subject already says it
      const dup = st.facts.some(
        (f) => f.status === "active" && str(f.subject).toLowerCase() === subject.toLowerCase() && sameFact(text, f.text),
      );
      if (dup) {
        skip("dup", op);
        continue;
      }
      // only repeats the card or the lorebook: the model sees those anyway
      if (ctx.sources && repeatsSource(text, ctx.sources)) {
        skipped++;
        skip("source", op);
        continue;
      }
      if (factAdds.length >= 8) break;
      const because = ctx.causes === false ? "" : causeOf(st, op);
      const also = ctx.searchWords === false ? [] : cleanAlso(op.also, text);
      const slot = ctx.slots === false ? "" : slotOf(op.slot, type, canon);
      // #184 P5: with "risky" a change fact, or one that may contradict what the user pinned or wrote, waits for a yes
      if (ctx.riskyAdds) {
        const why = addRisk(st, { text, subject, type });
        if (why) {
          if (!st.proposals.some((q) => q.op === "add" && q.status === "pending" && sameFact(str(q.text), text))) {
            queueAdd(st, [{ text, subject, knownBy, ...(suspectedBy.length ? { suspectedBy } : {}), ...(proof.provenBy.length ? { provenBy: proof.provenBy } : {}), ...(secret ? { secret: true } : {}), type, weight, pinned: false, ...(because ? { because } : {}), ...(also.length ? { also } : {}), ...(slot ? { slot } : {}), src: { from: scene.from, to: scene.to, chapter: chapterId }, origin: "chapter" }], why, "chapter " + chapterId, chapterId, now);
          }
          continue;
        }
      }
      const again = before.find((f) => f.status === "retired" && sameName(f.subject, subject) && sameFact(text, f.text));
      const fact = {
        id: again ? again.id : "f" + ++st.counters.fact,
        text,
        subject,
        knownBy,
        ...(suspectedBy.length ? { suspectedBy } : {}),
        ...(proof.provenBy.length ? { provenBy: proof.provenBy } : {}),
        ...(secret ? { secret: true } : {}),
        type,
        weight,
        pinned: false,
        status: "active",
        ...(because ? { because } : {}),
        ...(also.length ? { also } : {}),
        ...(slot ? { slot } : {}),
        src: { from: scene.from, to: scene.to, chapter: chapterId },
        origin: "chapter",
        at: now,
        updatedAt: now,
      };
      if (again) {
        st.facts[st.facts.indexOf(again)] = fact;
        before.splice(before.indexOf(again), 1);
      } else st.facts.push(fact);
      factAdds.push(fact);
      if (slot) closeSlot(st, fact, line, now);
      // only the user pins; the worker proposes a pin for a key fact (M4a)
      if (weight === "key") {
        fact.pinProposed = true;
        st.proposals.push({ id: "p" + ++st.counters.proposal, op: "pin", targets: [fact.id], reason: "key fact", status: "pending", chapter: chapterId, at: now });
      }
    } else if (opName === "knows") {
      // #416: someone came to know or to suspect a Known fact; a name a flagged reply leaked is not taken (#184 P3)
      const target = st.facts.find((f) => f.id === str(op.id) && f.status === "active");
      if (!target) {
        skip("gone", op, str(op.id));
        continue;
      }
      const leaked = new Set(arr(ctx.held).filter((h) => h.texts.some((t) => saysHeld(target.text, t))).map((h) => canon(h.who).toLowerCase()));
      const fresh = (v) => dedupeNames(namesIn(v).filter((n) => !EVERYONE.test(n) && !NO_ONE.test(n)).map(canon)).filter((n) => !leaked.has(n.toLowerCase()) && !isGroupToken(n));
      // #449 S2: holding proof means knowing: a prover joins the knowers
      const proofIn = target.knownBy === "all" ? [] : fresh(op.provenBy);
      const learn = [...fresh(op.knownBy), ...proofIn];
      let changed = false;
      if (learn.length && target.knownBy !== "all") {
        const was = arr(target.knownBy);
        const add = learn.filter((n) => !was.some((k) => sameName(k, n)));
        if (add.length) {
          target.knownBy = [...was, ...add];
          changed = true;
        }
      }
      if (target.knownBy !== "all") {
        const sus = suspectsOf([...arr(target.suspectedBy), ...fresh(op.suspectedBy)], target.knownBy, canon);
        if (sus.length !== arr(target.suspectedBy).length || changed) {
          if (sus.length) target.suspectedBy = sus;
          else delete target.suspectedBy;
          changed = true;
        }
      } else if (target.suspectedBy) {
        delete target.suspectedBy;
        changed = true;
      }
      if (proofIn.length) {
        const proof = proversOf([...arr(target.provenBy), ...proofIn], target.knownBy, canon).provenBy;
        if (proof.length !== arr(target.provenBy).length) {
          target.provenBy = proof;
          changed = true;
        }
      }
      if (changed) target.updatedAt = now;
      else skip("same", op, target.id);
    } else if (opName === "update") {
      const id = str(op.id);
      const target = st.facts.find((f) => f.id === id && f.status === "active");
      if (!target) {
        skip("gone", op, id);
        continue;
      }
      const text = cut(op.text, 300);
      if (!text) continue;
      // the user's own wording is never replaced by the worker, only proposed (M4a)
      if ((op.type === "change" || target.type === "change") && target.edited !== true && ctx.riskyAdds) {
        // #184 P5: a new version of a change fact waits for a yes; accepting it retires the old one
        const because = ctx.causes === false ? "" : causeOf(st, op);
        if (!st.proposals.some((q) => q.op === "add" && q.status === "pending" && arr(q.facts).some((d) => isObj(d) && d.supersedes === target.id))) {
          queueAdd(st, [{ text, subject: target.subject, knownBy: target.knownBy, ...knowingOf([target], target.knownBy, text), ...(str(target.slot) ? { slot: target.slot } : {}), weight: target.weight, pinned: target.pinned, type: "change", ...(because && because !== target.id ? { because } : {}), supersedes: target.id, src: { from: scene.from, to: scene.to, chapter: chapterId }, origin: "chapter" }], "change", "chapter " + chapterId, chapterId, now);
        }
      } else if ((op.type === "change" || target.type === "change") && target.edited !== true) {
        // Apply at once: supersede
        target.status = "superseded";
        target.updatedAt = now;
        const because = ctx.causes === false ? "" : causeOf(st, op);
        const newFact = {
          id: "f" + ++st.counters.fact,
          text,
          subject: target.subject,
          knownBy: target.knownBy,
          ...knowingOf([target], target.knownBy, text),
          ...(str(target.slot) ? { slot: target.slot } : {}),
          weight: target.weight,
          pinned: target.pinned,
          type: "change",
          // the old version's own cause is no cause of the new one
          ...(because && because !== target.id ? { because } : {}),
          supersedes: target.id,
          status: "active",
          src: { from: scene.from, to: scene.to, chapter: chapterId },
          origin: "chapter",
          at: now,
          updatedAt: now,
        };
        st.facts.push(newFact);
        factAdds.push(newFact);
      } else {
        // a rewrite of an ordinary fact is never silent: a proposal
        const identical = st.proposals.some((p) => p.op === "rewrite" && p.status === "pending" && arr(p.targets).includes(target.id));
        // #580: a plan told how it ended: the rewrite also turns it into an event, so it stops being listed as open
        const closes = target.type === "plan" && str(op.type).toLowerCase() === "event";
        // the worker restating a fact in nearly the same words is no change (the Consolidate pass has the same rule); a closure is a change of type too
        if (identical || (!closes && sameFact(target.text, text))) skip("same", op, target.id);
        else {
          st.proposals.push({
            id: "p" + ++st.counters.proposal,
            op: "rewrite",
            targets: [target.id],
            text,
            reason: "chapter " + chapterId,
            ...(closes ? { toType: "event" } : {}),
            status: "pending",
            chapter: chapterId,
            at: now,
          });
          if (closes) closed++;
        }
      }
    } else if (opName === "retire") {
      const id = str(op.id);
      const target = st.facts.find((f) => f.id === id && f.status === "active");
      if (!target) {
        skip("gone", op, id);
        continue;
      }
      const reason = cut(op.reason, 200);
      const identical = st.proposals.some((p) => p.op === "retire" && p.status === "pending" && arr(p.targets).includes(target.id));
      if (identical) skip("same", op, target.id);
      else {
        st.proposals.push({
          id: "p" + ++st.counters.proposal,
          op: "retire",
          targets: [target.id],
          reason,
          status: "pending",
          chapter: chapterId,
          at: now,
        });
      }
    }
  }

  // A turning point of the scene, and how characters feel now about earlier ones (#288)
  if (ctx.turns !== false) {
    applyTurns(st, { scene, chapterId, chapterText: newChapter.text, ops: parsed.turns, now, canon, witnesses: ctx.witnesses, replaces, mark: scene.marked === true, lies: ctx.lies });
  }

  // Habits the characters showed (#106), kept on the chat record itself (a rebuild keeps its own generation apart)
  if (ctx.habits) {
    const earned = applyHabits(ctx.habitsStore || st, parsed.habits, {
      now,
      chapterId,
      earnAfter: ctx.earnAfter || 2,
      userName: ctx.userName,
      userNames: ctx.userNames,
      isCardName: ctx.isCardName,
      sources: ctx.sources,
      cardRules: ctx.cardRules,
    });
    // what the worker offered and what was kept, so a report "no habits are found" says which it was: none offered, or all repeated the card
    ctx.habitsStats = { got: earned.got, added: earned.added + earned.earned, repeatsCard: earned.repeatsCard, over: earned.over, ...(earned.user ? { user: earned.user } : {}) };
    // the activity log tells it like a level reached: who earned what, and who was seen with a habit the first time
    for (const k of earned.earnedList) addActivity(ctx.habitsStore || st, "worker", "habit.earn", k.who + " earned the habit " + quote(k.name), [k.id], now, { who: k.who, name: k.name, seen: k.seen });
    for (const k of earned.addedList) addActivity(ctx.habitsStore || st, "worker", "habit.seen", k.who + " showed a habit: " + quote(k.name), [k.id], now, { who: k.who, name: k.name });
  }

  // Keep proposals at most 100 entries (drop oldest non-pending first)
  if (st.proposals.length > 100) {
    const nonPending = st.proposals.filter((p) => p.status !== "pending");
    let excess = st.proposals.length - 100;
    while (excess > 0 && nonPending.length) {
      const idx = st.proposals.indexOf(nonPending.shift());
      if (idx !== -1) {
        st.proposals.splice(idx, 1);
        excess--;
      }
    }
    while (st.proposals.length > 100) st.proposals.shift();
  }

  st.worker = {
    lastRunAt: now,
    lastProgressAt: now,
    lastScene: { from: scene.from, to: scene.to },
    ok: true,
    ms,
    usage,
    facts: { got: arr(parsed.facts).length, added: factAdds.length, ...(skipped ? { skipped } : {}), ...(closed ? { closed } : {}) },
    ...(ctx.habitsStats ? { habits: ctx.habitsStats } : {}),
    ...(skips.length ? { skips, chapter: chapterId } : {}),
  };
  if (ctx.reply) st.worker.reply = cut(ctx.reply, 4000);
  delete st.worker.error;
  delete st.worker.retryAt;
  // this scene is written: whatever was counted against it is over
  if (arr(st.refused).length) st.refused = st.refused.filter((x) => isObj(x) && !(x.from === scene.from && x.to === scene.to) && line.some((m) => m.id === x.from));
  return newChapter;
}

/**
 * Why a reply could not be used. A model that thinks fills a small output limit with thinking and the JSON comes back cut
 * (Molfar.Vertep#588): say that, with the numbers, so the reader knows to pick another model. `limit` is the call's
 * max_tokens; the counts cover every call the engine made for it.
 */
export function badReply(reply, limit) {
  if (reply && reply.error) return str(reply.error);
  const usage = (reply && reply.usage) || {};
  const output = Number(usage.output) || 0;
  const thinking = Number(usage.reasoning) || 0;
  if (thinking > 0 && thinking >= output * 0.5 && output >= limit * 0.9) return "the answer was cut: " + thinking + " of " + output + " output tokens went to thinking. Pick a model that thinks less";
  if (output >= limit * 0.9) return "the answer was cut at the token limit (" + output + " tokens)";
  return "empty or invalid reply";
}

/** item 8 failure: sets st.worker only. */
export function failWorker(st, work, message, ctx) {
  const { now, ms, usage } = ctx;
  const before = isObj(st.worker) ? st.worker : {};
  st.worker = {
    lastRunAt: now,
    lastScene: { from: work.scene.from, to: work.scene.to },
    ok: false,
    error: cut(message, 200) || "worker failed",
    retryAt: now + RETRY_MS,
  };
  if (before.lastProgressAt) st.worker.lastProgressAt = before.lastProgressAt;
  if (ms !== undefined) st.worker.ms = ms;
  if (usage !== undefined) st.worker.usage = usage;
  if (ctx.reply) st.worker.reply = cut(ctx.reply, 4000);
}

// ---------- chat files and sidecars ----------

export function emptyChat(chatId) {
  return {
    v: 2,
    chatId,
    migrated: false,
    chapters: [],
    facts: [],
    proposals: [],
    scene: { openFrom: null },
    arcs: [],
    habits: [],
    turns: [],
    counters: { chapter: 0, fact: 0, proposal: 0, arc: 0, habit: 0, turn: 0 },
  };
}

/** The worker's habit reports; a model that still answers with the old name "skills" is understood too. */
const habitList = (v) => (Array.isArray(v.habits) ? v.habits : Array.isArray(v.skills) ? v.skills : []).slice(0, 6);

/** The worker's recollections wherever the model put them: a list of {who, text}, or a map from a name to the text. */
function viewList(v) {
  const raw = [v.views, v.recollections, v.memories, isObj(v.chapter) ? v.chapter.views : undefined].find((x) => Array.isArray(x) || isObj(x));
  const list = Array.isArray(raw) ? raw : isObj(raw) ? Object.entries(raw).map(([who, text]) => ({ who, text })) : [];
  return list.filter(isObj).slice(0, 2 * VIEWS_MAX);
}

/** A text of at most n characters: whole when it fits, else cut after the last sentence end in its second half, else at the last space (never in the middle of a word). */
export function cutAtSentence(text, n) {
  if (text.length <= n) return text;
  const head = text.slice(0, n);
  const ends = [...head.matchAll(/[.!?…](?=["'”»)\]]*(?:\s|$))/g)].map((m) => m.index + 1);
  const end = ends.length ? ends[ends.length - 1] : 0;
  if (end >= n / 2) return head.slice(0, end).trim();
  const space = head.lastIndexOf(" ");
  return (space > 0 ? head.slice(0, space) : head).trim();
}

/**
 * The recollections of one chapter as kept: only a name of the scene's cast (spelled as the scene spells it), one per
 * character, text trimmed. `cast` empty = unknown, then any name stays.
 */
export function cleanViews(list, cast, max = VIEW_CHARS, canon) {
  // with a canon (the entity registry), a name is the person's canonical name, whichever way the model spells it
  const nm = typeof canon === "function" ? (n) => str(canon(str(n))) || str(n) : (n) => str(n);
  const byLower = new Map(arr(cast).map((n) => [nm(n).toLowerCase(), nm(n)]));
  const done = new Set();
  const out = [];
  for (const x of arr(list)) {
    if (!isObj(x)) continue;
    const key = nm(x.who || x.name || x.character).toLowerCase();
    const who = byLower.size ? byLower.get(key) : nm(x.who || x.name || x.character);
    const text = cutAtSentence(str(x.text || x.memory || x.view).trim(), max);
    if (!who || !text || done.has(who.toLowerCase())) continue;
    done.add(who.toLowerCase());
    out.push({ who, text });
    if (out.length >= VIEWS_MAX) break;
  }
  return out;
}

export function loadChatFile(fsx, chatId) {
  const st = readJson(fsx, CHAT_DIR + chatId + ".json", null);
  if (!isObj(st)) return null;
  st.v = typeof st.v === "number" ? st.v : 2;
  st.chatId = st.chatId || chatId;
  st.migrated = st.migrated === true;
  st.chapters = arr(st.chapters);
  st.facts = arr(st.facts);
  st.proposals = arr(st.proposals);
  st.scene = isObj(st.scene) ? st.scene : { openFrom: null };
  st.counters = isObj(st.counters)
    ? {
        chapter: Number(st.counters.chapter) || 0,
        fact: Number(st.counters.fact) || 0,
        proposal: Number(st.counters.proposal) || 0,
        arc: Number(st.counters.arc) || 0,
        habit: Number(st.counters.habit ?? st.counters.skill) || 0,
        turn: Number(st.counters.turn) || 0,
      }
    : { chapter: 0, fact: 0, proposal: 0, arc: 0, habit: 0, turn: 0 };
  st.arcs = arr(st.arcs).filter(isObj);
  // turning points (#288): their own list, so fact ranking, merging and compression never touch them
  st.turns = arr(st.turns).filter(isObj);
  // habits were called skills until 4.67.0
  st.habits = arr(st.habits ?? st.skills).filter(isObj);
  delete st.skills;
  st.rev = Number(st.rev) || 0;
  st.activity = arr(st.activity);
  st.skipScenes = arr(st.skipScenes);
  st.marks = arr(st.marks).filter(isObj);
  return st;
}

/**
 * Write the record unless someone else saved it since it was read (M4a): routes and the tick
 * normally run one at a time on the engine's single sandbox thread, but a replaced or retiring
 * sandbox worker can overlap another. false = the file on disk moved on; reload and redo.
 */
export function saveChatFile(fsx, st) {
  const disk = readJson(fsx, CHAT_DIR + st.chatId + ".json", null);
  if (isObj(disk) && (Number(disk.rev) || 0) !== (Number(st.rev) || 0)) return false;
  st.rev = (Number(st.rev) || 0) + 1;
  fsx.write(CHAT_DIR + st.chatId + ".json", JSON.stringify(st, null, 2));
  // the far-tier digest of this chat is now out of date; the next long chain that needs it makes it again (#288)
  try {
    fsx.remove(FAR_DIR + st.chatId + ".json");
  } catch {}
  return true;
}

const ACTIVITY_KEEP = 100;
/**
 * M4a: one line of the Activity tab, newest last. by: user|worker|sweep|notes|rebuild. text is an
 * English sentence (logs, Molfar); data holds the values the UI puts into its own words.
 */
export function addActivity(st, by, kind, text, ids, now, data) {
  st.activity = arr(st.activity);
  const row = { at: now || Date.now(), by, kind, text: cut(text, 200), ids: arr(ids).map(str).filter(Boolean) };
  if (isObj(data)) row.data = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? cut(v, 160) : v]));
  st.activity.push(row);
  if (st.activity.length > ACTIVITY_KEEP) st.activity.splice(0, st.activity.length - ACTIVITY_KEEP);
}

/**
 * Vectors in files that never pass the engine's cap on a plugin write (4 MB; a 3072-number model makes about 25 KB a vector).
 * A map that does not fit in about 2 MB goes on in `<name>.p2.json`, `.p3.json`, ... and the main file carries `_more: <how many
 * extra files>` (a key never starts with `_`). A small one keeps the one file, the format every older version reads.
 * `field` names the object inside the file that holds the map (`chunks` for a Data Bank file); "" = the file itself is the map.
 * The engine plugin keeps a copy of the reading side (shelf vectors, the lorebook cache): change both together.
 */
const VECTOR_PART_CHARS = 2000000;
/** Never more than this many extra files, whatever a damaged `_more` says. */
const VECTOR_PARTS_MAX = 200;
const VECTOR_MORE = "_more";
const partPath = (dir, name, k) => dir + name + ".p" + k + ".json";

/** The file as an object with every extra file's entries merged into its map (null: no file or not an object). */
function splitRead(fsx, dir, name, field) {
  const raw = readJson(fsx, dir + name + ".json", null);
  if (!isObj(raw)) return null;
  const more = Number(raw[VECTOR_MORE]);
  delete raw[VECTOR_MORE];
  if (field && !isObj(raw[field])) return raw;
  const map = field ? raw[field] : raw;
  if (Number.isInteger(more) && more > 0) {
    // a part that is missing or damaged only makes its entries gaps: they are made again
    for (let k = 2; k <= Math.min(more, VECTOR_PARTS_MAX) + 1; k++) {
      const part = readJson(fsx, partPath(dir, name, k), null);
      const pm = isObj(part) ? (field ? part[field] : part) : null;
      if (isObj(pm)) for (const id of Object.keys(pm)) if (!(id in map)) map[id] = pm[id];
    }
  }
  return raw;
}

/** Write a file only when it is not already so: a long record's older parts do not change when a batch is added at the end. */
function writeIfChanged(fsx, rel, text) {
  try {
    if (fsx.read(rel) === text) return;
  } catch {}
  fsx.write(rel, text);
}

/** Write `raw` (an object whose map is `raw[field]`, or itself) in as many files as it needs; `prep` may reshape an entry. */
function splitWrite(fsx, dir, name, raw, field, prep) {
  const map = field ? raw[field] : raw;
  const parts = [{}];
  let size = 0;
  for (const id of Object.keys(map)) {
    if (id === VECTOR_MORE) continue;
    const entry = prep ? prep(map[id]) : map[id];
    const len = JSON.stringify(entry).length + id.length + 8;
    if (size > 0 && size + len > VECTOR_PART_CHARS) {
      parts.push({});
      size = 0;
    }
    parts[parts.length - 1][id] = entry;
    size += len;
  }
  // the extra files first and the main file last: a reader that comes in between sees the old record or gaps, never a torn one
  for (let k = 1; k < parts.length; k++) writeIfChanged(fsx, partPath(dir, name, k + 1), JSON.stringify(field ? { [field]: parts[k] } : parts[k]));
  let main = parts[0];
  if (field) {
    main = { ...raw, [field]: parts[0] };
    delete main[VECTOR_MORE];
  }
  if (parts.length > 1) main[VECTOR_MORE] = parts.length - 1;
  writeIfChanged(fsx, dir + name + ".json", JSON.stringify(main));
  // extra files of an older, longer record
  const stale = new RegExp("^" + name + "\\.p(\\d+)\\.json$");
  let names = [];
  try {
    names = fsx.list(dir.replace(/\/$/, ""));
  } catch {}
  for (const f of names) {
    const m = stale.exec(f);
    if (m && Number(m[1]) > parts.length) {
      try {
        fsx.remove(dir + f);
      } catch {}
    }
  }
}

/**
 * Copy one split record (`name.json` and `name.pN.json`) from `legacyDir` to `dir`. True when it was copied. The old files stay:
 * a removal travels through the sync, and a device that had not updated yet lost its vectors that way and embedded everything again (#389).
 */
function adoptLegacy(fsx, legacyDir, dir, name) {
  let main = null;
  try {
    main = fsx.read(legacyDir + name + ".json");
  } catch {
    return false;
  }
  const isPart = (f) => f.startsWith(name + ".p") && f.endsWith(".json") && /^[0-9]+$/.test(f.slice(name.length + 2, -5));
  let names = [];
  try {
    names = fsx.list(legacyDir.replace(/[/]$/, ""));
  } catch {}
  const parts = names.filter(isPart);
  try {
    for (const f of parts) fsx.write(dir + f, fsx.read(legacyDir + f));
    fsx.write(dir + name + ".json", main); // the main file last: with it there, the move is whole
  } catch {
    return false;
  }
  return true;
}

/** A chat's vectors: `.cache/litopys/vectors/<chatId>.json` = `{ id: { hash, vector, m? } }`. */
export function loadVectors(fsx, chatId) {
  const got = splitRead(fsx, VECTOR_DIR, chatId, "");
  if (got) return got;
  return (adoptLegacy(fsx, LEGACY_VECTOR_DIR, VECTOR_DIR, chatId) ? splitRead(fsx, VECTOR_DIR, chatId, "") : null) || {};
}

export function saveVectors(fsx, chatId, map) {
  // numbers rounded to 4 decimals, as the Data Bank vectors are: no visible change to a cosine, and a third less to write
  splitWrite(fsx, VECTOR_DIR, chatId, map, "", (e) => (isObj(e) && Array.isArray(e.vector) ? { ...e, vector: e.vector.map((n) => Math.round(n * 1e4) / 1e4) } : e));
}

// ---------- migration ----------

export function migrateChat(fsx, chatId, meta, line, now) {
  const st = emptyChat(chatId);
  st.migrated = true;

  const activeFacts = () => st.facts.filter((f) => f.status === "active");

  function addFact(text, extras) {
    const t = str(text);
    if (!t) return null;
    if (activeFacts().some((f) => sameFact(t, f.text))) return null;
    st.counters.fact += 1;
    const id = "f" + st.counters.fact;
    st.facts.push({
      id,
      text: t,
      subject: "world",
      knownBy: "all",
      type: "event",
      weight: "everyday",
      pinned: false,
      status: "active",
      origin: "migrated",
      at: now,
      updatedAt: now,
      ...extras,
    });
    return id;
  }

  const store = loadStore(fsx);
  const oldChat = (store && store.chats && store.chats[chatId]) || null;
  if (oldChat && Array.isArray(oldChat.worldFacts)) {
    for (const old of oldChat.worldFacts) {
      if (!isObj(old)) continue;
      const kind = String(old.kind || "").toLowerCase();
      const type = kind === "npc" ? "trait" : kind === "event" ? "event" : "world";
      const status = old.status === "retired" ? "retired" : "active";
      addFact(old.text, {
        type,
        status,
        at: old.at || now,
        updatedAt: old.updatedAt || now,
        weight: "everyday",
        origin: "migrated",
      });
    }
  }

  const vectors = loadVectors(fsx, chatId);
  let vectorsChanged = false;
  const memories = readJson(fsx, "chats/" + chatId + ".memories.json", []);
  if (Array.isArray(memories)) {
    for (const m of memories) {
      if (!isObj(m)) continue;
      const t = str(m.text);
      if (!t) continue;
      const weight = vaultWeight(m);
      const id = addFact(t, {
        weight,
        pinned: !!m.pinned,
        type: "event",
        origin: "migrated",
        at: m.at || now,
        updatedAt: now,
      });
      if (id && Array.isArray(m.vector) && m.vector.length > 0) {
        vectors[id] = { hash: fnv1a(t), vector: m.vector };
        vectorsChanged = true;
      }
    }
  }
  if (vectorsChanged) saveVectors(fsx, chatId, vectors);

  if (meta && meta.summary && meta.memoryCutoffMessageId && line && line.length) {
    const cutoffIdx = line.findIndex((m) => m && m.id === meta.memoryCutoffMessageId);
    if (cutoffIdx >= 0) {
      const slice = line.slice(0, cutoffIdx + 1);
      st.counters.chapter += 1;
      st.chapters.push({
        id: "c" + st.counters.chapter,
        from: line[0].id,
        to: meta.memoryCutoffMessageId,
        count: slice.length,
        sig: chapterSig(slice),
        label: "",
        text: str(meta.summary),
        kind: "merged",
        place: null,
        at: now,
      });
    }
  }

  return st;
}

// ---------- fork ----------

export function forkFrom(fsx, parentSt, parentLine, parentMessageId, chatId, childLine, now) {
  const child = emptyChat(chatId);
  child.migrated = true;
  child.counters = {
    chapter: Number(parentSt.counters.chapter) || 0,
    fact: Number(parentSt.counters.fact) || 0,
    proposal: Number(parentSt.counters.proposal) || 0,
    turn: Number(parentSt.counters.turn) || 0,
  };

  const boundaryIndex = parentMessageId != null ? parentLine.findIndex((m) => m && m.id === parentMessageId) : parentLine.length - 1;
  const copyAll = parentMessageId == null;
  const copiedIds = new Set();

  for (const ch of parentSt.chapters) {
    const r = rangeOf(ch, parentLine);
    if (r.orphan || r.toIdx < 0) continue;
    if (copyAll || r.toIdx <= boundaryIndex) {
      child.chapters.push({ ...ch });
      copiedIds.add(ch.id);
    }
  }

  // #689: a merge that also holds what was told after the branch point stays behind, and its parts come along instead
  const byId = new Map(parentSt.facts.map((f) => [f.id, f]));
  const isLater = (id) => parentLine.findIndex((m) => m && m.id === id) > boundaryIndex;
  const splits = (f) => !copyAll && f.origin === "merge" && placesOf(f).some(isLater) && arr(f.merges).length > 0 && arr(f.merges).every((id) => byId.has(id));
  const inForce = (f, seen = new Set()) => {
    if (!f || seen.has(f.id)) return false;
    if (f.status !== "retired") return true;
    return !!f.mergedInto && inForce(byId.get(f.mergedInto), seen.add(f.id));
  };

  for (const f of parentSt.facts) {
    if (splits(f)) continue;
    let include = false;
    if (!f.src || f.src.to == null) {
      include = true;
    } else {
      const idx = parentLine.findIndex((m) => m && m.id === f.src.to);
      if (idx === -1) continue;
      if (copyAll || idx <= boundaryIndex) include = true;
    }
    if (include) {
      child.facts.push({ ...f });
      copiedIds.add(f.id);
    }
  }

  // the Dashboard's notes and lies come along in a branch (#693): one that is a fact here already is not moved again
  const said = readDash(fsx, parentSt.chatId);
  const notes = new Map(Object.values(isObj(said) && isObj(said.notebook) ? said.notebook : {}).flatMap(arr).filter(isObj).map((n) => [str(n.id), str(n.text)]));
  child.fromNotes = arr(parentSt.fromNotes).filter((id) => !notes.has(id) || child.facts.some((f) => sameFact(notes.get(id), f.text)));
  child.fromLies = arr(parentSt.fromLies).filter((x) => child.facts.some((f) => f.lie && f.lie + "~" + f.holder === x && f.status === "active"));

  for (const f of child.facts) {
    if (f.status === "retired" && f.mergedInto && !copiedIds.has(f.mergedInto) && inForce(byId.get(f.mergedInto))) {
      f.status = "active";
      delete f.mergedInto;
    }
  }
  // words a later chapter gave a fact are taken back, newest first, where the record still knows the old ones
  if (!copyAll) {
    for (const p of arr(parentSt.proposals).slice().reverse()) {
      if (!isObj(p) || p.status !== "accepted" || !isObj(p.undo) || !isLater(proposalPlace(parentSt, p))) continue;
      // what a later chapter retired by itself (an answer it replaced, #694) still holds here
      if (p.op === "retire") for (const f of child.facts) if (arr(p.undo.retired).includes(f.id) && f.status === "retired" && !f.mergedInto) f.status = "active";
      if (p.op !== "rewrite" || !str(p.undo.text)) continue;
      const f = child.facts.find((x) => x.id === arr(p.targets)[0]);
      if (f && str(f.text) === str(p.text)) unrewriteFact(parentSt, p, f);
    }
  }
  dropLostCauses(child.facts);
  // a turning point belongs to its chapter: it comes along when that chapter does; an override whose cause stayed behind is undone here (#288)
  for (const t of arr(parentSt.turns)) {
    if (!isObj(t) || !(copyAll || !t.chapterId || copiedIds.has(t.chapterId))) continue;
    child.turns.push({ ...t });
    copiedIds.add(t.id);
  }
  const turnIds = new Set(child.turns.map((t) => t.id));
  for (const t of child.turns) {
    if (t.overriddenBy && !turnIds.has(t.overriddenBy)) delete t.overriddenBy;
    if (t.overrides && !turnIds.has(t.overrides)) delete t.overrides;
    if (arr(t.pending).length) t.pending = t.pending.filter((x) => isObj(x) && turnIds.has(str(x.by || t.id)));
  }
  // a superseded fact whose successor stayed behind in the parent is current here
  for (const f of child.facts) {
    if (f.status !== "superseded") continue;
    const successor = parentSt.facts.find((x) => x.supersedes === f.id);
    if (!successor || !copiedIds.has(successor.id)) f.status = "active";
  }

  const parentVectors = loadVectors(fsx, parentSt.chatId);
  const childVectors = {};
  let vectorsChanged = false;
  for (const id of copiedIds) {
    if (parentVectors[id]) {
      childVectors[id] = parentVectors[id];
      vectorsChanged = true;
    }
  }
  if (vectorsChanged) saveVectors(fsx, chatId, childVectors);

  return child;
}

// ---------- vectors ----------

/**
 * The chapters and active facts of a chat with no usable vector: none yet, the text changed since, or (when the model
 * is known) one made by another model (#184). `limit` 64 is one embed pass; the coverage view asks for all of them.
 */
export function vectorGaps(fsx, st, model, limit = 64) {
  const map = loadVectors(fsx, st.chatId);
  const cur = model === undefined ? currentEmbedModel(fsx) : model;
  const dim = model === undefined ? currentEmbedDim(fsx) : 0;
  const out = [];
  const missing = (id, text) => {
    const entry = map[id];
    if (!entry || entry.hash !== fnv1a(text)) return "none";
    if (cur && typeof entry.m === "string" && entry.m && entry.m !== cur) return "other";
    // made before models were recorded: another length is another model
    if (dim && !(typeof entry.m === "string" && entry.m) && Array.isArray(entry.vector) && entry.vector.length !== dim) return "other";
    return "";
  };
  for (const ch of st.chapters) {
    const text = str(ch.text);
    if (!text) continue;
    const why = missing(ch.id, text);
    if (why) out.push({ id: ch.id, text, hash: fnv1a(text), why });
  }
  for (const f of st.facts) {
    if (f.status !== "active") continue;
    const text = str(f.text);
    if (!text) continue;
    const why = missing(f.id, text);
    if (why) out.push({ id: f.id, text, hash: fnv1a(text), why });
  }
  return out.slice(0, limit);
}

export function needVectors(fsx, st, model) {
  return vectorGaps(fsx, st, model, 64).map(({ id, text, hash }) => ({ id, text, hash }));
}

export function finishEmbed(fsx, st, needed, vectors, model) {
  if (!needed.length || !Array.isArray(vectors)) return 0;
  const map = loadVectors(fsx, st.chatId);
  let stored = 0;
  for (let i = 0; i < needed.length && i < vectors.length; i++) {
      const v = vectors[i];
      if (Array.isArray(v) && v.length && v.every((n) => typeof n === "number" && Number.isFinite(n))) {
      map[needed[i].id] = { hash: needed[i].hash, vector: v, ...(typeof model === "string" && model ? { m: model } : {}) };
      stored++;
    }
  }
  if (stored > 0) saveVectors(fsx, st.chatId, map);
  return stored;
}

/**
 * The length of the vectors the engine makes now on THIS device: 0 when unknown. It comes from the device's own `.cache`
 * status file only. The last reply's trace (`litopys/insert/`) is synced, so after an import from another device it
 * names that device's model and length, and every local vector looked like another model's (#419).
 */
export function currentEmbedDim(fsx) {
  const status = readJson(fsx, EMBED_STATUS_FILE, null);
  return isObj(status) && Number(status.dim) > 0 ? Number(status.dim) : 0;
}

/** The embeddings model the vectors should be of now on THIS device ("" when unknown); see currentEmbedDim for why not the trace. */
export function currentEmbedModel(fsx) {
  const status = readJson(fsx, EMBED_STATUS_FILE, null);
  return isObj(status) ? str(status.model) : "";
}

/**
 * Keeps the model and vector length of the newest scan on this device in the local status file: a reply's scan vector is
 * made without a batch, so no batch has written them. Nothing else in the file changes, and nothing is written when it
 * already says so.
 */
export function noteScanModel(fsx, model, dim) {
  const m = str(model);
  const d = Number(dim) > 0 ? Number(dim) : 0;
  if (!m && !d) return;
  const before = readJson(fsx, EMBED_STATUS_FILE, null);
  const prev = isObj(before) ? before : {};
  if ((!m || str(prev.model) === m) && (!d || Number(prev.dim) === d)) return;
  fsx.write(EMBED_STATUS_FILE, JSON.stringify({ ...prev, ...(m ? { model: m } : {}), ...(d ? { dim: d } : {}) }, null, 2));
}

export function embedAllowed(fsx) {
  const status = readJson(fsx, EMBED_STATUS_FILE, null);
  if (!isObj(status)) return true;
  if (status.ok === false) {
    const checked = Number(status.checkedAt) || 0;
    if (Date.now() - checked < 3600000) return false;
  }
  return true;
}

export function setEmbedStatus(fsx, ok, info) {
  const before = readJson(fsx, EMBED_STATUS_FILE, null);
  const prev = isObj(before) ? before : {};
  // the model, connection and vector length of the last good batch stay when a later call fails
  const model = ok && isObj(info) && info.model ? str(info.model) : str(prev.model);
  const via = ok && isObj(info) && info.via ? str(info.via) : str(prev.via);
  const dim = ok && isObj(info) && Number(info.dim) > 0 ? Number(info.dim) : Number(prev.dim) || 0;
  fsx.write(EMBED_STATUS_FILE, JSON.stringify({ ok: !!ok, checkedAt: Date.now(), ...(model ? { model } : {}), ...(via ? { via } : {}), ...(dim ? { dim } : {}) }, null, 2));
  try {
    fsx.remove(LEGACY_EMBED_STATUS_FILE); // an older version kept it in the synced folder
  } catch {}
}

// ---------- housekeeping ----------

export function pruneOrphans(fsx, store, files) {
  if (!Array.isArray(files)) return false;
  const live = new Set(
    files
      .filter((f) => typeof f === "string" && f.endsWith(".jsonl"))
      .map((f) => f.slice(0, -6)),
  );
  const gone = Object.keys(store.chats || {}).filter((id) => !live.has(id));
  const goneSet = new Set(gone);
  let storeChanged = false;
  let proposalsChanged = false;

  if (gone.length) {
    for (const id of gone) delete store.chats[id];
    storeChanged = true;

    let vault = [];
    try {
      vault = fsx.list(VAULT_DIR);
    } catch {}
    const liveTails = new Set([...live].map((id) => id.slice(-6)));
    for (const id of gone) {
      const tail = id.slice(-6);
      if (!liveTails.has(tail)) {
        for (const f of vault) {
          if (f.endsWith("-" + tail + ".md")) {
            try {
              fsx.remove(VAULT_DIR + "/" + f);
            } catch {}
          }
        }
      }
    }

    const props = loadProposals(fsx);
    const items = Array.isArray(props.items) ? props.items : [];
    const kept = items.filter((p) => !(p && goneSet.has(p.chatId)));
    if (kept.length !== items.length) {
      saveProposals(fsx, { ...props, items: kept });
      proposalsChanged = true;
    }
  }

  for (const dir of [CHAT_DIR, VECTOR_DIR, LEGACY_VECTOR_DIR, "litopys/insert/", RING_DIR, FIRED_DIR, EMBED_WANT_DIR, RECALL_DIR, RECALL_VECTOR_DIR, FAR_DIR]) {
    let list = [];
    try {
      list = fsx.list(dir);
    } catch {
      continue;
    }
    for (const f of list) {
      if (!f.endsWith(".json")) continue;
      // a long chat's vectors go on in `<chatId>.p2.json`, ...: they live and die with the main file's chat
      let id = dir === VECTOR_DIR || dir === LEGACY_VECTOR_DIR || dir === RECALL_VECTOR_DIR ? f.slice(0, -5).replace(/\.p\d+$/, "") : dir === RECALL_DIR ? f.slice(0, -5).replace(/\.(t|q|none)$/, "") : f.slice(0, -5);
      // a Data Bank file's embed request is not a chat's (#184 DB-vec): the tick ends it when its file is gone
      if (dir === EMBED_WANT_DIR && id.startsWith(SHELF_WANT)) continue;
      // a request for the vectors of a chat's passages (#539) lives and dies with that chat
      if (dir === EMBED_WANT_DIR && id.startsWith(RECALL_WANT)) id = id.slice(RECALL_WANT.length);
      if (!live.has(id)) {
        try {
          fsx.remove(dir + f);
        } catch {}
      }
    }
  }

  return storeChanged || proposalsChanged;
}

export function ensureChat(fsx, chatId, meta, line, depth) {
  let st = loadChatFile(fsx, chatId);
  if (st) {
    if (st.migrated !== true) {
      const rev = st.rev;
      st = migrateChat(fsx, chatId, meta, line, Date.now());
      st.rev = rev;
      saveChatFile(fsx, st);
      return { st, changed: true };
    }
    return { st, changed: false };
  }
  const now = Date.now();
  if (meta.parentChatId && depth < 3) {
    const parent = readChat(fsx, meta.parentChatId);
    if (parent) {
      const parentSt = ensureChat(fsx, meta.parentChatId, parent.meta, activeLine(parent.msgs), depth + 1).st;
      st = forkFrom(fsx, parentSt, activeLine(parent.msgs), meta.parentMessageId, chatId, line, now);
    }
  }
  if (!st) st = migrateChat(fsx, chatId, meta, line, now);
  st.migrated = true;
  saveChatFile(fsx, st);
  return { st, changed: true };
}

export function pickChats(fsx, now) {
  const out = [];
  const wokenMap = readJson(fsx, WAKE_FILE, {});
  const woken = isObj(wokenMap) ? wokenMap : {};
  let files = [];
  try {
    files = fsx.list("chats") || [];
  } catch {
    return out;
  }
  for (const f of files) {
    if (!f.endsWith(".meta.json")) continue;
    const chatId = f.slice(0, -10);
    const meta = readJson(fsx, "chats/" + f, null);
    if (!isObj(meta) || meta.temporary) continue;
    // an older chat is visited only while the user asked for work on it (a rebuild, a rewrite)
    if (!woken[chatId] && (!meta.updatedAt || now - meta.updatedAt > 7 * 24 * 3600 * 1000)) continue;
    let hasJsonl = false;
    try {
      hasJsonl = files.includes(chatId + ".jsonl");
    } catch {
      hasJsonl = false;
    }
    if (!hasJsonl) continue;
    out.push({ chatId, meta });
  }
  const order = (x) => Math.max(Number(x.meta.updatedAt) || 0, Number(woken[x.chatId]) || 0);
  out.sort((a, b) => order(b) - order(a));
  return out;
}

// ---------- M3b: the sweep, migrated weights, card repeats, dashboard notes, rebuild ----------
const INSERT_DIR = "litopys/insert/";

// ---------- embedding requests (#184): one record per chat of what is being embedded ----------
const EMBED_WANT_DIR = "litopys/embed-want/";
/** A batch that has not come back after this long is given up on, so the next tick may ask again. */
const EMBED_FLIGHT_MS = 120000;

/** The user asked for the missing vectors of a chat: written by POST /litopys/vectors/embed, carried out by the tick. */
function wantEmbed(fsx, chatId) {
  fsx.write(EMBED_WANT_DIR + chatId + ".json", JSON.stringify({ more: true, at: 0, batch: null, asked: Date.now() }));
}
function endEmbedWant(fsx, chatId) {
  try {
    fsx.remove(EMBED_WANT_DIR + chatId + ".json");
  } catch {}
}
/** Ask the engine to embed the next batch of a chat's gaps and record it; no gaps ends the request. */
function kickEmbedWant(fsx, host, st, chatId) {
  if (typeof host.llm.embed !== "function") return endEmbedWant(fsx, chatId);
  const gaps = vectorGaps(fsx, st);
  if (!gaps.length) return endEmbedWant(fsx, chatId);
  fsx.write(EMBED_WANT_DIR + chatId + ".json", JSON.stringify({ more: true, at: Date.now(), batch: gaps.map((g) => ({ id: g.id, hash: g.hash })) }));
  host.llm.embed("lit_emb_" + chatId, { texts: gaps.map((g) => g.text), kinds: gaps.map(() => "document") });
}
// ---------- automatic filling (#184): once embedding works, the gaps of every chat and Data Bank file are asked for by the tick ----------
const AUTO_EMBED_FILE = "litopys/embed-auto.json";
/** How often the tick looks for gaps. */
const AUTO_EMBED_EVERY_MS = 5 * 60000;
/** A chat or file whose gaps would cost more than this many tokens (four characters a token) is left to the button; one look asks for this much at most in all. */
export const AUTO_EMBED_MAX_TOKENS = 300000;
/** At most this many requests are written in one look; the tick carries them out one after another. */
const AUTO_EMBED_MAX_WANTS = 25;

/** Has an embeddings call worked? Litopys's own status (a good batch, with the model) or the engine's (a reply embedded its scan window). */
function embedWorked(fsx) {
  const own = readJson(fsx, EMBED_STATUS_FILE, null);
  if (isObj(own) && own.ok === true && str(own.model)) return true;
  const engine = readJson(fsx, ENGINE_EMBED_STATUS_FILE, null);
  return isObj(engine) && engine.ok === true;
}

/**
 * Ask for the missing vectors of every chat and Data Bank file whose gap is within the limit. Nothing happens before an embeddings call
 * has worked once (a new connection is primed by one click or one reply), while the last call is failing, while another request runs,
 * or with `autoEmbed` off. Returns how many requests were written.
 */
export function autoEmbedScan(fsx, host, cfg, now = Date.now()) {
  if (!cfg || cfg.autoEmbed === false) return 0;
  if (typeof host.llm.embed !== "function") return 0;
  if (!embedAllowed(fsx) || !embedWorked(fsx)) return 0;
  const mark = readJson(fsx, AUTO_EMBED_FILE, null);
  if (isObj(mark) && now - (Number(mark.at) || 0) < AUTO_EMBED_EVERY_MS) return 0;
  try {
    for (const f of fsx.list(EMBED_WANT_DIR)) {
      if (!f.endsWith(".json")) continue;
      const w = readJson(fsx, EMBED_WANT_DIR + f, null);
      if (isObj(w) && w.more === true) return 0;
    }
  } catch {}
  fsx.write(AUTO_EMBED_FILE, JSON.stringify({ at: now }));
  let wants = 0;
  // one look asks for at most this much in all, so a long backlog fills over several looks, not in one spend
  let spent = 0;
  const limit = AUTO_EMBED_MAX_TOKENS;
  let chatFiles = [];
  try {
    chatFiles = fsx.list(CHAT_DIR);
  } catch {}
  for (const f of chatFiles) {
    if (wants >= AUTO_EMBED_MAX_WANTS) break;
    if (!f.endsWith(".json")) continue;
    const chatId = f.slice(0, -5);
    if (!SAFE_ID.test(chatId)) continue;
    if (offForChat(fsx, chatId, "plugin:litopys")) continue;
    const v = vectorsView(fsx, chatId);
    if (!v || v.missing + v.other === 0 || v.tokens > limit || spent + v.tokens > limit) continue;
    wantEmbed(fsx, chatId);
    spent += v.tokens;
    wants++;
  }
  for (const file of shelfFiles(fsx)) {
    if (wants >= AUTO_EMBED_MAX_WANTS) break;
    const gaps = shelfGaps(fsx, file, undefined, Infinity);
    if (!gaps.length) continue;
    let chars = 0;
    for (const g of gaps) chars += g.text.length;
    const tokens = Math.ceil(chars / 4);
    if (tokens > limit || spent + tokens > limit) continue;
    spent += tokens;
    fsx.write(EMBED_WANT_DIR + SHELF_WANT + file.id + ".json", JSON.stringify({ more: true, at: 0, batch: null, asked: now, auto: true }));
    wants++;
  }
  return wants;
}

function kickEmbedWants(fsx, host) {
  let files = [];
  try {
    files = fsx.list(EMBED_WANT_DIR);
  } catch {
    return;
  }
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const chatId = f.slice(0, -5);
    const w = readJson(fsx, EMBED_WANT_DIR + f, null);
    if (!isObj(w) || w.more !== true) continue;
    // a batch is on its way
    if (Array.isArray(w.batch) && Date.now() - (Number(w.at) || 0) < EMBED_FLIGHT_MS) continue;
    // a Data Bank file's request (#184 DB-vec)
    if (chatId.startsWith(SHELF_WANT)) {
      kickShelfWant(fsx, host, chatId.slice(SHELF_WANT.length));
      return;
    }
    // the passages of an earlier chat's chapter that door B opened (#539)
    if (chatId.startsWith(RECALL_WANT)) {
      kickRecallWant(fsx, host, chatId.slice(RECALL_WANT.length));
      return;
    }
    // the Prompt board has Litopys off for this chat: the request is dropped, a switch back on asks again
    if (offForChat(fsx, chatId, "plugin:litopys")) {
      endEmbedWant(fsx, chatId);
      continue;
    }
    const st = loadChatFile(fsx, chatId);
    if (!st) {
      endEmbedWant(fsx, chatId);
      continue;
    }
    kickEmbedWant(fsx, host, st, chatId);
    return;
  }
}

/**
 * The memory trace's meaning-search line (#184): what buildInsert counted, the model of the scan vector, and when the scan
 * was not compared, why: `failing` (the last embed call failed), `novec` (the chat has no vectors yet, so the engine does
 * not embed the scan window), `noscan` (vectors exist but the scan window came back without a vector).
 */
function semOf(fsx, chatId, sem, model, dim) {
  const out = { ...(isObj(sem) ? sem : { scan: false }) };
  if (model) out.model = model;
  if (dim) out.dim = dim;
  if (!out.scan) {
    let hasFile = false;
    try {
      hasFile = fsx.list(VECTOR_DIR.replace(/[/]$/, "")).includes(chatId + ".json");
    } catch {}
    if (!hasFile) {
      try {
        hasFile = fsx.list(LEGACY_VECTOR_DIR.replace(/[/]$/, "")).includes(chatId + ".json");
      } catch {}
    }
    const status = readJson(fsx, EMBED_STATUS_FILE, null);
    out.why = !hasFile ? "novec" : isObj(status) && status.ok === false ? "failing" : "noscan";
  }
  return out;
}
/** #184 P6: the traces of the replies before the newest one, newest first; one file per chat, at most TRACE_RING_MAX of them. */
const RING_DIR = "litopys/trace-ring/";
const TRACE_RING_MAX = 4;
function pushTraceRing(fsx, chatId, prev) {
  const old = readJson(fsx, RING_DIR + chatId + ".json", null);
  const list = isObj(old) && Array.isArray(old.list) ? old.list.filter((e) => isObj(e) && isObj(e.trace)) : [];
  // the same reply twice (a hook that ran again before a new reply was written) is kept once
  if (list.some((e) => e.at === prev.at)) return;
  list.unshift({ at: Number(prev.at) || 0, tokens: Number(prev.tokens) || 0, trace: prev.trace });
  fsx.write(RING_DIR + chatId + ".json", JSON.stringify({ list: list.slice(0, TRACE_RING_MAX) }));
}
/** Where the engine's last prompt started its verbatim history (count of line messages before it);
 *  null when it left no record or the chat has changed since (the id at that place is another). */
function promptCutOf(fsx, chatId, line) {
  const r = readJson(fsx, "litopys/prompt-cut/" + chatId + ".json", null);
  const n = isObj(r) ? Number(r.count) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > line.length) return null;
  if (n === 0) return 0;
  return line[n - 1] && line[n - 1].id === r.upTo ? n : null;
}

/** The weight of an old vault entry: by its importance (1-5), a pinned one at least important. */
function vaultWeight(m) {
  const imp = typeof m.importance === "number" ? m.importance : 0;
  if (imp >= 5) return "key";
  if (imp >= 3 || m.pinned === true) return "important";
  return "everyday";
}

/** Facts from an old Memory vault (`.memories.json`), skipping ones Litopys already holds. */
export function importMemories(st, list, now) {
  let n = 0;
  for (const m of arr(list)) {
    const text = cut(str(m && m.text), 300);
    if (!text) continue;
    if (st.facts.some((f) => f.status === "active" && sameFact(text, f.text))) continue;
    const pinned = m.pinned === true;
    st.counters.fact += 1;
    st.facts.push({
      id: "f" + st.counters.fact,
      text,
      subject: "world",
      knownBy: "all",
      type: "event",
      weight: vaultWeight(m),
      pinned,
      status: "active",
      origin: "migrated",
      at: now,
      updatedAt: now,
    });
    n++;
  }
  return n;
}

/**
 * Every chat gets a Litopys file (not only the recent ones), and an old Memory vault is taken in
 * and then deleted (user, 2026-10-07). At most `limit` chats per call. The chat meta's old keys
 * are stripped by the engine plugin, never here: it owns that file.
 */
export function sweepMigrate(fsx, now, limit = 20) {
  let files = [];
  try {
    files = fsx.list("chats") || [];
  } catch {
    return 0;
  }
  const has = new Set(files);
  let touched = 0;
  for (const f of files) {
    if (touched >= limit) break;
    if (!f.endsWith(".meta.json")) continue;
    const chatId = f.slice(0, -10);
    if (!SAFE_ID.test(chatId) || !has.has(chatId + ".jsonl")) continue;
    const vault = "chats/" + chatId + ".memories.json";
    const hasVault = has.has(chatId + ".memories.json");
    let st = loadChatFile(fsx, chatId);
    if (st && st.migrated === true && !hasVault) continue;
    const rc = readChat(fsx, chatId);
    if (!rc || rc.meta.temporary) continue;
    if (!st || st.migrated !== true) st = ensureChat(fsx, chatId, rc.meta, activeLine(rc.msgs), 0).st;
    if (hasVault) {
      const n = importMemories(st, readJson(fsx, vault, []), now);
      if (n) addActivity(st, "sweep", "import", n + " facts taken from the old Memory", [], now, { n });
      // the old vault goes only once its facts are safely in the record
      if (saveChatFile(fsx, st)) {
        try {
          fsx.remove(vault);
        } catch {}
      }
    }
    touched++;
  }
  return touched;
}

/** Facts migrated before M3 all read "important": once per chat they become everyday, unless edited. */
export function fixMigratedWeights(st) {
  if (st.v2fix) return false;
  for (const f of st.facts) {
    if (f.origin === "migrated" && f.weight === "important" && f.pinned !== true && f.updatedAt === f.at) f.weight = "everyday";
  }
  st.v2fix = true;
  return true;
}

const SENTENCE_SPLIT = /(?<=[.!?…])\s+|\n+/;
/** The sentences of the chat's cards (every member of a group) and of its lorebooks' enabled entries. */
export function sourceSentences(fsx, meta) {
  const texts = [];
  const ids = [];
  if (meta && meta.groupId) {
    const g = readJson(fsx, "groups/" + meta.groupId + ".json", null);
    for (const id of arr(g && g.memberIds)) ids.push(str(id));
  } else if (meta && meta.characterId) ids.push(str(meta.characterId));
  for (const id of ids) {
    if (!SAFE_ID.test(id)) continue;
    const card = readJson(fsx, "characters/" + id + "/card.json", null);
    if (isObj(card)) for (const k of ["description", "personality", "scenario", "first_mes"]) texts.push(str(card[k]));
  }
  const bound = new Set(arr(meta && meta.lorebookIds).map(str));
  if (bound.size) {
    const seen = new Set();
    const take = (book) => {
      const key = isObj(book) ? str(book.id || book.name) : "";
      if (!key || seen.has(key) || !bound.has(key)) return;
      seen.add(key);
      for (const e of arr(book.entries)) if (isObj(e) && e.enabled !== false) texts.push(str(e.content));
    };
    // a book's file is named after its id: those are read by path; the rest of the shelf (a thousand books
    // after a big import) only when a name is left over
    for (const id of bound) if (SAFE_ID.test(id)) take(readJson(fsx, "lorebooks/" + id + ".json", null));
    if (bound.size > seen.size) {
      let files = [];
      try {
        files = (fsx.list("lorebooks") || []).filter((f) => f.endsWith(".json") && !f.startsWith("."));
      } catch {}
      for (const f of files) if (!seen.has(f.slice(0, -5))) take(readJson(fsx, "lorebooks/" + f, null));
    }
  }
  const out = [];
  for (const t of texts) for (const s of t.split(SENTENCE_SPLIT)) if (s.trim().length >= 12) out.push(s.trim());
  return out;
}

/** A fact that only repeats the card or the lorebook. */
export function repeatsSource(text, sentences) {
  return arr(sentences).some((s) => diceSimilarity(text, s) >= 0.7);
}

/**
 * A habit rule that only says again what the card or a lorebook says (#270). `repeatsSource` compares the whole text with one
 * sentence by Dice, which misses a paraphrase and a rule of two or three lines set against a one-sentence source. Here a source
 * sentence repeats the rule when it is close by Dice, or when most of the shorter text lies inside the longer one, and the rule
 * repeats the card when its whole text does, or when every line of it does. Different languages still pass: trigrams do not
 * cross a script.
 */
const HABIT_SOURCE_DICE = 0.55;
const HABIT_SOURCE_CONTAINED = 0.7;
function lineOverlaps(text, sentence) {
  const a = trigrams(text);
  const b = trigrams(sentence);
  if (!a.size || !b.size) return false;
  let hit = 0;
  for (const g of a) if (b.has(g)) hit++;
  if ((2 * hit) / (a.size + b.size) >= HABIT_SOURCE_DICE) return true;
  // the rule is a shortened version of the sentence, or the sentence sits inside a longer rule
  const small = a.size <= b.size ? a : b;
  return small.size >= 12 && hit / small.size >= HABIT_SOURCE_CONTAINED;
}
export function repeatsCardText(rule, sentences) {
  const list = arr(sentences);
  if (!list.length) return false;
  if (list.some((s) => lineOverlaps(rule, s))) return true;
  const lines = str(rule).split(SENTENCE_SPLIT).map((l) => l.trim()).filter((l) => l.length >= 12);
  return lines.length > 1 && lines.every((l) => list.some((s) => lineOverlaps(l, s)));
}

/** What the chats this one continues have moved already (`fromNotes` or `fromLies`, ids are kept when notes are carried) and the facts they hold: those reach this chat as its backstory. */
function movedBefore(fsx, chatId, field) {
  const out = { ids: new Set(), facts: [] };
  const links = loadLinks(fsx);
  const seen = new Set([chatId]);
  for (let id = links[chatId] && links[chatId].from; id && !seen.has(id) && seen.size < 12; id = links[id] && links[id].from) {
    seen.add(id);
    const st = loadChatFile(fsx, id);
    if (!st) continue;
    for (const x of arr(st[field])) out.ids.add(x);
    out.facts.push(...st.facts.filter((f) => isObj(f) && f.status === "active"));
  }
  return out;
}

/** Notebook notes as they count (ported from relations activeNotebook + effectiveNotebook, reading only). */
function liveNotes(dash, line, overlay, withCarried) {
  const keys = new Set(line.map((m) => m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0)));
  // notes a continued chat carried in (#100, #693)
  if (withCarried) keys.add("inherit");
  const edits = isObj(overlay && overlay.edits) ? overlay.edits : {};
  const out = [];
  for (const [holder, notes] of Object.entries(isObj(dash && dash.notebook) ? dash.notebook : {})) {
    for (const n of arr(notes)) {
      if (!isObj(n) || !keys.has(n.src) || (n.retiredBy && keys.has(n.retiredBy))) continue;
      const e = isObj(edits[n.id]) ? edits[n.id] : null;
      if (e && e.retired === true) continue;
      out.push({ holder, id: str(n.id), src: n.src, how: n.how, text: e && str(e.text) ? str(e.text) : str(n.text), turn: Number(n.turn), weight: n.weight, tag: e && e.tag !== undefined ? e.tag : n.tag });
    }
  }
  for (const [holder, list] of Object.entries(isObj(overlay && overlay.added) ? overlay.added : {})) {
    for (const a of arr(list)) {
      if (!isObj(a) || typeof a.id !== "string" || !str(a.text)) continue;
      const e = isObj(edits[a.id]) ? edits[a.id] : null;
      if (e && e.retired === true) continue;
      out.push({ holder, id: a.id, text: e && str(e.text) ? str(e.text) : str(a.text), turn: Number(a.turn), weight: null, tag: e && e.tag !== undefined ? e.tag : a.tag });
    }
  }
  return out;
}

/** The Dashboard's age (in turns) after which a note or a lie moves into the record, and the turn it is now (0: no reading yet). */
function dashAge(fsx, dash, line) {
  const dcfg = readJson(fsx, "dashboard/config.json", {});
  const age = clamp(isObj(dcfg) && dcfg.noteAgeTurns !== undefined ? dcfg.noteAgeTurns : 30, 5, 500);
  let now = 0;
  for (let i = line.length - 1; i >= 0; i--) {
    const snap = snapOf(dash, line[i]);
    if (snap && Number.isFinite(Number(snap.turn))) {
      now = Number(snap.turn);
      break;
    }
  }
  return { age, now };
}

/**
 * #689: the message a Dashboard note or lie was written at, as a fact's `src`: the one it names ("<message>#<swipe>"), else
 * the last one read by its turn (a note the user added names no message). No place when neither is on the line.
 */
function noteSrc(dash, line, src, turn) {
  let id = str(src).split("#")[0];
  if (!id || !line.some((m) => m.id === id)) {
    id = "";
    if (Number.isFinite(turn)) {
      for (const m of line) {
        const snap = snapOf(dash, m);
        if (snap && Number.isFinite(Number(snap.turn)) && Number(snap.turn) <= turn) id = m.id;
      }
    }
  }
  return { from: id || null, to: id || null };
}

/**
 * Facts written before #689 get their place, once per chat (`st.placed`): a moved note or lie from the Dashboard it came
 * from, a fact written by hand from its time, a rewritten one from the chapter that reworded it, a merge from its parts.
 * Only `src` (when it is empty) and `asOf` are written. Returns whether the record changed.
 */
export function placeOldFacts(fsx, chatId, st, dash, line) {
  if (st.placed) return false;
  st.placed = true;
  const overlay = readJson(fsx, "dashboard/notes/" + chatId + ".json", null);
  const edits = isObj(overlay && overlay.edits) ? overlay.edits : {};
  const notes = new Map();
  for (const bag of [isObj(overlay) ? overlay.added : null, dash && dash.notebook]) {
    for (const [holder, list] of Object.entries(isObj(bag) ? bag : {})) {
      for (const n of arr(list)) {
        if (!isObj(n)) continue;
        for (const text of [str(n.text), str(isObj(edits[n.id]) ? edits[n.id].text : "")]) if (text) notes.set(holder.toLowerCase() + "\n" + cut(text, 300), n);
      }
    }
  }
  const lies = new Map(Object.values(isObj(dash && dash.said) ? dash.said : {}).flatMap(arr).filter(isObj).map((s) => [str(s.id), s]));
  for (const f of st.facts) {
    if (!isObj(f) || placesOf(f).length) continue;
    if (f.origin === "dashboard") {
      const n = f.lie ? lies.get(str(f.lie)) : arr(f.knownBy).map((who) => notes.get(str(who).toLowerCase() + "\n" + str(f.text))).find(Boolean);
      if (n) f.src = noteSrc(dash, line, n.src, n.turn === undefined ? NaN : Number(n.turn));
    } else if (f.origin === "user") {
      const i = indexAtTime(line, f.at);
      if (i >= 0) addPlaces(f, [line[i].id]);
    }
  }
  for (const p of st.proposals) {
    if (!isObj(p) || p.op !== "rewrite" || p.status !== "accepted") continue;
    const f = st.facts.find((x) => isObj(x) && x.id === arr(p.targets)[0]);
    if (f && str(f.text) === cut(str(p.text), 300)) addPlaces(f, [proposalPlace(st, p)]);
  }
  // facts are listed in the order they were made, so a merge of merges finds its parts already placed
  for (const f of st.facts) {
    if (isObj(f) && f.origin === "merge") addPlaces(f, st.facts.filter((x) => isObj(x) && arr(f.merges).includes(x.id)).flatMap(placesOf));
  }
  return true;
}

/**
 * #184 P4: the lies of the Dashboard's Said list as they count on this line, with who still takes each as true.
 * `heardBy` less the people who learned better (an exposure counts while the snapshot that wrote it is on the line)
 * and less the user's own "knows the truth" in the edit overlay. Same rule as the Dashboard's `believersOf`.
 * `raw` also lists a lie that is not on the line, or that the user removed, with its state: [{ id, retired, onLine }].
 */
function liveLies(dash, line, overlay) {
  const keys = new Set([...line.map((m) => m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0)), "inherit"]);
  const edits = isObj(overlay && overlay.edits) ? overlay.edits : {};
  const out = [];
  const gone = [];
  for (const [liar, list] of Object.entries(isObj(dash && dash.said) ? dash.said : {})) {
    for (const s of arr(list)) {
      if (!isObj(s) || !str(s.id)) continue;
      const e = isObj(edits[s.id]) ? edits[s.id] : null;
      // "this was a lie" / "not a lie" in the Dashboard's Said list (#184 P4): the user's word over the sensor's
      const userLie = !!e && e.lie === true && s.kind !== "lie" && Array.isArray(e.heardBy);
      const notLie = !!e && e.lie === false;
      // an entry the user took back off as a lie still counts here, so the beliefs it made can end
      if (!((s.kind === "lie" && Array.isArray(s.heardBy)) || userLie || notLie)) continue;
      const heardBy = Array.isArray(s.heardBy) ? s.heardBy : arr(e && e.heardBy);
      const exposed = new Set(arr(s.exposed).filter((x) => isObj(x) && str(x.who) && (x.by === undefined || keys.has(x.by))).map((x) => str(x.who)));
      for (const w of arr(e && e.exposed)) exposed.add(str(w));
      const believers = notLie ? [] : [...new Set(heardBy.map(str).filter((n) => n && n !== liar && !exposed.has(n)))];
      const entry = { liar, id: str(s.id), text: e && str(e.text) ? str(e.text) : str(s.text), turn: Number(s.turn), src: s.src, believers, exposed: [...exposed], retired: !!(e && e.retired === true) || notLie, onLine: keys.has(s.src) };
      if (entry.onLine && !entry.retired) out.push(entry);
      else gone.push(entry);
    }
  }
  return { live: out, other: gone };
}

/**
 * #184 P4: lies that have aged out of the Dashboard's reach become beliefs: one fact for each person who still takes
 * the lie as true, kept in that person's own section only. 0 calls. `fromLies` lists "<lie id>~<holder>" already made.
 */
export function liesToMove(fsx, chatId, st, dash, line) {
  const { age, now } = dashAge(fsx, dash, line);
  if (!now) return [];
  const moved = new Set(arr(st.fromLies));
  const overlay = readJson(fsx, "dashboard/notes/" + chatId + ".json", null);
  const out = [];
  let earlier = null;
  for (const lie of liveLies(dash, line, overlay).live) {
    if (!lie.text || !Number.isFinite(lie.turn) || now - lie.turn < age) continue;
    if (lie.src === "inherit") earlier = earlier || movedBefore(fsx, chatId, "fromLies");
    for (const holder of lie.believers) if (!moved.has(lie.id + "~" + holder) && !(lie.src === "inherit" && earlier.ids.has(lie.id + "~" + holder))) out.push({ lie: lie.id, holder, liar: lie.liar, text: cut(lie.text, 300), src: noteSrc(dash, line, lie.src, lie.turn) });
  }
  return out;
}

/** A belief whose holder learned the truth, or whose lie the user removed, ends. A lie that is merely off the line (a rewind) is left alone. */
function endBeliefs(fsx, chatId, st, dash, line, now) {
  const overlay = readJson(fsx, "dashboard/notes/" + chatId + ".json", null);
  const lies = liveLies(dash, line, overlay);
  const byId = new Map([...lies.live, ...lies.other].map((l) => [l.id, l]));
  const ended = [];
  for (const f of arr(st.facts)) {
    if (!isObj(f) || f.status !== "active" || f.type !== "belief" || !f.lie || f.origin !== "dashboard") continue;
    const lie = byId.get(str(f.lie));
    if (!lie || (!lie.onLine && !lie.retired)) continue;
    if (lie.retired || !lie.believers.includes(str(f.holder))) {
      f.status = "retired";
      f.pinned = false;
      f.updatedAt = now;
      ended.push(f);
    }
  }
  let touched = 0;
  // a belief still waiting for a yes (#184 P5) whose holder learned the truth, or whose lie was removed, is no longer worth asking about
  for (const p of arr(st.proposals)) {
    if (!isObj(p) || p.op !== "add" || p.status !== "pending" || !arr(p.facts).length || !arr(p.facts).every((d) => isObj(d) && d.type === "belief")) continue;
    const left = arr(p.facts).filter((d) => {
      const lie = byId.get(str(d.lie));
      return !(lie && (lie.onLine || lie.retired) && (lie.retired || !lie.believers.includes(str(d.holder))));
    });
    if (!left.length) settle(p, "expired", now);
    else if (left.length < arr(p.facts).length) p.facts = left;
    else continue;
    touched++;
  }
  if (ended.length) addActivity(st, "notes", "belief.end", ended.length + " beliefs ended (the truth came out, or the lie was removed)", ended.map((f) => f.id), now, { n: ended.length });
  return ended.length + touched;
}

/**
 * The holder of a belief learned the truth: the same word the user gives in the Dashboard's Said list ("knows the truth now"),
 * written into that chat's note overlay (the relations plugin reads `edits[<lie id>].exposed`). Reads and writes the file as
 * it is, keeping whatever else it holds. A file that cannot be read or written is left alone.
 */
export function exposeInDashboard(fsx, chatId, lieId, holder) {
  if (!SAFE_ID.test(chatId) || !lieId || !holder) return false;
  const path = "dashboard/notes/" + chatId + ".json";
  const raw = readJson(fsx, path, null);
  const ov = isObj(raw) ? { ...raw } : {};
  const edits = isObj(ov.edits) ? { ...ov.edits } : {};
  const e = isObj(edits[lieId]) ? { ...edits[lieId] } : {};
  const had = arr(e.exposed).map(str);
  if (had.some((n) => n.toLowerCase() === holder.toLowerCase())) return true;
  e.exposed = [...had, holder];
  edits[lieId] = e;
  ov.edits = edits;
  try {
    fsx.write(path, JSON.stringify(ov, null, 2));
    return true;
  } catch {
    return false;
  }
}

export function moveLies(fsx, chatId, st, dash, line, now, cfg) {
  let n = endBeliefs(fsx, chatId, st, dash, line, now);
  const list = liesToMove(fsx, chatId, st, dash, line);
  if (!list.length) return n;
  st.fromLies = arr(st.fromLies);
  const made = [];
  const asked = {};
  const risky = !!cfg && cfg.proposals === "risky";
  for (const x of list) {
    st.fromLies.push(x.lie + "~" + x.holder);
    if (st.facts.some((f) => f.status === "active" && f.type === "belief" && str(f.holder) === x.holder && sameFact(x.text, f.text))) continue;
    const draft = {
      text: x.text,
      subject: x.holder,
      knownBy: [x.holder],
      type: "belief",
      holder: x.holder,
      truth: false,
      prov: { [x.holder]: { how: "told", from: x.liar } },
      lie: x.lie,
      weight: "important",
      pinned: false,
      src: x.src,
      origin: "dashboard",
    };
    // #184 P5: with "risky" a new belief waits for a yes (one proposal for a lie, the people who heard it together)
    if (risky) {
      (asked[x.lie] = asked[x.lie] || []).push(draft);
      continue;
    }
    st.counters.fact += 1;
    const fact = { id: "f" + st.counters.fact, ...draft, status: "active", at: now, updatedAt: now };
    st.facts.push(fact);
    made.push(fact.id);
  }
  for (const drafts of Object.values(asked)) queueAdd(st, drafts, "belief", "lie told in front of others", "", now, "dashboard");
  if (Object.keys(asked).length) n += Object.keys(asked).length;
  if (made.length) addActivity(st, "notes", "belief.move", made.length + " lies became beliefs", made, now, { n: made.length });
  return n + made.length;
}

/** Dashboard notes that have aged out of the dashboard insert and matter: they become facts (user, 2026-10-07). */
export function notesToMove(fsx, chatId, st, dash, line, userName) {
  const { age, now } = dashAge(fsx, dash, line);
  if (!now) return [];
  const moved = new Set(arr(st.fromNotes));
  const overlay = readJson(fsx, "dashboard/notes/" + chatId + ".json", null);
  const out = [];
  // a pinned note stays in the Dashboard's block for good: as a fact too it would be told twice in every reply (#693)
  const dcfg = readJson(fsx, "dashboard/config.json", {});
  const told = !(isObj(dcfg) && isObj(dcfg.injection) && dcfg.injection.enabled === false) && !offForChat(fsx, chatId, "plugin:relations");
  let earlier = null;
  for (const n of liveNotes(dash, line, overlay, true)) {
    if (told && n.tag === "pinned") continue;
    if (moved.has(n.id) || !n.text || !Number.isFinite(n.turn) || now - n.turn < age) continue;
    if (n.src === "inherit") {
      earlier = earlier || movedBefore(fsx, chatId, "fromNotes");
      if (earlier.ids.has(n.id) || earlier.facts.some((f) => sameFact(n.text, f.text))) continue;
    }
    const pinned = n.tag === "pinned";
    const weight = pinned ? "important" : n.tag === "important" || n.weight === "important" ? "important" : n.weight === "key" ? "key" : null;
    if (!weight) continue; // everyday notes fade
    out.push({ noteId: n.id, text: cut(n.text, 300), subject: userName, knownBy: [n.holder], weight, pinned, src: noteSrc(dash, line, n.src, n.turn) });
  }
  return out;
}

export function moveNotes(fsx, chatId, st, dash, line, userName, now) {
  const list = notesToMove(fsx, chatId, st, dash, line, userName);
  if (!list.length) return 0;
  st.fromNotes = arr(st.fromNotes);
  let n = 0;
  for (const x of list) {
    st.fromNotes.push(x.noteId);
    if (st.facts.some((f) => f.status === "active" && sameFact(x.text, f.text))) continue;
    st.counters.fact += 1;
    st.facts.push({
      id: "f" + st.counters.fact,
      text: x.text,
      subject: x.subject,
      knownBy: x.knownBy,
      type: "relation",
      weight: x.weight,
      pinned: x.pinned,
      status: "active",
      src: x.src,
      origin: "dashboard",
      at: now,
      updatedAt: now,
    });
    n++;
  }
  if (n) addActivity(st, "notes", "notes.move", n + " dashboard notes became facts", st.facts.slice(-n).map((f) => f.id), now, { n });
  return n;
}

/** #178: a link to a fact that is not in this list (a rebuild or a branch left it behind), or to the fact itself, goes. */
function dropLostCauses(facts) {
  const ids = new Set(facts.map((f) => f.id));
  for (const f of facts) if (f.because !== undefined && (f.because === f.id || !ids.has(f.because))) delete f.because;
}

/** The new generation replaces the record: its chapters and facts, plus user and dashboard facts added meanwhile. */
export function finishRebuild(st, now, line) {
  const g = st.rebuild;
  if (!isObj(g)) return false;
  const carried = new Set(arr(g.carried));
  const inUse = new Map(arr(st.facts).map((f) => [f.id, f]));
  const was = arr(st.chapters).filter(isObj);
  // a carried fact the user edited, retired or deleted during the rebuild stays that way
  const facts = arr(g.facts)
    .map((f) => (carried.has(f.id) ? (inUse.has(f.id) ? { ...inUse.get(f.id) } : null) : f))
    .filter(Boolean);
  const ids = new Set(facts.map((f) => f.id));
  for (const f of arr(st.facts)) {
    if (carried.has(f.id) || f.status !== "active" || !keptByUser(f)) continue;
    if (facts.some((x) => x.text === f.text && x.subject === f.subject)) continue;
    const copy = { ...f };
    if (ids.has(copy.id)) {
      g.counters.fact += 1;
      copy.id = "f" + g.counters.fact;
    }
    ids.add(copy.id);
    facts.push(copy);
  }
  st.chapters = arr(g.chapters);
  // #691: a scene the model refused this time keeps the chapter and the facts the record had for it
  const refused = arr(g.refused).filter(gaveUp);
  for (const ch of was.filter((c) => refused.some((x) => c.from === x.from || c.to === x.to) && !st.chapters.some((k) => k.id === c.id || k.from === c.from || k.to === c.to))) {
    st.chapters.push(ch);
    for (const f of inUse.values()) if (f.status === "active" && isObj(f.src) && f.src.chapter === ch.id && !ids.has(f.id)) facts.push({ ...f });
  }
  if (Array.isArray(line)) sortChapters(st, line);
  if (refused.length) st.refused = refused;
  else delete st.refused;
  dropLostCauses(facts);
  st.facts = facts;
  st.proposals = arr(g.proposals);
  st.counters = { ...st.counters, chapter: g.counters.chapter, fact: Math.max(g.counters.fact, st.counters.fact), proposal: Math.max(g.counters.proposal, st.counters.proposal), turn: Math.max(Number(g.counters.turn) || 0, Number(st.counters.turn) || 0) };
  st.turns = arr(g.turns);
  st.worker = isObj(g.worker) ? g.worker : st.worker;
  delete st.inFlight;
  st.queue = isObj(g.queue) ? g.queue : { next: 0 };
  st.rebuiltAt = now;
  delete st.rebuild;
  delete st.cut;
  // arcs were made of the old chapters: the new ones get offered afresh
  st.arcs = [];
  delete st.arcAsk;
  delete st.arcFlight;
  delete st.arcFail;
  delete st.arcSnooze;
  const chapters = st.chapters.length;
  const kept = st.facts.filter((f) => f.status === "active").length;
  addActivity(st, "rebuild", "rebuild.finish", "Rebuilt: " + chapters + " chapters, " + kept + " facts", [], now, { chapters, facts: kept });
  return true;
}

/** Facts the user wrote or touched (or the dashboard gave): a rebuild keeps them. */
function keptByUser(f) {
  return f.origin === "user" || f.origin === "dashboard" || f.edited === true || f.kept === true || f.pinned === true;
}

/** Start over from the messages, as a new generation beside the record in use: chapters and the facts written
 *  from them are rewritten, the user's and the dashboard's facts stay. The old record rides the prompt until
 *  the new one is done (finishRebuild), so the insert never goes empty. */
export function rebuildChat(fsx, chatId, cfg) {
  if (!SAFE_ID.test(chatId)) return null;
  const rc = readChat(fsx, chatId);
  if (!rc) return null;
  // no closed scene to write from: a rebuild would swap in an empty record over the one in use (it did, 2026-10-22)
  const own = loadChatFile(fsx, chatId);
  cfg = withChatConfig(cfg, own);
  const closed = findScenes(activeLine(rc.msgs), readDash(fsx, chatId), cfg, own ? own.marks : []).filter((s) => s.closed).length;
  if (!closed) return { none: true, messages: activeLine(rc.msgs).length };
  for (let attempt = 0; attempt < 3; attempt++) {
    const st = loadChatFile(fsx, chatId);
    if (!st) return null;
    cfg = withChatConfig(cfg, st);
    // the record in use keeps riding the prompt until the new one covers every closed scene;
    // chapters the user edited are kept as written (the worker never rebuilds them), and so are
    // the user's facts and the ones the user edited or pinned
    const now = Date.now();
    st.rebuild = {
      startedAt: now,
      chapters: st.chapters.filter((ch) => ch.edited === true).map((ch) => ({ ...ch })),
      facts: st.facts.filter((f) => f.status === "active" && keptByUser(f)).map((f) => ({ ...f })),
      proposals: [],
      // the reader's own turning points and the ones the user edited stay; the rest are reported again by the new chapters (#288)
      turns: arr(st.turns).filter((t) => t.origin === "user" || t.edited === true).map((t) => ({ ...t })),
      // facts copied from the record in use: at the swap they take the state the user left them in
      carried: st.facts.filter((f) => f.status === "active" && keptByUser(f)).map((f) => f.id),
      skipScenes: arr(st.skipScenes).map((s) => ({ ...s })),
      marks: arr(st.marks).map((m) => ({ ...m })),
      counters: { chapter: st.counters.chapter, fact: st.counters.fact, proposal: st.counters.proposal, turn: st.counters.turn || 0 },
    };
    addActivity(st, "user", "rebuild.start", "Rebuild from scratch started", [], now);
    if (!saveChatFile(fsx, st)) continue;
    wake(fsx, chatId, true);
    const line = activeLine(rc.msgs);
    return { scenes: findScenes(line, readDash(fsx, chatId), cfg, st.marks).filter((s) => s.closed).length };
  }
  return { busy: true };
}


/**
 * A batch of vectors that could not be saved. Its request is ended, so the tick does not ask for the same batch again, and the
 * status says failing, so the automatic filling waits until a call has worked (the button still asks). The caller goes on with the
 * rest of the tick: a failed save must never hold up the chapters of any chat (a 4 MB write limit did, on a long chat).
 */
function embedStoreFailed(fsx, host, wantName, e) {
  try {
    host.log("litopys embed save: " + (e && e.message ? e.message : String(e)));
  } catch {}
  try {
    endEmbedWant(fsx, wantName);
    setEmbedStatus(fsx, false);
  } catch {}
}

/**
 * Whether the Prompt board has this Litopys switch off for the chat (meta.promptBoard.off). The engine's insert and reserve
 * and the background worker (onTick: chapters, arcs, consolidation, summaries, embeddings) all read it.
 */
function offForChat(fsx, chatId, key) {
  const m = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  const off = m && m.promptBoard && Array.isArray(m.promptBoard.off) ? m.promptBoard.off : [];
  // the habits switch was "plugin:cardskills" until 4.67.0
  return off.includes(key) || (key === "plugin:cardhabits" && off.includes("plugin:cardskills"));
}

export function onTick(_ctx, host) {
  try {
    const fsx = host && host.fs ? host.fs : null;
    if (!fsx) return;
    const cfg = loadConfig(fsx);
    if (cfg.enabled === false) return;
    let all = null;
    try {
      all = fsx.list("chats");
    } catch {}
    const store = loadStore(fsx);
    if (pruneOrphans(fsx, store, all)) saveStore(fsx, store);
    // the word-for-word indexes of the chats other chats continue stay current (#184 step 8)
    if (cfg.verbatim === true) {
      try {
        recallRefresh(fsx);
      } catch (e) {
        try {
          host.log("litopys verbatim index: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }

    if (host.llm && host.llm.embedResults) {
      for (const key of Object.keys(host.llm.embedResults)) {
        if (key.startsWith(SHELF_KEY)) {
          const shelfId = key.slice(SHELF_KEY.length);
          try {
            finishShelfBatch(fsx, host, shelfId, host.llm.embedResults[key], host.llm.embedInfo && host.llm.embedInfo[key]);
          } catch (e) {
            embedStoreFailed(fsx, host, SHELF_WANT + shelfId, e);
          }
          return;
        }
        if (key.startsWith(RECALL_KEY)) {
          const id = key.slice(RECALL_KEY.length);
          try {
            finishRecallBatch(fsx, id, host.llm.embedResults[key], host.llm.embedInfo && host.llm.embedInfo[key]);
          } catch (e) {
            embedStoreFailed(fsx, host, RECALL_WANT + id, e);
          }
          return;
        }
        if (!key.startsWith("lit_emb_")) continue;
        const vectors = host.llm.embedResults[key];
        const chatId = key.slice(8);
        const want = readJson(fsx, EMBED_WANT_DIR + chatId + ".json", null);
        if (!vectors) {
          setEmbedStatus(fsx, false);
          endEmbedWant(fsx, chatId);
          return;
        }
        const st = loadChatFile(fsx, chatId);
        if (!st) {
          endEmbedWant(fsx, chatId);
          return;
        }
        // the items the request was made for (their hashes, so a text edited meanwhile shows as a gap later); an older request has no record
        const batch = isObj(want) && Array.isArray(want.batch) ? want.batch.filter((b) => isObj(b) && str(b.id)) : null;
        const needed = batch ? batch.map((b) => ({ id: str(b.id), hash: str(b.hash) })) : needVectors(fsx, st);
        const info = host.llm.embedInfo && host.llm.embedInfo[key];
        const model = isObj(info) ? str(info.model) : "";
        const first = Array.isArray(vectors) && Array.isArray(vectors[0]) ? vectors[0] : null;
        let n = 0;
        try {
          n = finishEmbed(fsx, st, needed, vectors, model);
        } catch (e) {
          // the vectors came but could not be kept: ask no more (the same batch would come back and fail the same way) and go on to the chapters
          embedStoreFailed(fsx, host, chatId, e);
          break;
        }
        setEmbedStatus(fsx, n > 0, { model, via: isObj(info) ? str(info.via) : "", dim: first ? first.length : 0 });
        // a request of the user goes on in batches until nothing is missing or a batch brings nothing
        if (isObj(want) && want.more === true && n > 0) kickEmbedWant(fsx, host, st, chatId);
        else endEmbedWant(fsx, chatId);
        return;
      }
    }
    try {
      autoEmbedScan(fsx, host, cfg);
    } catch (e) {
      host.log("litopys auto embed: " + (e && e.message ? e.message : String(e)));
    }
    kickEmbedWants(fsx, host);

    const now = Date.now();
    try {
      sweepMigrate(fsx, now, 20);
    } catch (e) {
      host.log("litopys sweep: " + (e && e.message ? e.message : String(e)));
    }
    let chats = [];
    try {
      chats = pickChats(fsx, now);
    } catch (e) {
      host.log("litopys pickChats: " + (e && e.message ? e.message : String(e)));
      return;
    }

    // a finished answer is there for this pass only: its chat goes first, or a chat that became newer meanwhile would lose it (#691)
    const answered = Object.keys((host.llm && host.llm.results) || {});
    const hasAnswer = (x) => (answered.some((k) => k.includes("_" + x.chatId + "_")) ? 1 : 0);
    if (answered.length) chats.sort((a, b) => hasAnswer(b) - hasAnswer(a));

    for (const item of chats) {
      try {
        const { chatId, meta } = item;
        // the Prompt board has Litopys off for this chat: the worker makes no call for it (its record waits)
        if (offForChat(fsx, chatId, "plugin:litopys")) continue;
        const rc = readChat(fsx, chatId);
        if (!rc) continue;
        const line = activeLine(rc.msgs);
        if (!line.length) continue;
        const dash = readDash(fsx, chatId);
        const ensured = ensureChat(fsx, chatId, meta, line, 0);
        let st = ensured.st;
        // this chat's own settings laid over the global ones (#122)
        const chatCfg = withChatConfig(cfg, st);
        let changed = ensured.changed;
        if (fixMigratedWeights(st)) changed = true;
        if (placeOldFacts(fsx, chatId, st, dash, line)) changed = true;
        if (mendMerges(st)) changed = true;
        if (moveNotes(fsx, chatId, st, dash, line, str(meta.userName) || "You", now) > 0) changed = true;
        if (moveLies(fsx, chatId, st, dash, line, now, chatCfg) > 0) changed = true;
        // a rebuild writes a new generation beside the record in use and swaps it in when done
        const gen = isObj(st.rebuild) ? st.rebuild : st;
        if (gen.worker && gen.worker.retryAt && gen.worker.retryAt > now) {
          if (changed) saveChatFile(fsx, st);
          continue;
        }
        const checked = checkedChapters(fsx, chatId);
        for (const g of gen === st ? [st] : [st, gen]) for (const ch of g.chapters) if (fitEdited(ch, line)) changed = true;
        if (markStale(st, line, checked)) changed = true;
        if (gen !== st && markStale(gen, line, checked)) changed = true;
        checked.save();
        if (wholeChat(rc)) {
          if (dropGone(st, line, rc.msgs, now)) changed = true;
          if (gen !== st && dropGone(gen, line, rc.msgs, now)) changed = true;
        }
        if (tidyArcs(st, now)) changed = true;
        const scenes = findScenes(line, dash, chatCfg, st.marks);
        const lastScene = scenes[scenes.length - 1];
        if (lastScene) {
          const openFrom = line[lastScene.fromIdx] ? line[lastScene.fromIdx].id : null;
          if (st.scene.openFrom !== openFrom || st.scene.label !== (lastScene.label || "")) {
            st.scene.openFrom = openFrom;
            st.scene.label = lastScene.label || "";
            changed = true;
          }
        }
        // M3b item 2: store the cut record after a tick that touched this chat
        const cut = cutCount(st, line, chatCfg);
        const upTo = cut > 0 ? line[cut - 1] ? line[cut - 1].id : null : null;
        if (!st.cut || st.cut.count !== cut || st.cut.upTo !== upTo) {
          st.cut = { upTo, count: cut, at: now };
          changed = true;
        }
        const model = litModel(chatCfg, meta);
        const works = workList(gen, line, dash, chatCfg, Infinity, model);
        const work = works[0] || null;
        // M4a+: closed scenes left, for the worker line and the chat list
        if (!isObj(gen.queue) || gen.queue.next !== works.length) {
          gen.queue = { next: works.length };
          changed = true;
        }
        if (!work && gen.inFlight) {
          delete gen.inFlight;
          changed = true;
        }
        if (!work && gen !== st && !arr(gen.chapters).length && arr(st.chapters).length) {
          // the new generation wrote nothing (no closed scene, or the worker failed): never swap it over a record that has chapters
          delete st.rebuild;
          addActivity(st, "rebuild", "rebuild.abort", "Rebuild stopped: it had no chapter to put in place of " + st.chapters.length + "; the record is untouched", [], now);
          if (saveChatFile(fsx, st)) wake(fsx, chatId, false);
          continue;
        }
        if (!work && gen !== st) {
          finishRebuild(st, now, line);
          if (saveChatFile(fsx, st)) wake(fsx, chatId, false);
          continue;
        }
        // M4d: with every scene chaptered, the worker merges arcs (one call per tick)
        if (!work && arcStep(fsx, host, chatId, st, line, chatCfg, meta, now)) return;
        // #51: a Consolidate the user asked for, one batch per tick, after chapters and arcs
        if (!work && consolidateStep(fsx, host, chatId, st, chatCfg, meta, now, line, dash)) return;
        // #113: a story summary for a card's memory, after the chapters it is written from
        if (!work && summaryStep(fsx, host, chatId, st, chatCfg, meta, now)) return;
        // #354: a chat with the switch on proposes scenes by itself once enough messages sit in no scene; the job is saved at once
        // (the step below only sends the request), and its answer waits in the Scenes card for the reader
        if (!work && autoSuggestStart(st, line, chatCfg, now)) {
          changed = true;
          saveChatFile(fsx, st);
        }
        // scenes the reader asked the model to propose (messages in no scene yet)
        if (!work && suggestStep(fsx, host, chatId, st, chatCfg, meta, now, line)) return;
        if (!work && st.arcFlight) {
          delete st.arcFlight;
          changed = true;
        }
        if (!work) {
          if (changed) saveChatFile(fsx, st);
          wake(fsx, chatId, false);
          continue;
        }
        const keyOf = (s, g, w) => (g !== s ? "litr_" : "lit_") + chatId + "_" + w.scene.from + "_" + w.scene.to;
        const key = keyOf(st, gen, work);
        const shortKey = key + "_short";
        const results = host.llm && host.llm.results ? host.llm.results : {};
        // the messages changed while the model wrote: that answer tells the old text, so the scene is asked for again (#691)
        const sig = sceneSig(work.scene, line);
        const outdated = isObj(gen.inFlight) && str(gen.inFlight.sig) && gen.inFlight.sig !== sig;
        const replyKey = outdated ? null : results[shortKey] ? shortKey : results[key] ? key : null;
        if (outdated) delete gen.sizeRetry;
        if (replyKey) {
          const reply = results[replyKey];
          const parsed = reply && !reply.error && reply.text ? parseWorkerReply(reply.text) : null;
          // M4d size check: the first answer longer than its messages is asked again, once, shorter
          if (parsed && replyKey === key && wordCount(parsed.chapter.text) > sceneWords(line, work.scene)) {
            const maxWords = sizeLimit(line, work.scene);
            gen.sizeRetry = { key, maxWords, words: wordCount(parsed.chapter.text) };
            gen.inFlight = { key: shortKey, from: work.scene.from, to: work.scene.to, fromNo: work.scene.fromIdx + 1, toNo: work.scene.toIdx + 1, sig, since: now };
            if (!saveChatFile(fsx, st)) return;
            beat(fsx, chatId, now);
            if (typeof host.llm.request === "function") host.llm.request(shortKey, buildWorkerRequest(gen, work, line, dash, chatCfg, meta, { maxWords, names: helperNames(fsx, meta), view: storyView(fsx, meta), notCast: narratorNames(fsx, meta), canon: litCanon(fsx, chatId, meta, dash), cardRules: chatCfg.habits !== false ? cardHabitRules(fsx, meta) : [] }));
            return;
          }
          // the registry is read (and seeded) right before the names are written
          const canon = litCanon(fsx, chatId, meta, dash, true);
          // applied to the record as it is on disk; a save that lost a race is redone once
          let cur = st;
          for (let attempt = 0; attempt < 2; attempt++) {
            let g = gen;
            let w = work;
            if (attempt) {
              cur = loadChatFile(fsx, chatId);
              if (!cur) break;
              g = isObj(cur.rebuild) ? cur.rebuild : cur;
              w = pickWork(g, line, dash, chatCfg, model);
              if (!w || keyOf(cur, g, w) !== key) break;
            }
            delete g.inFlight;
            delete g.sizeRetry;
            const by = g !== cur ? "rebuild" : "worker";
            if (parsed) {
              const before = new Set(g.facts.map((f) => f.id));
              const pendingBefore = g.proposals.filter((p) => p.status === "pending").length;
              const chapter = applyWorkerResult(g, w, parsed, {
                now,
                model: reply.model,
                usage: reply.usage,
                ms: reply.genTimeMs,
                line,
                reply: reply.text,
                sources: sourceSentences(fsx, meta),
                habits: chatCfg.habits !== false,
                causes: chatCfg.causes !== false,
                searchWords: chatCfg.searchWords !== false,
                slots: chatCfg.slots !== false,
                turns: chatCfg.turns !== false,
                // a rebuild's generation is written beside the record in use: nothing waits there
                riskyAdds: chatCfg.proposals === "risky" && g === cur,
                recollectChars: chatCfg.recollectChars,
                habitsStore: cur,
                earnAfter: chatCfg.habitsEarnAfter,
                userName: meta && meta.userName,
                // #270: the player's character under a full name is not a habit giver; a card of this chat is
                userNames: userCharacterNames(fsx, meta, line, w.scene),
                isCardName: (n) => !!cardOfName(fsx, meta, n),
                cardRules: chatCfg.habits !== false ? cardHabitRules(fsx, meta) : [],
                canon,
                cast: chatCfg.recollections !== false ? sceneCast(w.scene, line, dash, meta, narratorNames(fsx, meta), canon) : [],
                witnesses: sceneCast(w.scene, line, dash, meta, narratorNames(fsx, meta), canon),
                held: heldLeaks(dash, line, w.scene),
                lies: sceneLies(dash, line, w.scene),
              });
              const added = g.facts.filter((f) => !before.has(f.id)).map((f) => f.id);
              const proposed = Math.max(0, g.proposals.filter((p) => p.status === "pending").length - pendingBefore);
              // a rebuild's generation is written beside the record in use: its proposals are never applied by themselves
              if (g === cur) {
                applyQuiet(cur, chatCfg, now);
                applyRisky(cur, chatCfg, now);
              }
              const span = "messages " + (w.scene.fromIdx + 1) + "-" + (w.scene.toIdx + 1);
              const verb = w.replaces ? "Rewrote" : "Wrote";
              addActivity(cur, by, "chapter.write", verb + ' the chapter "' + (chapter.label || chapter.id) + '" (' + span + "): " + added.length + " facts, " + proposed + " proposals", [chapter.id, ...added], now, { label: chapter.label || "", from: w.scene.fromIdx + 1, to: w.scene.toIdx + 1, facts: added.length, proposals: proposed, rewrite: !!w.replaces });
              if (!saveChatFile(fsx, cur)) continue;
              if (embedAllowed(fsx) && typeof host.llm.embed === "function") {
                const needed = needVectors(fsx, cur);
                if (needed.length) {
                  // recorded, so the result is stored under these items even if the record changes meanwhile
                  const mine = readJson(fsx, EMBED_WANT_DIR + chatId + ".json", null);
                  if (!isObj(mine) || !Array.isArray(mine.batch) || Date.now() - (Number(mine.at) || 0) >= EMBED_FLIGHT_MS) {
                    fsx.write(EMBED_WANT_DIR + chatId + ".json", JSON.stringify({ more: false, at: Date.now(), batch: needed.map((x) => ({ id: x.id, hash: x.hash })) }));
                    host.llm.embed("lit_emb_" + chatId, { texts: needed.map((x) => x.text), kinds: needed.map(() => "document") });
                  }
                }
              }
            } else {
              const wasOk = !isObj(g.worker) || g.worker.ok !== false;
              const message = badReply(reply, WORKER_MAX_TOKENS);
              failWorker(g, w, message, { now, model: reply && reply.model, usage: reply && reply.usage, ms: reply && reply.genTimeMs, reply: reply && reply.text });
              // a connection that is down says nothing about the scene; any other failure counts against it
              const why = failureOf(reply && reply.error);
              if (why) noteRefused(g, w.scene, line, message, model, now, why);
              if (wasOk) addActivity(cur, by, "worker.fail", "The worker failed: " + str(message), [], now, { error: str(message) });
              if (!saveChatFile(fsx, cur)) continue;
            }
            break;
          }
          beat(fsx, chatId, now);
          return;
        }
        // a size retry still owed for this scene (the engine stopped between the two calls) goes out as the short one
        const retry = isObj(gen.sizeRetry) && gen.sizeRetry.key === key ? gen.sizeRetry : null;
        const sendKey = retry ? shortKey : key;
        // M4a+: the request in flight, so the view can show the worker alive
        gen.inFlight = { key: sendKey, from: work.scene.from, to: work.scene.to, fromNo: work.scene.fromIdx + 1, toNo: work.scene.toIdx + 1, sig, since: now };
        if (!saveChatFile(fsx, st)) return;
        beat(fsx, chatId, now);
        const req = buildWorkerRequest(gen, work, line, dash, chatCfg, meta, { ...(retry ? { maxWords: retry.maxWords } : {}), names: helperNames(fsx, meta), view: storyView(fsx, meta), notCast: narratorNames(fsx, meta), canon: litCanon(fsx, chatId, meta, dash), cardRules: chatCfg.habits !== false ? cardHabitRules(fsx, meta) : [] });
        if (host.llm && typeof host.llm.request === "function") host.llm.request(sendKey, req);
        return;
      } catch (e) {
        try {
          host.log("litopys onTick chat: " + (e && e.message ? e.message : String(e)));
        } catch {}
      }
    }
  } catch (e) {
    try {
      host.log("litopys onTick: " + (e && e.message ? e.message : String(e)));
    } catch {}
  }
}

// ---------- M4d: arcs, older chapters merged into one summary ----------
// st.arcs: [{ id, chapterIds, from, to, label, text, sig, at, model?, stale? }], chapterIds in story
// order. The insert takes an arc in place of its chapters while the arc is fresh: every member is
// there, not stale and unchanged since the merge (arcSig). A changed member makes the arc stale,
// and the worker merges it again once every member is fresh. st.arcAsk = the merge the user
// asked for, st.arcFlight = the request out, st.arcFail = the last failure (waits RETRY_MS),
// st.arcSnooze = "Not now" (the offer comes back when the older part grows by another threshold).

/** An arc's signature: its member chapters as they are now (id, messages, text). */
export function arcSig(chapters) {
  return fnv1a(arr(chapters).map((ch) => ch.id + ":" + str(ch.sig) + ":" + str(ch.text)).join(String.fromCharCode(1)));
}

const usable = (ch) => isObj(ch) && (ch.stale !== true || ch.edited === true);

/** The arc's member chapters that still exist, in story order. */
function arcMembers(st, arc) {
  const byId = new Map(st.chapters.map((ch) => [ch.id, ch]));
  return arr(arc.chapterIds).map((id) => byId.get(id)).filter(Boolean);
}

/** Arcs the insert may use: all members there, fresh and unchanged since the merge. */
export function freshArcs(st) {
  return arr(st && st.arcs).filter((a) => {
    if (!isObj(a) || a.stale === true || !str(a.text)) return false;
    const members = arcMembers(st, a);
    return members.length >= 2 && members.length === arr(a.chapterIds).length && members.every(usable) && arcSig(members) === a.sig;
  });
}

/**
 * Arcs whose chapters changed become stale; arcs left with fewer than two chapters, and a merge
 * the user asked for whose chapters are gone, are dropped. True when anything changed.
 */
export function tidyArcs(st, now) {
  let changed = false;
  const fresh = new Set(freshArcs(st));
  const kept = [];
  for (const a of arr(st.arcs)) {
    if (arcMembers(st, a).length < 2) {
      addActivity(st, "worker", "arc.drop", "Dropped the arc " + quote(a.label || a.id) + ": its chapters are gone", [a.id], now, { label: str(a.label) });
      changed = true;
      continue;
    }
    if (!fresh.has(a) && a.stale !== true) {
      a.stale = true;
      changed = true;
    }
    kept.push(a);
  }
  st.arcs = kept;
  if (isObj(st.arcAsk)) {
    const ids = new Set(st.chapters.map((ch) => ch.id));
    if (arr(st.arcAsk.chapterIds).filter((id) => ids.has(id)).length < 2) {
      delete st.arcAsk;
      changed = true;
    }
  }
  return changed;
}

/**
 * The chapters before the cut the insert may draw from, in story order. `gone`: the cut is where the last prompt's history
 * really started, so what lies before it is told by a chapter or not at all (#690). Then a scene the cut falls inside counts
 * too (its last messages are still in the prompt), and so does a chapter that waits to be rewritten after an edit.
 */
export function chaptersBeforeCut(st, line, cut, gone = false) {
  return arr(st.chapters)
    .map((ch) => ({ ch, r: rangeOf(ch, line) }))
    .filter(({ ch, r }) => isObj(ch) && (!ch.stale || (gone && !r.partial)) && !r.orphan && (gone ? r.fromIdx : r.toIdx) < cut && str(ch.text))
    .sort((a, b) => a.r.fromIdx - b.r.fromIdx)
    .map((x) => x.ch);
}

const itemLine = (x) => "- " + (str(x.label) ? str(x.label) + ": " : "") + str(x.text);

/**
 * Where the record stands on arcs: the older chapters (all before the cut but the newest arcKeep)
 * and the tokens they take as the insert would carry them (a fresh arc once, in place of its
 * chapters), the threshold, and the oldest run of arcSizeMin..arcSizeMax neighbouring older
 * chapters no arc holds (run: chapters, or null). over: the older part is past the threshold.
 */
export function arcPlan(st, line, cfg) {
  const cut = cutCount(st, line, cfg);
  const before = chaptersBeforeCut(st, line, cut);
  const older = before.slice(0, Math.max(0, before.length - cfg.arcKeep));
  const fresh = freshArcs(st);
  const freshOf = new Map();
  for (const a of fresh) for (const id of a.chapterIds) freshOf.set(id, a);
  const heldBy = new Set(arr(st.arcs).flatMap((a) => arr(a.chapterIds)));
  let tokens = 0;
  const counted = new Set();
  for (const ch of older) {
    const a = freshOf.get(ch.id);
    if (!a) tokens += estimateTokens(itemLine(ch));
    else if (!counted.has(a.id)) {
      counted.add(a.id);
      tokens += estimateTokens(itemLine(a));
    }
  }
  // neighbours = next to each other in the record (a stale chapter between them breaks the run)
  const order = new Map(st.chapters.map((ch, i) => [ch.id, i]));
  let run = null;
  let cur = [];
  const close = () => {
    if (!run && cur.length >= cfg.arcSizeMin) run = cur.slice(0, cfg.arcSizeMax);
    cur = [];
  };
  for (const ch of older) {
    if (heldBy.has(ch.id)) {
      close();
      continue;
    }
    const prev = cur[cur.length - 1];
    if (prev && order.get(ch.id) !== order.get(prev.id) + 1) close();
    cur.push(ch);
  }
  close();
  const threshold = arcThresholdOf(cfg);
  return { cut, older: older.length, tokens, threshold, over: tokens > threshold, run };
}

/** The tokens a run of chapters takes in the insert. */
function runTokens(chapters) {
  return chapters.reduce((n, ch) => n + estimateTokens(itemLine(ch)), 0);
}

/** "Not now" holds while the older part has grown by less than another threshold. */
function snoozed(st, plan) {
  return isObj(st.arcSnooze) && plan.tokens < (Number(st.arcSnooze.tokens) || 0) + plan.threshold;
}

/**
 * The next arc for the worker, or null: a stale arc whose chapters are all fresh again first, then
 * the merge the user asked for, then (auto) the plan's run. { replaces, chapters }. Nothing during
 * a rebuild or while a failure waits.
 */
export function arcWork(st, line, cfg, now) {
  if (isObj(st.rebuild)) return null;
  if (isObj(st.arcFail) && Number(st.arcFail.retryAt) > now) return null;
  // off means no call at all, a stale arc included (#543)
  if (cfg.arcMode === "off") return null;
  const fresh = new Set(freshArcs(st));
  for (const a of arr(st.arcs)) {
    if (fresh.has(a)) continue;
    const members = arcMembers(st, a);
    if (members.length < 2 || !members.every(usable)) continue;
    return { replaces: a.id, chapters: members };
  }
  if (isObj(st.arcAsk)) {
    const ids = new Set(arr(st.arcAsk.chapterIds));
    const chapters = st.chapters.filter((ch) => ids.has(ch.id));
    // waits while one of its chapters is being rewritten
    if (chapters.length >= 2 && chapters.every(usable)) return { replaces: null, chapters };
    return null;
  }
  if (cfg.arcMode !== "auto") return null;
  const plan = arcPlan(st, line, cfg);
  return plan.over && plan.run ? { replaces: null, chapters: plan.run } : null;
}

/** The result key of an arc request: the same job gives the same key on every pass. */
export function arcKey(chatId, job) {
  return "lita_" + chatId + "_" + (job.replaces || "new") + "_" + fnv1a(job.chapters.map((ch) => ch.id).join(",") + "|" + arcSig(job.chapters));
}

export function buildArcRequest(job, cfg, meta, who = {}) {
  const model = litModel(cfg, meta);
  const parts = job.chapters.map((ch, i) => "Chapter " + (i + 1) + (str(ch.label) ? ": " + str(ch.label) : "") + "\n" + str(ch.text));
  const systemPrompt =
    (cfg.arc || DEFAULT_PROMPTS.arc) + "\n\nSize: the arc text must be at most " + cfg.arcWords + " words.\n\nOutput shape\n" + ARC_SHAPE;
  const req = {
    systemPrompt,
    messages: [{ role: "user", content: expandNames("Chapters\n\n" + parts.join("\n\n"), who.user || str(meta && meta.userName), who.char) }],
    presetParams: { temperature: 0.3, max_tokens: ARC_MAX_TOKENS },
  };
  if (model) req.model = model;
  // NEVER set a reasoning field (reasoning stays off)
  return req;
}

/** The arc as asked ({arc:{label,text}}), or flat ({label,text}), or under "chapter". */
function arcShape(v) {
  if (!v) return null;
  const o = isObj(v.arc) ? v.arc : isObj(v.chapter) ? v.chapter : v;
  const text = str(o.text || o.summary || (typeof v.arc === "string" ? v.arc : ""));
  if (!text) return null;
  return { label: cut(str(o.label || o.title), 80), text: cut(text, 3000) };
}

export function parseArcReply(text) {
  if (!text) return null;
  let s = String(text).trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(s);
  if (fence) s = fence[1].trim();
  const fo = firstObject(s);
  if (fo.body) {
    const got = arcShape(parseObj(fo.body));
    if (got) return got;
  }
  for (const cutStr of fo.cuts) {
    const got = arcShape(parseObj(cutStr));
    if (got) return got;
  }
  return null;
}

/** Saves the arc (in place of the one it replaces), or answers why not: an arc longer than its chapters saves nothing. */
export function applyArc(st, job, parsed, ctx) {
  const { now, model, line } = ctx;
  const source = job.chapters.reduce((n, ch) => n + wordCount(ch.text), 0);
  if (wordCount(parsed.text) > source) return "the arc came out longer than its chapters";
  const first = job.chapters[0];
  const last = job.chapters[job.chapters.length - 1];
  const arc = {
    id: job.replaces || "a" + ++st.counters.arc,
    chapterIds: job.chapters.map((ch) => ch.id),
    from: first.from,
    to: last.to,
    label: parsed.label || str(first.label),
    text: parsed.text,
    sig: arcSig(job.chapters),
    at: now,
  };
  if (model) arc.model = model;
  const at = job.replaces ? st.arcs.findIndex((a) => a.id === job.replaces) : -1;
  if (at >= 0) st.arcs[at] = arc;
  else st.arcs.push(arc);
  const order = new Map(st.chapters.map((ch, i) => [ch.id, i]));
  st.arcs.sort((a, b) => (order.get(a.chapterIds[0]) ?? Infinity) - (order.get(b.chapterIds[0]) ?? Infinity));
  if (isObj(st.arcAsk) && !job.replaces) delete st.arcAsk;
  delete st.arcSnooze;
  delete st.arcFlight;
  delete st.arcFail;
  const r1 = rangeOf(first, line);
  const r2 = rangeOf(last, line);
  const data = { label: arc.label, chapters: arc.chapterIds.length, from: r1.orphan ? 0 : r1.fromIdx + 1, to: r2.orphan ? 0 : r2.toIdx + 1, rewrite: !!job.replaces };
  const verb = job.replaces ? "Merged again" : "Merged";
  addActivity(st, "worker", "arc.write", verb + " " + data.chapters + " chapters into the arc " + quote(arc.label || arc.id), [arc.id, ...arc.chapterIds], now, data);
  return null;
}

export function failArc(st, message, now) {
  const first = !isObj(st.arcFail);
  st.arcFail = { error: cut(message, 200) || "arc failed", at: now, retryAt: now + RETRY_MS };
  delete st.arcFlight;
  if (first) addActivity(st, "worker", "arc.fail", "Merging an arc failed: " + str(message), [], now, { error: str(message) });
}

/**
 * One tick's arc step for a chat with no chapter work (the chapters come first): apply an answer
 * that came back, else send the next request. true = the tick is done (one call per tick).
 */
function arcStep(fsx, host, chatId, st, line, cfg, meta, now) {
  const job = arcWork(st, line, cfg, now);
  if (!job) return false;
  const key = arcKey(chatId, job);
  const results = host.llm && host.llm.results ? host.llm.results : {};
  const reply = results[key];
  if (reply) {
    const parsed = reply && !reply.error && reply.text ? parseArcReply(reply.text) : null;
    let cur = st;
    for (let attempt = 0; attempt < 2; attempt++) {
      let j = job;
      if (attempt) {
        cur = loadChatFile(fsx, chatId);
        if (!cur) break;
        j = arcWork(cur, line, cfg, now);
        if (!j || arcKey(chatId, j) !== key) break;
      }
      const why = parsed ? applyArc(cur, j, parsed, { now, model: reply.model, line }) : badReply(reply, ARC_MAX_TOKENS);
      if (why) failArc(cur, why, now);
      if (!saveChatFile(fsx, cur)) continue;
      break;
    }
    beat(fsx, chatId, now);
    return true;
  }
  const r1 = rangeOf(job.chapters[0], line);
  const r2 = rangeOf(job.chapters[job.chapters.length - 1], line);
  st.arcFlight = { key, chapters: job.chapters.length, fromNo: r1.orphan ? 0 : r1.fromIdx + 1, toNo: r2.orphan ? 0 : r2.toIdx + 1, since: now, rewrite: !!job.replaces };
  if (!saveChatFile(fsx, st)) return true;
  beat(fsx, chatId, now);
  if (host.llm && typeof host.llm.request === "function") host.llm.request(key, buildArcRequest(job, cfg, meta, helperNames(fsx, meta)));
  return true;
}

/** The view's arcs: each with its message numbers and whether the insert uses it. */
function arcsView(st, line) {
  if (!st) return [];
  const fresh = new Set(freshArcs(st));
  return arr(st.arcs).map((a) => {
    const members = arcMembers(st, a);
    const r1 = members.length ? rangeOf(members[0], line) : { orphan: true };
    const r2 = members.length ? rangeOf(members[members.length - 1], line) : { orphan: true };
    return {
      id: str(a.id),
      chapterIds: arr(a.chapterIds).map(str),
      label: str(a.label),
      text: str(a.text),
      fromNo: r1.orphan ? 0 : r1.fromIdx + 1,
      toNo: r2.orphan ? 0 : r2.toIdx + 1,
      at: Number(a.at) || 0,
      stale: !fresh.has(a),
      ...(a.model ? { model: str(a.model) } : {}),
    };
  });
}

/** The Library's arc notice and the worker's arc line. */
function arcStateView(st, line, cfg, now) {
  const out = { mode: cfg.arcMode, keep: cfg.arcKeep, threshold: arcThresholdOf(cfg), tokens: 0, older: 0, suggested: null, queued: null, working: null, error: null, snoozed: false };
  if (!st) return out;
  const plan = arcPlan(st, line, cfg);
  out.tokens = plan.tokens;
  out.older = plan.older;
  out.snoozed = snoozed(st, plan);
  const numbers = (chapters) => {
    const r1 = rangeOf(chapters[0], line);
    const r2 = rangeOf(chapters[chapters.length - 1], line);
    return { fromNo: r1.orphan ? 0 : r1.fromIdx + 1, toNo: r2.orphan ? 0 : r2.toIdx + 1 };
  };
  if (isObj(st.arcAsk)) {
    const ids = new Set(arr(st.arcAsk.chapterIds));
    const chapters = st.chapters.filter((ch) => ids.has(ch.id));
    if (chapters.length) out.queued = { chapterIds: chapters.map((ch) => ch.id), chapters: chapters.length, ...numbers(chapters) };
  }
  if (isObj(st.arcFlight)) {
    const f = st.arcFlight;
    out.working = { chapters: Number(f.chapters) || 0, fromNo: Number(f.fromNo) || 0, toNo: Number(f.toNo) || 0, since: Number(f.since) || 0, rewrite: f.rewrite === true };
  }
  if (isObj(st.arcFail) && Number(st.arcFail.retryAt) > now) out.error = { error: str(st.arcFail.error), retryAt: Number(st.arcFail.retryAt) };
  if (cfg.arcMode === "ask" && plan.over && plan.run && !out.snoozed && !out.queued && !out.working && !isObj(st.rebuild)) {
    const run = plan.run;
    out.suggested = { fromChapter: run[0].id, toChapter: run[run.length - 1].id, chapterIds: run.map((ch) => ch.id), chapters: run.length, tokens: runTokens(run), ...numbers(run) };
  }
  return out;
}

/** POST /litopys/arcs { chatId, op: merge (from, to: chapter ids) | cancel | snooze | rewrite (id) | delete (id) } */
export function arcRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (!["merge", "cancel", "snooze", "rewrite", "delete"].includes(op)) return bad("unknown op");
  const cfg = loadConfig(fsx);
  const chatId = str(b.chatId);
  let woke = false;
  const res = mutateChat(fsx, chatId, (st, line) => {
    const now = Date.now();
    // a rebuild swaps in new chapters, and the arcs over the old ones go with them
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    if (op === "merge") {
      if (cfg.arcMode === "off") return { status: 409, json: { error: "arcs are off" } };
      if (isObj(st.arcAsk)) return { status: 409, json: { error: "a merge is already waiting" } };
      const i = st.chapters.findIndex((ch) => ch.id === str(b.from));
      const j = st.chapters.findIndex((ch) => ch.id === str(b.to));
      if (i < 0 || j < 0) return { status: 404, json: { error: "no such chapter" } };
      const chapters = st.chapters.slice(i, j + 1);
      if (chapters.length < 2 || chapters.length > 30) return bad("an arc takes 2 to 30 chapters");
      const cut = cutCount(st, line, withChatConfig(cfg, st));
      const before = new Set(chaptersBeforeCut(st, line, cut).map((ch) => ch.id));
      if (!chapters.every((ch) => before.has(ch.id))) return { status: 409, json: { error: "only chapters before the cut merge" } };
      const held = new Set(arr(st.arcs).flatMap((a) => arr(a.chapterIds)));
      if (chapters.some((ch) => held.has(ch.id))) return { status: 409, json: { error: "a chapter is in an arc already" } };
      st.arcAsk = { chapterIds: chapters.map((ch) => ch.id), at: now };
      delete st.arcSnooze;
      delete st.arcFail;
      woke = true;
      addActivity(st, "user", "arc.ask", "Asked to merge " + chapters.length + " chapters into an arc", st.arcAsk.chapterIds, now, { chapters: chapters.length });
      return;
    }
    if (op === "cancel") {
      if (!isObj(st.arcAsk)) return;
      delete st.arcAsk;
      st.arcSnooze = { tokens: arcPlan(st, line, withChatConfig(cfg, st)).tokens, at: now };
      return;
    }
    if (op === "snooze") {
      st.arcSnooze = { tokens: arcPlan(st, line, withChatConfig(cfg, st)).tokens, at: now };
      return;
    }
    const arc = arr(st.arcs).find((a) => a.id === str(b.id));
    if (!arc) return { status: 404, json: { error: "no such arc" } };
    if (op === "rewrite") {
      if (cfg.arcMode === "off") return { status: 409, json: { error: "arcs are off" } };
      arc.stale = true;
      delete st.arcFail;
      woke = true;
      addActivity(st, "user", "arc.rewrite", "Asked to merge the arc " + quote(arc.label || arc.id) + " again", [arc.id], now, { label: str(arc.label) });
      return;
    }
    st.arcs = st.arcs.filter((a) => a !== arc);
    // the same chapters would be offered again at once: wait for the older part to grow
    st.arcSnooze = { tokens: arcPlan(st, line, withChatConfig(cfg, st)).tokens, at: now };
    addActivity(st, "user", "arc.delete", "Deleted the arc " + quote(arc.label || arc.id) + "; its chapters stay", [arc.id], now, { label: str(arc.label) });
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

// ---------- #51: Consolidate facts ----------
/** Fewer active facts than this: nothing worth a pass (the button is off). */
export const CONSOLIDATE_MIN = 20;
/** Facts per model call: fits the small context windows of free models. */
export const CONSOLIDATE_BATCH = 60;
/** The longest merged or rewritten sentence kept (the prompt says so); a longer one is dropped, never cut (#488). */
export const CONSOLIDATE_TEXT_MAX = 300;
const PROPOSALS_KEEP = 100;

export const CONSOLIDATE_PROMPT = [
  "You keep the story record of an ongoing roleplay. Below are facts from that record, one per line, each with its id and subject.",
  "Find only real problems and propose fixes:",
  "- merge: two or more facts that say the same thing, or that repeat the same detail. Give the ids and the one merged sentence.",
  "  The merged sentence is about one thing and keeps every concrete detail of its parts (names, numbers, objects, places, times, plans, who said what); only words that repeat may go, so it is shorter than the facts it joins put together (at most 300 characters). If that cannot be done, do not merge. Never chain different events or thoughts with 'and'; leave those apart.",
  "  Some facts end with {scene N, when}: the scene and the story time where it was told. Facts from different scenes are different moments.",
  "  When a merge joins an action or event that happened more than once, keep how many times and when in the sentence (for example 'twice: on arrival and on leaving'). If the sentence cannot keep that, do not merge them.",
  "- rewrite: a fact that contradicts another one or is unclear. Give the id and the corrected sentence. A rewrite must change what the fact says; never propose one only to change words, word order or grammar.",
  "- retire: only a pure duplicate of a fact you keep (it adds nothing at all), or a fact a later fact proves false. Give the id.",
  "- A fact written as still to come or still going on ('must pay by noon', 'will take her shopping', 'is staying until Friday') whose outcome a later fact tells (paid, went, left) is no longer true as written: rewrite it as what happened, in the past tense, keeping its details.",
  "- A fact that tells what someone did, said, asked, promised, warned or felt at some moment is history: it stays true when things changed later or a later fact tells what came of it. Never retire such a fact, and never retire a fact only because another fact repeats part of it.",
  "- A fact marked {cut off: ...} was stored incomplete. Rewrite it as one whole sentence from what its parts said (shown after 'cut off:'), at most 300 characters.",
  "Each with a short reason (at most 15 words). Most facts need nothing: leave them out. Propose nothing when nothing is wrong.",
  "Never invent: use only what the facts say. Keep every name exactly as written. Write in the language the facts are in.",
  "",
  "Reply with ONE JSON object and nothing else. No code fences, no commentary.",
].join("\n");
export const CONSOLIDATE_SHAPE =
  '{"ops":[{"op":"merge","ids":["f1","f2"],"text":"one sentence","reason":""},{"op":"rewrite","id":"f3","text":"one sentence","reason":""},{"op":"retire","id":"f4","reason":""}]}';

/** #488: the fold rule, only when the user switched "Fold small facts" on (config `foldFacts`). */
export const CONSOLIDATE_FOLD = [
  "- fold: two or more small everyday facts about the same person or thing from one stretch of the story (the same or neighbouring scenes) that read better as one dense sentence. Give the ids and the sentence.",
  "  The sentence is shorter than the facts together (at most 300 characters) and keeps every concrete detail a later scene could need (names, numbers, objects, places). Fold only facts marked (small) that the same people know; leave the rest apart.",
].join("\n");
const CONSOLIDATE_FOLD_SHAPE = ',{"op":"fold","ids":["f5","f6","f7"],"text":"one dense sentence","reason":""}';

/** A merged fact stored cut at the old limit before #488: 300 characters, no sentence end. A pass asks to rewrite it whole. */
export function looksCut(f) {
  const t = str(isObj(f) && f.text).trimEnd();
  return isObj(f) && f.origin === "merge" && t.length >= CONSOLIDATE_TEXT_MAX && !/[.!?…"'»”)\]]$/.test(t);
}

/** A small fact a fold may take: `everyday`, not pinned, not kept secret, not a belief. */
export function smallFact(f) {
  return isObj(f) && f.weight === "everyday" && f.pinned !== true && f.secret !== true && f.type !== "belief";
}

/** Can these facts be folded into one: two or more small facts of one subject that the same people know. */
export function foldable(parts) {
  if (!Array.isArray(parts) || parts.length < 2 || !parts.every(smallFact)) return false;
  const names = (v) => arr(v).map((n) => str(n).toLowerCase()).sort();
  const who = (f) => (f.knownBy === "all" ? "all" : JSON.stringify([names(f.knownBy), names(f.suspectedBy)]));
  const subj = (f) => str(f.subject).toLowerCase();
  return parts.every((f) => subj(f) === subj(parts[0]) && who(f) === who(parts[0]));
}

/** Active fact ids in batches, one subject's facts kept together so its duplicates meet. */
export function consolidateBatches(st) {
  const active = arr(st && st.facts).filter((f) => isObj(f) && f.status === "active" && str(f.text) && str(f.id));
  const bySubject = new Map();
  for (const f of active) {
    const k = str(f.subject).toLowerCase();
    if (!bySubject.has(k)) bySubject.set(k, []);
    bySubject.get(k).push(f.id);
  }
  const batches = [];
  let cur = [];
  for (const ids of [...bySubject.values()].sort((x, y) => y.length - x.length)) {
    for (let i = 0; i < ids.length; i += CONSOLIDATE_BATCH) {
      const part = ids.slice(i, i + CONSOLIDATE_BATCH);
      if (cur.length + part.length > CONSOLIDATE_BATCH && cur.length) {
        batches.push(cur);
        cur = [];
      }
      cur.push(...part);
    }
  }
  if (cur.length) batches.push(cur);
  return batches;
}

const WHENS_MAX = 8;

/**
 * #153: where in the story each fact was told. Returns anchorsOf(fact) -> [{ scene, of, chapter, day?, date?, time?, approx? }]:
 * `scene` is the place of the fact's chapter among the record's chapters in story order (1-based), `of` how many there are, the
 * rest the Dashboard clock at the chapter's first message. A merged fact carries the anchors of its parts in `whens`. Missing
 * pieces are left out (no chapter, no Dashboard, a clock without a date); a fact with nothing known gets an empty list.
 */
export function factAnchors(st, line, dash) {
  const ranked = arr(st && st.chapters)
    .filter((ch) => isObj(ch) && ch.kind !== "merged")
    .map((ch) => ({ ch, r: rangeOf(ch, line) }))
    .filter((x) => !x.r.orphan)
    .sort((a, b) => a.r.fromIdx - b.r.fromIdx);
  const sceneOf = new Map(ranked.map((x, i) => [x.ch.id, { n: i + 1, idx: x.r.fromIdx }]));
  const pos = new Map(arr(line).map((m, i) => [m.id, i]));
  const clockAt = (idx) => {
    const snap = line[idx] ? snapOf(dash, line[idx]) : null;
    const c = snap && isObj(snap.clock) ? snap.clock : null;
    if (!c) return {};
    const out = {};
    if (Number.isFinite(Number(c.day)) && Number(c.day) > 0) out.day = Number(c.day);
    if (typeof c.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.date)) out.date = c.date;
    if (typeof c.time === "string" && /^\d{1,2}:\d{2}$/.test(c.time)) {
      out.time = c.time;
      if (c.approx === true) out.approx = true;
    }
    return out;
  };
  return (f) => {
    if (!isObj(f)) return [];
    if (Array.isArray(f.whens) && f.whens.length) return f.whens.filter(isObj).slice(0, WHENS_MAX);
    const src = isObj(f.src) ? f.src : {};
    const sc = src.chapter ? sceneOf.get(src.chapter) : null;
    if (sc) return [{ scene: sc.n, of: ranked.length, chapter: str(src.chapter), ...clockAt(sc.idx) }];
    const at = pos.get(src.from);
    return at === undefined ? [] : [{ chapter: "", ...clockAt(at) }];
  };
}

/** One anchor as short text: "scene 3, 2026-03-04 14:10" (a date wins over the day count; an approximate hour has a ~). */
export function anchorText(a) {
  if (!isObj(a)) return "";
  const parts = [];
  if (a.scene) parts.push("scene " + a.scene);
  const day = a.date ? a.date : a.day ? "day " + a.day : "";
  const time = a.time ? (a.approx ? "~" : "") + a.time : "";
  const when = [day, time].filter(Boolean).join(" ");
  if (when) parts.push(when);
  return parts.join(", ");
}

/** The anchors of the parts of a merge, in story order, each place once, at most WHENS_MAX. */
export function mergeAnchors(parts, anchorsOf) {
  const seen = new Set();
  const out = [];
  for (const f of arr(parts)) {
    for (const a of anchorsOf(f)) {
      const k = [a.chapter, a.scene, a.date, a.day, a.time].join("|");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(a);
    }
  }
  out.sort((x, y) => (x.scene || 1e9) - (y.scene || 1e9));
  return out.slice(0, WHENS_MAX);
}

/**
 * `partsOf(fact)`: the texts a merged fact was made from, for a fact that `looksCut` (#488). With `cfg.foldFacts` the
 * fold rule is added and the small facts are marked, so the model knows which may be folded.
 */
export function buildConsolidateRequest(facts, cfg, meta, anchorsOf, who = {}, partsOf = null) {
  const model = litModel(cfg, meta);
  const fold = !!(cfg && cfg.foldFacts === true);
  const lines = facts.map((f) => {
    const at = typeof anchorsOf === "function" ? arr(anchorsOf(f)).map(anchorText).filter(Boolean).join("; ") : "";
    const parts = looksCut(f) && typeof partsOf === "function" ? arr(partsOf(f)).map(str).filter(Boolean) : [];
    const small = fold && smallFact(f) ? " (small)" : "";
    return (
      f.id + " [" + (str(f.subject) || "world") + "]" + small + " " + str(f.text) + (at ? " {" + at + "}" : "") +
      (parts.length ? " {cut off: " + parts.join(" | ") + "}" : "")
    );
  });
  const shape = fold ? CONSOLIDATE_SHAPE.replace(/\]\}$/, CONSOLIDATE_FOLD_SHAPE + "]}") : CONSOLIDATE_SHAPE;
  const rules = fold ? CONSOLIDATE_PROMPT.replace("\n- rewrite:", "\n" + CONSOLIDATE_FOLD + "\n- rewrite:") : CONSOLIDATE_PROMPT;
  const req = {
    systemPrompt: rules + "\n\nOutput shape\n" + shape,
    messages: [{ role: "user", content: expandNames("Facts\n\n" + lines.join("\n"), who.user || str(meta && meta.userName), who.char) }],
    presetParams: { temperature: 0.2, max_tokens: CONSOLIDATE_MAX_TOKENS },
  };
  if (model) req.model = model;
  // NEVER set a reasoning field (reasoning stays off)
  return req;
}

/** #692: the ops of a Consolidate answer wherever the model put them: under `ops` (or a like name), grouped by kind ({"merge": [...]}), or one op alone; `{}` says there is nothing to fix. null = not an answer. */
function opsIn(v) {
  if (!v) return null;
  const named = [v.ops, v.proposals, v.operations, v.changes, v.fixes].find(Array.isArray);
  if (named) return named;
  const kinds = ["merge", "fold", "rewrite", "retire"].filter((k) => Array.isArray(v[k]));
  if (kinds.length) return kinds.flatMap((op) => v[op].filter(isObj).map((o) => ({ ...o, op })));
  if (typeof v.op === "string") return [v];
  return Object.keys(v).length ? null : [];
}

/** The model's ops, checked against the batch: unknown ids, empty texts and odd shapes are dropped. */
export function parseConsolidateReply(text, batchIds) {
  if (!text) return null;
  let s = String(text).trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(s);
  if (fence) s = fence[1].trim();
  // a bare list of ops, without the object around it
  if (s.startsWith("[")) s = '{"ops":' + s + "}";
  const fo = firstObject(s);
  // a reply cut at its limit keeps the ops it finished, as a chapter's reply does
  const list = [fo.body, ...fo.cuts].map((body) => (body ? opsIn(parseObj(body)) : null)).find(Boolean);
  if (!list) return null;
  const inBatch = new Set(arr(batchIds));
  const out = [];
  // #488: a longer sentence was cut to the limit and stored mid-word ("...before the tel"); it is dropped instead
  const whole = (s) => {
    const t = str(s).trim();
    return t.length <= CONSOLIDATE_TEXT_MAX ? t : "";
  };
  for (const o of list) {
    if (!isObj(o)) continue;
    const op = str(o.op).toLowerCase();
    const reason = cut(str(o.reason), 200);
    if (op === "merge" || op === "fold") {
      const ids = [...new Set(arr(o.ids).map(str))].filter((id) => inBatch.has(id));
      const t = whole(o.text);
      // a fold is a merge of small facts (#488): it is applied as one, and `addConsolidateProposals` checks the parts
      if (ids.length >= 2 && t) out.push({ op: "merge", targets: ids, text: t, reason, ...(op === "fold" ? { fold: true } : {}) });
    } else if (op === "rewrite") {
      const id = str(o.id);
      const t = whole(o.text);
      if (inBatch.has(id) && t) out.push({ op, targets: [id], text: t, reason });
    } else if (op === "retire") {
      const id = str(o.id);
      if (inBatch.has(id)) out.push({ op, targets: [id], reason });
    }
  }
  return out;
}

/** A rewrite that only rewords: the same text, or a copy that differs by a word or two (Dice likeness at or above DICE_LIMIT) and neither denies the old one nor changes a number (#692). Not worth the user's click. */
export function isNearCopy(oldText, newText) {
  return normText(oldText) === normText(newText) || (diceSimilarity(oldText, newText) >= DICE_LIMIT && !saysOtherwise(oldText, newText));
}

/**
 * Adds the parsed ops to st.proposals: a fact already in a pending proposal is skipped (a second
 * run does not repeat itself), a rewrite that is a near copy of the fact is skipped (a fact stored cut off is the exception: any whole version is an improvement), the pending list stays at
 * most PROPOSALS_KEEP. Returns how many were added.
 */
export function addConsolidateProposals(st, ops, now, anchorsOf, opts = {}) {
  const active = new Map(st.facts.filter((f) => isObj(f) && f.status === "active").map((f) => [f.id, f]));
  const busy = new Set(st.proposals.filter((p) => p.status === "pending").flatMap((p) => arr(p.targets)));
  let added = 0;
  for (const o of arr(ops)) {
    if (st.proposals.filter((p) => p.status === "pending").length >= PROPOSALS_KEEP) break;
    const targets = arr(o.targets);
    if (!targets.length || targets.some((id) => !active.has(id) || busy.has(id))) continue;
    // #488: a fold only when the user switched it on, and only of small facts the same people know
    if (o.fold && (opts.fold !== true || !foldable(targets.map((id) => active.get(id))))) continue;
    if (o.op === "rewrite" && isNearCopy(active.get(targets[0]).text, o.text) && !looksCut(active.get(targets[0]))) continue;
    // #488: a merge must compress; one as long as its parts together only glues them ("X, and Y, and Z")
    if (o.op === "merge" && str(o.text).length >= targets.reduce((n, id) => n + str(active.get(id).text).length, 0)) continue;
    st.counters.proposal = (Number(st.counters.proposal) || 0) + 1;
    // #153: a merge remembers where its parts were told, so the merged fact still says when
    const whens = o.op === "merge" && typeof anchorsOf === "function" ? mergeAnchors(targets.map((id) => active.get(id)), anchorsOf) : [];
    st.proposals.push({ id: "p" + st.counters.proposal, op: o.op, targets, ...(o.text ? { text: o.text } : {}), ...(whens.length ? { whens } : {}), ...(o.fold ? { fold: true } : {}), reason: o.reason || "consolidate", status: "pending", origin: "consolidate", at: now });
    for (const id of targets) busy.add(id);
    added++;
  }
  // settled proposals make room first, as after a chapter
  if (st.proposals.length > PROPOSALS_KEEP) {
    const done = st.proposals.filter((p) => p.status !== "pending");
    let excess = st.proposals.length - PROPOSALS_KEEP;
    while (excess > 0 && done.length) {
      st.proposals.splice(st.proposals.indexOf(done.shift()), 1);
      excess--;
    }
  }
  return added;
}

// a batch asked for the second time (`again`) has its own key, or the answer that could not be read would come back
const consolidateKey = (chatId, job) => "lit_cons_" + chatId + "_" + job.at + "_" + job.next + (job.again === job.next ? "_again" : "");

/** One tick's Consolidate step: apply an answer, else send the next batch. true = the tick is done. */
function consolidateStep(fsx, host, chatId, st, cfg, meta, now, line, dash) {
  if (!isObj(st.consolidate) || st.consolidate.state !== "working") {
    if (!autoConsolidateDue(st, cfg)) return false;
    // written down first: the request below is answered on a later tick, which reads the job from the file
    startConsolidate(st, now, true);
    if (!saveChatFile(fsx, st)) return true;
  }
  const job = st.consolidate;
  const batches = arr(job.batches);
  const next = Number(job.next) || 0;
  if (next >= batches.length) {
    finishConsolidate(st, now);
    if (saveChatFile(fsx, st)) wake(fsx, chatId, false);
    return true;
  }
  let key = consolidateKey(chatId, job);
  const results = host.llm && host.llm.results ? host.llm.results : {};
  const reply = results[key];
  // an answer that says nothing (empty, prose, broken JSON) is asked for once more, right away, before the run gives up (#692)
  const again = !!reply && !reply.error && job.again !== next && !parseConsolidateReply(reply.text, batches[next]);
  if (again) {
    job.again = next;
    if (!saveChatFile(fsx, st)) return true;
    key = consolidateKey(chatId, job);
  }
  if (reply && !again) {
    // re-read: the user may have accepted a proposal or cancelled since the request went out
    for (let attempt = 0; attempt < 2; attempt++) {
      const cur = attempt ? loadChatFile(fsx, chatId) : st;
      if (!cur || !isObj(cur.consolidate) || cur.consolidate.state !== "working" || consolidateKey(chatId, cur.consolidate) !== key) break;
      const ops = reply.error ? null : parseConsolidateReply(reply.text, batches[next]);
      if (!ops) {
        // the answer itself is kept (never shown to a model), so the next look at a failure has something to read
        cur.consolidate = { ...cur.consolidate, ...(str(reply.text) ? { reply: cut(str(reply.text), 1000) } : {}), state: "failed", error: cut(badReply(reply, CONSOLIDATE_MAX_TOKENS), 200), at: now };
        delete cur.consolidate.batches;
        addActivity(cur, "worker", "consolidate.fail", "Consolidating facts failed: " + badReply(reply, CONSOLIDATE_MAX_TOKENS), [], now, {});
      } else {
        const added = addConsolidateProposals(cur, ops, now, factAnchors(cur, line || [], dash), { fold: cfg && cfg.foldFacts === true });
        applyQuiet(cur, cfg, now);
        applyRisky(cur, cfg, now);
        cur.consolidate = { ...cur.consolidate, next: next + 1, proposed: (Number(cur.consolidate.proposed) || 0) + added };
        if (next + 1 >= batches.length) finishConsolidate(cur, now);
      }
      if (saveChatFile(fsx, cur)) break;
    }
    beat(fsx, chatId, now);
    return true;
  }
  const facts = arr(batches[next]).map((id) => st.facts.find((f) => f.id === id && f.status === "active")).filter(Boolean);
  if (facts.length < 2) {
    st.consolidate = { ...job, next: next + 1 };
    if (next + 1 >= batches.length) finishConsolidate(st, now);
    saveChatFile(fsx, st);
    return true;
  }
  beat(fsx, chatId, now);
  // #488: a merged fact stored cut off is shown with the texts it was made from, so the model can rewrite it whole
  const partsOf = (f) => arr(f.merges).map((id) => str((st.facts.find((x) => x.id === id) || {}).text));
  if (host.llm && typeof host.llm.request === "function") host.llm.request(key, buildConsolidateRequest(facts, cfg, meta, factAnchors(st, line || [], dash), helperNames(fsx, meta), partsOf));
  return true;
}

function finishConsolidate(st, now) {
  const proposed = Number(st.consolidate && st.consolidate.proposed) || 0;
  st.consolidate = { state: "done", proposed, at: now };
  addActivity(st, "worker", "consolidate.done", proposed ? "Consolidating facts proposed " + proposed + " changes" : "Consolidating facts found nothing to change", [], now, { proposed });
}

/** Facts the chat must have written since the last Consolidate began for the automatic one to start (#488). It counted
 *  the growth of the active total (30) before, which the run's own merges pulled down: one chat waited from 64 active
 *  facts to 94 while 20-odd new ones sat next to the old ones they repeated. */
export const CONSOLIDATE_AUTO_NEW = 15;

/** Active facts written since the last Consolidate began (`consolidateAt.at`; every fact counts before a first run).
 *  A fact a merge made is the run's own work, not new; a fact without a time is old. */
export function consolidateNewCount(st) {
  const since = isObj(st && st.consolidateAt) ? Number(st.consolidateAt.at) || 0 : null;
  return arr(st && st.facts).filter(
    (f) => isObj(f) && f.status === "active" && str(f.text) && f.origin !== "merge" && (since === null || Number(f.at) > since),
  ).length;
}

/** Does the chat's Consolidate run by itself now: switched on, enough new facts, no run or proposal of its own waiting. */
export function autoConsolidateDue(st, cfg) {
  // on by default with quiet proposals and with the risky-only ones, as the switch shows (owner, #759 item 1)
  const on = cfg && (cfg.autoConsolidate === true || (cfg.autoConsolidate == null && (cfg.proposals === "quiet" || cfg.proposals === "risky")));
  if (!on || !st || isObj(st.rebuild)) return false;
  if (isObj(st.consolidate) && st.consolidate.state === "working") return false;
  if (arr(st.proposals).some((p) => isObj(p) && p.status === "pending" && p.origin === "consolidate")) return false;
  const active = consolidateBatches(st).reduce((n, x) => n + x.length, 0);
  return active >= CONSOLIDATE_MIN && consolidateNewCount(st) >= CONSOLIDATE_AUTO_NEW;
}

/** Starts a Consolidate run on the record (asked by the user, or by itself); the tick sends its batches. */
function startConsolidate(st, now, auto) {
  const batches = consolidateBatches(st);
  const active = batches.reduce((n, x) => n + x.length, 0);
  st.consolidate = { state: "working", batches, next: 0, proposed: 0, at: now, ...(auto ? { auto: true } : {}) };
  st.consolidateAt = { active, at: now };
  addActivity(st, auto ? "worker" : "user", "consolidate.ask", (auto ? "Started consolidating " : "Asked to consolidate ") + active + " facts" + (auto ? " by itself" : ""), [], now, { facts: active, ...(auto ? { auto: true } : {}) });
  return active;
}

/** The view's Consolidate line: the active count, and the run in progress or its outcome. */
function consolidateView(st) {
  const active = st ? st.facts.filter((f) => isObj(f) && f.status === "active").length : 0;
  const c = st && isObj(st.consolidate) ? st.consolidate : null;
  return {
    active,
    min: CONSOLIDATE_MIN,
    state: c ? str(c.state) : "idle",
    batches: c && c.state === "working" ? arr(c.batches).length : 0,
    next: c && c.state === "working" ? Number(c.next) || 0 : 0,
    proposed: c ? Number(c.proposed) || 0 : 0,
    error: c && c.state === "failed" ? str(c.error) : "",
    at: c ? Number(c.at) || 0 : 0,
  };
}

/** POST /litopys/consolidate { chatId, op: start | cancel } */
export function consolidateRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (op !== "start" && op !== "cancel") return bad("unknown op");
  const chatId = str(b.chatId);
  let woke = false;
  const res = mutateChat(fsx, chatId, (st) => {
    const now = Date.now();
    if (op === "cancel") {
      if (!isObj(st.consolidate) || st.consolidate.state !== "working") return;
      const proposed = Number(st.consolidate.proposed) || 0;
      st.consolidate = { state: "idle", proposed, at: now };
      return;
    }
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    if (isObj(st.consolidate) && st.consolidate.state === "working") return { status: 409, json: { error: "already consolidating" } };
    const active = consolidateBatches(st).reduce((n, x) => n + x.length, 0);
    if (active < CONSOLIDATE_MIN) return { status: 409, json: { error: "too few facts", min: CONSOLIDATE_MIN, active } };
    startConsolidate(st, now, false);
    woke = true;
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

// ---------- a story summary for the card memory (#113) ----------
// The import dialog can ask the model for the summary of a whole chat instead of the text built from its arcs and
// chapters. st.storySummary = { state: "working" | "done" | "failed", at, sig, text?, model?, error? }; `sig` is the
// record the text was written from, so a chapter written later shows it as old. The user reads and edits the text in
// the dialog; nothing reaches the card by itself.
export const SUMMARY_WORDS = 180;
const SUMMARY_CHARS = 16000;
const summaryKey = (chatId, job) => "lit_sum_" + chatId + "_" + job.at;

/** The record in story order: a fresh arc stands in place of its chapters. [{ label, text }] */
export function summaryRecord(st) {
  const fresh = freshArcs(st);
  const inArc = new Set(fresh.flatMap((a) => arr(a.chapterIds)));
  const first = new Map(fresh.map((a) => [a.chapterIds[0], a]));
  const parts = [];
  for (const ch of arr(st && st.chapters)) {
    const arc = first.get(ch.id);
    if (arc) parts.push({ label: str(arc.label), text: str(arc.text) });
    else if (!inArc.has(ch.id) && usable(ch) && str(ch.text)) parts.push({ label: str(ch.label), text: str(ch.text) });
  }
  return parts;
}

const summarySig = (parts) => fnv1a(parts.map((p) => p.label + "|" + p.text).join(String.fromCharCode(1)));

export function buildSummaryRequest(parts, cfg, meta, who = {}) {
  const model = litModel(cfg, meta);
  const total = parts.reduce((n, p) => n + p.text.length, 0);
  // a long record is cut evenly, so the first and the last parts both reach the model
  const each = total > SUMMARY_CHARS ? Math.max(200, Math.floor(SUMMARY_CHARS / parts.length)) : Infinity;
  const body = parts.map((p, i) => "Part " + (i + 1) + (p.label ? ": " + p.label : "") + "\n" + (p.text.length > each ? cut(p.text, each) : p.text));
  const req = {
    systemPrompt: (cfg.summary || DEFAULT_PROMPTS.summary) + "\n\nSize: at most " + SUMMARY_WORDS + " words.",
    messages: [{ role: "user", content: expandNames("Record\n\n" + body.join("\n\n"), who.user || str(meta && meta.userName), who.char) }],
    presetParams: { temperature: 0.3, max_tokens: SUMMARY_MAX_TOKENS },
  };
  if (model) req.model = model;
  // NEVER set a reasoning field (reasoning stays off)
  return req;
}

/** The summary as plain text; a model that wrapped it in JSON or a fence is understood too. null = nothing usable. */
export function parseSummaryReply(text) {
  if (!text) return null;
  let s = String(text).trim();
  const fence = /```(?:\w+)?\s*([\s\S]*?)```/.exec(s);
  if (fence) s = fence[1].trim();
  if (s.startsWith("{")) {
    const fo = firstObject(s);
    const v = fo.body ? parseObj(fo.body) : null;
    if (!v) return null;
    s = str(v.summary || v.text || (isObj(v.arc) ? v.arc.text : v.arc));
  }
  s = s.replace(/^["\u201c]+|["\u201d]+$/g, "").trim();
  return s.length >= 40 ? cut(s, 1500) : null;
}

/** One tick's summary step: apply an answer, else send the request. true = the tick is done. */
function summaryStep(fsx, host, chatId, st, cfg, meta, now) {
  const job = st.storySummary;
  if (!isObj(job) || job.state !== "working") return false;
  const key = summaryKey(chatId, job);
  const reply = host.llm && host.llm.results ? host.llm.results[key] : null;
  if (reply) {
    // re-read: the user may have cancelled since the request went out
    for (let attempt = 0; attempt < 2; attempt++) {
      const cur = attempt ? loadChatFile(fsx, chatId) : st;
      if (!cur || !isObj(cur.storySummary) || cur.storySummary.state !== "working" || cur.storySummary.at !== job.at) break;
      const text = reply.error ? null : parseSummaryReply(reply.text);
      if (text) {
        cur.storySummary = { state: "done", at: now, sig: str(job.sig), text, model: str(reply.model) };
        addActivity(cur, "worker", "summary.done", "Wrote a story summary for a memory", [], now, {});
      } else {
        cur.storySummary = { state: "failed", at: now, error: cut(badReply(reply, SUMMARY_MAX_TOKENS), 200) };
        addActivity(cur, "worker", "summary.fail", "The story summary failed: " + badReply(reply, SUMMARY_MAX_TOKENS), [], now, {});
      }
      if (saveChatFile(fsx, cur)) {
        wake(fsx, chatId, false);
        break;
      }
    }
    beat(fsx, chatId, now);
    return true;
  }
  const parts = summaryRecord(st);
  if (!parts.length) {
    st.storySummary = { state: "failed", at: now, error: "the record has no chapter to summarise" };
    if (saveChatFile(fsx, st)) wake(fsx, chatId, false);
    return true;
  }
  beat(fsx, chatId, now);
  if (host.llm && typeof host.llm.request === "function") host.llm.request(key, buildSummaryRequest(parts, cfg, meta, helperNames(fsx, meta)));
  return true;
}

/** What the import dialog shows of the summary: the run, the text, and whether the record moved on since. */
export function summaryView(st) {
  const parts = summaryRecord(st);
  const s = st && isObj(st.storySummary) ? st.storySummary : null;
  const done = s && s.state === "done";
  return {
    can: parts.length > 0,
    state: s ? str(s.state) : "idle",
    text: done ? str(s.text) : "",
    tokens: done ? estimateTokens(str(s.text)) : 0,
    stale: !!done && str(s.sig) !== summarySig(parts),
    error: s && s.state === "failed" ? str(s.error) : "",
    at: s ? Number(s.at) || 0 : 0,
  };
}

/** POST /litopys/story-summary { chatId, op: start | cancel }: answers the summary view. */
export function summaryRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (op !== "start" && op !== "cancel") return bad("unknown op");
  const chatId = str(b.chatId);
  let woke = false;
  const res = mutateChat(fsx, chatId, (st) => {
    const now = Date.now();
    if (op === "cancel") {
      if (isObj(st.storySummary) && st.storySummary.state === "working") delete st.storySummary;
      return { save: true, status: 200, json: { summary: summaryView(st) } };
    }
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    if (isObj(st.storySummary) && st.storySummary.state === "working") return { status: 409, json: { error: "already writing" } };
    const parts = summaryRecord(st);
    if (!parts.length) return { status: 409, json: { error: "the record has no chapter yet" } };
    st.storySummary = { state: "working", at: now, sig: summarySig(parts) };
    woke = true;
    addActivity(st, "user", "summary.ask", "Asked for a story summary for a memory", [], now, {});
    return { save: true, status: 200, json: { summary: summaryView(st) } };
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

// ---------- M4a+: is the worker alive ----------
const WAKE_FILE = "litopys/wake.json";
const BEAT_FILE = "litopys/worker.json";
const TICK_MS = 60000; // the manifest's schedule.intervalMs
const STALL_MS = 3 * TICK_MS;

/** Chats the worker visits whatever their age (a rebuild, a rewrite or a deleted chapter asked for work). */
export function wake(fsx, chatId, on) {
  const map = readJson(fsx, WAKE_FILE, {});
  const list = isObj(map) ? map : {};
  if (on ? list[chatId] : !list[chatId]) return;
  if (on) list[chatId] = Date.now();
  else delete list[chatId];
  try {
    fsx.write(WAKE_FILE, JSON.stringify(list, null, 2));
  } catch {}
}

export function wokenChats(fsx) {
  const map = readJson(fsx, WAKE_FILE, {});
  return isObj(map) ? Object.keys(map).filter((id) => SAFE_ID.test(id)) : [];
}

/** The worker's last sign of life across all chats: it does one chat per tick, the others wait. */
function beat(fsx, chatId, now) {
  try {
    fsx.write(BEAT_FILE, JSON.stringify({ at: now, chatId }));
  } catch {}
}

/**
 * The worker line's state for one generation (M4a+): working (a request in flight), retry
 * (failed, waits for retryAt), idle (nothing left), queued (work left, the worker is busy with
 * another chat or the next tick is due), stalled (work left and nothing moved for 3 ticks).
 */
export function workerState(gen, next, beatAt, now) {
  const w = isObj(gen && gen.worker) ? gen.worker : {};
  const flight = isObj(gen && gen.inFlight) ? gen.inFlight : null;
  if (flight && now - (Number(flight.since) || 0) < STALL_MS) return { state: "working" };
  if (w.ok === false && Number(w.retryAt) > now) return { state: "retry" };
  if (!flight && !(next > 0)) return { state: "idle" };
  const moved = Math.max(Number(w.lastProgressAt) || 0, Number(w.lastRunAt) || 0, flight ? Number(flight.since) || 0 : 0, Number(w.retryAt) || 0, Number(gen && gen.startedAt) || 0);
  if (now - moved < STALL_MS) return { state: "queued" };
  // the worker moved elsewhere lately: this chat waits its turn
  if (!flight && now - (Number(beatAt) || 0) < STALL_MS) return { state: "queued" };
  return { state: "stalled", stalledFor: now - moved };
}

// ---------- M4d: the original messages behind a chapter or a fact, and a search over them ----------
const MESSAGES_MAX = 80;
const SEARCH_HITS = 20;

/** GET /litopys/messages?chatId&from&to: the messages from..to (ids on the active line), read-only. */
export function messagesView(fsx, q) {
  const chatId = str(q.chatId);
  if (!SAFE_ID.test(chatId)) return { status: 400, json: { error: "bad chatId" } };
  const rc = readChat(fsx, chatId);
  if (!rc) return { status: 404, json: { error: "chat not found" } };
  const line = activeLine(rc.msgs);
  const fromIdx = line.findIndex((m) => m.id === str(q.from));
  if (fromIdx < 0) return { status: 404, json: { error: "those messages are no longer in the chat" } };
  let toIdx = q.to ? line.findIndex((m) => m.id === str(q.to)) : fromIdx;
  if (toIdx < fromIdx) toIdx = fromIdx;
  const end = Math.min(toIdx, fromIdx + MESSAGES_MAX - 1);
  const items = [];
  for (let i = fromIdx; i <= end; i++) {
    const m = line[i];
    items.push({ id: m.id, no: i + 1, role: m.role === "user" ? "user" : "char", name: m.role === "user" ? str(rc.meta.userName) || str(m.name) : str(m.name), text: cut(str(m.text), 6000) });
  }
  return { status: 200, json: { items, more: toIdx > end } };
}

/** GET /litopys/search?chatId&q&before: plain case-insensitive search over the ORIGINAL messages, newest first. */
export function searchView(fsx, q) {
  const chatId = str(q.chatId);
  if (!SAFE_ID.test(chatId)) return { status: 400, json: { error: "bad chatId" } };
  const needle = str(q.q).toLowerCase();
  if (needle.length < 2) return { status: 400, json: { error: "search for at least 2 letters" } };
  const rc = readChat(fsx, chatId);
  if (!rc) return { status: 404, json: { error: "chat not found" } };
  const line = activeLine(rc.msgs);
  const st = loadChatFile(fsx, chatId);
  const ranges = st ? st.chapters.map((ch) => ({ ch, r: rangeOf(ch, line) })).filter((x) => !x.r.orphan) : [];
  const before = Number(q.before) > 0 ? Math.min(line.length, Number(q.before) - 1) : line.length;
  const hits = [];
  for (let i = before - 1; i >= 0 && hits.length < SEARCH_HITS; i--) {
    const m = line[i];
    const text = str(m.text);
    const at = text.toLowerCase().indexOf(needle);
    if (at < 0) continue;
    const start = Math.max(0, at - 80);
    const snippet = (start > 0 ? "…" : "") + text.slice(start, at + needle.length + 80) + (at + needle.length + 80 < text.length ? "…" : "");
    const holder = ranges.find((x) => x.r.fromIdx <= i && x.r.toIdx >= i);
    hits.push({
      id: m.id,
      no: i + 1,
      name: m.role === "user" ? str(rc.meta.userName) || str(m.name) : str(m.name),
      at: Number(m.at) || 0,
      snippet,
      chapter: holder ? { id: holder.ch.id, label: str(holder.ch.label), from: holder.ch.from, to: holder.ch.to } : null,
    });
  }
  return { status: 200, json: { hits } };
}

// ---------- M4c: portraits the user sets for names (narrator cards, lorebook characters) ----------
const PORTRAITS_FILE = "litopys/portraits.json";
const PORTRAIT_MAX = 400000; // characters of a data URL: a 256 px image is far below this
const PORTRAIT_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** { "<lower-cased name>": { name, url } }: one portrait per name, for every chat. */
export function loadPortraits(fsx) {
  const raw = readJson(fsx, PORTRAITS_FILE, {});
  const out = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (isObj(v) && typeof v.url === "string" && PORTRAIT_URL.test(v.url)) out[k] = { name: str(v.name) || k, url: v.url };
  }
  return out;
}

/** POST /litopys/portraits { name, url }: url a small data:image, or null/"" to remove. Answers the whole map. */
export function portraitRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const name = cut(str(b.name), 80);
  if (!name) return { status: 400, json: { error: "name is empty" } };
  const url = typeof b.url === "string" ? b.url.trim() : "";
  if (url && (url.length > PORTRAIT_MAX || !PORTRAIT_URL.test(url))) return { status: 400, json: { error: "the image must be a small png, jpeg or webp" } };
  const map = loadPortraits(fsx);
  const key = name.toLowerCase();
  if (url) map[key] = { name, url };
  else delete map[key];
  fsx.write(PORTRAITS_FILE, JSON.stringify(map));
  return { status: 200, json: map };
}

// ---------- 0.9.2: chat links: a later chat continues an earlier one (its backstory) ----------
const LINKS_FILE = "litopys/links.json";

function chatExists(fsx, id) {
  if (!SAFE_ID.test(id)) return false;
  const meta = readJson(fsx, "chats/" + id + ".meta.json", null);
  return isObj(meta) && !meta.temporary;
}

/** { "<later chatId>": { from, at } }: one predecessor per chat; links to chats that are gone are left out. */
export function loadLinks(fsx) {
  const raw = readJson(fsx, LINKS_FILE, null);
  const links = isObj(raw) && isObj(raw.links) ? raw.links : {};
  const out = {};
  for (const [k, v] of Object.entries(links)) {
    if (!isObj(v) || str(v.from) === k || !chatExists(fsx, k) || !chatExists(fsx, str(v.from))) continue;
    out[k] = { from: str(v.from), at: Number(v.at) || 0 };
  }
  return out;
}

/** POST /litopys/links { chatId, from }: from = the chat this one continues, null removes the link. Answers { links, archived }: `archived` lists the earlier chat when this call moved it to the Archive (a new link, config `archiveOnContinue` not off, not archived already). */
export function linkRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const chatId = str(b.chatId);
  if (!chatExists(fsx, chatId)) return { status: 400, json: { error: "no such chat" } };
  const links = loadLinks(fsx);
  const from = b.from === null || b.from === undefined || b.from === "" ? null : str(b.from);
  let newLink = false;
  if (from === null) delete links[chatId];
  else {
    if (from === chatId) return { status: 400, json: { error: "a chat cannot continue itself" } };
    if (!chatExists(fsx, from)) return { status: 400, json: { error: "no such chat to continue" } };
    // the chain back from the earlier chat must not reach this one
    const seen = new Set();
    for (let cur = from; cur && !seen.has(cur); cur = links[cur] ? links[cur].from : null) {
      if (cur === chatId) return { status: 400, json: { error: "that would make a loop" } };
      seen.add(cur);
    }
    newLink = !links[chatId] || links[chatId].from !== from;
    links[chatId] = { from, at: Date.now() };
  }
  fsx.write(LINKS_FILE, JSON.stringify({ v: 1, links }));
  // the earlier chat is finished now: it goes to the Archive (#263) unless the user switched that off. Done here, not in the page,
  // so every way of making a link does it at once and nothing waits behind other requests. The answer says which chat moved.
  const archived = [];
  if (newLink && from !== null && loadConfig(fsx).archiveOnContinue !== false) {
    const file = "chats/" + from + ".meta.json";
    const m = readJson(fsx, file, null);
    if (isObj(m) && m.archived !== true) {
      m.archived = true;
      fsx.write(file, JSON.stringify(m, null, 2) + "\n");
      archived.push(from);
    }
  }
  // the earlier chat is a source of word-for-word memories from now on: its index is made now, while it is finished, not on the
  // first reply that needs it (#264). A failure here never fails the link; the tick and the first use build it too.
  if (newLink && from !== null && loadConfig(fsx).verbatim !== false) {
    try {
      recallIndexChat(fsx, from);
    } catch {}
  }
  return { status: 200, json: { links, archived } };
}

/** How far back a chain of linked chats is read (0.9.5): A -> B -> C gives C the stories of B and A. */
const CHAIN_MAX = 3;
/** Each chat's share of the one backstory budget, nearest first, by chain length. */
const CHAIN_SHARES = [[1], [0.65, 0.35], [0.5, 0.3, 0.2]];

/**
 * The earlier story a linked chat continues, as one block; null when there is no link, no record
 * there, or nothing fits. Read from the earlier chats' records as they are now, never copied. A chain
 * of links is followed back up to CHAIN_MAX chats; the budget stays one: the oldest chat is filled
 * first within its share and what it leaves unused goes to the nearer ones, so the nearest gets the
 * rest. Rendered oldest first, each chat as its own part (backstoryPart).
 */
export function buildBackstory({ fsx, chatId, line, meta, cfg, speakerName, voices }) {
  const budget0 = clamp(cfg && cfg.linkBudget !== undefined ? cfg.linkBudget : 800, 0, 3000);
  if (!budget0) return null;
  // "Start clean" in the chat's Dashboard (#100) is one switch for the whole carried memory: the story too
  const dash = readDash(fsx, chatId);
  if (isObj(dash) && isObj(dash.inherited) && dash.inherited.off === true) return null;
  const links = loadLinks(fsx);
  // nearest first; the link route refuses loops, the seen set guards files written before it did. The nearest CHAIN_MAX chats are read
  // in full; the older ones of a long chain make the far part (#288)
  const whole = [];
  const seen = new Set([chatId]);
  for (let cur = links[chatId] ? links[chatId].from : null; cur && !seen.has(cur) && whole.length < RECALL_CHAIN_MAX; cur = links[cur] ? links[cur].from : null) {
    seen.add(cur);
    whole.push(cur);
  }
  if (!whole.length) return null;
  const chain = whole.slice(0, CHAIN_MAX);
  const farChain = whole.slice(CHAIN_MAX);

  // present: the names of the new chat's recent messages, the speaker and the user
  const here = new Set();
  for (const m of arr(line).slice(-PRESENT_WINDOW)) if (str(m && m.name)) here.add(str(m.name).toLowerCase());
  if (str(speakerName)) here.add(str(speakerName).toLowerCase());
  here.add((str(meta && meta.userName) || "You").toLowerCase());

  // a fact told to a group is known to each member who is here (#184 P7); this chat's groups, the old chat's facts
  const groups = chatGroups(fsx, chatId, meta, null);
  const knowers = voices instanceof Set && voices.size ? voices : here;
  const knowsAs = groups ? new Set([...knowers, ...groups.tokensFor(knowers)]) : knowers;
  const usedFacts = new Set();
  // the far part comes first: its own share of the one budget, taken before the near shares; what it leaves unused goes to the near chats
  const shown = clamp(intOf(cfg && cfg.turnsShown, TURNS_SHOWN), TURNS_SHOWN_MIN, TURNS_SHOWN_MAX);
  const bank = { left: shown, farMax: farTurnsMax(shown) };
  const far = farChain.length ? farPart({ fsx, farChain, firstIdx: CHAIN_MAX, total: whole.length, here, knowers: knowsAs, groups, voices, cap: Math.floor((budget0 * clamp(intOf(cfg && cfg.farShare, FAR_SHARE_PCT), FAR_SHARE_MIN, FAR_SHARE_MAX)) / 100), usedFacts, bank }) : null;
  const budget = budget0 - (far ? far.tokens : 0);
  const shares = CHAIN_SHARES[chain.length - 1];
  const parts = [];
  let spent = 0;
  for (let i = chain.length - 1; i >= 0; i--) {
    // this chat and the older ones together may use their summed shares
    const cap = i === 0 ? budget - spent : Math.floor(budget * shares.slice(i).reduce((a, b) => a + b, 0)) - spent;
    const nearer = i > 0 ? readChat(fsx, chain[i - 1]) : null;
    const part = backstoryPart({ fsx, from: chain[i], here, knowers: knowsAs, groups, voices, cap, usedFacts, bank, continues: cfg && cfg.continues, nearerTitle: nearer ? str(nearer.meta && nearer.meta.title) || chain[i - 1] : null });
    if (!part) continue;
    parts.push(part);
    spent += part.tokens;
  }
  if (!parts.length && !far) return null;
  const nearText = parts.map((p) => p.text).join("\n\n");
  const text = [far ? far.text : "", nearText].filter(Boolean).join("\n\n");
  return {
    text,
    tokens: estimateTokens(text),
    from: chain[0],
    ...(chain.length > 1 ? { chain: parts.map((p) => p.from) } : {}),
    facts: parts.reduce((n, p) => n + p.facts, 0),
    chapters: parts.reduce((n, p) => n + p.chapters, 0),
    ...(parts.some((p) => p.turns) ? { turns: parts.reduce((n, p) => n + (p.turns || 0), 0) } : {}),
    nearText,
    ...(far ? { far: { text: far.text, tokens: far.tokens, chats: far.chats, first: far.first, last: far.last, turns: far.turns, facts: far.facts, units: far.units, from: far.from } } : {}),
  };
}

/**
 * One earlier chat's part of the backstory, within `cap` tokens. Fill order (whole items; a group
 * stops at its first item that does not fit): pinned facts of the world or of a name present now, the
 * chat's last chapter, key facts (newest first), then arcs and the chapters no fresh arc holds,
 * walking back from the end. A fact already given by an older part is not repeated.
 */
function backstoryPart({ fsx, from, here, knowers, groups, voices, cap, usedFacts, bank, nearerTitle, continues }) {
  if (cap <= 0) return null;
  const prc = readChat(fsx, from);
  const pst = loadChatFile(fsx, from);
  if (!prc || !pst) return null;
  const pline = activeLine(prc.msgs);
  const subj = (f) => str(f.subject).toLowerCase();
  const known = (f) => f.knownBy === "all" || (Array.isArray(f.knownBy) && f.knownBy.some((k) => knowers.has(str(k).toLowerCase())));
  const factKey = (f) => str(f.text).trim().toLowerCase();
  const active = arr(pst.facts).filter((f) => isObj(f) && f.status === "active" && str(f.text) && f.quiet !== true && known(f) && !usedFacts.has(factKey(f)));

  const ranges = new Map();
  const chapters = arr(pst.chapters)
    .map((ch) => ({ ch, r: rangeOf(ch, pline) }))
    .filter(({ ch, r }) => isObj(ch) && !ch.stale && !r.orphan && str(ch.text) && witnessed(ch, voices))
    .sort((x, y) => x.r.fromIdx - y.r.fromIdx);
  for (const { ch, r } of chapters) ranges.set(ch.id, r);
  const last = chapters.length ? chapters[chapters.length - 1].ch : null;
  const arcs = freshArcs(pst).filter((a) => a.chapterIds.every((id) => ranges.has(id) && (!last || id !== last.id)));
  const held = new Set(arcs.flatMap((a) => a.chapterIds));
  for (const a of arcs) ranges.set(a.id, { fromIdx: Math.min(...a.chapterIds.map((id) => ranges.get(id).fromIdx)), toIdx: Math.max(...a.chapterIds.map((id) => ranges.get(id).toIdx)) });
  const older = [...arcs, ...chapters.map((x) => x.ch).filter((ch) => ch !== last && !held.has(ch.id))].sort((x, y) => ranges.get(y.id).toIdx - ranges.get(x.id).toIdx);

  const a = active.filter((f) => f.pinned === true && (subj(f) === "world" || here.has(subj(f))));
  const c = active.filter((f) => !a.includes(f) && f.weight === "key").sort((x, y) => (Number(y.updatedAt) || 0) - (Number(x.updatedAt) || 0));

  const title = str(prc.meta && prc.meta.title) || from;
  const header = nearerTitle
    ? "[Backstory (Litopys), older: the story before " + quote(nearerTitle) + ", from the chat " + quote(title) + ". " + (continues || CONTINUES) + "]"
    : "[Backstory (Litopys): the earlier story this chat continues, from the chat " + quote(title) + ". " + (continues || CONTINUES) + "]";
  const solo = voices instanceof Set && voices.size === 1;
  const factLine = (f) => factLineOf(f, solo, groups);
  const facts = [];
  const story = [];
  const turns = [];
  const render = () => {
    const out = [header];
    if (turns.length) out.push("Turning points:", ...turns.map((r) => turnLine(r, here, "", voices)));
    if (story.length) out.push("The story so far:", ...story.slice().sort((x, y) => ranges.get(x.id).fromIdx - ranges.get(y.id).fromIdx).map(itemLine));
    if (facts.length) out.push("Facts:", ...facts.map(factLine));
    return out.join("\n");
  };
  const tryAdd = (list, item) => {
    list.push(item);
    if (estimateTokens(render()) <= cap) return true;
    list.pop();
    return false;
  };
  for (const f of a) if (!tryAdd(facts, f)) break;
  // turning points (#288) ride in every later chat, near or far: newest first, at most half of this part's room, and TURNS_SHOWN across the chain
  const mine = turnsFor(pst.turns, knowers).sort((x, y) => (Number(y.t.at) || 0) - (Number(x.t.at) || 0));
  const half = (list) => estimateTokens([header, "Turning points:", ...list.map((r) => turnLine(r, here, "", voices))].join("\n")) <= cap / 2;
  for (const r of mine) {
    if (r.undone ? turns.filter((x) => x.undone).length >= 2 : bank.left <= 0) continue;
    if (!half([...turns, r]) || !tryAdd(turns, r)) break;
    if (!r.undone) bank.left--;
  }
  if (last) tryAdd(story, last);
  for (const f of c) if (!tryAdd(facts, f)) break;
  for (const x of older) if (!tryAdd(story, x)) break;
  if (!facts.length && !story.length && !turns.length) return null;
  for (const f of facts) usedFacts.add(factKey(f));
  const text = render();
  return { text, tokens: estimateTokens(text), from, facts: facts.length, chapters: story.length, turns: turns.length };
}

// ---------- turning points (#288) ----------
// Events the story turns on (a betrayal, a death, a vow broken, a secret out). Not facts: their own list `turns` in the chat's record, so fact
// ranking, merging and compression never touch them. Kept almost word for word, with how the people they touched feel about each
// (`stances`: name -> one line), and carried into every later chat of the chain, near or far. A later event may undo an earlier one
// (`overriddenBy`; the earlier stays, marked) or change a stance. No model call of its own: the chapter worker reports them.

/** " [Bram: forgave Ada; Ada: ashamed]" for a turning point's stances; only the names in `only` when given. */
function stanceTail(t, only) {
  const rows = Object.entries(isObj(t && t.stances) ? t.stances : {}).filter(([n, l]) => str(l) && (!only || only.has(str(n).toLowerCase())));
  return rows.length ? " [" + rows.map(([n, l]) => n + ": " + cut(str(l), STANCE_CHARS)).join("; ") + "]" : "";
}

/** The Dashboard's strength-3 "said" lines of the scene's messages ("the story will hinge on it"): candidates the worker may turn into a turning point. */
export function sceneHinges(dash, line, scene) {
  if (!dash || !isObj(dash.said) || !scene) return [];
  const keys = new Set();
  for (let i = scene.fromIdx; i <= scene.toIdx && i < line.length; i++) {
    const m = line[i];
    if (m) keys.add(m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0));
  }
  const out = [];
  for (const [who, list] of Object.entries(dash.said)) {
    for (const s of arr(list)) if (isObj(s) && s.hinge === true && s.kind !== "lie" && keys.has(s.src) && str(s.text)) out.push({ who, text: cut(str(s.text), 240) });
  }
  return out.slice(0, 3);
}

/** A map name -> line from the worker's list ([{who, line}]) or a map, names through `canon`, at most STANCES_MAX. */
export function cleanStances(raw, canon) {
  const nm = typeof canon === "function" ? canon : (n) => str(n);
  const rows = Array.isArray(raw) ? raw.filter(isObj).map((x) => [x.who || x.name || x.character, x.line || x.text || x.stance]) : isObj(raw) ? Object.entries(raw) : [];
  const out = {};
  for (const [who, line] of rows) {
    const name = cut(nm(str(who)), 60);
    const l = cutAtSentence(str(line).replace(/\s+/g, " ").trim(), STANCE_CHARS);
    if (!name || !l || Object.keys(out).some((k) => k.toLowerCase() === name.toLowerCase())) continue;
    out[name] = l;
    if (Object.keys(out).length >= STANCES_MAX) break;
  }
  return out;
}

/**
 * A turning point that retells a lie told in front of others in the scene (#184 P4) is not true: the listeners believe it (their own
 * replies read it as plain), everyone else is told it is untrue. `lies` = sceneLies of the scene. {} when it does not say what a lie said.
 */
function untrueOf(text, lies, nm) {
  const hit = arr(lies).find((l) => saysHeld(text, l.text));
  if (!hit) return {};
  return { untrue: true, liar: nm(str(hit.liar)), believers: dedupeNames(arr(hit.to).map(str).filter(Boolean).map(nm)) };
}

/** Take a turning point out of the list; whatever it undid is active again. */
function dropTurn(st, id) {
  st.turns = arr(st.turns).filter((t) => t.id !== id);
  for (const t of st.turns) {
    if (t.overriddenBy === id) {
      delete t.overriddenBy;
      delete t.overriddenAt;
    }
    if (t.overrides === id) delete t.overrides;
    if (arr(t.pending).length) t.pending = t.pending.filter((x) => x.by !== id);
  }
}

/** The list stays at TURNS_KEEP: the oldest undone ones go first. */
function trimTurns(st) {
  while (st.turns.length > TURNS_KEEP) {
    const gone = st.turns.find((t) => t.overriddenBy && t.edited !== true);
    if (!gone) break;
    dropTurn(st, gone.id);
  }
}

/** A turning point of a scene, at most one a scene, and the stance changes. Returns the turning point added, if any. */
export function applyTurns(st, { scene, chapterId, chapterText, ops, now, canon, witnesses, replaces, mark, lies }) {
  st.turns = arr(st.turns);
  st.counters.turn = Number(st.counters.turn) || 0;
  const nm = typeof canon === "function" ? canon : (n) => str(n);
  // a chapter written again makes its own turning point again; the reader's and the edited ones stay
  if (replaces) for (const t of st.turns.filter((x) => x.chapterId === chapterId && x.origin !== "user" && x.edited !== true && !arr(x.pending).length)) dropTurn(st, t.id);
  const list = arr(ops).filter(isObj);
  const opOf = (o) => (str(o.op).toLowerCase() === "stance" ? "stance" : "add");
  let added = null;
  const addOp = list.find((o) => opOf(o) === "add");
  let text = addOp ? cutAtSentence(str(addOp.text).replace(/\s+/g, " ").trim(), TURN_CHARS) : "";
  // a scene the reader marked always proposes one: when the model gave none, the chapter's own words stand in
  if (!text && mark) text = cutAtSentence(str(chapterText).replace(/\s+/g, " ").trim(), TURN_CHARS);
  const live = st.turns.filter((t) => !t.overriddenBy);
  if (text && !live.some((t) => sameFact(t.text, text))) {
    const people = dedupeNames(arr(witnesses).map(str).filter(Boolean).map(nm));
    const target = addOp && str(addOp.undoes) ? live.find((t) => t.id === str(addOp.undoes)) : null;
    const turn = {
      id: "t" + ++st.counters.turn,
      text,
      chapterId,
      cast: people,
      knownBy: people.length ? people : "all",
      stances: addOp ? cleanStances(addOp.stances, nm) : {},
      origin: mark ? "mark" : "chapter",
      ...untrueOf(text, lies, nm),
      ...(target ? { overrides: target.id } : {}),
      at: now,
      updatedAt: now,
    };
    st.turns.push(turn);
    added = turn;
    if (target) {
      // against what the user wrote or edited it waits for a yes (the Turning points list shows the reason)
      if (target.edited === true || target.origin === "user") {
        if (!arr(target.pending).some((x) => x.kind === "override" && x.by === turn.id)) target.pending = [...arr(target.pending), { kind: "override", by: turn.id, reason: "later events undid it", at: now }];
      } else {
        target.overriddenBy = turn.id;
        target.overriddenAt = now;
      }
    }
    addActivity(st, "worker", "turn.add", "Marked a turning point: " + quote(text), [turn.id], now, { text });
    trimTurns(st);
  }
  for (const op of list.filter((o) => opOf(o) === "stance").slice(0, 3)) {
    const t = st.turns.find((x) => x.id === str(op.id) && !x.overriddenBy);
    const who = nm(str(op.who || op.name));
    const lineText = cutAtSentence(str(op.line || op.text).replace(/\s+/g, " ").trim(), STANCE_CHARS);
    if (!t || !who || !lineText) continue;
    if (t.edited === true || t.origin === "user") {
      if (!arr(t.pending).some((x) => x.kind === "stance" && sameName(x.who, who) && x.line === lineText)) t.pending = [...arr(t.pending), { kind: "stance", who, line: lineText, reason: "a character's feeling changed", at: now }];
      continue;
    }
    t.stances = isObj(t.stances) ? t.stances : {};
    const had = Object.keys(t.stances).find((k) => sameName(k, who));
    if (had) delete t.stances[had];
    t.stances[who] = lineText;
    t.updatedAt = now;
    addActivity(st, "worker", "turn.stance", who + " now: " + quote(lineText), [t.id], now, { who, line: lineText });
  }
  return added;
}

/** Is this record's item (fact, turning point) known to these knowers? "all", or a listed name (or a group token) among them. */
function knownTo(item, knowers) {
  return item.knownBy === "all" || (Array.isArray(item.knownBy) && item.knownBy.some((k) => knowers.has(str(k).toLowerCase())));
}

/** The turning points of one chat as seen by `knowers`: [{ t, undone }], `undone` = the later turning point that undid it when they know of that one too. */
function turnsFor(turns, knowers) {
  const list = arr(turns).filter((t) => isObj(t) && str(t.text));
  const byId = new Map(list.map((t) => [t.id, t]));
  const out = [];
  for (const t of list) {
    if (!knownTo(t, knowers)) continue;
    const by = t.overriddenBy ? byId.get(t.overriddenBy) : null;
    out.push({ t, undone: by && knownTo(by, knowers) ? by : null });
  }
  return out;
}

/** One line of the prompt: the event, what undid it (near tier only), and how the people who are here feel about it. */
function turnLine({ t, undone }, here, tag, voices) {
  return "- " + (tag ? "(" + tag + ") " : "") + str(t.text) + untrueTail(t, voices) + (undone ? " (later undone: " + cut(str(undone.text), 90) + ")" : "") + stanceTail(t, here);
}

/** " (untrue: Bram believes it, told by Ada)" for a turning point built on a lie, except in the reply of one who believes it (#184 P4). */
function untrueTail(t, voices) {
  if (!t || t.untrue !== true) return "";
  const bel = arr(t.believers).map((b) => str(b).toLowerCase()).filter(Boolean);
  if (voices instanceof Set && voices.size === 1 && bel.includes([...voices][0])) return "";
  const who = arr(t.believers).map(str).filter(Boolean);
  return " (untrue" + (who.length ? ": " + who.join(", ") + (who.length === 1 ? " believes" : " believe") + " it" : "") + (str(t.liar) ? ", told by " + str(t.liar) : "") + ")";
}

// ---------- the far tier of a long chain (#288) ----------
// A chat is read in full for its three nearest earlier chats (backstoryPart). The older ones of the chain go into one condensed part: the turning
// points, the pinned and key facts, and one line per arc (chapter, when no arc holds it). No model call: the words are the ones the record
// already has. Each chat is read as a small digest kept beside the record and made again only when that chat's record is saved.
const FAR_V = 1;
/** The far part's share of the backstory budget; what it leaves unused goes to the near chats. */
export const FAR_SHARE_PCT = 18;
export const FAR_SHARE_MIN = 5;
export const FAR_SHARE_MAX = 40;
export const FAR_SHARE = FAR_SHARE_PCT / 100;
const FAR_LINE_CHARS = 240;
/** Turning points the far part may carry: two thirds of `turnsShown`; the near chats keep the rest. */
const farTurnsMax = (shown) => Math.max(1, Math.floor((shown * 2) / 3));

/** The digest of one finished chat: what the far part may use, whole (it is filtered by who is speaking when it is read). */
export function farDigest(fsx, chatId) {
  const cached = readJson(fsx, FAR_DIR + chatId + ".json", null);
  if (isObj(cached) && cached.v === FAR_V) return cached;
  const st = loadChatFile(fsx, chatId);
  if (!st) return null;
  const chapters = st.chapters.filter((ch) => usable(ch) && str(ch.text) && ch.stale !== true);
  const pos = new Map(chapters.map((ch, i) => [ch.id, i]));
  const arcs = freshArcs(st).filter((a) => arr(a.chapterIds).every((id) => pos.has(id)));
  const held = new Set(arcs.flatMap((a) => a.chapterIds));
  const castOf = (members) => {
    const casts = members.map((m) => arr(m.cast).map(str).filter(Boolean));
    return casts.every((c) => c.length) ? [...new Set(casts.flat())] : [];
  };
  const units = [
    ...arcs.map((a) => {
      const members = a.chapterIds.map((id) => chapters[pos.get(id)]);
      return { at: Math.min(...a.chapterIds.map((id) => pos.get(id))), text: cutAtSentence(str(a.text).replace(/\s+/g, " ").trim(), FAR_LINE_CHARS), cast: castOf(members) };
    }),
    ...chapters
      .filter((ch) => !held.has(ch.id))
      .map((ch) => ({ at: pos.get(ch.id), text: cutAtSentence((str(ch.label) ? str(ch.label) + ": " : "") + str(ch.text).replace(/\s+/g, " ").trim(), FAR_LINE_CHARS), cast: arr(ch.cast).map(str).filter(Boolean) })),
  ]
    .filter((u) => u.text)
    .sort((x, y) => x.at - y.at);
  const facts = st.facts
    .filter((f) => isObj(f) && f.status === "active" && str(f.text) && f.quiet !== true && (f.pinned === true || f.weight === "key"))
    .sort((x, y) => (Number(y.updatedAt) || 0) - (Number(x.updatedAt) || 0))
    .slice(0, 30)
    .map((f) => ({ text: str(f.text), subject: str(f.subject), knownBy: f.knownBy, type: f.type, pinned: f.pinned === true, weight: f.weight, ...(f.type === "belief" ? { holder: f.holder, prov: f.prov } : {}) }));
  const turns = arr(st.turns).filter((t) => isObj(t) && str(t.text)).map((t) => ({ id: t.id, text: t.text, knownBy: t.knownBy, stances: t.stances, ...(t.overriddenBy ? { overriddenBy: t.overriddenBy } : {}), at: t.at }));
  const digest = { v: FAR_V, chatId, rev: st.rev, units, facts, turns };
  try {
    fsx.write(FAR_DIR + chatId + ".json", JSON.stringify(digest));
  } catch {}
  return digest;
}

/**
 * The far part of a backstory, within `cap` tokens, or null. `farChain` = the chats past the near ones, nearest first; `total` = the
 * chain's length (the oldest chat is "chat 1"). Fill order: turning points, pinned and key facts, then arc lines newest chat first, so
 * the oldest chats are cut first and the turning points last. The speaker filter is the near part's (`knownBy`, `cast`).
 */
function farPart({ fsx, farChain, firstIdx, total, here, knowers, groups, voices, cap, usedFacts, bank }) {
  if (cap <= 0 || !farChain.length) return null;
  const digests = farChain.map((id, i) => ({ id, n: total - (firstIdx + i), d: farDigest(fsx, id) })).filter((x) => x.d);
  if (!digests.length) return null;
  const subj = (f) => str(f.subject).toLowerCase();
  const nums = digests.map((x) => x.n);
  const hi = Math.max(...nums);
  const lo = Math.min(...nums);
  const header = "[Backstory (Litopys), far: " + (hi === lo ? "chat " + hi : "chats " + lo + "-" + hi) + " of this story, condensed. Older than the parts below, the same canon: it really happened to the characters, so let it show naturally and do not retell it unprompted.]";
  const turns = [];
  const facts = [];
  const units = [];
  const render = () => {
    const out = [header];
    if (turns.length) out.push("Turning points:", ...turns.slice().sort((x, y) => x.n - y.n || (Number(x.t.at) || 0) - (Number(y.t.at) || 0)).map((x) => turnLine(x.row, here, "chat " + x.n, voices)));
    if (facts.length) out.push("Facts:", ...facts.map((f) => factLineOf(f, voices instanceof Set && voices.size === 1, groups)));
    if (units.length) {
      const byChat = new Map();
      for (const u of units) byChat.set(u.n, [...(byChat.get(u.n) || []), u]);
      out.push("The story so far:");
      for (const n of [...byChat.keys()].sort((a, b) => a - b)) out.push("Chat " + n + ":", ...byChat.get(n).sort((a, b) => a.at - b.at).map((u) => "- " + u.text));
    }
    return out.join("\n");
  };
  const tryAdd = (list, item) => {
    list.push(item);
    if (estimateTokens(render()) <= cap) return true;
    list.pop();
    return false;
  };
  let turnsAdded = 0;
  for (const x of digests) {
    for (const row of turnsFor(x.d.turns, knowers).filter((r) => !r.undone)) {
      if (bank.left <= 0 || turnsAdded >= bank.farMax) break;
      if (!tryAdd(turns, { n: x.n, t: row.t, row })) break;
      bank.left--;
      turnsAdded++;
    }
  }
  for (const x of digests) {
    const mine = arr(x.d.facts).filter((f) => knownTo(f, knowers) && !usedFacts.has(str(f.text).trim().toLowerCase()) && (f.weight === "key" || (f.pinned && (subj(f) === "world" || here.has(subj(f))))));
    for (const f of mine) if (!tryAdd(facts, f)) break;
  }
  for (const x of digests) {
    for (const u of arr(x.d.units).slice().reverse()) {
      const seen = !arr(u.cast).length || !(voices instanceof Set) || !voices.size || arr(u.cast).some((c) => voices.has(str(c).toLowerCase()));
      if (!seen) continue;
      if (!tryAdd(units, { n: x.n, at: u.at, text: u.text })) break;
    }
  }
  if (!turns.length && !facts.length && !units.length) return null;
  for (const f of facts) usedFacts.add(str(f.text).trim().toLowerCase());
  const text = render();
  return { text, tokens: estimateTokens(text), from: digests.map((x) => x.id), chats: digests.length, turns: turns.length, facts: facts.length, units: units.length, first: lo, last: hi };
}

// ---------- word-for-word memories of earlier chats of the chain (#184 step 8, #264) ----------
// A chapter is a retelling, so a small detail (a cloak's colour, an exact promise) can be gone from the record. This part
// finds the ORIGINAL passages of the earlier chats of the chat's chain (the whole chain, not the backstory's three) that
// share rare words with what is being said now, and puts one or two of them in the prompt, labelled as older than the facts.
// Words only: a chunk is let in by rare shared words (vectors may reorder it later, not admit it). Off by default.
const RECALL_DIR = "litopys/recall/";
// v3 (#539): the index keeps where each passage lies (its first and last message, the pieces of a long message, a hash of
// its text), not the text; a picked passage is read from the chat itself, so a reply reads only the part it lies in. v2
// kept a copy of every passage in `<id>.t.json`; such an index still answers until the tick rebuilds it.
const RECALL_V = 3;
/** The rarest words are the ones that find a passage: a stem in at most this many chunks of its chat is indexed. */
const RECALL_RARE_DF = 6;
const RECALL_CHAIN_MAX = 40;
/** About 8 MB of text in passages of RECALL_CHUNK_CHARS; a longer chat gets bigger passages, up to RECALL_CHUNK_CHARS_MAX. */
const RECALL_CHUNKS_MAX = 12000;
const RECALL_CHUNK_CHARS = 700;
const RECALL_CHUNK_CHARS_MAX = 2000;
/** One index file stays well below the engine's 4 MB plugin write limit. */
const RECALL_FILE_MAX = 3500000;
const RECALL_EXCERPTS = 2;
const RECALL_PICKED = 4;
export const VERBATIM_BUDGET = 400;
export const MEANING_Z = 4;
export const MEANING_Z_MIN = 2;
export const MEANING_Z_MAX = 8;
/** Door B reads the vectors of this many of the nearest earlier chats only (each reply reads their files). */
const MEANING_CHATS = 12;
/** Door B opens at most this many chapters a reply. */
const MEANING_CHAPTERS = 2;
export const VERBATIM_MIN = 150;
export const VERBATIM_MAX = 1200;
/** The newest messages a find looks at: the reply that is being answered and the two before. */
const RECALL_SCAN_MESSAGES = 3;

const recallStem = (t) => wordStemM3b(t);
export const recallStemsOf = (text) => [...new Set(wordTokensM3b(text).map(recallStem).filter((s) => s.length >= 4))];

/** Every earlier chat of the chat's chain, nearest first, cycle-safe (the links file allows one predecessor a chat). */
export function recallChain(fsx, chatId, links = loadLinks(fsx)) {
  const out = [];
  const seen = new Set([chatId]);
  for (let cur = links[chatId] ? links[chatId].from : null; cur && !seen.has(cur) && out.length < RECALL_CHAIN_MAX; cur = links[cur] ? links[cur].from : null) {
    seen.add(cur);
    out.push(cur);
  }
  return out;
}

/** A message as one line of a passage: "Name: text", spaces folded. */
function recallLine(m) {
  const text = str(m && m.text).replace(/\s+/g, " ").trim();
  if (!text) return "";
  const name = str(m.name) || (m.role === "user" ? "You" : "");
  return name ? name + ": " + text : text;
}

/** A long line cut at sentence ends into pieces of at most `size` characters. */
function recallPieces(line, size) {
  if (line.length <= size) return [line];
  const out = [];
  let rest = line;
  while (rest.length > size) {
    const head = rest.slice(0, size);
    const at = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "), head.lastIndexOf("… "));
    const end = at > size * 0.4 ? at + 1 : size;
    out.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * The passages of one chat: its active line cut into chunks of about RECALL_CHUNK_CHARS characters, never across a chapter
 * (a chunk carries the `cast` of its chapter, so the speaker filter of the story applies to it) and never across a closed
 * part of the chat (so reading one back reads one part), and the index of the rare stems. A chunk says where it lies: its
 * first and last message (`a`, `b`), the first piece of `a` when it starts inside a long message (`o`), the end piece of `b`
 * when it stops inside one (`e`), and the hash of its text (`h`), which tells a reader that the messages changed since.
 * A chat too long for RECALL_CHUNKS_MAX chunks gets bigger chunks (`z`, the size the pieces were cut at). Pure: `st` is the
 * chat's Litopys record or null.
 */
export function recallBuild(msgs, st) {
  const line = activeLine(msgs);
  const chapAt = new Array(line.length).fill(null);
  for (const ch of arr(st && st.chapters)) {
    if (!isObj(ch) || ch.stale) continue;
    const r = rangeOf(ch, line);
    if (r.orphan) continue;
    for (let i = r.fromIdx; i <= r.toIdx && i < line.length; i++) chapAt[i] = ch;
  }
  const lines = line.map(recallLine);
  const total = lines.reduce((n, l) => n + l.length, 0);
  let size = clamp(Math.ceil(total / (RECALL_CHUNKS_MAX - 100)), RECALL_CHUNK_CHARS, RECALL_CHUNK_CHARS_MAX);
  // a message longer than a chunk leaves a short one behind it, so the count is known only after the cut: cut again bigger
  let chunks = recallCut(line, lines, chapAt, size);
  while (chunks.length > RECALL_CHUNKS_MAX && size < RECALL_CHUNK_CHARS_MAX) {
    size = Math.min(RECALL_CHUNK_CHARS_MAX, Math.ceil(size * 1.4));
    chunks = recallCut(line, lines, chapAt, size);
  }
  const capped = chunks.slice(0, RECALL_CHUNKS_MAX);
  const df = new Map();
  const where = new Map();
  capped.forEach((c, idx) => {
    for (const s of recallStemsOf(c.t)) {
      df.set(s, (df.get(s) || 0) + 1);
      if (!where.has(s)) where.set(s, []);
      where.get(s).push(idx);
    }
  });
  const p = {};
  // rare means rare in this chat: a word in a tenth of the chunks (at most RECALL_RARE_DF of them) is not a detail
  const rareMax = clamp(Math.floor(capped.length * 0.1), 1, RECALL_RARE_DF);
  for (const [s, n] of df) if (n <= rareMax) p[s] = where.get(s);
  return { chunks: capped, p, z: size, ...(chunks.length > capped.length ? { cut: chunks.length - capped.length } : {}) };
}

/** The line cut into chunks of at most `size` characters (see recallBuild). */
function recallCut(line, lines, chapAt, size) {
  const chunks = [];
  let buf = [];
  let bufLen = 0;
  let bufFrom = null;
  let bufTo = null;
  let bufCh = null;
  let bufPart = 0;
  let bufO = 0;
  let bufE = 0;
  let bufEAll = 0;
  const flush = () => {
    if (buf.length) {
      const t = buf.join("\n");
      const cast = arr(bufCh && bufCh.cast).map(str).filter(Boolean);
      chunks.push({
        t,
        a: str(bufFrom),
        b: str(bufTo),
        ...(bufO ? { o: bufO } : {}),
        ...(bufE < bufEAll ? { e: bufE } : {}),
        h: fnv1a(t),
        ...(cast.length ? { c: cast } : {}),
        ...(bufCh && str(bufCh.id) ? { k: str(bufCh.id) } : {}),
      });
    }
    buf = [];
    bufLen = 0;
    bufFrom = null;
    bufTo = null;
    bufCh = null;
  };
  for (let i = 0; i < line.length; i++) {
    if (!lines[i]) continue;
    const o = chatOrigin(line[i]);
    const part = o ? o.n : 0;
    if (buf.length && (chapAt[i] !== bufCh || part !== bufPart)) flush();
    const pieces = recallPieces(lines[i], size);
    pieces.forEach((piece, k) => {
      if (buf.length && bufLen + piece.length + 1 > size) flush();
      if (!buf.length) {
        bufFrom = line[i].id;
        bufCh = chapAt[i];
        bufPart = part;
        bufO = k;
      }
      buf.push(piece);
      bufLen += piece.length + 1;
      bufTo = line[i].id;
      bufE = k + 1;
      bufEAll = pieces.length;
    });
  }
  flush();
  return chunks;
}

/**
 * What tells the tick that a chat's text changed behind its index: the closed parts with their revs, and the size of the
 * live tail (from fs.stat, else from the meta). An edit of an old part changes its rev; a new message changes the tail.
 */
function recallSigOf(fsx, chatId, meta) {
  const parts = chatPartsOf(meta)
    .map((p) => p.n + ":" + p.rev)
    .join(",");
  let size = "";
  try {
    const s = typeof fsx.stat === "function" ? fsx.stat(chatTailPath(chatId)) : null;
    if (s && Number.isFinite(s.size)) size = String(s.size);
  } catch {}
  if (!size && isObj(meta) && isObj(meta.transcript) && Number.isInteger(meta.transcript.tailSize)) size = String(meta.transcript.tailSize);
  return parts + "|" + size;
}

/**
 * Writes a chat's index, no text: `<id>.json` the postings (read by every reply of a chat that continues it), `<id>.q.json`
 * where each passage lies (read only when a passage of the chat is picked or door B opens one of its chapters). The second
 * file is written first and carries the head's `built`, so a reader that comes in between sees a pair that does not match
 * and uses neither. False when one does not fit a file.
 */
function recallSave(fsx, chatId, title, rev, sig, built) {
  const at = Date.now();
  const q = JSON.stringify({ v: RECALL_V, built: at, q: built.chunks.map(({ t, ...rest }) => rest) });
  const head = JSON.stringify({ v: RECALL_V, rev, sig, built: at, n: built.chunks.length, z: built.z, title: cut(str(title), 80), ...(built.cut ? { cut: built.cut } : {}), p: built.p });
  if (head.length > RECALL_FILE_MAX || q.length > RECALL_FILE_MAX) return false;
  fsx.write(RECALL_DIR + chatId + ".q.json", q);
  fsx.write(RECALL_DIR + chatId + ".json", head);
  // the vectors of passages that are gone (the chat was edited, or cut anew) are dropped
  try {
    const have = loadRecallVectors(fsx, chatId);
    const keep = new Set(built.chunks.map((c) => c.h));
    if (Object.keys(have).some((h) => !keep.has(h))) saveRecallVectors(fsx, chatId, Object.fromEntries(Object.entries(have).filter(([h]) => keep.has(h))));
  } catch {}
  // the text copy of a v2 index is not needed any more
  try {
    fsx.remove(RECALL_DIR + chatId + ".t.json");
  } catch {}
  return true;
}

/** Builds and keeps the index of one chat. null when the chat is gone, empty or too big for a file. */
export function recallIndexChat(fsx, chatId) {
  const rc = readChat(fsx, chatId);
  if (!rc) return null;
  const st = loadChatFile(fsx, chatId);
  const sig = recallSigOf(fsx, chatId, rc.meta);
  const rev = st && Number.isFinite(st.rev) ? st.rev : 0;
  const mark = RECALL_DIR + chatId + ".none.json";
  // the marker goes down before the work: a chat so long that its build runs out of the call's time is not tried again on
  // every tick (it stays as for a chat with nothing to index until its record or text changes)
  fsx.write(mark, JSON.stringify({ v: RECALL_V, rev, sig, trying: true }));
  const built = recallBuild(rc.msgs, st);
  const title = str(rc.meta && rc.meta.title);
  if (!built.chunks.length || !recallSave(fsx, chatId, title, rev, sig, built)) {
    // nothing to index (empty, or too big for a file): remembered for this revision and text so the tick and the replies do not try again
    try {
      fsx.write(mark, JSON.stringify({ v: RECALL_V, rev, sig }));
    } catch {}
    return null;
  }
  try {
    fsx.remove(mark);
  } catch {}
  return readJson(fsx, RECALL_DIR + chatId + ".json", null);
}

/** An index a reply can use: v3, or a v2 one with its text file (until the tick rebuilds it). */
const recallUsable = (have) => isObj(have) && isObj(have.p) && (have.v === RECALL_V || have.v === 2);

/** The index of a chat, built on first use. A finished chat is not read again until the tick sees its record or text change. */
function recallIndexOf(fsx, chatId) {
  const have = readJson(fsx, RECALL_DIR + chatId + ".json", null);
  if (recallUsable(have)) return have;
  if (recallMissed(fsx, chatId)) return null;
  return recallIndexChat(fsx, chatId);
}

/**
 * A chat with nothing to index (empty, or too big for a file) is not tried again on every tick: a marker file says so for
 * the rev and the text. A marker of an older version is tried again once (v3 fits chats v2 had to give up on).
 */
function recallMissed(fsx, chatId, meta) {
  const mark = readJson(fsx, RECALL_DIR + chatId + ".none.json", null);
  if (!isObj(mark) || mark.v !== RECALL_V) return false;
  const st = loadChatFile(fsx, chatId);
  if (mark.rev !== (st && Number.isFinite(st.rev) ? st.rev : 0)) return false;
  const m = meta === undefined ? readJson(fsx, "chats/" + chatId + ".meta.json", null) : meta;
  return mark.sig === recallSigOf(fsx, chatId, m);
}

/**
 * The tick keeps the indexes of the chats other chats continue: one chat a tick, rebuilt when its Litopys record has a new
 * revision (a rebuild, an edit), when its text changed (a part's rev, the tail's size), or when the index is of an older
 * version. Chats that no chat continues are never indexed.
 */
export function recallRefresh(fsx) {
  const links = loadLinks(fsx);
  const sources = [...new Set(Object.values(links).map((l) => str(l && l.from)).filter(Boolean))];
  for (const id of sources) {
    const meta = readJson(fsx, "chats/" + id + ".meta.json", null);
    if (!isObj(meta)) continue;
    const have = readJson(fsx, RECALL_DIR + id + ".json", null);
    const st = loadChatFile(fsx, id);
    const rev = st && Number.isFinite(st.rev) ? st.rev : 0;
    // no index yet (a link made before the setting was on, or before 4.100.0): made here, one chat a tick
    if (isObj(have) && have.v === RECALL_V && have.rev === rev && have.sig === recallSigOf(fsx, id, meta)) continue;
    if (!(isObj(have) && have.v === RECALL_V) && recallMissed(fsx, id, meta)) continue;
    recallIndexChat(fsx, id);
    return id;
  }
  return null;
}

/**
 * The passages of one indexed chat: `at(i)` the light fields of passage i (first and last message, cast, chapter), `text(i)`
 * the same with its text `t`, or null when its messages are gone or changed since the index was made (the hash no longer
 * matches: such a passage is left out, never shown changed). A v3 index reads the text from the chat through the chat store,
 * so a passage of an old part reads that part only, and a short chat its one file; a v2 index reads its text file once.
 */
export function recallPassages(fsx, chatId, index) {
  if (index.v !== RECALL_V) {
    let chunks = null;
    const all = () => chunks || (chunks = arr((readJson(fsx, RECALL_DIR + chatId + ".t.json", null) || {}).chunks));
    const at = (i) => (isObj(all()[i]) ? all()[i] : null);
    return { count: () => all().length, at, text: (i) => (at(i) && str(at(i).t) ? at(i) : null) };
  }
  let q = null;
  const list = () => {
    if (q) return q;
    const f = readJson(fsx, RECALL_DIR + chatId + ".q.json", null);
    q = isObj(f) && f.v === RECALL_V && f.built === index.built ? arr(f.q) : [];
    return q;
  };
  const z = clamp(intOf(index.z, RECALL_CHUNK_CHARS), RECALL_CHUNK_CHARS, RECALL_CHUNK_CHARS_MAX);
  let line = null;
  let place = null;
  const at = (i) => (isObj(list()[i]) ? list()[i] : null);
  const text = (i) => {
    const c = at(i);
    if (!c) return null;
    if (!line) {
      const rc = readChat(fsx, chatId);
      line = rc ? activeLine(rc.msgs) : [];
      place = new Map();
      line.forEach((m, j) => place.set(str(m.id), j));
    }
    const from = place.get(str(c.a));
    const to = place.get(str(c.b));
    if (from === undefined || to === undefined || to < from) return null;
    const pieces = [];
    for (let j = from; j <= to; j++) {
      const l = recallLine(line[j]);
      if (!l) continue;
      const all = recallPieces(l, z);
      pieces.push(...all.slice(j === from ? intOf(c.o, 0) : 0, j === to && Number.isInteger(c.e) ? c.e : all.length));
    }
    const t = pieces.join("\n");
    return t && fnv1a(t) === c.h ? { ...c, t } : null;
  };
  return { count: () => list().length, at, text };
}

/** P(X >= k) for a Poisson count with mean `lambda`, summed from the head so a tiny tail does not vanish. */
function poissonTail(k, lambda) {
  let term = Math.exp(-lambda);
  for (let j = 1; j <= k; j++) term *= lambda / j; // P(X = k)
  let sum = 0;
  for (let j = k; j < k + 40; j++) {
    sum += term;
    term *= lambda / (j + 1);
  }
  return Math.min(1, sum);
}

/**
 * The chunks of one chat that share more of the scan's rare stems than chance explains. A random chunk holds each indexed
 * scan stem with probability df/n, so it shares about `lambda` = sum(df/n) of them; a chunk with `k` shared is admitted when
 * the chance that ANY of the n chunks gets k by luck (n times the Poisson tail) is below RECALL_CHANCE. That makes the rule
 * independent of how long the chat or the scan is: a long scan or a big chat asks for more, a planted detail needs two or three
 * words only. `sig` is the minus log of that chance, the order of the finds.
 */
const RECALL_CHANCE = 0.003;
export function recallCandidates(index, scanStems) {
  const n = Math.max(1, Number(index.n) || 1);
  const hit = new Map();
  let lambda = 0;
  for (const s of scanStems) {
    const list = index.p[s];
    if (!Array.isArray(list)) continue;
    lambda += list.length / n;
    for (const i of list) {
      const h = hit.get(i) || { n: 0, stems: [] };
      h.n += 1;
      h.stems.push(s);
      hit.set(i, h);
    }
  }
  const out = [];
  for (const [i, h] of hit) {
    if (h.n < 2) continue;
    const chance = n * poissonTail(h.n, lambda);
    if (chance <= RECALL_CHANCE) out.push({ i, n: h.n, stems: h.stems, w: Math.round(-Math.log(Math.max(chance, 1e-300)) * 10) / 10 });
  }
  return out;
}

/** The part of a passage around the first rare word the scan shares, at most `max` characters, cut at spaces. */
function recallExcerpt(text, stems, max) {
  if (text.length <= max) return text;
  const words = [...text.matchAll(/[\p{L}\p{N}']+/gu)];
  const hitWord = words.find((w) => stems.includes(recallStem(normTextM3b(w[0]).replace(/^'+|'+$/g, ""))));
  const at = hitWord ? hitWord.index : 0;
  let from = Math.max(0, at - Math.floor(max / 3));
  let to = Math.min(text.length, from + max);
  from = Math.max(0, to - max);
  const sp = text.indexOf(" ", from);
  if (from > 0 && sp >= 0 && sp < from + 40) from = sp + 1;
  const ep = text.lastIndexOf(" ", to);
  if (to < text.length && ep > from + max * 0.6) to = ep;
  return (from > 0 ? "… " : "") + text.slice(from, to).trim() + (to < text.length ? " …" : "");
}

/**
 * The word-for-word part of a reply: null when nothing in the earlier chats shares enough rare words with the scan, or the
 * chat continues nothing. `voices` (the speaking character's names, keyed like `key`) keeps out a passage of a chapter the
 * speaker did not witness. At most RECALL_EXCERPTS passages, together within `budget` tokens.
 */
// ---------- door B's order inside a chapter: a vector per passage (#539) ----------
// Door B opens an old chapter by meaning and the words pick the passage. When several passages of that chapter share a rare
// word with the scene, the one nearest to the scene by meaning is taken. Vectors are asked for only then, and only for the
// passages of that chapter (a few thousand tokens), never for a whole archived chat: one of 5000 messages has some 10000.
const RECALL_VECTOR_DIR = ".cache/litopys/recall-vectors/";
/** The embed request of a chat's passages: `litopys/embed-want/rv_<chatId>.json`; the engine's answer comes back under RECALL_KEY. */
const RECALL_WANT = "rv_";
const RECALL_KEY = "lit_rv_";
/** One request asks for at most this many passages (a long chapter's rest is asked for when it is opened again). */
const RECALL_VECTORS_ASK = 64;

/** The vectors of a chat's passages: `{ <passage hash>: { vector, m } }`, split past one file as a chat's chapter vectors are. */
export function loadRecallVectors(fsx, chatId) {
  return splitRead(fsx, RECALL_VECTOR_DIR, chatId, "") || {};
}
function saveRecallVectors(fsx, chatId, map) {
  splitWrite(fsx, RECALL_VECTOR_DIR, chatId, map, "", (e) => (isObj(e) && Array.isArray(e.vector) ? { ...e, vector: e.vector.map((n) => Math.round(n * 1e4) / 1e4) } : e));
}

/** Ask the tick for the vectors of these passages (by hash), unless the last embeddings call failed; one request a chat. */
function wantRecallVectors(fsx, chatId, hashes) {
  if (!hashes.length || !embedAllowed(fsx)) return;
  const rel = EMBED_WANT_DIR + RECALL_WANT + chatId + ".json";
  const w = readJson(fsx, rel, null);
  // a batch on its way is let be: what it lacks is asked for the next time the chapter is opened
  if (isObj(w) && w.more === true) return;
  fsx.write(rel, JSON.stringify({ more: true, at: 0, batch: null, hs: hashes.slice(0, RECALL_VECTORS_ASK), asked: Date.now() }));
}

/** The tick sends a request of passages to the engine: their texts, read from the chat as a reply reads them. */
function kickRecallWant(fsx, host, chatId) {
  const name = RECALL_WANT + chatId;
  if (typeof host.llm.embed !== "function") return endEmbedWant(fsx, name);
  const w = readJson(fsx, EMBED_WANT_DIR + name + ".json", null);
  const index = readJson(fsx, RECALL_DIR + chatId + ".json", null);
  if (!isObj(w) || !Array.isArray(w.hs) || !isObj(index) || index.v !== RECALL_V) return endEmbedWant(fsx, name);
  const ps = recallPassages(fsx, chatId, index);
  const byHash = new Map();
  for (let i = 0, n = ps.count(); i < n; i++) {
    const c = ps.at(i);
    if (c && !byHash.has(str(c.h))) byHash.set(str(c.h), i);
  }
  const batch = [];
  const texts = [];
  for (const h of w.hs.map(str)) {
    if (!byHash.has(h) || batch.includes(h)) continue;
    const c = ps.text(byHash.get(h));
    if (!c) continue;
    batch.push(h);
    texts.push(c.t);
  }
  if (!texts.length) return endEmbedWant(fsx, name);
  fsx.write(EMBED_WANT_DIR + name + ".json", JSON.stringify({ more: true, at: Date.now(), batch, hs: w.hs }));
  host.llm.embed(RECALL_KEY + chatId, { texts, kinds: texts.map(() => "document") });
}

/** The engine's vectors for a request of passages: kept by hash with their model; one batch ends the request. */
function finishRecallBatch(fsx, chatId, vectors, info) {
  const name = RECALL_WANT + chatId;
  const w = readJson(fsx, EMBED_WANT_DIR + name + ".json", null);
  if (!vectors) {
    setEmbedStatus(fsx, false);
    return endEmbedWant(fsx, name);
  }
  const batch = isObj(w) && Array.isArray(w.batch) ? w.batch.map(str) : [];
  const model = isObj(info) ? str(info.model) : "";
  const map = loadRecallVectors(fsx, chatId);
  let n = 0;
  batch.forEach((h, k) => {
    const v = Array.isArray(vectors) ? vectors[k] : null;
    if (!h || !Array.isArray(v) || !v.length) return;
    map[h] = { vector: v, ...(model ? { m: model } : {}) };
    n++;
  });
  if (n) saveRecallVectors(fsx, chatId, map);
  const first = Array.isArray(vectors) && Array.isArray(vectors[0]) ? vectors[0] : null;
  setEmbedStatus(fsx, n > 0, { model, via: isObj(info) ? str(info.via) : "", dim: first ? first.length : 0 });
  endEmbedWant(fsx, name);
}

/**
 * Door B (#264): the old chapters that lie unusually close, by meaning, to the scene. The pool is every chapter that has a vector of
 * this model in the nearest MEANING_CHATS earlier chats; a chapter is let in when its cosine is `zMin` deviations above the pool's
 * mean (relative to the pool, because models disagree on what "unrelated" scores), at most MEANING_CHAPTERS. A pool under
 * SEM_MIN_POOL, or equal cosines, opens nothing. Vectors of another model, or of a chapter text that was edited, are not used.
 * Returns [{ id: chat, near, chapterId, z }].
 */
export function meaningRegions({ fsx, chain, vec, model, zMin }) {
  if (!Array.isArray(vec) || !vec.length) return [];
  const pool = [];
  chain.slice(0, MEANING_CHATS).forEach((id, near) => {
    const st = loadChatFile(fsx, id);
    if (!st) return;
    const vectors = loadVectors(fsx, id);
    for (const ch of arr(st.chapters).filter(isObj)) {
      if (ch.stale || !str(ch.text)) continue;
      const v = vectorOf(vectors, ch.id, str(ch.text), model);
      const c = v ? cosine(v, vec) : null;
      if (c !== null) pool.push({ id, near, chapterId: str(ch.id), c });
    }
  });
  if (pool.length < SEM_MIN_POOL) return [];
  const mean = pool.reduce((t, x) => t + x.c, 0) / pool.length;
  const sd = Math.sqrt(pool.reduce((t, x) => t + (x.c - mean) * (x.c - mean), 0) / pool.length);
  if (!(sd > 1e-6)) return [];
  return pool
    .map((x) => ({ id: x.id, near: x.near, chapterId: x.chapterId, z: (x.c - mean) / sd }))
    .filter((x) => x.z >= zMin)
    .sort((a, b) => b.z - a.z)
    .slice(0, MEANING_CHAPTERS);
}

export function verbatimFor({ fsx, chatId, scanText, voices, key = (n) => str(n).toLowerCase(), budget, links, meaning }) {
  const chain = recallChain(fsx, chatId, links);
  if (!chain.length) return null;
  const scanStems = recallStemsOf(scanText);
  if (scanStems.length < 3) return null;
  const found = [];
  const indexes = new Map();
  chain.forEach((id, near) => {
    const index = recallIndexOf(fsx, id);
    if (!index) return;
    indexes.set(id, index);
    for (const c of recallCandidates(index, scanStems)) found.push({ id, near, title: index.title, ...c });
  });
  // the passages of a chat are read once a reply, and only those that are looked at
  const passages = new Map();
  const passagesOf = (id) => {
    if (!passages.has(id)) passages.set(id, recallPassages(fsx, id, indexes.get(id)));
    return passages.get(id);
  };
  const vectors = new Map();
  const recallVectorsOf = (id) => {
    if (!vectors.has(id)) vectors.set(id, loadRecallVectors(fsx, id));
    return vectors.get(id);
  };
  // door B: a chapter the scene's vector opened lends its passages that share a rare word with the scan. The words still decide
  // WHICH passage and that there is one: a chapter with no shared rare word brings nothing (vectors alone never let a passage in)
  if (isObj(meaning) && Array.isArray(meaning.vec)) {
    for (const r of meaningRegions({ fsx, chain, vec: meaning.vec, model: str(meaning.model), zMin: Number.isFinite(meaning.z) ? meaning.z : MEANING_Z })) {
      const index = indexes.get(r.id);
      if (!index) continue;
      const ps = passagesOf(r.id);
      const inChapter = [];
      const cands = [];
      for (let i = 0, n = ps.count(); i < n; i++) {
        const chunk = ps.at(i);
        if (!chunk || chunk.k !== r.chapterId) continue;
        inChapter.push(chunk);
        const stems = scanStems.filter((s) => Array.isArray(index.p[s]) && index.p[s].includes(i));
        if (stems.length) cands.push({ i, stems, h: str(chunk.h) });
      }
      if (!cands.length) continue;
      // several passages share a word: the one nearest to the scene by meaning, when all of them have a vector of the scene's
      // model (#539); else the first with the most shared words, and the chapter's passages are asked for their vectors
      let best = null;
      if (cands.length > 1) {
        const model = str(meaning.model);
        const rv = recallVectorsOf(r.id);
        const usable = (e) => isObj(e) && Array.isArray(e.vector) && (!model || !str(e.m) || e.m === model);
        const scored = cands.map((c) => ({ ...c, cos: usable(rv[c.h]) ? cosine(rv[c.h].vector, meaning.vec) : null }));
        if (scored.every((x) => x.cos !== null)) best = { ...scored.reduce((a, b) => (b.cos > a.cos ? b : a)), of: scored.length };
        else wantRecallVectors(fsx, r.id, inChapter.filter((c) => !usable(rv[str(c.h)])).map((c) => str(c.h)));
      }
      if (!best) best = cands.reduce((a, b) => (b.stems.length > a.stems.length ? b : a));
      if (!found.some((f) => f.id === r.id && f.i === best.i)) {
        found.push({ id: r.id, near: r.near, title: index.title, i: best.i, n: best.stems.length, stems: best.stems, w: 0, z: Math.round(r.z * 10) / 10, ...(best.of ? { cos: Math.round(best.cos * 100) / 100, of: best.of } : {}) });
      }
    }
  }
  if (!found.length) return null;
  // the best match first; a tie goes to the nearer chat and the later passage
  found.sort((a, b) => b.w - a.w || b.n - a.n || a.near - b.near || b.i - a.i);
  const head = "[Earlier in this story, word for word: passages of an earlier chat that share rare words with what is being said now. The facts and what has happened since are newer and win over them.]";
  const room = Math.max(60, clamp(intOf(budget, VERBATIM_BUDGET), VERBATIM_MIN, VERBATIM_MAX) - estimateTokens(head));
  const parts = [];
  const rows = [];
  let spent = 0;
  for (const f of found.slice(0, RECALL_PICKED)) {
    if (parts.length >= RECALL_EXCERPTS) break;
    const light = passagesOf(f.id).at(f.i);
    // who may hear it is known from the index: a passage the speaker did not witness is not read at all
    if (!light || !witnessed({ cast: light.c }, voices, key)) continue;
    const chunk = passagesOf(f.id).text(f.i);
    if (!chunk) continue;
    const label = 'From "' + (str(f.title) || f.id) + '":\n';
    const left = room - spent - estimateTokens(label);
    if (left < 40) break;
    const text = recallExcerpt(chunk.t, f.stems, Math.min(1400, left * 3));
    const part = label + text;
    const tokens = estimateTokens(part);
    if (tokens > room - spent) continue;
    parts.push(part);
    rows.push({ c: f.id, i: f.i, t: cut(str(f.title), 80), a: str(chunk.a), b: str(chunk.b), w: f.w, n: f.n, ...(f.z !== undefined ? { z: f.z } : {}), ...(f.of ? { cos: f.cos, of: f.of } : {}), x: recallExcerpt(chunk.t, f.stems, 240) });
    spent += tokens;
  }
  if (!parts.length) return null;
  const text = head + "\n" + parts.join("\n\n");
  return { text, tokens: estimateTokens(text), chunks: parts.length, chats: new Set(rows.map((r) => r.c)).size, rows };
}

/** The room of a passage of this chat (#694), header and all, in tokens, and the length its chunks are cut at. */
const OWN_PASSAGE_TOKENS = 200;
const OWN_CHUNK_CHARS = 420;
/** How many facts and scenes are looked at, and how many rare words a passage must share with what is said now. */
const OWN_FACTS = 10;
const OWN_SCENES = 4;
const OWN_WORDS = 3;
/**
 * #694: from a fact back to the words it was read from. `near` are the facts told before the cut, the best match first; the scenes
 * they come from are searched for the passage that shares the most rare words with `scanText`. Only those few scenes are read, so a
 * long chat costs no more than a short one. Rare: in at most three messages, or 4 of a hundred, of what lies before the cut. null when no
 * passage shares more of them than luck explains.
 */
export function ownPassageFor({ line, st, cut, near, scanText, voices, key = (n) => str(n).toLowerCase() }) {
  const before = line.slice(0, cut);
  const share = chatWordShare(before);
  const scan = recallStemsOf(scanText);
  if (!share || scan.length < OWN_WORDS) return null;
  const counted = Math.min(before.length, FREQ_WINDOW);
  const rare = new Set(scan.filter((w) => share(w) * counted <= Math.max(3, counted * 0.04)));
  if (rare.size < OWN_WORDS) return null;
  const at = new Map(before.map((m, i) => [m.id, i]));
  const chapters = new Map(arr(st.chapters).filter(isObj).map((ch) => [ch.id, ch]));
  const scenes = new Map();
  for (const f of near.slice(0, OWN_FACTS)) {
    const src = isObj(f.src) ? f.src : {};
    const ch = chapters.get(src.chapter);
    if (!ch || scenes.has(ch.id) || !witnessed(ch, voices, key)) continue;
    const r = rangeOf(ch, line);
    if (!r.orphan && r.toIdx < cut && at.has(ch.from)) scenes.set(ch.id, { ch, r });
    if (scenes.size >= OWN_SCENES) break;
  }
  const chunks = [];
  for (const { ch, r } of scenes.values()) {
    const part = before.slice(r.fromIdx, r.toIdx + 1);
    for (const chunk of recallCut(part, part.map(recallLine), part.map(() => ch), OWN_CHUNK_CHARS)) chunks.push({ ch, chunk });
  }
  // the same bar as for an earlier chat: more shared rare words than luck explains, whatever the length of the scan. How often a
  // chunk holds a word by luck is counted over the whole chat: the few scenes read here say nothing about that
  const messages = [...scenes.values()].reduce((sum, { r }) => sum + r.toIdx - r.fromIdx + 1, 0);
  const perChunk = Math.max(1, messages / Math.max(1, chunks.length));
  const lambda = [...rare].reduce((sum, w) => sum + Math.min(1, share(w) * perChunk), 0);
  let best = null;
  for (const c of chunks) {
    const stems = recallStemsOf(c.chunk.t).filter((w) => rare.has(w));
    if (stems.length < OWN_WORDS || (best && stems.length <= best.stems.length)) continue;
    if (chunks.length * poissonTail(stems.length, lambda) <= RECALL_CHANCE) best = { ...c, stems };
  }
  if (!best) return null;
  const text = "[Earlier in this story, word for word: a passage of this very chat" + (str(best.ch.label) ? ', from "' + str(best.ch.label) + '"' : "") + ", that shares rare words with what is being said now. What has happened since is newer and wins over it.]\n" + recallExcerpt(best.chunk.t, best.stems, Math.min(OWN_CHUNK_CHARS, 2 * (OWN_PASSAGE_TOKENS - 60)));
  const tokens = estimateTokens(text);
  return tokens > OWN_PASSAGE_TOKENS ? null : { text, tokens, a: str(best.chunk.a), b: str(best.chunk.b), n: best.stems.length };
}

// ---------- M4a: the user edits the record ----------
const FACT_TYPES = ["event", "trait", "change", "relation", "world", "plan", "belief"];
const FACT_WEIGHTS = ["everyday", "important", "key"];
const bad = (error) => ({ status: 400, json: { error } });
const quote = (s) => '"' + cut(str(s), 120) + '"';
const sameName = (a, b) => str(a).toLowerCase() === str(b).toLowerCase();

/** "all", or up to 16 names; null when the value is neither. A group may be typed as "group: Guild of Ravens": it is kept as its token. */
function knownByOf(v) {
  if (v === "all") return "all";
  if (!Array.isArray(v)) return null;
  const names = [];
  for (const x of v) {
    const typed = /^\s*group\s*:\s*(.+)$/i.exec(str(x));
    const n = typed ? groupToken(typed[1]) : cut(str(x), 80);
    if (n && !names.some((m) => sameName(m, n))) names.push(n);
  }
  return names.length ? names.slice(0, 16) : null;
}

/**
 * Load, change, save, answer the chat view. fn(st, line) returns nothing (save), an error
 * { status, json } (nothing saved) or one with save: true (saved, then the error is answered).
 * A save that lost a race to another writer is redone on a fresh read.
 */
export function mutateChat(fsx, chatId, fn) {
  if (!SAFE_ID.test(chatId)) return bad("bad chatId");
  const rc = readChat(fsx, chatId);
  if (!rc) return { status: 404, json: { error: "chat not found" } };
  const line = activeLine(rc.msgs);
  for (let attempt = 0; attempt < 3; attempt++) {
    const st = loadChatFile(fsx, chatId);
    if (!st) return { status: 404, json: { error: "no record for this chat yet" } };
    const res = fn(st, line);
    if (res && !res.save) return res;
    if (!saveChatFile(fsx, st)) continue;
    if (res) return { status: res.status, json: res.json };
    return { status: 200, json: chatView(fsx, chatId) };
  }
  return { status: 409, json: { error: "busy, try again" } };
}

function pinnedOf(st, subject) {
  return st.facts.filter((f) => f.status === "active" && f.pinned === true && sameName(f.subject, subject));
}

/** Pin within the per-subject limit; replace = a pinned fact of the same subject to unpin in the same write. */
function pinFact(st, fact, replaceId, limit, now) {
  if (fact.pinned === true) return null;
  if (replaceId) {
    const other = pinnedOf(st, fact.subject).find((f) => f.id === replaceId);
    if (other) {
      other.pinned = false;
      other.updatedAt = now;
    }
  }
  const pinned = pinnedOf(st, fact.subject);
  if (pinned.length >= limit) return { status: 409, json: { error: "pin limit", limit, subject: str(fact.subject), pinned } };
  fact.pinned = true;
  delete fact.quiet;
  fact.updatedAt = now;
  delete fact.pinProposed;
  // the worker's pending proposal to pin it is settled by the user's own pin
  for (const p of st.proposals) {
    if (p.status === "pending" && p.op === "pin" && arr(p.targets).includes(fact.id)) settle(p, "accepted", now);
  }
  return null;
}

function settle(p, status, now) {
  p.status = status;
  p.settledAt = now;
}

/** Pending proposals about a fact that is gone can no longer be accepted. */
function expireProposals(st, factId, now) {
  for (const p of st.proposals) {
    if (p.status === "pending" && arr(p.targets).includes(factId)) settle(p, "expired", now);
  }
}

/** POST /litopys/facts { chatId, op, id?, ... } */
/**
 * The Turning points list (#288): the user adds one, marks a chapter as one, edits, removes, says which later one undid an earlier one,
 * and answers what the worker left waiting (`pending`: an override or a stance change against what the user wrote). Everything the
 * worker adds by itself can be taken back here (remove puts back what it undid).
 */
export function turnRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (!["add", "mark", "edit", "remove", "undo", "resolve"].includes(op)) return bad("unknown op");
  return mutateChat(fsx, str(b.chatId), (st) => {
    const now = Date.now();
    st.turns = arr(st.turns);
    st.counters.turn = Number(st.counters.turn) || 0;
    const people = (v) => (v === "all" ? "all" : Array.isArray(v) ? dedupeNames(v.map((x) => cut(str(x), 60)).filter(Boolean)) : null);
    if (op === "add" || op === "mark") {
      let text = "";
      let chapter = null;
      if (op === "mark") {
        chapter = st.chapters.find((c) => c.id === str(b.chapterId));
        if (!chapter) return { status: 404, json: { error: "no such chapter" } };
        text = cutAtSentence(str(b.text || chapter.text).replace(/\s+/g, " ").trim(), TURN_CHARS);
        if (st.turns.some((t) => t.chapterId === chapter.id && t.origin === "mark")) return { status: 409, json: { error: "already marked" } };
      } else text = cutAtSentence(str(b.text).replace(/\s+/g, " ").trim(), TURN_CHARS);
      if (!text) return bad("text is empty");
      let knownBy = b.knownBy === undefined ? null : people(b.knownBy);
      if (b.knownBy !== undefined && !knownBy) return bad("knownBy must be \"all\" or a list of names");
      const cast = chapter ? arr(chapter.cast).map(str).filter(Boolean) : [];
      if (!knownBy) knownBy = cast.length ? cast : "all";
      const turn = {
        id: "t" + ++st.counters.turn,
        text,
        chapterId: chapter ? chapter.id : str(b.chapterId) || null,
        cast,
        knownBy,
        stances: cleanStances(b.stances),
        origin: op === "mark" ? "mark" : "user",
        ...(op === "add" ? { edited: true } : {}),
        at: now,
        updatedAt: now,
      };
      st.turns.push(turn);
      trimTurns(st);
      addActivity(st, "user", "turn.add", (op === "mark" ? "Marked a chapter as a turning point: " : "Added a turning point: ") + quote(text), [turn.id], now, { text });
      return;
    }
    const turn = st.turns.find((t) => t.id === str(b.id));
    if (!turn) return { status: 404, json: { error: "no such turning point" } };
    if (op === "edit") {
      if (b.text !== undefined) {
        const text = cutAtSentence(str(b.text).replace(/\s+/g, " ").trim(), TURN_CHARS);
        if (!text) return bad("text is empty");
        turn.text = text;
      }
      if (b.knownBy !== undefined) {
        const k = people(b.knownBy);
        if (!k) return bad("knownBy must be \"all\" or a list of names");
        turn.knownBy = k;
      }
      if (b.stances !== undefined) turn.stances = cleanStances(b.stances);
      // `untrue: false` says it was not a lie after all
      if (b.untrue === false) {
        delete turn.untrue;
        delete turn.liar;
        delete turn.believers;
      }
      turn.edited = true;
      turn.updatedAt = now;
      addActivity(st, "user", "turn.edit", "Edited a turning point: " + quote(turn.text), [turn.id], now, { text: turn.text });
      return;
    }
    if (op === "remove") {
      dropTurn(st, turn.id);
      addActivity(st, "user", "turn.remove", "Removed a turning point: " + quote(turn.text), [turn.id], now, { text: turn.text });
      return;
    }
    if (op === "undo") {
      // `by` = the later turning point that undid this one; no `by` puts it back
      const by = str(b.by) ? st.turns.find((t) => t.id === str(b.by)) : null;
      if (str(b.by) && (!by || by.id === turn.id)) return bad("no such turning point to undo it with");
      if (by) {
        turn.overriddenBy = by.id;
        turn.overriddenAt = now;
        by.overrides = turn.id;
      } else {
        const was = turn.overriddenBy && st.turns.find((t) => t.id === turn.overriddenBy);
        if (was && was.overrides === turn.id) delete was.overrides;
        delete turn.overriddenBy;
        delete turn.overriddenAt;
      }
      turn.pending = arr(turn.pending).filter((x) => x.kind !== "override");
      addActivity(st, "user", "turn.undo", (by ? "Marked as undone: " : "Put back: ") + quote(turn.text), [turn.id], now, { text: turn.text });
      return;
    }
    // resolve: the answer to one waiting item, found by its kind and its `by` (an override) or `who` (a stance)
    const at = arr(turn.pending).findIndex((x) => x.kind === str(b.kind) && (x.kind === "override" ? x.by === str(b.by) : sameName(x.who, b.who)));
    if (at < 0) return { status: 404, json: { error: "nothing waiting like that" } };
    const item = turn.pending[at];
    turn.pending.splice(at, 1);
    if (b.accept === true) {
      if (item.kind === "override") {
        const by = st.turns.find((t) => t.id === item.by);
        if (by) {
          turn.overriddenBy = by.id;
          turn.overriddenAt = now;
          by.overrides = turn.id;
        }
      } else {
        turn.stances = isObj(turn.stances) ? turn.stances : {};
        for (const k of Object.keys(turn.stances)) if (sameName(k, item.who)) delete turn.stances[k];
        turn.stances[item.who] = item.line;
      }
      turn.updatedAt = now;
    }
    addActivity(st, "user", b.accept === true ? "turn.accept" : "turn.dismiss", (b.accept === true ? "Accepted a change to a turning point: " : "Dismissed a change to a turning point: ") + quote(turn.text), [turn.id], now, { text: turn.text });
  });
}

export function factRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (!["add", "edit", "pin", "unpin", "retire", "restore", "delete", "know", "quiet", "unquiet"].includes(op)) return bad("unknown op");
  const cfg = loadConfig(fsx);
  return mutateChat(fsx, str(b.chatId), (st, line) => {
    const now = Date.now();
    if (op === "add") {
      const text = cut(str(b.text), 300);
      if (!text) return bad("text is empty");
      const knownBy = b.knownBy === undefined ? "all" : knownByOf(b.knownBy);
      if (!knownBy) return bad("knownBy must be \"all\" or a list of names");
      const type = b.type === undefined ? "event" : str(b.type);
      if (!FACT_TYPES.includes(type)) return bad("unknown type");
      const weight = b.weight === undefined ? "everyday" : str(b.weight);
      if (!FACT_WEIGHTS.includes(weight)) return bad("unknown weight");
      // #416: who only suspects it (never a knower) and whether its knowers keep it secret
      if (b.provenBy !== undefined && !Array.isArray(b.provenBy)) return bad("provenBy must be a list of names");
      const proof = proversOf(b.provenBy, knownBy);
      const knownTo = proof.learn.length && Array.isArray(knownBy) ? [...knownBy, ...proof.learn] : knownBy;
      const suspectedBy = knownTo === "all" ? [] : suspectsOf(b.suspectedBy, knownTo);
      const fact = {
        id: "f" + ++st.counters.fact,
        text,
        subject: cut(str(b.subject), 80) || "world",
        knownBy: knownTo,
        ...(suspectedBy.length ? { suspectedBy } : {}),
        ...(proof.provenBy.length ? { provenBy: proof.provenBy } : {}),
        ...(b.secret === true && knownBy !== "all" ? { secret: true } : {}),
        type,
        weight,
        pinned: false,
        status: "active",
        src: { from: null, to: null },
        origin: "user",
        at: now,
        updatedAt: now,
      };
      // #689: what the user writes by hand holds as of now
      if (line.length) addPlaces(fact, [line[line.length - 1].id]);
      st.facts.push(fact);
      addActivity(st, "user", "fact.add", "Added a fact: " + quote(text), [fact.id], now, { text });
      return;
    }
    const fact = st.facts.find((f) => f.id === str(b.id));
    if (!fact) return { status: 404, json: { error: "no such fact" } };
    if (op === "edit") {
      if (fact.status === "superseded") return { status: 409, json: { error: "superseded" } };
      const next = {};
      if (b.text !== undefined) {
        next.text = cut(str(b.text), 300);
        if (!next.text) return bad("text is empty");
      }
      if (b.subject !== undefined) {
        next.subject = cut(str(b.subject), 80);
        if (!next.subject) return bad("subject is empty");
      }
      if (b.knownBy !== undefined) {
        next.knownBy = knownByOf(b.knownBy);
        if (!next.knownBy) return bad("knownBy must be \"all\" or a list of names");
      }
      if (b.type !== undefined) {
        next.type = str(b.type);
        if (!FACT_TYPES.includes(next.type)) return bad("unknown type");
      }
      if (b.weight !== undefined) {
        next.weight = str(b.weight);
        if (!FACT_WEIGHTS.includes(next.weight)) return bad("unknown weight");
      }
      if (b.suspectedBy !== undefined && !Array.isArray(b.suspectedBy)) return bad("suspectedBy must be a list of names");
      if (b.provenBy !== undefined && !Array.isArray(b.provenBy)) return bad("provenBy must be a list of names");
      if (b.secret !== undefined && typeof b.secret !== "boolean") return bad("secret must be true or false");
      const susIn = b.suspectedBy !== undefined;
      const proofIn = b.provenBy !== undefined;
      const secIn = b.secret !== undefined;
      if (!Object.keys(next).length && !susIn && !secIn && !proofIn) return bad("nothing to change");
      // a pinned fact moved to another subject must fit that subject's pins
      if (next.subject && fact.pinned === true && fact.status === "active" && !sameName(next.subject, fact.subject)) {
        const pinMax = withChatConfig(cfg, st).pinLimit;
        if (pinnedOf(st, next.subject).length >= pinMax) {
          return { status: 409, json: { error: "pin limit", limit: pinMax, subject: next.subject, pinned: pinnedOf(st, next.subject) } };
        }
      }
      Object.assign(fact, next);
      // #449 S2: who can prove it; a prover is a knower
      const proof = proversOf(proofIn ? b.provenBy : fact.provenBy, fact.knownBy);
      if (proof.learn.length && Array.isArray(fact.knownBy)) fact.knownBy = [...fact.knownBy, ...proof.learn];
      if (proof.provenBy.length) fact.provenBy = proof.provenBy;
      else delete fact.provenBy;
      // #416: the suspects follow the knowers (a knower is no suspect; a fact everyone knows has none, and no secret)
      const sus = fact.knownBy === "all" ? [] : suspectsOf(susIn ? b.suspectedBy : fact.suspectedBy, fact.knownBy);
      if (sus.length) fact.suspectedBy = sus;
      else delete fact.suspectedBy;
      if (secIn) {
        if (b.secret === true) fact.secret = true;
        else delete fact.secret;
      }
      if (fact.knownBy === "all") delete fact.secret;
      fact.edited = true;
      fact.updatedAt = now;
      addActivity(st, "user", "fact.edit", "Edited a fact: " + quote(fact.text), [fact.id], now, { text: fact.text });
      return;
    }
    // #184 P3: the user says a character found out (a flagged reply was right): the name joins the knowers
    if (op === "know") {
      if (fact.status !== "active") return { status: 409, json: { error: "not active" } };
      const who = cut(str(b.who), 80);
      if (!who) return bad("who is empty");
      if (fact.knownBy === "all" || arr(fact.knownBy).some((k) => sameName(k, who))) return;
      fact.knownBy = [...arr(fact.knownBy), who];
      if (Array.isArray(fact.suspectedBy)) {
        const sus = fact.suspectedBy.filter((n) => !sameName(n, who));
        if (sus.length) fact.suspectedBy = sus;
        else delete fact.suspectedBy;
      }
      // how they came to know it: the user said so (#184 P4)
      fact.prov = { ...(isObj(fact.prov) ? fact.prov : {}), [who]: { how: "told", from: "user" } };
      fact.updatedAt = now;
      addActivity(st, "user", "fact.edit", who + " found out: " + quote(fact.text), [fact.id], now, { text: fact.text });
      return;
    }
    if (op === "pin") {
      if (fact.status !== "active") return { status: 409, json: { error: "not active" } };
      const err = pinFact(st, fact, str(b.replace), withChatConfig(cfg, st).pinLimit, now);
      if (err) return err;
      // a replace names the fact that gave up its pin, so the Activity tab says both
      const other = b.replace ? st.facts.find((f) => f.id === str(b.replace) && f.pinned !== true) : null;
      const text = "Pinned: " + quote(fact.text) + (other ? " in place of " + quote(other.text) : "");
      addActivity(st, "user", "fact.pin", text, other ? [fact.id, other.id] : [fact.id], now, other ? { text: fact.text, replaced: other.text } : { text: fact.text });
      return;
    }
    // #694: true, but told to the model only when the scene speaks of it; a pin says the opposite, so one takes the other off
    if (op === "quiet" || op === "unquiet") {
      const on = op === "quiet";
      if (on && fact.status !== "active") return { status: 409, json: { error: "not active" } };
      if ((fact.quiet === true) === on) return;
      if (on) {
        fact.quiet = true;
        fact.pinned = false;
      } else delete fact.quiet;
      fact.updatedAt = now;
      addActivity(st, "user", "fact." + op, (on ? "Only when asked: " : "Told again without asking: ") + quote(fact.text), [fact.id], now, { text: fact.text });
      return;
    }
    if (op === "unpin") {
      if (fact.pinned !== true) return;
      fact.pinned = false;
      fact.updatedAt = now;
      addActivity(st, "user", "fact.unpin", "Unpinned: " + quote(fact.text), [fact.id], now, { text: fact.text });
      return;
    }
    if (op === "retire") {
      if (fact.status !== "active") return { status: 409, json: { error: "not active" } };
      fact.status = "retired";
      fact.pinned = false;
      fact.updatedAt = now;
      expireProposals(st, fact.id, now);
      addActivity(st, "user", "fact.retire", "Retired: " + quote(fact.text), [fact.id], now, { text: fact.text });
      // a belief retired by hand means its holder knows the truth now: the Dashboard stops giving the lie to that person too (#184 P4)
      if (fact.type === "belief" && fact.lie && fact.holder) exposeInDashboard(fsx, str(b.chatId), str(fact.lie), str(fact.holder));
      return;
    }
    if (op === "restore") {
      if (fact.status !== "retired") return { status: 409, json: { error: "not retired" } };
      fact.status = "active";
      // the user's word: an edit of its scene does not take it away again (#691)
      fact.kept = true;
      stillHolds(st, [fact.id]);
      fact.updatedAt = now;
      addActivity(st, "user", "fact.restore", "Restored: " + quote(fact.text), [fact.id], now, { text: fact.text });
      return;
    }
    if (op === "delete") {
      st.facts = st.facts.filter((f) => f !== fact);
      // #178: what named it as its cause has no cause now
      for (const f of st.facts) if (f.because === fact.id) delete f.because;
      expireProposals(st, fact.id, now);
      addActivity(st, "user", "fact.delete", "Deleted: " + quote(fact.text), [fact.id], now, { text: fact.text });
      return;
    }
    return bad("unknown op");
  });
}

/** POST /litopys/chapters { chatId, op, id, ... } */
export function chapterRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (!["edit", "rewrite", "delete"].includes(op)) return bad("unknown op");
  const chatId = str(b.chatId);
  let woke = false;
  const res = mutateChat(fsx, chatId, (st, line) => {
    const now = Date.now();
    // the record in use is swapped out when a rebuild finishes: its chapters wait till then
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    const ch = st.chapters.find((c) => c.id === str(b.id));
    if (!ch) return { status: 404, json: { error: "no such chapter" } };
    const name = quote(ch.label || ch.id);
    if (op === "edit") {
      const next = {};
      if (b.label !== undefined) next.label = cut(str(b.label), 80);
      if (b.text !== undefined) {
        next.text = cut(str(b.text), 1500);
        if (!next.text) return bad("text is empty");
      }
      // #99: what each character remembers of the scene, written by the worker or by the user; an empty list takes them away
      if (b.views !== undefined) {
        if (!Array.isArray(b.views)) return bad("views must be a list of { who, text }");
        const views = cleanViews(b.views, null, loadConfig(fsx).recollectChars);
        if (views.length) next.views = views;
        else next.views = undefined;
      }
      if (!Object.keys(next).length) return bad("nothing to change");
      Object.assign(ch, next);
      if (ch.views === undefined) delete ch.views;
      // only the recollections changed: the chapter stays the worker's, so a changed scene still rewrites it
      if (b.label === undefined && b.text === undefined) {
        addActivity(st, "user", "chapter.edit", "Edited what the characters remember in the chapter " + quote(ch.label || ch.id), [ch.id], now, { label: ch.label || "", views: true });
        return;
      }
      ch.edited = true;
      ch.editedAt = now;
      fitEdited(ch, line);
      // the user wrote it for the messages as they are now
      const r = rangeOf(ch, line);
      if (!r.orphan && !r.partial) ch.sig = chapterSig(line.slice(r.fromIdx, r.toIdx + 1));
      delete ch.stale;
      addActivity(st, "user", "chapter.edit", "Edited the chapter " + quote(ch.label || ch.id), [ch.id], now, { label: ch.label || "" });
      return;
    }
    if (op === "rewrite") {
      if (ch.kind === "merged") return bad("the old summary cannot be rewritten; delete it and its scenes get chapters of their own");
      ch.stale = true;
      ch.edited = false;
      woke = true;
      addActivity(st, "user", "chapter.rewrite", "Asked to rewrite the chapter " + name, [ch.id], now, { label: ch.label || "" });
      return;
    }
    if (op === "delete") {
      st.chapters = st.chapters.filter((c) => c !== ch);
      const keepGone = b.keepGone === true;
      if (keepGone) {
        const r = rangeOf(ch, line);
        if (!r.orphan) st.skipScenes.push({ from: line[r.fromIdx].id, to: line[r.toIdx].id, count: r.toIdx - r.fromIdx + 1, at: now });
      } else woke = true;
      addActivity(st, "user", "chapter.delete", "Deleted the chapter " + name + (keepGone ? " and kept its scene out of the record" : ""), [ch.id], now, { label: ch.label || "", keepGone });
      return;
    }
    return bad("unknown op");
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

/**
 * POST /litopys/scenes { chatId, op: "mark", from, to } | { chatId, op: "unmark", id }
 * The reader sets a run of messages apart as a scene of its own (a short turning point the sensor
 * folded into a longer scene). It is never merged, gets its own chapter, and the worker is told it
 * matters. Chapters written over the same messages before are rewritten to the new scene layout.
 * POST /litopys/scenes { chatId, op: "retry" | "leave", from, to } (#691): a scene the model would not write is asked for
 * again, or stays out of the record like a chapter deleted with "keep these messages out".
 */
export function sceneRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (op === "mark-many") return markManyRoute(fsx, b);
  if (op === "suggest" || op === "suggest-cancel" || op === "suggest-clear") return suggestRoute(fsx, b, op);
  if (!["mark", "unmark", "retry", "leave"].includes(op)) return bad("unknown op");
  const chatId = str(b.chatId);
  let woke = false;
  const res = mutateChat(fsx, chatId, (st, line) => {
    const now = Date.now();
    if (op === "retry" || op === "leave") {
      const gen = isObj(st.rebuild) ? st.rebuild : st;
      const x = refusedOf(gen, { from: str(b.from), to: str(b.to) });
      if (!x) return { status: 404, json: { error: "no such scene" } };
      gen.refused = gen.refused.filter((y) => y !== x);
      const fromIdx = line.findIndex((m) => m.id === x.from);
      const toIdx = line.findIndex((m) => m.id === x.to);
      if (op === "leave" && fromIdx >= 0 && toIdx >= fromIdx) {
        const out = { from: x.from, to: x.to, count: toIdx - fromIdx + 1, at: now };
        st.skipScenes.push(out);
        if (gen !== st) gen.skipScenes = [...arr(gen.skipScenes), { ...out }];
      }
      if (op === "retry" && isObj(gen.worker)) delete gen.worker.retryAt;
      addActivity(st, "user", "scene." + op, (op === "retry" ? "Asked again for a chapter of messages " : "Left out of the record: messages ") + (fromIdx + 1) + "-" + (toIdx + 1), [], now, { fromNo: fromIdx + 1, toNo: toIdx + 1 });
      woke = true;
      return;
    }
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    st.marks = arr(st.marks).filter(isObj);
    let range;
    if (op === "mark") {
      const fromIdx = line.findIndex((m) => m.id === str(b.from));
      const toIdx = line.findIndex((m) => m.id === str(b.to));
      if (fromIdx < 0 || toIdx < 0) return bad("message not found");
      if (toIdx < fromIdx) return bad("the scene ends before it starts");
      if (markRanges(line, st.marks).some((r) => r.fromIdx <= toIdx && r.toIdx >= fromIdx)) return { status: 409, json: { error: "overlaps a scene already marked" } };
      range = { fromIdx, toIdx };
    } else {
      const at = st.marks.findIndex((m) => m.id === str(b.id));
      if (at < 0) return { status: 404, json: { error: "no such mark" } };
      const r = markRanges(line, [st.marks[at]])[0];
      range = r ? { fromIdx: r.fromIdx, toIdx: r.toIdx } : null;
    }
    // chapters over these messages are written for the old layout; one the user edited is theirs to settle
    const over = range ? st.chapters.filter((ch) => {
      const r = rangeOf(ch, line);
      return !r.orphan && r.fromIdx <= range.toIdx && r.toIdx >= range.fromIdx;
    }) : [];
    if (over.some((ch) => ch.edited === true)) return { status: 409, json: { error: "a chapter you edited covers these messages; delete it first" } };
    if (op === "mark") {
      const id = "s" + (1 + Math.max(0, ...st.marks.map((m) => Number(String(m.id).slice(1)) || 0)));
      st.marks.push({ id, from: str(b.from), to: str(b.to), at: now });
      addActivity(st, "user", "scene.mark", "Marked messages " + (range.fromIdx + 1) + "-" + (range.toIdx + 1) + " as a scene of their own", [], now, { fromNo: range.fromIdx + 1, toNo: range.toIdx + 1 });
    } else {
      st.marks = st.marks.filter((m) => m.id !== str(b.id));
      addActivity(st, "user", "scene.unmark", "Took the mark off a scene", [], now);
    }
    for (const ch of over) ch.stale = true;
    woke = true;
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

// ---------- suggest scenes ----------
// A chat whose characters never move has no place or time change for the record to close a scene on. The reader asks
// the model to read the messages that are in no scene yet and propose where the story turns. The answer waits as a
// list (st.sceneSuggest.scenes); nothing becomes a scene until the reader saves it (then it is an ordinary mark).
// st.sceneSuggest = { state: "working" | "done" | "failed", at, runs: [{ from, to }] (message ids of the free runs),
//   run, pos (id where the next request starts, null = the run's start), n (requests answered), scenes: [{ from, to, title, why }], error? }

/** Messages one request reads. */
export const SUGGEST_BATCH = 40;
/** Characters of one message the model sees (the start and end are kept). */
const SUGGEST_MSG_CHARS = 320;
/** Most scenes a job keeps. */
const SUGGEST_KEEP = 24;

const SUGGEST_PROMPT = [
  "You split a roleplay chat into scenes for its story record. A scene is a run of messages that belong to one piece of the story: one event, one goal, one conversation.",
  "A new scene starts when the situation turns: a different goal or problem, a time skip, another place or other people, a decisive moment (a fight ends, a secret comes out, a decision is made). The characters staying in the same place does not make it one scene: split by what happens.",
  "A typical scene is 3 to 15 messages and never fewer than 2. Leave out messages that belong to no clear scene. If the last scene is still going when the text ends, leave it out.",
  "Numbers are the message numbers shown (#12). Scenes go in order and never overlap. Give each scene a short title (3 to 8 words) and one sentence saying why it ends there, in the language the messages are written in.",
].join("\n");
const SUGGEST_SHAPE = '{"scenes":[{"from":12,"to":19,"title":"3-8 words","why":"one sentence: what changes after message 19"}]}';

/** The line's indices a scene already holds: a hand-marked one, a chapter that is not stale, a scene the reader kept out. */
export function takenIdx(st, line) {
  const taken = new Set();
  const add = (r) => {
    for (let i = r.fromIdx; i <= r.toIdx; i++) taken.add(i);
  };
  for (const r of markRanges(line, st && st.marks)) add(r);
  for (const ch of arr(st && st.chapters)) {
    if (ch.stale === true) continue;
    const r = rangeOf(ch, line);
    if (!r.orphan && !r.partial) add(r);
  }
  for (const r of skipRanges(st || {}, line)) add(r);
  return taken;
}

/** #354: free messages (in no scene) a chat with the switch `autoScenes` needs before the worker proposes scenes by itself, and how many more it waits for after each try. */
export const AUTO_SUGGEST_FREE = 20;

/**
 * Is it time for the worker to ask for scenes by itself (#354): the chat's switch is on, no job is running, the last list
 * has been dealt with (nothing of it is still on offer), enough messages are in no scene, and enough came since the last try.
 */
export function autoSuggestDue(st, line, cfg) {
  if (!cfg || cfg.autoScenes !== true || !isObj(st) || isObj(st.rebuild)) return false;
  const job = isObj(st.sceneSuggest) ? st.sceneSuggest : null;
  if (job && job.state === "working") return false;
  if (sceneSuggestView(st, line).scenes.length) return false;
  const last = isObj(st.sceneAuto) ? st.sceneAuto : null;
  if (last && line.length >= Number(last.len) && line.length - Number(last.len) < AUTO_SUGGEST_FREE) return false;
  if (line.length - takenIdx(st, line).size < AUTO_SUGGEST_FREE) return false;
  return freeRuns(st, line).some((r) => r.toIdx > r.fromIdx);
}

/** A new "Suggest scenes" job over the messages no scene holds, or null when there is no run of two. */
function newSuggestJob(st, line, now) {
  const runs = freeRuns(st, line).filter((r) => r.toIdx > r.fromIdx);
  if (!runs.length) return null;
  return { state: "working", at: now, runs: runs.map((r) => ({ from: line[r.fromIdx].id, to: line[r.toIdx].id })), run: 0, pos: null, n: 0, scenes: [] };
}

/** Starts the automatic job when it is due (mutates `st`); true when it did. The chat file is the caller's to save. */
export function autoSuggestStart(st, line, cfg, now) {
  if (!autoSuggestDue(st, line, cfg)) return false;
  const job = newSuggestJob(st, line, now);
  if (!job) return false;
  job.auto = true;
  st.sceneSuggest = job;
  st.sceneAuto = { len: line.length, at: now };
  addActivity(st, "worker", "scene.suggest.auto", "Looked for scenes by itself in " + job.runs.length + " stretches of messages", [], now);
  return true;
}

/** The runs of the line that no scene holds: [{ fromIdx, toIdx }]. */
export function freeRuns(st, line) {
  const taken = takenIdx(st, line);
  const runs = [];
  let start = -1;
  for (let i = 0; i <= line.length; i++) {
    const free = i < line.length && !taken.has(i);
    if (free && start < 0) start = i;
    if (!free && start >= 0) {
      runs.push({ fromIdx: start, toIdx: i - 1 });
      start = -1;
    }
  }
  return runs;
}

/** msgs: [{ no, name, text }] (no = the message's number in the line, from 1). */
export function buildSuggestRequest(msgs, cfg, meta, who = {}) {
  const model = litModel(cfg, meta);
  const lines = msgs.map((m) => "#" + m.no + " [" + m.name + "] " + cutMiddle(str(m.text).replace(/\s+/g, " ").trim(), SUGGEST_MSG_CHARS));
  const req = {
    systemPrompt: SUGGEST_PROMPT + "\n\nOutput shape (JSON only)\n" + SUGGEST_SHAPE,
    messages: [{ role: "user", content: expandNames("Messages\n\n" + lines.join("\n"), who.user || str(meta && meta.userName), who.char) }],
    presetParams: { temperature: 0.2, max_tokens: SUGGEST_MAX_TOKENS },
  };
  if (model) req.model = model;
  // NEVER set a reasoning field (reasoning stays off)
  return req;
}

/** The model's scenes for message numbers lo..hi: out-of-range, overlapping and one-message entries are dropped. null = no usable answer. */
export function parseSuggestReply(text, lo, hi) {
  if (!text) return null;
  let s = String(text).trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(s);
  if (fence) s = fence[1].trim();
  const fo = firstObject(s);
  const v = fo.body ? parseObj(fo.body) : null;
  if (!v || !Array.isArray(v.scenes)) return null;
  const found = [];
  for (const o of v.scenes) {
    if (!isObj(o)) continue;
    const from = Math.round(Number(o.from));
    const to = Math.round(Number(o.to));
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < lo || to > hi || to - from < 1) continue;
    found.push({ from, to, title: cut(str(o.title), 80), why: cut(str(o.why), 200) });
  }
  found.sort((a, b) => a.from - b.from);
  const kept = [];
  for (const x of found) if (!kept.length || x.from > kept[kept.length - 1].to) kept.push(x);
  return kept;
}

/** Where the next request of a job reads: { fromIdx, toIdx, final } or null when the current run holds nothing more. */
function suggestBatch(job, line) {
  const run = arr(job.runs)[job.run];
  if (!isObj(run)) return null;
  const a = line.findIndex((m) => m.id === (job.pos || run.from));
  const z = line.findIndex((m) => m.id === run.to);
  if (a < 0 || z < a) return null;
  const end = Math.min(z, a + SUGGEST_BATCH - 1);
  return { fromIdx: a, toIdx: end, final: end === z };
}

const suggestKey = (chatId, job) => "lit_scn_" + chatId + "_" + job.at + "_" + job.n;

/** One tick's step of "Suggest scenes": apply an answer, else send the next request. true = the tick is done. */
function suggestStep(fsx, host, chatId, st, cfg, meta, now, line) {
  const job = st.sceneSuggest;
  if (!isObj(job) || job.state !== "working") return false;
  let b = suggestBatch(job, line);
  while (!b && job.run < arr(job.runs).length) {
    job.run++;
    job.pos = null;
    b = suggestBatch(job, line);
  }
  if (!b) {
    job.state = "done";
    delete job.runs;
    addActivity(st, "worker", "scene.suggest.done", arr(job.scenes).length ? "Suggested " + job.scenes.length + " scenes" : "Suggested no scenes", [], now, { scenes: arr(job.scenes).length });
    if (saveChatFile(fsx, st)) wake(fsx, chatId, false);
    return true;
  }
  const key = suggestKey(chatId, job);
  const reply = host.llm && host.llm.results ? host.llm.results[key] : null;
  if (reply) {
    // re-read: the reader may have cancelled or saved scenes since the request went out
    for (let attempt = 0; attempt < 2; attempt++) {
      const cur = attempt ? loadChatFile(fsx, chatId) : st;
      if (!cur || !isObj(cur.sceneSuggest) || cur.sceneSuggest.state !== "working" || suggestKey(chatId, cur.sceneSuggest) !== key) break;
      const j = cur.sceneSuggest;
      const found = reply.error ? null : parseSuggestReply(reply.text, b.fromIdx + 1, b.toIdx + 1);
      if (!found) {
        cur.sceneSuggest = { state: "failed", at: now, error: cut(badReply(reply, SUGGEST_MAX_TOKENS), 200), scenes: [] };
        addActivity(cur, "worker", "scene.suggest.fail", "Suggesting scenes failed: " + badReply(reply, SUGGEST_MAX_TOKENS), [], now);
      } else {
        for (const f of found) {
          if (arr(j.scenes).length >= SUGGEST_KEEP) break;
          j.scenes.push({ from: line[f.from - 1].id, to: line[f.to - 1].id, title: f.title, why: f.why });
        }
        j.n = (Number(j.n) || 0) + 1;
        if (b.final) {
          j.run++;
          j.pos = null;
        } else {
          // the next request starts after the last scene found here (the text after it may be a scene begun at the edge)
          const last = found.length ? found[found.length - 1].to : b.toIdx + 1;
          j.pos = line[Math.min(last, line.length - 1)].id;
        }
      }
      if (saveChatFile(fsx, cur)) break;
    }
    beat(fsx, chatId, now);
    return true;
  }
  const msgs = [];
  for (let i = b.fromIdx; i <= b.toIdx; i++) {
    const m = line[i];
    msgs.push({ no: i + 1, name: m.role === "user" ? str(meta && meta.userName) || str(m.name) || "You" : str(m.name) || "Character", text: str(m.text) });
  }
  beat(fsx, chatId, now);
  if (host.llm && typeof host.llm.request === "function") host.llm.request(key, buildSuggestRequest(msgs, cfg, meta, helperNames(fsx, meta)));
  return true;
}

/** What the reader sees: messages in no scene, and the job (or its list of scenes, as message numbers). */
export function sceneSuggestView(st, line) {
  const taken = st ? takenIdx(st, line) : new Set();
  const job = st && isObj(st.sceneSuggest) ? st.sceneSuggest : null;
  const scenes = [];
  if (job && job.state === "done") {
    arr(job.scenes).forEach((s, i) => {
      const fromIdx = line.findIndex((m) => m.id === s.from);
      const toIdx = line.findIndex((m) => m.id === s.to);
      if (fromIdx < 0 || toIdx <= fromIdx) return;
      for (let k = fromIdx; k <= toIdx; k++) if (taken.has(k)) return;
      scenes.push({ id: "g" + (i + 1), from: s.from, to: s.to, fromNo: fromIdx + 1, toNo: toIdx + 1, title: str(s.title), why: str(s.why) });
    });
  }
  return {
    free: Math.max(0, line.length - taken.size),
    state: job ? str(job.state) : "idle",
    scenes,
    error: job && job.state === "failed" ? str(job.error) : "",
    at: job ? Number(job.at) || 0 : 0,
    // the worker asked by itself (the chat's switch), not the reader
    auto: !!(job && job.auto === true),
  };
}

/** POST /litopys/scenes { chatId, op: "suggest" | "suggest-cancel" | "suggest-clear" } */
function suggestRoute(fsx, b, op) {
  const chatId = str(b.chatId);
  let woke = false;
  const res = mutateChat(fsx, chatId, (st, line) => {
    const now = Date.now();
    if (op !== "suggest") {
      if (op === "suggest-cancel" && !(isObj(st.sceneSuggest) && st.sceneSuggest.state === "working")) return;
      delete st.sceneSuggest;
      return;
    }
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    if (isObj(st.sceneSuggest) && st.sceneSuggest.state === "working") return { status: 409, json: { error: "already suggesting" } };
    const job = newSuggestJob(st, line, now);
    if (!job) return { status: 409, json: { error: "every message is already in a scene" } };
    st.sceneSuggest = job;
    addActivity(st, "user", "scene.suggest", "Asked for scenes to close in " + freeRuns(st, line).filter((r) => r.toIdx > r.fromIdx).reduce((n, r) => n + r.toIdx - r.fromIdx + 1, 0) + " messages", [], now);
    woke = true;
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

/**
 * POST /litopys/scenes { chatId, op: "mark-many", ranges: [{ from, to }] }: several scenes at once (the suggested ones the
 * reader kept). All or none: one bad range refuses the lot. The suggestion is cleared.
 */
function markManyRoute(fsx, b) {
  const chatId = str(b.chatId);
  const asked = arr(b.ranges).filter(isObj).slice(0, SUGGEST_KEEP);
  if (!asked.length) return bad("no scenes to save");
  let woke = false;
  const res = mutateChat(fsx, chatId, (st, line) => {
    const now = Date.now();
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    st.marks = arr(st.marks).filter(isObj);
    const have = markRanges(line, st.marks);
    const ranges = [];
    for (const a of asked) {
      const fromIdx = line.findIndex((m) => m.id === str(a.from));
      const toIdx = line.findIndex((m) => m.id === str(a.to));
      if (fromIdx < 0 || toIdx < 0) return bad("message not found");
      if (toIdx < fromIdx) return bad("the scene ends before it starts");
      if (have.some((r) => r.fromIdx <= toIdx && r.toIdx >= fromIdx) || ranges.some((r) => r.fromIdx <= toIdx && r.toIdx >= fromIdx)) return { status: 409, json: { error: "overlaps a scene already marked" } };
      ranges.push({ fromIdx, toIdx, from: str(a.from), to: str(a.to), title: cut(str(a.title), 80) });
    }
    const over = st.chapters.filter((ch) => {
      const r = rangeOf(ch, line);
      return !r.orphan && ranges.some((x) => r.fromIdx <= x.toIdx && r.toIdx >= x.fromIdx);
    });
    if (over.some((ch) => ch.edited === true)) return { status: 409, json: { error: "a chapter you edited covers these messages; delete it first" } };
    let next = 1 + Math.max(0, ...st.marks.map((m) => Number(String(m.id).slice(1)) || 0));
    for (const r of ranges) {
      st.marks.push({ id: "s" + next++, from: r.from, to: r.to, at: now, ...(r.title ? { title: r.title } : {}) });
      addActivity(st, "user", "scene.mark", "Marked messages " + (r.fromIdx + 1) + "-" + (r.toIdx + 1) + " as a scene of their own", [], now, { fromNo: r.fromIdx + 1, toNo: r.toIdx + 1 });
    }
    for (const ch of over) ch.stale = true;
    delete st.sceneSuggest;
    woke = true;
  });
  if (woke && res.status === 200) wake(fsx, chatId, true);
  return res;
}

/** The settings a chat may override, as the global config has them (what the chat panel shows as the default). */
export function pickChatSettings(cfg) {
  return {
    scene: { minMessages: cfg.scene.minMessages, maxMessages: cfg.scene.maxMessages },
    recentMessages: cfg.recentMessages,
    pinLimit: cfg.pinLimit,
    cutMode: cfg.cutMode,
    sceneKeep: cfg.sceneKeep,
  };
}

/**
 * POST /litopys/chat-config { chatId, config: { scene?: { minMessages?, maxMessages? }, recentMessages?, pinLimit?, cutMode?, sceneKeep?, autoScenes? } | null }
 * #122 part 2: the chat keeps its own scene length, recent messages, pin limit and cut mode (st.config), laid over the
 * global ones. `config: null` (or an empty object) clears them all. A key that is missing follows the global setting.
 * Chapters already written stay as they are; the new layout counts for scenes that are not chaptered yet (Rebuild
 * rewrites the rest), the same as a change in the Library settings.
 */
export function chatConfigRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  if (b.config !== null && b.config !== undefined && !isObj(b.config)) return bad("config must be an object or null");
  const next = cleanChatConfig(b.config);
  let woke = false;
  const res = mutateChat(fsx, str(b.chatId), (st) => {
    if (isObj(st.rebuild)) return { status: 409, json: { error: "rebuilding" } };
    const before = JSON.stringify(cleanChatConfig(st.config));
    if (before === JSON.stringify(next)) return { status: 200, json: chatView(fsx, str(b.chatId)) };
    if (Object.keys(next).length) st.config = next;
    else delete st.config;
    addActivity(st, "user", "chat.config", Object.keys(next).length ? "Set Litopys settings for this chat" : "Back to the Library's Litopys settings for this chat", [], Date.now(), { cleared: !Object.keys(next).length });
    woke = true;
  });
  if (woke && res.status === 200) wake(fsx, str(b.chatId), true);
  return res;
}

/** POST /litopys/proposals { chatId, id, op: "accept"|"reject"|"undo", replace? } (undo: only a proposal applied by itself) */
export function proposalRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (op !== "accept" && op !== "reject" && op !== "undo") return bad("unknown op");
  const cfg = loadConfig(fsx);
  return mutateChat(fsx, str(b.chatId), (st, line) => {
    const now = Date.now();
    const p = st.proposals.find((x) => x.id === str(b.id));
    if (!p) return { status: 404, json: { error: "no such proposal" } };
    if (op === "undo") return undoProposal(st, p, now);
    if (p.status !== "pending") return { status: 409, json: { error: "not pending" } };
    const what = str(p.op) + (p.text ? " " + quote(p.text) : "");
    if (op === "reject") {
      settle(p, "rejected", now);
      if (p.op === "retire") stillHolds(st, arr(p.targets));
      addActivity(st, "user", "proposal.reject", "Rejected a proposal: " + what, [p.id, ...arr(p.targets)], now, { op: str(p.op), text: str(p.text) });
      return;
    }
    if (op !== "accept") return bad("unknown op");
    // a new fact that waited (#184 P5): the drafts become facts
    if (p.op === "add") {
      const made = acceptAdd(st, p, now, line);
      if (!made.length) return bad("the proposal has no text");
      for (const f of st.facts) if (made.includes(f.id)) f.kept = true;
      settle(p, "accepted", now);
      addActivity(st, "user", "proposal.accept", "Accepted a proposal: " + what, [p.id, ...made], now, { op: "add", text: str(p.text) });
      return;
    }
    const targets = arr(p.targets).map((id) => st.facts.find((f) => f.id === id && f.status === "active"));
    if (!targets.length || targets.some((f) => !f)) {
      settle(p, "expired", now);
      return { status: 409, json: { error: "target gone" }, save: true };
    }
    const ids = [p.id, ...targets.map((f) => f.id)];
    if (p.op === "rewrite") {
      const text = cut(str(p.text), 300);
      if (!text) return bad("the proposal has no text");
      // the user chose this wording: the worker may only propose changes to it from now on
      rewriteFact(st, p, targets[0], text, now);
      targets[0].edited = true;
    } else if (p.op === "retire") {
      for (const f of targets) {
        f.status = "retired";
        f.pinned = false;
        f.updatedAt = now;
      }
    } else if (p.op === "merge") {
      const text = cut(str(p.text), 300);
      if (!text || targets.length < 2) return bad("a merge needs a text and two facts");
      const { merged } = mergeFacts(st, p, targets, text, now);
      ids.push(merged.id);
    } else if (p.op === "pin") {
      const err = pinFact(st, targets[0], str(b.replace), withChatConfig(cfg, st).pinLimit, now);
      if (err) return err;
    } else {
      return bad("unknown proposal");
    }
    settle(p, "accepted", now);
    addActivity(st, "user", "proposal.accept", "Accepted a proposal: " + what, ids, now, { op: str(p.op), text: str(p.text) });
  });
}

// ---------- read-only view (the Litopys section) ----------
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const LIST_LIMIT = 300;

/** The name a chat is about: its character, or its group. "" when neither can be read. */
function chatSubject(fsx, meta) {
  try {
    if (meta.groupId) {
      const g = readJson(fsx, "groups/" + meta.groupId + ".json", null);
      if (isObj(g) && g.name) return str(g.name);
    }
    if (meta.characterId) {
      const card = readJson(fsx, "characters/" + meta.characterId + "/card.json", null);
      if (isObj(card)) return str(card.name || (isObj(card.data) ? card.data.name : ""));
    }
  } catch {}
  return "";
}

/**
 * The worker line of a chat (M4a+): the generation in progress (the rebuild one while
 * rebuilding), the request in flight, the last chapter written, the scenes left and a state.
 * next: closed scenes left (counted fresh by the chat view, as of the last tick in the list).
 */
function workerView(st, line, next, beatAt, now, model) {
  if (!st) return null;
  const gen = isObj(st.rebuild) ? st.rebuild : st;
  const w = isObj(gen.worker) ? gen.worker : {};
  const left = Number.isFinite(next) ? next : isObj(gen.queue) ? Number(gen.queue.next) || 0 : 0;
  const out = { lastRunAt: Number(w.lastRunAt) || 0, ok: w.ok !== false, next: left, ...workerState(gen, left, beatAt, now) };
  if (isObj(w.lastScene)) {
    out.lastScene = { from: str(w.lastScene.from), to: str(w.lastScene.to) };
    if (line) {
      // message numbers (1-based) when the messages are still in the chat, else 0
      out.lastScene.fromNo = line.findIndex((m) => m.id === out.lastScene.from) + 1;
      out.lastScene.toNo = line.findIndex((m) => m.id === out.lastScene.to) + 1;
    }
  }
  if (w.lastProgressAt) out.lastProgressAt = Number(w.lastProgressAt) || 0;
  if (isObj(gen.inFlight)) {
    const f = gen.inFlight;
    out.inFlight = { from: str(f.from), to: str(f.to), since: Number(f.since) || 0, fromNo: Number(f.fromNo) || 0, toNo: Number(f.toNo) || 0 };
    if (line) {
      const i = line.findIndex((m) => m.id === f.from);
      const j = line.findIndex((m) => m.id === f.to);
      if (i >= 0) out.inFlight.fromNo = i + 1;
      if (j >= 0) out.inFlight.toNo = j + 1;
    }
  }
  if (gen !== st) out.rebuild = true;
  if (w.error) out.error = str(w.error);
  if (Number.isFinite(w.ms)) out.ms = w.ms;
  if (isObj(w.facts)) out.facts = { got: Number(w.facts.got) || 0, added: Number(w.facts.added) || 0, skipped: Number(w.facts.skipped) || 0 };
  if (w.retryAt) out.retryAt = Number(w.retryAt) || 0;
  // #691: scenes the model would not write, waiting for a Retry
  const refused = refusedView(gen, line, model);
  if (refused.length) out.refused = refused;
  return out;
}

function beatAt(fsx) {
  const b = readJson(fsx, BEAT_FILE, null);
  return isObj(b) ? Number(b.at) || 0 : 0;
}

/** { why: { code: n } } for the pending proposals that carry a reason, or {} when none does. */
function whyCounts(proposals) {
  const why = {};
  for (const p of arr(proposals)) if (isObj(p) && p.status === "pending" && str(p.why)) why[str(p.why)] = (why[str(p.why)] || 0) + 1;
  return Object.keys(why).length ? { why } : {};
}

/** GET /litopys/chats: every chat with its Litopys counts. Reads only. */
export function listChatsView(fsx) {
  let files = [];
  try {
    files = fsx.list("chats") || [];
  } catch {}
  const items = [];
  const beatTime = beatAt(fsx);
  const now = Date.now();
  const links = loadLinks(fsx);
  for (const f of files) {
    if (!f.endsWith(".meta.json")) continue;
    const id = f.slice(0, -10);
    if (!SAFE_ID.test(id)) continue;
    const meta = readJson(fsx, "chats/" + f, null);
    if (!isObj(meta) || meta.temporary) continue;
    const st = loadChatFile(fsx, id);
    items.push({
      id,
      title: str(meta.title) || id,
      name: chatSubject(fsx, meta),
      // M4c: the map of chats draws forks as lines
      parentChatId: SAFE_ID.test(str(meta.parentChatId)) ? str(meta.parentChatId) : null,
      // 0.9.2: the earlier chat this one continues (a link the user drew), drawn solid on the map
      continues: links[id] ? links[id].from : null,
      updatedAt: Number(meta.updatedAt) || 0,
      hasData: !!st,
      chapters: st ? st.chapters.length : 0,
      facts: st ? st.facts.filter((x) => x.status === "active").length : 0,
      proposals: st ? st.proposals.filter((x) => x.status === "pending").length : 0,
      // #184 P5: why they wait, by reason (only the ones that have one)
      ...(st ? whyCounts(st.proposals) : {}),
      worker: workerView(st, null, undefined, beatTime, now),
    });
  }
  items.sort((a, b) => b.updatedAt - a.updatedAt);
  return { items: items.slice(0, LIST_LIMIT), total: items.length };
}

/** GET /litopys/chat?chatId=: one chat's chapters, facts, proposals, scene and worker. null = no such chat. */
export function chatView(fsx, chatId) {
  if (!SAFE_ID.test(chatId)) return null;
  const rc = readChat(fsx, chatId);
  if (!rc) return null;
  const line = activeLine(rc.msgs);
  const st = loadChatFile(fsx, chatId);
  const globalCfg = loadConfig(fsx);
  const cfg = withChatConfig(globalCfg, st);
  const gen = st ? (isObj(st.rebuild) ? st.rebuild : st) : null;
  const model = litModel(cfg, rc.meta);
  const next = gen ? countWork(gen, line, readDash(fsx, chatId), cfg, model) : 0;
  const chapters = [];
  for (const ch of st ? st.chapters : []) {
    const r = rangeOf(ch, line);
    chapters.push({
      id: ch.id,
      from: str(ch.from),
      to: str(ch.to),
      label: str(ch.label),
      text: str(ch.text),
      kind: ch.kind || "scene",
      count: Number(ch.count) || 0,
      fromNo: r.orphan ? 0 : r.fromIdx + 1,
      toNo: r.orphan ? 0 : r.toIdx + 1,
      place: ch.place ? str(ch.place) : undefined,
      at: Number(ch.at) || 0,
      stale: ch.stale === true,
      edited: ch.edited === true,
      ...(ch.marked === true ? { marked: true } : {}),
      ...(Array.isArray(ch.views) && ch.views.length ? { views: ch.views } : {}),
      ...(Array.isArray(ch.cast) && ch.cast.length ? { cast: ch.cast } : {}),
    });
  }
  return {
    chatId,
    title: str(rc.meta.title) || chatId,
    name: chatSubject(fsx, rc.meta),
    messages: line.length,
    hasData: !!st,
    migrated: st ? st.migrated : false,
    chapters,
    facts: st ? st.facts : [],
    // turning points (#288)
    turns: st ? st.turns : [],
    proposals: st ? st.proposals : [],
    habits: st ? st.habits.filter((k) => k.status !== "rejected") : [],
    scene: st ? st.scene : { openFrom: null },
    sceneFromNo: st && st.scene && st.scene.openFrom ? line.findIndex((m) => m.id === st.scene.openFrom) + 1 : 0,
    worker: workerView(st, line, next, beatAt(fsx), Date.now(), model),
    activity: st ? st.activity : [],
    // M4a: scenes the user deleted and kept out of the record, as message numbers
    marks: st ? markRanges(line, st.marks).map((x) => ({ id: x.id, fromNo: x.fromIdx + 1, toNo: x.toIdx + 1, ...(x.title ? { title: x.title } : {}) })) : [],
    skipped: st ? skipRanges(st, line).map((x) => ({ fromNo: x.fromIdx + 1, toNo: x.toIdx + 1 })) : [],
    pinLimit: cfg.pinLimit,
    // #122: what this chat sets for itself, and what the Library settings give every other chat (the panel shows the second as the placeholder)
    chatConfig: st ? cleanChatConfig(st.config) : {},
    globalConfig: pickChatSettings(globalCfg),
    rev: st ? st.rev : 0,
    // M4d: arcs over older chapters, and the merge offer / the merge in progress
    arcs: arcsView(st, line),
    arcState: arcStateView(st, line, cfg, Date.now()),
    consolidate: consolidateView(st),
    sceneSuggest: sceneSuggestView(st, line),
    ...chatViewExtras(fsx, chatId, st, line),
  };
}

/** M3 additions to one chat's view: the cut, the last insert and how many scenes a rebuild would take. */
function chatViewExtras(fsx, chatId, st, line) {
  const cfg = withChatConfig(loadConfig(fsx), st);
  const count = st ? cutCount(st, line, cfg) : 0;
  const lastInsert = readJson(fsx, INSERT_DIR + chatId + ".json", null);
  return {
    cut: { count, upTo: count > 0 ? line[count - 1].id : null },
    lastInsert: isObj(lastInsert) ? lastInsert : null,
    rebuildScenes: findScenes(line, readDash(fsx, chatId), cfg, st ? st.marks : []).filter((x) => x.closed).length,
    // a rebuild in progress: chapters the new generation has so far, and when it began
    rebuilding: st && isObj(st.rebuild) ? { chapters: arr(st.rebuild.chapters).length, startedAt: Number(st.rebuild.startedAt) || 0 } : null,
  };
}

export function handleRoute(req, host) {
  const fsx = host && host.fs ? host.fs : null;
  if (!fsx) return null;
  const path = String(req.path || "").split("?")[0];
  if (path === "/litopys/chats" && req.method === "GET") {
    return { status: 200, json: listChatsView(fsx) };
  }
  if (path === "/litopys/chat" && req.method === "GET") {
    const view = chatView(fsx, String((req.query && req.query.chatId) || ""));
    if (!view) return { status: 404, json: { error: "chat not found" } };
    return { status: 200, json: view };
  }
  // the config answers carry `custom`: which prompts differ from the default
  // `helperModel` is the app's setting (#570), read into the config for the workers: the route answers only Litopys's own
  if (path === "/litopys/config" && req.method === "GET") {
    const { helperModel: _app, ...cfg } = loadConfig(fsx);
    return { status: 200, json: { ...cfg, custom: customPrompts(fsx) } };
  }
  if (path === "/litopys/config" && req.method === "PUT") {
    const { helperModel: _app, ...cfg } = patchConfig(fsx, req.body || {});
    return { status: 200, json: { ...cfg, custom: customPrompts(fsx) } };
  }
  if (path === "/litopys/rebuild" && req.method === "POST") {
    const body = isObj(req.body) ? req.body : {};
    const res = rebuildChat(fsx, str(body.chatId), loadConfig(fsx));
    if (!res) return { status: 404, json: { error: "chat not found" } };
    if (res.busy) return { status: 409, json: { error: "busy, try again" } };
    if (res.none) return { status: 409, json: { error: "No scene is closed yet, so there is nothing to rebuild from and the record is untouched. Litopys sees these " + res.messages + " messages as one scene still going. A scene closes when the Dashboard sees a new place or a long jump in time; you can also close one by hand: message menu, Save as a scene.", none: true } };
    return { status: 200, json: res };
  }
  if (path === "/litopys/messages" && req.method === "GET") return messagesView(fsx, req.query || {});
  if (path === "/litopys/search" && req.method === "GET") return searchView(fsx, req.query || {});
  if (path === "/litopys/portraits" && req.method === "GET") return { status: 200, json: loadPortraits(fsx) };
  if (path === "/litopys/portraits" && req.method === "POST") return portraitRoute(fsx, req.body);
  if (path === "/litopys/carries" && req.method === "GET") return carriesRoute(fsx, req.query || {});
  if (path === "/litopys/trace" && req.method === "GET") return traceRoute(fsx, req.query || {});
  if (path === "/litopys/fired" && req.method === "GET") return firedRoute(fsx, req.query || {});
  if (path === "/litopys/vectors" && (req.method === "GET" || req.method === "POST")) return vectorsRoute(req, fsx);
  if (path === "/litopys/book" && (req.method === "GET" || req.method === "POST")) return bookRoute(req, fsx);
  if (path === "/litopys/shelf" && (req.method === "GET" || req.method === "POST")) return shelfRoute(req, fsx);
  if (path === "/litopys/card-memory" && ["GET", "PUT", "DELETE"].includes(req.method)) return cardMemoryRoute(req, fsx, "card");
  if (path === "/litopys/memory" && ["GET", "PUT", "DELETE"].includes(req.method)) return cardMemoryRoute(req, fsx);
  if (path === "/litopys/memory/preview" && req.method === "POST") return cardMemoryPostRoute(req, fsx, "preview");
  if (path === "/litopys/memory/import" && req.method === "POST") return cardMemoryPostRoute(req, fsx, "import");
  if (path === "/litopys/links" && req.method === "GET") return { status: 200, json: { links: loadLinks(fsx) } };
  if (path === "/litopys/links" && req.method === "POST") return linkRoute(fsx, req.body);
  if (path === "/litopys/facts" && req.method === "POST") return factRoute(fsx, req.body);
  if (path === "/litopys/turns" && req.method === "POST") return turnRoute(fsx, req.body);
  if (path === "/litopys/chapters" && req.method === "POST") return chapterRoute(fsx, req.body);
  if (path === "/litopys/scenes" && req.method === "POST") return sceneRoute(fsx, req.body);
  if (path === "/litopys/chat-config" && req.method === "POST") return chatConfigRoute(fsx, req.body);
  if (path === "/litopys/arcs" && req.method === "POST") return arcRoute(fsx, req.body);
  if (path === "/litopys/consolidate" && req.method === "POST") return consolidateRoute(fsx, req.body);
  if (path === "/litopys/story-summary" && req.method === "POST") return summaryRoute(fsx, req.body);
  if (path === "/litopys/proposals" && req.method === "POST") return proposalRoute(fsx, req.body);
  if (path === "/litopys/habits" && req.method === "POST") return chatHabitRoute(fsx, req.body);
  if (path === "/litopys/config/prompts" && req.method === "DELETE") {
    const key = req.query && typeof req.query.key === "string" ? req.query.key : "";
    const { helperModel: _app, ...cfg } = resetPrompts(fsx, key);
    return { status: 200, json: { ...cfg, custom: customPrompts(fsx) } };
  }
  return null;
}

// ---------- the card's long memory (memory bridge, #102) ----------
// characters/<cardId>/memory.json: the habits kept on the card. It once held the stories the character remembered
// (snapshots imported from a chat); since #492 the card has no stories: the ones already in a file stay there, are
// read back unchanged on every save and are sent nowhere. Never in card.json or the card's export.
const CARD_MEMORY_TOKENS = 400;
const IMPORT_TOP = { facts: 9 };
const IMPORT_LIST = 30;
const memoryPath = (cardId) => "characters/" + cardId + "/memory.json";

function cardOf(fsx, cardId) {
  return SAFE_ID.test(cardId) ? readJson(fsx, "characters/" + cardId + "/card.json", null) : null;
}

// ---------- persona and world memory (issue #99): the same file and the same rules, a different owner ----------
// A persona's memory is memory/personas/<id>.json, a saved World DM world's is memory/worlds/<id>.json. Same shape
// as a card's (stories imported from chats, kept with a copy of the chat's title), but only the story and its facts:
// no habits, no per-character notes. A chat takes them in on its own (meta.memory.persona / .world): off until then.
const MEMORY_KINDS = ["card", "persona", "world"];
const OWNER_TOKENS = { card: CARD_MEMORY_TOKENS, persona: 300, world: 300 };
const WORLD_LIB_ID = /^w-[a-z0-9]{4,40}$/;
const PERSONA_MEMORY_RULE = "a character who was there recognises these when reminded or asked, and does not bring them up unprompted; a character who has not met them before this story knows none of it.";
const WORLD_MEMORY_RULE = "this is the established history of the world; keep it true, and do not retell it unprompted.";
const memoryFile = (kind, id) => (kind === "persona" ? "memory/personas/" + id + ".json" : kind === "world" ? "memory/worlds/" + id + ".json" : memoryPath(id));
const docName = (doc) => str(isObj(doc) ? doc.name || (isObj(doc.data) ? doc.data.name : "") : "");

/** The owner of a memory: { kind, id, doc, name, names } or null when it does not exist (a deleted persona or world). */
function ownerOf(fsx, kind, id) {
  if (!SAFE_ID.test(str(id))) return null;
  let doc = null;
  if (kind === "card") doc = cardOf(fsx, id);
  else if (kind === "persona") doc = readJson(fsx, "personas/" + id + ".json", null);
  else if (kind === "world" && WORLD_LIB_ID.test(id)) doc = readJson(fsx, "world/library/" + id + ".json", null);
  if (!isObj(doc)) return null;
  const names = kind === "card" ? cardNamesOf(doc) : new Set([docName(doc).toLowerCase()].filter(Boolean));
  return { kind, id, doc, name: docName(doc), names };
}

/** The persona a chat plays with now: its own pick, else the app's. */
function personaIdOf(fsx, meta) {
  const own = str(meta && meta.personaId);
  if (own) return own;
  const set = readJson(fsx, "settings.json", null);
  return isObj(set) ? str(set.personaId) : "";
}

/** The saved world a chat was started in (World DM state origin), or "". */
function worldIdOf(fsx, chatId) {
  if (!SAFE_ID.test(str(chatId))) return "";
  const st = readJson(fsx, "world/state/" + chatId + ".json", null);
  return isObj(st) && isObj(st.origin) && st.origin.kind === "library" ? str(st.origin.worldId) : "";
}

/** The names a card answers to: its own, and the characters of its Soul (a narrator card has several). */
function cardNamesOf(card) {
  const names = new Set();
  const add = (n) => {
    const s = str(n).toLowerCase();
    if (s) names.add(s);
  };
  if (isObj(card)) {
    add(card.name);
    if (isObj(card.data)) add(card.data.name);
    const soul = isObj(card.extensions) ? card.extensions.molfar_soul : null;
    for (const k of Object.keys(isObj(soul) && isObj(soul.characters) ? soul.characters : {})) add(k);
  }
  return names;
}

const HABITS_TOKENS = 250;
const HABIT_MAX = 30;
const HABIT_ORIGINS = new Set(["user", "molfar", "story"]);

/** A habit as the code reads it: a name, 1-6 lines of rule, an optional one-line `when`; null when it has no name or rule. */
function normalizeHabit(raw) {
  if (!isObj(raw) || !str(raw.id)) return null;
  const name = cut(str(raw.name).replace(/\s+/g, " "), 80);
  const rule = cut(
    str(raw.rule)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6)
      .join("\n"),
    700,
  );
  if (!name || !rule) return null;
  const from = isObj(raw.from) && (str(raw.from.chatId) || str(raw.from.title)) ? { chatId: str(raw.from.chatId), title: cut(str(raw.from.title), 120), at: Number(raw.from.at) || 0 } : null;
  return {
    id: str(raw.id),
    name,
    rule,
    when: cut(str(raw.when).replace(/\s+/g, " "), 160),
    on: raw.on !== false,
    origin: HABIT_ORIGINS.has(raw.origin) ? raw.origin : "user",
    state: raw.state === "proposed" ? "proposed" : "accepted",
    ...(from ? { from } : {}),
  };
}

/** The file as the code reads it; keys it does not know ride along (changes come later, #106). */
export function normalizeMemory(raw, kind = "card") {
  const m = isObj(raw) ? raw : {};
  const { sources: _s, inject: _i, v: _v, next: _n, habits: _k, nextHabit: _nk, skills: _ok, nextSkill: _onk, ...rest } = m;
  const items = (list, pick) => arr(list).filter((x) => isObj(x) && str(x.text)).map(pick);
  const sources = arr(m.sources)
    .filter((s) => isObj(s) && str(s.id))
    .map((s) => ({
      id: str(s.id),
      chatId: str(s.chatId),
      title: cut(str(s.title), 120),
      importedAt: Number(s.importedAt) || 0,
      on: s.on !== false,
      canon: s.canon === "separate" ? "separate" : "main",
      arc: cut(str(s.arc), 1500),
      facts: items(s.facts, (f) => ({ text: cut(str(f.text), 300), subject: cut(str(f.subject), 80) })),
      notes: items(s.notes, (n) => ({ who: cut(str(n.who), 80), how: ["saw", "heard", "guess"].includes(n.how) ? n.how : "saw", text: cut(str(n.text), 300) })),
      said: items(s.said, (x) => ({ who: cut(str(x.who), 80), text: cut(str(x.text), 300), kind: cut(str(x.kind), 20) || "other" })),
    }));
  const inj = isObj(m.inject) ? m.inject : {};
  const top = sources.reduce((n, s) => Math.max(n, Number(String(s.id).replace(/\D/g, "")) || 0), 0);
  const seen = new Set();
  // habits were called skills until 4.67.0: the old keys are read when the new ones are not there
  const habits = arr(m.habits ?? m.skills)
    .map(normalizeHabit)
    .filter((k) => k && !seen.has(k.id) && seen.add(k.id))
    .slice(0, HABIT_MAX);
  const topHabit = habits.reduce((n, k) => Math.max(n, Number(k.id.replace(/\D/g, "")) || 0), 0);
  return {
    ...rest,
    v: 1,
    next: Math.max(Number(m.next) || 0, top),
    nextHabit: Math.max(Number(m.nextHabit ?? m.nextSkill) || 0, topHabit),
    sources,
    habits,
    inject: {
      enabled: inj.enabled !== false,
      maxTokens: clamp(Math.round(Number(inj.maxTokens)) || OWNER_TOKENS[kind] || CARD_MEMORY_TOKENS, 100, 1500),
      habitsMaxTokens: clamp(Math.round(Number(inj.habitsMaxTokens ?? inj.skillsMaxTokens)) || HABITS_TOKENS, 50, 800),
    },
  };
}

export const loadMemory = (fsx, id, kind = "card") => normalizeMemory(readJson(fsx, memoryFile(kind, id), null), kind);
const saveMemory = (fsx, id, mem, kind = "card") => fsx.write(memoryFile(kind, id), JSON.stringify(mem, null, 2));

/** Whether a text is already said by one of the lines (a copy, a near copy, or contained in a longer line). */
function saidAlready(text, lines) {
  const n = normText(text);
  return arr(lines).some((l) => {
    const t = String(l);
    return (n.length > 12 && normText(t).includes(n)) || diceSimilarity(text, t) >= DICE_LIMIT;
  });
}

const rankFact = (f) => (f.pinned ? 100 : 0) + (f.weight === "key" ? 20 : f.weight === "important" ? 10 : 0) + (Number(f.updatedAt) || 0) / 1e14;

/** The chats a persona or a world can take a memory from, newest first: a persona's are the ones played with it,
 *  a world's the ones started in it. */
function cardChats(fsx, ownerId, mem, kind) {
  let files = [];
  try {
    files = fsx.list("chats").filter((f) => f.endsWith(".meta.json"));
  } catch {}
  const out = [];
  for (const f of files) {
    const id = f.replace(/\.meta\.json$/, "");
    const meta = readJson(fsx, "chats/" + f, null);
    if (!SAFE_ID.test(id) || !isObj(meta) || meta.temporary) continue;
    const mine = kind === "persona" ? personaIdOf(fsx, meta) === ownerId : worldIdOf(fsx, id) === ownerId;
    if (!mine) continue;
    const src = mem.sources.find((s) => s.chatId === id);
    out.push({ id, title: str(meta.title) || id, updatedAt: Number(meta.updatedAt) || 0, imported: src ? src.id : null });
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, 200);
}

/** What an import of this chat would take, before anything is written. A persona's or a world's memory only: a card has no stories (#492). */
export function previewImport(fsx, ownerId, chatId, kind) {
  if (kind !== "persona" && kind !== "world") return null;
  const owner = ownerOf(fsx, kind, ownerId);
  const rc = SAFE_ID.test(chatId) ? readChat(fsx, chatId) : null;
  if (!owner || !rc) return null;
  return previewShared(fsx, owner, loadMemory(fsx, ownerId, kind), chatId, rc);
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameMention = (name) => new RegExp("(^|[^\\p{L}\\p{N}])" + escapeRe(name) + "(?![\\p{L}\\p{N}])", "iu");


/**
 * The import preview of a persona's or a world's memory: the chat's story, and the facts that are about the owner.
 * A persona: facts whose subject is the persona (its name now, or the name the chat used) or whose text names it.
 * A world: facts about the world itself (subject "world" or type "world"). No notes, no said lines, no habits.
 */
function previewShared(fsx, owner, mem, chatId, rc) {
  const st = loadChatFile(fsx, chatId);
  const others = mem.sources.filter((s) => s.chatId !== chatId);
  const held = others.flatMap((s) => arr(s.facts).map((x) => x.text));
  let arc = "";
  if (st) {
    const arcs = arr(st.arcs).filter((a) => isObj(a) && str(a.text) && a.stale !== true);
    arc = arcs.length ? arcs.map((a) => str(a.text)).join(" ") : arr(st.chapters).slice(-3).map((c) => str(c.text)).filter(Boolean).join(" ");
  }
  arc = cut(arc, 1200);
  const userName = str(rc.meta.userName).toLowerCase();
  const mention = owner.kind === "persona" && owner.name.length >= 2 ? nameMention(owner.name) : null;
  const about = (f) => {
    const subj = str(f.subject).toLowerCase();
    if (owner.kind === "world") return subj === "world" || f.type === "world";
    return (!!subj && (owner.names.has(subj) || subj === userName)) || (!!mention && mention.test(str(f.text)));
  };
  const facts = (st ? st.facts : [])
    .filter((f) => isObj(f) && f.status === "active" && str(f.text) && (f.knownBy === "all" || f.knownBy === undefined) && about(f))
    .sort((a, b) => rankFact(b) - rankFact(a))
    .slice(0, IMPORT_LIST)
    .map((f, i) => {
      const dup = saidAlready(f.text, held) ? "memory" : null;
      return { id: str(f.id), text: str(f.text), subject: str(f.subject), weight: f.weight || null, dup, checked: !dup && i < IMPORT_TOP.facts };
    });
  const already = mem.sources.find((s) => s.chatId === chatId);
  return {
    kind: owner.kind,
    chat: { id: chatId, title: str(rc.meta.title) || chatId },
    already: already ? already.id : null,
    arc: arc ? { text: arc, tokens: estimateTokens(arc) } : null,
    facts,
    summary: st ? summaryView(st) : null,
  };
}

/** Write the chosen items as a source (a second import of the same chat refreshes that source). A persona's or a world's memory only. */
export function importChat(fsx, ownerId, chatId, sel, kind) {
  const prev = previewImport(fsx, ownerId, chatId, kind);
  if (!prev) return { status: 404, json: { error: "no such persona, world or chat" } };
  const facts = prev.facts.filter((x) => arr(sel.facts).map(str).includes(x.id));
  // the text the user settled on in the dialog (the model's summary, edited or not) replaces the one built from the record
  const own = typeof sel.arcText === "string" ? cut(sel.arcText.trim(), 1500) : "";
  const arc = sel.arc === false ? "" : own || (prev.arc ? prev.arc.text : "");
  if (!arc && !facts.length) return { status: 400, json: { error: "nothing selected to remember" } };
  const mem = loadMemory(fsx, ownerId, kind);
  const body = {
    chatId,
    title: prev.chat.title,
    importedAt: Date.now(),
    arc,
    facts: facts.map((f) => ({ text: f.text, subject: f.subject })),
    notes: [],
    said: [],
  };
  const at = mem.sources.findIndex((s) => s.chatId === chatId);
  if (at >= 0) mem.sources[at] = { ...mem.sources[at], ...body };
  else {
    mem.next += 1;
    mem.sources.push({ id: "s" + mem.next, on: true, canon: "main", ...body });
  }
  const out = normalizeMemory(mem, kind);
  saveMemory(fsx, ownerId, out, kind);
  return { status: 200, json: cardMemoryView(fsx, ownerId, out, kind) };
}

/** The memory of a persona or a world with the chats it can still take a story from, and what a new chat would receive. */
function cardMemoryView(fsx, ownerId, mem, kind = "card") {
  const owner = ownerOf(fsx, kind, ownerId);
  const card = owner && owner.doc;
  if (kind !== "card") {
    const block = cardMemoryText(mem, card, { exclude: new Set(), chosen: [], kind });
    return { kind, ownerId, name: owner ? owner.name : "", memory: mem, chats: cardChats(fsx, ownerId, mem, kind), tokens: block ? block.tokens : 0, budget: mem.inject.maxTokens };
  }
  // a card keeps habits only (#492): its stories are ignored, so there is no memory block to measure and no chat to take one from
  const habits = cardHabitsText(mem, card, { cardSentences: [], chosen: [] });
  return {
    kind,
    cardId: ownerId,
    memory: mem,
    habitsTokens: habits ? habits.tokens : 0,
    habitsBudget: mem.inject.habitsMaxTokens,
  };
}

// ---------- card habits (#106): short rule blocks for how a character acts ----------
const RULE_SENTENCES = (rule) => String(rule).split(SENTENCE_SPLIT).map((s) => s.trim()).filter((s) => s.length >= 12);

/**
 * The block of a character's habits: the ones that are on and accepted, in the order of the file (so the text
 * does not move between replies), until the budget is spent. A habit whose every sentence repeats the card's own
 * text or a line already in the prompt is left out and counted in `dupes`. Returns { text, tokens, dupes, habits } or null.
 */
export function cardHabitsText(mem, card, opts) {
  if (!isObj(card)) return null;
  const own = arr(opts.cardSentences);
  const lines = arr(opts.chosen);
  const name = str(card.name || (isObj(card.data) ? card.data.name : "")) || "the character";
  const head = "[Character habits: how " + name + " acts, from what happened in earlier stories. Follow these as habits, not as lines to quote:";
  const out = [];
  const used = [];
  let spent = estimateTokens(head + "]");
  let dupes = 0;
  const onCard = mem.habits.filter((k) => k.on && k.state === "accepted");
  // earned in this chat (opts.extra), after the card's own; one the card keeps already is not said twice
  const extra = arr(opts.extra).filter((k) => !onCard.some((c) => diceSimilarity(c.rule, k.rule) >= CHAT_HABIT_SAME));
  for (const k of [...mem.habits, ...extra]) {
    if (!k.on || k.state !== "accepted") continue;
    const sentences = RULE_SENTENCES(k.rule);
    if (sentences.length && sentences.every((s) => repeatsSource(s, own) || saidAlready(s, lines))) {
      dupes++;
      continue;
    }
    const line = "- " + k.name + ": " + k.rule.split("\n").join(" ") + (k.when ? " (When: " + k.when + ")" : "");
    const t = estimateTokens(line + "\n");
    if (spent + t > mem.inject.habitsMaxTokens) continue;
    spent += t;
    out.push(line);
    used.push(k.id);
  }
  if (!out.length) return null;
  const text = head + "\n" + out.join("\n") + "]";
  return { text, tokens: estimateTokens(text), dupes, habits: used };
}

// ---------- habits a character earns in a chat (#106) ----------
// The chapter worker reports habits a character showed in a scene. A first sighting is only a candidate
// ("proposed"); seen in `habitsEarnAfter` different chapters it is earned ("active") and starts to act in this chat.
// The user can switch one off, accept it early, edit it, reject it, or keep it on the card (where it acts in every
// chat of the card). A rejected one stays as a tombstone so it does not come back.
const CHAT_HABIT_MAX = 12;
const CHAT_HABIT_NEW_PER_CHAPTER = 2;
const CHAT_HABIT_SAME = 0.6;

const habitRule = (v) =>
  cut(
    str(v)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6)
      .join("\n"),
    700,
  );

/**
 * The lines of a card that already say how the character acts (#270): a labelled line ("Quirks: ...", "Under stress: ...",
 * "Body language: ...") from the description or personality. (Free sentences such as "she always ..." are left out: on real
 * cards they were mostly instructions to the writer, not habits.) The worker is shown these as "Already on the card":
 * without them it earned "adjusts her hair clip when thinking" a second time, in other words, which no text comparison
 * after the fact separates from a new habit (real chats: repeats and new habits both sit at 0.3 to 0.45 by Dice).
 */
const CARD_BEHAVIOUR_LABEL = /(quirk|habit|mannerism|\btics?\b|\btells?\b|stress|pressure|body language|reaction|coping|peeve|nervous|anxious|embarrass|fluster|\bangry\b|\banger\b|\u043f\u0440\u0438\u0432\u044b\u0447|\u043f\u0440\u0438\u0447\u0443\u0434|\u043c\u0430\u043d\u0435\u0440|\u0441\u0442\u0440\u0435\u0441\u0441|\u0437\u0432\u0438\u0447\u043a|\u0434\u0438\u0432\u0430\u0446\u0442\u0432|\u0440\u0435\u0430\u043a\u0446)/i;
export function cardBehaviourLines(card, limit = 6) {
  if (!isObj(card)) return [];
  const out = [];
  const seen = new Set();
  const add = (s) => {
    const t = cut(s.replace(/\s+/g, " ").trim(), 200);
    const k = t.toLowerCase();
    if (t.length < 12 || seen.has(k) || out.length >= limit) return;
    seen.add(k);
    out.push(t);
  };
  for (const field of ["description", "personality"]) {
    for (const raw of str(card[field]).split(/\r?\n/)) {
      const line = raw.replace(/^[\s>*#\-\u2022]+/, "").replace(/\*\*/g, "").trim();
      const m = /^([^:\n]{2,32}):\s*(\S.*)$/.exec(line);
      if (m && CARD_BEHAVIOUR_LABEL.test(m[1])) add(line);
    }
  }
  return out;
}

/**
 * What the chat's card(s) already say about how the character acts: the habits the user accepted on the card, then the card's
 * own behaviour lines (#270). A habit the card keeps is not earned a second time. In a group each line carries its card's name.
 */
export function cardHabitRules(fsx, meta) {
  const ids = [];
  if (meta && meta.groupId) for (const id of arr((readJson(fsx, "groups/" + str(meta.groupId) + ".json", null) || {}).memberIds)) ids.push(str(id));
  else if (meta && meta.characterId) ids.push(str(meta.characterId));
  const out = [];
  const lines = [];
  for (const id of ids) {
    if (!SAFE_ID.test(id)) continue;
    for (const k of loadMemory(fsx, id).habits) if (k.state === "accepted") out.push(k.rule);
    const card = readJson(fsx, "characters/" + id + "/card.json", null);
    const tag = ids.length > 1 && isObj(card) && str(card.name) ? str(card.name) + " - " : "";
    for (const l of cardBehaviourLines(card, ids.length > 1 ? 4 : 6)) lines.push(tag + l);
  }
  return [...out, ...lines];
}

/** The names the player's character goes by in a chat: the chat's `userName`, the persona record's name, the names on the player's own messages of the scene (#270). */
export function userCharacterNames(fsx, meta, line, scene) {
  const out = new Set();
  const add = (n) => {
    const s = str(n).trim();
    if (s) out.add(s);
  };
  add(meta && meta.userName);
  add(helperNames(fsx, meta).user);
  if (scene) for (let i = scene.fromIdx; i <= scene.toIdx; i++) if (line[i] && line[i].role === "user") add(line[i].name);
  return [...out];
}

/**
 * Is `who` the player's character (#270)? The player's name in a chat is often short (`Kael`) while the worker writes the full
 * story name (`Kael Vorn`), so besides an exact match every word of one name found in the other counts. A name that is a
 * card of this chat (`c.isCardName`) never counts: a persona `Anna` must not swallow the character `Anna Petrova`.
 * `c.userNames` = the persona's names (chat meta, persona record, the names on the player's messages); `c.userName` is read too.
 */
export function isUserCharacter(who, c) {
  const words = (n) => str(n).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const w = words(who);
  if (!w.length) return false;
  const names = [...arr(c && c.userNames), c && c.userName].map(words).filter((x) => x.length);
  if (!names.length) return false;
  const exact = names.some((n) => n.join(" ") === w.join(" "));
  if (exact) return true;
  if (c && typeof c.isCardName === "function" && c.isCardName(str(who))) return false;
  return names.some((n) => (n.length < w.length ? n.every((x) => w.includes(x)) : w.every((x) => n.includes(x))));
}

/**
 * Apply the worker's `habits` list to the chat record. `c` = { now, chapterId, earnAfter, userName, userNames, isCardName, sources, cardRules }.
 * Returns { added, reinforced, earned }.
 */
export function applyHabits(st, list, c) {
  const res = { added: 0, reinforced: 0, earned: 0, addedList: [], earnedList: [], got: 0, repeatsCard: 0, over: 0, user: 0 };
  st.habits = arr(st.habits);
  st.counters.habit = Number(st.counters.habit) || 0;
  let fresh = 0;
  for (const op of arr(list).slice(0, 6)) {
    if (!isObj(op)) continue;
    res.got++;
    const evidence = cut(str(op.evidence), 200);
    let target = null;
    const rid = str(op.reinforce || op.id);
    if (rid) target = st.habits.find((k) => k.id === rid && k.status !== "rejected") || null;
    // a habit the player's character already carries from before (#270) is not counted again
    if (target && isUserCharacter(str(target.who), c)) {
      res.user++;
      continue;
    }
    if (!target) {
      const who = cut(str(op.who), 80);
      const name = cut(str(op.name).replace(/\s+/g, " "), 80);
      const rule = habitRule(op.rule);
      if (!who || !name || !rule) continue;
      if (isUserCharacter(who, c)) {
        res.user++;
        continue;
      }
      const same = st.habits.find((k) => str(k.who).toLowerCase() === who.toLowerCase() && diceSimilarity(k.rule, rule) >= CHAT_HABIT_SAME);
      if (same) {
        // seen again, said in other words; one the user rejected does not come back
        if (same.status === "rejected") continue;
        target = same;
      } else {
        if (repeatsSource(rule, c.sources) || repeatsCardText(rule, c.sources) || arr(c.cardRules).some((r) => diceSimilarity(r, rule) >= CHAT_HABIT_SAME)) {
          res.repeatsCard++;
          continue;
        }
        if (fresh >= CHAT_HABIT_NEW_PER_CHAPTER || st.habits.filter((k) => k.status !== "rejected").length >= CHAT_HABIT_MAX) {
          res.over++;
          continue;
        }
        const made = {
          id: "k" + ++st.counters.habit,
          who,
          name,
          rule,
          when: cut(str(op.when).replace(/\s+/g, " "), 160),
          status: "proposed",
          on: true,
          seen: 1,
          chapters: [c.chapterId],
          evidence: evidence ? [{ text: evidence, chapter: c.chapterId }] : [],
          origin: "chapter",
          at: c.now,
          updatedAt: c.now,
        };
        st.habits.push(made);
        fresh++;
        res.added++;
        res.addedList.push(made);
        // a bar of one sighting is already earned
        if (made.seen >= c.earnAfter) {
          made.status = "active";
          made.earnedAt = c.now;
          res.earned++;
          res.earnedList.push(made);
          res.addedList.pop();
        }
        continue;
      }
    }
    // a rewrite of the same chapter is not a second sighting
    if (arr(target.chapters).includes(c.chapterId)) continue;
    target.chapters = [...arr(target.chapters), c.chapterId];
    target.seen = target.chapters.length;
    if (evidence) target.evidence = [...arr(target.evidence), { text: evidence, chapter: c.chapterId }].slice(-3);
    target.updatedAt = c.now;
    res.reinforced++;
    if (target.status === "proposed" && target.seen >= c.earnAfter) {
      target.status = "active";
      target.earnedAt = c.now;
      res.earned++;
      res.earnedList.push(target);
    }
  }
  // tombstones make room first
  while (st.habits.length > 3 * CHAT_HABIT_MAX) {
    const i = st.habits.findIndex((k) => k.status === "rejected");
    st.habits.splice(i >= 0 ? i : 0, 1);
  }
  return res;
}

/** The habits of this chat that act now for a card: earned, switched on, said by one of the card's names. */
function chatHabitsFor(fsx, chatId, card) {
  const st = SAFE_ID.test(str(chatId)) ? loadChatFile(fsx, chatId) : null;
  if (!st) return [];
  const names = cardNamesOf(card);
  return st.habits
    .filter((k) => k.status === "active" && k.on !== false && names.has(str(k.who).toLowerCase()))
    .map((k) => ({ id: "c" + k.id, name: k.name, rule: k.rule, when: str(k.when), on: true, state: "accepted" }));
}

/** The card whose turn it is: in a group only the speaker's own card talks. */
function cardOfReply(fsx, meta, speakerName) {
  let ids = [];
  const grouped = !!str(meta.groupId);
  if (grouped) ids = arr((readJson(fsx, "groups/" + str(meta.groupId) + ".json", null) || {}).memberIds).map(str);
  else if (str(meta.characterId)) ids = [str(meta.characterId)];
  for (const id of ids) {
    const c = cardOf(fsx, id);
    if (isObj(c) && (!grouped || cardNamesOf(c).has(str(speakerName).toLowerCase()))) return { card: c, cardId: id };
  }
  return null;
}

/**
 * The names that are no character of their own to remember a scene: those that voice the story (a group in narrator
 * mode speaks as the group), and another spelling of a card's own character (the Soul keyed "Sina" for the card
 * "Sina Rose": the Dashboard may list both, the scene has one person).
 */
function narratorNames(fsx, meta) {
  const out = ["Narrator"];
  const gid = str(meta && meta.groupId);
  const g = gid && SAFE_ID.test(gid) ? readJson(fsx, "groups/" + gid + ".json", null) : null;
  if (isObj(g) && g.generationMode === "narrator" && str(g.name)) out.push(str(g.name));
  const ids = [str(meta && meta.characterId), ...(isObj(g) ? arr(g.memberIds).map(str) : [])].filter(Boolean);
  for (const id of ids) {
    const card = cardOf(fsx, id);
    const own = isObj(card) ? str(card.name).toLowerCase() : "";
    const souls = isObj(card) && isObj(card.extensions) && isObj(card.extensions.molfar_soul) ? card.extensions.molfar_soul.characters : null;
    if (!own || !isObj(souls)) continue;
    for (const [key, soul] of Object.entries(souls)) {
      const forms = [key, ...(isObj(soul) ? arr(soul.aliases) : [])].map(str).filter(Boolean);
      if (forms.some((f) => f.toLowerCase() === own)) out.push(...forms.filter((f) => f.toLowerCase() !== own));
    }
  }
  return out;
}

/**
 * Whose recollections this reply carries (#99): a group in narrator mode and a narrator card voice several
 * characters, so the reply carries all of theirs; otherwise only the speaking card's own. Names are lower case.
 */
function recollectors(fsx, meta, speakerName) {
  const gid = str(meta && meta.groupId);
  const g = gid && SAFE_ID.test(gid) ? readJson(fsx, "groups/" + gid + ".json", null) : null;
  if (isObj(g) && g.generationMode === "narrator") {
    const names = new Set();
    for (const id of arr(g.memberIds).map(str)) for (const n of cardNamesOf(cardOf(fsx, id))) names.add(n);
    return { names, many: true, name: "" };
  }
  const hit = cardOfReply(fsx, meta, speakerName);
  if (hit) {
    const names = cardNamesOf(hit.card);
    return { names, many: names.size > 1, name: str(hit.card.name) };
  }
  return { names: new Set(), many: false, name: "" };
}

/**
 * The lower-case names of the one character this reply is spoken by (#184 P2), or null when it voices several (a
 * group in narrator mode, a narrator card) or the speaker is unknown: then the reply may use what anyone present knows.
 */
export function soleVoice(fsx, meta, speakerName) {
  const { names, many } = recollectors(fsx, meta, speakerName);
  return names.size && !many ? names : null;
}

/** The names of each member of a group whose members answer in turn (#694), or undefined: a chat with one card, or a group a narrator voices. */
export function speakersOf(fsx, meta) {
  const gid = str(meta && meta.groupId);
  const g = gid && SAFE_ID.test(gid) ? readJson(fsx, "groups/" + gid + ".json", null) : null;
  if (!isObj(g) || g.generationMode === "narrator") return undefined;
  const sets = arr(g.memberIds).map((id) => cardNamesOf(cardOf(fsx, str(id)))).filter((names) => names.size);
  return sets.length ? sets : undefined;
}

/** The room of the "what the character remembers" blocks, in tokens: the default and the range of `recollectBudget`. */
const RECOLLECT_TOKENS = 300;
const RECOLLECT_MIN = 100;
const RECOLLECT_MAX = 1500;

/** How many words in a row a recollection must share with a fact to count as telling it. */
const LEAK_WORDS = 4;
/**
 * #694: `(view, chapterId) => true` when a recollection repeats, four words in a row, a fact its owner does not know: one that is
 * kept secret, or one from another scene (what the person saw in this scene is theirs to remember, whatever the list of knowers
 * says). The words must hold two besides names and small words, and stand in no fact the person does know. Read each time, so a
 * recollection comes back when the person learns the fact.
 */
export function hiddenFrom(st, canon) {
  const key = keyOf(canon);
  const groups = canon && canon.groups ? canon.groups : null;
  const facts = arr(st && st.facts).filter((f) => isObj(f) && f.status === "active" && str(f.text));
  const runs = new Map();
  const wordsOf = (text) => normTextM3b(text).split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  const runsOf = (f) => {
    if (runs.has(f)) return runs.get(f);
    const names = nameStems(str(f.text), [f.subject, ...(Array.isArray(f.knownBy) ? f.knownBy : [])].flatMap((n) => str(n).split(/\s+/)));
    const words = wordsOf(f.text);
    const out = new Set();
    for (let i = 0; i + LEAK_WORDS <= words.length; i++) {
      const run = words.slice(i, i + LEAK_WORDS);
      if (new Set(wordTokensM3b(run.join(" ")).map(wordStemM3b).filter((w) => !names.has(w))).size >= 2) out.add(run.join(" "));
    }
    runs.set(f, out);
    return out;
  };
  return (view, chapterId) => {
    const who = key(view.who);
    const asWho = new Set([who, ...(groups ? groups.tokensFor(new Set([who])) : [])]);
    const knows = (f) => !Array.isArray(f.knownBy) || key(f.subject) === who || f.knownBy.some((k) => asWho.has(key(k)));
    const hidden = facts.filter((f) => !knows(f) && (f.secret === true || !(isObj(f.src) && f.src.chapter === chapterId)));
    if (!hidden.length) return false;
    const words = wordsOf(view.text);
    const said = new Set();
    for (let i = 0; i + LEAK_WORDS <= words.length; i++) said.add(words.slice(i, i + LEAK_WORDS).join(" "));
    const told = hidden.flatMap((f) => [...runsOf(f)].filter((r) => said.has(r)));
    if (!told.length) return false;
    const own = new Set(facts.filter(knows).flatMap((f) => [...runsOf(f)]));
    return told.some((r) => !own.has(r));
  };
}

/**
 * The blocks "what the character remembers" (#99): the recollections the chapter worker wrote for the character (or,
 * for a narrator, for everyone it voices) of the scenes that have left the prompt, newest first, whole scenes, within
 * `budget` tokens (head and tail together). The newest scene goes to `tail`, next to the reply where it weighs most;
 * the older ones stay in `text`, above the history. Both stay the same between replies until a chapter closes or the
 * speaker changes. null when the chat has none for this reply.
 */
export function recollectionsFor({ fsx, meta, st, line, cut, speakerName, budget, canon }) {
  if (!st || !line.length) return null;
  const room = clamp(intOf(budget, RECOLLECT_TOKENS), RECOLLECT_MIN, RECOLLECT_MAX);
  const { names, many, name } = recollectors(fsx, meta, speakerName);
  if (!names.size) return null;
  const rows = [];
  const tells = hiddenFrom(st, canon);
  for (const ch of chaptersBeforeCut(st, line, cut)) {
    const mine = arr(ch.views).filter((x) => isObj(x) && str(x.text) && names.has(str(x.who).toLowerCase()) && !tells(x, ch.id));
    if (mine.length) rows.push({ ch, mine });
  }
  if (!rows.length) return null;
  const who = name || "this character";
  const head = many
    ? "[What each character remembers of earlier scenes (Litopys): their own view, in their own words, of what they saw, heard or were told, and how they felt about it. It is how they remember it, and it colours how they act now. The story record shows the narrator the whole of those scenes, but each character knows only their own part: never let one use what only another remembers or what only the record tells.]"
    : "[What " + who + " remembers of earlier scenes (Litopys): their own view, in their own words, of what they saw, heard or were told, and how they felt about it. It is how they remember it, and it colours how they act now. Where the story record tells more about those scenes, " + who + " knows only this part.]";
  const tailHead = many
    ? "[What each character remembers of the latest scene before these messages (Litopys): their own view, still fresh. Let it colour how they act now; never let one use what only another remembers.]"
    : "[What " + who + " remembers of the latest scene before these messages (Litopys): their own view, still fresh. Let it colour how they act now.]";
  const lineOf = (ch, v) => "- " + (str(ch.label) ? str(ch.label) + ": " : "") + (many ? str(v.who) + ": " : "") + str(v.text);
  const block = (header, list) => (list.length ? [header, ...list.flatMap((r) => r.mine.map((v) => lineOf(r.ch, v)))].join("\n") : "");
  const newest = rows[rows.length - 1];
  const older = [];
  const size = () => estimateTokens(block(tailHead, [newest])) + estimateTokens(block(head, older.slice().reverse()));
  // the newest scene always comes when it fits alone; then the older ones, newest first, whole scenes only
  if (size() > room) return null;
  for (const r of rows.slice(0, -1).reverse()) {
    older.push(r);
    if (size() > room) {
      older.pop();
      break;
    }
  }
  const text = block(head, older.slice().reverse());
  const tail = block(tailHead, [newest]);
  const tokens = (text ? estimateTokens(text) : 0) + estimateTokens(tail);
  const picked = [newest, ...older];
  return { text, tail, tokens, scenes: picked.length, who: [...new Set(picked.flatMap((r) => r.mine.map((v) => str(v.who))))] };
}

/** The habits block of this reply's card, or null. `chosen` = the lines the story already puts in the prompt. */
export function cardHabitsFor({ fsx, chatId, meta, speakerName, chosen }) {
  const hit = cardOfReply(fsx, meta, speakerName);
  if (!hit) return null;
  const mem = loadMemory(fsx, hit.cardId);
  // what this character earned in this chat acts here at once, before the user keeps it on the card
  const extra = chatId ? chatHabitsFor(fsx, chatId, hit.card) : [];
  if (!mem.habits.length && !extra.length) return null;
  const res = cardHabitsText(mem, hit.card, { cardSentences: sourceSentences(fsx, meta), chosen, extra });
  return res ? { ...res, cardId: hit.cardId } : null;
}

/** A code the app turns into its own language (the English text stays for Molfar and the log). */
const habitErrorCode = (err) =>
  err === "no such habit" ? "missing" : /at most/.test(err) ? "full" : /already there/.test(err) ? "repeat" : /needs a name/.test(err) ? "empty" : "";

/** Create or change one habit. `s` = { id?, name?, rule?, when?, on?, state?, origin?, from? }; returns an error text or null. */
function editHabit(mem, s) {
  const id = str(s.id);
  if (id) {
    const k = mem.habits.find((x) => x.id === id);
    if (!k) return "no such habit";
    const next = normalizeHabit({
      ...k,
      ...(s.name !== undefined ? { name: s.name } : {}),
      ...(s.rule !== undefined ? { rule: s.rule } : {}),
      ...(s.when !== undefined ? { when: s.when } : {}),
      ...(typeof s.on === "boolean" ? { on: s.on } : {}),
      // a proposal is confirmed here; nothing turns an accepted habit back into a proposal
      ...(s.state === "accepted" ? { state: "accepted" } : {}),
    });
    if (!next) return "a habit needs a name and a rule";
    mem.habits[mem.habits.indexOf(k)] = next;
    return null;
  }
  if (mem.habits.length >= HABIT_MAX) return "a card holds at most " + HABIT_MAX + " habits";
  const nextId = "k" + (mem.nextHabit + 1);
  const fresh = normalizeHabit({
    id: nextId,
    name: s.name,
    rule: s.rule,
    when: s.when,
    on: s.on !== false,
    origin: s.origin,
    state: s.state === "proposed" ? "proposed" : "accepted",
    from: s.from,
  });
  if (!fresh) return "a habit needs a name and a rule";
  // the same rule twice helps nobody (a proposal from a story often comes back)
  if (mem.habits.some((k) => diceSimilarity(k.rule, fresh.rule) >= DICE_LIMIT)) return "a habit with this rule is already there";
  mem.nextHabit += 1;
  mem.habits.push(fresh);
  return null;
}

/**
 * The block a persona's or a world's memory gives a reply: for each active source, its arc, then the strongest facts
 * (and the notes and said lines of an old source), in that order, until the budget is spent. `exclude` = chats whose
 * story the chat already carries (itself, its backstory chain); `chosen` = the lines Litopys and the Dashboard already
 * put in this prompt: a line that repeats one is left out. `kind` is "persona" or "world": a card's stories go in no prompt (#492).
 * Returns { text, tokens, dupes, sources } or null.
 */
export function cardMemoryText(mem, card, opts) {
  // a persona's or a world's memory only: a card's saved stories are sent nowhere (#492)
  if (!mem.inject.enabled || !isObj(card) || (opts.kind !== "persona" && opts.kind !== "world")) return null;
  const { exclude, chosen } = opts;
  const own = arr(opts.cardSentences);
  // the stories are one canon: a chat picks the whole memory, not its stories one by one
  const live = mem.sources.filter((s) => s.on && !(s.chatId && exclude.has(s.chatId)) && s.canon !== "separate");
  if (!live.length) return null;
  const lines = [...arr(chosen)];
  let dupes = 0;
  // a line goes in once: not in the story already, not in the card's own text, not from an earlier source
  const fresh = (text) => {
    if (saidAlready(text, lines) || repeatsSource(text, own)) {
      dupes++;
      return false;
    }
    lines.push(text);
    return true;
  };
  const name = str(card.name || (isObj(card.data) ? card.data.name : "")) || "the character";
  const head =
    opts.kind === "persona"
      ? "[What " + name + " (the player's character) has lived through in earlier stories (persona memory): " + PERSONA_MEMORY_RULE
      : "[What happened in " + name + " in earlier stories (world memory): " + WORLD_MEMORY_RULE;
  const out = [];
  const used = [];
  let spent = estimateTokens(head + "]");
  const room = mem.inject.maxTokens;
  const add = (text) => {
    const t = estimateTokens(text + "\n");
    if (spent + t > room) return false;
    spent += t;
    out.push(text);
    return true;
  };
  // arcs first, shortest first, so the most stories fit
  for (const s of [...live].sort((a, b) => a.arc.length - b.arc.length)) {
    if (s.arc && fresh(s.arc) && add((s.title ? s.title + ": " : "") + s.arc)) used.push(s.id);
  }
  for (const [label, list, fmt] of [
    ["Facts", "facts", (x) => x.text],
    ["Notes", "notes", (x) => x.text],
    ["Said", "said", (x) => x.kind + " “" + x.text + "”"],
  ]) {
    const picked = [];
    for (const s of live) {
      for (const x of s[list]) {
        if (!fresh(x.text)) continue;
        const line = fmt(x);
        if (spent + estimateTokens(line + "; ") > room) break;
        spent += estimateTokens(line + "; ");
        picked.push(line);
        if (!used.includes(s.id)) used.push(s.id);
      }
    }
    if (picked.length) out.push(label + ": " + picked.join("; ") + ".");
  }
  if (!out.length) return null;
  const text = head + "\n" + out.join("\n") + "]";
  return { text, tokens: estimateTokens(text), dupes, sources: used };
}

/** The story this chat already carries by itself: itself and the chats of its backstory chain (ids, and the same as an ordered set). */
function storyChain(fsx, chatId) {
  const exclude = new Set([chatId]);
  const links = loadLinks(fsx);
  const seen = new Set([chatId]);
  for (let cur = links[chatId] ? links[chatId].from : null; cur && !seen.has(cur) && seen.size <= CHAIN_MAX; cur = links[cur] ? links[cur].from : null) {
    seen.add(cur);
    exclude.add(cur);
  }
  return { exclude, seen };
}

/**
 * A persona's or a world's memory for this reply, or null: the chat must have taken it in (meta.memory.persona /
 * .world), the owner must still exist and hold a story. `chosen` = what is already in the prompt (the story so far,
 * the card's memory block); a line that repeats one of those, the chat's carried-in notes or the owner's own text is left out.
 */
export function ownerMemoryFor({ fsx, kind, chatId, meta, chosen, dash }) {
  const mc = isObj(meta && meta.memory) ? meta.memory : {};
  if (mc[kind] !== true) return null;
  const id = kind === "persona" ? personaIdOf(fsx, meta) : worldIdOf(fsx, chatId);
  const owner = id ? ownerOf(fsx, kind, id) : null;
  if (!owner) return null;
  const mem = loadMemory(fsx, id, kind);
  if (!mem.sources.length) return null;
  const { exclude, seen } = storyChain(fsx, chatId);
  // same stable comparison set as the card's block: the prompt cache needs a text that does not move between replies
  const stableFacts = [...seen].flatMap((cid) => arr((loadChatFile(fsx, cid) || {}).facts).filter((f) => isObj(f) && f.status === "active").map((f) => str(f.text)));
  const carried = [];
  for (const bag of [dash && dash.notebook, dash && dash.said]) {
    for (const list of Object.values(isObj(bag) ? bag : {})) for (const n of arr(list)) if (isObj(n) && n.src === "inherit") carried.push(str(n.text));
  }
  const ownText = [str(owner.doc.description), str(owner.doc.scenario)].flatMap((t) => t.split(SENTENCE_SPLIT)).map((t) => t.trim()).filter((t) => t.length >= 12);
  const own = [...sourceSentences(fsx, meta), ...ownText];
  const res = cardMemoryText(mem, owner.doc, { exclude, chosen: [...arr(chosen), ...stableFacts, ...carried].filter(Boolean), cardSentences: own, kind });
  return res ? { ...res, ownerId: id, kind, name: owner.name } : null;
}

function cardMemoryRoute(req, fsx, fixedKind) {
  const method = req.method;
  const q = req.query || {};
  const b = isObj(req.body) ? req.body : {};
  const src = method === "GET" || method === "DELETE" ? q : b;
  // /litopys/card-memory is the card's; /litopys/memory names its owner (kind: card|persona|world, id)
  const kind = fixedKind || (MEMORY_KINDS.includes(str(src.kind)) ? str(src.kind) : "card");
  const cardId = str(fixedKind ? src.cardId : src.id || src.cardId);
  if (!ownerOf(fsx, kind, cardId)) return { status: 404, json: { error: "no such " + kind } };
  if (kind !== "card" && (isObj(b.habit) || str(q.habitId))) return { status: 400, json: { error: "only a card has habits" } };
  // the stories a card once kept are ignored and left in the file (#492): nothing reads, edits or removes them here
  if (kind === "card" && (isObj(b.source) || str(q.sourceId))) return { status: 400, json: { error: "a card keeps no stories" } };
  const loadMem = () => loadMemory(fsx, cardId, kind);
  const saveMem = (m) => saveMemory(fsx, cardId, m, kind);
  const view = (m) => cardMemoryView(fsx, cardId, normalizeMemory(m, kind), kind);
  if (method === "GET") return { status: 200, json: cardMemoryView(fsx, cardId, loadMem(), kind) };
  if (method === "PUT") {
    const mem = loadMem();
    if (isObj(b.inject)) {
      if (typeof b.inject.enabled === "boolean") mem.inject.enabled = b.inject.enabled;
      if (Number.isFinite(Number(b.inject.maxTokens))) mem.inject.maxTokens = clamp(Math.round(Number(b.inject.maxTokens)), 100, 1500);
      if (b.inject.habitsMaxTokens !== undefined && Number.isFinite(Number(b.inject.habitsMaxTokens))) mem.inject.habitsMaxTokens = clamp(Math.round(Number(b.inject.habitsMaxTokens)), 50, 800);
    }
    if (isObj(b.habit)) {
      const err = editHabit(mem, b.habit);
      if (err) return { status: err === "no such habit" ? 404 : 400, json: { error: err, code: habitErrorCode(err), max: HABIT_MAX } };
    }
    if (isObj(b.source)) {
      const s = mem.sources.find((x) => x.id === str(b.source.id));
      if (!s) return { status: 404, json: { error: "no such source" } };
      if (typeof b.source.on === "boolean") s.on = b.source.on;
      if (b.source.canon === "main" || b.source.canon === "separate") s.canon = b.source.canon;
      // one line of a story: edit its text, remove it, or add a line by hand (the story keeps working when its chat is gone)
      if (isObj(b.source.line)) {
        const err = editStoryLine(s, b.source.line);
        if (err) return { status: 400, json: { error: err } };
      }
    }
    saveMem(mem);
    return { status: 200, json: view(mem) };
  }
  if (method === "DELETE") {
    const mem = loadMem();
    const habitId = str(q.habitId);
    if (habitId) {
      if (!mem.habits.some((k) => k.id === habitId)) return { status: 404, json: { error: "no such habit" } };
      mem.habits = mem.habits.filter((k) => k.id !== habitId);
      saveMem(mem);
      return { status: 200, json: view(mem) };
    }
    const id = str(q.sourceId);
    if (!mem.sources.some((s) => s.id === id)) return { status: 404, json: { error: "no such source" } };
    mem.sources = mem.sources.filter((s) => s.id !== id);
    saveMem(mem);
    return { status: 200, json: view(mem) };
  }
  return { status: 405, json: { error: "method not allowed" } };
}

/** The card (id and file) a character of this chat belongs to, by the name that earned a habit. */
function cardOfName(fsx, meta, who) {
  const ids = [];
  if (meta && meta.groupId) for (const id of arr((readJson(fsx, "groups/" + str(meta.groupId) + ".json", null) || {}).memberIds)) ids.push(str(id));
  else if (meta && meta.characterId) ids.push(str(meta.characterId));
  for (const id of ids) {
    const card = cardOf(fsx, id);
    if (isObj(card) && cardNamesOf(card).has(str(who).toLowerCase())) return { cardId: id, card };
  }
  return null;
}

/**
 * POST /litopys/habits { chatId, op, id, ... }: what the user does with a habit a character earned in this chat.
 * op: "on" (on: bool), "accept" (earned at once, before the second sighting), "reject" (stays as a tombstone),
 * "edit" (name, rule, when), "keep" (copy onto the character's card, where it acts in every chat of the card).
 */
function chatHabitRoute(fsx, body) {
  const b = isObj(body) ? body : {};
  const op = str(b.op);
  if (!["on", "accept", "reject", "edit", "keep"].includes(op)) return bad("unknown op");
  return mutateChat(fsx, str(b.chatId), (st) => {
    const now = Date.now();
    const k = st.habits.find((x) => x.id === str(b.id) && x.status !== "rejected");
    if (!k) return { status: 404, json: { error: "no such habit" } };
    if (op === "on") {
      k.on = b.on !== false;
    } else if (op === "accept") {
      if (k.status === "proposed") {
        k.status = "active";
        k.earnedAt = now;
        addActivity(st, "user", "habit.accept", "Accepted the habit " + quote(k.name) + " of " + k.who + " before it was seen again", [k.id], now, { who: k.who, name: k.name });
      }
    } else if (op === "reject") {
      k.status = "rejected";
    } else if (op === "edit") {
      const name = b.name !== undefined ? cut(str(b.name).replace(/\s+/g, " "), 80) : k.name;
      const rule = b.rule !== undefined ? habitRule(b.rule) : k.rule;
      if (!name || !rule) return bad("a habit needs a name and a rule");
      k.name = name;
      k.rule = rule;
      if (b.when !== undefined) k.when = cut(str(b.when).replace(/\s+/g, " "), 160);
      k.edited = true;
    } else {
      if (k.status !== "active") return bad("only an earned habit can be kept on the card");
      const rc = readChat(fsx, st.chatId);
      const hit = cardOfName(fsx, rc ? rc.meta : null, k.who);
      if (!hit) return bad("no card for " + k.who);
      const mem = loadMemory(fsx, hit.cardId);
      const err = editHabit(mem, {
        name: k.name,
        rule: k.rule,
        when: k.when,
        origin: "story",
        state: "accepted",
        from: { chatId: st.chatId, title: str(rc && rc.meta.title) || st.chatId, at: now },
      });
      // the card already keeps this rule: that is as good as kept
      if (err && !/already there/.test(err)) return bad(err);
      if (!err) saveMemory(fsx, hit.cardId, mem);
      k.kept = { cardId: hit.cardId, at: now };
    }
    k.updatedAt = now;
  });
}

/** POST /litopys/memory/preview and /import: a persona's or a world's memory ({ kind, id, chatId, ... }); a card has no stories to import (#492). */
function cardMemoryPostRoute(req, fsx, sub) {
  const b = isObj(req.body) ? req.body : {};
  const kind = str(b.kind);
  if (kind !== "persona" && kind !== "world") return { status: 400, json: { error: "only a persona's or a world's memory takes stories" } };
  const ownerId = str(b.id);
  const chatId = str(b.chatId);
  if (sub === "preview") {
    const p = previewImport(fsx, ownerId, chatId, kind);
    return p ? { status: 200, json: p } : { status: 404, json: { error: "no such " + kind + " or chat" } };
  }
  return importChat(fsx, ownerId, chatId, b, kind);
}

/**
 * Change one line of a story kept in a persona's or a world's memory. `line` = { list: "arc"|"facts", index?, text?,
 * remove?, add?, subject? }: `add` appends (a line written by hand), `remove` drops the line at `index`, otherwise
 * `text` replaces it. Returns an error text or null.
 */
function editStoryLine(source, line) {
  const list = str(line.list);
  if (!["arc", "facts"].includes(list)) return "list must be arc or facts";
  const text = cut(str(line.text), list === "arc" ? 1500 : 300);
  if (list === "arc") {
    if (line.remove === true) source.arc = "";
    else if (text) source.arc = text;
    else return "text required";
    return null;
  }
  const items = source[list];
  if (line.add === true) {
    if (!text) return "text required";
    if (items.length >= 60) return "a story holds at most 60 lines of one kind";
    items.push({ text, subject: cut(str(line.subject), 80) });
    return null;
  }
  const i = Number(line.index);
  if (!Number.isInteger(i) || i < 0 || i >= items.length) return "no such line";
  if (line.remove === true) items.splice(i, 1);
  else if (text) items[i] = { ...items[i], text };
  else return "text required";
  return null;
}

// ---------- snapshot books (#184 G1, G2, G4): a story saved on the Data Bank shelf ----------
/**
 * A snapshot book is a Data Bank file (`databank/<id>.json`, the shelf the engine plugin searches) made from a chat's
 * record: a chunk for each chapter, each arc and each active fact, with who knew it (`knownBy`, `cast`), so the engine's
 * speaker filter keeps a passage from a character who did not witness it. It is a copy: the chat is never read again.
 * Nothing here is a new kind of memory: the file is the one the Data Bank tab lists, searches and traces.
 */
const BOOK_DIR = "databank/";
const BOOK_CHUNKS_MAX = 800;
/** The names a chapter was written for: `cast` is kept only when it is short enough to mean something. */
const nameList = (v, n = 12) => arr(v).map((x) => str(x)).filter(Boolean).slice(0, n);
/** A fact's knowers for a book: a group token becomes the people it names now (a book is a copy), up to 40 names. A token no group answers to stays, so the passage stays hidden. */
const BOOK_KNOWERS_MAX = 40;
function bookKnowers(knownBy, groups) {
  const out = [];
  for (const k of arr(knownBy)) {
    if (isGroupToken(k) && groups && groups.has(k)) out.push(...groups.peopleOf(k));
    else out.push(k);
  }
  return nameList(dedupeNames(out.map((x) => str(x)).filter(Boolean)), BOOK_KNOWERS_MAX);
}

/** The chunks of a chat's record, in story order: arcs and chapters first, then the facts. */
export function bookChunks(st, groups) {
  const chunks = [];
  const castOf = new Map();
  for (const ch of arr(st.chapters)) {
    const text = str(ch.text);
    if (!text) continue;
    const cast = nameList(ch.cast);
    castOf.set(ch.id, cast);
    const label = str(ch.label);
    chunks.push({ i: 0, text: label ? label + ": " + text : text, kind: "chapter", ref: str(ch.id), ...(cast.length ? { cast } : {}) });
  }
  for (const a of arr(st.arcs)) {
    const text = str(a.text);
    if (!text) continue;
    // an arc is visible to whoever was in any of its chapters; when one of them has no cast it is not known who, so no filter
    const members = arr(a.chapterIds).map((id) => castOf.get(id));
    const known = members.length > 0 && members.every((c) => Array.isArray(c) && c.length > 0);
    const cast = known ? [...new Set(members.flat())].slice(0, 24) : [];
    const label = str(a.label);
    chunks.push({ i: 0, text: label ? label + ": " + text : text, kind: "arc", ref: str(a.id), ...(cast.length ? { cast } : {}) });
  }
  for (const f of arr(st.facts)) {
    const text = str(f.text);
    if (f.status !== "active" || !text) continue;
    const knownBy = f.knownBy === "all" ? "all" : bookKnowers(f.knownBy, groups);
    chunks.push({ i: 0, text, kind: "fact", ref: str(f.id), knownBy: Array.isArray(knownBy) && !knownBy.length ? "all" : knownBy });
  }
  return chunks.slice(0, BOOK_CHUNKS_MAX).map((c, i) => ({ ...c, i }));
}

/** The books made from one chat, newest version of each family first: [{ id, name, family, version, enabled, takenAt, readers }]. */
function booksOfChat(fsx, chatId) {
  const out = [];
  let names = [];
  try {
    names = fsx.list(BOOK_DIR);
  } catch {}
  for (const f of names) {
    if (!f.endsWith(".json") || f.startsWith("_")) continue;
    const file = readJson(fsx, BOOK_DIR + f, null);
    if (!isObj(file) || file.kind !== "snapshot" || !isObj(file.source) || str(file.source.chatId) !== chatId) continue;
    out.push({ id: str(file.id), name: str(file.name), family: str(file.source.family), version: Number(file.source.version) || 1, enabled: file.enabled !== false, takenAt: Number(file.source.takenAt) || 0, readers: arr(file.scopeChatIds).map((x) => str(x)).filter(Boolean) });
  }
  return out.sort((a, b) => b.takenAt - a.takenAt);
}

/** GET /litopys/book?chatId=: what saving this chat as a book would hold, the books already made from it, and who would read a new one by default. */
export function bookPreview(fsx, chatId) {
  const st = SAFE_ID.test(chatId) ? loadChatFile(fsx, chatId) : null;
  const rc = st ? readChat(fsx, chatId) : null;
  if (!st || !rc) return null;
  const chunks = bookChunks(st, chatGroups(fsx, chatId, rc.meta, null));
  let chars = 0;
  for (const c of chunks) chars += c.text.length;
  const links = loadLinks(fsx);
  const count = (kind) => chunks.filter((c) => c.kind === kind).length;
  return {
    chatId,
    title: str(rc.meta.title) || chatId,
    chapters: count("chapter"),
    arcs: count("arc"),
    facts: count("fact"),
    tokens: Math.ceil(chars / 4),
    capped: arr(st.facts).filter((f) => f.status === "active" && str(f.text)).length + arr(st.chapters).filter((c) => str(c.text)).length + arr(st.arcs).filter((a) => str(a.text)).length > chunks.length,
    // the chats that continue this one read its story already through the chain; a book is offered to them first
    readers: Object.keys(links).filter((k) => links[k].from === chatId),
    books: booksOfChat(fsx, chatId),
  };
}

/**
 * POST /litopys/book { chatId, name?, readers: [chatId], update?: <bookId> }: make a book from the chat as it is now. With `update`
 * the new book is the next version of that one's family and the old one is switched off (it stays until it is deleted).
 * A book is read by `readers` (and by chats that continue them), never by everyone: at least one reader is needed.
 */
export function bookSave(fsx, body) {
  const b = isObj(body) ? body : {};
  const chatId = str(b.chatId);
  const st = SAFE_ID.test(chatId) ? loadChatFile(fsx, chatId) : null;
  const rc = st ? readChat(fsx, chatId) : null;
  if (!st || !rc) return { status: 404, json: { error: "no such chat" } };
  const readers = [...new Set(arr(b.readers).map((x) => str(x)).filter((x) => SAFE_ID.test(x) && chatExists(fsx, x)))].slice(0, 24);
  if (!readers.length) return { status: 400, json: { error: "pick at least one chat that reads the book" } };
  const chunks = bookChunks(st, chatGroups(fsx, chatId, rc.meta, null));
  if (!chunks.length) return { status: 400, json: { error: "this chat has no chapters or facts to save yet" } };
  let family = "";
  let version = 1;
  let old = null;
  if (b.update !== undefined && b.update !== null && b.update !== "") {
    const oldId = str(b.update);
    old = SAFE_ID.test(oldId) ? readJson(fsx, BOOK_DIR + oldId + ".json", null) : null;
    if (!isObj(old) || old.kind !== "snapshot" || !isObj(old.source) || str(old.source.chatId) !== chatId) return { status: 404, json: { error: "no such book of this chat" } };
    family = str(old.source.family);
    // the newest version of the family is the one that is updated
    const newest = booksOfChat(fsx, chatId).filter((x) => x.family === family).reduce((m, x) => Math.max(m, x.version), 0);
    version = newest + 1;
  }
  const now = Date.now();
  const id = "bk_" + now.toString(36) + Math.random().toString(36).slice(2, 8);
  if (!family) family = id;
  const title = str(rc.meta.title) || chatId;
  const name = cut(str(b.name) || (old ? str(old.name).replace(/ v\d+$/, "") : title), 100) + (version > 1 ? " v" + version : "");
  let size = 0;
  for (const c of chunks) size += c.text.length;
  const file = {
    id,
    name,
    kind: "snapshot",
    scope: "chat",
    scopeTargetId: readers[0],
    scopeChatIds: readers,
    enabled: true,
    addedAt: now,
    size,
    source: { chatId, title, takenAt: now, family, version },
    chunks,
  };
  fsx.write(BOOK_DIR + id + ".json", JSON.stringify(file));
  if (old) {
    old.enabled = false;
    fsx.write(BOOK_DIR + str(old.id) + ".json", JSON.stringify(old));
  }
  return { status: 200, json: { ok: true, id, name, version, chunks: chunks.length, books: booksOfChat(fsx, chatId) } };
}

function bookRoute(req, fsx) {
  if (req.method === "GET") {
    const p = bookPreview(fsx, str((req.query || {}).chatId));
    return p ? { status: 200, json: p } : { status: 404, json: { error: "no such chat" } };
  }
  return bookSave(fsx, req.body);
}

// ---------- what a chat carries (the strip under the chat header, #107) ----------
const OPENING_HINT_MAX = 4;
/**
 * A chat that continues another one but still opens with the card's own greeting (#113): the greeting was written
 * for a first meeting, the memory above it says otherwise. { messageId, title } while the chat is young (the
 * greeting is the first message of the line, nobody edited it, at most a few messages so far), else null.
 */
export function greetingOpening(fsx, chatId, line, titleOf) {
  const link = loadLinks(fsx)[chatId];
  const first = arr(line)[0];
  if (!link || !str(link.from) || !isObj(first) || first.greeting !== true || first.edited || arr(line).length > OPENING_HINT_MAX) return null;
  return { messageId: str(first.id), title: titleOf(link.from) };
}

/**
 * GET /litopys/trace?chatId=: why the last reply's insert carried what it did (#184 P6). The insert file keeps ids and codes
 * only (a few KB, written with the file the plugin already writes); the texts, the names of who knows a fact and the
 * registry ids of the people are joined here, when someone looks, so a reply never pays for them. Reading only: the
 * registry is loaded, never seeded or saved.
 */
/**
 * Matching by meaning, for one chat (#184): how many of its facts and chapters have a vector of the model in use, what
 * embedding the rest would cost, and whether a request of the user is running. The client adds "not set up" (it knows
 * the engine's connections); here only what the chat's own files say.
 */
export function vectorsView(fsx, chatId) {
  const st = loadChatFile(fsx, chatId);
  if (!st) return null;
  let items = 0;
  for (const ch of st.chapters) if (str(ch.text)) items++;
  for (const f of st.facts) if (f.status === "active" && str(f.text)) items++;
  const gaps = vectorGaps(fsx, st, undefined, Infinity);
  const other = gaps.filter((g) => g.why === "other").length;
  let chars = 0;
  for (const g of gaps) chars += g.text.length;
  const status = readJson(fsx, EMBED_STATUS_FILE, null);
  const checkedAt = isObj(status) ? Number(status.checkedAt) || 0 : 0;
  const failing = isObj(status) && status.ok === false && Date.now() - checkedAt < 3600000;
  const want = readJson(fsx, EMBED_WANT_DIR + chatId + ".json", null);
  const working = isObj(want) && want.more === true;
  const have = items - gaps.length;
  let state = "all";
  if (working) state = "working";
  else if (failing) state = "failing";
  else if (other > 0) state = "other";
  else if (items > 0 && have === 0) state = "none";
  else if (gaps.length > 0) state = "partial";
  else if (items === 0) state = "empty";
  return {
    chatId,
    state,
    items,
    have,
    missing: gaps.length - other,
    other,
    // the usual rough measure: four characters a token
    tokens: Math.ceil(chars / 4),
    model: currentEmbedModel(fsx),
    via: isObj(status) ? str(status.via) : "",
    failing: failing ? { at: checkedAt, retryAt: checkedAt + 3600000 } : null,
  };
}

function vectorsRoute(req, fsx) {
  const chatId = str(req.method === "GET" ? (req.query || {}).chatId : (req.body || {}).chatId);
  if (!SAFE_ID.test(chatId) || !readChat(fsx, chatId)) return { status: 404, json: { error: "no such chat" } };
  if (req.method === "POST") {
    const before = vectorsView(fsx, chatId);
    if (!before) return { status: 404, json: { error: "no such chat" } };
    // nothing to embed ends here; a request already running is left as it is
    if (before.missing + before.other > 0 && before.state !== "working") wantEmbed(fsx, chatId);
    return { status: 200, json: vectorsView(fsx, chatId) };
  }
  const view = vectorsView(fsx, chatId);
  return view ? { status: 200, json: view } : { status: 404, json: { error: "no such chat" } };
}

// ---------- shelf vectors (#184 DB-vec): the passages of the Data Bank files, embedded on the user's click ----------
const SHELF_VEC_DIR = ".cache/databank-vectors/";
const LEGACY_SHELF_VEC_DIR = "databank-vectors/";
const SHELF_WANT = "db_";
const SHELF_KEY = "lit_db_";

/** The Data Bank files (`databank/<id>.json`, a `_` file is the example) with the passages that have text. */
function shelfFiles(fsx) {
  let names = [];
  try {
    names = fsx.list(BOOK_DIR);
  } catch {
    return [];
  }
  const out = [];
  for (const f of names) {
    if (!f.endsWith(".json") || f.startsWith("_")) continue;
    const file = readJson(fsx, BOOK_DIR + f, null);
    if (!isObj(file) || !SAFE_ID.test(str(file.id))) continue;
    out.push({ id: str(file.id), name: str(file.name), chunks: arr(file.chunks).filter((c) => isObj(c) && str(c.text)) });
  }
  return out;
}

/** `.cache/databank-vectors/<id>.json` (local, #374): { v: 1, m: model, dim, chunks: { "<passage index>": [numbers] } }. One model per file; a long file goes on in `<id>.p2.json`, ... (see splitRead). */
function loadShelfVectors(fsx, id) {
  let raw = splitRead(fsx, SHELF_VEC_DIR, id, "chunks");
  if (!raw && adoptLegacy(fsx, LEGACY_SHELF_VEC_DIR, SHELF_VEC_DIR, id)) raw = splitRead(fsx, SHELF_VEC_DIR, id, "chunks");
  return isObj(raw) && isObj(raw.chunks) ? raw : { v: 1, m: "", dim: 0, chunks: {} };
}

/** The model of the last good batch: what the shelf's vectors should be of now ("" when unknown). */
function currentShelfModel(fsx) {
  const status = readJson(fsx, EMBED_STATUS_FILE, null);
  return isObj(status) ? str(status.model) : "";
}

/**
 * The passages of one file with no usable vector: none yet, or (when the model is known) the file's vectors are of another
 * model or another length. The engine plugin drops a passage's vector when its text is edited, so a vector that is there is
 * of the text that is there.
 */
export function shelfGaps(fsx, file, model, limit = 64) {
  const vf = loadShelfVectors(fsx, file.id);
  const cur = model === undefined ? currentShelfModel(fsx) : model;
  const dim = model === undefined ? Number((readJson(fsx, EMBED_STATUS_FILE, null) || {}).dim) || 0 : 0;
  const foreign = (cur && vf.m && vf.m !== cur) || (dim && vf.dim && vf.dim !== dim);
  const out = [];
  for (const ch of file.chunks) {
    const text = str(ch.text);
    if (!text) continue;
    const has = Array.isArray(vf.chunks[String(ch.i)]);
    if (!has) out.push({ i: ch.i, text, why: "none" });
    else if (foreign) out.push({ i: ch.i, text, why: "other" });
  }
  return out.slice(0, limit);
}

/** Store a batch of vectors for passages of one file. Vectors of another model than the file's replace the file's. Returns how many were stored. */
export function finishShelf(fsx, file, batch, vectors, model, dim) {
  if (!batch.length || !Array.isArray(vectors)) return 0;
  let vf = loadShelfVectors(fsx, file.id);
  if (model && vf.m && vf.m !== model) vf = { v: 1, m: "", dim: 0, chunks: {} };
  let stored = 0;
  for (let k = 0; k < batch.length && k < vectors.length; k++) {
    const v = vectors[k];
    if (Array.isArray(v) && v.length && v.every((n) => typeof n === "number" && Number.isFinite(n))) {
      vf.chunks[String(batch[k].i)] = v.map((n) => Math.round(n * 1e4) / 1e4);
      stored++;
    }
  }
  if (stored > 0) {
    vf.m = model || vf.m || "";
    vf.dim = dim || vf.dim || 0;
    splitWrite(fsx, SHELF_VEC_DIR, file.id, vf, "chunks");
  }
  return stored;
}

/**
 * Matching by meaning for the whole shelf (#184 DB-vec): the same view as a chat's, over every Data Bank file, plus a line per file.
 * Nothing here is spent without a click (POST /litopys/shelf).
 */
export function shelfView(fsx) {
  const files = shelfFiles(fsx);
  let items = 0;
  let chars = 0;
  let otherN = 0;
  let missingN = 0;
  const per = [];
  for (const f of files) {
    const gaps = shelfGaps(fsx, f, undefined, Infinity);
    const other = gaps.filter((g) => g.why === "other").length;
    items += f.chunks.length;
    otherN += other;
    missingN += gaps.length - other;
    for (const g of gaps) chars += g.text.length;
    per.push({ id: f.id, name: f.name, items: f.chunks.length, have: f.chunks.length - gaps.length, other });
  }
  const status = readJson(fsx, EMBED_STATUS_FILE, null);
  const checkedAt = isObj(status) ? Number(status.checkedAt) || 0 : 0;
  const failing = isObj(status) && status.ok === false && Date.now() - checkedAt < 3600000;
  let working = false;
  try {
    for (const f of fsx.list(EMBED_WANT_DIR)) {
      if (!f.startsWith(SHELF_WANT) || !f.endsWith(".json")) continue;
      const w = readJson(fsx, EMBED_WANT_DIR + f, null);
      if (isObj(w) && w.more === true) working = true;
    }
  } catch {}
  const gapsN = missingN + otherN;
  const have = items - gapsN;
  let state = "all";
  if (working) state = "working";
  else if (failing) state = "failing";
  else if (otherN > 0) state = "other";
  else if (items > 0 && have === 0) state = "none";
  else if (gapsN > 0) state = "partial";
  else if (items === 0) state = "empty";
  return {
    chatId: "shelf",
    state,
    items,
    have,
    missing: missingN,
    other: otherN,
    tokens: Math.ceil(chars / 4),
    model: currentShelfModel(fsx),
    via: isObj(status) ? str(status.via) : "",
    failing: failing ? { at: checkedAt, retryAt: checkedAt + 3600000 } : null,
    files: per,
  };
}

/** GET /litopys/shelf: the view. POST { fileId? }: ask for the missing vectors of one file, or of every file with gaps; the tick fills them in batches. */
function shelfRoute(req, fsx) {
  if (req.method === "POST") {
    const only = str((req.body || {}).fileId);
    if (only && !SAFE_ID.test(only)) return { status: 400, json: { error: "bad file id" } };
    const before = shelfView(fsx);
    if (before.state !== "working") {
      for (const f of shelfFiles(fsx)) {
        if (only && f.id !== only) continue;
        if (shelfGaps(fsx, f, undefined, 1).length) fsx.write(EMBED_WANT_DIR + SHELF_WANT + f.id + ".json", JSON.stringify({ more: true, at: 0, batch: null, asked: Date.now() }));
      }
    }
  }
  return { status: 200, json: shelfView(fsx) };
}

/** Ask the engine to embed the next batch of a file's gaps and record it; no gaps ends the request. */
function kickShelfWant(fsx, host, id) {
  const file = shelfFiles(fsx).find((f) => f.id === id);
  if (!file || typeof host.llm.embed !== "function") return endEmbedWant(fsx, SHELF_WANT + id);
  const gaps = shelfGaps(fsx, file, undefined, 64);
  if (!gaps.length) return endEmbedWant(fsx, SHELF_WANT + id);
  fsx.write(EMBED_WANT_DIR + SHELF_WANT + id + ".json", JSON.stringify({ more: true, at: Date.now(), batch: gaps.map((g) => ({ i: g.i })) }));
  host.llm.embed(SHELF_KEY + id, { texts: gaps.map((g) => g.text), kinds: gaps.map(() => "document") });
}

/** A finished batch for a file: store it and go on with the next, or end the request. */
function finishShelfBatch(fsx, host, id, vectors, info) {
  const wantName = SHELF_WANT + id;
  if (!vectors) {
    setEmbedStatus(fsx, false);
    return endEmbedWant(fsx, wantName);
  }
  const file = shelfFiles(fsx).find((f) => f.id === id);
  const want = readJson(fsx, EMBED_WANT_DIR + wantName + ".json", null);
  if (!file) return endEmbedWant(fsx, wantName);
  const batch = isObj(want) && Array.isArray(want.batch) ? want.batch.filter((b) => isObj(b) && Number.isInteger(b.i)) : [];
  const model = isObj(info) ? str(info.model) : "";
  const first = Array.isArray(vectors) && Array.isArray(vectors[0]) ? vectors[0] : null;
  const n = finishShelf(fsx, file, batch, vectors, model, first ? first.length : 0);
  setEmbedStatus(fsx, n > 0, { model, via: isObj(info) ? str(info.via) : "", dim: first ? first.length : 0 });
  if (isObj(want) && want.more === true && n > 0) kickShelfWant(fsx, host, id);
  else endEmbedWant(fsx, wantName);
}

/** A name as { name, id } for the memory views: the person's canonical name and the registry id ("" when the registry does not
 *  know them). Reading only: the registry is loaded, never seeded or saved. */
function makePerson(fsx, chatId, rc) {
  let reg = null;
  try {
    reg = regLoad(fsx, chatId);
  } catch {}
  const dash = readDash(fsx, chatId);
  const canon = reg ? makeCanon(reg, { userName: rc.meta && rc.meta.userName, ids: isObj(dash) && isObj(dash.personIds) ? dash.personIds : null }) : (n) => str(n);
  const memo = new Map();
  return (name) => {
    const s = str(name);
    if (!s) return null;
    const low = s.toLowerCase();
    if (memo.has(low)) return memo.get(low);
    let id = "";
    try {
      const r = reg ? resolveName(reg, s, "person") : null;
      const e = r && r.id ? regGet(reg, r.id) : null;
      id = e ? e.id : "";
    } catch {}
    const out = { name: str(canon(s)) || s, id };
    memo.set(low, out);
    return out;
  };
}

/**
 * "What fired" for Litopys (#253): in how many replies each fact and chapter went into the prompt, kept in its own small file
 * (the engine plugin keeps the lorebook and Data Bank counters; two plugins share no ids). Written by the reply hook after the
 * insert file, from the trace rows: `{ i: id, k: "f" | "c" | "a", s: "in" | "out" }`. A swipe or a "continue" replaces the reply
 * before it. Ids and counters only (the texts are joined when the panel opens); 200 facts and 200 chapters at most.
 */
const FIRED_DIR = "litopys/fired/";
const FIRED_CAP = 200;
function recordLitFired(fsx, chatId, op, rows, far, verb) {
  if (!["send", "next", "swipe", "continue", ""].includes(op)) return;
  let log = readJson(fsx, FIRED_DIR + chatId + ".json", null);
  if (!isObj(log) || log.v !== 1 || !isObj(log.facts) || !isObj(log.chapters)) log = { v: 1, since: Date.now(), replies: 0, facts: {}, chapters: {}, last: null };
  const before = isObj(log.last) && isObj(log.last.keys) ? log.last.keys : null;
  if ((op === "swipe" || op === "continue") && before) {
    // the far part of a long backstory counts as one source of its own (#288)
    if (before.far === true && isObj(log.far)) {
      log.far.n -= 1;
      if (log.far.n <= 0) delete log.far;
    }
    // the word-for-word passages of earlier chats count the same way (#264)
    if (before.verb === true && isObj(log.verbatim)) {
      log.verbatim.n -= 1;
      if (log.verbatim.n <= 0) delete log.verbatim;
    }
    for (const [map, ids] of [[log.facts, arr(before.f)], [log.chapters, arr(before.c)]]) {
      for (const id of ids) {
        const e = map[id];
        if (!e) continue;
        e.n -= 1;
        if (e.n <= 0) delete map[id];
      }
    }
    log.replies = Math.max(0, log.replies - 1);
  }
  log.replies += 1;
  const keys = { f: [], c: [], ...(far ? { far: true } : {}), ...(verb ? { verb: true } : {}) };
  if (verb) {
    const was = isObj(log.verbatim) ? log.verbatim : { n: 0, at: 0 };
    log.verbatim = { n: was.n + 1, at: log.replies, chunks: Number(verb.chunks) || 0, chats: Number(verb.chats) || 0, tokens: Number(verb.tokens) || 0 };
  }
  if (far) {
    const was = isObj(log.far) ? log.far : { n: 0, at: 0 };
    log.far = { n: was.n + 1, at: log.replies, chats: Number(far.chats) || 0, first: Number(far.first) || 0, last: Number(far.last) || 0, tokens: Number(far.tokens) || 0, turns: Number(far.turns) || 0, facts: Number(far.facts) || 0, units: Number(far.units) || 0 };
  }
  for (const r of arr(rows)) {
    if (!isObj(r) || r.s !== "in" || !str(r.i)) continue;
    const map = r.k === "f" ? log.facts : log.chapters;
    const e = map[r.i] || (map[r.i] = { n: 0, at: 0 });
    e.n += 1;
    e.at = log.replies;
    (r.k === "f" ? keys.f : keys.c).push(r.i);
  }
  for (const map of [log.facts, log.chapters]) {
    const ids = Object.keys(map);
    if (ids.length > FIRED_CAP) {
      ids.sort((a, b) => map[a].n - map[b].n || map[a].at - map[b].at);
      for (const id of ids.slice(0, ids.length - FIRED_CAP)) delete map[id];
    }
  }
  log.last = { op, at: Date.now(), keys };
  fsx.write(FIRED_DIR + chatId + ".json", JSON.stringify(log));
}

/** GET /litopys/fired?chatId=: the counters of the "whole chat" view, with the texts joined here (at most 30 of each, the most often first). */
function firedRoute(fsx, query) {
  const chatId = str(query.chatId);
  const rc = SAFE_ID.test(chatId) ? readChat(fsx, chatId) : null;
  if (!rc) return { status: 404, json: { error: "no such chat" } };
  const log = readJson(fsx, FIRED_DIR + chatId + ".json", null);
  if (!isObj(log) || log.v !== 1) return { status: 200, json: { chatId, log: null } };
  const st = withMeanwhile(loadChatFile(fsx, chatId), fsx, chatId, rc.meta);
  const person = makePerson(fsx, chatId, rc);
  const cut = (t, n) => (str(t).length > n ? str(t).slice(0, n - 1).trimEnd() + "…" : str(t));
  const top = (map) => Object.entries(isObj(map) ? map : {}).sort((a, b) => b[1].n - a[1].n || b[1].at - a[1].at).slice(0, 30);
  const facts = new Map(arr(st && st.facts).filter(isObj).map((f) => [f.id, f]));
  const chapters = new Map(arr(st && st.chapters).filter(isObj).map((c) => [c.id, c]));
  return {
    status: 200,
    json: {
      chatId,
      log: {
        since: Number(log.since) || 0,
        replies: Number(log.replies) || 0,
        factsTotal: Object.keys(log.facts).length,
        chaptersTotal: Object.keys(log.chapters).length,
        far: isObj(log.far) ? log.far : null,
        verbatim: isObj(log.verbatim) ? log.verbatim : null,
        facts: top(log.facts).map(([id, e]) => {
          const f = facts.get(id);
          return { id, n: e.n, at: e.at, gone: !f, text: f ? cut(f.text, 200) : "", by: !f ? [] : f.knownBy === "all" ? "all" : arr(f.knownBy).map(person).filter(Boolean) };
        }),
        chapters: top(log.chapters).map(([id, e]) => {
          const c = chapters.get(id);
          return { id, n: e.n, at: e.at, gone: !c, label: c ? str(c.label) : "", text: c ? cut(c.text, 200) : "" };
        }),
      },
    },
  };
}

function traceRoute(fsx, query) {
  const chatId = str(query.chatId);
  const rc = SAFE_ID.test(chatId) ? readChat(fsx, chatId) : null;
  if (!rc) return { status: 404, json: { error: "no such chat" } };
  const newest = readJson(fsx, INSERT_DIR + chatId + ".json", null);
  const ringFile = readJson(fsx, RING_DIR + chatId + ".json", null);
  // the replies that left a trace, newest first: the insert file holds the latest, the ring the few before it
  const entries = [
    ...(isObj(newest) && isObj(newest.trace) ? [{ at: Number(newest.at) || 0, tokens: Number(newest.tokens) || 0, trace: newest.trace }] : []),
    // a reply that carried only the earlier story (a fresh continuation, #288) has no rows of its own but still has the far part to show
    ...(isObj(newest) && !isObj(newest.trace) && isObj(newest.backstory) && isObj(newest.backstory.far) ? [{ at: Number(newest.at) || 0, tokens: Number(newest.tokens) || 0, trace: { op: "", rows: [] } }] : []),
    ...(isObj(ringFile) && Array.isArray(ringFile.list) ? ringFile.list.filter((e) => isObj(e) && isObj(e.trace)) : []),
  ].slice(0, TRACE_RING_MAX + 1);
  const back = Math.max(0, Math.min(entries.length - 1, Math.floor(Number(query.back)) || 0));
  const last = entries.length ? entries[back] : null;
  const tr = last ? last.trace : null;
  if (!tr) return { status: 200, json: { chatId, trace: null, replies: [] } };
  const st = withMeanwhile(loadChatFile(fsx, chatId), fsx, chatId, rc.meta);
  const person = makePerson(fsx, chatId, rc);
  const cut = (t, n) => (str(t).length > n ? str(t).slice(0, n - 1).trimEnd() + "…" : str(t));
  const facts = new Map(arr(st && st.facts).filter(isObj).map((f) => [f.id, f]));
  const chapters = new Map(arr(st && st.chapters).filter(isObj).map((c) => [c.id, c]));
  const rows = arr(tr.rows).filter((r) => isObj(r) && str(r.i));
  const outFacts = [];
  const outChapters = [];
  for (const r of rows) {
    const base = { id: str(r.i), state: r.s === "in" ? "in" : "out", why: str(r.w), ...(Number.isFinite(r.r) ? { rank: r.r } : {}) };
    if (r.k === "f") {
      const f = facts.get(r.i);
      outFacts.push({
        ...base,
        gone: !f,
        text: f ? cut(f.text, 200) : "",
        type: f ? str(f.type) : "",
        weight: f ? str(f.weight) : "",
        subject: f && str(f.subject) ? person(f.subject) || { name: str(f.subject), id: "" } : null,
        by: !f ? [] : f.knownBy === "all" ? "all" : arr(f.knownBy).map(person).filter(Boolean),
      });
    } else {
      const c = chapters.get(r.i);
      outChapters.push({ ...base, arc: r.k === "a", gone: !c, label: c ? str(c.label) : "", text: c ? cut(c.text, 200) : "", cast: c ? arr(c.cast).map(person).filter(Boolean) : [] });
    }
  }
  // the facts the worker left out of its last scene, with the reason (#184 P6); not tied to one reply
  const w = st && isObj(st.worker) ? st.worker : null;
  const skips = w ? arr(w.skips).filter((x) => isObj(x) && str(x.why)).map((x) => ({ why: str(x.why), text: str(x.text), id: str(x.id) })) : [];
  return {
    status: 200,
    json: {
      chatId,
      back,
      replies: entries.map((e) => ({ at: e.at, op: str(e.trace.op), speaker: person(e.trace.speaker) })),
      worker: skips.length ? { at: Number(w.lastRunAt) || 0, chapter: str(w.chapter), got: Number(w.facts && w.facts.got) || 0, added: Number(w.facts && w.facts.added) || 0, skips } : null,
      trace: {
        at: Number(last.at) || 0,
        op: str(tr.op),
        speaker: person(tr.speaker),
        // true: one character speaks, so only what that character knows (or everyone) went in; false: anyone present
        one: tr.one === true,
        knowers: arr(tr.kn).map(person).filter(Boolean),
        full: tr.full === true,
        limit: Number(tr.limit) || 0,
        tokens: Number(last.tokens) || 0,
        n: isObj(tr.n) ? tr.n : {},
        // was the ranking by meaning used, and if not why not (#184); null for a trace made before this was recorded
        sem: isObj(tr.sem) ? { scan: tr.sem.scan === true, have: Number(tr.sem.have) || 0, seen: Number(tr.sem.seen) || 0, why: str(tr.sem.why), model: str(tr.sem.model) } : null,
        facts: outFacts,
        chapters: outChapters,
        // the word-for-word passages of the newest reply (#184 step 8): the earlier chat, the shared rare words, the start of the passage
        verbatim: back === 0 ? verbatimRows(fsx, newest) : [],
        // the far part of a long backstory the newest reply carried (#288)
        far: back === 0 && isObj(newest) && isObj(newest.backstory) && isObj(newest.backstory.far) ? newest.backstory.far : null,
      },
    },
  };
}

/** The passages the newest reply carried word for word, for the Memory view: [{ chat, title, words, text }]. */
export function verbatimRows(_fsx, insertFile) {
  const rows = isObj(insertFile) && isObj(insertFile.verbatim) ? arr(insertFile.verbatim.rows) : [];
  return rows
    .filter((r) => isObj(r) && SAFE_ID.test(str(r.c)))
    .map((r) => ({ chat: str(r.c), title: str(r.t), words: Number(r.n) || 0, text: str(r.x), ...(Number.isFinite(r.z) ? { meaning: r.z } : {}), ...(Number.isFinite(r.cos) && Number(r.of) > 1 ? { closest: { of: Number(r.of), cos: r.cos } } : {}) }));
}

/**
 * GET /litopys/carries?chatId=&speaker=: the parts that go into a reply besides the history, as they would be built
 * now (reading only): the Litopys backstory and the chat's own Litopys insert, with their token
 * counts and exact texts, and the chat's own switches. The Dashboard and the said part report their own numbers
 * (/dashboard/state, insert.tokens and insert.saidTokens).
 */
function carriesRoute(fsx, query) {
  const chatId = str(query.chatId);
  const rc = SAFE_ID.test(chatId) ? readChat(fsx, chatId) : null;
  if (!rc) return { status: 404, json: { error: "no such chat" } };
  let cfg = loadConfig(fsx);
  const line = activeLine(rc.msgs);
  const speakerName = str(query.speaker);
  const off = isObj(rc.meta.promptBoard) && Array.isArray(rc.meta.promptBoard.off) ? rc.meta.promptBoard.off : [];
  const dash = readDash(fsx, chatId);
  const st = loadChatFile(fsx, chatId);
  cfg = withChatConfig(cfg, st);
  const last = readJson(fsx, INSERT_DIR + chatId + ".json", null);
  let insert = null;
  try {
    insert = st && line.length ? buildInsert({ st: withMeanwhile(st, fsx, chatId, rc.meta), line, dash, meta: rc.meta, cfg, scanText: "", speakerName, used: {}, voices: soleVoice(fsx, rc.meta, speakerName), roster: speakersOf(fsx, rc.meta), canon: litCanon(fsx, chatId, rc.meta, dash) }) : null;
  } catch {}
  const back = buildBackstory({ fsx, chatId, line, meta: rc.meta, cfg, speakerName, voices: soleVoice(fsx, rc.meta, speakerName) });
  let habits = null;
  try {
    habits = cardHabitsFor({ fsx, chatId, meta: rc.meta, speakerName, chosen: [insert && insert.head].filter(Boolean).flatMap((t) => String(t).split("\n")) });
  } catch {}
  let habitsName = "";
  if (habits) {
    const c = cardOf(fsx, habits.cardId);
    habitsName = str(c && (c.name || (isObj(c.data) ? c.data.name : "")));
  }
  const titleOf = (id) => str((readChat(fsx, id) || { meta: {} }).meta.title) || id;
  // persona and world memory: what this chat could take in, whether it did, and what it would say now
  const stableHead = [insert && insert.head].filter(Boolean).flatMap((t) => String(t).split("\n"));
  const sharedMemory = (kind) => {
    const id = kind === "persona" ? personaIdOf(fsx, rc.meta) : worldIdOf(fsx, chatId);
    const owner = id ? ownerOf(fsx, kind, id) : null;
    if (!owner) return null;
    const mem = loadMemory(fsx, id, kind);
    const taken = isObj(rc.meta.memory) && rc.meta.memory[kind] === true;
    let res = null;
    if (taken) {
      try {
        res = ownerMemoryFor({ fsx, kind, chatId, meta: rc.meta, chosen: stableHead, dash });
      } catch {}
    }
    return {
      id,
      name: owner.name,
      taken,
      stories: mem.sources.filter((x) => x.on).length,
      tokens: res ? res.tokens : 0,
      dupes: res ? res.dupes : 0,
      sources: res ? res.sources : [],
      text: res ? res.text : "",
    };
  };
  // what the characters remember of the scenes that left the prompt (#99), as the reply of `speaker` would carry it
  let recall = null;
  try {
    recall = st && line.length && cfg.recollections !== false ? recollectionsFor({ fsx, meta: rc.meta, st, line, cut: insert ? insert.cut : cutCount(st, line, cfg), speakerName, budget: cfg.recollectBudget }) : null;
  } catch {}
  // the World DM (its own plugin, read as a file): its level and the event waiting for the next reply, if any
  const wr = readJson(fsx, "world/state/" + chatId + ".json", null);
  const wset = isObj(wr) && isObj(wr.settings) ? wr.settings : {};
  const level = str(wset.level) || "off";
  const ev = isObj(wr) && isObj(wr.event) ? wr.event : null;
  const waiting = !!ev && Number(ev.sent) === 0 && !!str(ev.text) && wset.insert !== false && level !== "off" && level !== "chronicler";
  return {
    status: 200,
    json: {
      chatId,
      off,
      litopys: {
        // the chat's own record (story so far, facts), as the last reply carried it; the two links below are separate parts
        tokens: isObj(last) ? Number(last.tokens) || 0 : 0,
        facts: isObj(last) ? Number(last.facts) || 0 : 0,
        chapters: isObj(last) ? Number(last.chapters) || 0 : 0,
        // #178: causes pulled in after their effect (this reply, and over all replies of the chat)
        causes: isObj(last) && isObj(last.causes) ? { pulled: Number(last.causes.pulled) || 0, missed: Number(last.causes.missed) || 0, together: Number(last.causes.together) || 0 } : null,
        causeStats: isObj(last) && isObj(last.causeStats) ? { replies: Number(last.causeStats.replies) || 0, pulled: Number(last.causeStats.pulled) || 0, missed: Number(last.causeStats.missed) || 0, together: Number(last.causeStats.together) || 0 } : null,
      },
      // the near chats' part and the far part (#288) are two rows: the far one is condensed, so a reader sees the first chats were kept
      backstory: back && back.nearText ? { from: back.from, title: titleOf(back.from), tokens: back.tokens - (back.far ? back.far.tokens : 0), facts: back.facts, chapters: back.chapters, ...(back.turns ? { turns: back.turns } : {}), text: str(back.nearText) } : null,
      backstoryFar: back && back.far ? { chats: back.far.chats, first: back.far.first, last: back.far.last, tokens: back.far.tokens, turns: back.far.turns, facts: back.far.facts, units: back.far.units, text: str(back.far.text) } : null,
      opening: greetingOpening(fsx, chatId, line, titleOf),
      world: level === "off" ? null : { level, insert: wset.insert !== false, waiting, tokens: waiting ? estimateTokens(str(ev.text)) : 0, text: waiting ? str(ev.text) : "" },
      cardHabits: habits ? { cardId: habits.cardId, name: habitsName, tokens: habits.tokens, dupes: habits.dupes, habits: habits.habits, text: habits.text } : null,
      personaMemory: sharedMemory("persona"),
      worldMemory: sharedMemory("world"),
      recollections: recall ? { scenes: recall.scenes, who: recall.who, tokens: recall.tokens, text: [recall.text, recall.tail].filter(Boolean).join("\n") } : null,
    },
  };
}
