import { describe, expect, it } from "bun:test";
import * as relations from "../plugins/relations/plugin.js";

type Edge = { from: string; to: string; rung?: number; by?: string; ties?: { type: string; label?: string }[] };
const fromAnna = (edges: Edge[]) => edges.find((edge) => edge.from === "Anna" && edge.to === "Bram");
const fromBram = (edges: Edge[]) => edges.find((edge) => edge.from === "Bram" && edge.to === "Anna");
const anna = { from: "Anna", to: "Bram", role: "colleague", warmth: "wary" };
const person = { stats: {}, pulse: {} };
const roster = { Anna: person, Bram: person, Player: person };

function fixture(reverseTies: Edge["ties"] = []) {
  const files = new Map<string, string>();
  const put = (key: string, value: unknown) => { files.set(key, JSON.stringify(value)); };
  put("chats/scene.meta.json", { characterId: "anna", userName: "Player", model: "local/mock" });
  put("characters/anna/card.json", { name: "Anna", extensions: { molfar_soul: { v: 1, characters: { Anna: { class: "ally" } } } } });
  put("dashboard/config.json", { mode: "manual", autoSoul: false });
  const msg = (id: string, text: string, swipe = 0) => ({ id, role: "char", name: "Anna", text, swipe });
  const first = msg("greeting", "Bram waved.");
  const latest = msg("reply", "Anna thanked Bram.");
  const setLine = (messages = [first, latest]) => {
    files.set("chats/scene.jsonl", messages.map((message) => JSON.stringify(message)).join("\n"));
  };
  setLine();
  const earlier = { turn: 1, chars: roster, present: ["Anna", "Bram"], edges: [anna] };
  const reverse = { from: "Bram", to: "Anna", role: "colleague", warmth: "warm", ties: reverseTies };
  put("dashboard/state/scene.json", {
    snapshots: { "greeting#0": earlier, "reply#0": { ...earlier, turn: 2, edges: [anna, reverse] } },
  });
  const replies: Record<string, unknown> = {};
  const host = {
    fs: {
      read: (key: string) => files.get(key),
      write: (key: string, data: string) => { files.set(key, data); },
      list: (key: string) => [...files.keys()].filter((file) => file.startsWith(`${key}/`)).map((file) => file.slice(key.length + 1)),
      remove: (key: string) => { files.delete(key); },
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: () => {}, results: replies },
    log: () => {},
  };
  const call = (method: string, path: string, body?: Record<string, unknown>, query?: Record<string, string>, stash?: unknown) =>
    relations.handleRoute({ method, path, body, query, stash }, host);
  const save = (body: Record<string, unknown>) =>
    call("POST", "/dashboard/pair", { chatId: "scene", from: "Anna", to: "Bram", ...body });
  const get = () => call("GET", "/dashboard/state", undefined, { chatId: "scene", view: "1" }).json.view;
  const continueWith = (editWhileWaiting: () => void) => {
    setLine([first, latest, msg("third", "Bram shared a confidence.")]);
    const request = { chatId: "scene", op: "send" };
    const pending = call("POST", "/dashboard/update", request);
    expect(pending.__llmPending).toBeTruthy();
    editWhileWaiting();
    replies.sensor = { model: "local/mock", text: JSON.stringify({
      present: ["Anna", "Bram"], pairEvents: [{ from: "Bram", to: "Anna", event: "confided" }],
    }) };
    return call("POST", "/dashboard/update", request, undefined, pending.stash).json;
  };
  return { save, get, setLine, msg, first, latest, continueWith };
}

describe("POST /dashboard/pair", () => {
  it("saves one side and mirrors shared ties without adding the one-sided tie to its reverse", () => {
    const f = fixture([{ type: "other", label: "mentor" }]);
    const result = f.save({ rung: 5, ties: [{ type: "parent" }, { type: "crush" }] });
    expect(result.json.ok).toBe(true);
    expect(fromAnna(result.json.edges)).toMatchObject({ role: "colleague", rung: 5, by: "player", ties: [{ type: "parent" }, { type: "crush" }] });
    expect(fromBram(result.json.edges)?.ties).toEqual([{ type: "other", label: "mentor" }, { type: "child" }]);
    expect(f.get().edges).toEqual(result.json.edges);

    const release = f.save({ auto: true });
    expect(fromAnna(release.json.edges)?.by).toBeUndefined();
    expect(fromAnna(f.get().edges)).toMatchObject({ rung: 5, ties: [{ type: "parent" }, { type: "crush" }] });
  });

  it("rejects the player, a self-pair, an unknown character, invalid ties and an overfull mirror", () => {
    const f = fixture([{ type: "crush" }, { type: "ex" }, { type: "partner" }, { type: "other", label: "mentor" }]);
    for (const to of ["Player", "Anna", "Unknown"]) {
      expect(f.save({ to, rung: 1, ties: [] }).json.ok).toBe(false);
    }
    for (const ties of [[{ type: "other", label: " " }], [{ type: "made-up" }], [{ type: "sibling" }, { type: "sibling" }]]) {
      expect(f.save({ rung: 5, ties }).json.ok).toBe(false);
    }
    expect(f.save({ rung: 3, ties: [{ type: "boss" }] }).json.code).toBe("pair-tie-limit");
    expect(fromAnna(f.get().edges)).toEqual(anna);
  });

  it("keeps a manual edit made while the sensor was reading and hides it when its swipe leaves the active line", () => {
    const f = fixture();
    const result = f.continueWith(() => {
      expect(f.save({ rung: 6, ties: [{ type: "sibling" }] }).json.ok).toBe(true);
    });
    expect(result).toMatchObject({ ok: true });
    expect(fromAnna(f.get().edges)).toMatchObject({ rung: 6, by: "player", ties: [{ type: "sibling" }] });
    f.setLine([f.first, f.latest, f.msg("third", "A different reply.", 1)]);
    expect(fromAnna(f.get().edges)).toEqual(anna);
  });
});
