/**
 * The "RPG sheet" recipe (agent-craft): a party and foe ledger whose numbers follow Molfar.Vertep-RPG src/rules.
 * The Script cards run from the code that is IN the recipe file; the model is played by a function. The expected foe
 * numbers below were produced once by running the RPG app's own `foeStats` and `baseHp` under bun (see COUPLINGS.md).
 */
import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import { compileAgent } from "../src/canvas-kit/boards/agent-check.js";
import * as run from "../src/canvas-kit/boards/agent-run.js";

type Json = Record<string, any>;
const dir = new URL("../.skills/agent-craft/references/", import.meta.url);
const f: Json = JSON.parse(fs.readFileSync(new URL("recipe-rpg-sheet.vertep-agent.json", dir), "utf8"));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function drive(ctx: Json, model: (prompt: string) => string = () => "none") {
  const answers: Json = {};
  const prompts: string[] = [];
  for (let i = 0; i < 14; i++) {
    const r = run.runAgent(f, ctx, answers) as Json;
    if (r.status !== "need") return { r: clone(r), prompts };
    for (const q of r.requests) {
      if (q.kind === "script") answers[q.node] = { value: clone(new Function("input", "seed", `"use strict";\n${q.code}`)(clone(q.input), ctx.seed ?? "s")) };
      else { prompts.push(q.prompt); answers[q.node] = { text: model(q.prompt) }; }
    }
  }
  throw new Error("the run did not finish");
}
const apply = (own: Json, r: Json): Json => {
  const next = { ...own };
  for (const w of r.writes ?? []) if (w.op === "own.set") next[w.field] = w.value;
  return next;
};
/** One reply: the player's words, the story's reply, the lines the model answers. */
function step(own: Json, user: string, reply: string, lines = "none", dash: Json = {}) {
  const { r, prompts } = drive({ inputs: { reply, user }, own, dash }, () => lines);
  const next = apply(own, r);
  return { r, prompts, own: next, sheet: next.sheet ? (JSON.parse(next.sheet) as Json) : ({} as Json) };
}
const member = (s: Json, name: string) => s.members.find((m: Json) => m.name === name);
const inserts = (r: Json) => (r.outputs ?? []).filter((o: Json) => o.kind === "prompt-insert");
const HPMAX_START = 21; // 10 + 3 * endurance 3 + 2 * level 1

// What the RPG app's foeStats(level, archetype) returns: "might,agility,endurance,wits,spirit/baseHp".
const RPG_FOES: Record<string, string> = {"balanced@1":"4,4,4,3,3/24","balanced@2":"5,4,4,4,4/26","balanced@3":"5,5,5,5,4/31","balanced@5":"6,6,6,6,6/38","balanced@8":"8,8,8,8,7/50","balanced@10":"9,9,9,9,9/57","brute@1":"8,2,6,1,1/30","brute@2":"8,3,6,2,2/32","brute@3":"10,3,7,2,2/37","brute@5":"10,6,10,2,2/50","brute@8":"10,9,10,5,5/56","brute@10":"10,10,10,8,7/60","scout@1":"4,9,2,2,1/18","scout@2":"5,8,3,3,2/23","scout@3":"6,10,3,3,2/25","scout@5":"8,10,5,5,2/35","scout@8":"10,10,8,7,4/50","scout@10":"10,10,10,10,5/60","archer@1":"6,7,2,2,1/18","archer@2":"6,7,3,3,2/23","archer@3":"7,9,3,3,2/25","archer@5":"9,10,5,4,2/35","archer@8":"10,10,8,7,4/50","archer@10":"10,10,10,10,5/60","caster@1":"1,3,2,7,5/18","caster@2":"2,4,3,7,5/23","caster@3":"2,4,3,9,6/25","caster@5":"2,6,4,10,8/32","caster@8":"3,10,6,10,10/44","caster@10":"5,10,10,10,10/60","tank@1":"6,1,8,1,2/36","tank@2":"6,2,8,2,3/38","tank@3":"7,2,10,2,3/46","tank@5":"10,2,10,2,6/50","tank@8":"10,5,10,5,9/56","tank@10":"10,8,10,7,10/60"};

describe("RPG sheet recipe", () => {
  it("passes the checker clean: one model call, scripts under the limit", () => {
    const r = compileAgent(clone(f)) as Json;
    expect(r.error).toBeUndefined();
    expect(r.report.errors).toEqual([]);
    expect(r.report.warnings).toEqual([]);
    expect(r.file.agent.id).toBe("rpg-sheet");
    expect(r.report.derived.maxCalls).toBe(1);
    const scripts = f.nodes.filter((n: Json) => n.type === "code.script");
    expect(scripts.length).toBeLessThanOrEqual(6);
    for (const n of scripts) expect(n.params.code.length).toBeLessThanOrEqual(8000);
  });

  it("asks for what it reads and no more", () => {
    const r = compileAgent(clone(f)) as Json;
    expect(r.report.derived.needs).toEqual(["llm", "read:lastReply", "read:lastUserMessage", "read:own.sheet", "read:state.present", "run:code", "show:panel", "write:own.html", "write:own.line", "write:own.sheet", "write:prompt"]);
  });

  it("a fresh chat: no model words, an empty sheet with the tip, no hint", () => {
    const a = step({}, "Hello.", "The tavern is quiet.");
    expect(a.r.calls).toBe(1);
    expect(a.sheet.members).toEqual([]);
    expect(a.own.html).toContain("Nobody on the sheet yet");
    expect(a.own.html).toContain("(sheet: me = Your Name)");
    expect(inserts(a.r)).toEqual([]);
    expect(a.own.line).toBe("No one on the sheet yet");
  });

  it("asks the model for the player's name while it is unset, and takes the answer", () => {
    const a = step({}, "I enter.", "A door.", "me: Kenji");
    expect(a.prompts[0]).toContain("The player character is {{user}}");
    expect(a.sheet.me).toBe("Kenji");
    expect(a.sheet.members.map((m: Json) => m.name)).toEqual(["Kenji"]);
    const b = step(a.own, "I look.", "A hall.", "none");
    expect(b.prompts[0]).not.toContain("The player character is {{user}}");
    // a name that is not a name is refused
    expect(step({}, "x", "y", "me: {{user}}").sheet.me).toBeNull();
  });

  it("join and a hurt: the code takes 40 percent of max HP and adds the injury", () => {
    const a = step({}, "x", "y", "join Mira\nhurt Mira: serious legs");
    const mira = member(a.sheet, "Mira");
    expect(mira.hpNow).toBe(HPMAX_START - Math.round(0.4 * HPMAX_START));
    expect(mira.injuries).toEqual([{ sev: "serious", zone: "legs" }]);
    expect(a.own.html).toContain("serious legs");
    expect(inserts(a.r)[0].text).toContain("Mira Lv1 HP 13/21");
  });

  it("a torso injury lowers max HP by a tenth, heal treat takes the injury away", () => {
    const a = step({}, "x", "y", "join Mira\nhurt Mira: light torso");
    expect(member(a.sheet, "Mira").hpNow).toBe(21 - 5); // 25 percent of 21, rounded
    expect(inserts(a.r)[0].text).toContain("HP 16/18");
    const b = step(a.own, "x", "y", "heal Mira: treat light");
    expect(member(b.sheet, "Mira").injuries).toEqual([]);
    expect(inserts(b.r)[0].text).toContain("HP 16/21");
  });

  it("heal never goes over max; full is full; 0 HP adds down and healing takes it away", () => {
    const a = step({}, "x", "y", "join Mira\nhurt Mira: grave");
    expect(member(a.sheet, "Mira").hpNow).toBe(21 - 13);
    const down = step(a.own, "x", "y", "hurt Mira: grave\nhurt Mira: grave");
    expect(member(down.sheet, "Mira").hpNow).toBe(0);
    expect(member(down.sheet, "Mira").cond).toContain("down");
    const up = step(down.own, "x", "y", "heal Mira: much");
    expect(member(up.sheet, "Mira").cond).not.toContain("down");
    expect(member(step(up.own, "x", "y", "heal Mira: much\nheal Mira: much\nheal Mira: much").sheet, "Mira").hpNow).toBeNull();
    expect(member(step(a.own, "x", "y", "heal Mira: full").sheet, "Mira").hpNow).toBeNull();
  });

  it("mp, conditions, money and items", () => {
    const a = step({}, "x", "y", "join Mira\nmp Mira: -big\ncond Mira: +poisoned\nmoney: +120\nitem potion: +2\nitem potion: -1\nitem rope: -3");
    expect(member(a.sheet, "Mira").mpNow).toBe(17 - Math.round(0.5 * 17)); // 5 * spirit 3 + 2 * level 1
    expect(member(a.sheet, "Mira").cond).toEqual(["poisoned"]);
    expect(a.sheet.money).toBe(120);
    expect(a.sheet.items).toEqual([{ name: "potion", n: 1 }]);
    const b = step(a.own, "x", "y", "cond Mira: -poisoned\nitem potion: -5\nmoney: -20\nmp Mira: full");
    expect(member(b.sheet, "Mira").cond).toEqual([]);
    expect(b.sheet.items).toEqual([]);
    expect(b.sheet.money).toBe(100);
    expect(member(b.sheet, "Mira").mpNow).toBeNull();
  });

  it("xp: two major feats make level 2 at 100 points, with 3 points to spend; the player spends them", () => {
    const a = step({}, "x", "y", "join Kenji\nxp Kenji: major\nxp Kenji: major");
    const k = member(a.sheet, "Kenji");
    expect(k.xp).toBe(160);
    expect(k.level).toBe(2);
    expect(k.unspent).toBe(3);
    const b = step(a.own, "(sheet: Kenji might +1)", "x");
    expect(member(b.sheet, "Kenji").stats.might).toBe(4);
    expect(member(b.sheet, "Kenji").unspent).toBe(2);
    expect(b.r.calls).toBe(1); // every reply asks once; the correction needs no answer
    // nothing to spend: refused and said so
    const none = step({}, "(sheet: me = Ann) (sheet: Ann might +1)", "x");
    expect(member(none.sheet, "Ann").stats.might).toBe(3);
    expect(none.sheet.log.join(" ")).toContain("refused");
  });

  it("level of 10 is the top; a stated level raises level and xp", () => {
    const a = step({}, "x", "y", "join Kenji\nlevel Kenji: 3");
    expect(member(a.sheet, "Kenji")).toMatchObject({ level: 3, xp: 300, unspent: 6 });
    expect(member(step(a.own, "x", "y", "level Kenji: 99").sheet, "Kenji").level).toBe(3);
  });

  it("your own words need no model: me, hp, level, currency, money, remove, reset", () => {
    const a = step({}, "(sheet: me = Kenji) (sheet: currency = credits) (sheet: money = 300)", "x");
    expect(a.sheet.me).toBe("Kenji");
    expect(a.sheet.currency).toBe("credits");
    expect(a.sheet.money).toBe(300);
    expect(inserts(a.r)[0].text).toContain("300 credits");
    const b = step(a.own, "(sheet: Kenji hp = 12) (sheet: Kenji level = 3)", "x");
    expect(member(b.sheet, "Kenji")).toMatchObject({ hpNow: 12, level: 3 });
    const c = step(b.own, "(sheet: remove Kenji)", "x");
    expect(c.sheet.members).toEqual([]);
    expect(c.sheet.me).toBeNull();
    const d = step(b.own, "(sheet: reset)", "x");
    expect(d.sheet).toMatchObject({ me: null, members: [], money: 0, currency: "gold" });
  });

  it("a first name finds the one person who has it; two people with it find nobody", () => {
    const a = step({}, "x", "y", "join Mira Vale\njoin Mira Stone\nhurt Mira: light\nhurt Vale: light");
    expect(member(a.sheet, "Mira Vale").injuries).toHaveLength(1); // only through "Vale"
    expect(member(a.sheet, "Mira Stone").injuries).toEqual([]);
    expect(a.sheet.log.join(" ")).toContain("? unknown name: Mira");
  });

  describe("foes: the model names, the code computes the same numbers as the RPG app", () => {
    it.each(Object.entries(RPG_FOES))("%s", (key, want) => {
      const [arch, lv] = key.split("@");
      const a = step({}, "x", "y", `foe Orc: ${arch} lv ${lv}`);
      const foe = a.sheet.foes[0];
      expect(`${foe.stats.join(",")}/${foe.hpMax}`).toBe(want);
    });

    it("a foe with no level gets one under the party's average; the danger tag follows the gap", () => {
      const a = step({}, "(sheet: me = Kenji) (sheet: Kenji level = 3)", "x", "foe Orc: brute");
      expect(a.sheet.foes[0].level).toBe(2);
      expect(a.own.html).toContain("even");
      const b = step(a.own, "x", "y", "foe Troll: tank lv 4\nfoe Ogre: brute lv 5");
      expect(b.own.html).toContain("hard");
      expect(b.own.html).toContain("deadly");
      expect(b.own.line).toContain("vs Orc, Troll, Ogre (deadly)");
    });

    it("hurt, down and the greyed row; three quiet runs after a fight empty the list; fighting foes last longer", () => {
      let s = step({}, "x", "y", "foe Orc: brute lv 3\nfoe Orc: hurt serious");
      expect(s.sheet.foes[0].hpNow).toBe(37 - Math.round(0.4 * 37));
      s = step(s.own, "x", "y", "foe Orc: down");
      expect(s.sheet.foes[0]).toMatchObject({ state: "down", hpNow: 0 });
      expect(s.own.html).toContain("opacity:0.5");
      for (let i = 0; i < 2; i++) s = step(s.own, "x", "y", "none");
      expect(s.sheet.foes).toHaveLength(1);
      s = step(s.own, "x", "y", "none");
      expect(s.sheet.foes).toEqual([]);
      // a foe that is still fighting survives a few quiet replies
      let t = step({}, "x", "y", "foe Orc: brute lv 3");
      for (let i = 0; i < 7; i++) t = step(t.own, "x", "y", "none");
      expect(t.sheet.foes).toHaveLength(1);
      t = step(t.own, "x", "y", "none");
      expect(t.sheet.foes).toEqual([]);
      // and "foes: clear" empties at once
      expect(step(step({}, "x", "y", "foe Orc: brute lv 3").own, "x", "y", "foes: clear").sheet.foes).toEqual([]);
    });

    it("(sheet: foe Orc lv 4 brute) is applied without the model", () => {
      const a = step({}, "(sheet: foe Orc lv 4 brute)", "x");
      expect(a.sheet.foes[0]).toMatchObject({ name: "Orc", level: 4, archetype: "brute", state: "fighting" });
    });
  });

  it("garbage, an empty answer and a 2000-character answer never break the sheet", () => {
    const start = step({}, "(sheet: me = Kenji)", "x", "join Mira");
    for (const text of ["", "I think the hero is sad!!", "hurt: heavy\nhurt Mira: heavy\nxp Mira: huge\nmoney: lots\nitem : +1\n{\"a\":1}", "x".repeat(2000), "hurt Mira: light\n" + "heal Nobody: much\n".repeat(200)]) {
      const next = step(start.own, "x", "y", text);
      expect(() => JSON.parse(next.own.sheet)).not.toThrow();
      expect(next.sheet.members.map((m: Json) => m.name)).toEqual(["Kenji", "Mira"]);
    }
    // an unreadable stored sheet starts over and says so; it never throws
    const bad = step({ sheet: "{broken" }, "x", "y");
    expect(bad.sheet.log.join(" ")).toContain("unreadable");
  });

  it("names and tags never become markup; the panel stays inside the widget's size", () => {
    const a = step({}, "x", "y", "join <script>alert(1)</script>\ncond <script>alert(1)</script>: +<b>x</b>");
    expect(a.own.html).not.toContain("<script");
    const lines = Array.from({ length: 6 }, (_, i) => `join Hero ${i}\nfoe Beast ${i}: brute lv 9\ncond Hero ${i}: +poisoned`).join("\n");
    const big = step({}, "x", "y", lines.split("\n").slice(0, 24).join("\n"));
    expect(big.own.html.length).toBeLessThanOrEqual(8192);
  });

  it("the hint is short and honest; the bar line has the party and the foes", () => {
    const a = step({}, "(sheet: me = Kenji)", "x", "join Mira\nhurt Mira: serious legs\nfoe Orc: brute lv 2\nmoney: +120\nitem potion: +2");
    const text = inserts(a.r)[0].text as string;
    expect(inserts(a.r)[0]).toMatchObject({ label: "RPG sheet", position: "after-history" });
    expect(text.length).toBeLessThanOrEqual(400);
    expect(text).toContain("Orc Lv2 brute (unhurt)");
    expect(text).toContain("Keep wounds, supplies and foes consistent with this.");
    expect(a.own.line).toBe("Kenji Lv1 21/21 · Mira Lv1 13/21 · vs Orc (hard) · 120 gold");
  });

  it("the Dashboard's present list adds a Here row for people who are not on the sheet", () => {
    const a = step({}, "(sheet: me = Kenji)", "x", "level Ais Wallenstein: 5", { present: "Kenji, Ais Wallenstein, Doran" });
    expect(a.sheet.known).toEqual([{ name: "Ais Wallenstein", lv: 5 }]);
    expect(a.own.html).toContain("Here: Ais Wallenstein (Lv 5), Doran");
    expect(a.own.html).not.toContain("Here: Kenji");
  });

  it("limits: six in the party, six foes, twenty items", () => {
    const joins = Array.from({ length: 8 }, (_, i) => `join P${i}`).join("\n");
    expect(step({}, "x", "y", joins.split("\n").slice(0, 20).join("\n")).sheet.members).toHaveLength(6);
    const foes = Array.from({ length: 8 }, (_, i) => `foe F${i}: brute lv 2`).join("\n");
    expect(step({}, "x", "y", foes).sheet.foes).toHaveLength(6);
    const items = Array.from({ length: 24 }, (_, i) => `item i${i}: +1`).join("\n");
    expect(step({}, "x", "y", items).sheet.items).toHaveLength(20);
  });

  describe("experience for a foe that went down", () => {
    const hint = (a: { r: Json }) => inserts(a.r)[0].text as string;

    it("pays by the level gap, once: one above 30, equal 10, weaker nothing", () => {
      const a = step({}, "x", "y", "join Kenji\nfoe Orc: brute lv 2\nfoe Orc: down");
      expect(member(a.sheet, "Kenji").xp).toBe(30);
      expect(a.sheet.foes[0]).toMatchObject({ state: "down", paid: true });
      let s = step(a.own, "x", "y", "foe Orc: down");
      for (let i = 0; i < 2; i++) s = step(s.own, "x", "y", "none");
      expect(member(s.sheet, "Kenji").xp).toBe(30);
      expect(member(step({}, "x", "y", "join Kenji\nfoe Rat: scout lv 1\nfoe Rat: down").sheet, "Kenji").xp).toBe(10);
      expect(member(step({}, "x", "y", "join Kenji\nlevel Kenji: 3\nfoe Rat: scout lv 1\nfoe Rat: down").sheet, "Kenji").xp).toBe(300);
      expect(member(step({}, "x", "y", "join Kenji\nfoe Orc: brute lv 2\nfoe Orc: fled").sheet, "Kenji").xp).toBe(0);
    });

    it("everyone on the sheet is paid by their own gap", () => {
      const a = step({}, "x", "y", "join Kenji\njoin Mira\nlevel Mira: 3\nfoe Orc: brute lv 2\nfoe Orc: down");
      expect(member(a.sheet, "Kenji").xp).toBe(30);
      expect(member(a.sheet, "Mira").xp).toBe(300);
    });

    it("a big gap raises the level and the next reply is told once; points to spend stay in the hint", () => {
      const a = step({}, "x", "y", "join Kenji\nfoe Dragon: brute lv 9\nfoe Dragon: down");
      expect(member(a.sheet, "Kenji")).toMatchObject({ level: 3, xp: 320, unspent: 6 });
      expect(a.sheet.log.join(" ")).toContain("Kenji reaches level 3");
      expect(hint(a)).toContain("Just now: Kenji reached level 2, Kenji reached level 3.");
      expect(hint(a)).toContain("Kenji has points to spend.");
      expect(hint(a).length).toBeLessThanOrEqual(400);
      const b = step(a.own, "x", "y", "none");
      expect(hint(b)).not.toContain("Just now");
      expect(hint(b)).toContain("Kenji has points to spend.");
      expect(a.own.html).toContain("xp 320/600");
    });

    it("a foe written down that the sheet never saw counts as an even fight; hurt to zero pays too", () => {
      const a = step({}, "x", "y", "join Kenji\nfoe Rat: down");
      expect(member(a.sheet, "Kenji").xp).toBe(10);
      expect(a.sheet.foes[0]).toMatchObject({ name: "Rat", state: "down", paid: true });
      const b = step({}, "x", "y", "join Kenji\nfoe Orc: brute lv 1\nfoe Orc: hurt grave\nfoe Orc: hurt grave");
      expect(b.sheet.foes[0].state).toBe("down");
      expect(member(b.sheet, "Kenji").xp).toBe(10);
    });

    it("a level reached by xp lines is told too; the news is not kept", () => {
      const a = step({}, "x", "y", "join Kenji\nxp Kenji: major\nxp Kenji: major");
      expect(hint(a)).toContain("Just now: Kenji reached level 2.");
      expect(hint(step(a.own, "x", "y", "none"))).not.toContain("Just now");
      expect(JSON.parse(step(a.own, "x", "y", "none").own.sheet).news).toEqual([]);
    });

    it("the hint stays under 400 characters on a crowded sheet and keeps the news", () => {
      const a = step({}, "x", "y", "join Kenji\njoin Mira Longname\njoin Tomas Brightwater\njoin Olga Stormcaller\njoin Pavel\nfoe Ancient Wyrm of the Deep: brute lv 10\nfoe Ancient Wyrm of the Deep: down\nmoney: =12345\nitem rope: +2\nitem healing potion: +3");
      expect(hint(a).length).toBeLessThanOrEqual(400);
      expect(hint(a)).toContain("Just now:");
    });

    it("the model is told to write a kill as down, and that the code pays it", () => {
      expect(step({}, "x", "y").prompts[0]).toContain("the code pays the experience");
    });
  });
});
