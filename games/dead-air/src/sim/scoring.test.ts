import { describe, expect, it } from "vitest";
import { STAKES, TIMING, breakEven, calibratedStake, correctPoints, rankFor, scoreAfterMiss, speedBonus, streakBonus } from "./scoring";

describe("speed bonus", () => {
  it("is 0 at 0 s left and 50 at the full 12 s", () => {
    expect(speedBonus(0)).toBe(0);
    expect(speedBonus(12)).toBe(50);
  });
  it("is 25 at the half way mark and 33 at 8 s (rounded)", () => {
    expect(speedBonus(6)).toBe(25);
    expect(speedBonus(8)).toBe(33);
  });
  it("clamps below 0 and above the allowed time", () => {
    expect(speedBonus(-3)).toBe(0);
    expect(speedBonus(30)).toBe(50);
  });
  it("scales to the Relaxed 18 s clock, so Relaxed is not worth more", () => {
    expect(speedBonus(18, TIMING.relaxed)).toBe(50);
    expect(speedBonus(9, TIMING.relaxed)).toBe(25);
  });
});

describe("stakes", () => {
  it("multiply a correct answer: Safe x1, Bold x2, Wild x3", () => {
    expect(correctPoints("safe", 6, 0)).toBe(125);
    expect(correctPoints("bold", 6, 0)).toBe(250);
    expect(correctPoints("wild", 6, 0)).toBe(375);
  });
  it("cost 0, 100 and 300 points on a miss", () => {
    expect(STAKES.safe.miss).toBe(0);
    expect(STAKES.bold.miss).toBe(100);
    expect(STAKES.wild.miss).toBe(300);
    expect(scoreAfterMiss(500, "safe")).toBe(500);
    expect(scoreAfterMiss(500, "bold")).toBe(400);
    expect(scoreAfterMiss(500, "wild")).toBe(200);
  });
  it("never take the score below 0", () => {
    expect(scoreAfterMiss(50, "wild")).toBe(0);
    expect(scoreAfterMiss(0, "bold")).toBe(0);
  });
});

describe("streak bonus", () => {
  it("adds 10% per answer in a row", () => {
    expect(streakBonus(0)).toBe(0);
    expect(streakBonus(1)).toBeCloseTo(0.1);
    expect(streakBonus(3)).toBeCloseTo(0.3);
  });
  it("is capped at 50% from 5 in a row", () => {
    expect(streakBonus(5)).toBeCloseTo(0.5);
    expect(streakBonus(9)).toBeCloseTo(0.5);
  });
  it("applies to the next correct answer", () => {
    expect(correctPoints("safe", 6, 5)).toBe(Math.round(125 * 1.5));
    expect(correctPoints("safe", 6, 12)).toBe(Math.round(125 * 1.5));
  });
});

describe("break-even maths from the design doc", () => {
  it("gives 0.44 and 0.62 for a 125-point answer", () => {
    const t = breakEven(125);
    expect(t.boldOverSafe).toBeCloseTo(0.444, 2);
    expect(t.wildOverBold).toBeCloseTo(0.615, 2);
  });
  it("tells a player who knows nothing (p 0.25) to take Safe, a half-knower Bold and a sure one Wild", () => {
    expect(calibratedStake(0.25, 125)).toBe("safe");
    expect(calibratedStake(0.5, 125)).toBe("bold");
    expect(calibratedStake(0.8, 125)).toBe("wild");
  });
  it("matches expected points: at the thresholds the stakes tie", () => {
    const s = 125;
    const ev = (m: number, miss: number, p: number) => m * s * p - miss * (1 - p);
    const pB = 100 / (s + 100);
    expect(ev(2, 100, pB)).toBeCloseTo(ev(1, 0, pB), 6);
    const pW = 200 / (s + 200);
    expect(ev(3, 300, pW)).toBeCloseTo(ev(2, 100, pW), 6);
  });
});

describe("ranks", () => {
  it("step at 2,000, 10,000, 30,000 and 80,000 lifetime points", () => {
    expect(rankFor(0).name).toBe("Intern");
    expect(rankFor(1999).name).toBe("Intern");
    expect(rankFor(2000).name).toBe("Caller");
    expect(rankFor(10000).name).toBe("Producer");
    expect(rankFor(30000).name).toBe("Host");
    expect(rankFor(80000).name).toBe("Station Manager");
    expect(rankFor(80000).next).toBeNull();
    expect(rankFor(0).next).toEqual({ name: "Caller", points: 2000 });
  });
});
