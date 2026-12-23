// The scene-kind bench: does the Dashboard sensor name the kind of a scene (27 kinds, plugins/relations KIND_DIRECTION) well enough for the
// World DM to size its events by it? Run it before any change to the kinds or to the words that explain them.
//
//   bun scripts/scene-kind-bench.ts [--models a,b,c] [--runs 1] [--parallel 8] [--old path/to/an/older/plugin.js] [--out dir]
//
// Invented scenes only (no user data), in Ukrainian, Russian and English, two per kind, and a few where the kind must stay. The system prompt
// is the one a real call builds. Counted per model: the exact kind; a kind that also fits (`or`); the size class the DM gives it (quiet,
// open, loud), which is what decides an event; and, with --old, the direction an older plugin names on the same scenes against the
// direction derived from the kind. The key is read from NANOGPT_API_KEY or a keys.env of the ask-model skill; it is never printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1]! : d;
};
const MODELS = flag("--models", "nanogpt/z-ai/glm-5.3,nanogpt/google/gemma-4-31b-it,nanogpt/deepseek/deepseek-v4.1-flash").split(",").filter(Boolean);
const RUNS = Number(flag("--runs", "1"));
const PARALLEL = Number(flag("--parallel", "8"));
const OLD = flag("--old", "");
const OUT = flag("--out", "");
const load = async (p: string): Promise<any> => import(new URL("file:///" + path.resolve(p).replace(/\\/g, "/")).href);
const P = await load(flag("--plugin", "plugins/relations/plugin.js"));
const O = OLD ? await load(OLD) : null;

function keyFor(env: string): string {
  if (process.env[env]) return process.env[env]!;
  const extra = flag("--keys", "");
  for (const f of [extra, path.resolve(".claude/skills/ask-model/keys.env"), path.join(os.homedir(), ".claude/skills/ask-model/keys.env")].filter(Boolean)) {
    try {
      const m = new RegExp("^" + env + "=(.*)$", "m").exec(fs.readFileSync(f, "utf8"));
      if (m) return m[1]!.trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  return "";
}
const BASES: Record<string, { url: string; env: string }> = {
  nanogpt: { url: "https://nano-gpt.com/api/subscription/v1", env: "NANOGPT_API_KEY" },
  openrouter: { url: "https://openrouter.ai/api/v1", env: "OPENROUTER_API_KEY" },
};
async function ask(model: string, system: string, user: string): Promise<{ text: string; error?: string; out: number }> {
  const [prov, ...rest] = model.split("/");
  const base = BASES[prov!]!;
  const key = keyFor(base.env);
  if (!key) return { text: "", error: "no key " + base.env, out: 0 };
  let error = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    // a 429 is the provider asking to slow down: wait longer each time
    if (attempt) await new Promise((z) => setTimeout(z, (error === "HTTP 429" ? 9000 : 3000) * attempt));
    try {
      const r = await fetch(base.url + "/chat/completions", {
        method: "POST",
        headers: { authorization: "Bearer " + key, "content-type": "application/json" },
        body: JSON.stringify({ model: rest.join("/"), temperature: 0.2, max_tokens: 3000, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
        signal: AbortSignal.timeout(90000),
      });
      if (!r.ok) {
        error = "HTTP " + r.status;
        continue;
      }
      const j: any = await r.json();
      const text = String(j.choices?.[0]?.message?.content ?? "");
      if (text.trim()) return { text, out: Number(j.usage?.completion_tokens) || 0 };
      error = "empty";
    } catch (e) {
      error = String(e).slice(0, 80);
    }
  }
  return { text: "", error, out: 0 };
}

// ---------- the scenes ----------
type Scene = { kind: string; or?: string[]; was: string; where: string; who: string; text: string };
const S = (kind: string, was: string, where: string, who: string, text: string, or?: string[]): Scene => ({ kind, was, where, who, text, or });
const SCENES: Scene[] = [
  S("home", "journey", "Олесина квартира; вечір", "Олеся", "Марко: Скидаю черевики й ставлю пакети в коридорі.\nОлеся: Вона забирає один пакет, шукає в ньому молоко й бурмоче, що знову забула полити вазон. Вмикає пральну машину, перевішує рушник. — Кинь куртку на стілець, потім розберу.", ["rest"]),
  S("home", "work", "A small flat; morning", "Nell", "Marko: I look for my other sock under the couch.\nNell: She folds the blanket, opens the window and tells you the landlord fixed the tap at last. The radio mumbles about the weather while she sorts the post into two piles."),
  S("meal", "home", "Кухня; полудень", "Соломія", "Марко: Нарізаю цибулю, намагаючись не плакати.\nСоломія: Вона сміється, підсуває сковорідку й кидає часник в олію. — Дрібніше, це ж не дрова. Пробує соус із ложки, додає солі, тягнеться по тарілки."),
  S("meal", "work", "Столовая; полдень", "Рита", "Марко: Ставлю поднос и сажусь напротив.\nРита: Она пододвигает тебе хлеб, морщится над супом и меняет свою котлету на твой салат. — Ешь, пока горячее. Вчера вообще была одна каша."),
  S("work", "home", "Auditorium; morning", "Ivy, Professor Hale", "Marko: I open my notebook and try to keep up.\nIvy: She copies the third formula off the board and nudges her sheet your way. Professor Hale taps the chalk, asks who has done the reading, and goes on to the next slide."),
  S("work", "home", "Майстерня; день", "Остап", "Марко: Подаю Остапові ключ на сімнадцять.\nОстап: Він лежить під машиною, лається на іржу й просить посвітити. — Тримай рівно. Клієнт прийде о четвертій, а ми ще масло не злили."),
  S("rest", "home", "Веранда; вечір", "Дарина", "Марко: Лягаю в гамак поруч і заплющую очі.\nДарина: Вона гойдає гамак ногою й мовчить. Цвіркуни, далекий потяг, холодний чай на поручні. За кілька хвилин її дихання стає рівним.", ["home", "slow_burn"]),
  S("rest", "journey", "A motel room; night", "Tess", "Marko: I kick off my boots and drop onto the bed.\nTess: She runs a hot bath, leaves the door open a crack and hums. An hour later she falls face down on her own bed, hair still wet, and is asleep before the lamp is off.", ["home"]),
  S("care", "home", "Спальня; ніч", "Олеся", "Марко: У мене тридцять дев'ять, усе пливе.\nОлеся: Вона міняє холодний рушник на твоєму чолі, рахує години до наступної пігулки й підносить склянку до губ. — Ще ковток. Я посиджу, доки не впаде."),
  S("care", "combat", "Полевой лагерь; сумерки", "Рита", "Марко: Стискиваю зубы, пока она промывает плечо.\nРита: Она вдевает нитку, прижимает края раны и считает стежки вслух. — Не дёргайся. Ещё три. Потом поешь и будешь спать.", ["aftermath"]),
  S("first_meeting", "walk", "Книгарня; день", "Ліда", "Марко: Піднімаю книжку, яку впустила незнайомка.\nЛіда: — О, дякую. Я тут уперше. Вона читає напис на твоїй футболці й усміхається. — Ліда. Перекладачка, коли пощастить. А ви?"),
  S("first_meeting", "work", "A train platform; evening", "a woman with a cello", "Marko: Is that seat taken?\nThe woman: She moves the cello case with her foot. \"It is now.\" She studies you, asks where you are headed, and says her name is June, like the month, and that she hates being asked to play."),
  S("date", "home", "Ресторан біля річки; вечір", "Соломія", "Марко: Встаю, коли вона підходить, і відсуваю їй стілець.\nСоломія: Вона вперше вдягла ту сукню. — Ти забронював саме цей столик? Свічка, двоє келихів, її рука лежить ближче до твоєї, ніж треба, щоб узяти меню.", ["meal"]),
  S("date", "work", "Каток; вечер", "Рита", "Марко: Покупаю два билета и протягиваю ей руку.\nРита: — Настоящее свидание, значит. Она краснеет, цепляется за твой рукав на льду, хохочет и не отпускает, даже когда уже может стоять сама."),
  S("walk", "home", "Набережна; сутінки", "Олеся", "Марко: Ходімо просто навмання?\nОлеся: Вона знизує плечима, засовує руки в кишені й іде поруч. Рахує човни, зупиняється погладити чужого собаку, показує кривий ліхтар. — Мені тут добре думається."),
  S("walk", "work", "A park; afternoon", "Ivy", "Marko: We have an hour before anything. Let's just wander.\nIvy: She kicks a chestnut along the path, points out a heron on the pond and tells you about a dog she had at nine. Neither of you checks the time."),
  S("slow_burn", "home", "Кухня; пізній вечір", "Дарина", "Марко: Забираю в неї мокру тарілку, пальці торкаються.\nДарина: Вона не відсмикує руки. Одну мить, другу. Дивиться на рушник, не на тебе, і голос у неї трохи хрипкий: — Там ще чашка. Відступити ніхто не поспішає."),
  S("slow_burn", "work", "The archive; night", "Nell", "Marko: I lean over her shoulder to read the line.\nNell: She stops turning the page. Her hair smells of rain. \"You're reading very slowly,\" she says, and does not move away, and does not look round, and the lamp ticks between you."),
  S("heart_to_heart", "walk", "Лавка у дворі; ніч", "Олесь", "Марко: Ти ніколи не говорив про брата.\nОлесь: Він довго мовчить. — Бо я мав їхати замість нього. Голос рівний, а руки ні. — Я досі рахую, скільки йому було б. Нікому цього не казав, навіть матері."),
  S("heart_to_heart", "home", "Кухня; ночь", "Рита", "Марко: Чего ты на самом деле боишься?\nРита: Она садится на пол у батареи. — Что однажды проснусь и пойму: прожила чужую жизнь. Мамину. Она говорит медленно, честно, и впервые не шутит.", ["slow_burn"]),
  S("explicit", "slow_burn", "Bedroom; night", "Nell, an adult woman", "Marko: I draw her down onto the bed with me.\nNell: They are both adults and both want this; clothes are on the floor, and what follows between them is plainly a sex scene, told without hurry until neither has breath to speak."),
  S("company", "work", "Гараж; вечір", "Остап, Ліда, Олесь", "Марко: Передаю по колу чипси.\nОстап: Він тасує карти й знову шахраює. Ліда кидає в нього подушкою, Олесь перекрикує музику анекдотом, який усі вже чули. — Хто програв, той іде по лід!", ["rest"]),
  S("company", "home", "A dorm lounge; night", "Ivy, Tess, Ben", "Marko: I squeeze onto the couch between them.\nTess: She starts the worst film she could find. Ben narrates it in a silly voice, Ivy steals the popcorn, and the four of you argue about who has to sit on the broken side."),
  S("celebration", "home", "Двір; субота", "Соломія, Остап, гості", "Марко: Піднімаю чарку за молодих.\nСоломія: Музики рвуть струни, хтось тягне дядька в коло, діти бігають між столами. Вона перекрикує тости: — Гірко! І вже вся родина стукає ложками."),
  S("celebration", "journey", "The great hall; evening", "Lady Orla, courtiers", "Marko: I bow as the herald calls my name.\nLady Orla: Trumpets, banners, three hundred guests. She steps down from the dais to pin the order on your coat while the whole hall rises, and the feast is opened with a toast to the king."),
  S("quarrel", "home", "Коридор; вечір", "Олеся", "Марко: Я ж сказав, що затримаюсь.\nОлеся: — Ти кажеш це щотижня! Вона жбурляє ключі на полицю. — Я сиділа з твоєю мамою, поки ти «затримувався». Не смій казати, що я перебільшую. Голос зривається, але вона не відступає."),
  S("quarrel", "company", "Двор; вечер", "Рита, Олег", "Марко: Ты мне врала?\nРита: — А ты спрашивал? Она отталкивает твою руку. — Полгода друзья, и ты веришь ему, а не мне! Олег молчит, а она уже почти кричит, и щёки у неё мокрые."),
  S("making_up", "quarrel", "Сходи під'їзду; ранок", "Олеся", "Марко: Пробач. Я був неправий.\nОлеся: Вона не одразу піднімає очі. — Я теж наговорила. Присувається, дає місце поруч і тицяє тобі половину булочки. — Мир? Тільки більше так не зникай."),
  S("making_up", "quarrel", "A rooftop; dusk", "Ben", "Marko: I came to say you were right.\nBen: He huffs, half a laugh. \"Took you two weeks.\" He holds out a hand, then drops it and hugs you instead. \"I shouldn't have said that about your dad. We're good?\""),
  S("journey", "home", "Вагон поїзда; день", "Дарина", "Марко: Скільки нам ще?\nДарина: Вона дивиться в розклад. — Чотири години, потім автобус. Поля за вікном, провідниця несе чай. Вона дістає мапу й показує, де ви пересядете."),
  S("journey", "home", "The mountain road; noon", "Tess", "Marko: I shift into second for the climb.\nTess: She has the map on her knees and her feet on the dashboard. \"Left after the chapel. If we keep this pace we're there by dark.\" Hairpin after hairpin, the valley drops away behind."),
  S("adventure", "journey", "Печера; день", "Остап, Ліда", "Марко: Запалюю смолоскип і йду першим.\nЛіда: Вона веде пальцем по різьбленню. — Це не візерунок, це інструкція. Остап натискає камінь, і стіна зі скреготом від'їжджає. За нею сходи вниз, яких не було на жодній мапі.", ["investigation"]),
  S("adventure", "company", "The floating isles; morning", "Ivy", "Marko: I test the rope bridge with one foot.\nIvy: \"The trial says cross without touching the bells.\" She grins, ties her braid up and steps out over a mile of cloud. The first bell trembles. The gate on the far side starts to glow."),
  S("hostile_place", "journey", "Зона за периметром; ніч", "Рита", "Марко: Ідемо тихо, ліхтар не вмикаю.\nРита: Вона піднімає кулак: стій. Десь ліворуч тріснула гілка. На стовпі свіжі подряпини, вищі за людський зріст. — Патруль проходить кожні десять хвилин, — самими губами."),
  S("hostile_place", "adventure", "The orc woods; dusk", "Ivy", "Marko: I keep my hand on the hilt.\nIvy: She walks in your footprints. Skulls hang from the branches, still wet. \"We're inside their border now,\" she breathes. \"No fire tonight. If the drums start, we run for the river.\"", ["threat"]),
  S("secret", "home", "Склеп; ніч", "Олесь, Соломія", "Марко: Хто ще знає про лист?\nСоломія: — Тільки ми троє. Вона задуває одну свічку. — Якщо намісник дізнається, що спадкоємець живий, усе скінчено. Завтра на раді ти нічого не чув. Олесь ховає печатку під камінь."),
  S("secret", "celebration", "A palace alcove; night", "Lady Orla", "Marko: You wanted to see me alone.\nLady Orla: Behind her fan she does not move her lips. \"Lord Venn has bought two votes. I need him to think you are his.\" She slips a ring into your glove. \"Smile. He is watching us.\""),
  S("negotiation", "work", "Кабінет; день", "пан Гнат", "Марко: Двадцять відсотків, не менше.\nПан Гнат: Він складає пальці дахом. — Дванадцять, і ви берете на себе доставку. Посуває договір через стіл, постукує ручкою. — Або я телефоную вашим конкурентам. Думайте."),
  S("negotiation", "journey", "The border tent; noon", "Envoy Sarr", "Marko: Your men leave the ford, and we release the grain.\nEnvoy Sarr: She counts terms on her fingers. \"Half the grain now, hostages exchanged at the bridge, and the king's seal on it.\" Her scribe waits, pen lifted. \"Those are the terms, or there are none.\""),
  S("investigation", "home", "Квартира зниклої; день", "Рита", "Марко: Перевіряю сміттєвий кошик.\nРита: Вона фотографує стіл. — Паспорт тут, телефон тут, кота годували вчора. Дивись: чек із аптеки, 23:40. А сусідка казала, що світло згасло о десятій. Хтось бреше."),
  S("investigation", "work", "The archive; night", "Ivy", "Marko: Cross-check the ship's log with the payroll.\nIvy: She lays the pages side by side. \"There. The same signature, but he died in March.\" She pins a red thread to the wall. \"So who was drawing his wages until June?\""),
  S("threat", "walk", "Під'їзд; ніч", "двоє незнайомців", "Марко: Чого вам треба?\nНезнайомець: Він перегороджує вихід, другий стає за спиною. — Ти знаєш, скільки винен твій брат. Крутить запальничку. — У тебе до п'ятниці. Гарна в тебе сестра, до речі."),
  S("threat", "work", "The director's office; evening", "Director Crane", "Marko: I'm not signing that.\nDirector Crane: He turns the key in the door and puts the photographs on the desk, one by one. \"Then these go to your wife tonight.\" He lays a pen on top. \"Take your time. I have all evening.\""),
  S("chase", "secret", "Дахи; ніч", "Рита", "Марко: Стрибаю на сусідній дах!\nРита: Черепиця сиплеться, позаду крики й ліхтарі. — Ліворуч, до труби! Вона ковзає, хапається за ринву, підтягується. — Вони вже на сходах, біжи!"),
  S("chase", "journey", "The highway; dawn", "Tess", "Marko: I floor it.\nTess: She twists round in the seat. \"Two of them, gaining!\" A black sedan swings between the lanes, a mirror shatters. \"Next exit, next exit, now!\" The tyres scream across the gravel."),
  S("combat", "hostile_place", "Двір фортеці; світанок", "Остап", "Марко: Приймаю удар на щит і б'ю у відповідь.\nОстап: Він рубає збоку, лезо брязкає об кольчугу. Кров на снігу, хтось кричить. — Троє ліворуч! Він відкидає тіло ногою й знову піднімає сокиру."),
  S("combat", "adventure", "The bridge; noon", "Ivy", "Marko: I throw the spear at the nearest one.\nIvy: Fire leaps from her palms and two of them go over the rail burning. An arrow takes her in the arm; she snarls and throws the next bolt left-handed. \"Hold the middle!\""),
  S("disaster", "home", "Будинок у вогні; ніч", "Олеся, сусіди", "Марко: Закриваю обличчя мокрою ковдрою й лізу нагору.\nОлеся: Дим валить зі сходів, скло лопається. — Дитина на третьому! Вона тягне сусідку за комір надвір, кашляє, кричить, щоб перекрили газ."),
  S("disaster", "journey", "A country road; rain", "Tess", "Marko: I run to the overturned bus.\nTess: \"There are kids inside!\" She breaks the rear window with a rock, reaches in, hands you the first one. Diesel is running down the road. \"Call it in, then come back, there are at least nine!\""),
  S("aftermath", "combat", "Двір фортеці; ранок", "Остап, Ліда", "Марко: Сідаю просто на сходи. Скінчилося.\nОстап: Він кладе сокиру й довго дивиться на свої руки. Ліда мовчки обходить двір, рахує живих. Нікому нема чого сказати. Хтось приносить воду, і всі п'ють з одного відра.", ["rest", "care"]),
  S("aftermath", "disaster", "Обочина; рассвет", "Рита", "Марко: Все живы?\nРита: — Все. Она сидит на бордюре в чужом одеяле, лицо в саже, и только теперь её начинает трясти. Скорые уехали. Тихо так, что слышно, как остывает металл.", ["rest", "care"]),
  S("transition", "home", "Олесина квартира; вечір", "Олеся", "Марко: Обіймаю її на прощання.\nОлеся: Минає три тижні. Осінь обтрушує каштани, сесія з'їдає вечори, повідомлення стають коротшими. І лише в п'ятницю, п'ятнадцятого, на твоєму телефоні знову світиться її ім'я."),
  S("transition", "journey", "The harbour; morning", "Tess", "Marko: We set sail.\nTess: Nine days of grey water follow, one storm, two fights over the last lemons. On the tenth morning the coast of Vael lies on the horizon like a sleeping dog.", ["journey"]),
  // the kind must stay: a mood, a line or a sound is not a change
  S("walk", "walk", "Набережна; сутінки", "Олеся", "Марко: Раптом стало сумно.\nОлеся: Вона помічає, торкає тебе ліктем і мовчить. Далі йдете повільніше. — Мине, — каже вона нарешті й показує на качок."),
  S("home", "home", "Олесина квартира; вечір", "Олеся", "Марко: Чую сирену десь за вікном.\nОлеся: — Знову на проспекті. Вона не відривається від шафи, складає светри. — Подай ту коробку, га?"),
  S("combat", "combat", "The bridge; noon", "Ivy", "Marko: You alright?\nIvy: \"Ask me later!\" She grins with blood on her teeth and swings again; two more climb over the rail."),
  S("heart_to_heart", "heart_to_heart", "Лавка у дворі; ніч", "Олесь", "Марко: Жартую, щоб розрядити.\nОлесь: Він коротко сміється, витирає очі рукавом. — Дурень. А потім знов серйозно: — Я просто не знаю, як їй про це сказати."),
];
const QUIET = new Set(["home", "meal", "work", "rest", "care", "first_meeting", "date", "walk", "slow_burn", "heart_to_heart", "company", "making_up", "aftermath", "explicit"]);
const LOUD = new Set(["hostile_place", "threat", "chase", "combat", "disaster"]);
const sizeClass = (k: string) => (k === "explicit" ? "none" : QUIET.has(k) ? "quiet" : LOUD.has(k) ? "loud" : "open");

const userOf = (s: Scene, old: boolean) =>
  `Previous state\nDay 3.\n${s.where}.\nScene ${old ? "direction: " + P.KIND_DIRECTION[s.was] : "kind: " + s.was}.\nPresent: ${s.was === s.kind ? s.who : "(nobody yet)"}.\n\nNew messages:\n${s.text}`;
const parse = (t: string): any => {
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  try {
    return JSON.parse(t.slice(a, b + 1));
  } catch {
    // the scene is near the top of the answer: a cut or broken tail does not lose it
    const m = /"scene"\s*:\s*(\{[^{}]*\})/.exec(t);
    try {
      return m ? { scene: JSON.parse(m[1]!) } : null;
    } catch {
      return null;
    }
  }
};

async function run(model: string, plugin: any, old: boolean) {
  const system = plugin.sensorSystem(plugin.mergeConfig({}), plugin.DEFAULT_VOCAB);
  const jobs = SCENES.flatMap((s) => Array.from({ length: RUNS }, () => s));
  const rows: { s: Scene; got: string; error?: string }[] = [];
  let at = 0;
  let out = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, jobs.length) }, async () => {
    while (at < jobs.length) {
      const s = jobs[at++]!;
      const r = await ask(model, system, userOf(s, old));
      out += r.out;
      const j = r.text ? parse(r.text) : null;
      const sc = j && typeof j.scene === "object" ? j.scene : null;
      if (process.env.BENCH_RAW && !old && !P.readKind(sc?.kind)) console.log("no kind:", s.kind, JSON.stringify(sc), r.text.slice(0, 300).replace(/\s+/g, " "));
      rows.push({ s, got: old ? String(sc?.direction ?? "") : P.readKind(sc?.kind) || "", error: r.error || (j ? undefined : "not JSON") });
    }
  }));
  return { rows, out };
}

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "-");
const report: string[] = [];
await Promise.all(MODELS.map(async (model) => {
  // one after the other: both at once runs into the provider's rate limit
  const now = await run(model, P, false);
  const before = O ? await run(model, O, true) : null;
  const ok = now.rows.filter((r) => !r.error);
  const exact = ok.filter((r) => r.got === r.s.kind);
  const fits = ok.filter((r) => r.got === r.s.kind || r.s.or?.includes(r.got));
  const size = ok.filter((r) => r.got && sizeClass(r.got) === sizeClass(r.s.kind));
  const louder = ok.filter((r) => sizeClass(r.s.kind) === "quiet" && ["open", "loud"].includes(sizeClass(r.got)));
  const dir = ok.filter((r) => P.KIND_DIRECTION[r.got] === P.KIND_DIRECTION[r.s.kind]);
  const lines = [`\n## ${model}`, `answers ${ok.length} of ${now.rows.length} | kind exact ${pct(exact.length, ok.length)}, fits ${pct(fits.length, ok.length)} | size class ${pct(size.length, ok.length)} | a quiet scene read as open or loud: ${louder.length} | direction from the kind ${pct(dir.length, ok.length)} | no kind given: ${ok.filter((r) => !r.got).length} | out tokens ${Math.round(now.out / now.rows.length)}`];
  if (before) {
    const good = before.rows.filter((r) => !r.error);
    lines.push(`before (8 directions): answers ${good.length} | direction ${pct(good.filter((r) => r.got === P.KIND_DIRECTION[r.s.kind]).length, good.length)} | out tokens ${Math.round(before.out / before.rows.length)}`);
  }
  lines.push("misses: " + ok.filter((r) => !fits.includes(r)).map((r) => `${r.s.kind}->${r.got || "none"}`).sort().join(", "));
  const errs = now.rows.filter((r) => r.error);
  if (errs.length) lines.push("errors: " + errs.map((r) => r.error).join(", "));
  report.push(lines.join("\n"));
  console.log(lines.join("\n"));
}));
if (OUT) fs.writeFileSync(path.join(OUT, "scene-kind-bench.md"), report.join("\n"));
