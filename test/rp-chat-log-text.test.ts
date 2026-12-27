/**
 * A plain-text chat log read into messages (Molfar.Vertep#291): `Name: text` with continuation lines, stamps and bold labels,
 * names that are really sentences ignored, the shape with the name on its own line, and the public chat-line shape for the importer.
 */
import { describe, expect, it } from "bun:test";
import { parseChatLog, sceneCalls, toChatLines } from "../src/lib/chat-log-text";

const LOG = `Ada: Hello Bram.
Bram: Hi. You came late.
Ada: The road was long.
She shakes the rain off her cloak.
Bram: Sit down. Note: the stew is cold.
`;

describe("parseChatLog", () => {
  it("reads Name: text, joins continuation lines and counts the speakers", () => {
    const r = parseChatLog(LOG);
    expect(r.messages.map((m) => m.speaker)).toEqual(["Ada", "Bram", "Ada", "Bram"]);
    expect(r.messages[2]!.text).toBe("The road was long.\nShe shakes the rain off her cloak.");
    expect(r.speakers).toEqual([{ name: "Ada", count: 2 }, { name: "Bram", count: 2 }]);
  });

  it("a label inside a message that appears only once is text, not a speaker", () => {
    const r = parseChatLog(LOG);
    expect(r.messages[3]!.text).toBe("Sit down. Note: the stew is cold.");
  });

  it("takes stamps and bold labels, in any case", () => {
    const r = parseChatLog("[12:30] **Ada:** one\n12:31 - Bram: two\n(12:32) ada: three\n**Bram**: four\n");
    expect(r.messages.map((m) => m.speaker)).toEqual(["Ada", "Bram", "Ada", "Bram"]);
    expect(r.messages.map((m) => m.text)).toEqual(["one", "two", "three", "four"]);
  });

  it("reads Windows line ends and a leading byte-order mark", () => {
    const r = parseChatLog("﻿Ada: one\r\nBram: two\r\nAda: three\r\n");
    expect(r.messages.length).toBe(3);
  });

  it("two names that appear once each are still a conversation", () => {
    const r = parseChatLog("Ada: hi\nBram: hello\n");
    expect(r.messages.length).toBe(2);
  });

  it("text without the shape, or with one speaker only, gives nothing", () => {
    expect(parseChatLog("Just a paragraph about a road.\nAnother one.").messages).toEqual([]);
    expect(parseChatLog("Ada: one\nAda: two\nAda: three").messages).toEqual([]);
    expect(parseChatLog("").messages).toEqual([]);
  });

  it("a sentence before a colon is no name", () => {
    const r = parseChatLog("Ada: one\nBram: two\nThe door creaked open and then he said: go\nAda: three\n");
    expect(r.messages.length).toBe(3);
    expect(r.messages[1]!.text).toBe("two\nThe door creaked open and then he said: go");
  });
});

describe("a name on its own line, then the text below it", () => {
  const said = (s: string) => parseChatLog(s).messages.map((m) => [m.speaker, m.text]);

  it("reads each name as a new message and keeps the blank lines inside one", () => {
    const r = parseChatLog("Ada\nHello, Bram.\n\nShe shakes the rain off.\n\n\n\nIs anyone in?\n\nBram\nHere.\n\nAda\nGood.\n\nBram\nSit down.\nThe stew is cold.\n");
    expect(r.messages).toEqual([
      { speaker: "Ada", text: "Hello, Bram.\n\nShe shakes the rain off.\n\nIs anyone in?" },
      { speaker: "Bram", text: "Here." },
      { speaker: "Ada", text: "Good." },
      { speaker: "Bram", text: "Sit down.\nThe stew is cold." },
    ]);
    expect(r.speakers).toEqual([{ name: "Ada", count: 2 }, { name: "Bram", count: 2 }]);
  });

  it("reads Ukrainian names, with an apostrophe, a hyphen or two words, in any case", () => {
    expect(said("Мар'яна\nДобрий вечір.\n\nЄвген Коваль\nЗаходь.\n\nАнна-Марія\nЯ теж тут.\n\nМАР'ЯНА\nДощ не вщухає.\n\nЄвген Коваль\nБачу.\n\nАнна-Марія\nІ я.\n")).toEqual([
      ["Мар'яна", "Добрий вечір."], ["Євген Коваль", "Заходь."], ["Анна-Марія", "Я теж тут."],
      ["Мар'яна", "Дощ не вщухає."], ["Євген Коваль", "Бачу."], ["Анна-Марія", "І я."],
    ]);
  });

  it("takes times, bold names, a blank line under the name, a title above and Windows line ends", () => {
    expect(said("The old mill\r\n12 May\r\n\r\n[12:30] **Ada**\r\n\r\none\r\n\r\n12:31 - Bram\r\n\r\ntwo\r\n\r\n**Ada**\r\nthree\r\n__Bram__\r\nfour\r\n"))
      .toEqual([["Ada", "one"], ["Bram", "two"], ["Ada", "three"], ["Bram", "four"]]);
  });

  it("a one-word answer under a name is what they said, however often it comes back", () => {
    expect(said("Ada\nReady\nBram\nYes\nAda\nSure\nBram\nYes\nAda\nReady\nBram\nGo then.\n"))
      .toEqual([["Ada", "Ready"], ["Bram", "Yes"], ["Ada", "Sure"], ["Bram", "Yes"], ["Ada", "Ready"], ["Bram", "Go then."]]);
  });

  it("words before a colon inside such a log are text", () => {
    const r = parseChatLog("Ada\nHello.\nNote: bring a lamp\nBram\nThen he said: go\nAda\nGoing.\nBram\nGood.\n");
    expect(r.speakers.map((s) => s.name)).toEqual(["Ada", "Bram"]);
    expect(r.messages[0]!.text).toBe("Hello.\nNote: bring a lamp");
  });

  it("a name that comes once is no speaker, and one speaker is no chat", () => {
    expect(said("Ada\nHello.\n\nBram\nHi.\n")).toEqual([]);
    expect(said("Ada\nHello.\n\nAda\nAnyone?\n\nAda\nWell.\n")).toEqual([]);
    const long = "Ada\nOne.\nBram\nTwo.\n".repeat(4) + "Cara\nI only pass by.\n" + "Ada\nThree.\nBram\nFour.\n";
    expect(parseChatLog(long).speakers).toEqual([{ name: "Ada", count: 5 }, { name: "Bram", count: 5 }]);
  });

  it("the Name: text shape is read as before, also with the same places written above its scenes", () => {
    const r = parseChatLog("Kitchen\nAda: one\nBram: two\nGarden\nAda: three\nKitchen\nBram: four\nGarden\nAda: five\n");
    expect(r.messages.map((m) => m.speaker)).toEqual(["Ada", "Bram", "Ada", "Bram", "Ada"]);
    expect(r.messages[1]!.text).toBe("two\nGarden");
    // a short exchange, each name once, whose text repeats two bare lines
    const short = parseChatLog("Ada: Listen.\nKnock\nWho is there\nSilence\nKnock again\nBram: Nobody.\nSilence\nIt is late\nKnock\nand he left\n");
    expect(short.messages.map((m) => m.speaker)).toEqual(["Ada", "Bram"]);
  });

  it("prose is no chat, even when short lines come back in it", () => {
    const prose = `The road to the mill

It had rained since morning, and the cart sank to its axles twice before noon.
Bram walked ahead with the lantern.

Silence

Nobody came out to meet them. The door stood open and the stove was cold.

Rain

Ada sat down on the step and counted what was left of the bread.

Silence

By evening the river had taken the lower fence.

Rain

They left at dawn.
`;
    expect(parseChatLog(prose).messages).toEqual([]);
    expect(parseChatLog("Вступ до історії.\nДруга стрічка.\nТретя стрічка.\nЧетверта стрічка.\nТиша\nНіхто не вийшов.\nДощ\nРіка піднялася.\nТиша\nСтемніло.\nДощ\nНа світанку вони пішли.\n").messages).toEqual([]);
  });

  it("a document that repeats its headings for every person is no chat", () => {
    const person = (n: string, a: string, b: string) => `${n}\n\nA short word about them.\n\n${a}\n\nTall, with grey eyes.\n\n${b}\n\nKeeps every promise.\n\n`;
    const names = ["Ada", "Bram", "Cara", "Dov"];
    expect(parseChatLog(names.map((n) => person(n, "Appearance", "Personality")).join("")).messages).toEqual([]);
    expect(parseChatLog(names.map((n) => person(n, "Зовнішність", "Характер")).join("")).messages).toEqual([]);
    // headings no list knows, with the person's name over each round of them
    expect(parseChatLog(names.map((n) => person(n, "Weapons", "Debts")).join("")).messages).toEqual([]);
    // titles that are no names do not help the headings pass
    expect(parseChatLog(names.map((n, i) => person(`${i + 1}. ${n}, of the mill`, "Appearance", "Personality")).join("")).messages).toEqual([]);
  });
});

describe("toChatLines and sceneCalls", () => {
  it("marks the player's speaker as the user and keeps the order by time", () => {
    const lines = toChatLines(parseChatLog(LOG).messages, "ada", 1_700_000_000_000);
    expect(lines.map((l) => l.is_user)).toEqual([true, false, true, false]);
    expect(lines.map((l) => l.name)).toEqual(["Ada", "Bram", "Ada", "Bram"]);
    const times = lines.map((l) => Date.parse(l.send_date));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("one model call per closed scene: a scene is maxMessages messages when the chat has no Dashboard data", () => {
    expect(sceneCalls(39)).toBe(0);
    expect(sceneCalls(40)).toBe(1);
    expect(sceneCalls(400)).toBe(10);
    expect(sceneCalls(400, 20)).toBe(20);
  });
});
