// Agents plugin (GitHub #127). The block between the two marker lines is generated: do not edit it.
// ==== BEGIN GENERATED: src/canvas-kit/boards/agent-check.js + agent-run.js (bun scripts/sync-agents-plugin.ts) ====
// The agent checker: the card set of an agent file (`vertep-canvas` v1, kind "agent"), the ports each card
// derives from its params, and the function that decides whether a file may be installed.
// Format reference: docs/DATA-FORMATS.md, "Agents".
//
// This file is PLAIN JAVASCRIPT ON PURPOSE, and it is the one source of truth. The editor and the install screen
// import it (typed by agent-check.d.ts); the runner plugin runs in the engine's QuickJS sandbox, which loads one
// file per plugin and has no imports, no TextEncoder and no crypto.subtle, so a generated copy of this file is
// pasted into the plugin (see test/rp-agent-check-sandbox.test.ts, which runs this source in a bare context).
// So: no import, no browser or Node globals, no async. Everything it needs is below.

const isObject = (v) => typeof v === 'object' && v !== null;
const isString = (v) => typeof v === 'string';
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
/** "node:port" -> [node, port]; a node id may itself hold a colon, the port never does. */
const splitEnd = (end) => {
  const i = end.lastIndexOf(':');
  return i < 0 ? [end, ''] : [end.slice(0, i), end.slice(i + 1)];
};
/** The Canvas envelope, read the way src/canvas-kit/graph.ts `fromFile` reads it (a test keeps the two equal). */
const readCanvasFile = (raw) => {
  if (!isObject(raw)) return { error: 'Not an object' };
  if (raw.format !== 'vertep-canvas') return { error: 'Wrong format' };
  if (raw.version !== 1) return { error: 'Unsupported version' };
  if (!isString(raw.kind)) return { error: 'Missing kind' };
  if (!isString(raw.title)) return { error: 'Missing title' };
  if (!Array.isArray(raw.nodes)) return { error: 'nodes must be an array' };
  if (!Array.isArray(raw.edges)) return { error: 'edges must be an array' };
  const nodes = [];
  for (const n of raw.nodes) {
    if (!isObject(n) || !isString(n.id) || !isString(n.type) || !isFiniteNumber(n.x) || !isFiniteNumber(n.y) || !isString(n.title)) return { error: 'Invalid node' };
    const node = { id: n.id, type: n.type, x: n.x, y: n.y, title: n.title };
    if (isString(n.subtitle)) node.subtitle = n.subtitle;
    if (isObject(n.params)) node.params = n.params;
    if (isString(n.note)) node.note = n.note;
    nodes.push(node);
  }
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) return { error: 'Duplicate node id' };
  const edges = [];
  for (const e of raw.edges) {
    if (!isObject(e) || !isString(e.id) || !isString(e.from) || !isString(e.to)) return { error: 'Invalid edge' };
    if (!ids.has(splitEnd(e.from)[0]) || !ids.has(splitEnd(e.to)[0])) return { error: `Edge ${e.id} references an unknown node` };
    edges.push(e.locked === true ? { id: e.id, from: e.from, to: e.to, locked: true } : { id: e.id, from: e.from, to: e.to });
  }
  const file = { format: 'vertep-canvas', version: 1, kind: raw.kind, title: raw.title, nodes, edges };
  if (isObject(raw.agent) && !Array.isArray(raw.agent)) file.agent = raw.agent;
  return { file };
};

const SOURCE_TYPE = {
  lastReply: 'text', lastUserMessage: 'text', history: 'text', card: 'text', persona: 'text', summary: 'text',
  authorNote: 'text', myPrevious: 'text', preGenInjections: 'text', parallelResults: 'text', litopysFacts: 'text', lorebook: 'text', growth: 'text', state: null,
};
/**
 * The Dashboard fields an agent may read (#132). The list is short on purpose: the user's own notes, the threads and
 * what the characters said stay closed. A `scene` field belongs to the scene; a `char` field to one character: the
 * `of` name on the Input entry (or the If operand), else the character who spoke last. Writing (#132) is the same list
 * without the read-only fields (DASH_WRITE_FIELDS). `date` is the in-story date as the Dashboard shows it (a world's own
 * calendar too) and `day` the day count of the story, 1 on the first day (#402): the sensor and the date popover stay the writers.
 */
const DASH_FIELDS = {
  present: { as: 'text' }, place: { as: 'text' }, weather: { as: 'text' }, date: { as: 'text' }, day: { as: 'number' },
  mood: { as: 'text', char: true }, condition: { as: 'text', char: true }, outfit: { as: 'text', char: true },
  holding: { as: 'text', char: true }, goal: { as: 'text', char: true },
  trust: { as: 'number', char: true }, comfort: { as: 'number', char: true }, attraction: { as: 'number', char: true },
  respect: { as: 'number', char: true }, affection: { as: 'number', char: true },
};
/** Read only: `present` decides who has an entry on the Dashboard at all; `date` and `day` belong to the sensor and the date popover. */
const DASH_READ_ONLY = ['present', 'date', 'day'];
/** The fields an agent may change: the readable ones except the read-only ones. */
const DASH_WRITE_FIELDS = Object.fromEntries(Object.entries(DASH_FIELDS).filter(([k]) => !DASH_READ_ONLY.includes(k)));
/** Where the host puts a Dashboard value for the executor: the field, and `field@name` when the entry names a character. */
const dashKey = (x) => (x?.of ? `${x.field}@${x.of}` : x?.field);
/** One `state` source (an Input entry or an If operand): the field must be on the list, with the right type and `of` only where it means something. */
function checkDashRead(o, where, err, node) {
  const spec = DASH_FIELDS[o.field];
  if (!spec) {
    err('E_DASH_FIELD', `${where}: the Dashboard field "${o.field}" is not available to agents. They can read: ${Object.keys(DASH_FIELDS).join(', ')}`, node);
    return;
  }
  if ((o.as ?? 'text') !== spec.as)
    err('E_DASH_TYPE', `${where}: "${o.field}" is a ${spec.as} field, so "as" must be "${spec.as}"`, node);
  if (o.of !== undefined && !spec.char)
    err('E_DASH_OF', `${where}: "${o.field}" belongs to the scene, so it takes no character name ("of")`, node);
  else if (o.of !== undefined && (!isString(o.of) || !o.of.trim() || o.of.length > 60))
    err('E_DASH_OF', `${where}: "of" is a character name of 1 to 60 characters`, node);
}
/**
 * What an If rule may read of the World DM's dice (#155): `die` is the fate die (the action's roll), the life die (the world
 * intervenes) or the pacing die (a step toward closeness); `what` is "rolled" (did that die put a note into this reply: yes or
 * no) or "outcome" (miss, no_but, yes_but or full; for the life die minor, notable or major; unknown when it did not roll).
 */
const DICE_DIES = ['fate', 'life', 'pace'];
const DICE_WHATS = { rolled: 'flag', outcome: 'text' };
/** The type of an If operand that reads a die. */
const diceType = (o) => DICE_WHATS[o?.what] ?? 'text';
function checkDiceRead(o, where, err, node) {
  if (!DICE_DIES.includes(o.die))
    err('E_DICE_OPERAND', `${where}: "die" must be one of ${DICE_DIES.join(', ')}`, node);
  if (!Object.prototype.hasOwnProperty.call(DICE_WHATS, o.what))
    err('E_DICE_OPERAND', `${where}: "what" must be one of ${Object.keys(DICE_WHATS).join(', ')}`, node);
}
const shapeType = (spec) => (spec === 'number' ? 'number' : spec === 'bool' ? 'flag' : 'text'); // enum:a|b and text are text
const PORT_ID = /^[A-Za-z0-9_-]+$/;
const slotsOf = (s) => [...new Set([...String(s ?? '').matchAll(/\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g)].map((m) => m[1]))];
const shapeOut = (shape) => Object.entries((shape ?? {})).map(([id, spec]) => ({ id, side: 'out', type: shapeType(spec) }));
const ownType = (as) => (as === 'number' ? 'number' : as === 'flag' ? 'flag' : 'text'); // a state value on a wire
const itemPorts = (item) => Object.entries((item ?? {})).map(([id, spec]) => ({ id, side: 'in', type: ownType(spec) }));
const scriptList = (v) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'object' && x !== null && typeof x.id === 'string');
const whenIn = [{ id: 'when', side: 'in', type: 'signal', optional: true }];
const whenDone = [{ id: 'when', side: 'in', type: 'signal', optional: true }, { id: 'done', side: 'out', type: 'signal' }];
const OUTPUT_TEXT_KINDS = ['prompt-insert', 'note', 'choices'];
const NEEDS_BY_OUTPUT = { 'prompt-insert': ['write:prompt'], note: ['show:note'], choices: ['show:choices'] };
/** Where a `prompt-insert` text goes in the outgoing prompt: after the history (the end of the last player message, the default), at the start of the system prompt, or at the end of the system prompt. */
const INSERT_POSITIONS = ['after-history', 'system-start', 'system-end'];
const AGENT_CARDS = {
  'agent.input': {
    label: 'Input', colorVar: '--k-data', hint: 'What the agent receives. What is not listed here, the agent cannot see.',
    ports: (p) => (p.give ?? []).map((g) => ({ id: g.id, side: 'out', type: g.source === 'state' ? (g.as === 'number' ? 'number' : 'text') : (SOURCE_TYPE[g.source] ?? 'text') })),
    needs: (p) => (p.give ?? []).map((g) => (g.source === 'state' ? `read:state.${g.field}` : `read:${g.source}`)),
  },
  'agent.output': {
    label: 'Output', colorVar: '--k-main', hint: 'Where the result goes: state, the prompt, a note or buttons.',
    ports: (p) => [{ id: 'in', side: 'in', type: OUTPUT_TEXT_KINDS.includes(p.kind) ? 'text' : 'signal' }],
    needs: (p) => NEEDS_BY_OUTPUT[p.kind] ?? [],
  },
  'text.template': {
    label: 'Template', colorVar: '--k-data', hint: 'Text with {{slots}}; every slot is an input.',
    ports: (p) => [...slotsOf(p.text).map((id) => ({ id, side: 'in', type: 'text' })), { id: 'text', side: 'out', type: 'text' }],
    needs: () => [],
  },
  'model.ask': {
    label: 'Ask the model', colorVar: '--k-model', hint: 'One model call: text, yes/no or JSON.', calls: 1,
    ports: (p) => {
      const out = p.answer?.as === 'json' ? shapeOut(p.answer.shape)
        : p.answer?.as === 'yesno' ? [{ id: 'answer', side: 'out', type: 'flag' }, { id: 'reason', side: 'out', type: 'text' }]
          : [{ id: 'text', side: 'out', type: 'text' }];
      return [...slotsOf(p.prompt).map((id) => ({ id, side: 'in', type: 'text' })), ...out];
    },
    needs: () => ['llm'],
  },
  'data.parse': {
    label: 'Parse JSON', colorVar: '--k-model', hint: 'Check text against a shape.',
    ports: (p) => [{ id: 'text', side: 'in', type: 'text' }, ...shapeOut(p.shape), { id: 'failed', side: 'out', type: 'signal' }],
    needs: () => [],
  },
  'logic.if': {
    label: 'If', colorVar: '--k-logic', hint: 'Yes, No or Unknown. Never calls the model.',
    ports: (p) => [
      ...(p.inputs ?? []).map((i) => ({ id: i.id, side: 'in', type: i.type })),
      ...['yes', 'no', 'unknown'].map((id) => ({ id, side: 'out', type: 'signal' })),
    ],
    needs: (p) => {
      const ops = (p.rows ?? []).flatMap((r) => [r.left, r.right]);
      return [...ops.filter((o) => o?.from === 'state').map((o) => `read:state.${o.field}`), ...(ops.some((o) => o?.from === 'dice') ? ['read:dice'] : [])];
    },
  },
  'logic.merge': {
    label: 'Merge', colorVar: '--k-logic', hint: 'Fires when any of its inputs fires.',
    ports: (p) => [...Array.from({ length: p.count ?? 2 }, (_, i) => ({ id: `i${i + 1}`, side: 'in', type: 'signal' })), { id: 'out', side: 'out', type: 'signal' }],
    needs: () => [],
  },
  'write.state': {
    label: 'Write to Dashboard', colorVar: '--k-write', hint: 'Queued, applied only after a successful run.',
    ports: (p) => [{ id: 'value', side: 'in', type: p.as === 'number' ? 'number' : 'text' }, { id: 'when', side: 'in', type: 'signal', optional: true }, { id: 'done', side: 'out', type: 'signal' }],
    needs: (p) => [`write:state.${p.field}`],
  },
  'write.growth': {
    label: 'Propose a block of the character\'s portrait', colorVar: '--k-write', hint: 'Adds a block to the "how they changed" portrait in the character\'s card memory: the text, the Profile section it belongs to, whether it changes that part, holds only with one person or adds something new. It waits for your yes and never edits the card.',
    ports: () => [
      { id: 'text', side: 'in', type: 'text' }, { id: 'section', side: 'in', type: 'text', optional: true }, { id: 'kind', side: 'in', type: 'text', optional: true },
      { id: 'title', side: 'in', type: 'text', optional: true }, { id: 'basis', side: 'in', type: 'text', optional: true },
      { id: 'who', side: 'in', type: 'text', optional: true }, { id: 'toward', side: 'in', type: 'text', optional: true },
      { id: 'when', side: 'in', type: 'signal', optional: true }, { id: 'done', side: 'out', type: 'signal' },
    ],
    needs: () => ['write:card.growth'],
  },
  'state.read': {
    label: 'Read own state', colorVar: '--k-data', hint: 'The current value of one of the agent\'s own fields.',
    ports: (p) => [{ id: 'value', side: 'out', type: ownType(p.as) }],
    needs: (p) => [`read:own.${p.field}`],
  },
  'state.set': {
    label: 'Set own state', colorVar: '--k-write', hint: 'Replaces the value of one own field. Queued like every write.',
    ports: (p) => [{ id: 'value', side: 'in', type: ownType(p.as) }, ...whenDone],
    needs: (p) => [`write:own.${p.field}`],
  },
  'state.add': {
    label: 'Add to own number', colorVar: '--k-write', hint: 'Adds or subtracts. The result is clamped by the field\'s limits; the code counts, not the model.',
    ports: () => [{ id: 'by', side: 'in', type: 'number', optional: true }, ...whenDone], // `by` or the card's own `amount`
    needs: (p) => [`write:own.${p.field}`],
  },
  'state.list': {
    label: 'Change own list', colorVar: '--k-write', hint: 'Add, update or remove one entry of an own list.',
    ports: (p) => [...(p.op === 'remove' ? [{ id: 'key', side: 'in', type: ownType((p.item ?? {})[p.key]) }] : itemPorts(p.item)), ...whenDone],
    needs: (p) => [`write:own.${p.field}`],
  },
  'random.dice': {
    label: 'Dice', colorVar: '--k-logic', hint: 'Rolls dice in code, never the model. The same reply always gets the same roll.',
    ports: () => [...whenIn, { id: 'total', side: 'out', type: 'number' }, { id: 'rolls', side: 'out', type: 'text' }],
    needs: () => [],
  },
  'random.pick': {
    label: 'Pick', colorVar: '--k-logic', hint: 'Picks one of your lines by weight, in code. The same reply always gets the same pick.',
    ports: () => [...whenIn, { id: 'text', side: 'out', type: 'text' }, { id: 'index', side: 'out', type: 'number' }],
    needs: () => [],
  },
  'text.extract': {
    label: 'Extract', colorVar: '--k-data', hint: 'Takes the part of a text a pattern matches. Never calls the model.',
    ports: () => [{ id: 'in', side: 'in', type: 'text' }, { id: 'match', side: 'out', type: 'text' }, { id: 'none', side: 'out', type: 'signal' }],
    needs: () => [],
  },
  'text.cut': {
    label: 'Cut', colorVar: '--k-data', hint: 'Keeps the first or last part of a text: characters, words or lines.',
    ports: () => [{ id: 'in', side: 'in', type: 'text' }, { id: 'text', side: 'out', type: 'text' }],
    needs: () => [],
  },
  'code.script': {
    label: 'Script', colorVar: '--k-logic', hint: 'Your own small program: values in, values out. It sees only what you wire in. No files, no internet, no clock.',
    ports: (p) => [
      ...scriptList(p.inputs).map((i) => ({ id: String(i.id), side: 'in', type: ownType(i.type) })),
      { id: 'when', side: 'in', type: 'signal', optional: true },
      ...scriptList(p.outputs).map((o) => ({ id: String(o.id), side: 'out', type: ownType(o.type) })),
      { id: 'failed', side: 'out', type: 'signal' },
    ],
    needs: () => ['run:code'],
  },
  note: { label: 'Note', colorVar: '--k-data', hint: 'A note for people; never sent to a model.', ports: () => [], needs: () => [] },
};
const OPS = {
  text: ['eq', 'neq', 'contains', 'notContains', 'in', 'isSet', 'isMissing', 'changed'],
  number: ['lt', 'lte', 'eq', 'gte', 'gt', 'between', 'isSet', 'isMissing', 'changed'],
  flag: ['isYes', 'isNo', 'isUnknown', 'changed'],
};
/** Longest cooldown of an If card, in runs of the agent. */
const IF_COOLDOWN_MAX = 50;
/** Where an Output of each kind may show its result. The first entry is the default place. */
const SHOW_BY_KIND = {
  'state-patch': ['log', 'feed', 'top1', 'top2', 'float', 'toast'],
  note: ['note', 'log', 'feed', 'top1', 'float'],
  'prompt-insert': ['inspector', 'note'],
  choices: ['bottom', 'log', 'float'],
};
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]))
    : v;
// SHA-256 in plain JS: the sandbox has no crypto.subtle. UTF-8 is encoded by hand for the same reason.
const utf8 = (str) => {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) { const d = str.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
};
const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const sha256Hex = (text) => {
  const bytes = utf8(text);
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bits >>> (i * 8)) & 255); // lengths under 512 MB
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
};
/** Hash of what the agent IS: the header (without `derived`), the cards without their position, the wires. Moving a card does not change it. */
const agentHash = (f) => {
  const { derived: _derived, ...agent } = (f.agent ?? {});
  const nodes = f.nodes.map(({ x: _x, y: _y, ...n }) => n);
  return `sha256:${sha256Hex(JSON.stringify(canon({ agent, nodes, edges: f.edges })))}`;
};
const FIELD_ID = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
const SCALARS = ['number', 'text', 'flag'];
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** The `state` section of the header: fields the agent owns. Returns only the well-formed fields, so later checks do not trip over a broken one. */
function checkState(raw, err) {
  const out = {};
  if (raw === undefined)
    return out;
  if (!isObj(raw)) {
    err('E_STATE_FIELD', 'agent.state must be an object of fields');
    return out;
  }
  const entries = Object.entries(raw);
  if (entries.length > 40)
    err('E_STATE_LIMIT', 'An agent may own at most 40 state fields');
  for (const [id, spec] of entries) {
    if (!FIELD_ID.test(id)) {
      err('E_STATE_FIELD', `State field "${id}": the name may use letters, digits, _ and -, and starts with a letter`);
      continue;
    }
    if (!isObj(spec) || ![...SCALARS, 'list'].includes(spec.type)) {
      err('E_STATE_FIELD', `State field "${id}": type must be number, text, flag or list`);
      continue;
    }
    if (spec.type === 'number') {
      const nums = ['min', 'max', 'start'].filter((k) => spec[k] !== undefined);
      if (nums.some((k) => !Number.isFinite(spec[k]))) {
        err('E_STATE_FIELD', `State field "${id}": min, max and start must be numbers`);
        continue;
      }
      if (spec.min !== undefined && spec.max !== undefined && spec.min > spec.max) {
        err('E_STATE_FIELD', `State field "${id}": min is above max`);
        continue;
      }
      if (spec.start !== undefined && ((spec.min !== undefined && spec.start < spec.min) || (spec.max !== undefined && spec.start > spec.max))) {
        err('E_STATE_FIELD', `State field "${id}": start is outside min..max`);
        continue;
      }
    }
    if (spec.type === 'text' && spec.start !== undefined && typeof spec.start !== 'string') {
      err('E_STATE_FIELD', `State field "${id}": start must be text`);
      continue;
    }
    if (spec.type === 'flag' && spec.start !== undefined && typeof spec.start !== 'boolean') {
      err('E_STATE_FIELD', `State field "${id}": start must be true or false`);
      continue;
    }
    if (spec.type === 'list') {
      if (!Number.isInteger(spec.max) || spec.max < 1 || spec.max > 500) {
        err('E_STATE_LIMIT', `State field "${id}": a list needs max, a whole number from 1 to 500`);
        continue;
      }
      const item = isObj(spec.item) ? Object.entries(spec.item) : [];
      if (!item.length || item.length > 8 || item.some(([k, t]) => !FIELD_ID.test(k) || !SCALARS.includes(t))) {
        err('E_STATE_FIELD', `State field "${id}": a list needs "item", 1 to 8 fields of type number, text or flag`);
        continue;
      }
      out[id] = { type: 'list', item: Object.fromEntries(item) };
      continue;
    }
    out[id] = { type: spec.type };
  }
  return out;
}
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const PATTERN_MAX = 200;
const PICK_MAX = 40;
/** A pattern that can run for a very long time on a short text: a quantified group that holds a quantifier or an alternation, or a back reference. The run is stopped by the sandbox after seconds, so refuse these up front. */
const riskyPattern = (src) => /\\[1-9]/.test(src) || /\((?:[^()\\]|\\.)*(?:[*+]|\{\d|\|)(?:[^()\\]|\\.)*\)[*+{]/.test(src);
/** What each Input source that gives a list reads at most; the host clamps a number outside it and ignores a wrong one. */
const GIVE_LIMITS = { history: { key: 'last', max: 60 }, litopysFacts: { key: 'limit', max: 60 }, lorebook: { key: 'limit', max: 20 } };
/** A count on an Input source that the host would change on its own: said here, so it is not silent. */
function checkGiveLimits(n, warn) {
  const w = (msg) => warn('W_LIMIT', `"${n.title}": ${msg}`, n.id);
  for (const g of n.params?.give ?? []) {
    if (g?.source === 'card' && g.tokens !== undefined && !isInt(g.tokens, 100, 100000))
      w(`${g.id}: tokens must be a whole number from 100 to 100000, so the usual size is used`);
    const lim = GIVE_LIMITS[g?.source];
    if (!lim) continue;
    const v = g[lim.key];
    if (v !== undefined && !isInt(v, 1, lim.max))
      w(Number.isInteger(v) && v > lim.max ? `${g.id}: ${lim.key} ${v} is over ${lim.max}, so ${lim.max} is used` : `${g.id}: ${lim.key} must be a whole number from 1 to ${lim.max}, so the default is used`);
    if (g.source === 'history' && g.tokens !== undefined && !isInt(g.tokens, 100, 100000))
      w(Number.isInteger(g.tokens) && g.tokens > 100000 ? `${g.id}: tokens ${g.tokens} is over 100000, so 100000 is used` : `${g.id}: tokens must be a whole number from 100 to 100000, so no cap is applied`);
  }
}
/** The parameters of the dice, pick, extract and cut cards. */
function checkCodeCard(n, err) {
  const p = n.params ?? {};
  const bad = (code, msg) => err(code, `"${n.title}": ${msg}`, n.id);
  if (n.type === 'random.dice') {
    if (p.count !== undefined && !isInt(p.count, 1, 20)) bad('E_PARAM', 'count is a whole number from 1 to 20');
    if (p.sides !== undefined && !isInt(p.sides, 2, 1000)) bad('E_PARAM', 'sides is a whole number from 2 to 1000');
    if (p.bonus !== undefined && !isInt(p.bonus, -1000, 1000)) bad('E_PARAM', 'bonus is a whole number from -1000 to 1000');
  } else if (n.type === 'random.pick') {
    const items = Array.isArray(p.items) ? p.items : [];
    if (items.length < 2 || items.length > PICK_MAX) bad('E_PARAM', `a pick needs 2 to ${PICK_MAX} lines`);
    else if (items.some((i) => !isObj(i) || typeof i.text !== 'string' || !i.text.trim() || i.text.length > 400 || (i.weight !== undefined && !isInt(i.weight, 1, 100))))
      bad('E_PARAM', 'every line needs text (up to 400 characters) and a weight from 1 to 100 or none');
  } else if (n.type === 'text.extract') {
    const flags = p.flags === undefined ? '' : p.flags;
    if (typeof p.pattern !== 'string' || !p.pattern || p.pattern.length > PATTERN_MAX) { bad('E_PARAM', `pattern is text of 1 to ${PATTERN_MAX} characters`); return; }
    if (typeof flags !== 'string' || !/^[ims]{0,3}$/.test(flags) || new Set(flags).size !== flags.length) bad('E_PARAM', 'flags may be i, m and s');
    let groups = 0;
    try { groups = new RegExp(p.pattern + '|', typeof flags === 'string' && /^[ims]{0,3}$/.test(flags) ? flags : '').exec('').length - 1; }
    catch { bad('E_REGEX', 'the pattern is not a valid regular expression'); return; }
    if (riskyPattern(p.pattern)) bad('E_REGEX_RISK', 'a repeated group that holds a repeat or a choice can take very long on some texts; write it without nesting');
    if (p.group !== undefined && (!isInt(p.group, 0, 9) || p.group > groups)) bad('E_PARAM', `group is a whole number from 0 to ${groups}, the groups the pattern has`);
    if (p.all !== undefined && typeof p.all !== 'boolean') bad('E_PARAM', 'all is true or false');
    if (p.join !== undefined && (typeof p.join !== 'string' || p.join.length > 20)) bad('E_PARAM', 'join is text of up to 20 characters');
  } else if (n.type === 'text.cut') {
    if (!['first', 'last'].includes(p.keep)) bad('E_PARAM', 'keep is first or last');
    if (!['chars', 'words', 'lines'].includes(p.unit)) bad('E_PARAM', 'unit is chars, words or lines');
    if (!isInt(p.n, 1, 20000)) bad('E_PARAM', 'n is a whole number from 1 to 20000');
  }
}
/** Limits of the Script card (the engine enforces its own on the sandbox: .fork/handoff/script-card/DESIGN.md in the engine repo). */
const SCRIPT_LIMITS = { code: 8000, ports: 8, perAgent: 6 };
/** The parameters of a Script card. */
function checkScript(n, err) {
  const p = n.params ?? {};
  const bad = (code, msg) => err(code, `"${n.title}": ${msg}`, n.id);
  if (typeof p.code !== 'string' || !p.code.trim()) { bad('E_PARAM', 'the script has no code'); return; }
  if (p.code.length > SCRIPT_LIMITS.code) bad('E_PARAM', `the code is longer than ${SCRIPT_LIMITS.code} characters`);
  for (const key of ['inputs', 'outputs']) {
    const list = p[key];
    if (!Array.isArray(list) || list.length > SCRIPT_LIMITS.ports || (key === 'outputs' && !list.length)) {
      bad('E_PARAM', key === 'outputs' ? `outputs is a list of 1 to ${SCRIPT_LIMITS.ports} values the script gives back` : `inputs is a list of up to ${SCRIPT_LIMITS.ports} values the script receives`);
      continue;
    }
    const seen = new Set();
    for (const x of list) {
      if (!isObj(x) || typeof x.id !== 'string' || !FIELD_ID.test(x.id) || !SCALARS.includes(x.type)) { bad('E_PARAM', `every ${key === 'inputs' ? 'input' : 'output'} needs an id (letters, digits, _ and -, starting with a letter) and a type: number, text or flag`); continue; }
      if (x.id === 'when' || x.id === 'failed') bad('E_PARAM', `"${x.id}" is taken by the card itself; pick another name`);
      if (seen.has(x.id)) bad('E_PARAM', `${key} lists "${x.id}" twice`);
      seen.add(x.id);
    }
  }
  if (p.code.length <= SCRIPT_LIMITS.code && typeof Function === 'function') {
    try { new Function('input', 'seed', '"use strict";\n' + p.code); }
    catch (e) { if (e && e.name === 'SyntaxError') bad('E_SCRIPT_SYNTAX', `the code does not parse: ${String(e.message).slice(0, 120)}`); }
  }
}
const WIDGET_BIND = { meter: 'number', number: 'number', counter: 'number', table: 'list', list: 'list', log: 'list', text: 'text', grid: 'list' };
/** The `grid` widget: a board of cols x rows tiles, each tile coloured by a state kept in a list (docs/DATA-FORMATS.md, "Agents"). */
const GRID_TONES = ['ok', 'info', 'warn', 'bad', 'accent', 'muted'];
const GRID_LIMITS = { size: 16, legend: 8, send: 200 };
const PANEL_PLACES = ['top1', 'top2', 'float'];
const TPL_TAGS = /<\s*(script|iframe|object|embed|link|meta|base|form|frame|frameset|applet|foreignobject)\b/i;
const TPL_BAD = [
  /[\s"'/]on[a-z]{2,}\s*=/i, // event handlers
  /(?:^|[\s"'/])(?:src|srcdoc|href|xlink:href|action|formaction|poster|background)\s*=/i, // anything the browser would load or follow
  /url\s*\(/i, /@import/i, /javascript:/i, /expression\s*\(/i,
];
/** Template slots of an html widget: `{{field}}`, `{{#each list}}…{{/each}}` (fields of the entry inside), `{{#if field}}…{{/if}}`. */
function checkTemplate(tpl, state, where, err) {
  if (TPL_TAGS.test(tpl) || TPL_BAD.some((re) => re.test(tpl))) {
    err('E_TPL_FORBIDDEN', `${where}: the template has markup that can run code or load something (script, frames, event handlers, src/href, url())`);
    return;
  }
  const stack = [];
  const scopeNow = () => { const top = [...stack].reverse().find((x) => x.kind === 'each'); return top ? top.scope : Object.fromEntries(Object.entries(state).map(([k, v]) => [k, v.type])); };
  for (const m of tpl.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) {
    const tag = m[1];
    if (tag === '/each' || tag === '/if') {
      if (stack.pop()?.kind !== tag.slice(1)) {
        err('E_TPL_UNCLOSED', `${where}: {{${tag}}} closes something that is not open`);
        return;
      }
      continue;
    }
    const open = /^#(each|if)\s+([A-Za-z][A-Za-z0-9_-]*)$/.exec(tag);
    if (open) {
      const field = open[2];
      const scope = scopeNow();
      if (!(field in scope)) {
        err('E_TPL_FIELD', `${where}: {{${tag}}} names "${field}", which is not a field here`);
        return;
      }
      if (open[1] === 'each') {
        if (stack.some((x) => x.kind === 'each')) {
          err('E_TPL_FIELD', `${where}: {{#each}} inside {{#each}} is not supported`);
          return;
        }
        if (scope[field] !== 'list') {
          err('E_TPL_FIELD', `${where}: {{#each ${field}}} needs a list field`);
          return;
        }
        stack.push({ kind: 'each', scope: state[field].item });
      }
      else
        stack.push({ kind: 'if', scope: null });
      continue;
    }
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(tag)) {
      err('E_TPL_FIELD', `${where}: {{${tag}}} is not a field, {{#each}} or {{#if}}`);
      return;
    }
    const t = scopeNow()[tag];
    if (!t) {
      err('E_TPL_FIELD', `${where}: {{${tag}}} is not a field here`);
      return;
    }
    if (t === 'list') {
      err('E_TPL_FIELD', `${where}: {{${tag}}} is a list; use {{#each ${tag}}}`);
      return;
    }
  }
  if (stack.length)
    err('E_TPL_UNCLOSED', `${where}: {{#${stack[stack.length - 1].kind}}} is never closed`);
}
/** What is wrong with one template, for the editor: `[{code, message}]`, empty when it is fine. `state` is the agent's `state` (the shape the checker reads). */
function templateProblems(tpl, state) {
  const out = [];
  if (typeof tpl !== 'string' || !tpl.trim())
    return [{ code: 'E_WIDGET', message: 'The template is empty' }];
  if (tpl.length > 8192)
    return [{ code: 'E_WIDGET', message: 'The template is longer than 8192 characters' }];
  checkTemplate(tpl, state ?? {}, 'Template', (code, message) => out.push({ code, message: message.replace(/^Template: /, '') }));
  return out;
}
/** The `grid` widget's own params: the size, which entry fields give the column, the row and the tile's state, and the legend. */
function checkGrid(w, field, where, err) {
  const max = GRID_LIMITS.size;
  for (const k of ['cols', 'rows'])
    if (!isInt(w[k], 1, max)) err('E_WIDGET', `${where}: grid needs ${k}, a whole number from 1 to ${max}`);
  const item = field.item ?? {};
  const named = (k, type) => typeof w[k] === 'string' && item[w[k]] === type;
  if (!named('x', 'number') || !named('y', 'number') || w.x === w.y)
    err('E_BIND', `${where}: grid needs x and y, two different number fields of the entries of "${w.bind}"`);
  if (!named('cell', 'text'))
    err('E_BIND', `${where}: grid needs cell, a text field of the entries of "${w.bind}" that holds the tile's state`);
  // `send`: a tap on a tile puts this text in the message box (nothing is sent); slots {{col}}, {{row}} and {{state}} (#273)
  if (w.send !== undefined) {
    if (typeof w.send !== 'string' || !w.send.trim() || w.send.length > GRID_LIMITS.send)
      err('E_WIDGET', `${where}: send is text of 1-${GRID_LIMITS.send} characters`);
    else {
      const bad = [...w.send.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]).filter((s) => !['col', 'row', 'state'].includes(s));
      if (bad.length) err('E_WIDGET', `${where}: send may use only the slots {{col}}, {{row}} and {{state}}, not {{${bad[0]}}}`);
    }
  }
  const legend = w.legend;
  if (!Array.isArray(legend) || !legend.length || legend.length > GRID_LIMITS.legend) {
    err('E_WIDGET', `${where}: grid needs a legend of 1-${GRID_LIMITS.legend} states`);
    return;
  }
  const seen = new Set();
  for (const [i, l] of legend.entries()) {
    const at = `${where}, legend ${i + 1}`;
    if (!isObj(l) || typeof l.value !== 'string' || !l.value || l.value.length > 40 || seen.has(l.value))
      err('E_WIDGET', `${at}: value is text of 1-40 characters, different from the others`);
    else
      seen.add(l.value);
    if (!isObj(l)) continue;
    if (typeof l.label !== 'string' || !l.label.trim() || l.label.length > 30)
      err('E_WIDGET', `${at}: label is text of 1-30 characters`);
    if (!GRID_TONES.includes(l.tone))
      err('E_WIDGET', `${at}: tone must be one of ${GRID_TONES.join(', ')}`);
    if (l.mark !== undefined && (typeof l.mark !== 'string' || !l.mark || [...l.mark].length > 2))
      err('E_WIDGET', `${at}: mark is 1 or 2 characters`);
  }
}
/** The `panels` section: what the agent shows beside the chat. A description, never code. */
function checkPanels(raw, state, err) {
  if (raw === undefined)
    return 0;
  if (!Array.isArray(raw) || raw.length > 4) {
    err('E_PANEL', 'agent.panels must be a list of at most 4 panels');
    return 0;
  }
  const ids = new Set();
  for (const [i, pn] of raw.entries()) {
    const at = `Panel ${i + 1}`;
    if (!isObj(pn) || !/^[a-z0-9][a-z0-9-]{0,30}$/.test(pn.id ?? '') || ids.has(pn.id)) {
      err('E_PANEL', `${at}: needs a unique lowercase id`);
      continue;
    }
    ids.add(pn.id);
    if (typeof pn.title !== 'string' || !pn.title.trim() || pn.title.length > 60)
      err('E_PANEL', `${at}: title must be text of 1-60 characters`);
    if (pn.place !== undefined && !PANEL_PLACES.includes(pn.place))
      err('E_PANEL', `${at}: place must be one of ${PANEL_PLACES.join(', ')}`);
    if (!Array.isArray(pn.widgets) || !pn.widgets.length || pn.widgets.length > 20) {
      err('E_PANEL', `${at}: needs 1-20 widgets`);
      continue;
    }
    for (const [j, w] of pn.widgets.entries()) {
      const where = `${at}, widget ${j + 1}`;
      if (!isObj(w)) {
        err('E_WIDGET', `${where}: not an object`);
        continue;
      }
      if (w.w === 'actions') {
        const items = Array.isArray(w.items) ? w.items : [];
        if (!items.length || items.length > 8 || items.some((x) => !isObj(x) || typeof x.label !== 'string' || !x.label.trim() || typeof x.send !== 'string' || !x.send.trim() || x.send.length > 500))
          err('E_WIDGET', `${where}: actions needs 1-8 items, each with a label and a "send" text up to 500 characters`);
        continue;
      }
      if (w.w === 'html') {
        // two modes: a template the author wrote (fixed look), or a text field the model writes the markup into
        if (w.template !== undefined && w.bind !== undefined)
          err('E_WIDGET', `${where}: html takes a template or a bind, not both`);
        else if (w.bind !== undefined) {
          if (state[w.bind]?.type !== 'text')
            err('E_BIND', `${where}: bind "${w.bind}" must be a text field in agent.state (the markup the model writes goes there)`);
        }
        else if (typeof w.template !== 'string' || !w.template.trim() || w.template.length > 8192)
          err('E_WIDGET', `${where}: html needs a template of up to 8192 characters, or a bind to a text field`);
        else
          checkTemplate(w.template, state, where, err);
        if (w.height !== undefined && (!Number.isInteger(w.height) || w.height < 40 || w.height > 600))
          err('E_WIDGET', `${where}: height is a whole number of pixels from 40 to 600`);
        continue;
      }
      const want = WIDGET_BIND[w.w];
      if (!want) {
        err('E_WIDGET', `${where}: unknown widget "${w.w}"`);
        continue;
      }
      const field = state[w.bind];
      if (!field) {
        err('E_BIND', `${where}: bind "${w.bind}" is not a field in agent.state`);
        continue;
      }
      if (field.type !== want) {
        err('E_BIND', `${where}: a ${w.w} shows a ${want} field, but "${w.bind}" is ${field.type}`);
        continue;
      }
      if (w.w === 'grid') {
        checkGrid(w, field, where, err);
        continue;
      }
      if (w.w === 'table' && (!Array.isArray(w.columns) || !w.columns.length || w.columns.some((c) => typeof c !== 'string' || !(c in field.item))))
        err('E_BIND', `${where}: columns must be fields of the entries of "${w.bind}"`);
    }
  }
  return raw.length;
}
/** A "Write to Dashboard" card: the field must be one agents may change, with the right type; `of` only for a character field; a clamp only for numbers. */
function checkDashWrite(n, err) {
  const p = (n.params ?? {});
  const where = `"${n.title}"`;
  const spec = DASH_WRITE_FIELDS[p.field];
  if (!spec) {
    err('E_DASH_FIELD', DASH_READ_ONLY.includes(p.field)
      ? `${where}: the Dashboard field "${p.field}" can be read but not changed (${p.field === 'present' ? 'it decides who is on the Dashboard' : 'the sensor and the date popover write it'})`
      :`${where}: the Dashboard field "${p.field}" is not available to agents. They can change: ${Object.keys(DASH_WRITE_FIELDS).join(', ')}`, n.id);
    return;
  }
  if ((p.as ?? 'text') !== spec.as)
    err('E_DASH_TYPE', `${where}: "${p.field}" is a ${spec.as} field, so "as" must be "${spec.as}"`, n.id);
  if (p.of !== undefined && !spec.char)
    err('E_DASH_OF', `${where}: "${p.field}" belongs to the scene, so it takes no character name ("of")`, n.id);
  else if (p.of !== undefined && (!isString(p.of) || !p.of.trim() || p.of.length > 60))
    err('E_DASH_OF', `${where}: "of" is a character name of 1 to 60 characters`, n.id);
  if (p.clamp !== undefined) {
    const c = p.clamp;
    if (spec.as !== 'number')
      err('E_DASH_CLAMP', `${where}: a clamp belongs to a number field; "${p.field}" is text`, n.id);
    else if (!isObject(c) || ['min', 'max', 'maxStep'].some((k) => c[k] !== undefined && !Number.isFinite(c[k])) || (Number.isFinite(c.min) && Number.isFinite(c.max) && c.min > c.max) || (Number.isFinite(c.maxStep) && c.maxStep < 0))
      err('E_DASH_CLAMP', `${where}: clamp takes numbers min, max and maxStep (not below 0), with min not above max`, n.id);
  }
}
/** Extra rules of the four cards that touch the agent's own state: the field must exist, with the type the card says. */
function checkStateCard(n, state, err) {
  const p = (n.params ?? {});
  const f = state[p.field];
  if (!f) {
    err('E_STATE_UNKNOWN', `"${n.title}" uses the field "${p.field}", which is not in agent.state`, n.id);
    return;
  }
  if (n.type === 'state.add') {
    if (f.type !== 'number')
      err('E_STATE_TYPE', `"${n.title}" adds to "${p.field}", which is ${f.type}, not number`, n.id);
    return;
  }
  if (n.type === 'state.read' || n.type === 'state.set') {
    if (f.type === 'list' || f.type !== p.as)
      err('E_STATE_TYPE', `"${n.title}" says ${p.as}, but "${p.field}" is ${f.type}. Lists change only through a "Change own list" card`, n.id);
    return;
  }
  // state.list
  if (f.type !== 'list') {
    err('E_STATE_TYPE', `"${n.title}" changes a list, but "${p.field}" is ${f.type}`, n.id);
    return;
  }
  if (!['add', 'update', 'upsert', 'remove'].includes(p.op)) {
    err('E_STATE_OP', `"${n.title}": op must be add, update, upsert or remove`, n.id);
    return;
  }
  if (p.op !== 'add' && !(p.key in f.item))
    err('E_STATE_TYPE', `"${n.title}": key "${p.key}" is not a field of the entries of "${p.field}"`, n.id);
  if (JSON.stringify(canon(p.item)) !== JSON.stringify(canon(f.item)))
    err('E_STATE_TYPE', `"${n.title}": item does not match the entries of "${p.field}"`, n.id);
}
/** The most model calls an agent may make one behind another. The runner takes one pass for each, plus the pass that commits (the Agents plugin's `limits.passes` is this plus one). */
const AGENT_MAX_ROUNDS = 7;
/** Checks an agent file. `derived` is what the file ought to declare (needs, calls, hash); a file that declares something else is refused. */
function validateAgent(raw) {
  const errors = [];
  const warnings = [];
  const err = (code, message, node) => errors.push({ code, message, ...(node ? { node } : {}) });
  const warn = (code, message, node) => warnings.push({ code, message, ...(node ? { node } : {}) });
  const parsed = readCanvasFile(raw);
  if ('error' in parsed || parsed.file.kind !== 'agent')
    return { errors: [{ code: 'E_ENVELOPE', message: 'Not a vertep-canvas v1 file of kind "agent"' }], warnings, derived: null };
  const f = parsed.file;
  const a = (f.agent ?? {});
  if (a.formatVersion !== 1)
    err('E_FORMAT_VERSION', 'agent.formatVersion must be 1');
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(a.id ?? ''))
    err('E_ID', 'agent.id must be a lowercase slug of 2-41 characters');
  if (!['before', 'parallel', 'after', 'manual'].includes(a.trigger?.when))
    err('E_TRIGGER', 'trigger.when must be before, parallel, after or manual');
  if (a.trigger?.scan !== undefined && !(Number.isInteger(a.trigger.scan) && a.trigger.scan >= 1 && a.trigger.scan <= 50))
    err('E_TRIGGER', 'trigger.scan must be a whole number from 1 to 50');
  if (a.trigger?.when === 'parallel' && f.nodes.some((n) => n.type === 'agent.output' && n.params?.kind === 'prompt-insert')) {
    err('E_PARALLEL_INSERT', 'A parallel agent runs beside the reply, so its text cannot reach this reply. Use "before" for a prompt insert, or write to state');
  }
  const state = checkState(a.state, err);
  const byId = new Map();
  for (const n of f.nodes) {
    if (byId.has(n.id))
      err('E_DUP_NODE', `Two cards share the id ${n.id}`, n.id);
    byId.set(n.id, n);
  }
  const ports = new Map();
  const needs = new Set();
  let maxCalls = 0;
  for (const n of f.nodes) {
    const card = AGENT_CARDS[n.type];
    if (!card) {
      warn('W_UNKNOWN_TYPE', `Card "${n.title}" has an unknown type ${n.type}; it is kept, shown grey, and the agent will not run`, n.id);
      continue;
    }
    const p = (n.params ?? {});
    const list = card.ports(p);
    for (const pt of list)
      if (!PORT_ID.test(pt.id))
        err('E_PORT_ID', `Port id "${pt.id}" on "${n.title}" may use only letters, digits, _ and -`, n.id);
    ports.set(n.id, list);
    for (const t of card.needs(p))
      needs.add(t);
    maxCalls += card.calls ?? 0;
    if (n.type === 'agent.input') {
      checkGiveLimits(n, warn);
      for (const g of p.give ?? []) {
        if (g?.source === 'state') checkDashRead(g, `"${n.title}" (${g.id})`, err, n.id);
        // `optional`: a source with nothing for this chat arrives as an empty text instead of skipping every card that needs it (#403)
        if (g?.optional !== undefined && typeof g.optional !== 'boolean')
          err('E_INPUT_OPTIONAL', `"${n.title}" (${g.id}): optional must be true or false`, n.id);
        else if (g?.optional === true && g.source === 'state' && DASH_FIELDS[g.field]?.as === 'number')
          err('E_INPUT_OPTIONAL', `"${n.title}" (${g.id}): "${g.field}" is a number, which cannot arrive as an empty text, so it cannot be optional`, n.id);
      }
    }
    if (n.type === 'logic.if')
      for (const r of p.rows ?? [])
        for (const o of [r.left, r.right])
          if (o?.from === 'state') checkDashRead(o, `A rule in "${n.title}"`, err, n.id);
          else if (o?.from === 'dice') checkDiceRead(o, `A rule in "${n.title}"`, err, n.id);
    if (n.type === 'write.state')
      checkDashWrite(n, err);
    if (n.type.startsWith('state.'))
      checkStateCard(n, state, err);
    if (n.type === 'code.script')
      checkScript(n, err);
    if (n.type.startsWith('random.') || n.type.startsWith('text.') && n.type !== 'text.template')
      checkCodeCard(n, err);
    if (n.type === 'model.ask' && !a.models?.[p.role])
      err('E_ROLE', `"${n.title}" asks for the model role "${p.role}", which agent.models does not declare`, n.id);
    // batchKey: Ask cards of different agents with the same key (and model) are asked in one request; null or missing = never batched
    if (n.type === 'model.ask' && p.batchKey !== undefined && p.batchKey !== null && !(isString(p.batchKey) && /^[A-Za-z0-9_-]{1,40}$/.test(p.batchKey)))
      err('E_BATCH_KEY', `"${n.title}": batchKey is empty or up to 40 letters, digits, "_" and "-"`, n.id);
    if (n.type === 'logic.if') {
      const inTypes = Object.fromEntries((p.inputs ?? []).map((i) => [i.id, i.type]));
      if (!(p.rows ?? []).length)
        err('E_IF_EMPTY', `"${n.title}" has no rules`, n.id);
      for (const k of ['edge', 'once'])
        if (p[k] !== undefined && typeof p[k] !== 'boolean')
          err('E_IF_FIRE', `"${n.title}": ${k} must be true or false`, n.id);
      if (p.cooldown !== undefined && !(Number.isInteger(p.cooldown) && p.cooldown >= 0 && p.cooldown <= IF_COOLDOWN_MAX))
        err('E_IF_FIRE', `"${n.title}": cooldown must be a whole number from 0 to ${IF_COOLDOWN_MAX}`, n.id);
      for (const r of p.rows ?? []) {
        const t = r.left?.from === 'wire' ? inTypes[r.left.port]
          : r.left?.from === 'state' ? r.left.as
            : r.left?.from === 'chat' ? (r.left.what === 'messageCount' ? 'number' : 'text')
              : r.left?.from === 'dice' ? diceType(r.left)
                : typeof r.left?.value === 'number' ? 'number' : 'text';
        if (!t)
          err('E_IF_OPERAND', `A rule in "${n.title}" reads a port that is not declared in inputs`, n.id);
        else if (!OPS[t]?.includes(r.op))
          err('E_IF_OP', `"${r.op}" does not work on ${t} values (rule in "${n.title}")`, n.id);
      }
    }
  }
  const scripts = f.nodes.filter((n) => n.type === 'code.script').length;
  if (scripts > SCRIPT_LIMITS.perAgent)
    err('E_SCRIPT_LIMIT', `An agent may have at most ${SCRIPT_LIMITS.perAgent} Script cards, found ${scripts}`);
  if (checkPanels(a.panels, state, err))
    needs.add('show:panel');
  const inputs = f.nodes.filter((n) => n.type === 'agent.input');
  const outputs = f.nodes.filter((n) => n.type === 'agent.output');
  if (inputs.length !== 1)
    err('E_INPUT_COUNT', `An agent needs exactly one Input card, found ${inputs.length}`);
  if (outputs.length < 1)
    err('E_OUTPUT_COUNT', 'An agent needs at least one Output card');
  for (const o of outputs) {
    const op = (o.params ?? {});
    if (op.show != null && !(SHOW_BY_KIND[op.kind] ?? []).includes(op.show))
      err('E_SHOW_NOT_ALLOWED', `Output "${o.title}": "${op.show}" is not a place where a "${op.kind}" result can be shown`, o.id);
    if (op.position != null && (op.kind !== 'prompt-insert' || !INSERT_POSITIONS.includes(op.position)))
      err('E_INSERT_POSITION', `Output "${o.title}": position must be one of ${INSERT_POSITIONS.join(', ')}, and only a prompt-insert has one`, o.id);
  }
  const wiresIn = new Map();
  const adj = new Map();
  for (const e of f.edges) {
    const [fn, fp] = splitEnd(e.from);
    const [tn, tp] = splitEnd(e.to);
    if (!byId.has(fn) || !byId.has(tn)) {
      err('E_EDGE_NODE', `Wire ${e.id} points at a card that is not there`);
      continue;
    }
    const fromPorts = ports.get(fn);
    const toPorts = ports.get(tn);
    if (!fromPorts || !toPorts)
      continue; // unknown card type: nothing to check
    const from = fromPorts.find((p) => p.id === fp);
    const to = toPorts.find((p) => p.id === tp);
    if (!from || !to) {
      err('E_EDGE_PORT', `Wire ${e.id} points at a port that does not exist (${!from ? e.from : e.to})`);
      continue;
    }
    if (from.side !== 'out' || to.side !== 'in') {
      err('E_EDGE_DIRECTION', `Wire ${e.id} must go from an output to an input`);
      continue;
    }
    if (from.type !== to.type)
      err('E_TYPE', `Wire ${e.id}: a ${from.type} output cannot feed a ${to.type} input`);
    const key = `${tn}:${tp}`;
    const count = (wiresIn.get(key) ?? 0) + 1;
    wiresIn.set(key, count);
    if (count > 1)
      err('E_TWO_WIRES', `Input "${tp}" on "${byId.get(tn).title}" has more than one wire`, tn);
    adj.set(fn, [...(adj.get(fn) ?? []), tn]);
  }
  for (const n of f.nodes) {
    for (const p of ports.get(n.id) ?? []) {
      if (p.side === 'in' && !p.optional && !wiresIn.has(`${n.id}:${p.id}`))
        err('E_UNWIRED', `Input "${p.id}" on "${n.title}" has no wire`, n.id);
    }
  }
  // acyclic: depth-first search with colours
  const colour = new Map();
  const dfs = (id) => {
    colour.set(id, 1);
    for (const next of adj.get(id) ?? []) {
      if (colour.get(next) === 1)
        return true;
      if (!colour.get(next) && dfs(next))
        return true;
    }
    colour.set(id, 2);
    return false;
  };
  for (const n of f.nodes) {
    if (!colour.get(n.id) && dfs(n.id)) {
      err('E_CYCLE', 'The wires make a loop. Agents have no loops in this version');
      break;
    }
  }
  // rounds: the most model calls one behind another on any path. Each round is one more pass of the runner, so the number is bounded
  if (!errors.some((e) => e.code === 'E_CYCLE')) {
    const memo = new Map();
    const depth = (id) => {
      if (memo.has(id))
        return memo.get(id);
      const own = byId.get(id)?.type === 'model.ask' || byId.get(id)?.type === 'code.script' ? 1 : 0;
      const d = own + Math.max(0, ...(adj.get(id) ?? []).map(depth));
      memo.set(id, d);
      return d;
    };
    const rounds = Math.max(0, ...f.nodes.map((n) => depth(n.id)));
    if (rounds > AGENT_MAX_ROUNDS)
      err('E_ROUNDS', `A path of the graph waits for the model or a script ${rounds} times one after another, and an agent may wait at most ${AGENT_MAX_ROUNDS} times in a row. Run them in parallel, or put two questions into one`);
  }
  for (const n of f.nodes) {
    if (n.type === 'state.add' && !wiresIn.has(`${n.id}:by`) && !Number.isFinite(n.params?.amount))
      err('E_UNWIRED', `"${n.title}" needs a wire into "by" or a fixed amount`, n.id);
  }
  const wired = new Set(f.edges.flatMap((e) => [splitEnd(e.from)[0], splitEnd(e.to)[0]]));
  for (const n of f.nodes)
    if (n.type !== 'note' && ports.has(n.id) && !wired.has(n.id))
      warn('W_ISLAND', `"${n.title}" is not connected to anything`, n.id);
  if (a.limits?.maxCalls !== undefined && a.limits.maxCalls < maxCalls)
    err('E_BUDGET', `The agent can make ${maxCalls} model calls but limits.maxCalls is ${a.limits.maxCalls}`);
  const derived = { needs: [...needs].sort(), maxCalls, hash: agentHash(f) };
  const d = a.derived;
  if (d) {
    if (JSON.stringify(d.needs) !== JSON.stringify(derived.needs))
      err('E_NEEDS_MISMATCH', `The file declares needs ${JSON.stringify(d.needs)} but its cards need ${JSON.stringify(derived.needs)}`);
    if (d.maxCalls !== derived.maxCalls)
      err('E_CALLS_MISMATCH', `The file declares ${d.maxCalls} model calls but its cards can make ${derived.maxCalls}`);
    if (d.hash !== derived.hash)
      err('E_HASH', 'The file changed after it was compiled (hash differs). Compile it again');
  }
  return { errors, warnings, derived };
}
/** Fills `agent.derived` from the cards, so a file made in the editor is always consistent. Returns the file and the report of the filled file. */
function compileAgent(raw) {
  const parsed = readCanvasFile(raw);
  if ('error' in parsed)
    return { error: parsed.error };
  const { derived: _old, ...header } = (parsed.file.agent ?? {});
  const file = { ...parsed.file, agent: header };
  const first = validateAgent(file);
  if (!first.derived)
    return { error: first.errors[0]?.message ?? 'Not an agent file' };
  file.agent = { ...header, derived: first.derived };
  return { file, report: validateAgent(file) };
}

// The agent executor: runs a checked agent file (see agent-check.js) against one chat turn.
// Format reference: docs/DATA-FORMATS.md, "Agents".
//
// Plain JavaScript for the same reason as agent-check.js: the runner plugin carries a copy of this code in the
// engine's QuickJS sandbox. Its only import is the sibling checker (stripped when the two are put together).
//
// It is PURE and STATELESS. It never calls a model, reads a file or writes one. A run is a series of calls with
// the same inputs and a growing `answers` map, the way the engine's two-phase generation works:
//   runAgent(file, ctx, {})            -> { status: "need", requests: [ ... ] }   the model calls that can run now
//   runAgent(file, ctx, { ask: {...} }) -> { status: "need", ... } again, or { status: "done", ... }
// Cards that do not call a model cost nothing and are simply evaluated again on every call.
//
// A wire carries a value, or one of three states: SKIP (this path did not fire), PENDING (waits for a model answer),
// and `undefined` (data that is missing: an empty field, an unread source). Missing data is not "no": a rule that
// reads it answers Unknown. A card that needs a value and gets SKIP or missing data is skipped, and so is
// everything that depends only on it; a skipped card costs nothing.



const SKIP = { skip: true };
const PENDING = { pending: true };
const ABSENT = { absent: true }; // an optional input with no wire
const TEXT_MAX = 20000;
const isPlain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const clip = (s, n) => (s.length > n ? s.slice(0, n) : s);
const asText = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : v === true ? 'yes' : v === false ? 'no' : '');

// ---------- model answers ----------

const stripThinking = (text) => String(text ?? '').replace(/<(think|thinking)>[\s\S]*?<\/\1>/gi, '').trim();

/** "YES"/"NO" on the first line; anything else is Unknown, not a failure. */
function parseYesNo(text) {
  const t = stripThinking(text);
  const first = t.split('\n')[0].trim();
  // \b and \w know only Latin letters, so the word edge is spelled out
  const yes = /^[^A-Za-z\u0400-\u04FF]*(yes|так|y)(?![A-Za-z\u0400-\u04FF])/i.test(first);
  const no = /^[^A-Za-z\u0400-\u04FF]*(no|ні|ни|n)(?![A-Za-z\u0400-\u04FF])/i.test(first);
  const reason = t.split('\n').slice(1).join(' ').trim() || (yes || no ? first.replace(/^[^A-Za-z\u0400-\u04FF]*[A-Za-z\u0400-\u04FF]+[^A-Za-z\u0400-\u04FF]*/, '') : t);
  return { answer: yes && !no ? 'yes' : no && !yes ? 'no' : 'unknown', reason: clip(reason, 1000) };
}

/** The first JSON object in a reply (a code fence or chatter around it is fine). Null when there is none. */
function extractJson(text) {
  const t = stripThinking(text).replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const v = JSON.parse(t.slice(a, b + 1));
    return isPlain(v) ? v : null;
  } catch {
    return null;
  }
}

/** Checks a JSON object against a card's `shape` and turns it into wire values. `{ error }` when it does not fit. */
function shapeValues(obj, shape) {
  const out = {};
  for (const [id, spec] of Object.entries(shape ?? {})) {
    const v = obj[id];
    if (typeof spec === 'string' && spec.startsWith('enum:')) {
      const options = spec.slice(5).split('|');
      if (typeof v !== 'string' || !options.includes(v.trim())) return { error: `"${id}" must be one of ${options.join(', ')}` };
      out[id] = v.trim();
    } else if (spec === 'number') {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (!Number.isFinite(n)) return { error: `"${id}" must be a number` };
      out[id] = n;
    } else if (spec === 'bool') {
      if (typeof v !== 'boolean') return { error: `"${id}" must be true or false` };
      out[id] = v ? 'yes' : 'no';
    } else {
      if (typeof v !== 'string' && typeof v !== 'number') return { error: `"${id}" must be text` };
      out[id] = clip(String(v), TEXT_MAX);
    }
  }
  return { values: out };
}

const shapeHint = (shape) =>
  '{' + Object.entries(shape ?? {}).map(([id, spec]) => `"${id}": ${typeof spec === 'string' && spec.startsWith('enum:') ? `"${spec.slice(5)}"` : spec === 'number' ? '0' : spec === 'bool' ? 'true' : '"text"'}`).join(', ') + '}';

/** The text sent to the model for a `model.ask` card: the author's prompt and the answer format the card expects. */
function askPrompt(prompt, answer) {
  if (answer && answer.as === 'yesno') return prompt + '\n\nAnswer on the first line with exactly YES or NO. On the next line give one short reason.';
  if (answer && answer.as === 'json') return prompt + '\n\nAnswer with JSON only, no other text, in this shape (for "a|b" use exactly one of the options): ' + shapeHint(answer.shape);
  return prompt;
}

// ---------- dice, pick, extract, cut: plain code, no model ----------

const hash32 = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
/** A small seeded generator (mulberry32): the same seed gives the same numbers on every pass of one run. */
function seeded(seed) {
  let a = hash32(String(seed));
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` dice of `sides` sides plus `bonus`: { total, rolls: "4, 17" }. */
function rollDice(seed, p) {
  const count = Number.isInteger(p.count) ? p.count : 1;
  const sides = Number.isInteger(p.sides) ? p.sides : 20;
  const bonus = Number.isInteger(p.bonus) ? p.bonus : 0;
  const rnd = seeded(seed);
  const rolls = Array.from({ length: count }, () => 1 + Math.floor(rnd() * sides));
  return { total: rolls.reduce((a, b) => a + b, 0) + bonus, rolls: rolls.join(', ') };
}

/** One line by weight (a weight is 1 when none is given): { index: 1-based, text }. */
function pickWeighted(seed, items) {
  const weights = items.map((i) => (Number.isInteger(i.weight) ? i.weight : 1));
  let at = seeded(seed)() * weights.reduce((a, b) => a + b, 0);
  let index = 0;
  while (index < items.length - 1 && at >= weights[index]) { at -= weights[index]; index++; }
  return { index: index + 1, text: items[index].text };
}

/** The first match of a pattern (or every match, joined) as text; null when nothing matched. At most 20 matches. */
function extractText(text, p) {
  const re = new RegExp(p.pattern, (p.flags || '') + 'g');
  const group = Number.isInteger(p.group) ? p.group : 0;
  const found = [];
  const src = clip(String(text), TEXT_MAX);
  for (let m = re.exec(src); m && found.length < (p.all ? 20 : 1); m = re.exec(src)) {
    if (m[0] === '') re.lastIndex++;
    const v = m[group];
    if (typeof v === 'string' && v.trim()) found.push(v.trim());
  }
  return found.length ? clip(found.join(typeof p.join === 'string' ? p.join : ', '), TEXT_MAX) : null;
}

/** The first or last `n` characters, words or lines of a text. */
function cutText(text, p) {
  const t = String(text);
  const take = (parts, glue) => (p.keep === 'last' ? parts.slice(-p.n) : parts.slice(0, p.n)).join(glue);
  if (p.unit === 'words') return take(t.split(/\s+/).filter(Boolean), ' ');
  if (p.unit === 'lines') return take(t.split('\n'), '\n');
  return p.keep === 'last' ? t.slice(-p.n) : t.slice(0, p.n);
}

// ---------- If ----------

const Y = 'yes';
const N = 'no';
const U = 'unknown';

/** A rule's operand as the run log names it. */
const ruleName = (o) => (!isPlain(o) ? '?' : o.from === 'wire' ? o.port : o.from === 'state' ? o.field + (o.of ? '@' + o.of : '') : o.from === 'chat' ? o.what : o.from === 'dice' ? o.die + ' die ' + o.what : 'value');
const showVal = (v) => (typeof v === 'string' ? JSON.stringify(clip(v, 40)) : Array.isArray(v) ? JSON.stringify(v).slice(0, 60) : String(v));

/** One rule of an If card: Y, N or U. Missing data is U (except isSet / isMissing, which are about exactly that). */
function ruleResult(type, op, left, right) {
  const missing = left === undefined || left === null || left === '';
  if (type === 'flag') {
    const v = left === 'yes' || left === 'no' ? left : 'unknown';
    if (op === 'isYes') return v === 'unknown' ? U : v === 'yes' ? Y : N;
    if (op === 'isNo') return v === 'unknown' ? U : v === 'no' ? Y : N;
    if (op === 'isUnknown') return v === 'unknown' ? Y : N;
    return U;
  }
  if (op === 'isSet') return missing ? N : Y;
  if (op === 'isMissing') return missing ? Y : N;
  if (missing || right === undefined) return U;
  if (type === 'number') {
    const a = Number(left);
    if (!Number.isFinite(a)) return U;
    if (op === 'between') {
      const [lo, hi] = Array.isArray(right) ? right.map(Number) : [NaN, NaN];
      return Number.isFinite(lo) && Number.isFinite(hi) ? (a >= lo && a <= hi ? Y : N) : U;
    }
    const b = Number(right);
    if (!Number.isFinite(b)) return U;
    const t = op === 'lt' ? a < b : op === 'lte' ? a <= b : op === 'eq' ? a === b : op === 'gte' ? a >= b : op === 'gt' ? a > b : null;
    return t === null ? U : t ? Y : N;
  }
  const a = String(left);
  if (op === 'in') {
    const list = Array.isArray(right) ? right.map(String) : String(right).split(',').map((s) => s.trim());
    return list.includes(a) ? Y : N;
  }
  const b = String(right);
  const t = op === 'eq' ? a === b : op === 'neq' ? a !== b : op === 'contains' ? a.toLowerCase().includes(b.toLowerCase()) : op === 'notContains' ? !a.toLowerCase().includes(b.toLowerCase()) : null;
  return t === null ? U : t ? Y : N;
}

/** Rules combined by `match` (all, any, none). Unknown stays Unknown unless another rule already decides. */
function combineRules(match, results) {
  if (!results.length) return U;
  const has = (r) => results.includes(r);
  if (match === 'any') return has(Y) ? Y : has(U) ? U : N;
  if (match === 'none') return has(Y) ? N : has(U) ? U : Y;
  return has(N) ? N : has(U) ? U : Y; // all
}

// ---------- state ----------

/** The agent's own fields as they start: numbers at `start` (else min, else 0), lists empty, the rest unset. */
function initialOwn(schema) {
  const own = {};
  for (const [id, f] of Object.entries(schema ?? {})) {
    if (!isPlain(f)) continue;
    if (f.type === 'list') own[id] = [];
    else if (f.type === 'number') own[id] = Number.isFinite(f.start) ? f.start : Number.isFinite(f.min) ? f.min : 0;
    else if (f.start !== undefined) own[id] = f.start;
  }
  return own;
}

const withDefaults = (schema, own) => ({ ...initialOwn(schema), ...(isPlain(own) ? own : {}) });
const clampTo = (f, n) => Math.min(Number.isFinite(f.max) ? f.max : Infinity, Math.max(Number.isFinite(f.min) ? f.min : -Infinity, n));

/**
 * Applies the writes a run staged to the agent's own state. Returns the new state and what was refused.
 * Numbers stay inside the field's min and max (and a card's maxStep); a full list takes no new entry.
 */
function applyWrites(schema, own, writes) {
  const next = withDefaults(schema, own);
  for (const k of Object.keys(next)) if (Array.isArray(next[k])) next[k] = next[k].map((x) => ({ ...x }));
  const refused = [];
  for (const w of writes ?? []) {
    const f = schema && schema[w.field];
    if (!f) { refused.push({ write: w, why: 'no such field' }); continue; }
    if (w.op === 'own.set') {
      if (f.type === 'number' && Number.isFinite(w.value)) next[w.field] = clampTo(f, w.value);
      else if (f.type === 'text' && typeof w.value === 'string') next[w.field] = clip(w.value, TEXT_MAX);
      else if (f.type === 'flag' && typeof w.value === 'boolean') next[w.field] = w.value;
      else refused.push({ write: w, why: 'wrong type' });
    } else if (w.op === 'own.add') {
      if (f.type !== 'number' || !Number.isFinite(w.by)) { refused.push({ write: w, why: 'wrong type' }); continue; }
      const step = w.clamp && Number.isFinite(w.clamp.maxStep) ? Math.min(Math.abs(w.by), Math.abs(w.clamp.maxStep)) * Math.sign(w.by) : w.by;
      next[w.field] = clampTo(f, (Number.isFinite(next[w.field]) ? next[w.field] : 0) + step);
    } else if (w.op === 'list.add' || w.op === 'list.update' || w.op === 'list.upsert' || w.op === 'list.remove') {
      if (f.type !== 'list') { refused.push({ write: w, why: 'wrong type' }); continue; }
      const list = Array.isArray(next[w.field]) ? next[w.field] : [];
      const at = w.op === 'list.add' ? -1 : list.findIndex((e) => String(e[w.key]) === String(w.id));
      // upsert: the entry with this key is changed, else a new one is added (a tile said again does not pile up)
      if (w.op === 'list.add' || (w.op === 'list.upsert' && at < 0)) {
        if (list.length >= f.max) { refused.push({ write: w, why: 'list is full' }); continue; }
        list.push(w.item);
      } else if (at < 0) refused.push({ write: w, why: 'no such entry' });
      else if (w.op === 'list.remove') list.splice(at, 1);
      else list[at] = { ...list[at], ...w.item };
      next[w.field] = list;
    } else refused.push({ write: w, why: 'unknown op' });
  }
  return { own: next, refused };
}

// ---------- the run ----------

const slotRe = /\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g;
const fill = (text, values) => String(text ?? '').replace(slotRe, (_, id) => asText(values[id]));
const short = (v) => (typeof v === 'string' ? clip(v, 200) : v);

/**
 * ctx: { inputs: { <give id>: text | number | undefined }, own: { <field>: value }, dash: { <field>: value }, chat: { messageCount, lastSpeaker }, seed }
 *   `seed` makes the dice and picks repeatable: the host gives the same text for the same reply, so every pass of a run rolls the same.
 *   `inputs` is what the host read for the agent's Input card; the executor trusts nothing else about the chat.
 *   `memo` and `n` give an If card its memory (edge, once, cooldown, "changed"): `memo` is what the last run returned
 *   (`{ "<card id>": { last, fired, count, seen } }`), `n` the number of this run of the agent in this chat (1, 2, ...).
 *   A done run returns the new `memo`; the host keeps it only when the run is committed.
 * answers: { <model.ask card id>: { text } | { error } }
 * Returns { status: "need", requests, trace }, { status: "done", writes, outputs, calls, trace } or { status: "failed", reason, node, trace }.
 * With `ctx.explain` the result also has `wires`: what every output port carries, for the editor's trial run
 * (`{ "<node>:<port>": { state: "value", value } | { state: "skip" | "wait" | "missing" } }`). The runner never asks for it.
 */
function runAgent(file, ctx, answers) {
  const seen = ctx && ctx.explain ? new Map() : null;
  const r = runCards(file, ctx, answers, seen);
  if (seen) {
    r.wires = {};
    for (const [k, v] of seen) r.wires[k] = v === SKIP ? { state: 'skip' } : v === PENDING ? { state: 'wait' } : v === undefined ? { state: 'missing' } : { state: 'value', value: v };
  }
  return r;
}

function runCards(file, ctx, answers, seen) {
  const nodes = file.nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const schema = (file.agent && file.agent.state) || {};
  const own = withDefaults(schema, ctx && ctx.own);
  const inputs = (ctx && ctx.inputs) || {};
  const dash = (ctx && ctx.dash) || {};
  const chat = (ctx && ctx.chat) || {};
  const dice = (ctx && ctx.dice) || {};
  const given = answers || {};
  const n = ctx && Number.isInteger(ctx.n) && ctx.n > 0 ? ctx.n : 1;
  const memo = isPlain(ctx && ctx.memo) ? JSON.parse(JSON.stringify(ctx.memo)) : {};
  const trace = [];
  const requests = [];
  const writes = [];
  const outputs = [];
  let calls = 0;

  // topological order (Kahn); the checker refused cycles, but a file that skipped it must not hang us
  const into = new Map();
  const after = new Map(nodes.map((n) => [n.id, []]));
  const indeg = new Map(nodes.map((n) => [n.id, 0]));
  for (const e of file.edges) {
    const [fn] = splitEnd(e.from);
    const [tn, tp] = splitEnd(e.to);
    into.set(tn + ':' + tp, e.from);
    if (after.has(fn) && indeg.has(tn)) { after.get(fn).push(tn); indeg.set(tn, indeg.get(tn) + 1); }
  }
  const order = [];
  const queue = nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const nx of after.get(id)) { indeg.set(nx, indeg.get(nx) - 1); if (indeg.get(nx) === 0) queue.push(nx); }
  }
  if (order.length !== nodes.length) return { status: 'failed', reason: 'The wires make a loop', trace };

  const wire = seen || new Map(); // "node:port" -> value | SKIP | PENDING
  const setAll = (node, state) => { for (const p of AGENT_CARDS[node.type].ports(node.params || {})) if (p.side === 'out') wire.set(node.id + ':' + p.id, state); };

  for (const id of order) {
    const node = byId.get(id);
    const card = AGENT_CARDS[node.type];
    if (!card) return { status: 'failed', reason: `Unknown card type ${node.type}`, node: id, trace };
    const p = node.params || {};
    const ports = card.ports(p);
    const ins = {};
    for (const pt of ports) if (pt.side === 'in') ins[pt.id] = into.has(id + ':' + pt.id) ? wire.get(into.get(id + ':' + pt.id)) : ABSENT;
    const out = (port, v) => wire.set(id + ':' + port, v);
    // what a skip was for, when it was missing data and not an earlier skip: the Input values this card could not get (#403)
    let noValue = [];
    const skip = () => { setAll(node, SKIP); trace.push({ node: id, status: 'skipped', ...(noValue.length ? { out: { missing: noValue.join(', ') } } : {}) }); };
    const wait = () => { setAll(node, PENDING); trace.push({ node: id, status: 'waiting' }); };
    // the state of a card's required inputs: SKIP beats PENDING beats missing data
    const gate = (required, optionalGate) => {
      const all = [...required.map((r) => ins[r]), ...(optionalGate ? [ins[optionalGate]] : [])];
      if (all.some((v) => v === SKIP)) return 'skip';
      if (all.some((v) => v === PENDING)) return 'wait';
      const lacking = required.filter((r) => ins[r] === undefined || ins[r] === ABSENT);
      if (lacking.length) {
        noValue = lacking.map((r) => (into.has(id + ':' + r) ? splitEnd(into.get(id + ':' + r))[1] : r));
        return 'skip';
      }
      return 'run';
    };
    const ran = (o) => trace.push({ node: id, status: 'ran', ...(o ? { out: o } : {}) });

    if (node.type === 'agent.input') {
      // a source with nothing for this chat is missing data, unless the entry says it may be empty: then it is an empty text (#403)
      const gone = [];
      for (const g of p.give || []) {
        const v = g.source === 'state' ? dash[dashKey(g)] : inputs[g.id];
        if (v === undefined || v === null) {
          if (g.optional === true && g.as !== 'number') { out(g.id, ''); continue; }
          gone.push(g.id);
        }
        out(g.id, v);
      }
      ran(gone.length ? { missing: gone.join(', ') } : undefined);
    } else if (node.type === 'note') {
      // no ports
    } else if (node.type === 'state.read') {
      const v = own[p.field];
      out('value', typeof v === 'boolean' ? (v ? 'yes' : 'no') : v);
      ran({ [p.field]: short(v) });
    } else if (node.type === 'text.template') {
      const slots = ports.filter((x) => x.side === 'in').map((x) => x.id);
      const g = gate(slots);
      if (g === 'skip') skip(); else if (g === 'wait') wait();
      else { const text = clip(fill(p.text, ins), TEXT_MAX); out('text', text); ran({ text: short(text) }); }
    } else if (node.type === 'model.ask') {
      const slots = ports.filter((x) => x.side === 'in').map((x) => x.id);
      const g = gate(slots);
      if (g === 'skip') skip();
      else if (g === 'wait') wait();
      else {
        const a = given[id];
        if (!a) {
          requests.push({ node: id, role: p.role, prompt: askPrompt(fill(p.prompt, ins), p.answer), maxTokens: p.maxTokens, ...(p.batchKey ? { batchKey: p.batchKey } : {}) });
          wait();
        } else if (a.error || typeof a.text !== 'string') {
          return { status: 'failed', reason: `The model call of "${node.title}" failed${a.error ? ': ' + a.error : ''}`, node: id, trace };
        } else {
          calls++;
          const as = (p.answer && p.answer.as) || 'text';
          if (as === 'yesno') { const r = parseYesNo(a.text); out('answer', r.answer); out('reason', r.reason); ran({ answer: r.answer }); }
          else if (as === 'json') {
            const obj = extractJson(a.text);
            const r = obj ? shapeValues(obj, p.answer.shape) : { error: 'the reply has no JSON object' };
            if (r.error) return { status: 'failed', reason: `"${node.title}": ${r.error}`, node: id, trace };
            for (const [k, v] of Object.entries(r.values)) out(k, v);
            ran(Object.fromEntries(Object.entries(r.values).map(([k, v]) => [k, short(v)])));
          } else { const text = clip(stripThinking(a.text), TEXT_MAX); out('text', text); ran({ text: short(text) }); }
        }
      }
    } else if (node.type === 'data.parse') {
      const g = gate(['text']);
      if (g === 'skip') skip(); else if (g === 'wait') wait();
      else {
        const obj = extractJson(ins.text);
        const r = obj ? shapeValues(obj, p.shape) : { error: 'no JSON object' };
        if (r.error) {
          if (!file.edges.some((e) => e.from === id + ':failed')) return { status: 'failed', reason: `"${node.title}": ${r.error}`, node: id, trace };
          setAll(node, SKIP); out('failed', true); trace.push({ node: id, status: 'ran', out: { failed: r.error } });
        } else {
          setAll(node, SKIP);
          for (const [k, v] of Object.entries(r.values)) out(k, v);
          ran(r.values);
        }
      }
    } else if (node.type === 'logic.if') {
      const vals = ports.filter((x) => x.side === 'in').map((x) => ins[x.id]);
      if (vals.some((v) => v === SKIP)) skip();
      else if (vals.some((v) => v === PENDING)) wait();
      else {
        const types = Object.fromEntries((p.inputs || []).map((i) => [i.id, i.type]));
        const operand = (o) => {
          if (!isPlain(o)) return { value: undefined, type: 'text' };
          if (o.from === 'wire') { const v = ins[o.port]; return { value: v === ABSENT ? undefined : v, type: types[o.port] }; }
          if (o.from === 'state') return { value: dash[dashKey(o)], type: o.as };
          if (o.from === 'chat') return { value: chat[o.what], type: o.what === 'messageCount' ? 'number' : 'text' };
          if (o.from === 'dice') return { value: isPlain(dice[o.die]) ? dice[o.die][o.what] : undefined, type: diceType(o) };
          return { value: o.value, type: typeof o.value === 'number' ? 'number' : 'text' };
        };
        const m = isPlain(memo[id]) ? memo[id] : {};
        const seen = isPlain(m.seen) ? { ...m.seen } : {};
        const why = [];
        const results = (p.rows || []).map((r, i) => {
          const l = operand(r.left);
          const miss = l.value === undefined || l.value === null || l.value === '';
          let res;
          if (r.op === 'changed') {
            const prev = seen['r' + i];
            res = miss ? U : prev === undefined ? N : String(prev) !== String(l.value) ? Y : N;
            if (!miss) seen['r' + i] = typeof l.value === 'number' ? l.value : clip(String(l.value), 200);
          } else res = ruleResult(l.type, r.op, l.value, operand(r.right).value);
          const rv = r.op === 'changed' || !isPlain(r.right) ? undefined : operand(r.right).value;
          why.push(`${ruleName(r.left)} (${miss ? 'missing' : showVal(l.value)}) ${r.op}${rv === undefined ? '' : ' ' + showVal(rv)} = ${res}`);
          return res;
        });
        const verdict = combineRules(p.match || 'all', results);
        const cool = Number.isInteger(p.cooldown) && p.cooldown > 0 ? p.cooldown : 0;
        const gated = p.edge === true || p.once === true || cool > 0;
        // the reason chain: every rule with what it read, then what held the answer back, if anything
        const reason = clip((results.length > 1 ? (p.match || 'all') + ': ' : '') + why.join('; '), 400);
        let held = '';
        if (verdict === Y) {
          if (p.once === true && m.fired) held = `once: it fired in run ${m.fired}`;
          else if (p.edge === true && m.last === Y) held = 'edge: it was already true last time';
          else if (cool > 0 && m.fired && n - m.fired <= cool) held = `cooldown: it fired in run ${m.fired}, ${cool} runs must pass`;
        }
        if (gated || Object.keys(seen).length) {
          const next = { ...m };
          if (Object.keys(seen).length) next.seen = seen;
          if (verdict !== U) next.last = verdict;
          if (verdict === Y && !held) { next.fired = n; next.count = (Number.isInteger(m.count) ? m.count : 0) + 1; }
          memo[id] = next;
        }
        setAll(node, SKIP);
        if (held) {
          trace.push({ node: id, status: 'skipped', out: { verdict, held, why: reason } });
        } else {
          out(verdict, true);
          ran({ verdict, rules: results.join(','), why: reason });
        }
      }
    } else if (node.type === 'logic.merge') {
      const vals = ports.filter((x) => x.side === 'in').map((x) => ins[x.id]);
      if (vals.some((v) => v !== SKIP && v !== PENDING && v !== ABSENT)) { out('out', true); ran(); }
      else if (vals.some((v) => v === PENDING)) wait();
      else skip();
    } else if (node.type === 'write.growth') {
      const g = gate(['text'], 'when');
      if (g === 'skip') skip();
      else if (g === 'wait') wait();
      else {
        const text = asText(ins.text).trim();
        const opt = (k) => (typeof ins[k] === 'string' ? ins[k].trim() : '');
        if (!text) skip();
        else { writes.push({ op: 'growth.add', text, section: opt('section'), kind: opt('kind'), title: opt('title'), basis: opt('basis'), who: opt('who'), toward: opt('toward') }); out('done', true); ran({ 'growth.add': short(text) }); }
      }
    } else if (node.type === 'write.state' || node.type === 'state.set' || node.type === 'state.add' || node.type === 'state.list') {
      const dataPorts = ports.filter((x) => x.side === 'in' && x.id !== 'when' && !(node.type === 'state.add' && x.id === 'by')).map((x) => x.id);
      const needBy = node.type === 'state.add' && ins.by !== ABSENT;
      const g = gate(needBy ? [...dataPorts, 'by'] : dataPorts, 'when');
      if (g === 'skip') skip();
      else if (g === 'wait') wait();
      else {
        const f = schema[p.field];
        let w = null;
        if (node.type === 'write.state') w = { op: 'dash.set', field: p.field, ...(typeof p.of === 'string' && p.of.trim() ? { of: p.of.trim() } : {}), value: p.as === 'number' ? Number(ins.value) : asText(ins.value), ...(p.clamp ? { clamp: p.clamp } : {}) };
        else if (node.type === 'state.set') w = { op: 'own.set', field: p.field, value: p.as === 'flag' ? (ins.value === 'yes' ? true : ins.value === 'no' ? false : undefined) : ins.value };
        else if (node.type === 'state.add') w = { op: 'own.add', field: p.field, by: needBy ? ins.by : p.amount, ...(p.clamp ? { clamp: p.clamp } : {}) };
        else if (f && f.type === 'list') {
          const item = {};
          for (const k of Object.keys(f.item || {})) item[k] = f.item[k] === 'flag' ? ins[k] === 'yes' : ins[k];
          w = p.op === 'remove' ? { op: 'list.remove', field: p.field, key: p.key, id: ins.key }
            : { op: p.op === 'update' ? 'list.update' : p.op === 'upsert' ? 'list.upsert' : 'list.add', field: p.field, item, ...(p.op === 'update' || p.op === 'upsert' ? { key: p.key, id: item[p.key] } : {}) };
        }
        if (!w || (w.op === 'own.set' && w.value === undefined)) skip();
        else { writes.push(w); out('done', true); ran({ [w.op]: w.field }); }
      }
    } else if (node.type === 'random.dice' || node.type === 'random.pick') {
      const g = gate([], 'when');
      if (g === 'skip') skip();
      else if (g === 'wait') wait();
      else {
        const seed = String((ctx && ctx.seed) || '') + '|' + id;
        if (node.type === 'random.dice') { const r = rollDice(seed, p); out('total', r.total); out('rolls', r.rolls); ran({ total: r.total, rolls: r.rolls }); }
        else { const r = pickWeighted(seed, p.items || []); out('text', r.text); out('index', r.index); ran({ text: short(r.text), index: r.index }); }
      }
    } else if (node.type === 'text.extract') {
      const g = gate(['in']);
      if (g === 'skip') skip(); else if (g === 'wait') wait();
      else {
        const v = extractText(ins.in, p);
        setAll(node, SKIP);
        if (v === null) { out('none', true); ran({ none: 'no match' }); }
        else { out('match', v); ran({ match: short(v) }); }
      }
    } else if (node.type === 'text.cut') {
      const g = gate(['in']);
      if (g === 'skip') skip(); else if (g === 'wait') wait();
      else { const v = cutText(ins.in, p); out('text', v); ran({ text: short(v) }); }
    } else if (node.type === 'code.script') {
      const g = gate(ports.filter((x) => x.side === 'in' && x.id !== 'when').map((x) => x.id), 'when');
      if (g === 'skip') skip();
      else if (g === 'wait') wait();
      else {
        const a = given[id];
        const outs = ports.filter((x) => x.side === 'out' && x.id !== 'failed');
        const fail = (why) => {
          if (!file.edges.some((e) => e.from === id + ':failed')) return { status: 'failed', reason: `The script of "${node.title}" failed: ${why}`, node: id, trace };
          setAll(node, SKIP);
          out('failed', true);
          trace.push({ node: id, status: 'ran', out: { failed: short(why) } });
          return null;
        };
        if (!a) {
          const input = {};
          for (const x of ports) if (x.side === 'in' && x.id !== 'when') input[x.id] = x.type === 'flag' ? (ins[x.id] === 'yes' ? true : ins[x.id] === 'no' ? false : null) : ins[x.id];
          requests.push({ node: id, kind: 'script', code: p.code, input });
          wait();
        } else {
          let why = a.error ? String(a.error) : '';
          const values = {};
          if (!why) {
            const v = isPlain(a.value) ? a.value : {};
            for (const x of outs) {
              const got = v[x.id];
              if (got === undefined || got === null) continue; // left out: missing data, never a silent zero
              if (x.type === 'number' && typeof got === 'number' && Number.isFinite(got)) values[x.id] = got;
              else if (x.type === 'flag' && typeof got === 'boolean') values[x.id] = got ? 'yes' : 'no';
              else if (x.type === 'text' && (typeof got === 'string' || typeof got === 'number')) values[x.id] = clip(String(got), TEXT_MAX);
              else { why = `"${x.id}" must be ${x.type === 'flag' ? 'true or false' : x.type === 'number' ? 'a number' : 'text'}`; break; }
            }
          }
          if (why) { const r = fail(why); if (r) return r; }
          else {
            setAll(node, SKIP);
            for (const x of outs) out(x.id, values[x.id]);
            ran(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, short(v)])));
          }
        }
      }
    } else if (node.type === 'agent.output') {
      const g = gate(['in']);
      if (g === 'skip') skip();
      else if (g === 'wait') wait();
      else {
        const show = p.show || undefined;
        if (p.kind === 'prompt-insert') outputs.push({ node: id, kind: 'prompt-insert', text: clip(asText(ins.in), 4000), position: p.position || 'after-history', label: p.label || node.title, ...(show ? { show } : {}) });
        else if (p.kind === 'note') outputs.push({ node: id, kind: 'note', title: p.title || node.title, text: clip(asText(ins.in), 4000), ...(p.short ? { short: p.short } : {}), ...(show ? { show } : {}) });
        else if (p.kind === 'choices') outputs.push({ node: id, kind: 'choices', choices: asText(ins.in).split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 6), ...(show ? { show } : {}) });
        else outputs.push({ node: id, kind: 'state-patch', ...(show ? { show } : {}) });
        ran();
      }
    }
  }

  if (requests.length) return { status: 'need', requests, trace };
  const keep = Object.fromEntries(Object.entries(memo).filter(([k]) => byId.has(k)));
  return { status: 'done', writes, outputs, calls, trace, memo: keep };
}
// ==== END GENERATED ====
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


/**
 * Agents: the runner. A checked agent file (data/agents/<id>.vertep-agent.json) is run after a reply for the chats
 * that use it. The checker and the executor above are generated from src/canvas-kit/boards/agent-check.js and
 * agent-run.js (bun scripts/sync-agents-plugin.ts); this half is the host: it reads the chat, asks the models
 * the executor wants asked, keeps the agent's own state and a run log, and hands a "prompt insert" to the next reply.
 *
 * Data (under the app's data/ dir):
 *   agents/<id>.vertep-agent.json        the installed agent, checked and compiled
 *   agents/grants/<id>.json              the permissions the user confirmed: { needs: [...], asked?: [...], codeSig?: "..." } (asked = every need the person was shown; a need outside it is new in an update; codeSig = a fingerprint of the Script card code that was allowed: changed code drops `run:code` from both lists, so the person is asked again)
 *   agents/config.json                   { model?, models?: { <role>: <model> }, byAgent?: { <id>: { models?: { <role>: <model> }, maxCalls?, everyN? } } }
 *   agents/state/<chatId>/<id>.json      the agent's own fields in that chat, { v, own, last, before }
 *   agents/runs/<chatId>.json            the newest runs: { v, runs: [...] }; a run keeps its model answers by card id (`answers`, #211)
 *   agents/inserts/<chatId>.json         prompt inserts waiting for the next reply: { v, items: [...] }
 * Presets and a chat's binding are the engine's (agents/presets, agents/settings.json, chat meta `agents`).
 *
 * Dashboard fields: read:state.<field> works for the fields on DASH_FIELDS and write:state.<field> for DASH_WRITE_FIELDS (#132).
 *   dashboard/agent/<chatId>.json        the changes agents made to the Dashboard: { v, counter, entries: [{ id, agent, key, field, who?, before, after, at, undone? }] }
 * Not yet: the sources preGenInjections / parallelResults. An agent that needs them installs but does
 * not run, and says so.
 */

const AG_CHAT = /^[A-Za-z0-9_-]{1,120}$/;
const AG_ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const AG_MODEL = /^[^\s]{1,200}$/;
const AG_FILE_MAX = 256 * 1024;
const AG_RUNS_MAX = 100;
const AG_PLACES = ["log", "feed", "top1", "top2", "float", "toast", "note", "bottom", "inspector"];
const AG_PHASES = ["before", "parallel", "after", "manual"];

const str = (v) => (typeof v === "string" ? v.trim() : "");
const ok = (json, status) => ({ status: status || 200, json });
const readJsonAt = (fsx, path, dflt) => {
  try {
    return JSON.parse(fsx.read(path));
  } catch {
    return dflt;
  }
};
const writeJsonAt = (fsx, path, v) => fsx.write(path, JSON.stringify(v, null, 2) + "\n");
const agentPath = (id) => "agents/" + id + ".vertep-agent.json";
/** The app's one model for background helpers (settings.json `ui.helperModel`, Molfar.Vertep#570), '' when not set.
 *  A helper's own field comes before it; once it is set, no helper borrows another one's model any more. */
const helperModelOf = (fsx) => {
  const s = readJsonAt(fsx, "settings.json", null);
  const m = isObj(s) && isObj(s.ui) && typeof s.ui.helperModel === "string" ? s.ui.helperModel.trim() : "";
  return /^\S{1,200}$/.test(m) ? m : "";
};

// ---------- which agents a chat uses (the same rules as the engine's resolveChatAgents) ----------

function cleanItems(list) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const out = [];
  for (const it of list) {
    if (!isObj(it) || typeof it.agent !== "string" || !AG_ID.test(it.agent) || seen.has(it.agent)) continue;
    seen.add(it.agent);
    out.push({ agent: it.agent, on: it.on !== false, ...(AG_PHASES.includes(it.phase) ? { phase: it.phase } : {}), ...(it.wait === false ? { wait: false } : {}) });
    if (out.length >= 50) break;
  }
  return out;
}

/** What a chat runs: its own copy of the items, else its preset's (else the default preset's). Items: { agent, on, phase?, show }. */
export function chatAgents(fsx, meta) {
  const b = isObj(meta && meta.agents) ? meta.agents : {};
  const dflt = str(readJsonAt(fsx, "agents/settings.json", {}).defaultPreset);
  const presetId = (typeof b.preset === "string" && b.preset) || dflt || "";
  const preset = presetId && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(presetId) ? readJsonAt(fsx, "agents/presets/" + presetId + ".json", null) : null;
  const own = cleanItems(b.own);
  const items = own || (preset ? cleanItems(preset.items) || [] : []);
  const show = isObj(b.show) ? b.show : {};
  const also = isObj(b.also) ? b.also : {};
  return items.map((it) => ({ ...it, show: AG_PLACES.includes(show[it.agent]) ? show[it.agent] : null, ...(also[it.agent] === true ? { also: true } : {}) }));
}

// ---------- what this runner can give an agent ----------

const UNSUPPORTED_NEEDS = (t) =>
  (t.startsWith("read:state.") ? !Object.prototype.hasOwnProperty.call(DASH_FIELDS, t.slice("read:state.".length))
    : t.startsWith("write:state.") ? !Object.prototype.hasOwnProperty.call(DASH_WRITE_FIELDS, t.slice("write:state.".length)) : false)
  || t === "read:preGenInjections" || t === "read:parallelResults";

/** The permissions of a file this runner cannot serve yet. */
export const unsupportedNeeds = (needs) => (Array.isArray(needs) ? needs : []).filter(UNSUPPORTED_NEEDS);

function loadAgent(fsx, id) {
  if (!AG_ID.test(id)) return null;
  const raw = readJsonAt(fsx, agentPath(id), null);
  if (!raw) return null;
  const report = validateAgent(raw);
  const f = readCanvasFile(raw);
  return "file" in f ? { file: f.file, report } : null;
}

/** A short fingerprint of the code of every Script card of an agent file ("" when it has none): FNV-1a over the node ids and their code. */
const codeSigOf = (file) => {
  const parts = (file && Array.isArray(file.nodes) ? file.nodes : [])
    .filter((n) => isObj(n) && n.type === "code.script")
    .map((n) => str(n.id) + "\u0000" + str(isObj(n.params) ? n.params.code : ""))
    .sort();
  if (!parts.length) return "";
  let h = 0x811c9dc5;
  for (const ch of parts.join("\u0001")) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
};

/** The grants file of an agent, with `run:code` dropped when the code is not the code the person read and allowed (a changed script asks again). */
const readGrants = (fsx, id) => {
  const g = readJsonAt(fsx, "agents/grants/" + id + ".json", null);
  if (!isObj(g)) return null;
  const list = (v) => (Array.isArray(v) ? v.filter((t) => typeof t === "string") : null);
  let needs = list(g.needs) || [];
  let asked = list(g.asked);
  if (needs.includes("run:code") || (asked && asked.includes("run:code"))) {
    const file = readJsonAt(fsx, agentPath(id), null);
    if (str(g.codeSig) !== codeSigOf(file)) {
      needs = needs.filter((t) => t !== "run:code");
      if (asked) asked = asked.filter((t) => t !== "run:code");
    }
  }
  return { needs, asked };
};

/** What goes into a grants file; `run:code` carries the fingerprint of the code that was allowed. */
const grantsRecord = (file, needs, asked) => {
  const sig = needs.includes("run:code") || (asked || []).includes("run:code") ? codeSigOf(file) : "";
  return { v: 1, needs, ...(asked && asked.length ? { asked } : {}), ...(sig ? { codeSig: sig } : {}) };
};

const grantedOf = (fsx, id) => {
  const g = readGrants(fsx, id);
  return g ? g.needs : [];
};

/** The permissions the user has been shown and answered for: every need at the last grant, else (older files) what was granted. A need outside it is new in an update. */
const askedOf = (fsx, id) => {
  const g = readGrants(fsx, id);
  return g && g.asked ? g.asked : grantedOf(fsx, id);
};

/** Why an installed agent cannot run now, or "" when it can. */
function blocker(agent, granted, cap) {
  if (agent.report.errors.length) return "The file does not pass the check: " + agent.report.errors[0].message;
  const needs = agent.report.derived ? agent.report.derived.needs : [];
  const no = unsupportedNeeds(needs);
  if (no.length) return "Needs something this version cannot give yet: " + no.join(", ");
  const missing = needs.filter((t) => !granted.includes(t));
  if (missing.length) return "Waiting for permission: " + missing.join(", ");
  const calls = agent.report.derived ? agent.report.derived.maxCalls : 0;
  if (cap && calls > cap) return "Can make up to " + calls + " model calls a run, over your limit of " + cap + " for this agent";
  return "";
}

// ---------- the chat as an agent sees it ----------

function readChatFiles(fsx, chatId) {
  const meta = readJsonAt(fsx, "chats/" + chatId + ".meta.json", null);
  if (!isObj(meta)) return null;
  // every part and the tail, in full shape (chat-store.js)
  const msgs = chatMessages(fsx, chatId, meta).filter((m) => m.id !== undefined && m.id !== null && m.id !== "");
  return { meta, msgs };
}

const msgKey = (m) => m.id + "#" + (Number.isFinite(m.swipe) ? m.swipe : 0);
const isUserMsg = (m) => m.role === "user";
const isReplyMsg = (m) => m.role !== "user" && m.role !== "system";
const msgText = (m, thinking) => {
  const t = typeof m.text === "string" ? m.text : "";
  return (thinking ? t : t.replace(/<(think|thinking)>[\s\S]*?<\/\1>/gi, "")).trim();
};
const lastOf = (msgs, test) => {
  for (let i = msgs.length - 1; i >= 0; i--) if (test(msgs[i]) && msgText(msgs[i], false)) return msgs[i];
  return null;
};

/** A token estimate by script (ASCII about 3.5 characters a token, other letters 2, CJK and the rest 1), as the engine's. */
function approxTokens(text) {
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

/** {{user}} and {{char}} (case-insensitive, spaces inside the braces allowed) in text that goes to a helper model as
 *  input. An empty name leaves its macro raw. Other macros stay raw. Copied from plugins/litopys, relations, world,
 *  letters (#156); test/rp-helper-names.test.ts keeps the copies equal. */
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

/** The names {{user}} and {{char}} stand for in an agent's model request (#156): the persona, and the card only in a solo chat. */
function helperNames(fsx, meta) {
  const m = meta && typeof meta === "object" ? meta : {};
  let user = str(m.userName);
  if (!user && AG_CHAT.test(str(m.personaId))) user = str((readJsonAt(fsx, "personas/" + m.personaId + ".json", null) || {}).name);
  const solo = new Set([str(m.characterId), ...(Array.isArray(m.characterIds) ? m.characterIds : []).map(str)].filter(Boolean));
  let char = "";
  if (!m.groupId && solo.size === 1 && AG_CHAT.test([...solo][0])) {
    const card = readJsonAt(fsx, "characters/" + [...solo][0] + "/card.json", null);
    char = isObj(card) ? str(card.name) || (isObj(card.data) ? str(card.data.name) : "") : "";
  }
  return { user, char };
}

/** The card an Input source gives when the agent names no room of its own, in characters. */
const CARD_CHARS = 4000;
/** The first `max` characters of a text, ended at a line or a sentence where one is near, and marked as cut. */
function shorten(t, max) {
  if (t.length <= max) return t;
  if (max < 40) return "";
  const head = t.slice(0, max - 4);
  const end = Math.max(head.lastIndexOf("\n"), head.lastIndexOf(". ") + 1);
  return (end > head.length * 0.6 ? head.slice(0, end) : head).trimEnd() + " […]";
}
/**
 * A card as a helper call reads it: name, description, personality, scenario. A card longer than `max` characters is shared out:
 * the personality keeps up to half of the room and more when the description is short, so a long description never pushes
 * out the part that says who the character is (it stands first in a card, and a plain cut left nothing of the personality).
 */
export function cardForHelper(card, max) {
  const o = isObj(card) ? card : {};
  const d = isObj(o.data) ? o.data : {};
  const [name, desc, pers, scen] = ["name", "description", "personality", "scenario"].map((k) => str(o[k]) || str(d[k]));
  const join = (...xs) => xs.filter(Boolean).join("\n\n");
  const all = join(name, desc, pers, scen);
  if (all.length <= max) return all;
  const room = Math.max(0, max - name.length - 6);
  const s = Math.min(scen.length, Math.floor(room * 0.12));
  const p = Math.min(pers.length, Math.max(Math.floor(room * 0.55), room - s - desc.length));
  return join(name, shorten(desc, room - s - p), shorten(pers, p), shorten(scen, s));
}

/** One `give` of the Input card -> text (or undefined when the chat has nothing for it). */
function sourceValue(fsx, chat, give, last) {
  const { meta, msgs } = chat;
  const src = give.source;
  if (src === "lastReply") { const m = lastOf(msgs, isReplyMsg); return m ? msgText(m, false) : undefined; }
  if (src === "lastUserMessage") { const m = lastOf(msgs, isUserMsg); return m ? msgText(m, false) : undefined; }
  if (src === "history") {
    const n = Number.isInteger(give.last) && give.last > 0 ? Math.min(give.last, 60) : 10;
    const only = give.only === "user" ? isUserMsg : give.only === "char" ? isReplyMsg : () => true;
    const rows = msgs.filter((m) => m.role !== "system" && only(m)).slice(-n).map((m) => (str(m.name) || (isUserMsg(m) ? "User" : "Character")) + ": " + msgText(m, give.thinking === true)).filter((r) => r.length > 2);
    // an optional cap in tokens: the oldest rows go first, the newest always stays
    const cap = Number.isInteger(give.tokens) && give.tokens >= 100 ? Math.min(give.tokens, 100000) : 0;
    while (cap && rows.length > 1 && approxTokens(rows.join("\n\n")) > cap) rows.shift();
    return rows.length ? rows.join("\n\n") : undefined;
  }
  if (src === "card") {
    const card = meta.characterId ? cardInStory(fsx, meta.characterId, str(chat.chatId) || str(meta.id), helperNames(fsx, meta).user) : null;
    if (!isObj(card)) return undefined;
    const t = cardForHelper(card, Infinity);
    // `tokens` is the room the agent gives the card (characters are worth more or fewer tokens by language)
    const room = Number.isInteger(give.tokens) && give.tokens >= 100 ? Math.floor((Math.min(give.tokens, 100000) * t.length) / Math.max(1, approxTokens(t))) : CARD_CHARS;
    return t ? cardForHelper(card, room) : undefined;
  }
  if (src === "persona") {
    const p = meta.personaId ? readJsonAt(fsx, "personas/" + meta.personaId + ".json", null) : null;
    return isObj(p) && str(p.description) ? clip(p.description, 2000) : undefined;
  }
  if (src === "authorNote") return typeof meta.authorNote === "string" && meta.authorNote.trim() ? clip(meta.authorNote, 2000) : undefined;
  if (src === "myPrevious") return typeof last === "string" && last ? last : undefined;
  if (src === "litopysFacts") return litopysFactsText(fsx, meta, give);
  if (src === "lorebook") return lorebookText(fsx, meta, msgs, give);
  if (src === "growth") return growthText(fsx, meta, str(chat.chatId) || str(meta.id));
  return undefined; // summary, and anything this host does not know
}

const giveLimit = (give, dflt, max) => (Number.isInteger(give.limit) && give.limit > 0 ? Math.min(give.limit, max) : dflt);

/** The chat's active Litopys facts, pinned ones first, then the newest, as "- fact" lines. Undefined when Litopys has none for this chat. */
function litopysFactsText(fsx, meta, give) {
  const rec = meta && AG_CHAT.test(str(meta.id)) ? readJsonAt(fsx, "litopys/chats/" + meta.id + ".json", null) : null;
  const facts = isObj(rec) && Array.isArray(rec.facts) ? rec.facts.filter((f) => isObj(f) && f.status === "active" && f.quiet !== true && str(f.text)) : [];
  if (!facts.length) return undefined;
  const n = giveLimit(give, 20, 60);
  const pinned = facts.filter((f) => f.pinned === true);
  const rest = facts.filter((f) => f.pinned !== true);
  const pick = [...pinned, ...rest.slice(-Math.max(0, n - pinned.length))].slice(0, n);
  return clip(pick.map((f) => "- " + clip(str(f.text), 400)).join("\n"), 4000);
}

/**
 * The lorebook entries that apply to this chat now, as "- title: text" lines: the books the chat uses (the
 * character's embedded and linked books, the chat's own, the world book and the global ones), entries that are
 * constant or whose keys appear in the last six messages. An approximation of the app's scan: keys are matched as
 * plain text, regular-expression keys, timed effects, groups and probability are not applied. Undefined when none applies.
 */
function lorebookText(fsx, meta, msgs, give) {
  const card = meta && meta.characterId ? readJsonAt(fsx, "characters/" + meta.characterId + "/card.json", null) : null;
  const studio = isObj(card) && isObj(card.studio) ? card.studio : {};
  const ids = [studio.embeddedLorebookId, ...(Array.isArray(studio.linkedLorebookIds) ? studio.linkedLorebookIds : []), ...(meta && Array.isArray(meta.lorebookIds) ? meta.lorebookIds : []), meta && meta.worldBookId];
  const books = [];
  const seen = new Set();
  const take = (id) => {
    if (seen.has(id) || !AG_CHAT.test(id)) return;
    seen.add(id);
    const book = readJsonAt(fsx, "lorebooks/" + id + ".json", null);
    if (isObj(book)) books.push(book);
  };
  // the books the chat names first, in their order, then the global ones
  for (const id of ids) if (typeof id === "string") take(id);
  let files = [];
  try { files = (fsx.list("lorebooks") || []).filter((f) => f.endsWith(".json") && !f.startsWith("_")); } catch { files = []; }
  for (const f of files) {
    const id = f.slice(0, -5);
    if (seen.has(id)) continue;
    const book = readJsonAt(fsx, "lorebooks/" + f, null);
    if (isObj(book) && book.globalActive === true) { seen.add(id); books.push(book); }
  }
  const text = msgs.filter((m) => m.role !== "system").slice(-6).map((m) => msgText(m, false)).join("\n").toLowerCase();
  const hit = (e) => (Array.isArray(e.keys) ? e.keys : []).some((k) => typeof k === "string" && k.trim() && e.keysRegex !== true && text.includes(k.trim().toLowerCase()));
  const lines = [];
  for (const book of books) {
    for (const e of Array.isArray(book.entries) ? book.entries : []) {
      if (!isObj(e) || e.enabled === false || !str(e.content)) continue;
      if (e.status === "constant" || hit(e)) lines.push("- " + (str(e.title) ? str(e.title) + ": " : "") + clip(str(e.content), 400));
    }
  }
  return lines.length ? clip(lines.slice(0, giveLimit(give, 8, 20)).join("\n"), 4000) : undefined;
}

// ---------- which model answers an agent's question ----------

/** The user's own limits for one agent (`byAgent` of agents/config.json): a model for each role, the most model calls a run may make,
 *  and how often it runs (everyN: every N replies, in place of the author's trigger.everyN; 0 = the author's). */
function ownOf(cfg, id) {
  const o = isObj(cfg) && isObj(cfg.byAgent) && isObj(cfg.byAgent[id]) ? cfg.byAgent[id] : {};
  return {
    models: isObj(o.models) ? o.models : {},
    maxCalls: Number.isInteger(o.maxCalls) && o.maxCalls > 0 ? o.maxCalls : 0,
    everyN: Number.isInteger(o.everyN) && o.everyN >= 1 && o.everyN <= EVERY_N_MAX ? o.everyN : 0,
  };
}
const EVERY_N_MAX = 50;
const ownFor = (fsx, id) => ownOf(readJsonAt(fsx, "agents/config.json", {}), id);
const capOf = (fsx, id) => ownFor(fsx, id).maxCalls;

export function modelFor(fsx, meta, role, agentId) {
  const cfg = readJsonAt(fsx, "agents/config.json", {});
  const dash = readJsonAt(fsx, "dashboard/config.json", null);
  const settings = readJsonAt(fsx, "settings.json", null);
  const list = [ownOf(cfg, agentId).models[role], isObj(cfg.models) ? cfg.models[role] : "", cfg.model, helperModelOf(fsx), isObj(dash) ? dash.sensorModel : "", meta && meta.model, isObj(settings) ? settings.model : ""];
  const hit = list.find((m) => AG_MODEL.test(str(m)));
  return hit ? str(hit) : "";
}

const AGENT_SYSTEM = "You help a small program that tracks a story. Answer exactly in the format the question asks for, with no preface and no commentary.";

// ---------- the agent's own state and the run log ----------

const statePath = (chatId, id) => "agents/state/" + chatId + "/" + id + ".json";
function loadOwn(fsx, chatId, id, schema) {
  const s = readJsonAt(fsx, statePath(chatId, id), null);
  return { own: initialOwn(schema), ...(isObj(s) && isObj(s.own) ? { own: { ...initialOwn(schema), ...s.own } } : {}), raw: isObj(s) ? s : null };
}
const runsPath = (chatId) => "agents/runs/" + chatId + ".json";
const insertsPath = (chatId) => "agents/inserts/" + chatId + ".json";

/** What a run left as text for the agent to read next time (its `myPrevious`). */
const lastTextOf = (outputs) => {
  const o = outputs.find((x) => typeof x.text === "string" && x.text);
  return o ? clip(o.text, 2000) : "";
};

// ---------- /agents/run ----------

// `extra` is 1 before and beside a reply: the reply being made is one more than the replies there are now.
function everyNOk(trigger, msgs, extra) {
  const n = isObj(trigger) && Number.isInteger(trigger.everyN) && trigger.everyN > 1 ? trigger.everyN : 1;
  return n === 1 || (msgs.filter(isReplyMsg).length + (extra || 0)) % n === 0;
}
/** The author's trigger with the user's own cadence in place of its everyN (0 = the author's stays). */
function withOwnEvery(trigger, everyN) {
  return everyN > 0 ? { ...(isObj(trigger) ? trigger : {}), everyN } : trigger;
}
function keywordsOk(trigger, msgs) {
  const kw = isObj(trigger) && Array.isArray(trigger.keywords) ? trigger.keywords.filter((k) => typeof k === "string" && k.trim()) : [];
  if (!kw.length) return true;
  // how far back the words are looked for: the author's `scan` (1 to 50), else the last two messages
  const scan = isObj(trigger) && Number.isInteger(trigger.scan) && trigger.scan >= 1 ? Math.min(trigger.scan, 50) : 2;
  const text = msgs.slice(-scan).map((m) => msgText(m, false).toLowerCase()).join("\n");
  return kw.some((k) => text.includes(k.trim().toLowerCase()));
}

/** A short stable tag of a text, so a turn that has no message id yet can still be told from another. */
function shortHash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * The turn an agent run belongs to. After a reply it is that reply (`id#swipe`). Before and beside a reply the user's
 * message is not saved yet, so the turn is the last saved message plus a tag of what the user wrote: the same send
 * run again replaces its own run instead of counting twice.
 */
function turnOf(phase, last, userText) {
  if (phase === "after") return { id: String(last.id), key: msgKey(last) };
  const id = (last ? String(last.id) : "start") + ">" + shortHash(userText);
  return { id, key: id };
}

/** The chat as agents of a phase before the reply see it: the saved messages, and the user's new message at the end. */
function stagedView(chat, userText) {
  return { meta: chat.meta, msgs: [...chat.msgs, { id: "staged", role: "user", name: "", text: userText, swipe: 0 }] };
}

/**
 * Which agents of the chat run in `phase`, and why the others do not. `manual` names one agent to run whatever its
 * trigger says. `view` is what the agents will read, `turn` the turn they belong to.
 */
/** How many runs in a row must fail because a script was ended for taking too long before the agent is left alone (#273). */
const SCRIPT_STUCK_RUNS = 3;
const SCRIPT_ENDED = /did not stop in [\d.]+ s and was ended|used up their time/i;

/**
 * An agent whose last runs all failed because a Script card ran out of time: each run costs the 3.5 s the script is
 * given and nothing would ever change, so the agent is skipped (a hand run, "Run again", goes ahead; one that works
 * ends the streak). `runs` is the chat's run log, oldest first.
 */
export function scriptStuck(runs, agent) {
  const mine = (Array.isArray(runs) ? runs : []).filter((r) => isObj(r) && r.agent === agent).slice(-SCRIPT_STUCK_RUNS);
  return mine.length >= SCRIPT_STUCK_RUNS && mine.every((r) => r.status === "failed" && SCRIPT_ENDED.test(str(r.reason)));
}

function pickAgents(fsx, chat, view, items, phase, manual, turn, runs, last, skipped) {
  const picks = [];
  const extra = phase === "after" ? 0 : 1;
  for (const it of items) {
    const agent = loadAgent(fsx, it.agent);
    if (!agent) { skipped.push({ agent: it.agent, why: "not installed" }); continue; }
    const set = it.phase || (isObj(agent.file.agent && agent.file.agent.trigger) ? agent.file.agent.trigger.when : "");
    // an agent set to run before the reply that the reply does not wait for runs beside it, and its hint goes into the next reply
    const when = set === "before" && it.wait === false ? "parallel" : set;
    if (manual) { /* a manual run goes ahead whatever the trigger says */ }
    else if (when !== phase) { skipped.push({ agent: it.agent, why: when === "manual" ? "manual" : "runs " + (when === "after" ? "after" : when === "before" ? "before" : "beside") + " the reply, not " + (phase === "parallel" ? "beside" : phase) + " it" }); continue; }
    else if (phase === "after" && !isReplyMsg(last)) { skipped.push({ agent: it.agent, why: "no new reply" }); continue; }
    else if (!everyNOk(withOwnEvery(agent.file.agent.trigger, ownFor(fsx, it.agent).everyN), chat.msgs, extra) || !keywordsOk(agent.file.agent.trigger, view.msgs)) { skipped.push({ agent: it.agent, why: "its trigger did not fire" }); continue; }
    const why = blocker(agent, grantedOf(fsx, it.agent), capOf(fsx, it.agent));
    if (why) { skipped.push({ agent: it.agent, why }); continue; }
    if (!manual && scriptStuck(runs, it.agent)) { skipped.push({ agent: it.agent, why: "Paused: its script ran out of time in the last " + SCRIPT_STUCK_RUNS + " runs. Fix the script, then press Run again" }); continue; }
    if (!manual && runs.some((r) => r.agent === it.agent && r.key === turn.key && r.status !== "failed")) { skipped.push({ agent: it.agent, why: phase === "after" ? "already ran for this reply" : "already ran for this message" }); continue; }
    picks.push({ item: it, agent });
  }
  return picks;
}

/** A model's answer as it travels from one pass to the next (the engine hands the plugin only the newest pass's answers). */
const packAnswer = (r) => (isObj(r) ? { text: typeof r.text === "string" ? r.text : "", model: typeof r.model === "string" ? r.model : "", ...(isObj(r.usage) ? { usage: { input: Number(r.usage.input) || 0, output: Number(r.usage.output) || 0 } } : {}), ...(r.error ? { error: typeof r.error === "string" ? r.error : isObj(r.error) && r.error.message ? String(r.error.message) : "the model sent no answer" } : {}) } : null);
/** What the engine's script box answered, in the shape the executor reads: { script, value } or { script, error }. */
const packScript = (r) => (isObj(r) ? (r.ok === true && isObj(r.value) ? { script: true, value: r.value } : { script: true, error: typeof r.error === "string" && r.error ? r.error : "the script failed" }) : null);
/** The engine can run scripts (permission "script"); an older one cannot. */
const canScript = (host) => !!(host && host.script && typeof host.script.request === "function");
const NO_SCRIPT = "This agent has a Script card and this Molfar Vertep is too old to run one. Update Molfar Vertep.";

// ---------- the Dashboard as an agent sees it (#132) ----------

/**
 * The Dashboard snapshot that stands for the chat's own line: the newest one among the messages the agent sees (a branch
 * never sees another branch's snapshot, the way the Dashboard itself picks it), else the state an earlier chat carried.
 * `removed` = the characters the user took off the Dashboard. null when the chat has no Dashboard state.
 */
export function dashSnapshot(fsx, view) {
  const state = readJsonAt(fsx, "dashboard/state/" + view.chatId + ".json", null);
  if (!isObj(state)) return null;
  const snaps = isObj(state.snapshots) ? state.snapshots : {};
  let snap = null;
  let key = null;
  for (let i = view.msgs.length - 1; i >= 0 && !snap; i--) if (isObj(snaps[msgKey(view.msgs[i])])) { key = msgKey(view.msgs[i]); snap = snaps[key]; }
  if (!snap && isObj(state.inherited) && state.inherited.off !== true && isObj(state.inherited.snap)) snap = state.inherited.snap;
  if (!snap) return null;
  const removed = new Set((Array.isArray(state.removed) ? state.removed : []).filter((n) => typeof n === "string").map((n) => n.trim().toLowerCase()));
  return { snap, removed, key, state, names: dashNames(readJsonAt(fsx, "registry/" + String(view.chatId).replace(/[^\w-]/g, "_") + ".json", null), state) };
}

const foldName = (s) => str(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Every other name of a Dashboard character, from the chat's entity registry (docs/ENTITY-REGISTRY.md): its name, its aliases
 * and those of the entries merged into it, each mapped to the Dashboard's own key (state.personIds). An agent then finds
 * "Rhea" or Ember in Cyrillic as the Dashboard's "Rhea Faeth" or "Ember". Empty without a registry.
 */
function dashNames(reg, state) {
  const out = new Map();
  if (!isObj(reg) || !Array.isArray(reg.entities) || !isObj(state.personIds)) return out;
  const byId = new Map(reg.entities.filter((e) => isObj(e) && typeof e.id === "string").map((e) => [e.id, e]));
  const root = (id) => {
    let e = byId.get(id);
    for (let n = 0; e && typeof e.merged === "string" && n < 20; n++) e = byId.get(e.merged) || null;
    return e ? e.id : id;
  };
  const keyOf = new Map();
  for (const [k, id] of Object.entries(state.personIds)) if (typeof id === "string") keyOf.set(root(id), k);
  for (const e of byId.values()) {
    if (e.kind !== "person") continue;
    const k = keyOf.get(root(e.id));
    if (!k) continue;
    for (const n of [e.name, ...(Array.isArray(e.aliases) ? e.aliases.map((a) => (isObj(a) ? a.text : a)) : [])]) {
      const f = foldName(n);
      if (f && !out.has(f)) out.set(f, k);
    }
  }
  return out;
}

/** The key of `chars` that matches a name (case does not matter; a character the user removed is not there). */
function dashCharKey(d, name) {
  const want = str(name).toLowerCase();
  if (!want || d.removed.has(want) || !isObj(d.snap.chars)) return "";
  const exact = Object.keys(d.snap.chars).find((k) => k.trim().toLowerCase() === want && isObj(d.snap.chars[k]));
  if (exact) return exact;
  // another name of the same person (registry), never one the user removed
  const k = d.names instanceof Map ? d.names.get(foldName(name)) : "";
  return k && isObj(d.snap.chars[k]) && !d.removed.has(k.trim().toLowerCase()) ? k : "";
}

/** The character a field without `of` is about: whoever wrote the last reply in this view, else the first one in the scene. */
function dashSpeaker(d, view) {
  for (let i = view.msgs.length - 1; i >= 0; i--) {
    const m = view.msgs[i];
    if (isReplyMsg(m) && dashCharKey(d, m.name)) return dashCharKey(d, m.name);
  }
  const present = Array.isArray(d.snap.present) ? d.snap.present : [];
  return present.map((n) => dashCharKey(d, n)).find((k) => k) || "";
}

// The in-story date for an agent (#402): the Dashboard's own words for story day N, "Saturday 26 October 2026" or "3 Frostmoon 1204 AR".
// A copy of dateTextOf in plugins/relations/plugin.js (a sandboxed plugin imports nothing); test/rp-agents-plugin.test.ts keeps the two equal.
const DATE_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DATE_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const oneLineText = (v, max) => str(v).replace(/\s+/g, " ").slice(0, max).trim();
function dateTextOf(cal, day) {
  if (!isObj(cal) || cal.off === true) return null;
  const steps = Math.max(1, Math.floor(Number(day) || 1)) - 1;
  if (isObj(cal.custom) && isObj(cal.cstart)) {
    const months = [];
    for (const m of Array.isArray(cal.custom.months) ? cal.custom.months : []) {
      const name = isObj(m) ? oneLineText(m.name, 24) : "";
      const days = isObj(m) ? Number(m.days) : NaN;
      if (!name || !Number.isInteger(days) || days < 1 || days > 100) return null;
      months.push({ name, days });
    }
    if (!months.length || months.length > 24) return null;
    const weekdays = (Array.isArray(cal.custom.weekdays) ? cal.custom.weekdays : []).map((w) => oneLineText(w, 24)).filter(Boolean);
    if (weekdays.length > 14) return null;
    const era = oneLineText(cal.custom.era, 24);
    const y0 = Number(cal.cstart.y), m0 = Number(cal.cstart.m), d0 = Number(cal.cstart.d);
    if (!Number.isInteger(y0) || Math.abs(y0) > 1000000 || !Number.isInteger(m0) || m0 < 1 || m0 > months.length) return null;
    if (!Number.isInteger(d0) || d0 < 1 || d0 > months[m0 - 1].days) return null;
    const wd0 = Number(cal.cstart.wd);
    const startWd = weekdays.length && Number.isInteger(wd0) && wd0 > 0 && wd0 < weekdays.length ? wd0 : 0;
    const length = months.reduce((n, m) => n + m.days, 0);
    const total = months.slice(0, m0 - 1).reduce((n, m) => n + m.days, 0) + (d0 - 1) + steps;
    const y = y0 + Math.floor(total / length);
    let rest = total % length;
    let mi = 0;
    while (rest >= months[mi].days) rest -= months[mi++].days;
    const weekday = weekdays.length ? weekdays[(startWd + steps) % weekdays.length] : "";
    return (weekday ? weekday + " " : "") + (rest + 1) + " " + months[mi].name + " " + y + (era ? " " + era : "");
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(cal.start));
  if (!m || Number(m[1]) < 1) return null;
  const t = new Date(0);
  t.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (t.getUTCFullYear() !== Number(m[1]) || t.getUTCMonth() !== Number(m[2]) - 1 || t.getUTCDate() !== Number(m[3])) return null;
  t.setUTCDate(t.getUTCDate() + steps);
  return DATE_WEEKDAYS[t.getUTCDay()] + " " + t.getUTCDate() + " " + DATE_MONTHS[t.getUTCMonth()] + " " + t.getUTCFullYear();
}

/** One Dashboard value as the executor takes it (text or a finite number), undefined when the Dashboard has none. */
function dashValue(d, view, field, of) {
  const spec = DASH_FIELDS[field];
  if (!d || !spec) return undefined;
  if (!spec.char) {
    if (field === "day" || field === "date") {
      const day = isObj(d.snap.clock) ? Number(d.snap.clock.day) : NaN;
      if (!Number.isFinite(day) || day < 1) return undefined;
      if (field === "day") return Math.floor(day);
      const text = dateTextOf(isObj(d.state) ? d.state.calendar : null, day);
      return text ? clip(text, 200) : undefined;
    }
    if (field === "present") {
      const names = (Array.isArray(d.snap.present) ? d.snap.present : []).filter((n) => str(n) && !d.removed.has(str(n).toLowerCase())).map(str);
      return names.length ? clip(names.join(", "), 400) : undefined;
    }
    const v = isObj(d.snap.clock) ? d.snap.clock[field] : undefined;
    return typeof v === "string" && v.trim() ? clip(v.trim(), 200) : undefined;
  }
  const who = of ? dashCharKey(d, of) : dashSpeaker(d, view);
  const c = who ? d.snap.chars[who] : null;
  if (!c) return undefined;
  if (spec.as === "number") {
    const v = isObj(c.stats) ? c.stats[field] : undefined;
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  }
  const v = Array.isArray(c[field]) ? c[field].filter((x) => typeof x === "string" && x.trim()).join(", ") : c[field];
  return typeof v === "string" && v.trim() ? clip(v.trim(), 600) : undefined;
}

/**
 * `ctx.dice` for one agent (#155): what the World DM's dice said for the reply the run follows, per die:
 * `{ fate|life|pace: { rolled: "yes"|"no", outcome?: text } }`. A roll belongs to the reply it was made for (the roll log keeps where:
 * the messages so far, and for a swipe or a continue the reply itself); only a roll that put a note into the prompt counts. An agent that
 * runs before the reply, or beside it, finds no roll yet: rolled is "no". After a swipe back to an older version, the newest roll is read.
 */
export function diceFor(fsx, view) {
  const log = readJsonAt(fsx, "world/dice/" + view.chatId + ".json", null);
  const rolls = isObj(log) && Array.isArray(log.rolls) ? log.rolls.filter((r) => isObj(r) && r.inserted === true) : [];
  const at = view.msgs.length - 1;
  const reply = at >= 0 ? view.msgs[at] : null;
  const mine = reply && isReplyMsg(reply)
    ? rolls.filter((r) => ((r.op === "send" || r.op === "next") && r.n === at) || ((r.op === "swipe" || r.op === "continue") && r.n === at + 1 && str(r.last).startsWith(String(reply.id) + "#")))
    : [];
  const out = {};
  for (const die of ["fate", "life", "pace"]) {
    const hit = mine.filter((r) => (die === "fate" ? r.kind === undefined : r.kind === die)).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))[0];
    out[die] = hit ? { rolled: "yes", outcome: die === "life" ? str(hit.tier) : str(hit.outcome) } : { rolled: "no" };
  }
  return out;
}

/** `ctx.dash` for one agent: only the fields its Input and If cards ask for, each under its `dashKey`. */
export function dashFor(file, d, view) {
  const dash = {};
  if (!d) return dash;
  const asks = [];
  for (const n of file.nodes) {
    const p = isObj(n.params) ? n.params : {};
    if (n.type === "agent.input") for (const g of Array.isArray(p.give) ? p.give : []) { if (isObj(g) && g.source === "state") asks.push(g); }
    else if (n.type === "logic.if") for (const r of Array.isArray(p.rows) ? p.rows : []) for (const o of [r && r.left, r && r.right]) { if (isObj(o) && o.from === "state") asks.push(o); }
  }
  for (const o of asks) {
    const v = dashValue(d, view, o.field, typeof o.of === "string" ? o.of : "");
    if (v !== undefined) dash[dashKey(o)] = v;
  }
  return dash;
}

// ---------- the Dashboard as an agent changes it (#132, write) ----------
//
// A `write.state` card stages `{ op: "dash.set", field, of?, value, clamp? }`; a run that succeeded has them applied here,
// to the newest snapshot on the chat's own line (the one the agent read), so every reader of the Dashboard sees the value.
// The later writer wins, and the sensor goes on from the written value; only what the player locked (a garment, the place) is refused. Every applied write is kept in
// `dashboard/agent/<chatId>.json` with the value it replaced, which is what the run log shows and Undo restores; the
// Dashboard plugin applies that ledger again when it reads a message again (its snapshot is made anew).

const dashLedgerPath = (chatId) => "dashboard/agent/" + chatId + ".json";
const DASH_LEDGER_MAX = 200;
const DASH_TEXT_MAX = 300;
const DASH_NOT_READ = "the Dashboard has not read this chat yet";
const dashStat = (n) => Math.min(100, Math.max(-100, Math.trunc(n)));

function readDashLedger(fsx, chatId) {
  const f = readJsonAt(fsx, dashLedgerPath(chatId), null);
  const entries = isObj(f) && Array.isArray(f.entries) ? f.entries.filter(isObj) : [];
  return { v: 1, counter: isObj(f) && Number.isInteger(f.counter) ? f.counter : entries.length, entries };
}

/** Where a Dashboard value lives in a snapshot: `get` and `set`, or null when the character or the field is not there. */
function dashSlot(snap, field, who) {
  const spec = DASH_WRITE_FIELDS[field];
  if (!spec || !isObj(snap)) return null;
  if (!spec.char) {
    if (!isObj(snap.clock)) snap.clock = {};
    const clock = snap.clock;
    return { get: () => clock[field], set: (v) => { clock[field] = v; } };
  }
  const c = isObj(snap.chars) ? snap.chars[who] : null;
  if (!isObj(c)) return null;
  if (spec.as === "number") return { get: () => (isObj(c.stats) ? c.stats[field] : undefined), set: (v) => { if (!isObj(c.stats)) c.stats = {}; c.stats[field] = v; } };
  return {
    get: () => c[field],
    set: (v) => {
      c[field] = v;
      // the prompt insert takes a character's text only when it is fresh; an outfit that was set counts as known
      if (v) c.fresh = [...new Set([...(Array.isArray(c.fresh) ? c.fresh : []), field])];
      if (field === "outfit" && v) c.outfitSet = true;
    },
  };
}

/** The value as the Dashboard shows it: text (a list joined), or a finite number; null when empty. */
function dashShown(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).join(", ") : v;
  return typeof t === "string" && t.trim() ? t.trim() : null;
}

/**
 * Applies the staged `dash.set` writes of one agent's run to the Dashboard file of the chat.
 * Returns { applied: [{ id, field, who, before, after, key }], refused: [{ write, why }] }.
 */
export function applyDashWrites(fsx, chatId, view, agent, writes) {
  const out = { applied: [], refused: [] };
  const list = (Array.isArray(writes) ? writes : []).filter((w) => isObj(w) && w.op === "dash.set");
  if (!list.length) return out;
  const refuseAll = (why) => { for (const w of list) out.refused.push({ write: w, why }); return out; };
  const path = "dashboard/state/" + chatId + ".json";
  const d = dashSnapshot(fsx, view);
  if (!d || !d.key) return refuseAll(DASH_NOT_READ);
  const state = d.state; // the snapshot object d.snap is part of it
  const ledger = readDashLedger(fsx, chatId);
  const now = Date.now();
  let changed = false;
  for (const w of list) {
    const spec = DASH_WRITE_FIELDS[w.field];
    if (!spec) { out.refused.push({ write: w, why: "agents cannot change this Dashboard field" }); continue; }
    let who = "";
    if (spec.char) {
      who = typeof w.of === "string" && w.of.trim() ? dashCharKey(d, w.of) : dashSpeaker(d, view);
      if (!who) { out.refused.push({ write: w, why: w.of ? 'no character "' + str(w.of) + '" on the Dashboard' : "no character on the Dashboard to write about" }); continue; }
    }
    const slot = dashSlot(d.snap, w.field, who);
    if (!slot) { out.refused.push({ write: w, why: "the Dashboard has no such field here" }); continue; }
    // what the player locked on the Dashboard (#706) is not an agent's to change either
    if (w.field === "place" && isObj(state.placeLock)) { out.refused.push({ write: w, why: "the player locked the place" }); continue; }
    if (w.field === "outfit" && Array.isArray(d.snap.chars[who].items) && d.snap.chars[who].items.some((i) => isObj(i) && i.lock === true)) { out.refused.push({ write: w, why: "the player locked a garment of " + who }); continue; }
    const was = slot.get();
    const before = dashShown(was);
    let after;
    if (spec.as === "number") {
      if (typeof w.value !== "number" || !Number.isFinite(w.value)) { out.refused.push({ write: w, why: "not a number" }); continue; }
      const from = Number.isFinite(was) ? was : 0;
      const cl = isObj(w.clamp) ? w.clamp : {};
      after = dashStat(w.value);
      if (Number.isFinite(cl.min)) after = Math.max(cl.min, after);
      if (Number.isFinite(cl.max)) after = Math.min(cl.max, after);
      if (Number.isFinite(cl.maxStep)) after = Math.min(from + Math.abs(cl.maxStep), Math.max(from - Math.abs(cl.maxStep), after));
      after = dashStat(after);
      if (after === from) continue;
    } else {
      const v = typeof w.value === "string" ? w.value.trim() : "";
      if (!v) { out.refused.push({ write: w, why: "nothing to write" }); continue; }
      after = clip(v, w.field === "place" || w.field === "weather" ? 200 : DASH_TEXT_MAX);
      if (after === before) continue;
    }
    slot.set(after);
    if (w.field === "place" && isObj(state.places) && isObj(state.places[d.key])) state.places[d.key].place = after;
    changed = true;
    // one entry for the same agent, field and character on the same snapshot: a run done again replaces it and keeps what was there first
    const at = ledger.entries.findIndex((e) => e.agent === agent && e.key === d.key && e.field === w.field && (e.who || "") === who && !e.undone);
    const first = at >= 0 ? ledger.entries[at] : null;
    const entry = { id: first ? first.id : "d" + ++ledger.counter, agent, key: d.key, field: w.field, ...(who ? { who } : {}), before: first ? first.before : was === undefined ? null : was, after, at: now };
    if (at >= 0) ledger.entries.splice(at, 1);
    ledger.entries.push(entry);
    out.applied.push({ id: entry.id, field: w.field, ...(who ? { who } : {}), before: first ? dashShown(first.before) : before, after, key: d.key });
  }
  if (changed) {
    if (ledger.entries.length > DASH_LEDGER_MAX) ledger.entries = ledger.entries.slice(-DASH_LEDGER_MAX);
    // the Dashboard plugin writes its file the same way
    fsx.write(path, JSON.stringify(state, null, 2));
    writeJsonAt(fsx, dashLedgerPath(chatId), ledger);
  }
  return out;
}

/**
 * POST /agents/dash-undo { chatId, id }: puts back the value an agent replaced. Only while the Dashboard's newest
 * snapshot is the one that was changed (later replies have built on it since) and the field still holds what the agent wrote.
 */
function dashUndoRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  const id = str(b.id);
  if (!AG_CHAT.test(chatId) || !id) return ok({ error: "chatId and id required" }, 400);
  const ledger = readDashLedger(fsx, chatId);
  const entry = ledger.entries.find((e) => e.id === id);
  if (!entry) return ok({ error: "no such change" }, 404);
  if (entry.undone) return ok({ error: "this change is already undone" }, 409);
  const chat = readChatFiles(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 404);
  const d = dashSnapshot(fsx, { meta: chat.meta, msgs: chat.msgs, chatId });
  if (!d || d.key !== entry.key) return ok({ error: "The story has moved on since this change, so it can no longer be undone here" }, 409);
  const slot = dashSlot(d.snap, entry.field, str(entry.who));
  if (!slot) return ok({ error: "The field is no longer on the Dashboard" }, 409);
  if (dashShown(slot.get()) !== entry.after) return ok({ error: "The field has changed since, so it was left as it is" }, 409);
  slot.set(entry.before === null || entry.before === undefined ? (DASH_WRITE_FIELDS[entry.field].as === "number" ? 0 : null) : entry.before);
  if (entry.field === "place" && isObj(d.state.places) && isObj(d.state.places[d.key])) d.state.places[d.key].place = typeof entry.before === "string" ? entry.before : null;
  entry.undone = Date.now();
  fsx.write("dashboard/state/" + chatId + ".json", JSON.stringify(d.state, null, 2));
  writeJsonAt(fsx, dashLedgerPath(chatId), ledger);
  return ok({ ok: true, id, field: entry.field, ...(entry.who ? { who: entry.who } : {}), restored: dashShown(slot.get()) });
}

// ---------- batching: Ask cards that share a batchKey go to the model as one request (#396 item 1) ----------

const BATCH_KEY = /^[A-Za-z0-9_-]{1,40}$/;
const BATCH_MARK = /^[ \t]*=+[ \t]*ANSWER[ \t]+(\d{1,2})[ \t]*=+[ \t]*$/gim;

/** One request for several questions that are answered one after another, each under a marker line. */
export function batchPrompt(prompts) {
  const n = prompts.length;
  return "You will do " + n + " separate tasks. Do each one on its own, exactly as it asks, as if you had been given only that task. After your work on task k write a marker line \"===== ANSWER k =====\" (k is the task number, nothing else on that line) and then your answer to it. Write the marker line for every task, in order, and nothing before the first marker.\n\n"
    + prompts.map((p, i) => "===== TASK " + (i + 1) + " =====\n" + p).join("\n\n");
}

/** The n answers inside a batch reply, or null when a marker is missing, doubled or an answer is empty (the caller then asks them one by one). */
export function splitBatchAnswer(text, n) {
  const t = String(text == null ? "" : text);
  const marks = [];
  for (const m of t.matchAll(BATCH_MARK)) marks.push({ k: Number(m[1]), at: m.index, end: m.index + m[0].length });
  if (marks.length !== n) return null;
  const out = [];
  for (let i = 0; i < n; i++) {
    if (marks[i].k !== i + 1) return null;
    const body = t.slice(marks[i].end, i + 1 < n ? marks[i + 1].at : t.length).trim();
    if (!body) return null;
    out.push(body);
  }
  return out;
}

/**
 * One round of a run. Every agent is run again from the start with all the answers so far (the cards that cost
 * nothing are cheap, and a pass can lose nothing); the questions that can be asked now are asked together.
 * Returns { pending } with what the next pass needs (the answers so far), or { results } when every agent has what it needs.
 */
function stepRun(host, fsx, view, picks, last, stash) {
  const answersAll = isObj(stash && stash.answers) ? { ...stash.answers } : {};
  const fresh = host.llm && host.llm.results ? host.llm.results : {};
  // batches: a bt_<n> request stands for several Ask cards (stash.batches lists their keys). A reply that does not split into
  // exactly the answers asked for sends those cards back to single requests (nobatch), so a weak model never loses an agent's run.
  const batches = isObj(stash && stash.batches) ? { ...stash.batches } : {};
  const nobatch = new Set(Array.isArray(stash && stash.nobatch) ? stash.nobatch.filter(isString) : []);
  let batchN = Number(stash && stash.batchN) || 0;
  for (const k of Object.keys(fresh)) {
    if (!/^bt_\d+$/.test(k)) { const a = packAnswer(fresh[k]); if (a) answersAll[k] = a; continue; }
    const members = Array.isArray(batches[k]) ? batches[k] : null;
    delete batches[k];
    if (!members) continue;
    const a = packAnswer(fresh[k]);
    const parts = a && !a.error ? splitBatchAnswer(a.text, members.length) : null;
    if (!parts) { for (const mk of members) nobatch.add(mk); continue; }
    members.forEach((mk, i) => { answersAll[mk] = { text: parts[i], model: a.model, batched: true, ...(i === 0 && a.usage ? { usage: a.usage } : {}) }; });
  }
  const freshScripts = host.script && host.script.results ? host.script.results : {};
  for (const k of Object.keys(freshScripts)) { const a = packScript(freshScripts[k]); if (a) answersAll[k] = a; }
  const lastMsg = view.msgs.length ? view.msgs[view.msgs.length - 1] : null;
  // the Dashboard file is read once a pass, and only when a picked agent asks for one of its fields
  let dashSnap;
  const dashOf = (pick) => {
    if (!needsOf(pick.agent.file).some((t) => t.startsWith("read:state."))) return null;
    if (dashSnap === undefined) dashSnap = dashSnapshot(fsx, view);
    return dashSnap;
  };
  const results = picks.map((pick, ai) => {
    const schema = (pick.agent.file.agent && pick.agent.file.agent.state) || {};
    const st = loadOwn(fsx, view.chatId, pick.item.agent, schema);
    // a regenerated reply replaces the run of the same message instead of counting twice
    const before = st.raw && isObj(st.raw.before) && String(st.raw.before.id) === String(view.turnId) ? st.raw.before.own : null;
    const base = before ? { ...initialOwn(schema), ...before } : st.own;
    // an If card's memory and the run count follow the same rule: a regenerated reply starts from the run before it
    const prior = st.raw && isObj(st.raw.before) && String(st.raw.before.id) === String(view.turnId) ? st.raw.before : st.raw;
    const memo = prior && isObj(prior.memo) ? prior.memo : {};
    const runN = prior && Number.isInteger(prior.n) ? prior.n : 0;
    const inputs = {};
    for (const g of (pick.agent.file.nodes.find((n) => n.type === "agent.input") || { params: {} }).params.give || []) {
      inputs[g.id] = sourceValue(fsx, view, g, st.raw && typeof st.raw.last === "string" ? st.raw.last : "");
    }
    // dice and picks repeat within one reply (every pass of a run) and change with a new swipe: the key carries the swipe
    const ctx = { inputs, own: base, memo, n: runN + 1, dash: dashFor(pick.agent.file, dashOf(pick), view), ...(needsOf(pick.agent.file).includes("read:dice") ? { dice: diceFor(fsx, view) } : {}), chat: { messageCount: view.msgs.length, lastSpeaker: str(last ? last.name : lastMsg && lastMsg.name) }, seed: view.chatId + "|" + pick.item.agent + "|" + (view.turnKey || view.turnId) };
    const answers = {};
    pick.agent.file.nodes.forEach((n, ni) => {
      const r = answersAll[`ag_${ai}_${ni}`];
      if (!r) return;
      answers[n.id] = r.script ? (r.error ? { error: r.error } : { value: r.value }) : r.error || !r.text.trim() ? { error: r.error || "the model sent no answer" } : { text: r.text, model: r.model };
    });
    // what this agent's answers cost in tokens, and how many came out of a batch (for the run log: the numbers #396 item 1 measures with)
    const mine = Object.entries(answersAll).filter(([k]) => k.startsWith("ag_" + ai + "_")).map(([, a]) => a);
    const tokens = { in: mine.reduce((t, a) => t + (a.usage ? a.usage.input : 0), 0), out: mine.reduce((t, a) => t + (a.usage ? a.usage.output : 0), 0) };
    return { ai, pick, schema, base, st, memo, runN, seed: ctx.seed, res: runAgent(pick.agent.file, ctx, answers), answers, tokens, batched: mine.filter((a) => a.batched).length };
  });

  // one pass for each model call in a row: past the limit an agent fails with a reason instead of vanishing when the engine drops the pass
  const pass = Number(stash && stash.pass) || 0;
  if (pass >= AGENT_MAX_ROUNDS) {
    for (const r of results) {
      if (r.res.status === "need") r.res = { status: "failed", reason: "It needs more than " + AGENT_MAX_ROUNDS + " model calls one behind another", node: r.res.requests[0] ? r.res.requests[0].node : "", trace: r.res.trace };
    }
  }

  // an older engine cannot run a script: the agent fails with a reason instead of waiting for an answer that never comes
  if (!canScript(host)) {
    for (const r of results) {
      const sq = r.res.status === "need" ? r.res.requests.find((q) => q.kind === "script") : null;
      if (sq) r.res = { status: "failed", reason: NO_SCRIPT, node: sq.node, trace: r.res.trace };
    }
  }

  let asked = 0;
  const wanted = [];
  for (const r of results) {
    if (r.res.status !== "need") continue;
    for (const q of r.res.requests) {
      const ni = r.pick.agent.file.nodes.findIndex((n) => n.id === q.node);
      if (q.kind === "script") {
        host.script.request(`ag_${r.ai}_${ni}`, { code: q.code, input: q.input, seed: r.seed + "|" + q.node });
        asked++;
        continue;
      }
      wanted.push({ key: `ag_${r.ai}_${ni}`, q, model: modelFor(fsx, view.meta, q.role, r.pick.item.agent) });
    }
  }
  // Ask cards with the same batchKey and the same model, asked in this one pass, go as one request; one alone, or one a batch
  // already failed for, goes by itself
  const who = helperNames(fsx, view.meta);
  const tokensOf = (q) => (Number.isInteger(q.maxTokens) && q.maxTokens > 0 ? Math.min(q.maxTokens, 4000) : 600);
  const send = (key, model, content, maxTokens) => {
    host.llm.request(key, { ...(model ? { model } : {}), systemPrompt: AGENT_SYSTEM, messages: [{ role: "user", content }], presetParams: { temperature: 0.3, max_tokens: maxTokens } });
    asked++;
  };
  const groups = new Map();
  const single = [];
  for (const w of wanted) {
    const bk = typeof w.q.batchKey === "string" && BATCH_KEY.test(w.q.batchKey) && !nobatch.has(w.key) ? w.q.batchKey + "|" + w.model : "";
    if (!bk) { single.push(w); continue; }
    if (!groups.has(bk)) groups.set(bk, []);
    groups.get(bk).push(w);
  }
  for (const g of groups.values()) {
    if (g.length < 2 || g.length > 20) { single.push(...g); continue; }
    const id = "bt_" + batchN++;
    batches[id] = g.map((w) => w.key);
    send(id, g[0].model, expandNames(batchPrompt(g.map((w) => w.q.prompt)), who.user, who.char), Math.min(g.reduce((t, w) => t + tokensOf(w.q), 100), 8000));
  }
  for (const w of single) send(w.key, w.model, expandNames(w.q.prompt, who.user, who.char), tokensOf(w.q));
  if (asked) return { pending: { started: Number(stash && stash.started) || Date.now(), pass: pass + 1, answers: answersAll, ...(Object.keys(batches).length ? { batches } : {}), ...(nobatch.size ? { nobatch: [...nobatch] } : {}), ...(batchN ? { batchN } : {}) } };
  return { results };
}

/** The longest model answer a run entry keeps, in characters (a Try tab replay of a longer one is marked as cut, #211). */
const AG_ANSWER_MAX = 6000;
/**
 * The model's answers of one run, by card id, as the run log keeps them (#211): only text answers (a script is run again
 * by a replay), each cut to AG_ANSWER_MAX. `cut` lists the cards whose answer was cut. Undefined when no card asked a model.
 */
function loggedAnswers(answers) {
  const out = {};
  const cut = [];
  for (const [id, a] of Object.entries(isObj(answers) ? answers : {})) {
    if (!isObj(a) || typeof a.text !== "string") continue;
    out[id] = a.text.length > AG_ANSWER_MAX ? a.text.slice(0, AG_ANSWER_MAX) : a.text;
    if (a.text.length > AG_ANSWER_MAX) cut.push(id);
  }
  if (!Object.keys(out).length) return undefined;
  return cut.length ? { answers: out, answersCut: cut } : { answers: out };
}

/** Every agent has its answer: keep the state, the log and the hints. Returns what each agent did. */
function commitRun(fsx, chatId, view, results, turn, runs, started, phase) {
  const now = Date.now();
  const ranOut = [];
  const inserts = readJsonAt(fsx, insertsPath(chatId), { v: 1, items: [] });
  let items2 = Array.isArray(inserts.items) ? inserts.items : [];
  for (const r of results) {
    const id = r.pick.item.agent;
    const entry = { agent: id, key: turn.key, at: now, ms: now - started, status: "ok", ...(phase !== "after" ? { phase } : {}), ...(r.tokens && (r.tokens.in || r.tokens.out) ? { tokens: r.tokens } : {}), ...(r.batched ? { batched: r.batched } : {}), trace: r.res.trace, ...(loggedAnswers(r.answers) || {}) };
    if (r.res.status === "failed") {
      runs.push({ ...entry, status: "failed", reason: r.res.reason, node: r.res.node });
      ranOut.push({ agent: id, status: "failed", reason: r.res.reason });
      continue;
    }
    const isDash = (w) => w.op === "dash.set";
    const applied = applyWrites(r.schema, r.base, r.res.writes.filter((w) => !isDash(w) && w.op !== "growth.add"));
    const dash = applyDashWrites(fsx, chatId, view, id, r.res.writes);
    const growth = applyGrowthWrites(fsx, view, id, r.res.writes, turn.key);
    const outputs = r.res.outputs.map((o) => (o.show || r.pick.item.show ? { ...o, show: r.pick.item.show && (SHOW_BY_KIND[o.kind] || []).includes(r.pick.item.show) ? r.pick.item.show : o.show } : o));
    writeJsonAt(fsx, statePath(chatId, id), { v: 1, own: applied.own, last: lastTextOf(outputs), memo: isObj(r.res.memo) ? r.res.memo : {}, n: r.runN + 1, before: { id: turn.id, own: r.base, memo: r.memo, n: r.runN } });
    items2 = items2.filter((x) => x.agent !== id).concat(outputs.filter((o) => o.kind === "prompt-insert" && o.text).map((o) => ({ agent: id, label: o.label, text: o.text, position: o.position, at: now })));
    runs.push({ ...entry, calls: r.res.calls, writes: r.res.writes, refused: [...applied.refused, ...dash.refused, ...growth.refused], ...(dash.applied.length ? { dash: dash.applied } : {}), outputs });
    ranOut.push({ agent: id, status: "ok", calls: r.res.calls, writes: r.res.writes.length, outputs: outputs.length });
  }
  writeJsonAt(fsx, runsPath(chatId), { v: 1, runs: runs.slice(-AG_RUNS_MAX) });
  writeJsonAt(fsx, insertsPath(chatId), { v: 1, items: items2 });
  return ranOut;
}

/**
 * POST /agents/run { chatId, agent?, phase?, userText? }. `phase` is "after" (default: the agents set to run after a
 * reply), or "parallel" (the agents set to run beside the reply: the app calls it when a send starts and passes what the
 * user wrote, which is not saved yet). `agent` runs that one agent by hand.
 */
function runRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!AG_CHAT.test(chatId)) return ok({ error: "chatId required" }, 400);
  const chat = readChatFiles(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 404);
  const manual = str(b.agent);
  const phase = b.phase === "parallel" ? "parallel" : "after";
  const userText = phase === "parallel" ? clip(str(b.userText).trim(), 8000) : "";
  if (phase === "parallel" && !userText) return ok({ error: "userText required" }, 400);
  const last = chat.msgs.length ? chat.msgs[chat.msgs.length - 1] : null;
  if (!last && phase === "after") return ok({ ok: true, skipped: "empty chat" });
  const turn = turnOf(phase, last, userText);
  const view = phase === "after" ? { meta: chat.meta, msgs: chat.msgs } : stagedView(chat, userText);
  view.chatId = chatId;
  view.turnId = turn.id;
  view.turnKey = turn.key;
  const items = chatAgents(fsx, chat.meta).filter((it) => it.on && (manual ? it.agent === manual : (it.phase || "") !== "manual"));
  const runsFile = readJsonAt(fsx, runsPath(chatId), { v: 1, runs: [] });
  const runs = Array.isArray(runsFile.runs) ? runsFile.runs : [];
  const skipped = [];
  const picks = pickAgents(fsx, chat, view, items, phase, manual, turn, runs, last, skipped);
  if (!picks.length) return ok({ ok: true, ran: [], skipped });

  const step = stepRun(host, fsx, view, picks, last, req.stash);
  if (step.pending) return { __llmPending: true, stash: step.pending };
  const started = Number(req.stash && req.stash.started) || Date.now();
  return ok({ ok: true, ran: commitRun(fsx, chatId, view, step.results, turn, runs, started, phase), skipped });
}

/** The text of the last user message of a model request, as the model gets it. */
function lastUserText(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!isObj(m) || m.role !== "user") continue;
    const c = m.content;
    const t = typeof c === "string" ? c : Array.isArray(c) ? c.map((p) => (isObj(p) && typeof p.text === "string" ? p.text : "")).join("\n") : "";
    return t.trim();
  }
  return "";
}

/**
 * The agents set to run before a reply, run inside the reply's request hook, so their hint reaches this very reply.
 * Returns { pending } while they still wait for the model (the hook hands it back as its next ctx), or null once they
 * are done, or when there is nothing to run. A failure never stops the reply: it goes without the hint.
 */
function runBefore(ctx, host, fsx, chatId, req) {
  const chat = readChatFiles(fsx, chatId);
  if (!chat) return null;
  const userText = clip(lastUserText(req.messages), 8000);
  if (!userText) return null;
  const items = chatAgents(fsx, chat.meta).filter((it) => it.on && (it.phase || "") !== "manual");
  if (!items.length) return null;
  const last = chat.msgs.length ? chat.msgs[chat.msgs.length - 1] : null;
  const turn = turnOf("before", last, userText);
  const view = stagedView(chat, userText);
  view.chatId = chatId;
  view.turnId = turn.id;
  view.turnKey = turn.key;
  const runsFile = readJsonAt(fsx, runsPath(chatId), { v: 1, runs: [] });
  const runs = Array.isArray(runsFile.runs) ? runsFile.runs : [];
  const picks = pickAgents(fsx, chat, view, items, "before", "", turn, runs, last, []);
  if (!picks.length) return null;
  const stash = isObj(ctx.stash) ? ctx.stash : null;
  const step = stepRun(host, fsx, view, picks, last, stash);
  if (step.pending) return { pending: step.pending };
  commitRun(fsx, chatId, view, step.results, turn, runs, Number(stash && stash.started) || Date.now(), "before");
  return null;
}

// ---------- /agents/dry: a trial run on a real chat (#137) ----------

/**
 * The chat is only read. Nothing is written: not the chat, not the agent's memory, not the run log, not the Dashboard.
 * `probe` answers with what the agent would receive and its memory; without it the agent runs, with example answers
 * (or the ones in `replies`) or, with `live`, with the model.
 */

const sampleOf = (spec) => (typeof spec === "string" && spec.startsWith("enum:") ? spec.slice(5).split("|")[0] : spec === "number" ? 1 : spec === "bool" ? true : "Example");

/** What a model might say to a card, in the format the card asks for (the editor's trial uses the same). */
function exampleReply(node) {
  const a = node.params && node.params.answer;
  if (a && a.as === "yesno") return "YES\nThe message says so.";
  if (a && a.as === "json") return JSON.stringify(Object.fromEntries(Object.entries(a.shape || {}).map(([k, v]) => [k, sampleOf(v)])));
  return "An example answer from the model.";
}

/** The file to try: `file` (the editor's draft as it is now), `draft` (a name in agents/drafts) or `agent` (an installed id). */
function dryFile(fsx, b) {
  const bad = (errors) => ({ fail: ok({ error: errors[0].message, errors }, 400) });
  if (isObj(b.file)) {
    if (JSON.stringify(b.file).length > AG_FILE_MAX) return bad([{ code: "E_SIZE", message: "the file is over 256 KB" }]);
    const c = compileAgent(b.file);
    if ("error" in c) return bad([{ code: "E_ENVELOPE", message: c.error }]);
    if (c.report.errors.length) return bad(c.report.errors);
    return { file: c.file, report: c.report, source: { kind: "file", id: str(c.file.agent.id) } };
  }
  const draft = str(b.draft);
  if (draft) {
    if (!DRAFT_NAME_RE.test(draft)) return { fail: ok({ error: "bad draft name" }, 400) };
    const d = readDraft(fsx, draft);
    if (!d) return { fail: ok({ error: "no such draft" }, 404) };
    if (d.errors.length || !isObj(d.file)) return bad(d.errors.length ? d.errors : [{ code: "E_ENVELOPE", message: "not an agent file" }]);
    const c = compileAgent(d.file);
    if ("error" in c) return bad([{ code: "E_ENVELOPE", message: c.error }]);
    return { file: c.file, report: c.report, source: { kind: "draft", id: draft } };
  }
  const id = str(b.agent);
  if (id) {
    const a = loadAgent(fsx, id);
    if (!a) return { fail: ok({ error: "no such agent" }, 404) };
    if (a.report.errors.length) return bad(a.report.errors);
    return { file: a.file, report: a.report, source: { kind: "agent", id } };
  }
  return { fail: ok({ error: "file, draft or agent required" }, 400) };
}

/** The model a trial asks for a role: what the user chose for agents, else the chat's own, else the app's (not the Dashboard sensor's). */
function trialModel(fsx, meta, role, agentId, override) {
  const cfg = readJsonAt(fsx, "agents/config.json", {});
  const settings = readJsonAt(fsx, "settings.json", null);
  const list = [override, ownOf(cfg, agentId).models[role], isObj(cfg.models) ? cfg.models[role] : "", cfg.model, meta && meta.model, isObj(settings) ? settings.model : ""];
  const hit = list.find((m) => AG_MODEL.test(str(m)));
  return hit ? str(hit) : "";
}

const packDry = (r) => {
  const a = packAnswer(r);
  if (!a) return null;
  const u = isObj(r.usage) ? r.usage : {};
  return { ...a, usage: { input: Number(u.input) || 0, output: Number(u.output) || 0, cost: Number(u.costTotal) || 0, priced: u.priced === true } };
};

function dryRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const chatId = str(b.chatId);
  if (!AG_CHAT.test(chatId)) return ok({ error: "chatId required: the id of the chat to read (GET /chats lists them)" }, 400);
  const chat = readChatFiles(fsx, chatId);
  if (!chat) return ok({ error: "no such chat" }, 404);
  const f = dryFile(fsx, b);
  if (f.fail) return f.fail;
  const file = f.file;
  const agentId = str(file.agent && file.agent.id);
  const schema = (file.agent && file.agent.state) || {};
  const maxCalls = f.report.derived ? f.report.derived.maxCalls : 0;
  const msgs = chat.msgs;
  const last = msgs.length ? msgs[msgs.length - 1] : null;
  const view = { meta: chat.meta, msgs, chatId, turnId: last ? String(last.id) : "start", turnKey: last ? msgKey(last) : "start" };

  // what the agent would receive: the same readers a real run uses, then what the person changed
  const st = AG_ID.test(agentId) ? loadOwn(fsx, chatId, agentId, schema) : { own: initialOwn(schema), raw: null };
  const give = file.nodes.filter((n) => n.type === "agent.input").flatMap((n) => (Array.isArray(n.params && n.params.give) ? n.params.give : [])).filter(isObj);
  const typed = isObj(b.inputs) ? b.inputs : {};
  const inputs = {};
  for (const g of give) if (g.source !== "state") inputs[g.id] = sourceValue(fsx, view, g, st.raw && typeof st.raw.last === "string" ? st.raw.last : "");
  const dash = dashFor(file, needsOf(file).some((t) => t.startsWith("read:state.")) ? dashSnapshot(fsx, view) : null, view);
  const items = give.map((g) => {
    const key = g.source === "state" ? dashKey(g) : g.id;
    if (typeof typed[g.id] === "string") {
      const v = typed[g.id];
      if (g.source === "state") dash[key] = v === "" ? undefined : g.as === "number" ? Number(v) : v;
      else inputs[g.id] = v === "" ? undefined : v;
    }
    const v = g.source === "state" ? dash[key] : inputs[g.id];
    const text = v === undefined || v === null ? "" : String(v);
    return { id: g.id, source: g.source, ...(g.source === "state" ? { field: g.field } : {}), text, tokens: approxTokens(text), empty: text === "" };
  });
  const own = { ...st.own, ...(isObj(b.own) ? b.own : {}) };
  const roles = [...new Set(file.nodes.filter((n) => n.type === "model.ask").map((n) => n.params && n.params.role).filter(isString))];
  const models = {};
  for (const r of roles) models[r] = trialModel(fsx, chat.meta, r, agentId, str(b.model));
  const head = {
    ok: true,
    source: f.source,
    chat: { id: chatId, title: str(chat.meta.title), messages: msgs.length, lastSpeaker: str(last && last.name) },
    maxCalls,
    models,
  };
  if (b.probe === true) return ok({ ...head, probe: true, inputs: items, own });

  const live = b.live === true;
  if (live) {
    const cap = capOf(fsx, agentId);
    if (cap && maxCalls > cap) return ok({ error: "Can make up to " + maxCalls + " model calls a run, over your limit of " + cap + " for this agent. Raise the limit for this agent, or try without the model." }, 400);
  }
  const ctx = { inputs, own, memo: st.raw && isObj(st.raw.memo) ? st.raw.memo : {}, n: (st.raw && Number.isInteger(st.raw.n) ? st.raw.n : 0) + 1, dash, ...(needsOf(file).includes("read:dice") ? { dice: diceFor(fsx, view) } : {}), chat: { messageCount: msgs.length, lastSpeaker: str(last && last.name) }, explain: true, seed: str(b.seed) || chatId + "|" + agentId + "|dry" };
  const replies = isObj(b.replies) ? b.replies : {};
  const byId = new Map(file.nodes.map((n) => [n.id, n]));

  let res;
  let answered = {}; // node id -> { text, model?, error?, usage? }
  let prompts = {};
  let usage = { input: 0, output: 0, cost: 0, priced: false };
  // a script is the one thing a trial without a model still runs for real: the engine runs it, so it takes a pass
  const stash0 = isObj(req.stash) ? req.stash : {};
  const scriptsDone = isObj(stash0.scripts) ? { ...stash0.scripts } : {};
  const freshScripts = host.script && host.script.results ? host.script.results : {};
  for (const k of Object.keys(freshScripts)) {
    const m = /^dry_s_(\d+)$/.exec(k);
    const node = m ? file.nodes[Number(m[1])] : null;
    const a = node ? packScript(freshScripts[k]) : null;
    if (a) scriptsDone[node.id] = a.error ? { error: a.error } : { value: a.value };
  }
  const askScripts = (requests) => {
    for (const q of requests) host.script.request("dry_s_" + file.nodes.findIndex((n) => n.id === q.node), { code: q.code, input: q.input, seed: ctx.seed + "|" + q.node });
  };
  if (!live) {
    const given = { ...scriptsDone };
    for (let round = 0; round <= AGENT_MAX_ROUNDS + 1; round++) {
      res = runAgent(file, ctx, given);
      if (res.status !== "need") break;
      const wantScripts = res.requests.filter((q) => q.kind === "script");
      if (wantScripts.length) {
        if (!canScript(host)) { res = { status: "failed", reason: NO_SCRIPT, node: wantScripts[0].node, trace: res.trace, wires: res.wires }; break; }
        askScripts(wantScripts);
        return { __llmPending: true, stash: { pass: (Number(stash0.pass) || 0) + 1, scripts: scriptsDone } };
      }
      for (const rq of res.requests) {
        const text = isString(replies[rq.node]) ? replies[rq.node] : exampleReply(byId.get(rq.node) || {});
        given[rq.node] = { text };
        answered[rq.node] = { text, example: !isString(replies[rq.node]) };
        prompts[rq.node] = rq.prompt;
      }
    }
  } else {
    const stash = isObj(req.stash) ? req.stash : {};
    answered = isObj(stash.answered) ? { ...stash.answered } : {};
    prompts = isObj(stash.prompts) ? { ...stash.prompts } : {};
    if (isObj(stash.usage)) usage = { ...usage, ...stash.usage };
    const fresh = host.llm && host.llm.results ? host.llm.results : {};
    for (const k of Object.keys(fresh)) {
      const m = /^dry_(\d+)$/.exec(k);
      const node = m ? file.nodes[Number(m[1])] : null;
      const a = node ? packDry(fresh[k]) : null;
      if (!a) continue;
      answered[node.id] = a;
      usage = { input: usage.input + a.usage.input, output: usage.output + a.usage.output, cost: usage.cost + a.usage.cost, priced: usage.priced || a.usage.priced };
    }
    const exec = {};
    for (const [id, a] of Object.entries(answered)) exec[id] = a.error || !a.text.trim() ? { error: a.error || "the model sent no answer" } : { text: a.text, model: a.model };
    Object.assign(exec, scriptsDone);
    res = runAgent(file, ctx, exec);
    const pass = Number(stash.pass) || 0;
    if (res.status === "need" && pass >= AGENT_MAX_ROUNDS) res = { status: "failed", reason: "It needs more than " + AGENT_MAX_ROUNDS + " model calls one behind another", node: res.requests[0] ? res.requests[0].node : "", trace: res.trace, wires: res.wires };
    if (res.status === "need" && res.requests.some((q) => q.kind === "script") && !canScript(host)) res = { status: "failed", reason: NO_SCRIPT, node: res.requests.find((q) => q.kind === "script").node, trace: res.trace, wires: res.wires };
    if (res.status === "need") {
      askScripts(res.requests.filter((q) => q.kind === "script"));
      for (const q of res.requests.filter((q) => q.kind !== "script")) {
        const ni = file.nodes.findIndex((n) => n.id === q.node);
        const model = models[q.role] || "";
        prompts[q.node] = q.prompt;
        const who = helperNames(fsx, view.meta);
        host.llm.request("dry_" + ni, {
          ...(model ? { model } : {}),
          systemPrompt: AGENT_SYSTEM,
          messages: [{ role: "user", content: expandNames(q.prompt, who.user, who.char) }],
          presetParams: { temperature: 0.3, max_tokens: Number.isInteger(q.maxTokens) && q.maxTokens > 0 ? Math.min(q.maxTokens, 4000) : 600 },
        });
      }
      return { __llmPending: true, stash: { pass: pass + 1, answered, prompts, usage, scripts: scriptsDone } };
    }
  }

  const writes = res.writes || [];
  const isOwn = (w) => w.op.startsWith("own.") || w.op.startsWith("list.");
  const applied = applyWrites(schema, own, writes.filter(isOwn));
  const nodes = {};
  for (const t of res.trace || []) nodes[t.node] = t.status === "ran" ? "ran" : t.status === "skipped" ? "skipped" : "waiting";
  if (res.status === "failed" && res.node) nodes[res.node] = "failed";
  const asked = Object.entries(answered).map(([node, a]) => ({
    node, prompt: prompts[node] || "", reply: a.text, example: a.example === true,
    ...(a.model ? { model: a.model } : {}), ...(a.error ? { error: a.error } : {}),
  }));
  return ok({
    ...head,
    live,
    ...(live ? { usage } : {}),
    inputs: items.map((i) => ({ ...i, text: clip(i.text, 600) })),
    status: res.status === "done" ? "done" : "failed",
    reason: res.reason,
    node: res.node,
    calls: res.calls !== undefined ? res.calls : asked.length,
    asked,
    wires: res.wires || {},
    nodes,
    trace: res.trace || [],
    ownWrites: writes.filter(isOwn),
    dashWrites: writes.filter((w) => !isOwn(w)),
    refused: applied.refused,
    ownAfter: applied.own,
    outputs: res.outputs || [],
  });
}

/**
 * POST /agents/script { code, input, seed }: runs one Script card's code on the engine's script box and says what came
 * back. The editor's trial uses it, because the trial runs in the page and the box is the engine's. Nothing is written.
 */
function scriptRoute(req, host) {
  const b = isObj(req.body) ? req.body : {};
  if (!isString(b.code) || !b.code.trim() || !isObj(b.input)) return ok({ error: "send { code, input }" }, 400);
  if (!canScript(host)) return ok({ ok: false, error: NO_SCRIPT });
  const got = host.script.results ? host.script.results.one : null;
  if (got) return ok(got.ok === true ? { ok: true, value: got.value } : { ok: false, error: typeof got.error === "string" ? got.error : "the script failed" });
  host.script.request("one", { code: b.code, input: b.input, seed: str(b.seed) });
  return { __llmPending: true, stash: {} };
}

// ---------- install, list, grant, remove ----------

const needsOf = (file) => (file && file.agent && file.agent.derived && Array.isArray(file.agent.derived.needs) ? file.agent.derived.needs : []);

function installRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  if (!isObj(b.file)) return ok({ error: "file required" }, 400);
  if (JSON.stringify(b.file).length > AG_FILE_MAX) return ok({ error: "the file is over 256 KB" }, 400);
  const compiled = compileAgent(b.file);
  if ("error" in compiled) return ok({ error: compiled.error, errors: [{ code: "E_ENVELOPE", message: compiled.error }] }, 400);
  // a file that came with a derived section is checked as it is: a lie in it is refused, not quietly repaired
  const given = isObj(b.file.agent) && isObj(b.file.agent.derived) ? validateAgent(b.file) : null;
  const report = given || compiled.report;
  if (report.errors.length) return ok({ error: report.errors[0].message, errors: report.errors, warnings: report.warnings }, 400);
  const file = given ? readCanvasFile(b.file).file : compiled.file;
  const id = file.agent.id;
  const had = readJsonAt(fsx, agentPath(id), null);
  writeJsonAt(fsx, agentPath(id), file);
  const needs = needsOf(file);
  const ask = b.grant === true ? needs.filter((t) => !UNSUPPORTED_NEEDS(t)) : Array.isArray(b.grant) ? b.grant.filter((t) => needs.includes(t) && !UNSUPPORTED_NEEDS(t)) : null;
  // an update keeps what the user already confirmed, for the permissions it still asks for
  const kept = grantedOf(fsx, id).filter((t) => needs.includes(t));
  const granted = [...new Set([...kept, ...(ask || [])])];
  const asked = [...new Set([...askedOf(fsx, id), ...(ask || [])])];
  writeJsonAt(fsx, "agents/grants/" + id + ".json", grantsRecord(file, granted, asked));
  return ok({ ok: true, id, updated: !!had, needs, granted, missing: needs.filter((t) => !granted.includes(t)), unsupported: unsupportedNeeds(needs), warnings: report.warnings });
}

// ---------- drafts: agent files that Molfar wrote into the workspace, waiting for the user to look and install ----------

const DRAFT_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const DRAFT_SUFFIX = ".vertep-agent.json";
const draftPath = (name) => "agents/drafts/" + name + DRAFT_SUFFIX;

/** One draft read and checked as an install would check it. `file` is the parsed file when it parsed. */
function readDraft(fsx, name) {
  let text;
  try { text = fsx.read(draftPath(name)); } catch { return null; }
  if (text.length > AG_FILE_MAX) return { name, errors: [{ code: "E_SIZE", message: "the file is over 256 KB" }], warnings: [] };
  let file;
  try { file = JSON.parse(text); } catch (e) { return { name, errors: [{ code: "E_JSON", message: "not valid JSON: " + String((e && e.message) || e) }], warnings: [] }; }
  const compiled = compileAgent(file);
  if ("error" in compiled) return { name, file, errors: [{ code: "E_ENVELOPE", message: compiled.error }], warnings: [] };
  return { name, file, errors: compiled.report.errors, warnings: compiled.report.warnings, derived: compiled.report.derived };
}

/** The checker's errors or warnings with `nodeTitle` (the card's title) next to `node`, so a list can name the card. */
function withNodeTitles(file, list) {
  const nodes = isObj(file) && Array.isArray(file.nodes) ? file.nodes : [];
  const titles = new Map();
  for (const n of nodes) if (isObj(n) && typeof n.id === "string" && typeof n.title === "string" && n.title) titles.set(n.id, n.title.slice(0, 80));
  return (Array.isArray(list) ? list : []).map((x) => (x && x.node && titles.has(x.node) ? { ...x, nodeTitle: titles.get(x.node) } : x));
}

function draftsRoute(req, host) {
  const fsx = host.fs;
  let files = [];
  try { files = fsx.list("agents/drafts").filter((f) => f.endsWith(DRAFT_SUFFIX)); } catch {}
  const drafts = [];
  for (const f of files.slice(0, 50)) {
    const name = f.slice(0, -DRAFT_SUFFIX.length);
    if (!DRAFT_NAME_RE.test(name)) continue;
    const d = readDraft(fsx, name);
    if (!d) continue;
    const a = isObj(d.file) && isObj(d.file.agent) ? d.file.agent : {};
    drafts.push({
      name, id: str(a.id), title: str(a.name) || str(d.file && d.file.title) || name, description: str(a.description),
      needs: d.derived ? d.derived.needs : [], maxCalls: d.derived ? d.derived.maxCalls : 0,
      installed: !!str(a.id) && !!readJsonAt(fsx, agentPath(str(a.id)), null),
      errors: withNodeTitles(d.file, d.errors), warnings: withNodeTitles(d.file, d.warnings),
    });
  }
  return ok({ drafts });
}

function draftInstallRoute(req, host) {
  const b = isObj(req.body) ? req.body : {};
  const name = str(b.name);
  if (!DRAFT_NAME_RE.test(name)) return ok({ error: "name required" }, 400);
  const d = readDraft(host.fs, name);
  if (!d) return ok({ error: "no such draft" }, 404);
  if (!isObj(d.file)) return ok({ error: d.errors[0].message, errors: d.errors, warnings: d.warnings }, 400);
  return installRoute({ ...req, body: { file: d.file } }, host);
}

/** One draft as the file it holds, for the editor. A file that is not valid JSON comes back as `text`, so it can be shown and fixed. */
function draftReadRoute(req, host, name) {
  if (!DRAFT_NAME_RE.test(name)) return ok({ error: "bad name" }, 400);
  let text;
  try { text = host.fs.read(draftPath(name)); } catch { return ok({ error: "no such draft" }, 404); }
  try { return ok({ name, file: JSON.parse(text) }); } catch { return ok({ name, text: text.slice(0, AG_FILE_MAX) }); }
}

/** Saves a draft as the editor left it. It is not checked here: work in progress may have errors, and the sheet shows them. */
function draftWriteRoute(req, host, name) {
  if (!DRAFT_NAME_RE.test(name)) return ok({ error: "bad name" }, 400);
  const b = isObj(req.body) ? req.body : {};
  if (!isObj(b.file)) return ok({ error: "file required" }, 400);
  const text = JSON.stringify(b.file, null, 2) + "\n";
  if (text.length > AG_FILE_MAX) return ok({ error: "the file is over 256 KB" }, 400);
  host.fs.write(draftPath(name), text);
  return ok({ ok: true, name });
}

/** A copy of an installed agent in the drafts, to open in the editor. Without `derived`: the check fills it again. */
function draftCopyRoute(req, host) {
  const b = isObj(req.body) ? req.body : {};
  const id = str(b.id);
  const file = DRAFT_NAME_RE.test(id) ? readJsonAt(host.fs, agentPath(id), null) : null;
  if (!isObj(file)) return ok({ error: "not installed" }, 404);
  // a draft of this name may hold edits that are not installed yet: open that one, never overwrite it
  let there = false;
  try { host.fs.read(draftPath(id)); there = true; } catch {}
  if (there) return ok({ ok: true, name: id, existing: true });
  const copy = JSON.parse(JSON.stringify(file));
  if (isObj(copy.agent)) delete copy.agent.derived;
  host.fs.write(draftPath(id), JSON.stringify(copy, null, 2) + "\n");
  return ok({ ok: true, name: id });
}

function draftRemoveRoute(req, host, name) {
  if (!DRAFT_NAME_RE.test(name)) return ok({ error: "bad name" }, 400);
  try { host.fs.remove(draftPath(name)); } catch {}
  return ok({ ok: true });
}

/** The places the chat may move this agent's results to, from its Outputs and its panels; the first is where the author put them. */
function placesOf(file) {
  const kinds = (Array.isArray(file.nodes) ? file.nodes : []).filter((n) => n && n.type === 'agent.output' && isObj(n.params)).map((n) => n.params);
  const out = [];
  for (const p of kinds) for (const pl of SHOW_BY_KIND[p.kind] ?? []) if (!out.includes(pl)) out.push(pl);
  if (Array.isArray(file.agent?.panels) && file.agent.panels.length) for (const pl of ['top1', 'top2', 'float']) if (!out.includes(pl)) out.push(pl);
  return out;
}

/**
 * What one run of an agent costs, as an estimate for the person to judge before turning it on (Molfar.Vertep#396).
 * `calls` is the most model calls a run makes (the checker's `derived.maxCalls`); `tokensOut` the sum of the Ask cards'
 * answer limits (an upper bound); `tokensIn` each Ask card's own prompt text plus a nominal size for what its slots take
 * from the Input card (a real chat's sizes are not known here), plus the fixed framing every request carries. The list is
 * not per chat, so this never claims to be exact: the screens say "about".
 */
const COST_FRAME = 70;
const COST_SOURCE = { lastReply: 500, lastUserMessage: 80, card: 800, persona: 300, authorNote: 100, myPrevious: 100, lorebook: 400, state: 20 };
function costOf(file, calls) {
  const nodes = Array.isArray(file && file.nodes) ? file.nodes : [];
  const edges = Array.isArray(file && file.edges) ? file.edges : [];
  const input = nodes.find((n) => n.type === "agent.input");
  const gives = new Map(((input && input.params && input.params.give) || []).map((g) => [g.id, g]));
  const sizeOf = (g) => {
    if (!g) return 150;
    if (g.source === "history") {
      const n = Number.isInteger(g.last) && g.last > 0 ? Math.min(g.last, 60) : 10;
      const cap = Number.isInteger(g.tokens) && g.tokens >= 100 ? g.tokens : 0;
      return cap ? Math.min(n * 150, cap) : n * 150;
    }
    if (g.source === "litopysFacts") return giveLimit(g, 20, 60) * 25;
    // a card with a room of its own: most cards are under 2400 tokens, whatever the room
    if (g.source === "card" && Number.isInteger(g.tokens) && g.tokens >= 100) return Math.min(2400, g.tokens);
    return COST_SOURCE[g.source] || 150;
  };
  let tokensIn = 0, tokensOut = 0;
  for (const n of nodes) {
    if (n.type !== "model.ask") continue;
    const p = n.params || {};
    const slots = slotsOf(p.prompt);
    let t = approxTokens(String(p.prompt || "").replace(/\{\{\s*[A-Za-z0-9_-]+\s*\}\}/g, "")) + COST_FRAME;
    for (const s of slots) {
      const e = edges.find((x) => x.to === n.id + ":" + s);
      const from = e ? String(e.from).split(":") : [];
      t += from[0] === (input && input.id) ? sizeOf(gives.get(from[1])) : 150;
    }
    tokensIn += t;
    tokensOut += Number.isInteger(p.maxTokens) && p.maxTokens > 0 ? Math.min(p.maxTokens, 4000) : 600;
  }
  return { calls: Number.isInteger(calls) ? calls : 0, tokensIn: Math.round(tokensIn), tokensOut: Math.round(tokensOut) };
}

function listRoute(req, host) {
  const fsx = host.fs;
  let files = [];
  try {
    files = fsx.list("agents").filter((f) => f.endsWith(".vertep-agent.json"));
  } catch {}
  const agents = [];
  const cfg = readJsonAt(fsx, "agents/config.json", {});
  for (const f of files) {
    const id = f.slice(0, -".vertep-agent.json".length);
    const agent = loadAgent(fsx, id);
    if (!agent) continue;
    const a = agent.file.agent || {};
    const granted = grantedOf(fsx, id);
    const needs = agent.report.derived ? agent.report.derived.needs : [];
    const own = ownOf(cfg, id);
    agents.push({
      id, name: str(a.name) || id, description: str(a.description), author: str(a.author), version: str(a.version),
      trigger: isObj(a.trigger) ? a.trigger : {}, models: isObj(a.models) ? a.models : {},
      needs, granted, missing: needs.filter((t) => !granted.includes(t)), unsupported: unsupportedNeeds(needs),
      added: (() => { const asked = askedOf(fsx, id); return asked.length ? needs.filter((t) => !asked.includes(t) && !UNSUPPORTED_NEEDS(t)) : []; })(),
      maxCalls: agent.report.derived ? agent.report.derived.maxCalls : 0, errors: withNodeTitles(agent.file, agent.report.errors), warnings: withNodeTitles(agent.file, agent.report.warnings),
      runnable: !blocker(agent, granted, own.maxCalls), blocker: blocker(agent, granted, own.maxCalls), places: placesOf(agent.file),
      scripts: agent.file.nodes.filter((n) => n.type === "code.script").map((n) => ({ id: n.id, title: str(n.title) || n.id, code: str(n.params && n.params.code) })),
      own: { models: own.models, maxCalls: own.maxCalls, everyN: own.everyN },
      cost: costOf(agent.file, agent.report.derived ? agent.report.derived.maxCalls : 0),
    });
  }
  return ok({ agents });
}

/**
 * What agent files WOULD be, before anything is installed (the offer in the new-chat step, Molfar.Vertep#396 item 0): for each
 * file its id, name, trigger, needs, the estimate of one run and whether this runner can run it. Writes nothing, so looking at
 * the offer allows and installs nothing. `installed` says an agent of that id is already in the workspace (the offer then never
 * overwrites it: the person may have edited it); `missing` is what of its needs the person has not allowed yet.
 */
const INSPECT_MAX = 20;
function inspectRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  if (!Array.isArray(b.files)) return ok({ error: "files required" }, 400);
  const out = [];
  for (const file of b.files.slice(0, INSPECT_MAX)) {
    if (!isObj(file) || JSON.stringify(file).length > AG_FILE_MAX) { out.push({ error: "not an agent file" }); continue; }
    const compiled = compileAgent(file);
    if ("error" in compiled) { out.push({ error: compiled.error }); continue; }
    if (compiled.report.errors.length) { out.push({ id: str(isObj(file.agent) ? file.agent.id : ""), error: compiled.report.errors[0].message }); continue; }
    const f = compiled.file;
    const a = f.agent || {};
    const id = a.id;
    const needs = needsOf(f);
    const granted = grantedOf(fsx, id);
    const installed = !!readJsonAt(fsx, agentPath(id), null);
    const hasScript = f.nodes.some((n) => n.type === "code.script");
    out.push({
      id, name: str(a.name) || id, description: str(a.description), version: str(a.version),
      trigger: isObj(a.trigger) ? a.trigger : {},
      needs, granted, missing: needs.filter((t) => !granted.includes(t)), unsupported: unsupportedNeeds(needs),
      maxCalls: compiled.report.derived ? compiled.report.derived.maxCalls : 0,
      cost: costOf(f, compiled.report.derived ? compiled.report.derived.maxCalls : 0),
      installed, scriptsMissing: hasScript && !canScript(host),
    });
  }
  return ok({ agents: out });
}

function grantRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const id = str(b.id);
  const agent = loadAgent(fsx, id);
  if (!agent || !agent.report.derived) return ok({ error: "not installed" }, 404);
  const needs = agent.report.derived.needs;
  const want = b.tokens === true ? needs : Array.isArray(b.tokens) ? b.tokens.filter((t) => typeof t === "string") : null;
  if (!want) return ok({ error: "tokens: true or a list required" }, 400);
  const granted = want.filter((t) => needs.includes(t) && !UNSUPPORTED_NEEDS(t));
  // the person has now seen every need of this version, so only a later version's extra needs count as new
  writeJsonAt(fsx, "agents/grants/" + id + ".json", grantsRecord(agent.file, granted, needs));
  return ok({ ok: true, id, granted, missing: needs.filter((t) => !granted.includes(t)) });
}

function removeRoute(req, host, id) {
  const fsx = host.fs;
  if (!AG_ID.test(id)) return ok({ error: "invalid id" }, 400);
  try { fsx.remove(agentPath(id)); } catch {}
  try { fsx.remove("agents/grants/" + id + ".json"); } catch {}
  const cfg = readJsonAt(fsx, "agents/config.json", {});
  if (isObj(cfg) && isObj(cfg.byAgent) && id in cfg.byAgent) { const by = { ...cfg.byAgent }; delete by[id]; const next = { ...cfg, byAgent: by }; if (!Object.keys(by).length) delete next.byAgent; writeJsonAt(fsx, "agents/config.json", next); }
  return ok({ ok: true });
}

// ---------- state, runs, config ----------

function stateRoute(req, host) {
  const fsx = host.fs;
  const chatId = str(req.query && req.query.chatId);
  const id = str(req.query && req.query.agent);
  if (!AG_CHAT.test(chatId) || !AG_ID.test(id)) return ok({ error: "chatId and agent required" }, 400);
  const agent = loadAgent(fsx, id);
  const schema = (agent && agent.file.agent && agent.file.agent.state) || {};
  if (req.method === "DELETE") { try { fsx.remove(statePath(chatId, id)); } catch {} return ok({ ok: true }); }
  const st = loadOwn(fsx, chatId, id, schema);
  return ok({ agent: id, schema, own: st.own });
}

function runsRoute(req, host) {
  const chatId = str(req.query && req.query.chatId);
  if (!AG_CHAT.test(chatId)) return ok({ error: "chatId required" }, 400);
  const f = readJsonAt(host.fs, runsPath(chatId), { runs: [] });
  let runs = Array.isArray(f.runs) ? f.runs : [];
  // the Dashboard changes of a run, marked undone when the ledger says so (the run file itself never changes afterwards)
  if (runs.some((r) => isObj(r) && Array.isArray(r.dash))) {
    const undone = new Set(readDashLedger(host.fs, chatId).entries.filter((e) => e.undone).map((e) => e.id));
    runs = runs.map((r) => (isObj(r) && Array.isArray(r.dash) ? { ...r, dash: r.dash.map((d) => (isObj(d) && undone.has(d.id) ? { ...d, undone: true } : d)) } : r));
  }
  return ok({ runs, inserts: (readJsonAt(host.fs, insertsPath(chatId), { items: [] }).items || []).map((x) => ({ agent: x.agent, label: x.label, at: x.at })) });
}

/** What the chat's panels need in one call: for each agent that is on, allowed to run and has panels, the panels, the schema and its state (and the state before the last run, for a change marker). */
function panelsRoute(req, host) {
  const fsx = host.fs;
  const chatId = str(req.query && req.query.chatId);
  if (!AG_CHAT.test(chatId)) return ok({ error: "chatId required" }, 400);
  const meta = readJsonAt(fsx, "chats/" + chatId + ".meta.json", null);
  if (!isObj(meta)) return ok({ error: "no such chat" }, 404);
  const out = [];
  for (const it of chatAgents(fsx, meta)) {
    if (!it.on) continue;
    const agent = loadAgent(fsx, it.agent);
    if (!agent || blocker(agent, grantedOf(fsx, it.agent), capOf(fsx, it.agent))) continue;
    const a = agent.file.agent || {};
    if (!Array.isArray(a.panels) || !a.panels.length) continue;
    const schema = isObj(a.state) ? a.state : {};
    const st = loadOwn(fsx, chatId, it.agent, schema);
    const prev = st.raw && isObj(st.raw.before) && isObj(st.raw.before.own) ? st.raw.before.own : null;
    out.push({ agent: it.agent, name: str(a.name) || it.agent, show: it.show || null, panels: a.panels, schema, own: st.own, prev });
  }
  return ok({ panels: out });
}

function configRoute(req, host) {
  const fsx = host.fs;
  if (req.method === "GET") return ok(readJsonAt(fsx, "agents/config.json", {}));
  const b = isObj(req.body) ? req.body : {};
  const cur = readJsonAt(fsx, "agents/config.json", {});
  const next = { ...(isObj(cur) ? cur : {}) };
  if ("model" in b) { if (AG_MODEL.test(str(b.model))) next.model = str(b.model); else delete next.model; }
  if ("models" in b && isObj(b.models)) {
    const m = {};
    for (const [role, v] of Object.entries(b.models)) if (/^[A-Za-z0-9_-]{1,40}$/.test(role) && AG_MODEL.test(str(v))) m[role] = str(v);
    if (Object.keys(m).length) next.models = m; else delete next.models;
  }
  // the user's limits for one agent: the whole map is replaced, like `models`; an agent with nothing set has no entry
  if ("byAgent" in b && isObj(b.byAgent)) {
    const by = {};
    for (const [id, v] of Object.entries(b.byAgent)) {
      if (!AG_ID.test(id) || !isObj(v)) continue;
      const entry = {};
      const m = {};
      if (isObj(v.models)) for (const [role, x] of Object.entries(v.models)) if (/^[A-Za-z0-9_-]{1,40}$/.test(role) && AG_MODEL.test(str(x))) m[role] = str(x);
      if (Object.keys(m).length) entry.models = m;
      if (Number.isInteger(v.maxCalls) && v.maxCalls >= 1 && v.maxCalls <= 50) entry.maxCalls = v.maxCalls;
      if (Number.isInteger(v.everyN) && v.everyN >= 1 && v.everyN <= EVERY_N_MAX) entry.everyN = v.everyN;
      if (Object.keys(entry).length) by[id] = entry;
    }
    if (Object.keys(by).length) next.byAgent = by; else delete next.byAgent;
  }
  writeJsonAt(fsx, "agents/config.json", next);
  return ok(next);
}

export function handleRoute(req, host) {
  const path = String((req && req.path) || "").split("?")[0];
  if (!path.startsWith("/agents/")) return null;
  const seg = path.split("/").filter(Boolean);
  if (path === "/agents/list" && req.method === "GET") return listRoute(req, host);
  if (path === "/agents/install" && req.method === "PUT") return installRoute(req, host);
  if (path === "/agents/inspect" && req.method === "POST") return inspectRoute(req, host);
  if (path === "/agents/drafts" && req.method === "GET") return draftsRoute(req, host);
  if (path === "/agents/drafts/install" && req.method === "POST") return draftInstallRoute(req, host);
  if (path === "/agents/drafts/copy" && req.method === "POST") return draftCopyRoute(req, host);
  if (seg.length === 3 && seg[1] === "drafts" && req.method === "GET") return draftReadRoute(req, host, seg[2]);
  if (seg.length === 3 && seg[1] === "drafts" && req.method === "PUT") return draftWriteRoute(req, host, seg[2]);
  if (seg.length === 3 && seg[1] === "drafts" && req.method === "DELETE") return draftRemoveRoute(req, host, seg[2]);
  if (path === "/agents/grant" && req.method === "POST") return grantRoute(req, host);
  if (path === "/agents/run" && req.method === "POST") return runRoute(req, host);
  if (path === "/agents/dash-undo" && req.method === "POST") return dashUndoRoute(req, host);
  if (path === "/agents/dry" && req.method === "POST") return dryRoute(req, host);
  if (path === "/agents/script" && req.method === "POST") return scriptRoute(req, host);
  if (path === "/agents/state" && (req.method === "GET" || req.method === "DELETE")) return stateRoute(req, host);
  if (path === "/agents/runs" && req.method === "GET") return runsRoute(req, host);
  if (path === "/agents/panels" && req.method === "GET") return panelsRoute(req, host);
  if (path === "/agents/config" && (req.method === "GET" || req.method === "PUT")) return configRoute(req, host);
  if (path === "/agents/growth" && (req.method === "GET" || req.method === "PUT")) return growthRoute(req, host);
  if (path === "/agents/growth/update" && req.method === "POST") return growthUpdateRoute(req, host);
  if (path === "/agents/growth/locate" && req.method === "POST") return growthLocateRoute(req, host);
  if (seg.length === 2 && req.method === "DELETE") return removeRoute(req, host, seg[1]);
  return ok({ error: "not found" }, 404);
}

// ---------- how a character changed: the living portrait (Molfar.Vertep#396) ----------
//
// characters/<id>/growth.json, written only by this plugin (the plugin host has no plugin-to-plugin calls, so one writer
// means no lost update against Litopys, which owns characters/<id>/memory.json). It is not part of card.json or an export.
//   { v: 3, next: <n>, entries: [ { id: "g1", section, kind: "changed"|"except"|"added", toward?, title?, text, basis?, quote?, list?, prev?: [text],
//     revises?: <id>, on, state: "proposed"|"accepted", origin: "agent"|"user", agent?, runKey?, from?: { chatId, title, at },
//     scope?: "story", chats?: [chatId], skip?: [chatId], at } ], inject: { enabled, maxTokens } }
// Where a block acts (#450): with no scope it acts in every chat of the card (as before). scope "story" (a block an agent or the hand
// button wrote) acts in the chat it came from (from.chatId) and in the chats that continue it (litopys/links.json), plus the chats
// the user chose (chats); skip lists chats where the block is off whatever the scope says. v3 (#540): reading an older file binds
// an agent's unscoped block to its chat when that chat still exists (readGrowth).
// An entry is a BLOCK of the portrait, named by the sections of the Profile tab: a "changed" block says how that part of the
// character is now, an "except" block says how they are with ONE person (`toward`) while the card stays true with everyone else, and
// an "added" block is something the card has no line about (a skill, a secret, the past). Only a "changed" block takes card text out.
// v1 entries { was, now } are read as one "changed" block of the section "other". A "proposed" block waits for the user and is
// never put in a prompt. Accepted blocks that are on go into one part at the end of the leading system block, worded so that
// they win over what the card says. A proposed block about a section that already has an accepted one REVISES it: accepting
// it replaces the text and keeps the old one in `prev`, from where the user can revert.

const GROWTH = { entries: 200, text: 1200, title: 80, basis: 500, quote: 500, perRun: 2, roomMin: 100, roomMax: 8000, room: 1500, prev: 3, chats: 60, card: 24000, toward: 60, declined: 20, declinedShown: 8, former: 3, locate: 30 };
/** The card fields a block can replace a part of, in the order they are searched. */
const GROWTH_FIELDS = ["description", "personality", "scenario"];
/** The shortest text a quote may be: below this a match is too likely to be chance. */
const QUOTE_MIN = 12;
const reEsc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * The pattern of a text: any run of spaces matches any other, apostrophes and quotes of both shapes match. With `names` ({ user, char })
 * a name and its macro match each other: a helper reads the card with the names filled in and quotes "Sergey's habits" where the
 * card says "{{user}}'s habits".
 */
function textPattern(text, names) {
  const marks = [];
  let t = str(text);
  if (isObj(names)) {
    for (const key of ["user", "char"]) {
      const mark = String.fromCharCode(1 + marks.length);
      const name = str(names[key]).split(/\s+/).filter(Boolean).map(reEsc).join("\\s+");
      const macro = "\\{\\{\\s*" + key + "\\s*\\}\\}";
      t = t.replace(new RegExp(macro, "giu"), mark);
      if (str(names[key]).length > 1) t = t.replace(new RegExp("(?<![\\p{L}\\p{N}])" + name + "(?![\\p{L}\\p{N}])", "giu"), mark);
      marks.push([mark, name ? "(?:" + macro + "|" + name + ")" : macro]);
    }
  }
  const one = (w) => marks.reduce((x, [mark, re]) => x.split(mark).join(re), reEsc(w).replace(/['’‘]/g, "['’‘]").replace(/["“”]/g, "[\"“”]"));
  return t.split(/\s+/).filter(Boolean).map(one).join("\\s+");
}
/** Text a "changed" block replaces, as found in a card or a prompt (`textPattern`). Null when too short. */
function quoteRegex(quote, flags, names) {
  if (str(quote).split(/\s+/).join(" ").length < QUOTE_MIN) return null;
  return new RegExp(textPattern(quote, names), flags || "iu");
}

// The Profile writes a list as one line, "Flaws: possessive, quick to anger" (compileProfile in src/lib/profile.ts), so a whole line is
// the wrong size to replace: one changed flaw would take the others with it. In such a line a block replaces ITEMS.
/** The labels of those lines and where the Profile keeps each list: [section, field]. Must match src/lib/profile.ts. */
const LIST_LINES = {
  Strengths: ["lists", "strengths"], Flaws: ["lists", "flaws"], Traits: ["lists", "traits"], Values: ["lists", "values"], Fears: ["lists", "fears"],
  Wishes: ["lists", "wishes"], Secrets: ["lists", "secrets"], "Pet peeves": ["lists", "petPeeves"], "Guilty pleasures": ["lists", "guiltyPleasures"],
  "Core beliefs": ["lists", "coreBeliefs"], Trauma: ["trauma", "experiences"], "Triggered by": ["trauma", "triggers"],
  "Turn-ons": ["sexuality", "turnOns"], "Turn-offs": ["sexuality", "turnOffs"], Kinks: ["sexuality", "kinks"], Affiliations: ["background", "affiliations"],
};
const LIST_RE = new RegExp("^(" + Object.keys(LIST_LINES).join("|") + "): (?=\\S)", "u");
/** Every list of a card's Profile (the character's and each cast member's) by its label: { Flaws: [["possessive", ...], ...] }. */
function profileLists(card) {
  const o = isObj(card) ? card : {};
  const ext = isObj(o.extensions) ? o.extensions : isObj(o.data) && isObj(o.data.extensions) ? o.data.extensions : {};
  const p = isObj(ext.molfar_profile) ? ext.molfar_profile : {};
  const out = {};
  for (const one of [p, ...(Array.isArray(p.cast) ? p.cast.filter(isObj) : [])]) {
    for (const [label, [section, field]] of Object.entries(LIST_LINES)) {
      const v = isObj(one[section]) && Array.isArray(one[section][field]) ? one[section][field].map(str).filter(Boolean) : [];
      if (v.length) { if (!out[label]) out[label] = []; out[label].push(v); }
    }
  }
  return out;
}
/** The items of a list line's text, as [start, end) in it: the Profile's own when it wrote the line, else split at commas outside brackets and quotes. */
function listItems(body, known) {
  const own = arr(known).find((v) => v.join(", ") === body);
  const out = [];
  if (own) {
    let at = 0;
    for (const x of own) { out.push([at, at + x.length]); at += x.length + 2; }
    return out;
  }
  let depth = 0, from = 0;
  const push = (z) => {
    const raw = body.slice(from, z);
    const a = from + (raw.length - raw.trimStart().length), b = from + raw.trimEnd().length;
    if (b > a) out.push([a, b]);
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if ("([“«".includes(c)) depth++;
    else if (")]”»".includes(c)) depth = Math.max(0, depth - 1);
    else if (c === "," && !depth && /\s/.test(body[i + 1] || "")) { push(i); from = i + 1; }
  }
  push(body.length);
  return out;
}
/** The list line that holds position `at` of a card field: its label, its [start, end) and its items; null when the line is no list. */
function listLineAt(text, at, lists) {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  const nl = text.indexOf("\n", at);
  const line = text.slice(start, nl < 0 ? text.length : nl).trimEnd();
  const m = LIST_RE.exec(line);
  if (!m) return null;
  const body = line.slice(m[0].length);
  const known = isObj(lists) ? arr(lists[m[1]]) : [];
  // free text behind such a label ("Values: She believes in work. She ...") is prose, not a list
  if (!known.some((v) => v.join(", ") === body) && /[.!?…]["'”’)]*\s+\p{Lu}/u.test(body)) return null;
  const from = start + m[0].length;
  return { label: m[1], start, end: start + line.length, items: listItems(body, known).map(([a, z]) => [from + a, from + z]) };
}
/** Every list line of a card field. */
function listLines(text, lists) {
  const out = [];
  for (let at = 0; at <= text.length; ) {
    const l = listLineAt(text, at, lists);
    if (l) out.push(l);
    const nl = text.indexOf("\n", at);
    if (nl < 0) break;
    at = nl + 1;
  }
  return out;
}
/** The part of a card that voices several which is about `of` ("### Name" up to the next one), as [start, end); null when the text has no such part. */
function castPart(text, of) {
  const words = (s) => str(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const want = words(of);
  if (!want.length) return null;
  const heads = [...text.matchAll(/^###[ \t]+(.+)$/gm)];
  const i = heads.findIndex((h) => { const w = words(h[1]); return want.every((x) => w.includes(x)) || (w.length > 0 && w.every((x) => want.includes(x))); });
  return i < 0 ? null : [heads[i].index, i + 1 < heads.length ? heads[i + 1].index : text.length];
}
/** Where the sentences and lines of a text begin and end: [start, end) of each, list markers left outside. */
function textUnits(text) {
  const out = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const lead = /^\s*(?:[-*•]\s+|\d{1,3}[.)]\s+|#{1,6}\s+)?/.exec(line)[0].length;
    // a sentence ends at . ! ? … (with closing quotes or brackets) before a space and a capital, a digit, a quote or a {{macro}}
    const cut = /[.!?…]+["'”’)\]*]*(?=\s+(?:[\p{Lu}\p{Lo}\p{N}"“‘*([]|\{\{))|[。！？]+["'”’」』)]*/gu;
    let from = lead;
    for (let m = cut.exec(line); m; m = cut.exec(line)) {
      const end = m.index + m[0].length;
      if (end > from) out.push([at + from, at + end]);
      from = end + (/^\s*/.exec(line.slice(end))[0].length);
    }
    const tail = line.replace(/\s+$/, "").length;
    if (tail > from) out.push([at + from, at + tail]);
    at += line.length + 1;
  }
  return out;
}
/** The card's own text, field by field (a card kept in `data` too). */
function cardTexts(card) {
  const o = isObj(card) ? card : {};
  const d = isObj(o.data) ? o.data : {};
  return GROWTH_FIELDS.map((f) => [f, str(o[f]) || str(d[f])]).filter(([, t]) => t);
}
/**
 * Where the Summaries a card SENDS stand in its personality (Molfar.Vertep#678; the character's own and each cast member's: the
 * Personality one, then the Intimacy one, in the order they are compiled), as
 * { start, end }. Read from the text itself, so a Summary that is switched off, empty, or not written into the card is not there.
 */
function summarySpans(card) {
  const text = (cardTexts(card).find(([f]) => f === "personality") || ["", ""])[1];
  const o = isObj(card) ? card : {};
  const ext = isObj(o.extensions) ? o.extensions : isObj(o.data) && isObj(o.data.extensions) ? o.data.extensions : {};
  const p = isObj(ext.molfar_profile) ? ext.molfar_profile : {};
  const out = [];
  let from = 0;
  for (const one of [p, ...(Array.isArray(p.cast) ? p.cast.filter(isObj) : [])]) {
    for (const bag of [one.summary, one.intimacy]) {
      const t = isObj(bag) && bag.on === true ? str(bag.text) : "";
      const at = t ? text.indexOf(t, from) : -1;
      if (at < 0) continue;
      out.push({ start: at, end: at + t.length });
      from = at + t.length;
    }
  }
  return out;
}
/** What a quote is looked for in: the card's fields, the lists its Profile writes them from, and the Summaries it sends. */
const cardSource = (card) => ({ texts: cardTexts(card), lists: profileLists(card), spans: summarySpans(card) });
const cardSourceOf = (fsx, cardId) => cardSource(AG_CHAT.test(cardId) ? readJsonAt(fsx, "characters/" + cardId + "/card.json", null) : null);
/** Items `i` to `j` of a list line as a place in the card. */
const itemsHit = (field, text, line, i, j) => ({ field, start: line.items[i][0], end: line.items[j][1], quote: text.slice(line.items[i][0], line.items[j][1]), list: line.label, line: [line.start, line.end], items: [i, j] });
/** True when a card text names a person: the name as a whole word, or {{user}} when the person is the user's character. */
function textMentions(text, name, names) {
  if (str(names && names.user).trim().toLowerCase() === name.trim().toLowerCase() && /\{\{user\}\}/i.test(text)) return true;
  return new RegExp("(^|[^\\p{L}\\p{N}])" + reEsc(name.trim()) + "(?![\\p{L}\\p{N}])", "iu").test(text);
}

/**
 * Where a card says what `needle` quotes (a model's copy, or the user's paste): the whole sentences or lines that hold it, as the
 * card writes them; in a list line of the Profile ("Flaws: a, b, c") the items it names, however short, with `list` the line's label.
 * Null when the card does not say it, or the text is longer than a quote may be: only text the card really has can be left out
 * of a prompt. `opts`: `names` ({ user, char }, filled in where the card has the macros), `lists` (the Profile's own, `profileLists`),
 * `list` (only lines with this label), `of` (on a card that voices several: that character's part first).
 */
export function locateInCard(texts, needle, opts) {
  const o = isObj(opts) ? opts : {};
  const raw = str(needle).trim().replace(/^["“'‘…\s]+|["”'’…\s]+$/g, "");
  if (!raw) return null;
  const parts = o.of ? texts.map(([f, t]) => [f, t, castPart(t, o.of)]).filter(([, , p]) => p) : [];
  // the character's own part first; then the rest of the card, but never a list line there: it is somebody else's
  return (parts.length ? locateWithin(parts, raw, o, true) : null) || locateWithin(texts.map(([f, t]) => [f, t, [0, t.length]]), raw, o, !parts.length);
}
function locateWithin(parts, raw, o, inLists) {
  const lead = LIST_RE.exec(raw);
  const label = str(o.list) || (lead ? lead[1] : "");
  // one item, word for word: a single short word is enough here, when only one line has it
  const same = new RegExp("^" + textPattern((lead ? raw.slice(lead[0].length) : raw).replace(/[,;]$/, ""), o.names) + "$", "iu");
  const exact = [];
  for (const [field, text, [from, to]] of inLists ? parts : []) {
    for (const line of listLines(text, o.lists)) {
      if (line.start < from || line.end > to || (label && line.label !== label)) continue;
      const i = line.items.findIndex(([a, z]) => same.test(text.slice(a, z)));
      if (i >= 0) exact.push(itemsHit(field, text, line, i, i));
    }
  }
  if (exact.length === 1 && exact[0].quote.length <= GROWTH.quote) return exact[0];
  const re = quoteRegex(raw, "giu", o.names);
  if (!re) return null;
  for (const [field, text, [from, to]] of parts) {
    re.lastIndex = from;
    const m = re.exec(text);
    if (!m || m.index + m[0].length > to) continue;
    const a = m.index, z = a + m[0].length;
    const line = listLineAt(text, a, o.lists);
    if (line && z <= line.end) {
      if (!inLists || (o.list && line.label !== o.list)) continue;
      const hit = line.items.map(([s, e], i) => (e > a && s < z ? i : -1)).filter((i) => i >= 0);
      const got = hit.length ? itemsHit(field, text, line, hit[0], hit[hit.length - 1]) : null;
      if (got && got.quote.length <= GROWTH.quote) return got;
      continue;
    }
    if (o.list) continue;
    const units = textUnits(text).filter(([s, e]) => e > a && s < z);
    if (!units.length) continue;
    const start = units[0][0], end = units[units.length - 1][1];
    const quote = text.slice(start, end);
    if (quote.length > GROWTH.quote) continue;
    return { field, start, end, quote };
  }
  return null;
}
/** The card around a quote, for the Memory tab: the words before and after it on the same line, at most 160 characters each. */
function citeOf(texts, quote, opts) {
  const hit = locateInCard(texts, quote, opts);
  if (!hit) return null;
  const text = texts.find(([f]) => f === hit.field)[1];
  const lineStart = text.lastIndexOf("\n", hit.start - 1) + 1;
  const nl = text.indexOf("\n", hit.end);
  const lineEnd = nl < 0 ? text.length : nl;
  let before = text.slice(lineStart, hit.start);
  let after = text.slice(hit.end, lineEnd);
  if (before.length > 160) before = "…" + before.slice(-160);
  if (after.length > 160) after = after.slice(0, 160) + "…";
  return { field: hit.field, before, quote: hit.quote, after, tokens: approxTokens(hit.quote) };
}
/** A card field shorter than this is not looked for outside system messages: a chat line could be it word for word. */
const CUT_FIELD_MIN = 80;
/**
 * Takes the replaced sentences out of the card's text in a prompt. In a system message that is anywhere in it. A preset may
 * send the card as a user or assistant message too: there only a whole card field is touched (`fields`), so the chat history
 * never loses a word. A line left with nothing but a list marker goes too. `cuts` are { quote, user, char, fields?, with? }: the card
 * may write {{user}} and {{char}} where the prompt has the names. `with` (a list line, `listCuts`) is what the quoted line becomes:
 * the same line without the replaced items, "" when none is left; or a sentence of the Summary, and `with` is the text that stands in
 * its place (`growthSwaps`). All of them are found in the text as it came, so what one puts in is never searched by another. `hits`
 * (a Set) gets the index of every cut that was found. Returns the same array when nothing matched.
 */
export function cutFromPrompt(messages, cuts, hits) {
  if (!cuts.length) return messages;
  const needles = [];
  const fields = new Set();
  for (const [n, c] of cuts.entries()) {
    const seen = new Set();
    for (const fill of [(t) => t, (t) => expandNames(t, c.user, c.char)]) {
      const q = fill(c.quote);
      if (seen.has(q)) continue;
      seen.add(q);
      if (typeof c.with === "string") {
        // the whole line and no longer one that only starts the same; its label makes even a short one safe to look for
        needles.push([new RegExp("(?<![\\p{L}\\p{N}])" + textPattern(q) + "(?![\\p{L}\\p{N}]|, )", "giu"), fill(c.with), n]);
        continue;
      }
      const re = quoteRegex(q, "giu");
      if (re) needles.push([re, "", n]);
    }
    for (const f of c.fields || []) {
      for (const t of [f, expandNames(f, c.user, c.char)]) if (str(t).trim().length >= CUT_FIELD_MIN) fields.add(str(t).trim());
    }
  }
  const GONE = "\u0000";
  const without = (source) => {
    const found = [];
    for (const [re, left, n] of needles) for (const m of source.matchAll(re)) found.push({ start: m.index, end: m.index + m[0].length, left, n });
    if (!found.length) return source;
    found.sort((a, b) => a.start - b.start || b.end - a.end);
    // places that overlap become one: the wider cut takes the narrower with it, two texts for one place follow each other
    const places = [];
    for (const f of found) {
      if (hits) hits.add(f.n);
      const last = places[places.length - 1];
      if (!last || f.start >= last.end) { places.push({ ...f }); continue; }
      if (!(last.left === "" && f.end <= last.end) && f.left && !last.left.includes(f.left)) last.left = last.left ? last.left + " " + f.left : f.left;
      last.end = Math.max(last.end, f.end);
    }
    let text = "";
    let at = 0;
    for (const p of places) { text += source.slice(at, p.start) + (p.left || GONE); at = p.end; }
    text += source.slice(at);
    // only the lines something left from are tidied: the rest of the message stays as it was
    return text
      .split("\n")
      .map((line) => {
        if (!line.includes(GONE)) return line;
        const left = line.replace(new RegExp("[ \\t]*" + GONE + "[ \\t]*", "g"), " ").replace(/^ (?=\S)/, "").trimEnd();
        return /^\s*(?:[-*•]|\d{1,3}[.)])?\s*$/.test(left) ? null : left;
      })
      .filter((line) => line !== null)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
  };
  let changed = false;
  const out = messages.map((m) => {
    if (!m || typeof m.content !== "string") return m;
    let text = m.content;
    if (m.role === "system") text = without(text);
    else for (const f of fields) if (text.includes(f)) text = text.split(f).join(without(f));
    if (text === m.content) return m;
    changed = true;
    return { ...m, content: text };
  });
  return changed ? out : messages;
}
/**
 * The Profile's sections that a story can change, in the order its text is compiled, and `other` for what fits none. Identity
 * (the name, age, birthday) and appearance are left out on purpose: they hardly ever change, and the rare scar or new haircut
 * is an "other" block.
 */
const GROWTH_SECTIONS = ["background", "relationships", "personality", "cognition", "behaviors", "goals", "trauma", "closeness", "sexuality", "other"];
const GROWTH_LABEL = { background: "Background", relationships: "Relationships", personality: "Personality", cognition: "Cognition", behaviors: "Behaviors", goals: "Goals", trauma: "Trauma", closeness: "Closeness", sexuality: "Sexuality", other: "Other" };
const growthPath = (cardId) => "characters/" + cardId + "/growth.json";

function cleanGrowthEntry(x) {
  if (!isObj(x) || !/^g[0-9]{1,6}$/.test(str(x.id))) return null;
  // a v1 entry (was / now) becomes one block
  const text = str(x.text) || (str(x.now) ? (str(x.was) ? "Was: " + str(x.was) + " Now: " + str(x.now) : str(x.now)) : "");
  if (!text) return null;
  const e = {
    id: str(x.id), section: GROWTH_SECTIONS.includes(str(x.section)) ? str(x.section) : "other", kind: str(x.kind) === "added" ? "added" : str(x.kind) === "except" && str(x.toward) ? "except" : "changed",
    text: clip(text, GROWTH.text), on: x.on !== false, state: x.state === "accepted" ? "accepted" : "proposed", origin: x.origin === "user" ? "user" : "agent", at: Number.isFinite(x.at) ? x.at : 0,
  };
  if (str(x.title)) e.title = clip(str(x.title), GROWTH.title);
  if (str(x.basis)) e.basis = clip(str(x.basis), GROWTH.basis);
  // the card's own sentences a "changed" block replaces (found word for word); `cut: false` keeps them in the prompt
  if (e.kind === "changed" && str(x.quote) && str(x.quote).length <= GROWTH.quote) {
    e.quote = str(x.quote);
    // the quote is items of a list line of the Profile, not a sentence: the line's label
    if (Object.hasOwn(LIST_LINES, str(x.list))) e.list = str(x.list);
    if (x.cut === false) e.cut = false;
    // what it quoted before the card's text changed: the card may say it again (lists and Summary switched back)
    const former = arr(x.former).filter((f) => isObj(f) && str(f.quote) && str(f.quote).length <= GROWTH.quote).slice(0, GROWTH.former)
      .map((f) => ({ quote: str(f.quote), ...(Object.hasOwn(LIST_LINES, str(f.list)) ? { list: str(f.list) } : {}) }));
    if (former.length) e.former = former;
  }
  // whom an exception is about: with everyone else the card stays true
  if (e.kind === "except") e.toward = clip(str(x.toward), GROWTH.toward);
  // which character of a card that voices several this block is about (#450); none = the card as a whole
  if (str(x.of)) e.of = clip(str(x.of), 60);
  if (Array.isArray(x.prev)) { const p = x.prev.map(str).filter(Boolean).slice(0, GROWTH.prev).map((s) => clip(s, GROWTH.text)); if (p.length) e.prev = p; }
  if (/^g[0-9]{1,6}$/.test(str(x.revises))) e.revises = str(x.revises);
  // it says anew what a block that also acts elsewhere says: where this one acts, that one is not sent
  if (/^g[0-9]{1,6}$/.test(str(x.over)) && str(x.over) !== e.id) e.over = str(x.over);
  // the user said a proposal goes beside the others: nothing is looked for that it could replace
  if (e.state === "proposed" && x.beside === true) e.beside = true;
  if (/^[A-Za-z0-9_-]{1,64}$/.test(str(x.agent))) e.agent = str(x.agent);
  if (str(x.runKey)) e.runKey = clip(str(x.runKey), 200);
  if (isObj(x.from)) e.from = { chatId: str(x.from.chatId).slice(0, 120), title: str(x.from.title).slice(0, 120), at: Number.isFinite(x.from.at) ? x.from.at : 0 };
  // where it acts (#450): a block with no chat it came from cannot be bound to a story
  if (x.scope === "story" && e.from && AG_CHAT.test(e.from.chatId)) e.scope = "story";
  const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map(str).filter((c) => AG_CHAT.test(c)))].slice(-GROWTH.chats);
  if (ids(x.chats).length) e.chats = ids(x.chats);
  if (ids(x.skip).length) e.skip = ids(x.skip);
  return e;
}

const arr = (v) => (Array.isArray(v) ? v : []);
/** The chats' backstory links (litopys/links.json, { child: { from: earlier chat } }), read-only here: Litopys owns the file. */
function readLinks(fsx) {
  const f = readJsonAt(fsx, "litopys/links.json", null);
  return isObj(f) && isObj(f.links) ? f.links : {};
}
/** The chats a chat continues, nearest first. */
function chatAncestors(links, chatId) {
  const out = [];
  const seen = new Set([chatId]);
  for (let cur = isObj(links[chatId]) ? str(links[chatId].from) : ""; cur && !seen.has(cur) && out.length < 64; cur = isObj(links[cur]) ? str(links[cur].from) : "") {
    seen.add(cur);
    out.push(cur);
  }
  return out;
}
/**
 * Why a block acts, or not, in a chat: "skipped" (the user switched it off here), "card" (it acts in every chat of the card), "source"
 * (the chat it came from), "continues" (a chat that continues that one), "chosen" (the user added this chat), "none" (a story block
 * that has nothing to do with this chat). No chat id = no chat to ask about: "card".
 */
function growthReach(e, chatId, links) {
  if (!chatId) return "card";
  if (arr(e.skip).includes(chatId)) return "skipped";
  if (e.scope !== "story" || !e.from || !e.from.chatId) return "card";
  if (e.from.chatId === chatId) return "source";
  if (chatAncestors(links, chatId).includes(e.from.chatId)) return "continues";
  if (arr(e.chats).includes(chatId)) return "chosen";
  return "none";
}
const growthActs = (reach) => reach !== "skipped" && reach !== "none";
/** The file as one chat sees it: only the blocks that act there. */
function growthForChat(g, chatId, links) {
  if (!chatId) return g;
  return { ...g, entries: g.entries.filter((e) => growthActs(growthReach(e, chatId, links))) };
}
/** The chats that continue the chat a story block came from (none for a card-wide block). */
function growthContinues(e, links) {
  if (e.scope !== "story" || !e.from) return [];
  return Object.keys(links).filter((c) => c !== e.from.chatId && chatAncestors(links, c).includes(e.from.chatId)).slice(0, 100);
}

/**
 * A proposal the user dismissed, kept so the next run is told and does not offer it again: the text, its section and character,
 * and the story it was proposed in (it holds there and in the chats that continue it, like a story block). The newest 20.
 */
function cleanDeclined(x) {
  if (!isObj(x)) return null;
  const text = clip(str(x.text).replace(/\s+/g, " ").trim(), GROWTH.text);
  if (!text) return null;
  const out = { text, section: GROWTH_SECTIONS.includes(str(x.section)) ? str(x.section) : "other", at: Number.isFinite(Number(x.at)) ? Number(x.at) : 0 };
  if (str(x.of)) out.of = clip(str(x.of), 80);
  if (x.scope === "story" && isObj(x.from) && AG_CHAT.test(str(x.from.chatId))) { out.scope = "story"; out.from = { chatId: str(x.from.chatId) }; }
  return out;
}
const sameGrowthText = (a, b) => str(a).replace(/\s+/g, " ").trim().toLowerCase() === str(b).replace(/\s+/g, " ").trim().toLowerCase();
/** The declined proposals that hold in this chat (all of them when no chat is given). */
const declinedHere = (g, chatId, links) => g.declined.filter((d) => growthActs(growthReach(d, chatId, links)));

function readGrowth(fsx, cardId) {
  const raw = AG_CHAT.test(cardId) ? readJsonAt(fsx, growthPath(cardId), null) : null;
  const o = isObj(raw) ? raw : {};
  const entries = (Array.isArray(o.entries) ? o.entries : []).map(cleanGrowthEntry).filter(Boolean).slice(0, GROWTH.entries);
  const inj = isObj(o.inject) ? o.inject : {};
  const room = Number.isInteger(inj.maxTokens) ? Math.max(GROWTH.roomMin, Math.min(GROWTH.roomMax, inj.maxTokens)) : GROWTH.room;
  const next = Math.max(Number.isInteger(o.next) ? o.next : 1, 1 + Math.max(0, ...entries.map((e) => Number(e.id.slice(1)))));
  // v3 (#540): a block an agent wrote before stories existed (#450) has no scope and so acted in every chat of the card. It is
  // bound to the chat it came from, when that chat still exists (a block from a deleted chat stays card-wide rather than act
  // nowhere). Only a file older than v3: choosing "every chat" later removes `scope`, and that choice must stay.
  if (!(Number.isInteger(o.v) && o.v >= 3)) {
    const alive = new Map();
    const exists = (id) => {
      if (!alive.has(id)) alive.set(id, isObj(readJsonAt(fsx, "chats/" + id + ".meta.json", null)));
      return alive.get(id);
    };
    for (const e of entries) if (e.origin === "agent" && !e.scope && e.from && AG_CHAT.test(e.from.chatId) && exists(e.from.chatId)) e.scope = "story";
  }
  const declined = (Array.isArray(o.declined) ? o.declined : []).map(cleanDeclined).filter(Boolean).slice(-GROWTH.declined);
  return { v: 3, next, entries, declined, inject: { enabled: inj.enabled !== false, maxTokens: room, remind: inj.remind === true } };
}

const cardExists = (fsx, cardId) => AG_CHAT.test(cardId) && isObj(readJsonAt(fsx, "characters/" + cardId + "/card.json", null));
const writeGrowth = (fsx, cardId, g) => writeJsonAt(fsx, growthPath(cardId), g);

/** The card of a chat that has exactly one (a solo chat); "" for a group or a chat with none. */
function soloCardOf(meta) {
  const m = isObj(meta) ? meta : {};
  if (m.groupId) return "";
  const ids = new Set([str(m.characterId), ...(Array.isArray(m.characterIds) ? m.characterIds : []).map(str)].filter(Boolean));
  return ids.size === 1 && AG_CHAT.test([...ids][0]) ? [...ids][0] : "";
}

/**
 * The characters one card voices (#450): the souls of a card that has several (`extensions.molfar_soul.characters`, keyed by the
 * name the story uses, with `aliases`), or one soul on a narrator card. null for a card that is one character: its portrait
 * needs no name. Up to 64 names.
 */
function castOf(fsx, cardId) {
  const cd = readJsonAt(fsx, "characters/" + cardId + "/card.json", null);
  if (!isObj(cd)) return null;
  const ext = isObj(cd.extensions) ? cd.extensions : isObj(cd.data) && isObj(cd.data.extensions) ? cd.data.extensions : {};
  const souls = isObj(ext.molfar_soul) && isObj(ext.molfar_soul.characters) ? ext.molfar_soul.characters : {};
  const names = Object.keys(souls).filter((n) => n.trim()).slice(0, 64);
  if (names.length < 2 && !(names.length === 1 && str(ext.molfar_card_type) === "narrator")) return null;
  return names.map((name) => {
    const s = souls[name];
    return { name, aliases: isObj(s) && Array.isArray(s.aliases) ? s.aliases.map(str).filter(Boolean).slice(0, 16) : [] };
  });
}

/** The name of the cast member `who` points to (its name or an alias, case does not matter), "" when none. */
function castPick(cast, who) {
  const w = str(who).trim().toLowerCase();
  if (!w) return "";
  const hit = cast.find((c) => c.name.toLowerCase() === w || c.aliases.some((a) => a.toLowerCase() === w));
  return hit ? hit.name : "";
}

/** The one cast member a text names (a name or an alias as a whole word); "" when it names none or several. */
function castInText(cast, text) {
  const hits = cast.filter((c) => [c.name, ...c.aliases].some((n) => {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(?<![\\p{L}\\p{N}])" + esc + "(?![\\p{L}\\p{N}])", "iu").test(text);
  }));
  return hits.length === 1 ? hits[0].name : "";
}

/** The heading and body of one block as the prompt carries it. */
const growthHeading = (e) => (e.kind === "added" ? (e.title || GROWTH_LABEL[e.section] + " (new)") : e.kind === "except" ? GROWTH_LABEL[e.section] + " (only with " + e.toward + ")" : GROWTH_LABEL[e.section] + " (now)");

/** What one block takes of the room: its text, its heading and the framing (a name above it on a card that voices several). */
const growthCost = (e, named) => approxTokens(e.text) + approxTokens(growthHeading(e)) + 4 + (named ? 3 : 0);

/**
 * What goes into a reply: the accepted blocks that are on. The newest are taken first until the user's room is spent (a block
 * that does not fit is skipped, a smaller older one may still go in), then they are written in the Profile's section order, the
 * "changed" blocks of a section under one heading, each exception and each "added" block under its own. `omitted` counts those left out.
 * `placed` (ids): blocks that stand in the card's own text already (`growthSwaps`), so they are neither written here nor take room.
 */
function growthLayout(g, name, room, placed) {
  const cap = Number.isInteger(room) ? Math.max(0, room) : g.inject.maxTokens;
  const live = g.entries.filter((e) => e.state === "accepted" && e.on && !(placed && placed.has(e.id)));
  if (!live.length) return null;
  // a card that voices several characters keeps a portrait of each (#450): blocks carry `of`, and are written under that name
  const named = live.some((e) => e.of);
  const head = (named
    ? "How the characters of " + (name || "this card") + " have changed and what has come out over the story so far. Where this differs from a character's description above, this is more recent and wins."
    : "How " + (name || "the character") + " has changed and what has come out over the story so far. Where this differs from the character description and personality above, this is more recent and wins.")
    + (live.some((e) => e.kind === "except") ? " A part headed \"only with\" someone holds with that person alone; with everyone else the character stays as described above." : "");
  let used = approxTokens(head) + 4;
  const keep = [];
  // reversed first: of two blocks written in the same millisecond the later one is the newer
  const order = [...live].reverse().sort((a, b) => b.at - a.at);
  for (const e of order) {
    const t = growthCost(e, named);
    if (used + t > cap) continue;
    used += t;
    keep.push(e);
  }
  // oldest first from here on, as the blocks are written out
  keep.reverse();
  if (!keep.length) return { text: "", tokens: 0, count: 0, omitted: live.length, kept: [] };
  const sectionBlocks = (list) => {
    const blocks = [];
    for (const s of GROWTH_SECTIONS) {
      const inSection = list.filter((e) => e.section === s).sort((a, b) => a.at - b.at);
      const changed = inSection.filter((e) => e.kind === "changed");
      if (changed.length) blocks.push("## " + GROWTH_LABEL[s] + " (now)\n" + changed.map((e) => e.text).join("\n\n"));
      for (const e of [...inSection.filter((x) => x.kind === "except"), ...inSection.filter((x) => x.kind === "added")]) blocks.push("## " + growthHeading(e) + "\n" + e.text);
    }
    return blocks;
  };
  let blocks;
  if (!named) blocks = sectionBlocks(keep);
  else {
    // the card's own blocks (written before names existed) first, then one heading per character in the order they first came
    const who = [...new Set([...keep].sort((a, b) => a.at - b.at).map((e) => e.of || ""))].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0));
    blocks = who.map((w) => "# " + (w || name || "The card itself") + "\n\n" + sectionBlocks(keep.filter((e) => (e.of || "") === w)).join("\n\n"));
  }
  const text = head + "\n\n" + blocks.join("\n\n");
  return { text, tokens: approxTokens(text), count: keep.length, omitted: live.length - keep.length, kept: keep };
}

/** A block as it reads now: when the card no longer says its quote but says one it had before, that one is the quote. */
function quotedNow(e, card) {
  if (e.kind !== "changed" || !e.quote || !e.former) return e;
  const says = (q) => !!locateInCard(card.texts, q.quote, { list: q.list, lists: card.lists, of: e.of });
  if (says(e)) return e;
  const old = e.former.find(says);
  if (!old) return e;
  const { list: _list, ...rest } = e;
  return { ...rest, quote: old.quote, ...(old.list ? { list: old.list } : {}) };
}
/** The blocks of a view that speak: accepted, on, and not said anew by another one that does (`over`). */
function growthLive(entries) {
  const live = entries.filter((e) => e.state === "accepted" && e.on);
  const anew = new Set(live.map((e) => e.over).filter(Boolean));
  return anew.size ? live.filter((e) => !anew.has(e.id)) : live;
}
/**
 * The blocks that stand in the Summary itself (#678): each one quotes a sentence of the Summary the card sends, so the story's copy of the
 * prose says the block's text where the sentence was. Rows { start, end } in the personality, `ids`, and a cut for `cutFromPrompt` with
 * `with`. Blocks on one sentence share a row, the older text first.
 */
function growthSwaps(entries, card, user, char) {
  if (!card.spans.length) return [];
  const text = card.texts.find(([f]) => f === "personality")[1];
  const rows = [];
  for (const e of growthLive(entries).sort((a, b) => a.at - b.at)) {
    if (e.kind !== "changed" || !e.quote || e.list || e.cut === false) continue;
    const hit = locateInCard(card.texts, e.quote, { lists: card.lists, of: e.of });
    if (!hit || hit.list || hit.field !== "personality" || !card.spans.some((s) => hit.start >= s.start && hit.end <= s.end)) continue;
    const row = { start: hit.start, end: hit.end, ids: [e.id], says: [e.text] };
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r.start >= row.end || r.end <= row.start) continue;
      row.start = Math.min(row.start, r.start);
      row.end = Math.max(row.end, r.end);
      row.ids.unshift(...r.ids);
      row.says.unshift(...r.says);
      rows.splice(i, 1);
    }
    rows.push(row);
  }
  const swaps = rows.sort((a, b) => a.start - b.start).map((r) => ({ start: r.start, end: r.end, ids: r.ids, quote: text.slice(r.start, r.end), with: expandNames(r.says.join(" "), user, char), user, char, fields: [text] }));
  // a sentence the card says twice (of two characters, say) is looked for with its whole line, so only the right one changes
  for (const s of swaps) {
    if (text.split(s.quote).length < 3) continue;
    const from = text.lastIndexOf("\n", s.start - 1) + 1;
    const nl = text.indexOf("\n", s.end);
    const to = nl < 0 ? text.length : nl;
    let line = "";
    let at = from;
    for (const x of swaps) if (x.start >= from && x.end <= to) { line += text.slice(at, x.start) + x.with; at = x.end; }
    s.line = { quote: text.slice(from, to), with: line + text.slice(at, to) };
  }
  return swaps;
}
/** The rows as cuts for `cutFromPrompt`. */
const swapCuts = (swaps) => swaps.map((s) => ({ ...s, ...(s.line || {}) }));
/** What the rows add to the card's own text, in tokens (never less than nothing: a shorter sentence is no room to give away). */
const swapsGrow = (swaps) => swaps.reduce((n, s) => n + Math.max(0, approxTokens(s.with) - approxTokens(s.quote)), 0);
/**
 * One card's portrait in one prompt: what stands in the Summary (`swaps`), the separate part for the rest (`lay`), and every cut. With
 * `messages` (the real request) a sentence the request does not have, because a preset or a card variant sends other words, puts its
 * block back into the separate part, so no change is lost without a sign.
 */
function growthMember(g, name, card, room, user, messages) {
  const entries = growthLive(g.entries).map((e) => quotedNow(e, card));
  const seen = { ...g, entries };
  let swaps = growthSwaps(entries, card, user, name);
  if (swaps.length && Array.isArray(messages)) {
    const hits = new Set();
    cutFromPrompt(messages, swapCuts(swaps), hits);
    swaps = swaps.filter((_s, i) => hits.has(i));
  }
  const placed = new Set(swaps.flatMap((s) => s.ids));
  const lay = growthLayout(seen, name, room, placed);
  return { lay, swaps, placed, cuts: [...swapCuts(swaps), ...growthCuts(lay ? lay.kept : [], user, name, card)] };
}
/** The most one card's portrait can add to a prompt: its blocks in the Summary, or all of them in the separate part when the prompt has other words. */
function growthWorst(one, g, name, room) {
  const all = one.swaps.length ? growthLayout({ ...g, entries: growthLive(g.entries) }, name, room) : null;
  return Math.max((one.lay ? one.lay.tokens : 0) + swapsGrow(one.swaps), all ? all.tokens : 0);
}
/** The card as one story has it: the Summary with that story's sentences in place. The same object when nothing there changed. */
function cardInStory(fsx, cardId, chatId, user) {
  const cd = readJsonAt(fsx, "characters/" + cardId + "/card.json", null);
  if (!isObj(cd) || !AG_CHAT.test(str(chatId))) return cd;
  const card = cardSource(cd);
  if (!card.spans.length) return cd;
  const g = growthForChat(readGrowth(fsx, cardId), str(chatId), readLinks(fsx));
  if (!g.inject.enabled) return cd;
  const swaps = growthSwaps(growthLive(g.entries).map((e) => quotedNow(e, card)), card, user, str(cd.name));
  if (!swaps.length) return cd;
  const text = card.texts.find(([f]) => f === "personality")[1];
  let out = "";
  let at = 0;
  for (const s of swaps) { out += text.slice(at, s.start) + s.with; at = s.end; }
  return { ...cd, personality: out + text.slice(at) };
}

/** The card sentences the blocks that went into the part replace: only a block that is sent may take its sentence out. */
function growthCuts(kept, user, char, card) {
  const live = kept.filter((e) => e.kind === "changed" && e.quote && e.cut !== false);
  const texts = card.texts.map(([, t]) => t);
  return [
    ...live.filter((e) => !e.list).map((e) => ({ quote: e.quote, user, char, fields: texts.filter((t) => locateInCard([["", t]], e.quote)) })),
    ...listCuts(live.filter((e) => e.list), user, char, card),
  ];
}
/** The replaced items of the Profile's list lines, one cut a line: the line as the card has it, and the line without those items. */
function listCuts(entries, user, char, card) {
  const rows = new Map();
  for (const e of entries) {
    const hit = locateInCard(card.texts, e.quote, { list: e.list, lists: card.lists, of: e.of });
    if (!hit || !hit.items) continue;
    const key = hit.field + ":" + hit.line[0];
    if (!rows.has(key)) rows.set(key, { hit, gone: new Set() });
    for (let i = hit.items[0]; i <= hit.items[1]; i++) rows.get(key).gone.add(i);
  }
  return [...rows.values()].map(({ hit, gone }) => {
    const text = card.texts.find(([f]) => f === hit.field)[1];
    const left = listLineAt(text, hit.line[0], card.lists).items.filter((_x, i) => !gone.has(i)).map(([a, z]) => text.slice(a, z));
    return { quote: text.slice(hit.line[0], hit.line[1]), with: left.length ? hit.list + ": " + left.join(", ") : "", user, char, fields: [text] };
  });
}

/**
 * The stronger override (opt-in, #396): models weigh text near the newest message more than text at the top, so the two newest
 * live blocks are said again at the end of the prompt, in the user's last message, in a few words of framing. Null when off or
 * nothing is live. It rides on top of the main part (the room is the main part's; this adds at most two clipped blocks).
 */
const GROWTH_REMIND = { blocks: 2, chars: 500 };
function growthRemind(g, name) {
  if (!g.inject.remind) return null;
  const live = [...growthLive(g.entries)].reverse().sort((a, b) => b.at - a.at).slice(0, GROWTH_REMIND.blocks).reverse();
  if (!live.length) return null;
  const who = name || "the character";
  const text = "(Reminder: this is how " + who + " is now, and it wins over the card.)\n" + live.map((e) => "- " + (e.of ? e.of + ", " : "") + growthHeading(e) + ": " + clip(e.text.replace(/\s+/g, " "), GROWTH_REMIND.chars)).join("\n");
  return { text, tokens: approxTokens(text) + 4 };
}

/** The name on a card file ("" when unreadable). */
const cardNameOf = (fsx, cardId) => {
  const cd = readJsonAt(fsx, "characters/" + cardId + "/card.json", null);
  return isObj(cd) ? str(cd.name) || (isObj(cd.data) ? str(cd.data.name) : "") : "";
};

/**
 * The group a chat belongs to: its member cards that still exist and how its members answer (the chat's own Turns setting wins
 * over the group's; "swap" when neither says). null for a chat that is not a group chat.
 */
function groupInfo(fsx, meta) {
  if (!isObj(meta) || !AG_CHAT.test(str(meta.groupId))) return null;
  const g = readJsonAt(fsx, "groups/" + meta.groupId + ".json", null);
  if (!isObj(g)) return null;
  const modes = ["swap", "append", "narrator"];
  const t = isObj(meta.turns) ? meta.turns : {};
  const mode = modes.includes(t.generationMode) ? t.generationMode : modes.includes(g.generationMode) ? g.generationMode : "swap";
  const memberIds = (Array.isArray(g.memberIds) ? g.memberIds : []).map(str).filter((x) => cardExists(fsx, x));
  return { id: meta.groupId, mode, memberIds };
}

/** Whose portrait a reply to this chat carries, by how the chat answers: one card for a solo chat, the speaker for "swap", every member for "append" and "narrator". */
function growthMembers(fsx, meta, speakerId, worst) {
  const solo = soloCardOf(meta);
  if (solo) return [solo];
  const gi = groupInfo(fsx, meta);
  if (!gi) return [];
  if (gi.mode !== "swap") return gi.memberIds;
  if (gi.memberIds.includes(speakerId)) return [speakerId];
  // no speaker known (the history budget asks before one is chosen): the biggest single portrait is what may be needed
  return speakerId || !worst ? [] : gi.memberIds;
}

/**
 * The part a chat gets (null when there is nothing to say, or the chat's Prompt board switch or the master switch is off).
 * A group whose members all speak in one prompt ("append", "narrator") shares ONE room: the biggest room among the members
 * that have something to say, shared out member by member (what a member leaves over goes to the next); the newest blocks of
 * each member go first. `worst` (the history budget) counts the biggest single member's part for "swap" when no speaker is known.
 * `messages` is the request the part goes into: blocks that stand in its Summary are `cuts` with a text, not part of `text`, which may
 * then be "". `tokens` is the text's, `worst` the most the whole portrait can add (`growthWorst`).
 */
function growthPart(fsx, meta, opts) {
  const off = isObj(meta.promptBoard) && Array.isArray(meta.promptBoard.off) ? meta.promptBoard.off : [];
  if (off.includes("plugin:cardgrowth")) return null;
  const o = opts || {};
  const ids = growthMembers(fsx, meta, str(o.speakerId), o.worst === true);
  // only the blocks that act in THIS chat (#450)
  const chatId = str(o.chatId) || str(meta.id);
  const links = chatId ? readLinks(fsx) : {};
  const members = ids.map((id) => ({ id, g: growthForChat(readGrowth(fsx, id), chatId, links), name: cardNameOf(fsx, id) })).filter((m) => m.g.inject.enabled && m.g.entries.some((e) => e.state === "accepted" && e.on));
  if (!members.length) return null;
  const user = helperNames(fsx, meta).user;
  const parts = [];
  if (ids.length > 1 && !soloCardOf(meta) && groupInfo(fsx, meta).mode === "swap") {
    // worst case for "swap" with no speaker: each member alone, the biggest wins
    for (const m of members) {
      const one = growthMember(m.g, m.name, cardSourceOf(fsx, m.id), undefined, user, o.messages);
      if ((one.lay && one.lay.count) || one.swaps.length) parts.push({ m, one, worst: growthWorst(one, m.g, m.name) });
    }
    parts.sort((x, y) => y.worst - x.worst);
    const top = parts[0];
    if (!top) return null;
    const lay = top.one.lay || { text: "", tokens: 0, count: 0, omitted: 0 };
    return { cardId: top.m.id, text: lay.text, tokens: lay.tokens, worst: top.worst, count: lay.count + top.one.placed.size, omitted: lay.omitted, remind: growthRemindFor([top.m]), cuts: top.one.cuts };
  }
  let remaining = Math.max(...members.map((m) => m.g.inject.maxTokens));
  let left = members.length;
  let count = 0, omitted = 0, worst = 0;
  const texts = [];
  const cuts = [];
  for (const m of members) {
    const room = members.length === 1 ? m.g.inject.maxTokens : Math.floor(remaining / left);
    const one = growthMember(m.g, m.name, cardSourceOf(fsx, m.id), room, user, o.messages);
    const lay = one.lay;
    left--;
    worst += growthWorst(one, m.g, m.name, room);
    cuts.push(...one.cuts);
    count += one.placed.size;
    if (!lay) continue;
    omitted += lay.omitted;
    if (!lay.count) continue;
    texts.push(lay.text);
    count += lay.count;
    remaining -= lay.tokens;
  }
  if (!count) return null;
  const text = texts.join("\n\n");
  return { cardId: members.length === 1 ? members[0].id : "", text, tokens: approxTokens(text), worst, count, omitted, remind: growthRemindFor(members), cuts };
}

/** The reminder of the members that switched it on: their two newest live blocks together, each under its member's name in a group. */
function growthRemindFor(members) {
  const on = members.filter((m) => m.g.inject.remind);
  if (!on.length) return null;
  if (members.length === 1) return growthRemind(on[0].g, on[0].name);
  const all = on.flatMap((m) => growthLive(m.g.entries).map((e) => ({ e, name: m.name })));
  const live = [...all].reverse().sort((x, y) => y.e.at - x.e.at).slice(0, GROWTH_REMIND.blocks).reverse();
  if (!live.length) return null;
  const text = "(Reminder: this is how they are now, and it wins over the cards.)\n" + live.map((x) => "- " + (x.e.of || x.name || "A member") + ", " + growthHeading(x.e) + ": " + clip(x.e.text.replace(/\s+/g, " "), GROWTH_REMIND.chars)).join("\n");
  return { text, tokens: approxTokens(text) + 4 };
}

/** True when a block's sentence stands in a Summary the card sends. */
function inSummary(e, card) {
  if (!card.spans.length) return false;
  const hit = locateInCard(card.texts, e.quote, { lists: card.lists, of: e.of });
  return !!hit && !hit.list && hit.field === "personality" && card.spans.some((s) => hit.start >= s.start && hit.end <= s.end);
}
/** The Summary as the story has it, for the Memory tab: one row a character with a changed sentence, its text in pieces (`was` = what a piece replaced). */
function summaryView(card, swaps, user, char) {
  const say = (t) => expandNames(t, user, char);
  const text = card.texts.find(([f]) => f === "personality")[1];
  const people = [];
  for (const span of card.spans) {
    const mine = swaps.filter((s) => s.start >= span.start && s.end <= span.end);
    if (!mine.length) continue;
    const pieces = [];
    let at = span.start;
    for (const s of mine) {
      if (s.start > at) pieces.push({ text: say(text.slice(at, s.start)) });
      pieces.push({ text: s.with, was: say(s.quote), ids: s.ids });
      at = s.end;
    }
    if (at < span.end) pieces.push({ text: say(text.slice(at, span.end)) });
    // on a card with several characters the compiled text puts each one's name above ("### Mira")
    const heads = [...text.slice(0, span.start).matchAll(/^###[ \t]+(.+)$/gm)];
    people.push({ name: heads.length ? heads[heads.length - 1][1].trim() : "", pieces });
  }
  return { people, count: swaps.length, tokens: swaps.reduce((n, s) => n + approxTokens(s.with) - approxTokens(s.quote), 0) };
}

/**
 * What a waiting proposal takes the place of when it is accepted now: { target } = its text goes into that block, { over } = a block
 * that acts in other chats too keeps its text there and is not sent in this story, {} = it stands beside the others. The link made
 * when the proposal was written comes first; without one, the block that by now stands for the same sentence of the card, so several
 * proposals that waited together end up as one block. Two blocks of one run on one sentence were written to stand together.
 * "Something new" quotes nothing, so it is never paired here.
 */
function growthTarget(g, e, links) {
  if (e.state !== "proposed" || e.beside) return {};
  const sameRun = (x) => !!e.runKey && x.runKey === e.runKey;
  let linked = g.entries.find((x) => x.id === (e.revises || e.over));
  // it follows a proposal that still waits: what that one replaces is what this one replaces
  for (let i = 0; i < 20 && linked && linked.state === "proposed"; i++) { const next = linked.beside ? "" : linked.revises; linked = next ? g.entries.find((x) => x.id === next) : null; }
  if (linked) return sameRun(linked) ? {} : e.revises ? { target: linked } : { over: linked };
  if (e.kind !== "changed" || !e.quote) return {};
  const chat = e.from ? str(e.from.chatId) : "";
  const same = [...g.entries].reverse().sort((a, b) => b.at - a.at).filter((x) => x.state === "accepted" && x.on && x.kind === "changed" && x.quote === e.quote && (x.list || "") === (e.list || "") && (x.of || "") === (e.of || "")
    && !sameRun(x) && (e.scope !== "story" || growthActs(growthReach(x, chat, links))));
  const alike = same.find((x) => (x.scope || "") === (e.scope || ""));
  return alike ? { target: alike } : e.scope === "story" && same.length ? { over: same[0] } : {};
}
/** Whether the user may put a proposal in the place of an accepted block (`replaceable` in memory-growth-replace.tsx is its mirror). */
function growthReplaces(e, x, links) {
  if (x.state !== "accepted" || !x.on || (x.of || "") !== (e.of || "")) return false;
  // what holds with one person takes the place only of what holds with that person
  if (e.kind === "except" && !(x.kind === "except" && str(x.toward).toLowerCase() === str(e.toward).toLowerCase())) return false;
  if (e.scope !== "story") return x.scope !== "story";
  return growthActs(growthReach(x, e.from ? str(e.from.chatId) : "", links));
}
/** A waiting proposal with the link it would be accepted by, for the Memory tab. */
function growthLinked(g, e, links) {
  if (e.state !== "proposed") return e;
  const { revises: _r, over: _o, ...rest } = e;
  const { target, over } = growthTarget(g, e, links);
  return { ...rest, ...(target ? { revises: target.id } : {}), ...(over ? { over: over.id } : {}) };
}

/** The Growth routes' answer: the file as it is now and what the part would cost. */
function growthAnswer(fsx, cardId, chatId) {
  const g = readGrowth(fsx, cardId);
  const live = g.entries.filter((e) => e.state === "accepted" && e.on).length;
  const cd = readJsonAt(fsx, "characters/" + cardId + "/card.json", null);
  const chat = AG_CHAT.test(str(chatId)) ? str(chatId) : "";
  const links = readLinks(fsx);
  // with a chat: what THAT chat would be sent, and why each block does or does not act there (#450)
  const seen = growthForChat(g, chat, links);
  const card = cardSource(cd);
  const meta = chat ? readJsonAt(fsx, "chats/" + chat + ".meta.json", null) : null;
  const name = isObj(cd) ? str(cd.name) || (isObj(cd.data) ? str(cd.data.name) : "") : "";
  const user = meta ? helperNames(fsx, meta).user : "";
  const one = growthMember(seen, name, card, undefined, user);
  const lay = one.lay;
  const cast = castOf(fsx, cardId);
  const entries = g.entries.map((e) => growthLinked(g, e, links)).map((e) => (e.scope === "story" ? { ...e, continues: growthContinues(e, links) } : e));
  // what each block takes of the room (proposed ones too: what accepting would cost), and the accepted ones left out for room
  const named = g.entries.some((e) => e.of);
  const cost = Object.fromEntries(g.entries.map((e) => [e.id, growthCost(e, named)]));
  const sent = new Set([...(lay ? lay.kept.map((e) => e.id) : []), ...one.placed]);
  const speaks = new Set(growthLive(seen.entries).map((e) => e.id));
  const left = seen.entries.filter((e) => speaks.has(e.id) && !sent.has(e.id)).map((e) => e.id);
  // said anew by another block that acts here (`over`)
  const anew = seen.entries.filter((e) => e.state === "accepted" && e.on && !speaks.has(e.id)).map((e) => e.id);
  // the card around each quote; a block with a quote and no cite = the card no longer says it
  const cites = {};
  for (const raw of g.entries) {
    const e = quotedNow(raw, card);
    const c = e.quote ? citeOf(card.texts, e.quote, { lists: card.lists, list: e.list, of: e.of }) : null;
    // `summary`: the sentence is one of the Summary the card sends, so the block takes its place there
    if (c) cites[e.id] = { ...c, ...(!e.list && inSummary(e, card) ? { summary: true } : {}) };
  }
  const reach = chat ? Object.fromEntries(g.entries.map((e) => [e.id, growthReach(e, chat, links)])) : undefined;
  return { growth: { ...g, entries }, sections: GROWTH_SECTIONS, ...(cast ? { cast: cast.map((c) => c.name) } : {}), ...(reach ? { reach } : {}), cost, left, ...(anew.length ? { anew } : {}), cites, placed: [...one.placed], ...(card.spans.length ? { summary: summaryView(card, one.swaps, user, name) } : {}), tokens: { used: lay ? lay.tokens : 0, room: g.inject.maxTokens, sent: lay ? lay.count : 0, omitted: lay ? lay.omitted : 0, live }, text: lay ? lay.text : "" };
}

/**
 * What is already written about how the card's character changed, as one line a block (newest 20), for the Input source
 * `growth`. "(nothing yet)" when there is nothing, so a card that asks for it still runs the first time; undefined in a group chat.
 */
function growthText(fsx, meta, chatId) {
  const cardId = soloCardOf(meta);
  return cardId ? growthTextOf(fsx, cardId, chatId) : undefined;
}
/** With a chat: only the blocks that act in it (#540), so a story is never told what another story of the card changed. */
function growthTextOf(fsx, cardId, chatId) {
  const g = readGrowth(fsx, cardId);
  const seen = AG_CHAT.test(str(chatId)) ? growthForChat(g, str(chatId), readLinks(fsx)) : g;
  const card = cardSourceOf(fsx, cardId);
  // the helper reads the card with these in it already (`cardInStory`)
  const placed = new Set(AG_CHAT.test(str(chatId)) && g.inject.enabled ? growthSwaps(growthLive(seen.entries).map((e) => quotedNow(e, card)), card, "", "").flatMap((s) => s.ids) : []);
  const rows = seen.entries.slice(-20).map((e) => {
    const body = e.text.replace(/\s+/g, " ");
    return "- [" + (e.of ? e.of + ", " : "") + e.section + (e.kind === "added" ? ", new" : e.kind === "except" ? ", only with " + e.toward : "") + "] " + (e.title ? e.title + ": " : "") + clip(body, 400) + (e.state === "proposed" ? " (waiting for the user)" : placed.has(e.id) ? " (already in the card's text)" : "");
  });
  const prose = card.spans.length ? "The personality of this card is free prose. A block that replaces one of its sentences is put where that sentence stands, so its text has to read well there: it goes on from the sentence before, names or calls the character as that sentence did, says everything of the old sentence that is still true, and does not mention that something changed.\n" : "";
  const cast = castOf(fsx, cardId);
  // a card that voices several characters says so here, so an agent that reads this knows whom a block may be about (#450)
  const note = cast ? "This card voices several characters: " + cast.map((c) => c.name).join(", ") + ". A block is about exactly ONE of them (not the narrator itself): name it in `who`, spelled as written here. Blocks below with no name were written about the card as a whole.\n" : "";
  const no = declinedHere(g, AG_CHAT.test(str(chatId)) ? str(chatId) : "", readLinks(fsx)).slice(-GROWTH.declinedShown).map((d) => "- [" + (d.of ? d.of + ", " : "") + d.section + "] " + clip(d.text, 160));
  const declined = no.length ? "\nThe user DECLINED these proposals. Do not propose them again, nor anything that says the same:\n" + no.join("\n") : "";
  // the rule stands here and not in the prompts, so a "Character growth" agent installed long ago reads it too
  const again = rows.length ? "Check these blocks first, like the lines of the card. Has the story made one of them untrue (it says she lives alone, and now she lives with somebody)? Then write that block anew, whatever its section: kind \"changed\", basis is one sentence of the block copied word for word, text is the whole block as it is true now" + (placed.size ? " (for a block marked as already in the card's text: only that one sentence anew)" : "") + ". A block that is still true stays as it is: a new skill, trait or scar takes nothing away, so it goes beside it as \"added\", with no basis.\n" : "";
  return note + prose + again + (rows.length ? rows.join("\n") : "(nothing yet)") + declined;
}

/** A line without what the list of written blocks (`growthTextOf`) puts before a block: "- [section, new] ", and the block's title. */
function withoutRowHead(line, title) {
  const s = str(line).trim().replace(/^(?:-\s*)?\[[^\]\n]{1,120}\]\s*/, "");
  const head = str(title).trim() + ":";
  return head.length > 1 && s.toLowerCase().startsWith(head.toLowerCase()) ? s.slice(head.length).trim() : s;
}
/** Where a written block says what a model quoted from it: the model may copy its title too, and the dots of a block cut short. */
const locateInBlock = (x, basis, names) => locateInCard([["", x.text]], withoutRowHead(basis, x.title).replace(/\s*(?:…|\.\.\.)$/, ""), { names });

/**
 * The `growth.add` writes of one run become proposed blocks (a solo chat only: a group has no single card). A block about a
 * section that already has an accepted "changed" block is marked as its revision. A re-run of the same reply replaces the
 * agent's still-proposed blocks of it; a text the file already has is not added twice. Returns what was refused, with the
 * reason, for the run log.
 */
function applyGrowthWrites(fsx, view, agentId, writes, turnKey, perRun = GROWTH.perRun) {
  const refused = [];
  const adds = writes.filter((w) => w.op === "growth.add");
  if (!adds.length) return { applied: 0, refused };
  const solo = soloCardOf(view.meta);
  const gi = solo ? null : groupInfo(fsx, view.meta);
  if (!solo && !gi) { refused.push("growth: this chat has no card of its own and is not a group chat"); return { applied: 0, refused }; }
  if (solo && !cardExists(fsx, solo)) { refused.push("growth: the card is gone"); return { applied: 0, refused }; }
  // in a group each block says which member it is about (`who`, the member's name); every member has a file of their own
  const byName = gi ? new Map(gi.memberIds.map((id) => [cardNameOf(fsx, id).trim().toLowerCase(), id])) : null;
  const files = new Map();
  const castCache = new Map();
  const castFor = (id) => { if (!castCache.has(id)) castCache.set(id, castOf(fsx, id)); return castCache.get(id); };
  const open = (cardId) => {
    if (!files.has(cardId)) {
      const g = readGrowth(fsx, cardId);
      const before = g.entries.length;
      g.entries = g.entries.filter((e) => !(e.state === "proposed" && e.agent === agentId && e.runKey === turnKey));
      files.set(cardId, { g, dirty: g.entries.length !== before });
    }
    return files.get(cardId);
  };
  const now = Date.now();
  let applied = 0;
  for (const w of adds) {
    if (applied >= perRun) { refused.push("growth: at most " + perRun + " proposals a run"); break; }
    let text = clip(str(w.text), GROWTH.text);
    if (!text) continue;
    let cardId = solo;
    let of = "";
    if (str(w.card) && (str(w.card) === solo || (gi && gi.memberIds.includes(str(w.card))))) cardId = str(w.card);
    else if (gi) {
      cardId = byName.get(str(w.who).trim().toLowerCase()) || "";
      if (!cardId) {
        // a character a member's card voices (#450)
        for (const id of gi.memberIds) {
          const c = castFor(id);
          const hit = c ? castPick(c, w.who) : "";
          if (hit) { cardId = id; of = hit; break; }
        }
      }
      if (!cardId) { refused.push("growth: in a group chat say which member the block is about (who); " + (str(w.who) ? "\"" + clip(str(w.who), 40) + "\" is not one" : "none was given")); continue; }
    }
    // a card that voices several characters keeps a portrait of each: the block names one (who), or the text names exactly one
    const cast = castFor(cardId);
    if (cast && !of) {
      of = castPick(cast, w.who) || castInText(cast, text);
      if (!of) { refused.push("growth: this card voices several characters (" + cast.map((c) => c.name).join(", ") + "); say which one the block is about (who)"); continue; }
    }
    const f = open(cardId);
    const g = f.g;
    // "already there" means already in THIS story: the same text in another chat's block does not stop it (#540)
    if (g.entries.some((e) => e.text.toLowerCase() === text.toLowerCase() && growthActs(growthReach(e, str(view.chatId), readLinks(fsx))))) { refused.push("growth: already there"); continue; }
    if (declinedHere(g, str(view.chatId), readLinks(fsx)).some((d) => (d.of || "") === (of || "") && sameGrowthText(d.text, text))) { refused.push("growth: declined before"); continue; }
    if (g.entries.length >= GROWTH.entries) { refused.push("growth: the list is full (" + GROWTH.entries + ")"); break; }
    const section = GROWTH_SECTIONS.includes(str(w.section)) ? str(w.section) : "other";
    // what it replaces: kept as the card's own sentences when the card says it word for word, else as the model's few words.
    // A sentence of the card found word for word makes the block an update whatever kind the model named: only an update is cut
    // out of the prompt, and a model that calls the block new while quoting the card is wrong about the kind, not about the quote (#572)
    // An exception leaves the card's line in: it still holds with everyone else, so the line is only noted.
    const source = cardSourceOf(fsx, cardId);
    const { texts, lists } = source;
    const names = { user: helperNames(fsx, view.meta).user, char: cardNameOf(fsx, cardId) };
    const links = readLinks(fsx);
    let hit = str(w.basis) ? locateInCard(texts, w.basis, { names, lists, of }) : null;
    // The line may be an earlier block's text, not the card's: that block is the one to say anew. The card's own sentence wins, unless
    // this story has another text in its place.
    const acting = growthLive(g.entries.filter((x) => (x.of || "") === of && growthActs(growthReach(x, str(view.chatId), links)))).map((x) => quotedNow(x, source)).sort((a, b) => b.at - a.at);
    const replaced = (q) => acting.some((x) => x.kind === "changed" && x.quote && x.cut !== false && (x.quote.includes(q) || q.includes(x.quote)));
    let base = null;
    if (str(w.basis) && str(w.kind) !== "except" && (!hit || replaced(hit.quote))) {
      for (const x of acting) {
        const at = locateInBlock(x, w.basis, names);
        if (!at) continue;
        base = x;
        text = withoutRowHead(text, x.title);
        // a block that stands in the prose is read there sentence by sentence, so one new sentence must not take the rest of it away
        if (growthSwaps(acting, source, "", "").some((s) => s.ids.includes(x.id))) text = clip(x.text.slice(0, at.start) + text + x.text.slice(at.end), GROWTH.text);
        hit = null;
        break;
      }
    }
    // or the text of a proposal that still waits for the user: this one follows it, and stands for the same sentence of the card
    const waits = !base && !hit && str(w.basis) && str(w.kind) !== "except" && AG_CHAT.test(str(view.chatId))
      ? [...g.entries].reverse().find((x) => x.state === "proposed" && x.runKey !== turnKey && x.scope === "story" && (x.of || "") === of && growthActs(growthReach(x, str(view.chatId), links)) && locateInBlock(x, w.basis, names)) || null
      : null;
    if (waits) { base = waits; text = withoutRowHead(text, waits.title); }
    let toward = str(w.kind) === "except" ? clip(str(w.toward) || names.user, GROWTH.toward) : "";
    // a list item that is about that very person ("decides for {{user}}") holds for nobody else: it is replaced, not kept beside
    if (toward && hit && hit.list && textMentions(hit.quote, toward, names)) toward = "";
    if (base && base.kind === "except") toward = base.toward;
    const kind = base ? base.kind : toward ? "except" : hit || str(w.kind) !== "added" ? "changed" : "added";
    const e = { id: "g" + g.next, section, kind, text, on: true, state: "proposed", origin: "agent", agent: agentId, runKey: turnKey, from: { chatId: str(view.chatId), title: str(view.meta && view.meta.title), at: now }, at: now };
    if (str(w.title)) e.title = clip(str(w.title), GROWTH.title);
    if (toward) e.toward = toward;
    if (base) { if (base.quote) { e.quote = base.quote; if (base.list) e.list = base.list; } }
    else if (hit && !toward) { e.quote = hit.quote; if (hit.list) e.list = hit.list; }
    else if (str(w.basis)) e.basis = clip(hit ? hit.quote : str(w.basis), GROWTH.basis);
    if (of) e.of = of;
    // a block from a chat acts in that story (#450); a chat with no usable id cannot be one
    if (AG_CHAT.test(e.from.chatId)) e.scope = "story";
    // a block revises only a block about the same character (#450: another character's relationships are not its text)
    // and only one that acts in this chat in the same way: a story's block does not rewrite another story's, nor a card-wide one
    const alike = (x) => (x.scope || "") === (e.scope || "");
    const pool = acting.filter((x) => x.section === section && alike(x));
    // the block it quotes, or the one that already stands for the same sentence of the card, whatever section either names
    const same = base || (e.quote && !toward ? acting.find((x) => x.kind === "changed" && x.quote === e.quote && (x.list || "") === (e.list || "")) : null);
    // one that acts in other chats too keeps its text there: this story gets its own, and the other is not sent in it
    if (same && !alike(same)) e.over = same.id;
    // the same title is the same matter, whether it was "something new" or an update; else a "changed" block revises the
    // section's newest, unless the two replace different sentences of the card
    const title = str(e.title).trim().toLowerCase();
    // an exception revises only an exception with the same person: what the character is with everyone else is another matter
    const peer = (x) => (kind === "except" ? x.kind === "except" && str(x.toward).toLowerCase() === toward.toLowerCase() : x.kind !== "except");
    const old = same ? (alike(same) ? same : null) : (title ? pool.find((x) => peer(x) && str(x.title).trim().toLowerCase() === title) : null)
      || (kind === "except" && section !== "other" ? pool.find((x) => peer(x) && !(x.basis && e.basis && x.basis !== e.basis)) : null)
      || (kind === "changed" && section !== "other" ? pool.find((x) => x.kind === "changed" && !(x.quote && e.quote && x.quote !== e.quote)) : null);
    if (old) e.revises = old.id;
    g.next++;
    g.entries.push(e);
    f.dirty = true;
    applied++;
  }
  for (const [cardId, f] of files) if (f.dirty) writeGrowth(fsx, cardId, f.g);
  return { applied, refused };
}

/**
 * POST /agents/growth/update: the hand button "Update from the story" in the card's Memory tab. One bigger look at the chat the
 * person names: the card, what is already written and the recent story go to the model in one call, and up to four
 * blocks come back as PROPOSALS, like the agent's (nothing reaches a prompt before the person accepts). Two passes, like a trial:
 * the first asks the model, the second reads the answer. A solo chat of this card only.
 */
const GROWTH_UPDATE_MAX = 4;
const GROWTH_UPDATE_PROMPT = "You keep a character card true while a story goes on, so that a storyteller plays the character as they are NOW.\n\nThe character card of {{name}}:\n{{card}}\n\nBlocks already written about how {{name}} has changed (never repeat one that is still true):\n{{known}}\n\nThe story so far (it may have other characters too; write only about {{name}}):\n{{story}}\n\nSort first. Not the mood of one scene (the Dashboard keeps that). Not what happened, was said or came out (story memory keeps that); when another character learns something about {{name}}, that changes what that other person knows, not {{name}}. Not that a bond grew warmer or colder (the Dashboard counts that): only how {{name}} now ACTS. A block is only a LASTING change in {{name}} themself. When {{name}} only notices or admits something they already were, which the card or a block already says, change nothing but how they see themself: one block in section cognition, never a rewrite of personality or behaviors.\n\nThen go through the card line by line, the personality first, and ask in this order:\n1. Which line of the card, or which block already written, has the story made UNTRUE? That is kind \"changed\": the block takes the place of the line, for everyone.\n2. Which line still holds with everyone else, but no longer with ONE person? That is kind \"except\": toward is that person's name, and the text says how {{name}} is with them. A line that is about that one person to begin with (\"decides for Alex\") holds for nobody else: when it is no longer true, it is \"changed\".\n3. Only then: what lasting thing about {{name}} has the story shown that NO line of the card and no written block is about (a skill learned, a trait, a scar, a belief, a piece of the past)? That is kind \"added\".\n\nWrite up to " + GROWTH_UPDATE_MAX + " blocks, the most important first; one or two are usual, none if nothing lasting happened. For each: section is the part of the character it belongs to (one of " + GROWTH_SECTIONS.join(", ") + "); kind is changed, except or added; toward is a name for \"except\" and empty otherwise; title is two to five words (used for \"added\"); basis is the line of the card or of the written block it is about, copied word for word, in its own language: one sentence, or in a line that lists things after a label (Flaws: a, b, c) the ONE item, without the label and the other items; empty only for \"added\"; text is the block itself, 1 to 4 sentences in the card's own style and language, concrete, in the third person, saying how {{name}} is NOW and when it shows, not what happened. Keep what is still true of the old line: a jealous person who learned to ask first is still jealous. Answer with JSON only, in the form {\"blocks\":[{\"section\":\"...\",\"kind\":\"...\",\"toward\":\"...\",\"title\":\"...\",\"basis\":\"...\",\"text\":\"...\"}]}.{{castnote}}";

/** The blocks in a model's answer: the first JSON object in the text, its `blocks` list, at most GROWTH_UPDATE_MAX. */
export function parseGrowthBlocks(text) {
  const t = str(text);
  const a = t.indexOf("{");
  const z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return [];
  let o;
  try { o = JSON.parse(t.slice(a, z + 1)); } catch { return []; }
  const list = isObj(o) && Array.isArray(o.blocks) ? o.blocks : [];
  return list.filter((x) => isObj(x) && str(x.text).trim()).slice(0, GROWTH_UPDATE_MAX).map((x) => ({ op: "growth.add", text: str(x.text), section: str(x.section), kind: str(x.kind), title: str(x.title), basis: str(x.basis), who: str(x.who), toward: str(x.toward) }));
}

function growthUpdateRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const cardId = str(b.cardId);
  const chatId = str(b.chatId);
  if (!cardExists(fsx, cardId)) return ok({ error: "cardId of an existing card required" }, 400);
  if (!AG_CHAT.test(chatId)) return ok({ error: "chatId required: the chat to read" }, 400);
  const view = readChatFiles(fsx, chatId);
  if (!view) return ok({ error: "no such chat" }, 404);
  view.chatId = chatId;
  const gi = groupInfo(fsx, view.meta);
  if (soloCardOf(view.meta) !== cardId && !(gi && gi.memberIds.includes(cardId))) return ok({ error: "that is not a chat of this card, alone or in a group" }, 400);
  const name = cardNameOf(fsx, cardId);
  const fresh = host.llm && host.llm.results ? host.llm.results.growth_update : null;
  if (!fresh) {
    const story = sourceValue(fsx, view, { id: "story", source: "history", last: 40, tokens: 6000 }, "");
    if (!story) return ok({ error: "the chat has no messages yet" }, 400);
    const who = helperNames(fsx, view.meta);
    // as this story has it: a sentence of the Summary an earlier block replaced is not there to be quoted again
    const cd = cardInStory(fsx, cardId, chatId, who.user);
    // the whole card, or most of it: a line the model cannot see comes back as "something new"
    const cardText = cardForHelper(cd, GROWTH.card);
    const cast = castOf(fsx, cardId);
    // a card that voices several characters: each block is about one of them and says which (#450)
    const castnote = cast ? "\n\nThis card voices several characters: " + cast.map((c) => c.name).join(", ") + ". Each block is about exactly ONE of them, never the narrator itself: add \"who\" to the block with that name, spelled as written here, and write only about that character." : "";
    const parts = { card: cardText || "(no card text)", known: growthTextOf(fsx, cardId, chatId), story, name: cast ? "the characters voiced by " + (name || "this card") : name || "the character", castnote };
    // one pass, so text inside the card or the story that looks like a slot is never filled
    const prompt = GROWTH_UPDATE_PROMPT.replace(/{{(card|known|story|name|castnote)}}/g, (_m, k) => parts[k]);
    const model = trialModel(fsx, view.meta, "fast", "growth", "");
    host.llm.request("growth_update", {
      ...(model ? { model } : {}),
      systemPrompt: AGENT_SYSTEM,
      messages: [{ role: "user", content: expandNames(prompt, who.user, who.char) }],
      presetParams: { temperature: 0.3, max_tokens: 1800 },
    });
    return { __llmPending: true, stash: {} };
  }
  const a = packDry(fresh);
  if (!a || a.error || !String(a.text || "").trim()) return ok({ error: (a && a.error) || "the model sent no answer" }, 502);
  // the blocks are about the card the button is on, also when the chat is a group's
  const writes = parseGrowthBlocks(a.text).map((w) => ({ ...w, card: cardId, who: castOf(fsx, cardId) ? w.who : name }));
  const done = applyGrowthWrites(fsx, view, "hand", writes, "hand:" + Date.now(), GROWTH_UPDATE_MAX);
  return ok({ ...growthAnswer(fsx, cardId), added: done.applied, refused: done.refused, model: a.model || "" });
}

const GROWTH_LOCATE_PROMPT = "A character card says how a character is. Later in a story something about them changed, written as a short block.\n\nThe card:\n{{card}}\n\nThe block:\n{{block}}\n\nWhich ONE sentence or line of the card does this block make outdated, so that it should no longer be said? Copy it from the card word for word, in the card's own language, changing nothing; in a line that lists things after a label (Flaws: a, b, c) copy only the ONE item. Only a sentence the block really contradicts or replaces: a sentence on a related subject that is still true does not count. If there is none, give an empty string. Answer with JSON only, in the form {\"quote\":\"...\"}.";

/** A block gets the sentence it replaces; one it had before stays with it, because the card may say that again (`quotedNow`). */
function quoteAgain(e, hit) {
  e.kind = "changed";
  if (e.quote && e.quote !== hit.quote) e.former = [{ quote: e.quote, ...(e.list ? { list: e.list } : {}) }, ...arr(e.former)].filter((f, i, all) => f.quote !== hit.quote && all.findIndex((x) => x.quote === f.quote) === i).slice(0, GROWTH.former);
  e.quote = hit.quote;
  if (hit.list) e.list = hit.list; else delete e.list;
  delete e.basis;
}

/** The quote in a model's answer: the `quote` of the first JSON object in the text. */
export function parseGrowthQuote(text) {
  const t = str(text);
  const a = t.indexOf("{");
  const z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return "";
  try { const o = JSON.parse(t.slice(a, z + 1)); return isObj(o) ? str(o.quote) : ""; } catch { return ""; }
}

const GROWTH_LOCATE_ALL_PROMPT = "A character card says how a character is. Later in stories something about them changed, written as short blocks. The card's text was written anew since, so the sentences these blocks replaced are gone from it.\n\nThe card:\n{{card}}\n\nThe blocks. \"was\" is the old sentence the block replaced, \"now\" is the block:\n{{blocks}}\n\nFor each block: which ONE sentence or line of the card says now what the old sentence said, so that the block makes it outdated? Copy it from the card word for word, in the card's own language, changing nothing; in a line that lists things after a label (Flaws: a, b, c) copy only the ONE item. Only a sentence the block really contradicts or replaces: a sentence on a related subject that is still true does not count. If there is none, give an empty string. Answer with JSON only, in the form {\"quotes\":[{\"id\":\"...\",\"quote\":\"...\"}]}.";

/** The quotes in a model's answer, by block: the `quotes` of the first JSON object in the text. */
export function parseGrowthQuotes(text) {
  const t = str(text);
  const a = t.indexOf("{");
  const z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return {};
  try {
    const o = JSON.parse(t.slice(a, z + 1));
    return Object.fromEntries((isObj(o) && Array.isArray(o.quotes) ? o.quotes : []).filter((x) => isObj(x) && str(x.id)).map((x) => [str(x.id), str(x.quote)]));
  } catch { return {}; }
}
/** The blocks whose sentence the card no longer says, in none of the forms they had it. The newest first, at most one request's worth. */
function growthLost(g, card) {
  return g.entries.filter((e) => e.kind === "changed" && e.quote && !locateInCard(card.texts, quotedNow(e, card).quote, { lists: card.lists, list: quotedNow(e, card).list, of: e.of }))
    .sort((a, b) => b.at - a.at).slice(0, GROWTH.locate);
}
/** `all` of the locate route: one request that looks for the sentence of every block that lost it. A block with none found keeps what it has. */
function growthLocateAll(req, host, cardId, forChat) {
  const fsx = host.fs;
  const g = readGrowth(fsx, cardId);
  const card = cardSourceOf(fsx, cardId);
  if (!card.texts.length) return ok({ error: "the card has no text" }, 400);
  const lost = growthLost(g, card);
  if (!lost.length) return ok({ ...growthAnswer(fsx, cardId, forChat), found: 0, asked: 0 });
  const fresh = host.llm && host.llm.results ? host.llm.results.growth_locate_all : null;
  if (!fresh) {
    const meta = AG_CHAT.test(forChat) ? readJsonAt(fsx, "chats/" + forChat + ".meta.json", null) : null;
    const name = cardNameOf(fsx, cardId);
    const line = (v) => v.replace(/\s+/g, " ");
    const parts = { card: cardForHelper({ ...Object.fromEntries(card.texts), name: "" }, GROWTH.card), blocks: lost.map((e) => "- id " + e.id + (e.of ? ", about " + e.of : "") + "\n  was: " + line(e.quote) + "\n  now: " + line(e.text)).join("\n") };
    const model = trialModel(fsx, meta, "fast", "growth", "");
    host.llm.request("growth_locate_all", {
      ...(model ? { model } : {}),
      systemPrompt: AGENT_SYSTEM,
      messages: [{ role: "user", content: GROWTH_LOCATE_ALL_PROMPT.replace(/{{(card|blocks)}}/g, (_m, k) => parts[k]) + (name ? "\n\nThe character is " + name + "." : "") }],
      presetParams: { temperature: 0, max_tokens: 400 + 200 * lost.length },
    });
    return { __llmPending: true, stash: {} };
  }
  const a = packDry(fresh);
  if (!a || a.error || !String(a.text || "").trim()) return ok({ error: (a && a.error) || "the model sent no answer" }, 502);
  const quotes = parseGrowthQuotes(a.text);
  let found = 0;
  for (const e of lost) {
    const hit = quotes[e.id] ? locateInCard(card.texts, quotes[e.id], { lists: card.lists, of: e.of }) : null;
    if (!hit) continue;
    // the switch "leave it in" was about the old sentence of the same matter, so it stays
    quoteAgain(e, hit);
    found++;
  }
  if (found) writeGrowth(fsx, cardId, g);
  return ok({ ...growthAnswer(fsx, cardId, forChat), found, asked: lost.length, model: a.model || "" });
}

/**
 * POST /agents/growth/locate { cardId, id | all: true, forChat? }: asks a model which sentence of the card a block replaces, and keeps it
 * only when the card really says it. Two passes, like the hand button. Answers the GET shape plus `found`. `all`: `growthLocateAll`.
 */
function growthLocateRoute(req, host) {
  const fsx = host.fs;
  const b = isObj(req.body) ? req.body : {};
  const cardId = str(b.cardId);
  const forChat = str(b.forChat);
  if (!cardExists(fsx, cardId)) return ok({ error: "cardId of an existing card required" }, 400);
  if (b.all === true) return growthLocateAll(req, host, cardId, forChat);
  const g = readGrowth(fsx, cardId);
  const e = g.entries.find((x) => x.id === str(b.id));
  if (!e) return ok({ error: "no such entry" }, 404);
  const { texts, lists } = cardSourceOf(fsx, cardId);
  if (!texts.length) return ok({ error: "the card has no text" }, 400);
  const fresh = host.llm && host.llm.results ? host.llm.results.growth_locate : null;
  if (!fresh) {
    const chatId = e.from && AG_CHAT.test(e.from.chatId) ? e.from.chatId : AG_CHAT.test(forChat) ? forChat : "";
    const meta = chatId ? readJsonAt(fsx, "chats/" + chatId + ".meta.json", null) : null;
    const name = cardNameOf(fsx, cardId);
    const parts = { card: cardForHelper({ ...Object.fromEntries(texts), name: "" }, GROWTH.card), block: (e.of ? "About " + e.of + ". " : "") + (e.title ? e.title + ": " : "") + e.text };
    const model = trialModel(fsx, meta, "fast", "growth", "");
    host.llm.request("growth_locate", {
      ...(model ? { model } : {}),
      systemPrompt: AGENT_SYSTEM,
      // macros stay as the card writes them: the copy has to match the card
      messages: [{ role: "user", content: GROWTH_LOCATE_PROMPT.replace(/{{(card|block)}}/g, (_m, k) => parts[k]) + (name ? "\n\nThe character is " + name + "." : "") }],
      presetParams: { temperature: 0, max_tokens: 600 },
    });
    return { __llmPending: true, stash: {} };
  }
  const a = packDry(fresh);
  if (!a || a.error || !String(a.text || "").trim()) return ok({ error: (a && a.error) || "the model sent no answer" }, 502);
  const hit = locateInCard(texts, parseGrowthQuote(a.text), { lists, of: e.of });
  if (hit && e.kind === "except") {
    // an exception leaves the line in the card: it is only noted
    e.basis = hit.quote;
    writeGrowth(fsx, cardId, g);
  } else if (hit) {
    // a "something new" block the card already speaks of is an update after all: only an update is cut out of the prompt
    quoteAgain(e, hit);
    delete e.cut;
    writeGrowth(fsx, cardId, g);
  }
  return ok({ ...growthAnswer(fsx, cardId, forChat), found: !!hit, model: a.model || "" });
}

/** GET|PUT /agents/growth: the list for the card's Memory tab and the user's decisions on it. */
function growthRoute(req, host) {
  const fsx = host.fs;
  const cardId = str((req.query && req.query.cardId) || (isObj(req.body) && req.body.cardId));
  if (!cardExists(fsx, cardId)) return ok({ error: "cardId of an existing card required" }, 400);
  // a chat id (query or body) makes the answer about that chat: what it is sent and why (#450)
  const forChat = str((req.query && req.query.chatId) || (isObj(req.body) && req.body.forChat));
  if (req.method === "GET") return ok(growthAnswer(fsx, cardId, forChat));
  const b = isObj(req.body) ? req.body : {};
  const g = readGrowth(fsx, cardId);
  const find = () => g.entries.find((e) => e.id === str(b.id));
  const text = (v) => clip(str(v), GROWTH.text);
  const op = str(b.op);
  const bad = (m, s) => ok({ error: m }, s || 400);
  if ("section" in b && !GROWTH_SECTIONS.includes(str(b.section))) return bad("section is one of " + GROWTH_SECTIONS.join(", "));
  if ("kind" in b && !["changed", "except", "added"].includes(str(b.kind))) return bad("kind is changed, except or added");
  // which character of a card that voices several the block is about (#450); empty = the card as a whole
  const cast = castOf(fsx, cardId);
  const ofPick = () => (cast ? castPick(cast, b.of) : "");
  const ofBad = () => ("of" in b && str(b.of).trim() && !ofPick() ? (cast ? "of is one of: " + cast.map((c) => c.name).join(", ") : "this card voices one character: leave of empty") : "");
  // "Replaces" typed or pasted by the user: the card's sentences when it says them (they can leave the prompt), else free words
  const setBasis = (e, v) => {
    // the same sentence again (an edit of the text only): it stays with the block also while the card does not say it
    if (e.kind === "changed" && v && v === e.quote) return;
    delete e.basis;
    delete e.list;
    let hit = null;
    if (e.kind === "changed" && v) {
      const { texts, lists } = cardSourceOf(fsx, cardId);
      hit = locateInCard(texts, v, { lists, of: e.of });
    }
    if (hit) { e.quote = hit.quote; if (hit.list) e.list = hit.list; }
    else {
      delete e.quote;
      delete e.cut;
      if (v) e.basis = clip(v, GROWTH.basis);
    }
  };
  // whom an exception is about; any other kind has none
  const setToward = (e) => {
    if (e.kind !== "except") delete e.toward;
    else if (str(b.toward)) e.toward = clip(str(b.toward), GROWTH.toward);
    return e.kind !== "except" || !!e.toward;
  };
  const NO_TOWARD = "toward is required: the person the exception is about";
  if (op === "add") {
    if (!text(b.text)) return bad("text is required");
    if (g.entries.length >= GROWTH.entries) return bad("the list is full");
    if (ofBad()) return bad(ofBad());
    const e = { id: "g" + g.next, section: str(b.section) || "other", kind: str(b.kind) || "changed", text: text(b.text), on: true, state: "accepted", origin: "user", at: Date.now() };
    if (!setToward(e)) return bad(NO_TOWARD);
    if (str(b.title)) e.title = clip(str(b.title), GROWTH.title);
    if (ofPick()) e.of = ofPick();
    setBasis(e, str(b.basis));
    // a block the user writes for one story (#542): `scope: "story"` with the chat it is for, a chat of this card (alone or in a
    // group it is in); it acts there and in the chats that continue it, like an agent's. Without it the block acts in every chat.
    if (str(b.scope) === "story") {
      const cid = str(b.chatId);
      const meta = AG_CHAT.test(cid) ? readJsonAt(fsx, "chats/" + cid + ".meta.json", null) : null;
      const gi = isObj(meta) ? groupInfo(fsx, meta) : null;
      if (!isObj(meta) || !(soloCardOf(meta) === cardId || (gi && gi.memberIds.includes(cardId)))) return bad("chatId: a chat of this card is required for a story block");
      e.from = { chatId: cid, title: str(meta.title).slice(0, 120), at: e.at };
      e.scope = "story";
    }
    g.next++;
    g.entries.push(e);
  } else if (op === "accept" || op === "edit" || op === "on" || op === "delete" || op === "revert" || op === "cut" || op === "replace") {
    const e = find();
    if (!e) return bad("no such entry", 404);
    if (op === "accept") {
      const { target, over } = growthTarget(g, e, readLinks(fsx));
      // proposals that follow this one go on with the block its text is in from now on; one this follows and that still waits is older
      for (const x of g.entries) if (target && x.state === "proposed" && x.revises === e.id) x.revises = target.id;
      const before = target ? null : g.entries.find((x) => x.id === e.revises && x.state === "proposed" && !x.beside);
      if (before && !before.revises) before.revises = e.id;
      if (target) {
        // a revision replaces the text of the block it revises; the old text stays in `prev` for a revert
        target.prev = [target.text, ...(target.prev || [])].slice(0, GROWTH.prev);
        target.text = e.text;
        if (e.title) target.title = e.title;
        if (e.basis) target.basis = e.basis;
        // the update's own sentence wins; without one the block still replaces what it replaced before
        if (e.quote) { target.quote = e.quote; delete target.basis; if (e.list) target.list = e.list; else delete target.list; }
        // "something new" the user put in the place of an update is that update from now on
        target.kind = target.quote || (target.kind === "changed" && e.kind === "added") ? "changed" : e.kind;
        if (target.kind === "except") target.toward = e.toward; else delete target.toward;
        target.at = Date.now();
        // the run its text is from now: the other block of that run stands beside it, not in its place
        if (e.runKey) target.runKey = e.runKey; else delete target.runKey;
        g.entries = g.entries.filter((x) => x !== e);
      } else {
        e.state = "accepted";
        delete e.revises;
        delete e.beside;
        if (over) {
          e.over = over.id;
          // it speaks for that block here, so the card's sentence stays out here too
          if (over.quote && !e.quote && e.kind !== "except") { e.kind = "changed"; e.quote = over.quote; delete e.basis; if (over.list) e.list = over.list; if (over.cut === false) e.cut = false; }
        } else delete e.over;
      }
    } else if (op === "replace") {
      // which accepted block a proposal takes the place of: `target`, or none = it goes beside them
      if (e.state !== "proposed") return bad("only a proposal can be given a block to replace");
      const links = readLinks(fsx);
      const t = str(b.target) ? g.entries.find((x) => x.id === str(b.target)) : null;
      if (str(b.target) && !(t && growthReplaces(e, t, links))) return bad("target: an accepted block about the same character that acts in this story");
      delete e.revises;
      delete e.over;
      delete e.beside;
      // a proposal the user placed is theirs: a second run of the same reply does not take it back, nor does its run decide its place
      delete e.runKey;
      if (!t) e.beside = true;
      else if ((t.scope || "") === (e.scope || "")) e.revises = t.id;
      else e.over = t.id;
    } else if (op === "on") e.on = b.on !== false;
    else if (op === "cut") {
      if (!e.quote) return bad("this block quotes no sentence of the card");
      if (b.cut === false) e.cut = false; else delete e.cut;
    }
    else if (op === "delete") {
      // dismissing a proposal (not removing a block the user accepted) is remembered, so it is not offered again
      if (e.state === "proposed") {
        const d = cleanDeclined({ text: e.text, section: e.section, of: e.of, scope: e.scope, from: e.from, at: Date.now() });
        if (d) g.declined = [...g.declined.filter((x) => !(sameGrowthText(x.text, d.text) && (x.of || "") === (d.of || ""))), d].slice(-GROWTH.declined);
      }
      // a proposal that followed it follows what it followed
      for (const x of g.entries) if (x.state === "proposed" && x.revises === e.id) { if (e.revises) x.revises = e.revises; else delete x.revises; }
      g.entries = g.entries.filter((x) => x !== e);
    }
    else if (op === "revert") {
      if (!e.prev || !e.prev.length) return bad("nothing to go back to");
      e.text = e.prev[0];
      if (e.prev.length > 1) e.prev = e.prev.slice(1); else delete e.prev;
    } else {
      if ("text" in b) { if (!text(b.text)) return bad("text cannot be empty"); e.text = text(b.text); }
      if ("section" in b) e.section = str(b.section);
      // the user says a proposal is something new after all: then it takes no block's place
      if (e.state === "proposed" && str(b.kind) === "added" && e.kind !== "added") { delete e.revises; delete e.over; }
      if ("kind" in b) e.kind = str(b.kind);
      if (!setToward(e)) return bad(NO_TOWARD);
      if ("of" in b) { if (ofBad()) return bad(ofBad()); if (ofPick()) e.of = ofPick(); else delete e.of; }
      if ("title" in b) { if (str(b.title)) e.title = clip(str(b.title), GROWTH.title); else delete e.title; }
      if ("basis" in b) setBasis(e, str(b.basis));
      else if (e.kind !== "changed") { delete e.quote; delete e.list; delete e.cut; }
    }
  } else if (op === "scope" || op === "chat") {
    // where a block acts (#450): "scope" sets card-wide or story; "chat" switches it on or off for one chat
    const e = find();
    if (!e) return bad("no such entry", 404);
    if (op === "scope") {
      if (!["card", "story"].includes(str(b.scope))) return bad("scope is card or story");
      if (b.scope === "story") {
        if (!e.from || !AG_CHAT.test(str(e.from.chatId))) return bad("this block has no chat it came from, so it cannot be bound to a story");
        e.scope = "story";
      } else {
        delete e.scope;
        delete e.chats;
      }
    } else {
      const chat = str(b.chatId);
      if (!AG_CHAT.test(chat)) return bad("chatId required");
      const links = readLinks(fsx);
      const drop = (key, id) => {
        const rest = arr(e[key]).filter((c) => c !== id);
        if (rest.length) e[key] = rest;
        else delete e[key];
      };
      const add = (key, id) => {
        e[key] = [...arr(e[key]).filter((c) => c !== id), id].slice(-GROWTH.chats);
      };
      if (b.apply === false) {
        drop("chats", chat);
        if (growthActs(growthReach(e, chat, links))) add("skip", chat);
      } else {
        drop("skip", chat);
        if (!growthActs(growthReach(e, chat, links))) add("chats", chat);
      }
    }
  } else if (op === "inject") {
    if ("enabled" in b) g.inject.enabled = b.enabled !== false;
    if ("remind" in b) g.inject.remind = b.remind === true;
    if ("maxTokens" in b) {
      if (!Number.isInteger(b.maxTokens) || b.maxTokens < GROWTH.roomMin || b.maxTokens > GROWTH.roomMax) return bad("maxTokens is a whole number from " + GROWTH.roomMin + " to " + GROWTH.roomMax);
      g.inject.maxTokens = b.maxTokens;
    }
  } else return bad("op is add, accept, replace, edit, on, delete, revert, cut, scope, chat or inject");
  writeGrowth(fsx, cardId, g);
  return ok(growthAnswer(fsx, cardId, forChat));
}

// ---------- the hint for the next reply ----------

// ---------- the player's word is read last ----------
// What the player asked of this one reply (a [[stage direction]], a hint typed at a regenerate) is the last thing the model
// reads: what a plugin adds on its own goes above it. The engine passes no label for it (its turn labels are a closed list), so
// the note is found by how plugins/engine/plugin.js words it. The same block stands in plugins/agents, direction and world; a
// test keeps the copies equal and in step with the engine plugin's wording.
const PLAYER_WORD = /(^|\n)(Stage directions for this reply \(out of character|\[Stage directions, an out-of-character instruction|\[Direction for this reply only: )/;
/** Where the player's own word for this reply starts: { i, at, directed }, or null. Only what follows the story's last reply is looked at. */
function playerWordAt(messages) {
  let from = messages.length;
  while (from > 0 && messages[from - 1] && messages[from - 1].role !== "assistant") from--;
  for (let i = from; i < messages.length; i++) {
    const m = messages[i];
    const hit = m && typeof m.content === "string" ? PLAYER_WORD.exec(m.content) : null;
    // directed: a [[stage direction]]; a regenerate hint alone is not one
    if (hit) return { i, at: hit.index + hit[1].length, directed: !hit[2].startsWith("[Direction") };
  }
  return null;
}
/** Adds a note at the end of the request, on the newest user message; above the player's own word for this reply when there is one. */
function withLast(messages, text) {
  const onto = (list) => {
    const last = list[list.length - 1];
    if (last && last.role === "user" && typeof last.content === "string") return [...list.slice(0, -1), { ...last, content: last.content + "\n\n" + text }];
    return [...list, { role: "user", content: text }];
  };
  const word = playerWordAt(messages);
  if (!word) return onto(messages);
  const m = messages[word.i];
  const before = m.content.slice(0, word.at).trimEnd();
  if (!before) return [...onto(messages.slice(0, word.i)), ...messages.slice(word.i)];
  // a preset that squashes system messages keeps several notes in one: the text goes between them
  return messages.map((x, k) => (k === word.i ? { ...x, content: before + "\n\n" + text + "\n\n" + m.content.slice(word.at) } : x));
}
// ---------- end of the player's word ----------

/** Adds text to a system message (at its start or its end), or as a system message of its own when the prompt has none. */
function withSystemText(messages, text, where) {
  const sys = (m) => m && m.role === "system" && typeof m.content === "string";
  if (where === "system-start") {
    const i = messages.findIndex(sys);
    if (i < 0) return [{ role: "system", content: text }, ...messages];
    return messages.map((m, k) => (k === i ? { ...m, content: text + "\n\n" + m.content } : m));
  }
  // the end of the system prompt = the last system message of the block that opens the prompt (a system note after the history stays last)
  let end = -1;
  for (let k = 0; k < messages.length && messages[k] && messages[k].role === "system"; k++) end = k;
  if (end < 0 || !sys(messages[end])) return [{ role: "system", content: text }, ...messages];
  return messages.map((m, k) => (k === end ? { ...m, content: m.content + "\n\n" + text } : m));
}

/** What the inserts of the live agents put where: each text carries its agent's label; the place is the Output card's `position`. */
function withInserts(messages, items) {
  const labelled = (xs) => xs.map((x) => "[" + (str(x.label) || x.agent) + "]\n" + x.text.trim()).join("\n\n");
  const at = (p) => items.filter((x) => (INSERT_POSITIONS.includes(x.position) ? x.position : "after-history") === p);
  let out = messages;
  if (at("system-start").length) out = withSystemText(out, labelled(at("system-start")), "system-start");
  if (at("system-end").length) out = withSystemText(out, labelled(at("system-end")), "system-end");
  if (at("after-history").length) out = withLast(out, labelled(at("after-history")));
  return out;
}

/** The prompt inserts of the agents this chat still uses are added to the reply request, each where its Output card says (after the history unless set), with the agent's label. */
/**
 * insertCeiling (Molfar.Vertep#220): what the chat's agents wrote for the next reply is already on disk, so this one is
 * exact: the inserts waiting in agents/inserts/<chatId>.json, counted the way the engine counts a prompt (ASCII 3.5 characters
 * a token, other letters 2, CJK and the rest 1), each with its label and a few tokens of framing. The row id is the one
 * plugins/engine `hookInsertBreakdown` keeps as its fallback.
 */
export function insertCeiling(ctx, host) {
  const fsx = host && host.fs ? host.fs : null;
  const chatId = ctx && typeof ctx.chatId === "string" ? ctx.chatId : "";
  if (!fsx || !/^[A-Za-z0-9_-]{1,128}$/.test(chatId)) return { ceilings: [] };
  const f = readJsonAt(fsx, insertsPath(chatId), null);
  // what the card's character has become (growth.json) is on disk too, so its part is counted exactly
  const grow = growthPart(fsx, readJsonAt(fsx, "chats/" + chatId + ".meta.json", null) || {}, { worst: true, chatId });
  const growTokens = grow ? grow.worst + 4 + (grow.remind ? grow.remind.tokens : 0) : 0;
  if (!isObj(f) || !Array.isArray(f.items)) return ceilingAnswer(growTokens);
  const tokens = (text) => {
    const s = String(text == null ? "" : text);
    let ascii = 0, alpha = 0, other = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x80) ascii++;
      else if (c < 0x2e80) alpha++;
      else other++;
    }
    return Math.ceil(ascii / 3.5 + alpha / 2 + other);
  };
  const total = f.items.reduce((t, it) => t + (it && typeof it.text === "string" ? tokens(it.text) + tokens(String(it.label || it.agent || "")) + 4 : 0), 0);
  return ceilingAnswer(total + growTokens);
}
/** A zero row says "asked, nothing to reserve": an answer with no row would read as no answer at all (the engine drops empty ones and its plugin falls back to its table). */
const ceilingAnswer = (total) => ({ ceilings: [{ id: "agents", tokens: Math.max(0, Math.round(total)) }] });

/**
 * The preset's role shape once more, over what the hooks before this one added (Molfar.Vertep#702). The engine plugin merges the
 * roles while it builds the prompt; the Dashboard, Litopys and the World DM then put system notes beside the newest turn, so a strict
 * endpoint got two turns of one role again, and with the history in one message the notes stood above the whole chat.
 * `shape` comes with the request: { mode?: "merge" | "semi" | "strict" | "single", last?: how the newest turn reads inside the one
 * message, user: the player's new line (the Dashboard reads it) }. Returns the new list, or null when nothing changes. The assistant prefill stays the last message, on its own.
 */
export function shapeRoles(messages, shape, prefill) {
  if (!Array.isArray(messages) || !isObj(shape)) return null;
  let list = messages.filter(Boolean).map((m) => ({ ...m }));
  const end = list[list.length - 1];
  const tail = str(prefill) && end && end.role === "assistant" && end.content === prefill ? [list.pop()] : [];
  if (str(shape.last)) {
    let at = list.length - 1;
    while (at >= 0 && !(list[at].role !== "system" && String(list[at].content || "").lastIndexOf(shape.last) > 0)) at--;
    if (at >= 0) {
      const text = String(list[at].content);
      const cutAt = text.lastIndexOf(shape.last);
      // "single" folds everything, so each system message before the chat is a hook's; else only the run right before it may be one,
      // and the first message of the prompt is the preset's
      let from = at;
      while (from > (shape.mode === "single" ? 0 : 1) && list[from - 1].role === "system" && (shape.mode === "single" || HOOK_NOTE.test(String(list[from - 1].content)))) from--;
      const notes = list.slice(from, at).map((m) => String(m.content || "")).filter((t) => t.trim());
      if (notes.length) list.splice(from, at - from + 1, { ...list[at], content: text.slice(0, cutAt).trimEnd() + "\n\n" + notes.join("\n\n") + "\n\n" + text.slice(cutAt) });
    }
  }
  const merge = (src) => {
    const out = [];
    for (const m of src) {
      const prev = out[out.length - 1];
      if (prev && prev.role === m.role) prev.content = [prev.content, m.content].filter((t) => String(t || "").trim()).join("\n\n");
      else out.push(m);
    }
    return out;
  };
  if (shape.mode === "single") list = merge(list.map((m) => ({ ...m, role: "user" })));
  else if (["merge", "semi", "strict"].includes(shape.mode)) {
    list = merge(list);
    if (shape.mode !== "merge") list = merge(list.map((m, i) => (i > 0 && m.role === "system" ? { ...m, role: "user" } : m)));
  }
  list.push(...tail);
  return JSON.stringify(list) === JSON.stringify(messages) ? null : list;
}
/** A note an app's hook wrote: they all stand in square brackets. */
const HOOK_NOTE = /^\s*\[/;

/** The agents' own part, then the shape of the roles: this hook runs last (priority in manifest.json). */
export function llmRequest(ctx, host) {
  const out = agentsRequest(ctx, host);
  if (out && out.stash) return out;
  const req = (ctx && ctx.request) || {};
  let shaped = null;
  try { shaped = shapeRoles(out && out.messages ? out.messages : req.messages, req.shape, req.assistantPrefill); } catch {}
  return shaped ? { ...(out || {}), messages: shaped } : out;
}

function agentsRequest(ctx, host) {
  if (!ctx || ctx.key !== "reply") return null;
  const req = ctx.request || {};
  const chatId = String(req.sessionId || "");
  const fsx = host && host.fs ? host.fs : null;
  if (!fsx || !AG_CHAT.test(chatId) || !Array.isArray(req.messages)) return null;
  try {
    // the agents set to run before the reply ask the model first; their hint then goes into this very reply
    if (ctx.turn && ctx.turn.op === "send") {
      let before = null;
      try { before = runBefore(ctx, host, fsx, chatId, req); } catch (e) { try { host.log("agents before: " + (e && e.message ? e.message : String(e))); } catch {} }
      if (before && before.pending) return { ...ctx, stash: before.pending };
    }
    const meta = readJsonAt(fsx, "chats/" + chatId + ".meta.json", null);
    if (!isObj(meta)) return null;
    const f = readJsonAt(fsx, insertsPath(chatId), null);
    const items = isObj(f) && Array.isArray(f.items) ? f.items : [];
    const live = items.length ? new Set(chatAgents(fsx, meta).filter((it) => it.on).map((it) => it.agent)) : null;
    const send = items.filter((x) => isObj(x) && live.has(x.agent) && typeof x.text === "string" && x.text.trim());
    // what the card's character has become: one part at the end of the leading system block, after the card's own sections
    const grow = growthPart(fsx, meta, { speakerId: str(ctx.turn && ctx.turn.speakerId), chatId, messages: req.messages });
    if (!send.length && !grow) return null;
    // the card sentences the sent blocks replace go first, so the part itself and the inserts are never cut
    const base = grow ? cutFromPrompt(req.messages, grow.cuts) : req.messages;
    let messages = send.length ? withInserts(base, send) : base;
    const parts = send.map((x) => ({ kind: "plugin", label: "Agent: " + (str(x.label) || x.agent), text: x.text }));
    if (grow) {
      if (grow.text) {
        messages = withSystemText(messages, grow.text, "system-end");
        parts.unshift({ kind: "plugin", label: "Agents · character growth", text: grow.text });
      }
      if (grow.remind) {
        messages = withLast(messages, grow.remind.text);
        parts.push({ kind: "plugin", label: "Agents · character growth (reminder)", text: grow.remind.text });
      }
    }
    return { messages, promptSources: { parts } };
  } catch (e) {
    try { host.log("agents insert: " + (e && e.message ? e.message : String(e))); } catch {}
    return null;
  }
}
