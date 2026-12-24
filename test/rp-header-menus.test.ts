// The chat header: saved pins after the two doors to one place became one, and the model a reply will use.
import { describe, expect, it } from "bun:test";
import { migratePins } from "../src/lib/header-pins";
import { replyRef } from "../src/lib/reply-model";

describe("migratePins", () => {
  it("moves a pin of a removed second door to the one that stays, without repeats", () => {
    expect(migratePins(["edit:library", "record", "edit:world"], 3)).toEqual(["record", "world"]);
    expect(migratePins(["edit:fired", "edit:card", 7], 3)).toEqual(["lore", "edit:card"]);
  });
  it("keeps at most the limit", () => {
    expect(migratePins(["note", "lore", "record", "world"], 3)).toEqual(["note", "lore", "record"]);
  });
});

describe("replyRef", () => {
  const models = [{ ref: "p/first" }, { ref: "p/second" }];
  it("takes the picked model, else the first one offered, else nothing", () => {
    expect(replyRef("p/second", models)).toBe("p/second");
    expect(replyRef(null, models)).toBe("p/first");
    expect(replyRef(null, [])).toBeNull();
  });
});
