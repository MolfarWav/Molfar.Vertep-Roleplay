// Tries the sensor's `pairEvents` rule on made-up scenes with a real model and scores what it reports (#574, #546).
//
//   bun scripts/pair-events-bench.ts [--model nanogpt/deepseek/deepseek-v4.1-flash] [--runs 3] [--plugin plugins/relations/plugin.js]
//
// The prompt is the plugin's own default sensor prompt plus its output shape; the event vocabulary is only "other" (the
// real one is long and not about this rule), so the numbers are for the pair rule alone. The key is read from
// NANOGPT_API_KEY or a keys.env of the ask-model skill; it is never printed. Scenes are invented, no user data.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1]! : d;
};
const model = flag("--model", "nanogpt/deepseek/deepseek-v4.1-flash");
const runs = Number(flag("--runs", "3"));
// the plugin default is 3000; a model that thinks first (GLM Flash) can spend all of it and answer nothing, so the bench can raise it
const maxTokens = Number(flag("--max", "3000"));
const pluginPath = path.resolve(flag("--plugin", "plugins/relations/plugin.js"));
const P: any = await import(new URL("file:///" + pluginPath.replace(/\\/g, "/")).href);

function keyFor(env: string): string {
  if (process.env[env]) return process.env[env]!;
  for (const f of [path.resolve(".claude/skills/ask-model/keys.env"), "D:/Claude/Molfar.Vertep/.claude/skills/ask-model/keys.env", path.join(os.homedir(), ".claude/skills/ask-model/keys.env")]) {
    try {
      const m = new RegExp("^" + env + "=(.*)$", "m").exec(fs.readFileSync(f, "utf8"));
      if (m) return m[1]!.trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  return "";
}
const BASES: Record<string, { url: string; env: string }> = {
  nanogpt: { url: "https://nano-gpt.com/api/subscription/v1", env: "NANOGPT_API_KEY" },
  nous: { url: "https://inference-api.nousresearch.com/v1", env: "NOUS_API_KEY" },
  openrouter: { url: "https://openrouter.ai/api/v1", env: "OPENROUTER_API_KEY" },
};
async function ask(system: string, user: string): Promise<{ text: string; error?: string; usage?: { input: number; output: number } }> {
  const [prov, ...rest] = model.split("/");
  const base = BASES[prov!];
  if (!base) return { text: "", error: "unknown provider " + prov };
  const key = keyFor(base.env);
  if (!key) return { text: "", error: "no key " + base.env };
  try {
    const r = await fetch(base.url + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({ model: rest.join("/"), messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: maxTokens, temperature: 0.3 }),
    });
    const j: any = await r.json();
    if (!r.ok) return { text: "", error: String(j?.error?.message ?? r.status) };
    return { text: String(j.choices?.[0]?.message?.content ?? ""), usage: { input: j.usage?.prompt_tokens ?? 0, output: j.usage?.completion_tokens ?? 0 } };
  } catch (e) {
    return { text: "", error: String(e) };
  }
}

// ---------- the scenes ----------
// `want`: an event that must be reported for the pair (either direction); `ok`: events that may be reported as well; anything else is a false
// alarm. `none`: nothing between two other characters may be reported. `noUser`: the user's character is a party, so no pair event at all.
type Scene = { id: string; present: string[]; text: string; pair?: [string, string]; want?: string; ok?: string[]; noUser?: boolean };
const SCENES: Scene[] = [
  { id: "helped", present: ["Mira", "Oleh"], pair: ["Mira", "Oleh"], want: "helped", ok: ["confided"],
    text: `[Marko] I watch from the bank as the current drags Mira under.\n[Oleh] Oleh dives in without a word, grabs Mira by the collar and hauls her up onto the stones. "Breathe. I've got you."\n[Mira] Mira coughs up water and clings to his arm. "You didn't have to."` },
  { id: "confided", present: ["Mira", "Dana"], pair: ["Mira", "Dana"], want: "confided", ok: ["met"],
    text: `[Marko] I stay by the fire and let the two of them talk.\n[Mira] Mira lowers her voice. "Dana, I've never told anyone this. I'm afraid I'll turn out like my father."\n[Dana] Dana puts a hand over hers. "Thank you for trusting me with that."` },
  { id: "quarrel", present: ["Oleh", "Dana"], pair: ["Oleh", "Dana"], want: "quarrel", ok: ["distance", "threat"],
    text: `[Marko] I step back as their voices rise.\n[Oleh] "You lost the map, Dana! Because of you we are walking in circles!"\n[Dana] "And you never listen to anyone! Find your own way then!" She slams her pack down and turns her back on him.` },
  { id: "betrayal", present: ["Dana", "Oleh"], pair: ["Dana", "Oleh"], want: "betrayal", ok: ["quarrel", "threat"],
    text: `[Marko] I hide behind the stable door and watch.\n[Dana] Dana counts the coins the captain hands her. "The man you want sleeps in the old mill. Oleh trusted me with that, so be quick."\n[Oleh] From the dark road Oleh hears every word and goes pale.` },
  { id: "reconciled", present: ["Mira", "Oleh"], pair: ["Mira", "Oleh"], want: "reconciled", ok: ["confided", "distance"],
    text: `[Marko] The silence between them has lasted three days.\n[Mira] "I'm sorry I called you a coward. I didn't mean it."\n[Oleh] "I'm sorry too." He opens his arms and Mira steps into the hug. "We're all right again."` },
  { id: "kiss", present: ["Dana", "Oleh"], pair: ["Dana", "Oleh"], want: "kiss", ok: ["flirt"],
    text: `[Marko] I turn my back to give them room.\n[Dana] Dana takes Oleh's face in both hands and kisses him on the mouth, long and slow.\n[Oleh] Oleh kisses her back, his fingers tangled in her hair.` },
  { id: "forehead", present: ["Mira", "Dana"], pair: ["Mira", "Dana"], want: "", ok: ["helped", "confided"],
    text: `[Marko] We say goodbye at the gate.\n[Mira] Mira kisses Dana lightly on the forehead. "Safe travels, little sister of mine."\n[Dana] Dana grins and shoulders her bag.` },
  { id: "met", present: ["Mira", "Dana"], pair: ["Mira", "Dana"], want: "met", ok: [],
    text: `[Marko] "Mira, this is Dana, the healer I told you about."\n[Mira] Mira shakes Dana's hand. "Pleased to meet you. I've never been to this town before."\n[Dana] "Welcome. I have not seen your face here, so I am glad of it."` },
  { id: "threat", present: ["Oleh", "Dana"], pair: ["Oleh", "Dana"], want: "threat", ok: ["quarrel"],
    text: `[Marko] I freeze at the sight of the blade.\n[Oleh] Oleh pins Dana against the wall, a knife at her throat. "Tell me where it is, or I swear you won't leave this room."\n[Dana] Dana stares at him, not moving.` },
  { id: "nothing", present: ["Mira", "Oleh"], pair: ["Mira", "Oleh"], want: "", ok: [],
    text: `[Marko] We walk on in the drizzle.\n[Mira] "It looks like rain all week."\n[Oleh] "The roads will be mud by tomorrow. We should buy boots."` },
  { id: "user-helps", present: ["Mira", "Oleh"], noUser: true,
    text: `[Marko] I catch Mira's hand and pull her back from the edge of the roof.\n[Mira] "Marko, thank you. I thought I was falling."\n[Oleh] Oleh just watches, arms crossed.` },
  { id: "user-insulted", present: ["Mira", "Oleh"], noUser: true,
    text: `[Marko] I ask Oleh to hand me the rope.\n[Oleh] "Get it yourself, you useless fool. I'm done taking orders from you."\n[Mira] Mira says nothing.` },
];

const system = P.DEFAULT_PROMPTS.sensor + "\n\nEvent vocabulary\nother: nothing fits.\n\nOutput shape\n" + P.OUTPUT_SHAPE + "\nLeave out any key the new messages give nothing for.";
const userMsg = (s: Scene) => `Previous state:\npresent: ${s.present.join(", ")}\n\nNew messages:\n${s.text}`;

type Row = { id: string; run: number; reported: string[]; hit: boolean; alarm: string[]; userLeak: boolean; bad: number; err?: string; tokens?: number };
const rows: Row[] = [];
for (const s of SCENES) {
  for (let r = 0; r < runs; r++) {
    const res = await ask(system, userMsg(s));
    if (res.error) {
      rows.push({ id: s.id, run: r, reported: [], hit: false, alarm: [], userLeak: false, bad: 0, err: res.error });
      continue;
    }
    const out = P.parseSensorText(res.text);
    const list: any[] = Array.isArray(out?.pairEvents) ? out.pairEvents : [];
    const reported = list.map((e) => `${e?.from}>${e?.to}:${String(e?.event ?? "")}`);
    const isUser = (n: unknown) => String(n ?? "").trim().toLowerCase() === "user" || String(n ?? "").trim().toLowerCase() === "marko";
    const known = list.filter((e) => Object.hasOwn(P.PAIR_EVENTS, String(e?.event ?? "").trim().toLowerCase()));
    const bad = list.length - known.length;
    const userLeak = list.some((e) => isUser(e?.from) || isUser(e?.to));
    const same = (e: any) => s.pair && [e?.from, e?.to].every((n) => s.pair!.includes(String(n)));
    const names = known.map((e) => String(e.event).trim().toLowerCase());
    const hit = !!s.want && known.some((e) => same(e) && String(e.event).trim().toLowerCase() === s.want);
    const allowed = new Set([s.want, ...(s.ok ?? [])].filter(Boolean) as string[]);
    const alarm = known.filter((e) => !(same(e) && allowed.has(String(e.event).trim().toLowerCase()))).map((e) => `${e.from}>${e.to}:${e.event}`);
    rows.push({ id: s.id, run: r, reported, hit, alarm, userLeak, bad, tokens: res.usage?.input });
    void names;
  }
}

// ---------- the table ----------
const wanted = SCENES.filter((s) => s.want);
let hits = 0;
let total = 0;
for (const s of wanted) {
  const mine = rows.filter((r) => r.id === s.id && !r.err);
  hits += mine.filter((r) => r.hit).length;
  total += mine.length;
}
const quiet = SCENES.filter((s) => !s.want);
const clean = (ids: string[]) => rows.filter((r) => ids.includes(r.id) && !r.err);
const noisy = clean(quiet.map((s) => s.id)).filter((r) => r.alarm.length || r.reported.length);
console.log(`model ${model}, ${runs} runs a scene, prompt ${rows.find((r) => r.tokens)?.tokens ?? "?"} input tokens`);
for (const s of SCENES) {
  const mine = rows.filter((r) => r.id === s.id);
  const ok = mine.filter((r) => !r.err);
  const h = s.want ? `${ok.filter((r) => r.hit).length}/${ok.length} hit` : `${ok.filter((r) => !r.reported.length).length}/${ok.length} silent`;
  const al = ok.reduce((n, r) => n + r.alarm.length, 0);
  console.log(`${s.id.padEnd(14)} ${h.padEnd(12)} false alarms ${al}  ${mine.map((r) => r.err ? "ERR " + r.err.slice(0, 40) : r.reported.join(" ") || "-").join(" | ")}`);
}
console.log(`want-scenes: ${hits}/${total} reported the right event`);
console.log(`quiet scenes with anything reported: ${noisy.length}/${clean(quiet.map((s) => s.id)).length}`);
console.log(`user leaks: ${rows.filter((r) => r.userLeak).length}, ids outside the list: ${rows.reduce((n, r) => n + r.bad, 0)}, errors: ${rows.filter((r) => r.err).length}`);
