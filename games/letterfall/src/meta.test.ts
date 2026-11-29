import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, SKINS, WORDBOOK_MAX, Wordbook, createMeta, recordRound, seedFor, titleLine } from "./meta";

const setup = () => {
  const storage = new SafeStorage("lf-test", null);
  return { storage, meta: createMeta(storage), book: new Wordbook(storage) };
};
const round = (score: number, words: string[] = ["cat", "dog"], longest = 3) => ({ score, words, longest });

describe("Letterfall meta", () => {
  it("uses the date seed for the daily board and a random one otherwise", () => {
    const { meta } = setup();
    expect(seedFor(meta, true)).toBe(meta.daily().seed);
    expect(seedFor(meta, true)).toBe(seedFor(meta, true));
    expect(seedFor(meta, false, () => 0.5)).toBe(Math.floor(0.5 * 0xffffffff));
  });

  it("starts with the paper skin only", () => {
    const { meta } = setup();
    expect(meta.has("skin-paper")).toBe(true);
    expect(meta.has("skin-wood")).toBe(false);
    expect(SKINS).toHaveLength(8);
    expect(ACHIEVEMENTS).toHaveLength(10);
  });

  it("a normal round goes to the history and the streak, not the daily", () => {
    const { meta, book } = setup();
    recordRound(meta, book, round(120), false);
    expect(meta.history().map((h) => h.score)).toEqual([120]);
    expect(meta.daily().done).toBe(false);
    expect(meta.streak().count).toBe(1);
  });

  it("a daily round sets the daily best once per day and keeps the best on a second try", () => {
    const { meta, book } = setup();
    const a = recordRound(meta, book, round(200), true);
    expect(a.firstDaily).toBe(true);
    expect(a.lines[0]).toBe("Daily best: 200");
    const b = recordRound(meta, book, round(150), true);
    expect(b.firstDaily).toBe(false);
    expect(b.dailyBest).toBe(200);
    expect(meta.stat("dailies")).toBe(1);
  });

  it("unlocks skins from the counters and says so once", () => {
    const { meta, book } = setup();
    const words = Array.from({ length: 100 }, (_, i) => `a${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`);
    const r = recordRound(meta, book, round(50, words, 3), false);
    expect(r.skins).toEqual(["Wood"]);
    expect(r.lines).toContain("New tile skin: Wood");
    expect(r.lines).toContain("Achievement: 100 words found");
    const again = recordRound(meta, book, round(50, [], 3), false);
    expect(again.skins).toEqual([]);
  });

  it("a 7-letter word unlocks the gold skin and its achievement", () => {
    const { meta, book } = setup();
    const r = recordRound(meta, book, round(90, ["planets"], 7), false);
    expect(r.skins).toContain("Gold");
    expect(r.lines).toContain("Achievement: A 7-letter word");
  });

  it("titleLine reads the streak and the daily", () => {
    const { meta, book } = setup();
    expect(titleLine(meta)).toContain("No streak yet: play today to start one");
    recordRound(meta, book, round(10), true);
    expect(titleLine(meta)).toContain("Today's board done. Best 10");
  });
});

describe("Wordbook", () => {
  it("counts distinct words, saves them and loads them back", () => {
    const { storage, book } = setup();
    expect(book.add(["cat", "dog", "cat"])).toBe(2);
    expect(book.add(["cat"])).toBe(0);
    expect(new Wordbook(storage).size).toBe(2);
    expect(book.longest(1)).toEqual(["cat"]);
  });

  it("drops a record that fails its shape check", () => {
    const storage = new SafeStorage("lf-bad", null);
    storage.set("wordbook", { v: 1, words: ["cat", 7] });
    expect(new Wordbook(storage).size).toBe(0);
    storage.set("wordbook", { v: 2, words: ["cat"] });
    expect(new Wordbook(storage).size).toBe(0);
    storage.set("wordbook", "nonsense");
    expect(new Wordbook(storage).size).toBe(0);
  });

  it("keeps at most 3,000 words", () => {
    const { book } = setup();
    const many: string[] = [];
    for (let i = 0; i < WORDBOOK_MAX + 50; i++) many.push(`${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + (Math.floor(i / 26) % 26))}${String.fromCharCode(97 + Math.floor(i / 676))}`);
    book.add(many);
    expect(book.size).toBe(WORDBOOK_MAX);
  });
});
