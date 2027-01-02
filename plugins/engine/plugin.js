/**
 * Studio Engine — the three-pane chat studio backend.
 *
 * Data layout (under the app's data/ dir, git-tracked, agent-editable):
 *   characters/<id>/card.json        personas/<id>.json
 *   presets/<id>.json                regex/<id>.json
 *   groups/<id>.json                 lorebooks/<id>.json
 *   chats/<id>.jsonl + <id>.meta.json (+ <id>.parts/<n>.jsonl, the older messages of a long chat)
 *   settings.json {model, personaId}
 *   preset-defaults.json {presetId: picks}   the user's own default choices per preset
 *
 * Messages are a FLAT list with per-message swipes (classic studio shape):
 *   {id, name, charId, role: "user"|"char", text, at, swipes:[], swipe,
 *    extra?: {model, usage}}
 * On disk the chosen swipe is stored once (in text) and a long chat lies in parts:
 * loadChat/saveChat go through the chat store (src/lib/chat-store.js, Molfar.Vertep#537).
 * Chat meta: {id, title, characterId, groupId, presetId, personaId, model,
 *   authorNote, lorebookIds, folderId, pinned, archived, createdAt, updatedAt, tainted}
 *
 * Presets keep the import/export shape users already have: prompts[] +
 * prompt_order[] with markers (main, charDescription, chatHistory, ...) and
 * flat sampler fields (temperature, top_p, openai_max_tokens, ...).
 *
 * Routes (/v1/apps/studio/...): characters/personas/presets/regex/groups/
 * lorebooks CRUD · settings · chats (list/create/get/patch/delete) ·
 * chats/:id/{send,swipe,continue,impersonate,next} · messages patch/delete ·
 * prompt/preview · export/backup (zip, stored entries).
 *
 * Two-phase contract: generation routes return {__llmPending:true} WITHOUT
 * writing; the kernel executes host.llm requests and re-invokes with
 * host.llm.results populated; only then are messages committed. Passes are
 * stateless re-reads of the chat files.
 */

// ---------- tiny utils ----------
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

const uid = (p) => (p || "e") + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const slug = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "item";
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- stage directions: [[...]] in a user message (Molfar.Vertep#368) ----------
// Text in double brackets is cut out of what the player sends and kept on the message as `directions`, so
// every reader of the chat (lorebook scan, Litopys, export) sees the clean text. The prompt carries the
// directions of the newest user message only, as an instruction that is not the player's speech. Keep
// this in step with src/lib/stage-directions.ts (a test compares the two).
const DIRECTION_RE = /\[\[([^[\]]+)\]\](?!\()/g;
const DIRECTIONS_MAX = 8;
const DIRECTION_MAX_CHARS = 2000;
export function splitDirections(text) {
  const directions = [];
  const clean = String(text == null ? "" : text)
    .replace(DIRECTION_RE, (_all, inner) => {
      const d = String(inner).trim();
      if (d && directions.length < DIRECTIONS_MAX) directions.push(d.slice(0, DIRECTION_MAX_CHARS));
      return " ";
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return { text: directions.length ? clean : String(text == null ? "" : text), directions };
}
/** What a stored message says: its directions, cleaned (older chats and foreign writers may leave junk). */
function messageDirections(m) {
  if (!m || !Array.isArray(m.directions)) return [];
  return m.directions.filter((d) => typeof d === "string" && d.trim()).map((d) => d.trim().slice(0, DIRECTION_MAX_CHARS)).slice(0, DIRECTIONS_MAX);
}
/**
 * The persona text as the prompt carries it: the text is the player's character sheet, known to the narrator, and a character
 * knows of it only what the story or its own card says it has. Without this a model reads the sheet as common knowledge of the
 * scene and has strangers mention what only the sheet says (what the player's character made, owns, did). Measured on real
 * models (#398, `.fork/bench/persona-frame.ts` in the engine repo): this frame and `personaReminder` together halve the replies
 * that use the sheet. The wording names what is forbidden (guessing, hinting, inventing a sign) because a softer one was ignored.
 */
export function personaFrame(name, text) {
  const t = String(text == null ? "" : text);
  if (!t.trim()) return t;
  const who = String(name || "").trim();
  return "[" + (who ? who + " is" : "This is") + " the player's character. PRIVATE SHEET, known to you, the narrator; the characters have never read it. A character knows of " + (who || "them") + " only what the story or their own description says they have seen, heard or been told. Beyond that they notice what is plainly visible now and nothing more: they never name, guess or hint at the past, secrets, skills, family or hidden belongings written here, and never invent a sign of them.]\n" + t;
}
/** The same rule once more, after the history: a model reads the last instruction best, and the sheet lies far above it. */
export function personaReminder(name) {
  const who = String(name || "").trim() || "the player's character";
  return "[Before you write: no character has read " + who + "'s sheet. They use only what they saw or were told, in the story or in their own description; no guess that happens to match the sheet.]";
}
/** How the directions reach the prompt. `role` is the preset's choice: "system" (default) or "user". */
export function stageDirectionsBlock(directions, role) {
  const body = directions.map((d) => "- " + d.replace(/\n+/g, " ")).join("\n");
  if (role === "user") {
    return "[Stage directions, an out-of-character instruction for how to write this reply. The characters do not hear them and they are not part of the story. Follow them.\n" + body + "]";
  }
  return "Stage directions for this reply (out of character: nobody in the story hears them and the player did not say them in the story; follow them):\n" + body;
}

// ---------- dashboard fast mode: the state tag at the end of a story reply ----------
// In fast mode the dashboard asks the story model to end its reply with
// <vertep_state>{json}</vertep_state>. The tag never reaches a saved message:
// it is cut out here (in every mode, a model may keep writing it) and its body
// waits in dashboard/fast/<chatId>.json for the dashboard update (plugins/relations).
const FAST_TAG = "vertep_state";
// #184 P1d: the optional hidden "who knows what" plan the memory plugin (litopys) asks a multi-voice reply to open with:
// <vertep_plan>...</vertep_plan>. It is cut from every saved text, reasoning and part, in every mode and with every
// preset, and its body is dropped: the plan is scaffolding for the model, not part of the story.
const PLAN_TAG = "vertep_plan";
const FAST_DIR = "dashboard/fast/";
const FAST_BODY_MAX = 16000;
const FAST_MAX_ENTRIES = 20;
const FAST_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * The reply text without its state tag: { text, body, closed }. The last
 * <vertep_state> is the report (body = what lies between the tags); without a
 * closing tag the reply was cut off and the tag runs to the end. Earlier tags go
 * too. Text without a tag comes back unchanged with body null.
 */
export function cutStateTag(text) {
  const open = "<" + FAST_TAG + ">";
  const close = "</" + FAST_TAG + ">";
  const whole = cutPlanTag(String(text == null ? "" : text));
  let rest = whole;
  let body = null;
  let closed = false;
  for (;;) {
    const at = rest.lastIndexOf(open);
    if (at < 0) break;
    const from = at + open.length;
    const end = rest.indexOf(close, from);
    if (body === null) {
      body = end < 0 ? rest.slice(from) : rest.slice(from, end);
      closed = end >= 0;
    }
    rest = rest.slice(0, at) + (end < 0 ? "" : rest.slice(end + close.length));
  }
  return body === null ? { text: whole, body: null, closed: false } : { text: rest.trimEnd(), body, closed };
}

/**
 * The text without its hidden plan blocks. A block that never closes is a model that forgot the end of it, and the story may
 * follow: only its opening tag goes (the same rule as an unclosed inline thinking block). A reply cut off by a Stop (`stopped`)
 * is the other case: an unclosed plan is the plan still being written, and it goes to the end. Text without a plan comes back as it is.
 */
export function cutPlanTag(text, stopped = false) {
  const open = "<" + PLAN_TAG + ">";
  const close = "</" + PLAN_TAG + ">";
  const whole = String(text == null ? "" : text);
  if (!whole.includes(open)) return whole;
  const re = new RegExp(escapeRegExp(open) + "[\\s\\S]*?" + escapeRegExp(close), "g");
  const closed = whole.replace(re, "");
  const at = closed.indexOf(open);
  const rest = at < 0 ? closed : stopped ? closed.slice(0, at) : closed.split(open).join("");
  return rest.replace(/^\s+/, "");
}

/** The same cut over the text parts of a tool-using or aborted reply; a part that was only the tag goes. */
function cutPartsTag(parts, stopped = false) {
  if (!Array.isArray(parts)) return { parts, body: null, closed: false };
  let body = null;
  let closed = false;
  const out = [];
  for (const p of parts) {
    if (!p || p.type !== "text" || typeof p.text !== "string") { out.push(p); continue; }
    const c = cutStateTag(cutPlanTag(p.text, stopped));
    if (c.body === null) {
      // only a hidden plan went: the part keeps the rest, and a part that was only the plan goes
      if (c.text === p.text) out.push(p);
      else if (c.text.trim()) out.push({ ...p, text: c.text });
      continue;
    }
    body = c.body;
    closed = c.closed;
    if (c.text.trim()) out.push({ ...p, text: c.text });
  }
  return { parts: out, body, closed };
}

/**
 * A thinking model that also writes the preset's inline thinking tags (Vertep Lite's <plan>)
 * leaves them in its text: the engine splits inline tags only when the provider reported no
 * reasoning of its own. Each tagged block moves from the text (and the text parts) to the end
 * of reply.reasoning. An unclosed block stays in the text without its tag: it may be the whole
 * story. Returns the reply.
 */
export function cutInlineThinking(reply, tags) {
  if (!reply || !tags || !tags.open || !tags.close) return reply;
  const re = new RegExp(escapeRegExp(tags.open) + "([\\s\\S]*?)" + escapeRegExp(tags.close), "g");
  const found = [];
  const cut = (text) =>
    String(text)
      .replace(re, (_, inner) => {
        if (inner.trim()) found.push(inner.trim());
        return "";
      })
      .split(tags.open)
      .join("")
      .trim();
  if (typeof reply.text === "string" && reply.text.includes(tags.open)) reply.text = cut(reply.text);
  if (Array.isArray(reply.parts)) {
    reply.parts = reply.parts
      .map((p) => (p && p.type === "text" && typeof p.text === "string" && p.text.includes(tags.open) ? { ...p, text: cut(p.text) } : p))
      .filter((p) => !(p && p.type === "text" && typeof p.text === "string" && !p.text));
  }
  if (found.length) {
    const unique = found.filter((t, i) => found.indexOf(t) === i);
    reply.reasoning = [String(reply.reasoning || "").trim(), ...unique].filter(Boolean).join("\n\n");
  }
  return reply;
}

/** A finished reply with its tag cut from text and parts (reply.parts is replaced): { text, body, closed }. */
function cutReply(reply) {
  const t = cutStateTag(String(reply.text || "").trim());
  if (Array.isArray(reply.parts)) {
    const p = cutPartsTag(reply.parts);
    reply.parts = p.parts;
    // a reply whose text lost the tag but whose parts kept it (or the other way round) still has its body
    if (t.body === null && p.body !== null) return { text: t.text, body: p.body, closed: p.closed };
  }
  return t;
}

/** Keep what a whole reply reported for the dashboard update; only in fast mode; a failure never fails the reply. */
function saveFastState(fsx, chatId, key, cut, model) {
  try {
    if (!cut || typeof cut.body !== "string" || !cut.body.trim()) return;
    let mode = "";
    try { mode = JSON.parse(fsx.read("dashboard/config.json")).mode; } catch {}
    if (mode !== "fast") return;
    const file = FAST_DIR + chatId + ".json";
    let entries = {};
    try {
      const doc = JSON.parse(fsx.read(file));
      if (doc && typeof doc === "object" && doc.entries && typeof doc.entries === "object") entries = doc.entries;
    } catch {}
    const now = Date.now();
    entries[key] = { body: cut.body.slice(0, FAST_BODY_MAX), at: now, model: String(model || ""), closed: cut.closed === true };
    // a day old goes; of the rest the newest 20 stay
    const keep = Object.keys(entries)
      .filter((k) => k === key || now - Number(entries[k] && entries[k].at) <= FAST_TTL_MS)
      .sort((a, b) => Number(entries[b].at) - Number(entries[a].at))
      .slice(0, FAST_MAX_ENTRIES);
    const next = {};
    for (const k of keep) next[k] = entries[k];
    fsx.write(file, JSON.stringify({ v: 1, entries: next }));
  } catch {}
}

/** A reply that was extended no longer matches what it reported: forget the entry of its key (the sensor reads it again). */
function dropFastState(fsx, chatId, key) {
  try {
    const file = FAST_DIR + chatId + ".json";
    const doc = JSON.parse(fsx.read(file));
    if (!doc || typeof doc !== "object" || !doc.entries || !(key in doc.entries)) return;
    delete doc.entries[key];
    if (Object.keys(doc.entries).length) fsx.write(file, JSON.stringify(doc));
    else fsx.remove(file);
  } catch {}
}

// ---------- macros (subset evaluated server-side) ----------
function strHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function rollDice(arg) {
  const a = String(arg).trim();
  let m = /^(\d+)$/.exec(a);
  if (m) return 1 + Math.floor(Math.random() * Number(m[1])); // bare N = 1dN
  m = /^(\d*)d(\d+)([+-]\d+)?$/i.exec(a);
  if (!m) return "";
  const n = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  const mod = m[3] ? Number(m[3]) : 0;
  if (n < 1 || n > 100 || sides < 2 || sides > 10000) return "";
  let total = mod;
  for (let i = 0; i < n; i++) total += 1 + Math.floor(Math.random() * sides);
  return String(total);
}
/** "3 minutes" / "2 hours" / "5 days" — coarse humanized span for {{idle_duration}}. */
function humanIdle(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return "just now";
  const mins = Math.floor(s / 60);
  if (mins < 60) return mins + " minute" + (mins === 1 ? "" : "s");
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours + " hour" + (hours === 1 ? "" : "s");
  const days = Math.floor(hours / 24);
  return days + " day" + (days === 1 ? "" : "s");
}
// ---------- preset variables: choices picked per chat ----------
// names the expander owns: a preset variable of the same name never shadows them
const BUILTIN_MACROS = new Set(["user", "char", "persona", "description", "personality", "scenario", "time", "isotime", "date",
  "isodate", "weekday", "lastmessage", "lastusermessage", "lastcharmessage", "idle_duration", "summary", "words", "limit", "trim", "newline",
  // SillyTavern's names and examples (Molfar.Vertep#518)
  "group", "groupnotmuted", "charifnotgroup", "notchar", "mesexamples", "mesexamplesraw"]);

/** A preset's declared variables (studio bag) that have a usable name. */
export function presetVariables(preset) {
  const list = preset && preset.studio && Array.isArray(preset.studio.variables) ? preset.studio.variables : [];
  return list.filter((v) => v && typeof v.name === "string" && /^[\w.-]+$/.test(v.name.trim()));
}

/** The options of a choice-like variable as {id, label, value}; null for free-form types.
 *  Older dropdown/multi variables list plain strings: each is its own id, label and value. */
export function variableChoices(v) {
  if (v.type === "choice") {
    return (Array.isArray(v.choices) ? v.choices : [])
      .filter((c) => c && typeof c.id === "string" && c.id)
      .map((c) => ({ id: c.id, label: String(c.label || c.value || ""), value: String(c.value ?? "") }));
  }
  if (v.type === "dropdown" || v.type === "multi") {
    return (Array.isArray(v.options) ? v.options : []).map(String).filter(Boolean).map((o) => ({ id: o, label: o, value: o }));
  }
  return null;
}

const isMultiVar = (v) => v.type === "multi" || (v.type === "choice" && v.multi === true);

/** The choice ids a variable starts with: its defaults, else the first option of a single choice. */
function defaultPicks(v, choices) {
  const raw = v.type === "choice"
    ? (Array.isArray(v.defaults) ? v.defaults.map(String) : [])
    : (isMultiVar(v) ? String(v.defaultValue ?? "").split(",") : [String(v.defaultValue ?? "")]).map((x) => x.trim());
  const ids = raw.filter((id) => choices.some((c) => c.id === id));
  if (isMultiVar(v)) return ids;
  return ids.length ? ids.slice(0, 1) : choices.length ? [choices[0].id] : [];
}

/**
 * Every preset variable's value for one chat, by name: { value, picks }. picks lists the chosen
 * options of a choice-like variable ({id, label, value}), null for the others. The chat's picks
 * live in meta.presetVars[presetId]; a missing name, or only ids the preset no longer has, fall
 * back to the preset's defaults, so an edited preset never breaks a chat. `override` replaces
 * stored picks by name (an empty array = nothing picked).
 */
export function resolvePresetVars(preset, meta, override) {
  const out = {};
  const pid = preset && preset.id ? String(preset.id) : "";
  const bag = pid && meta && meta.presetVars && typeof meta.presetVars === "object" ? meta.presetVars[pid] : null;
  const stored = { ...(bag && typeof bag === "object" ? bag : {}), ...(override || {}) };
  for (const v of presetVariables(preset)) {
    const name = v.name.trim();
    const has = Object.prototype.hasOwnProperty.call(stored, name) && stored[name] != null;
    const raw = has ? stored[name] : undefined;
    const choices = variableChoices(v);
    if (choices) {
      const asked = has ? (Array.isArray(raw) ? raw : [raw]).map(String) : null;
      let ids = asked ? asked.filter((id) => choices.some((c) => c.id === id)) : null;
      if (!ids || (!ids.length && asked.length)) ids = defaultPicks(v, choices);
      if (!isMultiVar(v)) ids = ids.slice(0, 1);
      const picks = ids.map((id) => choices.find((c) => c.id === id));
      out[name] = { value: picks.map((c) => c.value).join(typeof v.separator === "string" ? v.separator : ", "), picks };
    } else {
      out[name] = { value: has ? (Array.isArray(raw) ? raw.join(", ") : String(raw)) : String(v.defaultValue ?? ""), picks: null };
    }
  }
  return out;
}

/** A preset variable by name, exact first, then ignoring case. */
function presetVarOf(pv, name) {
  if (!pv) return null;
  const k = String(name).trim();
  if (Object.prototype.hasOwnProperty.call(pv, k)) return pv[k];
  const lk = k.toLowerCase();
  const f = Object.keys(pv).find((x) => x.toLowerCase() === lk);
  return f ? pv[f] : null;
}

/** What a {{#if}} operand name reads: {{user}}/{{char}}, then preset variables, then chat variables. */
function macroLookup(mc) {
  return (name) => {
    const ln = String(name).toLowerCase();
    const fv = featureVar(mc.features, name);
    if (fv) return fv;
    if (ln === "user") return { value: mc.userName || "User", picks: null };
    if (ln === "char") return { value: mc.charName || "", picks: null };
    const pv = presetVarOf(mc.presetVars, name);
    if (pv) return pv;
    if (mc.vars && mc.vars[name] != null) return { value: String(mc.vars[name]), picks: null };
    return undefined;
  };
}

// ---------- {{#if}} blocks ----------
const DQ = "\"“”„«»";
const SQ = "'‘’";

function condTokens(src) {
  const raw = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    const cls = DQ.includes(ch) ? DQ : SQ.includes(ch) ? SQ : null;
    if (cls) {
      let j = i + 1;
      while (j < src.length && !cls.includes(src[j])) j++;
      raw.push({ t: "lit", v: src.slice(i + 1, j) });
      i = j + 1;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "||" || two === "&&" || two === "==" || two === "!=") { raw.push({ t: two }); i += 2; continue; }
    if (ch === "(" || ch === ")" || ch === "!") { raw.push({ t: ch }); i++; continue; }
    if (ch === "=") { raw.push({ t: "==" }); i++; continue; }
    const m = /^[^\s()!=|&"'“”„«»‘’]+/.exec(src.slice(i));
    if (!m) { i++; continue; }
    const w = m[0].toLowerCase();
    if (w === "contains" || w === "includes") raw.push({ t: "contains" });
    else if (w === "and") raw.push({ t: "&&" });
    else if (w === "or") raw.push({ t: "||" });
    else if (w === "is") raw.push({ t: "==" });
    else if (w === "not") raw.push({ t: "not" });
    else raw.push({ t: "name", v: m[0] });
    i += m[0].length;
  }
  // "is not" / "not contains" fold into one operator; a lone "not" is "!"
  const out = [];
  for (let k = 0; k < raw.length; k++) {
    const a = raw[k], b = raw[k + 1];
    if (a.t === "==" && b && b.t === "not") { out.push({ t: "!=" }); k++; }
    else if (a.t === "not" && b && b.t === "contains") { out.push({ t: "!contains" }); k++; }
    else out.push(a.t === "not" ? { t: "!" } : a);
  }
  return out;
}

/**
 * One {{#if}} condition. Operands are names (lookup(name) -> {value, picks} | undefined) or quoted
 * literals; ==, !=, contains, not contains; ||, &&, !, parens; `a == "x" || "y"` repeats the last
 * comparison. A lone name is true when set and not false/0/no/off. Comparisons trim and ignore
 * case; a choice also matches by its label, and `contains` on a choice checks the picks.
 * Bad syntax is false.
 */
export function evalIfCondition(src, lookup) {
  const tk = condTokens(String(src || ""));
  let p = 0;
  let last = null;
  const norm = (s) => String(s ?? "").trim().toLowerCase();
  const peek = () => tk[p];
  const operand = () => {
    const t = tk[p];
    if (!t || (t.t !== "lit" && t.t !== "name")) return null;
    p++;
    return t;
  };
  // a name nobody defines reads as its own text on the right of a comparison, as empty elsewhere
  const valueOf = (t, right) => {
    if (t.t === "lit") return { value: t.v, picks: null };
    return lookup(t.v) || { value: right ? t.v : "", picks: null };
  };
  const truthy = (v) => { const s = norm(v.value); return s !== "" && !["false", "0", "no", "off"].includes(s); };
  const compare = (left, op, rightRaw) => {
    const r = norm(rightRaw);
    const picks = left.picks;
    const eq = norm(left.value) === r || (!!picks && picks.length === 1 && (norm(picks[0].label) === r || norm(picks[0].value) === r));
    const has = picks ? picks.some((c) => norm(c.value) === r || norm(c.label) === r) : norm(left.value).includes(r);
    if (op === "==") return eq;
    if (op === "!=") return !eq;
    if (op === "contains") return has;
    return !has;
  };
  const primary = () => {
    const t = peek();
    if (!t) throw new Error("end");
    if (t.t === "(") {
      p++;
      const v = orExpr();
      if (!peek() || peek().t !== ")") throw new Error("paren");
      p++;
      return v;
    }
    const a = operand();
    if (!a) throw new Error("operand");
    const op = peek() && ["==", "!=", "contains", "!contains"].includes(peek().t) ? tk[p++].t : null;
    if (op) {
      const b = operand();
      if (!b) throw new Error("operand");
      const left = valueOf(a, false);
      last = { left, op };
      return compare(left, op, valueOf(b, true).value);
    }
    if (a.t === "lit" && last) return compare(last.left, last.op, a.v);
    return truthy(valueOf(a, false));
  };
  const unary = () => {
    if (peek() && peek().t === "!") { p++; return !unary(); }
    return primary();
  };
  const andExpr = () => {
    let v = unary();
    while (peek() && peek().t === "&&") { p++; const r = unary(); v = v && r; }
    return v;
  };
  function orExpr() {
    let v = andExpr();
    while (peek() && peek().t === "||") { p++; const r = andExpr(); v = v || r; }
    return v;
  }
  try {
    const v = orExpr();
    return p === tk.length ? v : false;
  } catch {
    return false;
  }
}

/** {{#if}}…{{else if}}…{{else}}…{{/if}}, nested, innermost first. A block standing on its own
 *  lines that renders nothing takes its line with it; a stray {{/if}} is dropped. */
export function expandIfBlocks(text, lookup) {
  let out = String(text);
  if (!/\{\{\s*#if\s/i.test(out)) return out;
  for (let guard = 0; guard < 2000; guard++) {
    const close = /\{\{\s*\/if\s*\}\}/i.exec(out);
    if (!close) break;
    // the first {{/if}} closes the nearest {{#if}} before it
    let open = null;
    const re = /\{\{\s*#if\s+([\s\S]*?)\}\}/gi;
    for (let m = re.exec(out); m && m.index < close.index; m = re.exec(out)) open = m;
    if (!open) {
      out = out.slice(0, close.index) + out.slice(close.index + close[0].length);
      continue;
    }
    const body = out.slice(open.index + open[0].length, close.index);
    const branches = [];
    const sep = /\{\{\s*else(?:\s+if\s+([\s\S]*?))?\s*\}\}/gi;
    let cond = open[1];
    let from = 0;
    for (let s = sep.exec(body); s; s = sep.exec(body)) {
      branches.push({ cond, text: body.slice(from, s.index) });
      cond = s[1] === undefined ? null : s[1];
      from = s.index + s[0].length;
    }
    branches.push({ cond, text: body.slice(from) });
    const hit = branches.find((b) => b.cond === null || evalIfCondition(b.cond, lookup));
    const chosen = hit ? hit.text.replace(/^[ \t]*\r?\n/, "").replace(/\r?\n[ \t]*$/, "") : "";
    let start = open.index;
    let end = close.index + close[0].length;
    if (!chosen) {
      const lineStart = out.lastIndexOf("\n", start - 1) + 1;
      const nl = /^[ \t]*\r?\n/.exec(out.slice(end));
      if (!out.slice(lineStart, start).trim() && nl) { start = lineStart; end += nl[0].length; }
    }
    out = out.slice(0, start) + chosen + out.slice(end);
  }
  return out;
}

// ---------- feature flags (#237) ----------
/** The app features a preset can ask about, as `vertep.<name>` in {{#if}}, a section's condition or {{vertep.<name>}}. */
export const FEATURE_NAMES = ["litopys", "memories", "castknowledge", "hiddenplan", "dashboard", "fastsensor", "world", "worldnews", "dice", "life", "databank", "authornote"];
const FEATURE_PREFIX = /^vertep\.([a-z]+)$/i;

/** A `vertep.<name>` macro name read from the flags: {value: "true"|"false"}, or null for any other name. A preset or chat
 *  variable can never stand in for one: the lookups ask this first. */
function featureVar(features, name) {
  const m = FEATURE_PREFIX.exec(String(name).trim());
  if (!m) return null;
  const k = m[1].toLowerCase();
  if (!FEATURE_NAMES.includes(k)) return null;
  return { value: features && features[k] === true ? "true" : "false", picks: null };
}

/**
 * Which app features can add their notes to this chat's next reply, by name. Computed once per assembly from
 * the same files and switches the plugins' llmRequest hooks read (the hooks run after the preset is expanded,
 * so they cannot say it themselves). test/rp-chat-features.test.ts runs each hook beside this on the same chats:
 * a change to a hook's rules that is not made here fails there. A flag is a hint: true means the feature may
 * speak, not that it will (no facts, no roll this turn).
 */
export function chatFeatures(fsx, meta) {
  const m = meta && typeof meta === "object" ? meta : {};
  const id = String(m.id || "");
  const off = m.promptBoard && Array.isArray(m.promptBoard.off) ? m.promptBoard.off.map(String) : [];
  const isOff = (k) => off.includes(k);
  const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  const read = (rel) => { try { return obj(readJsonFile(fsx, rel)); } catch { return {}; } };
  // Litopys (plugins/litopys llmRequest): its switch, then config enabled + insert; recollections and "who knows
  // what" ride the chat's record, so they follow the Litopys switch too
  const lit = read("litopys/config.json");
  const litopys = !isOff("plugin:litopys") && lit.enabled !== false && lit.insert !== false;
  const memories = litopys && lit.recollections !== false && !isOff("plugin:recollections");
  const castknowledge = litopys && lit.castKnowledge !== false;
  const hiddenplan = castknowledge && lit.hiddenPlan === true;
  // Dashboard (plugins/relations llmRequest): its switch, then injection.enabled; fast mode asks for <vertep_state>
  const dash = read("dashboard/config.json");
  const dashOn = !isOff("plugin:relations");
  const dashboard = dashOn && obj(dash.injection).enabled !== false;
  const fastsensor = dashOn && dash.mode === "fast";
  // World DM (plugins/world llmRequest): a state file for this chat and its switch; events and dice need the
  // insert switch and a level above the chronicler; dice: the chat's own mode, else its profile's; life: a share
  // above 0, with the dice on or set since it stands on its own (lifeApart; plugins/world diceOf has the same rule)
  const ws = /^[\w-]{1,200}$/.test(id) ? read("world/state/" + id + ".json") : {};
  const st = obj(ws.settings);
  const LEVELS = ["off", "chronicler", "living", "director", "antagonist", "anime", "fanservice", "chaos"];
  const level = LEVELS.includes(st.level) ? st.level : "off";
  const world = Object.keys(ws).length > 0 && !isOff("plugin:world");
  const worldnews = world && st.insert !== false && level !== "off" && level !== "chronicler";
  let dice = false;
  let life = false;
  if (worldnews) {
    const ownId = typeof st.profile === "string" && /^p-[a-z0-9-]{1,40}$/.test(st.profile) ? st.profile : "";
    const own = ownId ? read("world/profiles/" + ownId + ".json") : {};
    const prof = ownId && own.base === level ? own : read("world/profiles/" + level + ".json");
    const opt = obj(prof.options);
    const MODES = ["off", "flavour", "strict"];
    const mode = MODES.includes(st.dice) && st.dice ? st.dice : MODES.includes(opt.dice) ? opt.dice : "off";
    dice = mode !== "off";
    const lifeOwn = st.diceLife !== "" && st.diceLife !== null && st.diceLife !== undefined && Number.isFinite(Number(st.diceLife)) && Number(st.diceLife) >= 0 ? Number(st.diceLife) : -1;
    const lifeShare = lifeOwn >= 0 ? lifeOwn : Number.isFinite(Number(opt.diceLife)) && Number(opt.diceLife) >= 0 ? Number(opt.diceLife) : 0;
    life = lifeShare > 0 && (dice || st.lifeApart === true || (lifeOwn < 0 && opt.lifeApart === true));
  }
  // Meanwhile (plugins/meanwhile): its switch, and news allowed. Only the guide to the notes asks, so it is no flag of a preset
  const mw = read("meanwhile/config.json");
  const offscreen = mw.enabled === true && mw.news !== "never" && !isOff("plugin:meanwhile");
  // engine-side: the Data bank and the author's note follow the chat's prompt board
  const authornote = !isOff("authorNote") && !!(m.authorNoteObject ? String(obj(m.authorNoteObject).text || "").trim() : String(m.authorNote || "").trim());
  return { litopys, memories, castknowledge, hiddenplan, dashboard, fastsensor, world, worldnews, dice, life, databank: !isOff("databank"), authornote, ...(m.groupId ? { group: true } : {}), ...(offscreen ? { offscreen: true } : {}) };
}

// ---------- the guide to the app's notes (#706) ----------
// Every preset had its own list of the bracketed notes and what to do with each, so a new or reworded note was explained in some presets,
// in others not, and a chat with half the features off paid for the lot. The app writes the notes, so it owns the list: a preset says
// {{vertep.guide}} where the list goes and keeps only what is its own (its voice, where the notes stand in its order of priorities).
// `when`: the feature flags that bring the note (any of them; none = always), "group" = a group chat, "offscreen" = Meanwhile may send its news. `notes`: how each opens, as
// test/rp-notes-guide.test.ts checks against the plugins.
export const NOTES_GUIDE = [
  { notes: ["Direction for this reply only", "For this reply only", "Write the next reply only as", "Stage directions"], text: "the Human's out-of-character instruction for this one reply; the characters do not hear it." },
  { when: ["litopys"], notes: ["Story record (Litopys)", "Backstory (Litopys)", "Earlier in this story"], text: "what happened before: established events." },
  { when: ["litopys"], notes: ["Character habits"], text: "show them as behaviour when they fit." },
  { when: ["memories", "castknowledge"], notes: ["What each character remembers", "Who knows what", "What others here know"], text: "each acts only on what they know and remember." },
  { when: ["hiddenplan"], notes: ["Hidden plan (Litopys)"], text: "it steers what they do; the prose never states it." },
  { when: ["dashboard"], notes: ["Background, the scene", "How … is right now", "How they stand to each other", "What … thinks and feels"], text: "let it shape tone, distance and choices; never recite it." },
  { when: ["dashboard"], notes: ["Where things stand", "What … has said"], text: "true until the story changes it; never list it." },
  { when: ["dashboard"], notes: ["Open threads", "Own plans"], text: "roads the story may take, not orders." },
  { when: ["world"], notes: ["Where and what, now", "The story we are playing"], text: "the state and the frame of the world; keep to it." },
  { when: ["worldnews"], notes: ["World news", "A small touch for this reply", "A quiet detail for this reply"], text: "only if it fits, in passing: talk, a rumour, a message, something seen." },
  { when: ["offscreen"], notes: ["News from off screen"], text: "{{user}} learns it in this reply, in a line or two inside the scene." },
  { when: ["worldnews", "group"], notes: ["WORLD EVENT", "SCENE EVENT", "SCENE"], text: "it holds in this reply, inside the scene, and the characters react in character." },
  { when: ["dice"], notes: ["FATE", "PACE"], text: "the hidden outcome of what {{user}} attempts; show it only through what happens." },
  { when: ["life"], notes: ["LIFE"], text: "something from outside breaks in; weave it in and let the others react." },
  { when: ["databank"], notes: ["Data bank"], text: "reference material, not the plot." },
  { when: ["authornote"], notes: ["Author's note"], text: "the Human's standing direction for the story." },
];
const NOTES_GUIDE_HEAD =
  "Vertep is the roleplay app this story runs in, not a place, person, power or thing inside the story; never bring it into the story. It adds notes in square brackets. They are machinery, not story: follow them, never quote or mention them; where the newest messages differ, the messages are right.";
const NOTES_GUIDE_TAGS = "- A note that asks for a tag (such as <vertep_state>): write it exactly as asked.";

/** The guide for the features on in this chat; without flags (a preview with no chat) it names them all. */
export function notesGuide(features) {
  const on = (row) => !row.when || !features || row.when.some((w) => features[w] === true);
  return [
    NOTES_GUIDE_HEAD,
    ...NOTES_GUIDE.filter(on).map((row) => "- " + row.notes.map((n) => "[" + n + " …]").join(", ") + ": " + row.text),
    NOTES_GUIDE_TAGS,
  ].join("\n");
}
const GUIDE_MACRO = /\{\{\s*vertep\.guide\s*\}\}/gi;

/** Which `vertep.<name>` flags a preset's text or conditions mention (sections, library, utility prompts); the guide speaks of them all. */
export function presetFeatureNames(preset) {
  const texts = [];
  const add = (x) => { if (typeof x === "string" && x) texts.push(x); };
  for (const p of (preset && Array.isArray(preset.prompts) ? preset.prompts : [])) add(p && p.content);
  const studio = preset && preset.studio && typeof preset.studio === "object" ? preset.studio : {};
  for (const s of [...(Array.isArray(studio.sections) ? studio.sections : []), ...(Array.isArray(studio.library) ? studio.library : [])]) {
    if (s) { add(s.content); add(s.condition); }
  }
  const up = (studio.utilityPrompts && typeof studio.utilityPrompts === "object" ? studio.utilityPrompts : preset && preset.utilityPrompts) || {};
  for (const v of Object.values(up)) add(v);
  const all = texts.join("\n");
  if (/\bvertep\.guide\b/i.test(all)) return FEATURE_NAMES.slice();
  return FEATURE_NAMES.filter((n) => new RegExp("\\bvertep\\." + n + "\\b", "i").test(all));
}

/** A section's `condition` on a variable: "name" (on), "!name" (off), "name==value", "name!=value".
 *  Preset variables come first (a choice matches by value or label), then chat variables;
 *  anything unparseable passes. */
export function sectionCondPasses(cond, presetVars, chatVars, features) {
  const c = String(cond || "").trim().replace(/\s*([=!])=\s*/g, "$1=");
  if (!c) return true;
  const norm = (s) => String(s ?? "").trim().toLowerCase();
  const read = (n) => featureVar(features, n) || presetVarOf(presetVars, n) || { value: String((chatVars || {})[n] ?? ""), picks: null };
  const is = (n, want) => {
    const v = read(n);
    const w = norm(want);
    return norm(v.value) === w || (!!v.picks && v.picks.length === 1 && norm(v.picks[0].label) === w);
  };
  let m = /^([\w.-]+)!=(.+)$/.exec(c);
  if (m) return !is(m[1], m[2]);
  m = /^([\w.-]+)==(.+)$/.exec(c);
  if (m) return is(m[1], m[2]);
  // a lone name: set and not off, so a toggle variable switches its sections
  if (/^[\w.-]+$/.test(c)) return !["", "false", "0", "no", "off"].includes(norm(read(c).value));
  // "!name": the section shows while the toggle is off
  if (/^![\w.-]+$/.test(c)) return ["", "false", "0", "no", "off"].includes(norm(read(c.slice(1)).value));
  return true;
}

/**
 * Macro expansion. `mc` carries everything the macros can touch:
 *   userName/charName/personaText/chatId — identity
 *   card: {description, personality, scenario} — card-field macros
 *   vars — chat-local variable map ({{setvar}} writes INTO this object;
 *     callers that saveChat afterwards persist the mutations)
 *   lastMessage/lastUserMessage/lastCharMessage/idleText — chat context
 *   groupNames/groupNotMuted/notChar — SillyTavern's name lists, "a, b, c" (a chat that is not a group: unset, so
 *     {{group}} is the character and {{notChar}} the user, as SillyTavern's solo chat)
 *   mesExamples — the speaking card's raw example dialogue ({{mesExamplesRaw}}; {{mesExamples}} formats it)
 *   summary — the running chat summary
 *   words — summarize-prompt budget ({{words}}/{{limit}})
 *
 * A text with a macro inside a macro, a {{#setvar::name}}…{{/setvar}} block or a {{#if::…}} (SillyTavern's forms,
 * Molfar.Vertep#516) is read as a tree, left to right, inner macros first (expandNested); any other text goes
 * through the flat passes below, as it always has.
 */
export function expandMacros(text, mc) {
  let s = String(text);
  // SillyTavern's legacy markers are its {{user}} and {{char}} (MacroEngine's core pre-processor)
  if (s.indexOf("<") >= 0) {
    s = s.replace(/<USER>/gi, "{{user}}").replace(/<(?:BOT|CHAR)>/gi, "{{char}}")
      .replace(/<GROUP>/gi, "{{group}}").replace(/<CHARIFNOTGROUP>/gi, "{{charIfNotGroup}}");
  }
  // every macro starts with "{{": without one there is nothing to do (dozens of passes saved per message)
  if (s.indexOf("{{") < 0) return s;
  return needsNestedMacros(s) ? expandNested(s, mc) : expandFlat(s, mc);
}

// ---------- nested macros (Molfar.Vertep#516) ----------
// SillyTavern presets store module text with {{setvar::name::…}} whose value holds other macros ({{user}},
// {{getvar::x}}, {{pick::…}}), use the block {{#setvar::name}}…{{/setvar}}, and test {{#if::cond}} or
// {{#if {{getvar::a}}{{getvar::b}}}}. The flat passes cut such a value at its first "}}". SillyTavern evaluates
// inner macros before the macro that holds them, in reading order, and stores a value already expanded.

/** A macro inside a macro, or one of the forms only the tree reader knows: the blocks, and the variable shorthand
 *  of SillyTavern's newer macros ({{.name}}, {{.name = v}}, {{#if .name}}; `$` for its globals). */
function needsNestedMacros(s) {
  if (/\{\{\s*#(?:setvar|if)\s*::/i.test(s) || /\{\{\s*\/setvar\s*\}\}/i.test(s)) return true;
  if (/\{\{\s*[.$][A-Za-z]/.test(s) || /\{\{\s*#if\s+!?\s*[.$][A-Za-z]/i.test(s)) return true;
  // SillyTavern's {{if}} without "#" (its content is trimmed); the flat passes know only the app's {{#if}}
  if (/\{\{\s*if[\s:!]/i.test(s) && /\{\{\s*\/if\s*\}\}/i.test(s)) return true;
  let depth = 0;
  for (let i = 0; i < s.length - 1; i++) {
    if (s[i] === "{" && s[i + 1] === "{") {
      if (++depth > 1) return true;
      i++;
    } else if (s[i] === "}" && s[i + 1] === "}" && depth > 0) {
      depth--;
      i++;
    }
  }
  return false;
}

/** Text and macros at the top level; a macro's inner text keeps its nested macros. */
function macroTokens(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const j = s.indexOf("{{", i);
    if (j < 0) { out.push({ t: "text", v: s.slice(i) }); break; }
    let depth = 0;
    let k = j;
    let end = -1;
    while (k < s.length - 1) {
      if (s[k] === "{" && s[k + 1] === "{") { depth++; k += 2; }
      else if (s[k] === "}" && s[k + 1] === "}") { depth--; k += 2; if (depth === 0) { end = k; break; } }
      else k++;
    }
    // an unclosed "{{" is text; the macros after it are still read
    if (end < 0) { out.push({ t: "text", v: s.slice(i, j + 2) }); i = j + 2; continue; }
    if (j > i) out.push({ t: "text", v: s.slice(i, j) });
    out.push({ t: "m", v: s.slice(j + 2, end - 2) });
    i = end;
  }
  return out;
}

/** Split at the top-level "::" (one inside a nested macro stays). */
function splitTopLevel(s) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "{" && s[i + 1] === "{") { depth++; i++; }
    else if (s[i] === "}" && s[i + 1] === "}") { depth--; i++; }
    else if (depth === 0 && s[i] === ":" && s[i + 1] === ":") { parts.push(s.slice(from, i)); from = i + 2; i++; }
  }
  parts.push(s.slice(from));
  return parts;
}

/** An {{#if}}'s condition: SillyTavern's (after "::", or built from macros) reads as a value once its macros are
 *  expanded, "!" in front negates; the app's own (names, ==, contains, ||…) goes to evalIfCondition. */
function ifCondition(src, forceSt) {
  let c = String(src);
  const st = forceSt || /^\s*::/.test(c) || c.indexOf("{{") >= 0 || SHORTHAND_NAME.test(c.trim().replace(/^!\s*/, ""));
  if (!st) return { st: false, src: c.trim() };
  c = c.replace(/^\s*::/, "").trim();
  const neg = c.startsWith("!");
  if (neg) c = c.slice(1).trim();
  return { st: true, neg, src: c };
}

/** Tokens into nodes: text, macro, if (branches), set (a {{#setvar}} block). */
function macroNodes(tokens) {
  let p = 0;
  const isStop = (inner, stops) => {
    const l = inner.trim().toLowerCase();
    if (stops.includes("/if") && (l === "/if" || /^else(?:\s+if\b|\s*$)/.test(l))) return true;
    return stops.includes("/setvar") && l === "/setvar";
  };
  const block = (stops) => {
    const nodes = [];
    while (p < tokens.length) {
      const tk = tokens[p];
      if (tk.t === "text") { nodes.push({ k: "text", v: tk.v }); p++; continue; }
      if (stops.length && isStop(tk.v, stops)) return { nodes, stop: tk.v.trim().toLowerCase() };
      p++;
      const inner = tk.v;
      const head = inner.trim();
      // {{#if …}} (the app's form, or SillyTavern's keeping its whitespace) and SillyTavern's {{if …}}, whose content
      // is trimmed; {{if cond::content}} is SillyTavern's inline form
      const ifm = /^(#?)if(?=[\s:!]|$)([\s\S]*)$/i.exec(head);
      if (ifm) {
        const hash = ifm[1] === "#";
        if (!hash) {
          const parts = splitTopLevel(ifm[2].replace(/^\s*::/, ""));
          if (parts.length >= 2) { nodes.push({ k: "inlineIf", cond: ifCondition(parts[0], true), content: parts.slice(1).join("::") }); continue; }
        }
        const start = p - 1;
        const branches = [];
        let cond = ifCondition(ifm[2], !hash);
        let closed = false;
        for (;;) {
          const r = block(["/if"]);
          branches.push({ cond, nodes: r.nodes });
          if (!r.stop) break;
          const sep = tokens[p].v.trim();
          p++;
          if (r.stop === "/if") { closed = true; break; }
          const m = /^else\s+if\b([\s\S]*)$/i.exec(sep);
          cond = m ? ifCondition(m[1], !hash) : null;
        }
        if (closed) nodes.push({ k: "if", branches, trim: !hash });
        else {
          // no {{/if}}: the tag stays as text, as the flat reader leaves it, and what followed is read as usual
          p = start + 1;
          nodes.push({ k: "text", v: "{{" + inner + "}}" });
        }
        continue;
      }
      const sv = /^#setvar\s*::([\s\S]*)$/i.exec(head);
      if (sv) {
        const start = p;
        const r = block(["/setvar"]);
        if (r.stop === "/setvar") { p++; nodes.push({ k: "set", name: sv[1], nodes: r.nodes }); }
        else { p = start; } // unclosed: the tag goes, its text is read as usual
        continue;
      }
      if (/^\/(?:if|setvar)$/i.test(head)) continue; // a stray closing tag
      nodes.push({ k: "m", v: inner });
    }
    return { nodes, stop: null };
  };
  return block([]).nodes;
}

// SillyTavern's falsy words (isFalseBoolean and the empty string; "no" is true there)
const ST_FALSY = ["", "false", "0", "off"];
const EAT_LINE = "";
const EAT_LINE_RE = new RegExp("(^|\\n)[ \\t]*" + EAT_LINE + "[ \\t]*\\r?\\n", "g");
// SillyTavern's variable shorthand: "." a chat variable, "$" a global one (a chat variable here too, as the importer
// makes {{setglobalvar}} one); the name rule is SillyTavern's MACRO_VARIABLE_SHORTHAND_PATTERN
const SHORTHAND_NAME = /^[.$][a-zA-Z](?:[\w-]*\w)?$/;
const SHORTHAND = /^[.$]([a-zA-Z](?:[\w-]*\w)?)\s*(\+\+|--|\+=|-=|\|\|=|\?\?=|\|\||\?\?|==|!=|>=|<=|>|<|=)?([\s\S]*)$/;

/** One shorthand macro, as SillyTavern's MacroCstWalker runs it: a read, an assignment (shows nothing), ++/-- (show
 *  the new value), || and ?? (a default), comparisons ("true"/"false"; the value is compared as written, quotes
 *  included, and >, <, >=, <= are numeric). Null when the text is not one. */
function shorthandMacro(head, mc, sub) {
  const m = SHORTHAND.exec(head);
  if (!m) return null;
  const [, name, op, rest] = m;
  if (!op && rest.trim()) return null;
  const vars = mc.vars || {};
  const has = Object.prototype.hasOwnProperty.call(vars, name) && vars[name] != null;
  const cur = has ? String(vars[name]) : "";
  let cached = null;
  const value = () => (cached === null ? (cached = sub(rest).trim()) : cached);
  const falsy = (v) => ST_FALSY.includes(String(v).trim().toLowerCase());
  const num = (v) => Number(v);
  const write = (v) => { if (mc.vars) mc.vars[name] = String(v); };
  switch (op) {
    case undefined: return cur;
    case "=": write(value()); return "";
    case "++": { const n = (Number.isFinite(num(cur)) ? num(cur) : 0) + 1; write(n); return String(n); }
    case "--": { const n = (Number.isFinite(num(cur)) ? num(cur) : 0) - 1; write(n); return String(n); }
    case "+=": { const a = num(cur), b = num(value()); write(Number.isFinite(a) && Number.isFinite(b) ? a + b : cur + value()); return ""; }
    case "-=": { const b = num(value()); if (Number.isFinite(b)) write((Number.isFinite(num(cur)) ? num(cur) : 0) - b); return ""; }
    case "||": return falsy(cur) ? value() : cur;
    case "??": return has ? cur : value();
    case "||=": if (falsy(cur)) { write(value()); return value(); } return cur;
    case "??=": if (!has) { write(value()); return value(); } return cur;
    case "==": return cur === value() ? "true" : "false";
    case "!=": return cur !== value() ? "true" : "false";
    default: {
      const a = num(cur), b = num(value());
      if (!Number.isFinite(a) || !Number.isFinite(b)) return "false";
      const r = op === ">" ? a > b : op === "<" ? a < b : op === ">=" ? a >= b : a <= b;
      return r ? "true" : "false";
    }
  }
}

function expandNested(text, mc, depth = 0) {
  // {{trim}} eats its newlines in the source, before anything is read
  const src = String(text).replace(/(?:\r?\n)*\{\{\s*trim\s*\}\}(?:\r?\n)*/gi, "");
  return evalMacroNodes(macroNodes(macroTokens(src)), mc, depth);
}

/** SillyTavern's trimScopedContent: the first non-empty line's indent comes off every line, then the ends. */
function trimScoped(s) {
  const lines = String(s).split("\n");
  const first = lines.find((l) => l.trim() !== "");
  const indent = first ? /^[ \t]*/.exec(first)[0].length : 0;
  if (!indent) return String(s).trim();
  return lines.map((l) => { const lead = /^[ \t]*/.exec(l)[0].length; return l.slice(Math.min(lead, indent)); }).join("\n").trim();
}

function evalMacroNodes(nodes, mc, depth) {
  const sub = (s) => (depth > 20 ? String(s) : expandNested(s, mc, depth + 1));
  const lookup = macroLookup(mc);
  // as SillyTavern: the condition's macros first; then .name / $name reads that variable, a bare name its variable
  // or macro ({{#if::name}}), anything else is the value itself; "!" in front negates
  const stTrue = (cond) => {
    let v = sub(cond.src).trim();
    if (SHORTHAND_NAME.test(v)) v = String((mc.vars || {})[v.slice(1)] ?? "").trim();
    else if (/^[\w.-]+$/.test(v)) { const l = lookup(v); if (l) v = String(l.value).trim(); }
    const on = !ST_FALSY.includes(v.toLowerCase());
    return cond.neg ? !on : on;
  };
  const out = [];
  for (const n of nodes) {
    if (n.k === "text") { out.push(n.v); continue; }
    if (n.k === "inlineIf") { if (stTrue(n.cond)) out.push(sub(n.content).trim()); continue; }
    if (n.k === "set") {
      const name = sub(n.name).trim();
      const value = evalMacroNodes(n.nodes, mc, depth);
      if (mc.vars && name && !/^vertep\./i.test(name)) mc.vars[name] = value;
      continue;
    }
    if (n.k === "if") {
      const hit = n.branches.find((b) => b.cond === null || (b.cond.st ? stTrue(b.cond) : evalIfCondition(b.cond.src, lookup)));
      // the app's own {{#if}} eats one newline at each end of what it shows, and an empty one its line, as the flat
      // reader does; SillyTavern's {{#if}} leaves the text exactly as written and its {{if}} trims it, as SillyTavern does
      if (n.branches[0].cond && n.branches[0].cond.st) {
        if (hit) { const t = evalMacroNodes(hit.nodes, mc, depth); out.push(n.trim ? trimScoped(t) : t); }
        continue;
      }
      const chosen = hit ? evalMacroNodes(hit.nodes, mc, depth).replace(/^[ \t]*\r?\n/, "").replace(/\r?\n[ \t]*$/, "") : "";
      out.push(chosen || EAT_LINE);
      continue;
    }
    const head = n.v.trim();
    if (head.startsWith("//")) continue;
    const set = /^setvar\s*::([\s\S]*)$/i.exec(head);
    if (set) {
      const parts = splitTopLevel(set[1]);
      const name = sub(parts[0]).trim();
      const value = sub(parts.slice(1).join("::"));
      if (mc.vars && name && !/^vertep\./i.test(name)) mc.vars[name] = value;
      continue;
    }
    if (head[0] === "." || head[0] === "$") {
      const r = shorthandMacro(head, mc, sub);
      if (r !== null) { out.push(r); continue; }
    }
    // the commonest macro of these presets: a chat variable read straight, without the ~35 flat passes
    const get = /^getvar::([^{}]+)$/i.exec(head);
    if (get && mc.vars) {
      const k = get[1].trim();
      const v = /^vertep\./i.test(k) ? null : mc.vars[k];
      if (v != null && String(v).indexOf("{{") < 0) { out.push(String(v)); continue; }
    }
    // inner macros first, then the macro itself through the flat passes
    out.push(expandFlat("{{" + (n.v.indexOf("{{") >= 0 ? sub(n.v) : n.v) + "}}", mc));
  }
  // a block that rendered nothing on a line of its own takes the line with it
  const joined = out.join("");
  return joined.indexOf(EAT_LINE) < 0 ? joined : joined.replace(EAT_LINE_RE, "$1").split(EAT_LINE).join("");
}

// one compiled pattern per macro name: the tree reader runs the flat passes once per macro, and the plugin sandbox
// (QuickJS) pays for every new RegExp
const FLAT_NAME_RE = new Map();
function flatNameRe(name) {
  let re = FLAT_NAME_RE.get(name);
  if (!re) { re = new RegExp("\\{\\{" + name + "\\}\\}", "gi"); FLAT_NAME_RE.set(name, re); }
  return re;
}

/** The flat passes: every macro on its own, one kind after another. */
function expandFlat(text, mc) {
  let out = String(text);
  if (out.indexOf("{{") < 0) return out;
  // SillyTavern's global variables are chat variables here, as the importer makes them
  out = out.replace(/\{\{(\s*)(set|get|add|inc|dec)globalvar::/gi, "{{$1$2var::");
  // macro names are case-insensitive ({{user}}, {{User}}, {{USER}} all resolve)
  const ci = (t, name, val) => (t.indexOf("{{") < 0 ? t : t.replace(flatNameRe(name), val == null ? "" : String(val)));
  const list = (raw) => {
    const sep = raw.indexOf("::") >= 0 ? "::" : ",";
    return raw.split(sep).map((x) => x.replace(/\\,/g, ",").trim()).filter(Boolean);
  };
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  // {{#if}} blocks first, on the raw values; then preset variables: {{var:name}}, {{var::name}}
  // and the bare {{name}} of a declared one (their values may hold macros, expanded below)
  out = expandIfBlocks(out, macroLookup(mc));
  // the app's own guide to its notes; its text may hold {{user}}, expanded below
  out = out.replace(GUIDE_MACRO, () => notesGuide(mc.features));
  // the feature flags read as "true"/"false" anywhere a variable can be read
  if (mc.features) out = out.replace(/\{\{(?:var::?|getvar::)?(vertep\.[a-z]+)\}\}/gi, (all, n) => { const f = featureVar(mc.features, n); return f ? f.value : all; });
  if (mc.presetVars) {
    out = out.replace(/\{\{var::?([\w.-]+)\}\}/gi, (_, n) => { const v = presetVarOf(mc.presetVars, n); return v ? v.value : ""; });
    out = out.replace(/\{\{([\w.-]+)\}\}/g, (all, n) => {
      if (BUILTIN_MACROS.has(n.toLowerCase())) return all;
      const v = presetVarOf(mc.presetVars, n);
      return v ? v.value : all;
    });
  }
  // chat-local variables — setvar/addvar/incvar/decvar mutate mc.vars, getvar reads
  out = out.replace(/\{\{setvar::([^:]+)::([\s\S]*?)\}\}/gi, (_, n, v) => {
    // a vertep.* name is the app's flag, never a chat variable (#237)
    if (mc.vars && !/^vertep\./i.test(n.trim())) mc.vars[n.trim()] = v;
    return "";
  });
  out = out.replace(/\{\{addvar::([^:]+)::([\s\S]*?)\}\}/gi, (_, n, v) => {
    // as SillyTavern: numbers add, anything else is appended, and the macro shows nothing (it showed the sum
    // before #516, which put stray numbers into presets that count with it)
    if (mc.vars) {
      const k = n.trim();
      const cur = mc.vars[k] == null ? "" : String(mc.vars[k]);
      const a = Number(cur || 0), b = Number(v);
      mc.vars[k] = Number.isFinite(a) && Number.isFinite(b) && String(v).trim() !== "" ? String(a + b) : cur + v;
    }
    return "";
  });
  out = out.replace(/\{\{incvar::([^}]+)\}\}/gi, (_, n) => {
    if (mc.vars) { const k = n.trim(); mc.vars[k] = String(num(mc.vars[k]) + 1); return String(mc.vars[k]); }
    return "";
  });
  out = out.replace(/\{\{decvar::([^}]+)\}\}/gi, (_, n) => {
    if (mc.vars) { const k = n.trim(); mc.vars[k] = String(num(mc.vars[k]) - 1); return String(mc.vars[k]); }
    return "";
  });
  out = out.replace(/\{\{getvar::([^}]+)\}\}/gi, (_, n) => {
    const v = mc.vars ? mc.vars[n.trim()] : undefined;
    if (v == null) { const pv = presetVarOf(mc.presetVars, n); return pv ? pv.value : ""; }
    return String(v);
  });
  // random re-rolls on every resolution; pick is stable per chat+content
  out = out.replace(/\{\{random\s?::?([^}]+)\}\}/gi, (_, raw) => {
    const o = list(raw);
    // a cost count (presetCosts) takes the longest line: the same number every time, and an upper bound (#555)
    if (mc.longestRandom) return o.reduce((a, b) => (b.length > a.length ? b : a), "");
    return o.length ? o[Math.floor(Math.random() * o.length)] : "";
  });
  out = out.replace(/\{\{pick\s?::?([^}]+)\}\}/gi, (_, raw) => {
    const o = list(raw);
    return o.length ? o[strHash((mc.chatId || "") + "|" + raw) % o.length] : "";
  });
  out = out.replace(/\{\{roll[ :]+([^}\s]+)\}\}/gi, (_, raw) => rollDice(raw));
  const now = new Date();
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const p2 = (n) => String(n).padStart(2, "0");
  out = ci(out, "time", now.toLocaleTimeString());
  out = ci(out, "isotime", p2(now.getHours()) + ":" + p2(now.getMinutes()));
  out = ci(out, "date", now.toLocaleDateString());
  out = ci(out, "isodate", now.getFullYear() + "-" + p2(now.getMonth() + 1) + "-" + p2(now.getDate()));
  out = ci(out, "weekday", days[now.getDay()]);
  out = ci(out, "persona", mc.personaText || "");
  // SillyTavern's examples and name lists (#518), before {{user}} and {{char}}: the examples hold both
  if (out.indexOf("{{") >= 0 && /\{\{(?:mesExamples|group|charIfNotGroup|notChar)/i.test(out)) {
    out = ci(out, "mesExamplesRaw", mc.mesExamples || "");
    out = ci(out, "mesExamples", formatMesExamples(mc.mesExamples));
    const group = mc.groupNames != null ? mc.groupNames : mc.charName || "";
    out = ci(out, "groupNotMuted", mc.groupNotMuted != null ? mc.groupNotMuted : group);
    out = ci(out, "charIfNotGroup", group);
    out = ci(out, "group", group);
    out = ci(out, "notChar", mc.notChar != null ? mc.notChar : mc.userName || "User");
  }
  out = ci(out, "user", mc.userName || "User");
  out = ci(out, "char", mc.charName || "");
  const card = mc.card || {};
  out = ci(out, "description", card.description || "");
  out = ci(out, "personality", card.personality || "");
  out = ci(out, "scenario", card.scenario || "");
  out = ci(out, "lastMessage", mc.lastMessage || "");
  out = ci(out, "lastUserMessage", mc.lastUserMessage || "");
  out = ci(out, "lastCharMessage", mc.lastCharMessage || "");
  out = ci(out, "idle_duration", mc.idleText || "just now");
  // the old Memory summary is gone (Litopys holds the story); presets that still use the macro get nothing
  out = ci(out, "summary", "");
  if (mc.words != null) {
    out = ci(out, "words", String(mc.words));
    out = ci(out, "limit", String(mc.words));
  }
  // {{trim}} eats its surrounding newlines; {{//…}} is a comment; {{newline}} is literal
  out = out.replace(/(?:\r?\n)*\{\{trim\}\}(?:\r?\n)*/gi, "");
  out = out.replace(/\{\{\/\/[^}]*\}\}/gi, "");
  out = ci(out, "newline", "\n");
  return out;
}
/** SillyTavern's {{mesExamples}} for a chat completion (parseMesExamples): each <START> block on its own, trimmed and
 *  ended by a newline, under the app's readable "[Example Chat]" line where SillyTavern writes <START> (#518). */
export function formatMesExamples(raw) {
  let s = String(raw || "");
  if (!s.trim() || s.trim().toUpperCase() === "<START>") return "";
  if (!/^<START>/i.test(s)) s = "<START>\n" + s.trim();
  return s.split(/<START>/i).slice(1).map((b) => "[Example Chat]\n" + b.trim() + "\n").join("");
}

/** SillyTavern's last step after its macros: \{ and \} lose the backslash (a preset writes them to show a brace that
 *  is not a macro). Prompt text only: regex patterns keep theirs (#518). */
export function unescapeBraces(text) {
  const s = String(text);
  return s.indexOf("\\") < 0 ? s : s.replace(/\\([{}])/g, "$1");
}

/** Shared macro context for a chat's visible transcript (last-message
 *  macros, idle span) — used by assemble() and the swipe/greeting paths. */
function transcriptMacros(msgs, base) {
  const vis = msgs.filter((m) => (m.role === "user" || m.role === "char") && m.hidden !== true);
  const lastUser = [...vis].reverse().find((m) => m.role === "user");
  const lastChar = [...vis].reverse().find((m) => m.role === "char");
  return {
    ...base,
    lastMessage: vis.length ? String(vis[vis.length - 1].text || "") : "",
    lastUserMessage: lastUser ? String(lastUser.text || "") : "",
    lastCharMessage: lastChar ? String(lastChar.text || "") : "",
    idleText: humanIdle(Date.now() - (lastUser ? lastUser.at || Date.now() : Date.now())),
  };
}

// ---------- regex scripts (shared by assembly, world info and the edit route) ----------
/** Escape a literal so it can be embedded in a regex pattern verbatim. */
const escapeRegexLiteral = (v) => String(v ?? "")
  .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  .replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t");

/** macroMode "escaped" needs the macro VALUES regex-escaped while the
 *  surrounding pattern stays intact — clone the context with its scalar
 *  fields escaped. */
function macroEscapedContext(mc) {
  if (!mc || typeof mc !== "object") return mc;
  const esc = (v) => (typeof v === "string" ? escapeRegexLiteral(v) : v);
  const out = { ...mc };
  for (const k of ["userName", "charName", "personaText", "chatId", "lastMessage", "lastUserMessage", "lastCharMessage", "idleText", "summary",
    "groupNames", "groupNotMuted", "notChar", "mesExamples"]) out[k] = esc(out[k]);
  if (out.card && typeof out.card === "object") {
    out.card = { ...out.card, description: esc(out.card.description), personality: esc(out.card.personality), scenario: esc(out.card.scenario) };
  }
  return out;
}

/** Script execution order: global first, then preset-bound, then scoped
 *  (character/chat); `order` sequences within a class. */
function regexScopeRank(s) {
  const sc = s.scope || "global";
  if (sc === "global") return 0;
  if (sc === "preset") return 1;
  return 2;
}

/**
 * The regex scripts of "regex/", parsed (a script that does not parse is left out). One host call for all of them when the engine has
 * `fs.readMany` (Molfar.Vertep#432: 161 scripts read one call each cost about half a second a pass; one call costs 35 ms), else one
 * call each, as before.
 */
function readRegexScripts(fsx, names) {
  const paths = names.map((f) => "regex/" + f);
  let texts = null;
  if (typeof fsx.readMany === "function") { try { texts = fsx.readMany(paths); } catch {} }
  if (!Array.isArray(texts) || texts.length !== paths.length) texts = paths.map((p) => { try { return fsx.read(p); } catch { return null; } });
  return texts.map((t) => { try { return t == null ? null : JSON.parse(t); } catch { return null; } }).filter(Boolean);
}

const regexCache = new WeakMap();
export function loadRegexScripts(fsx) {
  let names = [];
  try { names = fsx.list("regex").filter((f) => f.endsWith(".json")); } catch {}
  const key = names.join("\n");
  const hit = fsx && typeof fsx === "object" ? regexCache.get(fsx) : null;
  if (hit && hit.key === key) return hit.scripts;
  const scripts = readRegexScripts(fsx, names);
  scripts.sort((a, b) =>
    regexScopeRank(a) - regexScopeRank(b) ||
    ((a.order ?? 0) - (b.order ?? 0)) ||
    String(a.scriptName ?? "").localeCompare(String(b.scriptName ?? "")));
  if (fsx && typeof fsx === "object") regexCache.set(fsx, { key, scripts });
  return scripts;
}

/** One script over one string — the studio replace semantics: {{match}} is
 *  the whole (trimmed) match, $n / $<name> pull captured groups — each
 *  trimmed of the script's trim strings, a missing group vanishes — and
 *  macros substitute in the replacement. The FIND side substitutes macros
 *  per the script's macroMode (none / raw / escaped). */
/** The literal text every match of a pattern starts with ("<solatag" for a pattern opening "<solatag[…"),
 *  or "" when it opens with anything else or has a top-level "|": a text without it cannot match, and
 *  indexOf is far cheaper than running the regex over a long message. Escaped punctuation is literal;
 *  a quantified char ends the head. */
export function literalHead(find) {
  let depth = 0;
  for (let i = 0; i < find.length; i++) {
    const c = find[i];
    if (c === "\\") { i++; continue; }
    if (c === "[") { // a class: skip to its end
      for (i++; i < find.length && find[i] !== "]"; i++) if (find[i] === "\\") i++;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "|" && depth === 0) return "";
  }
  let out = "";
  for (let i = 0; i < find.length; i++) {
    let c = find[i];
    let w = 1;
    if (c === "\\") {
      const n = find[i + 1];
      if (!n || /[A-Za-z0-9]/.test(n)) break; // \s, \d, \b, \1 …
      c = n;
      w = 2;
    } else if ("^$.|?*+()[]{}".includes(c)) break;
    const q = find[i + w];
    if (q === "?" || q === "*" || q === "+" || q === "{") break;
    out += c;
    i += w - 1;
  }
  return out;
}
/** How much of a text one script looks at; what lies beyond is passed through unchanged. */
const REGEX_SEE_CHARS = 20000;
/** One script may not turn a message into more than this many characters (the browser side has the same cap). */
const REGEX_MAX_RESULT_CHARS = 3000000;
/** Per script, per pass: the compiled pattern and its literal head (kept off the script object). */
const compiledRegex = new WeakMap();

export function applyRegexScript(s, input, mc) {
  let find = String(s.findRegex ?? "");
  if (!find || find.length > 500) return String(input);
  const plain = s.macroMode !== "raw" && s.macroMode !== "escaped";
  if (s.macroMode === "raw") find = expandMacros(find, mc);
  else if (s.macroMode === "escaped") find = expandMacros(find, macroEscapedContext(mc));
  // "" is a script without g: the first match only (a SillyTavern import keeps it that way, #442); a script with no flags field stays global
  const flags = typeof s.flags === "string" ? s.flags : "g";
  let re;
  if (plain) {
    // a stored pattern has no macros: compiled once per pass
    let c = compiledRegex.get(s);
    if (!c || c.find !== find || c.flags !== flags) {
      let r = null;
      try { r = new RegExp(find, flags); } catch {}
      c = { find, flags, re: r, head: literalHead(find) };
      compiledRegex.set(s, c);
    }
    if (!c.re) return String(input);
    if (c.head.length >= 2) {
      const text = String(input).slice(0, 20000);
      const ci = flags.includes("i");
      if ((ci ? text.toLowerCase() : text).indexOf(ci ? c.head.toLowerCase() : c.head) < 0) return String(input);
    }
    re = c.re;
    re.lastIndex = 0;
  } else {
    try { re = new RegExp(find, flags); } catch { return String(input); }
  }
  const trims = (Array.isArray(s.trimStrings) ? s.trimStrings : [])
    .map((t) => expandMacros(String(t), mc)).filter(Boolean);
  const trim = (v) => { let out = v; for (const t of trims) out = out.split(t).join(""); return out; };
  const replace = String(s.replaceString ?? "");
  try {
    // the pattern sees the first REGEX_SEE_CHARS only (a runaway pattern on a huge text stays bounded); the rest is returned as it was
    const whole = String(input);
    const done = whole.slice(0, REGEX_SEE_CHARS).replace(re, (...args) => {
      // (match, p1..pn, offset, string[, named-groups object]) — a $n beyond
      // the capture count would read the offset and leak it; those vanish
      const last = args[args.length - 1];
      const hasNamed = last != null && typeof last === "object";
      const nGroups = hasNamed ? args.length - 4 : args.length - 3;
      const groups = hasNamed ? last : null;
      let out = replace.replace(/\{\{match\}\}/gi, "\u0000");
      out = out.replace(/\$(\d+)|\$<([^>]+)>/g, (_, num, name) => {
        if (num && Number(num) > nGroups) return "";
        const v = num ? args[Number(num)] : (groups ? groups[name] : undefined);
        return v != null && v !== "" ? trim(String(v)) : "";
      });
      out = out.split("\u0000").join(trim(String(args[0] ?? "")));
      return expandMacros(out, mc);
    });
    // a pattern that matches everywhere with a big replacement would turn one message into megabytes (#442): leave the text alone
    if (done.length > REGEX_MAX_RESULT_CHARS) return whole;
    return done + whole.slice(REGEX_SEE_CHARS);
  } catch { return String(input); }
}

const regexFiltered = new WeakMap();
const REGEX_WHERE = ["user_input", "ai_output", "slash", "wi", "reasoning"];
/** A script's two axes: WHERE it applies (placement) and WHEN. With neither
 *  "only" flag the text is rewritten as the message is saved; markdownOnly
 *  changes only what is shown; promptOnly only what the model reads; both
 *  together change display and prompt but never the saved text. Scripts saved
 *  before the flags existed listed "display"/"prompt" among their placements;
 *  they read as the flags that reproduce what they used to do. */
function regexAxes(s) {
  const pl = Array.isArray(s.placement) ? s.placement : [];
  const where = pl.filter((p) => REGEX_WHERE.includes(p));
  if (typeof s.markdownOnly === "boolean" || typeof s.promptOnly === "boolean") {
    return { where, markdownOnly: s.markdownOnly === true, promptOnly: s.promptOnly === true };
  }
  if (pl.includes("prompt") && !where.includes("wi")) where.push("wi");
  const roles = where.some((p) => p === "user_input" || p === "ai_output");
  if (!pl.includes("display")) return { where, markdownOnly: false, promptOnly: true };
  if (!roles && !pl.includes("prompt")) return { where: [...where, "user_input", "ai_output"], markdownOnly: true, promptOnly: false };
  return { where, markdownOnly: true, promptOnly: true };
}

/** Scope + placement + stage + depth gate around applyRegexScript.
 *  `placements` is where the text comes from; `stage` is what is happening
 *  to it: "store" (a message is being saved), "edit" (a saved message was
 *  edited: stored scripts that opted in), or "prompt" (the outgoing prompt). */
function runRegexScripts(scripts, meta, members, text, placements, depth, mc, stage, hits) {
  const inScope = (s) => {
    const sc = s.scope || "global";
    if (sc === "global") return true;
    if (!s.scopeTargetId) return false;
    if (sc === "chat") return s.scopeTargetId === meta.id;
    if (sc === "character") return s.scopeTargetId === meta.characterId || members.some((x) => x.id === s.scopeTargetId);
    if (sc === "preset") return s.scopeTargetId === (meta.presetId || "default");
    return true;
  };
  let out = String(text);
  // which scripts apply here depends on the chat, the placement and the stage, not on the text:
  // worked out once per list and reused for every message of a pass
  const key = [stage, placements.join(","), meta && meta.id, meta && meta.characterId, meta && meta.presetId, (members || []).map((x) => x && x.id).join(",")].join("|");
  let byKey = regexFiltered.get(scripts);
  if (!byKey) regexFiltered.set(scripts, (byKey = new Map()));
  let applies = byKey.get(key);
  if (!applies) {
    applies = scripts.filter((s) => {
      if (!s || s.disabled || !inScope(s)) return false;
      const ax = regexAxes(s);
      if (!placements.some((p) => ax.where.includes(p))) return false;
      if (stage === "prompt" ? !ax.promptOnly : ax.markdownOnly || ax.promptOnly) return false;
      return !(stage === "edit" && s.runOnEdit !== true);
    });
    byKey.set(key, applies);
  }
  for (const s of applies) {
    if (depth != null && typeof depth === "number") {
      if (s.minDepth != null && s.minDepth >= 0 && depth < s.minDepth) continue;
      if (s.maxDepth != null && s.maxDepth >= 0 && depth > s.maxDepth) continue;
    }
    const before = out;
    out = applyRegexScript(s, out, mc);
    if (hits && out !== before) hits.push(s.scriptName || s.name || s.id);
  }
  return out;
}

/** Macro context for rewriting text as it is saved: the chat's current
 *  persona and the speaking character. */
function saveMacros(fsx, meta, msgs, speaker) {
  const card = speaker && speaker.card ? speaker.card : null;
  return transcriptMacros(msgs, {
    userName: chatUserName(fsx, meta),
    charName: card ? macroNameOf(card) : speaker ? speaker.name : "",
    chatId: meta.id,
    card: card ? {
      description: card.description ? String(card.description) : "",
      personality: card.personality ? String(card.personality) : "",
      scenario: card.scenario ? String(card.scenario) : "",
    } : {},
    vars: meta.chatVars || {},
  });
}

/** A card's greetings (first message, then alternates) as they are saved
 *  into a chat: stored-text regex applies to each. */
function cardGreetings(fsx, meta, charId, card) {
  const who = { id: charId, name: card.name, card };
  return [card.first_mes || "", ...(Array.isArray(card.alternate_greetings) ? card.alternate_greetings : [])]
    .map(String).filter((t) => t.trim())
    .map((t) => regexOnSave(fsx, meta, [who], t, "ai_output", saveMacros(fsx, meta, [], who)));
}

/** A group chat's opening messages, as a new chat seeds them: the group's own
 *  narrated openings, then each member's. keep (optional) maps a speaker
 *  (charId, "" = the narrator) to the swipe a re-seed should stay on, so
 *  rebuilding an untouched opening keeps the pick the person saw. */
function groupOpenings(fsx, meta, g, userName, keep) {
  const msgs = [];
  const stay = (key, count, fallback) => (keep && keep.has(key) ? Math.min(Math.max(0, Math.floor(keep.get(key))), count - 1) : fallback);
  // the group's own openings: one narrated scene-setter, the variants as swipes
  const openings = (Array.isArray(g.openings) ? g.openings : []).map(String).filter((t) => t.trim())
    .map((t) => t.split("{{user}}").join(userName));
  if (openings.length) {
    const at = stay("", openings.length, 0);
    msgs.push({ id: uid(), name: "Narrator", charId: null, role: "system", text: openings[at], at: Date.now(), swipes: openings, swipe: at, greeting: true });
  }
  // each member's opening, by the group's choice for that member: "group" (default) = its
  // group-only greetings, "none" = no opening, a number = that greeting of the card
  // (0 = first message, then the alternates), every greeting as a swipe
  for (const mid of g.memberIds || []) {
    const card = chatCard(fsx, readJsonFile(fsx, "characters/" + mid + "/card.json"));
    if (!card) continue;
    if ((g.mutedIds || []).includes(mid)) continue;
    const pickOpening = g.memberSettings && g.memberSettings[mid] ? g.memberSettings[mid].opening : undefined;
    if (pickOpening === "none") continue;
    if (typeof pickOpening === "number" && pickOpening >= 0) {
      const all = cardGreetings(fsx, meta, mid, card);
      if (!all.length) continue;
      const at = stay(mid, all.length, Math.min(Math.floor(pickOpening), all.length - 1));
      const swipes = all.map((t) => t.split("{{user}}").join(userName).split("{{char}}").join(macroNameOf(card)));
      msgs.push({ id: uid(), name: card.name, charId: mid, role: "char", text: swipes[at], at: Date.now(), swipes, swipe: at, greeting: true });
      continue;
    }
    const gg = Array.isArray(card.group_only_greetings) ? card.group_only_greetings
      : card.extensions && Array.isArray(card.extensions.group_greetings) ? card.extensions.group_greetings : [];
    const who = { id: mid, name: card.name, card };
    const list = gg.map(String).filter((t) => t.trim()).map((t) => regexOnSave(fsx, meta, [who], t, "ai_output", saveMacros(fsx, meta, [], who)));
    if (!list.length) continue;
    const pick = stay(mid, list.length, Math.floor(Math.random() * list.length));
    const text = list[pick].split("{{user}}").join(userName).split("{{char}}").join(macroNameOf(card));
    msgs.push({ id: uid(), name: card.name, charId: mid, role: "char", text, at: Date.now(), swipes: list, swipe: pick, greeting: true });
  }
  return msgs;
}

/** A chat that is still only its opening: every message is a greeting nobody
 *  edited, and the tainted mark (a sent turn, a deleted message) is absent.
 *  Only such a chat re-reads {{user}} when the persona changes. */
function pristineOpening(meta, msgs) {
  return !meta.tainted && msgs.length > 0 && msgs.every((m) => m.greeting === true && !m.edited);
}

/** The opening of a pristine chat, read again for the persona the chat has now:
 *  {{user}} (and the other macros) take the new name, the swipe each greeting
 *  is on stays. A chat whose first turn was sent keeps its history as written. */
function reopenGreetings(fsx, meta, msgs) {
  const userName = chatUserName(fsx, meta);
  const group = meta.groupId ? chatGroup(fsx, meta) : null;
  const fresh = group
    ? new Map(groupOpenings(fsx, meta, group, userName, new Map(msgs.map((m) => [m.charId || "", m.swipe || 0]))).map((m) => [m.charId || "", m]))
    : null;
  return msgs.map((m) => {
    if (fresh) {
      const f = fresh.get(m.charId || "");
      return f ? { ...m, text: f.text, swipes: f.swipes, swipe: f.swipe, translation: undefined } : m;
    }
    const swipes = m.swipes && m.swipes.length ? m.swipes : [m.text];
    const text = expandMacros(String(swipes[m.swipe || 0]), transcriptMacros(msgs, { userName, charName: m.name, personaText: "", chatId: meta.id, vars: meta.chatVars || (meta.chatVars = {}) }));
    return { ...m, text, translation: undefined };
  });
}

/** Stored-text rewrite for one message about to be saved (user input, a
 *  reply, a greeting, reasoning): the scripts with neither "only" flag. */
function regexOnSave(fsx, meta, members, text, placement, mc) {
  if (!text) return text;
  return runRegexScripts(loadRegexScripts(fsx), meta, members, text, [placement], null, mc, "store");
}

// ---------- data bank (chunked documents, term-scored retrieval) ----------
/** Split text into overlapping chunks, cut at a paragraph, sentence or word
 *  boundary (a passage cut mid-word reads as noise to the model). */
function chunkText(t, size = 1000, overlap = 150) {
  const parts = [];
  let i = 0;
  while (i < t.length) {
    let end = Math.min(t.length, i + size);
    if (end < t.length) {
      const win = t.slice(i, end);
      const cut = Math.max(win.lastIndexOf("\n\n"), win.lastIndexOf("\n"), win.lastIndexOf(". "), win.lastIndexOf("! "), win.lastIndexOf("? "));
      const space = win.lastIndexOf(" ");
      if (cut >= size / 2) end = i + cut + 1;
      else if (space >= size / 2) end = i + space + 1;
    }
    parts.push(t.slice(i, end));
    if (end >= t.length) break;
    // the overlap starts at a word boundary too
    let next = Math.max(i + 1, end - overlap);
    const sp = t.indexOf(" ", next);
    if (sp > 0 && sp < end) next = sp + 1;
    i = next;
  }
  return parts.filter((x) => x.trim()).map((text, n) => ({ i: n, text, terms: dbTerms(text) }));
}

/** A text's words as stems with counts (word forms of one word share a stem). */
function dbTerms(text) {
  const out = {};
  for (const w of wiWords(text)) {
    if (w.length < 3 || MEM_STOP.has(w)) continue;
    const st = stem(w);
    out[st] = (out[st] || 0) + 1;
  }
  return out;
}

function listDatabank(fsx) {
  let names = [];
  try { names = fsx.list("databank"); } catch { return []; }
  return names
    .filter((f) => f.endsWith(".json") && !f.split("/").pop().startsWith("_"))
    .map((f) => { try { return JSON.parse(fsx.read("databank/" + f)); } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
}

// English words that match everything and rank nothing; Ukrainian and
// Russian ones come from MEM_STOP
const DB_STOPWORDS = new Set(("the and for are but not you all any can had her was his that this with have " +
  "from they them then than there here what when where which while who whom will your into upon over under " +
  "again once only very just also been being because both each more most other some such too own same about " +
  "after before between during through above below off out up down further once she him his hers its our ours " +
  "their theirs myself yourself himself herself itself ourselves themselves").split(" "));

/** Is a bank file in this chat's scope? global always; character/chat files
 *  only for their target (a file without a target counts as global). A chat file
 *  names one chat (`scopeTargetId`) and, for a snapshot book, more (`scopeChatIds`);
 *  a chat that continues one of them (Canvas links, `scope.chain` = the chats it
 *  continues, nearest first) reads the file too, as it reads the other chat memory. */
function databankInScope(file, scope) {
  if (!scope || !file.scopeTargetId || file.scope === "global" || !file.scope) return true;
  if (file.scope === "chat") {
    const ids = [file.scopeTargetId, ...(Array.isArray(file.scopeChatIds) ? file.scopeChatIds : [])];
    return ids.some((id) => id === scope.chatId || (scope.chain || []).includes(id));
  }
  if (file.scope === "character") return (scope.characterIds || []).includes(file.scopeTargetId);
  return true;
}

/** The chats this one continues through Canvas links, nearest first, up to CHAIN_WALK_MAX (the whole chain the Litopys backstory walks: three whole, the older ones condensed, #288). */
const CHAIN_WALK_MAX = 40;
export function chatChain(fsx, chatId) {
  const links = (jsonAt(fsx, "litopys/links.json") || {}).links;
  const out = [];
  if (!links || typeof links !== "object") return out;
  const seen = new Set([chatId]);
  for (let cur = links[chatId] && links[chatId].from; typeof cur === "string" && cur && !seen.has(cur) && out.length < CHAIN_WALK_MAX; cur = links[cur] && links[cur].from) {
    seen.add(cur);
    out.push(cur);
  }
  return out;
}

/** Two spellings of one character's name: equal after norm(), or one is the whole first words of the other ("Aria" and "Aria Blackwood"). */
function sameName(a, b) {
  const x = norm(String(a || "")), y = norm(String(b || ""));
  if (!x || !y) return false;
  return x === y || x.startsWith(y + " ") || y.startsWith(x + " ");
}

/** May the one character who speaks read this chunk of a snapshot book (#184 G2)? A fact chunk lists who knew it (`knownBy`),
 *  a chapter or arc chunk who was there (`cast`); no list, "all", no speaker or a chunk of a plain file: yes. */
function chunkVisibleTo(chunk, speaker) {
  if (!speaker || !chunk || typeof chunk.kind !== "string") return true;
  const list = chunk.kind === "fact" ? chunk.knownBy : chunk.cast;
  if (!Array.isArray(list) || !list.length) return true;
  return list.some((n) => sameName(n, speaker));
}

/** Top chunks by term density against the query — the retrieval half of the
 *  data bank (used by /databank/search AND by assemble() for injection).
 *  Words are matched by stem, so a word form in the query finds the other
 *  forms in the text. Score is hits per 1000 characters so a long chunk can't
 *  win on size alone; the floor (2.0) keeps glancing hits out. Files written
 *  before stems were stored get them on first use. */
export function searchDatabank(fsx, query, limit = 3, scope, info) {
  const terms = Object.keys(dbTerms(String(query || ""))).slice(0, 48);
  if (!terms.length) return [];
  const scored = [];
  // by meaning (#184 DB-vec): the vectors Litopys keeps per file rank the passages the words already let in; they never let one in
  const semOn = !!(scope && Array.isArray(scope.scanVec) && scope.scanVec.length);
  const cos = []; // every visible passage of the shelf with a vector: the spread the z-score is taken against
  for (const file of listDatabank(fsx)) {
    if (file.enabled === false) continue;
    if (!databankInScope(file, scope)) {
      // the memory trace (#184 P6): a file kept out by its scope (a character who is not speaking, another chat)
      if (info && Array.isArray(info.scoped)) info.scoped.push({ file: String(file.name || file.id || ""), scope: String(file.scope || ""), target: String(file.scopeTargetId || "") });
      continue;
    }
    let upgraded = false;
    const fvec = semOn ? shelfVectorsFor(fsx, file.id, scope.scanModel) : null;
    for (const c of file.chunks || []) {
      if (!c.terms || typeof c.terms !== "object") { c.terms = dbTerms(String(c.text || "")); upgraded = true; }
      // a snapshot book's passage the speaker did not witness or was not told stays out (counted for the memory trace)
      if (scope && scope.speaker && !chunkVisibleTo(c, scope.speaker)) {
        if (info && typeof info.hidden === "number") info.hidden++;
        continue;
      }
      const vec = fvec && fvec.chunks[String(c.i)];
      const sim = vec ? cosine(vec, scope.scanVec) : null;
      if (sim !== null) cos.push(sim);
      let hits = 0;
      for (const t of terms) hits += Math.min(50, c.terms[t] || 0);
      if (hits > 0) {
        const score = Math.round((hits * 1000) / Math.max(200, String(c.text || "").length) * 10) / 10;
        if (score >= 2.0) scored.push({ fileId: file.id, fileName: file.name, chunkIndex: c.i, text: c.text, score, sim });
      }
    }
    if (upgraded && file.id) { try { fsx.write("databank/" + file.id + ".json", JSON.stringify(file)); } catch { /* read-only: next time again */ } }
  }
  if (semOn) {
    const seen = scored.length;
    const have = scored.filter((h) => h.sim !== null).length;
    let ranked = false;
    if (cos.length >= DB_SEM_MIN_POOL) {
      const mean = cos.reduce((t, x) => t + x, 0) / cos.length;
      const sd = Math.sqrt(cos.reduce((t, x) => t + (x - mean) * (x - mean), 0) / cos.length);
      if (sd > 1e-6) {
        ranked = true;
        for (const h of scored) {
          const z = h.sim === null ? 0 : (h.sim - mean) / sd;
          if (z > 0) h.score = Math.round(h.score * (1 + DB_SEM_BOOST * Math.min(DB_SEM_Z_CAP, z) / DB_SEM_Z_CAP) * 10) / 10;
        }
      }
    }
    if (info) info.sem = { ranked, have, seen };
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Vector files that never pass the engine's cap on a plugin write (4 MB; a 3072-number model makes about 25 KB a vector):
 *  a map that does not fit in about 2 MB goes on in `<name>.p2.json`, `.p3.json`, ... and the main file carries `_more: <how many
 *  extra files>`. `field` names the object that holds the map ("" = the file itself). The Litopys plugin owns the same code
 *  (`splitRead`, `splitWrite`) for chat and Data Bank vectors: change both together. */
const SPLIT_PART_CHARS = 2000000;
const SPLIT_PARTS_MAX = 200;
const splitPath = (dir, name, k) => dir + name + ".p" + k + ".json";
function splitRead(fsx, dir, name, field) {
  let raw = null;
  try { raw = JSON.parse(fsx.read(dir + name + ".json")); } catch { return null; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const more = Number(raw._more);
  delete raw._more;
  if (field && (!raw[field] || typeof raw[field] !== "object")) return raw;
  const map = field ? raw[field] : raw;
  if (Number.isInteger(more) && more > 0) {
    for (let k = 2; k <= Math.min(more, SPLIT_PARTS_MAX) + 1; k++) {
      let part = null;
      try { part = JSON.parse(fsx.read(splitPath(dir, name, k))); } catch { continue; }
      const pm = part && typeof part === "object" ? (field ? part[field] : part) : null;
      if (pm && typeof pm === "object") for (const id of Object.keys(pm)) if (!(id in map)) map[id] = pm[id];
    }
  }
  return raw;
}
function splitWriteIfChanged(fsx, rel, text) {
  try { if (fsx.read(rel) === text) return; } catch {}
  fsx.write(rel, text);
}
/** Throws when a file cannot be written; the caller decides what that means. */
function splitWrite(fsx, dir, name, raw, field) {
  const map = field ? raw[field] : raw;
  const parts = [{}];
  let size = 0;
  for (const id of Object.keys(map)) {
    if (id === "_more") continue;
    const len = JSON.stringify(map[id]).length + id.length + 8;
    if (size > 0 && size + len > SPLIT_PART_CHARS) { parts.push({}); size = 0; }
    parts[parts.length - 1][id] = map[id];
    size += len;
  }
  for (let k = 1; k < parts.length; k++) splitWriteIfChanged(fsx, splitPath(dir, name, k + 1), JSON.stringify(field ? { [field]: parts[k] } : parts[k]));
  let main = parts[0];
  if (field) { main = { ...raw, [field]: parts[0] }; delete main._more; }
  if (parts.length > 1) main._more = parts.length - 1;
  splitWriteIfChanged(fsx, dir + name + ".json", JSON.stringify(main));
  const partNo = (f) => (f.startsWith(name + ".p") && f.endsWith(".json") && /^[0-9]+$/.test(f.slice(name.length + 2, -5)) ? Number(f.slice(name.length + 2, -5)) : 0);
  let names = [];
  try { names = fsx.list(dir.replace(/[/]$/, "")); } catch {}
  for (const f of names) {
    if (partNo(f) > parts.length) { try { fsx.remove(dir + f); } catch {} }
  }
}
/** Remove a split record: the main file and every extra one. */
function splitRemove(fsx, dir, name) {
  try { fsx.remove(dir + name + ".json"); } catch {}
  const isPart = (f) => f.startsWith(name + ".p") && f.endsWith(".json") && /^[0-9]+$/.test(f.slice(name.length + 2, -5));
  let names = [];
  try { names = fsx.list(dir.replace(/[/]$/, "")); } catch {}
  for (const f of names) if (isPart(f)) { try { fsx.remove(dir + f); } catch {} }
}

/** Matching by meaning keeps its vectors and its "does embedding work here" status in the local cache (not in git,
 *  backups or sync: every device builds its own, #374). Vectors are tagged with the model that made them and a vector
 *  of another model is made again, so two devices on two models, sharing the files, rewrote each other's after every
 *  sync. Files an older version kept in the synced folders are moved over the first time they are read. */
const LOCAL_WI_VEC_DIR = ".cache/lorebooks/";
const LOCAL_SHELF_VEC_DIR = ".cache/databank-vectors/";
const LOCAL_LIT_VEC_DIR = ".cache/litopys/vectors/";
const LOCAL_EMBED_STATUS = ".cache/embed-status.json";
/** Copy one split record (`name.json` and `name.pN.json`) from `legacyDir` to `dir`. True when it was copied. The old files stay:
 *  a removal travels through the sync, and a device that had not updated yet lost its vectors that way (#389). */
function adoptLegacy(fsx, legacyDir, dir, name) {
  let main = null;
  try { main = fsx.read(legacyDir + name + ".json"); } catch { return false; }
  const isPart = (f) => f.startsWith(name + ".p") && f.endsWith(".json") && /^[0-9]+$/.test(f.slice(name.length + 2, -5));
  let names = [];
  try { names = fsx.list(legacyDir.replace(/[/]$/, "")); } catch {}
  const parts = names.filter(isPart);
  try {
    for (const f of parts) fsx.write(dir + f, fsx.read(legacyDir + f));
    fsx.write(dir + name + ".json", main); // the main file last: with it there, the move is whole
  } catch { return false; }
  return true;
}
/** splitRead of a local-cache record; one never moved yet is moved from its old place first. */
function splitReadLocal(fsx, legacyDir, dir, name, field) {
  const got = splitRead(fsx, dir, name, field);
  if (got) return got;
  return adoptLegacy(fsx, legacyDir, dir, name) ? splitRead(fsx, dir, name, field) : null;
}

/** The vectors Litopys keeps for one Data Bank file (`.cache/databank-vectors/<id>.json`, #184 DB-vec), when they were made by the
 *  model that embedded the scan window; a file embedded by another model does not compare, so it counts as none. */
const DB_SEM_MIN_POOL = 4;
const DB_SEM_Z_CAP = 3;
/** A passage with the best match by meaning scores up to this much more (x2.5), so it passes ones the words rate a little higher. */
const DB_SEM_BOOST = 1.5;
function shelfVectorsFor(fsx, id, model) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(String(id || ""))) return null;
  try {
    const vf = splitReadLocal(fsx, "databank-vectors/", LOCAL_SHELF_VEC_DIR, id, "chunks");
    if (!vf || typeof vf !== "object" || !vf.chunks || typeof vf.chunks !== "object") return null;
    if (model && vf.m && vf.m !== model) return null;
    return vf;
  } catch { return null; }
}
/** Forget the vector of one passage of a file (its text was edited or the passage dropped). */
function dropShelfVector(fsx, id, chunkNo) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(String(id || ""))) return;
  // the passage's vector is in the main file or in one of the extra ones: rewrite only the file that has it
  try {
    adoptLegacy(fsx, "databank-vectors/", LOCAL_SHELF_VEC_DIR, id);
    const main = JSON.parse(fsx.read(LOCAL_SHELF_VEC_DIR + id + ".json"));
    const more = Number(main && main._more);
    const files = [LOCAL_SHELF_VEC_DIR + id + ".json"];
    if (Number.isInteger(more) && more > 0) for (let k = 2; k <= Math.min(more, SPLIT_PARTS_MAX) + 1; k++) files.push(splitPath(LOCAL_SHELF_VEC_DIR, id, k));
    for (const path of files) {
      let vf = null;
      try { vf = path === files[0] ? main : JSON.parse(fsx.read(path)); } catch { continue; }
      if (vf && vf.chunks && typeof vf.chunks === "object" && String(chunkNo) in vf.chunks) {
        delete vf.chunks[String(chunkNo)];
        fsx.write(path, JSON.stringify(vf));
        return;
      }
    }
  } catch { /* no vectors for this file */ }
}
/** Does the shelf keep any vectors? (then a reply embeds its scan window too, even when no Litopys vectors or vectorized entries exist) */
function databankHasVectors(fsx) {
  const any = (d) => { try { return fsx.list(d).some((f) => f.endsWith(".json")); } catch { return false; } };
  return any(LOCAL_SHELF_VEC_DIR.replace(/[/]$/, "")) || any("databank-vectors");
}

// ---------- translation providers (on the two-phase net bridge) ----------
const LANG_CODES = {
  english: "en", spanish: "es", french: "fr", german: "de", portuguese: "pt",
  italian: "it", polish: "pl", russian: "ru", japanese: "ja", korean: "ko",
  "chinese (simplified)": "zh-CN", "chinese (traditional)": "zh-TW",
  ukrainian: "uk", turkish: "tr", arabic: "ar", hebrew: "he", dutch: "nl",
  czech: "cs", greek: "el", swedish: "sv", indonesian: "id", vietnamese: "vi",
};
// per-request caps for code-based providers (URL/body limits); longer texts
// are chunked and stitched so nothing is silently truncated
const TRANSLATE_CHUNKS = { google: 4000, lingva: 1500, deepl: 4000 };
const TRANSLATE_LLM_CHUNK = 3000;
/** The model translator's instructions: card texts carry macros, script tags and markup that must survive. */
function translateRules(target) {
  return "Translate the user's text into " + target + ". Keep {{ }} macros, < > tags and code exactly as they are, "
    + "keep the markdown, line breaks and blank lines, and leave parts already in " + target + " unchanged. "
    + "Output ONLY the translation, no commentary.";
}
// split on natural boundaries (paragraph, line, sentence, word) so chunks
// translate cleanly and concatenate back to the original
/** Cosine similarity of two equal-length vectors; null on shape mismatch. */
function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return null;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = Number(a[i]), y = Number(b[i]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    dot += x * y; na += x * x; nb += y * y;
  }
  if (na === 0 || nb === 0) return null;
  return dot / Math.sqrt(na * nb);
}
/** Embedding availability probe, cached: when no connection can embed we
 *  stop paying the extra pass on every send. Re-probes hourly. */
function embedCap(fsx) {
  try {
    const st = JSON.parse(fsx.read(LOCAL_EMBED_STATUS));
    if (st && st.ok === false && Date.now() - (st.checkedAt || 0) < 3600e3) return false;
    return true;
  } catch { return true; }
}
function setEmbedCap(fsx, ok, model) {
  try {
    // the model of the last working call stays (a failed call does not forget it)
    let prev = "";
    try { const st = JSON.parse(fsx.read(LOCAL_EMBED_STATUS)); if (st && typeof st.model === "string") prev = st.model; } catch {}
    const m = typeof model === "string" && model ? model : prev;
    fsx.write(LOCAL_EMBED_STATUS, JSON.stringify({ ok: ok === true, checkedAt: Date.now(), ...(m ? { model: m } : {}) }, null, 2));
    try { fsx.remove("embed-status.json"); } catch {} // an older version kept it in the synced folder
  } catch {}
}
/** The model that made the last working embeddings call ("" when unknown). */
function embedModelOf(fsx) {
  try { const st = JSON.parse(fsx.read(LOCAL_EMBED_STATUS)); return st && typeof st.model === "string" ? st.model : ""; } catch { return ""; }
}
/** Vectorized world-info entries keep their embeddings in a sidecar cache
 *  keyed book#uid, invalidated by content hash. */
export function loadWiVectors(fsx) {
  const m = splitReadLocal(fsx, "lorebooks/", LOCAL_WI_VEC_DIR, ".vectors", "");
  return m || {};
}
/** Compact, rounded to 4 decimals, and in as many files as it needs (`.cache/lorebooks/.vectors.p2.json`, ...). A failed write is not a failed reply, but it is not silent either: the entries would be embedded
 *  again on every send, so the failure is kept in `.cache/lorebooks/.vectors-error.json` (cleared by the next good save) and returned
 *  as text for the caller to log. Returns "" when saved. */
export function saveWiVectors(fsx, map) {
  try {
    const out = {};
    for (const key of Object.keys(map)) {
      const e = map[key];
      out[key] = e && Array.isArray(e.vector) ? { ...e, vector: e.vector.map((n) => Math.round(n * 1e4) / 1e4) } : e;
    }
    splitWrite(fsx, LOCAL_WI_VEC_DIR, ".vectors", out, "");
    try { fsx.remove(LOCAL_WI_VEC_DIR + ".vectors-error.json"); } catch {}
    return "";
  } catch (e) {
    const why = String((e && e.message) || e).slice(0, 200);
    try { fsx.write(LOCAL_WI_VEC_DIR + ".vectors-error.json", JSON.stringify({ at: Date.now(), error: why })); } catch {}
    return why;
  }
}
function wiVectorKey(book, entry, i) { return (book.id || book.name) + "#" + (entry.uid ?? i); }
/** What of an entry is embedded: its title, text and keys (the title tells a short entry apart). */
function wiEntryEmbedText(entry) {
  const title = String(entry.title || entry.comment || "").trim();
  return (title ? title + "\n" : "") + String(entry.content || "").trim() + "\n" + (entry.keys || []).join(", ");
}
export function wiEntryHash(entry) {
  const title = String(entry.title || entry.comment || "").trim();
  return strHash(String(entry.content || "") + "|" + String(entry.keys || "") + (title ? "|" + title : ""));
}
/** A cached entry vector is usable for a model when it was made by it. Without a known model
 *  (an engine that does not report one) every vector is usable, as before. A vector from before
 *  models were recorded counts as made by another model once the current one is known. */
function wiVectorUsable(rec, model) {
  if (!rec || !Array.isArray(rec.vector)) return false;
  return !model || rec.m === model;
}

/** The chat's own world book (plugins/world): always in that chat's scope, never in another's. */
function worldBookOf(meta) {
  const id = meta && typeof meta.worldBookId === "string" ? meta.worldBookId : "";
  return id && /^[A-Za-z0-9_-]{1,140}$/.test(id) ? [id] : [];
}

// ---------- the story's records follow the transcript (Molfar.Vertep#693) ----------
// The Dashboard (plugins/relations), Meanwhile, the registry and the World DM keep a chat's records under its id, each entry
// tied to the message it was read from by the key "<message id>#<swipe>". What the engine does to a transcript as a whole (a
// branch, history deleted, a chat deleted) it does to those files too. The shapes: docs/DATA-FORMATS.md.
const DASH_STATE_DIR = "dashboard/state/";
const swipeKey = (m) => m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0);
/** Copies of `textSig` and `headSig` in plugins/relations; change both (test/rp-memory-dash-693.test.ts compares the outcome). */
function dashTextSig(msgs) {
  const s = msgs.map((m) => String((m && m.text) || "")).join(String.fromCharCode(1));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function dashHeadSig(m) {
  const t = String((m && m.text) || "").trim().replace(/\s+/g, " ").slice(0, 60);
  return t.length + ":" + dashTextSig([{ text: t }]);
}
/** How many letters differ, two swapped neighbours counted once; stops counting past `max`. */
function lettersApart(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = prev;
    prev = row;
  }
  return prev[b.length];
}
/**
 * Is the new text the old one with typing errors mended? The same words in the same order, at most three of them changed, each a
 * word of four letters or more by one letter (two from eight letters on). A changed name, number, denial, a word more or less
 * is another text. Punctuation, spaces and capitals do not count.
 */
export function smallEdit(before, after) {
  const words = (t) => [...String(t || "").matchAll(/[\p{L}\p{M}\p{N}]+(?:['\u2019\u02BC][\p{L}\p{M}\p{N}]+)*/gu)].map((m) => ({ raw: m[0], w: m[0].toLowerCase().replace(/[\u2019\u02BC]/g, "'"), first: m.index === 0 || /(?:^|[.!?\n*"\u00ab\u201c\u2014-])\s*$/.test(String(t).slice(Math.max(0, m.index - 4), m.index)) }));
  const a = words(before);
  const b = words(after);
  if (a.length !== b.length) return false;
  let changed = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i].w;
    const y = b[i].w;
    if (x === y) continue;
    if (++changed > 3 || Math.min(x.length, y.length) < 4 || /\p{N}/u.test(x + y)) return false;
    const name = (t) => !t.first && /^\p{Lu}/u.test(t.raw);
    if (name(a[i]) || name(b[i])) return false;
    // "not" and a prefix that denies: \u0437\u0433\u043e\u0434\u043d\u0430 / \u043d\u0435\u0437\u0433\u043e\u0434\u043d\u0430, willing / unwilling
    if (x.endsWith(y) || y.endsWith(x)) return false;
    if (lettersApart(x, y, 2) > (Math.min(x.length, y.length) >= 8 ? 2 : 1)) return false;
  }
  return true;
}
/**
 * The Dashboard trusts a reading while the text it read is as it was, so one letter changed far back, or old history deleted,
 * made it forget every later reading. `before` and `after` are the chat's messages around such a change: every reading that
 * stood before it is signed for the text as it is now, and one whose earlier reading is gone begins with what is left.
 */
function resignDash(fsx, id, before, after) {
  const st = jsonAt(fsx, DASH_STATE_DIR + id + ".json");
  if (!st || !st.snapshots || typeof st.snapshots !== "object") return;
  const was = new Map(before.map((m, i) => [swipeKey(m), i]));
  const now = new Map(after.map((m, i) => [swipeKey(m), i]));
  const range = (line, from, to) => line.slice(from + 1, to + 1).filter((m) => typeof m.text === "string" && m.text.trim());
  let changed = false;
  for (const [key, snap] of Object.entries(st.snapshots)) {
    if (!was.has(key) || !now.has(key) || !snap || typeof snap.sig !== "string" || !("base" in snap)) continue;
    const from = snap.base === null ? -1 : was.has(snap.base) ? was.get(snap.base) : null;
    // it did not stand before the change either
    if (from === null || dashTextSig(range(before, from, was.get(key))) !== snap.sig) continue;
    const base = snap.base !== null && now.has(snap.base) ? snap.base : null;
    const sig = dashTextSig(range(after, base === null ? -1 : now.get(base), now.get(key)));
    if (sig === snap.sig && base === snap.base) continue;
    snap.sig = sig;
    snap.base = base;
    if (snap.head) snap.head = dashHeadSig(after[now.get(key)]);
    changed = true;
  }
  if (changed) fsx.write(DASH_STATE_DIR + id + ".json", JSON.stringify(st, null, 2));
}
/**
 * History deleted from the top: the readings that stay are signed anew, and the last one that goes is left for the Dashboard to
 * carry on from (`trimmed`, read by `carryTrimmed` in plugins/relations), or the next reading would begin from strangers.
 */
function trimDash(fsx, id, before, after) {
  const rel = DASH_STATE_DIR + id + ".json";
  const was = jsonAt(fsx, rel);
  resignDash(fsx, id, before, after);
  if (!was || !was.snapshots) return;
  const stay = new Set(after.map((m) => String(m.id)));
  const keys = before.filter((m) => !stay.has(String(m.id))).map(swipeKey);
  const at = new Map(before.map((m, i) => [swipeKey(m), i]));
  const stands = (key) => {
    const snap = was.snapshots[key];
    if (!snap) return false;
    if (typeof snap.sig !== "string" || !("base" in snap)) return true;
    const from = snap.base === null ? -1 : at.has(snap.base) ? at.get(snap.base) : null;
    return from !== null && dashTextSig(before.slice(from + 1, at.get(key) + 1).filter((m) => typeof m.text === "string" && m.text.trim())) === snap.sig;
  };
  const last = keys.filter(stands).pop() || (was.trimmed && was.trimmed.last) || "";
  if (!last) return;
  const st = jsonAt(fsx, rel);
  st.trimmed = { keys: [...((was.trimmed && was.trimmed.keys) || []), ...keys], last };
  fsx.write(rel, JSON.stringify(st, null, 2));
}
/**
 * A branch starts with the story as it was at its last message: what the Dashboard, the user's own notes on it and Meanwhile
 * hold up to there, the registry whole (ids must mean the same people), what the characters know of the lorebook, the World
 * DM's snapshots, and the link to the earlier chat. Nothing read after the branch message is copied, so a branch of a
 * message older than the Dashboard's kept readings starts with an empty one, as every branch did before.
 */
function forkStory(fsx, fromId, meta, msgs) {
  const toId = meta.id;
  const ids = new Set(msgs.map((m) => String(m.id)));
  const list = (v) => (Array.isArray(v) ? v : []);
  // "inherit" and "user" are no messages: carried from an earlier chat, written by hand
  const here = (key) => key === "inherit" || key === "user" || ids.has(String(key).split("#")[0]);
  const put = (rel, v) => fsx.write(rel, JSON.stringify(v, null, 2));

  const links = jsonAt(fsx, "litopys/links.json");
  if (links && links.links && links.links[fromId]) put("litopys/links.json", { ...links, links: { ...links.links, [toId]: { ...links.links[fromId] } } });
  const reg = jsonAt(fsx, "registry/" + fromId + ".json");
  if (reg) fsx.write("registry/" + toId + ".json", JSON.stringify({ ...reg, chatId: toId }));
  for (const dir of ["dashboard/voices/", "lore-known/", "world/snaps/"]) {
    const v = jsonAt(fsx, dir + fromId + ".json");
    // the World DM goes back to what it knew before its first run past the branch message; when that is older than its snapshots
    // reach, it would read the whole branch again, so it keeps the state it was copied with
    if (dir === "world/snaps/") {
      const past = v && list(v.snaps).find((x) => !here(x.upTo));
      const known = past && past.core ? past.core.lastKey : "";
      if (!meta.worldBookId || (known && !here(known))) continue;
    }
    if (v) put(dir + toId + ".json", typeof v.chatId === "string" ? { ...v, chatId: toId } : v);
  }

  const away = jsonAt(fsx, "meanwhile/state/" + fromId + ".json");
  if (away) {
    const passes = list(away.passes).filter((p) => here(p.key));
    // the offers to later replies and what they told are taken back by Meanwhile itself (settleOffers)
    put("meanwhile/state/" + toId + ".json", { ...away, chatId: toId, passes,
      cursor: here(away.cursor) ? away.cursor : passes.length ? passes[passes.length - 1].key : "",
      events: list(away.events).filter((e) => here(e.afterKey)),
      rumours: list(away.rumours).map((r) => ({ ...r, carriers: list(r.carriers).filter((c) => !c.key || here(c.key)) })).filter((r) => r.carriers.length),
      log: list(away.log).filter((l) => !l.to || here(l.to)) });
  }

  const st = jsonAt(fsx, DASH_STATE_DIR + fromId + ".json");
  if (!st) return;
  // what an unread cut from the top left to carry on from belongs to the branch as well (`trimDash`)
  const cut = new Set(list(st.trimmed && st.trimmed.keys));
  const told = (key) => here(key) || cut.has(key);
  const keyed = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => told(k)));
  /** { name: [entries] } without the later entries; `clean` takes a later mark off an entry that stays */
  const bag = (b, clean = (x) => x) => Object.fromEntries(Object.entries(b || {}).map(([n, l]) => [n, list(l).filter((x) => told(x.src)).map(clean)]).filter(([, l]) => l.length));
  const unmark = (field) => (x) => {
    if (!x[field] || told(x[field])) return x;
    const { [field]: _later, ...rest } = x;
    return rest;
  };
  const snapshots = keyed(st.snapshots);
  const last = msgs.map(swipeKey).filter((k) => snapshots[k]).pop();
  if (!last && !st.inherited && !st.trimmed) return;
  // a place locked elsewhere, later in the story, would hold the branch's scene in a room it has not come to (#706)
  const scene = (last ? snapshots[last] : st.trimmed ? snapshots[st.trimmed.last] : st.inherited.snap) || {};
  const turn = Number(scene.turn) || 0;
  const { placeLock, ...rest } = st;
  const locked = placeLock && scene.clock && scene.clock.place === placeLock.place;
  put(DASH_STATE_DIR + toId + ".json", { ...rest, ...(locked ? { placeLock } : {}), chatId: toId, snapshots, places: keyed(st.places),
    ...(st.leaks ? { leaks: keyed(st.leaks) } : {}),
    ...(st.calendar && st.calendar.dates ? { calendar: { ...st.calendar, dates: keyed(st.calendar.dates) } } : {}),
    notebook: bag(st.notebook, unmark("retiredBy")),
    said: bag(st.said, (s) => { const x = unmark("outBy")(s); return Array.isArray(x.exposed) ? { ...x, exposed: x.exposed.filter((e) => !e.by || told(e.by)) } : x; }),
    names: bag(st.names), history: bag(st.history), journal: bag(st.journal),
    agendaLog: list(st.agendaLog).filter((l) => here(l.src)),
    proposals: list(st.proposals).filter((p) => !(p.turn > turn)),
    lastError: null, keptOut: null, usage: { calls: 0, inTokens: 0, outTokens: 0, lastMs: 0 } });
  const own = jsonAt(fsx, "dashboard/notes/" + fromId + ".json");
  if (own) {
    const early = (n) => !(Number(n.turn ?? n.since) > turn);
    const t = own.threads;
    put("dashboard/notes/" + toId + ".json", { ...own,
      added: Object.fromEntries(Object.entries(own.added || {}).map(([n, l]) => [n, list(l).filter(early)])),
      ...(t ? { threads: { ...t, added: list(t.added).filter(early), queued: list(t.queued).filter(early), edits: Object.fromEntries(Object.entries(t.edits || {}).filter(([, e]) => !(Number(e.at ?? e.keptAt) > turn))) } } : {}),
      ...(own.pairChanges ? { pairChanges: list(own.pairChanges).filter((c) => here(c.src)) } : {}),
      ...(own.agendaChanges ? { agendaChanges: list(own.agendaChanges).filter((c) => here(c.src)) } : {}) });
  }
}
/** The folders that hold `<chat id>.json`. Litopys clears its own on the next tick (plugins/litopys, `pruneOrphans`). A plugin that adds one adds it here. */
const CHAT_FILE_DIRS = ["dashboard/state/", "dashboard/notes/", "dashboard/notice/", "dashboard/nudge/", "dashboard/fast/", "dashboard/rebase/", "dashboard/voices/", "dashboard/agent/", "dashboard/sent/",
  "direction/state/", "meanwhile/state/", "registry/", "lore-known/", "fired-log/", "databank-trace/", "agents/runs/", "agents/inserts/",
  "world/state/", "world/dice/", "world/snaps/", "litopys/prompt-cut/", ".cache/chat-scans/", ".cache/litopys/checked/"];
/** Deletes a chat with everything kept under its id: the transcript, the meta, the facts vault, its own world book and the plugins' files. */
function chatDelete(fsx, meta) {
  const id = meta.id;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,140}$/.test(id)) return;
  const drop = (rel) => { try { fsx.remove(rel); } catch {} };
  chatRemove(fsx, id);
  drop("chats/" + id + ".meta.json");
  drop("chats/" + id + ".memories.json");
  const [worldBook] = worldBookOf(meta);
  if (worldBook && (jsonAt(fsx, "lorebooks/" + worldBook + ".json") || {}).ownerChatId === id) drop("lorebooks/" + worldBook + ".json");
  for (const dir of CHAT_FILE_DIRS) drop(dir + id + ".json");
  drop("agents/state/" + id);
  const feed = jsonAt(fsx, "meanwhile/feed.json");
  if (feed && Array.isArray(feed.items) && feed.items.some((x) => x && x.chatId === id)) fsx.write("meanwhile/feed.json", JSON.stringify({ ...feed, items: feed.items.filter((x) => !x || x.chatId !== id) }, null, 2));
}
/**
 * Files under the id of a chat that is gone: chats deleted before 4.214.0 left them behind. Only the player's press removes them.
 * A chat lives while any file of its own is in `chats/`. A file changed within the last hour is left alone: a chat that is being
 * branched, or pulled by a sync, may have its Dashboard here before its messages. No chats at all, or an unreadable folder: nothing is offered.
 */
const LEFTOVER_AGE = 60 * 60 * 1000;
export function chatLeftovers(fsx, now = Date.now()) {
  const names = (dir) => { try { return fsx.list(dir.replace(/[/]$/, "")); } catch { return []; } };
  const live = new Set(names("chats").filter((n) => !n.endsWith(".memories.json")).map((n) => n.replace(/[.](?:meta[.]json|jsonl|parts)$/, "")));
  if (!live.size) return [];
  const gone = (id) => /^[A-Za-z0-9_-]{1,140}$/.test(id) && !live.has(id);
  const found = [];
  for (const dir of CHAT_FILE_DIRS) for (const n of names(dir)) if (n.endsWith(".json") && gone(n.slice(0, -5))) found.push({ id: n.slice(0, -5), path: dir + n });
  for (const n of names("chats")) if (n.endsWith(".memories.json") && gone(n.slice(0, -14))) found.push({ id: n.slice(0, -14), path: "chats/" + n });
  for (const n of names("agents/state")) if (gone(n)) found.push({ id: n, path: "agents/state/" + n });
  // a chat's own world book is hidden from the Lorebooks tab, so the player cannot remove it there; one a living chat reads stays
  const books = names("lorebooks").filter((n) => n.startsWith("world-") && n.endsWith(".json"));
  if (books.length) {
    const used = new Set([...live].flatMap((id) => worldBookOf(jsonAt(fsx, "chats/" + id + ".meta.json") || {})));
    for (const n of books) {
      const owner = (jsonAt(fsx, "lorebooks/" + n) || {}).ownerChatId;
      if (typeof owner === "string" && gone(owner) && !used.has(n.slice(0, -5))) found.push({ id: owner, path: "lorebooks/" + n });
    }
  }
  const stats = fsx.stat(found.map((f) => f.path));
  return found.flatMap((f, i) => (stats[i] && now - stats[i].mtimeMs > LEFTOVER_AGE ? [{ ...f, size: stats[i].size || 0 }] : []));
}
/** Fork: the new chat gets its own copy of the world book and the DM's state, so the two worlds
 *  part from the fork on. A DM that read past the fork point starts the copy from the fork. */
function forkWorld(fsx, fromId, meta, msgs) {
  const [bookId] = worldBookOf(meta);
  if (!bookId) return;
  const toId = meta.id;
  const book = (() => { try { return JSON.parse(fsx.read("lorebooks/" + bookId + ".json")); } catch { return null; } })();
  if (!book || book.ownerChatId !== fromId) { delete meta.worldBookId; return; }
  const nbook = "world-" + toId;
  fsx.write("lorebooks/" + nbook + ".json", JSON.stringify({ ...book, id: nbook, ownerChatId: toId }, null, 2));
  meta.worldBookId = nbook;
  try {
    const st = JSON.parse(fsx.read("world/state/" + fromId + ".json"));
    const lastId = typeof st.lastKey === "string" ? st.lastKey.split("#")[0] : "";
    const kept = lastId && msgs.some((m) => String(m.id) === lastId);
    const last = msgs[msgs.length - 1];
    fsx.write("world/state/" + toId + ".json", JSON.stringify({ ...st, chatId: toId, bookId: nbook,
      lastKey: kept ? st.lastKey : last ? last.id + "#" + (Number.isFinite(last.swipe) ? last.swipe : 0) : null }, null, 2));
  } catch {}
}

/** Does Litopys keep vectors for this chat that a reply could be ranked against? Vectors exist
 *  once a chapter was written with an embedding connection; a chat with Litopys switched off,
 *  or Litopys itself off or not inserting, has nothing to rank, so no pass is paid for it. */
function litopysHasVectors(fsx, meta) {
  const id = meta && typeof meta.id === "string" ? meta.id : "";
  if (!id) return false;
  try {
    const off = meta.promptBoard && Array.isArray(meta.promptBoard.off) ? meta.promptBoard.off : [];
    if (off.includes("plugin:litopys")) return false;
    try {
      const cfg = JSON.parse(fsx.read("litopys/config.json"));
      if (cfg && (cfg.enabled === false || cfg.insert === false)) return false;
    } catch {}
    const has = (d) => { try { return fsx.list(d).includes(id + ".json"); } catch { return false; } };
    return has(LOCAL_LIT_VEC_DIR.replace(/[/]$/, "")) || has("litopys/vectors");
  } catch { return false; }
}

/** Semantic prep shared by send/peek: the bound books' vectorized entries that lack a cached
 *  vector, and whether the scan window itself is to be embedded (the bound books have vectorized
 *  entries, or Litopys has vectors for this chat). Returns null when neither needs an embedding. */
export function semanticEmbedWork(fsx, meta, extraBookIds, scanText) {
  const vecMap = loadWiVectors(fsx);
  const curModel = embedModelOf(fsx);
  const needed = [];
  let anyVec = false;
  const bound = new Set([...(meta.lorebookIds || []), ...(extraBookIds || []), ...worldBookOf(meta)]);
  for (const book of readBoundBooks(fsx, bound)) {
    (book.entries || []).forEach((entry, i) => {
      if (entry.enabled === false) return;
      const isVec = entry.vectorized === true || entry.status === "vectorized";
      if (!isVec) return;
      anyVec = true;
      const key = wiVectorKey(book, entry, i);
      const cached = vecMap[key];
      const hash = wiEntryHash(entry);
      if (cached && cached.hash === hash && wiVectorUsable(cached, curModel)) return;
      const text = wiEntryEmbedText(entry);
      if (text.trim()) needed.push({ key, hash, text });
    });
  }
  // an empty scan window has nothing to compare: embedding "" only fails
  const wantScan = String(scanText || "").trim() !== "" && (anyVec || litopysHasVectors(fsx, meta) || databankHasVectors(fsx));
  if (!needed.length && !wantScan) return null;
  return { needed, wantScan };
}
/** Store freshly embedded entry vectors into the sidecar cache. */
function cacheWiVectorBatch(fsx, entries, vectors, model, log) {
  if (!Array.isArray(entries) || !Array.isArray(vectors)) return;
  const map = loadWiVectors(fsx);
  entries.forEach((e, i) => {
    if (e && vectors[i] && Array.isArray(vectors[i])) map[e.key] = { hash: e.hash, vector: vectors[i], ...(model ? { m: model } : {}) };
  });
  const why = saveWiVectors(fsx, map);
  if (why && typeof log === "function") log("lorebook vectors not saved (the entries are embedded again on the next send): " + why);
}

/** The turn labels of a reply request, with the embedding of the scan window when there is one and the
 *  model's context size: the Litopys hook ranks by the first and sizes its record by the second (never sent to the model). */
function turnLabels(labels, sp, a) {
  const out = sp && Array.isArray(sp.scanVec) && sp.scanVec.length ? { ...labels, scanVec: sp.scanVec } : { ...labels };
  // which model made the scan vector: the Litopys hook compares only vectors of that model (#184)
  if (out.scanVec && sp.scanModel) out.scanModel = sp.scanModel;
  if (a && Number.isFinite(a.contextTokens) && a.contextTokens > 0) out.contextTokens = a.contextTokens;
  return out;
}

/** The text a reply's meaning search is made of: the player's pending words, then the last 4 messages, uncut. On a send the staged
 *  message is the player's own, so those words stand in it twice. The calibration stand (scripts/chapter-gate-stand.ts) uses it too. */
export function scanEmbedTextOf(staged, text) {
  return (text ? text + "\n" : "") + staged.slice(-4).map((m) => m.text || "").join("\n");
}

/** The embed pass of a reply op. When Litopys vectors or vectorized entries
 *  exist, the scan window (pending user text + the last 4 messages) is embedded
 *  first: returns { pending } (the caller marks the chat generating and returns
 *  it as the route result) or { scanVec, scanModel } (null when nothing embedded). The
 *  runtime allows 3 passes: embed, model request, commit. */
export function semanticPrep(host, fsx, meta, staged, text, req) {
  if (host.llm.embed && embedCap(fsx)) {
    const scanEmbedText = scanEmbedTextOf(staged, text);
    const personaIds = (() => {
      const pid = meta.personaId || (() => { try { return JSON.parse(fsx.read("settings.json")).personaId; } catch { return null; } })();
      let p = null;
      try { p = pid ? JSON.parse(fsx.read("personas/" + pid + ".json")) : null; } catch {}
      return p && Array.isArray(p.lorebookIds) ? p.lorebookIds : [];
    })();
    const work = semanticEmbedWork(fsx, meta, personaIds, scanEmbedText);
    const haveScan = host.llm.embedResults && host.llm.embedResults.scan !== undefined;
    if (work && !haveScan) {
      host.llm.embed("scan", { texts: [scanEmbedText, ...work.needed.map((e) => e.text)], kinds: ["query", ...work.needed.map(() => "document")] });
      return { pending: pendingOut(meta, { wiEmbed: work.needed }) };
    }
    if (work && haveScan) {
      const res = host.llm.embedResults.scan;
      if (Array.isArray(res)) {
        const nowInfo = host.llm.embedInfo && host.llm.embedInfo.scan;
        const nowModel = nowInfo && typeof nowInfo.model === "string" ? nowInfo.model : "";
        setEmbedCap(fsx, true, nowModel);
        if (Array.isArray(req.stash && req.stash.wiEmbed) && req.stash.wiEmbed.length) {
          cacheWiVectorBatch(fsx, req.stash.wiEmbed, res.slice(1), nowModel, (m) => host.log(m));
        }
      } else {
        setEmbedCap(fsx, false);
      }
    }
  }
  const scan = host.llm.embedResults && host.llm.embedResults.scan;
  const info = host.llm.embedInfo && host.llm.embedInfo.scan;
  const scanModel = info && typeof info.model === "string" ? info.model : "";
  return { scanVec: Array.isArray(scan) && scan[0] ? scan[0] : null, ...(scanModel ? { scanModel } : {}) };
}

// ---------- cyrillic-safe text matching (skill: cyrillic-text-matching) ----------
// norm/tokens/stem/sameWord/matches replace the old toLowerCase+includes
// matching: apostrophe variants + ё/NFC folded, stop words dropped,
// inflections matched by stem, short keys by whole token only.
const MEM_APOS = /['’ʼ‘`´ʹ′]/g;
const MEM_STOP = new Set([...DB_STOPWORDS, ...(
  "і й та а але або що це як так не ні ж же би б бо в у на до з із зі за від для по про при під над між через щоб " +
  "коли де там тут вже ще теж також лише тільки дуже його її їх їй йому він вона воно вони ми ви я ти мене тебе себе " +
  "мій моя моє мої твій твоя свій своя цей ця ці той те був була було були є буде бути може треба " +
  "и во что он она оно они с со как то все так его ее но да к вы бы только мне вот от меня еще нет о из ему когда даже " +
  "ну ли если уже или ни быть был него вас ведь потом себя ничего ей тут где есть надо ней мы тебя чем сам без " +
  "чего раз тоже под кто этот того потому этого какой здесь этом мой тем чтобы сейчас"
).split(" ")]);
function norm(s) {
  return String(s).normalize("NFD").replace(/́/g, "").normalize("NFC")
    .toLowerCase().replace(MEM_APOS, "'").replace(/ё/g, "е");
}
function tokens(s) {
  return norm(s).split(/[^\p{L}\p{N}']+/u)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter((t) => t && !MEM_STOP.has(t));
}
const MEM_SUFFIX = /(ами|ями|ові|еві|ого|ому|ими|ему|ій|ої|ою|ею|ях|ах|ів|ям|ам|ом|ем|им|их|ий|ый|ая|яя|ое|ее|ую|юю|ов|ев|ей|ы|и|і|а|я|у|ю|о|е|ь|й)$/;
function stem(t) {
  if (t.length <= 3) return t;
  const s = t.replace(MEM_SUFFIX, "");
  return s.length >= 3 ? s : t;
}
/** Two tokens are the same word: short ones exactly, longer ones by stem. */
function sameWord(a, b) {
  if (a.length <= 3 || b.length <= 3) return a === b;
  const x = stem(a), y = stem(b);
  if (x === y) return true;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.length >= 4 && l.startsWith(s) && l.length - s.length <= 2;
}
/** Every word of the key appears in the text, in any order. */
function matches(key, text) {
  const k = tokens(key), t = tokens(text);
  return k.length > 0 && k.every((kw) => t.some((tw) => sameWord(kw, tw)));
}
// ---------- image prompts (the chat model describes what to draw) ----------
const IMAGE_PROMPT_MODES = {
  scene: "Describe the scene as it stands at the end of this chat: the place, who is there and what they look like, what they are doing, the lighting and the mood.",
  character: "Describe {{char}} as they look right now: build, face, hair, eyes, skin, clothing, accessories, pose and expression, full body.",
  face: "Describe a close-up portrait of {{char}} as they look right now: face, expression, eyes, hair, and what is visible of their clothing. Nothing below the shoulders.",
  user: "Describe {{user}} as {{char}} sees them right now: build, face, hair, clothing, pose and expression, full body.",
  background: "Describe only the place where this scene happens: location, time of day, weather, lighting, notable objects. No people.",
};
// a place the story moved to arrives as a bare label, often with a person's name in it ("Lyra's private quarters at night"):
// without this the description comes out generic or modern, and a name means nothing to the image generator
const IMAGE_PLACE_NOTE = [
  "That is the name of the place, not a description of it, and it may hold a person's name.",
  "Draw the kind of place it is in the world of this story: take the era, culture and genre from the recent chat (a fantasy or medieval story gets a medieval or fantasy interior, never a modern one).",
  "A person's name only says who the place belongs to; leave the name out and show what the place looks like.",
].join(" ");
const IMAGE_PROMPT_RULES = [
  "This description goes straight to an image generator. Write one paragraph of plain visual description, present tense, under 120 words.",
  "Describe people by what they look like; the image generator does not know anyone's name.",
  "Leave out dialogue, thoughts, sounds, smells, and anything a camera could not see. Do not continue the story.",
  "Write the image prompt in English, whatever language the story is in.",
  "Reply with only the description.",
].join(" ");

const IMAGE_TAG_RULES = [
  "This goes straight to an anime-style image generator trained on Danbooru tags.",
  "Reply with one line of comma-separated Danbooru tags, lowercase, no sentences, at most 40 tags.",
  "Order: count tag (1girl, 1boy, 2girls, solo; no humans for a place), appearance (hair colour and style, eye colour, body), clothing, pose, expression, setting, lighting, framing (portrait, upper body, cowboy shot, full body).",
  "No names, no quality or style tags (masterpiece, best quality, score_9: the user adds those), no negative tags.",
  "Write the tags in English, whatever language the story is in.",
  "Reply with only the tags.",
].join(" ");

/** Clean a model's tag line: drop a label and quotes, split, dedupe (case-insensitive), cap. */
function normaliseImageTags(text) {
  const seen = new Set();
  const tags = [];
  const raw = String(text || "")
    .replace(/^\s*(image\s+)?(prompt|tags)\s*:\s*/i, "")
    .replace(/^["'`]+|["'`]+$/g, "");
  for (const part of raw.split(/[,\n]/)) {
    const tag = part.replace(/\s+/g, " ").trim();
    if (!tag || tag.length > 60) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags.join(", ").slice(0, 1500);
}

/** The newest turns as "Name: text" lines (the image prompt reads them). */
function recentTranscript(msgs, window) {
  return msgs.slice(-window)
    .filter((m) => (m.role === "user" || m.role === "char") && m.hidden !== true)
    .map((m) => (m.role === "user" ? "User" : (m.name || "Character")) + ": " + String(m.text || "").slice(0, 2000))
    .join("\n");
}

function chunkForTranslate(text, limit) {
  if (text.length <= limit) return [text];
  const parts = [];
  let rest = text;
  while (rest.length > limit) {
    const win = rest.slice(0, limit);
    // the best boundary in the second half: a paragraph, else a line, else a
    // sentence, else a word (the latest of any kind cut mid-sentence)
    const half = Math.floor(limit / 2);
    let cut = -1;
    // (a sentence keeps its full stop: the cut falls after it)
    const sentence = Math.max(win.lastIndexOf(". "), win.lastIndexOf("! "), win.lastIndexOf("? "));
    for (const at of [win.lastIndexOf("\n\n"), win.lastIndexOf("\n"), sentence >= 0 ? sentence + 1 : -1, win.lastIndexOf(" ")]) {
      if (at >= half) { cut = at; break; }
    }
    if (cut < half) cut = limit; // no boundary worth keeping — hard cut
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) parts.push(rest);
  return parts;
}

// ---------- world info (key activation, clean-room semantics) ----------
const WI_LOGIC = { AND_ANY: 0, NOT_ALL: 1, NOT_ANY: 2, AND_ALL: 3 };
// Every key of every entry is tested on every send (and again on each recursion pass): a key's
// pattern is compiled once per pass, and a whole-word key is looked up with indexOf first, its
// word edges checked only where it occurs (a 300-entry book took 3 s on a desktop, 10+ on a phone).
const wiReCache = new Map();
function wiRe(src, flags) {
  const k = flags + "\u0000" + src;
  let r = wiReCache.get(k);
  if (r === undefined) {
    try { r = new RegExp(src, flags); } catch { r = null; }
    wiReCache.set(k, r);
  }
  if (r) r.lastIndex = 0;
  return r;
}
const WI_HAS_APOS = /['’ʼ‘`´ʹ′]/;
const WI_EDGE_BEFORE = /[\p{L}\p{N}]$/u;
const WI_EDGE_AFTER = /^[\p{L}\p{N}]/u;
/** The lowercased key as a whole word in the lowercased scan: a letter or digit on neither side. */
export function wholeWordIn(scan, lk) {
  for (let at = scan.indexOf(lk); at >= 0; at = scan.indexOf(lk, at + 1)) {
    if (at > 0 && WI_EDGE_BEFORE.test(scan.slice(Math.max(0, at - 2), at))) continue;
    const end = at + lk.length;
    if (end < scan.length && WI_EDGE_AFTER.test(scan.slice(end, end + 2))) continue;
    return true;
  }
  return false;
}
/** The lowercased key that holds an apostrophe as a whole word, any apostrophe form standing for its own. The places
 *  where its first part occurs are checked one by one: a `\p{L}` pattern over a long window cost tens of ms a key in
 *  the sandbox (#422). Every apostrophe form is one character, so a match is as long as the key. */
function aposWordIn(scan, lk) {
  const parts = lk.split(MEM_APOS);
  const core = parts.map(esc).join(WI_APOS_CLASS);
  const at1 = parts[0] ? wiRe("^" + core + "$", "u") : null;
  if (!at1) {
    const re = wiRe("(^|[^\\p{L}\\p{N}])" + core + "([^\\p{L}\\p{N}]|$)", "u");
    return re ? re.test(scan) : scan.indexOf(lk) >= 0;
  }
  for (let at = scan.indexOf(parts[0]); at >= 0; at = scan.indexOf(parts[0], at + 1)) {
    const end = at + lk.length;
    if (end > scan.length || !at1.test(scan.slice(at, end))) continue;
    if (at > 0 && WI_EDGE_BEFORE.test(scan.slice(Math.max(0, at - 2), at))) continue;
    if (end < scan.length && WI_EDGE_AFTER.test(scan.slice(end, end + 2))) continue;
    return true;
  }
  return false;
}
function keyMatchDirect(scan, key, entry, rawScan, sc) {
  const k = String(key || "").trim();
  if (!k) return false;
  // regex keys: "/pattern/flags" strings (community books) or a per-entry
  // flag marking every key as a pattern (books authored in the app). The scan
  // text is lowercased, so patterns are case-blind, also in a case-sensitive
  // book or entry (Molfar.Vertep#642).
  if (k.length > 2 && k.charCodeAt(0) === 47) {
    const m = /^\/(.*)\/([a-z]*)$/s.exec(k);
    if (m) {
      const re = wiRe(m[1], m[2].includes("i") ? m[2] : m[2] + "i");
      if (re) return re.test(scan); // a bad pattern falls through
    }
  } else if (entry && entry.keysRegex === true) {
    const re = wiRe(k, "i");
    if (re) return re.test(scan);
  }
  // case-sensitive books/entries match against the RAW text (the shared scan
  // text is pre-lowercased for the case-blind default)
  if (rawScan != null && entry && wiCaseSensitive(entry)) return rawScan.includes(k);
  const whole = entry ? (entry.wholeWordsOverride === true ? true : entry.wholeWordsOverride === false ? false : entry.matchWholeWords !== false) : true;
  const lk = k.toLowerCase();
  // Cyrillic keys match any form of their words ("вежа" hits "вежі", "вежу"),
  // as a phrase: the key's words side by side, in order
  if (WI_CYR.test(k) && !(entry && entry.wordForms === false)) {
    // a text with no Cyrillic letter holds no form of the key's Cyrillic word: nothing to index (#422)
    if ((!sc || scanCyr(sc)) && phraseMatch(sc ? scanIdx(sc) : wordIndex(scan), lk)) return true;
    return !whole && scan.indexOf(lk) >= 0;
  }
  if (whole && WI_KEY_WORDS.test(k)) {
    if (sc) {
      // each run of letters and digits of the key must be a whole run of the text (see scanRuns)
      const runs = lk.split(WI_RUN_SEP).filter(Boolean);
      const have = scanRuns(sc);
      if (!runs.every((r) => have.has(r))) return false;
      if (runs.length === 1 && runs[0] === lk) return true;
    }
    // no apostrophe: plain text, found by indexOf; with one, any apostrophe form matches
    if (!WI_HAS_APOS.test(lk)) return wholeWordIn(scan, lk);
    return aposWordIn(scan, lk);
  }
  return scan.indexOf(lk) >= 0;
}
/** Case sensitivity of an entry: its own override wins over the (book's) flag. */
function wiCaseSensitive(entry) {
  return typeof entry.caseSensitiveOverride === "boolean" ? entry.caseSensitiveOverride : entry.caseSensitive === true;
}
const WI_CYR = /\p{Script=Cyrillic}/u;
// letters of any script, digits, spaces, apostrophes, hyphens: a key that can take word boundaries
const WI_KEY_WORDS = /^[\p{L}\p{M}\p{N}\s'’ʼ‘`´ʹ′-]+$/u;
const WI_APOS_CLASS = "['’ʼ‘`´ʹ′]";
// word indexes of scan texts, alive for one activateWorldInfo call (the same
// window is matched against every key of every entry)
let wiIndexCache = null;
function wiWords(s) {
  return norm(s).split(/[^\p{L}\p{N}']+/u).map((t) => t.replace(/^'+|'+$/g, "")).filter(Boolean);
}
function wordIndex(text) {
  const hit = wiIndexCache && wiIndexCache.get(text);
  if (hit) return hit;
  const idx = buildWordIndex(text);
  if (wiIndexCache) wiIndexCache.set(text, idx);
  return idx;
}
/** A scan text, lowercased (`low`) and as written (`raw`), carrying what the key matcher derives from it, each made
 *  once and only when a key needs it: the word index and whether the text holds a Cyrillic letter. The activation scan
 *  passes these instead of looking the index up by the text: QuickJS keeps no hash on a string, so every key paid a
 *  hash and a compare of the whole window, 2 s of a 7 s send with a 100-message window in the sandbox (#422). */
function wiScan(low, raw) {
  return { low, raw, idx: null, cyr: null, src: null };
}
function scanIdx(sc) {
  if (!sc.idx) sc.idx = buildWordIndex(sc.low);
  return sc.idx;
}
function scanCyr(sc) {
  if (sc.cyr === null) sc.cyr = WI_CYR.test(sc.low);
  return sc.cyr;
}
const WI_RUN_SEP = /[^\p{L}\p{N}]+/u;
/** The runs of letters and digits of a scan text, as a set. A whole-word key occurs only where each of its own runs is
 *  a whole run of the text, so a key missing one is answered without a pass over the window, and a key that is a
 *  single run is answered by the set alone: a pass over a 300 KB window cost about 3 ms a key in the sandbox (#422). */
function scanRuns(sc) {
  if (!sc.runs) sc.runs = new Set(sc.low.split(WI_RUN_SEP));
  return sc.runs;
}
/** The words of a scan text; the lookups by word, stem and stem prefix are made by `idxMaps` on the first phrase
 *  lookup (the other script's names need the words alone, and stemming a long window cost about a second, #422). */
function buildWordIndex(text) {
  return { toks: wiWords(text), maps: null };
}
function idxMaps(idx) {
  if (idx.maps) return idx.maps;
  const exact = new Map(), byStem = new Map(), byPrefix = new Map();
  const add = (m, k, i) => { const a = m.get(k); if (a) a.push(i); else m.set(k, [i]); };
  idx.toks.forEach((t, i) => {
    add(exact, t, i);
    if (t.length <= 3) return; // short words only ever match exactly (sameWord)
    const s = stem(t);
    add(byStem, s, i);
    if (s.length >= 4) add(byPrefix, s.slice(0, 4), i);
  });
  idx.maps = { exact, byStem, byPrefix };
  return idx.maps;
}
/** Positions of the scan words that are the same word as `w` (sameWord, through the index). */
function wordPositions(idx, w) {
  const m = idxMaps(idx);
  if (w.length <= 3) return new Set(m.exact.get(w) || []);
  const x = stem(w);
  const out = new Set(m.byStem.get(x) || []);
  if (x.length >= 4) for (const i of m.byPrefix.get(x.slice(0, 4)) || []) if (sameWord(w, idx.toks[i])) out.add(i);
  return out;
}
/** Every word of the key, in order and side by side, each in any of its forms. */
function phraseMatch(idx, key) {
  const kw = wiWords(key);
  if (!kw.length) return false;
  const sets = kw.map((w) => wordPositions(idx, w));
  for (const p of sets[0]) {
    let j = 1;
    while (j < sets.length && sets[j].has(p + j)) j++;
    if (j === sets.length) return true;
  }
  return false;
}
// ---------- names across scripts: "Каел" in the chat finds the key "Kael", and the other way round (#254) ----------
// A key that is a name (some word of 4+ letters written with a capital) is compared with the capitalised words of the
// scan in the other script by their phonetic spelling, the one the entity registry uses to tell Kaede from Каеде.
// Narrow on purpose, measured on real books and chats: a plain lowercase key ("power", "campus") never crosses, since the
// spelling folds many ordinary words together (chose = коже, tattoo = тато); a scan word must be capitalised too;
// the two spellings may differ by one letter at most (Каэль / Kael); no prefixes ("Каелен" is not "Kael"; "Кейл"
// sounds different). It follows the Cyrillic word-forms switch (a book setting, on by default).
// The spelling matches regTranslit in src/lib/entity-registry.js (a test compares them): change them together.
const XS_CYR = {
  "а": "a", "б": "b", "в": "v", "г": "g", "ґ": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z", "и": "i", "й": "i",
  "і": "i", "ї": "i", "ы": "i", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t",
  "у": "u", "ў": "u", "ф": "f", "х": "h", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "shch", "ъ": "", "ь": "", "э": "e",
  "ю": "iu", "я": "ia", "є": "ie",
};
const xsMemo = new Map();
/** The phonetic key of one folded word: Cyrillic to Latin, then one spelling for sounds that have several. */
function xsTranslit(w) {
  let r = xsMemo.get(w);
  if (r !== undefined) return r;
  r = w.replace(/[Ѐ-ӿ]/g, (ch) => (ch in XS_CYR ? XS_CYR[ch] : ch))
    .replace(/ch/g, "k").replace(/kh/g, "h").replace(/ph/g, "f").replace(/ck/g, "k")
    .replace(/([bcdfgjklmnpqrstvwxz])h/g, "$1").replace(/c(?=[eiy])/g, "s").replace(/[cq]/g, "k")
    .replace(/x/g, "ks").replace(/[yj]/g, "i").replace(/z/g, "s").replace(/w/g, "v")
    .replace(/([a-z0-9])\1+/g, "$1").replace(/([aeou])i(?=[aeiou])/g, "$1").replace(/([a-z0-9])\1+/g, "$1")
    .trim();
  if (xsMemo.size > 6000) xsMemo.clear();
  xsMemo.set(w, r);
  return r;
}
const XS_LAT = /^[a-z0-9]+$/;
const WI_APOS_ANY = /['’ʼ‘`´ʹ′]/g;
/** What one word can stand for, as [phonetic key, letters it was spelled with]: a Cyrillic word also without its ending,
 *  a Latin one without a final vowel ("Kaede" is "Каеде" and, in "Каеди", "Каед"). */
function xsForms(w, cyr) {
  const forms = [[xsTranslit(w), w.length]];
  if (cyr) {
    const s = stem(w);
    if (s !== w) forms.push([xsTranslit(s), s.length]);
  } else if (w.length >= 5 && /[aeiouy]$/.test(w)) {
    forms.push([xsTranslit(w.slice(0, -1)), w.length - 1]);
  }
  return forms;
}
/** The words of a text as wiWords splits them, in their own case. */
function xsRawWords(s) {
  return String(s).normalize("NFD").replace(/́/g, "").normalize("NFC").replace(/ё/g, "е").replace(/Ё/g, "Е")
    .split(/[^\p{L}\p{N}']+/u).map((t) => t.replace(/^'+|'+$/g, "")).filter(Boolean);
}
const xsCapital = (w) => w !== w.toLowerCase() && w[0] !== w[0].toLowerCase();
/** The capitalised words of the scan in the other script than the key's, by phonetic key. Built once per scan text and
 *  side, so a chat and a key in the same script cost nothing. `caps` says which scan words are capitalised (all, if
 *  the raw text does not line up with the lowercase one). */
function xsSide(idx, rawAll, cyr) {
  const name = cyr ? "xsCyr" : "xsLat";
  if (idx[name]) return idx[name];
  if (!idx.caps) {
    const raw = xsRawWords(rawAll);
    idx.caps = raw.length === idx.toks.length ? raw.map(xsCapital) : null;
  }
  const m = new Map();
  const add = (f, i, len) => { const a = m.get(f); if (a) a.push([i, len]); else m.set(f, [[i, len]]); };
  idx.toks.forEach((t, i) => {
    if (idx.caps && !idx.caps[i]) return;
    if (cyr) {
      if (WI_CYR.test(t)) for (const [f, len] of xsForms(t, true)) add(f, i, len);
      return;
    }
    const w = t.replace(/['’ʼ‘`´ʹ′]s$/, "").replace(WI_APOS_ANY, "");
    if (XS_LAT.test(w)) add(xsTranslit(w), i, w.length);
  });
  return (idx[name] = m);
}
/** Every word of the key in the other script, side by side and in order (see the note above). `idxOf` gives the scan's
 *  word index, asked for only once the key qualifies (most keys are not names and stop before it, #422). */
function crossScriptMatch(idxOf, key, rawAll) {
  const kw = xsRawWords(key).map((w) => w.replace(WI_APOS_ANY, ""));
  if (!kw.some((w) => w.length >= 4 && xsCapital(w))) return false;
  const sets = [];
  let idx = null;
  for (const raw of kw) {
    const w = raw.toLowerCase();
    const isCyr = WI_CYR.test(w);
    if (isCyr ? /[a-z]/.test(w) : !XS_LAT.test(w)) return false; // mixed script, digits, other scripts: no
    if (!idx) idx = idxOf();
    const side = xsSide(idx, rawAll, !isCyr);
    const pos = new Set();
    for (const [f, len] of xsForms(w, isCyr)) for (const [i, l] of side.get(f) || []) if (Math.abs(l - len) <= 1) pos.add(i);
    if (!pos.size) return false;
    sets.push(pos);
  }
  for (const p of sets[0]) {
    let j = 1;
    while (j < sets.length && sets[j].has(p + j)) j++;
    if (j === sets.length) return true;
  }
  return false;
}
/** A key that found nothing as written: the same name in the other script (plain word keys only). */
function crossScriptKey(scan, key, entry, rawAll, sc) {
  if (entry && (entry.wordForms === false || entry.keysRegex === true || wiCaseSensitive(entry))) return false;
  const k = String(key || "").trim();
  if (k.length < 4 || k.charCodeAt(0) === 47 || !WI_KEY_WORDS.test(k)) return false;
  // a key with no Cyrillic letter looks only for Cyrillic words of the text: a text with none (an English chat and
  // book) cannot answer, and the index and the other script's spellings of a long window are not built for it (#422)
  if (sc && !WI_CYR.test(k) && !scanCyr(sc)) return false;
  return crossScriptMatch(() => (sc ? scanIdx(sc) : wordIndex(scan)), k, rawAll);
}
/** One key against a scan text: as written, then the same name in the other script (#254). `sc`, when given, is the
 *  scan text as a `wiScan` (its `low` is `scan`, its `raw` is `rawAll`): what it derives is kept on it. */
function keyMatch(scan, key, entry, rawScan, rawAll, sc) {
  return keyMatchDirect(scan, key, entry, rawScan, sc) || crossScriptKey(scan, key, entry, rawAll, sc);
}
/** Constant-ness: the `status` field is the source of truth; the `constant`
 *  boolean is a legacy mirror kept for old files. When both are present they
 *  must agree — reading status first keeps injection and the UI in lockstep
 *  even for hand-edited files. */
function isConstantEntry(entry) {
  return entry.status != null ? entry.status === "constant" : entry.constant === true;
}
/** Keys of one entry against a scan text: `key` = the primary key that hit,
 *  `secondary` = the secondary keys that hit; `fail: "secondary"` when the
 *  primary hit but the selective logic did not hold. Probability is the
 *  caller's (rolled once per activation). */
/** How many key blocks an entry may carry besides its secondary keys (#547). */
const WI_MORE_MAX = 4;

/**
 * An entry's key blocks in order: the secondary keys, then `moreKeys` (#547: `[{ logic, keys }]`). Every block must
 * hold. A block with no keys says nothing and is left out. `block` is its number as the editor counts it (1 first).
 */
export function wiKeyBlocks(entry) {
  const out = [];
  const add = (keys, name, block) => {
    if (Array.isArray(keys) && keys.length) out.push({ keys, name: WI_LOGIC[name] != null ? name : "AND_ANY", block });
  };
  add(entry.secondaryKeys, entry.selectiveLogic, 1);
  const more = Array.isArray(entry.moreKeys) ? entry.moreKeys.slice(0, WI_MORE_MAX) : [];
  more.forEach((m, i) => { if (m && typeof m === "object") add(m.keys, m.logic, i + 2); });
  return out;
}

function wiEntryMatch(entry, scanText, rawText, countAll, skipPrimary, sc) {
  const keys = entry.keys || [];
  const blocks = wiKeyBlocks(entry);
  const caseBlind = !(entry && wiCaseSensitive(entry));
  const raw = caseBlind ? null : rawText;
  // skipPrimary: a vector let the entry in, only the secondary keys are tested
  const key = skipPrimary ? "" : keys.find((k) => keyMatch(scanText, k, entry, raw, rawText, sc));
  if (key == null) return null;
  const hits = [];
  for (const b of blocks) {
    const found = b.keys.filter((k) => keyMatch(scanText, k, entry, raw, rawText, sc));
    const logic = WI_LOGIC[b.name];
    const n = found.length;
    const bad = (logic === 0 && n < 1) || (logic === 3 && n < b.keys.length) || (logic === 2 && n > 0) || (logic === 1 && n === b.keys.length);
    if (bad) return { key: String(key), secondary: found.map(String), fail: "secondary", logic: b.name, block: b.block };
    for (const k of found) hits.push(k);
  }
  // group scoring ranks members by how many of their keys hit
  const score = countAll ? keys.filter((k) => keyMatch(scanText, k, entry, raw, rawText, sc)).length + hits.length : 0;
  return { key: String(key), secondary: hits.map(String), score };
}
/** One winner per inclusion group among this pass's newly fired entries:
 *  a sticky-active member outranks everything; with group scoring only the
 *  members whose keys hit most stay in; then an override flag, then a
 *  weighted roll by groupWeight (default 100). Losers land in `lost` (with
 *  the group and the winner) when the caller passes it. */
function wiFilterInclusionGroups(list, stickyActive, lost) {
  const groups = new Map();
  for (const item of list) {
    const names = typeof item.entry.group === "string" ? item.entry.group.split(/,\s*/).map((x) => x.trim()).filter(Boolean) : [];
    for (const name of names) {
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(item);
    }
  }
  for (const [name, members] of groups) {
    if (members.length <= 1) continue;
    const stickyMember = members.find((m) => stickyActive(m.id));
    let winner;
    if (stickyMember) winner = stickyMember;
    else {
      let pool = members;
      if (members.some((m) => m.groupScoring)) {
        const best = Math.max(...members.map((m) => m.score || 0));
        pool = members.filter((m) => (m.score || 0) === best);
      }
      const prios = pool.filter((m) => m.entry.groupOverride === true || m.entry.groupPrioritize === true)
        .sort((a, b) => ((a.entry.order ?? 100) - (b.entry.order ?? 100)));
      if (prios.length) winner = prios[0];
      else {
        const weight = (m) => (typeof m.entry.groupWeight === "number" && m.entry.groupWeight > 0 ? m.entry.groupWeight : 100);
        let roll = Math.random() * pool.reduce((acc, m) => acc + weight(m), 0);
        winner = pool[pool.length - 1];
        for (const m of pool) { roll -= weight(m); if (roll <= 0) { winner = m; break; } }
      }
    }
    for (const m of members) if (m !== winner) {
      const idx = list.indexOf(m);
      if (idx >= 0) list.splice(idx, 1);
      if (lost && !lost.some((x) => x.item === m)) lost.push({ item: m, group: name, winner });
    }
    if (list.includes(winner)) winner.group = winner.group || name;
  }
  return list;
}
/**
 * The model's own limits, sent by the client (0.9.2): its context window (the engine's number, the
 * user's override first) and its max output from the model's Chat block. They replace the preset's
 * openai_max_context / openai_max_tokens for budgeting, so the context lives in one place.
 */
export function limitsOf(b) {
  const pos = (v) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 100000000 ? v : 0);
  return { contextWindow: pos(b && b.contextWindow), maxOutput: pos(b && b.maxOutput) };
}

/** A copy of the preset with the model's limits in place of its own (the preset file is not touched). */
export function withModelLimits(preset, limits) {
  if (!preset || !limits || (!limits.contextWindow && !limits.maxOutput)) return preset;
  return {
    ...preset,
    ...(limits.contextWindow ? { openai_max_context: limits.contextWindow } : {}),
    ...(limits.maxOutput ? { openai_max_tokens: limits.maxOutput } : {}),
  };
}

/** The window a prompt is budgeted against when the model's own is not known (the provider does not report one
 *  and the user has not set it in Settings > Models). A preset no longer carries a window. */
export const UNKNOWN_WINDOW = 32768;
/** The preset without the window an older file or an import may still carry: only the model's counts. */
export function withoutPresetWindow(preset) {
  if (!preset || typeof preset !== "object" || !("openai_max_context" in preset)) return preset;
  const { openai_max_context: _ignored, ...rest } = preset;
  return rest;
}
/** The preset with the model's limits in place (its own window never counts). */
function budgeted(preset, limits) {
  return withModelLimits(withoutPresetWindow(preset), limits);
}

/** Context window (tokens) the prompt is budgeted against: the model's, which withModelLimits put in
 *  openai_max_context on this copy of the preset; UNKNOWN_WINDOW when it is not known. */
function presetMaxCtx(preset) {
  return (preset && typeof preset.openai_max_context === "number" && preset.openai_max_context > 0)
    ? preset.openai_max_context : UNKNOWN_WINDOW;
}
/** Token estimate by script (the engine's estimateTextTokens): ASCII ~3.5 chars
 *  a token, other letters (Cyrillic, Greek...) ~2, CJK and the rest 1. chars/4
 *  undercounts non-English text by half. */
function estimateTokens(text) {
  const s = String(text == null ? "" : text);
  let ascii = 0, alpha = 0, other = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) ascii++;
    else if (c < 0x2e80) alpha++;
    else other++;
  }
  return Math.ceil(ascii / 3.5 + alpha / 2 + other);
}
/** Parsed JSON at a data path, or null (missing, unreadable, not an object). */
function jsonAt(fsx, rel) {
  try {
    const v = JSON.parse(fsx.read(rel));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}
const clampInt = (v, lo, hi, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
};
const SAFE_RESERVE_ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Tokens the sibling plugins' hooks may add to the request after assembly (their inserts are not in the trimmed
 * prompt, so they get a reserve), one row per block: { id, tokens }. A ceiling, not a measurement: what the block may take
 * at most for THIS chat (a block the chat cannot have, a switch that is off for the chat or in the plugin's config, a
 * character without that memory, all count as 0), read from the plugin's own config key with its default and range. A config
 * that is missing or unreadable counts as the plugin's default. The ceilings are the plugins' own (litopys: budget,
 * linkBudget, the memory files' inject.maxTokens / habitsMaxTokens, the recollections and who-knows-what rooms; dashboard:
 * injection.maxTokens, the said block and the journal; world: the "here" note, the event and the dice; agents: the inserts the chat holds).
 * #184 / MEMORY-INJECTION 13.1: before this only the dashboard, the Litopys insert and the backstory link were counted.
 */
function hookInsertTable(fsx, chatId, meta, windowTokens) {
  const rows = [];
  const add = (id, tokens) => {
    if (tokens > 0) rows.push({ id, tokens: Math.round(tokens) });
  };
  const m = meta && typeof meta === "object" ? meta : {};
  const offList = m.promptBoard && Array.isArray(m.promptBoard.off) ? m.promptBoard.off.map(String) : [];
  const off = (key) => offList.includes(key);
  const grouped = !!(m.groupId && SAFE_RESERVE_ID.test(String(m.groupId)));
  const members = grouped ? ((jsonAt(fsx, "groups/" + m.groupId + ".json") || {}).memberIds || []).map(String) : [];

  // Dashboard: the notebook and focus lines, and the "said" block. DASHBOARD_FOCUS is the most characters the
  // Dashboard gives a full block (FULL_FOCUS and GROUP_FOCUS in plugins/relations/plugin.js: a group takes 4 since #496,
  // a narrator card 3, one speaker 1)
  const DASHBOARD_FOCUS = grouped ? 4 : 3;
  const dcfg = jsonAt(fsx, "dashboard/config.json") || {};
  const inj = dcfg.injection && typeof dcfg.injection === "object" ? dcfg.injection : {};
  if (inj.enabled !== false && !off("plugin:relations")) {
    // a group focuses up to DASHBOARD_FOCUS characters, a card chat one (two is the allowance for a narrator card or one out of the scene)
    add("dashboard", clampInt(inj.maxTokens, 50, 2000, 300) * (grouped ? DASHBOARD_FOCUS : 2) + 200);
    // the said block is its own part with its own fixed room (SAID_TOKENS in the dashboard plugin)
    if (!(dcfg.said && dcfg.said.inject === false) && !off("plugin:said")) add("dashboard said", 120);
    // the character journal: one block per focused character, at most journal.maxTokens each (40..400, default 120)
    const jcfg = dcfg.journal && typeof dcfg.journal === "object" ? dcfg.journal : {};
    if (jcfg.on !== false && jcfg.inject !== false && !off("plugin:journal")) add("dashboard journal", clampInt(jcfg.maxTokens, 40, 400, 120) * DASHBOARD_FOCUS);
    // a character's own plans (#573; off until config agenda.on): 120 tokens a person, up to 3 people (6 for scope "present") in a group, two in a card chat
    const acfg = dcfg.agenda && typeof dcfg.agenda === "object" ? dcfg.agenda : {};
    if (acfg.on === true) add("dashboard agenda", 120 * (grouped ? (acfg.scope === "present" ? 6 : 3) : 2));
    // agreements with a date and the mood of a person who comes back (#675): 200 tokens, only while Meanwhile is on
    if ((jsonAt(fsx, "meanwhile/config.json") || {}).enabled === true) add("dashboard agreements", 200);
  }
  // one piece of off-screen news for the reply (NEWS_BLOCK_TOKENS in the Meanwhile plugin)
  if ((jsonAt(fsx, "meanwhile/config.json") || {}).enabled === true && !off("plugin:meanwhile")) add("meanwhile news", 420);

  // Litopys: the story insert, the backstory link, and the long memories its hook adds beside them
  const lit = jsonAt(fsx, "litopys/config.json") || {};
  const litOn = lit.enabled !== false && lit.insert !== false;
  if (litOn && !off("plugin:litopys")) {
    // the fixed size, or "auto": 15% of the model's window, at least 800 (litopys autoBudget)
    // the mode rule is the Litopys plugin's budgetModeOf: what it says, else fixed when a size of its own is saved, else auto
    const litAuto = lit.budgetMode === "auto" || (lit.budgetMode !== "fixed" && !("budget" in lit));
    const budget = litAuto && Number(windowTokens) > 0 ? clampInt(Number(windowTokens) * 0.15, 800, 16000, 800) : clampInt(lit.budget, 200, 16000, 800);
    add("litopys", budget + 100);
    // 0.9.2: a chat that continues an earlier one also gets its backstory block (litopys linkBudget)
    const links = jsonAt(fsx, "litopys/links.json");
    if (chatId && links && links.links && links.links[chatId]) {
      const max = clampInt(lit.linkBudget, 0, 3000, 800);
      if (max > 0) add("litopys backstory", max + 100);
    }
  }
  if (litOn) {
    // the card's long memory and its habits: only the speaker's, so the biggest of the cards in the chat
    const cardIds = [m.characterId, ...members].map((x) => String(x || "")).filter((x) => SAFE_RESERVE_ID.test(x));
    let habits = 0;
    for (const id of new Set(cardIds)) {
      const f = jsonAt(fsx, "characters/" + id + "/memory.json");
      if (!f) continue;
      const i = f.inject && typeof f.inject === "object" ? f.inject : {};
      if (i.enabled === false) continue;
      if (Array.isArray(f.habits ?? f.skills) && (f.habits ?? f.skills).length) habits = Math.max(habits, clampInt(i.habitsMaxTokens ?? i.skillsMaxTokens, 50, 800, 250));
    }
    if (!off("plugin:cardhabits") && !off("plugin:cardskills")) add("litopys habits", habits);
    // a persona's and a world's memory are the chat's own opt-in (meta.memory.persona / .world)
    const taken = m.memory && typeof m.memory === "object" ? m.memory : {};
    if (taken.persona === true && !off("plugin:personamemory")) {
      const pid = String(m.personaId || (jsonAt(fsx, "settings.json") || {}).personaId || "");
      const f = SAFE_RESERVE_ID.test(pid) ? jsonAt(fsx, "memory/personas/" + pid + ".json") : null;
      if (f && Array.isArray(f.sources) && f.sources.length) add("litopys persona memory", clampInt(f.inject && f.inject.maxTokens, 100, 1500, 300));
    }
    if (taken.world === true && !off("plugin:worldmemory") && chatId && SAFE_RESERVE_ID.test(chatId)) {
      const st = jsonAt(fsx, "world/state/" + chatId + ".json");
      const wid = st && st.origin && st.origin.kind === "library" ? String(st.origin.worldId || "") : "";
      const f = SAFE_RESERVE_ID.test(wid) ? jsonAt(fsx, "memory/worlds/" + wid + ".json") : null;
      if (f && Array.isArray(f.sources) && f.sources.length) add("litopys world memory", clampInt(f.inject && f.inject.maxTokens, 100, 1500, 300));
    }
    // what the characters remember of old scenes (litopys recollectBudget, 100 to 1500, default 300): a group has casts, and a chat whose last insert had some
    const ins = chatId && SAFE_RESERVE_ID.test(chatId) ? jsonAt(fsx, "litopys/insert/" + chatId + ".json") : null;
    // (#283: also a chat whose record already holds a view for a chapter, so the first reply with a new recollection has its room)
    const recRecord = chatId && SAFE_RESERVE_ID.test(chatId) ? jsonAt(fsx, "litopys/chats/" + chatId + ".json") : null;
    const hasViews = !!(recRecord && Array.isArray(recRecord.chapters) && recRecord.chapters.some((ch) => ch && Array.isArray(ch.views) && ch.views.length > 0));
    if (lit.recollections !== false && !off("plugin:recollections") && (grouped || hasViews || (ins && ins.recollections))) add("litopys recollections", clampInt(lit.recollectBudget, 100, 1500, 300));
    // word-for-word passages of the earlier chats of the chain (litopys verbatim, on unless switched off; verbatimBudget 150 to 1200, default 400): only a chat that continues another
    if (lit.verbatim !== false && !off("plugin:verbatim") && chatId) {
      const vlinks = jsonAt(fsx, "litopys/links.json");
      if (vlinks && vlinks.links && vlinks.links[chatId]) add("litopys verbatim", clampInt(lit.verbatimBudget, 150, 1200, 400));
    }
    // who knows what, and the optional hidden plan: only a reply that voices several characters. A group does, and so
    // does a chat whose card answers to several names, and a chat with no card (its soleVoice is null too, #283).
    // Mirrors Litopys cardNamesOf (the card's name,
    // data.name and molfar_soul.characters keys, trimmed, lower case) and soleVoice; change both.
    const cardNames = (id) => {
      const names = new Set();
      const c = SAFE_RESERVE_ID.test(String(id || "")) ? jsonAt(fsx, "characters/" + id + "/card.json") : null;
      if (!c) return names;
      const add = (n) => {
        const s = typeof n === "string" ? n.trim().toLowerCase() : "";
        if (s) names.add(s);
      };
      add(c.name);
      if (c.data && typeof c.data === "object") add(c.data.name);
      const soul = c.extensions && typeof c.extensions === "object" ? c.extensions.molfar_soul : null;
      const chars = soul && typeof soul === "object" ? soul.characters : null;
      for (const k of Object.keys(chars && typeof chars === "object" ? chars : {})) add(k);
      return names;
    };
    const severalVoices = grouped || cardNames(m.characterId).size !== 1;
    if (severalVoices && lit.castKnowledge !== false && !off("plugin:litopys")) {
      add("litopys who knows what", 250);
      if (lit.hiddenPlan === true) add("litopys hidden plan", 130);
    }
  }

  // Direction (#496): the lock or the return note (about 90 tokens), in a group chat that has a Direction state
  if (chatId && SAFE_RESERVE_ID.test(chatId) && m && m.groupId) {
    const dir = jsonAt(fsx, "direction/state/" + chatId + ".json");
    if (dir && (dir.lock || dir.returning || (dir.on === true && dir.next))) add("direction scene", 90);
  }
  // World: the "here" note (at most 900 characters), the DM event (400) and the dice line, when the chat has a world state
  if (chatId && SAFE_RESERVE_ID.test(chatId) && !off("plugin:world")) {
    const w = jsonAt(fsx, "world/state/" + chatId + ".json");
    if (w) {
      const set = w.settings && typeof w.settings === "object" ? w.settings : {};
      add("world here", Math.ceil(900 / 3.5));
      if (set.insert !== false && set.level !== "off" && set.level !== "chronicler") {
        add("world event", Math.ceil(400 / 3.5));
        if (set.dice && set.dice !== "off") add("world dice", 600);
        // the story's type and its stakes, what it is about and how it is told (the world plugin has the same row: storyCeiling)
        const read = w.read && typeof w.read === "object" ? w.read : null;
        const told = read ? String(read.about || "").length + String(read.style || "").length : 0;
        if (set.fit !== false && (read || (w.story && typeof w.story === "object"))) add("world story", 240 + (w.story && w.story.own ? Math.ceil(String(w.story.own.text || "").length / 2) : 0) + (told ? 30 + Math.ceil(told / 2) : 0));
        // a quiet hint of a secret thread (#545; the world plugin has the same row)
        if (set.secrets > 0) add("world secret", 120);
      }
      // a person who has been away comes back (#424): the note, at every level but off (the world plugin has the same row: change them together)
      // with a cast deck that has cards, the note of a new person carries the longest card's text and want plus about 110 tokens of frame (the world plugin has the same rule)
      if (set.level !== "off" && (set.cast === "rare" || set.cast === "normal" || set.cast === "often")) {
        const cards = set.castDeck === true && Array.isArray(w.cast) ? w.cast : [];
        const deck = cards.length ? Math.ceil(Math.max(...cards.map((c) => (c && typeof c === "object" ? String(c.text || "").length + String(c.want || "").length : 0))) / 3.5) + 110 : 0;
        add("world cast", Math.max(160, deck));
      }
      // the player's wishes for the writer (#428): a rule about the story in this chat or for all chats, learning and its writer switch on
      // (the world plugin's WRITER_TOKENS: 320 characters plus a frame; change them together)
      if (set.level !== "off" && set.learn !== false && set.learnWriter !== false) {
        const g = jsonAt(fsx, "world/learned.json");
        const story = (list) => Array.isArray(list) && list.some((r) => r && r.about === "story" && typeof r.text === "string" && r.text);
        if (story(w.learned && w.learned.rules) || story(g && g.rules)) add("world wishes", Math.ceil(320 / 3.5) + 30);
      }
    }
  }

  // Agents: what the chat's agents wrote for the next reply is already on disk, so this one is exact
  if (chatId && SAFE_RESERVE_ID.test(chatId)) {
    const f = jsonAt(fsx, "agents/inserts/" + chatId + ".json");
    if (f && Array.isArray(f.items)) {
      add("agents", f.items.reduce((t, it) => t + (it && typeof it.text === "string" ? estimateTokens(it.text) + estimateTokens(String(it.label || it.agent || "")) + 4 : 0), 0));
    }
  }
  return rows;
}

/** The plugin that owns a row of the table above (a row id begins with its plugin's block: dashboard..., litopys..., world..., agents). */
function ceilingOwner(id) {
  if (id.startsWith("dashboard")) return "relations";
  if (id.startsWith("litopys")) return "litopys";
  if (id.startsWith("world")) return "world";
  if (id === "agents") return "agents";
  return null;
}
/** What the sibling plugins answered to `?insertceilings=<chat>&window=<tokens>` (the engine fills host.insertCeilings): { window, rows }, or
 *  null when the call did not ask (an older client), the engine is older than 1.9.7, or no plugin answered. */
export function ceilingsOf(host, req) {
  const rows = host && Array.isArray(host.insertCeilings) ? host.insertCeilings.filter((r) => r && typeof r.id === "string" && Number.isFinite(r.tokens)) : [];
  const window = Number(req && req.query && req.query.window);
  return rows.length && Number.isInteger(window) && window > 0 ? { window, rows } : null;
}
/**
 * Tokens the sibling plugins' hooks may add to the request after assembly, one row per block: { id, tokens }.
 * A plugin that exports insertCeiling answers for itself (#220, from its own config and defaults, per chat), and its rows replace
 * the table's rows for that plugin; for a plugin that did not answer, the table above stays. The answers count only when they were
 * asked for this very window (the client says it with ?window=), since a plugin's "auto" sizes follow it; any other window, or none,
 * and the table alone decides, as before.
 */
export function hookInsertBreakdown(fsx, chatId, meta, windowTokens, ceilings) {
  const table = hookInsertTable(fsx, chatId, meta, windowTokens);
  if (!ceilings || !Array.isArray(ceilings.rows) || !(Number(windowTokens) > 0) || ceilings.window !== Number(windowTokens)) return table;
  const answered = new Set(ceilings.rows.map((r) => r.plugin).filter(Boolean));
  const rows = table.filter((r) => !answered.has(ceilingOwner(r.id)));
  for (const r of ceilings.rows) if (r.tokens > 0) rows.push({ id: String(r.id), tokens: Math.round(r.tokens) });
  return rows;
}

/** The sum of hookInsertBreakdown: what the history budget leaves free for the sibling plugins' inserts. */
function hookInsertReserve(fsx, chatId, meta, windowTokens, ceilings) {
  return hookInsertBreakdown(fsx, chatId, meta, windowTokens, ceilings).reduce((t, r) => t + r.tokens, 0);
}
/** A short hash of one prompt message (role and text): FNV-1a over the UTF-16 units. A copy lives in plugins/litopys (presence cut, #289); change both. */
function promptHash(role, content) {
  const t = String(role) + "\n" + String(content);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36) + "." + t.length;
}
// ---------- the Litopys cut: a copy of litopys/plugin.js coveredCount/cutCount (plugins cannot import each other) ----------
/** The messages Litopys counts: user and character turns with an id, not hidden (its activeLine). */
function litopysLine(msgs) {
  return msgs.filter((m) => (m.role === "user" || m.role === "char") && m.id !== undefined && m.id !== null && m.id !== "" && m.hidden !== true);
}
function litRangeOf(ch, line) {
  const at = (id) => line.findIndex((m) => m.id === id);
  const fromIdx = ch && ch.from ? at(ch.from) : -1;
  if (fromIdx < 0) return { fromIdx: -1, toIdx: -1, orphan: true, partial: false };
  const toAt = at(ch.to);
  if (toAt >= fromIdx) return { fromIdx, toIdx: toAt, orphan: false, partial: false };
  return { fromIdx, toIdx: Math.min(line.length - 1, fromIdx + Math.max(1, Number(ch.count) || 1) - 1), orphan: false, partial: true };
}
/** The scenes whose chapter the user deleted for good (`skipScenes`): they count as held, or the cut would stop there. */
function litSkipRanges(st, line) {
  return (Array.isArray(st && st.skipScenes) ? st.skipScenes : [])
    .filter((s) => s && typeof s === "object")
    .map((s) => ({ ...litRangeOf(s, line), partial: false }))
    .filter((r) => !r.orphan);
}
/** How many of the first `count` line messages are in no chapter (nor in a scene the user keeps without one), and the last
 *  of them: what the reply does not know at all (#690). */
function litLost(st, line, count) {
  const held = new Array(count).fill(false);
  const chapters = st && Array.isArray(st.chapters) ? st.chapters.filter((ch) => ch && typeof ch === "object" && String(ch.text || "").trim()) : [];
  for (const r of [...chapters.map((ch) => litRangeOf(ch, line)), ...litSkipRanges(st, line)]) {
    if (!r.orphan) for (let i = r.fromIdx; i <= r.toIdx && i < count; i++) held[i] = true;
  }
  const last = held.lastIndexOf(false);
  return { count: held.filter((h) => !h).length, upTo: last >= 0 ? line[last].id : null };
}
/** The ends (count of line messages up to and including a chapter) of the chapters that cover the line
 *  from its start without a gap, ascending: where a whole scene ends. */
function litSceneEnds(st, line) {
  if (!st || !Array.isArray(st.chapters) || !Array.isArray(line) || !line.length) return [];
  const ranges = st.chapters
    .filter((ch) => ch && typeof ch === "object" && (ch.stale !== true || ch.edited === true))
    .map((ch) => ({ ...litRangeOf(ch, line), edited: ch.edited === true }))
    .concat(litSkipRanges(st, line))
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
/** Litopys's settings that decide the cut. cutMode "fit" (default): the window decides how much of what
 *  chapters cover leaves the prompt. "scenes": whole scenes leave as soon as a chapter holds them, and
 *  `sceneKeep` (2 and up) direct messages stay after the last one. These are the global ones; `litopysOwnCut`
 *  lays a chat's own over them. */
function litopysCutConfig(fsx) {
  let cfg = {};
  try { const c = JSON.parse(fsx.read("litopys/config.json")); if (c && typeof c === "object") cfg = c; } catch {}
  const n = Number(cfg.recentMessages);
  const k = Number(cfg.sceneKeep);
  return {
    off: cfg.enabled === false || cfg.insert === false,
    scenes: cfg.cutMode === "scenes",
    recent: Number.isFinite(n) ? Math.min(200, Math.max(6, Math.round(n))) : 100,
    recentTokens: Number(cfg.recentTokens) > 0 ? Math.min(400000, Math.max(500, Math.round(Number(cfg.recentTokens)))) : 0,
    keep: Number.isFinite(k) ? Math.min(100000, Math.max(2, Math.round(k))) : 2,
  };
}
/** The cut settings of one chat: the global ones with the chat's own (`config` of its Litopys record, #122) over them.
 *  A copy of the cut's part of plugins/litopys `cleanChatConfig`, clamps and all; change both, or the prompt and the
 *  Litopys insert cut at different messages. `recentTokens` has no setting of a chat's own. */
function litopysOwnCut(c, st) {
  const own = st && st.config;
  if (!own || typeof own !== "object" || Array.isArray(own)) return c;
  const out = { ...c };
  const int = (v, dflt) => (v !== "" && Number.isFinite(Number(v)) ? Math.round(Number(v)) : dflt);
  if (own.recentMessages !== undefined && own.recentMessages !== null) out.recent = Math.min(200, Math.max(6, int(own.recentMessages, 100)));
  if (own.sceneKeep !== undefined && own.sceneKeep !== null) out.keep = Math.min(100000, Math.max(2, int(own.sceneKeep, 2)));
  if (own.cutMode === "scenes" || own.cutMode === "fit") out.scenes = own.cutMode === "scenes";
  return out;
}
/** What Litopys lets the prompt drop of this chat, from one read of its settings and its record: `count`, how many of
 *  the line's first messages it holds as chapters and the prompt may leave out (0 when Litopys is off), `scenes`, the
 *  mode this chat is in, and `ends`, the ends of the scenes its chapters hold. In "fit" mode the count is a ceiling
 *  (outside the last `recentMessages`); in "scenes" mode it is the cut itself: the end of the last whole scene that
 *  leaves `sceneKeep` messages after it. */
function litopysCut(fsx, chatId, line) {
  const none = { count: 0, scenes: false, ends: [] };
  const base = litopysCutConfig(fsx);
  if (base.off) return none;
  let st = null;
  try { st = JSON.parse(fsx.read("litopys/chats/" + chatId + ".json")); } catch {}
  if (!st || typeof st !== "object") return none;
  const c = litopysOwnCut(base, st);
  const ends = litSceneEnds(st, line);
  const limit = line.length - (c.scenes ? c.keep : litopysRecent(line, c));
  const held = c.scenes ? ends.filter((e) => e <= limit) : ends;
  const last = held.length ? held[held.length - 1] : 0;
  return { count: Math.max(0, Math.min(last, limit)), scenes: c.scenes, ends };
}
/** How many of the newest messages stay as the direct tail: `recent`, or the newest that fit `recentTokens` (at least 2, at most 200).
 *  A copy of plugins/litopys `recentCount`; change both. */
function litopysRecent(line, c) {
  if (!(c.recentTokens > 0)) return c.recent;
  let used = 0;
  let n = 0;
  for (let i = line.length - 1; i >= 0 && n < 200; i--) {
    used += estimateTokens(line[i] && line[i].text) + 4;
    if (used > c.recentTokens && n >= 2) break;
    n++;
  }
  return Math.max(2, n);
}
/** How many of the line's first messages leave the prompt for the rest to fit. The window says how many must (`over` =
 *  tokens the history is over its room; <= 0: it all fits, and a chat that fits keeps every message), and the cut then
 *  goes on to the end of that scene (#690): a scene leaves whole, so its chapter stands for all of it, and the history
 *  starts at the same message for many replies, which keeps the provider's prompt cache. It does not go on when that
 *  would take more than half of the words that fit, nor into the recent stretch (`maxCut`) unless the window is already
 *  there: the cut then falls inside the scene, and Litopys carries that scene's chapter as well. */
export function litopysFitCut(line, ends, maxCut, over, tokensOf) {
  const covered = ends.length ? ends[ends.length - 1] : 0;
  if (covered <= 0 || over <= 0) return 0;
  const kept = [0];
  for (let i = line.length - 1; i >= 0; i--) kept.unshift(kept[0] + tokensOf(line[i]));
  let need = 1;
  while (need < line.length - 1 && kept[0] - kept[need] < over) need++;
  const end = ends.find((e) => e >= need);
  if (end !== undefined && (need > maxCut || end <= maxCut) && kept[end] * 2 >= kept[need]) return end;
  return Math.min(need, covered);
}
/** Where the last real prompt of this chat started its word-for-word history, as {count, upTo} (the
 *  messages before it were cut by Litopys or by the window); null when none was built yet or the chat has
 *  changed since (the id at that place is another). count 0 = the prompt held the whole chat. */
function lastPromptCut(fsx, chatId, line) {
  let r = null;
  try { r = JSON.parse(fsx.read("litopys/prompt-cut/" + chatId + ".json")); } catch {}
  const n = r && Number(r.count);
  if (!Number.isInteger(n) || n < 0 || n > line.length) return null;
  if (n === 0) return { count: 0, upTo: null, lost: { count: 0, upTo: null } };
  if (!line[n - 1] || line[n - 1].id !== r.upTo) return null;
  // what of it no chapter holds as of now: a chapter written since takes its messages off this count (#690)
  let st = null;
  try { if (r.off !== true && !litopysCutConfig(fsx).off) st = JSON.parse(fsx.read("litopys/chats/" + chatId + ".json")); } catch {}
  return { count: n, upTo: r.upTo, lost: litLost(st, line, n) };
}
/** Whether Litopys holds this chat (then the old Memory keys of its meta can go). */
function litopysHolds(fsx, chatId) {
  try { const st = JSON.parse(fsx.read("litopys/chats/" + chatId + ".json")); return !!(st && st.migrated === true); } catch { return false; }
}

/** World info budget: 25% of
 *  the USABLE context (context minus the reserved response length), chars/4
 *  estimate. Entries claim it in order-DESCENDING priority; entries that
 *  don't fit are dropped whole, never truncated. */
function wiBudgetChars(preset) {
  const ctx = presetMaxCtx(preset);
  const reserve = preset && typeof preset.openai_max_tokens === "number" && preset.openai_max_tokens > 0 ? preset.openai_max_tokens : 0;
  const usable = Math.max(1, ctx - reserve);
  return Math.max(4, Math.round(usable * 0.25) * 4);
}
/** Which vectorized entries the scan vector lets in, per book: the entry id to its cosine (two decimals).
 *  Cosine floors differ a lot between models (unrelated text sits near 0.2 for one and 0.7 for another, #216),
 *  so a fixed number cannot work for all. With 4 or more vectors in a book an entry must stand out from the
 *  others: above the book's mean by 2 standard deviations and at least 0.10, never below 0.25. A smaller
 *  book has nothing to compare with and uses 0.55. `vectorized.thresholdMode: "fixed"` uses
 *  `vectorized.scoreThreshold` as it is. At most `vectorized.topK` (default 10) entries per book, best first.
 *  Vectors made by another model than the scan's are left out. */
export const WI_VEC = { minPool: 4, sigma: 2, gap: 0.1, floor: 0.25, small: 0.55, topK: 10 };
export function wiVectorHits(items, vecMap, scanVec, scanModel) {
  const out = new Map();
  if (!Array.isArray(scanVec) || !scanVec.length || !vecMap) return out;
  const books = new Map();
  for (const item of items) {
    const e = item.entry;
    if (!(e.vectorized === true || e.status === "vectorized")) continue;
    const rec = vecMap[item.id];
    if (!rec || !wiVectorUsable(rec, scanModel)) continue;
    const c = cosine(rec.vector, scanVec);
    if (c == null) continue;
    const k = item.bookId;
    if (!books.has(k)) books.set(k, { vec: item.vec, list: [] });
    books.get(k).list.push({ id: item.id, c });
  }
  for (const { vec, list } of books.values()) {
    let threshold;
    if (vec && vec.thresholdMode === "fixed" && typeof vec.scoreThreshold === "number") threshold = vec.scoreThreshold;
    else if (list.length >= WI_VEC.minPool) {
      const mean = list.reduce((a, x) => a + x.c, 0) / list.length;
      const sd = Math.sqrt(list.reduce((a, x) => a + (x.c - mean) ** 2, 0) / list.length);
      threshold = Math.max(WI_VEC.floor, mean + Math.max(WI_VEC.sigma * sd, WI_VEC.gap));
    } else threshold = WI_VEC.small;
    const topK = vec && Number.isInteger(vec.topK) && vec.topK >= 1 ? vec.topK : WI_VEC.topK;
    list.filter((x) => x.c >= threshold).sort((a, b) => b.c - a.c).slice(0, topK)
      .forEach((x) => out.set(x.id, Math.round(x.c * 100) / 100));
  }
  return out;
}

// ---------- secret entries (Molfar.Vertep#416): who in a chat knows an entry's truth ----------
// An entry with `secret: { knownBy, cover, reveal }` reaches a reply spoken by one character only when that character
// knows it; anyone else gets the cover (or nothing). A reply that voices several characters gets the truth with a
// marker that says who knows it. Who knows is computed at every scan from the chat itself (the active line and the
// Dashboard's `present`), so a swipe, an edit or a deleted message never leaves stale knowledge behind; only what the
// player adds or removes by hand is stored (`lore-known/<chatId>.json`).
const LORE_KNOWN_DIR = "lore-known/";
const LORE_ENTRY_KEY = /^[A-Za-z0-9_.-]{1,128}#\d{1,9}$/;
const SECRET_NAMES_MAX = 40;
const SECRET_NAME_CHARS = 80;
const secretNames = (v) => [...new Set((Array.isArray(v) ? v : []).map((x) => (typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, SECRET_NAME_CHARS) : "")).filter(Boolean))].slice(0, SECRET_NAMES_MAX);

/** An entry's secret, cleaned, or null when the entry is not secret. */
export function secretOf(entry) {
  const s = entry && entry.secret && typeof entry.secret === "object" && !Array.isArray(entry.secret) ? entry.secret : null;
  if (!s) return null;
  return {
    knownBy: secretNames(s.knownBy),
    cover: typeof s.cover === "string" ? s.cover.trim() : "",
    reveal: secretNames(s.reveal),
    // a happening the Dashboard sensor watches for, in words ("Jane is made to eat a clam"); "" = none
    happens: typeof s.happens === "string" ? s.happens.replace(/\s+/g, " ").trim().slice(0, 160) : "",
  };
}

/**
 * The happenings the Dashboard sensor marked as taken place, on the messages of this line: Map "<bookId>#<uid>" ->
 * [[names present in that scene], ...]. A snapshot holds `happened: [entry keys]` and `present`; a scene with nobody listed
 * teaches nobody (the word route is the one that falls back to the author).
 */
export function happenedOfLine(line, dash) {
  const out = new Map();
  const snaps = dash && dash.snapshots && typeof dash.snapshots === "object" ? dash.snapshots : null;
  if (!snaps || !Array.isArray(line)) return out;
  for (const m of line) {
    if (!m || !m.id) continue;
    const s = snaps[m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0)];
    if (!s || !Array.isArray(s.happened) || !Array.isArray(s.present)) continue;
    const names = s.present.filter((n) => typeof n === "string" && n.trim()).map((n) => n.trim());
    if (!names.length) continue;
    for (const key of s.happened) if (typeof key === "string" && LORE_ENTRY_KEY.test(key)) out.set(key, [...(out.get(key) || []), names]);
  }
  return out;
}

/** Two names of one person: equal (case-blind), or the shorter is a whole-word part of the longer ("Yae Miko" in "Sugar Mommy | Yae Miko"). */
export function sameKnower(a, b) {
  const x = String(a || "").trim().toLowerCase();
  const y = String(b || "").trim().toLowerCase();
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  if (short.length < 3) return false;
  const wordCh = /[\p{L}\p{N}]/u;
  for (let at = long.indexOf(short); at >= 0; at = long.indexOf(short, at + 1)) {
    const before = at > 0 ? long[at - 1] : "";
    const after = long[at + short.length] || "";
    if (!wordCh.test(before) && !wordCh.test(after)) return true;
  }
  return false;
}

/** The chat's hand-made list: { add: {entryKey: [names]}, remove: {entryKey: [names]} }. */
export function loreKnownOf(fsx, chatId) {
  const raw = /^[A-Za-z0-9_-]{1,128}$/.test(String(chatId || "")) ? jsonAt(fsx, LORE_KNOWN_DIR + chatId + ".json") : null;
  const clean = (m) => {
    const out = {};
    for (const [k, v] of Object.entries(m && typeof m === "object" ? m : {})) if (LORE_ENTRY_KEY.test(k)) out[k] = secretNames(v);
    return out;
  };
  return { add: clean(raw && raw.add), remove: clean(raw && raw.remove) };
}

/**
 * Who was there for each message of the line (oldest first): a reply by its own Dashboard snapshot, a player's message
 * by the snapshot of the reply that answers it, a message after the last reply (and the pending text) by the latest
 * snapshot. A Set of names as the Dashboard spells them, or null when no snapshot says.
 */
export function presenceOfLine(line, dash) {
  const snaps = dash && dash.snapshots && typeof dash.snapshots === "object" ? dash.snapshots : null;
  const out = new Array(line.length).fill(null);
  if (!snaps) return out;
  const presentOf = (m) => {
    if (!m || !m.id) return null;
    const s = snaps[m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0)];
    const names = s && Array.isArray(s.present) ? s.present.filter((n) => typeof n === "string" && n.trim()).map((n) => n.trim()) : [];
    return names.length ? new Set(names) : null;
  };
  const isReply = (m) => m && m.role !== "user" && m.role !== "system" && !m.pending;
  let latest = null;
  for (let i = 0; i < line.length; i++) if (isReply(line[i])) latest = presentOf(line[i]) || latest;
  let next = latest;
  for (let i = line.length - 1; i >= 0; i--) {
    if (isReply(line[i])) {
      next = presentOf(line[i]);
      out[i] = next;
    } else out[i] = next;
  }
  return out;
}

// ---------- scene conditions on lorebook entries (#547) ----------

/** The parts of the day the Dashboard's clock names (mirrors BAND_WORDS in plugins/relations). */
const WI_BANDS = ["dawn", "morning", "late morning", "day", "evening", "night"];
const sceneWords = (v) => (typeof v === "string" ? v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() : "");
const sceneList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()).slice(0, 40) : []);

/** An entry's scene conditions (`sceneFilter`), cleaned; null when it has none. */
export function wiSceneFilter(entry) {
  const f = entry && entry.sceneFilter;
  if (!f || typeof f !== "object") return null;
  const out = {
    places: sceneList(f.places), placesExclude: f.placesExclude === true,
    present: sceneList(f.present), presentExclude: f.presentExclude === true,
    times: sceneList(f.times).map((x) => x.toLowerCase()).filter((x) => WI_BANDS.includes(x)),
    weather: sceneList(f.weather), weatherExclude: f.weatherExclude === true,
  };
  return out.places.length || out.present.length || out.times.length || out.weather.length ? out : null;
}

/**
 * The Dashboard's reading the scene stands on: the newest snapshot on the line, else what the chat carried over from
 * the one it continues. Null when nothing was read (the Dashboard is off, or has not run yet).
 */
export function snapshotOfLine(line, dash) {
  const snaps = dash && dash.snapshots && typeof dash.snapshots === "object" ? dash.snapshots : null;
  if (snaps && Array.isArray(line)) {
    for (let i = line.length - 1; i >= 0; i--) {
      const m = line[i];
      const s = m && m.id ? snaps[m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0)] : null;
      if (s && typeof s === "object") return s;
    }
  }
  const from = dash && dash.inherited && dash.inherited.off !== true ? dash.inherited.snap : null;
  return from && typeof from === "object" ? from : null;
}

/**
 * What a scene condition is compared with: { place, names, present, band, weather }. `place` is the Dashboard's own
 * place line; `names` every other name that place answers to (the registry's spellings, the World DM's record and
 * the bigger places it is inside, so a room counts as part of its building). `present` is null when nobody read the
 * scene, [] when the user's character is alone.
 */
export function sceneOfSnapshot(snap, world, registry) {
  const clock = snap && snap.clock && typeof snap.clock === "object" ? snap.clock : {};
  const place = typeof clock.place === "string" ? clock.place.trim() : "";
  const ents = registry && Array.isArray(registry.entities) ? registry.entities : [];
  const byId = new Map(ents.filter((e) => e && e.id).map((e) => [e.id, e]));
  const canon = (id) => {
    let cur = byId.get(id);
    for (let i = 0; cur && cur.merged && i < 10; i++) cur = byId.get(cur.merged) || cur;
    return cur ? cur.id : id;
  };
  const spellings = (e) => (e ? [e.name, ...(Array.isArray(e.aliases) ? e.aliases.map((a) => (typeof a === "string" ? a : a && a.text)) : [])].filter((x) => typeof x === "string" && x.trim()) : []);
  const names = new Set();
  const addName = (n) => { const k = sceneWords(n); if (k) names.add(k); };
  const placeId = typeof clock.placeId === "string" && clock.placeId ? canon(clock.placeId) : "";
  if (placeId) spellings(byId.get(placeId)).forEach(addName);

  const records = world && Array.isArray(world.entities) ? world.entities.filter((e) => e && e.kind === "place" && e.status === "active") : [];
  const links = world && world.regIds && typeof world.regIds === "object" ? world.regIds : {};
  const namesOf = (r) => [r.name, ...(Array.isArray(r.aliases) ? r.aliases : [])].filter((x) => typeof x === "string" && x.trim());
  const answers = (r, k) => namesOf(r).some((n) => sceneWords(n) === k);
  // the record of the scene's place: by registry id, else by name, else the longest name inside the place line
  const line = " " + sceneWords(place) + " ";
  let found = placeId ? records.filter((r) => links[r.id] && canon(links[r.id]) === placeId) : [];
  if (!found.length && place) {
    const exact = records.filter((r) => answers(r, sceneWords(place)));
    if (exact.length) found = exact;
    else {
      let best = null;
      let score = 0;
      for (const r of records) for (const n of namesOf(r)) {
        const k = sceneWords(n);
        const s = (r.size === "spot" ? 1000 : 0) + k.length;
        if (k.length >= 4 && s > score && line.includes(" " + k + " ")) { best = r; score = s; }
      }
      if (best) found = [best];
    }
  }
  // the record, then everything it is inside
  const seen = new Set();
  const todo = [...found];
  while (todo.length && seen.size < 12) {
    const r = todo.shift();
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    namesOf(r).forEach(addName);
    if (links[r.id]) spellings(byId.get(canon(links[r.id]))).forEach(addName);
    if (typeof r.inside === "string" && r.inside.trim()) {
      addName(r.inside);
      const k = sceneWords(r.inside);
      todo.push(...records.filter((x) => x !== r && answers(x, k)));
    }
  }

  let present = null;
  if (snap && Array.isArray(snap.present)) {
    present = [];
    for (const n of snap.present) {
      if (typeof n !== "string" || !n.trim()) continue;
      const k = sceneWords(n);
      const e = ents.find((x) => x.kind === "person" && spellings(x).some((a) => sceneWords(a) === k));
      present.push([n.trim(), ...(e ? spellings(byId.get(canon(e.id)) || e) : [])]);
    }
  }
  const band = typeof clock.band === "string" ? clock.band.trim().toLowerCase() : "";
  return {
    place, names: [...names], present,
    band: WI_BANDS.includes(band) ? band : "",
    weather: typeof clock.weather === "string" ? clock.weather.trim() : "",
  };
}

/** Whether the words of a condition stand in a line of the scene: whole words, word forms and the other script, as keys do. */
function sceneSays(text, word) {
  return !!text && !!keyMatch(String(text).toLowerCase(), word, { wordForms: true }, null, String(text));
}

/**
 * Why a scene condition holds an entry back, or null when all of them hold: { reason, detail: { want, have, exclude } }.
 * A part of the scene nobody read (`have` empty and `unknown`) holds an "only here" condition back and lets an
 * "everywhere except" one through.
 */
export function wiSceneStop(filter, scene) {
  const s = scene || { place: "", names: [], present: null, band: "", weather: "" };
  const stop = (reason, want, have, exclude, unknown) => ({ reason, detail: { want, have, exclude, ...(unknown ? { unknown: true } : {}) } });
  const check = (reason, want, exclude, unknown, hit, have) => {
    if (!want.length) return null;
    if (unknown) return exclude ? null : stop(reason, want, "", exclude, true);
    return want.some(hit) === exclude ? stop(reason, want, have, exclude, false) : null;
  };
  const named = (w) => {
    const k = sceneWords(w);
    return s.names.includes(k) || s.names.some((n) => (" " + n + " ").includes(" " + k + " ")) || sceneSays(s.place, w);
  };
  const there = (w) => (s.present || []).some((spelled) => spelled.some((n) => sameKnower(n, w)));
  return check("place", filter.places, filter.placesExclude, !s.place, named, s.place)
    || check("present", filter.present, filter.presentExclude, !s.present, there, (s.present || []).map((x) => x[0]).join(", "))
    || check("time", filter.times, false, !s.band, (w) => w === s.band, s.band)
    || check("weather", filter.weather, filter.weatherExclude, !s.weather, (w) => sceneSays(s.weather, w), s.weather);
}

/**
 * The scene of one scan, read only when an entry asks for it. `typed` (the keyword test) states parts of the scene by
 * hand: { place?, present?: [names], time?, weather? }; each one given wins over the chat's own reading.
 */
export function sceneContext(fsx, meta, line, typed) {
  const chatId = meta && typeof meta.id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(meta.id) ? meta.id : "";
  let cached;
  return {
    get() {
      if (cached !== undefined) return cached;
      const dash = chatId ? jsonAt(fsx, "dashboard/state/" + chatId + ".json") : null;
      const read = chatId ? snapshotOfLine(line, dash) : null;
      const t = typed && typeof typed === "object" ? typed : {};
      const place = typeof t.place === "string" ? t.place.trim().slice(0, 200) : "";
      const present = sceneList(t.present);
      const time = typeof t.time === "string" && WI_BANDS.includes(t.time) ? t.time : "";
      const weather = typeof t.weather === "string" ? t.weather.trim().slice(0, 200) : "";
      let snap = read;
      if (place || present.length || time || weather) {
        const clock = { ...(read && read.clock) };
        if (place) { clock.place = place; delete clock.placeId; }
        if (time) clock.band = time;
        if (weather) clock.weather = weather;
        snap = { ...(read || {}), clock, ...(present.length ? { present } : {}) };
      }
      cached = snap
        ? sceneOfSnapshot(snap, chatId ? jsonAt(fsx, "world/state/" + chatId + ".json") : null, chatId ? jsonAt(fsx, "registry/" + chatId + ".json") : null)
        : null;
      return cached;
    },
  };
}

/**
 * Who knows a secret entry in this chat, as [{name, how: "start" | "heard" | "manual", word?}]:
 * `secret.knownBy` from the start; heard: a message of the line whose text has a reveal word teaches everyone present
 * for it (`presence`, from presenceOfLine) and its author (a message with no snapshot: the author only); manual: the
 * chat's list. A hand removal beats the other three. `match(text, word)` tests a reveal word (the scan's key matcher).
 * `seen` ({ get(origin), put(origin, word) }, optional) keeps what a message of a closed part gave, so a turn does not
 * read every old part of a long chat to find out again (chat-store.js `chatOrigin`).
 */
export function loreKnowers({ secret, key, line, presence, manual, userName, match, happened, seen }) {
  const out = [];
  const removed = (manual && manual.remove && manual.remove[key]) || [];
  const push = (row) => {
    if (!row.name || out.some((x) => sameKnower(x.name, row.name)) || removed.some((r) => sameKnower(r, row.name))) return;
    out.push(row);
  };
  for (const n of secret.knownBy) push({ name: n, how: "start" });
  if (secret.reveal.length && Array.isArray(line)) {
    const test = typeof match === "function" ? match : (t, w) => String(t).toLowerCase().includes(String(w).toLowerCase());
    for (let i = 0; i < line.length; i++) {
      const m = line[i];
      const from = seen ? chatOrigin(m) : null;
      const kept = from ? seen.get(from) : undefined;
      let word = "";
      if (kept !== undefined) word = kept;
      else {
        const text = m && typeof m.text === "string" ? m.text : "";
        word = (text && secret.reveal.find((w) => test(text, w))) || "";
        if (from) seen.put(from, word);
      }
      if (!word) continue;
      const author = m.role === "user" || m.pending ? String(userName || m.name || "") : String(m.name || "");
      const there = presence && presence[i] ? [...presence[i]] : [];
      for (const n of [author, ...there]) if (n && n.trim()) push({ name: n.trim(), how: "heard", word });
    }
  }
  // the Dashboard sensor saw the happening take place: everyone in that scene learns it
  if (secret.happens && Array.isArray(happened)) for (const names of happened) for (const n of names) push({ name: n, how: "happened", word: secret.happens });
  for (const n of (manual && manual.add && manual.add[key]) || []) push({ name: n, how: "manual" });
  return out;
}

/**
 * What a secret entry gives this reply. `voice`: { names: Set of lower-case names of the one speaker, several: bool }.
 * One voice that knows: the content ("known"); one that does not: the cover ("cover"), or nothing ("hidden").
 * Several voices (a narrator, a roster turn, a card with several names) or an unknown speaker: the content with a
 * marker ("marked"), so the instruction sits next to the secret itself.
 */
export function secretView(content, secret, knowers, voice) {
  const text = String(content || "").trim();
  const one = !!(voice && !voice.several && voice.names && voice.names.size);
  if (one) {
    const knows = knowers.some((k) => [...voice.names].some((n) => sameKnower(k.name, n)));
    if (knows) return { mode: "known", text };
    return secret.cover ? { mode: "cover", text: secret.cover } : { mode: "hidden", text: "" };
  }
  const names = knowers.map((k) => k.name);
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
  const who = names.length ? "only " + list + (names.length > 1 ? " know" : " knows") + " this" : "nobody in the story knows this yet";
  const rest = secret.cover ? " Everyone else knows it only as: " + secret.cover : " Everyone else knows nothing of it.";
  return { mode: "marked", text: text + "\n[Secret: " + who + "." + rest + " Nobody else may act on the truth.]" };
}

/** The lower-case names a card answers to (mirrors Litopys cardNamesOf: name, data.name, the Soul's characters). */
export function cardNameSet(card) {
  const names = new Set();
  const add = (n) => {
    const s = typeof n === "string" ? n.trim().toLowerCase() : "";
    if (s) names.add(s);
  };
  if (card && typeof card === "object") {
    add(card.name);
    if (card.data && typeof card.data === "object") add(card.data.name);
    const soul = card.extensions && typeof card.extensions === "object" ? card.extensions.molfar_soul : null;
    for (const k of Object.keys(soul && typeof soul.characters === "object" && soul.characters ? soul.characters : {})) add(k);
  }
  return names;
}

/**
 * The secret-entry context of one scan, read lazily (only a scan that meets a secret entry reads the Dashboard):
 * { voice, knowersOf(key, secret, entry) }. `line` is the chat's messages oldest first, the pending text last.
 */
export function loreContext(fsx, meta, line, userName, voice) {
  const chatId = meta && typeof meta.id === "string" ? meta.id : "";
  const scans = /^[A-Za-z0-9_-]{1,128}$/.test(chatId) ? revealScans(fsx, chatId) : null;
  let base = null;
  const load = () => {
    if (base) return base;
    const ok = /^[A-Za-z0-9_-]{1,128}$/.test(chatId);
    const dash = ok ? jsonAt(fsx, "dashboard/state/" + chatId + ".json") : null;
    base = { presence: presenceOfLine(line, dash), happened: happenedOfLine(line, dash), manual: ok ? loreKnownOf(fsx, chatId) : { add: {}, remove: {} } };
    return base;
  };
  return {
    voice,
    knowersOf(key, secret, entry) {
      const b = load();
      // the scan's own matcher: whole words, word forms and the other script, as the entry's keys use them
      const eff = { ...entry, wordForms: typeof entry.wordFormsOverride === "boolean" ? entry.wordFormsOverride : true };
      const match = (text, word) => keyMatch(String(text).toLowerCase(), word, eff, null, String(text));
      const seen = scans ? scans.forEntry(eff, secret.reveal) : null;
      return loreKnowers({ secret, key, line, presence: b.presence, manual: b.manual, userName, match, happened: b.happened.get(key), seen });
    },
    /** Keep what this scan found in closed parts (call once the scan is done). */
    flush() {
      if (scans) scans.save();
    },
  };
}

/**
 * The reveal words found in the closed parts of one chat (Molfar.Vertep#537), on this device only (`.cache/`, no git,
 * backup or sync): per part and its rev, per secret entry (its fields and reveal words), the word each message gave
 * ("" = none). A part changes only with its rev, so a long chat's old messages are scanned once, not on every turn.
 */
const REVEAL_SCANS_DIR = ".cache/chat-scans/";
function revealScans(fsx, chatId) {
  const rel = REVEAL_SCANS_DIR + chatId + ".json";
  let data = null;
  let dirty = false;
  const load = () => {
    if (data) return data;
    try { data = JSON.parse(fsx.read(rel)); } catch {}
    if (!data || data.v !== 1 || !data.parts || typeof data.parts !== "object") data = { v: 1, parts: {} };
    return data;
  };
  return {
    forEntry(eff, reveal) {
      const { content: _c, ...rest } = eff || {};
      const sig = scanSig(JSON.stringify([rest, reveal]));
      return {
        get(o) {
          const p = load().parts[o.n];
          if (!p || p.rev !== o.rev || !p.sigs[sig]) return undefined;
          const w = p.sigs[sig][o.pos];
          return typeof w === "string" ? w : undefined;
        },
        put(o, word) {
          const d = load();
          let p = d.parts[o.n];
          if (!p || p.rev !== o.rev) p = d.parts[o.n] = { rev: o.rev, sigs: {} };
          (p.sigs[sig] || (p.sigs[sig] = {}))[o.pos] = word;
          dirty = true;
        },
      };
    },
    save() {
      if (!dirty) return;
      dirty = false;
      try { fsx.write(rel, JSON.stringify(data)); } catch { /* a cache: the next turn scans again */ }
    },
  };
}
/** A short stable name for a text (FNV-1a, 32 bits). */
function scanSig(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + "." + s.length.toString(36);
}

function activateWorldInfo(fsx, meta, dialogue, extraBookIds, budgetChars, opts) {
  const options = opts && typeof opts === "object" ? opts : {};
  const dryRun = options.dryRun === true;
  // vectorized entries: similarity activation against the scan embedding
  const scanVec = Array.isArray(options.scanVec) ? options.scanVec : null;
  const wiVecMap = scanVec ? loadWiVectors(fsx) : null;
  const cfg = options.config && typeof options.config === "object" ? options.config : {};
  let budget = budgetChars && budgetChars > 0 ? budgetChars : 8192;
  let books = [];
  const muted = new Set();
  // the books in this chat's scope, those switched off included (the prompt board lists them)
  let scope = null;
  if (Array.isArray(options.books)) {
    // the keyword test hands its books in (an unsaved edit included): no scope filter
    books = options.books.filter((b) => b && typeof b === "object");
  } else {
    // A book scans only when it is in THIS chat's scope — bound
    // to the chat, embedded in / linked to the character, or global (the app
    // resolves all three into meta.lorebookIds before each send). An empty
    // scope means NO world info, never "scan the whole library".
    const bound = new Set([...(meta.lorebookIds || []), ...(extraBookIds || []), ...worldBookOf(meta)]);
    // only the bound books are read: a library of a thousand books must not be parsed for every send
    books = readBoundBooks(fsx, bound);
    // the chat's world book names card entries of people who left the story for good (plugins/world `bookMutes`, #428): skipped here
    for (const b of books) {
      if (b && b.ownerChatId && b.ownerChatId === meta.id && Array.isArray(b.mutes)) for (const m of b.mutes) if (typeof m === "string") muted.add(m);
    }
    // a group can leave members' books out (opts.excludeBookIds); a global or persona book stays
    const extra = new Set(extraBookIds || []);
    const excluded = new Set(Array.isArray(opts && opts.excludeBookIds) ? opts.excludeBookIds : []);
    const offBookIds = new Set(Array.isArray(opts && opts.offBookIds) ? opts.offBookIds : []);
    books = books.filter((b) => bound.has(b.id || b.name) && !(excluded.has(b.id) && b.globalActive !== true && !extra.has(b.id)));
    scope = books.map((b) => ({ id: b.id || b.name, name: b.name || b.id }));
    books = books.filter((b) => !offBookIds.has(b.id || b.name));
  }
  // budget knobs live on the books: contextPercent rescales the caller's
  // budget (which is the 25% figure), budgetCap is an absolute ceiling —
  // bound books asking for more win, the cap always clamps
  for (const b of books) {
    const st = b.settings && typeof b.settings === "object" ? b.settings : {};
    if (typeof st.contextPercent === "number" && st.contextPercent > 0 && st.contextPercent <= 100) {
      budget = Math.max(budget, Math.round(budget * (st.contextPercent / 25)));
    }
    if (typeof st.budgetCap === "number" && st.budgetCap > 0) budget = Math.min(budget, st.budgetCap);
  }
  // effective scan settings: bound books merge (a book wanting a deeper window
  // gets it), the preset's worldInfo block wins when it sets a value
  const bookCfg = { scanDepth: 0, recursive: null, maxRecursion: 0, minActivations: 0, minActivationsDepthMax: 0 };
  for (const b of books) {
    const st = b.settings && typeof b.settings === "object" ? b.settings : {};
    if (typeof st.scanDepth === "number" && st.scanDepth > bookCfg.scanDepth) bookCfg.scanDepth = Math.floor(st.scanDepth);
    if (typeof st.minActivations === "number" && st.minActivations > bookCfg.minActivations) bookCfg.minActivations = Math.floor(st.minActivations);
    if (typeof st.minActivationsDepthMax === "number" && st.minActivationsDepthMax > bookCfg.minActivationsDepthMax) bookCfg.minActivationsDepthMax = Math.floor(st.minActivationsDepthMax);
    if (st.recursiveScan === true) bookCfg.recursive = true;
    if (st.recursiveScan === false && bookCfg.recursive === null) bookCfg.recursive = false;
    if (typeof st.maxRecursion === "number" && st.maxRecursion > bookCfg.maxRecursion) bookCfg.maxRecursion = Math.floor(st.maxRecursion);
    if (st.includeNames === true) bookCfg.includeNames = true;
    if (!bookCfg.strategy && typeof st.insertionStrategy === "string") bookCfg.strategy = st.insertionStrategy;
  }
  const scanDepth = typeof cfg.scanDepth === "number" && cfg.scanDepth > 0 ? Math.floor(cfg.scanDepth)
    : bookCfg.scanDepth > 0 ? bookCfg.scanDepth : 4;
  const recursionOn = cfg.recursion != null ? cfg.recursion !== false : bookCfg.recursive !== false;
  const maxPasses = typeof cfg.recursionDepth === "number" && cfg.recursionDepth > 0 ? Math.floor(cfg.recursionDepth)
    : bookCfg.maxRecursion > 0 ? bookCfg.maxRecursion : 3;
  // min activations (ST): too few entries fired -> scan deeper into the history
  const minActivations = typeof cfg.minActivations === "number" && cfg.minActivations > 0 ? Math.floor(cfg.minActivations) : bookCfg.minActivations;
  const minDepthMax = typeof cfg.minActivationsDepthMax === "number" && cfg.minActivationsDepthMax > 0 ? Math.floor(cfg.minActivationsDepthMax) : bookCfg.minActivationsDepthMax;
  // include names: the scan sees "Name: text", so a speaker's name can be a key
  const includeNames = typeof cfg.includeNames === "boolean" ? cfg.includeNames : bookCfg.includeNames === true;
  // insertion strategy: whose entries come first (and claim the budget first)
  const strategy = ["evenly", "character_first", "global_first"].includes(cfg.insertionStrategy) ? cfg.insertionStrategy
    : ["character_first", "global_first"].includes(bookCfg.strategy) ? bookCfg.strategy : "evenly";
  const charBooks = new Set(Array.isArray(options.characterBookIds) ? options.characterBookIds : []);
  // filters: who speaks (id, name, card tags) and the generation type; absent = not filtered
  const speaker = options.speaker && typeof options.speaker === "object" ? options.speaker : null;
  const speakerKeys = speaker ? new Set([speaker.id, speaker.name].filter(Boolean).map((x) => String(x).toLowerCase())) : null;
  const speakerTags = speaker ? new Set((Array.isArray(speaker.tags) ? speaker.tags : []).map((x) => String(x).toLowerCase())) : null;
  const genTypes = Array.isArray(options.genTypes) && options.genTypes.length ? options.genTypes : null;
  const filterOut = (entry) => {
    const trig = Array.isArray(entry.triggerFilters) ? entry.triggerFilters.filter((x) => typeof x === "string" && x) : [];
    if (trig.length && genTypes && !genTypes.some((g) => trig.includes(g))) return { reason: "trigger", detail: trig.join(", ") };
    const names = Array.isArray(entry.characterFilter) ? entry.characterFilter.filter(Boolean).map((x) => String(x).toLowerCase()) : [];
    const tags = Array.isArray(entry.tagFilter) ? entry.tagFilter.filter(Boolean).map((x) => String(x).toLowerCase()) : [];
    if ((names.length || tags.length) && speakerKeys) {
      const hit = names.some((x) => speakerKeys.has(x)) || tags.some((t) => speakerTags.has(t));
      if (entry.characterFilterExclude === true ? hit : !hit) return { reason: "character", detail: entry.characterFilterExclude === true ? "excluded" : "not listed" };
    }
    const where = wiSceneFilter(entry);
    return where ? wiSceneStop(where, options.scene && typeof options.scene.get === "function" ? options.scene.get() : null) : null;
  };

  // flattened, order-sorted entries with stable per-book ids
  const items = [];
  for (const book of books) {
    const entries = (book.entries || []).slice().sort((a, b) => ((a.order ?? 100) - (b.order ?? 100)));
    const bs = book.settings && typeof book.settings === "object" ? book.settings : {};
    entries.forEach((entry, i) => {
      if (entry.enabled === false) return;
      const id = (book.id || book.name) + "#" + (entry.uid ?? i);
      if (muted.has(id)) return;
      // a secret entry (#416): what this reply gets of it, decided once per scan
      const sec = secretOf(entry);
      let secretV = null;
      if (sec) {
        const lore = options.lore && typeof options.lore.knowersOf === "function" ? options.lore : null;
        const knowers = lore ? lore.knowersOf(id, sec, entry) : sec.knownBy.map((name) => ({ name, how: "start" }));
        secretV = { ...secretView(entry.content, sec, knowers, lore ? lore.voice : null), knowers };
      }
      items.push({
        entry, book: book.name || book.id || "", bookId: book.id || book.name, bookSettings: bs, vec: book.vectorized, id, secretV,
        fmt: typeof book.formatTemplate === "string" ? book.formatTemplate : "",
        rank: strategy === "character_first" ? (charBooks.has(book.id) ? 0 : 1) : strategy === "global_first" ? (book.globalActive === true ? 0 : 1) : 0,
        groupScoring: typeof entry.groupScoringOverride === "boolean" ? entry.groupScoringOverride : bs.groupScoring === true,
      });
    });
  }
  const entryById = new Map(items.map((x) => [x.id, x.entry]));
  const vecHits = scanVec && wiVecMap ? wiVectorHits(items, wiVecMap, scanVec, typeof options.scanModel === "string" ? options.scanModel : "") : new Map();

  // timed effects tick in MESSAGES: sticky keeps a fired entry in for N
  // messages, cooldown locks it out for N after it fired (after its sticky ends,
  // when it has one), delay holds an entry back until the chat has N messages.
  // A cooldown armed by a firing (`fired`) starts with the NEXT message: a swipe
  // or a regenerate of the same reply, or a chat cut back to it, fires the entry
  // again (Molfar.Vertep#641). State lives on chat meta;
  // dry runs (peek, the status viewer) read it but never consume it.
  const tick = typeof options.tick === "number" ? options.tick : dialogue.length;
  const timed = meta.wiTimed && typeof meta.wiTimed === "object" ? meta.wiTimed : {};
  let nextTimed = null;
  // the same reply made again: its cooldown keeps the start it had (a swipe counts one message fewer than the send)
  const again = {};
  if (!dryRun) {
    nextTimed = {
      sticky: { ...timed.sticky },
      cooldown: { ...timed.cooldown },
    };
    for (const [id, r] of Object.entries(nextTimed.sticky)) {
      if (tick >= r.end) {
        delete nextTimed.sticky[id];
        const e = entryById.get(id);
        if (e && typeof e.cooldown === "number" && e.cooldown > 0) nextTimed.cooldown[id] = { start: tick, end: tick + e.cooldown };
      }
    }
    for (const [id, r] of Object.entries(nextTimed.cooldown)) {
      if (r.fired && tick <= r.start && r.start - tick <= 1) again[id] = r;
      if (tick >= r.end || (r.fired && tick <= r.start)) delete nextTimed.cooldown[id];
    }
  }
  // expiry + cascade apply to THIS evaluation: a sticky that just ended is
  // already gone, and the cooldown it armed already suppresses
  const live = nextTimed ?? timed;
  const stickyLive = (id) => {
    const r = (live.sticky || {})[id];
    return r && tick < r.end ? r : null;
  };
  const cooldownLive = (id) => {
    const r = (live.cooldown || {})[id];
    return r && tick < r.end && !(r.fired && tick <= r.start) ? r : null;
  };

  // activation passes: recursion re-scans with the content of everything that
  // fired appended to the base window, so entries can trigger entries
  const activated = [];
  const seen = new Set();
  // entries that would have fired but did not, with the reason (the "why"
  // viewer and the keyword test); an entry that fires later leaves this map
  const blocked = new Map();
  const rolledOut = new Set(); // lost the probability roll: one roll per activation
  const windowOf = (n) => {
    const raw = dialogue.slice(-n).map((m) => (includeNames && m.name ? m.name + ": " : "") + m.text).join("\n");
    return wiScan(raw.toLowerCase(), raw);
  };
  // an entry's own scan depth: one window per depth, shared by every entry that asks for it (it was joined again per entry)
  const ownWindows = new Map();
  const ownWindow = (n) => {
    let w = ownWindows.get(n);
    if (!w) {
      w = windowOf(n);
      ownWindows.set(n, w);
    }
    return w;
  };
  // entries with matchSources key off the card fields too: per-entry flags
  // pick which sources (speaker description / personality / scenario, the
  // persona description) join that entry's own scan
  const srcIn = options.sources && typeof options.sources === "object" ? options.sources : {};
  const mkSrc = (t) => (t && String(t).trim() ? { raw: String(t), low: String(t).toLowerCase() } : null);
  const sourceTexts = {
    description: mkSrc(srcIn.description),
    personality: mkSrc(srcIn.personality),
    scenario: mkSrc(srcIn.scenario),
    persona: mkSrc(srcIn.persona),
  };
  // keys of one entry against the current window: book-level case
  // sensitivity, whole words and word forms, the per-entry scan-depth
  // override (a deeper personal window sees messages the book default misses)
  // and its matchSources
  const matchEntry = (item, win, firstPass, viaVector) => {
    const { entry, bookSettings } = item;
    const eff = { ...entry };
    if (bookSettings.caseSensitive === true) eff.caseSensitive = true;
    if (bookSettings.wholeWords === false) eff.matchWholeWords = eff.wholeWordsOverride == null ? false : eff.wholeWordsOverride;
    eff.wordForms = typeof entry.wordFormsOverride === "boolean" ? entry.wordFormsOverride : bookSettings.wordForms !== false;
    let sc = win;
    const own = typeof entry.scanDepthOverride === "number" && entry.scanDepthOverride > 0 ? Math.floor(entry.scanDepthOverride) : null;
    if (own != null && own !== depthNow && firstPass) sc = ownWindow(own);
    const ms = entry.matchSources && typeof entry.matchSources === "object" ? entry.matchSources : null;
    if (ms) {
      const picked = ["description", "personality", "scenario", "persona"].filter((srcKey) => ms[srcKey] === true && sourceTexts[srcKey]);
      if (picked.length) {
        // the window with these sources appended, made once per window and set of sources
        const tag = picked.join("|");
        if (!sc.src) sc.src = new Map();
        const memo = sc.src;
        let withSrc = memo.get(tag);
        if (!withSrc) {
          withSrc = wiScan(sc.low + "\n" + picked.map((k) => sourceTexts[k].low).join("\n"), sc.raw + "\n" + picked.map((k) => sourceTexts[k].raw).join("\n"));
          memo.set(tag, withSrc);
        }
        sc = withSrc;
      }
    }
    return wiEntryMatch(eff, sc.low, sc.raw, item.groupScoring && !!entry.group, viaVector === true, sc);
  };
  // "Stays on" (`latch`): once an entry's keys hit in an earlier window of this chat, it stays in for the rest of it.
  // Worked out from the chat on every scan, never stored: a swipe or an edit that removes the message that set it off
  // ends it too, and a new chat starts from nothing. The windows replayed are the ones the entry's own scan depth
  // would have seen at each earlier message, and the newest window is left to the ordinary key path.
  const latchMemo = new Map();
  const windowEnding = (end, n) => {
    const raw = dialogue.slice(Math.max(0, end - n), end).map((m) => (includeNames && m.name ? m.name + ": " : "") + m.text).join("\n");
    return wiScan(raw.toLowerCase(), raw);
  };
  const latchOf = (item) => {
    const { entry, id } = item;
    if (entry.latch !== true || isConstantEntry(entry)) return null;
    if (latchMemo.has(id)) return latchMemo.get(id);
    const n = typeof entry.scanDepthOverride === "number" && entry.scanDepthOverride > 0 ? Math.floor(entry.scanDepthOverride) : scanDepth;
    let found = null;
    // every window that ended before the newest message, oldest first; the first hit is the moment it set in
    for (let end = 1; end < dialogue.length && !found; end++) {
      const m = matchEntry(item, windowEnding(end, n), false);
      if (m && !m.fail) found = { since: end - 1, key: m.key };
    }
    latchMemo.set(id, found);
    return found;
  };
  const stayLive = (id) => stickyLive(id) || latchMemo.get(id) || null;
  const block = (item, reason, extra) => blocked.set(item.id, { item, reason, ...extra });
  // what an entry puts into the prompt and into recursion: a secret one its view for this speaker (#416)
  const contentOf = (x) => (x.secretV ? x.secretV.text : String(x.entry.content || ""));

  let depthNow = scanDepth;
  let passBase = 0; // pass numbers keep counting across min-activations rounds
  wiIndexCache = new Map();
  try {
    for (;;) {
      const base = windowOf(depthNow);
      // a deeper round still sees what earlier rounds pulled in by recursion
      const carried = activated.filter((x) => x.entry.preventFurtherRecursion !== true).map(contentOf);
      let win = carried.length ? wiScan(base.low + "\n" + carried.join("\n").toLowerCase(), base.raw + "\n" + carried.join("\n")) : base;
      for (let pass = 0; ; pass++) {
        let newly = [];
        const firstPass = pass === 0;
        for (const item of items) {
          const { entry, id } = item;
          if (seen.has(id) || rolledOut.has(id)) continue;
          const constant = isConstantEntry(entry);
          // a secret the speaker does not know and that has no cover stays out, with its reason (#416)
          const filtered = filterOut(entry) || (item.secretV && item.secretV.mode === "hidden" ? { reason: "secret", detail: item.secretV.knowers.map((k) => k.name).join(", ") } : null);
          const lt = !stickyLive(id) && entry.latch === true && !filtered ? latchOf(item) : null;
          const st = stickyLive(id) || (lt ? { latch: true, since: lt.since, key: lt.key } : null);
          // held back: say why only for entries whose keys would hit now
          const wouldHit = () => constant || (() => { const m = matchEntry(item, win, firstPass); return m && !m.fail ? m : null; })();
          if (filtered) {
            if (!blocked.has(id) && wouldHit()) block(item, filtered.reason, { detail: filtered.detail });
            continue;
          }
          if (typeof entry.delay === "number" && entry.delay > 0 && tick < entry.delay) {
            if (!blocked.has(id) && wouldHit()) block(item, "delay", { detail: entry.delay });
            continue;
          }
          const cd = cooldownLive(id);
          if (cd && !st) {
            if (!blocked.has(id) && wouldHit()) block(item, "cooldown", { detail: cd.end });
            continue;
          }
          const delayLevel = typeof entry.delayUntilRecursion === "number" ? entry.delayUntilRecursion
            : entry.delayUntilRecursion === true ? 1 : 0;
          if (delayLevel > pass && !st) {
            if (!blocked.has(id) && wouldHit()) block(item, "recursion_delay", { detail: delayLevel });
            continue;
          }
          if (pass > 0 && entry.nonRecursable === true && !st) {
            if (!blocked.has(id) && wouldHit()) block(item, "non_recursable");
            continue;
          }
          // vectorized entries activate on embedding similarity OR their keys
          const vecScore = vecHits.has(id) ? vecHits.get(id) : null;
          let why;
          let score = 0;
          if (st) why = st.latch ? { via: "latch", since: st.since, key: st.key } : { via: "sticky" };
          else if (constant) why = { via: "constant" };
          else if (vecScore != null) {
            // a vector lets the entry past its primary keys only: the secondary keys still decide
            const sec = wiKeyBlocks(entry).length ? matchEntry(item, win, firstPass, true) : null;
            if (sec && sec.fail) { block(item, "secondary", { key: "", secondary: sec.secondary, detail: sec.logic, ...(sec.block > 1 ? { block: sec.block } : {}), via: "vector", score: vecScore }); continue; }
            why = { via: "vector", score: vecScore, ...(sec && sec.secondary.length ? { secondary: sec.secondary } : {}) };
          }
          else {
            const m = matchEntry(item, win, firstPass);
            if (!m) continue;
            if (m.fail) { block(item, "secondary", { key: m.key, secondary: m.secondary, detail: m.logic, ...(m.block > 1 ? { block: m.block } : {}) }); continue; }
            why = { via: "key", key: m.key, ...(m.secondary.length ? { secondary: m.secondary } : {}) };
            score = m.score || 0;
          }
          // probability: rolled once; dry runs (status, keyword test) never roll and say the chance
          const prob = typeof entry.probability === "number" && entry.probability < 100 ? Math.max(0, entry.probability) : null;
          if (prob != null && !st) {
            if (!dryRun && Math.random() * 100 >= prob) {
              rolledOut.add(id);
              block(item, "probability", { detail: prob });
              continue;
            }
            why.probability = prob;
          }
          seen.add(id);
          blocked.delete(id);
          newly.push({ ...item, score, sticky: !!st && !st.latch, why: { ...why, pass: passBase + pass, depth: depthNow } });
        }
        const lost = [];
        newly = wiFilterInclusionGroups(newly, stayLive, lost);
        for (const l of lost) block(l.item, "group", { detail: l.group, winner: wiTitle(l.winner.entry) });
        activated.push(...newly);
        if (!recursionOn || pass + 1 >= maxPasses) { passBase += pass + 1; break; }
        const added = newly
          .filter((x) => x.entry.preventFurtherRecursion !== true)
          .map(contentOf);
        if (!added.length) { passBase += pass + 1; break; }
        win = wiScan(win.low + "\n" + added.join("\n").toLowerCase(), win.raw + "\n" + added.join("\n"));
      }
      if (!(minActivations > 0) || activated.length >= minActivations) break;
      const limit = Math.min(dialogue.length, minDepthMax > 0 ? minDepthMax : dialogue.length);
      if (depthNow >= limit) break;
      // at most ~50 deeper rounds however long the chat is
      depthNow = Math.min(limit, depthNow + Math.max(1, Math.ceil((limit - scanDepth) / 50)));
    }
  } finally {
    wiIndexCache = null;
  }
  // sticky arms on every real activation, cooldown on one of an entry with no sticky
  if (nextTimed) {
    for (const { entry, id } of activated) {
      if (typeof entry.sticky === "number" && entry.sticky > 0 && !nextTimed.sticky[id]) {
        nextTimed.sticky[id] = { start: tick, end: tick + entry.sticky };
      } else if (!(entry.sticky > 0) && entry.latch !== true && typeof entry.cooldown === "number" && entry.cooldown > 0) {
        const start = again[id] ? again[id].start : tick;
        nextTimed.cooldown[id] = { start, end: start + entry.cooldown, fired: true };
      }
    }
    meta.wiTimed = nextTimed;
  }

  // trace/skipped/blocked feed the app's "active entries" viewer — what
  // fired, what the budget cut and what was held back, with the reasons
  const out = {
    before: [], after: [], depth: [], emBefore: [], emAfter: [], anTop: [], anBottom: [],
    trace: [], skipped: [], blocked: [], placed: [], unmatched: [], used: 0, budgetChars: budget, scanDepth: depthNow,
    scope: scope || books.map((b) => ({ id: b.id || b.name, name: b.name || b.id })),
  };
  const textOf = (x) => wiFormat(x.fmt, contentOf(x).trim());
  // The budget is claimed in order-DESCENDING priority (higher
  // order wins, constants NOT exempt); ignoreBudget entries are always
  // included and their content still consumes budget for later entries.
  // An entry that does not fit is skipped and costs nothing: a shorter one
  // after it may still fill the room it left (#397; it used to stop at the first overflow).
  const byPriority = activated.slice().sort((x, y) => (x.rank - y.rank) || ((y.entry.order ?? 100) - (x.entry.order ?? 100)));
  const admitted = new Set();
  let used = 0;
  for (const x of byPriority) {
    const c = textOf(x);
    if (!c) continue;
    if (x.entry.ignoreBudget === true || used + c.length <= budget) { used += c.length; admitted.add(x); }
  }
  out.used = Math.min(used, budget);
  // prompt emission: ascending order (the WI block runs order 1 -> 999, top to
  // bottom), after the insertion strategy's book rank
  const byOrder = activated.slice().sort((x, y) => (x.rank - y.rank) || ((x.entry.order ?? 100) - (y.entry.order ?? 100)));
  for (const x of byOrder) {
    const { entry, book, sticky, why, group } = x;
    const c = textOf(x);
    if (!c) continue;
    const position = WI_POSITIONS[entry.position] ? entry.position : "before_char";
    const rec = {
      book, bookId: x.bookId, uid: entry.uid ?? null,
      title: wiTitle(entry),
      chars: c.length, constant: isConstantEntry(entry), position,
      ...(sticky ? { sticky: true } : {}),
      ...why,
      ...(group ? { group } : {}),
      ...(x.secretV ? { secret: x.secretV.mode, knowers: x.secretV.knowers.slice(0, 8).map((k) => k.name) } : {}),
    };
    if (!admitted.has(x)) { out.skipped.push({ ...rec, reason: "budget" }); continue; }
    out.trace.push(rec);
    const whyText = (() => {
      if (!why) return "";
      if (why.via === "sticky") return "sticky";
      if (why.via === "latch") return "stays on (since message " + (why.since + 1) + ")";
      if (why.via === "constant") return "constant";
      if (why.via === "vector") return "vector (score: " + (why.score != null ? why.score : "") + ")";
      if (why.via === "key") return "key: " + why.key + (why.secondary && why.secondary.length ? "; secondary: " + why.secondary.join(", ") : "");
      return why.via || "";
    })();
    const outKey = position === "at_depth" ? "depth" : WI_POSITIONS[position];
    out.placed.push({ text: c, book, bookId: x.bookId, entry: wiTitle(entry), position: outKey, why: whyText });
    if (position === "at_depth") out.depth.push({ depth: Math.max(0, Math.floor(entry.depth ?? 4)), role: entry.role === "assistant" ? "assistant" : entry.role === "user" ? "user" : "system", content: c });
    else out[WI_POSITIONS[position]].push(c);
  }
  for (const b of blocked.values()) {
    const { item, ...rest } = b;
    out.blocked.push({ book: item.book, bookId: item.bookId, uid: item.entry.uid ?? null, title: wiTitle(item.entry), ...rest });
  }
  // enabled entries whose keys did not hit, counted per book (listing each would flood a big book)
  const fired = new Set(activated.map((x) => x.id));
  const quiet = new Map();
  for (const x of items) if (!fired.has(x.id) && !blocked.has(x.id)) quiet.set(x.book, (quiet.get(x.book) || 0) + 1);
  out.unmatched = [...quiet].map(([book, n]) => ({ book, n }));
  out.depth.sort((a, b) => a.depth - b.depth);
  return out;
}
/** The prompt peek's copy of the engine's locator (src/prompt-sources.ts): each part's text found in
 *  the request, in order from where the previous one ended, then (12+ chars) anywhere unclaimed, then
 *  a short text that is a whole message. msg -1 = the system prompt. */
export function locateSources(sources, systemPrompt, messages) {
  const texts = [String(systemPrompt || "")].concat((messages || []).map((m) => (typeof m.content === "string" ? m.content : "")));
  const claimed = texts.map(() => []);
  const free = (t, s, e) => claimed[t].every(([a, b]) => e <= a || s >= b);
  const findFrom = (needle, t0, off0) => {
    for (let t = t0; t < texts.length; t++) {
      let at = texts[t].indexOf(needle, t === t0 ? off0 : 0);
      while (at >= 0) {
        if (free(t, at, at + needle.length)) return [t, at];
        at = texts[t].indexOf(needle, at + 1);
      }
    }
    return null;
  };
  const spans = [];
  const located = [];
  let cur = [0, 0];
  ((sources && sources.parts) || []).forEach((p, i) => {
    const text = String(p.text || "");
    let hit = text ? findFrom(text, cur[0], cur[1]) : null;
    if (!hit && text.length >= 12) hit = findFrom(text, 0, 0);
    if (!hit && text) {
      const t = texts.findIndex((x, k) => x.trim() === text && free(k, x.indexOf(text), x.indexOf(text) + text.length));
      if (t >= 0) hit = [t, texts[t].indexOf(text)];
    }
    located.push(!!hit);
    if (!hit) return;
    claimed[hit[0]].push([hit[1], hit[1] + text.length]);
    spans.push({ msg: hit[0] - 1, start: hit[1], end: hit[1] + text.length, part: i });
    cur = [hit[0], hit[1] + text.length];
  });
  spans.sort((x, y) => x.msg - y.msg || x.start - y.start);
  return { spans, located };
}

function wiTitle(entry) {
  return entry.title || entry.comment || (entry.keys || []).join(", ") || "untitled";
}
// where an entry's position puts it in activateWorldInfo's result
// (before/after_examples are the editor's other names for before/after_em)
const WI_POSITIONS = {
  before_char: "before", after_char: "after", at_depth: "depth",
  before_em: "emBefore", before_examples: "emBefore", after_em: "emAfter", after_examples: "emAfter",
  before_an: "anTop", after_an: "anBottom",
};
/** The book's format template around an entry: {{original}} (or ST's {0}) marks the content. */
function wiFormat(fmt, c) {
  if (!c || typeof fmt !== "string" || !fmt.trim()) return c;
  if (fmt.includes("{{original}}")) return fmt.split("{{original}}").join(c);
  if (fmt.includes("{0}")) return fmt.split("{0}").join(c);
  return fmt + "\n" + c;
}

// ---------- chat file helpers ----------
/** The studio keys the app writes in full on every whole-card save (characterToCard in src/lib/engine.ts). */
const APP_STUDIO_KEYS = [
  "avatar", "altAvatars", "depthPrompt", "scenarioPlace", "favorite", "folderId", "createdAt", "lastChatAt", "embeddedLorebookId",
  "linkedLorebookIds", "colors", "stats", "descVariants", "personalityVariants", "scenarioVariants", "versions",
  "voiceProvider", "voiceId", "gallery", "expressions", "defaultExpression", "outfit", "wardrobe", "characterRegexIds", "css",
];
// ---------- character summaries (the start-up list) ----------
/** Studio keys a summary keeps: small, and read by lists, filters and the chat list. The rest
 *  (texts, variants, versions, sprites, gallery, css, alternate portraits) comes with the full card. */
const SUMMARY_STUDIO_KEYS = [
  "favorite", "folderId", "createdAt", "lastChatAt", "embeddedLorebookId", "linkedLorebookIds", "colors", "stats",
  "defaultExpression", "characterRegexIds", "voiceProvider", "voiceId",
];
// long enough to search a description by what it says, not only by its first lines
const SUMMARY_BLURB = 1000;
/** A card cut down to what the character lists need, in the card's own shape so the client reads
 *  it with the same converter. `stub` marks it: never written back over a card. A portrait kept as
 *  a data URL inside the card is left out (`avatarLazy`); the client fetches those afterwards. */
function cardSummary(card, id) {
  const st = card.studio && typeof card.studio === "object" ? card.studio : {};
  const studio = {};
  for (const k of SUMMARY_STUDIO_KEYS) if (st[k] !== undefined) studio[k] = st[k];
  const avatar = typeof card.avatar === "string" && card.avatar ? card.avatar : typeof st.avatar === "string" ? st.avatar : "";
  const desc = typeof card.description === "string" ? card.description : "";
  const text = (v) => (typeof v === "string" ? v : "");
  return {
    id, stub: true, name: text(card.name) || id, spec: card.spec || "chara_card_v2",
    ...(typeof card.creator === "string" && card.creator ? { creator: card.creator } : {}),
    // card v3: the chat may show it in place of the name (a group's members come as summaries)
    ...(typeof card.nickname === "string" && card.nickname.trim() ? { nickname: card.nickname } : {}),
    ...(typeof card.character_version === "string" && card.character_version ? { character_version: card.character_version } : {}),
    tags: Array.isArray(card.tags) ? card.tags.map(String) : [],
    // the card's kind is a badge on the list
    ...(card.extensions && typeof card.extensions === "object" && typeof card.extensions.molfar_card_type === "string"
      ? { extensions: { molfar_card_type: card.extensions.molfar_card_type } } : {}),
    ...(avatar && !avatar.startsWith("data:") ? { avatar } : {}),
    ...(avatar.startsWith("data:") ? { avatarLazy: true } : {}),
    studio,
    // how many sprites the card has: the list shows an icon, the sprites themselves come with the full card
    spriteCount: Array.isArray(st.expressions) ? st.expressions.filter((e) => e && typeof e === "object" && e.url).length : 0,
    blurb: desc.length > SUMMARY_BLURB ? desc.slice(0, SUMMARY_BLURB) : desc,
    tokens: estimateTokens(desc + text(card.personality) + text(card.scenario) + text(card.first_mes) + text(card.mes_example)),
  };
}
/** The index of summaries lives in the local cache (not in git, backups or sync: every device builds
 *  its own), split in shards so no file nears the 4 MB write limit. An entry is trusted only while
 *  its card's size and change time match, so an edit by anyone (the app, Molfar, a sync pull, a git
 *  undo) is picked up on the next read. */
const INDEX_DIR = ".cache/characters-index";
const INDEX_SHARDS = 16;
const shardOf = (id) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % INDEX_SHARDS;
};
/** Summaries of the files of one folder, from a size+mtime index in the local cache. `spec`: `ids`, `rel(id)` (the
 *  file), `indexDir`, `summarize(parsed, id)`. Files not yet in the index are read until `budgetMs` runs out, one
 *  at a time (never all in memory); `pending` counts the ones left, and the next call goes on from the index.
 *  Needs `fs.stat`. */
function indexedSummaries(fsx, spec, budgetMs) {
  const started = Date.now();
  const readJson = (rel, fb) => { try { return JSON.parse(fsx.read(rel)); } catch { return fb; } };
  const { ids, rel, indexDir, summarize } = spec;
  // a summary that gained a field invalidates the old index of that folder only
  const version = spec.version || 2;
  const shards = [];
  for (let i = 0; i < INDEX_SHARDS; i++) {
    const s = readJson(indexDir + "/" + i + ".json", null);
    shards.push({ entries: s && s.v === version && s.entries && typeof s.entries === "object" ? s.entries : {}, next: {}, dirty: false });
  }
  // all in one call: one call per file cost ~3 ms, seconds for a big library
  const rels = ids.map(rel);
  let stats = null;
  try { stats = fsx.stat(rels); } catch { /* a link that leads out: path by path below */ }
  if (!Array.isArray(stats)) {
    stats = rels.map((r) => { try { return fsx.stat(r); } catch { return null; } });
  }
  const out = [];
  let pending = 0;
  for (let n = 0; n < ids.length; n++) {
    const cid = ids[n];
    const st = stats[n];
    if (!st || st.dir) continue;
    const shard = shards[shardOf(cid)];
    const e = shard.entries[cid];
    if (e && e.size === st.size && e.mtimeMs === st.mtimeMs && e.summary) {
      shard.next[cid] = e;
      out.push(e.summary);
      continue;
    }
    const rev = st.size + ":" + st.mtimeMs;
    if (Date.now() - started > budgetMs) { pending++; continue; }
    const parsed = readJson(rel(cid), null);
    if (!parsed) continue;
    // rev: the client reloads a whole file it holds only when this moved
    const summary = { ...summarize(parsed, cid), rev };
    shard.next[cid] = { size: st.size, mtimeMs: st.mtimeMs, summary };
    shard.dirty = true;
    out.push(summary);
  }
  shards.forEach((s, i) => {
    // a file that is gone leaves its shard too
    if (!s.dirty && Object.keys(s.entries).length === Object.keys(s.next).length) return;
    try { fsx.write(indexDir + "/" + i + ".json", JSON.stringify({ v: version, entries: s.next })); } catch { /* the index is only a cache */ }
  });
  return { items: out, pending };
}
/** Summaries of every character. On an engine without `fs.stat` there is no index: every card is read
 *  each time (still one at a time). */
function characterSummaries(fsx, budgetMs) {
  const readJson = (rel, fb) => { try { return JSON.parse(fsx.read(rel)); } catch { return fb; } };
  let ids = [];
  try { ids = fsx.list("characters"); } catch {}
  ids = ids.filter((cid) => !cid.startsWith("_")); // _-prefixed = AI-only template
  if (typeof fsx.stat !== "function") {
    const out = [];
    for (const cid of ids) {
      const card = readJson("characters/" + cid + "/card.json", null);
      if (card) out.push(cardSummary(card, cid));
    }
    return { characters: out, pending: 0 };
  }
  const r = indexedSummaries(fsx, { ids, rel: (cid) => "characters/" + cid + "/card.json", indexDir: INDEX_DIR, summarize: cardSummary, version: 3 }, budgetMs);
  return { characters: r.items, pending: r.pending };
}

// ---------- lorebook summaries (the start-up list) ----------
/** A book cut down to what the lists, the scope and the character pages need: no entries. A SillyTavern library
 *  comes over with a book per character, and every book whole (~100 KB each) ran /bootstrap out of memory at
 *  ~1,000 characters. `stub` marks it: the app loads the whole book (`GET /lorebooks/:id`) when it is opened,
 *  and a stub is never written back over a book. */
function bookSummary(book, id) {
  const entries = Array.isArray(book.entries) ? book.entries : [];
  let chars = 0;
  for (const e of entries) if (e && typeof e.content === "string") chars += e.content.length;
  return {
    id: typeof book.id === "string" && book.id ? book.id : id, stub: true,
    name: typeof book.name === "string" && book.name ? book.name : id,
    folderId: typeof book.folderId === "string" ? book.folderId : null,
    globalActive: book.globalActive === true,
    isEmbedded: book.isEmbedded === true,
    linkedCharacterIds: Array.isArray(book.linkedCharacterIds) ? book.linkedCharacterIds.filter((x) => typeof x === "string") : [],
    ...(typeof book.ownerChatId === "string" && book.ownerChatId ? { ownerChatId: book.ownerChatId } : {}),
    ...(book.settings && typeof book.settings === "object" ? { settings: book.settings } : {}),
    ...(book.vectorized && typeof book.vectorized === "object" ? { vectorized: book.vectorized } : {}),
    formatTemplate: typeof book.formatTemplate === "string" ? book.formatTemplate.slice(0, 2000) : "",
    entryCount: entries.length,
    tokens: Math.ceil(chars / 4),
  };
}
const BOOK_INDEX_DIR = ".cache/lorebooks-index";
/** Summaries of every book (the files of `lorebooks/`; a `_` prefix = AI-only template, a `.` prefix = the app's own cache, `.vectors.json`), through the same index
 *  and budget as the characters. Without `fs.stat` every book is read, one at a time, on each call. */
function bookSummaries(fsx, budgetMs) {
  let files = [];
  try { files = fsx.list("lorebooks"); } catch {}
  const ids = files.filter((f) => f.endsWith(".json") && !f.startsWith("_") && !f.startsWith(".")).map((f) => f.slice(0, -5));
  if (typeof fsx.stat !== "function") {
    const out = [];
    for (const id of ids) { try { out.push(bookSummary(JSON.parse(fsx.read("lorebooks/" + id + ".json")), id)); } catch {} }
    return { books: out, pending: 0 };
  }
  const r = indexedSummaries(fsx, { ids, rel: (id) => "lorebooks/" + id + ".json", indexDir: BOOK_INDEX_DIR, summarize: bookSummary }, budgetMs);
  return { books: r.items, pending: r.pending };
}
/** The books named in `bound` (by id, else by name), whole. A book's file is named after its id, so each is read by
 *  its path; only when a name is left over does it go through the other files, one at a time, keeping the matches
 *  (never the whole library in memory: 1,300 books of 100 KB ran every send out of memory). */
function readBoundBooks(fsx, bound) {
  const out = [];
  const found = new Set();
  const keep = (book) => {
    const key = (book && (book.id || book.name)) || "";
    if (!key || found.has(key) || !bound.has(key)) return;
    found.add(key);
    out.push(book);
  };
  for (const id of bound) {
    if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(id)) continue;
    try { keep(JSON.parse(fsx.read("lorebooks/" + id + ".json"))); } catch { /* no file of that name */ }
  }
  if ([...bound].every((k) => found.has(k))) return out;
  let files = [];
  try { files = fsx.list("lorebooks").filter((f) => f.endsWith(".json") && !f.startsWith(".")); } catch { return out; }
  for (const f of files) {
    if (found.has(f.slice(0, -5))) continue;
    try { keep(JSON.parse(fsx.read("lorebooks/" + f))); } catch { /* unreadable */ }
  }
  return out;
}

/** The chat's meta and its messages (all parts and the tail, chat-store.js), or null when it has no meta. A line that does
 *  not parse is left out (it used to empty the whole chat for the route that read it). */
function loadChat(fsx, id) {
  return chatRead(fsx, id);
}
/** Messages [from, to) of a chat for the page: where they start, how many the chat has, and the usage totals of the
 *  ones before them (only those messages and an index of the older ones are read, chat-store.js). */
function chatPage(msgs, from, to) {
  // whether the player has written: roles are in the index, so this reads no old part
  return { messages: msgs.slice(from, to), firstIndex: from, total: msgs.length, hasUser: msgs.some((m) => m && m.role === "user"), ...(from > 0 ? { older: chatUseBefore(msgs, from) } : {}) };
}
/** A page size from a query value: a whole number from 0 up, `fallback` when there is none. */
function pageLimit(v, fallback) {
  const n = Math.floor(Number(v));
  return v === undefined || v === null || v === "" || !Number.isFinite(n) ? fallback : Math.max(0, Math.min(n, 100000));
}
// the old Memory's keys; they go once Litopys holds the chat (its sweep took the vault in)
const OLD_MEMORY_KEYS = ["summary", "memoryCutoffMessageId", "compactions", "memoryExtractedAt"];
/** Writes only the files whose text changed: the tail on a send, a part when a message in it changed, and the meta. */
function saveChat(fsx, id, meta, msgs) {
  meta.updatedAt = Date.now();
  if (OLD_MEMORY_KEYS.some((k) => k in meta) && litopysHolds(fsx, id)) for (const k of OLD_MEMORY_KEYS) delete meta[k];
  chatSave(fsx, id, meta, msgs);
}

// ---------- prompt assembly ----------
// injection depth: a finite number rounds down to a non-negative depth, and
// 0 is a real depth ("after the newest turn"), not a missing value
const injDepth = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
};
const MARKER_ORDER_FALLBACK = ["main", "worldInfoBefore", "charDescription", "charPersonality", "scenario", "personaDescription", "worldInfoAfter", "dialogueExamples", "chatHistory", "postHistory"];

/** The slot an entry fills. An imported SillyTavern preset names its post-history entry `jailbreak`. */
const slotOf = (p) => (p.identifier === "jailbreak" ? "postHistory" : p.identifier);

function orderedPrompts(preset) {
  const prompts = Array.isArray(preset && preset.prompts) ? preset.prompts : [];
  const byId = new Map();
  for (const p of prompts) if (p && p.identifier) byId.set(p.identifier, p);
  let order = null;
  if (preset && Array.isArray(preset.prompt_order)) {
    // Only a NON-EMPTY order is authoritative — legacy/corrupt files carry
    // empty entries and must fall through to the prompts list. Files from
    // other UIs pack several layouts into one file; the chat-completion
    // arrangement lives under character id 100001, so prefer it over any
    // other list (100000 is a different layout, not the author's active one).
    const po = preset.prompt_order.find((o) => o && o.character_id === 100001 && Array.isArray(o.order) && o.order.length)
      || preset.prompt_order.find((o) => o && o.character_id === 100000 && Array.isArray(o.order) && o.order.length)
      || preset.prompt_order.find((o) => o && Array.isArray(o.order) && o.order.length);
    if (po) order = po.order;
  }
  if (order) {
    return order.map((o) => ({ p: byId.get(o.identifier), enabled: o.enabled !== false })).filter((x) => x.p);
  }
  if (prompts.length) return prompts.map((p) => ({ p, enabled: p ? p.enabled !== false : false }));
  return MARKER_ORDER_FALLBACK.map((id) => ({ p: { identifier: id, marker: true, role: "system" }, enabled: true }));
}

/** The chat's persona as it is NOW: the chat's own pick, else the user's
 *  default. Its current name is {{user}} for every new turn, so renaming or
 *  editing a persona reaches every chat that uses it; past user messages keep
 *  the name they were sent under. meta.userName only covers a chat whose
 *  persona file is gone. */
function chatPersona(fsx, meta) {
  let pid = meta.personaId || null;
  if (!pid) { try { pid = JSON.parse(fsx.read("settings.json")).personaId || null; } catch {} }
  let persona = null;
  if (pid) { try { persona = JSON.parse(fsx.read("personas/" + pid + ".json")); } catch {} }
  // NEVER call chatUserName from here: it is this function's own accessor, so
  // the fallback has to be the stored name, not another lookup. Reading the
  // persona through it recursed until the sandbox stack gave out, and every
  // chat that could not resolve a persona — no pick, no default in
  // settings.json, or a persona file a restore didn't bring along — failed
  // every generation, peek and title with "maximum call stack size exceeded".
  const userName = (persona && persona.name) || (typeof meta.userName === "string" && meta.userName) || "User";
  return { persona, personaId: persona ? pid : null, userName };
}
const chatUserName = (fsx, meta) => chatPersona(fsx, meta).userName;

/** The turn's user message is already stored: one of the last three messages is a user message with the same text,
 *  written within 15 s. A cancelled generation is committed by two routes (the cancelled one and the send route's
 *  error path); whichever comes second must not write the user's message again (#119). */
function userWrittenJustNow(msgs, userMsg) {
  const text = String((userMsg && userMsg.text) || "");
  const now = Number(userMsg && userMsg.at) || Date.now();
  return msgs.slice(-3).some((m) => m && m.role === "user" && String(m.text || "") === text && Math.abs(now - (Number(m.at) || 0)) < 15000);
}

/** Per-chat field variants: a conversation can ride an alternate description /
 *  personality / scenario instead of the card's primary text. The choice lives
 *  on the chat meta (fieldVariantSelection = {desc, personality, scenario}),
 *  points at studio.<field>Variants entries, and an absent key means "primary".
 *  Assembly resolves cards through this, so the chat picker actually changes
 *  the prompt and prompt peek shows what a send would really send. */
const VARIANT_FIELDS = [
  ["desc", "description", "descVariants"],
  ["personality", "personality", "personalityVariants"],
  ["scenario", "scenario", "scenarioVariants"],
];
function resolveCardVariants(card, sel) {
  if (!card || !sel || typeof sel !== "object") return card;
  let out = null;
  for (const [key, base, list] of VARIANT_FIELDS) {
    const id = sel[key];
    if (!id) continue;
    const bag = card.studio && Array.isArray(card.studio[list]) ? card.studio[list] : [];
    const v = bag.find((x) => x && x.id === id);
    if (!v || typeof v.content !== "string") continue;
    if (!out) out = { ...card };
    out[base] = v.content;
  }
  return out || card;
}

/** The chat's own scenario (World DM, meta.worldScenario = {text, mode}): it replaces the speaker's
 *  scenario, or with mode "append" follows it. A copy; the card file is untouched. */
function withWorldScenario(meta, card) {
  const w = meta && meta.worldScenario;
  const text = w && typeof w.text === "string" ? w.text.trim() : "";
  if (!card || !text) return card;
  const base = typeof card.scenario === "string" ? card.scenario.trim() : "";
  return { ...card, scenario: w.mode === "append" && base ? base + "\n\n" + text : text };
}

/** A card's or a group's own standing note inside the history ({text, depth, role}), or null when nothing is written. */
export function depthPromptOf(holder) {
  const d = holder && holder.depthPrompt && typeof holder.depthPrompt === "object" ? holder.depthPrompt : null;
  if (!d || typeof d.text !== "string" || !d.text.trim()) return null;
  return { text: d.text, depth: d.depth == null || d.depth === "" ? 4 : injDepth(d.depth, 4), role: d.role === "user" || d.role === "assistant" ? d.role : "system" };
}

/** Where a card sends its own scenario (studio.scenarioPlace = {position, depth, role}), or null when the preset's
 *  Scenario section decides. The positions are the author's note's. Mirrored in src/lib/scenario-place.ts. */
const SCENARIO_POSITIONS = ["before-system", "after-system", "in-chat"];
export function scenarioPlaceOf(card) {
  const p = card && card.studio && typeof card.studio === "object" ? card.studio.scenarioPlace : null;
  if (!p || typeof p !== "object" || !SCENARIO_POSITIONS.includes(p.position)) return null;
  return { position: p.position, depth: Math.min(100, p.depth == null ? 4 : injDepth(p.depth, 4)), role: p.role === "user" || p.role === "assistant" ? p.role : "system" };
}

/** A member's card as this group sees it: the group's shared scenario replaces the card's, and the
 *  group's talkativeness for this member wins over the card's. A copy; the card file is untouched. */
function groupCardOverrides(g, mid, card) {
  let out = card;
  if (typeof g.scenario === "string" && g.scenario.trim()) out = { ...out, scenario: g.scenario };
  const ms = g.memberSettings && typeof g.memberSettings === "object" ? g.memberSettings[mid] : null;
  const t = ms ? Number(ms.talkativeness) : NaN;
  if (ms && ms.talkativeness != null && Number.isFinite(t)) out = { ...out, extensions: { ...(out.extensions || {}), talkativeness: Math.min(1, Math.max(0, t)) }, __talkSet: true };
  return out;
}
/** Book ids a group chat must NOT scan: the group's memberBooks choice ("all" = default, "speaker" =
 *  only the speaker's own and linked books, "off" = none of the members'), and muted members' books
 *  always (unless the muted one is speaking). Global, persona and the group's own books stay. */
function groupExcludedBookIds(g, members, speakerId) {
  if (!g) return [];
  // with no known speaker (a peek before anyone is picked) "speaker" reads as "all"
  const mode = g.memberBooks === "off" ? "off" : g.memberBooks === "speaker" && speakerId ? "speaker" : "all";
  const muted = new Set(g.mutedIds || []);
  const drop = members.filter((m) => mode === "off" || (m.id !== speakerId && (mode === "speaker" || muted.has(m.id))));
  // a book a kept member (or the group) also carries stays in
  const keep = new Set([...cardBookIds(members.filter((m) => !drop.includes(m)).map((m) => m.card)), ...groupBookIds(g)]);
  return cardBookIds(drop.map((m) => m.card)).filter((id) => !keep.has(id));
}
/** The group's own book and linked books. */
function groupBookIds(g) {
  const out = [];
  if (g && typeof g.embeddedLorebookId === "string" && g.embeddedLorebookId) out.push(g.embeddedLorebookId);
  if (g && Array.isArray(g.linkedLorebookIds)) out.push(...g.linkedLorebookIds.filter((x) => typeof x === "string" && x));
  return out;
}
/** A group in narrator mode answers with one voice that speaks for every member. */
function isNarratorGroup(g) {
  return !!g && g.generationMode === "narrator";
}
/** The narrator: a pseudo-member with the group's id and name and a card with no fields
 *  of its own. The members' cards go into its prompt as a roster; a shared scenario rides along. */
function narratorVoice(g, groupId) {
  const name = String((g && g.name) || "").trim() || "Narrator";
  const scenario = g && typeof g.scenario === "string" ? g.scenario : "";
  return {
    id: groupId, name, narrator: true,
    card: { name, description: "", personality: "", scenario, mes_example: "", system_prompt: "", post_history_instructions: "", tags: [] },
  };
}
/** Every voice a reply in this chat can carry: the members, plus the narrator in narrator mode. */
function chatVoices(g, members, groupId) {
  return isNarratorGroup(g) && groupId ? [...members, narratorVoice(g, groupId)] : members;
}

/** A chat's own turn settings (meta.turns): any of these keys overrides the
 *  group's default for that chat only; a missing key follows the group. */
const TURN_MODES = ["natural", "list", "manual"];
const TURN_GEN_MODES = ["narrator", "swap", "append"];
/** Group dynamics dials (`banter`, `pushback`): off, "can" (allowed when it fits) or "should" (expected). */
const DIALS = ["off", "can", "should"];
/** A chat's sprite outfits: { speaker (a voice's name, "" = the card itself): outfit }, short strings only; null when empty. */
/** A chat's own CSS: the text as written, at most 20000 characters; blank or not a string = none. */
function cleanChatCss(v) {
  if (typeof v !== "string" || !v.trim()) return null;
  return v.slice(0, 20000);
}

/** A chat's own look (#630), cleaned like `lkCleanChatLook` in src/lib/look/pack.js (a test keeps the two in step):
 *  text colours, three sizes, a font and the blocks put away in this chat. null when nothing is left. */
const LOOK_COLOR_IDS = ["mainText", "quotes", "italics", "heading1", "heading2", "heading3"];
const LOOK_SIZE_RANGE = { fontScale: [70, 150], lineSpacing: [110, 220], paragraphSpacing: [0, 32] };
const LOOK_FONT_IDS = ["noto-serif", "noto", "system", "inter", "georgia", "times", "verdana", "jetbrains"];
const LOOK_BLOCK_IDS = ["dashboard", "strip-clock", "strip-people", "strip-changes", "strip-attitude", "strip-quests", "strip-meanwhile",
  "strip-here", "strip-mood", "strip-outfit", "strip-notes", "sprites", "map", "bars", "portraits", "days"];
export function cleanLookMeta(v) {
  const obj = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : {});
  const raw = obj(v);
  const colors = {};
  const sizes = {};
  for (const id of LOOK_COLOR_IDS) {
    const c = obj(raw.colors)[id];
    if (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) colors[id] = c.toLowerCase();
  }
  for (const [id, [min, max]] of Object.entries(LOOK_SIZE_RANGE)) {
    const n = obj(raw.sizes)[id];
    if (Number.isInteger(n) && n >= min && n <= max) sizes[id] = n;
  }
  const hidden = [...new Set(Array.isArray(raw.hidden) ? raw.hidden.filter((id) => LOOK_BLOCK_IDS.includes(id)) : [])];
  const look = { v: 1 };
  if (Object.keys(colors).length) look.colors = colors;
  if (Object.keys(sizes).length) look.sizes = sizes;
  if (LOOK_FONT_IDS.includes(raw.font)) look.font = raw.font;
  if (hidden.length) look.hidden = hidden;
  return Object.keys(look).length > 1 ? look : null;
}

/** A chat's sprite views: { speaker: "portrait" | "bust" | "full" }, other values dropped; null when empty. */
function cleanSpriteViews(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = {};
  for (const [k, w] of Object.entries(v)) {
    const view = typeof w === "string" ? w.trim().toLowerCase() : "";
    if (k.length <= 120 && ["portrait", "bust", "full"].includes(view)) out[k] = view;
  }
  return Object.keys(out).length ? out : null;
}

function cleanSpriteOutfits(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = {};
  for (const [k, o] of Object.entries(v)) {
    if (typeof o !== "string" || !o.trim() || k.length > 120) continue;
    out[k] = o.trim().slice(0, 120);
    if (Object.keys(out).length >= 50) break;
  }
  return Object.keys(out).length ? out : null;
}

// ---------- wardrobe slots (the same rules as src/lib/wardrobe.ts; test/rp-wardrobe.test.ts compares them) ----------
const WARDROBE_SLOT_MAX = {
  hair: 1, makeup: 1, marks: 12, head: 1, face: 1, outer: 1, top: 1, bottom: 1, full: 1, underTop: 1, underBottom: 1,
  legwear: 1, feet: 1, hands: 1, accessories: 12, held: 2,
};
const WARDROBE_SLOTS = Object.keys(WARDROBE_SLOT_MAX);
const WARDROBE_STATES = ["wet", "torn", "open"];
const WARDROBE_ID = /^[A-Za-z0-9_-]{1,24}$/;

function cleanWardrobeItem(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const id = typeof v.id === "string" ? v.id.trim() : "";
  const label = typeof v.label === "string" ? v.label.trim().slice(0, 120) : "";
  if (!WARDROBE_ID.test(id) || !label) return null;
  const state = Array.isArray(v.state) ? WARDROBE_STATES.filter((s) => v.state.includes(s)) : [];
  const shape = typeof v.shape === "string" && /^[a-z]{2,12}$/.test(v.shape) ? v.shape : "";
  return { id, label, ...(state.length ? { state } : {}), ...(shape ? { shape } : {}) };
}

/** One wardrobe: fixed slots of items { id, label, state?, shape? }, plus `nearby` (things taken off) unless `base` (a card). Empty is kept. */
export function cleanWardrobeMeta(v, base = false) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const seen = new Set();
  const slots = {};
  const raw = v.slots && typeof v.slots === "object" && !Array.isArray(v.slots) ? v.slots : {};
  for (const slot of WARDROBE_SLOTS) {
    const out = [];
    for (const r of Array.isArray(raw[slot]) ? raw[slot] : []) {
      const it = cleanWardrobeItem(r);
      if (!it || seen.has(it.id)) continue;
      if (out.length >= WARDROBE_SLOT_MAX[slot]) break;
      seen.add(it.id);
      out.push(it);
    }
    if (out.length) slots[slot] = out;
  }
  const nearby = [];
  if (!base && Array.isArray(v.nearby)) {
    for (const r of v.nearby) {
      const it = cleanWardrobeItem(r);
      if (!it || seen.has(it.id) || !WARDROBE_SLOTS.includes(r.from)) continue;
      if (nearby.length >= 20) break;
      seen.add(it.id);
      const place = typeof r.place === "string" ? r.place.trim().slice(0, 80) : "";
      nearby.push({ ...it, from: r.from, ...(place ? { place } : {}) });
    }
  }
  return { v: 1, slots, ...(nearby.length ? { nearby } : {}) };
}

/** A chat meta's `wardrobes`: { "" | "@<card id>" | voice name: wardrobe }, at most 50 keys; null when none is left. */
export function cleanWardrobesMeta(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = {};
  for (const [k, w] of Object.entries(v)) {
    if (k.length > 120) continue;
    const c = cleanWardrobeMeta(w);
    if (!c) continue;
    out[k] = c;
    if (Object.keys(out).length >= 50) break;
  }
  return Object.keys(out).length ? out : null;
}

/** A chat's places map (#454): node positions in board units, routes between two places, the map picture's id, the place the
 *  story was last seen in. Same rules as `cleanPlaceMap` in src/lib/place-map.ts; null when nothing is left. */
function cleanPlaceMapMeta(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const BOARD_W = 1600, BOARD_H = 1000, MARGIN = 70;
  const out = { v: 1, nodes: {}, routes: [] };
  const str = (s) => typeof s === "string" && s.length > 0 && s.length <= 80;
  const SCALES = ["town", "region", "world"];
  const cleanNodes = (raw) => {
    const nodes = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return nodes;
    for (const [id, p] of Object.entries(raw)) {
      if (!str(id) || !p || typeof p !== "object" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      nodes[id] = {
        x: Math.round(Math.min(BOARD_W - MARGIN, Math.max(MARGIN, p.x))),
        y: Math.round(Math.min(BOARD_H - MARGIN, Math.max(MARGIN, p.y))),
      };
      if (Object.keys(nodes).length >= 200) break;
    }
    return nodes;
  };
  const cleanRoutes = (raw) => {
    const routes = [];
    if (!Array.isArray(raw)) return routes;
    const seen = new Set();
    for (const r of raw) {
      if (!r || !str(r.a) || !str(r.b) || r.a === r.b) continue;
      const a = r.a < r.b ? r.a : r.b;
      const b = r.a < r.b ? r.b : r.a;
      if (seen.has(a + "\n" + b)) continue;
      seen.add(a + "\n" + b);
      const minutes = Number.isInteger(r.minutes) && r.minutes >= 1 && r.minutes <= 999999 ? r.minutes : 0;
      const via = typeof r.via === "string" ? r.via.replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 120) : "";
      routes.push({ a, b, ...(minutes ? { minutes } : {}), ...(via ? { via } : {}) });
      if (routes.length >= 400) break;
    }
    return routes;
  };
  const cleanPicture = (pic) => {
    if (!pic || typeof pic !== "object") return null;
    if (typeof pic.id === "string" && pic.id && pic.id.length <= 200) return { id: pic.id };
    if (typeof pic.builtin === "string" && /^[a-z][a-z0-9-]{0,30}\/[a-z]+(?:-[a-z]+)*-[1-9][0-9]?$/.test(pic.builtin)) return { builtin: pic.builtin };
    if (pic.none === true) return { none: true };
    return null;
  };
  const cleanName = (n) => (typeof n === "string" ? n.replace(/\s+/g, " ").trim().slice(0, 40) : "");
  out.nodes = cleanNodes(v.nodes);
  out.routes = cleanRoutes(v.routes);
  const picture = cleanPicture(v.picture);
  if (picture) out.picture = picture;
  const name = cleanName(v.name);
  if (name) out.name = name;
  if (SCALES.includes(v.scale) && v.scale !== "town") out.scale = v.scale;
  // more maps of the chat (levels): a place stands on a level only where it has a position there
  if (Array.isArray(v.levels)) {
    const levels = [];
    const ids = new Set();
    for (const l of v.levels) {
      if (!l || typeof l !== "object") continue;
      const lname = cleanName(l.name);
      if (typeof l.id !== "string" || !/^l[1-9][0-9]{0,2}$/.test(l.id) || ids.has(l.id) || !lname) continue;
      ids.add(l.id);
      const level = { id: l.id, name: lname, scale: SCALES.includes(l.scale) ? l.scale : "town", nodes: cleanNodes(l.nodes), routes: cleanRoutes(l.routes) };
      if (str(l.plan)) level.plan = l.plan;
      const lp = cleanPicture(l.picture);
      if (lp) level.picture = lp;
      levels.push(level);
      if (levels.length >= 12) break;
    }
    if (levels.length) out.levels = levels;
  }
  if (str(v.at)) out.at = v.at;
  // the place the player marked by hand as the one the story is in, with the Dashboard's place line it was marked against
  if (v.here && typeof v.here === "object" && !Array.isArray(v.here) && str(v.here.id)) out.here = { id: v.here.id, scene: typeof v.here.scene === "string" ? v.here.scene.replace(/\s+/g, " ").trim().slice(0, 120) : "" };
  if (v.labels && typeof v.labels === "object" && !Array.isArray(v.labels)) {
    const labels = {};
    for (const [id, l] of Object.entries(v.labels)) {
      const label = typeof l === "string" ? l.replace(/\s+/g, " ").trim().slice(0, 80) : "";
      if (!str(id) || !label) continue;
      labels[id] = label;
      if (Object.keys(labels).length >= 200) break;
    }
    if (Object.keys(labels).length) out.labels = labels;
  }
  if (v.icons && typeof v.icons === "object" && !Array.isArray(v.icons)) {
    const icons = {};
    for (const [id, k] of Object.entries(v.icons)) {
      if (!str(id) || typeof k !== "string" || !/^[a-z]+(?:-[a-z]+)*-[1-9][0-9]?$/.test(k)) continue;
      icons[id] = k;
      if (Object.keys(icons).length >= 200) break;
    }
    if (Object.keys(icons).length) out.icons = icons;
  }
  // places the player hid from every map
  if (Array.isArray(v.hidden)) {
    const hidden = [...new Set(v.hidden.filter((id) => str(id) && id.length <= 80))].slice(0, 200);
    if (hidden.length) out.hidden = hidden;
  }
  return Object.keys(out.nodes).length || out.hidden || out.routes.length || out.picture || out.at || out.here || out.labels || out.icons || out.levels || out.name || out.scale ? out : null;
}

function cleanTurns(t) {
  if (!t || typeof t !== "object" || Array.isArray(t)) return null;
  const out = {};
  if (TURN_GEN_MODES.includes(t.generationMode)) out.generationMode = t.generationMode;
  if (TURN_MODES.includes(t.mode)) out.mode = t.mode;
  if (typeof t.allowSelfResponses === "boolean") out.allowSelfResponses = t.allowSelfResponses;
  if (DIALS.includes(t.banter)) out.banter = t.banter;
  if (DIALS.includes(t.pushback)) out.pushback = t.pushback;
  if (typeof t.spotlight === "boolean") out.spotlight = t.spotlight;
  if (Number.isFinite(t.answerBack)) out.answerBack = Math.min(ANSWER_BACK_MAX, Math.max(0, Math.round(t.answerBack)));
  if (typeof t.autoMode === "boolean") out.autoMode = t.autoMode;
  if (Number.isFinite(t.autoDelaySec)) out.autoDelaySec = Math.min(120, Math.max(1, Math.round(t.autoDelaySec)));
  if (Array.isArray(t.mutedIds)) out.mutedIds = [...new Set(t.mutedIds.filter((x) => typeof x === "string" && x))];
  if (Array.isArray(t.order)) out.order = [...new Set(t.order.filter((x) => typeof x === "string" && x))];
  return Object.keys(out).length ? out : null;
}
/** Per-chat prompt switches (meta.promptBoard): which prompt parts this chat
 *  leaves out. Absent = everything on. */
const PROMPT_BOARD_OFF_KEYS = ["databank", "authorNote", "depthPrompt", "stageDirections","plugin:litopys", "plugin:relations", "plugin:said", "plugin:journal", "plugin:cardmemory", "plugin:cardhabits", "plugin:cardgrowth", "plugin:personamemory", "plugin:worldmemory", "plugin:recollections", "plugin:verbatim", "plugin:presence", "plugin:world", "plugin:meanwhile"];
const PROMPT_BOARD_OFF_RE = /^(section|book):[A-Za-z0-9_.\-]{1,128}$/;
const PROMPT_BOARD_DEFAULT_HISTORY = { lastN: 0, only: "all", thinking: true };
/** A literal string inside a RegExp. */
function escapeRegExp(s) {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
export function cleanPromptBoard(x) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out = { v: 1 };
  if (Array.isArray(x.off)) {
    // the habits switch was "plugin:cardskills" until 4.67.0
    const off = [...new Set(x.off.map((k) => (k === "plugin:cardskills" ? "plugin:cardhabits" : k)).filter((k) => typeof k === "string" && k !== "section:chatHistory"
      && (PROMPT_BOARD_OFF_KEYS.includes(k) || PROMPT_BOARD_OFF_RE.test(k))))].slice(0, 500);
    if (off.length) out.off = off;
  }
  if (x.history && typeof x.history === "object" && !Array.isArray(x.history)) {
    const h = x.history;
    const lastN = Number.isInteger(h.lastN) && h.lastN >= 0 && h.lastN <= 100000 ? h.lastN : 0;
    const only = ["all", "user", "char"].includes(h.only) ? h.only : "all";
    const thinking = typeof h.thinking === "boolean" ? h.thinking : true;
    const history = { lastN, only, thinking };
    if (JSON.stringify(history) !== JSON.stringify(PROMPT_BOARD_DEFAULT_HISTORY)) out.history = history;
  }
  return out.off || out.history ? out : null;
}
// ---------- agents: presets and a chat's binding (format: docs/DATA-FORMATS.md, "Agents") ----------
// A preset names agents (it never holds them); a chat follows a preset live until its first change, then
// carries a copy of the items (`own`). Both are cleaned here, like the other per-chat settings.
const AGENT_ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;
const AGENT_PHASES = ["before", "parallel", "after", "manual"];
/** Every place a result may be shown (Output `show` and the chat's choice); which agent may use which is checked when it runs. */
const AGENT_PLACES = ["log", "feed", "top1", "top2", "float", "toast", "note", "bottom", "inspector"];
const AGENT_MAX_ITEMS = 50;
function cleanAgentItems(arr) {
  if (!Array.isArray(arr)) return null;
  const seen = new Set();
  const out = [];
  for (const it of arr) {
    if (!it || typeof it !== "object" || typeof it.agent !== "string" || !AGENT_ID_RE.test(it.agent) || seen.has(it.agent)) continue;
    seen.add(it.agent);
    out.push({ agent: it.agent, on: it.on !== false, ...(AGENT_PHASES.includes(it.phase) ? { phase: it.phase } : {}), ...(it.wait === false ? { wait: false } : {}) });
    if (out.length >= AGENT_MAX_ITEMS) break;
  }
  return out;
}
/** A preset file (`vertep-agent-preset`); `id` is the file name. Null when it is not one. */
export function cleanAgentPreset(x, id) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const items = cleanAgentItems(x.items);
  if (!items) return null;
  const name = typeof x.name === "string" && x.name.trim() ? x.name.trim().slice(0, 80) : id;
  return { format: "vertep-agent-preset", version: 1, id, name, items };
}
/** The chat's `meta.agents`: `{ v: 1, preset?, own?, show?, also? }`. `own` is the chat's own copy of the items (an empty list = no agents).
 *  `also` maps an agent id to `true`: the chat shows that agent's latest result in its block as well as in its place. Null = nothing set. */
export function cleanAgentBinding(x) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out = { v: 1 };
  if (typeof x.preset === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(x.preset)) out.preset = x.preset;
  const own = cleanAgentItems(x.own);
  if (own) out.own = own;
  if (x.show && typeof x.show === "object" && !Array.isArray(x.show)) {
    const show = {};
    for (const [k, v] of Object.entries(x.show)) {
      if (Object.keys(show).length >= AGENT_MAX_ITEMS) break;
      if (AGENT_ID_RE.test(k) && AGENT_PLACES.includes(v)) show[k] = v;
    }
    if (Object.keys(show).length) out.show = show;
  }
  if (x.also && typeof x.also === "object" && !Array.isArray(x.also)) {
    const also = {};
    for (const [k, v] of Object.entries(x.also)) {
      if (Object.keys(also).length >= AGENT_MAX_ITEMS) break;
      if (AGENT_ID_RE.test(k) && v === true) also[k] = true;
    }
    if (Object.keys(also).length) out.also = also;
  }
  return out.preset || out.own || out.show || out.also ? out : null;
}
/** The agents a chat runs now. `presets`: id -> cleaned preset. A chat with no binding follows `defaultPresetId`. */
export function resolveChatAgents(binding, presets, defaultPresetId) {
  const b = cleanAgentBinding(binding);
  const presetId = (b && b.preset) || defaultPresetId || null;
  const preset = presetId && presets ? presets[presetId] || null : null;
  const items = (b && b.own ? b.own : preset ? preset.items : []).map((it) => ({ ...it, show: (b && b.show && b.show[it.agent]) || null, ...(b && b.also && b.also[it.agent] ? { also: true } : {}) }));
  return { presetId, presetMissing: !!presetId && !preset, followsPreset: !(b && b.own), items };
}
/** One change to a chat's agents (`wait`: whether the reply waits for an agent set to run before it). Any change except choosing a preset or resetting makes the chat's own copy first, from
 *  `baseItems` (the preset's items). Returns the new binding (null = nothing left set) or `{ error }`. */
export function editChatAgents(binding, baseItems, op) {
  const b = cleanAgentBinding(binding) || { v: 1 };
  if (!op || typeof op !== "object") return { error: "op required" };
  if (op.op === "preset") {
    const next = { ...b };
    delete next.own;
    if (op.preset == null) delete next.preset;
    else if (typeof op.preset === "string") next.preset = op.preset;
    else return { error: "preset must be an id or null" };
    return cleanAgentBinding(next);
  }
  if (op.op === "reset") {
    const next = { ...b };
    delete next.own;
    delete next.show;
    delete next.also;
    return cleanAgentBinding(next);
  }
  const items = (b.own || cleanAgentItems(baseItems) || []).map((it) => ({ ...it }));
  const at = items.findIndex((it) => it.agent === op.agent);
  const next = { ...b };
  if (typeof op.agent !== "string" || !AGENT_ID_RE.test(op.agent)) return { error: "agent id required" };
  if (op.op === "add") {
    if (at >= 0) return { error: "agent is already in the set" };
    if (items.length >= AGENT_MAX_ITEMS) return { error: "too many agents" };
    items.push({ agent: op.agent, on: true, ...(AGENT_PHASES.includes(op.phase) ? { phase: op.phase } : {}) });
  } else if (["toggle", "remove", "phase", "move", "show", "also", "wait"].includes(op.op)) {
    if (at < 0) return { error: "agent is not in the set" };
    if (op.op === "toggle") items[at].on = op.on !== false;
    else if (op.op === "remove") items.splice(at, 1);
    else if (op.op === "wait") {
      // false = the agent runs beside the reply, and its hint goes into the next one (only an agent set to run before the reply reads this)
      if (op.wait === false) items[at].wait = false;
      else delete items[at].wait;
    } else if (op.op === "phase") {
      if (op.phase == null) delete items[at].phase;
      else if (AGENT_PHASES.includes(op.phase)) items[at].phase = op.phase;
      else return { error: "unknown phase" };
    } else if (op.op === "move") {
      if (!Number.isInteger(op.to)) return { error: "move needs a whole number position" };
      const [it] = items.splice(at, 1);
      items.splice(Math.max(0, Math.min(items.length, op.to)), 0, it);
    } else if (op.op === "also") {
      // true = this agent's latest result is also drawn in the chat's block; false = it is not
      const also = { ...(b.also || {}) };
      if (op.on === true) also[op.agent] = true;
      else delete also[op.agent];
      next.also = also;
    } else {
      const show = { ...(b.show || {}) };
      if (op.place == null) delete show[op.agent];
      else if (AGENT_PLACES.includes(op.place)) show[op.agent] = op.place;
      else return { error: "unknown place" };
      next.show = show;
    }
  } else return { error: "unknown op" };
  next.own = items;
  return cleanAgentBinding(next) || { v: 1, own: [] };
}
/** Per-chat choice of the card's stories (meta.memory.sources): { "<sourceId>": true|false }, false = this chat
 *  leaves the story out, true = a story marked canon "separate" is allowed in. Returns the cleaned map or null. */
export function cleanChatMemorySources(x) {
  const raw = x && typeof x === "object" && !Array.isArray(x) && x.sources && typeof x.sources === "object" && !Array.isArray(x.sources) ? x.sources : null;
  if (!raw) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= 60) break;
    if (/^s\d+$/.test(k) && typeof v === "boolean") out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}
/** Which other memories this chat takes in (meta.memory.persona / meta.memory.world): only a present boolean counts,
 *  so { persona: true } leaves the world as it was. Returns { persona?, world? } of the booleans given. */
export function cleanChatMemoryOwners(x) {
  const out = {};
  if (x && typeof x === "object" && !Array.isArray(x)) {
    for (const k of ["persona", "world"]) if (typeof x[k] === "boolean") out[k] = x[k];
  }
  return out;
}
/** The group as this chat plays it: the group file with the chat's own turn
 *  settings on top. The order override keeps only current members and puts
 *  members added since at the end. */
function withChatTurns(g, meta) {
  const t = g && meta ? cleanTurns(meta.turns) : null;
  if (!t) return g;
  const { order, ...rest } = t;
  const out = { ...g, ...rest };
  if (order) {
    const ids = Array.isArray(g.memberIds) ? g.memberIds : [];
    out.memberIds = [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))];
  }
  return out;
}
function chatGroup(fsx, meta) {
  if (!meta || !meta.groupId) return null;
  let g = null;
  try { g = JSON.parse(fsx.read("groups/" + meta.groupId + ".json")); } catch {}
  return g ? withChatTurns(g, meta) : null;
}

/** Direction (#496): who is in the scene now, by member id, or null when the chat has neither the director switched on nor
 *  a lock. The lock (the player's) wins; then the director's newest report on the chat's line; then the Dashboard's newest
 *  `present`. Members the player just let back (the return, until the first reply after it) count as present. The Direction
 *  plugin keeps the file and reads it the same way (`sceneNow`); plugins do not import each other. */
export function directionScene(fsx, meta, members, msgs) {
  if (!meta || !meta.groupId || !meta.id) return null;
  let st = null;
  try { st = JSON.parse(fsx.read("direction/state/" + meta.id + ".json")); } catch {}
  if (!st || typeof st !== "object") return null;
  const ids = members.map((m) => m.id);
  const own = (list) => (Array.isArray(list) ? list.filter((x) => ids.includes(x)) : []);
  const lock = st.lock && typeof st.lock === "object" ? own(st.lock.ids) : [];
  if (lock.length) return { source: "lock", present: new Set(lock) };
  if (st.on !== true) return null;
  const list = Array.isArray(msgs) ? msgs : [];
  const keyOf = (m) => m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0);
  const isReply = (m) => m && m.role === "char" && !m.greeting && !m.picture;
  let back = [];
  if (st.returning && typeof st.returning === "object") {
    const at = list.findIndex((m) => keyOf(m) === st.returning.after);
    if (at >= 0 && !list.slice(at + 1).some(isReply)) back = own(st.returning.ids);
  }
  // a genre rule's queued note (phase 2): the one who comes in counts as present for the reply that carries it
  if (st.next && typeof st.next === "object") {
    const at = list.findIndex((m) => keyOf(m) === st.next.after);
    if (at >= 0 && !list.slice(at + 1).some(isReply)) back = [...back, ...own(st.next.who)];
  }
  const reports = Array.isArray(st.reports) ? st.reports : [];
  const line = list.filter(isReply).map(keyOf);
  for (let i = line.length - 1; i >= 0; i--) {
    const r = reports.find((x) => x && x.key === line[i]);
    if (r) return { source: "director", present: new Set([...own(r.present), ...back]) };
  }
  let dash = null;
  try { dash = JSON.parse(fsx.read("dashboard/state/" + meta.id + ".json")); } catch {}
  const snaps = dash && dash.snapshots && typeof dash.snapshots === "object" ? Object.values(dash.snapshots).filter((x) => x && typeof x === "object") : [];
  if (!snaps.length) return back.length ? { source: "return", present: new Set(back) } : null;
  const last = snaps.sort((a, b) => (Number(a.turn) || 0) - (Number(b.turn) || 0))[snaps.length - 1];
  const names = (Array.isArray(last.present) ? last.present : []).map((n) => String(n).toLowerCase().trim()).filter(Boolean);
  const present = new Set(back);
  for (const m of members) {
    const full = String(m.name || "").toLowerCase().trim();
    const first = full.split(" ")[0];
    if (names.some((n) => n === full || n === first || n.split(" ")[0] === first)) present.add(m.id);
  }
  return { source: "dashboard", present };
}

/** Card v3 `nickname`. The setting `ui.nicknameMacroOnly` (settings.json) says where it counts: off (default) the chat
 *  calls the character by it (its replies, greetings, the prompt) and {{char}} reads it; on, only {{char}} reads it and
 *  the chat keeps the card name. A copy of the card: `name` becomes the nickname for the chat, `_macroName` is what
 *  {{char}} reads. The card file is untouched. */
export function withNickname(card, macroOnly) {
  const nick = card && typeof card.nickname === "string" ? card.nickname.trim() : "";
  if (!nick) return card;
  return macroOnly ? { ...card, _macroName: nick } : { ...card, name: nick, _macroName: nick };
}
/** What {{char}} reads for a card (after withNickname): its nickname, else its name. */
export function macroNameOf(card) {
  return card ? String(card._macroName || card.name || "") : "";
}
function nicknameMacroOnly(fsx) {
  try { const ui = JSON.parse(fsx.read("settings.json")).ui; return !!(ui && ui.nicknameMacroOnly === true); } catch { return false; }
}
/** A card as a chat uses it: its nickname applied by the user's setting. */
function chatCard(fsx, card) {
  return card && typeof card.nickname === "string" && card.nickname.trim() ? withNickname(card, nicknameMacroOnly(fsx)) : card;
}

function chatMembers(fsx, meta) {
  // returns [{id, name, card}] the bots participating in this chat, each card
  // resolved through the chat's own field-variant selection
  const sel = meta.fieldVariantSelection;
  if (meta.groupId) {
    const g = chatGroup(fsx, meta);
    if (!g) return [];
    const out = [];
    for (const mid of g.memberIds || []) {
      try {
        const card = JSON.parse(fsx.read("characters/" + mid + "/card.json"));
        const rcard = chatCard(fsx, groupCardOverrides(g, mid, resolveCardVariants(card, sel)));
        out.push({ id: mid, name: rcard.name, card: rcard });
      } catch { /* member deleted */ }
    }
    return out;
  }
  if (meta.characterId) {
    try {
      const card = JSON.parse(fsx.read("characters/" + meta.characterId + "/card.json"));
      const rcard = chatCard(fsx, resolveCardVariants(card, sel));
      return [{ id: meta.characterId, name: rcard.name, card: rcard }];
    } catch {}
  }
  return [];
}

/**
 * Assemble the generation request body for a WOULD-BE message list.
 * msgs = messages BEFORE the reply being generated (already includes any
 * pending user message the caller staged). speaker = the member replying.
 */
/** Lorebook ids the cards carry (own book + linked ones): "character" books for the insertion strategy. */
function cardBookIds(cards) {
  const out = [];
  for (const c of cards) {
    const st = c && c.studio && typeof c.studio === "object" ? c.studio : null;
    if (!st) continue;
    if (typeof st.embeddedLorebookId === "string") out.push(st.embeddedLorebookId);
    if (Array.isArray(st.linkedLorebookIds)) out.push(...st.linkedLorebookIds.filter((x) => typeof x === "string"));
  }
  return out;
}
/** The preset the user marked as default; the stock file when none is. */
function defaultPresetId(fsx) {
  try {
    for (const f of fsx.list("presets")) {
      if (!f.endsWith(".json")) continue;
      try {
        const cand = JSON.parse(fsx.read("presets/" + f));
        if (cand && cand.studio && cand.studio.isDefault === true) return f.slice(0, -5);
      } catch {}
    }
  } catch {}
  return "default";
}

/** Picks as a client sent them, kept to sane shapes: name -> string or string list. */
function cleanPresetVars(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    if (!/^[\w.-]+$/.test(k)) continue;
    if (Array.isArray(v)) out[k] = v.slice(0, 200).map((x) => String(x).slice(0, 200));
    else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = String(v).slice(0, 20000);
  }
  return out;
}

export const SETUPS_MAX = 100;

/** One preset's saved setups (#526) made safe: at most SETUPS_MAX, unique ids, names up to 80 characters, picks
 *  cleaned like a chat's, a star only on a setup that exists. */
export function cleanPresetSetups(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const items = [];
  const seen = new Set();
  for (const x of Array.isArray(r.items) ? r.items.slice(0, SETUPS_MAX) : []) {
    if (!x || typeof x !== "object" || Array.isArray(x)) continue;
    let sid = typeof x.id === "string" && /^[\w-]{1,40}$/.test(x.id) ? x.id : "";
    if (!sid || seen.has(sid)) sid = "s" + (items.length + 1) + "-" + strHash(JSON.stringify(x)).toString(36);
    if (seen.has(sid)) continue;
    seen.add(sid);
    items.push({ id: sid, name: String(x.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80), picks: cleanPresetVars(x.picks), at: Number.isFinite(x.at) ? Number(x.at) : 0 });
  }
  const defaultId = typeof r.defaultId === "string" && items.some((x) => x.id === r.defaultId) ? r.defaultId : null;
  return { items, defaultId };
}

/**
 * Per-character memory: the preset and picks of the character's chat where the user last chose
 * them (meta.presetAt, set by the chat's preset route and the new-chat step). Chats from before
 * that never chose, so they leave new chats on the user's default preset.
 */
export function presetMemory(fsx, characterId) {
  let best = null;
  try {
    for (const f of fsx.list("chats")) {
      if (!f.endsWith(".meta.json")) continue;
      let m = null;
      try { m = JSON.parse(fsx.read("chats/" + f)); } catch {}
      if (!m || m.characterId !== characterId || m.groupId || m.temporary || !m.presetAt || !m.presetId) continue;
      const at = Math.max(m.presetAt, m.updatedAt || 0);
      if (!best || at > best.at) best = { m, at };
    }
  } catch {}
  if (!best || !readJsonFile(fsx, "presets/" + best.m.presetId + ".json")) return null;
  const vars = best.m.presetVars && best.m.presetVars[best.m.presetId];
  return { presetId: best.m.presetId, vars: vars && typeof vars === "object" ? { ...vars } : {} };
}

/** What a chat shows for its preset: the name and each variable's picks as text. */
function presetShown(preset, meta) {
  const pv = resolvePresetVars(preset, meta);
  const vars = {};
  for (const v of presetVariables(preset)) {
    const name = v.name.trim();
    const r = pv[name];
    const off = ["", "false", "0", "no", "off"].includes(r.value.trim().toLowerCase());
    const shown = r.picks ? r.picks.map((c) => c.label).join(", ")
      : v.type === "toggle" ? (off ? "off" : "on")
      : r.value.length > 60 ? r.value.slice(0, 59) + "…" : r.value;
    vars[name] = { label: String(v.label || name).trim(), shown: shown || "—" };
  }
  return { presetId: preset ? String(preset.id || "") : "", presetName: preset ? String(preset.name || preset.id || "") : "", vars };
}

/** The changes between two presetShown states, for the chat's note. */
function presetChanges(a, b) {
  if (!a || a.presetId !== b.presetId) return [{ kind: "preset", label: "Preset", shown: b.presetName }];
  return Object.entries(b.vars)
    .filter(([k, v]) => !a.vars[k] || a.vars[k].shown !== v.shown)
    .map(([, v]) => ({ kind: "var", label: v.label, shown: v.shown }));
}

/**
 * Token cost of a preset's own sections with the chat's picks (`total`), and of each option of
 * each choice-like variable: the sections that mention the variable rendered with that option
 * alone, minus rendered with nothing picked (negative when an option drops text).
 */
export function presetCosts(preset, meta, totalOnly, features) {
  const bag = new Map(Array.isArray(preset.studio && preset.studio.sections) ? preset.studio.sections.map((x) => [x && x.id, x]) : []);
  const sections = [];
  for (const { p, enabled } of orderedPrompts(preset)) {
    // a marker counts only for text of its own (the main prompt); the rest is the chat's
    if (!enabled || (p.marker && !String(p.content || "").trim())) continue;
    const sec = bag.get(p.identifier);
    sections.push({ text: String(p.content || ""), cond: String((sec && sec.condition) || "") });
  }
  const render = (list, override) => {
    const pv = resolvePresetVars(preset, meta, override);
    let tokens = 0;
    for (const s of list) {
      if (!sectionCondPasses(s.cond, pv, meta.chatVars)) continue;
      tokens += estimateTokens(expandMacros(s.text, { userName: "User", charName: "Character", chatId: "costs", longestRandom: true, presetVars: pv, ...(features ? { features } : {}), vars: { ...(meta.chatVars || {}) } }));
    }
    return tokens;
  };
  const vars = {};
  for (const v of totalOnly ? [] : presetVariables(preset)) {
    const choices = variableChoices(v);
    if (!choices) continue;
    const name = v.name.trim();
    const re = new RegExp("(^|[^\\w.-])" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^\\w.-])", "i");
    const mine = sections.filter((s) => re.test(s.text) || re.test(s.cond));
    const none = render(mine, { [name]: [] });
    vars[name] = Object.fromEntries(choices.map((c) => [c.id, render(mine, { [name]: [c.id] }) - none]));
  }
  return { total: render(sections, null), vars };
}

/**
 * The Data Bank traces of chats that are gone (#184 P6): a deleted chat leaves its `databank-trace/<chatId>.json` behind,
 * and no delete route of this plugin sees every way a chat can go. Checked after a trace is written, and only once more
 * than 20 files are there, so a reply pays one directory listing.
 */
function sweepDatabankTraces(fsx) {
  try {
    const files = fsx.list("databank-trace").filter((f) => f.endsWith(".json"));
    if (files.length <= 20) return;
    const chats = new Set(fsx.list("chats").filter((f) => f.endsWith(".meta.json")).map((f) => f.slice(0, -10)));
    for (const f of files) {
      if (!chats.has(f.slice(0, -5))) {
        try { fsx.remove("databank-trace/" + f); } catch { /* left for the next sweep */ }
      }
    }
  } catch { /* no directory yet */ }
}

/**
 * "What fired" (#253): a small per-chat log of what the lorebooks and the Data Bank put into the prompt, written by `assemble`
 * for a real reply only (never a preview). `last` holds the rows of the newest reply (what the chat panel shows for "last
 * reply"); `lore` and `bank` count, per entry or passage, in how many replies it went in (the "whole chat" view). Always-on
 * entries are not counted (they fire in every reply). A swipe or a "continue" replaces the reply before it instead of adding
 * one, so a regenerate does not double the count. Deleting messages does not roll the counts back: they are approximate, and the
 * panel says so. Ids and codes only, about 3 to 15 KB: 300 entries a source at most, the least used and oldest drop first.
 */
const FIRED_GENS = new Set(["send", "next", "swipe", "continue"]);
const FIRED_CAP = 300;
function recordFired(fsx, chatId, gen, snap) {
  if (!FIRED_GENS.has(gen) || !chatId || !/^[A-Za-z0-9_-]{1,128}$/.test(String(chatId))) return;
  const file = "fired-log/" + chatId + ".json";
  let log = null;
  try { log = JSON.parse(fsx.read(file)); } catch { /* none yet */ }
  if (!log || typeof log !== "object" || log.v !== 1 || typeof log.lore !== "object" || typeof log.bank !== "object") {
    log = { v: 1, since: Date.now(), replies: 0, lore: {}, bank: {}, last: null };
  }
  // the reply this one replaces: take its part back first
  const before = log.last && log.last.keys;
  if ((gen === "swipe" || gen === "continue") && before) {
    for (const [k, via] of before.lore || []) {
      const e = log.lore[k];
      if (!e) continue;
      e.n -= 1;
      if (e.v && e.v[via]) e.v[via] -= 1;
      if (e.n <= 0) delete log.lore[k];
    }
    for (const k of before.bank || []) {
      const e = log.bank[k];
      if (!e) continue;
      e.n -= 1;
      if (e.n <= 0) delete log.bank[k];
    }
    log.replies = Math.max(0, log.replies - 1);
  }
  log.replies += 1;
  const keys = { lore: [], bank: [] };
  const wi = snap.wi;
  for (const r of wi.trace) {
    if (r.via === "constant") continue;
    const k = String(r.bookId || r.book) + ":" + String(r.uid ?? r.title);
    const e = log.lore[k] || (log.lore[k] = { n: 0, at: 0, t: "", b: "", v: {} });
    e.n += 1; e.at = log.replies; e.t = String(r.title || ""); e.b = String(r.book || "");
    e.v[r.via] = (e.v[r.via] || 0) + 1;
    if (r.via === "vector" && typeof r.score === "number") e.best = Math.max(e.best || 0, r.score);
    keys.lore.push([k, r.via]);
  }
  for (const h of snap.bank) {
    if (h.state !== "in") continue;
    const k = String(h.file) + "#" + String(h.n);
    const e = log.bank[k] || (log.bank[k] = { n: 0, at: 0, f: String(h.file), p: h.n });
    e.n += 1; e.at = log.replies;
    if (typeof h.score === "number") e.best = Math.max(e.best || 0, h.score);
    keys.bank.push(k);
  }
  for (const map of [log.lore, log.bank]) {
    const ids = Object.keys(map);
    if (ids.length > FIRED_CAP) {
      ids.sort((a, b) => (map[a].n - map[b].n) || (map[a].at - map[b].at));
      for (const id of ids.slice(0, ids.length - FIRED_CAP)) delete map[id];
    }
  }
  log.at = Date.now();
  log.last = {
    gen, at: log.at, reply: log.replies, by: String(snap.by || ""),
    used: wi.used, budget: wi.budgetChars, scanDepth: wi.scanDepth,
    fired: wi.trace.slice(0, 60), skipped: wi.skipped.slice(0, 20), blocked: wi.blocked.slice(0, 40),
    keys,
  };
  fsx.write(file, JSON.stringify(log));
  sweepFiredLogs(fsx);
}

/** The logs of chats that are gone (as `sweepDatabankTraces`): checked after a write, once more than 20 files are there. */
function sweepFiredLogs(fsx) {
  try {
    const files = fsx.list("fired-log").filter((f) => f.endsWith(".json"));
    if (files.length <= 20) return;
    const chats = new Set(fsx.list("chats").filter((f) => f.endsWith(".meta.json")).map((f) => f.slice(0, -10)));
    for (const f of files) {
      if (!chats.has(f.slice(0, -5))) {
        try { fsx.remove("fired-log/" + f); } catch { /* left for the next sweep */ }
      }
    }
  } catch { /* no directory yet */ }
}

/**
 * What the chat's lorebooks hold, set against the "What fired" log and the entry vectors (#258, #259): per book in this chat's
 * scope, how many entries never fired (enabled, not always-on, not in the log) with the first of them named, and how many
 * entries that match by meaning have a usable vector. Read-only. `log` is the chat's fired log, or null before its first reply.
 * The log keeps at most FIRED_CAP entries, so once it is full an entry missing from it may only have been dropped for room:
 * `capped` says so and the panel does not call that list "never".
 */
const BOOK_NEVER_LISTED = 40;
export function chatBookReport(fsx, meta, log) {
  const { persona } = chatPersona(fsx, meta);
  const off = new Set(((cleanPromptBoard(meta.promptBoard) || {}).off || []).filter((k) => String(k).startsWith("book:")).map((k) => String(k).slice(5)));
  const bound = new Set([...(meta.lorebookIds || []), ...((persona && persona.lorebookIds) || []), ...worldBookOf(meta)].filter((x) => typeof x === "string" && x));
  const counted = log && typeof log === "object" && log.lore && typeof log.lore === "object" ? log.lore : null;
  const capped = !!counted && Object.keys(counted).length >= FIRED_CAP;
  const vecMap = loadWiVectors(fsx);
  const model = embedModelOf(fsx);
  const books = [];
  for (const book of readBoundBooks(fsx, bound)) {
    const bookId = String(book.id || book.name);
    const row = { id: bookId, name: String(book.name || bookId), off: off.has(bookId), entries: 0, disabled: 0, constant: 0, never: [], neverTotal: 0, vec: { items: 0, have: 0, other: 0, missing: 0 } };
    (book.entries || []).forEach((entry, i) => {
      if (!entry || typeof entry !== "object") return;
      if (entry.enabled === false) { row.disabled += 1; return; }
      row.entries += 1;
      if (isConstantEntry(entry)) { row.constant += 1; return; }
      if (counted && !counted[bookId + ":" + String(entry.uid ?? wiTitle(entry))]) {
        row.neverTotal += 1;
        if (row.never.length < BOOK_NEVER_LISTED) row.never.push({ uid: entry.uid ?? null, title: wiTitle(entry), keys: Array.isArray(entry.keys) ? entry.keys.length : 0, vectorized: entry.vectorized === true || entry.status === "vectorized" });
      }
      if (entry.vectorized === true || entry.status === "vectorized") {
        row.vec.items += 1;
        const cached = vecMap[wiVectorKey(book, entry, i)];
        if (!cached || cached.hash !== wiEntryHash(entry) || !Array.isArray(cached.vector)) row.vec.missing += 1;
        else if (wiVectorUsable(cached, model)) row.vec.have += 1;
        else row.vec.other += 1;
      }
    });
    books.push(row);
  }
  return {
    chatId: meta.id,
    // null: no reply yet, so nothing can be called "never"
    since: counted ? log.since : null,
    replies: counted ? log.replies : 0,
    capped,
    model,
    books,
  };
}

/** SillyTavern's {{group}}, {{groupNotMuted}} and {{notChar}} of a group chat: members' names joined by ", " (muted ones
 *  out of the second, the speaker out of the third). Not a group: nothing, so the macros fall back as in a solo chat. */
export function stGroupNames(members, group, speakerName) {
  if (!Array.isArray(members) || !members.length) return {};
  const muted = new Set(((group && group.mutedIds) || []).map(String));
  const name = (m) => String((m.card && m.card.name) || m.name || "").trim();
  const all = members.filter((m) => name(m));
  return {
    groupNames: all.map(name).join(", "),
    groupNotMuted: all.filter((m) => !muted.has(String(m.id))).map(name).join(", "),
    notChar: all.filter((m) => name(m) !== speakerName).map(name).join(", "),
  };
}

function assemble(fsx, meta, msgs, speaker, pendingUserText, opts) {
  const pbOff = new Set((cleanPromptBoard(meta.promptBoard) || {}).off || []);
  const isOff = (k) => pbOff.has(k);
  const members = chatMembers(fsx, meta);
  const speakerCard = withWorldScenario(meta, (speaker && speaker.card) || (members[0] && members[0].card) || null);
  const isGroup = !!meta.groupId && members.length > 0;
  const { persona, userName } = chatPersona(fsx, meta);
  const charName = speakerCard ? speakerCard.name : "";
  const cardName = charName;
  // narrator mode: one reply voices every member (the speaker is the group itself)
  const narrating = !!(speaker && speaker.narrator);
  // generation type this assembly runs for — sections can restrict their
  // trigger list to it (send/swipe/continue/impersonate; a swipe on the last
  // message also satisfies "regenerate")
  const GEN_TYPES = {
    send: ["normal"], next: ["normal"], swipe: ["swipe", "regenerate"], continue: ["continue"],
    impersonate: ["impersonate"], preview: ["normal"], summarize: ["quiet"],
  };
  const genTypes = GEN_TYPES[(opts && opts.gen) || "send"] || GEN_TYPES.send;

  let preset = null;
  const presetId = meta.presetId || "default";
  try { preset = JSON.parse(fsx.read("presets/" + presetId + ".json")); } catch {}
  if (!preset) {
    // dead binding — the pinned preset was deleted (e.g. an import that
    // didn't survive): assemble with the user's DEFAULT preset instead of
    // silently degrading to the bare fallback layout
    try { preset = JSON.parse(fsx.read("presets/" + defaultPresetId(fsx) + ".json")); } catch {}
  }
  // a preset whose samplers override the model keeps its own max output; the window is still the model's
  preset = budgeted(preset, opts && opts.limits && preset && preset.samplers_override_model === true ? { ...opts.limits, maxOutput: 0 } : opts && opts.limits);
  const presetName = preset && preset.name ? preset.name : "default";
  // studio bag: the full app preset rides the engine preset file
  const S = preset && preset.studio && typeof preset.studio.samplers === "object" ? preset.studio.samplers : null;
  // world info scans chat text (+ pending user text); lorebooks BOUND to the
  // active persona are always in scope alongside the chat's own books
  const scanMsgs = pendingUserText ? msgs.concat([{ text: pendingUserText }]) : msgs;
  const wiScanBase = scanMsgs.filter((m) => m.role !== "system" && m.hidden !== true);
  // the author's note can feed world-info keys too (its scan flag)
  const anScan = isOff("authorNote") ? [] : meta.authorNoteObject && meta.authorNoteObject.includeInWIScan === true ? [String(meta.authorNoteObject.text || "")] : [];
  // secret entries (#416): who speaks this reply, and the chat line their knowers are read from
  const loreVoice = (() => {
    if (opts && opts.gen === "impersonate") return { names: new Set([String(userName || "").trim().toLowerCase()].filter(Boolean)), several: false };
    const wiGroupCfg = isGroup ? chatGroup(fsx, meta) : null;
    if (narrating || (wiGroupCfg && wiGroupCfg.generationMode === "append")) return { names: new Set(), several: true };
    const names = cardNameSet(speakerCard);
    return { names, several: names.size !== 1 };
  })();
  const loreLine = msgs.filter((m) => m && m.role !== "system" && m.hidden !== true).concat(pendingUserText ? [{ role: "user", text: String(pendingUserText), pending: true }] : []);
  const loreCtx = loreContext(fsx, meta, loreLine, userName, loreVoice);
  const wi = activateWorldInfo(fsx, meta, anScan.length && anScan[0] ? wiScanBase.concat([{ text: anScan[0] }]) : wiScanBase, persona?.lorebookIds || [], wiBudgetChars(preset),
    // dry runs (peek) read timed effects but never consume them; the speaker
    // card fields + persona text feed entries with matchSources
    {
      dryRun: !!(opts && opts.dryRun), config: preset && preset.studio && preset.studio.worldInfo,
      scanVec: opts && opts.scanVec ? opts.scanVec : null,
      scanModel: opts && opts.scanModel ? String(opts.scanModel) : "",
      speaker: { id: (speaker && speaker.id) || meta.characterId || null, name: charName, tags: speakerCard && speakerCard.tags },
      lore: loreCtx,
      scene: sceneContext(fsx, meta, loreLine),
      genTypes,
      characterBookIds: cardBookIds(members.map((m) => m.card)),
      excludeBookIds: [...(meta.groupId ? groupExcludedBookIds(chatGroup(fsx, meta), members, (!narrating && speaker && speaker.id) || null) : [])],
      offBookIds: [...pbOff].filter((k) => k.startsWith("book:")).map((k) => k.slice(5)),
      sources: {
        description: speakerCard ? speakerCard.description : null,
        personality: speakerCard ? speakerCard.personality : null,
        scenario: speakerCard ? speakerCard.scenario : null,
        persona: persona ? persona.description : null,
      },
    });
  loreCtx.flush();

  // the chat's picks for this preset's variables ({{name}}, {{#if}}, section conditions)
  const presetVars = resolvePresetVars(preset, meta);
  // what the app's features can add to this reply, for vertep.* in the preset (#237)
  const features = chatFeatures(fsx, meta);
  const mc = transcriptMacros(msgs, {
    userName,
    // {{char}}: the nickname (card v3) when the card has one, also when the chat keeps the card name
    charName: speakerCard ? macroNameOf(speakerCard) : charName,
    personaText: persona ? String(persona.description || "") : "",
    chatId: meta.id,
    card: {
      description: speakerCard && speakerCard.description ? String(speakerCard.description) : "",
      personality: speakerCard && speakerCard.personality ? String(speakerCard.personality) : "",
      scenario: speakerCard && speakerCard.scenario ? String(speakerCard.scenario) : "",
    },
    vars: meta.chatVars || (meta.chatVars = {}),
    presetVars,
    features,
    mesExamples: speakerCard && speakerCard.mes_example ? String(speakerCard.mes_example) : "",
    ...stGroupNames(isGroup ? members : null, isGroup ? chatGroup(fsx, meta) : null, charName),
  });

  // the card may send its scenario somewhere else than the preset's Scenario section. A group keeps the preset's place:
  // its scene line and the members' scenarios are one block there.
  const scenarioPlace = isGroup || !(speakerCard && String(speakerCard.scenario || "").trim()) ? null : scenarioPlaceOf(speakerCard);
  const placedScenario = scenarioPlace ? unescapeBraces(expandMacros(String(speakerCard.scenario), mc)) : "";
  // sent once: a preset that writes {{scenario}} into a section of its own gets nothing there
  if (scenarioPlace) mc.card = { ...mc.card, scenario: "" };

  // marker → text (pre-macro). `main` carries no engine default — the preset's
  // own main-prompt entry is the editable home for that text; the character
  // card's system_prompt (when present) wins over it.
  // generationMode "append": every member's card joins the prompt (labeled),
  // not just the speaker's — muted members stay out unless they're speaking.
  const groupCfg = chatGroup(fsx, meta);
  // narrator mode joins the cards the same way; there {{char}} in a card means that card
  const rosterMembers = isGroup && groupCfg && (groupCfg.generationMode === "append" || narrating)
    ? members.filter((m) => !((groupCfg.mutedIds || []).includes(m.id)) || (speaker && m.id === speaker.id))
    : [];
  const ownChar = (c, t) => (narrating && t ? String(t).replace(/\{\{char\}\}/gi, c.name || "") : t);
  // Direction (#496): with a known scene a member who is not in it is one line in the description and nothing elsewhere;
  // the speaker is never cut. Nobody known (no director, no lock): every card whole, as before.
  const dirScene = isGroup && groupCfg ? directionScene(fsx, meta, members, msgs) : null;
  const awayIds = new Set(dirScene ? rosterMembers.filter((m) => !dirScene.present.has(m.id) && !(speaker && m.id === speaker.id)).map((m) => m.id) : []);
  const awayLine = (m) => "[" + m.card.name + "]\n" + m.card.name + " is not in this scene now.";
  const joined = (pick, isDescription) => rosterMembers.map((m) => {
    if (!m.card) return null;
    if (awayIds.has(m.id)) return isDescription ? awayLine(m) : null;
    return pick(m.card) ? "[" + m.card.name + "]\n" + ownChar(m.card, pick(m.card)) : null;
  }).filter(Boolean).join("\n\n");

  const src = { v: 1, parts: [], omitted: [], vars: [] };
  let partKey = null;
  const addPart = (kind, label, text, detail, key) => {
    const s = String(text || "").trim();
    if (s) src.parts.push({ kind, label, text: s, ...(detail ? { detail } : {}), ...(key || partKey ? { key: key || partKey } : {}) });
  };
  const omit = (kind, label, reason, tokens, key) => {
    src.omitted.push({ kind, label, reason, ...(tokens != null ? { tokens } : {}), ...(key || partKey ? { key: key || partKey } : {}) });
  };
  // lorebooks switched off for this chat were never scanned
  for (const k of pbOff) if (k.startsWith("book:")) {
    const id = k.slice(5);
    const scoped = (wi.scope || []).find((s) => s.id === id);
    omit("lorebook", scoped ? scoped.name : id, "off for this chat", undefined, k);
  }
  const addGroupCardPart = (fieldLabel, getter, kind) => {
    for (const m of rosterMembers) {
      if (!m.card) continue;
      // Direction (#496): a member out of the scene is one line in the description and nothing in the other fields
      if (awayIds.has(m.id)) {
        if (fieldLabel === "description") addPart(kind || "card", (m.card.name || m.name || "?") + " · not in this scene", sub(awayLine(m)));
        continue;
      }
      const val = ownChar(m.card, getter(m.card));
      if (val && String(val).trim()) {
        const block = "[" + (m.card.name || m.name || "?") + "]\n" + String(val);
        const bt = sub(block);
        if (bt.trim()) addPart(kind || "card", (m.card.name || m.name || "?") + " · " + fieldLabel, bt);
      }
    }
  };
  // regex scripts — shared machinery (scope/placement/depth gates, studio
  // replace semantics); imported patterns are length-capped there so a bad
  // regex costs a hiccup, not a hang
  const scripts = loadRegexScripts(fsx);
  // only prompt-stage scripts run here: stored rewrites are already baked
  // into the saved text, and preset sections are never regexed
  const rx = (text, placement, depth, hits) => runRegexScripts(scripts, meta, members, text, [placement], depth, mc, "prompt", hits);
  const rxWI = (text) => runRegexScripts(scripts, meta, members, text, ["wi"], null, mc, "prompt");

  const sub = (t) => unescapeBraces(expandMacros(t, mc));
  const subWI = (t) => unescapeBraces(expandMacros(rxWI(t), mc));

  const markers = {
    main: speakerCard && speakerCard.system_prompt && speakerCard.system_prompt.trim()
      ? speakerCard.system_prompt
      : "",
    nsfw: "",
    enhanceDefinitions: "",
    charDescription: rosterMembers.length ? joined((c) => c.description, true) : (speakerCard && speakerCard.description ? speakerCard.description : ""),
    charPersonality: rosterMembers.length ? joined((c) => c.personality) : (speakerCard && speakerCard.personality ? speakerCard.personality : ""),
    // a narrator without a shared scenario carries every member's own
    scenario: speakerCard && speakerCard.scenario ? speakerCard.scenario : narrating ? joined((c) => c.scenario) : "",
    personaDescription: persona && persona.description ? personaFrame(userName, persona.description) : "",
    worldInfoBefore: wi.before.length ? wi.before.join("\n") : "",
    worldInfoAfter: wi.after.length ? wi.after.join("\n") : "",
    // <START> separators become the example-chat marker line — a readable
    // block boundary instead of a literal tag the model might echo back
    dialogueExamples: [
      wi.emBefore.length ? rxWI(wi.emBefore.join("\n")) : "",
      (rosterMembers.length ? joined((c) => c.mes_example) : (speakerCard && speakerCard.mes_example ? speakerCard.mes_example : ""))
        .replace(/<START>/gi, "[Example Chat]"),
      wi.emAfter.length ? rxWI(wi.emAfter.join("\n")) : "",
    ].filter((x) => x.trim()).join("\n"),
    chatHistory: "", // history rides the message array
    postHistory: speakerCard && speakerCard.post_history_instructions ? speakerCard.post_history_instructions : "",
  };

  let groupSceneLine = "";
  // group instructions (who exists, who replies)
  if (isGroup) {
    const roster = members.map((m) => m.name).join(", ");
    const hereRoster = rosterMembers.filter((m) => !awayIds.has(m.id));
    const muted = (groupCfg && groupCfg.mutedIds) || [];
    const awayNames = (dirScene ? members.filter((m) => !dirScene.present.has(m.id) && !(speaker && m.id === speaker.id) && !muted.includes(m.id)) : []).map((m) => m.name);
    const awayText = awayNames.length ? " Not in this scene now: " + awayNames.join(", ") + "." : "";
    groupSceneLine = narrating
      ? "This is a group scene with " + userName + ". Characters: " + hereRoster.map((m) => m.name).join(", ") + "." + awayText + " You narrate the scene and voice these characters: write their actions and dialogue as the scene calls for, not every one of them every time. Give each character's speech its own paragraph and name the character in that paragraph. Never write " + userName + "'s words or actions, unless the preset's instructions say otherwise."
      : "This is a group scene. Participants: " + roster + "." + awayText + " The next reply comes from " + charName + " — write only " + charName + "'s actions and dialogue.";
    // dynamics (interruptions, own goals), the Spotlight line and the members' voice notes follow the scene line
    if (groupCfg) {
      const one = narrating ? null : charName;
      const extra = [groupDynamicsText(groupCfg, one, userName)];
      // Spotlight draws in only those in the scene: an absent member is not pulled back (Direction, #496)
      if (groupCfg.spotlight === true && hereRoster.length) {
        extra.push(spotlightLine(hereRoster, silentTurns(msgs, hereRoster, narrating)));
      }
      groupSceneLine = [groupSceneLine, ...extra].filter(Boolean).join(" ");
      const voiced = rosterMembers.length ? hereRoster : members.filter((m) => speaker && m.id === speaker.id);
      const voices = groupVoicesText(groupCfg, voiced);
      if (voices) groupSceneLine += "\n\n" + voices;
    }
    markers.scenario = (markers.scenario ? markers.scenario + "\n\n" : "") + groupSceneLine;
  }


  // prompt entries → ordered {role, content} parts. The engine builds marker
  // CONTENT (card fields, world info, …) but the preset entry decides the ROLE
  // it is spoken with — every marker except chatHistory (whose turns are
  // inherently user/assistant) carries a switchable system/user/assistant role.
  const normRole = (r) => (r === "user" || r === "assistant" ? r : "system");
  // section groups + conditions ride the studio bag (the full editor preset
  // is stored verbatim); groupId/condition join in by section identifier
  const studioPreset = preset && preset.studio && typeof preset.studio === "object" ? preset.studio : null;
  const bagSections = new Map(
    Array.isArray(studioPreset && studioPreset.sections) ? studioPreset.sections.map((x) => [x && x.id, x]) : [],
  );
  const sectionGroups = new Map(
    Array.isArray(studioPreset && studioPreset.groups) ? studioPreset.groups.filter((g) => g && g.id).map((g) => [g.id, g]) : [],
  );
  // a condition gates its section on a variable (preset choices first, then chat variables):
  // "var" (set + non-empty), "var==value", "var!=value" — anything unparseable is always on
  const condPasses = (cond) => sectionCondPasses(cond, presetVars, meta.chatVars, features);
  // wrap format per group: xml tags or a markdown heading; "none" groups
  // still merge consecutive members into one block
  const groupWrap = (g) => {
    const name = String(g && g.name || "group").trim();
    const tag = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "group";
    if (g && g.wrapFormat === "xml") return { open: "<" + tag + ">", close: "</" + tag + ">" };
    if (g && g.wrapFormat === "markdown") return { open: "## " + name, close: "" };
    return { open: "", close: "" };
  };
  const before = []; // parts above the chat-history position
  const after = [];  // parts below it (post-history instructions)
  const placed = new Set(); // markers the preset placed this turn
  let sawHistory = false;
  const depthInj = [];
  // where a section's text came from (prompt inspector): the card, the persona,
  // the preset's own text, or lorebook entries one by one
  const placedWI = (pos) => {
    for (const e of wi.placed.filter((x) => x.position === pos)) addPart("lorebook", e.book + " · " + e.entry, subWI(e.text), e.why, "book:" + e.bookId);
  };
  const recordPresetSources = (p, t, secName, bagSec) => {
    const own = String(p.content || "").trim();
    if (p.marker && p.identifier === "main") {
      const usedCard = String(markers.main || "").trim() && !(bagSec && bagSec.forbidOverrides);
      addPart(usedCard ? "card" : "preset", usedCard ? cardName + " · system prompt" : presetName + " · " + secName, t);
      return;
    }
    if (p.marker && (p.identifier === "worldInfoBefore" || p.identifier === "worldInfoAfter")) {
      if (own) addPart("preset", presetName + " · " + secName, subWI(own));
      placedWI(p.identifier === "worldInfoBefore" ? "before" : "after");
      return;
    }
    if (p.identifier === "jailbreak" && String(markers.postHistory || "").trim()) { addPart("card", cardName + " · post-history instructions", t); return; }
    if (!p.marker || own) { addPart("preset", presetName + " · " + secName, t); return; }
    if (p.identifier === "dialogueExamples") {
      placedWI("emBefore");
      if (rosterMembers.length) addGroupCardPart("example chat", (c) => c.mes_example ? String(c.mes_example).replace(/<START>/gi, "[Example Chat]") : "", "example");
      else if (speakerCard && speakerCard.mes_example) addPart("example", cardName + " · example chat", sub(String(speakerCard.mes_example).replace(/<START>/gi, "[Example Chat]")));
      placedWI("emAfter");
    } else if (p.identifier === "charDescription") {
      if (rosterMembers.length) addGroupCardPart("description", (c) => c.description);
      else if (speakerCard && speakerCard.description) addPart("card", cardName + " · description", sub(speakerCard.description));
    } else if (p.identifier === "charPersonality") {
      if (rosterMembers.length) addGroupCardPart("personality", (c) => c.personality);
      else if (speakerCard && speakerCard.personality) addPart("card", cardName + " · personality", sub(speakerCard.personality));
    } else if (p.identifier === "scenario") {
      const line = groupSceneLine ? sub(groupSceneLine) : "";
      const at = line ? t.lastIndexOf(line) : -1;
      if (at >= 0) {
        addPart("card", cardName + " · scenario", t.slice(0, at));
        addPart("group", "Group scene", line);
      } else addPart("card", cardName + " · scenario", t);
    } else if (slotOf(p) === "postHistory") {
      if (speakerCard && speakerCard.post_history_instructions) addPart("card", cardName + " · post-history instructions", t);
    } else if (p.identifier === "personaDescription") {
      addPart("persona", "Persona · " + userName, t);
    } else {
      addPart("preset", presetName + " · " + secName, t);
    }
  };
  // rows collect first so CONSECUTIVE same-group sections can merge into one
  // wrapped block; at-depth (absolute) sections never group
  const rows = [];
  let personaFramed = false;
  for (const { p, enabled } of orderedPrompts(preset)) {
    const secName = p.name || p.identifier;
    const secKey = "section:" + p.identifier;
    partKey = secKey;
    if (p.marker && p.identifier === "chatHistory") { if (enabled) sawHistory = true; partKey = null; continue; }
    if (!enabled) { omit("preset", presetName + " · " + secName, "switched off"); continue; }
    if (isOff(secKey)) { omit("preset", presetName + " · " + secName, "off for this chat"); continue; }
    const bagSec = bagSections.get(p.identifier) || null;
    if (!condPasses(bagSec ? bagSec.condition : null)) { omit("preset", presetName + " · " + secName, "condition: " + String(bagSec.condition)); continue; }
    // a section can gate itself to generation types (imported trigger lists;
    // absent/empty = always) — the engine maps its ops onto those types
    const trig = bagSec && Array.isArray(bagSec.injectionTriggers) && bagSec.injectionTriggers.length ? bagSec.injectionTriggers : null;
    if (trig && genTypes && !genTypes.some((g) => trig.includes(g))) { omit("preset", presetName + " · " + secName, "not for this generation: " + trig.join(", ")); continue; }
    if (p.marker) placed.add(p.identifier);
    if (scenarioPlace && p.marker && slotOf(p) === "scenario") { omit("card", cardName + " · scenario", "the card sends it elsewhere"); continue; }
    let raw;
    if (p.marker && p.identifier === "main") {
      // main prompt: the character card's system_prompt wins; the preset's own
      // entry text (where the editable default lives) is the fallback. A main
      // entry marked "forbid overrides" keeps the preset's text instead — the
      // card doesn't get to speak over it.
      raw = String(markers.main || "").trim() && !(bagSec && bagSec.forbidOverrides) ? String(markers.main) : String(p.content || "");
    } else if (p.marker && (p.identifier === "worldInfoBefore" || p.identifier === "worldInfoAfter")) {
      // world-info markers: the entries; the preset's own text is a heading over them
      const own = String(p.content || "").trim();
      const entries = markers[p.identifier] || "";
      raw = own && entries ? own + "\n" + entries : entries;
    } else if (p.identifier === "jailbreak") {
      // an imported SillyTavern post-history entry: the card's own instructions win
      // (as there), {{original}} in them stands for the preset's text
      const own = String(p.content || "");
      const card = String(markers.postHistory || "").trim();
      raw = card ? card.replace(/{{original}}/gi, () => own) : own;
    } else if (p.marker) {
      // other markers: engine-built text, overridable by preset content.
      raw = String(p.content || "").trim() ? String(p.content) : (markers[slotOf(p)] != null ? String(markers[slotOf(p)]) : "");
    } else {
      raw = String(p.content || "");
    }
    const isWIMarker = p.marker && (p.identifier === "worldInfoBefore" || p.identifier === "worldInfoAfter");
    const t = isWIMarker ? subWI(raw) : sub(raw);
    if (!t.trim()) continue;
    recordPresetSources(p, t, secName, bagSec);
    // the sheet went out with its frame (a preset's own text in the marker replaces both), so the reminder follows below
    if (p.identifier === "personaDescription" && p.marker && !String(p.content || "").trim()) personaFramed = true;
    if (p.injection_position === "absolute" && typeof p.injection_depth === "number") {
      depthInj.push({ depth: Math.max(0, Math.floor(p.injection_depth)), role: normRole(p.role), content: t });
    } else {
      rows.push({ role: normRole(p.role), content: t, groupId: bagSec ? (bagSec.groupId || null) : null, afterHistory: sawHistory });
    }
  }
  partKey = null;
  // merge consecutive rows of the same group into one wrapped block
  for (let i = 0; i < rows.length; ) {
    const g = rows[i].groupId;
    if (!g) { (rows[i].afterHistory ? after : before).push({ role: rows[i].role, content: rows[i].content }); i++; continue; }
    let j = i;
    while (j < rows.length && rows[j].groupId === g && rows[j].afterHistory === rows[i].afterHistory) j++;
    const def = sectionGroups.get(g);
    const wrap = groupWrap(def);
    const inner = rows.slice(i, j).map((r) => r.content).join("\n");
    const content = [wrap.open, inner, wrap.close].filter(Boolean).join("\n");
    (rows[i].afterHistory ? after : before).push({ role: rows[i].role, content });
    i = j;
  }

  // world info whose marker the preset does not place is not dropped: it joins
  // the end of the system block (the "why" viewer shows it as placed)
  for (const [id, text] of [["worldInfoBefore", markers.worldInfoBefore], ["worldInfoAfter", markers.worldInfoAfter]]) {
    if (!placed.has(id) && text) {
      before.push({ role: "system", content: subWI(text) });
      const pos = id === "worldInfoBefore" ? "before" : "after";
      for (const e of wi.placed.filter((x) => x.position === pos)) {
        const et = subWI(e.text);
        if (et.trim()) addPart("lorebook", e.book + " · " + e.entry, et, e.why, "book:" + e.bookId);
      }
    }
  }
  if (!placed.has("dialogueExamples")) {
    const em = [...wi.emBefore, ...wi.emAfter];
    if (em.length) {
      before.push({ role: "system", content: subWI(em.join("\n")) });
      for (const e of wi.placed.filter((x) => x.position === "emBefore" || x.position === "emAfter")) {
        const et = subWI(e.text);
        if (et.trim()) addPart("lorebook", e.book + " · " + e.entry, et, e.why, "book:" + e.bookId);
      }
    }
  }

  // data bank: top chunks relevant to the recent text join the system block
  // (term-scored retrieval over enabled files — basic RAG)
  const dbScan = (pendingUserText ? pendingUserText + "\n" : "") + msgs.slice(-4).map((m) => m.text || "").join("\n");
  const extras = [];
  // the card's own place for its scenario; the switch of the preset's Scenario section still turns it off for a chat
  if (scenarioPlace && placedScenario.trim() && !isOff("section:scenario")) {
    const content = "[Scenario]\n" + placedScenario;
    if (scenarioPlace.position === "before-system") before.unshift({ role: scenarioPlace.role, content });
    else if (scenarioPlace.position === "in-chat") depthInj.push({ depth: scenarioPlace.depth, role: scenarioPlace.role, content });
    else extras.push({ role: scenarioPlace.role, content });
    addPart("card", cardName + " · scenario", placedScenario, undefined, "section:scenario");
  }
  // a file scoped to a character goes in when that character speaks; the whole roster only when the reply
  // voices all of them (narrator, append) (#184 P1e)
  const dbCharacterIds = isGroup && !rosterMembers.length && speaker && speaker.id ? [speaker.id] : members.map((m) => m.id);
  const dbInfo = { scoped: [], hidden: 0, sem: null };
  // one character speaks: a snapshot book hides what that character did not witness; a narrator, a roster turn or a request to
  // write the user's own line (impersonate) is not filtered
  const dbSpeaker = !narrating && !rosterMembers.length && charName && !(opts && opts.gen === "impersonate") ? charName : "";
  const dbHits = isOff("databank") ? [] : searchDatabank(fsx, dbScan, 3, { chatId: meta.id, characterIds: dbCharacterIds, chain: chatChain(fsx, meta.id), speaker: dbSpeaker, scanVec: opts && Array.isArray(opts.scanVec) ? opts.scanVec : null, scanModel: opts && opts.scanModel ? String(opts.scanModel) : "" }, dbInfo);
  const dbTrace = [];
  if (isOff("databank")) {
    omit("databank", "Data bank", "off for this chat", undefined, "databank");
  } else if (dbHits.length) {
    // about 8% of the context (chars ~ tokens x 4), never under ~200 tokens:
    // small windows keep room for the story
    const ctxTokens = presetMaxCtx(preset) || 8192;
    let room = Math.max(800, Math.round(ctxTokens * 4 * 0.08));
    const chunks = [];
    for (const h of dbHits) {
      if (room <= 200) break;
      const text = h.text.length > room ? h.text.slice(0, room) + "…" : h.text;
      chunks.push({ fileName: h.fileName, n: h.chunkIndex + 1, text });
      room -= text.length;
    }
    if (chunks.length) {
      const parts = chunks.map((c) => "[" + c.fileName + " #" + c.n + "]\n" + c.text);
      extras.push({ role: "system", content: "[Data bank — retrieved reference material]\n" + parts.join("\n---\n") });
      for (const c of chunks) addPart("databank", c.fileName + " #" + c.n, c.text, undefined, "databank");
    }
    for (let i = chunks.length; i < dbHits.length; i++) {
      const h = dbHits[i];
      omit("databank", h.fileName + " #" + (h.chunkIndex + 1), "over the data bank room", undefined, "databank");
    }
    dbHits.forEach((h, i) => dbTrace.push({ file: h.fileName, n: h.chunkIndex + 1, score: h.score, state: i < chunks.length ? "in" : "room" }));
  }
  // the memory trace (#184 P6): what the Data Bank did for this reply, for a real reply only (a preview must not overwrite it);
  // a few hundred bytes, written once per reply, read by GET /databank/trace
  if (!opts || !opts.dryRun) {
    try {
      if (meta.id && /^[A-Za-z0-9_-]{1,128}$/.test(String(meta.id))) {
        const tfile = "databank-trace/" + meta.id + ".json";
        // the reply before this one moves into `prev` (the last 4 older replies), so the Memory view can look back
        let before = null;
        try { before = JSON.parse(fsx.read(tfile)); } catch { /* none yet */ }
        const prev = before && typeof before === "object" ? [{ ...before, prev: undefined }, ...(Array.isArray(before.prev) ? before.prev : [])].slice(0, 4) : [];
        fsx.write(tfile, JSON.stringify({ at: Date.now(), gen: String((opts && opts.gen) || "send"), off: isOff("databank"), hits: dbTrace.slice(0, 6), scoped: dbInfo.scoped.slice(0, 6), scopedMore: Math.max(0, dbInfo.scoped.length - 6), hidden: dbInfo.hidden, ...(dbInfo.sem ? { sem: dbInfo.sem } : {}), prev }));
        sweepDatabankTraces(fsx);
      }
    } catch { /* read-only: no trace */ }
    // what fired, for the chat's "What fired" panel (#253)
    try { recordFired(fsx, meta.id, String((opts && opts.gen) || "send"), { wi, bank: dbTrace, by: charName }); } catch { /* read-only: no log */ }
  }

  // depth prompts: the speaker's card, or every card that joined the prompt (labeled, {{char}} is that card; nobody who is out
  // of the scene), then the group's own. Before the author's note, so at one depth the chat's note is read later.
  const depthNotes = [];
  for (const m of rosterMembers.length ? rosterMembers : speakerCard ? [{ card: speakerCard }] : []) {
    const note = m.card && !awayIds.has(m.id) ? depthPromptOf(m.card.studio) : null;
    if (!note) continue;
    const text = rosterMembers.length ? "[" + m.card.name + "]\n" + note.text.replace(/\{\{char\}\}/gi, () => macroNameOf(m.card)) : note.text;
    depthNotes.push({ ...note, text, label: m.card.name + " · depth prompt" });
  }
  const groupNote = isGroup ? depthPromptOf(groupCfg) : null;
  if (groupNote) depthNotes.push({ ...groupNote, label: (groupCfg.name || "Group") + " · depth prompt" });
  for (const n of depthNotes) {
    if (isOff("depthPrompt")) { omit("card", n.label, "off for this chat", undefined, "depthPrompt"); continue; }
    const content = sub(n.text);
    if (!content.trim()) continue;
    depthInj.push({ depth: n.depth, role: n.role, content });
    addPart("card", n.label, content, undefined, "depthPrompt");
  }

  // author's note: the object form carries position/depth/role
  // (before-system / after-system / in-chat @ depth); the legacy string form
  // keeps its historical behavior (in-chat depth 4, user role)
  const an = isOff("authorNote") ? null
    : meta.authorNoteObject && typeof meta.authorNoteObject === "object"
    ? meta.authorNoteObject
    : (meta.authorNote && String(meta.authorNote).trim() ? { text: String(meta.authorNote), position: "in-chat", depth: 4, role: "user" } : null);
  if (isOff("authorNote") && (meta.authorNoteObject || (meta.authorNote && String(meta.authorNote).trim()))) {
    omit("note", "Author's note", "off for this chat", undefined, "authorNote");
  }
  // insertion frequency: every N messages (1 = every generation)
  const anFreq = Math.max(1, Math.floor(Number(an && an.frequency)) || 1);
  const anWI = [wi.anTop.length ? subWI(wi.anTop.join("\n")) : "", wi.anBottom.length ? subWI(wi.anBottom.join("\n")) : ""];
  let anPlaced = false;
  if (an && String(an.text || "").trim() && (msgs.length % anFreq === 0 || an.position !== "in-chat")) {
    anPlaced = true;
    const anText = String(an.text);
    const anContent = "[Author's note]\n" + [anWI[0], anText, anWI[1]].filter((x) => x.trim()).join("\n");
    const anRole = an.role === "user" || an.role === "assistant" ? an.role : "system";
    if (an.position === "before-system") before.unshift({ role: anRole, content: anContent });
    else if (an.position === "in-chat") depthInj.push({ depth: injDepth(an.depth, 4), role: anRole, content: anContent });
    else extras.push({ role: anRole, content: anContent });
    for (const e of wi.placed.filter((x) => x.position === "anTop")) {
      const et = subWI(e.text);
      if (et.trim()) addPart("lorebook", e.book + " · " + e.entry, et, e.why, "book:" + e.bookId);
    }
    addPart("note", "Author's note", anText, undefined, "authorNote");
    for (const e of wi.placed.filter((x) => x.position === "anBottom")) {
      const et = subWI(e.text);
      if (et.trim()) addPart("lorebook", e.book + " · " + e.entry, et, e.why, "book:" + e.bookId);
    }
  }
  if (!anPlaced && (anWI[0] || anWI[1])) {
    depthInj.push({ depth: injDepth(an && an.depth, 4), role: "system", content: anWI.filter(Boolean).join("\n") });
    for (const e of wi.placed.filter((x) => x.position === "anTop" || x.position === "anBottom")) {
      const et = subWI(e.text);
      if (et.trim()) addPart("lorebook", e.book + " · " + e.entry, et, e.why, "book:" + e.bookId);
    }
  }
  if (an && String(an.text || "").trim() && !(msgs.length % anFreq === 0 || an.position !== "in-chat")) {
    omit("note", "Author's note", "every " + anFreq + " messages", undefined, "authorNote");
  }
  for (const w of wi.depth) depthInj.push({ depth: w.depth, role: w.role, content: subWI(w.content) });
  for (const e of wi.placed.filter((x) => x.position === "depth")) {
    const et = subWI(e.text);
    if (et.trim()) addPart("lorebook", e.book + " · " + e.entry, et, e.why, "book:" + e.bookId);
  }

  // preset variables in effect
  // a choice shows its picked options' labels, a plain variable its value
  for (const [name, v] of Object.entries(presetVars || {})) {
    const value = v && Array.isArray(v.picks) ? v.picks.map((c) => c.label || c.id).join(", ") : String(v && v.value != null ? v.value : "");
    src.vars.push({ name, value });
  }
  const quietN = (wi.unmatched || []).reduce((n, b) => n + b.n, 0);
  if (quietN) {
    omit("lorebook", quietN + (quietN === 1 ? " entry" : " entries") + ": no key in the scanned text", "did not fire", undefined);
    src.omitted[src.omitted.length - 1].detail = wi.unmatched.map((b) => b.book + ": " + b.n).join(", ").slice(0, 300);
  }
  // lorebook entries considered but not inserted
  const wiOmitted = (wi.skipped || []).concat(wi.blocked || []).slice(0, 200);
  for (const x of wiOmitted) {
    const entry = x.title || "entry";
    const detail = x.detail ? " (" + x.detail + ")" : "";
    omit("lorebook", x.book + " · " + entry, (x.reason || "unknown") + detail, undefined, x.bookId ? "book:" + x.bookId : undefined);
  }

  // history → model messages. Names follow the preset's names-behavior:
  // none never, default only where turns must be told apart (groups),
  // content always prefixes "Name: ", completion rides the message `name`
  // field (the OpenAI wire format carries it; endpoints without it ignore).
  // hide-from-AI (ghost) messages are dropped from the prompt entirely —
  const namesBehavior = (() => {
    const v = preset && preset.studio && preset.studio.namesBehavior;
    return ["none", "default", "content", "completion"].includes(v) ? v : "default";
  })();
  const prefixNames = namesBehavior === "content" || namesBehavior === "completion" || (namesBehavior === "default" && isGroup);
  // the oldest messages leave the prompt once Litopys holds them as chapters and they are older
  // than its recent window; its insert (the Litopys plugin's llmRequest hook) carries them
  let histMsgs = msgs;
  const litLine = litopysLine(msgs);
  // the room the history has: a token estimate against the window, minus the room the reply needs
  // and what the sibling plugins' hooks add later
  const replyReserve = preset && typeof preset.openai_max_tokens === "number" && preset.openai_max_tokens > 0 ? preset.openai_max_tokens : 1024;
  const budget = presetMaxCtx(preset) - replyReserve - hookInsertReserve(fsx, meta.id, meta, presetMaxCtx(preset), opts && opts.ceilings) - 64;
  const msgTokens = (m) => estimateTokens(m.content) + 4;
  const fixedTokens = () => before.concat(extras, after).reduce((a, m) => a + msgTokens(m), 0);
  // Litopys's cut is a ceiling: only as many covered messages leave as the window needs
  const lit = isOff("plugin:litopys") ? { count: 0, scenes: false, ends: [] } : litopysCut(fsx, meta.id, litLine);
  const litCeiling = lit.count;
  const rawTokens = (m) => estimateTokens((prefixNames && m.name ? m.name + ": " : "") + (m.text || "")) + 4;
  const litCut = lit.scenes ? litCeiling : litCeiling > 0
    ? litopysFitCut(litLine, lit.ends, litCeiling, fixedTokens() + litLine.reduce((a, m) => a + rawTokens(m), 0) - budget, rawTokens)
    : 0;
  if (isOff("plugin:litopys")) {
    omit("memory", "Litopys", "off for this chat", undefined, "plugin:litopys");
  } else if (litCut > 0) {
    const gone = new Set(litLine.slice(0, litCut).map((m) => m.id));
    histMsgs = msgs.filter((m) => !gone.has(m.id));
  }
  // a user message that held only [[directions]] has no words of its own: it is no turn of the story
  let visibleHist = histMsgs.filter((m) => (m.role === "user" || m.role === "char") && m.hidden !== true
    && !(m.role === "user" && !String(m.text || "").trim() && Array.isArray(m.directions) && m.directions.length));
  const boardHistory = (cleanPromptBoard(meta.promptBoard) || {}).history || null;
  let lastNCut = false;
  if (boardHistory) {
    const rules = [];
    const beforeFilter = visibleHist.length;
    if (boardHistory.only === "user") { visibleHist = visibleHist.filter((m) => m.role === "user"); rules.push("only the player"); }
    else if (boardHistory.only === "char") { visibleHist = visibleHist.filter((m) => m.role === "char"); rules.push("only the character"); }
    if (boardHistory.lastN > 0) { lastNCut = visibleHist.length > boardHistory.lastN; visibleHist = visibleHist.slice(-boardHistory.lastN); rules.push("last " + boardHistory.lastN); }
    if (boardHistory.thinking === false) {
      const tagPairs = [["<think>", "</think>"], ["<thinking>", "</thinking>"]];
      if (preset && preset.reasoningTags && preset.reasoningTags.open && preset.reasoningTags.close) {
        tagPairs.push([preset.reasoningTags.open, preset.reasoningTags.close]);
      }
      visibleHist = visibleHist.map((m) => {
        let text = m.text;
        let changed = false;
        for (const [open, close] of tagPairs) {
          const re = new RegExp(escapeRegExp(open) + "[\\s\\S]*?" + escapeRegExp(close), "gi");
          if (re.test(text)) { text = text.replace(re, ""); changed = true; }
        }
        if (!changed) return m;
        return { ...m, text: text.trim() };
      });
    }
    if (visibleHist.length < beforeFilter) {
      omit("history", beforeFilter - visibleHist.length + " messages", "history filter: " + rules.join(", "), undefined, "history");
    }
  }
  const histRegex = [];
  const history = visibleHist
    .map((m, i) => {
      const depth = visibleHist.length - 1 - i;
      // a reply's {{char}} is whoever wrote it; a user turn keeps the speaker's
      const hits = [];
      const body = expandMacros(rx(m.text, m.role === "user" ? "user_input" : "ai_output", depth, hits), m.role === "char" && m.name ? { ...mc, charName: m.name } : mc);
      histRegex[i] = hits;
      return {
        role: m.role === "user" ? "user" : "assistant",
        ...(prefixNames && m.name && namesBehavior === "completion" ? { name: m.name } : {}),
        content: prefixNames && m.name ? m.name + ": " + body : body,
      };
    });
  const msgNo = new Map(msgs.map((m, i) => [m, i + 1]));
  const histParts = history.map((h, i) => {
    const m = visibleHist[i];
    const name = m.name || (m.role === "user" ? userName : charName);
    const hits = histRegex[i] && histRegex[i].length ? "regex: " + histRegex[i].join(", ") : undefined;
    return ["history", name + " · #" + (msgNo.get(m) || i + 1), h.content, hits, "history"];
  });
  if (isOff("plugin:relations")) {
    omit("dashboard", "Relationship dashboard", "off for this chat", undefined, "plugin:relations");
  }
  if (isOff("plugin:said")) {
    omit("dashboard", "What characters said", "off for this chat", undefined, "plugin:said");
  }
  if (isOff("plugin:journal")) {
    omit("dashboard", "Character journal", "off for this chat", undefined, "plugin:journal");
  }
  if (isOff("plugin:cardhabits")) {
    omit("memory", "Character habits", "off for this chat", undefined, "plugin:cardhabits");
  }
  if (isOff("plugin:cardgrowth")) {
    omit("memory", "Character growth", "off for this chat", undefined, "plugin:cardgrowth");
  }
  if (isOff("plugin:recollections")) {
    omit("memory", "What the characters remember", "off for this chat", undefined, "plugin:recollections");
  }
  if (isOff("plugin:verbatim")) {
    omit("memory", "Earlier, word for word", "off for this chat", undefined, "plugin:verbatim");
  }
  if (isOff("plugin:presence")) {
    omit("memory", "Messages a speaker was not present for", "off for this chat", undefined, "plugin:presence");
  }
  const memoryTaken = (k) => !!(meta.memory && typeof meta.memory === "object" && meta.memory[k] === true);
  if (memoryTaken("persona") && isOff("plugin:personamemory")) {
    omit("memory", "Persona memory", "off for this chat", undefined, "plugin:personamemory");
  }
  if (memoryTaken("world") && isOff("plugin:worldmemory")) {
    omit("memory", "World memory", "off for this chat", undefined, "plugin:worldmemory");
  }
  if (litCut > 0) {
    omit("memory", litCut + " messages kept as Litopys chapters", lit.scenes ? "whole scenes the chapters hold; the Litopys insert carries them" : "the window has no room for them; the Litopys insert carries them", undefined, "history");
  }

  // compact chat history: the visible chat collapses into ONE message of the
  // chosen role, turns labeled by per-role prefixes so speakers stay
  // distinguishable. For endpoints that bill per message or trip over long
  // role alternations. \n escapes in the fields are real newlines.
  const chCfg = preset && preset.studio && typeof preset.studio.compactHistory === "object" ? preset.studio.compactHistory : null;
  const compactOn = !!(chCfg && chCfg.enabled === true && history.length > 0);
  // the newest turn as it stands in the request, for the shape the hooks' notes are put into (Molfar.Vertep#702)
  let lastTurnText = history.length ? String(history[history.length - 1].content || "") : "";
  // the player's own words when they are the newest turn, "" when a reply is: merged with a section of the preset nobody can tell them apart
  const newestIsUser = history.length > 0 && history[history.length - 1].role === "user" ? lastTurnText : "";
  if (compactOn && history.length > 0) {
    const sep = chCfg.separator === "space" ? " " : chCfg.separator === "newline" ? "\n" : "\n\n";
    const unesc = (s) => String(s == null ? "" : s).replace(/\\n/g, "\n");
    const body = history.map((h, i) => {
      const isUser = h.role === "user";
      const ctx = { ...mc, charName: (visibleHist[i] && visibleHist[i].name) || charName };
      const pre = expandMacros(unesc(isUser ? chCfg.userPrefix : chCfg.charPrefix), ctx);
      const suf = expandMacros(unesc(isUser ? chCfg.userSuffix : chCfg.charSuffix), ctx);
      if (i === history.length - 1) lastTurnText = pre + h.content + suf;
      return pre + h.content + suf;
    }).join(sep);
    const role = chCfg.role === "user" || chCfg.role === "system" ? chCfg.role : "assistant";
    history.length = 0;
    history.push({ role, content: body });
  }

  // context trimming against the same budget, for what the Litopys cut did not already free
  // what fell out is reported: automatic compaction fires on it
  let trimmed = 0;
  let removedTokens = 0;
  let histTokens = history.reduce((a, m) => a + msgTokens(m), 0);
  while (fixedTokens() + histTokens > budget && history.length > 1) {
    const tk = msgTokens(history[0]);
    removedTokens += tk;
    histTokens -= tk;
    history.splice(0, 1);
    trimmed++;
  }
  if (trimmed > 0) omit("history", trimmed + " oldest messages", "over the context budget", removedTokens, "history");
  // the history is down to its last message and the prompt still does not fit: the window is too small for what is always
  // sent (card, lorebook, inserts) plus the room kept for the reply. The turn goes on with what fits; the client says so
  // and names the ways out (a bigger window, a smaller max output, fewer inserts)
  const needTokens = fixedTokens() + histTokens;
  const tooSmall = needTokens > budget
    ? { window: presetMaxCtx(preset), need: needTokens, budget: Math.max(0, budget), reply: replyReserve, windowKnown: !!(preset && preset.openai_max_context) }
    : null;
  // where the verbatim history really starts, for the Litopys insert: it carries a chapter for every
  // message before it that a chapter covers, however the window forced the cut (a compacted history
  // is one message: nothing to say)
  if (!opts || opts.dryRun !== true) {
    try {
      if (litLine.length) {
        const first = visibleHist[trimmed];
        // nothing trimmed by the window: the history starts where Litopys's own cut left it. Leading messages that are no turn of
        // the story (a [[direction]] alone, a hidden one) are not "forgotten", so the chat shows no out-of-context divider for them
        // The chat's own "last N messages" filter drops the ones before them as the window would (#690)
        const at = trimmed === 0 && !lastNCut ? Math.min(litCut > 0 ? litCut : 0, litLine.length) : first ? litLine.findIndex((m) => m.id === first.id) : litLine.length;
        const count = at < 0 ? 0 : at;
        // `hist`: the id and a hash of each history message as it stands in the prompt, so the Litopys hook can tell which
        // of the request's messages are which turns of the chat (the presence cut, #289); a message it cannot find stays
        const hist = compactOn ? [] : history.slice(0, 400).map((h, i) => ({ id: visibleHist[trimmed + i] ? visibleHist[trimmed + i].id : null, h: promptHash(h.role, h.content) }));
        fsx.write("litopys/prompt-cut/" + meta.id + ".json", JSON.stringify({ count, upTo: count > 0 ? litLine[count - 1].id : null, ...(isOff("plugin:litopys") ? { off: true } : {}), hist }));
      }
    } catch { /* the insert then uses the recent window alone */ }
  }
  // a compacted history is one message: its turns stay substrings of it and nothing was trimmed
  for (const hp of histParts.slice(compactOn ? 0 : trimmed)) addPart(...hp);

  // utility prompts (preset-level, blank = off):
  //  - new-chat marker rides at the very top of a freshly started chat
  //  - group nudge rides at depth 0, naming this turn's speaker
  const util = (preset && preset.utilityPrompts) || {};
  const lead = [...before, ...extras];
  const newChatTxt = String(util.newChat || "").trim();
  // "freshly started" = no generated replies yet (the greeting may exist, and
  // the first user turn is already staged) — a history-length check can never
  // see this, every send has at least greeting + user
  if (newChatTxt && msgs.filter((x) => x.role === "char").length <= 1) {
    const newChatContent = sub(newChatTxt);
    lead.push({ role: "system", content: newChatContent });
    addPart("utility", "New chat marker", newChatContent);
  }
  const groupNudgeTxt = String(util.groupNudge || "").trim();
  if (isGroup && groupNudgeTxt) {
    const nudgeContent = sub(groupNudgeTxt).replace(/\{\{name\}\}/g, charName);
    depthInj.push({ depth: 0, role: "system", content: nudgeContent });
    addPart("group", "Group nudge", nudgeContent);
  }
  // Only for a reply: an impersonation writes the player's own line, which may use the whole sheet.
  if (personaFramed && (!opts || opts.gen !== "impersonate")) {
    const reminder = personaReminder(userName);
    depthInj.push({ depth: 0, role: "system", content: reminder });
    addPart("persona", "Persona · who knows it", reminder);
  }
  // Stage directions: the [[...]] the player wrote in the newest message, for the reply to it (and its swipes).
  // Pushed before the hint, so a hint typed at a regenerate is still read last. A player's impersonation is not a reply.
  if (!opts || opts.gen !== "impersonate") {
    const lastUserMsg = [...msgs].reverse().find((m) => m.role === "user" && m.hidden !== true);
    // an empty send (or the group's own auto turn) after a reply is a new turn with nothing said: the direction was for the
    // reply it already got, and a "Time skip: 3 days" must not jump again
    const spent = !!opts && (opts.gen === "send" || opts.gen === "preview") && msgs.length > 0 && msgs[msgs.length - 1].role !== "user";
    const sdirs = lastUserMsg && !spent ? messageDirections(lastUserMsg) : [];
    if (sdirs.length) {
      if (isOff("stageDirections")) {
        omit("utility", "Stage directions", "off for this chat", undefined, "stageDirections");
      } else {
        const sdRole = preset && preset.studio && preset.studio.stageDirectionsRole === "user" ? "user" : "system";
        const sdContent = stageDirectionsBlock(sdirs, sdRole);
        depthInj.push({ depth: 0, role: sdRole, content: sdContent });
        addPart("utility", "Stage directions", sdContent, sdRole === "user" ? "as a user message" : undefined, "stageDirections");
      }
    }
  }
  // Regenerate with a hint: a direction for this one reply, read last, never saved
  const hint = opts && typeof opts.guidance === "string" ? opts.guidance.trim().slice(0, 2000) : "";
  if (hint) {
    const hintContent = "[Direction for this reply only: " + hint + "]";
    depthInj.push({ depth: 0, role: "system", content: hintContent });
    addPart("utility", "Hint for this reply", hintContent);
  }

  // Depth injections (author's note, world info at a depth, the group nudge,
  // absolute-position sections) live INSIDE the chat history: depth N means
  // "N turns from the newest", depth 0 means "after the last turn". They must
  // not count past the history into the post-history block — an instruction
  // meant to be the last thing the model reads stays last.
  // Within one depth the roles stack system-closest-to-the-reply, so the
  // strongest instruction is the one the model reads most recently.
  const ROLE_RANK = { assistant: 0, user: 1, system: 2 };
  const byDepth = new Map();
  for (const d of depthInj) {
    if (!byDepth.has(d.depth)) byDepth.set(d.depth, []);
    byDepth.get(d.depth).push({ role: d.role, content: d.content });
  }
  for (const dep of Array.from(byDepth.keys()).sort((a, b) => b - a)) {
    const group = byDepth.get(dep);
    // stable sort by role rank: same-role entries keep collection order
    group.forEach((g, i) => { g._i = i; });
    group.sort((a, b) => (ROLE_RANK[a.role] - ROLE_RANK[b.role]) || (a._i - b._i));
    const idx = Math.max(0, history.length - dep);
    history.splice(idx, 0, ...group.map((g) => ({ role: g.role, content: g.content })));
  }

  // history lands at its marker position (end of the prompt when unplaced)
  const messages = sawHistory ? [...lead, ...history, ...after] : [...lead, ...after, ...history];

  // Assistant prefill (the "start reply with" seed): when the LAST entry of the
  // prompt chain is an assistant-role preset section, it is not an injection —
  // it becomes the seed of the reply (sent as a trailing assistant turn, the
  // model continues from it, the committed message starts with it). The
  // samplers' assistantPrefill field does the same when no section claims it.
  let assistantPrefill = "";
  const lastPart = messages[messages.length - 1];
  if (lastPart && lastPart.role === "assistant" && after.length > 0 && after[after.length - 1] === lastPart) {
    assistantPrefill = lastPart.content;
    messages.pop();
  } else if (S && typeof S.assistantPrefill === "string" && S.assistantPrefill.trim()) {
    assistantPrefill = S.assistantPrefill;
  }

  // Compact system messages: consecutive SYSTEM entries (the system prompt,
  // depth-injected notes, world info) merge into one denser block. Chat
  // turns stay separate — merging user/assistant pairs is post-processing's
  // job, not this switch's.
  if (preset && preset.studio && preset.studio.squashSystemMessages) {
    const squashed = [];
    for (const m of messages) {
      const last = squashed[squashed.length - 1];
      if (m.role === "system" && last && last.role === "system") last.content = last.content + "\n" + m.content;
      else squashed.push({ ...m });
    }
    messages.length = 0;
    messages.push(...squashed);
  }

  // Prompt post-processing: a STRUCTURAL transform of the assembled list for
  // endpoints that mishandle repeated roles — merge collapses consecutive
  // same-role entries, semi also forces mid-prompt system entries to user,
  // strict adds a leading user turn after the system block, single folds
  // everything into one user message. No model, no rewrite — structure only.
  // prompt board: the ordered list of things a chat can switch
  const board = [];
  for (const { p, enabled } of orderedPrompts(preset)) {
    if (p.marker && p.identifier === "chatHistory") {
      board.push({ key: "history", label: "Chat history", kind: "history", state: isOff("history") ? "off" : "on" });
      continue;
    }
    const secKey = "section:" + p.identifier;
    const bagSec = bagSections.get(p.identifier) || null;
    const trig = bagSec && Array.isArray(bagSec.injectionTriggers) && bagSec.injectionTriggers.length ? bagSec.injectionTriggers : null;
    let state = "on";
    if (isOff(secKey)) state = "off";
    else if (!enabled) state = "preset-off";
    else if (!condPasses(bagSec ? bagSec.condition : null)) state = "condition";
    else if (trig && genTypes && !genTypes.some((g) => trig.includes(g))) state = "not-this-generation";
    const kind = p.identifier === "main" ? "main"
      : ["charDescription", "charPersonality", "scenario", "postHistory"].includes(slotOf(p)) ? "card"
      : p.identifier === "personaDescription" ? "persona"
      : ["worldInfoBefore", "worldInfoAfter"].includes(p.identifier) ? "lorebook"
      : p.identifier === "dialogueExamples" ? "example" : "preset";
    board.push({ key: secKey, label: p.name || p.identifier, kind, state });
  }
  for (const b of wi.scope || []) {
    board.push({ key: "book:" + b.id, label: b.name, kind: "lorebook", state: isOff("book:" + b.id) ? "off" : "on" });
  }
  const anHas = !!(meta.authorNoteObject || (meta.authorNote && String(meta.authorNote).trim()));
  board.push({ key: "databank", label: "Data bank", kind: "databank", state: isOff("databank") ? "off" : "on" });
  board.push({ key: "authorNote", label: "Author's note", kind: "note", state: isOff("authorNote") ? "off" : anHas ? "on" : "empty" });
  // a row only where there is something to switch
  if (depthNotes.length || isOff("depthPrompt")) board.push({ key: "depthPrompt", label: "Depth prompt", kind: "card", state: isOff("depthPrompt") ? "off" : "on" });
  {
    const lastU = [...msgs].reverse().find((m) => m.role === "user" && m.hidden !== true);
    board.push({ key: "stageDirections", label: "Stage directions", kind: "note", state: isOff("stageDirections") ? "off" : lastU && messageDirections(lastU).length ? "on" : "empty" });
  }
  board.push({ key: "plugin:litopys", label: "Litopys", kind: "memory", state: isOff("plugin:litopys") ? "off" : "on" });
  board.push({ key: "plugin:relations", label: "Relationship dashboard", kind: "dashboard", state: isOff("plugin:relations") ? "off" : "on" });
  board.push({ key: "plugin:said", label: "What characters said", kind: "dashboard", state: isOff("plugin:said") ? "off" : "on" });
  board.push({ key: "plugin:journal", label: "Character journal", kind: "dashboard", state: isOff("plugin:journal") ? "off" : "on" });
  board.push({ key: "plugin:cardhabits", label: "Character habits", kind: "memory", state: isOff("plugin:cardhabits") ? "off" : "on" });
  board.push({ key: "plugin:cardgrowth", label: "Character growth", kind: "memory", state: isOff("plugin:cardgrowth") ? "off" : "on" });
  board.push({ key: "plugin:recollections", label: "What the characters remember", kind: "memory", state: isOff("plugin:recollections") ? "off" : "on" });
  // the word-for-word passages are on by default: their switch shows unless the Library setting is off
  try {
    if ((readJsonFile(fsx, "litopys/config.json") || {}).verbatim !== false) board.push({ key: "plugin:verbatim", label: "Earlier, word for word", kind: "memory", state: isOff("plugin:verbatim") ? "off" : "on" });
  } catch {}
  // the presence cut (#289): a group's replies by default, a card chat only when the Library setting says "all"
  try {
    const mode = (readJsonFile(fsx, "litopys/config.json") || {}).presenceCut;
    if (mode !== "off" && (mode === "all" || meta.groupId)) board.push({ key: "plugin:presence", label: "Messages a speaker was not present for", kind: "memory", state: isOff("plugin:presence") ? "off" : "on" });
  } catch {}
  // persona and world memory reach a chat only when the chat took them in (meta.memory.persona / .world): the rows
  // show once it did, and their switch then only mutes them
  if (memoryTaken("persona")) board.push({ key: "plugin:personamemory", label: "Persona memory", kind: "memory", state: isOff("plugin:personamemory") ? "off" : "on" });
  if (memoryTaken("world")) board.push({ key: "plugin:worldmemory", label: "World memory", kind: "memory", state: isOff("plugin:worldmemory") ? "off" : "on" });
  // the World DM's events, only where its level sends any (its world book is a book row above)
  const worldLevel = (() => { try { const w = JSON.parse(fsx.read("world/state/" + meta.id + ".json")); return w && w.settings ? w.settings.level : ""; } catch { return ""; } })();
  if (["living", "director", "antagonist", "anime", "fanservice", "chaos"].includes(worldLevel)) {
    board.push({ key: "plugin:world", label: "World DM events", kind: "plugin", state: isOff("plugin:world") ? "off" : "on" });
  }
  // news from off screen, only while Meanwhile is on and may send any
  try {
    const mw = readJsonFile(fsx, "meanwhile/config.json") || {};
    if (mw.enabled === true && mw.news !== "never") board.push({ key: "plugin:meanwhile", label: "News from off screen", kind: "plugin", state: isOff("plugin:meanwhile") ? "off" : "on" });
  } catch {}
  src.board = board;
  // the feature flags (#237): each one, whether it is on here and whether the preset's text asks for it
  {
    const used = presetFeatureNames(preset);
    src.features = FEATURE_NAMES.map((name) => ({ name, on: features[name] === true, used: used.includes(name) }));
  }

  const pp = preset && preset.studio && preset.studio.promptPostProcessing;
  if (pp && pp.enabled === true && pp.mode && pp.mode !== "none") {
    let list = messages.slice();
    if (pp.mode === "single") {
      list = [{ role: "user", content: list.map((m) => m.content).filter(Boolean).join("\n\n") }];
    } else {
      const mergePass = (src) => {
        const merged = [];
        for (const m of src) {
          const last = merged[merged.length - 1];
          if (last && last.role === m.role && m.content) last.content = last.content + "\n\n" + m.content;
          else merged.push({ ...m });
        }
        return merged;
      };
      list = mergePass(list);
      if (pp.mode === "semi" || pp.mode === "strict") {
        for (let i = 1; i < list.length; i++) {
          if (list[i].role === "system") list[i] = { ...list[i], role: "user" };
        }
      }
      if (pp.mode === "strict") {
        if (list.length && list[0].role === "system" && (list.length === 1 || list[1].role !== "user")) {
          list.splice(1, 0, { role: "user", content: "Let's get started." });
        } else if (list.length && list[0].role !== "system" && list[0].role !== "user") {
          list.unshift({ role: "user", content: "Let's get started." });
        }
        list = mergePass(list);
      }
    }
    messages.length = 0;
    messages.push(...list);
  }
  // The hooks add their notes after this, so the last of them (plugins/agents) puts the shape right once more (Molfar.Vertep#702):
  // the mode, and how the newest turn begins where the history is one message, so a note goes before that turn, not above the chat
  const ppMode = pp && pp.enabled === true && pp.mode && pp.mode !== "none" ? pp.mode : null;
  const newestTurn = lastTurnText && messages.some((m) => m.role !== "system" && String(m.content).lastIndexOf(lastTurnText) > 0) ? lastTurnText : null;
  const shape = ppMode || (compactOn && newestTurn) ? { user: newestIsUser, ...(ppMode ? { mode: ppMode } : {}), ...((ppMode === "single" || compactOn) && newestTurn ? { last: newestTurn } : {}) } : null;
  // the prefill rides as the FINAL turn — after squash, so it stays separate
  if (assistantPrefill) {
    addPart("prefill", "Assistant prefill", assistantPrefill);
    messages.push({ role: "assistant", content: assistantPrefill });
  }

  // sampler (kernel GenerateRequest.presetParams). The classic numerics ride
  // the top-level preset keys; everything else lives in the studio bag
  // and maps to standard OpenAI body keys (seed/stop/logit_bias) or the
  // llama.cpp/kobold textgen keys (enabled-only — an "off"
  // sampler must not add unknown params to a strict endpoint).
  const params = {};
  for (const [k, alias] of [["top_p", "top_p"], ["top_k", "top_k"], ["min_p", "min_p"], ["repetition_penalty", "rep_pen"], ["frequency_penalty", "frequency_penalty"], ["presence_penalty", "presence_penalty"]]) {
    const v = preset ? preset[k] : undefined;
    const v2 = preset ? preset[alias] : undefined;
    if (typeof v === "number") params[k] = v;
    else if (typeof v2 === "number") params[k] = v2;
  }
  // imported presets carry the wider textgen sampler set; each key rides the
  // body only when the preset sets it (keep in sync with the importer's sweep)
  const extraNum = [
    "top_a", "typical_p", "eta_cutoff", "epsilon_cutoff", "repetition_penalty_range",
    "no_repeat_ngram_size", "penalty_alpha", "guidance_scale", "negative_prompt_scale",
    "smoothing_factor", "smoothing_curve", "dry_multiplier", "dry_base", "dry_allowed_length",
    "dry_last_n", "xtc_probability", "xtc_threshold", "dynatemp_min", "dynatemp_max",
    "dynatemp_exponent", "mirostat_mode", "mirostat_tau", "mirostat_eta", "temperature_last",
  ];
  if (preset) {
    for (const k of extraNum) if (typeof preset[k] === "number") params[k] = preset[k];
    for (const k of ["temperature_last", "skip_special_tokens", "ban_eos_token", "add_bos_token"]) if (typeof preset[k] === "boolean") params[k] = preset[k];
    if (typeof preset.negative_prompt === "string" && preset.negative_prompt.trim()) params.negative_prompt = preset.negative_prompt;
    if (typeof preset.seed === "number" && preset.seed >= 0) params.seed = preset.seed;
  }
  if (S) {
    const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    if (num(S.seed) != null && S.seed >= 0) params.seed = S.seed;
    if (Array.isArray(S.stopStrings) && S.stopStrings.filter((x) => typeof x === "string" && x).length) {
      // macros expand in stop strings ("\n{{user}}:" → "\nDaisy:")
      params.stop = S.stopStrings.filter(Boolean).map((x) => sub(x));
    }
    if (Array.isArray(S.logitBias) && S.logitBias.length) {
      const lb = {};
      for (const e of S.logitBias) {
        const id = parseInt(e && e.token, 10);
        const b = num(e && e.bias);
        if (Number.isFinite(id) && b != null) lb[String(id)] = b;
      }
      if (Object.keys(lb).length) params.logit_bias = lb;
    }
  }
  // compact history's stop string: halts the model the moment it starts the
  // user's next turn (the default is the user prefix), so a compacted
  // assistant-role history stays the model's own output
  if (compactOn && chCfg && String(chCfg.stopString || "").trim()) {
    const stopTxt = sub(String(chCfg.stopString).replace(/\\n/g, "\n"));
    if (stopTxt && !(params.stop || []).includes(stopTxt)) params.stop = [...(params.stop || []), stopTxt];
  }
  // verbosity rides the raw request body through the sampling passthrough:
  // OpenAI-compatible endpoints forward it (models with the control act on
  // it, e.g. gpt-5-style verbosity), every other adapter ignores unknown
  // keys. Auto sends nothing at all.
  const verb = preset && preset.studio && typeof preset.studio.verbosity === "string"
    && ["low", "medium", "high"].includes(preset.studio.verbosity) ? preset.studio.verbosity : null;
  if (verb) params.verbosity = verb;
  const presetParams = {
    ...(preset && typeof preset.temperature === "number" ? { temperature: preset.temperature } : {}),
    ...(preset && typeof preset.openai_max_tokens === "number" && preset.openai_max_tokens > 0 ? { max_tokens: preset.openai_max_tokens } : {}),
    ...(Object.keys(params).length ? { params } : {}),
  };

  return {
    // role-carrying messages only — system-role entries ride the array in
    // order and the transport hoists them into the provider system prompt
    messages,
    presetParams,
    sources: src,
    // a utility prompt (Write for me, the continue nudge) expanded like the preset's sections: the chat's picks,
    // the variables the sections set, the feature flags (#237); never written back to the chat's variables
    expandUtility: (t) => expandMacros(String(t || ""), { ...mc, vars: { ...(mc.vars || {}) } }),
    ...(shape ? { shape } : {}),
    ...(assistantPrefill ? { assistantPrefill } : {}),
    ...(preset && typeof preset.reasoning === "string" && preset.reasoning !== "off" ? { reasoning: preset.reasoning } : {}),
    ...(preset && preset.reasoningTags && preset.reasoningTags.open && preset.reasoningTags.close ? { reasoningTags: preset.reasoningTags } : {}),
    ...(preset && typeof preset.thinkingBudget === "number" && preset.thinkingBudget > 0 ? { thinkingBudget: preset.thinkingBudget } : {}),
    ...promptFormatOf(preset),
    presetName: preset && preset.name ? preset.name : "default",
    // 0.9.2: by default the model's parameters win in the engine; this preset switch lets its own win
    ...(preset && preset.samplers_override_model === true ? { paramsSource: "request" } : {}),
    trimmed,
    ...(tooSmall ? { tooSmall } : {}),
    // the context window this prompt was budgeted against, for hooks that size what they add
    contextTokens: presetMaxCtx(preset),
  };
}

/** The preset's text completion format, when it overrides the connection:
 *  a format id, "auto", or the custom markers. Chat completion connections
 *  ignore it. */
function promptFormatOf(preset) {
  const pf = preset && preset.studio && preset.studio.promptFormat;
  if (!pf || typeof pf.use !== "string" || pf.use === "connection") return {};
  if (pf.use !== "custom") return { promptFormat: pf.use };
  return pf.custom && typeof pf.custom === "object" ? { promptFormat: pf.custom } : {};
}

// Same rule as src/lib/talkativeness.ts (the group editor shows it): keep the two in step.
const TALK_UP = [
  "talkative", "chatty", "outgoing", "extrovert", "loud", "bubbly", "energetic", "cheerful", "boisterous", "sociable",
  "gossip", "witty", "playful", "flirt", "bold", "brash", "confident", "impulsive", "hyperactive", "enthusiastic",
  "балакуч", "говірк", "галасл", "весел", "енергійн", "товариськ", "комунікабел", "зухвал", "жартівлив", "грайлив", "запальн",
  "болтлив", "разговорчив", "общительн", "громк", "шумн", "энергичн", "жизнерадост", "дерзк", "кокетлив", "игрив", "вспыльчив",
];
const TALK_DOWN = [
  "shy", "quiet", "reserved", "introvert", "silent", "taciturn", "timid", "aloof", "stoic", "withdrawn", "laconic",
  "reticent", "unsociable", "soft-spoken", "mute", "brooding", "cold",
  "мовчазн", "сором", "тих", "стриман", "замкнут", "небагатослів", "лаконічн", "нетовариськ", "відсторонен", "похмур",
  "застенчив", "молчалив", "сдержан", "нелюдим", "робк", "неразговорчив", "необщительн", "отстранен", "угрюм", "немногослов",
];
/** How talkative the card's text makes a character, 0.15..0.9. */
export function guessTalkativeness(text) {
  const words = String(text ?? "").toLowerCase().replace(/[’ʼ']/g, "").split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
  const hits = (stems) => new Set(stems.filter((s) => words.some((w) => w.startsWith(s.replace(/'/g, ""))))).size;
  const n = 0.5 + 0.1 * (hits(TALK_UP) - hits(TALK_DOWN));
  return Math.round(Math.min(0.9, Math.max(0.15, n)) * 100) / 100;
}
/** How readily a member speaks up unprompted, 0..1: the group's setting for this member, else the
 *  card's talkativeness, else a guess from the card's text. A card's 0.5 counts as unset: SillyTavern
 *  writes it into every card, so every member used to weigh the same. */
export function talkativeness(card) {
  if (card && card.__talkSet && Number.isFinite(Number(card.extensions && card.extensions.talkativeness))) return Number(card.extensions.talkativeness);
  const raw = card && ((card.extensions && card.extensions.talkativeness) ?? card.talkativeness);
  const n = Number(raw);
  if (raw != null && raw !== "" && Number.isFinite(n) && n !== 0.5) return Math.min(1, Math.max(0, n));
  return guessTalkativeness(card ? [card.description, card.personality].filter((x) => typeof x === "string").join("\n") : "");
}
/** Does the text address this member? The whole name, or any word of it
 *  with 3+ letters, matched as a whole word. Returns the first position, or -1. */
function mentionAt(text, name) {
  let at = -1;
  const full = String(name || "").toLowerCase().trim();
  const words = [full, ...full.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3)];
  for (const w of words) {
    if (!w) continue;
    const m = new RegExp("(^|[^\\p{L}\\p{N}])" + esc(w) + "(?=$|[^\\p{L}\\p{N}])", "u").exec(text);
    if (m && (at < 0 || m.index < at)) at = m.index;
  }
  return at;
}
/** Spotlight (Molfar.Vertep#294): each silent turn adds SPOTLIGHT_STEP to a member's weight, up to SPOTLIGHT_CAP
 *  turns; in a group where one reply voices several members, a present member quiet for SPOTLIGHT_NOTE turns or
 *  more gets one line asking the model to draw them in. */
const SPOTLIGHT_STEP = 0.25;
const SPOTLIGHT_CAP = 6;
const SPOTLIGHT_NOTE = 6;
/** How many replies each member has been quiet for, Map(id -> n). A reply by a member's own card counts as
 *  spoken; a narrator reply (one voice for everyone) counts for a member whose name it mentions. Greetings
 *  and pictures are not turns. At most `scan` replies are looked at in narrator mode, where each costs a regex. */
export function silentTurns(msgs, members, narrating, scan = 8) {
  const replies = (Array.isArray(msgs) ? msgs : []).filter((m) => m && m.role === "char" && !m.picture && !m.greeting);
  const out = new Map();
  for (const mem of members) {
    let n = 0;
    const limit = narrating ? Math.min(scan, replies.length) : replies.length;
    for (let i = replies.length - 1; i >= replies.length - limit; i--) {
      const r = replies[i];
      const spoke = narrating ? mentionAt(String(r.text || "").toLowerCase(), mem.name) >= 0 : r.charId === mem.id;
      if (spoke) break;
      n++;
    }
    out.set(mem.id, n);
  }
  return out;
}
/** The Spotlight line for a narrator or append group, "" when nobody has been quiet long enough (at most two names). */
export function spotlightLine(members, silent) {
  const quiet = members.map((m) => ({ name: m.name, n: silent.get(m.id) || 0 })).filter((x) => x.n >= SPOTLIGHT_NOTE).sort((a, b) => b.n - a.n).slice(0, 2);
  return quiet.map((x) => x.name + " has been quiet for " + x.n + " turns; give them a natural way into the scene.").join(" ");
}
/** The group's dynamics lines (interruptions, own goals) for the scene text. `one` = the one character who
 *  writes this reply (swap, append); null = a single reply voices everyone (narrator). */
export function groupDynamicsText(g, one, userName) {
  const dial = (v) => (v === "can" || v === "should" ? v : "off");
  const b = dial(g && g.banter);
  const p = dial(g && g.pushback);
  const out = [];
  if (b !== "off") {
    out.push(one
      ? one + " " + b + " cut in on what others say, talk over them, or ignore a question entirely when it fits their personality (show a cut-off line with a dash). A group conversation " + (b === "should" ? "should feel chaotic and realistic." : "can feel chaotic and realistic when the scene calls for it.")
      : "Characters " + b + " interrupt each other, talk over one another, or ignore questions entirely when it fits their personality (show a cut-off line with a dash). Group conversations " + (b === "should" ? "should feel chaotic and realistic." : "can feel chaotic and realistic when the scene calls for it."));
  }
  if (p !== "off") {
    const act = (p === "should" ? "" : "can ") + "object, bargain, or refuse outright";
    out.push(one
      ? one + " acts on their own goals and values. When a plan goes against who they are, they " + act + ", even if it creates tension with " + userName + "."
      : "Characters act on their own goals and values. When a plan goes against who they are, they " + act + ", even if it creates tension with " + userName + ".");
  }
  return out.join(" ");
}
/** A member's voice notes in this group, cleaned: up to 2 speech habits and 5 sample lines. */
export function cleanVoice(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const list = (a, max, len) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, len)).slice(0, max) : []);
  const quirks = list(v.quirks, 2, 120);
  const lines = list(v.lines, 5, 240);
  return quirks.length || lines.length ? { quirks, lines } : null;
}
/** The voices block: what each of these members sounds like in this group (one line per member), "" when none has notes. */
export function groupVoicesText(g, voiced) {
  const rows = [];
  for (const m of voiced) {
    const ms = g && g.memberSettings && typeof g.memberSettings === "object" ? g.memberSettings[m.id] : null;
    const v = cleanVoice(ms && ms.voice);
    if (!v) continue;
    rows.push(m.name + (v.quirks.length ? ". Habits: " + v.quirks.join("; ") + "." : ".") + (v.lines.length ? " Sounds like: " + v.lines.map((l) => "\"" + l + "\"").join(" / ") : ""));
  }
  return rows.length ? "[Voices: each character keeps their own vocabulary and rhythm; never give two of them the same turns of phrase.]\n" + rows.join("\n") : "";
}
// ---------- who a reply speaks to ----------
// "Bob, where were you?" in Anna's reply is a reason for Bob to speak next. Read by code, no model call: a name counts
// as an address only inside spoken words and in the place of an address (at the start of a sentence or after a comma),
// anything else is a mention. Slavic names are met in any case (Анно, Бобе, Андрію) and in the other script (Anna = Анно).
const ADDRESS_WORDS = new Set(("hey hi hello oh ah well so and but now come listen look dear my please yes no sorry thanks okay ok mr mrs miss ms lady lord sir captain doctor dr "
  + "а але ну о ой ей гей агов слухай привіт так ні тож і й та вибач дякую люба любий мій моя пане пані эй слушай привет да нет но и извини спасибо дорогая дорогой мой").split(" "));
/** Words that are part of a name but never name anyone by themselves. */
const NAME_STOP = new Set(["the", "and", "von", "van", "der", "del", "los", "las"]);
/** Capitalised at the start of a sentence, close in sound to short names ("Він" = "Vin"). */
const NAME_FALSE = new Set("він вона воно вони це так але коли якщо тут там що як хто чому де ти ви ми я он она оно они это как что где кто ты вы мы и а но".split(" "));
const SLAV_END2 = /(?:ові|еві|єві|ом|ем|єм|ою|ею|єю|ей|ой)$/;
const SLAV_END1 = /[аяоеєюуиіїйьы]$/;
/** What one word of a name can look like: itself, without its case ending, and the two in the other script's phonetic key. */
function nameForms(word) {
  const w = String(word).toLowerCase().replace(/ё/g, "е");
  const own = new Set([w]);
  if (WI_CYR.test(w)) {
    for (const cut of [w.replace(SLAV_END2, ""), w.replace(SLAV_END1, "")]) if (cut.length >= 2) own.add(cut);
    // Олег -> Олеже
    if (/же$/.test(w)) own.add(w.slice(0, -2) + "г");
  }
  const sound = new Set([...own].map(xsTranslit).filter((x) => x.length >= 2));
  if (!WI_CYR.test(w) && w.length >= 4 && /[aeiouy]$/.test(w)) sound.add(xsTranslit(w.slice(0, -1)));
  return { w, cyr: WI_CYR.test(w), own, sound };
}
const shareForm = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
/** 2 = the word as the card spells it, 1 = the same name in another case or script, 0 = another word. */
function matchName(token, name) {
  if (token.w === name.w) return 2;
  if (token.cyr && NAME_FALSE.has(token.w)) return 0;
  if (token.cyr === name.cyr) return token.cyr && shareForm(token.own, name.own) ? 1 : 0;
  return shareForm(token.sound, name.sound) ? 1 : 0;
}
/** A reply cut into its spoken words and the rest, in order: quotes, lines that open with a dash, else *actions* with plain speech. */
export function speechParts(text) {
  const s = String(text || "").replace(/<(style|script|details|think|thinking)\b[\s\S]*?<\/\1>/gi, " ").replace(/```[\s\S]*?```/g, " ").replace(/<[^>\n]+>/g, "");
  const out = [];
  let spoke = false;
  const add = (speech, t) => { if (t.trim()) { out.push({ speech, text: t }); if (speech) spoke = true; } };
  for (const line of s.split("\n")) {
    const dash = /^\s*[-–—]\s*(?=\p{L})/u.exec(line);
    if (dash && /[–—]/.test(line)) {
      line.slice(dash[0].length).split(/\s[–—]\s/).forEach((p, i) => add(i % 2 === 0, p));
      continue;
    }
    let at = 0;
    for (const m of line.matchAll(/"([^"]*)"|“([^”"]*)[”"]|„([^“”"]*)[“”"]|«([^»]*)»/g)) {
      add(false, line.slice(at, m.index));
      add(true, m[1] ?? m[2] ?? m[3] ?? m[4] ?? "");
      at = m.index + m[0].length;
    }
    add(false, line.slice(at));
  }
  if (spoke || !/\*[^*\n]+\*/.test(s)) return out;
  // the chat style with no quotes: what is not an *action* is said aloud
  return s.split(/(\*+[^*\n]+\*+)/).filter((p) => p.trim()).map((p) => ({ speech: !/^\*/.test(p), text: p }));
}
/** Is the name at [from, to) of these spoken words in the place of an address? */
function isAddress(said, from, to, namedBefore) {
  const after = said.slice(to);
  const lead = (b) => (b.match(/[\p{L}'’]+/gu) || []).every((w) => ADDRESS_WORDS.has(w.toLowerCase()));
  const before = said.slice(0, from);
  const sentence = before.slice(Math.max(...[".", "!", "?", "…", "\n", "—", ":"].map((c) => before.lastIndexOf(c))) + 1);
  if (/^\s*(?:[,!?.…—–~]|$)/.test(after) && lead(sentence)) return true;
  const comma = sentence.lastIndexOf(",");
  if (comma < 0 || !lead(sentence.slice(comma + 1)) || !/^\s*(?:[,.!?…~—–]|$)/.test(after)) return false;
  // "I saw Anna, Bob, and Carl" is a list, not an address
  return !namedBefore && !/^\s*,\s*(?:and|or|та|і|й|и)\s+\p{Lu}/u.test(after);
}
/** The words of these names that tell them apart: a family name two of them share names nobody. */
function nameIndex(people) {
  const words = people.map((p) => ({ id: p.id, words: [...new Set(String(p.name || "").split(/[^\p{L}\p{N}]+/u).filter(Boolean))] }));
  const count = new Map();
  for (const p of words) for (const w of p.words) count.set(w.toLowerCase(), (count.get(w.toLowerCase()) || 0) + 1);
  return words.flatMap((p) => p.words
    .filter((w) => count.get(w.toLowerCase()) === 1 && !NAME_STOP.has(w.toLowerCase()) && (w.length >= 3 || p.words.length === 1))
    .map((w) => ({ id: p.id, ...nameForms(w) })));
}
/**
 * Who a character's reply speaks to. `to`: the last person it addresses by name, a member's id, or "" when that is the
 * player or nobody; `marks`: every member it addresses ("direct") or names ("named"). The one who speaks is never in it.
 */
export function replyAddress(text, members, speakerId, userName) {
  const marks = new Map();
  let to = "";
  const names = nameIndex([...members, { id: "\u0000user", name: userName || "" }]);
  const parts = speechParts(text);
  parts.forEach((part) => {
    let run = null; // the name being read, so "Hana Morimoto," is one address
    let last = -1; // where the previous name ended
    const close = () => {
      if (!run) return;
      const { id, from, end } = run;
      run = null;
      if (id === speakerId) return;
      const list = last >= 0 && /^\s*,\s*$/.test(part.text.slice(last, from)) && /[\p{L}]/u.test(part.text.slice(0, last).replace(/[^\s]+$/u, ""));
      const direct = part.speech && isAddress(part.text, from, end, list);
      last = end;
      if (id === "\u0000user") { if (direct || (!part.speech && to && /(?:\bto|\bat|\btowards?|(?:^|\s)(?:до|на|к|ко))\s+$/iu.test(part.text.slice(0, from)))) to = ""; return; }
      if (direct) { to = id; marks.set(id, "direct"); return; }
      if (!marks.has(id)) marks.set(id, "named");
      // the reply went on to voice them: "Bob shrugs." after "Where were you, Bob?" is the answer itself
      if (!part.speech && to === id && /(?:^|[.!?…*])\s*$/.test(part.text.slice(0, from)) && parts.slice(parts.indexOf(part) + 1).some((p) => p.speech)) to = "";
    };
    // she turns to the player: the words that follow are for them
    const you = !part.speech && to ? /(?:\b(?:to|at|towards?) you\b|(?:^|\s)(?:до|на|к) (?:тебе|тебя|вас)(?!\p{L}))/iu.exec(part.text) : null;
    for (const m of part.text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu)) {
      const raw = m[0].replace(/['’]s$/i, "");
      let hit = null;
      if (raw[0] !== raw[0].toLowerCase()) {
        const token = nameForms(raw);
        let best = 0;
        for (const n of names) { const k = matchName(token, n); if (k > best) { best = k; hit = n.id; } }
      }
      if (run && hit === run.id && /^\s+$/.test(part.text.slice(run.end, m.index))) { run.end = m.index + m[0].length; continue; }
      close();
      if (hit) run = { id: hit, from: m.index, end: m.index + m[0].length };
    }
    close();
    if (you) to = "";
  });
  return { to, marks };
}
/** How much more often a member the last reply spoke to is picked on an empty send: a bigger share, not a certainty. */
const MARK_WEIGHT = { direct: 6, named: 2 };
/** Follow-up replies one turn may add by itself (the group's "Members answer each other"). */
export const ANSWER_BACK_MAX = 2;
const answerBackOf = (g) => (g && g.mode !== "list" && g.mode !== "manual" && !isNarratorGroup(g) ? Math.min(ANSWER_BACK_MAX, Math.max(0, Math.round(Number(g.answerBack) || 0))) : 0);
/** The member who answers right after this reply without waiting for the player, or "": the setting is on, the turn has
 *  a follow-up left (`done` already made), and the reply speaks to someone who takes turns here and is in the scene. */
export function answerNext(group, members, address, speakerId, done, scene) {
  const id = address.to;
  if (!id || id === speakerId || done >= answerBackOf(group)) return "";
  if (!(group.memberIds || []).includes(id) || (group.mutedIds || []).includes(id) || !members.some((m) => m.id === id)) return "";
  return scene && scene.present && !scene.present.has(id) ? "" : id;
}
/** Who answers this turn in a group, in order. list: every unmuted member;
 *  natural: the members the user named, else one pick weighted by
 *  talkativeness (never the member who just spoke, unless the group allows
 *  self responses or the user named them); manual: nobody. `random` is injectable for peeks and
 *  tests; peeks pass null and get the most likely pick instead of a roll.
 *  `marks` (replyAddress) is given on an empty send: whom the last reply spoke to. */
export function groupTurnPlan(group, members, lastSpeakerId, userText, random, silent, scene, marks) {
  return groupTurnPick(group, members, lastSpeakerId, userText, random, silent, scene, marks).plan;
}
/** The same with the reason: `why` "order" | "named" | "direct" | "mentioned" | "chance", and for a roll the pick's `share` in percent. */
export function groupTurnPick(group, members, lastSpeakerId, userText, random, silent, scene, marks) {
  const muted = new Set(group.mutedIds || []);
  const order = (group.memberIds || []).map((id) => members.find((m) => m.id === id)).filter((m) => m && !muted.has(m.id));
  if (!order.length || group.mode === "manual") return { plan: [], why: "" };
  // Direction (#496): with a known scene only the members in it take turns; nobody present leaves the order as it was
  const here = scene && scene.present ? order.filter((m) => scene.present.has(m.id)) : order;
  const inScene = here.length ? here : order;
  if (group.mode === "list") return { plan: inScene, why: "order" };
  const text = String(userText || "").toLowerCase();
  // the player naming someone calls them in, present or not, and also when they are the one who just spoke: that is an answer, not a second turn in a row
  const named = order.map((m) => ({ m, at: mentionAt(text, m.name) })).filter((x) => x.at >= 0).sort((x, y) => x.at - y.at);
  if (named.length) return { plan: named.map((x) => x.m), why: "named" };
  const freshHere = group.allowSelfResponses ? inScene : inScene.filter((m) => m.id !== lastSpeakerId);
  const pool = freshHere.length ? freshHere : inScene;
  // Spotlight: a member who has been quiet gets a bigger share, up to SPOTLIGHT_CAP turns of it
  const boost = (m) => (group.spotlight === true && silent ? 1 + Math.min(silent.get(m.id) || 0, SPOTLIGHT_CAP) * SPOTLIGHT_STEP : 1);
  const mark = (m) => (marks && !text.trim() && marks.get(m.id)) || "";
  const weights = pool.map((m) => talkativeness(m.card) * boost(m) * (MARK_WEIGHT[mark(m)] || 1));
  const total = weights.reduce((a, w) => a + w, 0);
  const pick = (i) => ({ plan: [pool[i]], why: mark(pool[i]) === "direct" ? "direct" : mark(pool[i]) ? "mentioned" : "chance", share: total > 0 ? Math.round((weights[i] / total) * 100) : Math.round(100 / pool.length) });
  if (random === null) return pick(weights.indexOf(Math.max(...weights)));
  if (total <= 0) return pick(Math.floor((random || Math.random)() * pool.length));
  let roll = (random || Math.random)() * total;
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll < 0) return pick(i); }
  return pick(pool.length - 1);
}
/** Whom the newest reply spoke to, for an empty send; null after the player's own message, a picture or a greeting. */
export function lastMarks(msgs, members, userName) {
  const last = msgs[msgs.length - 1];
  return last && last.role === "char" && !last.picture ? replyAddress(last.text, members, last.charId, userName).marks : null;
}

// ---------- zip writer (STORE method, no compression — text entries) ----------
const CRC_TABLE = (() => {
  const t = Array.from({ length: 256 });
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** UTF-8 bytes of a string, as a Uint8Array.
 *
 *  This used to write latin1 and turn every character above U+00FF into "?".
 *  A backup is prose: curly quotes, em dashes, ellipses, emoji, and any name
 *  that isn't plain ASCII all came out as "?" — and the U+0080..U+00FF range
 *  (é, ñ, ü) came out as bare high bytes, which is not valid UTF-8, so the
 *  file the importer read back wasn't even parseable JSON. Exports were
 *  lossy for anyone whose characters don't write in ASCII. */
function utf8Bytes(s) {
  const str = String(s);
  // one pass to size the buffer, one to fill it — no per-byte array growth
  let n = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.codePointAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c < 0x10000) n += 3;
    else { n += 4; i++; }
  }
  const out = new Uint8Array(n);
  let j = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.codePointAt(i);
    if (c < 0x80) out[j++] = c;
    else if (c < 0x800) {
      out[j++] = 0xc0 | (c >> 6);
      out[j++] = 0x80 | (c & 63);
    } else if (c < 0x10000) {
      out[j++] = 0xe0 | (c >> 12);
      out[j++] = 0x80 | ((c >> 6) & 63);
      out[j++] = 0x80 | (c & 63);
    } else {
      out[j++] = 0xf0 | (c >> 18);
      out[j++] = 0x80 | ((c >> 12) & 63);
      out[j++] = 0x80 | ((c >> 6) & 63);
      out[j++] = 0x80 | (c & 63);
      i++; // the low surrogate was consumed by codePointAt
    }
  }
  return out;
}
function bytesToB64(bytes) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  // built in chunks: one += per group of 3 bytes reallocates the whole string
  // on every step, which is what made a large backup crawl
  const parts = [];
  let chunk = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2];
    chunk += chars[b0 >> 2] + chars[((b0 & 3) << 4) | ((b1 === undefined ? 0 : b1) >> 4)];
    chunk += b1 === undefined ? "=" : chars[((b1 & 15) << 2) | ((b2 === undefined ? 0 : b2) >> 6)];
    chunk += b2 === undefined ? "=" : chars[b2 & 63];
    if (chunk.length >= 8192) { parts.push(chunk); chunk = ""; }
  }
  if (chunk) parts.push(chunk);
  return parts.join("");
}
function buildZip(files) {
  // files: [{name, text}] — STORE method, timestamps zeroed.
  // Byte buffers are typed arrays, not arrays of numbers: a whole backup used
  // to exist as one JS array with an element per byte, which costs an order
  // of magnitude more than the bytes themselves and blew the sandbox's heap
  // long before a real library finished exporting.
  const u16 = (a, o, v) => { a[o] = v & 255; a[o + 1] = (v >> 8) & 255; };
  const u32 = (a, o, v) => { a[o] = v & 255; a[o + 1] = (v >> 8) & 255; a[o + 2] = (v >> 16) & 255; a[o + 3] = (v >>> 24) & 255; };
  const parts = [];
  const centrals = [];
  let offset = 0;
  for (const f of files) {
    const nameB = utf8Bytes(f.name);
    const dataB = utf8Bytes(f.text);
    const crc = crc32(dataB);
    const local = new Uint8Array(30 + nameB.length + dataB.length);
    u32(local, 0, 0x04034b50);
    u16(local, 4, 20);
    // bit 11 = the name and comment are UTF-8, per the zip appendix; without
    // it an unpacker is entitled to read the name as its own code page
    u16(local, 6, 0x0800);
    u32(local, 14, crc);
    u32(local, 18, dataB.length);
    u32(local, 22, dataB.length);
    u16(local, 26, nameB.length);
    local.set(nameB, 30);
    local.set(dataB, 30 + nameB.length);
    const central = new Uint8Array(46 + nameB.length);
    u32(central, 0, 0x02014b50);
    u16(central, 4, 20);
    u16(central, 6, 20);
    u16(central, 8, 0x0800);
    u32(central, 16, crc);
    u32(central, 20, dataB.length);
    u32(central, 24, dataB.length);
    u16(central, 28, nameB.length);
    u32(central, 42, offset);
    central.set(nameB, 46);
    parts.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const cdSize = centrals.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  u32(eocd, 0, 0x06054b50);
  u16(eocd, 8, files.length);
  u16(eocd, 10, files.length);
  u32(eocd, 12, cdSize);
  u32(eocd, 16, offset);
  const all = new Uint8Array(offset + cdSize + eocd.length);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  for (const c of centrals) { all.set(c, at); at += c.length; }
  all.set(eocd, at);
  return bytesToB64(all);
}

// ---------- two-phase state, carried by the runtime ----------
// The sandbox module is re-evaluated FRESH on every pass, so module-level
// Maps stashed in pass A are always gone by pass B (this silently broke
// gen timing, the sampler snapshot, prefill and {{setvar}} for every
// generation). State rides the kernel's GenerateResult echoes instead —
// genTimeMs / requestParams / assistantPrefill — and {{setvar}} writes ride
// the runtime's `stash` (pass A returns it, pass B receives it on ctx).
const pendingOut = (meta, extra) => ({
  __llmPending: true,
  ...((meta.chatVars && Object.keys(meta.chatVars).length) || (meta.wiTimed && Object.keys(meta.wiTimed).length) || extra
    ? {
        stash: {
          ...(meta.chatVars && Object.keys(meta.chatVars).length ? { vars: meta.chatVars } : {}),
          ...(meta.wiTimed && Object.keys(meta.wiTimed).length ? { wiTimed: meta.wiTimed } : {}),
          ...(extra && typeof extra === "object" ? extra : {}),
        },
      }
    : {}),
});
function applyStashVars(req, meta) {
  const v = req && req.stash && req.stash.vars;
  if (v && typeof v === "object" && Object.keys(v).length) meta.chatVars = { ...meta.chatVars, ...v };
  const t = req && req.stash && req.stash.wiTimed;
  if (t && typeof t === "object") meta.wiTimed = t;
}
// The kernel synthesizes {model:"error", error} when the provider call throws
// (content filter, bad key, transport failure) — surface that cause instead of
// the generic connectivity hint so a filtered turn reads as filtered.
function llmFailReason(reply) {
  const cause = reply && typeof reply.error === "string" ? reply.error.trim() : "";
  return cause || "model failed — check the connection in Settings";
}

// ---------- route handler ----------
// A sprite the caller did not send back keeps the image already on disk. The
// image only ever travels with the card, so any client that lists characters
// without the picture bytes (or fails to load one) would otherwise erase the
// whole pack the moment the card is saved from that view. Names and order
// come from the caller; a picture is only ever replaced by another picture.
function keepStoredSpriteImages(prev, card) {
  const before = prev && prev.studio && Array.isArray(prev.studio.expressions) ? prev.studio.expressions : null;
  const after = card && card.studio && Array.isArray(card.studio.expressions) ? card.studio.expressions : null;
  if (!before || !after) return;
  // a sprite is (character, outfit, view, name): the same emotion in two outfits or two views are two sprites
  const idOf = (e) => [e.character, e.outfit, e.view, e.name].map((x) => (typeof x === "string" ? x : "")).join("");
  const stored = new Map();
  for (const e of before) if (e && typeof e.name === "string" && e.url) stored.set(idOf(e), e.url);
  if (!stored.size) return;
  card.studio = {
    ...card.studio,
    expressions: after.map((e) => (e && typeof e.name === "string" && !e.url && stored.has(idOf(e)) ? { ...e, url: stored.get(idOf(e)) } : e)),
  };
}

// ---------- data upgrades after an app update ----------

function olderThan(a, b) {
  const pa = String(a).split(".").map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0);
  }
  return false;
}

function readJsonFile(fsx, rel) {
  try { return JSON.parse(fsx.read(rel)); } catch { return null; }
}

function writeJsonFile(fsx, rel, value) {
  fsx.write(rel, JSON.stringify(value, null, 2) + "\n");
}

/** Branch-tree chat (entries with parentId, meta.activeLeafId) → flat
 *  messages along the active path. The leaf's sibling replies become its
 *  swipes. Null when the chat is already flat. */
function flattenTreeChat(jsonl, meta, charName) {
  let entries;
  try { entries = jsonl.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { return null; }
  if (!entries.length || !("parentId" in entries[0])) return null;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const trail = [];
  let cur = meta.activeLeafId ? byId.get(meta.activeLeafId) : entries[entries.length - 1];
  while (cur) {
    trail.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  const userName = meta.userName || "User";
  const speaker = charName || "Character";
  const flat = trail.map((e) => ({
    id: "e" + Math.random().toString(36).slice(2, 9),
    name: e.role === "user" ? userName : speaker,
    charId: e.role === "user" ? null : meta.characterId,
    role: e.role === "user" ? "user" : "char",
    text: e.text,
    at: e.at || Date.now(),
    swipes: [e.text],
    swipe: 0,
  }));
  const leaf = trail[trail.length - 1];
  if (leaf && leaf.role !== "user" && flat.length) {
    const siblings = entries.filter((e) => e.id !== leaf.id && e.parentId === leaf.parentId && e.role !== "user");
    if (siblings.length) flat[flat.length - 1].swipes = [leaf.text, ...siblings.map((x) => x.text)];
  }
  const nextMeta = {
    ...meta,
    userName,
    presetId: meta.presetId || "default",
    personaId: meta.personaId || null,
    lorebookIds: meta.lorebookIds || [],
    tainted: true,
    updatedAt: Date.now(),
  };
  delete nextMeta.activeLeafId;
  return { lines: flat.map((m) => JSON.stringify(m)), meta: nextMeta };
}

/** Sections preset → prompts + prompt_order. Null when already converted. */
function convertSectionsPreset(p) {
  if (!p || !Array.isArray(p.sections)) return null;
  const params = (p.sampler && p.sampler.params) || {};
  const prompts = p.sections.map((x) => ({
    identifier: x.id,
    name: x.name || x.id,
    role: x.role === "user" || x.role === "assistant" ? x.role : "system",
    ...(x.marker ? { marker: true } : {}),
    ...(typeof x.content === "string" && x.content.trim() ? { content: x.content } : {}),
    ...(x.position && typeof x.position.depth === "number" ? { injection_position: "absolute", injection_depth: x.position.depth } : {}),
  }));
  return {
    id: p.id,
    name: p.name || p.id || "Preset",
    prompts,
    prompt_order: [{ character_id: 100000, order: prompts.map((x) => ({ identifier: x.identifier, enabled: true })) }],
    ...(p.sampler && typeof p.sampler.temperature === "number" ? { temperature: p.sampler.temperature } : {}),
    ...(p.sampler && typeof p.sampler.maxTokens === "number" ? { openai_max_tokens: p.sampler.maxTokens } : {}),
    ...params,
  };
}

/** Lorebook entries with nested insertion.{order,position,depth,role} →
 *  flat fields. Null when none are nested. */
function flattenLorebookInsertion(b) {
  if (!b || !Array.isArray(b.entries) || !b.entries.some((e) => e && e.insertion)) return null;
  const entries = b.entries.map((e) => {
    if (!e || !e.insertion) return e;
    const { insertion, ...rest } = e;
    return { ...rest, order: insertion.order, position: insertion.position, ...(insertion.depth != null ? { depth: insertion.depth } : {}), ...(insertion.role ? { role: insertion.role } : {}) };
  });
  return { ...b, entries };
}

/** A built-in preset copy with the option hints of its shipped template filled in (by variable
 *  name and choice id, only where the copy has none). null = not built-in or nothing to add. */
export function withTemplateHints(preset, template) {
  const vars = preset && preset.studio && Array.isArray(preset.studio.variables) ? preset.studio.variables : null;
  const tvars = template && template.studio && Array.isArray(template.studio.variables) ? template.studio.variables : null;
  if (!vars || !tvars || preset.studio.readOnly !== true) return null;
  let changed = false;
  const next = vars.map((v) => {
    const tv = tvars.find((x) => x && v && x.name === v.name);
    if (!tv || !Array.isArray(v.choices) || !Array.isArray(tv.choices)) return v;
    const choices = v.choices.map((c) => {
      const tc = tv.choices.find((x) => x && c && x.id === c.id);
      if (!c || c.hint || !tc || typeof tc.hint !== "string" || !tc.hint) return c;
      changed = true;
      return { ...c, hint: tc.hint };
    });
    return { ...v, choices };
  });
  return changed ? { ...preset, studio: { ...preset.studio, variables: next } } : null;
}

/** #42: a SillyTavern section name as the Molfar preset carried it ("━📜 Directives (PICK ONE)")
 *  read plainly: no leading "━", no "(PICK ONE…)" (the pick is made in Choices); anything after
 *  "PICK ONE ·" stays in brackets. Other names come back unchanged. */
export function plainSectionName(name) {
  if (typeof name !== "string") return name;
  return name
    .replace(/^━+\s*/, "")
    .replace(/\s*\(PICK ONE(?:\s*·\s*([^)]*)|[^)]*)\)/, (_, rest) => (rest && rest.trim() ? " (" + rest.trim() + ")" : ""))
    .trim() || name;
}

/** #42: the built-in Molfar copy (read-only) with plain section names; null when nothing changes. */
export function withPlainSectionNames(preset) {
  if (!preset || !preset.studio || preset.studio.readOnly !== true || !Array.isArray(preset.studio.sections)) return null;
  let changed = false;
  const rename = (x) => {
    if (!x || typeof x.name !== "string") return x;
    const name = plainSectionName(x.name);
    if (name === x.name) return x;
    changed = true;
    return { ...x, name };
  };
  const sections = preset.studio.sections.map(rename);
  const prompts = Array.isArray(preset.prompts) ? preset.prompts.map(rename) : preset.prompts;
  return changed ? { ...preset, prompts, studio: { ...preset.studio, sections } } : null;
}

/** The editor used to give every section that had no generation types of
 *  its own just "normal", so swipes, regenerations and continues sent none of
 *  the preset. A preset where every section is limited to "normal" is that
 *  damage, not a choice: it gets every generation type back. */
function allTriggersWhereNormalOnly(preset) {
  const sections = preset && preset.studio && Array.isArray(preset.studio.sections) ? preset.studio.sections : null;
  if (!sections || !sections.length) return null;
  const normalOnly = (s) => s && Array.isArray(s.injectionTriggers) && s.injectionTriggers.length === 1 && s.injectionTriggers[0] === "normal";
  if (!sections.every(normalOnly)) return null;
  const all = ["normal", "continue", "impersonate", "swipe", "regenerate", "quiet"];
  return { ...preset, studio: { ...preset.studio, sections: sections.map((s) => ({ ...s, injectionTriggers: all })) } };
}

/** 4.37.0: FRANKENX's "Prose language" was free text; it becomes a pick of the 14 interface languages
 *  plus "Same as my messages". Old answers that name a language in English ("Ukrainian") stay valid:
 *  each option's id is that name. Only a preset that still has the old text variable changes. */
const PROSE_LANGUAGE_VAR = {"id": "var_prose_language", "name": "Prose_Language", "label": "Prose language", "type": "choice", "defaultValue": "", "question": "The language replies are written in. \"Same as my messages\" follows the language you write in.", "choices": [{"id": "match_user", "label": "Same as my messages", "value": "the same language as {{user}}'s latest message"}, {"id": "English", "label": "English", "value": "English"}, {"id": "Ukrainian", "label": "Українська (Ukrainian)", "value": "Ukrainian"}, {"id": "Russian", "label": "Русский (Russian)", "value": "Russian"}, {"id": "German", "label": "Deutsch (German)", "value": "German"}, {"id": "Spanish", "label": "Español (Spanish)", "value": "Spanish"}, {"id": "French", "label": "Français (French)", "value": "French"}, {"id": "Italian", "label": "Italiano (Italian)", "value": "Italian"}, {"id": "Japanese", "label": "日本語 (Japanese)", "value": "Japanese"}, {"id": "Korean", "label": "한국어 (Korean)", "value": "Korean"}, {"id": "Dutch", "label": "Nederlands (Dutch)", "value": "Dutch"}, {"id": "Polish", "label": "Polski (Polish)", "value": "Polish"}, {"id": "Portuguese", "label": "Português (Portuguese)", "value": "Portuguese"}, {"id": "Turkish", "label": "Türkçe (Turkish)", "value": "Turkish"}, {"id": "Chinese", "label": "中文 (Chinese)", "value": "Chinese"}], "defaults": ["English"]};
function proseLanguageChoice(preset) {
  const vars = preset && preset.studio && Array.isArray(preset.studio.variables) ? preset.studio.variables : null;
  const at = vars ? vars.findIndex((v) => v && v.id === "var_prose_language" && v.type === "text") : -1;
  if (at < 0) return null;
  const swap = (x) => {
    if (typeof x === "string") return x.split("Write {{Prose_Language}} prose in the").join("Write prose in {{Prose_Language}}, in the");
    if (Array.isArray(x)) return x.map(swap);
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, swap(v)]));
    return x;
  };
  const out = swap(preset);
  out.studio.variables[at] = { ...PROSE_LANGUAGE_VAR, choices: PROSE_LANGUAGE_VAR.choices.map((c) => ({ ...c })), defaults: [...PROSE_LANGUAGE_VAR.defaults] };
  return out;
}

/** Run once by the engine after this app's code moved from `from` to `to`.
 *  Every step is idempotent and only reads data an older version wrote. */
export function onAppUpdate(ctx, host) {
  const fsx = host.fs;
  const from = ctx && typeof ctx.from === "string" ? ctx.from : "0.0.0";
  const done = [];
  // 4.31.0: the built-in FRANKENX preset arrives as a data template (_frankenx.json, seeded by
  // the update when missing); installs from before get their own copy once
  if (olderThan(from, "4.31.0") && !readJsonFile(fsx, "presets/frankenx.json")) {
    const tpl = readJsonFile(fsx, "presets/_frankenx.json");
    if (tpl) { writeJsonFile(fsx, "presets/frankenx.json", tpl); done.push("presets/frankenx.json"); }
  }
  // 4.48.0: the built-in Molfar preset and its regex scripts (they hide its plan, inner voice and
  // focus log). Templates: _molfar.json and _molfar-regex.json; a copy the user already has stays.
  if (olderThan(from, "4.48.0")) {
    if (!readJsonFile(fsx, "presets/molfar.json")) {
      const tpl = readJsonFile(fsx, "presets/_molfar.json");
      if (tpl) { writeJsonFile(fsx, "presets/molfar.json", tpl); done.push("presets/molfar.json"); }
    }
    const bundle = readJsonFile(fsx, "_molfar-regex.json");
    for (const s of bundle && Array.isArray(bundle.scripts) ? bundle.scripts : []) {
      if (!s || typeof s.id !== "string" || !/^molfar-[a-z0-9-]+$/.test(s.id)) continue;
      if (readJsonFile(fsx, "regex/" + s.id + ".json")) continue;
      writeJsonFile(fsx, "regex/" + s.id + ".json", s);
      done.push("regex/" + s.id + ".json");
    }
    // option hints arrived with 4.48.0: a built-in copy (frankenx, molfar) gets those its template
    // has, matched by variable name and choice id; a hint already there is kept
    for (const pid of ["frankenx", "molfar"]) {
      const out = withTemplateHints(readJsonFile(fsx, "presets/" + pid + ".json"), readJsonFile(fsx, "presets/_" + pid + ".json"));
      if (out) { writeJsonFile(fsx, "presets/" + pid + ".json", out); done.push("presets/" + pid + ".json hints"); }
    }
  }
  // 4.56.0: the built-in Vertep Lite preset (template _vertep-lite.json); a copy the user already has stays
  if (olderThan(from, "4.56.0") && !readJsonFile(fsx, "presets/vertep-lite.json")) {
    const tpl = readJsonFile(fsx, "presets/_vertep-lite.json");
    if (tpl) { writeJsonFile(fsx, "presets/vertep-lite.json", tpl); done.push("presets/vertep-lite.json"); }
  }
  // 4.57.0: Vertep Lite's world info moved below the history (prompt cache). The built-in copy is
  // read-only, so it takes the new template; a copy the user made editable keeps their text.
  if (olderThan(from, "4.57.0") && !olderThan(from, "4.56.0")) {
    const have = readJsonFile(fsx, "presets/vertep-lite.json");
    const tpl = readJsonFile(fsx, "presets/_vertep-lite.json");
    if (tpl && have && have.studio && have.studio.readOnly === true) {
      writeJsonFile(fsx, "presets/vertep-lite.json", tpl);
      done.push("presets/vertep-lite.json");
    }
  }
  // 4.66.0 (#121): Vertep Lite repeats "Only you" after the newest message and has a strict point of view.
  // The built-in copy is read-only, so it takes the new template; an editable copy keeps its text.
  if (olderThan(from, "4.66.0") && !olderThan(from, "4.56.0")) {
    const have = readJsonFile(fsx, "presets/vertep-lite.json");
    const tpl = readJsonFile(fsx, "presets/_vertep-lite.json");
    if (tpl && have && have.studio && have.studio.readOnly === true) {
      writeJsonFile(fsx, "presets/vertep-lite.json", tpl);
      done.push("presets/vertep-lite.json");
    }
  }
  // 4.114.0: the built-in Vertep Medium preset and its three Braille regex scripts. Templates:
  // _vertep-medium.json and _vertep-medium-regex.json; a copy the user already has stays.
  if (olderThan(from, "4.114.0")) {
    if (!readJsonFile(fsx, "presets/vertep-medium.json")) {
      const tpl = readJsonFile(fsx, "presets/_vertep-medium.json");
      if (tpl) { writeJsonFile(fsx, "presets/vertep-medium.json", tpl); done.push("presets/vertep-medium.json"); }
    }
    const bundle = readJsonFile(fsx, "_vertep-medium-regex.json");
    for (const s of bundle && Array.isArray(bundle.scripts) ? bundle.scripts : []) {
      if (!s || typeof s.id !== "string" || !/^mid-[a-z0-9-]+$/.test(s.id)) continue;
      if (readJsonFile(fsx, "regex/" + s.id + ".json")) continue;
      writeJsonFile(fsx, "regex/" + s.id + ".json", s);
      done.push("regex/" + s.id + ".json");
    }
  }
  // 4.160.0: the built-in Sola V5 Flame (Vertep) preset (by Pyrxpia, ported with her permission) and its regex
  // scripts: Sola's HUD, chatterbox, footnotes and styling on screen, those blocks out of the prompt and of the
  // helpers' story view. Templates: _sola.json and _sola-regex.json; a copy the user already has stays.
  if (olderThan(from, "4.160.0")) {
    if (!readJsonFile(fsx, "presets/sola.json")) {
      const tpl = readJsonFile(fsx, "presets/_sola.json");
      if (tpl) { writeJsonFile(fsx, "presets/sola.json", tpl); done.push("presets/sola.json"); }
    }
    const bundle = readJsonFile(fsx, "_sola-regex.json");
    for (const s of bundle && Array.isArray(bundle.scripts) ? bundle.scripts : []) {
      if (!s || typeof s.id !== "string" || !/^sola-[a-z0-9-]+$/.test(s.id)) continue;
      if (readJsonFile(fsx, "regex/" + s.id + ".json")) continue;
      writeJsonFile(fsx, "regex/" + s.id + ".json", s);
      done.push("regex/" + s.id + ".json");
    }
  }
  // 4.52.0 (#42): the built-in Molfar copy loses the "━" and "(PICK ONE)" of its section names
  if (olderThan(from, "4.52.0")) {
    const out = withPlainSectionNames(readJsonFile(fsx, "presets/molfar.json"));
    if (out) { writeJsonFile(fsx, "presets/molfar.json", out); done.push("presets/molfar.json names"); }
  }
  if (olderThan(from, "4.37.0")) {
    let files = [];
    try { files = fsx.list("presets").filter((f) => f.endsWith(".json")); } catch { files = []; }
    for (const f of files) {
      const out = proseLanguageChoice(readJsonFile(fsx, "presets/" + f));
      if (!out) continue;
      writeJsonFile(fsx, "presets/" + f, out);
      done.push("presets/" + f + " prose language");
    }
  }
  if (olderThan(from, "4.18.2")) {
    let files = [];
    try { files = fsx.list("presets").filter((f) => f.endsWith(".json")); } catch { files = []; }
    for (const f of files) {
      const out = allTriggersWhereNormalOnly(readJsonFile(fsx, "presets/" + f));
      if (!out) continue;
      writeJsonFile(fsx, "presets/" + f, out);
      done.push("presets/" + f + " generation types");
    }
  }
  // Every update: a built-in preset copy is read-only, so it takes the shipped template when they
  // differ and a change to the shipped preset reaches the user without a migration of its own. A copy
  // the user made editable (not read-only) keeps its text. The engine refreshes the templates first.
  for (const pid of ["frankenx", "molfar", "vertep-lite", "vertep-medium", "sola"]) {
    const have = readJsonFile(fsx, "presets/" + pid + ".json");
    const tpl = readJsonFile(fsx, "presets/_" + pid + ".json");
    if (!have || !tpl || !have.studio || have.studio.readOnly !== true || !tpl.studio || tpl.studio.readOnly !== true) continue;
    if (JSON.stringify(have) === JSON.stringify(tpl)) continue;
    writeJsonFile(fsx, "presets/" + pid + ".json", tpl);
    done.push("presets/" + pid + ".json");
  }
  if (!olderThan(from, "4.0.0")) return { upgraded: done };

  const defaultPreset = readJsonFile(fsx, "presets/default.json");
  // the old cramped generation defaults, only while never customized (the window is the model's now: only the reply length moves)
  if (defaultPreset && defaultPreset.openai_max_context === 16384 && defaultPreset.openai_max_tokens === 1024) {
    writeJsonFile(fsx, "presets/default.json", { ...defaultPreset, openai_max_tokens: 4096 });
    done.push("default preset limits");
  }

  let chats = [];
  try { chats = fsx.list("chats").filter((f) => f.endsWith(".jsonl")); } catch { chats = []; }
  for (const f of chats) {
    const metaRel = "chats/" + f.replace(/\.jsonl$/, ".meta.json");
    const meta = readJsonFile(fsx, metaRel) || {};
    const card = meta.characterId ? readJsonFile(fsx, "characters/" + meta.characterId + "/card.json") : null;
    const out = flattenTreeChat(fsx.read("chats/" + f), meta, card && card.name);
    if (!out) continue;
    fsx.write("chats/" + f, out.lines.join("\n") + "\n");
    writeJsonFile(fsx, metaRel, out.meta);
    done.push("chats/" + f);
  }

  for (const [dir, convert] of [["presets", convertSectionsPreset], ["lorebooks", flattenLorebookInsertion]]) {
    let files = [];
    try { files = fsx.list(dir).filter((f) => f.endsWith(".json")); } catch { files = []; }
    for (const f of files) {
      const out = convert(readJsonFile(fsx, dir + "/" + f));
      if (!out) continue;
      writeJsonFile(fsx, dir + "/" + f, { ...out, id: out.id || f.replace(/\.json$/, "") });
      done.push(dir + "/" + f);
    }
  }
  return { upgraded: done };
}

export function handleRoute(req, host) {
  const fsx = host.fs;
  const seg = req.path.split("?")[0].split("/").filter(Boolean);
  const head = seg[0];
  const id = seg[1];
  const op = seg[2];
  const ok = (json, status = 200) => ({ status, json });
  const err = (status, msg) => ({ status, json: { error: msg } });
  // a failed model call that also carries the "context window too small" finding of its prompt: a provider that
  // refuses an oversized prompt (or answers nothing) is then explained, not just reported
  const failOut = (status, msg, stash) => ({ status, json: { error: msg, ...(stash && stash.tooSmall ? { tooSmall: stash.tooSmall } : {}) } });
  // ids are interpolated into fs paths — refuse path-shaped ids outright
  // ("..", ".", anything with a dot) before any route touches the disk
  if (id != null && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(id)) {
    return err(400, "invalid id");
  }
  const readJson = (rel, fb) => { try { return JSON.parse(fsx.read(rel)); } catch { return fb; } };
  const writeJson = (rel, v) => fsx.write(rel, JSON.stringify(v, null, 2) + "\n");
  const body = () => (req.body && typeof req.body === "object" ? req.body : {});
  const touch = (meta) => { meta.updatedAt = Date.now(); return meta; };

  // ---------- boot payload ----------
  // Every route call rebuilds the sandbox and recompiles this file, so a boot
  // that fetches ten collections and then one transcript per chat pays that
  // cost ~25 times over and takes seconds. One route, one dispatch: the
  // sub-calls run in this same context and return the exact shapes the
  // individual routes do, so there is no second definition to keep in sync.
  if (head === "bootstrap" && !id && req.method === "GET") {
    const sub = (p) => handleRoute({ method: "GET", path: p, body: null }, host).json;
    const metas = sub("/chats").chats ?? [];
    const wanted = req.query && req.query.chat ? String(req.query.chat) : "";
    let activeChat = null;
    if (wanted) {
      // ?tail=N: only its newest N messages (GET /chats/:id?tail=N)
      const tail = req.query && req.query.tail !== undefined ? { tail: req.query.tail } : {};
      const full = handleRoute({ method: "GET", path: "/chats/" + wanted, query: tail, body: null }, host).json;
      if (full && full.meta) activeChat = { meta: full.meta, messages: full.messages ?? [], ...(full.firstIndex !== undefined ? { firstIndex: full.firstIndex, total: full.total, ...(full.older ? { older: full.older } : {}) } : {}) };
    }
    // Summaries, not cards: every card.json whole (texts, books, a portrait as a data URL)
    // ran the sandbox out of memory at ~700 characters and the app no longer started (#46).
    const roster = characterSummaries(fsx, 2500);
    // The books the same way: a library that came over from SillyTavern has a book per character, and every
    // book whole ran this call out of memory at ~1,000 characters. Entries come with GET /lorebooks/:id.
    const shelf = bookSummaries(fsx, 2500);
    return ok({
      characters: roster.characters,
      charactersPending: roster.pending,
      groups: sub("/groups").items ?? [],
      personas: sub("/personas").items ?? [],
      presets: sub("/presets").items ?? [],
      lorebooks: shelf.books,
      lorebooksPending: shelf.pending,
      regex: sub("/regex").items ?? [],
      settings: sub("/settings"),
      library: sub("/library"),
      databank: sub("/databank"),
      // Metas only. Inlining every transcript made this payload grow with
      // every message ever written — a megabyte of JSON built inside a 64MB
      // sandbox heap on every single app load. Each meta carries preview,
      // messageCount and hasUser, so lists and the sweep need no transcript;
      // the client pulls one chat at a time from /chats/:id.
      chats: metas,
      // …except the chat the client is about to show, which rides along so
      // opening the app still costs ONE request and paints a full transcript.
      activeChat,
    });
  }

  // ---------- characters ----------
  if (head === "characters") {
    if (req.method === "GET" && !id) {
      let ids = [];
      try { ids = fsx.list("characters"); } catch {}
      ids = ids.filter((cid) => !cid.startsWith("_")); // _-prefixed = AI-only template
      const out = [];
      for (const cid of ids) {
        const c = readJson("characters/" + cid + "/card.json", null);
        if (c) out.push({ ...c, id: cid, name: c.name, avatar: c.avatar || null, tags: c.tags || [], version: c.spec || "chara_card_v2" });
      }
      return ok({ characters: out });
    }
    if (!id) return err(400, "character id required");
    // the start-up list again: what /bootstrap left pending, or a refresh
    if (id === "summaries" && req.method === "GET") {
      const roster = characterSummaries(fsx, 5000);
      return ok({ characters: roster.characters, pending: roster.pending });
    }
    // the portraits a summary left out (data URLs inside the cards), as many as fit ~6 MB;
    // `rest` are the ids to ask for again
    if (id === "avatars" && req.method === "POST") {
      const ids = Array.isArray(body().ids) ? body().ids.filter((x) => typeof x === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(x)) : [];
      const avatars = {};
      let size = 0;
      let i = 0;
      for (; i < ids.length && size < 6 * 1024 * 1024; i++) {
        const card = readJson("characters/" + ids[i] + "/card.json", null);
        if (!card) continue;
        const st = card.studio && typeof card.studio === "object" ? card.studio : {};
        const a = typeof card.avatar === "string" && card.avatar ? card.avatar : typeof st.avatar === "string" ? st.avatar : "";
        if (!a) continue;
        avatars[ids[i]] = a;
        size += a.length;
      }
      return ok({ avatars, rest: ids.slice(i) });
    }
    if (req.method === "GET") {
      const card = readJson("characters/" + id + "/card.json", null);
      if (!card) return err(404, "not found");
      // the same rev a summary carries, so the client can tell whether its copy is current
      let st = null;
      try { st = typeof fsx.stat === "function" ? fsx.stat("characters/" + id + "/card.json") : null; } catch {}
      return ok({ ...card, id, ...(st ? { rev: st.size + ":" + st.mtimeMs } : {}) });
    }
    if (req.method === "PUT") {
      const b = body();
      if (!b.name) return err(400, "name required");
      // a start-up summary carries none of the card's texts: written as a whole card it would
      // blank them. The app loads the full card first; this catches any path that did not.
      if (b._stub === true || b.stub === true) return err(409, "this is a summary of the character, not the whole card: load the card first");
      // Canonical card fields + verbatim studio metadata bag (favorites, colors,
      // sprites, variants, stats…) — the card is storage, assembly reads the card fields.
      const prev = readJson("characters/" + id + "/card.json", {});
      const card = {
        ...prev,
        ...b,
        spec: "chara_card_v2", name: String(b.name),
        description: b.description || "", personality: b.personality || "",
        scenario: b.scenario || "", first_mes: b.first_mes || "", mes_example: b.mes_example || "",
        ...(typeof b.system_prompt === "string" && b.system_prompt ? { system_prompt: b.system_prompt } : {}),
        ...(typeof b.post_history_instructions === "string" && b.post_history_instructions ? { post_history_instructions: b.post_history_instructions } : {}),
        ...(Array.isArray(b.alternate_greetings) ? { alternate_greetings: b.alternate_greetings.map(String) } : {}),
        ...(typeof b.creator_notes === "string" && b.creator_notes ? { creator_notes: b.creator_notes } : {}),
        ...(Array.isArray(b.tags) ? { tags: b.tags.map(String) } : {}),
        ...(typeof b.avatar === "string" && b.avatar.startsWith("data:") ? { avatar: b.avatar } : {}),
      };
      // a whole card carries only the studio keys the app manages: the others (written by
      // Molfar, imports or other tools) stay as they are on disk instead of vanishing
      if (b.studio && typeof b.studio === "object" && prev.studio && typeof prev.studio === "object") {
        const kept = Object.fromEntries(Object.entries(prev.studio).filter(([k]) => !APP_STUDIO_KEYS.includes(k)));
        card.studio = { ...kept, ...b.studio };
      }
      delete card.id;
      keepStoredSpriteImages(prev, card);
      writeJson("characters/" + id + "/card.json", card);
      return ok({ ok: true, id });
    }
    // only what changed: {set, unset, studio, studioUnset}. A card with its
    // emotion images inside runs to megabytes, past the engine's 1 MB cap on
    // app requests, so the app sends a whole card only when it creates one.
    if (req.method === "PATCH") {
      const b = body();
      const prev = readJson("characters/" + id + "/card.json", null);
      if (!prev) return err(404, "character not found");
      const card = { ...prev };
      const set = b.set && typeof b.set === "object" ? b.set : {};
      for (const [k, v] of Object.entries(set)) {
        if (k === "id" || k === "studio" || k === "spec") continue;
        if (k === "avatar" && !(typeof v === "string" && v.startsWith("data:"))) continue; // a served URL is not the image
        card[k] = v;
      }
      if (typeof card.name !== "string" || !card.name) return err(400, "name required");
      for (const k of Array.isArray(b.unset) ? b.unset : []) {
        if (typeof k === "string" && !["name", "spec", "studio", "avatar"].includes(k)) delete card[k];
      }
      if ((b.studio && typeof b.studio === "object") || Array.isArray(b.studioUnset)) {
        const st = { ...(prev.studio && typeof prev.studio === "object" ? prev.studio : {}) };
        for (const [k, v] of Object.entries(b.studio || {})) st[k] = v;
        for (const k of Array.isArray(b.studioUnset) ? b.studioUnset : []) if (typeof k === "string") delete st[k];
        card.studio = st;
        keepStoredSpriteImages(prev, card);
      }
      writeJson("characters/" + id + "/card.json", card);
      return ok({ ok: true, id });
    }
    if (req.method === "DELETE") {
      try {
        fsx.remove("characters/" + id);
        // a deleted character takes its solo chats with it (the studio UI
        // always showed it that way; orphan chats can no longer generate)
        try {
          for (const f of fsx.list("chats")) {
            if (!f.endsWith(".meta.json")) continue;
            const meta = readJson("chats/" + f, null);
            if (meta && meta.characterId === id && !meta.groupId) {
              chatDelete(fsx, meta);
            }
          }
        } catch {}
        return ok({ ok: true });
      } catch { return ok({ ok: false }); }
    }
  }

  // a deleted group takes its chats with it (they cannot open without it); members stay
  if (head === "groups" && id && req.method === "DELETE") {
    // a group file already gone still sweeps its chats
    try { fsx.remove("groups/" + id + ".json"); } catch {}
    try {
      for (const f of fsx.list("chats")) {
        if (!f.endsWith(".meta.json")) continue;
        const meta = readJson("chats/" + f, null);
        if (meta && (meta.groupId === id || meta.characterId === id)) {
          chatDelete(fsx, meta);
        }
      }
    } catch {}
    return ok({ ok: true });
  }

  // ---------- agent presets (agents/presets/<id>.json) and the default one (agents/settings.json) ----------
  function loadAgentPresets() {
    const out = {};
    let files = [];
    try { files = fsx.list("agents/presets").filter((f) => f.endsWith(".json")); } catch {}
    for (const f of files) {
      const pid = f.slice(0, -5);
      const pr = cleanAgentPreset(readJson("agents/presets/" + f, null), pid);
      if (pr) out[pid] = pr;
    }
    return out;
  }
  if (head === "agent-presets") {
    if (req.method === "GET" && !id) return ok({ items: Object.values(loadAgentPresets()) });
    if (!id) return err(400, "preset id required");
    if (req.method === "GET") { const v = loadAgentPresets()[id]; return v ? ok(v) : err(404, "not found"); }
    if (req.method === "PUT") {
      const v = cleanAgentPreset(body(), id);
      if (!v) return err(400, "a preset needs an items list");
      writeJson("agents/presets/" + id + ".json", v);
      return ok(v);
    }
    if (req.method === "DELETE") { try { fsx.remove("agents/presets/" + id + ".json"); return ok({ ok: true }); } catch { return ok({ ok: false }); } }
  }
  if (head === "agent-settings" && !id) {
    // { defaultPreset: string|null, silentNotes: boolean }; a PUT changes only the fields it names
    const cur = readJson("agents/settings.json", {});
    const view = () => ({ defaultPreset: cur.defaultPreset || null, silentNotes: cur.silentNotes === true });
    if (req.method === "GET") return ok(view());
    if (req.method === "PUT") {
      const b = body();
      if ("defaultPreset" in b) {
        const d = b.defaultPreset;
        if (d != null && !(typeof d === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(d))) return err(400, "defaultPreset must be a preset id or null");
        cur.defaultPreset = d ?? null;
      }
      if ("silentNotes" in b) {
        if (typeof b.silentNotes !== "boolean") return err(400, "silentNotes must be true or false");
        cur.silentNotes = b.silentNotes;
      }
      writeJson("agents/settings.json", { defaultPreset: cur.defaultPreset ?? null, ...(cur.silentNotes === true ? { silentNotes: true } : {}) });
      return ok(view());
    }
  }

  // ---------- generic JSON entities ----------
  for (const kind of ["personas", "presets", "regex", "groups", "lorebooks"]) {
    if (head !== kind) continue;
    // ?summaries=1: the books without their entries, as /bootstrap sends them (`pending` = not indexed yet, ask again)
    if (kind === "lorebooks" && req.method === "GET" && !id && req.query && req.query.summaries) {
      const shelf = bookSummaries(fsx, 5000);
      return ok({ items: shelf.books, pending: shelf.pending });
    }
    // a summary carries no entries: written as a whole book it would blank them. The app loads the book first;
    // this catches any path that did not.
    if (kind === "lorebooks" && (req.method === "PUT" || req.method === "PATCH") && (body().stub === true || body()._stub === true)) {
      return err(409, "this is a summary of the book, not the whole book: load the book first");
    }
    if (req.method === "GET" && !id) {
      let items = [];
      try {
        items = fsx.list(kind).filter((f) => f.endsWith(".json") && !f.startsWith("_"))
          .map((f) => readJson(kind + "/" + f, null)).filter(Boolean);
      } catch {}
      return ok({ items });
    }
    // many scripts in one call (a preset import carries hundreds, and every route call recompiles this file)
    if (kind === "regex" && id === "batch" && req.method === "POST") {
      const items = Array.isArray(body().items) ? body().items.slice(0, 1000) : [];
      let written = 0;
      for (const it of items) {
        if (!it || typeof it !== "object" || typeof it.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(it.id)) continue;
        writeJson("regex/" + it.id + ".json", it);
        written++;
      }
      return ok({ ok: true, written });
    }
    if (!id) return err(400, kind + " id required");
    if (req.method === "GET") {
      const v = readJson(kind + "/" + id + ".json", null);
      return v ? ok({ ...v, id }) : err(404, "not found");
    }
    if (req.method === "PUT") { writeJson(kind + "/" + id + ".json", { ...body(), id }); return ok({ ok: true, id }); }
    // PATCH merges into what's on disk — no client read-modify-write, no lost
    // updates when two clients touch different fields of the same entity
    if (req.method === "PATCH") {
      const cur = readJson(kind + "/" + id + ".json", null);
      if (!cur) return err(404, "not found");
      writeJson(kind + "/" + id + ".json", { ...cur, ...body(), id: cur.id ?? id });
      return ok({ ok: true, id });
    }
    if (req.method === "DELETE") { try { fsx.remove(kind + "/" + id + ".json"); return ok({ ok: true }); } catch { return ok({ ok: false }); } }
  }

  // ---------- settings ----------
  // library: the studio's local collections (themes, quick replies, tags,
  // folders, backgrounds, data bank) — ONE json file so agents can read and
  // edit the whole app in one glance next to settings.json.
  if (head === "library" && !id) {
    if (req.method === "GET") return ok(readJson("library.json", {}));
    if (req.method === "PUT") {
      const b = body();
      if (!b || typeof b !== "object") return err(400, "library object required");
      writeJson("library.json", b);
      return ok(b);
    }
  }

  if (head === "settings" && !id) {
    if (req.method === "GET") return ok(readJson("settings.json", { model: null, personaId: null }));
    if (req.method === "PUT") {
      const b = body();
      const cur = readJson("settings.json", { model: null, personaId: null });
      if ("model" in b) cur.model = b.model;
      if ("personaId" in b) cur.personaId = b.personaId;
      // `ui` carries the ENTIRE studio UI settings object — agents edit it
      // on disk (data/settings.json) and every open client picks it up live
      // via the data-watcher look_changed → hydrate.
      if ("ui" in b && b.ui && typeof b.ui === "object") cur.ui = b.ui;
      writeJson("settings.json", cur);
      return ok(cur);
    }
  }

  // ---------- peek: assembled prompt ----------
  // named setups of a preset's Choices (Molfar.Vertep#526): presetId -> { items: [{ id, name, picks, at }], defaultId }.
  // The starred setup's picks are mirrored into preset-defaults.json, which new chats read, so that path is unchanged;
  // a preset that has only an older default shows it as one setup with no name ("My default" on screen).
  if (head === "preset-setups") {
    const stored = () => { const all = readJson("preset-setups.json", {}); return all && typeof all === "object" && !Array.isArray(all) ? all : {}; };
    const view = () => {
      const out = {};
      for (const [pid, v] of Object.entries(stored())) { const c = cleanPresetSetups(v); if (c.items.length) out[pid] = c; }
      const defs = readJson("preset-defaults.json", {});
      for (const [pid, picks] of Object.entries(defs && typeof defs === "object" ? defs : {})) {
        if (out[pid] || !picks || typeof picks !== "object" || Array.isArray(picks)) continue;
        out[pid] = { items: [{ id: "mine", name: "", picks: cleanPresetVars(picks), at: 0 }], defaultId: "mine" };
      }
      return out;
    };
    if (!id && req.method === "GET") return ok(view());
    if (id && req.method === "PUT") {
      if (!readJson("presets/" + id + ".json", null)) return err(404, "preset not found");
      const v = cleanPresetSetups(body());
      const all = stored();
      if (v.items.length) all[id] = v;
      else delete all[id];
      writeJson("preset-setups.json", all);
      const defs = readJson("preset-defaults.json", {});
      const next = { ...(defs && typeof defs === "object" && !Array.isArray(defs) ? defs : {}) };
      const star = v.items.find((x) => x.id === v.defaultId);
      if (star) next[id] = star.picks;
      else delete next[id];
      writeJson("preset-defaults.json", next);
      return ok(view());
    }
  }
  // the user's own default choices per preset (presetId -> picks), for chats a
  // character has no memory for; a stock preset can have them too
  if (head === "preset-defaults") {
    const all = readJson("preset-defaults.json", {});
    if (!id && req.method === "GET") return ok(all && typeof all === "object" ? all : {});
    if (id && req.method === "PUT") {
      if (!readJson("presets/" + id + ".json", null)) return err(404, "preset not found");
      const b = body();
      const next = { ...(all && typeof all === "object" ? all : {}) };
      const vars = b.vars && typeof b.vars === "object" && !Array.isArray(b.vars) ? cleanPresetVars(b.vars) : null;
      if (vars) next[id] = vars;
      else delete next[id];
      writeJson("preset-defaults.json", next);
      return ok(next);
    }
  }
  // the app features a preset asks about (#237): { features: [{ name, on, used }] } for the chat in ?chatId
  if (head === "preset-features" && id && req.method === "GET") {
    const preset = readJson("presets/" + id + ".json", null);
    if (!preset) return err(404, "preset not found");
    const chatId = req.query && typeof req.query.chatId === "string" && /^[\w-]{1,200}$/.test(req.query.chatId) ? req.query.chatId : "";
    const meta = chatId ? readJson("chats/" + chatId + ".meta.json", null) : null;
    const on = chatFeatures(fsx, meta || {});
    const used = presetFeatureNames(preset);
    return ok({ features: FEATURE_NAMES.map((name) => ({ name, on: on[name] === true, used: used.includes(name) })) });
  }
  // per-character memory for the new-chat step: { presetId, vars } or nulls
  if (head === "preset-memory" && id && req.method === "GET") {
    return ok(presetMemory(fsx, id) || { presetId: null, vars: {} });
  }
  // token costs of a preset and its options: { chatId? } reads that chat's picks, { vars? } overrides them,
  // { only: "total" } skips the per-option costs (the slow part: the UI asks for them once per preset)
  if (head === "preset-costs" && id && req.method === "POST") {
    const preset = readJson("presets/" + id + ".json", null);
    if (!preset) return err(404, "preset not found");
    const b = body();
    const cm = typeof b.chatId === "string" && b.chatId ? readJson("chats/" + b.chatId + ".meta.json", null) : null;
    const meta = { ...(cm || {}) };
    if (b.vars) meta.presetVars = { ...(meta.presetVars || {}), [id]: { ...((meta.presetVars || {})[id] || {}), ...cleanPresetVars(b.vars) } };
    // with a chat, what its features make of the preset; without one the guide to the notes is counted whole
    return ok(presetCosts(preset, meta, b.only === "total", cm ? chatFeatures(fsx, cm) : null));
  }
  if (head === "prompt" && id === "preview" && req.method === "POST") {
    const b = body();
    const chat = loadChat(fsx, b.chatId);
    if (!chat) return err(404, "chat not found");
    const members = chatMembers(fsx, chat.meta);
    let msgs = chat.msgs;
    // message-scoped: simulate the prompt AS OF the peeked message, not the
    // chat's current tail. a user message includes itself (a generation would
    // answer it); an assistant message excludes itself (its prompt ended at
    // the previous turn)
    if (b.messageId) {
      const idx = chat.msgs.findIndex((m) => m.id === b.messageId);
      if (idx < 0) return err(404, "message not found");
      msgs = chat.msgs.slice(0, chat.msgs[idx].role === "user" ? idx + 1 : idx);
    }
    if (b.userText && String(b.userText).trim()) {
      const pk = splitDirections(String(b.userText));
      msgs = msgs.concat([{ id: "peek", name: chatUserName(fsx, chat.meta), charId: null, role: "user", text: pk.text, swipes: [pk.text], swipe: 0, ...(pk.directions.length ? { directions: pk.directions } : {}) }]);
    }
    // semantic prep mirrors the send path (dry run): one extra pass when
    // vectors are in play, so the peek shows the true request
    if (host.llm.embed && embedCap(fsx)) {
      const scanEmbedText = (b.userText && String(b.userText).trim() ? String(b.userText) + "\n" : "") + msgs.slice(-4).map((m) => m.text || "").join("\n");
      const personaIdsP = (() => {
        const pid = chat.meta.personaId || (() => { try { return JSON.parse(fsx.read("settings.json")).personaId; } catch { return null; } })();
        const per = pid ? readJson("personas/" + pid + ".json", null) : null;
        return per && Array.isArray(per.lorebookIds) ? per.lorebookIds : [];
      })();
      const work = semanticEmbedWork(fsx, chat.meta, personaIdsP, scanEmbedText);
      const haveScan = host.llm.embedResults && host.llm.embedResults.scan !== undefined;
      if (work && !haveScan) {
        host.llm.embed("scan", { texts: [scanEmbedText, ...work.needed.map((e) => e.text)], kinds: ["query", ...work.needed.map(() => "document")] });
        return { __llmPending: true, stash: { wiEmbed: work.needed } };
      }
      if (work && haveScan) {
        const res = host.llm.embedResults.scan;
        if (Array.isArray(res)) {
          const peekInfo = host.llm.embedInfo && host.llm.embedInfo.scan;
          const peekModel = peekInfo && typeof peekInfo.model === "string" ? peekInfo.model : "";
          setEmbedCap(fsx, true, peekModel);
          if (Array.isArray(req.stash && req.stash.wiEmbed) && req.stash.wiEmbed.length) cacheWiVectorBatch(fsx, req.stash.wiEmbed, res.slice(1), peekModel, (m) => host.log(m));
        }
      }
    }
    const scanVecPeek = host.llm.embedResults && Array.isArray(host.llm.embedResults.scan) && host.llm.embedResults.scan[0] ? host.llm.embedResults.scan[0] : null;
    // the speaker a real generation from this point would use: the peeked
    // reply's own author, else the group's next in rotation
    const peekGroup = chatGroup(fsx, chat.meta);
    const peeked = b.messageId ? chat.msgs.find((m) => m.id === b.messageId) : null;
    const lastReply = [...msgs].reverse().find((m) => m.role === "char" && !m.picture);
    const peekVoices = chatVoices(peekGroup, members, chat.meta.groupId);
    const peekSpeaker = (peeked && peeked.role === "char" && peekVoices.find((m) => m.id === peeked.charId))
      || (isNarratorGroup(peekGroup) ? peekVoices[peekVoices.length - 1] : null)
      || (peekGroup ? groupTurnPlan(peekGroup, members, lastReply ? lastReply.charId : null, b.userText || "", null, silentTurns(msgs, members, false), directionScene(fsx, { ...chat.meta, id: chat.meta.id || b.chatId }, members, msgs), lastMarks(msgs, members, chatUserName(fsx, chat.meta)))[0] : null)
      || members[0] || null;
    const scanInfoPeek = host.llm.embedInfo && host.llm.embedInfo.scan;
    const scanModelPeek = scanInfoPeek && typeof scanInfoPeek.model === "string" ? scanInfoPeek.model : "";
    const a = assemble(fsx, chat.meta, msgs, peekSpeaker, null, { limits: limitsOf(body()), ceilings: ceilingsOf(host, req), dryRun: true, scanVec: scanVecPeek, scanModel: scanModelPeek, gen: "preview" });
    // tool defs ride the peek exactly as a send would (the wantsTools sibling
    // set) when the caller asks for them — host.siblingTools is absent on
    // engine builds without that contract
    const toolDefs = host && Array.isArray(host.siblingTools) ? host.siblingTools : null;
    return ok({
      systemPrompt: a.systemPrompt, messages: a.messages, presetParams: a.presetParams, presetName: a.presetName,
      // where each part came from (the engine's inspector shows the same for a real send)
      ...(() => {
        const loc = locateSources(a.sources, a.systemPrompt, a.messages);
        return { sources: { ...a.sources, parts: a.sources.parts.map((p, i) => ({ ...p, located: loc.located[i] })) }, sourceSpans: loc.spans };
      })(),
      // the rest of the exact request envelope a generation would send
      // (chat profile model, else the global engine model — same resolution
      // a send uses)
      model: chat.meta.model != null ? chat.meta.model : (() => { try { return JSON.parse(fsx.read("settings.json")).model; } catch { return null; } })(),
      ...(a.reasoning ? { reasoning: a.reasoning } : {}),
      ...(a.reasoningTags ? { reasoningTags: a.reasoningTags } : {}),
      ...(a.thinkingBudget ? { thinkingBudget: a.thinkingBudget } : {}),
      ...(a.promptFormat ? { promptFormat: a.promptFormat } : {}),
      ...(a.assistantPrefill ? { assistantPrefill: a.assistantPrefill } : {}),
      ...(a.shape ? { shape: a.shape } : {}),
      ...(toolDefs && toolDefs.length ? { tools: toolDefs } : {}),
    });
  }

  // ---------- what fired (#253): the log `assemble` keeps per chat; null before the first reply after the update ----------
  // ?brief=1: only the numbers the chat header shows (the entries of the last reply, the replies counted)
  if (head === "fired-log" && req.method === "GET") {
    const cid = req.query && typeof req.query.chatId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(req.query.chatId) ? req.query.chatId : "";
    if (!cid) return err(400, "chatId required");
    const log = readJson("fired-log/" + cid + ".json", null);
    if (!log || typeof log !== "object" || log.v !== 1) return ok({ chatId: cid, log: null });
    if (req.query.brief) return ok({ chatId: cid, brief: { replies: log.replies, since: log.since, loreFired: log.last && Array.isArray(log.last.fired) ? log.last.fired.length : 0 } });
    return ok({ chatId: cid, log });
  }

  // ---------- what the chat's books hold (#258 never fired, #259 entry vectors): read-only, next to the fired log ----------
  if (head === "fired-books" && req.method === "GET") {
    const cid = req.query && typeof req.query.chatId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(req.query.chatId) ? req.query.chatId : "";
    if (!cid) return err(400, "chatId required");
    const chat = loadChat(fsx, cid);
    if (!chat) return err(404, "chat not found");
    const log = readJson("fired-log/" + cid + ".json", null);
    return ok(chatBookReport(fsx, chat.meta, log && typeof log === "object" && log.v === 1 ? log : null));
  }

  // ---------- secret entries of a chat and who knows them (#416) ----------
  // GET ?chatId=: the secret entries of the chat's books with their knowers (from the start, heard, added by hand) and
  // the people of the latest Dashboard snapshot (the names the panel suggests). POST {chatId, entry, who, op}: add or
  // remove one knower by hand; only this list is stored, the rest is read from the chat at every scan.
  if (head === "lore-known" && req.method === "GET") {
    const cid = req.query && typeof req.query.chatId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(req.query.chatId) ? req.query.chatId : "";
    if (!cid) return err(400, "chatId required");
    const chat = loadChat(fsx, cid);
    if (!chat) return err(404, "chat not found");
    const { persona, userName } = chatPersona(fsx, chat.meta);
    const bound = new Set([...(chat.meta.lorebookIds || []), ...((persona && persona.lorebookIds) || []), ...worldBookOf(chat.meta)].filter((x) => typeof x === "string" && x));
    const line = chat.msgs.filter((m) => m && m.role !== "system" && m.hidden !== true);
    const lore = loreContext(fsx, chat.meta, line, userName, null);
    const entries = [];
    for (const book of readBoundBooks(fsx, bound)) {
      (book.entries || []).forEach((entry, i) => {
        const sec = entry && entry.enabled !== false ? secretOf(entry) : null;
        if (!sec || entries.length >= 200) return;
        const key = (book.id || book.name) + "#" + (entry.uid ?? i);
        entries.push({ key, bookId: book.id || book.name, book: book.name || book.id || "", title: wiTitle(entry), cover: !!sec.cover, reveal: sec.reveal, knowers: lore.knowersOf(key, sec, entry) });
      });
    }
    const dash = jsonAt(fsx, "dashboard/state/" + cid + ".json");
    // the names the panel suggests: who the latest snapshot lists, and the player's character
    const present = presenceOfLine(line, dash).filter(Boolean).pop();
    const people = [];
    for (const n of [...(present ? [...present] : []), String(userName || "")]) if (n && !people.some((x) => sameKnower(x, n))) people.push(n);
    return ok({ chatId: cid, entries, people });
  }
  if (head === "lore-known" && req.method === "POST") {
    const b = body();
    const cid = typeof b.chatId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(b.chatId) ? b.chatId : "";
    if (!cid || !loadChat(fsx, cid)) return err(404, "chat not found");
    const key = typeof b.entry === "string" && LORE_ENTRY_KEY.test(b.entry) ? b.entry : "";
    if (!key) return err(400, "entry must be <bookId>#<uid>");
    const who = secretNames([b.who])[0] || "";
    if (!who) return err(400, "who required");
    if (b.op !== "add" && b.op !== "remove") return err(400, "op must be add or remove");
    const list = loreKnownOf(fsx, cid);
    const without = (m) => {
      const rest = (m[key] || []).filter((n) => !sameKnower(n, who));
      if (rest.length) m[key] = rest;
      else delete m[key];
    };
    const into = (m) => {
      m[key] = secretNames([...(m[key] || []), who]);
    };
    if (b.op === "add") {
      without(list.remove);
      into(list.add);
    } else {
      without(list.add);
      into(list.remove);
    }
    // a chat keeps at most 500 entries in each list: the oldest keys go first
    for (const m of [list.add, list.remove]) for (const k of Object.keys(m).slice(0, Math.max(0, Object.keys(m).length - 500))) delete m[k];
    fsx.write(LORE_KNOWN_DIR + cid + ".json", JSON.stringify({ v: 1, add: list.add, remove: list.remove }));
    return ok({ ok: true });
  }

  // ---------- world info status: what ACTUALLY fires for a chat ----------
  // Same activation path a generation runs, with real budget numbers — the
  // app's "active entries" viewer shows this instead of a mock.
  if (head === "wi-status" && req.method === "POST") {
    const b = body();
    const chat = loadChat(fsx, String(b.chatId || ""));
    if (!chat) return err(404, "chat not found");
    const personaId = chat.meta.personaId || (() => { try { return JSON.parse(fsx.read("settings.json")).personaId; } catch { return null; } })();
    const persona = personaId ? readJson("personas/" + personaId + ".json", null) : null;
    const preset = budgeted(readJson("presets/" + (chat.meta.presetId || defaultPresetId(fsx)) + ".json", null), limitsOf(b));
    // what a normal send by the chat's (first) character would see
    const members = chatMembers(fsx, chat.meta);
    const lead = members[0] || null;
    // the scope the app sends before each generation (global books + the
    // cards' own and linked ones): a chat with no send yet has none stored
    const peekGroupCfg = chatGroup(fsx, chat.meta);
    const globalIds = (() => {
      try {
        // from the summaries (an index), not by parsing every book
        return bookSummaries(fsx, 8000).books.filter((b) => b.globalActive === true).map((b) => b.id);
      } catch { return []; }
    })();
    const wi = activateWorldInfo(
      fsx, chat.meta,
      chat.msgs.filter((m) => m.role !== "system" && m.hidden !== true),
      [...(persona?.lorebookIds || []), ...globalIds, ...cardBookIds(members.map((m) => m.card)), ...groupBookIds(peekGroupCfg)], wiBudgetChars(preset),
      {
        dryRun: true, config: preset && preset.studio && preset.studio.worldInfo,
        excludeBookIds: groupExcludedBookIds(peekGroupCfg, members, lead ? lead.id : null),
        speaker: lead ? { id: lead.id, name: lead.name, tags: lead.card && lead.card.tags } : null,
        lore: (() => {
          const names = lead ? cardNameSet(lead.card) : new Set();
          const narr = !!(peekGroupCfg && (peekGroupCfg.generationMode === "append" || peekGroupCfg.generationMode === "narrator"));
          const line = chat.msgs.filter((m) => m && m.role !== "system" && m.hidden !== true);
          return loreContext(fsx, chat.meta, line, chatPersona(fsx, chat.meta).userName, { names, several: narr || names.size !== 1 });
        })(),
        genTypes: ["normal"],
        scene: sceneContext(fsx, chat.meta, chat.msgs.filter((m) => m && m.role !== "system" && m.hidden !== true)),
        characterBookIds: cardBookIds(members.map((m) => m.card)),
        sources: (() => {
          const card = lead ? lead.card : null;
          return {
            description: card ? card.description : null,
            personality: card ? card.personality : null,
            scenario: card ? card.scenario : null,
            persona: persona ? persona.description : null,
          };
        })(),
      },
    );
    return ok({
      fired: wi.trace, skipped: wi.skipped, blocked: wi.blocked,
      usedChars: wi.used, budgetChars: wi.budgetChars, scanDepth: wi.scanDepth,
      contextTokens: presetMaxCtx(preset),
    });
  }

  // ---------- keyword test: the real scanner on pasted text ----------
  // {text, books?: [book] (the editor's copy, unsaved edits included) | bookIds?: [id], chatId?}.
  // A dry run: nothing is consumed; a chat lends its timed state, message
  // count and card fields, the scan itself sees only the pasted text.
  if (head === "wi-test" && req.method === "POST") {
    const b = body();
    const text = typeof b.text === "string" ? b.text.slice(0, 200000) : "";
    let books;
    if (Array.isArray(b.books)) books = b.books.slice(0, 50).filter((x) => x && typeof x === "object" && Array.isArray(x.entries));
    else if (Array.isArray(b.bookIds)) {
      books = b.bookIds.filter((x) => typeof x === "string" && /^[\w-]{1,128}$/.test(x))
        .map((x) => readJson("lorebooks/" + x + ".json", null)).filter(Boolean);
    } else return err(400, "books or bookIds required");
    const chat = b.chatId ? loadChat(fsx, String(b.chatId)) : null;
    if (b.chatId && !chat) return err(404, "chat not found");
    const preset = budgeted(readJson("presets/" + ((chat && chat.meta.presetId) || defaultPresetId(fsx)) + ".json", null), limitsOf(b));
    const card = chat && chat.meta.characterId ? resolveCardVariants(readJson("characters/" + chat.meta.characterId + "/card.json", null), chat.meta.fieldVariantSelection) : null;
    const wi = activateWorldInfo(fsx, chat ? chat.meta : {}, [{ text }], [], wiBudgetChars(preset), {
      dryRun: true, books, config: preset && preset.studio && preset.studio.worldInfo,
      tick: chat ? chat.msgs.filter((m) => m.role !== "system" && m.hidden !== true).length + 1 : 1,
      sources: card ? { description: card.description, personality: card.personality, scenario: card.scenario } : {},
      speaker: card ? { id: chat.meta.characterId, name: card.name, tags: card.tags } : null,
      genTypes: ["normal"],
      scene: sceneContext(fsx, chat ? chat.meta : {}, chat ? chat.msgs.filter((m) => m && m.role !== "system" && m.hidden !== true) : [], b.scene),
      characterBookIds: card ? cardBookIds([card]) : [],
    });
    return ok({ fired: wi.trace, skipped: wi.skipped, blocked: wi.blocked, usedChars: wi.used, budgetChars: wi.budgetChars });
  }

  // ---------- files of deleted chats (Settings > Data) ----------
  if (head === "leftovers" && !id && (req.method === "GET" || req.method === "DELETE")) {
    const all = chatLeftovers(fsx);
    if (req.method === "GET") return ok({ files: all.length, chats: new Set(all.map((f) => f.id)).size, bytes: all.reduce((n, f) => n + f.size, 0) });
    // a call has a time limit and a removal takes some milliseconds: the page asks again while files are left
    let removed = 0;
    for (const f of all.slice(0, 1000)) { try { fsx.remove(f.path); removed++; } catch {} }
    return ok({ removed, left: all.length - removed });
  }

  // ---------- export backup (zip, store entries) ----------
  if (head === "export" && id === "backup" && req.method === "GET") {
    const files = [];
    const usedNames = new Set();
    // Names are deduped WITHIN a folder: a character and a book that share a
    // name are two different files in two different places, and renaming one
    // of them to "-2" only makes the zip harder to read.
    const unameIn = (dir, base, ext) => {
      let n = base + ext, i = 2;
      while (usedNames.has(dir + "/" + n)) n = base + "-" + i++ + ext;
      usedNames.add(dir + "/" + n);
      return n;
    };
    const uname = (base, ext) => unameIn("characters", base, ext);
    const chars = [];
    try {
      for (const cid of fsx.list("characters")) {
        const card = readJson("characters/" + cid + "/card.json", null);
        if (!card) continue;
        const file = uname(slug(card.name || cid), ".json");
        files.push({ name: "characters/" + file, text: JSON.stringify(card, null, 2) });
        const st = card.studio && typeof card.studio === "object" ? card.studio : {};
        chars.push({
          id: cid, slug: file.replace(/\.json$/, ""), name: card.name,
          links: { embedded: st.embeddedLorebookId || null, linked: Array.isArray(st.linkedLorebookIds) ? st.linkedLorebookIds : [] },
        });
      }
    } catch {}
    const groups = [];
    const idToName = new Map(chars.map((c) => [c.id, c.name]));
    try {
      for (const gid of fsx.list("groups")) {
        // fsx.list returns full filenames ("grp_x.json") — don't append again
        const g = readJson("groups/" + (gid.endsWith(".json") ? gid : gid + ".json"), null);
        if (!g) continue;
        const file = uname(slug(g.name || gid), ".json");
        // _memberNames ride along so a restore can remap member ids after
        // characters are re-created under fresh (name-derived) ids
        const memberNames = (g.memberIds || []).map((mid) => idToName.get(mid) ?? null);
        files.push({ name: "groups/" + file, text: JSON.stringify({ ...g, _file: file.replace(/\.json$/, ""), _memberNames: memberNames }, null, 2) });
        groups.push({ id: gid.replace(/\.json$/, ""), slug: file.replace(/\.json$/, ""), name: g.name });
      }
    } catch {}
    const presets = {};
    try {
      for (const f of fsx.list("presets").filter((x) => x.endsWith(".json"))) {
        const preset = readJson("presets/" + f, null);
        if (preset) presets[preset.name || f.replace(/\.json$/, "")] = preset;
      }
    } catch {}
    if (Object.keys(presets).length) files.push({ name: "User Settings/openai_settings.json", text: JSON.stringify(presets, null, 2) });
    try {
      for (const f of fsx.list("regex").filter((x) => x.endsWith(".json"))) {
        const s = readJson("regex/" + f, null);
        if (!s) continue;
        const ax = regexAxes(s);
        const NUM = { user_input: 1, ai_output: 2, slash: 3, wi: 5, reasoning: 6 };
        const rid2 = slug(s.scriptName || f);
        files.push({
          name: "User Settings/regex/" + rid2 + ".json",
          text: JSON.stringify({
            id: rid2, scriptName: s.scriptName || rid2,
            findRegex: "/" + String(s.findRegex || "").replace(/(?<!\\)\//g, "\\/") + "/" + (typeof s.flags === "string" ? s.flags : "g"),
            replaceString: s.replaceString || "",
            trimStrings: Array.isArray(s.trimStrings) ? s.trimStrings : [],
            placement: ax.where.map((p) => NUM[p]).filter(Boolean),
            disabled: s.disabled === true,
            markdownOnly: ax.markdownOnly, promptOnly: ax.promptOnly, runOnEdit: s.runOnEdit === true,
            substituteRegex: s.macroMode === "raw" ? 1 : s.macroMode === "escaped" ? 2 : 0,
            minDepth: s.minDepth ?? null, maxDepth: s.maxDepth ?? null,
          }, null, 2),
        });
      }
    } catch {}
    // book names, so anything that points at a book can travel by name: ids
    // are re-minted on the machine that restores, so an id reference is a
    // dangling one the moment it leaves this install
    const bookNames = new Map();
    try {
      for (const f of fsx.list("lorebooks").filter((x) => x.endsWith(".json"))) {
        const b = readJson("lorebooks/" + f, null);
        if (b) bookNames.set(b.id || f.replace(/\.json$/, ""), b.name || f.replace(/\.json$/, ""));
      }
    } catch {}
    const presetNames = new Map();
    try {
      for (const f of fsx.list("presets").filter((x) => x.endsWith(".json"))) {
        const p = readJson("presets/" + f, null);
        if (p) presetNames.set(p.id || f.replace(/\.json$/, ""), p.name || f.replace(/\.json$/, ""));
      }
    } catch {}
    const namesOf = (ids, map) => (Array.isArray(ids) ? ids.map((x) => map.get(x)).filter(Boolean) : []);
    // Personas travelled as a flat {name: description} map, so a restore
    // rebuilt them with the default avatar, no title, no pronouns, no bound
    // characters, no linked books and nothing marked default — which is what
    // made personas behave as if they had been reset on the second device.
    // The full record rides its own file; the flat map stays for other tools.
    let personas = {};
    try {
      for (const f of fsx.list("personas").filter((x) => x.endsWith(".json"))) {
        const p = readJson("personas/" + f, null);
        if (!p) continue;
        const name = p.name || f.replace(/\.json$/, "");
        personas[name] = p.description || "";
        files.push({
          name: "personas/" + unameIn("personas", slug(name), ".json"),
          text: JSON.stringify({
            ...p,
            name,
            _lorebookNames: namesOf(p.lorebookIds, bookNames),
            _boundNames: namesOf(p.boundCharacterIds, idToName),
          }, null, 2),
        });
      }
    } catch {}
    files.push({ name: "User Settings/personas.json", text: JSON.stringify(personas, null, 2) });
    try {
      for (const f of fsx.list("lorebooks").filter((x) => x.endsWith(".json"))) {
        const book = readJson("lorebooks/" + f, null);
        if (!book) continue;
        // to the public world-info shape: entries keyed by uid. EVERY field
        // the importer reads is written back, or a book that leaves in a
        // backup comes home without its timed effects, groups, recursion
        // flags or extra match sources.
        const entries = {};
        (book.entries || []).forEach((entry, i) => {
          const ms = entry.matchSources || {};
          entries[entry.uid != null ? entry.uid : i] = {
            uid: entry.uid != null ? entry.uid : i,
            key: entry.keys || [], keysecondary: entry.secondaryKeys || [],
            comment: entry.memo || entry.title || "",
            content: entry.content || "", constant: isConstantEntry(entry), selective: false,
            vectorized: entry.status === "vectorized",
            selectiveLogic: { AND_ANY: 0, NOT_ALL: 1, NOT_ANY: 2, AND_ALL: 3 }[entry.selectiveLogic] ?? 0,
            order: entry.order ?? 100, position: { before_char: 0, after_char: 1, before_an: 2, after_an: 3, at_depth: 4, before_em: 5, after_em: 6, before_examples: 5, after_examples: 6 }[entry.position] ?? 1,
            depth: entry.depth ?? 4, role: { system: 0, user: 1, assistant: 2 }[entry.role] ?? 0,
            disable: entry.enabled === false,
            probability: entry.probability != null ? entry.probability : 100,
            useProbability: entry.probability != null && entry.probability < 100,
            excludeRecursion: entry.nonRecursable === true,
            preventRecursion: entry.preventFurtherRecursion === true,
            delayUntilRecursion: entry.delayUntilRecursion ?? false,
            ignoreBudget: entry.ignoreBudget === true,
            matchWholeWords: entry.matchWholeWords !== false,
            group: entry.group || "", groupOverride: entry.groupOverride === true,
            groupWeight: entry.groupWeight ?? 100,
            sticky: entry.sticky ?? 0, cooldown: entry.cooldown ?? 0, delay: entry.delay ?? 0,
            automationId: entry.automationId || "",
            matchCharacterDescription: ms.description === true,
            matchCharacterPersonality: ms.personality === true,
            matchScenario: ms.scenario === true,
            matchPersonaDescription: ms.persona === true,
            // the speaker filter by NAME: another app knows nothing of this install's card ids
            ...((entry.characterFilter || []).length || (entry.tagFilter || []).length
              ? { characterFilter: { isExclude: entry.characterFilterExclude === true, names: (entry.characterFilter || []).map((x) => idToName.get(x) || x), tags: entry.tagFilter || [] } }
              : {}),
            ...((entry.triggerFilters || []).length ? { triggers: entry.triggerFilters } : {}),
            ...(Array.isArray(entry.moreKeys) && entry.moreKeys.length ? { molfarMoreKeys: entry.moreKeys } : {}),
            ...(entry.sceneFilter ? { molfarScene: entry.sceneFilter } : {}),
          };
        });
        const bookName = book.name || f.replace(/\.json$/, "");
        files.push({
          name: "worlds/" + unameIn("worlds", slug(bookName), ".json"),
          text: JSON.stringify({
            name: bookName,
            entries,
            // book-level knobs the public world-info shape has nowhere to put:
            // scan depth, budget, recursion, and whether the book is global or
            // linked to particular cards. Without these a restored book came
            // back switched off and scanning with stock settings.
            _studio: {
              settings: book.settings ?? null,
              globalActive: book.globalActive === true,
              folderId: book.folderId ?? null,
              // the app's own file, so a restore here loses nothing the public shape cannot carry
              native: { ...book, id: undefined, linkedCharacterIds: undefined },
              // speaker filters name cards by id, and a restore mints new ids
              _filterNames: Object.fromEntries((book.entries || []).flatMap((e) => (e && Array.isArray(e.characterFilter) ? e.characterFilter : [])).filter((x) => idToName.has(x)).map((x) => [x, idToName.get(x)])),
              // the cards that use the book (the card side is where links live)
              _linkedNames: chars.filter((c) => c.links.linked.includes(book.id)).map((c) => c.name),
              _embeddedFor: chars.filter((c) => c.links.embedded === book.id).map((c) => c.name),
            },
          }, null, 2),
        });
      }
    } catch {}
    // chats → per character/group folders, public jsonl chat shape
    try {
      for (const cid of fsx.list("chats").filter((f) => f.endsWith(".meta.json") && !f.startsWith("_"))) {
        const chat = loadChat(fsx, cid.replace(/\.meta\.json$/, ""));
        if (!chat || !chat.msgs.length) continue;
        const m = chat.meta;
        const ownerSlug = m.groupId
          ? (groups.find((g) => g.id === m.groupId) || { slug: slug(m.groupId) }).slug
          : (chars.find((c) => c.id === m.characterId) || { slug: slug(m.characterId || "chat") }).slug;
        const lines = chat.msgs.map((msg) => JSON.stringify({
          name: msg.name, is_user: msg.role === "user", is_system: msg.role === "system",
          send_date: new Date(msg.at || 0).toISOString(),
          mes: msg.text,
          swipes: msg.swipes && msg.swipes.length ? msg.swipes : [msg.text],
          swipe_id: msg.swipe || 0,
          // the public line shape has no room for a hidden turn, a bookmark, a
          // generated picture, a translation or the model/usage stamp — all of
          // it used to be dropped on export and could never come back
          extra: {
            chry_char_id: msg.charId || undefined,
            chry: {
              id: msg.id,
              ...(msg.hidden === true ? { hidden: true } : {}),
              ...(msg.bookmark ? { bookmark: msg.bookmark } : {}),
              ...(msg.picture ? { picture: msg.picture } : {}),
              ...(msg.translation ? { translation: msg.translation } : {}),
              ...(msg.extra && typeof msg.extra === "object" ? { extra: msg.extra } : {}),
            },
          },
        }));
        const base = "chats/" + ownerSlug + "/" + unameIn("chats/" + ownerSlug, slug(m.title || m.id) + "-" + m.id, "");
        files.push({ name: base + ".jsonl", text: lines.join("\n") + "\n" });
        // The transcript alone loses everything ABOUT the conversation: which
        // preset and persona it rides, its model, its author's note, its
        // summary and memory cutoff, its folder and tags, which card variant
        // it sends, and where it branched from. A restore re-pinned every
        // chat to the default preset and no persona. The sidecar carries it,
        // with ids that don't survive the trip written out as names too.
        files.push({
          name: base + ".meta.json",
          text: JSON.stringify({
            ...m,
            title: m.title || "",
            _presetName: presetNames.get(m.presetId) ?? null,
            _personaName: (() => {
              const p = m.personaId ? readJson("personas/" + m.personaId + ".json", null) : null;
              return p ? p.name || null : null;
            })(),
            _lorebookNames: namesOf(m.lorebookIds, bookNames),
          }, null, 2),
        });
      }
    } catch {}
    // the data bank rides along: its chunks are the retrieval index, and
    // rebuilding them means re-uploading every source document by hand
    try {
      for (const f of fsx.list("databank").filter((x) => x.endsWith(".json"))) {
        const d = readJson("databank/" + f, null);
        if (d) files.push({ name: "databank/" + unameIn("databank", slug(d.name || f.replace(/\.json$/, "")), ".json"), text: JSON.stringify(d, null, 2) });
      }
    } catch {}
    // settings.json used to be a three-field stamp, so a restore came up with
    // stock theme, fonts, hotkeys, TTS, translation and chat behaviour, and
    // library.json (quick replies, themes, backgrounds, tags, folders,
    // connection profiles) wasn't in the zip at all.
    files.push({
      name: "settings.json",
      text: JSON.stringify({
        app: "studio", exportedAt: new Date().toISOString(), version: 2,
        settings: readJson("settings.json", {}),
      }, null, 2),
    });
    files.push({ name: "library.json", text: JSON.stringify(readJson("library.json", {}), null, 2) });
    // the engine packs it natively (1.1.0+): built here in JS, a few MB ran out the route time limit
    const native = host.zip && typeof host.zip.build === "function" ? host.zip.build(files) : null;
    return ok({ filename: "studio-backup-" + new Date().toISOString().slice(0, 10) + ".zip", base64: native || buildZip(files) });
  }

    // translate: LLM or provider-proxy translation (message menu, composer).
    // Providers: google (unofficial endpoint,
    // keyless), lingva (keyless), deepl (keyed — the key is app-level config
    // by design in data/settings.json ui.translation.deeplKey: user-entered
    // app config, not an engine credential, so app backups include it), or
    // llm (any engine model). HTTP providers ride the two-phase host.net
    // contract exactly like the URL importer.
    if (head === "translate" && req.method === "POST") {
      const b = body();
      const ui = (readJson("settings.json", {}).ui || {});
      const tcfg = ui.translation || {};
      const provider = ["llm", "google", "lingva", "deepl"].includes(b.provider) ? b.provider : (tcfg.provider || "llm");
      const target = String(b.target || tcfg.targetLanguage || "English");
      const text = String(b.text || "");
      if (!text.trim()) return err(400, "nothing to translate");

      if (provider === "llm") {
        // a long text goes in pieces: one request for a 20k-character card
        // field ran past free models' output limits and came back cut or failed
        const chunks = chunkForTranslate(text, TRANSLATE_LLM_CHUNK);
        const keyOf = (i) => "translation:" + i;
        if (chunks.some((_, i) => !host.llm.results[keyOf(i)])) {
          const model = readJson("settings.json", {}).model;
          chunks.forEach((c, i) => {
            if (host.llm.results[keyOf(i)]) return;
            host.llm.request(keyOf(i), {
              messages: [
                { role: "system", content: translateRules(target) },
                { role: "user", content: c },
              ],
              ...(model ? { model } : {}),
            });
          });
          // no chat meta here — nothing to stash
          return { __llmPending: true };
        }
        const replies = chunks.map((_, i) => host.llm.results[keyOf(i)]);
        const bad = replies.find((r) => r.model === "error");
        if (bad) return err(503, llmFailReason(bad));
        // chunks were cut at whitespace: put each piece's own edges back
        return ok({
          text: chunks.map((c, i) => {
            const lead = /^\s*/.exec(c)[0], trail = /\s*$/.exec(c)[0];
            return lead + String(replies[i].text || "").trim() + trail;
          }).join("").trim(),
        });
      }

      if (!host.net) return err(503, "network permission not granted");
      const code = LANG_CODES[target.toLowerCase()];
      if (!code) return err(400, "no language code for \"" + target + "\" — pick a listed language or use the llm provider");
      const deeplKey = provider === "deepl" ? String(b.deeplKey || tcfg.deeplKey || "") : "";
      if (provider === "deepl" && !deeplKey) return err(400, "DeepL needs an API key (Tools → Translation)");
      // every chunk rides as its own keyed request; all keys land together on
      // the next pass and stitch back in order
      const chunks = chunkForTranslate(text, TRANSLATE_CHUNKS[provider] || 4000);
      const keyOf = (i) => "tr:" + i;
      const extract = (j) => {
        if (provider === "google" && Array.isArray(j) && Array.isArray(j[0])) return j[0].map((x) => (Array.isArray(x) ? x[0] : "")).join("");
        if (provider === "lingva" && j && typeof j.translation === "string") return j.translation;
        if (provider === "deepl" && j && j.translations && j.translations[0] && typeof j.translations[0].text === "string") return j.translations[0].text;
        return "";
      };
      if (chunks.some((_, i) => host.net.results[keyOf(i)] == null)) {
        chunks.forEach((c, i) => {
          if (provider === "google") {
            host.net.request(keyOf(i), {
              url: "https://translate.google.com/translate_a/single?client=gtx&sl=auto&tl=" + code + "&dt=t&q=" + encodeURIComponent(c),
              json: true, maxBytes: 1024 * 1024,
            });
          } else if (provider === "lingva") {
            host.net.request(keyOf(i), {
              url: "https://lingva.ml/api/v1/auto/" + code + "/" + encodeURIComponent(c),
              json: true, maxBytes: 1024 * 1024,
            });
          } else {
            const base = /:pro$/i.test(deeplKey) ? "https://api.deepl.com" : "https://api-free.deepl.com";
            host.net.request(keyOf(i), {
              url: base + "/v2/translate",
              method: "POST",
              headers: { authorization: "DeepL-Auth-Key " + deeplKey.replace(/:pro$/i, "") },
              body: { text: [c], target_lang: code.split("-")[0].toUpperCase() },
              json: true, maxBytes: 1024 * 1024,
            });
          }
        });
        return { __llmPending: true };
      }
      let out = "";
      for (let i = 0; i < chunks.length; i++) {
        const r = host.net.results[keyOf(i)];
        if (!r.ok) return err(502, "translation provider failed (" + r.status + " " + (r.statusText || "") + ")");
        out += extract(r.json);
      }
      if (!out.trim()) return err(502, "translation provider returned no text");
      return ok({ text: out.trim() });
    }

    // ---------- data bank (docs on disk, chunked + searched + injected) ----------
    if (head === "databank") {
      if (req.method === "GET" && !id) {
        return ok({ files: listDatabank(fsx).map((f) => ({
          id: f.id, name: f.name, scope: f.scope || "global", scopeTargetId: f.scopeTargetId || null,
          status: "ready", size: f.size || 0, chunks: (f.chunks || []).length,
          enabled: f.enabled !== false, addedAt: f.addedAt || 0,
          // a snapshot book (made by the Litopys "Save as a book"): where it came from and who reads it (#184)
          ...(f.kind === "snapshot" ? { kind: "snapshot", source: f.source || null, scopeChatIds: Array.isArray(f.scopeChatIds) ? f.scopeChatIds : [] } : {}),
        })) });
      }
      if (req.method === "POST" && !id) {
        const b = body();
        const name = String(b.name || "").trim().slice(0, 120);
        const content = typeof b.content === "string" ? b.content : "";
        if (!name) return err(400, "name required");
        if (!content.trim()) return err(400, "content is empty");
        if (content.length > 2 * 1024 * 1024) return err(413, "file too large (2 MB text limit)");
        const fid = uid("db");
        const chunks = chunkText(content);
        const file = {
          id: fid, name, scope: ["global", "character", "chat"].includes(b.scope) ? b.scope : "global",
          scopeTargetId: b.scope !== "global" && typeof b.scopeTargetId === "string" && b.scopeTargetId ? b.scopeTargetId : null,
          enabled: true, addedAt: Date.now(),
          size: content.length, chunks,
        };
        writeJson("databank/" + fid + ".json", file);
        return ok({ file: { id: fid, name, scope: file.scope, scopeTargetId: file.scopeTargetId, status: "ready", size: file.size, chunks: chunks.length, enabled: true, addedAt: file.addedAt } });
      }
      // #184 P6: what the Data Bank did for this chat's last reply (written by assemble(), null before the first one)
      if (req.method === "GET" && id === "trace") {
        const cid = req.query && typeof req.query.chatId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(req.query.chatId) ? req.query.chatId : "";
        if (!cid) return err(400, "chatId required");
        return ok({ chatId: cid, trace: readJson("databank-trace/" + cid + ".json", null) });
      }
      if (req.method === "GET" && id === "search") {
        const q = String((req.query && req.query.q) || (body().q) || "");
        if (!q.trim()) return err(400, "q required");
        // ?chatId= searches what that chat would see; without it, every file
        const sc = req.query && req.query.chatId ? (() => {
          const ch = loadChat(fsx, String(req.query.chatId));
          return ch ? { chatId: ch.meta.id, characterIds: chatMembers(fsx, ch.meta).map((m) => m.id), chain: chatChain(fsx, ch.meta.id) } : null;
        })() : null;
        return ok({ results: searchDatabank(fsx, q, 8, sc) });
      }
      // a snapshot book with its passages (without the stored stems), for the Data Bank tab's passage editor (#184)
      if (req.method === "GET" && id && id !== "search" && id !== "trace") {
        const f = readJson("databank/" + id + ".json", null);
        if (!f || f.kind !== "snapshot") return err(404, "no such book");
        return ok({ file: { id: f.id, name: f.name, kind: "snapshot", source: f.source || null, scopeChatIds: f.scopeChatIds || [], chunks: (f.chunks || []).map((c) => ({ i: c.i, kind: c.kind, ref: c.ref, text: c.text, knownBy: c.knownBy, cast: c.cast })) } });
      }
      if (req.method === "PATCH" && id) {
        const b = body();
        const f = readJson("databank/" + id + ".json", null);
        if (!f) return err(404, "no such file");
        if (typeof b.enabled === "boolean") f.enabled = b.enabled;
        if (typeof b.name === "string" && b.name.trim()) f.name = b.name.trim().slice(0, 120);
        if (f.kind === "snapshot") {
          // a snapshot book (#184): read by chats only, never global or per character; after it is saved only the readers,
          // the text of a passage and the removal of a passage change (nothing is rebuilt from the chat)
          if (b.scope !== undefined && b.scope !== "chat") return err(400, "a book is read by chats only");
          if (Array.isArray(b.scopeChatIds)) {
            const ids = [...new Set(b.scopeChatIds.filter((x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(x)))].slice(0, 24);
            if (!ids.length) return err(400, "pick at least one chat that reads the book");
            f.scopeChatIds = ids;
            f.scopeTargetId = ids[0];
            f.scope = "chat";
          }
          if (b.chunk && typeof b.chunk === "object") {
            const at = Array.isArray(f.chunks) ? f.chunks.findIndex((c) => c.i === Number(b.chunk.i)) : -1;
            if (at < 0) return err(404, "no such passage");
            const chunkNo = f.chunks[at].i;
            if (b.chunk.drop === true) f.chunks.splice(at, 1);
            else if (typeof b.chunk.text === "string" && b.chunk.text.trim()) {
              f.chunks[at].text = b.chunk.text.trim().slice(0, 4000);
              f.chunks[at].terms = dbTerms(f.chunks[at].text);
            } else return err(400, "text required");
            // the vector made from the old text no longer describes the passage: Litopys makes a new one on the next fill (#184 DB-vec)
            dropShelfVector(fsx, id, chunkNo);
            f.size = f.chunks.reduce((n, c) => n + String(c.text || "").length, 0);
          }
        } else if (["global", "character", "chat"].includes(b.scope)) {
          f.scope = b.scope;
          f.scopeTargetId = b.scope !== "global" && typeof b.scopeTargetId === "string" && b.scopeTargetId ? b.scopeTargetId : null;
        }
        writeJson("databank/" + id + ".json", f);
        return ok({ ok: true });
      }
      if (req.method === "DELETE" && id) {
        try { fsx.remove("databank/" + id + ".json"); } catch { return err(404, "no such file"); }
        splitRemove(fsx, LOCAL_SHELF_VEC_DIR, id); splitRemove(fsx, "databank-vectors/", id); // none may have been made
        return ok({ ok: true });
      }
    }

    // ---------- chats ----------
  if (head === "chats") {
    if (req.method === "GET" && !id) {
      let metas = [];
      try {
        metas = fsx.list("chats").filter((f) => f.endsWith(".meta.json"))
          .map((f) => readJson("chats/" + f, null)).filter(Boolean)
          .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
      } catch {}
      // list payload carries a preview + count so chat lists render without
      // fetching every transcript (the studio UI shows both per chat). The meta
      // keeps them (chat-store.js), good while the tail on disk is the one it was
      // written with: one stat call for all tails, a transcript read only for a
      // chat changed behind the meta's back. The Chats page lists chats without
      // a line of the player's apart ("Not started"), so it needs hasUser here.
      let sizes = [];
      try {
        const st = typeof fsx.stat === "function" ? fsx.stat(metas.map((m) => chatTailPath(m.id))) : null;
        if (Array.isArray(st)) sizes = st.map((x) => (x && Number.isInteger(x.size) ? x.size : null));
      } catch {}
      metas.forEach((m, i) => {
        try {
          const s = chatSummary(fsx, m.id, m, sizes[i] === undefined ? null : sizes[i]);
          m.messageCount = s.count;
          m.preview = s.preview;
          m.hasUser = s.hasUser;
        } catch { m.messageCount = 0; m.preview = ""; m.hasUser = true; } // unreadable is not empty: never offered for deletion as "not started"
        // the store's record is the engine's own business, not the list's
        delete m.transcript;
      });
      return ok({ chats: metas });
    }

    if (req.method === "POST" && !id) {
      const b = body();
      const cid = uid("c");
      // the persona is pinned at creation: a chat keeps the one it started
      // with until someone switches it, so changing the default later never
      // swaps the persona of chats that already exist
      const personaId = b.personaId || readJson("settings.json", {}).personaId || null;
      const persona = personaId ? readJson("personas/" + personaId + ".json", null) : null;
      const userName = typeof b.userName === "string" && b.userName ? b.userName : (persona && persona.name) || "User";
      // the preset: the one the new-chat step sent, else the character's last chosen one
      // (per-character memory), else the user's default preset
      const mem = !b.presetId && b.characterId && !b.groupId ? presetMemory(fsx, b.characterId) : null;
      const presetId = b.presetId || (mem && mem.presetId) || defaultPresetId(fsx);
      const stepVars = b.presetVars && typeof b.presetVars === "object" && !Array.isArray(b.presetVars) ? cleanPresetVars(b.presetVars) : null;
      // no step and no memory: the user's own default choices for that preset
      const mine = (() => { const d = readJson("preset-defaults.json", {}); return d && typeof d === "object" && d[presetId] ? cleanPresetVars(d[presetId]) : null; })();
      const picks = stepVars || (mem && !b.presetId ? cleanPresetVars(mem.vars) : null) || mine;
      const meta = {
        id: cid,
        title: b.title || "New chat",
        characterId: b.characterId || null,
        groupId: b.groupId || null,
        presetId,
        ...(picks && Object.keys(picks).length ? { presetVars: { [presetId]: picks } } : {}),
        // the step was shown: this chat's preset and picks are a choice per-character memory follows
        ...(stepVars ? { presetAt: Date.now() } : {}),
        personaId: persona ? personaId : null,
        model: b.model || null,
        userName,
        authorNote: null,
        lorebookIds: [],
        // a group chat's own turn settings, picked when it was started
        ...(b.groupId && cleanTurns(b.turns) ? { turns: cleanTurns(b.turns) } : {}),
        // agents picked on the New chat screen (a preset, or the set changed there)
        ...(cleanAgentBinding(b.agents) ? { agents: cleanAgentBinding(b.agents) } : {}),
        createdAt: Date.now(), updatedAt: Date.now(),
      };
      // seed the greeting (all greetings as swipes → swipe chevrons rotate them)
      const msgs = [];
      if (meta.characterId) {
        const raw = readJson("characters/" + meta.characterId + "/card.json", null);
        const card = chatCard(fsx, raw);
        if (card) {
          const greetings = cardGreetings(fsx, meta, meta.characterId, card);
          if (greetings.length) {
            const g = expandMacros(greetings[0], transcriptMacros([], { userName: chatUserName(fsx, meta), charName: macroNameOf(card), personaText: "", chatId: meta.id, vars: {}, summary: "" }));
            msgs.push({ id: uid(), name: card.name, charId: meta.characterId, role: "char", text: g, at: Date.now(), swipes: greetings, swipe: 0, greeting: true });
          }
          meta.title = raw.name;
        }
      }
      if (meta.groupId) {
        const g = chatGroup(fsx, meta);
        if (g) {
          meta.title = g.name;
          if (b.openingMessage && String(b.openingMessage).trim()) {
            msgs.push({ id: uid(), name: "System", charId: null, role: "system", text: String(b.openingMessage), at: Date.now(), swipes: [String(b.openingMessage)], swipe: 0 });
          }
          msgs.push(...groupOpenings(fsx, meta, g, userName, null));
        }
      }
      saveChat(fsx, cid, meta, msgs);
      return ok({ meta, messages: msgs }, 201);
    }

    if (!id) return err(400, "chat id required");
    const chat = loadChat(fsx, id);
    if (!chat) return err(404, "chat not found");
    const meta = chat.meta;
    const members = chatMembers(fsx, meta);
    const group = chatGroup(fsx, meta);
    // who a reply can come from: the members, and the narrator in narrator mode
    const voices = chatVoices(group, members, meta.groupId);
    /** The member the reply just stored speaks to answers next, with no word from the player ("Members answer each other"). */
    const answersBack = (charMsg, done) => {
      if (!group || done >= answerBackOf(group)) return null;
      const to = answerNext(group, members, replyAddress(charMsg.text, members, charMsg.charId, chatUserName(fsx, meta)), charMsg.charId, done, directionScene(fsx, { ...meta, id: meta.id || id }, members, chat.msgs));
      return to ? { queue: [to], chain: done + 1 } : null;
    };
    const modelOf = () => (body().model != null ? body().model : meta.model);
    // stored-text regex for a message about to be saved in this chat
    const onSave = (text, placement, speaker) => regexOnSave(fsx, meta, members, text, placement, saveMacros(fsx, meta, chat.msgs, speaker));
    // the preset's inline thinking tags, for replies whose model also thinks on its own
    const inlineTags = () => {
      const preset = readJsonFile(fsx, "presets/" + (meta.presetId || defaultPresetId(fsx)) + ".json");
      const t = preset && preset.reasoningTags;
      return t && typeof t.open === "string" && typeof t.close === "string" && t.open && t.close ? t : null;
    };
    // PASS A of a generation writes no transcript — but a page reload inside
    // that window must not let the client's abandoned-chat sweep judge this
    // chat deletable (server-side it is still just a greeting). Persist the
    // taint, meta only: the sweep exempts tainted chats, and pass B re-runs
    // this route fresh so the user message still appends exactly once.
    const markGenerating = () => {
      if (!meta.tainted) saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
    };
    // tool calls the model made land on the committed message's extra bag:
    // the flat trace (chip/dialog) and the interleaved parts (body rendering)
    // per-swipe generation facts (model, usage, timing). A message's extra
// describes its ACTIVE swipe only, so every swipe's own numbers ride this
// index-aligned array; null entries are swipes without generation data
// (client-cancelled commits, padded history from before this existed)
// Spend is only recorded when the engine actually had rates for the model.
// An unpriced generation carries NO cost — a stored 0 would read as "free"
// everywhere it is summed.
const genUsage = (reply) => {
  const u = reply.usage;
  if (!u || typeof u !== "object") return u;
  const { priced, costTotal, ...rest } = u;
  return priced === true ? { ...rest, costTotal } : rest;
};
// Forking a fork must not grow the title: every fork numbers off the SAME
// root name, so a chain reads "Tavern fork 2", "Tavern fork 3", never
// "Tavern fork fork fork". The number is the first free one across existing
// chats, so deleting fork 2 lets the next fork reclaim it.
const FORK_SUFFIX = /(?:\s*[—–-]?\s*fork(?:\s+\d+)?)+$/i;
const forkTitle = (fsx, title) => {
  const base = String(title || "Chat").replace(FORK_SUFFIX, "").trim() || "Chat";
  const taken = new Set();
  let files = [];
  try { files = fsx.list("chats").filter((f) => f.endsWith(".meta.json")); } catch {}
  for (const f of files) {
    let m = null;
    try { m = JSON.parse(fsx.read("chats/" + f)); } catch {}
    const t = m && typeof m.title === "string" ? m.title.trim() : "";
    if (!t.toLowerCase().startsWith(base.toLowerCase())) continue;
    const rest = t.slice(base.length);
    const hit = /^\s*[—–-]?\s*fork(?:\s+(\d+))?$/i.exec(rest);
    if (hit) taken.add(hit[1] ? Number(hit[1]) : 1);
  }
  let n = 1;
  while (taken.has(n)) n++;
  return n === 1 ? base + " fork" : base + " fork " + n;
};
// Which chat routes change a transcript (blocked on an archived chat).
const ARCHIVE_BLOCKED = (op, method) => {
  if (op === "send" || op === "next" || op === "swipe" || op === "continue" || op === "impersonate" || op === "reset" || op === "preset") return method === "POST";
  if (op === "messages") return method === "POST" || method === "PATCH" || method === "DELETE";
  return false;
};
const swipeMetaEntry = (reply) => ({ model: reply.model, usage: genUsage(reply), genMs: reply.genTimeMs ?? 0 });
// A message's extra describes its ACTIVE swipe. Each swipe keeps its own facts,
// the body ones too (thinking, tool parts), in its swipeMeta slot; moving to
// another swipe swaps them, so one swipe's parts never paint over another's text.
const SWIPE_FACTS = ["model", "usage", "genMs", "params", "continued", "reasoning", "reasoningMs", "tools", "parts"];
const swipeFactsOf = (extra) => {
  const o = {};
  for (const k of SWIPE_FACTS) if (extra && extra[k] !== undefined) o[k] = extra[k];
  return o;
};
// slots aligned with `len` swipes, with the active swipe's facts saved into its own slot
const syncedSlots = (extra, len, active) => {
  const slots = Array.isArray(extra?.swipeMeta) && extra.swipeMeta.length === len
    ? extra.swipeMeta.slice()
    : Array.from({ length: len }, () => null);
  if (extra && active >= 0 && active < len) slots[active] = swipeFactsOf(extra);
  return slots;
};
// the extra once swipe `to` is active: its facts come out of its slot
const extraFromSlots = (extra, slots, to) => {
  const out = { ...(extra || {}), swipeMeta: slots };
  const own = slots[to] || {};
  for (const k of SWIPE_FACTS) out[k] = own[k];
  return out;
};
// navigation: same swipes, another one active (a message with no extra stays without)
const moveSwipe = (msg, len, to) => msg.extra ? extraFromSlots(msg.extra, syncedSlots(msg.extra, len, msg.swipe || 0), to) : msg.extra;
// models echo the speaker's own name at the start of a reply ("Aria:"). Strip that
// echo whether or not names ride the prompt: only at the very start, once,
// case-insensitive, as Name: / Name : / **Name:** / **Name**: / *Name:* / *Name*: /
// __Name:__ / _Name:_. The name is matched literally. Same rule as hideEchoedName
// in src/lib/echo-name.ts (plugins cannot import from src/): keep the two in step.
const stripEchoedName = (text, name) => {
  const t = String(text || "");
  const n = String(name || "").trim();
  if (!n) return t;
  const body = t.trimStart();
  const at = (form) => body.slice(0, form.length).toLowerCase() === form.toLowerCase();
  for (const form of ["**" + n + ":**", "**" + n + "**:", "*" + n + ":*", "*" + n + "*:", "__" + n + ":__", "_" + n + ":_"]) {
    if (at(form)) return body.slice(form.length).trimStart();
  }
  if (!at(n)) return t;
  let i = n.length;
  while (body[i] === " " || body[i] === "\t") i++;
  return body[i] === ":" ? body.slice(i + 1).trimStart() : t;
};
const toolX = (r) => ({
      ...(Array.isArray(r.toolTrace) && r.toolTrace.length ? { tools: r.toolTrace } : {}),
      ...(Array.isArray(r.parts) && r.parts.length ? { parts: r.parts } : {}),
    });

    if (!op && req.method === "GET") {
      // litopysCut: how many of the first messages the prompt leaves to Litopys now (the UI marks them)
      const line = litopysLine(chat.msgs);
      const { count } = litopysCut(fsx, meta.id, line);
      const litCut = { count, upTo: count > 0 ? line[count - 1].id : null };
      const out = { meta: { ...meta, litopysCut: litCut, promptCut: lastPromptCut(fsx, meta.id, line) }, members: members.map((m) => ({ id: m.id, name: m.name })) };
      // ?tail=N: the newest N messages only (Molfar.Vertep#537), with where they start in the chat, how many it has, and
      // the usage totals of the messages before them (the header's cost and tokens); the older ones come page by page
      // from GET /chats/:id/messages. Without it, every message, as before.
      if (req.query && req.query.tail !== undefined) return ok({ ...out, ...chatPage(chat.msgs, Math.max(0, chat.msgs.length - pageLimit(req.query.tail, 0)), chat.msgs.length) });
      return ok({ ...out, messages: chat.msgs });
    }
    // older messages, a page at a time: ?before=<message id> (none: the newest) &limit=N (0: every one before it)
    if (op === "messages" && !seg[3] && req.method === "GET") {
      const q = req.query || {};
      const end = q.before ? chat.msgs.findIndex((m) => m.id === String(q.before)) : chat.msgs.length;
      if (end < 0) return err(404, "message not found");
      const n = pageLimit(q.limit, 100);
      return ok(chatPage(chat.msgs, n === 0 ? 0 : Math.max(0, end - n), end));
    }

    if (!op && req.method === "PATCH") {
      const b = body();
      // no-op guard: the client PATCHes lorebookIds before EVERY generation on
      // book-bound chats — an identical write still touches the file, fires
      // look_changed, and the client's hydrate wipes its staged streaming
      // bubble mid-generation. Nothing changed → no write, no event.
      const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
      const keys = ["title", "presetId", "personaId", "model", "authorNote", "lorebookIds", "userName", "characterId", "groupId",
        "authorNoteObject", "folderId", "pinned", "archived", "chatTags", "backgroundId", "autoBackground", "temporary",
        "fieldVariantSelection", "parentChatId", "parentMessageId", "spriteOutfits", "spriteViews", "wardrobes", "placeMap", "css", "look"];
      // spriteOutfits: the outfit each speaker's sprite wears in this chat, { voiceName | "": outfit }; null or {} clears it
      if ("spriteOutfits" in b) b.spriteOutfits = cleanSpriteOutfits(b.spriteOutfits);
      // spriteViews: the view each speaker's sprite shows in this chat, same keys; null or {} clears it
      if ("spriteViews" in b) b.spriteViews = cleanSpriteViews(b.spriteViews);
      // wardrobes: this chat's own wardrobe per character (wardrobe slots), keys like spriteOutfits; null or {} clears it
      if ("wardrobes" in b) b.wardrobes = cleanWardrobesMeta(b.wardrobes);
      // placeMap: the places map of this chat (#454), cleaned like cleanPlaceMap in src/lib/place-map.ts; null clears it
      if ("placeMap" in b) b.placeMap = cleanPlaceMapMeta(b.placeMap);
      // css: this chat's own stylesheet (the chat view scopes it to the chat); a string up to 20000 characters, null or blank clears it
      if ("css" in b) b.css = cleanChatCss(b.css);
      // look: this chat's own colours, sizes, font and put-away blocks (#630); null or nothing valid clears it
      if ("look" in b) b.look = cleanLookMeta(b.look);
      // turns: the chat's own turn settings, replaced whole; null or {} = follow the group
      const turns = "turns" in b ? cleanTurns(b.turns) : undefined;
      const turnsSame = turns === undefined || same(turns, meta.turns);
      // promptBoard: per-chat prompt switches, cleaned like turns
      const promptBoard = "promptBoard" in b ? cleanPromptBoard(b.promptBoard) : undefined;
      const promptBoardSame = promptBoard === undefined || same(promptBoard, meta.promptBoard);
      // agents: the chat's preset and its own copy of the set, cleaned like promptBoard
      const agents = "agents" in b ? cleanAgentBinding(b.agents) : undefined;
      const agentsSame = agents === undefined || same(agents, meta.agents);
      // memory: which of the card's stories feed this chat; only `sources` is ours, other keys of meta.memory stay
      // (a body that names only persona/world leaves the stories as they are; null clears the stories, as before)
      const memoryBody = b.memory && typeof b.memory === "object" && !Array.isArray(b.memory) ? b.memory : null;
      const memorySources = "memory" in b && (!memoryBody || "sources" in memoryBody) ? cleanChatMemorySources(b.memory) : undefined;
      const memorySame = memorySources === undefined || same(memorySources, meta.memory && meta.memory.sources);
      const memoryOwners = memoryBody ? cleanChatMemoryOwners(memoryBody) : {};
      const ownersSame = Object.entries(memoryOwners).every(([k, v]) => (meta.memory && meta.memory[k]) === (v ? true : undefined));
      if (turnsSame && promptBoardSame && agentsSame && memorySame && ownersSame && keys.every((k) => !(k in b) || same(b[k], meta[k]))) return ok(meta);
      if (!turnsSame) {
        if (turns) meta.turns = turns;
        else delete meta.turns;
      }
      if (!promptBoardSame) {
        if (promptBoard) meta.promptBoard = promptBoard;
        else delete meta.promptBoard;
      }
      if (!agentsSame) {
        if (agents) meta.agents = agents;
        else delete meta.agents;
      }
      if (!memorySame || !ownersSame) {
        const mem = meta.memory && typeof meta.memory === "object" && !Array.isArray(meta.memory) ? { ...meta.memory } : {};
        if (!memorySame) {
          if (memorySources) mem.sources = memorySources;
          else delete mem.sources;
        }
        for (const [k, v] of Object.entries(memoryOwners)) {
          if (v) mem[k] = true;
          else delete mem[k];
        }
        if (Object.keys(mem).length) meta.memory = mem;
        else delete meta.memory;
      }
      const prevPersonaId = meta.personaId;
      for (const k of keys) {
        if (k in b) meta[k] = b[k];
      }
      // switching personas only affects NEW messages ({{user}}, staged turns):
      // past user messages keep the name they were sent under — a chat can
      // mix personas, so history is never rewritten
      if ("personaId" in b && b.personaId !== prevPersonaId) {
        const persona = b.personaId ? readJson("personas/" + b.personaId + ".json", null) : null;
        if (persona && persona.name) meta.userName = persona.name;
        // ...except a chat nobody has answered yet: its greeting is not history, it is
        // the opening, and {{user}} in it should name whoever is about to reply. The
        // transcript is rewritten without touching updatedAt, like the rest of this route.
        if (pristineOpening(meta, chat.msgs)) {
          const reopened = reopenGreetings(fsx, meta, chat.msgs);
          if (JSON.stringify(reopened) !== JSON.stringify(chat.msgs)) {
            chatSave(fsx, id, meta, reopened);
          }
        }
      }
      // Settings and automatic binding repairs do not represent chat activity.
      writeJson("chats/" + id + ".meta.json", meta);
      return ok(meta);
    }

    // An archived chat (#263) is read only: whatever changes its transcript is refused here, not just hidden in the page,
    // so an old tab or a script cannot write into a finished story. Renaming, pinning, forking, exporting, deleting
    // the chat and Unarchive (PATCH) stay open.
    if (meta.archived === true && ARCHIVE_BLOCKED(op, req.method)) return err(409, "archived");

    // the chat's preset and choices: { presetId?, vars?: { name: value | value[] | null }, reset?: true }
    // (null = back to the preset's default). Only this chat changes. meta.presetNotes records what
    // changed after which message, for a muted line in the chat that never reaches the model;
    // changes before the next message merge into one note, and changing back removes it.
    // the chat's agents: GET = what runs now; POST = one change (op: preset, reset, add, remove, toggle, phase, move, show)
    if (op === "agents" && (req.method === "GET" || req.method === "POST")) {
      const presets = loadAgentPresets();
      const dflt = readJson("agents/settings.json", {}).defaultPreset || null;
      if (req.method === "POST") {
        const cur = cleanAgentBinding(meta.agents);
        const baseId = (cur && cur.preset) || dflt;
        const edited = editChatAgents(cur, baseId && presets[baseId] ? presets[baseId].items : [], body());
        if (edited && edited.error) return err(400, edited.error);
        if (JSON.stringify(edited ?? null) !== JSON.stringify(cur ?? null)) {
          if (edited) meta.agents = edited;
          else delete meta.agents;
          writeJson("chats/" + id + ".meta.json", meta);
        }
      }
      // silentNotes rides along so the chat knows without another call whether agents' notes are hidden
      return ok({ ...resolveChatAgents(meta.agents, presets, dflt), silentNotes: readJson("agents/settings.json", {}).silentNotes === true });
    }

    if (op === "preset" && req.method === "POST") {
      const b = body();
      const curId = () => meta.presetId || defaultPresetId(fsx);
      const before = presetShown(readJson("presets/" + curId() + ".json", null), meta);
      if (typeof b.presetId === "string" && b.presetId && b.presetId !== curId()) {
        if (!readJson("presets/" + b.presetId + ".json", null)) return err(404, "preset not found");
        meta.presetId = b.presetId;
      }
      const pid = curId();
      const all = meta.presetVars && typeof meta.presetVars === "object" ? { ...meta.presetVars } : {};
      const cur = b.reset === true ? {} : { ...(all[pid] || {}) };
      if (b.vars && typeof b.vars === "object" && !Array.isArray(b.vars)) {
        for (const [k, v] of Object.entries(b.vars)) {
          if (v === null) delete cur[k];
          else Object.assign(cur, cleanPresetVars({ [k]: v }));
        }
      }
      if (Object.keys(cur).length) all[pid] = cur;
      else delete all[pid];
      meta.presetVars = all;
      meta.presetAt = Date.now();
      const after = presetShown(readJson("presets/" + pid + ".json", null), meta);
      const notes = Array.isArray(meta.presetNotes) ? meta.presetNotes.slice() : [];
      const lastId = chat.msgs.length ? chat.msgs[chat.msgs.length - 1].id : null;
      const open = notes.length && notes[notes.length - 1].after === lastId ? notes.pop() : null;
      const from = open ? open.from : before;
      const changes = presetChanges(from, after);
      if (changes.length && chat.msgs.some((m) => m.role === "user")) {
        notes.push({ id: open ? open.id : uid("pn"), after: lastId, at: Date.now(), changes, from });
      }
      if (notes.length) meta.presetNotes = notes.slice(-50);
      else delete meta.presetNotes;
      writeJson("chats/" + id + ".meta.json", meta);
      return ok(meta);
    }

    if (op === "fork" && req.method === "POST") {
      const b = body();
      const idx = typeof b.messageId === "string" && b.messageId ? chat.msgs.findIndex((m) => m.id === b.messageId) : chat.msgs.length - 1;
      if (idx < 0) return err(404, "message not found");
      const nid = uid("c");
      const nmeta = { ...meta, id: nid, title: forkTitle(fsx, meta.title), createdAt: Date.now(), updatedAt: Date.now(),
        // branch parentage — the UI's branch tree walks these
        parentChatId: id, parentMessageId: b.messageId || null };
      delete nmeta.tainted;
      // a branch of an archived chat (#263) is a chat to play in: the status stays with the original
      delete nmeta.archived;
      for (const k of OLD_MEMORY_KEYS) delete nmeta[k];
      delete nmeta.transcript;
      const msgs = chat.msgs.slice(0, idx + 1).map((m) => ({ ...m }));
      // "Branch" on one version of a reply (the swipe list): the branch ends on that version (Molfar.Vertep#759)
      const want = Number.isInteger(b.swipe) ? b.swipe : null;
      if (want !== null) {
        const msg = msgs[msgs.length - 1];
        const swipes = msg.swipes && msg.swipes.length ? msg.swipes : [msg.text];
        if (!(want >= 0 && want < swipes.length)) return err(400, "swipe index out of range");
        if (want !== (msg.swipe || 0)) {
          const text = expandMacros(String(swipes[want]), transcriptMacros(msgs, { userName: chatUserName(fsx, meta), charName: msg.name, personaText: "", chatId: nid, vars: nmeta.chatVars || (nmeta.chatVars = {}) }));
          msgs[msgs.length - 1] = { ...msg, text, swipe: want, swipes, translation: undefined, extra: moveSwipe(msg, swipes.length, want) };
        }
      }
      // preset notes go along only where their message did
      if (Array.isArray(nmeta.presetNotes)) {
        const kept = new Set(msgs.map((m) => m.id));
        nmeta.presetNotes = nmeta.presetNotes.filter((n) => n && kept.has(n.after));
        if (!nmeta.presetNotes.length) delete nmeta.presetNotes;
      }
      forkWorld(fsx, id, nmeta, msgs);
      forkStory(fsx, id, nmeta, msgs);
      saveChat(fsx, nid, nmeta, msgs);
      return ok({ meta: nmeta, messages: msgs }, 201);
    }

    if (!op && req.method === "DELETE") {
      chatDelete(fsx, { ...meta, id });
      return ok({ ok: true });
    }

    // send: append user message; solo + group(list/natural) auto-reply.
    // An EMPTY text (a bare "continue" send) generates a reply
    // with no user turn — nothing is written into the transcript.
    if (op === "send" && req.method === "POST") {
      const b = body();
      const typed = String(b.text || "").trim();
      if (!typed && b.allowEmpty !== true) return err(400, "text required");
      // [[stage directions]] leave the words and ride on the message (a message of directions alone has no words)
      const sd = splitDirections(typed);
      const text = sd.text ? onSave(sd.text, "user_input", members[0] || null).trim() : "";
      const reply = host.llm.results.reply;
      const userMsg = text || sd.directions.length ? {
        id: uid(), name: chatUserName(fsx, meta), charId: null, role: "user",
        ...(chatPersona(fsx, meta).personaId ? { personaId: chatPersona(fsx, meta).personaId } : {}),
        text, at: Date.now(), swipes: [text], swipe: 0,
        ...(sd.directions.length ? { directions: sd.directions } : {}),
        // attachments (data-URL images/files) ride on the stored message
        ...(Array.isArray(body().attachments) && body().attachments.length ? { attachments: body().attachments } : {}),
      } : null;
      // manual-trigger groups: user message only, no generation
      // (the narrator voices everyone, so it answers whatever "who answers" says)
      if (group && group.mode === "manual" && !isNarratorGroup(group)) {
        if (!userMsg) return err(400, "nothing to send");
        chat.msgs.push(userMsg);
        applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
        return ok({ user: userMsg, reply: null });
      }
      if (!reply) {
        // PASS A: stage the user message + request; NO writes
        let speaker = members[0] || null;
        // a group turn is planned once, here; pass B and the follow-up
        // replies the client runs read the plan from the stash
        let plan = null;
        let turnWhy = null;
        if (group) {
          const lastChar = [...chat.msgs].reverse().find((m) => m.role === "char" && !m.picture);
          if (isNarratorGroup(group)) plan = [meta.groupId];
          else {
            const pick = groupTurnPick(group, members, lastChar ? lastChar.charId : null, text, undefined, silentTurns(chat.msgs, members, false), directionScene(fsx, { ...meta, id: meta.id || id }, members, chat.msgs), userMsg ? null : lastMarks(chat.msgs, members, chatUserName(fsx, meta)));
            plan = pick.plan.map((m) => m.id);
            turnWhy = { why: pick.why, ...(pick.share ? { share: pick.share } : {}), ...((pick.why === "direct" || pick.why === "mentioned") && lastChar ? { by: lastChar.name } : {}) };
          }
          speaker = voices.find((m) => m.id === plan[0]) || null;
        }
        if (!speaker) return err(400, "chat has no participating characters");
        const staged = userMsg ? [...chat.msgs, userMsg] : chat.msgs;
        // semantic prep: when memory vectors or vectorized entries exist,
        // embed the scan window (+ uncached entries) first — one extra pass
        const sp = semanticPrep(host, fsx, meta, staged, text, req);
        if (sp.pending) { markGenerating(); return sp.pending; }
        const a = assemble(fsx, meta, staged, speaker, text, { limits: limitsOf(body()), ceilings: ceilingsOf(host, req), scanVec: sp.scanVec, scanModel: sp.scanModel, gen: "send" });
        host.llm.request("reply", {
          sessionId: id,
          messages: a.messages,
          systemPrompt: a.systemPrompt,
          ...(modelOf() ? { model: modelOf() } : {}),
          ...(a.presetParams && Object.keys(a.presetParams).length ? { presetParams: a.presetParams } : {}),
          ...(a.reasoning ? { reasoning: a.reasoning } : {}),
          ...(a.reasoningTags ? { reasoningTags: a.reasoningTags } : {}),
          ...(a.thinkingBudget ? { thinkingBudget: a.thinkingBudget } : {}),
          ...(a.promptFormat ? { promptFormat: a.promptFormat } : {}),
          ...(a.paramsSource ? { paramsSource: a.paramsSource } : {}),
          ...(a.assistantPrefill ? { assistantPrefill: a.assistantPrefill } : {}),
          ...(a.shape ? { shape: a.shape } : {}),
          // where each part came from, for the engine's prompt inspector (never sent to the model)
          ...(a.sources ? { promptSources: a.sources } : {}),
          wantsTools: true,
          stream: { chatId: id, name: speaker ? speaker.name : "" },
          // who speaks and what kind of turn, for llmRequest hooks (never sent to the model)
          // the player's new line, "" for an empty send: a hook must not take a preset part of the user role for it (Molfar.Vertep#699)
          turn: turnLabels({ op: "send", chatId: id, speakerId: speaker ? speaker.id : "", speakerName: speaker ? speaker.name : "", userText: text }, sp, a),
        });
        markGenerating();
        return pendingOut(meta, a.trimmed || a.tooSmall || plan ? { ...(a.trimmed ? { trimmed: a.trimmed } : {}), ...(a.tooSmall ? { tooSmall: a.tooSmall } : {}), ...(plan ? { plan } : {}), ...(turnWhy ? { turnWhy } : {}) } : undefined);
      }
      // PASS B: commit
      // A failed model call must not eat the user's turn: the user message is
      // truth and the reply is derived, so it commits alone and the 503 names
      // the real cause (content filter, bad key, …). The client's refresh then
      // lands the user bubble instead of wiping its staged copy.
      if (reply.model === "error") {
        // a Stop makes the kernel answer with this error: the cancelled route may have written the turn first
        // (its client froze the text), and the user's message must not be stored twice (#119)
        if (userMsg && !userWrittenJustNow(chat.msgs, userMsg)) {
          chat.msgs.push(userMsg);
          applyStashVars(req, meta);
          saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
        }
        return failOut(503, llmFailReason(reply), req.stash);
      }
      if (userMsg) chat.msgs.push(userMsg);
      let speaker = members[0] || null;
      let replyText = String(reply.text || "").trim();
      // fast mode: the state report ends the reply; it is not part of the story
      const stateTag = cutReply(cutInlineThinking(reply, inlineTags()));
      replyText = stateTag.text;
      const plan = group && req.stash && Array.isArray(req.stash.plan) ? req.stash.plan : null;
      if (group) speaker = (plan && voices.find((m) => m.id === plan[0])) || null;
      if (!speaker) return err(400, "chat has no participating characters");
      const turnWhy = group && req.stash && req.stash.turnWhy ? req.stash.turnWhy : null;
      replyText = stripEchoedName(replyText, speaker.name);
      // assistant prefill: the committed message starts with it (servers that
      // echo the trailing assistant turn are detected, not doubled)
      const prefill = reply.assistantPrefill;
      if (prefill && !replyText.startsWith(prefill)) replyText = prefill + replyText;
      replyText = onSave(replyText, "ai_output", speaker);
      // a thinking model may draft the state tag in its reasoning too
      if (reply.reasoning) reply.reasoning = onSave(cutStateTag(reply.reasoning).text, "reasoning", speaker);
      const charMsg = {
        id: uid(), name: speaker.name, charId: speaker.id, role: "char",
        text: replyText, at: Date.now(), swipes: [replyText], swipe: 0,
        extra: { model: reply.model, usage: genUsage(reply), genMs: reply.genTimeMs ?? 0, params: reply.requestParams ?? undefined, swipeMeta: [swipeMetaEntry(reply)], ...toolX(reply), ...(reply.reasoning ? { reasoning: reply.reasoning } : {}), ...(reply.reasoningTimeMs ? { reasoningMs: reply.reasoningTimeMs } : {}), ...(turnWhy ? { turn: turnWhy } : {}) },
      };
      chat.msgs.push(charMsg);
      applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      saveFastState(fsx, id, charMsg.id + "#0", stateTag, reply.model);
      const goesOn = plan && plan.length === 1 ? answersBack(charMsg, 0) : null;
      return ok({
        user: userMsg, reply: charMsg,
        // history the context could not hold this turn (auto-compaction's cue)
        ...(req.stash && req.stash.trimmed ? { trimmed: req.stash.trimmed } : {}),
        ...(req.stash && req.stash.tooSmall ? { tooSmall: req.stash.tooSmall } : {}),
        // the rest of this group turn: members the client runs next, in order
        ...(plan && plan.length > 1 ? { queue: plan.slice(1) } : {}),
        // or the member this reply spoke to, who answers at once
        ...(goesOn || {}),
      });
    }

    // group: force a specific member to speak now
    if (op === "next" && req.method === "POST") {
      if (!group) return err(400, "not a group chat");
      const b = body();
      const speaker = voices.find((m) => m.id === b.charId) || null;
      if (!speaker) return err(400, "charId must be a member of this group");
      // follow-up replies this turn already made; `more`: other members of the plan still wait for their turn
      const done = Math.max(0, Math.round(Number(b.chain) || 0));
      const prev = [...chat.msgs].reverse().find((m) => m.role === "char" && !m.picture);
      const reply = host.llm.results.reply;
      if (!reply) {
        const sp = semanticPrep(host, fsx, meta, chat.msgs, "", req);
        if (sp.pending) { markGenerating(); return sp.pending; }
        const a = assemble(fsx, meta, chat.msgs, speaker, null, { limits: limitsOf(body()), ceilings: ceilingsOf(host, req), scanVec: sp.scanVec, scanModel: sp.scanModel, gen: "next" });
        host.llm.request("reply", {
          sessionId: id,
          messages: a.messages,
          systemPrompt: a.systemPrompt,
          ...(modelOf() ? { model: modelOf() } : {}),
          ...(a.presetParams && Object.keys(a.presetParams).length ? { presetParams: a.presetParams } : {}),
          ...(a.reasoning ? { reasoning: a.reasoning } : {}),
          ...(a.reasoningTags ? { reasoningTags: a.reasoningTags } : {}),
          ...(a.thinkingBudget ? { thinkingBudget: a.thinkingBudget } : {}),
          ...(a.promptFormat ? { promptFormat: a.promptFormat } : {}),
          ...(a.paramsSource ? { paramsSource: a.paramsSource } : {}),
          ...(a.assistantPrefill ? { assistantPrefill: a.assistantPrefill } : {}),
          ...(a.shape ? { shape: a.shape } : {}),
          // where each part came from, for the engine's prompt inspector (never sent to the model)
          ...(a.sources ? { promptSources: a.sources } : {}),
          wantsTools: true,
          stream: { chatId: id, name: speaker.name },
          turn: turnLabels({ op: "next", chatId: id, speakerId: speaker.id, speakerName: speaker.name, userText: "" }, sp, a),
        });
        markGenerating();
        return pendingOut(meta, a.trimmed || a.tooSmall ? { ...(a.trimmed ? { trimmed: a.trimmed } : {}), ...(a.tooSmall ? { tooSmall: a.tooSmall } : {}) } : undefined);
      }
      if (reply.model === "error") return failOut(503, llmFailReason(reply), req.stash);
      const stateTag = cutReply(cutInlineThinking(reply, inlineTags()));
      let replyText = stripEchoedName(stateTag.text, speaker.name);
      const prefill = reply.assistantPrefill;
      if (prefill && !replyText.startsWith(prefill)) replyText = prefill + replyText;
      replyText = onSave(replyText, "ai_output", speaker);
      // a thinking model may draft the state tag in its reasoning too
      if (reply.reasoning) reply.reasoning = onSave(cutStateTag(reply.reasoning).text, "reasoning", speaker);
      const charMsg = {
        id: uid(), name: speaker.name, charId: speaker.id, role: "char",
        text: replyText, at: Date.now(), swipes: [replyText], swipe: 0,
        extra: { model: reply.model, usage: genUsage(reply), genMs: reply.genTimeMs ?? 0, params: reply.requestParams ?? undefined, swipeMeta: [swipeMetaEntry(reply)], ...toolX(reply), ...(reply.reasoning ? { reasoning: reply.reasoning } : {}), ...(reply.reasoningTimeMs ? { reasoningMs: reply.reasoningTimeMs } : {}), ...(done && prev ? { turn: { why: "answer", by: prev.name } } : {}) },
      };
      chat.msgs.push(charMsg);
      applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      saveFastState(fsx, id, charMsg.id + "#0", stateTag, reply.model);
      return ok({ reply: charMsg, ...(req.stash && req.stash.trimmed ? { trimmed: req.stash.trimmed } : {}), ...(req.stash && req.stash.tooSmall ? { tooSmall: req.stash.tooSmall } : {}), ...((b.more !== true && answersBack(charMsg, done)) || {}) });
    }

    // swipe: navigate existing swipes on the last char message; generate new
    // when pushing past the end (greeting cycles without a model call)
    if (op === "swipe" && req.method === "POST") {
      const dir = body().dir === -1 ? -1 : 1;
      const idx = (() => {
        for (let i = chat.msgs.length - 1; i >= 0; i--) if (chat.msgs[i].role === "char" && !chat.msgs[i].picture) return i;
        return -1;
      })();
      if (idx < 0) return err(400, "no character message to swipe");
      const msg = chat.msgs[idx];
      const swipes = msg.swipes && msg.swipes.length ? msg.swipes : [msg.text];
      const cur = msg.swipe || 0;
      const next = cur + dir;
      // navigate existing swipes (greeting rotation wraps on pristine chats)
      const pristineGreeting = !meta.tainted && chat.msgs.length === 1 && msg.greeting === true;
      // a hinted regenerate always writes a new swipe
      const hinted = typeof body().guidance === "string" && body().guidance.trim() !== "";
      if (!hinted && next >= 0 && next < swipes.length) {
        const text = expandMacros(String(swipes[next]), transcriptMacros(chat.msgs, { userName: chatUserName(fsx, meta), charName: msg.name, personaText: "", chatId: id, vars: meta.chatVars || (meta.chatVars = {}) }));
        chat.msgs[idx] = { ...msg, text, swipe: next, swipes, translation: undefined, extra: moveSwipe(msg, swipes.length, next) };
        saveChat(fsx, id, touch(meta), chat.msgs);
        return ok({ message: chat.msgs[idx], swipe: next, count: swipes.length });
      }
      if (!hinted && pristineGreeting && (next < 0 || next >= swipes.length)) {
        const wrapped = ((next % swipes.length) + swipes.length) % swipes.length;
        const text = expandMacros(String(swipes[wrapped]), transcriptMacros(chat.msgs, { userName: chatUserName(fsx, meta), charName: msg.name, personaText: "", chatId: id, vars: meta.chatVars || (meta.chatVars = {}) }));
        chat.msgs[idx] = { ...msg, text, swipe: wrapped, swipes, translation: undefined, extra: moveSwipe(msg, swipes.length, wrapped) };
        saveChat(fsx, id, touch(meta), chat.msgs);
        return ok({ message: chat.msgs[idx], swipe: wrapped, count: swipes.length });
      }
      if (dir !== 1) return err(400, "no earlier swipe");
      // generate a fresh swipe (two-phase) from history WITHOUT this message
      const reply = host.llm.results.reply;
      const before = chat.msgs.slice(0, idx);
      const speaker = voices.find((m) => m.id === msg.charId) || members[0] || null;
      if (!speaker) return err(400, "speaker character missing");
      if (!reply) {
        const sp = semanticPrep(host, fsx, meta, before, "", req);
        if (sp.pending) { markGenerating(); return sp.pending; }
        const a = assemble(fsx, meta, before, speaker, null, { limits: limitsOf(body()), ceilings: ceilingsOf(host, req), scanVec: sp.scanVec, scanModel: sp.scanModel, gen: "swipe", guidance: body().guidance });
        host.llm.request("reply", {
          sessionId: id,
          messages: a.messages,
          systemPrompt: a.systemPrompt,
          ...(modelOf() ? { model: modelOf() } : {}),
          ...(a.presetParams && Object.keys(a.presetParams).length ? { presetParams: a.presetParams } : {}),
          ...(a.reasoning ? { reasoning: a.reasoning } : {}),
          ...(a.reasoningTags ? { reasoningTags: a.reasoningTags } : {}),
          ...(a.thinkingBudget ? { thinkingBudget: a.thinkingBudget } : {}),
          ...(a.promptFormat ? { promptFormat: a.promptFormat } : {}),
          ...(a.paramsSource ? { paramsSource: a.paramsSource } : {}),
          ...(a.assistantPrefill ? { assistantPrefill: a.assistantPrefill } : {}),
          ...(a.shape ? { shape: a.shape } : {}),
          // where each part came from, for the engine's prompt inspector (never sent to the model)
          ...(a.sources ? { promptSources: a.sources } : {}),
          wantsTools: true,
          stream: { chatId: id, name: msg.name },
          turn: turnLabels({ op: "swipe", chatId: id, speakerId: speaker.id, speakerName: speaker.name, targetId: msg.id, userText: "" }, sp, a),
        });
        markGenerating();
        return pendingOut(meta);
      }
      if (reply.model === "error") return err(503, llmFailReason(reply));
      const stateTag = cutReply(cutInlineThinking(reply, inlineTags()));
      let fresh = stripEchoedName(stateTag.text, msg.name);
      const swipPrefill = reply.assistantPrefill;
      if (swipPrefill && !fresh.startsWith(swipPrefill)) fresh = swipPrefill + fresh;
      fresh = onSave(fresh, "ai_output", speaker);
      // a thinking model may draft the state tag in its reasoning too
      if (reply.reasoning) reply.reasoning = onSave(cutStateTag(reply.reasoning).text, "reasoning", speaker);
      const genSlots = syncedSlots(msg.extra, swipes.length, msg.swipe || 0);
      swipes.push(fresh);
      genSlots.push(swipeFactsOf({ model: reply.model, usage: genUsage(reply), genMs: reply.genTimeMs ?? 0, params: reply.requestParams ?? undefined, ...toolX(reply), ...(reply.reasoning ? { reasoning: reply.reasoning } : {}), ...(reply.reasoningTimeMs ? { reasoningMs: reply.reasoningTimeMs } : {}) }));
      chat.msgs[idx] = { ...msg, text: fresh, swipe: swipes.length - 1, swipes, translation: undefined, extra: extraFromSlots(msg.extra, genSlots, swipes.length - 1) };
      applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      saveFastState(fsx, id, msg.id + "#" + (swipes.length - 1), stateTag, reply.model);
      return ok({ message: chat.msgs[idx], swipe: swipes.length - 1, count: swipes.length });
    }

    // cancelled: the client aborted a generation and owns what survived — it
    // froze the exact on-screen bytes and commits them here. The engine's own
    // completion for that generation was discarded, so this is the ONLY
    // writer. body: { text, parts?, userText?, attachments?, targetMessageId?,
    // expectedSwipes? } — a fresh send carries its staged user message; an
    // in-place regen targets the message and appends the swipe (guarded by
    // expectedSwipes so a commit that snuck in before the abort 409s instead
    // of double-writing)
    if (op === "cancelled" && req.method === "POST") {
      const b = body();
      const cancelSpeaker = voices.find((m) => m.id === (chat.msgs.find((x) => x.id === b.targetMessageId) || {}).charId) || members[0] || null;
      // the client froze what it showed, which may still carry the state tag: cut it, keep nothing of it
      const text = onSave(stripEchoedName(cutStateTag(cutPlanTag(String(b.text ?? ""), true)).text, cancelSpeaker ? cancelSpeaker.name : undefined), "ai_output", cancelSpeaker);
      const parts = Array.isArray(b.parts) ? cutPartsTag(b.parts, true).parts : null;
      if (!text.trim() && !(parts && parts.length)) return err(400, "nothing to keep");
      let idx = -1;
      if (b.targetMessageId) {
        idx = chat.msgs.findIndex((m) => m.id === b.targetMessageId);
        if (idx < 0) return err(409, "target message changed");
        const msg = chat.msgs[idx];
        const swipes = msg.swipes && msg.swipes.length ? msg.swipes : [msg.text];
        if (b.expectedSwipes != null && swipes.length !== b.expectedSwipes) return err(409, "a generation already committed");
        const cancelSlots = syncedSlots(msg.extra, swipes.length, msg.swipe || 0);
        swipes.push(text);
        const cancelledMs = Number(b.genMs) || 0;
        const cancelledModel = typeof b.model === "string" && b.model ? b.model : "";
        // the cancelled partial owns its own facts; the message-level extra
        // describes the ACTIVE swipe, so the replaced generation's
        // usage/timing/reasoning must not leak onto it
        cancelSlots.push({ genMs: cancelledMs, ...(cancelledModel ? { model: cancelledModel } : {}), ...(parts && parts.length ? { parts } : {}) });
        chat.msgs[idx] = { ...msg, text, swipe: swipes.length - 1, swipes, translation: undefined, extra: extraFromSlots(msg.extra, cancelSlots, swipes.length - 1) };
      } else {
        // a fresh send: the client names the last message it knew before the send. When a turn landed after it, the
        // engine's own commit beat the abort, and writing the user's message and the partial reply again would
        // double the user's turn (#119). Without the field (an older page) nothing is checked.
        const sdCut = splitDirections(typeof b.userText === "string" ? b.userText.trim() : "");
        const userText = sdCut.text ? onSave(sdCut.text, "user_input", members[0] || null).trim() : "";
        // the Stop can reach the send route first: its error path then stored the user's turn alone (no reply). That
        // lone turn is ours, not a competing commit: the partial reply goes after it and the turn is not written twice
        let userStored = false;
        if (typeof b.afterMessageId === "string" && b.afterMessageId) {
          const known = chat.msgs.findIndex((m) => m.id === b.afterMessageId);
          if (known >= 0) {
            const tail = chat.msgs.slice(known + 1);
            if (tail.some((m) => m.role === "char")) return err(409, "a generation already committed");
            const users = tail.filter((m) => m.role === "user");
            if (users.length === 1 && tail.length === 1 && userWrittenJustNow(users, { text: userText, at: Date.now() })) userStored = true;
            else if (users.length) return err(409, "a generation already committed");
          }
        }
        if (!userStored && (userText || sdCut.directions.length)) {
          chat.msgs.push({
            id: uid(), name: chatUserName(fsx, meta), charId: null, role: "user",
            ...(chatPersona(fsx, meta).personaId ? { personaId: chatPersona(fsx, meta).personaId } : {}),
            text: userText, at: Date.now(), swipes: [userText], swipe: 0,
            ...(sdCut.directions.length ? { directions: sdCut.directions } : {}),
            ...(Array.isArray(b.attachments) && b.attachments.length ? { attachments: b.attachments } : {}),
          });
        }
        const speaker = members[0] || null;
        if (!speaker) return err(400, "chat has no participating characters");
        const cancelledMs = Number(b.genMs) || 0;
        const cancelledModel = typeof b.model === "string" && b.model ? b.model : "";
        chat.msgs.push({
          id: uid(), name: speaker.name, charId: speaker.id, role: "char",
          text, at: Date.now(), swipes: [text], swipe: 0,
          extra: { ...(parts && parts.length ? { parts } : {}), genMs: cancelledMs, ...(cancelledModel ? { model: cancelledModel } : {}) },
        });
      }
      applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      return ok({ ok: true });
    }

    // continue: extend the last char message
    if (op === "continue" && req.method === "POST") {
      const idx = (() => {
        for (let i = chat.msgs.length - 1; i >= 0; i--) if (chat.msgs[i].role === "char" && !chat.msgs[i].picture) return i;
        return -1;
      })();
      if (idx < 0) return err(400, "no character message to continue");
      const msg = chat.msgs[idx];
      const speaker = voices.find((m) => m.id === msg.charId) || members[0] || null;
      if (!speaker) return err(400, "speaker character missing");
      const reply = host.llm.results.reply;
      if (!reply) {
        const sp = semanticPrep(host, fsx, meta, chat.msgs, "", req);
        if (sp.pending) { markGenerating(); return sp.pending; }
        const a = assemble(fsx, meta, chat.msgs, speaker, null, { limits: limitsOf(body()), ceilings: ceilingsOf(host, req), scanVec: sp.scanVec, scanModel: sp.scanModel, gen: "continue" });
        // continue nudge: preset utility prompt (blank = plain continue, no
        // nudge appended — no hidden default text)
        const preset = readJson("presets/" + (meta.presetId || "default") + ".json", null);
        const utilMacros = (t) => a.expandUtility(String(t)
          .replace(/\{\{user\}\}/g, chatUserName(fsx, meta))
          .replace(/\{\{char\}\}/g, (members[0] && members[0].name) || ""));
        const nudge = preset && preset.utilityPrompts ? String(preset.utilityPrompts.continueNudge || "").trim() : "";
        // continuing an existing reply — a prefill turn would land mid-message, drop it
        const contMsgs = a.assistantPrefill ? a.messages.slice(0, -1) : a.messages;
        // Continue prefill (on by default): the partial reply already rides as
        // the trailing assistant turn, so NO nudge — the model picks up
        // mid-sentence exactly where it stopped. Off appends the nudge turn.
        const contPrefill = !(preset && preset.studio && preset.studio.continuePrefill === false);
        host.llm.request("reply", {
          sessionId: id,
          messages: nudge && !contPrefill ? [...contMsgs, { role: "user", content: utilMacros(nudge) }] : contMsgs,
          systemPrompt: a.systemPrompt,
          ...(modelOf() ? { model: modelOf() } : {}),
          ...(a.presetParams && Object.keys(a.presetParams).length ? { presetParams: a.presetParams } : {}),
          ...(a.reasoning ? { reasoning: a.reasoning } : {}),
          ...(a.reasoningTags ? { reasoningTags: a.reasoningTags } : {}),
          ...(a.thinkingBudget ? { thinkingBudget: a.thinkingBudget } : {}),
          ...(a.promptFormat ? { promptFormat: a.promptFormat } : {}),
          ...(a.paramsSource ? { paramsSource: a.paramsSource } : {}),
          ...(a.assistantPrefill ? { assistantPrefill: a.assistantPrefill } : {}),
          ...(a.shape ? { shape: a.shape } : {}),
          // where each part came from, for the engine's prompt inspector (never sent to the model)
          ...(a.sources ? { promptSources: a.sources } : {}),
          wantsTools: true,
          stream: { chatId: id, name: msg.name },
          turn: turnLabels({ op: "continue", chatId: id, speakerId: speaker ? speaker.id : "", speakerName: msg.name, targetId: msg.id, userText: "" }, sp, a),
        });
        markGenerating();
        return pendingOut(meta);
      }
      if (reply.model === "error") return err(503, llmFailReason(reply));
      const extra = onSave(cutReply(cutInlineThinking(reply, inlineTags())).text, "ai_output", speaker);
      // the report of this reply (if one waits) no longer covers its text: the sensor reads it again
      dropFastState(fsx, id, msg.id + "#" + (msg.swipe || 0));
      // a thinking model may draft the state tag in its reasoning too
      if (reply.reasoning) reply.reasoning = onSave(cutStateTag(reply.reasoning).text, "reasoning", speaker);
      const merged = msg.text + (/\s$/.test(msg.text) ? "" : " ") + extra;
      const swipes = msg.swipes && msg.swipes.length ? msg.swipes.slice() : [msg.text];
      swipes[msg.swipe || 0] = merged;
      const contExtra = { ...msg.extra, model: reply.model, continued: true, params: reply.requestParams ?? undefined, ...toolX(reply), ...(reply.reasoning ? { reasoning: reply.reasoning } : {}), ...(reply.reasoningTimeMs ? { reasoningMs: reply.reasoningTimeMs } : {}) };
      contExtra.swipeMeta = syncedSlots(msg.extra, swipes.length, msg.swipe || 0);
      contExtra.swipeMeta[msg.swipe || 0] = { ...swipeFactsOf(contExtra), ...swipeMetaEntry(reply) };
      chat.msgs[idx] = { ...msg, text: merged, swipes, translation: undefined, extra: contExtra };
      applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      return ok({ message: chat.msgs[idx] });
    }

    // image prompt: the chat's model reads the recent scene and writes what an
    // image model should draw. Nothing is written to the chat.
    if (op === "image-prompt" && req.method === "POST") {
      const b = body();
      const mode = IMAGE_PROMPT_MODES[b.mode] ? b.mode : "scene";
      const style = b.style === "tags" ? "tags" : "description";
      const reply = host.llm.results.imgprompt;
      if (!reply) {
        const lastChar = [...chat.msgs].reverse().find((m) => m.role === "char" && !m.picture);
        const who = members.find((m) => lastChar && m.id === lastChar.charId) || members[0] || null;
        const { persona, userName } = chatPersona(fsx, meta);
        const charName = who ? who.name : "the character";
        const about = (name, text) => (String(text || "").trim() ? "About " + name + ":\n" + String(text).trim().slice(0, 3000) : "");
        const transcript = recentTranscript(chat.msgs, 12);
        const subject = typeof b.subject === "string" ? b.subject.trim().slice(0, 500) : "";
        const guide = typeof b.instructions === "string" ? b.instructions.trim().slice(0, 1000) : "";
        const setting = typeof b.setting === "string" ? b.setting.replace(/\s+/g, " ").trim().slice(0, 300) : "";
        const content = [
          IMAGE_PROMPT_MODES[mode].split("{{char}}").join(charName).split("{{user}}").join(userName),
          style === "tags" ? IMAGE_TAG_RULES : IMAGE_PROMPT_RULES,
          guide ? "The image server's own guidance (follow it where it does not break the rules above): " + guide : "",
          subject ? "The user asked for: " + subject : "",
          subject && mode === "background" ? IMAGE_PLACE_NOTE : "",
          setting ? "The look the user wants for this story's pictures (keep to it, in its own words where you can): " + setting : "",
          who && mode !== "user" && mode !== "background" ? about(charName, who.card && who.card.description) : "",
          mode === "user" || mode === "scene" ? about(userName, persona && persona.description) : "",
          transcript ? "Recent chat:\n" + transcript : "",
        ].filter(Boolean).join("\n\n");
        // a description is at most ~1500 characters: name the output cap, or the provider reserves the model's whole output
        // limit and a paid account is refused with 402 "Insufficient available credits ... lower the requested maximum output tokens"
        host.llm.request("imgprompt", { messages: [{ role: "user", content }], presetParams: { max_tokens: 1200 }, ...(modelOf() ? { model: modelOf() } : {}) });
        return pendingOut(meta);
      }
      if (reply.model === "error") return err(503, llmFailReason(reply));
      const prompt = style === "tags"
        ? normaliseImageTags(reply.text)
        : String(reply.text || "")
          .replace(/^\s*(image\s+)?prompt\s*:\s*/i, "")
          .replace(/^["'`]+|["'`]+$/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 1500);
      if (!prompt) return err(502, "the model returned an empty description");
      return ok({ prompt, mode, style });
    }

    // append a finished message without generating anything (a picture the
    // user drew for the scene). Speaks as the chat's character unless a
    // member id is given; hidden messages stay out of the prompt.
    if (op === "messages" && !seg[3] && req.method === "POST") {
      const b = body();
      const speaker = b.role === "user" ? null : voices.find((m) => m.id === b.charId) || members[0] || null;
      const text = onSave(String(b.text || "").trim().slice(0, 20000), speaker ? "ai_output" : "user_input", speaker || members[0] || null);
      const attachments = Array.isArray(b.attachments)
        ? b.attachments.filter((a) => a && typeof a.url === "string" && a.url).slice(0, 8)
        : [];
      if (!text && !attachments.length) return err(400, "text or attachments required");
      if (b.role !== "user" && !speaker) return err(400, "chat has no participating characters");
      const who = chatPersona(fsx, meta);
      const msg = {
        id: uid(), name: speaker ? speaker.name : who.userName, charId: speaker ? speaker.id : null,
        ...(!speaker && who.personaId ? { personaId: who.personaId } : {}),
        role: speaker ? "char" : "user", text, at: Date.now(), swipes: [text], swipe: 0,
        ...(b.hidden === true ? { hidden: true } : {}),
        ...(b.picture === true ? { picture: true } : {}),
        ...(attachments.length ? { attachments } : {}),
      };
      chat.msgs.push(msg);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      return ok({ message: msg }, 201);
    }

    // impersonate: draft the user's next message — NEVER written
    if (op === "impersonate" && req.method === "POST") {
      const reply = host.llm.results.reply;
      if (!reply) {
        // not marked generating: an impersonation never writes the transcript
        const sp = semanticPrep(host, fsx, meta, chat.msgs, "", req);
        if (sp.pending) return sp.pending;
        const a = assemble(fsx, meta, chat.msgs, members[0] || null, null, { limits: limitsOf(body()), ceilings: ceilingsOf(host, req), scanVec: sp.scanVec, scanModel: sp.scanModel, gen: "impersonate" });
        const un = chatUserName(fsx, meta);
        // impersonation prompt: preset utility prompt, macros expanded
        // (blank = impersonate from history alone — no hidden default text)
        const preset = readJson("presets/" + (meta.presetId || "default") + ".json", null);
        // the same macros as the preset's sections (#237): a picked narrator, language or POV reaches it too
        const imp = preset && preset.utilityPrompts
          ? a.expandUtility(String(preset.utilityPrompts.impersonation || "").trim()
            .replace(/\{\{user\}\}/g, un)
            .replace(/\{\{char\}\}/g, (members[0] && members[0].name) || "")).trim()
          : "";
        // impersonation writes the USER's turn — an assistant prefill turn has
        // no business here, drop it
        const impMsgs = a.assistantPrefill ? a.messages.slice(0, -1) : a.messages;
        host.llm.request("reply", {
          sessionId: id,
          turn: { op: "impersonate", chatId: id },
          messages: imp ? [...impMsgs, { role: "user", content: imp }] : impMsgs,
          systemPrompt: a.systemPrompt,
          ...(modelOf() ? { model: modelOf() } : {}),
          ...(a.presetParams && Object.keys(a.presetParams).length ? { presetParams: a.presetParams } : {}),
          ...(a.reasoning ? { reasoning: a.reasoning } : {}),
          ...(a.reasoningTags ? { reasoningTags: a.reasoningTags } : {}),
          ...(a.thinkingBudget ? { thinkingBudget: a.thinkingBudget } : {}),
          ...(a.promptFormat ? { promptFormat: a.promptFormat } : {}),
          ...(a.paramsSource ? { paramsSource: a.paramsSource } : {}),
          ...(a.assistantPrefill ? { assistantPrefill: a.assistantPrefill } : {}),
          ...(a.shape ? { shape: a.shape } : {}),
          // where each part came from, for the engine's prompt inspector (never sent to the model)
          ...(a.sources ? { promptSources: a.sources } : {}),
        });
        return pendingOut(meta);
      }
      if (reply.model === "error") return err(503, llmFailReason(reply));
      let text = String(reply.text || "").trim();
      const un = chatUserName(fsx, meta) + ":";
      text = text.replace(new RegExp("^" + esc(un)), "");
      return ok({ text: onSave(text.trim(), "user_input", members[0] || null).trim() });
    }

    // message edit (text) or flag flips (hide-from-AI, bookmarks)
    if (op === "messages" && seg[3] && !seg[4] && req.method === "PATCH") {
      const mid = seg[3];
      const idx = chat.msgs.findIndex((m) => m.id === mid);
      if (idx < 0) return err(404, "message not found");
      const b = body();
      const msg = chat.msgs[idx];
      let next = { ...msg };
      // stage directions: a user message keeps them beside its words; an edit may type new [[...]] (added to the
      // kept ones) and the page may send the list it wants kept (a chip taken off)
      let sdEdit = null;
      if (msg.role === "user") {
        let kept = messageDirections(msg);
        if (Array.isArray(b.directions)) kept = messageDirections({ directions: b.directions });
        if (typeof b.text === "string" && b.text.trim()) {
          const cut = splitDirections(b.text);
          if (cut.directions.length) { b.text = cut.text; kept = kept.concat(cut.directions).slice(0, DIRECTIONS_MAX); }
        }
        sdEdit = kept;
      }
      if (typeof b.text === "string" && (b.text.trim() || (sdEdit && sdEdit.length))) {
        // scripts opted into edit-time rewriting clean the stored text itself
        // (the edit is an explicit user action — destructive by nature)
        const speaker = members.find((x) => x.id === msg.charId) || members[0] || null;
        const text = runRegexScripts(
          loadRegexScripts(fsx), meta, members, b.text,
          [msg.role === "user" ? "user_input" : "ai_output"], null, saveMacros(fsx, meta, chat.msgs, speaker), "edit",
        );
        const swipes = msg.swipes && msg.swipes.length ? msg.swipes.slice() : [msg.text];
        swipes[msg.swipe || 0] = text;
        next = { ...next, text, swipes, edited: true, translation: undefined };
      }
      if (sdEdit && (Array.isArray(b.directions) || sdEdit.length !== messageDirections(msg).length)) {
        if (sdEdit.length) next.directions = sdEdit;
        else delete next.directions;
        next.edited = true;
      }
      // a message's translation dies with its text: every route that swaps
      // the displayed text (edit, swipe switch/append, continue, cancel
      // commit) drops it so a stale translation never rides a new text
      if (typeof b.translation === "string") next.translation = b.translation; // inline translation
      if (b.translation === null) delete next.translation;
      // reasoning edits are SEPARATE from the reply text: the model's
      // thinking is editable on its own (active swipe's reasoning, or one
      // think segment of a tool-using reply's parts)
      if (typeof b.reasoning === "string") {
        const extra = { ...next.extra };
        if (b.reasoning.trim()) extra.reasoning = b.reasoning;
        else delete extra.reasoning;
        next = { ...next, extra };
      }
      if (b.think && typeof b.think.index === "number" && typeof b.think.text === "string" && Array.isArray(next.extra?.parts)) {
        const parts = next.extra.parts.map((p, i) => (i === b.think.index && p && p.type === "thinking" ? { ...p, text: b.think.text } : p));
        next = { ...next, extra: { ...next.extra, parts } };
      }
      if ("hidden" in b) next.hidden = b.hidden === true;
      if ("bookmarked" in b) next.bookmarked = b.bookmarked === true;
      if ("bookmarkLabel" in b) next.bookmarkLabel = b.bookmarkLabel;
      const was = chat.msgs.slice();
      chat.msgs[idx] = next;
      applyStashVars(req, meta);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), chat.msgs);
      // a typing error mended in an old message keeps what the Dashboard read after it; a rewritten one is read anew (#693)
      if (next.text !== msg.text && idx < was.length - 1 && smallEdit(msg.text, next.text)) resignDash(fsx, id, was, chat.msgs);
      return ok({ message: next });
    }

    // message delete: single, truncate-below (?scope=below) or truncate-above.
    // (!seg[4]: sub-routes like /swipes/:idx DELETE are matched further down)
    if (op === "messages" && seg[3] && !seg[4] && req.method === "DELETE") {
      const mid = seg[3];
      const scope = req.query && req.query.scope;
      const idx = chat.msgs.findIndex((m) => m.id === mid);
      if (idx < 0) return err(404, "message not found");
      // below keeps the anchor — only what comes after it dies
      const kept = scope === "below" ? chat.msgs.slice(0, idx + 1) : scope === "above" ? chat.msgs.slice(idx) : chat.msgs.filter((_, i) => i !== idx);
      saveChat(fsx, id, touch({ ...meta, tainted: true }), kept);
      if (scope === "above") trimDash(fsx, id, chat.msgs, kept);
      return ok({ ok: true, remaining: kept.length });
    }

    // set the active swipe on ANY message (the swipe-picker modal); greetings
    // re-run macros exactly like the chevron navigation does
    if (op === "messages" && seg[3] && seg[4] === "swipe" && req.method === "POST") {
      const mid = seg[3];
      const idx = chat.msgs.findIndex((m) => m.id === mid);
      if (idx < 0) return err(404, "message not found");
      const msg = chat.msgs[idx];
      const swipes = msg.swipes && msg.swipes.length ? msg.swipes : [msg.text];
      const want = Math.floor(Number(body().index));
      if (!(want >= 0 && want < swipes.length)) return err(400, "swipe index out of range");
      const text = expandMacros(String(swipes[want]), transcriptMacros(chat.msgs, { userName: chatUserName(fsx, meta), charName: msg.name, personaText: "", chatId: id, vars: meta.chatVars || (meta.chatVars = {}) }));
      chat.msgs[idx] = { ...msg, text, swipe: want, swipes, translation: undefined, extra: moveSwipe(msg, swipes.length, want) };
      saveChat(fsx, id, touch(meta), chat.msgs);
      return ok({ message: chat.msgs[idx], swipe: want, count: swipes.length });
    }

    // delete one swipe variant from a message
    if (op === "messages" && seg[3] && seg[4] === "swipes" && seg[5] && req.method === "DELETE") {
      const mid = seg[3];
      const sidx = Math.floor(Number(seg[5]));
      const idx = chat.msgs.findIndex((m) => m.id === mid);
      if (idx < 0) return err(404, "message not found");
      const msg = chat.msgs[idx];
      const swipes = msg.swipes && msg.swipes.length ? msg.swipes.slice() : [msg.text];
      if (swipes.length <= 1) return err(400, "cannot delete the only swipe");
      if (!(sidx >= 0 && sidx < swipes.length)) return err(400, "swipe index out of range");
      const slotsLeft = msg.extra ? syncedSlots(msg.extra, swipes.length, msg.swipe || 0) : null;
      swipes.splice(sidx, 1);
      if (slotsLeft) slotsLeft.splice(sidx, 1);
      const swipe = Math.min(msg.swipe || 0, swipes.length - 1);
      chat.msgs[idx] = { ...msg, swipes, swipe, text: swipes[swipe], translation: undefined, extra: slotsLeft ? extraFromSlots(msg.extra, slotsLeft, swipe) : msg.extra };
      saveChat(fsx, id, touch(meta), chat.msgs);
      return ok({ message: chat.msgs[idx], swipe, count: swipes.length });
    }

    // move a message up/down one position (message hover menu)
    if (op === "messages" && seg[3] && seg[4] === "move" && req.method === "POST") {
      const mid = seg[3];
      const dir = body().dir === -1 ? -1 : 1;
      const idx = chat.msgs.findIndex((m) => m.id === mid);
      const to = idx + dir;
      if (idx < 0) return err(404, "message not found");
      if (to < 0 || to >= chat.msgs.length) return err(400, "cannot move past the end");
      const msgs = chat.msgs.slice();
      const tmp = msgs[idx]; msgs[idx] = msgs[to]; msgs[to] = tmp;
      saveChat(fsx, id, touch({ ...meta, tainted: true }), msgs);
      return ok({ ok: true });
    }

    // delete all messages (chat reset — keeps the chat, reseeds greeting)
    if (op === "reset" && req.method === "POST") {
      let msgs = [];
      if (meta.characterId) {
        const raw = readJson("characters/" + meta.characterId + "/card.json", null);
        const card = chatCard(fsx, raw);
        if (card) {
          const greetings = cardGreetings(fsx, meta, meta.characterId, card);
          if (greetings.length) {
            const g = expandMacros(greetings[0], transcriptMacros([], { userName: chatUserName(fsx, meta), charName: macroNameOf(card), personaText: "", chatId: id, vars: meta.chatVars || (meta.chatVars = {}) }));
            msgs = [{ id: uid(), name: card.name, charId: meta.characterId, role: "char", text: g, at: Date.now(), swipes: greetings, swipe: 0, greeting: true }];
          }
        }
      }
      const fresh = { ...meta, tainted: undefined };
      delete fresh.tainted;
      saveChat(fsx, id, touch(fresh), msgs);
      return ok({ meta: fresh, messages: msgs });
    }
  }

  return null; // unmatched
}

export const TOOLS = [];
