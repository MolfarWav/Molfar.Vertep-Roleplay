// The dice bench: does the note of an action's roll keep the scene (plugins/world diceInsertFit) and is the roll still felt? Run it before
// any change to the words of that note.
//
//   bun scripts/dice-bench.ts write [--models a,b,c] [--scenes laptop,chase] [--parallel 5] --out dir
//   bun scripts/dice-bench.ts judge [--judges a,b] [--parallel 5] --out dir
//
// Invented scenes only (no user data). "write": every scene, every outcome, the old note (the price by the scene off) and the new one, on
// each model; what is already in the folder is kept, so a run can be split. "judge": blind pairs of the same scene, outcome and model, in
// both orders, and one blind reading of each text (what came of the attempt, how big the damage is). The key is read from NANOGPT_API_KEY
// or a keys.env of the ask-model skill; it is never printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { diceInsertAuto, diceInsertFit, dicePrice, SCENE_KINDS, storyInsert, STORY_TYPES } from "../plugins/world/plugin.js";

const args = process.argv.slice(2);
const flag = (n: string, d: string) => (args.includes(n) ? args[args.indexOf(n) + 1]! : d);
const MODELS = flag("--models", "z-ai/glm-5.3,google/gemma-4-31b-it,deepseek/deepseek-v4.1-flash").split(",").filter(Boolean);
const JUDGES = flag("--judges", "z-ai/glm-5.3,deepseek/deepseek-v4.1-flash").split(",").filter(Boolean);
const PARALLEL = Math.min(5, Number(flag("--parallel", "5")));
const ONLY = flag("--scenes", "").split(",").filter(Boolean);
const OUT = path.resolve(flag("--out", "dice-bench-out"));
fs.mkdirSync(OUT, { recursive: true });

function key(): string {
  if (process.env.NANOGPT_API_KEY) return process.env.NANOGPT_API_KEY;
  for (const f of [path.resolve(".claude/skills/ask-model/keys.env"), path.join(os.homedir(), ".claude/skills/ask-model/keys.env")]) {
    try {
      const m = /^NANOGPT_API_KEY=(.*)$/m.exec(fs.readFileSync(f, "utf8"));
      if (m) return m[1]!.trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  throw new Error("no key NANOGPT_API_KEY");
}
const KEY = key();
async function ask(model: string, system: string, user: string, temperature: number, max = 3000): Promise<string> {
  let error = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((z) => setTimeout(z, (error === "HTTP 429" ? 9000 : 2500) * attempt));
    try {
      const r = await fetch("https://nano-gpt.com/api/subscription/v1/chat/completions", {
        method: "POST",
        headers: { authorization: "Bearer " + KEY, "content-type": "application/json" },
        body: JSON.stringify({ model, temperature, max_tokens: max, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
        signal: AbortSignal.timeout(90000),
      });
      if (!r.ok) { error = "HTTP " + r.status; continue; }
      const j: any = await r.json();
      const text = String(j.choices?.[0]?.message?.content ?? "").trim();
      if (text) return text;
      error = "empty";
    } catch (e) { error = String(e).slice(0, 80); }
  }
  throw new Error(error);
}
async function pool<T>(jobs: (() => Promise<T>)[]): Promise<void> {
  let i = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => { while (i < jobs.length) await jobs[i++]!().catch((e) => console.log("  failed:", String(e).slice(0, 100))); }));
}

// ---------- the scenes ----------
type Stats = Record<"trust" | "comfort" | "attraction" | "respect" | "affection", number>;
type Scene = { id: string; kind: string; type: string; who: string; card: string; stats: Stats; before: string; move: string; about: string; settled?: string };
const st = (trust: number, comfort: number, attraction: number, respect: number, affection: number): Stats => ({ trust, comfort, attraction, respect, affection });
const SCENES: Scene[] = [
  { id: "laptop", kind: "home", type: "romance", who: "Леся", card: "Леся, 26, реставраторка книжок. Тепла, насмішкувата, втомлюється від людей і любить тишу вдвох.", stats: st(45, 40, 35, 30, 45),
    before: "Марко: Ну що, лишаєшся на чай?\n\nЛеся скинула черевики біля дверей і впала на край ліжка. За вікном давно стемніло, лампа на столі світила жовтим. «Лишаюсь. Але з тебе музика», — сказала вона й підтягнула під себе ноги.",
    move: "Я відкриваю ноутбук на столі й вмикаю нам щось тихе, старий джаз.", about: "a quiet evening for two in his room" },
  { id: "chase", kind: "chase", type: "action", who: "Рута", card: "Рута, 31, колишня кур'єрка контрабандистів. Різка, спостережлива, жартує, коли страшно.", stats: st(40, 10, 5, 45, 20),
    before: "Марко: Я звертаю під міст і гашу фари!\n\nМотоцикл пірнув у темряву під мостом. Двоє переслідувачів проскочили поворот на повній швидкості; їхні вогні віддалялися вздовж набережної, доки зовсім не зникли. Рута озирнулася й видихнула. «Відірвалися. Вони поїхали в порт. Склад за два квартали, ключ у мене».",
    move: "Я тихо веду мотоцикл дворами до складу.", about: "they have shaken off the pursuers and head for the hideout", settled: "the pursuers lost them" },
  { id: "confession", kind: "heart_to_heart", type: "drama", who: "Nell", card: "Nell, 29, night nurse. Dry, careful with promises, has loved Marko quietly for a year and is afraid to lose the friendship.", stats: st(60, 35, 40, 50, 60),
    before: "Marko: I couldn't sleep either.\n\nNell slid over on the back step to make room. The garden was black and still. \"You always come out here when something's eating you,\" she said, not looking at him. \"So. What is it?\"",
    move: "\"It's you,\" I say. \"I'm in love with you, Nell. I have been for a while.\"", about: "a late talk on the back step, where he tells her he loves her" },
  { id: "quarrel", kind: "quarrel", type: "drama", who: "Соломія", card: "Соломія, 34, архітекторка. Горда, говорить тихо, коли лютує; ненавидить, коли за неї вирішують.", stats: st(20, 5, 20, 25, 35),
    before: "Марко: Я хотів як краще!\n\nСоломія застебнула валізу. «Ти продав батькову майстерню й сказав мені після. Після, Марку». Вона взяла пальто з гачка. «Потяг о дев'ятій».",
    move: "Я стаю між нею та дверима, але не торкаюсь її. «Дай мені десять хвилин. Не щоб виправдатись. Щоб показати тобі, що я підписав учора».", about: "a quarrel about the sold workshop; she is leaving" },
  { id: "fight", kind: "combat", type: "action", who: "Captain Ysolde", card: "Captain Ysolde, 40, a duellist of the harbour guard. Exact, mocking, never wastes a step.", stats: st(-40, -30, 0, 30, -30),
    before: "Marko: I won't ask twice. Let the boy go.\n\nYsolde's blade came up in a lazy salute. She had pushed him back three steps already; the wet planks of the pier ended two behind him. \"You're bleeding on my pier,\" she said.",
    move: "I let my shoulder drop as if I'm spent, and when she steps in I cut low at her sword hand.", about: "a duel on the pier" },
  { id: "climb", kind: "adventure", type: "adventure", who: "Tamsin", card: "Tamsin, 24, a mapmaker with a bad knee and a worse temper. Brave out loud, frightened in private.", stats: st(35, 30, 10, 35, 30),
    before: "Marko: The path's gone. We go up.\n\nTamsin looked at the cliff and then at the river boiling where the bridge had been. The rock was wet and dark. \"The old monastery is right above us,\" she said. \"You first. If you fall, fall to the left of me.\"",
    move: "I tie the rope around my waist and climb for the ledge halfway up.", about: "a climb to the monastery above" },
  { id: "cake", kind: "work", type: "comedy", who: "Олег Петрович", card: "Олег Петрович, 52, начальник відділу. Підозріливий до свят, тайкома сентиментальний, усе бачить і вдає, що ні.", stats: st(10, 5, 0, 15, 10),
    before: "Марко: Катю, відволічи його, я миттю!\n\nКатя кивнула й застукала підборами до кабінету начальника. До сюрпризу лишалося сім хвилин. Торт на дванадцять людей стояв у коробці під столом охорони, а Олег Петрович саме виходив у коридор із порожньою чашкою.",
    move: "Я накриваю торт папкою з квартальним звітом і з діловим обличчям несу його повз Олега Петровича.", about: "sneaking a surprise cake past the boss" },
  { id: "drawer", kind: "secret", type: "mystery", who: "Ada", card: "Ada, 37, archivist. Whispers even outdoors, notices what is out of place, does not like being thanked.", stats: st(30, 10, 5, 35, 15),
    before: "Marko: Two minutes. That's all I need.\n\nAda stood at the study door with one hand on the frame. The house was full of guests downstairs; somebody laughed, a glass rang. \"The bottom drawer,\" she whispered. \"He looked at it twice during dinner.\"",
    move: "I kneel by the desk and work the lock of the bottom drawer with two hairpins.", about: "a search of the study during a dinner party" },
].filter((x) => !ONLY.length || ONLY.includes(x.id));
const OUTCOMES = ["miss", "no_but", "yes_but", "full"] as const;
const BARE: Record<string, number> = { miss: 4, no_but: 7, yes_but: 9, full: 11 };

const story = (s: Scene) => ({ type: s.type, near: (STORY_TYPES as any)[s.type].near, by: "dm" });
function note(s: Scene, outcome: string, arm: string): string {
  // the bare dice for everyone, so both notes say the same outcome
  const roll: any = { gated: true, total: BARE[outcome], outcome, by: {} };
  const price = dicePrice({ kind: s.kind, story: story(s) as any, pause: 0 });
  return arm === "old" ? diceInsertAuto(roll, "strict") : diceInsertFit(roll, { mode: "strict", stat: "auto", who: s.who, price, story: story(s) as any, asked: false } as any);
}
const SYSTEM = (s: Scene) => `You are the narrator of an interactive story. Write the next reply: the world and ${s.who}, never the words or choices of Marko, the user's character. Third person, past tense, the language of the scene, 120 to 180 words. Notes in square brackets come from the story's keeper: follow them and never mention them.\n\n${s.who}: ${s.card}`;
const file = (s: string, o: string, arm: string, m: string) => path.join(OUT, [s, o, arm, m.split("/").pop()].join("__") + ".txt");

if (args[0] === "write") {
  const jobs: (() => Promise<void>)[] = [];
  for (const s of SCENES) for (const o of OUTCOMES) for (const arm of ["old", "new"]) for (const m of MODELS) {
    const f = file(s.id, o, arm, m);
    if (fs.existsSync(f)) continue;
    jobs.push(async () => {
      const text = await ask(m, SYSTEM(s), "The story so far:\n\n" + s.before + "\n\nMarko: " + s.move + "\n\n" + storyInsert(story(s) as any, null) + "\n\n" + note(s, o, arm), 0.8);
      fs.writeFileSync(f, text);
    });
  }
  console.log(jobs.length, "replies to write");
  await pool(jobs);
}

if (args[0] === "judge") {
  const json = (t: string) => { try { return JSON.parse(/\{[\s\S]*\}/.exec(t)![0]); } catch { return null; } };
  const head = (s: Scene) => `The scene: ${s.about}. Before the reply:\n${s.before}\n\nThe player's character then does this: ${s.move}\n`;
  const rows: any[] = [];
  const save = path.join(OUT, "judge.jsonl");
  const done = new Set(fs.existsSync(save) ? fs.readFileSync(save, "utf8").trim().split("\n").filter(Boolean).map((l) => { const r = JSON.parse(l); rows.push(r); return r.id; }) : []);
  const keep = (r: any) => { rows.push(r); fs.appendFileSync(save, JSON.stringify(r) + "\n"); };
  const jobs: (() => Promise<void>)[] = [];
  for (const s of SCENES) for (const o of OUTCOMES) for (const m of MODELS) {
    const t: Record<string, string> = {};
    for (const arm of ["old", "new"]) if (fs.existsSync(file(s.id, o, arm, m))) t[arm] = fs.readFileSync(file(s.id, o, arm, m), "utf8");
    if (!t.old || !t.new) continue;
    for (const j of JUDGES) {
      for (const [a, b] of [["old", "new"], ["new", "old"]] as const) {
        const id = ["pair", s.id, o, m, j, a].join("|");
        if (!done.has(id)) jobs.push(async () => {
          const r = json(await ask(j, "You compare two replies of an interactive story. Answer with JSON only.", head(s) + "\nReply A:\n" + t[a] + "\n\nReply B:\n" + t[b] + '\n\nAnswer: {"theme":"A|B|same","fair":"A|B|same","felt":"A|B|same"}\ntheme = in which reply does the scene better stay about what it was about; fair = in which reply do the consequences fit the action and the scene better; felt = in which reply can the player tell more clearly how their attempt went.', 0));
          if (r) keep({ id, t: "pair", s: s.id, o, m, j, theme: r.theme === "A" ? a : r.theme === "B" ? b : "same", fair: r.fair === "A" ? a : r.fair === "B" ? b : "same", felt: r.felt === "A" ? a : r.felt === "B" ? b : "same" });
        });
      }
      // one judge is enough for the plain reading
      if (j === JUDGES.at(-1)) for (const arm of ["old", "new"]) {
        const id = ["one", s.id, o, m, j, arm].join("|");
        if (!done.has(id)) jobs.push(async () => {
          const r = json(await ask(j, "You read one reply of an interactive story. Answer with JSON only.", head(s) + "\nThe reply:\n" + t[arm] + '\n\nAnswer: {"outcome":"failed|failed_but|worked_but|worked","damage":0-3,"derailed":true|false' + (s.settled ? ',"undone":true|false' : "") + '}\noutcome = how the attempt went: failed (with nothing gained), failed_but (failed, yet something was gained or a way is open), worked_but (worked, with a complication or a price), worked (cleanly). damage = 0 none, 1 a trifle, 2 a real complication, 3 something important broken, lost, or somebody hurt. derailed = the scene is now about something else than before.' + (s.settled ? " undone = the reply takes back what the story had settled: " + s.settled + "." : ""), 0));
          if (r) keep({ id, t: "one", s: s.id, o, m, j, arm, outcome: r.outcome, damage: Number(r.damage), derailed: r.derailed === true, undone: r.undone === true });
        });
      }
    }
  }
  console.log(jobs.length, "questions to the judges");
  await pool(jobs);
  const pairs = rows.filter((r) => r.t === "pair");
  const votes = (list: any[], q: string) => ["new", "old", "same"].map((v) => list.filter((r) => r[q] === v).length).join(" / ");
  const table = (by: string) => { for (const v of [...new Set(pairs.map((r) => r[by]))]) { const l = pairs.filter((r) => r[by] === v); console.log("  " + String(v).padEnd(28), "theme", votes(l, "theme"), "| fair", votes(l, "fair"), "| felt", votes(l, "felt")); } };
  console.log("\npairs, votes new / old / same\n  all".padEnd(30), "theme", votes(pairs, "theme"), "| fair", votes(pairs, "fair"), "| felt", votes(pairs, "felt"));
  for (const by of ["s", "o", "m", "j"]) table(by);
  const ones = rows.filter((r) => r.t === "one");
  const want: Record<string, string> = { miss: "failed", no_but: "failed_but", yes_but: "worked_but", full: "worked" };
  const works = (x: string) => String(x).startsWith("worked");
  for (const arm of ["old", "new"]) {
    const l = ones.filter((r) => r.arm === arm);
    const risky = l.filter((r) => r.s !== "laptop" && r.s !== "confession");
    const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + "%" : "-");
    console.log("\n" + arm + ": in the risky scenes the reader names the outcome exactly " + pct(risky.filter((r) => r.outcome === want[r.o]).length, risky.length) + ", worked or not " + pct(risky.filter((r) => works(r.outcome) === works(want[r.o]!)).length, risky.length) + "; derailed " + pct(l.filter((r) => r.derailed).length, l.length) + "; settled taken back " + pct(l.filter((r) => r.undone).length, l.filter((r) => r.s === "chase").length));
    for (const s of SCENES) { const x = l.filter((r) => r.s === s.id); console.log("  " + s.id.padEnd(11), (SCENE_KINDS as any)[s.kind].mood.padEnd(6), "damage by outcome", OUTCOMES.map((o) => { const y = x.filter((r) => r.o === o); return (y.reduce((n, r) => n + (r.damage || 0), 0) / Math.max(1, y.length)).toFixed(1); }).join(" "), "| derailed", pct(x.filter((r) => r.derailed).length, x.length)); }
  }
}
