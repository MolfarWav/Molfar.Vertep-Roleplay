/** #629: a soul the Creator's wizard only began (the class and how well the user is known) is still rated from the card, and the user's words win over the rating. */
import { describe, expect, it } from "bun:test";

const P = (await import(new URL("../plugins/relations/plugin.js", import.meta.url).href)) as Record<string, any>;

const reply = JSON.stringify({ characters: { Marta: { class: "ally", familiarity: 80, pronouns: "she", traits: { shyness: 70 }, stats: { affection: 5 } } } });
function rate(soul: unknown, body: Record<string, unknown> = {}) {
  const files: Record<string, string> = {
    "characters/marta/card.json": JSON.stringify({ spec: "chara_card_v2", name: "Marta", description: "Runs a ferry.", extensions: { molfar_soul: { characters: { Marta: soul } } } }),
  };
  const asked: string[] = [];
  const host = {
    fs: {
      read: (p: string) => { if (!(p in files)) throw new Error(`no ${p}`); return files[p]; }, write: (p: string, s: string) => { files[p] = s; },
      list: (d = ".") => Object.keys(files).filter((p) => p.startsWith(`${d}/`)).map((p) => p.slice(d.length + 1).split("/")[0]), remove: (p: string) => { delete files[p]; },
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: (key: string) => { asked.push(key); }, results: {} as Record<string, unknown>, embed: () => {}, embedResults: {} }, net: { request: () => {}, results: {} }, log: () => {},
  };
  const req = { method: "POST", path: "/dashboard/soul/rate", query: {}, body: { characterId: "marta", ...body } };
  const first = P.handleRoute(req, host as never) as Record<string, any>;
  if (!asked.length) return { asked, out: first.json };
  host.llm.results[asked[0]!] = { text: reply, model: "m" };
  return { asked, out: (P.handleRoute({ ...req, stash: first.stash }, host as never) as Record<string, any>).json };
}

describe("a begun soul", () => {
  const begun = { pronouns: "she", class: "hostile", familiarity: 15, ratedBy: "user", begun: true };
  it("is rated by itself like a card without a soul, a finished one is not", () => {
    expect(rate(begun, { auto: true }).asked.length).toBe(1);
    expect(rate({ ...begun, begun: undefined }, { auto: true }).out).toEqual({ skipped: true });
  });
  it("keeps what the user chose for the start, and takes the rest from the rating", () => {
    const { out } = rate(begun);
    expect(out.ok).toBe(true);
    const soul = out.draft.characters.Marta;
    expect([soul.class, soul.familiarity, soul.traits.shyness]).toEqual(["hostile", 15, 70]);
    expect(soul.begun).toBeUndefined();
  });
});
