/**
 * Relationship dashboard: how each character stands toward the user.
 *
 * After a reply, a SENSOR model reports what happened (events, mood, scene,
 * what each character learned). It never gives relationship numbers. Code
 * turns the events into numbers (pure functions below, tested without a model)
 * and saves one SNAPSHOT per chat message, keyed "<msgId>#<swipe>". The active
 * line of the chat decides which snapshots, notes and history lines count. An
 * edit, a Continue, a deleted message or another swipe leaves every snapshot
 * after it computed from text that is gone: the next update drops those and
 * reads the line again from the last snapshot that stands, in one sensor call,
 * and answers `reread: {from, trimmed?}` — the message it went back to.
 *
 * Routes (under /v1/apps/roleplay/):
 *  POST /dashboard/update {chatId, op?, auto?}  sensor now (two-phase); auto = the UI's trigger after a reply
 *  GET  /dashboard/state?chatId=           state + active keys + current key
 *  GET  /dashboard/quests?chatIds=a,b,c    the open quests and threads of several chats: {chats: [{chatId, threads}]}
 *  GET  /dashboard/preview?chatId=&speaker=&text= the insert the next reply gets, and the speakers it can be built for
 *  GET  /dashboard/notice?chatId=          the last insert that did not fit the limit
 *  POST /dashboard/nudge {chatId, threadId?, twist?}  "Story, move": the next reply moves the story (one open thread or step, null = all; twist = an event in none of them)
 *  DELETE /dashboard/nudge?chatId=         take the nudge back
 *
 * Before each reply, the llmRequest hook adds "how the characters are right
 * now" in words just before the newest turn (buildInsert, withTailInsert).
 *  GET  /dashboard/config                  effective config + events
 *  PUT  /dashboard/config                  flat body or panel envelope
 *  DELETE /dashboard/config/prompts        back to the shipped prompts (?part=<block> or ?key=soul|nudge|fast|sensor: only that one)
 *  POST /dashboard/notes {chatId, op, ...}  the user's own notes and threads (add, edit, retire, restore, thread-add, thread-edit, proposal-accept, proposal-reject),
 *                                          leave-scene {name} / enter-scene {name} (a name the sensor put in the scene by mistake: out of the present list, kept as a known character; the sensor does not bring it back unless it speaks), remove-character {name}, merge-character {from, into} (two Dashboard names, one person), apart-characters {a, b} (not one person)
 *  GET  /dashboard/voices?chatId=          the chat's voice colours: {mode, active, people: [{id, name, aliases, color, hand}]}
 *  POST /dashboard/voices {chatId, op, id?, color?, all?}  op: on | off | auto | set | unset | spread (colours for everyone not picked by hand)
 *  PUT    /dashboard/events {events}       the user's own event rows (changed, new, off)
 *  DELETE /dashboard/other-seen {id?}      forget one event id the sensor invented that nobody could place, or all (GET /dashboard/config lists them as otherSeen)
 *  DELETE /dashboard/events                back to the default vocabulary
 *
 * Souls (docs/SOUL.md): who a character is. A card holds them; a rating call proposes them.
 *  POST   /dashboard/soul/rate {characterId, chatId?, auto?, taskModel?}  rate a card's main characters (two-phase)
 *  GET    /dashboard/soul-draft?characterId=                  the proposal of a card, or null
 *  GET    /dashboard/soul-drafts                              cards with a proposal waiting: [{characterId, at, n, failed}] (the "needs you" inbox, #55)
 *  DELETE /dashboard/soul-draft?characterId=[&accepted=1[&name=]]  dismiss it, or remove it (or one name) once accepted
 *  GET    /dashboard/guests?characterId=                      names seen in the card's chats with no soul
 *  POST   /dashboard/soul/effects {soul}                      what a soul changes in play
 *
 * Files (fs root = the app's data/):
 *  dashboard/state/<chatId>.json   one chat
 *  dashboard/soul-drafts/<characterId>.json  proposed souls waiting for review
 *  dashboard/notes/<chatId>.json   what the user added or changed (notes, tags, threads); updates never write it
 *  dashboard/nudge/<chatId>.json   one pending "Story, move" nudge {v, threadId, twist?, at}; removed when used, 30 minutes to live
 *  dashboard/fast/<chatId>.json    fast mode: the state a story reply carried, {v, entries: {"<msgId>#<swipe>": {body, at, model, closed}}}; the chat plugin writes it, the update uses and removes it
 *  dashboard/config.json           only what differs from the defaults
 *  dashboard/events.json           optional own event vocabulary
 *  _debug/dashboard.json           last sensor call, only when debug is on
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

const STATE_DIR = "dashboard/state/";
const DRAFT_DIR = "dashboard/soul-drafts/";
const CONFIG_FILE = "dashboard/config.json";
const EVENTS_FILE = "dashboard/events.json";
const DEBUG_FILE = "_debug/dashboard.json";
const DEBUG_RUNS_FILE = "_debug/dashboard-runs.json";
const DEBUG_RUNS_KEEP = 10;
const DEBUG_RUN_TEXT_MAX = 20000;
// the last time an insert did not fit the user's limit, per chat (the app shows it once)
const NOTICE_DIR = "dashboard/notice/";
const NOTES_DIR = "dashboard/notes/";
// what the Dashboard told the model for the newest replies of a chat, as sent (#706)
const SENT_DIR = "dashboard/sent/";
const SENT_KEPT = 30;
const SENT_HEAD = 400;
const SENT_PART_MAX = 20000;
// the state a rebuild on top of an earlier chat replaced (one copy per chat, gone with the chat)
const REBASE_DIR = "dashboard/rebase/";
// the user's one-time "Story, move" nudge per chat: rides the next reply request only, never the chat file
const NUDGE_DIR = "dashboard/nudge/";
const NUDGE_TTL_MS = 30 * 60 * 1000;
// fast mode: the story reply ends with <vertep_state>{sensor JSON}</vertep_state>; the chat plugin cuts it out and
// keeps its body here until the update for that message key uses it
const FAST_DIR = "dashboard/fast/";
const FAST_TTL_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_LIMIT = 40;
// the place log (state.places) outlives the snapshot cap: the scene list reads it
const PLACES_LIMIT = 2000;
// the scene list keeps this many of the newest scenes
const SCENES_LIMIT = 200;
// one turn moves the clock at most this far (a night's sleep fits)
const MAX_MINUTES = 720;
// a stated time of day this many minutes before the clock (and no new day number) is the next day
const NEW_DAY_BACK = 180;
const CHAT_ID = /^[A-Za-z0-9_-]{1,120}$/;

// ---------- vocabulary of the physics ----------
export const DISPOSITION = ["trust", "comfort", "attraction", "respect", "affection"];
export const PULSE = ["excitement", "arousal"];
const CLASSES = ["romantic", "ally", "neutral", "hostile"];
export const WEIGHTS = { routine: 1, significant: 2, pivotal: 4 };
const DELTA_KEYS = [...DISPOSITION, ...PULSE, "hostility"];
// the scales of a soul: the code reads these, so no other key is kept inside them
const PRONOUN_KEYS = ["she", "he", "they"];
const TRAIT_KEYS = ["dominance", "confidence", "shyness", "patience", "curiosity"];
const SPECTRUM_KEYS = ["introvert_extrovert", "cautious_reckless", "reserved_emotional", "lawful_rebellious", "suspicious_trusting", "pessimist_optimist"];
// above this shyness, trust and comfort grow at most +1 per turn
const SHYNESS_BRAKE = 60;

// The words of a soul's fixed temperament in the prompt: a trait at 70 or more takes its high word, at 30 or less its
// low word; a spectrum below 25 or above 75 takes its word plainly, 25..44 and 56..75 as "rather <word>" (the bands of
// the soul editor, src/lib/soul.ts spectrumBand); the middle says nothing.
const TRAIT_WORDS = {
  dominance: ["yielding", "dominant"],
  confidence: ["self-doubting", "self-assured"],
  shyness: ["bold", "shy"],
  patience: ["impatient", "patient"],
  curiosity: ["incurious", "curious"],
};
const SPECTRUM_WORDS = {
  introvert_extrovert: ["introverted", "outgoing"],
  cautious_reckless: ["cautious", "reckless"],
  reserved_emotional: ["reserved", "emotional"],
  lawful_rebellious: ["law-abiding", "rebellious"],
  suspicious_trusting: ["suspicious of people", "trusting"],
  pessimist_optimist: ["pessimistic", "optimistic"],
};

/**
 * The soul's fixed temperament as one prompt line, or "" when nothing in it leans: "Temperament: dominant, rather
 * reserved, rather suspicious of people." The traits and spectra otherwise only tilt the numbers, and the story model
 * never saw them.
 */
export function temperamentLine(soul) {
  if (!isObj(soul)) return "";
  const words = [];
  const traits = isObj(soul.traits) ? soul.traits : {};
  for (const k of TRAIT_KEYS) {
    const v = num(traits[k]);
    if (!Number.isFinite(v)) continue;
    if (v >= 70) words.push(TRAIT_WORDS[k][1]);
    else if (v <= 30) words.push(TRAIT_WORDS[k][0]);
  }
  const spectra = isObj(soul.spectra) ? soul.spectra : {};
  for (const k of SPECTRUM_KEYS) {
    const v = num(spectra[k]);
    if (!Number.isFinite(v)) continue;
    const side = v < 45 ? 0 : v > 55 ? 1 : -1;
    if (side < 0) continue;
    const far = v < 25 || v > 75;
    words.push((far ? "" : "rather ") + SPECTRUM_WORDS[k][side]);
  }
  return words.length ? "Temperament: " + words.join(", ") + "." : "";
}

// [family, id, meaning, deltas, level]; Sergey tunes these later, a user file can replace any of them.
// level (#394) is how close two people usually are when this act is ordinary: 0 anyone, 1 warm (acquaintances), 2 close (friends), 3 intimate (a couple).
// It only scales the good effects on the five numbers, by the stage the two are at now (stageFactor); harm is never scaled.
const EVENT_ROWS = [
  ["trust", "kept_promise", "did what was promised", { trust: 1, respect: 1 }, 0],
  ["trust", "broke_promise", "failed a promise", { trust: -3, respect: -1 }, 0],
  ["trust", "told_truth", "said an uncomfortable truth", { trust: 1, respect: 1 }, 0],
  ["trust", "caught_lying", "was caught in a lie", { trust: -3, respect: -2 }, 0],
  ["trust", "shared_secret", "trusted them with a secret", { trust: 2, affection: 1 }, 1],
  ["trust", "kept_her_secret", "kept their secret when it cost something", { trust: 2 }, 1],
  ["trust", "betrayed_secret", "told their secret to others", { trust: -4, comfort: -2, hostility: 3 }, 0],
  ["trust", "manipulated_her", "tricked or used them, short of a lie", { trust: -3, comfort: -1, hostility: 2 }, 0],
  ["trust", "abandoned_her", "left them behind or walked out on them", { trust: -3, comfort: -2, affection: -1, hostility: 2 }, 0],
  ["trust", "respected_limit", "held back when they set a limit", { trust: 2, comfort: 1 }, 0],
  ["trust", "pushed_limit", "pressed on after they set a limit", { trust: -2, comfort: -3, hostility: 2 }, 0],
  ["trust", "introduced_self", "told them their name or who they are", { trust: 1 }, 0],
  ["trust", "shared_vulnerability", "opened up about a fear or failure", { trust: 2, affection: 2, comfort: 1 }, 1],
  ["trust", "owned_mistake", "admitted a mistake openly, without being pushed", { trust: 1, respect: 1 }, 0],
  ["warmth", "compliment", "sincere praise", { affection: 1, attraction: 1 }, 1],
  ["warmth", "shared_laughter", "laughed together", { comfort: 1, affection: 1 }, 1],
  ["warmth", "remembered_detail", "remembered something small about them", { affection: 2 }, 1],
  ["warmth", "gift", "gave something meant for them", { affection: 1, comfort: 1 }, 1],
  ["warmth", "cold_shoulder", "ignored or dismissed them", { affection: -2, comfort: -1 }, 0],
  ["warmth", "teased_her", "teased them playfully, without malice", { affection: 1, comfort: 1, excitement: 4 }, 1],
  ["warmth", "confessed_feelings", "confessed love or deep feelings to them", { affection: 2, attraction: 1, excitement: 8 }, 3],
  ["warmth", "shared_meal", "ate or drank together", { comfort: 1, affection: 1 }, 1],
  ["warmth", "shared_victory", "won or achieved something together", { affection: 1, trust: 1, excitement: 10 }, 1],
  ["warmth", "checked_on_her", "asked how they are and listened", { affection: 1, comfort: 1 }, 1],
  ["warmth", "thanked_her", "thanked them sincerely", { affection: 1, respect: 1 }, 0],
  ["warmth", "invited_her", "invited them to meet or spend time together", { affection: 1, comfort: 1, excitement: 4 }, 1],
  ["warmth", "shared_interest", "found a shared interest and enjoyed it together", { affection: 1, comfort: 1 }, 0],
  ["warmth", "long_talk", "talked for a long time about real things", { affection: 1, trust: 1, comfort: 1 }, 1],
  ["warmth", "surprise_gesture", "did something thoughtful, unasked", { affection: 2, comfort: 1 }, 1],
  ["warmth", "inside_joke", "brought up an inside joke", { affection: 1, comfort: 1 }, 2],
  ["warmth", "pet_name", "used an affectionate pet name", { affection: 1, comfort: 1, attraction: 1 }, 2],
  ["warmth", "shared_routine", "ordinary life together: cooking, chores, a quiet evening", { comfort: 1, affection: 1 }, 3],
  ["warmth", "promised_future", "promised a future together (an engagement, a vow)", { trust: 2, affection: 2, attraction: 1, excitement: 10 }, 3],
  ["power", "gave_order", "commanded them", { respect: 1, comfort: -1 }, 0],
  ["power", "asked_her_advice", "asked and listened", { respect: 1, trust: 1 }, 1],
  ["power", "deferred_to_her", "let them decide", { respect: 1, comfort: 1 }, 1],
  ["power", "overruled_her", "overrode their choice", { comfort: -1, respect: -1 }, 0],
  ["power", "protected_her_standing", "took their side or defended them before others", { respect: 1, affection: 1, trust: 1 }, 1],
  ["power", "humiliated_her", "shamed them in front of others", { respect: -2, comfort: -3, hostility: 3 }, 0],
  ["power", "impressed_her", "showed real skill or courage before them", { respect: 2, attraction: 1, excitement: 4 }, 0],
  ["power", "taught_her", "taught or showed them how to do something", { respect: 1, trust: 1 }, 1],
  ["power", "acted_cowardly", "froze or fled when they needed help", { respect: -3, trust: -1 }, 0],
  ["power", "stood_ground", "held their ground or set a calm boundary", { respect: 2 }, 0],
  ["power", "trusted_task", "trusted them with something important", { respect: 1, trust: 2 }, 1],
  ["power", "took_blame", "took the blame for them", { trust: 2, respect: 1, affection: 1 }, 2],
  ["power", "boasted", "boasted or talked down to them", { respect: -1, affection: -1 }, 0],
  ["body", "gentle_touch", "wanted, gentle touch", { comfort: 1, attraction: 1, arousal: 3 }, 1],
  ["body", "unwanted_touch", "touch they did not want", { comfort: -4, trust: -2, hostility: 3 }, 0],
  ["body", "flirt", "flirted with them", { attraction: 1, excitement: 6, arousal: 4 }, 1],
  ["body", "kiss", "kissed on the lips or romantically (welcome)", { attraction: 2, affection: 1, arousal: 12 }, 3],
  ["body", "tender_kiss", "kissed forehead, cheek or hand (tender)", { affection: 2, comfort: 1 }, 2],
  ["body", "hug", "hugged or held them (not romantic)", { comfort: 2, affection: 1 }, 2],
  ["body", "intimacy", "intimate moment (welcome)", { attraction: 2, comfort: 1, arousal: 20 }, 3],
  ["body", "rejected_advance", "turned down their romantic or sexual advance", { comfort: -2, affection: -1 }, 0],
  ["body", "held_hands", "held hands or walked arm in arm", { comfort: 1, affection: 1, attraction: 1, arousal: 2 }, 2],
  ["body", "lingering_look", "a long, warm look or eye contact", { attraction: 1, arousal: 2 }, 1],
  ["body", "danced_together", "danced together", { affection: 1, attraction: 1, excitement: 5, arousal: 3 }, 2],
  ["body", "cuddled", "cuddled or leaned on each other, not sexual", { comfort: 2, affection: 2, arousal: 2 }, 3],
  ["body", "gave_massage", "a massage given or taken", { comfort: 2, attraction: 1, arousal: 4 }, 3],
  ["body", "slept_beside", "slept side by side, without sex", { comfort: 2, trust: 1, affection: 1 }, 3],
  ["conflict", "raised_voice", "shouted, at them or near them", { comfort: -3 }, 0],
  ["conflict", "insult", "insulted, mocked or belittled them", { respect: -2, affection: -2, hostility: 3 }, 0],
  ["conflict", "threat", "threatened them", { comfort: -4, trust: -3, hostility: 4 }, 0],
  ["conflict", "fair_argument", "argued honestly", { respect: 1 }, 0],
  ["conflict", "apology", "sincere apology", { trust: 1, comfort: 1, hostility: -2 }, 0],
  ["conflict", "attacked_her", "hit or physically attacked them", { comfort: -5, trust: -3, hostility: 5 }, 0],
  ["conflict", "jealous_scene", "showed jealousy over them", { attraction: 1, comfort: -1, excitement: 4 }, 0],
  ["conflict", "forgave_her", "forgave them a wrong they did", { trust: 1, affection: 2, hostility: -3 }, 1],
  ["conflict", "ultimatum", "gave them a deadline or a take-it-or-leave-it demand", { comfort: -2, respect: -1, hostility: 1, excitement: 4 }, 0],
  ["conflict", "hinted_leverage", "hinted at a secret or weakness to use", { trust: -2, comfort: -3, hostility: 2 }, 0],
  ["conflict", "silent_treatment", "went cold and silent after a quarrel", { affection: -1, comfort: -2, trust: -1 }, 0],
  ["conflict", "made_up", "made up after a quarrel, talking it through", { trust: 2, affection: 2, comfort: 1, hostility: -2 }, 1],
  ["conflict", "unfaithful", "cheated, or flirted with someone else openly", { trust: -4, affection: -3, comfort: -2, hostility: 3 }, 0],
  ["conflict", "broke_up", "ended the relationship", { affection: -3, trust: -2, comfort: -2, attraction: -2, hostility: 2 }, 0],
  ["care", "protected_her", "shielded or rescued them from harm", { trust: 2, affection: 1, comfort: 1 }, 1],
  ["care", "cared_for_kin", "helped their people or family", { affection: 2, trust: 1 }, 2],
  ["care", "tended_her", "looked after their wound or need", { comfort: 2, affection: 1 }, 1],
  ["care", "ignored_her_need", "saw their need and did nothing", { affection: -2, trust: -1 }, 0],
  ["care", "comforted_her", "consoled them when they were upset", { comfort: 2, affection: 1, trust: 1 }, 1],
  ["care", "kept_company", "stayed with them so they were not alone", { comfort: 2, affection: 1 }, 1],
  ["care", "nursed_her", "stayed with them through illness or grief", { comfort: 2, affection: 2, trust: 2 }, 1],
  ["care", "shared_grief", "mourned or cried together", { comfort: 1, affection: 2, trust: 1 }, 1],
  ["care", "sacrificed_for_her", "gave up something real for them", { affection: 2, trust: 2, respect: 1 }, 1],
  ["care", "met_family", "introduced them to family or close friends", { trust: 2, affection: 1 }, 2],
  ["care", "moved_in", "started to live together or share a home", { comfort: 2, affection: 1, trust: 1 }, 3],
  ["knowledge", "novelty", "something new or surprising", { excitement: 12 }, 0],
  ["knowledge", "danger", "danger in the scene", { excitement: 10, comfort: -1 }, 0],
  ["other", "other", "anything else", {}, 0],
];
const FAMILIES = ["trust", "warmth", "power", "body", "conflict", "care", "knowledge"];

// [spectrum, inverted]: which spectrum tilts the gain of a stat
const SPECTRUM_FOR_GAIN = {
  trust: ["suspicious_trusting", false],
  comfort: ["introvert_extrovert", false],
  attraction: ["cautious_reckless", false],
  respect: ["lawful_rebellious", true],
  affection: ["reserved_emotional", false],
};
const HARM_SPECTRUM = ["pessimist_optimist", true];

// Eight phrases per stat (#bond): a slight, moderate, strong and extreme band on each side of zero; |value| <= 5 says nothing.
// Bands (BAND_EDGES): 6..15, 16..39, 40..69, 70+ and the same below zero. The four-tier split of the Dashboard's history lines
// and labels (tierIndex) is a separate, coarser thing and stays as it was. {user} {their} {self} are filled by code.
const BAND_EDGES = [6, 16, 40, 70];
export const PHRASES = {
  trust: {
    pos: ["gives {user} the benefit of the doubt", "answers honestly", "trusts {user} with real things and says the uncomfortable thing {self}", "trusts {user} without reservation"],
    neg: ["a little doubtful of {user}'s words", "wary, tests {user}'s words before believing them", "distrusts {user}, expects to be misled", "expects betrayal"],
  },
  comfort: {
    pos: ["a little more at ease near {user}", "mostly relaxed near {user}", "at ease near {user}, lets silences stand", "wholly at ease, guard down"],
    neg: ["slightly stiff near {user}", "on edge near {user}, keeps a step of distance", "tense near {user}, watches {user}'s hands and the exits", "flinches and watches the exits whenever {user} is near"],
  },
  attraction: {
    pos: ["notices {user}, an odd glance now and then", "a spark of interest, lingers when {user} is near", "drawn to {user}, seeks closeness", "openly, helplessly drawn, loses the thread of a sentence"],
    neg: ["no romantic pull, keeps things friendly and flat", "put off by {user}, keeps talk cool and impersonal", "uncomfortable with any closeness from {user}", "repelled, recoils from closeness and avoids {user}'s eyes"],
  },
  respect: {
    pos: ["begins to take {user} seriously", "listens and takes {user} seriously, yet speaks plainly", "values {user}'s judgment and weighs {user}'s advice", "defers on what matters, changes {their} mind when {user} speaks"],
    neg: ["a little dismissive of {user}'s opinions", "doubts {user}'s judgment, obeys only when pressed", "looks down on {user}, talks over {user}", "holds {user} in contempt, talks over and past {user}"],
  },
  affection: {
    pos: ["friendly enough, warms to {user} a little", "likes {user}, warmer than politeness asks for", "fond of {user}, remembers small things", "cares openly, seeks {user} out and worries when {user} is hurt"],
    neg: ["a touch cool toward {user}", "cool, polite but keeps all warmth back", "dislikes {user}, shows it in small ways", "wants nothing to do with {user}, withholds even courtesy"],
  },
};

/** The band of a value: 0 = says nothing, 1..4 = slight..extreme, negative below zero. */
export function bandOf(v) {
  const a = Math.abs(v);
  if (!(a >= BAND_EDGES[0])) return 0;
  const k = a >= BAND_EDGES[3] ? 4 : a >= BAND_EDGES[2] ? 3 : a >= BAND_EDGES[1] ? 2 : 1;
  return v < 0 ? -k : k;
}

// low band (value <= base + 10) injects nothing
export const PULSE_BANDS = {
  excitement: {
    moderate: "alert and restless; speech quickens, hands will not stay still",
    high: "keyed up; talks fast, cannot sit still, misses small things",
  },
  arousal: {
    moderate: "warm and aware of closeness; gaze drifts, voice softens",
    high: "flushed and short of breath; hard to keep to a plain topic",
  },
};

const within = (v, n) => Math.abs(v) <= n;
// first match wins: the specific ones first. Each id also has a UI name and line (dash.const.*, dash.constLine.*) and its
// stars in src/lib/dashboard.ts CONSTELLATION_STATS. BOND_WORDS says it to the reply model (object-free: "Bond with <user>: ...").
export const CONSTELLATIONS = [
  { id: "contempt", test: (s) => s.respect < -50 },
  { id: "hatred", test: (s) => s.affection < -50 && s.trust < -20 },
  { id: "grudging_respect", test: (s, cls) => cls === "hostile" && s.respect > 30 && s.trust <= 30 && s.affection <= 30 },
  { id: "fear", test: (s) => s.comfort < -50 && s.respect > 0 },
  { id: "betrayed", test: (s) => s.trust < -40 && s.affection > 15 },
  { id: "love_hate", test: (s) => s.attraction > 35 && s.affection < -15 },
  { id: "not_that_way", test: (s) => s.attraction < -30 && s.affection > 20 },
  { id: "passion", test: (s) => s.attraction > 60 && s.affection > 50 && s.trust > 40 && s.comfort > 40 },
  { id: "romance", test: (s) => s.attraction > 40 && s.affection > 40 && s.trust > 20 },
  { id: "dangerous_pull", test: (s) => s.attraction > 50 && s.trust < 0 },
  { id: "honor_without_trust", test: (s) => s.respect > 50 && s.trust < 0 },
  { id: "infatuation", test: (s) => s.attraction > 35 && s.trust < 30 },
  { id: "resentment", test: (s) => s.affection < -30 },
  { id: "uneasy_respect", test: (s) => s.comfort < -25 && s.respect > 25 },
  { id: "devoted", test: (s) => s.trust > 60 && s.affection > 60 && s.comfort > 40 },
  { id: "admiration", test: (s) => s.respect > 50 && s.affection > 25 && s.trust <= 50 },
  { id: "loyal", test: (s) => s.trust > 50 && s.respect > 40 && s.attraction < 20 },
  { id: "family", test: (s) => s.comfort > 45 && s.affection > 40 && s.attraction < 10 },
  { id: "friendship", test: (s) => s.trust > 30 && s.comfort > 30 && s.affection > 30 },
  { id: "outsider", test: (s) => s.trust < -30 && s.comfort < -20 },
  { id: "wary", test: (s) => s.trust < -15 && s.comfort < 0 },
  { id: "distant", test: (s) => s.affection < -15 && s.trust < 10 },
  { id: "cautious_warmth", test: (s) => s.affection > 20 && s.trust < 10 && s.trust > -15 },
  { id: "ease", test: (s) => s.comfort > 30 && s.trust >= 0 },
  { id: "friendly", test: (s) => s.trust > 15 && s.comfort > 15 && s.affection > 15 },
  { id: "strangers", test: (s) => DISPOSITION.every((k) => within(s[k], 15)) },
  { id: "unsettled", test: () => true },
];
// what the reply model reads after "Bond with <user>:"; strangers and unsettled say nothing worth a line
export const BOND_WORDS = {
  contempt: "contempt, no respect left",
  hatred: "hatred; trusts nothing {user} does",
  grudging_respect: "an enemy who respects {user}",
  fear: "respects {user} and is afraid",
  betrayed: "was fond of {user}, but the trust is broken",
  love_hate: "drawn to {user} and resentful at once",
  not_that_way: "fond of {user} as a person, with no romantic interest",
  passion: "deeply in love with {user}",
  romance: "romantic: drawn to {user}, fond of {user} and trusting",
  dangerous_pull: "drawn to {user} without trusting {user}",
  honor_without_trust: "respects {user} more than trusts {user}",
  infatuation: "infatuated with {user}, though the heart is not yet in it",
  resentment: "resentful; holds a cold grudge against {user}",
  uneasy_respect: "respects {user} but is uneasy around {user}",
  devoted: "deeply attached to {user} and would stand by {user}",
  admiration: "admires {user} and likes {user}",
  loyal: "loyal to {user} and respectful, but no romance",
  family: "at home with {user}, like family",
  friendship: "friends with {user}: trust, ease and warmth",
  outsider: "distrusts {user} and keeps away",
  wary: "guarded around {user}",
  distant: "distant and cool toward {user}",
  cautious_warmth: "warming to {user} but holding back",
  ease: "comfortable around {user}",
  friendly: "friendly with {user}, still getting to know each other",
};

// ---------- prompts ----------
// The sensor prompt ships with the plugin. config.json holds one only when the
// user changed it. The event vocabulary and the output shape are appended in
// code, so no edit can break the format.
// The first soul rating prompt, kept so a stored copy of it follows the current default.
const SOUL_PROMPT_1 = [
    "You read a roleplay card and its lorebook and rate its main characters for a relationship tracker.",
    "Rate only recurring characters the sources describe as people with a name and a personality of their own: the card's own character, and for a narrator card the main named characters its story is about. Skip the narrator itself, the user's character (the player, \"you\", {{user}}), and minor figures: unnamed or one-scene people such as guards, servants, merchants and passers-by. At most six characters; fewer is fine; none when no one fits.",
    "Judge from what the sources say, not from stereotypes. When the sources say nothing about a quality, use 50 (no lean) for a trait or a spectrum, and leave start values out.",
    "- class: how the character relates to the user at the start: romantic (a love interest), ally, neutral or hostile.",
    "- start: attitude on first meeting, small numbers from -20 to 20 (most characters within 10 of zero); leave out what is 0.",
    "- traits, 0 to 100: dominance, confidence, shyness, patience, curiosity.",
    "- spectra, 0 to 100 (0 = the first word, 100 = the second): introvert_extrovert, cautious_reckless, reserved_emotional, lawful_rebellious, suspicious_trusting, pessimist_optimist.",
    "- triggers: up to four things that hurt this character more than most people; values: up to four things they prize. Each names one event id from the list below, the stat it hits, and x = 1.5 (strong) or 2 (very strong); cue is a few words.",
    "- coping: one short line on how they behave under strain.",
    "- pronouns: she, he or they. aliases: other spellings of the name the sources use.",
    "Write cue, coping and note in the language of the story; ids, keys and class words stay English. Write letters as they are, never as \\u escapes.",
].join("\n");

// The second soul rating prompt (names seen in the chats, start values from the card).
const SOUL_PROMPT_2 = [
  "You read a roleplay card and its lorebook and rate its main characters for a relationship tracker.",
  "Rate only recurring characters the sources describe as people with a name and a personality of their own: the card's own character, and for a narrator card the main named characters its story is about. Skip the narrator itself, the user's character (the player, \"you\", {{user}}), and minor figures: unnamed or one-scene people such as guards, servants, merchants and passers-by. At most six characters; fewer is fine; none when no one fits.",
  "Judge from what the sources say, not from stereotypes. When the sources say nothing about a quality, use 50 (no lean) for a trait or a spectrum.",
  "- class: how the character relates to the user at the start: romantic (a love interest), ally, neutral or hostile.",
  "- start: how the character feels about the user when the story begins, as the card and its first message set it up (a sworn advisor or an old friend already trusts and respects the user; a rival or a captor distrusts them; a stranger stays near 0). Numbers from -20 to 20; leave a stat out only when the sources give it no lean.",
  "- traits, 0 to 100: dominance, confidence, shyness, patience, curiosity.",
  "- spectra, 0 to 100 (0 = the first word, 100 = the second): introvert_extrovert, cautious_reckless, reserved_emotional, lawful_rebellious, suspicious_trusting, pessimist_optimist.",
  "- triggers: up to four things that hurt this character more than most people; values: up to four things they prize. Each names one event id from the list below, the stat it hits, and x = 1.5 (strong) or 2 (very strong); cue is a few words.",
  "- coping: one short line on how they behave under strain.",
  "- pronouns: she, he or they. aliases: other spellings of the name the sources use.",
  "- Names: the message lists the names already seen in this card's chats. Key each soul by the spelling those chats use; put other spellings of the same character (another script, a transliteration, a nickname) in aliases. Put every seen name that gets no soul (a minor figure, the narrator, the user) in minor.",
  "Write cue, coping and note in the language of the story; ids, keys and class words stay English. Write letters as they are, never as \\u escapes.",
].join("\n");

// The third soul rating prompt (it told the model to rate listed souls again under the same keys).
const SOUL_PROMPT_3 = [
  "You read a roleplay card and its lorebook and rate its main characters for a relationship tracker.",
  "Rate only recurring characters the sources describe as people with a name and a personality of their own: the card's own character, and for a narrator card the main named characters its story is about. Skip the narrator itself, the user's character (the player, \"you\", {{user}}), and minor figures: unnamed or one-scene people such as guards, servants, merchants and passers-by. At most six characters; fewer is fine; none when no one fits.",
  "Judge from what the sources say, not from stereotypes. When the sources say nothing about a quality, use 50 (no lean) for a trait or a spectrum.",
  "- class: how the character relates to the user at the start: romantic (a love interest), ally, neutral or hostile.",
  "- start: how the character feels about the user when the story begins, as the card and its first message set it up (a sworn advisor or an old friend already trusts and respects the user; a rival or a captor distrusts them; a stranger stays near 0). Numbers from -20 to 20; leave a stat out only when the sources give it no lean.",
  "- traits, 0 to 100: dominance, confidence, shyness, patience, curiosity.",
  "- spectra, 0 to 100 (0 = the first word, 100 = the second): introvert_extrovert, cautious_reckless, reserved_emotional, lawful_rebellious, suspicious_trusting, pessimist_optimist.",
  "- triggers: up to four things that hurt this character more than most people; values: up to four things they prize. Each names one event id from the list below, the stat it hits, and x = 1.5 (strong) or 2 (very strong); cue is a few words.",
  "- coping: one short line on how they behave under strain.",
  "- pronouns: she, he or they. aliases: other spellings of the name the sources use.",
  "- cardType: what the card is: single (one character), narrator (a narrator or game master voicing several characters), group (a fixed ensemble), assistant (an AI assistant, not a story character) or other.",
  "- Names: the message lists the names already seen in this card's chats with counts. Key each soul by the spelling those chats use; put other spellings of the same character (another script, a transliteration, a nickname) in aliases. When the message lists souls this card already has, rate those characters again under the same keys; a name that is the same character in another spelling is not a new character. Put every seen name that gets no soul (a minor figure, the narrator, the user) in minor. A name seen only once and not described in the card or lorebook is minor.",
  "Write cue, coping and note in the language of the story; ids, keys and class words stay English. Write letters as they are, never as \\u escapes.",
].join("\n");

// The fourth soul rating prompt (before familiarity: how well a character knows the user at the start).
const SOUL_PROMPT_4 = [
  "You read a roleplay card and its lorebook and rate its main characters for a relationship tracker.",
  "Rate only recurring characters the sources describe as people with a name and a personality of their own: the card's own character, and for a narrator card the main named characters its story is about. Skip the narrator itself, the user's character (the player, \"you\", {{user}}), and minor figures: unnamed or one-scene people such as guards, servants, merchants and passers-by. At most six characters; fewer is fine; none when no one fits.",
  "Judge from what the sources say, not from stereotypes. When the sources say nothing about a quality, use 50 (no lean) for a trait or a spectrum.",
  "- class: how the character relates to the user at the start: romantic (a love interest), ally, neutral or hostile.",
  "- start: how the character feels about the user when the story begins, as the card and its first message set it up (a sworn advisor or an old friend already trusts and respects the user; a rival or a captor distrusts them; a stranger stays near 0). Numbers from -20 to 20; leave a stat out only when the sources give it no lean.",
  "- traits, 0 to 100: dominance, confidence, shyness, patience, curiosity.",
  "- spectra, 0 to 100 (0 = the first word, 100 = the second): introvert_extrovert, cautious_reckless, reserved_emotional, lawful_rebellious, suspicious_trusting, pessimist_optimist.",
  "- triggers: up to four things that hurt this character more than most people; values: up to four things they prize. Each names one event id from the list below, the stat it hits, and x = 1.5 (strong) or 2 (very strong); cue is a few words.",
  "- coping: one short line on how they behave under strain.",
  "- pronouns: she, he or they. aliases: other spellings of the name the sources use.",
  "- cardType: what the card is: single (one character), narrator (a narrator or game master voicing several characters), group (a fixed ensemble), assistant (an AI assistant, not a story character) or other. Always give cardType.",
  "- Names: the message lists the names already seen in this card's chats with counts. Key each soul by the spelling those chats use; put other spellings of the same character (another script, a transliteration, a nickname) in aliases. When the message lists souls this card already has, do what the message says about them; a name that is the same character in another spelling is not a new character. Put every seen name that gets no soul (a minor figure, the narrator, the user) in minor. A name seen only once and not described in the card or lorebook is minor.",
  "Write cue, coping and note in the language of the story; ids, keys and class words stay English. Write letters as they are, never as \\u escapes.",
].join("\n");

// The first sensor prompt, kept so a stored copy of it follows the current default.
const SENSOR_PROMPT_1 = [
  "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
  "",
  "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
  "",
  "Language: Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.",
  "",
  "Truth:",
  "- Use only what the New messages say or show. Never invent.",
  "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
  "- When the new text shows nothing for a key, leave the key out.",
  "",
  "Events:",
  "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
  "- Between two other characters, name no event: describe it in \"edges\".",
  "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
  "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
  "- Nothing in the vocabulary fits: use \"other\". Never stretch an id to fit.",
  "",
  "Scene:",
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
  "- present: the people in the scene at the end of the new messages (the full list; [] when the user's character is alone). A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.",
  "- place and weather: only when stated or changed.",
  "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.",
  "",
  "Knowledge:",
  "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.",
  "- learned: whenever a character sees, hears or guesses something new about the user's character, add it; at most 4 per turn, the ones that matter. Skip anything already in their Notebook, even in other words.",
  "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
  "- names: when the user's name is said in a character's presence, set heardUserName true for them. \"calls\" is how they address the user.",
  "- blindSpot: for the characters named in this turn's events, one short line on what they do not know that matters here. It is for the user's eyes only.",
  "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.",
  "",
  "Threads:",
  "- Keep up to three open threads: unanswered questions or promises that drive the story.",
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null.",
].join("\n");
// The second sensor prompt (before blindSpot and learned were made shorter and stricter).
const SENSOR_PROMPT_2 = [
  "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
  "",
  "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
  "",
  "Language: Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.",
  "",
  "Truth:",
  "- Use only what the New messages say or show. Never invent.",
  "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
  "- When the new text shows nothing for a key, leave the key out.",
  "",
  "Events:",
  "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
  "- Between two other characters, name no event: describe it in \"edges\".",
  "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
  "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
  "- Use the ids exactly as written in the vocabulary. Nothing in it fits: use \"other\". Never stretch an id to fit.",
  "",
  "Scene:",
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
  "- present: everyone physically in the scene at the end of the new messages who acts, speaks or is addressed in them (the full list; [] when the user's character is alone). Everyone in the Previous state stays present unless the text shows them leaving. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.",
  "- place and weather: only when stated or changed.",
  "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.",
  "",
  "Knowledge:",
  "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.",
  "- learned: whenever a character sees, hears or guesses something new about the user's character, add it; at most 4 per turn, the ones that matter. Skip anything already in their Notebook, even in other words.",
  "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
  "- names: when the user's name is said in a character's presence, set heardUserName true for them. \"calls\" is how they address the user.",
  "- blindSpot: for the characters named in this turn's events, one short line on what they do not know that matters here. It is for the user's eyes only.",
  "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.",
  "",
  "Threads:",
  "- Keep up to three open threads: unanswered questions or promises that drive the story.",
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null.",
].join("\n");

// The third sensor prompt (before the names rule also counted a character who already knows the user).
const SENSOR_PROMPT_3 = [
  "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
  "",
  "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
  "",
  "Language: Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.",
  "",
  "Truth:",
  "- Use only what the New messages say or show. Never invent.",
  "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
  "- When the new text shows nothing for a key, leave the key out.",
  "",
  "Events:",
  "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
  "- Between two other characters, name no event: describe it in \"edges\".",
  "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
  "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
  "- Use the ids exactly as written in the vocabulary. Nothing in it fits: use \"other\". Never stretch an id to fit.",
  "",
  "Scene:",
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
  "- present: everyone physically in the scene at the end of the new messages who acts, speaks or is addressed in them (the full list; [] when the user's character is alone). Everyone in the Previous state stays present unless the text shows them leaving. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.",
  "- place and weather: only when stated or changed.",
  "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.",
  "",
  "Knowledge:",
  "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.",
  "- learned: concrete new facts about the user's character that a character sees, hears or guesses (who, what), never a summary of the conversation and never one note for everyone; at most 4 per turn, the ones that matter; none when nothing is new. Skip anything already in their Notebook, even in other words.",
  "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
  "- names: when the user's name is said in a character's presence, set heardUserName true for them. \"calls\" is how they address the user.",
  "- blindSpot: only for present characters named in this turn's events, never the user's character: one short line (up to 15 words) on what they do not know that matters here. It is for the user's eyes only.",
  "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.",
  "",
  "Threads:",
  "- Keep up to three open threads: unanswered questions or promises that drive the story.",
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null.",
  "",
  "Keep the whole reply compact: short values, no filler.",
].join("\n");

// The fourth sensor prompt (before thread rules and the exact form of address).
const SENSOR_PROMPT_4 = [
  "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
  "",
  "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
  "",
  "Language: Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.",
  "",
  "Truth:",
  "- Use only what the New messages say or show. Never invent.",
  "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
  "- When the new text shows nothing for a key, leave the key out.",
  "",
  "Events:",
  "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
  "- Between two other characters, name no event: describe it in \"edges\".",
  "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
  "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
  "- Use the ids exactly as written in the vocabulary. Nothing in it fits: use \"other\". Never stretch an id to fit.",
  "",
  "Scene:",
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
  "- present: everyone physically in the scene at the end of the new messages who acts, speaks or is addressed in them (the full list; [] when the user's character is alone). Everyone in the Previous state stays present unless the text shows them leaving. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.",
  "- place and weather: only when stated or changed.",
  "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.",
  "",
  "Knowledge:",
  "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.",
  "- learned: concrete new facts about the user's character that a character sees, hears or guesses (who, what), never a summary of the conversation and never one note for everyone; at most 4 per turn, the ones that matter; none when nothing is new. Skip anything already in their Notebook, even in other words.",
  "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
  "- names: when the user's name is said in a character's presence, set heardUserName true for them. Also set it true when the new messages clearly show the character already knows the user's character personally (serves them, lives or works with them, shares a past with them, addresses them as someone known). A stranger, or someone who only uses a title or form of address with no sign of knowing them, stays false: never guess. \"calls\" is how they address the user.",
  "- blindSpot: only for present characters named in this turn's events, never the user's character: one short line (up to 15 words) on what they do not know that matters here. It is for the user's eyes only.",
  "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.",
  "",
  "Threads:",
  "- Keep up to three open threads: unanswered questions or promises that drive the story.",
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null.",
  "",
  "Keep the whole reply compact: short values, no filler.",
].join("\n");

// The fifth sensor prompt (before the open thread limit came from the input).
const SENSOR_PROMPT_5 = [
  "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
  "",
  "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
  "",
  "Language: Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.",
  "",
  "Truth:",
  "- Use only what the New messages say or show. Never invent.",
  "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
  "- When the new text shows nothing for a key, leave the key out.",
  "",
  "Events:",
  "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
  "- Between two other characters, name no event: describe it in \"edges\".",
  "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
  "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
  "- Use the ids exactly as written in the vocabulary. Nothing in it fits: use \"other\". Never stretch an id to fit.",
  "",
  "Scene:",
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
  "- present: everyone physically in the scene at the end of the new messages who acts, speaks or is addressed in them (the full list; [] when the user's character is alone). Everyone in the Previous state stays present unless the text shows them leaving. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.",
  "- place and weather: only when stated or changed.",
  "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.",
  "",
  "Knowledge:",
  "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.",
  "- learned: concrete new facts about the user's character that a character sees, hears or guesses (who, what), never a summary of the conversation and never one note for everyone; at most 4 per turn, the ones that matter; none when nothing is new. Skip anything already in their Notebook, even in other words.",
  "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
  "- names: when the user's name is said in a character's presence, set heardUserName true for them. Also set it true when the new messages clearly show the character already knows the user's character personally (serves them, lives or works with them, shares a past with them, addresses them as someone known). A stranger, or someone who only uses a title or form of address with no sign of knowing them, stays false: never guess. \"calls\" is the exact form of address the character uses for the user now (name, nickname, pet name, title); report it when it changes.",
  "- blindSpot: only for present characters named in this turn's events, never the user's character: one short line (up to 15 words) on what they do not know that matters here. It is for the user's eyes only.",
  "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.",
  "",
  "Threads:",
  "- Keep up to three open threads: unanswered questions or promises that drive the story. A question, greeting or order with nothing at stake is not a thread.",
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null.",
  "",
  "Keep the whole reply compact: short values, no filler.",
].join("\n");

// The sixth sensor prompt (before the scene field and the note weight).
const SENSOR_PROMPT_6 = [
  "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
  "",
  "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
  "",
  "Language: Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.",
  "",
  "Truth:",
  "- Use only what the New messages say or show. Never invent.",
  "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
  "- When the new text shows nothing for a key, leave the key out.",
  "",
  "Events:",
  "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
  "- Between two other characters, name no event: describe it in \"edges\".",
  "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
  "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
  "- Use the ids exactly as written in the vocabulary. Nothing in it fits: use \"other\". Never stretch an id to fit.",
  "",
  "Scene:",
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
  "- present: everyone physically in the scene at the end of the new messages who acts, speaks or is addressed in them (the full list; [] when the user's character is alone). Everyone in the Previous state stays present unless the text shows them leaving. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.",
  "- place and weather: only when stated or changed.",
  "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.",
  "",
  "Knowledge:",
  "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.",
  "- learned: concrete new facts about the user's character that a character sees, hears or guesses (who, what), never a summary of the conversation and never one note for everyone; at most 4 per turn, the ones that matter; none when nothing is new. Skip anything already in their Notebook, even in other words.",
  "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
  "- names: when the user's name is said in a character's presence, set heardUserName true for them. Also set it true when the new messages clearly show the character already knows the user's character personally (serves them, lives or works with them, shares a past with them, addresses them as someone known). A stranger, or someone who only uses a title or form of address with no sign of knowing them, stays false: never guess. \"calls\" is the exact form of address the character uses for the user now (name, nickname, pet name, title); report it when it changes.",
  "- blindSpot: only for present characters named in this turn's events, never the user's character: one short line (up to 15 words) on what they do not know that matters here. It is for the user's eyes only.",
  "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.",
  "",
  "Threads:",
  "- Keep open threads, up to the open thread limit given in the input: unanswered questions or promises that drive the story. A question, greeting or order with nothing at stake is not a thread.",
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null.",
  "",
  "Keep the whole reply compact: short values, no filler.",
].join("\n");

// What a character said and is held to (#98): its own list in the report, never the user's character.
export const SAID_KINDS = ["vow", "promise", "threat", "confession", "secret", "order", "refusal", "lie"];
// the first wording, before it named what is NOT said and asked for a strength (#98, owner's check 2026-10-22: a self-introduction and an ordinary request were stored)
const SAID_RULE_13 =
  "- said: the strong statements a present character made in these messages and should be held to, the strongest only: a vow or promise, a threat, a confession or a revealed secret, an order, a refusal that matters, a lie they told (who: the speaker, one of those present and never the user's character; text: a short quote or a close paraphrase in the character's own words; kind: one of vow, promise, threat, confession, secret, order, refusal, lie). Set lie to true only when the text itself shows the statement is a lie. Ordinary dialogue is not said; none when nothing strong was said.";
const SAID_RULE =
  "- said: only a statement that binds the speaker or changes the story, and rarely more than one a turn: a vow or promise, a threat, a confession of something hidden or a revealed secret, an order that binds someone, a refusal that closes a door, a lie they told. NOT said, never report: a greeting or an introduction (\"I am the keeper of this glade\"), an ordinary request or question, a warning with no threat behind it, a description of habits, feelings or things, small talk, a joke, anything the Notebook already holds. Fields: who: the speaker, one of those present and never the user's character; text: a short quote or a close paraphrase in the character's own words; kind: one of vow, promise, threat, confession, secret, order, refusal, lie; strength: 1 to 3 (3 = the story will hinge on it, 2 = it matters, 1 = minor; report only 2 or 3). Set lie to true only when the text itself shows the statement is a lie. None when nothing strong was said, which is most turns.";

// How threads become quests (#117): a kind for each new one, and steps under a main one.
const QUEST_RULES = [
  "- Keep open threads, up to the open thread limits given in the input: unanswered questions or promises that drive the story. A question, greeting or order with nothing at stake is not a thread.",
  "- Give each new thread a kind: main (what the story is about now), side (an optional line the story could drop) or everyday (a small errand or chore of the moment, gone in a few turns). Kept threads keep their kind.",
  "- A concrete next step of a main thread is a new thread with parent set to that main thread's id. Only main threads have steps.",
];
// How quests close (#400): a quest carries a "done when", and every turn each open one is checked: done, failed, or
// dropped (its scene is over, nobody pursues it). The rules before said "silence is not resolution", and a quest settled
// in two turns stayed open for forty. Measured on three real chats with the turn director bench (#401, scripts/director-bench.ts,
// "QUESTS_V2"): more quests close on the turn the story settles them, at no extra cost. Code keeps the "done when" apart
// from the text (splitDone), so the Quests box shows the goal alone and the sensor reads both.
const QUEST_RULES_2 = [
  "- Keep open threads, up to the open thread limits given in the input: goals and unanswered questions with stakes that drive the story. A question, greeting or order with nothing at stake is not a thread.",
  QUEST_RULES[1],
  QUEST_RULES[2],
  '- Write a new thread\'s text as the goal, then " | done when: " and the condition that ends it, both short ("Mira gets the stolen key back | done when: the key is in her hands or it is destroyed").',
  "- Every turn, check every open thread against the new messages and resolve it when: its done-when happened (done); it can no longer happen (failed); or the story moved past it (dropped): the scene it belonged to is over, the people it needs left, or nobody pursues it any more. A thread tied to one scene ends with that scene.",
  "- When a limit is full, first resolve the threads that are done, failed or dropped; only then open a new one.",
  '- Give the id of every thread you close in "resolved". In "open", list kept threads with their id and new ones with id null. Never list a thread you resolve in the same report.',
];
// A demand on the user's character is no goal (#461): a character who presses the user's character for an answer, a
// confession or a proof was written down as a thread and as that character's goal, then shown back as "Wants: ..." and
// "the open threads are there to pull on", so the writer pressed again and the sensor saw it pursued again. Now such a
// demand closes (dropped) once the user's character has answered, refused or turned it aside, and a question nobody put
// is never opened.
const QUEST_RULES_3 = QUEST_RULES_2.flatMap((rule) =>
  rule.startsWith("- Every turn, check every open thread")
    ? [
        rule.replace("or nobody pursues it any more.", "nobody pursues it any more, or it is a demand on the user's character that they have answered, refused or turned aside once."),
        "- A character pressing the user's character for an answer, a confession or a proof is a thread only until the user's character has answered, refused or turned it aside once; then resolve it as dropped, never open it again and never write it as that character's goal. Open a question as a thread only when the new messages put it: never one that nobody asked.",
      ]
    : [rule],
);
// the Threads block of the twenty-first sensor prompt and every one since quests (#117), before the closing rules of #400
const THREADS_BLOCK_21 = [
  "Threads:",
  ...QUEST_RULES,
  "- Never drop one to make room for a new one. Silence is not resolution: a thread nobody mentioned stays open.",
  "- Resolve a thread only when the new text settles it. Give its id in \"resolved\".",
  "- In \"open\", list kept threads with their id and new ones with id null. Never list a thread you resolve in the same report.",
].join("\n");
// the wording before quests: one limit, no kinds
const THREADS_RULE_14 = "- Keep open threads, up to the open thread limit given in the input: unanswered questions or promises that drive the story. A question, greeting or order with nothing at stake is not a thread.";

// What the sensor does with clothes, hands and places (#185). It reports changes only; code keeps the lists, so the sensor
// never rewrites a garment it was not asked about (a colour drifted, "pink soft knit cardigan" became "a cardigan").
const OUTFIT_RULE =
  "- outfit and holding: the Previous state lists what each character wears (Wearing) and holds (Holding), and the things lying in the scene (Objects here), every one with an id (o3, o4 ...). Per character report { \"see\": [...], \"off\": [...] } under outfit (clothes, shoes, accessories) and under holding (things in the hands or carried). see: each garment or thing the new messages show this character wearing or holding now. For one that is listed, give its id as { \"id\": \"o3\" }, and add \"text\" only when the messages give more detail or a new state of it (torn, wet, dirty): that is the same item, not a new one. The text names the item as it is, in a few words (colour, fabric, cut, a lasting state such as torn or burnt), never what it touches, where it drags or what the character does in it: \"torn white silk gown\", not \"white silk gown dragging in wet grass gathering leaves\". A thing the character picks up from Objects here, or is handed by another character, is given by its id too. For one that is not listed anywhere, give { \"text\": \"...\" } with no id, the exact wording of the text (colour, fabric, cut). A worn thing has a slot, shown in brackets in the lists: give \"slot\" with a new one, and with a listed one only when it moves (a jacket tied round the waist is accessories). Slots: hair, makeup, marks (tattoo, scar, piercing), head, face (glasses, mask), outer, top, bottom, full (dress, robe, jumpsuit, armour: in place of top and bottom), underTop, underBottom, legwear, feet, hands, accessories; hair, makeup and marks only when the messages describe them. Code takes off what a new thing pushes out of its slot. \"state\": any of \"wet\", \"torn\", \"open\" (unbuttoned, unzipped) when the messages show it, [] when it no longer holds. Leave out what the messages do not mention. off: { \"id\": \"o3\", \"where\": \"...\" } for an item the text says was taken off, put down, dropped or lost. Give where only when the text says where it lies: the thing then lies there under the same id. Without where the item just leaves the character. Handing a thing to someone is off on the giver and see with its id on the receiver. When the Previous state says nothing is recorded yet, report everything the messages show on the character under see. When the messages show nothing, leave the key out.";
// The rule of the twenty-eighth sensor prompt (before worn things had slots and states, Block 2B).
const OUTFIT_RULE_28 =
  "- outfit and holding: the Previous state lists what each character wears (Wearing) and holds (Holding), and the things lying in the scene (Objects here), every one with an id (o3, o4 ...). Per character report { \"see\": [...], \"off\": [...] } under outfit (clothes, shoes, accessories) and under holding (things in the hands or carried). see: each garment or thing the new messages show this character wearing or holding now. For one that is listed, give its id as { \"id\": \"o3\" }, and add \"text\" only when the messages give more detail or a new state of it (torn, wet, dirty): that is the same item, not a new one. The text names the item as it is, in a few words (colour, fabric, cut, a lasting state such as torn or burnt), never what it touches, where it drags or what the character does in it: \"torn white silk gown\", not \"white silk gown dragging in wet grass gathering leaves\". A thing the character picks up from Objects here, or is handed by another character, is given by its id too. For one that is not listed anywhere, give { \"text\": \"...\" } with no id, the exact wording of the text (colour, fabric, cut). Leave out what the messages do not mention. off: { \"id\": \"o3\", \"where\": \"...\" } for an item the text says was taken off, put down, dropped or lost. Give where only when the text says where it lies: the thing then lies there under the same id. Without where the item just leaves the character. Handing a thing to someone is off on the giver and see with its id on the receiver. When the Previous state says nothing is recorded yet, report everything the messages show on the character under see. When the messages show nothing, leave the key out.";
const OUTFIT_RULE_18 =
  "- outfit and holding: the Previous state lists what each character wears (Wearing) and holds (Holding), every item with an id (i1, i2 ...). Per character report { \"see\": [...], \"off\": [...] } under outfit (clothes, shoes, accessories) and under holding (things in the hands or carried). see: each garment or thing the new messages show this character wearing or holding now. For one that is listed, give its id as { \"id\": \"i1\" }, and add \"text\" only when the messages give more detail or a new state of it (torn, wet, dirty): that is the same item, not a new one. For one that is not listed, give { \"text\": \"...\" } with no id, the exact wording of the text (colour, fabric, cut). Leave out what the messages do not mention. off: { \"id\": \"i1\", \"where\": \"...\" } for an item the text says was taken off, put down, dropped or lost, with where it lies when the text says. When the Previous state says nothing is recorded yet, report everything the messages show on the character under see. When the messages show nothing, leave the key out.";
const OUTFIT_RULE_17 =
  "- outfit and holding: the Previous state lists what each character wears (Wearing) and holds (Holding). Report only changes, each as { \"add\": [...], \"remove\": [...] }. add: a garment or thing the new messages first describe, or a character puts on or picks up. remove: one the text says is taken off, put down, dropped or lost; name it as the Previous state does. Give an added item once, with all its details (colour, fabric, cut) as the text states them. Never add what is already listed, never shorten it, never change a colour on a guess. When the text shows no change, leave the key out.";
const LAYOUT_RULE =
  "- at: where a present character is in the place, a few words (\"by the fireplace\", \"on the sofa\"), only when the new text places or moves them. userAt: the same for the user's character. objects: things lying in the scene that matter or that a character used, as { \"add\": [ { \"text\": \"...\", \"where\": \"...\" } ], \"move\": [ { \"id\": \"o9\", \"where\": \"...\" } ], \"remove\": [\"o9\"] }. add: a thing the text first shows lying in the scene. move: a listed object (Objects here) that now lies elsewhere. remove: the id of an object that is destroyed or gone from the scene. An object is a thing a hand can pick up or move: never what a character wears or holds, never a living creature, and never a liquid, a stain, smoke, light, a sound or a spell. A worn or held thing that is put down goes to off in outfit or holding, with where it lies; a thing picked up is see with its id there; code moves it between the character and the objects. A body or a fallen thing is an object too.";
// before an object was defined as a thing a hand can move (a puddle, a stain and a cocoon of mist were listed as objects)
const LAYOUT_RULE_19 =
  "- at: where a present character is in the place, a few words (\"by the fireplace\", \"on the sofa\"), only when the new text places or moves them. userAt: the same for the user's character. objects: things lying in the scene that matter or that a character used, as { \"add\": [ { \"text\": \"...\", \"where\": \"...\" } ], \"move\": [ { \"id\": \"o9\", \"where\": \"...\" } ], \"remove\": [\"o9\"] }. add: a thing the text first shows lying in the scene. move: a listed object (Objects here) that now lies elsewhere. remove: the id of an object that is destroyed or gone from the scene. Never list in objects what a character wears or holds, and never a living creature. A worn or held thing that is put down goes to off in outfit or holding, with where it lies; a thing picked up is see with its id there; code moves it between the character and the objects. A body or a fallen thing is an object too.";
const LAYOUT_RULE_18 =
  "- at: where a present character is in the place, a few words (\"by the fireplace\", \"on the sofa\"), only when the new text places or moves them. userAt: the same for the user's character. objects: things lying in the scene that matter or that a character used, as { \"add\": [ { \"item\": \"text\", \"where\": \"text\" } ], \"remove\": [\"item\"] }. Never list in objects what a character wears or holds, and never a living creature. A worn or held thing that is put down goes to off in outfit or holding, with where it lies; code puts it among the objects. A thing picked up leaves objects by itself. A body or a fallen thing is an object too.";
const LAYOUT_RULE_17 =
  "- at: where a present character is in the place, a few words (\"by the fireplace\", \"on the sofa\"), only when the new text places or moves them. userAt: the same for the user's character. objects: things in the scene that matter or that a character used, as { \"add\": [ { \"item\": \"text\", \"where\": \"text\" } ], \"remove\": [\"item\"] }. A worn or held thing that is put down goes to remove in outfit or holding and to objects add with where it lies (\"on the sofa\"); a thing picked up leaves objects. A body or a fallen thing is an object too.";

// The character journal (Dashboard; docs/DATA-FORMATS.md, "The character journal"): what a character thinks now, and how it sees the people it knows.
// The journal text is in the story's language, an exception to the Language rule of the sensor prompt; one constant to switch.
export const JOURNAL_LANGUAGE = "in the language the story is written in (an exception to the Language rule above)";
export const JOURNAL_THOUGHT_RULE =
  "- thought (inside chars): for each present character, one short line in first person, " + JOURNAL_LANGUAGE + ": what they think or feel right now about what just happened, in their own voice and true to who they are. Never repeat an earlier thought; write it from the new messages only. Leave it out when the new messages give them nothing to think about. Written from the character's own values, not from whether the user's character would like it: a grudge, a doubt or mixed feelings are fine.";
export const JOURNAL_PEOPLE_RULE =
  "- people: when the new messages change how a present character sees someone (another character, or the user's character), one short line in first person, " + JOURNAL_LANGUAGE + ", on how they see that person now, with the reason the text shows. Only a real change; most turns have none; at most 2 per turn. It replaces their earlier line about that person. Written from the character's own values, not from what the user's character would like.";

// What counts as an event (#394): only the user's character's deeds, and the kind of contact by what the text shows.
const EVENT_DEEDS_RULE =
  "- Events are only what the user's character does. When a character wrongs the user's character (cheats on them, lies to them, leaves them, betrays them), that is the character's deed: never report it as an event of the user's character, and the character's trust in the user must not fall for it. Show it in that character's mood, or use \"other\".";
// The other direction (#394, seen on real models 2026-11-28): an admitted affair was booked as "told_truth" and raised trust.
const EVENT_ADMITTED_RULE =
  "- The user's character's own wrongs do count: when a character learns of one here (the user's character admits it, or is caught), report that wrong with \"to\" that character (\"unfaithful\", \"caught_lying\", \"betrayed_secret\"). Admitting cheating, a lie or a betrayal is that wrong, never \"told_truth\".";
// Between two other characters (#574): what one did to the other, from a short fixed list; code turns it into feeling and rung (PAIR_EVENTS).
// The first wording of the rule (4.176.0), kept so that a stored copy of the prompt that carries it follows the new default (past default 27).
const PAIR_EVENTS_RULE_OLD =
  "- pairEvents: when the new messages show one of these between two characters who are not the user's character, one entry { from, to, event }, \"from\" being the one who acts: met (first real contact), helped, confided (shared a secret or a feeling), alliance, flirt, kiss (romantic only), favour_asked, distance (pulled away), quarrel, threat, betrayal, broke_up, reconciled. Most turns have none. Never a guess, never the user's character, nothing fits: leave it out.";
// One trigger line for each event, and a routing sentence (round 3 of the model sweep, Molfar.Vertep#575): with the real event vocabulary a model
// filed a rescue or a threat between two other characters in "events" and lost it for the pair; the sentence sends it to pairEvents.
export const PAIR_EVENTS_RULE =
  "- pairEvents: when the new messages show one of these between two characters who are not the user's character, one entry { from, to, event }, \"from\" being the one who acts. The events: met: they speak to each other for the first time, or are introduced; helped: one rescues, heals or gives real help to the other; confided: one tells the other a secret or a deep feeling; alliance: they agree to act together; flirt: romantic teasing or interest, no kiss; kiss: a romantic kiss only; favour_asked: one asks the other for help or a favour; distance: one pulls away or turns cold; quarrel: an open argument; threat: one threatens the other with harm; betrayal: one gives the other away, or breaks a promise or trust, to their harm; broke_up: a couple ends their romance; reconciled: after a fight they make peace. The ids of the Event vocabulary are only for what the user's character does and for scene events. A deed between two other characters (a rescue, a quarrel, a threat, a betrayal, a kiss) is never an entry in \"events\": it is one entry in pairEvents, with one of the ids above. Most turns have none. Never a guess, never the user's character, nothing fits: leave it out.";
const EDGES_RULE_OLD = "- edges: for two present characters who are not the user, a one-word role and a one-word warmth.";
const EDGES_RULE = "- edges: for two present characters who are not the user, a one-word role and a one-word warmth. ties: only when the story states how they are related (spouse, parent, child, sibling, relative, colleague, boss, subordinate, rival, crush, dating, partner, ex), never a guess.";
// What the scene is now (owner, 2026-12-23): 27 kinds in place of the eight directions. The World DM sizes its events by the kind;
// every other reader keeps the direction, which code derives from it (KIND_DIRECTION).
const SCENE_KIND_RULES = [
  "- kind: what this scene is for the people in it now, one word of this list:",
  "  home (ordinary life in a private place), meal (cooking or eating together), work (a job, a class, a duty being done), rest (sleep, a bath, doing nothing), care (tending someone ill, hurt or worn out);",
  "  first_meeting (they meet, or are still finding out who the other is), date (time set aside for two, romantic), walk (out together with no errand), slow_burn (closeness that grows unsaid: a look, a pause, a touch), heart_to_heart (a serious personal talk), explicit (a sexual scene);",
  "  company (friends or a group spending time), celebration (a party, a ceremony, a public event), quarrel (an argument between people who matter to each other), making_up (an apology, peace after a quarrel);",
  "  journey (on the way somewhere), adventure (exploring, a quest, a trial), hostile_place (on hostile or dangerous ground, no violence yet);",
  "  secret (hiding, scheming, politics), negotiation (a deal, bargaining, an official talk), investigation (a search, a mystery, an inquiry);",
  "  threat (someone threatens or corners someone), chase (pursuit or escape), combat (violence under way), disaster (an accident, a fire, a rescue);",
  "  aftermath (the first quiet after something large), transition (a time skip or a journey told in a line: \"three days later\").",
  "- Choose by what the people are doing and what it is about for them, not by the place alone and not by one line. Between two that fit, take the quieter one.",
  "- Keep the kind of the Previous state unless the new messages show a clear change: what they do together changes, people arrive or leave, the place changes, a fight, a search or a deal begins or ends, time skips. A change of mood or a single line is not a change. When in doubt, keep it.",
  "- When an explicit scene ends, is interrupted or moves to another place, give the kind it had before (the Previous state names it).",
];
const SCENE_DIRECTION_RULES_29 = [
  "- direction: what kind of scene this is now, one of domestic (a private, familiar place with one or two people), social (three or more people in a public or institutional place: an academy, a court, a tavern), intrigue (secret deals, politics, bargaining), investigation (a search, a mystery, an inquiry), travel (on the road, or on hostile or unknown ground), combat (violence under way), explicit (a sexual scene), transition (a time skip or a journey told in a line: \"three days later\").",
  "- Keep the direction of the Previous state unless the new messages show a clear change: a fight starts or ends, people arrive or leave, the place changes, a search or a deal begins, time skips. A change of mood or a single line is not a change. When in doubt, keep it.",
  "- When an explicit scene ends, is interrupted or moves to another place, give the direction it had before (the Previous state names it).",
];
const EVENT_CONTACT_RULE =
  "- Pick a contact event by what the text shows. A kiss on the forehead, cheek or hand, or a quick friendly one is \"tender_kiss\"; \"kiss\" is only a romantic kiss; a hug or being held is \"hug\". Never use a romantic or sexual event for tender or friendly contact.";

// How the sensor reports story time (the Scene block). time is where the clock stands at the END of the new messages and code does
// not add minutes on top of it; a duration the text states is the number of minutes; a day only when the text jumps over days.
const CLOCK_RULES = [
  "- minutes: story time that passed in the new messages. When the text says how long, in any language (\"half an hour later\", \"a night passed\"), that is the number. Otherwise estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time: what the clock shows at the end of the new messages, only when the text names or clearly implies it (\"at 9:30\", \"the next morning\", \"at noon\", \"evening\"): HH:MM, or a part of the day. Never copy the time of the Previous state and never guess one. When you give time, code takes it as it is and adds no minutes to it.",
  "- day: the day number at the end of the new messages, only when the text jumps over days (\"the next day\", \"three days later\", \"day 5\"). Passing midnight is not a jump: code counts it from the clock. Sleeping through a night is not a new day unless the text says so.",
];
// The Scene lines of the sensor prompt before the clock rules above (a stored copy of that prompt follows the current default).
const CLOCK_RULES_22 = [
  "- minutes: story time that passed in the new messages. Estimate it from what happens: a few lines of talk 2-5, a meal 20-40, a walk across a castle 10-20, a night's sleep 480. 0 only when nothing happens (for example a continuation of the same moment).",
  "- time and day: only when the text states them (\"evening\", \"19:40\", \"day 3\").",
];

// #700: a sleeper stays in the scene, and a condition stands until the text ends it
const ASLEEP_RULE = "Someone who falls asleep or loses consciousness here is still present, with the condition \"asleep\" or \"unconscious\": they learn nothing until they wake. ";
const CONDITION_RULE = "condition is the state of the body (a wound, an illness, drunk, asleep); it stands until you report another one, and \"none\" when it is over. ";
export const DEFAULT_PROMPTS = {
  sensor: [
    "You are the scene sensor of an ongoing roleplay story. Read the New messages and the Previous state, and report what happened in the new messages. Code turns your report into numbers. You never give numbers for relationships. The only number you give is \"minutes\".",
    "",
    "Reply with one JSON object in the shape under \"Output shape\". Name events only from \"Event vocabulary\". No prose, no code fences. Write every letter as itself, never as a \\u escape.",
    "",
    "Language: Write every text value in English, whatever language the story is written in. Keep every name exactly as the story spells it, in its own script: never translate or transliterate a name. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given.",
    "",
    "Truth:",
    "- Use only what the New messages say or show. Never invent.",
    "- The Previous state is background. Never report an event, fact or mood from it unless the New messages show it again.",
    "- When the new text shows nothing for a key, leave the key out.",
    "",
    "Events:",
    "- One entry for each thing the user's character did toward a character (\"from\": \"user\"), and for scene events that touch a character (danger, novelty; \"from\" left out). Most turns have 0 to 3.",
    "- Between two other characters, name no event in \"events\": describe how they stand in \"edges\".",
    PAIR_EVENTS_RULE,
    EVENT_DEEDS_RULE,
    EVENT_ADMITTED_RULE,
    EVENT_CONTACT_RULE,
    "- \"to\" is a character name. \"quote\" is a short line from the text (under 15 words).",
    "- weight. routine: ordinary for this scene. significant: those involved will still remember it tomorrow. pivotal: it changes how they stand to each other for good (a life saved, a vow, a betrayal).",
    "- Use the ids exactly as written in the vocabulary. Nothing in it fits: use \"other\". Never stretch an id to fit.",
    "",
    "Scene:",
    ...CLOCK_RULES,
    "- present: everyone in the scene at the end of the new messages who acts, speaks or is addressed in them, in person or in touch with the user's character from elsewhere (text messages, a call, a letter); the full list of the other characters, never the user's character itself, [] when the user's character is alone. Everyone in the Previous state stays present unless the text shows them leaving or the talk ending, or the scene shutting them out: someone left behind or outside while the others go on (the doors close on them, the car drives off, a door is shut in their face) is out of the scene until they act or speak with the others again, even if they shout or are heard from outside. " + ASLEEP_RULE + "A narrator who only tells the story is not a person in the scene. struck: anyone who left, was shut out or left behind, ended the call or chat, or is otherwise out of it.",
    "- place and weather: only when stated or changed.",
    "- scene: new is true when this turn starts a new scene: a fight starts or ends, a conversation ends and someone leaves, the story moves to a new place, or time skips ahead. Otherwise false. label: 2 to 5 words in English naming the new scene; only when new is true.",
    "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows. " + CONDITION_RULE + "contact, for every present character every turn: \"in person\", or how they reach the user's character from elsewhere: \"text\", \"call\", \"video\" or \"letter\".",
    JOURNAL_THOUGHT_RULE,
    OUTFIT_RULE,
    LAYOUT_RULE,
    "",
    "Direction:",
    ...SCENE_KIND_RULES,
    "",
    "Knowledge:",
    "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck. Someone in touch from elsewhere sees nothing of the user's character: they learn only what is said or sent to them (\"heard\").",
    "- learned: concrete new facts about the user's character that a character sees, hears or guesses (who: the character who learned it, one of those present and never the user's character; what: the fact), never a summary of the conversation and never one note for everyone; at most 4 per turn, the ones that matter; none when nothing is new. Skip anything already in their Notebook, even in other words. weight of a note: everyday (small, may fade), important (still matters in a week of story time), key (changes who the user's character is to them for good: a name, a secret, a debt, a wound).",
    SAID_RULE,
    "- told: when one character repeats a notebook entry to another, give from, to and the entry id. retire: ids of notebook entries the new text disproves.",
    JOURNAL_PEOPLE_RULE,
    "- names: when the user's name is said in a character's presence, set heardUserName true for them. Also set it true when the new messages clearly show the character already knows the user's character personally (serves them, lives or works with them, shares a past with them, addresses them as someone known). A stranger, or someone who only uses a title or form of address with no sign of knowing them, stays false: never guess. \"calls\" is the exact form of address the character uses for the user now (name, nickname, pet name, title); report it when it changes.",
    "- blindSpot: only for present characters named in this turn's events, never the user's character: one short line (up to 15 words) on what they do not know that matters here. It is for the user's eyes only.",
    EDGES_RULE,
    "",
    "Threads:",
    ...QUEST_RULES_3,
    "",
    "Keep the whole reply compact: short values, no filler.",
  ].join("\n"),
  // rates the main characters of a card; the event list, the stat names and the output shape are appended in code
  soul: [
    "You read a roleplay card and its lorebook and rate its main characters for a relationship tracker.",
    "Rate only recurring characters the sources describe as people with a name and a personality of their own: the card's own character, and for a narrator card the main named characters its story is about. Skip the narrator itself, the user's character (the player, \"you\", {{user}}), and minor figures: unnamed or one-scene people such as guards, servants, merchants and passers-by. At most six characters; fewer is fine; none when no one fits.",
    "Judge from what the sources say, not from stereotypes. When the sources say nothing about a quality, use 50 (no lean) for a trait or a spectrum.",
    "- class: how the character relates to the user at the start: romantic (a love interest), ally, neutral or hostile.",
    "- start: how the character feels about the user when the story begins, as the card and its first message set it up (a sworn advisor or an old friend already trusts and respects the user; a rival or a captor distrusts them; a stranger stays near 0). Numbers from -20 to 20; leave a stat out only when the sources give it no lean.",
    "- familiarity: how well the character knows the user when the story begins, 0 to 100 (0 strangers, about 25 met a few times, about 50 know each other well, 80 or more years of close life together such as spouses, siblings or lifelong friends). Only what the character has lived through with the user counts: years together, shared history, a long acquaintance. Hearsay, a reputation, admiration from afar, plans for the future or feelings alone do not make the character know the user; a long separation leaves what they knew before but nothing newer. Use the profile's relationships, the background and the lore that bear on the two as evidence. Leave familiarity out when the sources say nothing about how well they know each other (unknown); never replace a known history with a guess.",
    "- traits, 0 to 100: dominance, confidence, shyness, patience, curiosity.",
    "- spectra, 0 to 100 (0 = the first word, 100 = the second): introvert_extrovert, cautious_reckless, reserved_emotional, lawful_rebellious, suspicious_trusting, pessimist_optimist.",
    "- triggers: up to four things that hurt this character more than most people; values: up to four things they prize. Each names one event id from the list below, the stat it hits, and x = 1.5 (strong) or 2 (very strong); cue is a few words.",
    "- coping: one short line on how they behave under strain.",
    "- pronouns: she, he or they. aliases: other spellings of the name the sources use.",
    "- cardType: what the card is: single (one character), narrator (a narrator or game master voicing several characters), group (a fixed ensemble), assistant (an AI assistant, not a story character) or other. Always give cardType.",
    "- Names: the message lists the names already seen in this card's chats with counts. Key each soul by the spelling those chats use; put other spellings of the same character (another script, a transliteration, a nickname) in aliases. When the message lists souls this card already has, do what the message says about them; a name that is the same character in another spelling is not a new character. Put every seen name that gets no soul (a minor figure, the narrator, the user) in minor. A name seen only once and not described in the card or lorebook is minor.",
    "Write cue, coping and note in the language of the story; ids, keys and class words stay English. Write letters as they are, never as \\u escapes.",
  ].join("\n"),
  // the "Story, move" note added to the end of one reply request; {threads} is filled in code (see nudgeText)
  // what happens grows out of the scene: with nothing to stand on, a model invented a messenger out of nowhere
  nudge:
    "[For this reply only: do not just react to the last message. Let the world or another character act on their own and make something concrete happen that moves the story forward{threads}. Build it from what is already present or under way: a character's intent, a danger, promise or plan already set up, the place itself. Bring in nothing from nowhere. Stay in character and in the scene, and keep to what each character can know; never mention this note.]",
  // "Story, move" with a twist (#117): something that belongs to none of the open quests, still grown from what is present
  nudgeTwist:
    "[For this reply only: do not just react to the last message. Let something happen that belongs to none of the open threads: a development the world itself produces, out of the place, a character's habit or goal, or a loose end already set up. Make it concrete and let it change the situation, so the story goes somewhere new. Bring in nothing from nowhere. Stay in character and in the scene, and keep to what each character can know; never mention this note.]",
  // fast mode: what the story model is told about the state tag; the sensor's rules, the event list, the output shape and
  // the previous state are added in code (see fastInstructions)
  fast:
    "Dashboard note: never mention it in the story. After your reply, end the message with the story state of this turn: on its own last line write <vertep_state>, then one JSON object, then </vertep_state>. Write nothing after the closing tag. The tag is cut out before anyone reads the reply. The JSON reports what happened in this turn, that is the user's last message and your reply, in the shape under \"Output shape\" and by the rules below; where the rules say \"the new messages\", they mean those two. Name events only from \"Event vocabulary\". Write every text value in English, whatever language the story is written in. Keep ids, keys and enum values exactly as given, and every name exactly as the story spells it, in its own script. The story itself stays in its own language: only the JSON is in English. Write letters as they are, never as \\u escapes. No code fences. Keep the JSON compact: short values, no filler.",
};
// The twentieth sensor prompt (before the deeds rule and the contact rule: events by whose deed they are, kinds of kiss).
// The twenty-first sensor prompt (before quests got a "done when" and closed when done, failed or dropped, #400).
// The twenty-second sensor prompt (before the clock rules: a duration the text states, time as the end of the messages, a day only for a jump; Molfar.Vertep#406).
// The twenty-fifth sensor prompt (before the user's character's admitted or discovered wrongs were named, Molfar.Vertep#394).
// The twenty-sixth sensor prompt (before events between two other characters were asked for, and ties on an edge; Molfar.Vertep#574).
// The twenty-seventh sensor prompt (before each pair event had a trigger line and the rule said where a deed between two other characters goes, Molfar.Vertep#575).
// The twenty-eighth sensor prompt (before worn things had slots and states, Block 2B).
// The twenty-ninth sensor prompt (before the scene had one of 27 kinds in place of the eight directions).
// The thirtieth sensor prompt (before Molfar.Vertep#700).
const SENSOR_PROMPT_30 = DEFAULT_PROMPTS.sensor.replace(ASLEEP_RULE, "").replace(CONDITION_RULE, "").replace("was shut out or left behind, ended the call", "was shut out or left behind, fell asleep, ended the call");
const SENSOR_PROMPT_29 = SENSOR_PROMPT_30.replace(SCENE_KIND_RULES.join("\n"), SCENE_DIRECTION_RULES_29.join("\n"));
const SENSOR_PROMPT_28 = SENSOR_PROMPT_29.replace(OUTFIT_RULE, OUTFIT_RULE_28);
const SENSOR_PROMPT_27 = SENSOR_PROMPT_28.replace(PAIR_EVENTS_RULE, PAIR_EVENTS_RULE_OLD);
const SENSOR_PROMPT_26 = SENSOR_PROMPT_27
  .replace(PAIR_EVENTS_RULE_OLD + "\n", "")
  .replace('- Between two other characters, name no event in "events": describe how they stand in "edges".', '- Between two other characters, name no event: describe it in "edges".')
  .replace(EDGES_RULE, EDGES_RULE_OLD);
const SENSOR_PROMPT_25 = SENSOR_PROMPT_26.replace(EVENT_ADMITTED_RULE + "\n", "");
// The twenty-fourth sensor prompt (before someone shut out or left behind while the others went on counted as out of the scene, Molfar.Vertep#499).
const SENSOR_PROMPT_24 = SENSOR_PROMPT_25.replace(
  "present unless the text shows them leaving or the talk ending, or the scene shutting them out: someone left behind or outside while the others go on (the doors close on them, the car drives off, a door is shut in their face) is out of the scene until they act or speak with the others again, even if they shout or are heard from outside. A narrator who only tells the story is not a person in the scene. struck: anyone who left, was shut out or left behind, fell asleep,",
  "present unless the text shows them leaving or the talk ending. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep,",
);
// The twenty-third sensor prompt (before a demand on the user's character closed once answered, refused or turned aside, #461).
const SENSOR_PROMPT_23 = SENSOR_PROMPT_24.replace(["Threads:", ...QUEST_RULES_3].join("\n"), ["Threads:", ...QUEST_RULES_2].join("\n"));
const SENSOR_PROMPT_22 = SENSOR_PROMPT_23.replace(CLOCK_RULES.join("\n"), CLOCK_RULES_22.join("\n"));
const SENSOR_PROMPT_21 = SENSOR_PROMPT_22.replace(["Threads:", ...QUEST_RULES_2].join("\n"), THREADS_BLOCK_21);
const SENSOR_PROMPT_20 = SENSOR_PROMPT_21.replace(EVENT_DEEDS_RULE + "\n" + EVENT_CONTACT_RULE + "\n", "");
// The nineteenth sensor prompt (before an object was defined as a thing a hand can pick up or move).
const SENSOR_PROMPT_19 = SENSOR_PROMPT_20.replace(LAYOUT_RULE, LAYOUT_RULE_19);
// The eighteenth sensor prompt (before things got registry ids that follow them between hands and the floor: i1 per character, objects as words).
const SENSOR_PROMPT_18 = SENSOR_PROMPT_19.replace(OUTFIT_RULE_28, OUTFIT_RULE_18).replace(LAYOUT_RULE_19, LAYOUT_RULE_18);
// The sixteenth sensor prompt (before the character journal: a thought per present character and the people lines, Dashboard).
// The seventeenth sensor prompt (before outfit and holding became a ledger of items with ids, #236).
const SENSOR_PROMPT_17 = SENSOR_PROMPT_18.replace(OUTFIT_RULE_18, OUTFIT_RULE_17).replace(LAYOUT_RULE_18, LAYOUT_RULE_17);
const SENSOR_PROMPT_16 = SENSOR_PROMPT_17.replace(JOURNAL_THOUGHT_RULE + "\n", "").replace(JOURNAL_PEOPLE_RULE + "\n", "");
// The fifteenth sensor prompt (before the outfit and layout rules: clothes were rewritten from whatever the new text mentioned, #185).
const SENSOR_PROMPT_15 = SENSOR_PROMPT_16.replace(OUTFIT_RULE_17 + "\n" + LAYOUT_RULE_17 + "\n", "");
// The fourteenth sensor prompt (before threads became quests with kinds and steps, #117).
const SENSOR_PROMPT_14 = SENSOR_PROMPT_15.replace(QUEST_RULES.join("\n"), THREADS_RULE_14);
// The thirteenth sensor prompt (before the `said` rule named what is not said and asked for a strength, #98).
const SENSOR_PROMPT_13 = SENSOR_PROMPT_14.replace(SAID_RULE, SAID_RULE_13);
// The twelfth sensor prompt (before the `said` list of what a character said, #98).
const SENSOR_PROMPT_12 = SENSOR_PROMPT_14.replace(SAID_RULE + "\n", "");
// The eleventh sensor prompt (before it said that `who` of a learned fact is a present character and never the user's, and that present never lists the user, #97).
const SENSOR_PROMPT_11 = SENSOR_PROMPT_12
  .replace("the full list of the other characters, never the user's character itself, [] when the user's character is alone.", "the full list, [] when the user's character is alone.")
  .replace("(who: the character who learned it, one of those present and never the user's character; what: the fact)", "(who, what)");
// The tenth sensor prompt (before it told the sensor not to list a thread it resolves, #81).
const SENSOR_PROMPT_10 = SENSOR_PROMPT_11.replace(" Never list a thread you resolve in the same report.", "");
// The ninth sensor prompt (before the scene direction, for the World DM, #52).
const SENSOR_PROMPT_9 = SENSOR_PROMPT_10.replace(/\n\nDirection:\n[\s\S]*?(?=\n\nKnowledge:)/, "");
// The eighth sensor prompt (before a character in touch by text, call or letter counted as present, #16).
const SENSOR_PROMPT_8 = SENSOR_PROMPT_9
  .replace("- present: everyone in the scene at the end of the new messages who acts, speaks or is addressed in them, in person or in touch with the user's character from elsewhere (text messages, a call, a letter); the full list, [] when the user's character is alone. Everyone in the Previous state stays present unless the text shows them leaving or the talk ending. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep, ended the call or chat, or is otherwise out of it.", "- present: everyone physically in the scene at the end of the new messages who acts, speaks or is addressed in them (the full list; [] when the user's character is alone). Everyone in the Previous state stays present unless the text shows them leaving. A narrator who only tells the story is not a person in the scene. struck: anyone who left, fell asleep or is otherwise out of it.")
  .replace("- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows. contact, for every present character every turn: \"in person\", or how they reach the user's character from elsewhere: \"text\", \"call\", \"video\" or \"letter\".", "- chars: for each present character, mood, condition, outfit, holding, goal, leads (who drives the scene right now: a name or \"user\"), only what the text shows.")
  .replace("- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck. Someone in touch from elsewhere sees nothing of the user's character: they learn only what is said or sent to them (\"heard\").", "- A character learns only what happened while they were present (\"saw\"), what they were told (\"heard\", \"from\" is the teller), or what they guess (\"guess\"). Never give knowledge to someone absent, asleep or struck.");
// The defaults before every text value went English (2026-10-07): the story's language.
const SENSOR_PROMPT_7 = SENSOR_PROMPT_8
  .replace("Write every text value in English, whatever language the story is written in. Keep every name exactly as the story spells it, in its own script: never translate or transliterate a name. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given.", "Write every text value in the language the story is written in. Keep ids, keys and enum values (\"saw\", \"heard\", \"guess\", \"routine\", \"significant\", \"pivotal\", \"user\") exactly as given. Keep every name as the story spells it.")
  .replace("label: 2 to 5 words in English naming the new scene; only when new is true.", "label: 2 to 5 words naming the new scene, in the language of the story; only when new is true.");
// The fast note before it said the story keeps its own language (2026-10-12): a small model wrote the story in English too.
const FAST_PROMPT_2 = DEFAULT_PROMPTS.fast.replace(" The story itself stays in its own language: only the JSON is in English.", "");
const FAST_PROMPT_1 = FAST_PROMPT_2.replace("Write every text value in English, whatever language the story is written in. Keep ids, keys and enum values exactly as given, and every name exactly as the story spells it, in its own script.", "Write every text value in the language the story is written in. Keep ids, keys and enum values exactly as given, and every name as the story spells it.");
// The sensor prompt in blocks the user can edit one by one: the default is cut at its headings
// (blank-line paragraphs), and the blocks joined with a blank line give the default back exactly.
export const SENSOR_PARTS = [
  { key: "role", title: "Role and reply format" },
  { key: "language", title: "Language" },
  { key: "truth", title: "Truth" },
  { key: "events", title: "Events" },
  { key: "scene", title: "Scene" },
  { key: "direction", title: "Scene kind" },
  { key: "knowledge", title: "Knowledge" },
  { key: "threads", title: "Threads" },
  { key: "style", title: "Reply size" },
];
const SENSOR_HEADINGS = { "Language:": "language", "Truth:": "truth", "Events:": "events", "Scene:": "scene", "Direction:": "direction", "Knowledge:": "knowledge", "Threads:": "threads" };
function splitSensor(text) {
  const parts = {};
  let key = "role";
  for (const para of text.split("\n\n")) {
    const first = para.split("\n")[0];
    const head = Object.keys(SENSOR_HEADINGS).map((h) => (first.startsWith(h) ? SENSOR_HEADINGS[h] : null)).find(Boolean);
    if (head) key = head;
    else if (key === "threads" && parts.threads !== undefined) key = "style";
    parts[key] = parts[key] === undefined ? para : parts[key] + "\n\n" + para;
  }
  return parts;
}
export const DEFAULT_SENSOR_PARTS = splitSensor(DEFAULT_PROMPTS.sensor);
/** The sensor prompt from the user's changed parts (or the defaults). */
const sensorFromParts = (stored) =>
  SENSOR_PARTS.map((part) => (isObj(stored) && typeof stored[part.key] === "string" && stored[part.key].trim() ? stored[part.key] : DEFAULT_SENSOR_PARTS[part.key])).join("\n\n");

// Earlier defaults, so a stored copy of one follows the current default.
// "Story, move" before 4.26.1: no anchor in the scene
const NUDGE_PROMPT_1 =
  "[For this reply only: do not just react to the last message. Let the world or another character act on their own and make something concrete happen that moves the story forward{threads}. Stay in character and in the scene; never mention this note.]";
export const PAST_DEFAULT_PROMPTS = { sensor: [SENSOR_PROMPT_1, SENSOR_PROMPT_2, SENSOR_PROMPT_3, SENSOR_PROMPT_4, SENSOR_PROMPT_5, SENSOR_PROMPT_6, SENSOR_PROMPT_7, SENSOR_PROMPT_8, SENSOR_PROMPT_9, SENSOR_PROMPT_10, SENSOR_PROMPT_11, SENSOR_PROMPT_12, SENSOR_PROMPT_13, SENSOR_PROMPT_14, SENSOR_PROMPT_15, SENSOR_PROMPT_16, SENSOR_PROMPT_17, SENSOR_PROMPT_18, SENSOR_PROMPT_19, SENSOR_PROMPT_20, SENSOR_PROMPT_21, SENSOR_PROMPT_22, SENSOR_PROMPT_23, SENSOR_PROMPT_24, SENSOR_PROMPT_25, SENSOR_PROMPT_26, SENSOR_PROMPT_27, SENSOR_PROMPT_28, SENSOR_PROMPT_29, SENSOR_PROMPT_30], soul: [SOUL_PROMPT_1, SOUL_PROMPT_2, SOUL_PROMPT_3, SOUL_PROMPT_4], nudge: [NUDGE_PROMPT_1], nudgeTwist: [], fast: [FAST_PROMPT_1, FAST_PROMPT_2] };
const PROMPT_KEYS = Object.keys(DEFAULT_PROMPTS);

// the journal's two fields in the output shape: a thought in each chars entry, and the people lines (one list, top level)
const SHAPE_THOUGHT = ", \"thought\": \"text\"";
const SHAPE_PEOPLE = "  \"people\": [ { \"who\": \"name\", \"about\": \"name or user\", \"text\": \"text\" } ],";
export const OUTPUT_SHAPE = [
  "{ \"present\": [\"name\"], \"struck\": [\"name\"],",
  "  \"minutes\": 0, \"time\": \"HH:MM or dawn|morning|late morning|day|evening|night\", \"day\": 1, \"date\": \"YYYY-MM-DD\",",
  "  \"place\": \"text\", \"weather\": \"text\",",
  "  \"scene\": { \"new\": false, \"label\": \"2-5 words\", \"kind\": \"one word of the kinds list\" },",
  "  \"events\": [ { \"id\": \"event id\", \"weight\": \"routine|significant|pivotal\", \"from\": \"name or user\", \"to\": \"name or user\", \"quote\": \"text\" } ],",
  "  \"chars\": { \"name\": { \"mood\": \"text\", \"condition\": \"text\", \"outfit\": { \"see\": [ { \"id\": \"o1\" }, { \"text\": \"new item\", \"slot\": \"top\", \"state\": [] } ], \"off\": [ { \"id\": \"o2\", \"where\": \"text\" } ] }, \"holding\": { \"see\": [ { \"id\": \"o4\" }, { \"text\": \"item\" } ], \"off\": [ { \"id\": \"o3\" } ] }, \"at\": \"text\", \"goal\": \"text\", \"leads\": \"name or user\", \"contact\": \"in person|text|call|video|letter\"" + SHAPE_THOUGHT + " } },",
  "  \"userAt\": \"text\", \"userGone\": \"text\", \"objects\": { \"add\": [ { \"text\": \"text\", \"where\": \"text\" } ], \"move\": [ { \"id\": \"o9\", \"where\": \"text\" } ], \"remove\": [\"o9\"] },",
  "  \"learned\": [ { \"who\": \"name\", \"text\": \"text\", \"how\": \"saw|heard|guess\", \"from\": \"name or null\", \"weight\": \"everyday|important|key\" } ],",
  "  \"said\": [ { \"who\": \"name\", \"text\": \"quote\", \"kind\": \"vow|promise|threat|confession|secret|order|refusal|lie\", \"strength\": 2, \"lie\": false } ],",
  "  \"told\": [ { \"from\": \"name\", \"to\": \"name\", \"note\": \"entry id\" } ],",
  "  \"retire\": [\"entry id\"],",
  "  \"names\": [ { \"who\": \"name\", \"heardUserName\": true, \"calls\": \"text\" } ],",
  "  \"threads\": { \"open\": [ { \"id\": \"t1 or null\", \"text\": \"...\", \"kind\": \"main|side|everyday\", \"parent\": \"main thread id, only for a step\" } ], \"resolved\": [\"thread id\"] },",
  SHAPE_PEOPLE,
  "  \"blindSpot\": { \"name\": \"text\" },",
  "  \"edges\": [ { \"from\": \"name\", \"to\": \"name\", \"role\": \"word\", \"warmth\": \"word\", \"ties\": [\"type\"] } ],",
  "  \"pairEvents\": [ { \"from\": \"name\", \"to\": \"name\", \"event\": \"id\" } ] }",
].join("\n");
// the same shape with the journal left out: what a sensor is asked when the journal is off (one source: derived from OUTPUT_SHAPE)
export const OUTPUT_SHAPE_NO_JOURNAL = OUTPUT_SHAPE.replace(SHAPE_THOUGHT, "").replace(SHAPE_PEOPLE + "\n", "");

// ---------- tiny utils ----------
const readJson = (fsx, path, dflt) => {
  try {
    return JSON.parse(fsx.read(path));
  } catch {
    return dflt;
  }
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === "string" ? v.trim() : "");
/** The app's one model for background helpers (settings.json `ui.helperModel`, Molfar.Vertep#570), '' when not set.
 *  A helper's own field comes before it; once it is set, no helper borrows another one's model any more. */
const helperModelOf = (fsx) => {
  const s = readJson(fsx, "settings.json", null);
  const m = isObj(s) && isObj(s.ui) && typeof s.ui.helperModel === "string" ? s.ui.helperModel.trim() : "";
  return /^\S{1,200}$/.test(m) ? m : "";
};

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
// ==== BEGIN GENERATED: src/lib/pair-ties.js (bun scripts/sync-pair-ties.ts) ====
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
const PAIR_RUNGS = ["stranger", "slight", "acquaintance", "penfriend", "friend", "close", "confidant"];

/**
 * What one person is to the other. `inverse`: what the other side is called when it is mirrored (family, work and
 * rivalry are two-sided); `romance`: one way, not mirrored; `other` carries a label of its own.
 */
const PAIR_TIE_TYPES = {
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

const PAIR_TIES_MAX = 4;
const PAIR_TIE_LABEL_CHARS = 40;

const pairHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** One line, trimmed and cut: a label comes from a model or from a hand and must not carry line breaks. */
function pairOneLine(s, max) {
  const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  return t.length > max ? t.slice(0, max).trim() : t;
}

/** Is this tie type a romantic one (one way, not mirrored). */
const pairIsRomance = (type) => pairHas(PAIR_TIE_TYPES, type) && PAIR_TIE_TYPES[type].romance === true;

/** A tie list as it may be stored: known types, `other` with a label, no repeats, at most PAIR_TIES_MAX. */
function pairCleanTies(raw) {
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
const pairMirrorTies = (mine) =>
  pairCleanTies(mine)
    .filter((t) => PAIR_TIE_TYPES[t.type].inverse)
    .map((t) => ({ type: PAIR_TIE_TYPES[t.type].inverse }));

/**
 * The ties of the opposite side after `mine` (this side's ties) was mirrored onto it. The opposite side keeps its own ties in its own
 * order; a two-sided tie that `mine` no longer asks for goes; a mirrored tie it did not have is added at the end. Nothing is reshuffled.
 */
function pairMirrorOnto(current, mine) {
  const want = pairMirrorTies(mine);
  const keep = pairCleanTies(current).filter((t) => !PAIR_TIE_TYPES[t.type].inverse || want.some((w) => w.type === t.type));
  return pairCleanTies([...keep, ...want.filter((w) => !keep.some((t) => t.type === w.type))]);
}

/** A rung as an index, or -1 when it is not one of PAIR_RUNGS. Accepts the name or the index. */
function pairRungIndex(v) {
  if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < PAIR_RUNGS.length) return v;
  const i = PAIR_RUNGS.indexOf(v);
  return i;
}

/** The feeling a pair needs for the rung at this index. First guesses, like the stages of the user's bond: #546 asks for a long chat to calibrate them. */
const PAIR_RUNG_FEEL = [0, 1, 10, 20, 35, 55, 75];

/** A feeling at or under this holds the pair under "acquaintance" (the same cap as Social's quarrel). */
const PAIR_COLD_FEEL = -10;

/** The words a card offers for how one person feels about another, and the number each one stands for. A hand-written number is kept as it is. */
const PAIR_FEELS = [
  { id: "cold", feel: -40 },
  { id: "cool", feel: -15 },
  { id: "neutral", feel: 0 },
  { id: "warm", feel: 25 },
  { id: "close", feel: 50 },
];

/** The word nearest to a feeling number, or "" when it is not a number. */
function pairFeelWord(feel) {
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
function pairStartState(rungIn, feelIn) {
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
// ==== END GENERATED: pair-ties ====
const num = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));
const unique = (list) => list.filter((x, i) => list.indexOf(x) === i);
/** The array at bag[key], created in place when missing. */
const listIn = (bag, key) => {
  if (!Array.isArray(bag[key])) bag[key] = [];
  return bag[key];
};
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const fmt = (n) => String(Math.round(n * 100) / 100);
const signed = (n) => (n > 0 ? "+" : "") + fmt(n);
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const isUser = (s) => String(s).trim().toLowerCase() === "user";
const cut = (s, n) => String(s).slice(0, n);
/** What the sensor wrote and could not keep, as a row for the Memory view (#184 P6): why, who it was for, the text. At most 8 a report. */
function noteKept(ctx, why, who, text) {
  const rows = ctx.keptRows || (ctx.keptRows = []);
  if (rows.length < 8) rows.push({ why, who: cut(str(who), 60), text: cut(str(text), 140) });
}

/** Pulse and hostility keep their minimum step. Dispositions accumulate fractions instead. */
export function roundStep(sum) {
  const s = round6(sum);
  const t = Math.trunc(s);
  return t === 0 && s !== 0 ? (s > 0 ? 1 : -1) : t;
}

// ---------- the vocabulary: defaults plus the user's file ----------
const VOCAB_FAMILY = /^[a-z][a-z0-9_]{0,31}$/;
const VOCAB_ID = /^[a-z][a-z0-9_]{0,47}$/;

function readDeltas(raw) {
  if (!isObj(raw)) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!DELTA_KEYS.includes(k)) return null;
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    if (v !== 0) out[k] = v;
  }
  return out;
}

/** The closeness level of a row (#394): 0 to 3, or null for "none"; anything else is undefined (not said, so a default row keeps its own). */
const readLevel = (v) => (v === null ? null : Number.isInteger(v) && v >= 0 && v <= 3 ? v : undefined);

/** A valid user row as { id, family, meaning, deltas, level? }, else null. */
function readRow(e) {
  if (!isObj(e) || !VOCAB_ID.test(String(e.id)) || typeof e.family !== "string" || !VOCAB_FAMILY.test(e.family)) return null;
  const deltas = readDeltas(e.deltas === undefined ? {} : e.deltas);
  if (!deltas) return null;
  const level = readLevel(e.level);
  return { id: e.id, family: e.family, meaning: cut(str(e.meaning), 200), deltas, ...(level !== undefined ? { level } : {}) };
}

// `other` is where unknown events land, so it cannot be switched off
const isOff = (e) => isObj(e) && VOCAB_ID.test(String(e.id)) && e.off === true && e.id !== "other";

/** Event table by id: the defaults, then the user file in order (same id replaces; an `off` row removes). */
export function buildVocab(userEvents) {
  const vocab = {};
  for (const [family, id, meaning, deltas, level] of EVENT_ROWS) vocab[id] = { id, family, meaning, deltas, level };
  for (const e of arr(userEvents)) {
    if (isOff(e)) {
      delete vocab[e.id];
      continue;
    }
    const row = readRow(e);
    // a changed default keeps its closeness level unless the row says otherwise, so tuning the numbers does not switch the stage off
    if (row) vocab[row.id] = row.level === undefined && vocab[row.id] ? { ...row, level: vocab[row.id].level } : row;
  }
  return vocab;
}
export const DEFAULT_VOCAB = buildVocab([]);
const userEventRows = (fsx) => {
  const raw = readJson(fsx, EVENTS_FILE, null);
  return isObj(raw) ? arr(raw.events) : [];
};
const loadVocab = (fsx) => buildVocab(userEventRows(fsx));
const LEXICON_FILE = "dashboard/lexicon.json";

// ---------- ids the sensor made up (#86): a close match counts as the known event ----------
// "jealousy" is jealous_scene, "check_on_her" is checked_on_her. Words of the id are compared by stem; a match needs at
// least half of each side's words, and two equally good candidates mean no match (the event stays "other").
const ID_STOP = new Set(["her", "his", "him", "their", "them", "she", "he", "it", "the", "a", "an", "to", "on", "of", "up", "at", "for", "with", "and", "in", "my", "your", "you", "user"]);
const idStem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w);
const idTokens = (id) => unique(String(id).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !ID_STOP.has(w)).map(idStem));
function tokenLike(a, b) {
  if (a === b) return true;
  const m = Math.min(a.length, b.length);
  if (m < 5) return false;
  let i = 0;
  while (i < m && a[i] === b[i]) i++;
  return i >= m - 1;
}
const idTokenCache = new WeakMap();
/** The id of the known event this made-up id stands for, or null. */
export function matchEventId(raw, vocab) {
  const u = idTokens(raw);
  if (!u.length) return null;
  let known = idTokenCache.get(vocab);
  if (!known) {
    known = Object.keys(vocab).filter((id) => id !== "other").map((id) => ({ id, tokens: idTokens(id) }));
    idTokenCache.set(vocab, known);
  }
  let best = null;
  let tie = false;
  for (const c of known) {
    if (!c.tokens.length) continue;
    const mu = u.filter((x) => c.tokens.some((y) => tokenLike(x, y))).length;
    const mc = c.tokens.filter((y) => u.some((x) => tokenLike(x, y))).length;
    if (mu / u.length < 0.5 || mc / c.tokens.length < 0.5) continue;
    const score = mu / u.length + mc / c.tokens.length;
    if (!best || score > best.score) {
      best = { id: c.id, score };
      tie = false;
    } else if (score === best.score) tie = true;
  }
  return best && !tie ? best.id : null;
}

// the ids no one could place, across all chats: what the sensor keeps inventing, to turn into events or ignore
const OTHER_SEEN_FILE = "dashboard/other-seen.json";
const OTHER_SEEN_MAX = 30;
function noteUnknownEvents(fsx, ids, quotes) {
  if (!ids.length) return;
  try {
    const raw = readJson(fsx, OTHER_SEEN_FILE, null);
    const seen = isObj(raw) && isObj(raw.seen) ? raw.seen : {};
    for (const id of unique(ids)) {
      const key = str(id).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48);
      if (!key || key.startsWith("__")) continue;
      const was = ownKey(seen, key) && isObj(seen[key]) ? seen[key] : { n: 0 };
      seen[key] = { n: (num(was.n) || 0) + 1, at: Date.now(), quote: cut(str(quotes && quotes[id]), 200) || str(was.quote) };
    }
    const rows = Object.entries(seen).sort((a, b) => b[1].n - a[1].n || b[1].at - a[1].at).slice(0, OTHER_SEEN_MAX);
    fsx.write(OTHER_SEEN_FILE, JSON.stringify({ v: 1, seen: Object.fromEntries(rows) }, null, 2));
  } catch {}
}
/** For the UI: the ids not recognised, most seen first, without the ones that are events by now. */
function otherSeenRows(fsx, vocab) {
  const raw = readJson(fsx, OTHER_SEEN_FILE, null);
  const seen = isObj(raw) && isObj(raw.seen) ? raw.seen : {};
  return Object.entries(seen)
    .filter(([id, v]) => isObj(v) && !vocab[id] && !matchEventId(id, vocab))
    .map(([id, v]) => ({ id, n: num(v.n) || 1, at: num(v.at) || 0, quote: str(v.quote) }))
    .sort((a, b) => b.n - a.n || b.at - a.at);
}

// a row without `level` keeps the default's, so only an explicit different level makes it "changed"
const sameRow = (a, b) => a.family === b.family && a.meaning === b.meaning && canonJson(a.deltas) === canonJson(b.deltas) && ((a.level === undefined ? b.level : a.level) ?? null) === (b.level ?? null);

/** For the UI: every default and custom event as { id, family, meaning, deltas, level, source, off }; `level` is 0 to 3, or null for none. */
export function vocabRows(userEvents) {
  const rows = new Map();
  for (const [family, id, meaning, deltas, level] of EVENT_ROWS) rows.set(id, { id, family, meaning, deltas, level: level ?? null, source: "default", off: false });
  for (const e of arr(userEvents)) {
    if (isOff(e)) {
      const had = rows.get(e.id);
      if (had) rows.set(e.id, { ...had, off: true });
      continue;
    }
    const row = readRow(e);
    if (!row) continue;
    const dflt = DEFAULT_VOCAB[row.id];
    const full = { ...row, level: row.level === undefined ? (dflt ? dflt.level ?? null : null) : row.level };
    rows.set(row.id, { ...full, source: !dflt ? "custom" : sameRow(full, dflt) ? "default" : "changed", off: false });
  }
  return [...rows.values()];
}

// ---------- relationship stage (#394): how close the two are now, worked out from the numbers ----------
// The same act weighs differently by how far the relationship has come: the first hug of two acquaintances is a step, the
// hundredth between a couple is routine. The stage is worked out by code from the five numbers (no extra words for the sensor
// to write): it follows the rank of the bond constellations (friendly is above 15, friendship above 30, devoted above 60).
export const STAGES = ["stranger", "acquaintance", "friend", "close"];
export const EVENT_LEVELS = ["anyone", "warm", "close", "intimate"];

/** 0 stranger, 1 acquaintance, 2 friend, 3 close (a couple, family, a bond that has lasted); -1 when the bond is cold (affection or trust below -15). */
export function stageOf(stats) {
  const s = isObj(stats) ? stats : {};
  const affection = num(s.affection) || 0;
  const trust = num(s.trust) || 0;
  const comfort = num(s.comfort) || 0;
  const attraction = num(s.attraction) || 0;
  if (affection < -15 || trust < -15) return -1;
  if (attraction >= 40 && affection >= 40 && trust >= 20) return 3;
  const closeness = (Math.max(0, affection) + Math.max(0, trust) + Math.max(0, comfort)) / 3;
  return closeness < 15 ? 0 : closeness < 30 ? 1 : closeness < 55 ? 2 : 3;
}

/**
 * The factor on the good effects (on the five numbers) of an event of closeness `level` between two at `stage`: ahead of the
 * relationship the first time counts more (x1.5), at its stage as it is, below it less (x0.5: what is everyday at this stage).
 * Level 0 (anyone), no level and a cold bond (-1) are never scaled. Harm is never scaled either; the caller decides that.
 * The whole part moves the visible number. The rest can contribute to the next change of the same stat.
 */
export function stageFactor(level, stage) {
  if (!Number.isInteger(level) || level < 1 || !Number.isInteger(stage) || stage < 0) return 1;
  const gap = level - stage;
  return gap >= 1 ? 1.5 : gap === 0 ? 1 : 0.5;
}

// ---------- physics ----------
export function band(v) {
  const n = num(v);
  if (!Number.isFinite(n)) return 1;
  if (n < 25) return 0.75;
  if (n < 50) return 0.9;
  if (n === 50) return 1;
  if (n <= 75) return 1.1;
  return 1.25;
}

/** Multiplier from one spectrum of the soul; [name, inverted]. */
export function tilt(soul, spec) {
  const raw = num(soul && soul.spectra ? soul.spectra[spec[0]] : undefined);
  if (!Number.isFinite(raw)) return 1;
  return band(spec[1] ? 100 - raw : raw);
}

const tiltNote = (soul, spec, m) => "x" + m + " " + spec[0] + " " + num(soul.spectra[spec[0]]);

/** The pulse stats rest here when nothing excites them. */
export function pulseBases(soul) {
  const curiosity = num(soul && soul.traits ? soul.traits.curiosity : undefined);
  const arousal = num(soul && soul.pulseBase ? soul.pulseBase.arousal : undefined);
  return {
    excitement: 12 + Math.trunc(round6(Math.max(0, Number.isFinite(curiosity) ? curiosity - 60 : 0) * 0.3)),
    arousal: Number.isFinite(arousal) ? arousal : 9,
  };
}

export function startChar(soul, cls) {
  const stats = {};
  for (const k of DISPOSITION) {
    const v = num(soul && soul.start ? soul.start[k] : undefined);
    stats[k] = Number.isFinite(v) ? clamp(Math.trunc(v), -20, 20) : 0;
  }
  const h = num(soul && soul.start ? soul.start.hostility : undefined);
  return {
    stats,
    pulse: pulseBases(soul),
    hostility: cls === "hostile" ? clamp(Number.isFinite(h) ? Math.trunc(h) : 0, 0, 100) : null,
  };
}

/** The strongest trigger or value of the soul for this event and stat. */
function cardMultiplier(soul, eventId, stat) {
  let best = null;
  const scan = (list, kind) => {
    for (const t of arr(list)) {
      if (!isObj(t) || t.event !== eventId || t.stat !== stat) continue;
      const x = num(t.x);
      const mult = Number.isFinite(x) ? x : 1;
      if (!best || mult > best.x) best = { x: mult, kind, cue: String(t.cue || "") };
    }
  };
  if (soul) {
    scan(soul.triggers, "trigger");
    scan(soul.values, "value");
  }
  return best;
}

/** One event on one stat, as floats, with a math line per step. */
function eventDelta(soul, e, stat, base, weightName, prevValue, lines, stage) {
  let x = base;
  lines.push(stat + " " + signed(base) + " base");
  // how far the relationship has come (#394): only the good effects on the five numbers, and only for a row that has a level
  const level = stage && base > 0 && DISPOSITION.includes(stat) ? stage.level : null;
  const sf = level === null ? 1 : stageFactor(level, stage.at);
  if (sf !== 1) {
    x *= sf;
    lines.push("x" + sf + " " + EVENT_LEVELS[level] + " act at the " + STAGES[stage.at] + " stage");
  }
  const w = WEIGHTS[weightName];
  if (w !== 1) {
    x *= w;
    lines.push("x" + w + " " + weightName);
  }
  const hit = cardMultiplier(soul, e.id, stat);
  if (hit && hit.x !== 1) {
    x *= hit.x;
    lines.push("x" + hit.x + " " + hit.kind + ": " + hit.cue);
  }
  if (!DISPOSITION.includes(stat)) return x;
  const spec = x > 0 ? SPECTRUM_FOR_GAIN[stat] : HARM_SPECTRUM;
  const m = tilt(soul, spec);
  if (m !== 1) {
    x *= m;
    lines.push(tiltNote(soul, spec, m));
  }
  if (x > 0 && prevValue > 50) {
    x /= 2;
    lines.push("halved near the pole");
  }
  return x;
}

/** Cap this turn's contribution before adding the remainder, so excess beyond a cap cannot spill into future turns. */
function capDisposition(stat, sum, soul, turnLines) {
  let s = sum;
  const shy = num(soul && soul.traits ? soul.traits.shyness : undefined);
  if ((stat === "trust" || stat === "comfort") && Number.isFinite(shy) && shy > SHYNESS_BRAKE && s > 1) {
    s = 1;
    turnLines.push("shyness " + fmt(shy) + " > " + SHYNESS_BRAKE + ": growth capped at +1");
  }
  if (s > 6) {
    turnLines.push(stat + " capped at +6 (was " + fmt(s) + ")");
    s = 6;
  } else if (s < -12) {
    turnLines.push(stat + " capped at -12 (was " + fmt(s) + ")");
    s = -12;
  }
  return s;
}

// Old snapshots have neither carry nor routineGains. Never bank a change beyond a full scale.
function remainderAt(value, fraction) {
  if (!Number.isFinite(fraction) || Math.abs(fraction) >= 1) return 0;
  if ((value >= 100 && fraction > 0) || (value <= -100 && fraction < 0)) return 0;
  return fraction;
}

const towardBase = (value, base) => (value > base ? Math.max(base, value - 5) : Math.min(base, value + 5));

/**
 * One character, one turn. Only events aimed at `name` from the user (or from
 * the scene, "from" empty) count. Returns the new numbers and the math lines:
 * math.events[i] belongs to events[i], math.turn holds caps.
 */
export function applyTurn({ name, prev, soul, cls, events, vocab }) {
  const table = vocab || DEFAULT_VOCAB;
  const before = prev || startChar(soul, cls);
  const hostile = cls === "hostile";
  const sums = {};
  const stimulated = {};
  const priorGains = new Set(arr(before.routineGains));
  const routineGains = new Set();
  const math = { events: events.map(() => []), turn: [] };
  // the stage the two were at when the turn began: every event of the turn is weighed against the same one
  const stageAt = stageOf(before.stats);

  events.forEach((e, i) => {
    const mine = e.to === name && (e.from === undefined || e.from === null || e.from === "" || e.from === "user");
    const def = table[e.id];
    if (!mine || !def) return;
    const weightName = WEIGHTS[e.weight] ? e.weight : "routine";
    // Same routine deed toward this character, once per two turns. A skipped repeat does not renew the cooldown.
    const routine = e.from === "user" && weightName === "routine";
    const repeat = routine && (priorGains.has(e.id) || routineGains.has(e.id));
    const stage = { at: stageAt, level: Number.isInteger(def.level) ? def.level : null };
    for (const stat of DELTA_KEYS) {
      const d = def.deltas[stat];
      if (!d || (stat === "hostility" && !hostile)) continue;
      if (routine && d > 0 && DISPOSITION.includes(stat)) {
        if (repeat) {
          math.events[i].push(stat + " +0 repeated routine act");
          continue;
        }
        routineGains.add(e.id);
      }
      const prevValue = DISPOSITION.includes(stat) ? (before.stats[stat] ?? 0) : 0;
      sums[stat] = (sums[stat] || 0) + eventDelta(soul, e, stat, d, weightName, prevValue, math.events[i], stage);
      stimulated[stat] = true;
    }
  });

  const stats = {};
  const carry = {};
  for (const stat of DISPOSITION) {
    const was = before.stats[stat] ?? 0;
    const pending = remainderAt(was, before.carry && before.carry[stat]);
    const change = stimulated[stat] ? capDisposition(stat, sums[stat], soul, math.turn) : 0;
    const total = round6(pending + change);
    const step = Math.trunc(total);
    stats[stat] = clamp(was + step, -100, 100);
    const rest = remainderAt(stats[stat], round6(total - step));
    if (rest) carry[stat] = rest;
    if (stimulated[stat] && (pending || total !== step)) {
      math.turn.push(stat + " carry " + pending + " + (" + round6(change) + ") => " + signed(stats[stat] - was) + ", carry " + rest);
    }
  }
  const bases = pulseBases(soul);
  const pulse = {};
  for (const stat of PULSE) {
    const was = before.pulse && Number.isFinite(before.pulse[stat]) ? before.pulse[stat] : bases[stat];
    pulse[stat] = clamp(stimulated[stat] ? was + roundStep(sums[stat]) : towardBase(was, bases[stat]), 0, 100);
  }
  const hostility = hostile ? clamp((before.hostility ?? 0) + (stimulated.hostility ? roundStep(sums.hostility) : 0), 0, 100) : null;
  const result = { stats, pulse, hostility, math };
  if (Object.keys(carry).length) result.carry = carry;
  if (routineGains.size) result.routineGains = [...routineGains];
  return result;
}

export function tierIndex(v) {
  if (v < -50) return 0;
  if (v < 0) return 1;
  if (v <= 50) return 2;
  return 3;
}

export function constellationOf(stats, cls) {
  return CONSTELLATIONS.find((c) => c.test(stats, cls));
}

/** Pulse band of a value: low, moderate or high. */
export function pulseBand(value, base) {
  if (value <= base + 10) return "low";
  return value > 70 ? "high" : "moderate";
}

/** The phrase of one stat for its band, placeholders filled; "" when the value is in the neutral band. */
export function tierPhrase(stat, value, who) {
  const b = bandOf(value);
  if (!b) return "";
  const w = who || {};
  return PHRASES[stat][b > 0 ? "pos" : "neg"][Math.abs(b) - 1]
    .split("{user}").join(w.user || "the user")
    .split("{their}").join(w.their || "their")
    .split("{self}").join(w.self || "themself");
}

// What a stat has been doing lately (#bond): a rise or fall over the last TREND_WINDOW snapshots, said as a tail after the bond.
// A rise counts when the stat gained TREND_NET or more with at most one step down, or gained TREND_SOFT or more in at least
// three steps up and none down (a steady climb); a fall is the same the other way. It describes a movement that has not
// settled yet, so a stat already past 50 (or below -50) says nothing: that is the bond itself.
export const TREND_WINDOW = 6;
const TREND_NET = 8;
const TREND_SOFT = 4;
const TREND_TAILS = {
  trust: { up: "starting to open up to {user}", down: "losing trust in {user}" },
  comfort: { up: "relaxing around {user}", down: "growing uneasy around {user}" },
  attraction: { up: "a romantic interest in {user} is stirring", close: "wants physical closeness with {user}", down: "losing interest in {user}" },
  respect: { up: "starting to look up to {user}", down: "losing respect for {user}" },
  affection: { up: "growing fonder of {user}", down: "cooling toward {user}" },
};
/**
 * The tails for one character: `trail` is the stats of the last snapshots, oldest first (at least 3 or nothing is said);
 * `close` = the arousal pulse is above its base, which turns a rising attraction into "wants physical closeness". At most 2,
 * the biggest movements first. Returns the filled phrases.
 */
export function trendTails(trail, who, close) {
  const pts = arr(trail).filter((t) => isObj(t));
  if (pts.length < 3) return [];
  const found = [];
  for (const stat of DISPOSITION) {
    const v = pts.map((p) => num(p[stat])).map((x) => (Number.isFinite(x) ? x : 0));
    const net = v[v.length - 1] - v[0];
    const steps = v.slice(1).map((x, i) => x - v[i]);
    const up = steps.filter((d) => d > 0).length;
    const down = steps.filter((d) => d < 0).length;
    const now = v[v.length - 1];
    const rising = (net >= TREND_NET && down <= 1) || (net >= TREND_SOFT && up >= 3 && down === 0);
    const falling = (net <= -TREND_NET && up <= 1) || (net <= -TREND_SOFT && down >= 3 && up === 0);
    if (rising && now <= 50) found.push({ stat, dir: "up", size: net });
    else if (falling && now >= -50) found.push({ stat, dir: "down", size: -net });
  }
  found.sort((a, b) => b.size - a.size);
  const w = who || {};
  return found.slice(0, 2).map((x) => {
    const t = TREND_TAILS[x.stat];
    const text = x.dir === "up" ? (x.stat === "attraction" && close ? t.close : t.up) : t.down;
    return text.split("{user}").join(w.user || "the user");
  });
}

/**
 * The bond line for one character: the constellation said to the model, with the tails; "" when there is nothing to say.
 * `familiarity` (0..100, undefined = unknown) adds at most one qualifier where it changes what the bond means (bondWords).
 */
export function bondLine(stats, cls, user, tails, familiarity) {
  if (!isObj(stats) || DISPOSITION.every((k) => !num(stats[k]))) return "";
  const id = constellationOf(stats, cls).id;
  const words = bondWords(id, familiarity);
  if (!words) return "";
  const main = words.split("{user}").join(user || "the user");
  return "Bond with " + (user || "the user") + ": " + main + (arr(tails).length ? "; lately " + arr(tails).join(", ") : "") + ".";
}

// ---------- familiarity (P1-B): how well a character knows the user ----------
// Separate from the five feelings: attraction, trust or affection can run ahead of knowledge (a stranger one is drawn to) or
// lag behind it (an estranged childhood friend). The soul may give the start (`familiarity`, 0..100, absent = unknown); the
// chat keeps the value on each character's entry (`familiarity`, not inside `stats`) and grows it only from what the two
// lived through: distinct meetings, shared experiences, what the character saw of the user's reliability and story days spent
// together. It never grows on an empty turn and never falls (a long separation is a matter for the start rating).
// Everything is worked out from the previous snapshot, so a swipe, a retry or a fork gives the same number.
export const FAMILIARITY = {
  // a known start (the soul's) or an estimate from the five numbers: this share of the mean positive trust, comfort and affection
  estimate: 0.8,
  estimateCap: 50,
  // the raw worth of one shared experience by its weight; observed reliability (a kept or broken word, a lie found out) counts more
  weight: { routine: 0.9, significant: 1.8, pivotal: 2.7 },
  reliability: 1.5,
  // the most one turn's experiences add (raw), before the returns below
  turnCap: 3.6,
  // inside one encounter each experience is worth less as the encounter goes on: raw / (1 + run / runSoft)
  runSoft: 20,
  // a distinct meeting, paid with the first exchange between the two; a story day spent together, up to `daysCap` days a turn
  meet: 2.4,
  day: 1,
  daysCap: 3,
  // the more the character already knows, the less each new thing adds: gain x (1 - familiarity / 100) ^ curve
  curve: 2,
};
// families whose events teach the character something about the user at any weight; the others only when significant or pivotal
const KNOWING_FAMILIES = ["knowledge", "trust", "care", "conflict"];
// warmth events that are the two learning about each other (talking about real things, a shared interest, ordinary life,
// what one remembers of the other): they teach at any weight too. Praise, gifts, flirting and touch stay out.
const KNOWING_IDS = ["long_talk", "inside_joke", "remembered_detail", "shared_interest", "checked_on_her", "shared_routine"];
// what the character sees of the user's word: their reliability
const RELIABILITY_IDS = ["kept_promise", "broke_promise", "told_truth", "caught_lying", "owned_mistake", "kept_her_secret", "betrayed_secret", "manipulated_her"];
const round2 = (n) => Math.round(n * 100) / 100;

/** The soul's known familiarity (an integer 0..100), or undefined when the soul says nothing. A card read as it is: rounded and clamped. */
export function soulFamiliarity(soul) {
  // the same reading as normalizeSoul and clampSoul (src/lib/soul.ts): a number or a numeric string, rounded and clamped
  return isObj(soul) ? intIn(soul.familiarity, 0, 100) : undefined;
}

/** An estimate from the five numbers, for a start the soul does not give and for an entry made before familiarity existed. */
export function familiarityEstimate(stats) {
  const s = isObj(stats) ? stats : {};
  const pos = (k) => Math.max(0, num(s[k]) || 0);
  const mean = (pos("trust") + pos("comfort") + pos("affection")) / 3;
  return clamp(Math.round(mean * FAMILIARITY.estimate), 0, FAMILIARITY.estimateCap);
}

/** The familiarity a character starts a chat with: the soul's, else the estimate from the start values. */
export function familiarityStart(soul, cls) {
  const known = soulFamiliarity(soul);
  return known !== undefined ? known : familiarityEstimate(startChar(soul, cls).stats);
}

/**
 * An entry's familiarity: its own, else (an entry from before familiarity) the estimate from its numbers, never below the start.
 * Such an entry whose numbers already make a warm bond is taken to know the user at least a little: an old long chat does not
 * start to say "they still know little of each other".
 */
export function familiarityOf(entry, soul) {
  if (!isObj(entry)) return 0;
  const own = num(entry.familiarity);
  if (Number.isFinite(own)) return clamp(own, 0, 100);
  const cls = CLASSES.includes(entry.cls) ? entry.cls : classOf(soul);
  const start = soul === undefined || soul === null ? 0 : familiarityStart(soul, cls);
  const stats = isObj(entry.stats) ? entry.stats : {};
  const warm = DISPOSITION.some((k) => num(stats[k])) && WARM_BONDS.includes(constellationOf(stats, cls).id) ? FAMILIARITY_BANDS.low : 0;
  return Math.max(familiarityEstimate(stats), start, warm);
}

/**
 * The entry with its familiarity fields settled before the turn: a legacy entry gets the estimate (and the start as its seed);
 * a soul whose familiarity was saved or changed after the entry was made moves it by the difference, like the start values.
 * Returns a copy (or the entry itself when nothing changes).
 */
export function familiarityReseed(entry, soul) {
  if (!isObj(entry)) return entry;
  const cls = CLASSES.includes(entry.cls) ? entry.cls : classOf(soul);
  let out = entry;
  if (!Number.isFinite(num(entry.familiarity)) || !Number.isFinite(num(entry.familiaritySeed))) {
    out = { ...entry, familiarity: familiarityOf(entry, soul), familiaritySeed: Number.isFinite(num(entry.familiaritySeed)) ? num(entry.familiaritySeed) : familiarityStart(soul, cls) };
  }
  const known = soulFamiliarity(soul);
  if (known !== undefined && known !== out.familiaritySeed) {
    out = { ...out, familiarity: round2(clamp(out.familiarity + (known - out.familiaritySeed), 0, 100)), familiaritySeed: known };
  }
  return out;
}

/** Is this event something the user and `name` went through together? */
function sharedEvent(e, name, present) {
  if (!isObj(e)) return false;
  const from = e.from === undefined || e.from === null ? "" : e.from;
  if ((from === "user" && e.to === name) || (from === name && e.to === "user")) return true;
  // the scene acting on either of them (a danger, a surprise) while the character is there
  return from === "" && present && e.family === "knowledge" && (e.to === name || e.to === "user");
}

/**
 * One turn of familiarity for one character. prev = the entry before the turn ({ familiarity, familiarityRun, familiarityNew,
 * familiarityIds }); events = this turn's events (with `family`); present = in the scene now; met = a distinct meeting began
 * this turn (they were apart, a new scene, or a new story day); days = story days that passed with the two together.
 * Returns { familiarity, run, pending, ids, gain, lines }: `run` the experience counted in this encounter so far, `pending` the
 * meeting's worth still to be paid with the first exchange, `ids` the event ids counted (the same id again next turn is not).
 */
export function familiarityStep({ name, prev, events, present, met, days }) {
  const p = isObj(prev) ? prev : {};
  const f0 = clamp(num(p.familiarity) || 0, 0, 100);
  const F = FAMILIARITY;
  const lines = [];
  let run = met ? 0 : Math.max(0, num(p.familiarityRun) || 0);
  // a new meeting replaces what an earlier one still owed: idle meetings and idle days do not pile up
  let pending = met ? F.meet + F.day * clamp(Math.floor(num(days) || 0), 0, F.daysCap) : Math.max(0, num(p.familiarityNew) || 0);
  const before = new Set(arr(p.familiarityIds));
  const ids = [];
  let exchange = false;
  let raw = 0;
  for (const e of arr(events)) {
    if (!sharedEvent(e, name, present)) continue;
    exchange = true;
    const weight = F.weight[e.weight] ? e.weight : "routine";
    if (!KNOWING_FAMILIES.includes(e.family) && !KNOWING_IDS.includes(e.id) && weight === "routine") continue;
    if (before.has(e.id) || ids.includes(e.id)) continue;
    ids.push(e.id);
    raw += F.weight[weight] * (RELIABILITY_IDS.includes(e.id) ? F.reliability : 1);
  }
  raw = Math.min(raw, F.turnCap);
  let gain = 0;
  if (raw > 0) {
    const worth = raw / (1 + run / F.runSoft);
    run = round2(run + raw);
    gain += worth;
    lines.push("familiarity +" + round2(worth) + " shared experience");
  }
  if (exchange && pending > 0) {
    gain += pending;
    lines.push("familiarity +" + round2(pending) + (met ? " a meeting" : " the meeting before"));
    pending = 0;
  }
  // the more the character already knows, the less each new thing adds
  const familiarity = round2(clamp(f0 + gain * Math.pow(1 - f0 / 100, F.curve), 0, 100));
  return { familiarity, run, pending: round2(pending), ids, gain: round2(familiarity - f0), lines };
}

// the band words of familiarity: under `low` the warm bonds say they still know little of each other; from `known` passion is
// said in full; from `high` a cold bond says the character knows the user well
export const FAMILIARITY_BANDS = { low: 25, known: 40, high: 60 };
const WARM_BONDS = ["passion", "romance", "devoted", "infatuation", "family", "loyal", "friendship", "admiration"];
const COLD_BONDS = ["wary", "outsider", "distant", "betrayed", "resentment", "hatred", "dangerous_pull", "honor_without_trust", "contempt"];
const KNOW_LITTLE = "they still know little of each other";
// passion before the two know each other: attraction and affection, without the word for love
const PASSION_MODERATE = "intensely drawn to {user} and fond of {user}";
const DEVOTED_LOW = "strongly attached to {user}";

/** The bond words for a constellation, with at most one qualifier from the familiarity (undefined = unknown). */
export function bondWords(id, familiarity) {
  const words = BOND_WORDS[id];
  if (!words) return "";
  const known = typeof familiarity === "number" && Number.isFinite(familiarity);
  const B = FAMILIARITY_BANDS;
  const low = known && familiarity < B.low;
  if (id === "passion" && !(known && familiarity >= B.known)) return PASSION_MODERATE + (low ? ", though " + KNOW_LITTLE : "");
  if (id === "devoted" && low) return DEVOTED_LOW + ", though " + KNOW_LITTLE;
  if (WARM_BONDS.includes(id) && low) return words + (words.includes(", though ") ? " and " : ", though ") + KNOW_LITTLE;
  if (COLD_BONDS.includes(id) && known && familiarity >= B.high) return words + "; knows {user} well";
  // friendly says they are still getting to know each other: not once they know each other
  if (id === "friendly" && known && familiarity >= B.known) return "friendly with {user}";
  return words;
}

// ---------- chat: messages, active line, characters ----------
function readChat(fsx, chatId) {
  const meta = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  if (!isObj(meta)) return null;
  // every part and the tail, in full shape (chat-store.js)
  return { meta, msgs: chatMessages(fsx, chatId, meta) };
}

/** The messages in file order, each with its current swipe: [{key, msg}]. */
export function activeLine(msgs) {
  return msgs
    .filter((m) => m.id !== undefined && m.id !== null && m.id !== "")
    .map((m) => ({ key: m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0), msg: m }));
}

// ---------- souls: lookup and clean-up ----------
// Russian and Ukrainian letters as Latin ones, for comparing a name across scripts
const CYRILLIC_TO_LATIN = {
  [String.fromCharCode(0x0430)]: "a", [String.fromCharCode(0x0431)]: "b", [String.fromCharCode(0x0432)]: "v", [String.fromCharCode(0x0433)]: "g", [String.fromCharCode(0x0491)]: "g", [String.fromCharCode(0x0434)]: "d", [String.fromCharCode(0x0435)]: "e", [String.fromCharCode(0x0451)]: "e", [String.fromCharCode(0x0454)]: "e", [String.fromCharCode(0x0436)]: "zh", [String.fromCharCode(0x0437)]: "z", [String.fromCharCode(0x0438)]: "i", [String.fromCharCode(0x0456)]: "i", [String.fromCharCode(0x0457)]: "i", [String.fromCharCode(0x0439)]: "i", [String.fromCharCode(0x043a)]: "k", [String.fromCharCode(0x043b)]: "l", [String.fromCharCode(0x043c)]: "m",
  [String.fromCharCode(0x043d)]: "n", [String.fromCharCode(0x043e)]: "o", [String.fromCharCode(0x043f)]: "p", [String.fromCharCode(0x0440)]: "r", [String.fromCharCode(0x0441)]: "s", [String.fromCharCode(0x0442)]: "t", [String.fromCharCode(0x0443)]: "u", [String.fromCharCode(0x0444)]: "f", [String.fromCharCode(0x0445)]: "kh", [String.fromCharCode(0x0446)]: "ts", [String.fromCharCode(0x0447)]: "ch", [String.fromCharCode(0x0448)]: "sh", [String.fromCharCode(0x0449)]: "shch", [String.fromCharCode(0x044a)]: "", [String.fromCharCode(0x044b)]: "y", [String.fromCharCode(0x044c)]: "", [String.fromCharCode(0x044d)]: "e", [String.fromCharCode(0x044e)]: "yu", [String.fromCharCode(0x044f)]: "ya",
};

/** A name for comparing across scripts: lowercase, Cyrillic as Latin, accents and everything but a-z and 0-9 dropped. */
export function nameKey(s) {
  let out = "";
  for (const ch of String(s === undefined || s === null ? "" : s).toLowerCase()) out += Object.prototype.hasOwnProperty.call(CYRILLIC_TO_LATIN, ch) ? CYRILLIC_TO_LATIN[ch] : ch;
  return out.normalize("NFD").replace(/[^a-z0-9]/g, "");
}

/** Edit distance at most 1: true if a and b differ by one insertion, deletion, or replacement. */
function editDistanceAtMostOne(a, b) {
  if (!a || !b) return false;
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) return false;
  if (lenDiff === 0) {
    // same length: one replacement or identical
    let diffs = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diffs++;
    return diffs <= 1;
  }
  // one is longer: check if it's one insertion
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  let si = 0, insertionFound = false;
  for (let li = 0; li < longer.length; li++) {
    if (si < shorter.length && shorter[si] === longer[li]) {
      si++;
    } else {
      if (insertionFound) return false; // more than one insertion
      insertionFound = true;
    }
  }
  return si === shorter.length;
}

/** The soul for a name: the exact key, a key that differs only in case, an alias, then the same name in another script, then near-miss by edit distance 1. */
export function soulOf(souls, name) {
  if (!isObj(souls)) return undefined;
  const s = str(name);
  if (!s) return undefined;
  if (Object.prototype.hasOwnProperty.call(souls, s) && isObj(souls[s])) return souls[s];
  const low = s.toLowerCase();
  for (const [k, v] of Object.entries(souls)) if (isObj(v) && k.trim().toLowerCase() === low) return v;
  for (const v of Object.values(souls)) if (isObj(v) && arr(v.aliases).some((a) => typeof a === "string" && a.trim().toLowerCase() === low)) return v;
  const key = nameKey(s);
  if (!key) return undefined;
  for (const [k, v] of Object.entries(souls)) if (isObj(v) && nameKey(k) === key) return v;
  for (const v of Object.values(souls)) if (isObj(v) && arr(v.aliases).some((a) => typeof a === "string" && nameKey(a) === key)) return v;
  // near-miss: one edit distance, only if exactly one match
  if (key.length >= 6) {
    const matches = [];
    for (const [k, v] of Object.entries(souls)) {
      if (isObj(v) && editDistanceAtMostOne(key, nameKey(k))) {
        matches.push(v);
      }
    }
    for (const v of Object.values(souls)) {
      if (isObj(v) && !matches.includes(v) && arr(v.aliases).some((a) => typeof a === "string" && editDistanceAtMostOne(key, nameKey(a)))) {
        matches.push(v);
      }
    }
    if (matches.length === 1) return matches[0];
  }
  return undefined;
}

/** A list of names: strings, trimmed, none empty, cut to 60, unique ignoring case, at most 64. */
function cleanNames(raw) {
  const out = [];
  for (const n of arr(raw)) {
    const s = typeof n === "string" ? cut(n.trim(), 60) : "";
    if (s && out.length < 64 && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out;
}

/** name -> the key of the saved soul that name stands for (spelling, alias, lorebook key, near-miss), or undefined. */
function savedKeyResolver(fsx, cardId, own) {
  const lookup = withLorebookAliases(fsx, own, [cardId], []);
  return (name) => {
    const hit = soulOf(lookup, name);
    return hit ? Object.keys(lookup).find((k) => lookup[k] === hit) : undefined;
  };
}

/**
 * A proposal filed under the souls the card already has: a proposed name that
 * resolves to a saved soul (spelling, alias, lorebook key, near-miss) takes that
 * soul's key. The proposal's values win (the saved soul is what the editor
 * compares with); the names join the aliases. Lorebook keys only help matching
 * and are never written.
 */
function rekeyToCard(card, draft, fsx, cardId) {
  if (!draft || !isObj(draft.characters) || !Object.keys(draft.characters).length) return draft;
  const own = cardSoulsOf(card);
  if (!Object.keys(own).length) return draft;
  const keyOf = savedKeyResolver(fsx, cardId, own);
  const out = {};
  for (const [name, soul] of Object.entries(draft.characters)) {
    const key = keyOf(name) || name;
    const names = [...arr(out[key] ? out[key].aliases : own[key] ? own[key].aliases : []), ...arr(soul.aliases), name];
    const aliases = cleanNames(names.filter((a) => typeof a === "string" && a.toLowerCase() !== key.toLowerCase())).slice(0, 16);
    // the first proposal for a key brings the values; a twin only adds its name
    const base = out[key] || soul;
    out[key] = { ...base, ...(aliases.length ? { aliases } : {}) };
  }
  return { ...draft, characters: out };
}

// a number, or a numeric string; never a boolean or an array
const numOf = (v) => (typeof v === "number" || typeof v === "string" ? num(v) : NaN);
const intIn = (v, lo, hi) => {
  const n = numOf(v);
  return Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : undefined;
};
/** The known keys of a scale as integers in lo..hi; unknown keys dropped; null when nothing is left. */
function scaleOf(raw, keys, lo, hi) {
  if (!isObj(raw)) return null;
  const out = {};
  for (const k of keys) {
    const n = intIn(raw[k], lo, hi);
    if (n !== undefined) out[k] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** Triggers or values: { cue, event, stat, x }; an item with an unknown event id or stat is dropped. */
function cueList(raw) {
  const out = [];
  for (const t of arr(raw)) {
    if (!isObj(t) || out.length >= 12) continue;
    const event = typeof t.event === "string" ? t.event : "";
    const stat = typeof t.stat === "string" ? t.stat : "";
    if (!VOCAB_ID.test(event) || !DELTA_KEYS.includes(stat)) continue;
    const x = numOf(t.x);
    out.push({ cue: cut(str(t.cue), 80), event, stat, x: Number.isFinite(x) ? clamp(x, 1, 3) : 1.5 });
  }
  return out;
}

/** A soul as the code may trust it. Unknown keys ride along untouched; known keys are checked. */
export function normalizeSoul(raw) {
  if (!isObj(raw)) return {};
  const out = { ...raw };
  for (const k of ["class", "pronouns", "aliases", "start", "familiarity", "traits", "spectra", "triggers", "values", "coping", "pulseBase", "locked", "ratedBy"]) delete out[k];
  if (CLASSES.includes(raw.class)) out.class = raw.class;
  if (PRONOUN_KEYS.includes(raw.pronouns)) out.pronouns = raw.pronouns;
  if (Array.isArray(raw.aliases)) {
    const seen = [];
    for (const a of raw.aliases) {
      const s = typeof a === "string" ? cut(a.trim(), 60) : "";
      if (s && seen.length < 16 && !seen.some((x) => x.toLowerCase() === s.toLowerCase())) seen.push(s);
    }
    out.aliases = seen;
  }
  if (isObj(raw.start)) {
    const start = scaleOf(raw.start, DISPOSITION, -20, 20) || {};
    const h = intIn(raw.start.hostility, 0, 100);
    if (h !== undefined) start.hostility = h;
    if (Object.keys(start).length) out.start = start;
  }
  // how well the character knows the user when the story starts: its own scale, outside the start values; absent = unknown
  const familiarity = intIn(raw.familiarity, 0, 100);
  if (familiarity !== undefined) out.familiarity = familiarity;
  const traits = scaleOf(raw.traits, TRAIT_KEYS, 0, 100);
  if (traits) out.traits = traits;
  const spectra = scaleOf(raw.spectra, SPECTRUM_KEYS, 0, 100);
  if (spectra) out.spectra = spectra;
  if (Array.isArray(raw.triggers)) out.triggers = cueList(raw.triggers);
  if (Array.isArray(raw.values)) out.values = cueList(raw.values);
  if (str(raw.coping)) out.coping = cut(str(raw.coping), 300);
  const arousal = isObj(raw.pulseBase) ? intIn(raw.pulseBase.arousal, 0, 100) : undefined;
  if (arousal !== undefined) out.pulseBase = { arousal };
  if (typeof raw.locked === "boolean") out.locked = raw.locked;
  if (str(raw.ratedBy)) out.ratedBy = cut(str(raw.ratedBy), 40);
  return out;
}

/** A proposal file as the code may trust it, or null when it is not an object. */
export function normalizeDraft(raw) {
  if (!isObj(raw)) return null;
  const at = numOf(raw.at);
  const out = { v: 1, at: Number.isFinite(at) ? at : 0, by: raw.by === "molfar" ? "molfar" : "auto" };
  if (str(raw.model)) out.model = cut(str(raw.model), 160);
  if (str(raw.note)) out.note = cut(str(raw.note), 400);
  if (str(raw.error)) out.error = cut(str(raw.error), 400);
  const dismissed = numOf(raw.dismissedAt);
  if (Number.isFinite(dismissed)) out.dismissedAt = dismissed;
  out.characters = {};
  if (Array.isArray(raw.minor)) out.minor = cleanNames(raw.minor);
  if (["single", "narrator", "group", "assistant", "other"].includes(raw.cardType)) out.cardType = raw.cardType;
  if (isObj(raw.characters)) {
    for (const [name, soul] of Object.entries(raw.characters)) {
      const n = cut(name.trim(), 60);
      if (!n || !isObj(soul) || Object.keys(out.characters).length >= 12 || Object.prototype.hasOwnProperty.call(out.characters, n)) continue;
      out.characters[n] = normalizeSoul(soul);
    }
  }
  return out;
}

// ---------- souls: the cards and their proposals ----------
const draftPath = (cardId) => DRAFT_DIR + cardId + ".json";

function fileExists(fsx, path) {
  try {
    fsx.read(path);
    return true;
  } catch {
    return false;
  }
}

/** The proposal of a card (normalized), or null. */
function readDraft(fsx, cardId) {
  return CHAT_ID.test(cardId) ? normalizeDraft(readJson(fsx, draftPath(cardId), null)) : null;
}

/** The souls a card holds itself. */
function cardSoulsOf(card) {
  const found = isObj(card) && card.extensions && card.extensions.molfar_soul && card.extensions.molfar_soul.characters;
  const out = {};
  if (isObj(found)) for (const [n, soul] of Object.entries(found)) if (isObj(soul)) out[n] = soul;
  return out;
}

// the value keys of a soul that a proposal can differ in
const SOUL_VALUE_KEYS = ["start", "familiarity", "traits", "spectra", "triggers", "values", "coping", "pulseBase"];

/** JSON with the keys of every object sorted, so equal values give equal text. */
function canonJson(v) {
  if (Array.isArray(v)) return "[" + v.map(canonJson).join(",") + "]";
  if (isObj(v)) return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonJson(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}

/** What a soul says, as text: no aliases, locked, ratedBy or unknown keys; a missing class is neutral, missing pronouns they. */
function soulValuesOf(raw) {
  const soul = normalizeSoul(raw);
  const out = { class: soul.class || "neutral", pronouns: soul.pronouns || "they" };
  for (const k of SOUL_VALUE_KEYS) if (soul[k] !== undefined) out[k] = soul[k];
  return canonJson(out);
}

/** The proposal without the characters that equal the soul the card already saved under that key. A copy. */
function withoutSettled(card, draft) {
  if (!draft || !isObj(draft.characters)) return draft;
  const own = cardSoulsOf(card);
  const characters = {};
  for (const [name, soul] of Object.entries(draft.characters)) {
    const saved = Object.prototype.hasOwnProperty.call(own, name) ? own[name] : null;
    if (saved && soulValuesOf(saved) === soulValuesOf(soul)) continue;
    characters[name] = soul;
  }
  return { ...draft, characters };
}

/** What the proposal route shows: the file, filed under the card's souls, without what the card already says. */
function visibleDraft(fsx, cardId, card) {
  const draft = readDraft(fsx, cardId);
  if (!draft || !isObj(card)) return draft;
  return withoutSettled(card, rekeyToCard(card, draft, fsx, cardId));
}

/** The names a card marks as minor: no soul on purpose. */
function cardMinorOf(card) {
  const bag = isObj(card) && card.extensions && card.extensions.molfar_soul;
  return isObj(bag) ? cleanNames(bag.minor) : [];
}

/** Lorebook keys as aliases: for each enabled entry, name-like keys (trimmed, 1..40 chars, starts with uppercase, at most 3 words, not a regex). Returns key groups where each key in a group might be an alias for a soul. */
function lorebookAliases(fsx, cardId, extraLorebookIds) {
  const groups = [];
  const card = readCard(fsx, cardId);
  if (!isObj(card)) return groups;
  const studio = isObj(card.studio) ? card.studio : {};
  const bookIds = unique([studio.embeddedLorebookId, ...arr(studio.linkedLorebookIds), ...arr(extraLorebookIds)]).filter((id) => typeof id === "string" && CHAT_ID.test(id));
  // also check embedded lorebook
  const books = [];
  if (isObj(card.character_book)) books.push(entriesOf(card.character_book));
  for (const id of bookIds) {
    const book = readJson(fsx, "lorebooks/" + id + ".json", null);
    if (isObj(book)) books.push(entriesOf(book));
  }
  for (const entries of books) {
    for (const e of entries) {
      if (!isObj(e) || e.disable === true || e.enabled === false) continue;
      const keyList = (Array.isArray(e.keys) ? e.keys : Array.isArray(e.key) ? e.key : []).filter((k) => typeof k === "string");
      const nameKeys = [];
      for (const k of keyList) {
        const trimmed = k.trim();
        if (trimmed.length < 1 || trimmed.length > 40) continue;
        // a capital letter in any script; digits and signs are no names
        if (trimmed[0] === trimmed[0].toLowerCase()) continue;
        const words = trimmed.split(/\s+/).length;
        if (words > 3) continue;
        if (trimmed.startsWith("/")) continue;
        nameKeys.push(trimmed);
      }
      if (nameKeys.length) groups.push(nameKeys);
    }
  }
  return groups;
}

/**
 * The souls with the lorebook's names merged into their aliases: when a key of
 * an entry names a soul, the entry's other name keys count as aliases too.
 * Copies only; what came from the card is never changed or written.
 */
function withLorebookAliases(fsx, souls, cardIds, extraLorebookIds) {
  const groups = [];
  for (const id of unique(cardIds)) groups.push(...lorebookAliases(fsx, id, extraLorebookIds));
  if (!groups.length) return souls;
  const out = { ...souls };
  for (const group of groups) {
    const hit = group.map((k) => soulOf(souls, k)).find(Boolean);
    if (!hit) continue;
    const key = Object.keys(souls).find((k) => souls[k] === hit);
    const merged = arr(out[key].aliases).filter((a) => typeof a === "string");
    for (const k of group) {
      if (merged.length >= 32) break;
      if (k.toLowerCase() !== key.toLowerCase() && !merged.some((a) => a.toLowerCase() === k.toLowerCase())) merged.push(k);
    }
    out[key] = { ...out[key], aliases: merged };
  }
  return out;
}

/** Add the souls of a live proposal (not dismissed, not failed) for names that have none yet. */
function addProvisional(souls, draft) {
  if (!draft || draft.dismissedAt || draft.error) return;
  for (const [n, soul] of Object.entries(draft.characters)) {
    if (!soulOf(souls, n)) souls[n] = soul;
    // a begun soul says how it starts and nothing else: the proposal plays for the rest
    else if (isObj(souls[n]) && souls[n].begun === true) souls[n] = overBegun(souls[n], soul);
  }
}

/** A proposal over a begun soul (the Creator's wizard, #629): what the user chose for the start stays, the rest is the proposal's. */
function overBegun(begun, soul) {
  const { begun: _b, ratedBy: _r, ...own } = begun;
  return { ...soul, ...own };
}
/** The souls of a card that are finished: a begun one still waits for its rating. */
const ratedSoulsOf = (card) => Object.fromEntries(Object.entries(cardSoulsOf(card)).filter(([, soul]) => soul.begun !== true));

const readCard = (fsx, cardId) => (CHAT_ID.test(String(cardId)) ? readJson(fsx, "characters/" + cardId + "/card.json", null) : null);

/** The ids of the cards that speak in this chat. */
function memberIds(fsx, meta) {
  const ids = meta.groupId ? arr(readJson(fsx, "groups/" + meta.groupId + ".json", {}).memberIds) : meta.characterId ? [meta.characterId] : [];
  return ids.filter((id) => typeof id === "string" && CHAT_ID.test(id));
}

function chatCharacters(fsx, meta) {
  const names = [];
  const souls = {};
  const cards = [];
  const members = [];
  for (const id of memberIds(fsx, meta)) {
    const card = readCard(fsx, id);
    if (!isObj(card) || !card.name) continue;
    cards.push(id);
    members.push({ id, card });
    names.push(String(card.name));
    for (const [n, soul] of Object.entries(cardSoulsOf(card))) if (!souls[n]) souls[n] = soul;
  }
  // a proposal the user has not settled yet plays as a provisional soul, behind the souls the cards hold
  for (const id of cards) addProvisional(souls, readDraft(fsx, id));
  return { names: unique(names), souls: withLorebookAliases(fsx, souls, cards, arr(meta.lorebookIds)), members };
}

// what the user is called when the chat and the persona give no name
const NO_USER_NAME = "the user";

/** {{user}} and {{char}} (case-insensitive, spaces inside the braces allowed) in text that goes to a helper model as
 *  input. An empty name leaves its macro raw. Other macros stay raw. Copied from plugins/litopys, world, letters,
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
  const u = userNameOf(fsx, m);
  const solo = new Set([str(m.characterId), ...arr(m.characterIds).map(str)].filter(Boolean));
  let char = "";
  if (!m.groupId && solo.size === 1 && CHAT_ID.test([...solo][0])) {
    const card = readJson(fsx, "characters/" + [...solo][0] + "/card.json", null);
    char = isObj(card) ? str(card.name) || (isObj(card.data) ? str(card.data.name) : "") : "";
  }
  return { user: u === NO_USER_NAME ? "" : u, char };
}

/** A helper request's text with {{user}} and {{char}} expanded (#156). A rating (cardId) gets the card's name only
 *  when that card is the chat's character. Without a chat the text is returned as it is. */
function expandNamesFor(fsx, meta, text, cardId) {
  if (!meta || typeof text !== "string" || text.indexOf("{{") < 0) return text;
  const n = helperNames(fsx, meta);
  return expandNames(text, n.user, cardId && cardId !== meta.characterId ? "" : n.char);
}

/** The player's character as the engine names it: the persona's name now (the chat's own, else the default one), then the name the chat was started with (#699). */
function userNameOf(fsx, meta) {
  const id = str(meta.personaId) || str((readJson(fsx, "settings.json", null) || {}).personaId);
  if (id && CHAT_ID.test(id)) {
    const persona = readJson(fsx, "personas/" + id + ".json", null);
    if (persona && str(persona.name)) return str(persona.name);
  }
  return str(meta.userName) || NO_USER_NAME;
}

/** Every name the user's character had in this chat. A persona switched
 *  mid-chat leaves the earlier name in the text, and that is still the
 *  player: never a character in the scene or one to rate (user, 2026-10-18). */
function userNamesOf(fsx, chat) {
  const names = [userNameOf(fsx, chat.meta)];
  for (const m of arr(chat.msgs)) if (isObj(m) && m.role === "user" && str(m.name)) names.push(str(m.name));
  return unique(names.filter((n) => n !== NO_USER_NAME));
}

// ---------- chat state file ----------
function emptyState(chatId) {
  return {
    v: 2,
    chatId,
    snapshots: {},
    places: {},
    notebook: {},
    names: {},
    history: {},
    said: {},
    journal: {},
    personIds: {},
    notPersons: [],
    counters: { note: 0, thread: 0, said: 0, proposal: 0, journal: 0 },
    proposals: [],
    removed: [],
    notHere: [],
    lastError: null,
    usage: { calls: 0, inTokens: 0, outTokens: 0, lastMs: 0 },
  };
}

/** Unknown top-level keys ride along untouched. */
/** Things were numbered t1, t2 ... before they became o1, o2 ... (threads keep t#): rename them in a loaded state, in place. */
function thingIdsUp(st) {
  const up = (x) => (isObj(x) && typeof x.id === "string" && /^t\d+$/.test(x.id) ? { ...x, id: "o" + x.id.slice(1) } : x);
  const list = (l) => (Array.isArray(l) ? l.map(up) : l);
  const snap = (s) => {
    if (!isObj(s)) return;
    for (const c of Object.values(isObj(s.chars) ? s.chars : {})) if (isObj(c) && Array.isArray(c.items)) c.items = list(c.items);
    const lay = s.layout;
    if (!isObj(lay)) return;
    lay.objects = list(lay.objects);
    if (isObj(lay.left)) lay.left.objects = list(lay.left.objects);
    if (isObj(lay.byPlace)) for (const k of Object.keys(lay.byPlace)) lay.byPlace[k] = list(lay.byPlace[k]);
  };
  for (const s of Object.values(isObj(st.snapshots) ? st.snapshots : {})) snap(s);
  if (isObj(st.inherited)) snap(st.inherited.snap);
  if (isObj(st.thingIds)) for (const [k, v] of Object.entries(st.thingIds)) if (typeof v === "string" && /^t\d+$/.test(v)) st.thingIds[k] = "o" + v.slice(1);
}

function normalizeState(raw, chatId) {
  const base = emptyState(chatId);
  const st = { ...base, ...(isObj(raw) ? raw : {}), v: 2, chatId };
  for (const k of ["snapshots", "places", "notebook", "names", "history", "said", "journal"]) if (!isObj(st[k])) st[k] = {};
  st.counters = { ...base.counters, ...(isObj(st.counters) ? st.counters : {}) };
  thingIdsUp(st);
  st.usage = { ...base.usage, ...(isObj(st.usage) ? st.usage : {}) };
  if (!isObj(st.lastError)) st.lastError = null;
  if (!isObj(st.keptOut)) st.keptOut = null;
  if (!Array.isArray(st.proposals)) st.proposals = [];
  if (!isObj(st.personIds)) st.personIds = {};
  st.notPersons = arr(st.notPersons).filter((n) => typeof n === "string" && n);
  st.removed = arr(st.removed).filter((n) => typeof n === "string" && n);
  st.notHere = arr(st.notHere).filter((n) => typeof n === "string" && n).slice(-50);
  return st;
}

/** The state of a chat and whether its file exists. */
function loadState(fsx, chatId) {
  const raw = readJson(fsx, STATE_DIR + chatId + ".json", null);
  const state = normalizeState(raw, chatId);
  if (isObj(raw) && isObj(raw.trimmed)) carryTrimmed(state, raw.trimmed);
  return { state, existed: raw !== null };
}

/**
 * Old history was deleted from the top of the chat (#693): the engine leaves `trimmed: { keys, last }`, the deleted messages' keys and
 * the last reading among them. The chat goes on from that reading the way a chat goes on from an earlier one: the snapshot
 * becomes the carried one, and what was noted, said and named in the deleted messages is carried with it.
 */
function carryTrimmed(state, trimmed) {
  delete state.trimmed;
  const keys = arr(trimmed.keys).map(String);
  const snap = state.snapshots[trimmed.last];
  if (!isObj(snap)) return;
  const was = activeInherit(state);
  const seed = seedOf({ state, snap, keys }, was ? was.from : null, was ? was.title : "", activeNotebook(state, keys), arr(snap.threads));
  const gone = new Set([...keys, INHERIT_KEY]);
  for (const bag of ["notebook", "names", "said", "journal"]) {
    for (const [name, list] of Object.entries(isObj(state[bag]) ? state[bag] : {})) {
      state[bag][name] = arr(list).filter((x) => !gone.has(x.src));
      if (!state[bag][name].length) delete state[bag][name];
    }
  }
  for (const k of keys) delete state.snapshots[k];
  applyInherit(state, seed);
}

/** The registry file, when the run changed it or the chat has none yet (it starts as a copy of the earlier chat's). */
function saveRegistry(fsx, ctx) {
  if (!ctx.reg) return;
  let has = true;
  try {
    fsx.read(regPath(ctx.chatId));
  } catch {
    has = false;
  }
  if (!has || JSON.stringify(ctx.reg) !== ctx.regBefore) regSave(fsx, ctx.reg);
}

// ---------- changes agents made (the Agents plugin, #132) ----------
// An agent's `write.state` card changes a Dashboard value in the snapshot of the message it ran on and records the change in
// `dashboard/agent/<chatId>.json`: `entries: [{ id, key, field, who?, before, after, undone? }]`. A snapshot made anew (the message
// was read again, or this file was saved from an older read) loses the change, so it is put back here, from that ledger.
const AGENT_STATS = new Set(DISPOSITION);
const AGENT_CHAR_TEXT = new Set(["mood", "condition", "outfit", "holding", "goal"]);
const AGENT_SCENE_TEXT = new Set(["place", "weather"]);

function reapplyAgentWrites(fsx, state, chatId) {
  const f = readJson(fsx, "dashboard/agent/" + chatId + ".json", null);
  if (!isObj(f) || !Array.isArray(f.entries)) return;
  for (const e of f.entries) {
    if (!isObj(e) || e.undone || typeof e.field !== "string" || !isObj(state.snapshots[e.key])) continue;
    const snap = state.snapshots[e.key];
    if (AGENT_SCENE_TEXT.has(e.field)) {
      if (typeof e.after !== "string" || (e.field === "place" && lockedPlaceOf(state))) continue;
      if (!isObj(snap.clock)) snap.clock = {};
      snap.clock[e.field] = e.after;
      if (e.field === "place" && isObj(state.places) && isObj(state.places[e.key])) state.places[e.key].place = e.after;
      continue;
    }
    const c = isObj(snap.chars) && typeof e.who === "string" ? snap.chars[e.who] : null;
    if (!isObj(c)) continue;
    if (AGENT_STATS.has(e.field)) {
      if (!Number.isFinite(e.after)) continue;
      if (!isObj(c.stats)) c.stats = {};
      c.stats[e.field] = e.after;
    } else if (AGENT_CHAR_TEXT.has(e.field) && typeof e.after === "string") {
      c[e.field] = e.after;
      c.fresh = [...new Set([...arr(c.fresh), e.field])];
      if (e.field === "outfit") c.outfitSet = true;
    }
  }
}

function saveState(fsx, ctx) {
  if (JSON.stringify(ctx.state) === ctx.before) return;
  fsx.write(STATE_DIR + ctx.chatId + ".json", JSON.stringify(ctx.state, null, 2));
}

// ---------- a chat that continues another (#100) ----------
// The end state of the chat it continues is copied in once, at the start: the open threads, the
// characters' numbers, moods and places (as a base snapshot) and the notes still alive. Carried notes
// and names have this src, which always counts as active; the base snapshot stands in for the
// "previous state" until the chat has a snapshot of its own.
const INHERIT_KEY = "inherit";

/** The carried state when it is on: null for a chat that started clean or carries nothing. */
export const activeInherit = (state) => (isObj(state.inherited) && state.inherited.off !== true && isObj(state.inherited.snap) ? state.inherited : null);
/** Every reading the chat may go on from: its snapshots and the carried one. A hand edit of a thing goes into each, or a swipe brings the old one back. */
const readingsOf = (state) => [...Object.values(state.snapshots), ...(activeInherit(state) ? [state.inherited.snap] : [])];

/** The chat this one continues (the Litopys link), or null. */
function linkedFrom(fsx, chatId) {
  const raw = readJson(fsx, "litopys/links.json", null);
  const link = isObj(raw) && isObj(raw.links) && isObj(raw.links[chatId]) ? raw.links[chatId] : null;
  const from = link ? str(link.from) : "";
  return CHAT_ID.test(from) && from !== chatId ? from : null;
}

/** The end of an earlier chat: its last snapshot on its active line (or what it carried itself) and the keys that count. */
function endStateOf(fsx, chatId) {
  const chat = readChat(fsx, chatId);
  if (!chat) return null;
  const { state, existed } = loadState(fsx, chatId);
  if (!existed) return null;
  const keys = activeLine(chat.msgs).map((l) => l.key);
  const i = nearestSnapshot(state, keys, keys.length);
  const carried = activeInherit(state);
  const snap = i >= 0 ? state.snapshots[keys[i]] : carried ? carried.snap : null;
  if (!snap) return null;
  return { chat, state, snap, keys: i >= 0 ? keys.slice(0, i + 1) : [], overlay: loadOverlay(fsx, chatId) };
}

/** What a chat that continues `from` starts with, or null when there is nothing to carry. */
function buildInherit(fsx, chatId) {
  const from = linkedFrom(fsx, chatId);
  const end = from ? endStateOf(fsx, from) : null;
  if (!end) return null;
  const alive = freshNotes(effectiveNotebook(end.state, end.keys, end.overlay).live, end.snap.turn, noteAgeOf(loadConfig(fsx)));
  const threads = effectiveThreads(end.overlay, end.snap.threads, end.snap.turn).filter((t) => t.status === "open" && str(t.text));
  return seedOf(end, from, str(end.chat.meta.title) || from, alive, threads);
}

/** The carried state of the end of a story: `end` = { state, snap, keys }, with the notes and quests that count there. `from`: the earlier chat, null for this one's own deleted part. */
function seedOf(end, from, title, alive, threads) {
  const mark = from && end.chat ? { fromChat: from } : {};
  const notebook = {};
  let notes = 0;
  for (const [name, list] of Object.entries(alive)) {
    const kept = arr(list).filter((n) => isObj(n) && str(n.text)).map(({ retiredBy: _r, ...n }) => ({ ...n, src: INHERIT_KEY, ...mark }));
    if (kept.length) {
      notebook[name] = kept;
      notes += kept.length;
    }
  }
  const names = {};
  for (const [name, list] of Object.entries(activeNames(end.state, end.keys))) {
    const last = arr(list).slice(-1)[0];
    if (isObj(last)) names[name] = [{ ...last, src: INHERIT_KEY }];
  }
  // what the characters said and are held to: kept as it stands, the earlier chat's own source stays on each entry
  const said = {};
  for (const [name, list] of Object.entries(activeSaid(end.state, end.keys))) {
    const kept = arr(list)
      .filter((s) => isObj(s) && str(s.text))
      .map((s) => {
        const { exposed: _x, ...rest } = s;
        const c = { ...rest, src: INHERIT_KEY, ...mark };
        // who still believes a lie is settled here: the new chat does not see the old chat's snapshot keys (#184 P4)
        if (Array.isArray(s.heardBy)) {
          const b = believersOf(s, name, end.keys, null);
          if (b.length) c.heardBy = b;
          else delete c.heardBy;
        }
        return c;
      });
    if (kept.length) said[name] = kept;
  }
  // the people lines as they stand (the newest one per person): kept like what the characters said, the thoughts are not carried
  const journal = {};
  for (const [name, list] of Object.entries(effectiveJournal(end.state, end.keys))) {
    const kept = arr(list).map((j) => ({ ...j, src: INHERIT_KEY, ...mark }));
    if (kept.length) journal[name] = kept;
  }
  const { sig: _s, base: _b, partial: _p, fast: _f, ...snap } = end.snap;
  // the thought is not carried: a character's last thought belongs to the chat it was written in
  const chars = isObj(snap.chars)
    ? Object.fromEntries(Object.entries(snap.chars).map(([n, c]) => { const { thought: _t, thoughtTurn: _w, ...rest } = isObj(c) ? c : {}; return [n, rest]; }))
    : snap.chars;
  return {
    inherited: {
      v: 1,
      from,
      title,
      at: Date.now(),
      turn: end.snap.turn || 0,
      notes,
      threads: threads.length,
      snap: { ...snap, chars, op: "inherit", events: [], threads },
    },
    notebook,
    names,
    said,
    journal,
    counters: end.state.counters,
    calendar: calendarOn(end.state, end.keys),
    personIds: isObj(end.state.personIds) ? end.state.personIds : {},
    notPersons: arr(end.state.notPersons),
  };
}

function applyInherit(state, seed) {
  state.inherited = seed.inherited;
  for (const bag of ["notebook", "names", "said", "journal"]) {
    state[bag] = isObj(state[bag]) ? state[bag] : {};
    for (const [name, list] of Object.entries(seed[bag] || {})) state[bag][name] = [...list, ...arr(state[bag][name]).filter((x) => x.src !== INHERIT_KEY)];
  }
  // the same people keep the same ids (the registry of the earlier chat is the start of this one's)
  state.personIds = { ...(isObj(seed.personIds) ? seed.personIds : {}), ...(isObj(state.personIds) ? state.personIds : {}) };
  state.notPersons = unique([...arr(seed.notPersons), ...arr(state.notPersons)]);
  // the date of day 1 goes on from the earlier chat, unless the chat has a calendar of its own
  if (isObj(seed.calendar) && !(isObj(state.calendar) && state.calendar.inherited !== true)) state.calendar = { ...seed.calendar, inherited: true };
  // carried ids stay valid (the sensor retires a note by its id): the counters go on from the higher
  for (const k of ["note", "thread", "said", "journal"]) state.counters[k] = Math.max(Number(state.counters[k]) || 0, Number(seed.counters && seed.counters[k]) || 0);
}

/** Switch the carried state off: the chat starts clean. The choice stays, so it is not offered again. */
function dropInherit(state) {
  const was = isObj(state.inherited) ? state.inherited : {};
  state.inherited = { v: 1, off: true, from: was.from || null, title: was.title || "", notes: was.notes || 0, threads: was.threads || 0, at: Date.now() };
  if (isObj(state.calendar) && state.calendar.inherited === true) delete state.calendar;
  for (const bag of ["notebook", "names", "said", "journal"]) {
    for (const name of Object.keys(state[bag] || {})) {
      state[bag][name] = arr(state[bag][name]).filter((x) => x.src !== INHERIT_KEY);
      if (!state[bag][name].length) delete state[bag][name];
    }
  }
}

/**
 * The state of a chat, with the earlier chat's end state in it when this chat continues one and has not
 * started its own Dashboard (nothing is written here: `before` is the file as it was, so the first save
 * of a sensor run writes the carried state with it).
 */
function loadStateFor(fsx, chatId) {
  const loaded = loadState(fsx, chatId);
  const before = JSON.stringify(loaded.state);
  if (loaded.state.inherited === undefined && !Object.keys(loaded.state.snapshots).length) {
    const seed = buildInherit(fsx, chatId);
    if (seed) applyInherit(loaded.state, seed);
  }
  const carried = !!activeInherit(loaded.state);
  return { ...loaded, existed: loaded.existed || carried, before, carried };
}

const keySet = (keys) => new Set([...keys, INHERIT_KEY]);

/** Notes that count on this line: the source is active and no active key retired them. */
export function activeNotebook(state, keys) {
  const on = keySet(keys);
  const out = {};
  for (const [name, notes] of Object.entries(state.notebook || {})) {
    const live = arr(notes).filter((n) => on.has(n.src) && !(n.retiredBy && on.has(n.retiredBy)));
    if (live.length) out[name] = live;
  }
  return out;
}

const activeBySrc = (bag, keys) => {
  const on = keySet(keys);
  const out = {};
  for (const [name, list] of Object.entries(bag || {})) {
    const live = arr(list).filter((x) => on.has(x.src));
    if (live.length) out[name] = live;
  }
  return out;
};
/** What was said and still counts: an entry a later one took the place of (`outBy`) rests while that reply is on the line. */
export function activeSaid(state, keys) {
  const on = keySet(keys);
  const out = {};
  for (const [name, list] of Object.entries(activeBySrc(state.said, keys))) {
    const live = arr(list).filter((x) => !(x.outBy && on.has(x.outBy)));
    if (live.length) out[name] = live;
  }
  return out;
}
export const activeNames = (state, keys) => activeBySrc(state.names, keys);
export const activeHistory = (state, keys) => activeBySrc(state.history, keys);

/**
 * The people lines as they count: the active ones, one per (who, about) with the about compared case-insensitively.
 * A line the user wrote wins over any sensor line; otherwise the newest (the later one in the bag: the bag is in
 * the order the lines were written, carried lines first). Returns { who: [{ about, text, by, turn, id }] }, each
 * person's lines in the order of the winners.
 */
export function effectiveJournal(state, keys) {
  const out = {};
  for (const [who, list] of Object.entries(activeBySrc(state.journal, keys))) {
    const best = new Map();
    list.forEach((line, pos) => {
      if (!isObj(line) || !str(line.text) || !str(line.about)) return;
      const k = str(line.about).toLowerCase();
      // a user line is never replaced by a sensor line; otherwise the later one in the bag wins
      const cur = best.get(k);
      if (!cur || line.by === "user" || cur.line.by !== "user") best.set(k, { line, pos });
    });
    const winners = [...best.values()]
      .sort((a, b) => a.pos - b.pos)
      .map(({ line }) => ({ about: str(line.about), text: str(line.text), by: line.by === "user" ? "user" : "sensor", turn: Number(line.turn) || 0, id: line.id }));
    if (winners.length) out[who] = winners;
  }
  return out;
}

/** How many sensor lines about one person a character keeps in the bag (the older ones go, so a swipe can show the one before). */
const JOURNAL_KEEP = 4;
function keepJournalLines(state, who, about) {
  const bag = listIn(state.journal, who);
  const mine = bag.filter((x) => x.by !== "user" && str(x.about).toLowerCase() === about.toLowerCase());
  const extra = mine.length - JOURNAL_KEEP;
  if (extra > 0) {
    const gone = new Set(mine.slice(0, extra));
    state.journal[who] = bag.filter((x) => !gone.has(x));
  }
}

/** FNV-1a 32-bit over the message texts, 8 hex chars: tells whether the newest message was edited or continued. */
function textSig(msgs) {
  const s = arr(msgs).map((m) => String((m && m.text) || "")).join(String.fromCharCode(1));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * The place log: one record per message key, written with every snapshot and kept past the snapshot cap.
 * A re-written key moves to the end (insertion order = recency); over PLACES_LIMIT the oldest go.
 */
function logPlace(state, K, clock) {
  if (!isObj(state.places)) state.places = {};
  const c = isObj(clock) ? clock : {};
  const place = typeof c.place === "string" && c.place.trim() ? c.place.trim() : null;
  delete state.places[K];
  state.places[K] = {
    place,
    day: Number.isFinite(c.day) ? c.day : null,
    time: typeof c.time === "string" && c.time ? c.time : null,
    band: typeof c.band === "string" && c.band ? c.band : null,
    ...(c.approx === true ? { approx: true } : {}),
  };
  const keys = Object.keys(state.places);
  for (const old of keys.slice(0, Math.max(0, keys.length - PLACES_LIMIT))) delete state.places[old];
}

/**
 * Where the story moved along the active line: one entry per change of place (the first place counts).
 * A key without a log record falls back to its snapshot clock (chats from before the log). Read only.
 */
export function scenesOf(state, keys) {
  const places = isObj(state.places) ? state.places : {};
  const snaps = isObj(state.snapshots) ? state.snapshots : {};
  const out = [];
  let last = null;
  for (const key of keys) {
    let rec = places[key];
    if (!isObj(rec)) {
      const snap = snaps[key];
      rec = isObj(snap) && isObj(snap.clock) ? snap.clock : null;
    }
    if (!rec) continue;
    const place = typeof rec.place === "string" ? rec.place.trim() : "";
    if (!place) continue;
    if (last !== null && place.toLowerCase() === last) continue;
    last = place.toLowerCase();
    out.push({
      key,
      place,
      day: Number.isFinite(rec.day) ? rec.day : null,
      time: typeof rec.time === "string" && rec.time ? rec.time : null,
      band: typeof rec.band === "string" && rec.band ? rec.band : null,
      ...(rec.approx === true ? { approx: true } : {}),
    });
  }
  return out.slice(-SCENES_LIMIT);
}

/** Remove everything the snapshot of key K wrote (a re-sense starts clean): a vow edited out of a reply is not held against anyone. Counters stay. */
function dropSnapshot(state, K) {
  delete state.snapshots[K];
  if (isObj(state.leaks)) delete state.leaks[K];
  if (isObj(state.places)) delete state.places[K];
  if (isObj(state.calendar) && isObj(state.calendar.dates)) delete state.calendar.dates[K];
  if (Array.isArray(state.agendaLog)) state.agendaLog = state.agendaLog.filter((l) => !(isObj(l) && l.src === K));
  for (const [name, notes] of Object.entries(state.notebook)) {
    const kept = arr(notes).filter((n) => n.src !== K);
    for (const n of kept) if (n.retiredBy === K) delete n.retiredBy;
    if (kept.length) state.notebook[name] = kept;
    else delete state.notebook[name];
  }
  // the truth that came out in this message about an earlier lie is covered again
  for (const list of Object.values(state.said || {})) {
    for (const x of arr(list)) {
      if (Array.isArray(x.exposed)) x.exposed = x.exposed.filter((e) => !(isObj(e) && e.by === K));
      if (x.outBy === K) delete x.outBy;
    }
  }
  for (const bag of [state.names, state.history, state.journal || {}, state.said || {}]) {
    for (const [name, list] of Object.entries(bag)) {
      const kept = arr(list).filter((x) => x.src !== K);
      if (kept.length) bag[name] = kept;
      else delete bag[name];
    }
  }
}

// ---------- the user's overlay: notes and threads the user owns ----------
// dashboard/notes/<chatId>.json is written only by the user's routes, never by an update,
// so an edit cannot race a sensor call. Unknown ids in it are ignored.
const NOTE_TAGS = ["pinned", "important", "everyday"];
const HOW_WORDS = ["saw", "heard", "guess"];
const TAG_RANK = { pinned: 0, important: 1, everyday: 3 };
const noteRank = (n) => (n && Object.prototype.hasOwnProperty.call(TAG_RANK, n.tag) ? TAG_RANK[n.tag] : 2);
const NOTE_LIMIT = 12;

// ---------- words, for picking notes by what the scene is about ----------
// The same Cyrillic-aware matching as the engine plugin (norm / tokens / stem / sameWord): a plugin
// is one file with no imports, so it is copied. Apostrophe variants and \u0451 fold, stop words drop,
// inflections match by stem, short words match whole.
const WORD_APOS = /['\u2019\u02BC\u2018`\u00B4\u02B9\u2032]/g;
const WORD_STOP = new Set(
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
function normText(s) {
  return String(s).normalize("NFD").replace(/\u0301/g, "").normalize("NFC").toLowerCase().replace(WORD_APOS, "'").replace(/\u0451/g, "\u0435");
}
export function wordTokens(s) {
  return normText(s)
    .split(/[^\p{L}\p{N}']+/u)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter((t) => t && !WORD_STOP.has(t));
}
const WORD_SUFFIX = /(\u0430\u043C\u0438|\u044F\u043C\u0438|\u043E\u0432\u0456|\u0435\u0432\u0456|\u043E\u0433\u043E|\u043E\u043C\u0443|\u0438\u043C\u0438|\u0435\u043C\u0443|\u0456\u0439|\u043E\u0457|\u043E\u044E|\u0435\u044E|\u044F\u0445|\u0430\u0445|\u0456\u0432|\u044F\u043C|\u0430\u043C|\u043E\u043C|\u0435\u043C|\u0438\u043C|\u0438\u0445|\u0438\u0439|\u044B\u0439|\u0430\u044F|\u044F\u044F|\u043E\u0435|\u0435\u0435|\u0443\u044E|\u044E\u044E|\u043E\u0432|\u0435\u0432|\u0435\u0439|\u044B|\u0438|\u0456|\u0430|\u044F|\u0443|\u044E|\u043E|\u0435|\u044C|\u0439)$/;
const WORD_STEMS = new Map();
function wordStem(t) {
  if (t.length <= 3) return t;
  let r = WORD_STEMS.get(t);
  if (r === undefined) {
    r = t.replace(WORD_SUFFIX, "");
    if (r.length < 3) r = t;
    if (WORD_STEMS.size > 8000) WORD_STEMS.clear();
    WORD_STEMS.set(t, r);
  }
  return r;
}
/** Two words are the same: short ones exactly, longer ones by stem. */
export function sameWord(a, b) {
  if (a.length <= 3 || b.length <= 3) return a === b;
  const x = wordStem(a);
  const y = wordStem(b);
  if (x === y) return true;
  const [sh, lg] = x.length <= y.length ? [x, y] : [y, x];
  return sh.length >= 4 && lg.startsWith(sh) && lg.length - sh.length <= 2;
}
/**
 * `(word) => scene.some((w) => sameWord(word, w))` with the scene indexed once: whole words for the
 * short ones, stems of the long ones, and those stems cut by one and two letters for the prefix rule.
 * Scanning the scene per note word made a long backlog run past the script time limit.
 */
export function sceneMatcher(sceneWords) {
  const exact = new Set(sceneWords);
  const stems = new Set();
  const prefixes = new Set();
  for (const w of exact) {
    if (w.length <= 3) continue;
    const y = wordStem(w);
    stems.add(y);
    for (const cut of [1, 2]) if (y.length - cut >= 4) prefixes.add(y.slice(0, y.length - cut));
  }
  return (word) => {
    if (word.length <= 3) return exact.has(word);
    const x = wordStem(word);
    if (stems.has(x) || prefixes.has(x)) return true;
    for (const cut of [1, 2]) if (x.length - cut >= 4 && stems.has(x.slice(0, x.length - cut))) return true;
    return false;
  };
}

/** Character trigrams of a text, normalized; a text under 3 characters is its own gram. */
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
const DUP_SIMILARITY = 0.85;
/** A note that says what one of `list` already says. */
const duplicateNote = (text, list) => arr(list).some((n) => n && diceSimilarity(text, n.text) >= DUP_SIMILARITY);

/**
 * A character's notes ranked for a scene: pinned first (newest first), then the rest by how much
 * of the scene they talk about (a word few notes use counts more: 10 * ln(1 + N / df)), an important
 * tag (+5; an everyday one -2) and recency (+3 for the newest, none past the last 20). A note that matches nothing can
 * still make it by tag and recency. Ties go to the newer note.
 */
export function rankNotes(list, sceneText) {
  const all = arr(list).filter(isObj);
  const pinned = all.filter((n) => noteRank(n) === 0).reverse();
  const rest = all.filter((n) => noteRank(n) !== 0);
  const scene = wordTokens(sceneText || "");
  const inScene = sceneMatcher(scene);
  const keys = new Map();
  const df = new Map();
  for (const n of rest) {
    const ks = unique(wordTokens(str(n.text)));
    keys.set(n, ks);
    for (const w of new Set(ks.map(wordStem))) df.set(w, (df.get(w) || 0) + 1);
  }
  const total = Math.max(1, rest.length);
  const scored = rest.map((n, i) => {
    let score = 0;
    if (scene.length) for (const k of keys.get(n)) if (inScene(k)) score += 10 * Math.log(1 + total / (df.get(wordStem(k)) || 1));
    if (n.tag === "important") score += 5;
    else if (n.tag === "everyday") score -= 2;
    score += 3 * Math.max(0, (20 - (rest.length - 1 - i)) / 20);
    return { n, i, score };
  });
  scored.sort((a, b) => b.score - a.score || b.i - a.i);
  return [...pinned, ...scored.map((x) => x.n)];
}
/** At most `limit` notes for a scene; pinned ones always stay, even past the limit. */
export function relevantNotes(list, sceneText, limit) {
  const ranked = rankNotes(list, sceneText);
  const pinned = ranked.filter((n) => noteRank(n) === 0).length;
  return ranked.slice(0, Math.max(pinned, limit));
}

// a user-supplied string must never become one of these object keys
const UNSAFE_KEYS = ["__proto__", "constructor", "prototype"];
const safeKey = (k) => typeof k === "string" && k !== "" && !UNSAFE_KEYS.includes(k);
const ownKey = (obj, k) => safeKey(k) && isObj(obj) && Object.prototype.hasOwnProperty.call(obj, k);
/** A copy of an object keyed by user strings, without the unsafe keys. */
const safeBag = (v) => {
  const out = {};
  if (isObj(v)) for (const [k, x] of Object.entries(v)) if (safeKey(k)) out[k] = x;
  return out;
};

const emptyOverlay = () => ({ v: 1, counter: 0, added: {}, edits: {}, threads: { added: [], edits: {}, dismissed: [], queued: [] } });
function normalizeOverlay(raw) {
  if (!isObj(raw)) return emptyOverlay();
  const t = isObj(raw.threads) ? raw.threads : {};
  const counter = num(raw.counter);
  return {
    ...raw,
    v: 1,
    counter: Number.isFinite(counter) ? Math.max(0, Math.trunc(counter)) : 0,
    added: safeBag(raw.added),
    edits: safeBag(raw.edits),
    threads: { ...t, added: arr(t.added), edits: safeBag(t.edits), dismissed: arr(t.dismissed).map(String).slice(-200), queued: arr(t.queued) },
  };
}
const loadOverlay = (fsx, chatId) => normalizeOverlay(readJson(fsx, NOTES_DIR + chatId + ".json", null));
const saveOverlay = (fsx, chatId, ov) => fsx.write(NOTES_DIR + chatId + ".json", JSON.stringify(ov, null, 2));

/**
 * The notebook as it counts: the active sensor notes with the user's edits applied, plus the
 * notes the user added. Retired ones go to `retired` (same shape). Notes are copies.
 */
export function effectiveNotebook(state, keys, ov) {
  const edits = isObj(ov && ov.edits) ? ov.edits : {};
  const live = {};
  const retired = {};
  const place = (name, n) => listIn(isObj(edits[n.id]) && edits[n.id].retired === true ? retired : live, name).push(n);
  for (const [name, notes] of Object.entries(activeNotebook(state, keys))) {
    for (const n0 of notes) {
      const e = isObj(edits[n0.id]) ? edits[n0.id] : null;
      const n = { ...n0 };
      if (e) {
        if (str(e.text) && cut(str(e.text), 300) !== n0.text) {
          n.text = cut(str(e.text), 300);
          n.edited = true;
        }
        if (NOTE_TAGS.includes(e.tag)) n.tag = e.tag;
        else if (e.tag === null) delete n.tag;
      }
      place(name, n);
    }
  }
  for (const [name, list] of Object.entries(isObj(ov && ov.added) ? ov.added : {})) {
    for (const a of arr(list)) {
      if (!isObj(a) || typeof a.id !== "string" || !str(a.text)) continue;
      const how = HOW_WORDS.includes(a.how) ? a.how : "saw";
      place(name, {
        id: a.id,
        text: cut(str(a.text), 300),
        how,
        from: null,
        ...(how === "heard" ? { believes: true } : {}),
        turn: Number.isFinite(num(a.turn)) ? num(a.turn) : null,
        src: "user",
        by: "user",
        ...(NOTE_TAGS.includes(a.tag) ? { tag: a.tag } : {}),
      });
    }
  }
  return { live, retired };
}

/** Threads as they count: the snapshot's threads with the user's edits, plus the ones the user added (by id, once). */
export function effectiveThreads(ov, base, turn) {
  const edits = isObj(ov && ov.threads && ov.threads.edits) ? ov.threads.edits : {};
  const fix = (t) => {
    const e = isObj(edits[t.id]) ? edits[t.id] : null;
    if (e && str(e.text)) t.text = cut(str(e.text), 300);
    // a quest the player reopened is open until the story settles it again after that (#701)
    const settledSince = e && e.status === "open" && t.status === "resolved" && Number.isFinite(num(e.at)) && num(t.resolvedAt) > num(e.at);
    if (e && !settledSince && (e.status === "open" || e.status === "resolved")) t.status = e.status;
    if (e && THREAD_KINDS.includes(e.kind)) t.kind = e.kind;
    if (e && e.parent !== undefined) {
      if (typeof e.parent === "string" && e.parent) t.parent = e.parent;
      else delete t.parent;
    }
    if (e && Number.isFinite(num(e.keptAt))) t.keptAt = num(e.keptAt);
    // proposals the owner accepted are the story's own threads, not "yours"
    if (/^ut\d+$/.test(String(t.id)) && !t.proposed) t.by = "user";
    return t;
  };
  const out = arr(base).filter(isObj).map((t) => fix({ ...t }));
  for (const a of arr(ov && ov.threads && ov.threads.added)) {
    if (!isObj(a) || typeof a.id !== "string" || !str(a.text) || out.some((t) => t.id === a.id)) continue;
    out.push(
      fix({
        id: a.id,
        text: cut(str(a.text), 300),
        ...(str(a.done) ? { done: cut(str(a.done), 200) } : {}),
        since: Number.isFinite(num(a.since)) ? num(a.since) : turn || 0,
        status: "open",
        ...(THREAD_KINDS.includes(a.kind) ? { kind: a.kind } : {}),
        ...(typeof a.parent === "string" && a.parent ? { parent: a.parent } : {}),
        ...(a.proposed ? { proposed: true } : {}),
      }),
    );
  }
  // a step lives under a main quest. While that is resolved the step goes with it (and comes back if the quest is
  // reopened); when the parent is gone or is no longer main, the step stands alone
  for (const t of out) {
    if (t.status !== "open" || !t.parent) continue;
    const p = out.find((x) => x.id === t.parent);
    if (p && !p.parent && questKind(p) === "main") {
      if (p.status !== "open") {
        t.status = "resolved";
        t.resolvedAt = Number.isFinite(num(p.resolvedAt)) ? num(p.resolvedAt) : turn || 0;
      }
    } else delete t.parent;
  }
  return out;
}

/**
 * What waits for the owner: the sensor's proposals (state) minus the ones answered (overlay), plus what the owner
 * queued by hand at a full limit. A "close" proposal for a thread that is no longer open is not shown.
 */
export function effectiveProposals(state, ov, threads) {
  const t = isObj(ov && ov.threads) ? ov.threads : {};
  const dismissed = arr(t.dismissed).map(String);
  const open = arr(threads).filter((x) => isObj(x) && x.status === "open");
  const out = [];
  for (const p of arr(state && state.proposals)) {
    if (!isObj(p) || typeof p.id !== "string" || dismissed.includes(p.id)) continue;
    if (p.type === "close") {
      const th = open.find((x) => x.id === p.threadId);
      if (th) out.push({ ...p, text: th.text, kind: questKind(th), ...(th.parent ? { parent: th.parent } : {}) });
    } else if (p.type === "open" && str(p.text)) out.push({ ...p, kind: THREAD_KINDS.includes(p.kind) ? p.kind : "side" });
  }
  for (const q of arr(t.queued)) {
    if (!isObj(q) || typeof q.id !== "string" || !str(q.text)) continue;
    out.push({ id: q.id, type: "open", why: "limit", by: "user", text: cut(str(q.text), 300), kind: THREAD_KINDS.includes(q.kind) ? q.kind : "side", ...(q.parent ? { parent: String(q.parent) } : {}), turn: num(q.turn) || 0 });
  }
  return out;
}

// ---------- quests (#117): a thread is main, side or everyday; a step has a main quest as parent ----------
export const THREAD_KINDS = ["main", "side", "everyday"];
/** "main", "side" or "everyday"; a thread with no kind (everything before quests) is a side quest. */
export const questKind = (t) => (isObj(t) && THREAD_KINDS.includes(t.kind) ? t.kind : "side");
const PROPOSALS_KEPT = 8;

/** What is open, counted the way the limits count it: main, side (steps and everyday are counted apart). */
function questCounts(threads) {
  const open = arr(threads).filter((t) => isObj(t) && t.status === "open");
  const steps = {};
  let main = 0;
  let side = 0;
  let everyday = 0;
  for (const t of open) {
    if (t.parent) steps[t.parent] = (steps[t.parent] || 0) + 1;
    else if (questKind(t) === "main") main += 1;
    else if (questKind(t) === "everyday") everyday += 1;
    else side += 1;
  }
  return { main, side, everyday, steps };
}

/** Is there room for a new open quest of this kind (a step: under this parent)? */
function questRoom(cfg, counts, kind, parent) {
  if (parent) return (counts.steps[parent] || 0) < maxStepsOf(cfg);
  if (kind === "main") return counts.main < maxMainOf(cfg);
  if (kind === "everyday") return true;
  return counts.side < maxThreadsOf(cfg);
}

/** The line the sensor reads: which limits stand and how full they are. */
function limitsLine(cfg, threads) {
  const c = questCounts(threads);
  return "Open thread limits: main " + c.main + "/" + maxMainOf(cfg) + ", side " + c.side + "/" + maxThreadsOf(cfg) + ", steps per main thread " + maxStepsOf(cfg) + " (everyday threads are not counted).";
}

/**
 * A quest text the sensor wrote as "goal | done when: condition" (#400), split: the goal is the text the Quests box
 * shows, the condition is kept as `done` and shown back to the sensor. A text without the marker is all goal.
 */
export function splitDone(raw) {
  const s = str(raw);
  const m = /^([\s\S]*?)\s*\|\s*done when\s*:\s*([\s\S]*)$/i.exec(s);
  return m && str(m[1]) ? { text: cut(str(m[1]), 300), done: cut(str(m[2]), 200) } : { text: cut(s, 300), done: "" };
}

/** A quest's text as the sensor wrote it: the goal, and its "done when" when it has one. */
const questText = (t) => t.text + (str(t.done) ? " | done when: " + str(t.done) : "");

/** One thread as the sensor reads it. */
function threadLabel(t) {
  const kind = t.parent ? "step of " + t.parent : questKind(t);
  return t.id + " [" + kind + "] \"" + questText(t) + "\"";
}

/** The newest active key that has a snapshot, searching keys[0..before). */
function nearestSnapshot(state, keys, before) {
  for (let i = before - 1; i >= 0; i--) if (state.snapshots[keys[i]]) return i;
  return -1;
}

// how far back the messages a snapshot read may start when the snapshot before it is gone
const READ_BACK = 12;

/** The first words of a message as a mark: a typing error fixed further on or a Continue keeps it, another swipe does not. */
const headSig = (m, n = 60) => {
  const t = str(m && m.text).replace(/\s+/g, " ").slice(0, n);
  return t.length + ":" + textSig([{ text: t }]);
};
const sameHead = (head, m) => headSig(m, Number(String(head).split(":")[0]) || 0) === head;

/** The messages (j, i] of the line that carry text: the texts a snapshot's sig is taken over. */
function lineRange(line, j, i) {
  const out = [];
  for (let k = j + 1; k <= i; k++) if (str(line[k].msg.text)) out.push(line[k].msg);
  return out;
}

/**
 * Does this snapshot's sig still describe the messages it read? Its range is the messages
 * after the snapshot before it, so the base is that snapshot — or, for the oldest one still
 * standing, nothing: the 40-snapshot cap may have dropped its base, and its sig may then
 * cover a shorter range, so a few shorter ranges are tried too, and the line start last.
 */
function sigStands(line, i, good, sig) {
  const starts = good >= 0 ? [good] : [];
  if (good < 0) {
    for (let j = i - 1; j >= Math.max(-1, i - READ_BACK); j--) starts.push(j);
    if (starts[starts.length - 1] > -1) starts.push(-1);
  }
  for (const j of starts) if (textSig(lineRange(line, j, i)) === sig) return true;
  return false;
}

/**
 * Does this snapshot still describe the line? A snapshot records the key it was computed from
 * (`base`, null = the line start): that must be the standing snapshot just before it, or, when
 * the 40-snapshot cap dropped that one, a key still on the line with no snapshot of its own; and
 * its sig must match the messages between them. A snapshot from before `base` was recorded falls
 * back to the sig check alone (sigStands). Snapshots off the line (another swipe, an abandoned
 * branch) are not judged: they are kept, so swiping back costs no call, and they are judged by
 * the same rule if they come back on the line.
 */
function snapStands(state, line, index, i, good, snap) {
  if (!("base" in snap)) return sigStands(line, i, good, snap.sig);
  const b = snap.base === null ? -1 : index.has(snap.base) ? index.get(snap.base) : -2;
  if (b === -2 || b >= i) return false;
  if (b !== good && !(b > good && !state.snapshots[line[b].key])) return false;
  return textSig(lineRange(line, b, i)) === snap.sig;
}

/**
 * Where the active line has to be read again: the first snapshot on it that no longer stands (an
 * earlier edit, a Continue, a deleted message, another swipe of an earlier message) and every one
 * after it were computed from text that is gone. Returns the index of the last snapshot that still
 * stands (the base to read from) and whether anything has to be dropped at all.
 */
function standingFrom(state, line) {
  const index = new Map(line.map((l, i) => [l.key, i]));
  let good = -1;
  for (let i = 0; i < line.length; i++) {
    const snap = state.snapshots[line[i].key];
    if (!snap) continue;
    // a snapshot made before sigs existed is never re-sensed
    if (typeof snap.sig !== "string" || snapStands(state, line, index, i, good, snap)) good = i;
    else return { good, cut: true, at: i };
  }
  return { good, cut: false };
}

/** The snapshots to drop: every one on the line after the base. */
function dropAfter(state, line, good) {
  const out = [];
  line.forEach((l, i) => {
    if (i > good && state.snapshots[l.key]) out.push(l.key);
  });
  return out;
}

// ---------- config ----------
const DEFAULT_CONFIG = {
  sensorModel: "",
  // max_tokens of the sensor call and of the soul rating call
  sensorMaxTokens: 3000,
  // open threads at most (the user's own count too); and: every N turns the sensor is asked about old threads (0 = never)
  maxThreads: 3,
  threadCheckEvery: 5,
  // quests (#117): open main quests, open steps under one main quest, turns an everyday quest lives (0 = never closed),
  // and thread checks without change before the owner is asked to close one (0 = never asked)
  maxMain: 1,
  maxSteps: 6,
  // open everyday quests at most (the oldest end first)
  maxEveryday: 10,
  everydayTurns: 8,
  retireAfter: 3,
  // notes older than this many turns leave the insert (pinned ones stay); Litopys keeps the important ones as facts
  noteAgeTurns: 30,
  // only the parts of the sensor prompt the user changed: { key: text }
  sensorParts: {},
  mode: "sensor",
  families: { trust: true, warmth: true, power: true, body: true, conflict: true, care: true, knowledge: true },
  injection: { enabled: true, maxTokens: 300 },
  // what characters said (#98): how many strong statements a turn may add, and whether they go into the reply prompt
  said: { perTurn: 1, inject: true },
  // the character journal (Dashboard): a thought and people lines from the sensor; on = asked for and kept, inject = in the reply prompt,
  // thoughtTurns = turns a thought stays fresh, maxTokens = the budget per focused character in the reply prompt
  journal: { on: true, inject: true, thoughtTurns: 3, maxTokens: 120 },
  // a character's own plans (#573): the sensor keeps them and the reply carries them; off until the owner decides. scope = "focus" (the speaker or up to three people the
  // turn is about) or "present"; todayTurns / weekTurns = turns a plan may be left alone before it moves down a horizon / ends as stale
  // stuck: what happens to a plan the Plan check found unchanged `retireAfter` times: "ask" the player in the Own plans box, or "drop" it
  agenda: { on: false, scope: "focus", todayTurns: 8, weekTurns: 30, stuck: "ask" },
  // where everyone stands, the objects in the scene and what is worn or held (#185): whether the reply prompt carries it
  layout: { inject: true },
  // the bond line (the constellation said to the reply model, with its tails); always on unless switched off
  bond: { inject: true },
  // a check of replies for a character acting on a secret it does not know (#184 P3): on, a quiet badge under the reply
  leakCheck: true,
  catchUp: true,
  // rate a card's main characters by itself when it has no soul yet
  autoSoul: true,
  debug: false,
};

const maxTokensOf = (cfg) => {
  const n = num(cfg && cfg.sensorMaxTokens);
  return Number.isFinite(n) ? clamp(Math.round(n), 1000, 8000) : DEFAULT_CONFIG.sensorMaxTokens;
};

/** A prompt as the user would see it changed: whitespace does not count. */
const promptKey = (s) => String(s || "").replace(/\s+/g, " ").trim();
const isDefaultPrompt = (key, text) =>
  !promptKey(text) || [DEFAULT_PROMPTS[key], ...PAST_DEFAULT_PROMPTS[key]].some((d) => promptKey(d) === promptKey(text));

// A part of the sensor prompt equal to the default of today or of any past version is not the user's own: it follows
// the default. Without the past ones, a settings page left open across an update saved the old Threads part (#400)
// and kept that user on the old quest rules for good.
let PAST_SENSOR_PARTS = null;
const isDefaultPart = (key, text) => {
  if (promptKey(text) === promptKey(DEFAULT_SENSOR_PARTS[key])) return true;
  if (!PAST_SENSOR_PARTS) PAST_SENSOR_PARTS = PAST_DEFAULT_PROMPTS.sensor.map(splitSensor);
  return PAST_SENSOR_PARTS.some((p) => typeof p[key] === "string" && promptKey(p[key]) === promptKey(text));
};

/** config.json as stored, minus prompts that are a default (so they follow it). */
function storedConfig(fsx) {
  const raw = readJson(fsx, CONFIG_FILE, null);
  const cfg = isObj(raw) ? { ...raw } : {};
  for (const key of PROMPT_KEYS) if (typeof cfg[key] !== "string" || isDefaultPrompt(key, cfg[key])) delete cfg[key];
  // a changed part is kept; a part equal to its default, empty, or unknown is not
  const parts = {};
  if (isObj(cfg.sensorParts)) {
    for (const part of SENSOR_PARTS) {
      const v = cfg.sensorParts[part.key];
      if (typeof v === "string" && v.trim() && !isDefaultPart(part.key, v)) parts[part.key] = v;
    }
  }
  if (Object.keys(parts).length) cfg.sensorParts = parts;
  else delete cfg.sensorParts;
  return cfg;
}

export const mergeConfig = (stored) => ({
  ...DEFAULT_CONFIG,
  ...DEFAULT_PROMPTS,
  ...stored,
  sensorParts: isObj(stored.sensorParts) ? stored.sensorParts : {},
  families: { ...DEFAULT_CONFIG.families, ...(isObj(stored.families) ? stored.families : {}) },
  injection: { ...DEFAULT_CONFIG.injection, ...(isObj(stored.injection) ? stored.injection : {}) },
  said: { ...DEFAULT_CONFIG.said, ...(isObj(stored.said) ? stored.said : {}) },
  journal: { ...DEFAULT_CONFIG.journal, ...(isObj(stored.journal) ? stored.journal : {}) },
  layout: { ...DEFAULT_CONFIG.layout, ...(isObj(stored.layout) ? stored.layout : {}) },
  agenda: { ...DEFAULT_CONFIG.agenda, ...(isObj(stored.agenda) ? stored.agenda : {}) },
  bond: { ...DEFAULT_CONFIG.bond, ...(isObj(stored.bond) ? stored.bond : {}) },
});
export const saidPerTurnOf = (cfg) => clamp(Math.round(num(cfg && cfg.said && cfg.said.perTurn)) || DEFAULT_CONFIG.said.perTurn, 1, 4);
/** The journal is on unless the config says off (a chat without the setting is on). */
export const journalOnOf = (cfg) => !(cfg && isObj(cfg.journal) && cfg.journal.on === false);
export const journalInjectOf = (cfg) => !(cfg && isObj(cfg.journal) && cfg.journal.inject === false);
export const thoughtTurnsOf = (cfg) => {
  const n = num(cfg && cfg.journal && cfg.journal.thoughtTurns);
  return Number.isFinite(n) ? clamp(Math.round(n), 1, 10) : DEFAULT_CONFIG.journal.thoughtTurns;
};
export const journalTokensOf = (cfg) => {
  const n = num(cfg && cfg.journal && cfg.journal.maxTokens);
  return Number.isFinite(n) ? clamp(Math.round(n), 40, 400) : DEFAULT_CONFIG.journal.maxTokens;
};
const loadConfig = (fsx) => mergeConfig(storedConfig(fsx));
const customPrompts = (fsx) => {
  const stored = storedConfig(fsx);
  return PROMPT_KEYS.filter((key) => key in stored || (key === "sensor" && isObj(stored.sensorParts)));
};
const wholeSensorCustom = (cfg) => !!cfg && typeof cfg.sensor === "string" && !isDefaultPrompt("sensor", cfg.sensor);
export const promptOf = (key, cfg) => {
  if (key === "sensor" && !wholeSensorCustom(cfg)) return sensorFromParts(cfg && cfg.sensorParts);
  return cfg && typeof cfg[key] === "string" && !isDefaultPrompt(key, cfg[key]) ? cfg[key] : DEFAULT_PROMPTS[key];
};

const noteAgeOf = (cfg) => {
  const n = num(cfg && cfg.noteAgeTurns);
  return Number.isFinite(n) ? clamp(Math.round(n), 5, 500) : DEFAULT_CONFIG.noteAgeTurns;
};
const maxThreadsOf = (cfg) => {
  const n = num(cfg && cfg.maxThreads);
  return Number.isFinite(n) ? clamp(Math.round(n), 1, 20) : DEFAULT_CONFIG.maxThreads;
};
const threadCheckOf = (cfg) => {
  const n = num(cfg && cfg.threadCheckEvery);
  return Number.isFinite(n) ? clamp(Math.round(n), 0, 50) : DEFAULT_CONFIG.threadCheckEvery;
};
const cfgInt = (cfg, key, lo, hi) => {
  const n = num(cfg && cfg[key]);
  return Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : DEFAULT_CONFIG[key];
};
// the most a person may ask for: 10 main quests, 20 side and 20 everyday ones; steps have no real ceiling (1000 only keeps the file sane)
const maxMainOf = (cfg) => cfgInt(cfg, "maxMain", 1, 10);
const maxStepsOf = (cfg) => cfgInt(cfg, "maxSteps", 1, 1000);
const maxEverydayOf = (cfg) => cfgInt(cfg, "maxEveryday", 1, 20);
const everydayTurnsOf = (cfg) => cfgInt(cfg, "everydayTurns", 0, 30);
const retireAfterOf = (cfg) => cfgInt(cfg, "retireAfter", 0, 10);

function parseBool(v) {
  if (v === true || v === false) return v;
  const s = String(v).trim().toLowerCase();
  if (["true", "on", "yes", "1"].includes(s)) return true;
  if (["false", "off", "no", "0"].includes(s)) return false;
  return undefined;
}

/** What differs from the defaults, as the next stored config. */
function nextConfig(stored, b) {
  const next = { ...stored };
  const put = (key, value, dflt) => {
    if (JSON.stringify(value) === JSON.stringify(dflt)) delete next[key];
    else next[key] = value;
  };
  if (b.sensorModel !== undefined) put("sensorModel", typeof b.sensorModel === "string" ? b.sensorModel.trim().slice(0, 160) : "", DEFAULT_CONFIG.sensorModel);
  if (Number.isFinite(num(b.sensorMaxTokens))) put("sensorMaxTokens", maxTokensOf(b), DEFAULT_CONFIG.sensorMaxTokens);
  if (Number.isFinite(num(b.maxThreads))) put("maxThreads", maxThreadsOf(b), DEFAULT_CONFIG.maxThreads);
  if (Number.isFinite(num(b.noteAgeTurns))) put("noteAgeTurns", noteAgeOf(b), DEFAULT_CONFIG.noteAgeTurns);
  if (Number.isFinite(num(b.threadCheckEvery))) put("threadCheckEvery", threadCheckOf(b), DEFAULT_CONFIG.threadCheckEvery);
  if (Number.isFinite(num(b.maxMain))) put("maxMain", maxMainOf(b), DEFAULT_CONFIG.maxMain);
  if (Number.isFinite(num(b.maxSteps))) put("maxSteps", maxStepsOf(b), DEFAULT_CONFIG.maxSteps);
  if (Number.isFinite(num(b.maxEveryday))) put("maxEveryday", maxEverydayOf(b), DEFAULT_CONFIG.maxEveryday);
  if (Number.isFinite(num(b.everydayTurns))) put("everydayTurns", everydayTurnsOf(b), DEFAULT_CONFIG.everydayTurns);
  if (Number.isFinite(num(b.retireAfter))) put("retireAfter", retireAfterOf(b), DEFAULT_CONFIG.retireAfter);
  if (isObj(b.sensorParts)) {
    const sp = { ...(isObj(next.sensorParts) ? next.sensorParts : {}) };
    for (const part of SENSOR_PARTS) {
      const v = b.sensorParts[part.key];
      if (typeof v !== "string") continue;
      if (!v.trim() || isDefaultPart(part.key, v)) delete sp[part.key];
      else sp[part.key] = v.slice(0, 4000);
    }
    put("sensorParts", sp, {});
  }
  if (b.mode === "sensor" || b.mode === "fast" || b.mode === "manual") put("mode", b.mode, DEFAULT_CONFIG.mode);
  if (parseBool(b.leakCheck) !== undefined) put("leakCheck", parseBool(b.leakCheck), DEFAULT_CONFIG.leakCheck);
  if (parseBool(b.catchUp) !== undefined) put("catchUp", parseBool(b.catchUp), DEFAULT_CONFIG.catchUp);
  if (parseBool(b.autoSoul) !== undefined) put("autoSoul", parseBool(b.autoSoul), DEFAULT_CONFIG.autoSoul);
  if (parseBool(b.debug) !== undefined) put("debug", parseBool(b.debug), DEFAULT_CONFIG.debug);
  if (isObj(b.families)) {
    const fam = { ...(isObj(next.families) ? next.families : {}) };
    for (const [k, v] of Object.entries(b.families)) {
      if (!VOCAB_FAMILY.test(k) || parseBool(v) === undefined) continue;
      if (parseBool(v) === true) delete fam[k];
      else fam[k] = false;
    }
    put("families", fam, {});
  }
  if (isObj(b.injection)) {
    const inj = { ...(isObj(next.injection) ? next.injection : {}) };
    if (parseBool(b.injection.enabled) !== undefined) inj.enabled = parseBool(b.injection.enabled);
    if (Number.isFinite(num(b.injection.maxTokens))) inj.maxTokens = clamp(Math.round(num(b.injection.maxTokens)), 50, 2000);
    for (const k of Object.keys(inj)) if (inj[k] === DEFAULT_CONFIG.injection[k]) delete inj[k];
    put("injection", inj, {});
  }
  if (isObj(b.said)) {
    const sd = { ...(isObj(next.said) ? next.said : {}) };
    if (Number.isFinite(num(b.said.perTurn))) sd.perTurn = clamp(Math.round(num(b.said.perTurn)), 1, 4);
    if (parseBool(b.said.inject) !== undefined) sd.inject = parseBool(b.said.inject);
    for (const k of Object.keys(sd)) if (sd[k] === DEFAULT_CONFIG.said[k]) delete sd[k];
    put("said", sd, {});
  }
  if (isObj(b.journal)) {
    const jo = { ...(isObj(next.journal) ? next.journal : {}) };
    if (parseBool(b.journal.on) !== undefined) jo.on = parseBool(b.journal.on);
    if (parseBool(b.journal.inject) !== undefined) jo.inject = parseBool(b.journal.inject);
    if (Number.isFinite(num(b.journal.thoughtTurns))) jo.thoughtTurns = thoughtTurnsOf({ journal: b.journal });
    if (Number.isFinite(num(b.journal.maxTokens))) jo.maxTokens = journalTokensOf({ journal: b.journal });
    for (const k of Object.keys(jo)) if (jo[k] === DEFAULT_CONFIG.journal[k]) delete jo[k];
    put("journal", jo, {});
  }
  if (isObj(b.agenda)) {
    const ag = { ...(isObj(next.agenda) ? next.agenda : {}) };
    if (parseBool(b.agenda.on) !== undefined) ag.on = parseBool(b.agenda.on);
    if (b.agenda.scope === "focus" || b.agenda.scope === "present") ag.scope = b.agenda.scope;
    if (Number.isFinite(num(b.agenda.todayTurns))) ag.todayTurns = agendaTodayOf({ agenda: b.agenda });
    if (Number.isFinite(num(b.agenda.weekTurns))) ag.weekTurns = agendaWeekOf({ agenda: b.agenda });
    if (b.agenda.stuck === "ask" || b.agenda.stuck === "drop") ag.stuck = b.agenda.stuck;
    for (const k of Object.keys(ag)) if (ag[k] === DEFAULT_CONFIG.agenda[k]) delete ag[k];
    put("agenda", ag, {});
  }
  if (isObj(b.layout)) {
    const lo = { ...(isObj(next.layout) ? next.layout : {}) };
    if (parseBool(b.layout.inject) !== undefined) lo.inject = parseBool(b.layout.inject);
    for (const k of Object.keys(lo)) if (lo[k] === DEFAULT_CONFIG.layout[k]) delete lo[k];
    put("layout", lo, {});
  }
  if (isObj(b.bond)) {
    const bo = { ...(isObj(next.bond) ? next.bond : {}) };
    if (parseBool(b.bond.inject) !== undefined) bo.inject = parseBool(b.bond.inject);
    for (const k of Object.keys(bo)) if (bo[k] === DEFAULT_CONFIG.bond[k]) delete bo[k];
    put("bond", bo, {});
  }
  for (const key of PROMPT_KEYS) {
    if (typeof b[key] !== "string") continue;
    if (isDefaultPrompt(key, b[key])) delete next[key];
    else next[key] = b[key].slice(0, 8000);
  }
  return next;
}

function writeConfig(fsx, next) {
  if (Object.keys(next).length === 0 && readJson(fsx, CONFIG_FILE, null) === null) return;
  fsx.write(CONFIG_FILE, JSON.stringify(next, null, 2));
}

// ---------- sensor input ----------

/** One line per enabled family: `family: id - meaning; ...`. */
function vocabularyText(vocab, cfg) {
  const byFamily = {};
  for (const e of Object.values(vocab)) listIn(byFamily, e.family).push(e);
  const order = unique([...FAMILIES, ...Object.keys(byFamily).filter((f) => f !== "other"), "other"]).filter((f) => byFamily[f] && (f === "other" || cfg.families[f] !== false));
  return order
    .map((f) => (f === "other" ? "other: anything else" : f + ": " + byFamily[f].map((e) => e.id + (e.meaning ? " - " + e.meaning : "")).join("; ")))
    .join("\n");
}

/** A line taken out of a sensor text (a user-edited text may not have it at all). */
const withoutLine = (text, line) => String(text).split("\n").filter((l) => l !== line).join("\n");
/** The sensor text as asked: with the journal off, its two rule lines are left out. */
const journalFree = (cfg, text) => (journalOnOf(cfg) ? text : withoutLine(withoutLine(text, JOURNAL_THOUGHT_RULE), JOURNAL_PEOPLE_RULE));
/** The output shape as asked: without thought and people when the journal is off. */
const shapeFor = (cfg) => (journalOnOf(cfg) ? OUTPUT_SHAPE : OUTPUT_SHAPE_NO_JOURNAL);

/**
 * The user's character away from the scene: told to the sensor after the output shape, in code, so a
 * saved copy of the default prompt (or its parts) does not need a new past default to learn it.
 */
export const USER_GONE_RULE =
  "userGone: when the new messages show the user's character leave the scene and the story stays with the others (they walk away, hang up, go to another place without them), a few words on where to (\"to class\"). \"\" once the user's character is back with the others, or when the story follows them. Leave it out when that did not change.";

/**
 * The Language rule again, at the end of the sensor's system prompt (#576). The rule sits at the top of a long prompt; on a live
 * Russian chat GLM 5.3 lost it after ten turns and wrote outfit, mood and thread text in Russian (83 values in 20 turns), and with
 * this line it wrote none. Added in code, like USER_GONE_RULE, and only when the prompt carries the default English rule, so a
 * user who rewrote the Language rule is not contradicted.
 */
export const LANGUAGE_REMINDER =
  "Language, once more: every text value in English (outfit, holding, mood, condition, place, thread text), whatever language the story is written in; only thought and people lines are in the story language; names exactly as the story spells them.";
const ENGLISH_RULE = "Write every text value in English, whatever language the story is written in.";

export function sensorSystem(cfg, vocab, more = "") {
  const prompt = journalFree(cfg, promptOf("sensor", cfg));
  return (
    prompt +
    "\n\nEvent vocabulary\n" + vocabularyText(vocab, cfg) +
    "\n\nOutput shape\n" + shapeFor(cfg) +
    "\nLeave out any key the new messages give nothing for. date: only a whole date the text states (day, month and year), never a guess.\n" + USER_GONE_RULE + agendaRule(cfg) + more +
    (prompt.includes(ENGLISH_RULE) ? "\n" + LANGUAGE_REMINDER : "")
  );
}

// ---------- watched happenings: secret lorebook entries that open on an event ----------
const WATCH_MAX = 8;
const WATCH_TEXT_MAX = 160;
/**
 * The secret entries of this chat's books that name a happening (`secret.happens`) and have not been marked as happened
 * yet: [{ id: "<bookId>#<uid>", text }], at most WATCH_MAX. Nothing is read, asked or sent for a chat with none.
 */
export function watchedHappenings(fsx, meta, state) {
  const bookIds = unique([...arr(meta && meta.lorebookIds), ...(meta && typeof meta.worldBookId === "string" ? [meta.worldBookId] : [])]).filter((id) => typeof id === "string" && CHAT_ID.test(id));
  if (!bookIds.length) return [];
  const done = new Set();
  for (const s of Object.values(isObj(state && state.snapshots) ? state.snapshots : {})) for (const id of arr(isObj(s) ? s.happened : null)) done.add(str(id));
  const out = [];
  for (const bookId of bookIds) {
    const book = readJson(fsx, "lorebooks/" + bookId + ".json", null);
    if (!isObj(book)) continue;
    for (const e of arr(book.entries)) {
      if (!isObj(e) || e.enabled === false || !isObj(e.secret) || !Number.isFinite(e.uid)) continue;
      const text = cut(str(e.secret.happens).replace(/\s+/g, " "), WATCH_TEXT_MAX);
      const id = (str(book.id) || bookId) + "#" + e.uid;
      if (text && !done.has(id)) out.push({ id, text });
      if (out.length >= WATCH_MAX) return out;
    }
  }
  return out;
}

/** The sensor's extra instruction for the watched happenings (empty when there are none). */
export function watchText(watch) {
  if (!arr(watch).length) return "";
  return (
    "\n\nWatched happenings\nAdd one more key to the JSON: \"happened\", an array of the ids below. Put in it the id of each happening that clearly took place " +
    "in the new messages, as something that was done or that occurred in the story: not mentioned, wished for, planned, feared, joked about or denied. " +
    "An empty array when none did. Never guess.\n" +
    watch.map((w) => "- " + w.id + ": " + w.text).join("\n")
  );
}

function clockLine(c, cal) {
  // a time worked out from the part of the day is not shown as a fact: the sensor would copy it as "stated"
  const exact = c.time && c.approx !== true;
  const when = exact ? c.time + (c.band ? " (" + c.band + ")" : "") : c.band ? cap1(c.band) : "";
  const date = dateTextOf(cal, c.day);
  return (when ? when + ", day " : "Day ") + c.day + (date ? " (" + date + ")" : "") + ".";
}

const objectText = (o) => o.item + (o.where ? " (" + o.where + ")" : "");

/**
 * The people lines of the Previous state: each present character's view of the player and of the others present.
 * Never a thought: the sensor must not see the last one, or it would copy it (docs/DATA-FORMATS.md, "The character journal").
 */
function journalPreviousLines(ctx, B) {
  const gone = arr(ctx.drop);
  const eff = effectiveJournal(ctx.state, arr(ctx.line).map((l) => l.key).filter((k) => !gone.includes(k)));
  const present = arr(B.present);
  const me = String(ctx.userName || "").toLowerCase();
  const out = [];
  for (const name of present) {
    for (const j of arr(eff[name])) {
      const about = j.about.toLowerCase();
      if (about !== me && !present.some((p) => String(p).toLowerCase() === about)) continue;
      out.push(name + "'s view of " + j.about + ": " + j.text.replace(/[.!?]+$/, "") + ".");
    }
  }
  return out;
}

/** What the character cards say two people of the scene are to each other, while it stands (#706): the sensor is not to guess it anew. */
function cardPairLines(B) {
  const here = arr(B.present);
  const rows = arr(B.edges)
    .filter((e) => fromCard(e) && here.includes(e.from) && here.includes(e.to))
    .slice(0, 12)
    .map((e) => e.to + " is " + e.from + "'s " + (str(e.role) || pairCleanTies(e.ties).map((t) => t.label || t.type).join(", ")));
  return rows.length ? ["Stated by their character cards, true until the story itself changes it (then name what happened in pairEvents): " + rows.join("; ") + "."] : [];
}

/** How many characters outside the scene still get their items listed for the sensor (the ones whose clothes came up last). */
const AWAY_LISTED = 3;
function previousStateText(ctx) {
  const B = ctx.base && ctx.base.snap;
  if (!B) return "Previous state\n(none: this is the start)\n" + limitsLine(ctx.cfg, []);
  const who = { user: ctx.userName, their: "their", self: "themself" };
  const lines = [clockLine(B.clock || {}, ctx.state ? calendarOn(ctx.state, arr(ctx.line).map((l) => l.key)) : null)];
  const scene = [lockedPlaceOf(ctx.state) || (B.clock && B.clock.place), B.clock && B.clock.weather].filter(Boolean).join("; ");
  if (scene) lines.push(scene + "." + (lockedPlaceOf(ctx.state) ? " (The player locked the place: leave \"place\" out.)" : ""));
  if (B.scene && B.scene.direction) lines.push("Scene kind: " + sceneKind(B.scene) + (B.scene.before ? " (before it: " + (B.scene.beforeKind || DIRECTION_KIND[B.scene.before] || B.scene.before) + ")" : "") + ".");
  lines.push("Present: " + arr(B.present).join(", ") + ".");
  for (const name of arr(B.present)) {
    const c = B.chars && B.chars[name];
    if (!c) continue;
    const fresh = DISPOSITION.every((s) => !c.stats[s]);
    const phrases = fresh ? [] : DISPOSITION.map((s) => tierPhrase(s, c.stats[s], who)).filter(Boolean);
    let line = name + " toward " + ctx.userName + ": " + (fresh ? "no history yet" : phrases.length ? phrases.join("; ") : "no strong feelings yet") + ".";
    if (c.mood) line += " Mood: " + c.mood + ".";
    if (c.condition && Number.isFinite(c.conditionTurn)) line += " Condition: " + c.condition + ".";
    // what the character holds and wears, each item with its id: the sensor refers to the ids (#236)
    const its = itemsOf(c);
    const listing = (kind) => its.filter((x) => x.kind === kind).map(listedItem).join("; ");
    if (listing("hold")) line += " Holding: " + listing("hold") + ".";
    if (listing("wear")) line += " Wearing: " + listing("wear") + ".";
    // nothing recorded yet: say how to report it, or the sensor skips a garment that is merely worn
    else if (!c.outfitSet) line += " Wearing: nothing recorded yet, so report in outfit any garment the new messages show on " + name + ", not only a change.";
    if (c.at) line += " At: " + c.at + ".";
    lines.push(line);
  }
  // someone who is out of the scene but whose clothes and things are recorded: without their ids a character who comes back
  // is reported in words, and other words for the same garment made a second cardigan and a second top
  const away = Object.keys(isObj(B.chars) ? B.chars : {})
    .filter((n) => !arr(B.present).includes(n) && itemsOf(B.chars[n]).length)
    .sort((a, b) => (Number(B.chars[b].shownTurn) || 0) - (Number(B.chars[a].shownTurn) || 0))
    .slice(0, AWAY_LISTED);
  for (const name of away) {
    const its = itemsOf(B.chars[name]);
    const listing = (kind) => its.filter((x) => x.kind === kind).map(listedItem).join("; ");
    lines.push(name + " (not in the scene before; if the new messages show them, these are their things, report them by these ids):" + (listing("hold") ? " Holding: " + listing("hold") + "." : "") + (listing("wear") ? " Wearing: " + listing("wear") + "." : ""));
  }
  if (Object.values(isObj(B.chars) ? B.chars : {}).some((c) => itemsOf(c).some((i) => i.lock))) lines.push("(locked) = the player keeps this garment as it is: report no change of it, and nothing worn in its place.");
  // the user's character away: the sensor is told, so it can say when they are back ("" in userGone)
  if (str(B.userGone)) lines.push(ctx.userName + ": not in the scene (left " + B.userGone + ").");
  if (isObj(B.layout)) {
    if (B.layout.userAt && !str(B.userGone)) lines.push(ctx.userName + ": " + B.layout.userAt + ".");
    if (arr(B.layout.objects).length) lines.push("Objects here: " + B.layout.objects.map((o) => (o.id ? o.id + " " : "") + objectText(o)).join("; ") + ".");
  }
  if (journalOnOf(ctx.cfg)) lines.push(...journalPreviousLines(ctx, B));
  lines.push(...cardPairLines(B));
  lines.push(...agendaPreviousLines(ctx, B));
  lines.push(...agreementLines(ctx, B));
  const open = arr(ctx.threads).filter((t) => t.status === "open");
  if (open.length) lines.push("Open threads: " + open.map(threadLabel).join(", "));
  lines.push(limitsLine(ctx.cfg, ctx.threads));
  return "Previous state\n" + lines.join("\n");
}

function noteLine(n) {
  return n.id + " " + n.how + (n.how === "heard" && n.from ? " from " + n.from : "") + ": " + n.text + (n.by === "user" ? " (written by the user)" : "");
}

const BELIEF_ID = /^(s\d+)~(.+)$/;

/**
 * The lies a character was told and still takes as true, as notebook lines the sensor can read: `s3~Bren heard from
 * Ada: text (untrue; Bren does not know)`. Retiring that id ends the belief (`applyBeliefEnd`). Newest five.
 */
function believedLines(ctx, name, gone) {
  const keys = ctx.line.map((l) => l.key).filter((k) => !arr(gone).includes(k));
  const out = [];
  for (const [liar, list] of Object.entries(effectiveSaid(ctx.state, keys, ctx.overlay))) {
    for (const s of arr(list)) if (liar !== name && arr(s.believers).includes(name)) out.push(s.id + "~" + name + " heard from " + liar + ": " + s.text + " (untrue; " + name + " does not know)");
  }
  return out.slice(-5);
}

function notebookTexts(ctx) {
  // the notes the dropped snapshots wrote are gone: the sensor must not read them as live
  const gone = arr(ctx.drop);
  const live = effectiveNotebook(ctx.state, ctx.line.map((l) => l.key).filter((k) => !gone.includes(k)), ctx.overlay).live;
  const B = ctx.base && ctx.base.snap;
  const out = [];
  const news = arr(ctx.newMsgs).map((m) => str(m && m.text)).join("\n");
  for (const name of B ? arr(B.present) : ctx.characters) {
    const list = live[name] || [];
    // the 8 newest, and of the older ones the 12 that matter most to the new messages
    const newest = list.slice(-8);
    const older = rankNotes(list.slice(0, Math.max(0, list.length - 8)), news).slice(0, 12);
    const keep = new Set([...newest, ...older].map((n) => n.id));
    const notes = list.filter((n) => keep.has(n.id));
    // a lie they were told and still believe (#184 P4): listed so the sensor can retire it when the truth comes out
    const lines = [...notes.map(noteLine), ...believedLines(ctx, name, gone)];
    if (lines.length) out.push("Notebook of " + name + "\n" + lines.join("\n"));
  }
  return out;
}

/**
 * The regex scripts of "regex/", parsed (a script that does not parse is left out). One host call for all of them when the engine has
 * `fs.readMany` (Molfar.Vertep#432: 161 scripts read one call each cost about half a second a pass; one call costs 35 ms), else one
 * call each, as before.
 */
function readRegexFilesR(fsx, names) {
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
    found = readRegexFilesR(fsx, fsx.list("regex").filter((f) => f.endsWith(".json")));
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

const cutMiddle = (s, max) => (s.length <= max ? s : s.slice(0, Math.floor((max - 3) / 2)) + " … " + s.slice(s.length - Math.floor((max - 3) / 2)));

// The sensor reads the new messages whole when they fit (#236): the old 1500-character cut per message threw away
// 70-80 percent of a long reply, and with it the clothes, the kiss, the move that the middle held. The block has one
// budget; a short message takes what it needs and the long ones share the rest (a "water level"), never below the floor.
const SENSOR_TEXT_MAX = 12000;
const SENSOR_MSG_FLOOR = 1500;

/** The longest a message may be so that the messages together fit the budget: short ones keep all, long ones share what is left. */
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

/** The "New messages" lines (a reply without the blocks a preset hides, when `view` is given), and whether the budget dropped earlier ones. */
function newMessagesBody(msgs, view) {
  const items = msgs.map((m) => ({ who: m.role === "user" ? "user" : str(m.name) || m.role || "narrator", text: String(view ? view(String(m.text), m.role) : m.text).trim() }));
  const cap = fairCap(items.map((i) => i.text.length), SENSOR_TEXT_MAX, SENSOR_MSG_FLOOR);
  const body = items.map((i) => "[" + i.who + "] " + cutMiddle(i.text, cap)).join("\n");
  return { body, trimmed: body.length > SENSOR_TEXT_MAX };
}

function newMessagesText(msgs, view) {
  return "New messages\n" + newMessagesBody(msgs, view).body.slice(-SENSOR_TEXT_MAX);
}

// ---------- word scan of the new messages (#236) ----------
// The sensor model skips what it is not pointed at: a skirt named in passing in the middle of a long reply never reached
// the Dashboard. Code reads the whole reply first, finds the sentences that look like clothing, a dressing action or
// physical contact, and hands them to the sensor as hints ("check this one"). A hint is never a fact: the model decides
// and writes the exact value. The word lists are plain data in any language; a language with no words simply gets no hints.
// Entry forms: "skirt" = a stem (any word that starts with it and has up to 4 more letters, for endings); "top!" = that
// word alone (or with s/es), for short words; an entry with a space or a hyphen is a phrase; a CJK entry matches anywhere.
// A user's data/dashboard/lexicon.json adds words ({ "wear": [...], "touch": [...] }) or switches the scan off ({ "off": true }).
// lexicon:start (words of many languages: data, the one place the plugin source may hold other scripts)
export const DEFAULT_LEXICON = {
  wear: [
    // en
    "dress", "skirt", "shirt", "blouse", "jacket", "coat!", "sweater", "jumper!", "hoodie", "cardigan", "jeans!", "pants!", "trousers", "shorts!", "stocking", "tights!", "socks!", "sock!", "sneaker", "trainer", "shoe", "boot!", "boots!", "heels!", "sandal", "slipper", "bra!", "panties!", "underwear", "lingerie", "bikini", "swimsuit", "uniform", "kimono", "robe!", "towel!", "pajama", "nightgown", "scarf!", "scarves", "hat!", "glove", "belt!", "necklace", "bracelet", "earring", "ribbon", "hairpin", "hair clip", "barrette", "choker", "collar!", "glasses!", "apron", "leggings", "hair tie", "bandana", "cloak", 
    "gown", "tunic", "corset", "bodice", "cape!", "vest!", "veil", "shawl", "mantle", "blazer", "suit!", "tie!", "nightie", "negligee", "chemise",
    "мантия", "мантию", "туник", "корсет", "вуаль", "накидк", "капюшон", "жилет", "пиджак", "костюм", "пеньюар", "сорочк",
    "мантія", "мантію", "туніка", "тунік", "накидк", "каптур", "жилет", "піджак", "костюм", "пеньюар",
    // armour, crowns, undress (a character in armour or bare feet is dressed or undressed too)
    "armor", "armour", "breastplate", "gauntlet", "helmet", "shield!", "greave", "chainmail", "circlet", "crown!", "tiara", "barefoot", "bare feet", "naked", "nude",
    "доспех", "броня", "брони!", "латы", "латах", "шлем", "кольчуг", "корон", "диадем", "босиком", "босые", "босых", "голая", "голой", "обнажённ", "обнаженн",
    "обладунк", "броню", "шолом", "діадем", "босоніж", "босі", "гола", "голою", "оголен",
    "rüstung", "helm!", "armure", "casque", "armadura", "casco", "armatura", "zbroj", "pancerz", "hełm",
    // uk
    "топа", "топі", "топу", "топом", "подол", "чепч", "сукн", "спідниц", "блуз", "сорочк", "футболк", "топ!", "куртк", "пальт", "светр", "кофт", "худі", "джинс", "штани", "штанів", "шорт", "панчох", "колгот", "шкарпет", "кросівк", "кеди", "взутт", "черевик", "чобіт", "туфл", "босонік", "тапк", "бюстгальтер", "ліфчик", "труси", "трусик", "білизн", "купальник", "халат", "рушник", "піжам", "шарф", "шапк", "капелюх", "рукавичк", "ремін", "пояс!", "пояса", "поясі", "поясом", "намист", "браслет", "сережк", "стрічк", "заколк", "резинк", "чокер", "окуляр", "перстен", "каблучк", "годинник", "фартух", "легінс", "плащ", 
    // ru
    "топа", "топе", "топу", "топом", "топы", "топов", "топик", "подол", "чепч", "платье", "платья", "платьиц", "юбк", "блуз", "рубашк", "футболк", "куртк", "пальто", "свитер", "кофт", "худи", "джинс", "штаны", "брюк", "шорт", "чулок", "чулк", "колготк", "носк", "кроссовк", "кед", "обув", "ботинк", "сапог", "туфл", "босонож", "тапочк", "лифчик", "бюстгальтер", "трусик", "трусы", "белье", "бельё", "купальник", "халат", "полотенц", "пижам", "шарф", "шапк", "шляп", "перчатк", "ремень", "ремня", "пояс!", "пояса", "поясе", "поясу", "поясом", "ожерель", "браслет", "серьг", "лент", "заколк", "резинк", "чокер", "очки", "очков", "кольц", "фартук", "лосин", "плащ", "бретел",
    // de
    "kleid", "röck", "bluse", "hemd", "jacke", "mantel", "pullover", "strumpf", "strümpf", "socke", "schuh", "stiefel", "sandale", "unterwäsche", "schlüpfer", "badeanzug", "schal!", "mütze", "handschuh", "gürtel", "halskette", "armband", "ohrring", "haarspange", "brille",
    // fr
    "robe!", "jupe", "chemise", "veste", "manteau", "chaussette", "chaussure", "botte", "culotte", "soutien-gorge", "sous-vêtement", "maillot", "écharpe", "bonnet", "gant!", "ceinture", "collier", "bracelet", "boucle d'oreille", "barrette", "lunettes",
    // es
    "vestido", "falda", "camisa", "blusa", "camiseta", "chaqueta", "abrigo", "suéter", "calcetín", "calcetin", "zapato", "zapatilla", "bota!", "sandalia", "braga", "sujetador", "ropa interior", "bañador", "bufanda", "gorro", "guante", "cinturón", "collar!", "pulsera", "pendiente", "gafas",
    // pt
    "saia!", "jaqueta", "casaco", "meia!", "meias!", "sapato", "tênis", "tenis!", "sandália", "calcinha", "sutiã", "roupa íntima", "biquíni", "cachecol", "chapéu", "luva", "cinto", "pulseira", "brinco", "óculos", "calça",
    // it
    "vestito", "camicia", "maglietta", "giacca", "cappotto", "maglione", "calza", "scarpa", "stivale", "sandalo", "mutandine", "reggiseno", "biancheria", "costume da bagno", "sciarpa", "cappello", "guanto", "cintura", "collana", "braccialetto", "orecchino", "occhiali",
    // pl
    "sukienk", "spódnic", "bluzk", "koszul", "kurtk", "płaszcz", "sweter", "skarpet", "rajstop", "pończoch", "trampk", "buty", "butów", "butem", "butach", "sandał", "majtki", "stanik", "bielizn", "kostium", "szalik", "czapk", "rękawiczk", "pasek", "naszyjnik", "bransolet", "kolczyk", "spinka", "okulary",
    // nl
    "jurk", "rok!", "overhemd", "jas!", "trui", "sok!", "sokken", "schoen", "laars", "laarzen", "slipje", "beha!", "ondergoed", "badpak", "sjaal", "muts", "handschoen", "riem!", "ketting", "oorbel", "bril!",
    // tr
    "elbise", "etek", "gömlek", "bluz", "tişört", "ceket", "mont!", "kazak", "çorap", "ayakkab", "bot!", "terlik", "külot", "sütyen", "iç çamaşır", "mayo!", "atkı", "şapka", "eldiven", "kemer", "kolye", "bilezik", "küpe", "gözlük", "toka!",
    // zh, ja, ko (no spaces between words: matched anywhere)
    "裙", "衬衫", "襯衫", "外套", "毛衣", "裤", "褲", "袜", "襪", "鞋", "内衣", "內衣", "泳衣", "围巾", "帽子", "手套", "腰带", "项链", "手镯", "耳环", "发夹", "眼镜",
    "スカート", "シャツ", "ブラウス", "ワンピース", "ジャケット", "セーター", "靴下", "ストッキング", "靴", "下着", "水着", "スカーフ", "手袋", "ベルト", "ネックレス", "ブレスレット", "イヤリング", "ヘアピン", "眼鏡", "リボン",
    "치마", "스커트", "셔츠", "블라우스", "원피스", "재킷", "스웨터", "양말", "스타킹", "신발", "운동화", "속옷", "수영복", "목도리", "모자", "장갑", "벨트", "목걸이", "팔찌", "귀걸이", "머리핀", "안경", "리본",
  ],
  dress: [
    // putting on, taking off, handing over, picking up, dropping (counted only next to a clothing word)
    "put on", "puts on", "putting on", "took off", "takes off", "taking off", "slipped", "pulled off", "pulls off", "undress", "unbutton", "unzip", "unlace", "untie", "strip", "removed", "dropped", "handed", "picked up",
    "надел", "одел", "одевает", "сняла", "снял", "снимает", "раздел", "расстегн", "застегн", "расшнуров", "завяз", "развяз", "стянул", "скинул", "подобрал", "подняла",
    "наділ", "одяг", "зняла", "зняв", "знімає", "роздяг", "розстебн", "застебн", "розшнур", "розв'яз", "скинув", "скинула", "підібрав", "підняла",
    "anzieh", "auszieh", "ausgezogen", "enlev", "déshabill", "quit", "tirou", "desabotoou", "vestiu", "indoss", "tolse", "spogli", "zdjęła", "zdjął", "włożyła", "włożył", "rozebra", "giydi", "çıkardı", "脱", "穿", "を脱", "を着", "입었", "벗었",
  ],
  carry: [
    // things a character holds or carries (a bag, a phone, an umbrella, a weapon); they matter for "holding"
    "purse", "handbag", "bag!", "bags!", "backpack", "satchel", "phone", "smartphone", "umbrella", "wallet", "keys!", "knife", "sword", "dagger", "pistol", "gun!", "bouquet", "suitcase", "plate", "plates", "tray", "pan!", "pot!", "bottle", "bowl", "book!", "books!",
    "сумк", "сумоч", "рюкзак", "телефон", "смартфон", "зонт", "кошел", "ключи!", "ключей", "нож!", "ножа", "ножом", "меч!", "мечем", "пистолет", "букет", "чемодан", "кастрюл", "тарелк", "чашк", "кружк", "бутылк", "книг", "поднос", "сковород", "миск",
    "парасол", "гаманець", "гаманц", "ключі!", "ключів", "ніж!", "ножа", "ножем", "меча", "пістолет", "валіз", "каструл", "тарілк", "кухл", "пляшк", "книжк", "піднос", "сковорід",
    "handtasche", "rucksack", "handy", "regenschirm", "geldbörse", "schlüssel", "messer", "schwert",
    "sac à main", "sac!", "portable!", "parapluie", "portefeuille", "clés", "couteau", "épée",
    "bolso", "mochila", "móvil", "paraguas", "cartera", "llaves", "cuchillo", "espada",
    "bolsa!", "celular", "guarda-chuva", "carteira", "chaves", "faca", "espada",
    "borsa!", "zaino", "cellulare", "ombrello", "portafoglio", "chiavi", "coltello", "spada",
    "torebk", "plecak", "parasol", "portfel", "klucz", "nóż", "miecz",
    // weapons, vessels and small things of fantasy and everyday scenes
    "vial", "flask", "potion", "axe!", "axes!", "spear", "staff!", "wand!", "hammer", "lantern", "torch", "scroll!", "goblet", "cup!", "mug!", "candle", "coin!", "coins!", "rope!",
    "флакон", "фиал", "пузыр", "склянк", "зелье", "зелья", "топор", "секир", "копьё", "копье", "копья", "посох", "жезл", "молот", "фонар", "факел", "свиток", "свитк", "кубок", "бокал", "стакан", "свеч", "монет", "верёвк", "веревк", "кинжал",
    "пляшечк", "зілля", "сокир", "спис!", "списа", "палиц", "ліхтар", "смолоскип", "сувій", "сувою", "келих", "свічк", "мотуз", "кинджал",
    "fiole", "potion", "hache", "dague", "fläschchen", "trank", "axt!", "dolch", "frasco", "poción", "poção", "hacha", "machado", "daga", "fiala", "pozione", "ascia", "pugnale", "fiolk", "eliksir", "topór", "sztylet",
  ],
  touch: [
    "kiss", "hug!", "hugg", "embrac", "caress", "cuddle", "nuzzle", "lick", "grope",
    "поцел", "обнял", "обним", "прижал", "ласк", "облиз",
    "поцілув", "поцілун", "обійм", "пригорн", "пестив", "облиз",
    "küss", "umarm", "streichel", "embras", "caresse", "beso", "besó", "abraz", "acarici", "beijo", "beijou", "abraço", "bacio", "baci", "abbracci", "accarezz", "pocałun", "pocałow", "przytul", "pieścił", "zoen", "knuffel", "öp", "kucak", "okşa", "キス", "抱き", "吻", "抱", "키스", "안았", "껴안",
  ],
};
// lexicon:end

const NAME_STOP = new Set(["the", "and", "von", "van", "der", "den", "des", "del", "las", "los", "les", "une", "you", "user"]);
const nameTokens = (n) => (String(n).toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) || []).filter((t) => !NAME_STOP.has(t));
const CJK = /[぀-ヿ㐀-鿿가-힯]/;
const SCAN_SEGMENT = /[^.!?…\n]+[.!?…]*/g;

/** The lexicon the scan uses: the built-in words plus the user's file; null when the user switched the scan off. */
export function lexiconOf(fsx) {
  const user = fsx ? readJson(fsx, LEXICON_FILE, null) : null;
  if (isObj(user) && user.off === true) return null;
  const out = {};
  for (const k of Object.keys(DEFAULT_LEXICON)) out[k] = [...DEFAULT_LEXICON[k], ...(isObj(user) ? arr(user[k]).map(str).filter(Boolean) : [])];
  return out;
}

/** A matcher for one category: (lowercased sentence) -> the word of it that matched, or null. */
function matcherOf(words) {
  const stems = [];
  const exact = new Set();
  const phrases = [];
  const anywhere = [];
  for (const raw of words) {
    const w = String(raw).toLowerCase();
    if (!w) continue;
    if (CJK.test(w)) anywhere.push(w);
    else if (w.endsWith("!")) exact.add(w.slice(0, -1));
    else if (/[\s-]/.test(w)) phrases.push(w);
    else stems.push(w);
  }
  return (sentence) => {
    for (const a of anywhere) if (sentence.includes(a)) return a;
    for (const p of phrases) if (sentence.includes(p)) return p;
    for (const tok of sentence.match(/[\p{L}\p{M}'’]+/gu) || []) {
      if (exact.has(tok) || exact.has(tok.replace(/(es|s)$/, ""))) return tok;
      if (tok.length < 3) continue;
      for (const s of stems) if (tok.length - s.length <= 4 && tok.startsWith(s)) return tok;
    }
    return null;
  };
}

/**
 * The sentences of the new messages (whole, uncut) that look like clothing, a dressing action or contact:
 * [{ who, text, kinds, named, before }]. named: the cast names the sentence holds. before: for a sentence with no cast name
 * but the user's (a pronoun: "She leaned over, her short skirt riding up"), the last cast name the same paragraph gave before
 * it, the character the pronoun most likely means; a hint, the sensor reads the text. resolve(word) is an optional lookup of
 * a capitalised word that is no spelling in names (a name in another alphabet, Yuki in Cyrillic for "Yuki Tanaka"): a name or null.
 * inOrder: the last `max` in the order of the text, instead of the most telling first.
 */
export function wordScan(msgs, view, lexicon, max = 12, names = [], opts = {}) {
  if (!lexicon) return [];
  const match = {};
  for (const k of Object.keys(lexicon)) match[k] = matcherOf(lexicon[k]);
  const resolve = typeof opts.resolve === "function" ? opts.resolve : null;
  const userNames = new Set(arr(opts.user).map((n) => str(n).toLowerCase()).filter(Boolean));
  const namesIn = (s) => {
    const low = s.toLowerCase();
    const words = low.match(/[\p{L}\p{M}]+/gu) || [];
    const hit = names.filter((n) => nameTokens(n).some((t) => words.some((w) => w === t || (t.length >= 5 && w.startsWith(t.slice(0, -1))))));
    if (resolve) {
      for (const w of s.match(/\p{Lu}[\p{L}\p{M}]{2,}/gu) || []) {
        const n = resolve(w);
        if (n && !hit.includes(n)) hit.push(n);
      }
    }
    return hit;
  };
  const found = [];
  const seen = new Set();
  for (const m of msgs) {
    const who = m.role === "user" ? "user" : str(m.name) || m.role || "narrator";
    const text = String(view ? view(String(m.text), m.role) : m.text);
    for (const para of text.split(/\n\s*\n|\n(?=\s*[*_"\u201c\u2014-])/)) {
      // the last cast name (not the user's) this paragraph gave so far
      let last = "";
      for (const seg of para.match(SCAN_SEGMENT) || []) {
        const s = seg.replace(/[*_]+/g, "").trim();
        if (s.length < 3) continue;
        const named = namesIn(s);
        const cast = named.filter((n) => !userNames.has(n.toLowerCase()));
        const before = last;
        if (cast.length) last = cast[cast.length - 1];
        if (s.length < 8) continue;
        const low = s.toLowerCase();
        const kinds = Object.keys(match).filter((k) => match[k](low));
        // a dressing word alone ("put", "dropped") is too common: it counts only next to clothing; clothing or contact count alone
        const real = kinds.filter((k) => k !== "dress" || kinds.includes("wear"));
        if (!real.length || seen.has(low)) continue;
        seen.add(low);
        found.push({ who, text: s.length > 260 ? cutMiddle(s, 260) : s, kinds: real, named, ...(!cast.length && before ? { before } : {}) });
      }
    }
  }
  if (opts.inOrder === true) return found.slice(-max);
  // clothing with an action first, then clothing, then the rest; the order of the text inside each group
  const rank = (f) => (f.kinds.includes("wear") && f.kinds.includes("dress") ? 0 : f.kinds.includes("wear") ? 1 : f.kinds.includes("touch") ? 2 : 3);
  return found.map((f, i) => ({ f, i })).sort((a, b) => rank(a.f) - rank(b.f) || (b.f.named.length > 0) - (a.f.named.length > 0) || a.i - b.i).slice(0, max).map((x) => x.f);
}

/** The "Word scan" block of the sensor input, or "" when nothing was found. */
function wordScanHits(ctx, msgs = ctx.newMsgs, max = 12, more = {}) {
  const names = unique([ctx.userName, ...arr(ctx.characters), ...Object.keys(isObj(ctx.souls) ? ctx.souls : {}), ...cardAttires(ctx.fsx, ctx.meta).map((x) => x.name), ...(ctx.base ? Object.keys(ctx.base.snap.chars || {}) : [])].map(str).filter(Boolean));
  // a capitalised word the cast names do not spell (a name in another alphabet, a short form) is looked up in the registry
  const reg = ctx.reg || (ctx.state ? ensureRegistry(ctx) : null);
  const resolve = reg
    ? (w) => {
        const r = resolveName(reg, w, "person");
        const e = r && r.id && r.step <= 3 ? regGet(reg, r.id) : null;
        return e && e.id !== "user" ? personName(ctx, e.name) : null;
      }
    : null;
  return wordScan(arr(msgs), storyView(ctx.fsx, ctx.meta), lexiconOf(ctx.fsx), max, names, { resolve, user: [ctx.userName, ...userAll(ctx)], ...more });
}

function wordScanText(hits) {
  if (!hits.length) return "";
  return [
    "Word scan",
    "Code read the new messages whole and found these sentences. They are hints, not facts, and code does not know whose clothes they are: the sentence can be about the user's character, a character from Characters, or someone who is not in the scene (a neighbour, a passer-by, a side remark). Find the sentence in its place in the New messages and report a garment, shoes or an accessory in outfit only for the character the text says wears it; skip the rest. Give the exact garment (colour, fabric, cut) as written. A garment already in Wearing described in a new state (torn, wet, dirty, burnt) is the same item as before, not a new one. Things a character holds or carries (a bag, a phone, a weapon) go to holding. For contact (a kiss, an embrace, a touch), name the event if the text shows it.",
    ...hits.map((h) => "- (in " + h.who + "'s message) " + h.text + "  [" + h.kinds.join(", ") + "; " + (h.named.length ? "names in it: " + h.named.join(", ") : "no cast name in it") + (h.before ? "; the paragraph named " + h.before + " just before it" : h.named.length ? "" : ": read the context") + "]"),
  ].join("\n");
}

// ---------- the card's Attire for the sensor (#236) ----------
// A card often says what a character usually wears ("Attire: Daily: a white top with teal trim, a short pleated skirt ...").
// The sensor sees only the new messages, where a skirt is named in passing, so its wording stays thin ("a skirt") or the garment
// is skipped. Code finds the Attire line of each present character in the card (a card of many characters has a heading
// per character) and puts it next to the hints, as a reference for wording. It is never proof: the sensor adds only what the text shows.
// lexicon:start (labels in many languages)
const ATTIRE_LABEL = /^[ \t>*_-]*(?:attire|outfit|clothing|clothes|wardrobe|dress code|одяг|вбрання|одежда|наряд|гардероб|kleidung|tenue|vêtements|vestimenta|ropa|roupa|abbigliamento|ubiór|ubranie|kleding|kıyafet|服装|衣装|복장)[ \t*_]*:[ \t*_]*(.+)$/gim;
// lexicon:end
const ATTIRE_MAX = 400;
const ATTIRE_CHARS_MAX = 4;

const sameName = (a, b) => {
  const x = nameTokens(a);
  const y = nameTokens(b);
  return x.length > 0 && y.length > 0 && x.some((t) => y.includes(t));
};

/** A wardrobe base as one line: "grey coat [outer]; white top [top]" (worn slots; held things are left to the story). */
export function wardrobeLine(w) {
  const slots = isObj(w) && isObj(w.slots) ? w.slots : {};
  const bits = [];
  for (const slot of WEAR_SLOTS) {
    for (const i of arr(slots[slot])) {
      if (isObj(i) && str(i.label)) bits.push(cut(str(i.label), 120) + " [" + slot + "]");
    }
  }
  return bits.slice(0, 16).join("; ");
}

/**
 * The Attire lines of the chat's cards: [{ name, text, base? }]; a "### Name" heading in the description starts a section of its own.
 * A card with a wardrobe (the chat's own start in the meta `wardrobes`, else the card's `studio.wardrobe`, Block 2B) gives that
 * instead of its own Attire line, with `base: true`: it is what the character wears when the chat starts.
 */
export function cardAttires(fsx, meta) {
  const out = [];
  for (const id of memberIds(fsx, meta)) {
    const card = readCard(fsx, id);
    if (!isObj(card) || !str(card.name)) continue;
    const key = meta.groupId ? "@" + id : "";
    const own = isObj(meta.wardrobes) && isObj(meta.wardrobes[key]) ? meta.wardrobes[key] : null;
    const base = wardrobeLine(own || (isObj(card.studio) ? card.studio.wardrobe : null));
    if (base) out.push({ name: str(card.name), text: base, base: true });
    const desc = str(isObj(card.data) ? card.data.description : card.description);
    const parts = desc.split(/^(?=#{1,4}[ \t]+\S)/m);
    for (const part of parts) {
      const head = /^#{1,4}[ \t]+(.+)$/m.exec(part.startsWith("#") ? part : "");
      const who = head ? head[1].trim() : str(card.name);
      ATTIRE_LABEL.lastIndex = 0;
      const m = ATTIRE_LABEL.exec(part);
      if (m && str(m[1]) && !(base && sameName(who, str(card.name)))) out.push({ name: who, text: cut(str(m[1]).replace(/[*_]+/g, ""), ATTIRE_MAX) });
    }
  }
  return out;
}

/** The "Card attire" block: for each present character with an Attire line, while their outfit is not recorded or the new text mentions clothes. */
function cardAttireText(ctx, hits) {
  const B = ctx.base && ctx.base.snap;
  const present = B ? arr(B.present) : arr(ctx.characters);
  const clothesInText = arr(hits).some((h) => h.kinds.includes("wear"));
  const attires = cardAttires(ctx.fsx, ctx.meta);
  if (!attires.length) return "";
  const lines = [];
  const starts = [];
  for (const name of present) {
    if (lines.length + starts.length >= ATTIRE_CHARS_MAX) break;
    const c = B && B.chars && B.chars[name];
    const a = attires.find((x) => sameName(x.name, name));
    if (!a) continue;
    // a wardrobe base is the outfit the chat starts with: given while nothing is recorded for the character (Block 2B)
    if (a.base) {
      if (!(c && c.outfitSet)) starts.push("- " + name + ": " + a.text);
      continue;
    }
    if (c && c.outfitSet && !clothesInText) continue;
    lines.push("- " + name + ": " + a.text);
  }
  const out = [];
  if (starts.length) {
    out.push(
      "Start outfit",
      "What these characters wear when the story starts, with the slot of each thing. Nothing is recorded for them yet: report these under outfit see with their slots, as they are, unless the new messages show the character in something else or without it.",
      ...starts,
    );
  }
  if (lines.length) {
    if (out.length) out.push("");
    out.push(
      "Card attire",
      "What the cards say these characters usually wear. It is only a reference for wording: use it to give the exact garment (colour, fabric, cut) when the new messages show or clearly imply that garment on the character (a skirt tugged at, a top named in passing). Never add a garment the new messages do not show, and where the card lists several outfits (daily, work, sleep) take the one the scene fits.",
      ...lines,
    );
  }
  return out.join("\n");
}

/** The scan's blocks of the sensor input: the hints, and the card's Attire for the characters they may concern. */
function scanBlocks(ctx) {
  const hits = wordScanHits(ctx);
  // the second pass needs only who the clothing sentences name; it comes with the stash instead of a second scan of the replies
  ctx.scanWear = hits.filter((h) => h.kinds.includes("wear")).map((h) => arr(h.named).slice(0, 6));
  return [wordScanText(hits), cardAttireText(ctx, hits)].filter(Boolean);
}

/** Every N turns (only then): ask about open threads that have been open that long. */
/** The threads a Thread check asks about this turn (every N turns, those open that long), with their age. */
function threadsInCheck(ctx) {
  const every = threadCheckOf(ctx.cfg);
  if (!every) return [];
  const B = ctx.base && ctx.base.snap;
  const next = (B ? B.turn || 0 : 0) + 1;
  const age = (t) => next - (Number.isFinite(num(t.since)) ? num(t.since) : next);
  const old = arr(ctx.threads).filter((t) => t.status === "open" && age(t) >= every);
  if (!old.length || next % every !== 0) return [];
  return old.map((t) => ({ t, age: age(t) }));
}

function threadCheckText(ctx) {
  const old = threadsInCheck(ctx);
  if (!old.length) return null;
  return (
    "Thread check\nOpen for " + threadCheckOf(ctx.cfg) + " turns or more: " + old.map(({ t, age }) => t.id + " \"" + questText(t) + "\" (" + age + " turns)").join("; ") + ".\n" +
    "Has the story settled this, dropped it, or is it still open? Resolve settled or dropped ones."
  );
}

// ---------- the scene check (#706) ----------
// The sensor reads one turn at a time and reports what it shows, so a coat taken off in a turn it misread stays on, and somebody who
// walked out in half a sentence stays in the room. On the turns of the Thread check it looks at the scene as a whole: code finds who is
// listed as present and has not been named since the last check, and the clothing sentences of those turns, and quotes them. With nothing
// to ask there is no block. The answer comes in the usual keys (struck, outfit). Not in fast mode, where the story model reports.
const CHECK_CLOTHES_MAX = 10;
const CHECK_SILENT_MAX = 6;
const CHECK_LOOK_BACK = 80;

/** What a scene check would ask this turn: { silent: [{ name, last }], clothes: [scan hit] }, or null on another turn or with nothing to ask. */
export function sceneCheckOf(ctx) {
  const every = threadCheckOf(ctx.cfg);
  const B = ctx.base && ctx.base.snap;
  if (!every || !B || ((B.turn || 0) + 1) % every !== 0) return null;
  const at = arr(ctx.line).findIndex((l) => l.key === ctx.base.key);
  const told = arr(ctx.line).slice(0, at + 1).map((l) => l.msg).filter((m) => isObj(m) && str(m.text) && m.hidden !== true);
  const since = told.slice(-2 * every);
  // a chat this young has nothing the sensor has not just read
  if (since.length < 2) return null;
  const view = storyView(ctx.fsx, ctx.meta);
  // by every spelling the registry has, and in another alphabet: asking whether somebody left is a hint to a cheap model that they did
  const names = (text, n) => {
    const e = entityOf(ctx, n);
    return unique([n, ...(e ? [e.name, ...arr(e.aliases)] : [])].map(str).filter(Boolean)).some((x) => mentionsName(ctx, text, x)) || mentionsName(ctx, regTranslit(text), regTranslit(n));
  };
  const textOf = (m) => String(view ? view(String(m.text), m.role) : m.text);
  const said = (m) => textOf(m) + (m.role === "user" ? "" : " " + str(m.name));
  const recent = [...since, ...arr(ctx.newMsgs)].map(said).join("\n");
  const silent = told.length < 2 * every ? [] : arr(B.present)
    .filter((n) => !names(recent, n))
    .slice(0, CHECK_SILENT_MAX)
    .map((name) => {
      const m = told.slice(-CHECK_LOOK_BACK, -2 * every).reverse().find((x) => names(textOf(x), name));
      const line = m ? (textOf(m).match(SCAN_SEGMENT) || []).filter((s) => names(s, name)).at(-1) : "";
      return { name, last: line ? cutMiddle(line.replace(/[*_]+/g, "").trim(), 200) : "" };
    });
  const clothes = wordScanHits(ctx, since, 200, { inOrder: true })
    .filter((h) => h.kinds.includes("wear") && (h.before || h.named.some((n) => arr(B.present).includes(n))))
    .slice(-CHECK_CLOTHES_MAX);
  return silent.length || clothes.length ? { silent, clothes } : null;
}

function sceneCheckText(ctx) {
  const check = sceneCheckOf(ctx);
  if (!check) return null;
  const every = threadCheckOf(ctx.cfg);
  const out = [
    "Scene check",
    "Every " + every + " turns the Previous state is checked against the story. For present, struck and outfit only, the older sentences quoted here count beside the new messages; a later one wins over an earlier one, and the new messages win over all. Take no event, fact, mood or thought from them.",
  ];
  if (check.silent.length) {
    out.push(
      "Listed as present, but not named for " + every + " turns or more: " + check.silent.map((x) => x.name + (x.last ? " (last: \"" + x.last + "\")" : "")).join("; ") + ". Put in struck whoever left, was left behind or was only passing; when nothing shows that, they stay.",
    );
  }
  if (check.clothes.length) {
    out.push(
      "Sentences about clothes since the last check, oldest first:",
      ...check.clothes.map((h) => "- " + h.text + "  [" + (h.named.length ? "names in it: " + h.named.join(", ") : "the paragraph named " + h.before + " just before it") + "]"),
      "Compare them with Wearing in the Previous state. Report in outfit a garment that came off and is still listed, and one that was put on and is missing. What already agrees needs no report.",
    );
  }
  return out.join("\n");
}

/** The "Characters" block: the user, and every character with what the card says they are. */
function castText(ctx) {
  // one line per person: the class, the pronouns, and the other spellings the sensor can meet (never the user's)
  const classes = castEntries(ctx)
    .map(({ name, e }) => {
      const soul = soulFor(ctx, name);
      // a card without a soul may be a narrator card; the sensor decides from the text
      const label = soul ? classOf(soul) : ctx.characters.includes(name) ? "the card: a character, or a narrator who is no person in the scene" : "neutral";
      // pronouns when the soul has them, so notes and moods use the right gender
      const pronouns = soul && PRONOUN_KEYS.includes(soul.pronouns) ? ", " + soul.pronouns : "";
      const also = aliasesShown(e, name);
      return name + " (" + label + pronouns + (also.length ? "; also: " + also.join(", ") : "") + ")";
    })
    .join(", ");
  return "Characters\nuser: " + ctx.userName + ". " + classes + ".";
}

// ---------- #184 P3: does a reply let a character act on a secret it does not know? ----------
// Step A is code: the restricted facts of the Litopys record (a list of who knows them) that the new messages
// resemble, paired with a present character who is not among the knowers. Step B is the sensor's call, or, in fast mode,
// a small call of its own made only when step A found something. A hit is kept per reply key; until the user answers,
// what that character learned in the reply is not written to its notebook, and the chapter worker does not grow
// the character's knowledge of the fact (Litopys reads the open hits).
const LEAK_MAX = 5;
const LEAK_KEEP = 40;
const LEAK_STATUS = ["open", "found", "ignored"];

/** The content words of a text as 5-letter prefixes, so an ending does not matter (Russian and English alike). */
const leakStems = (text) => unique(String(text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)));

/** How many of the fact's content words the text carries. */
function leakOverlap(fact, text) {
  const mine = leakStems(fact);
  const there = new Set(leakStems(text));
  return { hits: mine.filter((w) => there.has(w)).length, total: mine.length };
}
const leakCovers = (o) => o.total >= 2 && o.hits >= Math.max(1, Math.ceil(o.total * 0.34));

/**
 * Step A. facts: [{id, text, knownBy}] (restricted ones: knownBy a list); reply and userText are the new messages' text;
 * people: names that may be at fault; speakers: who wrote the reply. A fact the player's own new text already says is
 * skipped (the player told it).
 */
export function leakCandidates({ facts, reply, userText, people, speakers, userNames }) {
  const lc = (n) => str(n).toLowerCase();
  const users = new Set(arr(userNames).map(lc));
  const out = [];
  for (const f of arr(facts)) {
    if (!isObj(f) || !str(f.text) || !Array.isArray(f.knownBy) || !f.knownBy.length) continue;
    const o = leakOverlap(f.text, reply);
    if (!leakCovers(o) || leakCovers(leakOverlap(f.text, userText))) continue;
    const knows = new Set(f.knownBy.map(lc));
    for (const y of unique(arr(people).map(str).filter(Boolean))) {
      if (users.has(lc(y)) || knows.has(lc(y))) continue;
      if (!arr(speakers).some((n) => lc(n) === lc(y)) && !mentions(reply, y)) continue;
      out.push({ who: y, factId: str(f.id), text: cut(str(f.text), 200), score: o.hits / o.total });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, LEAK_MAX).map(({ score, ...c }) => c);
}

/**
 * The Litopys facts only some know, for this chat: [{id, text, knownBy}]. A fact told to a whole group ("group:..." in
 * knownBy, #184 P7) is not checked yet: this plugin cannot say who belongs to the group, and flagging its members would be wrong.
 */
function restrictedFacts(fsx, chatId) {
  const st = readJson(fsx, "litopys/chats/" + chatId + ".json", null);
  // a suspect (#416) may hint at it: only someone who neither knows nor suspects it is checked
  return arr(isObj(st) ? st.facts : []).filter((f) => isObj(f) && f.status === "active" && f.type !== "belief" && str(f.text) && Array.isArray(f.knownBy) && f.knownBy.length && !f.knownBy.some((k) => /^group:/i.test(str(k)))).map((f) => ({ id: str(f.id), text: str(f.text), knownBy: [...f.knownBy.map(str), ...arr(f.suspectedBy).map(str).filter(Boolean)] }));
}

// #415: someone in touch from elsewhere (text, letter, call, video) knows only what came through. Code cannot tell which
// words of the player's message were sent, so there is no code step here: in a remote scene every reply is checked, with
// the player's recent messages of that scene as what the far character must not react to beyond the channel.
const REMOTE_CONTACTS = { text: "by text", letter: "by letters", call: "on a call", video: "on a video call" };
const REMOTE_PASSES = { text: "only the text {user} sent", letter: "only the letters {user} sent", call: "only {user}'s voice and the sounds near the phone", video: "only what {user}'s camera showed and the sounds near it" };
const REMOTE_MSGS = 3;
const REMOTE_MSG_CHARS = 1500;
const REMOTE_ALL_CHARS = 3500;

/**
 * The leak candidates of a remote scene: one per character the base snapshot has in touch from elsewhere (two at most),
 * holding the player's messages of that scene up to the new reply (the last REMOTE_MSGS, newest first, cut to size).
 * line: the active line [{key, msg}]; snaps: the Dashboard's snapshots; base: the snapshot before the new messages.
 * factId "remote:<id of the newest player message>" (no Litopys fact: "found out" does not apply).
 */
export function remoteCandidates({ line, snaps, base, userName }) {
  const B = base && isObj(base.snap) ? base.snap : null;
  if (!B || !isObj(B.chars)) return [];
  const far = arr(B.present).filter((n) => isObj(B.chars[n]) && REMOTE_CONTACTS[str(B.chars[n].contact)]).slice(0, 2);
  if (!far.length) return [];
  // the player's messages of the remote run, walking back from the newest; the run ends at a reply whose snapshot has nobody far
  const mine = [];
  for (let i = arr(line).length - 1; i >= 0 && mine.length < REMOTE_MSGS; i--) {
    const m = line[i] && line[i].msg;
    if (!m) continue;
    if (m.role === "user") {
      if (str(m.text)) mine.push(m);
      continue;
    }
    if (m.role !== "char") continue;
    const sn = isObj(snaps) ? snaps[line[i].key] : null;
    if (isObj(sn) && isObj(sn.chars) && !arr(sn.present).some((n) => isObj(sn.chars[n]) && REMOTE_CONTACTS[str(sn.chars[n].contact)])) break;
  }
  if (!mine.length) return [];
  let room = REMOTE_ALL_CHARS;
  const texts = [];
  for (const m of mine) {
    if (room <= 0) break;
    const t = cut(str(m.text), Math.min(REMOTE_MSG_CHARS, room));
    room -= t.length;
    texts.push("«" + t + "»");
  }
  const user = str(userName) || "the user's character";
  return far.map((who) => {
    const kind = str(B.chars[who].contact);
    const passes = REMOTE_PASSES[kind].split("{user}").join(user);
    return {
      who,
      factId: "remote:" + str(mine[0].id),
      text: cut(str(mine[0].text), 200),
      remote: kind,
      line: who + " is elsewhere, in touch " + REMOTE_CONTACTS[kind] + ", and does not know what " + user + " did or said aloud there; " + who + " got " + passes + ". " + user + "'s messages, newest first: " + texts.join(" "),
    };
  });
}

/** The candidates of this update, [] when the check is off or nothing resembles a restricted fact. */
function leakCandidatesOf(fsx, chatId, cfg, base, newMsgs, userNames, characters, remote) {
  if (cfg.leakCheck === false) return [];
  const far = remote ? remoteCandidates({ ...remote, base }) : [];
  return [...far, ...leakFactCandidates(fsx, chatId, base, newMsgs, userNames, characters)].slice(0, LEAK_MAX);
}

/** The Litopys-fact candidates (#184 P3). */
function leakFactCandidates(fsx, chatId, base, newMsgs, userNames, characters) {
  const facts = restrictedFacts(fsx, chatId);
  if (!facts.length) return [];
  const users = new Set(arr(userNames).map((n) => str(n).toLowerCase()));
  const isUser = (m) => m.role === "user" || users.has(str(m.name).toLowerCase());
  const reply = arr(newMsgs).filter((m) => !isUser(m)).map((m) => str(m.text)).join("\n");
  if (!reply) return [];
  const speakers = unique(arr(newMsgs).filter((m) => !isUser(m)).map((m) => str(m.name)).filter(Boolean));
  const people = unique([...(base && base.snap ? arr(base.snap.present) : []), ...speakers, ...arr(characters)]).filter((n) => !/^(narrator|system|assistant|game master|gm|dm)$/i.test(str(n)));
  return leakCandidates({ facts, reply, userText: arr(newMsgs).filter(isUser).map((m) => str(m.text)).join("\n"), people, speakers, userNames });
}

const leakLabel = (i) => "L" + (i + 1);

/** The part of the sensor's input that asks for step B; "" when there is nothing to check. */
function leakCheckText(ctx) {
  const c = arr(ctx.leakCands);
  if (!c.length) return "";
  return [
    "Leak check: also add \"leaks\" to your JSON: [{\"id\": \"L1\", \"quote\": \"the shortest quote from the new messages\"}]. Each line below names a character and a fact that character does NOT know in the story. List a line only when the new messages show that character speaking, thinking or acting as if they knew that fact. A guess that only resembles it, or a fact told to the character in the new messages, is not a leak. Leave \"leaks\" out when there is none.",
    ...(c.some((x) => x.remote) ? ["A line about someone elsewhere: list it only when that character says, writes or does something in the new messages that reacts to what the user's character did or said aloud and never sent (a wish said aloud, then offered by text). What was sent through the channel is known to them."] : []),
    ...c.map((x, i) => leakLabel(i) + ": " + (x.line ? x.line : x.who + " does not know: " + x.text)),
  ].join("\n");
}

/** The model's list, kept only for the candidates it names by id. */
export function cleanLeaks(raw, cands) {
  const out = [];
  for (const l of arr(raw)) {
    const m = isObj(l) ? /L(\d+)/i.exec(str(l.id) || str(l.fact)) : null;
    const c = m ? arr(cands)[Number(m[1]) - 1] : null;
    if (!c || out.some((x) => x.who === c.who && x.factId === c.factId)) continue;
    out.push({ who: c.who, factId: c.factId, text: c.text, quote: cut(str(l.quote), 240), status: "open", ...(c.remote ? { remote: c.remote } : {}) });
  }
  return out.slice(0, LEAK_MAX);
}

/** Keep the hits of the reply at key K (a re-read replaces them); the oldest keys fall off. */
function recordLeaks(state, K, items, now) {
  const all = isObj(state.leaks) ? { ...state.leaks } : {};
  if (items.length) all[K] = { at: now, items };
  else delete all[K];
  const keys = Object.keys(all).sort((a, b) => num(all[a].at) - num(all[b].at));
  for (const k of keys.slice(0, Math.max(0, keys.length - LEAK_KEEP))) delete all[k];
  state.leaks = all;
}

/** What a hit holds back: the notes the leaking character wrote in this reply, which would make it canon. */
function holdLeakNotes(state, K, items) {
  for (const who of unique(arr(items).map((i) => i.who))) {
    const kept = arr(state.notebook[who]).filter((n) => n.src !== K);
    if (kept.length) state.notebook[who] = kept;
    else delete state.notebook[who];
  }
}

/** The open hits of the replies on the active line, for the badge: [{key, msgId, swipe, who, factId, text, quote}]. */
function openLeaks(state, keys) {
  const on = new Set(keys);
  const out = [];
  for (const [key, rec] of Object.entries(isObj(state.leaks) ? state.leaks : {})) {
    if (!on.has(key) || !isObj(rec)) continue;
    const at = key.lastIndexOf("#");
    for (const it of arr(rec.items)) if (isObj(it) && it.status === "open") out.push({ key, msgId: key.slice(0, at), swipe: Number(key.slice(at + 1)) || 0, who: str(it.who), factId: str(it.factId), text: str(it.text), quote: str(it.quote), ...(str(it.remote) ? { remote: str(it.remote) } : {}) });
  }
  return out;
}

/** POST /dashboard/leak { chatId, key, who, factId, op: "found" | "ignore" }: the user's answer to a badge. */
function leakRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const op = str(b.op);
  if (op !== "found" && op !== "ignore") return ok({ error: "op must be found or ignore" }, 400);
  const { state, existed, before } = loadStateFor(fsx, chatId);
  const rec = existed && isObj(state.leaks) ? state.leaks[str(b.key)] : null;
  const item = isObj(rec) ? arr(rec.items).find((i) => isObj(i) && i.who === str(b.who) && i.factId === str(b.factId) && i.status === "open") : null;
  if (!item) return ok({ error: "no such open hit" }, 404);
  item.status = op === "found" ? "found" : "ignored";
  item.answeredAt = Date.now();
  saveState(fsx, { chatId, state, before });
  return ok({ ok: true, leaks: openLeaks(state, activeLine((readChat(fsx, chatId) || { msgs: [] }).msgs).map((l) => l.key)) });
}

/** Fast mode, the second pass: the small call's answer for the reply that was just committed. */
function finishLeakCheck(host, input) {
  const fsx = host.fs;
  const check = input.leakCheck;
  const r = host.llm.results.leak;
  const { state, existed, before } = loadStateFor(fsx, input.chatId);
  // nothing usable (a failed call, an edit since): the reply simply goes unchecked
  if (!existed || !r || r.error || !isObj(state.snapshots[check.key])) return ok({ ok: true, leakCheck: "skipped" });
  const out = parseSensorText(r.text);
  const hits = cleanLeaks(out && out.leaks, check.cands);
  if (!hits.length) return ok({ ok: true, leakCheck: "clear" });
  holdLeakNotes(state, check.key, hits);
  recordLeaks(state, check.key, hits, Date.now());
  saveState(fsx, { chatId: input.chatId, state, before });
  return ok({ ok: true, leakCheck: "hit", leaks: hits.length });
}

/** Fast mode: the small call made only when step A found candidates. */
function askLeakCheck(host, ctx) {
  const model = str(ctx.cfg.sensorModel) || helperModelOf(ctx.fsx) || str(ctx.meta.model);
  host.llm.request("leak", {
    ...(model ? { model } : {}),
    systemPrompt: "You check a roleplay for one kind of mistake: a character acting on a secret they do not know. Answer with JSON only.",
    messages: [{ role: "user", content: expandNamesFor(ctx.fsx, ctx.meta, leakCheckText(ctx) + "\n\n" + newMessagesText(arr(ctx.newMsgs), storyView(ctx.fsx, ctx.meta))) }],
    ...callParams(ctx.fsx, ctx.cfg, ctx.meta, 0),
  });
}

/** What the new messages say about time (readTimeWords): from the player's lines only (they move the story's clock), or from all of them (the sensor's hint). */
const timeHintOf = (msgs, onlyUser) => readTimeWords(arr(msgs).filter((m) => !onlyUser || (m && m.role === "user")).map((m) => str(m && m.text)));

function sensorUser(ctx) {
  return [
    castText(ctx),
    previousStateText(ctx),
    ...notebookTexts(ctx),
    ...[threadCheckText(ctx), planCheckText(ctx), sceneCheckText(ctx)].filter(Boolean),
    ...[backdropText(ctx)].filter(Boolean),
    ...[leakCheckText(ctx)].filter(Boolean),
    ...scanBlocks(ctx),
    ...[timeWordsText(timeHintOf(ctx.newMsgs, false))].filter(Boolean),
    newMessagesText(ctx.newMsgs, storyView(ctx.fsx, ctx.meta)),
  ].join("\n\n");
}

// ---------- the chat's background by scene (World DM backgrounds, user 2026-10-19) ----------
// Off unless the chat's meta.autoBackground is on: then the sensor, in the call it makes anyway, picks the image
// of the chat's background folder (library.json) that fits where the scene is now, by place or mood. The app
// sets the chat's background from the snapshot's `background`; no pick, or one not in the folder, changes nothing.
const BACKDROPS_MAX = 40;
export function backdropChoices(fsx, meta) {
  const a = isObj(meta) && isObj(meta.autoBackground) ? meta.autoBackground : null;
  if (!a || a.on !== true || !str(a.folderId)) return [];
  const lib = readJson(fsx, "library.json", {});
  const seen = new Set();
  const out = [];
  for (const b of arr(isObj(lib) ? lib.backgrounds : null)) {
    if (!isObj(b) || b.folderId !== a.folderId || !str(b.name) || seen.has(str(b.name).toLowerCase())) continue;
    seen.add(str(b.name).toLowerCase());
    out.push({ name: str(b.name).slice(0, 60), tags: arr(b.tags).map(str).filter(Boolean).slice(0, 6) });
    if (out.length >= BACKDROPS_MAX) break;
  }
  return out;
}

/** Is the chat's picture checkbox on ("draw the places the folder has no picture of")? Only with the switch and a folder. */
export function backdropDrawOn(meta) {
  const a = isObj(meta) && isObj(meta.autoBackground) ? meta.autoBackground : null;
  return !!a && a.on === true && !!str(a.folderId) && a.draw === true;
}

export function backdropText(ctx) {
  const draw = ctx.backdropDraw === true;
  if (!arr(ctx.backdrops).length && !draw) return "";
  const now = ctx.base && ctx.base.snap && str(ctx.base.snap.background);
  const keep = now ? " Now shown: " + now + "; keep it unless the place or the mood clearly changed." : "";
  if (!draw) {
    return [
      "Backgrounds: also add \"background\" to your JSON: the name of the image below that fits where the scene is at the end of the new messages, by place first, then by time, weather and mood; null when none fits." + keep,
      ...ctx.backdrops.map((b) => "- " + b.name + (b.tags.length ? ": " + b.tags.join(", ") : "")),
    ].join("\n");
  }
  // drawing is on: a place with no picture may be named, and the app draws it
  const have = arr(ctx.backdrops);
  return [
    (have.length
      ? "Backgrounds: also add \"background\" to your JSON: the name of the image below that fits where the scene is at the end of the new messages, by place first, then by time, weather and mood. When none fits the place, name the place in a short name instead (two to four lowercase words, like \"old mill at dusk\"): a picture is drawn for it. Null only when the scene has no clear place."
      : "Backgrounds: also add \"background\" to your JSON: the place where the scene is at the end of the new messages, in a short name (two to four lowercase words, like \"old mill at dusk\"); a picture is drawn for it. Null when the scene has no clear place.") + keep,
    ...have.map((b) => "- " + b.name + (b.tags.length ? ": " + b.tags.join(", ") : "")),
  ].join("\n");
}

/** The sensor's pick: an image of the folder; with `allowNew` (the picture checkbox) also a short place name the folder has no picture of. */
export function readBackdrop(v, choices, allowNew) {
  if (typeof v !== "string") return null;
  const name = str(v).toLowerCase();
  const hit = name ? arr(choices).find((b) => b.name.toLowerCase() === name) : null;
  if (hit) return hit.name;
  // the same place worded differently ("Lyra's quarters at night" for lyra_quarters): its name has the same words (#278); tags
  // are left out here, a tag like "castle" would send every castle scene to one hall
  const key = backdropWordKey(name);
  const near = key ? arr(choices).find((b) => backdropWordKey(b.name) === key) : null;
  if (near) return near.name;
  return allowNew === true && name ? str(v).replace(/\s+/g, " ").slice(0, 60) : null;
}

// a copy of PLACE_NOISE and placeWordKey in src/lib/world-backgrounds.ts (plugins cannot import the app); a test keeps them equal
// lexicon:start
const BACKDROP_NOISE = new Set([
  "a", "an", "the", "at", "in", "on", "of", "by", "near", "during", "inside", "outside", "with", "and",
  "night", "nighttime", "day", "daytime", "dawn", "dusk", "morning", "evening", "afternoon", "noon", "midnight",
  "sunset", "sunrise", "twilight", "rain", "rainy", "storm", "stormy", "snow", "snowy", "fog", "foggy", "winter",
  "summer", "autumn", "spring", "late", "early", "now", "again", "time",
  "у", "в", "на", "біля", "при", "під", "час", "і", "та", "вночі", "вдень", "вранці", "ввечері", "ніч", "день",
  "ранок", "вечір", "світанок", "сутінки", "дощ", "сніг", "зима", "літо", "осінь", "весна",
]);
// lexicon:end

/** The words that name a place, sorted, without small words and time of day; empty when nothing is left. */
export function backdropWordKey(name) {
  const words = String(name ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter((w) => w.length > 1 && !BACKDROP_NOISE.has(w));
  return [...new Set(words)].sort().join(" ");
}

const classOf = (soul) => (soul && CLASSES.includes(soul.class) ? soul.class : "neutral");

// ---------- reading the sensor's reply ----------
/**
 * The first balanced {...} of the text, trailing commas dropped. When it never
 * closes (the reply was cut off), `cuts` holds the text up to each comma with
 * the open brackets closed, newest first, to salvage what came before.
 */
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

/**
 * A careful repair of an answer that is almost JSON (#700): comments, a line break inside a string and a quote mark a model forgot to
 * escape. A quote closes its string only where one can end: before a comma that a next value follows, a bracket or a colon.
 */
function repairJson(s) {
  let out = "";
  let inString = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (!inString) {
      if (ch === "/" && s[i + 1] === "/") {
        while (i < s.length && s[i] !== "\n") i++;
        out += "\n";
      } else if (ch === "/" && s[i + 1] === "*") {
        const end = s.indexOf("*/", i + 2);
        i = end < 0 ? s.length : end + 1;
      } else {
        out += ch;
        if (ch === "\"") inString = true;
      }
      continue;
    }
    if (ch === "\\") {
      out += ch + (s[i + 1] ?? "");
      i++;
    } else if (ch === "\n") out += "\\n";
    else if (ch === "\r") continue;
    else if (ch === "\t") out += " ";
    else if (ch === "\"") {
      const rest = s.slice(i + 1, i + 400);
      const ends = /^\s*(?:[}\]:]|$|,\s*(?:["{}\[\]\d-]|(?:true|false|null)\b|\/[/*]|$)|\/[/*])/.test(rest);
      out += ends ? ch : "\\\"";
      if (ends) inString = false;
    } else out += ch;
  }
  return out;
}

/** The keys a report is made of. An object with none of them is no report, whatever it is. */
const REPORT_KEYS = new Set((
  "present struck minutes time day date place weather scene events chars userAt userGone objects learned said told retire names threads people " +
  "blindSpot edges pairEvents background leaks agenda plans agreements"
).split(" "));
const isReport = (v) => isObj(v) && Object.keys(v).some((k) => REPORT_KEYS.has(k));

/** The sensor's JSON. A reply cut off mid-way keeps its complete fields, marked `__partial`; one in a wrapper (`{"report": {...}}`) is taken out of it. */
export function parseSensorText(text) {
  // a model that writes its thinking inline (no reasoning tags in the preset) puts it first; braces in it are not the answer
  let s = String(text || "").replace(/^\s*<(think|thinking|reasoning)>[\s\S]*?<\/\1>/i, "").trim();
  const fence = /```(?:json)?\s*([\s\S]*?)(?:```|$)/i.exec(s);
  if (fence) s = fence[1];
  const unwrap = (v) => {
    if (isReport(v)) return v;
    const inner = Object.values(v).filter(isReport);
    return inner.length === 1 ? { ...inner[0], ...(v.__partial ? { __partial: true } : {}) } : v;
  };
  const { body, cuts } = firstObject(s);
  const whole = body ? parseObj(body) : null;
  if (whole) return unwrap(whole);
  const start = s.indexOf("{");
  const mended = start < 0 ? { body: null, cuts: [] } : firstObject(repairJson(s.slice(start)));
  const again = mended.body ? parseObj(mended.body) : null;
  if (again) return unwrap(again);
  for (const cut of [...cuts.slice(0, 60), ...mended.cuts.slice(0, 60)]) {
    const v = parseObj(cut);
    if (v) return unwrap({ ...v, __partial: true });
  }
  return null;
}

/** Why an answer cannot be used, or "" when it can. */
const unreadable = (out) => (!out ? "sensor reply was not JSON" : isReport(out) ? "" : "sensor reply had no known fields");

/** Words a small model writes for "I have nothing here" (#700). They are no place, mood or name of anything. */
const FILLER_WORD = /^(?:unknown|unspecified|undefined|not (?:specified|stated|mentioned|shown|known|given|applicable|described)|n\/?a|null|same(?: as (?:before|above|previous))?|unchanged|no changes?|tbd|text|name|[-–—.…?]+)\.?$/i;
const NONE = /^(?:none|nothing|no one|nobody|no|nil|empty)\.?$/i;
/** A condition that says the body is well again: the wound or the sleep before it is over. */
const WELL = /^(?:none|nothing|no|no (?:injur(?:y|ies)|wounds?|condition)|fine|ok(?:ay)?|normal|healthy|well|unharmed|uninjured|unhurt|healed|recovered|awake|sober)\.?$/i;

/**
 * The report without filler words, before anything is worked out from it (a place called "same" cleared the positions and the things).
 * `conditionOver` and `goalOver` on a character say that the one before is over.
 */
export function cleanReport(out) {
  const blank = (v) => typeof v === "string" && (FILLER_WORD.test(v.trim()) || NONE.test(v.trim()));
  const o = { ...out };
  for (const k of ["place", "weather", "userAt", "time", "date"]) if (blank(o[k])) delete o[k];
  if (typeof o.userGone === "string") {
    const g = o.userGone.trim();
    if (NONE.test(g) || /^(?:false|here|present|in the scene|still here|not gone)\.?$/i.test(g)) o.userGone = "";
    else if (FILLER_WORD.test(g)) delete o.userGone;
    else if (/^(?:yes|true|gone|left|away)\.?$/i.test(g)) o.userGone = "elsewhere";
  }
  for (const k of ["present", "struck", "retire"]) if (Array.isArray(o[k])) o[k] = o[k].filter((n) => !blank(n));
  const textOf = (l) => (isObj(l) && !str(l.text) && (str(l.what) || str(l.fact)) ? { ...l, text: str(l.what) || str(l.fact) } : l);
  for (const k of ["learned", "said", "people"]) if (Array.isArray(o[k])) o[k] = o[k].map(textOf).filter((l) => !isObj(l) || !blank(l.text));
  if (Array.isArray(o.names)) o.names = o.names.map((n) => (isObj(n) && blank(n.calls) ? { ...n, calls: "" } : n));
  if (isObj(o.objects) && Array.isArray(o.objects.add)) o.objects = { ...o.objects, add: o.objects.add.filter((x) => !blank(isObj(x) ? x.text ?? x.item : x)) };
  if (isObj(o.threads) && Array.isArray(o.threads.open)) o.threads = { ...o.threads, open: o.threads.open.filter((t) => !blank(isObj(t) ? t.text : t)) };
  if (isObj(o.blindSpot)) o.blindSpot = Object.fromEntries(Object.entries(o.blindSpot).filter(([, v]) => !blank(v)));
  if (isObj(o.chars)) {
    o.chars = Object.fromEntries(Object.entries(o.chars).filter(([n]) => !blank(n)).map(([n, c0]) => {
      if (!isObj(c0)) return [n, c0];
      const c = { ...c0 };
      if (typeof c.condition === "string" && WELL.test(c.condition.trim())) c.conditionOver = true;
      if (typeof c.goal === "string" && NONE.test(c.goal.trim())) c.goalOver = true;
      for (const k of ["mood", "condition", "goal", "leads", "at", "thought"]) if (blank(c[k]) || (k === "condition" && c.conditionOver)) delete c[k];
      for (const k of ["outfit", "holding"]) {
        // "nothing" in the hands is news; an outfit of "none" is a model with nothing to say
        if (typeof c[k] === "string" && blank(c[k])) {
          if (k === "holding" && NONE.test(c[k].trim())) c[k] = "";
          else delete c[k];
        } else if (isObj(c[k])) {
          const keep = (x) => (isObj(x) ? str(x.id) || !blank(x.text) : !blank(x));
          c[k] = { ...c[k], ...(Array.isArray(c[k].see) ? { see: c[k].see.filter(keep) } : {}), ...(Array.isArray(c[k].add) ? { add: c[k].add.filter(keep) } : {}) };
        }
      }
      return [n, c];
    }));
  }
  return o;
}

/** Conditions that last beyond the moment they are seen in, and how many readings one is still told with no news about it. */
const LASTING = /wound|injur|bleed|bruis|broken|fractur|burn|sprain|\bcut\b|gash|stab|\bshot\b|bandag|stitch|concuss|limp|blind|paraly|poison|infect|fever|\bsick|\bill\b|\bflu\b|pregnan|drunk|tipsy|hung ?over|drugged|asleep|sleeping|unconscious|passed out|exhaust|weak|\btied\b|\bbound\b|cuffed|chained/i;
const CONDITION_TURNS = 12;
const ASLEEP = /\b(?:asleep|sleeping|unconscious|passed out|knocked out|fainted|in a coma)\b/i;

// ---------- applying the sensor's report: the snapshot ----------
const TEXT_FIELDS = ["mood", "condition", "outfit", "holding", "goal", "leads"];
/** The sensor's word for remote contact, or null for in person (or a word it does not know). */
export function contactOf(v) {
  const t = str(v).toLowerCase();
  if (/video/.test(t)) return "video";
  if (/text|messag|sms|chat|dm\b/.test(t)) return "text";
  if (/call|phone/.test(t)) return "call";
  if (/letter|mail|note/.test(t)) return "letter";
  return null;
}
const CONTACT_WORDS = { text: "by text messages", call: "on a call", video: "on a video call", letter: "by letters" };
/**
 * What someone in touch from elsewhere can perceive of the user's character (Molfar.Vertep#289): a channel passes only its
 * own kind. Without it the model reads a message whole, action and sent text together, and the far character "knows" the
 * kettle was put on. `names` is a list; `user` is the player's character. About 25 tokens, inside the Dashboard row's
 * 200 for the scene line and the rest (`insertCeiling`).
 */
export function remoteSenses(kind, names, user) {
  const list = arr(names).filter(Boolean);
  if (!list.length || !CONTACT_WORDS[kind]) return "";
  const who = list.join(", ");
  const one = list.length === 1;
  if (kind === "call") return who + (one ? " only hears " : " only hear ") + user + ": the voice and the sounds near the phone, nothing done in silence.";
  if (kind === "video") return who + (one ? " sees " : " see ") + "only what is in " + user + "'s camera and " + (one ? "hears" : "hear") + " what is near it.";
  return who + (one ? " knows " : " know ") + "only the words " + user + " sends; what " + user + " does meanwhile, " + who + (one ? " does" : " do") + " not know.";
}
const CLOCK_DAY_MAX = 99999;
const BAND_WORDS = ["dawn", "morning", "late morning", "day", "evening", "night"];

function bandOfHour(h) {
  if (h >= 5 && h < 7) return "dawn";
  if (h >= 7 && h < 10) return "morning";
  if (h >= 10 && h < 12) return "late morning";
  if (h >= 12 && h < 17) return "day";
  if (h >= 17 && h < 21) return "evening";
  return "night";
}

const pad2 = (n) => (n < 10 ? "0" : "") + n;

// Where each part of the day starts on the clock: a story that only says "evening" still gets a running clock (marked approx).
const BAND_ANCHOR = { dawn: 6 * 60, morning: 9 * 60, "late morning": 11 * 60, day: 14 * 60, evening: 19 * 60, night: 23 * 60 };
/** How long the weather stands into a new day with nothing said about it (minutes): a talk past midnight keeps its rain. */
const WEATHER_HOLDS = 6 * 60;
/** Words a sensor writes for a time besides the six parts of the day (#698). */
const CLOCK_WORDS = {
  noon: "12:00", midday: "12:00", midnight: "00:00", afternoon: "day", "early afternoon": "day", "late afternoon": "day", daytime: "day",
  "early morning": "dawn", sunrise: "dawn", "mid-morning": "late morning", "early evening": "evening", sunset: "evening", dusk: "evening", twilight: "evening",
  "late evening": "night", "late night": "night", nighttime: "night",
};
/** The sensor's time as "HH:MM" or a part of the day: "9:30 PM", "21:30:00", "about 21:30" and "afternoon" are read too. */
function clockWord(v) {
  const t = str(v).trim().toLowerCase().replace(/^(?:about|around|~|≈)\s*/, "");
  if (Object.hasOwn(CLOCK_WORDS, t)) return CLOCK_WORDS[t];
  const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/.exec(t);
  if (!m || (!m[2] && !m[3])) return t;
  return clock24(Number(m[1]), m[2] ? Number(m[2]) : 0, m[3] || "") || "";
}
const hhmm = (total) => pad2(Math.floor(total / 60)) + ":" + pad2(total % 60);

/**
 * The clock after this turn.
 *
 * `time` is what the clock shows at the END of the new messages, so a time the text names is where the clock stands and the
 * minutes are not added on top of it (a sensor that wrote "morning" and 480 minutes for a night's sleep made 09:00 + 8 h = 17:00,
 * and the next "next morning" then jumped a day). Minutes move the clock only when no new time is named, or when the time named
 * is the one the Previous state already shows (a copy, not news). A part of the day the minutes already reach is taken as
 * that moment, not the start of the part. `hint` is what readTimeWords found in the story text: a jump of more than one
 * day needs words behind it (a sensor that invents "day 3" after a night's sleep moves the day by one at most).
 */
// A clock the user set by hand (`hand`, Molfar.Vertep#490) stands where the user put it: minutes move it on, but a time or a part
// of the day the sensor names is taken only when the player's own lines state one (`hint`); the sensor's guess is not news.
// A time the text states clears the mark.
// `story` is what ALL the new messages say about time, the reply too: it moves nothing by itself, but a day the sensor reports is
// not an invented one when the reply says "three days later" (#698).
export function advanceClock(prevClock, out, op, hint, story) {
  const words = story || hint;
  out = { ...out, time: clockWord(out.time) };
  const c = { day: 1, time: null, minutes: 0, band: null, place: null, weather: null, ...(prevClock || {}) };
  if (c.hand === true && !(hint && (hint.time || hint.band))) out = { ...out, time: undefined };
  // the date is worked out from the chat's calendar when the clock is read, never kept in a snapshot
  delete c.date;
  const prevDay = c.day;
  const prevTotal = c.time ? Number(c.time.split(":")[0]) * 60 + Number(c.time.split(":")[1]) : null;
  const m = num(out.minutes);
  const mins = op === "continue" || !Number.isFinite(m) ? 0 : clamp(Math.round(m), 0, MAX_MINUTES);
  const day = num(out.day);
  // the day count only goes forward: a model that writes "day 1" in a continued chat does not set it back
  if (Number.isFinite(day) && day >= c.day) {
    const said = words ? Math.max(Math.floor(Number(words.dayNo) || 0), c.day + Math.floor(Number(words.days) || 0)) : 0;
    c.day = Math.min(Math.floor(day), words && prevClock ? Math.max(c.day + 1, said) : Infinity);
  }
  // where the time the text states falls on the clock (minutes after midnight), or null when it states none
  let stated = null;
  // the clock was set by a time the text named: the minutes do not move it again
  let fixed = false;
  const t = str(out.time);
  const hm = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (hm && Number(hm[1]) < 24 && Number(hm[2]) < 60) {
    const at = Number(hm[1]) * 60 + Number(hm[2]);
    // the Previous state's own exact time written back is not news: the minutes move it
    if (!(prevTotal !== null && at === prevTotal && c.approx !== true)) {
      c.time = pad2(Number(hm[1])) + ":" + hm[2];
      stated = at;
      fixed = true;
      delete c.approx;
      delete c.hand;
    }
  } else if (BAND_WORDS.includes(t.toLowerCase())) {
    const band = t.toLowerCase();
    // the part of the day the clock already shows stands; another part sets the clock to that part's start
    if (!(c.time && bandOfHour(Number(c.time.split(":")[0])) === band)) {
      const reach = prevTotal !== null && mins > 0 ? prevTotal + mins : null;
      if (reach !== null && bandOfHour(Math.floor((reach % 1440) / 60)) === band) {
        // the minutes land inside that part: that moment, not its start
        if (c.day === prevDay) c.day += Math.floor(reach / 1440);
        c.time = hhmm(reach % 1440);
        c.approx = true;
        stated = reach % 1440;
      } else {
        c.time = null;
        stated = BAND_ANCHOR[band];
      }
      c.band = band;
      fixed = true;
      delete c.hand;
    }
  }
  // a new day the sensor claims while the time it names is later than the clock's (no midnight between), and no word in the text
  // jumps a day, is an invented day: sleeping through a night is not a new day (the sensor wrote "day 3" after a sleep in day 2)
  if (words && !(words.days > 0) && stated !== null && prevTotal !== null && c.day === prevDay + 1 && stated > prevTotal && !(words.dayNo >= c.day)) c.day = prevDay;
  // a time of day well before the clock's, with no new day number: the story went past midnight ("the next morning",
  // "07:00" after 23:00). Without this the clock rewinds inside the same day and every date after it is a day short (#207).
  // A small step back is the sensor correcting itself and stays on the same day.
  if (stated !== null && prevTotal !== null && c.day === prevDay && prevTotal - stated > NEW_DAY_BACK) c.day += 1;
  if (!c.time && c.band && BAND_ANCHOR[c.band] !== undefined) {
    c.time = hhmm(BAND_ANCHOR[c.band]);
    c.approx = true;
  }
  c.minutes = mins;
  if (c.time && fixed) {
    const total = Number(c.time.split(":")[0]) * 60 + Number(c.time.split(":")[1]);
    c.band = bandOfHour(Math.floor(total / 60));
    // what the minutes field shows: how far the clock really moved
    if (prevTotal !== null) c.minutes = clamp((c.day - prevDay) * 1440 + total - prevTotal, 0, MAX_MINUTES);
  } else if (c.time) {
    const parts = c.time.split(":");
    const total = Number(parts[0]) * 60 + Number(parts[1]) + c.minutes;
    // a day the sensor already moved this turn is the midnight these minutes cross: not counted twice
    if (c.day === prevDay) c.day += Math.floor(total / 1440);
    const rest = total % 1440;
    c.time = pad2(Math.floor(rest / 60)) + ":" + pad2(rest % 60);
    c.band = bandOfHour(Math.floor(rest / 60));
  }
  if (str(out.place)) c.place = cut(str(out.place), 200);
  if (str(out.weather)) c.weather = cut(str(out.weather), 200);
  // the sensor names the weather only when the text does: yesterday's snow does not fall on the story for ever (#698)
  else if (c.day > prevDay && prevClock) {
    const now = c.time ? Number(c.time.split(":")[0]) * 60 + Number(c.time.split(":")[1]) : null;
    if (now === null || prevTotal === null || (c.day - prevDay) * 1440 + now - prevTotal >= WEATHER_HOLDS) c.weather = null;
  }
  return c;
}

// lexicon:start (the words of time in Ukrainian, Russian and English: data, the one place the plugin source may hold other scripts)
// ---------- time words in the story text (Ukrainian, Russian, English) ----------
// The sensor is a small model and often reads "half an hour later" or "the next day at 9:30" as nothing, and the story model
// writes its next reply before the sensor has seen the player's line. Code reads the plain, explicit phrases itself, outside
// direct speech (a promise in a line of dialogue is not time that passed): how long ("через півгодини", "two hours later"), a
// time ("о 9:30", "at 9 pm"), a jump of days ("наступного ранку", "three days later"). The result is a hint for the sensor, a
// fallback for what it missed, and the clock of the next reply while the sensor has not read the player's line.
const L0 = "(?<![\\p{L}\\p{N}])";
const L1 = "(?![\\p{L}\\p{N}])";
const NUMBER_WORDS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45, sixty: 60, пару: 2,
  один: 1, одну: 1, одна: 1, два: 2, дві: 2, три: 3, чотири: 4, "п'ять": 5, шість: 6, сім: 7, вісім: 8, "дев'ять": 9, десять: 10,
  одинадцять: 11, дванадцять: 12, "п'ятнадцять": 15, двадцять: 20, тридцять: 30, сорок: 40,
  две: 2, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, одиннадцать: 11, двенадцать: 12, пятнадцать: 15,
  двадцать: 20, тридцать: 30,
};
const UNIT_KIND = {
  m: "хвилину хвилини хвилин хвилина хв минуту минуты минут минута мин minute minutes min mins",
  h: "годину години годин година час часа часов hour hours hr hrs",
  d: "день дня дні днів дней добу доби діб сутки суток day days",
  w: "тиждень тижні тижнів тижня неделю недели недель неделя week weeks",
};
// the unit words that stand for one when no number comes before them ("через годину")
const UNIT_ONE = new Set("хвилину минуту minute хвилина минута годину година час hour день добу сутки day тиждень неделю week".split(" "));
const unitKindOf = (w) => Object.keys(UNIT_KIND).find((k) => UNIT_KIND[k].split(" ").includes(w)) || null;
const POD = "ранку|вечора|ночі|дня|утра|вечера|ночи|am|pm|a\\.m\\.|p\\.m\\.";
const PREP = "(?:о|об|в|у|к|коло|близько|около|приблизно|about|at|around|by)";
const NUM_RE = "(\\d{1,3}|" + Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join("|") + ")";
const AFTER = "(?:через|спустя|після|после|after)";
const FILLER = "(?:(?:буквально|ровно|примерно|приблизно|около|about|just|only|almost)\\s+)?";
const RE_THROUGH = new RegExp(L0 + AFTER + "\\s+" + FILLER + "(?:" + NUM_RE + "\\s+)?(\\p{L}{2,12})" + L1, "gu");
const RE_LATER = new RegExp(L0 + "(?<!half\\s)" + NUM_RE + "\\s+(\\p{L}{2,12})\\s+(?:later|passed|went by|пізніше|позже)" + L1, "gu");
const RE_PASSED = new RegExp(L0 + "(?:минуло|минула|минули|пройшло|пройшла|пройшли|прошло|прошла|прошли|passed|elapsed)\\s+(?:" + NUM_RE + "\\s+)?(\\p{L}{2,12})" + L1, "gu");
const RE_HALF = new RegExp(L0 + "(?:" + AFTER + "\\s+(?:пів\\s?години|півгодини|полчаса|пол\\s?часа|half an hour)|half an hour (?:later|passed))" + L1, "gu");
const RE_HALF_MORE = new RegExp(L0 + "(?:" + AFTER + "\\s+(?:півтори\\s+години|полтора\\s+часа|an hour and a half)|an hour and a half later)" + L1, "gu");
const RE_CLOCK = new RegExp(L0 + PREP + "\\s+(\\d{1,2}):(\\d{2})(?!\\d)(?:\\s*(" + POD + "))?", "gu");
const RE_POD = new RegExp(L0 + PREP + "\\s+(\\d{1,2})(?:[.:](\\d{2}))?(?!\\d)\\s*(?:(?:годин\\p{L}*|год\\.?|o'clock|часов|часа|час)\\s*)?(" + POD + ")" + L1, "gu");
const RE_NIGHT = new RegExp(L0 + "(?:опівночі|в\\s+полночь|at\\s+midnight)" + L1, "gu");
const RE_NOON = new RegExp(L0 + "(?:опівдні|в\\s+полдень|at\\s+noon)" + L1, "gu");
const RE_NEXT_UK_RU = new RegExp(
  L0 + "(?:на\\s+)?(?:наступн(?:ого|ий|ому|а|е|у)|следующ(?:его|ий|ем|ую|ему|ее|ей))\\s+(дня|день|ранку|ранок|вечора|вечір|вечером|вечер|утром|утра|утро|ночі|ночь|дні)" + L1, "gu");
const RE_NEXT_EN = new RegExp(L0 + "(?:the\\s+)?(?:next|following)\\s+(day|morning|evening|afternoon|night)" + L1, "gu");
const RE_NEXT_OTHER = new RegExp(L0 + "(?:наутро|на\\s+другий\\s+день|на\\s+другой\\s+день|the\\s+day\\s+after)" + L1, "gu");
const RE_DAYNO = new RegExp(L0 + "(?:день|day|дня)\\s+(\\d{1,4})" + L1, "gu");
const NEXT_BAND = { ранку: "morning", ранок: "morning", утром: "morning", утра: "morning", утро: "morning", morning: "morning", вечора: "evening", вечір: "evening", вечером: "evening", вечер: "evening", evening: "evening", ночі: "night", ночь: "night", night: "night" };

// words that put a sentence in the future or into a wish: a time in it is a plan, not where the story is (#698)
const RE_AHEAD = new RegExp(
  L0 + "(?:tomorrow|let's|(?:i|we|you|he|she|it|they|that|there)(?:'ll|\\s+will|\\s+shall)|(?:am|are|is|'m|'re|'s) going to|gonna|" +
    "завтра|післязавтра|послезавтра|давай|давайте|буду|будеш|буде|будемо|будете|будуть|будешь|будет|будем|будут)" + L1, "iu");
/** A `*...*` span that is an action and not a stressed word: three words, a whole sentence, or the start of the line. */
const isAction = (line, at, inner) => inner.trim().split(/\s+/).length >= 3 || /[.!?…]$/.test(inner.trim()) || !line.slice(0, at).trim();

/**
 * In a message that marks actions with asterisks and has no quote marks, what stands beside the asterisks is speech (`*I smile.*
 * Dinner at 8:30 tomorrow?`): only the actions of such a line tell time. A line with no asterisks stays as it is.
 */
function actionsOnly(text) {
  if (/["“”«»„]/.test(text)) return text;
  return text
    .split("\n")
    .map((line) => {
      const spans = [...line.matchAll(/(?<!\*)\*(?!\*)([^*\n]+)\*(?!\*)/g)];
      return spans.some((m) => isAction(line, m.index, m[1])) ? spans.map((m) => m[1]).join(" ") : line;
    })
    .join("\n");
}

/** Without the sentences that ask or speak of what is ahead. */
const withoutPlans = (text) =>
  text
    .split(/(?<=[.!?…])(?=\s+[^\p{Ll}\s])|(?<=\n)/u)
    .filter((part) => !/\?["»”*]*\s*$/.test(part) && !RE_AHEAD.test(part))
    .join("");

/** The text with direct speech, plans and questions, and the spaces a model writes as braille blanks, taken out; lower case. */
function outsideSpeech(text) {
  let s = String(text || "").replace(/[⠀ ​ ]/g, " ").replace(/[’ʼ`´]/g, "'");
  s = actionsOnly(s);
  s = s.replace(/"[^"\n]{0,800}"/g, " ").replace(/“[^”\n]{0,800}”/g, " ").replace(/«[^»\n]{0,800}»/g, " ").replace(/„[^“”\n]{0,800}[“”]/g, " ");
  s = s.replace(/^[ \t]*[—–][^\n]*$/gm, " ");
  return withoutPlans(s).toLowerCase();
}

/** The text without direct speech and without blocks hidden from the reader (a plan, thinking, a comment), its letters as they are. */
function narrationOf(text) {
  return String(text || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(plan|think|thinking|reasoning|analysis|notes?|details)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/"[^"\n]{0,800}"|“[^”\n]{0,800}”|«[^»\n]{0,800}»|„[^“”\n]{0,800}[“”]/g, " ")
    .replace(/^[ \t]*[—–][^\n]*$/gm, " ");
}

/** A time said with a part of the day ("9 pm", "о 9 ранку") as hours and minutes, or null when it is not a time. */
function clock24(h, mi, pod) {
  let hour = h;
  if (pod === "pm" || pod === "p.m." || pod === "вечора" || pod === "вечера") {
    if (hour < 12) hour += 12;
  } else if (pod === "дня") {
    if (hour >= 1 && hour <= 6) hour += 12;
  } else if (pod === "ночі" || pod === "ночи") {
    if (hour === 12) hour = 0;
    else if (hour >= 6 && hour < 12) hour += 12;
  } else if (pod === "ранку" || pod === "утра" || pod === "am" || pod === "a.m.") {
    if (hour === 12) hour = 0;
  }
  return hour < 24 && mi < 60 ? pad2(hour) + ":" + pad2(mi) : null;
}

/**
 * What the story text says about time: { minutes, time, days, band, dayNo, nextBand, hits }. `minutes` is how long it says passed,
 * `time` an exact time it names ("HH:MM", the last one), `days` how many days it jumps, `band` the part of the day a "next
 * morning" names, `dayNo` a day number it writes ("day 5"), `hits` the phrases with what each means (for the sensor's hint).
 * `text` is one message or a list of them: how a message marks its speech is settled per message.
 */
export function readTimeWords(text) {
  const s = arr(Array.isArray(text) ? text : [text]).map(outsideSpeech).join("\n");
  const out = { minutes: 0, time: null, days: 0, band: null, dayNo: 0, nextBand: null, hits: [] };
  if (!s.trim()) return out;
  const hit = (raw, says) => out.hits.push({ text: raw.replace(/\s+/g, " ").trim().slice(0, 60), says });
  let nextDays = 0;
  let spanDays = 0;
  const span = (raw, n, word) => {
    const kind = unitKindOf(word);
    if (!kind || !(n >= 1)) return;
    if (kind === "m") {
      out.minutes += n;
      hit(raw, n + (n === 1 ? " minute" : " minutes"));
    } else if (kind === "h") {
      out.minutes += n * 60;
      hit(raw, n + (n === 1 ? " hour" : " hours"));
    } else {
      const d = kind === "w" ? n * 7 : n;
      spanDays += d;
      hit(raw, d + (d === 1 ? " day" : " days"));
    }
  };
  const count = (numRaw, word) => {
    if (numRaw === undefined) return UNIT_ONE.has(word) ? 1 : 0;
    const n = /^\d+$/.test(numRaw) ? Number(numRaw) : NUMBER_WORDS[numRaw];
    return Number.isFinite(n) ? n : 0;
  };
  for (const m of s.matchAll(RE_THROUGH)) span(m[0], count(m[1], m[2]), m[2]);
  for (const m of s.matchAll(RE_LATER)) span(m[0], count(m[1], m[2]), m[2]);
  for (const m of s.matchAll(RE_PASSED)) span(m[0], count(m[1], m[2]), m[2]);
  for (const m of s.matchAll(RE_HALF)) {
    out.minutes += 30;
    hit(m[0], "30 minutes");
  }
  for (const m of s.matchAll(RE_HALF_MORE)) {
    out.minutes += 90;
    hit(m[0], "90 minutes");
  }
  // an exact time: the last one the text names stands for where the story is now
  const at = [];
  const seen = new Set();
  for (const m of s.matchAll(RE_CLOCK)) {
    seen.add(m.index);
    const v = clock24(Number(m[1]), Number(m[2]), m[3] || "");
    if (v) at.push({ i: m.index, v, raw: m[0] });
  }
  for (const m of s.matchAll(RE_POD)) {
    if (seen.has(m.index)) continue;
    const v = clock24(Number(m[1]), m[2] ? Number(m[2]) : 0, m[3]);
    if (v) at.push({ i: m.index, v, raw: m[0] });
  }
  for (const m of s.matchAll(RE_NIGHT)) at.push({ i: m.index, v: "00:00", raw: m[0] });
  for (const m of s.matchAll(RE_NOON)) at.push({ i: m.index, v: "12:00", raw: m[0] });
  at.sort((a, b) => a.i - b.i);
  for (const a of at) hit(a.raw, a.v);
  if (at.length) out.time = at[at.length - 1].v;
  // a jump to the next day, with the part of the day it names
  for (const m of s.matchAll(RE_NEXT_UK_RU)) {
    nextDays = 1;
    out.nextBand = NEXT_BAND[m[1]] || out.nextBand;
    hit(m[0], "the next " + (NEXT_BAND[m[1]] || "day"));
  }
  for (const m of s.matchAll(RE_NEXT_EN)) {
    nextDays = 1;
    out.nextBand = NEXT_BAND[m[1]] || out.nextBand;
    hit(m[0], "the next " + (NEXT_BAND[m[1]] || "day"));
  }
  for (const m of s.matchAll(RE_NEXT_OTHER)) {
    nextDays = 1;
    if (/наутро/.test(m[0])) out.nextBand = "morning";
    hit(m[0], "the next day");
  }
  for (const m of s.matchAll(RE_DAYNO)) out.dayNo = Math.max(out.dayNo, Number(m[1]));
  out.days = Math.max(nextDays, spanDays);
  out.band = out.nextBand;
  return out;
}

/** Words that are written like a name (folded): with a small letter they are never one, at the start of a sentence only before a comma or an end. */
const NAMELIKE = new Set((
  "will rose mark may hope grace faith joy art dawn summer autumn april june august amber ruby pearl crystal angel hunter chase jack bill pat rob sue drew " +
  "ivy lily daisy holly violet iris olive sage raven robin wren star sky storm rain snow ash cliff dale glen heath reed forest river brook lane dean duke earl " +
  "king queen prince victor frank ernest miles grant lance pierce skip buck bob don gene guy harry josh peg penny jade jasmine melody harmony charity patience " +
  "constance prudence honor destiny gale max nick trip van vin " +
  "any an ані він вона вони воно ви ти ми вин віра надія любов роман вера надежда любовь слава мир світ лев"
).split(" "));

// lexicon:end

/**
 * The hint as it stands against this clock: "the next morning" right after midnight (before five) is the morning of the same
 * calendar day, so it adds no day.
 */
export function settleHint(prevClock, hint) {
  if (!hint || hint.days !== 1 || hint.nextBand !== "morning" || !prevClock || !prevClock.time) return hint;
  const t0 = Number(prevClock.time.split(":")[0]) * 60 + Number(prevClock.time.split(":")[1]);
  return t0 < 300 ? { ...hint, days: 0 } : hint;
}

/**
 * The sensor's report with what the text says put into it: a duration the text states is the minutes when it is longer than
 * the sensor's, a time it names is the time, a jump of days the day. "The next morning" right after midnight (before five) is
 * the same calendar day's morning, so it adds no day.
 */
export function withTimeHints(out, prevClock, hint) {
  if (!hint || !arr(hint.hits).length) return out;
  const o = { ...out, ...(out.time === undefined ? {} : { time: clockWord(out.time) }) };
  const day0 = Number(prevClock && prevClock.day) || 1;
  const days = hint.days;
  if (days > 0) {
    const d = num(o.day);
    if (!Number.isFinite(d) || d < day0 + days) o.day = day0 + days;
  }
  if (hint.time) o.time = hint.time;
  else if (hint.band && !/^\d{1,2}:\d{2}$/.test(str(o.time))) o.time = hint.band;
  if (hint.minutes > 0) {
    const m = num(o.minutes);
    o.minutes = Number.isFinite(m) ? Math.max(m, hint.minutes) : hint.minutes;
    // a part of the day the sensor named while the text only says how long it took is the sensor's guess
    if (!hint.time && !hint.band && BAND_WORDS.includes(str(o.time).toLowerCase())) delete o.time;
  }
  return o;
}

/** The "Time words" block of the sensor input, or "" when the text names none. */
function timeWordsText(hint) {
  if (!hint || !hint.hits.length) return "";
  return [
    "Time words",
    "Code found these time phrases in the new messages, outside direct speech. They are hints, not facts: use one for minutes, time or day only when it tells how much story time passed or what time it is now, never when it is a plan or a promise for later.",
    ...hint.hits.slice(0, 8).map((h) => "- \"" + h.text + "\" = " + h.says),
  ].join("\n");
}

// ---------- the calendar (#113): a date for the day counter ----------
// state.calendar = { start: "YYYY-MM-DD" (the date of story day 1), src: "text" | "today" | "user", off?: true }, or, for a world with
// its own calendar (#272), { custom: { months: [{ name, days }], weekdays?: [name], era?: text }, cstart: { y, m, d, wd? } (the date
// of story day 1: year, month number from 1, day, index of its weekday), src: "user", off?: true }. A custom calendar has no `start`,
// so dateOf() answers null for it and every ISO-date consumer simply sees no date; dateTextOf() is the date as words for either kind.
// The sensor reports `date` only when the text states a whole date; else the date is today's, as of the chat's first
// snapshot. The user can set it or hide it. Snapshots keep the day number; the date is worked out when read.
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const utcOf = (y, m, d) => {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return t;
};
const ymdOf = (t) => String(t.getUTCFullYear()).padStart(4, "0") + "-" + pad2(t.getUTCMonth() + 1) + "-" + pad2(t.getUTCDate());

/** "YYYY-MM-DD" when the text is a real date (year 1 to 9999), else null. */
export function parseYmd(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v));
  if (!m) return null;
  const y = Number(m[1]);
  const t = utcOf(y, Number(m[2]), Number(m[3]));
  return y >= 1 && ymdOf(t) === m[0] ? m[0] : null;
}

export function addDays(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = utcOf(y, m, d);
  t.setUTCDate(t.getUTCDate() + n);
  return ymdOf(t);
}

/** The date of story day `day` under a calendar, or null (no calendar, or hidden). */
export function dateOf(cal, day) {
  if (!isObj(cal) || cal.off === true || !parseYmd(cal.start)) return null;
  return addDays(cal.start, Math.max(1, Math.floor(Number(day) || 1)) - 1);
}

/** Matches what dateWords writes. */
export const DATE_WORDS_RE = /(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) \d{1,2} [A-Z][a-z]+ \d{1,4}/g;

/** "Saturday 26 October 2026". */
export function dateWords(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return WEEKDAY_NAMES[utcOf(y, m, d).getUTCDay()] + " " + d + " " + MONTH_NAMES[m - 1] + " " + y;
}

/** What a world's own calendar may hold (#272). */
export const CUSTOM_LIMITS = { months: 24, days: 100, name: 24, weekdays: 14, era: 24, year: 1000000 };

const oneLine = (v, max) => str(v).replace(/\s+/g, " ").slice(0, max).trim();

/** A custom calendar as it is kept, or null when it is not one: 1 to 24 months of 1 to 100 days with names, up to 14 weekday names, an era text. */
export function cleanCustom(raw) {
  if (!isObj(raw) || !Array.isArray(raw.months) || !raw.months.length || raw.months.length > CUSTOM_LIMITS.months) return null;
  const months = [];
  for (const m of raw.months) {
    const name = isObj(m) ? oneLine(m.name, CUSTOM_LIMITS.name) : "";
    const days = isObj(m) ? Number(m.days) : NaN;
    if (!name || !Number.isInteger(days) || days < 1 || days > CUSTOM_LIMITS.days) return null;
    months.push({ name, days });
  }
  const weekdays = (Array.isArray(raw.weekdays) ? raw.weekdays : []).map((w) => oneLine(w, CUSTOM_LIMITS.name)).filter(Boolean);
  if (weekdays.length > CUSTOM_LIMITS.weekdays) return null;
  const era = oneLine(raw.era, CUSTOM_LIMITS.era);
  return { months, ...(weekdays.length ? { weekdays } : {}), ...(era ? { era } : {}) };
}

/** The date of story day 1 in a custom calendar, as it is kept: { y, m, d, wd? }, or null when it does not fit the months. */
export function cleanCustomStart(raw, custom) {
  if (!isObj(raw) || !custom) return null;
  const y = Number(raw.y);
  const m = Number(raw.m);
  const d = Number(raw.d);
  if (!Number.isInteger(y) || Math.abs(y) > CUSTOM_LIMITS.year || !Number.isInteger(m) || m < 1 || m > custom.months.length) return null;
  if (!Number.isInteger(d) || d < 1 || d > custom.months[m - 1].days) return null;
  const wd = Number(raw.wd);
  const weekdays = custom.weekdays ? custom.weekdays.length : 0;
  return { y, m, d, ...(weekdays && Number.isInteger(wd) && wd >= 0 && wd < weekdays && wd !== 0 ? { wd } : {}) };
}

/** The date of story day 1 of a custom calendar when `present` ({ y, m, d, wd? }) is the date of story day `day`. */
export function customStartFor(custom, present, day) {
  const length = custom.months.reduce((n, m) => n + m.days, 0);
  const steps = Math.max(1, Math.floor(Number(day) || 1)) - 1;
  const at = custom.months.slice(0, present.m - 1).reduce((n, m) => n + m.days, 0) + (present.d - 1) - steps;
  const y = present.y + Math.floor(at / length);
  let rest = ((at % length) + length) % length;
  let m = 0;
  while (rest >= custom.months[m].days) rest -= custom.months[m++].days;
  const n = custom.weekdays ? custom.weekdays.length : 0;
  const wd = n ? (((present.wd || 0) - steps) % n + n) % n : 0;
  return { y, m: m + 1, d: rest + 1, ...(wd ? { wd } : {}) };
}

/** The date of story day `day` in a custom calendar: { y, m, d, month, weekday, text }, or null (no custom calendar, or hidden). */
export function customDateOf(cal, day) {
  if (!isObj(cal) || cal.off === true || !isObj(cal.custom) || !isObj(cal.cstart)) return null;
  const custom = cleanCustom(cal.custom);
  const start = custom ? cleanCustomStart(cal.cstart, custom) : null;
  if (!custom || !start) return null;
  const length = custom.months.reduce((n, m) => n + m.days, 0);
  const steps = Math.max(1, Math.floor(Number(day) || 1)) - 1;
  const before = custom.months.slice(0, start.m - 1).reduce((n, m) => n + m.days, 0);
  const total = before + (start.d - 1) + steps;
  const y = start.y + Math.floor(total / length);
  let rest = total % length;
  let m = 0;
  while (rest >= custom.months[m].days) rest -= custom.months[m++].days;
  const wd = custom.weekdays ? ((start.wd || 0) + steps) % custom.weekdays.length : 0;
  const weekday = custom.weekdays ? custom.weekdays[wd] : "";
  const d = rest + 1;
  const month = custom.months[m].name;
  return { y, m: m + 1, d, wd, month, weekday, text: (weekday ? weekday + " " : "") + d + " " + month + " " + y + (custom.era ? " " + custom.era : "") };
}

/** The date of story day `day` as words, under either kind of calendar: "Saturday 26 October 2026" or "3 Frostmoon 1204 AR"; null with none, or hidden. */
export function dateTextOf(cal, day) {
  const own = customDateOf(cal, day);
  if (own) return own.text;
  const date = dateOf(cal, day);
  return date ? dateWords(date) : null;
}

/** The machine's own date today, "YYYY-MM-DD". */
export function localToday(now) {
  const t = now instanceof Date ? now : new Date();
  return String(t.getFullYear()).padStart(4, "0") + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate());
}

/**
 * Keeps state.calendar in step with the turn of message key K that ended on story day `day` (`keys` = the chat's line up to it). A
 * date the sensor read from the text moves the calendar (unless the user set it); with no calendar yet it starts from today's date.
 * The date belongs to the message it was read in (`dates`), over the calendar from before it (`base`): a rejected swipe or a deleted
 * message takes its date away with it (#698).
 */
export function noteCalendar(state, day, stated, today, K, keys) {
  const cal = isObj(state.calendar) ? state.calendar : null;
  if (cal && cal.src === "user") return;
  if (!cal) state.calendar = { start: addDays(parseYmd(today) || localToday(), -(day - 1)), src: "today" };
  const date = parseYmd(stated);
  if (date && K) {
    const now = state.calendar;
    const base = isObj(now.base) ? now.base : { start: now.start, src: now.src === "text" ? "text" : "today" };
    const dates = Object.entries({ ...(isObj(now.dates) ? now.dates : {}), [K]: addDays(date, -(day - 1)) }).slice(-CALENDAR_DATES);
    state.calendar = { start: base.start, src: "text", ...(now.off === true ? { off: true } : {}), base, dates: Object.fromEntries(dates) };
  }
  // `start` is what this line says, for the readers that take the calendar as it is
  if (isObj(state.calendar.dates)) state.calendar.start = calendarOn(state, arr(keys)).start;
}
/** Dates read from the text that a chat keeps. */
const CALENDAR_DATES = 40;

/** The calendar of one line of the chat: the newest date stated on it, else the calendar from before any was. */
export function calendarOn(state, keys) {
  const cal = isObj(state.calendar) ? state.calendar : null;
  if (!cal || cal.src !== "text" || !isObj(cal.dates)) return cal;
  const { base, dates, ...rest } = cal;
  for (let i = arr(keys).length - 1; i >= 0; i--) if (parseYmd(dates[keys[i]])) return { ...rest, start: dates[keys[i]] };
  return { ...rest, ...(isObj(base) ? base : {}) };
}

/** What the Dashboard shows about the calendar: where it stands and whether it is hidden. null before the first reading. */
export function calendarView(state, day, keys) {
  if (keys) state = { calendar: calendarOn(state, keys) };
  const own = isObj(state.calendar) && isObj(state.calendar.custom) && customStartOf(state.calendar) ? state.calendar : null;
  if (own) {
    // `today`: the date of the present story day in it, which is what the editor starts from
    const now = customDateOf({ ...own, off: false }, day);
    return { source: "user", off: own.off === true, custom: cleanCustom(own.custom), today: now ? { y: now.y, m: now.m, d: now.d, ...(now.wd ? { wd: now.wd } : {}) } : null };
  }
  const c = isObj(state.calendar) && parseYmd(state.calendar.start) ? state.calendar : null;
  return c ? { source: c.src === "text" || c.src === "user" ? c.src : "today", off: c.off === true } : null;
}

/** True when a calendar object is a usable custom one. */
const customStartOf = (cal) => {
  const custom = cleanCustom(cal.custom);
  return custom ? cleanCustomStart(cal.cstart, custom) : null;
};

/** A clock with its date, for views and prompts. A world's own calendar adds `dateText` (the date as words) and no ISO `date`. */
export const clockWithDate = (clock, cal) => {
  if (!isObj(clock)) return clock;
  const own = customDateOf(cal, clock.day);
  return own ? { ...clock, date: null, dateText: own.text } : { ...clock, date: dateOf(cal, clock.day) };
};

// ---------- one person, one name: the entity registry (docs/ENTITY-REGISTRY.md) ----------
// Every name the sensor writes goes through personName(): "user", the Dashboard name of a person the chat already has, a new
// person, or null when the name is no person (a card title, a narrator). The registry file keeps the ids, state.personIds the
// Dashboard names ({ [name]: entity id }, the first name of a person stays the one the Dashboard shows) and state.notPersons
// the labels that are no people (folded). A guess is never merged silently: the pair goes to the registry's suggestions.
const NOT_PERSONS_MAX = 100;
const ALIASES_SHOWN = 4;
const ALIAS_WORDS_MAX = 3;

/** True for a name that was found to be a label (a card title, a narrator), not a person. */
const isNotPerson = (state, name) => {
  const f = regFold(name);
  return !!f && arr(state.notPersons).includes(f);
};

/** The id of the entity a Dashboard name stands for (state.personIds, merges followed), or null. */
function shownId(reg, state, name) {
  const low = String(name).toLowerCase();
  for (const [k, id] of Object.entries(isObj(state.personIds) ? state.personIds : {})) {
    if (k.toLowerCase() !== low) continue;
    const e = regGet(reg, id);
    if (e) return e.id;
  }
  return null;
}

/** A Dashboard name whose id was merged away points at the merge target; one whose id is gone is looked up by its name again, else dropped. */
function repointShown(reg, state) {
  for (const [k, id] of Object.entries(state.personIds)) {
    const e = regGet(reg, id);
    if (e) {
      if (e.id !== id) state.personIds[k] = e.id;
      continue;
    }
    const r = resolveName(reg, k, "person");
    const hit = r && r.id ? regGet(reg, r.id) : null;
    if (hit) state.personIds[k] = hit.id;
    else delete state.personIds[k];
  }
}

/** The first Dashboard name of an entity, or null when it has none yet. */
function shownName(reg, state, id) {
  let via = null;
  for (const [k, v] of Object.entries(isObj(state.personIds) ? state.personIds : {})) {
    const e = regGet(reg, v);
    if (!e || e.id !== id) continue;
    if (v === id) return k;
    via = via || k;
  }
  return via;
}

const setShown = (state, name, id) => {
  if (!isObj(state.personIds)) state.personIds = {};
  if (safeKey(name)) state.personIds[name] = id;
};

/** Why two entities may be one person ("same first name" ...), or null when nothing says so. Compares every spelling of both. */
function whyAlike(a, b) {
  const sa = [a.name, ...a.aliases.map((x) => x.text)];
  const sb = [b.name, ...b.aliases.map((x) => x.text)];
  let why = null;
  for (const x of sa) {
    for (const y of sb) {
      const kx = regTranslit(x);
      if (kx && regScript(x) !== regScript(y) && kx === regTranslit(y)) return "same name in another alphabet";
      const tx = regTokens(x);
      const ty = regTokens(y);
      // a single word that is a word of the other name; two full names that share a word (Alice Yamada, Alice Cooper) are two people
      if (!why && tx.length && ty.length && Math.min(tx.length, ty.length) === 1 && tx.some((w) => ty.includes(w))) why = tx[0] === ty[0] ? "same first name" : "shares a word of the name";
      const fx = regFold(x);
      const fy = regFold(y);
      if (!why && fx !== fy && regLen(fx) >= 4 && regLen(fy) >= 4 && regWithin1(fx, fy)) why = "one letter apart";
    }
  }
  return why;
}

/** Suggest the people a new entity looks like (at most three). */
function suggestLikeness(reg, made) {
  let n = 0;
  for (const e of reg.entities) {
    if (n >= 3) break;
    if (e.kind !== "person" || e.merged || e.id === "user" || e.id === made.id) continue;
    const why = whyAlike(made, e);
    if (why && regSuggest(reg, made.id, e.id, why)) n++;
  }
}

const isUserName = (ctx, s) => isUser(s) || userAll(ctx).some((n) => String(n).toLowerCase() === String(s).toLowerCase());

/**
 * The people the Dashboard already shows (the last snapshot) get their ids: a name that is already mapped stays; a name
 * that resolves to a person another shown name stands for becomes a person of its own with a suggestion, never a silent merge.
 */
function registerShown(ctx, names) {
  const { reg, state } = ctx;
  const taken = new Map();
  const open = [];
  for (const n of names) {
    if (isUserName(ctx, n) || isNotPerson(state, n)) continue;
    const id = shownId(reg, state, n);
    if (id && id !== "user") {
      if (!taken.has(id)) taken.set(id, n);
      setShown(state, n, id);
    } else open.push(n);
  }
  for (const n of open) {
    const r = resolveName(reg, n, "person");
    const e = r && r.id ? regGet(reg, r.id) : null;
    if (e && e.id === "user") continue;
    let id;
    if (e && !taken.has(e.id)) {
      if (r.step > 1) regLearn(reg, e.id, n);
      id = e.id;
    } else {
      const made = regAdd(reg, { name: n, src: "seen" });
      if (!made) continue;
      id = made.id;
      if (e) regSuggest(reg, made.id, e.id, whyAlike(made, e) || "same name");
      else if (r && r.ambiguous) for (const c of r.ambiguous) regSuggest(reg, made.id, c, "two people fit");
      else suggestLikeness(reg, made);
    }
    taken.set(id, n);
    setShown(state, n, id);
  }
}

/** The chat this one continues, for the registry: the carried state's, else the Litopys link. */
const regFromOf = (fsx, chatId, state) => (isObj(state.inherited) && CHAT_ID.test(str(state.inherited.from)) ? str(state.inherited.from) : "") || linkedFrom(fsx, chatId) || null;

/**
 * The chat's registry in ctx.reg, seeded every time (it is idempotent): the persona and every name the user had as `user`;
 * the people of the member cards; the soul keys; the card names and the speaker names of its messages (aliases of the card's
 * person, or, for a card that is no person, entries of state.notPersons). Saved by commitUpdate with the state.
 */
function ensureRegistry(ctx) {
  if (ctx.reg) return ctx.reg;
  const { fsx, chatId, state } = ctx;
  // no data folder (the size estimate of fast mode): an empty registry in memory
  const chat = fsx ? ctx.chat || readChat(fsx, chatId) : null;
  const reg = fsx ? regLoad(fsx, chatId, regFromOf(fsx, chatId, state)) : regNew(chatId || "sample", null);
  ctx.reg = reg;
  ctx.regBefore = JSON.stringify(reg);
  ctx.nameCache = new Map();
  ctx.disp = new Map();
  ctx.idOf = new Map();
  ctx.cardDisplay = new Map();
  if (!isObj(state.personIds)) state.personIds = {};
  if (!Array.isArray(state.notPersons)) state.notPersons = [];
  const users = userAll(ctx).filter((n) => n && n !== NO_USER_NAME);
  const members = chat ? chatCharacters(fsx, chat.meta).members : [];
  // a registry made by an older card reader: card entities the cards no longer produce go (unless the Dashboard uses them), and the
  // soul or story entities that now resolve to a card person are merged into it by regSeed
  regPrune(reg, members, Object.values(state.personIds));
  const personaDoc = fsx && isObj(ctx.meta) && ctx.meta.personaId && CHAT_ID.test(String(ctx.meta.personaId)) ? readJson(fsx, "personas/" + ctx.meta.personaId + ".json", null) : null;
  regSeed(reg, { cards: members, personaText: isObj(personaDoc) ? str(personaDoc.description) : "", personaName: ctx.userName !== NO_USER_NAME ? ctx.userName : users[0] || "", souls: isObj(ctx.souls) ? ctx.souls : {} });
  repointShown(reg, state);
  for (const n of users) regAlias(reg, "user", n, "persona");
  const notPerson = (label) => {
    const f = regFold(label);
    if (!f || state.notPersons.includes(f)) return;
    const r = resolveName(reg, label, "person");
    // a label that means a person (or maybe one of several) is a name, not a title
    if (r && (r.id || r.ambiguous)) return;
    state.notPersons = [...state.notPersons, f].slice(-NOT_PERSONS_MAX);
  };
  const cardPerson = new Map();
  for (const { id, card } of members) {
    const named = regCardNames(card);
    const cardName = str(card.name);
    const r = named.cardIsPerson && named.persons[0] ? resolveName(reg, named.persons[0].name, "person") : null;
    const e = r && r.id ? regGet(reg, r.id) : null;
    if (e && e.id !== "user") {
      regAlias(reg, e.id, cardName, "card");
      if (!ctx.cardDisplay.has(e.id)) ctx.cardDisplay.set(e.id, cardName);
      cardPerson.set(id, e.id);
    } else notPerson(cardName);
  }
  // the name on a message belongs to the card that spoke it: an alias of its person, or a label that is no person
  const spokenBy = (m) =>
    members.find((x) => x.id === m.characterId) || members.find((x) => regFold(x.card.name) === regFold(m.name)) || (!m.characterId && ctx.meta ? members.find((x) => x.id === ctx.meta.characterId) : null) || null;
  const labels = new Set();
  for (const m of chat ? chat.msgs : []) {
    if (!isObj(m) || m.role !== "char" || !str(m.name) || labels.has(str(m.name))) continue;
    labels.add(str(m.name));
    const label = str(m.name);
    const card = spokenBy(m);
    if (!card || isUserName(ctx, label)) continue;
    const eid = cardPerson.get(card.id);
    if (eid) {
      const r = resolveName(reg, label, "person");
      const other = r && r.id ? regGet(reg, r.id) : null;
      // a label that already means someone else is that person's name
      if ((r && r.ambiguous) || (other && other.id !== eid)) continue;
      regAlias(reg, eid, label, "card");
    } else notPerson(label);
  }
  // a card that is no person is no character of the chat; the persons of a person card are the cast it starts with
  ctx.characters = unique(members.filter((x) => cardPerson.has(x.id)).map((x) => personName(ctx, str(x.card.name))).filter((n) => n && n !== "user"));
  registerShown(ctx, Object.keys((ctx.base && ctx.base.snap && ctx.base.snap.chars) || {}));
  // an update gives the things and places of an older state their registry ids (the state is written back with them)
  if (ctx.migrateThings === true && isObj(state.snapshots)) migrateThings(ctx);
  return reg;
}

/** The Dashboard name of an entity: the one the Dashboard shows already, else the card's, else the story's spelling. */
function displayFor(ctx, e, raw) {
  const { reg, state } = ctx;
  const mine = shownName(reg, state, e.id);
  let name = mine || ctx.disp.get(e.id);
  if (!name) {
    name = ctx.cardDisplay.get(e.id) || (e.card || regFold(raw) === regFold(e.name) ? plainName(e) : raw);
    ctx.disp.set(e.id, name);
  }
  ctx.idOf.set(name, e.id);
  return name;
}

function resolvePerson(ctx, s) {
  const { reg, state } = ctx;
  if (isUserName(ctx, s)) return "user";
  // a name the Dashboard already shows is that person, whatever the registry would say
  const owned = shownId(reg, state, s);
  if (owned) {
    const e = regGet(reg, owned);
    return e.id === "user" ? "user" : displayFor(ctx, e, s);
  }
  const r = resolveName(reg, s, "person");
  if (r && r.id) {
    const e = regGet(reg, r.id);
    if (e.id === "user") return "user";
    // the story's own spelling is kept as an alias, so the next lookup is exact
    if (r.step > 1) regLearn(reg, e.id, s);
    return displayFor(ctx, e, s);
  }
  if (isNotPerson(state, s)) return null;
  const made = regAdd(reg, { name: s, src: "seen" });
  if (!made) return null;
  if (r && r.ambiguous) for (const c of r.ambiguous) regSuggest(reg, made.id, c, "two people fit");
  else suggestLikeness(reg, made);
  return displayFor(ctx, made, s);
}

/** The Dashboard name for a name of the sensor: "user", the name of a person (new ones included), or null when it is no person. */
function personName(ctx, raw) {
  const s = str(raw);
  if (!s) return null;
  ensureRegistry(ctx);
  if (ctx.nameCache.has(s)) return ctx.nameCache.get(s);
  const out = resolvePerson(ctx, s);
  ctx.nameCache.set(s, out);
  return out;
}

/** The entity a Dashboard name stands for, or null. */
function entityOf(ctx, name) {
  if (!ctx.reg || !name || name === "user") return null;
  const id = ctx.idOf.get(name) || shownId(ctx.reg, ctx.state, name);
  return id ? regGet(ctx.reg, id) : null;
}

/** A soul by the name, or by any other spelling the registry knows for the same person. */
function soulWith(souls, reg, name) {
  const direct = soulOf(souls, name);
  if (direct || !reg || !isObj(souls)) return direct;
  const r = resolveName(reg, name, "person");
  const e = r && r.id ? regGet(reg, r.id) : null;
  if (!e) return undefined;
  for (const x of [e.name, ...e.aliases.map((a) => a.text)]) {
    const s = soulOf(souls, x);
    if (s) return s;
  }
  return undefined;
}
const soulFor = (ctx, name) => soulWith(ctx.souls, ctx.reg, name);

/** The people of the cast, one line each: the cards' persons, the last snapshot's, then the rest the registry has from cards and souls. */
function castEntries(ctx) {
  ensureRegistry(ctx);
  const { reg, state } = ctx;
  const out = [];
  const seen = new Set();
  const add = (e, name) => {
    if (!e || e.id === "user" || e.merged || seen.has(e.id) || !name || isNotPerson(state, name)) return;
    seen.add(e.id);
    out.push({ name, e });
  };
  for (const n of [...ctx.characters, ...Object.keys((ctx.base && ctx.base.snap && ctx.base.snap.chars) || {})]) {
    const d = personName(ctx, n);
    add(entityOf(ctx, d), d);
  }
  for (const e of reg.entities) {
    if (e.kind !== "person" || e.merged || (!e.card && e.src !== "soul")) continue;
    // the name this person has on the Dashboard once it joins: the one already shown, the card's, or the registry's own
    add(e, shownName(reg, state, e.id) || ctx.cardDisplay.get(e.id) || plainName(e));
  }
  return out;
}

/** The name to show for a person: a section heading with a role in front ("Queen of Elves Rhea Faeth") shows the name at
 *  its end that the card also gives as an alias ("Rhea Faeth"); anything else as the registry has it. */
function plainName(e) {
  const words = regFold(e.name).split(" ");
  if (words.length < 3) return e.name;
  const tail = e.aliases
    .map((a) => a.text)
    .filter((t) => {
      const w = regFold(t).split(" ");
      return w.length >= 1 && w.length < words.length && words.slice(-w.length).join(" ") === w.join(" ");
    })
    .sort((x, y) => y.length - x.length)[0];
  return tail || e.name;
}

/** Up to four other spellings of a person for the sensor (short ones; the user's are never listed). */
function aliasesShown(e, name) {
  const f = regFold(name);
  const out = [];
  for (const x of [e.name, ...e.aliases.map((a) => a.text)]) {
    const k = regFold(x);
    if (!k || k === f || out.some((o) => regFold(o) === k) || k.split(" ").length > ALIAS_WORDS_MAX) continue;
    out.push(x);
  }
  return out.slice(0, ALIASES_SHOWN);
}

/** The names the user removed from this chat's cast: the sensor does not bring them back. */
const removedOf = (state) => arr(state.removed).filter((n) => typeof n === "string");
const isRemoved = (state, n) => removedOf(state).some((r) => r.toLowerCase() === String(n).toLowerCase());

/** The names the user said are not in the scene (a name the prose mentions and a weak sensor put in): the sensor does not
 *  bring them back unless they speak, and the user can put them back. They stay known, with their notebook. */
const notHereOf = (state) => arr(state.notHere).filter((n) => typeof n === "string");
const isNotHere = (state, n) => notHereOf(state).some((r) => r.toLowerCase() === String(n).toLowerCase());

/** The names in the list that are labels, not people (card titles, narrators): out of every view. */
const notPersonsIn = (state, names) => names.filter((n) => isNotPerson(state, n));

/** The snapshot without the named characters (chars and present). */
function withoutNames(snap, drop) {
  if (!drop.length || !isObj(snap) || !isObj(snap.chars)) return snap;
  const chars = {};
  for (const [n, c] of Object.entries(snap.chars)) if (!drop.includes(n)) chars[n] = c;
  return { ...snap, chars, present: arr(snap.present).filter((n) => !drop.includes(n)) };
}

/** The user's names: every one the chat had (or the one it has). */
const userAll = (ctx) => (arr(ctx.userNames).length ? ctx.userNames : [ctx.userName]);

/** "user" for any of the user's names, else the Dashboard name of the person (or null). Without a ctx: only the "is this the user?" check. */
function sideOf(v, userName, known, ctx) {
  const s = str(v);
  if (!s) return null;
  const mine = (Array.isArray(userName) ? userName : [userName]).map((n) => String(n).toLowerCase());
  if (isUser(s) || mine.includes(s.toLowerCase())) return "user";
  return ctx ? personName(ctx, s) : s;
}

function readEvents(list, ctx, known, unknownIds) {
  const events = [];
  for (const e of arr(list)) {
    if (!isObj(e)) continue;
    // small models sometimes copy the family in front: "trust.shared_secret"
    const raw = str(e.id);
    const id = ctx.vocab[raw] ? raw : raw.slice(raw.lastIndexOf(".") + 1).trim();
    const quote = cut(str(e.quote), 200);
    // an id the vocabulary does not have, but one known event is plainly meant by it (#86)
    const entry = ctx.vocab[id] || (raw && ctx.vocab[matchEventId(id, ctx.vocab)]) || undefined;
    // a family switched off for this chat counts as "other"
    const def = entry && ctx.cfg.families[entry.family] !== false ? entry : null;
    if (!entry && raw) {
      unknownIds.push(raw);
      if (!ctx.unknownQuotes) ctx.unknownQuotes = {};
      ctx.unknownQuotes[raw] = quote;
    }
    const use = def || ctx.vocab.other;
    // "significant" is a claim about what people will remember: with no line from the text to show for it, it counts as routine
    let weight = WEIGHTS[e.weight] ? e.weight : "routine";
    if (weight === "significant" && !quote) {
      weight = "routine";
      ctx.noQuote = (ctx.noQuote || 0) + 1;
      noteKept(ctx, "noQuote", "", use.id);
    }
    events.push({
      id: use.id,
      family: use.family,
      weight,
      from: sideOf(e.from, userAll(ctx), known, ctx),
      to: sideOf(e.to, userAll(ctx), known, ctx),
      quote,
      math: [],
    });
  }
  return events;
}

/** The name, its first word (a narration says "Rhea" for "Rhea Faeth") and the soul's aliases with theirs. */
function nameForms(name, soul) {
  const out = [];
  for (const n of [name, ...arr(soul && soul.aliases)]) {
    if (typeof n !== "string" || !n.trim()) continue;
    out.push(n);
    const first = n.trim().split(/\s+/)[0];
    if (first && first !== n && first.length >= 3) out.push(first);
  }
  return unique(out);
}

/** How many words of the text are the name (any form of it, in any script, allowing for endings, z for s and k for c)?
 *  A name starts with a capital letter, so a common word that sounds like it does not count. */
function nameCount(name, soul, text) {
  const loose = (w) => nameKey(w).replace(/z/g, "s").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k");
  const forms = nameForms(name, soul).map(loose).filter((k) => k.length >= 3);
  let n = 0;
  for (const w of String(text).split(/[^\p{L}\p{N}']+/u)) {
    if (!/^\p{Lu}/u.test(w)) continue;
    const k = loose(w);
    if (k.length < 3) continue;
    const hit = forms.some((f) => {
      const stem = f.length > 5 ? f.slice(0, -2) : f.length > 3 ? f.slice(0, -1) : f;
      return k === f || (stem.length >= 3 && k.startsWith(stem) && k.length <= f.length + 2) || (f.length >= 6 && editDistanceAtMostOne(k, f));
    });
    if (hit) n++;
  }
  return n;
}

/** How often a rated character must be named in the new messages to count as in the scene when the sensor left them out. */
const NAMED_TO_JOIN = 2;

/** Is the name (or an alias of its soul, in any script) in the text, allowing for endings? */
function mentionsName(ctx, text, name) {
  const soul = soulFor(ctx, name);
  const names = nameForms(name, soul);
  const words = String(text).toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean).map(nameKey);
  return names.some((n) => {
    if (mentions(text, n)) return true;
    const k = nameKey(n);
    const stem = k.length > 5 ? k.slice(0, -2) : k.length > 3 ? k.slice(0, -1) : k;
    return stem.length >= 3 && words.some((w) => w.startsWith(stem));
  });
}

function scenePresent(ctx, out, known) {
  const B = ctx.base && ctx.base.snap;
  const said = unique(arr(out.present).map((n) => sideOf(n, userAll(ctx), known, ctx)).filter((n) => n && n !== "user"));
  const struck = arr(out.struck).map((n) => sideOf(n, userAll(ctx), known, ctx));
  // an explicit [] means the user is alone (a narrator card is no person in
  // the scene); only a report without the key falls back
  const start = Array.isArray(out.present) ? said : B ? arr(B.present) : ctx.characters;
  const list = start.filter((n) => !struck.includes(n) && sideOf(n, userAll(ctx), []) !== "user");
  // a cheap sensor may leave out someone who acts or speaks: whoever was present and is named
  // (or speaks) in the new messages stays, unless the sensor said they left; nobody new comes in this way
  if (B && Array.isArray(out.present)) {
    const text = ctx.newMsgs.map((m) => String(m.text) + (m.role === "user" ? "" : " " + str(m.name))).join("\n");
    for (const n of arr(B.present)) if (!list.includes(n) && !struck.includes(n) && sideOf(n, userAll(ctx), []) !== "user" && mentionsName(ctx, text, n)) list.push(n);
  }
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  // a new scene: the story moved to another place, or the sensor says a new scene began
  const boundary = !!ctx.placeMoved || (isObj(out.scene) && (out.scene.new === true || out.scene.new === "true"));
  // someone the Dashboard knows who was out of this same scene a reply ago (#598): the story talking about them
  // (often about their leaving) does not bring them in; only the sensor's own list does, or a new scene
  const wasOut = (n) => !boundary && !!B && isObj(B.chars) && Object.keys(B.chars).some((k) => same(k, n)) && !arr(B.present).some((p) => same(p, n));
  // a cheap sensor may also skip a rated character who is plainly in the scene (a narrator card's cast): named
  // again and again by the story, not only in a user line, and not reported as leaving
  if (Array.isArray(out.present) && isObj(ctx.souls)) {
    // told by the story itself: a name in somebody's words, or in a plan the reader never sees, is talk about a person (#700)
    const view = ctx.fsx ? storyView(ctx.fsx, ctx.meta) : null;
    const text = ctx.newMsgs.filter((m) => m.role !== "user").map((m) => narrationOf(view ? view(String(m.text), m.role) : String(m.text))).join("\n");
    for (const [key, soul] of Object.entries(ctx.souls)) {
      if (!isObj(soul)) continue;
      // a soul keyed by the first name is the card's character already in the scene under its full name: the same person
      const nm = personName(ctx, key);
      if (!nm || nm === "user" || list.includes(nm) || struck.includes(nm) || wasOut(nm)) continue;
      if (nameCount(key, soul, text) >= NAMED_TO_JOIN) list.push(nm);
    }
  }
  // a name the user took out of the scene stays out until it shows it is here: it speaks in the new messages (a
  // message of its own), or the sensor lists it and it acts (an event from it, something it said) or a new scene began.
  // A narrator card writes every message itself, so the message's name alone never brought anyone back (#598).
  const spoke = (n) => ctx.newMsgs.some((m) => m.role !== "user" && str(m.name) && nameKey(str(m.name)) === nameKey(n));
  const acted = (n) =>
    arr(out.events).some((e) => isObj(e) && str(e.from) && same(sideOf(e.from, userAll(ctx), known, ctx), n)) ||
    arr(out.said).some((s) => isObj(s) && str(s.who) && same(personName(ctx, s.who), n));
  const back = (n) => spoke(n) || (said.some((p) => same(p, n)) && (boundary || acted(n)));
  const keep = (n) => !arr(ctx.notHere).some((r) => same(r, n)) || back(n);
  // only characters this turn knows (a removed name or a label is not)
  return unique(list).filter((n) => ctx.isKnown(n) && keep(n));
}

/** Present characters first named in this turn's events, then the old order. */
function orderPresent(present, events, B) {
  const named = [];
  for (const e of events) for (const n of [e.to, e.from]) if (n && present.includes(n) && !named.includes(n)) named.push(n);
  const rest = (B ? arr(B.present) : []).filter((n) => present.includes(n) && !named.includes(n));
  return [...named, ...rest, ...present.filter((n) => !named.includes(n) && !rest.includes(n))];
}

const OUTFIT_FILLER = new Set(["a", "an", "the", "some", "her", "his", "their", "my", "your", "its", "of", "in", "on"]);
// the same few hundred wordings are compared again and again (covers, a migration walks every snapshot): split each once.
// The arrays are shared, so a caller must not change one.
const OUTFIT_WORDS = new Map();
const outfitWords = (s) => {
  const key = typeof s === "string" ? s : "";
  let w = OUTFIT_WORDS.get(key);
  if (!w) {
    w = wordTokens(s).filter((x) => !OUTFIT_FILLER.has(x));
    if (OUTFIT_WORDS.size > 4000) OUTFIT_WORDS.clear();
    OUTFIT_WORDS.set(key, w);
  }
  return w;
};
// words that do not name a garment: colours and states, so "black boots" out and "black dress" in are two things, "gown" torn and "gown" dirty one
const GARMENT_SKIP = new Set(["black", "white", "gold", "golden", "silver", "grey", "gray", "brown", "dark", "light", "pink", "blue", "green", "long", "short", "thin", "thick", "tight", "loose", "small", "large", "torn", "dirty", "wet", "burnt", "singed", "bloody", "stained", "ragged", "with", "from", "that"]);
/** Is `b` the same garment as `a` in another state (torn, dirty): they share a word that names it. */
export function sameGarment(a, b) {
  const x = outfitWords(a).filter((w) => w.length >= 4 && !GARMENT_SKIP.has(w));
  const y = new Set(outfitWords(b));
  return x.some((w) => y.has(w));
}
const OUTFIT_SPLIT = /\s*(?:[,;]|\band\b|\bwith\b|\bover\b|\bunder\b|\bplus\b)\s*/i;
/**
 * The outfit to keep (#185). A report that names a garment with fewer words than before ("a cardigan"
 * for "pink soft knit cardigan") says less, not something else, so the earlier wording stays for that
 * item. A new item, a dropped item and a changed item go through: clothes still change on the story's word.
 */
export function keepOutfit(old, next) {
  const o = str(old);
  const n = str(next);
  if (!o || !n) return n || o;
  const oldItems = o.split(OUTFIT_SPLIT).map((s) => s.trim()).filter(Boolean);
  const kept = n
    .split(OUTFIT_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item) => {
      const words = outfitWords(item);
      if (!words.length) return item;
      const fuller = oldItems.find((oi) => {
        const ow = outfitWords(oi);
        return ow.length > words.length && words.every((w) => ow.some((x) => sameWord(w, x)));
      });
      return fuller || item;
    });
  return unique(kept).join(", ");
}

// ---------- what is worn, held and lying around (#185): lists kept by code ----------
// The sensor reports changes; code keeps the lists and never rewrites an item it was not asked about. An item is
// matched by its words (a "cardigan" finds "pink soft knit cardigan"), so a removal of something that is not listed
// ("she dropped five kilos") changes nothing.
const STACK_MAX = 14;
const OBJECTS_MAX = 12;
const BY_PLACE_MAX = 8;
const stackItems = (v) => str(v).split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean);
const listOf = (v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []);
const itemText = (v) => cut(str(isObj(v) ? v.item : v).replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim(), 120);
/** big says everything small does: all the words of small are in big (by stem). */
const covers = (big, small) => {
  const sw = outfitWords(small);
  if (!sw.length) return false;
  const bw = outfitWords(big);
  return sw.every((w) => bw.some((x) => sameWord(w, x)));
};
/** A sensor value for outfit or holding that is a change list; a plain text is the old full report. */
const stackDelta = (v) => (isObj(v) && (v.add !== undefined || v.remove !== undefined) ? v : null);
/** Same place: the two names share a word (the articles and "in" do not count). */
const samePlace = (a, b) => {
  const x = outfitWords(a);
  const y = outfitWords(b);
  return !x.length || !y.length || x.some((w) => y.some((v) => sameWord(w, v)));
};

/** Apply { add, remove } to a comma list. removed/added carry the list's own wording for the objects. */
export function applyStackDelta(old, delta) {
  const items = stackItems(old);
  const removed = [];
  const added = [];
  for (const r of listOf(delta.remove)) {
    const at = items.findIndex((it) => covers(it, itemText(r)));
    if (at >= 0) removed.push(...items.splice(at, 1));
  }
  for (const a of listOf(delta.add)) {
    const item = itemText(a);
    if (!item || !outfitWords(item).length) continue;
    // already listed, in as many words or more: the listed wording stands
    if (items.some((it) => covers(it, item))) continue;
    // the same thing with more detail than the list has: the fuller wording replaces it
    const poorer = items.findIndex((it) => covers(item, it));
    if (poorer >= 0) items[poorer] = item;
    else items.push(item);
    added.push(item);
  }
  while (items.length > STACK_MAX) items.shift();
  return { text: items.join(", "), removed, added, changed: removed.length > 0 || added.length > 0 };
}

// ---------- the ledger of what a character wears and holds (#236) ----------
// Each item has an id, a kind (wear, hold) and its text. Since the entity registry (docs/ENTITY-REGISTRY.md, phase B1) the id
// is the thing's registry id (o1, o2 ...), the same wherever the thing is: worn, held or lying in the scene. The sensor sees the
// ids in the Previous state and refers to them: `see` names what the new messages show (an id for a listed item, or for a thing
// lying around or carried by another character, which then moves to this one; none for a new one; a new text on an id is the same
// item in a new state), `off` names ids taken off or put down (with `where` the thing lies there under the same id). Code never
// has to match words to find out which item a report means, so a torn gown stays one gown and nothing is "put down" by accident.
// Words are used only as a safety net, when the sensor forgot the id of a thing that is listed (never twice) and for the older
// formats (a plain text, { add, remove }). A snapshot from before the ledger gets its items from the outfit and holding texts,
// and one from before the registry ids (i1, i2 per character) is migrated by ensureRegistry (migrateThings).
const ITEMS_MAX = 14;
// The sensor writes item texts in English, so these three checks read English only; any other wording falls through unchanged.
// Kinds of garment: two wordings of one kind on one character are the same garment unless their colours differ.
const GARMENT_KINDS = new Map(
  [
    ["top", "tops", "camisole", "tee", "tank"],
    ["shirt", "shirts", "blouse"],
    ["cardigan"],
    ["sweater", "jumper", "pullover", "hoodie", "sweatshirt"],
    ["jacket", "coat", "blazer", "parka", "windbreaker"],
    ["skirt"],
    ["dress", "gown", "sundress"],
    ["pants", "trousers", "jeans", "slacks", "leggings"],
    ["shorts"],
    ["stockings", "stocking", "tights", "pantyhose"],
    ["socks", "sock"],
    ["sneakers", "sneaker", "trainers", "shoes", "shoe", "boots", "boot", "heels", "sandals", "slippers", "loafers"],
    ["apron"],
    ["bra"],
    ["panties", "underwear", "briefs"],
    ["scarf"],
    ["gloves", "glove"],
    ["hat", "cap", "beanie"],
    ["robe", "bathrobe", "kimono", "yukata"],
  ].flatMap((group) => group.map((w) => [w, group[0]])),
);
const COLOUR_WORDS = new Map(Object.entries({ black: "black", white: "white", grey: "grey", gray: "grey", red: "red", crimson: "red", scarlet: "red", blue: "blue", navy: "blue", green: "green", teal: "teal", yellow: "yellow", pink: "pink", purple: "purple", violet: "purple", brown: "brown", beige: "beige", cream: "beige", orange: "orange", gold: "gold", golden: "gold", silver: "silver" }));
const kindsIn = (text) => new Set(outfitWords(text).map((w) => GARMENT_KINDS.get(w)).filter(Boolean));
const coloursIn = (text) => new Set(outfitWords(text).map((w) => COLOUR_WORDS.get(w)).filter(Boolean));
/** The same kind of garment (a top and a top) with no colour that says they are two. */
export function sameKindOfGarment(a, b) {
  const kb = kindsIn(b);
  if (![...kindsIn(a)].some((k) => kb.has(k))) return false;
  const ca = coloursIn(a);
  const cb = coloursIn(b);
  return !ca.size || !cb.size || [...ca].some((c) => cb.has(c));
}
// ---------- wardrobe slots (Block 2B): the slot of a worn thing and its state ----------
// The same slots and word tables as src/lib/wardrobe.ts (test/rp-wardrobe-sensor.test.ts compares them). Held things are the
// holding ledger; a worn thing carries `slot` (one of WEAR_SLOTS) and may carry `state` (wet, torn, open).
export const WEAR_SLOTS = ["hair", "makeup", "marks", "head", "face", "outer", "top", "bottom", "full", "underTop", "underBottom", "legwear", "feet", "hands", "accessories"];
const WEAR_SLOT_MAX = { marks: 12, accessories: 12 };
const WEAR_STATES = ["wet", "torn", "open"];
/** Where a thing that a new one pushed out of its slot lies: it is not lost, it is in the scene (Block 2B). */
const NEARBY_WHERE = "nearby";
// lexicon:start (garment words in English, Ukrainian and Russian: data, like the word scan's lists)
export const WEAR_SLOT_WORDS = [
  ["underTop", ["bra", "bralette", "бюстгальт", "ліфчик", "лифчик"]],
  ["underBottom", ["panties", "briefs", "boxers", "thong", "knickers", "underwear", "lingerie", "труси", "трусик", "трусы", "стрінг", "стринг", "білизн", "белье", "бельё"]],
  ["legwear", ["stocking", "tights", "pantyhose", "sock", "панчох", "колгот", "шкарпет", "чулк", "чулок", "носк", "носок"]],
  ["full", ["dress", "gown", "sundress", "robe", "bathrobe", "kimono", "yukata", "jumpsuit", "overalls", "armour", "armor", "uniform",
    "сукн", "плаття", "платт", "платье", "платья", "халат", "кімоно", "кимоно", "комбінезон", "комбинезон", "обладунк", "броня", "латы", "уніформ", "униформ"]],
  ["outer", ["coat", "jacket", "blazer", "parka", "windbreaker", "cloak", "cape", "cardigan", "кардиган", "mantle", "raincoat", "trench", "vest", "waistcoat", "пальт", "куртк", "піджак", "пиджак", "плащ",
    "жакет", "мантія", "мантия", "шуба", "кожух", "жилет", "накидк", "свита", "свитк"]],
  ["feet", ["shoe", "sneaker", "trainer", "boot", "heels", "sandal", "slipper", "loafer", "flats", "взутт", "обув", "кросівк", "кроссовк", "черевик", "ботин",
    "чобот", "сапог", "туфл", "босоніж", "сандал", "капц", "тапоч", "тапк", "кед"]],
  ["hands", ["glove", "mitten", "gauntlet", "рукавич", "перчат", "рукавиц"]],
  ["head", ["hat", "cap", "beanie", "hood", "helmet", "crown", "tiara", "headband", "bandana", "beret", "капелюх", "шапк", "кепк", "шолом", "шлем", "корон",
    "берет", "капюшон", "хустк", "платок", "wreath", "circlet", "вінок", "вінк", "венок", "венк", "каптур"]],
  ["face", ["glasses", "spectacles", "sunglasses", "mask", "veil", "goggles", "monocle", "окуляр", "очки", "маск", "вуаль"]],
  ["hair", ["hair", "braid", "ponytail", "pigtail", "волосс", "волос", "коса", "коси", "косичк", "зачіск", "прическ", "каре"]],
  ["makeup", ["makeup", "lipstick", "mascara", "eyeliner", "blush", "макіяж", "макияж", "помад"]],
  ["marks", ["tattoo", "scar", "piercing", "birthmark", "тату", "шрам", "пірсинг", "пирсинг", "рубец"]],
  ["top", ["shirt", "blouse", "top", "tee", "tank", "camisole", "sweater", "jumper", "pullover", "hoodie", "sweatshirt", "tunic", "вишиванк",
    "сороч", "блуз", "футбол", "майк", "светр", "свитер", "худі", "толстовк", "кофт", "топ", "тунік", "туник", "водолазк", "corset", "bustier", "корсет", "джемпер"]],
  ["bottom", ["skirt", "pants", "trousers", "jeans", "slacks", "leggings", "shorts", "спідниц", "юбк", "штан", "брюк", "джинс", "шорт", "лосин", "легінс", "леггинс"]],
];
export const WEAR_STATE_WORDS = [
  ["wet", ["wet", "soaked", "damp", "drenched", "мокр", "вологий", "вологі", "промок", "влажн"]],
  ["torn", ["torn", "ripped", "tattered", "shredded", "порван", "рван", "розірван", "розідран", "подран", "драний"]],
  ["open", ["open", "unbuttoned", "unzipped", "undone", "розстебн", "расстегн", "відкрит", "открыт"]],
];
/** Garments worn over another top. */
const LAYERS = /cardigan|jacket|\bcoat\b|hoodie|sweater|jumper|pullover|\bvest\b|waistcoat|blazer|cloak|shawl|кардиган|куртк|светр|свитер|худі|жилет|піджак|пиджак|плащ|шал/iu;
/** A full slot that is worn over clothes and takes nothing off. */
const ARMOUR = /armou?r|cuirass|breastplate|chain ?mail|обладунк|броня|латы|кольчуг/iu;
// lexicon:end
const slotWords = (s) => str(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const stemHits = (word, stem) => word.startsWith(stem) && word.length - stem.length <= (stem.length <= 3 ? 1 : 4);
const hasStem = (words, stems) => words.some((w) => stems.some((s) => stemHits(w, s)));
/** The slot a garment's words point to, or null. */
export function wearSlotOf(text) {
  const words = slotWords(text);
  for (const [slot, stems] of WEAR_SLOT_WORDS) if (hasStem(words, stems)) return slot;
  return null;
}
/** The states a garment's words name. */
export const wearStatesOf = (text) => WEAR_STATE_WORDS.filter(([, stems]) => hasStem(slotWords(text), stems)).map(([s]) => s);
const slotOfEntry = (v) => (typeof v === "string" && WEAR_SLOTS.includes(v.trim()) ? v.trim() : null);
/** A sensor's state value: a list (or one word) of wet, torn, open; [] clears; undefined = not said. */
const statesOfEntry = (v) => (v === undefined || v === null ? undefined : WEAR_STATES.filter((s) => (Array.isArray(v) ? v : [v]).map((x) => str(x).toLowerCase()).includes(s)));

/**
 * Give every worn item a slot and keep the slot rules (Block 2B). fresh = ids put on or moved this turn: they win.
 * A one-item slot keeps its fresh item and the others come off; a full outfit (dress, robe, armour) takes off top and bottom,
 * and a top or bottom takes off the full outfit; marks and accessories keep the newest 12. An item with no slot (from before the
 * slots, or one the sensor gave none) is counted in the slot its words point to (accessories when none does); that guess is not
 * written. Returns { items, off: [{ id, item }] }: what came off goes to the scene.
 */
export const slotOfItem = (i) => slotOfEntry(i.slot) || wearSlotOf(i.text) || "accessories";
/**
 * Would a garment with these words in this slot take the place of one the player locked (#706)? A locked item stays on, so the newcomer
 * is the one that does not come: the same full slot, a dress over a locked top or skirt, a top or skirt under a locked dress. A layer
 * over a locked top and armour over anything are no conflict.
 */
export function lockBars(items, slot, text) {
  const locked = (s) => items.filter((i) => i.kind === "wear" && i.lock && slotOfItem(i) === s);
  if (slot === "top" && LAYERS.test(text) && !items.some((i) => i.kind === "wear" && slotOfItem(i) === "outer")) slot = "outer";
  if (slot === "full" && ARMOUR.test(text)) return false;
  if (locked(slot).length >= (WEAR_SLOT_MAX[slot] || 1)) return true;
  if (slot === "full") return locked("top").length > 0 || locked("bottom").length > 0;
  return (slot === "top" || slot === "bottom") && locked("full").some((i) => !ARMOUR.test(i.text));
}
export function settleSlots(items0, fresh = new Set()) {
  let items = items0.map((i) => ({ ...i }));
  const off = [];
  const drop = (i) => {
    if (i.lock) return;
    items = items.filter((x) => x !== i);
    off.push({ id: i.id, item: i.text });
  };
  const worn = (slot) => items.filter((i) => i.kind === "wear" && slotOfItem(i) === slot);
  const freshIn = (slot) => worn(slot).some((i) => fresh.has(i.id));
  // two tops of which one is worn over the other are not a change of clothes (#701): a cardigan over a blouse goes to the outer slot when
  // that is free, and armour or a uniform coat goes over what is there
  const over = (i) => LAYERS.test(i.text);
  const tops = worn("top");
  if (tops.length === 2 && tops.filter(over).length === 1 && !worn("outer").length) tops.find(over).slot = "outer";
  const shell = worn("full").filter((i) => ARMOUR.test(i.text));
  const plain = worn("full").filter((i) => !shell.includes(i));
  if (plain.some((i) => fresh.has(i.id))) for (const i of [...worn("top"), ...worn("bottom")]) drop(i);
  else if (freshIn("top") || freshIn("bottom")) for (const i of plain) drop(i);
  for (const slot of WEAR_SLOTS) {
    const list = worn(slot);
    const max = WEAR_SLOT_MAX[slot] || 1;
    if (list.length <= max) continue;
    // keep the fresh ones first, then the newest; an old pair that was never settled stays as it is unless something fresh came
    if (!list.some((i) => fresh.has(i.id))) continue;
    const loose = list.filter((i) => !i.lock);
    const keep = [...list.filter((i) => i.lock), ...loose.filter((i) => fresh.has(i.id)), ...loose.filter((i) => !fresh.has(i.id)).reverse()].slice(0, max);
    for (const i of list) if (!keep.includes(i)) drop(i);
  }
  return { items, off };
}
// Words that say an item is no longer on the character. A sensor wrote them as a "new state" of a listed item
// ({ id, text: "grey wool skirt, left behind in the room" }) instead of `off`, and the skirt stayed worn. A garment thrown
// over her shoulders is still worn: a body part after the preposition does not count.
const GONE_VERB = "left|thrown|tossed|flung|dropped|hung|hanging|draped|folded|lying";
const GONE_TEXT = new RegExp(
  "\\b(?:left behind|taken off|took off|pulled off|kicked off|removed|discarded|no longer (?:worn|wearing|on)|not worn|changed out of" +
    "|(?:" + GONE_VERB + ")\\s+(?:aside|away|(?:up\\s+)?(?:on|onto|over|in|into|at|by|across|under)\\s+(?:the|a|an)\\s+(?!shoulders?\\b|arms?\\b|neck\\b|head\\b|waist\\b|hips?\\b|wrists?\\b|ankles?\\b|hands?\\b|fingers?\\b|legs?\\b|foot\\b|feet\\b|hair\\b|back\\b|chest\\b|body\\b)\\p{L}+))",
  "iu",
);
const GONE_LEAD = new RegExp("^(?:left behind|taken off|took off|pulled off|kicked off|removed|discarded|" + GONE_VERB + ")\\s*(?:up\\s+)?", "i");
/** Where a "gone" text says the item lies ("left behind in the room" = "in the room"), or "" when it names no place. null: the text does not say it is gone. */
export function goneWhere(raw) {
  const m = GONE_TEXT.exec(str(raw));
  if (!m) return null;
  const rest = str(raw).slice(m.index).replace(GONE_LEAD, "").replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
  return /^(?:on|onto|over|in|into|at|by|across|under)\b/i.test(rest) ? cut(rest, 100) : "";
}
/** Does a new text for a listed item still speak of that item: a shared word that is not a colour or a state, or the same kind of garment. */
const speaksOf = (listed, text) => {
  const lw = outfitWords(listed);
  return sameKindOfGarment(listed, text) || outfitWords(text).some((w) => w.length >= 3 && !GARMENT_SKIP.has(w) && lw.some((x) => sameWord(w, x)));
};
const THING_ID = /^o\d+$/;
const LEGACY_ID = /^i\d+$/;
const idNum = (id) => Number(String(id).replace(/^\D+/, "")) || 0;
const idOfEntry = (e) => (isObj(e) ? str(e.id) : "");

/** One item as the sensor's Previous state lists it: "o3 white top [top]" (a worn thing with its slot, Block 2B). */
const listedItem = (x) => {
  const slot = x.kind === "wear" ? slotOfItem(x) : null;
  return x.id + " " + x.text + (slot ? " [" + slot + "]" : "") + (x.state && x.state.length ? " (" + x.state.join(", ") + ")" : "") + (x.lock ? " (locked)" : "");
};

/** The items of a character entry: [{ id, kind, text, slot?, state?, lock? }] (slot, state and the player's lock on worn things only, Block 2B and #706). */
export function itemsOf(c) {
  if (!isObj(c)) return [];
  if (Array.isArray(c.items)) {
    return c.items.filter((i) => isObj(i) && str(i.id) && str(i.text) && (i.kind === "wear" || i.kind === "hold")).map((i) => {
      const slot = i.kind === "wear" ? slotOfEntry(i.slot) : null;
      const state = i.kind === "wear" ? statesOfEntry(i.state) : undefined;
      return { id: str(i.id), kind: i.kind, text: str(i.text), ...(slot ? { slot } : {}), ...(state && state.length ? { state } : {}), ...(i.kind === "wear" && i.lock === true ? { lock: true } : {}) };
    });
  }
  let n = 0;
  const make = (kind, text) => stackItems(text).map((t) => ({ id: "i" + ++n, kind, text: t }));
  return [...make("wear", c.outfit), ...make("hold", c.holding)];
}

/**
 * The garments the player locked, by character (#706). The lock is set in every snapshot that holds the garment and cleared in all of
 * them, so one that still has it speaks for the chat: a garment that first showed in the reply now swiped is in no snapshot before it.
 */
export function lockedItemsIn(state) {
  const out = new Map();
  for (const sn of Object.values(isObj(state && state.snapshots) ? state.snapshots : {})) {
    for (const [name, c] of Object.entries(isObj(sn) && isObj(sn.chars) ? sn.chars : {})) {
      if (!isObj(c) || !Array.isArray(c.items) || !c.items.some((i) => isObj(i) && i.lock === true)) continue;
      const had = out.get(name) || [];
      for (const i of itemsOf(c)) if (i.lock && !had.some((x) => x.id === i.id)) had.push(i);
      out.set(name, had);
    }
  }
  return out;
}
/** `items` with the locked ones that are missing; what stands in their way comes off. The same list when nothing is missing. */
function addLocked(items, locked) {
  const missing = arr(locked).filter((l) => !items.some((i) => i.id === l.id && i.kind === "wear"));
  if (!missing.length) return items;
  return [...items.filter((i) => !missing.some((l) => l.id === i.id) && !(i.kind === "wear" && !i.lock && lockBars(missing, slotOfItem(i), i.text))), ...missing.map((i) => ({ ...i }))];
}
function withLockedItems(c, locked) {
  const had = itemsOf(c);
  const items = addLocked(had, locked);
  if (items === had) return c;
  const out = { ...c, items, outfitSet: true };
  setItemTexts(out);
  return out;
}

/** The text of one kind of a character's items, as the older fields kept it. */
export const itemsText = (items, kind) => items.filter((i) => i.kind === kind).map((i) => i.text).join(", ");

/** The outfit and holding texts of an entry, made from its items. */
function setItemTexts(entry) {
  entry.outfit = itemsText(entry.items, "wear") ? cut(itemsText(entry.items, "wear"), 600) : null;
  entry.holding = itemsText(entry.items, "hold") ? cut(itemsText(entry.items, "hold"), 600) : null;
}

/**
 * Apply the sensor's report for one field ("outfit" = wear, "holding" = hold) to the items.
 * lying = the scene's objects ([{ id, item }]) a picked-up thing may come from. opts (all optional, so the function stays pure):
 * newId(text) gives the id of a new thing (default: i1, i2 ... from seq), known = Map id -> text of the things other characters
 * carry (a `see` with such an id takes the thing over), resolve(text, pool) finds a thing among { id, text } by the registry's
 * resolver, limbo = [{ id, item }] things that left a character this turn without a place (handed over by words), locked = Set of ids
 * the player locked on other characters (nobody takes those over).
 * Returns { items, seq, changed, off: [{ id, item, where }], added: [text], picked: [{ id, text }], seen: [id] }.
 */
export function applyLedger(items0, seq0, kind, report, lying = [], opts = {}) {
  let items = items0.map((i) => ({ ...i }));
  let seq = Math.max(seq0 || 0, ...items.map((i) => idNum(i.id)));
  const mint = typeof opts.newId === "function" ? opts.newId : () => "i" + ++seq;
  const known = opts.known instanceof Map ? opts.known : new Map();
  const resolve = typeof opts.resolve === "function" ? opts.resolve : null;
  const limbo = arr(opts.limbo);
  const off = [];
  const added = [];
  const picked = [];
  const seen = [];
  let changed = false;
  const of = (id) => items.find((i) => i.id === id && i.kind === kind);
  const pool = lying.filter((o) => isObj(o) && str(o.id) && str(o.item)).map((o) => ({ id: str(o.id), text: str(o.item) }));
  // the slot and state the sensor gave with the `see` entry being read (worn things only, Block 2B). Only a slot the sensor
  // named makes a thing fresh, so it may push another out: a slot guessed from words never takes a garment off
  let said = { slot: null, state: undefined };
  const fresh = new Set();
  // a garment the player locked (#706): nothing the sensor reports changes it, and nothing it reports takes its place
  const barred = (slot, text) => kind === "wear" && lockBars(items, slot || wearSlotOf(text) || "accessories", text);
  const dress = (item) => {
    if (kind !== "wear" || item.lock) return;
    if (said.slot && item.slot !== said.slot && !lockBars(items.filter((i) => i !== item), said.slot, item.text)) {
      item.slot = said.slot;
      fresh.add(item.id);
      changed = true;
    }
    const state = said.state !== undefined ? said.state : wearStatesOf(item.text).length ? [...new Set([...(item.state || []), ...wearStatesOf(item.text)])] : undefined;
    if (state !== undefined && JSON.stringify(state) !== JSON.stringify(item.state || [])) {
      if (state.length) item.state = WEAR_STATES.filter((s) => state.includes(s));
      else delete item.state;
      changed = true;
    }
  };
  const put = (id, text) => {
    items.push({ id, kind, text });
    dress(items[items.length - 1]);
    added.push(text);
    picked.push({ id, text });
    seen.push(id);
    changed = true;
  };
  const newItem = (text) => {
    if (barred(said.slot, text)) return;
    // a thing lying around, or one just handed over: the same thing, in the wording it had
    const lay = lying.find((o) => isObj(o) && covers(o.item, text));
    const gone = limbo.find((l) => l.id && (covers(l.item, text) || covers(text, l.item)));
    const found = lay ? { id: str(lay.id), text: str(lay.item) } : gone ? { id: gone.id, text: gone.item } : resolve ? resolve(text, pool) : null;
    const id = found && found.id && !items.some((i) => i.id === found.id) ? found.id : mint(text);
    if (id) put(id, found ? found.text : text);
  };
  const see = (entry) => {
    const id = idOfEntry(entry);
    const text = itemText(isObj(entry) ? (entry.text ?? entry.item ?? "") : entry);
    const mine = id ? of(id) : null;
    said = isObj(entry) ? { slot: slotOfEntry(entry.slot), state: statesOfEntry(entry.state) } : { slot: null, state: undefined };
    if (id && opts.locked instanceof Set && opts.locked.has(id)) return;
    // a locked coat reported in the hands: it is still worn, and there is no second one
    if (kind === "hold" && items.some((i) => i.lock && (id ? i.id === id : covers(i.text, text) && outfitWords(text).length > 0))) return;
    if (mine && mine.lock) {
      seen.push(id);
      return;
    }
    if (mine) {
      const raw = str(isObj(entry) ? (entry.text ?? entry.item ?? "") : "");
      // "left behind in the room", "thrown on the hanger" as the new state of a listed item: it was taken off, the text is where it lies
      const where = raw ? goneWhere(raw) : null;
      if (where !== null) {
        takeOff({ id, where });
        return;
      }
      // a text that names neither the item nor its kind is not a state of it: the listed wording stands (also a text in another language)
      if (text && outfitWords(text).length && !speaksOf(mine.text, text)) {
        seen.push(id);
        return;
      }
      // a new state of the same item (torn, wet); a report that says less than the list does changes nothing (#185)
      if (text && outfitWords(text).length && !covers(mine.text, text) && text !== mine.text) {
        mine.text = text;
        changed = true;
      }
      dress(mine);
      seen.push(id);
      return;
    }
    // the id of a thing lying in the scene or carried by someone else: this character has it now
    if (id && !items.some((i) => i.id === id)) {
      const lay = lying.find((o) => isObj(o) && str(o.id) === id);
      const there = lay ? str(lay.item) : known.get(id);
      if (there && barred(said.slot, there)) return;
      if (there) {
        put(id, text && outfitWords(text).length && !covers(there, text) ? text : there);
        return;
      }
    }
    if (!text || !outfitWords(text).length) return;
    // "thrown on the hanger" under an id this character does not have: not a thing she wears or holds now
    if (goneWhere(str(isObj(entry) ? (entry.text ?? entry.item ?? "") : entry)) !== null) return;
    // the sensor forgot the id of a listed item: the words find it, once
    const same = items.find((i) => i.kind === kind && covers(i.text, text));
    if (same) {
      dress(same);
      seen.push(same.id);
      return;
    }
    const poorer = items.find((i) => i.kind === kind && covers(text, i.text));
    if (poorer) {
      seen.push(poorer.id);
      if (poorer.lock) return;
      poorer.text = text;
      dress(poorer);
      changed = true;
      return;
    }
    // the same garment in other words ("white knit top" for "white form-fitting spaghetti-strap top"): one worn item of that kind,
    // no colour against it. Held things are left alone: two cups or two keys are two things far more often than two tops are
    if (kind === "wear") {
      const alike = items.filter((i) => i.kind === kind && sameKindOfGarment(i.text, text));
      if (alike.length === 1) {
        dress(alike[0]);
        seen.push(alike[0].id);
        return;
      }
    }
    newItem(text);
  };
  const takeOff = (entry) => {
    const id = idOfEntry(entry);
    const where = isObj(entry) ? cut(str(entry.where).replace(/\s+/g, " "), 100) : "";
    let at = id ? items.findIndex((i) => i.id === id && i.kind === kind) : -1;
    // no such id: the words of an older report find it
    if (at < 0) {
      const text = itemText(isObj(entry) ? (entry.text ?? entry.item ?? "") : entry);
      if (text && !id) at = items.findIndex((i) => i.kind === kind && covers(i.text, text));
    }
    if (at < 0 || items[at].lock) return;
    const [gone] = items.splice(at, 1);
    off.push({ id: gone.id, item: gone.text, where });
    changed = true;
  };
  if (isObj(report) && (report.see !== undefined || report.off !== undefined)) {
    for (const e of listOf(report.see)) see(e);
    for (const e of listOf(report.off)) takeOff(e);
  } else if (isObj(report) && (report.add !== undefined || report.remove !== undefined)) {
    // the older change list: a removed garment that comes back in a new state (torn) is the same item, not put down
    for (const e of listOf(report.remove)) takeOff(e);
    for (const e of listOf(report.add)) {
      const text = itemText(isObj(e) ? (e.text ?? e.item ?? "") : e);
      const swap = off.findIndex((o) => sameGarment(o.item, text));
      if (swap >= 0) off.splice(swap, 1);
      // an old-format report cannot name the item it changes: the same garment in a new state replaces its entry
      const state = text && !items.some((i) => i.kind === kind && covers(i.text, text)) ? items.find((i) => i.kind === kind && sameGarment(i.text, text)) : null;
      if (state && state.lock) seen.push(state.id);
      else if (state) {
        state.text = text;
        changed = true;
      } else see(e);
    }
  }
  // worn things keep the slot rules (Block 2B): what a fresh item pushes out comes off and lies in the scene
  if (kind === "wear") {
    const settled = settleSlots(items, fresh);
    if (settled.off.length) changed = true;
    items = settled.items;
    for (const o of settled.off) off.push({ id: o.id, item: o.item, where: NEARBY_WHERE });
  }
  // too many: the oldest of this kind go first
  const mine = items.filter((i) => i.kind === kind);
  if (mine.length > ITEMS_MAX) {
    const drop = new Set(mine.filter((i) => !i.lock).slice(0, mine.length - ITEMS_MAX).map((i) => i.id));
    items = items.filter((i) => !drop.has(i.id));
  }
  return { items, seq, changed, off, added, picked, seen };
}

/**
 * One place for every thing: a thing is on one character (worn or held), or among the objects, never in two places.
 * claims = Map id -> { name, kind } of the things a character reported in `see` this turn: they win over where the thing was.
 * Changes the entries of `chars` in place (their items and the texts made from them) and returns the names that lost a thing.
 */
export function settleThings(chars, claims) {
  const changed = [];
  for (const [name, c] of Object.entries(isObj(chars) ? chars : {})) {
    if (!isObj(c) || !Array.isArray(c.items)) continue;
    const have = new Set();
    const items = c.items.filter((i) => {
      const claim = claims.get(i.id);
      if (claim && (claim.name !== name || claim.kind !== i.kind)) return false;
      if (have.has(i.id)) return false;
      have.add(i.id);
      return true;
    });
    if (items.length === c.items.length) continue;
    c.items = items;
    setItemTexts(c);
    changed.push(name);
  }
  return changed;
}

const objectOf = (id, item, where) => (id ? { id, item, where } : { item, where });

/**
 * The scene's objects after this turn: [{ id, item, where }].
 * The sensor's `objects` is { add: [{ text, where, id? }], move: [{ id, where }], remove: [id] }; the older { add: [{ item, where }],
 * remove: [item] } (words) works too. down = worn/held things just taken off ({ id, item, where }): with a `where` the same id
 * lies there, without it the thing only left the character. up = things just picked up or put on ({ id, text }).
 * opts: newId(text), resolve(text, pool) (as in applyLedger), carried = [{ id, text }] what characters wear or hold now (a thing
 * held is not lying around: an object that is one of them is dropped).
 */
export function applyObjects(prev, out, down, up, placeMoved, opts = {}) {
  const mint = typeof opts.newId === "function" ? opts.newId : null;
  const resolve = typeof opts.resolve === "function" ? opts.resolve : null;
  const carried = arr(opts.carried);
  const list = placeMoved ? [] : arr(prev).filter((o) => isObj(o) && str(o.item)).map((o) => objectOf(str(o.id) || (mint ? mint(str(o.item)) || "" : ""), str(o.item), str(o.where)));
  const lost = arr(down).filter((d) => isObj(d) && !str(d.where));
  const o = isObj(out && out.objects) ? out.objects : {};
  const at = (id) => (id ? list.findIndex((x) => x.id === id) : -1);
  const whereOf = (v) => cut(str(isObj(v) ? v.where : "").replace(/\s+/g, " "), 100);
  for (const r of listOf(o.remove)) {
    const rid = isObj(r) ? str(r.id) : THING_ID.test(str(r)) ? str(r) : "";
    const k = rid ? at(rid) : list.findIndex((x) => covers(x.item, itemText(r)));
    if (k >= 0) list.splice(k, 1);
  }
  for (const m of listOf(o.move)) {
    const k = isObj(m) ? at(str(m.id)) : -1;
    if (k >= 0 && whereOf(m)) list[k] = { ...list[k], where: whereOf(m) };
  }
  for (const a of listOf(o.add)) {
    const text = itemText(isObj(a) ? (a.text ?? a.item ?? "") : a);
    const aid = isObj(a) ? str(a.id) : "";
    const where = whereOf(a);
    if (aid) {
      // an object that names a thing by its id: that thing lies here now
      if (carried.some((c) => c.id === aid)) continue;
      const k = at(aid);
      const gone = lost.find((d) => d.id === aid);
      if (k >= 0) list[k] = objectOf(aid, list[k].item, where || list[k].where);
      else if (text || gone) list.push(objectOf(aid, gone ? gone.item : text, where));
      continue;
    }
    if (!text || !outfitWords(text).length) continue;
    // the thing the character just took off, said in other words: the same thing, in the wording it had
    const dropped = lost.find((d) => d.id && (covers(d.item, text) || covers(text, d.item)));
    if (dropped) {
      const k = at(dropped.id);
      const entry = objectOf(dropped.id, dropped.item, where || (k >= 0 ? list[k].where : ""));
      if (k >= 0) list[k] = entry;
      else list.push(entry);
      continue;
    }
    const k = list.findIndex((x) => covers(x.item, text) || covers(text, x.item));
    if (k >= 0) {
      list[k] = objectOf(list[k].id, outfitWords(text).length > outfitWords(list[k].item).length ? text : list[k].item, where || list[k].where);
      continue;
    }
    // held by a character: not lying around
    if (carried.some((c) => covers(c.text, text) || covers(text, c.text))) continue;
    const pool = [...list.map((x) => ({ id: x.id, text: x.item })), ...lost.map((d) => ({ id: d.id, text: d.item }))].filter((p) => p.id);
    const hit = resolve ? resolve(text, pool) : null;
    if (hit) {
      const j = at(hit.id);
      if (j >= 0) list[j] = objectOf(hit.id, list[j].item, where || list[j].where);
      else list.push(objectOf(hit.id, hit.text, where));
      continue;
    }
    list.push(objectOf(mint ? mint(text) || "" : "", text, where));
  }
  // a worn or held thing put down keeps the wording it had on the character and lies where the sensor said
  for (const d of arr(down)) {
    if (!isObj(d) || !str(d.where)) continue;
    const k = d.id ? at(d.id) : list.findIndex((x) => covers(d.item, x.item) || covers(x.item, d.item));
    if (k >= 0) list[k] = objectOf(d.id || list[k].id, d.item, d.where);
    else list.push(objectOf(str(d.id), d.item, d.where));
  }
  for (const u of arr(up)) {
    const uid = isObj(u) ? str(u.id) : "";
    const text = isObj(u) ? str(u.text) : str(u);
    let k = at(uid);
    if (k < 0 && text) k = list.findIndex((x) => covers(text, x.item) || covers(x.item, text));
    if (k >= 0) list.splice(k, 1);
  }
  while (list.length > OBJECTS_MAX) list.shift();
  return list;
}

// ---------- things and places in the registry (entity registry phase B1) ----------
/** A thing among { id, text } for a wording, by the registry's resolver (exact, transliteration, first/last word, words inside; never the fuzzy step). */
function resolveThing(reg, text, pool) {
  const t = itemText(text);
  if (!t || !arr(pool).length) return null;
  const ents = [];
  for (const p of pool) {
    const e = reg ? regGet(reg, p.id) : null;
    if (e && e.kind === "thing") ents.push({ id: e.id, kind: "thing", name: e.name, aliases: [...e.aliases, { text: p.text, src: "seen" }] });
  }
  if (!ents.length) return null;
  const r = resolveName({ entities: ents, apart: [] }, t, "thing");
  return r && r.id && r.step <= 3.5 ? pool.find((p) => p.id === r.id) || null : null;
}

/**
 * The registry id of a place text (a spelling the registry knows, else a new place), "" for no text. A text that names two
 * places ("the hallway and the kitchen") means the one the scene is in (here), else the first; it is never learned as a name.
 */
function placeIdFor(ctx, text, here) {
  let t = cut(str(text).replace(/\s+/g, " "), 200);
  if (!t) return "";
  ensureRegistry(ctx);
  const parts = regPlaceParts(t);
  if (parts.length > 1) {
    const at = here ? regGet(ctx.reg, here) : null;
    const names = at ? [at.name, ...at.aliases.map((a) => a.text)] : [];
    const mine = parts.find((pt) => names.some((n) => regPlaceFits(pt, n)));
    if (mine && at) return at.id;
    t = parts[0];
  }
  if (!ctx.placeCache) ctx.placeCache = new Map();
  if (ctx.placeCache.has(t)) return ctx.placeCache.get(t);
  let id = "";
  const r = resolveName(ctx.reg, t, "place");
  if (r && r.id) {
    id = r.id;
    if (r.step > 1) regLearn(ctx.reg, id, t);
  } else {
    const made = regAdd(ctx.reg, { kind: "place", name: t, src: "seen" });
    id = made ? made.id : "";
  }
  ctx.placeCache.set(t, id);
  return id;
}

/** What one turn needs to keep things in one place: ids, the scene's objects, who held what, who claims what. */
function thingsContext(ctx, B) {
  const reg = ctx.reg;
  const mint = (text) => {
    const e = regAdd(reg, { kind: "thing", name: text, src: "seen" });
    return e ? e.id : null;
  };
  const holders = new Map();
  for (const [n, c] of Object.entries((B && B.chars) || {})) for (const i of itemsOf(c)) holders.set(i.id, { name: n, text: i.text, ...(i.lock ? { lock: true } : {}) });
  const claims = new Map();
  return {
    mint,
    holders,
    claims,
    lying: arr(B && B.layout && B.layout.objects).filter((o) => isObj(o) && str(o.item)),
    knownFor: (name) => new Map([...holders].filter(([, h]) => h.name !== name).map(([id, h]) => [id, h.text])),
    lockedFor: (name) => new Set([...holders].filter(([, h]) => h.lock && h.name !== name).map(([id]) => id)),
    resolve: (text, pool) => resolveThing(reg, text, pool),
    // a thing a character reports in `see` is theirs now; the one who held it before keeps it only against a later claimant
    claim: (id, name, kind) => {
      const cur = claims.get(id);
      if (cur && cur.name !== name && holders.has(id) && holders.get(id).name === name) return;
      claims.set(id, { name, kind });
    },
    // a new wording of a thing is a spelling of it
    learn: (items) => {
      for (const i of items) {
        const e = THING_ID.test(i.id) ? regGet(reg, i.id) : null;
        if (e && regFold(e.name) !== regFold(i.text)) regAlias(reg, e.id, i.text, "seen");
      }
    },
  };
}

/** The ids of an older report (i1 per character) read as the registry ids they became in migrateThings. */
function legacyIds(ctx, name, report) {
  const ids = ctx.state && ctx.state.thingIds;
  if (!isObj(ids) || !isObj(report)) return report;
  const fix = (list) => (Array.isArray(list) ? list.map((e) => (isObj(e) && LEGACY_ID.test(str(e.id)) && ids[name + "|" + str(e.id)] ? { ...e, id: ids[name + "|" + str(e.id)] } : e)) : list);
  const out = { ...report };
  for (const k of ["see", "off", "remove"]) if (k in out) out[k] = fix(out[k]);
  return out;
}

/**
 * A repair for states the first id version migrated: one character's thing that got two ids (once by its words, once by
 * its item id) is one again. Twins are the same character's things whose registry names fold the same; the later id is
 * merged into the earlier and every snapshot uses the earlier.
 */
function joinTwinThings(ctx, snaps) {
  const { state, reg } = ctx;
  const ids = isObj(state.thingIds) ? state.thingIds : {};
  const first = new Map();
  const to = new Map();
  const order = (id) => Number(String(id).slice(1)) || 0;
  const keys = Object.keys(ids).sort((a, b) => order(ids[a]) - order(ids[b]));
  for (const k of keys) {
    const owner = k.split("|")[0];
    if (!owner || owner === "o") continue;
    const e = regGet(reg, ids[k]);
    if (!e || e.kind !== "thing") continue;
    const key = owner + "|" + regFold(e.name);
    const was = first.get(key);
    if (!was) first.set(key, e.id);
    else if (was !== e.id && regMerge(reg, e.id, was)) to.set(e.id, was);
  }
  if (!to.size) return;
  for (const k of keys) if (to.has(ids[k])) ids[k] = to.get(ids[k]);
  const fix = (x) => (isObj(x) && to.has(str(x.id)) ? { ...x, id: to.get(str(x.id)) } : x);
  for (const snap of snaps) {
    for (const c of Object.values(isObj(snap.chars) ? snap.chars : {})) if (isObj(c) && Array.isArray(c.items)) c.items = c.items.map(fix);
    const lay = isObj(snap.layout) ? snap.layout : null;
    if (!lay) continue;
    if (Array.isArray(lay.objects)) lay.objects = lay.objects.map(fix);
    if (isObj(lay.left) && Array.isArray(lay.left.objects)) lay.left.objects = lay.left.objects.map(fix);
    if (isObj(lay.byPlace)) for (const pk of Object.keys(lay.byPlace)) lay.byPlace[pk] = arr(lay.byPlace[pk]).map(fix);
  }
}

/**
 * A repair for snapshots made before places kept their things by id: what lay in the place the story left (layout.left)
 * is kept under that place's id (layout.byPlace), so the things are there again when the story comes back.
 */
function leftToByPlace(ctx, snaps) {
  for (const snap of snaps) {
    const lay = isObj(snap.layout) ? snap.layout : null;
    if (!lay || !isObj(lay.left) || !str(lay.left.place) || !arr(lay.left.objects).length) continue;
    const pid = placeIdFor(ctx, lay.left.place);
    const here = isObj(snap.clock) ? str(snap.clock.placeId) : "";
    if (!pid || pid === here || (isObj(lay.byPlace) && lay.byPlace[pid])) continue;
    const taken = new Set([...arr(lay.objects), ...Object.values(isObj(snap.chars) ? snap.chars : {}).flatMap((c) => itemsOf(c))].map((o) => str(o && o.id)).filter(Boolean));
    const list = lay.left.objects.filter((o) => isObj(o) && !taken.has(str(o.id)));
    if (list.length) lay.byPlace = { ...(isObj(lay.byPlace) ? lay.byPlace : {}), [pid]: list.slice(-OBJECTS_MAX) };
  }
}

/**
 * A state from before the registry ids: the worn and held items (i1, i2 per character) and the scene's objects (words) get
 * registry thing ids, and each clock gets the place id of its place. The same character + i# gives the same t# in every snapshot,
 * so a thing keeps its id along the chat (state.thingIds keeps the keys). Run once by ensureRegistry for an update; the state is
 * written back with the ids.
 */
function migrateThings(ctx) {
  const { state, reg } = ctx;
  const snaps = Object.values(isObj(state.snapshots) ? state.snapshots : {}).filter(isObj).sort((a, b) => (a.turn || 0) - (b.turn || 0) || (a.at || 0) - (b.at || 0));
  if (isObj(state.inherited) && isObj(state.inherited.snap)) snaps.unshift(state.inherited.snap);
  if (state.thingsFixed !== 1) {
    joinTwinThings(ctx, snaps);
    leftToByPlace(ctx, snaps);
    state.thingsFixed = 1;
  }
  const legacy = (c) => isObj(c) && (Array.isArray(c.items) ? c.items.some((i) => isObj(i) && LEGACY_ID.test(str(i.id))) : !!(str(c.outfit) || str(c.holding)));
  const needs = (s) =>
    Object.values(isObj(s.chars) ? s.chars : {}).some(legacy) ||
    arr(s.layout && s.layout.objects).some((o) => isObj(o) && str(o.item) && !str(o.id)) ||
    arr(s.layout && s.layout.left && s.layout.left.objects).some((o) => isObj(o) && str(o.item) && !str(o.id)) ||
    (isObj(s.clock) && str(s.clock.place) && !str(s.clock.placeId));
  if (!snaps.some(needs)) return;
  if (!isObj(state.thingIds)) state.thingIds = {};
  const ids = state.thingIds;
  const mint = (text) => {
    const e = regAdd(reg, { kind: "thing", name: text, src: "seen" });
    return e ? e.id : null;
  };
  // one thing, two keys: an older version keyed a character's thing by its words (name|kind|words), a newer one by its
  // item id (name|i1); the same character's same words, or the thing it had the turn before under close words, is one id
  const idFor = (key, text, alt, near) => {
    let id = ids[key];
    if (!id || !regGet(reg, id)) {
      id = (alt && ids[alt] && regGet(reg, ids[alt]) ? ids[alt] : "") || near || mint(text);
      if (id) ids[key] = id;
    }
    if (id && alt && !ids[alt]) ids[alt] = id;
    return id;
  };
  let prevItems = [];
  let prevObjects = [];
  let prevBy = {};
  for (const snap of snaps) {
    const here = [];
    const by = {};
    for (const [name, c] of Object.entries(isObj(snap.chars) ? snap.chars : {})) {
      if (!legacy(c)) {
        here.push(...itemsOf(c));
        by[name] = itemsOf(c);
        continue;
      }
      const positional = !Array.isArray(c.items);
      c.items = itemsOf(c).map((i) => {
        if (!LEGACY_ID.test(i.id)) return i;
        const words = name + "|" + i.kind + "|" + regFold(i.text);
        const before = arr(prevBy[name]).find((x) => x.kind === i.kind && THING_ID.test(str(x.id)) && (covers(x.text, i.text) || covers(i.text, x.text)));
        const id = idFor(positional ? words : name + "|" + i.id, i.text, words, before ? before.id : "");
        return id ? { ...i, id } : i;
      });
      here.push(...c.items);
      by[name] = c.items;
    }
    const objectIds = (list) =>
      arr(list).map((o) => {
        if (!isObj(o) || !str(o.item) || str(o.id)) return o;
        // a thing the character put down is the item they had in the turn before; else a thing of its own, keyed by its words
        const hit = [...here, ...prevItems].map((i) => ({ id: i.id, text: i.text })).concat(prevObjects).find((x) => THING_ID.test(x.id) && (covers(x.text, str(o.item)) || covers(str(o.item), x.text)));
        const id = hit ? hit.id : idFor("o|" + regFold(o.item), str(o.item));
        return id ? { ...o, id } : o;
      });
    if (isObj(snap.layout)) {
      if (Array.isArray(snap.layout.objects)) snap.layout.objects = objectIds(snap.layout.objects);
      if (isObj(snap.layout.left) && Array.isArray(snap.layout.left.objects)) snap.layout.left.objects = objectIds(snap.layout.left.objects);
    }
    if (isObj(snap.clock) && str(snap.clock.place) && !str(snap.clock.placeId)) {
      const pid = placeIdFor(ctx, snap.clock.place);
      if (pid) snap.clock.placeId = pid;
    }
    prevItems = here;
    prevBy = by;
    prevObjects = arr(snap.layout && snap.layout.objects).filter((o) => isObj(o) && str(o.id)).map((o) => ({ id: str(o.id), text: str(o.item) }));
  }
}

/** Numbers and text of one character for this turn. */
/** Readings a person stays "by text", "by call" with no word about it. */
const CONTACT_HOLDS = 2;
function charEntry(ctx, name, events, sensorChar, blind, B) {
  const soul = soulFor(ctx, name);
  const cls = classOf(soul);
  const old0 = B && B.chars ? B.chars[name] : null;
  // start values saved after the character entered shift the stats by the difference
  const re = old0 ? reseed(ctx, name, old0, soul) : null;
  const old = re ? re.entry : old0;
  const prev = old || startChar(soul, cls);
  const turn = applyTurn({ name, prev, soul, cls, events, vocab: ctx.vocab });
  const entry = { cls, stats: turn.stats, pulse: turn.pulse, hostility: turn.hostility, seed: old ? old.seed : startChar(soul, cls).stats };
  if (turn.carry) entry.carry = turn.carry;
  if (turn.routineGains) entry.routineGains = turn.routineGains;
  // familiarity (P1-B): kept beside the stats, grown only by what the two lived through since the previous snapshot
  const famStart = familiarityStart(soul, cls);
  const famPrev = old ? familiarityReseed(old, soul) : { familiarity: famStart, familiaritySeed: famStart };
  const here = arr(ctx.presentNow).includes(name);
  const wasHere = !!(B && arr(B.present).includes(name));
  const dayBefore = num(B && B.clock ? B.clock.day : undefined);
  const dayNow = num(ctx.clockNow ? ctx.clockNow.day : undefined);
  const dayMoved = Number.isFinite(dayBefore) && Number.isFinite(dayNow) && dayNow > dayBefore;
  const boundary = !!ctx.placeMoved || (isObj(ctx.outScene) && (ctx.outScene.new === true || ctx.outScene.new === "true"));
  const fam = familiarityStep({
    name,
    prev: famPrev,
    events,
    present: here,
    met: here && (!old || !wasHere || boundary || dayMoved),
    days: here && wasHere && dayMoved ? dayNow - dayBefore : 0,
  });
  entry.familiarity = fam.familiarity;
  entry.familiaritySeed = famPrev.familiaritySeed;
  if (fam.run) entry.familiarityRun = fam.run;
  if (fam.pending) entry.familiarityNew = fam.pending;
  if (fam.ids.length) entry.familiarityIds = fam.ids;
  turn.math.turn.push(...fam.lines);
  const over = (f) => isObj(sensorChar) && sensorChar[f + "Over"] === true;
  for (const f of TEXT_FIELDS) entry[f] = (isObj(sensorChar) && str(sensorChar[f]) ? cut(str(sensorChar[f]), 300) : old && !over(f) ? old[f] : null) ?? null;
  // what the sensor saw THIS turn; carried values are stale for the prompt insert
  entry.fresh = TEXT_FIELDS.filter((f) => f !== "outfit" && f !== "holding" && isObj(sensorChar) && str(sensorChar[f]));
  // the turn a condition was last reported: a wound is told until the story ends it, not for one reply (#700)
  const conditionTurn = entry.fresh.includes("condition") ? (B ? B.turn || 0 : 0) + 1 : old && entry.condition ? old.conditionTurn : undefined;
  if (Number.isFinite(conditionTurn)) entry.conditionTurn = conditionTurn;
  // outfit and holding are a ledger of items with ids (#236); the texts the rest of the app reads are made from it
  const moves = ctx.layoutMoves || { down: [], up: [] };
  let items = itemsOf(old);
  let seq = old && Number.isFinite(old.itemSeq) ? old.itemSeq : 0;
  const T = ctx.things || null;
  // back in another place than they left: what was in their hands then is not there now
  if (here && old && !wasHere && str(old.leftPlace) && ctx.clockNow && str(ctx.clockNow.place) && !samePlace(old.leftPlace, ctx.clockNow.place)) items = items.filter((i) => i.kind !== "hold");
  const lockedHere = arr(ctx.lockedItems instanceof Map ? ctx.lockedItems.get(name) : null).filter((i) => !(T && T.holders.has(i.id) && T.holders.get(i.id).name !== name));
  if (lockedHere.length) {
    const all = addLocked(items, lockedHere);
    if (all !== items) entry.fresh.push("outfit");
    items = all;
  }
  const lying = T ? T.lying : arr(B && B.layout && B.layout.objects);
  let outfitListed = false;
  for (const [f, kind] of [["outfit", "wear"], ["holding", "hold"]]) {
    const report = isObj(sensorChar) ? sensorChar[f] : undefined;
    if (report === undefined || report === null) continue;
    if (f === "outfit") outfitListed = true;
    if (typeof report === "string") {
      // the oldest format, a full text: it replaces the kind's items, keeping the ids of those that stay
      const text = str(report);
      const keep = f === "outfit" && old && old.outfit ? keepOutfit(old.outfit, text) : text;
      const texts = stackItems(keep);
      const same = items.filter((i) => i.kind === kind && (i.lock || texts.includes(i.text)));
      const fresh = texts.filter((t) => !same.some((i) => i.text === t) && !(kind === "wear" && lockBars(same, wearSlotOf(t) || "accessories", t))).map((t) => ({ id: (T && T.mint(t)) || "i" + ++seq, kind, text: t }));
      if (same.length !== items.filter((i) => i.kind === kind).length || fresh.length) entry.fresh.push(f);
      items = [...items.filter((i) => i.kind !== kind), ...same, ...fresh];
      continue;
    }
    const opts = T ? { newId: T.mint, known: T.knownFor(name), locked: T.lockedFor(name), resolve: T.resolve, limbo: moves.down.filter((d) => !d.where && d.who !== name) } : {};
    const res = applyLedger(items, seq, kind, legacyIds(ctx, name, report), lying, opts);
    items = res.items;
    seq = res.seq;
    if (res.changed) entry.fresh.push(f);
    if (T) {
      for (const id of res.seen) T.claim(id, name, kind);
      T.learn(res.items);
    }
    for (const o of res.off) moves.down.push({ id: o.id, item: o.item, who: name, where: o.where });
    moves.up.push(...res.picked);
  }
  entry.items = items;
  entry.itemSeq = seq;
  // the turn the story last showed this character's clothes: the sensor named a garment or thing of theirs, or a clothes sentence names them.
  // The writer is asked to show them again when this is old (layoutBlock); it does not depend on the sensor prompt or the preset
  const thisTurn = (B ? B.turn || 0 : 0) + 1;
  const reported = ["outfit", "holding"].some((f) => {
    const r = isObj(sensorChar) ? sensorChar[f] : null;
    return typeof r === "string" ? !!str(r) : isObj(r) && (listOf(r.see).length > 0 || listOf(r.add).length > 0);
  });
  const hits = ctx.wearHits || (ctx.wearHits = wordScanHits(ctx).filter((h) => h.kinds.includes("wear")));
  const namedInHits = hits.some((h) => h.named.some((n) => sameName(n, name)));
  // the turn the hands were last seen: a pan is put down without a word (#701)
  if (entry.fresh.includes("holding") || (isObj(sensorChar) && sensorChar.holding !== undefined && sensorChar.holding !== null)) entry.heldTurn = thisTurn;
  else if (old && Number.isFinite(old.heldTurn)) entry.heldTurn = old.heldTurn;
  entry.shownTurn = reported || namedInHits ? thisTurn : old && Number.isFinite(old.shownTurn) ? old.shownTurn : thisTurn;
  setItemTexts(entry);
  // an outfit the sensor has reported once (even an empty one after undressing) is known: the reply prompt asks for a description only while it is not
  entry.outfitSet = !!(old && old.outfitSet) || outfitListed || !!entry.outfit || items.some((i) => i.kind === "wear");
  // where the character is in the place: carried until the sensor moves them or the place changes
  // one who comes back stands where the text says, not where they stood when they left (#701)
  const returns = here && !!old && !wasHere;
  entry.at = isObj(sensorChar) && str(sensorChar.at) ? cut(str(sensorChar.at), 120) : ctx.placeMoved || returns ? null : (old && old.at) ?? null;
  // and the mood they left in is over, unless the text says it again
  // one that life off screen left them in is news (#675)
  if (returns && !entry.fresh.includes("mood") && !isObj(old.moodFrom)) entry.mood = null;
  // how they reach the user's character from elsewhere (#16); carried like the place, but only
  // while they stay in the scene: someone who comes back is in person unless the sensor says not
  // a new scene starts in person unless the sensor says otherwise: a stale "text" would tell the
  // model a character is away while they stand in the room
  const stayed = !!(B && arr(B.present).includes(name)) && !(isObj(ctx.outScene) && ctx.outScene.new === true);
  // and not for ever: the sensor is asked for it every turn, so two readings with no word of it mean the person is here (#700)
  const reachedAt = isObj(sensorChar) && str(sensorChar.contact) ? thisTurn : old && Number.isFinite(old.contactTurn) ? old.contactTurn : thisTurn - 1;
  entry.contact = isObj(sensorChar) && str(sensorChar.contact) ? contactOf(sensorChar.contact) : stayed && old && thisTurn - reachedAt <= CONTACT_HOLDS ? old.contact ?? null : null;
  if (entry.contact) entry.contactTurn = reachedAt;
  const oldC = old ? old.constellation : null;
  entry.constellation = constellationOf(turn.stats, cls).id;
  entry.prevConstellation = old ? (oldC !== entry.constellation ? oldC : old.prevConstellation ?? null) : null;
  // the mood before, only on the turn the mood changed: a shift told every turn never ends (#697)
  entry.moodWas = entry.mood && old && old.mood && old.mood !== entry.mood ? old.mood : null;
  // the turn the mood was last reported: with no news it stops being told as the mood now (moodNow)
  const moodTurn = entry.fresh.includes("mood") || (returns && isObj(old.moodFrom)) ? (B ? B.turn || 0 : 0) + 1 : old && entry.mood ? old.moodTurn : undefined;
  if (Number.isFinite(moodTurn)) entry.moodTurn = moodTurn;
  entry.blindSpot = str(blind) ? cut(str(blind), 300) : old ? old.blindSpot ?? null : null;
  // the journal's thought (#journal): written this turn only for a character present now; otherwise the last one stays
  // with its turn (not in TEXT_FIELDS: those count as fresh, and a thought is fresh only when it is written this turn)
  const thinks = journalOnOf(ctx.cfg) && arr(ctx.presentNow).includes(name) && isObj(sensorChar) && !!str(sensorChar.thought);
  entry.thought = thinks ? cut(str(sensorChar.thought), 200) : old ? old.thought ?? null : null;
  entry.thoughtTurn = thinks ? (B ? B.turn || 0 : 0) + 1 : old ? old.thoughtTurn ?? null : null;
  entry.compact = false;
  // the math lines belong to the events that caused them; caps go on the last one
  let last = -1;
  events.forEach((_e, i) => {
    if (turn.math.events[i].length) {
      events[i].math.push(...turn.math.events[i]);
      last = i;
    }
  });
  if (last >= 0) events[last].math.push(...turn.math.turn);
  return { entry, old, prev, seedLine: re ? re.line : null };
}

const startStats = (soul, cls) => startChar(soul, cls).stats;
const sameStats = (a, b) => DISPOSITION.every((k) => (a[k] || 0) === (b[k] || 0));

/**
 * The start values a legacy entry (no `seed`) was seeded with. Its character's earliest
 * snapshot tells: all stats near 0 while the soul has a real start means the start never
 * applied (seed 0); otherwise it is assumed applied (seed = the soul's start).
 */
function legacySeed(state, name, start) {
  let first = null;
  for (const snap of Object.values(state.snapshots)) {
    const c = isObj(snap) && isObj(snap.chars) ? snap.chars[name] : null;
    if (isObj(c) && isObj(c.stats) && (!first || (snap.turn || 0) < (first.turn || 0))) first = { turn: snap.turn, stats: c.stats };
  }
  const nearZero = !!first && DISPOSITION.every((k) => Math.abs(num(first.stats[k]) || 0) <= 3);
  const real = DISPOSITION.some((k) => Math.abs(start[k]) > 3);
  if (nearZero && real) return Object.fromEntries(DISPOSITION.map((k) => [k, 0]));
  return { ...start };
}

/**
 * Follow a soul whose start values changed after the entry was made: stats move by
 * newStart - seed, the seed is updated. Returns { entry, line } (line = a history line or null).
 */
function reseed(ctx, name, c, soul) {
  const cls = CLASSES.includes(c.cls) ? c.cls : classOf(soul);
  const start = startStats(soul, cls);
  const seed = isObj(c.seed) ? Object.fromEntries(DISPOSITION.map((k) => [k, num(c.seed[k]) || 0])) : legacySeed(ctx.state, name, start);
  if (sameStats(seed, start)) return { entry: isObj(c.seed) ? c : { ...c, seed: start }, line: null };
  const stats = { ...c.stats };
  for (const k of DISPOSITION) stats[k] = clamp((num(stats[k]) || 0) + (start[k] - seed[k]), -100, 100);
  const entry = { ...c, stats, seed: start, constellation: constellationOf(stats, cls).id };
  if (isObj(c.carry)) {
    entry.carry = { ...c.carry };
    for (const k of DISPOSITION) if (!remainderAt(stats[k], entry.carry[k])) delete entry.carry[k];
    if (!Object.keys(entry.carry).length) delete entry.carry;
  }
  if (entry.constellation !== c.constellation) entry.prevConstellation = c.constellation ?? null;
  return { entry, line: { turn: ((ctx.base && ctx.base.snap && ctx.base.snap.turn) || 0) + 1, kind: "seed", from: seed, to: start, src: ctx.K } };
}

/** A history line for each tier crossing and each constellation change. */
function addHistory(state, name, turn, K, prev, entry, old) {
  const lines = [];
  for (const stat of DISPOSITION) {
    const from = tierIndex(prev.stats[stat]);
    const to = tierIndex(entry.stats[stat]);
    if (from !== to) lines.push({ turn, kind: "tier", stat, from, to, src: K });
  }
  const was = old ? old.constellation : constellationOf(prev.stats, entry.cls).id;
  if (was !== entry.constellation) lines.push({ turn, kind: "constellation", from: was, to: entry.constellation, src: K });
  if (lines.length) state.history[name] = [...arr(state.history[name]), ...lines];
}

const sameText = (t) => str(t).toLowerCase().replace(/\s+/g, " ");

const NOTE_WEIGHTS = ["everyday", "important", "key"];
/** A note's weight as the sensor gave it; anything else is everyday. */
const weightOf = (v) => (NOTE_WEIGHTS.includes(str(v).toLowerCase()) ? str(v).toLowerCase() : "everyday");

export const DIRECTIONS = ["domestic", "social", "intrigue", "investigation", "travel", "combat", "explicit", "transition"];
/** The 27 scene kinds and the direction each one reads as for the plugins that know only the eight. plugins/world keeps a copy: change both. */
export const KIND_DIRECTION = {
  home: "domestic", meal: "domestic", work: "social", rest: "domestic", care: "domestic",
  first_meeting: "social", date: "social", walk: "domestic", slow_burn: "domestic", heart_to_heart: "domestic", explicit: "explicit",
  company: "social", celebration: "social", quarrel: "domestic", making_up: "domestic",
  journey: "travel", adventure: "travel", hostile_place: "travel",
  secret: "intrigue", negotiation: "intrigue", investigation: "investigation",
  threat: "intrigue", chase: "combat", combat: "combat", disaster: "combat",
  aftermath: "domestic", transition: "transition",
};
/** The plain kind of a snapshot that has only a direction (an older one, or a sensor that answered in the old words). */
export const DIRECTION_KIND = { domestic: "home", social: "company", intrigue: "secret", investigation: "investigation", travel: "journey", combat: "combat", explicit: "explicit", transition: "transition" };
/** The kind of a stored scene, "" when it has neither a kind nor a direction. */
export const sceneKind = (sc) => (isObj(sc) ? (KIND_DIRECTION[sc.kind] ? sc.kind : DIRECTION_KIND[sc.direction] || "") : "");
/** The kind a sensor named: "Slow burn" and "slow-burn" are slow_burn; an old direction word is its plain kind. */
export function readKind(v) {
  const k = str(v).toLowerCase().replace(/[\s-]+/g, "_");
  // "everyday" is what models answer for ordinary life at home (scene-kind-bench)
  if (k === "everyday") return "home";
  return Object.hasOwn(KIND_DIRECTION, k) ? k : Object.hasOwn(DIRECTION_KIND, k) ? DIRECTION_KIND[k] : "";
}

/**
 * The sensor's scene field: { new, label, kind?, direction?, before?, beforeKind? }. Missing or malformed is { new: false }.
 * kind: the sensor's word, else the previous scene's (it holds until the sensor names a change); direction: derived from it;
 * before, beforeKind: what an explicit scene interrupted, so leaving it can go back (the World DM reads it).
 */
export function readScene(v, prev) {
  const out = !isObj(v) || typeof v.new !== "boolean" ? { new: false } : { new: v.new, label: cut(str(v.label), 60) };
  const p = isObj(prev) ? prev : {};
  const said = isObj(v) ? readKind(v.kind) || readKind(v.direction) : "";
  // a plain word for the direction the scene already has changes nothing: an old edited prompt still answers with directions
  const was = sceneKind(p);
  const kind = said && !(isObj(v) && !readKind(v.kind) && KIND_DIRECTION[was] === KIND_DIRECTION[said]) ? said : was || said;
  if (!kind) return out;
  out.kind = kind;
  out.direction = KIND_DIRECTION[kind];
  if (kind === "explicit") {
    const beforeKind = was === "explicit" ? (KIND_DIRECTION[p.beforeKind] ? p.beforeKind : DIRECTION_KIND[p.before] || "") : was;
    if (beforeKind && beforeKind !== "explicit") {
      out.before = KIND_DIRECTION[beforeKind];
      out.beforeKind = beforeKind;
    }
  }
  return out;
}

function applyNotebook(ctx, out, present, turn, K) {
  const { state } = ctx;
  const keys = ctx.line.map((l) => l.key);
  // sensor notes (to retire) and the notes as they read now, the user's included (to tell on)
  const raw = activeNotebook(state, keys);
  const live = effectiveNotebook(state, keys, ctx.overlay).live;
  const retire = arr(out.retire).map(str);
  // the user's own notes (u...) are never retired by the sensor
  const retiring = (n) => retire.includes(n.id) && !String(n.id).startsWith("u");
  // what a holder's notebook already says (notes the sensor retires in this same report do not count,
  // so a rewrite lands), and what this report has put in so far
  const fresh = {};
  const says = (who, text) => duplicateNote(text, arr(live[who]).filter((n) => !retiring(n))) || duplicateNote(text, fresh[who]);
  const add = (who, note) => {
    state.counters.note += 1;
    listIn(state.notebook, who).push({ id: "n" + state.counters.note, ...note, turn, src: K });
    listIn(fresh, who).push(note);
  };
  // the same text for three or more characters is a summary, not a fact
  const holders = {};
  for (const l of arr(out.learned)) {
    if (!isObj(l) || sideOf(l.who, userAll(ctx), present, ctx) === "user") continue;
    const who = personName(ctx, l.who);
    if (present.includes(who)) listIn(holders, sameText(l.text)).push(who);
  }
  // unless it matters: a secret said aloud at the table is a fact for everyone who sat there (#700)
  const matters = new Set(arr(out.learned).filter((l) => isObj(l) && weightOf(l.weight) !== "everyday").map((l) => sameText(l.text)));
  const generic = Object.keys(holders).filter((t) => unique(holders[t]).length >= 3 && !matters.has(t));
  // one who slept through the turn learned nothing in it
  const B = ctx.base && ctx.base.snap;
  const slept = (who) => {
    const c = isObj(state.snapshots) && ctx.asleep ? ctx.asleep[who] : null;
    return !!c && !!(B && isObj(B.chars) && B.chars[who] && ASLEEP.test(str(B.chars[who].condition)));
  };
  // facts the sensor wrote that cannot be kept, counted so the dashboard can say so (#97): the holder is
  // the user's own character (a notebook holds what the others know about them), or is not in the scene
  const keptOut = { user: 0, absent: 0 };
  ctx.keptOut = keptOut;
  // four different facts a turn, the ones that matter first: the same fact for a second person is no new one
  const used = new Set();
  const rank = { key: 0, important: 1, everyday: 2 };
  const learned = arr(out.learned).map((l, i) => ({ l, i })).sort((a, b) => (rank[weightOf(isObj(a.l) ? a.l.weight : "")] ?? 2) - (rank[weightOf(isObj(b.l) ? b.l.weight : "")] ?? 2) || a.i - b.i).map((x) => x.l);
  for (const l of learned) {
    if (!isObj(l)) continue;
    if (sideOf(l.who, userAll(ctx), present, ctx) === "user") {
      if (str(l.text)) {
        keptOut.user++;
        noteKept(ctx, "user", l.who, l.text);
      }
      continue;
    }
    const who = personName(ctx, l.who);
    const text = cut(str(l.text), 300);
    if (!text) continue;
    if (!present.includes(who)) {
      keptOut.absent++;
      noteKept(ctx, "absent", who, text);
      continue;
    }
    if (generic.includes(sameText(l.text))) continue;
    if (slept(who)) {
      keptOut.absent++;
      noteKept(ctx, "absent", who, text);
      continue;
    }
    if (used.size >= 4 && !used.has(sameText(l.text))) continue;
    const how = ["saw", "heard", "guess"].includes(l.how) ? l.how : "guess";
    // "heard" with no teller: the user told them
    const teller = str(l.from) && str(l.from).toLowerCase() !== "null" ? sideOf(l.from, userAll(ctx), present, ctx) : "user";
    const from = how === "heard" ? teller : null;
    // near the same words as a note already there: nothing new to keep
    if (says(who, text)) continue;
    const weight = weightOf(l.weight);
    add(who, how === "heard" ? { text, how, from, believes: true, weight } : { text, how, from: null, weight });
    used.add(sameText(l.text));
  }
  for (const t of arr(out.told)) {
    if (!isObj(t)) continue;
    const from = personName(ctx, t.from);
    const to = personName(ctx, t.to);
    const note = arr(live[from]).find((n) => n.id === str(t.note));
    if (note && present.includes(to) && !slept(to) && to !== from && !says(to, note.text)) add(to, { text: note.text, how: "heard", from, believes: true, weight: weightOf(note.weight) });
  }
  for (const notes of Object.values(raw)) for (const n of notes) if (retiring(n)) n.retiredBy = K;
}

const SAID_COOLDOWN = 3;
const SAID_CAP = 8;
/** How many of the entries that made room (`outBy`) are kept, so a swipe can bring them back. */
const SAID_RESTING = 24;
/** What a present character said and is held to (#98): the strongest few of a turn; the user's own words are never kept. */
function applySaid(ctx, out, present, turn, K) {
  const { state } = ctx;
  const keys = ctx.line.map((l) => l.key);
  // `live` with the ones the user took off the list (they are not written again), `counted` without them (they take no place)
  const live = activeSaid(state, keys);
  const counted = effectiveSaid(state, keys, ctx.overlay);
  const on = keySet(keys);
  const limit = saidPerTurnOf(ctx.cfg);
  const fresh = {};
  const kept = ctx.keptOut || { user: 0, absent: 0 };
  const notes = activeBySrc(state.notebook, keys);
  let used = 0;
  // the strongest first, so the turn's room goes to what matters
  const reported = arr(out.said)
    .filter(isObj)
    .map((s, i) => ({ s, i, strength: Number(s.strength) }))
    .sort((a, b) => (Number.isFinite(b.strength) ? b.strength : 2) - (Number.isFinite(a.strength) ? a.strength : 2) || a.i - b.i)
    .map((x) => x.s);
  for (const s of reported) {
    if (used >= limit) break;
    // a weak one (strength 1) is not kept; one without a strength counts as 2 (an older reply)
    if (Number.isFinite(Number(s.strength)) && Number(s.strength) < 2) continue;
    const text = cut(str(s.text), 300);
    if (!text) continue;
    if (sideOf(s.who, userAll(ctx), present, ctx) === "user") {
      kept.user++;
      noteKept(ctx, "user", s.who, text);
      continue;
    }
    const who = personName(ctx, s.who);
    if (!present.includes(who)) {
      kept.absent++;
      noteKept(ctx, "absent", who, text);
      continue;
    }
    if (duplicateNote(text, live[who]) || duplicateNote(text, fresh[who]) || duplicateNote(text, notes[who])) continue;
    const said = str(s.kind).toLowerCase();
    const lie = s.lie === true || said === "lie";
    const kind = lie ? "lie" : SAID_KINDS.includes(said) ? said : "other";
    // a cooldown and a cap per character: the same kind from the same speaker within three turns is the same moment,
    // and a character holds about eight live entries (a strength-3 one may go to twelve)
    const mine = arr(counted[who]);
    if (mine.some((e) => e.kind === kind && turn - (Number(e.turn) || 0) <= SAID_COOLDOWN && Number(s.strength) < 3)) continue;
    // a full list: the oldest one makes room, one the story hinges on or the user edited last of all; it rests (`outBy`), so a
    // swipe of this reply brings it back (#693: the new one was dropped, and after eight a character could promise nothing more)
    if (mine.length >= (Number(s.strength) >= 3 ? SAID_CAP + 4 : SAID_CAP)) {
      const edits = isObj(ctx.overlay && ctx.overlay.edits) ? ctx.overlay.edits : {};
      const oldest = mine.find((e) => !e.hinge && !edits[e.id]) || mine.find((e) => !edits[e.id]) || mine[0];
      const raw = arr(state.said[who]).find((e) => e.id === oldest.id);
      if (raw) raw.outBy = K;
      counted[who] = mine.filter((e) => e.id !== oldest.id);
      const resting = arr(state.said[who]).filter((e) => on.has(e.src) && on.has(e.outBy));
      if (resting.length > SAID_RESTING) state.said[who] = arr(state.said[who]).filter((e) => !resting.slice(0, resting.length - SAID_RESTING).includes(e));
    }
    state.counters.said += 1;
    // a lie is stored hidden: the user sees it only after asking to reveal, the character still holds to it.
    // The others in the scene heard it and take it as true until they learn better (#184 P4); never the user's character.
    const heardBy = lie ? unique(present.filter((p) => p !== who && sideOf(p, userAll(ctx), present, ctx) !== "user")) : [];
    listIn(state.said, who).push({ id: "s" + state.counters.said, text, kind, ...(lie ? { hidden: true } : {}), ...(heardBy.length ? { heardBy } : {}), ...(Number(s.strength) >= 3 ? { hinge: true } : {}), turn, src: K, source: "chat" });
    listIn(fresh, who).push({ text });
    used++;
  }
}

/**
 * The truth came out for someone who believed a lie (#184 P4): the sensor retires the belief line it was shown
 * (`s3~Bren`). The exposure is written with this snapshot's key, so a rewound reply brings the belief back.
 * A bare entry id counts when only one person still believes it.
 */
function applyBeliefEnd(ctx, out, turn, K) {
  const { state } = ctx;
  const keys = ctx.line.map((l) => l.key);
  for (const id of arr(out.retire).map(str)) {
    const m = BELIEF_ID.exec(id);
    const sid = m ? m[1] : /^s\d+$/.test(id) ? id : "";
    if (!sid) continue;
    for (const [liar, list] of Object.entries(effectiveSaid(state, keys, ctx.overlay))) {
      const live = arr(list).find((s) => s.id === sid);
      if (!live) continue;
      const believers = arr(live.believers);
      const who = m ? believers.find((b) => b.toLowerCase() === m[2].trim().toLowerCase()) : believers.length === 1 ? believers[0] : "";
      if (!who) continue;
      const raw = arr(state.said[liar]).find((s) => s.id === sid);
      if (raw) raw.exposed = [...arr(raw.exposed), { who, by: K, turn }].slice(-20);
    }
  }
}

const JOURNAL_PER_TURN = 2;
/**
 * The people lines of a turn (the journal): how a present character sees the player or one other person known, at
 * most two a turn. A line for a character who is not in the scene, or from the player's own character, is kept out
 * and counted (keptOut), as notes are. The text of a line the effective one already says is not written again.
 */
function applyJournal(ctx, out, present, turn, K) {
  if (!journalOnOf(ctx.cfg)) return;
  const { state } = ctx;
  const B = ctx.base && ctx.base.snap;
  const eff = effectiveJournal(state, ctx.line.map((l) => l.key));
  const kept = ctx.keptOut || { user: 0, absent: 0 };
  ctx.keptOut = kept;
  const known = unique([...present, ...Object.keys(isObj(state.notebook) ? state.notebook : {}), ...Object.keys((B && B.chars) || {})]);
  const items = arr(out.people).filter((p) => isObj(p) && str(p.text)).slice(0, JOURNAL_PER_TURN);
  for (const p of items) {
    if (sideOf(p.who, userAll(ctx), present, ctx) === "user") {
      kept.user++;
      noteKept(ctx, "user", p.who, p.text);
      continue;
    }
    const who = personName(ctx, p.who);
    if (!present.includes(who)) {
      kept.absent++;
      noteKept(ctx, "absent", who, p.text);
      continue;
    }
    let about;
    if (sideOf(p.about, userAll(ctx), present, ctx) === "user") about = ctx.userName;
    else {
      about = personName(ctx, p.about);
      if (!about || !known.includes(about)) continue;
    }
    if (about.toLowerCase() === who.toLowerCase()) continue;
    const text = cut(str(p.text), 200);
    const current = arr(eff[who]).find((j) => j.about.toLowerCase() === about.toLowerCase());
    if (current && sameText(current.text) === sameText(text)) continue;
    state.counters.journal = (Number(state.counters.journal) || 0) + 1;
    listIn(state.journal, who).push({ id: "j" + state.counters.journal, about, text, src: K, turn, by: "sensor" });
    keepJournalLines(state, who, about);
  }
}

/** Forms of address for one whose name is not known. */
const STRANGER_CALLS = /\b(?:stranger|outsider|newcomer|travell?er|guest|customer|visitor|sir|madam|ma'am|miss|mister|you there)\b/i;
function applyNames(ctx, out, present, turn, K) {
  const live = activeNames(ctx.state, ctx.line.map((l) => l.key));
  for (const n of arr(out.names)) {
    if (!isObj(n)) continue;
    if (sideOf(n.who, userAll(ctx), present, ctx) === "user") continue;
    const who = personName(ctx, n.who);
    if (!present.includes(who)) continue;
    const before = arr(live[who]).slice(-1)[0];
    const knows = n.heardUserName === true || !!(before && before.knowsUserName);
    // a report without a form of address keeps the last one
    const calls = cut(str(n.calls), 100) || (before ? str(before.calls) : "");
    // no word about the name is no "never heard it": a wife who calls the user "dear" was told as a stranger (#700)
    const unsure = !knows && n.heardUserName !== false && !STRANGER_CALLS.test(calls) && !(before && before.unsure !== true);
    listIn(ctx.state.names, who).push({ knowsUserName: knows, ...(unsure ? { unsure: true } : {}), calls, turn, src: K });
    if (calls && calls !== (before ? str(before.calls) : "")) listIn(ctx.state.history, who).push({ turn, kind: "calls", from: before ? str(before.calls) : "", to: calls, src: K });
  }
}

const QUEST_SMALL = new Set("a an the of to for by at in on with and his her their before".split(" "));
/** The words that make a quest, in any order and without the small ones: "Find the stolen key." and "find a stolen key" are one quest. */
const questWords = (text) => {
  const words = sameText(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ");
  const own = words.filter((w, i) => i === words.length - 1 || !QUEST_SMALL.has(w));
  return (own.length ? own : words).sort().join(" ");
};
function applyThreads(ctx, out, turn) {
  const { state } = ctx;
  const B = ctx.base && ctx.base.snap;
  // A resolved thread stays in the snapshot, closed, with the turn it closed on. Dropped, a thread
  // the user added came back open from the overlay on the next turn (#47), and the history of what
  // the story settled was gone. Only open threads go to the sensor and into prompts.
  const all = arr(ctx.threads).filter(isObj).map((t) => ({ ...t }));
  const threads = all.filter((t) => t.status === "open");
  const closed = all.filter((t) => t.status !== "open").map((t) => ({ ...t, status: "resolved", resolvedAt: Number.isFinite(num(t.resolvedAt)) ? num(t.resolvedAt) : turn }));
  const spec = isObj(out.threads) ? out.threads : {};
  const settled = []; // what the sensor closed in this report (#81)
  const wasText = new Map(threads.map((t) => [t.id, t.text]));
  for (const id of arr(spec.resolved).map(str)) {
    const t = threads.find((x) => x.id === id);
    if (t) { t.status = "resolved"; t.resolvedAt = turn; settled.push({ id: t.id, text: sameText(t.text) }); }
  }
  // proposals still waiting (the owner's answers live in the overlay, the sensor only adds)
  // answered ones stay a while (their text keeps the sensor from proposing the same thing again every turn)
  const dismissed = arr(ctx.overlay && ctx.overlay.threads && ctx.overlay.threads.dismissed).map(String);
  let proposals = arr(state.proposals).filter(isObj);
  const propose = (p) => {
    state.counters.proposal = (Number(state.counters.proposal) || 0) + 1;
    proposals.push({ id: "p" + state.counters.proposal, turn, ...p });
  };
  for (const item of arr(spec.open)) {
    const { text, done } = splitDone(isObj(item) ? item.text : item);
    if (!text) continue;
    // a settled thread listed under "open" too must not come back as a new one
    if (settled.some((s) => (isObj(item) && str(item.id) === s.id) || sameText(text) === s.text)) continue;
    const known = isObj(item) ? threads.find((t) => t.id === str(item.id) && t.status === "open") : null;
    // a kept thread keeps its kind and parent: the owner may have set them
    if (known) {
      known.text = text;
      if (done) known.done = done;
      continue;
    }
    // the same quest in other words, or the same one again with no id, is not a second quest (#700)
    if (threads.some((t) => t.status === "open" && questWords(t.text) === questWords(text))) continue;
    // a new one: its kind (a missing or odd one is a side quest), and a step only under an open main quest
    const asked = isObj(item) && THREAD_KINDS.includes(item.kind) ? item.kind : "side";
    const parentId = isObj(item) ? str(item.parent) : "";
    const parent = parentId && threads.some((t) => t.id === parentId && t.status === "open" && !t.parent && questKind(t) === "main") ? parentId : "";
    const kind = parent ? "side" : asked;
    if (questRoom(ctx.cfg, questCounts(threads), kind, parent)) {
      state.counters.thread += 1;
      threads.push({ id: "t" + state.counters.thread, text, ...(done ? { done } : {}), since: turn, status: "open", kind, ...(parent ? { parent } : {}) });
    } else if (!threads.some((t) => t.status === "open" && sameText(t.text) === sameText(text)) && !proposals.some((p) => p.type === "open" && sameText(p.text) === sameText(text))) {
      // above the limit: not dropped in silence, it waits for the owner (#86)
      propose({ type: "open", why: "limit", text, ...(done ? { done } : {}), kind, ...(parent ? { parent } : {}) });
    }
  }
  // an everyday quest is small: it ends by itself, and no more than the limit are open at once
  const everydayFor = everydayTurnsOf(ctx.cfg);
  const everyday = threads.filter((t) => t.status === "open" && !t.parent && questKind(t) === "everyday").sort((a, b) => (num(a.since) || 0) - (num(b.since) || 0));
  for (const t of everyday) if (everydayFor && turn - (num(t.since) || 0) >= everydayFor) { t.status = "resolved"; t.resolvedAt = turn; }
  const stillEveryday = everyday.filter((t) => t.status === "open");
  for (const t of stillEveryday.slice(0, Math.max(0, stillEveryday.length - maxEverydayOf(ctx.cfg)))) { t.status = "resolved"; t.resolvedAt = turn; }
  // a thread the check asked about and the story left as it was grows stale; one the sensor reworded starts over
  const retireAt = retireAfterOf(ctx.cfg);
  const every = threadCheckOf(ctx.cfg);
  for (const { t: asked } of threadsInCheck(ctx)) {
    const t = threads.find((x) => x.id === asked.id && x.status === "open");
    if (!t) continue;
    t.checked = t.text === wasText.get(t.id) ? (Number(t.checked) || 0) + 1 : 0;
    const kept = Number.isFinite(num(t.keptAt)) && turn - num(t.keptAt) < retireAt * every;
    const asking = proposals.some((p) => p.type === "close" && p.threadId === t.id && !dismissed.includes(p.id));
    if (retireAt && t.checked >= retireAt && questKind(t) !== "everyday" && !kept && !asking) {
      propose({ type: "close", why: "stale", threadId: t.id, text: t.text, since: t.since });
    }
  }
  // a close proposal for a thread that is closed by now is gone; only the newest few are kept
  proposals = proposals.filter((p) => p.type !== "close" || threads.some((t) => t.id === p.threadId && t.status === "open"));
  // over the cap the answered ones go first, then the oldest; only the unanswered ones count as lost
  while (proposals.length > PROPOSALS_KEPT) {
    const at = Math.max(0, proposals.findIndex((p) => dismissed.includes(p.id)));
    if (!dismissed.includes(proposals[at].id)) state.proposalsDropped = (Number(state.proposalsDropped) || 0) + 1;
    proposals.splice(at, 1);
  }
  state.proposals = proposals;
  // the newest resolved ones stay as history, a bounded number
  const history = [...closed, ...threads.filter((t) => t.status !== "open")]
    .sort((a, b) => (num(b.resolvedAt) || 0) - (num(a.resolvedAt) || 0))
    .slice(0, RESOLVED_THREADS_KEPT);
  return [...threads.filter((t) => t.status === "open"), ...history];
}
const RESOLVED_THREADS_KEPT = 20;

// The marks an edge keeps (#574): the last milestones of a pair, `{turn, k, v, up?}`.
const EDGE_MARK_KINDS = ["rung", "tie", "feel"];
const EDGE_MARKS_KEPT = 4;
const EDGE_FEEL_MAX = 100;

/**
 * An edge as it may be stored (#574). An old edge has only `from`, `to`, `role` and `warmth` and stays valid; the rest
 * is optional and appears when it has something to say: `rung` (an index into PAIR_RUNGS), `feel` (an integer, -100..100),
 * `ties` (pairCleanTies), `marks` (the last EDGE_MARKS_KEPT milestones) and `by: "player"` (set by hand; the sensor does not undo it).
 * Anything else is dropped. The names are kept as they are: renames and merges of people already rewrite them (`foldCharacter`).
 */
export function cleanEdge(e) {
  if (!isObj(e)) return null;
  const from = str(e.from);
  const to = str(e.to);
  if (!from || !to || from === to) return null;
  const out = { from, to, role: cut(str(e.role), 40), warmth: cut(str(e.warmth), 40) };
  const rung = pairRungIndex(e.rung);
  if (rung >= 0) out.rung = rung;
  const feel = num(e.feel);
  if (Number.isFinite(feel)) out.feel = Math.max(-EDGE_FEEL_MAX, Math.min(EDGE_FEEL_MAX, Math.round(feel)));
  if (Array.isArray(e.ties)) {
    // a model may write the types as words: "sibling" or { type: "sibling" }
    const ties = pairCleanTies(e.ties.map((t) => (typeof t === "string" ? { type: t.trim().toLowerCase() } : t)));
    if (ties.length) out.ties = ties;
  }
  const marks = arr(e.marks)
    .filter((m) => isObj(m) && EDGE_MARK_KINDS.includes(m.k) && typeof m.v === "string" && m.v.length > 0 && m.v.length <= 24 && Number.isFinite(num(m.turn)))
    .map((m) => ({ turn: Math.round(num(m.turn)), k: m.k, v: m.v, ...(m.up === true ? { up: true } : {}) }))
    .slice(-EDGE_MARKS_KEPT);
  if (marks.length) out.marks = marks;
  // the last event counted for the pair, so that the same one is not counted again on the next turn
  if (isObj(e.ev) && typeof e.ev.k === "string" && e.ev.k.length > 0 && e.ev.k.length <= 24 && Number.isFinite(num(e.ev.turn))) out.ev = { k: e.ev.k, turn: Math.round(num(e.ev.turn)) };
  if (e.origin === "card") out.origin = "card";
  if (e.origin === "card" && e.stated === true) out.stated = true;
  else if (e.origin === "card" && e.turned === true) out.turned = true;
  if (e.by === "player") out.by = "player";
  return out;
}

/**
 * The stored edge `prev` taking what the sensor said now (`next`, from `cleanEdge`): role and warmth are the sensor's newest words;
 * rung, feel, marks and by are the code's and stay. Ties come from the sensor only when it named some and the pair was not set by hand.
 * A pair that stands as a character card states it (`fromCard`, #706) keeps the card's role and ties: only its warmth follows the sensor.
 */
export function mergeEdge(prev, next) {
  const old = cleanEdge(prev) || {};
  // a pair the card states keeps the card's words and ties until the story turns it (stepPair takes the mark off); the warmth is of today
  const card = fromCard(old);
  const out = { ...old, from: next.from, to: next.to, role: card ? old.role : next.role, warmth: next.warmth };
  // the story turned the pair, but a brother who betrays is still a brother: the family ties of the card stay beside the story's own
  const kin = old.turned ? kinTies(old) : [];
  if (next.ties && old.by !== "player" && !card) out.ties = kin.length ? pairCleanTies([...kin, ...next.ties.filter((t) => !KIN_TIES.has(t.type))]) : next.ties;
  return out;
}

const KIN_TIES = new Set(["parent", "child", "sibling", "relative"]);
const kinTies = (e) => arr(e && e.ties).filter((t) => isObj(t) && KIN_TIES.has(t.type));

/** The story changed what a card said of this side: the mark of the card goes, or, when the card made them family, stays for that alone. In place. */
function turnCardPair(edge) {
  if (edge.origin !== "card" || edge.stated !== true) return;
  delete edge.stated;
  if (kinTies(edge).length) edge.turned = true;
  else delete edge.origin;
}

/**
 * Does this side still stand as a character card states it: `stated`, with a word or a tie of the card on it (a card may state only a
 * closeness). `origin: "card"` alone does not say it: before #706 the sensor's words were written over the card's and the mark stayed.
 */
const fromCard = (e) => isObj(e) && e.origin === "card" && e.stated === true && !!(str(e.role) || arr(e.ties).length);

/** Ties that no mirror carries: romantic ones and `other` belong to one side only. */
const oneSidedTie = (t) => !PAIR_TIE_TYPES[t.type].inverse;

/**
 * Writes the mirror of the two-sided ties of `edge` onto the opposite pair (a parent here is a child there), in place in `edges`.
 * The opposite pair keeps its own one-sided ties and is made when it is missing. A pair set by hand is left as it is.
 */
export function mirrorEdgeTies(edges, edge) {
  if (!Array.isArray(edges) || !edge || !edge.ties) return edges;
  const back = edges.findIndex((x) => isObj(x) && x.from === edge.to && x.to === edge.from);
  const cur = back >= 0 ? edges[back] : null;
  if (cur && cur.by === "player") return edges;
  const ties = pairMirrorOnto(cur && cur.ties, edge.ties);
  if (back >= 0) {
    const next = { ...cur };
    if (ties.length) next.ties = ties;
    else delete next.ties;
    edges[back] = next;
  } else if (ties.length) edges.push({ from: edge.to, to: edge.from, role: "", warmth: "", ties });
  return edges;
}

/**
 * Where the user's character went, or null when they are in the scene. The sensor's `userGone` decides ("" = back); without
 * it, the earlier value stays until the text puts them back: `userAt` places them in the scene, or they act toward someone who is
 * there in person (an event from the user to a character with no remote `contact`). A text message from afar is not a return.
 */
export function userGoneOf(out, prev, events, chars) {
  if (isObj(out) && typeof out.userGone === "string") {
    const t = str(out.userGone);
    return t ? cut(t, 120) : null;
  }
  const was = str(prev);
  if (!was) return null;
  if (isObj(out) && str(out.userAt)) return null;
  const face = arr(events).some((e) => isObj(e) && e.from === "user" && isObj(chars) && isObj(chars[e.to]) && !CONTACT_WORDS[chars[e.to].contact]);
  return face ? null : was;
}

export function applyEdges(ctx, B, out) {
  const edges = arr(B && B.edges).map((e) => ({ ...e }));
  for (const e of arr(out.edges)) {
    if (!isObj(e)) continue;
    const from = personName(ctx, e.from);
    const to = personName(ctx, e.to);
    if (!from || !to || from === to || isUser(from) || isUser(to)) continue;
    // the sensor says who, the words and (when the story states one) the ties; rung, feel and marks are never taken from it
    const edge = cleanEdge({ from, to, role: e.role, warmth: e.warmth, ties: e.ties });
    if (!edge) continue;
    const at = edges.findIndex((x) => x.from === from && x.to === to);
    const merged = at >= 0 ? mergeEdge(edges[at], edge) : edge;
    const reverse = edges.find((x) => x.from === to && x.to === from);
    const held = (x) => x?.by === "player" || fromCard(x);
    if (edge.ties && !held(merged) && held(reverse)) {
      // A sensor report cannot change a two-sided tie held by the player, or stated by a card, on the other side.
      const ties = pairMirrorOnto(merged.ties, reverse.ties);
      if (ties.length) merged.ties = ties;
      else delete merged.ties;
    }
    if (at >= 0) edges[at] = merged;
    else edges.push(merged);
    if (edge.ties && !held(merged) && !held(reverse)) mirrorEdgeTies(edges, merged);
  }
  return edges;
}

/** Apply a manual choice and mirror only shared ties. A reverse rung and its own ties belong to that direction. */
function applyPairChange(edges, change, turn) {
  const { from, to } = change;
  const at = edges.findIndex((e) => isObj(e) && e.from === from && e.to === to);
  const edge = cleanEdge(edges[at]) || { from, to, role: "", warmth: "" };
  const reverse = edges.findIndex((e) => isObj(e) && e.from === to && e.to === from);
  const other = cleanEdge(edges[reverse]);
  const rung = pairRungIndex(change.rung);
  if (rung >= 0 && edge.rung !== rung) {
    const mark = { turn, k: "rung", v: PAIR_RUNGS[rung], ...(rung > (edge.rung ?? -1) ? { up: true } : {}) };
    edge.marks = [...arr(edge.marks), mark].slice(-EDGE_MARKS_KEPT);
    edge.rung = rung;
  }
  const ties = pairCleanTies(change.ties);
  // other ties than the card's: the player overruled it, and "Use automatic" gives the pair to the story, not back to the card (#706)
  const overruled = JSON.stringify(ties) !== JSON.stringify(pairCleanTies(edge.ties));
  if (ties.length) edge.ties = ties;
  else delete edge.ties;
  if (overruled || change.auto) turnCardPair(edge);
  if (change.auto) delete edge.by;
  else edge.by = "player";
  if (at >= 0) edges[at] = edge;
  else edges.push(edge);

  const mirrored = pairMirrorOnto(other?.ties, ties);
  if (other) {
    if (mirrored.length) other.ties = mirrored;
    else delete other.ties;
    if (overruled || change.auto) turnCardPair(other);
    edges[reverse] = other;
  } else if (mirrored.length) {
    edges.push({ from: to, to: from, role: "", warmth: "", ties: mirrored });
  }
}

/** Edits are anchored to a message on the active line. Re-reading that message keeps them, and swiping it takes them off the line. */
function withPairChanges(edges, overlay, keys, start, end, turn) {
  const index = new Map(keys.slice(Math.max(0, start), end).map((key, i) => [key, i]));
  const edits = arr(overlay?.pairChanges)
    .filter((edit) => isObj(edit) && index.has(edit.src) && edit.from !== edit.to && !isUser(edit.from) && !isUser(edit.to))
    .sort((a, b) => index.get(a.src) - index.get(b.src));
  if (!edits.length) return arr(edges);
  const next = arr(edges).slice();
  for (const edit of edits) applyPairChange(next, edit, Number.isFinite(edit.turn) ? edit.turn : turn);
  return next;
}

// ---------- events between two characters who are not the user's (#574) ----------
// The sensor names an event of this list for a pair; code does the arithmetic (as with EVENT_ROWS for the user's character).
// `feel`: the change on the side that is acted on (the other side gets half of it unless the event is `mutual`);
// `min`: the rung the pair reaches with it at least; `cap`: the rung the pair is held under from then on until it mends.
// An event that is not in the list counts for nothing: a model that stretches the list gets no arithmetic out of it.
export const PAIR_EVENTS = {
  met: { feel: 2, min: 1, mutual: true },
  helped: { feel: 6 },
  confided: { feel: 8 },
  alliance: { feel: 8, mutual: true },
  flirt: { feel: 4 },
  kiss: { feel: 8, mutual: true },
  favour_asked: { feel: 2 },
  distance: { feel: -4, mutual: true },
  quarrel: { feel: -8, mutual: true },
  threat: { feel: -14 },
  betrayal: { feel: -25, cap: 2 },
  broke_up: { feel: -12, mutual: true },
  reconciled: { feel: 10, mutual: true },
};
// Ids of the user's Event vocabulary that a model puts in pairEvents (live replay of #576: all nine unknown ids it sent were these), read as
// the pair event of the same meaning. Only where the meaning is the same: a hug, a cheek kiss, an order or an unwanted touch have no pair
// event and still count for nothing, as a guess would move the pair the wrong way.
export const PAIR_EVENT_ALIASES = {
  introduced_self: "met",
  protected_her_standing: "helped",
  took_blame: "helped",
  shared_secret: "confided",
  shared_vulnerability: "confided",
  confessed_feelings: "confided",
  cold_shoulder: "distance",
  abandoned_her: "distance",
  insult: "quarrel",
  humiliated_her: "quarrel",
  attacked_her: "threat",
  betrayed_secret: "betrayal",
  broke_promise: "betrayal",
};
// PAIR_RUNG_FEEL (the feeling a rung needs) and PAIR_COLD_FEEL (the cap on a cold feeling) come with the generated pair vocabulary above:
// a card's starting pair (`pairStartState`) is held to the same numbers as an event (`stepPair`).
export { PAIR_RUNG_FEEL };
const PAIR_EVENTS_PER_TURN = 4;
// The events after which two people may no longer be what a card said of them (#706): from then on the sensor's words and ties for the
// pair count again. A quarrel, a threat or a favour changes how they feel, not what they are to each other.
const PAIR_TURNS = new Set(["alliance", "kiss", "betrayal", "broke_up", "reconciled"]);

/**
 * One side of a pair after an event: `feel` moves by `delta`, the rung rises by at most one step and never falls, except that a cold
 * feeling or a `cap` holds it down. Returns a new edge; a milestone is added to `marks` when the rung changed.
 */
export function stepPair(edge, name, delta, turn) {
  const def = PAIR_EVENTS[name];
  const was = Number.isInteger(edge.rung) ? edge.rung : 0;
  const feel = Math.max(-EDGE_FEEL_MAX, Math.min(EDGE_FEEL_MAX, (Number.isFinite(edge.feel) ? edge.feel : 0) + delta));
  let byFeel = 0;
  for (let i = 2; i < PAIR_RUNG_FEEL.length; i++) if (feel >= PAIR_RUNG_FEEL[i]) byFeel = i;
  let rung = Math.min(Math.max(was, byFeel, def.min || 0), was + 1);
  if (feel <= PAIR_COLD_FEEL) rung = Math.min(rung, 2);
  if (def.cap !== undefined) rung = Math.min(rung, def.cap);
  const next = { ...edge, feel, rung, ev: { k: name, turn } };
  if (PAIR_TURNS.has(name)) turnCardPair(next);
  if (rung !== was) next.marks = [...arr(edge.marks), { turn, k: "rung", v: PAIR_RUNGS[rung], ...(rung > was ? { up: true } : {}) }].slice(-EDGE_MARKS_KEPT);
  return next;
}

/**
 * The sensor's `pairEvents` ([{ from, to, event }]) turned into feeling and rung on the two edges of each pair. At most PAIR_EVENTS_PER_TURN
 * a report and one per pair; never the user's character; an id of the user's vocabulary is read through PAIR_EVENT_ALIASES; an event that is
 * in neither, a direction set by hand (`by: "player"`), and
 * the same event for the same pair on the turn after it was counted are left out. The edges are changed in place; missing ones are made.
 */
export function applyPairEvents(ctx, edges, out, turn) {
  if (!Array.isArray(edges)) return edges;
  const seen = new Set();
  let counted = 0;
  for (const e of arr(out && out.pairEvents)) {
    if (counted >= PAIR_EVENTS_PER_TURN) break;
    if (!isObj(e)) continue;
    const said = str(e.event).toLowerCase();
    const name = Object.prototype.hasOwnProperty.call(PAIR_EVENTS, said) ? said : Object.prototype.hasOwnProperty.call(PAIR_EVENT_ALIASES, said) ? PAIR_EVENT_ALIASES[said] : "";
    if (!name) continue;
    const from = personName(ctx, e.from);
    const to = personName(ctx, e.to);
    if (!from || !to || from === to || isUser(from) || isUser(to)) continue;
    const pair = [from, to].sort().join("\u0000");
    if (seen.has(pair)) continue;
    const at = (a, b) => edges.findIndex((x) => isObj(x) && x.from === a && x.to === b);
    const sides = [[from, to], [to, from]].map(([a, b]) => {
      const i = at(a, b);
      return { a, b, i, edge: i >= 0 ? edges[i] : { from: a, to: b, role: "", warmth: "" } };
    });
    if (sides.every((s) => s.edge.by === "player")) continue;
    if (sides.some((s) => s.edge.ev && s.edge.ev.k === name && turn - s.edge.ev.turn <= 1)) continue;
    seen.add(pair);
    counted++;
    const def = PAIR_EVENTS[name];
    // "from" acts on "to": `to` feels the whole change towards `from`, `from` half of it (all of it for a mutual event)
    const full = def.feel;
    const half = def.mutual ? full : Math.trunc(full / 2);
    const toward = [
      { s: sides[1], d: full },
      { s: sides[0], d: half },
    ];
    for (const { s, d } of toward) {
      if (s.edge.by === "player") continue;
      const next = stepPair(s.edge, name, d, turn);
      if (s.i >= 0) edges[s.i] = next;
      else edges.push(next);
    }
  }
  return edges;
}

// ---------- pairs a card states itself (#575) ----------
// A card's profile (`extensions.molfar_profile.relationships`: [{ name, relation, notes, rung?, feel?, ties? }], and the same on each
// `cast[]` member of a narrator card) says how its character is related to others. When both are on the Dashboard and the pair has no
// edge yet, the Dashboard starts the pair from it: the tie, the card's own word as the role, the closeness (`rung`) and feeling (`feel`)
// when the row states them, and `origin: "card"` (shown as "from the card"). Nothing the row does not say is guessed.
// The words, first match wins (so "ex-wife" is an ex, not a spouse). English, Ukrainian and Russian.
// lexicon:start
const RELATION_WORDS = [
  ["ex", /(^|[^\p{L}])(ex|former|колишн\p{L}*|бывш\p{L}*)($|[^\p{L}])/u],
  ["spouse", /(^|[^\p{L}])(wife|husband|spouse|married|дружин\p{L}*|подруж\p{L}*|муж|жен[аы]|супруг\p{L}*)($|[^\p{L}])/u],
  ["parent", /(^|[^\p{L}])(mother|father|mom|mum|dad|parents?|step-?mother|step-?father|мат[іи]р\p{L}*|мати|мама|батько|тато|батьки|мать|отец|папа|родител\p{L}*)($|[^\p{L}])/u],
  ["child", /(^|[^\p{L}])(son|daughter|child|step-?son|step-?daughter|син|дочка|донька|дитина|сын|дочь)($|[^\p{L}])/u],
  ["sibling", /(^|[^\p{L}])(sister|brother|sibling|twin|step-?sister|step-?brother|сестр\p{L}*|брат\p{L}*|близнюк\p{L}*|близнец\p{L}*)($|[^\p{L}])/u],
  ["relative", /(^|[^\p{L}])(cousin|uncle|aunt|niece|nephew|grand\p{L}*|relative|in-law|кузен\p{L}*|кузин\p{L}*|дядько|дядя|тітк\p{L}*|тетя|племінни\p{L}*|племянни\p{L}*|бабус\p{L}*|бабушк\p{L}*|дідус\p{L}*|дедушк\p{L}*|онук\p{L}*|внук\p{L}*|родич\p{L}*|родственни\p{L}*)($|[^\p{L}])/u],
  ["boss", /(^|[^\p{L}])(boss|employer|manager|supervisor|начальни\p{L}*|бос|роботодав\p{L}*|работодател\p{L}*)($|[^\p{L}])/u],
  ["subordinate", /(^|[^\p{L}])(employee|subordinate|assistant|intern|підлегл\p{L}*|працівни\p{L}*|помічни\p{L}*|подчинен\p{L}*|сотрудни\p{L}*)($|[^\p{L}])/u],
  ["colleague", /(^|[^\p{L}])(colleague|co-?worker|teammate|колег\p{L}*)($|[^\p{L}])/u],
  ["rival", /(^|[^\p{L}])(rival|enemy|nemesis|суперни\p{L}*|ворог\p{L}*|враг\p{L}*|соперни\p{L}*)($|[^\p{L}])/u],
  ["crush", /(^|[^\p{L}])(crush|закоханн\p{L}*|влюблённ\p{L}*)($|[^\p{L}])/u],
  ["partner", /(^|[^\p{L}])(partner|lover|коханц\p{L}*|коханк\p{L}*|любовни\p{L}*)($|[^\p{L}])/u],
  ["dating", /(^|[^\p{L}])(boyfriend|girlfriend|fianc\p{L}*|dating|коханий|кохана|хлопець|дівчина|парень|девушка|наречен\p{L}*)($|[^\p{L}])/u],
];
// lexicon:end

/** The tie a card's relation word stands for: a known kind, else `other` with the card's own words (40 characters), else null. */
export function tieOfRelation(text) {
  const s = str(text).toLowerCase();
  if (!s) return null;
  for (const [type, re] of RELATION_WORDS) if (re.test(s)) return { type };
  return pairCleanTies([{ type: "other", label: s }])[0] || null;
}

/** The Dashboard name of a person the Dashboard (or the registry) already knows; never makes a new person. Null for the user. */
function knownPerson(ctx, raw) {
  const s = str(raw);
  if (!s) return null;
  ensureRegistry(ctx);
  const r = shownId(ctx.reg, ctx.state, s) || (resolveName(ctx.reg, s, "person") || {}).id;
  if (!r) return null;
  const name = personName(ctx, s);
  return name && !isUser(name) ? name : null;
}

/**
 * What one card row states for its pair: ties (its own, else the one its relation word stands for), the starting closeness and feeling
 * (held to the engine's own numbers by `pairStartState`). Null when the row states nothing a pair could start from.
 * `derived` is the tie read from the words, so that an `other` tie made from them is not said twice (as a role as well).
 */
export function cardPairOf(r) {
  if (!isObj(r)) return null;
  const own = pairCleanTies(arr(r.ties).map((t) => (typeof t === "string" ? { type: t.trim().toLowerCase() } : t)));
  const derived = own.length ? null : tieOfRelation(r.relation);
  const ties = own.length ? own : derived ? [derived] : [];
  const start = pairStartState(r.rung, r.feel);
  if (!ties.length && start.rung === undefined && start.feel === undefined) return null;
  return { ties, start, derived, relation: str(r.relation) };
}

/** The names a cast member of a narrator card may be on the Dashboard under, most specific first (the full name, then the first name, then the nicknames). */
function castNames(m) {
  const id = isObj(m && m.identity) ? m.identity : {};
  const first = str(id.first);
  const names = [[first, str(id.family)].filter(Boolean).join(" "), [str(id.title), first, str(id.family)].filter(Boolean).join(" "), first, ...arr(id.nicknames).map(str)];
  return unique(names.filter(Boolean));
}

/** The edge one card row starts: its words, ties, and the closeness and feeling it states; `role` is the card's word unless a tie made from it already says it. */
function cardEdge(from, to, pair) {
  const edge = { from, to, role: pair.derived && pair.derived.type === "other" ? "" : cut(pair.relation, 40), warmth: "", origin: "card", stated: true };
  if (pair.ties.length) edge.ties = pair.ties;
  if (pair.start.rung !== undefined) edge.rung = pair.start.rung;
  if (pair.start.feel !== undefined) edge.feel = pair.start.feel;
  return edge;
}

/** The most pair rows of a card's Relations tab that are read (the tab keeps a card to this many). */
const RELATIONS_ROWS_MAX = 200;

/** A name as a set of words (case, punctuation and word order ignored), as the tab's `personKey`: "Yu Ji-eun" and "Ji-eun Yu" are one person. */
function personWords(s) {
  return String(s === undefined || s === null ? "" : s).normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
}

/**
 * Starts the pairs a card states, for the people on the Dashboard whose pair has no edge yet (#575, #612). Rows come from the card's Relations tab (`extensions.molfar_relations.pairs`, #615) first, then from the card's
 * profile `relationships` (the card's own character) and from each `cast[].relationships` (the other characters of a narrator card); a row is
 * one direction, from the character who owns it to the person it names. It writes the tie, the closeness and the feeling the row states,
 * `origin: "card"`. A two-sided tie is mirrored onto the other side; closeness and feeling are not (a grudge or a crush stays one-sided),
 * but when the other person's own row names this one, that row starts the other direction in the same moment, so each card says its own
 * side. A pair that has an edge in either direction is never touched, whoever started it, so a card edited later changes new pairs only.
 * It runs before the sensor's report of the turn is read, so the sensor's first word does not take the card's place (#706).
 * A person the registry does not know is never made. Edits `edges` in place.
 */
export function seedCardPairs(ctx, edges, chars) {
  if (!ctx || !ctx.fsx || !isObj(ctx.meta) || !Array.isArray(edges)) return edges;
  const rows = [];
  for (const id of memberIds(ctx.fsx, ctx.meta)) {
    const card = readCard(ctx.fsx, id);
    if (!isObj(card) || !str(card.name)) continue;
    const ext = isObj(card.extensions) ? card.extensions : {};
    // the card's own Relations tab (#615): static pairs, one row per direction, named as the tab names them. They come first, so a pair
    // the tab states wins over the same pair read from a Relationships row of the profile
    // people the owner removed from the tab's graph: no pair starts with them, whoever stated it (word order and punctuation do not matter)
    const hiddenWho = new Set((isObj(ext.molfar_relations) ? arr(ext.molfar_relations.hidden) : []).slice(0, 60).map(personWords).filter(Boolean));
    const isHidden = (n) => hiddenWho.size > 0 && hiddenWho.has(personWords(n));
    for (const r of isObj(ext.molfar_relations) ? arr(ext.molfar_relations.pairs).slice(0, RELATIONS_ROWS_MAX) : []) {
      if (!isObj(r)) continue;
      const from = knownPerson(ctx, r.from);
      const to = knownPerson(ctx, r.to);
      const pair = cardPairOf({ relation: r.role, rung: r.rung, feel: r.feel, ties: r.ties });
      if (from && to && from !== to && pair && ownKey(chars, from) && ownKey(chars, to) && ![r.from, r.to, from, to].some(isHidden)) rows.push({ from, to, pair });
    }
    const profile = ext.molfar_profile;
    if (!isObj(profile)) continue;
    const owners = [
      // on a narrator card the profile's own fields are its first character: the card's name ("University") is not a person, the identity is
      { names: [card.name, ...castNames(profile)], rows: profile.relationships },
      ...arr(profile.cast).filter(isObj).slice(0, 20).map((m) => ({ names: castNames(m), rows: m.relationships })),
    ];
    for (const owner of owners) {
      if (!Array.isArray(owner.rows) || !owner.rows.length) continue;
      const from = owner.names.map((n) => knownPerson(ctx, n)).find((n) => n && ownKey(chars, n));
      if (!from || isHidden(from)) continue;
      for (const r of owner.rows.slice(0, 20)) {
        const to = isObj(r) ? knownPerson(ctx, r.name) : null;
        const pair = cardPairOf(r);
        if (to && to !== from && pair && ownKey(chars, to) && !isHidden(to) && !isHidden(r.name)) rows.push({ from, to, pair });
      }
    }
  }
  const has = (a, b) => edges.some((e) => isObj(e) && ((e.from === a && e.to === b) || (e.from === b && e.to === a)));
  for (const { from, to, pair } of rows) {
    if (has(from, to)) continue;
    const edge = cardEdge(from, to, pair);
    edges.push(edge);
    mirrorEdgeTies(edges, edge);
    const other = rows.find((o) => o.from === to && o.to === from);
    const at = edges.findIndex((e) => isObj(e) && e.from === to && e.to === from);
    if (other && at < 0) edges.push(cardEdge(to, from, other.pair));
    else if (other) {
      // the mirrored tie started this side: the other card adds its own words, ties, closeness and feeling on top
      const own = cardEdge(to, from, other.pair);
      const mirrored = edges[at];
      edges[at] = { ...mirrored, ...(own.rung !== undefined ? { rung: own.rung } : {}), ...(own.feel !== undefined ? { feel: own.feel } : {}), role: mirrored.role || own.role, ties: pairCleanTies([...arr(mirrored.ties), ...arr(own.ties)]) };
      if (!edges[at].ties.length) delete edges[at].ties;
    }
    const back = edges.find((e) => isObj(e) && e.from === to && e.to === from);
    if (back) Object.assign(back, { origin: "card", stated: true });
  }
  return edges;
}

/**
 * The off-screen events (Meanwhile, #675) this chat's Dashboard has not counted yet: active, made while "Events change the world" was
 * on (`applies`), and following a message of `keys`. `seen` is the number of the last one counted; ids only grow, so one number is
 * enough. Read only. The same function stands in plugins/world and plugins/relations.
 */
export function offscreenEvents(fsx, chatId, seen, keys) {
  const cfg = readJson(fsx, "meanwhile/config.json", null);
  if (!isObj(cfg) || cfg.enabled !== true || cfg.effects === false) return [];
  const raw = readJson(fsx, "meanwhile/state/" + chatId + ".json", null);
  const line = new Set(keys);
  return arr(isObj(raw) ? raw.events : [])
    .filter((e) => isObj(e) && e.status !== "undone" && e.applies === true && /^m\d+$/.test(str(e.id)) && line.has(str(e.afterKey)))
    .map((e) => ({ ...e, n: Number(str(e.id).slice(1)) }))
    .filter((e) => e.n > (Number(seen) || 0))
    .sort((a, b) => a.n - b.n);
}

/** An off-screen change of a relation as the pair event it counts as, and how far it moves the feeling on both sides. */
const OFFSCREEN_PAIR = { closer: ["confided", 6], cooler: ["distance", -6], break: ["quarrel", -20] };

/** The Dashboard name of a registry person among `chars`, or "". */
const charOfId = (ctx, chars, id) => {
  const e = ctx.reg ? regGet(ctx.reg, id) : null;
  return e ? Object.keys(chars).find((n) => (entityOf(ctx, n) || {}).id === e.id) || "" : "";
};

/** The relations the off-screen events changed, on the edges in place: both people must be on the Dashboard; a side set by hand stays. */
export function applyOffscreenPairs(ctx, edges, list, chars, turn) {
  for (const ev of arr(list)) {
    for (const f of arr(ev.effects)) {
      if (!isObj(f) || f.type !== "relation" || !OFFSCREEN_PAIR[f.change]) continue;
      const a = charOfId(ctx, chars, str(f.a));
      const b = charOfId(ctx, chars, str(f.b));
      if (!a || !b || a === b) continue;
      const [name, delta] = OFFSCREEN_PAIR[f.change];
      for (const [from, to] of [[a, b], [b, a]]) {
        const i = edges.findIndex((x) => isObj(x) && x.from === from && x.to === to);
        const edge = i >= 0 ? edges[i] : { from, to, role: "", warmth: "" };
        if (edge.by === "player") continue;
        const next = stepPair(edge, name, delta, turn);
        // a break off screen turns the pair as one in the scene does: what the card said is over
        if (f.change === "break") turnCardPair(next);
        if (i >= 0) edges[i] = next;
        else edges.push(next);
      }
    }
  }
  return edges;
}

/** The steps of own plans the off-screen events carried, on `agenda` in place, each with a line in the log. */
export function applyOffscreenPlans(ctx, agenda, list, chars, turn) {
  for (const ev of arr(list)) {
    const p = ev.plan;
    if (!isObj(p) || (p.outcome !== "done" && p.outcome !== "snag")) continue;
    const name = charOfId(ctx, chars, str(p.who));
    const t = name ? arr(agenda[name]).find((x) => x.id === str(p.id) && x.status === "open") : null;
    if (!t) continue;
    const next = cut(limitWords(p.next, AGENDA_STEP_WORDS), 160);
    const done = p.outcome === "done";
    // a next step about the player is not theirs to plan off screen: after a done step the sensor finds one, after a snag the old one stays
    if (next && !agendaNamesUser(ctx, next)) t.step = next;
    else if (done) t.step = "";
    t.touched = turn;
    t.quiet = 0;
    delete t.checked;
    agendaLogLine(ctx, turn, name, t, "stepped", "off screen, " + (done ? "it worked out" : "it met trouble") + " (roll " + (num(p.got) || 0) + ")");
    if (done && t.horizon === "arc" && t.clock && t.clock.filled < t.clock.size) {
      t.clock.filled += 1;
      agendaLogLine(ctx, turn, name, t, "ticked", "off screen, a step was done");
    }
  }
  return agenda;
}

// ---------- agreements with a date, and a mood with its cause (#675) ----------
// "I will come tomorrow at eight": the sensor notices it (one more key in its call, only while Meanwhile and its switch are on), the
// snapshot keeps it, code rolls how it goes and compares the story clock with it, and the reply's insert says it when the time comes.
const AGREE_OPEN_MAX = 6;
const AGREE_NEW_MAX = 2;
const AGREE_KEPT = 8;
const AGREE_DAYS_MAX = 60;
const AGREE_WHAT_MAX = 120;
/** Minutes: told this early; the word of a cancelled one comes this long before; past this the moment is over (longer when no hour was said). */
const AGREE_LEAD = 10;
const AGREE_WORD = 60;
const AGREE_OVER = 180;
const AGREE_OVER_LOOSE = 480;
/** Of 100: up to 70 it is kept, up to 85 late, up to 94 called off, above that forgotten. */
export const AGREE_ROLLS = { kept: 70, late: 85, off: 94 };
export const agreementOutcome = (roll) => (roll <= AGREE_ROLLS.kept ? "kept" : roll <= AGREE_ROLLS.late ? "late" : roll <= AGREE_ROLLS.off ? "off" : "forgot");
/** How late a late one is, in minutes: 15 to 57, from the same roll. */
export const agreementLate = (roll) => (agreementOutcome(roll) === "late" ? 15 + (roll - AGREE_ROLLS.kept - 1) * 3 : 0);

/** Meanwhile's settings as far as the Dashboard needs them: is it on, and are agreements kept. */
export function agreementsOn(fsx) {
  const m = fsx ? readJson(fsx, "meanwhile/config.json", null) : null;
  return isObj(m) && m.enabled === true && m.agreements !== false;
}

/** What the sensor is told, after everything else in its prompt; "" while the switch is off. */
export function agreementRule(on) {
  if (!on) return "";
  return (
    "\n\nAgreements\nAdd one more key to the JSON, \"agreements\", only when the new messages show a named character settle on a day or an hour with somebody: to come, to meet, to call, to bring a thing, to go somewhere together. " +
    "Shape: { \"new\": [ { \"id\": null, \"who\": \"<Name>\", \"with\": \"user\", \"what\": \"come to the bakery\", \"place\": \"the bakery\", \"days\": 1, \"time\": \"20:00\" } ], \"over\": [\"a1\"] }.\n" +
    "- who: the character who is to do it, never the user's character. When the user's character is the one who will come, who is the character they will meet, and what is that character's side of it (\"wait for the user's character at the gate\"). with: \"user\" for the user's character, else a name.\n" +
    "- what: a few words that start with a verb, at most 12. place: where, or \"\" when it was not said.\n" +
    "- days: how many days after the day the new messages end on: 0 the same day, 1 tomorrow. time: the hour on a 24-hour clock (\"in two hours\" is the clock's time plus two hours, noon is 12:00, midnight is 00:00 of the next day); when only a part of the day was said, that part (dawn, morning, late morning, day, evening, night); \"\" when neither was said.\n" +
    "- Both sides agreed to it in the text. A wish, an offer nobody answered, an order, \"soon\" or \"some day\", a habit (\"every morning\") and what is happening right now are not agreements.\n" +
    "- An agreement listed in the Previous state is not new. When its time or place changes, write it again with its id. over: the ids of listed ones the new messages show done or called off.\n" +
    "Most turns have none: leave \"agreements\" out then."
  );
}

// ---------- news from off screen (plugins/meanwhile, the queue) ----------

/**
 * The piece of news Meanwhile asked the newest reply of `line` to bring: { ref, text }, or null. An offer is tied to the reply before the
 * one it was made to (`for`, "start" at the chat's start); plugins/meanwhile `replyBefore` says the same.
 */
export function newsOffered(fsx, chatId, line) {
  const cfg = fsx ? readJson(fsx, "meanwhile/config.json", null) : null;
  if (!isObj(cfg) || cfg.enabled !== true) return null;
  const raw = readJson(fsx, "meanwhile/state/" + chatId + ".json", null);
  const offers = arr(isObj(raw) ? raw.offers : []).filter((o) => isObj(o) && str(o.ref) && str(o.text));
  if (!offers.length) return null;
  const isReply = (m) => m.role !== "user" && m.role !== "system" && !m.picture && !!str(m.text);
  let i = line.length - 1;
  while (i >= 0 && !isReply(line[i].msg)) i--;
  if (i < 0) return null;
  let after = "start";
  for (let j = i - 1; j >= 0 && j >= i - 120; j--) if (isReply(line[j].msg)) {
    after = line[j].key;
    break;
  }
  const o = offers.find((x) => x.for === after && (!x.only || x.only === line[i].key));
  return o ? { ref: str(o.ref), text: cut(str(o.text), 300) } : null;
}

/** What the sensor is asked about it, after everything else in its prompt; "" when the reply was asked to bring nothing. */
export function newsRule(news, user) {
  if (!news) return "";
  return (
    "\n\nNews\nThis happened away from the scene: \"" + news.text + "\"\n" +
    "Add one more key to the JSON, \"news\": \"told\" when the new messages let " + (user || "the user's character") + " learn of it (somebody says it or passes it on, a message or a call brings it, or they see what came of it), also when only a part of it or a changed version came out; \"no\" when nothing in the new messages is about it."
  );
}
/** The sensor's answer as the snapshot keeps it, or null. */
export const newsTold = (news, v) => (news && ["told", "no"].includes(str(v).toLowerCase()) ? { ref: news.ref, told: str(v).toLowerCase() === "told" } : null);

/** Minutes of the story clock from the start of day 1, or null when it shows no hour. */
const clockTotal = (c) => (isObj(c) && /^\d{1,2}:\d{2}$/.test(str(c.time)) ? ((Number(c.day) || 1) - 1) * 1440 + minutesOfClock(c) : null);
const agreementDue = (a) => (a.day - 1) * 1440 + minutesOfClock(a);

/** A stored agreement as it may stay (a snapshot is read back from a file), or null. */
export function cleanAgreement(a) {
  if (!isObj(a) || !/^a\d+$/.test(str(a.id)) || !safeKey(str(a.who)) || !str(a.what)) return null;
  const day = num(a.day);
  const roll = num(a.roll);
  if (!Number.isFinite(day) || day < 1 || !/^\d{2}:\d{2}$/.test(str(a.time)) || !Number.isFinite(roll)) return null;
  const status = ["kept", "late", "off", "forgot", "done"].includes(a.status) ? a.status : "open";
  return {
    id: str(a.id), who: str(a.who), with: str(a.with) || "user", what: cut(str(a.what), AGREE_WHAT_MAX), place: cut(str(a.place), 80),
    day: Math.round(day), time: str(a.time), ...(a.approx === true ? { approx: true } : {}), roll: clamp(Math.round(roll), 1, 100),
    made: Number.isFinite(num(a.made)) ? Math.round(num(a.made)) : 0, born: Number.isFinite(num(a.born)) ? Math.round(num(a.born)) : 0, status,
    ...(num(a.told) > 0 ? { told: Math.round(num(a.told)) } : {}),
    ...(a.passed === true ? { passed: true } : {}),
    ...(status !== "open" && Number.isFinite(num(a.closedAt)) ? { closedAt: Math.round(num(a.closedAt)) } : {}),
  };
}

/** Which open agreements the player called off by hand: they are neither told nor counted. */
const agreementsOff = (overlay) => new Set(arr(overlay && overlay.agreementsOff).map(str));

/**
 * Where an agreement stands on this clock: "wait" (not yet), "now" (kept, it is that time), "overdue" (late, not here yet), "arrives" (late,
 * now), "off" (word comes that it is off), "forgot", or "passed" (the story jumped over the time).
 */
export function agreementPhase(a, clock) {
  const now = clockTotal(clock);
  if (now === null) return "wait";
  const due = agreementDue(a);
  const outcome = agreementOutcome(a.roll);
  if (now > due + agreementLate(a.roll) + (a.approx ? AGREE_OVER_LOOSE : AGREE_OVER)) return "passed";
  // word comes an hour before; for one made at short notice, halfway to it
  if (outcome === "off") return now >= Math.max(due - AGREE_WORD, a.made ? a.made + (due - a.made) / 2 : 0) ? "off" : "wait";
  if (outcome === "forgot") return now >= due + 15 ? "forgot" : "wait";
  if (now < due - AGREE_LEAD) return "wait";
  if (outcome === "late") return now >= due + agreementLate(a.roll) ? "arrives" : "overdue";
  return "now";
}

/** A roll of 1 to 100 from a text: a re-read of the same message rolls the same, another swipe does not. */
const rollOf = (text) => (parseInt(textSig([{ text }]), 16) % 100) + 1;

/** When a reported agreement falls: { day, time, approx }, or null when it states neither a day nor an hour, or that time is now or behind. */
export function agreementTime(raw, clock) {
  const day0 = Number(clock && clock.day) || 1;
  const now = clockTotal(clock);
  const d = num(raw.days);
  const days = Number.isFinite(d) ? Math.round(d) : null;
  if (days !== null && (days < 0 || days > AGREE_DAYS_MAX)) return null;
  const said = str(raw.time).toLowerCase();
  const hm = /^(\d{1,2}):(\d{2})$/.exec(said);
  const exact = !!hm && Number(hm[1]) < 24 && Number(hm[2]) < 60;
  const band = BAND_WORDS.includes(said) ? said : "";
  if (!exact && !band && !days) return null;
  let at = exact ? Number(hm[1]) * 60 + Number(hm[2]) : BAND_ANCHOR[band || "day"];
  let day = day0 + (days || 0);
  if (now !== null && (day - 1) * 1440 + at <= now) {
    const behind = now - ((day - 1) * 1440 + at);
    // "this evening", said in the evening: later in it
    if (band && bandOfHour(Math.floor((now % 1440) / 60)) === band) {
      const later = now + 60;
      day = Math.floor(later / 1440) + 1;
      at = later % 1440;
    } else if (behind < 60 || band) return null; // it is happening now
    else day += 1; // "at eight", said at nine: the next one
  }
  return { day, time: hhmm(at), ...(exact ? {} : { approx: true }) };
}

/**
 * The agreements of the new snapshot: the base snapshot's, with what the last reply was told counted, the sensor's report and the guards.
 * `shown` is the clock the reply was written against (the base's, moved by the player's own words): what its insert said is worked out
 * again from it, so nothing has to be written while a reply is made.
 */
export function applyAgreements(ctx, out, present, clock, turn, shown) {
  const { state } = ctx;
  const B = ctx.base && ctx.base.snap;
  const list = arr(B && B.agreements).map(cleanAgreement).filter(Boolean);
  if (!ctx.agreementsOn) return list;
  const hand = agreementsOff(ctx.overlay);
  const open = () => list.filter((a) => a.status === "open" && !hand.has(a.id));
  const close = (a, status) => {
    a.status = status;
    a.closedAt = turn;
  };
  for (const a of open()) {
    const phase = agreementPhase(a, shown);
    if (phase === "wait" || phase === "overdue") continue;
    a.told = (a.told || 0) + 1;
    if (phase === "passed") a.passed = true;
    // one who was to come and is not in the scene yet is told once more
    if (phase === "passed" || phase === "off" || phase === "forgot" || a.told >= 2 || present.includes(a.who)) close(a, agreementOutcome(a.roll));
  }
  const rep = isObj(out && out.agreements) ? out.agreements : {};
  const over = new Set(arr(rep.over).map(str));
  for (const a of open()) if (over.has(a.id) && a.told) close(a, agreementOutcome(a.roll));
  for (const raw of arr(rep.new).filter(isObj).slice(0, AGREE_NEW_MAX)) {
    const who = sideOf(raw.who, userAll(ctx), [], ctx);
    if (!who || who === "user" || !safeKey(who) || !ctx.isKnown(who)) continue;
    const side = sideOf(raw.with, userAll(ctx), [], ctx) || "user";
    const what = cut(limitWords(str(raw.what).replace(/^to\s+/i, "").replace(/[.!?]+$/, ""), 16), AGREE_WHAT_MAX);
    const when = agreementTime(raw, clock);
    if (!what || !when) continue;
    const place = cut(str(raw.place), 80);
    const told = open().find((x) => x.id === str(raw.id)) || open().find((x) => x.who === who && (Math.abs(agreementDue(x) - agreementDue(when)) <= 90 || agendaOverlap(x.what, what) > 0.5));
    const made = clockTotal(clock) ?? 0;
    if (told) {
      // told again: only a changed time or place is news
      if (agreementDue(told) !== agreementDue(when) && !(when.approx && told.day === when.day)) {
        delete told.approx;
        delete told.told;
        Object.assign(told, when, { made });
      }
      if (place) told.place = place;
      // a moved one is often called over as well (seen with GLM 5.3 and Gemma 4): the new date wins
      over.delete(told.id);
      continue;
    }
    if (open().length >= AGREE_OPEN_MAX) continue;
    state.counters.agreement = (Number(state.counters.agreement) || 0) + 1;
    list.push({ id: "a" + state.counters.agreement, who, with: side === who ? "user" : side, what, place, ...when, roll: rollOf(ctx.K + "|" + who + "|" + when.day + "|" + when.time), made, born: turn, status: "open" });
  }
  for (const a of open()) if (over.has(a.id)) close(a, "done");
  const live = open();
  const past = list.filter((a) => !live.includes(a)).sort((a, b) => (num(b.closedAt) || turn) - (num(a.closedAt) || turn));
  return [...live, ...past.slice(0, AGREE_KEPT)];
}

/** Previous state lines for the sensor: the open agreements with their ids. */
export function agreementLines(ctx, B) {
  if (!ctx.agreementsOn || !B) return [];
  const hand = agreementsOff(ctx.overlay);
  const open = arr(B.agreements).map(cleanAgreement).filter((a) => a && a.status === "open" && !hand.has(a.id));
  if (!open.length) return [];
  return ["Agreements: " + open.map((a) => a.id + " " + a.who + " with " + (a.with === "user" ? ctx.userName : a.with) + ": " + a.what + (a.place ? " (" + a.place + ")" : "") + ", day " + a.day + ", " + (a.approx ? bandOfHour(Number(a.time.split(":")[0])) : a.time)).join("; ") + "."];
}

/** The mood an off-screen event left an absent person in, on `chars` in place, with what caused it (a secret event only says that there is something). */
export function applyOffscreenMoods(ctx, chars, list, present, clock) {
  for (const ev of arr(list)) {
    for (const f of arr(ev.effects)) {
      if (!isObj(f) || f.type !== "mood" || !str(f.mood)) continue;
      const name = charOfId(ctx, chars, str(f.who));
      if (!name || present.includes(name)) continue;
      chars[name].mood = cut(str(f.mood), 80);
      chars[name].moodFrom = { ...(ev.visibility === "secret" ? { secret: true } : { what: cut(str(ev.what), 200) }), day: Number(clock && clock.day) || 1 };
    }
  }
  return chars;
}

/** The most tokens the agreements part takes in the reply prompt (insertCeiling and the engine plugin's table say the same). */
export const AGREEMENT_BLOCK_TOKENS = 200;
const AGREE_SHOWN = 2;
const MOOD_DAYS = 3;

/**
 * What the reply is told when the story clock reaches an agreement, and how a person who may walk in now feels and why. Facts for the scene,
 * not orders: who keeps it was rolled when it was made. `moods` is off where one speaker must not know another's feelings (a group). "" when there is nothing.
 */
export function agreementsBlock(snap, clock, user, { userText = "", overlay = null, moods = true, on = true } = {}) {
  const hand = agreementsOff(overlay);
  const here = arr(snap && snap.present);
  const due = !on ? [] : arr(snap && snap.agreements).map(cleanAgreement).filter((a) => a && a.status === "open" && !hand.has(a.id))
    .map((a) => ({ a, phase: agreementPhase(a, clock) })).filter((x) => x.phase !== "wait")
    .sort((x, y) => agreementDue(x.a) - agreementDue(y.a)).slice(0, AGREE_SHOWN);
  const day = Number(clock && clock.day) || 1;
  const lines = due.map(({ a, phase }) => {
    const other = a.with === "user" ? user : a.with;
    const when = (a.day === day ? "today" : a.day === day - 1 ? "yesterday" : a.day === day + 1 ? "tomorrow" : "on day " + a.day) + (a.approx ? "" : " at " + a.time);
    const head = a.who + " agreed with " + other + ": " + a.what + (a.place ? " (" + a.place + ")" : "") + ", " + when + ". ";
    // the words of two places may differ for one place, so only a match is said as sure
    const same = !a.place || (str(clock && clock.place) && samePlace(clock.place, a.place));
    const does = same ? a.who + (a.place ? " comes and does it in this reply" : " does it in this reply, the way the scene allows") : a.who + " is at " + a.place + " for it: if the scene is there, they come in during this reply; if not, they wait there";
    if (phase === "now") return head + (here.includes(a.who) ? "It is that time now, and " + a.who + " remembers." : "It is that time now, and " + a.who + " keeps it: " + does + ".");
    if (phase === "overdue") return head + "It is past that time and " + a.who + " is late: not there yet, and no word.";
    if (phase === "arrives") return head + a.who + " is " + agreementLate(a.roll) + " minutes late, and keeps it now: " + does + ".";
    if (phase === "off") return head + a.who + " cannot do it, and word of that reaches " + other + " now, with a plain reason.";
    if (phase === "forgot") return head + "The time has come and gone, and " + a.who + " forgot: " + a.who + " is not here, does not come and sends no word.";
    const how = { kept: a.who + " kept it", late: a.who + " kept it, but came late", off: a.who + " had sent word that it was off", forgot: a.who + " forgot about it" }[agreementOutcome(a.roll)];
    return head + "The story has moved past that time: " + how + ". Both remember it when it comes up.";
  });
  const coming = due.filter((x) => x.phase === "now" || x.phase === "arrives").map((x) => x.a.who);
  const chars = isObj(snap && snap.chars) ? snap.chars : {};
  const felt = !moods ? [] : Object.keys(chars)
    .filter((n) => !here.includes(n) && isObj(chars[n]) && isObj(chars[n].moodFrom) && str(chars[n].mood) && day - (num(chars[n].moodFrom.day) || day) <= MOOD_DAYS && (coming.includes(n) || (userText && mentions(userText, n))))
    .slice(0, AGREE_SHOWN)
    .map((n) => n + " is not in the scene; if they come in or are reached now, their mood is: " + chars[n].mood + ". " + (str(chars[n].moodFrom.what) ? "What caused it: " + chars[n].moodFrom.what : "They keep to themselves what caused it."));
  const all = [...lines, ...felt];
  if (!all.length) return "";
  const text = (l) => "[The story clock and life off screen. Let it happen in the scene in your own words, never as a report:\n- " + l.join("\n- ") + "]";
  while (all.length > 1 && estimateTokens(text(all)) > AGREEMENT_BLOCK_TOKENS) all.pop();
  const made = text(all);
  return estimateTokens(made) > AGREEMENT_BLOCK_TOKENS ? made.slice(0, AGREEMENT_BLOCK_TOKENS * 3) + "...]" : made;
}

/** The agreements as the Dashboard shows them: open ones by date, without the roll (it would tell the end), then past ones with it. */
export function agreementsView(snap, overlay, cal, hidden = []) {
  const hand = agreementsOff(overlay);
  const day = Number(snap && snap.clock && snap.clock.day) || 1;
  const list = arr(snap && snap.agreements).map(cleanAgreement).filter((a) => a && !hidden.includes(a.who));
  const view = ({ roll, made: _made, told: _told, ...a }) => {
    const status = a.status === "open" && hand.has(a.id) ? "hand" : a.status;
    return {
      ...clockWithDate(a, cal), status, inDays: a.day - day,
      ...(["kept", "late", "off", "forgot"].includes(status) ? { roll, ...(status === "late" ? { lateBy: agreementLate(roll) } : {}) } : {}),
    };
  };
  const all = list.map(view);
  return [...all.filter((a) => a.status === "open").sort((a, b) => agreementDue(a) - agreementDue(b)), ...all.filter((a) => a.status !== "open").sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0))];
}

/** POST /dashboard/agreement { chatId, id, op: "drop" | "restore" }: the player calls an agreement off by hand, or takes that back. */
function agreementRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  const id = str(b.id);
  if (!CHAT_ID.test(chatId)) return ok({ ok: false, error: "chatId required" }, 400);
  if (!readChat(fsx, chatId)) return ok({ ok: false, error: "no such chat" }, 404);
  if (!["drop", "restore"].includes(str(b.op))) return ok({ ok: false, error: "unknown op" }, 400);
  const { state } = loadStateFor(fsx, chatId);
  const known = [...Object.values(state.snapshots), (activeInherit(state) || {}).snap].some((s) => arr(isObj(s) ? s.agreements : null).some((a) => isObj(a) && a.id === id));
  if (!known) return ok({ ok: false, error: "no such agreement" }, 404);
  const overlay = loadOverlay(fsx, chatId);
  const rest = arr(overlay.agreementsOff).map(str).filter((x) => x !== id);
  overlay.agreementsOff = str(b.op) === "drop" ? [...rest, id].slice(-60) : rest;
  saveOverlay(fsx, chatId, overlay);
  return ok({ ok: true });
}

// ---------- a character's own agenda (#573) ----------
// What a character wants for themselves, apart from the player: up to AGENDA_OPEN_MAX open plans, each with a horizon, a next step and a
// finish line. Kept by the sensor in the same call, behind a switch (config `agenda.on`, off by default); the guards live here, in code.
// `snapshot.agenda[<name>]` = [plan], open ones first then the last AGENDA_HISTORY_KEPT closed ones; the log is `state.agendaLog`.
const AGENDA_HORIZONS = ["today", "week", "arc"];
const AGENDA_OPEN_MAX = 3;
const AGENDA_HISTORY_KEPT = 10;
const AGENDA_LOG_KEPT = 60;
const AGENDA_TEXT_MAX = 140;
const AGENDA_STEP_WORDS = 20;
const AGENDA_CLOCK_SIZES = [4, 6, 8];
const AGENDA_PER_REPORT = 6;
const AGENDA_SEED_MAX = 2;
/** For this many turns after a plan ends, the sensor cannot open it again in the same words (the player still can, by hand). */
const AGENDA_REOPEN_TURNS = 10;

export const agendaOnOf = (cfg) => !!(cfg && isObj(cfg.agenda) && cfg.agenda.on === true);
/** "focus" (the speaker, or up to FULL_FOCUS people the turn is about) or "present" (everyone in the scene). */
export const agendaScopeOf = (cfg) => (cfg && isObj(cfg.agenda) && cfg.agenda.scope === "present" ? "present" : "focus");
export const agendaTodayOf = (cfg) => {
  const n = num(cfg && cfg.agenda && cfg.agenda.todayTurns);
  return Number.isFinite(n) ? clamp(Math.round(n), 2, 50) : DEFAULT_CONFIG.agenda.todayTurns;
};
export const agendaWeekOf = (cfg) => {
  const n = num(cfg && cfg.agenda && cfg.agenda.weekTurns);
  return Number.isFinite(n) ? clamp(Math.round(n), 5, 200) : DEFAULT_CONFIG.agenda.weekTurns;
};
/** "ask" (the Own plans box asks the player) or "drop" (a stuck plan ends by itself). */
export const agendaStuckOf = (cfg) => (cfg && isObj(cfg.agenda) && cfg.agenda.stuck === "drop" ? "drop" : "ask");

/**
 * The Plan check (like the Thread check of quests): every `threadCheckEvery` turns, the open plans of the people who count that are that
 * many turns old or more, counted from the plan's birth. A new step does not make a plan younger: a character who presses the same want
 * every turn moves the step every turn, and only its age shows the want has stalled. A plan the player set by hand is theirs and is not asked.
 */
export function plansInCheck(ctx) {
  if (!agendaOnOf(ctx && ctx.cfg)) return [];
  const every = threadCheckOf(ctx.cfg);
  if (!every) return [];
  const B = ctx.base && ctx.base.snap;
  if (!B || !isObj(B.agenda)) return [];
  const next = (B.turn || 0) + 1;
  if (next % every !== 0) return [];
  const out = [];
  for (const name of agendaWho(ctx, arr(B.present))) {
    for (const t of arr(B.agenda[name])) {
      if (!isObj(t) || t.status !== "open" || t.by === "player") continue;
      const age = next - (Number.isFinite(num(t.born)) ? num(t.born) : next);
      if (age >= every) out.push({ name, t, age });
    }
  }
  return out;
}

/** The Plan check block of the sensor prompt, or null. commitUpdate works out the same list again (`ctx.planChecked`): only asked plans count. */
function planCheckText(ctx) {
  const old = plansInCheck(ctx);
  if (!old.length) return null;
  return (
    "Plan check\nOwn plans open for " + threadCheckOf(ctx.cfg) + " turns or more: " + old.map(({ name, t, age }) => name + " " + t.id + " \"" + t.text + "\" (" + age + " turns)").join("; ") + ".\n" +
    "Has the story finished each one, made it impossible, or did the character give it up? Put those in that person's agenda done or dropped. " +
    "A want the user's character already answered, refused or turned aside is dropped. Leave a plan out only when it is still live."
  );
}

/**
 * What the sensor is told about the plans, after the output shape (in code, like USER_GONE_RULE, so no past default of the prompt is needed).
 * Empty while the switch is off.
 */
export function agendaRule(cfg) {
  if (!agendaOnOf(cfg)) return "";
  const who = agendaScopeOf(cfg) === "present" ? "every character who is present" : "the speaker, or the (at most three) characters the new messages are mostly about";
  return (
    "\n\nOwn plans\nAdd one more key to the JSON: \"agenda\", for " + who + ". A plan is what the character wants for themselves, not what the story wants from them. " +
    "Shape: { \"<Name>\": { \"open\": [ { \"id\": \"g1 or null\", \"text\": \"the want\", \"doneWhen\": \"what finishes it\", \"horizon\": \"today|week|arc\", " +
    "\"step\": \"the very next step, where and when, at most 20 words\", \"involvesUser\": false, \"clock\": 4 } ], \"done\": [\"g1\"], \"dropped\": [\"g1\"], \"tick\": [\"g1\"] } }.\n" +
    "- open: with an id it updates a listed plan; its step moves on only when the step was done or can no longer happen, and stays as it was when nothing happened. " +
    "With id null it opens a new plan, only when the text shows a want that fits none of the listed ones. A character has at most three plans. clock (4, 6 or 8) is for a long-term plan only.\n" +
    "- done: only when the text finishes the plan. dropped: the character gives it up or it can no longer happen. tick: only a long-term plan listed with a clock (clock 1/4) moved closer; a plan without a clock never ticks, change its step instead.\n" +
    "- A plan names the user's character, and has involvesUser true, only when it really is about them (at most one such plan); every other plan and step is about the character's own life. " +
    "A step is never \"find the user's character\" without a reason of the character's own.\n" +
    "Most turns change nothing: leave \"agenda\" out then."
  );
}

const agendaWordSet = (s) =>
  new Set(
    String(s || "")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3 && !WORD_STOP.has(w)),
  );
/** How much of the shorter text's words the other one shares (0..1): a plan told again in other words is the same plan. */
export function agendaOverlap(a, b) {
  const x = agendaWordSet(a);
  const y = agendaWordSet(b);
  if (!x.size || !y.size) return 0;
  let same = 0;
  for (const w of x) if (y.has(w)) same++;
  return same / Math.min(x.size, y.size);
}

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Does the text name the user's character (any name they were called in the chat), or say "user"? */
export function agendaNamesUser(ctx, text) {
  const t = String(text || "");
  if (!t) return false;
  const names = unique([str(ctx && ctx.userName), ...arr(ctx && ctx.userNames).map(str), "user"]).filter((n) => n.length >= 2);
  return names.some((n) => new RegExp("(^|[^\\p{L}\\p{N}])" + escapeRe(n) + "($|[^\\p{L}\\p{N}])", "iu").test(t));
}

const limitWords = (s, n) => str(s).replace(/\s+/g, " ").split(" ").slice(0, n).join(" ");

/** One sensor entry as a plan's fields, or null when it has no text. */
function cleanAgendaEntry(e) {
  if (!isObj(e)) return null;
  const text = cut(str(e.text).replace(/\s+/g, " "), AGENDA_TEXT_MAX);
  if (!text) return null;
  const id = str(e.id);
  const clock = num(e.clock);
  return {
    id: /^[gp]\d+$/.test(id) ? id : "",
    text,
    doneWhen: cut(str(e.doneWhen).replace(/\s+/g, " "), 100),
    horizon: AGENDA_HORIZONS.includes(e.horizon) ? e.horizon : "",
    step: cut(limitWords(e.step, AGENDA_STEP_WORDS), 160),
    involvesUser: e.involvesUser === true,
    clock: AGENDA_CLOCK_SIZES.includes(clock) ? clock : 0,
  };
}

/** The story day of the saved snapshot made at `turn`, or 0 when none is kept (snapshots are capped) or it has no clock. */
export function dayAtTurn(state, turn) {
  if (!Number.isFinite(num(turn))) return 0;
  for (const snap of Object.values(isObj(state && state.snapshots) ? state.snapshots : {})) {
    if (isObj(snap) && snap.turn === turn && isObj(snap.clock) && Number.isFinite(num(snap.clock.day)) && num(snap.clock.day) >= 1) return Math.round(num(snap.clock.day));
  }
  return 0;
}

/** A stored plan as it may stay (a snapshot is read back from a file). */
export function cleanAgendaPlan(t) {
  if (!isObj(t) || !/^[gp]\d+$/.test(str(t.id)) || !str(t.text)) return null;
  const status = t.status === "done" || t.status === "dropped" ? t.status : "open";
  const out = {
    id: str(t.id),
    text: cut(str(t.text), AGENDA_TEXT_MAX),
    doneWhen: cut(str(t.doneWhen), 100),
    horizon: AGENDA_HORIZONS.includes(t.horizon) ? t.horizon : "week",
    step: cut(str(t.step), 160),
    involvesUser: t.involvesUser === true,
    origin: t.origin === "card" || t.origin === "player" ? t.origin : "story",
    ...(t.by === "player" ? { by: "player" } : {}),
    born: Number.isFinite(num(t.born)) ? Math.round(num(t.born)) : 0,
    touched: Number.isFinite(num(t.touched)) ? Math.round(num(t.touched)) : 0,
    quiet: Number.isFinite(num(t.quiet)) ? Math.max(0, Math.round(num(t.quiet))) : 0,
    status,
  };
  // the story day the plan was born on (a "today" plan becomes "week" on a later day), the Plan checks it lived through with the same words,
  // the turn it was found stuck (the Own plans box asks), and the turn the player chose to keep it
  if (Number.isFinite(num(t.bornDay)) && num(t.bornDay) >= 1) out.bornDay = Math.round(num(t.bornDay));
  if (Number.isFinite(num(t.checked)) && num(t.checked) > 0) out.checked = Math.round(num(t.checked));
  if (status === "open" && Number.isFinite(num(t.stuck))) out.stuck = Math.round(num(t.stuck));
  if (Number.isFinite(num(t.keptAt))) out.keptAt = Math.round(num(t.keptAt));
  if (isObj(t.clock) && AGENDA_CLOCK_SIZES.includes(num(t.clock.size)) && out.horizon === "arc") {
    out.clock = { size: num(t.clock.size), filled: clamp(Math.round(num(t.clock.filled)) || 0, 0, num(t.clock.size)) };
  }
  if (status !== "open" && Number.isFinite(num(t.closedAt))) out.closedAt = Math.round(num(t.closedAt));
  return out;
}

/** The people the plans are asked for and shown for: everyone in `present`, or the speaker / up to FULL_FOCUS people the turn is about. */
export function agendaWho(ctx, present) {
  const here = arr(present).filter((n) => typeof n === "string" && n && !isUserNameIn(ctx, n));
  if (agendaScopeOf(ctx && ctx.cfg) === "present") return here;
  const cards = arr(ctx && ctx.characters);
  if (!(ctx && ctx.meta && ctx.meta.groupId) && cards.length === 1 && here.includes(cards[0])) return [cards[0]];
  return byAttention(here, arr(ctx && ctx.line).map((l) => (isObj(l) && isObj(l.msg) ? l.msg : l))).slice(0, FULL_FOCUS);
}
const isUserNameIn = (ctx, n) => arr(ctx && ctx.userNames).map((x) => str(x).toLowerCase()).includes(String(n).toLowerCase()) || String(n).toLowerCase() === str(ctx && ctx.userName).toLowerCase();

/** The open plans of one person, as a list the sensor reads. */
const planLine = (t) => t.id + " (" + t.horizon + (t.involvesUser ? ", about the user's character" : "") + ") " + t.text + (t.doneWhen ? "; done when: " + t.doneWhen : "") + "; next step: " + (t.step || "none yet") + (t.clock ? "; clock " + t.clock.filled + "/" + t.clock.size : "");
/** Previous state lines for the sensor: the open plans of each person who counts, or "none yet". */
export function agendaPreviousLines(ctx, B) {
  if (!agendaOnOf(ctx.cfg) || !B) return [];
  const agenda = isObj(B.agenda) ? B.agenda : {};
  return agendaWho(ctx, arr(B.present)).map((name) => {
    const open = arr(agenda[name]).filter((t) => isObj(t) && t.status === "open");
    return "Own plans of " + name + ": " + (open.length ? open.map(planLine).join(" | ") : "none yet") + ".";
  });
}

/** One line for the log, newest last; the Dashboard settings show the newest first. */
function agendaLogLine(ctx, turn, name, t, what, why) {
  const line = { turn, src: ctx.K, who: name, what, why: cut(why, 80), ...(t ? { id: t.id, text: cut(t.text, 80) } : {}) };
  ctx.state.agendaLog = [...arr(ctx.state.agendaLog), line].slice(-AGENDA_LOG_KEPT);
}

/** The first sentence of a card's goal, cut: what a seeded plan says. */
const goalText = (s) => cut(str(s).replace(/\s+/g, " ").split(/(?<=[.!?])\s/)[0], AGENDA_TEXT_MAX);
/**
 * Starts the plans a card states (`molfar_profile.goals`: shortTerm a week plan, unfinished, life and career long-term ones), at most
 * AGENDA_SEED_MAX, for each person on the Dashboard who has no entry yet. A person with no card profile gets an empty entry: nothing is
 * read twice. Edits `agenda` in place.
 */
export function seedAgenda(ctx, agenda, chars, turn) {
  if (!ctx || !ctx.fsx || !isObj(ctx.meta)) return agenda;
  for (const id of memberIds(ctx.fsx, ctx.meta)) {
    const card = readCard(ctx.fsx, id);
    const from = isObj(card) && str(card.name) ? knownPerson(ctx, card.name) : null;
    if (!from || !ownKey(chars, from) || ownKey(agenda, from)) continue;
    const goals = isObj(card.extensions) && isObj(card.extensions.molfar_profile) && isObj(card.extensions.molfar_profile.goals) ? card.extensions.molfar_profile.goals : {};
    const wanted = [["shortTerm", "week"], ["unfinished", "arc"], ["life", "arc"], ["career", "arc"]]
      .map(([k, horizon]) => ({ text: goalText(goals[k]), horizon }))
      .filter((g) => g.text)
      .slice(0, AGENDA_SEED_MAX);
    agenda[from] = wanted.map((g) => {
      ctx.state.counters.agenda = (Number(ctx.state.counters.agenda) || 0) + 1;
      const plan = { id: "g" + ctx.state.counters.agenda, text: g.text, doneWhen: "", horizon: g.horizon, step: "", involvesUser: agendaNamesUser(ctx, g.text), origin: "card", born: turn, touched: turn, quiet: 0, status: "open" };
      agendaLogLine(ctx, turn, from, plan, "opened", "from the card");
      return plan;
    });
  }
  return agenda;
}

/**
 * The plans of the new snapshot: the base snapshot's, with the card's seeds, the sensor's report and the guards (#573). The prompt asks, the
 * code enforces:
 * 1. at most AGENDA_OPEN_MAX open plans a person, at most one that involves the user's character;
 * 2. a plan or step that names the user's character is marked as about them (so rule 1 applies);
 * 3. a new plan that shares more than half its words with an open one is that plan told again: it updates it;
 * 4. a "today" plan left alone for `todayTurns` turns of its person's being counted becomes "week", a "week" plan left for `weekTurns` ends as stale;
 *    nothing ages while the user's character is away;
 * 5. a clock ticks at most once a turn, on a long-term plan only, and a full clock does not close it;
 * 6. the same step again is not progress;
 * 7. a "today" plan born on an earlier story day becomes "week" (`day` is this reading's story day; 0 = unknown);
 * 8. the Plan check (plansInCheck): a plan asked about and left with the same words `retireAfter` times is stuck: the Own plans box asks
 *    the player (agenda.stuck "ask"), or it is dropped (agenda.stuck "drop"). A plan the player kept is not asked about again for a while.
 * Everything that happens is a line in `state.agendaLog` with its reason. Returns the `agenda` object of the snapshot, or null when empty.
 */
export function applyAgenda(ctx, out, present, chars, turn, userGone, day) {
  const { state } = ctx;
  const B = ctx.base && ctx.base.snap;
  const prev = isObj(B && B.agenda) ? B.agenda : {};
  // a re-read of the same message writes its lines again
  if (Array.isArray(state.agendaLog)) state.agendaLog = state.agendaLog.filter((l) => !(isObj(l) && l.src === ctx.K));
  const agenda = {};
  for (const [name, list] of Object.entries(prev)) if (safeKey(name)) agenda[name] = arr(list).map(cleanAgendaPlan).filter(Boolean);
  if (!agendaOnOf(ctx.cfg)) return Object.keys(agenda).length ? agenda : null;
  // the player's own edits (the overlay): those on the messages since the base come first, those on this message after the report
  const keys = arr(ctx.line).map((l) => l.key);
  const baseAt = ctx.base && ctx.base.key ? keys.indexOf(ctx.base.key) : -1;
  const end = keys.length - 1;
  replayAgendaChanges(agenda, ctx.overlay, keys, baseAt, end, turn);
  seedAgenda(ctx, agenda, chars, turn);
  applyOffscreenPlans(ctx, agenda, ctx.offscreen, chars, turn);
  const report = {};
  if (isObj(out && out.agenda)) for (const [n, v] of Object.entries(out.agenda)) if (isObj(v)) report[personName(ctx, n)] = v;
  const log = (name, t, what, why) => agendaLogLine(ctx, turn, name, t, what, why);
  const mint = () => {
    state.counters.agenda = (Number(state.counters.agenda) || 0) + 1;
    return "g" + state.counters.agenda;
  };
  // the story day of this reading (0 = unknown: no day rule), and the plans the sensor was asked about in this call's Plan check
  const storyDay = Number.isFinite(num(day)) && num(day) >= 1 ? Math.round(num(day)) : 0;
  const asked = new Set(arr(ctx.planChecked).map(str));
  const retireAt = retireAfterOf(ctx.cfg);
  const every = threadCheckOf(ctx.cfg);
  for (const name of agendaWho(ctx, present)) {
    if (!ownKey(chars, name)) continue;
    const list = (agenda[name] = agenda[name] || []);
    const open = () => list.filter((t) => t.status === "open");
    const rep = report[name] || {};
    const close = (t, status, why) => {
      t.status = status;
      t.closedAt = turn;
      delete t.stuck;
      log(name, t, status, why);
    };
    // the words of each open plan before the report: a Plan check that finds them the same counts one more check
    const wasText = new Map(open().map((t) => [t.id, t.text]));
    for (const id of arr(rep.done).map(str)) {
      const t = open().find((x) => x.id === id);
      if (t) close(t, "done", "the text shows it");
    }
    for (const id of arr(rep.dropped).map(str)) {
      const t = open().find((x) => x.id === id);
      if (t) close(t, "dropped", "the text shows it");
    }
    for (const raw of arr(rep.open).slice(0, AGENDA_PER_REPORT)) {
      const e = cleanAgendaEntry(raw);
      if (!e) continue;
      const byId = e.id ? open().find((x) => x.id === e.id) : null;
      const told = byId || open().find((x) => agendaOverlap(x.text, e.text) > 0.5);
      const aboutUser = e.involvesUser || agendaNamesUser(ctx, e.text) || agendaNamesUser(ctx, e.step);
      const otherAboutUser = open().some((x) => x.involvesUser && x !== told);
      if (!told) {
        // a want that just ended is not a new want: a sensor that closes a plan and opens it again in the same words kept it alive (seen live)
        const ended = list.find((x) => x.status !== "open" && turn - (num(x.closedAt) || 0) < AGENDA_REOPEN_TURNS && agendaOverlap(x.text, e.text) > 0.5);
        if (ended) {
          log(name, e, "blocked", "the same plan ended " + (turn - (num(ended.closedAt) || 0)) + " turns ago");
          continue;
        }
        if (open().length >= AGENDA_OPEN_MAX) {
          log(name, e, "blocked", "three plans are open already");
          continue;
        }
        if (aboutUser && otherAboutUser) {
          log(name, e, "blocked", "one plan about the user's character is open already");
          continue;
        }
        const plan = { id: mint(), text: e.text, doneWhen: e.doneWhen, horizon: e.horizon || "week", step: e.step, involvesUser: aboutUser, origin: "story", born: turn, touched: turn, quiet: 0, status: "open" };
        if (storyDay) plan.bornDay = storyDay;
        if (plan.horizon === "arc" && e.clock) plan.clock = { size: e.clock, filled: 0 };
        list.push(plan);
        log(name, plan, "opened", aboutUser && !e.involvesUser ? "its words name the user's character: marked as about them" : "the text shows it");
        continue;
      }
      if (aboutUser && !told.involvesUser && otherAboutUser) {
        log(name, told, "blocked", "one plan about the user's character is open already");
        continue;
      }
      if (aboutUser && !told.involvesUser) {
        told.involvesUser = true;
        log(name, told, "marked", e.involvesUser ? "the sensor marked it as about them" : "its words name the user's character");
      }
      // what the player set by hand is theirs: the sensor moves the step, never the words, the finish line or the horizon
      const own = told.by === "player";
      // a plan told again in other words is merged; said again as it was, it is no event and no log line
      if (!byId && ((!own && e.text && sameText(e.text) !== sameText(told.text)) || (e.step && sameText(e.step) !== sameText(told.step)))) log(name, told, "merged", "the same plan told again");
      let moved = false;
      if (!own && e.text && sameText(e.text) !== sameText(told.text)) {
        told.text = e.text;
        moved = true;
        // other words are another want: the checks start over and a stuck mark goes
        delete told.checked;
        delete told.stuck;
      }
      if (!own && e.doneWhen) told.doneWhen = e.doneWhen;
      // a plan born on an earlier story day is no longer "today", whatever the report says
      const pastToday = e.horizon === "today" && storyDay && told.bornDay && told.bornDay < storyDay;
      if (!own && e.horizon && e.horizon !== told.horizon && !pastToday) {
        told.horizon = e.horizon;
        if (e.horizon !== "arc") delete told.clock;
      }
      if (told.horizon === "arc" && e.clock && !told.clock) told.clock = { size: e.clock, filled: 0 };
      if (e.step && sameText(e.step) !== sameText(told.step)) {
        told.step = e.step;
        moved = true;
        log(name, told, "stepped", "the text moved it");
      }
      if (moved) {
        told.touched = turn;
        told.quiet = 0;
      }
    }
    for (const id of unique(arr(rep.tick).map(str))) {
      const t = open().find((x) => x.id === id);
      if (!t) continue;
      if (t.horizon !== "arc" || !t.clock) log(name, t, "blocked", "only a long-term plan with a clock ticks");
      else if (t.clock.filled >= t.clock.size) log(name, t, "blocked", "the clock is full: ready, the story or the player decides");
      else {
        t.clock.filled += 1;
        t.touched = turn;
        t.quiet = 0;
        log(name, t, "ticked", "the text moved it");
      }
    }
    // age what was left alone; nothing ages while the user's character is away
    for (const t of open()) {
      if (t.touched === turn || t.by === "player") continue;
      if (userGone) continue;
      t.quiet = (t.quiet || 0) + 1;
      if (t.horizon === "today" && t.quiet >= agendaTodayOf(ctx.cfg)) {
        t.horizon = "week";
        t.quiet = 0;
        log(name, t, "demoted", "left alone for " + agendaTodayOf(ctx.cfg) + " turns: now a plan for the week");
      } else if (t.horizon === "week" && t.quiet >= agendaWeekOf(ctx.cfg)) close(t, "dropped", "stale: left alone for " + agendaWeekOf(ctx.cfg) + " turns");
    }
    // a "today" plan does not outlive its story day; a plan from before this rule learns its day from the snapshot of its birth
    if (storyDay) {
      for (const t of open()) {
        if (!t.bornDay) t.bornDay = dayAtTurn(state, t.born) || storyDay;
        if (t.horizon === "today" && t.by !== "player" && t.bornDay < storyDay) {
          t.horizon = "week";
          t.quiet = 0;
          log(name, t, "demoted", "a new story day (day " + storyDay + "): now a plan for the week");
        }
      }
    }
    // the Plan check: a plan asked about and left with the same words counts one more check; after `retireAfter` of them it is stuck
    for (const t of open()) {
      if (!asked.has(name + "\u0000" + t.id) || t.by === "player") continue;
      t.checked = wasText.has(t.id) && sameText(wasText.get(t.id)) === sameText(t.text) ? (t.checked || 0) + 1 : 0;
      if (!t.checked) delete t.checked;
      const kept = Number.isFinite(num(t.keptAt)) && turn - num(t.keptAt) < retireAt * every;
      if (!retireAt || (t.checked || 0) < retireAt || kept || t.stuck) continue;
      const why = "open " + (turn - (t.born || 0)) + " turns, the same after " + t.checked + " checks";
      if (agendaStuckOf(ctx.cfg) === "drop") close(t, "dropped", "stuck: " + why);
      else {
        t.stuck = turn;
        log(name, t, "stuck", why + ": the Own plans box asks the player");
      }
    }
    const closed = list.filter((t) => t.status !== "open").sort((a, b) => (num(b.closedAt) || 0) - (num(a.closedAt) || 0));
    agenda[name] = [...list.filter((t) => t.status === "open"), ...closed.slice(0, AGENDA_HISTORY_KEPT)];
  }
  replayAgendaChanges(agenda, ctx.overlay, keys, end, end + 1, turn);
  return Object.keys(agenda).length ? agenda : null;
}

/** The place the player locked the scene to (#706, `state.placeLock`: { place }), or "" when the sensor may move it. */
const lockedPlaceOf = (state) => (isObj(state) && isObj(state.placeLock) ? cut(str(state.placeLock.place), 200) : "");

/** The clock as the UI gets it, with the mark of a locked place. */
const withPlaceLock = (clock, state) => (isObj(clock) && lockedPlaceOf(state) ? { ...clock, placeLock: true } : clock);

/** Make the snapshot of key K from the parsed sensor report; mutates ctx.state. */
function applySensor(ctx, out, op, model, unknownIds) {
  const { state, K } = ctx;
  // the place the player locked: whatever the sensor read, the scene is there (a swipe and a re-read too, as the lock is the chat's)
  if (lockedPlaceOf(state)) out = { ...out, place: lockedPlaceOf(state) };
  ctx.outScene = isObj(out.scene) ? out.scene : null; // charEntry: a new scene drops a carried contact
  const B = ctx.base && ctx.base.snap;
  // things put down or picked up this turn (charEntry fills it), and whether the story moved to another place: positions and objects start over
  ctx.layoutMoves = { down: [], up: [] };
  const turn = (B ? B.turn || 0 : 0) + 1;
  // every name below goes through the registry: one person is one Dashboard character, whatever the sensor calls them.
  // A name the user had earlier in the chat is the user; a label (a card title, a narrator) is no character.
  ensureRegistry(ctx);
  // the scene's place is a registry place: "did the story move" compares ids, and the words only when an id is missing
  const prevPlaceId = B && B.clock && str(B.clock.place) ? str(B.clock.placeId) || placeIdFor(ctx, B.clock.place) : "";
  const newPlaceId = str(out.place) ? placeIdFor(ctx, out.place, prevPlaceId) : "";
  ctx.placeMoved = !!(B && B.clock && str(B.clock.place) && str(out.place) && (prevPlaceId && newPlaceId ? prevPlaceId !== newPlaceId : !samePlace(B.clock.place, out.place)));
  ctx.things = thingsContext(ctx, B);
  // the people this turn knows: the cast of the cards and souls, the last snapshot's, and those the sensor puts in the scene
  const knownIds = new Set(castEntries(ctx).map((c) => c.e.id));
  const dashboardNames = (names) => names.map((n) => entityOf(ctx, personName(ctx, n))).filter(Boolean);
  for (const e of dashboardNames(Object.keys((B && B.chars) || {}))) knownIds.add(e.id);
  for (const e of dashboardNames(arr(out.present).map(str))) knownIds.add(e.id);
  ctx.isKnown = (n) => {
    const e = n && n !== "user" && !isRemoved(state, n) ? entityOf(ctx, n) : null;
    return !!e && knownIds.has(e.id);
  };
  const known = [...ctx.idOf.keys()].filter((n) => ctx.isKnown(n));
  ctx.notHere = notHereOf(state);
  const present = scenePresent(ctx, out, known);
  // one who spoke is back in the scene: the user's mark is spent
  if (ctx.notHere.length) state.notHere = ctx.notHere.filter((n) => !present.some((p) => p.toLowerCase() === n.toLowerCase()));
  // charEntry writes a thought only for a character present this turn
  ctx.presentNow = present;
  // what the player's own lines say about time (how long, what time, a jump of days) wins over a sensor that missed it.
  // Worked out before the characters: a new story day is a new meeting for familiarity (charEntry)
  const timeHint = settleHint(B && B.clock, timeHintOf(ctx.newMsgs, true));
  const storyHint = settleHint(B && B.clock, timeHintOf(ctx.newMsgs, false));
  const clock = advanceClock(B && B.clock, withTimeHints(out, B && B.clock, timeHint), op, timeHint, storyHint);
  ctx.clockNow = clock;
  const events = readEvents(out.events, ctx, known, unknownIds);

  const sensorChars = {};
  if (isObj(out.chars)) for (const [n, v] of Object.entries(out.chars)) sensorChars[personName(ctx, n)] = v;
  const blind = {};
  if (isObj(out.blindSpot)) for (const [n, v] of Object.entries(out.blindSpot)) if (sideOf(n, userAll(ctx), known, ctx) !== "user") blind[personName(ctx, n)] = v;

  const targets = events.map((e) => e.to).filter((n) => n && n !== "user" && ctx.isKnown(n));
  const names = unique([...Object.keys((B && B.chars) || {}).filter((n) => sideOf(n, userAll(ctx), []) !== "user" && ctx.isKnown(n)), ...present, ...targets]);
  const chars = {};
  for (const name of names) {
    if (!present.includes(name) && !targets.includes(name) && B && B.chars[name]) {
      const soul = soulFor(ctx, name);
      const re = reseed(ctx, name, B.chars[name], soul);
      // out of the scene: familiarity keeps its value (a soul edit still moves it), and the encounter is over
      chars[name] = { ...familiarityReseed(re.entry, soul), compact: true };
      // where they were last with the story, for the day they come back (charEntry)
      if (arr(B.present).includes(name)) chars[name].leftPlace = str(B.clock && B.clock.place);
      delete chars[name].routineGains;
      delete chars[name].familiarityIds;
      if (re.line) state.history[name] = [...arr(state.history[name]), re.line];
      continue;
    }
    const made = charEntry(ctx, name, events, sensorChars[name], blind[name], B);
    chars[name] = made.entry;
    if (made.seedLine) state.history[name] = [...arr(state.history[name]), made.seedLine];
    addHistory(state, name, turn, K, made.prev, made.entry, made.old);
  }
  orderPresent(present, events, B).forEach((name, i) => {
    if (chars[name]) chars[name].compact = i >= 4;
  });
  for (const name of names) if (!present.includes(name) && chars[name]) chars[name].compact = true;

  // asleep at the end of the turn too (one who woke in it may have heard something)
  ctx.asleep = Object.fromEntries(present.map((n) => [n, !!chars[n] && ASLEEP.test(str(chars[n].condition))]));
  applyNotebook(ctx, out, present, turn, K);
  applySaid(ctx, out, present, turn, K);
  applyBeliefEnd(ctx, out, turn, K);
  applyJournal(ctx, out, present, turn, K);
  applyNames(ctx, out, present, turn, K);
  noteCalendar(state, clock.day, out.date, ctx.today, K, ctx.line.map((l) => l.key));
  const prevLayout = isObj(B && B.layout) ? B.layout : {};
  // one place for every thing: what a character reports in `see` this turn leaves where it was
  settleThings(chars, ctx.things.claims);
  const carried = Object.values(chars).flatMap((c) => itemsOf(c));
  // the objects of a place the story left stay under its id, and come back with the story (layout.byPlace)
  const byPlace = {};
  for (const [pid, list] of Object.entries(isObj(prevLayout.byPlace) ? prevLayout.byPlace : {})) if (/^l\d+$/.test(pid) && arr(list).length) byPlace[pid] = arr(list);
  if (ctx.placeMoved && prevPlaceId && arr(prevLayout.objects).length) byPlace[prevPlaceId] = prevLayout.objects.slice(-OBJECTS_MAX);
  const start = ctx.placeMoved ? (newPlaceId && byPlace[newPlaceId]) || [] : prevLayout.objects;
  if (ctx.placeMoved && newPlaceId) delete byPlace[newPlaceId];
  const made = applyObjects(start, out, ctx.layoutMoves.down, ctx.layoutMoves.up, false, {
    newId: ctx.things.mint,
    resolve: ctx.things.resolve,
    carried: carried.map((i) => ({ id: i.id, text: i.text })),
  });
  const held = new Set(carried.map((i) => i.id));
  // the user's character away from the scene (USER_GONE_RULE): where they went, carried until they are back
  const userGone = userGoneOf(out, B && B.userGone, events, chars);
  const layout = {
    objects: made.filter((o) => !held.has(o.id)),
    userAt: userGone ? null : str(out.userAt) ? cut(str(out.userAt), 120) : ctx.placeMoved ? null : prevLayout.userAt ?? null,
  };
  // what lay in the place the story just left: the World DM's sweep offers it for the book, so the place keeps it (kept until the next move)
  // a thing is in one place only: not held, not lying here, then not lying in a place left behind
  const here = new Set([...held, ...layout.objects.map((o) => o.id)]);
  const kept = Object.entries(byPlace).map(([pid, list]) => [pid, list.filter((o) => isObj(o) && !here.has(str(o.id)))]).filter(([, list]) => list.length);
  if (kept.length) layout.byPlace = Object.fromEntries(kept.slice(-BY_PLACE_MAX));
  if (ctx.placeMoved && arr(prevLayout.objects).length) layout.left = { place: cut(str(B.clock.place), 120), objects: prevLayout.objects.slice(-OBJECTS_MAX) };
  else if (isObj(prevLayout.left)) layout.left = prevLayout.left;
  if (str(clock.place)) {
    const pid = str(out.place) ? newPlaceId : prevPlaceId || placeIdFor(ctx, clock.place);
    if (pid) clock.placeId = pid;
  } else delete clock.placeId;
  // #675: what happened off screen since the reading this one stands on. The number counted last lives in the snapshot, so a swipe
  // or a re-read counts from the right place; a chat that continues another counts from its own first event. An event follows a
  // reply, so the reading of that same reply does not know it yet.
  const mwBefore = (ctx.base && ctx.base.key && Number(B && B.mwSeen)) || 0;
  ctx.offscreen = ctx.fsx && ctx.chatId ? offscreenEvents(ctx.fsx, ctx.chatId, mwBefore, ctx.line.slice(0, -1).map((l) => l.key)) : [];
  const mwSeen = ctx.offscreen.length ? ctx.offscreen[ctx.offscreen.length - 1].n : mwBefore;
  applyOffscreenMoods(ctx, chars, ctx.offscreen, present, clock);
  const snapshot = {
    turn,
    at: Math.max(Date.now(), 1 + Math.max(0, ...Object.values(state.snapshots).map((x) => x.at || 0))),
    sensorModel: model || "",
    op,
    sig: textSig(ctx.read || ctx.newMsgs),
    // how the message this was read from begins: after a swipe is deleted, another text stands under its number (snapshotFor)
    head: headSig(ctx.line[ctx.line.length - 1].msg),
    // the key this snapshot was computed from (null = the line start): standingFrom checks it still stands
    base: ctx.base ? ctx.base.key : null,
    ...(out.__partial ? { partial: true } : {}),
    clock,
    scene: readScene(out.scene, B && B.scene),
    present,
    ...(userGone ? { userGone } : {}),
    events,
    chars,
    layout,
    edges: (() => {
      const keys = ctx.line.map((line) => line.key);
      const base = ctx.base?.key ? keys.indexOf(ctx.base.key) : -1;
      const end = keys.length - 1;
      // a chat that continues another starts from the pairs it carried: its base snapshot has no key on the line
      // a copy: without edits withPairChanges hands back the base snapshot's own list
      const edges = [...withPairChanges(base >= 0 || (B && !ctx.base.key) ? B?.edges : [], ctx.overlay, keys, base, end, turn)];
      applyOffscreenPairs(ctx, edges, ctx.offscreen, chars, turn);
      // the card speaks first (#706), then what happened between them this turn, then the sensor's words for how they stand
      const read = applyEdges(ctx, { edges: applyPairEvents(ctx, seedCardPairs(ctx, edges, chars), out, turn) }, out);
      return withPairChanges(read, ctx.overlay, keys, end, end + 1, turn);
    })(),
    threads: applyThreads(ctx, out, turn),
    extra: {},
  };
  const agenda = applyAgenda(ctx, out, present, chars, turn, userGone, isObj(clock) ? clock.day : 0);
  if (agenda) snapshot.agenda = agenda;
  if (mwSeen) snapshot.mwSeen = mwSeen;
  // the clock the reply was written against: the base's, moved by the player's own words (provisionalClock)
  const agreements = applyAgreements(ctx, out, present, clock, turn, timeHint.hits.length ? advanceClock(B && B.clock, withTimeHints({}, B && B.clock, timeHint), "send", timeHint) : B && B.clock);
  if (agreements.length) snapshot.agreements = agreements;
  const heardNews = newsTold(ctx.news, out.news);
  if (heardNews) snapshot.news = heardNews;
  // the watched happenings the sensor says took place: only ids it was asked about (a lorebook secret opens on them)
  const asked = new Set(arr(ctx.watch || watchedHappenings(ctx.fsx, ctx.meta, state)).map((w) => w.id));
  const happened = unique(arr(out.happened).map(str).filter((id) => asked.has(id)));
  if (happened.length) snapshot.happened = happened;
  if (arr(ctx.backdrops).length || ctx.backdropDraw === true) {
    // the pick holds until the sensor names another image of the folder (or, with the picture checkbox, another place)
    const allowNew = ctx.backdropDraw === true;
    const picked = readBackdrop(out.background, ctx.backdrops, allowNew) || (B && readBackdrop(B.background, ctx.backdrops, allowNew));
    if (picked) snapshot.background = picked;
  }
  for (const name of Object.keys(chars)) {
    const e = entityOf(ctx, name);
    if (e && !shownId(ctx.reg, state, name)) setShown(state, name, e.id);
  }
  state.snapshots[K] = snapshot;
  const order = Object.keys(state.snapshots).sort((a, b) => (state.snapshots[b].at || 0) - (state.snapshots[a].at || 0));
  for (const old of order.slice(SNAPSHOT_LIMIT)) delete state.snapshots[old];
  logPlace(state, K, snapshot.clock);
  return snapshot;
}

// ---------- souls: rating a card ----------
// One call per card proposes souls for its main characters; the proposal is a file
// the user settles in the card's Soul tab (docs/SOUL.md). Code adds the event list,
// the stat names and the output shape, so no edit of the prompt can break the format.
const SOUL_SHAPE =
  "{\"characters\": {\"<name>\": {\"class\": \"romantic|ally|neutral|hostile\", \"pronouns\": \"she|he|they\", \"aliases\": [\"other spelling\"], " +
  "\"start\": {\"trust\": 0, \"respect\": 0}, \"familiarity\": 0, \"traits\": {\"dominance\": 50, \"shyness\": 50}, \"spectra\": {\"introvert_extrovert\": 50}, " +
  "\"triggers\": [{\"cue\": \"a few words\", \"event\": \"event id\", \"stat\": \"stat name\", \"x\": 1.5}], \"values\": [{\"cue\": \"a few words\", \"event\": \"event id\", \"stat\": \"stat name\", \"x\": 1.5}], " +
  "\"coping\": \"one short line\"}}, \"minor\": [\"<seen name>\"], \"cardType\": \"single|narrator|group|assistant|other\", \"note\": \"one or two lines on what you chose and why\"}";

function soulSystem(cfg, vocab) {
  // a soul is not per chat: families a chat switched off are still listed
  const events = Object.values(vocab)
    .filter((e) => e.id !== "other")
    .map((e) => e.id + (e.meaning ? ": " + e.meaning : ""));
  return (
    promptOf("soul", cfg) +
    "\n\nEvent ids\n" + events.join("\n") +
    "\n\nStat names: " + DELTA_KEYS.join(", ") +
    "\n\nOutput shape\nReply with JSON only: " + SOUL_SHAPE +
    "\nLeave out any key you have nothing for."
  );
}

const BOOK_LIMIT = 10000;
const ENTRY_LIMIT = 1200;
const entriesOf = (book) => {
  const e = isObj(book) ? book.entries : null;
  return Array.isArray(e) ? e : isObj(e) ? Object.values(e) : [];
};

/** One lorebook entry as a line; "" for a disabled or empty one. */
function entryLine(e) {
  if (!isObj(e) || e.disable === true || e.enabled === false) return "";
  const content = str(e.content);
  if (!content) return "";
  const keys = (Array.isArray(e.keys) ? e.keys : Array.isArray(e.key) ? e.key : []).filter((k) => typeof k === "string");
  const title = str(e.comment) || str(e.name) || keys.join(", ");
  return cut("- " + (title ? title + ": " : "") + content, ENTRY_LIMIT);
}

// the profile's relationships go first in the rating call, under their own limit: a long description cut at the head limit
// no longer takes with it what the card says about the user (familiarity is rated from it)
const PROFILE_RELATIONS_LIMIT = 2000;
const PROFILE_ROW_LIMIT = 400;
// the card's own word for the player (the same test as isUserName in src/lib/card-relations.ts)
const USER_WORD = /^(\{\{\s*user\s*\}\}|<\s*user\s*>|user|you)$/i;

/** A profile's relationship rows, from a list or an object keyed by name, as { name, text }. */
function profileRows(raw) {
  const list = Array.isArray(raw) ? raw : isObj(raw) ? Object.entries(raw).map(([name, r]) => (isObj(r) ? { name, ...r } : { name, relation: str(r) })) : [];
  return list
    .filter(isObj)
    .slice(0, 60)
    .map((r) => ({ name: cut(str(r.name), 80), text: [str(r.relation), str(r.notes)].filter(Boolean).join("; ") }))
    .filter((r) => r.name && r.text);
}

/**
 * "Relationships (from the profile):" for the rating call, or "": the rows about the user first (the card's {{user}} or the
 * persona's name), then the others, then each Relationship goal; a narrator card's cast members' rows are labelled by member.
 */
export function profileRelationsText(card, userNames) {
  const ext = isObj(card) && isObj(card.extensions) ? card.extensions : {};
  const profile = isObj(ext.molfar_profile) ? ext.molfar_profile : null;
  if (!profile) return "";
  const users = arr(userNames).map((n) => str(n).toLowerCase()).filter(Boolean);
  const aboutUser = (n) => USER_WORD.test(n) || users.includes(n.toLowerCase());
  const cast = arr(profile.cast).filter(isObj).slice(0, 20);
  const owners = [profile, ...cast].map((m, i) => ({ who: i === 0 && !cast.length ? "" : castNames(m)[0] || "", rows: profileRows(m.relationships), goal: isObj(m.goals) ? str(m.goals.relationships) : "" }));
  const line = (who, r) => cut("- " + (who ? who + ", toward " : "") + r.name + ": " + r.text, PROFILE_ROW_LIMIT);
  const first = [];
  const rest = [];
  for (const o of owners) for (const r of o.rows) (aboutUser(r.name) ? first : rest).push(line(o.who, r));
  const goals = owners.filter((o) => o.goal).map((o) => cut((o.who ? o.who + ", relationship goal: " : "Relationship goal: ") + o.goal, PROFILE_ROW_LIMIT));
  const lines = [];
  let used = 0;
  for (const l of [...first, ...rest, ...goals]) {
    if (used + l.length + 1 > PROFILE_RELATIONS_LIMIT) break;
    used += l.length + 1;
    lines.push(l);
  }
  return lines.length ? "Relationships (from the profile):\n" + lines.join("\n") : "";
}

/** What the rating call reads: the card and the lorebooks it uses. opts = { lorebookIds, userName }. */
function soulUser(fsx, cardId, opts) {
  const o = isObj(opts) ? opts : {};
  const card = readCard(fsx, cardId) || {};
  const studio = isObj(card.studio) ? card.studio : {};
  const field = (label, v, max) => (str(v) ? label + "\n" + cut(str(v), max) : "");
  const head = [
    "Card: " + (str(card.name) || cardId),
    field("Description", card.description, 4000),
    field("Personality", card.personality, 2000),
    field("Scenario", card.scenario, 2000),
    field("First message", card.first_mes, 1500),
  ]
    .filter(Boolean)
    .join("\n\n");
  const books = [];
  if (isObj(card.character_book)) books.push({ name: str(card.character_book.name) || "embedded in the card", entries: entriesOf(card.character_book) });
  const ids = unique([studio.embeddedLorebookId, ...arr(studio.linkedLorebookIds), ...arr(o.lorebookIds)]).filter((id) => typeof id === "string" && CHAT_ID.test(id));
  for (const id of ids) {
    const book = readJson(fsx, "lorebooks/" + id + ".json", null);
    if (isObj(book)) books.push({ name: str(book.name) || id, entries: entriesOf(book) });
  }
  const sections = [cut(head, 8000)];
  let used = 0;
  let full = false;
  for (const book of books) {
    const lines = [];
    for (const e of book.entries) {
      const line = entryLine(e);
      if (!line) continue;
      if (used + line.length + 1 > BOOK_LIMIT) {
        full = true;
        break;
      }
      used += line.length + 1;
      lines.push(line);
    }
    if (lines.length) sections.push("Lorebook: " + book.name + "\n" + lines.join("\n"));
    if (full) break;
  }
  if (full) sections.push("(more entries left out)");
  // names restriction for named rating
  if (Array.isArray(o.rateNames) && o.rateNames.length) {
    const namesList = o.rateNames.join(", ");
    sections.push("Rate only these characters, and use exactly these names as keys: " + namesList + ".");
  }
  // existing souls on the card
  const existing = ratedSoulsOf(card);
  if (Object.keys(existing).length) {
    const soulLines = [];
    for (const [key, soul] of Object.entries(existing)) {
      if (!isObj(soul)) continue;
      const aliases = arr(soul.aliases).join(", ");
      soulLines.push(key + (aliases ? " (aliases: " + aliases + ")" : ""));
    }
    if (soulLines.length) {
      const list = soulLines.join(", ");
      sections.push(
        Array.isArray(o.rateNames) && o.rateNames.length
          ? "Souls this card already has (reuse these exact keys; add other spellings to aliases): " + list
          : "These characters already have souls: do not rate them again and do not list them in characters or minor; other spellings of these names are the same characters: " + list,
      );
    }
  }
  // names seen in chats with counts
  const nameCounts = new Map();
  let files = [];
  try {
    files = fsx.list("chats").filter((f) => f.endsWith(".meta.json"));
  } catch {}
  for (const f of files) {
    const id = f.replace(/\.meta\.json$/, "");
    const meta = readJson(fsx, "chats/" + f, null);
    if (!CHAT_ID.test(id) || !isObj(meta) || meta.characterId !== cardId || meta.groupId) continue;
    for (const snap of Object.values(loadState(fsx, id).state.snapshots)) {
      if (isObj(snap)) for (const n of arr(snap.present)) if (str(n)) nameCounts.set(str(n), (nameCounts.get(str(n)) || 0) + 1);
    }
  }
  const seenNames = [...nameCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
  if (seenNames.length) {
    const nameList = seenNames.map((e) => e[0] + " (" + e[1] + ")").join(", ");
    sections.push("Names seen in this card's chats (most seen first): " + nameList);
  }
  // collect user names from all chats
  const userNames = new Set();
  for (const f of files) {
    const id = f.replace(/\.meta\.json$/, "");
    const meta = readJson(fsx, "chats/" + f, null);
    if (!CHAT_ID.test(id) || !isObj(meta) || meta.characterId !== cardId || meta.groupId) continue;
    const uname = userNameOf(fsx, meta);
    if (uname !== NO_USER_NAME) userNames.add(uname);
  }
  const userNamesList = str(o.userName) ? [o.userName, ...arr([...userNames].filter((u) => u !== o.userName))] : [...userNames];
  const userMsg = userNamesList.length > 1
    ? "The user's character is " + userNamesList[0] + " (also written " + userNamesList.slice(1).join(", ") + "): never rate them."
    : userNamesList.length === 1 ? "The user's character is " + userNamesList[0] + ": never rate them." : "";
  if (userMsg) sections.push(userMsg);
  // what the profile says about the card's relationships comes first, outside the head limit
  const relations = profileRelationsText(card, userNamesList);
  if (relations) sections.unshift(relations);
  return sections.join("\n\n");
}

/** Who rates: the card's own model for its tasks, else the app-wide Card tasks model, else the helper model (#570), else the sensor model, else the chat's model, else the app's default model. */
export function soulModel(fsx, cfg, meta, cardId) {
  const settings = readJson(fsx, "settings.json", null);
  const own = cardId && /^[A-Za-z0-9_-]{1,120}$/.test(String(cardId)) ? readJson(fsx, "characters/" + cardId + "/card-tasks.json", null) : null;
  const ui = isObj(settings) && isObj(settings.ui) ? settings.ui : {};
  return (isObj(own) ? str(own.model) : "") || (isObj(ui.cardTasks) ? str(ui.cardTasks.model) : "") || helperModelOf(fsx) || str(cfg.sensorModel) || str(meta && meta.model) || (isObj(settings) ? str(settings.model) : "");
}

/** The preset a chat replies with (the default preset when there is no chat), as the chat plugin picks it. */
function chatPreset(fsx, meta) {
  let id = meta && str(meta.presetId);
  if (!id) {
    let files = [];
    try {
      files = fsx.list("presets").filter((f) => f.endsWith(".json"));
    } catch {}
    for (const f of files) {
      const p = readJson(fsx, "presets/" + f, null);
      if (isObj(p) && isObj(p.studio) && p.studio.isDefault === true) {
        id = f.slice(0, -5);
        break;
      }
    }
  }
  if (/[\\/]|^\.\.?$/.test(id || "default")) return null;
  const preset = readJson(fsx, "presets/" + (id || "default") + ".json", null);
  return isObj(preset) ? preset : null;
}

/**
 * The thinking settings of the chat's preset, for the dashboard's own calls. Without them a
 * thinking model thought with no budget and spent the whole reply limit on it: an empty answer
 * (a local Gemma 4 finetune, 2026-10-12). With a budget, the reply limit grows by it, so the
 * answer keeps its own room.
 */
function callParams(fsx, cfg, meta, temperature) {
  const preset = chatPreset(fsx, meta);
  const reasoning = preset && typeof preset.reasoning === "string" && preset.reasoning !== "off" ? preset.reasoning : "";
  const budget = reasoning && typeof preset.thinkingBudget === "number" && preset.thinkingBudget > 0 ? Math.round(preset.thinkingBudget) : 0;
  const tags = preset && isObj(preset.reasoningTags) && str(preset.reasoningTags.open) && str(preset.reasoningTags.close) ? { open: preset.reasoningTags.open, close: preset.reasoningTags.close } : null;
  return {
    ...(reasoning ? { reasoning } : {}),
    ...(budget ? { thinkingBudget: budget } : {}),
    ...(tags ? { reasoningTags: tags } : {}),
    presetParams: { temperature, max_tokens: maxTokensOf(cfg) + budget },
  };
}

function askSoul(host, cfg, cardId, meta, key, opts) {
  const fsx = host.fs;
  const o = isObj(opts) ? opts : {};
  // a model named by the request (the editor's unsaved or just-made pick, #505) wins over the saved chain
  const model = str(o.model) || soulModel(fsx, cfg, meta, cardId);
  const userName = meta ? userNameOf(fsx, meta) : "";
  const rateNames = Array.isArray(o.names) ? o.names.slice(0, 12).filter((n) => typeof n === "string").map((n) => cut(n.trim(), 60)).filter(Boolean) : undefined;
  host.llm.request(key, {
    ...(model ? { model } : {}),
    systemPrompt: soulSystem(cfg, loadVocab(fsx)),
    messages: [{ role: "user", content: expandNamesFor(fsx, meta, soulUser(fsx, cardId, { lorebookIds: meta ? meta.lorebookIds : [], userName: userName === NO_USER_NAME ? "" : userName, rateNames }), cardId) }],
    ...callParams(fsx, cfg, meta, 0.3),
  });
}

/**
 * Why a reply gave nothing to read. A thinking model that ran out of room leaves its thoughts
 * and no answer: say so, with what to change, instead of "returned nothing".
 */
function emptyReplyError(r, what) {
  if (r.error) return String(r.error);
  if (str(r.reasoning)) {
    return what + " spent its whole reply limit thinking and wrote no answer. Give the chat's preset a thinking budget, turn thinking off for this model, or raise the dashboard's reply limit.";
  }
  return what + " returned nothing";
}

/** The reply of the rating call as a proposal; a failure becomes a proposal with an error. */
function draftFromReply(reply) {
  const r = isObj(reply) ? reply : {};
  const fail = (message) => normalizeDraft({ v: 1, at: Date.now(), by: "auto", characters: {}, error: message });
  if (r.error || !str(r.text)) return fail(emptyReplyError(r, "the model"));
  const out = parseSensorText(r.text);
  if (!out) return fail("the reply was not JSON");
  if (!isObj(out.characters)) return fail("the reply had no characters");
  return normalizeDraft({ v: 1, at: Date.now(), by: "auto", model: str(r.model), note: out.note, minor: out.minor, cardType: out.cardType, characters: out.characters });
}

/** Merge new draft into existing live proposal, keeping unrelated characters and unioning minor. */
function mergeDraft(existing, newDraft) {
  if (!existing || existing.error || existing.dismissedAt) return newDraft;
  const merged = { ...newDraft, characters: { ...newDraft.characters } };
  // union characters: keep old characters not in newDraft, add new ones
  const oldChars = isObj(existing.characters) ? existing.characters : {};
  for (const [name, soul] of Object.entries(oldChars)) {
    if (!(name in merged.characters)) merged.characters[name] = soul;
  }
  // union minor lists
  const newMinor = arr(newDraft.minor);
  const oldMinor = arr(existing.minor);
  merged.minor = cleanNames([...oldMinor, ...newMinor]);
  if (!merged.minor.length) delete merged.minor;
  // keep existing cardType when new draft has none
  if (!merged.cardType && existing.cardType) merged.cardType = existing.cardType;
  return merged;
}

// Only the first-update rating uses this: it runs for a card with no finished soul (needsRating), so nothing saved is there to drop.
function saveRated(fsx, cardId, reply) {
  const draft = draftFromReply(reply);
  const card = readCard(fsx, cardId);
  const rekeyed = isObj(card) ? rekeyToCard(card, draft, fsx, cardId) : draft;
  for (const [n, soul] of Object.entries(cardSoulsOf(card))) {
    if (soul.begun === true && isObj(rekeyed.characters) && isObj(rekeyed.characters[n])) rekeyed.characters[n] = overBegun(soul, rekeyed.characters[n]);
  }
  fsx.write(draftPath(cardId), JSON.stringify(rekeyed, null, 2));
  return rekeyed;
}

/** A card with no finished soul and no proposal file (or only a failed one, after a pause) is rated by itself. */
function needsRating(fsx, cardId, cfg) {
  if (cfg.autoSoul === false) return false;
  const card = readCard(fsx, cardId);
  if (!isObj(card) || Object.keys(ratedSoulsOf(card)).length) return false;
  if (!fileExists(fsx, draftPath(cardId))) return true;
  // a failed rating is tried again after the same pause as a failed sensor
  const draft = readDraft(fsx, cardId);
  return !!(draft && draft.error && !draft.dismissedAt && Date.now() - Number(draft.at) >= RATE_ERROR_PAUSE_MS);
}
const RATE_ERROR_PAUSE_MS = 10 * 60 * 1000;

// ---------- one update: plan, ask, commit ----------
const ok = (json, status) => ({ status: status || 200, json });

/**
 * Pass A and pass B both start here. Reads only. Returns { final } when the
 * answer is already known, else everything the sensor call and the commit need.
 */
function planUpdate(fsx, chatId, op, asked) {
  const chat = readChat(fsx, chatId);
  if (!chat) return { final: ok({ error: "no such chat" }, 404) };
  const { state, existed, before } = loadStateFor(fsx, chatId);
  const unchanged = () => ({ final: ok({ ok: true, state: existed ? state : null, unchanged: true }) });
  // an archived chat (#263) is a finished story: opening it, or pressing Refresh, spends no model call (the sensor, the soul rating)
  if (chat.meta.archived === true) return { final: ok({ ok: true, state: existed ? state : null, unchanged: true, skipped: "archived" }) };
  let line = activeLine(chat.msgs);
  if (!line.length) return unchanged();
  // the answer is about the message it was asked about (#693): what was written since waits for the next call. It is dropped when
  // that message was swiped or edited meanwhile, or a call for a later one was quicker
  if (asked) {
    const i = line.findIndex((l) => l.key === asked.K);
    if (i < 0 || line.slice(i + 1).some((l) => state.snapshots[l.key])) return { final: ok({ ok: true, state: existed ? state : null, unchanged: true, skipped: "moved" }) };
    line = line.slice(0, i + 1);
  }
  // a chat that carried an earlier chat's state keeps the choice to start clean open until the user has
  // played in it: the background catch-up does not read a lone greeting (a real turn or a button still does)
  if (op === "catchup" && activeInherit(state) && !Object.keys(state.snapshots).length && !line.some((l) => l.msg.role === "user")) return unchanged();
  // a reply with no text (only reasoning, or a cut-off stream) has nothing to read: no sensor call
  if (!str(line[line.length - 1].msg.text)) return { final: ok({ ok: true, state: existed ? state : null, unchanged: true, skipped: "empty" }) };
  const keys = line.map((l) => l.key);
  const K = keys[keys.length - 1];
  const existing = state.snapshots[K];
  // a snapshot made before sigs existed is never re-sensed
  if (existing && typeof existing.sig !== "string") return unchanged();
  // Which snapshots still stand: everything after the first one whose messages changed (an
  // earlier edit, a Continue, a deleted message, another swipe) was computed from text that
  // is gone. Those are dropped and the line is read again from the last one that stands,
  // in one call (standingFrom).
  const { good, cut, at } = standingFrom(state, line);
  const bi = good;
  // from the line start a chat that continues another reads on from the state it carried (key null = the start)
  const carried = activeInherit(state);
  const base = bi >= 0 ? { key: keys[bi], snap: state.snapshots[keys[bi]] } : carried ? { key: null, snap: carried.snap } : null;
  const drop = cut ? dropAfter(state, line, bi) : [];
  const read = line.slice(bi + 1).map((l) => l.msg).filter((m) => str(m.text));
  if (asked && (textSig(read) !== asked.sig || (base ? base.key : null) !== asked.base)) return { final: ok({ ok: true, state: existed ? state : null, unchanged: true, skipped: "moved" }) };
  // "Hide from AI" holds here too, as in the prompt and in Litopys (#700). The snapshot's own signature is still made of all of them:
  // hiding old messages must not have the chat read again
  const newMsgs = read.filter((m) => m.hidden !== true);
  // nothing to read after the base (only text-less messages): dropping the stale snapshots needs no call
  if (!newMsgs.length) {
    if (!drop.length) return unchanged();
    return { fsx, chatId, meta: chat.meta, line, K, base, drop, newMsgs, state, before };
  }
  const { names, souls } = chatCharacters(fsx, chat.meta);
  const overlay = loadOverlay(fsx, chatId);
  // the read starts before where the newest key's own snapshot started (an earlier snapshot
  // fell, or the newest one's base did): the line under the reply says from which message.
  // A new swipe of the newest message or an edit of it is an ordinary read.
  const from = bi + 2 + line.slice(bi + 1).findIndex((l) => str(l.msg.text));
  const earlier = cut && (at !== keys.length - 1 || !existing || !("base" in existing) || existing.base !== (base ? base.key : null));
  const reread = earlier ? { from, ...(newMessagesBody(newMsgs, storyView(fsx, chat.meta)).trimmed ? { trimmed: true } : {}) } : null;
  const ctx = {
    fsx,
    chatId,
    overlay,
    // #675: agreements with a date are asked for and settled only while Meanwhile keeps them
    agreementsOn: agreementsOn(fsx),
    // what Meanwhile asked the newest reply to bring: the sensor says whether it did
    news: newsOffered(fsx, chatId, line),
    // the base snapshot's threads with the user's edits and additions: what the sensor sees and carries
    threads: effectiveThreads(overlay, base && base.snap.threads, base ? base.snap.turn : 0),
    op: existing ? "resense" : op,
    // a re-read never takes the state the story reply carried (fast mode)
    ...(existing ? { resense: true } : {}),
    drop,
    ...(reread ? { reread } : {}),
    meta: chat.meta,
    line,
    K,
    base,
    newMsgs,
    read,
    characters: names,
    souls,
    userName: userNameOf(fsx, chat.meta),
    userNames: userNamesOf(fsx, chat),
    state,
    before,
    migrateThings: true,
    cfg: loadConfig(fsx),
    vocab: loadVocab(fsx),
    backdrops: backdropChoices(fsx, chat.meta),
    backdropDraw: backdropDrawOn(chat.meta),
    leakCands: leakCandidatesOf(fsx, chatId, loadConfig(fsx), base, newMsgs, userNamesOf(fsx, chat), names, { line, snaps: state.snapshots, userName: userNameOf(fsx, chat.meta) }),
  };
  ensureRegistry(ctx);
  return ctx;
}

function askSensor(host, ctx, key) {
  const model = str(ctx.cfg.sensorModel) || helperModelOf(ctx.fsx) || str(ctx.meta.model);
  // what the model is given, kept for the debug record of the second pass (building it again costs the whole scan of the replies)
  ctx.sensorText = expandNamesFor(ctx.fsx, ctx.meta, sensorUser(ctx));
  ctx.watch = watchedHappenings(ctx.fsx, ctx.meta, ctx.state);
  host.llm.request(key, {
    ...(model ? { model } : {}),
    systemPrompt: sensorSystem(ctx.cfg, ctx.vocab, agreementRule(ctx.agreementsOn) + newsRule(ctx.news, ctx.userName)) + watchText(ctx.watch),
    messages: [{ role: "user", content: ctx.sensorText }],
    ...callParams(ctx.fsx, ctx.cfg, ctx.meta, 0.2),
  });
}

function writeDebug(fsx, ctx, info) {
  if (!ctx.cfg.debug) return;
  try {
    const entry = { at: new Date().toISOString(), chatId: ctx.chatId, input: ctx.sensorText || sensorUser(ctx), ...info };
    fsx.write(DEBUG_FILE, JSON.stringify(entry, null, 2));
    // the latest run overwrites the file above, so a reply that went wrong was gone by the next turn:
    // the last runs are kept in a second file, newest last (#97)
    const runs = [...arr(readJson(fsx, DEBUG_RUNS_FILE, [])), { ...entry, input: cut(String(entry.input || ""), DEBUG_RUN_TEXT_MAX), raw: cut(String(entry.raw || ""), DEBUG_RUN_TEXT_MAX) }];
    fsx.write(DEBUG_RUNS_FILE, JSON.stringify(runs.slice(-DEBUG_RUNS_KEEP), null, 1));
  } catch {}
}

/** Record a failed update: only lastError changes. */
function failUpdate(fsx, ctx, message, debug) {
  ctx.state.lastError = { at: Date.now(), message };
  saveRegistry(fsx, ctx);
  saveState(fsx, ctx);
  writeDebug(fsx, ctx, { error: message, ...debug });
  return ok({ ok: false, error: message, state: ctx.state });
}

const isRateLimit = (r) => /429|rate.?limit/i.test(String(r.error || ""));

/** The reply is in: parse it, build the snapshot, write once. */
function commitUpdate(fsx, ctx, r) {
  if (r.error || !str(r.text)) return failUpdate(fsx, ctx, emptyReplyError(r, "the sensor"), { raw: String(r.text || "") });
  const parsed = parseSensorText(r.text);
  const bad = unreadable(parsed);
  if (bad) return failUpdate(fsx, ctx, bad, { raw: String(r.text) });
  const out = cleanReport(parsed);
  // a character caught acting on a secret learns nothing from this reply until the user answers (#184 P3)
  const leakHits = r.fast ? [] : cleanLeaks(out.leaks, ctx.leakCands);
  if (leakHits.length) out.learned = arr(out.learned).filter((l) => !(isObj(l) && leakHits.some((h) => str(h.who).toLowerCase() === str(l.who).toLowerCase())));
  const unknownIds = [];
  try {
    ctx.lockedItems = lockedItemsIn(ctx.state);
    // every snapshot after the base is read again from it: start from what it wrote
    for (const key of ctx.drop) dropSnapshot(ctx.state, key);
    // the plans this call's Plan check asked about (the same rule the prompt used; fast mode carries no plans and asks nothing)
    ctx.planChecked = r.fast ? [] : plansInCheck(ctx).map(({ name, t }) => name + "\u0000" + t.id);
    const snapshot = applySensor(ctx, out, ctx.op, str(r.model), unknownIds);
    // fast mode: the report came with the story reply, so no sensor call and no tokens of its own
    if (r.fast) snapshot.fast = true;
    const usage = isObj(r.usage) ? r.usage : {};
    ctx.state.usage = {
      ...ctx.state.usage,
      calls: ctx.state.usage.calls + 1,
      // the engine's `input` leaves out what came from the provider's cache; the prompt the sensor reads is all of it (#576: a live
      // DeepSeek chat showed 6.7k a call against 10k in a replay that read prompt_tokens)
      inTokens: ctx.state.usage.inTokens + (num(usage.input) || 0) + (num(usage.cacheRead) || 0) + (num(usage.cacheWrite) || 0),
      cachedTokens: (num(ctx.state.usage.cachedTokens) || 0) + (num(usage.cacheRead) || 0),
      outTokens: ctx.state.usage.outTokens + (num(usage.output) || 0),
      lastMs: num(r.genTimeMs) || 0,
      ...(r.fast ? { fast: (num(ctx.state.usage.fast) || 0) + 1 } : {}),
    };
    ctx.state.lastError = null;
    if (leakHits.length || (isObj(ctx.state.leaks) && ctx.state.leaks[ctx.K])) recordLeaks(ctx.state, ctx.K, leakHits, Date.now());
    // facts the sensor wrote that could not be kept: the dashboard says so until a report keeps all (#97)
    const kept = ctx.keptOut || { user: 0, absent: 0 };
    const lowered = ctx.noQuote || 0;
    ctx.state.keptOut = kept.user || kept.absent || lowered ? { at: Date.now(), turn: snapshot.turn, user: kept.user, absent: kept.absent, ...(lowered ? { noQuote: lowered } : {}), ...(arr(ctx.keptRows).length ? { rows: ctx.keptRows } : {}) } : null;
    saveRegistry(fsx, ctx);
    reapplyAgentWrites(fsx, ctx.state, ctx.chatId);
    saveState(fsx, ctx);
    noteUnknownEvents(fsx, unknownIds, ctx.unknownQuotes);
    writeDebug(fsx, ctx, { raw: String(r.text), parsed: out, unknownEvents: unknownIds, keptOut: kept });
    return ok({ ok: true, state: ctx.state, snapshot: ctx.K, turn: snapshot.turn, ms: ctx.state.usage.lastMs, ...(ctx.reread ? { reread: ctx.reread } : {}) });
  } catch (e) {
    // a half-applied report must not leave notes or history behind
    ctx.state = JSON.parse(ctx.before);
    // the registry goes back with it: the ids a half-applied report minted are not kept
    if (ctx.regBefore) ctx.reg = JSON.parse(ctx.regBefore);
    return failUpdate(fsx, ctx, "could not apply the sensor reply: " + (e && e.message ? e.message : String(e)), { raw: String(r.text), parsed: out });
  }
}

/** Only stale snapshots to drop and nothing to read after the base: no sensor call. */
function dropStale(fsx, ctx) {
  for (const key of ctx.drop) dropSnapshot(ctx.state, key);
  ctx.state.lastError = null;
  saveRegistry(fsx, ctx);
  saveState(fsx, ctx);
  return ok({ ok: true, state: ctx.state, dropped: ctx.drop.length });
}

/**
 * The whole update for a route or a tick. input = {chatId, op, retry}.
 * Returns { pending: input for the next pass } or { done: response }.
 * A rate-limited reply gets one more try (the third pass), under its own key.
 */
function runUpdate(host, input) {
  const fsx = host.fs;
  // fast mode, second pass: the leak check's small call (made only when a reply resembled a restricted fact)
  if (input.leakCheck) return { done: finishLeakCheck(host, input) };
  let ctx = planUpdate(fsx, input.chatId, input.op, isObj(input.asked) ? input.asked : null);
  if (ctx.final) return { done: ctx.final };
  // the first pass already scanned the replies: its list of who the clothing sentences name is not made again (see scanBlocks)
  if (typeof input.sensorInput === "string") ctx.sensorText = input.sensorInput;
  if (Array.isArray(input.wear)) ctx.wearHits = input.wear.map((named) => ({ kinds: ["wear"], named: arr(named) }));
  // nothing new to read, only stale snapshots: drop them, no call
  if (!ctx.newMsgs.length) return { done: dropStale(fsx, ctx) };
  const rated = !!input.rated;
  const carry = (extra) => ({ chatId: input.chatId, op: input.op, asked: { K: ctx.K, sig: textSig(ctx.read), base: ctx.base ? ctx.base.key : null }, retry: !!input.retry, ...(rated ? { rated: true } : {}), ...(ctx.scanWear ? { wear: ctx.scanWear } : {}), ...(ctx.cfg.debug && ctx.sensorText ? { sensorInput: ctx.sensorText } : {}), ...extra });
  // Cards with no soul are rated first, so the sensor starts from their souls. The
  // passes are: ask the rating, write it and ask the sensor, commit. Nothing is
  // written before the answers are in.
  if (!rated && ctx.cfg.mode !== "manual") {
    const rating = arr(input.rating).filter((id) => typeof id === "string" && CHAT_ID.test(id));
    if (rating.length) {
      for (const id of rating) {
        const answer = host.llm.results["soul_rate_" + id];
        // a proposal already on disk (another run got there first) is left alone
        if (answer && needsRating(fsx, id, ctx.cfg)) saveRated(fsx, id, answer);
      }
      // plan again: the chat now sees the provisional souls
      ctx = planUpdate(fsx, input.chatId, input.op);
      if (ctx.final) return { done: ctx.final };
      const early = fastReply(host, ctx);
      if (early) return { done: commitUpdate(fsx, ctx, early) };
      askSensor(host, ctx, "sensor");
      return { pending: carry({ rated: true }) };
    }
    const need = unique(memberIds(fsx, ctx.meta)).filter((id) => needsRating(fsx, id, ctx.cfg)).slice(0, 4);
    if (need.length) {
      for (const id of need) askSoul(host, ctx.cfg, id, ctx.meta, "soul_rate_" + id);
      return { pending: carry({ rating: need }) };
    }
  }
  const key = input.retry ? "sensor_retry" : "sensor";
  const r = host.llm.results[key];
  if (!r) {
    // fast mode: the story reply may already carry the report; anything unusable falls through to the sensor
    const fast = fastReply(host, ctx);
    if (fast) {
      const done = commitUpdate(fsx, ctx, fast);
      if (arr(ctx.leakCands).length && done && done.json && done.json.ok === true) {
        askLeakCheck(host, ctx);
        return { pending: carry({ leakCheck: { key: ctx.K, cands: ctx.leakCands } }) };
      }
      return { done };
    }
    askSensor(host, ctx, key);
    return { pending: carry({}) };
  }
  // after a rating there is no pass left for a retry
  // a rate limit, or an answer nothing can be read from (#700): exactly one more request
  if (!input.retry && !rated && (r.error ? isRateLimit(r) : !!str(r.text) && !!unreadable(parseSensorText(r.text)))) {
    askSensor(host, ctx, "sensor_retry");
    return { pending: carry({ retry: true }) };
  }
  return { done: commitUpdate(fsx, ctx, r) };
}

// ---------- catch-up on a tick ----------
const RECENT_MS = 30 * 60 * 1000;
const ERROR_PAUSE_MS = 10 * 60 * 1000;
// the UI triggers an update right after a reply; catch-up leaves a fresh chat to it
const TRIGGER_GRACE_MS = 90 * 1000;

/** The newest recently-active chat whose newest message has no snapshot (or changed text). */
function pickChat(fsx) {
  let files = [];
  try {
    files = fsx.list("chats").filter((f) => f.endsWith(".meta.json"));
  } catch {}
  const now = Date.now();
  const recent = [];
  for (const f of files) {
    const id = f.replace(/\.meta\.json$/, "");
    const meta = readJson(fsx, "chats/" + f, null);
    if (!CHAT_ID.test(id) || !isObj(meta) || meta.temporary || !(now - Number(meta.updatedAt) <= RECENT_MS) || now - Number(meta.updatedAt) < TRIGGER_GRACE_MS) continue;
    recent.push({ id, at: Number(meta.updatedAt) });
  }
  recent.sort((a, b) => b.at - a.at);
  for (const { id } of recent) {
    const { state } = loadState(fsx, id);
    if (state.lastError && now - Number(state.lastError.at) < ERROR_PAUSE_MS) continue;
    // nothing to do (already has a snapshot, or no new text): not worth a call
    if (planUpdate(fsx, id, "catchup").final) continue;
    return id;
  }
  return null;
}

/** State and notice files of chats that no longer exist (at most 20 per tick). */
function removeOrphans(fsx) {
  let removed = 0;
  for (const dir of [STATE_DIR, NOTICE_DIR, SENT_DIR, NOTES_DIR, NUDGE_DIR, FAST_DIR, REBASE_DIR]) {
    let files = [];
    try {
      files = fsx.list(dir.slice(0, -1)).filter((f) => f.endsWith(".json"));
    } catch {
      continue;
    }
    for (const f of files) {
      if (removed >= 20) return;
      const id = f.replace(/\.json$/, "");
      // fast entries also go when a day old (a mode switched back to sensor never uses them)
      const stale = dir === FAST_DIR && fastExpired(readJson(fsx, dir + f, null));
      if (readJson(fsx, "chats/" + id + ".meta.json", null) !== null && !stale) continue;
      try {
        fsx.remove(dir + f);
        removed++;
      } catch {}
    }
  }
}

export function onTick(ctx, host) {
  const fsx = host && host.fs ? host.fs : null;
  if (!fsx) return;
  try {
    const next = (input) => runUpdate(host, input);
    let input = ctx && isObj(ctx.dashboard) ? ctx.dashboard : null;
    if (!input) {
      const cfg = loadConfig(fsx);
      const id = cfg.catchUp === false || cfg.mode === "manual" ? null : pickChat(fsx);
      if (!id) {
        removeOrphans(fsx);
        return;
      }
      input = { chatId: id, op: "catchup", retry: false };
    }
    const step = next(input);
    if (step.pending) return { ...(ctx || {}), dashboard: step.pending };
    removeOrphans(fsx);
  } catch (e) {
    try {
      host.log("dashboard onTick: " + (e && e.message ? e.message : String(e)));
    } catch {}
  }
}

// ---------- the prompt insert: how the characters are right now ----------
// Words only: no stat numbers, no digits from code, never the blind spot.
// The first live run read the insert as text to retell and walked through every
// listed character each turn, so the story stood still: say what it is for.
const CLOSING =
  "This is background for the next reply, not text to retell; where the newest messages say otherwise, they are right. Do not restate it, and do not walk through every character each turn. Others present may still act on their own when it fits. Move the story forward; the open threads are there to pull on. Show the state only through behavior, body language, and voice. Never mention numbers, scores, or these notes. The notes are in English for the app: write the reply in the language the story is written in.";
const PRONOUNS = {
  she: { their: "her", them: "her", self: "herself" },
  he: { their: "his", them: "him", self: "himself" },
  they: { their: "their", them: "them", self: "themself" },
};
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const FULL_FOCUS = 3;
/** A group chat focuses four (owner, 2026-11-08, #294), the most recently involved first (`byAttention`). */
const GROUP_FOCUS = 4;
/**
 * The present names ordered by attention: the one named or speaking most recently in the last messages first, the rest in their
 * order (#294 via Direction #496). Code only: a name in a message's text, or a reply by the card of that name.
 */
export function byAttention(present, recent, namedIn) {
  const msgs = arr(recent).slice(-12);
  const lastAt = (n) => {
    const low = String(n).toLowerCase();
    const first = low.split(" ")[0];
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      const text = str(m && m.text).toLowerCase();
      if (namedIn ? str(m && m.name).toLowerCase() === low || namedIn(str(m && m.text), [n]).length : str(m && m.name).toLowerCase() === low || (first.length >= 3 && text.includes(first)) || text.includes(low)) return i;
    }
    return -1;
  };
  return present.map((n, i) => ({ n, i, at: lastAt(n) })).sort((x, y) => y.at - x.at || x.i - y.i).map((x) => x.n);
}

const pronounsOf = (soul) => PRONOUNS[soul && soul.pronouns] || PRONOUNS.they;
const estimateTokens = (s) => Math.ceil(String(s).length / 3.2);
/** Script-aware estimate (the engine's estimateTokens): ASCII ~3.5 characters a token, other letters ~2, the rest 1. Used for the journal budget only. */
export function estimateTokensScript(text) {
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

const minutesOfClock = (c) => Number(c.time.split(":")[0]) * 60 + Number(c.time.split(":")[1]);

/**
 * How far the clock moved since an earlier one, in words ("5 min after 12:51", "7 h 30 min after 19:00 the day before"), or "" when
 * either has no hour or the clock did not move forward. The story model reads time as a running thing, not as a bare number.
 */
export function sinceWords(prev, clock) {
  if (!isObj(prev) || !isObj(clock) || !str(prev.time) || !str(clock.time)) return "";
  const days = (Number(clock.day) || 1) - (Number(prev.day) || 1);
  const min = days * 1440 + minutesOfClock(clock) - minutesOfClock(prev);
  if (!(min > 0)) return "";
  const span = min < 60 ? min + " min" : min < 2880 ? Math.floor(min / 60) + " h" + (min % 60 ? " " + (min % 60) + " min" : "") : Math.round(min / 1440) + " days";
  // a time worked out from a part of the day is only about that
  const loose = prev.approx === true || clock.approx === true;
  return (loose ? "about " : "") + span + " after " + (prev.approx === true ? "about " : "") + prev.time + (days === 1 ? " the day before" : "");
}

function dayWords(clock, cal, prevClock) {
  const day = Number(clock && clock.day) || 1;
  const date = dateTextOf(cal, day);
  if (date) {
    // an hour worked out from the part of the day is told as "about": left out, the story model made up its own hour
    // ("it is already noon" while the Dashboard said about 09:00, #207)
    const hour = clock && clock.time ? ", " + (clock.approx === true ? "about " : "") + clock.time : "";
    // and how far it moved since the clock before, so the model sees time running: "12:56 (5 min after 12:51)"
    const since = sinceWords(prevClock, clock);
    return date + hour + (since ? " (" + since + ")" : "") + (clock && clock.band ? ", " + clock.band : "");
  }
  // a hidden date keeps the prompt words only: the day and the part of the day, no digits
  const which = day <= ORDINALS.length ? "the " + ORDINALS[day - 1] + " day" : "a day long into the story";
  const band = clock && clock.band ? cap1(clock.band) : "";
  return band ? band + " of " + which : cap1(which);
}

/** One warmth word for a character drawn small. */
function warmthWord(stats) {
  const v = (stats.trust + stats.comfort + stats.affection) / 3;
  if (v > 50) return "warm";
  if (v > 10) return "friendly";
  if (v >= -10) return "neutral";
  if (v >= -50) return "cool";
  return "hostile";
}

function hostilityWords(h) {
  if (h === null || h === undefined) return "";
  if (h >= 70) return "openly hostile, waits for a chance to strike";
  if (h >= 30) return "resentful and guarded";
  return h > 0 ? "a grudge held in check" : "";
}

/** The turn labels: ctx.turn from the engine, or the raw field an older engine leaves in the request. */
function turnOf(ctx) {
  const t = isObj(ctx.turn) ? ctx.turn : ctx.request && isObj(ctx.request.turn) ? ctx.request.turn : {};
  const msgs = ctx.request && Array.isArray(ctx.request.messages) ? ctx.request.messages : [];
  // the player's new line follows the last reply; what comes after it in the user's role is a part of the preset (#699)
  const isUserLine = (m) => m && m.role === "user" && typeof m.content === "string";
  const lastReply = msgs.reduce((at, m, i) => (m && m.role === "assistant" && !(i === msgs.length - 1) ? i : at), -1);
  const newLine = msgs.slice(lastReply + 1).find(isUserLine);
  const lastUser = newLine || msgs.filter(isUserLine).slice(-1)[0];
  // false = a reply already stands after that line, so this turn brought no new one (an empty send)
  const fresh = !!newLine && !msgs.slice(msgs.indexOf(newLine) + 1, -1).some((m) => m && m.role === "assistant");
  // the newest three messages of the request (not the system ones): what the scene is about now
  const recent = msgs
    .filter((m) => m && m.role !== "system" && typeof m.content === "string")
    .slice(-3)
    .map((m) => m.content.slice(-1500))
    .join("\n");
  // the engine says the player's new line itself; the last user message of a request may be a part of the preset (#699)
  if (typeof t.userText === "string") return { op: str(t.op), speakerName: str(t.speakerName), targetId: str(t.targetId), userText: t.userText.trim().slice(-2000), fresh: !!t.userText.trim(), recent };
  // an engine that does not pass that label: with the roles merged, the line and a part of the preset are one message, and the request's
  // shape (plugins/engine) still holds the line (#702)
  const shape = ctx.request && isObj(ctx.request.shape) ? ctx.request.shape : {};
  if (typeof shape.user === "string") return { op: str(t.op), speakerName: str(t.speakerName), targetId: str(t.targetId), userText: shape.user.trim().slice(-2000), fresh: !!shape.user.trim(), recent };
  return { op: str(t.op), speakerName: str(t.speakerName), targetId: str(t.targetId), userText: lastUser ? lastUser.content.slice(-2000) : "", fresh, recent,
    // a reply that ends the request is a prefill, or, on an empty send, the last reply of the chat: buildInsert, which has the chat, tells them apart
    tail: msgs.length && msgs[msgs.length - 1] && msgs[msgs.length - 1].role === "assistant" ? str(msgs[msgs.length - 1].content).slice(0, 400) : "" };
}

/** Is the name in the text, allowing for endings (Mariann for Marianna, Chandru for Chandra)? */
export function mentions(text, name) {
  const t = " " + String(text).toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ") + " ";
  const n = String(name).toLowerCase();
  const stem = n.length > 5 ? n.slice(0, -2) : n.length > 3 ? n.slice(0, -1) : n;
  return t.includes(" " + stem);
}

/**
 * Who the insert speaks about, by the person and not by the letters (#699). The registry knows that two spellings are one person: the
 * card's name after a join or a rename, the other alphabet, a form of the name. Nothing is written: the registry is seeded on a copy.
 * `dash(label)` = the name this snapshot keeps that person under, or null; `named(text, names)` = those of `names` the text names.
 */
function insertPeople(fsx, chat, chatId, state, snap, souls) {
  const user = userNameOf(fsx, chat.meta);
  const userNames = userNamesOf(fsx, chat);
  const own = { ...state, personIds: { ...(isObj(state.personIds) ? state.personIds : {}) }, notPersons: [...arr(state.notPersons)] };
  const ctx = { fsx, chatId, chat, meta: chat.meta, state: own, souls, userName: user, userNames: userNames.length ? userNames : [user], base: { snap } };
  const reg = ensureRegistry(ctx);
  const keys = Object.keys(snap.chars);
  const idOf = new Map(keys.map((n) => [n, shownId(reg, own, n)]));
  const byId = (id) => keys.find((n) => idOf.get(n) === id) || null;
  const dash = (label) => {
    const t = str(label);
    if (!t) return null;
    const same = keys.find((n) => n.toLowerCase() === t.toLowerCase());
    if (same) return same;
    const r = resolveName(reg, t, "person");
    const id = shownId(reg, own, t) || (r && r.id ? (regGet(reg, r.id) || {}).id : null);
    return id && id !== "user" ? byId(id) : null;
  };
  /** Every spelling of a person as words that can stand for them: each word of a name of theirs, titles left out. */
  const formsOf = (name) => {
    const e = idOf.get(name) ? regGet(reg, idOf.get(name)) : null;
    const texts = [name, ...(e ? [e.name, ...e.aliases.map((a) => a.text)] : [])];
    return unique(texts.flatMap((x) => regTokens(x)).filter((w) => w.length >= 2));
  };
  const named = (text, names) => {
    const words = textNames(text);
    return names.filter((n) => {
      const forms = formsOf(n);
      return words.some((w) => forms.some((f) => isNameForm(w, f)));
    });
  };
  return { reg, dash, named };
}

/**
 * The words of a text that may be a name: { w (folded), k (letters of one alphabet), exact }. A capital letter marks a name; a word that
 * is also a common word ("Will you", "He rose") is one only where a name can stand. In a text with no capitals every word may be one;
 * else a small letter leaves only the name as it is written (`exact`).
 */
function textNames(text) {
  const t = String(text || "");
  const out = [];
  const small = !/(?<![\p{L}\p{N}])(?!I(?![\p{L}]))\p{Lu}/u.test(t);
  for (const m of t.matchAll(/[\p{L}\p{N}](?:[\p{L}\p{N}'’ʼ-]*[\p{L}\p{N}])?/gu)) {
    const w = regFold(m[0].replace(/['’]s$/i, ""));
    if (!w || w.includes(" ")) {
      for (const x of w.split(" ")) if (x) out.push({ w: x, k: regTranslit(x), exact: !/^\p{Lu}/u.test(m[0]) && !small });
      continue;
    }
    const capital = /^\p{Lu}/u.test(m[0]);
    if (NAMELIKE.has(w)) {
      const before = t.slice(0, m.index);
      const after = t.slice(m.index + m[0].length);
      const starts = !before.trim() || /[.!?…\n"“«*—–-]\s*$/.test(before);
      const alone = /^\s*(?:[,.!?…:;\n"”»*]|$)/.test(after);
      if (!(capital ? !starts || alone : small && starts && alone)) continue;
    }
    out.push({ w, k: regTranslit(w), exact: !capital && !small });
  }
  return out;
}

/** Is this word of the text the name `f` (folded), in any of its forms and in either alphabet? */
function isNameForm(word, f) {
  if (word.w === f) return true;
  const k = regTranslit(f);
  if (!k || !word.k) return false;
  if (word.exact) return word.k === k && f.length >= 3;
  if (word.k === k) return true;
  if (k.length < 3) return false;
  // an ending adds up to three letters ("Mark": Marka, Markovi) and may replace the last vowel or two of the name ("Anya": Anyu, Aneyu).
  // Latin text has no endings of its own, so there a short name has to stand whole: "Any" and "An" are not Anna
  const cyr = regScript(word.w) === "cyr";
  const bare = /[aeiou]$/.test(k) && (cyr || k.length > 5) ? k.slice(0, -1) : k.length > 5 ? k.slice(0, -1) : k;
  const more = word.k.length - bare.length;
  if (word.k.startsWith(bare) && more <= (bare.length < 3 ? 2 : 3) && (more > 0 || bare.length > 2)) return true;
  if (cyr && /ia$/.test(k) && word.k.startsWith(k.slice(0, -2)) && /^(?:e|ei|eiu|eu|iei|ieiu)$/.test(word.k.slice(k.length - 2))) return true;
  // the same name of another language, one letter apart (Alisa in Cyrillic and Alice)
  return regScript(word.w) !== regScript(f) && regLen(k) >= 4 && regLen(word.k) >= 4 && k[0] === word.k[0] && regWithin1(k, word.k);
}

/** The player's words this turn is about: the new line, else the last one they wrote before the reply being written. */
function playerWords(line, turn) {
  if ((turn.op === "send" || !turn.op) && turn.fresh !== false && str(turn.userText)) return str(turn.userText);
  const at = (turn.op === "swipe" || turn.op === "continue") && turn.targetId ? line.findIndex((l) => l.msg.id === turn.targetId) : -1;
  const last = (at >= 0 ? line.slice(0, at) : line).filter((l) => l.msg.role === "user" && str(l.msg.text)).slice(-1)[0];
  return last ? str(last.msg.text) : str(turn.userText);
}

/** In a narrator chat: who this turn is about (named by the user, or on the receiving end last turn). */
function aboutNow(present, named, snap) {
  const touched = arr(snap.events).map((e) => e.to).filter((n) => present.includes(n));
  return unique([...named, ...touched]);
}

/** The snapshot that stands for the story just before the reply being written. */
export function snapshotFor(state, line, turn) {
  const keys = line.map((l) => l.key);
  let end = keys.length;
  if ((turn.op === "swipe" || turn.op === "continue") && turn.targetId) {
    const at = line.findIndex((l) => l.msg.id === turn.targetId);
    if (at >= 0) end = at;
  }
  let i = nearestSnapshot(state, keys, end);
  // swipes are numbered: with the first one deleted, the second takes its number and would get its mood, notes and vows (#701).
  // The next reading drops what no longer stands; until then the reading before it is told, with its age
  while (i >= 0 && str(state.snapshots[keys[i]].head) && !sameHead(state.snapshots[keys[i]].head, line[i].msg)) i = nearestSnapshot(state, keys, i);
  if (i >= 0) return { key: keys[i], snap: state.snapshots[keys[i]], keys: keys.slice(0, i + 1) };
  // no snapshot of its own yet: a chat that continues another stands on the state it carried
  const carried = activeInherit(state);
  return carried ? { key: INHERIT_KEY, snap: carried.snap, keys: [] } : null;
}

/**
 * What a character learned about the user. The notebook is a sample: old notes move to Litopys, the budget cuts some, and the card
 * and the story record hold the rest, so the line never says what the character does NOT know (#697: it stood next to the user's line
 * and denied what Litopys said above it). The guard against knowing too much is a rule that is always true: the rest comes only from
 * the card, the character's own memories and the story.
 * `soft` = this chat continues another one and its Dashboard was not built on that chat (linked late): "never heard the name" is
 * only what it saw in this chat's own turns, so it is left out. `close` = the two have long known each other.
 */
function knowsLine(name, user, notes, nameEntry, pr, soft, close) {
  const saw = notes.filter((n) => n.how === "saw").map((n) => n.text);
  const heard = notes.filter((n) => n.how === "heard");
  const guess = notes.filter((n) => n.how === "guess").map((n) => n.text);
  const parts = [];
  if (saw.length) parts.push("Saw: " + saw.join("; ") + ".");
  for (const n of heard) parts.push((n.from && n.from !== "user" ? n.from : user) + " told " + pr.them + ": " + n.text + ".");
  if (guess.length) parts.push("Guesses: " + guess.join("; ") + ".");
  if (nameEntry && !nameEntry.knowsUserName && nameEntry.unsure !== true && !soft && !close) {
    parts.push((nameEntry.calls ? "Knows " + user + " only as \"" + nameEntry.calls + "\" and" : "Has") + " never heard " + user + "'s name.");
  }
  const only = "from " + pr.their + " own card, " + pr.their + " memories and what the story showed or told " + pr.them;
  if (!parts.length) return "What " + name + " knows about " + user + ": only what comes " + only + ".";
  return "What " + name + " learned about " + user + " lately (not all " + name + " knows): " + parts.join(" ") + " The rest " + name + " knows only " + only + ".";
}

// a feeling this close to neutral is not worth a phrase (the neutral band of bandOf)
function feelingsLine(c, user, who) {
  if (DISPOSITION.every((s) => !c.stats[s])) return "no history yet";
  const felt = DISPOSITION.map((s) => tierPhrase(s, c.stats[s], who)).filter(Boolean);
  return felt.length ? felt.join("; ") : "no strong feelings yet";
}

/**
 * How many replies the story has gone on since this state was read (#697): the sensor failed or is still reading, Manual mode, the
 * second speaker of a group turn, or Continue, whose own text is newer than the state before it. 0 = the state is of the last reply.
 */
export function repliesBehind(line, at, turn) {
  const target = (turn.op === "swipe" || turn.op === "continue") && turn.targetId ? line.findIndex((l) => l.msg.id === turn.targetId) : -1;
  const end = target < 0 ? line.length : turn.op === "continue" ? target + 1 : target;
  const from = at.key === INHERIT_KEY ? 0 : line.findIndex((l) => l.key === at.key) + 1;
  return line.slice(from, end).filter((l) => l.msg.role === "char" && l.msg.hidden !== true && !(at.key === INHERIT_KEY && l.msg.greeting === true)).length;
}

/** The age in words (the insert has no digits of its own), or "" for a state of the last reply. */
const ageWords = (n) => (!(n > 0) ? "" : n === 1 ? "one reply ago" : n < 5 ? "a few replies ago" : "many replies ago");

/**
 * A mood with no news for this many readings is no longer told as the mood now. A snapshot from before `moodTurn` keeps telling it.
 * One reply behind (the second speaker of a group turn, Continue) the mood and the places are still worth telling, with their age;
 * further back they say more about an old scene than about this one.
 */
const MOOD_TURNS = 3;
const moodNow = (snap, c, behind) => (!c.mood || behind > 1 || (Number.isFinite(c.moodTurn) && (Number(snap.turn) || 0) - c.moodTurn + behind > MOOD_TURNS) ? "" : c.mood);

/** Day, place and who is there: once, above the characters. */
function sceneLine(snap, user, cal, prevClock, behind, left) {
  const where = [snap.clock && snap.clock.place, snap.clock && snap.clock.weather].filter(Boolean).join("; ");
  const away = (n) => snap.chars && snap.chars[n] && CONTACT_WORDS[snap.chars[n].contact];
  const here = arr(snap.present).filter((n) => !away(n));
  const far = arr(snap.present).filter(away).map((n) => n + " " + away(n));
  // a texting scene used to send nothing at all, and the model forgot the talk was remote (#16)
  // and what reaches them: one short sentence per kind of contact (#289), so a silent action is not taken as known
  const senses = [];
  for (const kind of ["text", "letter", "call", "video"]) {
    const names = arr(snap.present).filter((n) => snap.chars && snap.chars[n] && snap.chars[n].contact === kind);
    if (names.length) senses.push({ kind: kind === "letter" ? "text" : kind, names });
  }
  const merged = [];
  for (const s of senses) {
    const hit = merged.find((x) => x.kind === s.kind);
    if (hit) hit.names.push(...s.names);
    else merged.push({ kind: s.kind, names: [...s.names] });
  }
  const remote = far.length ? " Not in the same place as " + user + ", in touch from elsewhere: " + far.join(", ") + "." + merged.map((s) => " " + remoteSenses(s.kind, s.names, user)).join("") : "";
  // the user's character left (userGone): not listed as present, and the people here go on without them
  const gone = str(snap.userGone);
  const who = gone ? here : [user, ...here];
  const leftLine = gone
    ? " " + user + " is not in the scene (left " + gone + "). The people here go on with their own business; " + user + " comes back only when the player writes it."
    : "";
  const age = ageWords(behind);
  return "[Background, the scene: " + (age ? "as it was " + age + "; the messages after that are newer, and where they differ they are right. " : "") + dayWords(snap.clock, cal, age ? null : prevClock) + "." + (where ? " " + where + "." : "") + " Present: " + (who.length ? who.join(", ") : "nobody named") + "." + (arr(left).length ? " No longer here: " + left.join(", ") + "." : "") + leftLine + remote + "]";
}

/** The most ties the insert names (#184 P8): a handful, so a big cast costs about 60 tokens, not a roll call. */
const EDGES_MAX = 4;

/** The closeness words the reply model reads for a pair's rung (#574); "stranger" says nothing. */
const RUNG_WORDS = ["", "just met", "acquaintance", "familiar", "friend", "close", "confidant"];
/** The most people who are NOT here that a speaker's line names: a brother who is away still matters to how she acts (#574). */
const AWAY_MAX = 2;

/**
 * The words of one edge (#574): the model's role, the closeness, the model's warmth word (else warm or cold from the feeling, when it is
 * clear), and the ties. A word is said once, whatever its case ("sibling" as a role and as a tie). Words only, never a number.
 */
function edgeWords(e) {
  const rung = Number.isInteger(e.rung) ? e.rung : 0;
  const warmth = str(e.warmth);
  const feel = Number.isFinite(e.feel) ? e.feel : 0;
  const tone = warmth ? "" : feel >= 10 ? "warm" : feel <= -10 ? "cold" : "";
  const ties = arr(e.ties).map((t) => (isObj(t) ? str(t.label) || str(t.type) : ""));
  const seen = new Set();
  return [str(e.role), RUNG_WORDS[rung] || "", warmth, tone, ...ties].filter((w) => {
    const k = w.toLowerCase();
    if (!w || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** How much a pair matters when one side is away: ties first, then a friend or closer, then an open quarrel. 0 = not worth a line. */
function awayWeight(e) {
  const ties = arr(e.ties).length;
  const rung = Number.isInteger(e.rung) ? e.rung : 0;
  const cold = Number.isFinite(e.feel) && e.feel <= -10;
  return ties || rung >= 4 || cold ? ties * 10 + rung + (cold ? 3 : 0) + 1 : 0;
}

/**
 * How the people here stand to each other (#184 P8, #574): the edges between two characters who are not the user, as words: the model's
 * role and warmth, and now also the closeness, the warm or cold of the feeling, and the ties. Only ties between two people who are in the
 * scene and still on the Dashboard. With a speaker, only the ties that speaker is part of (what a character feels about a third pair is not
 * theirs to know) and, in the room that is left, the speaker's OWN side towards up to two people who are not here but matter (a tie, a friend
 * or closer, an open quarrel); without one (a narrator voicing everyone) the ties of the people this turn is about come first.
 * Returns "" when there is nothing to say.
 */
export function edgesLine(snap, present, speaker, focus) {
  const here = new Set(arr(present));
  const all = arr(snap && snap.edges).filter((e) => isObj(e));
  const rows = all.filter((e) => here.has(e.from) && here.has(e.to) && edgeWords(e).length);
  const mine = speaker ? rows.filter((e) => e.from === speaker || e.to === speaker) : rows;
  const about = new Set(arr(focus));
  const ranked = speaker ? mine : [...mine.filter((e) => about.has(e.from) || about.has(e.to)), ...mine.filter((e) => !about.has(e.from) && !about.has(e.to))];
  const lines = ranked.slice(0, EDGES_MAX).map((e) => e.from + " to " + e.to + ": " + edgeWords(e).join(", "));
  if (speaker && lines.length < EDGES_MAX) {
    const chars = isObj(snap && snap.chars) ? snap.chars : {};
    const away = all
      .filter((e) => e.from === speaker && !here.has(e.to) && ownKey(chars, e.to) && edgeWords(e).length && awayWeight(e))
      .sort((a, b) => awayWeight(b) - awayWeight(a))
      .slice(0, Math.min(AWAY_MAX, EDGES_MAX - lines.length));
    for (const e of away) lines.push(e.from + " to " + e.to + " (not here): " + edgeWords(e).join(", "));
  }
  return lines.length ? "[How they stand to each other: " + lines.join("; ") + ".]" : "";
}

/** Notes young enough for the insert: older ones are Litopys's now (pinned ones always stay). */
export function freshNotes(notebook, turn, age) {
  const now = Number(turn);
  if (!Number.isFinite(now)) return notebook;
  const out = {};
  for (const [name, list] of Object.entries(notebook || {})) {
    out[name] = arr(list).filter((n) => n.tag === "pinned" || !Number.isFinite(Number(n.turn)) || n.turn === null || now - Number(n.turn) < age);
  }
  return out;
}

/** The full block of one character. withNotes = false when it would leak. */
/** A character's notes for this scene: pinned always, then the ones the scene is about, then the important and recent ones. */
function pickNotes(list, limit, sceneText) {
  return relevantNotes(list, sceneText, limit);
}

/** A lasting condition the story has not ended. `behind` = replies after this state. */
const lastsOn = (snap, c, behind) => LASTING.test(str(c.condition)) && Number.isFinite(c.conditionTurn) && (Number(snap.turn) || 0) - c.conditionTurn + (behind || 0) < CONDITION_TURNS;

function characterBlock(ctx, name, withNotes, limit) {
  const { snap, user } = ctx;
  const c = snap.chars[name];
  const soul = soulWith(ctx.souls, ctx.reg, name);
  const pr = pronounsOf(soul);
  const who = { user, their: pr.their, self: pr.self };
  // a state the story has left behind (#697), or of one who is not in the scene now (#699): what holds for long stays, what passes in a turn is left out
  const away = ctx.away === name;
  const age = away ? "when last in the scene" : ageWords(ctx.behind);
  const shown = name + (ctx.alsoCalled && ctx.focusOne === name ? " (" + ctx.alsoCalled + ")" : "");
  const lines = [age ? "[How " + shown + " was " + age + (away ? " (not in it now: the newest messages say why):" : " (the newer messages come first):") : "[How " + shown + " is right now:"];
  if (CONTACT_WORDS[c.contact]) lines.push("Not in the same place as " + user + ": they talk " + CONTACT_WORDS[c.contact] + ".");
  const hostile = hostilityWords(c.hostility);
  const bases = pulseBases(soul);
  // the bond first (the constellation, said short), with what has been rising or falling lately; then the five feelings
  const closeBy = isObj(c.pulse) && pulseBand(c.pulse.arousal, bases.arousal) !== "low";
  const bond = bondLine(c.stats, c.cls, user, trendTails(typeof ctx.trailOf === "function" ? ctx.trailOf(name) : [], { user }, closeBy), familiarityOf(c, soul));
  if (bond && ctx.bondOn !== false) lines.push(bond);
  lines.push("Toward " + user + ": " + feelingsLine(c, user, who) + (hostile ? "; " + hostile : "") + ".");
  const pulse = age ? [] : PULSE.map((p) => PULSE_BANDS[p][pulseBand(c.pulse[p], bases[p])]).filter(Boolean);
  // snapshots from before `fresh` existed count every field as fresh
  const isFresh = (f) => !age && (!Array.isArray(c.fresh) || c.fresh.includes(f));
  const mood = !away && moodNow(snap, c, ctx.behind) ? "Mood: " + c.mood + (c.moodWas && isFresh("mood") ? ", shifting from " + c.moodWas : "") + "." : "";
  if (mood || pulse.length) lines.push([mood, pulse.length ? cap1(pulse.join("; ")) + "." : ""].filter(Boolean).join(" "));
  // body, clothes and hands only when seen this turn: a stale detail gets retold forever
  const body = [
    // a wound, an illness or sleep is told while it lasts (#700)
    c.condition && (isFresh("condition") ? "Body: " + c.condition + "." : lastsOn(snap, c, ctx.behind) && "Body, from before: " + c.condition + "."),
    // clothes stay in the insert after the turn they were seen: the story model drifted (colour, fabric) when they dropped out (#185)
    c.outfit && (age ? "Last seen wearing: " : isFresh("outfit") ? "Wearing: " : "Still wearing: ") + c.outfit + ".",
    c.holding && isFresh("holding") && "Holding: " + c.holding + ".",
    // a goal carried from an old turn kept a character repeating it ("close ranks!")
    c.goal && isFresh("goal") && "Wants: " + c.goal + ".",
  ].filter(Boolean);
  if (body.length) lines.push(body.join(" "));
  if (withNotes) {
    const notes = pickNotes(arr(ctx.notebook[name]), limit === undefined ? NOTE_LIMIT : limit, ctx.sceneText);
    const nameEntry = arr(ctx.names[name]).slice(-1)[0];
    const known = knowsLine(name, user, notes, nameEntry, pr, ctx.soft, familiarityOf(c, soul) >= FAMILIARITY_BANDS.known);
    if (known) lines.push(known);
  }
  // the form of address, when the character knows the name and uses another word
  const asked = arr(ctx.names[name]).slice(-1)[0];
  if (asked && asked.knowsUserName && str(asked.calls) && str(asked.calls).toLowerCase() !== str(user).toLowerCase()) lines.push("Calls " + user + " \"" + cut(str(asked.calls), 100) + "\".");
  // the fixed temperament of the soul (traits and spectra), so the story model sees who this is, not only the numbers
  const temper = temperamentLine(soul);
  if (temper) lines.push(temper);
  if (soul && str(soul.coping)) lines.push("Under strain: " + cut(promptText(expandNames(str(soul.coping), user, name), user), 200).replace(/[.\s]+$/, "") + ".");
  lines.push("]");
  return lines.join("\n");
}

/**
 * Where everyone stands, what lies around, the clothes of those who have no full block, and a request to describe
 * the clothing of a focus character the Dashboard has none for (#185). "" when there is nothing to say.
 */
// turns without the story showing a character's clothes before the writer is asked to (#236); layout.clothesEvery in the config changes it, 0 turns it off
const CLOTHES_EVERY = 6;
// readings the hands of someone in the scene are told after they were last seen (#701)
const HELD_TURNS = 3;
// readings in a row the writer is asked to describe clothes nobody has described; after that once in clothesEvery (#701: it was every turn)
const CLOTHES_ASKS = 2;
export function layoutBlock(ctx, present, focus) {
  // positions and things speak of this moment: one reply old they carry their age, older they are left out (#697)
  if (ctx.behind > 1) return "";
  const { snap, user } = ctx;
  const lay = isObj(snap.layout) ? snap.layout : {};
  const rows = [];
  for (const n of present.slice(0, 8)) {
    const c = snap.chars[n];
    if (!c || CONTACT_WORDS[c.contact]) continue;
    const bits = [c.at];
    if (!focus.includes(n)) bits.push(c.outfit && "wearing " + c.outfit, c.holding && (!Number.isFinite(c.heldTurn) || (snap.turn || 0) - c.heldTurn < HELD_TURNS) && "holding " + c.holding);
    const text = bits.filter(Boolean).join("; ");
    if (text) rows.push(n + ": " + text + ".");
  }
  if (lay.userAt) rows.push(user + ": " + lay.userAt + ".");
  const objects = arr(lay.objects).filter((o) => isObj(o) && str(o.item));
  if (objects.length) rows.push("Objects: " + objects.map(objectText).join("; ") + ".");
  // clothes the story has not shown for a while (#236): one or two characters, gently, once the Dashboard knows what they wear
  const every = isObj(ctx.layoutCfg) && Number.isFinite(ctx.layoutCfg.clothesEvery) ? ctx.layoutCfg.clothesEvery : CLOTHES_EVERY;
  // the turn someone came into the story without clothes is their shownTurn, so the request counts from there
  const askNow = (c) => {
    const since = Number.isFinite(c.shownTurn) ? (snap.turn || 0) - c.shownTurn : 0;
    return since < CLOTHES_ASKS || (every > 0 && since % every === 0);
  };
  const bare = focus.filter((n) => present.includes(n) && snap.chars[n] && !CONTACT_WORDS[snap.chars[n].contact] && !snap.chars[n].outfit && !snap.chars[n].outfitSet && askNow(snap.chars[n])).slice(0, 3);
  const stale = every > 0
    ? present
        .filter((n) => {
          const c = snap.chars[n];
          return c && !CONTACT_WORDS[c.contact] && !bare.includes(n) && itemsOf(c).some((i) => i.kind === "wear") && Number.isFinite(c.shownTurn) && (snap.turn || 0) - c.shownTurn >= every;
        })
        .sort((a, b) => snap.chars[a].shownTurn - snap.chars[b].shownTurn)
        .slice(0, 2)
    : [];
  const staleText = stale.length ? (stale.length === 1 ? stale[0] + "'s clothing" : stale[0] + "'s and " + stale[1] + "'s clothing") + " has not come up in the story for a while: mention " + (stale.length === 1 ? "it" : "it for one of them") + " briefly and naturally in this reply, only where it fits." : "";
  // the reply after this state may have shown the clothes already
  const askText = ctx.behind > 0 ? "" : staleText && !(bare.length) ? staleText : bare.length === 1 ? bare[0] + "'s clothing is not described yet: describe it briefly and naturally in this reply." : bare.length ? "The clothing of " + bare.slice(0, -1).join(", ") + " and " + bare[bare.length - 1] + " is not described yet: describe it briefly and naturally in this reply." : "";
  if (!rows.length && !askText) return "";
  const head = rows.length ? "[Where things stand" + (ctx.behind > 0 ? ", as of " + ageWords(ctx.behind) + " (the newer message comes first)" : "") + ". This is background: keep to it unless the story moves things, and do not retell it." : "[";
  return head + (rows.length ? "\n" + rows.join("\n") : "") + (askText ? "\n" + askText : "") + "]";
}

function compactLine(ctx, name) {
  const c = ctx.snap.chars[name];
  const mood = moodNow(ctx.snap, c, ctx.behind);
  // one line has room for what would surprise most (#701): an open enemy read "neutral", someone in love "friendly"
  const h = Number(c.hostility) || 0;
  const love = Number(c.stats.attraction) || 0;
  const fear = Number(c.stats.comfort) || 0;
  const tone = h >= 70 ? "openly hostile" : h >= 30 ? "resentful" : warmthWord(c.stats);
  const more = [h < 30 && love >= 40 && "drawn to them", fear <= -40 && "on edge near them"].filter(Boolean).join(" and ");
  return name + ": " + tone + " toward " + ctx.user + (more ? " (" + more + ")" : "") + (mood ? ", " + mood : "") + ".";
}

/** A thought is fresh while it is written (with its turn) and fewer than thoughtTurns turns old; `behind` = replies after this state (#697). */
export function thoughtFreshOf(snap, c, cfg, behind = 0) {
  if (!isObj(c) || !str(c.thought) || !Number.isFinite(c.thoughtTurn)) return false;
  return (Number(snap && snap.turn) || 0) - c.thoughtTurn + behind < thoughtTurnsOf(cfg);
}

/**
 * "What <name> thinks and feels (journal)" for one character, or "". ctx = { snap, user, state, keys }: the snapshot the
 * reply stands on, the player's name, the state and the active keys (the people lines come from effectiveJournal).
 * The thought only while fresh. People lines only about the player or a character present (not <name>): the player's
 * first, then the others in the order of snap.present. Over journalTokensOf(cfg) (script-aware count) the people lines
 * go from the end; the thought is never cut.
 */
export function journalBlock(ctx, name, cfg) {
  const snap = isObj(ctx.snap) ? ctx.snap : {};
  const user = str(ctx.user);
  const me = user.toLowerCase();
  const c = isObj(snap.chars) ? snap.chars[name] : null;
  const thought = thoughtFreshOf(snap, c, cfg, ctx.behind || 0) ? str(c.thought) : "";
  const eff = arr(effectiveJournal(ctx.state, ctx.keys)[name]);
  const lineAbout = (who) => eff.find((l) => l.about.toLowerCase() === who.toLowerCase());
  const people = [];
  const player = me ? lineAbout(user) : null;
  if (player) people.push({ who: user, text: player.text });
  for (const other of unique(arr(snap.present).map((n) => str(n)).filter(Boolean))) {
    if (other === name || other.toLowerCase() === me) continue;
    const l = lineAbout(other);
    if (l) people.push({ who: other, text: l.text });
  }
  const head = "[What " + name + " thinks and feels (journal): their own view, in their own words. Let it colour what they do; never quote it.";
  const build = (k) => {
    const rows = [head];
    if (thought) rows.push((ctx.behind > 0 ? cap1(ageWords(ctx.behind)) : "Right now") + ": " + thought);
    for (const p of people.slice(0, k)) rows.push("About " + p.who + ": " + promptText(p.text, user));
    return rows.join("\n") + "]";
  };
  const budget = journalTokensOf(cfg);
  let k = people.length;
  let text = build(k);
  while (k > 0 && estimateTokensScript(text) > budget) text = build(--k);
  if (!thought && k === 0) return "";
  return text;
}

/**
 * The insert for one reply, or null. turn = {op, speakerName, targetId, userText, recent?}.
 * Returns { text, tokens, focus, notebookOf, key }.
 */
/**
 * Who still takes a lie as true (#184 P4): the listeners it was told to, less the ones who learned the truth. An
 * exposure counts while the snapshot that wrote it is on the line (a rewound reply brings the belief back); the
 * user's own "knows the truth now" lives in the edit overlay (`e.exposed`).
 */
export function believersOf(s, speaker, keys, e) {
  if (!isObj(s) || (e && e.lie === false)) return [];
  const heardBy = Array.isArray(s.heardBy) ? s.heardBy : e && e.lie === true && Array.isArray(e.heardBy) ? e.heardBy : null;
  if (!heardBy) return [];
  const on = keySet(keys);
  const gone = new Set();
  for (const x of arr(s.exposed)) if (isObj(x) && str(x.who) && (x.by === undefined || on.has(x.by))) gone.add(str(x.who));
  for (const w of arr(e && e.exposed)) gone.add(str(w));
  return unique(arr(heardBy).map(str).filter((n) => n && n !== speaker && !gone.has(n)));
}

/** What the characters said as it counts: the active entries with the user's edits, the ones the user removed left out. A lie carries `believers`. */
export function effectiveSaid(state, keys, ov) {
  const edits = isObj(ov && ov.edits) ? ov.edits : {};
  const out = {};
  for (const [name, list] of Object.entries(activeSaid(state, keys))) {
    for (const s of arr(list)) {
      const e = isObj(edits[s.id]) ? edits[s.id] : null;
      if (e && e.retired === true) continue;
      const text = e && str(e.text) ? cut(str(e.text), 300) : s.text;
      // "this was a lie" / "not a lie" (#184 P4): the user's word over the sensor's, kept in the edit overlay
      const asLie = e && e.lie === true && s.kind !== "lie" ? { kind: "lie", hidden: true, userLie: true } : e && e.lie === false && s.kind === "lie" ? { kind: "other", hidden: false, notLie: true } : null;
      const believers = believersOf(s, name, keys, e);
      const extra = believers.length || Array.isArray(s.heardBy) || (e && e.lie === true && Array.isArray(e.heardBy)) ? { believers } : null;
      listIn(out, name).push(text === s.text && !extra && !asLie ? s : { ...s, ...asLie, ...extra, ...(text === s.text ? {} : { text, edited: true }) });
    }
  }
  return out;
}

/** What the user removed, to bring back. */
export function removedSaid(state, keys, ov) {
  const edits = isObj(ov && ov.edits) ? ov.edits : {};
  const out = {};
  for (const [name, list] of Object.entries(activeBySrc(state.said, keys))) {
    for (const s of arr(list)) if (isObj(edits[s.id]) && edits[s.id].retired === true) listIn(out, name).push(s);
  }
  return out;
}

const SAID_TOKENS = 120;
const SAID_KEEP = 4;
const BELIEF_KEEP = 2;
const SAID_LABEL = { vow: "vow", promise: "promise", threat: "threat", confession: "confession", secret: "secret revealed", order: "order", refusal: "refusal", lie: "a lie they told", other: "said" };

/**
 * "What <name> has said, and is held to" for the characters whose notebook shows: the newest few, one line
 * each holder, the oldest dropped first until it fits. A hidden lie goes in too (the character knows what
 * they said); hiding is only for the user's eyes. Empty when there is nothing.
 */
export function saidBlock(state, keys, holders, maxTokens, ov) {
  const live = effectiveSaid(state, keys, ov);
  // what each listener was told in a lie and still takes as true (#184 P4); the liar's own line says it was a lie
  const told = {};
  for (const [liar, list] of Object.entries(live)) {
    for (const s of arr(list)) for (const b of arr(s.believers)) if (b !== liar) listIn(told, b).push({ liar, text: s.text });
  }
  const lines = [];
  for (const name of holders) {
    const items = arr(live[name]).slice(-SAID_KEEP);
    const line = (list) => "[What " + name + " has said, and is held to: " + list.map((s) => SAID_LABEL[s.kind] + " “" + promptText(s.text, "") + "”").join("; ") + ".]";
    let list = items;
    while (list.length > 1 && estimateTokens(line(list)) > maxTokens) list = list.slice(1);
    if (list.length) lines.push(line(list));
    const believed = (l) => "[" + name + " was told by " + l.map((b) => b.liar + ": “" + promptText(b.text, "") + "”").join("; ") + ". " + name + " has no reason to doubt it unless the story shows otherwise.]";
    let heard = arr(told[name]).slice(-BELIEF_KEEP);
    while (heard.length > 1 && estimateTokens(believed(heard)) > maxTokens) heard = heard.slice(1);
    if (heard.length) lines.push(believed(heard));
  }
  return lines.join("\n");
}

/** The player's lines after the newest snapshot, up to the reply being written: the texts the sensor has not read yet. */
function unsensedUserText(line, at, turn) {
  const end = (turn.op === "swipe" || turn.op === "continue") && turn.targetId ? line.findIndex((l) => l.msg.id === turn.targetId) : -1;
  const upto = end >= 0 ? end : line.length;
  const from = at.key === INHERIT_KEY ? 0 : line.findIndex((l) => l.key === at.key) + 1;
  const texts = line.slice(Math.max(0, from), upto).filter((l) => l.msg.role === "user").map((l) => str(l.msg.text)).filter(Boolean).slice(-3);
  // a new line the chat file does not hold yet is the request's own. An empty send has none: the request's last user line was read
  // long ago, and its "two hours later" would pass again with every such send (#698)
  const text = str(turn.userText);
  const old = turn.fresh === false || line.slice(0, Math.max(0, from)).some((l) => l.msg.role === "user" && str(l.msg.text) && str(l.msg.text) === text);
  if (!texts.length && turn.op === "send" && text && !old) texts.push(text);
  return texts;
}

/**
 * The snapshot the scene line is written from: the newest one, with its clock moved by what the player's unread line says about
 * time ("an hour later", "the next day at 9:30"). Only the clock changes, and only for this prompt: the sensor reads the line after
 * the reply and keeps or corrects it. Without it the story model wrote against a clock the player's own words already contradicted.
 */
function provisionalClock(snap, line, at, turn) {
  const prev = isObj(snap.clock) ? snap.clock : null;
  const hint = settleHint(prev, readTimeWords(unsensedUserText(line, at, turn)));
  if (!hint.hits.length) return snap;
  return { ...snap, clock: advanceClock(prev, withTimeHints({}, prev, hint), "send", hint) };
}

// ---------- the reply: a character's own plans (#573) ----------
/** The most tokens one person's plans take in the reply prompt; the reserve row is this times the people shown (AGENDA_SHOWN). */
export const AGENDA_BLOCK_TOKENS = 120;
/** People shown: up to three the turn is about, or up to six when the setting says everyone present. */
export const agendaShownOf = (cfg) => (agendaScopeOf(cfg) === "present" ? 6 : 3);
const AGENDA_HORIZON_WORDS = { today: "today", week: "this week", arc: "long-term" };
const AGENDA_RANK = { today: 0, week: 1, arc: 2 };

/**
 * "[Own plans: Aria wants ...]" for each of `names`: the lead plan (today, then this week, then long-term), with its next step and what finishes it;
 * while the user's character is away (`snap.userGone`) every open plan, and a line that the people here follow their own plans.
 * Only a plan marked as about the user's character may be told as about them. Each person is cut to AGENDA_BLOCK_TOKENS. Empty when nobody has a plan.
 */
export function agendaBlock(snap, user, names, cfg) {
  const agenda = isObj(snap && snap.agenda) ? snap.agenda : {};
  const away = !!str(snap && snap.userGone);
  const lines = [];
  for (const name of arr(names)) {
    // a stuck plan waits for the player and stays out of the story: told every turn, it is what kept itself alive
    const open = arr(agenda[name]).filter((t) => isObj(t) && t.status === "open" && str(t.text) && !t.stuck).sort((a, b) => (AGENDA_RANK[a.horizon] ?? 1) - (AGENDA_RANK[b.horizon] ?? 1) || (num(a.born) || 0) - (num(b.born) || 0));
    if (!open.length) continue;
    const one = (t) => str(t.text).replace(/[.!?]+$/, "") + " (" + AGENDA_HORIZON_WORDS[t.horizon] + (t.involvesUser ? ", about " + user : "") + ")" + (str(t.step) ? "; next step: " + str(t.step).replace(/[.!?]+$/, "") : "") + (str(t.doneWhen) ? "; done when: " + str(t.doneWhen).replace(/[.!?]+$/, "") : "");
    const line = (list) => "[Own plans: " + name + " wants " + list.map(one).join(" | also ") + ".]";
    let list = away ? open : open.slice(0, 1);
    while (list.length > 1 && estimateTokens(line(list)) > AGENDA_BLOCK_TOKENS) list = list.slice(0, -1);
    let text = line(list);
    if (estimateTokens(text) > AGENDA_BLOCK_TOKENS) text = text.slice(0, AGENDA_BLOCK_TOKENS * 3) + "...]";
    lines.push(text);
  }
  if (!lines.length) return "";
  if (away) lines.push("[The people here follow their own plans while " + user + " is away.]");
  return lines.join("\n");
}

/** Replies a chat may have while its cards still say how things stand: the sensor reads the first one, and may miss once or twice. */
const START_REPLIES = 3;

/**
 * The insert before the Dashboard has read anything (the first reply, or the first few when the sensor failed): what the cards
 * themselves say about where everyone stands. The bond and the feelings a soul starts with, how well the character knows the player,
 * and the pairs the cards state. By code, in memory: no model call, nothing saved, and no claim about the scene, the clock or the
 * mood, which nobody has read yet. Null when the cards say nothing, when the story is past its start, and when it continues
 * another chat (the cards are older than that story).
 */
function startInsert(fsx, chatId, chat, state, line, turn, cfg) {
  let end = line.length;
  if ((turn.op === "swipe" || turn.op === "continue") && turn.targetId) {
    const at = line.findIndex((l) => l.msg.id === turn.targetId);
    if (at >= 0) end = at;
  }
  const before = line.slice(0, end).map((l) => l.msg);
  if (before.filter((m) => m.role === "char" && m.greeting !== true).length >= START_REPLIES || linkedFrom(fsx, chatId)) return null;
  const { souls, members } = chatCharacters(fsx, chat.meta);
  const user = userNameOf(fsx, chat.meta);
  const userNames = userNamesOf(fsx, chat);
  // a registry and a state of its own: names are resolved the way the first snapshot will resolve them, and thrown away
  const ctx = { fsx, chatId, meta: chat.meta, state: JSON.parse(JSON.stringify(state)), souls, userName: user, userNames: userNames.length ? userNames : [user], base: null };
  const gone = new Set(removedOf(state).map((n) => str(n).toLowerCase()));
  const chars = {};
  for (const n of [...members.map((m) => str(m.card.name)), ...Object.keys(souls)]) {
    const name = knownPerson(ctx, n);
    if (name && !gone.has(name.toLowerCase()) && !isUserName(ctx, name) && !chars[name]) chars[name] = { ...startChar(soulOf(souls, name), classOf(soulOf(souls, name))), cls: classOf(soulOf(souls, name)) };
  }
  const people = Object.keys(chars);
  if (!people.length) return null;
  const group = !!chat.meta.groupId;
  const groupFile = group ? readJson(fsx, "groups/" + chat.meta.groupId + ".json", null) : null;
  const voice = turn.speakerName ? knownPerson(ctx, turn.speakerName) : null;
  const speaker = voice && chars[voice] ? voice : !group && people.length === 1 ? people[0] : null;
  // a group that cannot say who speaks gets nothing, so one member's feelings never reach another's reply
  if (!speaker && group && !(isObj(groupFile) && groupFile.generationMode === "narrator")) return null;
  // one voice for many (a narrator card or group): the people the opening or the player's words are about
  const about = [...before.slice(-3).map((m) => str(m.text)), playerWords(line, turn)].join("\n");
  const focus = speaker ? [speaker] : insertPeople(fsx, chat, chatId, state, { chars }, souls).named(about, people).slice(0, group ? GROUP_FOCUS : FULL_FOCUS);
  const rows = [];
  for (const name of focus) {
    const soul = soulOf(souls, name);
    const c = chars[name];
    const pr = pronounsOf(soul);
    const felt = DISPOSITION.map((k) => tierPhrase(k, c.stats[k], { user, their: pr.their, self: pr.self })).filter(Boolean);
    const some = DISPOSITION.some((k) => c.stats[k]);
    const bond = some && !(cfg.bond && cfg.bond.inject === false) ? bondWords(constellationOf(c.stats, c.cls).id, familiarityStart(soul, c.cls)) : "";
    // how long they have known each other, when the soul says so and the bond words do not
    const known = soulFamiliarity(soul);
    const old = !bond && known !== undefined && known >= FAMILIARITY_BANDS.known ? (known >= 80 ? "has been close to " + user + " for years" : "knows " + user + " well") : "";
    const parts = [bond ? bond.split("{user}").join(user) : old, ...felt, hostilityWords(c.hostility)].filter(Boolean);
    if (parts.length) rows.push(name + " toward " + user + ": " + parts.join("; ") + ".");
  }
  const edges = edgesLine({ edges: seedCardPairs(ctx, [], chars), chars }, people, speaker, focus);
  if (!rows.length && !edges) return null;
  const text = [rows.length ? "[Where things stand as the story begins, from the character cards; where the story itself already says otherwise, the story is right.\n" + rows.join("\n") + "]" : "", edges].filter(Boolean).join("\n");
  const tokens = estimateTokens(text);
  return { text, start: true, tokens, wanted: tokens, budget: tokens, focus, notebookOf: [], trimmed: [], notesCut: 0, notesWanted: 0, overEvenBare: false, key: null, agendaText: "", agendaTokens: 0, layoutTokens: 0, saidText: "", saidTokens: 0, journalText: "", journalTokens: 0, behind: 0 };
}

/**
 * A text of the state as it goes into the prompt (#702). The sensor, a card and the player write it, so it may hold a macro, a line break
 * or a bracket, and a "]" in a note closed the app's block: what followed read as a word of the app itself.
 */
export function promptText(v, user) {
  if (typeof v !== "string") return v;
  const t = v.indexOf("{{") >= 0 ? expandNames(v, user, "") : v;
  return /[[\]\r\n]/.test(t) ? t.replace(/\s*[\r\n]+\s*/g, " ").replace(/\[/g, "(").replace(/\]/g, ")") : t;
}
/** The same for every text of a value; the keys (names, ids) stay. */
function promptTexts(v, user) {
  if (typeof v === "string") return promptText(v, user);
  if (Array.isArray(v)) return v.map((x) => promptTexts(x, user));
  if (!isObj(v)) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = promptTexts(x, user);
  return out;
}

/** Readings the scene line still says that someone has left. */
const LEFT_TURNS = 2;

/** The members the player locked into the scene (plugins/direction keeps the file: `lock.ids`; plugins do not import each other); [] with no lock. */
function lockedNames(fsx, chatId, meta, members) {
  if (!meta || !meta.groupId) return [];
  const st = readJson(fsx, "direction/state/" + chatId + ".json", null);
  const ids = isObj(st) && isObj(st.lock) ? arr(st.lock.ids).map(String) : [];
  return members.filter((m) => ids.includes(String(m.id))).map((m) => str(m.card.name)).filter(Boolean);
}

export function buildInsert(fsx, chatId, turn, cfg) {
  if (turn.op === "impersonate") return null;
  const chat = readChat(fsx, chatId);
  if (!chat) return null;
  const { state, existed } = loadStateFor(fsx, chatId);
  const line = activeLine(chat.msgs);
  if (turn.tail) {
    const letters = (t) => str(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 30);
    const reply = line.filter((l) => l.msg.role === "char" && l.msg.hidden !== true).slice(-1)[0];
    if (reply && letters(turn.tail) && letters(reply.msg.text) === letters(turn.tail)) turn = { ...turn, fresh: false };
  }
  const at = existed ? snapshotFor(state, line, turn) : null;
  // nothing was read yet: the cards still say how everyone stands
  if (!at || !isObj(at.snap.chars)) return startInsert(fsx, chatId, chat, state, line, turn, cfg);
  const { names: cards, souls, members } = chatCharacters(fsx, chat.meta);
  // what the user removed and a second name of one soul never reach the prompt
  const snap = { ...withoutNames(at.snap, [...removedOf(state), ...notPersonsIn(state, Object.keys(at.snap.chars))]) };
  // what the player locked holds for a swipe too, whose reading before may not know it yet (#706)
  if (lockedPlaceOf(state)) snap.clock = { ...(isObj(snap.clock) ? snap.clock : {}), place: lockedPlaceOf(state) };
  const kept = lockedItemsIn(state);
  if (kept.size) snap.chars = Object.fromEntries(Object.entries(snap.chars).map(([n, c]) => [n, isObj(c) && kept.has(n) ? withLockedItems(c, kept.get(n)) : c]));
  const player = userNameOf(fsx, chat.meta);
  for (const k of ["chars", "clock", "layout", "edges", "threads", "agenda", "agreements", "userGone"]) if (snap[k] !== undefined) snap[k] = promptTexts(snap[k], player);
  const people = insertPeople(fsx, chat, chatId, state, snap, souls);
  // while the player holds the scene (the lock of Direction), its line says who is here: two lists in one prompt named different people (#701)
  const locked = lockedNames(fsx, chatId, chat.meta, members);
  if (locked.length) snap.present = unique(locked.map((n) => people.dash(n) || n));
  // the clock of the scene line: the player's newest line is in no snapshot yet (the sensor reads it after the reply)
  const clockSnap = provisionalClock(snap, line, at, turn);
  // the clock it moved from: the newest snapshot's own when the player's line moved it, else the snapshot before it
  const before = clockSnap !== snap ? snap.clock : (() => {
    const j = nearestSnapshot(state, at.keys, at.keys.length - 1);
    return j >= 0 && isObj(state.snapshots[at.keys[j]]) ? state.snapshots[at.keys[j]].clock : null;
  })();
  const behind = repliesBehind(line, at, turn);
  const overlay = loadOverlay(fsx, chatId);
  // what the player changed by hand since that reading, as the Dashboard shows it (#701): the pairs and the plans of this very reply
  {
    const target = (turn.op === "swipe" || turn.op === "continue") && turn.targetId ? line.findIndex((l) => l.msg.id === turn.targetId) : -1;
    const lineKeys = (target >= 0 ? line.slice(0, target) : line).map((l) => l.key);
    const from = at.keys.length ? lineKeys.indexOf(at.key) : -1;
    snap.edges = promptTexts(withPairChanges(snap.edges, overlay, lineKeys, from, lineKeys.length, snap.turn || 0), player);
    snap.agenda = promptTexts(effectiveAgenda(snap, overlay, lineKeys, from, snap.turn || 0), player);
  }
  const present = arr(snap.present).filter((n) => snap.chars[n]);
  const group = !!chat.meta.groupId;
  // a one-card chat whose card is in the scene is an ordinary character chat: the card speaks
  const words = playerWords(line, turn);
  const groupFile = group ? readJson(fsx, "groups/" + chat.meta.groupId + ".json", null) : null;
  const narratorGroup = isObj(groupFile) && groupFile.generationMode === "narrator";
  const cardName = !group && cards.length === 1 ? people.dash(cards[0]) : null;
  const cardSpeaks = cardName && present.includes(cardName) ? cardName : null;
  // the person the reply is written as, under the name the Dashboard keeps them by. In a group a member may answer who is not in the
  // scene (asleep, gone): their own last state, marked as such. Others' feelings never stand in for the speaker's (#699)
  const asked = people.dash(turn.speakerName);
  const away = group && !narratorGroup && asked && !present.includes(asked) ? asked : null;
  const stranger = group && !narratorGroup && !!turn.speakerName && !asked;
  const speaker = asked && present.includes(asked) ? asked : away || cardSpeaks;
  // a card renamed in the middle of a story: the block says both names
  const alsoCalled = speaker && turn.speakerName && regTranslit(turn.speakerName) !== regTranslit(speaker) && !regTokens(speaker).includes(regFold(turn.speakerName)) ? turn.speakerName : "";
  // who gets a full block: the speaker; in a narrator chat, those this turn is about (maybe nobody:
  // then everyone is one short line, which keeps the narrator from a roll call of the cast)
  const focus = speaker ? [speaker] : stranger ? [] : group ? byAttention(present, [...line.map((l) => l.msg), { text: words }], people.named).slice(0, GROUP_FOCUS) : aboutNow(present, people.named(words, present), snap).slice(0, FULL_FOCUS);
  // nobody in the scene (the user's character alone) still gets the scene line: without it the model has no clock (#207)
  // notebooks: the speaker's own; in a one-card chat (a narrator voices them all) each focus character's;
  // none when a group chat cannot say who speaks, so nothing leaks to the wrong character
  // a group in narrator mode is one voice for all of them, like a narrator card: each focus character's notebook, named (#184 P1c)
  const notesFor = speaker ? [speaker] : group ? (narratorGroup ? focus : []) : focus;
  const ctx = {
    snap,
    behind,
    reg: people.reg,
    away,
    alsoCalled,
    focusOne: speaker,
    layoutCfg: cfg.layout,
    // the bond line is on unless the config says off (a config from before it, or none, is on)
    bondOn: !(cfg.bond && cfg.bond.inject === false),
    souls,
    user: userNameOf(fsx, chat.meta),
    notebook: promptTexts(freshNotes(effectiveNotebook(state, at.keys, overlay).live, snap.turn, noteAgeOf(cfg)), player),
    names: promptTexts(activeNames(state, at.keys), player),
    // the stats of the last snapshots on the active line, oldest first: what a stat has been doing lately (trendTails)
    trailOf: (n) => at.keys.slice(-TREND_WINDOW * 3).map((k) => state.snapshots[k]).filter((x) => isObj(x) && isObj(x.chars) && isObj(x.chars[n]) && isObj(x.chars[n].stats)).slice(-TREND_WINDOW).map((x) => x.chars[n].stats),
    // linked to an earlier chat but never started from it: the Dashboard cannot say what is unknown (see knowsLine)
    soft: !isObj(state.inherited) && !!linkedFrom(fsx, chatId),
    calendar: calendarOn(state, at.keys),
    // the notes follow the scene: the user's message, the newest messages, who is here
    sceneText: [words, typeof turn.recent === "string" ? turn.recent : line.slice(-3).map((m) => str(m.text)).join("\n"), ...present].join("\n"),
  };
  const rest = present.filter((n) => !focus.includes(n));
  // where the story can go: the model had nothing to pull on and the story stood still (no ids: no digits)
  // main quests first, each with its steps; then side quests. Everyday ones stay on the Dashboard (#117).
  const all = promptTexts(effectiveThreads(overlay, snap.threads, snap.turn).filter((t) => t.status === "open" && str(t.text)), player);
  const stepsOf = (id) => all.filter((t) => t.parent === id).map((t) => str(t.text));
  const open = [
    ...all.filter((t) => !t.parent && questKind(t) === "main").map((t) => str(t.text) + (stepsOf(t.id).length ? " (next steps: " + stepsOf(t.id).join("; ") + ")" : "")),
    ...all.filter((t) => !t.parent && questKind(t) === "side").map((t) => str(t.text)),
  ];
  const threads = open.length ? "[Open threads the story can move toward: " + open.join("; ") + ".]" : "";
  // maxTokens is per character block; the scene, threads and closing lines come on top
  const layoutText = cfg.layout && cfg.layout.inject === false ? "" : layoutBlock(ctx, present, focus);
  // who left in the last readings: the messages above still show them in the room, and models wrote them back in (#701)
  const leftNow = unique(at.keys.slice(-LEFT_TURNS * 3 - 1, -1).map((k) => state.snapshots[k]).filter(isObj).slice(-LEFT_TURNS).flatMap((x) => arr(x.present)))
    .filter((n) => snap.chars[n] && !present.includes(n)).slice(0, 4);
  // the ties between the people here, only where a notebook may show too: a group that cannot say who speaks gets none
  const edgesText = notesFor.length ? edgesLine(snap, present, speaker, focus) : "";
  const shared = estimateTokens(sceneLine(clockSnap, ctx.user, ctx.calendar, before, behind, leftNow) + threads + layoutText + edgesText + CLOSING);
  const budget = (Number(cfg.injection && cfg.injection.maxTokens) || 300) * Math.max(1, focus.length) + shared;
  // a character with no pinned note shows no notebook line once the limit is 0
  const hasPinned = (n) => arr(ctx.notebook[n]).some((x) => noteRank(x) === 0);
  const showsNotes = (n, notes, limit) => notes.includes(n) && (limit > 0 || hasPinned(n));
  const build = (withRest, notes, limit) => {
    const blocks = [sceneLine(clockSnap, ctx.user, ctx.calendar, before, behind, leftNow), ...focus.map((n) => characterBlock(ctx, n, showsNotes(n, notes, limit), limit))];
    if (layoutText) blocks.push(layoutText);
    if (edgesText) blocks.push(edgesText);
    if (withRest && rest.length) blocks.push((focus.length ? "Also present: " : "People here: ") + rest.map((n) => compactLine(ctx, n)).join(" "));
    if (threads) blocks.push(threads);
    blocks.push(threads ? CLOSING : CLOSING.replace("; the open threads are there to pull on", ""));
    return blocks.join("\n");
  };
  // over the user's limit: drop the others' lines first, then the notebooks; say what went
  const trimmed = [];
  const notes = notesFor;
  let limit = NOTE_LIMIT;
  let text = build(true, notes, limit);
  const wanted = estimateTokens(text);
  if (estimateTokens(text) > budget && rest.length) {
    text = build(false, notes, limit);
    trimmed.push("others");
  }
  // then notebook lines from the end of the importance order; pinned lines are never cut
  if (estimateTokens(text) > budget && notes.length) {
    while (estimateTokens(text) > budget && limit > 0) {
      limit--;
      text = build(false, notes, limit);
    }
    trimmed.push("notebooks");
  }
  // how many notebook lines the cut took, of how many the scene would have shown; the rest of the
  // notebook is untouched and comes back when a later scene is about it
  const shownAt = (lim) => notes.filter((n) => focus.includes(n) && showsNotes(n, notes, lim))
    .reduce((sum, n) => sum + pickNotes(arr(ctx.notebook[n]), lim, ctx.sceneText).length, 0);
  const notesWanted = shownAt(NOTE_LIMIT);
  const notesCut = trimmed.includes("notebooks") ? notesWanted - shownAt(limit) : 0;
  // even with every unpinned line gone it does not fit: only a bigger limit helps
  const overEvenBare = estimateTokens(text) > budget;
  // what the speakers said and are held to: its own part, outside the notebook's budget
  const saidText = cfg.said && cfg.said.inject === false ? "" : saidBlock(state, at.keys, notes.filter((n) => focus.includes(n)), SAID_TOKENS, overlay);
  // the journal: only characters whose notebook may show (notesFor: nobody in a group that cannot say who speaks), so a
  // private thought never reaches another character's reply
  const journalText = journalOnOf(cfg) && journalInjectOf(cfg)
    ? focus.filter((n) => notes.includes(n)).map((n) => journalBlock({ snap, behind, user: ctx.user, state, keys: at.keys }, n, cfg)).filter(Boolean).join("\n")
    : "";
  // a person's own plans, where the notebook may show (the same rule as the journal): the speaker's; in a narrator chat the focus people's, or everyone present
  const whose = !agendaOnOf(cfg) ? [] : speaker ? [speaker] : notesFor.length ? (agendaScopeOf(cfg) === "present" ? present : notesFor.filter((n) => focus.includes(n))) : [];
  const agendaText = whose.length ? agendaBlock(snap, ctx.user, whose.filter((n) => n !== ctx.user).slice(0, agendaShownOf(cfg)), cfg) : "";
  // #675: an agreement the clock has reached, and how a person who may walk in feels. A group member's reply gets no other person's mood
  const mw = readJson(fsx, "meanwhile/config.json", null);
  const agreementText = isObj(mw) && mw.enabled === true ? agreementsBlock(snap, clockSnap.clock, ctx.user, { userText: words, overlay, moods: !group || narratorGroup, on: agreementsOn(fsx) }) : "";
  return { text, agreementText, agendaText, agendaTokens: agendaText ? estimateTokens(agendaText) : 0, layoutTokens: layoutText ? estimateTokens(layoutText) : 0, saidText, saidTokens: saidText ? estimateTokens(saidText) : 0, journalText, journalTokens: journalText ? estimateTokensScript(journalText) : 0, tokens: estimateTokens(text), wanted, budget, trimmed, notesCut, notesWanted, overEvenBare, behind, focus, notebookOf: notes.filter((n) => focus.includes(n) && (limit > 0 || hasPinned(n))), key: at.key };
}

/**
 * Insert one system message just before the newest turn (the user's line, or the reply that
 * Continue extends): what changes every reply goes below the history, so the provider's prompt
 * cache keeps the history above it, and the user's line stays last for the notes that end it.
 * (The Litopys plugin carries the same function.)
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

/**
 * insertCeiling (Molfar.Vertep#220): the most prompt tokens the Dashboard may add to the next request of this chat: the
 * notebook and focus blocks, the "said" block and the character journal, from its own config and defaults. The engine plugin
 * reserves room for them before it trims the history; the rows and ids are the ones plugins/engine `hookInsertBreakdown` keeps
 * as its fallback (an older engine, a plugin that does not answer): change them together.
 * A group, and a narrator card, can focus FULL_FOCUS characters (maxTokens each); a card chat focuses one, or up to three when
 * the card is out of the scene, so it is reserved at two.
 */
export function insertCeiling(ctx, host) {
  const fsx = host && host.fs ? host.fs : null;
  const chatId = ctx && typeof ctx.chatId === "string" ? ctx.chatId : "";
  if (!fsx || !CHAT_ID.test(chatId)) return { ceilings: [] };
  const m = readJson(fsx, "chats/" + chatId + ".meta.json", null);
  const meta = isObj(m) ? m : {};
  const offList = isObj(meta.promptBoard) && Array.isArray(meta.promptBoard.off) ? meta.promptBoard.off.map(String) : [];
  const off = (key) => offList.includes(key);
  const cfg = loadConfig(fsx);
  const rows = [];
  if (cfg.injection.enabled === false || off("plugin:relations")) return ceilingAnswer(rows);
  const group = !!meta.groupId;
  const card = !group && CHAT_ID.test(str(meta.characterId)) ? readJson(fsx, "characters/" + meta.characterId + "/card.json", null) : null;
  const wide = group || (isObj(card) && REG_NARR.test(str(card.name)));
  const maxTokens = clamp(Math.round(num(cfg.injection.maxTokens)) || 300, 50, 2000);
  // the insert as it would be written now (#702): a scene of nine with places, quests and ties took 800 tokens beside the blocks where
  // 200 were kept, half as much again in Cyrillic, and nothing trims after this. Counted like the engine counts, with room for what the
  // player's new line adds (a time that passed, one more person). Never under the old figures: they stand for what is not known yet
  let now = null;
  try {
    now = buildInsert(fsx, chatId, { op: "send", speakerName: "", targetId: "", userText: "" }, cfg);
  } catch {}
  const taken = (text) => (text ? Math.ceil(estimateTokensScript(text) * 1.1) : 0);
  rows.push({ id: "dashboard", tokens: Math.max(maxTokens * (wide ? (group ? GROUP_FOCUS : FULL_FOCUS) : 2) + 200, now ? taken(now.text) + 60 : 0) });
  // the said block is its own part with its own fixed room
  if (!(isObj(cfg.said) && cfg.said.inject === false) && !off("plugin:said")) rows.push({ id: "dashboard said", tokens: Math.max(SAID_TOKENS, now ? taken(now.saidText) : 0) });
  // the character journal: one block per focused character, at most journal.maxTokens each
  if (journalOnOf(cfg) && journalInjectOf(cfg) && !off("plugin:journal")) rows.push({ id: "dashboard journal", tokens: journalTokensOf(cfg) * (group ? GROUP_FOCUS : FULL_FOCUS) });
  // the own plans of the people shown (#573): AGENDA_BLOCK_TOKENS each; a card chat shows the speaker, or two when the card is out of the scene. The engine's table says the same
  if (agendaOnOf(cfg)) rows.push({ id: "dashboard agenda", tokens: AGENDA_BLOCK_TOKENS * (group ? agendaShownOf(cfg) : 2) });
  // agreements and the mood of a person who comes back (#675): one part, only while Meanwhile is on. The engine's table says the same
  const mw = readJson(fsx, "meanwhile/config.json", null);
  if (isObj(mw) && mw.enabled === true) rows.push({ id: "dashboard agreements", tokens: AGREEMENT_BLOCK_TOKENS });
  return ceilingAnswer(rows);
}
/** An answer with no row would read as no answer at all (the engine drops empty ones and its plugin falls back to its table): a zero row says "asked, nothing to reserve". */
const ceilingAnswer = (rows) => ({ ceilings: rows.length ? rows : [{ id: "dashboard", tokens: 0 }] });

// ---------- the insert kept beside the reply it made (#706) ----------
// The prompt peek builds the insert anew, from today's state: it cannot show what a reply was really told, and that is the question when a
// reply goes wrong. The hook does not know the id the reply will get, so it leaves the texts as `pending` with the place in the chat they
// were made for; the first look at the chat after the reply (the reading of the reply, the next request, the panel) gives them its key.
// `dashboard/sent/<chatId>.json`: { v: 1, pending?, items: [{ key, head, at, op, cont?, parts: [{ label, text }] }] }, the newest SENT_KEPT.
function readSent(fsx, chatId) {
  const f = readJson(fsx, SENT_DIR + chatId + ".json", null);
  return { v: 1, ...(isObj(f) && isObj(f.pending) ? { pending: f.pending } : {}), items: isObj(f) ? arr(f.items).filter((i) => isObj(i) && str(i.key) && Array.isArray(i.parts)) : [] };
}

/** The reply a pending insert made, as a line entry, or null while there is none (the request failed, or the reply is not saved yet). */
function sentReply(line, p) {
  if (p.target) {
    const l = line.find((x) => String(x.msg.id) === p.target);
    if (!l) return null;
    // a continued reply is the same swipe, longer; another version is a new one at the end
    return (p.op === "continue" ? str(l.msg.text).length > (Number(p.len) || 0) : arr(l.msg.swipes).length > (Number(p.swipes) || 0) && (Number(l.msg.swipe) || 0) >= (Number(p.swipes) || 0)) ? l : null;
  }
  const after = p.after ? line.findIndex((x) => String(x.msg.id) === p.after) : -1;
  if (p.after && after < 0) return null;
  return line.slice(after + 1).find((x) => x.msg.role !== "user" && x.msg.picture !== true) || null;
}

/** Gives the pending insert its reply, when it is there. True when `sent` changed. */
function claimSent(sent, line) {
  const p = sent.pending;
  const l = p ? sentReply(line, p) : null;
  if (!l) return false;
  sent.items = [...sent.items, { key: l.key, head: headSig(l.msg, SENT_HEAD), at: Number(p.at) || 0, op: str(p.op), ...(p.op === "continue" ? { cont: true } : {}), parts: p.parts }].slice(-SENT_KEPT);
  delete sent.pending;
  return true;
}

function rememberSent(fsx, chatId, turn, parts) {
  if (turn.op === "impersonate") return;
  const chat = readChat(fsx, chatId);
  if (!chat) return;
  const line = activeLine(chat.msgs);
  const sent = readSent(fsx, chatId);
  const had = !!sent.pending;
  claimSent(sent, line);
  // a request with nothing from the Dashboard: a text left by one that failed must not go to the reply this one makes
  if (!parts.length) {
    delete sent.pending;
    if (had) fsx.write(SENT_DIR + chatId + ".json", JSON.stringify(sent));
    return;
  }
  const target = (turn.op === "swipe" || turn.op === "continue") && turn.targetId ? line.find((l) => String(l.msg.id) === String(turn.targetId)) : null;
  const newest = line[line.length - 1];
  sent.pending = {
    at: Date.now(),
    op: turn.op || "send",
    ...(target ? { target: String(target.msg.id), swipes: arr(target.msg.swipes).length || 1, len: str(target.msg.text).length } : { after: newest ? String(newest.msg.id) : "" }),
    parts: parts.map((p) => ({ label: p.label, text: cutMiddle(p.text, SENT_PART_MAX) })),
  };
  fsx.write(SENT_DIR + chatId + ".json", JSON.stringify(sent));
}

/** Called when a reply is read: its insert stops being pending. Best effort. */
function settleSent(fsx, chatId) {
  try {
    const sent = readSent(fsx, chatId);
    const chat = sent.pending ? readChat(fsx, chatId) : null;
    if (chat && claimSent(sent, activeLine(chat.msgs))) fsx.write(SENT_DIR + chatId + ".json", JSON.stringify(sent));
  } catch {}
}

/** GET /dashboard/sent?chatId&message: what the Dashboard told the model for this reply (the swipe on show), oldest first; [] when nothing is kept. */
function sentRoute(req, fsx) {
  const q = isObj(req.query) ? req.query : {};
  const chatId = str(q.chatId);
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  settleSent(fsx, chatId);
  const chat = readChat(fsx, chatId);
  const l = chat ? activeLine(chat.msgs).find((x) => String(x.msg.id) === str(q.message)) : null;
  if (!l) return ok({ items: [] });
  // swipes are numbered: with one deleted, another takes its number, so the words the reply begins with decide; an edited reply with one version is still that reply
  const mine = readSent(fsx, chatId).items.filter((i) => i.key.slice(0, i.key.lastIndexOf("#")) === String(l.msg.id));
  const same = mine.filter((i) => str(i.head) && sameHead(i.head, l.msg));
  // versions that begin alike (a header, a prefill) are told apart by their number, while the reply still has a version of that number
  const own = same.filter((i) => i.key === l.key || Number(i.key.slice(i.key.lastIndexOf("#") + 1)) >= (arr(l.msg.swipes).length || 1));
  const items = own.length ? own : same.length ? same : arr(l.msg.swipes).length <= 1 ? mine.filter((i) => i.key === l.key) : [];
  return ok({ items: items.map(({ at, cont, parts }) => ({ at, ...(cont ? { cont: true } : {}), parts })) });
}

export function llmRequest(ctx, host) {
  if (!ctx || ctx.key !== "reply") return null;
  const req = ctx.request || {};
  const chatId = String(req.sessionId || "");
  if (!CHAT_ID.test(chatId) || !Array.isArray(req.messages)) return null;
  const fsx = host && host.fs ? host.fs : null;
  if (!fsx) return null;
  const offForChat = (fsx, chatId, key) => {
    const m = readJson(fsx, "chats/" + chatId + ".meta.json", null);
    const off = m && m.promptBoard && Array.isArray(m.promptBoard.off) ? m.promptBoard.off : [];
    return off.includes(key);
  };
  if (offForChat(fsx, chatId, "plugin:relations")) {
    // only the text a failed request may have left: the next reply is not its
    try {
      const sent = readSent(fsx, chatId);
      if (sent.pending) fsx.write(SENT_DIR + chatId + ".json", JSON.stringify({ v: 1, items: sent.items }));
    } catch {}
    return null;
  }
  const fail = (what, e) => {
    try {
      host.log("dashboard " + what + ": " + (e && e.message ? e.message : String(e)));
    } catch {}
  };
  let messages = req.messages;
  let changed = false;
  let cfg = null;
  const promptSources = { parts: [] };
  const turn = turnOf(ctx);
  try {
    cfg = loadConfig(fsx);
    if (!(cfg.injection && cfg.injection.enabled === false)) {
      const insert = buildInsert(fsx, chatId, turn, cfg);
      if (insert && insert.trimmed.length) {
        // a hook's writes are its own small files (the app's data watcher ignores dashboard/)
        try {
          fsx.write(NOTICE_DIR + chatId + ".json", JSON.stringify({ at: Date.now(), trimmed: insert.trimmed, wanted: insert.wanted, budget: insert.budget, notesCut: insert.notesCut, notesWanted: insert.notesWanted, overEvenBare: insert.overEvenBare }));
        } catch {}
      } else if (insert) {
        // the notice speaks of the latest reply: one that fit drops an older cut's notice
        try {
          fsx.remove(NOTICE_DIR + chatId + ".json");
        } catch {}
      }
      if (insert) {
        messages = withTailInsert(messages, insert.text);
        promptSources.parts.push({ kind: "dashboard", label: "Relationship dashboard", text: String(insert.text || "").trim() });
        if (insert.journalText && !offForChat(fsx, chatId, "plugin:journal")) {
          messages = withTailInsert(messages, insert.journalText);
          promptSources.parts.push({ kind: "dashboard", label: "Dashboard · journal", text: String(insert.journalText).trim() });
        }
        if (insert.agendaText) {
          messages = withTailInsert(messages, insert.agendaText);
          promptSources.parts.push({ kind: "dashboard", label: "Dashboard · own plans", text: String(insert.agendaText).trim() });
        }
        if (insert.agreementText) {
          messages = withTailInsert(messages, insert.agreementText);
          promptSources.parts.push({ kind: "dashboard", label: "Dashboard · agreements", text: String(insert.agreementText).trim() });
        }
        if (insert.saidText && !offForChat(fsx, chatId, "plugin:said")) {
          messages = withTailInsert(messages, insert.saidText);
          promptSources.parts.push({ kind: "dashboard", label: "Dashboard · said", text: String(insert.saidText).trim() });
        }
        changed = true;
      }
    }
  } catch (e) {
    fail("insert", e);
  }
  // the reply this request makes keeps the texts as they went (the fast mode's own instructions are the same for every reply)
  try {
    rememberSent(fsx, chatId, turn, promptSources.parts);
  } catch (e) {
    fail("sent", e);
  }
  // fast mode: right after the insert, the note that asks for the state report at the end of the reply
  let fast = false;
  try {
    if (cfg && cfg.mode === "fast" && FAST_OPS.includes(turn.op)) {
      const fctx = fastContext(fsx, chatId, turn, cfg);
      if (fctx) {
        const fastText = fastInstructions(fctx);
        messages = withTailInsert(messages, fastText);
        promptSources.parts.push({ kind: "dashboard", label: "Dashboard · fast sensor", text: String(fastText || "").trim() });
        fast = true;
        changed = true;
      }
    }
  } catch (e) {
    fail("fast", e);
  }
  // the user asked for it explicitly: it applies even when the insert is switched off or failed above
  try {
    const note = takeNudge(fsx, chatId, turn, cfg || mergeConfig({}));
    if (note) {
      messages = withNudge(messages, note);
      promptSources.parts.push({ kind: "dashboard", label: "Dashboard · note", text: String(note || "").trim() });
      changed = true;
    }
  } catch (e) {
    fail("nudge", e);
  }
  // last of all, so it follows the nudge
  if (fast) {
    messages = withNudge(messages, FAST_REMINDER);
    promptSources.parts.push({ kind: "dashboard", label: "Dashboard · reminder", text: String(FAST_REMINDER || "").trim() });
  }
  return changed ? { messages, ...(promptSources.parts.length ? { promptSources } : {}) } : null;
}

/** Open threads (id, text) the story stands on at this turn; none without dashboard state. */
function openThreadsAt(fsx, chatId, turn) {
  const chat = readChat(fsx, chatId);
  if (!chat) return [];
  const { state, existed } = loadStateFor(fsx, chatId);
  if (!existed) return [];
  const at = snapshotFor(state, activeLine(chat.msgs), turn);
  if (!at) return [];
  return effectiveThreads(loadOverlay(fsx, chatId), at.snap.threads, at.snap.turn)
    .filter((t) => t.status === "open" && str(t.text))
    .map((t) => ({ id: String(t.id), text: cut(str(t.text), 300), kind: questKind(t), ...(t.parent ? { parent: String(t.parent) } : {}) }));
}

/** The pending nudge as stored, or null: missing, malformed or older than the limit. Never removes. */
function readNudge(fsx, chatId) {
  const n = readJson(fsx, NUDGE_DIR + chatId + ".json", null);
  if (!isObj(n) || !Number.isFinite(n.at) || Date.now() - n.at > NUDGE_TTL_MS) return null;
  return { threadId: typeof n.threadId === "string" && n.threadId ? n.threadId : null, ...(n.twist === true ? { twist: true } : {}), at: n.at };
}

/** The note for one reply. open = [{id, text}]; a picked thread that is no longer open falls back to all. */
export function nudgeText(cfg, threadId, open) {
  const picked = threadId ? open.find((t) => t.id === threadId) : null;
  // no ids, no digits from code; a trailing dot would double the one after {threads}
  const clean = (t) => t.text.replace(/[.\s]+$/, "");
  // a main quest brings its open steps; "any" means the quests that matter, not steps (they ride their main quest) or
  // everyday errands, unless nothing else is open
  const stepsOf = (t) => open.filter((x) => x.parent === t.id);
  const main = open.filter((t) => !t.parent && t.kind !== "everyday");
  const pool = main.length ? main : open;
  const named = (t) => clean(t) + (stepsOf(t).length ? " (next steps: " + stepsOf(t).map(clean).join("; ") + ")" : "");
  const where = picked ? ", pulling on this open thread: " + named(picked) : pool.length ? ", pulling on one of these open threads: " + pool.map(named).join("; ") : "";
  return promptOf("nudge", cfg).split("{threads}").join(where);
}

/** The note of "Story, move" with a twist: an event in none of the open threads. */
export function twistText(cfg) {
  return promptOf("nudgeTwist", cfg);
}

// continue extends a reply and impersonate writes the user's own line: no nudge there
// (an engine without turn labels gives "": it counts as a send)
const NUDGE_OPS = ["send", "next", "swipe", ""];

/**
 * The note for this request, or null. Applying it consumes it (removes the file): a reply that
 * fails loses it and the user arms it again, since the hook cannot see the outcome.
 */
function takeNudge(fsx, chatId, turn, cfg) {
  const file = NUDGE_DIR + chatId + ".json";
  // no file: nothing to do; a file that is damaged or too old is dropped below
  try {
    fsx.read(file);
  } catch {
    return null;
  }
  const drop = () => {
    try {
      fsx.remove(file);
    } catch {}
  };
  const n = readNudge(fsx, chatId);
  if (!n) {
    drop();
    return null;
  }
  if (!NUDGE_OPS.includes(turn.op)) return null;
  const text = n.twist ? twistText(cfg) : nudgeText(cfg, n.threadId, openThreadsAt(fsx, chatId, turn));
  drop();
  return text;
}

/** The note goes last so it weighs on this reply: onto a trailing user text, else as a message of its own. Copies only. */
function withNudge(messages, text) {
  const last = messages[messages.length - 1];
  if (last && last.role === "user" && typeof last.content === "string") return [...messages.slice(0, -1), { ...last, content: last.content + "\n\n" + text }];
  return [...messages, { role: "user", content: text }];
}

// ---------- fast mode: the sensor's report rides on the story reply ----------
// The same turns the nudge applies to. Continue extends a reply (the sensor reads it again) and impersonate writes
// the user's own line: neither carries a report.
const FAST_OPS = NUDGE_OPS;
const FAST_REMINDER = "[End this reply with the <vertep_state> tag as instructed.]";
// the sensor rules that still make sense inside a story reply: not its role, language or size lines (the note has its own)
const FAST_PARTS = ["truth", "events", "scene", "direction", "knowledge", "threads"];

function fastRules(cfg) {
  // a whole custom sensor prompt is cut at its headings; a part it lacks falls back to the default
  const own = wholeSensorCustom(cfg) ? splitSensor(cfg.sensor) : isObj(cfg.sensorParts) ? cfg.sensorParts : {};
  return journalFree(cfg, FAST_PARTS.map((key) => (typeof own[key] === "string" && own[key].trim() ? own[key] : DEFAULT_SENSOR_PARTS[key])).join("\n\n"));
}

/**
 * The system note that asks the story model for the report. ctx is what the sensor would get
 * (cast, previous state with thread and note ids), so the ids in the report match.
 */
export function fastInstructions(ctx) {
  return [
    promptOf("fast", ctx.cfg),
    fastRules(ctx.cfg),
    "Event vocabulary\n" + vocabularyText(ctx.vocab, ctx.cfg),
    "Output shape\n" + shapeFor(ctx.cfg) + "\nLeave out any key this turn gives nothing for. date: only a whole date the text states (day, month and year), never a guess.\n" + USER_GONE_RULE,
    castText(ctx),
    previousStateText(ctx),
    ...notebookTexts(ctx),
    // no Plan check here: fast mode does not carry the plans (#573)
    ...[threadCheckText(ctx)].filter(Boolean),
  ].join("\n\n");
}

/** The sensor's context for the reply about to be written: the story as it stands before it (nothing is saved for it yet). */
function fastContext(fsx, chatId, turn, cfg) {
  const chat = readChat(fsx, chatId);
  if (!chat) return null;
  const { state } = loadStateFor(fsx, chatId);
  const at = snapshotFor(state, activeLine(chat.msgs), turn);
  const overlay = loadOverlay(fsx, chatId);
  const { names, souls } = chatCharacters(fsx, chat.meta);
  const ctx = {
    fsx,
    chatId,
    meta: chat.meta,
    cfg,
    vocab: loadVocab(fsx),
    state,
    overlay,
    base: at ? { key: at.key, snap: at.snap } : null,
    // notebooks of the line up to the base: the keys after it have no snapshot yet
    line: at ? at.keys.map((key) => ({ key })) : [],
    K: null,
    resense: false,
    threads: effectiveThreads(overlay, at ? at.snap.threads : [], at ? at.snap.turn : 0),
    characters: names,
    souls,
    userName: userNameOf(fsx, chat.meta),
    userNames: userNamesOf(fsx, chat),
  };
  // read only: the registry is saved by an update, not by a look at the story
  ensureRegistry(ctx);
  return ctx;
}

/** About how many tokens fast mode adds to one reply: three characters in the scene, two open threads, the user's own event list. */
function fastTokens(cfg, vocab) {
  const names = ["Aria", "Bram", "Cora"];
  const stats = { trust: 20, comfort: 15, attraction: 5, respect: 25, affection: 10 };
  const chars = {};
  for (const n of names) chars[n] = { stats, mood: "wary, curious", holding: "a mug" };
  const snap = { turn: 6, clock: { day: 2, time: "19:40", band: "evening", place: "the tavern", weather: "rain" }, present: names, chars };
  const ctx = {
    cfg,
    vocab,
    state: emptyState("sample"),
    overlay: normalizeOverlay(null),
    base: { key: "m0#0", snap },
    line: [],
    K: null,
    resense: false,
    threads: [{ id: "t1", text: "Who took the key?", status: "open" }, { id: "t2", text: "Will Bram keep his promise?", status: "open" }],
    characters: names,
    souls: { Aria: { class: "ally", pronouns: "she" }, Bram: { class: "neutral", pronouns: "he" }, Cora: { class: "neutral", pronouns: "she" } },
    userName: "You",
  };
  return estimateTokens(fastInstructions(ctx)) + estimateTokens("\n\n" + FAST_REMINDER);
}

const readFast = (fsx, chatId) => {
  const doc = readJson(fsx, FAST_DIR + chatId + ".json", null);
  return { v: 1, entries: isObj(doc) && isObj(doc.entries) ? doc.entries : {} };
};

/** Forget one entry (the update used it or turned it down); the file goes with its last entry. */
function dropFast(fsx, chatId, key) {
  try {
    const doc = readFast(fsx, chatId);
    if (!(key in doc.entries)) return;
    delete doc.entries[key];
    if (Object.keys(doc.entries).length) fsx.write(FAST_DIR + chatId + ".json", JSON.stringify(doc));
    else fsx.remove(FAST_DIR + chatId + ".json");
  } catch {}
}

/** No entry is younger than a day (or none is left): the file is only clutter. */
const fastExpired = (doc) => !isObj(doc) || !isObj(doc.entries) || !Object.values(doc.entries).some((e) => isObj(e) && Date.now() - Number(e.at) <= FAST_TTL_MS);

/**
 * Fast mode: the report the story reply carried for the key about to be sensed, as a reply for commitUpdate,
 * or null (the sensor runs as in mode sensor). An entry is used up either way. A re-read of a changed message never uses one.
 */
function fastReply(host, ctx) {
  if (ctx.cfg.mode !== "fast" || ctx.resense) return null;
  const entry = readFast(host.fs, ctx.chatId).entries[ctx.K];
  if (!isObj(entry)) return null;
  dropFast(host.fs, ctx.chatId, ctx.K);
  // the report in a reply is about that reply and the player's line before it: with an older one unread, the sensor reads them all (#700)
  if (ctx.base && ctx.newMsgs.filter((m) => m.role !== "user").length > 1) return null;
  const body = typeof entry.body === "string" ? entry.body : "";
  if (unreadable(parseSensorText(body))) {
    try {
      host.log("dashboard fast: the state in the reply was not usable, asking the sensor");
    } catch {}
    return null;
  }
  return { text: body, model: str(entry.model), fast: true };
}

/** Names an insert can be built for: the newest snapshot of the active line, present non-compact characters first. */
function previewSpeakers(fsx, chatId) {
  const chat = readChat(fsx, chatId);
  const { state, existed } = loadStateFor(fsx, chatId);
  if (!chat || !existed) return [];
  const key = activeLine(chat.msgs).map((l) => l.key).reverse().find((k) => state.snapshots[k]);
  const carried = activeInherit(state);
  const snap = key ? state.snapshots[key] : carried ? carried.snap : null;
  if (!snap || !isObj(snap.chars)) return [];
  const chars = snap.chars;
  const first = arr(snap.present).filter((n) => chars[n] && !chars[n].compact);
  return unique([...first, ...Object.keys(chars)]);
}

/** Settings "What the model sees": the insert for a speaker as the next reply would get it. */
function previewInsert(req, fsx) {
  const chatId = String((req.query && req.query.chatId) || "");
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const speakerName = str(req.query && req.query.speaker);
  const speakers = previewSpeakers(fsx, chatId);
  const insert = buildInsert(fsx, chatId, { op: "send", speakerName, targetId: "", userText: str(req.query && req.query.text) }, loadConfig(fsx));
  if (!insert) return ok({ insert: null, speakers });
  const { state } = loadStateFor(fsx, chatId);
  const snap = state.snapshots[insert.key] || (activeInherit(state) || {}).snap || {};
  const blind = Object.values(snap.chars || {}).map((c) => str(c.blindSpot)).filter(Boolean);
  return ok({
    insert,
    speakers,
    checks: {
      // code writes no digits but the date of the scene; any others here come from story text the sensor reported
      digits: (insert.text.replace(DATE_WORDS_RE, "").replace(dateTextOf(calendarOn(state, activeLine(readChat(fsx, chatId).msgs).map((l) => l.key)), (snap.clock || {}).day) || "", "").match(/\d+/g) || []).length,
      noBlindSpot: !blind.some((b) => insert.text.includes(b)),
      notebookOf: insert.notebookOf,
    },
  });
}

// ---------- routes ----------
function readUpdate(req, host) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = String(b.chatId || "");
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const op = cut(str(b.op) || "send", 20);
  if (op === "impersonate") return ok({ ok: true, skipped: "impersonate" });
  settleSent(host.fs, chatId);
  if (parseBool(b.auto) === true && loadConfig(host.fs).mode === "manual") return ok({ ok: true, skipped: "manual" });
  const stash = isObj(req.stash) ? req.stash : {};
  const step = runUpdate(host, { chatId, op, retry: !!stash.retry, rating: stash.rating, rated: !!stash.rated, ...(isObj(stash.asked) ? { asked: stash.asked } : {}), ...(Array.isArray(stash.wear) ? { wear: stash.wear } : {}), ...(typeof stash.sensorInput === "string" ? { sensorInput: stash.sensorInput } : {}), ...(isObj(stash.leakCheck) ? { leakCheck: stash.leakCheck } : {}) });
  return step.pending ? { __llmPending: true, stash: step.pending } : step.done;
}

// ---------- routes: souls ----------
/** POST /dashboard/soul/rate: rate the main characters of one card. */
function rateRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const cardId = String(b.characterId || "");
  if (!CHAT_ID.test(cardId)) return ok({ error: "characterId required" }, 400);
  if (!isObj(readCard(fsx, cardId))) return ok({ error: "no such character" }, 404);
  const chatId = String(b.chatId || "");
  const chat = CHAT_ID.test(chatId) ? readChat(fsx, chatId) : null;
  const cfg = loadConfig(fsx);
  // names parameter: extract and clean
  const cleaned = Array.isArray(b.names) ? b.names.slice(0, 12).filter((n) => typeof n === "string").map((n) => cut(n.trim(), 60)).filter(Boolean) : [];
  const names = cleaned.length ? cleaned : undefined;
  const picked = typeof b.taskModel === "string" && /^[^\s]{1,200}$/.test(b.taskModel) ? b.taskModel : "";
  // with names, treat auto: true as not auto (the button asked for it)
  const isAuto = parseBool(b.auto) === true && !names;
  if (isAuto && !needsRating(fsx, cardId, cfg)) return ok({ skipped: true });
  // the rating that runs by itself when a chat opens is not made for an archived chat (#263)
  if (isAuto && chat && chat.meta.archived === true) return ok({ skipped: true });
  const retry = !!(isObj(req.stash) && req.stash.retry);
  const key = retry ? "soul_rate_retry" : "soul_rate";
  const r = host.llm.results[key];
  if (!r) {
    askSoul(host, cfg, cardId, chat ? chat.meta : null, key, { names, model: picked });
    return { __llmPending: true, stash: { retry, names } };
  }
  if (!retry && r.error && isRateLimit(r)) {
    askSoul(host, cfg, cardId, chat ? chat.meta : null, "soul_rate_retry", { names, model: picked });
    return { __llmPending: true, stash: { retry: true, names } };
  }
  const card = readCard(fsx, cardId);
  const fresh = draftFromReply(r);
  if (!names) return rateNow(fsx, cardId, card, fresh);
  // rating a few names never spoils the proposal that is there: a failure writes nothing
  if (fresh.error) return ok({ ok: false, error: fresh.error });
  const added = Object.keys(rekeyToCard(card, fresh, fsx, cardId).characters);
  const draft = mergeDraft(readDraft(fsx, cardId), fresh);
  const rekeyed = rekeyToCard(card, draft, fsx, cardId);
  fsx.write(draftPath(cardId), JSON.stringify(rekeyed, null, 2));
  return ok({ ok: true, added, draft: withoutSettled(card, rekeyed) });
}

/**
 * "Rate now": rates only the characters the card has no soul for. A saved soul is
 * re-rated only on request (names). A live proposal is kept and added to; a
 * failure never spoils it.
 */
function rateNow(fsx, cardId, card, fresh) {
  const old = readDraft(fsx, cardId);
  const live = old && !old.error && !old.dismissedAt && Object.keys(old.characters).length ? old : null;
  if (fresh.error) {
    if (live) return ok({ ok: false, error: fresh.error });
    fsx.write(draftPath(cardId), JSON.stringify(fresh, null, 2));
    return ok({ ok: false, draft: fresh });
  }
  const own = cardSoulsOf(card);
  const saved = Object.keys(ratedSoulsOf(card));
  const rekeyed = rekeyToCard(card, fresh, fsx, cardId);
  const keyOf = savedKeyResolver(fsx, cardId, own);
  const characters = {};
  for (const [name, soul] of Object.entries(rekeyed.characters)) if (!saved.includes(name)) characters[name] = own[name] ? overBegun(own[name], soul) : soul;
  const next = { ...rekeyed, characters };
  if (Array.isArray(rekeyed.minor)) {
    const minor = rekeyed.minor.filter((n) => !keyOf(n));
    if (minor.length) next.minor = minor;
    else delete next.minor;
  }
  const added = Object.keys(characters);
  // nothing new: a live proposal stays as it is (its author, note and time); a card with no souls
  // and no proposal still gets the file, empty or not: its note, minor and cardType, and "rated"
  if (!added.length && (live || saved.length)) return ok({ ok: true, added, draft: visibleDraft(fsx, cardId, card) });
  const merged = mergeDraft(live ? rekeyToCard(card, live, fsx, cardId) : null, next);
  fsx.write(draftPath(cardId), JSON.stringify(merged, null, 2));
  return ok({ ok: true, added, draft: withoutSettled(card, merged) });
}

/** GET returns the proposal of a card; DELETE dismisses it, or removes it once accepted. */
function draftRoute(req, fsx) {
  const q = req.query || {};
  const cardId = String(q.characterId || "");
  if (!CHAT_ID.test(cardId)) return ok({ error: "characterId required" }, 400);
  if (req.method === "GET") {
    return ok({ draft: visibleDraft(fsx, cardId, readCard(fsx, cardId)) });
  }
  const name = str(q.name);
  if (parseBool(q.accepted) === true) {
    if (name) {
      // remove only that name, as the proposal is shown: filed under the card's souls
      const old = readDraft(fsx, cardId);
      if (old && isObj(old.characters)) {
        const card = readCard(fsx, cardId);
        const rekeyed = isObj(card) ? rekeyToCard(card, old, fsx, cardId) : old;
        const low = name.toLowerCase();
        const remaining = {};
        for (const [k, soul] of Object.entries(rekeyed.characters)) if (k.toLowerCase() !== low) remaining[k] = soul;
        if (Object.keys(remaining).length === 0) {
          try {
            fsx.remove(draftPath(cardId));
          } catch {}
        } else {
          fsx.write(draftPath(cardId), JSON.stringify({ ...rekeyed, characters: remaining }, null, 2));
        }
      }
    } else {
      // remove the whole file
      try {
        fsx.remove(draftPath(cardId));
      } catch {}
    }
    return ok({ ok: true });
  }
  const old = readDraft(fsx, cardId) || {};
  const gone = { v: 1, at: old.at || Date.now(), by: old.by || "auto", characters: {}, dismissedAt: Date.now() };
  fsx.write(draftPath(cardId), JSON.stringify(gone, null, 2));
  return ok({ ok: true });
}

/** The cards whose soul proposal waits on the player: not dismissed, with names left or an error. */
function draftsRoute(fsx) {
  let files = [];
  try {
    files = fsx.list(DRAFT_DIR.slice(0, -1)).filter((f) => f.endsWith(".json"));
  } catch {
    return ok({ drafts: [] });
  }
  const drafts = [];
  for (const f of files.slice(0, 500)) {
    const cardId = f.replace(/\.json$/, "");
    if (!CHAT_ID.test(cardId)) continue;
    const card = readCard(fsx, cardId);
    // a proposal left behind by a deleted card has nothing to open: the inbox row would be a blank name
    if (!isObj(card)) continue;
    const draft = visibleDraft(fsx, cardId, card);
    if (!isObj(draft) || draft.dismissedAt) continue;
    const n = isObj(draft.characters) ? Object.keys(draft.characters).length : 0;
    const failed = typeof draft.error === "string" && draft.error !== "";
    if (n === 0 && !failed) continue;
    drafts.push({ characterId: cardId, at: Number(draft.at) || 0, n, failed });
  }
  drafts.sort((a, b) => b.at - a.at);
  return ok({ drafts });
}

const GUEST_CHATS = 30;
const GUEST_MIN_SEEN = 2;

/** Names the sensor saw in this card's chats that have no soul, and every name it saw. */
function guestsRoute(req, fsx) {
  const cardId = String((req.query && req.query.characterId) || "");
  if (!CHAT_ID.test(cardId)) return ok({ error: "characterId required" }, 400);
  const card = readCard(fsx, cardId);
  if (!isObj(card)) return ok({ error: "no such character" }, 404);
  let files = [];
  try {
    files = fsx.list("chats").filter((f) => f.endsWith(".meta.json"));
  } catch {}
  const chats = [];
  for (const f of files) {
    const id = f.replace(/\.meta\.json$/, "");
    const meta = readJson(fsx, "chats/" + f, null);
    if (CHAT_ID.test(id) && isObj(meta) && meta.characterId === cardId && !meta.groupId) chats.push({ id, meta, at: Number(meta.updatedAt) || 0 });
  }
  chats.sort((a, b) => b.at - a.at);
  const counts = new Map();
  const users = new Set();
  const chatLorebookIds = [];
  for (const { id, meta } of chats.slice(0, GUEST_CHATS)) {
    // every name the user had in that chat, a persona switched mid-chat included
    const chat = readChat(fsx, id);
    for (const user of chat ? userNamesOf(fsx, chat) : [userNameOf(fsx, meta)]) if (user !== NO_USER_NAME) users.add(user.toLowerCase());
    if (Array.isArray(meta.lorebookIds)) chatLorebookIds.push(...arr(meta.lorebookIds));
    for (const snap of Object.values(loadState(fsx, id).state.snapshots)) {
      for (const n of arr(isObj(snap) ? snap.present : [])) if (str(n)) counts.set(str(n), (counts.get(str(n)) || 0) + 1);
    }
  }
  const seen = [...counts.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  const draft = readDraft(fsx, cardId);
  const own = cardSoulsOf(card);
  addProvisional(own, draft);
  const souls = withLorebookAliases(fsx, own, [cardId], chatLorebookIds);
  const minor = [...cardMinorOf(card), ...(draft && Array.isArray(draft.minor) ? draft.minor : [])].map(nameKey).filter(Boolean);
  // one sighting is a passer-by the story named once, not a guest to rate
  const guests = seen.filter((n) => counts.get(n) >= GUEST_MIN_SEEN && !users.has(n.toLowerCase()) && !minor.includes(nameKey(n)) && !soulOf(souls, n));
  return ok({ guests, seen });
}

/** What a soul changes in play, from the same constants the physics reads. */
export function soulEffects(soul, vocab) {
  const out = [];
  if (classOf(soul) === "hostile") out.push({ kind: "hostile" });
  const shy = num(soul.traits ? soul.traits.shyness : undefined);
  if (Number.isFinite(shy) && shy > SHYNESS_BRAKE) out.push({ kind: "brake", trait: "shyness", value: shy, stats: ["trust", "comfort"], cap: 1 });
  for (const [stat, spec] of Object.entries(SPECTRUM_FOR_GAIN)) {
    const x = tilt(soul, spec);
    if (x !== 1) out.push({ kind: "gain", stat, spectrum: spec[0], value: soul.spectra[spec[0]], inverted: spec[1], x });
  }
  const harm = tilt(soul, HARM_SPECTRUM);
  if (harm !== 1) out.push({ kind: "harm", spectrum: HARM_SPECTRUM[0], value: soul.spectra[HARM_SPECTRUM[0]], x: harm });
  const bases = pulseBases(soul);
  if (bases.excitement !== 12) out.push({ kind: "base", stat: "excitement", value: bases.excitement, normal: 12, trait: "curiosity", traitValue: soul.traits.curiosity });
  if (bases.arousal !== 9) out.push({ kind: "base", stat: "arousal", value: bases.arousal, normal: 9 });
  for (const [kind, list] of [["trigger", soul.triggers], ["value", soul.values]]) {
    for (const t of arr(list)) out.push({ kind, cue: t.cue, event: t.event, stat: t.stat, x: t.x, known: !!vocab[t.event] });
  }
  return out;
}

const SERIES_TURNS = 10;

/**
 * What the dashboard UI draws, already settled for the active line: the current
 * snapshot, the one before it (change arrows), and per character the live notes,
 * name, history and the last stats. The UI never filters by src itself.
 */
/** The plans of the people who are still on the Dashboard (a removed person or a label that is no one is left out). */
function agendaViewOf(agenda, hidden, state) {
  const out = {};
  for (const [name, list] of Object.entries(agenda)) if (!hidden.includes(name) && !isNotPerson(state, name) && list.length) out[name] = list;
  return out;
}

const WORLD_PEOPLE_MAX = 40;
const NAME_PARTICLES = new Set(["of", "the", "de", "da", "di", "del", "van", "von", "der", "den", "le", "la", "al", "el", "bin", "ibn", "ap", "mac", "\u0456", "\u0442\u0430"]); // Ukrainian "and" twice, escaped: the source outside the lexicon stays English only

/**
 * A first guard against a role written as a person ("Guild courier boy", "Dwarf clerk (north gate)"): a name has every word
 * capitalised (a short particle may stay small), no brackets, five words at most. A script without capitals passes. The DM is told to skip
 * a nameless passer-by and sometimes records one anyway (seen in a real chat), so the pool does not trust the record kind alone.
 */
export function looksNamed(name) {
  const s = str(name);
  if (!s || /[()[\]]/.test(s)) return false;
  const words = s.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 5) return false;
  const body = words.filter((w) => !NAME_PARTICLES.has(w.toLowerCase()));
  return body.length > 0 && body.every((w) => w[0] === w[0].toUpperCase());
}

/**
 * Named people of the chat's World (the DM's `person` records in `world/state/<chatId>.json`) that the Dashboard does not show, by the name
 * the Dashboard would give them. The DM skips a nameless passer-by, so a record is a named person; a retired or resting one, the user and a
 * name the player removed are left out. Heavier people first (weight, else what the relation says), then the record order. Read only: the
 * Relations pool (the map, the list, "Add pair") and the pair route use it, so a pair may name someone who is not in the scene.
 */
export function worldPeopleOf(fsx, chatId, reg, state, chars, hidden) {
  const raw = fsx && CHAT_ID.test(String(chatId)) ? readJson(fsx, "world/state/" + chatId + ".json", null) : null;
  if (!isObj(raw) || !Array.isArray(raw.entities)) return [];
  const links = isObj(raw.regIds) ? raw.regIds : {};
  const taken = new Set(Object.keys(isObj(chars) ? chars : {}).map((n) => n.toLowerCase()));
  const weightOf = (e) => (Number.isFinite(e.weight) ? e.weight : e.relation === "family" ? 2 : e.relation && e.relation !== "neutral" ? 1 : 0);
  const found = [];
  arr(raw.entities).forEach((e, i) => {
    if (!isObj(e) || e.kind !== "person" || e.status === "past" || e.status === "dormant" || e.merged) return;
    const label = str(e.name);
    if (!label || !looksNamed(label)) return;
    const rec = typeof links[e.id] === "string" ? regGet(reg, links[e.id]) : null;
    const hit = rec ? null : resolveName(reg, label, "person");
    if ((rec && rec.id === "user") || (hit && hit.id === "user")) return;
    const name = rec ? shownName(reg, state, rec.id) || plainName(rec) : label;
    if (!safeKey(name) || arr(hidden).includes(name) || isNotPerson(state, name) || isUser(name)) return;
    found.push({ name, w: weightOf(e), i });
  });
  found.sort((a, b) => b.w - a.w || a.i - b.i);
  const out = [];
  for (const { name } of found) {
    const low = name.toLowerCase();
    if (taken.has(low)) continue;
    taken.add(low);
    out.push(name);
    if (out.length >= WORLD_PEOPLE_MAX) break;
  }
  return out;
}

export function stateView(fsx, chatId, state, keys, cfg) {
  const at = keys.map((k, i) => (state.snapshots[k] ? i : -1)).filter((i) => i >= 0);
  const carried = activeInherit(state);
  if (!at.length && !carried) return null;
  // no snapshot of its own yet: a chat that continues another shows the state it carried
  const idx = at.length ? at[at.length - 1] : -1;
  const key = at.length ? keys[idx] : INHERIT_KEY;
  const snap = at.length ? state.snapshots[key] : carried.snap;
  const before = nearestSnapshot(state, keys, idx);
  const prevSnap = before >= 0 ? state.snapshots[keys[before]] : null;
  const overlay = loadOverlay(fsx, chatId);
  const book = effectiveNotebook(state, keys, overlay);
  const noteItem = ({ id, text, how, from, believes, turn, tag, by, edited }) => ({
    id,
    text,
    how,
    from: from ?? null,
    ...(how === "heard" ? { believes: believes !== false } : {}),
    turn,
    tag: tag ?? null,
    ...(by === "user" ? { by: "user" } : {}),
    ...(edited ? { edited: true } : {}),
  });
  const names = activeNames(state, keys);
  const history = activeHistory(state, keys);
  const saidLive = effectiveSaid(state, keys, overlay);
  const saidGone = removedSaid(state, keys, overlay);
  const saidItem = ({ id, text, kind, hidden, turn, source, edited, believers, userLie, notLie }) => ({ id, text, kind, hidden: hidden === true, turn, source: source || "chat", ...(edited ? { edited: true } : {}), ...(userLie ? { userLie: true } : {}), ...(notLie ? { notLie: true } : {}), ...(Array.isArray(believers) && believers.length ? { believers } : {}) });
  const chat = readChat(fsx, chatId);
  const cast = chat ? chatCharacters(fsx, chat.meta) : { names: [], souls: {} };
  const souls = cast.souls;
  // the user's removals and the labels that are no people (a card title) stay off the Dashboard, whatever an older snapshot kept
  const hidden = [...removedOf(state), ...notPersonsIn(state, Object.keys(isObj(snap.chars) ? snap.chars : {}))];
  const shown = withoutNames(snap, hidden);
  const reg = regLoad(fsx, chatId, regFromOf(fsx, chatId, state));
  const recent = at.slice(-SERIES_TURNS).map((i) => state.snapshots[keys[i]]);
  // the journal as it counts: each character's people lines (the player's and the others', present or not)
  const journalLive = effectiveJournal(state, keys);
  const chars = {};
  for (const [name, c] of Object.entries(isObj(shown.chars) ? shown.chars : {})) {
    if (!isObj(c)) continue;
    const p = prevSnap && isObj(prevSnap.chars) ? prevSnap.chars[name] : null;
    const soul = soulWith(souls, reg, name);
    chars[name] = {
      ...c,
      pronouns: soul && soul.pronouns ? soul.pronouns : null,
      rated: !!soul,
      pulseBase: pulseBases(soul),
      // how well the character knows the user, 0..100 (an entry from before familiarity: the estimate)
      familiarity: Math.round(familiarityOf(c, soul || {})),
      prev: isObj(p) ? { stats: p.stats, pulse: p.pulse, hostility: p.hostility ?? null, constellation: p.constellation ?? null, outfit: p.outfit ?? null, holding: p.holding ?? null } : null,
      notebook: arr(book.live[name]).map(noteItem),
      retired: arr(book.retired[name]).map(noteItem),
      said: arr(saidLive[name]).map(saidItem),
      saidRemoved: arr(saidGone[name]).map(saidItem),
      name: arr(names[name]).slice(-1).map(({ knowsUserName, calls }) => ({ knowsUserName: !!knowsUserName, calls: calls || "" }))[0] || null,
      history: arr(history[name]).map(({ src: _src, ...line }) => line),
      series: recent.filter((s) => isObj(s.chars) && isObj(s.chars[name])).map((s) => ({ turn: s.turn, stats: s.chars[name].stats })),
      thought: str(c.thought) || null,
      thoughtTurn: Number.isFinite(c.thoughtTurn) ? c.thoughtTurn : null,
      thoughtFresh: thoughtFreshOf(snap, c, cfg),
      journal: arr(journalLive[name]).map(({ id, about, text, by, turn }) => ({ id, about, text, by, turn })),
    };
  }
  // pairs that may be one person, by the names the Dashboard shows them under (both must be on it)
  const suggest = [];
  for (const s of arr(reg.suggest)) {
    const a = shownName(reg, state, s.a);
    const b = shownName(reg, state, s.b);
    if (a && b && a !== b && chars[a] && chars[b]) suggest.push({ a, b, why: s.why });
  }
  const present = arr(shown.present).filter((n) => chars[n]);
  const order = [...present.filter((n) => !chars[n].compact), ...present.filter((n) => chars[n].compact), ...Object.keys(chars).filter((n) => !present.includes(n))];
  let insert = null;
  try {
    const built = buildInsert(fsx, chatId, { op: "send", speakerName: "", targetId: "", userText: "" }, cfg);
    if (built) insert = { tokens: built.tokens, budget: built.budget, trimmed: built.trimmed, saidTokens: built.saidTokens || 0 };
  } catch {}
  return {
    key,
    turn: snap.turn || 0,
    at: snap.at || 0,
    op: snap.op || null,
    partial: !!snap.partial,
    sensorModel: snap.sensorModel || "",
    // fast mode: the state was read from the story reply, not by a sensor call
    fast: !!snap.fast,
    // the newest message has no snapshot yet: the catch-up has not run
    // (a message hidden from the AI is never read, so it leaves nothing to catch up on)
    stale: idx !== keys.length - 1 && activeLine((readChat(fsx, chatId) || { msgs: [] }).msgs).slice(idx + 1).some((l) => l.msg.hidden !== true),
    clock: isObj(snap.clock) ? withPlaceLock(clockWithDate(snap.clock, calendarOn(state, keys)), state) : null,
    // the clock one reading before, for the Dashboard's "12:51 → 12:56": its hour and day only, null when there is none
    prevClock: (() => {
      const j = nearestSnapshot(state, keys, idx);
      const c = j >= 0 && isObj(state.snapshots[keys[j]]) ? state.snapshots[keys[j]].clock : null;
      return isObj(c) && str(c.time) ? { day: Number(c.day) || 1, time: c.time, ...(c.approx === true ? { approx: true } : {}) } : null;
    })(),
    // where the date comes from (text, today, user) and whether it is shown: the Dashboard lets the user change it
    calendar: calendarView(state, isObj(snap.clock) ? snap.clock.day : 1, keys),
    scenes: scenesOf(state, keys).map((sc) => {
      const cal = calendarOn(state, keys);
      const own = customDateOf(cal, sc.day);
      return own ? { ...sc, date: null, dateText: own.text } : { ...sc, date: dateOf(cal, sc.day) };
    }),
    present,
    order,
    events: arr(snap.events),
    threads: effectiveThreads(overlay, snap.threads, snap.turn),
    proposals: effectiveProposals(state, overlay, effectiveThreads(overlay, snap.threads, snap.turn)),
    proposalsDropped: Number(state.proposalsDropped) || 0,
    edges: withPairChanges(idx >= 0 || key === INHERIT_KEY ? snap.edges : [], overlay, keys, idx, keys.length, snap.turn || 0)
      .filter((edge) => isObj(edge) && [edge.from, edge.to].every((name) => !isUser(name) && !hidden.includes(name) && !isNotPerson(state, name))),
    chars,
    // named people of the World who are not on the Dashboard: the Relations pool takes them after `order` (#574)
    world: worldPeopleOf(fsx, chatId, reg, state, chars, hidden),
    // a person's own plans as the player sees them (#573), and the log of what the sensor and the guards did, newest first, for the lines on this chat's line
    agenda: agendaViewOf(effectiveAgenda(snap, overlay, keys, idx >= 0 ? idx : -1, snap.turn || 0), hidden, state),
    agendaLog: arr(state.agendaLog).filter((l) => isObj(l) && keys.includes(l.src)).slice().reverse().map(({ src: _src, ...line }) => line),
    agendaCfg: { on: agendaOnOf(cfg), scope: agendaScopeOf(cfg), todayTurns: agendaTodayOf(cfg), weekTurns: agendaWeekOf(cfg), stuck: agendaStuckOf(cfg), checkEvery: threadCheckOf(cfg) },
    // agreements with a date (#675): open ones without their roll, past ones with it
    agreements: { on: agreementsOn(fsx), list: agreementsView(snap, overlay, state.calendar, [...hidden, ...notPersonsIn(state, arr(snap.agreements).map((a) => str(a && a.who)))]) },
    suggest,
    usage: state.usage,
    lastError: state.lastError,
    keptOut: isObj(state.keptOut) ? state.keptOut : null,
    insert,
    insertEnabled: !(cfg.injection && cfg.injection.enabled === false),
    maxThreads: maxThreadsOf(cfg),
    limits: { main: maxMainOf(cfg), side: maxThreadsOf(cfg), steps: maxStepsOf(cfg), everyday: maxEverydayOf(cfg), everydayTurns: everydayTurnsOf(cfg), retireAfter: retireAfterOf(cfg) },
    noteAgeTurns: noteAgeOf(cfg),
    saidPerTurn: saidPerTurnOf(cfg),
    journal: { on: journalOnOf(cfg), inject: journalInjectOf(cfg), thoughtTurns: thoughtTurnsOf(cfg), maxTokens: journalTokensOf(cfg) },
    mode: cfg.mode,
    // reading only: an expired file is removed by the hook, not here
    nudge: readNudge(fsx, chatId),
  };
}

/**
 * What the Dashboard says about carrying the state of an earlier chat: null when this chat continues
 * nothing. `canSwitch` while the chat has no snapshot of its own (later the choice is made).
 */
function inheritInfo(fsx, chatId, state) {
  const was = isObj(state.inherited) && state.inherited.from ? state.inherited : null;
  const from = was ? was.from : linkedFrom(fsx, chatId);
  if (!from) return null;
  const own = Object.keys(state.snapshots).length > 0;
  return {
    from,
    title: was ? was.title || "" : str((readChat(fsx, from) || { meta: {} }).meta.title),
    on: !!was && !!activeInherit(state),
    // the user chose to start clean (an earlier chat with no Dashboard state to carry is neither on nor off)
    off: !!was && was.off === true,
    notes: was ? Number(was.notes) || 0 : 0,
    threads: was ? Number(was.threads) || 0 : 0,
    canSwitch: !own,
    // linked after the chat had read turns of its own: its Dashboard was built without the earlier chat, and can be
    // rebuilt on top of it (the chat is read again, one sensor call; the user's own notes stay)
    canRebase: own && !isObj(state.inherited) && !!endStateOf(fsx, from),
  };
}

/** The view carries the same note, so every layout of the Dashboard can show it without another prop. */
const withInherit = (view, info) => (view && info ? { ...view, inherit: info } : view);

/** POST /dashboard/inherit { chatId, on }: carry the earlier chat's state in, or start clean. Only before the chat has its own snapshot. */
function inheritRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!CHAT_ID.test(chatId) || !readChat(fsx, chatId)) return ok({ error: "no such chat" }, 400);
  const { state } = loadState(fsx, chatId);
  const own = Object.keys(state.snapshots).length > 0;
  if (own && b.rebase !== true) return ok({ error: "this chat has already started its own Dashboard" }, 409);
  if (own && b.on === false) return ok({ error: "this chat has already started its own Dashboard" }, 409);
  if (b.rebase === true) {
    if (!own) return ok({ error: "nothing to rebuild: the chat has no Dashboard of its own yet" }, 409);
    if (isObj(state.inherited)) return ok({ error: "this chat already took its start from an earlier chat" }, 409);
    const seed = buildInherit(fsx, chatId);
    if (!seed) return ok({ error: "the chat it continues has no Dashboard state to carry" }, 404);
    // the state the chat had is kept once, so a rebuild can be undone by hand
    try {
      fsx.write(REBASE_DIR + chatId + ".json", JSON.stringify(state));
    } catch {}
    // everything the messages produced is dropped and read again on top of the carried state; usage and the user's
    // own notes (dashboard/notes) are not touched
    state.snapshots = {};
    state.places = {};
    state.notebook = {};
    state.names = {};
    state.history = {};
    state.said = {};
    state.journal = {};
    state.counters = { note: 0, thread: 0, said: 0, proposal: 0, journal: 0 };
    state.proposals = [];
    state.keptOut = null;
    state.lastError = null;
    if (isObj(state.calendar) && state.calendar.src !== "user") delete state.calendar;
    applyInherit(state, seed);
    fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
    return ok({ ok: true, rebuilt: true, inherit: inheritInfo(fsx, chatId, state) });
  }
  if (b.on === false) {
    // a chat that never loaded the carried state still remembers where it came from
    if (!isObj(state.inherited)) {
      const seed = buildInherit(fsx, chatId);
      if (seed) applyInherit(state, seed);
    }
    dropInherit(state);
  } else {
    delete state.inherited;
    const seed = buildInherit(fsx, chatId);
    if (!seed) return ok({ error: "the chat it continues has no Dashboard state to carry" }, 404);
    applyInherit(state, seed);
  }
  fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  return ok({ ok: true, inherit: inheritInfo(fsx, chatId, state) });
}

/**
 * POST /dashboard/calendar { chatId, date?, custom?, present?, off? }: the user's say about the date. `custom` ({ months, weekdays?,
 * era? }) with `present` ({ y, m, d, wd? }, the date of the story's present day in it) gives the world its own calendar (#272); the
 * text never moves it, like a date the user set. `date` "YYYY-MM-DD" = the date of the
 * story's present day (the calendar is moved so that today's story day has it); `date` null = automatic again (today's
 * date, or the one the text states); `off` hides or shows the date. Answers the calendar and the clock with its date.
 */
function calendarRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 400);
  if ("date" in b && b.date !== null && !parseYmd(b.date)) return ok({ error: "date must be YYYY-MM-DD" }, 400);
  const custom = "custom" in b && b.custom !== null ? cleanCustom(b.custom) : null;
  const present = custom ? cleanCustomStart(b.present, custom) : null;
  if ("custom" in b && b.custom !== null && !custom) return ok({ error: "custom needs 1 to " + CUSTOM_LIMITS.months + " months, each with a name and 1 to " + CUSTOM_LIMITS.days + " days (at most " + CUSTOM_LIMITS.weekdays + " weekday names)" }, 400);
  if (custom && !present) return ok({ error: "present must be a year, a month number and a day that exists in the calendar" }, 400);
  const { state } = loadStateFor(fsx, chatId);
  const keys = activeLine(chat.msgs).map((l) => l.key);
  const i = nearestSnapshot(state, keys, keys.length);
  const snap = i >= 0 ? state.snapshots[keys[i]] : activeInherit(state) ? state.inherited.snap : null;
  const day = Math.max(1, Math.floor(Number(snap && snap.clock && snap.clock.day) || 1));
  const was = isObj(state.calendar) ? state.calendar : null;
  const off = typeof b.off === "boolean" ? b.off : was ? was.off === true : false;
  if (custom) state.calendar = { custom, cstart: customStartFor(custom, present, day), src: "user" };
  else if (typeof b.date === "string") state.calendar = { start: addDays(parseYmd(b.date), -(day - 1)), src: "user" };
  else if (b.date === null || b.custom === null) state.calendar = { start: addDays(localToday(), -(day - 1)), src: "today" };
  else if (!was) state.calendar = { start: addDays(localToday(), -(day - 1)), src: "today" };
  else state.calendar = { ...was };
  delete state.calendar.inherited;
  if (off) state.calendar.off = true;
  else delete state.calendar.off;
  fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  return ok({ ok: true, calendar: calendarView(state, day), date: dateOf(state.calendar, day), dateText: dateTextOf(state.calendar, day), day });
}

/**
 * POST /dashboard/clock { chatId, time?, day?, auto? } (#490): the user corrects the story clock the sensor let drift. `time`
 * "HH:MM" and `day` (a whole number from 1) change the newest reading of the chat's active line, the one the next reply's scene
 * line is built from; the next reading goes on from there (minutes move it, the sensor's own named time does not, see
 * advanceClock). The clock is marked `hand`. `auto` true alone drops the mark and keeps the value. A swipe of the reply the
 * reading belongs to takes the edit away with it. Answers the clock with its date.
 * `place` (#706) corrects the place the same way, and `placeLock` true/false keeps the scene in the place the clock then shows until it
 * is unlocked: the lock is the chat's (`state.placeLock`), so a swipe does not lose it.
 */
function clockRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 400);
  const hm = typeof b.time === "string" ? /^(\d{1,2}):(\d{2})$/.exec(b.time.trim()) : null;
  if ("time" in b && b.time !== null && !(hm && Number(hm[1]) < 24 && Number(hm[2]) < 60)) return ok({ error: "time must be HH:MM" }, 400);
  const day = "day" in b && b.day !== null ? Number(b.day) : null;
  if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= CLOCK_DAY_MAX)) return ok({ error: "day must be a whole number from 1 to " + CLOCK_DAY_MAX }, 400);
  const place = typeof b.place === "string" ? cut(b.place.replace(/\s+/g, " ").trim(), 200) : "";
  if ("place" in b && !place) return ok({ error: "place must be a text" }, 400);
  if ("placeLock" in b && typeof b.placeLock !== "boolean") return ok({ error: "placeLock must be true or false" }, 400);
  const timeAsked = !!hm || day !== null || b.auto === true;
  if (!timeAsked && !place && !("placeLock" in b)) return ok({ error: "nothing to change" }, 400);
  const { state } = loadStateFor(fsx, chatId);
  const keys = activeLine(chat.msgs).map((l) => l.key);
  const i = nearestSnapshot(state, keys, keys.length);
  const snap = i >= 0 ? state.snapshots[keys[i]] : (activeInherit(state) || {}).snap;
  if (!snap || !isObj(snap.clock)) return ok({ error: "the Dashboard has no reading of this chat yet" }, 400);
  const c = { ...snap.clock };
  if (place && place !== str(c.place)) {
    c.place = place;
    // another place: the next reading finds its id by the new words, and the scene list tells no move that never was
    delete c.placeId;
    if (isObj(state.places) && isObj(state.places[keys[i]])) state.places[keys[i]].place = place;
  }
  if (b.placeLock === true && !str(c.place)) return ok({ error: "no place to lock yet" }, 400);
  if (b.placeLock === false) delete state.placeLock;
  else if (b.placeLock === true || (place && lockedPlaceOf(state))) state.placeLock = { place: cut(str(c.place), 200) };
  if (!hm && day === null) {
    if (b.auto === true) delete c.hand;
  } else {
    if (hm) {
      c.time = pad2(Number(hm[1])) + ":" + hm[2];
      c.band = bandOfHour(Number(hm[1]));
      delete c.approx;
    }
    if (day !== null) c.day = day;
    // the move this reading made is no longer what the clock shows
    c.minutes = 0;
    c.hand = true;
  }
  snap.clock = c;
  fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  return ok({ ok: true, clock: withPlaceLock(clockWithDate(c, calendarOn(state, keys)), state) });
}

// ---------- the player's own edits of the plans (#573) ----------
// A record in the notes overlay anchored to a message key (`agendaChanges`: { src, name, op, id, ... }), like the pair edits: a re-read of that
// message replays it, a swipe takes it off the line. Ops: add (id "p<N>", from `agendaCounter` of the overlay), edit (all fields each time), done, drop, clock.
const AGENDA_CHANGES_KEPT = 200;
const cloneAgenda = (agenda) => {
  const out = {};
  for (const [name, list] of Object.entries(isObj(agenda) ? agenda : {})) if (safeKey(name)) out[name] = arr(list).map(cleanAgendaPlan).filter(Boolean);
  return out;
};
const agendaHorizonOf = (h, dflt) => (AGENDA_HORIZONS.includes(h) ? h : dflt);

/** One edit applied to `agenda` in place. Idempotent: replaying it again changes nothing more. */
export function applyAgendaChange(agenda, change, turn) {
  if (!isObj(change) || !safeKey(change.name)) return agenda;
  const list = (agenda[change.name] = agenda[change.name] || []);
  const open = () => list.filter((t) => t.status === "open");
  const t = list.find((x) => x.id === change.id);
  if (change.op === "add") {
    if (t || open().length >= AGENDA_OPEN_MAX || !/^p\d+$/.test(str(change.id))) return agenda;
    const plan = cleanAgendaPlan({ id: change.id, text: change.text, doneWhen: change.doneWhen, horizon: agendaHorizonOf(change.horizon, "week"), step: change.step, involvesUser: change.involvesUser === true, origin: "player", by: "player", born: turn, touched: turn, quiet: 0, status: "open" });
    if (!plan) return agenda;
    if (plan.horizon === "arc" && AGENDA_CLOCK_SIZES.includes(num(change.clock))) plan.clock = { size: num(change.clock), filled: 0 };
    list.push(plan);
    return agenda;
  }
  if (!t) return agenda;
  if (change.op === "done" || change.op === "drop") {
    if (t.status === "open") Object.assign(t, { status: change.op === "done" ? "done" : "dropped", closedAt: turn });
    return agenda;
  }
  if (t.status !== "open") return agenda;
  // the player looked at a stuck plan and keeps it: the mark goes and the checks start over
  if (change.op === "keep") {
    delete t.stuck;
    delete t.checked;
    t.keptAt = turn;
    return agenda;
  }
  if (change.op === "clock" && t.clock) {
    t.clock.filled = clamp(Math.round(num(change.filled)) || 0, 0, t.clock.size);
    return agenda;
  }
  if (change.op === "edit") {
    if (str(change.text)) t.text = cut(str(change.text).replace(/\s+/g, " "), AGENDA_TEXT_MAX);
    if (typeof change.doneWhen === "string") t.doneWhen = cut(str(change.doneWhen), 100);
    if (typeof change.step === "string") t.step = cut(limitWords(change.step, AGENDA_STEP_WORDS), 160);
    if (typeof change.involvesUser === "boolean") t.involvesUser = change.involvesUser;
    t.horizon = agendaHorizonOf(change.horizon, t.horizon);
    if (t.horizon !== "arc") delete t.clock;
    else if (AGENDA_CLOCK_SIZES.includes(num(change.clock)) && !(t.clock && t.clock.size === num(change.clock))) t.clock = { size: num(change.clock), filled: Math.min(t.clock ? t.clock.filled : 0, num(change.clock)) };
    else if (change.clock === 0) delete t.clock;
    t.by = "player";
    t.touched = turn;
    t.quiet = 0;
    delete t.stuck;
    delete t.checked;
  }
  return agenda;
}

/** The edits anchored to messages keys[start..end) of the active line, in the order of the line, applied to `agenda` in place. */
export function replayAgendaChanges(agenda, overlay, keys, start, end, turn) {
  const index = new Map(keys.slice(Math.max(0, start), end).map((key, i) => [key, i]));
  const edits = arr(overlay && overlay.agendaChanges)
    .filter((c) => isObj(c) && index.has(c.src))
    .map((c, i) => ({ c, i }))
    .sort((a, b) => index.get(a.c.src) - index.get(b.c.src) || a.i - b.i);
  for (const { c } of edits) applyAgendaChange(agenda, c, Number.isFinite(num(c.turn)) ? num(c.turn) : turn);
  return agenda;
}

/** The plans as the player sees them: the snapshot's, with the edits made on the messages after it. */
export function effectiveAgenda(snap, overlay, keys, idx, turn) {
  return replayAgendaChanges(cloneAgenda(snap && snap.agenda), overlay, keys, idx, keys.length, turn);
}

/** POST /dashboard/agenda { chatId, name, op, id?, text?, doneWhen?, horizon?, step?, involvesUser?, clock?, filled? }: the player's edit of one person's plans. */
function agendaRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!CHAT_ID.test(chatId)) return ok({ ok: false, error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ ok: false, error: "no such chat" }, 404);
  if (!agendaOnOf(loadConfig(fsx))) return ok({ ok: false, error: "Own plans are off in the Dashboard settings", code: "agenda-off" }, 400);
  const name = str(b.name);
  const op = str(b.op);
  if (!["add", "edit", "done", "drop", "clock", "keep"].includes(op)) return ok({ ok: false, error: "unknown op" }, 400);
  const users = userNamesOf(fsx, chat).map((n) => n.toLowerCase());
  if (!safeKey(name) || isUser(name) || users.includes(name.toLowerCase())) return ok({ ok: false, error: "pick a character from the Dashboard" }, 400);
  const { state } = loadStateFor(fsx, chatId);
  const keys = activeLine(chat.msgs).map((line) => line.key);
  const src = keys.at(-1);
  const index = nearestSnapshot(state, keys, keys.length);
  const snap = index >= 0 ? state.snapshots[keys[index]] : activeInherit(state)?.snap;
  if (!src || !snap) return ok({ ok: false, error: "the Dashboard has no reading of this chat yet" }, 400);
  if ([...removedOf(state), ...notPersonsIn(state, [name])].includes(name) || !ownKey(snap.chars, name)) return ok({ ok: false, error: "no such character on the Dashboard" }, 404);
  const overlay = loadOverlay(fsx, chatId);
  const turn = snap.turn || 0;
  const current = effectiveAgenda(snap, overlay, keys, index, turn);
  const list = arr(current[name]);
  const open = list.filter((t) => t.status === "open");
  const change = { src, name, op, turn };
  if (op === "add") {
    const text = cut(str(b.text).replace(/\s+/g, " "), AGENDA_TEXT_MAX);
    if (!text) return ok({ ok: false, error: "say what the plan is", code: "agenda-text" }, 400);
    if (open.length >= AGENDA_OPEN_MAX) return ok({ ok: false, error: "three plans are open already", code: "agenda-full" }, 400);
    if (b.involvesUser === true && open.some((t) => t.involvesUser)) return ok({ ok: false, error: "one plan about the user's character is open already", code: "agenda-user-limit" }, 400);
    const counter = Math.max(Number(overlay.agendaCounter) || 0, ...list.map((t) => Number(/^p(\d+)$/.exec(t.id)?.[1]) || 0)) + 1;
    overlay.agendaCounter = counter;
    Object.assign(change, { id: "p" + counter, text, doneWhen: cut(str(b.doneWhen), 100), horizon: agendaHorizonOf(b.horizon, "week"), step: cut(limitWords(b.step, AGENDA_STEP_WORDS), 160), involvesUser: b.involvesUser === true, clock: num(b.clock) || 0 });
  } else {
    const t = open.find((x) => x.id === str(b.id));
    if (!t) return ok({ ok: false, error: "no such open plan" }, 404);
    change.id = t.id;
    if (op === "edit") {
      const text = cut(str(b.text).replace(/\s+/g, " "), AGENDA_TEXT_MAX) || t.text;
      const about = typeof b.involvesUser === "boolean" ? b.involvesUser : t.involvesUser;
      if (about && !t.involvesUser && open.some((x) => x !== t && x.involvesUser)) return ok({ ok: false, error: "one plan about the user's character is open already", code: "agenda-user-limit" }, 400);
      Object.assign(change, { text, doneWhen: typeof b.doneWhen === "string" ? cut(str(b.doneWhen), 100) : t.doneWhen, step: typeof b.step === "string" ? cut(limitWords(b.step, AGENDA_STEP_WORDS), 160) : t.step, horizon: agendaHorizonOf(b.horizon, t.horizon), involvesUser: about });
      if (b.clock !== undefined) change.clock = num(b.clock) || 0;
    }
    if (op === "clock") change.filled = Math.round(num(b.filled)) || 0;
  }
  // an edit of the same thing on the same message replaces the one before; the newest AGENDA_CHANGES_KEPT stay
  overlay.agendaChanges = [...arr(overlay.agendaChanges).filter((c) => !(isObj(c) && c.src === src && c.name === name && c.op === op && op !== "add" && c.id === change.id)), change].slice(-AGENDA_CHANGES_KEPT);
  saveOverlay(fsx, chatId, overlay);
  applyAgendaChange(current, change, turn);
  return ok({ ok: true, plans: current[name] });
}

/** POST /dashboard/pair changes one direction at the active turn. The notes overlay keeps it through a re-read. */
function pairRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!CHAT_ID.test(chatId)) return ok({ ok: false, error: "chatId required" }, 400);
  const chat = readChat(fsx, chatId);
  if (!chat) return ok({ ok: false, error: "no such chat" }, 404);
  const from = str(b.from);
  const to = str(b.to);
  const users = userNamesOf(fsx, chat).map((name) => name.toLowerCase());
  if (!safeKey(from) || !safeKey(to) || from.toLowerCase() === to.toLowerCase()
    || [from, to].some((name) => isUser(name) || users.includes(name.toLowerCase()))) {
    return ok({ ok: false, error: "pick two different characters from the Dashboard" }, 400);
  }
  const { state } = loadStateFor(fsx, chatId);
  const keys = activeLine(chat.msgs).map((line) => line.key);
  const src = keys.at(-1);
  const index = nearestSnapshot(state, keys, keys.length);
  const snap = index >= 0 ? state.snapshots[keys[index]] : activeInherit(state)?.snap;
  if (!src || !snap) return ok({ ok: false, error: "the Dashboard has no reading of this chat yet" }, 400);
  const chars = snap.chars;
  const hidden = [...removedOf(state), ...notPersonsIn(state, [from, to])];
  // the Dashboard's people and the named people of the World (not in the scene) may be paired
  const world = [from, to].some((name) => !ownKey(chars, name)) ? worldPeopleOf(fsx, chatId, regLoad(fsx, chatId, regFromOf(fsx, chatId, state)), state, chars, hidden) : [];
  if ([from, to].some((name) => hidden.includes(name) || !(ownKey(chars, name) || world.includes(name)))) {
    return ok({ ok: false, error: "no such character on the Dashboard" }, 404);
  }

  const overlay = loadOverlay(fsx, chatId);
  const turn = snap.turn || 0;
  const current = withPairChanges(snap.edges, overlay, keys, index, keys.length, turn);
  const side = cleanEdge(current.find((edge) => isObj(edge) && edge.from === from && edge.to === to));
  const reverse = cleanEdge(current.find((edge) => isObj(edge) && edge.from === to && edge.to === from));
  const auto = b.auto === true;
  if (auto && side?.by !== "player") return ok({ ok: true, edges: current });
  const rung = auto ? side.rung : typeof b.rung === "number" ? pairRungIndex(b.rung) : -1;
  const ties = auto ? arr(side.ties) : pairCleanTies(b.ties);
  if (!auto && (rung < 0 || !Array.isArray(b.ties) || b.ties.length !== ties.length)) {
    return ok({ ok: false, error: "choose a closeness level and up to four distinct ties" }, 400);
  }
  if (pairMirrorTies(ties).length + arr(reverse?.ties).filter(oneSidedTie).length > PAIR_TIES_MAX) {
    return ok({ ok: false, error: "pair-tie-limit", code: "pair-tie-limit" }, 400);
  }
  const change = { src, from, to, rung, ties, turn, ...(auto ? { auto: true } : {}) };
  overlay.pairChanges = [...arr(overlay.pairChanges).filter((edit) => !(edit?.src === src && edit.from === from && edit.to === to)), change];
  saveOverlay(fsx, chatId, overlay);
  const next = current.slice();
  applyPairChange(next, change, turn);
  return ok({ ok: true, edges: next });
}

function readState(req, fsx) {
  const chatId = String((req.query && req.query.chatId) || "");
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const { state, existed } = loadStateFor(fsx, chatId);
  const chat = readChat(fsx, chatId);
  const keys = chat ? activeLine(chat.msgs).map((l) => l.key) : [];
  const current = keys.slice().reverse().find((k) => state.snapshots[k]) || null;
  // ?view=1: the settled view only, for the dashboard UI
  if (req.query && (req.query.view === "1" || req.query.view === 1)) {
    return ok({
      exists: existed,
      chat: !!chat,
      messages: keys.length,
      view: existed ? withInherit(stateView(fsx, chatId, state, keys, loadConfig(fsx)), inheritInfo(fsx, chatId, state)) : null,
      inherit: inheritInfo(fsx, chatId, state),
      lastError: existed ? state.lastError : null,
      // replies that let a character act on a secret it does not know and wait for the user's answer (#184 P3)
      leaks: existed ? openLeaks(state, keys) : [],
      // a chat with no state yet can still have "Story, move" armed: the composer shows it from here
      nudge: readNudge(fsx, chatId),
    });
  }
  return ok({ state: existed ? state : null, activeKeys: keys, current });
}

const QUESTS_MAX_CHATS = 20;

/** GET /dashboard/quests?chatIds=a,b,c: the open quests and plot threads of several chats at once (Home's "what still waits
 *  for you"). The caller names the chats (the most recent ones; at most QUESTS_MAX_CHATS, because every chat is read to settle
 *  its view), the answer holds the settled threads of each chat that has a dashboard state, in the order asked. */
function questsRoute(req, fsx) {
  const raw = String((req.query && req.query.chatIds) || "");
  const ids = [...new Set(raw.split(",").map((x) => x.trim()).filter((x) => CHAT_ID.test(x)))].slice(0, QUESTS_MAX_CHATS);
  const chats = [];
  for (const chatId of ids) {
    try {
      const { state, existed } = loadStateFor(fsx, chatId);
      if (!existed) continue;
      const chat = readChat(fsx, chatId);
      if (!chat) continue;
      const keys = activeLine(chat.msgs).map((l) => l.key);
      const view = stateView(fsx, chatId, state, keys, loadConfig(fsx));
      const threads = Array.isArray(view && view.threads) ? view.threads.filter((t) => t && t.status === "open") : [];
      if (threads.length) chats.push({ chatId, threads });
    } catch {
      // one unreadable chat must not hide the others
    }
  }
  return ok({ chats });
}

function configBody(fsx) {
  const cfg = loadConfig(fsx);
  const sensorParts = SENSOR_PARTS.map((part) => {
    const text = typeof cfg.sensorParts[part.key] === "string" && cfg.sensorParts[part.key].trim() ? cfg.sensorParts[part.key] : DEFAULT_SENSOR_PARTS[part.key];
    return { key: part.key, title: part.title, text, default: DEFAULT_SENSOR_PARTS[part.key], custom: promptKey(text) !== promptKey(DEFAULT_SENSOR_PARTS[part.key]) };
  });
  return {
    ...cfg,
    // the prompt as the sensor gets it (parts joined, or the whole custom prompt)
    sensor: promptOf("sensor", cfg),
    sensorMode: wholeSensorCustom(cfg) ? "whole" : "parts",
    sensorParts,
    // what fast mode adds to every reply, in tokens (the UI hint says "about N")
    fastTokens: fastTokens(cfg, loadVocab(fsx)),
    noteAgeTurns: noteAgeOf(cfg),
    // the other prompts as the calls get them (a stored past default reads as today's default)
    soul: promptOf("soul", cfg),
    nudge: promptOf("nudge", cfg),
    fast: promptOf("fast", cfg),
    custom: customPrompts(fsx),
    events: vocabRows(userEventRows(fsx)),
    otherSeen: otherSeenRows(fsx, loadVocab(fsx)),
    deltaKeys: DELTA_KEYS,
    familyList: FAMILIES,
  };
}

const MAX_EVENT_ROWS = 200;

/** One row of PUT /dashboard/events: { id, off: true }, a clean row, or null when invalid. */
function cleanEventRow(e) {
  if (!isObj(e) || !VOCAB_ID.test(String(e.id))) return null;
  if (e.off === true) return e.id === "other" ? null : { id: e.id, off: true };
  if (typeof e.family !== "string" || !VOCAB_FAMILY.test(e.family)) return null;
  const deltas = {};
  if (e.deltas !== undefined) {
    if (!isObj(e.deltas)) return null;
    for (const [k, v] of Object.entries(e.deltas)) {
      if (!DELTA_KEYS.includes(k) || typeof v !== "number" || !Number.isFinite(v)) return null;
      const d = clamp(v, -20, 20);
      if (d !== 0) deltas[k] = d;
    }
  }
  const level = readLevel(e.level);
  return { id: e.id, family: e.family, meaning: cut(str(e.meaning), 200), deltas, ...(level !== undefined ? { level } : {}) };
}

/** Write the user's rows; the file's other top-level keys stay. Nothing is written for no rows and no file. */
function writeEventRows(fsx, rows) {
  const raw = readJson(fsx, EVENTS_FILE, null);
  if (!rows.length && raw === null) return;
  fsx.write(EVENTS_FILE, JSON.stringify({ ...(isObj(raw) ? raw : {}), events: rows }, null, 2));
}

// ---------- route: the user's own notes and threads ----------
const NO_VIEW = (fsx, chatId) => {
  const chat = readChat(fsx, chatId);
  const { state, existed } = loadStateFor(fsx, chatId);
  const keys = chat ? activeLine(chat.msgs).map((l) => l.key) : [];
  return { chat, state, existed, keys };
};

/** The settled view of a chat for the UI, or null when it has no snapshot. */
function viewOf(fsx, chatId) {
  const { state, existed, keys } = NO_VIEW(fsx, chatId);
  return existed ? stateView(fsx, chatId, state, keys, loadConfig(fsx)) : null;
}

/** Another character's items join this one's, with new ids from its own counter (the sensor refers to items by id). */
function moveItems(target, source) {
  const have = itemsOf(target);
  let seq = Math.max(Number(target.itemSeq) || 0, ...have.map((i) => idNum(i.id)));
  const more = [];
  // a thing keeps its registry id; only a legacy id (i1) is renumbered, since it was per character
  for (const it of itemsOf(source)) if (!have.some((x) => x.id === it.id || (x.kind === it.kind && sameText(x.text) === sameText(it.text)))) more.push(LEGACY_ID.test(it.id) ? { ...it, id: "i" + ++seq } : { ...it });
  if (!more.length) return;
  const items = [...have, ...more].slice(0, ITEMS_MAX);
  target.items = items;
  target.itemSeq = seq;
  target.outfit = itemsText(items, "wear") ? cut(itemsText(items, "wear"), 600) : null;
  target.holding = itemsText(items, "hold") ? cut(itemsText(items, "hold"), 600) : null;
}

/** One snapshot with the Dashboard character `from` folded into `into`: their numbers stay `into`'s, `from` is renamed when `into` is not there. */
function foldSnapshot(sn, from, into) {
  if (!isObj(sn)) return;
  const rename = (v) => (v === from ? into : v);
  if (isObj(sn.chars) && ownKey(sn.chars, from)) {
    const both = ownKey(sn.chars, into) && isObj(sn.chars[into]);
    if (both && isObj(sn.chars[from])) moveItems(sn.chars[into], sn.chars[from]);
    const chars = {};
    for (const [k, v] of Object.entries(sn.chars)) {
      if (k !== from) chars[k] = v;
      else if (!both) chars[into] = v;
    }
    sn.chars = chars;
  }
  if (Array.isArray(sn.present)) sn.present = unique(sn.present.map(rename));
  if (isObj(sn.agenda) && ownKey(sn.agenda, from)) {
    // the person kept keeps their own plans; a merged-in person's plans are used only when the kept one has none
    if (!ownKey(sn.agenda, into) || !arr(sn.agenda[into]).length) sn.agenda[into] = sn.agenda[from];
    delete sn.agenda[from];
  }
  for (const a of arr(sn.agreements)) {
    if (!isObj(a)) continue;
    if (a.who === from) a.who = into;
    if (a.with === from) a.with = into;
  }
  for (const e of arr(sn.events)) {
    if (!isObj(e)) continue;
    if (e.from === from) e.from = into;
    if (e.to === from) e.to = into;
  }
  if (Array.isArray(sn.edges)) {
    const edges = [];
    for (const e of sn.edges) {
      if (!isObj(e)) continue;
      const x = { ...e, from: rename(e.from), to: rename(e.to) };
      if (x.from !== x.to && !edges.some((y) => y.from === x.from && y.to === x.to)) edges.push(x);
    }
    sn.edges = edges;
  }
}

/** Everything the chat keeps under the name `from` goes to `into`: snapshots, the notebook, history, what was said, the journal, the user's own notes. */
function foldCharacter(state, ov, from, into) {
  for (const sn of Object.values(state.snapshots)) foldSnapshot(sn, from, into);
  if (isObj(state.inherited) && isObj(state.inherited.snap)) foldSnapshot(state.inherited.snap, from, into);
  for (const bag of ["notebook", "said"]) {
    const b = state[bag];
    if (!isObj(b)) continue;
    if (ownKey(b, from)) {
      const keep = arr(b[into]).slice();
      for (const n of arr(b[from])) if (!(isObj(n) && str(n.text) && duplicateNote(n.text, keep))) keep.push(n);
      b[into] = keep;
      delete b[from];
    }
    // a note remembers who told it
    for (const list of Object.values(b)) for (const n of arr(list)) if (isObj(n) && n.from === from) n.from = into;
    // a lie remembers who heard it and who learned better (#184 P4)
    if (bag === "said") {
      for (const list of Object.values(b)) {
        for (const n of arr(list)) {
          if (!isObj(n)) continue;
          if (Array.isArray(n.heardBy)) n.heardBy = unique(n.heardBy.map((h) => (h === from ? into : h)));
          if (Array.isArray(n.exposed)) for (const x of n.exposed) if (isObj(x) && x.who === from) x.who = into;
        }
      }
    }
  }
  for (const bag of ["names", "history", "journal"]) {
    const b = state[bag];
    if (!isObj(b) || !ownKey(b, from)) continue;
    b[into] = [...arr(b[into]), ...arr(b[from])].map((x, i) => ({ x, i })).sort((a, c) => (Number(a.x && a.x.turn) || 0) - (Number(c.x && c.x.turn) || 0) || a.i - c.i).map((y) => y.x);
    delete b[from];
  }
  // the journal also names who a line is about
  if (isObj(state.journal)) {
    for (const [who, list] of Object.entries(state.journal)) {
      for (const j of arr(list)) if (isObj(j) && j.about === from) j.about = into;
      state.journal[who] = arr(list).filter((j) => !(isObj(j) && j.about === who));
    }
  }
  for (const rec of Object.values(isObj(state.leaks) ? state.leaks : {})) for (const it of arr(isObj(rec) ? rec.items : [])) if (isObj(it) && it.who === from) it.who = into;
  if (Array.isArray(ov.pairChanges)) {
    ov.pairChanges = ov.pairChanges
      .filter(isObj)
      .map((edit) => ({ ...edit, from: edit.from === from ? into : edit.from, to: edit.to === from ? into : edit.to }))
      .filter((edit) => edit.from !== edit.to);
  }
  if (Array.isArray(ov.agendaChanges)) ov.agendaChanges = ov.agendaChanges.filter(isObj).map((c) => ({ ...c, name: c.name === from ? into : c.name }));
  if (isObj(ov.added) && ownKey(ov.added, from)) {
    const keep = arr(ov.added[into]).slice();
    for (const n of arr(ov.added[from])) if (!(isObj(n) && str(n.text) && keep.some((k) => isObj(k) && sameText(k.text) === sameText(n.text)))) keep.push(n);
    ov.added[into] = keep;
    delete ov.added[from];
  }
}

/**
 * merge-character { from, into } and apart-characters { a, b } of POST /dashboard/notes: two Dashboard names, one person or two.
 * The registry decides who is who (and is saved); a merge then folds the Dashboard's own state. Returns an error reply, or null when done.
 */
function peopleOp(fsx, chatId, state, ov, op, b) {
  const bad = (msg, status) => ok({ error: msg }, status || 400);
  const chat = readChat(fsx, chatId);
  const keys = chat ? activeLine(chat.msgs).map((l) => l.key) : [];
  const last = keys.slice().reverse().find((k) => state.snapshots[k]);
  const snap = last ? state.snapshots[last] : activeInherit(state) ? state.inherited.snap : null;
  const ctx = {
    fsx,
    chatId,
    meta: chat ? chat.meta : {},
    state,
    souls: chat ? chatCharacters(fsx, chat.meta).souls : {},
    userName: chat ? userNameOf(fsx, chat.meta) : NO_USER_NAME,
    userNames: chat ? userNamesOf(fsx, chat) : [],
    characters: [],
    base: snap ? { key: last || null, snap } : null,
  };
  ensureRegistry(ctx);
  const { reg } = ctx;
  const merging = op === "merge-character";
  const first = str(merging ? b.from : b.a);
  const second = str(merging ? b.into : b.b);
  if (!first || !second) return bad("two names required");
  if (isUserName(ctx, first) || isUserName(ctx, second)) return bad("the user's character is not one of the characters to join");
  if (first.toLowerCase() === second.toLowerCase()) return bad("pick two different characters");
  const x = regGet(reg, shownId(reg, state, first));
  const y = regGet(reg, shownId(reg, state, second));
  if (!x || !y || x.id === "user" || y.id === "user") return bad("no such character", 404);
  if (!merging) {
    if (!regApart(reg, x.id, y.id)) return bad("those are the same person already");
    regSave(fsx, reg);
    return null;
  }
  if (x.id !== y.id) {
    if (regIsApart(reg, x.id, y.id)) return bad("you marked these as different people", 409);
    if (!regMerge(reg, x.id, y.id)) return bad("these cannot be joined");
  }
  // the name stays a spelling of the person, so the sensor writing it again finds them
  regAlias(reg, y.id, first, "merged");
  foldCharacter(state, ov, first, second);
  for (const k of Object.keys(state.personIds)) if (k.toLowerCase() === first.toLowerCase()) delete state.personIds[k];
  regSave(fsx, reg);
  fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  return null;
}

/** POST /dashboard/notes { chatId, op, ... }: edits go to the overlay file, never to the state. */
function notesRoute(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = String(b.chatId || "");
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const op = str(b.op);
  const { state, existed, keys } = NO_VIEW(fsx, chatId);
  const ov = loadOverlay(fsx, chatId);
  const bad = (msg, status) => ok({ error: msg }, status || 400);
  const tagOf = (v) => (v === null || NOTE_TAGS.includes(v) ? v : undefined);
  const current = keys.slice().reverse().find((k) => state.snapshots[k]) || null;
  const snap = current ? state.snapshots[current] : (activeInherit(state) || {}).snap || null;
  const noteId = safeKey(str(b.id)) ? str(b.id) : "";
  const knownNote = () => {
    if (/^u\d+$/.test(noteId)) return Object.values(ov.added).some((l) => arr(l).some((a) => isObj(a) && a.id === noteId));
    // notes and what characters said share the edit overlay: their ids never meet (n..., s..., u...)
    return [state.notebook, state.said].some((bag) => Object.values(bag).some((l) => arr(l).some((n) => isObj(n) && n.id === noteId)));
  };
  const nowThreads = () => effectiveThreads(ov, snap && snap.threads, snap ? snap.turn : 0);
  const isOpenMain = (threads, id) => threads.some((t) => t.id === id && t.status === "open" && !t.parent && questKind(t) === "main");
  let queued = false;
  const editOf = (id) => (isObj(ov.edits[id]) ? { ...ov.edits[id] } : {});
  const putEdit = (id, e) => {
    if (Object.keys(e).length) ov.edits[id] = e;
    else delete ov.edits[id];
  };

  if (op === "add") {
    const name = str(b.name);
    const text = cut(str(b.text), 300);
    if (!text) return bad("text required");
    if (!snap || !ownKey(snap.chars, name) || !isObj(snap.chars[name])) return bad("no such character in the scene state");
    if (b.how !== undefined && !HOW_WORDS.includes(b.how)) return bad("how must be saw, heard or guess");
    if (b.tag !== undefined && tagOf(b.tag) === undefined) return bad("bad tag");
    ov.counter += 1;
    listIn(ov.added, name).push({
      id: "u" + ov.counter,
      text,
      how: b.how || "saw",
      ...(NOTE_TAGS.includes(b.tag) ? { tag: b.tag } : {}),
      at: Date.now(),
      turn: snap.turn || 0,
    });
  } else if (op === "edit") {
    if (!noteId || !knownNote()) return bad("no such note", 404);
    if (b.tag !== undefined && tagOf(b.tag) === undefined) return bad("bad tag");
    const text = b.text === undefined ? undefined : cut(str(b.text), 300);
    if (b.text !== undefined && !text) return bad("text required");
    if (text === undefined && b.tag === undefined) return bad("nothing to change");
    if (noteId.startsWith("u")) {
      // the user's own note is edited in place
      for (const list of Object.values(ov.added)) {
        const a = arr(list).find((x) => isObj(x) && x.id === noteId);
        if (!a) continue;
        if (text !== undefined) a.text = text;
        if (b.tag === null) delete a.tag;
        else if (b.tag !== undefined) a.tag = b.tag;
      }
    } else {
      const e = editOf(noteId);
      if (text !== undefined) e.text = text;
      if (b.tag !== undefined) e.tag = b.tag;
      putEdit(noteId, e);
    }
  } else if (op === "retire" || op === "restore") {
    if (!noteId || !knownNote()) return bad("no such note", 404);
    const e = editOf(noteId);
    if (op === "retire") e.retired = true;
    else delete e.retired;
    putEdit(noteId, e);
  } else if (op === "set-lie") {
    // the user says a statement was (or was not) a lie (#184 P4): the listeners are the people in the scene now
    if (!noteId || typeof b.lie !== "boolean") return bad("id and lie required");
    const hit = Object.entries(isObj(state.said) ? state.said : {}).flatMap(([liar, l]) => arr(l).filter((s) => isObj(s) && s.id === noteId).map((s) => ({ liar, s })))[0];
    if (!hit) return bad("no such entry", 404);
    const wasLie = hit.s.kind === "lie";
    const e = editOf(noteId);
    if (b.lie === wasLie) {
      delete e.lie;
      delete e.heardBy;
    } else {
      e.lie = b.lie;
      if (b.lie) e.heardBy = unique(arr(snap && snap.present).map(str).filter((n) => n && n !== hit.liar));
      else delete e.heardBy;
    }
    putEdit(noteId, e);
  } else if (op === "knows-truth") {
    // the user says a listener learned a lie was one (#184 P4): the belief ends for that name only
    const name = str(b.name);
    if (!noteId || !name) return bad("id and name required");
    const lie = Object.entries(isObj(state.said) ? state.said : {}).flatMap(([liar, l]) => arr(l).filter((s) => isObj(s) && s.id === noteId).map((s) => ({ liar, s })))[0];
    if (!lie || !Array.isArray(lie.s.heardBy)) return bad("no such lie", 404);
    const heard = lie.s.heardBy.find((h) => str(h).toLowerCase() === name.toLowerCase());
    if (!heard) return bad("that person was not told it", 404);
    const e = editOf(noteId);
    e.exposed = unique([...arr(e.exposed).map(str), heard]);
    putEdit(noteId, e);
  } else if (op === "remove-character") {
    // a name the sensor made up or doubled: out of every snapshot, and the sensor does not bring it back
    const name = str(b.name);
    if (!existed || !name) return bad("name required");
    const snaps = Object.values(state.snapshots).filter(isObj);
    if (!snaps.some((sn) => isObj(sn.chars) && ownKey(sn.chars, name))) return bad("no such character in the scene state", 404);
    if (!isRemoved(state, name)) state.removed = [...removedOf(state), name].slice(-50);
    for (const sn of snaps) {
      if (isObj(sn.chars)) delete sn.chars[name];
      sn.present = arr(sn.present).filter((n) => n !== name);
    }
    fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  } else if (op === "leave-scene" || op === "enter-scene") {
    // a name in the scene by the sensor's mistake (the prose only mentions them): out of the newest snapshot's present
    // list, and the sensor does not put them back unless they speak. They stay a known character with their notebook.
    const name = str(b.name);
    if (!existed || !name || !snap || !isObj(snap.chars)) return bad("name required");
    const key = Object.keys(snap.chars).find((k) => k.toLowerCase() === name.toLowerCase());
    if (!key) return bad("no such character in the scene state", 404);
    if (op === "leave-scene") {
      snap.present = arr(snap.present).filter((n) => str(n).toLowerCase() !== key.toLowerCase());
      if (isObj(snap.chars[key])) snap.chars[key].compact = true;
      if (!isNotHere(state, key)) state.notHere = [...notHereOf(state), key].slice(-50);
    } else {
      if (!arr(snap.present).some((n) => str(n).toLowerCase() === key.toLowerCase())) snap.present = [...arr(snap.present), key];
      state.notHere = notHereOf(state).filter((n) => n.toLowerCase() !== key.toLowerCase());
    }
    fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  } else if (op === "item-remove" || op === "item-rename" || op === "item-put") {
    // a worn or held item the sensor got wrong (a garment that is long off, a second copy, a state glued to the name):
    // the user takes it out or corrects its name. The id stays the thing's id, so the sensor goes on from the corrected list.
    const name = str(b.name);
    const id = str(b.id);
    if (!existed || !snap || !isObj(snap.chars) || !ownKey(snap.chars, name) || !isObj(snap.chars[name])) return bad("no such character in the scene state", 404);
    if (!THING_ID.test(id) && !LEGACY_ID.test(id)) return bad("id required");
    const text = op === "item-remove" ? "" : itemText(b.text);
    if (op !== "item-remove" && (!text || !outfitWords(text).length)) return bad("text required");
    const mine = itemsOf(snap.chars[name]).find((i) => i.id === id);
    if (op === "item-put") {
      // the undo of a removal: back into the newest snapshot under the same id
      if (b.kind !== "wear" && b.kind !== "hold") return bad("kind must be wear or hold");
      if (mine) return bad("the item is already there", 409);
      const c = snap.chars[name];
      c.items = [...itemsOf(c), { id, kind: b.kind, text }];
      setItemTexts(c);
    } else {
      if (!mine) return bad("no such item", 404);
      // every snapshot that holds it: a swipe reads the turn again from the snapshot before, and the item must not come back from there
      for (const sn of readingsOf(state)) {
        const c = isObj(sn) && isObj(sn.chars) && ownKey(sn.chars, name) ? sn.chars[name] : null;
        if (!isObj(c)) continue;
        const its = itemsOf(c);
        if (!its.some((i) => i.id === id)) continue;
        c.items = op === "item-remove" ? its.filter((i) => i.id !== id) : its.map((i) => (i.id === id ? { ...i, text } : i));
        setItemTexts(c);
        // an outfit emptied by hand is known, not "not described yet"
        c.outfitSet = true;
      }
    }
    fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  } else if (op === "item-lock") {
    // the player keeps a garment as it is (#706): the sensor can neither take it off, reword it nor put another in its place
    const name = str(b.name);
    const id = str(b.id);
    if (!existed || !snap || !isObj(snap.chars) || !ownKey(snap.chars, name) || !isObj(snap.chars[name])) return bad("no such character in the scene state", 404);
    if (!THING_ID.test(id) && !LEGACY_ID.test(id)) return bad("id required");
    if (typeof b.lock !== "boolean") return bad("lock must be true or false");
    const mine = itemsOf(snap.chars[name]).find((i) => i.id === id);
    if (!mine) return bad("no such item", 404);
    if (mine.kind !== "wear") return bad("only a worn item can be locked");
    // every snapshot that holds it, as the slot does: a swipe reads the turn again from the snapshot before
    for (const sn of readingsOf(state)) {
      const c = isObj(sn) && isObj(sn.chars) && ownKey(sn.chars, name) ? sn.chars[name] : null;
      if (!isObj(c)) continue;
      if (!itemsOf(c).some((i) => i.id === id)) continue;
      c.items = itemsOf(c).map(({ lock: was, ...i }) => ((i.id === id ? b.lock && i.kind === "wear" : was) ? { ...i, lock: true } : i));
    }
    fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  } else if (op === "item-slot" || op === "item-state") {
    // a worn thing in the wrong slot or with the wrong state (Block 2C): the user moves it or sets its state. The slot rules hold
    // as if it was put on this turn, so what it pushes out of the slot comes off and lies nearby in the scene.
    const name = str(b.name);
    const id = str(b.id);
    if (!existed || !snap || !isObj(snap.chars) || !ownKey(snap.chars, name) || !isObj(snap.chars[name])) return bad("no such character in the scene state", 404);
    if (!THING_ID.test(id) && !LEGACY_ID.test(id)) return bad("id required");
    const slot = op === "item-slot" ? slotOfEntry(b.slot) : null;
    if (op === "item-slot" && !slot) return bad("slot must be one of " + WEAR_SLOTS.join(", "));
    const states = op === "item-state" ? (Array.isArray(b.state) ? b.state : [b.state]).map((x) => str(x).toLowerCase()) : [];
    if (op === "item-state" && (b.state === undefined || states.some((x) => !WEAR_STATES.includes(x)))) return bad("state must be a list of " + WEAR_STATES.join(", "));
    const mine = itemsOf(snap.chars[name]).find((i) => i.id === id);
    if (!mine) return bad("no such item", 404);
    if (mine.kind !== "wear") return bad("only a worn item has a slot and a state");
    if (slot && lockBars(itemsOf(snap.chars[name]).filter((i) => i.id !== id), slot, mine.text)) return bad("a locked garment is there: unlock it first", 409);
    // every snapshot that holds it, as rename does: a swipe reads the turn again from the snapshot before
    for (const sn of readingsOf(state)) {
      const c = isObj(sn) && isObj(sn.chars) && ownKey(sn.chars, name) ? sn.chars[name] : null;
      if (!isObj(c)) continue;
      let its = itemsOf(c);
      if (!its.some((i) => i.id === id && i.kind === "wear")) continue;
      its = its.map((i) => {
        if (i.id !== id) return i;
        if (op === "item-slot") return { ...i, slot };
        const { state: _old, ...rest } = i;
        return states.length ? { ...rest, state: WEAR_STATES.filter((x) => states.includes(x)) } : rest;
      });
      if (op === "item-slot") {
        const settled = settleSlots(its, new Set([id]));
        its = settled.items;
        if (settled.off.length) {
          if (!isObj(sn.layout)) sn.layout = {};
          const lying = arr(sn.layout.objects).filter((o) => isObj(o));
          for (const o of settled.off) if (!lying.some((x) => str(x.id) === o.id)) lying.push(objectOf(o.id, o.item, NEARBY_WHERE));
          sn.layout.objects = lying;
        }
      }
      c.items = its;
      setItemTexts(c);
    }
    fsx.write(STATE_DIR + chatId + ".json", JSON.stringify(state, null, 2));
  } else if (op === "merge-character" || op === "apart-characters") {
    if (!existed) return bad("no Dashboard state yet", 404);
    const refused = peopleOp(fsx, chatId, state, ov, op, b);
    if (refused) return refused;
  } else if (op === "thread-add") {
    const text = cut(str(b.text), 300);
    if (!text) return bad("text required");
    const kind = b.kind === undefined ? "side" : b.kind;
    if (!THREAD_KINDS.includes(kind)) return bad("kind must be main, side or everyday");
    const parent = b.parent ? str(b.parent) : "";
    const threads = nowThreads();
    if (parent && !isOpenMain(threads, parent)) return bad("parent must be an open main thread");
    ov.counter += 1;
    const at = snap ? snap.turn || 0 : 0;
    if (questRoom(loadConfig(fsx), questCounts(threads), parent ? "side" : kind, parent)) {
      ov.threads.added.push({ id: "ut" + ov.counter, text, at: Date.now(), since: at, kind, ...(parent ? { parent } : {}) });
    } else {
      // a full limit is not a wall: the thread waits among the proposals, and the owner can swap it in
      ov.threads.queued.push({ id: "uq" + ov.counter, text, kind, ...(parent ? { parent } : {}), turn: at });
      queued = true;
    }
  } else if (op === "thread-edit") {
    const id = safeKey(str(b.id)) ? str(b.id) : "";
    const threads = nowThreads();
    const known = !!id && threads.some((t) => t.id === id);
    if (!known) return bad("no such thread", 404);
    const text = b.text === undefined ? undefined : cut(str(b.text), 300);
    if (b.text !== undefined && !text) return bad("text required");
    if (b.status !== undefined && b.status !== "open" && b.status !== "resolved") return bad("status must be open or resolved");
    if (b.kind !== undefined && !THREAD_KINDS.includes(b.kind)) return bad("kind must be main, side or everyday");
    const parent = b.parent === undefined ? undefined : b.parent ? str(b.parent) : null;
    if (parent && (parent === id || !isOpenMain(threads, parent))) return bad("parent must be another open main thread");
    if (text === undefined && b.status === undefined && b.kind === undefined && parent === undefined) return bad("nothing to change");
    const e = isObj(ov.threads.edits[id]) ? { ...ov.threads.edits[id] } : {};
    if (text !== undefined) e.text = text;
    if (b.status !== undefined) {
      e.status = b.status;
      e.at = snap ? snap.turn || 0 : 0;
    }
    if (b.kind !== undefined) e.kind = b.kind;
    if (parent !== undefined) e.parent = parent;
    ov.threads.edits[id] = e;
  } else if (op === "proposal-accept" || op === "proposal-reject") {
    const id = safeKey(str(b.id)) ? str(b.id) : "";
    const threads = nowThreads();
    const p = effectiveProposals(state, ov, threads).find((x) => x.id === id);
    if (!p) return bad("no such proposal", 404);
    const at = snap ? snap.turn || 0 : 0;
    const settle = () => {
      if (id.startsWith("uq")) ov.threads.queued = ov.threads.queued.filter((q) => !isObj(q) || q.id !== id);
      else ov.threads.dismissed = [...ov.threads.dismissed, id].slice(-200);
    };
    const editOfThread = (tid) => (isObj(ov.threads.edits[tid]) ? { ...ov.threads.edits[tid] } : {});
    if (p.type === "close") {
      // closing is the owner's yes; "keep" asks again only after as many checks as it took to get here
      const e = editOfThread(p.threadId);
      if (op === "proposal-accept") Object.assign(e, { status: "resolved", at });
      else e.keptAt = at;
      ov.threads.edits[p.threadId] = e;
    } else if (op === "proposal-accept") {
      const parent = p.parent && isOpenMain(threads, p.parent) ? p.parent : "";
      const kind = parent ? "side" : p.kind;
      if (!questRoom(loadConfig(fsx), questCounts(threads), kind, parent)) {
        // full: the owner names the open quest this one replaces
        const victim = threads.find((t) => t.id === str(b.replace) && t.status === "open" && (parent ? t.parent === parent : !t.parent && questKind(t) === kind));
        if (!victim) return bad("that kind is full: name an open quest of it to replace", 409);
        ov.threads.edits[victim.id] = { ...editOfThread(victim.id), status: "resolved", at };
      }
      ov.counter += 1;
      ov.threads.added.push({ id: "ut" + ov.counter, text: p.text, ...(str(p.done) ? { done: str(p.done) } : {}), at: Date.now(), since: at, kind: p.kind, ...(parent ? { parent } : {}), proposed: true });
    }
    settle();
  } else {
    return bad("unknown op");
  }
  saveOverlay(fsx, chatId, ov);
  return ok({ ok: true, ...(queued ? { queued: true } : {}), view: existed ? viewOf(fsx, chatId) : null });
}

/** DELETE /dashboard/other-seen {id?}: forget one unrecognised id, or all of them. */
function clearOtherSeen(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const q = isObj(req.query) ? req.query : {};
  const id = str(b.id !== undefined ? b.id : q.id);
  const raw = readJson(fsx, OTHER_SEEN_FILE, null);
  const seen = isObj(raw) && isObj(raw.seen) ? raw.seen : {};
  if (id) {
    if (!ownKey(seen, id)) return ok({ error: "no such id" }, 404);
    delete seen[id];
    fsx.write(OTHER_SEEN_FILE, JSON.stringify({ v: 1, seen }, null, 2));
  } else {
    try {
      fsx.remove(OTHER_SEEN_FILE);
    } catch {}
  }
  return ok({ ok: true, otherSeen: otherSeenRows(fsx, loadVocab(fsx)) });
}

function putEvents(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const list = arr(b.events);
  const byId = new Map();
  let skipped = 0;
  for (const e of list) {
    const row = cleanEventRow(e);
    if (row) byId.set(row.id, row);
    else skipped++;
  }
  // a row equal to its default is no change
  let rows = [...byId.values()].filter((r) => {
    const d = DEFAULT_VOCAB[r.id];
    return r.off || !d || !sameRow(r, d);
  });
  if (rows.length > MAX_EVENT_ROWS) {
    skipped += rows.length - MAX_EVENT_ROWS;
    rows = rows.slice(0, MAX_EVENT_ROWS);
  }
  writeEventRows(fsx, rows);
  return ok({ ...configBody(fsx), skipped });
}

function putConfig(req, fsx) {
  // the panel editor sends { enabled, values }; direct callers send a flat body
  const b0 = isObj(req.body) ? req.body : {};
  const b = isObj(b0.values) ? { ...b0, ...b0.values } : b0;
  // the panel switch is the mode: off = manual
  if (typeof b0.enabled === "boolean" && b.mode === undefined) b.mode = b0.enabled ? "sensor" : "manual";
  // the panel's one textarea per sensor prompt part
  for (const part of SENSOR_PARTS) {
    const v = b["sensorPart_" + part.key];
    if (typeof v === "string") b.sensorParts = { ...(isObj(b.sensorParts) ? b.sensorParts : {}), [part.key]: v };
  }
  // the panel's flat fields for the prompt insert
  if (b.insert !== undefined || b.insertTokens !== undefined) {
    b.injection = { ...(isObj(b.injection) ? b.injection : {}) };
    if (b.insert !== undefined) b.injection.enabled = b.insert;
    if (b.insertTokens !== undefined) b.injection.maxTokens = b.insertTokens;
  }
  writeConfig(fsx, nextConfig(storedConfig(fsx), b));
  return ok(configBody(fsx));
}

/** POST /dashboard/nudge: arm "Story, move" for the next reply; one pending nudge per chat, arming again replaces it. */
function armNudge(req, fsx) {
  const b = isObj(req.body) ? req.body : {};
  const chatId = String(b.chatId || "");
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  if (!readChat(fsx, chatId)) return ok({ error: "no such chat" }, 404);
  const twist = b.twist === true;
  const threadId = !twist && typeof b.threadId === "string" && b.threadId ? b.threadId : null;
  // the same threads the view shows: the newest snapshot of the active line, the user's edits applied
  if (threadId && !openThreadsAt(fsx, chatId, { op: "send" }).some((t) => t.id === threadId)) return ok({ error: "thread not open" }, 409);
  const nudge = { threadId, ...(twist ? { twist: true } : {}), at: Date.now() };
  fsx.write(NUDGE_DIR + chatId + ".json", JSON.stringify({ v: 1, ...nudge }));
  return ok({ ok: true, nudge });
}

// ---------- voice colours: one colour per person of the chat's registry ----------
// A reply that voices several characters (a card with several persons, or any chat the user turns it on for) paints each
// person's lines in their own colour. The people are the registry's (docs/ENTITY-REGISTRY.md: id, name, aliases), so a
// colour follows the person across spellings and a merge. The colours are kept per chat in dashboard/voices/<chatId>.json:
// { v: 1, mode: "auto" | "on" | "off", colors: { p1: "#rrggbb" }, hand: ["p2"] }. `hand` = picked by the user, never moved by a spread.
const VOICE_DIR = "dashboard/voices/";
// the first eight are the app's palette (src/lib/dialogue-voices.ts), so a group and a chat look alike
const VOICE_BASE = ["#e06c75", "#e5c07b", "#98c379", "#56b6c2", "#61afef", "#c678dd", "#d19a66", "#abb2bf"];
const HEX = /^#[0-9a-f]{6}$/i;

/** The k-th colour: the palette first, then hues spread by the golden angle (never the same twice). */
function voiceColorAt(k) {
  if (k < VOICE_BASE.length) return VOICE_BASE[k];
  const h = ((k - VOICE_BASE.length) * 137.508 + 20) % 360;
  const s = 0.55, l = 0.66;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const m = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(m - 3, 9 - m, 1));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return "#" + f(0) + f(8) + f(4);
}

/** Colours for `ids` that have none in `kept`: each takes the first colour nobody holds. Returns a new { id: colour }. */
function pickVoiceColors(ids, kept) {
  const out = { ...kept };
  const used = new Set(Object.values(out).map((c) => String(c).toLowerCase()));
  for (const id of ids) {
    if (out[id]) continue;
    let k = 0;
    while (used.has(voiceColorAt(k).toLowerCase())) k++;
    out[id] = voiceColorAt(k);
    used.add(out[id].toLowerCase());
  }
  return out;
}

/** The people who get a voice: the registry's persons that are not merged away, the user's own character excluded. */
function voicePeople(reg) {
  return arr(reg && reg.entities).filter((e) => e && e.kind === "person" && e.id !== "user" && !e.merged);
}

/** A card of several characters: two or more persons made from the same card. */
function isMultiCard(people) {
  const per = {};
  for (const e of people) if (e.src === "card" && e.card) per[e.card] = (per[e.card] || 0) + 1;
  return Object.values(per).some((n) => n >= 2);
}

/** Make the stored colours sound: only people who exist, only hex, none shared where a free colour is left. */
function voiceSettle(file, people, mode) {
  const ids = people.map((e) => e.id);
  const hand = arr(file.hand).filter((id) => ids.includes(id) && HEX.test(String(file.colors[id] || "")));
  const kept = {};
  for (const id of ids) if (HEX.test(String((file.colors || {})[id] || ""))) kept[id] = String(file.colors[id]).toLowerCase();
  // two people on one colour: the later one (not picked by hand) gets a free colour
  const seen = new Set(hand.map((id) => kept[id]));
  for (const id of ids) {
    const c = kept[id];
    if (!c || hand.includes(id)) continue;
    if (seen.has(c)) delete kept[id];
    else seen.add(c);
  }
  return { v: 1, mode, colors: pickVoiceColors(ids, kept), hand };
}

/** The name a person is shown by: the Dashboard's own name for them, else the longest of their names that ends the entity's name
 *  (a card heading "The Class Representative Yuki Tanaka" is shown as "Yuki Tanaka"), else the entity's name. */
function voiceName(e, shown) {
  if (shown) return shown;
  const own = arr(e.aliases).map((a) => (typeof a === "string" ? a : a && a.text)).filter((a) => typeof a === "string" && a);
  const tail = own.filter((a) => a !== e.name && String(e.name).toLowerCase().endsWith(" " + a.toLowerCase())).sort((x, y) => y.length - x.length)[0];
  return tail || e.name;
}

function voiceReply(chatId, file, people, active, shownBy) {
  return {
    chatId,
    mode: file.mode,
    active,
    people: people.map((e) => {
      const name = voiceName(e, shownBy[e.id]);
      // the other names a line can say them by; the long heading with a role in front of the name is not one of them (its first word is "The")
      const others = arr(e.aliases).map((a) => (typeof a === "string" ? a : a && a.text)).filter((a) => typeof a === "string" && a && a !== name && a !== e.name);
      return { id: e.id, name, aliases: others.filter((a, i) => others.indexOf(a) === i), color: active ? file.colors[e.id] || "" : "", hand: file.hand.includes(e.id) };
    }),
  };
}

/** GET /dashboard/voices?chatId= and POST {chatId, op: "on" | "off" | "auto" | "set" | "unset" | "spread", id?, color?, all?}. */
function voicesRoute(req, fsx) {
  const post = req.method === "POST";
  const src = post ? (isObj(req.body) ? req.body : {}) : req.query || {};
  const chatId = String(src.chatId || "");
  if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
  const stored = readJson(fsx, VOICE_DIR + chatId + ".json", null);
  const base = isObj(stored) ? stored : {};
  let mode = ["auto", "on", "off"].includes(base.mode) ? base.mode : "auto";
  let file = { v: 1, mode, colors: isObj(base.colors) ? base.colors : {}, hand: arr(base.hand) };
  const reg = regLoad(fsx, chatId, null);
  const people = voicePeople(reg);
  let changed = false;
  if (post) {
    const op = str(src.op);
    const id = str(src.id);
    if (op === "on" || op === "off" || op === "auto") { mode = op; changed = true; }
    else if (op === "set") {
      if (!people.some((e) => e.id === id) || !HEX.test(String(src.color || ""))) return ok({ error: "id and a #rrggbb colour required" }, 400);
      file.colors[id] = String(src.color).toLowerCase();
      file.hand = [...file.hand.filter((x) => x !== id), id];
      changed = true;
    } else if (op === "unset") {
      delete file.colors[id];
      file.hand = file.hand.filter((x) => x !== id);
      changed = true;
    } else if (op === "spread") {
      // every person not picked by hand (or everyone, with all) takes the colours again, in the order they came
      const all = parseBool(src.all) === true;
      if (all) file.hand = [];
      for (const e of people) if (!file.hand.includes(e.id)) delete file.colors[e.id];
      if (mode === "off") mode = "on";
      changed = true;
    } else return ok({ error: "unknown op" }, 400);
  }
  const active = mode === "on" || (mode === "auto" && isMultiCard(people));
  file = voiceSettle(file, people, mode);
  // colours are written only for a chat that uses them, and only when something changed
  if ((active || changed) && (changed || JSON.stringify(file) !== JSON.stringify(stored))) {
    try {
      fsx.write(VOICE_DIR + chatId + ".json", JSON.stringify(file));
    } catch {}
  }
  // the names the Dashboard shows (its personIds map a shown name to the registry id)
  const dash = readJson(fsx, "dashboard/state/" + chatId + ".json", null);
  const shownBy = {};
  if (isObj(dash) && isObj(dash.personIds)) for (const [n, id] of Object.entries(dash.personIds)) if (typeof id === "string" && !shownBy[id]) shownBy[id] = n;
  return ok(voiceReply(chatId, file, people, active, shownBy));
}

export function handleRoute(req, host) {
  const path = String((req && req.path) || "").split("?")[0];
  if (!path.startsWith("/dashboard/")) return null;
  const fsx = host.fs;
  const method = req.method;
  if (path === "/dashboard/update" && method === "POST") return readUpdate(req, host);
  if (path === "/dashboard/soul/rate" && method === "POST") return rateRoute(req, host);
  if (path === "/dashboard/soul-draft" && (method === "GET" || method === "DELETE")) return draftRoute(req, fsx);
  if (path === "/dashboard/soul-drafts" && method === "GET") return draftsRoute(fsx);
  if (path === "/dashboard/guests" && method === "GET") return guestsRoute(req, fsx);
  if (path === "/dashboard/soul/effects" && method === "POST") {
    const b = isObj(req.body) ? req.body : {};
    return ok({ effects: soulEffects(normalizeSoul(b.soul), loadVocab(fsx)) });
  }
  if (path === "/dashboard/quests" && method === "GET") return questsRoute(req, fsx);
  if (path === "/dashboard/state" && method === "GET") return readState(req, fsx);
  if (path === "/dashboard/inherit" && method === "POST") return inheritRoute(req, fsx);
  if (path === "/dashboard/calendar" && method === "POST") return calendarRoute(req, fsx);
  if (path === "/dashboard/clock" && method === "POST") return clockRoute(req, fsx);
  if (path === "/dashboard/pair" && method === "POST") return pairRoute(req, fsx);
  if (path === "/dashboard/agenda" && method === "POST") return agendaRoute(req, fsx);
  if (path === "/dashboard/agreement" && method === "POST") return agreementRoute(req, fsx);
  if (path === "/dashboard/leak" && method === "POST") return leakRoute(req, fsx);
  if (path === "/dashboard/preview" && method === "GET") return previewInsert(req, fsx);
  if (path === "/dashboard/sent" && method === "GET") return sentRoute(req, fsx);
  if (path === "/dashboard/notice" && method === "GET") {
    const chatId = String((req.query && req.query.chatId) || "");
    if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
    return ok({ notice: readJson(fsx, NOTICE_DIR + chatId + ".json", null) });
  }
  if (path === "/dashboard/nudge" && method === "POST") return armNudge(req, fsx);
  if (path === "/dashboard/nudge" && method === "DELETE") {
    const chatId = String((req.query && req.query.chatId) || "");
    if (!CHAT_ID.test(chatId)) return ok({ error: "chatId required" }, 400);
    try {
      fsx.remove(NUDGE_DIR + chatId + ".json");
    } catch {}
    return ok({ ok: true, nudge: null });
  }
  if (path === "/dashboard/config" && method === "GET") return ok(configBody(fsx));
  if (path === "/dashboard/config" && method === "PUT") return putConfig(req, fsx);
  if (path === "/dashboard/events" && method === "PUT") return putEvents(req, fsx);
  if (path === "/dashboard/other-seen" && method === "DELETE") return clearOtherSeen(req, fsx);
  if (path === "/dashboard/events" && method === "DELETE") {
    writeEventRows(fsx, []);
    return ok(configBody(fsx));
  }
  // "Restore default prompts" in the panel
  if (path === "/dashboard/config/prompts" && method === "DELETE") {
    const next = { ...storedConfig(fsx) };
    const only = str(req.query && req.query.part);
    const key = str(req.query && req.query.key);
    if (key) {
      // one whole prompt back to its default (soul, nudge, fast; sensor also drops its blocks)
      if (PROMPT_KEYS.includes(key)) delete next[key];
      if (key === "sensor") delete next.sensorParts;
    } else if (only) {
      // one part back to its default
      if (isObj(next.sensorParts)) {
        const sp = { ...next.sensorParts };
        delete sp[only];
        if (Object.keys(sp).length) next.sensorParts = sp;
        else delete next.sensorParts;
      }
    } else {
      for (const key of PROMPT_KEYS) delete next[key];
      delete next.sensorParts;
    }
    writeConfig(fsx, next);
    return ok(configBody(fsx));
  }
  if (path === "/dashboard/notes" && method === "POST") return notesRoute(req, fsx);
  if (path === "/dashboard/voices" && (method === "GET" || method === "POST")) return voicesRoute(req, fsx);
  return null;
}
