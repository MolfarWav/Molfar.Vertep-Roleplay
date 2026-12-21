/**
 * Familiarity (P1-B): how well a character knows the user, kept beside the five feelings. It starts from the soul (or an estimate
 * from the start values), grows only from what the two lived through (distinct meetings, shared experiences, reliability seen,
 * days together), never per turn by itself, and qualifies the bond words where it changes what they mean.
 */
import { describe, expect, it } from "bun:test";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

const V = P.DEFAULT_VOCAB;
const N = "Aria";
const stats = (o: Record<string, number>) => ({ trust: 0, comfort: 0, attraction: 0, respect: 0, affection: 0, ...o });
/** An event as readEvents gives it: in = from the user to Aria, out = from Aria to the user, scene = from the scene to Aria. */
const e = (id: string, weight = "routine", dir: "in" | "out" | "scene" = "in") => ({
  id,
  family: V[id].family,
  weight,
  from: dir === "in" ? "user" : dir === "out" ? N : "",
  to: dir === "out" ? "user" : N,
});
type Ent = { familiarity: number; familiarityRun?: number; familiarityNew?: number; familiarityIds?: string[] };
const step = (prev: Ent, events: any[], o: { met?: boolean; days?: number; present?: boolean } = {}) => {
  const r = P.familiarityStep({ name: N, prev, events, present: o.present ?? true, met: !!o.met, days: o.days ?? 0 });
  return { r, next: { familiarity: r.familiarity, familiarityRun: r.run, familiarityNew: r.pending, familiarityIds: r.ids } as Ent };
};
/** Turns played one after another; `meetEvery` turns a new meeting starts (0 = one encounter). */
const play = (turns: number, meetEvery: number, pool: (t: number) => any[], start = 0) => {
  let ent: Ent = { familiarity: start };
  for (let t = 0; t < turns; t++) ent = step(ent, pool(t), { met: t === 0 || (meetEvery > 0 && t % meetEvery === 0) }).next;
  return ent.familiarity;
};
const RICH = [
  [e("long_talk"), e("shared_laughter")],
  [e("shared_vulnerability", "significant")],
  [e("told_truth"), e("compliment")],
  [e("comforted_her")],
  [e("kept_promise", "significant")],
  [e("fair_argument"), e("apology", "routine", "out")],
  [e("danger", "routine", "scene"), e("protected_her", "significant")],
  [e("shared_secret"), e("inside_joke")],
];
const RIVAL = [
  [e("insult", "routine", "out"), e("fair_argument")],
  [e("raised_voice"), e("stood_ground")],
  [e("impressed_her", "significant")],
  [e("threat", "routine", "out")],
  [e("caught_lying", "significant", "out")],
  [e("humiliated_her", "significant")],
  [e("fair_argument"), e("insult")],
  [e("danger", "routine", "scene"), e("acted_cowardly", "routine", "out")],
];

describe("growth", () => {
  it("one long evening gets them acquainted; the same experiences over ten meetings get them to know each other", () => {
    const evening = play(40, 0, (t) => RICH[t % RICH.length]);
    const encounters = play(40, 4, (t) => RICH[t % RICH.length]);
    expect(evening).toBeGreaterThanOrEqual(20);
    expect(evening).toBeLessThanOrEqual(30);
    expect(encounters).toBeGreaterThanOrEqual(40);
    expect(encounters).toBeLessThanOrEqual(55);
    expect(encounters - evening).toBeGreaterThan(15);
  });

  it("routine compliments alone barely move it; a quarrel-heavy rivalry grows like the warm meetings", () => {
    expect(play(120, 0, () => [e("compliment")])).toBeLessThan(5);
    const rivals = play(40, 4, (t) => RIVAL[t % RIVAL.length]);
    const friends = play(40, 4, (t) => RICH[t % RICH.length]);
    expect(Math.abs(rivals - friends)).toBeLessThan(8);
  });

  it("routine talk that teaches them about each other counts; routine praise, flirting and touch do not", () => {
    for (const id of ["long_talk", "inside_joke", "remembered_detail", "shared_interest", "checked_on_her", "shared_routine"]) {
      expect(step({ familiarity: 20 }, [e(id)]).r.familiarity).toBeGreaterThan(20);
    }
    for (const id of ["compliment", "gift", "pet_name", "flirt", "lingering_look", "gentle_touch", "hug"]) {
      expect(step({ familiarity: 20 }, [e(id)]).r.familiarity).toBe(20);
    }
  });

  it("an empty turn and an idle meeting add nothing; the meeting is paid with the first exchange", () => {
    const empty = step({ familiarity: 30 }, []);
    expect(empty.r.familiarity).toBe(30);
    // a meeting with nothing between them: owed, not paid
    const idle = step({ familiarity: 30 }, [], { met: true, days: 2 });
    expect(idle.r.familiarity).toBe(30);
    expect(idle.r.pending).toBeGreaterThan(0);
    // another idle meeting replaces what was owed, it does not pile up
    const again = step(idle.next, [], { met: true, days: 2 });
    expect(again.r.pending).toBe(idle.r.pending);
    // the first exchange pays it, even a routine one that teaches nothing by itself
    const paid = step(again.next, [e("compliment")]);
    expect(paid.r.familiarity).toBeGreaterThan(30);
    expect(paid.r.pending).toBe(0);
    expect(step(paid.next, [e("compliment")]).r.familiarity).toBe(paid.r.familiarity);
  });

  it("the same event id within two turns gives nothing the second time; after a turn it counts again", () => {
    const one = step({ familiarity: 10 }, [e("shared_secret")]);
    expect(one.r.familiarity).toBeGreaterThan(10);
    const two = step(one.next, [e("shared_secret")]);
    expect(two.r.familiarity).toBe(one.r.familiarity);
    expect(two.r.ids).toEqual([]);
    const three = step(two.next, [e("shared_secret")]);
    expect(three.r.familiarity).toBeGreaterThan(two.r.familiarity);
  });

  it("a conflict or a lie found out teaches as much as trust: knowledge grows while trust falls", () => {
    const lie = step({ familiarity: 20 }, [e("caught_lying", "significant", "out")]);
    expect(lie.r.familiarity).toBeGreaterThan(20);
    const turn = P.applyTurn({ name: N, prev: { stats: stats({}), pulse: { excitement: 12, arousal: 9 }, hostility: null }, soul: undefined, cls: "neutral", events: [e("insult")] });
    expect(turn.stats.affection).toBeLessThan(0);
    expect(step({ familiarity: 20 }, [e("insult")]).r.familiarity).toBeGreaterThan(20);
  });

  it("events with others or by others to others teach nothing about the user; it never falls", () => {
    const other = { ...e("shared_secret"), from: "Bram", to: N };
    expect(step({ familiarity: 20 }, [other]).r.familiarity).toBe(20);
    for (const ev of [e("broke_up"), e("betrayed_secret", "pivotal"), e("attacked_her", "pivotal")]) {
      expect(step({ familiarity: 60 }, [ev]).r.familiarity).toBeGreaterThanOrEqual(60);
    }
  });

  it("returns diminish as it rises, and it stays within 0..100", () => {
    const low = step({ familiarity: 10 }, [e("shared_vulnerability", "pivotal")]).r.gain;
    const high = step({ familiarity: 80 }, [e("shared_vulnerability", "pivotal")]).r.gain;
    expect(high).toBeLessThan(low / 5);
    expect(play(2000, 4, (t) => RICH[t % RICH.length])).toBeLessThanOrEqual(100);
  });

  it("days spent together count once there is an exchange", () => {
    const apart = step({ familiarity: 20 }, [e("long_talk")], { met: true, days: 0 }).r.familiarity;
    const together = step({ familiarity: 20 }, [e("long_talk")], { met: true, days: 2 }).r.familiarity;
    expect(together).toBeGreaterThan(apart);
  });

  it("is deterministic: the same entry and events give the same result", () => {
    const prev = { familiarity: 33.3, familiarityRun: 4, familiarityIds: ["gift"] };
    const a = P.familiarityStep({ name: N, prev, events: RICH[1], present: true, met: false, days: 0 });
    const b = P.familiarityStep({ name: N, prev: JSON.parse(JSON.stringify(prev)), events: RICH[1], present: true, met: false, days: 0 });
    expect(a).toEqual(b);
  });
});

describe("start, legacy entries and reseed", () => {
  it("the soul's value when known; else an estimate from the start values, low", () => {
    expect(P.familiarityStart({ familiarity: 70 }, "ally")).toBe(70);
    expect(P.familiarityStart({ start: { trust: 20, comfort: 20, affection: 20 } }, "ally")).toBe(16);
    expect(P.familiarityStart({}, "neutral")).toBe(0);
    expect(P.familiarityStart(undefined, "neutral")).toBe(0);
    expect(P.soulFamiliarity({ familiarity: 140 })).toBe(100);
    // read as normalizeSoul and clampSoul read it: a numeric string is its number
    expect(P.soulFamiliarity({ familiarity: "40" })).toBe(40);
    expect(P.soulFamiliarity({ familiarity: "lots" })).toBeUndefined();
    expect(P.soulFamiliarity({})).toBeUndefined();
  });

  it("a legacy entry is backfilled from its numbers, so a long chat is not reset to strangers", () => {
    const old = { cls: "ally", stats: stats({ trust: 70, comfort: 60, affection: 65 }) };
    const re = P.familiarityReseed(old, { class: "ally", familiarity: 5 });
    expect(re.familiarity).toBe(50);
    // capped at the estimate's ceiling; the seed is the start it would have had: the soul's 5, so nothing shifts
    expect(re.familiaritySeed).toBe(5);
    expect(P.familiarityReseed({ cls: "ally", stats: stats({}) }, { familiarity: 60 }).familiarity).toBe(60);
    // numbers that already make a warm bond know the user at least a little
    const loyal = { cls: "ally", stats: stats({ trust: 55, respect: 45 }) };
    expect(P.constellationOf(loyal.stats, "ally").id).toBe("loyal");
    expect(P.familiarityOf(loyal, {})).toBe(25);
  });

  it("a later edit of the soul's familiarity moves it by the difference; an unknown soul moves nothing", () => {
    const entry = { cls: "ally", stats: stats({}), familiarity: 34, familiaritySeed: 10 };
    expect(P.familiarityReseed(entry, { familiarity: 30 })).toMatchObject({ familiarity: 54, familiaritySeed: 30 });
    expect(P.familiarityReseed(entry, { familiarity: 0 })).toMatchObject({ familiarity: 24, familiaritySeed: 0 });
    expect(P.familiarityReseed(entry, {})).toBe(entry);
    expect(P.familiarityReseed(entry, { familiarity: 10 })).toBe(entry);
  });
});

describe("the bond words", () => {
  const passion = stats({ trust: 50, comfort: 50, attraction: 70, respect: 10, affection: 60 });
  const romance = stats({ trust: 30, comfort: 10, attraction: 50, affection: 50 });
  const line = (s: any, f?: number, cls = "romantic") => P.bondLine(s, cls, "Sam", [], f) as string;

  it("a stranger with a strong attraction is not deeply in love", () => {
    expect(P.constellationOf(passion, "romantic").id).toBe("passion");
    const text = line(passion, 8);
    expect(text).toBe("Bond with Sam: intensely drawn to Sam and fond of Sam, though they still know little of each other.");
    expect(text).not.toContain("deeply in love");
    // unknown: the moderate wording, no qualifier; known from 40: the full words
    expect(line(passion)).toBe("Bond with Sam: intensely drawn to Sam and fond of Sam.");
    expect(line(passion, 30)).toBe("Bond with Sam: intensely drawn to Sam and fond of Sam.");
    expect(line(passion, 40)).toBe("Bond with Sam: deeply in love with Sam.");
  });

  it("a married couple keeps the full words", () => {
    expect(line(passion, 90)).toBe("Bond with Sam: deeply in love with Sam.");
    expect(line(romance, 90)).toBe("Bond with Sam: romantic: drawn to Sam, fond of Sam and trusting.");
  });

  it("estranged childhood friends and long-time rivals know the user well", () => {
    const estranged = stats({ trust: -25, comfort: -10, affection: -5 });
    expect(line(estranged, 80, "neutral")).toBe("Bond with Sam: guarded around Sam; knows Sam well.");
    expect(line(estranged, 30, "neutral")).toBe("Bond with Sam: guarded around Sam.");
    const rivals = stats({ trust: -10, respect: 60 });
    expect(line(rivals, 70, "neutral")).toBe("Bond with Sam: respects Sam more than trusts Sam; knows Sam well.");
  });

  it("warm bonds say they still know little of each other; devoted is strongly attached; one qualifier at most", () => {
    const devoted = stats({ trust: 65, comfort: 45, affection: 65 });
    expect(line(devoted, 10, "ally")).toBe("Bond with Sam: strongly attached to Sam, though they still know little of each other.");
    expect(line(devoted, 30, "ally")).toBe("Bond with Sam: deeply attached to Sam and would stand by Sam.");
    const friends = stats({ trust: 35, comfort: 35, affection: 35 });
    expect(line(friends, 20, "ally")).toBe("Bond with Sam: friends with Sam: trust, ease and warmth, though they still know little of each other.");
    const infatuated = stats({ attraction: 40, trust: 5 });
    expect(line(infatuated, 5)).toBe("Bond with Sam: infatuated with Sam, though the heart is not yet in it and they still know little of each other.");
    expect(line(infatuated, 5).split("though").length).toBe(2);
  });

  it("friendly stops saying they are still getting to know each other once they know each other; the rest is as before", () => {
    const friendly = stats({ trust: 20, comfort: 20, affection: 20 });
    expect(line(friendly, 50, "ally")).toBe("Bond with Sam: friendly with Sam.");
    expect(line(friendly, 10, "ally")).toBe("Bond with Sam: friendly with Sam, still getting to know each other.");
    expect(line(friendly, undefined, "ally")).toBe("Bond with Sam: friendly with Sam, still getting to know each other.");
  });

  it("no numbers, and a qualifier costs a few words only", () => {
    for (const f of [undefined, 0, 10, 30, 50, 90]) for (const s of [passion, romance]) expect(line(s, f)).not.toMatch(/[0-9]/);
    expect(line(romance, 5).length - line(romance, 50).length).toBeLessThanOrEqual(45);
  });
});

describe("the soul's familiarity in the plugin", () => {
  it("normalizeSoul keeps an integer 0..100 outside the start values; anything else is unknown", () => {
    expect(P.normalizeSoul({ familiarity: 45 }).familiarity).toBe(45);
    expect(P.normalizeSoul({ familiarity: 45.6 }).familiarity).toBe(46);
    expect(P.normalizeSoul({ familiarity: 300 }).familiarity).toBe(100);
    expect(P.normalizeSoul({ familiarity: -4 }).familiarity).toBe(0);
    expect(P.normalizeSoul({ familiarity: 0 }).familiarity).toBe(0);
    expect(P.normalizeSoul({ familiarity: "lots" })).not.toHaveProperty("familiarity");
    expect(P.normalizeSoul({ familiarity: null })).not.toHaveProperty("familiarity");
    expect(P.normalizeSoul({})).not.toHaveProperty("familiarity");
    // the ±20 start clamp does not touch it
    expect(P.normalizeSoul({ start: { trust: 40 }, familiarity: 80 })).toMatchObject({ start: { trust: 20 }, familiarity: 80 });
  });
});

describe("the profile's relationships for the rating call", () => {
  const card = (profile: any) => ({ name: "Mira", extensions: { molfar_profile: profile } });

  it("rows about the user first, then the others, then the relationship goal; cast rows labelled by member", () => {
    const text = P.profileRelationsText(
      card({
        identity: { first: "Mira" },
        relationships: [{ name: "Oren", relation: "brother", notes: "" }, { name: "{{user}}", relation: "childhood friend", notes: "grew up next door, apart for ten years" }],
        goals: { relationships: "win back {{user}}'s trust" },
        cast: [{ identity: { first: "Tamsin" }, relationships: [{ name: "Robin", relation: "rival", notes: "" }] }],
      }),
      ["Robin"],
    );
    expect(text.split("\n")).toEqual([
      "Relationships (from the profile):",
      "- Mira, toward {{user}}: childhood friend; grew up next door, apart for ten years",
      "- Tamsin, toward Robin: rival",
      "- Mira, toward Oren: brother",
      "Mira, relationship goal: win back {{user}}'s trust",
    ]);
  });

  it("one character: no labels; an object keyed by name works; nothing to say is empty", () => {
    expect(P.profileRelationsText(card({ relationships: { you: "neighbour" } }), [])).toBe("Relationships (from the profile):\n- you: neighbour");
    expect(P.profileRelationsText(card({ relationships: [] }), [])).toBe("");
    expect(P.profileRelationsText({ name: "x" }, [])).toBe("");
  });

  it("has its own limit, and the rows about the user survive it", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: "Person " + i, relation: "x".repeat(300), notes: "" }));
    const text = P.profileRelationsText(card({ relationships: [...many, { name: "{{user}}", relation: "old friend", notes: "" }] }), []);
    expect(text.length).toBeLessThanOrEqual(2000 + 40);
    expect(text.split("\n")[1]).toBe("- {{user}}: old friend");
  });
});

describe("the Dashboard's word for it", () => {
  it("barely, a little, fairly well, well, through and through", async () => {
    // src/lib/dashboard pulls the store (and the engine's window layer) in, which reads location once at load
    (globalThis as { location?: unknown }).location ??= { pathname: "/app/user/roleplay/", search: "", hash: "" };
    const { familiarityBand } = await import("../src/lib/dashboard");
    expect([0, 9, 10, 24, 25, 59, 60, 84, 85, 100].map(familiarityBand)).toEqual(["barely", "barely", "little", "little", "fair", "fair", "well", "well", "through", "through"]);
  });
});
