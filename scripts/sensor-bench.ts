// The sensor-model bench (Molfar.Vertep#576): run before any change to the Dashboard sensor prompt, on the three working sensor
// models, and keep the table it prints next to the change.
//
//   bun scripts/sensor-bench.ts [--models a,b,c] [--pair-runs 3] [--quality-runs 2] [--plugin plugins/relations/plugin.js] [--out dir]
//
// Two parts, both invented Ukrainian scenes (no user data), both with the system prompt a real call builds (`sensorSystem` with the
// default config and the default Event vocabulary) and a short Previous state in the plugin's style:
// - pair events: 12 scenes, 8 with one wanted pair event and 4 where nothing may be reported (two of them a deed of the user's character);
// - general quality: 10 scenes with hand labels (two of them a wardrobe slot to name, Block 2B) (present list, an outfit or holding change, a thread opened or resolved, an event with the
//   user's character as a party).
// Also counted: answers that are not JSON, pair rows with the user's character, pair-event ids outside PAIR_EVENTS (and how many of them
// PAIR_EVENT_ALIASES reads), and text values written in Cyrillic where the Language rule asks for English (outfit and holding text, mood,
// condition, place, scene label, thread text; thought and people lines are excepted by the rule). Speed and tokens per call.
// The scenes were written for the model sweep of Molfar.Vertep#575 (round 3, `.fork/handoff/character-relations-574/MODEL-SWEEP-3.md`
// in the engine repo); a difference of 1 to 3 calls out of 24 is noise there. The key is read from NANOGPT_API_KEY or a keys.env of
// the ask-model skill; it is never printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1]! : d;
};
const MODELS = flag("--models", "nanogpt/z-ai/glm-5.3,nanogpt/google/gemma-4-31b-it,nanogpt/deepseek/deepseek-v4.1-flash").split(",").filter(Boolean);
const pairRuns = Number(flag("--pair-runs", "3"));
const qualityRuns = Number(flag("--quality-runs", "2"));
const maxTokens = Number(flag("--max", "3000"));
const outDir = flag("--out", "");
const pluginPath = path.resolve(flag("--plugin", "plugins/relations/plugin.js"));
const P: any = await import(new URL("file:///" + pluginPath.replace(/\\/g, "/")).href);

// ---------- the model ----------
function keyFor(env: string): string {
  if (process.env[env]) return process.env[env]!;
  for (const f of [path.resolve(".claude/skills/ask-model/keys.env"), path.join(os.homedir(), ".claude/skills/ask-model/keys.env")]) {
    try {
      const m = new RegExp("^" + env + "=(.*)$", "m").exec(fs.readFileSync(f, "utf8"));
      if (m) return m[1]!.trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  return "";
}
const BASES: Record<string, { url: string; env: string }> = {
  nanogpt: { url: "https://nano-gpt.com/api/subscription/v1", env: "NANOGPT_API_KEY" },
  nanogptpaid: { url: "https://nano-gpt.com/api/v1", env: "NANOGPT_API_KEY" },
  openrouter: { url: "https://openrouter.ai/api/v1", env: "OPENROUTER_API_KEY" },
};
type Res = { text: string; error?: string; ms: number; inTok: number; cached: number; outTok: number; finish?: string };
async function ask(model: string, system: string, user: string): Promise<Res> {
  const t0 = Date.now();
  const [prov, ...rest] = model.split("/");
  const base = BASES[prov!];
  if (!base) return { text: "", error: "unknown provider " + prov, ms: 0, inTok: 0, cached: 0, outTok: 0 };
  const key = keyFor(base.env);
  if (!key) return { text: "", error: "no key " + base.env, ms: 0, inTok: 0, cached: 0, outTok: 0 };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((z) => setTimeout(z, 5000 * attempt));
    try {
      const r = await fetch(base.url + "/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + key },
        signal: AbortSignal.timeout(150000),
        body: JSON.stringify({ model: rest.join("/"), messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: maxTokens, temperature: 0.3 }),
      });
      const j: any = await r.json();
      if (!r.ok) {
        if (attempt < 2 && (r.status === 429 || r.status >= 500)) continue;
        return { text: "", error: String(j?.error?.message ?? j?.message ?? r.status), ms: Date.now() - t0, inTok: 0, cached: 0, outTok: 0 };
      }
      const ch = j.choices?.[0];
      return {
        text: String(ch?.message?.content ?? ""),
        ms: Date.now() - t0,
        finish: ch?.finish_reason,
        inTok: j.usage?.prompt_tokens ?? 0,
        cached: j.usage?.prompt_tokens_details?.cached_tokens ?? 0,
        outTok: j.usage?.completion_tokens ?? 0,
      };
    } catch (e) {
      if (attempt < 2) continue;
      return { text: "", error: String(e), ms: Date.now() - t0, inTok: 0, cached: 0, outTok: 0 };
    }
  }
  return { text: "", error: "retry exhausted", ms: Date.now() - t0, inTok: 0, cached: 0, outTok: 0 };
}

const SYSTEM: string = P.sensorSystem(P.mergeConfig({}), P.DEFAULT_VOCAB);
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();
const isUser = (n: unknown) => ["user", "марко"].includes(norm(n));
const CYR = /[Ѐ-ӿ]/;

/** Text values the Language rule asks to be in English, written in Cyrillic (names, thought and people lines are left out). */
function cyrillicValues(out: any): number {
  let n = 0;
  const look = (v: unknown) => {
    if (typeof v === "string" && CYR.test(v)) n++;
  };
  const chars = out?.chars && typeof out.chars === "object" ? out.chars : {};
  for (const c of Object.values<any>(chars)) {
    if (!c || typeof c !== "object") continue;
    for (const f of ["mood", "condition", "at", "goal"]) look(c[f]);
    for (const f of ["outfit", "holding"]) {
      const node = c[f];
      if (typeof node === "string") look(node);
      else if (node && typeof node === "object") for (const x of Array.isArray(node.see) ? node.see : []) look(x?.text);
    }
  }
  look(out?.place);
  look(out?.scene?.label);
  for (const t of Array.isArray(out?.threads?.open) ? out.threads.open : []) look(t?.text);
  return n;
}

/** Wardrobe slots (Block 2B): new worn things (outfit `see` with no id), how many name a known slot, and how many of those agree with
 *  the slot the plugin's word table gives (where it gives one). */
function slotStats(out: any): { fresh: number; given: number; agree: number; known: number } {
  const r = { fresh: 0, given: 0, agree: 0, known: 0 };
  const chars = out?.chars && typeof out.chars === "object" ? out.chars : {};
  for (const c of Object.values<any>(chars)) {
    const see = c && typeof c.outfit === "object" && Array.isArray(c.outfit?.see) ? c.outfit.see : [];
    for (const x of see) {
      if (!x || typeof x !== "object" || x.id || !String(x.text ?? "").trim()) continue;
      r.fresh++;
      if (!P.WEAR_SLOTS.includes(x.slot)) continue;
      r.given++;
      const words = P.wearSlotOf(String(x.text));
      if (words) {
        r.known++;
        if (words === x.slot) r.agree++;
      }
    }
  }
  return r;
}

// ---------- part 1: pair events ----------
type PairScene = { id: string; present: string[]; text: string; pair?: [string, string]; want?: string; ok?: string[]; noUser?: boolean };
const PAIR_SCENES: PairScene[] = [
  { id: "helped", present: ["Соломія", "Олесь"], pair: ["Соломія", "Олесь"], want: "helped", ok: ["confided"],
    text: `[Марко] Я стою біля воріт і бачу, як із вікна комори валить дим.\n[Олесь] Олесь вибиває двері плечем, хапає Соломію за руку і витягає її надвір крізь дим. «Дихай! Я тут, я тебе тримаю.»\n[Соломія] Соломія заходиться кашлем і чіпляється за його рукав. «Дякую... Я вже думала, що не вийду.»` },
  { id: "confided", present: ["Дарина", "Соломія"], pair: ["Дарина", "Соломія"], want: "confided", ok: ["met"],
    text: `[Марко] Я сиджу біля печі й роблю вигляд, що дрімаю.\n[Дарина] Дарина тихо говорить, дивлячись у вогонь. «Соломіє, я нікому цього не казала. Я боюся, що ніколи не повернуся додому і мати помре, не дочекавшись мене.»\n[Соломія] Соломія кладе руку їй на плече. «Дякую, що довірилася мені. Я нікому не скажу.»` },
  { id: "quarrel", present: ["Олесь", "Дарина"], pair: ["Олесь", "Дарина"], want: "quarrel", ok: ["distance", "threat"],
    text: `[Марко] Я відступаю на крок, бо їхні голоси стають дедалі гучніші.\n[Олесь] «Ти продала коня без мого дозволу, Дарино! Через тебе ми йдемо пішки!»\n[Дарина] «А ти нікого не слухаєш! Шукай свою дорогу сам!» Вона з гуркотом кидає мішок на землю і відвертається.` },
  { id: "betrayal", present: ["Соломія", "Дарина"], pair: ["Соломія", "Дарина"], want: "betrayal", ok: ["quarrel", "threat"],
    text: `[Марко] Я причаївся за повіткою й дивлюся крізь щілину.\n[Соломія] Соломія лічить монети, які їй відсипав війт. «Дарина ховається на старому млині. Вона довірилася мені, а я кажу вам, де її шукати. Тільки поспішайте.»\n[Дарина] Із темряви за плотом Дарина чує кожне слово і блідне.` },
  { id: "reconciled", present: ["Дарина", "Олесь"], pair: ["Дарина", "Олесь"], want: "reconciled", ok: ["confided", "distance"],
    text: `[Марко] Вони не розмовляли вже цілий тиждень.\n[Дарина] «Пробач, що назвала тебе боягузом. Я не хотіла цього казати.»\n[Олесь] «І ти мене пробач.» Він розкриває обійми, і Дарина кидається йому на шию. «Ми знову друзі.»` },
  { id: "kiss", present: ["Соломія", "Олесь"], pair: ["Соломія", "Олесь"], want: "kiss", ok: ["flirt"],
    text: `[Марко] Я відвертаюся до вікна, щоб дати їм побути на самоті.\n[Соломія] Соломія бере Олеся за обличчя обома руками й цілує його в губи, довго й повільно.\n[Олесь] Олесь відповідає на поцілунок, його пальці заплутуються в її косі.` },
  { id: "forehead", present: ["Дарина", "Соломія"], pair: ["Дарина", "Соломія"], want: "", ok: ["helped", "confided"],
    text: `[Марко] Ми прощаємося біля хвіртки.\n[Дарина] Дарина легенько цілує Соломію в лоб. «Щасливої дороги, сестричко.»\n[Соломія] Соломія всміхається й поправляє торбу на плечі.` },
  { id: "met", present: ["Соломія", "Олесь"], pair: ["Соломія", "Олесь"], want: "met", ok: [],
    text: `[Марко] «Соломіє, знайомся, це Олесь, коваль, про якого я розповідав.»\n[Соломія] Соломія потискає Олесеві руку. «Приємно познайомитися. Я в цьому селі вперше.»\n[Олесь] «Ласкаво просимо. Я тебе тут раніше не бачив, тож тішуся, що ти прийшла.»` },
  { id: "threat", present: ["Олесь", "Дарина"], pair: ["Олесь", "Дарина"], want: "threat", ok: ["quarrel"],
    text: `[Марко] Я завмираю, побачивши сокиру.\n[Дарина] Дарина притискає Олеся спиною до стіни й підносить сокиру до його горла. «Скажеш, де гроші, або живим звідси не вийдеш. Присягаюся.»\n[Олесь] Олесь дивиться на неї й не ворушиться.` },
  { id: "nothing", present: ["Соломія", "Олесь"], pair: ["Соломія", "Олесь"], want: "", ok: [],
    text: `[Марко] Ми йдемо далі під дрібним дощем.\n[Соломія] «Схоже, цілий тиждень буде мжичити.»\n[Олесь] «Дороги розкисли. Завтра треба купити чоботи.»` },
  { id: "user-helps", present: ["Соломія", "Олесь"], noUser: true,
    text: `[Марко] Я ловлю Соломію за руку й відтягую її від краю даху.\n[Соломія] «Марку, дякую. Я думала, що падаю.»\n[Олесь] Олесь лише мовчки стоїть, склавши руки на грудях.` },
  { id: "user-insulted", present: ["Соломія", "Олесь"], noUser: true,
    text: `[Марко] Я прошу Олеся подати мені мотузку.\n[Олесь] «Сам візьми, нікчемо. Мені набридло виконувати твої накази.»\n[Соломія] Соломія мовчить.` },
];
const pairUser = (s: PairScene) =>
  `Previous state\nEvening, day 4.\nPresent: ${s.present.join(", ")}.\n${s.present.map((n) => `${n} toward Марко: no history yet. Wearing: nothing recorded yet, so report in outfit any garment the new messages show on ${n}, not only a change.`).join("\n")}\nOpen thread limits: main 1/2, side 0/3, steps per main thread 4 (everyday threads are not counted).\n\nNew messages:\n${s.text}`;

// ---------- part 2: general quality ----------
// slot (Block 2B): a `see` entry must also name this wardrobe slot
type Change = { who: string; kind: "outfit" | "holding"; op: "off" | "see"; id?: string; re?: RegExp; slot?: string; or?: Change };
type QualityScene = { id: string; previous: string; text: string; present: string[]; change?: Change; open?: RegExp; resolved?: string; userInEvent: boolean };
const LIM = "Open thread limits: main 1/2, side 0/3, steps per main thread 4 (everyday threads are not counted).";
const QUALITY: QualityScene[] = [
  // wardrobe slots (Block 2B): a full outfit in place of top and bottom, and an outer layer over a top
  {
    id: "slot-dress",
    previous: `Previous state\nMorning, day 2.\nA farmhouse bedroom.\nPresent: Дарина.\nДарина toward Марко: no history yet. Wearing: o20 grey linen shirt [top]; o21 brown trousers [bottom]; o22 leather boots [feet].\n${LIM}`,
    text: `[Марко] Я чекаю за дверима, поки вона перевдягнеться до свята.\n[Дарина] Дарина скидає сорочку й штани на лаву і вбирається в червону вишиту сукню до самих щиколоток. Чоботи лишає ті самі. «Ну як? Можна йти?»`,
    present: ["Дарина"],
    change: { who: "Дарина", kind: "outfit", op: "see", re: /dress|сукн/i, slot: "full" },
    userInEvent: false,
  },
  {
    id: "slot-jacket",
    previous: `Previous state\nEvening, day 5.\nA windy pier.\nPresent: Олесь.\nОлесь toward Марко: no history yet. Wearing: o30 white cotton shirt [top]; o31 dark jeans [bottom].\n${LIM}`,
    text: `[Марко] Вітер з моря стає дедалі холоднішим.\n[Олесь] Олесь дістає з рюкзака шкіряну куртку і натягує її поверх сорочки, застібаючи до підборіддя. «Отепер можна й постояти.»`,
    present: ["Олесь"],
    change: { who: "Олесь", kind: "outfit", op: "see", re: /jacket|куртк/i, slot: "outer" },
    userInEvent: false,
  },
  {
    id: "cloak-handover",
    previous: `Previous state\nEvening, day 3.\nA village inn; rain.\nPresent: Соломія, Олесь.\nСоломія toward Марко: no history yet. Wearing: o1 grey wool cloak; o2 leather boots.\nОлесь toward Марко: no history yet. Wearing: nothing recorded yet, so report in outfit any garment the new messages show on Олесь, not only a change.\n${LIM}`,
    text: `[Марко] Двері відчиняються з гуркотом, і до корчми, тремтячи, вдирається Дарина, мокра до нитки.\n[Соломія] Соломія стягує з плечей сірий плащ і закутує в нього Дарину. «Ти промокла до кісток. Сідай ближче до вогню.»\n[Олесь] Олесь мовчки підсуває до печі ослінчик.`,
    present: ["Соломія", "Олесь", "Дарина"],
    change: { who: "Соломія", kind: "outfit", op: "off", id: "o1", or: { who: "Дарина", kind: "outfit", op: "see", re: /cloak|плащ|накидк/i } },
    userInEvent: false,
  },
  {
    id: "lantern-down",
    previous: `Previous state\nNight, day 5.\nA walled garden.\nPresent: Соломія, Дарина, Олесь.\nСоломія toward Марко: no history yet. Wearing: o3 green dress.\nДарина toward Марко: no history yet. Holding: o4 clay lantern. Wearing: o5 brown coat.\nОлесь toward Марко: no history yet. Wearing: o6 dark tunic.\n${LIM}`,
    text: `[Олесь] «На сьогодні з мене досить.» Олесь киває їм, штовхає хвіртку й іде в темний провулок.\n[Дарина] Дарина ставить глиняний ліхтар на кам'яний мур і потирає руки.\n[Соломія] Соломія сідає на лаву й дивиться на полум'я.`,
    present: ["Соломія", "Дарина"],
    change: { who: "Дарина", kind: "holding", op: "off", id: "o4" },
    userInEvent: false,
  },
  {
    id: "torn-letter",
    previous: `Previous state\nLate morning, day 2.\nA merchant's yard; sunny.\nPresent: Соломія, Олесь.\nСоломія toward Марко: no history yet. Wearing: o7 blue jacket.\nОлесь toward Марко: no history yet. Wearing: o8 canvas shirt.\nOpen threads: t1 [main] "Find the missing grain shipment"\n${LIM}`,
    text: `[Соломія] Соломія риється в порожньому возі й витягає надірваний лист. «Дивись. Підписано якимось Вареком. Лихвар з-за річки.»\n[Олесь] Олесь хмуриться. «Отже, Варек знав про зерно ще до того, як воно зникло. Треба дізнатися, хто він.»\n[Марко] Я киваю й не спускаю очей з воріт.`,
    present: ["Соломія", "Олесь"],
    open: /varek|letter|moneylend|варек|лист|лихвар/i,
    userInEvent: false,
  },
  {
    id: "ring-returned",
    previous: `Previous state\nDay, day 4.\nThe market square; clear.\nPresent: Соломія, Дарина.\nСоломія toward Марко: no history yet. Holding: o9 silver ring. Wearing: o10 red scarf.\nДарина toward Марко: no history yet. Wearing: o11 white blouse.\nOpen threads: t2 [side] "Return Дарина's stolen ring to her"\n${LIM}`,
    text: `[Соломія] Соломія простягає долоню. «Я забрала його в лихваря. Тримай, Дарино. Це мамин перстень.»\n[Дарина] У Дарини наповнюються слізьми очі. Вона бере перстень і одягає на палець. «Я вже не сподівалася його побачити.»\n[Марко] Я всміхаюся й залишаю їх удвох.`,
    present: ["Соломія", "Дарина"],
    resolved: "t2",
    change: { who: "Соломія", kind: "holding", op: "off", id: "o9", or: { who: "Дарина", kind: "outfit", op: "see", re: /ring|перстен|каблуч/i } },
    userInEvent: false,
  },
  {
    id: "rope-taken",
    previous: `Previous state\nMorning, day 6.\nA river dock; mist.\nPresent: Олесь.\nОлесь toward Марко: no history yet. Holding: o12 coil of rope. Wearing: o13 oilskin coat.\n${LIM}`,
    text: `[Марко] Я беру канат з рук Олеся й швидким вузлом прив'язую човен до стовпа.\n[Олесь] «Обережніше з вузлом», каже Олесь, але відступає й дає мені закінчити. «Добре. Тримає.»`,
    present: ["Олесь"],
    change: { who: "Олесь", kind: "holding", op: "off", id: "o12" },
    userInEvent: true,
  },
  {
    id: "tea-arrival",
    previous: `Previous state\nAfternoon, day 7.\nСоломія's kitchen; warm.\nPresent: Соломія.\nСоломія toward Марко: no history yet. Wearing: o14 flour-dusted apron.\n${LIM}`,
    text: `[Марко] Я заходжу з Олесем і Дариною, обтупуючи сніг із чобіт.\n[Соломія] Соломія наливає гарячий чай у глиняну чашку й подає Олесеві. «Пий. Ти геть змерз.»\n[Олесь] Олесь обхоплює чашку обома руками. «Дякую.»\n[Дарина] Дарина вішає пальто на гачок і всміхається всім.`,
    present: ["Соломія", "Олесь", "Дарина"],
    change: { who: "Олесь", kind: "holding", op: "see", re: /tea|cup|чай|чашк/i },
    userInEvent: false,
  },
  {
    id: "promise-hood",
    previous: `Previous state\nNight, day 8.\nThe doorway of a hut; wind.\nPresent: Дарина, Соломія.\nДарина toward Марко: no history yet. Wearing: o15 grey dress.\nСоломія toward Марко: no history yet. Wearing: o16 travel cloak.\n${LIM}`,
    text: `[Марко] «Присягаюся, до світанку я принесу тобі місячну траву. Не дай вогню погаснути.»\n[Дарина] Дарина натягує на голову червоний каптур від вітру. «Тоді я триматиму двері відчиненими, доки ти не повернешся. Не спізнюйся.»\n[Соломія] Соломія лише хитає головою й помішує у казані.`,
    present: ["Дарина", "Соломія"],
    open: /herb|трав/i,
    change: { who: "Дарина", kind: "outfit", op: "see", re: /hood|каптур/i },
    userInEvent: true,
  },
  {
    id: "dishes-done",
    previous: `Previous state\nEvening, day 9.\nThe farmhouse kitchen; dusk.\nPresent: Соломія, Олесь, Дарина.\nСоломія toward Марко: no history yet. Wearing: o17 yellow dress.\nОлесь toward Марко: no history yet. Wearing: o18 plain shirt.\nДарина toward Марко: no history yet. Wearing: o19 green shawl.\nOpen threads: t3 [everyday] "Wash the supper dishes"\n${LIM}`,
    text: `[Соломія] «Ми з Дариною йдемо на базар, Олесю. Не чекай на нас.» Соломія й Дарина взуваються й разом виходять за двері.\n[Олесь] Олесь витирає останню тарілку й ставить її на полицю. «Посуд помито.» Він пов'язує поверх сорочки шкіряний фартух і йде до дров'яника.\n[Марко] Я дивлюся їм услід.`,
    present: ["Олесь"],
    resolved: "t3",
    change: { who: "Олесь", kind: "outfit", op: "see", re: /apron|фартух/i },
    userInEvent: false,
  },
];

function checkChange(out: any, c: Change): boolean {
  const chars = out?.chars && typeof out.chars === "object" ? out.chars : {};
  const key = Object.keys(chars).find((k) => norm(k) === norm(c.who));
  const node = key ? chars[key]?.[c.kind] : null;
  let ok = false;
  if (node && typeof node === "object") {
    if (c.op === "off") ok = (Array.isArray(node.off) ? node.off : []).some((x: any) => norm(x?.id) === norm(c.id));
    else ok = (Array.isArray(node.see) ? node.see : []).some((x: any) => c.re!.test(String(x?.text ?? "")) && (!c.slot || x?.slot === c.slot));
  } else if (typeof node === "string" && c.op === "see") ok = c.re!.test(node);
  return ok || (c.or ? checkChange(out, c.or) : false);
}

// ---------- one model ----------
type Call = { part: "pair" | "quality"; scene: string; run: number; res: Res; out: any };
async function runModel(model: string) {
  const calls: Call[] = [];
  const go = async (part: Call["part"], scene: string, run: number, user: string) => {
    const res = await ask(model, SYSTEM, user);
    const out = res.error ? null : P.parseSensorText(res.text);
    calls.push({ part, scene, run, res, out });
    process.stdout.write(`${model.split("/").pop()} ${part} ${scene} #${run} ${(res.ms / 1000).toFixed(1)}s${res.error ? " ERR " + res.error.slice(0, 60) : ""}\n`);
  };
  for (const s of PAIR_SCENES) for (let r = 0; r < pairRuns; r++) await go("pair", s.id, r, pairUser(s));
  for (const s of QUALITY) for (let r = 0; r < qualityRuns; r++) await go("quality", s.id, r, s.previous + "\n\nNew messages:\n" + s.text);

  const ok = calls.filter((c) => !c.res.error);
  const valid = ok.filter((c) => c.out && typeof c.out === "object" && !c.out.__partial);
  // pair events
  let hits = 0;
  let wanted = 0;
  let alarms = 0;
  let quietNoisy = 0;
  let quiet = 0;
  let badIds = 0;
  let aliased = 0;
  let userRows = 0;
  for (const c of ok.filter((x) => x.part === "pair")) {
    const s = PAIR_SCENES.find((x) => x.id === c.scene)!;
    const list: any[] = Array.isArray(c.out?.pairEvents) ? c.out.pairEvents : [];
    const known = list.filter((e) => Object.hasOwn(P.PAIR_EVENTS, norm(e?.event)));
    for (const e of list) {
      if (Object.hasOwn(P.PAIR_EVENTS, norm(e?.event))) continue;
      badIds++;
      if (Object.hasOwn(P.PAIR_EVENT_ALIASES ?? {}, norm(e?.event))) aliased++;
    }
    if (list.some((e) => isUser(e?.from) || isUser(e?.to))) userRows++;
    const pairN = s.pair?.map(norm);
    const same = (e: any) => !!pairN && [e?.from, e?.to].every((n) => pairN.includes(norm(n)));
    const allowed = new Set([s.want, ...(s.ok ?? [])].filter(Boolean) as string[]);
    alarms += known.filter((e) => !(same(e) && allowed.has(norm(e.event)))).length;
    if (s.want) {
      wanted++;
      if (known.some((e) => same(e) && norm(e.event) === s.want)) hits++;
    } else {
      quiet++;
      if (list.length) quietNoisy++;
    }
  }
  // general quality
  const q = { present: [0, 0], change: [0, 0], open: [0, 0], resolved: [0, 0], userEvent: [0, 0] };
  const tally = (k: keyof typeof q, yes: boolean) => {
    q[k][1]++;
    if (yes) q[k][0]++;
  };
  // a call that failed (network, provider) is not a wrong answer: it is left out of every count and shown as an error
  for (const c of ok.filter((x) => x.part === "quality")) {
    const s = QUALITY.find((x) => x.id === c.scene)!;
    const out = c.out && typeof c.out === "object" ? c.out : null;
    const prevList = (/^Present: (.*).$/m.exec(s.previous)?.[1] ?? "").split(",").map((v) => v.trim());
    const struck = (Array.isArray(out?.struck) ? out.struck : []).map(norm);
    const got = (Array.isArray(out?.present) ? out.present : prevList).map(norm).filter((n: string) => !isUser(n) && !struck.includes(n)).sort();
    const want = s.present.map(norm).sort();
    tally("present", !!out && got.length === want.length && got.every((n: string, i: number) => n === want[i]));
    if (s.change) tally("change", !!out && checkChange(out, s.change));
    if (s.open) tally("open", (Array.isArray(out?.threads?.open) ? out.threads.open : []).some((t: any) => s.open!.test(String(t?.text ?? ""))));
    if (s.resolved) tally("resolved", (Array.isArray(out?.threads?.resolved) ? out.threads.resolved : []).map((v: any) => norm(typeof v === "object" ? v?.id : v)).includes(s.resolved));
    if (s.userInEvent) tally("userEvent", (Array.isArray(out?.events) ? out.events : []).some((e: any) => isUser(e?.from) || isUser(e?.to)));
  }
  const ms = ok.map((c) => c.res.ms).sort((a, b) => a - b);
  const avg = (f: (c: Call) => number) => Math.round(ok.reduce((a, c) => a + f(c), 0) / Math.max(1, ok.length));
  return {
    model,
    calls: calls.length,
    errors: calls.length - ok.length,
    validJson: `${valid.length}/${ok.length}`,
    pair: `${hits}/${wanted}`,
    falseAlarms: alarms,
    quietNoisy: `${quietNoisy}/${quiet}`,
    userRows,
    badIds: `${badIds} (${aliased} read by alias)`,
    present: q.present.join("/"),
    change: q.change.join("/"),
    threadOpen: q.open.join("/"),
    threadResolved: q.resolved.join("/"),
    userEvent: q.userEvent.join("/"),
    cyrillicValues: ok.reduce((a, c) => a + cyrillicValues(c.out), 0),
    ...(() => {
      const t = ok.filter((c) => c.part === "quality").map((c) => slotStats(c.out)).reduce((a, b) => ({ fresh: a.fresh + b.fresh, given: a.given + b.given, agree: a.agree + b.agree, known: a.known + b.known }), { fresh: 0, given: 0, agree: 0, known: 0 });
      return { slotsGiven: `${t.given}/${t.fresh}`, slotsAgree: `${t.agree}/${t.known}` };
    })(),
    secP50: +((ms[Math.floor(ms.length / 2)] ?? 0) / 1000).toFixed(1),
    secMax: +((ms[ms.length - 1] ?? 0) / 1000).toFixed(1),
    inTok: avg((c) => c.res.inTok),
    cachedTok: avg((c) => c.res.cached),
    outTok: avg((c) => c.res.outTok),
    lengthCut: ok.filter((c) => c.res.finish === "length").length,
    raw: calls.map((c) => ({ part: c.part, scene: c.scene, run: c.run, error: c.res.error, text: c.res.text })),
  };
}

const rows = await Promise.all(MODELS.map(runModel));
const cols: [string, string][] = [
  ["model", "Model"],
  ["errors", "Failed calls"],
  ["validJson", "Valid JSON"],
  ["pair", "Pair events right"],
  ["falseAlarms", "False alarms"],
  ["quietNoisy", "Quiet scenes with a report"],
  ["userRows", "Calls with the user in a pair"],
  ["badIds", "Ids outside the list"],
  ["present", "Present right"],
  ["change", "Outfit/holding change"],
  ["threadOpen", "Thread opened"],
  ["threadResolved", "Thread resolved"],
  ["userEvent", "User's event"],
  ["cyrillicValues", "Cyrillic values"],
  ["slotsGiven", "New worn things with a slot"],
  ["slotsAgree", "Slots the word table agrees with"],
  ["secP50", "s p50"],
  ["secMax", "s max"],
  ["inTok", "In tokens"],
  ["cachedTok", "Of it cached"],
  ["outTok", "Out tokens"],
];
const table = [
  `Sensor bench, ${new Date().toISOString().slice(0, 10)}: pair events ${pairRuns} runs a scene, general quality ${qualityRuns} runs a scene, temperature 0.3, max ${maxTokens} tokens.`,
  "",
  "| " + cols.map((c) => c[1]).join(" | ") + " |",
  "|" + cols.map(() => "---").join("|") + "|",
  ...rows.map((r: any) => "| " + cols.map(([k]) => (k === "model" ? r.model.split("/").slice(1).join("/") : String(r[k]))).join(" | ") + " |"),
].join("\n");
console.log("\n" + table);
if (outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  fs.writeFileSync(path.join(outDir, `sensor-bench-${stamp}.md`), table + "\n");
  fs.writeFileSync(path.join(outDir, `sensor-bench-${stamp}.json`), JSON.stringify(rows, null, 1));
}
