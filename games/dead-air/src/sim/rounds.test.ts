import { Rng } from "@bg/core";
import { describe, expect, it } from "vitest";
import { BANK } from "./bank";
import { CATEGORY_IDS } from "./questions";
import { LIVE, QUICK_TIERS, ROUND_LENGTH, Round, liveTierOdds } from "./rounds";

const quick = (seed = 1, relaxed = false) => new Round({ mode: "quick", bank: BANK, seed, relaxed });
const live = (seed = 1, relaxed = false) => new Round({ mode: "live", bank: BANK, seed, relaxed });

/** Answer every question right or wrong until the round ends. */
function play(r: Round, right: boolean, secondsLeft = 6): void {
  while (!r.over) {
    const p = r.begin()!;
    r.answer(right ? p.correct : (p.correct + 1) % 4, secondsLeft);
  }
}

describe("Quick 10", () => {
  it("has 10 questions, tiers 1,1,1,2,2,2,2,3,3,3 in that order", () => {
    const r = quick();
    const tiers: number[] = [];
    while (!r.over) {
      const p = r.begin()!;
      tiers.push(p.question.tier);
      r.answer(p.correct, 6);
    }
    expect(tiers).toEqual([...QUICK_TIERS]);
    expect(r.count).toBe(ROUND_LENGTH);
  });
  it("uses 10 different categories", () => {
    const r = quick(7);
    const cats = new Set<string>();
    while (!r.over) {
      const p = r.begin()!;
      cats.add(p.question.cat);
      r.answer(p.correct, 6);
    }
    expect(cats.size).toBe(10);
  });
  it("has no lives and ends after 10 whatever the answers", () => {
    const r = quick();
    play(r, false);
    expect(r.count).toBe(10);
    expect(r.lives).toBe(0);
    expect(r.over).toBe(true);
    expect(r.begin()).toBeNull();
  });
  it("is reproducible from its seed", () => {
    const ids = (seed: number) => {
      const r = quick(seed);
      const out: string[] = [];
      while (!r.over) {
        const p = r.begin()!;
        out.push(`${p.question.id}:${p.options.join("/")}`);
        r.answer(p.correct, 6);
      }
      return out;
    };
    expect(ids(5)).toEqual(ids(5));
    expect(ids(5)).not.toEqual(ids(6));
  });
  it("avoids questions already seen while fresh ones remain", () => {
    const first = quick(3);
    play(first, true);
    const second = new Round({ mode: "quick", bank: BANK, seed: 3, seen: first.used });
    play(second, true);
    for (const id of second.used) expect(first.used.has(id), id).toBe(false);
  });
  it("puts the correct answer on different pads across questions", () => {
    const pads = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const p = quick(seed).begin()!;
      pads.add(p.correct);
    }
    expect(pads.size).toBeGreaterThan(1);
  });
});

describe("answers and scoring in a round", () => {
  it("scores a correct Safe answer and grows the streak", () => {
    const r = quick();
    const p = r.begin()!;
    const a = r.answer(p.correct, 6);
    expect(a.correct).toBe(true);
    expect(a.won).toBe(125);
    expect(r.score).toBe(125);
    expect(r.streak).toBe(1);
  });
  it("pays the stake multiplier and the streak bonus on the next answer", () => {
    const r = quick();
    let p = r.begin()!;
    r.answer(p.correct, 6);
    p = r.begin()!;
    r.setStake("bold");
    const a = r.answer(p.correct, 6);
    expect(a.won).toBe(Math.round(125 * 2 * 1.1));
  });
  it("takes the miss cost for the stake and resets the streak", () => {
    const r = quick();
    let p = r.begin()!;
    r.answer(p.correct, 12);
    p = r.begin()!;
    r.answer(p.correct, 12);
    const before = r.score;
    p = r.begin()!;
    r.setStake("bold");
    const a = r.answer((p.correct + 1) % 4, 6);
    expect(a.correct).toBe(false);
    expect(a.lost).toBe(100);
    expect(r.score).toBe(before - 100);
    expect(r.streak).toBe(0);
  });
  it("counts dead air as a miss with the stake cost, and no pad chosen", () => {
    const r = quick();
    r.begin();
    r.setStake("wild");
    const a = r.answer(null, 0);
    expect(a.deadAir).toBe(true);
    expect(a.correct).toBe(false);
    expect(a.choice).toBeNull();
    expect(r.score).toBe(0);
  });
  it("starts every question on Safe", () => {
    const r = quick();
    r.begin();
    r.setStake("wild");
    r.answer(null, 0);
    r.begin();
    expect(r.stake).toBe("safe");
  });
  it("throws when answering with no question showing", () => {
    expect(() => quick().answer(0, 5)).toThrow();
  });
});

describe("Go live", () => {
  it("starts with 3 lives and loses one per miss until the run ends", () => {
    const r = live();
    play(r, false);
    expect(r.count).toBe(3);
    expect(r.lives).toBe(0);
    expect(r.over).toBe(true);
  });
  it("gains a life for each 5 in a row, up to 5 lives", () => {
    const r = live();
    for (let i = 0; i < 30; i++) {
      const p = r.begin()!;
      r.answer(p.correct, 6);
    }
    expect(r.lives).toBe(LIVE.maxLives);
    expect(r.over).toBe(false);
  });
  it("gives the extra life on exactly the 5th in a row", () => {
    const r = live();
    const gained: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      const p = r.begin()!;
      gained.push(r.answer(p.correct, 6).lifeGained);
    }
    expect(gained).toEqual([false, false, false, false, true]);
    expect(r.lives).toBe(4);
  });
  it("draws tier 1 only for the first 3 questions", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = live(seed);
      for (let i = 0; i < 3; i++) {
        const p = r.begin()!;
        expect(p.question.tier).toBe(1);
        r.answer(p.correct, 6);
      }
    }
  });
  it("never repeats a category back to back or a question within a run", () => {
    const r = live(9);
    let last = "";
    const ids = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const p = r.begin()!;
      expect(p.question.cat).not.toBe(last);
      expect(ids.has(p.question.id)).toBe(false);
      ids.add(p.question.id);
      last = p.question.cat;
      r.answer(p.correct, 6);
    }
  });
  it("odds: tier 3 grows 5% a question from the 4th, capped at 50%, and tier 1 keeps a 10% floor", () => {
    expect(liveTierOdds(1)).toEqual({ t1: 1, t2: 0, t3: 0 });
    expect(liveTierOdds(4).t3).toBeCloseTo(0.05);
    expect(liveTierOdds(13).t3).toBe(0.5);
    expect(liveTierOdds(40).t3).toBe(0.5);
    expect(liveTierOdds(40).t1).toBeCloseTo(0.1);
    for (const k of [1, 4, 8, 15, 30]) {
      const o = liveTierOdds(k);
      expect(o.t1 + o.t2 + o.t3).toBeCloseTo(1);
      expect(o.t2).toBeGreaterThanOrEqual(0);
    }
  });
  it("Relaxed: the clock is 18 s and dead air costs no life", () => {
    const r = live(1, true);
    expect(r.allowed).toBe(18);
    r.begin();
    const a = r.answer(null, 0);
    expect(a.lifeLost).toBe(false);
    expect(r.lives).toBe(3);
  });
  it("Relaxed still loses a life on a wrong answer", () => {
    const r = live(1, true);
    const p = r.begin()!;
    const a = r.answer((p.correct + 1) % 4, 10);
    expect(a.lifeLost).toBe(true);
    expect(r.lives).toBe(2);
  });
  it("Second chance gives one life back once the run is over, and only then", () => {
    const r = live();
    expect(r.grantSecondChance()).toBe(false);
    play(r, false);
    expect(r.grantSecondChance()).toBe(true);
    expect(r.lives).toBe(1);
    expect(r.over).toBe(false);
    expect(quick().grantSecondChance()).toBe(false);
  });
});

describe("Specialist round", () => {
  it("is 10 questions from one category, tiers 2 and 3 only", () => {
    const r = new Round({ mode: "specialist", bank: BANK, seed: 4, category: "music" });
    const seen: string[] = [];
    while (!r.over) {
      const p = r.begin()!;
      expect(p.question.cat).toBe("music");
      expect([2, 3]).toContain(p.question.tier);
      seen.push(p.question.id);
      r.answer(p.correct, 6);
    }
    expect(new Set(seen).size).toBe(10);
  });
  it("needs a category", () => {
    expect(() => new Round({ mode: "specialist", bank: BANK, seed: 1 })).toThrow();
  });
});

describe("a round always ends (no soft-lock)", () => {
  it("every mode finishes within a bounded number of questions, even answering at random", () => {
    for (const mode of ["quick", "live", "specialist"] as const) {
      const rng = new Rng(11);
      const r = new Round({ mode, bank: BANK, seed: 2, category: CATEGORY_IDS[0] });
      let n = 0;
      while (!r.over && n < 500) {
        r.begin();
        r.answer(rng.chance(0.3) ? null : rng.int(0, 3), rng.range(0, 12));
        n++;
      }
      expect(r.over, mode).toBe(true);
    }
  });
});
