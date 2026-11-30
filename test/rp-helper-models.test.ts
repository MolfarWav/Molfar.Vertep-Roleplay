/**
 * #509: `src/lib/helper-models.ts` is the page's own copy of every helper's model chain. Each plugin keeps its copy
 * (plugins cannot import each other), so this checks the page against them on every combination of set fields.
 */
import { describe, expect, it } from "bun:test";
import { resolveHelperModels, helperRow, helpersOnSensor, EMPTY_INPUTS, type HelperModelInputs, type HelperId } from "../src/lib/helper-models";
import { playModel, buildModel } from "../plugins/world/plugin.js";
import { modelFor as meanwhileModel } from "../plugins/meanwhile/plugin.js";
import { letterModelSource } from "../plugins/letters/plugin.js";
import { resolveTaskModel } from "../plugins/profile/plugin.js";
import { soulModel } from "../plugins/relations/plugin.js";
import { modelFor as agentModel } from "../plugins/agents/plugin.js";

function memFs(files: Record<string, string>) {
  return {
    read: (p: string) => {
      if (!(p in files)) throw new Error("ENOENT " + p);
      return files[p]!;
    },
    write: (p: string, s: string) => { files[p] = s; },
    remove: (p: string) => { delete files[p]; },
    list: (dir: string) => Object.keys(files).filter((k) => k.startsWith(dir + "/")).map((k) => k.slice(dir.length + 1)),
  };
}

/** The workspace files that hold the inputs. */
function filesOf(i: HelperModelInputs): Record<string, string> {
  return {
    "settings.json": JSON.stringify({ model: i.appDefault, ui: { cardTasks: { model: i.cardTasks } } }),
    "dashboard/config.json": JSON.stringify({ sensorModel: i.sensor }),
    "litopys/config.json": JSON.stringify({ model: i.library }),
    "agents/config.json": JSON.stringify({ ...(i.agents ? { model: i.agents } : {}) }),
    "world/config.json": JSON.stringify({ model: i.worldPlay, buildModel: i.worldBuild }),
  };
}

/** Every combination of which of `keys` are set (each set to "c/<key>"); the other fields stay empty. */
function grid(keys: (keyof HelperModelInputs)[]): HelperModelInputs[] {
  const out: HelperModelInputs[] = [];
  for (let mask = 0; mask < 1 << keys.length; mask++) {
    const i = { ...EMPTY_INPUTS };
    keys.forEach((k, n) => { if (mask & (1 << n)) i[k] = "c/" + k; });
    out.push(i);
  }
  return out;
}

const SRC: Record<string, string> = { world: "own", config: "own", app: "app", sensor: "sensor", litopys: "litopys", chat: "chat", default: "default", none: "none" };
const rowOf = (i: HelperModelInputs, id: HelperId) => helperRow(resolveHelperModels(i), id)!;

/** The plugins always run inside a chat that has a model; the page may or may not know which. */
const CHAT = "c/chat";
const withChat = (keys: (keyof HelperModelInputs)[]) => grid(keys).flatMap((i) => [i, { ...i, chat: CHAT }]);
/** What the page must say for a plugin's pick: the chat's own model has no name when the page does not know the chat. */
const named = (i: HelperModelInputs, model: string, source: string): [string, string] => (source === "chat" && !i.chat ? ["", "chat"] : [model, source]);
const fromPlugin = (i: HelperModelInputs, from: string, model: string, names: Record<string, string> = SRC): [string, string] => named(i, model, from === "default" && !model ? "none" : names[from] ?? from);
/** Meanwhile's own field is "meanwhile", and its "world" is the World's field, which another helper owns. */
const MW_NAMES = { ...SRC, world: "world", meanwhile: "own" };

describe("helper models: the page agrees with every plugin's chain", () => {
  it("World DM after replies (playModel)", () => {
    for (const i of withChat(["worldPlay", "sensor", "library", "appDefault"])) {
      const p = playModel(memFs(filesOf(i)), { model: i.worldPlay }, { model: CHAT });
      expect([rowOf(i, "worldPlay").model, rowOf(i, "worldPlay").source]).toEqual(fromPlugin(i, p.from, p.model));
    }
  });

  it("World build (buildModel)", () => {
    for (const i of withChat(["worldBuild", "appDefault"])) {
      const p = buildModel(memFs(filesOf(i)), { buildModel: i.worldBuild }, { model: CHAT });
      expect([rowOf(i, "worldBuild").model, rowOf(i, "worldBuild").source]).toEqual(fromPlugin(i, p.from, p.model));
    }
  });

  it("Meanwhile (modelFor)", () => {
    for (const i of withChat(["meanwhile", "worldPlay", "sensor", "library", "appDefault"])) {
      const p = meanwhileModel(memFs(filesOf(i)), { model: i.meanwhile }, { model: CHAT });
      expect([rowOf(i, "meanwhile").model, rowOf(i, "meanwhile").source]).toEqual(fromPlugin(i, p.from, p.model, MW_NAMES));
    }
  });

  it("Letters (letterModelSource)", () => {
    for (const i of grid(["letters", "library", "appDefault"])) {
      const p = letterModelSource(memFs(filesOf(i)), { model: i.letters });
      const r = rowOf(i, "letters");
      expect([r.model, r.source]).toEqual([p.model, p.source === "config" ? "own" : p.source === "app" ? "default" : p.source]);
    }
  });

  it("Structure it and Fill empty (resolveTaskModel), a card with no model of its own", () => {
    for (const i of grid(["cardTasks", "sensor", "appDefault"])) {
      const p = resolveTaskModel(memFs(filesOf(i)), "", "");
      const r = rowOf(i, "cardTasks");
      expect([r.model, r.source]).toEqual([p.model, p.source]);
    }
  });

  it("Soul rating (soulModel), a card with no model of its own", () => {
    for (const i of withChat(["cardTasks", "sensor", "appDefault"])) {
      const p = soulModel(memFs(filesOf(i)), { sensorModel: i.sensor }, { model: CHAT }, "");
      expect(rowOf(i, "soul").model).toBe(named(i, p, p === CHAT ? "chat" : "x")[0]);
    }
  });

  it("Agents (modelFor), an agent with no model of its own", () => {
    for (const i of withChat(["agents", "sensor", "appDefault"])) {
      const p = agentModel(memFs(filesOf(i)), { model: CHAT }, "judge", "a1");
      expect(rowOf(i, "agents").model).toBe(named(i, p, p === CHAT ? "chat" : "x")[0]);
    }
  });

  it("Dashboard sensor: its own, else the chat's", () => {
    for (const i of withChat(["sensor"])) {
      const want = i.sensor ? [i.sensor, "own"] : i.chat ? [CHAT, "chat"] : ["", "chat"];
      expect([rowOf(i, "sensor").model, rowOf(i, "sensor").source]).toEqual(want);
    }
  });
});

describe("helper models: what the page says on its own", () => {
  it("the chat's model is not known on the page: the chain stops at 'chat' with no name", () => {
    const r = rowOf({ ...EMPTY_INPUTS, appDefault: "c/default" }, "worldPlay");
    expect([r.model, r.source]).toEqual(["", "chat"]);
  });

  it("Direction does not run without its model", () => {
    expect(rowOf({ ...EMPTY_INPUTS, appDefault: "c/default", sensor: "c/sensor" }, "direction").source).toBe("none");
    expect(rowOf({ ...EMPTY_INPUTS, direction: "c/dir" }, "direction")).toMatchObject({ model: "c/dir", source: "own" });
  });

  it("Library: its own, else the chat's", () => {
    expect(rowOf({ ...EMPTY_INPUTS, library: "c/lib", chat: "c/chat" }, "library")).toMatchObject({ model: "c/lib", source: "own" });
    expect(rowOf({ ...EMPTY_INPUTS, chat: "c/chat" }, "library")).toMatchObject({ model: "c/chat", source: "chat" });
  });

  it("names the helpers that run on the sensor model right now", () => {
    const rows = resolveHelperModels({ ...EMPTY_INPUTS, sensor: "c/sensor", worldPlay: "c/play", appDefault: "c/default" });
    // World has its own; Meanwhile falls to World's, not the sensor's; Soul and Structure it, Letters/Agents: sensor or later
    expect(helpersOnSensor(rows).sort()).toEqual(["agents", "cardTasks", "soul"]);
    expect(helpersOnSensor(resolveHelperModels({ ...EMPTY_INPUTS, sensor: "c/sensor" })).sort()).toEqual(["agents", "cardTasks", "meanwhile", "soul", "worldPlay"]);
  });

  it("a blank or spaced value counts as not set", () => {
    expect(rowOf({ ...EMPTY_INPUTS, sensor: "   ", chat: "c/chat" }, "sensor")).toMatchObject({ model: "c/chat", source: "chat" });
  });
});
