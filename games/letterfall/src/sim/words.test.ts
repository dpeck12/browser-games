import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { WORDS } from "./test-words";
import { WordList } from "./words";

const KNOWN = ("cat dog house table river stone melon tones planet garden window silver market purple bridge castle forest " +
  "tiger monkey orange yellow whale shark apple grape lemon bread water fire earth wind cloud storm light dark music dance " +
  "paper pencil school teacher doctor farmer artist singer writer driver flower garden valley mountain island ocean desert " +
  "jungle winter summer spring autumn morning evening night happy brave quiet loud swift gentle strong simple clever bright " +
  "round square circle triangle letter number word line point plain train plane truck wheel engine motor pedal brake clutch " +
  "sugar honey butter cheese cream sauce salad soup pasta rice beans corn wheat flour yeast bacon").split(" ").filter((w) => w.length >= 3 && w.length <= 10);

describe("word list", () => {
  it("is loaded with a plausible size", () => {
    expect(WORDS.size).toBeGreaterThan(100_000);
  });

  it("accepts 200 known words", () => {
    const words = [...new Set([...KNOWN, ...WORDS.words.filter((_, i) => i % 600 === 0)])].slice(0, 200);
    expect(words.length).toBe(200);
    for (const w of words) expect(WORDS.has(w), w).toBe(true);
  });

  it("rejects 200 non-words and block-list entries", () => {
    const blocked = readFileSync(fileURLToPath(new URL("../../data/blocklist.txt", import.meta.url)), "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    expect(blocked.length).toBeGreaterThan(30);
    for (const w of blocked) expect(WORDS.has(w), w).toBe(false);
    const fake: string[] = [];
    for (let i = 0; fake.length < 200 - blocked.length; i++) {
      const w = `${"qzxjvk"[i % 6]}${"bdfgh"[(i >> 3) % 5]}${"qzxjk"[(i >> 5) % 5]}${"vwxqz"[(i >> 2) % 5]}${i}`.replace(/\d/g, "q");
      if (!WORDS.has(w) && !fake.includes(w)) fake.push(w);
    }
    for (const w of fake) expect(WORDS.has(w), w).toBe(false);
  });

  it("holds only 3 to 10 letter lower-case words", () => {
    for (const w of WORDS.words) expect(w).toMatch(/^[a-z]{3,10}$/);
  });

  it("finds prefixes by binary search", () => {
    const small = new WordList(["cat", "catch", "dog"]);
    expect(small.hasPrefix("ca")).toBe(true);
    expect(small.hasPrefix("catch")).toBe(true);
    expect(small.hasPrefix("cb")).toBe(false);
    expect(small.hasPrefix("dz")).toBe(false);
    expect(small.hasPrefix("z")).toBe(false);
    expect(WORDS.hasPrefix("strea")).toBe(true);
    expect(WORDS.hasPrefix("qqq")).toBe(false);
  });
});
